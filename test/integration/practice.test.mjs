// Runs against a practice site with online payments off. See "Practice site test" in README.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const BASE = process.env.TEST_BASE_URL || 'http://localhost:3000';

const makeClient = () => {
  const jar = {};
  return async (method, path, body) => {
    const response = await fetch(BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        cookie: Object.entries(jar).map(([key, value]) => `${key}=${value}`).join('; '),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0];
      jar[pair.slice(0, pair.indexOf('='))] = pair.slice(pair.indexOf('=') + 1);
    }
    const text = await response.text();
    try {
      return { status: response.status, data: JSON.parse(text) };
    } catch {
      return { status: response.status, data: text };
    }
  };
};

test('practice site', async (t) => {
  // Several first visits at once must still make one set of houses.
  await Promise.all([1, 2, 3].map(() => makeClient()('GET', '/api/session')));
  const board = makeClient();
  const login = await board('POST', '/api/session', {
    email: process.env.BOOTSTRAP_PRESIDENT_EMAIL,
    password: process.env.BOOTSTRAP_PRESIDENT_PASSWORD,
  });
  assert.equal(login.status, 200);
  const ledger = async () => (await board('GET', '/api/ledger')).data.rows;
  const total = (rows) => rows.reduce((sum, row) => sum + row.totalOwedCents, 0);
  const startOver = (client, confirmation) => client('POST', '/api/practice/start-over', { confirmation });
  assert.equal((await startOver(board, 'START OVER')).status, 200);
  const fresh = await ledger();

  await t.test('starts with 100 houses in every state', async () => {
    assert.equal(fresh.length, 100);
    assert.equal(fresh[0].yearsOutstanding, 5);
    assert.ok(fresh.some((row) => row.totalOwedCents === 0));
  });

  await t.test('online payment is off and check payment still works', async () => {
    const { id, totalOwedCents } = fresh[0];
    const house = (await board('GET', `/api/households/${id}`)).data;
    const visitor = makeClient();
    const opened = await visitor('POST', '/api/statements/session', { payToken: house.payUrl.split('/pay/')[1] });
    assert.equal(opened.status, 200);
    assert.equal(opened.data.statement.takesOnlinePayments, false);
    assert.equal((await visitor('POST', '/api/statements/checkout', {})).status, 503);
    assert.equal((await board('GET', `/api/households/${id}/bill`)).data.bill.takesOnlinePayments, false);
    assert.equal((await board('POST', `/api/households/${id}/payments`, { method: 'check', amount: '10' })).status, 200);
    assert.equal((await ledger()).find((row) => row.id === id).totalOwedCents, totalOwedCents - 1000);
    const account = { email: `resident-${Date.now()}@example.com`, password: 'long enough' };
    assert.equal((await visitor('POST', '/api/statements/account', account)).status, 200);
    assert.equal((await visitor('GET', '/api/suggestions')).status, 403);
    assert.equal((await startOver(visitor, 'START OVER')).status, 403);
  });

  await t.test('members link to their houses, and signing out forgets the opened letter', async () => {
    const { id, mailingAddress } = fresh[1];
    const { payUrl } = (await board('GET', `/api/households/${id}`)).data;
    const resident = makeClient();
    await resident('POST', '/api/statements/session', { payToken: payUrl.split('/pay/')[1] });
    const email = `member-${Date.now()}@example.com`;
    assert.equal((await resident('POST', '/api/statements/account', { email, password: 'long enough' })).status, 200);
    const { members } = (await board('GET', '/api/members')).data;
    const member = members.find((item) => item.email === email);
    assert.equal(member.householdId, id);
    assert.equal(member.houseAddress, mailingAddress);
    assert.equal(members.find((item) => item.role === 'president').houseAddress, '');
    assert.equal((await resident('GET', '/api/statements/current')).status, 200);
    await resident('DELETE', '/api/session');
    assert.equal((await resident('GET', '/api/statements/current')).status, 401);
  });

  await t.test('a board member can take a wrong house off their login, and a homeowner cannot', async () => {
    const { id, totalOwedCents } = fresh[2];
    const { payUrl } = (await board('GET', `/api/households/${id}`)).data;
    const payToken = payUrl.split('/pay/')[1];
    assert.equal((await board('DELETE', '/api/account/house')).status, 409);
    await board('POST', '/api/statements/session', { payToken });
    assert.equal((await board('POST', '/api/statements/link')).status, 200);
    assert.equal((await board('DELETE', '/api/account/house')).status, 200);
    assert.equal((await board('GET', '/api/account')).status, 404);
    assert.equal((await ledger()).find((row) => row.id === id).totalOwedCents, totalOwedCents);
    const resident = makeClient();
    await resident('POST', '/api/statements/session', { payToken });
    const account = { email: `owner-${Date.now()}@example.com`, password: 'long enough' };
    assert.equal((await resident('POST', '/api/statements/account', account)).status, 200);
    assert.equal((await resident('DELETE', '/api/account/house')).status, 403);
    assert.equal((await makeClient()('DELETE', '/api/account/house')).status, 401);
  });

  await t.test('suggestions keep every answer', async () => {
    assert.equal((await makeClient()('GET', '/api/suggestions')).status, 401);
    assert.equal((await board('POST', '/api/suggestions', { text: ' ', fromName: 'A' })).status, 400);
    const text = `=Late fee, "after June" ${Date.now()}`;
    const added = await board('POST', '/api/suggestions', { text, fromName: 'A' });
    const suggestionId = added.data.suggestion.id;
    assert.equal((await board('POST', '/api/suggestions/answer', { suggestionId, status: 'maybe' })).status, 400);
    for (const status of ['yes', 'no']) {
      assert.equal((await board('POST', '/api/suggestions/answer', { suggestionId, status, note: 'why' })).status, 200);
    }
    const [first] = (await board('GET', '/api/suggestions')).data.suggestions;
    assert.equal(first.text, text);
    assert.equal(first.status, 'no');
    assert.deepEqual(first.answers.map((item) => item.status), ['yes', 'no']);
    const csv = (await board('GET', '/api/suggestions/export')).data;
    assert.ok(csv.includes('"\'=Late fee, ""after June""'));
  });

  await t.test('starting over needs the exact words, then restores the houses and keeps suggestions', async () => {
    assert.equal((await startOver(board, 'start over')).status, 400);
    assert.equal((await startOver(board, 'START OVER')).status, 200);
    const again = await ledger();
    assert.equal(again.length, 100);
    assert.equal(total(again), total(fresh));
    assert.ok((await board('GET', '/api/suggestions')).data.suggestions.length > 0);
  });
});
