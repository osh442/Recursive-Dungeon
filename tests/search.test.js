// Тестове за показването на търсенето „на живо“ (src/ui/search.js).
import test from "node:test";
import assert from "node:assert/strict";
import { run } from "../src/core/explorer.js";
import { LEVELS } from "../src/data/levels.js";
import { applyEvent, describe, initialSearch, nextFrame, searchAt } from "../src/ui/search.js";

const traced = (level) => run(level.grid, { energy: level.energy, trace: true });

test("search: след всички събития броячите съвпадат със статистиката", () => {
  LEVELS.forEach((level) => {
    const { events, stats } = traced(level);
    const end = searchAt(events, events.length);
    assert.equal(end.calls, stats.calls);
    assert.equal(end.routes.length, stats.routes);
    assert.deepEqual(end.path, []); // накрая рекурсията се е върнала до началото
  });
});

test("search: nextFrame стига до края и дава същото като searchAt", () => {
  const { events } = traced(LEVELS[1]);
  let state = initialSearch();
  let frames = 0;
  while (state.index < events.length) {
    state = nextFrame(state, (i) => events[i]);
    frames++;
  }
  const { flashes: _f1, ...a } = state;
  const { flashes: _f2, ...b } = searchAt(events, events.length);
  assert.deepEqual(a, b);
  assert.ok(frames < events.length); // ударите в стени се слепват със следващото събитие
});

test("search: задънен клон се маркира, клон с маршрут – не", () => {
  // S . E
  // . # #   -> клетката долу вляво (1,0) е задънена улица
  const grid = [["S", ".", "E"], [".", "#", "#"]];
  const { events } = run(grid, { trace: true });
  const end = searchAt(events, events.length);
  assert.equal(end.dead["1,0"], true); // (1,0) е задънено
  assert.equal(end.dead["0,1"], undefined); // (0,1) води до изхода
  assert.equal(end.routeCells["0,2"], true);
});

test("search: всяко събитие има описание", () => {
  const { events } = traced(LEVELS[1]);
  const types = new Set();
  events.forEach((e) => {
    types.add(e.type);
    assert.ok(describe(e, LEVELS[1].grid).length > 0);
  });
  assert.ok(types.has("back") && types.has("exit") && types.has("enter"));
  assert.equal(applyEvent(initialSearch(), events[0]).index, 1);
});

test("search: ударите в стени от един кадър остават видими", () => {
  const { events } = traced(LEVELS[0]);
  let state = initialSearch();
  let framesWithWall = 0;
  while (state.index < events.length) {
    state = nextFrame(state, (i) => events[i]);
    if (state.flashes.some((f) => f.reason === "wall")) framesWithWall++;
  }
  assert.ok(framesWithWall > 0);
});

test("search: при телепорт задънен клон маркира и портала, и изхода от него", () => {
  const grid = [["S", "1", "#", "1", "."]]; // няма изход -> всичко е задънено
  const { events } = run(grid, { trace: true });
  const end = searchAt(events, events.length);
  assert.equal(end.dead["0,1"], true);
  assert.equal(end.dead["0,3"], true);
});
