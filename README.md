# EzAttendance

Academic attendance management for students, educators, and institutional administrators.

![EzAttendance landing page](public/media/ezattendance-landing.png)

> Copyright © 2026 Ejoe Tso. All rights reserved. Public source availability does not grant an open-source license.

## Live product overview

EzAttendance combines dynamic LAN QR check-in, lecturer/course visibility, scheduled and manually activated sessions, signed student records, role-scoped educator dashboards, bulk course import, exports, and superuser oversight in one deployable application.

**Cloud trial:** [Open EzAttendance Cloud](https://ezattendance.ejoetso.com) — the landing page and full application are combined in one public Netlify deployment backed by persistent PostgreSQL storage.

Academic educators can choose **Continue with Google** to create a verified 90-day cloud trial. Student QR codes open the cloud student check-in route directly. Institutions can apply for a free academic license through the Netlify form on the landing page.

[Watch the guided demo](public/media/ezattendance-demo.mp4) · [Implementation guide](IMPLEMENTATION_GUIDE.md) · [License terms](LICENSE.md)

## Start a free 90-day local trial

```bash
git clone https://github.com/ejoetso/EZAttendance.git
cd EZAttendance
docker compose up -d --build
```

Open [http://localhost:3000](http://localhost:3000), choose a protected product area, select **Use public evaluation key**, and activate the 90-day evaluation.

For LAN QR codes, set `APP_URL` to the host computer’s current LAN URL before starting Docker.

## Trial accounts

Demo accounts are created when `DEMO_MODE=true` (the Docker Compose default):

| Role | Username | Password |
|---|---|---|
| Superuser | `admin@ezattendance` | `admin@123!!` |
| Educator | `educator@ezattendance` | `educator@123!!` |

These credentials are for evaluation only. Change them before entering real student data.

## Screenshots

| Student check-in | Educator and superuser dashboard |
|---|---|
| ![Student check-in](public/media/ezattendance-student.png) | ![Administration dashboard](public/media/ezattendance-admin.png) |

## Core capabilities

- 90-day signed offline evaluation licensing
- Student QR check-in with live session validation
- Direct cloud student routing from every displayed QR code
- Verified Google educator sign-up with a 90-day cloud trial
- Lecturer names derived from educator-course assignments
- Superuser, educator, and student workflows
- Course-scoped educator authorization
- Manual and scheduled sessions across IANA timezones
- Copy/paste bulk schedule import from Excel, Sheets, CSV, or TSV
- Persistent SQLite WAL database and Docker volume
- Persistent Netlify Database for the hosted cloud trial
- Attendance review, editing, flags, lateness, export, and dashboards
- Responsive academic-professional landing and application UX

## Documentation

See [IMPLEMENTATION_GUIDE.md](IMPLEMENTATION_GUIDE.md) for Docker and Node deployment, configuration, workflows, backup, security, and licensing.

## License, education, commercial use, and collaboration

EzAttendance is available for a free 90-day evaluation. For a license key, commercial use, education use, institutional deployment, or collaboration, email **eozoe2025@gmail.com**.

### Published pricing model

- **Self-hosted Academic:** A$0 platform fee for verified education use; institution-managed infrastructure.
- **Cloud Trial:** A$0 for 90 days for an individual educator pilot.
- **Department Cloud:** A$39 AUD/month launch pricing for up to 10 educators and 1,000 students.
- **Campus:** tailored annual agreement for multi-department or multi-campus use.

Infrastructure, implementation, premium support, commercial rights and custom integration services may be quoted separately. Prices exclude GST where applicable.

Copyright © 2026 Ejoe Tso. All rights reserved.
