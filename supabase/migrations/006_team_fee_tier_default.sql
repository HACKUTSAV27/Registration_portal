-- Migration 006: Base per-member fee INR 500 (4-member bundle fee INR 1,600 computed dynamically)

UPDATE event_config
SET fee_per_team = 500
WHERE id = 1;
