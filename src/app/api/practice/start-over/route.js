import { handleRoute, readJsonBody } from '@/server/lib/http';
import { startOver } from '@/server/lib/suggestions/practice';

export const POST = handleRoute(async (request) => {
  const body = await readJsonBody(request);
  const result = await startOver(body);
  return Response.json(result);
});
