"""Evaluation of the WP7 fact guard.

Each scenario in eval_set.json takes a good email and damages it the way a bad
AI output might (invented facts, wrong dates, emoji...). The script checks that
the guard rejects every bad one and accepts every good one, then writes
report.md.

Run from the backend folder:
    .venv\\Scripts\\python ..\\ai\\run_eval.py
"""
import json
import sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "backend"))

from app.personalize import PROMPT_VERSION, guard  # noqa: E402
from app.tone import PROFILE_VERSION  # noqa: E402


def build_candidate(base: dict, sc: dict) -> str:
    """The 'AI output' for a scenario: the good text with the damage applied."""
    if "candidate" in sc:
        return sc["candidate"]
    text = base["good"]
    for old, new in sc.get("edits", []):
        if old not in text:
            raise ValueError(f"{sc['id']}: '{old}' not found in the good text")
        text = text.replace(old, new)
    return text + sc.get("append", "")


def main() -> int:
    data = json.loads((HERE / "eval_set.json").read_text(encoding="utf-8"))
    rows = []
    for sc in data["scenarios"]:
        base = data["bases"][sc["base"]]
        text = build_candidate(base, sc)
        problems = guard(text, base["ctx"], base["template"], base["occasion"])
        got = "pass" if not problems else "reject"
        if got == sc["expect"]:
            status = "OK"
        elif sc.get("known_gap"):
            status = "KNOWN GAP"
        else:
            status = "FAIL"
        rows.append((sc, base["occasion"], got, status, problems))

    ok = sum(r[3] == "OK" for r in rows)
    gaps = sum(r[3] == "KNOWN GAP" for r in rows)
    fails = sum(r[3] == "FAIL" for r in rows)

    for sc, occasion, got, status, problems in rows:
        print(f"{status:9} {sc['id']}  {occasion:18} {sc['title']}")
    print(f"\n{len(rows)} scenarios: {ok} as expected, {gaps} known gap(s), {fails} failure(s)")

    lines = [
        "# WP7 guard evaluation report",
        "",
        f"Date: {date.today()}  |  Prompt version: {PROMPT_VERSION}  |  Tone profile version: {PROFILE_VERSION}",
        "",
        f"**{len(rows)} scenarios: {ok} as expected, {gaps} known gap(s), {fails} failure(s).**",
        "",
        "| ID | Occasion | Scenario | Expected | Got | Result | Why the guard said so |",
        "|---|---|---|---|---|---|---|",
    ]
    for sc, occasion, got, status, problems in rows:
        why = "; ".join(problems) if problems else "-"
        lines.append(f"| {sc['id']} | {occasion} | {sc['title']} | {sc['expect']} | {got} | {status} | {why} |")
    lines += [
        "",
        "A KNOWN GAP is an invented fact the guard cannot catch. It is why every AI draft",
        "goes to human review and why AI polish stays off until the team accepts the results.",
    ]
    (HERE / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("Report written to ai/report.md")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())