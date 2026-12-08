/**
 * Data access: indexes and queries over the bundled database.
 * Every view reads through here and nowhere else – a single source of truth.
 */
(function (G6C) {
  "use strict";

  var raw = window.G6C_DATA;
  var data = {
    ready: false,
    raw: raw,
    hash: window.G6C_DATA_HASH || "–",
    missionById: {},
    missableById: {},
    decisionById: {},
    decisionsByMission: {},
    decisionsByChapter: {},
    sourceById: {},
    chapterByNo: {},
    missionsByChapter: {},
    missablesByChapter: {},
    missablesByMission: {},
    deadlinesByMission: {},
    relatedByMission: {},
    mainNumber: {},          // main mission -> running number 1–92
    roleById: {},
    trophyById: {},
    requirementById: {},
    strandById: {},
    sideMissionById: {},
    findById: {},
    findsByKind: Object.create(null), // no prototype: "#/finds/constructor" must not count as a find type
    findsByMissable: {},
    codesByMission: {},
    codesByFind: {},
    phoneByMission: {}
  };

  /** Basic check at startup – guards against broken or missing data. */
  data.check = function () {
    var problems = [];
    if (!raw) { problems.push(G6C.t("fatal.noBundle")); return problems; }
    ["meta", "chapters", "missions", "missables", "decisions", "savePlan", "facts", "sources", "trophies", "completion", "sideContent", "finds"].forEach(function (k) {
      if (!raw[k]) problems.push(G6C.t("fatal.missingArea", { area: k }));
    });
    if (raw.meta && raw.meta.schemaVersion !== 1) problems.push(G6C.t("fatal.schema", { version: raw.meta.schemaVersion }));
    if (raw.savePlan && !Array.isArray(raw.savePlan.roles)) problems.push(G6C.t("fatal.savePlan"));
    return problems;
  };

  data.init = function () {
    raw.chapters.forEach(function (c) {
      data.chapterByNo[c.number] = c;
      data.missionsByChapter[c.number] = [];
      data.missablesByChapter[c.number] = [];
      data.decisionsByChapter[c.number] = [];
    });
    raw.missions.forEach(function (m) {
      data.missionById[m.id] = m;
      data.missionsByChapter[m.chapter].push(m);
    });
    var n = 0;
    raw.chapters.forEach(function (c) {
      data.missionsByChapter[c.number].sort(function (a, b) { return a.order - b.order; });
      data.missionsByChapter[c.number].forEach(function (m) { if (m.type === "main") data.mainNumber[m.id] = ++n; });
    });
    raw.missables.forEach(function (x) {
      data.missableById[x.id] = x;
      data.missablesByChapter[x.chapter].push(x);
      if (x.missionId) (data.missablesByMission[x.missionId] = data.missablesByMission[x.missionId] || []).push(x);
      if (x.deadlineMissionId) (data.deadlinesByMission[x.deadlineMissionId] = data.deadlinesByMission[x.deadlineMissionId] || []).push(x);
    });
    // Every missable tied to a mission: found in it, deadline before it, or linked in missions.json
    raw.missions.forEach(function (m) {
      var seen = {}, list = [];
      function add(x) { if (x && !seen[x.id]) { seen[x.id] = true; list.push(x); } }
      (data.missablesByMission[m.id] || []).forEach(add);
      (data.deadlinesByMission[m.id] || []).forEach(add);
      m.missables.forEach(function (id) { add(data.missableById[id]); });
      data.relatedByMission[m.id] = list;
    });
    raw.decisions.forEach(function (d) {
      data.decisionById[d.id] = d;
      data.decisionsByChapter[d.chapter].push(d);
      (data.decisionsByMission[d.missionId] = data.decisionsByMission[d.missionId] || []).push(d);
    });
    raw.sources.forEach(function (s) { data.sourceById[s.id] = s; });
    raw.savePlan.roles.forEach(function (r) { data.roleById[r.id] = r; });
    raw.trophies.trophies.forEach(function (t) { data.trophyById[t.id] = t; });
    raw.completion.requirements.forEach(function (r) { data.requirementById[r.id] = r; });
    raw.sideContent.strands.forEach(function (s) {
      data.strandById[s.id] = s;
      s.missions.forEach(function (m) { data.sideMissionById[m.id] = { strand: s, mission: m }; });
    });
    raw.finds.items.forEach(function (f) {
      data.findById[f.id] = f;
      (data.findsByKind[f.kind] = data.findsByKind[f.kind] || []).push(f);
      if (f.missableId) data.findsByMissable[f.missableId] = f;
    });
    (raw.finds.codes || []).forEach(function (c) {
      if (c.missionId) (data.codesByMission[c.missionId] = data.codesByMission[c.missionId] || []).push(c);
      if (c.findId) (data.codesByFind[c.findId] = data.codesByFind[c.findId] || []).push(c);
    });
    (raw.finds.phone || []).forEach(function (p) {
      if (p.afterMissionId) (data.phoneByMission[p.afterMissionId] = data.phoneByMission[p.afterMissionId] || []).push(p);
    });
    data.ready = true;
  };

  /* ---------- Labels ---------- */

  /** Label map whose values follow the current language (keys stay the same at every call site). */
  function labels(prefix, keys) {
    var o = {};
    keys.forEach(function (k) { Object.defineProperty(o, k, { enumerable: true, get: function () { return G6C.t(prefix + k); } }); });
    return o;
  }

  data.TYPE_LABEL = labels("type.", ["main", "optional", "step"]);
  // "choice" is only a filter on the Missables page: choices live in decisions.json
  data.KIND_LABEL = labels("kind.", ["mission", "timed", "deadline", "chapter-end", "temporary", "choice"]);
  data.KIND_ORDER = ["mission", "timed", "deadline", "chapter-end", "temporary"];
  data.FILTER_KINDS = data.KIND_ORDER.concat(["choice"]);
  data.IMPACT_LABEL = labels("impact.", ["ending", "content", "boost", "story", "none"]);
  data.CONFIDENCE_LABEL = labels("confidence.", ["confirmed", "single", "disputed"]);
  data.PROTAGONIST_LABEL = labels("protagonist.", ["jason", "lucia", "both", "either"]);
  data.FIND_KIND_LABEL = labels("findKind.", ["boost", "watch", "weapon", "vehicle", "secret"]);
  /** Icon per find type (tabs, rows, search). */
  data.FIND_KIND_ICON = { boost: "boost", watch: "watch", weapon: "weapon", vehicle: "car", secret: "secret", codes: "key", markets: "store", phone: "smartphone" };
  data.CODE_TYPE_LABEL = labels("codeType.", ["safe", "door", "garage", "password"]);
  data.STAT_LABEL = labels("stat.", ["health", "stamina", "focus"]);
  data.PICK_LABEL = labels("pick.", ["jason", "lucia", "both", "either"]);
  // Reference lists in Finds without checkmarks
  data.FIND_REFS = Object.create(null); // no prototype: "#/finds/constructor" must not count as a list
  data.FIND_REFS.codes = data.FIND_REFS.markets = data.FIND_REFS.phone = true;
  data.PHONE_CHANNEL_LABEL = labels("phoneChannel.", ["text", "call", "email", "social", "app"]);
  data.PHONE_CHANNEL_ICON = { text: "message", call: "call", email: "mail", social: "camera", app: "smartphone" };

  /**
   * Localized content field: obj.titleEn / obj.titleDe … for the current language,
   * falling back to English (and to German as a last resort for old data).
   */
  data.tx = function (obj, name) {
    if (!obj) return "";
    var v = obj[name + G6C.i18n.suffix()];
    if (v == null || v === "" || (Array.isArray(v) && !v.length && obj[name + "En"] && obj[name + "En"].length)) v = obj[name + "En"];
    if (v == null || v === "") v = obj[name + "De"];
    return v == null ? (Array.isArray(obj[name + "En"]) ? [] : "") : v;
  };

  /**
   * Mission titles. In English the official English title only. In any other language
   * the official localized title (nameDe, nameFr …) if the data has one, with the English
   * one as a subtitle – or the other way around when titleLang is "en".
   * Missing localized titles fall back to English.
   */
  data.titles = function (m, lang) {
    var en = m.nameEn;
    if (G6C.i18n.locale() === G6C.i18n.BASE) return { primary: en, secondary: null };
    var local = m["name" + G6C.i18n.suffix()];
    var same = local && G6C.utils.normalize(local) === G6C.utils.normalize(en);
    if (lang === "en" || !local) return { primary: en, secondary: local && !same ? local : null };
    return { primary: local, secondary: same ? null : en };
  };

  /** Map objective: the in-game English label in English, the translation in other languages. */
  data.goal = function (m) {
    if (G6C.i18n.locale() === G6C.i18n.BASE) return m.mapLabelEn || m.goalEn || "";
    return m["goal" + G6C.i18n.suffix()] || m.mapLabelEn || m.goalEn || "";
  };
  data.missionTitle = function (id, lang) {
    var m = data.missionById[id];
    return m ? data.titles(m, lang || (G6C.store && G6C.store.get().settings.titleLang)).primary : "";
  };

  data.chapterRange = function (list) {
    var a = Math.min.apply(null, list), b = Math.max.apply(null, list);
    return a === b ? G6C.t("common.chapterN", { n: a }) : G6C.t("common.chapters", { from: a, to: b });
  };

  /* ---------- Choices ----------
   * state.decisions[id] = option id or "made" (made, but the pick wasn't recorded).
   * An option can settle missables ("settles": no longer needed) or make content
   * unavailable ("loses": missions, missables, finds).
   */

  data.decisionOption = function (d, value) {
    for (var i = 0; i < d.options.length; i++) if (d.options[i].id === value) return d.options[i];
    return null;
  };

  /** State of a choice: chosen (option recorded), made (made, option unknown) or pending. */
  data.decisionStatus = function (state, d) {
    var v = state.decisions[d.id];
    if (v && v !== "made") return "chosen";
    return v === "made" || state.missions[d.missionId] ? "made" : "pending";
  };

  /** Effects of all recorded choices: { settled: {id: reason}, lost: {id: reason} }, reason = { decision, option }. */
  var effectsCache = { key: null, value: null };
  data.effects = function (state) {
    var key = JSON.stringify(state.decisions); // small; state is mutated in place, so key by content
    if (effectsCache.key === key) return effectsCache.value;
    var out = { settled: {}, lost: {} };
    raw.decisions.forEach(function (d) {
      var o = data.decisionOption(d, state.decisions[d.id]);
      if (!o) return;
      o.settles.forEach(function (id) { out.settled[id] = { decision: d, option: o }; });
      o.loses.forEach(function (id) { out.lost[id] = { decision: d, option: o }; });
    });
    effectsCache = { key: key, value: out };
    return out;
  };
  data.settledBy = function (state, id) { return data.effects(state).settled[id] || null; };
  data.lostBy = function (state, id) { return data.effects(state).lost[id] || null; };

  /* ---------- Missions and missables ---------- */

  data.isCleared = function (x) { return !!x.clearedDe; };
  /**
   * Done: ticked itself, or – when the missable is the same activity as optional missions
   * (doneWithMission: one id, or several that all count) – those missions are done.
   * One activity, one checkmark.
   */
  data.isMissableDone = function (state, id) {
    if (state.missables[id]) return true;
    var x = data.missableById[id];
    if (!x || !x.doneWithMission) return false;
    var ids = [].concat(x.doneWithMission);
    return ids.every(function (m) { return !!state.missions[m]; });
  };
  /** Missables made of several missions have no checkbox of their own: they follow the Story list. */
  data.followsMissions = function (x) { return Array.isArray(x.doneWithMission); };
  data.isMissed = function (state, id) { return !!state.missed[id] && !data.isMissableDone(state, id); };
  /** No longer relevant because of a choice (settled or lost). */
  data.isMoot = function (state, id) { return !!(data.settledBy(state, id) || data.lostBy(state, id)); };
  /** Open = not done, not accepted as missed, not cleared and not made moot by a choice. */
  data.isMissableOpen = function (state, id) {
    var x = data.missableById[id];
    return !!x && !data.isCleared(x) && !data.isMissableDone(state, id) && !state.missed[id] && !data.isMoot(state, id);
  };

  /**
   * What hinges on exactly this mission? (for the deadline guard)
   * – missables you can only get IN this mission (mission, time limit)
   * – missables whose deadline is BEFORE this mission
   */
  data.dueAt = function (state, missionId) {
    return (data.relatedByMission[missionId] || []).filter(function (x) {
      if (!data.isMissableOpen(state, x.id) || x.kind === "temporary") return false;
      if (x.doneWithMission === missionId) return false; // completing the mission completes it
      if (x.deadlineMissionId === missionId) return true;
      return x.missionId === missionId && !x.deadlineMissionId;
    });
  };

  /** Choices in a mission that are still pending (only those with consequences). */
  data.pendingDecisions = function (state, missionId) {
    return (data.decisionsByMission[missionId] || []).filter(function (d) { return d.impact !== "none" && data.decisionStatus(state, d) === "pending"; });
  };

  /** Probably missed: the deadline mission (or the mission it's found in) is done, but the item is still open. */
  data.overdue = function (state) {
    return raw.missables.filter(function (x) {
      if (!data.isMissableOpen(state, x.id) || x.kind === "temporary") return false;
      if (x.deadlineMissionId) return !!state.missions[x.deadlineMissionId];
      return !!(x.missionId && state.missions[x.missionId]);
    });
  };

  data.chapterStats = function (state, no) {
    var list = data.missionsByChapter[no] || [];
    var main = list.filter(function (m) { return m.type === "main"; });
    var mainDone = main.filter(function (m) { return state.missions[m.id]; }).length;
    var opt = list.filter(function (m) { return m.type === "optional" && (state.missions[m.id] || !data.lostBy(state, m.id)); });
    var optDone = opt.filter(function (m) { return state.missions[m.id]; }).length;
    var miss = (data.missablesByChapter[no] || []).filter(function (x) { return !data.isCleared(x) && (data.isMissableDone(state, x.id) || !data.isMoot(state, x.id)); });
    var missDone = miss.filter(function (x) { return data.isMissableDone(state, x.id); }).length;
    var missMissed = miss.filter(function (x) { return data.isMissed(state, x.id); }).length;
    var end = miss.filter(function (x) { return x.kind === "chapter-end"; });
    var endDone = end.filter(function (x) { return data.isMissableDone(state, x.id); }).length;
    return {
      main: main.length, mainDone: mainDone,
      optional: opt.length, optionalDone: optDone,
      missables: miss.length, missablesDone: missDone, missablesMissed: missMissed,
      missablesOpen: miss.length - missDone - missMissed,
      chapterEnd: end.length, chapterEndDone: endDone,
      complete: main.length > 0 && mainDone === main.length
    };
  };

  data.totals = function (state) {
    var t = { main: 0, mainDone: 0, optional: 0, optionalDone: 0, missables: 0, missablesDone: 0, missablesMissed: 0 };
    raw.chapters.forEach(function (c) {
      var s = data.chapterStats(state, c.number);
      t.main += s.main; t.mainDone += s.mainDone;
      t.optional += s.optional; t.optionalDone += s.optionalDone;
      t.missables += s.missables; t.missablesDone += s.missablesDone; t.missablesMissed += s.missablesMissed;
    });
    return t;
  };

  /** Current chapter = first chapter with open main missions. */
  data.currentChapter = function (state) {
    for (var i = 0; i < raw.chapters.length; i++) {
      if (!data.chapterStats(state, raw.chapters[i].number).complete) return raw.chapters[i];
    }
    return raw.chapters[raw.chapters.length - 1];
  };

  /** Next open main mission in story order. */
  data.nextMission = function (state) {
    for (var i = 0; i < raw.chapters.length; i++) {
      var list = data.missionsByChapter[raw.chapters[i].number];
      for (var j = 0; j < list.length; j++) {
        if (list[j].type === "main" && !state.missions[list[j].id]) return list[j];
      }
    }
    return null;
  };

  /** Last completed main mission in story order – that's how the game labels a save. */
  data.lastDoneMission = function (state) {
    var last = null;
    raw.chapters.forEach(function (c) {
      data.missionsByChapter[c.number].forEach(function (m) { if (m.type === "main" && state.missions[m.id]) last = m; });
    });
    return last;
  };

  /** Chapter hidden? Only in strict spoiler mode, for later chapters. */
  data.isChapterLocked = function (state, no) {
    if (!no || state.settings.spoiler !== "strict") return false;
    if (G6C.session.revealedChapters[no]) return false;
    return no > data.currentChapter(state).number;
  };

  /* ---------- Saves ----------
   * The in-game list is always sorted by save time (newest on top).
   * So we plan with roles and work out each save's position in the list.
   */

  function savedTime(rec) {
    var t = rec && rec.savedAt ? Date.parse(rec.savedAt) : NaN;
    return isNaN(t) ? null : t;
  }

  /** Saves in use, in the order the game shows them (newest first). */
  data.saveList = function (state) {
    var list = raw.savePlan.roles.filter(function (r) { return state.saves[r.id]; }).map(function (r, i) {
      return { role: r, rec: state.saves[r.id], t: savedTime(state.saves[r.id]), idx: i };
    });
    list.sort(function (a, b) {
      if (a.t === b.t) return a.idx - b.idx;
      if (a.t == null) return 1;
      if (b.t == null) return -1;
      return b.t - a.t;
    });
    list.forEach(function (e, i) { e.position = i + 1; });
    return list;
  };

  data.savePosition = function (state, roleId) {
    var list = data.saveList(state);
    for (var i = 0; i < list.length; i++) if (list[i].role.id === roleId) return list[i].position;
    return null;
  };

  data.isArchiveRole = function (r) { return r.group === "start" || r.group === "pre" || r.id === "post"; };

  /** Which working save is next? Empty ones first, then the oldest. */
  data.workTarget = function (state) {
    var work = raw.savePlan.roles.filter(function (r) { return r.group === "work"; });
    var empty = work.filter(function (r) { return !state.saves[r.id]; })[0];
    if (empty) return { role: empty, mode: "new" };
    var oldest = work.slice().sort(function (a, b) {
      var ta = savedTime(state.saves[a.id]), tb = savedTime(state.saves[b.id]);
      if (ta === tb) return 0;
      if (ta == null) return -1;
      if (tb == null) return 1;
      return ta - tb;
    })[0];
    return { role: oldest, mode: "overwrite", position: data.savePosition(state, oldest.id), rec: state.saves[oldest.id] };
  };

  /** Newest working save (the one to load). */
  data.latestWork = function (state) {
    var list = data.saveList(state).filter(function (e) { return e.role.group === "work"; });
    return list[0] || null;
  };

  /** Role with target for display: "create new" or "overwrite position N". */
  function target(state, role) {
    if (role.group === "work") return data.workTarget(state);
    var rec = state.saves[role.id];
    return rec ? { role: role, mode: "overwrite", position: data.savePosition(state, role.id), rec: rec } : { role: role, mode: "new" };
  }

  /**
   * Save advice before a mission.
   * kind: pre (before the point of no return), flex (choice), work (everyday), chained (no saving possible)
   */
  /** Is m after its chapter's point of no return? Then the missions run back to back without free roam. */
  data.isChained = function (m) {
    var ch = data.chapterByNo[m.chapter], ponr = ch && data.missionById[ch.pointOfNoReturn];
    return !!ponr && m.type === "main" && m.order > ponr.order;
  };

  data.saveAdviceFor = function (state, m) {
    var ch = data.chapterByNo[m.chapter];
    if (data.isChained(m)) {
      return { kind: "chained", ponr: data.missionById[ch.pointOfNoReturn], target: target(state, data.roleById["pre-" + ch.number]) };
    }
    if (m.id === ch.pointOfNoReturn && !state.saves["pre-" + ch.number]) {
      return { kind: "pre", target: target(state, data.roleById["pre-" + ch.number]) };
    }
    if (m.flags.indexOf("choice") >= 0) {
      return { kind: "flex", target: target(state, data.roleById.flex) };
    }
    return { kind: "work", target: data.workTarget(state) };
  };

  /** Archive saves that are due: chapter start, "Before the finale", "After the credits". */
  data.archiveDue = function (state) {
    var due = [];
    raw.chapters.forEach(function (c) {
      var startId = "start-" + c.number;
      var unlocked = c.number === 1 ? !!state.missions["c1-prologue"] : !!state.missions[data.chapterByNo[c.number - 1].finale];
      if (unlocked && !state.saves[startId] && !data.chapterStats(state, c.number).complete) due.push({ role: data.roleById[startId], reason: "start" });
    });
    var next = data.nextMission(state);
    if (next) {
      var ch = data.chapterByNo[next.chapter];
      if (next.id === ch.pointOfNoReturn && !state.saves["pre-" + ch.number]) due.push({ role: data.roleById["pre-" + ch.number], reason: "pre" });
    } else if (state.missions["c5-the-end-of-the-road"] && !state.saves.post) {
      due.push({ role: data.roleById.post, reason: "post" });
    }
    return due;
  };

  /** Label that lets you recognize the save in the game. */
  data.saveLabel = function (rec) {
    if (!rec) return "";
    var parts = [];
    if (rec.missionId && data.missionById[rec.missionId]) parts.push(data.missionTitle(rec.missionId));
    if (rec.percent != null) parts.push(G6C.t("common.percent", { n: G6C.utils.formatNumber(rec.percent) }));
    return parts.join(", ") || (rec.note || "");
  };

  /* ---------- Finds ---------- */

  data.isFindDone = function (state, f) {
    if (state.finds[f.id]) return true;
    return !!(f.missableId && data.isMissableDone(state, f.missableId));
  };
  data.findStats = function (state, kind) {
    var list = (kind ? (data.findsByKind[kind] || []) : raw.finds.items).filter(function (f) { return state.finds[f.id] || !data.lostBy(state, f.id); });
    return { done: list.filter(function (f) { return data.isFindDone(state, f); }).length, total: list.length };
  };

  /* ---------- Trophies, 100%, Strangers & Freaks ---------- */

  data.isTrophyDone = function (state, t) {
    if (state.trophies[t.id]) return true;
    if (t.missionId && state.missions[t.missionId]) return true;
    if (t.findId && data.isFindDone(state, data.findById[t.findId])) return true;
    if (t.strandId) {
      var s = data.strandById[t.strandId];
      var last = s.missions[s.missions.length - 1];
      return !!(last && data.isSideDone(state, last.id));
    }
    return false;
  };

  data.isTrophyAuto = function (t) { return !!(t.missionId || t.strandId || t.findId); };

  data.isSideDone = function (state, id) {
    var e = data.sideMissionById[id];
    if (e && e.mission.missionId) return !!state.missions[e.mission.missionId];
    return !!state.side[id];
  };

  data.strandStats = function (state, s) {
    var done = s.missions.filter(function (m) { return data.isSideDone(state, m.id); }).length;
    return { done: done, total: s.missions.length, complete: done === s.missions.length };
  };

  data.requirementValue = function (state, r) {
    if (r.auto === "story") {
      var t = data.totals(state);
      return t.main > 0 && t.mainDone === t.main ? 1 : 0;
    }
    var v = Number(state.completion[r.id]);
    return isFinite(v) && v > 0 ? v : 0;
  };

  data.completionStats = function (state) {
    var reqs = raw.completion.requirements;
    var done = reqs.filter(function (r) { return data.requirementValue(state, r) >= r.target; }).length;
    return { done: done, total: reqs.length };
  };

  data.trophyStats = function (state) {
    var list = raw.trophies.trophies;
    return { done: list.filter(function (t) { return data.isTrophyDone(state, t); }).length, total: list.length };
  };

  /* ---------- Search ---------- */
  // Both languages are indexed, so a search finds an entry by its English or German name.

  data.searchIndex = function () {
    var n = G6C.utils.normalize;
    var items = [];
    raw.missions.forEach(function (m) {
      items.push({ kind: "mission", id: m.id, chapter: m.chapter, text: n([m.nameDe, m.nameDeAlt, m.nameEn, m.mapLabelEn, m.goalEn, m.goalDe, m.questline].join(" ")) });
    });
    raw.missables.forEach(function (x) {
      items.push({ kind: "missable", id: x.id, chapter: x.chapter, text: n([x.titleEn, x.titleDe, x.howEn, x.howDe].join(" ")) });
    });
    raw.decisions.forEach(function (d) {
      items.push({ kind: "decision", id: d.id, chapter: d.chapter, text: n(["choice decision entscheidung", d.titleEn, d.titleDe, data.missionById[d.missionId].nameEn, data.missionById[d.missionId].nameDe].join(" ")) });
    });
    raw.finds.items.forEach(function (f) {
      items.push({ kind: "find", id: f.id, chapter: f.fromChapter, text: n([f.titleEn, f.titleDe, f.whereEn, f.whereDe, f.areaEn, f.areaDe, data.FIND_KIND_LABEL[f.kind]].join(" ")) });
    });
    raw.trophies.trophies.forEach(function (t) {
      items.push({ kind: "trophy", id: t.id, chapter: 0, text: n([t.name, t.descEn, t.descDe].join(" ")) });
    });
    raw.sideContent.strands.forEach(function (s) {
      items.push({ kind: "strand", id: s.id, chapter: 0, text: n([s.giver, "strangers freaks"].concat(s.missions.map(function (m) { return m.nameEn + " " + (m.nameDe || ""); })).join(" ")) });
    });
    return items;
  };

  G6C.data = data;
})(window.G6C);
