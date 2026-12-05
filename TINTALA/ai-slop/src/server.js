import app from './app.js';
import db from './db/database.js';
const port = Number(process.env.PORT) || 3000;
const userCount = db.prepare('SELECT COUNT(*) count FROM users').get().count;
if (!userCount) {
  console.log('No sample users found. Run npm run seed to load the demo data.');
}
app.listen(port, '0.0.0.0', () => console.log(`TINTALA is running at http://localhost:${port}`));
