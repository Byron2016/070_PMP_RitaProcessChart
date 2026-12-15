/**
 * script.js - Gestión de procesos PMP
 * Coordina i18n, persistencia, barajado, puntuaciones, modal de evaluación,
 * filtro de búsqueda y ayudas visuales de estudio, delegando interacciones de
 * tablero a window.BoardInteractions.
 */

const pendingColumn = document.getElementById("pending");
const shuffleBtn = document.getElementById("shuffle-btn");
const columnas = document.querySelectorAll(".columna");

const resetAllBtn = document.getElementById("reset-all-btn");
const toggleGroupCheckBtn = document.getElementById("toggle-group-check-btn");
const toggleOrderCheckBtn = document.getElementById("toggle-order-check-btn");
const langToggleBtn = document.getElementById("lang-toggle-btn");

// Estado parametrizado de ayudas visuales de estudio (solo columnas de fase, nunca PENDING)
const studyFeedbackState = {
  showGroupCheck: false,
  showOrderCheck: false,
};

let pmpRawData = null;
let pmpTasks = [];
let pmpGroups = [];

// =========================================================
// 0. ENLACE CON MÓDULO i18n Y DATOS LOCALIZADOS DEL JSON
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
    const nextLang = window.I18n.getLang() === "en" ? "es" : "en";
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
            grupoOk
              ? window.I18n.t("badgeGroupOk")
              : window.I18n.t("badgeGroupBad"),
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
            ordenOk
              ? window.I18n.t("badgeOrderOk")
              : window.I18n.t("badgeOrderBad"),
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
// 1C. PERSISTENCIA DELEGADA A window.BoardStorage
// =========================================================

function guardarEstadoTablero() {
  return window.BoardStorage.guardarEstadoTablero({
    pendingColumnId: "pending",
    phaseColumnIds: getPhaseColumnIds(),
    lang: window.I18n.getLang(),
    filterInputId: "task-filter",
    undoHistory: window.BoardInteractions.getUndoHistory(),
    studyFeedback: studyFeedbackState,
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
  studyFeedbackState.showGroupCheck = restored.studyFeedback.showGroupCheck;
  studyFeedbackState.showOrderCheck = restored.studyFeedback.showOrderCheck;
  return true;
}

// 2. Carga inicial de traducciones de UI y datos PMP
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
        actualizarPuntuacionesTablero();
      },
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
    actualizarPuntuacionesTablero();
  } catch (error) {
    console.error("Error cargando los datos:", error);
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
  actualizarPuntuacionesTablero();
  guardarEstadoTablero();
}

if (resetAllBtn) {
  resetAllBtn.addEventListener("click", resetAllCompleted);
}

// =========================================================
// 6. PUNTUACIONES Y EVALUACIÓN
// =========================================================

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
        ${window.I18n.t("accuracyLabel")}: <span class="stat-val ${getClaseColor(
          pctAciertos
        )}">${pctAciertos}%</span> | 
        ${window.I18n.t("orderLabel")}: <span class="stat-val ${getClaseColor(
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
      ${window.I18n.t("pendingLabel")}: <span class="stat-val">${pctPending}%</span> | 
      ${window.I18n.t("totalAccuracyLabel")}: <span class="stat-val ${getClaseColor(
        pctGlobal
      )}">${pctGlobal}%</span>
    `;
  }

  renderizarIndicadoresEstudio();
}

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
        ${window.I18n.t("accuracyLabel")}: <span class="stat-val ${getClaseColor(
          pctAciertosGrupo
        )}">${pctAciertosGrupo}%</span> | 
        ${window.I18n.t("orderLabel")}: <span class="stat-val ${getClaseColor(
          pctOrden
        )}">${pctOrden}%</span>
      `;
    }

    reporteFases += `
      <div class="resultado-grupo" style="margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
          <h4 style="margin: 0 0 5px 0; color: #172b4d;">${tituloGrupo} (${itemsEnColumna.length}/${totalItemsEsperados})</h4>
          <div class="grupo-data-line" style="font-size: 0.9rem;">
              <span>${window.I18n.t("accuracyLabel")}: <strong class="${getClaseColor(
                pctAciertosGrupo
              )}">${pctAciertosGrupo}%</strong></span>
              <span style="margin: 0 10px; color: #ccc;">|</span>
              <span>${window.I18n.t("orderLabel")}: <strong class="${getClaseColor(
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
      ${window.I18n.t("pendingLabel")}: <span class="stat-val">${pctPending}%</span> | 
      ${window.I18n.t("totalAccuracyLabel")}: <span class="stat-val ${getClaseColor(
        pctGlobal
      )}">${pctGlobal}%</span>
    `;
  }

  const resumenGlobalHTML = `
    <div class="resultado-global-modal" style="background: #f4f5f7; padding: 15px; border-radius: 5px; margin-bottom: 20px;">
        <p style="margin: 0; font-weight: bold; color: #5e6c84; text-transform: uppercase; font-size: 0.75rem;">${window.I18n.t("modalSummaryTitle")}</p>
        <div style="display: flex; justify-content: space-between; margin-top: 10px; font-size: 1.1rem;">
            <span>${window.I18n.t("pendingLabel")}: <strong>${pctPending}%</strong></span>
            <span>${window.I18n.t("totalAccuracyLabel")}: <strong class="${getClaseColor(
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