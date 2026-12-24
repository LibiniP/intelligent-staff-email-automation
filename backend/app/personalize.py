"""Context building, drafting, and the fact guard.

Facts come only from the DB. The LLM may reword, but the guard rejects any
draft that adds numbers, or drops the name, so nothing invented gets through.
"""
import re
from string import Template as StrTemplate
from contextlib import contextmanager
from contextvars import ContextVar

from . import config
from .milestones import Occasion, service_duration_text
from .tone import PROFILE_VERSION, get_banned_words, get_profile

SUBJECT_FALLBACK = {
    "birthday": "Happy Birthday, $name!",
    "joining_anniversary": "Celebrating your journey with Amrita, $name",
    "service_milestone": "Congratulations on $years years of service, $name",
    "silver_jubilee": "Silver Jubilee: 25 years with Amrita, $name",
    "retirement": "With gratitude, $name",
}


def build_context(staff, occ: Occasion) -> dict:
    """Verified facts only. Anything not here cannot appear in an email."""
    ctx = {
        "name": staff.preferred_name or " ".join(p for p in (staff.title, staff.name) if p),
        "department": staff.department,
        "designation": staff.designation,
    }
    if occ.years is not None:
        ctx["years"] = str(occ.years)
        ctx["duration"] = service_duration_text(staff.joining_date, occ.on)
    return ctx


ALLOWED_FIELDS = {"name", "department", "designation", "years", "duration"}
PLACEHOLDER = re.compile(r"\$\{?(\w+)\}?")


class TemplateError(ValueError):
    pass


MAX_SUBJECT = 200
LEFTOVER = re.compile(r"\$\{?[A-Za-z_]\w*\}?|\{\{.*?\}\}")


def validate_message(subject: str, body: str) -> None:
    """The one check every email passes on create, edit, approve and send."""
    if not subject.strip():
        raise TemplateError("subject is empty")
    if not body.strip():
        raise TemplateError("body is empty")
    if len(subject) > MAX_SUBJECT:
        raise TemplateError(f"subject is longer than {MAX_SUBJECT} characters")
    left = sorted(set(LEFTOVER.findall(subject + "\n" + body)))
    if left:
        raise TemplateError(f"unfilled placeholder(s): {', '.join(left)}")


def check_template(subject: str, body: str) -> list[str]:
    """Placeholders that no context can ever fill (typos, invented fields)."""
    used = set(PLACEHOLDER.findall(subject + "\n" + body))
    return sorted(used - ALLOWED_FIELDS)


def render(template, ctx: dict) -> tuple[str, str]:
    subject = StrTemplate(template.subject).safe_substitute(ctx)
    body = StrTemplate(template.body).safe_substitute(ctx)
    return subject, body


CLAIM_WORDS = (
    "research", "researcher", "award", "awards", "awarded", "groundbreaking",
    "pioneering", "pioneer", "leadership", "breakthrough", "achievement",
    "achievements", "accomplishment", "accomplishments", "innovative",
    "renowned", "published", "publications", "mentor", "mentored",
)
INFORMAL_WORDS = ("hey", "hi", "awesome", "cool", "congrats", "buddy", "folks", "guys", "yay", "wow")
EMOJI = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")
MAX_LENGTH_RATIO = 1.6
MIN_LENGTH_RATIO = 0.5

# "you <did something>": a claim about what the person did. Allowed only if the
# approved template already says it. Words need 3+ letters before "ed", so
# "you need" is not flagged.
ACTION_CLAIM = re.compile(
    r"\byou\s+(?:(?:have|has|had)\s+)?(?:\w+ly\s+)?"
    r"(\w{3,}ed|led|built|won|made|ran|taught|wrote|brought|began|gave|took|grew|drove|held|chose|found|kept|spent)\b",
    re.IGNORECASE,
)


def _has_word(word: str, text: str) -> bool:
    return re.search(rf"\b{re.escape(word)}\b", text, re.IGNORECASE) is not None


def guard(text: str, ctx: dict, template: str | None = None, occasion: str | None = None) -> list[str]:
    """Return a list of problems. Empty list means the draft is allowed."""
    template = template or ""
    problems = []
    if ctx["name"] not in text:
        problems.append("recipient name missing")
    if re.search(r"\$\{?\w+\}?", text):
        problems.append("unfilled placeholder")

    allowed = {n for v in ctx.values() for n in re.findall(r"\d+", v)}
    allowed |= set(re.findall(r"\d+", template))
    for num in re.findall(r"\d+", text):
        if num not in allowed:
            problems.append(f"unverified number: {num}")

    if template:
        for key in ("department", "designation", "duration"):
            val = ctx.get(key)
            if val and val in template and val not in text:
                problems.append(f"{key} changed or missing")
        ratio = len(text) / max(len(template), 1)
        if ratio > MAX_LENGTH_RATIO or ratio < MIN_LENGTH_RATIO:
            problems.append(f"length ratio {ratio:.2f} is outside the allowed range")

    for w in CLAIM_WORDS:
        if _has_word(w, text) and not _has_word(w, template) and not any(_has_word(w, v) for v in ctx.values()):
            problems.append(f"invented claim word: {w}")
    for m in ACTION_CLAIM.finditer(text):
        phrase = m.group(0).lower()
        if phrase not in template.lower():
            problems.append(f"invented action: '{phrase}'")

    if occasion is not None:
        profile = get_profile(occasion)
        if not profile.emoji_allowed and EMOJI.search(text):
            problems.append("emoji not allowed for this occasion")
        if not profile.informal_allowed:
            for w in INFORMAL_WORDS:
                if _has_word(w, text) and not _has_word(w, template):
                    problems.append(f"informal wording not allowed: {w}")
        for w in get_banned_words(occasion):
            if _has_word(w, text) and not _has_word(w, template):
                problems.append(f"banned word for this occasion: {w}")
    return problems


PROMPT_VERSION = "v1"


def build_system_prompt(occasion: str) -> str:
    """Instructions for the LLM, built from the occasion's tone profile."""
    p = get_profile(occasion)
    lines = [
        "You polish a staff email for Amrita, a university.",
        f"Tone: {p.tone}.",
        f"Style: {p.style}",
        "Use ONLY the facts provided. Never add dates, numbers, achievements, "
        "duties, awards or any detail that is not in the facts or the draft.",
        "Keep the recipient's name, department, designation and all dates exactly as given.",
        "Keep the length close to the draft.",
        "Never mention: " + ", ".join(p.forbidden) + ".",
    ]
    if not p.informal_allowed:
        lines.append("Use formal wording only. No slang or casual phrases.")
    if not p.emoji_allowed:
        lines.append("Do not use emoji.")
    lines.append("Return the email body only. No subject line, no sign-off, no commentary.")
    return "\n".join(lines)


def _llm_polish(subject: str, body: str, ctx: dict, occasion: str) -> str | None:
    """Ask Claude to smooth the wording. Returns new body, or None on any failure."""
    if not config.ANTHROPIC_API_KEY:
        return None
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=config.ANTHROPIC_API_KEY)
        msg = client.messages.create(
            model=config.ANTHROPIC_MODEL,
            max_tokens=600,
            temperature=0,
            system=build_system_prompt(occasion),
            messages=[{
                "role": "user",
                "content": f"Occasion: {occasion}\nVerified facts: {ctx}\n\nApproved template draft:\n{body}",
            }],
        )
        return msg.content[0].text.strip()
    except Exception:
        return None

# WP7: AI polish is off unless the caller turns it on for one stretch of code.
# This keeps draft_email(template, staff, occ) exactly as other code expects it.
_ai_allowed: ContextVar[bool] = ContextVar("ai_allowed", default=False)
_ai_note: ContextVar[str | None] = ContextVar("ai_note", default=None)


@contextmanager
def ai_polish_allowed(allowed: bool):
    """Turn AI polish on or off while drafting. The note from the last draft is cleared."""
    token = _ai_allowed.set(bool(allowed))
    _ai_note.set(None)
    try:
        yield
    finally:
        _ai_allowed.reset(token)


def last_ai_note() -> str | None:
    """What the AI step did for the most recent draft (model, versions, guard result), or None."""
    return _ai_note.get()

def template_text(template, staff, occ: Occasion) -> str:
    """The plain template body for this person, as it reads before any AI polish."""
    return render(template, build_context(staff, occ))[1]


def draft_email(template, staff, occ: Occasion) -> tuple[str, str, str]:
    """Return (subject, body, generated_by). Falls back to the template on any problem.

    AI polish runs only inside ai_polish_allowed(True). Otherwise the template text is used.
    """
    ctx = build_context(staff, occ)
    subject, body = render(template, ctx)
    validate_message(subject, body)
    if not _ai_allowed.get():
        return subject, body, "template"
    base = f"model={config.ANTHROPIC_MODEL}; prompt={PROMPT_VERSION}; tone_profile={PROFILE_VERSION}"
    polished = _llm_polish(subject, body, ctx, occ.kind)
    if polished is None:
        _ai_note.set(f"{base}; result=no output (no API key, or the call failed)")
        return subject, body, "template"
    problems = guard(polished, ctx, body, occ.kind)
    if problems:
        _ai_note.set(f"{base}; guard=failed: {'; '.join(problems)}")
        return subject, body, "template"
    _ai_note.set(f"{base}; guard=passed")
    return subject, polished, "llm"
