'use client';

import { useCallback, useEffect, useState } from 'react';
import { suggestionService } from '@/client/services/suggestionService';

export const useSuggestions = () => {
  const [suggestions, setSuggestions] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  const reload = useCallback(async () => {
    setSuggestions(await suggestionService.list());
  }, []);

  useEffect(() => {
    const load = async () => {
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

  const run = async (action, successNotice) => {
    setErrorMessage('');
    setNotice('');
    try {
      await action();
      await reload();
      setNotice(successNotice);
      return true;
    } catch (error) {
      setErrorMessage(error.message);
      return false;
    }
  };

  return {
    suggestions,
    isLoading,
    errorMessage,
    notice,
    add: (input) => run(() => suggestionService.add(input), 'Added to the list.'),
    answer: (input) => run(() => suggestionService.answer(input), 'Answer saved.'),
    downloadCsv: () => run(() => suggestionService.downloadCsv(), 'Downloaded.'),
    startOver: (confirmation) => run(() => suggestionService.startOver(confirmation), 'The practice houses are back to how they started.'),
  };
};
