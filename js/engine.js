/* WorkRadar ranking.
   Points live here, and the feed, the detail page, and the rules panel all read them.
   Done and snoozed change visibility. They do not invent a second score. */
(function (root) {
  const W = {
    impactHigh: 28,
    impactMed: 14,
    impactLow: 6,
    incident: 14,
    slaBreached: 26,
    sla4h: 22,
    sla24h: 12,
    dueOverdue: 18,
    dueSoon: 20,
    dueToday: 12,
    dueSprint: 12,
    exec: 16,
    customer: 16,
    legal: 14,
    accountRisk: 12,
    blockItem: 6,
    blockItemMax: 3,
    personFirst: 10,
    personExtra: 4,
    personMax: 18,
    review48: 10,
    review24: 6,
    reviewYou: 8,
    staleImpact: 6,
    staleAny: 4,
    staleImpactDays: 5,
    staleAnyDays: 7,
    unassigned: 6,
    incidentChannel: 12,
    supportsIncident: 10,
    ciFailing: 6,
    needsReviewer: 4,
    planning: 8,
    hygiene: 4,
    parked: 2,
    immediate: 70,
    today: 45,
    week: 20,
    dueSoonHours: 4,
    dueTodayHours: 12,
    dueSprintHours: 60,
    reviewLongHours: 48,
    reviewMidHours: 24,
  };

  const BANDS = {
    immediate: { label: "Immediate", hint: "70 and above" },
    today: { label: "Today", hint: "45 to 69" },
    week: { label: "This week", hint: "20 to 44" },
    later: { label: "Later", hint: "Under 20" },
    done: { label: "Cleared", hint: "Done" },
    snoozed: { label: "Snoozed", hint: "Hidden until the time you picked" },
  };

  const RULES = [
    { points: "28 / 14 / 6", label: "Customer impact", detail: "High, medium, or limited. A live checkout failure is high. One merchant’s pain is usually medium." },
    { points: "14", label: "Production incident", detail: "Added only when this item is the incident itself, not a related thread or email." },
    { points: "12", label: "Active incident thread", detail: "A live on-call thread. It does not inherit the incident’s SLA." },
    { points: "26 / 22 / 12", label: "Response SLA", detail: "Breached, inside 4 hours, or inside 24 hours. Not combined with a due date." },
    { points: "18 / 20 / 12", label: "Due or overdue", detail: "Overdue, needed within 4 hours, due today, or due before Friday’s sprint end. Only one applies." },
    { points: "16 / 16 / 14", label: "Who is asking", detail: "Leadership, a customer escalation, or a compliance deadline." },
    { points: "12", label: "Design partner may pause", detail: "A named account has said they will stop a rollout." },
    { points: "6 each, max 18", label: "Blocks other items", detail: "Up to three downstream items." },
    { points: "10, then 4", label: "People blocked", detail: "The first blocked person, then a smaller amount for each extra person, capped at 18." },
    { points: "10 / 6", label: "Waiting on review", detail: "Two days or more, or at least one day." },
    { points: "8", label: "Review requested from you", detail: "You are the reviewer. This stacks with wait time because it is sitting in your queue." },
    { points: "10", label: "Helps the active incident", detail: "Useful to the outage, without jumping ahead of customer work." },
    { points: "6", label: "CI is failing", detail: "The pull request is red." },
    { points: "6 / 4", label: "Age", detail: "Open 5 days with medium or high impact, or open 7 days otherwise. Parked items skip this." },
    { points: "6", label: "No owner yet", detail: "High impact, or someone important is waiting, and nobody owns it." },
    { points: "8", label: "Sprint planning signal", detail: "A planning note, not a delivery item." },
    { points: "4", label: "No reviewer yet", detail: "A pull request nobody has been asked to review." },
    { points: "4", label: "Engineering quality, no date", detail: "Worth doing, not this morning." },
    { points: "2", label: "Parked by product", detail: "Explicitly out of this sprint. That is the whole score." },
  ];

  function hoursUntil(iso, now) {
    return (new Date(iso).getTime() - now.getTime()) / 36e5;
  }

  function daysSince(iso, now) {
    return (now.getTime() - new Date(iso).getTime()) / 864e5;
  }

  function firstName(name) {
    return String(name || "").split(" ")[0];
  }

  function buildFactors(item, now) {
    const factors = [];
    function add(key, points, label, detail) {
      if (!points) return;
      factors.push({ key: key, points: points, label: label, detail: detail || "" });
    }

    if (item.customerImpact === "high") add("impact", W.impactHigh, "High customer impact", item.impactDetail);
    else if (item.customerImpact === "medium") add("impact", W.impactMed, "Moderate customer impact", item.impactDetail);
    else if (item.customerImpact === "low") add("impact", W.impactLow, "Limited customer impact", item.impactDetail);

    if (item.kind === "incident") add("incident", W.incident, "Production incident", item.incidentDetail);
    if (item.incidentChannel) add("channel", W.incidentChannel, "Active incident thread", item.channelDetail);

    if (item.slaAt) {
      const h = hoursUntil(item.slaAt, now);
      if (h < 0) add("sla", W.slaBreached, "SLA breached", item.slaDetail);
      else if (h <= W.dueSoonHours) add("sla", W.sla4h, "SLA inside 4 hours", item.slaDetail);
      else if (h <= 24) add("sla", W.sla24h, "SLA inside 24 hours", item.slaDetail);
    } else if (item.dueAt) {
      const h = hoursUntil(item.dueAt, now);
      if (h < 0) add("due", W.dueOverdue, "Overdue", item.dueDetail);
      else if (h <= W.dueSoonHours) add("due", W.dueSoon, "Needed within 4 hours", item.dueDetail);
      else if (h <= W.dueTodayHours) add("due", W.dueToday, "Due today", item.dueDetail);
      else if (h <= W.dueSprintHours) add("due", W.dueSprint, "Due this sprint", item.dueDetail);
    }

    if (item.stakeholder === "exec") add("exec", W.exec, "Leadership asked", item.stakeholderDetail);
    else if (item.stakeholder === "customer") add("customer", W.customer, "Customer escalation", item.stakeholderDetail);
    else if (item.stakeholder === "legal") add("legal", W.legal, "Compliance deadline", item.stakeholderDetail);

    if (item.accountRisk) add("account", W.accountRisk, "Design partner may pause", item.accountRiskDetail);

    const blocks = Math.min(item.blocksCount || 0, W.blockItemMax);
    if (blocks > 0) {
      const shown = item.blocksCount || blocks;
      const label = shown === 1 ? "Blocks 1 other item" : "Blocks " + shown + " other items";
      add("blocks", blocks * W.blockItem, label, item.blocksDetail);
    }

    const people = item.blockedPeople || [];
    if (people.length) {
      const pts = Math.min(W.personMax, W.personFirst + (people.length - 1) * W.personExtra);
      const label = people.length === 1 ? firstName(people[0]) + " is blocked" : people.length + " people are blocked";
      add("people", pts, label, item.blockedDetail);
    }

    if (item.reviewAskedAt) {
      const waited = -hoursUntil(item.reviewAskedAt, now);
      if (waited >= W.reviewLongHours) add("review", W.review48, "In review for 2 days or more", item.reviewDetail);
      else if (waited >= W.reviewMidHours) add("review", W.review24, "Waiting on review", item.reviewDetail);
    }

    if (item.reviewRequested) add("reviewYou", W.reviewYou, "Review requested from you", item.reviewDetail);
    if (item.supportsIncident) add("supports", W.supportsIncident, "Helps the active incident", item.supportsDetail);
    if (item.ciFailing) add("ci", W.ciFailing, "CI is failing", item.ciDetail);

    if (item.parked) {
      add("parked", W.parked, "Parked by product", item.parkedDetail);
    } else {
      const age = item.createdAt ? daysSince(item.createdAt, now) : 0;
      const impactful = item.customerImpact === "high" || item.customerImpact === "medium";
      if (age >= W.staleImpactDays && impactful) {
        add("age", W.staleImpact, "Open " + Math.floor(age) + " days", "The impact has been sitting.");
      } else if (age >= W.staleAnyDays) {
        add("age", W.staleAny, "Open " + Math.floor(age) + " days", "No recent movement.");
      }
    }

    if (!item.assignee && !item.parked && (item.customerImpact === "high" || item.stakeholder)) {
      add("owner", W.unassigned, "No owner yet", "Someone still needs to pick this up.");
    }

    if (item.planning) add("planning", W.planning, "Sprint planning signal", item.planningDetail);
    if (item.hygiene && !item.parked) add("hygiene", W.hygiene, "Engineering quality, no date", item.hygieneDetail);
    if (item.needsReviewer && !item.reviewAskedAt && !item.reviewRequested) {
      add("reviewer", W.needsReviewer, "No reviewer yet", item.reviewDetail);
    }

    factors.sort(function (a, b) {
      return b.points - a.points || a.label.localeCompare(b.label);
    });
    return factors;
  }

  function bandFor(score) {
    if (score >= W.immediate) return "immediate";
    if (score >= W.today) return "today";
    if (score >= W.week) return "week";
    return "later";
  }

  function signalScore(item, now) {
    const factors = buildFactors(item, now);
    const raw = factors.reduce(function (sum, factor) { return sum + factor.points; }, 0);
    return { score: Math.max(0, Math.min(100, raw)), factors: factors };
  }

  function applyOverride(item, override) {
    const next = Object.assign({}, item);
    if (!override) return next;
    if (typeof override.assignee === "string") next.assignee = override.assignee || null;
    return next;
  }

  function isDone(item, override) {
    if (override && override.done === true) return true;
    if (override && override.done === false) return item.status === "done";
    return item.status === "done";
  }

  function decorate(item, store, now) {
    const override = store && store.byId ? store.byId[item.id] : null;
    const merged = applyOverride(item, override);
    const scored = signalScore(merged, now);
    const done = isDone(item, override);
    const snoozedUntil = override && override.snoozedUntil;
    const snoozed = !done && !!snoozedUntil && new Date(snoozedUntil).getTime() > now.getTime();
    let band = bandFor(scored.score);
    if (done) band = "done";
    else if (snoozed) band = "snoozed";
    return Object.assign({}, merged, {
      score: scored.score,
      factors: scored.factors,
      band: band,
      bandLabel: BANDS[band].label,
      done: done,
      snoozed: snoozed,
      snoozedUntil: snoozed ? snoozedUntil : null,
      snoozeLabel: (override && override.snoozeLabel) || "",
    });
  }

  function compare(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    const ad = a.slaAt || a.dueAt || "9999";
    const bd = b.slaAt || b.dueAt || "9999";
    if (ad !== bd) return ad < bd ? -1 : 1;
    return String(a.displayId).localeCompare(String(b.displayId));
  }

  function decorateAll(items, store, now) {
    return items.map(function (item) { return decorate(item, store, now); }).sort(compare);
  }

  function activeItems(list) {
    return list.filter(function (item) { return !item.done && !item.snoozed; });
  }

  function haystack(item) {
    return [
      item.title,
      item.displayId,
      item.id,
      item.brief,
      item.assignee,
      item.reporter,
      item.project,
      item.source,
      item.kind,
      item.channel,
      item.body && item.body.join(" "),
      (item.blockedPeople || []).join(" "),
      (item.merchants || []).join(" "),
      (item.signals || []).map(function (s) { return s.label + " " + s.value; }).join(" "),
      (item.factors || []).map(function (f) { return f.label + " " + f.detail; }).join(" "),
    ].join("\n").toLowerCase();
  }

  function searchItems(list, query) {
    const terms = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return list.filter(function (item) {
      const hay = haystack(item);
      return terms.every(function (term) { return hay.indexOf(term) !== -1; });
    });
  }

  function blockedReport(list, people) {
    const directory = new Map((people || []).map(function (p) { return [p.name, p]; }));
    const map = new Map();
    list.filter(function (item) { return !item.done && !item.snoozed; }).forEach(function (item) {
      (item.blockedPeople || []).forEach(function (name) {
        if (!map.has(name)) map.set(name, []);
        map.get(name).push(item);
      });
    });
    const rows = Array.from(map.entries()).map(function (entry) {
      const person = directory.get(entry[0]) || {};
      return {
        name: entry[0],
        role: person.role || "",
        items: entry[1].slice().sort(compare),
      };
    });
    rows.sort(function (a, b) {
      return b.items.length - a.items.length || a.name.localeCompare(b.name);
    });
    return rows;
  }

  function countPhrase(n, singular, plural) {
    if (n === 1) return "One " + singular;
    return n + " " + plural;
  }

  function summarize(list, events, people) {
    const active = activeItems(list);
    const immediate = active.filter(function (item) { return item.band === "immediate"; });
    const today = active.filter(function (item) { return item.band === "today"; });
    const week = active.filter(function (item) { return item.band === "week"; });
    const later = active.filter(function (item) { return item.band === "later"; });
    const blocked = blockedReport(active, people || []);
    const top = active[0];
    let opening;

    if (immediate.length === 0 && today.length === 0) {
      opening = "Nothing needs you immediately, and today’s list is clear.";
    } else if (immediate.length === 0) {
      opening = "Nothing needs you immediately. " + (today.length === 1 ? "One item belongs" : today.length + " items belong") + " on today’s list.";
    } else if (today.length === 0) {
      opening = countPhrase(immediate.length, "item needs", "items need") + " you immediately. The rest can wait.";
    } else {
      const more = today.length === 1 ? "one more belongs" : today.length + " more belong";
      opening = countPhrase(immediate.length, "item needs", "items need") + " you immediately, and " + more + " on today’s list.";
    }

    let lead = "";
    if (top) {
      const factor = top.factors[0];
      const because = factor && factor.detail ? factor.detail : factor ? factor.label + "." : "";
      lead = top.title + " (" + top.displayId + ") is first, at " + top.score + ". " + because;
    }

    let alt = "";
    if (top) {
      const other = active.slice(1, 8).find(function (item) {
        return item.theme !== top.theme && item.brief && item.score >= W.today;
      });
      if (other) alt = other.brief;
    }

    let blockedSentence = "Nobody on the squad is blocked.";
    if (blocked.length === 1) blockedSentence = blocked[0].name + " is blocked.";
    else if (blocked.length === 2) blockedSentence = blocked[0].name + " and " + blocked[1].name + " are blocked.";
    else if (blocked.length > 2) {
      const names = blocked.map(function (p) { return p.name; });
      blockedSentence = names.slice(0, -1).join(", ") + ", and " + names[names.length - 1] + " are blocked.";
    }

    const bits = (events || [])
      .filter(function (event) { return event.inSummary && event.summaryText; })
      .slice()
      .sort(function (a, b) { return a.at < b.at ? -1 : 1; })
      .map(function (event) { return event.summaryText; });
    let morning = "";
    if (bits.length === 1) morning = "This morning, " + bits[0] + ".";
    else if (bits.length >= 2) morning = "This morning, " + bits[0] + ", and " + bits[1] + ".";

    return {
      opening: opening,
      lead: lead,
      alt: alt,
      blockedSentence: blockedSentence,
      morning: morning,
      immediate: immediate.length,
      today: today.length,
      week: week.length,
      later: later.length,
      blocked: blocked.length,
      open: active.length,
    };
  }

  function chipsFor(factors) {
    const sorted = factors.slice().sort(function (a, b) {
      return b.points - a.points || a.label.localeCompare(b.label);
    });
    const picked = sorted.slice(0, 3);
    ["people", "owner", "reviewYou"].forEach(function (key) {
      const found = sorted.find(function (factor) { return factor.key === key; });
      if (found && picked.indexOf(found) === -1) picked.push(found);
    });
    return picked;
  }

  root.WorkRadarEngine = {
    W: W,
    BANDS: BANDS,
    RULES: RULES,
    buildFactors: buildFactors,
    bandFor: bandFor,
    signalScore: signalScore,
    decorate: decorate,
    decorateAll: decorateAll,
    activeItems: activeItems,
    searchItems: searchItems,
    blockedReport: blockedReport,
    summarize: summarize,
    chipsFor: chipsFor,
    compare: compare,
    hoursUntil: hoursUntil,
    daysSince: daysSince,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
