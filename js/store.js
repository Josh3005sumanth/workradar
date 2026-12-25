/* Overrides for assign, done, and snooze. The mock feed stays untouched. */
(function (root) {
  const KEY = "workradar-aaroh-v1";

  function empty() {
    return { version: 1, byId: {}, log: [] };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function bagOf(storage) {
    return storage || root.localStorage;
  }

  function load(storage) {
    try {
      const raw = bagOf(storage).getItem(KEY);
      if (!raw) return empty();
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object" || !data.byId || !Array.isArray(data.log)) {
        return { version: 1, byId: {}, log: [], corrupt: true };
      }
      return { version: 1, byId: data.byId, log: data.log };
    } catch (err) {
      return { version: 1, byId: {}, log: [], corrupt: true };
    }
  }

  function save(state, storage) {
    bagOf(storage).setItem(KEY, JSON.stringify({ version: 1, byId: state.byId, log: state.log }));
  }

  function reset(storage) {
    bagOf(storage).removeItem(KEY);
    return empty();
  }

  function slot(state, id) {
    if (!state.byId[id]) state.byId[id] = {};
    return state.byId[id];
  }

  function snapshot(state, id) {
    return state.byId[id] ? clone(state.byId[id]) : null;
  }

  function stamp(state) {
    const base = new Date(root.WorkRadarData.now).getTime();
    return new Date(base + (state.log.length + 1) * 60000).toISOString();
  }

  function push(state, entry) {
    state.log.push(entry);
    if (state.log.length > 30) state.log.splice(0, state.log.length - 30);
    return entry;
  }

  function assign(state, id, name) {
    const before = snapshot(state, id);
    const row = slot(state, id);
    row.assignee = name || "";
    return push(state, {
      id: id,
      action: "assign",
      detail: name || "Unassigned",
      at: stamp(state),
      before: before,
      scoreNote: "",
    });
  }

  function markDone(state, id) {
    const before = snapshot(state, id);
    const row = slot(state, id);
    row.done = true;
    row.snoozedUntil = null;
    row.snoozeLabel = "";
    return push(state, {
      id: id,
      action: "done",
      detail: "Marked done",
      at: stamp(state),
      before: before,
      scoreNote: "",
    });
  }

  function reopen(state, id) {
    const before = snapshot(state, id);
    const row = slot(state, id);
    row.done = false;
    return push(state, {
      id: id,
      action: "reopen",
      detail: "Reopened",
      at: stamp(state),
      before: before,
      scoreNote: "",
    });
  }

  function snooze(state, id, until, label) {
    const before = snapshot(state, id);
    const row = slot(state, id);
    row.snoozedUntil = until;
    row.snoozeLabel = label;
    return push(state, {
      id: id,
      action: "snooze",
      detail: label,
      at: stamp(state),
      before: before,
      scoreNote: "",
    });
  }

  function unsnooze(state, id) {
    const before = snapshot(state, id);
    const row = slot(state, id);
    row.snoozedUntil = null;
    row.snoozeLabel = "";
    return push(state, {
      id: id,
      action: "unsnooze",
      detail: "Snooze cleared",
      at: stamp(state),
      before: before,
      scoreNote: "",
    });
  }

  function undo(state) {
    const entry = state.log.pop();
    if (!entry) return null;
    if (entry.before) state.byId[entry.id] = entry.before;
    else delete state.byId[entry.id];
    return entry;
  }

  root.WorkRadarStore = {
    KEY: KEY,
    empty: empty,
    load: load,
    save: save,
    reset: reset,
    assign: assign,
    markDone: markDone,
    reopen: reopen,
    snooze: snooze,
    unsnooze: unsnooze,
    undo: undo,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
