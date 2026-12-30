// Checks only, unless someone turns this on by name.
export const isOnlinePaymentOn = (value) => {
  return String(value || '').trim().toLowerCase() === 'on';
};

const SUPPORTED_METHODS = ['us_bank_account', 'card'];

// STRIPE_PAYMENT_METHODS is a comma list. Unknown names are ignored so a typo cannot break the payment form. Empty means all.
export const parsePaymentMethods = (value) => {
  const requested = String(value || '')
    .split(',')
    .map((method) => method.trim())
    .filter((method) => SUPPORTED_METHODS.includes(method));
  if (requested.length === 0) {
    return [...SUPPORTED_METHODS];
  }
  return [...new Set(requested)];
};
