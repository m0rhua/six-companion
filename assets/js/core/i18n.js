/**
 * Internationalization.
 *
 * Every language lives in its own dictionary file, assets/js/i18n/<code>.js, which
 * registers itself with G6C.i18n.add(code, { name, tag }, strings). The language
 * picker lists whatever has been registered, so adding a language means: add the
 * file and one <script> line in index.html (see docs/TRANSLATING.md).
 *
 * English ("en") is the base: the default language and the fallback for any
 * string a dictionary doesn't have. Content in data/*.json carries one field per
 * language (titleEn, titleDe, titleFr …); G6C.data.tx() reads the current one and
 * falls back to English.
 *
 * Dictionary values are strings with {placeholders}, plural objects such as
 * { one, other } picked by params.n, or functions (params) → string for anything
 * more complex.
 */
(function (G6C) {
  "use strict";

  var BASE = "en";
  var locales = [];
  var dicts = {};
  var current = null;

  /** "de" → "De", "pt-br" → "PtBr": suffix of the localized data fields. */
  function suffixOf(code) {
    return code.split("-").map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase(); }).join("");
  }

  function byCode(code) {
    for (var i = 0; i < locales.length; i++) if (locales[i].code === code) return locales[i];
    return null;
  }

  function active() {
    return current || byCode(BASE) || { code: BASE, name: "English", tag: "en-US", suffix: "En" };
  }

  function lookup(code, key) {
    var d = dicts[code];
    return d && Object.prototype.hasOwnProperty.call(d, key) ? d[key] : undefined;
  }

  function fill(str, params, escapeText) {
    var text = escapeText ? G6C.utils.esc(str) : String(str);
    return text.replace(/\{(\w+)\}/g, function (m, k) { return params && params[k] != null ? String(params[k]) : m; });
  }

  /**
   * Plural entries are objects keyed by CLDR category (zero, one, two, few, many, other),
   * picked by params.n with the language's own rules (Intl.PluralRules). "other" is required.
   */
  var pluralRules = {};
  function plural(v, params) {
    if (!v || typeof v !== "object") return v;
    var n = params ? Number(params.n) : NaN;
    var cat = "other";
    if (isFinite(n)) {
      var tag = active().tag;
      try { cat = (pluralRules[tag] = pluralRules[tag] || new Intl.PluralRules(tag)).select(n); }
      catch (e) { cat = n === 1 ? "one" : "other"; }
    }
    return v[cat] != null ? v[cat] : v.other;
  }

  function resolve(key) {
    var v = lookup(active().code, key);
    if (v === undefined) v = lookup(BASE, key);
    if (v === undefined && G6C.debug) console.warn("[G6C] missing string:", key);
    return v;
  }

  var i18n = {
    BASE: BASE,

    /**
     * Register a language and its strings (dictionary files call this).
     * meta: { name: native language name for the picker, tag: BCP 47 tag for dates and numbers }.
     */
    add: function (code, meta, entries) {
      if (meta && !byCode(code)) locales.push({ code: code, name: meta.name || code, tag: meta.tag || code, suffix: suffixOf(code) });
      dicts[code] = dicts[code] || {};
      Object.keys(entries || {}).forEach(function (k) { dicts[code][k] = entries[k]; });
    },

    /** Registered languages in load order: [{ code, name, tag, suffix }]. */
    locales: function () { return locales.slice(); },
    keys: function (code) { return Object.keys(dicts[code] || {}); },
    isSupported: function (code) { return !!byCode(code); },
    locale: function () { return active().code; },
    /** BCP 47 tag for dates and numbers, e.g. "en-US". */
    tag: function () { return active().tag; },
    /** Field suffix for localized data fields, e.g. "En". */
    suffix: function () { return active().suffix; },

    set: function (code) {
      current = byCode(code) || byCode(BASE);
      if (document.documentElement) document.documentElement.lang = active().code;
      return active().code;
    },

    /** Plain text. Callers escape it before putting it into HTML. */
    t: function (key, params) {
      var v = resolve(key);
      if (v === undefined) return key;
      v = plural(v, params);
      return typeof v === "function" ? v(params || {}) : fill(v, params, false);
    },

    /** HTML: the template is escaped, params are inserted as is (pass only safe HTML). */
    html: function (key, params) {
      var v = resolve(key);
      if (v === undefined) return G6C.utils.esc(key);
      v = plural(v, params);
      if (typeof v === "function") return v(params || {}, true);
      return fill(v, params, true);
    },

    /** Translate static markup: data-i18n="key" sets the text, data-i18n-attr="attr:key;attr:key" sets attributes. */
    apply: function (root) {
      (root || document).querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = i18n.t(el.getAttribute("data-i18n")); });
      (root || document).querySelectorAll("[data-i18n-attr]").forEach(function (el) {
        el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
          var p = pair.split(":");
          if (p.length === 2) el.setAttribute(p[0].trim(), i18n.t(p[1].trim()));
        });
      });
    }
  };

  G6C.i18n = i18n;
  G6C.t = i18n.t;
})(window.G6C);
