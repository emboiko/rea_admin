export class MoneyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MoneyError';
  }
}

export const assertCents = (value) => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new MoneyError('Amount must be a whole number of cents.');
  }
};

export const addCents = (leftCents, rightCents) => {
  assertCents(leftCents);
  assertCents(rightCents);
  const totalCents = leftCents + rightCents;
  if (!Number.isSafeInteger(totalCents)) {
    throw new MoneyError('That amount is too large.');
  }
  return totalCents;
};

export const sumCents = (amounts) => {
  let totalCents = 0;
  for (const amountCents of amounts) {
    totalCents = addCents(totalCents, amountCents);
  }
  return totalCents;
};

export const subtractCents = (leftCents, rightCents) => {
  assertCents(leftCents);
  assertCents(rightCents);
  if (rightCents > leftCents) {
    throw new MoneyError('Cannot subtract more cents than are available.');
  }
  return leftCents - rightCents;
};

const DOLLARS_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;

export const parseDollarsToCents = (input) => {
  if (typeof input !== 'string') {
    throw new MoneyError('Enter an amount like 120.25.');
  }
  let unsigned = input.trim();
  if (unsigned.startsWith('$')) {
    unsigned = unsigned.slice(1).trim();
  }
  const match = unsigned.match(DOLLARS_PATTERN);
  if (!match) {
    throw new MoneyError('Enter an amount like 120.25.');
  }
  const dollars = Number(match[1]);
  let centsText = '00';
  if (match[2]) {
    centsText = match[2];
    if (centsText.length === 1) {
      centsText = `${centsText}0`;
    }
  }
  const cents = Number(centsText);
  if (!Number.isSafeInteger(dollars)) {
    throw new MoneyError('That amount is too large.');
  }
  const totalCents = dollars * 100 + cents;
  if (!Number.isSafeInteger(totalCents)) {
    throw new MoneyError('That amount is too large.');
  }
  assertCents(totalCents);
  return totalCents;
};

export const formatCents = (cents) => {
  assertCents(cents);
  const dollars = Math.floor(cents / 100);
  const remainder = cents % 100;
  const dollarText = new Intl.NumberFormat('en-US').format(dollars);
  const remainderText = String(remainder).padStart(2, '0');
  return `$${dollarText}.${remainderText}`;
};

export const formatCentsPlain = (cents) => {
  assertCents(cents);
  const dollars = Math.floor(cents / 100);
  const remainder = cents % 100;
  const remainderText = String(remainder).padStart(2, '0');
  return `${dollars}.${remainderText}`;
};

export const allocateOldestFirst = (openFees, paymentCents) => {
  assertCents(paymentCents);
  if (paymentCents === 0) {
    throw new MoneyError('Payment amount must be greater than zero.');
  }
  const orderedFees = [...openFees].sort((leftFee, rightFee) => {
    if (leftFee.year !== rightFee.year) {
      return leftFee.year - rightFee.year;
    }
    const leftId = String(leftFee.id);
    const rightId = String(rightFee.id);
    if (leftId < rightId) {
      return -1;
    }
    if (leftId > rightId) {
      return 1;
    }
    return 0;
  });
  let remainingPaymentCents = paymentCents;
  const allocations = [];
  for (const openFee of orderedFees) {
    assertCents(openFee.remainingCents);
    if (openFee.remainingCents === 0) {
      continue;
    }
    if (remainingPaymentCents === 0) {
      break;
    }
    let appliedCents = openFee.remainingCents;
    if (appliedCents > remainingPaymentCents) {
      appliedCents = remainingPaymentCents;
    }
    allocations.push({
      id: openFee.id,
      amountCents: appliedCents,
    });
    remainingPaymentCents = subtractCents(remainingPaymentCents, appliedCents);
  }
  if (remainingPaymentCents !== 0) {
    throw new MoneyError('Payment is larger than the amount owed.');
  }
  return allocations;
};

// For money that has already been collected. It is never refused: whatever the open dues cannot absorb comes back as unappliedCents.
export const allocateCollected = (openFees, paymentCents) => {
  assertCents(paymentCents);
  const openCents = sumCents(openFees.map((openFee) => openFee.remainingCents));
  let appliedCents = paymentCents;
  if (appliedCents > openCents) {
    appliedCents = openCents;
  }
  let allocations = [];
  if (appliedCents > 0) {
    allocations = allocateOldestFirst(openFees, appliedCents);
  }
  return { allocations, unappliedCents: subtractCents(paymentCents, appliedCents) };
};

const trimNewestFirst = (allocations, removeCents) => {
  let leftToRemove = removeCents;
  const kept = [];
  for (const allocation of [...allocations].reverse()) {
    let amountCents = allocation.amountCents;
    let removedCents = leftToRemove;
    if (removedCents > amountCents) {
      removedCents = amountCents;
    }
    amountCents = subtractCents(amountCents, removedCents);
    leftToRemove = subtractCents(leftToRemove, removedCents);
    if (amountCents > 0) {
      kept.unshift({ id: allocation.id, amountCents });
    }
  }
  if (leftToRemove !== 0) {
    throw new MoneyError('More money was returned than was paid.');
  }
  return kept;
};

// Adjusts one payment when money goes back to the payer (refund, bank reversal) or comes back again (a won dispute).
// Returned money comes out of the unapplied part first, then off the newest dues.
export const applyReturnedChange = ({
  allocations,
  unappliedCents,
  previousReturnedCents,
  returnedCents,
  openFees,
}) => {
  if (returnedCents >= previousReturnedCents) {
    const removeCents = subtractCents(returnedCents, previousReturnedCents);
    let fromUnapplied = removeCents;
    if (fromUnapplied > unappliedCents) {
      fromUnapplied = unappliedCents;
    }
    return {
      allocations: trimNewestFirst(allocations, subtractCents(removeCents, fromUnapplied)),
      unappliedCents: subtractCents(unappliedCents, fromUnapplied),
    };
  }
  const restored = allocateCollected(openFees, subtractCents(previousReturnedCents, returnedCents));
  const amountById = new Map(allocations.map((item) => [String(item.id), item.amountCents]));
  const merged = allocations.map((item) => ({ ...item }));
  for (const item of restored.allocations) {
    if (amountById.has(String(item.id))) {
      const existing = merged.find((candidate) => String(candidate.id) === String(item.id));
      existing.amountCents = addCents(existing.amountCents, item.amountCents);
    } else {
      merged.push(item);
    }
  }
  return {
    allocations: merged,
    unappliedCents: addCents(unappliedCents, restored.unappliedCents),
  };
};
