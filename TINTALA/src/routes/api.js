
import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';

import db, { uploadDir } from '../db/database.js';

import {
    register,
    login,
    logout
} from '../controllers/authController.js';

import {
  createOrder,
  customers,
  deleteOrder,
  getOrderById,
  getOrderFile,
  listOrders,
  salesReport,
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
  '.png': ['image/png']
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
        new Error('Only PDF, JPG, JPEG, and PNG files are allowed.')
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

router.post('/auth/register', register);

router.post('/auth/login', login);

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

// QR code.
router.get('/orders/:id/qr', requireLogin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    const order = req.session.user.role === 'customer'
      ? db.prepare(
          'SELECT * FROM job_orders WHERE id = ? AND customer_id = ?'
        ).get(id, req.session.user.id)
      : db.prepare(
          'SELECT * FROM job_orders WHERE id = ?'
        ).get(id);

    if (!order) {
      return res.status(404).json({
        error: 'Job order not found.'
      });
    }

    res.type('png').send(await getQrImage(order.job_code));
  } catch (error) {
    next(error);
  }
});

export default router;
