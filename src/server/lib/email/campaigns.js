import { Assessment } from '@/server/models/Assessment';
import { EmailCampaign } from '@/server/models/EmailCampaign';
import { FeeSchedule } from '@/server/models/FeeSchedule';
import { Household } from '@/server/models/Household';
import { HttpError } from '@/server/lib/http';
import { requireLedgerAccess } from '@/server/lib/auth/guards';
import { getAppUrl } from '@/server/lib/appUrl';
import { formatMailingAddress } from '@/shared/address';
import { CHECK_ADDRESS, CHECK_PAYEE } from '@/shared/association';
import { formatCents } from '@/shared/money';
import { splitPayUrl } from '@/shared/payLink';
import { requireActiveHousehold } from '@/server/lib/households/households';
import { loadFinancialRecords, summarizeHousehold } from '@/server/lib/ledger/balances';
import { billableYears, currentCalendarYear, requireBillableYear } from '@/server/lib/validation';
import { stripeAdapter } from '@/server/services/stripe/stripeAdapter';
import { emailAdapter } from '@/server/services/email/emailAdapter';

// Stops before a serverless host would cut the request off. The button then offers to send the rest.
const SEND_BUDGET_MS = 40 * 1000;

const messageFor = ({ mailingAddress, totalOwedCents, payUrl, year }) => {
  const payParts = splitPayUrl(payUrl);
  const lines = [
    'Redfield Estates Association',
    '',
    `Annual dues for ${year} are ready for ${mailingAddress}.`,
    `Amount currently due, including any older unpaid dues: ${formatCents(totalOwedCents)}.`,
    '',
  ];
  const linkLines = [payUrl];
  if (payParts.code) {
    linkLines.push(`Code, if you are typing it: ${payParts.code}`);
  }
  const checkSteps = `mail a check made out to ${CHECK_PAYEE} to ${CHECK_ADDRESS}. Write ${mailingAddress} on the check.`;
  if (stripeAdapter.canTakePayments()) {
    lines.push('Pay online:', ...linkLines, '');
    lines.push(`Or ${checkSteps}`);
  } else {
    lines.push(`To pay, ${checkSteps}`);
    lines.push('', 'See your balance and past payments:', ...linkLines);
  }
  lines.push('');
  lines.push('This link is private to your house. Anyone with it can see the balance.');
  return lines.join('\n');
};

const sendHouseholdMessage = async (household, year) => {
  const records = await loadFinancialRecords([household._id]);
  const assessments = records.assessmentsByHousehold.get(String(household._id)) || [];
  const payments = records.paymentsByHousehold.get(String(household._id)) || [];
  const summary = summarizeHousehold(household._id, assessments, payments);
  if (summary.totalOwedCents === 0) {
    return false;
  }
  const payUrl = `${getAppUrl()}/pay/${household.payToken}`;
  await emailAdapter.send({
    to: household.billingEmail,
    subject: `Redfield Estates dues for ${year}`,
    text: messageFor({
      mailingAddress: formatMailingAddress(household.streetAddress, household.lotNumber),
      totalOwedCents: summary.totalOwedCents,
      payUrl,
      year,
    }),
  });
  return true;
};

const householdsWaitingForEmail = async (campaign) => {
  if (campaign && !campaign.sentHouseholdIds) {
    // Sent before the app kept a list of houses. Emailing nobody is safer than emailing everyone twice.
    return [];
  }
  const alreadySent = new Set((campaign ? campaign.sentHouseholdIds : []).map(String));
  const households = await Household.find({ status: 'active', billingEmail: { $ne: '' } });
  const candidates = households.filter((household) => {
    return !alreadySent.has(String(household._id)) && emailAdapter.canSendTo(household.billingEmail);
  });
  const records = await loadFinancialRecords(candidates.map((household) => household._id));
  return candidates.filter((household) => {
    const key = String(household._id);
    const summary = summarizeHousehold(
      household._id,
      records.assessmentsByHousehold.get(key) || [],
      records.paymentsByHousehold.get(key) || [],
    );
    return summary.totalOwedCents > 0;
  });
};

export const getAnnualStatus = async (yearValue) => {
  await requireLedgerAccess();
  let year = currentCalendarYear();
  if (yearValue !== null && yearValue !== undefined && yearValue !== '') {
    year = requireBillableYear(yearValue);
  }
  const schedule = await FeeSchedule.findOne({ year }).lean();
  const campaign = await EmailCampaign.findOne({ year }).lean();
  let feeSchedule = null;
  if (schedule) {
    let updatedAt = null;
    if (schedule.updatedAt) {
      updatedAt = new Date(schedule.updatedAt).toISOString();
    }
    let lockedAt = null;
    if (schedule.lockedAt) {
      lockedAt = new Date(schedule.lockedAt).toISOString();
    }
    feeSchedule = {
      year: schedule.year,
      amountCents: schedule.amountCents,
      updatedAt,
      lockedAt,
    };
  }
  let emailSentAt = null;
  if (campaign) {
    emailSentAt = new Date(campaign.sentAt).toISOString();
  }
  const waiting = await householdsWaitingForEmail(campaign);
  const activeHouseholdIds = await Household.find({ status: 'active' }).distinct('_id');
  const alreadyBilledCount = await Assessment.countDocuments({
    householdId: { $in: activeHouseholdIds },
    year,
    kind: 'annual',
    status: { $ne: 'void' },
  });
  return {
    houseCount: activeHouseholdIds.length,
    alreadyBilledCount,
    year,
    years: billableYears(),
    emailSentCount: campaign && campaign.sentHouseholdIds ? campaign.sentHouseholdIds.length : campaign?.sentCount || 0,
    emailWaitingCount: waiting.length,
    feeSchedule,
    emailSentAt,
    smtpConfigured: emailAdapter.isConfigured(),
    isEmailLimited: emailAdapter.isLimited(),
  };
};

export const sendAnnualEmail = async (input) => {
  const actor = await requireLedgerAccess();
  if (!emailAdapter.isConfigured()) {
    throw new HttpError(503, 'Email is not configured.');
  }
  const year = requireBillableYear(input.year);
  const schedule = await FeeSchedule.findOne({ year }).lean();
  if (!schedule || !schedule.lockedAt) {
    throw new HttpError(400, 'Generate dues for that year before sending email.');
  }
  const assessmentCount = await Assessment.countDocuments({
    year,
    kind: 'annual',
    status: { $ne: 'void' },
  });
  if (assessmentCount === 0) {
    throw new HttpError(400, 'Generate dues for that year before sending email.');
  }
  const campaign = await EmailCampaign.findOneAndUpdate(
    { year },
    { $setOnInsert: { year, sentAt: new Date(), sentByUserId: actor._id } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  const waiting = await householdsWaitingForEmail(campaign);
  if (waiting.length === 0) {
    throw new HttpError(409, 'Every house with a billing email and a balance has already been emailed for that year.');
  }
  const stopAt = Date.now() + SEND_BUDGET_MS;
  let sentCount = 0;
  let failedCount = 0;
  let remainingCount = waiting.length;
  for (const household of waiting) {
    if (Date.now() > stopAt) {
      break;
    }
    // Claiming the house first means two people pressing the button cannot email it twice.
    const claim = await EmailCampaign.updateOne(
      { _id: campaign._id, sentHouseholdIds: { $ne: household._id } },
      { $push: { sentHouseholdIds: household._id } },
    );
    remainingCount -= 1;
    if (claim.modifiedCount === 0) {
      continue;
    }
    try {
      await sendHouseholdMessage(household, year);
      sentCount += 1;
    } catch {
      console.error(`Annual dues email failed for household ${household._id}.`);
      failedCount += 1;
      await EmailCampaign.updateOne(
        { _id: campaign._id },
        { $pull: { sentHouseholdIds: household._id } },
      );
    }
  }
  if (sentCount === 0 && failedCount > 0) {
    throw new HttpError(502, 'No dues emails were sent. The mail server refused them. You can try again.');
  }
  return { year, sentCount, failedCount, remainingCount };
};

export const resendHouseholdEmail = async (householdId) => {
  await requireLedgerAccess();
  if (!emailAdapter.isConfigured()) {
    throw new HttpError(503, 'Email is not configured.');
  }
  const household = await requireActiveHousehold(householdId);
  if (!household.billingEmail) {
    throw new HttpError(400, 'Add a billing email for this house first.');
  }
  const newest = await Assessment.findOne({ householdId: household._id, status: 'open' })
    .sort({ year: -1 })
    .lean();
  if (!newest) {
    throw new HttpError(400, 'This house owes nothing, so there is nothing to email.');
  }
  await sendHouseholdMessage(household, newest.year);
  return { sent: true };
};
