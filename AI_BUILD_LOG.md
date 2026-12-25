# AI build log

This is a factual record of how this MVP was produced, so the assignment’s AI Workflow note can be written from it. It does not reconstruct prompts that were not used.

## What the session was

One Cursor cloud agent session on 16 December 2026. The inputs were the Airtribe brief for WorkRadar (Vibe Coding for PMs, assignment `1ZJD2CIHP8F5`) and the task to build the working MVP, capture the seven desktop screenshots, zip the source, and write this log. The brief was read from the uploaded file before any code.

The app was written in that session. There was no Figma file, no separate image generator, and no language-model call inside the product. Nothing was deployed. The draft repo was created with Cursor’s repo tool and the code was pushed there. It was not published and it was not pushed to a public GitHub repo.

## What was produced

A static site with no build step and no secrets:

- `index.html`, `css/app.css`, `js/data.js`, `js/engine.js`, `js/store.js`, `js/app.js`
- Vendored Fraunces and Outfit files so the page does not depend on a font CDN
- `scripts/rank-check.js`, which prints the ranking and exits non-zero if the order or the scores drift
- `README.md`
- `screenshots/` at 1440 pixels wide

## Decisions

**Static files, not a React app.** The brief asks for something that can be submitted and run. Opening `index.html`, or one static server command, avoids `npm install`, a build, and any secret.

**The summary is rules, and the UI says so.** The task allows a precomputed or rules-based summary and says to label it as an AI summary without pretending a live model is being called. The heading is “AI summary”. Next to it: “Rules on this device · no model call”. Under the paragraph: a language model is not called. The paragraph is assembled from the open items: how many are immediate, how many are for today, the top item and its strongest reason, the next high item with a different theme, who is blocked, and two events from this morning. Marking the incident done changes who is “first”. That was checked in the browser.

**The score is the product.** Points live in `js/engine.js`. The feed chips, the detail breakdown, and the “How the score is calculated” panel read those same rules. Done and snoozed change visibility. They do not create a second, hidden score.

**Weights were chosen so a manager can agree with the order, then locked.** The morning is an UPI outage, a VP asking for a readout before 11:00, the on-call thread where QA is blocked, then a separate refund escalation that sits just above the pull request that would fix it. A runbook that helps the outage scores 24, under the refunds, so a docs pull request does not outrank a merchant. Parked dark mode stays at 2 points and does not climb with age. Those weights are not from production traffic. `scripts/rank-check.js` pins the resulting order and the numbers (incident 76, VP email 70, thread 70, Buna email 60, and so on).

**Related mail and threads do not copy the incident SLA.** Otherwise the top of the feed would be three copies of the same outage. The thread is still Immediate because it needs an update before 11:30 and Kavya is blocked on it. The blocked-person cards list Kavya, Arjun, and Ishita even when the item itself is only “this week”.

**Today is a brief. The feed is the whole board.** Immediate work and today’s band are on the dashboard, with who is blocked and the timeline. This week and later are only in the feed, so the two screens are not the same list.

**Assign can change the score, and the screen says why.** High impact, or a waiting stakeholder, with nobody owning it, is +6. Assigning the VP email to Siddharth Nair drops it from 70 to 64 and from Immediate to Today. The “Saved on this device” card records “Score 70 → 64. The no-owner signal cleared. Band is now Today.”

**The clock is frozen.** Snooze options are later today (6:00 PM), tomorrow 9:00 AM, and Monday 9:00 AM. Because the demo clock stays at 9:42, a snooze remains until Undo, Unsnooze, or Reset. The sidebar says that. User actions are stamped one demo-minute apart (9:43, 9:44, 9:45) so the log stays inside the morning.

**Actions persist in this browser only.** `localStorage` key `workradar-aaroh-v1`. Reset deletes it. If the saved JSON is unreadable, the page shows an error and a reset, instead of crashing.

**The cast is fictional.** Aaroh Checkout, Priya’s squad, and the merchants (Neel Apparel, Dilli Thread Co., Buna Coffee, Harit Essentials) are invented. Razorpay is named only as the processor in the mock refund bug.

## What changed after it ran

The ranking script was run before the screens existed. The order matched the table in the README on the first check of the final weights. No score was hand-edited in the HTML. The UI reads the engine.

Browser checks (Playwright, Chromium) then covered: the summary text, feed order, detail breakdown, search hits, empty search, a search string that would be HTML if it were not escaped, the simulated error and Try again, assign then reload, mark done, snooze, undo, reset, a corrupt `localStorage` value, opening `index.html` via a file URL, and no horizontal overflow at 1440 and at 390. No page errors and no failed asset requests.

Two things were changed after looking:

- Search for “refund” also returned the UPI runbook, because its write-up mentioned Buna’s refunds. That sentence was rewritten. The refund search is the email, the pull request, and PAY-2091.
- The first screenshots included the “Demo changes cleared” toast left over from reset. They were retaken without it. The shots are full height at 1440 pixels wide.

## What this log is not

It is not the two-page PRD, a Figma link, or the 5–7 minute demo. Those are the other submission steps. It is also not a claim that a person edited the code after the agent. The adjustments above were made in the same session, after the rank script and the browser pass.
