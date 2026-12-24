<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Stratos Workforce

The team app for **Schedule Me Now**: it uses the same logo, icons and colours (originals in `docs/brand/`).

Workforce scheduling, clock tracking, notifications, and time-off management built with React and Vite. All data lives on the admin dashboard's server.

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Start the app:
   `npm run dev`
3. Run the checks:
   `npm run lint` (type check) and `npm test`

The app talks straight to the admin dashboard's API (see below); there is no local server.

## Linked to the admin dashboard

Sign-in, shifts, clocking in/out, time off, alerts and profile come from the admin dashboard,
[schedule-me-now](https://github.com/jolman009/schedule-me-now), so admins see every clock-in on its
**Time punches** page. Workers sign in with the account their manager invited them with.

- `VITE_ADMIN_API_URL` points at the admin site (default `https://schedule-me-now.vercel.app`).
- The admin server's `CORS_ORIGIN` must include this app's address, e.g. `https://stratos-workforce.vercel.app`.
- **Continue with Google** shows when the admin server has `GOOGLE_SIGN_IN=true`. This site's address must also be in Supabase's Redirect URLs (setup steps are in the admin README, step 6).
- The clock time is always the server's, never the phone's.
- Time off requests go to the admin dashboard's **Time off** page for approval; the worker gets an alert with the decision.
- Alerts (shift changes, open shifts, time-off decisions) and the profile (phone number, notifications switch) come from the admin dashboard.
- Phone alerts: on Profile, each phone can turn on pop-up alerts (Web Push). The service worker in `public/sw.js` shows them and opens the Alerts screen when tapped; it also keeps an offline page and a copy of the app's own files, never data from the scheduling server. On iPhone this needs Add to Home Screen first (iOS 16.4+).
- Only the dark-mode preference stays on the device. The shift swap button says swaps aren't available yet (Phase 2).

## Code layout

- `src/StratosApp.tsx`: the app shell (sign-in, which screen is showing, keeping data fresh).
- `src/features/<feature>/`: one folder per feature (`auth`, `clock`, `schedule`, `time-off`, `notifications`, `profile`), each with a `use…` hook for its data and actions and its screens.
- `src/api/admin.ts`: every call to the admin dashboard, and the conversions from its data to this app's.
- `src/lib/`: shared helpers (feedback banner, navigation, polling, dark-mode preference, formatting).
- `src/components/`: shared UI pieces (layout, cards).

## Planning

The implementation roadmap lives in [docs/phased-implementation-report.md](docs/phased-implementation-report.md).
