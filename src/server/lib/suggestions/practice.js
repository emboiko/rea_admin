import { Assessment } from '@/server/models/Assessment';
import { EmailCampaign } from '@/server/models/EmailCampaign';
import { FeeSchedule } from '@/server/models/FeeSchedule';
import { Household } from '@/server/models/Household';
import { Payment } from '@/server/models/Payment';
import { User } from '@/server/models/User';
import { HttpError } from '@/server/lib/http';
import { requirePresident } from '@/server/lib/auth/guards';
import { sessionOption, withTransaction } from '@/server/lib/withTransaction';
import { addPracticeHouses } from '@/server/services/practice/preparePracticeSite';
import { isPracticeSite } from '@/shared/practiceSite';

export const requirePracticeSite = () => {
  if (!isPracticeSite(process.env)) {
    throw new HttpError(404, 'This is only on the practice site.');
  }
};

// The only place the app deletes ledger records. It cannot run on a real site.
export const startOver = async (input) => {
  requirePracticeSite();
  await requirePresident();
  if (input.confirmation !== 'START OVER') {
    throw new HttpError(400, 'Type START OVER to confirm.');
  }
  await withTransaction(async (session) => {
    for (const model of [Household, Assessment, Payment, FeeSchedule, EmailCampaign]) {
      await model.deleteMany({}, sessionOption(session));
    }
    await User.updateMany({ role: 'resident', status: 'active' }, { status: 'archived' }, sessionOption(session));
    await User.updateMany({}, { $unset: { householdId: 1 } }, sessionOption(session));
    await addPracticeHouses(session);
  });
  return { startedOver: true };
};
