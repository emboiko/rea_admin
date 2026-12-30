'use client';

import { useCallback, useEffect, useState } from 'react';
import { householdService } from '@/client/services/householdService';

export const useHousehold = (householdId) => {
  const [detail, setDetail] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  const reload = useCallback(async () => {
    const nextDetail = await householdService.getDetail(householdId);
    setDetail(nextDetail);
  }, [householdId]);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      setErrorMessage('');
      try {
        await reload();
      } catch (error) {
        setErrorMessage(error.message);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, [reload]);

  const runAction = async (action, successNotice) => {
    setErrorMessage('');
    setNotice('');
    try {
      await action();
      await reload();
      if (successNotice) {
        setNotice(successNotice);
      }
      return true;
    } catch (error) {
      setErrorMessage(error.message);
      return false;
    }
  };

  return {
    detail,
    isLoading,
    errorMessage,
    notice,
    saveDetails: (body) => runAction(() => householdService.updateDetails(householdId, body), 'House details saved.'),
    addAssessment: (body) => runAction(() => householdService.addAssessment(householdId, body), 'Dues record added.'),
    voidAssessment: (assessmentId, reason) => runAction(() => householdService.voidAssessment(householdId, assessmentId, reason), 'Dues voided.'),
    voidPayment: (paymentId, reason) => runAction(() => householdService.voidPayment(householdId, paymentId, reason), 'Payment cancelled. The dues it covered are open again.'),
    recordPayment: (body) => runAction(() => householdService.recordPayment(householdId, body), 'Payment recorded.'),
    removeHouse: async () => {
      setErrorMessage('');
      setNotice('');
      try {
        await householdService.remove(householdId);
        return true;
      } catch (error) {
        setErrorMessage(error.message);
        return false;
      }
    },
    rotateLink: () => runAction(() => householdService.rotateLink(householdId), 'Private link replaced. Old letters no longer work.'),
    archiveLogin: () => runAction(() => householdService.archiveLogin(householdId), 'Login archived.'),
    resendEmail: () => runAction(() => householdService.resendEmail(householdId), 'Email sent.'),
  };
};
