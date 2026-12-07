
import crypto from 'node:crypto';

import db from '../db/database.js';
import {
  createHostedSession,
  getHostedSession
} from '../services/xenditService.js';

// Retrieve a job order together with its customer information.
const getOrderForPayment = db.prepare(`
  SELECT
    j.*,
    u.name AS customer_name,
    u.email AS customer_email
  FROM job_orders j
  JOIN users u ON u.id = j.customer_id
  WHERE j.id = ?
`);

// Compare the webhook token securely.
function verifyWebhookToken(receivedToken) {
  const expectedToken = process.env.XENDIT_WEBHOOK_TOKEN;

  if (!expectedToken || !receivedToken) {
    return false;
  }

  const received = Buffer.from(String(receivedToken));
  const expected = Buffer.from(String(expectedToken));

  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
}

// Validate and normalize the application's public HTTPS URL.
function getAppBaseUrl() {
  const configuredUrl = process.env.APP_BASE_URL;

  if (!configuredUrl) {
    throw new Error('APP_BASE_URL is not configured.');
  }

  const baseUrl = new URL(configuredUrl);

  if (baseUrl.protocol !== 'https:') {
    throw new Error('APP_BASE_URL must use HTTPS.');
  }

  return baseUrl;
}

// Create a hosted Xendit Payment Session.
export async function createPaymentSession(req, res) {
  let transactionId = null;

  try {
    const user = req.session?.user;

    // Only customers can pay for their own job orders.
    if (!user || user.role !== 'customer') {
      return res.status(403).json({
        error: 'Only customers can initiate job order payments.'
      });
    }

    const orderId = Number(req.params.id);

    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        error: 'Invalid job order ID.'
      });
    }

    const order = getOrderForPayment.get(orderId);

    if (!order || Number(order.customer_id) !== Number(user.id)) {
      return res.status(404).json({
        error: 'Job order not found.'
      });
    }

    if (['Cancelled', 'Released'].includes(order.status)) {
  return res.status(409).json({
    error: 'Cancelled or released job orders cannot be paid.'
  });
}

    // Prevent another payment session if this order is already paid.
    const completedPayment = db.prepare(`
      SELECT id
      FROM payment_transactions
      WHERE job_order_id = ?
        AND status = 'COMPLETED'
      LIMIT 1
    `).get(order.id);

    if (completedPayment) {
      return res.status(409).json({
        error: 'This job order has already been paid.'
      });
    }

    const baseUrl = getAppBaseUrl();


// Check existing pending payment sessions.
const pendingSession = db.prepare(`
  SELECT *
  FROM payment_transactions
  WHERE job_order_id = ?
    AND status = 'PENDING'
  ORDER BY id DESC
  LIMIT 1
`).get(order.id);

if (pendingSession) {

  // Prevent another checkout while creation is in progress.
  if (
    !pendingSession.session_id ||
    !pendingSession.payment_link_url
  ) {

    return res.status(409).json({
      error: 'An existing payment session is awaiting confirmation. Please contact support if this persists.'
    });

  }

  let remoteSession;

  try {

    remoteSession = await getHostedSession(
      pendingSession.session_id
    );

  } catch (error) {

    console.error(
      'Payment session verification failed:',
      error.message
    );

    return res.status(503).json({
      error: 'Unable to verify your existing payment session. Please try again later.'
    });

  }

  // Validate the session against the local transaction.
  if (
    remoteSession.reference_id !==
      pendingSession.reference_id ||

    remoteSession.currency !==
      pendingSession.currency ||

    !Number.isFinite(Number(remoteSession.amount)) ||

    Math.round(Number(remoteSession.amount) * 100) !==
      Math.round(Number(pendingSession.amount) * 100)
  ) {

    return res.status(409).json({
      error: 'Payment session details do not match. Please contact support.'
    });

  }

  // Reuse an active checkout.
  if (remoteSession.status === 'ACTIVE') {

    const currentPayment = db.prepare(`
      SELECT status
      FROM payment_transactions
      WHERE id = ?
    `).get(pendingSession.id);

    if (currentPayment?.status !== 'PENDING') {

      return res.status(409).json({
        error: 'Payment status has changed. Please refresh your dashboard.'
      });

    }

    return res.json({
      paymentUrl: pendingSession.payment_link_url,
      sessionId: pendingSession.session_id,
      reused: true
    });

  }

  // Do not create another checkout for a completed session.
  // The authenticated webhook remains responsible for
  // recording successful payments.
  if (remoteSession.status === 'COMPLETED') {

    return res.status(409).json({
      error: 'Your payment has been completed and is awaiting verification. Please refresh your payment history.'
    });

  }

  // Allow a retry only after confirmed expiration
  // or cancellation by the payment provider.
  if (
    ['EXPIRED', 'CANCELED'].includes(
      remoteSession.status
    )
  ) {

    db.prepare(`
      UPDATE payment_transactions
      SET
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND status = 'PENDING'
    `).run(
      remoteSession.status === 'EXPIRED'
        ? 'EXPIRED'
        : 'FAILED',

      pendingSession.id
    );

  }

  // Recheck payment state after the external API request.
  const currentTransaction = db.prepare(`
    SELECT id
    FROM payment_transactions
    WHERE job_order_id = ?
      AND status IN ('PENDING', 'COMPLETED')
    LIMIT 1
  `).get(order.id);

  if (currentTransaction) {

    return res.status(409).json({
      error: 'An existing payment transaction is still active or completed. Please refresh your dashboard.'
    });

  }

}

// Recheck the order before creating a new checkout.
const currentOrder = getOrderForPayment.get(order.id);

if (
  !currentOrder ||
  ['Cancelled', 'Released'].includes(currentOrder.status) ||
  Number(currentOrder.total_price) !== Number(order.total_price)
) {

  return res.status(409).json({
    error: 'Job order details have changed. Please refresh your dashboard.'
  });

}

    const amount = Number(Number(order.total_price).toFixed(2));

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({
        error: 'The job order has an invalid payment amount.'
      });
    }

    // Generate a unique merchant reference for Xendit.
    const referenceId =
      `TINTALA${order.id}${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;

    // Record the transaction before calling Xendit.
    const insert = db.prepare(`
      INSERT INTO payment_transactions (
        job_order_id,
        reference_id,
        amount,
        currency,
        status
      )
      VALUES (?, ?, ?, 'PHP', 'PENDING')
    `).run(order.id, referenceId, amount);

    transactionId = Number(insert.lastInsertRowid);

    try {
      // Return customers directly to the Job Orders dashboard.
      const successUrl = new URL('/dashboard.html', baseUrl.origin);
      successUrl.searchParams.set('payment', 'return');
      successUrl.searchParams.set('job', String(order.id));

      const cancelUrl = new URL('/dashboard.html', baseUrl.origin);
      cancelUrl.searchParams.set('payment', 'cancelled');
      cancelUrl.searchParams.set('job', String(order.id));

      // Prepare customer information.
      const customerName = String(
        order.customer_name || 'TINTALA Customer'
      )
        .replace(/[^a-zA-Z0-9 ]/g, ' ')
        .trim();

      const nameParts = customerName.split(/\s+/).filter(Boolean);

      const givenNames = nameParts[0] || 'TINTALA';
      const surname = nameParts.slice(1).join(' ') || undefined;

      // Use a unique customer reference for this payment session.
      const customer = {
        reference_id: `${referenceId}-CUSTOMER`,
        type: 'INDIVIDUAL',
        ...(order.customer_email
          ? { email: order.customer_email }
          : {}),
        individual_detail: {
          given_names: givenNames,
          ...(surname ? { surname } : {})
        }
      };

      // Xendit Payment Session request.
      const payload = {
        reference_id: referenceId,
        session_type: 'PAY',
        mode: 'PAYMENT_LINK',
        amount,
        currency: 'PHP',
        country: 'PH',
        capture_method: 'AUTOMATIC',
        locale: 'en',
        description: `TINTALA Print Job ${order.job_code}`,
        customer,
        success_return_url: successUrl.toString(),
        cancel_return_url: cancelUrl.toString()
      };

      const session = await createHostedSession(payload);

      // Save the session information returned by Xendit.
      db.prepare(`
        UPDATE payment_transactions
        SET
          session_id = ?,
          payment_link_url = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status = 'PENDING'
      `).run(
        session.payment_session_id,
        session.payment_link_url,
        transactionId
      );

      console.log(
        'TINTALA Xendit session created:',
        session.payment_session_id
      );

      return res.status(201).json({
        paymentUrl: session.payment_link_url,
        sessionId: session.payment_session_id,
        reused: false
      });

    } catch (error) {
      // Mark the transaction as failed if session creation fails.
      db.prepare(`
        UPDATE payment_transactions
        SET
          status = 'FAILED',
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status = 'PENDING'
      `).run(transactionId);

      throw error;
    }

  } catch (error) {
    console.error(
      'TINTALA payment session error:',
      error.message
    );

    return res.status(502).json({
      error: error.message || 'Unable to create payment session.'
    });
  }
}

// Retrieve payment history.
// Customers can only see their own payment transactions.
// Staff and owners can see all payment transactions.
export function getPaymentHistory(req, res) {
  try {
    const user = req.session?.user;

    if (!user) {
      return res.status(401).json({
        error: 'Please log in to view payment history.'
      });
    }

    if (!['customer', 'staff', 'owner'].includes(user.role)) {
      return res.status(403).json({
        error: 'You are not authorized to view payment history.'
      });
    }

    const query = `
      SELECT
        pt.id,
        pt.job_order_id,
        pt.reference_id,
        pt.session_id,
        pt.payment_id,
        pt.amount,
        pt.currency,
        pt.status,
        pt.created_at,
        pt.updated_at,
        pt.paid_at,
        j.job_code,
        j.status AS job_status,
        u.id AS customer_id,
        u.name AS customer_name,
        u.email AS customer_email
      FROM payment_transactions pt
      JOIN job_orders j ON j.id = pt.job_order_id
      JOIN users u ON u.id = j.customer_id
    `;

    const rows = user.role === 'customer'
      ? db.prepare(`
          ${query}
          WHERE j.customer_id = ?
          ORDER BY pt.id DESC
        `).all(user.id)
      : db.prepare(`
          ${query}
          ORDER BY pt.id DESC
        `).all();

    return res.json({
      data: rows
    });

  } catch (error) {
    console.error('TINTALA payment history error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve payment history.'
    });
  }
}

// Retrieve receipt details for a completed payment.
export function getPaymentReceipt(req, res) {
  try {
    const user = req.session?.user;

    if (!user) {
      return res.status(401).json({
        error: 'Please log in to view this receipt.'
      });
    }

    if (!['customer', 'staff', 'owner'].includes(user.role)) {
      return res.status(403).json({
        error: 'You are not authorized to view this receipt.'
      });
    }

    const paymentId = Number(req.params.id);

    if (!Number.isSafeInteger(paymentId) || paymentId <= 0) {
      return res.status(400).json({
        error: 'Invalid payment transaction ID.'
      });
    }

    const query = `
      SELECT
        pt.id AS payment_transaction_id,
        pt.reference_id,
        pt.session_id,
        pt.payment_id,
        pt.amount,
        pt.currency,
        pt.status AS payment_status,
        pt.created_at AS payment_created_at,
        pt.paid_at,
        j.id AS job_order_id,
        j.job_code,
        j.status AS job_status,
        j.total_price,
        j.created_at AS job_created_at,
        u.id AS customer_id,
        u.name AS customer_name,
        u.email AS customer_email
      FROM payment_transactions pt
      JOIN job_orders j ON j.id = pt.job_order_id
      JOIN users u ON u.id = j.customer_id
      WHERE pt.id = ?
    `;

    const payment = db.prepare(query).get(paymentId);

    // Do not reveal whether another customer's payment exists.
    if (
      !payment ||
      (
        user.role === 'customer' &&
        Number(payment.customer_id) !== Number(user.id)
      )
    ) {
      return res.status(404).json({
        error: 'Payment transaction not found.'
      });
    }

    // Receipts are issued only for verified completed payments.
    if (
      payment.payment_status !== 'COMPLETED' ||
      !payment.payment_id
    ) {
      return res.status(409).json({
        error: 'A receipt is available only for completed payments.'
      });
    }

    return res.json({
      data: {
        receipt_number: `TINTALA-R-${payment.payment_transaction_id}`,
        business_name: 'TINTALA Print Shop',
        payment_transaction_id: payment.payment_transaction_id,
        reference_id: payment.reference_id,
        session_id: payment.session_id,
        payment_id: payment.payment_id,
        amount: payment.amount,
        currency: payment.currency,
        payment_status: payment.payment_status,
        payment_created_at: payment.payment_created_at,
        paid_at: payment.paid_at,
        job_order_id: payment.job_order_id,
        job_code: payment.job_code,
        job_status: payment.job_status,
        total_price: payment.total_price,
        job_created_at: payment.job_created_at,
        customer_id: payment.customer_id,
        customer_name: payment.customer_name,
        customer_email: payment.customer_email
      }
    });

  } catch (error) {
    console.error('TINTALA payment receipt error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve payment receipt.'
    });
  }
}

// Receive Xendit Payment Session webhook notifications.
export function handlePaymentSessionWebhook(req, res) {
  const callbackToken = req.get('x-callback-token');

  // Authenticate the webhook sender.
  if (!verifyWebhookToken(callbackToken)) {
    return res.status(401).json({
      error: 'Invalid webhook authentication.'
    });
  }

  try {
    const event = req.body?.event;
    const data = req.body?.data;

    // Ignore unrelated webhook events.
    if (
      event !== 'payment_session.completed' &&
      event !== 'payment_session.expired'
    ) {
      return res.status(200).json({
        received: true,
        ignored: true
      });
    }

    if (!data || typeof data !== 'object') {
      return res.status(400).json({
        error: 'Invalid payment session notification.'
      });
    }

    // Support both Xendit payload formats.
    const referenceId = data.reference_id;
    const sessionId =
      data.payment_session_id || data.id;

    if (!referenceId || !sessionId) {
      return res.status(400).json({
        error: 'Payment reference or session ID is missing.'
      });
    }

    // Find the transaction using our unique merchant reference.
    const transaction = db.prepare(`
      SELECT *
      FROM payment_transactions
      WHERE reference_id = ?
    `).get(referenceId);

    // Ignore generic Xendit test notifications that do not
    // correspond to an actual TINTALA payment.
    if (!transaction) {
      console.log(
        'TINTALA ignored an unknown Xendit payment reference:',
        referenceId
      );

      return res.status(200).json({
        received: true,
        ignored: true,
        reason: 'No matching TINTALA transaction.'
      });
    }

    // Make sure the notification belongs to the saved session.
    if (
      !transaction.session_id ||
      transaction.session_id !== sessionId
    ) {
      return res.status(400).json({
        error: 'Payment session ID does not match.'
      });
    }

    // Validate the amount and currency.
    const receivedAmount = Number(data.amount);
    const expectedAmount = Number(transaction.amount);

    if (
      data.currency !== transaction.currency ||
      !Number.isFinite(receivedAmount) ||
      Math.round(receivedAmount * 100) !==
        Math.round(expectedAmount * 100)
    ) {
      return res.status(400).json({
        error: 'Payment amount or currency does not match.'
      });
    }

    // Prevent duplicate notifications from changing a completed payment.
    if (transaction.status === 'COMPLETED') {
      return res.status(200).json({
        received: true,
        alreadyProcessed: true
      });
    }

    if (event === 'payment_session.completed') {
      if (data.status !== 'COMPLETED' || !data.payment_id) {
        return res.status(400).json({
          error: 'Completed payment notification is incomplete.'
        });
      }

      // Mark the payment as completed only after webhook verification.
      // The production status in job_orders is intentionally unchanged.
      const result = db.prepare(`
        UPDATE payment_transactions
        SET
          status = 'COMPLETED',
          payment_id = ?,
          paid_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status = 'PENDING'
      `).run(
        data.payment_id,
        transaction.id
      );

      if (result.changes > 0) {
        console.log(
          'TINTALA payment completed:',
          transaction.reference_id
        );
      }

      return res.status(200).json({
        received: true,
        processed: result.changes > 0,
        alreadyProcessed: result.changes === 0
      });
    }

    if (event === 'payment_session.expired') {
      if (data.status !== 'EXPIRED') {
        return res.status(400).json({
          error: 'Expired payment notification has an invalid status.'
        });
      }

      const result = db.prepare(`
        UPDATE payment_transactions
        SET
          status = 'EXPIRED',
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND status = 'PENDING'
      `).run(transaction.id);

      if (result.changes > 0) {
        console.log(
          'TINTALA payment session expired:',
          transaction.reference_id
        );
      }

      return res.status(200).json({
        received: true,
        processed: result.changes > 0
      });
    }

    return res.status(200).json({
      received: true
    });

  } catch (error) {
    console.error('TINTALA payment webhook error:', error);

    return res.status(500).json({
      error: 'Unable to process payment notification.'
    });
  }
}
