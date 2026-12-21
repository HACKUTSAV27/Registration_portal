-- Migration 005: Tighten event_name spacing before '27

UPDATE event_config
SET event_name = 'HACKUTSAV''27'
WHERE id = 1 AND event_name = 'HACKUTSAV ''27';
