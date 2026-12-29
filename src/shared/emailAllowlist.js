// A test site emails only the addresses it lists, so a homeowner never gets a test message.
export const parseEmailAllowlist = (value) => {
  return String(value || '')
    .split(',')
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);
};

// Stripe test keys mark a test site, because no real site can take payments with them.
export const isTestStripeKey = (key) => {
  return /^(sk|rk)_test_/.test(String(key || '').trim());
};

export const isEmailLimited = (allowlist, isTestSite) => {
  return isTestSite || allowlist.length > 0;
};

export const mayEmail = (allowlist, isTestSite, address) => {
  if (!isEmailLimited(allowlist, isTestSite)) {
    return true;
  }
  return allowlist.includes(String(address).trim().toLowerCase());
};
