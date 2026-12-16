# Graph Report - intelligent-staff-email-automation  (2026-12-16)

## Corpus Check
- 19 files · ~54,978 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .csv 1)

## Summary
- 308 nodes · 911 edges · 11 communities (9 shown, 2 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 136 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `cb2df735`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- CLAUDE.md
- main.py
- models.py
- services.py
- graph.py
- importer.py
- Intelligent Staff Email Personalization & Automation System
- app.js
- services.py

## God Nodes (most connected - your core abstractions)
1. `Draft` - 40 edges
2. `scan_and_draft()` - 34 edges
3. `Staff` - 29 edges
4. `User` - 22 edges
5. `bindEvents()` - 21 edges
6. `occasions_for()` - 20 edges
7. `approve()` - 20 edges
8. `dispatch_due()` - 18 edges
9. `add_staff()` - 18 edges
10. `import_file()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Load the staff data` --references--> `dispatch()`  [INFERRED]
  README.md → backend/app/main.py
- `Status and next work` --references--> `occasions_for()`  [INFERRED]
  CLAUDE.md → backend/app/milestones.py
- `Start here` --references--> `main()`  [INFERRED]
  CLAUDE.md → backend/app/cli.py
- `Contributing` --references--> `main()`  [INFERRED]
  README.md → backend/app/cli.py
- `Rules that must not break` --references--> `Draft`  [INFERRED]
  CLAUDE.md → backend/app/models.py

## Import Cycles
- None detected.

## Communities (11 total, 2 thin omitted)

### Community 0 - "CLAUDE.md"
Cohesion: 0.29
Nodes (5): Keys (`.env`), Run, Start here, Status and next work, CAN

### Community 1 - "main.py"
Cohesion: 0.12
Nodes (34): current_user(), require(), User, _act(), analytics(), approve(), ApproveBody, audit_log() (+26 more)

### Community 2 - "models.py"
Cohesion: 0.11
Nodes (17): main(), Base, ensure_columns(), get_db(), make_engine(), lifespan(), Rule, Template (+9 more)

### Community 3 - "services.py"
Cohesion: 0.11
Nodes (38): occasions_for(), AuditLog, Draft, TemplateError, scan_and_draft(), add_staff(), _many_birthdays(), person() (+30 more)

### Community 4 - "graph.py"
Cohesion: 0.27
Nodes (3): is_live(), send_mail(), _token()

### Community 5 - "importer.py"
Cohesion: 0.18
Nodes (9): import_file(), map_headers(), norm(), parse_bool(), parse_date(), _read_csv(), _read_xlsx(), _text() (+1 more)

### Community 6 - "Intelligent Staff Email Personalization & Automation System"
Cohesion: 0.14
Nodes (13): API key slots (`.env`), Backend, Contributing, Dashboard, Intelligent Staff Email Personalization & Automation System, Load the staff data, Main Modules, Project Workflow (+5 more)

### Community 10 - "app.js"
Cohesion: 0.09
Nodes (64): api(), applyRoleVisibility(), approveDraft(), AUDIT_LABELS, bindEvents(), bulkApprove(), bulkReject(), checkedDrafts() (+56 more)

### Community 11 - "services.py"
Cohesion: 0.07
Nodes (29): Occasion, safe_date(), service_duration_text(), service_length(), years_of_service(), local_now(), build_context(), draft_email() (+21 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `main()` connect `models.py` to `CLAUDE.md`, `services.py`, `importer.py`, `Intelligent Staff Email Personalization & Automation System`, `services.py`?**
  _High betweenness centrality (0.324) - this node is a cross-community bridge._
- **Are the 34 inferred relationships involving `Draft` (e.g. with `analytics()` and `audit_log()`) actually correct?**
  _`Draft` has 34 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.11510204081632654 - nodes in this community are weakly interconnected._
- **Why does `escapeHtml()` connect `app.js` to `CLAUDE.md`, `Intelligent Staff Email Personalization & Automation System`?**
  _High betweenness centrality (0.247) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `scan_and_draft()` (e.g. with `Rule` and `Staff`) actually correct?**
  _`scan_and_draft()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.10952380952380952 - nodes in this community are weakly interconnected._
- **Why does `Start here` connect `CLAUDE.md` to `models.py`, `app.js`?**
  _High betweenness centrality (0.213) - this node is a cross-community bridge._