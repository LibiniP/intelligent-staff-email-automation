# Graph Report - intelligent-staff-email-automation  (2026-12-16)

## Corpus Check
- 19 files · ~36,800 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .csv 1)

## Summary
- 255 nodes · 721 edges · 12 communities (10 shown, 2 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 108 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ba99629d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- test_core.py
- main.py
- models.py
- services.py
- graph.py
- importer.py
- Intelligent Staff Email Personalization & Automation System
- today
- app.js
- services.py

## God Nodes (most connected - your core abstractions)
1. `Draft` - 32 edges
2. `scan_and_draft()` - 30 edges
3. `Staff` - 28 edges
4. `User` - 20 edges
5. `occasions_for()` - 19 edges
6. `approve()` - 17 edges
7. `dispatch_due()` - 16 edges
8. `add_staff()` - 16 edges
9. `import_file()` - 15 edges
10. `bindEvents()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Load the staff data` --references--> `dispatch()`  [INFERRED]
  README.md → backend/app/main.py
- `Status and next work` --references--> `occasions_for()`  [INFERRED]
  CLAUDE.md → backend/app/milestones.py
- `Start here` --references--> `escapeHtml()`  [INFERRED]
  CLAUDE.md → frontend/src/app.js
- `Rules that must not break` --references--> `Draft`  [INFERRED]
  CLAUDE.md → backend/app/models.py
- `Code map (`backend/app/`)` --references--> `AuditLog`  [INFERRED]
  CLAUDE.md → backend/app/models.py

## Import Cycles
- None detected.

## Communities (12 total, 2 thin omitted)

### Community 0 - "test_core.py"
Cohesion: 0.17
Nodes (11): occasions_for(), safe_date(), service_duration_text(), years_of_service(), person(), test_leap_day_birthday_on_feb_28_in_normal_year(), test_no_anniversary_in_joining_year(), test_nothing_after_retirement_date_but_retirement_itself_is_found() (+3 more)

### Community 1 - "main.py"
Cohesion: 0.12
Nodes (29): current_user(), require(), User, _act(), analytics(), approve(), ApproveBody, audit_log() (+21 more)

### Community 2 - "models.py"
Cohesion: 0.12
Nodes (16): main(), Base, ensure_columns(), get_db(), make_engine(), lifespan(), local_now(), Rule (+8 more)

### Community 3 - "services.py"
Cohesion: 0.17
Nodes (21): Draft, approve(), dispatch_due(), scan_and_draft(), add_staff(), test_approve_with_custom_time_and_past_time_rejected(), test_approve_without_rule_row_still_schedules(), test_birthday_auto_schedules_but_jubilee_needs_approval() (+13 more)

### Community 4 - "graph.py"
Cohesion: 0.27
Nodes (3): is_live(), send_mail(), _token()

### Community 5 - "importer.py"
Cohesion: 0.18
Nodes (9): import_file(), map_headers(), norm(), parse_bool(), parse_date(), _read_csv(), _read_xlsx(), _text() (+1 more)

### Community 6 - "Intelligent Staff Email Personalization & Automation System"
Cohesion: 0.15
Nodes (12): API key slots (`.env`), Backend, Dashboard, Intelligent Staff Email Personalization & Automation System, Load the staff data, Main Modules, Project Workflow, Run locally (+4 more)

### Community 7 - "today"
Cohesion: 0.22
Nodes (7): today(), Code map (`backend/app/`), Conventions, Keys (`.env`), Run, Start here, Status and next work

### Community 10 - "app.js"
Cohesion: 0.12
Nodes (43): api(), approveDraft(), AUDIT_LABELS, bindEvents(), clearDraftBody(), defaultSendTime(), draftCard(), ensureStationeryPreview() (+35 more)

### Community 11 - "services.py"
Cohesion: 0.14
Nodes (16): Occasion, build_context(), draft_email(), guard(), _llm_polish(), render(), TemplateError, audit() (+8 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Start here` connect `today` to `app.js`?**
  _High betweenness centrality (0.285) - this node is a cross-community bridge._
- **Are the 26 inferred relationships involving `Draft` (e.g. with `analytics()` and `audit_log()`) actually correct?**
  _`Draft` has 26 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.12424242424242424 - nodes in this community are weakly interconnected._
- **Why does `escapeHtml()` connect `app.js` to `today`?**
  _High betweenness centrality (0.280) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `scan_and_draft()` (e.g. with `Rule` and `Staff`) actually correct?**
  _`scan_and_draft()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.11586452762923351 - nodes in this community are weakly interconnected._
- **Why does `Code map (`backend/app/`)` connect `today` to `services.py`, `main.py`, `services.py`?**
  _High betweenness centrality (0.150) - this node is a cross-community bridge._