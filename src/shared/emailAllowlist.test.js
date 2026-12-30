import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isTestStripeKey, mayEmail, parseEmailAllowlist } from './emailAllowlist.js';

describe('email allowlist', () => {
  it('allows everyone on a real site with no list', () => {
    assert.equal(mayEmail(parseEmailAllowlist(''), false, 'a@example.com'), true);
    assert.equal(mayEmail(parseEmailAllowlist(undefined), false, 'a@example.com'), true);
  });

  it('allows nobody on a test site with no list', () => {
    assert.equal(mayEmail(parseEmailAllowlist(''), true, 'a@example.com'), false);
    assert.equal(mayEmail(parseEmailAllowlist(' , '), true, 'a@example.com'), false);
  });

  it('allows only listed addresses, whatever the case', () => {
    const allowlist = parseEmailAllowlist(' Mal@example.com, ed@example.com ');
    for (const isTestSite of [true, false]) {
      assert.equal(mayEmail(allowlist, isTestSite, 'mal@Example.com'), true);
      assert.equal(mayEmail(allowlist, isTestSite, 'neighbor@example.com'), false);
    }
  });

  it('knows a test site by its Stripe key', () => {
    assert.equal(isTestStripeKey('sk_test_abc'), true);
    assert.equal(isTestStripeKey(' rk_test_abc'), true);
    assert.equal(isTestStripeKey('sk_live_abc'), false);
    assert.equal(isTestStripeKey(undefined), false);
  });
});
