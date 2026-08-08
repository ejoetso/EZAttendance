import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import { formatInTimeZone, toDate } from "date-fns-tz";
import admin from "firebase-admin";

import fs from "fs";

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

let dbPath = process.env.NODE_ENV === "production" 
  ? path.join("/data", "attendance_v4.db") 
  : path.join(__dirname, "attendance_v4.db");

// Ensure directory exists or fallback to /tmp in production
if (process.env.NODE_ENV === "production") {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch (err) {
    console.warn("Failed to use /data directory, falling back to /tmp:", err);
    dbPath = path.join("/tmp", "attendance_v4.db");
  }
}

const db = new Database(dbPath);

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

seedData.forEach(row => {
  // Pass the courseCode (row[0]) as the 10th parameter for the WHERE NOT EXISTS check
  insert.run(...row, row[0]);
});

// One-off update for PBT205 to fix location
db.exec("UPDATE courseSchedules SET timezone='Australia/Adelaide', campusName='Adelaide Campus' WHERE courseCode='PBT205'");

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const PORT = Number(process.env.PORT) || 3000;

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

  // Admin Auth Middleware
  const adminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const password = req.headers['x-admin-password'];
    if (password === '97807723!') {
      next();
    } else {
      res.status(401).json({ error: "Unauthorized" });
    }
  };

  // API Routes
  app.get("/api/admin/db-check", adminAuth, async (req, res) => {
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

  app.post("/api/admin/db-sync", adminAuth, async (req, res) => {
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
  app.get("/api/admin/firestore-history", adminAuth, async (req, res) => {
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
  app.post("/api/admin/migrate-from-firestore", adminAuth, async (req, res) => {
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
        if (schedules.length > 0) return res.json(schedules);
      } catch (error) {
        handleFirestoreError(error);
      }
    }
    const schedules = db.prepare("SELECT * FROM courseSchedules").all();
    res.json(schedules);
  });

  app.post("/api/admin/schedules", adminAuth, async (req, res) => {
    const { courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName } = req.body;

    const newSchedule = {
      courseCode,
      courseName,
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

    insert.run(
      newSchedule.courseCode, newSchedule.courseName, newSchedule.dayOfWeek,
      newSchedule.startTime, newSchedule.endTime, newSchedule.timezone,
      newSchedule.lat, newSchedule.lng, newSchedule.campusName,
      newSchedule.allowedIPs, newSchedule.isManualOpen, newSchedule.manualExpiry
    );

    res.json({ success: true });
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

    res.json(active);
  });

  app.post("/api/admin/toggle-session", adminAuth, async (req, res) => {
    const { courseCode, isOpen, durationMinutes } = req.body;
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
      const records = db.prepare("SELECT * FROM attendanceRecords ORDER BY timestamp DESC").all() as any[];
      const schedules = db.prepare("SELECT * FROM courseSchedules").all() as any[];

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

  app.post("/api/attendance", async (req, res) => {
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
    
    if (lastTimestamp) {
      sql += "WHERE timestamp < ? ";
      params.push(lastTimestamp);
    }
    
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

    const total = db.prepare("SELECT COUNT(*) as count FROM attendanceRecords").get() as any;
    const flagged = db.prepare("SELECT COUNT(*) as count FROM attendanceRecords WHERE isFlagged = 1").get() as any;
    const late = db.prepare("SELECT COUNT(*) as count FROM attendanceRecords WHERE isLate = 1").get() as any;
    const byCourse = db.prepare("SELECT courseCode, COUNT(*) as count FROM attendanceRecords GROUP BY courseCode").all();
    
    res.json({
      total: total.count,
      flagged: flagged.count,
      late: late.count,
      byCourse
    });
  });

  app.post("/api/admin/update-record", adminAuth, async (req, res) => {
    const { id, isFlagged, flagReason, isLate } = req.body;
    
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
