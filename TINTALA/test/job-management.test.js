import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Every fixture lives in temporary storage, never the local shop database.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tintala-job-management-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATA_DIR: tempDir,
  DB_FILE: 'job-management.sqlite',
  UPLOAD_DIR: path.join(tempDir, 'uploads'),
  SESSION_SECRET: 'tintala-isolated-job-management-test-secret',
  ALLOW_DEMO_SEED: 'false',
  ALLOW_PUBLIC_DEMO_LOGIN: 'false',
  EMAIL_ENABLED: 'false'
});

const { default: app } = await import('../src/app.js');
const { default: db } = await import('../src/db/database.js');

const password = 'JobManagementTest123!';
const users = {};
const cookies = {};
const orders = {};
let server;
let base;
let reportDate;
let todayUTC;
let yesterdayUTC;

function addOrder(key, status, createdAt, amount, customer = users.customer) {
  const result = db.prepare(`
    INSERT INTO job_orders (
      job_code, customer_id, created_by, title, file_name,
      paper_size, color_type, pages, copies, binding,
      unit_price, total_price, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(`TN-JM-${key.toUpperCase()}`, customer, customer,
    `Test ${key}`, `${key}.pdf`, 'A4', 'black_white', 1, 1,
    'none', amount, amount, status, createdAt, createdAt);
  const id = Number(result.lastInsertRowid);
  orders[key] = id;
  return id;
}

function addLog(orderId, oldStatus, newStatus, timestamp, actor) {
  db.prepare(`
    INSERT INTO status_logs (
      job_order_id, changed_by, old_status, new_status, note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).run(orderId, actor, oldStatus, newStatus, 'Test fixture', timestamp);
}

function addPayment(key, orderId, status, amount, paidAt, paymentId) {
  db.prepare(`
    INSERT INTO payment_transactions (
      job_order_id, reference_id, session_id, payment_id,
      amount, currency, status, paid_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'PHP', ?, ?, ?, ?)
  `).run(orderId, `REF-JM-${key}`, `SESSION-JM-${key}`, paymentId,
    amount, status, paidAt, yesterdayUTC, paidAt || yesterdayUTC);
}

async function login(key) {
  const response = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${key}@tintala.test`, password })
  });
  assert.equal(response.status, 200, `Login failed for ${key}`);
  const cookie = response.headers.get('set-cookie');
  assert.ok(cookie, `Missing session cookie for ${key}`);
  cookies[key] = cookie.split(';')[0];
  await response.json();
}

async function get(endpoint, role) {
  const headers = role ? { Cookie: cookies[role] } : {};
  const response = await fetch(`${base}${endpoint}`, { headers });
  return { status: response.status, body: await response.json() };
}

async function daily(role = 'owner') {
  const { status, body } = await get('/api/reports/daily-sales', role);
  assert.equal(status, 200);
  // Fixtures use the current PHT day. A test crossing midnight must be rerun.
  assert.equal(body.date, reportDate, 'PHT date changed during test execution');
  return body.data;
}

before(async () => {
  const hash = await bcrypt.hash(password, 4);
  const insert = db.prepare(
    'INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,?)'
  );
  for (const [key, role] of [
    ['owner', 'owner'], ['staff', 'staff'],
    ['customer', 'customer'], ['other', 'customer']
  ]) {
    users[key] = Number(insert.run(
      `Test ${key}`, `${key}@tintala.test`, hash, role
    ).lastInsertRowid);
  }

  // 00:00 PHT today is 16:00 UTC on the preceding calendar date.
  // Compare it with the final second of the preceding Philippine day.
  reportDate = db.prepare("SELECT date('now', '+8 hours') AS d").get().d;
  const start = new Date(`${reportDate}T00:00:00+08:00`).getTime();
  const sqliteTimestamp = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  todayUTC = sqliteTimestamp(start);
  yesterdayUTC = sqliteTimestamp(start - 1000);

  addOrder('pending', 'Pending', todayUTC, 25);
  addOrder('processing', 'Processing', todayUTC, 90);
  addOrder('ready', 'Ready', yesterdayUTC, 125);
  addOrder('releasedToday', 'Released', yesterdayUTC, 80);
  addOrder('releasedYesterday', 'Released', yesterdayUTC, 60);
  addOrder('cancelled', 'Cancelled', yesterdayUTC, 40, users.other);

  addLog(orders.pending, null, 'Pending', todayUTC, users.customer);
  addLog(orders.ready, null, 'Pending', yesterdayUTC, users.customer);
  addLog(orders.ready, 'Pending', 'Processing', todayUTC, users.staff);
  addLog(orders.ready, 'Processing', 'Ready', todayUTC, users.staff);
  addLog(orders.releasedToday, 'Ready', 'Released', todayUTC, users.owner);
  addLog(orders.releasedYesterday, 'Ready', 'Released', yesterdayUTC, users.staff);

  // Payment date is intentionally different from order date for the Ready order.
  addPayment('today', orders.ready, 'COMPLETED', 125, todayUTC, 'PAY-JM-TODAY');
  addPayment('old', orders.releasedToday, 'COMPLETED', 80, yesterdayUTC, 'PAY-JM-OLD');
  addPayment('older', orders.releasedYesterday, 'COMPLETED', 60, yesterdayUTC, 'PAY-JM-OLDER');
  addPayment('pending', orders.processing, 'PENDING', 90, null, null);
  addPayment('failed', orders.cancelled, 'FAILED', 40, todayUTC, null);
  addPayment('invalid', orders.pending, 'COMPLETED', 25, todayUTC, '');

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  for (const role of Object.keys(users)) await login(role);
});

after(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
  }
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('JM-01: daily order count uses the Philippine midnight boundary', async () => {
  const data = await daily();
  assert.equal(data.orders, 2);
});

test('JM-02: daily sales use completed payment date, not order creation date', async () => {
  const data = await daily();
  assert.equal(data.sales, 125);
  assert.equal(data.paidOrders, 1);
  assert.equal(data.paidTransactions, 1);
});

test('JM-03: active and per-status counters exclude finalized orders', async () => {
  const { overview } = await daily();
  assert.equal(overview.allJobs, 6);
  assert.equal(overview.activeJobs, 3);
  assert.equal(overview.pending, 1);
  assert.equal(overview.processing, 1);
  assert.equal(overview.ready, 1);
  assert.equal(overview.activeJobs, overview.pending + overview.processing + overview.ready);
});

test('JM-04: released today is based on release log date', async () => {
  const { overview } = await daily();
  assert.equal(overview.releasedToday, 1);
});

test('JM-05: staff can retrieve the same overview statistics', async () => {
  assert.deepEqual((await daily('staff')).overview, (await daily()).overview);
});

test('JM-06: customer cannot access management daily statistics', async () => {
  const result = await get('/api/reports/daily-sales', 'customer');
  assert.equal(result.status, 403);
});

test('JM-07: owner receives ordered status history with actor and timestamp', async () => {
  const { status, body } = await get(`/api/orders/${orders.ready}`, 'owner');
  assert.equal(status, 200);
  assert.equal(body.data.id, orders.ready);
  assert.deepEqual(body.history.map(log => log.new_status), ['Pending', 'Processing', 'Ready']);
  assert.deepEqual(body.history.map(log => log.created_at), [yesterdayUTC, todayUTC, todayUTC]);
  assert.equal(body.history[1].changed_by_name, 'Test staff');
  assert.ok(body.history[1].id < body.history[2].id);
});

test('JM-08: staff receives status history for an accessible order', async () => {
  const { status, body } = await get(`/api/orders/${orders.releasedToday}`, 'staff');
  assert.equal(status, 200);
  assert.equal(body.history.length, 1);
  assert.equal(body.history[0].new_status, 'Released');
  assert.equal(body.history[0].created_at, todayUTC);
});

test('JM-09: customers retain their own order response without management history', async () => {
  const own = await get(`/api/orders/${orders.ready}`, 'customer');
  assert.equal(own.status, 200);
  assert.equal(own.body.data.id, orders.ready);
  assert.equal(Object.hasOwn(own.body, 'history'), false);
  const other = await get(`/api/orders/${orders.ready}`, 'other');
  assert.equal(other.status, 404);
  assert.equal(Object.hasOwn(other.body, 'history'), false);
});

test('JM-10: unauthenticated order details and daily statistics are rejected', async () => {
  assert.equal((await get(`/api/orders/${orders.ready}`)).status, 401);
  assert.equal((await get('/api/reports/daily-sales')).status, 401);
});
