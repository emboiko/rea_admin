// A test site lists the only addresses it may email, so a homeowner never gets a test message.
export const parseEmailAllowlist = (value) => {
  return String(value || '')
    .split(',')
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);
};

export const mayEmail = (allowlist, address) => {
  if (allowlist.length === 0) {
    return true;
  }
  return allowlist.includes(String(address).trim().toLowerCase());
};
