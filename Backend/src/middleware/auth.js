// Authentication and validation middleware.
// Middleware functions run BEFORE your route handler to check login, roles, and input.

import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { badRequest, forbidden, unauthorized } from '../errors.js';
import { User } from '../models/index.js';

// Create a signed JWT token containing the user's ID (valid for 7 days).
export function signSession(userId) {
  return jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: '7d' });
}

// Save the JWT inside an HTTP-only cookie so browser JavaScript cannot steal it.
export function setSessionCookie(res, token) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
  });
}

// Delete the login cookie when the user logs out.
export function clearSessionCookie(res) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    path: '/',
  });
}

// Convert a MongoDB User document into the safe object the frontend expects.
// Never include the password field!
export function serializeMe(user) {
  const me = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    portrait: user.portrait || 0,
  };

  if (user.role === 'teacher' && user.subject) {
    me.subject = user.subject;
  }

  if (user.role === 'student' && user.class) {
    me.class = {
      _id: String(user.class._id || user.class),
      name: user.class.name,
      room: user.class.room,
    };
  }

  return me;
}

// Middleware: blocks the request if the user is not logged in.
// If logged in, attaches the user object to `req.user`.
export async function requireAuth(req, _res, next) {
  const token = req.cookies ? req.cookies[config.cookieName] : null;
  if (!token) {
    throw unauthorized();
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw unauthorized();
  }

  const user = await User.findById(payload.sub)
    .populate('class', 'name room')
    .lean();

  if (!user) {
    throw unauthorized();
  }

  req.user = user;
  next();
}

// Middleware: allows only specific roles. Example: requireRole('admin', 'teacher')
export function requireRole(...allowedRoles) {
  return function checkRole(req, _res, next) {
    if (!req.user) {
      throw unauthorized();
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw forbidden();
    }
    next();
  };
}

// Middleware: validates `req.body` against a Zod schema before the route runs.
export function validate(schema) {
  return function validateBody(req, _res, next) {
    req.body = schema.parse(req.body || {});
    next();
  };
}

// Checks if a URL param like :id is a valid MongoDB ObjectId.
export function assertObjectId(id, label = 'ID') {
  if (!mongoose.isValidObjectId(id)) {
    throw badRequest(`Invalid ${label}`);
  }
  return id;
}

// Creates a simple readable password when an admin adds a new teacher or student.
export function generatePassword() {
  const words = ['maple', 'cedar', 'birch', 'fern', 'river', 'stone', 'meadow'];
  const randomWord = words[Math.floor(Math.random() * words.length)];
  const randomNumber = Math.floor(100 + Math.random() * 900);
  return `${randomWord}-${randomNumber}`;
}

// Creates a short class join code like "8B-4921" for student self-signup.
export function generateJoinCode(className) {
  const cleanPrefix = String(className || 'CLS')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `${cleanPrefix}-${randomDigits}`;
}
