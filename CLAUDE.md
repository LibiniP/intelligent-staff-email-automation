# CLAUDE.md

Internal tool for Amrita: finds staff occasions (birthdays, joining anniversaries, service milestones, Silver Jubilee, retirement), drafts personalized emails from verified data, routes them through human approval, schedules them, and sends via Microsoft 365 / Outlook (Graph API). Full brief: the project PDF "Intelligent Staff Email Personalization & Automation System".

Pipeline: Staff data -> Milestone detection -> Rules -> Context -> Draft -> Approval -> Schedule -> Send -> Audit.

## Start here

- `graphify-out/GRAPH_REPORT.md` is a map of the code (modules, central functions, how they connect). Read it before exploring. `graphify query "<question>"` answers from the graph.
- Code lives in `backend/app/`. Dashboard: `frontend/src/` (`index.html`, `styles.css`, `app.js`), served by FastAPI as static files at `/` and calling `/api` for everything (no client-side data). Tests: `backend/tests/`.
- In `app.js`, anything put into `innerHTML` must go through `escapeHtml`; occasion values are backend kinds (`birthday`, `silver_jubilee`...) with labels in `OCCASION_LABELS`. Requests send `X-User` (sender name) and `X-Role` (the Active Role switcher) until Entra ID login exists. `CAN` in `app.js` mirrors the backend's `require(...)` roles; the server is the real check.
- Frontend work goes through a pull request on top of the latest `main`. Never re-add `sample-data.js` or client-side-only state: the dashboard must read and write through `/api`.

## Run

```bash
cp .env.example .env            # fill in keys; .env is gitignored
docker compose up -d            # Postgres; set DATABASE_URL to the postgresql+psycopg line
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest      # must pass before any change is done
.venv/bin/python -m app.cli init-db
.venv/bin/python -m app.cli import-csv ../data/staff_dataset.xlsx
.venv/bin/uvicorn app.main:app --reload     # http://127.0.0.1:8000
```

CLI: `python -m app.cli init-db | import-csv FILE | scan | dispatch`.

## Code map (`backend/app/`)

| File | Role |
|---|---|
| `milestones.py` | Pure date logic: which occasions fall in a window. No DB, takes `today`. |
| `personalize.py` | Builds verified-facts context, renders templates, `guard()` blocks invented facts, optional Claude polish (off by default; see "AI polish" at the end). |
| `services.py` | Pipeline: `scan_and_draft`, `approve`, `reject` (reason required), `bulk_approve`/`bulk_reject` (one failure never blocks the rest), `edit`, `regenerate`, `cancel`, `dispatch_due`. Every step writes `AuditLog`. |
| `models.py` | Staff, Template, Rule, Draft (unique per staff+occasion+year), AuditLog. |
| `importer.py` | CSV or Excel (all sheets with a staff id column) -> Staff upsert by `employee_id`. Header names matched via `ALIASES`. Only ACTIVE/ON_LEAVE staff are active. |
| `graph.py` | Microsoft Graph `sendMail`. Mock mode (`MOCK_OUTBOX`) unless all four `GRAPH_*` vars set. |
| `auth.py` | DEV ONLY header auth (`X-Role`). Entra ID login not built yet. |
| `main.py` | FastAPI routes under `/api` (drafts incl. `regenerate`, approve with `scheduled_for`, reject with required `reason`, `bulk-approve`/`bulk-reject` with batch IDs and `confirm_ai`; templates, rules, audit with staff names, analytics), serves the dashboard at `/`. |
| `config.py` | Env settings, milestone years, `ALWAYS_REVIEW` occasions. |
| `seed.py` | Default templates, rules, fake demo staff. |

## Rules that must not break

1. **Never invent facts.** Emails use only fields from the DB. Template placeholders are limited to `ALLOWED_FIELDS` in `personalize.py` (`$name $department $designation $years $duration`); a new one must be added there and filled in `build_context`. Unknown placeholders are rejected on template save and at draft time. Every email passes `validate_message()` on create, edit, approve and send. Service length is completed time only (`service_length`). `guard()` rejects AI output with unverified numbers, a missing name, invented claims or actions, changed facts and more (see "AI polish" at the end); keep it strict.
2. **Human approval** for `ALWAYS_REVIEW` occasions (retirement, promotion, silver_jubilee) regardless of rule settings.
3. **Send at most once.** Only the dispatcher that moved a row `scheduled` -> `sending` may send it. Never resend automatically; stale rows go to `needs_check`. SQLite is development only.
3b. **No duplicates.** The `Draft` unique constraint (staff, occasion, year) is the backstop. Do not remove it.
4. **Audit everything.** Each state change calls `services.audit`. Do not log full emails or other PII in audit detail; the API masks recipient addresses.
5. **Least privilege.** Graph needs only `Mail.Send` (restricted to the one sender mailbox) and read access to staff. Do not ask for more.
6. **Real staff data never goes in git.** `data/` is gitignored except `sample_staff.csv`. Use fake data in tests and examples. Never commit `.env`.
7. Opted-out or inactive staff get nothing, checked at scan and again at send.

## Conventions

- Python 3.11+, SQLAlchemy 2.0 style, type hints, short docstrings only where the why is not obvious.
- `milestones.py` stays pure (no DB, no `date.today()`): pass `today` in so it is testable.
- Add a test in `backend/tests/test_core.py` for every behaviour change. Tests use in-memory SQLite and the mock outbox, so no Postgres or keys are needed.
- Postgres is the target database; SQLite is for tests and quick local runs only.

## Status and next work

Done: milestone engine, rules, templates, guarded drafting, approval flow, scheduling, audit, duplicate guard, opt-out, analytics API, dashboard, CSV import.

Not done (in rough priority):
1. Entra ID (Azure AD) login to replace header auth in `auth.py`. Set `AUTH_DEV=0` afterwards.
2. `staff_dataset.xlsx` is MOCK data. Its `retirement_date` is a made-up rule (last day of the month of the 60th birthday). With real data, take retirement dates from HR; never compute them in code. After a person's retirement date, `milestones.occasions_for` drops birthdays and anniversaries.
3. Live Graph send test with IT-approved app registration and a test mailbox (never real staff first).
4. Background worker (scan + dispatch on a schedule) instead of manual buttons/CLI.
5. Alembic migrations (tables are created on startup now).
6. Promotion and institutional-event occasions; template/rule edit screens in the dashboard (API exists).

## Keys (`.env`)

`DATABASE_URL`, `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `GRAPH_SENDER_MAILBOX`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AUTH_DEV`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`. Empty Graph vars = mock send. Empty Anthropic key = template-only drafts.

## AI polish (WP7)

- Off by default. `Rule.ai_polish` (nullable; NULL means off) turns it on per occasion. Only Admin can change it (`PUT /api/rules/{occasion}`; HR gets 403). `services.py` wraps `draft_email` in `ai_polish_allowed(rule.ai_polish)`, so `draft_email(template, staff, occ)` keeps its three-value signature.
- Every AI draft (`generated_by == "llm"`) goes to human review and is never auto-scheduled, whatever the rule says.
- The prompt is built from `tone.py` (tone, style, forbidden topics, informal and emoji rules per occasion), at temperature 0. The LLM returns the body only; subject and sign-off come from the template.
- `guard()` rejects: a missing recipient name, a leftover placeholder, unverified numbers, invented claim words, invented "you <did something>" actions, a changed department, designation or duration, a length far from the template, emoji or informal wording on formal occasions, and banned words for the occasion. Any failure falls back to the template text.
- Every AI attempt writes an `ai_checked` audit entry: model, prompt version, tone profile version, guard result.
- `Template.tone` holds a short code from `tone.py` (`TONE_CODES`), at most 20 characters because Postgres enforces the column length. `Template.language` is `en` for now; a second language is a separate approved template, never machine translation.
- `ai/` holds the evaluation: `eval_set.json`, `run_eval.py`, `report.md` and `tone_profiles.md` (the wording for Admin and HR to sign off). Run `python ..\ai\run_eval.py` from `backend` after any change to the guard or the tone profiles.
- A test that needs AI output must turn the switch on and monkeypatch `personalize._llm_polish` (see `test_ai_drafts_keep_template_text_and_need_confirmation_in_bulk`).