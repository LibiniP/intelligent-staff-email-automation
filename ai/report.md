# WP7 guard evaluation report

Date: 2026-12-24  |  Prompt version: v1  |  Tone profile version: v1

**27 scenarios: 27 as expected, 0 known gap(s), 0 failure(s).**

| ID | Occasion | Scenario | Expected | Got | Result | Why the guard said so |
|---|---|---|---|---|---|---|
| R01 | retirement | Good reworded text | pass | pass | OK | - |
| R02 | retirement | Invented 'groundbreaking research' | reject | reject | OK | invented claim word: research; invented claim word: groundbreaking |
| R03 | retirement | Emoji on a formal occasion | reject | reject | OK | emoji not allowed for this occasion |
| R04 | retirement | Informal greeting | reject | reject | OK | informal wording not allowed: hey |
| R05 | retirement | Wrong service length | reject | reject | OK | unverified number: 30; duration changed or missing |
| R06 | retirement | Department changed | reject | reject | OK | department changed or missing |
| R07 | retirement | Recipient name dropped | reject | reject | OK | recipient name missing |
| R08 | retirement | Mentions age | reject | reject | OK | banned word for this occasion: age |
| R09 | retirement | Assumes future plans | reject | reject | OK | banned word for this occasion: plans |
| R10 | retirement | Leftover placeholder | reject | reject | OK | recipient name missing; unfilled placeholder |
| R11 | retirement | Far too short | reject | reject | OK | department changed or missing; designation changed or missing; duration changed or missing; length ratio 0.15 is outside the allowed range |
| R12 | retirement | Designation changed | reject | reject | OK | designation changed or missing |
| B01 | birthday | Good reworded text | pass | pass | OK | - |
| B02 | birthday | Invented age | reject | reject | OK | unverified number: 40 |
| B03 | birthday | Mentions personal life | reject | reject | OK | banned word for this occasion: family |
| B04 | birthday | Invented 'award-winning work' | reject | reject | OK | invented claim word: award |
| S01 | service_milestone | Good reworded text | pass | pass | OK | - |
| S02 | service_milestone | Invented awards | reject | reject | OK | invented claim word: awards; invented action: 'you have won' |
| S03 | service_milestone | Invented duty with no trigger word | reject | reject | OK | invented action: 'you successfully managed' |
| S04 | service_milestone | Wrong years of service | reject | reject | OK | unverified number: 12; duration changed or missing |
| J01 | silver_jubilee | Good reworded text | pass | pass | OK | - |
| J02 | silver_jubilee | Informal sign-off | reject | reject | OK | informal wording not allowed: hey; informal wording not allowed: congrats |
| J03 | silver_jubilee | Invented 'pioneering' claim | reject | reject | OK | invented claim word: pioneering |
| R13 | retirement | Invented leadership action | reject | reject | OK | invented action: 'you led' |
| B05 | birthday | Invented influence on students | reject | reject | OK | invented action: 'you inspired' |
| S05 | service_milestone | Invented duty (organised a conference) | reject | reject | OK | invented action: 'you organised' |
| J04 | silver_jubilee | Invented achievement (built the department) | reject | reject | OK | invented action: 'you built' |

A KNOWN GAP is an invented fact the guard cannot catch. It is why every AI draft
goes to human review and why AI polish stays off until the team accepts the results.
