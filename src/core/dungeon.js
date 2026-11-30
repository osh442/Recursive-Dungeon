// Работа с матрицата на подземието.
// Всички функции са чисти: не променят матрицата, само четат от нея.

// Символи от легендата
export const START = "S";
export const EXIT = "E";
export const WALL = "#";
export const FLOOR = ".";
// Ключовете и вратите са описани в mechanics.js

// Четирите посоки. dr = промяна на реда, dc = промяна на колоната.
export const DIRECTIONS = [
  { name: "нагоре", dr: -1, dc: 0 },
  { name: "надолу", dr: 1, dc: 0 },
  { name: "наляво", dr: 0, dc: -1 },
  { name: "надясно", dr: 0, dc: 1 },
];

// Позиция = { row, col }

// Връща символа в клетката или undefined, ако позицията е извън матрицата.
export const getCell = (dungeon, pos) => dungeon[pos.row]?.[pos.col];

// Нова позиция след стъпка в дадена посока.
export const move = (pos, direction) => ({
  row: pos.row + direction.dr,
  col: pos.col + direction.dc,
});

export const samePosition = (a, b) => a.row === b.row && a.col === b.col;

// Намира първата клетка със зададен символ (например S или E).
export const findSymbol = (dungeon, symbol) => {
  const row = dungeon.findIndex((line) => line.includes(symbol));
  return row === -1 ? null : { row, col: dungeon[row].indexOf(symbol) };
};
