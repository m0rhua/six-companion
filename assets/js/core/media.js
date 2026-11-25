/**
 * Image gallery for the hero (e.g. the official wallpapers and screenshots
 * from rockstargames.com/VI). Any number of images, each assigned to a region
 * or a character; Today shows the images that match the chapter.
 *
 * The app ships without images. Images are added through "Settings → Add
 * images" (on desktop and mobile) and live in IndexedDB – separate from game
 * progress. A small thumbnail is created on import.
 *
 * Database "g6c-media"
 *   v1: store "artwork" (fixed slots hero, ch1–ch5) – kept as a backup
 *   v2: store "images" { id, data, type, thumbData, name, region, who, addedAt }
 *       Image data is stored as an ArrayBuffer: Safari doesn't store blobs in
 *       IndexedDB in private mode. Older entries with { blob, thumb } are still read.
 */
(function (G6C) {
  "use strict";

  var DB = "g6c-media", VERSION = 2;
  var MAX_BYTES = 25 * 1024 * 1024;
  var THUMB_W = 480;

  /** Regions as on rockstargames.com/VI (postcards and screenshots). */
  var REGIONS = [
    { id: "vice-city", label: "Vice City", match: /vice.?city/ },
    { id: "leonida-keys", label: "Leonida Keys", match: /leonida.?keys/ },
    { id: "port-gellhorn", label: "Port Gellhorn", match: /port.?gellhorn|motel/ },
    { id: "grassrivers", label: "Grassrivers", match: /grassrivers/ },
    { id: "ambrosia", label: "Ambrosia", match: /ambrosia/ },
    { id: "mount-kalaga", label: "Mount Kalaga", match: /kalaga/ },
    { id: "people", labelKey: "region.people", match: /jason|lucia|cal.?hampton|boobie|dre.?quan|real.?dimez|raul|brian.?heder/ },
    { id: "general", labelKey: "region.general", match: /./ },
    { id: "hidden", labelKey: "region.hidden", match: /$^/ }
  ];
  // Translated labels follow the current language
  REGIONS.forEach(function (r) {
    if (r.labelKey) Object.defineProperty(r, "label", { enumerable: true, get: function () { return G6C.t(r.labelKey); } });
  });
  var PEOPLE = [
    ["brian", /brian/], ["cal", /cal.?hampton/], ["boobie", /boobie/], ["dre-quan", /dre.?quan/],
    ["real-dimez", /real.?dimez/], ["raul", /raul/], ["jason", /jason/], ["lucia", /lucia/]
  ];
  var V1_SLOT_REGION = { ch1: "leonida-keys", ch2: "port-gellhorn", ch3: "vice-city", ch4: "vice-city", ch5: "vice-city", hero: "general" };

  var items = [];      // { id, name, region, who[], addedAt, url, thumbUrl }
  var dbPromise = null;

  function norm(name) { return String(name || "").toLowerCase().replace(/[_\-.]+/g, " "); }

  /** File name -> region and characters (e.g. "Leonida_Keys_Postcard", "Jason_and_Lucia_Beach"). */
  function classify(name) {
    var n = norm(name);
    var region = "general";
    for (var i = 0; i < REGIONS.length; i++) if (REGIONS[i].match.test(n)) { region = REGIONS[i].id; break; }
    var who = PEOPLE.filter(function (p) { return p[1].test(n); }).map(function (p) { return p[0]; });
    return { region: region, who: who };
  }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error(G6C.t("media.noIndexedDb"))); return; }
      var req;
      try { req = indexedDB.open(DB, VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function (e) {
        var db = req.result, tx = req.transaction;
        if (!db.objectStoreNames.contains("images")) db.createObjectStore("images", { keyPath: "id", autoIncrement: true });
        // Take over images from database version 1 (fixed slots) – the old store stays untouched
        if (e.oldVersion >= 1 && db.objectStoreNames.contains("artwork")) {
          var target = tx.objectStore("images");
          tx.objectStore("artwork").openCursor().onsuccess = function (ev) {
            var c = ev.target.result;
            if (!c) return;
            if (c.value instanceof Blob) target.add({ blob: c.value, thumb: null, name: (c.value.name || c.key + ".jpg"), region: V1_SLOT_REGION[c.key] || "general", who: [], addedAt: Date.now() });
            c.continue();
          };
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error(G6C.t("media.unavailable"))); };
      req.onblocked = function () { reject(new Error(G6C.t("media.blocked"))); };
    });
    return dbPromise;
  }

  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction("images", mode);
        var out = fn(t.objectStore("images"));
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error || new Error(G6C.t("media.aborted"))); };
      });
    });
  }

  /** An entry's image data as a Blob (new: ArrayBuffer, old: Blob). */
  function imageBlob(rec) {
    if (rec.data instanceof ArrayBuffer) return new Blob([rec.data], { type: rec.type || "image/jpeg" });
    return rec.blob instanceof Blob ? rec.blob : null;
  }
  function thumbBlob(rec) {
    if (rec.thumbData instanceof ArrayBuffer) return new Blob([rec.thumbData], { type: "image/jpeg" });
    return rec.thumb instanceof Blob ? rec.thumb : null;
  }

  function toItem(rec) {
    var thumb = thumbBlob(rec);
    return {
      id: rec.id, name: rec.name, region: rec.region, who: rec.who || [], addedAt: rec.addedAt,
      url: URL.createObjectURL(imageBlob(rec)), thumbUrl: thumb ? URL.createObjectURL(thumb) : null
    };
  }

  /** Read a file or blob as an ArrayBuffer (also in browsers without Blob.arrayBuffer). */
  function readBuffer(blob) {
    if (!blob) return Promise.resolve(null);
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
      r.readAsArrayBuffer(blob);
    });
  }
  function release(it) { URL.revokeObjectURL(it.url); if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl); }

  /** Create a small thumbnail (saves memory and work in the gallery). */
  function makeThumb(file) {
    if (!window.createImageBitmap) return Promise.resolve(null);
    return createImageBitmap(file).then(function (bmp) {
      var w = Math.min(THUMB_W, bmp.width), h = Math.round(bmp.height * (w / bmp.width));
      var canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      return new Promise(function (resolve) { canvas.toBlob(function (b) { resolve(b); }, "image/jpeg", 0.8); });
    }).catch(function () { return null; });
  }

  var media = {
    REGIONS: REGIONS,
    available: !!window.indexedDB,
    regionLabel: function (id) { var r = REGIONS.filter(function (x) { return x.id === id; })[0]; return r ? r.label : G6C.t("region.general"); },

    load: function () {
      var recs = [];
      return tx("readonly", function (s) {
        s.openCursor().onsuccess = function (e) { var c = e.target.result; if (c) { recs.push(c.value); c.continue(); } };
      }).catch(function (e) { console.warn("[G6C] image storage unavailable:", e); }).then(function () {
        items.forEach(release);
        items = recs.filter(imageBlob).map(toItem);
        return items;
      });
    },

    all: function () { return items.slice(); },
    count: function () { return items.filter(function (it) { return it.region !== "hidden"; }).length; },

    /** Images for a chapter: the chapter's regions and characters; all images if nothing matches. */
    forChapter: function (no, mode) {
      var visible = items.filter(function (it) { return it.region !== "hidden"; });
      if (!visible.length) return [];
      if (mode === "all") return visible;
      var ch = G6C.data.chapterByNo[no];
      var list = visible.filter(function (it) {
        if (ch.artRegions.indexOf(it.region) >= 0) return true;
        return it.region === "people" && it.who.length && it.who.every(function (w) { return ch.artPeople.indexOf(w) >= 0; });
      });
      return list.length ? list : visible;
    },

    /** Import files. onProgress(done, total). Returns { added, skipped, errors[] }. */
    add: function (files, onProgress) {
      var list = Array.prototype.slice.call(files || []);
      var result = { added: 0, skipped: 0, errors: [] };
      var chain = Promise.resolve();
      list.forEach(function (file, i) {
        chain = chain.then(function () {
          if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) { result.skipped++; result.errors.push(G6C.t("media.badType", { name: file.name })); return; }
          if (file.size > MAX_BYTES) { result.skipped++; result.errors.push(G6C.t("media.tooBig", { name: file.name })); return; }
          var info = classify(file.name);
          return Promise.all([readBuffer(file), makeThumb(file).then(readBuffer)]).then(function (buf) {
            return tx("readwrite", function (s) {
              return s.add({ data: buf[0], type: file.type, thumbData: buf[1], name: file.name, region: info.region, who: info.who, addedAt: Date.now() + i });
            });
          }).then(function () { result.added++; }, function (e) { result.skipped++; result.errors.push(file.name + ": " + (e && e.message || G6C.t("media.notSaved"))); });
        }).then(function () { if (onProgress) onProgress(i + 1, list.length); });
      });
      return chain.then(function () { return media.load(); }).then(function () { return result; });
    },

    setRegion: function (id, region) {
      if (!REGIONS.some(function (r) { return r.id === region; })) return Promise.reject(new Error(G6C.t("media.unknownRegion")));
      return tx("readwrite", function (s) {
        var req = s.get(id);
        req.onsuccess = function () { if (req.result) { req.result.region = region; s.put(req.result); } };
      }).then(function () { items.forEach(function (it) { if (it.id === id) it.region = region; }); });
    },

    remove: function (id) {
      return tx("readwrite", function (s) { s.delete(id); }).then(function () {
        items = items.filter(function (it) { if (it.id === id) { release(it); return false; } return true; });
      });
    },

    /** Removes all imported images. */
    clear: function () {
      return tx("readwrite", function (s) { s.clear(); }).then(function () {
        items.forEach(release);
        items = [];
      });
    }
  };

  G6C.media = media;
})(window.G6C);
