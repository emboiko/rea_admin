const DAY_MS = 24 * 60 * 60 * 1000;

export class DateInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DateInputError';
  }
}

// A typed calendar date is stored at noon UTC so it reads as the same day anywhere in the US.
export const parsePaidOn = (value, now) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new DateInputError('Enter the date as YYYY-MM-DD.');
  }
  const paidAt = new Date(`${value}T12:00:00.000Z`);
  // JavaScript rolls February 31 over to March instead of rejecting it.
  if (Number.isNaN(paidAt.getTime()) || paidAt.toISOString().slice(0, 10) !== value) {
    throw new DateInputError('Enter a real date.');
  }
  if (paidAt.getTime() > now.getTime() + DAY_MS) {
    throw new DateInputError('The date received cannot be in the future.');
  }
  return paidAt;
};

export const calendarYearIn = (now, timeZone) => {
  return Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone }).format(now));
};
