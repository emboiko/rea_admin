import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPracticeSite } from './practiceSite.js';

describe('isPracticeSite', () => {
  it('is on for the staging project or by name', () => {
    assert.equal(isPracticeSite({ VERCEL_PROJECT_NAME: 'rea_admin_staging' }), true);
    assert.equal(isPracticeSite({ VERCEL_PROJECT_NAME: 'rea_admin_staging', STRIPE_SECRET_KEY: 'sk_test_x' }), true);
    assert.equal(isPracticeSite({ PRACTICE_SITE: ' On ' }), true);
  });

  it('is off for the real project, even with test keys', () => {
    assert.equal(isPracticeSite({}), false);
    assert.equal(isPracticeSite({ VERCEL_PROJECT_NAME: 'rea_admin', STRIPE_SECRET_KEY: 'sk_test_x' }), false);
    assert.equal(isPracticeSite({ VERCEL_PROJECT_NAME: 'rea_admin', VERCEL_GIT_COMMIT_REF: 'staging' }), false);
  });

  it('is off with a live Stripe key, whatever else is set', () => {
    assert.equal(isPracticeSite({ PRACTICE_SITE: 'on', STRIPE_SECRET_KEY: ' sk_live_x' }), false);
    assert.equal(isPracticeSite({ VERCEL_PROJECT_NAME: 'rea_admin_staging', STRIPE_SECRET_KEY: 'rk_live_x' }), false);
  });
});
