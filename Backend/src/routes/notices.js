// School notices board (for everyone, teachers only, or a specific class).
// Mounted at /api/notices

import { Router } from 'express';
import { z } from 'zod';
import { forbidden, notFound } from '../errors.js';
import {
  assertObjectId,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Class, Notice } from '../models/index.js';
import { visibleClassIds } from '../services/schoolStats.js';

const router = Router();

const noticeSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    body: z.string().trim().min(1).max(2000),
    audience: z.enum(['everyone', 'teachers', 'class']),
    class: z.string().optional().nullable(),
  })
  .refine((data) => data.audience !== 'class' || Boolean(data.class), {
    message: 'Pick a class for a class notice',
    path: ['class'],
  });

function formatNotice(notice, currentUserId) {
  let author = null;
  if (notice.author) {
    author = {
      _id: String(notice.author._id),
      name: notice.author.name,
      role: notice.author.role,
      portrait: notice.author.portrait || 0,
    };
  }

  const isMine = Boolean(notice.author && String(notice.author._id) === String(currentUserId));

  const output = {
    id: String(notice._id),
    title: notice.title,
    body: notice.body,
    audience: notice.audience,
    author,
    at: notice.createdAt,
    mine: isMine,
  };

  if (notice.class) {
    output.class = {
      _id: String(notice.class._id),
      name: notice.class.name,
    };
  }

  return output;
}

// GET /api/notices — return only notices relevant to the logged-in user
router.get('/', requireAuth, async (req, res) => {
  let filter = {};

  if (req.user.role === 'student') {
    const classId = req.user.class ? (req.user.class._id || req.user.class) : null;
    filter = {
      $or: [
        { audience: 'everyone' },
        { audience: 'class', class: classId },
      ],
    };
  } else if (req.user.role === 'teacher') {
    const allClasses = await Class.find().lean();
    const myClassIds = await visibleClassIds(req.user, allClasses);
    filter = {
      $or: [
        { audience: 'everyone' },
        { audience: 'teachers' },
        { audience: 'class', class: { $in: myClassIds } },
      ],
    };
  }
  // Admin gets empty filter {} = sees all notices

  const notices = await Notice.find(filter)
    .sort({ createdAt: -1 })
    .populate('author', 'name role portrait')
    .populate('class', 'name')
    .lean();

  res.json(notices.map((notice) => formatNotice(notice, req.user._id)));
});

// POST /api/notices — admin can post to anyone; teachers only to a class
router.post('/', requireAuth, requireRole('admin', 'teacher'), validate(noticeSchema), async (req, res) => {
  const { title, body, audience, class: classId } = req.body;

  if (req.user.role === 'teacher' && audience !== 'class') {
    throw forbidden('Teachers can only post notices to a class');
  }

  if (audience === 'class') {
    assertObjectId(classId, 'class ID');
    const classExists = await Class.exists({ _id: classId });
    if (!classExists) {
      throw notFound('Class not found');
    }
  }

  const created = await Notice.create({
    title,
    body,
    audience,
    class: audience === 'class' ? classId : null,
    author: req.user._id,
  });

  const fullNotice = await Notice.findById(created._id)
    .populate('author', 'name role portrait')
    .populate('class', 'name')
    .lean();

  res.status(201).json(formatNotice(fullNotice, req.user._id));
});

// DELETE /api/notices/:id — admin OR the person who wrote the notice
router.delete('/:id', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'notice ID');

  const notice = await Notice.findById(req.params.id);
  if (!notice) {
    throw notFound('Notice not found');
  }

  const isAuthor = notice.author && String(notice.author) === String(req.user._id);
  if (req.user.role !== 'admin' && !isAuthor) {
    throw forbidden();
  }

  await notice.deleteOne();
  res.json({ ok: true });
});

export default router;
