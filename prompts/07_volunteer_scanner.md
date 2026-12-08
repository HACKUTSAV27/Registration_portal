# Prompt 7 — Page 7: Volunteer Page (Entry & Food Scanner)

- **Access Control:** Authenticated (`volunteer`, `admin`)
- **Endpoints:** `POST /api/v1/checkin/inspect`, `POST /api/v1/checkin/entry`, `POST /api/v1/checkin/meal`

```text
Implement the Page 7 (`checkin` module) backend for HACKUTSAV27:

Endpoints (Authenticated: `volunteer`, `admin`):
- `POST /api/v1/checkin/inspect`
- `POST /api/v1/checkin/entry`
- `POST /api/v1/checkin/meal`

Requirements:
1. Rate limit `/api/v1/checkin/*` via Redis to 120 requests per minute per volunteer account (`req.user.user_id`).
2. Extract a shared `verifyQRToken(qr_token)` helper that verifies the `HMAC-SHA256` signature using constant-time comparison (`crypto.timingSafeEqual`) and queries `tickets` by `unique_code` + `user_id` (`400`/`401` on invalid/forged QR).
3. `POST /checkin/inspect`: returns participant info, team name, `entry_status`, `checked_in_at`, and meal redemption summary without mutating state.
4. `POST /checkin/entry`: inside a transaction (`SELECT ... FOR UPDATE`), if `entry_status = 'not_checked_in'`, update `entry_status = 'checked_in'` and set `checked_in_at = CURRENT_TIMESTAMP`. If already `checked_in`, return a non-destructive warning response with the original `checked_in_at` timestamp.
5. `POST /checkin/meal`:
   - Determine the active `meal_slot_id` (validated against current server time or volunteer-selected active slot).
   - Verify `ticket.entry_status === 'checked_in'` (`400`/`403` if not checked in at campus gate).
   - Insert into `meal_redemptions (user_id, meal_slot_id, scanned_by_volunteer_id)`.
   - Catch unique violation on `(user_id, meal_slot_id)` and return `409 Conflict` including the existing `redeemed_at` timestamp (making repeated/offline-synced scans idempotent and safe).
```
