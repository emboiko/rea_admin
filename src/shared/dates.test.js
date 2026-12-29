import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DateInputError, billableYearsIn, calendarYearIn, parsePaidOn } from './dates.js';

const now = new Date('2026-12-29T19:00:00.000Z');

describe('parsePaidOn', () => {
  it('keeps the typed calendar day', () => {
    assert.equal(parsePaidOn('2026-12-29', now).toISOString(), '2026-12-29T12:00:00.000Z');
  });

  it('rejects days that do not exist and days in the future', () => {
    assert.throws(() => parsePaidOn('2026-02-31', now), DateInputError);
    assert.throws(() => parsePaidOn('2026-13-01', now), DateInputError);
    assert.throws(() => parsePaidOn('2099-01-01', now), DateInputError);
    assert.throws(() => parsePaidOn('12/29/2026', now), DateInputError);
  });
});

describe('calendarYearIn', () => {
  it('stays in the old year until midnight local time', () => {
    const newYearInUtc = new Date('2027-01-01T01:00:00.000Z');
    assert.equal(calendarYearIn(newYearInUtc, 'America/New_York'), 2026);
    assert.equal(calendarYearIn(newYearInUtc, 'UTC'), 2027);
  });
});

describe('billableYearsIn', () => {
  it('opens next year in November', () => {
    const zone = 'America/New_York';
    assert.deepEqual(billableYearsIn(new Date('2026-10-31T12:00:00Z'), zone), [2026]);
    assert.deepEqual(billableYearsIn(new Date('2026-11-01T12:00:00Z'), zone), [2026, 2027]);
    assert.deepEqual(billableYearsIn(new Date('2027-01-01T01:00:00Z'), zone), [2026, 2027]);
    assert.deepEqual(billableYearsIn(new Date('2027-01-01T12:00:00Z'), zone), [2027]);
  });
});
