// Избор на оптимален маршрут.
//
// КРИТЕРИИ (по ред на важност):
//   1. Най-малко стъпки.
//   2. При равен брой стъпки – най-малко изразходвани ресурси,
//      т.е. най-много оставаща енергия.
//   3. При пълно равенство – първият намерен (редът е определен от DIRECTIONS).

const formatEnergy = (energy) => (energy === Infinity ? "без лимит" : energy);

// Маршрут a по-добър ли е от b?
const isBetter = (a, b) =>
  a.steps !== b.steps ? a.steps < b.steps : a.energyLeft > b.energyLeft;

// Най-добрият маршрут от списък (null, ако няма маршрути).
// reduce пази "най-добрия до момента"; при равенство остава по-стария.
export const findOptimalRoute = (routes) =>
  routes.length === 0
    ? null
    : routes.reduce((best, route) => (isBetter(route, best) ? route : best));

// Обяснение защо маршрутът е оптимален – генерира се от същите числа.
export const explainOptimal = (best, routes) => {
  if (best === null) return "Няма валиден маршрут до изхода.";

  const fewest = routes.filter((route) => route.steps === best.steps);
  const base = `Маршрутът има ${best.steps} стъпки – най-малкият брой сред намерените маршрути (общо ${routes.length}).`;

  if (fewest.length === 1) return `${base} Няма друг маршрут със същия брой стъпки.`;

  const tied = fewest.filter((route) => route.energyLeft === best.energyLeft);
  return tied.length === 1
    ? `${base} ${fewest.length} маршрута са с толкова стъпки; избран е този с най-много оставаща енергия (${formatEnergy(best.energyLeft)}), тоест с най-малко изразходвани ресурси.`
    : `${base} ${fewest.length} маршрута са с толкова стъпки; ${tied.length} от тях са с максималната оставаща енергия (${formatEnergy(best.energyLeft)}). При равни стъпки и енергия е избран първият намерен маршрут.`;
};

// Всичко наведнъж – за интерфейса.
export const optimize = (routes) => {
  const route = findOptimalRoute(routes);
  return { route, reason: explainOptimal(route, routes) };
};
