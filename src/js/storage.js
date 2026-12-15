/**
 * storage.js - Persistencia parametrizada del tablero en localStorage
 * Guarda y restaura el orden de columnas, idioma, filtro, historial de deshacer
 * y ayudas visuales de estudio sin acoplar el resto de la aplicación.
 */

(function (global) {
  const STORAGE_CONFIG = Object.freeze({
    enabled: true,
    key: "pmp_rita_process_chart_state_v1",
    saveUndoHistory: true,
  });

  function obtenerOrdenActualColumnas({
    pendingColumnId = "pending",
    phaseColumnIds = [],
  } = {}) {
    const columnIds = [pendingColumnId, ...phaseColumnIds];
    return columnIds.reduce((acc, colId) => {
      const col = document.getElementById(colId);
      acc[colId] = col
        ? Array.from(col.querySelectorAll(".item")).map((item) => item.id)
        : [];
      return acc;
    }, {});
  }

  function guardarEstadoTablero({
    storageConfig = STORAGE_CONFIG,
    pendingColumnId = "pending",
    phaseColumnIds = [],
    lang = "en",
    filterInputId = "task-filter",
    undoHistory = [],
    studyFeedback = { showGroupCheck: false, showOrderCheck: false },
  } = {}) {
    if (!storageConfig?.enabled) return false;

    try {
      const filterInputEl = filterInputId
        ? document.getElementById(filterInputId)
        : null;

      const payload = {
        version: 2,
        lang,
        columns: obtenerOrdenActualColumnas({
          pendingColumnId,
          phaseColumnIds,
        }),
        filterText: filterInputEl ? filterInputEl.value : "",
        undoHistory: storageConfig.saveUndoHistory ? undoHistory : [],
        studyFeedback: {
          showGroupCheck: Boolean(studyFeedback?.showGroupCheck),
          showOrderCheck: Boolean(studyFeedback?.showOrderCheck),
        },
      };

      global.localStorage.setItem(storageConfig.key, JSON.stringify(payload));
      return true;
    } catch (error) {
      console.warn("No se pudo guardar el estado en localStorage:", error);
      return false;
    }
  }

  function restaurarEstadoTablero({
    storageConfig = STORAGE_CONFIG,
    tasks = [],
    pendingColumn = null,
    filterInputId = "task-filter",
    clearFilterBtnId = "clear-filter",
    onApplyLang = null,
  } = {}) {
    if (!storageConfig?.enabled) return null;

    try {
      const raw = global.localStorage.getItem(storageConfig.key);
      if (!raw) return null;

      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object" || !saved.columns) return null;

      if (saved.lang && typeof onApplyLang === "function") {
        onApplyLang(saved.lang);
      }

      const validIds = new Set(tasks.map((t) => t.id));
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

      tasks.forEach((task) => {
        if (!placedIds.has(task.id) && pendingColumn) {
          const item = document.getElementById(task.id);
          if (item) pendingColumn.appendChild(item);
        }
      });

      const restoredUndoHistory = storageConfig.saveUndoHistory &&
        Array.isArray(saved.undoHistory)
        ? saved.undoHistory.filter(
            (entry) => entry && validIds.has(entry.itemId)
          )
        : [];

      const restoredStudyFeedback =
        saved.studyFeedback && typeof saved.studyFeedback === "object"
          ? {
              showGroupCheck: Boolean(saved.studyFeedback.showGroupCheck),
              showOrderCheck: Boolean(saved.studyFeedback.showOrderCheck),
            }
          : { showGroupCheck: false, showOrderCheck: false };

      const filterInputEl = filterInputId
        ? document.getElementById(filterInputId)
        : null;
      const clearFilterBtnEl = clearFilterBtnId
        ? document.getElementById(clearFilterBtnId)
        : null;

      if (filterInputEl && typeof saved.filterText === "string") {
        filterInputEl.value = saved.filterText;
        if (clearFilterBtnEl) {
          clearFilterBtnEl.style.display =
            saved.filterText.length > 0 ? "block" : "none";
        }
        filterInputEl.dispatchEvent(new Event("input"));
      }

      return {
        undoHistory: restoredUndoHistory,
        studyFeedback: restoredStudyFeedback,
      };
    } catch (error) {
      console.warn("No se pudo restaurar el estado desde localStorage:", error);
      return null;
    }
  }

  global.BoardStorage = Object.freeze({
    STORAGE_CONFIG,
    obtenerOrdenActualColumnas,
    guardarEstadoTablero,
    restaurarEstadoTablero,
  });
})(window);