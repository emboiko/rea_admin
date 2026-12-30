import { compare, hash } from 'bcryptjs';
import mongoose from 'mongoose';
import { Assessment } from '@/server/models/Assessment';
import { EmailCampaign } from '@/server/models/EmailCampaign';
import { FeeSchedule } from '@/server/models/FeeSchedule';
import { Household } from '@/server/models/Household';
import { Payment } from '@/server/models/Payment';
import { PracticeMark } from '@/server/models/PracticeMark';
import { User } from '@/server/models/User';
import { createPayToken } from '@/server/lib/tokens';
import { applySession, sessionOption, withTransaction } from '@/server/lib/withTransaction';
import { buildAddressKey } from '@/shared/address';
import { billableYearsIn } from '@/shared/dates';
import { makePracticeHouses } from '@/shared/practiceData';

const newId = () => new mongoose.Types.ObjectId();

const lastBilledYear = () => {
  // One year is left unbilled so the board can try the annual steps.
  const years = billableYearsIn(new Date(), process.env.ASSOCIATION_TIME_ZONE || 'America/New_York');
  return years.at(-1) - 1;
};

export const addPracticeHouses = async (session) => {
  const president = await applySession(User.findOne({ role: 'president', status: 'active' }), session).lean();
  const actorId = president ? president._id : undefined;
  const households = [];
  const assessments = [];
  const payments = [];
  const schedules = new Map();
  for (const house of makePracticeHouses(lastBilledYear())) {
    const householdId = newId();
    households.push({
      _id: householdId,
      streetAddress: house.streetAddress,
      lotNumber: house.lotNumber,
      occupantName: house.occupantName,
      billingEmail: house.billingEmail,
      addressKey: buildAddressKey(house.streetAddress, house.lotNumber),
      payToken: createPayToken(),
    });
    const chargeIdByYear = new Map();
    for (const charge of house.dues) {
      const paidCents = house.payments
        .flatMap((payment) => payment.appliesTo)
        .filter((part) => part.year === charge.year)
        .reduce((total, part) => total + part.amountCents, 0);
      const chargeId = newId();
      chargeIdByYear.set(charge.year, chargeId);
      assessments.push({
        _id: chargeId,
        householdId,
        year: charge.year,
        kind: 'annual',
        description: 'Annual dues',
        amountCents: charge.amountCents,
        status: paidCents === charge.amountCents ? 'paid' : 'open',
        createdByUserId: actorId,
        generatedAt: charge.billedAt,
        createdAt: charge.billedAt,
      });
      schedules.set(charge.year, { year: charge.year, amountCents: charge.amountCents, lockedAt: charge.billedAt });
    }
    for (const payment of house.payments) {
      payments.push({
        householdId,
        amountCents: payment.amountCents,
        method: payment.method,
        status: payment.cancelledAt ? 'voided' : 'succeeded',
        checkNumber: payment.checkNumber,
        paidAt: payment.paidAt,
        createdAt: payment.paidAt,
        recordedByUserId: actorId,
        allocations: payment.appliesTo.map((part) => ({
          assessmentId: chargeIdByYear.get(part.year),
          amountCents: part.amountCents,
        })),
        voidedAt: payment.cancelledAt,
        voidedByUserId: payment.cancelledAt ? actorId : undefined,
        voidReason: payment.cancelReason || '',
      });
    }
  }
  await Household.insertMany(households, sessionOption(session));
  await FeeSchedule.insertMany([...schedules.values()], sessionOption(session));
  await Assessment.insertMany(assessments, sessionOption(session));
  await Payment.insertMany(payments, sessionOption(session));
};

// Only an empty site is filled by itself. Anything already typed in stays until the president starts over.
const fillEmptySite = async () => {
  if (await PracticeMark.exists({ _id: 'houses' })) {
    return;
  }
  for (const model of [Household, Assessment, Payment, FeeSchedule, EmailCampaign]) {
    if (await model.exists({})) {
      return;
    }
  }
  await withTransaction(async (session) => {
    // The second of two servers starting together fails here and adds nothing.
    await PracticeMark.create([{ _id: 'houses' }], sessionOption(session));
    await addPracticeHouses(session);
  });
};

// The two BOOTSTRAP settings always open a practice site, even if an older president's password is lost.
const applyPresidentLogin = async () => {
  const email = String(process.env.BOOTSTRAP_PRESIDENT_EMAIL || '').trim().toLowerCase();
  const password = process.env.BOOTSTRAP_PRESIDENT_PASSWORD || '';
  if (!email.includes('@') || password.length < 10) {
    return;
  }
  const mark = await PracticeMark.findById('president').lean();
  if (mark && mark.email === email && (await compare(password, mark.passwordHash))) {
    return;
  }
  const passwordHash = await hash(password, 10);
  await withTransaction(async (session) => {
    await User.updateMany(
      { role: 'president', status: 'active', email: { $ne: email } },
      { role: 'board' },
      sessionOption(session),
    );
    await User.updateOne(
      { email, status: 'active' },
      { $set: { passwordHash, role: 'president' }, $inc: { sessionVersion: 1 } },
      { upsert: true, ...sessionOption(session) },
    );
    await PracticeMark.updateOne(
      { _id: 'president' },
      { email, passwordHash },
      { upsert: true, ...sessionOption(session) },
    );
  });
};

export const preparePracticeSite = async () => {
  try {
    // Indexes must exist first, because a transaction cannot wait for one to be built.
    await Promise.all([Household, Assessment, Payment, FeeSchedule, EmailCampaign, User, PracticeMark].map((model) => model.init()));
    await applyPresidentLogin();
    await fillEmptySite();
  } catch (error) {
    if (error.code !== 11000) {
      console.error('The practice site could not be prepared.', error);
    }
  }
};
