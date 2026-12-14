import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import express from 'express';

// Isolated testing environment.
const testDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'tintala-print-tests-')
);

process.env.DATA_DIR = testDir;
process.env.DB_FILE = 'printing-test.sqlite';
process.env.UPLOAD_DIR = path.join(testDir, 'uploads');
process.env.EMAIL_ENABLED = 'false';
process.env.EMAIL_RECEIPTS_ENABLED = 'false';
process.env.NODE_ENV = 'test';

const { default: db } = await import(
  '../src/db/database.js'
);

const { default: router } = await import(
  '../src/routes/api.js'
);

test('TINTALA Printing Security', async t => {

  let server;

  try {

    // Create test accounts.
    const users = {};

    for (const role of ['owner', 'staff', 'customer']) {

      const result = db.prepare(`
        INSERT INTO users (
          name, email, password_hash, role
        )
        VALUES (?, ?, ?, ?)
      `).run(
        `Test ${role}`,
        `${role}@example.invalid`,
        'test-only',
        role
      );

      users[role] = {
        id: Number(result.lastInsertRowid),
        name: `Test ${role}`,
        role
      };

    }

    // Create isolated sample job orders.
    function createOrder(
      code,
      paid = true,
      status = 'Processing',
      paperSize = 'A4'
    ) {

      const result = db.prepare(`
        INSERT INTO job_orders (
          job_code, customer_id, created_by,
          title, file_name, file_path,
          paper_size, color_type,
          pages, copies, binding,
          unit_price, total_price, status
        )
        VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?
        )
      `).run(
        code,
        users.customer.id,
        users.customer.id,
        'Print Security Test',
        'test.pdf',
        'test.pdf',
        paperSize,
        'black_white',
        5,
        2,
        'none',
        2,
        20,
        status
      );

      const orderId = Number(
        result.lastInsertRowid
      );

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
            ?, ?, ?, ?, 20, 'PHP',
            'COMPLETED', CURRENT_TIMESTAMP
          )
        `).run(
          orderId,
          `REF-${code}`,
          `SESSION-${code}`,
          `PAY-${code}`
        );

      }

      return orderId;

    }

    const paidOrder = createOrder('PRINT-PAID');

    const unpaidOrder = createOrder(
      'PRINT-UNPAID', false
    );

    const pendingOrder = createOrder(
      'PRINT-PENDING', true, 'Pending'
    );

    const unsupportedOrder = createOrder(
      'PRINT-A3', true, 'Processing', 'A3'
    );

    // Test-only Express application.
    const app = express();

    app.use(express.json());

    // Simulate authenticated sessions.
    // This middleware exists ONLY in this test.
    app.use((req, res, next) => {

      req.session = {
        user: users[req.get('x-test-role')] || null
      };

      next();

    });

    app.use('/api', router);

    server = app.listen(0, '127.0.0.1');

    await once(server, 'listening');

    const baseUrl =
      `http://127.0.0.1:${server.address().port}`;

    async function request(
      method,
      endpoint,
      role,
      body
    ) {

      const headers = {
        'Content-Type': 'application/json'
      };

      if (role) {
        headers['x-test-role'] = role;
      }

      const response = await fetch(
        `${baseUrl}/api${endpoint}`,
        {
          method,
          headers,
          ...(body !== undefined
            ? { body: JSON.stringify(body) }
            : {})
        }
      );

      return {
        status: response.status,
        body: await response.json()
      };

    }

    const endpoint =
      `/orders/${paidOrder}/print-attempts`;

    let attemptId;
    let reprintId;

    await t.test(
      'PR-01: Unauthenticated access rejected',
      async () => {

        const result = await request(
          'GET', endpoint
        );

        assert.equal(result.status, 401);

      }
    );

    await t.test(
      'PR-02: Customer printing access rejected',
      async () => {

        const history = await request(
          'GET', endpoint, 'customer'
        );

        const result = await request(
          'POST', endpoint, 'customer', {}
        );

        assert.equal(history.status, 403);
        assert.equal(result.status, 403);

      }
    );

    await t.test(
      'PR-03: Unpaid order cannot be printed',
      async () => {

        const result = await request(
          'POST',
          `/orders/${unpaidOrder}/print-attempts`,
          'staff',
          {}
        );

        assert.equal(result.status, 409);

      }
    );

    await t.test(
      'PR-04: Pending order cannot be printed',
      async () => {

        const result = await request(
          'POST',
          `/orders/${pendingOrder}/print-attempts`,
          'staff',
          {}
        );

        assert.equal(result.status, 409);

      }
    );

    await t.test(
      'PR-05: Unsupported A3 printing rejected',
      async () => {

        const result = await request(
          'POST',
          `/orders/${unsupportedOrder}/print-attempts`,
          'staff',
          {}
        );

        assert.equal(result.status, 400);

      }
    );

    await t.test(
      'PR-06: Staff reserves eligible print job',
      async () => {

        const result = await request(
          'POST', endpoint, 'staff', {}
        );

        assert.equal(result.status, 201);

        assert.equal(
          result.body.data.status,
          'RESERVED'
        );

        assert.equal(result.body.data.paper_size, 'A4');
        assert.equal(result.body.data.pages, 5);
        assert.equal(result.body.data.copies, 2);

        attemptId = result.body.data.id;

      }
    );

    await t.test(
      'PR-07: Duplicate active attempt rejected',
      async () => {

        const result = await request(
          'POST', endpoint, 'owner', {}
        );

        assert.equal(result.status, 409);

      }
    );

    await t.test(
      'PR-08: Another user cannot finalize attempt',
      async () => {

        const result = await request(
          'PUT',
          `${endpoint}/${attemptId}`,
          'owner',
          { status: 'SUBMITTED' }
        );

        assert.equal(result.status, 404);

      }
    );

    await t.test(
      'PR-09: Submission is recorded persistently',
      async () => {

        const result = await request(
          'PUT',
          `${endpoint}/${attemptId}`,
          'staff',
          { status: 'SUBMITTED' }
        );

        assert.equal(result.status, 200);

        const saved = db.prepare(`
          SELECT *
          FROM print_attempts
          WHERE id = ?
        `).get(attemptId);

        assert.equal(saved.status, 'SUBMITTED');
        assert.ok(saved.submitted_at);

      }
    );

    await t.test(
      'PR-10: Repeated result update is safe',
      async () => {

        const result = await request(
          'PUT',
          `${endpoint}/${attemptId}`,
          'staff',
          { status: 'SUBMITTED' }
        );

        assert.equal(result.status, 200);

        const invalid = await request(
          'PUT',
          `${endpoint}/${attemptId}`,
          'staff',
          { status: 'CANCELLED' }
        );

        assert.equal(invalid.status, 409);

      }
    );

    await t.test(
      'PR-11: Reprinting requires a reason',
      async () => {

        const result = await request(
          'POST', endpoint, 'staff', {}
        );

        assert.equal(result.status, 409);

        const reprint = await request(
          'POST',
          endpoint,
          'staff',
          {
            reprint_reason:
              'Previous output was incomplete.'
          }
        );

        assert.equal(reprint.status, 201);

        reprintId = reprint.body.data.id;

      }
    );

    await t.test(
      'PR-12: Unknown printing result blocks reprint',
      async () => {

        const result = await request(
          'PUT',
          `${endpoint}/${reprintId}`,
          'staff',
          {
            status: 'UNKNOWN',
            error_message: 'Simulated printer failure.'
          }
        );

        assert.equal(result.status, 200);

        const blocked = await request(
          'POST',
          endpoint,
          'staff',
          { reprint_reason: 'Retry printing.' }
        );

        assert.equal(blocked.status, 409);

      }
    );

    await t.test(
      'PR-13: Staff cannot clear unresolved attempt',
      async () => {

        const result = await request(
          'POST',
          `${endpoint}/${reprintId}/clear`,
          'staff',
          {
            reason: 'Printer checked.',
            queue_checked: true
          }
        );

        assert.equal(result.status, 403);

      }
    );

    await t.test(
      'PR-14: Owner recovery requires queue verification',
      async () => {

        const result = await request(
          'POST',
          `${endpoint}/${reprintId}/clear`,
          'owner',
          {
            reason: 'Printer checked.',
            queue_checked: false
          }
        );

        assert.equal(result.status, 400);

        const cleared = await request(
          'POST',
          `${endpoint}/${reprintId}/clear`,
          'owner',
          {
            reason: 'Queue and output inspected.',
            queue_checked: true
          }
        );

        assert.equal(cleared.status, 200);

        assert.equal(
          cleared.body.data.status,
          'CLEARED'
        );

      }
    );

    await t.test(
      'PR-15: Printing history is retained',
      async () => {

        const result = await request(
          'GET', endpoint, 'owner'
        );

        assert.equal(result.status, 200);
        assert.equal(result.body.data.length, 2);

        assert.equal(
          result.body.data[0].status,
          'CLEARED'
        );

        assert.equal(
          result.body.data[1].status,
          'SUBMITTED'
        );

      }
    );

  } finally {

    if (server) {

      await new Promise(resolve =>
        server.close(resolve)
      );

    }

    db.close();

    fs.rmSync(testDir, {
      recursive: true,
      force: true,
      maxRetries: 3
    });

  }

});