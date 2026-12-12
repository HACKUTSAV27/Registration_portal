-- ============================================================================
-- HACKUTSAV '27 — Drop t_shirt_size and dietary_preference from users table
-- Run this in Supabase Dashboard -> SQL Editor
-- ============================================================================

ALTER TABLE users
  DROP COLUMN IF EXISTS t_shirt_size,
  DROP COLUMN IF EXISTS dietary_preference;
