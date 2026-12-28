// Daily attendance register for a class.
// Mounted at /api/attendance

import { Router } from 'express';
import { z } from 'zod';
import { isIsoDay, lastSchoolDays, schoolDay } from '../dates.js';
import { badRequest, notFound } from '../errors.js';
import {
  assertObjectId,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Class, Register, User } from '../models/index.js';

const router = Router();

const saveAttendanceSchema = z.object({
  day: z.string().refine(isIsoDay, 'Use YYYY-MM-DD format'),
  marks: z
    .array(
      z.object({
        student: z.string(),
        status: z.enum(['present', 'late', 'absent']),
      }),
    )
    .min(1),
});

// GET /api/attendance/:classId?day=YYYY-MM-DD
// Returns the seating chart + saved attendance for one day + last 5 days dots.
router.get('/:classId', requireAuth, requireRole('admin', 'teacher'), async (req, res) => {
  assertObjectId(req.params.classId, 'class ID');

  const today = schoolDay();
  const day = req.query.day ? String(req.query.day) : today;
  if (!isIsoDay(day)) {
    throw badRequest('Invalid day format');
  }

  const cls = await Class.findById(req.params.classId).lean();
  if (!cls) {
    throw notFound('Class not found');
  }

  const last5Days = lastSchoolDays(5, day);

  const [students, register, recentRegisters] = await Promise.all([
    User.find({ role: 'student', class: cls._id }).sort({ seat: 1 }).lean(),
    Register.findOne({ class: cls._id, day }).populate('takenBy', 'name').lean(),
    Register.find({ class: cls._id, day: { $in: last5Days } }).sort({ day: 1 }).lean(),
  ]);

  // Build quick lookup: studentId -> today's status
  const statusByStudent = {};
  if (register) {
    for (const mark of register.marks) {
      statusByStudent[String(mark.student)] = mark.status;
    }
  }

  // Build quick lookup: studentId -> last 5 days statuses array
  const weekByStudent = {};
  for (const reg of recentRegisters) {
    for (const mark of reg.marks) {
      const id = String(mark.student);
      if (!weekByStudent[id]) {
        weekByStudent[id] = [];
      }
      weekByStudent[id].push(mark.status);
    }
  }

  const studentRows = students.map((student) => {
    const id = String(student._id);
    return {
      id,
      name: student.name,
      portrait: student.portrait || 0,
      seat: student.seat || 0,
      status: statusByStudent[id] || null,
      week: weekByStudent[id] || [],
    };
  });

  res.json({
    class: {
      id: String(cls._id),
      name: cls.name,
      room: cls.room || '',
    },
    day,
    today: day === today,
    savedBy: register && register.takenBy ? register.takenBy.name : null,
    savedAt: register ? register.updatedAt : null,
    students: studentRows,
  });
});

// PUT /api/attendance/:classId — save or update attendance for a day
router.put('/:classId', requireAuth, requireRole('admin', 'teacher'), validate(saveAttendanceSchema), async (req, res) => {
  assertObjectId(req.params.classId, 'class ID');

  const classExists = await Class.exists({ _id: req.params.classId });
  if (!classExists) {
    throw notFound('Class not found');
  }

  const marks = req.body.marks.map((entry) => ({
    student: assertObjectId(entry.student, 'student ID'),
    status: entry.status,
  }));

  // upsert: true creates a new register if one doesn't exist for this class + day
  const saved = await Register.findOneAndUpdate(
    { class: req.params.classId, day: req.body.day },
    {
      $set: {
        takenBy: req.user._id,
        marks,
      },
    },
    { upsert: true, new: true, runValidators: true },
  ).lean();

  res.json({ ok: true, savedAt: saved.updatedAt });
});

export default router;
