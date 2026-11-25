/**
 * View: Finds – unique weapons, hidden vehicles, secrets.
 * Finds with a deadline are linked to the matching missable: checking one off counts for both.
 * If only the deadline hangs on a missable (deadlineMissableId), the row just shows it.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;
  var KIND_ICON = { weapon: "weapon", vehicle: "car", secret: "secret" };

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
    if (x && D.isMoot(st, x.id) && !st.missables[x.id]) x = null; // deadline made moot by a choice
    var missed = x && D.isMissed(st, x.id);
    var hide = f.spoiler && st.settings.spoiler !== "off";
    var title = D.tx(f, "title"), reward = D.tx(f, "reward");
    var meta = [];
    meta.push('<span class="row__chapter">' + esc(t("finds.fromChapter", { n: f.fromChapter > 1 ? f.fromChapter : 1 })) + "</span>");
    if (lost) meta.push(ui.tag(t("missable.lost"), "muted", "lock"));
    else if (x && !D.isCleared(x)) meta.push(ui.tag(ui.deadline(x), missed ? "red" : "amber", "flag"));
    if (missed && !lost) meta.push(ui.tag(t("missable.missed"), "red", "missed"));
    if (f.strandId) meta.push(ui.tag(D.strandById[f.strandId].giver, "muted", "users"));
    meta.push(ui.confidence(f.confidence));
    var body = '<span class="row__where">' + icon("pin", 13) + esc(D.tx(f, "where")) + "</span>" +
      '<span class="row__text">' + esc(D.tx(f, "how")) + "</span>" +
      (reward ? '<span class="row__reward">' + icon("gift", 13) + esc(reward) + "</span>" : "") +
      (lost ? '<span class="row__update">' + esc(ui.effectReason(lost)) + "</span>" : "");
    return '<li class="row row--find' + (done ? " is-done" : "") + (missed && !lost ? " is-missed" : "") + (lost ? " is-cleared" : "") + '">' +
      ui.check(done, "toggle-find", f.id, done ? t("finds.foundLabel", { name: title }) : title) +
      '<div class="row__main"><span class="row__title">' + (hide && !G6C.session.revealed["find:" + f.id] && !G6C.session.revealAll ? esc(t("finds.hidden")) : esc(title)) + "</span>" +
      (hide ? ui.spoiler(body, "find:" + f.id, true) : body) +
      '<span class="row__meta">' + meta.join("") + ui.sourceLinks(f.sources) + "</span></div></li>";
  }

  G6C.views.finds = {
    get title() { return t("nav.finds"); },
    render: function (params) {
      var st = G6C.store.get();
      var kind = D.findsByKind[params[0]] ? params[0] : st.ui.findsKind;
      if (st.ui.findsKind !== kind) G6C.store.setUi({ findsKind: kind }, { silent: true });
      var K = D.raw.finds.kinds;
      var meta = K.filter(function (k) { return k.id === kind; })[0];
      var q = G6C.utils.normalize(G6C.session.findsSearch);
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
        return '<a class="subtab" href="' + G6C.router.href("finds", k.id) + '"' + (k.id === kind ? ' aria-current="page"' : "") + ">" + icon(KIND_ICON[k.id], 16) +
          "<span>" + esc(D.tx(k, "title")) + '</span><span class="subtab__count">' + s.done + "/" + s.total + "</span></a>";
      }).join("") + "</nav>";

      var head = '<header class="page__head"><div><h1 class="page__title">' + esc(t("nav.finds")) + "</h1>" +
        '<p class="page__lede">' + esc(t("finds.lede")) + "</p></div>" +
        '<p class="page__meta">' + esc(t("finds.meta", { n: D.findStats(st).done, total: D.raw.finds.items.length })) + "</p></header>";

      var toolbar = '<div class="toolbar">' +
        '<label class="search"><span class="sr-only">' + esc(t("finds.searchLabel")) + "</span>" + icon("search", 16) +
          '<input class="input search__input" type="search" data-input="finds-search" data-fkey="finds-search" placeholder="' + esc(t("finds.searchPlaceholder")) + '" value="' + esc(G6C.session.findsSearch) + '"></label>' +
        ui.toggle(t("common.onlyOpen"), st.ui.findsOnlyOpen, "finds-only-open") + ui.revealAllToggle() + "</div>";

      var body = list.length ? '<div class="panel"><ul class="list">' + list.map(function (f) { return row(st, f); }).join("") + "</ul></div>"
        : '<div class="panel">' + ui.empty(KIND_ICON[kind], t("finds.emptyTitle"), q ? t("finds.emptyQuery") : t("finds.emptyFilter"),
          q ? ui.button({ label: t("common.clearSearch"), kind: "ghost", action: "clear-search", data: { id: "finds" } }) : "") + "</div>";

      return '<div class="page page--finds">' + head + tabs + toolbar +
        '<p class="section-lede">' + icon("info", 14) + esc(D.tx(meta, "hint")) + "</p>" + body +
        (hiddenCount ? '<p class="footnote">' + esc(t("finds.hiddenCount", { n: hiddenCount })) + "</p>" : "") +
        '<p class="footnote">' + esc(t("finds.footnote")) + "</p></div>";
    }
  };
})(window.G6C);
