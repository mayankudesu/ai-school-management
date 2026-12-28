// Term report cards + live AI comment streaming (SSE).
// Mounted at /api/reports

import { Router } from 'express';
import { z } from 'zod';
import { TERM } from '../dates.js';
import { forbidden, notFound } from '../errors.js';
import {
  assertObjectId,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Class, Report, User } from '../models/index.js';
import { generateCommentStream } from '../services/aiComment.js';
import { computeStudentStats, visibleClassIds } from '../services/schoolStats.js';

const router = Router();

const saveReportSchema = z.object({
  comment: z.array(
    z.object({
      from: z.string().trim().min(1).max(40),
      text: z.string().trim().min(1).max(800),
    }),
  ),
  status: z.enum(['draft', 'approved']),
});

const commentRequestSchema = z.object({
  tone: z.enum(['warm', 'direct', 'short']).optional().default('warm'),
});

// GET /api/reports/class/:classId — sidebar list of students and their report status
// IMPORTANT: Declared BEFORE /:studentId so "class" isn't treated as a studentId!
router.get('/class/:classId', requireAuth, requireRole('admin', 'teacher'), async (req, res) => {
  assertObjectId(req.params.classId, 'class ID');

  const classExists = await Class.exists({ _id: req.params.classId });
  if (!classExists) {
    throw notFound('Class not found');
  }

  const students = await User.find({
    role: 'student',
    class: req.params.classId,
  })
    .sort({ name: 1 })
    .lean();

  const studentIds = students.map((s) => s._id);
  const reports = await Report.find({
    student: { $in: studentIds },
    term: TERM,
  }).lean();

  const reportByStudent = {};
  for (const report of reports) {
    reportByStudent[String(report.student)] = report;
  }

  const result = students.map((student) => {
    const report = reportByStudent[String(student._id)];
    const hasComment = report && report.comment && report.comment.length > 0;
    return {
      id: String(student._id),
      name: student.name,
      portrait: student.portrait || 0,
      status: hasComment ? report.status : 'empty',
    };
  });

  res.json(result);
});

// GET /api/reports/:studentId — full report card for one student
router.get('/:studentId', requireAuth, async (req, res) => {
  assertObjectId(req.params.studentId, 'student ID');

  const student = await User.findOne({ _id: req.params.studentId, role: 'student' })
    .populate('class', 'name')
    .lean();
  if (!student) {
    throw notFound('Student not found');
  }

  // Permission check: students can only see their own report card
  if (req.user.role === 'student' && String(req.user._id) !== String(student._id)) {
    throw forbidden();
  }

  // Permission check: teachers can only see students in their classes
  if (req.user.role === 'teacher') {
    const allClasses = await Class.find().lean();
    const allowedIds = await visibleClassIds(req.user, allClasses);
    const studentClassId = String(student.class._id || student.class);
    if (!allowedIds.includes(studentClassId)) {
      throw forbidden();
    }
  }

  const [statsMap, report] = await Promise.all([
    computeStudentStats([student], { fullDays: true }),
    Report.findOne({ student: student._id, term: TERM })
      .populate('approvedBy', 'name')
      .lean(),
  ]);

  const stats = statsMap.get(String(student._id));

  // Students should only see the teacher's comment AFTER it is approved
  const canSeeComment = req.user.role !== 'student' || (report && report.status === 'approved');
  const hasComment = Boolean(canSeeComment && report && report.comment && report.comment.length > 0);
  const isApproved = Boolean(hasComment && report.status === 'approved');

  res.json({
    student: {
      id: String(student._id),
      name: student.name,
      portrait: student.portrait || 0,
      class: {
        _id: String(student.class._id),
        name: student.class.name,
      },
    },
    term: TERM,
    subjects: stats.subjects,
    average: stats.average,
    missing: stats.missing,
    attendance: {
      present: stats.attendance.present,
      late: stats.attendance.late,
      absent: stats.attendance.absent,
      total: stats.attendance.total,
    },
    comment: hasComment ? report.comment : [],
    status: hasComment ? report.status : 'empty',
    approvedBy: isApproved && report.approvedBy ? report.approvedBy.name : null,
    approvedAt: isApproved ? report.approvedAt : null,
  });
});

// PUT /api/reports/:studentId — save manual edits or approve a report card
router.put('/:studentId', requireAuth, requireRole('admin', 'teacher'), validate(saveReportSchema), async (req, res) => {
  assertObjectId(req.params.studentId, 'student ID');

  const student = await User.findOne({ _id: req.params.studentId, role: 'student' }).lean();
  if (!student) {
    throw notFound('Student not found');
  }

  const { comment, status } = req.body;
  let finalStatus = 'empty';
  let approvedBy = null;
  let approvedAt = null;

  if (comment.length > 0 && status === 'approved') {
    finalStatus = 'approved';
    approvedBy = req.user._id;
    approvedAt = new Date();
  } else if (comment.length > 0) {
    finalStatus = 'draft';
  }

  await Report.findOneAndUpdate(
    { student: student._id, term: TERM },
    {
      $set: {
        comment,
        status: finalStatus,
        approvedBy,
        approvedAt,
      },
    },
    { upsert: true, new: true, runValidators: true },
  );

  res.json({ ok: true, status: finalStatus });
});

// POST /api/reports/:studentId/comment — stream an AI comment using Server-Sent Events (SSE)
router.post('/:studentId/comment', requireAuth, requireRole('admin', 'teacher'), validate(commentRequestSchema), async (req, res) => {
  assertObjectId(req.params.studentId, 'student ID');

  const student = await User.findOne({ _id: req.params.studentId, role: 'student' })
    .populate('class', 'name')
    .lean();
  if (!student) {
    throw notFound('Student not found');
  }

  const statsMap = await computeStudentStats([student], { fullDays: true });
  const stats = statsMap.get(String(student._id));

  // Tell the browser this response will stream pieces one by one (SSE format)
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  // If the teacher clicks "Stop", cancel the stream cleanly
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const sentences = await generateCommentStream(student, stats, req.body.tone, {
      signal: controller.signal,
      onPiece: (piece) => {
        res.write(`data: ${JSON.stringify(piece)}\n\n`);
      },
    });

    // Save the finished comment as a draft so the teacher can review and approve it
    if (!controller.signal.aborted && sentences.length > 0) {
      await Report.findOneAndUpdate(
        { student: student._id, term: TERM },
        {
          $set: {
            comment: sentences,
            status: 'draft',
            approvedBy: null,
            approvedAt: null,
          },
        },
        { upsert: true },
      );
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    if (err && err.name !== 'AbortError') {
      console.error('AI comment error:', err);
      res.write(`data: ${JSON.stringify({ error: 'Could not write comment right now' })}\n\n`);
    }
    res.end();
  }
});

export default router;
