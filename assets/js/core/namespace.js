/**
 * App namespace.
 *
 * The app deliberately uses classic scripts instead of ES modules: browsers
 * block modules on file:// URLs, and this way the app also runs when
 * index.html is opened with a double-click.
 */
(function (global) {
  "use strict";
  var G6C = global.G6C || {};
  G6C.appName = "SIX Companion";
  G6C.version = "0.9.0-beta";
  G6C.channel = "Early Access";
  G6C.views = G6C.views || {};
  G6C.ui = G6C.ui || {};
  G6C.session = {
    revealed: {},          // spoilers revealed one by one (this session only)
    revealAll: false,      // all hints revealed for this session
    revealedChapters: {},  // chapters opened despite strict spoiler protection
    storySearch: "",
    missablesSearch: "",
    findsSearch: "",
    openSections: {}       // expanded and collapsed sections
  };
  global.G6C = G6C;
})(window);
