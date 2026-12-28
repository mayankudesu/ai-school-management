// Login, logout, and "who am I?" routes.
// Mounted at /api/auth

import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { badRequest, notFound, unauthorized } from '../errors.js';
import {
  clearSessionCookie,
  requireAuth,
  serializeMe,
  setSessionCookie,
  signSession,
  validate,
} from '../middleware/auth.js';
import { Class, User } from '../models/index.js';

const router = Router();

// Rules for login form data
const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

// Rules for student "Join a class" signup form
const joinSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  joinCode: z.string().trim().min(3).max(20).toUpperCase(),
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

// POST /api/auth/join — students create their own account using a class code
router.post('/join', loginLimiter, validate(joinSchema), async (req, res) => {
  const { name, email, password, joinCode } = req.body;

  // Step 1: Find the class that owns this join code
  const cls = await Class.findOne({ joinCode }).lean();
  if (!cls) {
    throw notFound('Class code not found. Check with your teacher.');
  }

  // Step 2: Check if this email already has an account
  const emailTaken = await User.exists({ email });
  if (emailTaken) {
    throw badRequest('An account with that email already exists. Try signing in.');
  }

  // Step 3: Pick the first free desk (0–23), or null if all 24 desks are full
  const takenSeats = await User.find({ role: 'student', class: cls._id }).distinct('seat');
  const usedSeats = new Set(takenSeats);
  let assignedSeat = null;
  for (let seat = 0; seat < 24; seat += 1) {
    if (!usedSeats.has(seat)) {
      assignedSeat = seat;
      break;
    }
  }

  // Step 4: Create the student user (password is hashed automatically by User model)
  const studentCount = await User.countDocuments({ role: 'student' });
  const user = await User.create({
    name,
    email,
    password,
    role: 'student',
    class: cls._id,
    seat: assignedSeat,
    portrait: (studentCount * 7 + (assignedSeat || 0)) % 144,
  });

  // Step 5: Sign them in right away
  const populated = await User.findById(user._id).populate('class', 'name room').lean();
  const token = signSession(user._id);
  setSessionCookie(res, token);

  res.status(201).json(serializeMe(populated));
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
