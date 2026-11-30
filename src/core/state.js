// Неизменяемо състояние на изследването.
// Никога не променяме старото състояние – всяка стъпка създава НОВО.
// Затова backtracking-ът е безплатен: старото състояние си остава такова,
// каквото е било, когато се върнем към него.
//
// Състояние = {
//   position:   текуща позиция,
//   path:       всички позиции от старта до тук,
//   steps:      брой направени стъпки (телепортът не се брои),
//   inventory:  предмети, които държим В МОМЕНТА,
//   collected:  всички предмети, които сме взели по маршрута (история),
//   doors:      всички врати, през които сме минали (история),
//   energy:     оставаща енергия,
//   trapSprung: задействан ли е капанът по този маршрут?
// }

import { samePosition } from "./dungeon.js";

export const createState = (startPosition, energy = Infinity) =>
  Object.freeze({
    position: startPosition,
    path: Object.freeze([startPosition]),
    steps: 0,
    inventory: Object.freeze([]),
    collected: Object.freeze([]),
    doors: Object.freeze([]),
    energy,
    trapSprung: false,
  });

// Ново състояние след стъпка към newPosition (всичко останало се запазва).
export const moveTo = (state, newPosition) =>
  Object.freeze({
    ...state,
    position: newPosition,
    path: Object.freeze([...state.path, newPosition]),
    steps: state.steps + 1,
  });

// Телепорт: сменя позицията, добавя я в пътя, но НЕ е стъпка.
export const teleportTo = (state, newPosition) =>
  Object.freeze({
    ...state,
    position: newPosition,
    path: Object.freeze([...state.path, newPosition]),
  });

// Взимаме предмет: влиза в инвентара и в историята.
export const addItem = (state, item) =>
  Object.freeze({
    ...state,
    inventory: Object.freeze([...state.inventory, item]),
    collected: Object.freeze([...state.collected, item]),
  });

// Използваме предмет за врата: излиза от инвентара, вратата влиза в историята.
// (Махаме САМО едно копие на предмета.)
export const useItem = (state, item, door) => {
  const index = state.inventory.indexOf(item);
  return Object.freeze({
    ...state,
    inventory: Object.freeze([
      ...state.inventory.slice(0, index),
      ...state.inventory.slice(index + 1),
    ]),
    doors: Object.freeze([...state.doors, door]),
  });
};

// Плащаме енергия (може да слезе под 0 – explorer го хваща като base case).
export const spendEnergy = (state, cost) =>
  Object.freeze({ ...state, energy: state.energy - cost });

// Капанът е задействан.
export const springTrap = (state) =>
  Object.freeze({ ...state, trapSprung: true });

// Били ли сме вече в тази клетка по ТЕКУЩИЯ маршрут?
// (Следим само текущия маршрут, не глобално – иначе няма да намерим всички маршрути.)
export const hasVisited = (state, position) =>
  state.path.some((visited) => samePosition(visited, position));

export const stepCount = (state) => state.steps;

// Превръща състояние в завършен маршрут (за показване и сравняване).
export const toRoute = (state) =>
  Object.freeze({
    path: state.path,
    steps: stepCount(state),
    collected: state.collected,
    doors: state.doors,
    energyLeft: state.energy,
    trapSprung: state.trapSprung,
    reachedExit: true,
  });
