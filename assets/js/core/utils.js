/** General helpers without dependencies. */
(function (G6C) {
  "use strict";

  var ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  /** Locale tag for dates and numbers; utils load before i18n, so look it up lazily. */
  function locale() { return G6C.i18n ? G6C.i18n.tag() : "en-US"; }

  var utils = {
    /** Escape for HTML. Every piece of data text goes through here. */
    esc: function (value) {
      return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) { return ESC[c]; });
    },

    /** For search: lowercase, no accents, no punctuation. */
    normalize: function (value) {
      return String(value || "")
        .toLowerCase()
        .normalize("NFD").replace(/[̀-ͯ]/g, "")
        .replace(/ß/g, "ss")
        .replace(/[^a-z0-9 ]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    },

    pad2: function (n) { return n < 10 ? "0" + n : String(n); },

    percent: function (done, total) { return total ? Math.round((done / total) * 100) : 0; },

    debounce: function (fn, wait) {
      var t = null;
      return function () {
        var args = arguments, self = this;
        clearTimeout(t);
        t = setTimeout(function () { fn.apply(self, args); }, wait);
      };
    },

    formatDate: function (iso) {
      if (!iso) return "–";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "–";
      return d.toLocaleDateString(locale(), { day: "2-digit", month: "2-digit", year: "numeric" });
    },

    formatDateTime: function (iso) {
      if (!iso) return "–";
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "–";
      return d.toLocaleString(locale(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });
    },

    /** Calendar date (YYYY-MM-DD) in the current locale, e.g. "Nov 19, 2026". */
    formatIsoDay: function (iso) {
      var p = String(iso || "").split("-");
      if (p.length !== 3) return iso;
      return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
    },

    /** Number with the locale's decimal separator (34.5 / 34,5). */
    formatNumber: function (n, digits) {
      return Number(n).toLocaleString(locale(), { maximumFractionDigits: digits == null ? 1 : digits });
    },

    /** Download a file without a server. */
    download: function (filename, text, mime) {
      var blob = new Blob([text], { type: mime || "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 0);
    },

    readFileAsText: function (file) {
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () { resolve(String(r.result || "")); };
        r.onerror = function () { reject(r.error || new Error(G6C.t("error.fileRead"))); };
        r.readAsText(file);
      });
    },

    isPlainObject: function (v) { return v !== null && typeof v === "object" && !Array.isArray(v); },

    isMac: /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  };

  G6C.utils = utils;
})(window.G6C);
