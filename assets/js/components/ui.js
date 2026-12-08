/**
 * Reusable UI building blocks (they return HTML strings).
 * All data text goes through esc(). Interaction goes through data-action.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data;
  var ui = G6C.ui;
  var icon = G6C.icon;
  var t = G6C.t;

  function attrs(o) {
    return Object.keys(o || {}).filter(function (k) { return o[k] !== undefined && o[k] !== null && o[k] !== false; }).map(function (k) {
      return o[k] === true ? " " + k : " " + k + '="' + esc(o[k]) + '"';
    }).join("");
  }

  /** Button. o: { label, icon, kind: primary|ghost|danger|quiet, size: sm, action, data:{}, title, iconOnly, href } */
  ui.button = function (o) {
    var cls = "btn" + (o.kind ? " btn--" + o.kind : "") + (o.size ? " btn--" + o.size : "") + (o.iconOnly ? " btn--icon" : "") + (o.cls ? " " + o.cls : "");
    var a = { "class": cls, "data-action": o.action, title: o.title || (o.iconOnly ? o.label : null), "aria-label": o.iconOnly ? o.label : null, "data-fkey": o.fkey, disabled: o.disabled, "aria-pressed": o.pressed };
    Object.keys(o.data || {}).forEach(function (k) { a["data-" + k] = o.data[k]; });
    var inner = (o.icon ? icon(o.icon, o.size === "sm" ? 14 : 16) : "") + (o.iconOnly ? "" : "<span>" + esc(o.label) + "</span>");
    if (o.href) return "<a" + attrs({ "class": cls, href: o.href, title: a.title, "aria-label": a["aria-label"] }) + ">" + inner + "</a>";
    return '<button type="button"' + attrs(a) + ">" + inner + "</button>";
  };

  ui.tag = function (text, tone, ic) {
    return '<span class="tag' + (tone ? " tag--" + tone : "") + '">' + (ic ? icon(ic, 12) : "") + esc(text) + "</span>";
  };

  /** Marker like the in-game map legend: main = pink, optional = black/pink, side task = purple. */
  ui.marker = function (m) {
    return '<span class="marker marker--' + m.type + '">' + esc(D.TYPE_LABEL[m.type]) + "</span>";
  };

  ui.confidence = function (c) {
    if (!c || c === "confirmed") return "";
    return ui.tag(D.CONFIDENCE_LABEL[c], c === "disputed" ? "amber" : "muted", c === "disputed" ? "help" : null);
  };

  /** Progress bar. */
  ui.progress = function (done, total, label, tone) {
    var pct = G6C.utils.percent(done, total);
    return '<div class="progress' + (tone ? " progress--" + tone : "") + '" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + done + '" aria-label="' + esc(label || t("common.progress")) + '">' +
      '<span class="progress__bar" style="--p:' + pct + '%"></span></div>';
  };

  ui.callout = function (tone, title, bodyHtml, ic) {
    var I = { warn: "alert", danger: "missed", info: "info", ok: "ok" };
    return '<div class="callout callout--' + tone + '" role="' + (tone === "danger" ? "alert" : "note") + '">' + icon(ic || I[tone] || "info", 18) +
      '<div class="callout__body">' + (title ? "<strong>" + esc(title) + "</strong>" : "") + (bodyHtml ? "<div>" + bodyHtml + "</div>" : "") + "</div></div>";
  };

  ui.sectionHead = function (title, metaHtml, actionsHtml, level) {
    var h = level || 2;
    return '<div class="section-head"><h' + h + ' class="section-head__title">' + esc(title) + "</h" + h + ">" +
      (metaHtml ? '<span class="section-head__meta">' + metaHtml + "</span>" : "") +
      (actionsHtml ? '<div class="section-head__actions">' + actionsHtml + "</div>" : "") + "</div>";
  };

  ui.empty = function (ic, title, text, actionHtml) {
    return '<div class="empty">' + icon(ic || "dot", 24) + "<p><strong>" + esc(title) + "</strong>" + (text ? "<span>" + esc(text) + "</span>" : "") + "</p>" + (actionHtml || "") + "</div>";
  };

  /** Checkbox as a button (large hit area, keyboard: space). */
  ui.check = function (checked, action, id, label, extra) {
    var a = { type: "button", "class": "check", role: "checkbox", "aria-checked": checked ? "true" : "false", "data-action": action, "data-id": id, "aria-label": label, "data-fkey": action + ":" + id };
    Object.keys(extra || {}).forEach(function (k) { a[k] = extra[k]; });
    return "<button" + attrs(a) + ">" + icon("check", 14) + "</button>";
  };

  /** Segmented control. options: [{ value, label, count }] */
  ui.segmented = function (name, options, value, action, label) {
    return '<div class="seg" role="group" aria-label="' + esc(label || name) + '">' + options.map(function (o) {
      var on = String(o.value) === String(value);
      return '<button type="button" class="seg__item" aria-pressed="' + on + '" data-action="' + esc(action) + '" data-value="' + esc(o.value) + '" data-fkey="' + esc(action + ":" + o.value) + '">' +
        esc(o.label) + (o.count != null ? '<span class="seg__count">' + esc(o.count) + "</span>" : "") + "</button>";
    }).join("") + "</div>";
  };

  /** On/off switch. */
  ui.toggle = function (label, checked, action, data) {
    var a = { type: "button", "class": "switch", role: "switch", "aria-checked": checked ? "true" : "false", "data-action": action, "data-fkey": action + ":" + (data && data.value || "") };
    Object.keys(data || {}).forEach(function (k) { a["data-" + k] = data[k]; });
    return "<button" + attrs(a) + '><span class="switch__track"><span class="switch__thumb"></span></span><span class="switch__label">' + esc(label) + "</span></button>";
  };

  /** Table; on narrow screens rows turn into cards (data-label). */
  ui.table = function (head, rows) {
    return '<div class="table-wrap"><table class="table"><thead><tr>' + head.map(function (h) { return '<th scope="col">' + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>";
  };
  ui.td = function (label, html) { return '<td data-label="' + esc(label) + '">' + html + "</td>"; };

  ui.kbd = function (k) { return '<kbd class="kbd">' + esc(k) + "</kbd>"; };

  /* ---------- Spoilers ---------- */

  ui.spoilersActive = function () {
    var st = G6C.store.get();
    return st.settings.spoiler !== "off" && !G6C.session.revealAll;
  };

  /** Hidden text that can be revealed with a click. opts: { block: block content (div), label: button text } */
  ui.spoiler = function (html, key, force, opts) {
    if (G6C.session.revealAll || G6C.session.revealed[key] || (!force && !ui.spoilersActive())) return html;
    var tag = opts && opts.block ? "div" : "span";
    return "<" + tag + ' class="spoiler' + (opts && opts.block ? " spoiler--block" : "") + '"><' + tag + ' class="spoiler__text" aria-hidden="true" inert>' + html + "</" + tag + ">" +
      '<button type="button" class="spoiler__btn" data-action="reveal" data-id="' + esc(key) + '" data-fkey="reveal:' + esc(key) + '">' + icon("eye", 14) + "<span>" + esc(opts && opts.label || t("spoiler.show")) + "</span></button></" + tag + ">";
  };

  /** Narrow view (phone): lists show instructions as expandable sections. */
  var phone = window.matchMedia ? window.matchMedia("(max-width: 759px)") : { matches: false };
  ui.isPhone = function () { return !!phone.matches; };
  ui.onPhoneChange = function (fn) { if (phone.addEventListener) phone.addEventListener("change", fn); else if (phone.addListener) phone.addListener(fn); };

  ui.revealAllToggle = function () {
    if (G6C.store.get().settings.spoiler === "off") return "";
    return ui.toggle(t("spoiler.showAll"), G6C.session.revealAll, "reveal-all");
  };

  /* ---------- Links ---------- */

  ui.missionHref = function (id) {
    var m = D.missionById[id];
    return m ? G6C.router.href("story", m.chapter, m.id) : "#";
  };
  ui.missionLink = function (id) {
    var m = D.missionById[id];
    if (!m) return "";
    return '<a class="link" href="' + ui.missionHref(id) + '">' + esc(D.missionTitle(id)) + "</a>";
  };

  /** Guide text from the data: escaped; "{m:mission-id}" becomes a link with the localized mission title. */
  ui.richText = function (s) {
    return esc(s).replace(/\{m:([a-z0-9-]+)\}/g, function (all, id) { return D.missionById[id] ? ui.missionLink(id) : all; });
  };

  ui.sourceLinks = function (ids) {
    var list = (ids || []).map(function (id) { return D.sourceById[id]; }).filter(Boolean);
    if (!list.length) return "";
    return '<span class="sources">' + list.map(function (s) {
      return s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer" title="' + esc(s.name) + '">' + esc(s.name.split(" – ")[0]) + "</a>" : "<span>" + esc(s.name) + "</span>";
    }).join("") + "</span>";
  };

  /** Deadline text for a missable. */
  ui.deadline = function (x) {
    if (x.kind === "temporary") return t("missable.temporary");
    if (x.deadlineMissionId) return t("missable.before", { mission: D.missionTitle(x.deadlineMissionId) });
    return x.missionId ? t("missable.onlyIn", { mission: D.missionTitle(x.missionId) }) : "";
  };

  /** Reason when a choice settles something or makes it unavailable. */
  ui.effectReason = function (why) {
    return t("choice.reason", { option: D.tx(why.option, "label"), mission: D.missionTitle(why.decision.missionId) });
  };

  /** Missable row with its status (done, open, due, missed, cleared, made moot by a choice). */
  ui.missableRow = function (x, st, opts) {
    opts = opts || {};
    var done = D.isMissableDone(st, x.id);
    var missed = D.isMissed(st, x.id);
    var cleared = D.isCleared(x);
    var settled = !done && D.settledBy(st, x.id), lost = !done && !settled && D.lostBy(st, x.id);
    var moot = !!(settled || lost);
    var overdue = !done && !missed && !cleared && !moot && D.overdue(st).some(function (o) { return o.id === x.id; });
    var cls = "row row--missable" + (done ? " is-done" : "") + (missed ? " is-missed" : "") + (overdue ? " is-overdue" : "") + (cleared || moot ? " is-cleared" : "");
    var title = D.tx(x, "title");
    var meta = [];
    if (cleared) meta.push(ui.tag(t("missable.cleared"), "teal", "ok"));
    else if (settled) meta.push(ui.tag(t("missable.settled"), "teal", "ok"));
    else if (lost) meta.push(ui.tag(t("missable.lost"), "muted", "lock"));
    else {
      meta.push(ui.tag(D.KIND_LABEL[x.kind], x.kind === "timed" ? "amber" : "muted", x.kind === "timed" ? "timed" : null));
      var dl = ui.deadline(x);
      if (dl && opts.showDeadline !== false) meta.push('<span class="row__deadline">' + icon("flag", 12) + esc(dl) + "</span>");
    }
    if (x.edition === "ultimate") meta.push(ui.tag("Ultimate Edition", "violet", "crown"));
    // Same activity as an optional mission: one checkmark for both (here and in the Story list)
    if (x.doneWithMission) {
      var linked = [].concat(x.doneWithMission).map(ui.missionLink);
      meta.push('<span class="row__link">' + icon("story", 12) + (D.followsMissions(x)
        ? G6C.i18n.html("missable.doneWithMissions", { missions: linked.join(", ") })
        : G6C.i18n.html("missable.sameAsMission", { mission: linked[0] })) + "</span>");
    }
    meta.push(ui.confidence(x.confidence));
    if (opts.showChapter) meta.push('<span class="row__chapter">' + esc(t("common.chapterN", { n: x.chapter })) + "</span>");
    if (missed) meta.push(ui.tag(t("missable.missed"), "red", "missed"));
    if (overdue) meta.push(ui.tag(t("missable.overdue"), "red", "alert"));

    var actions = "";
    if (!cleared && !moot) {
      if (missed) actions = ui.button({ label: t("missable.reset"), icon: "undo", kind: "quiet", size: "sm", action: "unmiss", data: { id: x.id } });
      else if (!done) actions = ui.button({ label: t("missable.missed"), icon: "missed", kind: "quiet", size: "sm", action: "miss", data: { id: x.id }, title: t("missable.markMissed") });
    }
    var updated = D.tx(x, "updated");
    var how = esc(D.tx(x, "how")) + (updated ? '<span class="row__update">' + icon("info", 12) + esc(updated) + "</span>" : "") +
      (cleared ? '<span class="row__update row__update--ok">' + esc(D.tx(x, "cleared")) + "</span>" : "") +
      (moot ? '<span class="row__update' + (settled ? " row__update--ok" : "") + '">' + esc(ui.effectReason(settled || lost)) + "</span>" : "");
    var text = '<span class="row__text">' + ui.spoiler(how, "mx:" + x.id) + "</span>";
    var metaHtml = '<span class="row__meta">' + meta.join("") + (opts.sources === false ? "" : ui.sourceLinks(x.sources)) + "</span>";
    return '<li class="' + cls + '">' +
      (cleared || moot ? '<span class="check check--static" aria-hidden="true">' + icon(lost ? "lock" : "ok", 14) + "</span>"
        : D.followsMissions(x) ? '<span class="check check--static' + (done ? " is-on" : "") + '" title="' + esc(t("missable.followsStory")) + '">' + (done ? icon("check", 14) : icon("story", 12)) + "</span>"
        : ui.check(done, "toggle-missable", x.id, done ? t("common.doneLabel", { name: title }) : title)) +
      '<div class="row__main"><span class="row__title">' + esc(title) + "</span>" +
      (opts.compact ? metaHtml + ui.more(text, "mx:" + x.id) : text + metaHtml) + "</div>" +
      (actions ? '<div class="row__aside">' + actions + "</div>" : "") + "</li>";
  };

  /** Expandable description for compact lists; the open state survives re-renders. */
  ui.more = function (html, key, label) {
    return '<details class="row__more" data-section="' + esc(key) + '"' + (G6C.session.openSections[key] ? " open" : "") + ">" +
      "<summary>" + icon("chevron-down", 14) + "<span>" + esc(label || t("missable.howTo")) + "</span></summary>" + html + "</details>";
  };

  /* ---------- Choices ---------- */

  var IMPACT_TONE = { ending: "pink", content: "amber", boost: "violet", story: "muted", none: "teal" };

  /** Options as selectable cards (for choices without consequences, a plain list). */
  ui.decisionChoices = function (d, st) {
    var value = st.decisions[d.id];
    var pickable = d.impact !== "none";
    var items = d.options.map(function (o) {
      var on = value === o.id;
      var effect = D.tx(o, "effect");
      var inner = '<span class="choice__label">' + (pickable ? icon("check", 14) : "") + "<span>" + esc(D.tx(o, "label")) + "</span>" +
        (d.recommended === o.id ? '<span class="choice__rec">' + esc(t("choice.recommendedTag")) + "</span>" : "") + "</span>" +
        (effect ? '<span class="choice__effect">' + esc(effect) + "</span>" : "");
      return pickable ? '<button type="button" class="choice" aria-pressed="' + on + '" data-action="decide" data-id="' + esc(d.id) + '" data-value="' + esc(o.id) + '" data-fkey="decide:' + esc(d.id) + ":" + esc(o.id) + '">' + inner + "</button>"
        : '<div class="choice choice--static">' + inner + "</div>";
    }).join("");
    var note = D.tx(d, "note"), rec = D.tx(d, "recommend");
    return '<div class="choices"' + (pickable ? ' role="group" aria-label="' + esc(t("choice.yourPick", { title: D.tx(d, "title") })) + '"' : "") + ">" + items + "</div>" +
      (rec ? '<p class="choices__rec">' + icon("ok", 13) + "<span><strong>" + esc(t("choice.recommendation")) + "</strong> " + esc(rec) + "</span></p>" : "") +
      (note ? '<p class="choices__note">' + icon("info", 13) + "<span>" + esc(note) + "</span></p>" : "");
  };

  /** Choice as a list row. opts: { compact, sources, showChapter, showMission } */
  ui.decisionRow = function (d, st, opts) {
    opts = opts || {};
    var status = D.decisionStatus(st, d);
    var chosen = D.decisionOption(d, st.decisions[d.id]);
    var meta = [ui.tag(D.IMPACT_LABEL[d.impact], IMPACT_TONE[d.impact], d.impact === "ending" ? "flag" : d.impact === "boost" ? "boost" : null)];
    if (opts.showMission !== false) meta.push('<span class="row__deadline">' + icon("story", 12) + "<span>" + G6C.i18n.html("choice.inMission", { mission: ui.missionLink(d.missionId) }) + "</span></span>");
    meta.push('<span class="row__chapter">' + esc(D.tx(d, "when")) + "</span>");
    if (opts.showChapter) meta.push('<span class="row__chapter">' + esc(t("common.chapterN", { n: d.chapter })) + "</span>");
    meta.push(ui.confidence(d.confidence));
    if (chosen) meta.push(ui.tag(t("choice.picked", { option: D.tx(chosen, "label") }), "teal", "ok"));
    else if (status === "made" && d.impact !== "none") meta.push(ui.tag(t("choice.madeUnknown"), "muted"));
    var key = "dc:" + d.id;
    var body = ui.spoiler(ui.decisionChoices(d, st), key, !!d.spoiler, { block: true, label: d.spoiler ? t("choice.showEndingSpoiler") : t("choice.showOptions") });
    return '<li class="row row--decision is-' + status + '">' +
      '<span class="row__icon row__icon--choice" aria-hidden="true">' + icon("choice", 18) + "</span>" +
      '<div class="row__main"><span class="row__title">' + esc(D.tx(d, "title")) + "</span>" +
      '<span class="row__meta">' + meta.join("") + (opts.sources === false ? "" : ui.sourceLinks(d.sources)) + "</span>" +
      (opts.compact ? ui.more(body, key + ":more", t("choice.options")) : body) + "</div></li>";
  };

  /** Icon for a save role. */
  ui.roleIcon = function (r) {
    return { work: "rotate", start: "milestone", pre: "flag", long: r.id === "post" ? "archive" : "route" }[r.group] || "saves";
  };

  /** Relative time ("5 min ago") with the exact time in the tooltip. */
  ui.relTime = function (iso) {
    if (!iso) return '<span class="muted">' + esc(t("time.unknown")) + "</span>";
    var ts = Date.parse(iso), diff = Date.now() - ts;
    var txt;
    if (diff < 60000) txt = t("time.justNow");
    else if (diff < 3600000) txt = t("time.minutesAgo", { n: Math.round(diff / 60000) });
    else if (diff < 86400000) txt = t("time.hoursAgo", { n: Math.round(diff / 3600000) });
    else txt = G6C.utils.formatDate(iso);
    return '<time datetime="' + esc(iso) + '" title="' + esc(G6C.utils.formatDateTime(iso)) + '">' + esc(txt) + "</time>";
  };
})(window.G6C);
