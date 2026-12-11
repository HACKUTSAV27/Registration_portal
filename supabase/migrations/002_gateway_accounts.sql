-- ============================================================================
-- HACKUTSAV '27 — Portal Entry Gateway & Google/Gmail Sign-In Migration
-- Run this in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Create gateway_accounts table for Portal Entry Gateway (local + Google OAuth)
CREATE TABLE IF NOT EXISTS gateway_accounts (
  gateway_id SERIAL PRIMARY KEY,
  gateway_code TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  provider TEXT NOT NULL DEFAULT 'local' CHECK (provider IN ('local', 'google')),
  google_sub TEXT UNIQUE,
  password_hash TEXT,
  accepted_terms_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gateway_accounts_email ON gateway_accounts(email);
CREATE INDEX IF NOT EXISTS idx_gateway_accounts_google_sub ON gateway_accounts(google_sub);

ALTER TABLE gateway_accounts ENABLE ROW LEVEL SECURITY;

-- 2. Allow 'gateway' role in user_sessions
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.user_sessions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.user_sessions DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE user_sessions
  ADD CONSTRAINT user_sessions_role_check
  CHECK (role IN ('participant', 'volunteer', 'admin', 'gateway'));

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
