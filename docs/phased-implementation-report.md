# Stratos Workforce Phased Implementation Report

## Purpose

This document turns the current codebase review into a phased implementation plan focused on moving Stratos Workforce from a strong interactive demo into a dependable workforce operations product.

## Current State Summary

The project already has a good foundation:

- React and Vite front end with polished workforce screens
- Local Express API with SQLite persistence
- Targeted mutation endpoints for auth state, profile, settings, clock events, time-off requests, notifications, and shift swaps
- Browser-storage fallback when the API is unavailable
- API smoke coverage for the main targeted workflows

The main gaps are product depth, multi-user realism, domain workflows, and operational hardening.

## Product Goals

1. Deliver a reliable employee self-service workforce app.
2. Support manager review and approval workflows.
3. Replace demo-only assumptions with production-ready persistence, validation, and auditability.
4. Create a code structure that can grow without concentrating logic in a single top-level component.

## Delivery Principles

- Prioritize workflows over cosmetic expansion.
- Ship end-to-end slices that include UI, API, validation, persistence, and test coverage.
- Prefer targeted mutations and explicit domain models over full-state rewrites.
- Treat offline behavior as a resilience feature, not the default data model.

## Phase 1: Stabilize the Foundation

**Status:** Complete (Dec 2026)

### Timeline

Week 1 to Week 2

### Objectives

- [x] Reduce architectural friction in the front end
- [x] Strengthen API contracts and validation
- [x] Improve developer confidence through better test coverage

### Scope

- [x] Split `StratosApp.tsx` into feature modules and route-oriented screens
- [x] Introduce a front-end API service and feature hooks for clock, time off, notifications, profile, and schedule (`src/api/admin.ts` plus `useClock`, `useShifts`, `useTimeOff`, `useAlerts`, `useProfile`)
- [x] Add server-side request validation for all targeted endpoints
- [x] Add API tests for profile, settings, auth, and shift swap flows
- [x] Standardize error handling and user feedback states

### Deliverables

- [x] `features/clock`, `features/time-off`, `features/profile`, `features/notifications` (plus `features/schedule` and `features/auth`)
- [x] Shared API error model and UI banner/toast strategy
- [x] Expanded API tests and build verification in CI

### Success Criteria

- [x] No single front-end file owns the majority of app behavior (`StratosApp.tsx` went from about 1,040 lines to about 179)
- [x] All targeted API endpoints have direct test coverage
- [x] Mutation failures produce understandable user-facing feedback

### Phase 1 Assessment Notes

- **Dec 2026: the app now runs on the admin dashboard (schedule-me-now).** Sign-in, shifts and clock in/out moved first; time off requests, alerts and the profile followed. Time off is pending until an admin approves or denies it on the dashboard's Time off page, and only approved time off blocks scheduling. Alerts are the worker's real inbox (shift changes and time-off decisions). Workers can change their phone number and the notifications switch; name and email stay with the admin. The local demo server and browser-storage fallback are no longer used for any of these.
- **Dec 15, 2026: Phase 1 finished.** `StratosApp.tsx` is now only the app shell (sign-in, which screen is showing, keeping data fresh). Each feature has its own folder under `src/features/` with a hook for its data and actions and its screens next to it. Shared pieces live in `src/lib/` (`useFeedback` for the error banner and success messages, `useScreen` for navigation, `useLiveSync` for polling, `preferences` for dark mode, `format` helpers).
- Success messages now show for saved profile changes and cancelled time-off requests, and hide themselves after a few seconds. Errors can be dismissed.
- The device no longer keeps a copy of the worker's data: only the dark-mode choice is stored. Old saved copies are deleted on the next visit (the dark-mode choice is kept).
- Removed dead ends: the dashboard's placeholder "timesheet pending approval" card (no real data, and its Review button did nothing) is now a Timesheet card that opens Recent Shifts, and the Schedule screen's button says "Stop Break" during a break instead of doing nothing.
- New tests (`tests/features.test.ts`, run by `npm test`) cover the clock timers, time-off balances and the time-off form checks.
- Shift swaps stay a Phase 2 workflow; the button says so instead of faking a draft.

- `StratosApp.tsx` still owns most screen rendering and orchestration logic, so the front-end architecture work is only partially complete.
- Alerts and profile rendering have been extracted into dedicated screen modules, which reduces some top-level UI ownership without finishing the full screen split.
- A shared front-end API module and optimistic mutation hook now exist, but the planned feature-specific hook/module split is not complete yet.
- Server-side validation is in place for the targeted mutation endpoints, and the bulk state write route has been deprecated.
- API coverage now includes profile, settings, auth, notifications, clock flow, time-off creation, and shift swap creation.
- GitHub Actions now runs lint, build, and API verification on pushes and pull requests.
- User-facing mutation failures now surface through a shared inline error banner instead of failing silently.

## Phase 2: Complete the Employee Workflows

**Status:** In progress (started Dec 15, 2026)

### Delivery plan (one pair of PRs per step: admin dashboard + this app)

1. **Shift pickup, swap and call-out** (done, Dec 15). See the notes below.
2. **Time-off request detail views for every status** (done). See the notes below.
3. **Clock history with real session details** (done, Dec 15). See the notes below.
4. **Notification filters, read states and deep links to the exact shift or request** (done, Dec 15). See the notes below.
5. **Search, filter and sort for the schedule and history** (done, Dec 15). See the notes below.

### Step 1 notes: shift pickup, swap and call-out

- **Call out:** tap a shift on the Schedule, then Call out, and give a reason. It counts at once (like an admin's call-out): admins are emailed, the shift shows as open, the 3 best replacements get an alert, and any swap request for that shift is closed. The worker can't undo it in the app.
- **Pick up:** the Shift Changes screen (from the Schedule) lists shifts in the next two weeks that still need people. Asking runs the same checks as an admin's assignment (double-booking, rest, time off, availability, hours), then waits for an admin on the dashboard's new Shift requests page. When a shift fills up, other pickup requests for it are closed automatically.
- **Swap:** tap one of your shifts, then Swap with a coworker, and choose one of their shifts. The coworker accepts or declines in their app; then an admin approves or denies. Approval re-runs the scheduling checks in both directions.
- Alerts about open shifts, pickups and swaps open the Shift Changes screen.

### Step 2 notes: time-off request details

- The Time Off screen filters requests by status (All, Pending, Approved, Denied, Cancelled), with a count on each.
- Tapping a request opens its detail screen: dates, length, weekdays, what it does to the balance, and a history (asked, approved or denied by whom and when with the manager's note, cancelled when). Pending ones say they're waiting for the manager.
- Pending or approved time off lists the worker's shifts during it, because approving doesn't take them off those shifts. The same warning shows on the request card.
- Cancelling asks to confirm first. "View Status" after sending a request, and a time-off decision alert, open that exact request.
- The admin server now records when a request was cancelled (`cancelledAt`) and sends the shifts during each request.

### Step 3 notes: clock history

- The history icon (top bar), "View History" on Home and "Clock History" on Profile open the Clock History screen: every clock-in grouped by the business's pay week, with hours and clock-in count for each week. Weeks start on the business's own week day, so the totals match payroll.
- Each row shows the shift (or "Unscheduled"), clock-in and clock-out times, break time, hours, and a badge when it's in progress or more than 5 minutes late or early.
- Tapping a clock-in opens its detail screen: worked and break totals, the scheduled shift next to the real times (late, early, left early, stayed over), and a timeline of every clock-in, break and clock-out.
- The last 30 days load first; "Show older clock-ins" goes back 30 days at a time, up to a year. The list reloads when the screen opens, after a clock-out and when the app comes back to the front.
- The admin server now sends each session's id (its clock-in punch) and a list of its breaks.


### Step 4 notes: notification filters, read states and deep links

- **This app only:** the admin server already sent each alert's shift id and could mark an alert unread, so no server or database change was needed.
- **Filters:** chips at the top of Alerts: All, Unread, Schedule, Shift changes and Time off. Each chip shows how many unread alerts it holds. The chosen chip stays on when the worker opens an alert and comes back.
- **Read states:** each alert has "Mark as read" or "Mark as unread". Tapping an alert still marks it read, and "Mark all read" is unchanged. Changes show at once and are undone if the server refuses.
- **Deep links:**
  - Schedule alerts (scheduled, changed) open the Schedule with that shift ringed and scrolled into view. Alerts about a shift the worker no longer has (removed, called out) open the Schedule as before.
  - Shift-change alerts open Shift Changes at the request with that shift: one waiting for the worker's answer first, then one still in progress, then any other. An open-shift alert points at the open shift.
  - Time-off alerts still open the exact request.
  - If the shift or request is gone, the screen says so instead of pointing at nothing.
- **Tests:** `alertCategory` and `toNotification` links in `tests/admin-mapping.test.ts`; filters, counts and `findShiftChangeFocus` in `tests/features.test.ts`.
### Timeline

Week 3 to Week 5

### Objectives

- Finish the workflows already implied by the UI
- Make the employee experience coherent from sign-in to action completion

### Scope

- Shift pickup, swap submission, and call-out flows
- Full time-off request lifecycle views: pending, approved, rejected, cancelled
- Clock history details with session records instead of only derived shift cards
- Notification filtering, read states, and deep-link navigation improvements
- Search, filter, and sort controls for schedule and history

### Deliverables

- Real shift action workflows with persistence
- Request detail views and status transitions
- Better notification center and history browsing

### Success Criteria

- Every major button in the current UI maps to a persisted workflow
- Employees can complete the most common self-service tasks without dead ends

### Step 5 notes: search, filter and sort

- **This app only:** it searches what's already loaded, so no server change.
- **Schedule:** above the shift list (the next-shift card stays as it is):
  - A search box: shift name, weekday ("wednesday"), date ("Dec 17", "December 17", "12/17") or times.
  - "When" chips: Next 2 weeks, Today, Next 7 days.
  - Shift chips (one per shift name), shown when there's more than one name.
  - Sort: Soonest first, Latest first, Longest first.
  - "Showing N of M shifts", and a "Clear search and filters" button when nothing matches.
  - An alert that points at a shift still finds it even if a filter would hide it.
- **Clock History:**
  - The same search box.
  - Chips with counts: All, Late, Left early, With breaks, Unscheduled ("Late" and "Left early" use the same 5-minute grace as the labels).
  - Sort: Newest first and Oldest first keep the pay-week groups; Most hours is one list.
  - A summary line ("N of M clock-ins · X hrs · searching since Nov 15"). Search covers only what's loaded, so older clock-ins still need "Show older clock-ins".
- **Kept while you move around:** the choices live in the feature hooks, so they're still set after opening a clock-in or swapping a shift; they clear on sign-out.
- **Shared pieces:** `src/components/FilterChips.tsx` (Alerts uses it too), `src/components/SearchSortBar.tsx` and `src/lib/search.ts`.
- **Tests:** `tests/features.test.ts` ("Search, filter and sort tests").

## Phase 3: Manager and Approval Operations

### Timeline

Week 6 to Week 8

### Objectives

- Expand beyond employee self-service into team operations
- Add manager-specific actions and accountability

### Scope

- Manager review queue for time-off and shift swaps
- Approval, rejection, comments, and escalation reasons
- Team schedule view by employee, location, and coverage gaps
- Audit trail for clock edits and request decisions
- Role-aware navigation and permission checks

### Deliverables

- Manager dashboard
- Approval APIs and status transition rules
- Role-based UI states and server authorization scaffolding

### Success Criteria

- Managers can review and act on employee requests end to end
- Decision history is stored and visible

### Decisions (Dec 15)

- **Manager tools live on the Schedule Me Now admin website**, which already has the time-off and shift-request approval pages. This phone app stays for workers; it only changes where workers see the result (for example, an alert that a punch was fixed).
- **Roles stay as they are: admin and worker.** Every admin can approve, fix punches and change settings. A separate Manager role is out of scope.
- **Out of scope for now:** a manager mode in this app, escalation chains, and multi-level approvals.

### What already exists (no work needed)

- Approve or deny time off and shift requests, with a note, on the admin site (Time off and Shift requests pages).
- An audit log entry for every admin change, shown on the Activity page (latest 200, no filters).
- Coverage on the Schedule page (open, unfilled shifts are marked).
- Admin vs worker checks on every admin API.

### Delivery plan (one step at a time; admin site first, this app where workers see it)

1. **Fix clock punches** (done, Dec 15). See the notes below.
   - Admin server: add, change or delete a punch, with a required reason. The server checks the order still makes sense (in, breaks, out; no overlaps; nothing in the future).
   - Each fix is stored on the punch (who, when, why), written to the audit log with before and after, and sends the worker an alert.
   - Admin site: a "Fix" button on each clock-in on the Time punches page, and a quick "Add missing clock-out" for anyone still clocked in well after their shift ended.
   - This app: the clock-in's detail screen says "Fixed by <admin>: <reason>", and the alert opens that clock-in.
2. **Needs-attention queue** (done, Dec 16). See the notes below.
   - One admin page listing everything waiting: pending time off, pickups and swaps waiting for an admin, missed clock-outs, and open shifts in the next 7 days.
   - A count badge in the top menu that refreshes on its own.
   - Approve or deny from the list, or jump to the item.
3. **Activity log filters and per-item history** (done, Dec 16). See the notes below.
   - Filter the Activity page by person, type of change and dates, with "Load more" instead of a fixed 200.
   - A "History" section on each time-off request, shift request and clock-in, showing every decision and change made to it.
4. **Schedule by person** (done, Dec 16). See the notes below.
   - A third view on the Schedule page (Week, Month, People): one row per worker, one column per day.
   - Each row shows the worker's shifts, approved time off and weekly hours. Overtime and double-bookings are flagged, and open shifts get a row of their own.

### Phase 3 step 1 notes: fix clock punches

- **Admin site, Time punches page:**
  - "Fix" on every clock-in opens a dialog for the clock-in, clock-out (or "still clocked in") and breaks, plus a required reason. It can also remove a clock-in made by mistake.
  - "Add a clock-in" adds one a worker missed.
  - Anyone still clocked in an hour after their shift ended (or 14 hours with no shift) is flagged "Forgot to clock out?", with an "Add clock-out" button that starts at the shift's end time.
  - Times the admin doesn't touch are kept to the second.
- **Server** (`/api/punches/sessions`, admins only, own business only):
  - It refuses a fix that doesn't make sense: clock-out before clock-in, anything in the future, longer than 24 hours, a break outside the clock-in or overlapping another, or a session left open that isn't the worker's latest.
  - It also refuses a fix that would overlap another clock-in of the same worker.
  - The session keeps its id, so links to it keep working.
- **Record keeping:** the clock-in punch stores who last fixed it, when and why; the Activity log keeps every fix with before and after.
- **This app:**
  - The worker gets an alert ("Your clock-in was fixed", "A clock-in was added for you", "A clock-in was removed") with the reason. Tapping it opens that clock-in; a removal opens Clock History.
  - The clock-in's detail screen shows "Fixed by <admin> on <date>: <reason>". These alerts sit under the Schedule filter.
- **Database:** new columns `TimePunch.editedAt`, `editedByName`, `editReason` and `Alert.punchId` (migration `20261217000000_punch_edits`). Merge the admin site first so the migration runs before this app relies on it; this app works with older servers too.

### Phase 3 step 2 notes: needs-attention queue

- **Admin site, new Needs attention page** (second item in the top menu):
  - Time off and pickup or swap requests waiting for an admin, with Approve, Deny, an optional note, and a link to the full page. Swaps still waiting for the coworker aren't listed, because there is nothing for the admin to do yet.
  - Clock-ins that look like a forgotten clock-out (from the last 14 days), with "Add clock-out" pre-filled to the shift's end.
  - Shifts in the next 7 days with open spots, how many pickup requests each has, and a link to that week of the schedule.
- **Menu badge:** counts the requests and forgotten clock-outs, refreshes every minute, and updates right after any decision or punch fix. Open shifts aren't in the badge (some businesses leave shifts open on purpose, and a badge that never clears gets ignored); they have their own count on the page.
- **Server:** `GET /api/attention`, admins only, own business only. The "forgot to clock out" rule now lives in the shared core package, so this page and the Time punches page always agree.
- **This app:** no changes.

### Phase 3 step 3 notes: activity log filters and per-item history

- **Admin site, Activity page:**
  - Filter by who made the change (admins and workers), the type of change (schedule, time off, pickups and swaps, clock-ins, people, settings), a date range in the business's time zone, and words in the description, such as a worker's name.
  - 50 changes at a time with "Load more", instead of a fixed latest 200.
  - Filters stay in the page address, so a filtered view can be bookmarked or shared with another admin.
  - Changes show in plain words ("Approved", "Clock-in fixed by an admin") and with the person's name instead of their email.
- **History buttons** on the Time off, Shift requests and Time punches pages list every change to that item, oldest first, with who and when. For example: asked for time off, then approved by an admin. A clock-in's history includes the worker's own punches and every admin fix. A punch an admin replaced while fixing a clock-in drops out of that list, but the fix entry keeps the before and after times.
- **Server:** `GET /api/admin/activity` (with `/options` and `/history`), admins only, own business only. The old `GET /api/admin/audit` still works.
- **This app:** no changes.

### Phase 3 step 4 notes: schedule by person

- **Admin site, Schedule page:** a **People** button next to Week and Month shows one row per worker and one column per day of the business week.
  - Each cell lists that worker's shifts that day (click one to open it), and approved time off is shaded and labelled.
  - The Hours column shows paid hours for the week (unpaid breaks taken off, an overnight shift split at the week's edge), and the worker's own weekly maximum when one is set.
  - Flags: Overtime (over the business's overtime hours in Settings), Over max (over the worker's own maximum), Double-booked (two shifts that overlap), Works during time off, and No shifts. Called-out shifts are crossed out and don't count.
  - Shifts with open spots get a row of their own at the top, with how many spots are open.
  - Prev, Next, This week, the exports and the coverage alerts work the same as in the Week view, and the view is kept in the page address.
- **Shared code:** the rows are built by `peopleWeek()` in the core package, using the same hours rules as the server's overtime check, with tests.
- **This app:** no changes.

### Phase 3 success checks

- An admin can fix a forgotten clock-out in under a minute, and the worker sees the corrected hours and the reason.
- Nothing waiting for an admin is more than one click from the top menu.
- For any request or clock-in, an admin can see who changed it, when and why.
- An admin can spot an overworked or unscheduled worker in the People view at a glance.

## Phase 4: Data Model and Production Hardening

### Timeline

Week 9 to Week 11

### Objectives

- Move from a local demo architecture to a safer production posture
- Improve data integrity, observability, and maintainability

### Scope

- Normalize remaining SQLite data into clearer relational entities where needed
- Add migration scripts and seed controls
- Add structured logging and request tracing
- Add authentication strategy beyond local demo session toggling
- Add rate limiting, input constraints, and environment-specific configuration
- Add backup/export strategy for local data

### Deliverables

- Migration-ready database schema management
- Structured server logs and environment docs
- Safer auth/session design

### Success Criteria

- Data changes are traceable and recoverable
- The app can be deployed without relying on demo assumptions

### Decisions (Dec 16)

- **Scope: all four gaps below.** Logs and request ids; rate limits and input limits; a settings check with docs; data export and cleanup.
- **The Supabase project is on the Free plan**, which keeps no backups you can restore. Until the plan changes, the owner's data export (step 4) is the backup, so it must hold everything needed to see or rebuild the business's records.
- **Out of scope for now:** paid error-alert services, a Manager role, and moving off Supabase or Vercel.

### What already exists (no work needed)

The scope above was written when this app ran on a local SQLite demo. Most of it was covered when both apps moved onto the admin site's stack:

- **Database:** Postgres on Supabase with Prisma. Every schema change is a migration file, applied once per deploy by GitHub Actions (`prisma migrate deploy`), never at start-up.
- **Seed controls:** the demo seed deletes everything, so it refuses to run against any non-local database unless `SEED_CONFIRM=yes` is set.
- **Sign-in:** Supabase Auth (email accounts, verified email, password resets). The server checks the token on every call and looks the person up in the database each time, so removing someone or changing their role takes effect at once. Tokens are only read from the `Authorization` header, never from the URL.
- **Business separation:** every query is filtered by the signed-in person's business.
- **Traceability:** every admin change is in the audit log with before and after, and Phase 3 added filters and per-item history.
- **Input checks:** every API body is checked with zod; requests over 1 MB are refused.

### Delivery plan (one step at a time, admin site; this app only where noted)

1. **Settings check and environment docs** (done, Dec 16). See the notes below.
   - At start-up the server checks every setting it needs (database, Supabase address and keys, allowed sites, app address). If one is missing or malformed it stops with a message naming it, instead of failing later on a real request.
   - A `docs/environment.md` in the admin repo lists every setting, what it does, where it is set (local `.env`, GitHub secrets, Vercel) and whether it is secret. No values are written down.
   - `/api/health` stays quick; `/api/health?db=1` also checks the database answers, for uptime checks.
2. **Logs and request ids** (done, Dec 16). See the notes below.
   - One JSON log line per request: time, request id, method, path (no query string, so nothing private leaks), status, how long it took, and the business and user ids (never emails or names). Vercel's runtime logs can then be searched by any of these.
   - Each response carries an `X-Request-Id` header. A server error shows "Something went wrong (ref abc123)", so a reported problem can be found in the logs; the worker app shows the same ref.
   - Errors log their stack once, with the request id; expected errors (bad input, not allowed) log one short line.
3. **Rate limits, input limits and security headers** (done, Dec 16). See the notes below.
   - Limits per person (or per address when signed out) on the calls worth protecting: business sign-up and invites, clock taps, time-off and shift requests, and exports. Going over returns 429 with "Too many tries, wait a minute", and both apps show that message. The limits are counted in each server copy's memory; Vercel can run several copies, so they stop bursts and runaway scripts rather than being exact.
   - Every text field gets a maximum length (names, notes, reasons, search), and the remaining unlimited ones are capped.
   - Standard security headers on every response (no framing by other sites, no content-type guessing, a strict referrer policy, HTTPS only).
4. **Data export and cleanup** (done, Dec 17). See the notes below.
   - Owners get "Download all data" in Settings: one file with the business's workers, shifts and assignments, time off, shift requests, clock punches, settings and the activity log, as JSON plus CSV sheets for the main lists. Each download is written to the activity log.
   - "Clear all data" first offers the download.
   - CI checks that the migration files produce exactly the Prisma schema, so a schema change without a migration fails the build instead of the deploy.
   - This app: remove the old local Express + SQLite server and `data/app-state.sqlite`, which the app no longer uses, keeping any tests that still cover the app itself.

### Phase 4 step 1 notes: settings check and environment docs

- Admin server `server/src/settings.ts` checks every setting before the server listens and stops with a list naming each problem. Values are never printed.
- Always required: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. Required in production: `APP_URL` (https, not localhost) and `CORS_ORIGIN` (plain site addresses, never `*`). A missing `DIRECT_URL` only warns, since only migrations use it.
- A secret Supabase key in the browser-key slot (or the reverse) is refused, so the secret key can't be sent to browsers by mistake.
- `docs/environment.md` in the admin repo lists every setting, whether it is secret, and where it lives (local `.env`, Vercel, GitHub secrets), plus how to rotate keys.
- `/api/health?db=1` also checks the database answers within 5 seconds (503 if not). The live site answered `{"ok":true,"db":"ok"}` after the deploy.
- Admin commit adf95e0; 9 new tests.

### Phase 4 step 2 notes: logs and request ids

- Admin server `server/src/logging.ts`: one JSON line per API call (`requestId`, method, path without the query string, status, ms, `orgId`, `userId`, Vercel's own id). Never emails, names, phone numbers, notes or tokens. Quick health checks are only logged at `debug`. `LOG_LEVEL` sets how much is written.
- Every response has an `X-Request-Id` header, which this app is allowed to read (CORS exposes it).
- Server errors log one `unhandled error` line with the stack and show "Something went wrong (ref …). Please try again." This app already shows the server's message, so workers see the same ref with no change here.
- Malformed or oversized request bodies now get 400 or 413 instead of a server error. Production alert logs no longer include recipients or message text.
- Confirmed on the live site: the JSON lines appear in Vercel's Runtime Logs. Admin commit 2ab0fcd; 7 new tests.

### Phase 4 step 3 notes: rate limits, input limits and security headers

- Admin server `server/src/rateLimit.ts`: per-person limits, counted right after the sign-in token is verified (so nobody can use up someone else's allowance). Creating a business 5/hour; invitation and reset emails 30/hour; clock taps 12/minute; time-off, shift requests and call-outs 20 per 10 minutes; exports 30 per 10 minutes; clear all data 5/hour. Over the limit: 429 with "Too many tries. Please wait N minutes and try again." and `Retry-After`. This app already shows the server's message.
- No per-address limit for signed-out calls: it can't be confirmed that Vercel passes the caller's address into the container, and the only signed-out calls (health, public config) are cheap.
- Every text field has a maximum length; validation errors now name the field ("Notes is too long (at most 1000 characters).") in both apps.
- Security headers on every response (no framing, nosniff, strict referrer, no camera/microphone/location, HSTS); `X-Powered-By` removed. Confirmed on the live site.
- The `DIRECT_URL` start-up warning no longer appears in production (migrations run from GitHub).
- Admin commit 754f6a4; 9 new tests.

### Phase 4 step 4 notes: data export and cleanup

- Admin server `server/src/routes/exportAll.ts`: `GET /api/admin/export` returns one zip: `export.json` (format `schedule-me-now-export`, version 1, a count per table and every table of the business; password hashes are never included), CSV sheets for workers, shifts, time off, clock-ins and shift requests, and a README naming the time zone. CSV cells starting with `=`, `+`, `-` or `@` get a leading `'` so spreadsheets don't run them. Audited as `data.export`, and counted in the exports rate limit.
- The download is on the admin site's **Admins** page and open to every admin, not only owners: admins can already see every record and clear all data, so limiting the backup to owners would not protect anything.
- **Start fresh** (clear all data) asks "Download a copy first?" with a download button before anything is removed.
- CI builds a throwaway database from the migrations and fails if it differs from `schema.prisma`. Checked both ways locally (no difference passes; an added column without a migration fails).
- On phones, a hidden table label no longer makes admin pages a few pixels too wide.
- This app: the old Express + SQLite server, its API test, the `/api` dev proxy, and the `express` and `dotenv` packages are removed. The two test files covering the app's own code moved to `tests/` and run with `npm test`, also in CI. `data/app-state.sqlite` was never committed (the folder is git-ignored).
- Admin commit 73a5a55 (4 new tests); this app 63058bf. Both deployed and checked live.

### Phase 4 success checks

- A missing setting stops the server with a message that names it.
- Any server error shown to someone has a ref that finds its log line in Vercel.
- Repeated sign-ups, clock taps or exports are slowed down with a clear message.
- An owner can download everything their business has, and the file is enough to see every record.
- Neither app depends on demo data or the old SQLite store.

## Phase 5: Intelligence and Advanced Operations

### Timeline

Week 12 and beyond

### Objectives

- Layer in higher-value capabilities after the core workflows are dependable
- Use AI only where it supports a clear workforce need

### Candidate Scope

- Schedule conflict detection and staffing recommendations
- Request summarization for managers
- Policy-aware guidance for leave eligibility
- Natural-language search over notifications or schedule history

### Guardrails

- Keep model calls server-side only
- Add explicit feature flags
- Log prompts, responses, and failure paths for supportability

### Success Criteria

- AI features reduce user effort without becoming a dependency for core workflows

### Decisions (Dec 17)

- **Scope: four features plus legal pages.** Fill open shifts automatically, time-off rules, AI summaries of requests, and asking questions in plain words. Terms of service and privacy pages are added too.
- **AI uses the Claude API, and each business opts in.** It is off until a business owner turns it on. The owner sees what data is sent before turning it on. A global switch in the server settings can turn AI off for everyone.
- **Only two features use AI: request summaries and plain-words questions.** Filling open shifts and time-off rules are normal code. They give the same answer every time, can be tested, and cost nothing to run.
- **Out of scope for now:**
  - real email or text alerts;
  - AI that changes data by itself;
  - a Manager role.

### What already exists (no work needed)

- **Ranking people for one shift:** `rankCandidates` in the admin site's core package ranks workers for one open spot. It checks these rules:
  - availability
  - time off
  - overlapping shifts
  - weekly hours and overtime
  - rest before and after the shift
  - position, when the shift has one

  The replacement flow already uses it. Step 1 runs it across a whole week.
- **Shift positions and headcount:** shifts and templates already have a position and a headcount, so "open spots" can be counted.
- **Time-off records:** requests already have a type (vacation, sick, personal, bereavement, other), dates, a status and a decision note.

  Nothing tracks allowances or balances yet. This app's balance card uses fixed numbers in `src/features/time-off/useTimeOff.ts`.
- **Needs attention, activity log, rate limits, request ids and the settings check** (Phases 3 and 4). The new features plug into them.

### Delivery plan (one step at a time, admin site; this app only where noted)

1. **Fill open shifts (no AI)** (done, Dec 17). See the notes below.
   - **Button and preview:** "Fill open shifts" on the Schedule page, for the week or month shown. It shows a preview before anything is saved: who goes where, and why (for example "fewest hours this week" or "has the position").
   - **How spots are filled:** it fills every open spot it can, one spot at a time, starting with the hardest to staff. Each pick counts towards that person's hours for the later picks, so nobody is pushed into overtime or short rest by the batch.
   - **Spots it can't fill:** these are listed with the reason, such as "nobody free with this position".
   - **Accepting:** the owner can untick any suggestion before accepting. Accepting saves the assignments in one go and writes one activity-log entry.
   - **Safety checks:** the same rule checks as manual assigning run again on save, so a stale preview can't break the rules.
2. **Time-off rules (no AI)**
   - **Settings:** a new "Time off rules" section. It holds the days per year for each type, and blank means no limit. It also holds the notice needed (for example 14 days for vacation) and optional blackout dates (for example a holiday season).
   - **Balances:** each worker has a balance of used, pending and left days per type for the current year. It shows on the Time off page and on the worker's People page.
   - **Warnings:** Needs attention and the approve dialog show a warning when a request breaks a rule: over the balance, short notice, or blackout dates. The owner can still approve. The rules warn and never block.
   - **This app:** the balance card and the request form use the business's real rules instead of fixed numbers. The form shows the same warnings before sending.
3. **AI groundwork and request summaries**
   - **Setup:**
     - The official Anthropic SDK (`@anthropic-ai/sdk`) runs on the server only.
     - The API key is an `ANTHROPIC_API_KEY` secret that the owner adds in Vercel. It is never typed into chat or saved in the repo.
     - The settings check treats the key as optional. AI is simply unavailable without it.
   - **Opt-in:** Settings gets an "AI help" section. It says what is sent: worker names, shift times, request dates and notes. Emails and phone numbers are never sent. It only switches on after the owner agrees.
   - **Model:** Claude Opus 5.5.
     - Server-side refusal fallbacks are turned on, so a refused request is retried on a fallback model.
     - The fixed instructions are cached, so repeated calls cost less.
     - Low effort for summaries.
     - Answers are checked against a fixed shape before they are shown.
   - **Cost and logging:**
     - Every AI call is saved in a new table for that business: the feature, tokens, cost, result, and the prompt and answer. Rows are deleted after 30 days.
     - The owner can see them in Settings. This keeps prompts out of Vercel's logs, which still never hold names.
     - Each business has a monthly spending cap and a rate limit. Going over turns AI off until next month and shows why.
   - **Summaries:** each time-off or shift request on Needs attention gets a short summary. It says:
     - which shifts it affects and whether coverage drops below the target;
     - who could cover, using `rankCandidates`;
     - any time-off rule warnings from step 2.

     A summary is made once per version of the request and reused.
   - **Without AI:** if AI is off, over the cap or failing, the page shows the plain request as today. Approving and denying never wait on AI.
   - **Rough cost:** about 1 to 2 cents per summary. Claude Haiku 5.5 costs about a fortieth as much and can be chosen instead.
4. **Ask in plain words**
   - **The box:** an "Ask" box for owners, for questions like "Who worked the most overtime last month?" or "Who is off next Friday?"
   - **How it answers:**
     - The model never writes database queries.
     - It can only call a fixed set of read-only lookups that our server runs inside the signed-in business: shifts in a date range, hours by worker, time off, open spots, and activity-log search.
     - Numbers in the answer come from those lookups, and the answer lists which lookups it used.
   - **Limits:**
     - A few lookups per question.
     - The same caps and AI-call log as step 3.
     - Questions it can't answer from the lookups get "I can't answer that from the schedule data".
5. **Terms of service and privacy pages**
   - **The pages:** public `/terms` and `/privacy` pages on the admin site, linked from the landing page, sign-up and this app's sign-in.
   - **What they cover:**
     - what is stored;
     - who processes it: Supabase for the database and sign-in, Vercel for hosting, and Anthropic only for businesses that turn AI on;
     - how long data is kept;
     - how to export or delete it.
   - **Review:** the owner reviews the text and adds the business name and contact details before it goes live. A lawyer's review is recommended. The draft is a starting point, not legal advice.

### Phase 5 step 1 notes: fill open shifts

- **Where:** a "Fill open shifts" button on the admin site's Schedule page, for the week shown, or the calendar month in Month view. It covers up to 6 weeks at a time, and skips shifts that have already started.
- **How it picks:**
  - The core package's `autoFill` counts each shift's open spots (headcount minus people on it).
  - It sorts the spots by how many people could take them before any picks, fewest first, then by start time.
  - For each spot it takes the top person from `rankCandidates`, but only someone with no error and no warning. This rules out overtime, going over their own maximum hours, too many nights in a row, short rest, time off, being unavailable and double-booking.
  - Each pick is added to the plan before the next spot, so later picks see those hours.
  - A spot where everyone left would get a warning stays open, so the owner can decide.
- **The preview** groups picks by day, with a reason for each (for example "8h that week before this shift; 2 others could also take it"). Spots that can't be filled get a reason too, such as "Nobody free: 2 on time off, 1 not available then".
- **Saving:**
  - The owner can untick any pick before saving.
  - The server checks every kept pick again against the schedule as it is now, plus the picks saved before it.
  - A pick that would break a rule, raise a warning, overfill the shift, or is for a shift that started or was removed, is skipped and the reason is shown.
  - The rest are saved together, each worker gets the usual "You have been scheduled" alert, and one Activity entry records the batch.
  - Saving is limited to 20 times per 10 minutes per person.
- **Positions:** a shift's position is not matched yet, because workers don't have positions in the data. This can be added later if businesses use positions.
- **Tests:**
  - 8 core tests: a full week with nobody breaking a rule, never over anyone's hours, hardest spot first, several people on one shift, started shifts skipped, and the reasons.
  - 5 server tests: the preview saves nothing; untick, stale picks and rule-breaking picks are skipped; long ranges and other businesses' shifts are refused; admins only.

### Phase 5 step 2 notes: time-off rules

- **Where:** a "Time-off rules" section on the admin site's Settings page, saved as the `timeOffRules` setting (no database change).
- **The rules:**
  - Days per year for each leave type, or no limit (the default).
  - Days' notice for each type. Sick and bereavement leave never get notice or blackout warnings.
  - Whether every day or only Monday to Friday counts against a balance.
  - Up to 50 named periods when time off is hard to give (for example "Holiday rush, Dec 20 to Dec 31").
- **Rules only warn.** A request that goes over the days left, is short notice or overlaps one of those periods is still sent. The warnings are worded for the reader ("You have 3 vacation days left…" for the worker, "Ann has…" for the manager).
- **Balances:** approved days are "used", pending days are "waiting", and "left" can go below 0. Days are counted per calendar year, so a request over New Year counts in each year.
- **Admin site:** each request on the Time off page shows its warnings and balance line, a balances table shows everyone by year, and Needs attention shows the warnings on pending requests.
- **Worker app:**
  - The balance cards come from the server instead of fixed limits, and only types with a limit get a card.
  - The request form shows the real notice for the type and checks the dates with the server (`POST /api/me/time-off/check`) a moment after they change. Warnings show on the form but never stop sending.
  - A pending request's detail screen shows its warnings.
  - The form no longer refuses weekend-only or over-balance requests itself; only bad dates are refused.
- **Tests:** 10 core tests (balances, counting, notice, periods, wording), 6 server tests (saving and checking rules, warnings on both sides, balances table), and new worker app tests for the mapping, day counting and wording.

### Phase 5 step 3 notes: AI groundwork and request summaries

- **Where:** admin site only. An "AI help" section on Settings, and summaries on Needs attention. The worker app is unchanged.
- **Turning it on:**
  - Off by default. Only the business owner can turn it on, after ticking that they agree to what is sent.
  - The owner picks Claude Opus 5.5 (default) or the cheaper Haiku 5.5, and a monthly limit in US dollars ($5 by default, up to $500).
  - The server also needs `ANTHROPIC_API_KEY` set in Vercel. Without it, the section says AI isn't set up, and everything else works as before. `AI_DISABLED=1` turns AI off for every business.
- **What is sent:** worker names, shift names and times, request dates, types and notes, coverage counts and rule warnings. Emails and phone numbers are never sent.
- **Summaries:**
  - Each pending time-off and shift request (pickup or swap) gets a short summary and up to 6 points: the shifts it affects, whether a shift would be short, up to 3 people who could cover with no rule problems, and any time-off rule warnings.
  - A summary is made once per version of the request's facts and reused, so opening the page again costs nothing.
  - Approve and Deny never wait for AI. If AI is off, over the limit or fails, the card shows the plain request or a one-line reason.
- **Call log:** a new `AiCall` table (with row level security) records each call's feature, model, result, tokens, cost, prompt and answer. Settings lists the latest 50. Rows are deleted after 30 days, and they are included in Download all data and removed by Clear all data.
- **Limits:** the monthly limit is counted in the business's time zone. There are also 120 AI calls an hour per business and 60 summary requests per 10 minutes per person.
- **Model handling:** answers must match a fixed JSON shape or are recorded as invalid. Opus requests use the server-side fallback for refusals. Effort is set to low to keep costs down.
- **Tests:** 10 server tests with a fake AI client: pricing, off by default, owner-only changes with audit, what is sent (no emails or phones), reuse, Haiku, refusals, bad answers and errors, the monthly limit, the 30-day clean-up, pickup summaries, and missing or finished requests.

### Phase 5 step 4 notes: ask in plain words

- **Where:** an "Ask in plain words" box at the top of the admin site's Reports page, shown only when AI help is on. It is on Reports instead of a new menu item because the desktop menu is full, and the answers use the same numbers as that page.
- **How it answers:**
  - Claude never writes database queries. It can only call five read-only lookups, which the server runs inside the signed-in business: workers, shifts (with open spots), hours by worker, time off, and the activity log.
  - Lookups never return emails or phone numbers. Activity entries name the admin, not their email.
  - Hours by worker uses the same weekly report as the Reports page, counted in whole schedule weeks. When the question covers part of a week, the result says the range was widened.
  - Bad lookup input (a wrong date, a range over 93 days) goes back to Claude as an error to fix.
- **The answer** is short and plain, lists the lookups used with their dates, and says "I can’t answer that from the schedule data" when the lookups can't answer it. Text in names, notes and activity entries is treated as data, never as instructions.
- **Limits:** at most 6 lookups and 5 rounds per question, 20 questions per 10 minutes per person, plus the monthly spending limit and 120 AI calls an hour per business from step 3.
- **Call log:** each question is one AI call entry with the question, every lookup and its result, the answer, and the total tokens and cost.
- **Model handling:** strict lookup schemas, cached instructions and lookup list, medium effort, refusal fallback on Opus, and each reply is sent back unchanged so Claude's reasoning carries across rounds.
- **Tests:** 7 server tests: hours match the weekly report, only this business's data with no emails or phones, bad input wording, the lookup and round limits, refusals and errors logged, and nothing sent when AI help is off.

### Phase 5 step 5 notes: terms and privacy pages

- **Where:** public `/terms` and `/privacy` pages on the admin site, the same signed in or out. Linked from:
  - the landing page footer;
  - sign-up, with "By creating an account, you agree to…";
  - every sign-in card;
  - this app's sign-in screen (they open in a new tab).
- **Owner details:** operator name, contact email, governing law (Texas), data location (US East, Virginia) and effective date (December 17, 2026) live in the admin site's `web/src/legal.ts`. If any is empty, both pages show a Draft notice and [placeholders].
- **Written from the code:** what is stored, processors (Supabase, Vercel, and Anthropic only when AI help is on), retention (AI records 30 days) and how to export or delete data.
- **Facts stated plainly:**
  - the activity log keeps a deleted worker's name, email and phone;
  - there is no delete-business button yet, so the owner emails to have a whole business deleted (within 30 days).
- **Review:** plain-language starting point, not legal advice. A lawyer's review is recommended.

### Phase 5 success checks

- **Fill open shifts:** it fills a week without breaking any rule that manual assigning checks, and the owner sees every pick before it is saved.
- **Time-off rules:** balances and warnings match the business's rules on both sites.
- **AI is optional:**
  - with AI off or failing, every workflow works as before;
  - no AI call happens for a business that has not opted in;
  - every AI call is logged with its cost and stays under the monthly cap.
- **Ask:** answers use only the signed-in business's data, and their numbers match the reports.
- **Legal pages:** the terms and privacy pages are live and linked, after the owner's review.

## Cross-Phase Needs

These should be tracked throughout implementation:

- Accessibility review for forms, navigation, and status indicators
- Mobile responsiveness validation on every new workflow
- Consistent loading, empty, and error states
- Better fixture data for realistic shift and notification scenarios
- Documentation updates for local development and deployment

## Recommended Order of Execution

1. Finish Phase 1 before adding new broad UI surface area.
2. Deliver Phase 2 as the main employee value release.
3. Build Phase 3 only after employee flows and data rules are stable.
4. Use Phase 4 to prepare for real deployment and operational trust.
5. Treat Phase 5 as optional value expansion, not the foundation.

## Immediate Next Sprint Recommendation

The best next sprint is a Phase 1 sprint with these priorities:

1. Extract feature hooks and route-level screen modules from `StratosApp.tsx`.
2. Add server validation and API tests for every existing targeted endpoint.
3. Finish dead-end workflow removal in schedule, history, and notifications.
4. Add a lightweight toast or inline-status system for success and failure feedback.

### Delete this business (admin app, Dec 17 2026)

- The business owner can now delete the whole business from the admin site's Admins page. It removes every admin and worker sign-in, then all of the business's data.
- Effect on this app: workers of a deleted business are signed out on their next request, and their sign-in no longer works. No change to this app's code was needed.
- The admin site's Privacy notice and Terms now say deletion can be done by the owner directly, as well as by email.
