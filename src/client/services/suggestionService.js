import { downloadFile, requestJson } from '@/client/services/httpClient';

export const suggestionService = {
  list: async () => {
    const payload = await requestJson('/api/suggestions');
    return payload.suggestions;
  },
  add: async ({ text, fromName }) => {
    await requestJson('/api/suggestions', { method: 'POST', body: { text, fromName } });
  },
  answer: async ({ suggestionId, status, note }) => {
    await requestJson('/api/suggestions/answer', { method: 'POST', body: { suggestionId, status, note } });
  },
  downloadCsv: async () => {
    await downloadFile('/api/suggestions/export', 'suggestions.csv');
  },
  startOver: async (confirmation) => {
    await requestJson('/api/practice/start-over', { method: 'POST', body: { confirmation } });
  },
};
