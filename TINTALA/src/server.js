
import app from './app.js';
import db from './db/database.js';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// ==========================================
// TINTALA — SERVER INITIALIZATION
// ==========================================

const port = Number(process.env.PORT) || 3000;

const allowDemoSeed =
  process.env.ALLOW_DEMO_SEED === 'true';

function initializeDatabase() {

  const userCount = db.prepare(`
    SELECT COUNT(*) AS count
    FROM users
  `).get().count;

  const orderCount = db.prepare(`
    SELECT COUNT(*) AS count
    FROM job_orders
  `).get().count;

  const isEmpty =
    userCount === 0 &&
    orderCount === 0;

  if (!isEmpty) {

    console.log(
      'Database contains existing records. Seeding skipped.'
    );

    return;

  }

  if (!allowDemoSeed) {

    console.log(
      'Database is empty. Automatic demo seeding is disabled.'
    );

    console.log(
      'Set ALLOW_DEMO_SEED=true for academic demonstration.'
    );

    return;

  }

  console.log(
    'Empty demonstration database detected.'
  );

  console.log(
    'Initializing TINTALA sample records...'
  );

  const seedScript = fileURLToPath(
    new URL('./db/seed.js', import.meta.url)
  );

  execFileSync(
    process.execPath,
    [seedScript],
    {
      stdio: 'inherit',
      env: process.env
    }
  );

  const seededUsers = db.prepare(`
    SELECT COUNT(*) AS count
    FROM users
  `).get().count;

  if (seededUsers === 0) {

    throw new Error(
      'Database initialization did not create sample users.'
    );

  }

  console.log(
    'Demonstration database initialized successfully.'
  );

}

// ==========================================
// START APPLICATION
// ==========================================

try {

  initializeDatabase();

  app.listen(port, '0.0.0.0', () => {

    console.log(
      `TINTALA is running at http://localhost:${port}`
    );

  });

} catch (error) {

  console.error(
    'TINTALA startup failed:',
    error.message
  );

  process.exitCode = 1;

}
