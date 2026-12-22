import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import db as dbmod, main
from app.db import make_engine

ADMIN = {"X-User": "Admin", "X-Role": "admin"}
HR = {"X-User": "HR", "X-Role": "hr"}
RULE = {"enabled": True, "days_ahead": 3, "requires_approval": False, "send_hour": 8}


@pytest.fixture
def client(monkeypatch, tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path}/rules.db")
    monkeypatch.setattr(main, "engine", engine)
    S = sessionmaker(bind=engine, expire_on_commit=False)
    monkeypatch.setattr(main, "SessionLocal", S)

    def get_db():
        with S() as s:
            yield s

    main.app.dependency_overrides[dbmod.get_db] = get_db
    try:
        with TestClient(main.app) as c:
            yield c
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()


def birthday_rule(c):
    return next(r for r in c.get("/api/rules", headers=HR).json() if r["occasion"] == "birthday")


def test_ai_polish_is_off_by_default(client):
    assert birthday_rule(client)["ai_polish"] is False


def test_admin_can_turn_ai_polish_on(client):
    r = client.put("/api/rules/birthday", json={**RULE, "ai_polish": True}, headers=ADMIN)
    assert r.status_code == 200
    assert birthday_rule(client)["ai_polish"] is True


def test_hr_cannot_change_ai_polish(client):
    r = client.put("/api/rules/birthday", json={**RULE, "ai_polish": True}, headers=HR)
    assert r.status_code == 403
    assert birthday_rule(client)["ai_polish"] is False


def test_saving_other_settings_does_not_reset_the_switch(client):
    client.put("/api/rules/birthday", json={**RULE, "ai_polish": True}, headers=ADMIN)
    r = client.put("/api/rules/birthday", json={**RULE, "send_hour": 10}, headers=HR)
    assert r.status_code == 200
    rule = birthday_rule(client)
    assert rule["send_hour"] == 10 and rule["ai_polish"] is True


def test_hr_sending_the_unchanged_value_is_allowed(client):
    client.put("/api/rules/birthday", json={**RULE, "ai_polish": True}, headers=ADMIN)
    r = client.put("/api/rules/birthday", json={**RULE, "ai_polish": True}, headers=HR)
    assert r.status_code == 200