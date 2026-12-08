/**
 * App startup: data check, state, routing, events, keyboard, offline mode.
 */
(function (G6C) {
  "use strict";

  var D = G6C.data;
  var t = G6C.t;
  var viewEl;
  var currentRoute = null;

  /* ---------- Startup ---------- */

  function fatal(title, detail) {
    var esc = G6C.utils.esc;
    document.body.innerHTML = '<main class="fatal" role="alert"><h1>' + esc(title) + "</h1><p>" + esc(t("fatal.text")) + "</p><pre>" + esc(detail) + "</pre>" +
      '<p><button class="btn btn--primary" type="button" onclick="location.reload()">' + esc(t("common.reload")) + "</button></p></main>";
  }

  /** Static texts of the app shell (navigation, search, menus) in the current language. */
  function applyShell() {
    G6C.i18n.apply();
    document.querySelectorAll("[data-mod-key]").forEach(function (k) { k.textContent = G6C.utils.isMac ? "⌘" : t("common.ctrl"); });
  }

  function boot() {
    var problems = D.check();
    if (problems.length) { fatal(t("fatal.title"), problems.join("\n") + "\n\n" + t("fatal.fix")); return; }
    D.init();
    var info = G6C.store.init();
    G6C.i18n.set(G6C.store.get().settings.locale);

    viewEl = document.getElementById("view");
    applyShell();
    G6C.palette.init();
    G6C.dialog.init();
    bindEvents();
    G6C.store.subscribe(function (state, change) {
      if (change && change.saveError) { G6C.toast(t("app.saveFailed", { error: change.saveError }), "error"); return; }
      refresh();
    });
    G6C.router.start(onRoute);
    // Phone ↔ wide screen: lists switch between compact and detailed
    G6C.ui.onPhoneChange(function () { refresh(); });

    if (info.source === "v1") G6C.toast(t("app.fromV1"), "ok", { label: t("nav.settings"), run: function () { G6C.router.go("settings"); } });
    else if (info.source === "legacy") G6C.toast(t("app.fromLegacy"));
    if (!G6C.storage.available) G6C.toast(t("app.noStorage"), "error");

    // Load the image gallery (async, doesn't block startup)
    if (G6C.media.available) G6C.media.load().then(function () { if (G6C.media.count()) refresh(); });
    registerServiceWorker();
  }

  /* ---------- Rendering ---------- */

  function onRoute(route) {
    var st = G6C.store.get();
    if (!route.view) {
      G6C.router.replace(G6C.router.VIEWS.indexOf(st.ui.view) >= 0 ? st.ui.view : "today");
      return;
    }
    var changedView = !currentRoute || currentRoute.view !== route.view;
    var prevMission = currentRoute && currentRoute.view === "story" ? currentRoute.params[1] : null;
    var newMission = route.view === "story" && route.params[1] && route.params[1] !== prevMission;
    var closedMission = route.view === "story" && !route.params[1] && prevMission;
    currentRoute = route;
    if (st.ui.view !== route.view) G6C.store.setUi({ view: route.view }, { silent: true });
    closeMore();
    render({ resetScroll: changedView, resetDetail: newMission });
    if (changedView) viewEl.focus({ preventScroll: true });

    var mobile = window.matchMedia("(max-width: 899px)").matches;
    if (newMission) {
      if (mobile) { window.scrollTo(0, 0); var h = document.getElementById("detail-title"); if (h) h.focus({ preventScroll: true }); }
      else scrollRowIntoView(route.params[1]);
    }
    if (closedMission) scrollRowIntoView(prevMission, true);

    // Jump target in Settings, e.g. #/settings/gamertag
    if (route.view === "settings" && route.params[0]) {
      var section = document.getElementById(route.params[0]);
      if (section && viewEl.contains(section)) {
        section.scrollIntoView({ block: "center" });
        var field = section.querySelector("input, select, button");
        if (field) field.focus({ preventScroll: true });
      }
    }
  }

  function scrollRowIntoView(id, focus) {
    var row = viewEl.querySelector('[data-nav-row][data-id="' + id + '"]');
    if (!row) return;
    var r = row.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight - 80) row.scrollIntoView({ block: "center" });
    if (focus) { var a = row.querySelector(".mrow__link"); if (a) a.focus({ preventScroll: true }); }
  }

  function render(opts) {
    var route = currentRoute;
    var view = G6C.views[route.view];
    var scrollY = window.scrollY;
    var detail = viewEl.querySelector(".split__detail");
    var detailScroll = detail ? detail.scrollTop : 0;

    // Remember focus (e.g. a search field) so typing and keyboard use aren't interrupted
    var active = document.activeElement;
    var fkey = active && active.getAttribute && active.getAttribute("data-fkey");
    var sel = fkey && typeof active.selectionStart === "number" ? [active.selectionStart, active.selectionEnd] : null;
    // Take the open/closed state straight from the DOM: the "toggle" event only fires in the next task
    viewEl.querySelectorAll("details[data-section]").forEach(function (d) { G6C.session.openSections[d.getAttribute("data-section")] = d.open; });

    try {
      viewEl.innerHTML = view.render(route.params);
    } catch (e) {
      console.error(e);
      viewEl.innerHTML = '<div class="page"><div class="panel">' + G6C.ui.empty("alert", t("app.viewError"), t("app.viewErrorText", { error: String(e && e.message || e) }),
        G6C.ui.button({ label: t("common.reload"), icon: "rotate", kind: "ghost", action: "reload" })) + "</div></div>";
    }

    document.title = view.title + " – " + G6C.appName;
    updateShell();
    G6C.slider.mount(viewEl);

    window.scrollTo(0, opts && opts.resetScroll ? 0 : scrollY);
    // Sub-tabs scroll sideways on phones: keep the active one in view
    var tab = viewEl.querySelector('.subtabs [aria-current="page"]');
    if (tab) {
      var bar = tab.parentNode.getBoundingClientRect(), tr = tab.getBoundingClientRect();
      if (tr.right > bar.right || tr.left < bar.left) tab.parentNode.scrollLeft += tr.left - bar.left - 16;
    }
    var newDetail = viewEl.querySelector(".split__detail");
    if (newDetail) newDetail.scrollTop = opts && opts.resetDetail ? 0 : detailScroll;

    if (fkey) {
      var again = viewEl.querySelector('[data-fkey="' + fkey + '"]');
      if (again) { again.focus({ preventScroll: true }); if (sel) try { again.setSelectionRange(sel[0], sel[1]); } catch (e) { /* type=search/number */ } }
    }
  }

  function refresh() {
    if (!currentRoute) return;
    render({ resetScroll: false, resetDetail: false });
  }

  function updateShell() {
    var st = G6C.store.get();
    var tot = D.totals(st);
    document.querySelectorAll("[data-view]").forEach(function (a) {
      if (a.getAttribute("data-view") === currentRoute.view) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    var more = document.getElementById("tab-more");
    if (more) more.classList.toggle("is-active", ["finds", "completion", "settings", "about"].indexOf(currentRoute.view) >= 0);
    setText("nav-count-story", tot.mainDone + "/" + tot.main);
    var open = tot.missables - tot.missablesDone - tot.missablesMissed;
    setText("nav-count-missables", String(open));
    var fs = D.findStats(st);
    setText("nav-count-finds", fs.done + "/" + fs.total);
    var od = D.overdue(st).length;
    document.querySelectorAll("[data-alert]").forEach(function (b) {
      b.hidden = !od; b.textContent = od; b.title = t("app.overdue", { n: od });
    });
    var due = D.archiveDue(st).length;
    document.querySelectorAll("[data-save-due]").forEach(function (b) { b.hidden = !due; b.title = t("app.saveDue", { n: due }); });
    var sp = document.getElementById("sidebar-progress");
    if (sp) {
      var cur = D.currentChapter(st);
      sp.innerHTML = '<span class="sidebar-progress__label">' + G6C.utils.esc(t("common.chapterRegion", { n: cur.number, region: cur.region })) + '</span><span class="sidebar-progress__value">' + G6C.utils.esc(t("common.percent", { n: G6C.utils.percent(tot.mainDone, tot.main) })) + "</span>" +
        G6C.ui.progress(tot.mainDone, tot.main, t("app.storyTotal"));
    }
  }

  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  /** Update a 100% row while typing, without redrawing the view. */
  var refreshLater = G6C.utils.debounce(function () { refresh(); }, 900);
  function updateRequirement(input) {
    var r = D.requirementById[input.getAttribute("data-id")];
    var row = document.getElementById("req-row-" + r.id);
    if (!row) return;
    var v = D.requirementValue(G6C.store.get(), r);
    row.classList.toggle("is-done", v >= r.target);
    var bar = row.querySelector(".progress__bar");
    if (bar) bar.style.setProperty("--p", G6C.utils.percent(Math.min(v, r.target), r.target) + "%");
    refreshLater();
  }

  /* ---------- Mobile: "More" menu ---------- */

  function openMore() {
    var s = document.getElementById("more-sheet");
    if (!s || !s.hidden) return;
    s.hidden = false;
    document.documentElement.classList.add("has-modal");
    document.getElementById("tab-more").setAttribute("aria-expanded", "true");
    var first = s.querySelector("a, button");
    if (first) first.focus();
  }
  function closeMore() {
    var s = document.getElementById("more-sheet");
    if (!s || s.hidden) return;
    s.hidden = true;
    document.documentElement.classList.remove("has-modal");
    var b = document.getElementById("tab-more");
    b.setAttribute("aria-expanded", "false");
    if (s.contains(document.activeElement) || document.activeElement === document.body) b.focus({ preventScroll: true });
  }

  /* ---------- Story: keyboard ---------- */

  function navRows() { return Array.prototype.slice.call(viewEl.querySelectorAll("[data-nav-row]")); }
  function keyNav(dir) {
    var rows = navRows();
    if (!rows.length) return;
    var cur = currentRoute.params[1];
    var idx = rows.findIndex(function (r) { return r.getAttribute("data-id") === cur; });
    var next = rows[Math.max(0, Math.min(rows.length - 1, idx < 0 ? 0 : idx + dir))];
    var id = next.getAttribute("data-id");
    G6C.router.replace("story", D.missionById[id].chapter, id);
    var a = viewEl.querySelector('[data-nav-row][data-id="' + id + '"] .mrow__link');
    if (a) a.focus({ preventScroll: true });
    scrollRowIntoView(id);
  }

  /* ---------- Events (delegation) ---------- */

  var armed = {};
  function confirmTwice(target, key, label, run) {
    if (!armed[key]) {
      armed[key] = setTimeout(function () { delete armed[key]; refresh(); }, 4000);
      target.classList.add("is-armed");
      target.querySelector("span").textContent = label;
      return;
    }
    clearTimeout(armed[key]); delete armed[key];
    run();
  }

  function handleAction(target) {
    var action = target.getAttribute("data-action");
    var id = target.getAttribute("data-id");
    var value = target.getAttribute("data-value");
    var st = G6C.store.get();

    switch (action) {
      case "toggle-mission": G6C.actions.toggleMission(id); break;
      case "toggle-missable":
        // A missable that is an optional mission is ticked as that mission – one state for both
        var mx = D.missableById[id];
        if (mx && mx.doneWithMission) G6C.actions.toggleMission(mx.doneWithMission);
        else G6C.store.toggleMissable(id);
        break;
      case "toggle-find": G6C.store.toggleFind(id); break;
      case "toggle-trophy": G6C.store.toggleTrophy(id); break;
      case "toggle-side":
        var se = D.sideMissionById[id];
        if (se && se.mission.missionId) G6C.actions.toggleMission(se.mission.missionId);
        else G6C.store.toggleSide(id);
        break;
      case "miss":
        G6C.store.setMissed(id, true);
        G6C.toast(t("app.markedMissed"), "ok", { label: t("common.undo"), run: function () { G6C.store.setMissed(id, false); } });
        break;
      case "unmiss": G6C.store.setMissed(id, false); break;
      case "miss-overdue": G6C.actions.markMissed(D.overdue(st).map(function (x) { return x.id; })); break;

      case "record-save": G6C.actions.recordSave(id); break;
      case "edit-save": G6C.actions.editSave(id); break;
      case "clear-save": G6C.actions.clearSave(id); break;

      case "mission-filter": G6C.store.setUi({ missionFilter: value }); break;
      case "only-open": G6C.store.setUi({ onlyOpen: !st.ui.onlyOpen }); break;
      case "show-steps": G6C.store.setSetting("showSteps", !st.settings.showSteps); break;
      case "missable-chapter": G6C.router.go("missables", Number(value)); break;
      case "missable-kind":
        var kinds = st.ui.missableKinds.slice();
        var k = kinds.indexOf(value);
        if (k >= 0) kinds.splice(k, 1); else kinds.push(value);
        G6C.store.setUi({ missableKinds: kinds });
        break;
      case "missables-only-open": G6C.store.setUi({ missablesOnlyOpen: !st.ui.missablesOnlyOpen }); break;
      case "ultimate-only": G6C.store.setUi({ ultimateOnly: !st.ui.ultimateOnly }); break;
      case "reset-missable-filters":
        G6C.session.missablesSearch = "";
        G6C.store.setUi({ missableKinds: [], missablesOnlyOpen: false, ultimateOnly: false });
        break;
      case "finds-only-open": G6C.store.setUi({ findsOnlyOpen: !st.ui.findsOnlyOpen }); break;
      case "trophy-filter": G6C.store.setUi({ trophyFilter: value }); break;
      case "clear-search":
        if (id === "story") G6C.session.storySearch = "";
        if (id === "finds") G6C.session.findsSearch = "";
        refresh();
        break;

      case "reveal": G6C.session.revealed[id] = true; refresh(); break;
      case "decide": G6C.actions.decide(id, value); break;
      case "mx-toggle":
        var mk = "mx:" + id;
        G6C.session.openSections[mk] = target.getAttribute("aria-expanded") !== "true";
        refresh();
        break;
      case "reveal-all": G6C.session.revealAll = !G6C.session.revealAll; refresh(); break;
      case "reveal-chapter": G6C.session.revealedChapters[Number(id)] = true; refresh(); break;

      case "set-spoiler":
        G6C.session.revealed = {};
        G6C.session.revealAll = false;
        G6C.store.setSetting("spoiler", value);
        break;
      case "set-lang": G6C.store.setSetting("titleLang", value); break;
      case "set-locale":
        if (!G6C.i18n.isSupported(value) || value === G6C.i18n.locale()) break;
        G6C.i18n.set(value);
        applyShell();
        G6C.store.setSetting("locale", value);
        break;
      case "set-artwork": G6C.store.setSetting("artwork", !st.settings.artwork); break;
      case "set-artmode": G6C.store.setSetting("artworkMode", value); break;
      case "art-remove":
        G6C.media.remove(Number(id)).then(function () { G6C.toast(t("app.imageRemoved")); refresh(); }).catch(function (err) { G6C.toast(err.message, "error"); });
        break;
      case "art-clear":
        confirmTwice(target, "art", t("app.confirmClearImages"), function () {
          G6C.media.clear().then(function () { G6C.toast(t("app.imagesRemoved")); refresh(); }).catch(function (err) { G6C.toast(err.message, "error"); });
        });
        break;

      case "export":
        G6C.utils.download("story-companion-backup-" + new Date().toISOString().slice(0, 10) + ".json", G6C.store.exportJSON());
        G6C.toast(t("app.exported"));
        break;
      case "restore-v1":
        confirmTwice(target, "v1", t("app.confirmV1"), function () {
          try { var r = G6C.store.restoreV1(); G6C.toast(t("app.v1Restored", { missions: r.missions, saves: r.saves })); }
          catch (err) { G6C.toast(err.message, "error"); }
        });
        break;
      case "restore-backup":
        confirmTwice(target, "backup", t("app.confirmBackup"), function () {
          try { G6C.store.restoreBackup(); G6C.toast(t("app.backupRestored")); }
          catch (err) { G6C.toast(err.message, "error"); }
        });
        break;
      case "reset":
        confirmTwice(target, "reset", t("app.confirmReset"), function () {
          G6C.session.revealed = {};
          G6C.session.revealAll = false;
          G6C.store.reset();
          G6C.toast(t("app.resetDone"));
        });
        break;

      case "install":
        if (G6C.session.installPrompt) {
          G6C.session.installPrompt.prompt();
          G6C.session.installPrompt.userChoice.then(function () { G6C.session.installPrompt = null; refresh(); });
        }
        break;
      case "open-palette": G6C.palette.open(); break;
      case "open-more": openMore(); break;
      case "close-more": closeMore(); break;
      case "reload": location.reload(); break;
    }
  }

  function bindEvents() {
    // Only clicks inside the app shell – the dialog and the palette handle their own
    document.getElementById("app").addEventListener("click", function (e) {
      var target = e.target.closest("[data-action]");
      if (!target || target.disabled) return;
      if (target.tagName === "INPUT" || target.tagName === "SELECT") return; // handled via "change"
      if (target.closest("label") && target.tagName !== "BUTTON") return;
      handleAction(target);
    });

    var sheet = document.getElementById("more-sheet");
    sheet.addEventListener("mousedown", function (e) { if (e.target.id === "more-sheet") closeMore(); });
    // Keep focus inside the sheet (aria-modal), like the dialog
    sheet.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var list = Array.prototype.slice.call(sheet.querySelectorAll("a, button"));
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    // Print collapsed walkthroughs too, then collapse them again
    window.addEventListener("beforeprint", function () {
      document.querySelectorAll("details.row__more:not([open])").forEach(function (d) { d.setAttribute("data-print-open", ""); d.open = true; });
    });
    window.addEventListener("afterprint", function () {
      document.querySelectorAll("details[data-print-open]").forEach(function (d) { d.removeAttribute("data-print-open"); d.open = false; });
    });

    document.addEventListener("toggle", function (e) {
      var d = e.target;
      if (d.tagName === "DETAILS" && d.getAttribute("data-section")) G6C.session.openSections[d.getAttribute("data-section")] = d.open;
    }, true);

    document.addEventListener("change", function (e) {
      var el = e.target;
      var action = el.getAttribute && el.getAttribute("data-action");
      if (action === "import" && el.files && el.files[0]) {
        G6C.utils.readFileAsText(el.files[0]).then(function (text) {
          var r = G6C.store.importJSON(text);
          G6C.toast(t("app.imported", r));
        }).catch(function (err) {
          G6C.toast(err.message || t("app.importFailed"), "error");
        }).then(function () { el.value = ""; });
      }
      if (action === "art-add" && el.files && el.files.length) {
        var status = document.querySelector("[data-art-status]");
        var total = el.files.length;
        if (status) status.textContent = t("app.importing", { done: 0, total: total });
        G6C.media.add(el.files, function (done) { if (status) status.textContent = t("app.importing", { done: done, total: total }); })
          .then(function (r) {
            var msg = t("app.imagesAdded", { n: r.added });
            if (r.skipped) msg += " " + t("app.imagesSkipped", { n: r.skipped, errors: r.errors.slice(0, 2).join("; ") + (r.errors.length > 2 ? " …" : "") });
            G6C.toast(msg, r.added ? "ok" : "error");
            refresh();
          })
          .catch(function (err) { G6C.toast(err.message || t("app.imagesFailed"), "error"); refresh(); })
          .then(function () { el.value = ""; });
      }
      if (action === "art-region") {
        G6C.media.setRegion(Number(el.getAttribute("data-id")), el.value).then(function () { refresh(); }).catch(function (err) { G6C.toast(err.message, "error"); });
      }
    });

    var searchLater = G6C.utils.debounce(function () { refresh(); }, 120);
    document.addEventListener("input", function (e) {
      var el = e.target;
      var kind = el.getAttribute && el.getAttribute("data-input");
      if (kind === "story-search") { G6C.session.storySearch = el.value; searchLater(); }
      if (kind === "missables-search") { G6C.session.missablesSearch = el.value; searchLater(); }
      if (kind === "finds-search") { G6C.session.findsSearch = el.value; searchLater(); }
      if (kind === "gamertag") {
        var res = G6C.store.checkGamertag(el.value);
        var gs = document.querySelector("[data-gt-status]");
        el.setAttribute("aria-invalid", res.ok ? "false" : "true");
        if (gs) { gs.textContent = res.ok ? (res.value ? t("app.gamertagSaved") : t("app.gamertagEmpty")) : res.error; gs.classList.toggle("field__error", !res.ok); }
        if (res.ok) G6C.store.update(function (st2) { st2.settings.gamertag = res.value; }, { silent: true });
      }
      if (kind === "completion") {
        var n = Number(el.value);
        var bad = el.value !== "" && (!isFinite(n) || n < 0 || Math.floor(n) !== n);
        el.setAttribute("aria-invalid", bad ? "true" : "false");
        el.title = bad ? t("app.wholeNumber") : "";
        if (!bad) { G6C.store.setCompletion(el.getAttribute("data-id"), el.value, { silent: true }); updateRequirement(el); }
      }
    });

    document.addEventListener("keydown", function (e) {
      var tag = (e.target.tagName || "").toLowerCase();
      var typing = tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable;

      if (G6C.dialog.isOpen()) return; // the dialog has its own keyboard handling
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); G6C.palette.open(); return; }
      if (e.key === "Escape") { G6C.palette.close(); closeMore(); return; }
      if (typing) return;
      if (e.key === "/") { e.preventDefault(); G6C.palette.open(); return; }
      // e.code instead of e.key: on a Mac, Option+digit yields a special character (e.g. "™")
      var digit = /^Digit([1-8])$/.exec(e.code || "");
      if (e.altKey && digit) { e.preventDefault(); G6C.router.go(G6C.router.VIEWS[Number(digit[1]) - 1]); return; }

      if (currentRoute && currentRoute.view === "story" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); keyNav(1); }
        else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); keyNav(-1); }
        else if (e.key === "x" && currentRoute.params[1]) { e.preventDefault(); G6C.actions.toggleMission(currentRoute.params[1]); }
      }
    });

    window.addEventListener("error", function (e) { console.error("[G6C]", e.error || e.message); });
  }

  /* ---------- Offline / Installation ---------- */

  // Install as an app (Chrome, Edge, Android): keep the event, offer a button in Settings
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); G6C.session.installPrompt = e; if (currentRoute && currentRoute.view === "settings") refresh(); });
  window.addEventListener("appinstalled", function () { G6C.session.installPrompt = null; G6C.toast(t("app.installed")); refresh(); });

  function registerServiceWorker() {
    var servable = location.protocol === "http:" || location.protocol === "https:";
    if (!servable || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("service-worker.js").catch(function (err) {
      console.warn("[G6C] Service worker not registered:", err);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.G6C);
