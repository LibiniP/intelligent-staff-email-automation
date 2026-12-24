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

The top bar has **Scan for Occasions** (find occasions due soon and create drafts) and **Send Due Emails** (send approved emails whose time has come), plus filters for occasion and status (Pending Review / Rejected) and a search box. The sidebar has an **Active Role** switcher and six screens:

| Screen | What it does |
|---|---|
| **Upcoming Occasions** | Drafts grouped by occasion and date, each row showing name, role, department, subject, a preview of the text and whether it came from the template or AI. Tick rows (or *Select all in group*) for **Bulk Approve** or **Bulk Reject** with a shared reason; each bulk action gets one batch ID in the audit log, and one bad draft never blocks the others. *Open Draft* opens a single draft. The *Rejected* filter lists rejected drafts with their reasons. |
| **Templates & Rules** | Edit the subject and body template for an occasion using `$name`, `$department`, `$designation`, `$years`, `$duration`, with a letterhead preview. If a draft is open, saving re-creates it from the new template and *Back to Open Draft* returns to it. The server refuses unknown placeholders. |
| **Draft & Schedule** | One draft: who it is for (recipient masked), role, department, occasion and status; for AI-assisted drafts a **Template vs AI text** side-by-side comparison. Sender name (added to the subject and sign-off, remembered in this browser), subject, message and send time. *Approve & Schedule* saves edits and schedules it, *Regenerate from Template* replaces the text with a fresh copy, *Reject Draft* needs a reason. |
| **Approved & Scheduled** | Scheduled, sent and failed emails. *Preview Email* shows the exact recipient, subject, time and text; *Cancel* stops a scheduled email. |
| **Sent History & Audit** | Every action from the backend audit log: generated, template updated, edited, approved, scheduled, sent, cancelled, with who did it and when. |
| **Analytics** | Totals for occasions, pending review, approved/sent and audit records. |

Approving shows an occasion-themed celebration animation (confetti for birthdays and Silver Jubilee, flowers for retirement).

**Roles.** Admin and HR can do everything. A Reviewer can open, approve, reject and regenerate drafts but cannot edit templates, scan or send. A Coordinator can only view drafts, scheduled emails and analytics. The server enforces this on every request; the dashboard just hides what a role cannot use. Until Entra ID login exists, the *Active Role* switcher picks the role (dev login only, anyone can pick Admin).

**AI-assisted drafts** are never bulk-approved blindly: the reviewer must open each one, or tick *Confirm AI-assisted group review* for its group, and the server refuses an AI draft in a bulk approve without that confirmation.

Safety checks in the dashboard:
- Approval is blocked without a sender name, a real message body or a subject, if any placeholder (`$name`, `{{name}}`) is left, or if the send time is in the past (the server checks all of these again). For an occasion that is today and past its usual send hour, the suggested time is the next 15-minute slot.
- Rejecting, one draft or many, needs a reason; the reason is stored and shown.
- Staff facts are filled in by the server from the staff record, never typed in by the dashboard.
- Emails go only to the staff member the occasion belongs to; the dashboard cannot send to arbitrary addresses.
- All displayed text is escaped, so names or emails cannot inject code into the page.
- If the backend is not running, the dashboard shows a banner saying how to start it.

### Screenshots

Mock data only (the fictional staff in `staff_dataset.xlsx`).

**Upcoming occasions, grouped, with bulk actions**

![Upcoming occasions](docs/screenshots/1-upcoming.png)

**Templates & rules, with letterhead preview**

![Templates and rules](docs/screenshots/2-templates.png)

**Draft & schedule, with template vs AI comparison**

![Draft and schedule](docs/screenshots/3-draft.png)

**Rejected filter, with reasons**

![Rejected drafts](docs/screenshots/7-rejected.png)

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
| Drafting | Templates are filled from verified fields only. Years of service count completed time only (retirement says, for example, "24 years and 4 months"). Unknown placeholders are rejected. The server refuses an empty subject or body, a leftover placeholder or a subject over 200 characters on create, edit, approve and send. Optional AI polish is off by default (an Admin-only switch per occasion) and every AI draft needs human review. Its text is discarded, and the template text used, if the guard finds an invented number, claim or action, a changed department, designation or duration, a missing name, emoji or informal wording on formal occasions, or a length far from the template. |
| Approval | Retirement, promotion and Silver Jubilee always need a human. Birthdays can auto-schedule. |
| Sending | Approved drafts go out at the set hour (India time) through Microsoft Graph. **Delivery is at most once:** a dispatcher claims each row (`sending`) before calling Graph, so two cannot send it. A row stuck in `sending` for 15 minutes becomes `needs_check` for HR to verify and is never resent automatically. A `failed` email is resent only if HR clicks Retry. SQLite lacks the row locking this relies on, so use Postgres for anything real. |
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
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | AI wording polish. Empty = templates only. It also needs the occasion's AI switch on (off by default) |
| `AUTH_DEV`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID` | Login (Entra ID login not built yet) |
| `TIMEZONE` | Send times and "today" (default `Asia/Kolkata`) |

## Contributing

1. `git pull` first, so you start from the latest `main`.
2. Work on a branch and open a pull request; do not push straight to `main`. This is how changes avoid overwriting each other.
3. Run `.venv/bin/python -m pytest` in `backend/` before asking for review.
4. Keep the dashboard on the API: no sample data or browser-only state, and pass every value shown with `innerHTML` through `escapeHtml`.
5. Never commit real staff data, `.env` or database files.

## Recent changes

**16 December 2026 (later)**
- Review-screen features (WP5) by the frontend team, merged into the connected dashboard: grouped review list, bulk approve and bulk reject with batch IDs, reject with a required reason (replaces Delete Draft), Rejected filter, Regenerate from Template, Template vs AI comparison, and an Active Role switcher.
- Backend: `POST /api/drafts/bulk-approve` and `/bulk-reject` (per-draft results, shared batch ID, AI drafts need `confirm_ai`), reject requires a reason, drafts store `rejection_reason` and, for AI drafts, the original `template_text`. 47 tests.
- WP1 (merged PR #1): service years count completed time only; every email is validated on create, edit, approve and send.

**16 December 2026**
- New dashboard design (six screens, letterhead preview, celebration animation) by the frontend team.
- The dashboard is now connected to the backend: it reads and saves everything through `/api`, with Scan, Send and Cancel buttons, template editing that re-creates the selected person's draft, and approval with a custom send time.
- Fixed nine dashboard bugs, including emails approved with an unfilled `{{department}}`, a script-injection hole, a lost send time, and templates that un-approved or wiped other emails. See the commit history for details.
- Backend: approve accepts `scheduled_for`, new `POST /api/drafts/{id}/regenerate`, audit rows include staff names, analytics includes totals. 28 tests.

## Status

**Built:** milestone engine, rules, templates, fact-guarded drafting, approval with custom send time, scheduling, cancel, audit, duplicate guard, opt-out, analytics, CSV/Excel import, and a redesigned dashboard connected to all of it.

**Not done yet:**
1. Entra ID login. The dashboard currently sends the role chosen in the *Active Role* switcher with the typed sender name (dev header auth), so anyone who can open it can act as Admin.
2. Live Microsoft Graph send test with an IT-approved app and a test mailbox.
3. Background worker for scan and dispatch (today they are the two top-bar buttons).
4. Alembic migrations.

A full progress report is in [`docs/Project_Report.pdf`](docs/Project_Report.pdf).

## AI polish

AI wording polish is optional and **off by default**. Admin turns it on per occasion (`ai_polish` on the rule, via `PUT /api/rules/{occasion}`), and it needs `ANTHROPIC_API_KEY`. The AI only rewords the approved template inside the tone rules for that occasion (`backend/app/tone.py`, with a readable summary in `ai/tone_profiles.md`). Every AI draft goes to human review and is never auto-scheduled. A guard rejects output that invents facts, and the template text is used instead. Each AI attempt is written to the audit log. The evaluation set and its results are in `ai/` (run `python ..\ai\run_eval.py` from `backend`).