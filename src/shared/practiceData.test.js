import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { makePracticeHouses } from './practiceData.js';

const sum = (items) => items.reduce((total, item) => total + item.amountCents, 0);

describe('makePracticeHouses', () => {
  const houses = makePracticeHouses(2026);

  it('makes 100 different houses that cannot be mistaken for real ones', () => {
    assert.equal(houses.length, 100);
    assert.equal(new Set(houses.map((house) => house.streetAddress)).size, 100);
    assert.equal(new Set(houses.map((house) => house.lotNumber)).size, 100);
    assert.equal(new Set(houses.map((house) => house.occupantName)).size, 100);
    for (const house of houses) {
      assert.match(house.streetAddress, /^5\d\d /);
      assert.ok(!['99', '100', '101'].includes(house.lotNumber));
      assert.ok(house.billingEmail === '' || house.billingEmail.endsWith('@example.com'));
    }
  });

  it('never pays more than was billed, and pays the oldest year first', () => {
    for (const house of houses) {
      let sawUnpaid = false;
      for (const charge of house.dues) {
        const applied = house.payments.flatMap((payment) => payment.appliesTo).filter((part) => part.year === charge.year);
        const paid = sum(applied);
        assert.ok(paid <= charge.amountCents);
        assert.ok(!(sawUnpaid && paid > 0), house.streetAddress);
        sawUnpaid = sawUnpaid || paid < charge.amountCents;
      }
      for (const payment of house.payments) {
        assert.equal(sum(payment.appliesTo), payment.cancelledAt ? 0 : payment.amountCents);
      }
    }
  });

  it('covers every situation the board will meet', () => {
    const owedYears = houses.map((house) => house.dues.filter((charge) => {
      return sum(house.payments.flatMap((payment) => payment.appliesTo).filter((part) => part.year === charge.year)) < charge.amountCents;
    }).length);
    for (const count of [0, 1, 2, 3, 5]) {
      assert.ok(owedYears.includes(count), String(count));
    }
    assert.ok(houses.some((house) => house.payments.some((payment) => payment.cancelledAt)));
    assert.ok(houses.some((house) => house.payments.some((payment) => payment.method === 'cash')));
    assert.ok(houses.some((house) => house.dues.length === 1));
  });
});
