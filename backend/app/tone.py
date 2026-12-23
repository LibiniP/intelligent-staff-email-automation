"""Tone and language profile for each occasion (WP7).

Template editing and the LLM prompt both read from here, so the rules
live in one place. Admin and HR own the final wording and sign it off.
"""
from dataclasses import dataclass

PROFILE_VERSION = "v1"


@dataclass(frozen=True)
class ToneProfile:
    tone: str                      # short label
    style: str                     # how the email should read
    forbidden: tuple[str, ...]     # topics the email must never touch
    informal_allowed: bool         # first-name / casual address OK?
    emoji_allowed: bool = False


PROFILES: dict[str, ToneProfile] = {
    "birthday": ToneProfile(
        tone="warm, light",
        style="Short and friendly. Use the first name or preferred form of address.",
        forbidden=("age", "health", "personal life"),
        informal_allowed=True,
    ),
    "joining_anniversary": ToneProfile(
        tone="warm, appreciative",
        style="Thank the person for their time with Amrita. Mention role and department.",
        forbidden=("comparisons with other staff", "specific contributions"),
        informal_allowed=True,
    ),
    "service_milestone": ToneProfile(
        tone="appreciative, respectful",
        style="Name the completed years of service. Mildly formal.",
        forbidden=("achievements not in the record",),
        informal_allowed=False,
    ),
    "silver_jubilee": ToneProfile(
        tone="formal, ceremonial",
        style="Use the full title and the phrase '25 years of dedicated service'. "
              "Write in the institution's voice.",
        forbidden=("informal wording", "emoji"),
        informal_allowed=False,
    ),
    "retirement": ToneProfile(
        tone="formal, respectful, gracious",
        style="State the years and months of service. Offer good wishes for the future.",
        forbidden=("assumptions about future plans", "health", "age"),
        informal_allowed=False,
    ),
    # The four below need the new occasion records from WP5.
    # The key names are placeholders: rename them to match WP5.
    "promotion": ToneProfile(
        tone="celebratory, professional",
        style="Name the new designation and effective date exactly as recorded.",
        forbidden=("salary", "reasons for the promotion"),
        informal_allowed=False,
    ),
    "institutional_recognition": ToneProfile(
        tone="proud, formal",
        style="State only the recognition that is in the record.",
        forbidden=("embellishing the achievement",),
        informal_allowed=False,
    ),
    "department_occasion": ToneProfile(
        tone="matches the context in the record",
        style="Use the department or school name and the person's role.",
        forbidden=("inventing departmental facts",),
        informal_allowed=False,
    ),
    "institutional_event": ToneProfile(
        tone="informative, courteous",
        style="Give the event name, date, time and venue exactly as recorded.",
        forbidden=("details not in the record",),
        informal_allowed=False,
    ),
}

DEFAULT_PROFILE = ToneProfile(
    tone="warm, professional",
    style="Keep it short, courteous and factual.",
    forbidden=("facts not provided",),
    informal_allowed=False,
)


def get_profile(kind: str) -> ToneProfile:
    return PROFILES.get(kind, DEFAULT_PROFILE)


# Words that must not appear for an occasion unless the approved template
# already uses them. The guard checks these.
BANNED_WORDS: dict[str, tuple[str, ...]] = {
    "birthday": ("age", "aged", "health", "family"),
    "joining_anniversary": ("better than", "best in"),
    "service_milestone": ("award", "achievement", "achievements"),
    "retirement": ("age", "aged", "health", "plans"),
    "promotion": ("salary", "pay", "raise"),
}


def get_banned_words(kind: str) -> tuple[str, ...]:
    return BANNED_WORDS.get(kind, ())



# Short label stored in Template.tone, a 20-character column (Postgres enforces the
# limit). The long descriptions above are for people and for the AI prompt.
TONE_CODES: dict[str, str] = {
    "birthday": "warm",
    "joining_anniversary": "appreciative",
    "service_milestone": "respectful",
    "silver_jubilee": "ceremonial",
    "retirement": "formal",
    "promotion": "celebratory",
    "institutional_recognition": "proud",
    "department_occasion": "contextual",
    "institutional_event": "courteous",
}


def get_tone_code(kind: str) -> str:
    return TONE_CODES.get(kind, "warm")