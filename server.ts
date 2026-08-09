import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import { formatInTimeZone, toDate } from "date-fns-tz";
import admin from "firebase-admin";

import fs from "fs";
import os from "os";
import crypto from "crypto";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { format, getDay } from "date-fns";

// Initialize Firebase Admin
if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });
    console.log("Firebase Admin initialized successfully");
  } catch (error) {
    console.error("Firebase Admin initialization failed:", error);
  }
}

// Disable Firestore permanently to prioritize SQLite stability
let firestore = null;
let isFirestoreDisabled = true;

function checkFirestore() {
  return null; // Always return null to force SQLite usage
}

function handleFirestoreError(error: any) {
  console.error("Firestore error (ignored):", error);
}

const databaseFileName = "ezattendance.db";
let dbPath = process.env.DATABASE_PATH || (process.env.NODE_ENV === "production"
  ? path.join("/data", databaseFileName)
  : path.join(__dirname, databaseFileName));

// Ensure directory exists or fallback to /tmp in production
if (process.env.NODE_ENV === "production") {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch (err) {
    console.warn("Failed to use /data directory, falling back to /tmp:", err);
    dbPath = path.join("/tmp", databaseFileName);
  }
}

const legacyDbPath = process.env.NODE_ENV === "production"
  ? path.join(path.dirname(dbPath), "attendance_v4.db")
  : path.join(__dirname, "attendance_v4.db");
if (!fs.existsSync(dbPath) && fs.existsSync(legacyDbPath)) {
  fs.copyFileSync(legacyDbPath, dbPath);
  console.log(`Migrated legacy attendance database to ${dbPath}`);
}

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");
const licensePublicKey = fs.readFileSync(path.join(__dirname, "config", "license-public.pem"), "utf8");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS courseSchedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    courseCode TEXT NOT NULL,
    courseName TEXT NOT NULL,
    dayOfWeek TEXT NOT NULL,
    startTime TEXT NOT NULL,
    endTime TEXT NOT NULL,
    timezone TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    campusName TEXT NOT NULL,
    allowedIPs TEXT,
    isManualOpen INTEGER DEFAULT 0,
    manualExpiry DATETIME
  );

  CREATE TABLE IF NOT EXISTS attendanceRecords (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    studentId TEXT NOT NULL,
    fullName TEXT NOT NULL,
    courseCode TEXT NOT NULL,
    sessionDate TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    timezoneUsed TEXT NOT NULL,
    ipAddress TEXT NOT NULL,
    lat REAL,
    lng REAL,
    signature TEXT,
    isFlagged INTEGER DEFAULT 0,
    flagReason TEXT,
    isLate INTEGER DEFAULT 0,
    lateMinutes INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    displayName TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('superuser', 'educator')),
    isActive INTEGER NOT NULL DEFAULT 1,
    lastLoginAt DATETIME,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS educatorCourses (
    userId INTEGER NOT NULL,
    courseCode TEXT NOT NULL,
    PRIMARY KEY (userId, courseCode),
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS licenseState (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    licenseId TEXT NOT NULL,
    licenseType TEXT NOT NULL,
    activatedAt DATETIME NOT NULL,
    expiresAt DATETIME NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_attendance_course_date
    ON attendanceRecords(courseCode, sessionDate);
  CREATE INDEX IF NOT EXISTS idx_attendance_student
    ON attendanceRecords(studentId);
  CREATE INDEX IF NOT EXISTS idx_schedules_course
    ON courseSchedules(courseCode);

  -- Migration for existing databases
  PRAGMA table_info(attendanceRecords);
`);

// Check if columns exist and add them if missing
const columns = db.prepare("PRAGMA table_info(attendanceRecords)").all() as any[];
const columnNames = columns.map(c => c.name);

if (!columnNames.includes('isLate')) {
  db.exec("ALTER TABLE attendanceRecords ADD COLUMN isLate INTEGER DEFAULT 0");
}
if (!columnNames.includes('lateMinutes')) {
  db.exec("ALTER TABLE attendanceRecords ADD COLUMN lateMinutes INTEGER DEFAULT 0");
}

const hashPassword = (password: string) => {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
};

const verifyPassword = (password: string, stored: string) => {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const superuserUsername = process.env.SUPERUSER_USERNAME || "admin@ezattendance";
const superuserPassword = process.env.SUPERUSER_PASSWORD || "admin@123!!";
const existingSuperuser = db.prepare("SELECT id FROM users WHERE role = 'superuser' LIMIT 1").get();
if (!existingSuperuser) {
  db.prepare("INSERT INTO users (username, displayName, passwordHash, role) VALUES (?, ?, ?, 'superuser')")
    .run(superuserUsername, "EzAttendance Superuser", hashPassword(superuserPassword));
  console.log(`Created initial EzAttendance superuser: ${superuserUsername}`);
}

// Seed Schedules
const seedData = [
  ["IPP221", "IT Professional Practice", "Monday", "18:30", "21:30", "Australia/Adelaide", 0, 0, "Adelaide Campus"],
  ["ATW306", "Work Integrated Learning", "Monday", "15:00", "18:00", "Australia/Adelaide", 0, 0, "Adelaide Campus"],
  ["SIA322", "Smart Industry Application", "Tuesday", "18:00", "21:00", "Australia/Adelaide", 0, 0, "Adelaide Campus"],
  ["DIT100", "Introduction to IT", "Wednesday", "13:30", "17:30", "Australia/Perth", 0, 0, "Perth Campus"],
  ["DIT102", "IT Systems", "Thursday", "08:30", "12:30", "Australia/Perth", 0, 0, "Perth Campus"],
  ["ISYS1006", "Information Systems", "Friday", "08:30", "10:30", "Australia/Perth", 0, 0, "Perth Campus"],
  ["DATA2001", "Data Science", "Friday", "10:30", "12:30", "Australia/Perth", 0, 0, "Perth Campus"],
  ["PROG2007", "Programming", "Friday", "13:00", "15:00", "Australia/Perth", 0, 0, "Perth Campus"],
  ["COMP1001", "Data Communications and Networks", "Friday", "08:30", "10:30", "Australia/Perth", 0, 0, "Perth Campus"],
  ["COMP1002", "Foundations of Computing", "Friday", "10:30", "12:30", "Australia/Perth", 0, 0, "Perth Campus"],
  ["COMP1006", "Foundations of Computing", "Friday", "12:30", "14:30", "Australia/Perth", 0, 0, "Perth Campus"],
  ["COMP1007", "COMP1007", "Friday", "11:00", "13:00", "Australia/Perth", 0, 0, "Perth Campus"],
  ["ISYS6001", "ISYS6001", "Friday", "09:00", "11:00", "Australia/Perth", 0, 0, "Perth Campus"],
  ["PBT205", "PBT205", "Monday", "08:00", "11:00", "Australia/Adelaide", 0, 0, "Adelaide Campus"],
];

const insert = db.prepare(`
  INSERT INTO courseSchedules (courseCode, courseName, dayOfWeek, startTime, endTime, timezone, lat, lng, campusName)
  SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
  WHERE NOT EXISTS (SELECT 1 FROM courseSchedules WHERE courseCode = ?)
`);

// Sample courses are opt-in so a cleared production database stays empty.
if (process.env.SEED_SAMPLE_COURSES === "true") {
  seedData.forEach(row => {
    insert.run(...row, row[0]);
  });
}

if (process.env.DEMO_MODE === "true") {
  const demoUsername = process.env.DEMO_EDUCATOR_USERNAME || "educator@ezattendance";
  const demoPassword = process.env.DEMO_EDUCATOR_PASSWORD || "educator@123!!";
  let demoEducator = db.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").get(demoUsername) as any;
  if (!demoEducator) {
    const result = db.prepare("INSERT INTO users (username, displayName, passwordHash, role) VALUES (?, ?, ?, 'educator')")
      .run(demoUsername, "Demo Educator", hashPassword(demoPassword));
    demoEducator = { id: Number(result.lastInsertRowid) };
  }
  const demoCode = "DEMO101";
  db.prepare(`INSERT INTO courseSchedules (courseCode, courseName, dayOfWeek, startTime, endTime, timezone, lat, lng, campusName)
    SELECT ?, ?, ?, ?, ?, ?, 0, 0, ? WHERE NOT EXISTS (SELECT 1 FROM courseSchedules WHERE courseCode = ?)`)
    .run(demoCode, "EzAttendance Trial Class", formatInTimeZone(new Date(), "Australia/Perth", "EEEE"), "00:00", "23:59", "Australia/Perth", "Demo Campus", demoCode);
  db.prepare("INSERT OR IGNORE INTO educatorCourses (userId, courseCode) VALUES (?, ?)").run(demoEducator.id, demoCode);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  type AuthUser = { id: number; username: string; displayName: string; role: "superuser" | "educator" };
  const sessions = new Map<string, { user: AuthUser; expiresAt: number }>();

  const PORT = Number(process.env.PORT) || 3000;

  const getLanAddress = () => {
    const interfaces = Object.entries(os.networkInterfaces()).sort(([left], [right]) => {
      const virtualPattern = /vethernet|virtual|vmware|virtualbox|loopback|docker|wsl/i;
      const preferredPattern = /wi-?fi|wlan|ethernet/i;
      const score = (name: string) => (virtualPattern.test(name) ? 10 : 0) - (preferredPattern.test(name) ? 2 : 0);
      return score(left) - score(right);
    });
    for (const [, addresses] of interfaces) {
      for (const address of addresses || []) {
        if (address.family === "IPv4" && !address.internal && !address.address.startsWith("169.254.")) {
          return address.address;
        }
      }
    }
    return "localhost";
  };

  const getAppUrl = (req: express.Request) => {
    const forwardedHost = req.headers["x-forwarded-host"];
    const requestHost = String(Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost || req.headers.host || "");
    const hostname = requestHost.split(":")[0];
    const isLoopback = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
    if (requestHost && !isLoopback) {
      const forwardedProto = req.headers["x-forwarded-proto"];
      return `${Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto || req.protocol}://${requestHost}`;
    }
    if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
    return `http://${getLanAddress()}:${PORT}`;
  };

  // Run migration in background to avoid blocking server startup
  (async () => {
    const fs = checkFirestore();
    if (fs) {
      try {
        console.log("Checking Firestore for migration...");
        // Use limit(1) to check if empty instead of fetching all documents
        const schedulesSnapshot = await fs.collection("courseSchedules").limit(1).get();
        if (schedulesSnapshot.empty) {
          console.log("Seeding Firestore courseSchedules from SQLite...");
          const schedules = db.prepare("SELECT * FROM courseSchedules").all() as any[];
          for (const s of schedules) {
            const { id, ...data } = s;
            await fs.collection("courseSchedules").add(data);
          }
        }

        const recordsSnapshot = await fs.collection("attendanceRecords").limit(1).get();
        if (recordsSnapshot.empty) {
          console.log("Migrating SQLite attendanceRecords to Firestore...");
          const records = db.prepare("SELECT * FROM attendanceRecords").all() as any[];
          for (const r of records) {
            const { id, ...data } = r;
            await fs.collection("attendanceRecords").add(data);
          }
        }
        console.log("Firestore migration check complete.");
      } catch (error) {
        handleFirestoreError(error);
      }
    }
  })();

  const createSession = (user: AuthUser) => {
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { user, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
    return token;
  };

  const getLicenseStatus = () => {
    const state = db.prepare("SELECT * FROM licenseState WHERE id = 1").get() as any;
    if (!state) return { active: false, status: "not_activated", trialDays: 90 };
    const expiresAt = new Date(state.expiresAt);
    const remainingMs = expiresAt.getTime() - Date.now();
    const active = remainingMs > 0;
    return {
      active,
      status: active ? "trial" : "expired",
      licenseId: state.licenseId,
      licenseType: state.licenseType,
      activatedAt: state.activatedAt,
      expiresAt: state.expiresAt,
      daysRemaining: Math.max(0, Math.ceil(remainingMs / 86400000))
    };
  };

  app.get("/api/license/status", (_req, res) => res.json(getLicenseStatus()));

  app.post("/api/license/activate", (req, res) => {
    const key = String(req.body.licenseKey || "").trim();
    const [payloadPart, signaturePart] = key.split(".");
    if (!payloadPart || !signaturePart) return res.status(400).json({ error: "Invalid license key format" });
    try {
      const valid = crypto.verify(null, Buffer.from(payloadPart), licensePublicKey, Buffer.from(signaturePart, "base64url"));
      if (!valid) return res.status(400).json({ error: "License key signature is invalid" });
      const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
      if (payload.v !== 1 || payload.type !== "evaluation" || !Number.isInteger(payload.days) || payload.days < 1 || payload.days > 90 || !payload.id) {
        return res.status(400).json({ error: "Unsupported license key" });
      }
      const existing = db.prepare("SELECT licenseId FROM licenseState WHERE id = 1").get() as any;
      if (existing && existing.licenseId !== payload.id) return res.status(409).json({ error: "This installation has already been activated with another license" });
      if (!existing) {
        const activatedAt = new Date();
        const expiresAt = new Date(activatedAt.getTime() + payload.days * 86400000);
        db.prepare("INSERT INTO licenseState (id, licenseId, licenseType, activatedAt, expiresAt) VALUES (1, ?, ?, ?, ?)")
          .run(payload.id, payload.type, activatedAt.toISOString(), expiresAt.toISOString());
      }
      res.json(getLicenseStatus());
    } catch {
      res.status(400).json({ error: "License key could not be verified" });
    }
  });

  const requireLicense = (_req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!getLicenseStatus().active) return res.status(402).json({ error: "EzAttendance requires an active evaluation or commercial license", license: getLicenseStatus() });
    next();
  };

  const getSessionUser = (req: express.Request) => {
    const token = String(req.headers["x-auth-token"] || req.headers["x-admin-password"] || "");
    const session = sessions.get(token);
    if (!session || session.expiresAt <= Date.now()) {
      if (session) sessions.delete(token);
      return null;
    }
    return session.user;
  };

  app.post("/api/auth/login", requireLicense, (req, res) => {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "");
    const row = db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE AND isActive = 1").get(username) as any;
    if (!row || !verifyPassword(password, row.passwordHash)) return res.status(401).json({ error: "Invalid username or password" });
    const user: AuthUser = { id: row.id, username: row.username, displayName: row.displayName, role: row.role };
    const token = createSession(user);
    db.prepare("UPDATE users SET lastLoginAt = CURRENT_TIMESTAMP WHERE id = ?").run(row.id);
    res.json({ token, user });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = String(req.headers["x-auth-token"] || req.headers["x-admin-password"] || "");
    sessions.delete(token);
    res.json({ success: true });
  });

  // Role-based admin authentication
  const adminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!getLicenseStatus().active) return res.status(402).json({ error: "Active EzAttendance license required", license: getLicenseStatus() });
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: "Authentication required" });
    (req as any).authUser = user;
    next();
  };

  const superuserAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    adminAuth(req, res, () => {
      if ((req as any).authUser.role !== "superuser") return res.status(403).json({ error: "Superuser access required" });
      next();
    });
  };

  const allowedCourses = (req: express.Request): string[] | null => {
    const user = (req as any).authUser as AuthUser;
    if (user.role === "superuser") return null;
    return (db.prepare("SELECT courseCode FROM educatorCourses WHERE userId = ? ORDER BY courseCode").all(user.id) as any[]).map(row => row.courseCode);
  };

  const canAccessCourse = (req: express.Request, courseCode: string) => {
    const courses = allowedCourses(req);
    return courses === null || courses.includes(courseCode);
  };

  const includeLecturers = (schedules: any[]) => {
    const lecturerRows = db.prepare(`
      SELECT ec.courseCode, GROUP_CONCAT(u.displayName, ', ') AS lecturerNames
      FROM educatorCourses ec
      JOIN users u ON u.id = ec.userId
      WHERE u.isActive = 1
      GROUP BY ec.courseCode
    `).all() as any[];
    const lecturersByCourse = new Map(lecturerRows.map(row => [row.courseCode, row.lecturerNames]));
    return schedules.map(schedule => ({
      ...schedule,
      lecturerNames: lecturersByCourse.get(schedule.courseCode) || "Lecturer to be assigned"
    }));
  };

  // API Routes
  app.get("/api/config", (req, res) => {
    res.json({
      appName: "EzAttendance",
      appUrl: getAppUrl(req),
      database: path.basename(dbPath)
    });
  });

  app.get("/api/auth/me", adminAuth, (req, res) => {
    const user = (req as any).authUser as AuthUser;
    res.json({ user, assignedCourses: allowedCourses(req) });
  });

  app.get("/api/superuser/educators", superuserAuth, (_req, res) => {
    const educators = db.prepare(`
      SELECT u.id, u.username, u.displayName, u.isActive, u.lastLoginAt, u.createdAt,
             GROUP_CONCAT(ec.courseCode) AS assignedCourseCodes
      FROM users u LEFT JOIN educatorCourses ec ON ec.userId = u.id
      WHERE u.role = 'educator'
      GROUP BY u.id ORDER BY u.displayName
    `).all() as any[];
    res.json(educators.map(user => ({
      ...user,
      assignedCourses: user.assignedCourseCodes ? user.assignedCourseCodes.split(",") : []
    })));
  });

  app.post("/api/superuser/educators", superuserAuth, (req, res) => {
    const { username, displayName, password, assignedCourses = [] } = req.body;
    if (!username?.trim() || !displayName?.trim() || typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ error: "Username, display name, and a password of at least 8 characters are required" });
    }
    try {
      const create = db.transaction(() => {
        const result = db.prepare("INSERT INTO users (username, displayName, passwordHash, role) VALUES (?, ?, ?, 'educator')")
          .run(username.trim(), displayName.trim(), hashPassword(password));
        const assign = db.prepare("INSERT OR IGNORE INTO educatorCourses (userId, courseCode) VALUES (?, ?)");
        for (const code of assignedCourses) assign.run(result.lastInsertRowid, String(code));
        return result.lastInsertRowid;
      });
      res.status(201).json({ success: true, id: create() });
    } catch (error: any) {
      res.status(409).json({ error: error.code === "SQLITE_CONSTRAINT_UNIQUE" ? "Username already exists" : error.message });
    }
  });

  app.put("/api/superuser/educators/:id", superuserAuth, (req, res) => {
    const id = Number(req.params.id);
    const { username, displayName, password, isActive, assignedCourses = [] } = req.body;
    const educator = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'educator'").get(id);
    if (!educator) return res.status(404).json({ error: "Educator not found" });
    if (!username?.trim() || !displayName?.trim()) return res.status(400).json({ error: "Username and display name are required" });
    if (password && String(password).length < 8) return res.status(400).json({ error: "New password must contain at least 8 characters" });
    try {
      db.transaction(() => {
        if (password) {
          db.prepare("UPDATE users SET username = ?, displayName = ?, isActive = ?, passwordHash = ? WHERE id = ?")
            .run(username.trim(), displayName.trim(), isActive ? 1 : 0, hashPassword(password), id);
        } else {
          db.prepare("UPDATE users SET username = ?, displayName = ?, isActive = ? WHERE id = ?")
            .run(username.trim(), displayName.trim(), isActive ? 1 : 0, id);
        }
        db.prepare("DELETE FROM educatorCourses WHERE userId = ?").run(id);
        const assign = db.prepare("INSERT INTO educatorCourses (userId, courseCode) VALUES (?, ?)");
        for (const code of assignedCourses) assign.run(id, String(code));
      })();
      res.json({ success: true });
    } catch (error: any) {
      res.status(409).json({ error: error.code === "SQLITE_CONSTRAINT_UNIQUE" ? "Username already exists" : error.message });
    }
  });

  app.delete("/api/superuser/educators/:id", superuserAuth, (req, res) => {
    const result = db.prepare("DELETE FROM users WHERE id = ? AND role = 'educator'").run(Number(req.params.id));
    if (!result.changes) return res.status(404).json({ error: "Educator not found" });
    res.json({ success: true });
  });

  app.get("/api/admin/db-check", superuserAuth, async (req, res) => {
    const status = {
      sqlite: "connected",
      firestore: "disconnected",
      firestoreError: null as string | null,
      counts: {
        sqliteRecords: 0,
        firestoreRecords: 0
      }
    };

    try {
      const sqliteCount = db.prepare("SELECT COUNT(*) as count FROM attendanceRecords").get() as any;
      status.counts.sqliteRecords = sqliteCount.count;
    } catch (e: any) {
      console.error(e);
    }

    const fs = checkFirestore();
    if (fs) {
      try {
        const countSnapshot = await fs.collection("attendanceRecords").count().get();
        status.firestore = "connected";
        status.counts.firestoreRecords = countSnapshot.data().count;
      } catch (e: any) {
        status.firestore = "error";
        status.firestoreError = e.message;
        handleFirestoreError(e);
      }
    }

    res.json(status);
  });

  app.post("/api/admin/db-sync", superuserAuth, async (req, res) => {
    try {
      if (!admin.apps.length) {
        return res.status(500).json({ error: "Firebase Admin not initialized" });
      }
      
      const fs = admin.firestore();
      console.log("Manual Sync: Migrating SQLite to Firestore...");
      
      // Sync Schedules
      const schedules = db.prepare("SELECT * FROM courseSchedules").all() as any[];
      for (const s of schedules) {
        const { id, ...data } = s;
        const query = await fs.collection("courseSchedules").where("courseCode", "==", s.courseCode).limit(1).get();
        if (query.empty) {
          await fs.collection("courseSchedules").add(data);
        }
      }

      // Sync Records
      const records = db.prepare("SELECT * FROM attendanceRecords").all() as any[];
      let syncedCount = 0;
      for (const r of records) {
        const { id, ...data } = r;
        // Simple check to avoid duplicates: check by studentId, courseCode, and timestamp
        const query = await fs.collection("attendanceRecords")
          .where("studentId", "==", r.studentId)
          .where("courseCode", "==", r.courseCode)
          .where("timestamp", "==", r.timestamp)
          .limit(1)
          .get();
        
        if (query.empty) {
          await fs.collection("attendanceRecords").add(data);
          syncedCount++;
        }
      }

      res.json({ success: true, syncedCount });
    } catch (error: any) {
      console.error("Manual Sync error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Isolated Firestore Check Endpoint
  app.get("/api/admin/firestore-history", superuserAuth, async (req, res) => {
    const { studentId } = req.query;
    
    try {
      // We use admin.firestore() directly here to bypass the global 'firestore = null' 
      // This isolates this function from the main app's SQLite-only logic.
      if (!admin.apps.length) {
        return res.status(500).json({ error: "Firebase Admin not initialized" });
      }
      
      const fs = admin.firestore();
      let query: admin.firestore.Query = fs.collection("attendanceRecords");
      
      if (studentId) {
        query = query.where("studentId", "==", studentId);
      }
      
      const snapshot = await query.orderBy("timestamp", "desc").limit(100).get();
      const records = snapshot.docs.map(doc => ({ 
        id: doc.id, 
        source: 'firestore',
        ...doc.data() 
      }));
      
      res.json({
        count: records.length,
        records
      });
    } catch (error: any) {
      console.error("Isolated Firestore fetch error:", error);
      res.status(500).json({ 
        error: error.message,
        details: "This error usually occurs if the Firestore quota is exhausted."
      });
    }
  });

  // Migration Endpoint: Extract from Firestore to SQLite
  app.post("/api/admin/migrate-from-firestore", superuserAuth, async (req, res) => {
    try {
      if (!admin.apps.length) {
        return res.status(500).json({ error: "Firebase Admin not initialized" });
      }
      
      const fs = admin.firestore();
      const snapshot = await fs.collection("attendanceRecords").get();
      const firestoreRecords = snapshot.docs.map(doc => doc.data());
      
      let migratedCount = 0;
      let skippedCount = 0;

      const checkStmt = db.prepare("SELECT id FROM attendanceRecords WHERE studentId = ? AND courseCode = ? AND timestamp = ?");
      const insertStmt = db.prepare(`
        INSERT INTO attendanceRecords (
          studentId, fullName, courseCode, sessionDate, timestamp, 
          timezoneUsed, ipAddress, lat, lng, signature, 
          isFlagged, flagReason, isLate, lateMinutes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const transaction = db.transaction((records) => {
        for (const r of records) {
          // Check for duplicates based on core fields
          const existing = checkStmt.get(r.studentId, r.courseCode, r.timestamp);
          if (!existing) {
            insertStmt.run(
              r.studentId, r.fullName, r.courseCode, r.sessionDate, r.timestamp,
              r.timezoneUsed, r.ipAddress, r.lat || 0, r.lng || 0, r.signature || '',
              r.isFlagged || 0, r.flagReason || '', r.isLate || 0, r.lateMinutes || 0
            );
            migratedCount++;
          } else {
            skippedCount++;
          }
        }
      });

      transaction(firestoreRecords);

      res.json({ 
        success: true, 
        migratedCount, 
        skippedCount,
        totalFound: firestoreRecords.length 
      });
    } catch (error: any) {
      console.error("Migration error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/schedules", async (req, res) => {
    const fs = checkFirestore();
    if (fs) {
      try {
        const snapshot = await fs.collection("courseSchedules").get();
        const schedules = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        if (schedules.length > 0) return res.json(includeLecturers(schedules));
      } catch (error) {
        handleFirestoreError(error);
      }
    }
    const schedules = db.prepare("SELECT * FROM courseSchedules").all() as any[];
    res.json(includeLecturers(schedules));
  });

  app.post("/api/admin/schedules", adminAuth, async (req, res) => {
    const { courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName } = req.body;

    if (![courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName].every(value => typeof value === "string" && value.trim())) {
      return res.status(400).json({ error: "All course schedule fields are required" });
    }
    if (startTime >= endTime) {
      return res.status(400).json({ error: "End time must be after start time" });
    }

    const newSchedule = {
      courseCode: courseCode.trim().toUpperCase(),
      courseName: courseName.trim(),
      dayOfWeek,
      startTime,
      endTime,
      timezone,
      lat: 0,
      lng: 0,
      campusName,
      allowedIPs: null,
      isManualOpen: 0,
      manualExpiry: null
    };

    const fs = checkFirestore();
    if (fs) {
      try {
        await fs.collection("courseSchedules").add(newSchedule);
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    const insert = db.prepare(`
      INSERT INTO courseSchedules (courseCode, courseName, dayOfWeek, startTime, endTime, timezone, lat, lng, campusName, allowedIPs, isManualOpen, manualExpiry)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = insert.run(
      newSchedule.courseCode, newSchedule.courseName, newSchedule.dayOfWeek,
      newSchedule.startTime, newSchedule.endTime, newSchedule.timezone,
      newSchedule.lat, newSchedule.lng, newSchedule.campusName,
      newSchedule.allowedIPs, newSchedule.isManualOpen, newSchedule.manualExpiry
    );

    const authUser = (req as any).authUser as AuthUser;
    if (authUser.role === "educator") {
      db.prepare("INSERT OR IGNORE INTO educatorCourses (userId, courseCode) VALUES (?, ?)").run(authUser.id, newSchedule.courseCode);
    }
    res.status(201).json({ success: true, id: result.lastInsertRowid });
  });

  app.post("/api/admin/schedules/bulk", adminAuth, (req, res) => {
    const schedules = Array.isArray(req.body.schedules) ? req.body.schedules : [];
    if (!schedules.length) return res.status(400).json({ error: "No course schedules were supplied" });
    if (schedules.length > 250) return res.status(400).json({ error: "A maximum of 250 schedules can be imported at once" });

    const validDays = new Set(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    const errors: Array<{ row: number; error: string }> = [];
    const validRows: any[] = [];

    schedules.forEach((schedule: any, index: number) => {
      const row = index + 1;
      const normalized = {
        courseCode: String(schedule.courseCode || "").trim().toUpperCase(),
        courseName: String(schedule.courseName || "").trim(),
        dayOfWeek: String(schedule.dayOfWeek || "").trim(),
        startTime: String(schedule.startTime || "").trim(),
        endTime: String(schedule.endTime || "").trim(),
        timezone: String(schedule.timezone || "Australia/Perth").trim(),
        campusName: String(schedule.campusName || "").trim()
      };
      if (!normalized.courseCode || !normalized.courseName || !normalized.campusName) errors.push({ row, error: "Course code, course name, and campus are required" });
      else if (!validDays.has(normalized.dayOfWeek)) errors.push({ row, error: "Day must be Monday through Sunday" });
      else if (!timePattern.test(normalized.startTime) || !timePattern.test(normalized.endTime)) errors.push({ row, error: "Times must use 24-hour HH:mm format" });
      else if (normalized.startTime >= normalized.endTime) errors.push({ row, error: "End time must be after start time" });
      else {
        try { new Intl.DateTimeFormat("en-AU", { timeZone: normalized.timezone }).format(); validRows.push(normalized); }
        catch { errors.push({ row, error: "Invalid IANA timezone" }); }
      }
    });

    if (!validRows.length) return res.status(400).json({ error: "No valid schedules to import", errors });

    const authUser = (req as any).authUser as AuthUser;
    const insertSchedule = db.prepare(`
      INSERT INTO courseSchedules (courseCode, courseName, dayOfWeek, startTime, endTime, timezone, lat, lng, campusName, allowedIPs, isManualOpen, manualExpiry)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, NULL, 0, NULL)
    `);
    const findDuplicate = db.prepare("SELECT id FROM courseSchedules WHERE courseCode = ? AND dayOfWeek = ? AND startTime = ? AND endTime = ?");
    const assignCourse = db.prepare("INSERT OR IGNORE INTO educatorCourses (userId, courseCode) VALUES (?, ?)");
    let imported = 0;
    let skipped = 0;
    db.transaction(() => {
      for (const schedule of validRows) {
        if (findDuplicate.get(schedule.courseCode, schedule.dayOfWeek, schedule.startTime, schedule.endTime)) {
          skipped++;
          continue;
        }
        insertSchedule.run(schedule.courseCode, schedule.courseName, schedule.dayOfWeek, schedule.startTime, schedule.endTime, schedule.timezone, schedule.campusName);
        if (authUser.role === "educator") assignCourse.run(authUser.id, schedule.courseCode);
        imported++;
      }
    })();

    res.status(201).json({ success: true, imported, skipped, rejected: errors.length, errors });
  });

  app.get("/api/admin/schedules", adminAuth, (req, res) => {
    const courses = allowedCourses(req);
    if (courses === null) return res.json(includeLecturers(db.prepare("SELECT * FROM courseSchedules ORDER BY courseCode").all() as any[]));
    if (!courses.length) return res.json([]);
    const placeholders = courses.map(() => "?").join(",");
    res.json(includeLecturers(db.prepare(`SELECT * FROM courseSchedules WHERE courseCode IN (${placeholders}) ORDER BY courseCode`).all(...courses) as any[]));
  });

  app.put("/api/admin/schedules/:id", adminAuth, (req, res) => {
    const id = Number(req.params.id);
    const { courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName } = req.body;
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid schedule id" });
    if (![courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName].every(value => typeof value === "string" && value.trim())) {
      return res.status(400).json({ error: "All course schedule fields are required" });
    }
    if (startTime >= endTime) return res.status(400).json({ error: "End time must be after start time" });

    const current = db.prepare("SELECT * FROM courseSchedules WHERE id = ?").get(id) as any;
    if (!current) return res.status(404).json({ error: "Course schedule not found" });
    if (!canAccessCourse(req, current.courseCode)) return res.status(403).json({ error: "This course is not assigned to you" });

    const nextCode = courseCode.trim().toUpperCase();
    const update = db.transaction(() => {
      db.prepare(`UPDATE courseSchedules SET courseCode = ?, courseName = ?, dayOfWeek = ?, startTime = ?, endTime = ?, timezone = ?, campusName = ? WHERE id = ?`)
        .run(nextCode, courseName.trim(), dayOfWeek, startTime, endTime, timezone, campusName.trim(), id);
      if (current.courseCode !== nextCode) {
        db.prepare("UPDATE attendanceRecords SET courseCode = ? WHERE courseCode = ?").run(nextCode, current.courseCode);
        db.prepare("UPDATE educatorCourses SET courseCode = ? WHERE courseCode = ?").run(nextCode, current.courseCode);
      }
    });
    update();
    res.json({ success: true });
  });

  app.delete("/api/admin/schedules/:id", adminAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid schedule id" });
    const schedule = db.prepare("SELECT courseCode FROM courseSchedules WHERE id = ?").get(id) as any;
    if (!schedule) return res.status(404).json({ error: "Course schedule not found" });
    if (!canAccessCourse(req, schedule.courseCode)) return res.status(403).json({ error: "This course is not assigned to you" });
    db.prepare("DELETE FROM courseSchedules WHERE id = ?").run(id);
    db.prepare("DELETE FROM educatorCourses WHERE courseCode = ?").run(schedule.courseCode);
    res.json({ success: true, preservedAttendanceRecords: true });
  });

  app.get("/api/active-sessions", async (req, res) => {
    const now = new Date();
    let schedules: any[] = [];
    
    const fs = checkFirestore();
    if (fs) {
      try {
        const snapshot = await fs.collection("courseSchedules").get();
        schedules = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      } catch (error) {
        handleFirestoreError(error);
      }
    }
    
    if (schedules.length === 0) {
      schedules = db.prepare("SELECT * FROM courseSchedules").all() as any[];
    }
    
    const active = schedules.filter(s => {
      // Check manual override first
      if (s.isManualOpen && s.manualExpiry && new Date(s.manualExpiry) > now) {
        return true;
      }

      const localTimeStr = formatInTimeZone(now, s.timezone, "HH:mm");
      const localDay = formatInTimeZone(now, s.timezone, "EEEE");
      
      return localDay === s.dayOfWeek && 
             localTimeStr >= s.startTime && 
             localTimeStr <= s.endTime;
    });

    res.json(includeLecturers(active));
  });

  app.post("/api/admin/toggle-session", adminAuth, async (req, res) => {
    const { courseCode, isOpen, durationMinutes } = req.body;
    if (!canAccessCourse(req, courseCode)) return res.status(403).json({ error: "This course is not assigned to you" });
    const expiry = isOpen ? new Date(Date.now() + durationMinutes * 60000).toISOString() : null;
    
    const fs = checkFirestore();
    if (fs) {
      try {
        const query = await fs.collection("courseSchedules").where("courseCode", "==", courseCode).limit(1).get();
        if (!query.empty) {
          const docId = query.docs[0].id;
          await fs.collection("courseSchedules").doc(docId).update({
            isManualOpen: isOpen ? 1 : 0,
            manualExpiry: expiry
          });
        }
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    db.prepare("UPDATE courseSchedules SET isManualOpen = ?, manualExpiry = ? WHERE courseCode = ?")
      .run(isOpen ? 1 : 0, expiry, courseCode);
    
    res.json({ success: true, expiry });
  });

  app.get("/api/admin/graph-data", adminAuth, (req, res) => {
    try {
      const courses = allowedCourses(req);
      const placeholders = courses?.map(() => "?").join(",") || "";
      const records = courses === null
        ? db.prepare("SELECT * FROM attendanceRecords ORDER BY timestamp DESC").all() as any[]
        : courses.length ? db.prepare(`SELECT * FROM attendanceRecords WHERE courseCode IN (${placeholders}) ORDER BY timestamp DESC`).all(...courses) as any[] : [];
      const schedules = courses === null
        ? db.prepare("SELECT * FROM courseSchedules").all() as any[]
        : courses.length ? db.prepare(`SELECT * FROM courseSchedules WHERE courseCode IN (${placeholders})`).all(...courses) as any[] : [];

      const nodes: any[] = [];
      const links: any[] = [];
      const nodeIds = new Set();

      const addNode = (id: string, name: string, type: string, metadata: any = {}) => {
        if (!nodeIds.has(id)) {
          nodes.push({ id, name, type, val: type === 'course' ? 3 : 1.5, ...metadata });
          nodeIds.add(id);
        }
      };

      // Add Course and Campus nodes from schedules
      schedules.forEach((s: any) => {
        addNode(`course-${s.courseCode}`, `${s.courseCode}: ${s.courseName}`, 'course');
        addNode(`campus-${s.campusName}`, s.campusName, 'campus');
        links.push({ source: `course-${s.courseCode}`, target: `campus-${s.campusName}`, type: 'LOCATED_AT' });
      });

      // Add Student, Date, and IP nodes from records
      records.forEach((r: any) => {
        const dateStr = r.sessionDate;
        const sessionKey = `session-${r.courseCode}-${dateStr}`;
        const schedule = schedules.find((s: any) => s.courseCode === r.courseCode);
        
        let timeStr = "";
        if (r.timestamp) {
          try {
             if (schedule && schedule.timezone) {
               timeStr = formatInTimeZone(new Date(r.timestamp), schedule.timezone, "HH:mm");
             } else {
               timeStr = format(new Date(r.timestamp), "HH:mm");
             }
          } catch(e) {}
        }
        
        const nodeName = timeStr ? `${r.fullName} (${timeStr})` : r.fullName;

        addNode(`student-${r.studentId}`, nodeName, 'student', { studentId: r.studentId });
        addNode(sessionKey, dateStr, 'date', { date: dateStr });
        
        // Link student to the specific date/session
        links.push({ source: `student-${r.studentId}`, target: sessionKey, type: 'ATTENDED_ON' });
        
        // Link session to the course
        links.push({ source: sessionKey, target: `course-${r.courseCode}`, type: 'PART_OF' });

        if (r.isFlagged) {
          addNode(`ip-${r.ipAddress}`, `IP: ${r.ipAddress}`, 'ip');
          links.push({ source: `student-${r.studentId}`, target: `ip-${r.ipAddress}`, type: 'FLAGGED_IP' });
        }
      });

      res.json({ nodes, links });
    } catch (error: any) {
      console.error("Graph data error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/session-graph", (req, res) => {
    const { courseCode, sessionDate } = req.query;
    if (!courseCode || !sessionDate) {
      return res.status(400).json({ error: "Missing parameters" });
    }

    try {
      const records = db.prepare("SELECT * FROM attendanceRecords WHERE courseCode = ? AND sessionDate = ?").all(courseCode, sessionDate) as any[];
      const schedule = db.prepare("SELECT * FROM courseSchedules WHERE courseCode = ?").get(courseCode) as any;

      const nodes: any[] = [];
      const links: any[] = [];
      const nodeIds = new Set();

      const addNode = (id: string, name: string, type: string, metadata: any = {}) => {
        if (!nodeIds.has(id)) {
          nodes.push({ id, name, type, val: type === 'course' ? 3 : 1.5, ...metadata });
          nodeIds.add(id);
        }
      };

      if (schedule) {
        addNode(`course-${schedule.courseCode}`, `${schedule.courseCode}: ${schedule.courseName}`, 'course');
      }

      const sessionKey = `session-${courseCode}-${sessionDate}`;
      addNode(sessionKey, sessionDate as string, 'date', { date: sessionDate });
      
      if (schedule) {
        links.push({ source: sessionKey, target: `course-${schedule.courseCode}`, type: 'PART_OF' });
      }

      records.forEach((r: any) => {
        let timeStr = "";
        if (r.timestamp) {
          try {
             if (schedule && schedule.timezone) {
               timeStr = formatInTimeZone(new Date(r.timestamp), schedule.timezone, "HH:mm");
             } else {
               timeStr = format(new Date(r.timestamp), "HH:mm");
             }
          } catch(e) {}
        }
        
        const nodeName = timeStr ? `${r.fullName} (${timeStr})` : r.fullName;

        addNode(`student-${r.studentId}`, nodeName, 'student', { studentId: r.studentId });
        links.push({ source: `student-${r.studentId}`, target: sessionKey, type: 'ATTENDED_ON' });
      });

      res.json({ nodes, links });
    } catch (error: any) {
      console.error("Session graph error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/attendance", requireLicense, async (req, res) => {
    const { studentId, fullName, courseCode, lat, lng, signature } = req.body;
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const now = new Date();

    // 1. Validate Session
    let schedule: any = null;
    const fs = checkFirestore();
    if (fs) {
      try {
        const query = await fs.collection("courseSchedules").where("courseCode", "==", courseCode).limit(1).get();
        if (!query.empty) {
          schedule = query.docs[0].data();
        }
      } catch (error) {
        handleFirestoreError(error);
      }
    }
    
    if (!schedule) {
      schedule = db.prepare("SELECT * FROM courseSchedules WHERE courseCode = ?").get(courseCode) as any;
    }
    
    if (!schedule) return res.status(400).json({ error: "Invalid course code" });

    const isManual = schedule.isManualOpen && schedule.manualExpiry && new Date(schedule.manualExpiry) > now;
    const localTimeStr = formatInTimeZone(now, schedule.timezone, "HH:mm");
    const localDay = formatInTimeZone(now, schedule.timezone, "EEEE");
    const sessionDate = formatInTimeZone(now, schedule.timezone, "yyyy-MM-dd");

    if (!isManual) {
      if (localDay !== schedule.dayOfWeek || localTimeStr < schedule.startTime || localTimeStr > schedule.endTime) {
        return res.status(400).json({ error: "No active session for this course" });
      }
    }

    // 2. Check for existing record today
    let existing: any = null;
    if (fs) {
      try {
        const query = await fs.collection("attendanceRecords")
          .where("studentId", "==", studentId)
          .where("courseCode", "==", courseCode)
          .where("sessionDate", "==", sessionDate)
          .limit(1)
          .get();
        if (!query.empty) existing = query.docs[0].data();
      } catch (error) {
        handleFirestoreError(error);
      }
    }
    
    if (!existing) {
      existing = db.prepare("SELECT * FROM attendanceRecords WHERE studentId = ? AND courseCode = ? AND sessionDate = ?")
        .get(studentId, courseCode, sessionDate);
    }
    
    if (existing) return res.status(400).json({ error: "Already clocked in for this session" });

    // 3. Calculate Lateness
    let isLate = 0;
    let lateMinutes = 0;
    if (!isManual) {
      const [startHour, startMin] = schedule.startTime.split(':').map(Number);
      const [nowHour, nowMin] = localTimeStr.split(':').map(Number);
      const startTotal = startHour * 60 + startMin;
      const nowTotal = nowHour * 60 + nowMin;
      
      if (nowTotal > startTotal) {
        isLate = 1;
        lateMinutes = nowTotal - startTotal;
      }
    }

    // 4. Fraud Detection
    let isFlagged = 0;
    let flagReason = "";

    // IP Cluster check (Same IP within 30s)
    const recentIp = db.prepare(`
      SELECT COUNT(*) as count FROM attendanceRecords 
      WHERE ipAddress = ? AND timestamp > datetime('now', '-30 seconds')
    `).get(ipAddress) as { count: number };
    
    if (recentIp.count > 0) {
      isFlagged = 1;
      flagReason += "Suspicious IP cluster detected. ";
    }

    // 5. Save Record
    const recordData = {
      studentId,
      fullName,
      courseCode,
      sessionDate,
      timezoneUsed: schedule.timezone,
      ipAddress: String(ipAddress),
      lat: lat || 0,
      lng: lng || 0,
      signature,
      isFlagged,
      flagReason,
      isLate,
      lateMinutes,
      timestamp: now.toISOString()
    };

    if (fs) {
      try {
        await fs.collection("attendanceRecords").add(recordData);
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    const insert = db.prepare(`
      INSERT INTO attendanceRecords (studentId, fullName, courseCode, sessionDate, timezoneUsed, ipAddress, lat, lng, signature, isFlagged, flagReason, isLate, lateMinutes, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run(
      studentId, fullName, courseCode, sessionDate, schedule.timezone, String(ipAddress), 
      lat || 0, lng || 0, signature, isFlagged, flagReason, isLate, lateMinutes, now.toISOString()
    );

    // Get total late count for this student
    let lateCount = 0;
    if (fs) {
      try {
        const countSnapshot = await fs.collection("attendanceRecords")
          .where("studentId", "==", studentId)
          .where("isLate", "==", 1)
          .count()
          .get();
        lateCount = countSnapshot.data().count;
      } catch (error) {
        handleFirestoreError(error);
      }
    }
    
    if (lateCount === 0) {
      const lateStats = db.prepare("SELECT COUNT(*) as count FROM attendanceRecords WHERE studentId = ? AND isLate = 1").get(studentId) as { count: number };
      lateCount = lateStats.count;
    }

    res.json({ success: true, isFlagged, flagReason, isLate, lateMinutes, totalLates: lateCount });
  });

  app.get("/api/students", async (req, res) => {
    try {
      const fs = checkFirestore();
      if (fs) {
        try {
          const snapshot = await fs.collection("attendanceRecords").select("studentId", "fullName").get();
          const studentMap = new Map<string, string>();
          snapshot.docs.forEach(doc => {
            const data = doc.data();
            if (data.studentId && data.fullName) {
              studentMap.set(data.studentId, data.fullName);
            }
          });
          const students = Array.from(studentMap.entries()).map(([studentId, fullName]) => ({ studentId, fullName }));
          if (students.length > 0) return res.json(students);
        } catch (error) {
          handleFirestoreError(error);
        }
      }

      const students = db.prepare("SELECT DISTINCT studentId, fullName FROM attendanceRecords WHERE studentId IS NOT NULL AND studentId != '' ORDER BY studentId ASC").all();
      res.json(students);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/admin/manual-checkin", adminAuth, async (req, res) => {
    const { studentId, fullName, courseCode, sessionDate, timestamp, isLate, lateMinutes, flagReason } = req.body;
    if (!studentId || !fullName || !courseCode) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    if (!canAccessCourse(req, courseCode)) return res.status(403).json({ error: "This course is not assigned to you" });

    const now = new Date();
    const targetDate = sessionDate || format(now, "yyyy-MM-dd");
    const targetTimestamp = timestamp || now.toISOString();

    const recordData = {
      studentId,
      fullName,
      courseCode,
      sessionDate: targetDate,
      timezoneUsed: "Australia/Perth",
      ipAddress: "Manual Admin Entry",
      lat: 0,
      lng: 0,
      signature: "ADMIN_MANUAL_ENTRY",
      isFlagged: flagReason ? 1 : 0,
      flagReason: flagReason || "",
      isLate: isLate ? 1 : 0,
      lateMinutes: lateMinutes || 0,
      timestamp: targetTimestamp
    };

    const fs = checkFirestore();
    if (fs) {
      try {
        await fs.collection("attendanceRecords").add(recordData);
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    const insert = db.prepare(`
      INSERT INTO attendanceRecords (studentId, fullName, courseCode, sessionDate, timezoneUsed, ipAddress, lat, lng, signature, isFlagged, flagReason, isLate, lateMinutes, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run(
      studentId, fullName, courseCode, targetDate, "Australia/Perth", "Manual Admin Entry",
      0, 0, "ADMIN_MANUAL_ENTRY", flagReason ? 1 : 0, flagReason || "", isLate ? 1 : 0, lateMinutes || 0, targetTimestamp
    );

    res.json({ success: true, record: recordData });
  });

  app.get("/api/attendance-list", async (req, res) => {
    const { courseCode, sessionDate } = req.query;
    if (!courseCode || !sessionDate) return res.status(400).json({ error: "Missing parameters" });

    const fs = checkFirestore();
    if (fs) {
      try {
        const snapshot = await fs.collection("attendanceRecords")
          .where("courseCode", "==", courseCode)
          .where("sessionDate", "==", sessionDate)
          .orderBy("timestamp", "desc")
          .get();
        
        const records = snapshot.docs.map(doc => ({
          fullName: doc.data().fullName,
          timestamp: doc.data().timestamp,
          isLate: doc.data().isLate
        }));
        return res.json(records);
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    const records = db.prepare(`
      SELECT fullName, timestamp, isLate 
      FROM attendanceRecords 
      WHERE courseCode = ? AND sessionDate = ? 
      ORDER BY timestamp DESC
    `).all(courseCode, sessionDate);
    
    res.json(records);
  });

  app.get("/api/admin/records", adminAuth, async (req, res) => {
    const { lastTimestamp, limit = 500 } = req.query;
    const limitNum = Math.min(Number(limit), 1000);
    
    const fs = checkFirestore();
    if (fs) {
      try {
        let query = fs.collection("attendanceRecords").orderBy("timestamp", "desc").limit(limitNum);
        
        if (lastTimestamp) {
          query = query.startAfter(lastTimestamp);
        }
        
        const snapshot = await query.get();
        const records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        if (records.length > 0) return res.json(records);
      } catch (error) {
        handleFirestoreError(error);
      }
    }
    
    let sql = "SELECT * FROM attendanceRecords ";
    const params: any[] = [];
    
    const courses = allowedCourses(req);
    const conditions: string[] = [];
    if (lastTimestamp) {
      conditions.push("timestamp < ?");
      params.push(lastTimestamp);
    }
    if (courses !== null) {
      if (!courses.length) return res.json([]);
      conditions.push(`courseCode IN (${courses.map(() => "?").join(",")})`);
      params.push(...courses);
    }
    if (conditions.length) sql += `WHERE ${conditions.join(" AND ")} `;
    
    sql += "ORDER BY timestamp DESC LIMIT ?";
    params.push(limitNum);
    
    const records = db.prepare(sql).all(...params);
    res.json(records);
  });

  app.get("/api/admin/stats", adminAuth, async (req, res) => {
    const fs = checkFirestore();
    if (fs) {
      try {
        // Use aggregation queries to save quota
        const totalSnapshot = await fs.collection("attendanceRecords").count().get();
        const flaggedSnapshot = await fs.collection("attendanceRecords").where("isFlagged", "==", 1).count().get();
        const lateSnapshot = await fs.collection("attendanceRecords").where("isLate", "==", 1).count().get();
        
        const total = totalSnapshot.data().count;
        const flagged = flaggedSnapshot.data().count;
        const late = lateSnapshot.data().count;
        
        // For byCourse, we still need to fetch or use a more complex aggregation if supported, 
        // but let's at least optimize the main counts.
        // Since Firestore doesn't have a simple "GROUP BY" count without fetching docs or using extensions,
        // we'll fetch only the courseCode field to minimize data transfer, though it still counts as reads.
        const courseCodesSnapshot = await fs.collection("attendanceRecords").select("courseCode").get();
        
        const coursesMap: Record<string, number> = {};
        courseCodesSnapshot.docs.forEach(doc => {
          const data = doc.data();
          coursesMap[data.courseCode] = (coursesMap[data.courseCode] || 0) + 1;
        });
        
        const byCourse = Object.entries(coursesMap).map(([courseCode, count]) => ({ courseCode, count }));
        
        return res.json({
          total,
          flagged,
          late,
          byCourse
        });
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    const courses = allowedCourses(req);
    const scope = courses === null ? { clause: "", params: [] as string[] } : {
      clause: courses.length ? ` WHERE courseCode IN (${courses.map(() => "?").join(",")})` : " WHERE 1 = 0",
      params: courses
    };
    const total = db.prepare(`SELECT COUNT(*) as count FROM attendanceRecords${scope.clause}`).get(...scope.params) as any;
    const flagged = db.prepare(`SELECT COUNT(*) as count FROM attendanceRecords${scope.clause}${scope.clause ? " AND" : " WHERE"} isFlagged = 1`).get(...scope.params) as any;
    const late = db.prepare(`SELECT COUNT(*) as count FROM attendanceRecords${scope.clause}${scope.clause ? " AND" : " WHERE"} isLate = 1`).get(...scope.params) as any;
    const byCourse = db.prepare(`SELECT courseCode, COUNT(*) as count FROM attendanceRecords${scope.clause} GROUP BY courseCode`).all(...scope.params);
    
    res.json({
      total: total.count,
      flagged: flagged.count,
      late: late.count,
      byCourse
    });
  });

  app.post("/api/admin/update-record", adminAuth, async (req, res) => {
    const { id, isFlagged, flagReason, isLate } = req.body;
    const record = db.prepare("SELECT courseCode FROM attendanceRecords WHERE id = ?").get(id) as any;
    if (!record) return res.status(404).json({ error: "Attendance record not found" });
    if (!canAccessCourse(req, record.courseCode)) return res.status(403).json({ error: "This course is not assigned to you" });
    
    const fs = checkFirestore();
    if (fs && typeof id === 'string') {
      try {
        await fs.collection("attendanceRecords").doc(id).update({
          isFlagged: isFlagged ? 1 : 0,
          flagReason,
          isLate: isLate ? 1 : 0
        });
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    db.prepare("UPDATE attendanceRecords SET isFlagged = ?, flagReason = ?, isLate = ? WHERE id = ?")
      .run(isFlagged ? 1 : 0, flagReason, isLate ? 1 : 0, id);
    res.json({ success: true });
  });

  app.delete("/api/admin/records/:id", adminAuth, async (req, res) => {
    const { id } = req.params;
    const record = db.prepare("SELECT courseCode FROM attendanceRecords WHERE id = ?").get(id) as any;
    if (!record) return res.status(404).json({ error: "Attendance record not found" });
    if (!canAccessCourse(req, record.courseCode)) return res.status(403).json({ error: "This course is not assigned to you" });
    
    const fs = checkFirestore();
    if (fs && id.length > 10) { // Firestore IDs are usually long strings
      try {
        await fs.collection("attendanceRecords").doc(id).delete();
      } catch (error) {
        handleFirestoreError(error);
      }
    }

    db.prepare("DELETE FROM attendanceRecords WHERE id = ?").run(id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is successfully listening on http://localhost:${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

startServer();
