// The streets are real. House numbers start at 501 so that no made-up debt lands on a neighbor's address.
const STREETS = ['Redfield Circle', 'Hubbard Court', 'Jewell Lane', 'Quincy Drive', 'Floyd Road'];
const FIRST_NAMES = ['Ada', 'Ben', 'Clara', 'Dan', 'Elsie', 'Frank', 'Grace', 'Hal', 'Iris', 'Jack'];
const LAST_NAMES = ['Finch', 'Maple', 'Brook', 'Heron', 'Birch', 'Marsh', 'Wren', 'Alder', 'Stone', 'Fern'];
// Lots 99 to 101 are common land in the real neighborhood.
const LOTS = [...Array.from({ length: 98 }, (item, index) => index + 1), 102, 103];
const NEW_BUILD_LOT = 102;
const YEAR_COUNT = 5;

const onDay = (year, month, day) => new Date(Date.UTC(year, month - 1, day, 12));

const duesFor = (yearsAgo) => {
  if (yearsAgo === 0) {
    return 8000;
  }
  if (yearsAgo <= 2) {
    return 7500;
  }
  return 7000;
};

// How many of the newest years a house has not paid. Most houses are paid up, as a real street would be.
const unpaidYears = (index) => {
  if (index % 25 === 7) {
    return YEAR_COUNT;
  }
  if (index % 25 === 13) {
    return 3;
  }
  if (index % 10 === 4) {
    return 2;
  }
  if (index % 5 === 1) {
    return 1;
  }
  return 0;
};

// Returns plain records. Every payment points at its dues by year, and the caller adds database ids.
export const makePracticeHouses = (lastYear) => {
  return LOTS.map((lot, index) => {
    const firstName = FIRST_NAMES[index % 10];
    const lastName = LAST_NAMES[Math.floor(index / 10)];
    const years = [];
    const firstYear = lot >= NEW_BUILD_LOT ? lastYear : lastYear - YEAR_COUNT + 1;
    for (let year = firstYear; year <= lastYear; year += 1) {
      years.push(year);
    }
    const unpaid = Math.min(unpaidYears(index), years.length);
    const dues = years.map((year) => ({
      year,
      amountCents: duesFor(lastYear - year),
      billedAt: onDay(year, 1, 15),
    }));
    const payments = dues.slice(0, dues.length - unpaid).map((charge) => ({
      amountCents: charge.amountCents,
      method: index % 12 === 0 ? 'cash' : 'check',
      checkNumber: index % 12 === 0 ? '' : String(1000 + index * 7 + (charge.year - firstYear)),
      paidAt: onDay(charge.year, 2 + (index % 4), 1 + ((index * 3) % 27)),
      appliesTo: [{ year: charge.year, amountCents: charge.amountCents }],
    }));
    if (unpaid > 0 && index % 3 === 1) {
      const charge = dues[dues.length - unpaid];
      payments.push({
        amountCents: 4000,
        method: 'check',
        checkNumber: String(3000 + index),
        paidAt: onDay(charge.year, 5, 20),
        appliesTo: [{ year: charge.year, amountCents: 4000 }],
      });
    }
    if (index % 25 === 13) {
      const charge = dues[dues.length - unpaid];
      payments.push({
        amountCents: charge.amountCents,
        method: 'check',
        checkNumber: String(4000 + index),
        paidAt: onDay(charge.year, 3, 3),
        appliesTo: [],
        cancelledAt: onDay(charge.year, 3, 12),
        cancelReason: 'The check bounced',
      });
    }
    return {
      streetAddress: `${501 + Math.floor(index / STREETS.length)} ${STREETS[index % STREETS.length]}`,
      lotNumber: String(lot),
      occupantName: `${firstName} ${lastName}`,
      billingEmail: index % 4 === 3 ? '' : `${firstName}.${lastName}@example.com`.toLowerCase(),
      dues,
      payments,
    };
  });
};
