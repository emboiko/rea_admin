import { createTransport } from 'nodemailer';
import { isEmailLimited, isTestStripeKey, mayEmail, parseEmailAllowlist } from '@/shared/emailAllowlist';
import { isPracticeSite } from '@/shared/practiceSite';
import { HttpError } from '@/server/lib/http';

let transporter;

const allowlist = () => parseEmailAllowlist(process.env.EMAIL_ALLOWLIST);
const isTestSite = () => isTestStripeKey(process.env.STRIPE_SECRET_KEY) || isPracticeSite(process.env);

const getTransporter = () => {
  if (!process.env.SMTP_URL || !process.env.MAIL_FROM) {
    throw new HttpError(503, 'Email is not configured.');
  }
  if (!transporter) {
    transporter = createTransport(process.env.SMTP_URL);
  }
  return transporter;
};

export const emailAdapter = {
  isConfigured: () => {
    return Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);
  },
  isLimited: () => {
    return isEmailLimited(allowlist(), isTestSite());
  },
  canSendTo: (address) => {
    return mayEmail(allowlist(), isTestSite(), address);
  },
  send: async ({ to, subject, text }) => {
    const transport = getTransporter();
    if (!emailAdapter.canSendTo(to)) {
      throw new HttpError(403, 'This site only emails the addresses in its EMAIL_ALLOWLIST setting.');
    }
    await transport.sendMail({
      from: process.env.MAIL_FROM,
      to,
      subject,
      text,
    });
  },
};
