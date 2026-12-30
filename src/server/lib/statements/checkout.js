import { Household } from '@/server/models/Household';
import { Payment } from '@/server/models/Payment';
import { HttpError } from '@/server/lib/http';
import { requirePositiveMoney } from '@/server/lib/validation';
import { getAppUrl } from '@/server/lib/appUrl';
import { formatMailingAddress } from '@/shared/address';
import { createSecretToken } from '@/server/lib/tokens';
import { allocateCollected, applyReturnedChange, formatCents, sumCents } from '@/shared/money';
import {
  loadOpenFees,
  lockHouseholdLedger,
  refreshAssessmentStatuses,
} from '@/server/lib/ledger/balances';
import { stripeAdapter } from '@/server/services/stripe/stripeAdapter';
import { applySession, sessionOption, withTransaction } from '@/server/lib/withTransaction';
import { toPublicHousehold } from '@/server/lib/households/households';

const MINIMUM_ONLINE_CENTS = 100;

export const startCheckout = async (householdId, input = {}) => {
  if (!stripeAdapter.canTakePayments()) {
    throw new HttpError(503, 'This site does not take online payments. Please pay by check.');
  }
  const openFees = await loadOpenFees(householdId);
  if (openFees.length === 0) {
    throw new HttpError(400, 'Nothing is due right now.');
  }
  const clearing = await Payment.findOne({ householdId, status: 'pending' }).lean();
  if (clearing) {
    throw new HttpError(409, 'A payment for this house is still clearing.');
  }
  const balanceCents = sumCents(openFees.map((fee) => fee.remainingCents));
  let amountCents = balanceCents;
  if (input.amount !== undefined) {
    amountCents = requirePositiveMoney(input.amount);
    if (amountCents > balanceCents) {
      throw new HttpError(400, `That is more than the house owes. The most you can pay is ${formatCents(balanceCents)}.`);
    }
  }
  if (amountCents < MINIMUM_ONLINE_CENTS) {
    throw new HttpError(400, 'The smallest online payment is $1.00.');
  }
  const receiptSecret = createSecretToken();
  const household = await Household.findById(householdId).lean();
  const session = await stripeAdapter.createCheckoutSession({
    amountCents,
    householdId,
    mailingAddress: formatMailingAddress(household.streetAddress, household.lotNumber),
    receiptSecret,
    appUrl: getAppUrl(),
  });
  return { clientSecret: session.clientSecret };
};

const paymentIntentIdFrom = (checkoutSession) => {
  if (typeof checkoutSession.payment_intent === 'string') {
    return checkoutSession.payment_intent;
  }
  if (checkoutSession.payment_intent && typeof checkoutSession.payment_intent.id === 'string') {
    return checkoutSession.payment_intent.id;
  }
  return '';
};

const checkoutMetadata = (checkoutSession) => {
  const metadata = checkoutSession.metadata || {};
  return {
    householdId: metadata.householdId || '',
    receiptSecret: metadata.receiptSecret || '',
  };
};

const rememberPayerEmail = async (checkoutSession, householdId, session) => {
  let payerEmail = '';
  if (checkoutSession.customer_details && typeof checkoutSession.customer_details.email === 'string') {
    payerEmail = checkoutSession.customer_details.email.trim().toLowerCase();
  }
  if (!payerEmail || !payerEmail.includes('@') || payerEmail.length > 200) {
    return;
  }
  const household = await applySession(Household.findById(householdId), session);
  if (household && !household.billingEmail) {
    household.billingEmail = payerEmail;
    await household.save(sessionOption(session));
  }
};

const ensureCheckoutPayment = async (checkoutSession, dbSession) => {
  const existing = await applySession(
    Payment.findOne({
      stripeCheckoutSessionId: checkoutSession.id,
    }),
    dbSession,
  );
  if (existing) {
    return existing;
  }
  const metadata = checkoutMetadata(checkoutSession);
  if (!metadata.householdId || !metadata.receiptSecret) {
    return null;
  }
  const amountCents = checkoutSession.amount_total;
  if (typeof amountCents !== 'number') {
    return null;
  }
  const created = await Payment.create(
    [
      {
        householdId: metadata.householdId,
        amountCents,
        method: 'stripe',
        status: 'pending',
        receiptSecret: metadata.receiptSecret,
        stripeCheckoutSessionId: checkoutSession.id,
        stripePaymentIntentId: paymentIntentIdFrom(checkoutSession),
        allocations: [],
      },
    ],
    sessionOption(dbSession),
  );
  return created[0];
};

const applyCheckoutResult = async (event, nextStatus) => {
  const checkoutSession = event.data.object;
  const alreadyHandled = await Payment.findOne({ stripeEventId: event.id }).lean();
  if (alreadyHandled) {
    return;
  }
  await withTransaction(async (dbSession) => {
    const current = await ensureCheckoutPayment(checkoutSession, dbSession);
    if (!current) {
      console.error('Stripe checkout session had no matching payment.');
      return;
    }
    if (current.status === 'succeeded' || current.status === 'failed') {
      return;
    }
    current.stripePaymentIntentId = paymentIntentIdFrom(checkoutSession);
    current.stripeEventId = event.id;
    if (nextStatus === 'pending') {
      current.status = 'pending';
      await current.save(sessionOption(dbSession));
      return;
    }
    if (nextStatus === 'failed') {
      current.status = 'failed';
      current.failureReason = 'The payment did not go through.';
      await current.save(sessionOption(dbSession));
      return;
    }
    // The money has already been taken, so it is always recorded. Any extra is kept on the payment for the board to refund.
    await lockHouseholdLedger(current.householdId, dbSession);
    const openFees = await loadOpenFees(current.householdId, dbSession);
    const planned = allocateCollected(openFees, current.amountCents);
    current.allocations = planned.allocations.map((allocation) => ({
      assessmentId: allocation.id,
      amountCents: allocation.amountCents,
    }));
    current.unappliedCents = planned.unappliedCents;
    current.status = 'succeeded';
    current.paidAt = new Date();
    await current.save(sessionOption(dbSession));
    await refreshAssessmentStatuses(current.householdId, dbSession);
    await rememberPayerEmail(checkoutSession, current.householdId, dbSession);
  });
};

const RETURNED_MONEY_EVENTS = [
  'charge.refunded',
  'refund.updated',
  'refund.failed',
  'charge.dispute.created',
  'charge.dispute.funds_withdrawn',
  'charge.dispute.funds_reinstated',
  'charge.dispute.closed',
];

const applyReturnedMoney = async (event) => {
  const paymentIntentId = paymentIntentIdFrom(event.data.object);
  if (!paymentIntentId) {
    return;
  }
  const known = await Payment.findOne({ stripePaymentIntentId: paymentIntentId }).lean();
  if (!known) {
    // The same Stripe account may take payments that have nothing to do with this app.
    return;
  }
  await withTransaction(async (dbSession) => {
    await lockHouseholdLedger(known.householdId, dbSession);
    const payment = await applySession(Payment.findById(known._id), dbSession);
    if (payment.status !== 'succeeded') {
      return;
    }
    const { refundedCents, disputedCents } = await stripeAdapter.getReturnedCents(paymentIntentId);
    // A refund and a bank reversal can overlap, but one payment can only reopen as much as it paid.
    const returnedCents = Math.min(refundedCents + disputedCents, payment.amountCents);
    const previousReturnedCents = Math.min(
      (payment.refundedCents || 0) + (payment.disputedCents || 0),
      payment.amountCents,
    );
    const next = applyReturnedChange({
      allocations: payment.allocations.map((allocation) => ({
        id: String(allocation.assessmentId),
        amountCents: allocation.amountCents,
      })),
      unappliedCents: payment.unappliedCents || 0,
      previousReturnedCents,
      returnedCents,
      openFees: await loadOpenFees(payment.householdId, dbSession),
    });
    payment.allocations = next.allocations.map((allocation) => ({
      assessmentId: allocation.id,
      amountCents: allocation.amountCents,
    }));
    payment.unappliedCents = next.unappliedCents;
    if (refundedCents !== payment.refundedCents || disputedCents !== payment.disputedCents) {
      payment.returns.push({ at: new Date(), refundedCents, disputedCents });
    }
    payment.refundedCents = refundedCents;
    payment.disputedCents = disputedCents;
    await payment.save(sessionOption(dbSession));
    await refreshAssessmentStatuses(payment.householdId, dbSession);
  });
};

export const applyStripeEvent = async (event) => {
  if (RETURNED_MONEY_EVENTS.includes(event.type)) {
    await applyReturnedMoney(event);
    return;
  }
  if (event.type === 'checkout.session.async_payment_failed') {
    await applyCheckoutResult(event, 'failed');
    return;
  }
  if (event.type === 'checkout.session.async_payment_succeeded') {
    await applyCheckoutResult(event, 'succeeded');
    return;
  }
  if (event.type !== 'checkout.session.completed') {
    return;
  }
  const paymentStatus = event.data.object.payment_status;
  if (paymentStatus === 'paid') {
    await applyCheckoutResult(event, 'succeeded');
    return;
  }
  if (paymentStatus === 'unpaid') {
    await applyCheckoutResult(event, 'pending');
  }
};

export const getReceipt = async (receiptSecret) => {
  if (typeof receiptSecret !== 'string' || receiptSecret.length < 20) {
    throw new HttpError(404, 'Receipt not found.');
  }
  const payment = await Payment.findOne({ receiptSecret }).lean();
  if (!payment) {
    throw new HttpError(404, 'Receipt not found.');
  }
  const household = await Household.findById(payment.householdId).lean();
  let householdView = null;
  if (household) {
    householdView = toPublicHousehold(household);
  }
  return {
    status: payment.status,
    amountCents: payment.amountCents,
    unappliedCents: payment.unappliedCents || 0,
    refundedCents: payment.refundedCents || 0,
    disputedCents: payment.disputedCents || 0,
    paidAt: payment.paidAt ? new Date(payment.paidAt).toISOString() : null,
    failureReason: payment.failureReason || '',
    household: householdView,
  };
};
