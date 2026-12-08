# Prompt 6 — Page 6: Ticket

- **Access Control:** Authenticated (`participant`)
- **Endpoints:** `GET /api/v1/tickets/me`

```text
Implement the Page 6 (`tickets` module) backend for HACKUTSAV27:

Endpoint (Authenticated: `participant`):
- `GET /api/v1/tickets/me`

Requirements:
1. Query `tickets` where `user_id = req.user.user_id`, joined with user and team summary info.
2. If no ticket row exists yet, query the user's team latest payment in `payments` and return a structured status response with `ticket: null` and `payment_status` (`not_submitted` | `pending` | `rejected` | `verified`).
3. If a ticket exists:
   - Build a canonical QR payload `{ user_id, team_id, unique_code }` and sign it using `HMAC-SHA256` with a server-side secret (`QR_SIGNING_SECRET`), returning `{ payload, signature, qr_token }`.
   - `LEFT JOIN` `meal_slots` with `meal_redemptions` (filtered by `user_id = req.user.user_id`) and compute each slot's status using current server time: `redeemed` (if redemption row exists, include `redeemed_at`), `expired` (if current date/time is past `meal_date + window_end`), or `available`.
```
