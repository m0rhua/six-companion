/**
 * Hash router. Works without a server (file://) and with the browser's back/forward.
 *
 *   #/today                  Today (home)
 *   #/story/3                chapter 3
 *   #/story/3/c3-safe-word   chapter 3, mission selected
 *   #/missables              #/missables/2
 *   #/saves  #/finds/vehicle  #/completion/trophies  #/settings  #/about
 */
(function (G6C) {
  "use strict";

  var VIEWS = ["today", "story", "missables", "saves", "finds", "completion", "settings", "about"];
  var ALIASES = { dashboard: "today", knowledge: "about" }; // bookmarks from version 1.x
  var handler = null;

  /** Decode a segment; broken encoding (e.g. "%E0" in a bookmark) is kept as raw text. */
  function decode(part) {
    try { return decodeURIComponent(part); } catch (e) { return part; }
  }

  function parse() {
    var parts = (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean).map(decode);
    var first = ALIASES[parts[0]] || parts[0];
    var view = VIEWS.indexOf(first) >= 0 ? first : null;
    return { view: view, params: parts.slice(1) };
  }

  G6C.router = {
    VIEWS: VIEWS,

    href: function (view) {
      var rest = Array.prototype.slice.call(arguments, 1).filter(function (p) { return p !== undefined && p !== null && p !== ""; });
      return "#/" + [view].concat(rest).map(encodeURIComponent).join("/");
    },

    go: function () {
      var target = G6C.router.href.apply(null, arguments);
      if (location.hash === target) { if (handler) handler(parse()); }
      else location.hash = target;
    },

    /** Replaces the entry without a new history step (e.g. a selection in a list). */
    replace: function () {
      var target = G6C.router.href.apply(null, arguments);
      history.replaceState(null, "", target);
      if (handler) handler(parse());
    },

    start: function (fn) {
      handler = fn;
      window.addEventListener("hashchange", function () { handler(parse()); });
      handler(parse());
    }
  };
})(window.G6C);
