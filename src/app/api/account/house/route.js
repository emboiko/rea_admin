import { handleRoute } from '@/server/lib/http';
import { unlinkHouseholdFromLogin } from '@/server/lib/statements/accounts';

export const DELETE = handleRoute(async () => {
  const user = await unlinkHouseholdFromLogin();
  return Response.json({ user });
});
