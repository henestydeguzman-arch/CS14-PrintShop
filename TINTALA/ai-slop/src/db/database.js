import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../../data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'tintala.sqlite'));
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
 status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Processing','Ready','Released','Cancelled')),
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
export default db;
