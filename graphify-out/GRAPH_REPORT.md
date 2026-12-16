# Graph Report - intelligent-staff-email-automation  (2026-12-16)

## Corpus Check
- 19 files · ~54,898 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .csv 1)

## Summary
- 307 nodes · 908 edges · 11 communities (9 shown, 2 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 134 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `220b4955`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- occasions_for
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
- `Recent changes` --references--> `template_text()`  [INFERRED]
  README.md → backend/app/personalize.py
- `Start here` --references--> `main()`  [INFERRED]
  CLAUDE.md → backend/app/cli.py
- `Status and next work` --references--> `occasions_for()`  [INFERRED]
  CLAUDE.md → backend/app/milestones.py
- `Rules that must not break` --references--> `Draft`  [INFERRED]
  CLAUDE.md → backend/app/models.py

## Import Cycles
- None detected.

## Communities (11 total, 2 thin omitted)

### Community 0 - "occasions_for"
Cohesion: 0.15
Nodes (14): occasions_for(), person(), test_leap_day_birthday_on_feb_28_in_normal_year(), test_leap_day_joiner_gets_anniversary_on_feb_28(), test_no_anniversary_in_joining_year(), test_nothing_after_retirement_date_but_retirement_itself_is_found(), test_plain_anniversary_and_milestone(), test_silver_jubilee_at_25_years() (+6 more)

### Community 1 - "main.py"
Cohesion: 0.12
Nodes (34): current_user(), require(), User, _act(), analytics(), approve(), ApproveBody, audit_log() (+26 more)

### Community 2 - "models.py"
Cohesion: 0.10
Nodes (17): main(), Base, ensure_columns(), get_db(), make_engine(), lifespan(), local_now(), Template (+9 more)

### Community 3 - "services.py"
Cohesion: 0.13
Nodes (33): AuditLog, Draft, Rule, approve(), bulk_approve(), dispatch_due(), scan_and_draft(), schedule() (+25 more)

### Community 4 - "graph.py"
Cohesion: 0.43
Nodes (3): is_live(), send_mail(), _token()

### Community 5 - "importer.py"
Cohesion: 0.17
Nodes (9): import_file(), map_headers(), norm(), parse_bool(), parse_date(), _read_csv(), _read_xlsx(), _text() (+1 more)

### Community 6 - "Intelligent Staff Email Personalization & Automation System"
Cohesion: 0.14
Nodes (13): API key slots (`.env`), Backend, Dashboard, Intelligent Staff Email Personalization & Automation System, Load the staff data, Main Modules, Project Workflow, Recent changes (+5 more)

### Community 10 - "app.js"
Cohesion: 0.09
Nodes (64): api(), applyRoleVisibility(), approveDraft(), AUDIT_LABELS, bindEvents(), bulkApprove(), bulkReject(), checkedDrafts() (+56 more)

### Community 11 - "services.py"
Cohesion: 0.08
Nodes (24): Occasion, safe_date(), service_duration_text(), service_length(), years_of_service(), build_context(), draft_email(), guard() (+16 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Start here` connect `occasions_for` to `models.py`, `app.js`?**
  _High betweenness centrality (0.339) - this node is a cross-community bridge._
- **Are the 34 inferred relationships involving `Draft` (e.g. with `analytics()` and `audit_log()`) actually correct?**
  _`Draft` has 34 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.py` be split into smaller, more focused modules?**
  _Cohesion score 0.11510204081632654 - nodes in this community are weakly interconnected._
- **Why does `main()` connect `models.py` to `occasions_for`, `services.py`, `importer.py`?**
  _High betweenness centrality (0.315) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `scan_and_draft()` (e.g. with `Rule` and `Staff`) actually correct?**
  _`scan_and_draft()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **Should `models.py` be split into smaller, more focused modules?**
  _Cohesion score 0.1036036036036036 - nodes in this community are weakly interconnected._
- **Why does `escapeHtml()` connect `app.js` to `occasions_for`?**
  _High betweenness centrality (0.201) - this node is a cross-community bridge._