"use client"

import { useState } from "react"
import Button from "@mui/material/Button"
import TextField from "@mui/material/TextField"
import ToggleButton from "@mui/material/ToggleButton"
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup"
import Typography from "@mui/material/Typography"
import { styled } from "@mui/material/styles"
import NextLink from "next/link"
import { formatCents, formatCentsPlain } from "@/shared/money"
import { useAnnual } from "@/client/state/useAnnual"
import { BoardGate } from "@/components/board/BoardGate"
import {
  ButtonRow,
  ConfirmDialog,
  ErrorAlert,
  FormStack,
  LoadingState,
  NoticeAlert,
  PageMain,
} from "@/components/layout/PageFrame"

const StepCard = styled("section")(({ theme }) => ({
  display: "flex",
  flexDirection: "column",
  gap: theme.spacing(2),
  maxWidth: 640,
  padding: theme.spacing(2.5),
  borderRadius: theme.shape.borderRadius,
  backgroundColor: theme.vars.palette.background.paper,
  border: `1px solid ${theme.vars.palette.divider}`,
}))

const Step = ({ number, title, isDone, children }) => {
  return (
    <StepCard>
      <Typography variant="h6" component="h2">
        {number}. {title}
        {isDone ? " ✓" : ""}
      </Typography>
      {children}
    </StepCard>
  )
}

const houses = (count) => {
  return count === 1 ? "1 house" : `${count} houses`
}

const AnnualForm = ({
  status,
  isLoading,
  errorMessage,
  notice,
  saveAmount,
  generate,
  undo,
  sendEmail,
  selectYear,
}) => {
  const schedule = status ? status.feeSchedule : null
  const isBilled = Boolean(schedule && schedule.lockedAt)
  const [amount, setAmount] = useState(
    schedule ? formatCentsPlain(schedule.amountCents) : "",
  )
  const [isEditingAmount, setIsEditingAmount] = useState(!schedule)
  const [openDialog, setOpenDialog] = useState("")
  const [typedYear, setTypedYear] = useState("")
  const [undoReason, setUndoReason] = useState("")
  const [isBusy, setIsBusy] = useState(false)

  const startDialog = (name) => {
    setTypedYear("")
    setUndoReason("")
    setOpenDialog(name)
  }

  const run = async (action) => {
    setIsBusy(true)
    await action()
    setIsBusy(false)
    setOpenDialog("")
  }

  if (isLoading || !status) {
    return (
      <>
        <ErrorAlert message={errorMessage} />
        {isLoading ? <LoadingState label="Loading the year" /> : null}
      </>
    )
  }

  const { year } = status
  const toBillCount = status.houseCount - status.alreadyBilledCount
  const savedAmount = schedule ? formatCents(schedule.amountCents) : ""
  const isYearTyped = typedYear.trim() === String(year)

  const renderYearPicker = () => {
    if (status.years.length === 1) {
      return null
    }
    return (
      <div>
        <Typography gutterBottom>Which year are you billing?</Typography>
        <ToggleButtonGroup
          exclusive
          value={year}
          onChange={(event, nextYear) => {
            if (nextYear) {
              selectYear(nextYear)
            }
          }}
          aria-label="Dues year"
        >
          {status.years.map((option) => (
            <ToggleButton key={option} value={option}>
              {option}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>
    )
  }

  const renderAmountStep = () => {
    if (isBilled) {
      return <Typography>Every house pays {savedAmount}.</Typography>
    }
    if (schedule && !isEditingAmount) {
      return (
        <ButtonRow>
          <Typography>Every house pays {savedAmount}.</Typography>
          <Button onClick={() => setIsEditingAmount(true)}>Change</Button>
        </ButtonRow>
      )
    }
    return (
      <FormStack
        onSubmit={async (event) => {
          event.preventDefault()
          await run(() => saveAmount(amount))
        }}
      >
        <TextField
          label={`Dues for ${year}, per house`}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="70.00"
          required
        />
        <Button type="submit" variant="contained" disabled={isBusy}>
          Save amount
        </Button>
      </FormStack>
    )
  }

  const renderBillStep = () => {
    if (isBilled) {
      return (
        <>
          <Typography>
            Billed on {new Date(schedule.lockedAt).toLocaleDateString()}. Houses
            with {year} dues: {status.alreadyBilledCount} of {status.houseCount}.
          </Typography>
          {toBillCount > 0 ? (
            <Typography>
              Houses without {year} dues: {toBillCount}. They were added or
              voided later. Add dues on the house&apos;s own page.
            </Typography>
          ) : null}
          <ButtonRow>
            <Button
              color="warning"
              onClick={() => startDialog("undo")}
              disabled={isBusy}
            >
              Billed by mistake? Undo
            </Button>
          </ButtonRow>
        </>
      )
    }
    if (!schedule) {
      return (
        <Typography color="text.secondary">Save the amount first.</Typography>
      )
    }
    if (status.houseCount === 0) {
      return <Typography>Add the houses first, on the Ledger page.</Typography>
    }
    if (toBillCount === 0) {
      return (
        <Typography>
          Every house already has {year} dues, so there is nobody left to bill.
        </Typography>
      )
    }
    return (
      <>
        <Typography>
          This adds {savedAmount} to the balance of {houses(toBillCount)},{" "}
          {formatCents(schedule.amountCents * toBillCount)} in all. Nothing is
          mailed or charged yet.
        </Typography>
        {status.alreadyBilledCount > 0 ? (
          <Typography>
            Houses that already have {year} dues: {status.alreadyBilledCount}.
            They will be left as they are.
          </Typography>
        ) : null}
        <ButtonRow>
          <Button
            variant="contained"
            onClick={() => startDialog("bill")}
            disabled={isBusy || isEditingAmount}
          >
            Bill {houses(toBillCount)} {savedAmount}
          </Button>
        </ButtonRow>
      </>
    )
  }

  const renderEmail = () => {
    if (!status.smtpConfigured) {
      return (
        <Typography color="text.secondary">
          Email is not set up for this site yet. Print the letters instead.
        </Typography>
      )
    }
    if (status.emailWaitingCount > 0) {
      return (
        <Typography>
          You can also email {houses(status.emailWaitingCount)}. The rest have
          no email on file, owe nothing, or were already emailed.
        </Typography>
      )
    }
    if (status.emailSentAt) {
      return (
        <Typography>
          Emailed {houses(status.emailSentCount)}, starting{" "}
          {new Date(status.emailSentAt).toLocaleDateString()}.
        </Typography>
      )
    }
    return (
      <Typography color="text.secondary">
        {status.isEmailLimited
          ? "No house that owes money has an approved email address."
          : "No house that owes money has an email on file."}
      </Typography>
    )
  }

  const renderSendStep = () => {
    if (!isBilled) {
      return (
        <Typography color="text.secondary">Bill the houses first.</Typography>
      )
    }
    return (
      <>
        <Typography>
          Print a letter for every house. Each one shows what the house owes
          and how to pay.
        </Typography>
        {renderEmail()}
        {status.smtpConfigured && status.isEmailLimited ? (
          <Typography color="text.secondary">
            This site only emails approved addresses, so other houses are left
            out.
          </Typography>
        ) : null}
        <ButtonRow>
          <Button component={NextLink} href="/board/bills" variant="contained">
            Print the letters
          </Button>
          {status.smtpConfigured && status.emailWaitingCount > 0 ? (
            <Button
              variant="outlined"
              onClick={() => startDialog("email")}
              disabled={isBusy}
            >
              Email {houses(status.emailWaitingCount)}
            </Button>
          ) : null}
        </ButtonRow>
      </>
    )
  }

  const renderTypedYear = () => {
    return (
      <TextField
        label={`Type ${year} to confirm`}
        value={typedYear}
        onChange={(event) => setTypedYear(event.target.value)}
        margin="normal"
        autoComplete="off"
        fullWidth
      />
    )
  }

  return (
    <>
      <ErrorAlert message={errorMessage} />
      <NoticeAlert message={notice} />
      {renderYearPicker()}
      <Step number={1} title={`Set the ${year} amount`} isDone={Boolean(schedule)}>
        {renderAmountStep()}
      </Step>
      <Step number={2} title="Bill every house" isDone={isBilled}>
        {renderBillStep()}
      </Step>
      <Step number={3} title="Send the letters">
        {renderSendStep()}
      </Step>
      <ConfirmDialog
        open={openDialog === "bill"}
        title={`Bill ${houses(toBillCount)} ${savedAmount} each?`}
        body={`Their ${year} dues will show as owed. You can undo this until someone pays.`}
        confirmLabel="Bill them"
        isBusy={isBusy}
        isBlocked={!isYearTyped}
        onConfirm={() => run(() => generate(year))}
        onCancel={() => setOpenDialog("")}
      >
        {renderTypedYear()}
      </ConfirmDialog>
      <ConfirmDialog
        open={openDialog === "undo"}
        title={`Undo the ${year} dues?`}
        body="Use this if the amount was wrong. It takes the charge off every house that was billed here, so you can fix the amount and bill again. It only works while nobody has paid."
        confirmLabel="Undo"
        isBusy={isBusy}
        isBlocked={!isYearTyped || !undoReason.trim()}
        onConfirm={() =>
          run(() => undo({ confirmationYear: year, reason: undoReason }))
        }
        onCancel={() => setOpenDialog("")}
      >
        {renderTypedYear()}
        <TextField
          label="Reason"
          value={undoReason}
          onChange={(event) => setUndoReason(event.target.value)}
          margin="normal"
          slotProps={{ htmlInput: { maxLength: 200 } }}
          fullWidth
        />
      </ConfirmDialog>
      <ConfirmDialog
        open={openDialog === "email"}
        title={`Email ${houses(status.emailWaitingCount)}?`}
        body="Each house gets its balance and its private link. No house is emailed twice for the same year."
        confirmLabel="Send emails"
        isBusy={isBusy}
        onConfirm={() => run(sendEmail)}
        onCancel={() => setOpenDialog("")}
      />
    </>
  )
}

const AnnualEditor = () => {
  const annual = useAnnual()
  let formKey = "pending"
  if (annual.status) {
    formKey = String(annual.status.year)
    if (annual.status.feeSchedule) {
      const savedAt = annual.status.feeSchedule.updatedAt || ""
      const lockedAt = annual.status.feeSchedule.lockedAt || ""
      formKey = `${formKey}:${annual.status.feeSchedule.amountCents}:${savedAt}:${lockedAt}`
    } else {
      formKey = `${formKey}:none`
    }
  }
  return (
    <AnnualForm
      key={formKey}
      status={annual.status}
      isLoading={annual.isLoading}
      errorMessage={annual.errorMessage}
      notice={annual.notice}
      saveAmount={annual.saveAmount}
      generate={annual.generate}
      undo={annual.undo}
      sendEmail={annual.sendEmail}
      selectYear={annual.selectYear}
    />
  )
}

export const AnnualPage = () => {
  return (
    <BoardGate>
      <PageMain>
        <Typography variant="h4" component="h1">
          Annual dues
        </Typography>
        <AnnualEditor />
      </PageMain>
    </BoardGate>
  )
}
