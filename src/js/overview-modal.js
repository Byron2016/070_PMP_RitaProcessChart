/**
 * overview-modal.js - Pantalla de referencia paralela y ordenada de las 5 etapas (ES module)
 * Despliega en el idioma activo las 5 fases en paralelo con su secuencia maestra,
 * indicando si cada actividad está ubicada en su grupo y si cumple el orden correcto.
 */

import { t } from "./i18n.js";
import { evaluarOrdenItemEnSecuencia } from "./scoring-and-study.js";

let deps = {
  overviewBtn: null,
  modal: null,
  closeBtn: null,
  gridContainer: null,
  getTasks: () => [],
  getGroups: () => [],
  getGroupLabel: (group) =>
    typeof group === "object"
      ? group?.label || group?.id || ""
      : String(group || ""),
  getTaskContent: (task) =>
    typeof task === "object"
      ? task?.content || task?.id || ""
      : String(task || ""),
};

function obtenerEstadoElementosEnFase(groupId, secuenciaMaestra) {
  const col = document.getElementById(groupId);
  const placedSet = new Set();
  const orderOkSet = new Set();

  if (!col) {
    return { placedSet, orderOkSet };
  }

  const itemsEnColumna = Array.from(col.querySelectorAll(".item"));
  itemsEnColumna.forEach((item, indexEnColumna) => {
    const esGrupoCorrecto = item.dataset.correctGroup === groupId;
    if (esGrupoCorrecto) {
      placedSet.add(item.id);
      if (evaluarOrdenItemEnSecuencia(item, indexEnColumna, secuenciaMaestra)) {
        orderOkSet.add(item.id);
      }
    }
  });

  return { placedSet, orderOkSet };
}

export function renderOverviewBoard() {
  if (!deps.gridContainer) return;

  const tasks = deps.getTasks();
  const groups = deps.getGroups();

  deps.gridContainer.innerHTML = "";

  groups.forEach((group) => {
    const groupId = group.id;
    const phaseTasks = tasks.filter((task) => task.group === groupId);
    const secuenciaMaestra = phaseTasks.map((task) => task.id);
    const { placedSet, orderOkSet } = obtenerEstadoElementosEnFase(
      groupId,
      secuenciaMaestra
    );

    const placedCount = phaseTasks.filter((task) =>
      placedSet.has(task.id)
    ).length;

    const colSection = document.createElement("section");
    colSection.className = "overview-phase-col";

    const header = document.createElement("div");
    header.className = "overview-phase-header";

    const title = document.createElement("h3");
    title.textContent = deps.getGroupLabel(group);

    const badge = document.createElement("span");
    badge.className = "overview-phase-badge";
    badge.textContent = `${placedCount}/${phaseTasks.length}`;

    header.appendChild(title);
    header.appendChild(badge);
    colSection.appendChild(header);

    const list = document.createElement("ol");
    list.className = "overview-task-list";

    phaseTasks.forEach((task, idx) => {
      const isPlaced = placedSet.has(task.id);
      const isOrderOk = isPlaced && orderOkSet.has(task.id);

      const li = document.createElement("li");
      li.className = `overview-task-item ${
        isPlaced ? "overview-task-item--placed" : "overview-task-item--missing"
      }`;

      const topRow = document.createElement("div");
      topRow.className = "overview-task-top";

      const stepSpan = document.createElement("span");
      stepSpan.className = "overview-task-step";
      stepSpan.textContent = `#${idx + 1}`;

      const badgesRow = document.createElement("div");
      badgesRow.className = "overview-task-badges";

      const groupPill = document.createElement("span");
      groupPill.className = `overview-pill ${
        isPlaced ? "overview-pill--ok" : "overview-pill--missing"
      }`;
      groupPill.textContent = isPlaced
        ? t("overviewStatusPlaced") || "Placed ✓"
        : t("overviewStatusMissing") || "Missing";
      badgesRow.appendChild(groupPill);

      if (isPlaced) {
        const orderPill = document.createElement("span");
        orderPill.className = `overview-pill ${
          isOrderOk ? "overview-pill--ok" : "overview-pill--bad"
        }`;
        orderPill.textContent = isOrderOk
          ? t("overviewOrderOk") || "Order ✓"
          : t("overviewOrderBad") || "Order ✕";
        badgesRow.appendChild(orderPill);
      }

      topRow.appendChild(stepSpan);
      topRow.appendChild(badgesRow);

      const contentDiv = document.createElement("div");
      contentDiv.textContent = deps.getTaskContent(task);

      li.appendChild(topRow);
      li.appendChild(contentDiv);
      list.appendChild(li);
    });

    colSection.appendChild(list);
    deps.gridContainer.appendChild(colSection);
  });
}

export function openOverviewModal() {
  if (!deps.modal) return;
  renderOverviewBoard();
  deps.modal.style.display = "block";
  deps.modal.setAttribute("aria-hidden", "false");
}

export function closeOverviewModal() {
  if (!deps.modal) return;
  deps.modal.style.display = "none";
  deps.modal.setAttribute("aria-hidden", "true");
}

export function isOverviewModalOpen() {
  return Boolean(deps.modal && deps.modal.style.display === "block");
}

export function init({
  overviewBtn,
  modal,
  closeBtn,
  gridContainer,
  getTasks,
  getGroups,
  getGroupLabel,
  getTaskContent,
} = {}) {
  deps = {
    overviewBtn: overviewBtn || document.getElementById("overview-btn"),
    modal: modal || document.getElementById("modal-overview"),
    closeBtn:
      closeBtn ||
      document.querySelector("#modal-overview .close-overview-modal") ||
      document.querySelector("#modal-overview .close-modal"),
    gridContainer:
      gridContainer || document.getElementById("overview-phases-grid"),
    getTasks: typeof getTasks === "function" ? getTasks : () => [],
    getGroups: typeof getGroups === "function" ? getGroups : () => [],
    getGroupLabel:
      typeof getGroupLabel === "function" ? getGroupLabel : deps.getGroupLabel,
    getTaskContent:
      typeof getTaskContent === "function"
        ? getTaskContent
        : deps.getTaskContent,
  };

  if (deps.overviewBtn) {
    deps.overviewBtn.addEventListener("click", openOverviewModal);
  }

  if (deps.closeBtn) {
    deps.closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeOverviewModal();
    });
  }

  if (deps.modal) {
    deps.modal.addEventListener("click", (e) => {
      if (
        e.target === deps.modal ||
        e.target.closest(".close-overview-modal, .close-modal")
      ) {
        closeOverviewModal();
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOverviewModalOpen()) {
      closeOverviewModal();
    }
  });
}