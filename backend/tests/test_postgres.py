"""Concurrency tests that need real row locks. Skipped unless TEST_DATABASE_URL is set.

The database is wiped, so its name must contain "test".
"""
import os
import threading
import time
from datetime import date, datetime

import pytest
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app import graph, services
from app.db import Base, make_engine
from app.models import AuditLog, Draft, Staff
from app.seed import seed_defaults

URL = os.environ.get("TEST_DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not URL, reason="set TEST_DATABASE_URL to run on Postgres")


@pytest.fixture
def sessions():
    assert "test" in (make_url(URL).database or ""), "refusing to wipe a non-test database"
    engine = make_engine(URL)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    S = sessionmaker(bind=engine, expire_on_commit=False)
    with S() as db:
        seed_defaults(db)
        for i in range(20):
            db.add(Staff(employee_id=f"E{i}", name=f"Person {i}", email=f"p{i}@example.test",
                         department="Physics", designation="Lecturer", joining_date=date(2001, 6, 1)))
        db.commit()
        for d in services.scan_and_draft(db, date(2026, 5, 30)):
            services.approve(db, d.id, "hr")
    graph.MOCK_OUTBOX.clear()
    yield S
    engine.dispose()


def test_two_dispatchers_at_once_send_each_draft_once(sessions, monkeypatch):
    sent_to, counts = [], []

    def slow_send(to, *a, **k):
        time.sleep(0.02)
        sent_to.append(to)

    monkeypatch.setattr(graph, "send_mail", slow_send)
    start = threading.Barrier(2)

    def run():
        with sessions() as db:
            start.wait()
            counts.append(services.dispatch_due(db, datetime(2026, 6, 2)))

    threads = [threading.Thread(target=run) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=60)
    assert sum(counts) == 20 and len(sent_to) == len(set(sent_to)) == 20
    with sessions() as db:
        assert {d.status for d in db.query(Draft)} == {"sent"}
        assert db.query(AuditLog).filter_by(action="sent").count() == 20
