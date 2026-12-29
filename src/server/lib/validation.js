import { HttpError } from '@/server/lib/http';
import { billableYearsIn, calendarYearIn } from '@/shared/dates';
import { MoneyError, parseDollarsToCents } from '@/shared/money';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmail = (value) => {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'Enter a valid email address.');
  }
  const email = value.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 200) {
    throw new HttpError(400, 'Enter a valid email address.');
  }
  return email;
};

export const optionalEmail = (value) => {
  if (typeof value !== 'string') {
    return '';
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }
  return normalizeEmail(trimmed);
};

export const requireYear = (value) => {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 1990 || year > 2100) {
    throw new HttpError(400, 'Enter a valid year.');
  }
  return year;
};

const associationTimeZone = () => {
  return process.env.ASSOCIATION_TIME_ZONE || 'America/New_York';
};

// Hosts usually run in UTC, which reaches the new year hours before the neighborhood does.
export const currentCalendarYear = () => {
  return calendarYearIn(new Date(), associationTimeZone());
};

export const billableYears = () => {
  return billableYearsIn(new Date(), associationTimeZone());
};

export const requireBillableYear = (value) => {
  const year = requireYear(value);
  if (!billableYears().includes(year)) {
    throw new HttpError(400, 'Dues can only be billed for this year, or for next year from November on.');
  }
  return year;
};

export const requirePositiveMoney = (value) => {
  if (typeof value !== 'string') {
    throw new HttpError(400, 'Enter an amount like 120.25.');
  }
  let cents = 0;
  try {
    cents = parseDollarsToCents(value);
  } catch (error) {
    if (error instanceof MoneyError) {
      throw new HttpError(400, error.message);
    }
    throw error;
  }
  if (cents <= 0) {
    throw new HttpError(400, 'Amount must be greater than zero.');
  }
  return cents;
};

export const requireText = (value, label, maxLength) => {
  if (typeof value !== 'string') {
    throw new HttpError(400, `Enter a ${label}.`);
  }
  const text = value.trim().replace(/\s+/g, ' ');
  if (!text) {
    throw new HttpError(400, `Enter a ${label}.`);
  }
  if (text.length > maxLength) {
    throw new HttpError(400, `${label} is too long.`);
  }
  return text;
};

export const optionalText = (value, maxLength) => {
  if (typeof value !== 'string') {
    return '';
  }
  const text = value.trim().replace(/\s+/g, ' ');
  if (text.length > maxLength) {
    throw new HttpError(400, 'That value is too long.');
  }
  return text;
};

export const requirePassword = (value) => {
  if (typeof value !== 'string' || value.length < 10 || value.length > 200) {
    throw new HttpError(400, 'Password must be at least 10 characters.');
  }
  return value;
};

export const requireObjectId = (value, label) => {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new HttpError(400, `Choose a valid ${label}.`);
  }
  return value;
};
