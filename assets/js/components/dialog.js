/**
 * Modal dialog (no browser dialogs like confirm()).
 * Focus stays inside, Esc closes it and focus returns afterwards.
 * On small screens it shows up as a bottom sheet.
 *
 * open({ title, lede, bodyHtml, actions: [{ id, label, kind, icon }], onAction(id, root), onOpen(root), wide })
 * onAction returns false to stay open (e.g. on input errors).
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var host = null, lastFocus = null, handlers = null;

  function focusables() {
    return Array.prototype.slice.call(host.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"))
      .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
  }

  function run(id) {
    if (!handlers) return;
    var h = handlers;
    if (id === "cancel") { G6C.dialog.close(); return; }
    var keepOpen = h.onAction && h.onAction(id, host) === false;
    if (!keepOpen) G6C.dialog.close();
  }

  G6C.dialog = {
    isOpen: function () { return !!host && !host.hidden; },

    open: function (o) {
      host = document.getElementById("dialog");
      if (!host.hidden) G6C.dialog.close(true);
      lastFocus = document.activeElement;
      handlers = o;
      host.innerHTML = '<div class="dialog__box' + (o.wide ? " dialog__box--wide" : "") + '" role="dialog" aria-modal="true" aria-labelledby="dialog-title"' + (o.lede ? ' aria-describedby="dialog-lede"' : "") + ">" +
        '<div class="dialog__head"><h2 class="dialog__title" id="dialog-title">' + esc(o.title) + "</h2>" +
        '<button type="button" class="btn btn--quiet btn--icon" data-dialog="cancel" aria-label="' + G6C.utils.esc(G6C.t("common.close")) + '">' + G6C.icon("x", 18) + "</button></div>" +
        (o.lede ? '<p class="dialog__lede" id="dialog-lede">' + esc(o.lede) + "</p>" : "") +
        '<form class="dialog__body" novalidate>' + (o.bodyHtml || "") + "</form>" +
        '<div class="dialog__actions">' + o.actions.map(function (a) {
          return '<button type="button" class="btn' + (a.kind ? " btn--" + a.kind : "") + '" data-dialog="' + esc(a.id) + '">' + (a.icon ? G6C.icon(a.icon, 16) : "") + "<span>" + esc(a.label) + "</span></button>";
        }).join("") + "</div></div>";
      host.hidden = false;
      document.documentElement.classList.add("has-modal");
      if (o.onOpen) o.onOpen(host);
      var first = host.querySelector(".dialog__body input, .dialog__body select, .dialog__body textarea") || host.querySelector(".btn--primary, .btn--danger") || focusables()[0];
      if (first) first.focus();
    },

    close: function (instant) {
      if (!host || host.hidden) return;
      host.hidden = true;
      host.innerHTML = "";
      handlers = null;
      document.documentElement.classList.remove("has-modal");
      if (!instant && lastFocus && document.contains(lastFocus)) lastFocus.focus();
    },

    /** Show or clear a field error (aria-invalid + description). */
    fieldError: function (input, message) {
      var id = input.id + "-error";
      var box = host.querySelector("#" + id);
      if (message) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", id);
        if (!box) { box = document.createElement("p"); box.id = id; box.className = "field__error"; input.closest(".field").appendChild(box); }
        box.textContent = message;
      } else {
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
        if (box) box.remove();
      }
    },

    init: function () {
      host = document.getElementById("dialog");
      host.addEventListener("mousedown", function (e) { if (e.target === host) G6C.dialog.close(); });
      host.addEventListener("click", function (e) {
        var b = e.target.closest("[data-dialog]");
        if (b) run(b.getAttribute("data-dialog"));
      });
      host.addEventListener("submit", function (e) {
        e.preventDefault();
        var primary = host.querySelector(".dialog__actions .btn--primary");
        if (primary) run(primary.getAttribute("data-dialog"));
      });
      host.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); G6C.dialog.close(); return; }
        if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); var form = host.querySelector("form"); if (form.requestSubmit) form.requestSubmit(); return; }
        if (e.key !== "Tab") return;
        var list = focusables();
        if (!list.length) return;
        var first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
    }
  };
})(window.G6C);
