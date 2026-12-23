/**
 * script.js - Orquestador principal de la gestión de procesos PMP (ES module)
 * Coordina i18n, persistencia, interacciones del tablero, puntuaciones,
 * ayudas de estudio, modal de evaluación y filtro de búsqueda mediante imports ES6.
 */

import {
  DEFAULT_LANG,
  UI_TRANSLATIONS_URL,
  loadTranslations,
  t,
  getLang,
  setLang,
  applyStaticTranslations,
} from "./i18n.js";
import {
  guardarEstadoTablero as guardarEstadoStorage,
  restaurarEstadoTablero as restaurarEstadoStorage,
  getSavedTheme,
  saveTheme,
} from "./storage.js";
import {
  init as initBoardInteractions,
  limpiarActividadSenalada,
  limpiarHistorialDeshacer,
  getUndoHistory,
  setUndoHistory,
} from "./board-interactions.js";
import {
  init as initScoringAndStudy,
  getStudyFeedbackState,
  setStudyFeedbackState,
  renderizarIndicadoresEstudio,
  actualizarPuntuacionesTablero,
  evaluarProgreso,
} from "./scoring-and-study.js";
import {
  init as initOverviewModal,
  renderOverviewBoard,
  isOverviewModalOpen,
} from "./overview-modal.js";
import { shuffle, shufflePendingItems } from "./helpers/shuffle.js";

const pendingColumn = document.getElementById("pending");
const shuffleBtn = document.getElementById("shuffle-btn");
const columnas = document.querySelectorAll(".columna");

const resetAllBtn = document.getElementById("reset-all-btn");
const toggleGroupCheckBtn = document.getElementById("toggle-group-check-btn");
const toggleOrderCheckBtn = document.getElementById("toggle-order-check-btn");
const langToggleBtn = document.getElementById("lang-toggle-btn");
const themeToggleBtn = document.getElementById("theme-toggle-btn");

const evaluateBtn = document.getElementById("evaluate-btn");
const modal = document.getElementById("modal-evaluacion");
const closeModal = document.querySelector(".close-modal");
const resultadosLista = document.getElementById("resultados-lista");

const filterInput = document.getElementById("task-filter");
const clearFilterBtn = document.getElementById("clear-filter");

// Constantes para modal inicio
const overviewBtn = document.getElementById("overview-btn");
const overviewModal = document.getElementById("modal-overview");
const closeOverviewModalBtn = document.querySelector(".close-overview-modal");
const overviewPhasesGrid = document.getElementById("overview-phases-grid");
// Constantes para modal fin

let pmpRawData = null;
let pmpTasks = [];
let pmpGroups = [];

// =========================================================
// 1. ENLACE CON i18n Y DATOS LOCALIZADOS DEL JSON
// =========================================================

function getGroupLabel(groupIdOrObj) {
  const lang = getLang();
  const groupId =
    typeof groupIdOrObj === "string" ? groupIdOrObj : groupIdOrObj?.id;
  const fallback =
    typeof groupIdOrObj === "object"
      ? groupIdOrObj?.label || groupIdOrObj?.key || groupId
      : groupId;

  const localized =
    pmpRawData?.i18n?.[lang]?.groups?.[groupId] ??
    pmpRawData?.i18n?.[DEFAULT_LANG]?.groups?.[groupId];

  return localized || fallback || "";
}

function getTaskContent(taskIdOrObj) {
  const lang = getLang();
  const taskId =
    typeof taskIdOrObj === "string" ? taskIdOrObj : taskIdOrObj?.id;
  const fallback =
    typeof taskIdOrObj === "object" ? taskIdOrObj?.content || taskId : taskId;

  const localized =
    pmpRawData?.i18n?.[lang]?.tasks?.[taskId] ??
    pmpRawData?.i18n?.[DEFAULT_LANG]?.tasks?.[taskId];

  return localized || fallback || "";
}

function getPhaseColumnIds() {
  if (Array.isArray(pmpGroups) && pmpGroups.length > 0) {
    return pmpGroups.map((g) => g.id);
  }
  return ["initiating", "planning", "executing", "monitoring", "closing"];
}

function actualizarTextosTareasEnDom() {
  pmpTasks.forEach((task) => {
    const el = document.getElementById(task.id);
    if (el) {
      el.textContent = getTaskContent(task);
    }
  });
}

// =========================================================
// 1.5. TEMA CLARO / OSCURO
// =========================================================

const prefersDarkMedia = window.matchMedia
  ? window.matchMedia("(prefers-color-scheme: dark)")
  : null;

function getSystemTheme() {
  return prefersDarkMedia?.matches ? "dark" : "light";
}

function getCurrentTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function updateThemeToggleButton(theme = getCurrentTheme()) {
  if (!themeToggleBtn) return;
  const isDark = theme === "dark";
  const label = isDark ? t("switchToLight") : t("switchToDark");
  themeToggleBtn.setAttribute("aria-pressed", String(isDark));
  if (label) {
    themeToggleBtn.title = label;
    themeToggleBtn.setAttribute("aria-label", label);
  }
}

function applyTheme(theme, { persist = false } = {}) {
  const normalized = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = normalized;
  updateThemeToggleButton(normalized);
  if (persist) {
    saveTheme(normalized);
  }
}

applyTheme(getSavedTheme() || getSystemTheme(), { persist: false });

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const nextTheme = getCurrentTheme() === "dark" ? "light" : "dark";
    applyTheme(nextTheme, { persist: true });
  });
}

if (prefersDarkMedia) {
  const handleSystemThemeChange = (e) => {
    if (!getSavedTheme()) {
      applyTheme(e.matches ? "dark" : "light", { persist: false });
    }
  };
  if (typeof prefersDarkMedia.addEventListener === "function") {
    prefersDarkMedia.addEventListener("change", handleSystemThemeChange);
  } else if (typeof prefersDarkMedia.addListener === "function") {
    prefersDarkMedia.addListener(handleSystemThemeChange);
  }
}

function cambiarIdioma(nextLang, { persist = true } = {}) {
  setLang(nextLang);
  applyStaticTranslations(langToggleBtn);
  updateThemeToggleButton();
  actualizarTextosTareasEnDom();
  renderGroupHeaders();
  actualizarContadoresColumnas();
  actualizarPuntuacionesTablero();
  renderizarIndicadoresEstudio();

  if (modal && modal.style.display === "block") {
    evaluarProgreso();
  }

  if (persist) {
    guardarEstadoTablero();
  }

  if (isOverviewModalOpen()) {
    renderOverviewBoard();
  }
}

if (langToggleBtn) {
  langToggleBtn.addEventListener("click", () => {
    const nextLang = getLang() === "en" ? "es" : "en";
    cambiarIdioma(nextLang, { persist: true });
  });
}

// =========================================================
// 2. PERSISTENCIA Y CARGA INICIAL
// =========================================================

function guardarEstadoTablero() {
  return guardarEstadoStorage({
    pendingColumnId: "pending",
    phaseColumnIds: getPhaseColumnIds(),
    lang: getLang(),
    filterInputId: "task-filter",
    undoHistory: getUndoHistory(),
    studyFeedback: getStudyFeedbackState(),
  });
}

function restaurarEstadoTablero() {
  const restored = restaurarEstadoStorage({
    tasks: pmpTasks,
    pendingColumn,
    filterInputId: "task-filter",
    clearFilterBtnId: "clear-filter",
    onApplyLang: (savedLang) => setLang(savedLang),
  });

  if (!restored) return false;

  setUndoHistory(restored.undoHistory);
  setStudyFeedbackState(restored.studyFeedback);
  return true;
}

async function loadPmpData() {
  try {
    const [, pmpResponse] = await Promise.all([
      loadTranslations(UI_TRANSLATIONS_URL),
      fetch(new URL("../data/pmp_data.json", import.meta.url).href),
    ]);

    const data = await pmpResponse.json();
    pmpRawData = data;
    pmpTasks = data.tasks || [];
    pmpGroups = data.groups || [];

    initBoardInteractions({
      pendingColumn,
      columnas,
      getPhaseColumnIds,
      onBoardChanged: () => {
        actualizarContadoresColumnas();
        actualizarPuntuacionesTablero();
      },
      onStatePersist: guardarEstadoTablero,
    });

    initScoringAndStudy({
      pendingColumn,
      toggleGroupCheckBtn,
      toggleOrderCheckBtn,
      evaluateBtn,
      modal,
      closeModal,
      resultadosLista,
      getTasks: () => pmpTasks,
      getGroups: () => pmpGroups,
      getPhaseColumnIds,
      getGroupLabel,
      onStatePersist: guardarEstadoTablero,
    });

    initOverviewModal({
      overviewBtn,
      modal: overviewModal,
      closeBtn: closeOverviewModalBtn,
      gridContainer: overviewPhasesGrid,
      getTasks: () => pmpTasks,
      getGroups: () => pmpGroups,
      getGroupLabel,
      getTaskContent,
    });

    applyStaticTranslations(langToggleBtn);
    updateThemeToggleButton();
    renderGroupHeaders();
    renderPendingTasks({ persist: false });
    restaurarEstadoTablero();
    applyStaticTranslations(langToggleBtn);
    updateThemeToggleButton();
    actualizarTextosTareasEnDom();
    renderGroupHeaders();
    actualizarContadoresColumnas();
    actualizarPuntuacionesTablero();
  } catch (error) {
    console.error("Error cargando los datos:", error);
  }
}

// =========================================================
// 3. CABECERAS, CONTADORES, BARAJADO Y REINICIO
// =========================================================

function renderGroupHeaders() {
  pmpGroups.forEach((group) => {
    const { id, total } = group;
    const h3 = document.querySelector(`#${id} .title-row h3`);
    if (h3) {
      const groupTotal =
        total ?? pmpTasks.filter((t) => t.group === id).length;
      const tituloBase = getGroupLabel(group);
      h3.dataset.baseTitle = tituloBase;
      h3.dataset.groupTotal = groupTotal;
      h3.innerHTML = `${tituloBase} <span class="group-total">(${groupTotal})</span>`;
    }
  });
}

function actualizarContadoresColumnas() {
  const pendingTitle = document.querySelector("#pending .col-header h3");
  if (pendingTitle) {
    const basePending = t("pendingTitle");
    pendingTitle.dataset.baseTitle = basePending;
    const cantidadPending = pendingColumn.querySelectorAll(".item").length;
    pendingTitle.innerHTML = `${basePending} <span class="col-count">(${cantidadPending})</span>`;
  }

  pmpGroups.forEach((group) => {
    const { id, total } = group;
    const columna = document.getElementById(id);
    const h3 = document.querySelector(`#${id} .title-row h3`);
    if (!columna || !h3) return;

    const tituloBase = getGroupLabel(group);
    h3.dataset.baseTitle = tituloBase;

    const groupTotal =
      total ?? pmpTasks.filter((t) => t.group === id).length;
    const cantidadActual = columna.querySelectorAll(".item").length;

    h3.innerHTML = `${tituloBase} <span class="group-total">${cantidadActual}/${groupTotal}</span>`;
  });
}

function shufflePendingTasks({ persist = true } = {}) {
  return shufflePendingItems({
    pendingColumn,
    onBeforeShuffle: limpiarActividadSenalada,
    onAfterShuffle: () => {
      actualizarContadoresColumnas();
      if (persist) {
        guardarEstadoTablero();
      }
    },
  });
}

function renderPendingTasks({ persist = true } = {}) {
  if (pmpTasks.length === 0) return;

  limpiarActividadSenalada();
  limpiarHistorialDeshacer();

  const pendingItems = pendingColumn.querySelectorAll(".item");
  pendingItems.forEach((item) => item.remove());

  const randomizedTasks = shuffle([...pmpTasks]);
  randomizedTasks.forEach((task) => {
    const taskDiv = document.createElement("div");
    taskDiv.className = "item";
    taskDiv.id = task.id;
    taskDiv.draggable = true;
    taskDiv.textContent = getTaskContent(task);
    taskDiv.dataset.correctGroup = task.group;
    pendingColumn.appendChild(taskDiv);
  });

  actualizarContadoresColumnas();
  renderizarIndicadoresEstudio();
  if (persist) {
    guardarEstadoTablero();
  }
}

function clearToPending(columnId) {
  const targetColumn = document.getElementById(columnId);
  if (!targetColumn) return;

  const itemsToMove = Array.from(targetColumn.querySelectorAll(".item"));
  if (itemsToMove.length === 0) return;

  const currentPendingItems = Array.from(
    pendingColumn.querySelectorAll(".item")
  );
  const allItemsToShuffle = [...itemsToMove, ...currentPendingItems];

  itemsToMove.forEach((item) => item.remove());
  currentPendingItems.forEach((item) => item.remove());

  const shuffledItems = shuffle(allItemsToShuffle);
  shuffledItems.forEach((item) => pendingColumn.appendChild(item));

  actualizarContadoresColumnas();
  actualizarPuntuacionesTablero();
  guardarEstadoTablero();
}

function resetAllCompleted() {
  let itemsToReturn = [];

  pmpGroups.forEach(({ id }) => {
    const col = document.getElementById(id);
    if (col) {
      const items = Array.from(col.querySelectorAll(".item"));
      itemsToReturn = [...itemsToReturn, ...items];
      items.forEach((item) => item.remove());
    }
  });

  if (itemsToReturn.length === 0) return;

  limpiarHistorialDeshacer();

  const currentPending = Array.from(pendingColumn.querySelectorAll(".item"));
  const totalToShuffle = [...itemsToReturn, ...currentPending];

  currentPending.forEach((item) => item.remove());

  const shuffled = shuffle(totalToShuffle);
  shuffled.forEach((item) => pendingColumn.appendChild(item));

  const todosLosStats = document.querySelectorAll(".stats-row");
  todosLosStats.forEach((row) => {
    if (row.id === "stats-completed") {
      row.innerHTML = `${t("pendingLabel")}: <span class="stat-val">0%</span> | ${t("totalAccuracyLabel")}: <span class="stat-val">0%</span>`;
    } else {
      row.innerHTML = `${t("accuracyLabel")}: <span class="stat-val">0%</span> | ${t("orderLabel")}: <span class="stat-val">0%</span>`;
    }
  });

  actualizarContadoresColumnas();
  actualizarPuntuacionesTablero();
  guardarEstadoTablero();
}

document.querySelectorAll(".btn-clear-column[data-column]").forEach((btn) => {
  btn.addEventListener("click", () => clearToPending(btn.dataset.column));
});

if (resetAllBtn) {
  resetAllBtn.addEventListener("click", resetAllCompleted);
}

shuffleBtn.addEventListener("click", () => shufflePendingTasks({ persist: true }));
document.addEventListener("DOMContentLoaded", loadPmpData);

// =========================================================
// 4. FILTRO DE BÚSQUEDA EN PENDIENTES
// =========================================================

filterInput.addEventListener("input", function () {
  const searchTerm = filterInput.value.toLowerCase();
  const pendingItems = pendingColumn.querySelectorAll(".item");

  clearFilterBtn.style.display = searchTerm.length > 0 ? "block" : "none";

  pendingItems.forEach((item) => {
    const text = item.textContent.toLowerCase();
    if (text.includes(searchTerm)) {
      item.style.display = "block";
    } else {
      item.style.display = "none";
    }
  });

  guardarEstadoTablero();
});

clearFilterBtn.addEventListener("click", function () {
  filterInput.value = "";
  this.style.display = "none";

  const pendingItems = pendingColumn.querySelectorAll(".item");
  pendingItems.forEach((item) => {
    item.style.display = "block";
  });

  guardarEstadoTablero();
  filterInput.focus();
});
