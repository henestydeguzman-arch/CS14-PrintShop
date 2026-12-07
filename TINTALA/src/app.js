
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import api from './routes/api.js';
import { requestLogger } from './middleware/logger.js';
import { notFound, errorHandler } from './middleware/errors.js';

const __dirname = path.dirname(
  fileURLToPath(import.meta.url)
);

const app = express();

const isProduction =
  process.env.NODE_ENV === 'production';

// ==========================================
// SESSION SECRET VALIDATION
// ==========================================

const configuredSecret = process.env.SESSION_SECRET;

if (
  isProduction &&
  (
    !configuredSecret ||
    configuredSecret.trim().length < 32 ||
    configuredSecret === 'replace-this-with-a-long-random-secret' ||
    configuredSecret === 'local-development-secret-change-before-deploy'
  )
) {
  throw new Error(
    'Production requires a strong SESSION_SECRET.'
  );
}

const sessionSecret =
  configuredSecret ||
  crypto.randomBytes(32).toString('hex');

// ==========================================
// REVERSE PROXY CONFIGURATION
// ==========================================

if (
  isProduction &&
  process.env.TRUST_PROXY === '1'
) {
  app.set('trust proxy', 1);
}

app.disable('x-powered-by');

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({
  limit: '1mb'
}));

app.use(express.urlencoded({
  extended: true,
  limit: '1mb'
}));

// ==========================================
// SESSION CONFIGURATION
// ==========================================

app.use(session({
  name: 'tintala.sid',
  secret: sessionSecret,

  resave: false,
  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: 8 * 60 * 60 * 1000
  }
}));

// ==========================================
// APPLICATION ROUTES
// ==========================================

app.use(requestLogger);

app.use(express.static(
  path.resolve(__dirname, '../public')
));

app.use('/api', api);

app.get('/architecture', (req, res) => {
  res.sendFile(
    path.resolve(__dirname, '../docs/architecture.html')
  );
});

app.get('/compare', (req, res) => {
  res.sendFile(
    path.resolve(__dirname, '../public/compare.html')
  );
});

// ==========================================
// ERROR HANDLING
// ==========================================

app.use('/api', notFound);
app.use(errorHandler);

export default app;
