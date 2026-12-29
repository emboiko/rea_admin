import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsePaymentMethods } from './onlinePayments.js';

describe('parsePaymentMethods', () => {
  it('offers both by default', () => {
    assert.deepEqual(parsePaymentMethods(''), ['us_bank_account', 'card']);
    assert.deepEqual(parsePaymentMethods('crad'), ['us_bank_account', 'card']);
  });

  it('keeps known methods once each', () => {
    assert.deepEqual(parsePaymentMethods('card, us_bank_account,card'), ['card', 'us_bank_account']);
  });
});
