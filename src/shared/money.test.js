import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  allocateCollected,
  addCents,
  allocateOldestFirst,
  applyReturnedChange,
  formatCents,
  formatCentsPlain,
  MoneyError,
  parseDollarsToCents,
  subtractCents,
  sumCents,
} from './money.js';

describe('parseDollarsToCents', () => {
  it('converts whole dollars and one- or two-decimal amounts', () => {
    assert.equal(parseDollarsToCents('90'), 9000);
    assert.equal(parseDollarsToCents('$120.25'), 12025);
    assert.equal(parseDollarsToCents('120.2'), 12020);
    assert.equal(parseDollarsToCents('0.10'), 10);
    assert.equal(parseDollarsToCents('0.20'), 20);
  });

  it('rejects values that are not a cents amount', () => {
    const samples = ['', 'abc', '10.999', '12.2.3', '-5', '1,200.00'];
    for (const sample of samples) {
      assert.throws(() => parseDollarsToCents(sample), MoneyError);
    }
    assert.throws(() => parseDollarsToCents(120.25), MoneyError);
  });
});

describe('arithmetic', () => {
  it('adds and subtracts integer cents', () => {
    assert.equal(addCents(parseDollarsToCents('0.10'), parseDollarsToCents('0.20')), 30);
    assert.equal(sumCents([1000, 250, 1]), 1251);
    assert.equal(subtractCents(12025, 9000), 3025);
  });

  it('refuses to go negative or to accept floats', () => {
    assert.throws(() => subtractCents(100, 101), MoneyError);
    assert.throws(() => addCents(10.5, 1), MoneyError);
    assert.throws(() => sumCents([-1]), MoneyError);
  });
});

describe('formatCents', () => {
  it('renders a dollar string from cents', () => {
    assert.equal(formatCents(12025), '$120.25');
    assert.equal(formatCents(9000), '$90.00');
    assert.equal(formatCents(100000), '$1,000.00');
    assert.equal(formatCentsPlain(12025), '120.25');
    assert.equal(formatCentsPlain(5), '0.05');
  });
});

describe('allocateOldestFirst', () => {
  const twentyNineteen = { id: 'b', year: 2019, remainingCents: 10000 };
  const twentyTwenty = { id: 'a', year: 2020, remainingCents: 11000 };
  const twentyTwentyFour = { id: 'c', year: 2024, remainingCents: 12025 };

  it('pays the oldest open fee first and can stop partway through a year', () => {
    const allocations = allocateOldestFirst(
      [twentyTwentyFour, twentyNineteen, twentyTwenty],
      15000,
    );
    assert.deepEqual(allocations, [
      { id: 'b', amountCents: 10000 },
      { id: 'a', amountCents: 5000 },
    ]);
  });

  it('covers every open fee when the payment equals the total', () => {
    const allocations = allocateOldestFirst(
      [twentyTwenty, twentyNineteen],
      21000,
    );
    assert.equal(sumCents(allocations.map((allocation) => allocation.amountCents)), 21000);
    assert.equal(allocations[0].id, 'b');
    assert.equal(allocations[1].id, 'a');
  });

  it('rejects a payment larger than the amount owed', () => {
    assert.throws(() => allocateOldestFirst([twentyNineteen], 10001), MoneyError);
    assert.throws(() => allocateOldestFirst([twentyNineteen], 0), MoneyError);
  });
});

describe('allocateCollected', () => {
  const openFees = [
    { id: 'b', year: 2025, remainingCents: 10000 },
    { id: 'a', year: 2024, remainingCents: 5000 },
  ];

  it('applies an exact payment in full', () => {
    const result = allocateCollected(openFees, 15000);
    assert.equal(result.unappliedCents, 0);
    assert.deepEqual(result.allocations, [
      { id: 'a', amountCents: 5000 },
      { id: 'b', amountCents: 10000 },
    ]);
  });

  it('keeps a short payment and reports the extra on a large one', () => {
    assert.deepEqual(allocateCollected(openFees, 6000), {
      allocations: [
        { id: 'a', amountCents: 5000 },
        { id: 'b', amountCents: 1000 },
      ],
      unappliedCents: 0,
    });
    assert.equal(allocateCollected(openFees, 16000).unappliedCents, 1000);
  });

  it('keeps a payment when nothing is owed', () => {
    assert.deepEqual(allocateCollected([], 20000), { allocations: [], unappliedCents: 20000 });
  });
});

describe('applyReturnedChange', () => {
  const paid = [
    { id: 'a', amountCents: 5000 },
    { id: 'b', amountCents: 10000 },
  ];

  it('takes a refund out of the unapplied part before any dues', () => {
    const result = applyReturnedChange({
      allocations: paid,
      unappliedCents: 2000,
      previousReturnedCents: 0,
      returnedCents: 3000,
      openFees: [],
    });
    assert.deepEqual(result, {
      allocations: [
        { id: 'a', amountCents: 5000 },
        { id: 'b', amountCents: 9000 },
      ],
      unappliedCents: 0,
    });
  });

  it('reopens everything when the bank takes it all back, and restores it when it returns', () => {
    const gone = applyReturnedChange({
      allocations: paid,
      unappliedCents: 0,
      previousReturnedCents: 0,
      returnedCents: 15000,
      openFees: [],
    });
    assert.deepEqual(gone, { allocations: [], unappliedCents: 0 });
    const back = applyReturnedChange({
      ...gone,
      previousReturnedCents: 15000,
      returnedCents: 0,
      openFees: [
        { id: 'a', year: 2024, remainingCents: 5000 },
        { id: 'b', year: 2025, remainingCents: 10000 },
      ],
    });
    assert.deepEqual(back, { allocations: paid, unappliedCents: 0 });
  });

  it('changes nothing when the same event arrives twice', () => {
    const result = applyReturnedChange({
      allocations: paid,
      unappliedCents: 0,
      previousReturnedCents: 3000,
      returnedCents: 3000,
      openFees: [],
    });
    assert.deepEqual(result, { allocations: paid, unappliedCents: 0 });
  });

  it('refuses to return more than was paid', () => {
    assert.throws(() =>
      applyReturnedChange({
        allocations: paid,
        unappliedCents: 0,
        previousReturnedCents: 0,
        returnedCents: 15001,
        openFees: [],
      }),
    );
  });
});
