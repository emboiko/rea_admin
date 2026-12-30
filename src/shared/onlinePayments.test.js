import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isOnlinePaymentOn, parsePaymentMethods } from './onlinePayments.js';

describe('isOnlinePaymentOn', () => {
  it('is off unless it is turned on by name', () => {
    for (const value of [undefined, '', 'off', 'false', '1', 'true']) {
      assert.equal(isOnlinePaymentOn(value), false, String(value));
    }
    assert.equal(isOnlinePaymentOn(' On '), true);
  });
});

describe('parsePaymentMethods', () => {
  it('offers both by default', () => {
    assert.deepEqual(parsePaymentMethods(''), ['us_bank_account', 'card']);
    assert.deepEqual(parsePaymentMethods('crad'), ['us_bank_account', 'card']);
  });

  it('keeps known methods once each', () => {
    assert.deepEqual(parsePaymentMethods('card, us_bank_account,card'), ['card', 'us_bank_account']);
  });
});
