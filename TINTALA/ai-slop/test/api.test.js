import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import db from '../src/db/database.js';

test('API responds with validation and not-found errors', async (t) => {
  const email = `api-test-${Date.now()}@tintala.test`;
  const hash = await bcrypt.hash('ApiTest123!', 4);
  db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,?)').run('API Test Customer', email, hash, 'customer');
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => {
    server.close();
    db.prepare('DELETE FROM users WHERE email=?').run(email);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const login = await fetch(`${base}/api/auth/login`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email,password:'ApiTest123!'})
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const invalid = await fetch(`${base}/api/orders`, {
    method:'POST', headers:{'Content-Type':'application/json','Cookie':cookie},
    body:JSON.stringify({title:'Missing required fields'})
  });
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).error, /File name/);
  const missing = await fetch(`${base}/api/orders/99999999`, {headers:{Cookie:cookie}});
  assert.equal(missing.status, 404);
  assert.match((await missing.json()).error, /not found/i);
});
