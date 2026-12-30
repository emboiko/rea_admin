import { handleRoute } from '@/server/lib/http';
import { exportSuggestionsCsv } from '@/server/lib/suggestions/suggestions';

export const GET = handleRoute(async () => {
  const csv = await exportSuggestionsCsv();
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="suggestions.csv"',
    },
  });
});
