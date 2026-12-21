"""WP3: late and belated sends. Birthday rule: send hour 8. Times below are local (IST) and naive."""
from datetime import date, datetime

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker

from app import db as dbmod
from app import graph, services
from app.db import Base, make_engine
from app.models import AuditLog, Draft, Rule, Staff, Template
from app.seed import seed_defaults

OCCASION_8AM = datetime(2026, 6, 1, 8, 0)  # birthday on 1 June: due at 08:00


@pytest.fixture
def db():
    engine = make_engine("sqlite://")
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine, expire_on_commit=False)()
    seed_defaults(s)
    graph.MOCK_OUTBOX.clear()
    yield s
    s.close()
    engine.dispose()


@pytest.fixture
def at(monkeypatch):
    """Set the clock the approval check reads."""
    def set_now(when: datetime):
        monkeypatch.setattr(services, "clock", lambda: when)
    set_now(datetime(2026, 5, 20, 9, 0))
    return set_now


def staff(db, **kw):
    base = dict(employee_id="E1", name="Meera Pillai", email="m@example.test", department="Physics",
                designation="Lecturer", joining_date=date(2020, 1, 1))
    base.update(kw)
    s = Staff(**base)
    db.add(s)
    db.commit()
    return s


def birthday_scheduled(db, approval=False):
    """A birthday on 1 June. With approval=False the rule auto-schedules it for 08:00."""
    staff(db, birth_date=date(1990, 6, 1))
    if approval:
        db.query(Rule).filter_by(occasion="birthday").one().requires_approval = True
        db.commit()
    services.scan_and_draft(db, date(2026, 5, 29))
    return db.query(Draft).filter_by(occasion="birthday").one()


def actions(db, draft):
    return [a.action for a in db.query(AuditLog).filter_by(draft_id=draft.id).order_by(AuditLog.id)]


def detail(db, draft, action):
    return db.query(AuditLog).filter_by(draft_id=draft.id, action=action).one().detail


# ---- the three rows of the rule table ----
def test_on_time_up_to_one_hour_late_sends_normally(db):
    d = birthday_scheduled(db)
    assert d.scheduled_for == OCCASION_8AM
    assert services.dispatch_due(db, datetime(2026, 6, 1, 9, 0)) == 1  # exactly one hour late
    assert graph.MOCK_OUTBOX[0]["subject"] == "Happy Birthday, Dr. X!".replace("Dr. X", "Meera Pillai")
    assert d.status == "sent" and actions(db, d) == ["generated", "scheduled", "claimed", "sent"]


def test_ist_edge_scheduled_0900_dispatched_0930_is_normal(db, at):
    staff(db, joining_date=date(2020, 6, 1))  # 6th anniversary, 09:00 send hour
    services.scan_and_draft(db, date(2026, 5, 30))
    d = db.query(Draft).one()
    services.approve(db, d.id, "hr")
    assert d.scheduled_for == datetime(2026, 6, 1, 9, 0)
    assert services.dispatch_due(db, datetime(2026, 6, 1, 9, 30)) == 1
    assert "Belated" not in graph.MOCK_OUTBOX[0]["subject"] and actions(db, d)[-1] == "sent"


def test_inside_grace_window_goes_out_belated_with_the_approved_wording(db):
    d = birthday_scheduled(db)
    assert services.dispatch_due(db, datetime(2026, 6, 2, 4, 0)) == 1  # 20 hours late
    mail = graph.MOCK_OUTBOX[0]
    assert mail["subject"] == "Belated Happy Birthday, Meera Pillai!"
    assert "Please accept our belated birthday wishes." in mail["body"]
    assert mail["body"].startswith("Dear Meera Pillai,\n\nPlease accept our belated")
    assert "Thank you for everything" in mail["body"]  # the rest of the approved text is kept
    assert d.status == "sent" and d.subject == mail["subject"]  # the record matches what went out
    assert actions(db, d) == ["generated", "scheduled", "claimed", "sent_belated"]
    assert detail(db, d, "sent_belated").startswith("20.0 h")


def test_one_minute_past_the_hour_is_belated(db):
    d = birthday_scheduled(db)
    services.dispatch_due(db, datetime(2026, 6, 1, 9, 1))
    assert actions(db, d)[-1] == "sent_belated"


def test_past_the_grace_window_expires_and_nothing_is_sent(db):
    d = birthday_scheduled(db)
    assert services.dispatch_due(db, datetime(2026, 6, 4, 8, 0)) == 0  # server down 3 days
    assert d.status == "expired" and graph.MOCK_OUTBOX == []
    assert actions(db, d) == ["generated", "scheduled", "claimed", "expired"]
    assert "72.0 h late" in detail(db, d, "expired") and "48 h" in detail(db, d, "expired")
    assert services.dispatch_due(db, datetime(2026, 6, 4, 9, 0)) == 0  # and it stays that way


def test_the_grace_window_edge_is_inclusive(db):
    d = birthday_scheduled(db)
    assert services.dispatch_due(db, datetime(2026, 6, 3, 8, 0)) == 1  # exactly 48 h
    assert d.status == "sent"


# ---- grace is a per-rule setting ----
def test_each_rule_has_its_own_grace_window(db):
    d = birthday_scheduled(db)
    db.query(Rule).filter_by(occasion="birthday").one().grace_hours = 24
    db.commit()
    assert services.dispatch_due(db, datetime(2026, 6, 2, 14, 0)) == 0  # 30 h late, window is 24 h
    assert d.status == "expired"


def test_missing_grace_hours_means_the_48_hour_default():
    rule = Rule(occasion="birthday", send_hour=8, grace_hours=None)
    assert services.grace_hours(rule) == 48 and services.grace_hours(None) == 48
    assert services.lateness(rule, OCCASION_8AM, datetime(2026, 6, 3, 8, 0))[0] == "belated"
    assert services.lateness(rule, OCCASION_8AM, datetime(2026, 6, 3, 8, 1))[0] == "expired"


# ---- retirement and silver jubilee: a person must re-confirm ----
def _formal(db, kind):
    if kind == "silver_jubilee":
        staff(db, joining_date=date(2001, 6, 1))
        services.scan_and_draft(db, date(2026, 5, 30))
    else:
        staff(db, joining_date=date(2000, 1, 3), retirement_date=date(2026, 6, 1))
        services.scan_and_draft(db, date(2026, 5, 30))
    return db.query(Draft).filter_by(occasion=kind).one()


@pytest.mark.parametrize("kind", ["silver_jubilee", "retirement"])
def test_late_formal_greeting_goes_back_to_pending_not_out(db, at, kind):
    d = _formal(db, kind)
    services.approve(db, d.id, "hr")
    assert services.dispatch_due(db, datetime(2026, 6, 1, 20, 0)) == 0  # 11 h late
    assert d.status == "pending" and d.scheduled_for is None and d.claimed_by is None
    assert graph.MOCK_OUTBOX == []
    assert actions(db, d)[-1] == "reconfirm_needed" and "re-confirm" in detail(db, d, "reconfirm_needed")


@pytest.mark.parametrize("kind", ["silver_jubilee", "retirement"])
def test_re_confirming_sends_it_belated(db, at, kind):
    d = _formal(db, kind)
    services.approve(db, d.id, "hr")
    services.dispatch_due(db, datetime(2026, 6, 1, 20, 0))
    at(datetime(2026, 6, 1, 21, 0))
    services.approve(db, d.id, "hr")  # a person looks at it again and confirms
    assert d.belated_ok and d.scheduled_for == datetime(2026, 6, 1, 21, 0)
    assert services.dispatch_due(db, datetime(2026, 6, 1, 21, 5)) == 1
    assert "belated" in graph.MOCK_OUTBOX[0]["body"].lower()
    assert actions(db, d)[-1] == "sent_belated"


def test_a_formal_greeting_past_the_window_just_expires(db, at):
    d = _formal(db, "silver_jubilee")
    services.approve(db, d.id, "hr")
    assert services.dispatch_due(db, datetime(2026, 6, 5, 9, 0)) == 0
    assert d.status == "expired" and graph.MOCK_OUTBOX == []


# ---- approval after the occasion date ----
def test_approving_the_day_after_the_occasion_sends_belated(db, at):
    d = birthday_scheduled(db, approval=True)
    assert d.status == "pending"
    at(datetime(2026, 6, 2, 10, 0))  # 26 h after the occasion, inside the window
    services.approve(db, d.id, "hr")
    assert d.status == "scheduled" and d.belated_ok
    assert d.scheduled_for == datetime(2026, 6, 2, 10, 0)  # now, not the past
    assert "approved_belated" in actions(db, d)
    assert services.dispatch_due(db, datetime(2026, 6, 2, 10, 0)) == 1
    assert graph.MOCK_OUTBOX[0]["subject"].startswith("Belated")


def test_approving_beyond_the_window_expires_it(db, at):
    d = birthday_scheduled(db, approval=True)
    at(datetime(2026, 6, 5, 9, 0))
    with pytest.raises(services.ExpiredError):
        services.approve(db, d.id, "hr")
    db.expire_all()
    assert d.status == "expired" and actions(db, d)[-1] == "expired"
    assert services.dispatch_due(db, datetime(2026, 6, 5, 9, 0)) == 0 and graph.MOCK_OUTBOX == []


def test_bulk_approve_reports_an_expired_one_and_carries_on(db, at):
    d1 = birthday_scheduled(db, approval=True)
    staff(db, employee_id="E2", name="Ravi Nair", email="r@example.test", birth_date=date(1991, 6, 1))
    services.scan_and_draft(db, date(2026, 5, 29))
    d2 = db.query(Draft).filter_by(staff_id=2).one()
    d2.occasion_date = date(2026, 6, 10)  # this one is still ahead
    db.commit()
    at(datetime(2026, 6, 5, 9, 0))
    out = services.bulk_approve(db, [d1.id, d2.id], "hr")
    assert [(r["id"], r["ok"]) for r in out["results"]] == [(d1.id, False), (d2.id, True)]
    assert "expired" in out["results"][0]["error"]
    db.expire_all()
    assert d1.status == "expired" and d2.status == "scheduled"


def test_approving_before_the_occasion_is_unchanged(db, at):
    d = birthday_scheduled(db, approval=True)
    at(datetime(2026, 5, 30, 9, 0))
    services.approve(db, d.id, "hr")
    assert not d.belated_ok and d.scheduled_for == OCCASION_8AM and "approved_belated" not in actions(db, d)


# ---- the belated wording ----
def test_template_belated_wording_wins_and_null_falls_back(db):
    d = birthday_scheduled(db)
    t = db.query(Template).filter_by(occasion="birthday").one()
    t.belated_subject, t.belated_intro = "Late wishes, $name", "Sorry this is late."
    db.commit()
    services.dispatch_due(db, datetime(2026, 6, 2, 4, 0))
    assert graph.MOCK_OUTBOX[0]["subject"] == "Late wishes, Meera Pillai"
    assert "Sorry this is late." in graph.MOCK_OUTBOX[0]["body"]

    # a template saved before WP3 has NULLs: the seed wording is used
    graph.MOCK_OUTBOX.clear()
    d.status, d.scheduled_for = "scheduled", OCCASION_8AM
    t.belated_subject = t.belated_intro = None
    db.commit()
    services.dispatch_due(db, datetime(2026, 6, 2, 4, 0))
    assert graph.MOCK_OUTBOX[0]["subject"] == "Belated Happy Birthday, Meera Pillai!"


def test_a_bad_belated_template_fails_the_send_instead_of_mailing_junk(db):
    d = birthday_scheduled(db)
    db.query(Template).filter_by(occasion="birthday").one().belated_intro = "Dear $nope"
    db.commit()
    assert services.dispatch_due(db, datetime(2026, 6, 2, 4, 0)) == 0
    assert d.status == "failed" and graph.MOCK_OUTBOX == [] and "placeholder" in d.error


def test_opted_out_is_still_checked_before_lateness(db):
    d = birthday_scheduled(db)
    db.query(Staff).one().opted_out = True
    db.commit()
    services.dispatch_due(db, datetime(2026, 6, 4, 8, 0))
    assert d.status == "cancelled"  # not "expired"


# ---- upgrading an older database ----
def test_old_databases_get_the_new_columns():
    eng = create_engine("sqlite://")
    Base.metadata.create_all(eng)
    new_cols = {"rules": ["grace_hours"], "templates": ["belated_subject", "belated_intro"], "drafts": ["belated_ok"]}
    with eng.begin() as c:  # make it look like a database from before WP3
        for table, cols in new_cols.items():
            for col in cols:
                c.execute(text(f"ALTER TABLE {table} DROP COLUMN {col}"))
    assert "grace_hours" not in {c["name"] for c in inspect(eng).get_columns("rules")}
    dbmod.ensure_columns(eng)
    insp = inspect(eng)
    for table, cols in new_cols.items():
        assert set(cols) <= {c["name"] for c in insp.get_columns(table)}


# ---- the settings are editable through the API ----
def test_api_grace_hours_and_belated_wording(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient

    from app import main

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
            rule = {"enabled": True, "days_ahead": 3, "requires_approval": False, "send_hour": 8}
            assert c.put("/api/rules/birthday", json={**rule, "grace_hours": 0}, headers=hr).status_code == 422
            assert c.put("/api/rules/birthday", json={**rule, "grace_hours": 24}, headers=hr).status_code == 200
            mine = {r["occasion"]: r for r in c.get("/api/rules", headers=hr).json()}
            assert mine["birthday"]["grace_hours"] == 24
            assert c.put("/api/rules/birthday", json=rule, headers=hr).status_code == 200  # omitted: left alone
            assert {r["occasion"]: r for r in c.get("/api/rules", headers=hr).json()}["birthday"]["grace_hours"] == 24

            t = {"subject": "Hi $name", "body": "Dear $name"}
            assert c.put("/api/templates/1", json={**t, "belated_intro": "Late $nope"}, headers=hr).status_code == 422
            ok = {**t, "belated_subject": "Belated, $name", "belated_intro": "Sorry for the delay."}
            assert c.put("/api/templates/1", json=ok, headers=hr).status_code == 200
            got = c.get("/api/templates", headers=hr).json()[0]
            assert got["belated_subject"] == "Belated, $name" and got["belated_intro"] == "Sorry for the delay."
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()
