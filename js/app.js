/* Screens, actions, and the local save. Ranking lives in engine.js. */
(function () {
  const Data = window.WorkRadarData;
  const Engine = window.WorkRadarEngine;
  const Store = window.WorkRadarStore;
  const NOW = new Date(Data.now);
  let state = Store.load();
  let toastTimer = 0;

  const SOURCES = { jira: "Jira", github: "GitHub", slack: "Slack", email: "Email", you: "You" };
  const KINDS = {
    incident: "Incident",
    bug: "Bug",
    story: "Story",
    task: "Task",
    pr: "Pull request",
    thread: "Thread",
    email: "Email",
  };
  const STATUS = {
    open: "Open",
    in_progress: "In progress",
    in_review: "In review",
    blocked: "Blocked",
    done: "Done",
  };
  const FILTERS = [
    ["all", "All"],
    ["immediate", "Immediate"],
    ["today", "Today"],
    ["week", "This week"],
    ["later", "Later"],
    ["blocked", "Blocked"],
    ["unassigned", "Unassigned"],
    ["snoozed", "Snoozed"],
    ["cleared", "Cleared"],
  ];
  const SOURCE_FILTERS = ["jira", "github", "slack", "email"];

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function highlight(text, query) {
    const raw = String(text == null ? "" : text);
    const terms = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return esc(raw);
    const lower = raw.toLowerCase();
    const ranges = [];
    terms.forEach(function (term) {
      let i = 0;
      while (i < lower.length) {
        const at = lower.indexOf(term, i);
        if (at < 0) break;
        ranges.push([at, at + term.length]);
        i = at + term.length;
      }
    });
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    const merged = [];
    ranges.forEach(function (range) {
      const last = merged[merged.length - 1];
      if (!last || range[0] > last[1]) merged.push([range[0], range[1]]);
      else last[1] = Math.max(last[1], range[1]);
    });
    let out = "";
    let cursor = 0;
    merged.forEach(function (range) {
      out += esc(raw.slice(cursor, range[0]));
      out += "<mark>" + esc(raw.slice(range[0], range[1])) + "</mark>";
      cursor = range[1];
    });
    return out + esc(raw.slice(cursor));
  }

  function istParts(date) {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "short",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const map = {};
    fmt.formatToParts(date).forEach(function (part) { map[part.type] = part.value; });
    return map;
  }

  function istKey(date) {
    const p = istParts(date);
    return p.year + "-" + p.month + "-" + p.day;
  }

  function formatTime(iso) {
    const p = istParts(new Date(iso));
    let hour = Number(p.hour);
    const ap = hour >= 12 ? "PM" : "AM";
    hour = hour % 12;
    if (hour === 0) hour = 12;
    return hour + ":" + p.minute + " " + ap;
  }

  function formatShort(iso) {
    const p = istParts(new Date(iso));
    return Number(p.day) + " " + p.month;
  }

  function formatWhen(iso) {
    const date = new Date(iso);
    if (istKey(date) === istKey(NOW)) return formatTime(iso);
    const yesterday = new Date(NOW.getTime() - 864e5);
    if (istKey(date) === istKey(yesterday)) return "Yesterday, " + formatTime(iso);
    return formatShort(iso) + ", " + formatTime(iso);
  }

  function formatUntil(iso) {
    const p = istParts(new Date(iso));
    const n = istParts(NOW);
    const time = formatTime(iso);
    if (p.day === n.day && p.month === n.month && p.year === n.year) return "today, " + time;
    return p.weekday + ", " + time;
  }

  function longDate(date) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(date);
  }

  function initials(name) {
    return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (part) {
      return part.charAt(0);
    }).join("").toUpperCase();
  }

  function colorFor(name) {
    const palette = ["#1f4d45", "#8a4b08", "#234e6d", "#6b3a4a", "#3d5c2e", "#3d4d66", "#7a3e2e", "#3f4a2a"];
    let hash = 0;
    const text = String(name || "");
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return palette[hash % palette.length];
  }

  function avatar(name, size) {
    const cls = size ? "avatar " + size : "avatar";
    return '<span class="' + cls + '" style="background:' + colorFor(name) + '" aria-hidden="true">' + esc(initials(name)) + "</span>";
  }

  function icon(name) {
    if (name === "radar") {
      return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="16" cy="16" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="16" cy="16" r="1.8" fill="currentColor"/><path d="M16 16 L25 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    }
    if (name === "list") {
      return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 7h11M8 12h11M8 17h11"/><path d="M4.5 7h.01M4.5 12h.01M4.5 17h.01" stroke-width="2.4"/></svg>';
    }
    if (name === "search") {
      return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/></svg>';
    }
    if (name === "close") {
      return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>';
    }
    return "";
  }

  function emptyArt() {
    return '<svg viewBox="0 0 72 72" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="36" cy="36" r="22" stroke-dasharray="4 6"/><circle cx="36" cy="36" r="12"/><path d="M36 36 L52 24" stroke-linecap="round"/><circle cx="36" cy="36" r="2" fill="currentColor" stroke="none"/></svg>';
  }

  function errorArt() {
    return '<svg viewBox="0 0 72 72" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="36" cy="36" r="22"/><path d="M26 26l20 20M46 26L26 46" stroke-linecap="round"/></svg>';
  }

  function currentItems() {
    return Engine.decorateAll(Data.items, state, NOW);
  }

  function findItem(id) {
    return currentItems().find(function (item) { return item.id === id; }) || null;
  }

  function rawItem(id) {
    return Data.items.find(function (item) { return item.id === id; }) || null;
  }

  function parseHash() {
    const raw = (location.hash || "#/").replace(/^#/, "");
    const qIndex = raw.indexOf("?");
    const path = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
    const params = new URLSearchParams(qIndex >= 0 ? raw.slice(qIndex + 1) : "");
    const parts = path.split("/").filter(Boolean);
    if (parts[0] === "feed") return { name: "feed", filter: params.get("f") || "all" };
    if (parts[0] === "item" && parts[1]) return { name: "item", id: decodeURIComponent(parts[1]) };
    if (parts[0] === "search") return { name: "search", q: params.get("q") || "" };
    if (parts[0] === "error") return { name: "error" };
    return { name: "dashboard" };
  }

  function deadline(item) {
    if (item.done && item.status === "done") return "Merged";
    if (item.done) return "Cleared";
    if (item.snoozed) return "Snoozed until " + formatUntil(item.snoozedUntil);
    if (item.slaAt) {
      const hours = Engine.hoursUntil(item.slaAt, NOW);
      return hours < 0 ? "SLA breached" : "SLA " + formatTime(item.slaAt);
    }
    if (item.dueAt) {
      const hours = Engine.hoursUntil(item.dueAt, NOW);
      if (hours < 0) return "Overdue " + formatShort(item.dueAt);
      if (hours <= 12) return "Due " + formatTime(item.dueAt);
      return "Due " + formatShort(item.dueAt);
    }
    return "";
  }

  function chipsHtml(factors) {
    const chips = Engine.chipsFor(factors);
    if (!chips.length) return "";
    return '<p class="chips">' + chips.map(function (factor) {
      return '<span class="chip">' + esc(factor.label) + "</span>";
    }).join("") + "</p>";
  }

  function sourceBadge(source) {
    return '<span class="badge src-' + esc(source) + '">' + esc(SOURCES[source] || source) + "</span>";
  }

  function actionLabel(entry) {
    if (entry.action === "assign") return entry.detail === "Unassigned" ? "Unassigned" : "Assigned to " + entry.detail;
    if (entry.action === "done") return "Marked done";
    if (entry.action === "reopen") return "Reopened";
    if (entry.action === "snooze") return "Snoozed until " + entry.detail;
    if (entry.action === "unsnooze") return "Snooze cleared";
    return entry.action;
  }

  function actionButtons(item, compact) {
    const id = esc(item.id);
    if (item.status === "done") return '<button type="button" class="btn" disabled>Merged</button>';
    const kbd = function (key) { return compact ? "" : " <kbd>" + key + "</kbd>"; };
    const assign = '<button type="button" class="btn" data-action="assign" data-id="' + id + '">Assign' + kbd("A") + "</button>";
    let snooze = "";
    if (!item.done && item.snoozed) snooze = '<button type="button" class="btn" data-action="unsnooze" data-id="' + id + '">Unsnooze</button>';
    else if (!item.done) snooze = '<button type="button" class="btn" data-action="snooze" data-id="' + id + '">Snooze' + kbd("S") + "</button>";
    const done = item.done
      ? '<button type="button" class="btn" data-action="reopen" data-id="' + id + '">Reopen</button>'
      : '<button type="button" class="btn" data-action="done" data-id="' + id + '">' + (compact ? "Done" : "Mark done") + kbd("E") + "</button>";
    return assign + snooze + done;
  }

  function feedRow(item, query) {
    const title = query ? highlight(item.title, query) : esc(item.title);
    const when = deadline(item);
    return '<article class="feed-row" data-item-id="' + esc(item.id) + '">' +
      '<div class="score ' + item.band + '"><span class="sr-only">Priority score </span>' + item.score + "</div>" +
      '<div class="feed-main">' +
        '<div class="feed-title"><a href="#/item/' + encodeURIComponent(item.id) + '">' + title + '</a><span class="band-pill ' + item.band + '">' + esc(item.bandLabel) + "</span></div>" +
        chipsHtml(item.factors) +
        '<div class="meta"><span>' + esc(KINDS[item.kind] || "Item") + " · " + esc(SOURCES[item.source] || item.source) + " · " + esc(item.displayId) + "</span>" +
          "<span>" + esc(item.assignee || "Unassigned") + "</span>" +
          (when ? "<span>" + esc(when) + "</span>" : "") +
          (item.channel ? "<span>" + esc(item.channel) + "</span>" : "") +
          '<span class="row-actions">' + actionButtons(item, true) + "</span></div>" +
      "</div></article>";
  }

  function updatesHtml() {
    if (!state.log.length) return "";
    const all = currentItems();
    const rows = state.log.slice().reverse().slice(0, 5).map(function (entry) {
      const item = all.find(function (row) { return row.id === entry.id; });
      return '<a class="update" href="#/item/' + encodeURIComponent(entry.id) + '">' +
        '<span class="update-action">' + esc(actionLabel(entry)) + "</span>" +
        '<span class="update-title">' + esc(item ? item.title : entry.id) + "</span>" +
        (entry.scoreNote ? '<span class="update-note">' + esc(entry.scoreNote) + "</span>" : "") +
        "</a>";
    }).join("");
    return '<section class="updates"><div class="updates-head"><h2>Saved on this device</h2><button type="button" class="btn" data-action="undo">Undo last</button></div>' + rows + "</section>";
  }

  function personalGroups(all) {
    const snoozed = all.filter(function (item) { return item.snoozed; });
    const cleared = all.filter(function (item) {
      return item.done && state.byId[item.id] && state.byId[item.id].done === true;
    });
    let html = "";
    if (snoozed.length) {
      html += '<section class="personal"><h3>Snoozed</h3><div class="panel">' + snoozed.map(function (item) { return feedRow(item); }).join("") + "</div></section>";
    }
    if (cleared.length) {
      html += '<section class="personal"><h3>Cleared by you</h3><div class="panel">' + cleared.map(function (item) { return feedRow(item); }).join("") + "</div></section>";
    }
    return html;
  }

  function applyFilter(all, filter) {
    if (filter === "snoozed") return all.filter(function (item) { return item.snoozed; });
    if (filter === "cleared") return all.filter(function (item) { return item.done; });
    const active = Engine.activeItems(all);
    if (SOURCE_FILTERS.indexOf(filter) !== -1) return active.filter(function (item) { return item.source === filter; });
    if (filter === "blocked") return active.filter(function (item) { return (item.blockedPeople || []).length; });
    if (filter === "unassigned") return active.filter(function (item) { return !item.assignee; });
    if (filter === "immediate" || filter === "today" || filter === "week" || filter === "later") {
      return active.filter(function (item) { return item.band === filter; });
    }
    return active;
  }

  function dashboardHtml(all) {
    const active = Engine.activeItems(all);
    const summary = Engine.summarize(all, Data.events, Data.people);
    const immediate = active.filter(function (item) { return item.band === "immediate"; });
    const today = active.filter(function (item) { return item.band === "today"; });
    const ranks = new Map(active.map(function (item, index) { return [item.id, index + 1]; }));
    const blocked = Engine.blockedReport(all, Data.people);
    const squad = Data.squad;

    const cards = immediate.map(function (item) {
      const detail = item.factors[0] && item.factors[0].detail ? item.factors[0].detail : item.brief;
      const rank = String(ranks.get(item.id) || "").padStart(2, "0");
      return '<a class="urgent" data-item-id="' + esc(item.id) + '" href="#/item/' + encodeURIComponent(item.id) + '">' +
        '<div class="urgent-top"><span class="rank-no">' + rank + "</span>" +
          '<span class="score ' + item.band + '"><span class="sr-only">Priority score </span>' + item.score + "</span></div>" +
        "<div>" + sourceBadge(item.source) + (item.kind === "incident" ? ' <span class="badge kind-incident">Incident</span>' : "") + "</div>" +
        "<h3>" + esc(item.title) + "</h3>" +
        '<p class="why">' + esc(detail) + "</p>" +
        '<div class="who">' + avatar(item.assignee || "Unassigned", "sm") + "<span>" + esc(item.assignee || "Unassigned") + (deadline(item) ? " · " + esc(deadline(item)) : "") + "</span></div>" +
        "</a>";
    }).join("");

    const todayRows = today.map(function (item) {
      return '<a class="work-row" href="#/item/' + encodeURIComponent(item.id) + '">' +
        '<span class="rank">' + ranks.get(item.id) + "</span>" +
        "<div><h3>" + esc(item.title) + "</h3>" + chipsHtml(item.factors) +
          '<div class="meta"><span>' + esc(SOURCES[item.source]) + " · " + esc(item.displayId) + "</span><span>" + esc(item.assignee || "Unassigned") + "</span>" +
          (deadline(item) ? "<span>" + esc(deadline(item)) + "</span>" : "") + "</div></div>" +
        '<span class="score ' + item.band + '"><span class="sr-only">Priority score </span>' + item.score + "</span></a>";
    }).join("");

    const people = blocked.map(function (person) {
      const oldest = person.items.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; })[0];
      const links = person.items.map(function (item) {
        return '<li><a href="#/item/' + encodeURIComponent(item.id) + '">' + esc(item.displayId) + "</a> " + esc(item.title) + "</li>";
      }).join("");
      return '<article class="person-card"><header>' + avatar(person.name) +
        "<div><h3>" + esc(person.name) + "</h3><p class=\"role\">" + esc(person.role || "Squad") + "</p></div></header>" +
        '<p class="stuck">Blocked on ' + person.items.length + (person.items.length === 1 ? " item" : " items") + " · since " + esc(formatShort(oldest.createdAt)) + "</p>" +
        "<ul>" + links + "</ul></article>";
    }).join("");

    const events = Data.events.map(function (event) {
      return { at: event.at, source: event.source, itemId: event.itemId, text: event.text };
    }).concat(state.log.map(function (entry) {
      const item = all.find(function (row) { return row.id === entry.id; });
      return {
        at: entry.at,
        source: "you",
        itemId: entry.id,
        text: actionLabel(entry) + (item ? " · " + item.title : ""),
      };
    })).sort(function (a, b) { return a.at < b.at ? 1 : -1; });

    const timeline = events.map(function (event) {
      const item = all.find(function (row) { return row.id === event.itemId; });
      const link = item ? '<a href="#/item/' + encodeURIComponent(item.id) + '">' + esc(item.displayId) + "</a> " : "";
      return "<li><time datetime=\"" + esc(event.at) + "\">" + esc(formatTime(event.at)) + '</time><span class="dot" aria-hidden="true"></span><p class="tl-text">' + sourceBadge(event.source) + " " + link + esc(event.text) + "</p></li>";
    }).join("");

    const immediateBlock = immediate.length
      ? '<div class="urgent-grid">' + cards + "</div>"
      : '<div class="panel"><div class="empty"><h2>Nothing needs you immediately.</h2><p>The next items are on today’s list, or the open feed is clear.</p></div></div>';

    const todayBlock = today.length
      ? '<div class="panel">' + todayRows + "</div>"
      : '<div class="panel"><div class="empty"><h2>Today’s list is clear.</h2><p>What is left can wait until later in the week.</p></div></div>';

    const blockedBlock = blocked.length
      ? '<div class="people-grid">' + people + "</div>"
      : '<div class="panel"><div class="empty"><h2>Nobody is blocked.</h2><p>Every open item has a path forward.</p></div></div>';

    return '<div class="view-inner">' +
      '<p class="kicker">' + esc(longDate(NOW)) + " · " + esc(formatTime(Data.now)) + " IST</p>" +
      '<h1 class="page-title">Good morning, Priya.</h1>' +
      '<p class="lede">' + esc(squad.team) + " squad, ranked for this morning. " + esc(squad.sprint) + " ends " + esc(squad.sprintEnds) + ".</p>" +
      updatesHtml() +
      '<section class="summary" aria-labelledby="summary-label">' +
        "<div>" +
          '<div class="summary-head"><span class="summary-label" id="summary-label">AI summary</span><span class="pill">Rules on this device · no model call</span></div>' +
          '<p class="lead">' + esc(summary.opening) + " " + esc(summary.lead) + "</p>" +
          '<p class="rest">' + esc([summary.alt, summary.blockedSentence, summary.morning].filter(Boolean).join(" ")) + "</p>" +
          '<p class="honesty">Composed on this device from the signals below. Assign, finish, or snooze something and this paragraph updates. A language model is not called.</p>' +
        "</div>" +
        '<div class="stats">' +
          '<div class="stat hot"><b>' + summary.immediate + "</b><span>Immediate</span></div>" +
          '<div class="stat"><b>' + summary.today + "</b><span>Today</span></div>" +
          '<div class="stat"><b>' + summary.blocked + "</b><span>Blocked</span></div>" +
          '<div class="stat"><b>' + summary.open + "</b><span>Open</span></div>" +
        "</div></section>" +
      '<div class="section-head"><h2>Needs immediate attention</h2><p>' + immediate.length + " in this band</p></div>" +
      immediateBlock +
      '<div class="section-head"><h2>Top work for the day</h2><p>After the immediate band</p></div>' +
      todayBlock +
      '<p class="more-link">The <a href="#/feed">priority feed</a> also has ' + summary.week + " for this week and " + summary.later + " later.</p>" +
      '<div class="section-head"><h2>Who is blocked</h2><p>' + blocked.length + (blocked.length === 1 ? " person" : " people") + "</p></div>" +
      blockedBlock +
      '<div class="section-head"><h2>What happened today</h2><p>Since midnight IST</p></div>' +
      '<div class="panel"><ol class="timeline">' + timeline + "</ol></div></div>";
  }

  function feedHtml(all, filter) {
    const known = FILTERS.map(function (row) { return row[0]; }).concat(SOURCE_FILTERS);
    const selected = known.indexOf(filter) === -1 ? "all" : filter;
    const rows = applyFilter(all, selected);
    const summary = Engine.summarize(all, Data.events, Data.people);
    const bandLinks = FILTERS.map(function (row) {
      const count = applyFilter(all, row[0]).length;
      const current = selected === row[0] ? ' aria-current="true"' : "";
      const href = row[0] === "all" ? "#/feed" : "#/feed?f=" + row[0];
      return '<a href="' + href + '"' + current + ">" + esc(row[1]) + " <span>" + count + "</span></a>";
    }).join("");
    const sourceLinks = SOURCE_FILTERS.map(function (source) {
      const count = applyFilter(all, source).length;
      const current = selected === source ? ' aria-current="true"' : "";
      return '<a href="#/feed?f=' + source + '"' + current + ">" + esc(SOURCES[source]) + " <span>" + count + "</span></a>";
    }).join("");
    const list = rows.length
      ? '<div class="panel">' + rows.map(function (item) { return feedRow(item); }).join("") + "</div>"
      : '<div class="panel"><div class="empty"><h2>Nothing in this view.</h2><p>Another filter will have the rest. Cleared and snoozed items stay out of the open list.</p><p><a class="btn" href="#/feed">Show the open feed</a></p></div></div>';
    const rules = Engine.RULES.map(function (rule) {
      return "<li><strong>" + esc(rule.label) + "</strong> · " + esc(rule.points) + "<br><span>" + esc(rule.detail) + "</span></li>";
    }).join("");
    return '<div class="view-inner">' +
      '<p class="kicker">Ranked at ' + esc(formatTime(Data.now)) + " IST</p>" +
      '<h1 class="page-title">Priority feed</h1>' +
      '<p class="lede">' + summary.open + " open signals, highest score first. The points are the reason. Done and snoozed items stay out until you ask for them.</p>" +
      updatesHtml() +
      (selected === "all" ? personalGroups(all) : "") +
      '<div class="filter-row"><span class="filter-label">View</span><div class="filters">' + bandLinks + "</div></div>" +
      '<div class="filter-row"><span class="filter-label">Source</span><div class="filters">' + sourceLinks + "</div></div>" +
      '<p class="band-line">Immediate is 70 and above. Today is 45 to 69. This week is 20 to 44. Under 20 can wait. A tie goes to the earliest deadline, then the id.</p>' +
      list +
      '<details class="rules"><summary>How the score is calculated</summary><ol>' + rules + "</ol>" +
      "<p>Related mail and threads do not inherit the incident SLA, so a customer escalation can outrank a coordination thread. Parked work stays at the bottom even if it is old. Changing the owner can move the score when the only extra points were “no owner”.</p></details></div>";
  }

  function detailHtml(all, id) {
    const item = all.find(function (row) { return row.id === id; });
    if (!item) {
      return '<div class="view-inner"><div class="empty">' + emptyArt() +
        "<h1>That item is not in this demo.</h1><p>WorkRadar only has the checkout squad’s sample signals.</p>" +
        '<p><a class="btn" href="#/feed">Back to the feed</a></p></div></div>';
    }
    const factors = item.factors.map(function (factor) {
      return '<div class="factor"><b>+' + factor.points + "</b><div><strong>" + esc(factor.label) + "</strong>" +
        (factor.detail ? "<p>" + esc(factor.detail) + "</p>" : "") + "</div></div>";
    }).join("");
    const signals = (item.signals || []).map(function (signal) {
      return "<dt>" + esc(signal.label) + "</dt><dd>" + esc(signal.value) + "</dd>";
    }).join("");
    const activity = (item.activity || []).slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; }).map(function (entry) {
      return "<li><time datetime=\"" + esc(entry.at) + "\">" + esc(formatWhen(entry.at)) + "</time><div><strong>" + esc(entry.actor) + "</strong><span>" + esc(entry.text) + "</span></div></li>";
    }).join("");
    const userNotes = state.log.filter(function (entry) { return entry.id === item.id; }).slice().reverse().map(function (entry) {
      return "<li><time datetime=\"" + esc(entry.at) + "\">" + esc(formatWhen(entry.at)) + "</time><div><strong>You</strong><span>" + esc(actionLabel(entry)) +
        (entry.scoreNote ? ". " + esc(entry.scoreNote) : "") + "</span></div></li>";
    }).join("");
    const related = (item.related || []).map(function (rel) {
      const other = all.find(function (row) { return row.id === rel; });
      if (!other) return "";
      return '<li><a href="#/item/' + encodeURIComponent(other.id) + '">' + esc(other.displayId) + " · " + esc(other.title) + "</a><span>" + other.score + "</span></li>";
    }).join("");
    let banner = "";
    if (item.status === "done") banner = '<p class="banner">Merged this morning. It stays in the day as something that already happened.</p>';
    else if (item.done) banner = '<p class="banner">You marked this done. It is hidden from Today and the open feed.</p>';
    else if (item.snoozed) banner = '<p class="banner warn">Snoozed until ' + esc(formatUntil(item.snoozedUntil)) + ". It stays hidden because the demo clock does not move.</p>";
    const peopleBits = [
      "<div>" + avatar(item.assignee || "Unassigned", "sm") + "<span><strong>Owner.</strong> " + esc(item.assignee || "Unassigned") + "</span></div>",
      item.reporter ? "<div>" + avatar(item.reporter, "sm") + "<span><strong>From.</strong> " + esc(item.reporter) + "</span></div>" : "",
    ].concat((item.blockedPeople || []).map(function (name) {
      return "<div>" + avatar(name, "sm") + "<span><strong>Blocked.</strong> " + esc(name) + "</span></div>";
    })).join("");
    const note = item.done
      ? "Cleared items leave the ranking. These points are what the signals were worth."
      : item.snoozed
        ? "Snoozed items keep their score and stay out of the open list."
        : "These points are the whole reason it sits here. Immediate starts at 70. Today starts at 45.";
    return '<div class="view-inner"><a class="back" href="#/feed">← Priority feed</a>' +
      '<div class="detail-grid">' +
        '<header class="detail-head">' +
          '<p class="kicker">' + esc(KINDS[item.kind] || "Item") + " · " + esc(SOURCES[item.source] || "") + " · " + esc(item.displayId) + " · " + esc(STATUS[item.status] || item.status) + "</p>" +
          '<h1 class="page-title">' + esc(item.title) + "</h1>" +
          (item.brief ? '<p class="lede">' + esc(item.brief) + "</p>" : "") +
          '<div class="action-bar">' + actionButtons(item, false) + "</div>" +
          banner +
        "</header>" +
        '<aside class="scorecard">' +
          '<p class="kicker">' + esc(item.bandLabel) + "</p>" +
          '<p class="score-xl ' + item.band + '">' + item.score + "</p>" +
          "<p>" + esc(note) + "</p>" +
          "<h2>Why this rank</h2>" +
          factors +
          '<p class="total">Total ' + item.score + " of 100</p>" +
          "<h2>People</h2><div class=\"people-inline\">" + peopleBits + "</div>" +
          (related ? "<h2>Related</h2><ul class=\"related\">" + related + "</ul>" : "") +
        "</aside>" +
        '<div class="detail-body">' +
          '<div class="prose">' + (item.body || []).map(function (para) { return "<p>" + esc(para) + "</p>"; }).join("") + "</div>" +
          (signals ? '<h2 class="subhead">Signals</h2><dl class="signals">' + signals + "</dl>" : "") +
          '<h2 class="subhead">Activity</h2><ol class="activity">' + userNotes + activity + "</ol>" +
        "</div></div></div>";
  }

  function searchResultsHtml(query) {
    const q = String(query || "");
    if (!q.trim()) {
      const buttons = Data.suggestions.map(function (term) {
        return '<button type="button" class="btn" data-action="search-term" data-q="' + esc(term) + '">' + esc(term) + "</button>";
      }).join("");
      return '<div class="suggestions"><span>Try</span>' + buttons + "</div>";
    }
    const hits = Engine.searchItems(currentItems(), q);
    if (!hits.length) {
      return '<div class="empty" data-empty="search">' + emptyArt() +
        "<h2>No matches for “" + esc(q.trim()) + "”.</h2>" +
        "<p>Search checks titles, ids, people, merchants, and the write-ups.</p>" +
        '<p><button type="button" class="btn" data-action="clear-search">Clear search</button></p></div>';
    }
    const noun = hits.length === 1 ? " match" : " matches";
    return '<p class="result-count">' + hits.length + noun + " for “" + esc(q.trim()) + "”.</p>" +
      '<div class="panel">' + hits.map(function (item) { return feedRow(item, q.trim()); }).join("") + "</div>";
  }

  function searchHtml(query) {
    return '<div class="view-inner search-page">' +
      '<p class="kicker">Search</p>' +
      '<h1 class="page-title">Find a ticket, a person, or a merchant</h1>' +
      '<form class="search search-hero" data-action="search-form" role="search">' +
        '<label class="sr-only" for="page-search">Search work</label>' +
        '<span class="search-icon">' + icon("search") + "</span>" +
        '<input id="page-search" name="q" type="search" placeholder="Refunds, Kavya, PAY-2148" autocomplete="off" data-search-input value="' + esc(query) + '">' +
      "</form>" +
      '<div id="search-results">' + searchResultsHtml(query) + "</div></div>";
  }

  function errorHtml() {
    return '<div class="view-inner"><div class="empty" data-state="error">' + errorArt() +
      "<h1>Couldn’t load today’s signals</h1>" +
      "<p>WorkRadar couldn’t refresh Jira, GitHub, Slack, and email. Nothing was changed in those tools.</p>" +
      '<p class="note">Simulated failure. No network call was made. Saved changes on this device are still here.</p>' +
      '<div class="empty-actions"><button type="button" class="btn btn-primary" data-action="retry">Try again</button><a class="btn" href="#/">Back to today</a></div></div></div>';
  }

  function corruptHtml() {
    return '<div class="view-inner"><div class="empty" data-state="corrupt">' + errorArt() +
      "<h1>Saved changes couldn’t be read</h1>" +
      "<p>The copy of your assignments in this browser is damaged. Reset it to load the morning again.</p>" +
      '<div class="empty-actions"><button type="button" class="btn btn-primary" data-action="reset-confirm">Reset saved changes</button></div></div></div>';
  }

  function shellHtml() {
    const you = Data.people.find(function (person) { return person.you; }) || Data.people[0];
    return '<div class="app"><aside class="sidebar">' +
      '<a class="brand" href="#/">' + icon("radar") + "<span><strong>WorkRadar</strong><em>" + esc(Data.squad.product) + "</em></span></a>" +
      '<nav class="nav" aria-label="Primary">' +
        '<a href="#/" data-nav="dashboard">' + icon("radar") + "Today</a>" +
        '<a href="#/feed" data-nav="feed">' + icon("list") + "Priority feed</a>" +
        '<a href="#/search" data-nav="search">' + icon("search") + "Search</a>" +
      "</nav>" +
      '<p class="side-stats" id="side-stats"></p>' +
      '<div class="spacer"></div>' +
      '<div class="identity">' + avatar(you.name) + "<div><strong>" + esc(you.name) + "</strong><span>" + esc(you.role) + "</span><span>" + esc(Data.squad.place) + "</span></div></div>" +
      '<p class="clock-note">Demo clock stopped at ' + esc(formatTime(Data.now)) + " IST, " + esc(longDate(NOW)) + ". Snoozes stay put because time does not advance.</p>" +
      "</aside><div class=\"main\">" +
      '<header class="topbar"><div class="topbar-date">' + esc(Data.squad.team) + " · " + esc(formatTime(Data.now)) + " IST</div>" +
      '<form class="search" data-action="search-form" role="search"><label class="sr-only" for="top-q">Search work</label><span class="search-icon">' + icon("search") + '</span><input id="top-q" name="q" type="search" placeholder="Search work" autocomplete="off" data-search-input></form>' +
      '<button type="button" class="demo-btn" data-action="demo">Demo</button></header>' +
      '<div id="view" tabindex="-1"></div></div></div>' +
      '<nav class="tabbar" aria-label="Mobile">' +
        '<a href="#/" data-nav="dashboard">Today</a>' +
        '<a href="#/feed" data-nav="feed">Feed</a>' +
        '<a href="#/search" data-nav="search">Search</a></nav>';
  }

  function syncChrome(route, summary) {
    document.body.dataset.route = route.name === "item" ? "item" : route.name;
    document.querySelectorAll("[data-nav]").forEach(function (link) {
      const on = link.dataset.nav === route.name || (route.name === "item" && link.dataset.nav === "feed");
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const stats = document.getElementById("side-stats");
    if (stats && summary) stats.textContent = summary.open + " open · " + summary.immediate + " immediate";
    let title = "Today";
    if (route.name === "feed") title = "Priority feed";
    if (route.name === "search") title = route.q ? "Search · " + route.q : "Search";
    if (route.name === "error") title = "Signals didn’t load";
    if (route.name === "item") {
      const item = rawItem(route.id);
      title = item ? item.displayId : "Missing item";
    }
    document.title = title + " · WorkRadar";
  }

  function render() {
    if (!document.body.dataset.ready) {
      document.body.dataset.ready = "1";
      document.getElementById("app").innerHTML = shellHtml();
    }
    const route = parseHash();
    const all = currentItems();
    const summary = Engine.summarize(all, Data.events, Data.people);
    syncChrome(route, summary);
    const view = document.getElementById("view");
    if (state.corrupt) {
      view.innerHTML = corruptHtml();
      return;
    }
    if (route.name === "feed") view.innerHTML = feedHtml(all, route.filter);
    else if (route.name === "item") view.innerHTML = detailHtml(all, route.id);
    else if (route.name === "search") view.innerHTML = searchHtml(route.q);
    else if (route.name === "error") view.innerHTML = errorHtml();
    else view.innerHTML = dashboardHtml(all);
    if (route.name === "search") {
      const input = document.getElementById("page-search");
      if (input && document.activeElement !== input) {
        input.focus();
        const end = input.value.length;
        if (input.setSelectionRange) input.setSelectionRange(end, end);
      }
    }
  }

  function toast(message, undo) {
    const el = document.getElementById("toast");
    el.innerHTML = "<span>" + esc(message) + "</span>" + (undo ? '<button type="button" data-action="undo">Undo</button>' : "");
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 6500);
  }

  function closeDialog() {
    const dialog = document.getElementById("dialog");
    if (dialog.open) dialog.close();
  }

  function openDialog(html, labelledBy) {
    const dialog = document.getElementById("dialog");
    dialog.innerHTML = html;
    if (labelledBy) dialog.setAttribute("aria-labelledby", labelledBy);
    if (!dialog.open) dialog.showModal();
    const focusable = dialog.querySelector("input, button, a");
    if (focusable) focusable.focus();
  }

  function dialogHead(title, id) {
    return '<div class="dialog-head"><h2 id="' + id + '">' + esc(title) + '</h2><button type="button" class="icon-btn" data-action="close" aria-label="Close">' + icon("close") + "</button></div>";
  }

  function openAssign(id) {
    const item = findItem(id);
    if (!item || item.status === "done") return;
    const current = item.assignee || "";
    const choices = Data.people.map(function (person) {
      const checked = person.name === current ? " checked" : "";
      return '<label class="choice"><input type="radio" name="assignee" value="' + esc(person.name) + '"' + checked + "><span>" +
        esc(person.name) + (person.you ? " (you)" : "") + "</span><small>" + esc(person.role) + "</small></label>";
    }).join("");
    const unassigned = current === "" ? " checked" : "";
    openDialog(
      '<form class="dialog-card" data-action="assign-submit" data-id="' + esc(id) + '">' +
        dialogHead("Assign " + item.displayId, "dialog-title") +
        '<fieldset class="choices"><legend class="sr-only">Choose an owner</legend>' + choices +
        '<label class="choice"><input type="radio" name="assignee" value=""' + unassigned + "><span>Unassigned</span><small>No owner</small></label></fieldset>" +
        '<div class="dialog-actions"><button type="button" class="btn" data-action="close">Cancel</button><button type="submit" class="btn btn-primary" id="dialog-submit">Assign</button></div></form>',
      "dialog-title"
    );
  }

  function openSnooze(id) {
    const item = findItem(id);
    if (!item || item.done || item.status === "done") return;
    const choices = Data.snoozeChoices.map(function (choice, index) {
      return '<label class="choice"><input type="radio" name="until" value="' + esc(choice.id) + '"' + (index === 0 ? " checked" : "") + "><span>" + esc(choice.label) + "</span></label>";
    }).join("");
    openDialog(
      '<form class="dialog-card" data-action="snooze-submit" data-id="' + esc(id) + '">' +
        dialogHead("Snooze " + item.displayId, "dialog-title") +
        '<p class="note">The demo clock is stopped at ' + esc(formatTime(Data.now)) + ". A snooze stays until you clear it or reset the demo.</p>" +
        '<fieldset class="choices"><legend class="sr-only">How long to snooze</legend>' + choices + "</fieldset>" +
        '<div class="dialog-actions"><button type="button" class="btn" data-action="close">Cancel</button><button type="submit" class="btn btn-primary" id="dialog-submit">Snooze</button></div></form>',
      "dialog-title"
    );
  }

  function openDemo() {
    openDialog(
      '<div class="dialog-card">' + dialogHead("Demo", "dialog-title") +
        '<p class="note">The morning is frozen at ' + esc(formatTime(Data.now)) + " IST so the ranking stays still while you try it. Assign, done, and snooze are saved in this browser.</p>" +
        '<div class="demo-links"><button type="button" class="btn" data-action="goto-error">Preview the error state</button>' +
        '<button type="button" class="btn" data-action="reset">Reset saved changes</button></div></div>',
      "dialog-title"
    );
  }

  function openReset() {
    openDialog(
      '<div class="dialog-card">' + dialogHead("Reset the demo?", "dialog-title") +
        "<p>This clears assignments, done items, and snoozes stored in this browser. The sample feed comes back as it was at " + esc(formatTime(Data.now)) + ".</p>" +
        '<div class="dialog-actions"><button type="button" class="btn" data-action="close">Cancel</button><button type="button" class="btn btn-primary" data-action="reset-confirm" id="dialog-submit">Reset</button></div></div>',
      "dialog-title"
    );
  }

  function ownerNote(before, after) {
    if (!before || !after) return "";
    if (before.score === after.score) return "Score stays " + after.score + ".";
    const had = before.factors.some(function (factor) { return factor.key === "owner"; });
    const has = after.factors.some(function (factor) { return factor.key === "owner"; });
    let why = "The signals changed.";
    if (had && !has) why = "The no-owner signal cleared.";
    else if (!had && has) why = "The no-owner signal came back.";
    let note = "Score " + before.score + " → " + after.score + ". " + why;
    if (before.band !== after.band) note += " Band is now " + after.bandLabel + ".";
    return note;
  }

  function persist(entry) {
    if (entry) Store.save(state);
    else Store.save(state);
  }

  function doAssign(id, name) {
    const before = findItem(id);
    if (!before) return;
    const next = name || "";
    if ((before.assignee || "") === next) {
      closeDialog();
      toast(before.displayId + " is already " + (next ? "assigned to " + next : "unassigned") + ".");
      return;
    }
    const entry = Store.assign(state, id, next);
    const after = findItem(id);
    entry.scoreNote = ownerNote(before, after);
    Store.save(state);
    closeDialog();
    render();
    toast("Assigned " + before.displayId + " to " + (next || "Unassigned") + ".", true);
  }

  function toggleDone(id) {
    const raw = rawItem(id);
    const before = findItem(id);
    if (!raw || !before) return;
    if (raw.status === "done") {
      toast(raw.displayId + " is already merged.");
      return;
    }
    if (before.done) {
      const entry = Store.reopen(state, id);
      const after = findItem(id);
      entry.scoreNote = "Back on the open feed at " + after.score + ".";
      Store.save(state);
      render();
      toast("Reopened " + raw.displayId + ".", true);
      return;
    }
    const entry = Store.markDone(state, id);
    entry.scoreNote = "Hidden from the open feed. Score was " + before.score + ".";
    Store.save(state);
    closeDialog();
    render();
    toast("Marked " + raw.displayId + " done.", true);
  }

  function doSnooze(id, key) {
    const choice = Data.snoozeChoices.find(function (row) { return row.id === key; });
    const before = findItem(id);
    if (!choice || !before) return;
    const label = formatUntil(choice.until);
    const entry = Store.snooze(state, id, choice.until, label);
    entry.scoreNote = "Hidden until " + label + ". Score stays " + before.score + ".";
    Store.save(state);
    closeDialog();
    render();
    toast("Snoozed " + before.displayId + " until " + label + ".", true);
  }

  function clearSnooze(id) {
    const before = findItem(id);
    if (!before) return;
    const entry = Store.unsnooze(state, id);
    const after = findItem(id);
    entry.scoreNote = "Back on the open feed at " + after.score + ".";
    Store.save(state);
    render();
    toast(before.displayId + " is back on the open feed.", true);
  }

  function doUndo() {
    const entry = Store.undo(state);
    if (!entry) {
      toast("Nothing to undo.");
      return;
    }
    Store.save(state);
    render();
    toast("Undid the last change.");
  }

  function doReset() {
    state = Store.reset();
    closeDialog();
    render();
    toast("Demo changes cleared.");
  }

  function onClick(event) {
    const el = event.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;
    const id = el.dataset.id;
    if (action === "assign") { event.preventDefault(); openAssign(id); }
    else if (action === "snooze") { event.preventDefault(); openSnooze(id); }
    else if (action === "done" || action === "reopen") { event.preventDefault(); toggleDone(id); }
    else if (action === "unsnooze") { event.preventDefault(); clearSnooze(id); }
    else if (action === "undo") { event.preventDefault(); doUndo(); }
    else if (action === "demo") { event.preventDefault(); openDemo(); }
    else if (action === "close") { event.preventDefault(); closeDialog(); }
    else if (action === "retry") { event.preventDefault(); location.hash = "#/"; }
    else if (action === "clear-search") { event.preventDefault(); location.hash = "#/search"; }
    else if (action === "search-term") { event.preventDefault(); location.hash = "#/search?q=" + encodeURIComponent(el.dataset.q || ""); }
    else if (action === "reset") { event.preventDefault(); openReset(); }
    else if (action === "reset-confirm") { event.preventDefault(); doReset(); }
    else if (action === "goto-error") { event.preventDefault(); closeDialog(); location.hash = "#/error"; }
  }

  function onSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.dataset.action === "search-form") {
      event.preventDefault();
      const q = String(new FormData(form).get("q") || "").trim();
      location.hash = q ? "#/search?q=" + encodeURIComponent(q) : "#/search";
    } else if (form.dataset.action === "assign-submit") {
      event.preventDefault();
      doAssign(form.dataset.id, String(new FormData(form).get("assignee") || ""));
    } else if (form.dataset.action === "snooze-submit") {
      event.preventDefault();
      doSnooze(form.dataset.id, String(new FormData(form).get("until") || ""));
    }
  }

  function onInput(event) {
    if (event.target.id !== "page-search") return;
    const q = event.target.value;
    const box = document.getElementById("search-results");
    if (box) box.innerHTML = searchResultsHtml(q);
    const next = q.trim() ? "#/search?q=" + encodeURIComponent(q.trim()) : "#/search";
    if (location.hash !== next) history.replaceState(null, "", next);
    document.title = (q.trim() ? "Search · " + q.trim() : "Search") + " · WorkRadar";
  }

  function onKey(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const dialog = document.getElementById("dialog");
    if (dialog && dialog.open) return;
    const tag = document.activeElement && document.activeElement.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || (document.activeElement && document.activeElement.isContentEditable);
    if (event.key === "/" && !typing) {
      event.preventDefault();
      const inputs = Array.prototype.filter.call(document.querySelectorAll("[data-search-input]"), function (el) {
        return el.offsetParent !== null;
      });
      if (inputs[0]) inputs[0].focus();
      else location.hash = "#/search";
      return;
    }
    if (typing) return;
    const route = parseHash();
    if (route.name !== "item") return;
    if (event.key === "a" || event.key === "A") openAssign(route.id);
    else if (event.key === "s" || event.key === "S") {
      const item = findItem(route.id);
      if (item && item.snoozed) clearSnooze(route.id);
      else openSnooze(route.id);
    } else if (event.key === "e" || event.key === "E") toggleDone(route.id);
  }

  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  document.addEventListener("input", onInput);
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", function () {
    closeDialog();
    render();
  });
  const dialog = document.getElementById("dialog");
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close();
  });
  render();
})();
