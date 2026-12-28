// Dashboard summary routes for Admin and Teacher home pages.
// Mounted at /api/today

import { Router } from 'express';
import { schoolDay, TERM, weekdayNumber } from '../dates.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  Assignment,
  Class,
  Lesson,
  Register,
  Report,
  Submission,
  User,
} from '../models/index.js';
import {
  buildAttentionList,
  computeStudentStats,
  visibleClassIds,
} from '../services/schoolStats.js';

const router = Router();

// GET /api/today — Admin overview dashboard
router.get('/', requireAuth, requireRole('admin'), async (_req, res) => {
  const today = schoolDay();
  const weekday = weekdayNumber(today);

  // Step 1: Load all dashboard data from MongoDB in parallel
  const [classes, students, teacherCount, approvedReports, lessonsToday, registers, assignments, submissions] =
    await Promise.all([
      Class.find().sort({ name: 1 }).lean(),
      User.find({ role: 'student' }).sort({ name: 1 }).populate('class', 'name').lean(),
      User.countDocuments({ role: 'teacher' }),
      Report.countDocuments({ term: TERM, status: 'approved' }),
      Lesson.find({ day: weekday }).sort({ period: 1 }).populate('teacher', 'name').lean(),
      Register.find().sort({ day: 1 }).lean(),
      Assignment.find().lean(),
      Submission.find({ score: { $ne: null } }).lean(),
    ]);

  // Step 2: Find students who need attention ("Worth a conversation")
  const statsMap = await computeStudentStats(students, { fullDays: false });
  const attention = buildAttentionList(students, statsMap, 5);

  // Step 3: Count today's attendance (present / late / absent)
  const registeredClassIds = new Set();
  let present = 0;
  let late = 0;
  let absent = 0;

  for (const reg of registers) {
    if (reg.day !== today) continue;
    registeredClassIds.add(String(reg.class));
    for (const mark of reg.marks) {
      if (mark.status === 'present') present += 1;
      if (mark.status === 'late') late += 1;
      if (mark.status === 'absent') absent += 1;
    }
  }

  // Step 4: Build daily attendance trend across the whole term
  const dailyCounts = {};
  for (const reg of registers) {
    if (!dailyCounts[reg.day]) {
      dailyCounts[reg.day] = { away: 0, total: 0 };
    }
    for (const mark of reg.marks) {
      dailyCounts[reg.day].total += 1;
      if (mark.status === 'absent') {
        dailyCounts[reg.day].away += 1;
      }
    }
  }

  const attendance = Object.keys(dailyCounts)
    .sort()
    .map((day) => {
      const { away, total } = dailyCounts[day];
      const rate = total > 0 ? Math.round(((total - away) / total) * 1000) / 10 : 100;
      return { day, away, rate };
    });

  // Step 5: Calculate school-wide average score per subject
  const assignmentById = {};
  for (const a of assignments) {
    assignmentById[String(a._id)] = a;
  }

  const scoresBySubject = {};
  for (const sub of submissions) {
    const assignment = assignmentById[String(sub.assignment)];
    if (!assignment || !assignment.outOf) continue;

    const percent = (sub.score / assignment.outOf) * 100;
    if (!scoresBySubject[assignment.subject]) {
      scoresBySubject[assignment.subject] = [];
    }
    scoresBySubject[assignment.subject].push(percent);
  }

  const subjectOrder = ['Maths', 'Science', 'English', 'History', 'Geography', 'Art', 'PE'];
  const subjects = [];
  for (const subjectName of subjectOrder) {
    const scores = scoresBySubject[subjectName];
    if (!scores || scores.length === 0) continue;
    const sum = scores.reduce((total, n) => total + n, 0);
    subjects.push({
      subject: subjectName,
      average: Math.round(sum / scores.length),
    });
  }

  // Step 6: Build one timetable row per class for today's board
  const studentsByClass = {};
  for (const student of students) {
    const classId = String(student.class._id || student.class);
    if (!studentsByClass[classId]) studentsByClass[classId] = [];
    studentsByClass[classId].push(student);
  }

  const lessonsByClass = {};
  for (const lesson of lessonsToday) {
    const classId = String(lesson.class);
    if (!lessonsByClass[classId]) lessonsByClass[classId] = [];
    lessonsByClass[classId].push({
      id: String(lesson._id),
      period: lesson.period,
      subject: lesson.subject,
      room: lesson.room,
      teacher: lesson.teacher ? lesson.teacher.name : '',
    });
  }

  const classRows = classes.map((cls) => {
    const id = String(cls._id);
    const classStudents = studentsByClass[id] || [];
    const classLessons = (lessonsByClass[id] || []).sort((a, b) => a.period - b.period);

    return {
      id,
      name: cls.name,
      registered: registeredClassIds.has(id),
      students: classStudents.length,
      faces: classStudents.slice(0, 6).map((s) => s.portrait || 0),
      lessons: classLessons,
    };
  });

  res.json({
    day: today,
    term: TERM,
    students: students.length,
    teachers: teacherCount,
    approved: approvedReports,
    subjects,
    attention,
    present,
    late,
    absent,
    classes: classRows,
    attendance,
  });
});

// GET /api/today/teacher — Teacher overview dashboard
router.get('/teacher', requireAuth, requireRole('teacher', 'admin'), async (req, res) => {
  const allClasses = await Class.find().sort({ name: 1 }).lean();
  const allowedIds = await visibleClassIds(req.user, allClasses);
  const myClasses = allClasses.filter((c) => allowedIds.includes(String(c._id)));

  const students = await User.find({ role: 'student', class: { $in: allowedIds } })
    .sort({ seat: 1, name: 1 })
    .populate('class', 'name')
    .lean();

  const statsMap = await computeStudentStats(students, { fullDays: false });
  const attention = buildAttentionList(students, statsMap, 5);

  const teacherSubject = req.user.subject;

  const classSummaries = myClasses.map((cls) => {
    const classId = String(cls._id);
    const members = students.filter(
      (s) => String(s.class._id || s.class) === classId,
    );

    // Collect averages for this teacher's subject inside this class
    const averages = [];
    for (const student of members) {
      const stats = statsMap.get(String(student._id));
      if (!stats) continue;

      if (teacherSubject) {
        const subjectRow = stats.subjects.find((x) => x.subject === teacherSubject);
        if (subjectRow && subjectRow.average != null) {
          averages.push(subjectRow.average);
        }
      } else if (stats.average != null) {
        averages.push(stats.average);
      }
    }

    let classAverage = null;
    if (averages.length > 0) {
      const total = averages.reduce((sum, n) => sum + n, 0);
      classAverage = Math.round(total / averages.length);
    }

    return {
      id: classId,
      name: cls.name,
      faces: members.slice(0, 8).map((s) => s.portrait || 0),
      average: classAverage,
    };
  });

  res.json({ classes: classSummaries, attention });
});

export default router;
