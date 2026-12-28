// Manage students and view individual student profiles.
// Mounted at /api/students

import { Router } from 'express';
import { z } from 'zod';
import { conflict, forbidden, notFound } from '../errors.js';
import {
  assertObjectId,
  generatePassword,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Class, Register, Report, Submission, User } from '../models/index.js';
import {
  computeStudentStats,
  serializeStudent,
  visibleClassIds,
} from '../services/schoolStats.js';

const router = Router();

const studentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  class: z.string(),
  guardian: z
    .object({
      name: z.string().trim().max(80).optional().default(''),
      phone: z.string().trim().max(30).optional().default(''),
    })
    .optional()
    .default({ name: '', phone: '' }),
});

// Find the first empty desk number (0 to 23) in a class.
async function findFreeSeat(classId, excludeStudentId = null) {
  const filter = { role: 'student', class: classId };
  if (excludeStudentId) {
    filter._id = { $ne: excludeStudentId };
  }

  const takenSeats = await User.find(filter).distinct('seat');
  const used = new Set(takenSeats);

  for (let seat = 0; seat < 24; seat += 1) {
    if (!used.has(seat)) {
      return seat;
    }
  }
  return null; // Class is full
}

// GET /api/students — admin sees all students, teacher sees their classes' students
router.get('/', requireAuth, requireRole('admin', 'teacher'), async (req, res) => {
  const allClasses = await Class.find().lean();
  const allowedClassIds = await visibleClassIds(req.user, allClasses);

  const students = await User.find({
    role: 'student',
    class: { $in: allowedClassIds },
  })
    .sort({ name: 1 })
    .populate('class', 'name')
    .lean();

  const statsMap = await computeStudentStats(students, { fullDays: false });

  const result = students.map((student) =>
    serializeStudent(student, statsMap.get(String(student._id))),
  );
  res.json(result);
});

// POST /api/students — admin creates a new student with a temporary password
router.post('/', requireAuth, requireRole('admin'), validate(studentSchema), async (req, res) => {
  assertObjectId(req.body.class, 'class ID');

  const cls = await Class.findById(req.body.class).lean();
  if (!cls) {
    throw notFound('Class not found');
  }

  const seat = await findFreeSeat(cls._id);
  if (seat == null) {
    throw conflict(`Class ${cls.name} is full (24 seats)`);
  }

  const password = generatePassword();
  const studentCount = await User.countDocuments({ role: 'student' });

  const student = await User.create({
    name: req.body.name,
    email: req.body.email,
    password, // Automatically hashed by User model
    role: 'student',
    class: cls._id,
    seat,
    portrait: (studentCount * 7 + seat) % 144,
    guardian: req.body.guardian,
  });

  res.status(201).json({
    id: String(student._id),
    name: student.name,
    email: student.email,
    portrait: student.portrait,
    seat: student.seat,
    class: { _id: String(cls._id), name: cls.name },
    guardian: student.guardian,
    password, // Shown once to the admin
  });
});

// GET /api/students/:id — full student profile (subjects + full attendance calendar)
router.get('/:id', requireAuth, async (req, res) => {
  assertObjectId(req.params.id, 'student ID');

  const student = await User.findOne({ _id: req.params.id, role: 'student' })
    .populate('class', 'name room')
    .lean();

  if (!student) {
    throw notFound('Student not found');
  }

  // Permission check: students can only view their own profile
  if (req.user.role === 'student' && String(req.user._id) !== String(student._id)) {
    throw forbidden();
  }

  // Permission check: teachers can only view students in classes they teach
  if (req.user.role === 'teacher') {
    const allClasses = await Class.find().lean();
    const allowedClassIds = await visibleClassIds(req.user, allClasses);
    const studentClassId = String(student.class._id || student.class);
    if (!allowedClassIds.includes(studentClassId)) {
      throw forbidden();
    }
  }

  const statsMap = await computeStudentStats([student], { fullDays: true });
  res.json(
    serializeStudent(student, statsMap.get(String(student._id)), {
      includeSubjects: true,
    }),
  );
});

// PUT /api/students/:id — admin edits a student (assigns new seat if class changed)
router.put('/:id', requireAuth, requireRole('admin'), validate(studentSchema), async (req, res) => {
  assertObjectId(req.params.id, 'student ID');
  assertObjectId(req.body.class, 'class ID');

  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) {
    throw notFound('Student not found');
  }

  const targetClass = await Class.findById(req.body.class).lean();
  if (!targetClass) {
    throw notFound('Class not found');
  }

  if (String(student.class) !== String(targetClass._id)) {
    const newSeat = await findFreeSeat(targetClass._id, student._id);
    if (newSeat == null) {
      throw conflict(`Class ${targetClass.name} is full (24 seats)`);
    }
    student.class = targetClass._id;
    student.seat = newSeat;
  }

  student.name = req.body.name;
  student.email = req.body.email;
  student.guardian = req.body.guardian;
  await student.save();

  res.json({
    id: String(student._id),
    name: student.name,
    email: student.email,
    seat: student.seat,
    class: { _id: String(targetClass._id), name: targetClass.name },
    guardian: student.guardian,
  });
});

// DELETE /api/students/:id — admin removes a student and all their related records
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  assertObjectId(req.params.id, 'student ID');

  const removed = await User.findOneAndDelete({
    _id: req.params.id,
    role: 'student',
  });

  if (!removed) {
    throw notFound('Student not found');
  }

  await Promise.all([
    Submission.deleteMany({ student: removed._id }),
    Report.deleteMany({ student: removed._id }),
    Register.updateMany(
      { 'marks.student': removed._id },
      { $pull: { marks: { student: removed._id } } },
    ),
  ]);

  res.json({ ok: true });
});

export default router;
