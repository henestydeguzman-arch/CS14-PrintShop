
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ==========================================
// ISOLATED TEST ENVIRONMENT
// ==========================================

const tempDir = fs.mkdtempSync(
  path.join(os.tmpdir(), 'tintala-demo-test-')
);

process.env.NODE_ENV = 'test';
process.env.DATA_DIR = tempDir;
process.env.DB_FILE = 'demo-test.sqlite';
process.env.UPLOAD_DIR = path.join(tempDir, 'uploads');

process.env.SESSION_SECRET =
  'tintala-isolated-demo-testing-secret';

process.env.ALLOW_DEMO_SEED = 'true';
process.env.ALLOW_PUBLIC_DEMO_LOGIN = 'true';
process.env.DEMO_PASSWORD = 'DemoTest123!';
process.env.EMAIL_ENABLED = 'false';

const { default: app } = await import('../src/app.js');
const { default: db } = await import('../src/db/database.js');

let server;
let base;

// ==========================================
// TEST SETUP
// ==========================================

before(async () => {
  const hash = await bcrypt.hash(
    process.env.DEMO_PASSWORD,
    4
  );

  const insertUser = db.prepare(`
    INSERT INTO users (
      name,
      email,
      password_hash,
      role
    )
    VALUES (?, ?, ?, ?)
  `);

  for (const role of ['owner', 'staff', 'customer']) {
    insertUser.run(
      `Sample ${role}`,
      `${role}01@tintala.demo`,
      hash,
      role
    );
  }

  server = app.listen(0, '127.0.0.1');

  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  base = `http://127.0.0.1:${server.address().port}`;
});

// ==========================================
// TEST CLEANUP
// ==========================================

after(async () => {
  if (server) {
    await new Promise(resolve => {
      server.close(resolve);
    });
  }

  db.close();

  fs.rmSync(tempDir, {
    recursive: true,
    force: true
  });
});

// ==========================================
// DEMO LOGIN REQUEST HELPER
// ==========================================

async function demoRequest(body) {
  return fetch(`${base}/api/auth/demo-login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
}

// ==========================================
// POSITIVE TEST CASES
// ==========================================

test('DL-01: Sample Owner login succeeds', async () => {
  const response = await demoRequest({
    role: 'owner'
  });

  assert.equal(response.status, 200);

  const result = await response.json();

  assert.equal(result.user.role, 'owner');
  assert.equal(
    result.user.email,
    'owner01@tintala.demo'
  );

  assert.ok(response.headers.get('set-cookie'));
});

test('DL-02: Sample Staff login succeeds', async () => {
  const response = await demoRequest({
    role: 'staff'
  });

  assert.equal(response.status, 200);

  const result = await response.json();

  assert.equal(result.user.role, 'staff');
  assert.equal(
    result.user.email,
    'staff01@tintala.demo'
  );
});

test('DL-03: Sample Customer login succeeds', async () => {
  const response = await demoRequest({
    role: 'customer'
  });

  assert.equal(response.status, 200);

  const result = await response.json();

  assert.equal(result.user.role, 'customer');
  assert.equal(
    result.user.email,
    'customer01@tintala.demo'
  );
});

// ==========================================
// VALIDATION AND SECURITY TEST CASES
// ==========================================

test('DL-04: Invalid demo role is rejected', async () => {
  const response = await demoRequest({
    role: 'administrator'
  });

  assert.equal(response.status, 400);

  const result = await response.json();

  assert.match(result.error, /invalid demo account/i);
});

test('DL-05: Missing demo role is rejected', async () => {
  const response = await demoRequest({});

  assert.equal(response.status, 400);
});

test('DL-06: Disabled public demo access is rejected', async () => {
  process.env.ALLOW_PUBLIC_DEMO_LOGIN = 'false';

  try {
    const response = await demoRequest({
      role: 'owner'
    });

    assert.equal(response.status, 403);

    const result = await response.json();

    assert.match(result.error, /disabled/i);
  } finally {
    process.env.ALLOW_PUBLIC_DEMO_LOGIN = 'true';
  }
});

test('DL-07: Disabled demo seeding is rejected', async () => {
  process.env.ALLOW_DEMO_SEED = 'false';

  try {
    const response = await demoRequest({
      role: 'staff'
    });

    assert.equal(response.status, 403);
  } finally {
    process.env.ALLOW_DEMO_SEED = 'true';
  }
});

test('DL-08: Unavailable demo account returns 404', async () => {
  db.prepare(`
    UPDATE users
    SET email = ?
    WHERE email = ?
  `).run(
    'temporary@tintala.test',
    'customer01@tintala.demo'
  );

  try {
    const response = await demoRequest({
      role: 'customer'
    });

    assert.equal(response.status, 404);
  } finally {
    db.prepare(`
      UPDATE users
      SET email = ?
      WHERE email = ?
    `).run(
      'customer01@tintala.demo',
      'temporary@tintala.test'
    );
  }
});

test('DL-09: Incorrect configured password is rejected', async () => {
  const originalPassword = process.env.DEMO_PASSWORD;

  process.env.DEMO_PASSWORD = 'IncorrectTest123!';

  try {
    const response = await demoRequest({
      role: 'customer'
    });

    assert.equal(response.status, 401);
  } finally {
    process.env.DEMO_PASSWORD = originalPassword;
  }
});

test('DL-10: Demo login creates an authenticated session', async () => {
  const response = await demoRequest({
    role: 'customer'
  });

  assert.equal(response.status, 200);

  const cookie = response.headers
    .get('set-cookie')
    .split(';')[0];

  const sessionResponse = await fetch(
    `${base}/api/auth/me`,
    {
      headers: {
        Cookie: cookie
      }
    }
  );

  assert.equal(sessionResponse.status, 200);

  const result = await sessionResponse.json();
  const user = result.user || result;

  assert.equal(user.role, 'customer');
  assert.equal(
    user.email,
    'customer01@tintala.demo'
  );

  assert.equal(user.password_hash, undefined);
});
