import { requestJson } from '@/client/services/httpClient';

export const sessionService = {
  getCurrentUser: async () => {
    const payload = await requestJson('/api/session');
    return payload.user;
  },
  login: async ({ email, password }) => {
    const payload = await requestJson('/api/session', {
      method: 'POST',
      body: { email, password },
    });
    return payload.user;
  },
  requestReset: async (email) => {
    await requestJson('/api/password-reset', { method: 'POST', body: { email } });
  },
  completeReset: async ({ token, password }) => {
    await requestJson('/api/password-reset/complete', { method: 'POST', body: { token, password } });
  },
  logout: async () => {
    await requestJson('/api/session', { method: 'DELETE' });
  },
};
