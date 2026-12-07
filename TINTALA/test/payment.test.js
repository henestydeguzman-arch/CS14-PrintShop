
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createHostedSession,
  getHostedSession
} from '../src/services/xenditService.js';

// Mock credentials only.
process.env.XENDIT_SECRET_KEY = 'mock-test-key';

const sessionId = 'ps-123456789012345678901234';

const payload = {
  reference_id: 'TINTALA-TEST-001',
  session_type: 'PAY',
  mode: 'PAYMENT_LINK',
  amount: 100,
  currency: 'PHP',
  country: 'PH'
};

// ==========================================
// PAYMENT SESSION CREATION
// ==========================================

test('PAY-01: Successfully creates hosted checkout', async (t) => {

  const mockedFetch = t.mock.method(
    globalThis,
    'fetch',
    async (url, options) => {

      assert.equal(
        url,
        'https://api.xendit.co/sessions'
      );

      assert.equal(options.method, 'POST');

      assert.deepEqual(
        JSON.parse(options.body),
        payload
      );

      return Response.json({
        payment_session_id: sessionId,
        payment_link_url:
          'https://checkout.xendit.co/mock-session'
      });

    }
  );

  const result = await createHostedSession(payload);

  assert.equal(
    result.payment_session_id,
    sessionId
  );

  assert.ok(result.payment_link_url);

  assert.equal(mockedFetch.mock.callCount(), 1);

});

test('PAY-02: Rejects unsuccessful payment API response', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    return Response.json({
      message: 'Invalid payment request.'
    }, {
      status: 400
    });

  });

  await assert.rejects(
    createHostedSession(payload),
    /Invalid payment request/i
  );

});

test('PAY-03: Rejects incomplete checkout response', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    return Response.json({
      payment_session_id: sessionId
    });

  });

  await assert.rejects(
    createHostedSession(payload),
    /valid checkout session/i
  );

});

test('PAY-04: Handles network failure', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    throw new Error('Network unavailable');

  });

  await assert.rejects(
    createHostedSession(payload),
    /Network unavailable/i
  );

});

// ==========================================
// PAYMENT SESSION STATUS VERIFICATION
// ==========================================

test('PAY-05: Retrieves an active payment session', async (t) => {

  t.mock.method(
    globalThis,
    'fetch',
    async (url, options) => {

      assert.equal(
        url,
        `https://api.xendit.co/sessions/${sessionId}`
      );

      assert.equal(options.method, 'GET');

      return Response.json({
        payment_session_id: sessionId,
        status: 'ACTIVE'
      });

    }
  );

  const result = await getHostedSession(sessionId);

  assert.equal(result.status, 'ACTIVE');

});

test('PAY-06: Retrieves a completed payment session', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    return Response.json({
      payment_session_id: sessionId,
      status: 'COMPLETED'
    });

  });

  const result = await getHostedSession(sessionId);

  assert.equal(result.status, 'COMPLETED');

});

test('PAY-07: Retrieves an expired payment session', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    return Response.json({
      payment_session_id: sessionId,
      status: 'EXPIRED'
    });

  });

  const result = await getHostedSession(sessionId);

  assert.equal(result.status, 'EXPIRED');

});

test('PAY-08: Retrieves a cancelled payment session', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    return Response.json({
      payment_session_id: sessionId,
      status: 'CANCELED'
    });

  });

  const result = await getHostedSession(sessionId);

  assert.equal(result.status, 'CANCELED');

});

test('PAY-09: Rejects invalid payment session ID', async (t) => {

  const mockedFetch = t.mock.method(
    globalThis,
    'fetch',
    async () => {
      throw new Error('Unexpected API request');
    }
  );

  await assert.rejects(
    getHostedSession('invalid-session'),
    /Invalid payment session ID/i
  );

  assert.equal(mockedFetch.mock.callCount(), 0);

});

test('PAY-10: Rejects unavailable session status API', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    return Response.json({
      message: 'Service unavailable'
    }, {
      status: 503
    });

  });

  await assert.rejects(
    getHostedSession(sessionId),
    /Unable to verify/i
  );

});

test('PAY-11: Rejects unknown payment session status', async (t) => {

  t.mock.method(globalThis, 'fetch', async () => {

    return Response.json({
      payment_session_id: sessionId,
      status: 'UNKNOWN'
    });

  });

  await assert.rejects(
    getHostedSession(sessionId),
    /Invalid payment session response/i
  );

});
