// School calendar events (exams, holidays, school events).
// Mounted at /api/events

import { Router } from 'express';
import { z } from 'zod';
import { isIsoDay } from '../dates.js';
import { notFound } from '../errors.js';
import {
  assertObjectId,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Event } from '../models/index.js';

const router = Router();

const eventSchema = z.object({
  title: z.string().trim().min(2).max(80),
  day: z.string().refine(isIsoDay, 'Use YYYY-MM-DD format'),
  time: z.string().trim().max(20).optional().default(''),
  kind: z.enum(['event', 'exam', 'holiday']).optional().default('event'),
});

// Convert database event to the shape the frontend expects
function formatEvent(event) {
  return {
    id: String(event._id),
    title: event.title,
    day: event.day,
    time: event.time || '',
    kind: event.kind,
  };
}

// GET /api/events — everyone who is logged in can view events
router.get('/', requireAuth, async (_req, res) => {
  const events = await Event.find().sort({ day: 1, title: 1 }).lean();
  res.json(events.map(formatEvent));
});

// POST /api/events — only admin can add a new event
router.post('/', requireAuth, requireRole('admin'), validate(eventSchema), async (req, res) => {
  const newEvent = await Event.create(req.body);
  res.status(201).json(formatEvent(newEvent));
});

// DELETE /api/events/:id — only admin can delete an event
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  assertObjectId(req.params.id, 'event ID');

  const deleted = await Event.findByIdAndDelete(req.params.id);
  if (!deleted) {
    throw notFound('Event not found');
  }

  res.json({ ok: true });
});

export default router;
