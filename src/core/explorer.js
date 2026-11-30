// Рекурсивно изследване на подземието.
// Намира ВСИЧКИ маршрути от S до E (всеки маршрут е обект – виж toRoute в state.js)
// и събира статистика за изпълнението.

import {
  DIRECTIONS,
  EXIT,
  START,
  WALL,
  findSymbol,
  getCell,
  move,
} from "./dungeon.js";
import { createState, hasVisited, moveTo, toRoute } from "./state.js";
import { applyCell, canOpen, isClosedGate, isDoor } from "./mechanics.js";
import { makeStats, mergeStats, positionKey, summarize } from "./stats.js";

// exploreSteps(dungeon, state) – РЕКУРСИВНОТО изследване.
//
// Написано е като генератор (function*): докато търси, то „казва“ (yield) какво прави
// в момента, и може да бъде паузирано след всяко събитие. Така интерфейсът показва
// търсенето НАИСТИНА докато тече: всяка следваща стъпка се изчислява чак когато
// анимацията я поиска – маршрутите не съществуват предварително.
// Рекурсивното извикване е `yield* exploreSteps(...)`.
//
// Накрая (return) връща { routes, stats }:
//   routes: списък от маршрути, които излизат от това състояние
//   stats:  статистика за това извикване и всичките му наследници
//
// Събития (yield). depth = дълбочина на рекурсията, cell = клетката на това извикване:
//   blocked – base case: не може да се влезе (reason: outside, wall, gate, door, energy)
//   enter   – влизаме в клетката; path = пътят от старта до тук
//   exit    – стигнахме изхода; route = намереният маршрут
//   back    – връщане назад (backtracking); found = намерен ли е маршрут в този клон;
//             from = пътят преди връщането, parentLength = колко от него остава
export function* exploreSteps(dungeon, state) {
  const cell = getCell(dungeon, state.position);
  const here = positionKey(state.position);
  const depth = state.steps + 1; // всяко извикване (без телепорта) е една стъпка по-навътре
  const at = state.position;
  const blocked = (reason) => ({ type: "blocked", reason, cell: at, depth });

  // ---- BASE CASES (рекурсията спира) ----
  // 1. Извън матрицата -> няма маршрут.
  if (cell === undefined) {
    yield blocked("outside");
    return { routes: [], stats: makeStats() };
  }
  // 2. Стена -> задънена улица.
  if (cell === WALL) {
    yield blocked("wall");
    return { routes: [], stats: makeStats() };
  }
  // 3. Портичка, затворена от капана -> задънена улица.
  if (isClosedGate(cell, state)) {
    yield blocked("gate");
    return { routes: [], stats: makeStats([here]) };
  }
  // 4. Заключена врата, а нямаме ключ -> задънена улица.
  if (isDoor(cell) && !canOpen(state.inventory, cell)) {
    yield blocked("door");
    return { routes: [], stats: makeStats([here]) };
  }

  // Стъпваме в клетката: плащаме енергия, взимаме ключ, отваряме врата,
  // задействаме капан, телепортираме се (всичко дава НОВО състояние).
  const current = applyCell(dungeon, state, cell);

  // 5. Енергията е свършила -> задънена улица.
  if (current.energy < 0) {
    yield blocked("energy");
    return { routes: [], stats: makeStats([here]) };
  }

  yield { type: "enter", path: current.path, cell: at, depth };
  const back = (found) => ({
    type: "back", from: current.path, parentLength: state.path.length - 1, cell: at, depth, found,
  });

  // 6. Изход -> намерен е един маршрут.
  if (cell === EXIT) {
    const route = toRoute(current);
    yield { type: "exit", path: current.path, route, cell: at, depth };
    yield back(true);
    return { routes: [route], stats: makeStats([here]) };
  }

  // ---- RECURSIVE CASE ----
  // Пробваме четирите посоки. Всяка получава СВОЕ ново състояние,
  // затова ключ, капан или енергия от един маршрут не "текат" към другите.
  // Когато едно извикване се върне, старото състояние е недокоснато (backtracking).
  // (Цикълът е нужен заради yield*: генератор не може да се вика от flatMap.
  //  Масивът children е локален и се пълни само тук.)
  const children = [];
  for (const direction of DIRECTIONS) {
    const next = move(current.position, direction);
    // Не се връщаме в клетка от текущия маршрут (избягваме цикли).
    if (!hasVisited(current, next)) {
      children.push(yield* exploreSteps(dungeon, moveTo(current, next)));
    }
  }

  const routes = children.flatMap((child) => child.routes);
  yield back(routes.length > 0);
  return {
    routes,
    stats: children.reduce(
      (total, child) => mergeStats(total, child.stats),
      makeStats([here])
    ),
  };
}

// Изпълнява генератора до края. onEvent (по избор) получава всяко събитие.
const finish = (steps, onEvent = null) => {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
    if (onEvent !== null) onEvent(value);
  }
};

// explore(dungeon, state) -> { routes, stats } – цялото търсене наведнъж.
export const explore = (dungeon, state) => finish(exploreSteps(dungeon, state));

// Търсене, което може да се изпълнява стъпка по стъпка (за интерфейса).
// Връща генератора или null, ако няма старт.
export const startSearch = (dungeon, { energy = Infinity } = {}) => {
  const start = findSymbol(dungeon, START);
  if (start === null) return null;
  return exploreSteps(dungeon, createState(start, energy));
};

// Пуска изследване докрай.
// trace = true събира и всички събития (за тестове и анализ).
// Връща { routes, stats, events } – stats е готова за показване (с време).
export const run = (dungeon, { energy = Infinity, trace = false } = {}) => {
  const begin = performance.now();
  const steps = startSearch(dungeon, { energy });
  if (steps === null) return { routes: [], stats: summarize(makeStats(), 0, 0), events: [] };

  const events = [];
  const result = finish(steps, trace ? (event) => events.push(event) : null);
  const milliseconds = performance.now() - begin;

  return {
    routes: result.routes,
    stats: summarize(result.stats, result.routes.length, milliseconds),
    events,
  };
};

// Само списъкът с маршрути.
export const findAllRoutes = (dungeon, options) => run(dungeon, options).routes;

