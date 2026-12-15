/**
 * script.js - Orquestador principal de la gestión de procesos PMP
 * Coordina i18n, persistencia, interacciones del tablero, puntuaciones,
 * ayudas de estudio, modal de evaluación y filtro de búsqueda.
 */

const pendingColumn = document.getElementById("pending");
const shuffleBtn = document.getElementById("shuffle-btn");
const columnas = document.querySelectorAll(".columna");

const resetAllBtn = document.getElementById("reset-all-btn");
const toggleGroupCheckBtn = document.getElementById("toggle-group-check-btn");
const toggleOrderCheckBtn = document.getElementById("toggle-order-check-btn");
const langToggleBtn = document.getElementById("lang-toggle-btn");

const evaluateBtn = document.getElementById("evaluate-btn");
const modal = document.getElementById("modal-evaluacion");
const closeModal = document.querySelector(".close-modal");
const resultadosLista = document.getElementById("resultados-lista");

const filterInput = document.getElementById("task-filter");
const clearFilterBtn = document.getElementById("clear-filter");

let pmpRawData = null;
let pmpTasks = [];
let pmpGroups = [];

// =========================================================
// 1. ENLACE CON i18n Y DATOS LOCALIZADOS DEL JSON
// =========================================================

function getGroupLabel(groupIdOrObj) {
  const lang = window.I18n.getLang();
  const defaultLang = window.I18n.DEFAULT_LANG;
  const groupId =
    typeof groupIdOrObj === "string" ? groupIdOrObj : groupIdOrObj?.id;
  const fallback =
    typeof groupIdOrObj === "object"
      ? groupIdOrObj?.label || groupIdOrObj?.key || groupId
      : groupId;

  const localized =
    pmpRawData?.i18n?.[lang]?.groups?.[groupId] ??
    pmpRawData?.i18n?.[defaultLang]?.groups?.[groupId];

  return localized || fallback || "";
}

function getTaskContent(taskIdOrObj) {
  const lang = window.I18n.getLang();
  const defaultLang = window.I18n.DEFAULT_LANG;
  const taskId =
    typeof taskIdOrObj === "string" ? taskIdOrObj : taskIdOrObj?.id;
  const fallback =
    typeof taskIdOrObj === "object" ? taskIdOrObj?.content || taskId : taskId;

  const localized =
    pmpRawData?.i18n?.[lang]?.tasks?.[taskId] ??
    pmpRawData?.i18n?.[defaultLang]?.tasks?.[taskId];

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

function cambiarIdioma(nextLang, { persist = true } = {}) {
  window.I18n.setLang(nextLang);
  window.I18n.applyStaticTranslations(langToggleBtn);
  actualizarTextosTareasEnDom();
  renderGroupHeaders();
  actualizarContadoresColumnas();
  window.ScoringAndStudy.actualizarPuntuacionesTablero();
  window.ScoringAndStudy.renderizarIndicadoresEstudio();

  if (modal && modal.style.display === "block") {
    window.ScoringAndStudy.evaluarProgreso();
  }

  if (persist) {
    guardarEstadoTablero();
  }
}

if (langToggleBtn) {
  langToggleBtn.addEventListener("click", () => {
    const nextLang = window.I18n.getLang() === "en" ? "es" : "en";
    cambiarIdioma(nextLang, { persist: true });
  });
}

// =========================================================
// 2. PERSISTENCIA Y CARGA INICIAL
// =========================================================

function guardarEstadoTablero() {
  return window.BoardStorage.guardarEstadoTablero({
    pendingColumnId: "pending",
    phaseColumnIds: getPhaseColumnIds(),
    lang: window.I18n.getLang(),
    filterInputId: "task-filter",
    undoHistory: window.BoardInteractions.getUndoHistory(),
    studyFeedback: window.ScoringAndStudy.getStudyFeedbackState(),
  });
}

function restaurarEstadoTablero() {
  const restored = window.BoardStorage.restaurarEstadoTablero({
    tasks: pmpTasks,
    pendingColumn,
    filterInputId: "task-filter",
    clearFilterBtnId: "clear-filter",
    onApplyLang: (savedLang) => window.I18n.setLang(savedLang),
  });

  if (!restored) return false;

  window.BoardInteractions.setUndoHistory(restored.undoHistory);
  window.ScoringAndStudy.setStudyFeedbackState(restored.studyFeedback);
  return true;
}

async function loadPmpData() {
  try {
    const [, pmpResponse] = await Promise.all([
      window.I18n.loadTranslations("./src/data/ui_translations.json"),
      fetch("./src/data/pmp_data.json"),
    ]);

    const data = await pmpResponse.json();
    pmpRawData = data;
    pmpTasks = data.tasks || [];
    pmpGroups = data.groups || [];

    window.BoardInteractions.init({
      pendingColumn,
      columnas,
      getPhaseColumnIds,
      onBoardChanged: () => {
        actualizarContadoresColumnas();
        window.ScoringAndStudy.actualizarPuntuacionesTablero();
      },
      onStatePersist: guardarEstadoTablero,
    });

    window.ScoringAndStudy.init({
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

    window.I18n.applyStaticTranslations(langToggleBtn);
    renderGroupHeaders();
    renderPendingTasks({ persist: false });
    restaurarEstadoTablero();
    window.I18n.applyStaticTranslations(langToggleBtn);
    actualizarTextosTareasEnDom();
    renderGroupHeaders();
    actualizarContadoresColumnas();
    window.ScoringAndStudy.actualizarPuntuacionesTablero();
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
    const basePending = window.I18n.t("pendingTitle");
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

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function renderPendingTasks({ persist = true } = {}) {
  if (pmpTasks.length === 0) return;

  window.BoardInteractions.limpiarActividadSenalada();
  window.BoardInteractions.limpiarHistorialDeshacer();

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
  window.ScoringAndStudy.renderizarIndicadoresEstudio();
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
  window.ScoringAndStudy.actualizarPuntuacionesTablero();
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

  window.BoardInteractions.limpiarHistorialDeshacer();

  const currentPending = Array.from(pendingColumn.querySelectorAll(".item"));
  const totalToShuffle = [...itemsToReturn, ...currentPending];

  currentPending.forEach((item) => item.remove());

  const shuffled = shuffle(totalToShuffle);
  shuffled.forEach((item) => pendingColumn.appendChild(item));

  const todosLosStats = document.querySelectorAll(".stats-row");
  todosLosStats.forEach((row) => {
    if (row.id === "stats-completed") {
      row.innerHTML = `${window.I18n.t("pendingLabel")}: <span class="stat-val">0%</span> | ${window.I18n.t("totalAccuracyLabel")}: <span class="stat-val">0%</span>`;
    } else {
      row.innerHTML = `${window.I18n.t("accuracyLabel")}: <span class="stat-val">0%</span> | ${window.I18n.t("orderLabel")}: <span class="stat-val">0%</span>`;
    }
  });

  actualizarContadoresColumnas();
  window.ScoringAndStudy.actualizarPuntuacionesTablero();
  guardarEstadoTablero();
}

if (resetAllBtn) {
  resetAllBtn.addEventListener("click", resetAllCompleted);
}

shuffleBtn.addEventListener("click", () => renderPendingTasks({ persist: true }));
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