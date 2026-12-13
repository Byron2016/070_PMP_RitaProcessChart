/**
 * script.js - Gestión de procesos PMP
 * Movimiento preciso con guía visual (placeholder), atajos de teclado parametrizados
 * con alias (i/a, p/s, e/d, m/f, c), retorno a PENDING (v), deshacer última acción (z),
 * scroll automático, persistencia en localStorage y limpieza.
 */

/**
 * Si en algún momento quieres ajustar la velocidad del scroll o desactivarlo sin tocar la lógica, solo modifica las propiedades del objeto AUTO_SCROLL_CONFIG al inicio del archivo (enabled, behavior, highlightDurationMs).
 */

const pendingColumn = document.getElementById("pending");
const shuffleBtn = document.getElementById("shuffle-btn");
const columnas = document.querySelectorAll(".columna");

const resetAllBtn = document.getElementById("reset-all-btn");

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

// Referencia a la actividad actualmente señalada con el mouse en el tablero
let pointedItem = null;

// Pila de acciones para deshacer movimientos de actividades
let undoHistoryStack = [];

// 1. Crear el marcador visual (Placeholder)
const placeholder = document.createElement("div");
placeholder.className = "placeholder";

let pmpTasks = [];
let pmpGroups = [];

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
// 1B. PERSISTENCIA PARAMETRIZADA EN LOCALSTORAGE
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
      version: 1,
      columns: obtenerOrdenActualColumnas(),
      filterText: filterInputEl ? filterInputEl.value : "",
      undoHistory: storageConfig.saveUndoHistory ? undoHistoryStack : [],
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

    // Cualquier tarea nueva del JSON que no estuviera en el guardado va a PENDING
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
    // Cambia la ruta según tu archivo real (pmp_data.json o pmp_data_test.json)
    const response = await fetch("./src/data/pmp_data.json");
    //const response = await fetch("./data/pmp_data_test.json");
    const data = await response.json();
    pmpTasks = data.tasks || [];
    pmpGroups = data.groups || [];
    renderGroupHeaders();
    renderPendingTasks({ persist: false });
    restaurarEstadoTablero();
    actualizarContadoresColumnas();
    actualizarPuntuacionesTablero();
  } catch (error) {
    console.error("Error cargando el JSON:", error);
  }
}

// Renderiza el título y el total de tareas de cada grupo desde el JSON
function renderGroupHeaders() {
  pmpGroups.forEach(({ id, key, label, total }) => {
    const h3 = document.querySelector(`#${id} .title-row h3`);
    if (h3) {
      const groupTotal =
        total ?? pmpTasks.filter((t) => t.group === key).length;
      const tituloBase = label || h3.dataset.baseTitle || h3.textContent.trim();
      h3.dataset.baseTitle = tituloBase;
      h3.dataset.groupTotal = groupTotal;
      h3.innerHTML = `${tituloBase} <span class="group-total">(${groupTotal})</span>`;
    }
  });
}

// Actualiza en tiempo real cuántos elementos hay en cada columna
function actualizarContadoresColumnas() {
  // Contador de PENDING
  const pendingTitle = document.querySelector("#pending .col-header h3");
  if (pendingTitle) {
    const basePending =
      pendingTitle.dataset.baseTitle || pendingTitle.textContent.trim();
    pendingTitle.dataset.baseTitle = basePending;
    const cantidadPending = pendingColumn.querySelectorAll(".item").length;
    pendingTitle.innerHTML = `${basePending} <span class="col-count">(${cantidadPending})</span>`;
  }

  // Contadores de cada fase en COMPLETED
  pmpGroups.forEach(({ id, key, label, total }) => {
    const columna = document.getElementById(id);
    const h3 = document.querySelector(`#${id} .title-row h3`);
    if (!columna || !h3) return;

    const tituloBase = label || h3.dataset.baseTitle || h3.textContent.trim();
    h3.dataset.baseTitle = tituloBase;

    const groupTotal =
      total ?? pmpTasks.filter((t) => t.group === key).length;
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

  // Limpiar elementos de columna pending
  const pendingItems = pendingColumn.querySelectorAll(".item");
  pendingItems.forEach((item) => item.remove());

  const randomizedTasks = shuffle([...pmpTasks]);
  randomizedTasks.forEach((task) => {
    const taskDiv = document.createElement("div");
    taskDiv.className = "item";
    taskDiv.id = task.id;
    taskDiv.draggable = true;
    taskDiv.textContent = task.content;
    taskDiv.dataset.correctGroup = task.group;
    pendingColumn.appendChild(taskDiv);
  });

  actualizarContadoresColumnas();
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

  // Limpiar ambas columnas antes de re-insertar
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

  // Recolectamos los items de cada grupo definido en el JSON
  pmpGroups.forEach(({ id }) => {
    const col = document.getElementById(id);
    if (col) {
      const items = Array.from(col.querySelectorAll(".item"));
      itemsToReturn = [...itemsToReturn, ...items];
      // Limpiamos visualmente la fase
      items.forEach((item) => item.remove());
    }
  });

  if (itemsToReturn.length === 0) return;

  limpiarHistorialDeshacer();

  // Obtenemos lo que ya esté en Pending
  const currentPending = Array.from(pendingColumn.querySelectorAll(".item"));
  const totalToShuffle = [...itemsToReturn, ...currentPending];

  // Limpiamos Pending para el nuevo barajado
  currentPending.forEach((item) => item.remove());

  // Mezclamos y reinsertamos en Pending
  const shuffled = shuffle(totalToShuffle);
  shuffled.forEach((item) => pendingColumn.appendChild(item));

  // Reseteo visual de marcadores
  const todosLosStats = document.querySelectorAll(".stats-row");
  todosLosStats.forEach((row) => {
    if (row.id === "stats-completed") {
      row.innerHTML =
        'Pendientes: <span class="stat-val">0%</span> | Aciertos totales: <span class="stat-val">0%</span>';
    } else {
      row.innerHTML =
        'Aciertos: <span class="stat-val">0%</span> | Orden: <span class="stat-val">0%</span>';
    }
  });

  actualizarContadoresColumnas();
  actualizarPuntuacionesTablero();
  guardarEstadoTablero();
}

// Asignar evento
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

/**
 * Registra el estado previo de una actividad antes de moverla a otro contenedor/posición.
 * @param {HTMLElement} item
 * @param {HTMLElement|null} previousParent
 * @param {HTMLElement|null} previousNextSibling
 * @param {Object} historyConfig
 */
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

/**
 * Desplaza automáticamente la columna destino y enfoca la actividad recién insertada.
 * @param {HTMLElement} item - Elemento recién movido.
 * @param {HTMLElement} targetColumn - Columna destino.
 * @param {Object} scrollOptions - Parámetros de desplazamiento.
 */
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

/**
 * Mueve una actividad a un contenedor destino (y opcionalmente antes de un elemento de referencia).
 * @param {HTMLElement} item - Elemento .item a mover.
 * @param {string} targetColumnId - ID de la columna destino.
 * @param {Object} scrollOptions - Opciones de desplazamiento automático.
 * @param {Object} options - Opciones adicionales (recordHistory, beforeElement).
 * @returns {boolean} True si el movimiento se realizó.
 */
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

/**
 * Deshace la última actividad movida restaurándola a su columna y posición anteriores.
 * @param {Object} scrollOptions
 * @returns {boolean} True si se deshizo una acción.
 */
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

/**
 * Resuelve la columna destino según la tecla presionada y la ubicación actual de la actividad.
 * - Si la actividad está en una fase y la tecla pertenece a `returnKeys` (v), retorna a `pending`.
 * - En cualquier otro caso válido del mapa `keyMap` (i/a, p/s, e/d, m/f, c), mueve a la columna correspondiente.
 * @param {HTMLElement} item
 * @param {string} normalizedKey
 * @param {Record<string, string>} keyMap
 * @param {string[]} returnKeys
 * @returns {string|null} ID de columna destino o null si no aplica.
 */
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

/**
 * Maneja la pulsación de teclas de acceso rápido para mover o deshacer la última actividad.
 * @param {KeyboardEvent} event
 * @param {Record<string, string>} keyMap
 * @param {Object} scrollOptions
 * @param {string[]} returnKeys
 * @param {string} undoKey
 */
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

// Registrar señalización con mouse en PENDING y en todas las columnas de fase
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

// Inicio del arrastre (Delegación a nivel documento para mayor estabilidad)
document.addEventListener("dragstart", (e) => {
  if (e.target.classList.contains("item")) {
    limpiarActividadSenalada();
    e.dataTransfer.setData("text/plain", e.target.id);
    e.target.classList.add("dragging");
    e.dataTransfer.dropEffect = "move";
  }
});

// Durante el arrastre sobre las columnas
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

      // Insertar la tarjeta exactamente donde el placeholder marcó el espacio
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

// Function to update evaluations
function actualizarPuntuacionesTablero() {
  let aciertosGlobalesTotal = 0; // Para el cálculo global

  const getClaseColor = (valor) => {
    const num = parseFloat(valor);
    if (num < 50) return "stat-low";
    if (num < 85) return "stat-medium";
    return "stat-high";
  };

  pmpGroups.forEach(({ id, key, total }) => {
    const columna = document.getElementById(id);
    if (!columna) return;

    const itemsEnColumna = Array.from(columna.querySelectorAll(".item"));
    const grupoCorrecto = key;

    const secuenciaMaestra = pmpTasks
      .filter((t) => t.group === grupoCorrecto)
      .map((t) => t.id);

    const totalItemsEsperados = total ?? secuenciaMaestra.length;
    const correctosEnFase = itemsEnColumna.filter(
      (item) => item.dataset.correctGroup === grupoCorrecto
    ).length;

    aciertosGlobalesTotal += correctosEnFase; // Sumar al total global

    const pctAciertos =
      totalItemsEsperados > 0
        ? ((correctosEnFase / totalItemsEsperados) * 100).toFixed(1)
        : "0.0";

    // Lógica de Orden
    let puntosOrden = 0;
    itemsEnColumna.forEach((item, index) => {
      const idActual = item.id;
      const posicionEnMaestra = secuenciaMaestra.indexOf(idActual);
      if (posicionEnMaestra !== -1) {
        if (index === 0) {
          if (posicionEnMaestra === 0) puntosOrden++;
        } else {
          const idAnterior = itemsEnColumna[index - 1].id;
          const posicionAnteriorEnMaestra =
            secuenciaMaestra.indexOf(idAnterior);
          if (
            posicionAnteriorEnMaestra !== -1 &&
            posicionEnMaestra > posicionAnteriorEnMaestra
          ) {
            puntosOrden++;
          }
        }
      }
    });

    const pctOrden =
      itemsEnColumna.length > 0
        ? ((puntosOrden / itemsEnColumna.length) * 100).toFixed(1)
        : "0.0";

    const statsFase = document.getElementById(`stats-${id}`);
    if (statsFase) {
      statsFase.innerHTML = `
        Aciertos: <span class="stat-val ${getClaseColor(
          pctAciertos
        )}">${pctAciertos}%</span> | 
        Orden: <span class="stat-val ${getClaseColor(
          pctOrden
        )}">${pctOrden}%</span>
      `;
    }
  });

  // --- LÓGICA PARA LA BARRA COMPLETED ---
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
      Pendientes: <span class="stat-val">${pctPending}%</span> | 
      Aciertos totales: <span class="stat-val ${getClaseColor(
        pctGlobal
      )}">${pctGlobal}%</span>
    `;
  }
}

// Limpiar estados al soltar (sea donde sea)
document.addEventListener("dragend", (e) => {
  if (e.target.classList.contains("item")) {
    e.target.classList.remove("dragging");
  }
  placeholder.remove();
  columnas.forEach((col) => col.classList.remove("columna-hover"));
});

// Inicialización
shuffleBtn.addEventListener("click", () => renderPendingTasks({ persist: true }));
document.addEventListener("DOMContentLoaded", loadPmpData);

// Evaluate
const evaluateBtn = document.getElementById("evaluate-btn");
const modal = document.getElementById("modal-evaluacion");
const closeModal = document.querySelector(".close-modal");
const resultadosLista = document.getElementById("resultados-lista");

// Función para abrir el modal y calcular datos
function evaluarProgreso() {
  const totalTareas = pmpTasks.length;
  const tasksInPending = pendingColumn.querySelectorAll(".item").length;
  const pctPending =
    totalTareas > 0 ? ((tasksInPending / totalTareas) * 100).toFixed(1) : "0.0";

  let aciertosGlobalesTotal = 0;
  let reporteFases = "";

  // Función auxiliar interna para determinar el color según el porcentaje
  const getClaseColor = (valor) => {
    const num = parseFloat(valor);
    if (num < 50) return "stat-low"; // Rojo
    if (num < 85) return "stat-medium"; // Naranja
    return "stat-high"; // Verde
  };

  pmpGroups.forEach(({ id, key, label, total }) => {
    const columna = document.getElementById(id);
    if (!columna) return;

    const itemsEnColumna = Array.from(columna.querySelectorAll(".item"));
    const grupoCorrecto = key;
    const tituloGrupo = label || key;

    // 1. Obtener la secuencia correcta del JSON para esta fase
    const secuenciaMaestra = pmpTasks
      .filter((t) => t.group === grupoCorrecto)
      .map((t) => t.id);

    const totalItemsEsperados = total ?? secuenciaMaestra.length;

    // 2. Calcular Aciertos (¿Está la tarea en la columna correcta?)
    const correctosEnFase = itemsEnColumna.filter(
      (item) => item.dataset.correctGroup === grupoCorrecto
    ).length;
    aciertosGlobalesTotal += correctosEnFase;

    const pctAciertosGrupo =
      totalItemsEsperados > 0
        ? ((correctosEnFase / totalItemsEsperados) * 100).toFixed(1)
        : "0.0";

    // 3. Calcular Orden Relativo
    let puntosOrden = 0;
    itemsEnColumna.forEach((item, index) => {
      const idActual = item.id;
      const posicionEnMaestra = secuenciaMaestra.indexOf(idActual);

      if (posicionEnMaestra !== -1) {
        if (index === 0) {
          // Si es el primero de la columna, debe ser el primero de la lista maestra
          if (posicionEnMaestra === 0) puntosOrden++;
        } else {
          // Si no es el primero, el anterior en el DOM debe estar antes en la lista maestra
          const idAnterior = itemsEnColumna[index - 1].id;
          const posicionAnteriorEnMaestra =
            secuenciaMaestra.indexOf(idAnterior);
          if (
            posicionAnteriorEnMaestra !== -1 &&
            posicionEnMaestra > posicionAnteriorEnMaestra
          ) {
            puntosOrden++;
          }
        }
      }
    });

    const pctOrden =
      itemsEnColumna.length > 0
        ? ((puntosOrden / itemsEnColumna.length) * 100).toFixed(1)
        : "0.0";

    // 4. Actualizar las estadísticas visuales en el TABLERO (columnas)
    const statsFase = document.getElementById(`stats-${id}`);
    if (statsFase) {
      statsFase.innerHTML = `
        Aciertos: <span class="stat-val ${getClaseColor(
          pctAciertosGrupo
        )}">${pctAciertosGrupo}%</span> | 
        Orden: <span class="stat-val ${getClaseColor(
          pctOrden
        )}">${pctOrden}%</span>
      `;
    }

    // 5. Construir el HTML para el MODAL (detalles por fase)
    reporteFases += `
      <div class="resultado-grupo" style="margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
          <h4 style="margin: 0 0 5px 0; color: #172b4d;">${tituloGrupo} (${itemsEnColumna.length}/${totalItemsEsperados})</h4>
          <div class="grupo-data-line" style="font-size: 0.9rem;">
              <span>Aciertos: <strong class="${getClaseColor(
                pctAciertosGrupo
              )}">${pctAciertosGrupo}%</strong></span>
              <span style="margin: 0 10px; color: #ccc;">|</span>
              <span>Orden: <strong class="${getClaseColor(
                pctOrden
              )}">${pctOrden}%</strong></span>
          </div>
      </div>`;
  });

  // --- CÁLCULO Y RENDERIZADO DEL RESUMEN GLOBAL EN EL MODAL ---
  const pctGlobal =
    totalTareas > 0
      ? ((aciertosGlobalesTotal / totalTareas) * 100).toFixed(1)
      : "0.0";

  // Actualizar la barra superior de "COMPLETED" en la pantalla principal
  const statsGlobal = document.getElementById("stats-completed");
  if (statsGlobal) {
    statsGlobal.innerHTML = `
      Pendientes: <span class="stat-val">${pctPending}%</span> | 
      Aciertos totales: <span class="stat-val ${getClaseColor(
        pctGlobal
      )}">${pctGlobal}%</span>
    `;
  }

  // Crear el HTML del encabezado del modal con los totales
  const resumenGlobalHTML = `
    <div class="resultado-global-modal" style="background: #f4f5f7; padding: 15px; border-radius: 5px; margin-bottom: 20px;">
        <p style="margin: 0; font-weight: bold; color: #5e6c84; text-transform: uppercase; font-size: 0.75rem;">Resumen General</p>
        <div style="display: flex; justify-content: space-between; margin-top: 10px; font-size: 1.1rem;">
            <span>Pendientes: <strong>${pctPending}%</strong></span>
            <span>Aciertos Totales: <strong class="${getClaseColor(
              pctGlobal
            )}">${pctGlobal}%</strong></span>
        </div>
    </div>
  `;

  // Inyectar todo en el modal y mostrarlo
  resultadosLista.innerHTML = resumenGlobalHTML + reporteFases;
  modal.style.display = "block";
}

// Eventos del Modal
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
  // Buscamos solo los items que están dentro de la columna PENDING
  const pendingItems = pendingColumn.querySelectorAll(".item");

  // Mostrar u ocultar el botón de limpiar
  clearFilterBtn.style.display = searchTerm.length > 0 ? "block" : "none";

  pendingItems.forEach((item) => {
    const text = item.textContent.toLowerCase();
    // Si el texto de la tarea incluye lo que escribimos, la mostramos; si no, la ocultamos
    if (text.includes(searchTerm)) {
      item.style.display = "block";
    } else {
      item.style.display = "none";
    }
  });

  guardarEstadoTablero();
});

// Lógica para el botón de limpiar
clearFilterBtn.addEventListener("click", function () {
  filterInput.value = ""; // Limpiar texto
  this.style.display = "none"; // Ocultar el botón X

  // Mostrar todas las tareas de nuevo
  const pendingItems = pendingColumn.querySelectorAll(".item");
  pendingItems.forEach((item) => {
    item.style.display = "block";
  });

  guardarEstadoTablero();
  filterInput.focus(); // Devolver el foco al input
});