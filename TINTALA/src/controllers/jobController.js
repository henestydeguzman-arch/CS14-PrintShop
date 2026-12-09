
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import db, { dataDir, uploadDir } from '../db/database.js';
import { calculatePrice, summarizeSales } from '../services/pricing.js';
import { sendEmail } from '../services/emailService.js';

// Retrieve a job order together with its customer information
// and its derived payment status.
const getOrder = db.prepare(`
  SELECT
    j.*,
    u.name AS customer_name,
    u.email AS customer_email,
    CASE
      WHEN EXISTS (
        SELECT 1
        FROM payment_transactions pt
        WHERE pt.job_order_id = j.id
          AND pt.status = 'COMPLETED'
          AND pt.payment_id IS NOT NULL
      ) THEN 'PAID'

      WHEN EXISTS (
        SELECT 1
        FROM payment_transactions pt
        WHERE pt.job_order_id = j.id
          AND pt.status = 'PENDING'
      ) THEN 'AWAITING_PAYMENT'

      ELSE 'UNPAID'
    END AS payment_status
  FROM job_orders j
  JOIN users u ON u.id = j.customer_id
  WHERE j.id = ?
`);

const visibleOrder = (req, id) => {
  const order = getOrder.get(id);

  if (!order) return null;

  if (
    req.session.user.role === 'customer' &&
    Number(order.customer_id) !== Number(req.session.user.id)
  ) {
    return null;
  }

  return order;
};

// Escape HTML values before including them in email templates.
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function formatMoney(amount) {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP'
  }).format(Number(amount) || 0);
}

// Send emails in the background.
// Email failures will not interrupt job order operations.
function queueEmail(options) {
  void sendEmail(options)
    .then(result => {
      if (!result.sent) {
        console.error(
          'TINTALA notification not sent:',
          result.reason
        );
      }
    })
    .catch(error => {
      console.error(
        'TINTALA notification error:',
        error.message
      );
    });
}

// Notify the customer and owner when a new order is created.
function notifyNewOrder(order) {
  if (!order) return;

  const details = `
Job Order: ${order.job_code}
Title: ${order.title}
File: ${order.file_name}
Paper Size: ${order.paper_size}
Color Type: ${order.color_type}
Pages: ${order.pages}
Copies: ${order.copies}
Binding: ${order.binding}
Total Price: ${formatMoney(order.total_price)}
Status: ${order.status}
  `.trim();

  const safeDetails = escapeHtml(details);

  // Customer confirmation.
  if (order.customer_email) {
    queueEmail({
      to: order.customer_email,
      subject: `TINTALA: Job Order ${order.job_code} Received`,
      text: `
Hello ${order.customer_name},

Your print job order has been successfully submitted.

${details}

Thank you for choosing TINTALA!
      `.trim(),
      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;color:#333;">
          <h2>TINTALA</h2>
          <h3>Job Order Received!</h3>
          <p>Hello ${escapeHtml(order.customer_name)},</p>
          <p>Your print job order has been successfully submitted.</p>
          <pre style="white-space:pre-wrap;background:#f5f5f5;padding:15px;border-radius:8px;">${safeDetails}</pre>
          <p>Thank you for choosing TINTALA!</p>
        </div>
      `
    });
  }

  // Optional owner notification.
  const ownerEmail = process.env.OWNER_NOTIFICATION_EMAIL;

  if (ownerEmail) {
    queueEmail({
      to: ownerEmail,
      subject: `TINTALA: New Job Order ${order.job_code}`,
      text: `
A new print job order has been submitted.

Customer: ${order.customer_name}
Email: ${order.customer_email || 'Not provided'}

${details}
      `.trim(),
      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;color:#333;">
          <h2>TINTALA - New Job Order</h2>
          <p>A new print job order has been submitted.</p>
          <p><strong>Customer:</strong> ${escapeHtml(order.customer_name)}</p>
          <p><strong>Email:</strong> ${escapeHtml(order.customer_email || 'Not provided')}</p>
          <p><strong>Job Code:</strong> ${escapeHtml(order.job_code)}</p>
          <p><strong>Title:</strong> ${escapeHtml(order.title)}</p>
          <pre style="white-space:pre-wrap;background:#f5f5f5;padding:15px;border-radius:8px;">${safeDetails}</pre>
        </div>
      `
    });
  }
}

// Notify the customer whenever the job status changes.
function notifyStatusChange(order, newStatus, note = '') {
  if (!order || !order.customer_email) return;

  const isReady = newStatus === 'Ready';

  const message = isReady
    ? 'Good news! Your printed order is now ready for pickup. Please contact the print shop if you need assistance.'
    : `Your job order status has been changed to ${newStatus}.`;

  const subject = isReady
    ? `TINTALA: Your Order ${order.job_code} Is Ready for Pickup!`
    : `TINTALA: Job Order ${order.job_code} Status Updated`;

  const text = `
Hello ${order.customer_name},

${message}

Job Order: ${order.job_code}
Title: ${order.title}
New Status: ${newStatus}
${note ? `Note: ${note}` : ''}

Thank you for choosing TINTALA!
  `.trim();

  queueEmail({
    to: order.customer_email,
    subject,
    text,
    html: `
      <div style="font-family:Arial,sans-serif;padding:20px;color:#333;">
        <h2>TINTALA</h2>
        <h3>${isReady ? 'Your Order Is Ready for Pickup!' : 'Job Order Status Updated'}</h3>
        <p>Hello ${escapeHtml(order.customer_name)},</p>
        <p>${escapeHtml(message)}</p>
        <p><strong>Job Order:</strong> ${escapeHtml(order.job_code)}</p>
        <p><strong>Title:</strong> ${escapeHtml(order.title)}</p>
        <p><strong>New Status:</strong> ${escapeHtml(newStatus)}</p>
        ${note ? `<p><strong>Note:</strong> ${escapeHtml(note)}</p>` : ''}
        <p>Thank you for choosing TINTALA!</p>
      </div>
    `
  });
}

// Remove an uploaded file if order creation fails or the order is deleted.
function removeUploadedFile(filePath) {
  if (!filePath) return;

  try {
    const absolutePath = path.resolve(dataDir, filePath);
    const allowedDirectory = uploadDir;

    if (
      absolutePath.startsWith(allowedDirectory + path.sep) &&
      fs.existsSync(absolutePath)
    ) {
      fs.unlinkSync(absolutePath);
    }
  } catch (error) {
    console.error('Unable to remove uploaded file:', error.message);
  }
}

// Shared payment-status expression for job-order listings.
const paymentStatusQuery = `
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM payment_transactions pt
      WHERE pt.job_order_id = j.id
        AND pt.status = 'COMPLETED'
        AND pt.payment_id IS NOT NULL
    ) THEN 'PAID'

    WHEN EXISTS (
      SELECT 1
      FROM payment_transactions pt
      WHERE pt.job_order_id = j.id
        AND pt.status = 'PENDING'
    ) THEN 'AWAITING_PAYMENT'

    ELSE 'UNPAID'
  END AS payment_status
`;

// Retrieve job orders with their latest payment state.
// Customers do not see orders that have already been paid.
// Staff and owners continue to see all job orders.
export function listOrders(req, res) {
  try {
    const user = req.session.user;

    const rows = user.role === 'customer'
      ? db.prepare(`
          SELECT
            j.*,
            u.name AS customer_name,
            ${paymentStatusQuery}
          FROM job_orders j
          JOIN users u ON u.id = j.customer_id
          WHERE j.customer_id = ?
            AND NOT EXISTS (
              SELECT 1
              FROM payment_transactions pt
              WHERE pt.job_order_id = j.id
                AND pt.status = 'COMPLETED'
                AND pt.payment_id IS NOT NULL
            )
          ORDER BY j.id DESC
        `).all(user.id)
      : db.prepare(`
          SELECT
            j.*,
            u.name AS customer_name,
            ${paymentStatusQuery}
          FROM job_orders j
          JOIN users u ON u.id = j.customer_id
          ORDER BY j.id DESC
        `).all();

    return res.json({ data: rows });
  } catch (error) {
    console.error('TINTALA job order listing error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve job orders.'
    });
  }
}


export function getOrderById(req, res) {
  const order = visibleOrder(req, Number(req.params.id));

  if (!order) {
    return res.status(404).json({
      error: 'Job order not found.'
    });
  }

  const role = req.session.user.role;

  // Preserve the existing customer response.
  if (!['owner', 'staff'].includes(role)) {
    return res.json({ data: order });
  }

  // Retrieve recorded status changes for management roles.
  const history = db.prepare(`
    SELECT
      sl.id,
      sl.old_status,
      sl.new_status,
      sl.created_at,
      u.name AS changed_by_name
    FROM status_logs sl
    LEFT JOIN users u
      ON u.id = sl.changed_by
    WHERE sl.job_order_id = ?
    ORDER BY sl.created_at ASC, sl.id ASC
  `).all(order.id);

  return res.json({
    data: order,
    history
  });
}



// ==========================================
// VERIFY QR CLAIM CODE
// Owner and Staff only through API middleware.
// ==========================================

export function verifyClaimCode(req, res) {
  try {
    const code = String(req.params.code || '')
      .trim()
      .toUpperCase();

    // Validate claim code input.
    if (
      !code ||
      code.length > 80 ||
      !/^[A-Z0-9-]+$/.test(code)
    ) {
      return res.status(400).json({
        error: 'Please enter a valid claim code.'
      });
    }

    // Find the corresponding job order.
    const record = db.prepare(`
      SELECT id
      FROM job_orders
      WHERE job_code = ?
    `).get(code);

    if (!record) {
      return res.status(404).json({
        error: 'No job order matches this claim code.'
      });
    }

    // Reuse existing order and payment details.
    const order = getOrder.get(record.id);

    if (!order) {
      return res.status(404).json({
        error: 'Job order not found.'
      });
    }

    let canRelease = false;
    let message = '';

    if (order.status === 'Released') {

      message = 'This order has already been claimed.';

    } else if (order.status === 'Cancelled') {

      message = 'This order has been cancelled.';

    } else if (order.payment_status !== 'PAID') {

      message = 'Payment has not been verified.';

    } else if (order.status !== 'Ready') {

      message = 'This order is not yet ready for pickup.';

    } else {

      canRelease = true;

      message = 'Claim verified. Order is ready for release.';
    }

    return res.json({
      data: {
        id: order.id,
        job_code: order.job_code,
        customer_name: order.customer_name,
        title: order.title,
        file_name: order.file_name,
        paper_size: order.paper_size,
        color_type: order.color_type,
        pages: order.pages,
        copies: order.copies,
        binding: order.binding,
        total_price: order.total_price,
        status: order.status,
        payment_status: order.payment_status,
        can_release: canRelease,
        message
      }
    });

  } catch (error) {

    console.error(
      'Claim verification error:',
      error.message
    );

    return res.status(500).json({
      error: 'Unable to verify the claim code.'
    });
  }
}

// Create a job order and save its uploaded file location.
export function createOrder(req, res) {
  const uploadedFile = req.file;

  try {
    const {
      title,
      fileName,
      paperSize,
      colorType,
      pages,
      copies,
      binding = 'none',
      notes = ''
    } = req.body;

    if (!String(title || '').trim()) {
      removeUploadedFile(uploadedFile?.path);

      return res.status(400).json({
        error: 'Job title is required.'
      });
    }

    const finalFileName = String(
      uploadedFile?.originalname || fileName || ''
    ).trim();

    if (!finalFileName) {
      removeUploadedFile(uploadedFile?.path);

      return res.status(400).json({
        error: 'File name is required. Upload a print file or provide a document description.'
      });
    }

    let price;

    try {
      price = calculatePrice({
        paperSize,
        colorType,
        pages: Number(pages),
        copies: Number(copies),
        binding
      });
    } catch (error) {
      removeUploadedFile(uploadedFile?.path);

      return res.status(400).json({
        error: error.message
      });
    }

    const user = req.session.user;

    const customerId = user.role === 'customer'
      ? user.id
      : Number(req.body.customerId || user.id);

    const customer = db.prepare(
      'SELECT id FROM users WHERE id=? AND role=?'
    ).get(customerId, 'customer');

    if (!customer) {
      removeUploadedFile(uploadedFile?.path);

      return res.status(400).json({
        error: 'Choose a valid customer account.'
      });
    }

    const code = `TN-${Date.now().toString().slice(-7)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const filePath = uploadedFile
      ? path.relative(dataDir, uploadedFile.path).split(path.sep).join('/')
      : null;

    const result = db.prepare(`
      INSERT INTO job_orders (
        job_code,
        customer_id,
        created_by,
        title,
        file_name,
        file_path,
        paper_size,
        color_type,
        pages,
        copies,
        binding,
        unit_price,
        total_price,
        notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      code,
      customerId,
      user.id,
      title.trim(),
      finalFileName,
      filePath,
      paperSize,
      colorType,
      Number(pages),
      Number(copies),
      binding,
      price.unitPrice,
      price.total,
      String(notes || '')
    );

    const id = Number(result.lastInsertRowid);

    db.prepare(`
      INSERT INTO status_logs (
        job_order_id,
        changed_by,
        new_status,
        note
      )
      VALUES (?, ?, ?, ?)
    `).run(
      id,
      user.id,
      'Pending',
      'Job order created'
    );

    const createdOrder = getOrder.get(id);

    // Send customer and owner email notifications.
    notifyNewOrder(createdOrder);

    res.status(201).json({
      data: createdOrder,
      pricing: price
    });
  } catch (error) {
    removeUploadedFile(uploadedFile?.path);
    console.error('Job order creation error:', error);

    res.status(500).json({
      error: 'Unable to create job order. Please try again.'
    });
  }
}

// Allow only the customer who owns the order or authorized staff
// to download its uploaded file.
export function getOrderFile(req, res) {
  const order = visibleOrder(req, Number(req.params.id));

  if (!order) {
    return res.status(404).json({
      error: 'Job order not found.'
    });
  }

  if (!order.file_path) {
    return res.status(404).json({
      error: 'This job order has no uploaded file.'
    });
  }

  const absolutePath = path.resolve(dataDir, order.file_path);
  const allowedDirectory = uploadDir;

  if (!absolutePath.startsWith(allowedDirectory + path.sep)) {
    return res.status(400).json({
      error: 'Invalid file location.'
    });
  }

  if (!fs.existsSync(absolutePath)) {
    return res.status(404).json({
      error: 'Uploaded file could not be found.'
    });
  }

  const storedExtension = path.extname(absolutePath).toLowerCase();

  let downloadName = path.win32.basename(
    String(order.file_name || order.job_code || 'document')
  );

  const allowedDownloadExtensions = [
    '.pdf',
    '.docx',
    '.jpg',
    '.jpeg',
    '.png'
  ];

  if (
    allowedDownloadExtensions.includes(storedExtension) &&
    path.extname(downloadName).toLowerCase() !== storedExtension
  ) {
    downloadName = `${path.parse(downloadName).name}${storedExtension}`;
  }

  res.download(absolutePath, downloadName, error => {
    if (error && !res.headersSent) {
      res.status(500).json({
        error: 'Unable to download the uploaded file.'
      });
    }
  });
}


export function updateStatus(req, res) {
  try {
    const allowed = [
      'Pending',
      'Processing',
      'Ready',
      'Released',
      'Cancelled'
    ];

    const status = String(req.body.status || '');

    // Only the Owner can cancel job orders.
if (
  status === 'Cancelled' &&
  req.session.user.role !== 'owner'
) {
  return res.status(403).json({
    error: 'Only the owner can cancel job orders.'
  });
}

    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({
        error: 'Invalid job order ID.'
      });
    }

    if (!allowed.includes(status)) {
      return res.status(400).json({
        error: 'Choose a valid job status.'
      });
    }

    const order = getOrder.get(id);

    if (!order) {
      return res.status(404).json({
        error: 'Job order not found.'
      });
    }

    // Prevent duplicate release and status reversal.
    if (order.status === 'Released') {
      return res.status(409).json({
        error: 'This order has already been released.'
      });
    }

 // Prevent cancelled orders from being reopened.
if (order.status === 'Cancelled') {
  return res.status(409).json({
    error: 'Cancelled orders cannot be reopened or released.'
  });
}

    // Validate payment and readiness before release.
    if (status === 'Released') {

      if (order.payment_status !== 'PAID') {
        return res.status(409).json({
          error: 'Payment must be verified before release.'
        });
      }

      if (order.status !== 'Ready') {
        return res.status(409).json({
          error: 'The order must be ready before release.'
        });
      }
    }

    // Avoid duplicate status logs.
    if (order.status === status) {
      return res.json({
        data: order
      });
    }

    const note = String(
      req.body.note ||
      (status === 'Released'
        ? 'Order released after verification'
        : 'Status changed')
    );

    // Save the status and audit log together.
    const saveStatus = db.transaction(() => {

      const result = db.prepare(`
        UPDATE job_orders
        SET status=?, updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND status=?
      `).run(
        status,
        order.id,
        order.status
      );

      if (result.changes !== 1) {
        return false;
      }

      db.prepare(`
        INSERT INTO status_logs (
          job_order_id,
          changed_by,
          old_status,
          new_status,
          note
        )
        VALUES (?, ?, ?, ?, ?)
      `).run(
        order.id,
        req.session.user.id,
        order.status,
        status,
        note
      );

      return true;

    });

    if (!saveStatus()) {
      return res.status(409).json({
        error: 'Order status has changed. Please refresh and try again.'
      });
    }

    const updatedOrder = getOrder.get(order.id);

    // Retain existing email notifications.
    notifyStatusChange(
      updatedOrder,
      status,
      note
    );

    return res.json({
      data: updatedOrder
    });

  } catch (error) {

    console.error(
      'Job status update error:',
      error.message
    );

    return res.status(500).json({
      error: 'Unable to update job order status.'
    });

  }
}



export function deleteOrder(req, res) {
  try {

    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {

      return res.status(400).json({
        error: 'Invalid job order ID.'
      });

    }

    const deleteJob = db.transaction(() => {

      const order = getOrder.get(id);

      if (!order) {

        return {
          status: 404,
          error: 'Job order not found.'
        };

      }

      // Preserve completed and pending payment records.
      const payment = db.prepare(`
        SELECT id
        FROM payment_transactions
        WHERE job_order_id = ?
          AND status IN ('COMPLETED', 'PENDING')
        LIMIT 1
      `).get(id);

      if (payment) {

        return {
          status: 409,
          error: 'Orders with completed or pending payments cannot be deleted.'
        };

      }

      // Only pending or cancelled orders may be deleted.
if (!['Pending', 'Cancelled'].includes(order.status)) {

  return {
    status: 409,
    error: 'Only pending or cancelled orders without active payments can be deleted.'
  };

}

      // Delete related status logs and the order together.
      db.prepare(`
        DELETE FROM status_logs
        WHERE job_order_id = ?
      `).run(id);

      db.prepare(`
        DELETE FROM job_orders
        WHERE id = ?
      `).run(id);

      return {
        status: 204,
        filePath: order.file_path
      };

    });

    const result = deleteJob.immediate();

    if (result.status !== 204) {

      return res.status(result.status).json({
        error: result.error
      });

    }

    // Remove the document only after database deletion succeeds.
    removeUploadedFile(result.filePath);

    return res.status(204).end();

  } catch (error) {

    console.error(
      'TINTALA order deletion error:',
      error.message
    );

    return res.status(500).json({
      error: 'Unable to delete the job order.'
    });

  }
}



export function salesReport(req, res) {
  try {

    // Use Philippine time regardless of server location.
    const reportDate = db.prepare(`
      SELECT date('now', '+8 hours') AS today
    `).get().today;

    // Count all job orders created today.
    const orders = db.prepare(`
      SELECT total_price, status
      FROM job_orders
      WHERE date(created_at, '+8 hours') = ?
    `).all(reportDate);

    const summary = summarizeSales(orders);

    // Calculate revenue using completed payments only.
    const paymentSummary = db.prepare(`
      SELECT
        COALESCE(SUM(amount), 0) AS total_sales,
        COUNT(*) AS paid_transactions,
        COUNT(DISTINCT job_order_id) AS paid_orders
      FROM payment_transactions
      WHERE status = 'COMPLETED'
        AND payment_id IS NOT NULL
        AND TRIM(payment_id) <> ''
        AND currency = 'PHP'
        AND paid_at IS NOT NULL
        AND date(paid_at, '+8 hours') = ?
    `).get(reportDate);

        // Current printing workload and daily release count.
    const overview = db.prepare(`
      SELECT
        COUNT(*) AS allJobs,

        COUNT(CASE
          WHEN status IN ('Pending', 'Processing', 'Ready')
          THEN 1
        END) AS activeJobs,

        COUNT(CASE
          WHEN status = 'Pending' THEN 1
        END) AS pending,

        COUNT(CASE
          WHEN status = 'Processing' THEN 1
        END) AS processing,

        COUNT(CASE
          WHEN status = 'Ready' THEN 1
        END) AS ready,

        (
          SELECT COUNT(DISTINCT job_order_id)
          FROM status_logs
          WHERE new_status = 'Released'
            AND date(created_at, '+8 hours') = ?
        ) AS releasedToday

      FROM job_orders
    `).get(reportDate);

    // Preserve existing response fields for the dashboard.
    return res.json({
      data: {
        ...summary,
        overview,

        sales: Number(
          paymentSummary.total_sales.toFixed(2)
        ),

        paidOrders: paymentSummary.paid_orders,

        paidTransactions:
          paymentSummary.paid_transactions
      },

      date: reportDate
    });

  } catch (error) {

    console.error(
      'TINTALA sales report error:',
      error.message
    );

    return res.status(500).json({
      error: 'Unable to retrieve the daily sales report.'
    });

  }
}



// ==========================================
// TINTALA — OWNER SALES REPORTS
// ==========================================

export function salesAnalytics(req, res) {

  try {

    const period = req.query.period ?? 'monthly';

    const allowedPeriods = [
      'daily',
      'weekly',
      'monthly',
      'yearly',
      'all'
    ];

    if (!allowedPeriods.includes(period)) {
      return res.status(400).json({
        error: 'Choose a valid reporting period.'
      });
    }

    // Philippine calendar date.
    const today = db.prepare(`
      SELECT date('now', '+8 hours') AS today
    `).get().today;

    const selectedDate = req.query.date ?? today;

    // Validate the selected date.
    if (
      typeof selectedDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)
    ) {
      return res.status(400).json({
        error: 'Choose a valid date in YYYY-MM-DD format.'
      });
    }

    const parsedDate = new Date(
      `${selectedDate}T00:00:00Z`
    );

    if (
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== selectedDate ||
      selectedDate > today
    ) {
      return res.status(400).json({
        error: 'Choose a valid date that is not in the future.'
      });
    }

    // Completed and verified PHP payments only.
    const paymentFilter = `
      pt.status = 'COMPLETED'
      AND pt.payment_id IS NOT NULL
      AND TRIM(pt.payment_id) <> ''
      AND pt.currency = 'PHP'
      AND pt.paid_at IS NOT NULL
      AND date(pt.paid_at, '+8 hours') IS NOT NULL
    `;

    const localDate = "date(pt.paid_at, '+8 hours')";

    let startDate = null;
    let endDate = null;

    // Determine the reporting date range.
    switch (period) {

      case 'daily':

        startDate = selectedDate;

        endDate = db.prepare(`
          SELECT date(?, '+1 day') AS result
        `).get(selectedDate).result;

        break;

      case 'weekly': {

        const week = db.prepare(`
          SELECT date(
            ?,
            '-' || (
              (CAST(strftime('%w', ?) AS INTEGER) + 6) % 7
            ) || ' days'
          ) AS result
        `).get(selectedDate, selectedDate);

        startDate = week.result;

        endDate = db.prepare(`
          SELECT date(?, '+7 days') AS result
        `).get(startDate).result;

        break;

      }

      case 'monthly':

        startDate = db.prepare(`
          SELECT date(?, 'start of month') AS result
        `).get(selectedDate).result;

        endDate = db.prepare(`
          SELECT date(?, '+1 month') AS result
        `).get(startDate).result;

        break;

      case 'yearly':

        startDate = db.prepare(`
          SELECT date(?, 'start of year') AS result
        `).get(selectedDate).result;

        endDate = db.prepare(`
          SELECT date(?, '+1 year') AS result
        `).get(startDate).result;

        break;

    }

    const conditions = [
      paymentFilter,
      `${localDate} <= ?`
    ];

    const params = [today];

    if (startDate && endDate) {

      conditions.push(
        `${localDate} >= ?`,
        `${localDate} < ?`
      );

      params.push(startDate, endDate);

    }

    const whereClause = conditions.join(' AND ');

    // Calculate total revenue and payment counts.
    const summary = db.prepare(`
      SELECT
        COALESCE(SUM(pt.amount), 0) AS total_sales,
        COUNT(*) AS paid_transactions,
        COUNT(DISTINCT pt.job_order_id) AS paid_orders
      FROM payment_transactions pt
      WHERE ${whereClause}
    `).get(...params);

    // Group chart data according to the period.
    const groupExpression =
      period === 'daily'
        ? "strftime('%H:00', pt.paid_at, '+8 hours')"
        : ['yearly', 'all'].includes(period)
          ? "strftime('%Y-%m', pt.paid_at, '+8 hours')"
          : localDate;

    const chart = db.prepare(`
      SELECT
        ${groupExpression} AS label,
        ROUND(SUM(pt.amount), 2) AS sales,
        COUNT(*) AS transactions
      FROM payment_transactions pt
      WHERE ${whereClause}
      GROUP BY ${groupExpression}
      ORDER BY label ASC
    `).all(...params);

    // Recent completed transactions in the period.
    const transactions = db.prepare(`
      SELECT
        pt.id,
        pt.reference_id,
        pt.payment_id,
        pt.amount,
        pt.currency,
        pt.status,
        pt.paid_at,
        j.job_code,
        j.title,
        j.status AS job_status,
        u.name AS customer_name
      FROM payment_transactions pt
      JOIN job_orders j ON j.id = pt.job_order_id
      JOIN users u ON u.id = j.customer_id
      WHERE ${whereClause}
      ORDER BY pt.paid_at DESC, pt.id DESC
      LIMIT 100
    `).all(...params);

    const inclusiveEndDate = endDate
      ? db.prepare(`
          SELECT date(?, '-1 day') AS result
        `).get(endDate).result
      : today;

    return res.json({
      data: {
        period,
        selectedDate,
        startDate,
        endDate: inclusiveEndDate,
        timezone: 'Asia/Manila',

        totalSales: Number(
          summary.total_sales.toFixed(2)
        ),

        paidTransactions: summary.paid_transactions,
        paidOrders: summary.paid_orders,

        averagePayment: summary.paid_transactions
          ? Number(
              (
                summary.total_sales /
                summary.paid_transactions
              ).toFixed(2)
            )
          : 0,

        chart,
        transactions,
        transactionLimit: 100
      }
    });

  } catch (error) {

    console.error(
      'TINTALA sales analytics error:',
      error.message
    );

    return res.status(500).json({
      error: 'Unable to retrieve sales reports.'
    });

  }

}


export function customers(req, res) {
  res.json({
    data: db.prepare(`
      SELECT id, name, email
      FROM users
      WHERE role='customer'
      ORDER BY name
    `).all()
  });
}
