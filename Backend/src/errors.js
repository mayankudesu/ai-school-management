// Custom error class + Express error handler.
// Whenever a route throws an error, Express sends it to `errorHandler` below.

import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Shortcut helpers so routes can write: throw notFound('Student not found');
export function badRequest(message) {
  return new AppError(400, message);
}

export function unauthorized(message = 'Please sign in') {
  return new AppError(401, message);
}

export function forbidden(message = 'You do not have permission for this') {
  return new AppError(403, message);
}

export function notFound(message = 'Not found') {
  return new AppError(404, message);
}

export function conflict(message) {
  return new AppError(409, message);
}

// Runs when no /api route matched the request URL.
export function notFoundHandler(_req, _res, next) {
  next(notFound('Endpoint not found'));
}

// Runs whenever any route throws an error.
// It converts different error types into a clean JSON response: { error: "..." }
export function errorHandler(err, _req, res, _next) {
  // 1. Our own AppError (400, 401, 403, 404, 409)
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message });
  }

  // 2. Zod validation error (bad form data from frontend)
  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const field = firstIssue ? firstIssue.path.join('.') || 'Input' : 'Input';
    const message = firstIssue ? `${field}: ${firstIssue.message}` : 'Invalid input';
    return res.status(400).json({ error: message });
  }

  // 3. MongoDB duplicate key error (e.g. email already exists)
  if (err && err.code === 11000) {
    const duplicateField = Object.keys(err.keyPattern || {})[0] || 'value';
    return res.status(409).json({ error: `That ${duplicateField} is already in use` });
  }

  // 4. MongoDB invalid ObjectId format
  if (err && err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid ID' });
  }

  // 5. Any unexpected crash — log it for debugging, send a safe message to user
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server' });
}
