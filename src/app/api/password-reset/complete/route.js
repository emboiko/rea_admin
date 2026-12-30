import { handleRoute, readJsonBody } from '@/server/lib/http';
import { completePasswordReset } from '@/server/lib/auth/passwordReset';

export const POST = handleRoute(async (request) => {
  const body = await readJsonBody(request);
  await completePasswordReset(body);
  return Response.json({ ok: true });
});
