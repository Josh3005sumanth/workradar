# WorkRadar

WorkRadar is a morning briefing for **Priya Menon**, engineering manager of the Checkout squad at **Aaroh**, a fictional Bengaluru company that hosts checkout for D2C brands. It puts Jira, GitHub, Slack, and email in one ranked list so she can see the top work, what happened today, what needs her now, and who is blocked.

The data is mock. The page does not call Slack, Jira, GitHub, email, or a language model. The “AI summary” is written on this device from the same points as the feed, and the screen says so.

## Run

No install and no secrets.

```bash
python3 -m http.server 4173
```

Open http://localhost:4173

You can also open `index.html` directly. Hash routes and the saved actions work from a file URL in Chromium.

Check the ranking without a browser:

```bash
node scripts/rank-check.js
```

## What’s in the app

The clock is stopped at **9:42 AM IST, Wednesday 16 December 2026**. Sprint 24 ends Friday 18 December. Snoozes do not expire on their own, because time does not move. **Demo → Reset saved changes** puts the morning back.

| Surface | What it shows |
| --- | --- |
| Today | The summary, what needs you immediately, the rest of today’s list, who is blocked, and what happened since midnight |
| Priority feed | All open signals, highest score first, with filters |
| Item | The write-up, the points, and Assign / Snooze / Mark done |
| Search | Titles, ids, people, merchants, and the write-ups |

Actions update the list immediately and are stored in `localStorage` under `workradar-aaroh-v1`. Undo is on the “Saved on this device” card and on the toast. A merged pull request (PR-470) cannot be reopened.

On an item, `A` assigns, `S` snoozes, `E` marks done. `/` focuses search.

## Checklist

Working MVP:

- Dashboard
- AI summary, labeled as rules on this device, with no model call
- Priority feed
- Search, including a query with no matches (`xylophone`)
- Item detail, including the reason for the score
- Assign, Mark done, and Snooze, including after a reload

Also reachable: an unknown id (`#/item/not-a-real-ticket`), a simulated load error (**Demo → Preview the error state**, or `#/error`), and a damaged-save error if `localStorage` for this app is not valid JSON.

This week and later work is only in the feed. Today stays a brief.

## Prioritisation

Each open item gets points from the signals on it. The score is capped at 100. The detail page lists every point that was added. The feed chips show the strongest reasons, and always keep “someone is blocked”, “no owner”, and “review requested from you” when those apply.

| Signal | Points |
| --- | --- |
| Customer impact high / medium / limited | 28 / 14 / 6 |
| This item is the production incident | 14 |
| Active incident thread | 12 |
| SLA breached / inside 4 hours / inside 24 hours | 26 / 22 / 12 |
| Overdue / needed within 4 hours / due today / due this sprint | 18 / 20 / 12 / 12 |
| Leadership / customer escalation / compliance | 16 / 16 / 14 |
| A named account may pause | 12 |
| Blocks other items | 6 each, up to 3 |
| People blocked | 10 for the first, then 4, capped at 18 |
| In review 2 days or more / at least 1 day | 10 / 6 |
| Review requested from you | 8 |
| Helps the active incident | 10 |
| CI is failing | 6 |
| Open 5 days with medium or high impact / open 7 days otherwise | 6 / 4 |
| No owner yet, and impact is high or someone important is waiting | 6 |
| Sprint planning note | 8 |
| No reviewer yet | 4 |
| Engineering quality, no date | 4 |
| Parked by product | 2, and age does not stack |

Only one deadline signal applies. An SLA is not also a due date. Parked work does not gain age points. A related email or thread does not inherit the incident’s SLA.

Bands: **Immediate** 70 and above, **Today** 45 to 69, **This week** 20 to 44, **Later** under 20. A tie goes to the earliest deadline, then the id.

At 9:42 the open order is:

| Score | Band | Item |
| --- | --- | --- |
| 76 | Immediate | PAY-2148 Checkout 5xx on UPI intent |
| 70 | Immediate | MAIL-441 UPI readout before 11:00 |
| 70 | Immediate | SLK-184 On-call thread, Kavya blocked |
| 60 | Today | MAIL-442 Buna Coffee may pause |
| 56 | Today | PR-482 Refund webhook fix, waiting on Priya |
| 52 | Today | PAY-2091 Refunds stuck PENDING |
| 50 | Today | PAY-2110 Stored-card consent, Arjun blocked |
| 48 | Today | PAY-2077 GST invoices, Kavya blocked |
| 46 | Today | MAIL-443 Legal’s Friday cutoff |
| 42 | This week | SLK-190 Mandate copy, Ishita blocked |
| 26 | This week | PAY-2124 UPI retry sheet |
| 24 | This week | PR-491 UPI runbook |
| 12 | Later | PR-476 Express UPI sheet, CI red, merge held |
| 8 | Later | PR-488 Node 22 bump |
| 8 | Later | SLK-203 Sprint risks |
| 6 | Later | PAY-2133 iOS keyboard |
| 4 | Later | PAY-2066 Tracing |
| 2 | Later | PAY-2088 Dark mode, parked |

PR-470 is already merged, so it is in the timeline and the Cleared filter, not in the open ranking.

Assigning MAIL-441 removes the “no owner” points. It goes from 70 Immediate to 64 Today. Mark done and snooze hide an item. They do not invent a second score. The summary is rebuilt from whoever is still open: the count, the new top item, the next item with a different theme, who is blocked, and two things that happened this morning.

## Screenshots

Desktop, 1440 pixels wide, in `screenshots/`:

- `01-dashboard.png` — Today, before any actions
- `02-priority-feed.png` — the ranked feed
- `03-item-details.png` — PAY-2148 and why it scores 76
- `04-search-results.png` — search for refund
- `05-search-empty.png` — search for xylophone
- `06-error-state.png` — the simulated failure
- `07-after-assign-done-snooze.png` — MAIL-441 assigned to Siddharth Nair, PAY-2133 marked done, PR-488 snoozed until Thursday 9:00 AM

## Limits

- One squad and one frozen morning.
- No live tools and no language model.
- Saved actions stay in this browser.
- A snooze lasts until you clear it or reset the demo.
- Merchants, people, and tickets are invented. Razorpay appears only as the processor named in the mock refund bug.
