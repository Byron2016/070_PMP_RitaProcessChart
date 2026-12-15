/**
 * board-interactions.js - Interacciones del tablero PMP
 * Guía visual (placeholder), hover/señalado, atajos de teclado parametrizados
 * (i/a, p/s, e/d, m/f, c), retorno a PENDING (v), deshacer última acción (z),
 * scroll automático y drag & drop.
 */

(function (global) {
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

  const RETURN_TO_PENDING_KEYS = Object.freeze(["v"]);
  const UNDO_LAST_ACTION_KEY = "z";

  const UNDO_HISTORY_CONFIG = Object.freeze({
    enabled: true,
    maxSteps: 100,
  });

  const AUTO_SCROLL_CONFIG = Object.freeze({
    enabled: true,
    behavior: "smooth",
    block: "nearest",
    inline: "nearest",
    highlightDurationMs: 900,
  });

  const placeholder = document.createElement("div");
  placeholder.className = "placeholder";

  let pointedItem = null;
  let undoHistoryStack = [];

  let deps = {
    pendingColumn: null,
    getPhaseColumnIds: () => [],
    onBoardChanged: null,
    onStatePersist: null,
  };

  function esItemEnFase(item) {
    if (!item || typeof deps.getPhaseColumnIds !== "function") return false;
    return deps.getPhaseColumnIds().some((groupId) => {
      const col = document.getElementById(groupId);
      return col && col.contains(item);
    });
  }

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

  function getUndoHistory() {
    return undoHistoryStack;
  }

  function setUndoHistory(history) {
    undoHistoryStack = Array.isArray(history) ? history : [];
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

  function notificarCambio({ persist = true } = {}) {
    if (typeof deps.onBoardChanged === "function") {
      deps.onBoardChanged();
    }
    if (persist && typeof deps.onStatePersist === "function") {
      deps.onStatePersist();
    }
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
      previousParent !== targetColumn ||
      item.nextElementSibling !== previousNextSibling;

    if (recordHistory && movedToDifferentSpot) {
      registrarMovimientoEnHistorial(item, previousParent, previousNextSibling);
    }

    notificarCambio({ persist: true });
    enfocarActividadEnColumna(item, targetColumn, scrollOptions);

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

  function init({
    pendingColumn,
    columnas,
    getPhaseColumnIds,
    onBoardChanged,
    onStatePersist,
  } = {}) {
    deps = {
      pendingColumn: pendingColumn || document.getElementById("pending"),
      getPhaseColumnIds:
        typeof getPhaseColumnIds === "function" ? getPhaseColumnIds : () => [],
      onBoardChanged,
      onStatePersist,
    };

    const columnasObservables = [
      deps.pendingColumn,
      ...deps.getPhaseColumnIds().map((id) => document.getElementById(id)),
    ].filter(Boolean);

    columnasObservables.forEach((col) => {
      col.addEventListener("mouseover", (e) => {
        const item = e.target.closest(".item");
        if (item && col.contains(item)) {
          establecerActividadSenalada(item);
        }
      });

      col.addEventListener("mouseleave", (e) => {
        if (
          pointedItem &&
          col.contains(pointedItem) &&
          !col.contains(e.relatedTarget)
        ) {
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

    document.addEventListener("dragstart", (e) => {
      if (e.target.classList.contains("item")) {
        limpiarActividadSenalada();
        e.dataTransfer.setData("text/plain", e.target.id);
        e.target.classList.add("dragging");
        e.dataTransfer.dropEffect = "move";
      }
    });

    const colsList = columnas || document.querySelectorAll(".columna");
    colsList.forEach((columna) => {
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

        notificarCambio({ persist: false });
      });
    });

    document.addEventListener("dragend", (e) => {
      if (e.target.classList.contains("item")) {
        e.target.classList.remove("dragging");
      }
      placeholder.remove();
      colsList.forEach((col) => col.classList.remove("columna-hover"));
    });
  }

  global.BoardInteractions = Object.freeze({
    KEY_TO_COLUMN_MAP,
    RETURN_TO_PENDING_KEYS,
    UNDO_LAST_ACTION_KEY,
    UNDO_HISTORY_CONFIG,
    AUTO_SCROLL_CONFIG,
    init,
    limpiarActividadSenalada,
    establecerActividadSenalada,
    limpiarHistorialDeshacer,
    getUndoHistory,
    setUndoHistory,
    moverActividadAColumna,
    deshacerUltimaActividad,
  });
})(window);