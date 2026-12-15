# Graph Report - intelligent-staff-email-automation  (2026-12-16)

## Corpus Check
- 20 files · ~32,738 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .csv 1)

## Summary
- 236 nodes · 621 edges · 12 communities (10 shown, 2 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 91 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `267a91a9`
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
- sample-data.js

## God Nodes (most connected - your core abstractions)
1. `Draft` - 28 edges
2. `scan_and_draft()` - 28 edges
3. `Staff` - 24 edges
4. `User` - 19 edges
5. `occasions_for()` - 19 edges
6. `dispatch_due()` - 16 edges
7. `bindEvents()` - 16 edges
8. `import_file()` - 15 edges
9. `Base` - 14 edges
10. `Rule` - 14 edges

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

## Communities (12 total, 2 thin omitted)

### Community 0 - "test_core.py"
Cohesion: 0.09
Nodes (20): Occasion, occasions_for(), safe_date(), service_duration_text(), years_of_service(), build_context(), draft_email(), guard() (+12 more)

### Community 1 - "main.py"
Cohesion: 0.12
Nodes (28): current_user(), require(), User, get_db(), _act(), analytics(), approve(), audit_log() (+20 more)

### Community 2 - "models.py"
Cohesion: 0.16
Nodes (10): main(), Base, ensure_columns(), make_engine(), lifespan(), Template, seed_defaults(), db() (+2 more)

### Community 3 - "services.py"
Cohesion: 0.15
Nodes (28): AuditLog, Draft, Rule, approve(), audit(), cancel(), dispatch_due(), edit() (+20 more)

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
Cohesion: 0.17
Nodes (7): local_now(), today(), Conventions, Keys (`.env`), Run, Start here, Status and next work

### Community 10 - "app.js"
Cohesion: 0.15
Nodes (27): addAuditEntry(), bindEvents(), ensureStationeryPreview(), escapeHtml(), fillPlaceholders(), formatSignOffWithSender(), formatSubjectWithSender(), getCelebrationLayer() (+19 more)

### Community 11 - "sample-data.js"
Cohesion: 0.50
Nodes (3): INITIAL_AUDIT_LOGS, INITIAL_MILESTONES, INITIAL_TEMPLATES

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Start here` connect `today` to `app.js`?**
  _High betweenness centrality (0.217) - this node is a cross-community bridge._
- **Are the 22 inferred relationships involving `Draft` (e.g. with `analytics()` and `draft_out()`) actually correct?**
  _`Draft` has 22 INFERRED edges - model-reasoned connections that need verification._
- **Should `test_core.py` be split into smaller, more focused modules?**
  _Cohesion score 0.09009009009009009 - nodes in this community are weakly interconnected._
- **Why does `escapeHtml()` connect `app.js` to `today`?**
  _High betweenness centrality (0.211) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `scan_and_draft()` (e.g. with `Rule` and `Staff`) actually correct?**
  _`scan_and_draft()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.11515151515151516 - nodes in this community are weakly interconnected._
- **Why does `Code map (`backend/app/`)` connect `services.py` to `test_core.py`, `today`?**
  _High betweenness centrality (0.122) - this node is a cross-community bridge._