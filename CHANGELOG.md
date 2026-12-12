# Changelog — HACKUTSAV '27 Registration Portal

All tracked changes made to the project from this point forward.

---

## [Unreleased]

### 2026-12-12
- **Team-Lead Join Approval Notifications, Mail Invite Shelved & Anti-Spam Rate Limiting**:
  - Shelved direct Gmail/email invite endpoints and UI (`POST /api/team/members` returns `410`; removed Gmail invite form & share links from `TeamView.tsx` and `api.ts`).
  - Updated `POST /api/team/join` (`server/routes/participant.ts`) so joining via `teamCode` creates a `pending` join request (`202 pendingApproval: true`) instead of auto-joining; requester sees pending approval state + `DELETE /api/team/join-request` (`cancelJoinRequest`), while Team Lead receives live `pendingJoinRequests` approval notifications (sidebar badge on `DashboardSidebar.tsx`, alert on `DashboardOverview.tsx`, and Approve/Reject panel on `TeamView.tsx`) via `POST /api/team/requests/:requestId/approve` & `POST /api/team/requests/:requestId/reject` with strict 4-member cap and concurrency guards.
  - Added anti-spam countermeasures & per-user/IP rate limiters:
    - Fixed `/api/gateway/signup` and `/api/auth/register` to consume `signupLimiter`/`registerLimiter` (never reset on success) and reject disposable email domains (`isDisposableEmail`), honeypot fields, and filler/symbol-only strings (`detectSpamText`).
    - Added `teamCreateLimiter`, `teamJoinLimiter`, `teamActionLimiter`, `profileUpdateLimiter`, tightened `supportLimiter` (`6/15m`) and `paymentSubmitLimiter` (`5/hr`), enforced open-ticket (`<= 5`), active-request (`<= 5`), pending-payment (`<= 3`), and pending-join (`<= 6` per team) DB caps, and lowered JSON payload limit to `128kb` in `server/index.ts`.
- **Post-Registration Team Create/Join & Gmail Team Invites**:
  - Updated `ParticipantAuthView.tsx` and `POST /api/auth/register` (`server/routes/participant.ts`) to remove team setup fields during registration so newly registered participants start unassigned (`team.id === 'UNASSIGNED'`).
  - Added `findTeamByCode`, `generateUniqueTeamCode`, and `buildTeamGmailInviteUrls` in `server/data/supabaseStore.ts`.
  - Added `POST /api/team/create` (generates unique backend `HU27-*` Team Code, caps `max_members` at `4`) and `POST /api/team/join` (joins by Team Code, claims pending email invites, enforces 4-member limit & post-insert concurrency guard) in `server/routes/participant.ts`, and updated `POST /api/team/members` to return `gmailComposeUrl` & `mailtoUrl` pre-filled with the Team Code and portal join instructions.
  - Updated `src/services/api.ts`, `src/App.tsx`, and `src/views/TeamView.tsx` to display **Create Team** / **Join Team** options on the My Team page for unassigned participants, copyable Team Code header, and **Invite via Gmail** / **Share Code via Gmail** actions for team leads.
- **Plain-Text Participant Name & Register Number QR Payload**:
  - Updated `server/security/auth.ts` (`formatTicketQrText`, `verifyTicketQrPayload`) and `server/data/supabaseStore.ts` (`ensureTicketQrPayload`, `issueTicketForParticipant`) so ticket QRs encode plain-text `Name: <Full Name>\nRegister No: <Participant Code>` while keeping volunteer scanner parsing (`POST /api/checkin/inspect`, `/entry`, `/meal`) working seamlessly with the plain-text QR format.
- **Payment-Gated Ticket Issuance & 4-Member Team Limit**:
  - Added `isTeamPaymentVerified`, `resolveTeamPaymentStatus`, `issueTicketForParticipant`, `MAX_TEAM_MEMBERS` (`4`), and `resolveTeamMemberCap` in `server/data/supabaseStore.ts`:
    - `GET /api/dashboard` (`buildParticipantDashboardPayload`) now returns `ticket: null` whenever payment is not verified, issuing/returning ticket data only after payment verification (`teams.payment_status === 'Verified'` and latest `payments.verification_status === 'verified'`).
    - `GET /api/tickets/team` (`buildTeamTicketsPayload`) enforces the same verified-payment check before issuing/returning `passes`.
  - Updated `server/routes/participant.ts`:
    - Removed premature unpaid `tickets` row creation from `POST /api/auth/register`.
    - Enforced the 4-member team limit (`resolveTeamMemberCap`) across both `POST /api/auth/register` (`teamMode === 'join'`) and `POST /api/team/members`, including duplicate-invite checks, pending-invite claiming, roster-lock enforcement after payment verification, and post-insert rollback guards against concurrent overflows.
  - Updated `server/routes/volunteer.ts` (`POST /api/checkin/entry`, `POST /api/checkin/meal`, `POST /api/checkin/inspect`) to reject entry check-ins and meal redemptions (`403`) until the participant's team payment is verified.
  - Updated `src/types/dashboard.ts`, `src/views/DashboardOverview.tsx`, and `src/views/TicketView.tsx` to render a locked payment-required card when `ticket` is `null`.
- **Tamper-Proof Compact Ticket QR Generator (`HU27.v2`)**:
  - Updated `server/security/auth.ts` (`signTicketQrPayload`, `verifyTicketQrPayload`) to emit and constant-time verify compact HMAC-SHA256 tokens (`HU27.v2.<participantId>.<ticketCode>.<hmac24>`) instead of verbose unsigned JSON, rejecting unsigned/tampered payloads while preserving signed `v1` verification compatibility.
  - Added `ensureSignedQrPayload` in `server/data/supabaseStore.ts` to automatically upgrade legacy unsigned `tickets.qr_payload` rows to `HU27.v2` in Supabase and emit compact signed tokens across `buildParticipantDashboardPayload` and `buildTeamTicketsPayload`.
  - Added `server/services/qrGenerator.ts` (`generateTicketQrPngBuffer`, `generateTicketQrDataUrl` with `#050506`/`#D8D2C5`, `errorCorrectionLevel: 'M'`, `margin: 3`) and increased `src/components/QRCodeMatrix.tsx` quiet-zone `margin` from `2` to `3` for faster scanner lock.
  - Added verified-team-scoped `GET /api/tickets/qr` (JSON + `qrImageDataUrl`) and `GET /api/tickets/qr.png` (binary `image/png`) in `server/routes/participant.ts`.
- **Enriched Volunteer QR Scan Inspection (`/api/checkin/inspect`)**:
  - Updated `resolveParticipantFromScan` in `server/routes/volunteer.ts` to cross-verify the scanned `ticketCode` against the participant's active `tickets.unique_code`.
  - Enriched `POST /api/checkin/inspect` to return `readyForMeal`, `participant` (`id`, `name`, `avatarUrl`, `checkInStatus`, `dietaryPreference`, `tShirtSize`, `college`), `team` (`name`, `teamCode`, `tableNumber`, `registrationStatus`, `paymentStatus`), `ticket`, and merged `meals` slots (`optedIn`, `redeemed`, `redeemedAt`).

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
- **Scalable, Modular High-Traffic Backend Refactor (`server/`)**:
  - Refactored the 3,288-line `server/index.ts` monolith into clean domain modules: `server/config/env.ts`, `server/lib/{cache,errors,rateLimit,sse,validation}.ts`, `server/middleware/{security,session}.ts`, `server/services/avatarService.ts`, and `server/routes/{public,gateway,participant,volunteer,admin}.ts`, mounted under both `/api` and `/api/v1`.
  - **Non-Blocking Password Security**: Converted `hashPasswordArgon2id` and `verifyPasswordArgon2id` (`server/security/auth.ts`) to async worker-pool `crypto.argon2` guarded by a concurrency semaphore (`MAX_CONCURRENT_ARGON2`) so simultaneous logins never block the Node event loop or exhaust memory.
  - **Caching & Targeted Queries**: Added `TtlCache` with single-flight promise coalescing (`server/lib/cache.ts`) for `event_config`, `event_timer`, `event_schedule`, `meal_slots`, `announcements`, Google JWKS, and short-TTL `user_sessions` (explicitly invalidated on logout/demotion); replaced full-table `users`/`teams` scans with indexed PostgREST `or=(...)` filters (`findUserByIdentifier`, `findTeamByCodeOrId`).
  - **Traffic Resilience & SSE Scaling**: Added `AbortSignal.timeout` + GET exponential-backoff retries (`supabaseClient.ts`), gzip JSON compression (`node:zlib`), global + per-IP sliding-window rate limiters with `X-RateLimit-*` headers, per-IP SSE connection caps + keepalive + debounced shared broadcasts (`sseHub`), immutable SPA static caching, and graceful `SIGTERM`/`SIGINT` shutdown draining.
  - **Security & Expandability Additions**: Added HMAC-SHA256 QR ticket signing/verification (`signTicketQrPayload` / `verifyTicketQrPayload`), `/api/checkin/{inspect,entry,meal}` scanner endpoints, `/api/payment/status`, team-leader-only + rate-limited `/api/payment/submit`, post-verification roster locking, `/api/event/{home,about}` cached public endpoints, and formula-escaped `/api/admin/export/participants.csv`.
- **Integrated Team Tickets Page (`TeamTicketView`) & Backend**:
  - Pulled `src/views/TeamTicketView.tsx`, `src/types/tickets.ts`, `src/services/ticketExport.ts`, and `src/styles/team-ticket.css` from `origin/main` (plus `jspdf` dependency and complementary `.qr-usage-guide` rules in `src/styles/tickets.css`).
  - Added `buildTeamTicketsPayload` (`server/data/supabaseStore.ts`) and `GET /api/tickets/team` (`server/routes/participant.ts`), gating pass issuance strictly behind `paymentStatus === 'Verified'`, auto-provisioning missing member `tickets` rows with HMAC-signed QR payloads in Supabase, and wiring `TeamTicketView` in `src/App.tsx` + `src/services/api.ts`.
