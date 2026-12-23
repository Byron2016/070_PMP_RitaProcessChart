import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { shuffle, shufflePendingItems } from "../src/js/helpers/shuffle.js";

function createItem(id, { group = "initiating", display = "block" } = {}) {
  return {
    id,
    classList: { contains: (cls) => cls === "item" },
    dataset: { correctGroup: group },
    style: { display },
    textContent: `Task ${id}`,
  };
}

function createColumn(id, initialItems = []) {
  const children = [...initialItems];
  return {
    id,
    get items() {
      return [...children];
    },
    get ids() {
      return children.map((el) => el.id);
    },
    querySelectorAll(selector) {
      if (selector !== ".item") return [];
      return [...children];
    },
    appendChild(node) {
      // Igual que el DOM real: si el nodo ya está en la columna, lo mueve al final sin duplicarlo.
      const existingIndex = children.indexOf(node);
      if (existingIndex !== -1) {
        children.splice(existingIndex, 1);
      }
      children.push(node);
      return node;
    },
  };
}

function createDeterministicRandom(values) {
  let index = 0;
  return () => {
    const val = values[index % values.length];
    index++;
    return val;
  };
}

describe("shuffle()", () => {
  it("reorders items deterministically without losing or duplicating elements", () => {
    const input = ["a", "b", "c", "d"];
    const result = shuffle([...input], createDeterministicRandom([0.1, 0.2, 0.3]));

    assert.equal(result.length, input.length);
    assert.deepEqual([...result].sort(), [...input].sort());
    assert.notDeepEqual(result, input);
  });
});

describe("shufflePendingItems()", () => {
  it("shuffles only pending items and leaves phase columns untouched", () => {
    const initiating = createColumn("initiating", [
      createItem("init-01", { group: "initiating" }),
      createItem("init-02", { group: "initiating" }),
    ]);
    const planning = createColumn("planning", [
      createItem("plan-01", { group: "planning" }),
    ]);
    const pending = createColumn("pending", [
      createItem("exec-01", { group: "executing" }),
      createItem("exec-02", { group: "executing" }),
      createItem("mon-01", { group: "monitoring" }),
      createItem("close-01", { group: "closing" }),
    ]);

    const initialPendingIds = pending.ids;
    const initialInitiatingIds = initiating.ids;
    const initialPlanningIds = planning.ids;
    const phaseIds = new Set([...initialInitiatingIds, ...initialPlanningIds]);

    const changed = shufflePendingItems({
      pendingColumn: pending,
      randomFn: createDeterministicRandom([0.0, 0.0, 0.0]),
    });

    assert.equal(changed, true);
    assert.deepEqual(initiating.ids, initialInitiatingIds);
    assert.deepEqual(planning.ids, initialPlanningIds);
    assert.equal(pending.ids.length, initialPendingIds.length);
    assert.deepEqual([...pending.ids].sort(), [...initialPendingIds].sort());
    assert.notDeepEqual(pending.ids, initialPendingIds);

    for (const id of pending.ids) {
      assert.equal(phaseIds.has(id), false, `Assigned task ${id} must not reappear in pending`);
    }
  });

  it("never duplicates or drops IDs across multiple consecutive shuffles", () => {
    const phaseCol = createColumn("executing", [createItem("exec-01")]);
    const pending = createColumn("pending", [
      createItem("init-01"),
      createItem("plan-01"),
      createItem("mon-01"),
      createItem("close-01"),
    ]);

    const expectedPendingSet = [...pending.ids].sort();
    const randomFn = createDeterministicRandom([0.2, 0.7, 0.1, 0.9, 0.4]);

    for (let i = 0; i < 5; i++) {
      shufflePendingItems({ pendingColumn: pending, randomFn });
      const uniqueIds = new Set(pending.ids);
      assert.equal(uniqueIds.size, expectedPendingSet.length);
      assert.deepEqual([...uniqueIds].sort(), expectedPendingSet);
      assert.deepEqual(phaseCol.ids, ["exec-01"]);
    }
  });

  it("is a safe no-op when pending is empty (all tasks assigned)", () => {
    const pending = createColumn("pending", []);
    let beforeCalls = 0;
    let afterCalls = 0;

    const changed = shufflePendingItems({
      pendingColumn: pending,
      onBeforeShuffle: () => beforeCalls++,
      onAfterShuffle: () => afterCalls++,
    });

    assert.equal(changed, false);
    assert.deepEqual(pending.ids, []);
    assert.equal(beforeCalls, 0);
    assert.equal(afterCalls, 0);
  });

  it("is a safe no-op when pending has only one item", () => {
    const pending = createColumn("pending", [createItem("close-01")]);
    let afterCalls = 0;

    const changed = shufflePendingItems({
      pendingColumn: pending,
      onAfterShuffle: () => afterCalls++,
    });

    assert.equal(changed, false);
    assert.deepEqual(pending.ids, ["close-01"]);
    assert.equal(afterCalls, 0);
  });

  it("is a safe no-op when pendingColumn is missing", () => {
    assert.equal(shufflePendingItems({ pendingColumn: null }), false);
    assert.equal(shufflePendingItems(), false);
  });

  it("preserves active search filter visibility on reordered pending nodes", () => {
    const visibleA = createItem("init-01", { display: "block" });
    const hiddenB = createItem("plan-01", { display: "none" });
    const visibleC = createItem("exec-01", { display: "block" });
    const pending = createColumn("pending", [visibleA, hiddenB, visibleC]);

    shufflePendingItems({
      pendingColumn: pending,
      randomFn: createDeterministicRandom([0.0, 0.0]),
    });

    const displayById = Object.fromEntries(
      pending.items.map((el) => [el.id, el.style.display])
    );
    assert.deepEqual(displayById, {
      "init-01": "block",
      "plan-01": "none",
      "exec-01": "block",
    });
  });

  it("invokes onBeforeShuffle and onAfterShuffle exactly once when shuffling >= 2 items", () => {
    const pending = createColumn("pending", [
      createItem("a"),
      createItem("b"),
      createItem("c"),
    ]);
    const events = [];

    const changed = shufflePendingItems({
      pendingColumn: pending,
      randomFn: createDeterministicRandom([0.0, 0.0]),
      onBeforeShuffle: () => events.push("before"),
      onAfterShuffle: (items) => {
        events.push(`after:${items.length}`);
      },
    });

    assert.equal(changed, true);
    assert.deepEqual(events, ["before", "after:3"]);
  });
});
