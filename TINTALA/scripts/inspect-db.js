import db from '../src/db/database.js';

console.log('\n====================================');
console.log(' TINTALA DATABASE VERIFICATION');
console.log('====================================');

console.log('\nDATABASE LOCATION:');
console.table(db.pragma('database_list'));

console.log('\nUSER ROLES:');

console.table(
  db.prepare(`
    SELECT role, COUNT(*) AS total
    FROM users
    GROUP BY role
  `).all()
);

console.log('\nTABLE RECORD COUNTS:');

const tables = [
  'users',
  'job_orders',
  'status_logs',
  'payment_transactions'
];

console.table(
  tables.map(table => {
    const { total } = db.prepare(
      `SELECT COUNT(*) AS total FROM ${table}`
    ).get();

    return {
      table,
      total,
      minimum: 20,
      status: total >= 20 ? 'PASSED' : 'INCOMPLETE'
    };
  })
);

console.log('\nJOB ORDER STATUSES:');

console.table(
  db.prepare(`
    SELECT status, COUNT(*) AS total
    FROM job_orders
    GROUP BY status
  `).all()
);

console.log('\nPAYMENT STATUSES:');

console.table(
  db.prepare(`
    SELECT status, COUNT(*) AS total
    FROM payment_transactions
    GROUP BY status
  `).all()
);

db.close();

console.log('\nDatabase verification completed.');