import { handleRoute, readJsonBody } from '@/server/lib/http';
import { undoAnnualAssessments } from '@/server/lib/ledger/annual';

export const POST = handleRoute(async (request) => {
  const body = await readJsonBody(request);
  const result = await undoAnnualAssessments(body);
  return Response.json(result);
});
