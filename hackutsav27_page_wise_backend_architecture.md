# HACKUTSAV27 — Page-Wise Backend Architecture

This document defines a secure, robust, and scalable backend architecture designed to support the 9-page React frontend for **HACKUTSAV27**.

---

## 1. High-Level System Architecture

### Recommended Tech Stack
* **Runtime & Framework:** Node.js + TypeScript (Fastify or Express) *or* Python (FastAPI)
* **Primary Database:** PostgreSQL (ACID transactions, strict relational constraints)
* **Cache & Session Store:** Redis (session tracking, rate limiting, caching public event metadata)
* **Object Storage:** S3 / Cloudflare R2 / Supabase Storage (payment receipt screenshots, sponsor assets)
* **Validation:** Zod (TypeScript) or Pydantic (Python)

### Core Architectural Pattern
* **Modular Monolith:** Organized by domain module (`auth`, `users`, `teams`, `payments`, `tickets`, `checkin`, `event`, `admin`). Each module encapsulates its own routes, controllers, services, validation schemas, and database queries.
* **API Versioning:** All endpoints are prefixed with `/api/v1` to allow backward-compatible expansion (e.g., adding a dedicated mobile scanner app later).

---

## 2. Database Schema Reference

The backend operates on 8 core relational tables plus an optional CMS/config table:

1. **`users`**: `user_id (PK)`, `role` (`participant` | `volunteer` | `admin`), `first_name`, `last_name`, `email (UNIQUE)`, `password_hash`, `contact_number`, `college_name`, `address`, `created_at`
2. **`teams`**: `team_id (PK)`, `team_name (UNIQUE)`, `domain_theme`, `project_name`, `team_leader_id (FK -> users.user_id)`, `team_size`, `created_at`
3. **`team_members`**: `team_member_id (PK)`, `team_id (FK -> teams.team_id)`, `user_id (FK -> users.user_id, NULLABLE)`, `invited_email`, `invite_status` (`pending` | `accepted` | `declined`), `joined_at`
4. **`payments`**: `payment_id (PK)`, `team_id (FK -> teams.team_id)`, `payer_name`, `member_count`, `amount`, `upi_or_transaction_id`, `utr_number (UNIQUE)`, `payment_date`, `verification_status` (`pending` | `verified` | `rejected`), `verified_by_admin_id (FK -> users.user_id, NULLABLE)`
5. **`tickets`**: `user_id (PK, FK -> users.user_id)`, `unique_code (UNIQUE)`, `team_id (FK -> teams.team_id)`, `payment_id (FK -> payments.payment_id)`, `entry_status` (`not_checked_in` | `checked_in`), `checked_in_at`, `issued_at`
6. **`meal_slots`**: `meal_slot_id (PK)`, `meal_type` (`breakfast` | `lunch` | `snacks` | `dinner` | `midnight_snack`), `meal_date`, `window_start`, `window_end`
7. **`meal_redemptions`**: `redemption_id (PK)`, `user_id (FK -> tickets.user_id)`, `meal_slot_id (FK -> meal_slots.meal_slot_id)`, `scanned_by_volunteer_id (FK -> users.user_id)`, `redeemed_at` — *Enforces `UNIQUE (user_id, meal_slot_id)`*
8. **`auth_login_logs`**: `log_id (PK)`, `user_id (FK -> users.user_id, NULLABLE)`, `email_attempted`, `status` (`success` | `already_logged_in` | `login_failed`), `ip_address`, `logged_at`
9. **`event_content`** *(Optional CMS)*: `key (PK)`, `payload (JSONB)`, `updated_by (FK -> users.user_id)`, `updated_at`

---

## 3. Page-Wise Backend Architecture

### Page 1: Home / Landing (Includes Disclaimer)
* **Access Control:** Public (Unauthenticated)
* **Purpose:** Delivers countdown timestamp, event title/branding metadata, registration status, and campus rules/disclaimer text.
* **Endpoints:**
  * `GET /api/v1/event/home`
* **Backend Flow & Logic:**
  1. Checks Redis cache (`cache:event:home`, TTL: 5 minutes).
  2. On cache miss, fetches target event start timestamp, registration open/close flags, and disclaimer sections from `event_content`.
  3. Returns server UTC timestamp alongside event start timestamp so the React countdown timer stays synchronized regardless of client clock drift.

---

### Page 2: Login / Sign Up & Team Onboarding
* **Access Control:** Public (Auth endpoints) / Authenticated `participant` (Team setup endpoints)
* **Purpose:** Handles user registration, authentication, session auditing, team creation, and teammate invitations (capped at max 3 teammates / 4 total or strict 3-member cap as configured).
* **Endpoints:**
  * `POST /api/v1/auth/signup`
  * `POST /api/v1/auth/login`
  * `POST /api/v1/auth/refresh`
  * `POST /api/v1/auth/logout`
  * `POST /api/v1/teams`
  * `POST /api/v1/teams/invite`
  * `POST /api/v1/teams/invites/:inviteId/respond`
* **Backend Flow & Logic:**
  * **Sign Up:** Validates payload, hashes password with **Argon2id**, creates `users` row (`role = 'participant'`), and links any pending `team_members` invites matching `email`.
  * **Login & Session Audit:** Verifies credentials. Checks Redis for an active session flag (`session:user:{user_id}`) to support single-session enforcement or concurrent login detection, logs the outcome (`success`, `already_logged_in`, or `login_failed`) in `auth_login_logs`, and issues a short-lived **JWT Access Token** (15m) + **HttpOnly Secure Refresh Cookie** (7d).
  * **Team Creation & Invites:** Wrapped in a PostgreSQL transaction (`SELECT ... FOR UPDATE` on `teams`) to prevent race conditions from exceeding the maximum team size (`max = 3` teammates). Sends email invite tokens to teammates.

---

### Page 3: Profile
* **Access Control:** Authenticated (`participant`, `volunteer`, `admin`)
* **Purpose:** Displays and updates personal user details and team configuration (`Team Name`, `Domain/Theme`, `Project Name`, roster).
* **Endpoints:**
  * `GET /api/v1/users/me`
  * `PATCH /api/v1/users/me`
  * `GET /api/v1/teams/my-team`
  * `PATCH /api/v1/teams/:teamId`
* **Backend Flow & Logic:**
  * `GET /users/me` returns profile fields (`first_name`, `last_name`, `email`, `contact_number`, `college_name`, `address`, `role`).
  * `PATCH /users/me` allows updating editable fields (`contact_number`, `college_name`, `address`, `first_name`, `last_name`) while keeping `email` and `role` immutable.
  * `PATCH /teams/:teamId` verifies `req.user.user_id === team.team_leader_id` before allowing edits to `domain_theme` or `project_name`, and locks roster changes once payment is `verified`.

---

### Page 4: Event Details & Highlights
* **Access Control:** Public (Unauthenticated)
* **Purpose:** Serves event dates, duration, timetable, venue/stay guidelines, gear checklist, domain/theme details, prize money tiers, food timings, sponsors, and goodies/certificate info.
* **Endpoints:**
  * `GET /api/v1/event/details`
  * `GET /api/v1/meal-slots`
* **Backend Flow & Logic:**
  * Pulls structured JSON sections (`timetable`, `venue`, `prizes`, `domains`, `sponsors`, `goodies`) from `event_content` and active food windows from `meal_slots`.
  * Cached in Redis (`cache:event:details`) and invalidated automatically whenever an Admin updates event content.

---

### Page 5: Payment / Receipt
* **Access Control:** Authenticated (`participant` — Team Leader only)
* **Purpose:** Allows the team leader to submit UPI/transaction details and view payment verification status and receipt summary.
* **Endpoints:**
  * `POST /api/v1/payments`
  * `GET /api/v1/payments/my-team`
* **Backend Flow & Logic:**
  1. Verifies the requester is the `team_leader_id` and that all invited team members have accepted or finalized roster count.
  2. Validates `payer_name`, `upi_or_transaction_id`, `utr_number`, `amount`, `member_count`, and `payment_date`.
  3. Inserts into `payments` with `verification_status = 'pending'`. Database `UNIQUE` constraint on `utr_number` blocks duplicate receipt submissions.
  4. Optionally accepts a pre-signed S3/R2 upload key if a payment screenshot is attached.

---

### Page 6: Ticket
* **Access Control:** Authenticated (`participant`)
* **Purpose:** Displays the participant's individual event pass, QR code payload, team summary, and live meal redemption status across event days.
* **Endpoints:**
  * `GET /api/v1/tickets/me`
* **Backend Flow & Logic:**
  1. Queries `tickets` by `user_id = req.user.user_id`.
  2. If no ticket exists yet, returns the team's current `payments.verification_status` (`not_submitted`, `pending`, or `rejected`) so React can render the appropriate status state.
  3. If a ticket exists, generates/returns a **tamper-proof signed QR payload** (`HMAC-SHA256` signature over `{ user_id, team_id, unique_code }`) alongside a `LEFT JOIN` of `meal_slots` and `meal_redemptions` showing which meals (`Breakfast`, `Lunch`, `Snacks`, `Dinner`) are `available`, `redeemed`, or `expired`.

---

### Page 7: Volunteer Page (Entry & Food Scanner)
* **Access Control:** Authenticated (`volunteer`, `admin`)
* **Purpose:** Provides live QR verification for campus check-in and meal slot redemptions.
* **Endpoints:**
  * `POST /api/v1/checkin/inspect`
  * `POST /api/v1/checkin/entry`
  * `POST /api/v1/checkin/meal`
* **Backend Flow & Logic:**
  1. **Signature Verification:** Validates the QR token's `HMAC-SHA256` signature and looks up `tickets` by `unique_code` + `user_id`. Rejects forged or invalid QR codes immediately.
  2. **Campus Entry (`POST /checkin/entry`):** Checks `entry_status`. If `not_checked_in`, updates `entry_status = 'checked_in'` and records `checked_in_at`. If already checked in, returns a warning with the original check-in timestamp.
  3. **Meal Redemption (`POST /checkin/meal`):**
     * Identifies the active `meal_slot_id` (validated against current server time or volunteer-selected active slot).
     * Requires the participant to have `entry_status = 'checked_in'`.
     * Inserts into `meal_redemptions` with `scanned_by_volunteer_id = req.user.user_id`.
     * Relies on the `UNIQUE (user_id, meal_slot_id)` database constraint to atomically reject duplicate scans (`409 Conflict: Already redeemed at <timestamp>`).

---

### Page 8: Admin Page
* **Access Control:** Authenticated (`admin` only)
* **Purpose:** Private control panel for payment verification, automated ticket provisioning, participant/team management, role assignment, and event content updates.
* **Endpoints:**
  * `GET /api/v1/admin/overview`
  * `GET /api/v1/admin/payments?status=pending`
  * `PATCH /api/v1/admin/payments/:paymentId/verify`
  * `GET /api/v1/admin/teams`
  * `PATCH /api/v1/admin/users/:userId/role`
  * `PUT /api/v1/admin/event-content/:key`
  * `GET /api/v1/admin/export/participants.csv`
* **Backend Flow & Logic:**
  * **Atomic Payment Verification & Ticket Issuance:** When an Admin approves a payment (`status = 'verified'`), a single PostgreSQL transaction:
    1. Updates `payments.verification_status = 'verified'` and sets `verified_by_admin_id`.
    2. Fetches all accepted members (`team_members` + `team_leader_id`) for that `team_id`.
    3. Generates cryptographically random `unique_code` values and inserts one row per participant into `tickets` (`user_id` PK).
  * **Live Metrics (`GET /admin/overview`):** Returns total registered teams, verified vs. pending payments, checked-in headcount, and meal consumption counts per `meal_slot`.

---

### Page 9: About / Contact
* **Access Control:** Public (Unauthenticated)
* **Purpose:** Displays college/organizer background, external links, and handles organizer contact inquiries.
* **Endpoints:**
  * `GET /api/v1/event/about`
  * `POST /api/v1/contact`
* **Backend Flow & Logic:**
  * `GET /event/about` serves cached organizer details, college links, and contact channels from `event_content`.
  * `POST /contact` validates inquiry fields (`name`, `email`, `subject`, `message`), enforces strict IP rate limiting via Redis (e.g., max 3 submissions per hour per IP), and forwards the inquiry to the organizer inbox or stores it in a `contact_messages` table.

---

## 4. Cross-Cutting Security & Scalability Controls

* **Role-Based Access Control (RBAC) Middleware:** Every protected route passes through `authenticateJWT` followed by `requireRole([...])` so participants cannot invoke volunteer scanner or admin endpoints.
* **Rate Limiting (Redis):**
  * `/api/v1/auth/login` & `/signup`: 10 requests / 15 mins per IP.
  * `/api/v1/checkin/*`: 120 requests / min per volunteer account (allows rapid scanning lines without false blocks).
  * `/api/v1/payments`: 5 submissions / hour per team.
* **Audit Logging:** Every critical state mutation (login attempts, payment approvals/rejections, role changes, entry check-ins, and meal scans) records actor ID and timestamp for full event-day traceability.
* **Future Expansion Path:**
  * **Automated Payment Gateway:** Swap manual UTR approval with a Razorpay/Cashfree webhook handler calling the exact same `TicketProvisioningService.issueTicketsForTeam()` function.
  * **Offline-Resilient Volunteer Scanner:** Volunteer endpoints are idempotent by `(user_id, meal_slot_id)`, allowing the React volunteer view to queue scans locally during brief Wi-Fi drops and sync cleanly once reconnected.