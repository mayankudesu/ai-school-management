# Fernhill School Backend (Beginner Guide)

Yeh backend **Node.js + Express 5 + MongoDB (Mongoose)** se bana hai. Har file chhoti, seedhi, aur clearly commented hai taaki koi bhi beginner easily samajh aur modify kar sake.

## Request Kaise Flow Hota Hai

```text
Browser / React App (/api/...)
        ↓
src/app.js                (JSON parser, cookies, route matching)
        ↓
src/routes/*.js           (Check login/role → validate input → run logic)
        ↓
src/services/*.js         (Shared math & Gemini AI helpers)
        ↓
src/models/*.js           (MongoDB schemas)
        ↓
MongoDB Atlas
```

## Folder Structure

| File / Folder | Kya karta hai |
|---|---|
| `src/server.js` | Entry point — MongoDB se connect karke server start karta hai |
| `src/app.js` | Saari API routes (`/api/auth`, `/api/students`, etc.) ko attach karta hai |
| `src/config.js` | `.env` se `PORT`, `MONGODB_URI`, `JWT_SECRET`, aur `GEMINI_*` settings padhta hai |
| `src/dates.js` | School dates (`YYYY-MM-DD`), current `TERM`, weekdays, aur last N school days helpers |
| `src/errors.js` | Clean error responses (`{ error: "..." }`) |
| `src/middleware/auth.js` | Login check (`requireAuth`), role check (`requireRole`), Zod input validation (`validate`) |
| `src/models/` | 9 Mongoose schemas (`User`, `Class`, `Lesson`, `Register`, `Assignment`, `Submission`, `Report`, `Notice`, `Event`) |
| `src/services/schoolStats.js` | Student averages, attendance counts, aur dashboard concerns calculate karta hai |
| `src/services/aiComment.js` | Gemini AI se report card comments generate karta hai (fallback writer ke saath) |
| `src/routes/` | Har feature ki apni simple route file |
| `src/scripts/seed.js` | Demo school data (Indian names ke saath) database mein bharta hai |

## Commands

```bash
npm run dev    # Dev server (auto-restarts on file change)
npm start      # Normal start
npm run seed   # Database reset + seed demo data (WARNING: deletes old data!)
npm run db     # Local MongoDB (agar Atlas use nahi kar rahe)
```

## Kahan Kya Change Karein

- **MongoDB / Gemini Key / Models:** `Backend/.env` edit karein
- **AI comment ka prompt ya tone:** `src/services/aiComment.js`
- **Concern rules (absent days, missing homework, marks drop):** `src/services/schoolStats.js`
- **Koi naya API endpoint add karna:** `src/routes/` mein route add karein aur `src/app.js` mein connect karein
- **Demo names/data change karna:** `src/scripts/seed.js` edit karke `npm run seed` chalayein
