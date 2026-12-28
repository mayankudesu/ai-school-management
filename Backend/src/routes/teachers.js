// Manage teachers (admin only).
// Mounted at /api/teachers

import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../errors.js';
import {
  assertObjectId,
  generatePassword,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Class, Lesson, User } from '../models/index.js';

const router = Router();

const teacherSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  subject: z.string().trim().min(1).max(40),
});

// GET /api/teachers — list all teachers with their lesson counts and homeroom class
router.get('/', requireAuth, requireRole('admin'), async (_req, res) => {
  const [teachers, lessons, classes] = await Promise.all([
    User.find({ role: 'teacher' }).sort({ name: 1 }).lean(),
    Lesson.find().populate('class', 'name').lean(),
    Class.find().lean(),
  ]);

  // Count how many lessons each teacher has per week
  const lessonCountByTeacher = {};
  const classNamesByTeacher = {};

  for (const lesson of lessons) {
    const teacherId = String(lesson.teacher);
    if (!lessonCountByTeacher[teacherId]) {
      lessonCountByTeacher[teacherId] = 0;
      classNamesByTeacher[teacherId] = new Set();
    }
    lessonCountByTeacher[teacherId] += 1;
    if (lesson.class && lesson.class.name) {
      classNamesByTeacher[teacherId].add(lesson.class.name);
    }
  }

  // Find each teacher's homeroom class (if any)
  const homeroomByTeacher = {};
  for (const cls of classes) {
    if (cls.homeroom) {
      homeroomByTeacher[String(cls.homeroom)] = cls.name;
    }
  }

  const result = teachers.map((teacher) => {
    const id = String(teacher._id);
    const classSet = classNamesByTeacher[id] || new Set();
    return {
      id,
      name: teacher.name,
      email: teacher.email,
      subject: teacher.subject || '',
      portrait: teacher.portrait || 0,
      lessons: lessonCountByTeacher[id] || 0,
      classes: Array.from(classSet).sort(),
      homeroom: homeroomByTeacher[id] || null,
    };
  });

  res.json(result);
});

// POST /api/teachers — create a new teacher with a temporary password
router.post('/', requireAuth, requireRole('admin'), validate(teacherSchema), async (req, res) => {
  const password = generatePassword();
  const teacherCount = await User.countDocuments({ role: 'teacher' });

  const teacher = await User.create({
    name: req.body.name,
    email: req.body.email,
    subject: req.body.subject,
    role: 'teacher',
    password, // User model hashes this automatically before saving
    portrait: (teacherCount * 5 + 3) % 40,
  });

  // Send the plain password once so the admin can share it with the teacher
  res.status(201).json({
    id: String(teacher._id),
    name: teacher.name,
    email: teacher.email,
    subject: teacher.subject,
    portrait: teacher.portrait,
    lessons: 0,
    classes: [],
    homeroom: null,
    password,
  });
});

// PUT /api/teachers/:id — update teacher details
router.put('/:id', requireAuth, requireRole('admin'), validate(teacherSchema), async (req, res) => {
  assertObjectId(req.params.id, 'teacher ID');

  const updated = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'teacher' },
    { $set: req.body },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw notFound('Teacher not found');
  }

  res.json({
    id: String(updated._id),
    name: updated.name,
    email: updated.email,
    subject: updated.subject,
    portrait: updated.portrait || 0,
  });
});

// DELETE /api/teachers/:id — remove a teacher and clean up their timetable slots
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  assertObjectId(req.params.id, 'teacher ID');

  const removed = await User.findOneAndDelete({
    _id: req.params.id,
    role: 'teacher',
  });

  if (!removed) {
    throw notFound('Teacher not found');
  }

  await Promise.all([
    Lesson.deleteMany({ teacher: removed._id }),
    Class.updateMany({ homeroom: removed._id }, { $set: { homeroom: null } }),
  ]);

  res.json({ ok: true });
});

export default router;
