'use client';

import { useEffect, useState } from 'react';
import { annualService } from '@/client/services/annualService';

const countOf = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

export const useAnnual = () => {
  const [selectedYear, setSelectedYear] = useState(null);
  const [status, setStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  const loadStatus = async () => {
    const nextStatus = await annualService.getStatus(selectedYear);
    setStatus(nextStatus);
    return nextStatus;
  };

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      setErrorMessage('');
      setNotice('');
      setIsLoading(true);
      setStatus(null);
      try {
        const nextStatus = await annualService.getStatus(selectedYear);
        if (!isCurrent) {
          return;
        }
        setStatus(nextStatus);
      } catch (error) {
        if (!isCurrent) {
          return;
        }
        setErrorMessage(error.message);
      } finally {
        if (isCurrent) {
          setIsLoading(false);
        }
      }
    };
    load();
    return () => {
      isCurrent = false;
    };
  }, [selectedYear]);

  const saveAmount = async (amount) => {
    setErrorMessage('');
    setNotice('');
    if (!status) {
      setErrorMessage('The current year is still loading.');
      return;
    }
    const requestedYear = status.year;
    try {
      await annualService.setAmount({ year: requestedYear, amount });
      const nextStatus = await loadStatus();
      if (nextStatus.year !== requestedYear) {
        return;
      }
      setNotice('Amount saved. Next, bill every house.');
    } catch (error) {
      setErrorMessage(error.message);
    }
  };

  const generate = async (confirmationYear) => {
    setErrorMessage('');
    setNotice('');
    if (!status) {
      setErrorMessage('The current year is still loading.');
      return;
    }
    const requestedYear = status.year;
    try {
      const result = await annualService.generate({
        year: requestedYear,
        confirmationYear,
      });
      const nextStatus = await loadStatus();
      if (nextStatus.year !== requestedYear) {
        return;
      }
      let noticeText = `Billed ${countOf(result.householdCount, 'house')}. Next, send the letters.`;
      if (result.skippedHouseholdCount === 1) {
        noticeText = `${noticeText} 1 house already had dues for this year and was left unchanged.`;
      } else if (result.skippedHouseholdCount > 1) {
        noticeText = `${noticeText} ${result.skippedHouseholdCount} houses already had dues for this year and were left unchanged.`;
      }
      setNotice(noticeText);
    } catch (error) {
      setErrorMessage(error.message);
    }
  };

  const undo = async ({ confirmationYear, reason }) => {
    setErrorMessage('');
    setNotice('');
    try {
      const result = await annualService.undo({ year: status.year, confirmationYear, reason });
      await loadStatus();
      setNotice(`Undone for ${countOf(result.householdCount, 'house')}. You can change the amount and bill again.`);
    } catch (error) {
      setErrorMessage(error.message);
    }
  };

  const sendEmail = async () => {
    setErrorMessage('');
    setNotice('');
    if (!status) {
      setErrorMessage('The current year is still loading.');
      return;
    }
    const requestedYear = status.year;
    try {
      const result = await annualService.sendEmail(requestedYear);
      const nextStatus = await loadStatus();
      if (nextStatus.year !== requestedYear) {
        return;
      }
      let noticeText = `Sent ${countOf(result.sentCount, 'email')}.`;
      if (result.failedCount > 0) {
        noticeText = `${noticeText} ${result.failedCount} could not be sent.`;
      }
      if (result.remainingCount > 0) {
        noticeText = `${noticeText} ${result.remainingCount} are still waiting. Press the button again to send them.`;
      }
      setNotice(noticeText);
    } catch (error) {
      setErrorMessage(error.message);
    }
  };

  return { selectYear: setSelectedYear, status, isLoading, errorMessage, notice, saveAmount, generate, undo, sendEmail };
};
