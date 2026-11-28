# CampusGrid — Comprehensive System Analysis & Implementation Plan

## 1. Executive Summary

CampusGrid is a University Timetable Management and Spatial Optimization System tailored for the Department of Software Engineering. The project currently possesses an extensive, highly refined React 18 + Vite + Tailwind CSS frontend interface. However, **the backend is completely missing**, and the application operates purely in "demo mode" backed by browser `localStorage` and a static auto-generated seed file (`seed.js`).

This document details:
1. What is currently built and functioning in the frontend.
2. What is missing or requires completion according to the specifications.
3. Identified bugs, limitations, and architectural gaps.
4. Role-based capabilities breakdown (Admin, Teacher, Student).
5. Comprehensive Implementation Plan for Phase 2 (Backend), Phase 3 (Frontend Integration & Missing Pages), and Phase 4 (End-to-End Execution).

---

## 2. Codebase Architecture & Folder Structure

```
workspace/
├── campusgrid/
│   ├── frontend/
│   │   ├── src/
│   │   │   ├── components/         # Reusable UI library (Card, Button, Drawer, Modal, TimetableGrid, etc.)
│   │   │   ├── context/            # AppContext.jsx (global state, mock mutations, local auth)
│   │   │   ├── data/               # seed.js (246 sessions, 51 courses, 47 teachers, 12 rooms, 23 sections)
│   │   │   ├── lib/                # domain.js, store.js, importer.js, parsers.js, solver.js, theme.js
│   │   │   ├── pages/              # 14 views (Dashboard, Timetable, Conflicts, Rooms, Teachers, Groups, etc.)
│   │   │   ├── App.jsx             # Route definitions & mock role gating
│   │   │   ├── main.jsx            # Entry point with BrowserRouter & AppProvider
│   │   │   └── index.css           # Token-based CSS variables, theme classes, print stylesheet
│   │   ├── index.html
│   │   ├── package.json            # Vite 5, React 18, Tailwind, SheetJS, Lucide, pdfjs-dist
│   │   └── tailwind.config.js      # Palette mapped to CSS tokens (paper, spruce, busy, free, hold, info)
│   ├── qa-files/                   # CSV and test sample timetable files
│   ├── README.md                   # Frontend architecture notes
│   └── SE-timetable-parsed.json    # Parsed source data from Department PDF
├── uploads/                        # Architecture blueprints, domain specs, requirements
└── work/                           # PDF parsing scripts
```

---

## 3. What Is Already Built

### 3.1. Design System & Theming
- Token-driven CSS custom properties (`--bg`, `--surface`, `--ink`, `--brand`, `--busy`, `--free`, `--hold`, `--info`, `--line`).
- Full Light, Dark, and System theme switching.
- Reusable UI component library (`components/ui.jsx`): `Card`, `Stat`, `Bar`, `Chip`, `Button`, `IconButton`, `Segmented`, `Select`, `Toggle`, `Modal`, `Drawer`, `Alert`, `Empty`, `Toasts`, `Avatar`, `KeyValue`.
- Responsive layout with collapsible sidebar and top-bar containing simulated/real campus clock and global search (Ctrl/Cmd+K).

### 3.2. Timetable Grid & Domain Rules (`domain.js`)
- Full weekly timetable grid supporting 30-minute intervals from 08:00 to 17:30.
- Conflict detection algorithms in memory:
  - Teacher double-booking: `a.teacherId === b.teacherId && overlap(...)`
  - Room double-booking: `a.roomId === b.roomId && overlap(...)`
  - Section clashes: `a.groupIds.some(g => b.groupIds.includes(g)) && overlap(...)`
  - Capacity violations & room-type mismatches.
- Drag-and-drop timetable slot movement with pre-drop validation.
- Timetable import wizard supporting Excel, CSV, JSON, and PDF client-side parsing.

---

## 4. What Is Missing

### 4.1. Missing Backend (Phase 2 Requirement)
1. **No backend directory exists**: No Express server, no API endpoints, no database connection.
2. **No Database & Mongoose Models**: Need MongoDB schemas for:
   - `User` (name, email, passwordHash, role: `admin` | `teacher` | `student`, rollNo/employeeId, class/section).
   - `Course` (code, title, department, enrollment, requiredType, credits).
   - `Room` (number, type, capacity, building, floor).
   - `TimetableEntry` (course, teacher, room, day, startTime, endTime, section, isPublished).
   - `StudentTimetable` (student, parsedEntries, conflicts, uploadedAt).
   - `Message` (from, to, section, body, channel, status, createdAt).
3. **Local JSON Database Fallback**: Per user requirement, provide a `data.json` database fallback in `campusgrid/frontend` (and backend) allowing zero-dependency local operation if MongoDB is unavailable.
4. **Authentication & Authorization**:
   - JWT-based authentication (`/api/auth/login`, `/api/auth/me`).
   - Role-based middleware (`authenticate`, `authorizeRoles('admin')`, etc.).
   - Admin-only registration for teachers and students.
5. **REST Endpoints**:
   - Admin: `/api/admin/users`, `/api/admin/courses`, `/api/admin/rooms`, `/api/admin/timetable`.
   - Teacher: `/api/teacher/timetable`, `/api/teacher/messages` (send to class or student, inbox).
   - Student: `/api/student/timetable` (upload, retrieve), `/api/student/conflicts`, `/api/student/messages`.
   - Public: `/api/public/timetable` and `/api/public/rooms` for open student browsing.
6. **Seed Script**: `npm run seed` to populate Admin, Teachers, Students, Courses, Rooms, and Timetable entries.

### 4.2. Frontend Gaps (Phase 3 Requirement)
1. **API Integration**: Frontend currently uses `localStorage` in `store.js` and `AppContext.jsx`. Requires Axios client with JWT interceptor.
2. **User Management UI**: Admin needs dedicated user management (view, create, edit, delete teachers and students with roll numbers and sections).
3. **Student Timetable Upload & Conflict Detection UI**: Student portal for uploading personal timetables (CSV/Excel/PDF), previewing extracted schedule, and highlighting conflicts against their enrolled or uploaded courses.
4. **Teacher Messaging Interface**: Interface for teachers to compose and broadcast direct messages to their enrolled sections or specific students, stored in DB.
5. **Public Access for Students**: Gating must allow students public access without credentials while preserving login for personalized timetable and messaging features.

---

## 5. Page & Role Breakdown

| Role | Access Level | Available Views & Features |
| :--- | :--- | :--- |
| **Public / Guest Student** | Unauthenticated | • View University Master Timetable by section/teacher/room<br>• Room & Lab Occupancy Map<br>• Course Catalogue & Staff Availability<br>• Personal timetable upload & instant conflict analysis |
| **Student (Authenticated)**| Role: `student` | • Everything in Public Access<br>• Persisted personal timetable in DB<br>• Automated personal schedule conflict detector<br>• Student Inbox for messages sent by teachers or department |
| **Teacher** | Role: `teacher` | • Scoped Timetable (own classes & substitute duties)<br>• Direct messaging to assigned classes or individual students<br>• Mark class lifecycle (Started, Taken, Leave/Not Held)<br>• Report absence / view substitute assignments |
| **Admin** | Role: `admin` | • Full CRUD for Users (Teachers & Students)<br>• Full CRUD for Courses and Rooms<br>• Master Timetable Management (Drag-and-drop, Import, Publish)<br>• Conflict Resolution & AI Planner<br>• Global system settings & audits |

---

## 6. Implementation Plan

```mermaid
flowchart TD
    A[Phase 1: Analysis & Architecture] --> B[Phase 2: Node.js + Express + MongoDB Backend]
    B --> C[Phase 2.1: Local JSON Fallback data.json]
    B --> D[Phase 2.2: REST APIs & Conflict Logic]
    D --> E[Phase 3: Frontend API Layer & Auth Integration]
    E --> F[Phase 3.1: Admin User Management & Timetable Publishing]
    E --> G[Phase 3.2: Teacher Class Messaging & Scoped View]
    E --> H[Phase 3.3: Student Upload, Conflict Highlighter & Public Access]
    F --> I[Phase 4: Concurrently Dev Scripts & End-to-End Verification]
    G --> I
    H --> I
```

### Next Steps:
Proceed directly to **Phase 2: Backend Setup** by initializing the `/backend` service with Express, Mongoose, JWT authentication, and creating `data.json` local database support.
