# Student Performance Analysis System (SPAS)

A full-stack educational analytics web application with separate **Admin Panel** and **Student Panel** interfaces backed by a relational SQLite database, role-based access control, interactive Chart.js visualizations, Excel/CSV bulk marks import, and PDF/Excel report exports.

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS, Chart.js (`chart.js` + `react-chartjs-2`), Lucide Icons
- **Backend**: Node.js + Express (`server.ts`)
- **Database**: SQLite (`better-sqlite3` stored at `data/spas.db`, schema defined in `database/schema.sql`)
- **Reports & Spreadsheets**: `jspdf`, `jspdf-autotable` (PDF generation), `xlsx` (Excel export & CSV/Excel bulk marks import)
- **Security**: `crypto.scryptSync` per-user salted password hashing, server-side Bearer session tokens, strict role-based route protection (`/api/admin/*` vs `/api/student/*`)

## Database Schema

All 9 core relational tables are created automatically on startup in `database/schema.sql`:
1. `admin`
2. `students`
3. `subjects`
4. `semesters`
5. `marks`
6. `attendance`
7. `assignments`
8. `assignment_submissions`
9. `performance_reports`

## Local Setup & Execution

```bash
npm install
npm run dev
```

The server listens on `http://localhost:3000`.

For production builds:
```bash
npm run build
NODE_ENV=production npm start
```

## Initial Testing Guide

- **Admin Panel**:
  - If `ADMIN_PASSCODE` is not set in `.env`, the Login page presents an **Initial Administrator Account Setup** form where you choose your Admin password (`min 8 chars`) to claim `admin@spas.edu` and sign in immediately.
  - Alternatively, set `ADMIN_PASSCODE` in your environment Secrets panel to enforce a fixed server-side admin passcode.
- **Student Panel**:
  - The database seeds 10 sample students (e.g., `1MS24CS001` / `aarav.sharma@spas.edu`, `1MS24CS003` / `rohan.kulkarni@spas.edu`, `1MS24CS006` / `ananya.iyer@spas.edu`).
  - Select **Student Panel** on the Login screen, click any student in the Sample Student Records list (or click **Activate Student Account**), and choose a password to activate and sign in.
