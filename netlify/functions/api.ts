import express, { type NextFunction, type Request, type Response } from "express";
import serverless from "serverless-http";
import crypto from "node:crypto";
import { getDatabase } from "@netlify/database";
import { formatInTimeZone } from "date-fns-tz";

type AuthUser = { id: number; username: string; displayName: string; role: "superuser" | "educator"; trialExpiresAt?: string | null; profilePicture?: string | null };
type AuthedRequest = Request & { authUser?: AuthUser };

const app = express();
const router = express.Router();
app.use(express.json({ limit: "5mb" }));

const pool = () => getDatabase().pool;
const tokenHash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const hashPassword = (password: string) => {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
};
const verifyPassword = (password: string, stored: string) => {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const scheduleSelect = `id, course_code AS "courseCode", course_name AS "courseName", day_of_week AS "dayOfWeek",
  start_time AS "startTime", end_time AS "endTime", timezone, lat, lng, campus_name AS "campusName",
  allowed_ips AS "allowedIPs", is_manual_open AS "isManualOpen", manual_expiry AS "manualExpiry"`;
const recordSelect = `id, student_id AS "studentId", full_name AS "fullName", course_code AS "courseCode",
  session_date AS "sessionDate", timestamp, timezone_used AS "timezoneUsed", ip_address AS "ipAddress",
  lat, lng, signature, is_flagged AS "isFlagged", flag_reason AS "flagReason", is_late AS "isLate", late_minutes AS "lateMinutes"`;

async function getSessionUser(req: Request): Promise<AuthUser | null> {
  const token = String(req.headers["x-auth-token"] || req.headers["x-admin-password"] || "");
  if (!token) return null;
  const result = await pool().query(`SELECT u.id, u.username, u.display_name AS "displayName", u.role,
      u.trial_expires_at AS "trialExpiresAt", u.profile_picture AS "profilePicture"
    FROM auth_sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.is_active = TRUE
      AND (u.role = 'superuser' OR u.trial_expires_at IS NULL OR u.trial_expires_at > NOW())`, [tokenHash(token)]);
  return result.rows[0] || null;
}

async function adminAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const user = await getSessionUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required" });
    req.authUser = user;
    next();
  } catch (error) { next(error); }
}

async function superuserAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  await adminAuth(req, res, () => {
    if (req.authUser?.role !== "superuser") return res.status(403).json({ error: "Superuser access required" });
    next();
  });
}

async function allowedCourses(req: AuthedRequest): Promise<string[] | null> {
  if (req.authUser?.role === "superuser") return null;
  const result = await pool().query("SELECT course_code FROM educator_courses WHERE user_id = $1 ORDER BY course_code", [req.authUser?.id]);
  return result.rows.map(row => row.course_code);
}

async function canAccessCourse(req: AuthedRequest, code: string) {
  const courses = await allowedCourses(req);
  return courses === null || courses.includes(code);
}

async function includeLecturers(schedules: any[]) {
  if (!schedules.length) return schedules;
  const result = await pool().query(`SELECT ec.course_code, STRING_AGG(u.display_name, ', ' ORDER BY u.display_name) AS lecturer_names
    FROM educator_courses ec JOIN users u ON u.id = ec.user_id WHERE u.is_active = TRUE GROUP BY ec.course_code`);
  const names = new Map(result.rows.map(row => [row.course_code, row.lecturer_names]));
  return schedules.map(schedule => ({ ...schedule, lecturerNames: names.get(schedule.courseCode) || "Lecturer to be assigned" }));
}

router.get("/license/status", (_req, res) => res.json({ active: true, status: "cloud-demo", licenseId: "EZATTENDANCE-CLOUD-DEMO", licenseType: "cloud-demo", daysRemaining: null }));
router.post("/license/activate", (_req, res) => res.json({ active: true, status: "cloud-demo", licenseId: "EZATTENDANCE-CLOUD-DEMO", licenseType: "cloud-demo", daysRemaining: null }));
router.get("/config", (req, res) => res.json({ appName: "EzAttendance Cloud", appUrl: `${req.protocol}://${req.get("host")}`, database: "Netlify Database (PostgreSQL)" }));

router.get("/auth/google/start", async (req, res, next) => {
  try {
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    if (!clientId) return res.status(503).send("Google educator sign-up is being configured. Please use the trial account or license form for now.");
    const state = crypto.randomBytes(32).toString("base64url");
    await pool().query("DELETE FROM oauth_states WHERE expires_at <= NOW()");
    await pool().query("INSERT INTO oauth_states (state_hash, expires_at) VALUES ($1, NOW() + INTERVAL '10 minutes')", [tokenHash(state)]);
    const origin = `${req.headers["x-forwarded-proto"] || "https"}://${req.headers["x-forwarded-host"] || req.get("host")}`;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${origin}/api/auth/google/callback`,
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account"
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  } catch (error) { next(error); }
});

router.get("/auth/google/callback", async (req, res, next) => {
  try {
    const code = String(req.query.code || "");
    const state = String(req.query.state || "");
    if (!code || !state || req.query.error) return res.redirect("/?view=admin&google_error=cancelled");
    const stateResult = await pool().query("DELETE FROM oauth_states WHERE state_hash = $1 AND expires_at > NOW() RETURNING state_hash", [tokenHash(state)]);
    if (!stateResult.rowCount) return res.status(400).send("Google sign-in request expired. Please return to EzAttendance and try again.");
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    if (!clientId || !clientSecret) return res.status(503).send("Google educator sign-up is not configured.");
    const origin = `${req.headers["x-forwarded-proto"] || "https"}://${req.headers["x-forwarded-host"] || req.get("host")}`;
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, grant_type: "authorization_code", redirect_uri: `${origin}/api/auth/google/callback` })
    });
    const tokens: any = await tokenResponse.json();
    if (!tokenResponse.ok || !tokens.access_token) return res.status(401).send("Google sign-in could not be completed.");
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    const profile: any = await profileResponse.json();
    if (!profileResponse.ok || !profile.sub || !profile.email || !profile.email_verified) return res.status(401).send("A verified Google email address is required.");
    const client = await pool().connect();
    let userRow: any;
    try {
      await client.query("BEGIN");
      const existing = await client.query("SELECT id, role, trial_expires_at FROM users WHERE google_sub = $1 OR LOWER(username) = LOWER($2) ORDER BY google_sub NULLS LAST LIMIT 1", [profile.sub, profile.email]);
      if (existing.rows[0]) {
        const trialExpiry = existing.rows[0].trial_expires_at || (existing.rows[0].role === "educator" ? new Date(Date.now() + 90 * 86400000) : null);
        const updated = await client.query(`UPDATE users SET google_sub=$1, display_name=$2, profile_picture=$3, signup_source='google', trial_expires_at=$4, is_active=TRUE WHERE id=$5 RETURNING id,username,display_name AS "displayName",role,trial_expires_at AS "trialExpiresAt",profile_picture AS "profilePicture"`, [profile.sub, profile.name || profile.email, profile.picture || null, trialExpiry, existing.rows[0].id]);
        userRow = updated.rows[0];
      } else {
        const created = await client.query(`INSERT INTO users(username,display_name,password_hash,role,google_sub,profile_picture,trial_expires_at,signup_source) VALUES($1,$2,$3,'educator',$4,$5,NOW()+INTERVAL '90 days','google') RETURNING id,username,display_name AS "displayName",role,trial_expires_at AS "trialExpiresAt",profile_picture AS "profilePicture"`, [profile.email, profile.name || profile.email, hashPassword(crypto.randomBytes(32).toString("hex")), profile.sub, profile.picture || null]);
        userRow = created.rows[0];
      }
      const sessionToken = crypto.randomBytes(32).toString("hex");
      await client.query("INSERT INTO auth_sessions (token_hash,user_id,expires_at) VALUES ($1,$2,NOW()+INTERVAL '12 hours')", [tokenHash(sessionToken), userRow.id]);
      await client.query("UPDATE users SET last_login_at=NOW() WHERE id=$1", [userRow.id]);
      await client.query("COMMIT");
      return res.redirect(`/?view=admin#google_token=${encodeURIComponent(sessionToken)}`);
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  } catch (error) { next(error); }
});

router.post("/auth/login", async (req, res, next) => {
  try {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "");
    const result = await pool().query(`SELECT id, username, display_name AS "displayName", password_hash, role,
      trial_expires_at AS "trialExpiresAt", profile_picture AS "profilePicture"
      FROM users WHERE LOWER(username) = LOWER($1) AND is_active = TRUE
      AND (role = 'superuser' OR trial_expires_at IS NULL OR trial_expires_at > NOW())`, [username]);
    const row = result.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) return res.status(401).json({ error: "Invalid username or password" });
    const token = crypto.randomBytes(32).toString("hex");
    await pool().query("DELETE FROM auth_sessions WHERE expires_at <= NOW()");
    await pool().query("INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '12 hours')", [tokenHash(token), row.id]);
    await pool().query("UPDATE users SET last_login_at = NOW() WHERE id = $1", [row.id]);
    const user: AuthUser = { id: Number(row.id), username: row.username, displayName: row.displayName, role: row.role, trialExpiresAt: row.trialExpiresAt, profilePicture: row.profilePicture };
    res.json({ token, user });
  } catch (error) { next(error); }
});

router.post("/auth/logout", async (req, res, next) => {
  try {
    const token = String(req.headers["x-auth-token"] || req.headers["x-admin-password"] || "");
    if (token) await pool().query("DELETE FROM auth_sessions WHERE token_hash = $1", [tokenHash(token)]);
    res.json({ success: true });
  } catch (error) { next(error); }
});

router.get("/auth/me", adminAuth, async (req: AuthedRequest, res) => res.json({ user: req.authUser, assignedCourses: await allowedCourses(req) }));

router.get("/schedules", async (_req, res, next) => {
  try { const r = await pool().query(`SELECT ${scheduleSelect} FROM course_schedules ORDER BY course_code`); res.json(await includeLecturers(r.rows)); }
  catch (error) { next(error); }
});

router.get("/active-sessions", async (_req, res, next) => {
  try {
    const now = new Date();
    const r = await pool().query(`SELECT ${scheduleSelect} FROM course_schedules`);
    const active = r.rows.filter(s => s.isManualOpen && s.manualExpiry && new Date(s.manualExpiry) > now ||
      formatInTimeZone(now, s.timezone, "EEEE") === s.dayOfWeek && formatInTimeZone(now, s.timezone, "HH:mm") >= s.startTime && formatInTimeZone(now, s.timezone, "HH:mm") <= s.endTime);
    res.json(await includeLecturers(active));
  } catch (error) { next(error); }
});

router.get("/students", async (_req, res, next) => {
  try { const r = await pool().query(`SELECT DISTINCT student_id AS "studentId", full_name AS "fullName" FROM attendance_records ORDER BY student_id`); res.json(r.rows); }
  catch (error) { next(error); }
});

router.post("/attendance", async (req, res, next) => {
  try {
    const { studentId, fullName, courseCode, lat = 0, lng = 0, signature = "" } = req.body;
    if (!studentId || !fullName || !courseCode) return res.status(400).json({ error: "Student ID, full name, and course are required" });
    const s = (await pool().query(`SELECT ${scheduleSelect} FROM course_schedules WHERE course_code = $1 LIMIT 1`, [courseCode])).rows[0];
    if (!s) return res.status(400).json({ error: "Invalid course code" });
    const now = new Date();
    const isManual = s.isManualOpen && s.manualExpiry && new Date(s.manualExpiry) > now;
    const localTime = formatInTimeZone(now, s.timezone, "HH:mm");
    const localDay = formatInTimeZone(now, s.timezone, "EEEE");
    const sessionDate = formatInTimeZone(now, s.timezone, "yyyy-MM-dd");
    if (!isManual && (localDay !== s.dayOfWeek || localTime < s.startTime || localTime > s.endTime)) return res.status(400).json({ error: "No active session for this course" });
    const [sh, sm] = s.startTime.split(":").map(Number); const [nh, nm] = localTime.split(":").map(Number);
    const lateMinutes = isManual ? 0 : Math.max(0, nh * 60 + nm - (sh * 60 + sm));
    const ipAddress = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
    const recent = await pool().query("SELECT COUNT(*)::int AS count FROM attendance_records WHERE ip_address = $1 AND timestamp > NOW() - INTERVAL '30 seconds'", [ipAddress]);
    const flagged = recent.rows[0].count > 0;
    await pool().query(`INSERT INTO attendance_records
      (student_id, full_name, course_code, session_date, timestamp, timezone_used, ip_address, lat, lng, signature, is_flagged, flag_reason, is_late, late_minutes)
      VALUES ($1,$2,$3,$4,NOW(),$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [studentId, fullName, courseCode, sessionDate, s.timezone, ipAddress, lat, lng, signature, flagged, flagged ? "Suspicious IP cluster detected." : "", lateMinutes > 0, lateMinutes]);
    const count = await pool().query("SELECT COUNT(*)::int AS count FROM attendance_records WHERE student_id = $1 AND is_late = TRUE", [studentId]);
    res.json({ success: true, isFlagged: flagged, flagReason: flagged ? "Suspicious IP cluster detected." : "", isLate: lateMinutes > 0, lateMinutes, totalLates: count.rows[0].count });
  } catch (error: any) {
    if (error?.code === "23505") return res.status(400).json({ error: "Already clocked in for this session" });
    next(error);
  }
});

router.get("/attendance-list", async (req, res, next) => {
  try {
    const { courseCode, sessionDate } = req.query;
    if (!courseCode || !sessionDate) return res.status(400).json({ error: "Missing parameters" });
    const r = await pool().query(`SELECT full_name AS "fullName", timestamp, is_late AS "isLate" FROM attendance_records WHERE course_code = $1 AND session_date = $2 ORDER BY timestamp DESC`, [courseCode, sessionDate]);
    res.json(r.rows);
  } catch (error) { next(error); }
});

router.get("/admin/schedules", adminAuth, async (req: AuthedRequest, res, next) => {
  try {
    const courses = await allowedCourses(req);
    const r = courses === null ? await pool().query(`SELECT ${scheduleSelect} FROM course_schedules ORDER BY course_code`)
      : await pool().query(`SELECT ${scheduleSelect} FROM course_schedules WHERE course_code = ANY($1::text[]) ORDER BY course_code`, [courses]);
    res.json(await includeLecturers(r.rows));
  } catch (error) { next(error); }
});

router.post("/admin/schedules", adminAuth, async (req: AuthedRequest, res, next) => {
  try {
    const { courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName } = req.body;
    if (![courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName].every(v => typeof v === "string" && v.trim())) return res.status(400).json({ error: "All course schedule fields are required" });
    if (startTime >= endTime) return res.status(400).json({ error: "End time must be after start time" });
    const code = courseCode.trim().toUpperCase();
    const r = await pool().query(`INSERT INTO course_schedules (course_code,course_name,day_of_week,start_time,end_time,timezone,campus_name) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [code, courseName.trim(), dayOfWeek, startTime, endTime, timezone, campusName.trim()]);
    if (req.authUser?.role === "educator") await pool().query("INSERT INTO educator_courses (user_id,course_code) VALUES ($1,$2) ON CONFLICT DO NOTHING", [req.authUser.id, code]);
    res.status(201).json({ success: true, id: r.rows[0].id });
  } catch (error) { next(error); }
});

router.post("/admin/schedules/bulk", adminAuth, async (req: AuthedRequest, res, next) => {
  try {
    const schedules = Array.isArray(req.body.schedules) ? req.body.schedules.slice(0, 250) : [];
    if (!schedules.length) return res.status(400).json({ error: "No course schedules were supplied" });
    const errors: any[] = []; let imported = 0; let skipped = 0;
    for (let index = 0; index < schedules.length; index++) {
      const s = schedules[index]; const code = String(s.courseCode || "").trim().toUpperCase();
      if (!code || !s.courseName || !s.dayOfWeek || !s.startTime || !s.endTime || !s.campusName) { errors.push({ row: index + 1, error: "Required fields are missing" }); continue; }
      const exists = await pool().query("SELECT id FROM course_schedules WHERE course_code=$1 AND day_of_week=$2 AND start_time=$3 AND end_time=$4", [code,s.dayOfWeek,s.startTime,s.endTime]);
      if (exists.rowCount) { skipped++; continue; }
      await pool().query(`INSERT INTO course_schedules (course_code,course_name,day_of_week,start_time,end_time,timezone,campus_name) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [code,String(s.courseName).trim(),s.dayOfWeek,s.startTime,s.endTime,s.timezone || "Australia/Adelaide",String(s.campusName).trim()]);
      if (req.authUser?.role === "educator") await pool().query("INSERT INTO educator_courses (user_id,course_code) VALUES ($1,$2) ON CONFLICT DO NOTHING", [req.authUser.id, code]);
      imported++;
    }
    res.status(201).json({ success: true, imported, skipped, rejected: errors.length, errors });
  } catch (error) { next(error); }
});

router.put("/admin/schedules/:id", adminAuth, async (req: AuthedRequest, res, next) => {
  try {
    const current = (await pool().query("SELECT course_code FROM course_schedules WHERE id=$1", [req.params.id])).rows[0];
    if (!current) return res.status(404).json({ error: "Course schedule not found" });
    if (!await canAccessCourse(req, current.course_code)) return res.status(403).json({ error: "This course is not assigned to you" });
    const { courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName } = req.body; const code = String(courseCode).trim().toUpperCase();
    const client = await pool().connect();
    try { await client.query("BEGIN"); await client.query(`UPDATE course_schedules SET course_code=$1,course_name=$2,day_of_week=$3,start_time=$4,end_time=$5,timezone=$6,campus_name=$7 WHERE id=$8`, [code,courseName,dayOfWeek,startTime,endTime,timezone,campusName,req.params.id]); if (code !== current.course_code) { await client.query("UPDATE attendance_records SET course_code=$1 WHERE course_code=$2",[code,current.course_code]); await client.query("UPDATE educator_courses SET course_code=$1 WHERE course_code=$2",[code,current.course_code]); } await client.query("COMMIT"); } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
    res.json({ success: true });
  } catch (error) { next(error); }
});

router.delete("/admin/schedules/:id", adminAuth, async (req: AuthedRequest, res, next) => {
  try { const s=(await pool().query("SELECT course_code FROM course_schedules WHERE id=$1",[req.params.id])).rows[0]; if(!s)return res.status(404).json({error:"Course schedule not found"}); if(!await canAccessCourse(req,s.course_code))return res.status(403).json({error:"This course is not assigned to you"}); await pool().query("DELETE FROM course_schedules WHERE id=$1",[req.params.id]); await pool().query("DELETE FROM educator_courses WHERE course_code=$1",[s.course_code]); res.json({success:true,preservedAttendanceRecords:true}); }
  catch(error){next(error);}
});

router.post("/admin/toggle-session", adminAuth, async (req: AuthedRequest, res, next) => {
  try { const {courseCode,isOpen,durationMinutes=120}=req.body; if(!await canAccessCourse(req,courseCode))return res.status(403).json({error:"This course is not assigned to you"}); const expiry=isOpen?new Date(Date.now()+Number(durationMinutes)*60000).toISOString():null; await pool().query("UPDATE course_schedules SET is_manual_open=$1,manual_expiry=$2 WHERE course_code=$3",[!!isOpen,expiry,courseCode]); res.json({success:true,expiry}); }
  catch(error){next(error);}
});

router.get("/admin/records", adminAuth, async (req: AuthedRequest, res, next) => {
  try { const courses=await allowedCourses(req); const limit=Math.min(Number(req.query.limit)||500,1000); const last=req.query.lastTimestamp || null; const r=await pool().query(`SELECT ${recordSelect} FROM attendance_records WHERE ($1::text[] IS NULL OR course_code=ANY($1::text[])) AND ($2::timestamptz IS NULL OR timestamp<$2) ORDER BY timestamp DESC LIMIT $3`,[courses,last,limit]); res.json(r.rows); }
  catch(error){next(error);}
});

router.get("/admin/stats", adminAuth, async (req: AuthedRequest, res, next) => {
  try { const courses=await allowedCourses(req); const r=await pool().query(`SELECT COUNT(*)::int total, COUNT(*) FILTER(WHERE is_flagged)::int flagged, COUNT(*) FILTER(WHERE is_late)::int late FROM attendance_records WHERE ($1::text[] IS NULL OR course_code=ANY($1::text[]))`,[courses]); const by=await pool().query(`SELECT course_code AS "courseCode",COUNT(*)::int count FROM attendance_records WHERE ($1::text[] IS NULL OR course_code=ANY($1::text[])) GROUP BY course_code ORDER BY course_code`,[courses]); res.json({...r.rows[0],byCourse:by.rows}); }
  catch(error){next(error);}
});

router.post("/admin/manual-checkin", adminAuth, async (req: AuthedRequest,res,next)=>{try{const {studentId,fullName,courseCode,sessionDate,timestamp,isLate,lateMinutes,flagReason}=req.body;if(!await canAccessCourse(req,courseCode))return res.status(403).json({error:"This course is not assigned to you"});await pool().query(`INSERT INTO attendance_records(student_id,full_name,course_code,session_date,timestamp,timezone_used,ip_address,signature,is_flagged,flag_reason,is_late,late_minutes) VALUES($1,$2,$3,$4,$5,'Australia/Adelaide','Manual Admin Entry','ADMIN_MANUAL_ENTRY',$6,$7,$8,$9)`,[studentId,fullName,courseCode,sessionDate||new Date().toISOString().slice(0,10),timestamp||new Date(),!!flagReason,flagReason||"",!!isLate,lateMinutes||0]);res.json({success:true});}catch(error){next(error);}});
router.post("/admin/update-record", adminAuth, async(req:AuthedRequest,res,next)=>{try{const {id,isFlagged,flagReason,isLate}=req.body;const r=await pool().query("SELECT course_code FROM attendance_records WHERE id=$1",[id]);if(!r.rows[0])return res.status(404).json({error:"Attendance record not found"});if(!await canAccessCourse(req,r.rows[0].course_code))return res.status(403).json({error:"This course is not assigned to you"});await pool().query("UPDATE attendance_records SET is_flagged=$1,flag_reason=$2,is_late=$3 WHERE id=$4",[!!isFlagged,flagReason||"",!!isLate,id]);res.json({success:true});}catch(error){next(error);}});
router.delete("/admin/records/:id", adminAuth, async(req:AuthedRequest,res,next)=>{try{const r=await pool().query("SELECT course_code FROM attendance_records WHERE id=$1",[req.params.id]);if(!r.rows[0])return res.status(404).json({error:"Attendance record not found"});if(!await canAccessCourse(req,r.rows[0].course_code))return res.status(403).json({error:"This course is not assigned to you"});await pool().query("DELETE FROM attendance_records WHERE id=$1",[req.params.id]);res.json({success:true});}catch(error){next(error);}});

router.get("/superuser/educators", superuserAuth, async(_req,res,next)=>{try{const r=await pool().query(`SELECT u.id,u.username,u.display_name AS "displayName",u.is_active AS "isActive",u.last_login_at AS "lastLoginAt",u.created_at AS "createdAt",COALESCE(ARRAY_AGG(ec.course_code) FILTER(WHERE ec.course_code IS NOT NULL),'{}') AS "assignedCourses" FROM users u LEFT JOIN educator_courses ec ON ec.user_id=u.id WHERE u.role='educator' GROUP BY u.id ORDER BY u.display_name`);res.json(r.rows);}catch(error){next(error);}});
router.post("/superuser/educators", superuserAuth, async(req,res,next)=>{const client=await pool().connect();try{const {username,displayName,password,assignedCourses=[]}=req.body;if(!username||!displayName||String(password).length<8)return res.status(400).json({error:"Username, display name, and a password of at least 8 characters are required"});await client.query("BEGIN");const r=await client.query("INSERT INTO users(username,display_name,password_hash,role) VALUES($1,$2,$3,'educator') RETURNING id",[username.trim(),displayName.trim(),hashPassword(password)]);for(const code of assignedCourses)await client.query("INSERT INTO educator_courses(user_id,course_code) VALUES($1,$2) ON CONFLICT DO NOTHING",[r.rows[0].id,String(code)]);await client.query("COMMIT");res.status(201).json({success:true,id:r.rows[0].id});}catch(error:any){await client.query("ROLLBACK");if(error?.code==='23505')return res.status(409).json({error:"Username already exists"});next(error);}finally{client.release();}});
router.put("/superuser/educators/:id", superuserAuth, async(req,res,next)=>{const client=await pool().connect();try{const {username,displayName,password,isActive,assignedCourses=[]}=req.body;await client.query("BEGIN");if(password)await client.query("UPDATE users SET username=$1,display_name=$2,is_active=$3,password_hash=$4 WHERE id=$5 AND role='educator'",[username,displayName,!!isActive,hashPassword(password),req.params.id]);else await client.query("UPDATE users SET username=$1,display_name=$2,is_active=$3 WHERE id=$4 AND role='educator'",[username,displayName,!!isActive,req.params.id]);await client.query("DELETE FROM educator_courses WHERE user_id=$1",[req.params.id]);for(const code of assignedCourses)await client.query("INSERT INTO educator_courses(user_id,course_code) VALUES($1,$2) ON CONFLICT DO NOTHING",[req.params.id,String(code)]);await client.query("COMMIT");res.json({success:true});}catch(error){await client.query("ROLLBACK");next(error);}finally{client.release();}});
router.delete("/superuser/educators/:id", superuserAuth, async(req,res,next)=>{try{const r=await pool().query("DELETE FROM users WHERE id=$1 AND role='educator' RETURNING id",[req.params.id]);if(!r.rowCount)return res.status(404).json({error:"Educator not found"});res.json({success:true});}catch(error){next(error);}});

const graphResponse = (records:any[],schedules:any[])=>{const nodes:any[]=[];const links:any[]=[];const ids=new Set<string>();const add=(id:string,name:string,type:string,extra:any={})=>{if(!ids.has(id)){nodes.push({id,name,type,val:type==='course'?3:1.5,...extra});ids.add(id);}};for(const s of schedules){add(`course-${s.courseCode}`,`${s.courseCode}: ${s.courseName}`,'course');add(`campus-${s.campusName}`,s.campusName,'campus');links.push({source:`course-${s.courseCode}`,target:`campus-${s.campusName}`,type:'LOCATED_AT'});}for(const r of records){const session=`session-${r.courseCode}-${r.sessionDate}`;add(`student-${r.studentId}`,r.fullName,'student',{studentId:r.studentId});add(session,r.sessionDate,'date',{date:r.sessionDate});links.push({source:`student-${r.studentId}`,target:session,type:'ATTENDED_ON'},{source:session,target:`course-${r.courseCode}`,type:'PART_OF'});}return{nodes,links};};
router.get("/admin/graph-data",adminAuth,async(req:AuthedRequest,res,next)=>{try{const courses=await allowedCourses(req);const records=(await pool().query(`SELECT ${recordSelect} FROM attendance_records WHERE ($1::text[] IS NULL OR course_code=ANY($1::text[]))`,[courses])).rows;const schedules=(await pool().query(`SELECT ${scheduleSelect} FROM course_schedules WHERE ($1::text[] IS NULL OR course_code=ANY($1::text[]))`,[courses])).rows;res.json(graphResponse(records,schedules));}catch(error){next(error);}});
router.get("/session-graph",async(req,res,next)=>{try{const {courseCode,sessionDate}=req.query;const records=(await pool().query(`SELECT ${recordSelect} FROM attendance_records WHERE course_code=$1 AND session_date=$2`,[courseCode,sessionDate])).rows;const schedules=(await pool().query(`SELECT ${scheduleSelect} FROM course_schedules WHERE course_code=$1`,[courseCode])).rows;res.json(graphResponse(records,schedules));}catch(error){next(error);}});
router.get("/admin/db-check",superuserAuth,async(_req,res,next)=>{try{const r=await pool().query("SELECT COUNT(*)::int count FROM attendance_records");res.json({postgres:"connected",database:"Netlify Database",counts:{records:r.rows[0].count}});}catch(error){next(error);}});
router.get("/admin/firestore-history",superuserAuth,(_req,res)=>res.json({count:0,records:[],message:"Cloud edition uses Netlify Database"}));
router.post("/admin/db-sync",superuserAuth,(_req,res)=>res.json({success:true,message:"Cloud database is already persistent"}));
router.post("/admin/migrate-from-firestore",superuserAuth,(_req,res)=>res.status(501).json({error:"Firestore migration is available in the local migration workflow"}));

app.use("/api", router);
app.use((error: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error("EzAttendance cloud API error", error);
  res.status(500).json({ error: "Cloud service request failed" });
});

export const handler = serverless(app);
