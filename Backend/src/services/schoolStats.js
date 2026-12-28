// Shared helper functions to calculate student marks, attendance, and concerns.
// Keeping this logic here avoids duplicating the same math across multiple routes.

import { schoolDay } from '../dates.js';
import { Assignment, Lesson, Register, Submission } from '../models/index.js';

// Turn a percentage (0–100) into a letter grade.
export function letterGrade(score) {
  if (score == null) return '–';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

// Calculate the rounded average of an array of numbers.
function calculateAverage(numbers) {
  if (numbers.length === 0) return null;
  let total = 0;
  for (const num of numbers) {
    total += num;
  }
  return Math.round(total / numbers.length);
}

// Find which class IDs the logged-in user is allowed to see.
// - Admin: all classes
// - Student: only their own class
// - Teacher: classes they teach OR where they are the homeroom teacher
export async function visibleClassIds(user, allClasses) {
  if (user.role === 'admin') {
    return allClasses.map((c) => String(c._id));
  }

  if (user.role === 'student') {
    const classId = user.class ? (user.class._id || user.class) : null;
    return classId ? [String(classId)] : [];
  }

  // Teacher: collect IDs from lessons they teach
  const taughtClassIds = await Lesson.distinct('class', { teacher: user._id });
  const allowed = new Set(taughtClassIds.map((id) => String(id)));

  // Also include classes where this teacher is the homeroom teacher
  for (const cls of allClasses) {
    if (!cls.homeroom) continue;
    const homeroomId = cls.homeroom._id || cls.homeroom;
    if (String(homeroomId) === String(user._id)) {
      allowed.add(String(cls._id));
    }
  }

  return Array.from(allowed);
}

// Calculate marks, attendance, missing homework, and concerns for many students at once.
// Doing 3 database queries total (instead of 3 per student) keeps the API fast.
export async function computeStudentStats(students, { fullDays = false } = {}) {
  const today = schoolDay();
  const studentIds = students.map((s) => s._id);

  // Collect unique class IDs from the given students
  const classIdSet = new Set();
  for (const student of students) {
    if (!student.class) continue;
    const classId = student.class._id || student.class;
    classIdSet.add(String(classId));
  }
  const classIds = Array.from(classIdSet);

  // Fetch all needed records from MongoDB in parallel
  const [assignments, submissions, registers] = await Promise.all([
    Assignment.find({ class: { $in: classIds } })
      .sort({ due: 1, createdAt: 1 })
      .lean(),
    Submission.find({ student: { $in: studentIds } }).lean(),
    Register.find({ class: { $in: classIds } })
      .sort({ day: 1 })
      .lean(),
  ]);

  // Group assignments by class ID: { classId: [assignment1, assignment2, ...] }
  const assignmentsByClass = {};
  for (const assignment of assignments) {
    const classId = String(assignment.class);
    if (!assignmentsByClass[classId]) {
      assignmentsByClass[classId] = [];
    }
    assignmentsByClass[classId].push(assignment);
  }

  // Group submissions by student ID, then by assignment ID
  // Shape: { studentId: { assignmentId: submission } }
  const submissionsByStudent = {};
  for (const sub of submissions) {
    const studentId = String(sub.student);
    if (!submissionsByStudent[studentId]) {
      submissionsByStudent[studentId] = {};
    }
    submissionsByStudent[studentId][String(sub.assignment)] = sub;
  }

  // Group attendance records by student ID: { studentId: [{ day, status }, ...] }
  const attendanceByStudent = {};
  for (const register of registers) {
    for (const mark of register.marks) {
      const studentId = String(mark.student);
      if (!attendanceByStudent[studentId]) {
        attendanceByStudent[studentId] = [];
      }
      attendanceByStudent[studentId].push({
        day: register.day,
        status: mark.status,
      });
    }
  }

  // Now compute the final stats for each student
  const results = new Map();

  for (const student of students) {
    const studentId = String(student._id);
    const classId = student.class ? String(student.class._id || student.class) : '';

    const classAssignments = assignmentsByClass[classId] || [];
    const mySubmissions = submissionsByStudent[studentId] || {};
    const allDays = (attendanceByStudent[studentId] || []).sort((a, b) =>
      a.day.localeCompare(b.day),
    );

    // 1. Collect scores per subject and count missing past-due assignments
    const marksBySubject = {};
    let missingCount = 0;

    for (const assignment of classAssignments) {
      const sub = mySubmissions[String(assignment._id)];
      const isPastDue = assignment.due < today;
      const notTurnedIn = !sub || (!sub.handedInAt && sub.score == null);

      if (isPastDue && notTurnedIn) {
        missingCount += 1;
      }

      if (sub && sub.score != null && assignment.outOf > 0) {
        const percent = Math.round((sub.score / assignment.outOf) * 100);
        if (!marksBySubject[assignment.subject]) {
          marksBySubject[assignment.subject] = [];
        }
        marksBySubject[assignment.subject].push(percent);
      }
    }

    // Build sorted list of subject summaries
    const subjectNames = Object.keys(marksBySubject).sort();
    const subjects = [];
    for (const subjectName of subjectNames) {
      const marks = marksBySubject[subjectName];
      const average = calculateAverage(marks);
      const change = marks.length >= 2 ? marks[marks.length - 1] - marks[0] : 0;

      subjects.push({
        subject: subjectName,
        average,
        letter: letterGrade(average),
        marks,
        change,
      });
    }

    const overallAverage = calculateAverage(subjects.map((s) => s.average));

    // 2. Count attendance statuses
    let present = 0;
    let late = 0;
    let absent = 0;

    for (const entry of allDays) {
      if (entry.status === 'present') present += 1;
      if (entry.status === 'late') late += 1;
      if (entry.status === 'absent') absent += 1;
    }

    const last10Days = allDays.slice(-10);
    const absentLast10 = last10Days.filter((d) => d.status === 'absent').length;

    // 3. Find any concerns worth flagging on the dashboard.
    // You can easily tweak these thresholds (3 days, 2 missing, -10 points) below!
    const concerns = [];

    if (absentLast10 >= 3) {
      concerns.push({
        kind: 'attendance',
        weight: absentLast10 * 6,
        text: `Absent ${absentLast10} of the last ${last10Days.length} days`,
      });
    }

    if (missingCount >= 2) {
      concerns.push({
        kind: 'missing',
        weight: missingCount * 4,
        text: `${missingCount} assignments not handed in`,
      });
    }

    // Find the subject with the biggest drop (at least -10 points)
    let biggestDrop = null;
    for (const subject of subjects) {
      if (subject.marks.length >= 2 && subject.change <= -10) {
        if (!biggestDrop || subject.change < biggestDrop.change) {
          biggestDrop = subject;
        }
      }
    }

    if (biggestDrop) {
      const dropAmount = Math.abs(biggestDrop.change);
      concerns.push({
        kind: 'marks',
        weight: dropAmount,
        subject: biggestDrop.subject,
        text: `${biggestDrop.subject} is down ${dropAmount} points this term`,
      });
    }

    // Most urgent concern comes first
    concerns.sort((a, b) => b.weight - a.weight);

    results.set(studentId, {
      average: overallAverage,
      missing: missingCount,
      subjects,
      concerns,
      attendance: {
        days: fullDays ? allDays : last10Days,
        present,
        late,
        absent,
        total: allDays.length,
      },
      last10Statuses: last10Days.map((d) => d.status),
    });
  }

  return results;
}

// Format a student + their computed stats for the API response.
export function serializeStudent(student, stats, { includeSubjects = false } = {}) {
  let classInfo = null;
  if (student.class) {
    classInfo = {
      _id: String(student.class._id || student.class),
      name: student.class.name,
    };
    if (student.class.room) {
      classInfo.room = student.class.room;
    }
  }

  const output = {
    id: String(student._id),
    name: student.name,
    email: student.email,
    portrait: student.portrait || 0,
    seat: student.seat || 0,
    class: classInfo,
    guardian: {
      name: student.guardian ? student.guardian.name || '' : '',
      phone: student.guardian ? student.guardian.phone || '' : '',
    },
    average: stats.average,
    missing: stats.missing,
    concerns: stats.concerns,
    attendance: stats.attendance,
  };

  if (includeSubjects) {
    output.subjects = stats.subjects;
  }

  return output;
}

// Build the "Worth a conversation" list sorted by urgency.
export function buildAttentionList(students, statsMap, limit = 5) {
  const list = [];

  for (const student of students) {
    const stats = statsMap.get(String(student._id));
    if (!stats || stats.concerns.length === 0) continue;

    const topConcern = stats.concerns[0];
    let dropMarks = [];

    if (topConcern.subject) {
      const subjectInfo = stats.subjects.find((s) => s.subject === topConcern.subject);
      if (subjectInfo) {
        dropMarks = subjectInfo.marks;
      }
    }

    list.push({
      id: String(student._id),
      name: student.name,
      portrait: student.portrait || 0,
      class: {
        _id: String(student.class._id || student.class),
        name: student.class.name || '',
      },
      concern: topConcern,
      days: stats.last10Statuses,
      marks: dropMarks,
    });
  }

  list.sort((a, b) => b.concern.weight - a.concern.weight);
  return list.slice(0, limit);
}
