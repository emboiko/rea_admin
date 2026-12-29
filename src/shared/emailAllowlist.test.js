import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mayEmail, parseEmailAllowlist } from './emailAllowlist.js';

describe('email allowlist', () => {
  it('allows everyone only when no list is set', () => {
    assert.equal(mayEmail(parseEmailAllowlist(''), 'a@example.com'), true);
    assert.equal(mayEmail(parseEmailAllowlist(undefined), 'a@example.com'), true);
  });

  it('allows only listed addresses, whatever the case', () => {
    const allowlist = parseEmailAllowlist(' Mal@example.com, ed@example.com ');
    assert.equal(mayEmail(allowlist, 'mal@Example.com'), true);
    assert.equal(mayEmail(allowlist, 'neighbor@example.com'), false);
  });
});
