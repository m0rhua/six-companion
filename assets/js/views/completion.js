/**
 * View: 100% – checklist, trophies, Strangers & Freaks.
 * Story trophies and side missions linked to missions check themselves off
 * automatically once the mission is done.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;

  function labels(prefix, keys) {
    var o = {};
    keys.forEach(function (k) { Object.defineProperty(o, k, { enumerable: true, get: function () { return t(prefix + k); } }); });
    return o;
  }
  var GRADE_LABEL = labels("grade.", ["platinum", "gold", "silver", "bronze"]);
  var CAT_LABEL = labels("cat.", ["meta", "completion", "story", "side", "activity", "crime", "collectible", "discovery", "misc", "combat", "oneoff"]);
  var STRAND_COUNT = { yes: ["strand.counts", "teal"], no: ["strand.countsNot", "muted"], unconfirmed: ["strand.unconfirmed", "amber"] };

  function fmt(r, v) {
    var n = G6C.utils.formatNumber(v, 0);
    return r.unit === "usd" ? t("completion.usd", { n: n }) : n;
  }

  /* ---------- 100% checklist ---------- */

  ui.requirementRow = function (st, r) {
    var v = D.requirementValue(st, r);
    var ok = v >= r.target;
    var name = D.tx(r, "name"), note = D.tx(r, "note");
    var input = r.auto === "story"
      ? '<span class="req__auto">' + icon("rotate", 13) + esc(t("completion.auto")) + "</span>"
      : '<label class="req__input"><span class="sr-only">' + esc(t("completion.current", { name: name })) + '</span><input class="input input--num" type="number" min="0" max="100000000" step="1" inputmode="numeric" data-input="completion" data-id="' + esc(r.id) + '" data-fkey="req-' + esc(r.id) + '" value="' + (v || "") + '" placeholder="0"></label>';
    return '<li class="req' + (ok ? " is-done" : "") + '" id="req-row-' + esc(r.id) + '">' +
      '<div class="req__main"><span class="req__name">' + (ok ? icon("ok", 16) : "") + esc(name) + "</span>" +
        (r.weight ? ui.tag(t("completion.weight", { n: r.weight }), "violet") : "") +
        (r.fromChapter ? ui.tag(t("completion.fromChapter", { n: r.fromChapter }), "muted") : "") +
        (r.unlockMissionId ? '<span class="req__unlock">' + icon("unlock", 12) + "<span>" + G6C.i18n.html("completion.unlock", { mission: ui.missionLink(r.unlockMissionId) }) + "</span></span>" : "") +
        (note ? '<span class="req__note">' + ui.richText(note) + "</span>" : "") +
        (r.mapUrl ? '<a class="req__map link" href="' + esc(r.mapUrl) + '" target="_blank" rel="noopener noreferrer">' + icon("external", 12) + "<span>" + esc(t("finds.showOnMap")) + "</span></a>" : "") +
        (r.spots ? '<details class="req__spots" data-section="spots-' + esc(r.id) + '"' + (G6C.session.openSections["spots-" + r.id] ? " open" : "") + "><summary>" + esc(t("completion.spots", { n: r.spots.length })) + "</summary><ol>" +
          r.spots.map(function (s) {
            var sn = D.tx(s, "note");
            return '<li><a class="link" href="' + esc(s.mapUrl) + '" target="_blank" rel="noopener noreferrer" translate="no">' + esc(s.name) + "</a>" +
              (s.area ? '<span class="req__spot-area">' + esc(s.area) + "</span>" : "") + (sn ? '<span class="req__spot-note">' + esc(sn) + "</span>" : "") + "</li>";
          }).join("") + "</ol></details>" : "") + "</div>" +
      '<div class="req__goal"><b>' + esc(fmt(r, r.target)) + "</b>" + (r.total ? '<span class="muted">' + esc(t("completion.ofTotal", { total: fmt(r, r.total) })) + "</span>" : "") + "</div>" +
      '<div class="req__track">' + input + ui.progress(Math.min(v, r.target), r.target, name, ok ? "teal" : null) + "</div></li>";
  };

  function checklist(st) {
    var C = D.raw.completion;
    var stats = D.completionStats(st);
    var groups = C.groups.map(function (g) {
      var reqs = C.requirements.filter(function (r) { return r.group === g.id; });
      var done = reqs.filter(function (r) { return D.requirementValue(st, r) >= r.target; }).length;
      var weight = reqs.reduce(function (sum, r) { return sum + (r.weight || 0); }, 0);
      return "<section>" + ui.sectionHead(D.tx(g, "title"), esc(t("common.nOfTotal", { n: done, total: reqs.length })) +
        (weight ? " · " + esc(t("completion.groupWeight", { n: weight })) : ""), "", 3) +
        '<div class="panel"><ul class="reqs">' + reqs.map(function (r) { return ui.requirementRow(st, r); }).join("") + "</ul></div></section>";
    }).join("");
    return '<div class="stack">' +
      ui.callout("info", t("completion.howTitle"), esc(D.tx(C, "note")) + " " + esc(t("completion.howText"))) +
      '<div class="summary-line"><span>' + esc(t("completion.summary", { n: stats.done, total: stats.total })) + "</span>" + ui.progress(stats.done, stats.total, t("completion.progressLabel")) + "</div>" +
      groups + '<p class="footnote">' + esc(t("common.sources")) + " " + ui.sourceLinks(C.sources) + "</p></div>";
  }

  /* ---------- Trophies ---------- */

  function trophies(st) {
    var T = D.raw.trophies;
    var f = st.ui.trophyFilter;
    var stats = D.trophyStats(st);
    var list = T.trophies.filter(function (tr) {
      var done = D.isTrophyDone(st, tr);
      if (f === "open") return !done;
      if (f === "story") return tr.category === "story";
      if (f === "side") return tr.category === "side";
      if (f === "activity") return ["story", "side", "meta"].indexOf(tr.category) < 0;
      return true;
    });

    var rows = list.map(function (tr) {
      var done = D.isTrophyDone(st, tr);
      var auto = D.isTrophyAuto(tr);
      var linkTxt = "";
      if (tr.missionId) linkTxt = G6C.i18n.html("trophy.autoMission", { mission: ui.missionLink(tr.missionId) });
      else if (tr.strandId) linkTxt = esc(t("trophy.autoStrand", { giver: D.strandById[tr.strandId].giver }));
      var note = D.tx(tr, "note"), tip = D.tx(tr, "tip");
      var hiddenSpoiler = tr.hidden && ui.spoilersActive() && !G6C.session.revealed["tr:" + tr.id];
      var body = '<span class="row__text">' + esc(D.tx(tr, "desc")) + "</span>" +
        (tip ? '<span class="row__tip">' + icon("help", 13) + "<span>" + ui.richText(tip) + "</span></span>" : "") +
        (note ? '<span class="row__text muted">' + ui.richText(note) + "</span>" : "") +
        (linkTxt ? '<span class="row__text muted">' + linkTxt + "</span>" : "");
      return '<li class="row row--trophy' + (done ? " is-done" : "") + '">' +
        (auto ? '<span class="check check--static' + (done ? " is-on" : "") + '" title="' + esc(t("trophy.autoTitle")) + '">' + (done ? icon("check", 14) : icon("rotate", 12)) + "</span>"
              : ui.check(done, "toggle-trophy", tr.id, done ? t("trophy.earnedLabel", { name: tr.name }) : tr.name)) +
        '<span class="grade grade--' + tr.grade + '" title="' + esc(GRADE_LABEL[tr.grade]) + '">' + esc(GRADE_LABEL[tr.grade].charAt(0)) + "</span>" +
        '<div class="row__main"><span class="row__title">' + (hiddenSpoiler ? esc(t("trophy.hiddenTitle")) : esc(tr.name)) + "</span>" +
          (hiddenSpoiler ? ui.spoiler(body, "tr:" + tr.id) : body) +
          '<span class="row__meta">' + ui.tag(CAT_LABEL[tr.category], "muted") +
          (tr.gamerscore ? '<span class="tag tag--muted" title="' + esc(t("trophy.gamerscoreTitle")) + '">' + esc(t("trophy.gamerscore", { n: tr.gamerscore })) + "</span>" : "") +
          (tr.fromChapter ? ui.tag(t("completion.fromChapter", { n: tr.fromChapter }), "muted") : "") +
          (tr.hidden ? ui.tag(t("trophy.hidden"), "violet", "eye-off") : "") +
          (tr.missableId ? ui.tag(t("trophy.maybeMissable"), "amber", "alert") : "") + (tr.unconfirmed ? ui.tag(t("trophy.unconfirmed"), "amber", "help") : "") + "</span></div></li>";
    }).join("");

    var roadmap = '<section class="panel roadmap" aria-labelledby="trophy-roadmap-h"><h2 class="mx-sub" id="trophy-roadmap-h">' + icon("route", 16) + "<span>" + esc(t("trophy.roadmapTitle")) + "</span></h2>" +
      '<p class="roadmap__summary">' + esc(D.tx(T, "summary")) + '</p><ol class="deflist deflist--numbered">' +
      D.tx(T, "roadmap").map(function (step) { return "<li>" + esc(step) + "</li>"; }).join("") + "</ol></section>";
    return '<div class="stack">' + (f === "all" ? roadmap : "") + '<div class="toolbar">' +
      ui.segmented("trophy", [{ value: "all", label: t("common.all") }, { value: "open", label: t("trophy.filter.open") }, { value: "story", label: t("trophy.filter.story") }, { value: "side", label: t("trophy.filter.side") }, { value: "activity", label: t("trophy.filter.activity") }], f, "trophy-filter", t("trophy.filterLabel")) +
      ui.revealAllToggle() + '<span class="toolbar__meta">' + esc(t("trophy.meta", { n: stats.done, total: stats.total })) + "</span></div>" +
      '<div class="panel">' + (rows ? '<ul class="list">' + rows + "</ul>" : ui.empty("ok", t("trophy.emptyTitle"), t("trophy.emptyText"))) + "</div>" +
      '<p class="footnote">' + esc(t("trophy.footnote")) + " " + esc(t("common.sources")) + " " + ui.sourceLinks(T.sources) + "</p></div>";
  }

  /* ---------- Strangers & Freaks ---------- */

  function strangers(st) {
    var S = D.raw.sideContent;
    var counting = S.strands.filter(function (s) { return s.counts !== "no"; });
    var countingDone = counting.filter(function (s) { return D.strandStats(st, s).complete; }).length;
    var lang = st.settings.titleLang;

    var cards = S.strands.map(function (s) {
      var stats = D.strandStats(st, s);
      var c = STRAND_COUNT[s.counts];
      var locked = s.chapters.every(function (n) { return D.isChapterLocked(st, n); });
      var head = '<div class="strand__head"><h2>' + esc(s.giver) + "</h2>" + ui.tag(D.chapterRange(s.chapters), "muted") + ui.tag(t(c[0]), c[1]) +
        (s.edition === "ultimate" ? ui.tag(t("strand.ultimate"), "violet", "crown") : "") + '<span class="strand__count">' + stats.done + "/" + stats.total + "</span></div>";
      if (locked) return '<section class="panel strand">' + head + '<p class="muted">' + esc(t("strand.locked")) + "</p></section>";
      var missions = s.missions.map(function (m) {
        var done = D.isSideDone(st, m.id);
        var ti = D.titles(m.missionId ? D.missionById[m.missionId] : m, lang);
        var name = ti.primary;
        var alt = m.missionId ? "" : ti.secondary || "";
        var note = D.tx(m, "note");
        return '<li class="row row--compact' + (done ? " is-done" : "") + '">' + ui.check(done, "toggle-side", m.id, done ? t("common.doneLabel", { name: name }) : name) +
          '<div class="row__main"><span class="row__title">' + (m.missionId ? '<a class="link link--quiet" href="' + ui.missionHref(m.missionId) + '" title="' + esc(t("strand.openInStory")) + '">' + esc(name) + "</a>" : esc(name)) + "</span>" +
          (alt ? '<span class="row__text muted">' + esc(alt) + "</span>" : "") +
          (note ? '<span class="row__text">' + esc(note) + "</span>" : "") + "</div></li>";
      }).join("");
      var meta = [];
      var start = D.tx(s, "start"), reward = D.tx(s, "reward");
      if (s.character) meta.push([t("strand.onlyAs"), esc(D.PROTAGONIST_LABEL[s.character])]);
      if (start) meta.push([t("strand.start"), esc(start)]);
      if (reward) meta.push([t("strand.reward"), esc(reward)]);
      if (s.trophyId) meta.push([t("strand.trophy"), esc(D.trophyById[s.trophyId].name)]);
      return '<section class="panel strand' + (stats.complete ? " is-done" : "") + '">' + head +
        ui.progress(stats.done, stats.total, s.giver, stats.complete ? "teal" : null) +
        (meta.length ? '<dl class="facts facts--compact">' + meta.map(function (x) { return "<dt>" + esc(x[0]) + "</dt><dd>" + x[1] + "</dd>"; }).join("") + "</dl>" : "") +
        D.tx(s, "notes").map(function (n) { return '<p class="strand__note">' + esc(n) + "</p>"; }).join("") +
        '<ul class="list list--compact">' + missions + "</ul></section>";
    }).join("");

    return '<div class="stack">' +
      ui.callout("info", t("strand.calloutTitle", { n: countingDone, total: 8 }), esc(D.tx(S, "trophyNote"))) +
      '<div class="strands">' + cards + "</div>" +
      '<p class="footnote">' + esc(t("strand.footnote")) + " " + esc(t("common.sources")) + " " + ui.sourceLinks(G6C.i18n.locale() === "de" ? S.sources.concat(["fansites4"]) : S.sources) + "</p></div>";
  }

  G6C.views.completion = {
    get title() { return t("nav.completion"); },
    render: function (params) {
      var st = G6C.store.get();
      var tab = ["checklist", "trophies", "strangers"].indexOf(params[0]) >= 0 ? params[0] : st.ui.completionTab;
      if (st.ui.completionTab !== tab) G6C.store.setUi({ completionTab: tab }, { silent: true });
      var comp = D.completionStats(st), tro = D.trophyStats(st);
      var sDone = D.raw.sideContent.strands.filter(function (s) { return D.strandStats(st, s).complete; }).length;

      var tabs = [
        ["checklist", t("completion.tab.checklist"), comp.done + "/" + comp.total, "checklist"],
        ["trophies", t("completion.tab.trophies"), tro.done + "/" + tro.total, "completion"],
        ["strangers", t("completion.tab.strangers"), sDone + "/" + D.raw.sideContent.strands.length, "users"]
      ].map(function (x) {
        return '<a class="subtab" href="' + G6C.router.href("completion", x[0]) + '"' + (tab === x[0] ? ' aria-current="page"' : "") + ">" + icon(x[3], 16) + "<span>" + esc(x[1]) + '</span><span class="subtab__count">' + x[2] + "</span></a>";
      }).join("");

      var body = tab === "trophies" ? trophies(st) : tab === "strangers" ? strangers(st) : checklist(st);
      return '<div class="page page--completion"><header class="page__head"><div><h1 class="page__title">' + esc(t("nav.completion")) + "</h1>" +
        '<p class="page__lede">' + esc(t("completion.lede")) + "</p></div></header>" +
        '<nav class="subtabs" aria-label="' + esc(t("completion.tabsLabel")) + '">' + tabs + "</nav>" + body + "</div>";
    }
  };
})(window.G6C);
