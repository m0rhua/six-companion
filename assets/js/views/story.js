/**
 * View: Story.
 * Every mission of a chapter in play order. Main missions are numbered
 * (1–92). A click opens the details next to the list (desktop) or as a
 * page of its own (phone).
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;

  function isGerman() { return G6C.i18n.locale() === "de"; }
  function isBase() { return G6C.i18n.locale() === G6C.i18n.BASE; }

  function visible(st, m) {
    var f = st.ui.missionFilter;
    if (m.type === "step" && !st.settings.showSteps) return false;
    if (f === "main" && m.type !== "main") return false;
    if (f === "optional" && m.type === "main") return false;
    if (st.ui.onlyOpen && (st.missions[m.id] || D.lostBy(st, m.id))) return false;
    return true;
  }

  function matches(m, q) {
    if (!q) return true;
    var text = G6C.utils.normalize([m.nameDe, m.nameDeAlt, m.nameEn, m.mapLabelEn, m.goalEn, m.goalDe, m.questline].join(" "));
    return q.split(" ").every(function (w) { return text.indexOf(w) >= 0; });
  }

  /** Status icons (point of no return, finale, choice, time limit). */
  function rowIcons(m, ch) {
    var out = [];
    function ri(cls, name, label) { out.push('<span class="ri' + cls + '" title="' + esc(label) + '">' + icon(name, 14, label) + "</span>"); }
    if (m.id === ch.pointOfNoReturn) ri(" ri--danger", "flag", t("common.ponr"));
    if (m.id === ch.finale && m.id !== ch.pointOfNoReturn) ri("", "milestone", t("hero.finale"));
    if (m.flags.indexOf("choice") >= 0) ri(" ri--warn", "choice", t("hero.choice"));
    if (m.flags.indexOf("timed") >= 0) ri(" ri--warn", "timed", t("kind.timed"));
    return out.join("");
  }

  /** Number of open missables – the right-most icon of the group, right before the arrow. */
  function rowCount(st, m) {
    var open = st.missions[m.id] ? 0 : D.dueAt(st, m.id).length;
    var label = t("story.openMissables", { n: open });
    return open ? '<span class="ri ri--count" title="' + esc(label) + '">' + icon("missables", 13) + "<b>" + open + '</b><span class="sr-only"> ' + esc(label) + "</span></span>" : "";
  }

  function row(st, m, ch, selectedId) {
    var done = !!st.missions[m.id];
    var lost = !done && D.lostBy(st, m.id);
    var ti = D.titles(m, st.settings.titleLang);
    var no = D.mainNumber[m.id];
    var href = G6C.router.href("story", m.chapter, m.id);
    var cls = "mrow mrow--" + m.type + (done ? " is-done" : "") + (lost ? " is-lost" : "") + (m.id === selectedId ? " is-selected" : "");
    return '<li class="' + cls + '" data-nav-row data-id="' + esc(m.id) + '">' +
      ui.check(done, "toggle-mission", m.id, done ? t("common.doneLabel", { name: ti.primary }) : ti.primary) +
      '<a class="mrow__link" href="' + href + '"' + (m.id === selectedId ? ' aria-current="true"' : "") + ' data-fkey="open:' + esc(m.id) + '">' +
        '<span class="mrow__no">' + (no || "") + "</span>" +
        '<span class="mrow__text"><span class="mrow__title">' + esc(ti.primary) + "</span>" +
          (m.type !== "main" || ti.secondary ? '<span class="mrow__sub">' + (m.type !== "main" ? ui.marker(m) : "") + (lost ? ui.tag(t("missable.lost"), "muted", "lock") : "") + (ti.secondary ? "<span>" + esc(ti.secondary) + "</span>" : "") + "</span>" : "") + "</span>" +
        '<span class="mrow__icons">' + rowIcons(m, ch) + rowCount(st, m) + "</span>" +
        icon("chevron-right", 16) +
      "</a></li>";
  }

  function divider(kind, text) {
    return '<li class="mdivider mdivider--' + kind + '">' + icon(kind === "ponr" ? "flag" : "alert", 14) + "<span>" + esc(text) + "</span></li>";
  }

  function chapterList(st, c, selectedId, q) {
    var rows = [];
    D.missionsByChapter[c.number].forEach(function (m) {
      if (!visible(st, m) || !matches(m, q)) return;
      if (!q && m.id === c.earlyWarning) rows.push(divider("warn", t("story.earlyWarning")));
      if (!q && m.id === c.pointOfNoReturn) rows.push(divider("ponr", t("story.ponrDivider", { role: D.tx(D.roleById["pre-" + c.number], "title") })));
      rows.push(row(st, m, c, selectedId));
    });
    return rows;
  }

  function lockedPanel(c) {
    return '<div class="panel">' + ui.empty("lock", t("story.lockedTitle", { n: c.number }), t("story.lockedText"),
      ui.button({ label: t("common.showAnyway"), icon: "unlock", kind: "ghost", action: "reveal-chapter", data: { id: c.number } })) + "</div>";
  }

  /* ---------- Details ---------- */

  function missableBlock(title, list, st) {
    if (!list.length) return "";
    return '<section class="detail__section"><h3>' + esc(title) + '</h3><ul class="list list--compact">' + list.map(function (x) { return ui.missableRow(x, st, { sources: false }); }).join("") + "</ul></section>";
  }

  function detail(st, m) {
    var ch = D.chapterByNo[m.chapter];
    var ti = D.titles(m, st.settings.titleLang);
    var done = !!st.missions[m.id];
    var list = D.missionsByChapter[m.chapter].filter(function (x) { return visible(st, x) || x.id === m.id; });
    var idx = list.indexOf(m);
    var prev = list[idx - 1], next = list[idx + 1];
    var preRole = D.tx(D.roleById["pre-" + ch.number], "title");

    var related = D.relatedByMission[m.id] || [];
    var inMission = related.filter(function (x) { return x.missionId === m.id && x.deadlineMissionId !== m.id; });
    var deadline = related.filter(function (x) { return x.deadlineMissionId === m.id; });
    var other = related.filter(function (x) { return inMission.indexOf(x) < 0 && deadline.indexOf(x) < 0; });
    var finds = D.raw.finds.items.filter(function (f) { return f.missionId === m.id && !f.missableId; });

    var facts = [];
    var no = D.mainNumber[m.id];
    facts.push([t("story.fact.type"), ui.marker(m) + (no ? '<span class="muted">' + esc(t("story.missionOf", { n: no, total: D.raw.meta.game.mainMissions })) + "</span>" : "")]);
    if (m.protagonist) facts.push([t("story.fact.playable"), esc(D.PROTAGONIST_LABEL[m.protagonist])]);
    var goal = D.goal(m);
    if (goal) facts.push([t("story.fact.goal"), esc(goal) + (!isBase() && m.mapLabelEn && goal !== m.mapLabelEn ? ' <span class="muted">(' + esc(m.mapLabelEn) + ")</span>" : "")]);
    if (m.questline) facts.push([t("story.fact.questline"), esc(m.questline)]);
    if (isGerman() && m.nameDeAlt) facts.push([t("story.fact.alsoKnown"), esc(m.nameDeAlt) + ' <span class="muted">(GIGA)</span>']);
    if (isGerman() && m.nameDe && m.nameDeConfidence === "single") facts.push([t("story.fact.localTitle"), '<span class="muted">' + esc(t("story.fact.singleSource")) + "</span>"]);

    var flags = [];
    if (m.id === ch.pointOfNoReturn) flags.push(ui.callout("danger", t("common.ponr"), esc(t("story.ponrCallout", { role: preRole }))));
    else if (m.id === ch.earlyWarning) flags.push(ui.callout("warn", t("story.earlyTitle"), esc(t("story.earlyText"))));
    var lost = !done && D.lostBy(st, m.id);
    if (lost) flags.push(ui.callout("info", t("missable.lost"), esc(ui.effectReason(lost)), "lock"));
    var decisions = D.decisionsByMission[m.id] || [];
    var decisionHtml = decisions.length ? '<section class="detail__section"><h3>' + esc(t("story.choices", { n: decisions.length })) + '</h3><ul class="list list--compact">' +
      decisions.map(function (d) { return ui.decisionRow(d, st, { sources: false, showMission: false }); }).join("") + "</ul></section>" : "";
    var codes = D.codesByMission[m.id] || [];
    var codeHtml = codes.length ? '<section class="detail__section"><h3>' + esc(t("story.codes")) + '</h3><ul class="code-list">' + codes.map(function (c) {
      var note = D.tx(c, "note");
      return '<li><span class="code-chip" translate="no">' + esc(c.code) + '</span><span class="code-list__text"><strong>' + esc(D.tx(c, "title")) + "</strong>" + (note ? " " + esc(note) : "") + "</span></li>";
    }).join("") + '</ul><a class="link code-list__all" href="' + G6C.router.href("finds", "codes") + '">' + esc(t("story.allCodes")) + "</a></section>" : "";

    var calls = D.phoneByMission[m.id] || [];
    var phoneHtml = calls.length ? '<section class="detail__section"><h3>' + esc(t("story.phone")) + '</h3><ul class="phone-list">' + calls.map(function (p) {
      return "<li>" + icon(D.PHONE_CHANNEL_ICON[p.channel], 14) + '<span class="phone-list__text"><strong>' + esc(p.from) + " · " + esc(D.tx(p, "title")) + "</strong> " + ui.richText(D.tx(p, "do")) + "</span></li>";
    }).join("") + '</ul><a class="link code-list__all" href="' + G6C.router.href("finds", "phone") + '">' + esc(t("story.allPhone")) + "</a></section>" : "";

    var advice = done ? "" : (function () {
      var a = D.saveAdviceFor(st, m), tg = a.target, role = D.tx(tg.role, "title");
      if (a.kind === "chained") {
        return '<section class="detail__section"><h3>' + esc(t("story.saving")) + '</h3><div class="inline-advice">' + icon("lock", 16) + "<span>" +
          esc(t(tg.position ? "story.chainedPos" : "story.chained", { mission: D.missionTitle(a.ponr.id), role: role, n: tg.position })) + "</span></div></section>";
      }
      var txt = tg.mode === "new" ? t("story.adviceNew", { role: role }) : t("story.adviceOverwrite", { role: role, n: tg.position });
      return '<section class="detail__section"><h3>' + esc(t("advice.head")) + '</h3><div class="inline-advice">' + icon("saves", 16) + "<span>" + esc(txt) + "</span>" +
        ui.button({ label: t("advice.saved"), icon: "check", size: "sm", kind: "ghost", action: "record-save", data: { id: tg.role.id } }) + "</div></section>";
    })();

    var noteList = D.tx(m, "notes");
    var notes = noteList.length ? '<section class="detail__section"><h3>' + esc(t("story.notes")) + '</h3><ul class="bullets">' + noteList.map(function (n, i) { return "<li>" + ui.spoiler(esc(n), "note:" + m.id + ":" + i) + "</li>"; }).join("") + "</ul></section>" : "";
    var unlockList = D.tx(m, "unlocks");
    var unlocks = unlockList.length ? '<section class="detail__section"><h3>' + esc(t("story.unlocks")) + '</h3><div class="tags">' + unlockList.map(function (u) { return ui.tag(u, "muted", "unlock"); }).join("") + "</div></section>" : "";
    var findHtml = finds.length ? '<section class="detail__section"><h3>' + esc(t("progress.finds")) + '</h3><ul class="list list--compact">' + finds.map(function (f) {
      return '<li class="row"><span class="row__icon">' + icon(D.FIND_KIND_ICON[f.kind], 16) + '</span><div class="row__main"><a class="row__title link" href="' + G6C.router.href("finds", f.kind) + '">' + esc(D.tx(f, "title")) + '</a><span class="row__text">' + esc(D.tx(f, "how")) + "</span></div></li>";
    }).join("") + "</ul></section>" : "";

    return '<article class="detail" aria-labelledby="detail-title">' +
      '<div class="detail__bar">' +
        ui.button({ label: t("story.backToList"), icon: "back", kind: "quiet", size: "sm", href: G6C.router.href("story", m.chapter), cls: "detail__back" }) +
        '<div class="detail__nav">' +
          (prev ? ui.button({ label: t("story.prevMission"), icon: "chevron-left", kind: "quiet", size: "sm", iconOnly: true, href: G6C.router.href("story", m.chapter, prev.id) }) : "") +
          (next ? ui.button({ label: t("story.nextMission"), icon: "chevron-right", kind: "quiet", size: "sm", iconOnly: true, href: G6C.router.href("story", m.chapter, next.id) }) : "") +
        "</div></div>" +
      '<header class="detail__head"><h2 class="detail__title" id="detail-title" tabindex="-1">' + esc(ti.primary) + "</h2>" +
        (ti.secondary ? '<p class="detail__sub">' + esc(ti.secondary) + "</p>" : "") +
        '<div class="detail__actions">' + ui.button({ label: t(done ? "story.done" : "story.markDone"), icon: done ? "ok" : "check", kind: done ? "done" : "primary", action: "toggle-mission", data: { id: m.id }, pressed: done ? "true" : "false", fkey: "detail-done" }) + "</div>" +
      "</header>" +
      flags.join("") +
      '<dl class="facts">' + facts.map(function (f) { return "<dt>" + esc(f[0]) + "</dt><dd>" + f[1] + "</dd>"; }).join("") + "</dl>" +
      advice + decisionHtml + codeHtml + phoneHtml +
      missableBlock(t("story.beforeThis"), deadline, st) +
      missableBlock(t("story.inThis"), inMission, st) +
      missableBlock(t("story.related"), other, st) +
      findHtml + notes + unlocks +
      '<footer class="detail__foot">' + esc(t("common.sources")) + " " + ui.sourceLinks(m.sources) + "</footer>" +
      "</article>";
  }

  G6C.views.story = {
    get title() { return t("nav.story"); },

    render: function (params) {
      var st = G6C.store.get();
      var chNo = Number(params[0]) || st.ui.chapter || D.currentChapter(st).number;
      if (!D.chapterByNo[chNo]) chNo = 1;
      if (st.ui.chapter !== chNo) G6C.store.setUi({ chapter: chNo }, { silent: true });
      var c = D.chapterByNo[chNo];
      var selected = params[1] && D.missionById[params[1]] && D.missionById[params[1]].chapter === chNo ? D.missionById[params[1]] : null;
      var q = G6C.utils.normalize(G6C.session.storySearch);
      var locked = D.isChapterLocked(st, chNo);

      var tabs = D.raw.chapters.map(function (x) {
        var s = D.chapterStats(st, x.number), lk = D.isChapterLocked(st, x.number);
        return '<a class="ctab' + (s.complete ? " is-done" : "") + '" href="' + G6C.router.href("story", x.number) + '"' + (x.number === chNo ? ' aria-current="page"' : "") + ">" +
          '<span class="ctab__no">' + x.number + "</span>" +
          '<span class="ctab__text"><span class="ctab__name">' + (lk ? esc(t("common.hidden")) : esc(x.region)) + '</span><span class="ctab__count">' + esc(t("common.nOfTotal", { n: s.mainDone, total: s.main })) + "</span></span>" +
          '<span class="ctab__bar" style="--p:' + G6C.utils.percent(s.mainDone, s.main) + '%"></span></a>';
      }).join("");

      var toolbar = '<div class="toolbar">' +
        '<label class="search"><span class="sr-only">' + esc(t("story.searchLabel")) + "</span>" + icon("search", 16) +
          '<input class="input search__input" type="search" data-input="story-search" data-fkey="story-search" placeholder="' + esc(t("story.searchPlaceholder")) + '" value="' + esc(G6C.session.storySearch) + '"></label>' +
        ui.segmented("filter", [{ value: "all", label: t("common.all") }, { value: "main", label: t("story.filterMain") }, { value: "optional", label: t("type.optional") }], st.ui.missionFilter, "mission-filter", t("story.filterLabel")) +
        ui.toggle(t("common.onlyOpen"), st.ui.onlyOpen, "only-open") +
        ui.toggle(t("story.steps"), st.settings.showSteps, "show-steps") +
        "</div>";

      var listHtml;
      if (q) {
        var groups = D.raw.chapters.filter(function (x) { return !D.isChapterLocked(st, x.number); }).map(function (x) {
          var r = chapterList(st, x, selected && selected.id, q);
          return r.length ? '<li class="mgroup">' + esc(t("common.chapterRegion", { n: x.number, region: x.region })) + "</li>" + r.join("") : "";
        }).join("");
        listHtml = groups ? '<ol class="mlist">' + groups + "</ol>" : '<div class="panel">' + ui.empty("search", t("story.noResults"), t("story.noResultsHint"), ui.button({ label: t("common.clearSearch"), kind: "ghost", action: "clear-search", data: { id: "story" } })) + "</div>";
      } else if (locked) {
        listHtml = lockedPanel(c);
      } else {
        var rows = chapterList(st, c, selected && selected.id, "");
        listHtml = rows.length ? '<ol class="mlist" aria-label="' + esc(t("story.listLabel", { n: c.number })) + '">' + rows.join("") + "</ol>" :
          '<div class="panel">' + ui.empty("ok", t("story.allDone"), t("story.allDoneText"), ui.button({ label: t("common.showAll"), kind: "ghost", action: "only-open" })) + "</div>";
      }

      var s = D.chapterStats(st, chNo);
      var head = '<header class="page__head"><div><h1 class="page__title">' + esc(t("nav.story")) + "</h1>" +
        '<p class="page__lede">' + esc(t("common.chapterN", { n: c.number }) + (locked ? "" : ", " + c.region + ": " + D.tx(c, "focus"))) + "</p></div>" +
        '<p class="page__meta">' + esc(t("story.meta", { main: s.mainDone, mainTotal: s.main, opt: s.optionalDone, optTotal: s.optional })) + "</p></header>";

      var legendSw = ["main", "optional", "step", "timed", "book"];
      var legend = '<details class="disclosure disclosure--quiet"' + (G6C.session.openSections.legend ? " open" : "") + ' data-section="legend"><summary>' + icon("chevron-down", 16) + "<span>" + esc(t("story.legend")) + "</span></summary>" +
        '<ul class="facts-grid">' + D.raw.facts.mapLegend.map(function (l, i) {
          return '<li class="fact fact--legend"><span class="swatch swatch--' + legendSw[i] + '" aria-hidden="true">' + (i === 3 ? icon("timed", 14) : i === 4 ? icon("knowledge", 14) : "") + "</span><div><strong>" + esc(D.tx(l, "title")) + "</strong><p>" + esc(D.tx(l, "text")) + "</p></div></li>";
        }).join("") + "</ul></details>";

      return '<div class="page page--story' + (selected ? " has-detail" : "") + '">' + head +
        '<nav class="ctabs" aria-label="' + esc(t("story.chaptersLabel")) + '">' + tabs + "</nav>" + toolbar +
        '<div class="split"><div class="split__list">' + listHtml + "</div>" +
        '<div class="split__detail">' + (selected && !locked ? detail(st, selected) : '<div class="detail detail--empty">' + ui.empty("story", t("story.pickTitle"), t("story.pickText")) + "</div>") + "</div>" +
        "</div>" + legend + "</div>";
    }
  };
})(window.G6C);
