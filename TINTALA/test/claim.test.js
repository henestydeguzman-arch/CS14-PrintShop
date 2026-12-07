
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

// ==========================================
// ISOLATED TEST ENVIRONMENT
// ==========================================

const tempDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'tintala-claim-test-')
);

process.env.NODE_ENV = 'test';
process.env.DATA_DIR = tempDir;
process.env.DB_FILE = 'claim-test.sqlite';
process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');
process.env.EMAIL_ENABLED = 'false';
process.env.SESSION_SECRET =
  crypto.randomBytes(32).toString('hex');

// Import the application only after setting
// the isolated database configuration.

const { default: db } = await import(
  '../src/db/database.js'
);

const { default: app } = await import(
  '../src/app.js'
);

let server;
let baseUrl;

let ownerCookie;
let staffCookie;
let customerCookie;
let otherCustomerCookie;

let ownerId;
let staffId;
let customerId;
let otherCustomerId;

const orders = {};

const TEST_PASSWORD = 'ClaimTest123!';

// ==========================================
// TEST DATA HELPERS
// ==========================================

function createUser(name, email, role, hash) {

  const result = db.prepare(`
    INSERT INTO users (
      name,
      email,
      password_hash,
      role
    )
    VALUES (?, ?, ?, ?)
  `).run(
    name,
    email,
    hash,
    role
  );

  return Number(result.lastInsertRowid);
}

function createOrder(
  code,
  status,
  paid,
  accountId = customerId
) {

  const result = db.prepare(`
    INSERT INTO job_orders (
      job_code,
      customer_id,
      created_by,
      title,
      file_name,
      paper_size,
      color_type,
      pages,
      copies,
      binding,
      unit_price,
      total_price,
      status,
      notes
    )
    VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
  `).run(
    code,
    accountId,
    accountId,
    'QR Test Document',
    'claim-test.pdf',
    'A4',
    'black_white',
    10,
    1,
    'none',
    2,
    20,
    status,
    'Automated QR claim test'
  );

  const id = Number(result.lastInsertRowid);

  if (paid) {

    db.prepare(`
      INSERT INTO payment_transactions (
        job_order_id,
        reference_id,
        session_id,
        payment_id,
        amount,
        currency,
        status,
        paid_at
      )
      VALUES (
        ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP
      )
    `).run(
      id,
      `REF-${code}`,
      `SESSION-${code}`,
      `PAYMENT-${code}`,
      20,
      'PHP',
      'COMPLETED'
    );

  }

  return {
    id,
    code
  };
}

// ==========================================
// AUTHENTICATION HELPERS
// ==========================================

async function login(email) {

  const response = await fetch(
    `${baseUrl}/api/auth/login`,
    {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        email,
        password: TEST_PASSWORD
      })
    }
  );

  assert.equal(response.status, 200);

  const cookie = response.headers.get('set-cookie');

  assert.ok(
    cookie,
    'Login should return a session cookie'
  );

  return cookie.split(';')[0];
}

async function verifyClaim(code, cookie) {

  return fetch(
    `${baseUrl}/api/claims/${encodeURIComponent(code)}`,
    {
      headers: cookie
        ? { Cookie: cookie }
        : {}
    }
  );
}

async function changeStatus(
  orderId,
  status,
  cookie
) {

  return fetch(
    `${baseUrl}/api/orders/${orderId}/status`,
    {
      method: 'PUT',

      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {})
      },

      body: JSON.stringify({
        status,
        note: 'Automated claim verification test'
      })
    }
  );
}

// ==========================================
// SETUP
// ==========================================

before(async () => {

  const hash = await bcrypt.hash(
    TEST_PASSWORD,
    4
  );

  ownerId = createUser(
    'Test Owner',
    'owner@claim.test',
    'owner',
    hash
  );

  staffId = createUser(
    'Test Staff',
    'staff@claim.test',
    'staff',
    hash
  );

  customerId = createUser(
    'Test Customer',
    'customer@claim.test',
    'customer',
    hash
  );

  otherCustomerId = createUser(
    'Other Customer',
    'other@claim.test',
    'customer',
    hash
  );

  orders.readyPaid = createOrder(
    'TN-TEST-READY',
    'Ready',
    true
  );

  orders.readyUnpaid = createOrder(
    'TN-TEST-UNPAID',
    'Ready',
    false
  );

  orders.processingPaid = createOrder(
    'TN-TEST-PROCESSING',
    'Processing',
    true
  );

  orders.cancelled = createOrder(
    'TN-TEST-CANCELLED',
    'Cancelled',
    true
  );

  orders.released = createOrder(
    'TN-TEST-RELEASED',
    'Released',
    true
  );

  orders.otherCustomer = createOrder(
    'TN-TEST-OTHER',
    'Ready',
    true,
    otherCustomerId
  );

  orders.staffRelease = createOrder(
    'TN-TEST-STAFF',
    'Ready',
    true
  );

  server = app.listen(0, '127.0.0.1');

  await new Promise((resolve, reject) => {

    server.once('listening', resolve);
    server.once('error', reject);

  });

  baseUrl =
    `http://127.0.0.1:${server.address().port}`;

  ownerCookie = await login('owner@claim.test');

  staffCookie = await login('staff@claim.test');

  customerCookie = await login(
    'customer@claim.test'
  );

  otherCustomerCookie = await login(
    'other@claim.test'
  );

});

// ==========================================
// CLEANUP
// ==========================================

after(async () => {

  try {

    if (server) {

      await new Promise((resolve, reject) => {

        server.close(error => {

          if (error) reject(error);
          else resolve();

        });

      });

    }

  } finally {

    db.close();

    fs.rmSync(tempDir, {
      recursive: true,
      force: true
    });

  }

});

// ==========================================
// CLAIM VERIFICATION TESTS
// ==========================================

test(
  'QR-01: Owner verifies paid and ready claim',
  async () => {

    const response = await verifyClaim(
      orders.readyPaid.code,
      ownerCookie
    );

    assert.equal(response.status, 200);

    const result = await response.json();

    assert.equal(
      result.data.job_code,
      orders.readyPaid.code
    );

    assert.equal(
      result.data.status,
      'Ready'
    );

    assert.equal(
      result.data.payment_status,
      'PAID'
    );

    assert.equal(
      result.data.can_release,
      true
    );

  }
);

test(
  'QR-02: Invalid claim format returns 400',
  async () => {

    const response = await verifyClaim(
      'INVALID@CODE!',
      ownerCookie
    );

    assert.equal(response.status, 400);

    const result = await response.json();

    assert.match(
      result.error,
      /valid claim code/i
    );

  }
);

test(
  'QR-03: Unknown claim code returns 404',
  async () => {

    const response = await verifyClaim(
      'TN-NOT-FOUND',
      ownerCookie
    );

    assert.equal(response.status, 404);

    const result = await response.json();

    assert.match(
      result.error,
      /no job order/i
    );

  }
);

test(
  'QR-04: Unauthenticated verification returns 401',
  async () => {

    const response = await verifyClaim(
      orders.readyPaid.code
    );

    assert.equal(response.status, 401);

  }
);

test(
  'QR-05: Customer verification returns 403',
  async () => {

    const response = await verifyClaim(
      orders.readyPaid.code,
      customerCookie
    );

    assert.equal(response.status, 403);

  }
);

test(
  'QR-06: Staff can verify customer claims',
  async () => {

    const response = await verifyClaim(
      orders.staffRelease.code,
      staffCookie
    );

    assert.equal(response.status, 200);

    const result = await response.json();

    assert.equal(
      result.data.can_release,
      true
    );

  }
);

// ==========================================
// ORDER RELEASE TESTS
// ==========================================

test(
  'QR-07: Owner releases paid and ready order',
  async () => {

    const response = await changeStatus(
      orders.readyPaid.id,
      'Released',
      ownerCookie
    );

    assert.equal(response.status, 200);

    const result = await response.json();

    assert.equal(
      result.data.status,
      'Released'
    );

    const order = db.prepare(`
      SELECT status
      FROM job_orders
      WHERE id = ?
    `).get(orders.readyPaid.id);

    assert.equal(
      order.status,
      'Released'
    );

  }
);

test(
  'QR-08: Unpaid order cannot be released',
  async () => {

    const response = await changeStatus(
      orders.readyUnpaid.id,
      'Released',
      ownerCookie
    );

    assert.equal(response.status, 409);

    const result = await response.json();

    assert.match(
      result.error,
      /payment/i
    );

    const order = db.prepare(`
      SELECT status
      FROM job_orders
      WHERE id = ?
    `).get(orders.readyUnpaid.id);

    assert.equal(order.status, 'Ready');

  }
);

test(
  'QR-09: Processing order cannot be released',
  async () => {

    const response = await changeStatus(
      orders.processingPaid.id,
      'Released',
      ownerCookie
    );

    assert.equal(response.status, 409);

    const result = await response.json();

    assert.match(
      result.error,
      /ready/i
    );

  }
);

test(
  'QR-10: Duplicate release is rejected',
  async () => {

    const response = await changeStatus(
      orders.released.id,
      'Released',
      ownerCookie
    );

    assert.equal(response.status, 409);

    const result = await response.json();

    assert.match(
      result.error,
      /already been released/i
    );

  }
);

test(
  'QR-11: Cancelled order cannot be released',
  async () => {

    const response = await changeStatus(
      orders.cancelled.id,
      'Released',
      ownerCookie
    );

    assert.equal(response.status, 409);

    const result = await response.json();

    assert.match(
      result.error,
      /cancelled/i
    );

  }
);

// ==========================================
// SECURITY AND AUTHORIZATION TESTS
// ==========================================

test(
  'QR-12: Customer cannot access another customer QR',
  async () => {

    const response = await fetch(
      `${baseUrl}/api/orders/${orders.otherCustomer.id}/qr`,
      {
        headers: {
          Cookie: customerCookie
        }
      }
    );

    assert.equal(response.status, 404);

  }
);

test(
  'QR-13: Released claim is no longer eligible',
  async () => {

    const response = await verifyClaim(
      orders.released.code,
      ownerCookie
    );

    assert.equal(response.status, 200);

    const result = await response.json();

    assert.equal(
      result.data.can_release,
      false
    );

    assert.match(
      result.data.message,
      /already been claimed/i
    );

  }
);

test(
  'QR-14: Released status cannot be reversed',
  async () => {

    const response = await changeStatus(
      orders.released.id,
      'Ready',
      ownerCookie
    );

    assert.equal(response.status, 409);

  }
);

test(
  'QR-15: Customer cannot release orders',
  async () => {

    const response = await changeStatus(
      orders.staffRelease.id,
      'Released',
      customerCookie
    );

    assert.equal(response.status, 403);

  }
);

test(
  'QR-16: Release creates a correct audit log',
  async () => {

    const log = db.prepare(`
      SELECT *
      FROM status_logs
      WHERE job_order_id = ?
        AND new_status = 'Released'
    `).get(orders.readyPaid.id);

    assert.ok(
      log,
      'Release audit log must exist'
    );

    assert.equal(
      log.changed_by,
      ownerId
    );

    assert.equal(
      log.old_status,
      'Ready'
    );

    assert.equal(
      log.new_status,
      'Released'
    );

  }
);

test(
  'QR-17: Staff can release an eligible order',
  async () => {

    const response = await changeStatus(
      orders.staffRelease.id,
      'Released',
      staffCookie
    );

    assert.equal(response.status, 200);

    const result = await response.json();

    assert.equal(
      result.data.status,
      'Released'
    );

    const log = db.prepare(`
      SELECT changed_by
      FROM status_logs
      WHERE job_order_id = ?
        AND new_status = 'Released'
    `).get(orders.staffRelease.id);

    assert.ok(log);

    assert.equal(
      log.changed_by,
      staffId
    );

  }
);

test(
  'QR-18: Unauthenticated release returns 401',
  async () => {

    const response = await changeStatus(
      orders.readyUnpaid.id,
      'Released'
    );

    assert.equal(response.status, 401);

  }
);

test(
  'QR-19: Other customer cannot view private QR',
  async () => {

    const response = await fetch(
      `${baseUrl}/api/orders/${orders.readyPaid.id}/qr`,
      {
        headers: {
          Cookie: otherCustomerCookie
        }
      }
    );

    assert.equal(response.status, 404);

  }
);


// ==========================================
// ADDITIONAL BUSINESS LOGIC TESTS
// ==========================================

test('BL-01: Owner can delete an unpaid pending order', async () => {

  const order = createOrder(
    'TN-TEST-DELETE-UNPAID',
    'Pending',
    false
  );

  const response = await fetch(
    `${baseUrl}/api/orders/${order.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: ownerCookie }
    }
  );

  assert.ok([200, 204].includes(response.status));

  const savedOrder = db.prepare(`
    SELECT id FROM job_orders WHERE id = ?
  `).get(order.id);

  assert.equal(savedOrder, undefined);

});

test('BL-02: Owner cannot delete a paid order', async () => {

  const order = createOrder(
    'TN-TEST-DELETE-PAID',
    'Pending',
    true
  );

  const response = await fetch(
    `${baseUrl}/api/orders/${order.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: ownerCookie }
    }
  );

  assert.equal(response.status, 409);

  assert.ok(
    db.prepare(`
      SELECT id FROM job_orders WHERE id = ?
    `).get(order.id)
  );

});

test('BL-03: Staff cannot delete job orders', async () => {

  const order = createOrder(
    'TN-TEST-STAFF-DELETE',
    'Pending',
    false
  );

  const response = await fetch(
    `${baseUrl}/api/orders/${order.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: staffCookie }
    }
  );

  assert.equal(response.status, 403);

});

test('BL-04: Customer cannot delete job orders', async () => {

  const order = createOrder(
    'TN-TEST-CUSTOMER-DELETE',
    'Pending',
    false
  );

  const response = await fetch(
    `${baseUrl}/api/orders/${order.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: customerCookie }
    }
  );

  assert.equal(response.status, 403);

});

test('BL-05: Staff cannot cancel job orders', async () => {

  const order = createOrder(
    'TN-TEST-STAFF-CANCEL',
    'Pending',
    false
  );

  const response = await changeStatus(
    order.id,
    'Cancelled',
    staffCookie
  );

  assert.equal(response.status, 403);

});

test('BL-06: Staff can update printing progress', async () => {

  const order = createOrder(
    'TN-TEST-STAFF-PROGRESS',
    'Pending',
    false
  );

  const response = await changeStatus(
    order.id,
    'Processing',
    staffCookie
  );

  assert.equal(response.status, 200);

  const savedOrder = db.prepare(`
    SELECT status FROM job_orders WHERE id = ?
  `).get(order.id);

  assert.equal(savedOrder.status, 'Processing');

});

test('BL-07: Owner can cancel an unpaid order', async () => {

  const order = createOrder(
    'TN-TEST-OWNER-CANCEL',
    'Pending',
    false
  );

  const response = await changeStatus(
    order.id,
    'Cancelled',
    ownerCookie
  );

  assert.equal(response.status, 200);

  const savedOrder = db.prepare(`
    SELECT status FROM job_orders WHERE id = ?
  `).get(order.id);

  assert.equal(savedOrder.status, 'Cancelled');

});

test('BL-08: Cancelled orders cannot be reopened', async () => {

  const order = createOrder(
    'TN-TEST-REOPEN',
    'Cancelled',
    false
  );

  const response = await changeStatus(
    order.id,
    'Pending',
    ownerCookie
  );

  assert.equal(response.status, 409);

});

test('BL-09: Daily sales excludes unpaid orders', async () => {

  const beforeResponse = await fetch(
    `${baseUrl}/api/reports/daily-sales`,
    {
      headers: { Cookie: ownerCookie }
    }
  );

  assert.equal(beforeResponse.status, 200);

  const beforeSales =
    (await beforeResponse.json()).data.sales;

  createOrder(
    'TN-TEST-SALES-UNPAID',
    'Pending',
    false
  );

  createOrder(
    'TN-TEST-SALES-PAID',
    'Ready',
    true
  );

  const afterResponse = await fetch(
    `${baseUrl}/api/reports/daily-sales`,
    {
      headers: { Cookie: ownerCookie }
    }
  );

  assert.equal(afterResponse.status, 200);

  const afterSales =
    (await afterResponse.json()).data.sales;

  assert.equal(afterSales - beforeSales, 20);

});

test('BL-10: Customer cannot access sales reports', async () => {

  const response = await fetch(
    `${baseUrl}/api/reports/daily-sales`,
    {
      headers: { Cookie: customerCookie }
    }
  );

  assert.equal(response.status, 403);

});

test('BL-11: Customer cannot retrieve unpaid claim QR', async () => {

  const order = createOrder(
    'TN-TEST-QR-UNPAID',
    'Ready',
    false
  );

  const response = await fetch(
    `${baseUrl}/api/orders/${order.id}/qr`,
    {
      headers: { Cookie: customerCookie }
    }
  );

  assert.equal(response.status, 409);

});

test('BL-12: Customer cannot retrieve processing claim QR', async () => {

  const order = createOrder(
    'TN-TEST-QR-PROCESSING',
    'Processing',
    true
  );

  const response = await fetch(
    `${baseUrl}/api/orders/${order.id}/qr`,
    {
      headers: { Cookie: customerCookie }
    }
  );

  assert.equal(response.status, 409);

});


// ==========================================
// PAYMENT WEBHOOK INTEGRATION TESTS
// ==========================================

const TEST_WEBHOOK_TOKEN = 'mock-webhook-token';

function createPendingPayment(code) {

  const order = createOrder(code, 'Pending', false);

  const referenceId = `REF-${code}`;
  const sessionId = `SESSION-${code}`;

  db.prepare(`
    INSERT INTO payment_transactions (
      job_order_id,
      reference_id,
      session_id,
      amount,
      currency,
      status
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    order.id,
    referenceId,
    sessionId,
    20,
    'PHP',
    'PENDING'
  );

  return {
    orderId: order.id,
    referenceId,
    sessionId
  };

}

function getPayment(referenceId) {

  return db.prepare(`
    SELECT *
    FROM payment_transactions
    WHERE reference_id = ?
  `).get(referenceId);

}

async function sendWebhook(
  payment,
  changes = {},
  token = TEST_WEBHOOK_TOKEN,
  event = 'payment_session.completed'
) {

  process.env.XENDIT_WEBHOOK_TOKEN =
    TEST_WEBHOOK_TOKEN;

  return fetch(
    `${baseUrl}/api/webhooks/xendit/payment-session`,
    {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json',
        'x-callback-token': token
      },

      body: JSON.stringify({
        event,

        data: {
          reference_id: payment.referenceId,
          payment_session_id: payment.sessionId,
          payment_id: `PAY-${payment.referenceId}`,
          amount: 20,
          currency: 'PHP',
          status: 'COMPLETED',
          ...changes
        }
      })
    }
  );

}

test('WH-01: Valid webhook completes payment', async () => {

  const payment = createPendingPayment(
    'TN-WH-SUCCESS'
  );

  const response = await sendWebhook(payment);

  assert.equal(response.status, 200);

  const saved = getPayment(payment.referenceId);

  assert.equal(saved.status, 'COMPLETED');
  assert.ok(saved.payment_id);
  assert.ok(saved.paid_at);

});

test('WH-02: Invalid webhook token is rejected', async () => {

  const payment = createPendingPayment(
    'TN-WH-TOKEN'
  );

  const response = await sendWebhook(
    payment,
    {},
    'invalid-token'
  );

  assert.equal(response.status, 401);

  assert.equal(
    getPayment(payment.referenceId).status,
    'PENDING'
  );

});

test('WH-03: Incorrect payment amount is rejected', async () => {

  const payment = createPendingPayment(
    'TN-WH-AMOUNT'
  );

  const response = await sendWebhook(
    payment,
    { amount: 999 }
  );

  assert.equal(response.status, 400);

  assert.equal(
    getPayment(payment.referenceId).status,
    'PENDING'
  );

});

test('WH-04: Incorrect currency is rejected', async () => {

  const payment = createPendingPayment(
    'TN-WH-CURRENCY'
  );

  const response = await sendWebhook(
    payment,
    { currency: 'USD' }
  );

  assert.equal(response.status, 400);

  assert.equal(
    getPayment(payment.referenceId).status,
    'PENDING'
  );

});

test('WH-05: Incorrect session ID is rejected', async () => {

  const payment = createPendingPayment(
    'TN-WH-SESSION'
  );

  const response = await sendWebhook(
    payment,
    { payment_session_id: 'invalid-session' }
  );

  assert.equal(response.status, 400);

  assert.equal(
    getPayment(payment.referenceId).status,
    'PENDING'
  );

});

test('WH-06: Duplicate webhook does not overwrite payment', async () => {

  const payment = createPendingPayment(
    'TN-WH-DUPLICATE'
  );

  const first = await sendWebhook(payment);

  assert.equal(first.status, 200);

  const original = getPayment(payment.referenceId);

  assert.equal(original.status, 'COMPLETED');

  const second = await sendWebhook(
    payment,
    { payment_id: 'different-payment-id' }
  );

  assert.equal(second.status, 200);

  const result = await second.json();

  assert.equal(result.alreadyProcessed, true);

  assert.deepEqual(
    getPayment(payment.referenceId),
    original
  );

});

test('WH-07: Expired webhook updates payment status', async () => {

  const payment = createPendingPayment(
    'TN-WH-EXPIRED'
  );

  const response = await sendWebhook(
    payment,
    { status: 'EXPIRED' },
    TEST_WEBHOOK_TOKEN,
    'payment_session.expired'
  );

  assert.equal(response.status, 200);

  assert.equal(
    getPayment(payment.referenceId).status,
    'EXPIRED'
  );

});

test('WH-08: Incomplete payment notification is rejected', async () => {

  const payment = createPendingPayment(
    'TN-WH-INCOMPLETE'
  );

  const response = await sendWebhook(
    payment,
    { payment_id: null }
  );

  assert.equal(response.status, 400);

  assert.equal(
    getPayment(payment.referenceId).status,
    'PENDING'
  );

});


// ==========================================
// SALES ANALYTICS INTEGRATION TESTS
// ==========================================

async function getSalesReport(period, date, cookie = ownerCookie) {

  const params = new URLSearchParams({ period });

  if (date) {
    params.set('date', date);
  }

  return fetch(
    `${baseUrl}/api/reports/sales?${params}`,
    {
      headers: cookie ? { Cookie: cookie } : {}
    }
  );

}

function createHistoricalSale(code, paidAt) {

  const order = createOrder(code, 'Ready', true);

  db.prepare(`
    UPDATE payment_transactions
    SET paid_at = ?
    WHERE job_order_id = ?
  `).run(paidAt, order.id);

  return order;

}

test('SA-01: Owner can access all reporting periods', async () => {

  for (const period of [
    'daily',
    'weekly',
    'monthly',
    'yearly',
    'all'
  ]) {

    const response = await getSalesReport(period);

    assert.equal(response.status, 200);

    const { data } = await response.json();

    assert.equal(data.period, period);
    assert.equal(data.timezone, 'Asia/Manila');
    assert.equal(typeof data.totalSales, 'number');
    assert.ok(Array.isArray(data.chart));
    assert.ok(Array.isArray(data.transactions));

  }

});

test('SA-02: Historical daily sales are accurate', async () => {

  createHistoricalSale(
    'TN-SA-DAILY',
    '2025-06-11 04:00:00'
  );

  const response = await getSalesReport(
    'daily',
    '2025-06-11'
  );

  assert.equal(response.status, 200);

  const { data } = await response.json();

  assert.equal(data.totalSales, 20);
  assert.equal(data.paidTransactions, 1);
  assert.equal(data.paidOrders, 1);
  assert.equal(data.averagePayment, 20);
  assert.equal(data.startDate, '2025-06-11');
  assert.equal(data.endDate, '2025-06-11');

});

test('SA-03: Weekly sales follow Monday to Sunday', async () => {

  createHistoricalSale(
    'TN-SA-MONDAY',
    '2025-06-09 04:00:00'
  );

  createHistoricalSale(
    'TN-SA-SUNDAY',
    '2025-06-15 04:00:00'
  );

  createHistoricalSale(
    'TN-SA-NEXTWEEK',
    '2025-06-16 04:00:00'
  );

  const response = await getSalesReport(
    'weekly',
    '2025-06-12'
  );

  assert.equal(response.status, 200);

  const { data } = await response.json();

  assert.equal(data.startDate, '2025-06-09');
  assert.equal(data.endDate, '2025-06-15');
  assert.equal(data.totalSales, 60);
  assert.equal(data.paidTransactions, 3);

});

test('SA-04: Monthly sales include only selected month', async () => {

  createHistoricalSale(
    'TN-SA-JULY',
    '2025-07-01 04:00:00'
  );

  const response = await getSalesReport(
    'monthly',
    '2025-06-15'
  );

  assert.equal(response.status, 200);

  const { data } = await response.json();

  assert.equal(data.startDate, '2025-06-01');
  assert.equal(data.endDate, '2025-06-30');
  assert.equal(data.totalSales, 80);
  assert.equal(data.paidTransactions, 4);

});

test('SA-05: Annual sales include all months in selected year', async () => {

  const response = await getSalesReport(
    'yearly',
    '2025-06-15'
  );

  assert.equal(response.status, 200);

  const { data } = await response.json();

  assert.equal(data.startDate, '2025-01-01');
  assert.equal(data.endDate, '2025-12-31');
  assert.equal(data.totalSales, 100);
  assert.equal(data.paidTransactions, 5);

  assert.deepEqual(
    data.chart.map(row => row.label),
    ['2025-06', '2025-07']
  );

});

test('SA-06: All-time sales exclude unpaid orders', async () => {

  const beforeResponse = await getSalesReport('all');
  assert.equal(beforeResponse.status, 200);

  const before = (await beforeResponse.json()).data;

  createOrder('TN-SA-UNPAID', 'Pending', false);
  createOrder('TN-SA-PAID', 'Ready', true);

  const afterResponse = await getSalesReport('all');
  assert.equal(afterResponse.status, 200);

  const after = (await afterResponse.json()).data;

  assert.equal(after.totalSales - before.totalSales, 20);

  assert.equal(
    after.paidTransactions - before.paidTransactions,
    1
  );

});

test('SA-07: Philippine timezone handles midnight correctly', async () => {

  createHistoricalSale(
    'TN-SA-TIMEZONE',
    '2025-08-10 16:30:00'
  );

  const response = await getSalesReport(
    'daily',
    '2025-08-11'
  );

  assert.equal(response.status, 200);

  const { data } = await response.json();

  assert.equal(data.totalSales, 20);
  assert.equal(data.chart[0].label, '00:00');

});

test('SA-08: Empty reporting period returns zero sales', async () => {

  const response = await getSalesReport(
    'monthly',
    '2024-01-01'
  );

  assert.equal(response.status, 200);

  const { data } = await response.json();

  assert.equal(data.totalSales, 0);
  assert.equal(data.paidTransactions, 0);
  assert.equal(data.averagePayment, 0);

  assert.deepEqual(data.chart, []);
  assert.deepEqual(data.transactions, []);

});

test('SA-09: Invalid reporting period is rejected', async () => {

  const response = await getSalesReport('invalid');

  assert.equal(response.status, 400);

});

test('SA-10: Invalid calendar date is rejected', async () => {

  const response = await getSalesReport(
    'monthly',
    '2025-02-30'
  );

  assert.equal(response.status, 400);

});

test('SA-11: Future reporting date is rejected', async () => {

  const response = await getSalesReport(
    'monthly',
    '9999-01-01'
  );

  assert.equal(response.status, 400);

});

test('SA-12: Staff cannot access advanced sales reports', async () => {

  const response = await getSalesReport(
    'monthly',
    null,
    staffCookie
  );

  assert.equal(response.status, 403);

});

test('SA-13: Customer cannot access advanced sales reports', async () => {

  const response = await getSalesReport(
    'monthly',
    null,
    customerCookie
  );

  assert.equal(response.status, 403);

});

test('SA-14: Unauthenticated sales report access is rejected', async () => {

  const response = await getSalesReport(
    'monthly',
    null,
    null
  );

  assert.equal(response.status, 401);

});
