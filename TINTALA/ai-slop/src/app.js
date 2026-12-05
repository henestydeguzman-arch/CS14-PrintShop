import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import api from './routes/api.js';
import { requestLogger } from './middleware/logger.js';
import { notFound, errorHandler } from './middleware/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  name: 'tintala.sid',
  secret: process.env.SESSION_SECRET || 'local-development-secret-change-before-deploy',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(requestLogger);
app.use(express.static(path.resolve(__dirname, '../public')));
app.use('/api', api);
app.get('/architecture', (req,res) => res.sendFile(path.resolve(__dirname, '../docs/architecture.html')));
app.get('/compare', (req,res) => res.sendFile(path.resolve(__dirname, '../public/compare.html')));
app.use('/api', notFound);
app.use(errorHandler);
export default app;
