/**
 * State management: progress, saves, finds, settings.
 *
 * Data safety
 * - Schema 2 lives under "g6c.state". State from version 1.x ("g6c.state.v1")
 *   is only READ and copied on first launch, never changed or deleted.
 *   It stays around as a backup and can be restored from Settings.
 * - Before an import, reset or restore, the current state is automatically
 *   stored under "g6c.state.backup".
 * - Writes are slightly debounced (typing stays smooth) but flushed right away
 *   when the page is left or hidden.
 * - Several open windows stay in sync through the storage event.
 */
(function (G6C) {
  "use strict";

  var KEY = "g6c.state";
  var V1_KEY = "g6c.state.v1";            // app version 1.0–1.1 (left untouched)
  var LEGACY_KEY = "gta6-save-archive-v2"; // HTML save planner v2–v4
  var BACKUP_KEY = "g6c.state.backup";
  var OLD_BACKUP_KEY = "g6c.state.sicherung"; // backups written by 0.9.0 and earlier
  var SCHEMA = 2;

  // Fixed slots from version 1.x -> roles
  var V1_SLOT_ROLE = { 1: "work-1", 2: "work-2", 3: "work-3", 4: "start-1", 5: "start-2", 6: "start-3", 7: "start-4", 8: "start-5",
    9: "pre-1", 10: "pre-2", 11: "pre-3", 12: "pre-4", 13: "pre-5", 14: "post", 15: "flex" };

  var OLD_CHOICES = { "m1-arnold": "d1-arnold", "m1-brian": "d1-brian", "m3-statue": "d3-statue", "m4-zero": "d4-zero", "m5-custody": "d5-custody", "m5-road": "d5-road" };

  var listeners = [];
  var state = null;
  var lastSavedAt = null;
  var dirty = false;
  var bootInfo = { source: "new" };

  function defaults() {
    return {
      schemaVersion: SCHEMA,
      missions: {},
      missables: {},
      missed: {},            // missables knowingly accepted as missed
      decisions: {},         // choice -> picked option, or "made" (made, but the pick wasn't recorded)
      trophies: {},          // trophies ticked by hand
      side: {},              // Strangers & Freaks missions outside the story list
      completion: {},        // 100% items: current count
      finds: {},             // found weapons, vehicles, secrets
      saves: {},             // role -> { savedAt, missionId, percent, note }
      settings: { locale: "en", spoiler: "off", titleLang: "local", showSteps: false, artwork: true, artworkMode: "chapter", gamertag: "" },
      ui: {
        view: "today", chapter: 1, missionFilter: "all", onlyOpen: false,
        missableKinds: [], missableChapter: 0, missablesOnlyOpen: true, ultimateOnly: false,
        completionTab: "checklist", trophyFilter: "all", findsKind: "weapon", findsOnlyOpen: false
      },
      createdAt: new Date().toISOString(),
      updatedAt: null
    };
  }

  var U = function () { return G6C.utils; };
  function str(v, max) { return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max); }

  /** Check a gamertag: 1–24 letters, digits, spaces, periods, hyphens and underscores. Empty is allowed. */
  function checkGamertag(v) {
    var value = String(v == null ? "" : v).replace(/\s+/g, " ").trim();
    if (!value) return { ok: true, value: "" };
    if (value.length > 24) return { ok: false, value: value, error: G6C.t("gamertag.tooLong") };
    if (!/^[\p{L}\p{N} ._-]+$/u.test(value)) return { ok: false, value: value, error: G6C.t("gamertag.chars") };
    return { ok: true, value: value };
  }

  /** Check a percentage: 0–100, at most one decimal (comma or period). Returns null if invalid. */
  function cleanPercent(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Number(String(v).replace(",", "."));
    if (!isFinite(n) || n < 0 || n > 100) return null;
    return Math.round(n * 10) / 10;
  }
  function cleanDate(v) {
    if (!v) return null;
    var t = Date.parse(v);
    return isNaN(t) ? null : new Date(t).toISOString();
  }
  function cleanSave(rec) {
    var d = G6C.data;
    if (!U().isPlainObject(rec)) return null;
    var out = {
      savedAt: cleanDate(rec.savedAt),
      missionId: rec.missionId && d.missionById[rec.missionId] ? rec.missionId : null,
      percent: cleanPercent(rec.percent),
      note: str(rec.note, 80)
    };
    return out;
  }

  /** Bekannte IDs behalten, alles Unbekannte verwerfen (robust gegen alte Exporte). */
  function sanitize(input) {
    var d = G6C.data, out = defaults();
    if (!U().isPlainObject(input)) return out;
    function flags(src, ok, dst) {
      if (!U().isPlainObject(src)) return;
      Object.keys(src).forEach(function (id) { if (src[id] === true && ok(id)) dst[id] = true; });
    }
    flags(input.missions, function (id) { return !!d.missionById[id]; }, out.missions);
    flags(input.missables, function (id) { return !!d.missableById[id]; }, out.missables);
    flags(input.missed, function (id) { return !!d.missableById[id] && !out.missables[id]; }, out.missed);
    if (U().isPlainObject(input.decisions)) {
      Object.keys(input.decisions).forEach(function (id) {
        var dec = d.decisionById[id], v = input.decisions[id];
        if (dec && (v === "made" || d.decisionOption(dec, v))) out.decisions[id] = v;
      });
    }
    // Up to 0.9.0 choices were missables: a checkmark means "made"
    if (U().isPlainObject(input.missables)) {
      Object.keys(OLD_CHOICES).forEach(function (old) {
        if (input.missables[old] === true && !out.decisions[OLD_CHOICES[old]]) out.decisions[OLD_CHOICES[old]] = "made";
      });
    }
    flags(input.trophies, function (id) { return !!d.trophyById[id]; }, out.trophies);
    flags(input.side, function (id) { return !!d.sideMissionById[id] && !d.sideMissionById[id].mission.missionId; }, out.side);
    flags(input.finds, function (id) { return !!d.findById[id]; }, out.finds);
    if (U().isPlainObject(input.completion)) {
      Object.keys(input.completion).forEach(function (id) {
        var n = Math.floor(Number(input.completion[id]));
        if (d.requirementById[id] && isFinite(n) && n > 0) out.completion[id] = Math.min(n, 100000000);
      });
    }
    if (U().isPlainObject(input.saves)) {
      Object.keys(input.saves).forEach(function (id) {
        var rec = d.roleById[id] && cleanSave(input.saves[id]);
        if (rec) out.saves[id] = rec;
      });
    }

    var st = input.settings || {};
    if (G6C.i18n.isSupported(st.locale)) out.settings.locale = st.locale;
    if (["off", "blur", "strict"].indexOf(st.spoiler) >= 0) out.settings.spoiler = st.spoiler;
    // titleLang: "local" = localized titles first, "en" = English first ("de" from older versions means "local")
    if (st.titleLang === "de") out.settings.titleLang = "local";
    else if (["local", "en"].indexOf(st.titleLang) >= 0) out.settings.titleLang = st.titleLang;
    if (typeof st.showSteps === "boolean") out.settings.showSteps = st.showSteps;
    if (typeof st.artwork === "boolean") out.settings.artwork = st.artwork;
    if (["chapter", "all"].indexOf(st.artworkMode) >= 0) out.settings.artworkMode = st.artworkMode;
    var gt = checkGamertag(st.gamertag);
    if (gt.ok) out.settings.gamertag = gt.value;

    var ui = input.ui || {};
    var views = G6C.router ? G6C.router.VIEWS : [];
    if (views.indexOf(ui.view) >= 0) out.ui.view = ui.view;
    if (d.chapterByNo[ui.chapter]) out.ui.chapter = ui.chapter;
    if (["all", "main", "optional"].indexOf(ui.missionFilter) >= 0) out.ui.missionFilter = ui.missionFilter;
    out.ui.onlyOpen = !!ui.onlyOpen;
    if (Array.isArray(ui.missableKinds)) out.ui.missableKinds = ui.missableKinds.filter(function (k) { return d.KIND_LABEL[k]; });
    out.ui.missableChapter = d.chapterByNo[ui.missableChapter] ? ui.missableChapter : 0;
    if (typeof ui.missablesOnlyOpen === "boolean") out.ui.missablesOnlyOpen = ui.missablesOnlyOpen;
    out.ui.ultimateOnly = !!ui.ultimateOnly;
    if (["checklist", "trophies", "strangers"].indexOf(ui.completionTab) >= 0) out.ui.completionTab = ui.completionTab;
    if (["all", "open", "story", "side", "activity"].indexOf(ui.trophyFilter) >= 0) out.ui.trophyFilter = ui.trophyFilter;
    if (d.findsByKind[ui.findsKind] || d.FIND_REFS[ui.findsKind]) out.ui.findsKind = ui.findsKind;
    out.ui.findsOnlyOpen = !!ui.findsOnlyOpen;

    out.createdAt = cleanDate(input.createdAt) || out.createdAt;
    out.updatedAt = cleanDate(input.updatedAt);
    return out;
  }

  /** "23.11.2026" or "2026-11-23" -> ISO (at noon, so the time zone can't shift the day). */
  function parseLooseDate(text) {
    var s = String(text || "").trim(), m;
    if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/.exec(s))) {
      var y = Number(m[3]); if (y < 100) y += 2000;
      return new Date(y, Number(m[2]) - 1, Number(m[1]), 12, 0, 0).toISOString();
    }
    return cleanDate(s);
  }

  /** Find a mission name in an old slot note (longest match, German or English). */
  function guessMission(text) {
    var n = " " + U().normalize(text) + " ", best = null, len = 0;
    G6C.data.raw.missions.forEach(function (m) {
      if (m.type !== "main") return;
      [m.nameEn, m.nameDe].forEach(function (name) {
        var k = U().normalize(name);
        if (k.length >= 4 && k.length > len && n.indexOf(" " + k + " ") >= 0) { best = m.id; len = k.length; }
      });
    });
    return best;
  }

  /** Version 1.x (fixed slots 1–15) -> schema 2 (roles). Everything else carries over as is. */
  function migrateV1(v1) {
    if (!U().isPlainObject(v1)) return null;
    var next = JSON.parse(JSON.stringify(v1));
    var saves = {};
    var slots = U().isPlainObject(v1.slots) ? v1.slots : {};
    Object.keys(slots).forEach(function (no) {
      var role = V1_SLOT_ROLE[Number(no)];
      var s = slots[no];
      if (!role || !U().isPlainObject(s)) return;
      var text = str(s.state, 120), date = str(s.date, 40);
      if (!text && !date) return;
      var pm = /(\d{1,3}(?:[.,]\d)?)\s*%/.exec(text);
      saves[role] = { savedAt: parseLooseDate(date), missionId: guessMission(text), percent: pm ? cleanPercent(pm[1]) : null, note: text.slice(0, 80) };
    });
    // The rotation slot written last was the newest one: give it a one-minute lead
    var r = Number(v1.rotationLast);
    if (r >= 1 && r <= 3 && saves["work-" + r]) {
      var t = Date.parse(saves["work-" + r].savedAt || "") || Date.now();
      saves["work-" + r].savedAt = new Date(t + 60000).toISOString();
    }
    next.saves = saves;
    delete next.slots; delete next.rotationLast;
    next.schemaVersion = SCHEMA;
    if (next.ui && next.ui.view === "dashboard") next.ui.view = "today";
    if (next.ui && ["step"].indexOf(next.ui.missionFilter) >= 0) next.ui.missionFilter = "all";
    return sanitize(next);
  }

  /** Take over data from the HTML save planner (v2–v4). */
  function migrateLegacy(legacy) {
    if (!U().isPlainObject(legacy)) return null;
    var v1 = { slots: {}, missables: {}, rotationLast: null };
    var aliases = { "c5-savings": "m5-savings" };
    Object.keys(legacy).forEach(function (k) {
      var v = legacy[k];
      var m = /^s(\d{2})-(state|date)$/.exec(k);
      if (m) {
        var no = String(Number(m[1]));
        v1.slots[no] = v1.slots[no] || { state: "", date: "" };
        v1.slots[no][m[2]] = String(v || "");
        return;
      }
      if (k === "rotLast") { v1.rotationLast = Number(v) || null; return; }
      var id = aliases[k] || k;
      if (v === true && G6C.data.missableById[id]) v1.missables[id] = true;
    });
    return migrateV1(v1);
  }

  function emit(change) {
    listeners.forEach(function (fn) {
      try { fn(state, change || {}); } catch (e) { console.error("[G6C] listener error", e); }
    });
  }

  function writeNow() {
    if (!dirty) return true;
    state.updatedAt = new Date().toISOString();
    var ok = G6C.storage.write(KEY, state);
    if (ok) { lastSavedAt = state.updatedAt; dirty = false; }
    else emit({ saveError: G6C.storage.lastError });
    return ok;
  }
  var persist = G6C.utils.debounce(writeNow, 150);

  /** Automatic backup; falls back to the key used up to 0.9.0. */
  function readBackup() {
    var b = G6C.storage.read(BACKUP_KEY);
    return U().isPlainObject(b) ? b : G6C.storage.read(OLD_BACKUP_KEY);
  }

  function backupCurrent() {
    if (state) G6C.storage.write(BACKUP_KEY, { savedAt: new Date().toISOString(), appVersion: G6C.version, state: state });
  }

  function replaceState(next, change) {
    state = next;
    dirty = true;
    writeNow();
    emit(change);
  }

  function summary(s) {
    return {
      missions: Object.keys(s.missions).length,
      missables: Object.keys(s.missables).length,
      decisions: Object.keys(s.decisions).length,
      saves: Object.keys(s.saves).length,
      trophies: Object.keys(s.trophies).length,
      finds: Object.keys(s.finds).length
    };
  }

  var store = {
    KEY: KEY,
    cleanPercent: cleanPercent,
    checkGamertag: checkGamertag,

    init: function () {
      var saved = G6C.storage.read(KEY);
      if (saved) {
        state = sanitize(saved);
        bootInfo.source = "current";
      } else {
        var v1 = G6C.storage.read(V1_KEY);
        var legacy = !v1 && G6C.storage.read(LEGACY_KEY);
        state = (v1 && migrateV1(v1)) || (legacy && migrateLegacy(legacy)) || defaults();
        bootInfo.source = v1 ? "v1" : legacy ? "legacy" : "new";
        dirty = true;
        writeNow(); // new key – the old one stays untouched as a backup
      }
      lastSavedAt = state.updatedAt;

      window.addEventListener("storage", function (e) {
        if (e.key !== KEY || !e.newValue) return;
        try { state = sanitize(JSON.parse(e.newValue)); dirty = false; emit({ external: true }); } catch (err) { /* ignorieren */ }
      });
      // Lose nothing when the window is closed or sent to the background
      window.addEventListener("pagehide", writeNow);
      document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") writeNow(); });
      return bootInfo;
    },

    get: function () { return state; },
    lastSavedAt: function () { return lastSavedAt; },
    subscribe: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },

    /** Change state. silent = no re-render (e.g. while typing). */
    update: function (mutator, opts) {
      mutator(state);
      dirty = true;
      persist();
      if (!opts || !opts.silent) emit(opts && opts.change);
    },

    toggleMission: function (id, value) {
      store.update(function (s) {
        var next = typeof value === "boolean" ? value : !s.missions[id];
        if (next) s.missions[id] = true; else delete s.missions[id];
      });
    },

    toggleMissable: function (id, value) {
      store.update(function (s) {
        var next = typeof value === "boolean" ? value : !s.missables[id];
        if (next) { s.missables[id] = true; delete s.missed[id]; } else delete s.missables[id];
      });
    },

    setMissed: function (id, value) {
      store.update(function (s) {
        if (value) { s.missed[id] = true; delete s.missables[id]; } else delete s.missed[id];
      });
    },

    /** Complete a mission, resolve open deadlines (done or missed) and record choices. */
    completeMission: function (id, doneIds, missedIds, decisions) {
      store.update(function (s) {
        s.missions[id] = true;
        (doneIds || []).forEach(function (x) { s.missables[x] = true; delete s.missed[x]; });
        (missedIds || []).forEach(function (x) { if (!s.missables[x]) s.missed[x] = true; });
        Object.keys(decisions || {}).forEach(function (d) {
          var dec = G6C.data.decisionById[d];
          if (dec && G6C.data.decisionOption(dec, decisions[d])) s.decisions[d] = decisions[d];
        });
      });
    },

    /** Record a choice's option; null clears it. */
    setDecision: function (id, value) {
      var dec = G6C.data.decisionById[id];
      if (!dec || (value != null && value !== "made" && !G6C.data.decisionOption(dec, value))) return;
      store.update(function (s) { if (value == null) delete s.decisions[id]; else s.decisions[id] = value; });
    },

    toggleTrophy: function (id) {
      store.update(function (s) { if (s.trophies[id]) delete s.trophies[id]; else s.trophies[id] = true; });
    },

    toggleFind: function (id) {
      var f = G6C.data.findById[id];
      if (!f) return;
      // A find with a missable is the same event – toggle both together
      if (f.missableId) { store.toggleMissable(f.missableId, !G6C.data.isFindDone(state, f)); if (state.finds[id]) store.update(function (s) { delete s.finds[id]; }); return; }
      store.update(function (s) { if (s.finds[id]) delete s.finds[id]; else s.finds[id] = true; });
    },

    toggleSide: function (id, value) {
      var e = G6C.data.sideMissionById[id];
      if (e && e.mission.missionId) { store.toggleMission(e.mission.missionId, value); return; }
      store.update(function (s) {
        var next = typeof value === "boolean" ? value : !s.side[id];
        if (next) s.side[id] = true; else delete s.side[id];
      });
    },

    setCompletion: function (id, value, opts) {
      store.update(function (s) {
        var n = Math.floor(Number(value));
        if (isFinite(n) && n > 0) s.completion[id] = Math.min(n, 100000000); else delete s.completion[id];
      }, opts);
    },

    /** Spielstand jetzt gespeichert: Zeit = jetzt, Mission = zuletzt erledigte Hauptmission. */
    recordSave: function (roleId, patch) {
      if (!G6C.data.roleById[roleId]) return;
      var last = G6C.data.lastDoneMission(state);
      var prev = state.saves[roleId] || {};
      var rec = cleanSave({
        savedAt: new Date().toISOString(),
        missionId: last ? last.id : null,
        percent: patch && patch.percent !== undefined ? patch.percent : null,
        note: patch && patch.note !== undefined ? patch.note : (G6C.data.roleById[roleId].group === "work" ? "" : prev.note)
      });
      store.update(function (s) { s.saves[roleId] = rec; }, { change: { save: roleId } });
      return rec;
    },

    /** Set all fields of a save (edit dialog, already validated). */
    setSave: function (roleId, rec) {
      if (!G6C.data.roleById[roleId]) return;
      var clean = cleanSave(rec);
      store.update(function (s) { s.saves[roleId] = clean; }, { change: { save: roleId } });
    },

    clearSave: function (roleId) {
      store.update(function (s) { delete s.saves[roleId]; }, { change: { save: roleId } });
    },

    setSetting: function (key, value) { store.update(function (s) { s.settings[key] = value; }); },
    setUi: function (patch, opts) { store.update(function (s) { Object.keys(patch).forEach(function (k) { s.ui[k] = patch[k]; }); }, opts); },

    exportJSON: function () {
      writeNow();
      return JSON.stringify({
        app: "g6c-story-companion",
        schemaVersion: SCHEMA,
        appVersion: G6C.version,
        dataVersion: G6C.data.raw.meta.dataVersion,
        exportedAt: new Date().toISOString(),
        state: state
      }, null, 2);
    },

    importJSON: function (text) {
      var parsed;
      try { parsed = JSON.parse(text); } catch (e) { throw new Error(G6C.t("import.notJson")); }
      if (!parsed || parsed.app !== "g6c-story-companion" || !U().isPlainObject(parsed.state)) throw new Error(G6C.t("import.notBackup"));
      var v = Number(parsed.schemaVersion);
      if (v > SCHEMA) throw new Error(G6C.t("import.newer"));
      var next = v < 2 ? migrateV1(parsed.state) : sanitize(parsed.state);
      backupCurrent();
      replaceState(next, { imported: true });
      return summary(next);
    },

    /** Is there a version 1.x state that can be restored? */
    v1Info: function () {
      var v1 = G6C.storage.read(V1_KEY);
      if (!U().isPlainObject(v1)) return null;
      return { updatedAt: cleanDate(v1.updatedAt), missions: Object.keys(v1.missions || {}).length, slots: Object.keys(v1.slots || {}).length };
    },
    restoreV1: function () {
      var v1 = G6C.storage.read(V1_KEY);
      var next = v1 && migrateV1(v1);
      if (!next) throw new Error(G6C.t("restore.noV1"));
      backupCurrent();
      replaceState(next, { imported: true });
      return summary(next);
    },

    backupInfo: function () {
      var b = readBackup();
      return b && U().isPlainObject(b.state) ? { savedAt: cleanDate(b.savedAt), appVersion: str(b.appVersion, 20) } : null;
    },
    restoreBackup: function () {
      var b = readBackup();
      if (!b || !U().isPlainObject(b.state)) throw new Error(G6C.t("restore.noBackup"));
      var current = state;
      var next = sanitize(b.state);
      G6C.storage.write(BACKUP_KEY, { savedAt: new Date().toISOString(), appVersion: G6C.version, state: current });
      replaceState(next, { imported: true });
      return summary(next);
    },

    reset: function () {
      backupCurrent();
      var keep = state.settings;
      var next = defaults();
      next.settings = keep;
      replaceState(next, { reset: true });
    }
  };

  G6C.store = store;
})(window.G6C);
