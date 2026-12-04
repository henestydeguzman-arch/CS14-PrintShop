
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

  res.json({ data: order });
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
      fileName || uploadedFile?.originalname || ''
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

  res.download(absolutePath, path.basename(order.file_name), error => {
    if (error && !res.headersSent) {
      res.status(500).json({
        error: 'Unable to download the uploaded file.'
      });
    }
  });
}

export function updateStatus(req, res) {
  const allowed = [
    'Pending',
    'Processing',
    'Ready',
    'Released',
    'Cancelled'
  ];

  const status = String(req.body.status || '');

  if (!allowed.includes(status)) {
    return res.status(400).json({
      error: 'Choose a valid job status.'
    });
  }

  const order = db.prepare(
    'SELECT * FROM job_orders WHERE id=?'
  ).get(Number(req.params.id));

  if (!order) {
    return res.status(404).json({
      error: 'Job order not found.'
    });
  }

  db.prepare(`
    UPDATE job_orders
    SET status=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(status, order.id);

  const note = String(req.body.note || 'Status changed');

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

  const updatedOrder = getOrder.get(order.id);

  // Notify the customer only if the status actually changed.
  if (order.status !== status) {
    notifyStatusChange(
      updatedOrder,
      status,
      note
    );
  }

  res.json({
    data: updatedOrder
  });
}

export function deleteOrder(req, res) {
  const order = db.prepare(
    'SELECT * FROM job_orders WHERE id=?'
  ).get(Number(req.params.id));

  if (!order) {
    return res.status(404).json({
      error: 'Job order not found.'
    });
  }

  db.prepare(
    'DELETE FROM status_logs WHERE job_order_id=?'
  ).run(order.id);

  db.prepare(
    'DELETE FROM job_orders WHERE id=?'
  ).run(order.id);

  removeUploadedFile(order.file_path);

  res.status(204).end();
}

export function salesReport(req, res) {
  const rows = db.prepare(`
    SELECT total_price, status
    FROM job_orders
    WHERE date(created_at) = date('now', 'localtime')
  `).all();

  res.json({
    data: summarizeSales(rows),
    date: new Date().toISOString().slice(0, 10)
  });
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
