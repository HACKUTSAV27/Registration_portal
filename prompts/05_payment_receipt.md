# Prompt 5 — Page 5: Payment / Receipt

- **Access Control:** Authenticated (`participant` — Team Leader only)
- **Endpoints:** `POST /api/v1/payments`, `GET /api/v1/payments/my-team`

```text
Implement the Page 5 (`payments` module) backend for HACKUTSAV27:

Endpoints (Authenticated: `participant` — Team Leader only):
- `POST /api/v1/payments`
- `GET /api/v1/payments/my-team`
- Optional: `POST /api/v1/payments/upload-url` (pre-signed S3/R2/Supabase Storage upload URL for receipt screenshots)

Requirements:
1. Enforce Redis rate limiting on `POST /api/v1/payments`: max 5 submissions per hour per team.
2. Verify the authenticated user is the `team_leader_id` of the target team (`403` otherwise) and verify there are no unresolved pending invites blocking roster finalization.
3. Validate `payer_name`, `upi_or_transaction_id`, `utr_number`, `amount`, `member_count`, `payment_date`, and optional `receipt_storage_key`.
4. Insert into `payments` with `verification_status = 'pending'`. Catch PostgreSQL unique constraint violations on `utr_number` and return `409 Conflict` ("Duplicate UTR number").
5. `GET /payments/my-team`: return the team's payment submissions and current verification summary (`not_submitted`, `pending`, `verified`, `rejected`).
```
