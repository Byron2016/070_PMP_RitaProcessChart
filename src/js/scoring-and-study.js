/**
 * scoring-and-study.js - Puntuaciones, ayudas visuales de estudio y modal
 * Calcula porcentajes de aciertos y orden por fase y global, renderiza los
 * indicadores visuales en tarjetas de fases y gestiona el modal de evaluación.
 */

(function (global) {
  const studyFeedbackState = {
    showGroupCheck: false,
    showOrderCheck: false,
  };

  let deps = {
    pendingColumn: null,
    toggleGroupCheckBtn: null,
    toggleOrderCheckBtn: null,
    modal: null,
    resultadosLista: null,
    getTasks: () => [],
    getGroups: () => [],
    getPhaseColumnIds: () => [],
    getGroupLabel: (group) =>
      typeof group === "object" ? group?.label || group?.id || "" : String(group || ""),
    onStatePersist: null,
  };

  function getClaseColor(valor) {
    const num = parseFloat(valor);
    if (num < 50) return "stat-low";
    if (num < 85) return "stat-medium";
    return "stat-high";
  }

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
    if (deps.toggleGroupCheckBtn) {
      deps.toggleGroupCheckBtn.classList.toggle(
        "is-active",
        studyFeedbackState.showGroupCheck
      );
      deps.toggleGroupCheckBtn.setAttribute(
        "aria-pressed",
        String(studyFeedbackState.showGroupCheck)
      );
    }

    if (deps.toggleOrderCheckBtn) {
      deps.toggleOrderCheckBtn.classList.toggle(
        "is-active",
        studyFeedbackState.showOrderCheck
      );
      deps.toggleOrderCheckBtn.setAttribute(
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
    const tasks = deps.getTasks();

    if (deps.pendingColumn) {
      deps.pendingColumn
        .querySelectorAll(".item-study-badges")
        .forEach((badgeContainer) => badgeContainer.remove());
    }

    deps.getPhaseColumnIds().forEach((groupId) => {
      const col = document.getElementById(groupId);
      if (!col) return;

      const secuenciaMaestra = tasks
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
                ? global.I18n.t("badgeGroupOk")
                : global.I18n.t("badgeGroupBad"),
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
                ? global.I18n.t("badgeOrderOk")
                : global.I18n.t("badgeOrderBad"),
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
    if (persist && typeof deps.onStatePersist === "function") {
      deps.onStatePersist();
    }
  }

  function getStudyFeedbackState() {
    return {
      showGroupCheck: Boolean(studyFeedbackState.showGroupCheck),
      showOrderCheck: Boolean(studyFeedbackState.showOrderCheck),
    };
  }

  function setStudyFeedbackState(nextState = {}) {
    studyFeedbackState.showGroupCheck = Boolean(nextState?.showGroupCheck);
    studyFeedbackState.showOrderCheck = Boolean(nextState?.showOrderCheck);
    actualizarBotonesEstudioVisual();
  }

  function actualizarPuntuacionesTablero() {
    const tasks = deps.getTasks();
    const groups = deps.getGroups();
    let aciertosGlobalesTotal = 0;

    groups.forEach(({ id, total }) => {
      const columna = document.getElementById(id);
      if (!columna) return;

      const itemsEnColumna = Array.from(columna.querySelectorAll(".item"));
      const grupoCorrecto = id;

      const secuenciaMaestra = tasks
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
          ${global.I18n.t("accuracyLabel")}: <span class="stat-val ${getClaseColor(
            pctAciertos
          )}">${pctAciertos}%</span> | 
          ${global.I18n.t("orderLabel")}: <span class="stat-val ${getClaseColor(
            pctOrden
          )}">${pctOrden}%</span>
        `;
      }
    });

    const totalTareas = tasks.length;
    const tasksInPending = deps.pendingColumn
      ? deps.pendingColumn.querySelectorAll(".item").length
      : 0;
    const pctPending =
      totalTareas > 0
        ? ((tasksInPending / totalTareas) * 100).toFixed(1)
        : "0.0";
    const pctGlobal =
      totalTareas > 0
        ? ((aciertosGlobalesTotal / totalTareas) * 100).toFixed(1)
        : "0.0";

    const statsGlobal = document.getElementById("stats-completed");
    if (statsGlobal) {
      statsGlobal.innerHTML = `
        ${global.I18n.t("pendingLabel")}: <span class="stat-val">${pctPending}%</span> | 
        ${global.I18n.t("totalAccuracyLabel")}: <span class="stat-val ${getClaseColor(
          pctGlobal
        )}">${pctGlobal}%</span>
      `;
    }

    renderizarIndicadoresEstudio();
  }

  function evaluarProgreso() {
    const tasks = deps.getTasks();
    const groups = deps.getGroups();
    const totalTareas = tasks.length;
    const tasksInPending = deps.pendingColumn
      ? deps.pendingColumn.querySelectorAll(".item").length
      : 0;
    const pctPending =
      totalTareas > 0
        ? ((tasksInPending / totalTareas) * 100).toFixed(1)
        : "0.0";

    let aciertosGlobalesTotal = 0;
    let reporteFases = "";

    groups.forEach((group) => {
      const { id, total } = group;
      const columna = document.getElementById(id);
      if (!columna) return;

      const itemsEnColumna = Array.from(columna.querySelectorAll(".item"));
      const grupoCorrecto = id;
      const tituloGrupo = deps.getGroupLabel(group);

      const secuenciaMaestra = tasks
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
          ${global.I18n.t("accuracyLabel")}: <span class="stat-val ${getClaseColor(
            pctAciertosGrupo
          )}">${pctAciertosGrupo}%</span> | 
          ${global.I18n.t("orderLabel")}: <span class="stat-val ${getClaseColor(
            pctOrden
          )}">${pctOrden}%</span>
        `;
      }

      reporteFases += `
        <div class="resultado-grupo" style="margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
            <h4 style="margin: 0 0 5px 0; color: #172b4d;">${tituloGrupo} (${itemsEnColumna.length}/${totalItemsEsperados})</h4>
            <div class="grupo-data-line" style="font-size: 0.9rem;">
                <span>${global.I18n.t("accuracyLabel")}: <strong class="${getClaseColor(
                  pctAciertosGrupo
                )}">${pctAciertosGrupo}%</strong></span>
                <span style="margin: 0 10px; color: #ccc;">|</span>
                <span>${global.I18n.t("orderLabel")}: <strong class="${getClaseColor(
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
        ${global.I18n.t("pendingLabel")}: <span class="stat-val">${pctPending}%</span> | 
        ${global.I18n.t("totalAccuracyLabel")}: <span class="stat-val ${getClaseColor(
          pctGlobal
        )}">${pctGlobal}%</span>
      `;
    }

    const resumenGlobalHTML = `
      <div class="resultado-global-modal" style="background: #f4f5f7; padding: 15px; border-radius: 5px; margin-bottom: 20px;">
          <p style="margin: 0; font-weight: bold; color: #5e6c84; text-transform: uppercase; font-size: 0.75rem;">${global.I18n.t("modalSummaryTitle")}</p>
          <div style="display: flex; justify-content: space-between; margin-top: 10px; font-size: 1.1rem;">
              <span>${global.I18n.t("pendingLabel")}: <strong>${pctPending}%</strong></span>
              <span>${global.I18n.t("totalAccuracyLabel")}: <strong class="${getClaseColor(
                pctGlobal
              )}">${pctGlobal}%</strong></span>
          </div>
      </div>
    `;

    if (deps.resultadosLista) {
      deps.resultadosLista.innerHTML = resumenGlobalHTML + reporteFases;
    }
    if (deps.modal) {
      deps.modal.style.display = "block";
    }
  }

  function init({
    pendingColumn,
    toggleGroupCheckBtn,
    toggleOrderCheckBtn,
    evaluateBtn,
    modal,
    closeModal,
    resultadosLista,
    getTasks,
    getGroups,
    getPhaseColumnIds,
    getGroupLabel,
    onStatePersist,
  } = {}) {
    deps = {
      pendingColumn: pendingColumn || document.getElementById("pending"),
      toggleGroupCheckBtn,
      toggleOrderCheckBtn,
      modal,
      resultadosLista,
      getTasks: typeof getTasks === "function" ? getTasks : () => [],
      getGroups: typeof getGroups === "function" ? getGroups : () => [],
      getPhaseColumnIds:
        typeof getPhaseColumnIds === "function" ? getPhaseColumnIds : () => [],
      getGroupLabel: typeof getGroupLabel === "function" ? getGroupLabel : deps.getGroupLabel,
      onStatePersist,
    };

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

    if (evaluateBtn) {
      evaluateBtn.addEventListener("click", evaluarProgreso);
    }

    if (closeModal && modal) {
      closeModal.addEventListener("click", () => (modal.style.display = "none"));
    }

    if (modal) {
      global.addEventListener("click", (e) => {
        if (e.target === modal) modal.style.display = "none";
      });
    }
  }

  global.ScoringAndStudy = Object.freeze({
    init,
    getStudyFeedbackState,
    setStudyFeedbackState,
    evaluarOrdenItemEnSecuencia,
    renderizarIndicadoresEstudio,
    alternarAyudaEstudio,
    actualizarPuntuacionesTablero,
    evaluarProgreso,
  });
})(window);