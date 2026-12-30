import { handleRoute, readJsonBody } from '@/server/lib/http';
import { addSuggestion, listSuggestions } from '@/server/lib/suggestions/suggestions';

export const GET = handleRoute(async () => {
  const suggestions = await listSuggestions();
  return Response.json({ suggestions });
});

export const POST = handleRoute(async (request) => {
  const body = await readJsonBody(request);
  const suggestion = await addSuggestion(body);
  return Response.json({ suggestion });
});
