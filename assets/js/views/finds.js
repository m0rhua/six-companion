/**
 * View: Finds – unique weapons, hidden vehicles, secrets.
 * Finds with a deadline are linked to the matching missable: checking one off counts for both.
 * If only the deadline hangs on a missable (deadlineMissableId), the row just shows it.
 * Lists are grouped by chapter, with open deadlines on top. The Codes tab is a reference list
 * (no checkmarks): every fixed code once, linked to its mission or find.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;

  function matches(f, q) {
    if (!q) return true;
    var text = G6C.utils.normalize([f.titleEn, f.titleDe, f.whereEn, f.whereDe, f.howEn, f.howDe, f.areaEn, f.areaDe, f.rewardEn, f.rewardDe].join(" "));
    return q.split(" ").every(function (w) { return text.indexOf(w) >= 0; });
  }

  function row(st, f) {
    var done = D.isFindDone(st, f);
    var lost = !done && D.lostBy(st, f.id);
    var xid = f.missableId || f.deadlineMissableId;
    var x = xid && D.missableById[xid];
    if (x && D.isMoot(st, x.id) && !D.isMissableDone(st, x.id)) x = null; // deadline made moot by a choice
    var missed = x && D.isMissed(st, x.id);
    var hide = f.spoiler && st.settings.spoiler !== "off";
    var title = D.tx(f, "title"), reward = D.tx(f, "reward"), pick = D.tx(f, "pick");
    var meta = [];
    meta.push('<span class="row__chapter">' + esc(t("finds.fromChapter", { n: f.fromChapter > 1 ? f.fromChapter : 1 })) + "</span>");
    if (lost) meta.push(ui.tag(t("missable.lost"), "muted", "lock"));
    else if (x && !D.isCleared(x)) meta.push(ui.tag(ui.deadline(x), missed ? "red" : "amber", "flag"));
    if (missed && !lost) meta.push(ui.tag(t("missable.missed"), "red", "missed"));
    if (f.strandId) meta.push(ui.tag(D.strandById[f.strandId].giver, "muted", "users"));
    if (f.character) meta.push(ui.tag(t("finds.onlyAs", { who: D.PROTAGONIST_LABEL[f.character] }), "muted", "user"));
    if (f.edition === "ultimate") meta.push(ui.tag("Ultimate Edition", "violet", "crown"));
    meta.push(ui.confidence(f.confidence));
    var body = '<span class="row__where">' + icon("pin", 13) + esc(D.tx(f, "where")) + "</span>" +
      (f.mapUrl ? '<a class="row__map link" href="' + esc(f.mapUrl) + '" target="_blank" rel="noopener noreferrer">' + icon("external", 12) + "<span>" + esc(t("finds.showOnMap")) + "</span></a>" : "") +
      '<span class="row__text">' + esc(D.tx(f, "how")) + "</span>" +
      (reward ? '<span class="row__reward">' + icon("gift", 13) + esc(reward) + "</span>" : "") +
      (f.pickFor ? '<span class="row__pick">' + icon("user", 13) + "<span><strong>" + esc(t("finds.pickFor", { who: D.PICK_LABEL[f.pickFor] })) + "</strong>" + (pick ? " " + esc(pick) : "") + "</span></span>" : "") +
      (lost ? '<span class="row__update">' + esc(ui.effectReason(lost)) + "</span>" : "");
    return '<li class="row row--find' + (done ? " is-done" : "") + (missed && !lost ? " is-missed" : "") + (lost ? " is-cleared" : "") + '">' +
      ui.check(done, "toggle-find", f.id, done ? t("finds.foundLabel", { name: title }) : title) +
      '<div class="row__main"><span class="row__title">' + (hide && !G6C.session.revealed["find:" + f.id] && !G6C.session.revealAll ? esc(t("finds.hidden")) : esc(title)) + "</span>" +
      (hide ? ui.spoiler(body, "find:" + f.id, true) : body) +
      '<span class="row__meta">' + meta.join("") + ui.sourceLinks(f.sources) + "</span></div></li>";
  }

  /** Boosts: who takes which one – one health, stamina and focus boost per character (from pickFor in the data). */
  function boostPlan(st) {
    var items = (D.findsByKind.boost || []).filter(function (f) { return f.pickFor && !D.isChapterLocked(st, f.fromChapter); });
    var cols = ["jason", "lucia", "both", "either"].map(function (who) {
      var list = items.filter(function (f) { return f.pickFor === who; });
      if (!list.length) return "";
      return '<div class="plan__col"><h3 class="plan__who">' + esc(D.PICK_LABEL[who]) + '</h3><ul class="plan__list">' + list.map(function (f) {
        var done = D.isFindDone(st, f);
        var hide = f.spoiler && st.settings.spoiler !== "off" && !G6C.session.revealed["find:" + f.id] && !G6C.session.revealAll;
        return "<li" + (done ? ' class="is-done"' : "") + ">" + icon(done ? "check" : "dot", 12) + '<span class="plan__name">' + esc(hide ? t("finds.hidden") : D.tx(f, "title")) + "</span>" +
          '<span class="plan__stats">' + esc((f.stats || []).map(function (s) { return D.STAT_LABEL[s]; }).join(" · ")) +
          (f.confidence !== "confirmed" ? ' · <span class="plan__conf">' + esc(D.CONFIDENCE_LABEL[f.confidence]) + "</span>" : "") + "</span></li>";
      }).join("") + "</ul></div>";
    }).join("");
    if (!cols) return "";
    return '<section class="panel plan" aria-labelledby="boost-plan-h"><h2 class="mx-sub" id="boost-plan-h">' + icon("users", 16) + "<span>" + esc(t("finds.planTitle")) + "</span></h2>" +
      '<div class="plan__cols">' + cols + '</div><p class="plan__note">' + esc(t("finds.planNote")) + "</p></section>";
  }

  /** Rows grouped under chapter headings; key "due" first, key 0 (no chapter) last. */
  function groupedList(items, keyOf, rowOf) {
    var keys = [], byKey = {};
    items.forEach(function (it) {
      var k = keyOf(it);
      if (!byKey[k]) { byKey[k] = []; keys.push(k); }
      byKey[k].push(it);
    });
    keys.sort(function (a, b) { return (a === "due" ? -1 : a || 99) - (b === "due" ? -1 : b || 99); });
    return keys.map(function (k) {
      var c = D.chapterByNo[k];
      var label = k === "due" ? t("finds.groupDue") : c ? t("common.chapterRegion", { n: c.number, region: c.region }) : t("finds.groupAny");
      return groupSection(k === "due" ? "flag" : "milestone", label, byKey[k].map(rowOf).join(""));
    }).join("");
  }

  function groupSection(iconName, label, rowsHtml) {
    return '<section class="stack finds-group"><h2 class="mx-sub finds-group__head">' + icon(iconName, 16) + "<span>" + esc(label) + "</span></h2>" +
      '<div class="panel"><ul class="list">' + rowsHtml + "</ul></div></section>";
  }

  /** Link from a reference row (code, yard sale) to its find. */
  function findLink(f) {
    return '<a class="row__deadline link" href="' + G6C.router.href("finds", f.kind) + '">' + icon(D.FIND_KIND_ICON[f.kind], 12) + "<span>" +
      esc(t("finds.codeFind", { kind: D.FIND_KIND_LABEL[f.kind], name: D.tx(f, "title") })) + "</span></a>";
  }

  function codeMatches(c, q) {
    if (!q) return true;
    var text = G6C.utils.normalize([c.code, c.titleEn, c.titleDe, c.whereEn, c.whereDe, c.noteEn, c.noteDe].join(" "));
    return q.split(" ").every(function (w) { return text.indexOf(w) >= 0; });
  }

  function codeRow(st, c) {
    var f = c.findId && D.findById[c.findId];
    var x = c.missableId && D.missableById[c.missableId];
    var meta = [ui.tag(D.CODE_TYPE_LABEL[c.type], "muted", "key")];
    if (c.missionId) meta.push('<span class="row__deadline">' + icon("story", 12) + "<span>" + G6C.i18n.html("choice.inMission", { mission: ui.missionLink(c.missionId) }) + "</span></span>");
    if (f) meta.push(findLink(f));
    if (x && !D.isCleared(x) && !D.isMissableDone(st, x.id)) meta.push(ui.tag(ui.deadline(x), D.isMissed(st, x.id) ? "red" : "amber", "flag"));
    meta.push(ui.confidence(c.confidence));
    var note = D.tx(c, "note");
    return '<li class="row row--code"><span class="code-chip" translate="no">' + esc(c.code) + "</span>" +
      '<div class="row__main"><span class="row__title">' + esc(D.tx(c, "title")) + "</span>" +
      '<span class="row__where">' + icon("pin", 13) + esc(D.tx(c, "where")) + "</span>" +
      (c.mapUrl ? '<a class="row__map link" href="' + esc(c.mapUrl) + '" target="_blank" rel="noopener noreferrer">' + icon("external", 12) + "<span>" + esc(t("finds.showOnMap")) + "</span></a>" : "") +
      (note ? '<span class="row__text">' + esc(note) + "</span>" : "") +
      '<span class="row__meta">' + meta.join("") + ui.sourceLinks(c.sources) + "</span></div></li>";
  }

  function phoneMatches(p, q) {
    if (!q) return true;
    var text = G6C.utils.normalize([p.from, p.titleEn, p.titleDe, p.doEn, p.doDe].join(" "));
    return q.split(" ").every(function (w) { return text.indexOf(w) >= 0; });
  }

  function phoneRow(st, p) {
    var f = p.findId && D.findById[p.findId];
    var x = p.missableId && D.missableById[p.missableId];
    var s = p.strandId && D.strandById[p.strandId];
    var meta = [ui.tag(D.PHONE_CHANNEL_LABEL[p.channel], "muted", D.PHONE_CHANNEL_ICON[p.channel])];
    if (p.afterMissionId) meta.push('<span class="row__deadline">' + icon("story", 12) + "<span>" + G6C.i18n.html("phone.after", { mission: ui.missionLink(p.afterMissionId) }) + "</span></span>");
    if (x && !D.isCleared(x) && !D.isMissableDone(st, x.id)) meta.push(ui.tag(ui.deadline(x), D.isMissed(st, x.id) ? "red" : "amber", "flag"));
    if (f) meta.push(findLink(f));
    if (s) meta.push(ui.tag(s.giver, "muted", "users"));
    meta.push(ui.confidence(p.confidence));
    return '<li class="row row--phone"><span class="row__icon">' + icon(D.PHONE_CHANNEL_ICON[p.channel], 18) + "</span>" +
      '<div class="row__main"><span class="row__title">' + esc(p.from) + " · " + esc(D.tx(p, "title")) + "</span>" +
      '<span class="row__text">' + ui.richText(D.tx(p, "do")) + "</span>" +
      '<span class="row__meta">' + meta.join("") + ui.sourceLinks(p.sources) + "</span></div></li>";
  }

  function marketMatches(m, q) {
    if (!q) return true;
    var text = G6C.utils.normalize([m.titleEn, m.titleDe, m.whereEn, m.whereDe, m.itemsEn, m.itemsDe, m.noteEn, m.noteDe].join(" "));
    return q.split(" ").every(function (w) { return text.indexOf(w) >= 0; });
  }

  function marketRow(st, m) {
    var f = m.findId && D.findById[m.findId];
    var x = m.missableId && D.missableById[m.missableId];
    var meta = [];
    if (m.chapter) meta.push('<span class="row__chapter">' + esc(t("finds.fromChapter", { n: m.chapter })) + "</span>");
    if (x && !D.isCleared(x) && !D.isMissableDone(st, x.id)) meta.push(ui.tag(ui.deadline(x), D.isMissed(st, x.id) ? "red" : "amber", "flag"));
    if (f) meta.push(findLink(f));
    meta.push(ui.confidence(m.confidence));
    var note = D.tx(m, "note");
    return '<li class="row row--market"><div class="row__main"><span class="row__title">' + esc(D.tx(m, "title")) + "</span>" +
      '<span class="row__where">' + icon("pin", 13) + esc(D.tx(m, "where")) + "</span>" +
      (m.mapUrl ? '<a class="row__map link" href="' + esc(m.mapUrl) + '" target="_blank" rel="noopener noreferrer">' + icon("external", 12) + "<span>" + esc(t("finds.showOnMap")) + "</span></a>" : "") +
      '<span class="row__reward">' + icon("shirt", 13) + "<span>" + esc(t("finds.forSale", { items: D.tx(m, "items") })) + "</span></span>" +
      (note ? '<span class="row__text">' + esc(note) + "</span>" : "") +
      '<span class="row__meta">' + meta.join("") + ui.sourceLinks(m.sources) + "</span></div></li>";
  }

  G6C.views.finds = {
    get title() { return t("nav.finds"); },
    render: function (params) {
      var st = G6C.store.get();
      var kind = (D.findsByKind[params[0]] || D.FIND_REFS[params[0]]) ? params[0] : st.ui.findsKind;
      if (st.ui.findsKind !== kind) G6C.store.setUi({ findsKind: kind }, { silent: true });
      var K = D.raw.finds.kinds;
      var meta = K.filter(function (k) { return k.id === kind; })[0];
      var q = G6C.utils.normalize(G6C.session.findsSearch);
      var codes = D.raw.finds.codes || [];
      var codesOpen = codes.filter(function (c) { return !c.chapter || !D.isChapterLocked(st, c.chapter); });
      var markets = D.raw.finds.markets || [];
      var marketsOpen = markets.filter(function (m) { return !m.chapter || !D.isChapterLocked(st, m.chapter); });
      var phone = D.raw.finds.phone || [];
      var phoneOpen = phone.filter(function (p) { return !D.isChapterLocked(st, p.chapter); });
      var all = D.findsByKind[kind] || [];
      var list = all.filter(function (f) {
        if (D.isChapterLocked(st, f.fromChapter)) return false;
        if (st.ui.findsOnlyOpen && (D.isFindDone(st, f) || D.lostBy(st, f.id))) return false;
        return matches(f, q);
      }).sort(function (a, b) {
        // Deadlines first, then by chapter
        var ia = a.missableId || a.deadlineMissableId, ib = b.missableId || b.deadlineMissableId;
        var fa = ia && D.isMissableOpen(st, ia) ? 0 : 1, fb = ib && D.isMissableOpen(st, ib) ? 0 : 1;
        return fa - fb || a.fromChapter - b.fromChapter;
      });
      var hiddenCount = all.filter(function (f) { return D.isChapterLocked(st, f.fromChapter); }).length;

      var tabs = '<nav class="subtabs" aria-label="' + esc(t("finds.kindLabel")) + '">' + K.map(function (k) {
        var s = D.findStats(st, k.id);
        return '<a class="subtab" href="' + G6C.router.href("finds", k.id) + '"' + (k.id === kind ? ' aria-current="page"' : "") + ">" + icon(D.FIND_KIND_ICON[k.id], 16) +
          "<span>" + esc(D.tx(k, "title")) + '</span><span class="subtab__count">' + s.done + "/" + s.total + "</span></a>";
      }).join("") +
        '<a class="subtab" href="' + G6C.router.href("finds", "codes") + '"' + (kind === "codes" ? ' aria-current="page"' : "") + ">" + icon("key", 16) +
        "<span>" + esc(t("finds.codesTab")) + '</span><span class="subtab__count">' + codesOpen.length + "</span></a>" +
        '<a class="subtab" href="' + G6C.router.href("finds", "markets") + '"' + (kind === "markets" ? ' aria-current="page"' : "") + ">" + icon("store", 16) +
        "<span>" + esc(t("finds.marketsTab")) + '</span><span class="subtab__count">' + marketsOpen.length + "</span></a>" +
        '<a class="subtab" href="' + G6C.router.href("finds", "phone") + '"' + (kind === "phone" ? ' aria-current="page"' : "") + ">" + icon("smartphone", 16) +
        "<span>" + esc(t("finds.phoneTab")) + '</span><span class="subtab__count">' + phoneOpen.length + "</span></a></nav>";

      var head = '<header class="page__head"><div><h1 class="page__title">' + esc(t("nav.finds")) + "</h1>" +
        '<p class="page__lede">' + esc(t("finds.lede")) + "</p></div>" +
        '<p class="page__meta">' + esc(t("finds.meta", { n: D.findStats(st).done, total: D.raw.finds.items.length })) + "</p></header>";

      var toolbar = '<div class="toolbar">' +
        '<label class="search"><span class="sr-only">' + esc(t("finds.searchLabel")) + "</span>" + icon("search", 16) +
          '<input class="input search__input" type="search" data-input="finds-search" data-fkey="finds-search" placeholder="' + esc(t("finds.searchPlaceholder")) + '" value="' + esc(G6C.session.findsSearch) + '"></label>' +
        (D.FIND_REFS[kind] ? "" : ui.toggle(t("common.onlyOpen"), st.ui.findsOnlyOpen, "finds-only-open") + ui.revealAllToggle()) + "</div>";

      if (kind === "codes") {
        var shown = codesOpen.filter(function (c) { return codeMatches(c, q); });
        var hiddenCodes = codes.length - codesOpen.length;
        return '<div class="page page--finds">' + head + tabs + toolbar +
          '<p class="section-lede">' + icon("info", 14) + esc(D.tx(D.raw.finds, "codesHint")) + "</p>" +
          (shown.length ? groupedList(shown, function (c) { return c.chapter || 0; }, function (c) { return codeRow(st, c); })
            : '<div class="panel">' + ui.empty("key", t("finds.emptyTitle"), t("finds.emptyQuery"),
              ui.button({ label: t("common.clearSearch"), kind: "ghost", action: "clear-search", data: { id: "finds" } })) + "</div>") +
          (hiddenCodes ? '<p class="footnote">' + esc(t("finds.codesHidden", { n: hiddenCodes })) + "</p>" : "") +
          '<p class="footnote">' + esc(t("finds.footnote")) + "</p></div>";
      }

      if (kind === "phone") {
        var shownP = phoneOpen.filter(function (p) { return phoneMatches(p, q); });
        var hiddenP = phone.length - phoneOpen.length;
        return '<div class="page page--finds">' + head + tabs + toolbar +
          '<p class="section-lede">' + icon("info", 14) + esc(D.tx(D.raw.finds, "phoneHint")) + "</p>" +
          (shownP.length ? groupedList(shownP, function (p) { return p.chapter; }, function (p) { return phoneRow(st, p); })
            : '<div class="panel">' + ui.empty("smartphone", t("finds.emptyTitle"), t("finds.emptyQuery"),
              ui.button({ label: t("common.clearSearch"), kind: "ghost", action: "clear-search", data: { id: "finds" } })) + "</div>") +
          (hiddenP ? '<p class="footnote">' + esc(t("finds.phoneHidden", { n: hiddenP })) + "</p>" : "") +
          '<p class="footnote">' + esc(t("finds.footnote")) + "</p></div>";
      }

      if (kind === "markets") {
        var shownM = marketsOpen.filter(function (m) { return marketMatches(m, q); });
        var hiddenM = markets.length - marketsOpen.length;
        return '<div class="page page--finds">' + head + tabs + toolbar +
          '<p class="section-lede">' + icon("info", 14) + esc(D.tx(D.raw.finds, "marketsHint")) + "</p>" +
          (shownM.length ? ["yardsale", "thrift"].map(function (type) {
            var rows = shownM.filter(function (m) { return m.type === type; });
            return rows.length ? groupSection(type === "thrift" ? "shirt" : "store", t("finds.marketGroup." + type), rows.map(function (m) { return marketRow(st, m); }).join("")) : "";
          }).join("")
            : '<div class="panel">' + ui.empty("store", t("finds.emptyTitle"), t("finds.emptyQuery"),
              ui.button({ label: t("common.clearSearch"), kind: "ghost", action: "clear-search", data: { id: "finds" } })) + "</div>") +
          (hiddenM ? '<p class="footnote">' + esc(t("finds.marketsHidden", { n: hiddenM })) + "</p>" : "") +
          '<p class="footnote">' + esc(t("finds.footnote")) + "</p></div>";
      }

      var nowChapter = D.currentChapter(st).number;
      var body = list.length ? groupedList(list, function (f) {
          // "Deadline running" only once the find's chapter is reached; later deadlines stay in their chapter
          var id = f.missableId || f.deadlineMissableId;
          return id && D.isMissableOpen(st, id) && f.fromChapter <= nowChapter ? "due" : (f.fromChapter > 1 ? f.fromChapter : 1);
        }, function (f) { return row(st, f); })
        : '<div class="panel">' + ui.empty(D.FIND_KIND_ICON[kind], t("finds.emptyTitle"), q ? t("finds.emptyQuery") : t("finds.emptyFilter"),
          q ? ui.button({ label: t("common.clearSearch"), kind: "ghost", action: "clear-search", data: { id: "finds" } }) : "") + "</div>";

      // Boosts: the choices that give a permanent boost belong here too – the same rows (and state) as on Missables
      var choices = "";
      if (kind === "boost") {
        choices = boostPlan(st);
        var decs = D.raw.decisions.filter(function (d) {
          return d.impact === "boost" && !D.isChapterLocked(st, d.chapter) &&
            (!st.ui.findsOnlyOpen || D.decisionStatus(st, d) === "pending") &&
            matches({ titleEn: d.titleEn, titleDe: d.titleDe, whereEn: D.missionTitle(d.missionId), howEn: d.whenEn, howDe: d.whenDe }, q);
        });
        if (decs.length) choices += '<section class="stack" aria-labelledby="boost-choices-h"><h2 class="mx-sub" id="boost-choices-h">' + icon("choice", 16) + "<span>" + esc(t("finds.boostChoices")) + "</span></h2>" +
          '<div class="panel"><ul class="list">' + decs.map(function (d) { return ui.decisionRow(d, st, { compact: ui.isPhone() }); }).join("") + "</ul></div></section>";
      }

      return '<div class="page page--finds">' + head + tabs + toolbar +
        '<p class="section-lede">' + icon("info", 14) + esc(D.tx(meta, "hint")) + "</p>" + choices + body +
        (hiddenCount ? '<p class="footnote">' + esc(t("finds.hiddenCount", { n: hiddenCount })) + "</p>" : "") +
        '<p class="footnote">' + esc(t("finds.footnote")) + "</p></div>";
    }
  };
})(window.G6C);
