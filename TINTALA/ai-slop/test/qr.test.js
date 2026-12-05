import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { getQrImage } from '../src/services/qr.js';

test('QR service returns image bytes when provider responds', async (t) => {
  const original = globalThis.fetch;
  globalThis.fetch = mock.fn(async () => new Response(new Uint8Array([1,2,3]), {status:200}));
  t.after(() => { globalThis.fetch = original; });
  const result = await getQrImage('TN-123');
  assert.equal(result.length,3);
});
test('QR service rejects non-success response', async (t) => {
  const original = globalThis.fetch;
  globalThis.fetch = mock.fn(async () => new Response('down',{status:503}));
  t.after(() => { globalThis.fetch = original; });
  await assert.rejects(getQrImage('TN-123'), /503/);
});
