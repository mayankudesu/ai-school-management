// Login, logout, and "who am I?" routes.
// Mounted at /api/auth

import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { unauthorized } from '../errors.js';
import {
  clearSessionCookie,
  requireAuth,
  serializeMe,
  setSessionCookie,
  signSession,
  validate,
} from '../middleware/auth.js';
import { User } from '../models/index.js';

const router = Router();

// Rules for login form data
const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

// Protect against brute-force password guessing
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait a bit.' },
});

// POST /api/auth/login — verify email + password and set login cookie
router.post('/login', loginLimiter, validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  // Password is hidden by default in User model, so we add .select('+password')
  const user = await User.findOne({ email })
    .select('+password')
    .populate('class', 'name room');

  if (!user) {
    throw unauthorized('Wrong email or password');
  }

  const passwordMatches = await user.checkPassword(password);
  if (!passwordMatches) {
    throw unauthorized('Wrong email or password');
  }

  // Create token and store it in an HTTP-only cookie
  const token = signSession(user._id);
  setSessionCookie(res, token);

  res.json(serializeMe(user));
});

// POST /api/auth/logout — clear the login cookie
router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// GET /api/auth/me — return the currently logged-in user
router.get('/me', requireAuth, (req, res) => {
  res.json(serializeMe(req.user));
});

export default router;
