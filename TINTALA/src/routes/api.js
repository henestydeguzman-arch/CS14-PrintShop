
import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';

import db, { uploadDir } from '../db/database.js';

import {
  register,
  login,
  logout,
  demoLogin
} from '../controllers/authController.js';

import {
  createOrder,
  customers,
  deleteOrder,
  getOrderById,
  getOrderFile,
  listOrders,
  salesReport,
  salesAnalytics,
  updateStatus,
  verifyClaimCode
} from '../controllers/jobController.js';

import {
  createPaymentSession,
  getPaymentHistory,
  getPaymentReceipt,
  handlePaymentSessionWebhook
} from '../controllers/paymentController.js';

import {
  requireLogin,
  requireRole
} from '../middleware/auth.js';

import { getQrImage } from '../services/qr.js';

import {
  loginLimiter,
  registrationLimiter
} from '../middleware/rateLimiter.js';

const router = Router();

// Xendit Payment Session webhook.
// Public route: Xendit authenticates using x-callback-token
// inside paymentController.js.
router.post(
  '/webhooks/xendit/payment-session',
  handlePaymentSessionWebhook
);

// Use the upload directory configured in database.js.
const allowedTypes = {
  '.pdf': ['application/pdf'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
};

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    callback(null, uploadDir);
  },

  filename: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${crypto.randomUUID()}${extension}`;

    callback(null, uniqueName);
  }
});

const upload = multer({
  storage,

  limits: {
    fileSize: 20 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const acceptedMimeTypes = allowedTypes[extension];

    if (
      !acceptedMimeTypes ||
      !acceptedMimeTypes.includes(file.mimetype)
    ) {
      return callback(
        new Error('Only PDF, DOCX, JPG, JPEG, and PNG files are allowed.')
      );
    }

    callback(null, true);
  }
});

// Handle upload errors before reaching the controller.
function handleUpload(req, res, next) {
  upload.single('printFile')(req, res, error => {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          error: 'The uploaded file must not exceed 20 MB.'
        });
      }

      return res.status(400).json({
        error: error.message
      });
    }

    return res.status(400).json({
      error: error.message || 'Unable to upload file.'
    });
  });
}

// Authentication

router.post(
  '/auth/register',
  registrationLimiter,
  register
);

router.post(
  '/auth/login',
  loginLimiter,
  login
);

router.post(
  '/auth/demo-login',
  loginLimiter,
  demoLogin
);

router.post('/auth/logout', logout);

router.get('/auth/me', (req, res) => {
  res.json({
    user: req.session.user || null
  });
});

// Verify customer QR claim code.
router.get(
  '/claims/:code',
  requireRole('owner', 'staff'),
  verifyClaimCode
);

// Job orders
router.get('/orders', requireLogin, listOrders);
router.get('/orders/:id', requireLogin, getOrderById);

// Actual file upload.
router.post(
  '/orders',
  requireLogin,
  handleUpload,
  createOrder
);

// Create or reuse a Xendit checkout session.
// Customers can only pay for their own job orders.
router.post(
  '/orders/:id/payment-session',
  requireLogin,
  createPaymentSession
);

// Payment history.
// Customers see only their own payments.
// Staff and owners can view payments for all job orders.
router.get(
  '/payments',
  requireLogin,
  getPaymentHistory
);

// Printable receipt data.
// Only completed payments can generate a receipt.
router.get(
  '/payments/:id/receipt',
  requireLogin,
  getPaymentReceipt
);

// Secure file download.
router.get(
  '/orders/:id/file',
  requireLogin,
  getOrderFile
);

// Job order status.
router.put(
  '/orders/:id/status',
  requireRole('owner', 'staff'),
  updateStatus
);

// Delete job order.
router.delete(
  '/orders/:id',
  requireRole('owner'),
  deleteOrder
);

// Customers and reports.
router.get(
  '/customers',
  requireRole('owner', 'staff'),
  customers
);

router.get(
  '/reports/daily-sales',
  requireRole('owner', 'staff'),
  salesReport
);

// Advanced sales reports — Owner only.
router.get(
  '/reports/sales',
  requireRole('owner'),
  salesAnalytics
);

// QR code.

// ==========================================
// TINTALA — SECURE QR CLAIM GENERATION
// ==========================================

router.get(
  '/orders/:id/qr',
  requireLogin,
  async (req, res, next) => {

    try {

      const id = Number(req.params.id);
      const user = req.session.user;

      // Validate job order ID.
      if (!Number.isSafeInteger(id) || id < 1) {

        return res.status(400).json({
          error: 'Invalid job order ID.'
        });

      }

      // Customers may access only their own orders.
      const order = user.role === 'customer'
        ? db.prepare(`
            SELECT *
            FROM job_orders
            WHERE id = ?
              AND customer_id = ?
          `).get(id, user.id)

        : db.prepare(`
            SELECT *
            FROM job_orders
            WHERE id = ?
          `).get(id);

      if (!order) {

        return res.status(404).json({
          error: 'Job order not found.'
        });

      }

      // Customer claim QR is available only
      // after payment and printing are completed.
      if (user.role === 'customer') {

        const completedPayment = db.prepare(`
          SELECT id
          FROM payment_transactions
          WHERE job_order_id = ?
            AND status = 'COMPLETED'
            AND payment_id IS NOT NULL
            AND TRIM(payment_id) <> ''
          LIMIT 1
        `).get(order.id);

        if (!completedPayment) {

          return res.status(409).json({
            error: 'Payment must be verified before accessing the claim QR code.'
          });

        }

        if (order.status !== 'Ready') {

          return res.status(409).json({
            error: 'The claim QR code is available only when the order is ready for pickup.'
          });

        }

      }

      // Generate QR only after authorization.
      const qrImage = await getQrImage(
        order.job_code
      );

      res.set('Cache-Control', 'private, no-store');

      return res.type('png').send(qrImage);

    } catch (error) {

      next(error);

    }

  }
);


export default router;
