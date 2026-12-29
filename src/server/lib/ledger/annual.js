import { Assessment } from '@/server/models/Assessment';
import { EmailCampaign } from '@/server/models/EmailCampaign';
import { FeeSchedule } from '@/server/models/FeeSchedule';
import { Household } from '@/server/models/Household';
import { Payment } from '@/server/models/Payment';
import { HttpError } from '@/server/lib/http';
import { requireLedgerAccess } from '@/server/lib/auth/guards';
import {
  requireBillableYear,
  requirePositiveMoney,
  requireText,
  requireYear,
} from '@/server/lib/validation';
import { applySession, sessionOption, withTransaction } from '@/server/lib/withTransaction';

export const setAnnualAmount = async (input) => {
  await requireLedgerAccess();
  const year = requireBillableYear(input.year);
  const amountCents = requirePositiveMoney(input.amount);
  const schedule = await FeeSchedule.findOne({ year });
  if (schedule && schedule.lockedAt) {
    throw new HttpError(409, 'Dues for this year were already generated.');
  }
  if (schedule) {
    schedule.amountCents = amountCents;
    await schedule.save();
    return { year, amountCents, locked: false };
  }
  await FeeSchedule.create({ year, amountCents, lockedAt: null });
  return { year, amountCents, locked: false };
};

export const generateAnnualAssessments = async (input) => {
  const actor = await requireLedgerAccess();
  const year = requireBillableYear(input.year);
  const confirmationYear = requireYear(input.confirmationYear);
  if (year !== confirmationYear) {
    throw new HttpError(400, 'Type the year to confirm.');
  }
  const schedule = await FeeSchedule.findOne({ year });
  if (!schedule) {
    throw new HttpError(400, 'Set the dues amount for this year first.');
  }
  if (schedule.lockedAt) {
    throw new HttpError(409, 'Dues for this year were already generated.');
  }
  const existingAssessments = await Assessment.find({
    year,
    kind: 'annual',
    status: { $ne: 'void' },
  });
  const billedHouseholdIds = new Set(
    existingAssessments.map((assessment) => String(assessment.householdId)),
  );
  const households = await Household.find({ status: 'active' });
  if (households.length === 0) {
    throw new HttpError(400, 'Add at least one house before generating dues.');
  }
  const householdsToInsert = households.filter((household) => {
    return !billedHouseholdIds.has(String(household._id));
  });
  const alreadyBilledCount = households.length - householdsToInsert.length;
  if (householdsToInsert.length === 0) {
    throw new HttpError(409, 'Every active house already has dues for this year, so nothing was generated.');
  }
  const lockedAt = new Date();
  await withTransaction(async (session) => {
    schedule.lockedAt = lockedAt;
    await schedule.save(sessionOption(session));
    await Assessment.insertMany(
      householdsToInsert.map((household) => ({
        householdId: household._id,
        year,
        kind: 'annual',
        description: 'Annual dues',
        amountCents: schedule.amountCents,
        status: 'open',
        createdByUserId: actor._id,
        generatedAt: lockedAt,
      })),
      sessionOption(session),
    );
  });
  const storedSchedule = await FeeSchedule.findById(schedule._id).select('lockedAt').lean();
  if (!storedSchedule || !storedSchedule.lockedAt) {
    await FeeSchedule.updateOne({ _id: schedule._id, lockedAt: null }, { $set: { lockedAt } });
  }
  return {
    year,
    householdCount: householdsToInsert.length,
    skippedHouseholdCount: alreadyBilledCount,
    amountCents: schedule.amountCents,
    generatedBy: String(actor._id),
  };
};

export const undoAnnualAssessments = async (input) => {
  const actor = await requireLedgerAccess();
  const year = requireBillableYear(input.year);
  const confirmationYear = requireYear(input.confirmationYear);
  if (year !== confirmationYear) {
    throw new HttpError(400, 'Type the year to confirm.');
  }
  const reason = requireText(input.reason, 'reason', 200);
  return withTransaction(async (session) => {
    const schedule = await applySession(FeeSchedule.findOne({ year }), session);
    if (!schedule || !schedule.lockedAt) {
      throw new HttpError(409, 'Dues for this year have not been generated.');
    }
    const assessments = await applySession(
      Assessment.find({
        year,
        kind: 'annual',
        generatedAt: { $ne: null },
        status: { $ne: 'void' },
      }),
      session,
    );
    if (assessments.length === 0) {
      const annualCharges = { year, kind: 'annual' };
      const wasTracked = await applySession(Assessment.exists({ ...annualCharges, generatedAt: { $ne: null } }), session);
      const hasCharges = await applySession(Assessment.exists({ ...annualCharges, status: { $ne: 'void' } }), session);
      if (hasCharges && !wasTracked) {
        throw new HttpError(
          409,
          'This year was billed before the app could undo it. Void the dues on each house instead.',
        );
      }
    }
    const assessmentIds = assessments.map((assessment) => assessment._id);
    // Touching every house first makes a payment that lands at the same moment conflict instead of slipping past the check.
    await Household.updateMany(
      { _id: { $in: assessments.map((assessment) => assessment.householdId) } },
      { $inc: { ledgerVersion: 1 } },
      sessionOption(session),
    );
    const paidCount = await applySession(
      Payment.countDocuments({
        $or: [
          { status: 'succeeded', 'allocations.assessmentId': { $in: assessmentIds } },
          { status: 'pending' },
        ],
      }),
      session,
    );
    if (paidCount > 0) {
      throw new HttpError(
        409,
        'Someone has already paid toward these dues, so the whole year cannot be undone. Correct houses one at a time instead.',
      );
    }
    await Assessment.updateMany(
      { _id: { $in: assessmentIds } },
      { status: 'void', voidedAt: new Date(), voidedByUserId: actor._id, voidReason: reason },
      sessionOption(session),
    );
    schedule.lockedAt = null;
    await schedule.save(sessionOption(session));
    // A corrected bill needs its own email.
    await EmailCampaign.deleteOne({ year }, sessionOption(session));
    return { year, householdCount: assessments.length };
  });
};
