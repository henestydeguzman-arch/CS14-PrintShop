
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
