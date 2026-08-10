# EzAttendance Implementation Guide

Copyright © 2026 Ejoe Tso. All rights reserved.

## 1. Requirements

- Docker Desktop with Docker Compose, or Node.js 22+
- A Windows, macOS, or Linux host on the same network as student devices
- A modern browser with location access enabled for student check-in

## Cloud access

The public cloud trial is available at **https://ezattendance.ejoetso.com**. It combines the project landing page, student check-in, educator dashboard, and superuser dashboard. The hosted edition uses Netlify Functions and Netlify Database (PostgreSQL); local Docker deployments continue to use SQLite.

Educators can create a 90-day cloud workspace using **Continue with Google**. The account must have a verified Google email address. For a campus deployment or longer evaluation, complete the academic license form on the landing page.

## 2. Fast Docker deployment

```bash
git clone https://github.com/ejoetso/EZAttendance.git
cd EZAttendance
docker compose up -d --build
```

Open `http://localhost:3000`. For student phones, set `APP_URL` to the host LAN address before starting:

```bash
APP_URL=http://192.168.1.25:3000 docker compose up -d --build
```

On PowerShell:

```powershell
$env:APP_URL='http://192.168.1.25:3000'
docker compose up -d --build
```

Data is stored in the persistent Docker volume `ezattendance_data`.

## 3. Activate the 90-day trial

1. Open EzAttendance.
2. Choose **Student clock-in** or **Staff login**.
3. Select **Use public evaluation key**.
4. Select **Start 90-day trial**.

Activation is tied to the local database and begins once. Rebuilding the container does not reset it while the data volume remains. A license is required to unlock attendance writes and staff access.

## 4. Trial accounts

When `DEMO_MODE=true`:

| Role | Username | Password |
|---|---|---|
| Superuser | `admin@ezattendance` | `admin@123!!` |
| Educator | `educator@ezattendance` | `educator@123!!` |

Change all passwords before any real deployment. Demo mode creates `DEMO101`, assigns it to the demo educator, and makes it available all day.

## 5. Superuser workflow

1. Sign in with the superuser account.
2. Create educator logins under **Educator Accounts**.
3. Assign one or more courses to each educator.
4. Review educator status, last login, schedules, and institution-wide attendance.

## 6. Educator workflow

1. Sign in with an educator account.
2. Add a course schedule manually or choose **Paste Bulk**.
3. Open the session for a two-hour manual window, or rely on its scheduled day/time.
4. Display the dynamic QR code to students.
5. Review, edit, export, or remove attendance records for assigned courses.

Bulk columns: `courseCode, courseName, dayOfWeek, startTime, endTime, timezone, campusName`.

## 7. Student workflow

1. Scan the QR code or open the LAN URL.
2. Select the active course and verify the lecturer.
3. Enter student ID and full name, sign, complete the security calculation, and allow location access.
4. Submit and wait for the attendance confirmation.

## 8. Configuration

Copy `.env.example` to `.env` and change credentials and URLs. Firebase and Gemini variables are optional; SQLite remains the local source of truth.

## 9. Backup and recovery

Back up the Docker volume or `/data/ezattendance.db`. SQLite WAL mode is enabled. Stop writes or stop the container before copying the database files for a consistent offline backup.

## 10. Security checklist

- Replace trial credentials.
- Use HTTPS through a trusted reverse proxy for institutional deployment.
- Restrict host/firewall access to intended networks.
- Back up the database regularly.
- Protect `.env`, private signing material, and database files.
- Review local privacy and student-record obligations before production use.

## 11. Licensing and support

The evaluation expires 90 days after activation. For a free evaluation license, commercial use, education use, or collaboration, email **eozoe2025@gmail.com**.
