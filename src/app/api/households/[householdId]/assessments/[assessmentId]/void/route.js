import { handleRoute, readJsonBody } from '@/server/lib/http';
import { voidAssessment } from '@/server/lib/ledger/entries';

export const POST = handleRoute(async (request, context) => {
  const params = await context.params;
  const body = await readJsonBody(request);
  const assessment = await voidAssessment(params.householdId, params.assessmentId, body);
  return Response.json({ assessment });
});
