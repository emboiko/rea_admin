// Runs against a real server and database. See "Integration test" in README.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import Stripe from 'stripe';

const BASE = process.env.TEST_BASE_URL || 'http://localhost:3000';
const FAKES = 'http://127.0.0.1:9999';
const RUN = Date.now().toString(36);
const stripe = new Stripe('sk_test_x');

const makeClient = () => {
  const jar = {};
  return async (method, path, body, headers = {}) => {
    const response = await fetch(BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        cookie: Object.entries(jar).map(([key, value]) => `${key}=${value}`).join('; '),
        ...headers,
      },
      body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0];
      jar[pair.slice(0, pair.indexOf('='))] = pair.slice(pair.indexOf('=') + 1);
    }
    const text = await response.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: response.status, data };
  };
};

let eventCount = 0;
const sendEvent = async (type, object) => {
  eventCount += 1;
  const payload = JSON.stringify({ id: `evt_${RUN}_${eventCount}`, object: 'event', type, data: { object } });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: process.env.STRIPE_WEBHOOK_SECRET,
  });
  const result = await makeClient()('POST', '/api/stripe/webhook', payload, { 'stripe-signature': signature });
  assert.equal(result.status, 200, JSON.stringify(result.data));
};
const checkout = (key, householdId, amount, paymentStatus = 'paid') => ({
  id: `cs_${RUN}_${key}`,
  payment_status: paymentStatus,
  amount_total: amount,
  payment_intent: `pi_${RUN}_${key}`,
  metadata: { householdId, receiptSecret: `receipt-secret-${RUN}-${key}` },
});
const setStripe = (state) => fetch(`${FAKES}/_set`, { method: 'POST', body: JSON.stringify(state) });
const mails = async () => (await fetch(`${FAKES}/_mails`)).json();

const board = makeClient();
let houseCount = 0;
const addHouse = async (extra = {}) => {
  houseCount += 1;
  const result = await board('POST', '/api/households', {
    streetAddress: `${houseCount} Test Rd ${RUN}`,
    lotNumber: String(houseCount),
    ...extra,
  });
  assert.equal(result.status, 200);
  return result.data.household.id;
};
const addDues = (id, year, amount) => board('POST', `/api/households/${id}/assessments`, { year, amount });
const pay = (id, body) => board('POST', `/api/households/${id}/payments`, { method: 'check', ...body });
const detail = async (id) => (await board('GET', `/api/households/${id}`)).data;
const owed = async (id) => (await detail(id)).summary.totalOwedCents;
const openStatement = async (id) => {
  const visitor = makeClient();
  const code = (await detail(id)).payUrl.split('/pay/')[1];
  const result = await visitor('POST', '/api/statements/session', { payToken: code });
  assert.equal(result.status, 200);
  return visitor;
};

test('ledger', async (t) => {
  const login = await board('POST', '/api/session', {
    email: process.env.BOOTSTRAP_PRESIDENT_EMAIL,
    password: process.env.BOOTSTRAP_PRESIDENT_PASSWORD,
  });
  assert.equal(login.status, 200);
  await setStripe({});

  await t.test('one form submitted three times is one payment', async () => {
    const id = await addHouse();
    await addDues(id, 2024, '200');
    const results = await Promise.all([1, 2, 3].map(() => pay(id, { amount: '50', requestId: `r-${RUN}` })));
    assert.deepEqual(results.map((result) => result.status), [200, 200, 200]);
    assert.equal((await detail(id)).payments.length, 1);
    assert.equal(await owed(id), 15000);
  });

  await t.test('payments made at the same moment never exceed the balance', async () => {
    const id = await addHouse();
    await addDues(id, 2024, '100');
    const results = await Promise.all([1, 2, 3].map(() => pay(id, { amount: '100' })));
    assert.equal(results.filter((result) => result.status === 200).length, 1);
  });

  await t.test('cancelling a payment reopens its dues and keeps the record', async () => {
    const id = await addHouse();
    await addDues(id, 2023, '70');
    await addDues(id, 2024, '70');
    await pay(id, { amount: '100', checkNumber: '12' });
    let view = await detail(id);
    assert.equal(view.assessments.find((item) => item.year === 2023).status, 'paid');
    const paymentId = view.payments[0].id;
    const path = `/api/households/${id}/payments/${paymentId}/void`;
    assert.equal((await board('POST', path, { reason: ' ' })).status, 400);
    const both = await Promise.all([board('POST', path, { reason: 'Bounced' }), board('POST', path, { reason: 'Bounced' })]);
    assert.deepEqual(both.map((result) => result.status).sort(), [200, 409]);
    view = await detail(id);
    assert.equal(view.summary.totalOwedCents, 14000);
    assert.equal(view.assessments.find((item) => item.year === 2023).status, 'open');
    assert.equal(view.payments[0].status, 'voided');
    assert.equal(view.payments[0].voidReason, 'Bounced');
    assert.equal(view.payments[0].voidedBy, process.env.BOOTSTRAP_PRESIDENT_EMAIL);
  });

  await t.test('voided dues can be entered again at the right amount', async () => {
    const id = await addHouse();
    await addDues(id, 2024, '700');
    const wrong = (await detail(id)).assessments[0].id;
    assert.equal((await board('POST', `/api/households/${id}/assessments/${wrong}/void`, { reason: 'Typo' })).status, 200);
    assert.equal((await addDues(id, 2024, '70')).status, 200);
    assert.equal((await addDues(id, 2024, '70')).status, 409);
    assert.equal(await owed(id), 7000);
    assert.equal((await detail(id)).assessments.length, 2);
  });

  await t.test('checkout takes all or part, and never more than the balance', async () => {
    const id = await addHouse();
    await addDues(id, 2023, '70');
    await addDues(id, 2024, '70');
    const visitor = await openStatement(id);
    const start = (body) => visitor('POST', '/api/statements/checkout', body);
    assert.equal((await start({})).status, 200);
    assert.equal((await start({ amount: '50' })).status, 200);
    const sessions = await (await fetch(`${FAKES}/_sessions`)).json();
    const amounts = sessions.slice(-2).map((item) => item['line_items[0][price_data][unit_amount]']);
    assert.deepEqual(amounts, ['14000', '5000']);
    assert.equal(sessions.at(-1)['payment_method_types[0]'], 'us_bank_account');
    for (const amount of ['140.01', '0', '-5', '0.50', 'abc', '1e3', 50]) {
      assert.equal((await start({ amount })).status, 400, String(amount));
    }
    await sendEvent('checkout.session.completed', checkout('part', id, 5000));
    const view = await detail(id);
    assert.equal(view.summary.totalOwedCents, 9000);
    assert.deepEqual(view.payments[0].appliedTo, [{ year: 2023, amountCents: 5000 }]);
  });

  await t.test('a second charge for the same dues is kept and flagged for refund', async () => {
    const id = await addHouse();
    await addDues(id, 2024, '70');
    await Promise.all([
      sendEvent('checkout.session.completed', checkout('two-a', id, 7000)),
      sendEvent('checkout.session.completed', checkout('two-b', id, 7000)),
    ]);
    const view = await detail(id);
    assert.equal(view.summary.totalOwedCents, 0);
    assert.deepEqual(view.payments.map((item) => item.unappliedCents).sort(), [0, 7000]);
    // Refund whichever one was extra. The house must still owe nothing.
    for (const key of ['two-a', 'two-b']) {
      const receipt = (await makeClient()('GET', `/api/receipts/receipt-secret-${RUN}-${key}`)).data.receipt;
      if (receipt.unappliedCents === 7000) {
        await setStripe({ refunds: { [`pi_${RUN}_${key}`]: [{ amount: 7000, status: 'succeeded' }] } });
        await sendEvent('charge.refunded', { payment_intent: `pi_${RUN}_${key}` });
      }
    }
    const after = await detail(id);
    assert.equal(after.summary.totalOwedCents, 0);
    assert.deepEqual(after.payments.map((item) => item.unappliedCents), [0, 0]);
  });

  await t.test('a bank payment clears later, blocks a second one, and can bounce afterward', async () => {
    const id = await addHouse();
    await addDues(id, 2024, '70');
    const visitor = await openStatement(id);
    await sendEvent('checkout.session.completed', checkout('ach', id, 7000, 'unpaid'));
    assert.equal(await owed(id), 7000);
    assert.equal((await visitor('POST', '/api/statements/checkout', {})).status, 409);
    await sendEvent('checkout.session.async_payment_succeeded', checkout('ach', id, 7000));
    assert.equal(await owed(id), 0);
    const intent = `pi_${RUN}_ach`;
    await setStripe({ disputes: { [intent]: [{ balance_transactions: [{ amount: -7000 }] }] } });
    await Promise.all([
      sendEvent('charge.dispute.created', { payment_intent: intent }),
      sendEvent('charge.dispute.funds_withdrawn', { payment_intent: intent }),
    ]);
    let view = await detail(id);
    assert.equal(view.summary.totalOwedCents, 7000);
    assert.equal(view.payments[0].disputedCents, 7000);
    assert.equal(view.payments[0].returns.length, 1);
    await setStripe({ disputes: { [intent]: [{ balance_transactions: [{ amount: -7000 }, { amount: 7000 }] }] } });
    await sendEvent('charge.dispute.funds_reinstated', { payment_intent: intent });
    view = await detail(id);
    assert.equal(view.summary.totalOwedCents, 0);
    assert.equal(view.assessments[0].status, 'paid');
  });

  await t.test('an inquiry moves no money and a failed refund is put back', async () => {
    const id = await addHouse();
    await addDues(id, 2024, '70');
    await sendEvent('checkout.session.completed', checkout('ref', id, 7000));
    const intent = `pi_${RUN}_ref`;
    await setStripe({ disputes: { [intent]: [{ status: 'warning_needs_response', balance_transactions: [] }] } });
    await sendEvent('charge.dispute.created', { payment_intent: intent });
    assert.equal(await owed(id), 0);
    await setStripe({ refunds: { [intent]: [{ amount: 2000, status: 'pending' }] } });
    await sendEvent('charge.refunded', { payment_intent: intent });
    assert.equal(await owed(id), 2000);
    await setStripe({ refunds: { [intent]: [{ amount: 2000, status: 'failed' }] } });
    await sendEvent('refund.failed', { payment_intent: intent });
    assert.equal(await owed(id), 0);
  });

  await t.test('a failed bank payment lets the house try again, and unrelated Stripe events are ignored', async () => {
    const id = await addHouse();
    await addDues(id, 2024, '70');
    await sendEvent('checkout.session.completed', checkout('nsf', id, 7000, 'unpaid'));
    await sendEvent('checkout.session.async_payment_failed', checkout('nsf', id, 7000, 'unpaid'));
    assert.equal(await owed(id), 7000);
    const visitor = await openStatement(id);
    assert.equal((await visitor('POST', '/api/statements/checkout', {})).status, 200);
    await sendEvent('charge.refunded', { payment_intent: 'pi_from_somewhere_else' });
    await sendEvent('checkout.session.completed', { ...checkout('other', id, 100), metadata: {} });
  });

  await t.test('only a house without history can be removed, and its address can be reused', async () => {
    const id = await addHouse({ streetAddress: `Mistake ${RUN}`, lotNumber: '' });
    await addDues(id, 2024, '70');
    assert.equal((await board('POST', `/api/households/${id}/remove`)).status, 409);
    const dues = (await detail(id)).assessments[0].id;
    await board('POST', `/api/households/${id}/assessments/${dues}/void`, { reason: 'Mistake' });
    assert.equal((await board('POST', `/api/households/${id}/remove`)).status, 200);
    await addHouse({ streetAddress: `Mistake ${RUN}`, lotNumber: '' });
  });

  await t.test('annual run: generate, undo, generate again, email once', async () => {
    const mailed = await addHouse({ billingEmail: 'house@example.com' });
    await addHouse({ billingEmail: 'unlisted@example.com' });
    const status = (await board('GET', '/api/annual')).data;
    const year = status.years.at(-1);
    assert.equal((await board('POST', '/api/annual/schedule', { year: year + 1, amount: '70' })).status, 400);
    assert.equal((await board('POST', '/api/annual/schedule', { year, amount: '7' })).status, 200);
    const both = await Promise.all([1, 2].map(() => board('POST', '/api/annual/generate', { year, confirmationYear: year })));
    assert.deepEqual(both.map((result) => result.status).sort(), [200, 409]);
    assert.equal((await board('POST', '/api/annual/undo', { year, confirmationYear: year, reason: 'Wrong amount' })).status, 200);
    assert.equal(await owed(mailed), 0);
    assert.equal((await board('POST', '/api/annual/schedule', { year, amount: '70' })).status, 200);
    assert.equal((await board('POST', '/api/annual/generate', { year, confirmationYear: year })).status, 200);
    assert.equal(await owed(mailed), 7000);
    const sends = await Promise.all([1, 2].map(() => board('POST', '/api/annual/email', { year })));
    assert.ok(sends.some((result) => result.status === 200), JSON.stringify(sends));
    const letters = (await mails()).filter((mail) => mail.includes('To: house@example.com'));
    assert.equal(letters.length, 1);
    assert.ok(!(await mails()).some((mail) => mail.includes('unlisted@example.com')));
    await pay(mailed, { amount: '1' });
    assert.equal((await board('POST', '/api/annual/undo', { year, confirmationYear: year, reason: 'No' })).status, 409);
  });

  await t.test('password reset works once and signs out old devices', async () => {
    const id = await addHouse();
    const resident = await openStatement(id);
    const email = 'resident@example.com';
    assert.equal((await resident('POST', '/api/statements/account', { email, password: 'first password' })).status, 200);
    const known = await makeClient()('POST', '/api/password-reset', { email });
    const unknown = await makeClient()('POST', '/api/password-reset', { email: `nobody-${RUN}@example.com` });
    assert.deepEqual(known, unknown);
    await new Promise((resolve) => setTimeout(resolve, 800));
    const mail = (await mails()).findLast((item) => item.includes(email));
    const token = mail.replace(/=\r\n/g, '').match(/reset-password\/([\w-]+)/)[1];
    const complete = () => makeClient()('POST', '/api/password-reset/complete', { token, password: 'second password' });
    const both = await Promise.all([complete(), complete()]);
    assert.deepEqual(both.map((result) => result.status).sort(), [200, 400]);
    assert.equal((await resident('GET', '/api/session')).data.user, null);
    assert.equal((await makeClient()('POST', '/api/session', { email, password: 'first password' })).status, 401);
    const again = makeClient();
    assert.equal((await again('POST', '/api/session', { email, password: 'second password' })).status, 200);
    for (const path of ['/api/ledger', '/api/bills', '/api/members', `/api/households/${id}`, '/api/annual', '/api/ledger/export']) {
      assert.equal((await again('GET', path)).status, 403, path);
      assert.equal((await makeClient()('GET', path)).status, 401, path);
    }
  });

  await t.test('the president can put their own house on their login', async () => {
    const id = await addHouse();
    const code = (await detail(id)).payUrl.split('/pay/')[1];
    await board('POST', '/api/statements/session', { payToken: code });
    const linked = await board('POST', '/api/statements/link');
    assert.ok([200, 409].includes(linked.status));
    assert.equal((await board('GET', '/api/account')).status, 200);
  });
});
