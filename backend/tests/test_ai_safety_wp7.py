from datetime import date

import pytest
from sqlalchemy.orm import sessionmaker

from app import graph, personalize, services
from app.db import Base, make_engine
from app.models import Draft, Rule, Staff
from app.seed import seed_defaults

TODAY = date(2026, 5, 30)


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


def _birthday_setup(db, ai_on):
    """A birthday tomorrow. The birthday rule needs no approval, so it auto-schedules."""
    rule = db.query(Rule).filter_by(occasion="birthday").one()
    rule.requires_approval = False
    rule.ai_polish = ai_on
    db.add(Staff(employee_id="E1", name="Person One", email="p1@example.test",
                 department="Physics", designation="Lecturer",
                 joining_date=date(2020, 1, 1), birth_date=date(1992, 5, 31)))
    db.commit()


def test_ai_draft_is_never_auto_scheduled(db, monkeypatch):
    monkeypatch.setattr(personalize, "_llm_polish",
                        lambda subject, body, ctx, occ: body.replace("Wishing you", "We wish you"))
    _birthday_setup(db, ai_on=True)
    services.scan_and_draft(db, TODAY)
    d = db.query(Draft).one()
    assert d.generated_by == "llm"
    assert d.status == "pending"  # a human must approve every AI draft


def test_template_draft_still_auto_schedules(db):
    _birthday_setup(db, ai_on=False)
    services.scan_and_draft(db, TODAY)
    d = db.query(Draft).one()
    assert d.generated_by == "template"
    assert d.status == "scheduled"