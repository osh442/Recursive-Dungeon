// Тестове. Изпълнение: node --test

import test from "node:test";
import assert from "node:assert/strict";
import { findAllRoutes, run, startSearch } from "../src/core/explorer.js";
import { optimize } from "../src/core/optimizer.js";
import { LEVELS } from "../src/data/levels.js";
import { replay } from "../src/core/replay.js";

test("права линия: един маршрут от 2 стъпки", () => {
  const routes = findAllRoutes([["S", ".", "E"]]);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].steps, 2);
});

test("задънена улица се пропуска, маршрутът пак се намира", () => {
  const routes = findAllRoutes([
    ["S", ".", "E"],
    ["#", ".", "#"],
  ]);
  assert.equal(routes.length, 1);
});

test("стена пред изхода: няма маршрут", () => {
  assert.equal(findAllRoutes([["S", "#", "E"]]).length, 0);
});

test("два пътя около стена: два маршрута", () => {
  const routes = findAllRoutes([
    ["S", ".", "."],
    [".", "#", "."],
    [".", ".", "E"],
  ]);
  assert.equal(routes.length, 2);
});

test("оригиналната матрица не се променя", () => {
  const dungeon = [["S", "K", "D", "E"]];
  const before = JSON.stringify(dungeon);
  findAllRoutes(dungeon);
  assert.equal(JSON.stringify(dungeon), before);
});

// ---- Статистика ----

const sample = [
  ["S", ".", "#", ".", ".", "."],
  [".", ".", "#", "K", "#", "."],
  ["#", ".", ".", ".", "#", "."],
  [".", "#", "D", ".", ".", "."],
  [".", ".", ".", "#", "#", "."],
  ["#", "#", ".", ".", ".", "E"],
];

const withMechanics = [
  ["S", "x", "T", ".", "1"],
  [".", "~", ".", "#", "#"],
  ["K", "D", ".", "1", "E"],
];

test("статистиката съдържа всички показатели", () => {
  const { stats } = run(sample);
  assert.ok(stats.calls > 0);
  assert.ok(stats.positions > 0);
  assert.equal(stats.routes, 6);
  assert.ok(stats.milliseconds >= 0);
  assert.deepEqual(Object.keys(stats).sort(), ["calls", "milliseconds", "positions", "routes"]);
});

// ---- Оптимален маршрут ----

test("оптимален: най-малко стъпки", () => {
  const routes = findAllRoutes([
    ["S", ".", "E"],
    [".", "#", "."],
  ]);
  const { route } = optimize(routes);
  assert.equal(route.steps, 2);
});

test("оптимален: при равни стъпки печели по-малко изразходена енергия", () => {
  // два маршрута с по 3 стъпки; този през калта струва 1 енергия повече
  const routes = findAllRoutes(
    [
      ["S", "~", "."],
      [".", ".", "E"],
    ],
    { energy: 10 }
  );
  const { route } = optimize(routes);
  assert.equal(route.steps, 3);
  assert.equal(route.energyLeft, 7);
  assert.ok(route.path.every((p) => !(p.row === 0 && p.col === 1)));
});

test("оптимален: без маршрути връща null и обяснение", () => {
  const { route, reason } = optimize(findAllRoutes([["S", "#", "E"]]));
  assert.equal(route, null);
  assert.match(reason, /Няма валиден маршрут/);
});

test("оптимален: обяснението съдържа броя стъпки и маршрути", () => {
  const { reason } = optimize(findAllRoutes([["S", ".", "E"]]));
  assert.match(reason, /2 стъпки/);
  assert.match(reason, /общо 1/);
});

test("оптимален: обяснението посочва първия намерен при равни стъпки и енергия", () => {
  const routes = findAllRoutes(
    [["S", ".", "."], [".", "#", "."], [".", ".", "E"]],
    { energy: 10 }
  );
  const { route, reason } = optimize(routes);
  assert.equal(routes.length, 2);
  assert.equal(route, routes[0]);
  assert.equal(route.energyLeft, 6);
  assert.match(reason, /2 от тях са с максималната оставаща енергия \(6\)/);
  assert.match(reason, /първият намерен маршрут/);
});

test("оптимален: без лимит обяснението отчита равенството по енергия", () => {
  const routes = findAllRoutes([["S", "~", "."], [".", ".", "E"]]);
  const { route, reason } = optimize(routes);
  assert.equal(route, routes.find((candidate) => candidate.steps === 3));
  assert.equal(route.steps, 3);
  assert.equal(route.energyLeft, Infinity);
  assert.match(reason, /3 от тях са с максималната оставаща енергия \(без лимит\)/);
  assert.match(reason, /първият намерен маршрут/);
  assert.doesNotMatch(reason, /най-малко изразходвани ресурси/);
});

test("оптимален: обяснението посочва енергията, когато тя определя единствен победител", () => {
  const routes = findAllRoutes(
    [["S", "~", "."], [".", ".", "E"]],
    { energy: 10 }
  );
  const { route, reason } = optimize(routes);
  assert.equal(route.steps, 3);
  assert.equal(route.energyLeft, 7);
  assert.match(reason, /най-много оставаща енергия \(7\)/);
  assert.doesNotMatch(reason, /първият намерен/);
});

// ---- Механики ----

test("енергия: точно достатъчна минава, с 1 по-малко - не", () => {
  const dungeon = [["S", ".", ".", "E"]];
  assert.equal(findAllRoutes(dungeon, { energy: 3 }).length, 1);
  assert.equal(findAllRoutes(dungeon, { energy: 2 }).length, 0);
});

test("кал струва 2 енергия", () => {
  const dungeon = [["S", "~", "E"]];
  assert.equal(findAllRoutes(dungeon, { energy: 3 }).length, 1);
  assert.equal(findAllRoutes(dungeon, { energy: 2 }).length, 0);
});

test("портал: телепортира през стена и не е стъпка", () => {
  const routes = findAllRoutes([["S", "1", "#", "1", "E"]]);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].steps, 2); // S->1 и 1->E; скокът е безплатен
});

test("капан: портичката се затваря след плочката", () => {
  assert.equal(findAllRoutes([["S", "T", "x", "E"]]).length, 0);
});

test("капан: портичката е отворена преди плочката", () => {
  assert.equal(findAllRoutes([["S", "x", "T", "E"]]).length, 1);
});

test("капанът важи само за своя маршрут", () => {
  const routes = findAllRoutes([
    ["S", "x", "E"],
    [".", "T", "."],
  ]);
  assert.equal(routes.length, 3);
  assert.ok(routes.some((r) => !r.trapSprung));
  assert.ok(routes.some((r) => r.trapSprung));
});

// ---- Инвентар ----

test("врата без ключ: няма маршрут", () => {
  assert.equal(findAllRoutes([["S", "D", "E"]]).length, 0);
});

test("ключ преди врата: маршрутът е намерен и записва предмета и вратата", () => {
  const routes = findAllRoutes([["S", "K", "D", "E"]]);
  assert.equal(routes.length, 1);
  assert.deepEqual(routes[0].collected, ["K"]);
  assert.deepEqual(routes[0].doors, ["D"]);
});

test("грешен ключ не отваря вратата", () => {
  assert.equal(findAllRoutes([["S", "r", "D", "E"]]).length, 0);
});

test("ключът се изразходва: един ключ, две врати -> няма маршрут", () => {
  assert.equal(findAllRoutes([["S", "K", "D", "D", "E"]]).length, 0);
});

test("всеки маршрут има свой инвентар (алтернативни пътища)", () => {
  const routes = findAllRoutes([
    ["S", "K", "D"],
    [".", ".", "E"],
  ]);
  assert.equal(routes.length, 4);
  // има маршрут без нито един ключ ...
  assert.ok(routes.some((r) => r.collected.length === 0));
  // ... и никой маршрут не минава през врата без да е взел ключа
  assert.ok(routes.every((r) => r.doors.length === 0 || r.collected.includes("K")));
});

// ================= ТРИТЕ ТЕСТОВИ СЦЕНАРИЯ (реалните подземия) =================

const [keyCrypt, portalMaze, echoHall] = LEVELS;
const routesOf = (level) => findAllRoutes(level.grid, { energy: level.energy });

test("Сценарий 1 – Ключовата крипта: верига ключ -> врата -> ключ -> врата", () => {
  const routes = routesOf(keyCrypt);
  const { route } = optimize(routes);
  assert.equal(routes.length, 5);
  assert.equal(route.steps, 22);
  assert.deepEqual(route.collected, ["K", "r"]); // първо златният, после червеният
  assert.deepEqual(route.doors, ["D", "R"]);
});

test("Сценарий 2 – Порталният лабиринт: портал, капан, кал и лимит на енергия", () => {
  const routes = routesOf(portalMaze);
  const { route } = optimize(routes);
  assert.equal(routes.length, 4);
  assert.equal(route.steps, 14);
  // без лимита на енергията има още един маршрут -> енергията реално отсича
  assert.equal(findAllRoutes(portalMaze.grid).length, 5);
  // всеки маршрут минава през портала: изходът е зад стена
  assert.ok(routes.every((r) => r.path.some((p) => p.row === 4 && p.col === 2)));
});

test("Сценарий 3 – Залата на ехото: голяма зала, капан затваря портичката", () => {
  const routes = routesOf(echoHall);
  const { route } = optimize(routes);
  assert.equal(routes.length, 21);
  assert.equal(route.steps, 9);
  assert.deepEqual(route.collected, ["K"]);
  // капанът затваря портичката към изхода -> нито един маршрут не го задейства
  assert.ok(routes.every((r) => r.trapSprung === false));
  assert.equal(findAllRoutes(echoHall.grid).length, 48);
});

test("replay (за интерфейса) съвпада с резултата на алгоритъма във всички подземия", () => {
  LEVELS.forEach((level) => {
    routesOf(level).forEach((route) => {
      const end = replay(level.grid, route.path, route.path.length - 1, level.energy);
      assert.equal(end.energy, route.energyLeft);
      assert.deepEqual(end.doors, route.doors);
      assert.equal(end.trapSprung, route.trapSprung);
    });
  });
});

test("подземието от заданието също се решава (6 маршрута)", () => {
  assert.equal(findAllRoutes(sample).length, 6);
});

// ---- Запис на търсенето (trace) за показване „на живо“ ----

const CALL_EVENTS = ["blocked", "enter"];

test("trace: не променя маршрутите и статистиката", () => {
  [...LEVELS.map((l) => [l.grid, l.energy]), [sample, Infinity], [withMechanics, 12]].forEach(([grid, energy]) => {
    const plain = run(grid, { energy });
    const traced = run(grid, { energy, trace: true });
    assert.deepEqual(traced.routes, plain.routes);
    const { milliseconds: _a, ...s1 } = plain.stats;
    const { milliseconds: _b, ...s2 } = traced.stats;
    assert.deepEqual(s2, s1);
    assert.deepEqual(plain.events, []); // без trace няма събития
  });
});

test("trace: всяко извикване е точно едно blocked или enter; exit = брой маршрути", () => {
  LEVELS.forEach((level) => {
    const { events, stats } = run(level.grid, { energy: level.energy, trace: true });
    const count = (type) => events.filter((e) => e.type === type).length;
    assert.equal(events.filter((e) => CALL_EVENTS.includes(e.type)).length, stats.calls);
    assert.equal(count("exit"), stats.routes);
    assert.equal(count("enter"), count("back")); // всяко влизане завършва с връщане
    assert.deepEqual([...new Set(events.map((e) => e.type))].sort(), ["back", "blocked", "enter", "exit"]);
  });
});

test("trace: exit събитията идват в реда на маршрутите, а back връща към родителя", () => {
  const { events, routes } = run(sample, { trace: true });
  const exits = events.filter((e) => e.type === "exit");
  exits.forEach((e, i) => assert.deepEqual(e.route, routes[i]));
  events.filter((e) => e.type === "back").forEach((e) => {
    assert.equal(e.parentLength, e.from.length - 1); // без портали: една клетка назад
  });
});

test("генераторът е мързелив: следващата стъпка се смята чак когато е поискана", () => {
  const steps = startSearch(sample);
  const first = steps.next();
  assert.equal(first.done, false);
  assert.equal(first.value.type, "enter"); // само старта – нищо друго още не е изчислено
  assert.deepEqual(first.value.path, [{ row: 0, col: 0 }]);
  // изпълнен докрай дава същото като explore/run
  let last = first;
  while (!last.done) last = steps.next();
  assert.deepEqual(last.value.routes, run(sample).routes);
});

test("trace: дълбочината е брой рекурсивни извиквания (телепортът не я увеличава)", () => {
  const portal = LEVELS[1];
  const { events } = run(portal.grid, { energy: portal.energy, trace: true });
  events.filter((e) => e.type === "enter").forEach((e) => {
    // пътят има една клетка повече за всеки телепорт, дълбочината – не
    assert.ok(e.depth <= e.path.length);
  });
  const deepest = Math.max(...events.filter((e) => e.type === "exit").map((e) => e.depth));
  const best = Math.max(...run(portal.grid, { energy: portal.energy }).routes.map((r) => r.steps));
  assert.equal(deepest, best + 1); // старт = дълбочина 1
});

test("trace: стената и затворената портичка дават blocked с причина", () => {
  const reasons = (grid) =>
    run(grid, { trace: true }).events.filter((e) => e.type === "blocked").map((e) => e.reason);
  assert.ok(reasons([["S", "#", "E"]]).includes("wall"));
  assert.ok(reasons([["S", "T", "x", "E"]]).includes("gate"));
  assert.ok(reasons([["S", "D", "E"]]).includes("door"));
  assert.ok(run([["S", ".", ".", "E"]], { energy: 2, trace: true }).events.some((e) => e.reason === "energy"));
});
