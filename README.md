<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Stratos Workforce

The team app for **Schedule Me Now**: it uses the same logo, icons and colours (originals in `docs/brand/`).

Workforce scheduling, clock tracking, notifications, and time-off management built with React, Vite, and a local Express + SQLite API.

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Start the local API in one terminal:
   `npm run dev:server`
3. Start the Vite app in a second terminal:
   `npm run dev:client`

The front end hydrates from `GET /api/state`, sends targeted mutations to the local API when it is available, and falls back to browser storage when it is not.

## Linked to the admin dashboard

Sign-in, shifts, clocking in/out, time off, alerts and profile come from the admin dashboard,
[schedule-me-now](https://github.com/jolman009/schedule-me-now), so admins see every clock-in on its
**Time punches** page. Workers sign in with the account their manager invited them with.

- `VITE_ADMIN_API_URL` points at the admin site (default `https://schedule-me-now.vercel.app`).
- The admin server's `CORS_ORIGIN` must include this app's address, e.g. `https://stratos-workforce.vercel.app`.
- The clock time is always the server's, never the phone's.
- Time off requests go to the admin dashboard's **Time off** page for approval; the worker gets an alert with the decision.
- Alerts (shift changes, open shifts, time-off decisions) and the profile (phone number, notifications switch) come from the admin dashboard.
- Only the dark-mode preference stays on the device. The shift swap button says swaps aren't available yet (Phase 2).
- The local Express + SQLite server in `server/` is no longer used by the app; it's kept for its API tests until it's removed.

## Code layout

- `src/StratosApp.tsx`: the app shell (sign-in, which screen is showing, keeping data fresh).
- `src/features/<feature>/`: one folder per feature (`auth`, `clock`, `schedule`, `time-off`, `notifications`, `profile`), each with a `use…` hook for its data and actions and its screens.
- `src/api/admin.ts`: every call to the admin dashboard, and the conversions from its data to this app's.
- `src/lib/`: shared helpers (feedback banner, navigation, polling, dark-mode preference, formatting).
- `src/components/`: shared UI pieces (layout, cards).

## Planning

The implementation roadmap lives in [docs/phased-implementation-report.md](docs/phased-implementation-report.md).
