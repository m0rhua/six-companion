/**
 * Safe storage layer on top of localStorage.
 *
 * - Falls back to in-memory storage when localStorage is blocked
 *   (e.g. private mode or strict file policies).
 * - Unreadable entries are never dropped silently: they're kept under
 *   "<key>.unreadable" so nothing gets lost.
 * - lastError reports the last write error (e.g. storage full).
 */
(function (G6C) {
  "use strict";

  var memory = {};
  var available = (function () {
    try {
      var k = "__g6c_probe__";
      window.localStorage.setItem(k, "1");
      window.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  })();

  function getRaw(key) {
    try { return available ? window.localStorage.getItem(key) : (key in memory ? memory[key] : null); }
    catch (e) { return null; }
  }

  var storage = {
    available: available,
    lastError: null,

    read: function (key) {
      var raw = getRaw(key);
      if (raw == null) return null;
      try {
        return JSON.parse(raw);
      } catch (e) {
        console.warn("[G6C] stored data unreadable:", key, e);
        storage.writeRaw(key + ".unreadable", raw);
        return null;
      }
    },

    writeRaw: function (key, raw) {
      try {
        if (available) window.localStorage.setItem(key, raw);
        else memory[key] = raw;
        storage.lastError = null;
        return true;
      } catch (e) {
        console.warn("[G6C] Saving failed:", e);
        memory[key] = raw;
        storage.lastError = G6C.t(e && e.name === "QuotaExceededError" ? "storage.full" : "storage.denied");
        return false;
      }
    },

    write: function (key, value) { return storage.writeRaw(key, JSON.stringify(value)); },

    /** Approximate size of an entry in KB (for Settings). */
    sizeKb: function (key) {
      var raw = getRaw(key);
      return raw ? Math.max(1, Math.round(raw.length / 1024)) : 0;
    }
  };

  G6C.storage = storage;
})(window.G6C);
