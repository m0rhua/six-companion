/**
 * View: About – the app, fact check, source conflicts, sources.
 * Deliberately low-key: reached from the navigation footer. Game knowledge
 * (save system, map icons, points of no return) lives where it's needed:
 * Saves, Story, Missables.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;

  var STATUS = { match: ["about.status.match", "teal"], external: ["about.status.external", "muted"], mismatch: ["about.status.mismatch", "red"] };

  /** Language name of a source, e.g. "English" / "englisch". */
  function langName(code) {
    var key = "about.lang." + code;
    var v = t(key);
    if (v !== key) return v;
    try { return new Intl.DisplayNames([G6C.i18n.tag()], { type: "language" }).of(code); } catch (e) { return code; }
  }

  G6C.views.about = {
    get title() { return t("nav.about"); },
    render: function () {
      var f = D.raw.facts;
      var meta = D.raw.meta;
      var mod = G6C.utils.isMac ? "⌘" : t("common.ctrl");
      var day = G6C.utils.formatIsoDay;
      var fcCols = [t("about.col.topic"), t("about.col.app"), t("about.col.official"), t("about.col.status")];
      var cfCols = [t("about.col.topic"), t("about.col.positions"), t("about.col.resolution")];

      var fcRows = f.factCheck.rows.map(function (r) {
        return "<tr>" + ui.td(fcCols[0], "<strong>" + esc(D.tx(r, "topic")) + "</strong>") + ui.td(fcCols[1], esc(D.tx(r, "app"))) + ui.td(fcCols[2], esc(D.tx(r, "official"))) + ui.td(fcCols[3], ui.tag(t(STATUS[r.status][0]), STATUS[r.status][1])) + "</tr>";
      }).join("");
      var conflictRows = f.conflicts.map(function (c) {
        return "<tr>" + ui.td(cfCols[0], "<strong>" + esc(D.tx(c, "topic")) + "</strong>") + ui.td(cfCols[1], '<ul class="bullets">' + D.tx(c, "positions").map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>") + ui.td(cfCols[2], esc(D.tx(c, "resolution"))) + "</tr>";
      }).join("");
      var sources = D.raw.sources.filter(function (s) { return s.url; }).map(function (s) {
        return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer"><strong>' + esc(s.name) + "</strong><span>" + esc(D.tx(s, "usedFor")) + ", " + esc(langName(s.lang)) + "</span>" + icon("external", 14) + "</a></li>";
      }).join("");
      var content = t("about.content", {
        main: meta.game.mainMissions, more: D.raw.missions.length - meta.game.mainMissions, missables: D.raw.missables.length,
        decisions: D.raw.decisions.length, finds: D.raw.finds.items.length, trophies: D.raw.trophies.trophies.length,
        reqs: D.raw.completion.requirements.length, strands: D.raw.sideContent.strands.length, sources: D.raw.sources.length
      });

      return '<div class="page page--about"><header class="page__head"><div><h1 class="page__title">' + esc(t("nav.about")) + "</h1>" +
        '<p class="page__lede">' + esc(t("about.lede")) + "</p></div></header>" +
        '<section class="panel panel--settings">' +
          '<div class="about__head"><img class="about__icon" src="assets/icons/app-icon.svg" alt="" width="56" height="56"><div><h2 class="about__name">' + esc(G6C.appName) + '</h2><p class="about__by">' + G6C.i18n.html("about.by", { author: "<strong>" + esc(meta.author) + "</strong>" }) + "</p></div></div>" +
          '<p class="prose">' + G6C.i18n.html("about.intro", { ea: "<strong>Early Access</strong>" }) + "</p>" +
          '<dl class="facts">' +
            "<dt>" + esc(t("about.author")) + "</dt><dd>" + esc(meta.author) + "</dd>" +
            "<dt>" + esc(t("about.version")) + "</dt><dd>" + esc(G6C.version) + " " + ui.tag(G6C.channel, "pink") + "</dd>" +
            "<dt>" + esc(t("about.dataState")) + "</dt><dd>" + esc(t("about.dataStateValue", { date: day(meta.lastChecked), state: D.tx(meta, "gameState"), hash: D.hash })) + "</dd>" +
            "<dt>" + esc(t("about.contentLabel")) + "</dt><dd>" + esc(content) + "</dd>" +
            '<dt>' + esc(t("about.keyboard")) + '</dt><dd class="keys">' + ui.kbd(mod) + ui.kbd("K") + "<span>" + esc(t("about.key.search")) + "</span>" + ui.kbd("Alt") + ui.kbd("1–8") + "<span>" + esc(t("about.key.sections")) + "</span>" + ui.kbd("↑") + ui.kbd("↓") + "<span>" + esc(t("about.key.switch")) + "</span>" + ui.kbd("X") + "<span>" + esc(t("about.key.check")) + "</span></dd>" +
            "<dt>" + esc(t("about.licenses")) + "</dt><dd>" + esc(t("about.licensesText", { author: meta.author })) + "</dd>" +
            "<dt>" + esc(t("about.privacy")) + "</dt><dd>" + esc(t("about.privacyText")) + "</dd>" +
            "<dt>" + esc(t("about.notice")) + "</dt><dd>" + esc(D.tx(meta, "disclaimer")) + "</dd>" +
          "</dl></section>" +
        '<section class="stack">' + ui.sectionHead(t("about.factCheck"), t("about.checkedOn", { date: day(f.factCheck.checkedOn) })) + ui.table(fcCols, fcRows) +
          '<p class="footnote">' + esc(t("about.factCheckNote")) + "</p></section>" +
        '<section class="stack">' + ui.sectionHead(t("about.conflicts"), t("about.topics", { n: f.conflicts.length })) + ui.table(cfCols, conflictRows) + "</section>" +
        '<section class="stack">' + ui.sectionHead(t("about.sources"), D.raw.sources.length + "") + '<ul class="source-list">' + sources + "</ul></section>" +
        "</div>";
    }
  };
})(window.G6C);
