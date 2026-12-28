// Assignments, student hand-ins, and teacher marking.
// Mounted at /api/assignments

import { Router } from 'express';
import { z } from 'zod';
import { isIsoDay, schoolDay } from '../dates.js';
import { badRequest, forbidden, notFound } from '../errors.js';
import {
  assertObjectId,
  requireAuth,
  requireRole,
  validate,
} from '../middleware/auth.js';
import { Assignment, Class, Submission, User } from '../models/index.js';

const router = Router();

const createSchema = z.object({
  class: z.string(),
  title: z.string().trim().min(2).max(120),
  details: z.string().trim().max(2000).optional().default(''),
  due: z.string().refine(isIsoDay, 'Use YYYY-MM-DD format'),
  outOf: z.coerce.number().int().min(1).max(100),
});

const marksSchema = z.object({
  marks: z
    .array(
      z.object({
        student: z.string(),
        score: z.number().min(0).max(100).nullable(),
        feedback: z.string().max(1000).optional().default(''),
      }),
    )
    .min(1),
});

const handInSchema = z.object({
  answer: z.string().trim().min(1).max(5000),
});

// GET /api/assignments
// - Student sees their class's assignments + their own submission
// - Teacher sees assignments they created + submission progress counts
router.get('/', requireAuth, async (req, res) => {
  const today = schoolDay();

  // --- Student View ---
  if (req.user.role === 'student') {
    const classId = req.user.class ? (req.user.class._id || req.user.class) : null;

    const [assignments, mySubmissions] = await Promise.all([
      Assignment.find({ class: classId })
        .sort({ due: -1, createdAt: -1 })
        .populate('class', 'name')
        .populate('teacher', 'name')
        .lean(),
      Submission.find({ student: req.user._id }).lean(),
    ]);

    const subByAssignment = {};
    for (const sub of mySubmissions) {
      subByAssignment[String(sub.assignment)] = sub;
    }

    const result = assignments.map((a) => {
      const sub = subByAssignment[String(a._id)];
      let mine = null;
      if (sub) {
        mine = {
          handedInAt: sub.handedInAt,
          answer: sub.answer || '',
          score: sub.score != null ? sub.score : null,
          feedback: sub.feedback || '',
        };
      }

      return {
        id: String(a._id),
        title: a.title,
        details: a.details || '',
        subject: a.subject,
        due: a.due,
        outOf: a.outOf,
        class: { _id: String(a.class._id), name: a.class.name },
        teacher: a.teacher ? { _id: String(a.teacher._id), name: a.teacher.name } : null,
        overdue: a.due < today,
        mine,
      };
    });

    return res.json(result);
  }

  // --- Teacher / Admin View ---
  const filter = req.user.role === 'teacher' ? { teacher: req.user._id } : {};

  const [assignments, classCounts] = await Promise.all([
    Assignment.find(filter)
      .sort({ due: -1, createdAt: -1 })
      .populate('class', 'name')
      .populate('teacher', 'name')
      .lean(),
    User.aggregate([
      { $match: { role: 'student' } },
      { $group: { _id: '$class', count: { $sum: 1 } } },
    ]),
  ]);

  const assignmentIds = assignments.map((a) => a._id);
  const submissions = await Submission.find({
    assignment: { $in: assignmentIds },
  }).lean();

  // Count how many students handed in and how many have been marked
  const countsByAssignment = {};
  for (const sub of submissions) {
    const id = String(sub.assignment);
    if (!countsByAssignment[id]) {
      countsByAssignment[id] = { handedIn: 0, marked: 0 };
    }
    if (sub.handedInAt) countsByAssignment[id].handedIn += 1;
    if (sub.score != null) countsByAssignment[id].marked += 1;
  }

  const studentsInClass = {};
  for (const row of classCounts) {
    studentsInClass[String(row._id)] = row.count;
  }

  const result = assignments.map((a) => {
    const counts = countsByAssignment[String(a._id)] || { handedIn: 0, marked: 0 };
    return {
      id: String(a._id),
      title: a.title,
      details: a.details || '',
      subject: a.subject,
      due: a.due,
      outOf: a.outOf,
      class: { _id: String(a.class._id), name: a.class.name },
      teacher: a.teacher ? { _id: String(a.teacher._id), name: a.teacher.name } : null,
      overdue: a.due < today,
      handedIn: counts.handedIn,
      marked: counts.marked,
      students: studentsInClass[String(a.class._id)] || 0,
    };
  });

  res.json(result);
});

// POST /api/assignments — create a new assignment
router.post('/', requireAuth, requireRole('teacher', 'admin'), validate(createSchema), async (req, res) => {
  assertObjectId(req.body.class, 'class ID');

  const classExists = await Class.exists({ _id: req.body.class });
  if (!classExists) {
    throw notFound('Class not found');
  }

  const created = await Assignment.create({
    class: req.body.class,
    teacher: req.user._id,
    subject: req.user.subject || 'General',
    title: req.body.title,
    details: req.body.details,
    due: req.body.due,
    outOf: req.body.outOf,
  });

  res.status(201).json({ id: String(created._id) });
});

// GET /api/assignments/:id/marks — show every student in the class and their submission
router.get('/:id/marks', requireAuth, requireRole('teacher', 'admin'), async (req, res) => {
  assertObjectId(req.params.id, 'assignment ID');

  const assignment = await Assignment.findById(req.params.id)
    .populate('class', 'name')
    .lean();
  if (!assignment) {
    throw notFound('Assignment not found');
  }

  const [students, submissions] = await Promise.all([
    User.find({ role: 'student', class: assignment.class._id }).sort({ name: 1 }).lean(),
    Submission.find({ assignment: assignment._id }).lean(),
  ]);

  const subByStudent = {};
  for (const sub of submissions) {
    subByStudent[String(sub.student)] = sub;
  }

  const studentRows = students.map((student) => {
    const sub = subByStudent[String(student._id)];
    const row = {
      id: String(student._id),
      name: student.name,
      portrait: student.portrait || 0,
      handedInAt: sub ? sub.handedInAt : null,
      score: sub && sub.score != null ? sub.score : null,
      feedback: sub ? sub.feedback || '' : '',
    };
    if (sub && sub.answer) {
      row.answer = sub.answer;
    }
    return row;
  });

  res.json({
    id: String(assignment._id),
    title: assignment.title,
    details: assignment.details || '',
    subject: assignment.subject,
    due: assignment.due,
    outOf: assignment.outOf,
    class: {
      _id: String(assignment.class._id),
      name: assignment.class.name,
    },
    teacher: String(assignment.teacher),
    overdue: assignment.due < schoolDay(),
    students: studentRows,
  });
});

// PUT /api/assignments/:id/marks — save marks entered by the teacher
router.put('/:id/marks', requireAuth, requireRole('teacher', 'admin'), validate(marksSchema), async (req, res) => {
  assertObjectId(req.params.id, 'assignment ID');

  const assignment = await Assignment.findById(req.params.id).lean();
  if (!assignment) {
    throw notFound('Assignment not found');
  }

  for (const entry of req.body.marks) {
    if (entry.score != null && entry.score > assignment.outOf) {
      throw badRequest(`Score cannot be above ${assignment.outOf}`);
    }

    const studentId = assertObjectId(entry.student, 'student ID');
    await Submission.findOneAndUpdate(
      { assignment: assignment._id, student: studentId },
      {
        $set: {
          score: entry.score,
          feedback: entry.feedback || '',
        },
      },
      { upsert: true, new: true },
    );
  }

  res.json({ ok: true });
});

// POST /api/assignments/:id/hand-in — student submits their answer
router.post('/:id/hand-in', requireAuth, requireRole('student'), validate(handInSchema), async (req, res) => {
  assertObjectId(req.params.id, 'assignment ID');

  const assignment = await Assignment.findById(req.params.id).lean();
  if (!assignment) {
    throw notFound('Assignment not found');
  }

  const myClassId = String(req.user.class._id || req.user.class);
  if (String(assignment.class) !== myClassId) {
    throw forbidden();
  }

  await Submission.findOneAndUpdate(
    { assignment: assignment._id, student: req.user._id },
    {
      $set: {
        answer: req.body.answer,
        handedInAt: new Date(),
      },
    },
    { upsert: true, new: true },
  );

  res.json({ ok: true });
});

// DELETE /api/assignments/:id — delete an assignment and all its submissions
router.delete('/:id', requireAuth, requireRole('teacher', 'admin'), async (req, res) => {
  assertObjectId(req.params.id, 'assignment ID');

  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) {
    throw notFound('Assignment not found');
  }

  if (req.user.role === 'teacher' && String(assignment.teacher) !== String(req.user._id)) {
    throw forbidden();
  }

  await Promise.all([
    Submission.deleteMany({ assignment: assignment._id }),
    assignment.deleteOne(),
  ]);

  res.json({ ok: true });
});

export default router;
