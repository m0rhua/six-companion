/**
 * View: Saves.
 *
 * In the game the list is always sorted by save time (newest on top) and
 * can't be reordered or renamed. This view mirrors that list: position 1 is
 * the save made last. It works with roles (working saves A–C, chapter starts,
 * "Before the finale", long-term).
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;

  function nowCard(st) {
    var m = D.nextMission(st);
    var latest = D.latestWork(st);
    var save, load;
    if (m) {
      var a = D.saveAdviceFor(st, m), tg = a.target, role = D.tx(tg.role, "title");
      if (a.kind === "chained") {
        save = '<div class="now__item"><span class="now__label">' + esc(t("saves.beforeMission", { mission: D.missionTitle(m.id) })) + "</span><strong>" + esc(t("advice.chainedHead")) + "</strong><span>" +
          esc(t(tg.position ? "saves.chainedPos" : "saves.chained", { mission: D.missionTitle(a.ponr.id), role: role, n: tg.position })) + "</span></div>";
      } else {
        var title = tg.mode === "new" ? t("advice.newSave", { role: role }) : t("advice.overwrite", { role: role });
        var label = tg.rec && D.saveLabel(tg.rec);
        var where = tg.mode === "new" ? t("saves.pickNew") : t(label ? "saves.atPositionLabel" : "saves.atPosition", { n: tg.position, label: label });
        save = '<div class="now__item"><span class="now__label">' + esc(t("saves.saveBefore", { mission: D.missionTitle(m.id) })) + "</span><strong>" + esc(title) + "</strong><span>" + esc(where) + "</span>" +
          '<div class="now__actions">' + ui.button({ label: t("advice.saved"), icon: "check", kind: "primary", action: "record-save", data: { id: tg.role.id } }) +
          ui.button({ label: t("saves.withPercent"), icon: "edit", kind: "ghost", action: "edit-save", data: { id: tg.role.id } }) + "</div></div>";
      }
    } else {
      save = '<div class="now__item"><span class="now__label">' + esc(t("hero.storyDone")) + "</span><strong>" + esc(st.saves.post ? t("saves.allSaved") : t("saves.createPost", { role: D.tx(D.roleById.post, "title") })) + "</strong></div>";
    }
    load = latest ? '<div class="now__item"><span class="now__label">' + esc(t("saves.loadToContinue")) + "</span><strong>" + esc(t("saves.positionRole", { n: latest.position, role: D.tx(latest.role, "title") })) + "</strong><span>" + esc(D.saveLabel(latest.rec) || t("save.noDetails")) + ", " + ui.relTime(latest.rec.savedAt) + "</span></div>"
      : '<div class="now__item"><span class="now__label">' + esc(t("saves.loadToContinue")) + "</span><strong>" + esc(t("saves.noWorking")) + "</strong><span>" + esc(t("saves.afterPrologue")) + "</span></div>";
    return '<section class="now" aria-label="' + esc(t("saves.now")) + '">' + save + load + "</section>";
  }

  function mirror(st) {
    var list = D.saveList(st);
    var target = D.workTarget(st);
    var used = list.length, cap = D.raw.savePlan.capacity;
    var rows = list.map(function (e) {
      var r = e.role, archive = D.isArchiveRole(r);
      var isTarget = target.mode === "overwrite" && target.role.id === r.id;
      var tags = [];
      if (isTarget) tags.push(ui.tag(t("saves.overwriteNext"), "pink", "rotate"));
      if (archive) tags.push(ui.tag(t("saves.neverOverwrite"), "muted", "lock"));
      if (r.group === "pre" && st.missions[r.missionId]) tags.push(ui.tag(t("saves.chapterDone"), "teal", "ok"));
      return '<li class="srow' + (isTarget ? " is-target" : "") + (archive ? " is-archive" : "") + '">' +
        '<span class="srow__pos"><span class="sr-only">' + esc(t("saves.position")) + " </span>" + e.position + "</span>" +
        '<span class="srow__icon">' + icon(ui.roleIcon(r), 16) + "</span>" +
        '<div class="srow__main"><span class="srow__title">' + esc(D.tx(r, "title")) + "</span>" +
          '<span class="srow__label">' + (esc(D.saveLabel(e.rec)) || '<span class="muted">' + esc(t("saves.noLabel")) + "</span>") + "</span>" +
          '<span class="srow__meta">' + ui.relTime(e.rec.savedAt) + tags.join("") + (e.rec.note && D.saveLabel(e.rec) !== e.rec.note ? '<span class="srow__note">' + esc(e.rec.note) + "</span>" : "") + "</span></div>" +
        '<div class="srow__actions">' +
          (archive ? "" : ui.button({ label: t("advice.saved"), icon: "check", size: "sm", kind: "ghost", action: "record-save", data: { id: r.id }, title: t("saves.justOverwritten") })) +
          ui.button({ label: t("saves.edit"), icon: "edit", size: "sm", kind: "quiet", iconOnly: true, action: "edit-save", data: { id: r.id } }) +
          ui.button({ label: t("saves.markFree"), icon: "trash", size: "sm", kind: "quiet", iconOnly: true, action: "clear-save", data: { id: r.id } }) +
        "</div></li>";
    }).join("");

    var free = D.raw.savePlan.roles.filter(function (r) { return !st.saves[r.id]; });
    var freeRows = free.map(function (r) {
      var group = D.raw.savePlan.groups.filter(function (g) { return g.id === r.group; })[0];
      return '<li class="srow srow--free"><span class="srow__pos" aria-hidden="true">' + icon("plus", 14) + "</span>" +
        '<span class="srow__icon">' + icon(ui.roleIcon(r), 16) + "</span>" +
        '<div class="srow__main"><span class="srow__title">' + esc(D.tx(r, "title")) + '</span><span class="srow__label muted">' + esc(D.tx(r, "when") || D.tx(group, "hint")) + "</span></div>" +
        '<div class="srow__actions">' + ui.button({ label: t("saves.created"), icon: "check", size: "sm", kind: "ghost", action: "record-save", data: { id: r.id } }) +
        ui.button({ label: t("saves.createWithDetails"), icon: "edit", size: "sm", kind: "quiet", iconOnly: true, action: "edit-save", data: { id: r.id } }) + "</div></li>";
    }).join("");

    return '<section aria-labelledby="mirror-h">' +
      '<div class="section-head"><h2 class="section-head__title" id="mirror-h">' + esc(t("saves.mirrorTitle")) + "</h2>" +
      '<span class="section-head__meta">' + esc(t("saves.used", { n: used, cap: cap })) + "</span></div>" +
      '<p class="section-lede">' + esc(t("saves.mirrorLede")) + "</p>" +
      (rows ? '<div class="panel"><ol class="slist">' + rows + "</ol></div>" : '<div class="panel">' + ui.empty("saves", t("saves.emptyTitle"), t("saves.emptyText")) + "</div>") +
      (freeRows ? '<details class="disclosure"' + ((G6C.session.openSections.freeRoles === undefined ? used < 3 : G6C.session.openSections.freeRoles) ? " open" : "") + ' data-section="freeRoles"><summary>' + icon("chevron-down", 16) + "<span>" + esc(t("saves.freeRoles", { n: free.length })) + "</span></summary>" +
        '<div class="panel"><ul class="slist">' + freeRows + "</ul></div></details>" : "") +
      "</section>";
  }

  /** The guide starts open until the first save is logged; after that it stays as the player left it. */
  function guide(st) {
    var P = D.raw.savePlan;
    var open = G6C.session.openSections.saveGuide;
    if (open === undefined) open = !Object.keys(st.saves).length;
    var groups = P.groups.map(function (g) {
      return "<li><strong>" + esc(D.tx(g, "title")) + " (" + g.count + ")</strong><span>" + esc(D.tx(g, "hint")) + "</span></li>";
    }).join("");
    var routine = P.routine.map(function (r) { return "<li><strong>" + esc(D.tx(r, "title")) + "</strong><span>" + esc(D.tx(r, "text")) + "</span></li>"; }).join("");
    var rules = D.tx(P, "rules").map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("");
    var facts = D.raw.facts.saveSystem.map(function (x) { return '<li class="fact"><strong>' + esc(D.tx(x, "title")) + "</strong><p>" + esc(D.tx(x, "text")) + "</p>" + ui.sourceLinks(x.sources) + "</li>"; }).join("");
    return '<details class="disclosure"' + (open ? " open" : "") + ' data-section="saveGuide"><summary>' + icon("chevron-down", 16) + "<span>" + esc(t("saves.guideTitle")) + "</span></summary>" +
      '<div class="panel panel--prose"><h3>' + esc(t("saves.guideRoles")) + '</h3><ul class="deflist">' + groups + "</ul>" +
      "<h3>" + esc(t("saves.guideRoutine")) + '</h3><ol class="deflist deflist--numbered">' + routine + "</ol>" +
      "<h3>" + esc(t("saves.guideRules")) + '</h3><ul class="bullets">' + rules + "</ul>" +
      "<h3>" + esc(t("saves.guideFacts")) + '</h3><ul class="facts-grid">' + facts + "</ul></div></details>";
  }

  G6C.views.saves = {
    get title() { return t("nav.saves"); },
    render: function () {
      var st = G6C.store.get();
      var head = '<header class="page__head"><div><h1 class="page__title">' + esc(t("nav.saves")) + "</h1>" +
        '<p class="page__lede">' + esc(t("saves.lede")) + "</p></div></header>";
      return '<div class="page page--saves">' + head + nowCard(st) + mirror(st) + guide(st) + "</div>";
    }
  };
})(window.G6C);
