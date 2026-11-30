// Статистика. Не използваме глобални броячи:
// всяко извикване на explore връща СВОЯ статистика, а родителят ги слива.
//
// stats = {
//   calls: брой рекурсивни извиквания,
//   cells: ключове на позициите, в които сме стъпвали (за броене на различните),
// }

export const positionKey = (position) => `${position.row},${position.col}`;

// Статистика за едно извикване.
export const makeStats = (cells = []) => ({ calls: 1, cells });

// Слива две статистики в нова.
export const mergeStats = (a, b) => ({
  calls: a.calls + b.calls,
  cells: [...a.cells, ...b.cells],
});

// Крайният вид за показване.
export const summarize = (stats, routeCount, milliseconds) => ({
  calls: stats.calls,
  positions: new Set(stats.cells).size,
  routes: routeCount,
  milliseconds,
});
