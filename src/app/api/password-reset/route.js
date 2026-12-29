import { after } from 'next/server';
import { handleRoute, readJsonBody } from '@/server/lib/http';
import { checkResetRequest, sendResetEmail } from '@/server/lib/auth/passwordReset';

export const POST = handleRoute(async (request) => {
  const body = await readJsonBody(request);
  const email = checkResetRequest(body);
  after(() => sendResetEmail(email));
  return Response.json({ ok: true });
});
