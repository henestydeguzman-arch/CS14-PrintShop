import { Router } from 'express';
import { login, logout } from '../controllers/authController.js';
import { createOrder, customers, deleteOrder, getOrderById, listOrders, salesReport, updateStatus } from '../controllers/jobController.js';
import { requireLogin, requireRole } from '../middleware/auth.js';
import { getQrImage } from '../services/qr.js';

const router = Router();
router.post('/auth/login', login);
router.post('/auth/logout', logout);
router.get('/auth/me', (req,res) => res.json({ user: req.session.user || null }));
router.get('/orders', requireLogin, listOrders);
router.get('/orders/:id', requireLogin, getOrderById);
router.post('/orders', requireLogin, createOrder);
router.put('/orders/:id/status', requireRole('owner','staff'), updateStatus);
router.delete('/orders/:id', requireRole('owner'), deleteOrder);
router.get('/customers', requireRole('owner','staff'), customers);
router.get('/reports/daily-sales', requireRole('owner','staff'), salesReport);
router.get('/orders/:id/qr', requireLogin, async (req,res,next) => {
  try {
    const id = Number(req.params.id);
    const order = req.session.user.role === 'customer'
      ? (await import('../db/database.js')).default.prepare('SELECT * FROM job_orders WHERE id=? AND customer_id=?').get(id, req.session.user.id)
      : (await import('../db/database.js')).default.prepare('SELECT * FROM job_orders WHERE id=?').get(id);
    if (!order) return res.status(404).json({ error: 'Job order not found.' });
    res.type('png').send(await getQrImage(order.job_code));
  } catch (error) { next(error); }
});
export default router;
