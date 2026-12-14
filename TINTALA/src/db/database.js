
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Use the configured data directory, or default to ./data.
export const dataDir = path.resolve(
  process.cwd(),
  process.env.DATA_DIR || './data'
);

// Database file location.
const databaseFile = path.resolve(
  dataDir,
  process.env.DB_FILE || 'tintala.sqlite'
);

// Uploaded print file location.
export const uploadDir = path.resolve(
  process.cwd(),
  process.env.UPLOAD_DIR || path.join(dataDir, 'uploads', 'job-orders')
);

// Create storage directories before opening the database.
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

const db = new Database(databaseFile);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('owner','staff','customer')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS job_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_code TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES users(id),
  created_by INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  paper_size TEXT NOT NULL,
  color_type TEXT NOT NULL,
  pages INTEGER NOT NULL CHECK(pages > 0),
  copies INTEGER NOT NULL CHECK(copies > 0),
  binding TEXT NOT NULL,
  unit_price REAL NOT NULL,
  total_price REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK(status IN ('Pending','Processing','Ready','Released','Cancelled')),
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS status_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_order_id INTEGER NOT NULL REFERENCES job_orders(id),
  changed_by INTEGER NOT NULL REFERENCES users(id),
  old_status TEXT,
  new_status TEXT NOT NULL,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

// Add file_path to existing databases without removing records.
const columns = db.prepare('PRAGMA table_info(job_orders)').all();
const hasFilePath = columns.some(column => column.name === 'file_path');

if (!hasFilePath) {
  db.exec('ALTER TABLE job_orders ADD COLUMN file_path TEXT');
}
// Xendit payment transactions.
// Separate from job_orders so existing job records remain unchanged.
db.exec(`
CREATE TABLE IF NOT EXISTS payment_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  job_order_id INTEGER NOT NULL
    REFERENCES job_orders(id) ON DELETE CASCADE,

  reference_id TEXT NOT NULL UNIQUE,
  session_id TEXT UNIQUE,
  payment_id TEXT,

  payment_link_url TEXT,

  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'PHP',

  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK(status IN (
      'PENDING',
      'COMPLETED',
      'EXPIRED',
      'FAILED'
    )),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_job_order
ON payment_transactions(job_order_id);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_status
ON payment_transactions(status);
`);

// ==========================================
// AUTOMATIC PRINTING HISTORY
// ==========================================

db.exec(`
CREATE TABLE IF NOT EXISTS print_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  job_order_id INTEGER NOT NULL
    REFERENCES job_orders(id) ON DELETE CASCADE,

  requested_by INTEGER NOT NULL
    REFERENCES users(id),

  printer_name TEXT NOT NULL,

  paper_size TEXT NOT NULL,
  color_type TEXT NOT NULL,

  pages INTEGER NOT NULL CHECK(pages > 0),
  copies INTEGER NOT NULL CHECK(copies > 0),

  status TEXT NOT NULL DEFAULT 'RESERVED'
    CHECK(status IN (
      'RESERVED',
      'SUBMITTED',
      'UNKNOWN',
      'CANCELLED',
      'CLEARED'
    )),

  reprint_reason TEXT DEFAULT '',
  error_message TEXT DEFAULT '',

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  submitted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_print_attempts_order
ON print_attempts(job_order_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_print_attempts_active
ON print_attempts(job_order_id)
WHERE status IN ('RESERVED', 'UNKNOWN');
`);

export default db;
