// Тестове за изометричната геометрия на интерфейса.
import test from "node:test";
import assert from "node:assert/strict";
import { facing, facingAt, isStep, makeIso } from "../src/ui/iso.js";
import { routeSteps } from "../src/ui/route-steps.js";
import { findAllRoutes } from "../src/core/explorer.js";
import { LEVELS } from "../src/data/levels.js";

const iso = makeIso(100);

test("iso: клетка (0,0) е в началото, колоната отива надясно-надолу, редът наляво-надолу", () => {
  assert.deepEqual(iso.toScreen({ row: 0, col: 0 }), { x: 0, y: 0 });
  assert.deepEqual(iso.toScreen({ row: 0, col: 1 }), { x: 50, y: 25 });
  assert.deepEqual(iso.toScreen({ row: 1, col: 0 }), { x: -50, y: 25 });
});

test("iso: fromScreen е обратна на toScreen за всички клетки", () => {
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 10; col++) {
      assert.deepEqual(iso.fromScreen(iso.toScreen({ row, col })), { row, col });
    }
  }
});

test("iso: точка вътре в ромба се разпознава като същата клетка", () => {
  const c = iso.toScreen({ row: 3, col: 4 });
  // малко отместване, но в рамките на ромба
  assert.deepEqual(iso.fromScreen({ x: c.x + 20, y: c.y + 5 }), { row: 3, col: 4 });
  assert.deepEqual(iso.fromScreen({ x: c.x - 10, y: c.y - 10 }), { row: 3, col: 4 });
});

test("iso: layout побира всички клетки", () => {
  const rows = 4, cols = 7, headroom = 120;
  const { width, height, origin } = iso.layout(rows, cols, headroom);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const p = iso.toScreen({ row, col });
      iso.diamond({ x: p.x + origin.x, y: p.y + origin.y }).forEach((corner) => {
        assert.ok(corner.x >= 0 && corner.x <= width);
        assert.ok(corner.y >= headroom && corner.y <= height);
      });
    }
  }
});

test("facing: четирите посоки и телепорт", () => {
  const a = { row: 2, col: 2 };
  assert.equal(facing(a, { row: 2, col: 3 }), "se");
  assert.equal(facing(a, { row: 2, col: 1 }), "nw");
  assert.equal(facing(a, { row: 3, col: 2 }), "sw");
  assert.equal(facing(a, { row: 1, col: 2 }), "ne");
  assert.equal(facing(a, { row: 7, col: 0 }, "ne"), "ne"); // телепорт пази посоката
});

test("facingAt и isStep", () => {
  const path = [{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 4, col: 4 }];
  assert.equal(facingAt(path, 0), "se");
  assert.equal(facingAt(path, 1), "sw");
  assert.equal(facingAt(path, 2), "sw");
  assert.equal(isStep(path[0], path[1]), true);
  assert.equal(isStep(path[1], path[2]), false);
});

// ---- Номера на стъпките (телепортът не е стъпка) ----

test("routeSteps: последният номер е равен на route.steps във всички нива", () => {
  LEVELS.forEach((level) => {
    findAllRoutes(level.grid, { energy: level.energy }).forEach((route) => {
      const { stepNo, landing } = routeSteps(level.grid, route.path);
      assert.equal(stepNo.at(-1), route.steps);
      assert.equal(landing.filter(Boolean).length, route.path.length - 1 - route.steps);
    });
  });
});

test("routeSteps: съседни портали – изходът от портала не е стъпка", () => {
  const grid = [[..."S.11.E"]];
  const [route] = findAllRoutes(grid);
  const { stepNo, landing } = routeSteps(grid, route.path);
  assert.deepEqual(landing, [false, false, false, true, false, false]);
  assert.deepEqual(stepNo, [0, 1, 2, 2, 3, 4]);
  assert.equal(route.steps, 4);
  // героят не се завърта при телепорта
  assert.equal(facingAt(route.path, 3, landing), "se");
});
