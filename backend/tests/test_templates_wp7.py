import re

import pytest
from sqlalchemy.orm import sessionmaker

from app.db import Base, make_engine
from app.models import Template
from app.personalize import CLAIM_WORDS, EMOJI, INFORMAL_WORDS
from app.seed import seed_defaults
from app.tone import TONE_CODES, get_banned_words, get_profile, get_tone_code

OCCASIONS = ["birthday", "joining_anniversary", "service_milestone", "silver_jubilee", "retirement"]


def has_word(word, text):
    return re.search(rf"\b{re.escape(word)}\b", text, re.IGNORECASE) is not None


@pytest.fixture
def seeded():
    engine = make_engine("sqlite://")
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine, expire_on_commit=False)()
    seed_defaults(s)
    rows = {t.occasion: t for t in s.query(Template).all()}
    s.close()
    engine.dispose()
    return rows


def test_every_occasion_has_a_template(seeded):
    for occ in OCCASIONS:
        assert occ in seeded


def test_seeded_templates_carry_their_tone_code(seeded):
    for occ in OCCASIONS:
        assert seeded[occ].tone == get_tone_code(occ), occ


def test_tone_codes_fit_the_20_character_column():
    for occ, code in TONE_CODES.items():
        assert len(code) <= 20, f"{occ}: '{code}' is too long for Template.tone"


def test_seeded_templates_are_english_for_now(seeded):
    for occ in OCCASIONS:
        assert seeded[occ].language == "en", occ


def test_seeded_templates_follow_their_own_tone_profile(seeded):
    for occ in OCCASIONS:
        t = seeded[occ]
        text = t.subject + "\n" + t.body
        profile = get_profile(occ)
        assert not EMOJI.search(text), f"{occ}: emoji"
        for w in CLAIM_WORDS:
            assert not has_word(w, text), f"{occ}: claim word '{w}'"
        for w in get_banned_words(occ):
            assert not has_word(w, text), f"{occ}: banned word '{w}'"
        if not profile.informal_allowed:
            for w in INFORMAL_WORDS:
                assert not has_word(w, text), f"{occ}: informal word '{w}'"
        assert "$name" in text, f"{occ}: recipient name missing"

        

def test_old_database_gets_the_language_column():
    """A database made before this change must not crash: startup adds the column."""
    from sqlalchemy import create_engine, inspect, text

    from app import db as dbmod

    engine = create_engine("sqlite://")
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE templates (id INTEGER PRIMARY KEY, occasion VARCHAR(40), "
            "tone VARCHAR(20), subject VARCHAR(200), body TEXT, version INTEGER, active BOOLEAN)"
        ))
    dbmod.ensure_columns(engine)
    assert "language" in {c["name"] for c in inspect(engine).get_columns("templates")}
    engine.dispose()