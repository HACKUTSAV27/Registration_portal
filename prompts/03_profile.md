# Prompt 3 — Page 3: Profile

- **Access Control:** Authenticated (`participant`, `volunteer`, `admin`)
- **Endpoints:** `GET /api/v1/users/me`, `PATCH /api/v1/users/me`, `GET /api/v1/teams/my-team`, `PATCH /api/v1/teams/:teamId`

```text
Implement the Page 3 (`users` and `teams` profile modules) backend for HACKUTSAV27:

Endpoints (Authenticated: `participant`, `volunteer`, `admin`):
- `GET /api/v1/users/me`
- `PATCH /api/v1/users/me`
- `GET /api/v1/teams/my-team`
- `PATCH /api/v1/teams/:teamId`

Requirements:
1. `GET /users/me`: return `user_id`, `role`, `first_name`, `last_name`, `email`, `contact_number`, `college_name`, `address`, and `created_at`.
2. `PATCH /users/me`: allow updating only `first_name`, `last_name`, `contact_number`, `college_name`, and `address`. Explicitly reject/ignore changes to `email` or `role`.
3. `GET /teams/my-team`: fetch the user's team (either as `team_leader_id` or accepted `team_members`) along with full roster member details and invite statuses.
4. `PATCH /teams/:teamId`: verify `req.user.user_id === team.team_leader_id` (`403` otherwise) before updating `domain_theme` or `project_name`. Check `payments` for that `team_id` and lock roster/team configuration edits (`409` or `403`) if a payment is already `verified`.
```
