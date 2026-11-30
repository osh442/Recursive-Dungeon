// Изометрична (2.5D) геометрия. Чисти функции, без DOM – затова могат да се тестват.
//
// Всяка клетка (row, col) е ромб с ширина tileW и височина tileW / 2.
// Колоните растат надолу-надясно по екрана, редовете – надолу-наляво.
// toScreen дава центъра на горната страна на ромба.

export const makeIso = (tileW) => {
  const halfW = tileW / 2;
  const halfH = tileW / 4;

  const toScreen = ({ row, col }) => ({
    x: (col - row) * halfW,
    y: (col + row) * halfH,
  });

  // Обратното: от точка на екрана към клетка (закръглено до най-близката).
  const fromScreen = ({ x, y }) => {
    const a = x / halfW; // col - row
    const b = y / halfH; // col + row
    return { row: Math.round((b - a) / 2), col: Math.round((a + b) / 2) };
  };

  // Четирите ъгъла на ромба около центъра (горе, дясно, долу, ляво).
  const diamond = ({ x, y }) => [
    { x, y: y - halfH },
    { x: x + halfW, y },
    { x, y: y + halfH },
    { x: x - halfW, y },
  ];

  // Размер на цялата карта и къде да е клетка (0,0), за да се побере всичко.
  // headroom = място над картата за високите обекти (врати, изход, герой).
  const layout = (rows, cols, headroom) => ({
    width: (rows + cols) * halfW,
    height: (rows + cols) * halfH + headroom,
    origin: { x: rows * halfW, y: headroom + halfH },
  });

  return { tileW, tileH: halfH * 2, halfW, halfH, toScreen, fromScreen, diamond, layout };
};

// Накъде гледа героят, когато отива от a към b.
// Екранни посоки: col+1 -> надолу-надясно (se), row+1 -> надолу-наляво (sw) и т.н.
// Телепорт (несъседни клетки) не сменя посоката.
export const facing = (from, to, previous = "se") => {
  const dr = to.row - from.row;
  const dc = to.col - from.col;
  if (dr === 0 && dc === 1) return "se";
  if (dr === 0 && dc === -1) return "nw";
  if (dr === 1 && dc === 0) return "sw";
  if (dr === -1 && dc === 0) return "ne";
  return previous;
};

// Посоката на героя на позиция step от пътя (гледа накъдето е дошъл).
// landing[i] = true означава, че path[i] е изход от портал – тогава посоката не се сменя
// (иначе два съседни портала биха завъртели героя, все едно е направил стъпка).
export const facingAt = (path, step, landing = []) =>
  path
    .slice(0, step + 1)
    .reduce(
      (dir, position, i, arr) => (i === 0 || landing[i] ? dir : facing(arr[i - 1], position, dir)),
      "se"
    );

// Съседни ли са две позиции (една стъпка разстояние)?
export const isStep = (a, b) => Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
