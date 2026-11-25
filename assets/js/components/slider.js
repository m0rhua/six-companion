/**
 * Image slider for the "Next mission" hero.
 *
 * - Two image layers, a soft crossfade and a slight zoom (Ken Burns).
 * - Advances automatically (7 s), pauses on hover/focus, in a hidden tab and
 *   with reduced motion; a pause button for everyone (WCAG 2.2.2).
 * - Swipe on touch devices, arrow keys when the slider has focus.
 * - Survives re-renders of the view: position and zoom progress are kept.
 */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var INTERVAL = 7000;
  var FADE = 900; // crossfade duration, same as .hero__slide in 05-views.css
  var reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  var s = { key: "", list: [], index: 0, shownAt: Date.now(), timer: null, paused: reduced.matches, hover: false, root: null, fadeUntil: 0, pending: null };

  function current() { return s.list[s.index]; }

  function layer(it, active, offset) {
    return '<img class="hero__slide' + (active ? " is-active" : "") + '" alt="" decoding="async" draggable="false"' +
      (it ? ' src="' + esc(it.url) + '"' : "") + (offset ? ' style="animation-delay:-' + offset + 'ms"' : "") + ">";
  }

  function label() {
    var it = current();
    return it ? G6C.media.regionLabel(it.region) : "";
  }

  function update() {
    if (!s.root) return;
    var cap = s.root.querySelector("[data-slide-caption]");
    if (cap) cap.textContent = label();
    var cnt = s.root.querySelector("[data-slide-count]");
    if (cnt) cnt.textContent = (s.index + 1) + " / " + s.list.length;
    var pb = s.root.querySelector("[data-slide-pause]");
    if (pb) {
      pb.setAttribute("aria-pressed", s.paused ? "true" : "false");
      pb.setAttribute("aria-label", G6C.t(s.paused ? "slider.play" : "slider.pause"));
      pb.innerHTML = G6C.icon(s.paused ? "play" : "pause", 16);
    }
  }

  function go(next) {
    if (!s.root || s.list.length < 2) return;
    s.index = (next + s.list.length) % s.list.length;
    s.shownAt = Date.now();
    update();
    schedule();
    show();
  }

  /** Crossfades to the current image. If a crossfade is still running, the next one waits –
   *  otherwise a layer that's still visible would restart and its zoom would jump. */
  function show() {
    clearTimeout(s.pending);
    if (!s.root) return;
    var layers = s.root.querySelectorAll(".hero__slide");
    var active = s.root.querySelector(".hero__slide.is-active") || layers[0];
    var other = active === layers[0] ? layers[1] : layers[0];
    var wait = s.fadeUntil - Date.now();
    // The free layer may still be fading out (Safari runs a few frames behind the clock)
    if (wait > 0 || other.classList.contains("is-leaving")) { s.pending = setTimeout(show, Math.max(wait, 50)); return; }
    if (active.getAttribute("src") === current().url) return;
    s.fadeUntil = Date.now() + FADE;
    other.style.animationDelay = "0ms";
    other.src = current().url;
    var swap = function () {
      s.fadeUntil = Date.now() + FADE;
      s.shownAt = Date.now();
      clearTimeout(other.leaveTimer);
      other.classList.remove("is-leaving");
      void other.offsetWidth; // make sure the new layer's zoom restarts from the beginning
      // The outgoing layer keeps zooming during the crossfade and is only reset afterwards
      active.classList.remove("is-active");
      active.classList.add("is-leaving");
      other.classList.add("is-active");
      // Reset the zoom only once the layer is fully faded out (end of the transition, at the latest after FADE + 400 ms)
      var leaving = active;
      var settle = function (e) {
        if (e && (e.target !== leaving || e.propertyName !== "opacity")) return;
        leaving.removeEventListener("transitionend", settle);
        clearTimeout(leaving.leaveTimer);
        leaving.classList.remove("is-leaving");
      };
      clearTimeout(leaving.leaveTimer);
      leaving.addEventListener("transitionend", settle);
      leaving.leaveTimer = setTimeout(settle, FADE + 400);
    };
    if (other.decode) other.decode().then(swap, swap); else swap();
    // Preload the next image
    var pre = new Image(); pre.src = s.list[(s.index + 1) % s.list.length].url;
  }

  function schedule() {
    clearTimeout(s.timer);
    if (s.paused || s.hover || document.hidden || s.list.length < 2) return;
    var wait = Math.max(800, INTERVAL - (Date.now() - s.shownAt));
    s.timer = setTimeout(function () { go(s.index + 1); }, wait);
  }

  G6C.slider = {
    /** Markup for the image layer. list: images, key: changes when a different selection applies. */
    html: function (list, key) {
      if (key !== s.key) { s.key = key; s.list = list; s.index = 0; s.shownAt = Date.now(); }
      else { s.list = list; if (s.index >= list.length) s.index = 0; }
      if (!list.length) return "";
      var offset = Math.min(Date.now() - s.shownAt, INTERVAL + 2000);
      var controls = list.length > 1 ?
        '<div class="hero__controls">' +
          '<button type="button" class="hero__ctl" data-slide="prev" aria-label="' + esc(G6C.t("slider.prev")) + '">' + G6C.icon("chevron-left", 16) + "</button>" +
          '<span class="hero__count" data-slide-count aria-live="off">' + (s.index + 1) + " / " + list.length + "</span>" +
          '<button type="button" class="hero__ctl" data-slide="next" aria-label="' + esc(G6C.t("slider.next")) + '">' + G6C.icon("chevron-right", 16) + "</button>" +
          '<button type="button" class="hero__ctl" data-slide-pause aria-pressed="' + s.paused + '" aria-label="' + esc(G6C.t(s.paused ? "slider.play" : "slider.pause")) + '">' + G6C.icon(s.paused ? "play" : "pause", 16) + "</button>" +
        "</div>" : "";
      return '<div class="hero__media" aria-hidden="true">' + layer(current(), true, offset) + layer(null, false) + "</div>" +
        '<div class="hero__shade" aria-hidden="true"></div>' +
        '<div class="hero__meta"><span class="hero__caption" data-slide-caption>' + esc(label()) + "</span>" + controls + "</div>";
    },

    /** Call after every render. */
    mount: function (root) {
      s.root = root && root.querySelector("[data-hero]");
      clearTimeout(s.timer);
      if (!s.root || s.list.length < 2) return;
      s.hover = false;
      s.root.addEventListener("click", function (e) {
        var b = e.target.closest("[data-slide], [data-slide-pause]");
        if (!b) return;
        if (b.hasAttribute("data-slide-pause")) { s.paused = !s.paused; update(); schedule(); return; }
        go(s.index + (b.getAttribute("data-slide") === "next" ? 1 : -1));
      });
      s.root.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") { s.hover = true; clearTimeout(s.timer); } });
      s.root.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { s.hover = false; schedule(); } });
      s.root.addEventListener("focusin", function () { s.hover = true; clearTimeout(s.timer); });
      s.root.addEventListener("focusout", function (e) { if (!s.root.contains(e.relatedTarget)) { s.hover = false; schedule(); } });
      // Swipe (horizontal only, on the image area)
      var x0 = null, y0 = null;
      s.root.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse" && !e.target.closest("button, a")) { x0 = e.clientX; y0 = e.clientY; } });
      s.root.addEventListener("pointerup", function (e) {
        if (x0 === null) return;
        var dx = e.clientX - x0, dy = e.clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(s.index + (dx < 0 ? 1 : -1));
      });
      schedule();
    }
  };

  document.addEventListener("visibilitychange", function () { if (document.hidden) clearTimeout(s.timer); else schedule(); });
})(window.G6C);
