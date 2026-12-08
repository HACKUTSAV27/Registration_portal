# Prompt 4 — Page 4: Event Details & Highlights

- **Access Control:** Public (Unauthenticated)
- **Endpoints:** `GET /api/v1/event/details`, `GET /api/v1/meal-slots`

```text
Implement the Page 4 (`event` module — Details & Highlights) backend for HACKUTSAV27:

Endpoints (Public, unauthenticated):
- `GET /api/v1/event/details`
- `GET /api/v1/meal-slots`

Requirements:
1. `GET /event/details`: check Redis key `cache:event:details`; on miss, query `event_content` for structured JSON sections (`timetable`, `venue`, `prizes`, `domains`, `sponsors`, `goodies`) and cache the assembled response in Redis.
2. `GET /meal-slots`: query `meal_slots` ordered by `meal_date ASC, window_start ASC` returning `meal_slot_id`, `meal_type`, `meal_date`, `window_start`, and `window_end`.
3. Expose a shared `invalidateEventCaches()` helper (deleting `cache:event:home`, `cache:event:details`, and `cache:event:about`) so Admin updates refresh cached public data immediately.
```
