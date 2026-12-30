import { createHash } from 'node:crypto';
import { PasswordReset } from '@/server/models/PasswordReset';
import { User } from '@/server/models/User';
import { HttpError } from '@/server/lib/http';
import { getAppUrl } from '@/server/lib/appUrl';
import { createSecretToken } from '@/server/lib/tokens';
import { hashPassword } from '@/server/lib/auth/passwords';
import { clearLoginFailures } from '@/server/lib/auth/loginAttempts';
import { normalizeEmail, requirePassword } from '@/server/lib/validation';
import { emailAdapter } from '@/server/services/email/emailAdapter';

const RESET_LIFETIME_MS = 60 * 60 * 1000;
const MAX_ACTIVE_RESETS = 3;

const hashToken = (token) => {
  return createHash('sha256').update(token).digest('hex');
};

export const checkResetRequest = (input) => {
  if (!emailAdapter.isConfigured()) {
    throw new HttpError(503, 'This site cannot send email yet. Ask the board for help signing in.');
  }
  return normalizeEmail(input.email);
};

// Runs after the response is sent, so neither the reply nor its timing shows whether the email has an account.
export const sendResetEmail = async (email) => {
  try {
    const user = await User.findOne({ email, status: 'active' }).lean();
    if (!user || !emailAdapter.canSendTo(email)) {
      return;
    }
    const activeCount = await PasswordReset.countDocuments({
      userId: user._id,
      expiresAt: { $gt: new Date() },
    });
    if (activeCount >= MAX_ACTIVE_RESETS) {
      return;
    }
    const token = createSecretToken();
    await PasswordReset.create({
      userId: user._id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + RESET_LIFETIME_MS),
    });
    await emailAdapter.send({
      to: email,
      subject: 'Reset your Redfield Estates password',
      text: [
        'Someone asked to reset the password for this email on the Redfield Estates dues site.',
        '',
        `Choose a new password here: ${getAppUrl()}/reset-password/${token}`,
        '',
        'The link works once, for one hour. If this was not you, ignore this email and nothing changes.',
      ].join('\n'),
    });
  } catch (error) {
    console.error('Password reset email failed.', error);
  }
};

export const completePasswordReset = async (input) => {
  const password = requirePassword(input.password);
  if (typeof input.token !== 'string' || input.token.length > 200) {
    throw new HttpError(400, 'That reset link is not valid. Ask for a new one.');
  }
  const passwordHash = await hashPassword(password);
  const reset = await PasswordReset.findOneAndDelete({
    tokenHash: hashToken(input.token),
    expiresAt: { $gt: new Date() },
  });
  if (!reset) {
    throw new HttpError(400, 'That reset link was already used or has expired. Ask for a new one.');
  }
  const user = await User.findOneAndUpdate(
    { _id: reset.userId, status: 'active' },
    { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
    { returnDocument: 'after' },
  );
  if (!user) {
    throw new HttpError(400, 'That login is no longer active.');
  }
  await PasswordReset.deleteMany({ userId: user._id });
  await clearLoginFailures(user.email);
};
