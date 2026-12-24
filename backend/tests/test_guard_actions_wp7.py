from app.personalize import guard

CTX = {
    "name": "Mr. Ravi Shankar",
    "department": "Administration",
    "designation": "Office Manager",
    "years": "10",
    "duration": "10 years",
}
TEMPLATE = (
    "Dear Mr. Ravi Shankar,\n\nCongratulations on completing 10 years of service with "
    "Amrita. Your work as Office Manager in Administration is deeply valued.\n\n"
    "With appreciation."
)
GOOD = TEMPLATE.replace("deeply valued", "sincerely valued")
KIND = "service_milestone"


def check(text, template=TEMPLATE):
    return guard(text, CTX, template, KIND)


def test_plain_rewording_still_passes():
    assert check(GOOD) == []


def test_invented_duty_is_rejected():
    bad = GOOD.replace("sincerely valued.", "sincerely valued, and you successfully managed the annual budget.")
    assert any("invented action" in p for p in check(bad))


def test_irregular_verb_claim_is_rejected():
    bad = GOOD.replace("sincerely valued.", "sincerely valued, and you led the department's growth.")
    assert any("invented action" in p for p in check(bad))


def test_a_claim_the_template_already_makes_is_allowed():
    template = TEMPLATE.replace("Your work", "You have contributed to Administration. Your work")
    good = template.replace("deeply valued", "sincerely valued")
    assert check(good, template) == []


def test_ordinary_present_tense_wording_is_not_flagged():
    text = GOOD.replace("Congratulations on", "We are glad you are with us, and you need not do more. Congratulations on")
    assert not any("invented action" in p for p in check(text))