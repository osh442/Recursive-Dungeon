// Показване на търсенето „на живо“: какво знаем след първите N събития.
// Чисти функции – получават събитията, които генераторът exploreSteps (explorer.js)
// е изпратил ДО МОМЕНТА, и връщат ново състояние. Бъдещите събития още не съществуват.

import { positionKey } from "../core/stats.js";

export const initialSearch = () => ({
  index: 0, // колко събития са обработени
  path: [], // текущият клон (от старта до героя)
  depth: 0, // дълбочина на рекурсията
  dead: {}, // клетки, от които сме се върнали без маршрут (задънени клони)
  routeCells: {}, // клетки, през които минава поне един намерен маршрут
  routes: [], // намерените досега маршрути (в реда на намиране)
  flashes: [], // къде току-що се е ударил търсачът (стена, врата, ...)
  calls: 0, // рекурсивни извиквания до момента
  backtracks: 0, // връщания назад
  lastEvent: null,
});

const mark = (set, positions) =>
  positions.reduce((acc, p) => ({ ...acc, [positionKey(p)]: true }), set);

// Едно събитие -> ново състояние.
export const applyEvent = (state, event) => {
  const next = { ...state, index: state.index + 1, lastEvent: event };
  switch (event.type) {
    case "blocked":
      return {
        ...next,
        calls: state.calls + 1,
        flashes: [...state.flashes, { position: event.cell, reason: event.reason }],
      };
    case "enter":
      return { ...next, calls: state.calls + 1, path: event.path, depth: event.depth, flashes: [] };
    case "exit":
      return {
        ...next,
        routes: [...state.routes, event.route],
        routeCells: mark(state.routeCells, event.path),
      };
    case "back": {
      // клетките, които напускаме (две при телепорт: порталът и изходът от него)
      const left = event.from.slice(event.parentLength);
      return {
        ...next,
        path: event.from.slice(0, event.parentLength),
        depth: event.depth - 1,
        backtracks: state.backtracks + 1,
        flashes: [],
        dead: event.found ? state.dead : mark(state.dead, left),
      };
    }
    default:
      return next;
  }
};

// Събития, които не са отделен кадър (удар в стена или извън картата) – те се „слепват“
// със следващото събитие, иначе анимацията е безкрайно бавна.
const isQuiet = (event) =>
  event.type === "blocked" && (event.reason === "wall" || event.reason === "outside");

// Обработва събития, докато не мине един видим кадър.
// eventAt(i) връща i-тото събитие или undefined, ако търсенето е свършило –
// така следващите събития се изчисляват чак когато потрябват.
// Ударите от целия кадър остават видими (иначе следващото „влиза“ би ги изтрило).
export const nextFrame = (state, eventAt) => {
  let current = state;
  let flashes = [];
  for (let event = eventAt(current.index); event !== undefined; event = eventAt(current.index)) {
    current = applyEvent(current, event);
    if (event.type === "blocked") flashes = [...flashes, { position: event.cell, reason: event.reason }];
    if (!isQuiet(event)) break;
  }
  return { ...current, flashes };
};

// Състоянието след първите n събития (за плъзгача – може да се връща и назад).
export const searchAt = (events, n) =>
  events.slice(0, n).reduce(applyEvent, initialSearch());

// Описание на последното събитие с думи (за реда под картата).
export const describe = (event) => {
  if (event === null) return "Търсачът е на старта.";
  const at = (p) => `(${p.row},${p.col})`;
  switch (event.type) {
    case "blocked": {
      const reasons = {
        outside: "извън картата",
        wall: "стена",
        gate: "портичката е затворена от капана",
        door: "вратата е заключена, а няма ключ",
        energy: "няма достатъчно енергия",
      };
      return `✕ ${at(event.cell)}: ${reasons[event.reason]} – задънено, пробва друга посока.`;
    }
    case "enter": {
      const landing = event.path.at(-1);
      const teleport = positionKey(landing) !== positionKey(event.cell) ? ` и излиза от портала в ${at(landing)}` : "";
      return `Влиза в ${at(event.cell)}${teleport} (дълбочина на рекурсията ${event.depth}).`;
    }
    case "exit":
      return `🏁 Изходът е достигнат – намерен е маршрут от ${event.route.steps} стъпки!`;
    case "back":
      return event.found
        ? `↩ Връща се от ${at(event.cell)} (в този клон има маршрут).`
        : `↩ Връща се от ${at(event.cell)} – задънен клон (backtracking).`;
    default:
      return "";
  }
};
