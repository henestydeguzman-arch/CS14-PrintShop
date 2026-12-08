import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { once } from 'node:events';

// Set isolated paths BEFORE importing the application or database.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tintala-document-test-'));
const uploads = path.join(tempDir, 'uploads');
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATA_DIR: tempDir,
  DB_FILE: 'document-test.sqlite',
  UPLOAD_DIR: uploads,
  SESSION_SECRET: 'isolated-document-test-session-secret',
  TRUST_PROXY: '0',
  ALLOW_DEMO_SEED: 'false',
  ALLOW_PUBLIC_DEMO_LOGIN: 'false',
  EMAIL_ENABLED: 'false'
});

const { default: app } = await import('../src/app.js');
const { default: db } = await import('../src/db/database.js');

// Tiny synthetic fixtures: no personal documents or external downloads.
// DOCX is an OOXML ZIP package, PDF is a blank page, images are 2x2 pixels.
const DOCX = Buffer.from('UEsDBBQAAAAIAGV7iF3MVIwQ4AAAAJwBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbH2Qy07DMBBFf8XyFsUTukAIJekCyhJYlA+w7Eli4Zc8bil/z6QtXaDC0r6PM7rd+hC82GMhl2Ivb1UrBUaTrItTL9+3z829XA/d9isjCbZG6uVca34AIDNj0KRSxsjKmErQlZ9lgqzNh54QVm17BybFirE2demQQ/eEo975KjYH/j5hC3qS4vFkXFi91Dl7Z3RlHfbR/qI0Z4Li5NFDs8t0wwYJVwmL8jfgnHvlHYqzKN50qS86sAs+U7Fgk9kFTqr/a67cmcbRGbzkl7ZckkEiHjh4dVGCdvHnfjjOPXwDUEsDBBQAAAAIAGV7iF02V97cogAAABgBAAALAAAAX3JlbHMvLnJlbHONzzsOwjAMBuCrRN6pCwNCqGkXhNQVlQNEiZtGNA8l4XV7MjBQxMBo+/dnuekedmY3isl4x2Fd1cDISa+M0xzOw3G1g65tTjSLXBJpMiGxsuIShynnsEdMciIrUuUDuTIZfbQilzJqDEJehCbc1PUW46cBS5P1ikPs1RrY8Az0j+3H0Ug6eHm15PKPE1+JIouoKXO4+6hQvdtVYQHbBhcvti9QSwMEFAAAAAgAZXuIXc7klpepAAAA4gAAABEAAAB3b3JkL2RvY3VtZW50LnhtbEWO3QrCMAyFX6X03nV6ITL2w24EQcSL+QC1y7bC+kManb697US8+UKSk5NTNi8zsydg0M5WfJvlnIFVrtd2rPitO24OvKnLpeidehiwxKLehmKp+ETkCyGCmsDIkDkPNu4Gh0ZSbHEUi8Peo1MQQrQzs9jl+V4YqS1PlnfXv1P1CZhAdXe6dO25ZYNWFBPJmREEYr/vpUiiRFy5ngZQdEWxDr6e4p+3/gBQSwECFAMUAAAACABle4hdzFSMEOAAAACcAQAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAIAGV7iF02V97cogAAABgBAAALAAAAAAAAAAAAAACAAREBAABfcmVscy8ucmVsc1BLAQIUAxQAAAAIAGV7iF3O5JaXqQAAAOIAAAARAAAAAAAAAAAAAACAAdwBAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAwADALkAAAC0AgAAAAA=', 'base64');
const PDF = Buffer.from('JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMzAwXSAvUmVzb3VyY2VzIDw8ID4+ID4+CmVuZG9iagp4cmVmCjAgNAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNCAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKMjAzCiUlRU9GCg==', 'base64');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8//8/AwMDEwMDAwMDAwAkBgMB/DXemwAAAABJRU5ErkJggg==', 'base64');
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==', 'base64');
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const password = 'DocumentTest123!';
const cookies = {};
let server;
let base;

before(async () => {
  const hash = await bcrypt.hash(password, 4);
  const insert = db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,?)');
  for (const [name, role] of [
    ['customer', 'customer'], ['other', 'customer'], ['owner', 'owner'], ['staff', 'staff']
  ]) {
    insert.run(name, `${name}@tintala.test`, hash, role);
  }
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  for (const name of ['customer', 'other', 'owner', 'staff']) {
    const response = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${name}@tintala.test`, password })
    });
    assert.equal(response.status, 200, `Login failed for ${name}`);
    const cookie = response.headers.get('set-cookie');
    assert.ok(cookie);
    cookies[name] = cookie.split(';')[0];
    await response.json();
  }
});

after(async () => {
  try {
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    }
  } finally {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function upload(name, mime, bytes) {
  const body = new FormData();
  for (const [key, value] of Object.entries({
    title: 'Document regression test',
    fileName: 'Manual description without extension',
    paperSize: 'A4', colorType: 'black_white', pages: '1',
    copies: '1', binding: 'none'
  })) body.set(key, value);
  body.set('printFile', new Blob([bytes], { type: mime }), name);
  return fetch(`${base}/api/orders`, {
    method: 'POST', headers: { Cookie: cookies.customer }, body
  });
}

async function createOrder(name, mime, bytes) {
  const response = await upload(name, mime, bytes);
  const result = await response.json();
  assert.equal(response.status, 201, JSON.stringify(result));
  assert.ok(result.data?.id);
  assert.equal(result.data.file_name, name, 'Original filename must override manual description');
  const record = db.prepare('SELECT * FROM job_orders WHERE id=?').get(result.data.id);
  assert.equal(record.file_name, name);
  assert.ok(record.file_path);
  assert.equal(sha256(fs.readFileSync(path.resolve(tempDir, record.file_path))), sha256(bytes));
  return record;
}

function download(id, role) {
  return fetch(`${base}/api/orders/${id}/file`, {
    headers: role ? { Cookie: cookies[role] } : {}
  });
}

async function assertDownload(order, role, name, bytes) {
  const response = await download(order.id, role);
  assert.equal(response.status, 200);
  const disposition = response.headers.get('content-disposition') || '';
  assert.ok(disposition.startsWith('attachment;'), disposition);
  assert.ok(disposition.includes(`filename="${name}"`), disposition);
  const received = Buffer.from(await response.arrayBuffer());
  assert.equal(received.length, bytes.length);
  assert.equal(sha256(received), sha256(bytes), 'Downloaded bytes must match original');
}

// Independent format tests: real multipart upload, stored bytes, and download.
const formats = [
  ['DOC-01', 'Sample Word.docx', DOCX_MIME, DOCX],
  ['DOC-02', 'Sample PDF.pdf', 'application/pdf', PDF],
  ['DOC-03', 'Sample Image.jpg', 'image/jpeg', JPEG],
  ['DOC-04', 'Sample Image.jpeg', 'image/jpeg', JPEG],
  ['DOC-05', 'Sample Image.png', 'image/png', PNG]
];
for (const [id, name, mime, bytes] of formats) {
  test(`${id}: preserves filename and SHA-256 for ${path.extname(name)} upload/download`, async () => {
    const order = await createOrder(name, mime, bytes);
    await assertDownload(order, 'owner', name, bytes);
    await assertDownload(order, 'staff', name, bytes);
    await assertDownload(order, 'customer', name, bytes);
  });
}

test('DOC-06: repairs missing extension on a legacy record', async () => {
  const order = await createOrder('Legacy.pdf', 'application/pdf', PDF);
  db.prepare('UPDATE job_orders SET file_name=? WHERE id=?').run('Legacy', order.id);
  await assertDownload(order, 'owner', 'Legacy.pdf', PDF);
});

test('DOC-07: corrects a legacy filename with the wrong extension', async () => {
  const order = await createOrder('Legacy Word.docx', DOCX_MIME, DOCX);
  db.prepare('UPDATE job_orders SET file_name=? WHERE id=?').run('Legacy Word.pdf', order.id);
  await assertDownload(order, 'staff', 'Legacy Word.docx', DOCX);
});

test('DOC-08: another customer cannot download a private file', async () => {
  const order = await createOrder('Private.docx', DOCX_MIME, DOCX);
  const response = await download(order.id, 'other');
  assert.equal(response.status, 404);
  assert.ok((await response.json()).error);
});

test('DOC-09: unauthenticated download is rejected', async () => {
  const order = await createOrder('Private.pdf', 'application/pdf', PDF);
  const response = await download(order.id);
  assert.equal(response.status, 401);
  assert.ok((await response.json()).error);
});

async function assertRejected(name, mime, bytes, message) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM job_orders').get().n;
  const files = fs.readdirSync(uploads).sort();
  const response = await upload(name, mime, bytes);
  const result = await response.json();
  assert.equal(response.status, 400, JSON.stringify(result));
  assert.match(result.error, message);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM job_orders').get().n, count);
  assert.deepEqual(fs.readdirSync(uploads).sort(), files, 'Rejected uploads must not leave files');
}

test('DOC-10: rejects unsupported file extension', async () => {
  await assertRejected('Sample.txt', 'text/plain', Buffer.from('Fictional text'), /allowed/i);
});

test('DOC-11: rejects mismatched extension and MIME declaration', async () => {
  await assertRejected('Sample.docx', 'application/pdf', PDF, /allowed/i);
});

test('DOC-12: rejects uploads larger than 20 MB', async () => {
  await assertRejected('Large.pdf', 'application/pdf', Buffer.alloc(20 * 1024 * 1024 + 1), /20 MB/i);
});
