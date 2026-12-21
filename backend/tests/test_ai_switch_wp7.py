from datetime import date
from types import SimpleNamespace

from app import personalize
from app.milestones import Occasion
from app.personalize import ai_polish_allowed, draft_email, last_ai_note

STAFF = SimpleNamespace(
    preferred_name=None, title=None, name="Meera Pillai", department="Physics",
    designation="Associate Professor", joining_date=date(2015, 1, 1),
)
TEMPLATE = SimpleNamespace(
    subject="Happy Birthday, $name!",
    body=(
        "Dear $name,\n\nWishing you a very happy birthday! Thank you for everything "
        "you bring to the $department community as $designation.\n\nWarm regards."
    ),
)
OCC = Occasion("birthday", date(2026, 12, 25), 2026, None)

GOOD_AI = (
    "Dear Meera Pillai,\n\nWishing you a wonderful birthday! Thank you for all you "
    "bring to the Physics community as Associate Professor.\n\nWarm regards."
)
BAD_AI = GOOD_AI.replace("Warm regards.", "Your groundbreaking research inspires us.\n\nWarm regards.")


def test_ai_is_off_by_default_and_never_calls_the_llm(monkeypatch):
    def boom(*a, **k):
        raise AssertionError("the LLM must not be called when AI is off")

    monkeypatch.setattr(personalize, "_llm_polish", boom)
    subject, body, by = draft_email(TEMPLATE, STAFF, OCC)
    assert by == "template" and "Dear Meera Pillai," in body


def test_switch_off_inside_the_context_never_calls_the_llm(monkeypatch):
    monkeypatch.setattr(personalize, "_llm_polish", lambda *a, **k: GOOD_AI)
    with ai_polish_allowed(False):
        assert draft_email(TEMPLATE, STAFF, OCC)[2] == "template"
    assert last_ai_note() is None


def test_switch_on_good_output_is_used_and_audited(monkeypatch):
    monkeypatch.setattr(personalize, "_llm_polish", lambda *a, **k: GOOD_AI)
    with ai_polish_allowed(True):
        subject, body, by = draft_email(TEMPLATE, STAFF, OCC)
        note = last_ai_note()
    assert by == "llm" and body == GOOD_AI
    assert "guard=passed" in note and "prompt=" in note and "tone_profile=" in note and "model=" in note


def test_switch_on_invented_claim_falls_back_to_template(monkeypatch):
    monkeypatch.setattr(personalize, "_llm_polish", lambda *a, **k: BAD_AI)
    with ai_polish_allowed(True):
        subject, body, by = draft_email(TEMPLATE, STAFF, OCC)
        note = last_ai_note()
    assert by == "template" and "groundbreaking" not in body
    assert "guard=failed" in note and "groundbreaking" in note


def test_switch_on_but_no_output_falls_back(monkeypatch):
    monkeypatch.setattr(personalize, "_llm_polish", lambda *a, **k: None)
    with ai_polish_allowed(True):
        subject, body, by = draft_email(TEMPLATE, STAFF, OCC)
        note = last_ai_note()
    assert by == "template" and "no output" in note


def test_the_switch_turns_itself_off_after_the_block(monkeypatch):
    monkeypatch.setattr(personalize, "_llm_polish", lambda *a, **k: GOOD_AI)
    with ai_polish_allowed(True):
        pass
    assert draft_email(TEMPLATE, STAFF, OCC)[2] == "template"