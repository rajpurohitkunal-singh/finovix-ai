(() => {
  "use strict";

  const languages = {
    en: { name: "English", locale: "en-IN" },
    hi: { name: "हिन्दी", locale: "hi-IN" },
    ta: { name: "தமிழ்", locale: "ta-IN" },
    te: { name: "తెలుగు", locale: "te-IN" },
    bn: { name: "বাংলা", locale: "bn-IN" },
    mr: { name: "मराठी", locale: "mr-IN" },
  };
  const languageNames = Object.fromEntries(Object.entries(languages).map(([code, item]) => [code, item.name]));
  const storageKey = "finovix_language";
  let language = languages[localStorage.getItem(storageKey)] ? localStorage.getItem(storageKey) : "en";
  let english = {};
  let messages = {};
  let englishKeyByText = new Map();
  const translatedTextNodes = new WeakMap();

  function t(key, values = {}) {
    let value = messages[key] ?? english[key] ?? key;
    for (const [name, replacement] of Object.entries(values)) {
      value = value.replaceAll("{" + name + "}", String(replacement));
    }
    return value;
  }

  function translateUiText(text) {
    const value = String(text);
    const key = englishKeyByText.get(value);
    return key ? t(key) : value;
  }

  function applyDynamicTranslations(root = document) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(
        "script,style,textarea,.entry-description-text,.search-transaction-title,.statement-description,.scam-radar-title,.scam-radar-summary,.user-content,.user-meta",
      )) continue;
      const original = node.nodeValue || "";
      const trimmed = original.trim();
      const key = translatedTextNodes.get(node) || englishKeyByText.get(trimmed);
      if (!key) continue;
      translatedTextNodes.set(node, key);
      const translated = t(key);
      if (translated !== trimmed) node.nodeValue = original.replace(trimmed, translated);
    }
  }

  function applyTranslations(root = document) {
    root.querySelectorAll("[data-i18n]").forEach((element) => {
      const key = element.dataset.i18n;
      if (key) element.textContent = t(key);
    });
    root.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
    });
    root.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
      element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
    });
    root.querySelectorAll("[data-i18n-title]").forEach((element) => {
      element.setAttribute("title", t(element.dataset.i18nTitle));
    });
    root.querySelectorAll("[data-i18n-content]").forEach((element) => {
      element.setAttribute("content", t(element.dataset.i18nContent));
    });
    applyDynamicTranslations(root);
  }

  async function loadLanguage(code) {
    const response = await fetch("/locales/" + code + ".json", { cache: "no-cache" });
    if (!response.ok) throw new Error("Could not load language file: " + code);
    return response.json();
  }

  async function initialize() {
    try {
      english = await loadLanguage("en");
      englishKeyByText = new Map(
        Object.entries(english).map(([key, value]) => [value, key]),
      );
      messages = language === "en" ? english : { ...english, ...await loadLanguage(language) };
    } catch (error) {
      console.error("Language files could not be loaded.", error);
      messages = english;
    }
    document.documentElement.lang = language;
    applyTranslations();
    document.dispatchEvent(new CustomEvent("languagechange", { detail: { language } }));
  }

  async function setLanguage(code) {
    if (!Object.hasOwn(languages, code) || code === language) return;
    const selected = await loadLanguage(code);
    language = code;
    messages = { ...english, ...selected };
    localStorage.setItem(storageKey, code);
    document.documentElement.lang = code;
    applyTranslations();
    document.dispatchEvent(new CustomEvent("languagechange", { detail: { language: code } }));
  }

  function languageSwitcherMarkup() {
    const options = Object.entries(languages).map(([code, item]) =>
      '<button type="button" role="menuitemradio" aria-checked="' + String(code === language) +
      '" data-language="' + code + '">' + item.name + "</button>",
    ).join("");
    return '<div class="language-switcher">' +
      '<button type="button" class="language-switcher-toggle" data-language-toggle aria-expanded="false" aria-label="' +
      t("language.select") + '">' +
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>' +
      '<span>' + codeLabel(language) + "</span></button>" +
      '<div class="language-switcher-menu" role="menu" hidden>' + options + "</div></div>";
  }

  function codeLabel(code) {
    return code.toUpperCase();
  }

  document.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-language-toggle]");
    if (toggle) {
      const menu = toggle.parentElement.querySelector(".language-switcher-menu");
      const open = menu.hidden;
      document.querySelectorAll(".language-switcher-menu").forEach((item) => {
        item.hidden = true;
        item.previousElementSibling?.setAttribute("aria-expanded", "false");
      });
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      return;
    }
    const option = event.target.closest("[data-language]");
    if (option) {
      void setLanguage(option.dataset.language);
      return;
    }
    if (!event.target.closest(".language-switcher")) {
      document.querySelectorAll(".language-switcher-menu").forEach((menu) => {
        menu.hidden = true;
        menu.previousElementSibling?.setAttribute("aria-expanded", "false");
      });
    }
  });

  window.t = t;
  window.translateUiText = translateUiText;
  window.applyDynamicTranslations = applyDynamicTranslations;
  window.getLanguage = () => language;
  window.getLanguageName = (code = language) => languageNames[code] || languageNames.en;
  window.getLocale = () => languages[language].locale;
  window.languageSwitcherMarkup = languageSwitcherMarkup;
  window.i18nReady = initialize();
  const dynamicUiObserver = new MutationObserver(() => applyDynamicTranslations());
  window.i18nReady.then(() => {
    dynamicUiObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
})();
