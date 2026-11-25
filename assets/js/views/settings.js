/** View: Settings – language, display, artwork, backups, about. */
(function (G6C) {
  "use strict";

  var esc = G6C.utils.esc;
  var ui = G6C.ui, icon = G6C.icon;
  var t = G6C.t, h = G6C.i18n.html;

  function setting(title, text, control, id) {
    return '<div class="setting"' + (id ? ' id="' + id + '"' : "") + '><div class="setting__text"><h3>' + esc(title) + "</h3><p>" + text + '</p></div><div class="setting__control">' + control + "</div></div>";
  }

  function extLink(href, label) {
    return '<a class="link" href="' + href + '" target="_blank" rel="noopener noreferrer">' + esc(label) + "</a>";
  }

  function gallery(st) {
    var M = G6C.media;
    if (!M.available) return setting(t("settings.gallery"), esc(t("settings.galleryUnavailable")), ui.tag(t("settings.unavailable"), "muted"));
    var all = M.all();
    var groups = M.REGIONS.map(function (r) {
      var list = all.filter(function (it) { return it.region === r.id; });
      if (!list.length) return "";
      return '<section class="gallery__group"><h4 class="gallery__head">' + esc(r.label) + ' <span class="muted">' + list.length + "</span></h4>" +
        '<ul class="gallery__grid">' + list.map(function (it) {
          return '<li class="gallery__item"><img class="gallery__thumb" src="' + esc(it.thumbUrl || it.url) + '" alt="" loading="lazy" decoding="async">' +
            '<span class="gallery__name" title="' + esc(it.name) + '">' + esc(it.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ")) + "</span>" +
            '<span class="gallery__actions"><label class="sr-only" for="reg-' + all.indexOf(it) + '">' + esc(t("settings.regionFor", { name: it.name })) + "</label>" +
            '<select class="input input--sm" id="reg-' + all.indexOf(it) + '" data-action="art-region" data-id="' + esc(it.id) + '">' +
              M.REGIONS.map(function (x) { return '<option value="' + x.id + '"' + (x.id === it.region ? " selected" : "") + ">" + esc(x.label) + "</option>"; }).join("") + "</select>" +
            ui.button({ label: t("settings.removeImage"), icon: "trash", kind: "quiet", size: "sm", iconOnly: true, action: "art-remove", data: { id: it.id } }) + "</span></li>";
        }).join("") + "</ul></section>";
    }).join("");
    return '<div class="setting setting--block" id="gallery"><div class="setting__text"><h3>' + esc(t("settings.galleryTitle")) + "</h3>" +
      "<p>" + h("settings.galleryText", {
        artwork: extLink("https://www.rockstargames.com/VI/media/artwork-wallpapers", t("settings.artworkLink")),
        screenshots: extLink("https://www.rockstargames.com/VI/media/screenshots", t("settings.screenshotsLink"))
      }) + "</p></div>" +
      '<div class="setting__control setting__control--row">' +
        ui.toggle(t("settings.showImages"), st.settings.artwork, "set-artwork") +
        ui.segmented("artmode", [{ value: "chapter", label: t("settings.artChapter") }, { value: "all", label: t("settings.artAll") }], st.settings.artworkMode, "set-artmode", t("settings.artModeLabel")) +
        '<label class="btn btn--primary btn--sm">' + icon("image-plus", 14) + "<span>" + esc(t("settings.addImages")) + '</span><input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" class="sr-only" data-action="art-add"></label>' +
        (all.length ? ui.button({ label: t("settings.removeAll"), icon: "trash", kind: "danger", size: "sm", action: "art-clear" }) : "") +
      "</div>" +
      '<p class="gallery__status" data-art-status aria-live="polite">' + esc(all.length ? t("settings.imageCount", { n: all.length }) : t("settings.noImages")) + "</p>" +
      (groups ? '<div class="gallery">' + groups + "</div>" : "") + "</div>";
  }

  function profile(st) {
    return '<div class="setting" id="gamertag"><div class="setting__text"><h3>' + esc(t("settings.gamertag")) + "</h3><p>" + esc(t("settings.gamertagText")) + "</p></div>" +
      '<div class="setting__control field"><label class="sr-only" for="gt-input">' + esc(t("settings.gamertag")) + "</label>" +
      '<input class="input" id="gt-input" maxlength="24" autocomplete="nickname" spellcheck="false" data-input="gamertag" data-fkey="gamertag" placeholder="' + esc(t("settings.gamertagPlaceholder")) + '" value="' + esc(st.settings.gamertag) + '" aria-describedby="gt-status">' +
      '<p class="field__hint" id="gt-status" data-gt-status aria-live="polite"></p></div></div>';
  }

  function language(st) {
    var list = G6C.i18n.locales();
    var current = G6C.i18n.locale();
    var picker = setting(t("settings.language"), esc(t("settings.languageText")),
      ui.segmented("locale", list.map(function (l) { return { value: l.code, label: l.name }; }), current, "set-locale", t("settings.language")));
    if (current === G6C.i18n.BASE) return picker;
    return picker + setting(t("settings.titles"), esc(t("settings.titlesText")),
      ui.segmented("lang", [{ value: "local", label: t("settings.titlesLocal") }, { value: "en", label: t("settings.titlesEnglish") }], st.settings.titleLang, "set-lang", t("settings.titles")));
  }

  G6C.views.settings = {
    get title() { return t("nav.settings"); },
    render: function () {
      var st = G6C.store.get();
      var saved = G6C.store.lastSavedAt();
      var storageOk = G6C.storage.available;
      var v1 = G6C.store.v1Info();
      var backup = G6C.store.backupInfo();
      var fdt = G6C.utils.formatDateTime;

      var standalone = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
      var hosted = location.protocol === "http:" || location.protocol === "https:";
      var install = setting(t("settings.install"),
        esc(standalone ? t("settings.installDone") : !hosted ? t("settings.installFile") : t("settings.installHow")),
        standalone ? ui.tag(t("settings.installed"), "teal", "ok") : G6C.session.installPrompt ? ui.button({ label: t("settings.installButton"), icon: "download", kind: "primary", action: "install" }) : "");

      var dataSection =
        setting(t("settings.storage"), esc(storageOk
          ? (saved ? t("settings.storageOkAt", { when: fdt(saved), kb: G6C.storage.sizeKb(G6C.store.KEY) }) : t("settings.storageOk", { kb: G6C.storage.sizeKb(G6C.store.KEY) }))
          : t("settings.storageNone")),
          storageOk ? ui.tag(t("settings.storageSaved"), "teal", "shield") : ui.tag(t("settings.storageSession"), "red", "alert")) +
        setting(t("settings.export"), esc(t("settings.exportText")),
          ui.button({ label: t("settings.exportButton"), icon: "download", kind: "ghost", action: "export" })) +
        setting(t("settings.import"), esc(t("settings.importText")),
          '<label class="btn btn--ghost">' + icon("upload", 16) + "<span>" + esc(t("settings.importButton")) + '</span><input type="file" accept="application/json,.json" data-action="import" class="sr-only"></label>') +
        (v1 ? setting(t("settings.v1"), esc(t(v1.updatedAt ? "settings.v1TextAt" : "settings.v1Text", { missions: v1.missions, slots: v1.slots, when: v1.updatedAt ? fdt(v1.updatedAt) : "" })),
          ui.button({ label: t("settings.v1Button"), icon: "restore", kind: "ghost", action: "restore-v1" }), "restore-v1") : "") +
        (backup ? setting(t("settings.backup"), esc(t("settings.backupText", { when: fdt(backup.savedAt) })),
          ui.button({ label: t("settings.backupButton"), icon: "undo", kind: "ghost", action: "restore-backup" })) : "") +
        setting(t("settings.reset"), esc(t("settings.resetText")),
          ui.button({ label: t("settings.resetButton"), icon: "trash", kind: "danger", action: "reset" }));

      return '<div class="page page--settings"><header class="page__head"><div><h1 class="page__title">' + esc(t("nav.settings")) + "</h1>" +
        '<p class="page__lede">' + esc(t("settings.lede")) + "</p></div></header>" +
        '<section class="panel panel--settings">' + ui.sectionHead(t("settings.profile")) + profile(st) + "</section>" +
        '<section class="panel panel--settings">' + ui.sectionHead(t("settings.display")) + language(st) +
          setting(t("settings.spoiler"), esc(t("settings.spoilerText")),
            ui.segmented("spoiler", [{ value: "off", label: t("settings.spoilerOff") }, { value: "blur", label: t("settings.spoilerBlur") }, { value: "strict", label: t("settings.spoilerStrict") }], st.settings.spoiler, "set-spoiler", t("settings.spoiler"))) +
          setting(t("settings.steps"), esc(t("settings.stepsText")),
            ui.toggle(t("settings.stepsToggle"), st.settings.showSteps, "show-steps")) +
        "</section>" +
        '<section class="panel panel--settings">' + ui.sectionHead(t("settings.images")) + gallery(st) + "</section>" +
        '<section class="panel panel--settings">' + ui.sectionHead(t("settings.data")) + dataSection + "</section>" +
        '<section class="panel panel--settings">' + ui.sectionHead(t("settings.app")) + install + "</section>" +
        '<p class="footnote">' + h("settings.version", { version: esc(G6C.version), channel: esc(G6C.channel), about: '<a class="link" href="' + G6C.router.href("about") + '">' + esc(t("nav.about")) + "</a>" }) + "</p></div>";
    }
  };
})(window.G6C);
