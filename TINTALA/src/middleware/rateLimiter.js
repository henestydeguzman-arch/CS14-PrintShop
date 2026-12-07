
import { rateLimit } from 'express-rate-limit';

// ==========================================
// TINTALA — AUTHENTICATION RATE LIMITING
// ==========================================

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,

  standardHeaders: 'draft-8',
  legacyHeaders: false,

  message: {
    error: 'Too many login attempts. Please try again after 15 minutes.'
  }
});

export const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,

  standardHeaders: 'draft-8',
  legacyHeaders: false,

  message: {
    error: 'Too many registration attempts. Please try again later.'
  }
});
