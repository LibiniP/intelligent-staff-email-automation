# Graph Report - intelligent-staff-email-automation  (2026-12-16)

## Corpus Check
- 19 files · ~37,390 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .csv 1)

## Summary
- 267 nodes · 760 edges · 12 communities (10 shown, 2 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 113 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2dcee492`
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
1. `Draft` - 34 edges
2. `scan_and_draft()` - 32 edges
3. `Staff` - 28 edges
4. `User` - 20 edges
5. `occasions_for()` - 20 edges
6. `approve()` - 19 edges
7. `dispatch_due()` - 18 edges
8. `add_staff()` - 18 edges
9. `import_file()` - 15 edges
10. `bindEvents()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Load the staff data` --references--> `dispatch()`  [INFERRED]
  README.md → backend/app/main.py
- `Status and next work` --references--> `occasions_for()`  [INFERRED]
  CLAUDE.md → backend/app/milestones.py
- `Start here` --references--> `escapeHtml()`  [INFERRED]
  CLAUDE.md → frontend/src/app.js
- `Rules that must not break` --references--> `service_length()`  [INFERRED]
  CLAUDE.md → backend/app/milestones.py
- `Rules that must not break` --references--> `Draft`  [INFERRED]
  CLAUDE.md → backend/app/models.py

## Import Cycles
- None detected.

## Communities (12 total, 2 thin omitted)

### Community 0 - "test_core.py"
Cohesion: 0.13
Nodes (14): occasions_for(), safe_date(), service_duration_text(), service_length(), years_of_service(), person(), test_leap_day_birthday_on_feb_28_in_normal_year(), test_leap_day_joiner_gets_anniversary_on_feb_28() (+6 more)

### Community 1 - "main.py"
Cohesion: 0.12
Nodes (30): current_user(), require(), User, get_db(), _act(), analytics(), approve(), ApproveBody (+22 more)

### Community 2 - "models.py"
Cohesion: 0.14
Nodes (15): main(), Base, ensure_columns(), make_engine(), lifespan(), AuditLog, Rule, Template (+7 more)

### Community 3 - "services.py"
Cohesion: 0.15
Nodes (29): Draft, approve(), audit(), cancel(), dispatch_due(), edit(), _get_pending(), reject() (+21 more)

### Community 4 - "graph.py"
Cohesion: 0.27
Nodes (3): is_live(), send_mail(), _token()

### Community 5 - "importer.py"
Cohesion: 0.18
Nodes (9): import_file(), map_headers(), norm(), parse_bool(), parse_date(), _read_csv(), _read_xlsx(), _text() (+1 more)

### Community 6 - "Intelligent Staff Email Personalization & Automation System"
Cohesion: 0.14
Nodes (13): API key slots (`.env`), Backend, Dashboard, Intelligent Staff Email Personalization & Automation System, Load the staff data, Main Modules, Project Workflow, Recent changes (+5 more)

### Community 7 - "today"
Cohesion: 0.17
Nodes (7): local_now(), today(), Conventions, Keys (`.env`), Run, Start here, Status and next work

### Community 10 - "app.js"
Cohesion: 0.12
Nodes (43): api(), approveDraft(), AUDIT_LABELS, bindEvents(), clearDraftBody(), defaultSendTime(), draftCard(), ensureStationeryPreview() (+35 more)

### Community 11 - "services.py"
Cohesion: 0.14
Nodes (11): Occasion, build_context(), draft_email(), guard(), _llm_polish(), render(), TemplateError, validate_message() (+3 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Start here` connect `today` to `app.js`?**
  _High betweenness centrality (0.275) - this node is a cross-community bridge._
- **Are the 28 inferred relationships involving `Draft` (e.g. with `analytics()` and `audit_log()`) actually correct?**
  _`Draft` has 28 INFERRED edges - model-reasoned connections that need verification._
- **Should `test_core.py` be split into smaller, more focused modules?**
  _Cohesion score 0.13 - nodes in this community are weakly interconnected._
- **Why does `escapeHtml()` connect `app.js` to `today`?**
  _High betweenness centrality (0.270) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `scan_and_draft()` (e.g. with `Rule` and `Staff`) actually correct?**
  _`scan_and_draft()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.11563367252543941 - nodes in this community are weakly interconnected._
- **Why does `Code map (`backend/app/`)` connect `services.py` to `models.py`, `services.py`, `today`?**
  _High betweenness centrality (0.138) - this node is a cross-community bridge._