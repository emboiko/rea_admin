import { handleRoute, readJsonBody } from '@/server/lib/http';
import { answerSuggestion } from '@/server/lib/suggestions/suggestions';

export const POST = handleRoute(async (request) => {
  const body = await readJsonBody(request);
  const suggestion = await answerSuggestion(body);
  return Response.json({ suggestion });
});
