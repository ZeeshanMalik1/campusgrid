# CampusGrid — AI-Powered Timetable & Spatial Management

Full-stack implementation of the architecture blueprint.

| Layer | Folder | Tech |
| --- | --- | --- |
| Frontend | `frontend/` | React 18, Vite, Tailwind CSS |
| API orchestrator | `backend/` | Node.js, Express, JWT/RBAC, Socket.io, multer + SheetJS |
| Database | `backend/schema.sql` | PostgreSQL 16 + PostGIS (UNIQUE constraints block double-booking) |
| AI engine | `ai-engine/` | Python FastAPI, Google OR-Tools CP-SAT |

## Quick start A: frontend only (demo mode, no backend)

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```
Pick any role on the sign-in page. Data lives in your browser (localStorage).

## Quick start B: everything with Docker

```bash
docker compose up --build
docker compose exec backend npm run seed     # loads demo data and logins
```
Open http://localhost:8080 and sign in:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | admin@campus.edu | admin123 |
| Teacher | a.rahman@campus.edu | teacher123 |
| Student | student@campus.edu | student123 |

Change these passwords and `JWT_SECRET` before any real deployment.

## Adding a new timetable (login page and Timetable page)

Choose a `.csv`, `.xlsx` or `.xls` file. Columns:

`course_code, course_title, teacher_email, room_number, day, start_time, end_time` (optional: `enrollment`, `required_room_type`)

- A class longer than one hour becomes one slot per hour.
- Every row is checked for teacher and room clashes, room capacity and room type. Problem rows are listed with their row number and skipped; valid rows are applied.
- Choose **Replace** or **Add to** the current timetable.
- With the backend, the upload requires an administrator; a file chosen on the login page uploads right after you sign in as admin.
- `sample-timetable.csv` shows the format.

## API summary

`POST /api/auth/login` · `GET /api/bootstrap` · `PATCH /api/timetable-slots/:id` · `POST /api/timetable/import` · `POST /api/timetable/generate` · `POST /api/absences` · `POST /api/checkins` · `GET /api/health`

Socket.io events emitted: `timetable:updated`, `teacher:absent`, `checkin`, `room:unattended`.

## Known gaps

- The React app does not yet subscribe to the Socket.io events; live tracking in the UI uses the simulated campus clock. Subscribing in `AppContext.jsx` is the next step.
- Notifications are generated in the browser, not stored in the database.
- The AI engine uses OR-Tools only (no genetic algorithm).
- Not yet load-tested or run against a real database in the environment this was written in.
