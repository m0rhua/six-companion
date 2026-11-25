/**
 * Command palette (Ctrl/⌘ + K or "/"): quick search across missions,
 * missables and views. Fully keyboard accessible.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data;
  var index = null;
  var results = [];
  var active = 0;
  var lastFocus = null;

  var t = G6C.t;
  var VIEW_ITEMS = [
    { key: "palette.view.today", view: "today", icon: "today" },
    { key: "palette.view.story", view: "story", icon: "story" },
    { key: "palette.view.missables", view: "missables", icon: "missables" },
    { key: "palette.view.saves", view: "saves", icon: "saves" },
    { key: "palette.view.finds", view: "finds", icon: "finds" },
    { key: "palette.view.completion", view: "completion", icon: "completion" },
    { key: "palette.view.settings", view: "settings", icon: "settings" },
    { key: "palette.view.about", view: "about", icon: "info" }
  ];

  function el() { return document.getElementById("palette"); }

  function search(q) {
    var n = G6C.utils.normalize(q);
    var st = G6C.store.get();
    var out = [];
    VIEW_ITEMS.forEach(function (v) {
      var label = t(v.key);
      if (!n || G6C.utils.normalize(label).indexOf(n) >= 0) out.push({ type: "view", icon: v.icon, label: label, sub: t("palette.openView"), go: [v.view] });
    });
    if (n.length >= 2) {
      index = index || D.searchIndex();
      var terms = n.split(" ");
      index.forEach(function (it) {
        if (D.isChapterLocked(st, it.chapter)) return;
        for (var i = 0; i < terms.length; i++) if (it.text.indexOf(terms[i]) < 0) return;
        if (it.kind === "mission") {
          var m = D.missionById[it.id];
          var ti = D.titles(m, st.settings.titleLang);
          var no = D.mainNumber[m.id];
          out.push({ type: "mission", icon: "story", label: ti.primary, sub: (no ? t("palette.missionNo", { n: no }) + ", " : "") + t("common.chapterN", { n: m.chapter }) + (ti.secondary ? " – " + ti.secondary : ""), go: ["story", m.chapter, m.id] });
        } else if (it.kind === "missable") {
          var x = D.missableById[it.id];
          out.push({ type: "missable", icon: "missables", label: D.tx(x, "title"), sub: t("palette.missable", { n: x.chapter, kind: D.KIND_LABEL[x.kind] }), go: ["missables", x.chapter] });
        } else if (it.kind === "decision") {
          var dc = D.decisionById[it.id];
          out.push({ type: "decision", icon: "choice", label: D.tx(dc, "title"), sub: t("palette.choice", { mission: D.missionTitle(dc.missionId), n: dc.chapter }), go: ["story", D.missionById[dc.missionId].chapter, dc.missionId] });
        } else if (it.kind === "find") {
          var f = D.findById[it.id];
          if (f.spoiler && G6C.ui.spoilersActive()) return;
          out.push({ type: "find", icon: { weapon: "weapon", vehicle: "car", secret: "secret" }[f.kind], label: D.tx(f, "title"), sub: D.FIND_KIND_LABEL[f.kind] + " – " + D.tx(f, "where"), go: ["finds", f.kind] });
        } else if (it.kind === "trophy") {
          var tr = D.trophyById[it.id];
          if (tr.hidden && G6C.ui.spoilersActive()) return;
          out.push({ type: "trophy", icon: "completion", label: tr.name, sub: t("palette.trophy", { desc: D.tx(tr, "desc") }), go: ["completion", "trophies"] });
        } else {
          var sd = D.strandById[it.id];
          out.push({ type: "strand", icon: "users", label: sd.giver, sub: "Strangers & Freaks, " + D.chapterRange(sd.chapters), go: ["completion", "strangers"] });
        }
      });
    }
    return out.slice(0, 40);
  }

  function renderList() {
    var list = el().querySelector(".palette__list");
    if (!results.length) {
      list.innerHTML = '<li class="palette__item" aria-disabled="true">' + G6C.icon("search", 16) + '<div><b>' + esc(t("palette.none")) + "</b><span>" + esc(t("palette.noneHint")) + "</span></div></li>";
      el().querySelector(".palette__input").removeAttribute("aria-activedescendant");
      return;
    }
    list.innerHTML = results.map(function (r, i) {
      return '<li class="palette__item" role="option" id="pal-' + i + '" data-index="' + i + '" aria-selected="' + (i === active) + '">' + G6C.icon(r.icon || "dot", 16) + '<div><b>' + esc(r.label) + "</b><span>" + esc(r.sub) + "</span></div></li>";
    }).join("");
    var input = el().querySelector(".palette__input");
    input.setAttribute("aria-activedescendant", "pal-" + active);
    var cur = list.querySelector('[aria-selected="true"]');
    if (cur) cur.scrollIntoView({ block: "nearest" });
  }

  function choose(i) {
    var r = results[i];
    if (!r) return;
    G6C.palette.close();
    G6C.router.go.apply(null, r.go);
  }

  G6C.palette = {
    open: function () {
      var p = el();
      if (!p.hidden) return;
      lastFocus = document.activeElement;
      p.hidden = false;
      var input = p.querySelector(".palette__input");
      input.value = "";
      results = search("");
      active = 0;
      renderList();
      input.focus();
    },

    close: function () {
      var p = el();
      if (p.hidden) return;
      p.hidden = true;
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    },

    init: function () {
      var p = el();
      var input = p.querySelector(".palette__input");
      input.addEventListener("input", function () { results = search(input.value); active = 0; renderList(); });
      input.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(active + 1, results.length - 1); renderList(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(active - 1, 0); renderList(); }
        else if (e.key === "Enter") { e.preventDefault(); choose(active); }
        else if (e.key === "Escape") { e.preventDefault(); G6C.palette.close(); }
        else if (e.key === "Tab") { e.preventDefault(); }
      });
      p.addEventListener("mousedown", function (e) { if (e.target === p) G6C.palette.close(); });
      p.querySelector(".palette__list").addEventListener("click", function (e) {
        var li = e.target.closest("[data-index]");
        if (li) choose(Number(li.getAttribute("data-index")));
      });
    }
  };
})(window.G6C);
