const STAGING_PROJECT = 'rea_admin_staging';

// Made-up houses, the suggestion list and Start over exist only where this is true. A live Stripe key always means a real site.
export const isPracticeSite = (settings) => {
  if (/^(sk|rk)_live_/.test(String(settings.STRIPE_SECRET_KEY || '').trim())) {
    return false;
  }
  if (String(settings.PRACTICE_SITE || '').trim().toLowerCase() === 'on') {
    return true;
  }
  return settings.VERCEL_PROJECT_NAME === STAGING_PROJECT;
};
