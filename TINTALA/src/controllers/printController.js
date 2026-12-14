import db from '../db/database.js';

// ==========================================
// TINTALA - PRINTING SECURITY CONTROLLER
// ==========================================

const PRINTER_NAME = 'EPSON L3210 Series';

const SUPPORTED_PAPER_SIZES = [
  'A4',
  'Letter',
  'Legal'
];

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function validateId(value) {
  const id = Number(value);

  if (!Number.isSafeInteger(id) || id < 1) {
    throw httpError(400, 'Invalid ID.');
  }

  return id;
}

function respondError(res, error) {
  if (error.status) {
    return res.status(error.status).json({
      error: error.message
    });
  }

  console.error('TINTALA printing error:', error);

  return res.status(500).json({
    error: 'Unable to process the printing request.'
  });
}

// ==========================================
// RETRIEVE PRINTING HISTORY
// ==========================================

export function getPrintHistory(req, res) {
  try {
    const orderId = validateId(req.params.id);

    const order = db.prepare(`
      SELECT id FROM job_orders WHERE id = ?
    `).get(orderId);

    if (!order) {
      throw httpError(404, 'Job order not found.');
    }

    const attempts = db.prepare(`
      SELECT
        pa.*,
        u.name AS requested_by_name
      FROM print_attempts pa
      JOIN users u ON u.id = pa.requested_by
      WHERE pa.job_order_id = ?
      ORDER BY pa.id DESC
    `).all(orderId);

    return res.json({
      data: attempts
    });

  } catch (error) {
    return respondError(res, error);
  }
}

// ==========================================
// VALIDATE AND RESERVE PRINTING ATTEMPT
// ==========================================

const reserveAttempt = db.transaction(
  (orderId, userId, reprintReason) => {

    const order = db.prepare(`
      SELECT *
      FROM job_orders
      WHERE id = ?
    `).get(orderId);

    if (!order) {
      throw httpError(404, 'Job order not found.');
    }

    if (order.status !== 'Processing') {
      throw httpError(
        409,
        'Only processing orders can be printed.'
      );
    }

    if (!order.file_path) {
      throw httpError(
        409,
        'No uploaded document found.'
      );
    }

    if (!SUPPORTED_PAPER_SIZES.includes(
      order.paper_size
    )) {
      throw httpError(
        400,
        'Unsupported printer paper size.'
      );
    }

    if (!['colored', 'black_white'].includes(
      order.color_type
    )) {
      throw httpError(400, 'Invalid print color.');
    }

    if (
      !Number.isInteger(order.pages) ||
      order.pages < 1 ||
      order.pages > 1000 ||
      !Number.isInteger(order.copies) ||
      order.copies < 1 ||
      order.copies > 500
    ) {
      throw httpError(
        400,
        'Invalid document pages or copies.'
      );
    }

    // Require a verified completed payment.
    const payment = db.prepare(`
      SELECT id
      FROM payment_transactions
      WHERE job_order_id = ?
        AND status = 'COMPLETED'
        AND payment_id IS NOT NULL
        AND TRIM(payment_id) <> ''
      LIMIT 1
    `).get(orderId);

    if (!payment) {
      throw httpError(
        409,
        'Payment has not been verified.'
      );
    }

    // Prevent simultaneous or uncertain print jobs.
    const activeAttempt = db.prepare(`
      SELECT id, status
      FROM print_attempts
      WHERE job_order_id = ?
        AND status IN ('RESERVED', 'UNKNOWN')
      LIMIT 1
    `).get(orderId);

    if (activeAttempt) {
      throw httpError(
        409,
        'An unresolved printing attempt exists. ' +
        'Check the printer queue before proceeding.'
      );
    }

    // Require a reason for reprinting.
    const previousAttempt = db.prepare(`
      SELECT id
      FROM print_attempts
      WHERE job_order_id = ?
        AND status IN ('SUBMITTED', 'CLEARED')
      LIMIT 1
    `).get(orderId);

    if (previousAttempt && !reprintReason) {
      throw httpError(
        409,
        'A reprint reason is required.'
      );
    }

    const result = db.prepare(`
      INSERT INTO print_attempts (
        job_order_id,
        requested_by,
        printer_name,
        paper_size,
        color_type,
        pages,
        copies,
        reprint_reason,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'RESERVED')
    `).run(
      orderId,
      userId,
      PRINTER_NAME,
      order.paper_size,
      order.color_type,
      order.pages,
      order.copies,
      reprintReason
    );

    return db.prepare(`
      SELECT *
      FROM print_attempts
      WHERE id = ?
    `).get(Number(result.lastInsertRowid));

  }
);

export function reservePrintAttempt(req, res) {
  try {
    const orderId = validateId(req.params.id);
    const userId = validateId(req.session.user.id);

    const reason = req.body?.reprint_reason ?? '';

    if (
      typeof reason !== 'string' ||
      reason.length > 500
    ) {
      throw httpError(
        400,
        'Invalid reprint reason.'
      );
    }

    const attempt = reserveAttempt.immediate(
      orderId,
      userId,
      reason.trim()
    );

    return res.status(201).json({
      data: attempt
    });

  } catch (error) {
    return respondError(res, error);
  }
}

// ==========================================
// RECORD PRINTING SUBMISSION RESULT
// ==========================================

export function updatePrintAttempt(req, res) {
  try {
    const orderId = validateId(req.params.id);

    const attemptId = validateId(
      req.params.attemptId
    );

    const userId = validateId(req.session.user.id);

    const status = req.body?.status;

    if (![
      'SUBMITTED',
      'UNKNOWN',
      'CANCELLED'
    ].includes(status)) {
      throw httpError(
        400,
        'Invalid printing result.'
      );
    }

    const errorMessage = String(
      req.body?.error_message ?? ''
    ).slice(0, 500);

    const attempt = db.prepare(`
      SELECT *
      FROM print_attempts
      WHERE id = ?
        AND job_order_id = ?
        AND requested_by = ?
    `).get(attemptId, orderId, userId);

    if (!attempt) {
      throw httpError(
        404,
        'Printing attempt not found.'
      );
    }

    // Allow safe retries of the same result.
    if (attempt.status === status) {
      return res.json({ data: attempt });
    }

    if (attempt.status !== 'RESERVED') {
      throw httpError(
        409,
        'This printing attempt is already finalized.'
      );
    }

    const result = db.prepare(`
      UPDATE print_attempts
      SET
        status = ?,
        error_message = ?,
        updated_at = CURRENT_TIMESTAMP,
        submitted_at = CASE
          WHEN ? = 'SUBMITTED'
          THEN CURRENT_TIMESTAMP
          ELSE submitted_at
        END
      WHERE id = ?
        AND status = 'RESERVED'
    `).run(
      status,
      errorMessage,
      status,
      attemptId
    );

    if (result.changes !== 1) {
      throw httpError(
        409,
        'Printing attempt has changed.'
      );
    }

    return res.json({
      data: db.prepare(`
        SELECT *
        FROM print_attempts
        WHERE id = ?
      `).get(attemptId)
    });

  } catch (error) {
    return respondError(res, error);
  }
}

// ==========================================
// MANUALLY CLEAR AN UNRESOLVED ATTEMPT
// OWNER ONLY
// ==========================================

export function clearPrintAttempt(req, res) {
  try {
    const orderId = validateId(req.params.id);

    const attemptId = validateId(
      req.params.attemptId
    );

    const userId = validateId(req.session.user.id);

    const reason = req.body?.reason;

    if (
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.length > 500 ||
      req.body?.queue_checked !== true
    ) {
      throw httpError(
        400,
        'Printer queue verification and a reason are required.'
      );
    }

    const auditMessage =
      `Cleared by user ${userId}: ${reason.trim()}`;

    const result = db.prepare(`
      UPDATE print_attempts
      SET
        status = 'CLEARED',
        error_message =
          COALESCE(error_message, '') || ' | ' || ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND job_order_id = ?
        AND status IN ('RESERVED', 'UNKNOWN')
    `).run(
      auditMessage,
      attemptId,
      orderId
    );

    if (result.changes !== 1) {
      throw httpError(
        409,
        'No unresolved printing attempt found.'
      );
    }

    return res.json({
      data: db.prepare(`
        SELECT *
        FROM print_attempts
        WHERE id = ?
      `).get(attemptId)
    });

  } catch (error) {
    return respondError(res, error);
  }
}