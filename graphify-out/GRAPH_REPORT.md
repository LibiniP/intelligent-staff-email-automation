# Graph Report - intelligent-staff-email-automation  (2026-12-16)

## Corpus Check
- 19 files · ~36,940 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .csv 1)

## Summary
- 256 nodes · 722 edges · 11 communities (9 shown, 2 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 108 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c36c27ce`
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
- app.js
- personalize.py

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
- `Code map (`backend/app/`)` --references--> `guard()`  [INFERRED]
  CLAUDE.md → backend/app/personalize.py

## Import Cycles
- None detected.

## Communities (11 total, 2 thin omitted)

### Community 0 - "test_core.py"
Cohesion: 0.15
Nodes (13): occasions_for(), safe_date(), service_duration_text(), years_of_service(), person(), test_csv_import_aliases_dates_and_bad_rows(), test_leap_day_birthday_on_feb_28_in_normal_year(), test_no_anniversary_in_joining_year() (+5 more)

### Community 1 - "main.py"
Cohesion: 0.12
Nodes (29): current_user(), require(), User, _act(), analytics(), approve(), ApproveBody, audit_log() (+21 more)

### Community 2 - "models.py"
Cohesion: 0.11
Nodes (16): main(), Base, ensure_columns(), get_db(), make_engine(), lifespan(), local_now(), Template (+8 more)

### Community 3 - "services.py"
Cohesion: 0.13
Nodes (31): Occasion, AuditLog, Draft, Rule, draft_email(), TemplateError, approve(), audit() (+23 more)

### Community 4 - "graph.py"
Cohesion: 0.27
Nodes (3): is_live(), send_mail(), _token()

### Community 5 - "importer.py"
Cohesion: 0.17
Nodes (10): import_file(), map_headers(), norm(), parse_bool(), parse_date(), _read_csv(), _read_xlsx(), _text() (+2 more)

### Community 6 - "Intelligent Staff Email Personalization & Automation System"
Cohesion: 0.14
Nodes (13): API key slots (`.env`), Backend, Dashboard, Intelligent Staff Email Personalization & Automation System, Load the staff data, Main Modules, Project Workflow, Recent changes (+5 more)

### Community 10 - "app.js"
Cohesion: 0.12
Nodes (43): api(), approveDraft(), AUDIT_LABELS, bindEvents(), clearDraftBody(), defaultSendTime(), draftCard(), ensureStationeryPreview() (+35 more)

### Community 11 - "personalize.py"
Cohesion: 0.12
Nodes (10): build_context(), guard(), _llm_polish(), render(), test_guard_blocks_invented_number(), Keys (`.env`), Rules that must not break, Run (+2 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Start here` connect `personalize.py` to `app.js`?**
  _High betweenness centrality (0.284) - this node is a cross-community bridge._
- **Are the 26 inferred relationships involving `Draft` (e.g. with `analytics()` and `audit_log()`) actually correct?**
  _`Draft` has 26 INFERRED edges - model-reasoned connections that need verification._
- **Should `test_core.py` be split into smaller, more focused modules?**
  _Cohesion score 0.14666666666666667 - nodes in this community are weakly interconnected._
- **Why does `escapeHtml()` connect `app.js` to `personalize.py`?**
  _High betweenness centrality (0.279) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `scan_and_draft()` (e.g. with `Rule` and `Staff`) actually correct?**
  _`scan_and_draft()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.12424242424242424 - nodes in this community are weakly interconnected._
- **Why does `Code map (`backend/app/`)` connect `services.py` to `models.py`, `personalize.py`?**
  _High betweenness centrality (0.150) - this node is a cross-community bridge._