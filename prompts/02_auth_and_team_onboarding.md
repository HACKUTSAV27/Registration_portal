# Prompt 2 — Page 2: Login / Sign Up & Team Onboarding

- **Access Control:** Public (Auth) / Authenticated `participant` (Teams)
- **Endpoints:** `POST /api/v1/auth/signup`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `POST /api/v1/teams`, `POST /api/v1/teams/invite`, `POST /api/v1/teams/invites/:inviteId/respond`

```text
Implement the Page 2 (`auth` and `teams` onboarding modules) backend for HACKUTSAV27:

Endpoints:
- Public:
  - `POST /api/v1/auth/signup`
  - `POST /api/v1/auth/login`
  - `POST /api/v1/auth/refresh`
  - `POST /api/v1/auth/logout`
- Authenticated (`participant` role):
  - `POST /api/v1/teams`
  - `POST /api/v1/teams/invite`
  - `POST /api/v1/teams/invites/:inviteId/respond`

Requirements:
1. Rate limit `/auth/login` and `/auth/signup` via Redis to 10 requests per 15 minutes per IP.
2. Signup: validate payload, hash password with Argon2id, insert into `users` with `role = 'participant'`, and inside the same transaction link any pending `team_members` rows matching the normalized email (`user_id` updated).
3. Login: verify Argon2id hash; check Redis key `session:user:{user_id}` to detect an active session (`already_logged_in` vs `success`), log every attempt (`success`, `already_logged_in`, or `login_failed`, plus `ip_address`) into `auth_login_logs`. Issue a 15-minute JWT access token and set a 7-day `HttpOnly`, `Secure`, `SameSite=Lax` refresh cookie; store active session state in Redis and clear it on `/auth/logout`.
4. Team creation & invites: wrap in a PostgreSQL transaction using `SELECT ... FOR UPDATE` on `teams` to enforce the maximum team size (`max = 3` teammates) without race conditions. Generate signed/random invite tokens on `/teams/invite` and update `invite_status` (`accepted` | `declined`) + `joined_at` on `/teams/invites/:inviteId/respond`.
```
