# Changelog — HACKUTSAV '27 Registration Portal

All tracked changes made to the project from this point forward.

---

## [Unreleased]

### 2026-12-11
- **Tracking Initialized**: Created `CHANGELOG.md` to record all ongoing architecture, database, security, and UI changes.
- **Supabase Connection Discovery**:
  - Verified live connectivity to Supabase (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_JWKS_URL`) from `HackUtsav'27/.env`.
  - Confirmed PostgREST (`/rest/v1/`), Supabase Auth (`/auth/v1/settings`), and Supabase Storage (`/storage/v1/bucket`) all return HTTP `200`.
  - Found the 8 base tables from `schema.sql` (`users`, `teams`, `team_members`, `payments`, `tickets`, `meal_slots`, `meal_redemptions`, `auth_login_logs`) currently empty (`0` rows).
- **Environment & Migration Applied**:
  - Copied `.env` into `Registration_portal-main/.env` (gitignored).
  - Created and applied `supabase/migrations/001_align_portal_schema.sql`, extending all 8 base tables (`users`, `teams`, `team_members`, `payments`, `tickets`, `meal_slots`, `meal_redemptions`, `auth_login_logs`), adding 12 portal tables (`user_sessions`, `payment_audit_logs`, `event_config`, `event_timer`, `timer_audit_logs`, `event_schedule`, `user_schedule_bookmarks`, `user_meal_preferences`, `announcements`, `user_announcement_reads`, `contact_messages`, `participant_requests`), and enabling RLS on all 20 tables.
- **Connected Portal to Supabase & Disconnected Local Database**:
  - Added `server/data/supabaseClient.ts` (loads `.env` via Node `process.loadEnvFile`, implements typed PostgREST CRUD + Supabase Storage `avatars` bucket operations).
  - Added `server/data/supabaseStore.ts` (idempotent bootstrap for `event_config`, `event_timer`, `event_schedule`, `meal_slots`, `announcements`, and initial `admin` account; builds Participant, Volunteer, and Admin payloads from Supabase with per-user bookmarks, meal preferences, and announcement read receipts).
  - Rewired `server/index.ts` to use Supabase DB + Storage exclusively, added `asyncHandler` + `SupabaseError` handling, and removed `server/data/store.ts` and `server/uploads` (zero local `db.json` dependency).
- **Security & Frontend Hardening**:
  - `server/index.ts`: Added `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`; restricted CORS via `CORS_ORIGIN`; removed hardcoded `HU27-ADMIN-KEY` fallback; enforced `http(s)` URL validation on profile/team links, strict `skills`/enum validation, `isLeader` checks on team updates/invites, volunteer email uniqueness, registration/password-change rate limiting, and JSON `404` for unknown `/api/*` routes.
  - `server/security/auth.ts`: Added `try/catch` around `decodeURIComponent` in `parseCookies`, `Secure` cookie flag in production, and bounded rate-limiter map pruning.
  - Frontend (`src/views/TeamView.tsx`, `src/views/ProfileView.tsx`, `src/utils/avatar.ts`, `src/views/admin/AdminPortal.tsx`, `src/views/volunteer/VolunteerPortal.tsx`): Sanitized `github` links against `javascript:` URIs, guarded `skills` array rendering, synced form state on prop updates, XML-escaped SVG avatar initials, and restricted SSE `EventSource` subscriptions to authenticated sessions.
- **Verification**:
  - Live integration test passed 11/11 checks against Supabase (`GET /api/health`, security headers, timer, participant registration, dashboard, `javascript:` URL rejection, non-array `skills` rejection, per-user schedule bookmark, admin login, `404` API handling, no local `db.json` created).
  - `npm run build` (`vite build && tsc --noEmit`) passed after deleting local `store.ts`.
- **Test Data Seeded in Supabase**:
  - Added 2 volunteer accounts (`HC27-V-101`, `HC27-V-102`), 3 participant accounts (`HU27-P-0419`, `HU27-P-0420`, `HU27-P-0510`), 2 teams (`CRIMSON VORTEX` / `HU27-VORTEX` Confirmed+Verified, `OBSIDIAN PULSE` / `HU27-OBSIDIAN` Pending), corresponding payments/tickets, 1 contact message (`SUP-301`), and 1 participant request (`REQ-201`) for QA testing.
- **Admin Login Enhancement & Portal Routing Fix**:
  - Updated `POST /api/admin/login` in `server/index.ts` to accept either admin `username` (`hackutsavadmin`) or `email` (`admin@hackutsav27.in`) case-insensitively.
  - Updated `POST /api/auth/login` and `POST /api/volunteer/login` to return a clear `403` portal-redirect hint when valid credentials for another role are entered on the wrong login portal (keeping `401` on wrong passwords).
  - Fixed `src/views/admin/AdminPortal.tsx` so signing in at `/admin/login` when `mustChangePassword` is `true` transitions to `/admin` and renders the mandatory password-change gate instead of staying stuck on `/admin/login`.
- **Git Remote Connected (`https://github.com/HACKUTSAV27/Registration_portal.git`)**:
  - Initialized `.git` in `Registration_portal-main`, attached `origin` tracking `origin/main` (`31fb9e3`), and fetched `origin/backend` (`eb5a373`) and `origin/dashboard` (`4941287`) while preserving all local Supabase, security, and frontend changes unstaged on top of `origin/main`.
- **Integrated `origin/dashboard` Gateway & Google/Gmail Sign-In onto Supabase (No Frontend Code Altered)**:
  - Checked out `src/App.tsx`, `src/services/api.ts`, `src/types/dashboard.ts`, and `src/views/GatewayAuthView.tsx` directly from `origin/dashboard` without modifying frontend UI.
  - Added `supabase/migrations/002_gateway_accounts.sql` (`gateway_accounts` table with RLS + `'gateway'` role allowed in `user_sessions`).
  - Implemented `/api/gateway/{config,session,signup,login,google,logout}` and updated `/api/session` in `server/index.ts` + `server/data/supabaseStore.ts` using Supabase DB, Argon2id hashing, and RS256 Google JWKS ID-token verification.
  - Added `Content-Security-Policy`, `Permissions-Policy`, Same-Origin CSRF validation on mutating requests (`POST`/`PATCH`/`PUT`/`DELETE`), and rate limiters (`gatewayLoginLimiter`, `supportLimiter`, `uploadLimiter`).
  - Verified Admin login page (`/admin/login` in `src/views/admin/AdminPortal.tsx`) checks `/api/admin/me` and enforces `/api/admin/*` `requireAdminAuth` before rendering admin data.
  - Verified `002_gateway_accounts.sql` applied in Supabase (`gateway_accounts` table live), `GOOGLE_CLIENT_ID` active in `.env`, and passed 7/7 live `/api/gateway/*` integration tests (`config`, `signup`, `session`, `/api/session`, `logout`, `login`, `google` token verification).
- **Removed Access Selector & Unified Role-Based Login Routing**:
  - Updated `server/index.ts` (`/api/gateway/login`, `/api/gateway/google`, `/api/gateway/signup`, `/api/gateway/session`) to resolve existing `public.users` accounts by email, username, or participant code (as well as Google Sign-In verified emails), issue the corresponding role session cookie (`admin`, `volunteer`, or `participant`) alongside `hu_gateway_sid`, and return `{ role, redirectTo }`.
  - Updated `/api/auth/logout`, `/api/volunteer/logout`, `/api/admin/logout`, and `/api/gateway/logout` in `server/index.ts` to clear `hu_gateway_sid` cleanly alongside role sessions.
  - Removed `EntryPortalPage` usage from `src/App.tsx` so `/` opens directly on `GatewayAuthView` (Login / Sign Up) and routes automatically on authentication (`/admin` for admins, `/volunteer` for HACKCREW volunteers, `/participant/dashboard` for registered participants, `/participant/login` with pre-filled registration mode for new signups/Google accounts), while resetting back to `/` on logout.
  - Updated `src/views/GatewayAuthView.tsx` (login accepts email or account ID/username while signup enforces valid email), `src/views/ParticipantAuthView.tsx` (supports `initialMode`, `initialEmail`, `initialName`, and sign-out back label), `src/views/admin/AdminPortal.tsx`, `src/views/volunteer/VolunteerPortal.tsx`, `src/services/api.ts`, and `src/types/dashboard.ts`.
  - Updated Same-Origin CSRF check in `server/index.ts` to permit Vite dev-server proxy origin (`localhost:5173` / `127.0.0.1:5173`) in non-production mode while rejecting cross-site origins with `403`.
- **Login Role Selector (`PARTICIPANT` / `VOLUNTEER`), Volunteer Promote/Demote & Demoted Landing Page, Single-Admin Enforcement**:
  - Updated `src/views/GatewayAuthView.tsx` to include a `PARTICIPANT` vs `VOLUNTEER` access selector right inside the login/signup card (`portalRole`).
  - Updated `server/index.ts` (`/api/gateway/{login,signup,google,session}`, `requireVolunteerAuth`, `/api/admin/volunteers`) to enforce selected `portalRole` on login/Google sign-in, register new `VOLUNTEER` signups in an unpromoted (`active: false`) state restricted to `/landing`, block second-admin creation or volunteer promotion to `'admin'` (single Admin policy), and support `action: 'promote' | 'demote'` in `PATCH /api/admin/volunteers/:id` (revoking `hu_volunteer_sid` immediately on demotion).
  - Created `src/views/LandingPageView.tsx` as the dedicated HackUtsav '27 Landing Page rendered exclusively for demoted/unpromoted volunteers (while keeping operational volunteer/participant/admin portals blocked).
  - Updated `src/views/admin/AdminCrewProfileView.tsx` with `PROMOTE VOLUNTEER` / `DEMOTE VOLUNTEER` actions and single-admin subtitle, plus `src/views/volunteer/VolunteerPortal.tsx`, `src/App.tsx` (SSE `roleSync` switching between `/volunteer` and `/landing`), `src/services/api.ts`, and `src/types/dashboard.ts`.
  - Broadened non-production Same-Origin CSRF `devProxyOrigin` check in `server/index.ts` to cover loopback dev/preview ports (`3001`, `417x`, `517x`) so fallback Vite ports like `:5174` are not rejected with `403`.
- **Added "About" Page Link & Placeholder View**:
  - Added an `ABOUT HACKUTSAV →` link in `src/views/DashboardOverview.tsx` (and an `About` navigation item in `src/components/DashboardSidebar.tsx`), backed by `'about'` in `NavSection` (`src/types/dashboard.ts`), `src/views/AboutView.tsx`, and `src/App.tsx` so the finalized About page can be dropped straight in.
