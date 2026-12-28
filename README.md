# Fernhill — AI School Management System

A full-stack school management web application with role-based dashboards for **Principals/Admins**, **Teachers**, and **Students** — featuring an **AI-powered report card comment writer** powered by **Google Gemini** with real-time streaming.

Built with **React 19 + Vite + Tailwind CSS** on the frontend and a clean, beginner-friendly **Node.js + Express 5 + MongoDB (Mongoose)** backend.

---

## Preview

### Principal / Admin Dashboard
![Principal Dashboard](docs/screenshots/admin-dashboard.png)

### Interactive Classroom Attendance
![Attendance Seating Plan](docs/screenshots/attendance.png)

### AI-Powered Report Card Writer
![AI Report Card](docs/screenshots/report-card.png)

### Student Dashboard ("My week")
![Student Dashboard](docs/screenshots/student-dashboard.png)

### Sign In
![Login Page](docs/screenshots/login.png)

---

## Features

### Principal / Admin
- **Today Dashboard:** Live school attendance gauge, term-wide absence trends, subject averages, missing registers alert, daily timetable board, and "Worth a conversation" student concern flags
- **Students & Teachers:** Full CRUD management with auto-assigned desk seats (24-seat classrooms) and one-time generated passwords
- **Timetable & Classes:** Create classes and schedule lessons with automatic double-booking prevention
- **Notices & Calendar:** Publish school-wide or teacher-only notices and manage exams, events, and holidays

### Teacher
- **Teacher Dashboard:** Current/next lesson card, waiting-to-mark count, weekly schedule, subject averages per class, and students needing attention
- **Interactive Attendance:** Visual 24-desk classroom seating chart with drag/tap seat swapping and 5-day attendance dots
- **Assignments & Marking:** Create assignments, view student answers, enter marks with keyboard navigation (`Enter` jumps to next student), and see live grade distributions
- **AI Report Card Writer:** Generate tone-aware (`Warm`, `Direct`, `Short`) term comments streamed word-by-word via **Server-Sent Events (SSE)** — hovering over any sentence highlights the exact subject or attendance fact it came from, with edit & approve workflow

### Student
- **My Week Dashboard:** Current/next class, attendance ring, weekly timetable, open assignments, latest marks, and subject petal chart
- **Assignments:** Submit and edit answers before grading; view scores and teacher feedback once marked
- **Report Card:** View approved term report card with print/save-as-PDF support

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 8, Tailwind CSS 4, TanStack React Query, React Router, Lucide Icons |
| **Backend** | Node.js (22.22+), Express 5, Mongoose 9, Zod, JWT (`httpOnly` cookies), bcryptjs, express-rate-limit |
| **Database** | MongoDB (Atlas or local via `mongodb-memory-server`) |
| **AI** | Google Gemini API (`@google/genai`) with SSE streaming & built-in fallback writer |

---

## Project Structure

```text
ai-school-management/
├── Backend/
│   ├── src/
│   │   ├── config.js              # Environment config
│   │   ├── dates.js               # School day, term & weekday helpers
│   │   ├── errors.js              # Centralized error handler
│   │   ├── app.js                 # Express app & route registration
│   │   ├── server.js              # MongoDB connection & server entry
│   │   ├── middleware/auth.js     # JWT cookie auth, role checks, Zod validation
│   │   ├── models/                # 9 Mongoose schemas (User, Class, Lesson, etc.)
│   │   ├── routes/                # REST API route modules
│   │   ├── services/
│   │   │   ├── schoolStats.js     # Attendance, marks, trends & concern detection
│   │   │   └── aiComment.js       # Gemini streaming writer + fallback
│   │   └── scripts/
│   │       ├── db.js              # Local MongoDB runner (no install needed)
│   │       └── seed.js            # Demo school data generator (Indian names)
│   ├── .env.example
│   ├── README.md                  # Beginner-friendly backend architecture guide
│   └── package.json
└── Frontend/
    └── school-app/
        ├── src/
        │   ├── components/        # Layout, Report card, Calendar, Charts, UI
        │   ├── lib/api.js         # API client + SSE streamComment helper
        │   ├── lib/session.jsx    # Auth & React Query helpers
        │   └── pages/             # Role-based pages
        ├── vite.config.js         # Dev proxy (/api → http://localhost:4000)
        └── package.json
```

---

## Getting Started

### Prerequisites
- **Node.js 22.22+**
- A **MongoDB** database (either [MongoDB Atlas](https://www.mongodb.com/atlas) or the built-in local runner)
- *(Optional)* A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/) — without one, report card comments automatically use the built-in fallback writer

### 1. Clone the repository
```bash
git clone <your-repo-url>
cd ai-school-management
```

### 2. Setup Backend
```bash
cd Backend
npm install
cp .env.example .env
```

Edit `Backend/.env`:
```env
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/school
JWT_SECRET=replace-with-a-long-random-string
GEMINI_API_KEY=your-gemini-api-key-optional
GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash
```

*(Optional)* If you don't have a MongoDB URL, run the built-in local MongoDB in a separate terminal:
```bash
npm run db
```

Seed the database with demo school data (**Warning:** clears existing data in the target database):
```bash
npm run seed
```

Start the backend API:
```bash
npm run dev   # http://localhost:4000
```

### 3. Setup Frontend
Open a new terminal:
```bash
cd Frontend/school-app
npm install
npm run dev   # http://localhost:5174
```

Vite automatically proxies `/api` requests to `http://localhost:4000`, so authentication cookies work as first-party in development.

*(Optional)* Set `VITE_CLOCK=11:01` in `Frontend/school-app/.env` to preview the live "current period" highlight outside school hours.

---

## Demo Accounts

All seeded accounts share the password: **`fernhill-demo`**

| Role | Name | Email |
|---|---|---|
| **Principal / Admin** | Sunita Deshmukh | `admin@fernhill.test` |
| **Teacher (Maths)** | Rajesh Sharma | `rajesh.sharma@fernhill.test` |
| **Student (8B)** | Aaradhya Sharma | `aaradhya.sharma@fernhill.test` |

---

## API Overview

| Prefix | Description |
|---|---|
| `/api/health` | Health check |
| `/api/auth` | Login, logout, current user (`/me`) |
| `/api/today` | Admin & teacher dashboard summaries |
| `/api/classes` | Classes, timetable lessons, and seat swaps |
| `/api/teachers` | Teacher CRUD (admin) |
| `/api/students` | Student list, profiles, CRUD |
| `/api/attendance` | Daily class register get/save |
| `/api/assignments` | Assignments CRUD, marking, student hand-ins |
| `/api/reports` | Class report list, report card view/save, SSE AI comment stream (`/comment`) |
| `/api/notices` | Role-filtered school notices |
| `/api/events` | School calendar events |

---

## Customization

- **AI prompt & tones:** Edit `Backend/src/services/aiComment.js`
- **Student concern thresholds** (absences, missing work, mark drops): Edit `Backend/src/services/schoolStats.js`
- **Demo names & dataset:** Edit `Backend/src/scripts/seed.js` and re-run `npm run seed`
- **Backend walkthrough:** See [Backend/README.md](Backend/README.md)

## Security Notes
- Never commit `Backend/.env` (already included in `.gitignore`).
- Always use a strong random `JWT_SECRET` in production and set `NODE_ENV=production` so cookies use the `Secure` flag.
- `npm run seed` is blocked from running when `NODE_ENV=production`.
