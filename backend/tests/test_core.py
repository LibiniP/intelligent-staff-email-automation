from datetime import date, datetime, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy.orm import sessionmaker

from app import graph, services
from app.db import Base, make_engine
from app.milestones import occasions_for, service_duration_text, years_of_service
from app.models import Draft, Staff
from app.personalize import TemplateError, guard
from app.seed import seed_defaults


def person(joining, birth=None, retire=None):
    return SimpleNamespace(joining_date=joining, birth_date=birth, retirement_date=retire)


@pytest.fixture
def db():
    engine = make_engine("sqlite://")
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine, expire_on_commit=False)()
    seed_defaults(s)
    graph.MOCK_OUTBOX.clear()
    # approval checks lateness against this clock; the older tests use occasions in 2026, so keep it before them
    mp = pytest.MonkeyPatch()
    mp.setattr(services, "clock", lambda: datetime(2026, 1, 1, 9, 0))
    yield s
    mp.undo()
    s.close()
    engine.dispose()


def add_staff(db, **kw):
    base = dict(employee_id="E1", name="Test Person", email="t@example.test",
                department="Physics", designation="Lecturer", joining_date=date(2000, 1, 1))
    base.update(kw)
    s = Staff(**base)
    db.add(s)
    db.commit()
    return s


# ---- milestone logic ----
def test_silver_jubilee_at_25_years():
    occ = occasions_for(person(date(2001, 6, 1)), date(2026, 5, 30), 7)
    assert [(o.kind, o.years) for o in occ] == [("silver_jubilee", 25)]


def test_plain_anniversary_and_milestone():
    assert occasions_for(person(date(2020, 6, 1)), date(2026, 6, 1), 0)[0].kind == "joining_anniversary"
    assert occasions_for(person(date(2016, 6, 1)), date(2026, 6, 1), 0)[0].kind == "service_milestone"


def test_no_anniversary_in_joining_year():
    assert occasions_for(person(date(2026, 6, 1)), date(2026, 6, 1), 0) == []


def test_leap_day_birthday_on_feb_28_in_normal_year():
    occ = occasions_for(person(date(2010, 1, 1), birth=date(1980, 2, 29)), date(2027, 2, 27), 3)
    assert occ[0].kind == "birthday" and occ[0].on == date(2027, 2, 28)


def test_window_across_new_year():
    occ = occasions_for(person(date(2010, 6, 1), birth=date(1980, 1, 2)), date(2026, 12, 30), 5)
    assert occ[0].on == date(2027, 1, 2)


# ---- guard ----
def test_guard_blocks_invented_number():
    ctx = {"name": "Asha", "years": "25", "duration": "25 years"}
    assert guard("Dear Asha, 25 years!", ctx) == []
    assert guard("Dear Asha, 30 years!", ctx) != []
    assert guard("Dear Someone, 25 years", ctx) != []
    assert guard("Dear Asha, $department", ctx) != []


# ---- pipeline ----
def test_scan_creates_one_draft_and_no_duplicates(db):
    add_staff(db, joining_date=date(2001, 6, 1))
    today = date(2026, 5, 30)
    assert len(services.scan_and_draft(db, today)) == 1
    assert len(services.scan_and_draft(db, today)) == 0
    d = db.query(Draft).one()
    assert d.occasion == "silver_jubilee" and "25" in d.subject and d.status == "pending"


def test_opted_out_staff_get_nothing(db):
    add_staff(db, joining_date=date(2001, 6, 1), opted_out=True)
    assert services.scan_and_draft(db, date(2026, 5, 30)) == []


def test_birthday_auto_schedules_but_jubilee_needs_approval(db):
    add_staff(db, birth_date=date(1980, 6, 2), joining_date=date(2001, 6, 2))
    services.scan_and_draft(db, date(2026, 6, 1))
    status = {d.occasion: d.status for d in db.query(Draft)}
    assert status["birthday"] == "scheduled"
    assert status["silver_jubilee"] == "pending"


def test_full_flow_approve_then_send(db):
    add_staff(db, joining_date=date(2001, 6, 1))
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    services.dispatch_due(db, datetime(2026, 6, 1, 12))
    assert graph.MOCK_OUTBOX == []  # not approved, not sent
    services.approve(db, d.id, "reviewer1")
    assert services.dispatch_due(db, datetime(2026, 5, 31, 12)) == 0  # too early
    assert services.dispatch_due(db, datetime(2026, 6, 1, 9, 1)) == 1
    assert len(graph.MOCK_OUTBOX) == 1 and d.status == "sent"
    assert services.dispatch_due(db, datetime(2026, 6, 2)) == 0  # never twice
    actions = [a.action for a in db.query(services.AuditLog).filter_by(draft_id=d.id)]
    assert actions == ["generated", "approved", "scheduled", "claimed", "sent"]


def test_reject_and_cancel(db):
    add_staff(db, joining_date=date(2001, 6, 1))
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    services.reject(db, d.id, "hr", "duplicate request")
    with pytest.raises(ValueError):
        services.approve(db, d.id, "hr")


def test_failed_send_is_recorded(db, monkeypatch):
    add_staff(db, joining_date=date(2001, 6, 1))
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    services.approve(db, d.id, "hr")
    monkeypatch.setattr(graph, "send_mail", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")))
    services.dispatch_due(db, datetime(2026, 6, 1, 9, 30))
    assert d.status == "failed" and "boom" in d.error


# ---- CSV import ----
def test_csv_import_aliases_dates_and_bad_rows(db, tmp_path):
    from app.importer import import_csv

    f = tmp_path / "s.csv"
    f.write_text(
        "Emp ID,Full Name,Official Email,Dept,Role,DOJ,DOB\n"
        "A1,Asha M,asha@example.test,Physics,Professor,01/06/2001,14-03-1975\n"
        "A2,No Email,,Physics,Professor,01/06/2001,\n"
        "A3,Bad Date,b@example.test,Physics,Professor,not-a-date,\n",
        encoding="utf-8-sig",
    )
    r = import_csv(db, str(f))
    assert (r["created"], len(r["errors"])) == (1, 2)
    s = db.query(Staff).one()
    assert s.joining_date == date(2001, 6, 1) and s.birth_date == date(1975, 3, 14)
    assert import_csv(db, str(f))["updated"] == 1  # re-run updates, no duplicate


def test_csv_missing_required_column(db, tmp_path):
    from app.importer import import_csv

    f = tmp_path / "s.csv"
    f.write_text("name,email\nA,a@b.c\n")
    with pytest.raises(ValueError, match="missing columns"):
        import_csv(db, str(f))


def test_reimport_without_optout_column_keeps_optout(db, tmp_path):
    from app.importer import import_csv

    add_staff(db, employee_id="A1", opted_out=True)
    f = tmp_path / "s.csv"
    f.write_text("employee_id,name,email,department,designation,joining_date\nA1,T,t@example.test,Physics,Lecturer,2000-01-01\n")
    import_csv(db, str(f))
    assert db.query(Staff).one().opted_out is True


def test_approve_without_rule_row_still_schedules(db):
    from app.models import Rule

    add_staff(db, joining_date=date(2001, 6, 1))
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    db.query(Rule).filter_by(occasion="silver_jubilee").delete()
    db.commit()
    services.approve(db, d.id, "hr")
    assert d.status == "scheduled" and d.scheduled_for.hour == 9


# ---- bug-fix regressions ----
def test_template_typo_never_becomes_a_draft(db):
    from app.models import AuditLog, Template

    t = db.query(Template).filter_by(occasion="silver_jubilee").one()
    t.body = "Dear $nmae, well done."
    db.commit()
    add_staff(db, joining_date=date(2001, 6, 1))
    assert services.scan_and_draft(db, date(2026, 5, 30)) == []
    assert db.query(Draft).count() == 0
    assert db.query(AuditLog).filter_by(action="generation_failed").count() == 1


def test_parallel_duplicate_does_not_undo_other_drafts(db, monkeypatch):
    """Another scan inserts B's draft after our duplicate check but before our insert."""
    from sqlalchemy import insert

    from app import personalize

    add_staff(db, employee_id="A", joining_date=date(2001, 6, 1))
    b = add_staff(db, employee_id="B", joining_date=date(2016, 6, 1), email="b@example.test")
    real = personalize.draft_email

    def racing(tmpl, staff, occ):
        if staff.id == b.id:  # collide on the second one, while A's draft is still uncommitted
            db.execute(insert(Draft).values(staff_id=b.id, occasion=occ.kind, occasion_year=occ.year,
                                            occasion_date=occ.on, subject="x", body="x", status="pending"))
        return real(tmpl, staff, occ)

    monkeypatch.setattr(services, "draft_email", racing)
    created = services.scan_and_draft(db, date(2026, 5, 30))
    assert [d.staff_id for d in created] == [1]
    assert db.query(Draft).count() == 2  # A's draft survived B's collision


def test_crash_mid_dispatch_keeps_earlier_sends_marked(db, monkeypatch):
    add_staff(db, employee_id="A", joining_date=date(2001, 6, 1))
    add_staff(db, employee_id="B", joining_date=date(2016, 6, 1), email="b@example.test")
    services.scan_and_draft(db, date(2026, 5, 30))
    for d in db.query(Draft):
        services.approve(db, d.id, "hr")
    calls = []

    def flaky(to, *a, **k):
        calls.append(to)
        if len(calls) == 2:
            raise KeyboardInterrupt  # process killed mid-loop
    monkeypatch.setattr(graph, "send_mail", flaky)
    with pytest.raises(KeyboardInterrupt):
        services.dispatch_due(db, datetime(2026, 6, 1, 9, 30))
    db.rollback()
    assert db.query(Draft).filter_by(status="sent").count() == 1


def test_api_validation_and_auth(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app import db as dbmod, main

    engine = make_engine(f"sqlite:///{tmp_path}/api.db")
    monkeypatch.setattr(main, "engine", engine)
    S = sessionmaker(bind=engine, expire_on_commit=False)
    monkeypatch.setattr(main, "SessionLocal", S)

    def get_db():
        with S() as s:
            yield s
    main.app.dependency_overrides[dbmod.get_db] = get_db
    try:
        with TestClient(main.app) as c:
            hr = {"X-User": "t", "X-Role": "hr"}
            assert c.get("/api/drafts").status_code == 401
            bad_rule = {"enabled": True, "days_ahead": 7, "requires_approval": True, "send_hour": 25}
            assert c.put("/api/rules/birthday", json=bad_rule, headers=hr).status_code == 422
            assert c.put("/api/templates/1", json={"subject": "Hi $name", "body": "Dear $nmae"}, headers=hr).status_code == 422
            assert c.put("/api/templates/1", json={"subject": "Hi $name", "body": "Dear $name"}, headers=hr).status_code == 200
            assert c.get("/api/upcoming?days=5000", headers=hr).status_code == 422
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()


def test_excel_multi_sheet_import(db, tmp_path):
    import openpyxl
    from app.importer import import_file

    wb = openpyxl.Workbook()
    head = ["staff_id", "title", "first_name", "last_name", "category", "designation", "department",
            "date_of_birth", "joining_date", "employment_status", "email", "opt_out"]
    ws = wb.active
    ws.title = "FACULTY"
    ws.append(head)
    ws.append(["F1", "Dr.", "Kavi", "Toor", "FACULTY", "Professor", "Physics", "1980-01-02", "2001-06-01", "ACTIVE", "k@example.test", "N"])
    ws.append(["F2", "Mr.", "Old", "Timer", "FACULTY", "Professor", "Physics", "1960-01-02", date(1990, 6, 1), "RETIRED", "o@example.test", "N"])
    ws2 = wb.create_sheet("ADMIN")
    ws2.append(head)
    ws2.append(["A1", "Ms.", "Ann", "Clerk", "ADMIN", "Clerk", "Registrar", "1990-03-03", "2015-01-01", "ON_LEAVE", "a@example.test", "Y"])
    wb.create_sheet("README").append(["Notes", None])
    path = tmp_path / "s.xlsx"
    wb.save(path)

    r = import_file(db, str(path))
    assert (r["created"], r["errors"]) == (3, [])
    by = {s.employee_id: s for s in db.query(Staff)}
    assert by["F1"].name == "Kavi Toor" and by["F1"].title == "Dr." and by["F1"].category == "FACULTY"
    assert by["F2"].active is False and by["F2"].joining_date == date(1990, 6, 1)  # retired: no emails
    assert by["A1"].active is True and by["A1"].opted_out is True  # on leave still active; opt-out honoured
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    assert d.occasion == "silver_jubilee" and "Dr. Kavi Toor" in d.body


def test_nothing_after_retirement_date_but_retirement_itself_is_found():
    p = person(date(2001, 6, 1), birth=date(1966, 11, 5), retire=date(2026, 10, 31))
    kinds = [(o.kind, o.on) for o in occasions_for(p, date(2026, 10, 24), 20)]
    assert kinds == [("retirement", date(2026, 10, 31))]  # Nov 5 birthday is after retiring: dropped
    # a milestone landing on the retirement day itself is still wished
    q = person(date(2001, 10, 31), retire=date(2026, 10, 31))
    assert {o.kind for o in occasions_for(q, date(2026, 10, 24), 10)} == {"silver_jubilee", "retirement"}
    # long after retiring: nothing at all
    assert occasions_for(p, date(2027, 10, 1), 60) == []


def test_retirement_draft_needs_approval_and_uses_service_years(db):
    add_staff(db, joining_date=date(2001, 6, 1), retirement_date=date(2026, 10, 31))
    services.scan_and_draft(db, date(2026, 10, 24))
    d = db.query(Draft).filter_by(occasion="retirement").one()
    assert d.status == "pending" and "25 years" in d.body


def test_old_database_gets_new_columns(tmp_path):
    from sqlalchemy import inspect, text
    from app.db import ensure_columns

    engine = make_engine(f"sqlite:///{tmp_path}/old.db")
    with engine.begin() as c:  # a staff table from before title/category/employment_status existed
        c.execute(text("CREATE TABLE staff (id INTEGER PRIMARY KEY, employee_id VARCHAR(32), name VARCHAR(120), "
                       "preferred_name VARCHAR(120), email VARCHAR(200), department VARCHAR(120), "
                       "designation VARCHAR(120), joining_date DATE, birth_date DATE, retirement_date DATE, "
                       "active BOOLEAN, opted_out BOOLEAN)"))
        c.execute(text("INSERT INTO staff (employee_id,name,email,department,designation,joining_date,active,opted_out) "
                       "VALUES ('E1','Old','o@example.test','Phys','Lect','2000-01-01',1,0)"))
    ensure_columns(engine)
    cols = {c["name"] for c in inspect(engine).get_columns("staff")}
    assert {"title", "category", "employment_status"} <= cols
    S = sessionmaker(bind=engine)()
    assert S.query(Staff).one().title is None  # old row still readable
    S.close()
    engine.dispose()


def test_bad_second_sheet_keeps_nothing_and_float_ids_clean(db, tmp_path):
    import openpyxl
    from app.importer import import_file

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "A"
    ws.append(["staff_id", "first_name", "last_name", "email", "department", "designation", "joining_date"])
    ws.append([10051.0, "N", "I", "n@example.test", "Phys", "Lect", "2001-06-01"])
    wb.create_sheet("B").append(["staff_id", "first_name"])
    path = tmp_path / "s.xlsx"
    wb.save(path)
    with pytest.raises(ValueError, match="missing columns"):
        import_file(db, str(path))
    assert db.query(Staff).count() == 0  # sheet A rolled back with the failure
    del wb["B"]
    wb.save(path)
    import_file(db, str(path))
    assert db.query(Staff).one().employee_id == "10051"


# ---- dashboard API ----
def test_regenerate_uses_edited_template_and_keeps_guard(db):
    from app.models import Template

    add_staff(db, joining_date=date(2001, 6, 1), department="Physics")
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    t = db.query(Template).filter_by(occasion="silver_jubilee").one()
    t.body = "Dear $name, $years years in $department. Thank you."
    db.commit()
    services.regenerate(db, d.id, "hr")
    assert d.body == "Dear Test Person, 25 years in Physics. Thank you."
    t.body = "Dear $nmae"
    db.commit()
    with pytest.raises(ValueError, match="placeholder"):
        services.regenerate(db, d.id, "hr")
    services.approve(db, d.id, "hr")
    with pytest.raises(ValueError, match="not pending"):
        services.regenerate(db, d.id, "hr")  # approved text is never rewritten


def test_approve_with_custom_time_and_past_time_rejected(db, monkeypatch):
    from app import models

    add_staff(db, joining_date=date(2001, 6, 1))
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    monkeypatch.setattr(services, "local_now", lambda: datetime(2026, 5, 30, 10, 0))
    monkeypatch.setattr(models, "local_now", lambda: datetime(2026, 5, 30, 10, 0))
    with pytest.raises(ValueError, match="past"):
        services.approve(db, d.id, "hr", datetime(2026, 5, 29, 9, 0))
    assert d.status == "pending"
    services.approve(db, d.id, "hr", datetime(2026, 6, 1, 11, 30))
    assert d.status == "scheduled" and d.scheduled_for == datetime(2026, 6, 1, 11, 30)


def test_dashboard_endpoints(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app import db as dbmod, main

    engine = make_engine(f"sqlite:///{tmp_path}/ui.db")
    monkeypatch.setattr(main, "engine", engine)
    S = sessionmaker(bind=engine, expire_on_commit=False)
    monkeypatch.setattr(main, "SessionLocal", S)

    def get_db():
        with S() as s:
            yield s
    main.app.dependency_overrides[dbmod.get_db] = get_db
    try:
        with TestClient(main.app) as c:
            hr = {"X-User": "Dr. Reviewer", "X-Role": "hr"}
            with S() as s:
                today = services.today()
                s.add(Staff(employee_id="E1", name="Asha Menon", title="Dr.", email="asha@example.test",
                            department="Physics", designation="Professor",
                            joining_date=date(today.year - 25, today.month, today.day)))
                s.commit()
            assert c.post("/api/jobs/scan", headers=hr).json()["created"] == 1
            d = c.get("/api/drafts", headers=hr).json()[0]
            assert d["staff_full"] == "Dr. Asha Menon" and d["designation"] == "Professor"
            assert d["to"] == "a***@example.test"
            assert c.post(f"/api/drafts/{d['id']}/regenerate", headers=hr).status_code == 200
            later = f"{today.year + 1}-01-01T10:15"
            r = c.post(f"/api/drafts/{d['id']}/approve", json={"scheduled_for": later}, headers=hr)
            assert r.status_code == 200 and r.json()["scheduled_for"].startswith(later)
            audit = c.get("/api/audit", headers=hr).json()
            assert audit[0]["staff"] == "Dr. Asha Menon" and audit[0]["occasion"] == "silver_jubilee"
            a = c.get("/api/analytics", headers=hr).json()
            assert a["total"] == 1 and a["audit_records"] == len(audit)
            # approve with no body still works (rule send hour)
            assert c.post("/api/drafts/999/approve", headers=hr).status_code == 409
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()


# ---- WP1: correctness ----
@pytest.mark.parametrize("joining, on, years, text", [
    (date(2001, 8, 15), date(2026, 1, 10), 24, "24 years and 4 months"),
    (date(2001, 8, 15), date(2026, 8, 14), 24, "24 years and 11 months"),
    (date(2001, 8, 15), date(2026, 8, 15), 25, "25 years"),
    (date(2000, 2, 29), date(2027, 2, 28), 27, "27 years"),
    (date(2000, 2, 29), date(2028, 2, 28), 27, "27 years and 11 months"),
    (date(2026, 1, 5), date(2026, 12, 20), 0, "11 months"),
    (date(2026, 1, 5), date(2026, 1, 20), 0, "less than a month"),
])
def test_service_counts_only_completed_time(joining, on, years, text):
    assert years_of_service(joining, on) == years
    assert service_duration_text(joining, on) == text


def test_leap_day_joiner_gets_anniversary_on_feb_28():
    occ = occasions_for(person(date(2000, 2, 29)), date(2027, 2, 28), 0)
    assert [(o.kind, o.years) for o in occ] == [("joining_anniversary", 27)]


def test_retirement_draft_never_rounds_up(db):
    add_staff(db, joining_date=date(2001, 8, 15), retirement_date=date(2026, 1, 10))
    services.scan_and_draft(db, date(2026, 1, 1))
    body = db.query(Draft).filter_by(occasion="retirement").one().body
    assert "24 years and 4 months" in body and "25" not in body


@pytest.mark.parametrize("subject, body", [
    ("Hi", "Dear $name"), ("Hi {{name}}", "Text"), ("Hi", "   "), ("  ", "Text"), ("x" * 201, "Text"),
])
def test_bad_text_cannot_be_edited_approved_or_sent(db, subject, body):
    add_staff(db, joining_date=date(2001, 6, 1))
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    with pytest.raises(TemplateError):
        services.edit(db, d.id, "hr", subject, body)
    d.subject, d.body = subject, body  # as if saved before the check existed
    db.commit()
    with pytest.raises(TemplateError):
        services.approve(db, d.id, "hr")
    assert d.status == "pending"
    d.status, d.scheduled_for = "scheduled", datetime(2026, 6, 1, 9)
    db.commit()
    assert services.dispatch_due(db, datetime(2026, 6, 1, 9, 30)) == 0
    assert d.status == "failed" and graph.MOCK_OUTBOX == []


# ---- WP5: review screen (bulk actions, reject reasons, AI drafts) ----
def _many_birthdays(db, n, today=date(2026, 5, 30)):
    from app.models import Rule

    db.query(Rule).filter_by(occasion="birthday").one().requires_approval = True
    bday = today + timedelta(days=1)
    for i in range(n):
        db.add(Staff(employee_id=f"B{i}", name=f"Person {i}", email=f"p{i}@example.test", department="Physics",
                     designation="Lecturer", joining_date=date(2020, 1, 1),
                     birth_date=date(1992, bday.month, bday.day)))  # 1992 is a leap year, so 29 Feb works
    db.commit()
    services.scan_and_draft(db, today)
    return [d.id for d in db.query(Draft).order_by(Draft.id)]


def test_bulk_approve_fifty_with_one_shared_batch(db):
    from app.models import AuditLog

    ids = _many_birthdays(db, 50)
    r = services.bulk_approve(db, ids, "hr")
    assert all(x["ok"] for x in r["results"]) and len(r["results"]) == 50
    assert db.query(Draft).filter_by(status="scheduled").count() == 50
    approved = db.query(AuditLog).filter_by(action="approved").all()
    assert len(approved) == 50 and {a.detail for a in approved} == {f"batch {r['batch']}"}


def test_bulk_approve_one_bad_draft_does_not_block_the_rest(db):
    ids = _many_birthdays(db, 50)
    bad = db.get(Draft, ids[7])
    bad.body = "Dear $name, happy birthday"  # as if saved before validation existed
    db.commit()
    r = services.bulk_approve(db, ids, "hr")
    failed = [x for x in r["results"] if not x["ok"]]
    assert len(failed) == 1 and failed[0]["id"] == ids[7] and "placeholder" in failed[0]["error"]
    assert db.query(Draft).filter_by(status="scheduled").count() == 49
    assert db.get(Draft, ids[7]).status == "pending"


def test_reject_needs_a_reason_and_keeps_it(db):
    ids = _many_birthdays(db, 3)
    with pytest.raises(ValueError, match="reason"):
        services.reject(db, ids[0], "hr", "   ")
    with pytest.raises(ValueError, match="reason"):
        services.bulk_reject(db, ids, "hr", "")
    services.reject(db, ids[0], "hr", "wrong department")
    r = services.bulk_reject(db, ids, "hr", "duplicate")
    assert [x["ok"] for x in r["results"]] == [False, True, True]  # the first was already rejected
    assert db.get(Draft, ids[0]).rejection_reason == "wrong department"
    assert db.get(Draft, ids[1]).rejection_reason == "duplicate"


def test_ai_drafts_keep_template_text_and_need_confirmation_in_bulk(db, monkeypatch):
    from app import personalize

    monkeypatch.setattr(personalize, "_llm_polish",
                        lambda subject, body, ctx, occ: body.replace("Wishing you", "We wish you"))
    from app.models import Rule

    db.query(Rule).filter_by(occasion="birthday").one().ai_polish = True
    db.commit()
    ids = _many_birthdays(db, 2)
    d = db.get(Draft, ids[0])
    assert d.generated_by == "llm" and d.template_text.startswith("Dear Person 0")
    assert "Wishing you" in d.template_text and "We wish you" in d.body
    r = services.bulk_approve(db, ids, "hr")
    assert not any(x["ok"] for x in r["results"]) and "AI-assisted" in r["results"][0]["error"]
    r = services.bulk_approve(db, ids, "hr", confirm_ai=True)
    assert all(x["ok"] for x in r["results"])


def test_bulk_api_roles_and_validation(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from app import db as dbmod, main

    engine = make_engine(f"sqlite:///{tmp_path}/bulk.db")
    monkeypatch.setattr(main, "engine", engine)
    S = sessionmaker(bind=engine, expire_on_commit=False)
    monkeypatch.setattr(main, "SessionLocal", S)

    def get_db():
        with S() as s:
            yield s
    main.app.dependency_overrides[dbmod.get_db] = get_db
    try:
        with TestClient(main.app) as c:
            with S() as s:
                ids = _many_birthdays(s, 3, today=services.today())
            hr = {"X-User": "Reviewer", "X-Role": "reviewer"}
            coord = {"X-User": "Coord", "X-Role": "coordinator"}
            assert c.post("/api/drafts/bulk-approve", json={"ids": ids}, headers=coord).status_code == 403
            assert c.post(f"/api/drafts/{ids[0]}/reject", json={"reason": ""}, headers=hr).status_code == 422
            assert c.post(f"/api/drafts/{ids[0]}/reject", headers=hr).status_code == 422
            assert c.post("/api/drafts/bulk-reject", json={"ids": ids[:1], "reason": "test"}, headers=hr).json()["results"][0]["ok"]
            r = c.post("/api/drafts/bulk-approve", json={"ids": ids}, headers=hr).json()
            assert [x["ok"] for x in r["results"]] == [False, True, True]
            d = c.get("/api/drafts", headers=hr).json()
            assert {x["status"] for x in d} == {"rejected", "scheduled"}
            assert next(x for x in d if x["status"] == "rejected")["rejection_reason"] == "test"
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()


# ---- WP2: safe dispatch ----
def scheduled(db, **kw):
    add_staff(db, joining_date=date(2001, 6, 1), **kw)
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    services.approve(db, d.id, "hr")
    return d


DUE = datetime(2026, 6, 1, 9, 30)  # half an hour after the 09:00 schedule: still on time


def test_second_dispatch_during_a_send_does_not_resend(db, monkeypatch):
    d = scheduled(db)
    calls, inner = [], []
    other = sessionmaker(bind=db.get_bind(), expire_on_commit=False)

    def send(*a, **k):
        calls.append(a)
        with other() as s:  # worker running while the button is mid-send
            inner.append(services.dispatch_due(s, DUE))

    monkeypatch.setattr(graph, "send_mail", send)
    assert services.dispatch_due(db, DUE) == 1
    assert (len(calls), inner, d.status) == (1, [0], "sent")


def test_killed_after_send_becomes_needs_check_and_is_not_resent(db, monkeypatch):
    d = scheduled(db)
    calls = []

    def killed(*a, **k):
        calls.append(a)  # Graph took the mail, then the process died
        raise KeyboardInterrupt

    monkeypatch.setattr(graph, "send_mail", killed)
    with pytest.raises(KeyboardInterrupt):
        services.dispatch_due(db, DUE)
    db.rollback()
    assert services.dispatch_due(db, DUE) == 0
    db.refresh(d)
    assert d.status == "sending"  # too recent to judge
    with pytest.raises(ValueError):
        services.cancel(db, d.id, "hr")
    d.claimed_at -= services.STALE_AFTER * 2
    db.commit()
    assert services.dispatch_due(db, DUE) == 0
    db.refresh(d)
    assert d.status == "needs_check" and len(calls) == 1
    with pytest.raises(ValueError):
        services.retry(db, d.id, "hr")


def test_failed_is_audited_and_only_resent_by_manual_retry(db, monkeypatch):
    d = scheduled(db)

    def boom(*a, **k):
        raise RuntimeError("graph says no")

    monkeypatch.setattr(graph, "send_mail", boom)
    services.dispatch_due(db, DUE)
    assert d.status == "failed" and d.error == "graph says no"
    monkeypatch.undo()
    assert services.dispatch_due(db, DUE) == 0 and graph.MOCK_OUTBOX == []
    services.retry(db, d.id, "hr")
    assert services.dispatch_due(db, DUE) == 1 and d.status == "sent" and d.error is None
    actions = [a.action for a in db.query(services.AuditLog).filter_by(draft_id=d.id).order_by(services.AuditLog.id)]
    assert actions[-5:] == ["claimed", "failed", "retried", "claimed", "sent"]


def test_opted_out_after_approval_is_cancelled_not_sent(db):
    d = scheduled(db)
    db.query(Staff).one().opted_out = True
    db.commit()
    assert services.dispatch_due(db, DUE) == 0
    db.refresh(d)
    assert d.status == "cancelled" and graph.MOCK_OUTBOX == []
