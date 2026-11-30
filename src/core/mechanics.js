// Правила на клетките: ключове, врати и 3-те оригинални механики.
//
//  Механика 1 – ПОРТАЛИ (цифри 0-9): две клетки с една и съща цифра са свързани.
//               Стъпиш ли в едната, излизаш от другата. Телепортът не е стъпка.
//  Механика 2 – ЕНЕРГИЯ: всяка стъпка струва енергия (кал "~" струва 2).
//               Свърши ли енергията, маршрутът е невалиден.
//  Механика 3 – КАПАН: плочката "T" затваря всички портички "x" ЗА ТОЗИ МАРШРУТ.
//               Портичката е проходима, докато капанът не е задействан.

import { getCell, samePosition } from "./dungeon.js";
import {
  addItem,
  spendEnergy,
  springTrap,
  teleportTo,
  useItem,
} from "./state.js";

// ---- Ключове и врати ----

// Видове ключове: символ в матрицата -> име.
export const KEYS = {
  K: "златен ключ",
  r: "червен ключ",
  g: "зелен ключ",
};

// Видове врати: символ на вратата -> символ на ключа, който я отваря.
export const DOORS = {
  D: "K", // обикновената заключена врата иска златен ключ
  R: "r", // червена врата иска червен ключ
  G: "g", // зелена врата иска зелен ключ
};

export const isKey = (cell) => Object.hasOwn(KEYS, cell);
export const isDoor = (cell) => Object.hasOwn(DOORS, cell);

// Проверка ПРЕДИ използване: имаме ли ключа за тази врата?
export const canOpen = (inventory, door) => inventory.includes(DOORS[door]);

// ---- Нови символи ----

export const MUD = "~";
export const TRAP = "T";
export const GATE = "x";

export const isPortal = (cell) => /^[0-9]$/.test(cell);

// ---- Помощни функции за механиките ----

// Цена на стъпка в клетката (стартовата е безплатна).
export const stepCost = (cell) => {
  if (cell === "S") return 0;
  if (cell === MUD) return 2;
  return 1;
};

// Портичката е затворена, ако капанът е задействан.
export const isClosedGate = (cell, state) => cell === GATE && state.trapSprung;

// Другият край на портала: клетка със същата цифра, различна от текущата.
// Връща null, ако портал няма двойка.
export const findPartner = (dungeon, position) => {
  const symbol = getCell(dungeon, position);
  const partners = dungeon.flatMap((line, row) =>
    line.flatMap((cell, col) =>
      cell === symbol && !samePosition({ row, col }, position)
        ? [{ row, col }]
        : []
    )
  );
  return partners.length > 0 ? partners[0] : null;
};

// ---- Какво става, когато стъпим в клетка ----
// Връща НОВО състояние. Ред: плащаме енергия, после ефектът на клетката.
export const applyCell = (dungeon, state, cell) => {
  const paid = spendEnergy(state, stepCost(cell));

  if (isKey(cell)) return addItem(paid, cell);
  if (isDoor(cell)) return useItem(paid, DOORS[cell], cell);
  if (cell === TRAP) return springTrap(paid);
  if (isPortal(cell)) {
    const partner = findPartner(dungeon, paid.position);
    return partner === null ? paid : teleportTo(paid, partner);
  }
  return paid;
};
