/**
 * Domain actions with safeguards.
 *
 * Deadline guard: before a mission is checked off, the app checks whether any
 * missables are still open that have their deadline right here or can only be
 * picked up in this mission. If so, a dialog asks instead of carrying on silently.
 *
 * Saves: the in-game list is sorted by time. That's why every action here
 * says which save at which position is meant.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var D = G6C.data;
  var t = G6C.t;

  /**
   * Targeted undo: only reset the entries this one action changed.
   * That way later changes are never lost, even if an older toast is still open.
   * paths: [["missions", id], ["saves", roleId], ...]
   */
  function remember(paths) {
    var st = G6C.store.get();
    return paths.map(function (p) {
      var v = st[p[0]][p[1]];
      return { area: p[0], key: p[1], had: Object.prototype.hasOwnProperty.call(st[p[0]], p[1]), value: v === undefined ? undefined : JSON.parse(JSON.stringify(v)) };
    });
  }
  function undo(mem) {
    G6C.store.update(function (s) {
      mem.forEach(function (m) { if (m.had) s[m.area][m.key] = m.value; else delete s[m.area][m.key]; });
    });
    G6C.toast(t("toast.undone"));
  }
  function undoAction(mem) { return { label: t("common.undo"), run: function () { undo(mem); } }; }

  function afterComplete(id) {
    var m = D.missionById[id];
    if (!m) return;
    var ch = D.chapterByNo[m.chapter];
    if (m.id !== ch.finale) return;
    var next = D.chapterByNo[ch.number + 1];
    if (next) {
      G6C.toast(t("toast.chapterDone", { n: ch.number, role: D.tx(D.roleById["start-" + next.number], "title") }), "ok",
        { label: t("toast.created"), run: function () { G6C.actions.recordSave("start-" + next.number); } });
    } else {
      G6C.toast(t("toast.storyDone", { role: D.tx(D.roleById.post, "title") }), "ok",
        { label: t("toast.created"), run: function () { G6C.actions.recordSave("post"); } });
    }
  }

  function complete(id) {
    var mem = remember([["missions", id]]);
    G6C.store.toggleMission(id, true);
    var m = D.missionById[id];
    if (m && m.id !== D.chapterByNo[m.chapter].finale) {
      G6C.toast(t("toast.missionDone", { mission: D.missionTitle(id) }), "ok", undoAction(mem));
    }
    afterComplete(id);
  }

  function dueDialog(m, due, decisions) {
    var title = D.missionTitle(m.id);
    var items = due.map(function (x) {
      var where = t(x.deadlineMissionId === m.id ? "due.endsHere" : "due.onlyHere");
      var name = D.tx(x, "title");
      return '<li class="row row--due">' + G6C.ui.check(false, "due-toggle", x.id, name, { "data-due": x.id }) +
        '<div class="row__main"><span class="row__title">' + esc(name) + "</span>" +
        '<span class="row__meta">' + G6C.ui.tag(D.KIND_LABEL[x.kind], "muted") + "<span>" + esc(where) + "</span>" + G6C.ui.confidence(x.confidence) + "</span></div></li>";
    }).join("");
    // Choices: optionally record the option (single choice per decision)
    var picks = decisions.map(function (d) {
      var name = D.tx(d, "title");
      return '<fieldset class="pick"><legend class="pick__title">' + esc(name) + "</legend>" +
        '<div class="seg seg--wrap" role="group" aria-label="' + esc(name) + '">' + d.options.map(function (o) {
          return '<button type="button" class="seg__item" aria-pressed="false" data-pick="' + esc(d.id) + '" data-value="' + esc(o.id) + '">' + esc(D.tx(o, "label")) + "</button>";
        }).join("") + "</div></fieldset>";
    }).join("");
    var lede = due.length ? t("due.lede", { n: due.length, mission: title }) : t("due.ledeChoice", { mission: title });
    G6C.dialog.open({
      title: t("due.title"),
      lede: lede,
      bodyHtml: (items ? '<ul class="list list--plain">' + items + "</ul>" : "") +
        (picks ? '<section class="picks"' + (items ? "" : ' aria-label="' + esc(t("due.choices")) + '"') + ">" +
          (items ? '<h3 class="picks__head">' + esc(t("due.howDecided")) + ' <span class="muted">' + esc(t("due.optional")) + "</span></h3>" : "") + picks + "</section>" : "") +
        (items ? G6C.ui.callout("warn", t("due.warnTitle"), esc(t("due.warnText"))) : ""),
      actions: [
        { id: "cancel", label: t("common.cancel"), kind: "ghost" },
        { id: "confirm", label: t("due.confirm"), kind: "primary", icon: "check" }
      ],
      onOpen: function (root) {
        // Bind to the dialog body: it's rebuilt every time the dialog opens, #dialog itself stays
        root.querySelector(".dialog__body").addEventListener("click", function (e) {
          var b = e.target.closest('[data-action="due-toggle"]');
          if (b) b.setAttribute("aria-checked", b.getAttribute("aria-checked") === "true" ? "false" : "true");
          var p = e.target.closest("[data-pick]");
          if (p) {
            var on = p.getAttribute("aria-pressed") !== "true";
            p.parentNode.querySelectorAll("[data-pick]").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
            p.setAttribute("aria-pressed", on ? "true" : "false");
          }
        });
      },
      onAction: function (action, root) {
        if (action !== "confirm") return;
        var mem = remember([["missions", m.id]].concat(due.map(function (x) { return ["missables", x.id]; }), due.map(function (x) { return ["missed", x.id]; }), decisions.map(function (d) { return ["decisions", d.id]; })));
        var done = [], missed = [], chosen = {};
        due.forEach(function (x) {
          var box = root.querySelector('[data-due="' + x.id + '"]');
          (box && box.getAttribute("aria-checked") === "true" ? done : missed).push(x.id);
        });
        root.querySelectorAll('[data-pick][aria-pressed="true"]').forEach(function (p) { chosen[p.getAttribute("data-pick")] = p.getAttribute("data-value"); });
        G6C.store.completeMission(m.id, done, missed, chosen);
        if (missed.length) G6C.toast(t("toast.markedMissed", { n: missed.length }), "ok", undoAction(mem));
        else if (m.id !== D.chapterByNo[m.chapter].finale) G6C.toast(t(Object.keys(chosen).length ? "toast.missionDoneChoice" : "toast.missionDone", { mission: title }), "ok", undoAction(mem));
        afterComplete(m.id);
      }
    });
  }

  /* ---------- Save dialog with validation ---------- */

  function toLocalInput(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var p = G6C.utils.pad2;
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function missionOptions(selected) {
    var lang = G6C.store.get().settings.titleLang;
    return '<option value="">' + esc(t("save.noMission")) + "</option>" + D.raw.chapters.map(function (c) {
      return '<optgroup label="' + esc(t("common.chapterN", { n: c.number })) + '">' + D.missionsByChapter[c.number].filter(function (m) { return m.type === "main"; }).map(function (m) {
        return '<option value="' + esc(m.id) + '"' + (m.id === selected ? " selected" : "") + ">" + D.mainNumber[m.id] + ". " + esc(D.titles(m, lang).primary) + "</option>";
      }).join("") + "</optgroup>";
    }).join("");
  }

  function validate(root) {
    var ok = true;
    var pct = root.querySelector("#sv-percent");
    var raw = pct.value.trim();
    if (raw && G6C.store.cleanPercent(raw) === null) {
      G6C.dialog.fieldError(pct, t("save.percentError"));
      ok = false;
    } else G6C.dialog.fieldError(pct, null);
    var when = root.querySelector("#sv-when");
    if (when.value) {
      var ts = new Date(when.value).getTime();
      if (isNaN(ts)) { G6C.dialog.fieldError(when, t("save.dateIncomplete")); ok = false; }
      else if (ts > Date.now() + 5 * 60000) { G6C.dialog.fieldError(when, t("save.dateFuture")); ok = false; }
      else G6C.dialog.fieldError(when, null);
    } else G6C.dialog.fieldError(when, null);
    var first = root.querySelector('[aria-invalid="true"]');
    if (first) first.focus();
    return ok;
  }

  G6C.actions = {
    /** Toggle a mission; checking it off goes through the deadline guard. */
    toggleMission: function (id, desired) {
      var st = G6C.store.get();
      var isDone = !!st.missions[id];
      var next = typeof desired === "boolean" ? desired : !isDone;
      if (!next) { G6C.store.toggleMission(id, false); return true; }
      if (isDone) return true;
      var m = D.missionById[id];
      var due = D.dueAt(st, id);
      var decisions = D.pendingDecisions(st, id);
      if (due.length || decisions.length) { dueDialog(m, due, decisions); return false; }
      complete(id);
      return true;
    },

    /** "Saved just now" for a role – with undo. */
    recordSave: function (roleId) {
      var role = D.roleById[roleId];
      if (!role) return;
      var mem = remember([["saves", roleId]]);
      G6C.store.recordSave(roleId);
      G6C.toast(t("toast.saveRecorded", { role: D.tx(role, "title") }), "ok", undoAction(mem));
    },

    editSave: function (roleId) {
      var role = D.roleById[roleId];
      if (!role) return;
      var st = G6C.store.get();
      var rec = st.saves[roleId] || { savedAt: new Date().toISOString(), missionId: (D.lastDoneMission(st) || {}).id || null, percent: null, note: "" };
      var isNew = !st.saves[roleId];
      var pctValue = rec.percent == null ? "" : G6C.utils.formatNumber(rec.percent);
      G6C.dialog.open({
        title: D.tx(role, "title"),
        lede: t("save.lede"),
        bodyHtml:
          '<div class="field"><label class="field__label" for="sv-mission">' + esc(t("save.lastMission")) + '</label><select class="input" id="sv-mission">' + missionOptions(rec.missionId) + "</select></div>" +
          '<div class="field-row">' +
          '<div class="field"><label class="field__label" for="sv-percent">' + esc(t("save.percent")) + '</label><input class="input" id="sv-percent" inputmode="decimal" autocomplete="off" placeholder="' + esc(t("save.percentPlaceholder")) + '" value="' + esc(pctValue) + '"></div>' +
          '<div class="field"><label class="field__label" for="sv-when">' + esc(t("save.when")) + '</label><input class="input" id="sv-when" type="datetime-local" value="' + esc(toLocalInput(rec.savedAt)) + '"></div>' +
          "</div>" +
          '<div class="field"><label class="field__label" for="sv-note">' + esc(t("save.note")) + ' <span class="muted">' + esc(t("due.optional")) + '</span></label><input class="input" id="sv-note" maxlength="80" autocomplete="off" placeholder="' + esc(t("save.notePlaceholder")) + '" value="' + esc(rec.note || "") + '"><p class="field__hint">' + esc(t("save.noteHint")) + "</p></div>",
        actions: [
          { id: "cancel", label: t("common.cancel"), kind: "ghost" },
          { id: "save", label: t(isNew ? "save.create" : "save.save"), kind: "primary", icon: "check" }
        ],
        onOpen: function (root) {
          // Clear errors while typing right away (no layout jump when clicking "Save"),
          // only show new errors once the field loses focus
          var pct = root.querySelector("#sv-percent");
          pct.addEventListener("input", function () {
            if (pct.getAttribute("aria-invalid") === "true" && (!pct.value.trim() || G6C.store.cleanPercent(pct.value) !== null)) G6C.dialog.fieldError(pct, null);
          });
          pct.addEventListener("blur", function (e) {
            if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".dialog__actions")) return;
            if (pct.value.trim() && G6C.store.cleanPercent(pct.value) === null) G6C.dialog.fieldError(pct, t("save.percentError"));
          });
          root.querySelector("#sv-when").addEventListener("change", function () { validate(root); });
        },
        onAction: function (action, root) {
          if (action !== "save") return;
          if (!validate(root)) return false;
          var when = root.querySelector("#sv-when").value;
          G6C.store.setSave(roleId, {
            savedAt: when ? new Date(when).toISOString() : null,
            missionId: root.querySelector("#sv-mission").value || null,
            percent: root.querySelector("#sv-percent").value.trim(),
            note: root.querySelector("#sv-note").value
          });
          G6C.toast(t("toast.saveStored", { role: D.tx(role, "title") }));
        }
      });
    },

    /** Record a choice's option; picking the same option again takes the choice back. */
    decide: function (id, value) {
      var d = D.decisionById[id];
      if (!d || !D.decisionOption(d, value)) return;
      var next = G6C.store.get().decisions[id] === value ? null : value;
      var mem = remember([["decisions", id]]);
      G6C.store.setDecision(id, next);
      G6C.toast(next ? t("toast.picked", { option: D.tx(D.decisionOption(d, next), "label") }) : t("toast.pickCleared"), "ok", undoAction(mem));
    },

    /** Mark several items as missed at once – with undo. */
    markMissed: function (ids) {
      if (!ids.length) return;
      var mem = remember(ids.map(function (id) { return ["missed", id]; }));
      G6C.store.update(function (s) { ids.forEach(function (id) { if (!D.isMissableDone(s, id)) s.missed[id] = true; }); });
      G6C.toast(t("toast.markedMissed", { n: ids.length }), "ok", undoAction(mem));
    },

    clearSave: function (roleId) {
      var role = D.roleById[roleId];
      var st = G6C.store.get();
      if (!role || !st.saves[roleId]) return;
      var mem = remember([["saves", roleId]]);
      G6C.store.clearSave(roleId);
      G6C.toast(t("toast.saveCleared", { role: D.tx(role, "title") }), "ok", undoAction(mem));
    }
  };
})(window.G6C);
