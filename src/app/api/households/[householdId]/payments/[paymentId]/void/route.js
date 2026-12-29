import { handleRoute, readJsonBody } from '@/server/lib/http';
import { voidManualPayment } from '@/server/lib/ledger/entries';

export const POST = handleRoute(async (request, context) => {
  const params = await context.params;
  const body = await readJsonBody(request);
  const payment = await voidManualPayment(params.householdId, params.paymentId, body);
  return Response.json({ payment });
});
