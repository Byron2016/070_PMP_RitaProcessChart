/**
 * i18n.js - Módulo de internacionalización (EN / ES)
 * Carga los textos de UI desde ./src/data/ui_translations.json y traduce
 * etiquetas estáticas, placeholders, tooltips y textos dinámicos.
 */

(function (global) {
  const SUPPORTED_LANGS = Object.freeze(["en", "es"]);
  const DEFAULT_LANG = "en";
  const UI_TRANSLATIONS_URL = "../data/ui_translations.json";

  // Respaldo mínimo por si falla la carga de ui_translations.json
  const FALLBACK_TRANSLATIONS = Object.freeze({
    en: Object.freeze({
      pageTitle: "Project Management Processes",
      pendingTitle: "PENDING",
      completedTitle: "COMPLETED",
      toggleBtnLabel: "EN",
      switchToEs: "Switch to Spanish",
      switchToEn: "Switch to English",
      pendingLabel: "Pending",
      totalAccuracyLabel: "Total accuracy",
      accuracyLabel: "Accuracy",
      orderLabel: "Order",
      badgeGroupOk: "Group: ✓",
      badgeGroupBad: "Group: ✕",
      badgeOrderOk: "Order: ✓",
      badgeOrderBad: "Order: ✕",
    }),
    es: Object.freeze({
      pageTitle: "Procesos de Dirección de Proyectos",
      pendingTitle: "PENDIENTES",
      completedTitle: "COMPLETADOS",
      toggleBtnLabel: "ES",
      switchToEs: "Cambiar a español",
      switchToEn: "Cambiar a inglés",
      pendingLabel: "Pendientes",
      totalAccuracyLabel: "Aciertos totales",
      accuracyLabel: "Aciertos",
      orderLabel: "Orden",
      badgeGroupOk: "Grupo: ✓",
      badgeGroupBad: "Grupo: ✕",
      badgeOrderOk: "Orden: ✓",
      badgeOrderBad: "Orden: ✕",
    }),
  });

  let currentLang = DEFAULT_LANG;
  let uiDictionary = FALLBACK_TRANSLATIONS;

  function normalizeLang(lang) {
    return SUPPORTED_LANGS.includes(lang) ? lang : DEFAULT_LANG;
  }

  async function loadTranslations(url = UI_TRANSLATIONS_URL) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al cargar ${url}`);
      }
      const data = await response.json();
      if (data && typeof data === "object") {
        uiDictionary = data;
      }
    } catch (error) {
      console.warn(
        "No se pudo cargar ui_translations.json; usando diccionario de respaldo:",
        error
      );
    }
    return uiDictionary;
  }

  function t(key) {
    const dict = uiDictionary[currentLang] || uiDictionary[DEFAULT_LANG] || {};
    return (
      dict[key] ??
      uiDictionary[DEFAULT_LANG]?.[key] ??
      FALLBACK_TRANSLATIONS[currentLang]?.[key] ??
      FALLBACK_TRANSLATIONS[DEFAULT_LANG]?.[key] ??
      ""
    );
  }

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    currentLang = normalizeLang(lang);
    return currentLang;
  }

  function toggleLang() {
    currentLang = currentLang === "en" ? "es" : "en";
    return currentLang;
  }

  function applyStaticTranslations(langToggleBtn = document.getElementById("lang-toggle-btn")) {
    document.documentElement.lang = currentLang;

    const titleText = t("pageTitle");
    if (titleText) {
      document.title = titleText;
    }

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const text = t(el.dataset.i18n);
      if (text) el.textContent = text;
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const text = t(el.dataset.i18nPlaceholder);
      if (text) el.placeholder = text;
    });

    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const text = t(el.dataset.i18nTitle);
      if (text) el.title = text;
    });

    if (langToggleBtn) {
      langToggleBtn.textContent = t("toggleBtnLabel") || currentLang.toUpperCase();
      langToggleBtn.title =
        currentLang === "en" ? t("switchToEs") : t("switchToEn");
    }
  }

  global.I18n = Object.freeze({
    DEFAULT_LANG,
    SUPPORTED_LANGS,
    loadTranslations,
    t,
    getLang,
    setLang,
    toggleLang,
    applyStaticTranslations,
  });
})(window);