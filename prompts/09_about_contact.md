# Prompt 9 — Page 9: About / Contact

- **Access Control:** Public (Unauthenticated)
- **Endpoints:** `GET /api/v1/event/about`, `POST /api/v1/contact`

```text
Implement the Page 9 (`event` about & `contact` module) backend for HACKUTSAV27:

Endpoints (Public, unauthenticated):
- `GET /api/v1/event/about`
- `POST /api/v1/contact`

Requirements:
1. `GET /event/about`: check Redis key `cache:event:about`; on miss, fetch organizer background, college links, and official contact channels from `event_content` and cache in Redis (invalidated by `invalidateEventCaches()`).
2. `POST /contact`:
   - Enforce strict Redis IP rate limiting: max 3 submissions per hour per IP (`429 Too Many Requests` on exceed).
   - Validate `name`, `email`, `subject`, and `message` (length bounds + email format).
   - Persist inquiry in `contact_messages` (with `ip_address`) and optionally trigger an async email notification hook to the organizer inbox.
```
