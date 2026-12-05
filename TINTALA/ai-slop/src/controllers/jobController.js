import crypto from 'node:crypto';
import db from '../db/database.js';
import { calculatePrice, summarizeSales } from '../services/pricing.js';

const getOrder = db.prepare(`SELECT j.*, u.name AS customer_name, u.email AS customer_email
 FROM job_orders j JOIN users u ON u.id=j.customer_id WHERE j.id=?`);
const visibleOrder = (req, id) => {
  const order = getOrder.get(id);
  if (!order) return null;
  if (req.session.user.role === 'customer' && order.customer_id !== req.session.user.id) return null;
  return order;
};
export function listOrders(req, res) {
  const user = req.session.user;
  const rows = user.role === 'customer'
    ? db.prepare('SELECT j.*,u.name customer_name FROM job_orders j JOIN users u ON u.id=j.customer_id WHERE customer_id=? ORDER BY j.id DESC').all(user.id)
    : db.prepare('SELECT j.*,u.name customer_name FROM job_orders j JOIN users u ON u.id=j.customer_id ORDER BY j.id DESC').all();
  res.json({ data: rows });
}
export function getOrderById(req, res) {
  const order = visibleOrder(req, Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Job order not found.' });
  res.json({ data: order });
}
export function createOrder(req, res) {
  const { title, fileName, paperSize, colorType, pages, copies, binding = 'none', notes = '' } = req.body;
  if (!String(title || '').trim()) return res.status(400).json({ error: 'Job title is required.' });
  if (!String(fileName || '').trim()) return res.status(400).json({ error: 'File name or document description is required.' });
  let price;
  try { price = calculatePrice({ paperSize, colorType, pages: Number(pages), copies: Number(copies), binding }); }
  catch (error) { return res.status(400).json({ error: error.message }); }
  const user = req.session.user;
  const customerId = user.role === 'customer' ? user.id : Number(req.body.customerId || user.id);
  const customer = db.prepare('SELECT id FROM users WHERE id=? AND role=?').get(customerId, 'customer');
  if (!customer) return res.status(400).json({ error: 'Choose a valid customer account.' });
  const code = `TN-${Date.now().toString().slice(-7)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const result = db.prepare(`INSERT INTO job_orders
   (job_code,customer_id,created_by,title,file_name,paper_size,color_type,pages,copies,binding,unit_price,total_price,notes)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(code, customerId, user.id, title.trim(), fileName.trim(), paperSize, colorType, Number(pages), Number(copies), binding, price.unitPrice, price.total, notes);
  const id = Number(result.lastInsertRowid);
  db.prepare('INSERT INTO status_logs(job_order_id,changed_by,new_status,note) VALUES (?,?,?,?)').run(id, user.id, 'Pending', 'Job order created');
  res.status(201).json({ data: getOrder.get(id), pricing: price });
}
export function updateStatus(req, res) {
  const allowed = ['Pending', 'Processing', 'Ready', 'Released', 'Cancelled'];
  const status = String(req.body.status || '');
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Choose a valid job status.' });
  const order = db.prepare('SELECT * FROM job_orders WHERE id=?').get(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Job order not found.' });
  db.prepare('UPDATE job_orders SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(status, order.id);
  db.prepare('INSERT INTO status_logs(job_order_id,changed_by,old_status,new_status,note) VALUES (?,?,?,?,?)').run(order.id, req.session.user.id, order.status, status, String(req.body.note || 'Status changed'));
  res.json({ data: getOrder.get(order.id) });
}
export function deleteOrder(req, res) {
  const order = db.prepare('SELECT * FROM job_orders WHERE id=?').get(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Job order not found.' });
  db.prepare('DELETE FROM status_logs WHERE job_order_id=?').run(order.id);
  db.prepare('DELETE FROM job_orders WHERE id=?').run(order.id);
  res.status(204).end();
}
export function salesReport(req, res) {
  const rows = db.prepare("SELECT total_price,status FROM job_orders WHERE date(created_at)=date('now','localtime')").all();
  res.json({ data: summarizeSales(rows), date: new Date().toISOString().slice(0,10) });
}
export function customers(req, res) {
  res.json({ data: db.prepare("SELECT id,name,email FROM users WHERE role='customer' ORDER BY name").all() });
}
