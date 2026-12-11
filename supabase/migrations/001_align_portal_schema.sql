-- ============================================================================
-- HACKUTSAV '27 — Supabase Schema Alignment Migration
-- Run this in the Supabase Dashboard -> SQL Editor
-- Safely extends the 8 base tables from schema.sql and adds supporting tables
-- for the Participant, Volunteer (HACKCREW), and Admin portals.
-- ============================================================================

-- 1. Extend users table for auth, participant profile, and volunteer metadata
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS participant_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS username TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS display_role TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS branch TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS academic_year TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS github_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS linkedin_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS portfolio_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS t_shirt_size TEXT NOT NULL DEFAULT 'L',
  ADD COLUMN IF NOT EXISTS dietary_preference TEXT NOT NULL DEFAULT 'Veg',
  ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS check_in_status TEXT NOT NULL DEFAULT 'Not Checked In',
  ADD COLUMN IF NOT EXISTS shift TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS zone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS avatar_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS avatar_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS has_custom_avatar BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Extend teams table for team codes, project metadata, and bay/mentor assignment
ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS team_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS project_summary TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS repo_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS registration_status TEXT NOT NULL DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS table_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mentor_assigned TEXT NOT NULL DEFAULT 'Pending Assignment',
  ADD COLUMN IF NOT EXISTS max_members INT NOT NULL DEFAULT 4;

-- 3. Extend team_members table
ALTER TABLE team_members
  ADD COLUMN IF NOT EXISTS member_code TEXT,
  ADD COLUMN IF NOT EXISTS member_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS member_role TEXT NOT NULL DEFAULT 'Core Developer',
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS college TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS branch TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_leader BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Extend payments table and relax verification_status check to include failed/refunded
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS payment_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS participant_id INT REFERENCES users(user_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS method TEXT NOT NULL DEFAULT 'UPI Instant Transfer',
  ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS verified_by_admin_id INT REFERENCES users(user_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_by_label TEXT NOT NULL DEFAULT 'Pending Verification';

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.payments'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%verification_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.payments DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE payments
  ADD CONSTRAINT payments_verification_status_check
  CHECK (verification_status IN ('pending', 'verified', 'rejected', 'failed', 'refunded'));

-- 5. Extend tickets table
ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS pass_type TEXT NOT NULL DEFAULT 'FULL ACCESS // 24-HR HACKER PASS',
  ADD COLUMN IF NOT EXISTS seat_zone TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS qr_payload TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS registration_status TEXT NOT NULL DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS gate_pass_pin TEXT NOT NULL DEFAULT '0000',
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.tickets'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%entry_status%'
  LOOP
    EXECUTE format('ALTER TABLE public.tickets DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE tickets
  ADD CONSTRAINT tickets_entry_status_check
  CHECK (entry_status IN ('pending', 'not_checked_in', 'pre_verified', 'checked_in', 'revoked'));

-- 6. Extend meal_slots table
ALTER TABLE meal_slots
  ADD COLUMN IF NOT EXISTS slot_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS day_label TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS time_label TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS venue TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS menu JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 7. Extend auth_login_logs table
ALTER TABLE auth_login_logs
  ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45);

-- 8. Server-backed cookie sessions
CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('participant', 'volunteer', 'admin')),
  subject_id TEXT NOT NULL,
  user_id INT REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);

-- 9. Payment audit trail
CREATE TABLE IF NOT EXISTS payment_audit_logs (
  audit_id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  audit_code TEXT UNIQUE,
  payment_id INT REFERENCES payments(payment_id) ON DELETE CASCADE,
  payment_code TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  admin_username TEXT NOT NULL,
  evidence_note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Event configuration (singleton row id = 1)
CREATE TABLE IF NOT EXISTS event_config (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  timezone TEXT NOT NULL,
  registration_open_iso TEXT NOT NULL,
  registration_close_iso TEXT NOT NULL,
  hackathon_start_iso TEXT NOT NULL,
  prize_highlight TEXT NOT NULL,
  venue TEXT NOT NULL,
  upi_id TEXT NOT NULL DEFAULT 'hackutsav27@okaxis',
  fee_per_team INT NOT NULL DEFAULT 800,
  organizers JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Shared server-authoritative event timer & audit history
CREATE TABLE IF NOT EXISTS event_timer (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  duration_seconds INT NOT NULL DEFAULT 162000,
  remaining_seconds INT NOT NULL DEFAULT 162000,
  remaining_seconds_at_update INT NOT NULL DEFAULT 162000,
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'paused', 'completed')),
  started_at TIMESTAMPTZ,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT 'SYSTEM BOOTSTRAP'
);

CREATE TABLE IF NOT EXISTS timer_audit_logs (
  id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  audit_code TEXT,
  action TEXT NOT NULL,
  admin_username TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Event schedule + per-user bookmarks
CREATE TABLE IF NOT EXISTS event_schedule (
  id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  schedule_code TEXT UNIQUE NOT NULL,
  day_label TEXT NOT NULL,
  date_label TEXT NOT NULL,
  time_label TEXT NOT NULL,
  end_time TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  venue TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Coding',
  progress TEXT NOT NULL DEFAULT 'upcoming' CHECK (progress IN ('completed', 'upcoming', 'next')),
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_schedule_bookmarks (
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  schedule_id INT NOT NULL REFERENCES event_schedule(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, schedule_id)
);

-- 13. Per-user meal slot preferences (opt-in/out)
CREATE TABLE IF NOT EXISTS user_meal_preferences (
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  meal_slot_id INT NOT NULL REFERENCES meal_slots(meal_slot_id) ON DELETE CASCADE,
  confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (user_id, meal_slot_id)
);

-- 14. Announcements + per-user read tracking
CREATE TABLE IF NOT EXISTS announcements (
  id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  ann_code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  author TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('critical', 'normal', 'update')),
  category TEXT NOT NULL DEFAULT 'COMMAND',
  display_timestamp TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_announcement_reads (
  user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  announcement_id INT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, announcement_id)
);

-- 15. Contact tickets & participant requests
CREATE TABLE IF NOT EXISTS contact_messages (
  id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  ticket_code TEXT UNIQUE NOT NULL,
  user_id INT REFERENCES users(user_id) ON DELETE SET NULL,
  participant_code TEXT,
  sender_name TEXT,
  team_name TEXT,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Responded', 'Resolved')),
  reply TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS participant_requests (
  id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  request_code TEXT UNIQUE NOT NULL,
  user_id INT REFERENCES users(user_id) ON DELETE SET NULL,
  participant_code TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  team_id INT REFERENCES teams(team_id) ON DELETE SET NULL,
  team_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General Request',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Under Review', 'Resolved', 'Rejected')),
  admin_note TEXT,
  submitted_at_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Lock down public PostgREST access via RLS (Express backend uses SUPABASE_SECRET_KEY)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_login_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_timer ENABLE ROW LEVEL SECURITY;
ALTER TABLE timer_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_schedule_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_meal_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_announcement_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE participant_requests ENABLE ROW LEVEL SECURITY;

-- Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
