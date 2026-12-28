// Sets up the Express app: middleware, API routes, and error handling.
// Each feature has its own router file inside src/routes/.

import cookieParser from 'cookie-parser';
import express from 'express';
import { errorHandler, notFoundHandler } from './errors.js';

import assignmentsRouter from './routes/assignments.js';
import attendanceRouter from './routes/attendance.js';
import authRouter from './routes/auth.js';
import classesRouter from './routes/classes.js';
import eventsRouter from './routes/events.js';
import noticesRouter from './routes/notices.js';
import reportsRouter from './routes/reports.js';
import studentsRouter from './routes/students.js';
import teachersRouter from './routes/teachers.js';
import todayRouter from './routes/today.js';

export function createApp() {
  const app = express();

  // Basic security and request parsing middleware
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Needed behind Render / Vercel reverse proxies
  app.use(express.json({ limit: '1mb' })); // Reads JSON request bodies
  app.use(cookieParser()); // Reads login cookies

  // Simple endpoint to verify the server is running
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Connect each route file to its URL prefix
  app.use('/api/auth', authRouter);
  app.use('/api/today', todayRouter);
  app.use('/api/classes', classesRouter);
  app.use('/api/teachers', teachersRouter);
  app.use('/api/students', studentsRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/assignments', assignmentsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/notices', noticesRouter);
  app.use('/api/events', eventsRouter);

  // If no route matched or an error was thrown, handle it cleanly
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
