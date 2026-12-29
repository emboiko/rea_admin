"use client"

import Button from "@mui/material/Button"
import Typography from "@mui/material/Typography"
import NextLink from "next/link"
import { duesName } from "@/shared/duesLabel"
import { formatCents } from "@/shared/money"
import { useHousehold } from "@/client/state/useHousehold"
import { BoardGate } from "@/components/board/BoardGate"
import styles from "@/components/board/history.module.css"
import {
  ButtonRow,
  ErrorAlert,
  LoadingState,
  PageMain,
} from "@/components/layout/PageFrame"

const METHOD_LABELS = {
  stripe: "Online",
  check: "Check",
  cash: "Cash",
  other: "Other",
}

const day = (iso) => {
  return iso ? new Date(iso).toLocaleDateString() : ""
}

const byWhom = (email) => {
  return email ? ` by ${email}` : ""
}

const chargeNote = (charge) => {
  const entered = `Entered ${day(charge.createdAt)}${byWhom(charge.createdBy)}.`
  if (!charge.voidedAt) {
    return entered
  }
  return `${entered} Voided ${day(charge.voidedAt)}${byWhom(charge.voidedBy)}: ${charge.voidReason}.`
}

const paymentNote = (payment) => {
  const notes = []
  if (payment.recordedBy) {
    notes.push(`Recorded by ${payment.recordedBy}.`)
  }
  if (payment.status === "pending") {
    notes.push("Still clearing.")
  }
  if (payment.status === "failed") {
    notes.push(payment.failureReason || "Did not go through.")
  }
  if (payment.voidedAt) {
    notes.push(
      `Cancelled ${day(payment.voidedAt)}${byWhom(payment.voidedBy)}: ${payment.voidReason}.`,
    )
  }
  for (const item of payment.returns) {
    notes.push(
      `${day(item.at)}: ${formatCents(item.refundedCents)} refunded and ${formatCents(item.disputedCents)} taken back by the bank, in total.`,
    )
  }
  if (payment.unappliedCents > 0) {
    notes.push(`${formatCents(payment.unappliedCents)} was more than was owed.`)
  }
  return notes.join(" ")
}

const appliedText = (payment) => {
  if (payment.status !== "succeeded") {
    return "Not counted"
  }
  if (payment.appliedTo.length === 0) {
    return "Nothing"
  }
  return payment.appliedTo
    .map((item) => `${item.year}: ${formatCents(item.amountCents)}`)
    .join(", ")
}

const paymentMethod = (payment) => {
  const label = METHOD_LABELS[payment.method] || payment.method
  return payment.checkNumber ? `${label} ${payment.checkNumber}` : label
}

const History = ({ householdId }) => {
  const { detail, isLoading, errorMessage } = useHousehold(householdId)
  if (isLoading) {
    return <LoadingState label="Loading the account" />
  }
  if (!detail) {
    return <ErrorAlert message={errorMessage || "That house was not found."} />
  }
  const charges = [...detail.assessments].sort((left, right) => {
    return (
      left.year - right.year || left.createdAt.localeCompare(right.createdAt)
    )
  })
  const payments = [...detail.payments].reverse()
  return (
    <>
      <ButtonRow className={styles.controls}>
        <Button variant="contained" onClick={() => window.print()}>
          Print
        </Button>
        <Button
          component={NextLink}
          href={`/board/households/${householdId}`}
          variant="outlined"
        >
          Back to the house
        </Button>
      </ButtonRow>
      <article className={styles.sheet}>
        <h1>Redfield Estates Association</h1>
        <p>
          Account history for {detail.household.mailingAddress}
          <br />
          {detail.household.occupantName}
        </p>
        <p>
          <strong>
            Total owed on {new Date().toLocaleDateString()}:{" "}
            {formatCents(detail.summary.totalOwedCents)}
          </strong>
        </p>
        <h2>Charges</h2>
        <table>
          <thead>
            <tr>
              <th>Year</th>
              <th>Charge</th>
              <th>Billed</th>
              <th>Paid</th>
              <th>Owed</th>
              <th>Record</th>
            </tr>
          </thead>
          <tbody>
            {charges.map((charge) => (
              <tr key={charge.id}>
                <td>{charge.year}</td>
                <td>{duesName(charge.year, charge.description)}</td>
                <td>{formatCents(charge.amountCents)}</td>
                <td>{formatCents(charge.paidCents)}</td>
                <td>{formatCents(charge.remainingCents)}</td>
                <td>{chargeNote(charge)}</td>
              </tr>
            ))}
            {charges.length === 0 ? (
              <tr>
                <td colSpan={6}>No charges.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
        <h2>Payments</h2>
        <table>
          <thead>
            <tr>
              <th>Received</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Applied to</th>
              <th>Record</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((payment) => (
              <tr key={payment.id}>
                <td>{day(payment.paidAt)}</td>
                <td>{formatCents(payment.amountCents)}</td>
                <td>{paymentMethod(payment)}</td>
                <td>{appliedText(payment)}</td>
                <td>{paymentNote(payment)}</td>
              </tr>
            ))}
            {payments.length === 0 ? (
              <tr>
                <td colSpan={5}>No payments.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </article>
    </>
  )
}

export const HouseholdHistoryPage = ({ householdId }) => {
  return (
    <BoardGate>
      <PageMain>
        <History householdId={householdId} />
      </PageMain>
    </BoardGate>
  )
}
