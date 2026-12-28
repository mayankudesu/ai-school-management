// Classes, weekly timetable lessons, and classroom seating swaps.
// Mounted at /api/classes

import { Router } from 'express';
import { z } from 'zod';
import { conflict, notFound } from '../errors.js';
import {
  assertObjectId,
  generateJoinCode,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Class, Lesson, User } from '../models/index.js';
import { visibleClassIds } from '../services/schoolStats.js';

const router = Router();

const createClassSchema = z.object({
  name: z.string().trim().min(1).max(20),
  room: z.string().trim().max(30).optional().default(''),
  homeroom: z.string().optional().nullable(),
});

const lessonSchema = z.object({
  class: z.string(),
  teacher: z.string(),
  subject: z.string().trim().min(1).max(40),
  room: z.string().trim().min(1).max(30),
  day: z.number().int().min(1).max(5), // 1 = Mon ... 5 = Fri
  period: z.number().int().min(1).max(6), // 1 ... 6
});

const seatSchema = z.object({
  student: z.string(),
  seat: z.number().int().min(0).max(23),
});

function formatClass(cls, studentCount, includeJoinCode = false) {
  let homeroom = null;
  if (cls.homeroom) {
    homeroom = {
      _id: String(cls.homeroom._id),
      name: cls.homeroom.name,
      portrait: cls.homeroom.portrait || 0,
    };
  }

  const output = {
    id: String(cls._id),
    name: cls.name,
    room: cls.room || '',
    homeroom,
    students: studentCount,
  };

  if (includeJoinCode && cls.joinCode) {
    output.joinCode = cls.joinCode;
  }

  return output;
}

function formatLesson(lesson) {
  return {
    id: String(lesson._id),
    class: lesson.class
      ? { _id: String(lesson.class._id), name: lesson.class.name }
      : null,
    teacher: lesson.teacher
      ? {
          _id: String(lesson.teacher._id),
          name: lesson.teacher.name,
          portrait: lesson.teacher.portrait || 0,
        }
      : null,
    subject: lesson.subject,
    room: lesson.room,
    day: lesson.day,
    period: lesson.period,
  };
}

// GET /api/classes — list classes the current user can see
router.get('/', requireAuth, async (req, res) => {
  const allClasses = await Class.find()
    .sort({ name: 1 })
    .populate('homeroom', 'name portrait')
    .lean();

  // Auto-create a join code for any existing class that doesn't have one yet
  for (const cls of allClasses) {
    if (!cls.joinCode) {
      const code = generateJoinCode(cls.name);
      await Class.updateOne({ _id: cls._id }, { $set: { joinCode: code } });
      cls.joinCode = code;
    }
  }

  const allowedIds = await visibleClassIds(req.user, allClasses);
  const myClasses = allClasses.filter((c) => allowedIds.includes(String(c._id)));

  // Count how many students are in each class
  const studentCounts = await User.aggregate([
    { $match: { role: 'student' } },
    { $group: { _id: '$class', count: { $sum: 1 } } },
  ]);

  const countByClass = {};
  for (const row of studentCounts) {
    countByClass[String(row._id)] = row.count;
  }

  const showJoinCode = req.user.role === 'admin' || req.user.role === 'teacher';
  res.json(
    myClasses.map((cls) =>
      formatClass(cls, countByClass[String(cls._id)] || 0, showJoinCode),
    ),
  );
});

// POST /api/classes — admin adds a new class
router.post('/', requireAuth, requireRole('admin'), validate(createClassSchema), async (req, res) => {
  const { name, room, homeroom } = req.body;

  if (homeroom) {
    assertObjectId(homeroom, 'teacher ID');
    const teacher = await User.findOne({ _id: homeroom, role: 'teacher' }).lean();
    if (!teacher) {
      throw notFound('Teacher not found');
    }
  }

  const created = await Class.create({
    name,
    room,
    homeroom: homeroom || null,
    joinCode: generateJoinCode(name),
  });

  const fullClass = await Class.findById(created._id)
    .populate('homeroom', 'name portrait')
    .lean();

  res.status(201).json(formatClass(fullClass, 0, true));
});

// GET /api/classes/lessons — timetable lessons filtered by role
// IMPORTANT: Declared BEFORE /:id routes so Express doesn't treat "lessons" as an :id!
router.get('/lessons', requireAuth, async (req, res) => {
  let filter = {};
  if (req.user.role === 'teacher') {
    filter = { teacher: req.user._id };
  } else if (req.user.role === 'student') {
    const classId = req.user.class ? (req.user.class._id || req.user.class) : null;
    filter = { class: classId };
  }

  const lessons = await Lesson.find(filter)
    .sort({ day: 1, period: 1 })
    .populate('class', 'name')
    .populate('teacher', 'name portrait')
    .lean();

  res.json(lessons.map(formatLesson));
});

// POST /api/classes/lessons — admin adds a lesson to the timetable
router.post('/lessons', requireAuth, requireRole('admin'), validate(lessonSchema), async (req, res) => {
  const { class: classId, teacher: teacherId, subject, room, day, period } = req.body;
  assertObjectId(classId, 'class ID');
  assertObjectId(teacherId, 'teacher ID');

  // Check for double-booking before saving
  const [classBusy, teacherBusy] = await Promise.all([
    Lesson.findOne({ class: classId, day, period }).lean(),
    Lesson.findOne({ teacher: teacherId, day, period }).populate('class', 'name').lean(),
  ]);

  if (classBusy) {
    throw conflict('This class already has a lesson then');
  }
  if (teacherBusy) {
    const otherClass = teacherBusy.class ? teacherBusy.class.name : 'another class';
    throw conflict(`That teacher is with ${otherClass} then`);
  }

  const created = await Lesson.create({
    class: classId,
    teacher: teacherId,
    subject,
    room,
    day,
    period,
  });

  const fullLesson = await Lesson.findById(created._id)
    .populate('class', 'name')
    .populate('teacher', 'name portrait')
    .lean();

  res.status(201).json(formatLesson(fullLesson));
});

// DELETE /api/classes/lessons/:lessonId — admin removes a lesson
router.delete('/lessons/:lessonId', requireAuth, requireRole('admin'), async (req, res) => {
  assertObjectId(req.params.lessonId, 'lesson ID');

  const removed = await Lesson.findByIdAndDelete(req.params.lessonId);
  if (!removed) {
    throw notFound('Lesson not found');
  }

  res.json({ ok: true });
});

// PUT /api/classes/:id/seats — move a student to a seat (swap if occupied)
router.put('/:id/seats', requireAuth, requireRole('admin', 'teacher'), validate(seatSchema), async (req, res) => {
  assertObjectId(req.params.id, 'class ID');
  assertObjectId(req.body.student, 'student ID');

  const student = await User.findOne({
    _id: req.body.student,
    role: 'student',
    class: req.params.id,
  });

  if (!student) {
    throw notFound('Student not found in this class');
  }

  const newSeat = req.body.seat;
  const oldSeat = student.seat;

  if (oldSeat === newSeat) {
    return res.json({ ok: true });
  }

  // Check if another student is already sitting in the target seat
  const otherStudent = await User.findOne({
    role: 'student',
    class: req.params.id,
    seat: newSeat,
    _id: { $ne: student._id },
  });

  student.seat = newSeat;
  await student.save();

  if (otherStudent) {
    otherStudent.seat = oldSeat;
    await otherStudent.save();
  }

  res.json({ ok: true });
});

export default router;
