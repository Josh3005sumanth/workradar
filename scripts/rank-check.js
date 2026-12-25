const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "js/data.js"), "utf8"), context, { filename: "data.js" });
vm.runInContext(fs.readFileSync(path.join(root, "js/engine.js"), "utf8"), context, { filename: "engine.js" });
vm.runInContext(fs.readFileSync(path.join(root, "js/store.js"), "utf8"), context, { filename: "store.js" });

const data = context.WorkRadarData;
const engine = context.WorkRadarEngine;
const now = new Date(data.now);
const all = engine.decorateAll(data.items, { byId: {} }, now);
const active = engine.activeItems(all);

active.forEach(function (item, index) {
  const bits = item.factors.map(function (factor) { return factor.key + ":" + factor.points; }).join(" ");
  console.log(
    String(index + 1).padStart(2),
    String(item.score).padStart(3),
    item.band.padEnd(10),
    item.displayId.padEnd(10),
    bits
  );
});

const summary = engine.summarize(all, data.events, data.people);
console.log("\n" + summary.opening);
console.log(summary.lead);
console.log(summary.alt);
console.log(summary.blockedSentence);
console.log(summary.morning);
console.log(JSON.stringify({
  immediate: summary.immediate,
  today: summary.today,
  week: summary.week,
  later: summary.later,
  blocked: summary.blocked,
  open: summary.open,
}));

const expected = [
  "pay-2148",
  "email-vp",
  "slack-upi",
  "email-buna",
  "pr-482",
  "pay-2091",
  "pay-2110",
  "pay-2077",
  "email-rbi",
  "slack-copy",
  "pay-2124",
  "pr-491",
  "pr-476",
  "pr-488",
  "slack-sprint",
  "pay-2133",
  "pay-2066",
  "pay-2088",
];

const got = active.map(function (item) { return item.id; });
if (got.join() !== expected.join()) {
  console.error("ORDER MISMATCH");
  console.error(got);
  process.exit(1);
}

const scores = Object.fromEntries(active.map(function (item) { return [item.id, item.score]; }));
const expectScore = {
  "pay-2148": 76,
  "email-vp": 70,
  "slack-upi": 70,
  "email-buna": 60,
  "pr-482": 56,
  "pay-2091": 52,
  "pay-2110": 50,
  "pay-2077": 48,
  "email-rbi": 46,
  "slack-copy": 42,
  "pay-2124": 26,
  "pr-491": 24,
  "pr-476": 12,
  "pr-488": 8,
  "slack-sprint": 8,
  "pay-2133": 6,
  "pay-2066": 4,
  "pay-2088": 2,
};
Object.keys(expectScore).forEach(function (id) {
  if (scores[id] !== expectScore[id]) {
    console.error("SCORE", id, scores[id], "expected", expectScore[id]);
    process.exit(1);
  }
});

if (summary.immediate !== 3 || summary.today !== 6 || summary.blocked !== 3) {
  console.error("SUMMARY COUNTS", summary);
  process.exit(1);
}
if (summary.blockedSentence.indexOf("Kavya Reddy") !== 0) {
  console.error(summary.blockedSentence);
  process.exit(1);
}
if (summary.alt.indexOf("Buna Coffee") === -1) {
  console.error("ALT", summary.alt);
  process.exit(1);
}

const assigned = engine.decorateAll(data.items, { byId: { "email-vp": { assignee: "Siddharth Nair" } } }, now);
const email = assigned.find(function (item) { return item.id === "email-vp"; });
if (email.score !== 64 || email.band !== "today" || email.assignee !== "Siddharth Nair") {
  console.error("ASSIGN", email.score, email.band, email.assignee);
  process.exit(1);
}

const done = engine.activeItems(engine.decorateAll(data.items, { byId: { "pay-2148": { done: true } } }, now));
if (done[0].id !== "email-vp" || done.some(function (item) { return item.id === "pay-2148"; })) {
  console.error("DONE FILTER FAILED");
  process.exit(1);
}

const snoozed = engine.decorateAll(data.items, {
  byId: { "pr-488": { snoozedUntil: "2026-12-17T09:00:00+05:30", snoozeLabel: "Tomorrow · 9:00 AM" } },
}, now);
const nodeBump = snoozed.find(function (item) { return item.id === "pr-488"; });
if (!nodeBump.snoozed || engine.activeItems(snoozed).some(function (item) { return item.id === "pr-488"; })) {
  console.error("SNOOZE FAILED");
  process.exit(1);
}

const refunds = engine.searchItems(all, "refund");
if (!refunds.some(function (item) { return item.id === "pay-2091"; }) || !refunds.some(function (item) { return item.id === "email-buna"; })) {
  console.error("SEARCH FAILED", refunds.map(function (item) { return item.id; }));
  process.exit(1);
}
if (engine.searchItems(all, "xylophone").length !== 0) {
  console.error("EMPTY SEARCH FAILED");
  process.exit(1);
}

console.log("rank-check ok");
