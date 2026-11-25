/**
 * Short notifications, optionally with an action (e.g. "Undo").
 * kind: "ok" (default), "error"
 */
(function (G6C) {
  "use strict";
  var MAX = 3;

  function dismiss(el) {
    if (!el || el.classList.contains("is-leaving")) return;
    el.classList.add("is-leaving");
    setTimeout(function () { el.remove(); }, 160);
  }

  G6C.toast = function (message, kind, action) {
    var host = document.getElementById("toasts");
    if (!host) return;
    while (host.children.length >= MAX) host.firstElementChild.remove();
    var el = document.createElement("div");
    el.className = "toast" + (kind === "error" ? " toast--error" : "");
    el.setAttribute("role", kind === "error" ? "alert" : "status");
    el.innerHTML = G6C.icon(kind === "error" ? "alert" : "ok", 16) + '<span class="toast__text"></span>';
    el.querySelector(".toast__text").textContent = message;
    if (action && action.label && typeof action.run === "function") {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "toast__action";
      b.textContent = action.label;
      b.addEventListener("click", function () { action.run(); dismiss(el); });
      el.appendChild(b);
    }
    host.appendChild(el);
    var ms = kind === "error" ? 7000 : action ? 6000 : 3200;
    var timer = setTimeout(function () { dismiss(el); }, ms);
    // Don't disappear while hovered
    el.addEventListener("mouseenter", function () { clearTimeout(timer); });
    el.addEventListener("mouseleave", function () { timer = setTimeout(function () { dismiss(el); }, 2000); });
  };
})(window.G6C);
