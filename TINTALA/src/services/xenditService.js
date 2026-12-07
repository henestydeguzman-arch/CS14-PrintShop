
const XENDIT_API_URL = 'https://api.xendit.co';

export async function createHostedSession(payload) {
  const secretKey = process.env.XENDIT_SECRET_KEY;

  if (!secretKey) {
    throw new Error('XENDIT_SECRET_KEY is not configured.');
  }

  const credentials = Buffer
    .from(`${secretKey}:`)
    .toString('base64');

  const response = await fetch(`${XENDIT_API_URL}/sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000)
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error('Xendit session creation failed:', result);

    throw new Error(
      result.message ||
      result.error_code ||
      `Xendit returned HTTP ${response.status}.`
    );
  }

  if (!result.payment_session_id || !result.payment_link_url) {
    throw new Error('Xendit did not return a valid checkout session.');
  }

  return result;
}


export async function getHostedSession(sessionId) {

  const secretKey = process.env.XENDIT_SECRET_KEY;

  if (!secretKey) {
    throw new Error(
      'XENDIT_SECRET_KEY is not configured.'
    );
  }

  if (
    typeof sessionId !== 'string' ||
    !/^ps-[a-fA-F0-9]{24}$/.test(sessionId)
  ) {
    throw new Error('Invalid payment session ID.');
  }

  const credentials = Buffer
    .from(`${secretKey}:`)
    .toString('base64');

  const response = await fetch(
    `${XENDIT_API_URL}/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'GET',

      headers: {
        Authorization: `Basic ${credentials}`,
        Accept: 'application/json'
      },

      signal: AbortSignal.timeout(10000)
    }
  );

  const result = await response.json()
    .catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      'Unable to verify the existing payment session.'
    );
  }

  if (
    result.payment_session_id !== sessionId ||
    !['ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELED']
      .includes(result.status)
  ) {
    throw new Error(
      'Invalid payment session response.'
    );
  }

  return result;

}
