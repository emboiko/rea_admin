import { handleRoute } from '@/server/lib/http';
import { linkHouseholdToLogin } from '@/server/lib/statements/accounts';

export const POST = handleRoute(async () => {
  const user = await linkHouseholdToLogin();
  return Response.json({ user });
});
