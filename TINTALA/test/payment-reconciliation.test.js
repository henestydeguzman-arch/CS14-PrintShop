import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import { once } from 'node:events';

import {
  setImmediate as waitForAsync
} from 'node:timers/promises';

// ==========================================
// ISOLATED TEST ENVIRONMENT
// ==========================================

const testDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'tintala-reconciliation-')
);

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATA_DIR: testDir,
  DB_FILE: 'reconciliation-test.sqlite',
  UPLOAD_DIR: path.join(testDir, 'uploads'),

  EMAIL_ENABLED: 'true',
  EMAIL_RECEIPTS_ENABLED: 'true',
  EMAIL_PROVIDER: 'brevo-api',

  EMAIL_FROM_NAME: 'TINTALA Test',
  EMAIL_FROM_ADDRESS: 'sender@example.invalid',

  BREVO_API_KEY: 'fake-brevo-test-key',

  XENDIT_SECRET_KEY: 'xnd_development_test_only',
  XENDIT_WEBHOOK_TOKEN: 'reconciliation-test-token'
});

const { default: db } = await import(
  '../src/db/database.js'
);

const {
  reconcilePayment,
  handlePaymentSessionWebhook
} = await import(
  '../src/controllers/paymentController.js'
);

const originalFetch = globalThis.fetch;

const sentEmails = [];
const sessions = new Map();
const payments = new Map();

let apiRequests = 0;

// ==========================================
// MOCK EXTERNAL API REQUESTS
// ==========================================

function jsonResponse(data, status = 200) {

  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        'Content-Type': 'application/json'
      }
    }
  );

}

globalThis.fetch = async (url, options = {}) => {

  const target = String(url);

  if (
    target ===
    'https://api.brevo.com/v3/smtp/email'
  ) {

    assert.equal(options.method, 'POST');

    sentEmails.push(
      JSON.parse(options.body)
    );

    return jsonResponse({
      messageId: 'mock-reconciliation-receipt'
    }, 201);

  }

  const parsed = new URL(target);

  assert.equal(
    parsed.origin,
    'https://api.xendit.co'
  );

  assert.equal(options.method, 'GET');

  apiRequests++;

  if (parsed.pathname.startsWith('/sessions/')) {

    const id = parsed.pathname.split('/').at(-1);
    const entry = sessions.get(id);

    if (!entry || entry.unavailable) {
      return jsonResponse({}, 503);
    }

    return jsonResponse(entry.data);

  }

  if (
    parsed.pathname.startsWith('/v3/payments/')
  ) {

    const id = parsed.pathname.split('/').at(-1);
    const entry = payments.get(id);

    if (!entry || entry.unavailable) {
      return jsonResponse({}, 503);
    }

    if (entry.beforeResponse) {
      await entry.beforeResponse();
    }

    return jsonResponse(entry.data);

  }

  throw new Error(
    'Unexpected external API request.'
  );

};

after(() => {

  globalThis.fetch = originalFetch;

  db.close();

  fs.rmSync(testDir, {
    recursive: true,
    force: true,
    maxRetries: 3
  });

});

// ==========================================
// TEST CUSTOMERS
// ==========================================

function createCustomer(name, email) {

  const result = db.prepare(`
    INSERT INTO users (
      name, email, password_hash, role
    )
    VALUES (?, ?, ?, 'customer')
  `).run(name, email, 'test-only');

  return {
    id: Number(result.lastInsertRowid),
    role: 'customer'
  };

}

const customer = createCustomer(
  'Reconciliation Test Customer',
  'customer@example.invalid'
);

const otherCustomer = createCustomer(
  'Other Test Customer',
  'other@example.invalid'
);

// ==========================================
// PAYMENT FIXTURES
// ==========================================

function createPendingPayment(code) {

  const order = db.prepare(`
    INSERT INTO job_orders (
      job_code, customer_id, created_by,
      title, file_name, paper_size,
      color_type, pages, copies,
      binding, unit_price, total_price, status
    )
    VALUES (
      ?, ?, ?, ?, ?, 'A4',
      'black_white', 75, 1,
      'none', 2, 150, 'Pending'
    )
  `).run(
    code,
    customer.id,
    customer.id,
    'Reconciliation Test Document',
    'test.pdf'
  );

  const orderId = Number(order.lastInsertRowid);

  const referenceId = `REF-${code}`;

  const sessionId =
    `ps-${crypto.randomBytes(12).toString('hex')}`;

  const paymentId =
    `py-${crypto.randomUUID()}`;

  const requestId =
    `pr-${crypto.randomUUID()}`;

  const inserted = db.prepare(`
    INSERT INTO payment_transactions (
      job_order_id,
      reference_id,
      session_id,
      amount,
      currency,
      status
    )
    VALUES (?, ?, ?, 150, 'PHP', 'PENDING')
  `).run(
    orderId,
    referenceId,
    sessionId
  );

  const session = {
    data: {
      payment_session_id: sessionId,
      reference_id: referenceId,
      payment_id: paymentId,
      payment_request_id: requestId,
      session_type: 'PAY',
      status: 'COMPLETED',
      amount: 150,
      currency: 'PHP'
    }
  };

  const payment = {
    data: {
      payment_id: paymentId,
      payment_request_id: requestId,
      reference_id: referenceId,
      status: 'SUCCEEDED',
      currency: 'PHP',
      request_amount: 150,

      captures: [
        {
          capture_amount: 150,
          capture_timestamp:
            '2026-12-14T02:00:00.000Z'
        }
      ]
    }
  };

  sessions.set(sessionId, session);
  payments.set(paymentId, payment);

  return {
    id: Number(inserted.lastInsertRowid),
    orderId,
    session,
    payment,

    webhook: {
      event: 'payment_session.completed',

      data: {
        reference_id: referenceId,
        payment_session_id: sessionId,
        payment_id: paymentId,
        status: 'COMPLETED',
        amount: 150,
        currency: 'PHP'
      }
    }
  };

}

function getPayment(id) {

  return db.prepare(`
    SELECT *
    FROM payment_transactions
    WHERE id = ?
  `).get(id);

}

// ==========================================
// CONTROLLER TEST HELPERS
// ==========================================

function createResponse(result) {

  return {
    status(code) {
      result.status = code;
      return this;
    },

    json(body) {
      result.body = body;
      return this;
    }
  };

}

async function verifyPayment(
  fixture,
  user = customer
) {

  const result = {
    status: 200,
    body: null
  };

  const req = {
    session: { user },
    params: {
      id: String(fixture.orderId)
    }
  };

  await reconcilePayment(
    req,
    createResponse(result)
  );

  await waitForAsync();

  return result;

}

async function invokeWebhook(fixture) {

  const result = {
    status: 200,
    body: null
  };

  const req = {
    body: fixture.webhook,

    get(name) {
      return name.toLowerCase() ===
        'x-callback-token'
        ? 'reconciliation-test-token'
        : undefined;
    }
  };

  await handlePaymentSessionWebhook(
    req,
    createResponse(result)
  );

  await waitForAsync();

  return result;

}

async function assertRejected(
  fixture,
  expectedStatus,
  user = customer
) {

  const before = sentEmails.length;

  const result = await verifyPayment(
    fixture,
    user
  );

  assert.equal(
    result.status,
    expectedStatus
  );

  assert.equal(
    getPayment(fixture.id).status,
    'PENDING'
  );

  assert.equal(
    sentEmails.length,
    before
  );

  return result;

}

// ==========================================
// PAYMENT RECONCILIATION TESTS
// ==========================================

test('REC-01: Valid payment verification', async () => {

  const fixture = createPendingPayment('REC-01');
  const before = sentEmails.length;

  const result = await verifyPayment(fixture);

  assert.equal(result.status, 200);
  assert.equal(result.body.verified, true);

  const stored = getPayment(fixture.id);

  assert.equal(stored.status, 'COMPLETED');

  assert.equal(
    stored.payment_id,
    fixture.payment.data.payment_id
  );

  assert.equal(
    stored.paid_at,
    '2026-12-14 02:00:00'
  );

  assert.equal(
    sentEmails.length,
    before + 1
  );

  assert.equal(
    sentEmails.at(-1).to[0].email,
    'customer@example.invalid'
  );

});

test('REC-02: Unauthenticated request rejected', async () => {

  const fixture = createPendingPayment('REC-02');
  const before = apiRequests;

  await assertRejected(fixture, 401, null);

  assert.equal(apiRequests, before);

});

test('REC-03: Unauthorized role rejected', async () => {

  const fixture = createPendingPayment('REC-03');
  const before = apiRequests;

  await assertRejected(fixture, 403, {
    id: customer.id,
    role: 'staff'
  });

  assert.equal(apiRequests, before);

});

test('REC-04: Another customer order rejected', async () => {

  const fixture = createPendingPayment('REC-04');
  const before = apiRequests;

  await assertRejected(
    fixture,
    404,
    otherCustomer
  );

  assert.equal(apiRequests, before);

});

test('REC-05: Incorrect payment amount rejected', async () => {

  const fixture = createPendingPayment('REC-05');

  fixture.session.data.amount = 1;

  await assertRejected(fixture, 409);

});

test('REC-06: Incorrect currency rejected', async () => {

  const fixture = createPendingPayment('REC-06');

  fixture.payment.data.currency = 'USD';

  await assertRejected(fixture, 409);

});

test('REC-07: Active checkout remains pending', async () => {

  const fixture = createPendingPayment('REC-07');
  const before = sentEmails.length;

  fixture.session.data.status = 'ACTIVE';

  const result = await verifyPayment(fixture);

  assert.equal(result.status, 200);
  assert.equal(result.body.verified, false);

  assert.equal(
    getPayment(fixture.id).status,
    'PENDING'
  );

  assert.equal(sentEmails.length, before);

});

test('REC-08: Incorrect captured amount rejected', async () => {

  const fixture = createPendingPayment('REC-08');

  fixture.payment.data.captures[0]
    .capture_amount = 1;

  await assertRejected(fixture, 409);

});

test('REC-09: Repeated verification sends no duplicate receipt', async () => {

  const fixture = createPendingPayment('REC-09');

  const before = sentEmails.length;

  const first = await verifyPayment(fixture);

  const requestsAfterFirst = apiRequests;

  const second = await verifyPayment(fixture);

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);

  assert.equal(
    second.body.alreadyProcessed,
    true
  );

  assert.equal(
    apiRequests,
    requestsAfterFirst
  );

  assert.equal(
    sentEmails.length,
    before + 1
  );

});

test('REC-10: Unavailable Xendit API leaves payment pending', async () => {

  const fixture = createPendingPayment('REC-10');

  fixture.session.unavailable = true;

  await assertRejected(fixture, 503);

});

test('REC-11: Webhook and reconciliation overlap safely', async () => {

  const fixture = createPendingPayment('REC-11');
  const before = sentEmails.length;

  fixture.payment.beforeResponse = async () => {

    const webhookResult = await invokeWebhook(
      fixture
    );

    assert.equal(webhookResult.status, 200);

  };

  const result = await verifyPayment(fixture);

  assert.equal(result.status, 200);
  assert.equal(result.body.verified, true);

  assert.equal(
    result.body.alreadyProcessed,
    true
  );

  assert.equal(
    getPayment(fixture.id).status,
    'COMPLETED'
  );

  assert.equal(
    sentEmails.length,
    before + 1
  );

});

test('REC-12: Invalid capture timestamp rejected', async () => {

  const fixture = createPendingPayment('REC-12');

  fixture.payment.data.captures[0]
    .capture_timestamp = 'invalid-date';

  await assertRejected(fixture, 409);

});

test('REC-13: Unsuccessful payment rejected', async () => {

  const fixture = createPendingPayment('REC-13');

  fixture.payment.data.status = 'FAILED';

  await assertRejected(fixture, 409);

});

test('REC-14: Incorrect payment reference rejected', async () => {

  const fixture = createPendingPayment('REC-14');

  fixture.payment.data.reference_id =
    'INCORRECT-REFERENCE';

  await assertRejected(fixture, 409);

});

test('REC-15: Incorrect payment request ID rejected', async () => {

  const fixture = createPendingPayment('REC-15');

  fixture.payment.data.payment_request_id =
    'INCORRECT-REQUEST';

  await assertRejected(fixture, 409);

});

test('REC-16: Non-test mode reconciliation rejected', async () => {

  const fixture = createPendingPayment('REC-16');

  const originalKey =
    process.env.XENDIT_SECRET_KEY;

  const before = apiRequests;

  try {

    process.env.XENDIT_SECRET_KEY =
      'non-test-placeholder';

    await assertRejected(fixture, 503);

    assert.equal(apiRequests, before);

  } finally {

    process.env.XENDIT_SECRET_KEY =
      originalKey;

  }

});

test('REC-17: HTTP rate limiting protects payment verification', async () => {

  const { default: router } = await import(
    '../src/routes/api.js'
  );

  const fixture = createPendingPayment('REC-17');

  fixture.session.data.status = 'ACTIVE';

  const app = express();

  app.use(express.json());

  // Test-only authentication middleware.
  app.use((req, res, next) => {

    const role = req.get('x-test-user');

    req.session = {
      user: role === 'customer'
        ? customer
        : role === 'other'
          ? otherCustomer
          : null
    };

    next();

  });

  app.use('/api', router);

  const server = app.listen(0, '127.0.0.1');

  try {

    await once(server, 'listening');

    const baseUrl =
      `http://127.0.0.1:${server.address().port}`;

    async function request(user) {

      const headers = {
        'Content-Type': 'application/json'
      };

      if (user) {
        headers['x-test-user'] = user;
      }

      // Use real fetch only for the local test server.
      // External Xendit and Brevo requests remain mocked.
      const response = await originalFetch(
        `${baseUrl}/api/orders/${fixture.orderId}/payment-reconciliation`,
        {
          method: 'POST',
          headers
        }
      );

      return {
        status: response.status,
        body: await response.json()
      };

    }

    const beforeEmails = sentEmails.length;
    const beforeRequests = apiRequests;

    // Unauthenticated requests must be rejected.
    const unauthorized = await request();

    assert.equal(unauthorized.status, 401);
    assert.equal(apiRequests, beforeRequests);

    // First five authenticated requests are allowed.
    for (let attempt = 1; attempt <= 5; attempt++) {

      const result = await request('customer');

      assert.equal(
        result.status,
        200,
        `Request ${attempt} should be allowed`
      );

      assert.equal(result.body.verified, false);

    }

    assert.equal(
      apiRequests,
      beforeRequests + 5
    );

    // Sixth request must be rate limited.
    const blocked = await request('customer');

    assert.equal(blocked.status, 429);

    assert.equal(
      apiRequests,
      beforeRequests + 5
    );

    // Another customer has a separate rate limit,
    // but cannot verify an order they do not own.
    const other = await request('other');

    assert.equal(other.status, 404);

    assert.equal(
      apiRequests,
      beforeRequests + 5
    );

    // No incorrect completion or receipt.
    assert.equal(
      getPayment(fixture.id).status,
      'PENDING'
    );

    assert.equal(
      sentEmails.length,
      beforeEmails
    );

  } finally {

    await new Promise((resolve, reject) => {

      server.close(error => {
        if (error) reject(error);
        else resolve();
      });

    });

  }

});