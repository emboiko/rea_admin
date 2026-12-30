import Stripe from 'stripe';
import { isOnlinePaymentOn, parsePaymentMethods } from '@/shared/onlinePayments';
import { HttpError } from '@/server/lib/http';

// A form left open holds an old total. Stripe allows 30 minutes to 24 hours.
const CHECKOUT_LIFETIME_SECONDS = 60 * 60;

let stripeClient;

const getStripe = () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new HttpError(503, 'Online payment is not available yet.');
  }
  if (!stripeClient) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
};

export const stripeAdapter = {
  // Only new payments stop when this is off. The webhook still records money Stripe already has.
  canTakePayments: () => {
    return isOnlinePaymentOn(process.env.ONLINE_PAYMENTS)
      && Boolean(process.env.STRIPE_SECRET_KEY && process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
  },
  paymentMethods: () => {
    return parsePaymentMethods(process.env.STRIPE_PAYMENT_METHODS);
  },
  createCheckoutSession: async ({ amountCents, householdId, mailingAddress, receiptSecret, appUrl }) => {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_LIFETIME_SECONDS,
      ui_mode: 'embedded_page',
      mode: 'payment',
      payment_method_types: stripeAdapter.paymentMethods(),
      client_reference_id: String(householdId),
      return_url: `${appUrl}/pay/receipt/${receiptSecret}?session_id={CHECKOUT_SESSION_ID}`,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: amountCents,
            product_data: {
              name: 'Redfield Estates dues',
            },
          },
        },
      ],
      payment_intent_data: {
        description: `Redfield Estates dues, ${mailingAddress}`,
        metadata: { householdId: String(householdId) },
      },
      metadata: {
        householdId: String(householdId),
        receiptSecret,
        amountCents: String(amountCents),
      },
    });
    if (!session.client_secret) {
      throw new HttpError(502, 'Stripe did not return a payment form.');
    }
    return {
      id: session.id,
      clientSecret: session.client_secret,
    };
  },
  // Reads the current totals instead of trusting event order, so late or repeated events are harmless.
  getReturnedCents: async (paymentIntentId) => {
    const stripe = getStripe();
    let refundedCents = 0;
    for await (const refund of stripe.refunds.list({ payment_intent: paymentIntentId, limit: 100 })) {
      if (refund.status !== 'failed' && refund.status !== 'canceled') {
        refundedCents += refund.amount;
      }
    }
    // Balance transactions show what was really withdrawn (negative) and given back (positive). An inquiry has none.
    let disputedCents = 0;
    for await (const dispute of stripe.disputes.list({ payment_intent: paymentIntentId, limit: 100 })) {
      for (const balanceTransaction of dispute.balance_transactions || []) {
        disputedCents -= balanceTransaction.amount;
      }
    }
    return { refundedCents, disputedCents: Math.max(0, disputedCents) };
  },
  constructWebhookEvent: (rawBody, signature) => {
    const stripe = getStripe();
    if (!process.env.STRIPE_WEBHOOK_SECRET) {
      throw new HttpError(500, 'STRIPE_WEBHOOK_SECRET is not configured.');
    }
    if (!signature) {
      throw new HttpError(400, 'Missing Stripe signature.');
    }
    try {
      return stripe.webhooks.constructEvent(
        rawBody,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      throw new HttpError(400, 'Stripe signature could not be verified.');
    }
  },
};
