/**
 * View: Missables.
 * Everything you can miss – by chapter, kind and deadline – plus each
 * chapter's choices and their options. Items cleared by later game updates
 * are listed separately. Chapters can be collapsed (the current one is open);
 * on phones the instructions are expandable so the page stays manageable.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;

  function matches(text, q) {
    if (!q) return true;
    var norm = G6C.utils.normalize(text);
    return q.split(" ").every(function (w) { return norm.indexOf(w) >= 0; });
  }

  G6C.views.missables = {
    get title() { return t("nav.missables"); },

    render: function (params) {
      var st = G6C.store.get();
      if (params[0] !== undefined) {
        var p = Number(params[0]);
        if ((p === 0 || D.chapterByNo[p]) && st.ui.missableChapter !== p) G6C.store.setUi({ missableChapter: p }, { silent: true });
      }
      var chSel = st.ui.missableChapter;
      var kinds = st.ui.missableKinds;
      var q = G6C.utils.normalize(G6C.session.missablesSearch);
      var compact = ui.isPhone();
      var current = D.currentChapter(st).number;

      function keep(x) {
        if (D.isCleared(x)) return false;
        if (chSel && x.chapter !== chSel) return false;
        if (kinds.length && kinds.indexOf(x.kind) < 0) return false;
        if (st.ui.missablesOnlyOpen && !D.isMissableOpen(st, x.id) && !D.isMissed(st, x.id)) return false;
        if (st.ui.ultimateOnly && x.edition !== "ultimate") return false;
        return matches([x.titleEn, x.titleDe, x.howEn, x.howDe].join(" "), q);
      }
      function keepDecision(d) {
        if (chSel && d.chapter !== chSel) return false;
        if (kinds.length && kinds.indexOf("choice") < 0) return false;
        if (st.ui.missablesOnlyOpen && D.decisionStatus(st, d) !== "pending") return false;
        if (st.ui.ultimateOnly) return false;
        return matches([d.titleEn, d.titleDe, d.whenEn, d.whenDe, D.missionTitle(d.missionId)].join(" "), q);
      }
      /** Chapter expanded? Always with a chapter filter or a search; otherwise the current chapter, or as last toggled. */
      function isOpen(no) {
        if (chSel || q) return true;
        var o = G6C.session.openSections["mx:" + no];
        return o === undefined ? no === current : o;
      }

      var tot = D.totals(st);
      var decisionsAll = D.raw.decisions.filter(function (d) { return d.impact !== "none"; });
      var decided = decisionsAll.filter(function (d) { return D.decisionStatus(st, d) !== "pending"; }).length;
      var head = '<header class="page__head"><div><h1 class="page__title">' + esc(t("nav.missables")) + "</h1>" +
        '<p class="page__lede">' + esc(t("mx.lede")) + "</p></div>" +
        '<p class="page__meta">' + esc(t("mx.meta", { done: tot.missablesDone, total: tot.missables })) + (tot.missablesMissed ? esc(t("mx.metaMissed", { n: tot.missablesMissed })) : "") +
        "<br>" + esc(t("mx.metaChoices", { done: decided, total: decisionsAll.length })) + "</p></header>";

      var chapterSeg = ui.segmented("chapter", [{ value: 0, label: t("common.all") }].concat(D.raw.chapters.map(function (c) {
        return { value: c.number, label: t("hero.chapterShort", { n: c.number }), count: D.chapterStats(st, c.number).missablesOpen || null };
      })), chSel, "missable-chapter", t("story.chaptersLabel"));

      var kindChips = '<div class="chips" role="group" aria-label="' + esc(t("mx.kindLabel")) + '">' + D.FILTER_KINDS.map(function (k) {
        var on = kinds.indexOf(k) >= 0;
        return '<button type="button" class="chip" aria-pressed="' + on + '" data-action="missable-kind" data-value="' + k + '" data-fkey="kind:' + k + '">' + esc(D.KIND_LABEL[k]) + "</button>";
      }).join("") + "</div>";

      var toolbar = '<div class="toolbar">' +
        '<label class="search"><span class="sr-only">' + esc(t("mx.searchLabel")) + "</span>" + icon("search", 16) +
          '<input class="input search__input" type="search" data-input="missables-search" data-fkey="missables-search" placeholder="' + esc(t("mx.searchPlaceholder")) + '" value="' + esc(G6C.session.missablesSearch) + '"></label>' +
        chapterSeg + "</div>" +
        '<div class="toolbar toolbar--sub">' + kindChips +
        ui.toggle(t("common.onlyOpen"), st.ui.missablesOnlyOpen, "missables-only-open") +
        ui.toggle(t("mx.ultimateOnly"), st.ui.ultimateOnly, "ultimate-only") +
        ui.revealAllToggle() + "</div>";

      var sections = D.raw.chapters.map(function (c) {
        if (chSel && c.number !== chSel) return "";
        if (D.isChapterLocked(st, c.number)) {
          return '<section class="mx-chapter">' + ui.sectionHead(t("common.chapterN", { n: c.number })) + '<div class="panel">' + ui.empty("lock", t("common.hidden"), t("mx.lockedText"),
            ui.button({ label: t("common.showAnyway"), icon: "unlock", kind: "ghost", action: "reveal-chapter", data: { id: c.number } })) + "</div></section>";
        }
        var list = (D.missablesByChapter[c.number] || []).filter(keep);
        var decs = (D.decisionsByChapter[c.number] || []).filter(keepDecision);
        if (!list.length && !decs.length) return "";
        list.sort(function (a, b) { return D.KIND_ORDER.indexOf(a.kind) - D.KIND_ORDER.indexOf(b.kind); });
        var s = D.chapterStats(st, c.number);
        var open = isOpen(c.number);
        var pending = decs.filter(function (d) { return D.decisionStatus(st, d) === "pending" && d.impact !== "none"; }).length;
        var summary = t("common.nOfTotal", { n: s.missablesDone, total: s.missables }) + (s.missablesOpen ? ", " + t("common.open", { n: s.missablesOpen }) : "") + (pending ? ", " + t("mx.choicesOpen", { n: pending }) : "");
        var rowOpts = { compact: compact };
        var chapterName = t("common.chapterRegion", { n: c.number, region: c.region });
        var body = '<p class="mx-chapter__ponr">' + icon("flag", 14) + "<span>" + G6C.i18n.html("mx.ponr", { mission: ui.missionLink(c.pointOfNoReturn) }) + " " + esc(D.tx(c, "loss")) + "</span></p>" +
          (list.length ? '<div class="panel"><ul class="list">' + list.map(function (x) { return ui.missableRow(x, st, rowOpts); }).join("") + "</ul></div>" : "") +
          (decs.length ? '<h3 class="mx-sub">' + icon("choice", 16) + "<span>" + esc(D.KIND_LABEL.choice) + "</span></h3>" +
            '<div class="panel"><ul class="list">' + decs.map(function (d) { return ui.decisionRow(d, st, { compact: compact }); }).join("") + "</ul></div>" : "");
        return '<section class="mx-chapter' + (open ? "" : " is-collapsed") + '" aria-labelledby="mx-h-' + c.number + '">' +
          '<div class="section-head"><h2 class="section-head__title" id="mx-h-' + c.number + '">' +
            (chSel || q ? esc(chapterName) :
              '<button type="button" class="mx-toggle" aria-expanded="' + open + '" aria-controls="mx-b-' + c.number + '" data-action="mx-toggle" data-id="' + c.number + '" data-fkey="mx-toggle:' + c.number + '">' +
              icon("chevron-down", 16) + "<span>" + esc(chapterName) + "</span></button>") + "</h2>" +
          '<span class="section-head__meta">' + esc(summary) + "</span></div>" +
          '<div class="mx-chapter__body" id="mx-b-' + c.number + '"' + (open ? "" : " hidden") + ">" + body + "</div></section>";
      }).join("");

      if (!sections.replace(/\s/g, "")) {
        sections = '<div class="panel">' + ui.empty("ok", t("mx.emptyTitle"), t("mx.emptyText"),
          ui.button({ label: t("mx.resetFilters"), icon: "undo", kind: "ghost", action: "reset-missable-filters" })) + "</div>";
      }

      var cleared = D.raw.missables.filter(function (x) { return D.isCleared(x) && (!chSel || x.chapter === chSel); });
      var clearedHtml = cleared.length ? '<details class="disclosure"' + (G6C.session.openSections.cleared ? " open" : "") + ' data-section="cleared"><summary>' + icon("chevron-down", 16) +
        "<span>" + esc(t("mx.clearedSummary", { n: cleared.length })) + "</span></summary>" +
        '<div class="panel"><ul class="list">' + cleared.map(function (x) { return ui.missableRow(x, st, { showChapter: true }); }).join("") + "</ul></div></details>" : "";

      var cols = [t("mx.col.chapter"), t("common.ponr"), t("mx.col.after"), t("mx.col.save"), t("mx.col.chapterEnd")];
      var ponrRows = D.raw.chapters.map(function (c) {
        var locked = D.isChapterLocked(st, c.number);
        var s2 = D.chapterStats(st, c.number);
        return "<tr>" + ui.td(cols[0], "<strong>" + c.number + "</strong> " + esc(c.titleEn)) +
          ui.td(cols[1], locked ? '<span class="muted">' + esc(t("common.hidden")) + "</span>" : ui.missionLink(c.pointOfNoReturn) + (c.earlyWarning ? '<span class="cell-note">' + esc(t("mx.earlyWarning", { mission: D.missionTitle(c.earlyWarning) })) + "</span>" : "")) +
          ui.td(cols[2], locked ? "–" : esc(D.tx(c, "loss"))) +
          ui.td(cols[3], esc(D.tx(D.roleById["pre-" + c.number], "title")) + (st.saves["pre-" + c.number] ? " " + ui.tag(t("mx.created"), "teal", "ok") : "")) +
          ui.td(cols[4], esc(t("common.nOfTotal", { n: s2.chapterEndDone, total: s2.chapterEnd }))) + "</tr>";
      }).join("");
      var ponrHtml = '<details class="disclosure"' + (G6C.session.openSections.ponr ? " open" : "") + ' data-section="ponr"><summary>' + icon("chevron-down", 16) + "<span>" + esc(t("mx.ponrOverview")) + "</span></summary>" +
        ui.table(cols, ponrRows) + "</details>";

      return '<div class="page page--missables">' + head + toolbar + '<div class="stack">' + sections + clearedHtml + ponrHtml + "</div></div>";
    }
  };
})(window.G6C);
