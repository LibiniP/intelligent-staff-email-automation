from app.personalize import guard

CTX = {
    "name": "Dr. Asha Menon",
    "department": "Computer Science",
    "designation": "Professor",
    "years": "25",
    "duration": "25 years",
}
TEMPLATE = (
    "Dear Dr. Asha Menon,\n\nOn behalf of the institution, we congratulate you "
    "on 25 years of dedicated service. Your role as Professor in Computer Science "
    "is valued.\n\nWith sincere gratitude."
)
GOOD = (
    "Dear Dr. Asha Menon,\n\nOn behalf of the institution, we congratulate you "
    "on 25 years of dedicated service. Your work as Professor in Computer Science "
    "is deeply valued.\n\nWith sincere gratitude."
)
KIND = "silver_jubilee"


def check(text):
    return guard(text, CTX, TEMPLATE, KIND)


def test_good_text_passes():
    assert check(GOOD) == []


def test_invented_claim_rejected():
    bad = GOOD.replace("is deeply valued", "is valued, and your groundbreaking research inspires us")
    assert any("groundbreaking" in p for p in check(bad))


def test_changed_department_rejected():
    assert any("department" in p for p in check(GOOD.replace("Computer Science", "Physics")))


def test_dropped_name_rejected():
    assert "recipient name missing" in check(GOOD.replace("Dr. Asha Menon", "Colleague"))


def test_emoji_rejected():
    assert any("emoji" in p for p in check(GOOD + " \U0001F389"))


def test_informal_wording_rejected():
    bad = GOOD.replace("With sincere gratitude.", "Hey, congrats!")
    assert any("informal" in p for p in check(bad))


def test_wrong_length_rejected():
    assert any("length" in p for p in check(GOOD * 3))


def test_invented_number_rejected():
    assert any("unverified number: 30" in p for p in check(GOOD.replace("25 years", "30 years")))