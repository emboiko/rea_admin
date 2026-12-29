import { Assessment } from '@/server/models/Assessment';
import { Payment } from '@/server/models/Payment';
import { HttpError } from '@/server/lib/http';
import { requireLedgerAccess } from '@/server/lib/auth/guards';
import { requireActiveHousehold } from '@/server/lib/households/households';
import {
  optionalText,
  requireObjectId,
  requirePositiveMoney,
  requireText,
  requireYear,
} from '@/server/lib/validation';
import { DateInputError, parsePaidOn } from '@/shared/dates';
import { allocateOldestFirst } from '@/shared/money';
import {
  loadOpenFees,
  lockHouseholdLedger,
  paidCentsForAssessment,
  refreshAssessmentStatuses,
} from '@/server/lib/ledger/balances';
import { applySession, sessionOption, withTransaction } from '@/server/lib/withTransaction';

const MANUAL_METHODS = ['check', 'cash', 'other'];

export const addHistoricalAssessment = async (householdId, input) => {
  const actor = await requireLedgerAccess();
  const household = await requireActiveHousehold(householdId);
  const year = requireYear(input.year);
  const amountCents = requirePositiveMoney(input.amount);
  let description = optionalText(input.description, 120);
  if (!description) {
    description = 'Annual dues';
  }
  const existing = await Assessment.findOne({
    householdId: household._id,
    year,
    kind: 'annual',
    status: { $ne: 'void' },
  });
  if (existing) {
    throw new HttpError(409, 'That house already has annual dues for that year.');
  }
  await Assessment.create({
    householdId: household._id,
    year,
    kind: 'annual',
    description,
    amountCents,
    status: 'open',
    createdByUserId: actor._id,
  });
  return { year, amountCents };
};

export const voidAssessment = async (householdId, assessmentId, input) => {
  const actor = await requireLedgerAccess();
  const household = await requireActiveHousehold(householdId);
  const id = requireObjectId(assessmentId, 'dues record');
  const reason = requireText(input.reason, 'reason', 200);
  return withTransaction(async (session) => {
    await lockHouseholdLedger(household._id, session);
    const assessment = await applySession(
      Assessment.findOne({ _id: id, householdId: household._id }),
      session,
    );
    if (!assessment) {
      throw new HttpError(404, 'That dues record was not found.');
    }
    if (assessment.status === 'void') {
      throw new HttpError(409, 'Those dues are already void.');
    }
    const payments = await applySession(
      Payment.find({ householdId: household._id, status: 'succeeded' }),
      session,
    ).lean();
    const paidCents = paidCentsForAssessment(payments, assessment._id);
    if (paidCents > 0) {
      throw new HttpError(409, 'Dues with a recorded payment cannot be voided. Cancel the payment first.');
    }
    assessment.status = 'void';
    assessment.voidedAt = new Date();
    assessment.voidedByUserId = actor._id;
    assessment.voidReason = reason;
    await assessment.save(sessionOption(session));
    return { id: String(assessment._id), status: assessment.status };
  });
};

const readPaidOn = (value) => {
  if (typeof value !== 'string' || !value) {
    return new Date();
  }
  try {
    return parsePaidOn(value, new Date());
  } catch (error) {
    if (error instanceof DateInputError) {
      throw new HttpError(400, error.message);
    }
    throw error;
  }
};

export const recordManualPayment = async (householdId, input) => {
  const actor = await requireLedgerAccess();
  const household = await requireActiveHousehold(householdId);
  if (!MANUAL_METHODS.includes(input.method)) {
    throw new HttpError(400, 'Choose check, cash, or other.');
  }
  const amountCents = requirePositiveMoney(input.amount);
  const checkNumber = optionalText(input.checkNumber, 40);
  const paidAt = readPaidOn(input.paidOn);
  // The form sends the same requestId again when one entry is submitted twice.
  const requestId = optionalText(input.requestId, 64) || undefined;
  await withTransaction(async (session) => {
    await lockHouseholdLedger(household._id, session);
    if (requestId) {
      const existing = await applySession(Payment.findOne({ requestId }), session).lean();
      if (existing) {
        return;
      }
    }
    const openFees = await loadOpenFees(household._id, session);
    const allocations = allocateOldestFirst(openFees, amountCents).map((allocation) => ({
      assessmentId: allocation.id,
      amountCents: allocation.amountCents,
    }));
    await Payment.create(
      [
        {
          householdId: household._id,
          amountCents,
          method: input.method,
          status: 'succeeded',
          allocations,
          checkNumber,
          requestId,
          recordedByUserId: actor._id,
          paidAt,
        },
      ],
      sessionOption(session),
    );
    await refreshAssessmentStatuses(household._id, session);
  });
  return { amountCents };
};

export const voidManualPayment = async (householdId, paymentId, input) => {
  const actor = await requireLedgerAccess();
  const household = await requireActiveHousehold(householdId);
  const id = requireObjectId(paymentId, 'payment');
  const reason = requireText(input.reason, 'reason', 200);
  return withTransaction(async (session) => {
    await lockHouseholdLedger(household._id, session);
    const payment = await applySession(
      Payment.findOne({ _id: id, householdId: household._id }),
      session,
    );
    if (!payment) {
      throw new HttpError(404, 'That payment was not found.');
    }
    if (payment.method === 'stripe') {
      throw new HttpError(409, 'Online payments are refunded in Stripe. This page updates by itself afterward.');
    }
    if (payment.status !== 'succeeded') {
      throw new HttpError(409, 'That payment is already cancelled.');
    }
    payment.status = 'voided';
    payment.voidedAt = new Date();
    payment.voidedByUserId = actor._id;
    payment.voidReason = reason;
    await payment.save(sessionOption(session));
    await refreshAssessmentStatuses(household._id, session);
    return { id: String(payment._id), status: payment.status };
  });
};
