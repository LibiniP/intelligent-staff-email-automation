# Intelligent Staff Email Personalization & Automation System

An internal communication platform for Amrita that finds staff occasions and institutional milestones, drafts personalized emails from verified institutional data, routes them through human approval, schedules them, and delivers them through Microsoft 365 / Outlook, keeping a full audit trail.

![Upcoming occasions](docs/screenshots/1-upcoming.png)

## Project Workflow

Staff Data → Milestone Detection → Communication Rules → Context Selection → AI Personalization → Review & Approval → Scheduling → Outlook Delivery → Audit & Analytics

## Main Modules

- Microsoft 365 / Outlook Integration
- Staff Directory (CSV / Excel import)
- Milestone Detection (birthdays, joining anniversaries, service milestones, Silver Jubilee, retirement)
- Rules Engine
- Template Management
- AI-Assisted Email Generation (with a guard against invented facts)
- Approval Workflow
- Scheduling
- Communication History & Audit Log
- Analytics
- Role-Based Access Control

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS and vanilla JavaScript (`frontend/src/`), served by the backend and talking to its `/api` |
| Backend | Python, FastAPI, SQLAlchemy 2.0 |
| Database | PostgreSQL (SQLite for tests and quick local runs) |
| AI | Anthropic Claude API, optional; without a key, drafts come from templates only |
| Microsoft integration | Microsoft Graph `sendMail` via MSAL; mock mode until credentials are set |
| DevOps | Git, GitHub, Docker Compose for Postgres, pytest |

## Dashboard

The admin dashboard at http://127.0.0.1:8000 is connected to the backend: everything it shows comes from the database, and every action goes through the API, so it is saved, audited and protected by the backend's checks.

The top bar has **Scan for Occasions** (find occasions due soon and create drafts) and **Send Due Emails** (send approved emails whose time has come), plus an occasion filter and search. The sidebar has six screens:

| Screen | What it does |
|---|---|
| **Upcoming Occasions** | Drafts waiting for review, with title, name, role, department, date and status. Filter by occasion or search. *Review & Celebrate* opens the template for that person. |
| **Templates & Rules** | Edit the subject and body template for an occasion using `$name`, `$department`, `$designation`, `$years`, `$duration`, with a letterhead preview filled in for the selected person. Saving re-creates that person's draft from the new template; the server refuses unknown placeholders. *Proceed to Draft & Schedule* unlocks after saving. |
| **Draft & Schedule** | The personalized email for the selected person (recipient shown masked), sender name (added to the subject and sign-off and remembered in this browser), subject, message and send date and time. *Approve & Schedule* saves any edits and schedules it; *Delete Draft* clears the message so it can be rewritten. |
| **Approved & Scheduled** | Scheduled, sent and failed emails. *Preview Email* shows the exact recipient, subject, time and text; *Cancel* stops a scheduled email. |
| **Sent History & Audit** | Every action from the backend audit log: generated, template updated, edited, approved, scheduled, sent, cancelled, with who did it and when. |
| **Analytics** | Totals for occasions, pending review, approved/sent and audit records. |

Approving shows an occasion-themed celebration animation (confetti for birthdays and Silver Jubilee, flowers for retirement).

Safety checks in the dashboard:
- Approval is blocked without a sender name, a real message body or a subject, if any placeholder (`$name`, `{{name}}`) is left, or if the send time is in the past (the server checks the time again).
- Staff facts are filled in by the server from the staff record, never typed in by the dashboard.
- Emails go only to the staff member the occasion belongs to; the dashboard cannot send to arbitrary addresses.
- All displayed text is escaped, so names or emails cannot inject code into the page.
- If the backend is not running, the dashboard shows a banner saying how to start it.

### Screenshots

Mock data only (the fictional staff in `staff_dataset.xlsx`).

**Upcoming occasions**

![Upcoming occasions](docs/screenshots/1-upcoming.png)

**Templates & rules, with letterhead preview**

![Templates and rules](docs/screenshots/2-templates.png)

**Draft & schedule**

![Draft and schedule](docs/screenshots/3-draft.png)

**Approved & scheduled, with sent-email preview**

![Approved and scheduled](docs/screenshots/4-scheduled.png)

**Sent history & audit log**

![Audit log](docs/screenshots/5-audit.png)

**Analytics**

![Analytics](docs/screenshots/6-analytics.png)

## Backend

| Stage | Behaviour |
|---|---|
| Staff data | Imports Excel or CSV. Re-importing updates people and never duplicates them; a failed import rolls back. |
| Who gets email | Active and on-leave staff only. Retired, resigned and opted-out staff are skipped, checked at scan time and again at send time. |
| Detection | Birthdays, joining anniversaries, service milestones (5, 10, 15, 20, 30, 35, 40 years), Silver Jubilee (25) and retirement. No birthday or anniversary mail after a retirement date. |
| Drafting | Templates are filled from verified fields only. Years of service count completed time only (retirement says, for example, "24 years and 4 months"). Unknown placeholders are rejected. The server refuses an empty subject or body, a leftover placeholder or a subject over 200 characters on create, edit, approve and send. Optional AI polish is discarded if it adds a number or drops the name. |
| Approval | Retirement, promotion and Silver Jubilee always need a human. Birthdays can auto-schedule. |
| Sending | Approved drafts go out at the set hour (India time) through Microsoft Graph. Status is saved after each email so a crash cannot cause a resend. |
| Safety | One email per person per occasion per year (database rule), masked addresses in the API, and an audit log entry for every action. |

## Run locally

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest
.venv/bin/uvicorn app.main:app --reload
```

Open http://127.0.0.1:8000 for the dashboard. The API is under `/api`. With no Graph credentials, "sent" emails go to an in-memory mock outbox.

To try it with the mock staff file, import it first (see *Load the staff data* below), start the server, then click **Scan for Occasions** in the dashboard. Without a staff file, `POST /api/dev/seed-demo` (role `admin`) loads three fake people.

## Setup for a teammate (from GitHub, with Postgres)

```bash
git clone <repo-url> && cd intelligent-staff-email-automation
cp .env.example .env            # then fill in the keys; .env is never committed
docker compose up -d            # starts Postgres (or use your own and edit DATABASE_URL)
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

In `.env`, set `DATABASE_URL=postgresql+psycopg://staff:staff@localhost:5432/staff_email`.

### Load the staff data

Put the staff file in `data/` (that folder is gitignored, so real staff data stays off GitHub). Excel `.xlsx` works directly: every sheet with a `staff_id` column is read (README sheets are skipped). A plain CSV works too. Then:

```bash
.venv/bin/python -m app.cli init-db
.venv/bin/python -m app.cli import-csv ../data/staff_dataset.xlsx
```

Required columns: employee id (`staff_id`), name (or `first_name` + `last_name`), email, department, designation, joining date. Optional: title (Dr./Prof.), category, employment status, preferred name, birth date, retirement date, opt out (Y/N). Only `ACTIVE` and `ON_LEAVE` staff get emails; `RETIRED` and `RESIGNED` are kept but skipped. Common header names (DOJ, DOB, Dept, Emp ID...) are recognised; see `ALIASES` in `backend/app/importer.py`. Dates like `2001-06-01` and `01/06/2001` both work. Re-running updates existing people. Older databases get any new columns added automatically on startup. Bad rows are skipped and listed.

Then `.venv/bin/uvicorn app.main:app --reload`, or `python -m app.cli scan` / `dispatch`.

### API key slots (`.env`)

| Variable | For |
|---|---|
| `DATABASE_URL` | Postgres connection |
| `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `GRAPH_SENDER_MAILBOX` | Outlook sending. Empty = mock mode |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | AI wording polish. Empty = templates only |
| `AUTH_DEV`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` | Login (Entra ID login not built yet) |
| `TIMEZONE` | Send times and "today" (default `Asia/Kolkata`) |

## Recent changes

**16 December 2026**
- New dashboard design (six screens, letterhead preview, celebration animation) by the frontend team.
- The dashboard is now connected to the backend: it reads and saves everything through `/api`, with Scan, Send and Cancel buttons, template editing that re-creates the selected person's draft, and approval with a custom send time.
- Fixed nine dashboard bugs, including emails approved with an unfilled `{{department}}`, a script-injection hole, a lost send time, and templates that un-approved or wiped other emails. See the commit history for details.
- Backend: approve accepts `scheduled_for`, new `POST /api/drafts/{id}/regenerate`, audit rows include staff names, analytics includes totals. 28 tests.

## Status

**Built:** milestone engine, rules, templates, fact-guarded drafting, approval with custom send time, scheduling, cancel, audit, duplicate guard, opt-out, analytics, CSV/Excel import, and a redesigned dashboard connected to all of it.

**Not done yet:**
1. Entra ID login. The dashboard currently signs every request as the `hr` role with the typed sender name (dev header auth), so anyone who can open it can act as HR.
2. Live Microsoft Graph send test with an IT-approved app and a test mailbox.
3. Background worker for scan and dispatch (today they are the two top-bar buttons).
4. Alembic migrations.

A full progress report is in [`docs/Project_Report.pdf`](docs/Project_Report.pdf).
