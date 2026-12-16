/**
 * overview-modal.js - Pantalla de referencia ordenada de las 5 etapas (ES module)
 * Despliega en el idioma activo todas las fases en su secuencia maestra,
 * indicando cuáles actividades ya están ubicadas en su fase correcta y cuáles faltan.
 */

import { t } from "./i18n.js";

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

function obtenerIdsUbicadosEnSuFase(groupId) {
  const col = document.getElementById(groupId);
  if (!col) return new Set();

  return new Set(
    Array.from(col.querySelectorAll(".item"))
      .filter((item) => item.dataset.correctGroup === groupId)
      .map((item) => item.id)
  );
}

export function renderOverviewBoard() {
  if (!deps.gridContainer) return;

  const tasks = deps.getTasks();
  const groups = deps.getGroups();

  deps.gridContainer.innerHTML = "";

  groups.forEach((group) => {
    const groupId = group.id;
    const phaseTasks = tasks.filter((task) => task.group === groupId);
    const placedIds = obtenerIdsUbicadosEnSuFase(groupId);
    const placedCount = phaseTasks.filter((task) =>
      placedIds.has(task.id)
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
      const isPlaced = placedIds.has(task.id);

      const li = document.createElement("li");
      li.className = `overview-task-item ${
        isPlaced ? "overview-task-item--placed" : "overview-task-item--missing"
      }`;

      const topRow = document.createElement("div");
      topRow.className = "overview-task-top";

      const stepSpan = document.createElement("span");
      stepSpan.className = "overview-task-step";
      stepSpan.textContent = `#${idx + 1}`;

      const statusSpan = document.createElement("span");
      statusSpan.className = isPlaced
        ? "overview-task-status--placed"
        : "overview-task-status--missing";
      statusSpan.textContent = isPlaced
        ? t("overviewStatusPlaced") || "Placed ✓"
        : t("overviewStatusMissing") || "Missing";

      topRow.appendChild(stepSpan);
      topRow.appendChild(statusSpan);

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
    closeBtn: closeBtn || document.querySelector(".close-overview-modal"),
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
    deps.closeBtn.addEventListener("click", closeOverviewModal);
  }

  if (deps.modal) {
    window.addEventListener("click", (e) => {
      if (e.target === deps.modal) {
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