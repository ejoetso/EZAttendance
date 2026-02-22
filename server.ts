import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { formatInTimeZone, toDate } from "date-fns-tz";
import { format, getDay } from "date-fns";

const db = new Database("attendance_v4.db");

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
    flagReason TEXT
  );
`);

// Seed Schedules if empty
const schedulesCount = db.prepare("SELECT COUNT(*) as count FROM courseSchedules").get() as { count: number };
if (schedulesCount.count === 0) {
  const insert = db.prepare(`
    INSERT INTO courseSchedules (courseCode, courseName, dayOfWeek, startTime, endTime, timezone, lat, lng, campusName)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedData = [
    ["IPP221", "IT Professional Practice", "Monday", "18:30", "21:30", "Australia/Adelaide", -34.9285, 138.6007, "Adelaide Campus"],
    ["ATW306", "Work Integrated Learning", "Monday", "15:00", "18:00", "Australia/Adelaide", -34.9285, 138.6007, "Adelaide Campus"],
    ["SIA322", "Smart Industry Application", "Tuesday", "18:00", "21:00", "Australia/Adelaide", -34.9285, 138.6007, "Adelaide Campus"],
    ["DIT100", "Introduction to IT", "Wednesday", "13:30", "17:30", "Australia/Perth", -31.9505, 115.8605, "Perth Campus"],
    ["DIT102", "IT Systems", "Thursday", "08:30", "12:30", "Australia/Perth", -31.9505, 115.8605, "Perth Campus"],
  ];

  seedData.forEach(row => insert.run(...row));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const PORT = 3000;

  // Helper to get distance between two points in meters
  function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
    const R = 6371e3; // metres
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }

  // API Routes
  app.get("/api/schedules", (req, res) => {
    const schedules = db.prepare("SELECT * FROM courseSchedules").all();
    res.json(schedules);
  });

  app.get("/api/active-sessions", (req, res) => {
    const now = new Date();
    const schedules = db.prepare("SELECT * FROM courseSchedules").all() as any[];
    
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

    res.json(active);
  });

  // Admin Auth Middleware
  const adminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const password = req.headers['x-admin-password'];
    if (password === '97807723!') {
      next();
    } else {
      res.status(401).json({ error: "Unauthorized" });
    }
  };

  app.post("/api/admin/toggle-session", adminAuth, (req, res) => {
    const { courseCode, isOpen, durationMinutes } = req.body;
    const expiry = isOpen ? new Date(Date.now() + durationMinutes * 60000).toISOString() : null;
    
    db.prepare("UPDATE courseSchedules SET isManualOpen = ?, manualExpiry = ? WHERE courseCode = ?")
      .run(isOpen ? 1 : 0, expiry, courseCode);
    
    res.json({ success: true, expiry });
  });

  app.post("/api/attendance", (req, res) => {
    const { studentId, fullName, courseCode, lat, lng, signature } = req.body;
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const now = new Date();

    // 1. Validate Session
    const schedule = db.prepare("SELECT * FROM courseSchedules WHERE courseCode = ?").get(courseCode) as any;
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
    const existing = db.prepare("SELECT * FROM attendanceRecords WHERE studentId = ? AND courseCode = ? AND sessionDate = ?")
      .get(studentId, courseCode, sessionDate);
    if (existing) return res.status(400).json({ error: "Already clocked in for this session" });

    // 3. Fraud Detection
    let isFlagged = 0;
    let flagReason = "";

    // Geo-fence check (50m)
    const distance = getDistance(lat, lng, schedule.lat, schedule.lng);
    if (distance > 50) {
      isFlagged = 1;
      flagReason += `GPS Mismatch: ${Math.round(distance)}m from campus. `;
    }

    // IP Cluster check (Same IP within 30s)
    const recentIp = db.prepare(`
      SELECT COUNT(*) as count FROM attendanceRecords 
      WHERE ipAddress = ? AND timestamp > datetime('now', '-30 seconds')
    `).get(ipAddress) as { count: number };
    
    if (recentIp.count > 0) {
      isFlagged = 1;
      flagReason += "Suspicious IP cluster detected. ";
    }

    // 4. Save Record
    const insert = db.prepare(`
      INSERT INTO attendanceRecords (studentId, fullName, courseCode, sessionDate, timezoneUsed, ipAddress, lat, lng, signature, isFlagged, flagReason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run(studentId, fullName, courseCode, sessionDate, schedule.timezone, String(ipAddress), lat, lng, signature, isFlagged, flagReason);

    res.json({ success: true, isFlagged, flagReason });
  });

  app.get("/api/admin/records", adminAuth, (req, res) => {
    const records = db.prepare("SELECT * FROM attendanceRecords ORDER BY timestamp DESC").all();
    res.json(records);
  });

  app.post("/api/admin/ai-insert", adminAuth, (req, res) => {
    const { studentId, fullName, courseCode, sessionDate, isFlagged, flagReason } = req.body;
    const ipAddress = 'AI-ADMIN-INSERT';
    const timezoneUsed = 'UTC'; // Default for manual insert
    
    const insert = db.prepare(`
      INSERT INTO attendanceRecords (studentId, fullName, courseCode, sessionDate, timezoneUsed, ipAddress, isFlagged, flagReason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    try {
      insert.run(studentId, fullName, courseCode, sessionDate, timezoneUsed, ipAddress, isFlagged || 0, flagReason || "Manual AI Insert");
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });
  app.get("/api/admin/stats", adminAuth, (req, res) => {
    const total = db.prepare("SELECT COUNT(*) as count FROM attendanceRecords").get() as any;
    const flagged = db.prepare("SELECT COUNT(*) as count FROM attendanceRecords WHERE isFlagged = 1").get() as any;
    const byCourse = db.prepare("SELECT courseCode, COUNT(*) as count FROM attendanceRecords GROUP BY courseCode").all();
    
    res.json({
      total: total.count,
      flagged: flagged.count,
      byCourse
    });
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
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
