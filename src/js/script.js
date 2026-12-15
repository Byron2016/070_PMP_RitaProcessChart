/**
 * script.js - Gestión de procesos PMP
 * Movimiento preciso con guía visual (placeholder), atajos de teclado parametrizados
 * con alias (i/a, p/s, e/d, m/f, c), retorno a PENDING (v), deshacer última acción (z),
 * scroll automático, persistencia en localStorage, ayudas visuales de estudio, limpieza
 * e internacionalización (i18n: EN / ES).
 */

/**
 * Si en algún momento quieres ajustar la velocidad del scroll o desactivarlo sin tocar la lógica, solo modifica las propiedades del objeto AUTO_SCROLL_CONFIG al inicio del archivo (enabled, behavior, highlightDurationMs).
 */

const pendingColumn = document.getElementById("pending");
const shuffleBtn = document.getElementById("shuffle-btn");
const columnas = document.querySelectorAll(".columna");

const resetAllBtn = document.getElementById("reset-all-btn");
const toggleGroupCheckBtn = document.getElementById("toggle-group-check-btn");
const toggleOrderCheckBtn = document.getElementById("toggle-order-check-btn");
const langToggleBtn = document.getElementById("lang-toggle-btn");

// Mapa parametrizado de teclas (y alias) hacia el ID de la columna de fase destino
const KEY_TO_COLUMN_MAP = Object.freeze({
  i: "initiating",
  a: "initiating",
  p: "planning",
  s: "planning",
  e: "executing",
  d: "executing",
  m: "monitoring",
  f: "monitoring",
  c: "closing",
});

// Teclas parametrizadas para retornar una actividad desde una fase hacia PENDING
const RETURN_TO_PENDING_KEYS = Object.freeze(["v"]);

// Tecla parametrizada para deshacer la última actividad movida
const UNDO_LAST_ACTION_KEY = "z";

// Configuración parametrizada del historial de deshacer
const UNDO_HISTORY_CONFIG = Object.freeze({
  enabled: true,
  maxSteps: 100,
});

// Configuración parametrizada del desplazamiento automático al mover con teclado
const AUTO_SCROLL_CONFIG = Object.freeze({
  enabled: true,
  behavior: "smooth",
  block: "nearest",
  inline: "nearest",
  highlightDurationMs: 900,
});

// Configuración parametrizada de persistencia en localStorage
const STORAGE_CONFIG = Object.freeze({
  enabled: true,
  key: "pmp_rita_process_chart_state_v1",
  saveUndoHistory: true,
});

// Idiomas soportados e idioma inicial por defecto ("en")
const SUPPORTED_LANGS = Object.freeze(["en", "es"]);
const DEFAULT_LANG = "en";

const UI_TRANSLATIONS = Object.freeze({
  en: {
    pageTitle: "Project Management Processes",
    pendingTitle: "PENDING",
    completedTitle: "COMPLETED",
    toggleBtnLabel: "EN",
    switchToEs: "Switch to Spanish",
    switchToEn: "Switch to English",
    shuffleTasks: "Shuffle tasks",
    filterPlaceholder: "Filter tasks...",
    clearSearch: "Clear search",
    toggleGroupCheck: "Show/hide whether in the correct group",
    toggleOrderCheck: "Show/hide whether in the correct order",
    resetAll: "Reset all to pending",
    evaluateResults: "Evaluate results",
    clearColumn: "Clear column",
    modalTitle: "Evaluation Results",
    modalSummaryTitle: "Overall Summary",
    pendingLabel: "Pending",
    totalAccuracyLabel: "Total accuracy",
    accuracyLabel: "Accuracy",
    orderLabel: "Order",
    badgeGroupOk: "Group: ✓",
    badgeGroupBad: "Group: ✕",
    badgeOrderOk: "Order: ✓",
    badgeOrderBad: "Order: ✕",
  },
  es: {
    pageTitle: "Procesos de Dirección de Proyectos",
    pendingTitle: "PENDIENTES",
    completedTitle: "COMPLETADOS",
    toggleBtnLabel: "ES",
    switchToEs: "Cambiar a español",
    switchToEn: "Cambiar a inglés",
    shuffleTasks: "Mezclar tareas",
    filterPlaceholder: "Filtrar tareas...",
    clearSearch: "Limpiar búsqueda",
    toggleGroupCheck: "Mostrar/ocultar si está en el grupo correcto",
    toggleOrderCheck: "Mostrar/ocultar si está en el orden correcto",
    resetAll: "Reiniciar todo a pendientes",
    evaluateResults: "Evaluar resultados",
    clearColumn: "Limpiar columna",
    modalTitle: "Resultados de Evaluación",
    modalSummaryTitle: "Resumen General",
    pendingLabel: "Pendientes",
    totalAccuracyLabel: "Aciertos totales",
    accuracyLabel: "Aciertos",
    orderLabel: "Orden",
    badgeGroupOk: "Grupo: ✓",
    badgeGroupBad: "Grupo: ✕",
    badgeOrderOk: "Orden: ✓",
    badgeOrderBad: "Orden: ✕",
  },
});

let currentLang = DEFAULT_LANG;

// Estado parametrizado de ayudas visuales de estudio (solo columnas de fase, nunca PENDING)
const studyFeedbackState = {
  showGroupCheck: false,
  showOrderCheck: false,
};

// Referencia a la actividad actualmente señalada con el mouse en el tablero
let pointedItem = null;

// Pila de acciones para deshacer movimientos de actividades
let undoHistoryStack = [];

// 1. Crear el marcador visual (Placeholder)
const placeholder = document.createElement("div");
placeholder.className = "placeholder";

let pmpRawData = null;
let pmpTasks = [];
let pmpGroups = [];

// =========================================================
// 0. INTERNACIONALIZACIÓN (i18n)
// =========================================================

function normalizeLang(lang) {
  return SUPPORTED_LANGS.includes(lang) ? lang : DEFAULT_LANG;
}

function getUiText(key) {
  const dict = UI_TRANSLATIONS[currentLang] || UI_TRANSLATIONS[DEFAULT_LANG];
  return dict[key] ?? UI_TRANSLATIONS[DEFAULT_LANG][key] ?? "";
}

function getGroupLabel(groupIdOrObj) {
  const groupId =
    typeof groupIdOrObj === "string" ? groupIdOrObj : groupIdOrObj?.id;
  const fallback =
    typeof groupIdOrObj === "object"
      ? groupIdOrObj?.label || groupIdOrObj?.key || groupId
      : groupId;

  const localized =
    pmpRawData?.i18n?.[currentLang]?.groups?.[groupId] ??
    pmpRawData?.i18n?.[DEFAULT_LANG]?.groups?.[groupId];

  return localized || fallback || "";
}

function getTaskContent(taskIdOrObj) {
  const taskId =
    typeof taskIdOrObj === "string" ? taskIdOrObj : taskIdOrObj?.id;
  const fallback =
    typeof taskIdOrObj === "object" ? taskIdOrObj?.content || taskId : taskId;

  const localized =
    pmpRawData?.i18n?.[currentLang]?.tasks?.[taskId] ??
    pmpRawData?.i18n?.[DEFAULT_LANG]?.tasks?.[taskId];

  return localized || fallback || "";
}

function aplicarTextosEstaticosIdioma() {
  document.documentElement.lang = currentLang;
  document.title = getUiText("pageTitle");

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    const text = getUiText(key);
    if (text) el.textContent = text;
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    const text = getUiText(key);
    if (text) el.placeholder = text;
  });

  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.dataset.i18nTitle;
    const text = getUiText(key);
    if (text) el.title = text;
  });

  if (langToggleBtn) {
    langToggleBtn.textContent =
      currentLang === "en"
        ? UI_TRANSLATIONS.en.toggleBtnLabel
        : UI_TRANSLATIONS.es.toggleBtnLabel;
    langToggleBtn.title =
      currentLang === "en" ? getUiText("switchToEs") : getUiText("switchToEn");
  }
}

function actualizarTextosTareasEnDom() {
  pmpTasks.forEach((task) => {
    const el = document.getElementById(task.id);
    if (el) {
      el.textContent = getTaskContent(task);
    }
  });
}

function cambiarIdioma(nextLang, { persist = true } = {}) {
  currentLang = normalizeLang(nextLang);
  aplicarTextosEstaticosIdioma();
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
}

if (langToggleBtn) {
  langToggleBtn.addEventListener("click", () => {
    const nextLang = currentLang === "en" ? "es" : "en";
    cambiarIdioma(nextLang, { persist: true });
  });
}

// Devuelve los IDs de las columnas de fase (desde el JSON o por defecto)
function getPhaseColumnIds() {
  if (Array.isArray(pmpGroups) && pmpGroups.length > 0) {
    return pmpGroups.map((g) => g.id);
  }
  return ["initiating", "planning", "executing", "monitoring", "closing"];
}

// Indica si un elemento pertenece a alguna columna de fase
function esItemEnFase(item) {
  if (!item) return false;
  return getPhaseColumnIds().some((groupId) => {
    const col = document.getElementById(groupId);
    return col && col.contains(item);
  });
}

// =========================================================
// 1B. AYUDAS VISUALES DE ESTUDIO (GRUPO Y ORDEN EN FASES)
// =========================================================

function evaluarOrdenItemEnSecuencia(item, index, secuenciaMaestra) {
  if (!item || !Array.isArray(secuenciaMaestra) || secuenciaMaestra.length === 0) {
    return false;
  }
  const posicionEnMaestra = secuenciaMaestra.indexOf(item.id);
  if (posicionEnMaestra === -1) return false;

  if (index === 0) {
    return posicionEnMaestra === 0;
  }

  const prevItem = item.parentElement?.querySelectorAll(".item")[index - 1];
  if (!prevItem) return false;

  const posicionAnteriorEnMaestra = secuenciaMaestra.indexOf(prevItem.id);
  return (
    posicionAnteriorEnMaestra !== -1 &&
    posicionEnMaestra > posicionAnteriorEnMaestra
  );
}

function crearBadgeEstudio(texto, esCorrecto) {
  const span = document.createElement("span");
  span.className = `study-badge ${esCorrecto ? "study-badge--ok" : "study-badge--bad"}`;
  span.textContent = texto;
  return span;
}

function actualizarBotonesEstudioVisual() {
  if (toggleGroupCheckBtn) {
    toggleGroupCheckBtn.classList.toggle(
      "is-active",
      studyFeedbackState.showGroupCheck
    );
    toggleGroupCheckBtn.setAttribute(
      "aria-pressed",
      String(studyFeedbackState.showGroupCheck)
    );
  }

  if (toggleOrderCheckBtn) {
    toggleOrderCheckBtn.classList.toggle(
      "is-active",
      studyFeedbackState.showOrderCheck
    );
    toggleOrderCheckBtn.setAttribute(
      "aria-pressed",
      String(studyFeedbackState.showOrderCheck)
    );
  }
}

/**
 * Renderiza o limpia los indicadores de grupo correcto y orden correcto
 * únicamente en las tarjetas de las columnas de fase (excluyendo PENDING).
 * @param {Object} feedbackState
 */
function renderizarIndicadoresEstudio(feedbackState = studyFeedbackState) {
  const showGroup = Boolean(feedbackState?.showGroupCheck);
  const showOrder = Boolean(feedbackState?.showOrderCheck);

  if (pendingColumn) {
    pendingColumn
      .querySelectorAll(".item-study-badges")
      .forEach((badgeContainer) => badgeContainer.remove());
  }

  getPhaseColumnIds().forEach((groupId) => {
    const col = document.getElementById(groupId);
    if (!col) return;

    const secuenciaMaestra = pmpTasks
      .filter((t) => t.group === groupId)
      .map((t) => t.id);

    const items = Array.from(col.querySelectorAll(".item"));
    items.forEach((item, index) => {
      item.querySelectorAll(".item-study-badges").forEach((el) => el.remove());

      if (!showGroup && !showOrder) return;

      const container = document.createElement("div");
      container.className = "item-study-badges";

      if (showGroup) {
        const grupoOk = item.dataset.correctGroup === groupId;
        container.appendChild(
          crearBadgeEstudio(
            grupoOk ? getUiText("badgeGroupOk") : getUiText("badgeGroupBad"),
            grupoOk
          )
        );
      }

      if (showOrder) {
        const ordenOk = evaluarOrdenItemEnSecuencia(
          item,
          index,
          secuenciaMaestra
        );
        container.appendChild(
          crearBadgeEstudio(
            ordenOk ? getUiText("badgeOrderOk") : getUiText("badgeOrderBad"),
            ordenOk
          )
        );
      }

      item.appendChild(container);
    });
  });

  actualizarBotonesEstudioVisual();
}

function alternarAyudaEstudio(optionName, { persist = true } = {}) {
  if (!(optionName in studyFeedbackState)) return;
  studyFeedbackState[optionName] = !studyFeedbackState[optionName];
  renderizarIndicadoresEstudio(studyFeedbackState);
  if (persist) {
    guardarEstadoTablero();
  }
}

if (toggleGroupCheckBtn) {
  toggleGroupCheckBtn.addEventListener("click", () =>
    alternarAyudaEstudio("showGroupCheck")
  );
}

if (toggleOrderCheckBtn) {
  toggleOrderCheckBtn.addEventListener("click", () =>
    alternarAyudaEstudio("showOrderCheck")
  );
}

// =========================================================
// 1C. PERSISTENCIA PARAMETRIZADA EN LOCALSTORAGE
// =========================================================

function obtenerOrdenActualColumnas() {
  const columnIds = ["pending", ...getPhaseColumnIds()];
  return columnIds.reduce((acc, colId) => {
    const col = document.getElementById(colId);
    acc[colId] = col
      ? Array.from(col.querySelectorAll(".item")).map((item) => item.id)
      : [];
    return acc;
  }, {});
}

function guardarEstadoTablero(storageConfig = STORAGE_CONFIG) {
  if (!storageConfig?.enabled) return false;

  try {
    const filterInputEl = document.getElementById("task-filter");
    const payload = {
      version: 2,
      lang: currentLang,
      columns: obtenerOrdenActualColumnas(),
      filterText: filterInputEl ? filterInputEl.value : "",
      undoHistory: storageConfig.saveUndoHistory ? undoHistoryStack : [],
      studyFeedback: {
        showGroupCheck: Boolean(studyFeedbackState.showGroupCheck),
        showOrderCheck: Boolean(studyFeedbackState.showOrderCheck),
      },
    };
    window.localStorage.setItem(storageConfig.key, JSON.stringify(payload));
    return true;
  } catch (error) {
    console.warn("No se pudo guardar el estado en localStorage:", error);
    return false;
  }
}

function restaurarEstadoTablero(storageConfig = STORAGE_CONFIG) {
  if (!storageConfig?.enabled) return false;

  try {
    const raw = window.localStorage.getItem(storageConfig.key);
    if (!raw) return false;

    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object" || !saved.columns) return false;

    if (saved.lang) {
      currentLang = normalizeLang(saved.lang);
    }

    const validIds = new Set(pmpTasks.map((t) => t.id));
    const placedIds = new Set();

    Object.entries(saved.columns).forEach(([colId, ids]) => {
      const col = document.getElementById(colId);
      if (!col || !Array.isArray(ids)) return;

      ids.forEach((id) => {
        if (!validIds.has(id) || placedIds.has(id)) return;
        const item = document.getElementById(id);
        if (item) {
          col.appendChild(item);
          placedIds.add(id);
        }
      });
    });

    pmpTasks.forEach((task) => {
      if (!placedIds.has(task.id) && pendingColumn) {
        const item = document.getElementById(task.id);
        if (item) pendingColumn.appendChild(item);
      }
    });

    if (storageConfig.saveUndoHistory && Array.isArray(saved.undoHistory)) {
      undoHistoryStack = saved.undoHistory.filter(
        (entry) => entry && validIds.has(entry.itemId)
      );
    }

    if (saved.studyFeedback && typeof saved.studyFeedback === "object") {
      studyFeedbackState.showGroupCheck = Boolean(
        saved.studyFeedback.showGroupCheck
      );
      studyFeedbackState.showOrderCheck = Boolean(
        saved.studyFeedback.showOrderCheck
      );
    }

    const filterInputEl = document.getElementById("task-filter");
    const clearFilterBtnEl = document.getElementById("clear-filter");
    if (filterInputEl && typeof saved.filterText === "string") {
      filterInputEl.value = saved.filterText;
      if (clearFilterBtnEl) {
        clearFilterBtnEl.style.display =
          saved.filterText.length > 0 ? "block" : "none";
      }
      filterInputEl.dispatchEvent(new Event("input"));
    }

    return true;
  } catch (error) {
    console.warn("No se pudo restaurar el estado desde localStorage:", error);
    return false;
  }
}

// 2. Carga inicial de datos
async function loadPmpData() {
  try {
    aplicarTextosEstaticosIdioma();
    const response = await fetch("./src/data/pmp_data.json");
    const data = await response.json();
    pmpRawData = data;
    pmpTasks = data.tasks || [];
    pmpGroups = data.groups || [];
    renderGroupHeaders();
    renderPendingTasks({ persist: false });
    restaurarEstadoTablero();
    aplicarTextosEstaticosIdioma();
    actualizarTextosTareasEnDom();
    renderGroupHeaders();
    actualizarContadoresColumnas();
    actualizarPuntuacionesTablero();
  } catch (error) {
    console.error("Error cargando el JSON:", error);
  }
}

// Renderiza el título y el total de tareas de cada grupo desde el JSON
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

// Actualiza en tiempo real cuántos elementos hay en cada columna
function actualizarContadoresColumnas() {
  const pendingTitle = document.querySelector("#pending .col-header h3");
  if (pendingTitle) {
    const basePending = getUiText("pendingTitle");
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

// 3. Función de barajado (Fisher-Yates)
function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// 4. Renderizar tareas y limpiar todo el tablero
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

// 5. Mover elementos de una columna específica a Pending y barajarlos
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

// 6. Cálculo de posición para inserción entre elementos
function getDragAfterElement(container, y) {
  const draggableElements = [
    ...container.querySelectorAll(".item:not(.dragging):not(.placeholder)"),
  ];

  return draggableElements.reduce(
    (closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;

      if (offset < 0 && offset > closest.offset) {
        return { offset: offset, element: child };
      } else {
        return closest;
      }
    },
    { offset: Number.NEGATIVE_INFINITY }
  ).element;
}

/**
 * Recolecta todos los items de todas las fases de COMPLETED
 * y los devuelve a PENDING barajados.
 */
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
      row.innerHTML = `${getUiText("pendingLabel")}: <span class="stat-val">0%</span> | ${getUiText("totalAccuracyLabel")}: <span class="stat-val">0%</span>`;
    } else {
      row.innerHTML = `${getUiText("accuracyLabel")}: <span class="stat-val">0%</span> | ${getUiText("orderLabel")}: <span class="stat-val">0%</span>`;
    }
  });

  actualizarContadoresColumnas();
  actualizarPuntuacionesTablero();
  guardarEstadoTablero();
}

if (resetAllBtn) {
  resetAllBtn.addEventListener("click", resetAllCompleted);
}

// =========================================================
// 6B. MOVIMIENTO PARAMETRIZADO, DESHACER (z) Y SCROLL AUTOMÁTICO
// =========================================================

function limpiarActividadSenalada() {
  if (pointedItem) {
    pointedItem.classList.remove("pointed-item");
    pointedItem = null;
  }
}

function establecerActividadSenalada(item) {
  if (pointedItem === item) return;
  limpiarActividadSenalada();
  if (item && item.classList.contains("item")) {
    pointedItem = item;
    pointedItem.classList.add("pointed-item");
  }
}

function limpiarHistorialDeshacer() {
  undoHistoryStack = [];
}

function registrarMovimientoEnHistorial(
  item,
  previousParent,
  previousNextSibling,
  historyConfig = UNDO_HISTORY_CONFIG
) {
  if (!historyConfig?.enabled || !item || !previousParent) return;

  undoHistoryStack.push({
    itemId: item.id,
    previousParentId: previousParent.id,
    previousNextSiblingId: previousNextSibling?.id || null,
  });

  if (undoHistoryStack.length > historyConfig.maxSteps) {
    undoHistoryStack.shift();
  }
}

function enfocarActividadEnColumna(
  item,
  targetColumn,
  scrollOptions = AUTO_SCROLL_CONFIG
) {
  if (!scrollOptions?.enabled || !item || !targetColumn) return;

  requestAnimationFrame(() => {
    targetColumn.scrollTo({
      top: targetColumn.scrollHeight,
      behavior: scrollOptions.behavior,
    });

    item.scrollIntoView({
      behavior: scrollOptions.behavior,
      block: scrollOptions.block,
      inline: scrollOptions.inline,
    });

    item.classList.remove("item-just-moved");
    void item.offsetWidth;
    item.classList.add("item-just-moved");

    setTimeout(() => {
      item.classList.remove("item-just-moved");
    }, scrollOptions.highlightDurationMs);
  });
}

function moverActividadAColumna(
  item,
  targetColumnId,
  scrollOptions = AUTO_SCROLL_CONFIG,
  options = {}
) {
  const targetColumn = document.getElementById(targetColumnId);
  if (!item || !targetColumn) return false;

  const { recordHistory = true, beforeElement = null } = options;
  const previousParent = item.parentElement;
  const previousNextSibling = item.nextElementSibling;

  if (pointedItem === item) {
    limpiarActividadSenalada();
  }

  item.classList.remove("dragging", "pointed-item");

  if (beforeElement && beforeElement.parentNode === targetColumn) {
    targetColumn.insertBefore(item, beforeElement);
  } else {
    targetColumn.appendChild(item);
  }

  const movedToDifferentSpot =
    previousParent !== targetColumn || item.nextElementSibling !== previousNextSibling;

  if (recordHistory && movedToDifferentSpot) {
    registrarMovimientoEnHistorial(item, previousParent, previousNextSibling);
  }

  actualizarContadoresColumnas();
  actualizarPuntuacionesTablero();
  enfocarActividadEnColumna(item, targetColumn, scrollOptions);
  guardarEstadoTablero();

  return true;
}

function deshacerUltimaActividad(scrollOptions = AUTO_SCROLL_CONFIG) {
  while (undoHistoryStack.length > 0) {
    const lastEntry = undoHistoryStack.pop();
    const item = document.getElementById(lastEntry.itemId);
    const previousParent = document.getElementById(lastEntry.previousParentId);

    if (!item || !previousParent) continue;

    const referenceNode = lastEntry.previousNextSiblingId
      ? document.getElementById(lastEntry.previousNextSiblingId)
      : null;

    const validBeforeElement =
      referenceNode && referenceNode.parentNode === previousParent
        ? referenceNode
        : null;

    return moverActividadAColumna(item, previousParent.id, scrollOptions, {
      recordHistory: false,
      beforeElement: validBeforeElement,
    });
  }

  return false;
}

function resolverDestinoPorTecla(
  item,
  normalizedKey,
  keyMap = KEY_TO_COLUMN_MAP,
  returnKeys = RETURN_TO_PENDING_KEYS
) {
  if (!item) return null;

  const normalizedReturnKeys = Array.isArray(returnKeys)
    ? returnKeys.map((k) => String(k).toLowerCase())
    : [];

  if (normalizedReturnKeys.includes(normalizedKey) && esItemEnFase(item)) {
    return "pending";
  }

  return keyMap[normalizedKey] || null;
}

function manejarAtajoTecladoGrupo(
  event,
  keyMap = KEY_TO_COLUMN_MAP,
  scrollOptions = AUTO_SCROLL_CONFIG,
  returnKeys = RETURN_TO_PENDING_KEYS,
  undoKey = UNDO_LAST_ACTION_KEY
) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  const activeTag = document.activeElement?.tagName;
  if (
    activeTag === "INPUT" ||
    activeTag === "TEXTAREA" ||
    document.activeElement?.isContentEditable
  ) {
    return;
  }

  const normalizedKey = (event.key || "").toLowerCase();

  if (normalizedKey === String(undoKey).toLowerCase()) {
    if (deshacerUltimaActividad(scrollOptions)) {
      event.preventDefault();
    }
    return;
  }

  if (
    !pointedItem ||
    !document.body.contains(pointedItem) ||
    pointedItem.style.display === "none"
  ) {
    return;
  }

  const targetColumnId = resolverDestinoPorTecla(
    pointedItem,
    normalizedKey,
    keyMap,
    returnKeys
  );
  if (!targetColumnId) return;

  event.preventDefault();
  moverActividadAColumna(pointedItem, targetColumnId, scrollOptions);
}

const columnasObservables = [
  pendingColumn,
  ...getPhaseColumnIds().map((id) => document.getElementById(id)),
].filter(Boolean);

columnasObservables.forEach((col) => {
  col.addEventListener("mouseover", (e) => {
    const item = e.target.closest(".item");
    if (item && col.contains(item)) {
      establecerActividadSenalada(item);
    }
  });

  col.addEventListener("mouseleave", (e) => {
    if (pointedItem && col.contains(pointedItem) && !col.contains(e.relatedTarget)) {
      limpiarActividadSenalada();
    }
  });
});

document.addEventListener("keydown", (e) =>
  manejarAtajoTecladoGrupo(
    e,
    KEY_TO_COLUMN_MAP,
    AUTO_SCROLL_CONFIG,
    RETURN_TO_PENDING_KEYS,
    UNDO_LAST_ACTION_KEY
  )
);

// =========================================================
// 7. EVENTOS DE DRAG & DROP
// =========================================================

document.addEventListener("dragstart", (e) => {
  if (e.target.classList.contains("item")) {
    limpiarActividadSenalada();
    e.dataTransfer.setData("text/plain", e.target.id);
    e.target.classList.add("dragging");
    e.dataTransfer.dropEffect = "move";
  }
});

columnas.forEach((columna) => {
  columna.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.stopPropagation();
    columna.classList.add("columna-hover");

    const afterElement = getDragAfterElement(columna, e.clientY);

    if (afterElement == null) {
      columna.appendChild(placeholder);
    } else {
      columna.insertBefore(placeholder, afterElement);
    }
  });

  columna.addEventListener("dragleave", () => {
    columna.classList.remove("columna-hover");
  });

  columna.addEventListener("drop", (e) => {
    e.preventDefault();
    e.stopPropagation();
    columna.classList.remove("columna-hover");

    const id = e.dataTransfer.getData("text/plain");
    const tarjeta = document.getElementById(id);

    if (tarjeta && placeholder.parentNode) {
      const targetColumn = placeholder.parentNode;
      const beforeElement =
        placeholder.nextElementSibling &&
        placeholder.nextElementSibling.classList.contains("item")
          ? placeholder.nextElementSibling
          : null;

      targetColumn.insertBefore(tarjeta, placeholder);
      placeholder.remove();

      moverActividadAColumna(
        tarjeta,
        targetColumn.id,
        { ...AUTO_SCROLL_CONFIG, enabled: false },
        { recordHistory: true, beforeElement }
      );
      return;
    }
    placeholder.remove();

    actualizarContadoresColumnas();
    actualizarPuntuacionesTablero();
  });
});

function actualizarPuntuacionesTablero() {
  let aciertosGlobalesTotal = 0;

  const getClaseColor = (valor) => {
    const num = parseFloat(valor);
    if (num < 50) return "stat-low";
    if (num < 85) return "stat-medium";
    return "stat-high";
  };

  pmpGroups.forEach(({ id, total }) => {
    const columna = document.getElementById(id);
    if (!columna) return;

    const itemsEnColumna = Array.from(columna.querySelectorAll(".item"));
    const grupoCorrecto = id;

    const secuenciaMaestra = pmpTasks
      .filter((t) => t.group === grupoCorrecto)
      .map((t) => t.id);

    const totalItemsEsperados = total ?? secuenciaMaestra.length;
    const correctosEnFase = itemsEnColumna.filter(
      (item) => item.dataset.correctGroup === grupoCorrecto
    ).length;

    aciertosGlobalesTotal += correctosEnFase;

    const pctAciertos =
      totalItemsEsperados > 0
        ? ((correctosEnFase / totalItemsEsperados) * 100).toFixed(1)
        : "0.0";

    let puntosOrden = 0;
    itemsEnColumna.forEach((item, index) => {
      if (evaluarOrdenItemEnSecuencia(item, index, secuenciaMaestra)) {
        puntosOrden++;
      }
    });

    const pctOrden =
      itemsEnColumna.length > 0
        ? ((puntosOrden / itemsEnColumna.length) * 100).toFixed(1)
        : "0.0";

    const statsFase = document.getElementById(`stats-${id}`);
    if (statsFase) {
      statsFase.innerHTML = `
        ${getUiText("accuracyLabel")}: <span class="stat-val ${getClaseColor(
          pctAciertos
        )}">${pctAciertos}%</span> | 
        ${getUiText("orderLabel")}: <span class="stat-val ${getClaseColor(
          pctOrden
        )}">${pctOrden}%</span>
      `;
    }
  });

  const totalTareas = pmpTasks.length;
  const tasksInPending = pendingColumn.querySelectorAll(".item").length;
  const pctPending =
    totalTareas > 0 ? ((tasksInPending / totalTareas) * 100).toFixed(1) : "0.0";
  const pctGlobal =
    totalTareas > 0
      ? ((aciertosGlobalesTotal / totalTareas) * 100).toFixed(1)
      : "0.0";

  const statsGlobal = document.getElementById("stats-completed");
  if (statsGlobal) {
    statsGlobal.innerHTML = `
      ${getUiText("pendingLabel")}: <span class="stat-val">${pctPending}%</span> | 
      ${getUiText("totalAccuracyLabel")}: <span class="stat-val ${getClaseColor(
        pctGlobal
      )}">${pctGlobal}%</span>
    `;
  }

  renderizarIndicadoresEstudio();
}

document.addEventListener("dragend", (e) => {
  if (e.target.classList.contains("item")) {
    e.target.classList.remove("dragging");
  }
  placeholder.remove();
  columnas.forEach((col) => col.classList.remove("columna-hover"));
});

shuffleBtn.addEventListener("click", () => renderPendingTasks({ persist: true }));
document.addEventListener("DOMContentLoaded", loadPmpData);

// Evaluate
const evaluateBtn = document.getElementById("evaluate-btn");
const modal = document.getElementById("modal-evaluacion");
const closeModal = document.querySelector(".close-modal");
const resultadosLista = document.getElementById("resultados-lista");

function evaluarProgreso() {
  const totalTareas = pmpTasks.length;
  const tasksInPending = pendingColumn.querySelectorAll(".item").length;
  const pctPending =
    totalTareas > 0 ? ((tasksInPending / totalTareas) * 100).toFixed(1) : "0.0";

  let aciertosGlobalesTotal = 0;
  let reporteFases = "";

  const getClaseColor = (valor) => {
    const num = parseFloat(valor);
    if (num < 50) return "stat-low";
    if (num < 85) return "stat-medium";
    return "stat-high";
  };

  pmpGroups.forEach((group) => {
    const { id, total } = group;
    const columna = document.getElementById(id);
    if (!columna) return;

    const itemsEnColumna = Array.from(columna.querySelectorAll(".item"));
    const grupoCorrecto = id;
    const tituloGrupo = getGroupLabel(group);

    const secuenciaMaestra = pmpTasks
      .filter((t) => t.group === grupoCorrecto)
      .map((t) => t.id);

    const totalItemsEsperados = total ?? secuenciaMaestra.length;

    const correctosEnFase = itemsEnColumna.filter(
      (item) => item.dataset.correctGroup === grupoCorrecto
    ).length;
    aciertosGlobalesTotal += correctosEnFase;

    const pctAciertosGrupo =
      totalItemsEsperados > 0
        ? ((correctosEnFase / totalItemsEsperados) * 100).toFixed(1)
        : "0.0";

    let puntosOrden = 0;
    itemsEnColumna.forEach((item, index) => {
      if (evaluarOrdenItemEnSecuencia(item, index, secuenciaMaestra)) {
        puntosOrden++;
      }
    });

    const pctOrden =
      itemsEnColumna.length > 0
        ? ((puntosOrden / itemsEnColumna.length) * 100).toFixed(1)
        : "0.0";

    const statsFase = document.getElementById(`stats-${id}`);
    if (statsFase) {
      statsFase.innerHTML = `
        ${getUiText("accuracyLabel")}: <span class="stat-val ${getClaseColor(
          pctAciertosGrupo
        )}">${pctAciertosGrupo}%</span> | 
        ${getUiText("orderLabel")}: <span class="stat-val ${getClaseColor(
          pctOrden
        )}">${pctOrden}%</span>
      `;
    }

    reporteFases += `
      <div class="resultado-grupo" style="margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
          <h4 style="margin: 0 0 5px 0; color: #172b4d;">${tituloGrupo} (${itemsEnColumna.length}/${totalItemsEsperados})</h4>
          <div class="grupo-data-line" style="font-size: 0.9rem;">
              <span>${getUiText("accuracyLabel")}: <strong class="${getClaseColor(
                pctAciertosGrupo
              )}">${pctAciertosGrupo}%</strong></span>
              <span style="margin: 0 10px; color: #ccc;">|</span>
              <span>${getUiText("orderLabel")}: <strong class="${getClaseColor(
                pctOrden
              )}">${pctOrden}%</strong></span>
          </div>
      </div>`;
  });

  const pctGlobal =
    totalTareas > 0
      ? ((aciertosGlobalesTotal / totalTareas) * 100).toFixed(1)
      : "0.0";

  const statsGlobal = document.getElementById("stats-completed");
  if (statsGlobal) {
    statsGlobal.innerHTML = `
      ${getUiText("pendingLabel")}: <span class="stat-val">${pctPending}%</span> | 
      ${getUiText("totalAccuracyLabel")}: <span class="stat-val ${getClaseColor(
        pctGlobal
      )}">${pctGlobal}%</span>
    `;
  }

  const resumenGlobalHTML = `
    <div class="resultado-global-modal" style="background: #f4f5f7; padding: 15px; border-radius: 5px; margin-bottom: 20px;">
        <p style="margin: 0; font-weight: bold; color: #5e6c84; text-transform: uppercase; font-size: 0.75rem;">${getUiText("modalSummaryTitle")}</p>
        <div style="display: flex; justify-content: space-between; margin-top: 10px; font-size: 1.1rem;">
            <span>${getUiText("pendingLabel")}: <strong>${pctPending}%</strong></span>
            <span>${getUiText("totalAccuracyLabel")}: <strong class="${getClaseColor(
              pctGlobal
            )}">${pctGlobal}%</strong></span>
        </div>
    </div>
  `;

  resultadosLista.innerHTML = resumenGlobalHTML + reporteFases;
  modal.style.display = "block";
}

evaluateBtn.addEventListener("click", evaluarProgreso);
closeModal.addEventListener("click", () => (modal.style.display = "none"));
window.addEventListener("click", (e) => {
  if (e.target == modal) modal.style.display = "none";
});

// filter
const filterInput = document.getElementById("task-filter");
const clearFilterBtn = document.getElementById("clear-filter");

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
