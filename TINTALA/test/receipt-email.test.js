import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  setImmediate as waitForAsync
} from 'node:timers/promises';

import {
  buildPaymentReceiptEmail
} from '../src/services/emailTemplates.js';

// ==========================================
// ISOLATED TEST ENVIRONMENT
// ==========================================

const testDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'tintala-receipt-tests-')
);

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATA_DIR: testDir,
  DB_FILE: 'receipt-test.sqlite',
  UPLOAD_DIR: path.join(testDir, 'uploads'),

  EMAIL_ENABLED: 'true',
  EMAIL_RECEIPTS_ENABLED: 'true',
  EMAIL_PROVIDER: 'brevo-api',

  EMAIL_FROM_NAME: 'TINTALA Test',
  EMAIL_FROM_ADDRESS: 'sender@example.invalid',

  BREVO_API_KEY: 'fake-brevo-test-key',

  XENDIT_SECRET_KEY: 'xnd_development_test_only',
  XENDIT_WEBHOOK_TOKEN: 'receipt-test-token'
});

// Mock external email requests.
// Never send actual emails.

const originalFetch = globalThis.fetch;
const sentEmails = [];

globalThis.fetch = async (url, options = {}) => {

  assert.equal(
    String(url),
    'https://api.brevo.com/v3/smtp/email'
  );

  assert.equal(options.method, 'POST');

  sentEmails.push(
    JSON.parse(options.body)
  );

  return new Response(
    JSON.stringify({
      messageId: 'mock-receipt-message'
    }),
    {
      status: 201,
      headers: {
        'Content-Type': 'application/json'
      }
    }
  );

};

const { default: db } = await import(
  '../src/db/database.js'
);

const { handlePaymentSessionWebhook } = await import(
  '../src/controllers/paymentController.js'
);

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
// SAMPLE RECEIPT DATA
// ==========================================

const sampleReceipt = {
  payment_transaction_id: 1,
  customer_name: 'Receipt Test Customer',
  customer_email: 'customer@example.invalid',

  job_code: 'TN-RECEIPT-TEST',
  job_status: 'Processing',
  job_created_at: '2026-12-14 01:00:00',

  reference_id: 'REF-RECEIPT-TEST',
  session_id: 'SESSION-RECEIPT-TEST',
  payment_id: 'PAY-RECEIPT-TEST',

  payment_status: 'COMPLETED',
  paid_at: '2026-12-14 02:00:00',

  amount: 150,
  currency: 'PHP'
};

// ==========================================
// RECEIPT TEMPLATE TESTS
// ==========================================

test('RE-01: Generates complete CMYK receipt', () => {

  const receipt = buildPaymentReceiptEmail(
    sampleReceipt
  );

  assert.equal(
    receipt.to,
    sampleReceipt.customer_email
  );

  assert.match(
    receipt.subject,
    /TINTALA-R-1/
  );

  assert.match(receipt.html, /Payment successful/);
  assert.match(receipt.html, /DEMO \/ TEST PAYMENT/);
  assert.match(receipt.html, /TN-RECEIPT-TEST/);
  assert.match(receipt.html, /150\.00/);

  assert.match(receipt.html, /#00A9D6/);
  assert.match(receipt.html, /#E83E8C/);
  assert.match(receipt.html, /#FFD43B/);
  assert.match(receipt.html, /#18181B/);

  assert.match(receipt.text, /Total Amount Paid/);

});

test('RE-02: Rejects invalid or incomplete payments', () => {

  const invalidPayments = [
    { payment_status: 'PENDING' },
    { payment_status: 'FAILED' },
    { payment_id: '' },
    { amount: 0 },
    { amount: -150 },
    { amount: 'invalid' }
  ];

  for (const invalid of invalidPayments) {

    assert.throws(
      () => buildPaymentReceiptEmail({
        ...sampleReceipt,
        ...invalid
      }),
      /completed payment/
    );

  }

});

test('RE-03: Escapes unsafe HTML content', () => {

  const receipt = buildPaymentReceiptEmail({
    ...sampleReceipt,
    customer_name: '<script>alert(1)</script>'
  });

  assert.ok(
    !receipt.html.includes(
      '<script>alert(1)</script>'
    )
  );

  assert.ok(
    receipt.html.includes(
      '&lt;script&gt;alert(1)&lt;/script&gt;'
    )
  );

});

// ==========================================
// WEBHOOK TEST FIXTURES
// ==========================================

const customerResult = db.prepare(`
  INSERT INTO users (
    name, email, password_hash, role
  )
  VALUES (?, ?, ?, 'customer')
`).run(
  sampleReceipt.customer_name,
  sampleReceipt.customer_email,
  'test-only'
);

const customerId = Number(
  customerResult.lastInsertRowid
);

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
    customerId,
    customerId,
    'Receipt Test Document',
    'test.pdf'
  );

  const orderId = Number(order.lastInsertRowid);

  const payment = db.prepare(`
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
    `REF-${code}`,
    `SESSION-${code}`
  );

  return {
    id: Number(payment.lastInsertRowid),

    payload: {
      event: 'payment_session.completed',

      data: {
        reference_id: `REF-${code}`,
        payment_session_id: `SESSION-${code}`,
        payment_id: `PAY-${code}`,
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

async function invokeWebhook(
  payload,
  token = 'receipt-test-token'
) {

  const result = {
    status: 200,
    body: null
  };

  const req = {
    body: payload,

    get(name) {
      return name.toLowerCase() === 'x-callback-token'
        ? token
        : undefined;
    }
  };

  const res = {
    status(code) {
      result.status = code;
      return this;
    },

    json(body) {
      result.body = body;
      return this;
    }
  };

  await handlePaymentSessionWebhook(req, res);

  // Allow mocked asynchronous email handling to finish.
  await waitForAsync();

  return result;

}

// ==========================================
// AUTOMATIC RECEIPT INTEGRATION TESTS
// ==========================================

test('RE-04: Unauthorized webhook sends no receipt', async () => {

  const payment = createPendingPayment('RE-04');
  const before = sentEmails.length;

  const result = await invokeWebhook(
    payment.payload,
    'incorrect-token'
  );

  assert.equal(result.status, 401);

  assert.equal(
    getPayment(payment.id).status,
    'PENDING'
  );

  assert.equal(sentEmails.length, before);

});

test('RE-05: Incorrect payment amount sends no receipt', async () => {

  const payment = createPendingPayment('RE-05');
  const before = sentEmails.length;

  payment.payload.data.amount = 1;

  const result = await invokeWebhook(
    payment.payload
  );

  assert.equal(result.status, 400);

  assert.equal(
    getPayment(payment.id).status,
    'PENDING'
  );

  assert.equal(sentEmails.length, before);

});

test('RE-06: Verified payment triggers automatic receipt', async () => {

  const payment = createPendingPayment('RE-06');
  const before = sentEmails.length;

  const result = await invokeWebhook(
    payment.payload
  );

  assert.equal(result.status, 200);

  assert.equal(
    getPayment(payment.id).status,
    'COMPLETED'
  );

  assert.equal(
    sentEmails.length,
    before + 1
  );

  const email = sentEmails.at(-1);

  assert.equal(
    email.to[0].email,
    sampleReceipt.customer_email
  );

  assert.ok(
    email.subject.includes(
      `TINTALA-R-${payment.id}`
    )
  );

  assert.match(
    email.htmlContent,
    /Payment successful/
  );

  assert.match(
    email.htmlContent,
    /DEMO \/ TEST PAYMENT/
  );

});

test('RE-07: Duplicate webhook sends no duplicate receipt', async () => {

  const payment = createPendingPayment('RE-07');
  const before = sentEmails.length;

  const first = await invokeWebhook(
    payment.payload
  );

  const duplicate = await invokeWebhook(
    payment.payload
  );

  assert.equal(first.status, 200);
  assert.equal(duplicate.status, 200);

  assert.equal(
    duplicate.body.alreadyProcessed,
    true
  );

  assert.equal(
    sentEmails.length,
    before + 1
  );

});

test('RE-08: Disabled receipt configuration sends no email', async () => {

  const payment = createPendingPayment('RE-08');
  const before = sentEmails.length;

  process.env.EMAIL_RECEIPTS_ENABLED = 'false';

  try {

    const result = await invokeWebhook(
      payment.payload
    );

    assert.equal(result.status, 200);

    assert.equal(
      getPayment(payment.id).status,
      'COMPLETED'
    );

    assert.equal(
      sentEmails.length,
      before
    );

  } finally {

    process.env.EMAIL_RECEIPTS_ENABLED = 'true';

  }

});