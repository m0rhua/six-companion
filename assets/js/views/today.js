/**
 * View: Today.
 * Answers three questions at a glance:
 *   1. Which mission is up next?
 *   2. Which save do I create or overwrite first – and where is it in the list?
 *   3. What could I miss right now?
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data, ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t;

  /** Save advice, worded the way you need it in the game. */
  function adviceHtml(advice) {
    var tg = advice.target, r = tg.role, role = D.tx(r, "title");
    if (advice.kind === "chained") {
      var back = tg.mode === "overwrite" ? t("advice.chainedBack", { role: role, n: tg.position }) : t("advice.chainedMissing", { role: role });
      return '<div class="advice">' + icon("lock", 18) +
        '<div class="advice__text"><span class="advice__head">' + esc(t("advice.chainedHead")) + "</span><strong>" + esc(t("advice.chainedText", { mission: D.missionTitle(advice.ponr.id) })) + "</strong><span>" + esc(back) + "</span></div></div>";
    }
    var head = t(advice.kind === "pre" ? "advice.headPre" : advice.kind === "flex" ? "advice.headFlex" : "advice.head");
    var what, where;
    if (tg.mode === "new") {
      what = t("advice.newSave", { role: role });
      where = t("advice.newSaveWhere");
    } else {
      what = t("advice.overwrite", { role: role });
      where = t("advice.overwriteWhere", { n: tg.position, label: tg.rec ? ": " + (D.saveLabel(tg.rec) || t("save.noDetails")) : "" });
    }
    return '<div class="advice">' + icon("saves", 18) +
      '<div class="advice__text"><span class="advice__head">' + esc(head) + '</span><strong>' + esc(what) + "</strong><span>" + esc(where) + "</span></div>" +
      ui.button({ label: t("advice.saved"), icon: "check", kind: "glass", action: "record-save", data: { id: r.id }, fkey: "record-save:" + r.id }) +
      "</div>";
  }

  /** Hero image layer: the user's pictures for the chapter (or all of them). */
  function media(st, chapterNo) {
    if (!st.settings.artwork || !G6C.media.count()) {
      return { has: false, html: "" };
    }
    var list = G6C.media.forChapter(chapterNo, st.settings.artworkMode);
    var key = chapterNo + ":" + st.settings.artworkMode + ":" + list.map(function (it) { return it.id; }).join(",");
    return { has: true, html: G6C.slider.html(list, key) };
  }
  var heroMedia = { has: false, html: "" };

  /** Greeting by time of day, with the gamertag from Settings. */
  function greetingText(st, now) {
    var h = now.getHours();
    var key = h >= 5 && h < 11 ? "greeting.morning" : h >= 11 && h < 18 ? "greeting.day" : "greeting.evening";
    return st.settings.gamertag ? t(key + "Name", { name: st.settings.gamertag }) : t(key);
  }
  function clockText(now) { return now.toLocaleTimeString(G6C.i18n.tag(), { hour: "numeric", minute: "2-digit" }); }
  function dateText(now) { return now.toLocaleDateString(G6C.i18n.tag(), { weekday: "long", day: "numeric", month: "long" }); }

  function greeting(st) {
    var now = new Date();
    return '<header class="greeting"><h1 class="greeting__title" data-greeting>' + esc(greetingText(st, now)) + "</h1>" +
      (st.settings.gamertag ? "" : '<a class="greeting__hint link" href="' + G6C.router.href("settings", "gamertag") + '">' + esc(t("greeting.addGamertag")) + "</a>") +
      '<p class="greeting__clock"><time data-clock datetime="' + now.toISOString() + '">' + esc(clockText(now)) + "</time>" +
      "<span data-clock-date>" + esc(dateText(now)) + "</span></p></header>";
  }

  /** Update clock, date and greeting on the minute without re-rendering the view. */
  var clockTimer = null;
  function tick() {
    clearTimeout(clockTimer);
    var clock = document.querySelector("[data-clock]");
    if (clock) {
      var now = new Date();
      clock.textContent = clockText(now);
      clock.setAttribute("datetime", now.toISOString());
      var date = document.querySelector("[data-clock-date]");
      if (date) date.textContent = dateText(now);
      var title = document.querySelector("[data-greeting]");
      if (title) title.textContent = greetingText(G6C.store.get(), now);
    }
    clockTimer = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  }
  tick();
  // Background tabs throttle timers: catch up right away when coming back
  document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(); });

  /** The next main missions after m – skipping chapters hidden by strict spoiler protection. */
  function upcoming(st, m, count) {
    var out = [], after = false;
    for (var i = 0; i < D.raw.chapters.length && out.length < count; i++) {
      var no = D.raw.chapters[i].number;
      if (after && D.isChapterLocked(st, no)) break;
      var list = D.missionsByChapter[no];
      for (var j = 0; j < list.length && out.length < count; j++) {
        if (list[j] === m) { after = true; continue; }
        if (after && list[j].type === "main" && !st.missions[list[j].id]) out.push(list[j]);
      }
    }
    return out;
  }

  function nextPreview(st, m) {
    var list = upcoming(st, m, 2);
    if (!list.length) return "";
    return '<div class="hero__next"><span class="hero__next-label" id="hero-next">' + esc(t("hero.after")) + '</span><ol aria-labelledby="hero-next">' + list.map(function (x) {
      var ch = D.chapterByNo[x.chapter];
      var mark = x.id === ch.pointOfNoReturn ? icon("flag", 12, t("common.ponr")) : "";
      return '<li><a href="' + ui.missionHref(x.id) + '"><b>' + D.mainNumber[x.id] + "</b>" + (x.chapter !== m.chapter ? '<span class="hero__next-ch">' + esc(t("hero.chapterShort", { n: x.chapter })) + "</span>" : "") +
        "<span>" + esc(D.titles(x, st.settings.titleLang).primary) + "</span>" + mark + "</a></li>";
    }).join("") + "</ol></div>";
  }

  function hero(st, m) {
    var ch = D.chapterByNo[m.chapter];
    var ti = D.titles(m, st.settings.titleLang);
    var goal = D.goal(m);
    var flags = [];
    if (m.id === ch.pointOfNoReturn) flags.push(ui.tag(t("common.ponr"), "danger-solid", "flag"));
    if (m.flags.indexOf("choice") >= 0) flags.push(ui.tag(t("hero.choice"), "glass", "choice"));
    if (m.id === ch.finale) flags.push(ui.tag(t("hero.finale"), "glass", "milestone"));
    if (m.protagonist) flags.push(ui.tag(D.PROTAGONIST_LABEL[m.protagonist], "glass", m.protagonist === "both" || m.protagonist === "either" ? "users" : "user"));
    var advice = D.saveAdviceFor(st, m);
    return '<section class="hero' + (heroMedia.has ? " hero--photo" : " hero--ch" + m.chapter) + '" aria-labelledby="hero-title" data-hero>' + heroMedia.html +
      '<div class="hero__content">' +
        '<p class="hero__kicker">' + esc(t("hero.kicker", { n: D.mainNumber[m.id], total: D.raw.meta.game.mainMissions, chapter: ch.number, region: ch.region })) + "</p>" +
        '<h2 class="hero__title" id="hero-title">' + esc(ti.primary) + "</h2>" +
        (ti.secondary ? '<p class="hero__sub">' + esc(ti.secondary) + "</p>" : "") +
        (goal ? '<p class="hero__goal">' + icon("pin", 14) + esc(goal) + "</p>" : "") +
        (flags.length ? '<div class="hero__flags">' + flags.join("") + "</div>" : "") +
        '<div class="hero__actions">' +
          ui.button({ label: t("hero.done"), icon: "check", kind: "primary", action: "toggle-mission", data: { id: m.id }, fkey: "hero-done" }) +
          ui.button({ label: t("hero.details"), icon: "chevron-right", kind: "glass", href: ui.missionHref(m.id) }) +
        "</div>" +
        nextPreview(st, m) +
      "</div>" +
      adviceHtml(advice) +
      "</section>";
  }

  function heroDone(st) {
    var post = st.saves.post;
    return '<section class="hero hero--done' + (heroMedia.has ? " hero--photo" : " hero--ch5") + '" data-hero>' + heroMedia.html + '<div class="hero__content">' +
      '<p class="hero__kicker">' + esc(t("hero.allDone", { n: D.raw.meta.game.mainMissions })) + "</p>" +
      '<h2 class="hero__title">' + esc(t("hero.storyDone")) + "</h2>" +
      '<p class="hero__sub">' + esc(t("hero.storyDoneText")) + "</p>" +
      '<div class="hero__actions">' + (post ? "" : ui.button({ label: t("hero.postCreated", { role: D.tx(D.roleById.post, "title") }), icon: "check", kind: "primary", action: "record-save", data: { id: "post" } })) +
      ui.button({ label: t("hero.toChecklist"), icon: "completion", kind: "glass", href: G6C.router.href("completion", "checklist") }) + "</div></div></section>";
  }

  /** "Before you play on": due missables, choices, archive saves, probably missed items. */
  function agenda(st, m) {
    var parts = [];
    var due = m ? D.dueAt(st, m.id) : [];
    var decisions = m ? D.pendingDecisions(st, m.id) : [];
    var archives = D.archiveDue(st).filter(function (a) { return !(m && a.reason === "pre" && D.saveAdviceFor(st, m).kind === "pre"); });
    var overdue = D.overdue(st);

    archives.forEach(function (a) {
      var txt = t(a.reason === "start" ? "agenda.archiveStart" : a.reason === "post" ? "agenda.archivePost" : "agenda.archivePre");
      parts.push('<li class="row row--task">' + icon(ui.roleIcon(a.role), 18) +
        '<div class="row__main"><span class="row__title">' + esc(t("agenda.newSave", { role: D.tx(a.role, "title") })) + '</span><span class="row__text">' + esc(txt) + "</span></div>" +
        '<div class="row__aside">' + ui.button({ label: t("toast.created"), icon: "check", size: "sm", action: "record-save", data: { id: a.role.id } }) + "</div></li>");
    });

    var list = decisions.map(function (d) { return ui.decisionRow(d, st, { sources: false, compact: true, showMission: false }); }).join("") +
      due.map(function (x) { return ui.missableRow(x, st, { sources: false, compact: true }); }).join("");
    var open = due.length + decisions.length;
    var html = "";
    html += ui.sectionHead(t("agenda.title"), open ? esc(t("common.open", { n: open })) : "");
    if (!open && !parts.length) {
      html += '<div class="panel">' + ui.empty("ok", t("agenda.emptyTitle"), t("agenda.emptyText")) + "</div>";
    } else {
      html += '<div class="panel"><ul class="list">' + parts.join("") + list + "</ul></div>";
    }

    if (overdue.length) {
      html += ui.sectionHead(t("missable.overdue"), overdue.length + "", overdue.length > 1 ? ui.button({ label: t("agenda.markAllMissed"), icon: "missed", kind: "quiet", size: "sm", action: "miss-overdue" }) : "", 3) +
        '<div class="panel panel--danger"><p class="panel__note">' + esc(t("agenda.overdueNote")) + '</p><ul class="list">' +
        overdue.map(function (x) { return ui.missableRow(x, st, { sources: false, compact: true }); }).join("") + "</ul></div>";
    }
    return html;
  }

  function progressPanel(st) {
    var cur = D.currentChapter(st);
    var rows = D.raw.chapters.map(function (c) {
      var s = D.chapterStats(st, c.number);
      var locked = D.isChapterLocked(st, c.number);
      return '<li class="chapter-row' + (c.number === cur.number ? " is-current" : "") + (s.complete ? " is-done" : "") + '">' +
        '<a href="' + G6C.router.href("story", c.number) + '" class="chapter-row__link">' +
        '<span class="chapter-row__no">' + c.number + "</span>" +
        '<span class="chapter-row__name">' + (locked ? esc(t("common.hidden")) : esc(c.region)) + "</span>" +
        '<span class="chapter-row__count">' + s.mainDone + "/" + s.main + "</span>" +
        ui.progress(s.mainDone, s.main, t("common.chapterN", { n: c.number })) + "</a></li>";
    }).join("");
    var tot = D.totals(st), fs = D.findStats(st), tr = D.trophyStats(st), cp = D.completionStats(st);
    var stats = [
      [t("progress.main"), tot.mainDone + " / " + tot.main, "story"],
      [t("progress.missablesOpen"), String(tot.missables - tot.missablesDone - tot.missablesMissed), "missables"],
      [t("progress.finds"), fs.done + " / " + fs.total, "finds"],
      [t("progress.trophies"), tr.done + " / " + tr.total, "completion"],
      [t("progress.completion"), cp.done + " / " + cp.total, "completion"]
    ].map(function (s) {
      return '<li><a href="' + G6C.router.href(s[2]) + '"><span>' + esc(s[0]) + "</span><b>" + esc(s[1]) + "</b></a></li>";
    }).join("");
    return ui.sectionHead(t("common.progress")) + '<div class="panel"><ol class="chapter-rows">' + rows + '</ol><ul class="stat-list">' + stats + "</ul></div>";
  }

  function chapterEndPanel(st, m) {
    if (!m) return "";
    var ch = D.chapterByNo[m.chapter];
    // Don't repeat what's already under "Before you play on"
    var due = D.dueAt(st, m.id).map(function (x) { return x.id; });
    var open = (D.missablesByChapter[ch.number] || []).filter(function (x) { return x.kind === "chapter-end" && D.isMissableOpen(st, x.id) && due.indexOf(x.id) < 0; });
    if (!open.length) return "";
    return ui.sectionHead(D.KIND_LABEL["chapter-end"], esc(t("common.open", { n: open.length })), ui.button({ label: t("common.all"), kind: "quiet", size: "sm", href: G6C.router.href("missables", ch.number) }), 3) +
      '<div class="panel"><p class="panel__note">' + icon("flag", 14) + esc(t("agenda.chapterEndNote", { mission: D.missionTitle(ch.pointOfNoReturn) })) + '</p><ul class="list list--compact">' +
      open.slice(0, 5).map(function (x) { return ui.missableRow(x, st, { sources: false, showDeadline: false, compact: true }); }).join("") + "</ul></div>";
  }

  G6C.views.today = {
    get title() { return t("nav.today"); },
    render: function () {
      var st = G6C.store.get();
      var m = D.nextMission(st);
      heroMedia = media(st, m ? m.chapter : 5);
      return '<div class="page page--today">' + greeting(st) +
        (m ? hero(st, m) : heroDone(st)) +
        '<div class="today-grid"><div class="today-grid__main">' + agenda(st, m) + chapterEndPanel(st, m) + "</div>" +
        '<aside class="today-grid__side">' + progressPanel(st) + "</aside></div></div>";
    }
  };
})(window.G6C);
