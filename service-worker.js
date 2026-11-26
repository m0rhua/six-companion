/**
 * Service worker for offline use when the app is served over HTTP(S)
 * (a web host or http://localhost). When index.html is opened by
 * double-click (file://) it isn't needed and isn't registered.
 *
 * Strategy: network first, cache as the fallback. That way an update never
 * leaves stale files behind, and everything still works offline.
 */
"use strict";

var CACHE = "g6c-0.9.0-beta-a92b9d1d";
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/icons/favicon.svg",
  "./assets/icons/app-icon-192.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/css/01-tokens.css",
  "./assets/css/02-base.css",
  "./assets/css/03-layout.css",
  "./assets/css/04-components.css",
  "./assets/css/05-views.css",
  "./assets/css/06-print.css",
  "./assets/js/data/data.bundle.js",
  "./assets/js/core/namespace.js",
  "./assets/js/core/utils.js",
  "./assets/js/core/i18n.js",
  "./assets/js/i18n/en.js",
  "./assets/js/i18n/de.js",
  "./assets/js/core/storage.js",
  "./assets/js/core/data.js",
  "./assets/js/core/store.js",
  "./assets/js/core/router.js",
  "./assets/js/core/media.js",
  "./assets/js/components/icons.js",
  "./assets/js/components/ui.js",
  "./assets/js/components/toast.js",
  "./assets/js/components/slider.js",
  "./assets/js/components/palette.js",
  "./assets/js/components/dialog.js",
  "./assets/js/core/actions.js",
  "./assets/js/views/today.js",
  "./assets/js/views/story.js",
  "./assets/js/views/missables.js",
  "./assets/js/views/saves.js",
  "./assets/js/views/finds.js",
  "./assets/js/views/completion.js",
  "./assets/js/views/settings.js",
  "./assets/js/views/about.js",
  "./assets/js/app.js",
  "./assets/fonts/anton-regular.woff",
  "./assets/fonts/inter-bold.woff",
  "./assets/fonts/inter-medium.woff",
  "./assets/fonts/inter-regular.woff",
  "./assets/fonts/inter-semibold.woff",
  "./assets/icons/app-icon-512.png",
  "./assets/icons/app-icon-maskable-512.png",
  "./assets/icons/app-icon.svg"
];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  var url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") return caches.match("./index.html");
        return Response.error();
      });
    })
  );
});
