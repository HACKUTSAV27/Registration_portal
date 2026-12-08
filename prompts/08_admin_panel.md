# Prompt 8 — Page 8: Admin Page

- **Access Control:** Authenticated (`admin` only)
- **Endpoints:** `GET /api/v1/admin/overview`, `GET /api/v1/admin/payments?status=pending`, `PATCH /api/v1/admin/payments/:paymentId/verify`, `GET /api/v1/admin/teams`, `PATCH /api/v1/admin/users/:userId/role`, `PUT /api/v1/admin/event-content/:key`, `GET /api/v1/admin/export/participants.csv`

```text
Implement the Page 8 (`admin` module) backend for HACKUTSAV27:

Endpoints (Authenticated: `admin` role only via `requireRole(['admin'])`):
- `GET /api/v1/admin/overview`
- `GET /api/v1/admin/payments?status=pending`
- `PATCH /api/v1/admin/payments/:paymentId/verify`
- `GET /api/v1/admin/teams`
- `PATCH /api/v1/admin/users/:userId/role`
- `PUT /api/v1/admin/event-content/:key`
- `GET /api/v1/admin/export/participants.csv`

Requirements:
1. Extract a reusable `TicketProvisioningService.issueTicketsForTeam(tx, teamId, paymentId)` method (so a future payment gateway webhook can reuse it).
2. `PATCH /admin/payments/:paymentId/verify`: validate action (`verified` | `rejected`). In a single PostgreSQL transaction:
   - Lock the payment row (`FOR UPDATE`), update `verification_status` and `verified_by_admin_id = req.user.user_id`.
   - If `verified`, fetch the team leader (`teams.team_leader_id`) and all accepted `team_members` (`invite_status = 'accepted'`), generate cryptographically random `unique_code` values, and insert one row per participant into `tickets` (`ON CONFLICT (user_id) DO NOTHING`).
   - Record an admin audit log entry.
3. `GET /admin/overview`: return aggregated counts for total teams, payments grouped by `verification_status`, checked-in vs total ticketed participants, and redemption counts per `meal_slot`.
4. `PATCH /admin/users/:userId/role`: allow promoting/demoting roles (`participant`, `volunteer`, `admin`), preventing an admin from removing their own `admin` role, and logging the change.
5. `PUT /admin/event-content/:key`: upsert JSONB payload into `event_content` with `updated_by = req.user.user_id` and call `invalidateEventCaches()`.
6. `GET /admin/export/participants.csv`: stream a properly escaped CSV (`Content-Type: text/csv`) of participants, teams, payment status, ticket codes, and check-in status.
```
