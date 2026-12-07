
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import db, { uploadDir } from './database.js';

// ==========================================
// TINTALA — DEMONSTRATION DATABASE SEED
// ==========================================

// Prevent accidental seeding in production.
if (
  process.env.NODE_ENV === 'production' &&
  process.env.ALLOW_DEMO_SEED !== 'true'
) {
  throw new Error(
    'Demo seeding is disabled in production.'
  );
}

// Require a fresh database for demonstration data.
const existingUsers = db.prepare(`
  SELECT COUNT(*) AS total FROM users
`).get().total;

const existingOrders = db.prepare(`
  SELECT COUNT(*) AS total FROM job_orders
`).get().total;

if (existingUsers > 0 || existingOrders > 0) {

  console.log(
    'Database already contains records. Seeding skipped.'
  );

  db.close();

  process.exit(0);
}

const USERS_PER_ROLE = 20;
const TOTAL_ORDERS = 32;

const DEMO_PASSWORD =
  process.env.DEMO_PASSWORD || 'TintalaDemo123!';

const passwordHash = await bcrypt.hash(
  DEMO_PASSWORD,
  10
);

// ==========================================
// PREPARED STATEMENTS
// ==========================================

const insertUser = db.prepare(`
  INSERT INTO users (
    name,
    email,
    password_hash,
    role
  )
  VALUES (?, ?, ?, ?)
`);

const insertOrder = db.prepare(`
  INSERT INTO job_orders (
    job_code,
    customer_id,
    created_by,
    title,
    file_name,
    paper_size,
    color_type,
    pages,
    copies,
    binding,
    unit_price,
    total_price,
    status,
    notes,
    file_path
  )
  VALUES (
    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  )
`);

const insertPayment = db.prepare(`
  INSERT INTO payment_transactions (
    job_order_id,
    reference_id,
    payment_id,
    amount,
    currency,
    status,
    paid_at
  )
  VALUES (
    ?, ?, ?, ?, 'PHP', 'COMPLETED',
    CURRENT_TIMESTAMP
  )
`);

const insertLog = db.prepare(`
  INSERT INTO status_logs (
    job_order_id,
    changed_by,
    old_status,
    new_status,
    note
  )
  VALUES (?, ?, ?, ?, ?)
`);

// ==========================================
// SAMPLE PDF GENERATOR
// ==========================================

// Generates a fictional one-page PDF.
// No real customer information is included.

function createSamplePdf(filePath, orderCode) {

  const content =
    'BT /F1 18 Tf 50 750 Td ' +
    '(TINTALA Sample Print Document) Tj ' +
    '0 -35 Td /F1 12 Tf ' +
    `(${orderCode}) Tj ` +
    '0 -25 Td ' +
    '(Demonstration purposes only.) Tj ET';

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',

    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',

    '<< /Type /Page /Parent 2 0 R ' +
    '/MediaBox [0 0 612 792] ' +
    '/Resources << /Font << /F1 4 0 R >> >> ' +
    '/Contents 5 0 R >>',

    '<< /Type /Font /Subtype /Type1 ' +
    '/BaseFont /Helvetica >>',

    `<< /Length ${Buffer.byteLength(content)} >>\n` +
    `stream\n${content}\nendstream`
  ];

  let pdf = '%PDF-1.4\n';

  const offsets = [0];

  objects.forEach((object, index) => {

    offsets.push(Buffer.byteLength(pdf));

    pdf += `${index + 1} 0 obj\n`;

    pdf += `${object}\nendobj\n`;

  });

  const xrefPosition = Buffer.byteLength(pdf);

  pdf += `xref\n0 ${objects.length + 1}\n`;

  pdf += '0000000000 65535 f \n';

  for (const offset of offsets.slice(1)) {

    pdf +=
      `${String(offset).padStart(10, '0')} 00000 n \n`;

  }

  pdf +=
    `trailer\n<< /Size ${objects.length + 1} ` +
    '/Root 1 0 R >>\n';

  pdf += `startxref\n${xrefPosition}\n%%EOF\n`;

  fs.writeFileSync(filePath, pdf);

}

// ==========================================
// SAMPLE DATA
// ==========================================

const roles = [
  'owner',
  'staff',
  'customer'
];

const sizes = [
  'A4',
  'A3',
  'Letter',
  'Legal'
];

const colors = [
  'black_white',
  'colored'
];

const bindings = [
  'none',
  'softbind',
  'hardbind',
  'spiral'
];

const titles = [
  'Class Handout',
  'Research Paper',
  'Business Flyer',
  'Thesis Draft',
  'School Activity',
  'Project Documentation',
  'Office Report',
  'Presentation Materials'
];

const paperRates = {
  A4: 2,
  A3: 4,
  Letter: 2,
  Legal: 3
};

const bindingRates = {
  none: 0,
  softbind: 35,
  hardbind: 80,
  spiral: 25
};

const createdFiles = [];

// ==========================================
// DATABASE SEED TRANSACTION
// ==========================================

const seed = db.transaction(() => {

  // Create 20 sample accounts per role.

  for (const role of roles) {

    for (let i = 1; i <= USERS_PER_ROLE; i++) {

      const number = String(i).padStart(2, '0');

      const label =
        role.charAt(0).toUpperCase() +
        role.slice(1);

      insertUser.run(
        `${label} Demo ${number}`,
        `${role}${number}@tintala.demo`,
        passwordHash,
        role
      );

    }

  }

  const owner = db.prepare(`
    SELECT id FROM users
    WHERE role = 'owner'
    ORDER BY id
    LIMIT 1
  `).get();

  const staff = db.prepare(`
    SELECT id FROM users
    WHERE role = 'staff'
    ORDER BY id
  `).all();

  const customers = db.prepare(`
    SELECT id FROM users
    WHERE role = 'customer'
    ORDER BY id
  `).all();

  fs.mkdirSync(uploadDir, {
    recursive: true
  });

  // Create 32 sample print job orders.

  for (let i = 1; i <= TOTAL_ORDERS; i++) {

    const number = String(i).padStart(3, '0');

    const code = `TN-DEMO-${number}`;

    const customer =
      customers[(i - 1) % customers.length];

    const staffMember =
      staff[(i - 1) % staff.length];

    const paperSize =
      sizes[(i - 1) % sizes.length];

    const colorType =
      colors[(i - 1) % colors.length];

    const binding =
      bindings[(i - 1) % bindings.length];

    const pages = 1;

    const copies = (i % 4) + 1;

    const unitPrice =
      paperRates[paperSize] *
      (colorType === 'colored' ? 5 : 1);

    const totalPrice =
      unitPrice * pages * copies +
      bindingRates[binding] * copies;

    // Keep sample order and payment states consistent.

    let status;

    if (i <= 8) {

      status = 'Pending';

    } else if (i <= 16) {

      status = 'Processing';

    } else if (i <= 24) {

      status = 'Ready';

    } else {

      status = 'Released';

    }

    const isPaid = i > 8;

    const fileName =
      `sample-document-${number}.pdf`;

    const filePath =
      path.join(uploadDir, fileName);

    if (!fs.existsSync(filePath)) {

      createSamplePdf(filePath, code);

      createdFiles.push(filePath);

    }

    const result = insertOrder.run(
      code,
      customer.id,
      customer.id,
      titles[(i - 1) % titles.length],
      fileName,
      paperSize,
      colorType,
      pages,
      copies,
      binding,
      unitPrice,
      totalPrice,
      status,
      'Seeded demonstration order only.',
      filePath
    );

    const orderId =
      Number(result.lastInsertRowid);

    // Record order creation.

    insertLog.run(
      orderId,
      customer.id,
      null,
      'Pending',
      'Demo order created.'
    );

    // Create simulated payments for eligible demo orders.
    // No external payment API is called.

    if (isPaid) {

      insertPayment.run(
        orderId,
        `DEMO-REF-${number}`,
        `DEMO-PAYMENT-${number}`,
        totalPrice
      );

    }

    // Create consistent order status history.

    if (
      ['Processing', 'Ready', 'Released']
        .includes(status)
    ) {

      insertLog.run(
        orderId,
        staffMember.id,
        'Pending',
        'Processing',
        'Demo printing started.'
      );

    }

    if (
      ['Ready', 'Released'].includes(status)
    ) {

      insertLog.run(
        orderId,
        staffMember.id,
        'Processing',
        'Ready',
        'Demo documents ready for pickup.'
      );

    }

    if (status === 'Released') {

      insertLog.run(
        orderId,
        owner.id,
        'Ready',
        'Released',
        'Demo order released.'
      );

    }

  }

});

// ==========================================
// EXECUTE AND VERIFY
// ==========================================

try {

  seed();

  console.log('\n====================================');

  console.log(' TINTALA DEMO SEED COMPLETED');

  console.log('====================================\n');

  console.table(
    db.prepare(`
      SELECT role, COUNT(*) AS total
      FROM users
      GROUP BY role
    `).all()
  );

  const tables = [
    'users',
    'job_orders',
    'payment_transactions',
    'status_logs'
  ];

  console.table(

    tables.map(table => ({

      table,

      total: db.prepare(
        `SELECT COUNT(*) AS total FROM ${table}`
      ).get().total

    }))

  );

  console.log(
    'All seeded payments are simulated demo records.'
  );

  console.log(
    'No actual Xendit transactions were created.'
  );

} catch (error) {

  for (const file of createdFiles) {

    fs.rmSync(file, {
      force: true
    });

  }

  console.error(
    'Seeding failed:',
    error.message
  );

  process.exitCode = 1;

} finally {

  db.close();

}
