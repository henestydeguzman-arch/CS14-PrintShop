import bcrypt from 'bcryptjs';
import db from './database.js';

const passwordHash = await bcrypt.hash('TintalaDemo123!', 10);
const insertUser = db.prepare('INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES (?,?,?,?)');
const insertOrder = db.prepare(`INSERT OR IGNORE INTO job_orders
 (job_code,customer_id,created_by,title,file_name,paper_size,color_type,pages,copies,binding,unit_price,total_price,status,notes)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const seed = db.transaction(() => {
  for (const role of ['owner','staff','customer']) {
    for (let i=1;i<=20;i++) {
      const label = role === 'owner' ? 'Owner' : role === 'staff' ? 'Staff' : 'Customer';
      insertUser.run(`${label} Demo ${String(i).padStart(2,'0')}`, `${role}${String(i).padStart(2,'0')}@tintala.demo`, passwordHash, role);
    }
  }
  const owner = db.prepare("SELECT id FROM users WHERE role='owner' ORDER BY id LIMIT 1").get().id;
  const customers = db.prepare("SELECT id FROM users WHERE role='customer' ORDER BY id").all();
  const sizes = ['A4','A3','Letter','Legal'];
  const colors = ['black_white','colored'];
  const bindings = ['none','softbind','hardbind','spiral'];
  for (let i=1;i<=24;i++) {
    const pages = (i % 8) + 2, copies = (i % 4) + 1;
    const size = sizes[i % sizes.length], color = colors[i % 2], binding = bindings[i % 4];
    const unit = (size === 'A3' ? 4 : size === 'Legal' ? 3 : 2) * (color === 'colored' ? 5 : 1);
    const total = unit * pages * copies + ({none:0,softbind:35,hardbind:80,spiral:25}[binding] * copies);
    const status = ['Pending','Processing','Ready','Released'][i % 4];
    insertOrder.run(`TN-DEMO-${String(i).padStart(3,'0')}`, customers[(i-1)%customers.length].id, owner,
      ['Class Handout','Research Paper','Business Flyer','Thesis Draft'][i%4], `sample-document-${i}.pdf`,
      size,color,pages,copies,binding,unit,total,status,'Seeded demonstration order');
  }
});
seed();
console.log('Seed complete: 20 owners, 20 staff, 20 customers and 24 job orders.');
console.log('Demo password for all accounts: TintalaDemo123!');
