# Prompt 1 — Page 1: Home / Landing (Includes Disclaimer)

- **Access Control:** Public (Unauthenticated)
- **Endpoints:** `GET /api/v1/event/home`

```text
Implement the Page 1 (`event` module — Home/Landing) backend for HACKUTSAV27:

Endpoint:
- `GET /api/v1/event/home` (Public, unauthenticated)

Requirements:
1. Check Redis key `cache:event:home` (TTL: 5 minutes).
2. On cache miss, query `event_content` for event start timestamp, title/branding metadata, registration open/close flags, and campus rules/disclaimer sections, then populate the Redis cache.
3. Always compute and attach the current `server_utc_time` at response time alongside `event_start_time` so the frontend countdown timer stays synchronized regardless of client clock drift.
4. Validate response shape and return `200 OK`.
```
