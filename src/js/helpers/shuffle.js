/**
 * shuffle.js - Helpers puros para barajado de listas y tarjetas pendientes
 */

export function shuffle(array, randomFn = Math.random) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * Reordena aleatoriamente únicamente los elementos .item que ya están
 * dentro de pendingColumn, sin recrearlos ni afectar otras columnas.
 * @returns {boolean} true si se barajaron elementos (>= 2), false si no hubo cambios.
 */
export function shufflePendingItems({
  pendingColumn,
  randomFn = Math.random,
  onBeforeShuffle = null,
  onAfterShuffle = null,
} = {}) {
  if (!pendingColumn || typeof pendingColumn.querySelectorAll !== "function") {
    return false;
  }

  const pendingItems = Array.from(pendingColumn.querySelectorAll(".item"));
  if (pendingItems.length <= 1) {
    return false;
  }

  if (typeof onBeforeShuffle === "function") {
    onBeforeShuffle();
  }

  const shuffledItems = shuffle(pendingItems, randomFn);
  shuffledItems.forEach((item) => pendingColumn.appendChild(item));

  if (typeof onAfterShuffle === "function") {
    onAfterShuffle(shuffledItems);
  }

  return true;
}
