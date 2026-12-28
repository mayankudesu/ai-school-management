// Fills an empty database with a believable school. Running it again starts over: npm run seed
import mongoose from "mongoose";
import { config } from "../config.js";
import {
  addDays,
  lastSchoolDays,
  schoolDay,
  TERM,
  TERM_DAYS,
} from "../dates.js";
import {
  Assignment,
  Class,
  Event,
  Lesson,
  Notice,
  Register,
  Report,
  Submission,
  User,
} from "../models/index.js";

if (config.production)
  throw new Error("The seed deletes everything. It never runs in production.");
const PASSWORD = "fernhill-demo";

let state = 7;
const random = () => {
  state = (state * 16807) % 2147483647;
  return state / 2147483647;
}; // same school every time
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(n)));

const TEACHERS = [
  ["Rajesh Sharma", "Maths", "Room 14"],
  ["Priya Nair", "Science", "Lab 2"],
  ["Arjun Mehta", "English", "Room 11"],
  ["Ananya Iyer", "History", "Room 6"],
  ["Vikram Joshi", "Geography", "Room 8"],
  ["Meera Kulkarni", "Art", "Studio"],
  ["Rohan Verma", "PE", "Gym"],
];
const CLASS_8B = [
  "Aaradhya Sharma",
  "Aarav Patel",
  "Ananya Gupta",
  "Vihaan Singh",
  "Diya Verma",
  "Reyansh Kumar",
  "Saanvi Reddy",
  "Aditya Nair",
  "Isha Joshi",
  "Kabir Malhotra",
  "Kavya Iyer",
  "Arjun Rao",
  "Myra Kapoor",
  "Rohan Kulkarni",
  "Riya Desai",
  "Vivaan Chatterjee",
  "Tara Banerjee",
  "Karan Bansal",
  "Naina Bhat",
  "Dev Menon",
  "Aanya Sinha",
  "Siddharth Mishra",
  "Priya Choudhary",
  "Nikhil Jain",
];
const FIRST = [
  "Aarav",
  "Aditi",
  "Akash",
  "Anjali",
  "Ankita",
  "Ansh",
  "Bhavna",
  "Chaitanya",
  "Charu",
  "Darsh",
  "Divya",
  "Esha",
  "Gaurav",
  "Ishita",
  "Harsh",
  "Jhanvi",
  "Kartik",
  "Kriti",
  "Laksh",
  "Megha",
  "Manav",
  "Neha",
  "Nisha",
  "Om",
  "Pallavi",
  "Pooja",
  "Pranav",
  "Raghav",
  "Roshni",
  "Samar",
  "Sanya",
  "Shaurya",
  "Shruti",
  "Tanvi",
  "Tejas",
  "Trisha",
  "Varun",
  "Vidya",
  "Yash",
  "Zoya",
];
const LAST = [
  "Agarwal",
  "Bansal",
  "Bhat",
  "Bose",
  "Chauhan",
  "Chopra",
  "Das",
  "Desai",
  "Dubey",
  "Ghosh",
  "Goyal",
  "Gupta",
  "Hegde",
  "Iyer",
  "Jain",
  "Joshi",
  "Kapoor",
  "Khanna",
  "Kulkarni",
  "Malhotra",
  "Mehta",
  "Menon",
  "Mishra",
  "Nair",
  "Pandey",
  "Patel",
  "Rao",
  "Reddy",
  "Saxena",
  "Sen",
  "Sharma",
  "Shetty",
  "Singh",
  "Sinha",
  "Trivedi",
];
const WORK = {
  Maths: [
    "Fractions review",
    "Linear equations",
    "Ratio problems",
    "Graphs quiz",
    "",
  ],
  Science: [
    "Cells diagram",
    "Forces lab",
    "Energy quiz",
    "Mixtures write-up",
    "",
  ],
  English: [
    "Short story draft",
    "Poetry response",
    "Speech outline",
    "Novel chapter test",
    "",
  ],
  History: [
    "Source analysis",
    "Map of the colonies",
    "Industrial age essay",
    "Timeline test",
    "",
  ],
  Geography: [
    "River study",
    "Climate graph",
    "City case study",
    "Map skills test",
    "",
  ],
};
// Students with a story, so the dashboard has something real to find
const STORY = {
  "Aaradhya Sharma": { base: 84, drift: { Maths: 17, History: -13 } },
  "Kabir Malhotra": { base: 76, drift: { Science: -19 } },
  "Siddharth Mishra": { base: 64, drift: { English: -8 }, awayLately: 4 },
  "Karan Bansal": { base: 63, skips: 4 },
};

await mongoose.connect(config.mongoUri);
await mongoose.connection.dropDatabase();
await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

const email = (name) =>
  `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@fernhill.test`;
const [admin] = await User.create([
  {
    name: "Sunita Deshmukh",
    email: "admin@fernhill.test",
    password: PASSWORD,
    role: "admin",
    portrait: 34,
  },
]);
const hash = (await User.findById(admin._id).select("+password")).password; // hash once, reuse for the demo accounts
const teachers = await User.insertMany(
  TEACHERS.map(([name, subject], i) => ({
    name,
    email: email(name),
    password: hash,
    role: "teacher",
    subject,
    portrait: [1, 14, 19, 10, 27, 12, 17][i],
  })),
);
const classes = await Class.insertMany(
  ["6A", "6B", "7A", "7B", "8A", "8B"].map((name, i) => ({
    name,
    room: TEACHERS[(i + 2) % 7][2],
    homeroom: teachers[name === "8B" ? 0 : i + 1]._id,
  })),
);

// portrait numbers 0, 2, 4 (mod 6) have longer hair, 1, 3, 5 shorter
const LONG = new Set([
  "Aditi",
  "Anjali",
  "Ankita",
  "Bhavna",
  "Charu",
  "Divya",
  "Esha",
  "Ishita",
  "Jhanvi",
  "Kriti",
  "Megha",
  "Neha",
  "Nisha",
  "Pallavi",
  "Pooja",
  "Roshni",
  "Sanya",
  "Shruti",
  "Tanvi",
  "Trisha",
  "Vidya",
  "Zoya",
]);
const portraitFor = (name, i) =>
  24 + i * 6 + (LONG.has(name.split(" ")[0]) ? [0, 2, 4] : [1, 3, 5])[i % 3];

let n = 0;
const students = await User.insertMany(
  classes.flatMap((c) =>
    Array.from({ length: 24 }, (_, seat) => {
      const name =
        c.name === "8B"
          ? CLASS_8B[seat]
          : `${FIRST[(n * 7) % 40]} ${LAST[(n++ * 11) % 35]}`;
      return {
        name,
        email: email(name),
        password: hash,
        role: "student",
        class: c._id,
        seat,
        portrait: c.name === "8B" ? seat : portraitFor(name, n),
        guardian: {
          name: `${FIRST[(seat * 3 + 5) % 40]} ${name.split(" ")[1]}`,
          phone: `+1 512 555 01${String((n + seat) % 100).padStart(2, "0")}`,
        },
      };
    }),
  ),
);

// 7 teachers rotate over 6 classes: nobody is ever in two rooms at once
await Lesson.insertMany(
  classes.flatMap((c, ci) =>
    Array.from({ length: 30 }, (_, k) => {
      const t = (k + ci) % 7;
      return {
        class: c._id,
        teacher: teachers[t]._id,
        subject: TEACHERS[t][1],
        room: TEACHERS[t][2],
        day: Math.floor(k / 6) + 1,
        period: (k % 6) + 1,
      };
    }),
  ),
);

const today = schoolDay();
const days = lastSchoolDays(TERM_DAYS, today);
await Register.insertMany(
  classes.flatMap((c) =>
    days
      .filter((day) => !(day === today && ["7B", "8B"].includes(c.name))) // two registers are still missing today
      .map((day) => ({
        class: c._id,
        day,
        takenBy: teachers[0]._id,
        marks: students
          .filter((s) => s.class.equals(c._id))
          .map((s) => {
            const fromEnd = days.length - 1 - days.indexOf(day);
            const { awayLately = 0 } = STORY[s.name] ?? {};
            if (fromEnd >= 1 && fromEnd <= awayLately)
              return { student: s._id, status: "absent" };
            const r = random();
            const winter =
              days.indexOf(day) > 30 && days.indexOf(day) < 38 ? 0.05 : 0;
            return {
              student: s._id,
              status:
                r < 0.028 + winter
                  ? "absent"
                  : r < 0.052 + winter
                    ? "late"
                    : "present",
            };
          }),
      })),
  ),
);

const NOW_OPEN = {
  // what each grade is working on this week
  Maths: [
    "Adding fractions, set A",
    "Solving for x",
    "Quadratic patterns, set B",
  ],
  Science: [
    "Plant cell model",
    "Circuits write-up",
    "Lab report: reaction rates",
  ],
  English: ["A letter to my future self", "Book review", "Persuasive essay"],
  History: [
    "Ancient Egypt poster",
    "The printing press",
    "Essay plan: the railroad age",
  ],
  Geography: ["Map of our street", "Rainforest layers", "Coast field notes"],
};
const nextSchoolDay = (n) => {
  let day = today;
  while (n > 0) {
    day = addDays(day, 1);
    if (![0, 6].includes(new Date(`${day}T12:00`).getDay())) n -= 1;
  }
  return day;
};

const assignments = await Assignment.insertMany(
  classes.flatMap((c) =>
    Object.entries(WORK).flatMap(([subject, titles], si) =>
      titles.map((title, i) => ({
        class: c._id,
        subject,
        title: i < 4 ? title : NOW_OPEN[subject][Number(c.name[0]) - 6],
        teacher: teachers.find((t) => t.subject === subject)._id,
        outOf: [20, 50, 40, 100, 100][i],
        due:
          i < 4
            ? days[8 + i * 14 + si]
            : nextSchoolDay(1 + ((si * 2 + classes.indexOf(c)) % 5)),
        details:
          i < 4
            ? undefined
            : "Show how you got there, not only the final answer. One or two pages is plenty.",
      })),
    ),
  ),
);
const ability = new Map(
  students.map((s) => [
    String(s._id),
    STORY[s.name]?.base ?? 60 + random() * 34,
  ]),
);
// some subjects and classes do a little better than others
const LEVEL = {
  Maths: -6,
  Science: 3,
  English: 7,
  History: -3,
  Geography: 0,
  "6A": 4,
  "6B": -6,
  "7A": 1,
  "7B": -4,
  "8A": 6,
  "8B": 0,
};
const submissions = [];
for (const s of students) {
  const story = STORY[s.name] ?? {};
  const own = assignments.filter((a) => a.class.equals(s.class));
  const lean = Object.fromEntries(
    Object.keys(WORK).map((k) => [k, random() * 14 - 7]),
  );
  own.forEach((a, i) => {
    const step = i % 5;
    const past = step < 4;
    if (past && story.skips && step === 3) return;
    if (past && !STORY[s.name] && random() < 0.02) return;
    if (!past && random() < 0.55) return;
    const drift = story.drift?.[a.subject] ?? random() * 4;
    const percent = clamp(
      ability.get(String(s._id)) +
        (story.base
          ? 0
          : lean[a.subject] +
            LEVEL[a.subject] +
            LEVEL[classes.find((c) => c._id.equals(s.class)).name]) +
        (drift * step) / 3 +
        (story.base ? random() * 3 - 1.5 : random() * 8 - 4),
      32,
      100,
    );
    submissions.push({
      assignment: a._id,
      student: s._id,
      handedInAt: new Date(`${past ? a.due : today}T08:30:00`),
      answer: past
        ? undefined
        : "My answer is attached below. I checked it twice and showed each step.",
      ...(past && { score: Math.round((percent / 100) * a.outOf) }),
    });
  });
}
await Submission.insertMany(submissions);

// a few finished report cards in 8B, so the class list isn't empty
const COMMENTS = {
  "Aarav Patel": [
    [
      "English",
      "Aarav has done steady work in English all term and finishes with an average of 74.",
    ],
    [
      "Maths",
      "Maths is the one to work on, and going over each marked piece together is a good place to start.",
    ],
  ],
  "Ananya Gupta": [
    [
      "English",
      "Ananya has worked hard in English, and the marks have gone up since the start of term.",
    ],
    [
      "Attendance",
      "Ananya has only missed 2 days, although an earlier start would help on some mornings.",
    ],
  ],
  "Vihaan Singh": [
    ["History", "Vihaan is making real progress in History this term."],
    [
      "Maths",
      "Maths still needs some extra practice, and ten minutes a day would make a difference.",
    ],
  ],
  "Diya Verma": [
    ["Science", "Diya has had an excellent term in Science."],
    ["Attendance", "Diya has been in class every single day."],
  ],
  "Reyansh Kumar": [
    [
      "English",
      "Reyansh writes with confidence, and English has been the strongest subject this term.",
    ],
    [
      "Maths",
      "The next step is to ask for help in Maths as soon as something is unclear.",
    ],
  ],
  "Saanvi Reddy": [
    [
      "English",
      "Saanvi's writing keeps getting better, and the last piece was the best one yet.",
    ],
    ["Maths", "Maths needs some more practice, one topic at a time."],
  ],
  "Aditya Nair": [
    ["History", "Aditya has had an outstanding term in History."],
    ["Science", "There is good progress in Science too."],
  ],
};
await Report.insertMany(
  Object.entries(COMMENTS).map(([name, comment]) => ({
    student: students.find((s) => s.name === name)._id,
    term: TERM,
    comment: comment.map(([from, text]) => ({ from, text })),
    status: "approved",
    approvedBy: teachers[0]._id,
    approvedAt: new Date(),
  })),
);

await Notice.create([
  {
    title: "Winter concert on Thursday evening",
    body: "Doors open at 6:00 in the main hall. Choir and orchestra students should arrive by 5:15.",
    audience: "everyone",
    author: admin._id,
  },
  {
    title: "Report cards are due on Friday",
    body: "Please approve every comment for your homeroom class by the end of the day.",
    audience: "teachers",
    author: admin._id,
  },
  {
    title: "Bring a calculator tomorrow",
    body: "We start with the graphs you drew this week. The school can lend you one if you need it.",
    audience: "class",
    class: classes[5]._id,
    author: teachers[0]._id,
  },
]);

await Event.create([
  { title: "Science fair set-up", day: today, time: "3:15 PM", kind: "event" },
  {
    title: "Winter concert",
    day: nextSchoolDay(2),
    time: "6:00 PM",
    kind: "event",
  },
  {
    title: "Maths exam, grade 8",
    day: nextSchoolDay(3),
    time: "9:25 AM",
    kind: "exam",
  },
  {
    title: "Staff training, no school",
    day: nextSchoolDay(6),
    kind: "holiday",
  },
  {
    title: "Parent evening",
    day: nextSchoolDay(8),
    time: "5:30 PM",
    kind: "event",
  },
  {
    title: "History exam, grade 7",
    day: nextSchoolDay(10),
    time: "11:30 AM",
    kind: "exam",
  },
  {
    title: "Book week assembly",
    day: addDays(today, -7),
    time: "8:30 AM",
    kind: "event",
  },
  {
    title: "Science exam, grade 6",
    day: addDays(today, -12),
    time: "1:10 PM",
    kind: "exam",
  },
]);

console.log(
  `${students.length} students, ${classes.length} classes, ${assignments.length} assignments, ${submissions.length} submissions`,
);
console.log(
  `Sign in with admin@fernhill.test, rajesh.sharma@fernhill.test or aaradhya.sharma@fernhill.test (password: ${PASSWORD})`,
);
await mongoose.disconnect();
