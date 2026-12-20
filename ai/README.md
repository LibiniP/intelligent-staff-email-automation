# AI folder (WP7)

The AI part only rewords a template draft inside an occasion's tone rules. It may
use only verified facts, and every AI draft goes to human review.

## Where the code lives
- `backend/app/tone.py`: tone profile per occasion (tone, style, forbidden topics)
- `backend/app/personalize.py`: occasion-aware prompt and the fact guard

## What is here
- `eval_set.json`: scenarios that damage a good email in specific ways (invented
  achievements, wrong dates, dropped names, emoji, informal wording)
- `run_eval.py`: runs every scenario through the guard and writes `report.md`
- `report.md`: latest pass/fail results

## Run the evaluation
From the `backend` folder:

    .venv\Scripts\python ..\ai\run_eval.py

This tests the guard with simulated AI outputs, so it needs no API key.
