CREATE TABLE IF NOT EXISTS course_schedules (
  id BIGSERIAL PRIMARY KEY,
  course_code TEXT NOT NULL,
  course_name TEXT NOT NULL,
  day_of_week TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  timezone TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL DEFAULT 0,
  lng DOUBLE PRECISION NOT NULL DEFAULT 0,
  campus_name TEXT NOT NULL,
  allowed_ips TEXT,
  is_manual_open BOOLEAN NOT NULL DEFAULT FALSE,
  manual_expiry TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id BIGSERIAL PRIMARY KEY,
  student_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  course_code TEXT NOT NULL,
  session_date TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  timezone_used TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  lat DOUBLE PRECISION DEFAULT 0,
  lng DOUBLE PRECISION DEFAULT 0,
  signature TEXT,
  is_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  flag_reason TEXT DEFAULT '',
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  UNIQUE (student_id, course_code, session_date)
);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('superuser', 'educator')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));

CREATE TABLE IF NOT EXISTS educator_courses (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL,
  PRIMARY KEY (user_id, course_code)
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS license_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  license_id TEXT NOT NULL,
  license_type TEXT NOT NULL,
  activated_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attendance_course_date ON attendance_records(course_code, session_date);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_timestamp ON attendance_records(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_schedules_course ON course_schedules(course_code);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);

INSERT INTO users (username, display_name, password_hash, role)
SELECT 'admin@ezattendance', 'EzAttendance Superuser', 'a4380b279d6113f3de0f16bfde701261:c45e74fa08e6847a36c6d106301412985bd6aaeb93171a1dabd0a3fe6dcc0519a1cb5869689b9b74e175a15458a04aa1aee4491eb639210fcbcf3c63769122ec', 'superuser'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'superuser');

INSERT INTO users (username, display_name, password_hash, role)
SELECT 'educator@ezattendance', 'Demo Educator', '97d2c51e4e01d15237b7a8aae58893ea:51a76e01a432fbe6bc1e179a2d3cb0e4df583b9fd2dca0d85a367760c4a68fa631dc8674dc61ec2d5b2e01ac01df8952eddc862b1592094e7448d584970074a3', 'educator'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE LOWER(username) = 'educator@ezattendance');

INSERT INTO course_schedules (course_code, course_name, day_of_week, start_time, end_time, timezone, campus_name, is_manual_open, manual_expiry)
SELECT 'DEMO101', 'EzAttendance Cloud Trial Class', 'Sunday', '00:00', '23:59', 'Australia/Adelaide', 'Cloud Demo Campus', TRUE, '2099-12-31T23:59:59Z'
WHERE NOT EXISTS (SELECT 1 FROM course_schedules WHERE course_code = 'DEMO101');

INSERT INTO educator_courses (user_id, course_code)
SELECT id, 'DEMO101' FROM users WHERE LOWER(username) = 'educator@ezattendance'
ON CONFLICT DO NOTHING;

INSERT INTO license_state (id, license_id, license_type, activated_at, expires_at)
VALUES (1, 'EZATTENDANCE-CLOUD-DEMO', 'cloud-demo', NOW(), '2099-12-31T23:59:59Z')
ON CONFLICT (id) DO NOTHING;
