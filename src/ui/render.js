// Превръща данни в HTML за страничните панели. Всяка функция е чиста:
// получава данни, връща текст. Картата се рисува отделно (board.js).

import { DOORS, KEYS, isDoor, isKey, isPortal } from "../core/mechanics.js";
import { positionKey } from "../core/stats.js";
import { iconUrl, spriteUrl } from "./sprites.js";

const icon = (name) => `<img src="${iconUrl(name)}" alt="">`;
const keyImg = (key) => `<img src="${spriteUrl(`key_${key}`)}" alt="${KEYS[key]}">`;
const doorImg = (door) => `<img src="${spriteUrl(`door_${door}`)}" alt="врата ${door}">`;

// ---------- Описание на клетките (подсказка и легенда) ----------

const FIXED_TITLES = {
  S: "Старт",
  E: "Изход",
  "#": "Стена",
  ".": "Свободна клетка",
  "~": "Кал – струва 2 енергия",
  T: "Капан – затваря всички портички",
  x: "Портичка – затваря се от капана",
};

export const cellTitle = (symbol) => {
  if (isKey(symbol)) return KEYS[symbol];
  if (isDoor(symbol)) return `Врата – иска ${KEYS[DOORS[symbol]]}`;
  if (isPortal(symbol)) return `Портал ${symbol} – телепортира до другия ${symbol}`;
  return FIXED_TITLES[symbol] ?? symbol;
};

export const LEGEND = [
  { symbol: ".", name: "Под", code: "." },
  { symbol: "#", name: "Стена", code: "#" },
  { symbol: "S", name: "Старт", code: "S" },
  { symbol: "E", name: "Изход", code: "E" },
  { symbol: "K", name: "Златен ключ", code: "K" },
  { symbol: "D", name: "Златна врата", code: "D" },
  { symbol: "r", name: "Червен ключ", code: "r" },
  { symbol: "R", name: "Червена врата", code: "R" },
  { symbol: "g", name: "Зелен ключ", code: "g" },
  { symbol: "G", name: "Зелена врата", code: "G" },
  { symbol: "1", name: "Портал (двойка)", code: "0–9" },
  { symbol: "~", name: "Кал (2 енергия)", code: "~" },
  { symbol: "T", name: "Капан", code: "T" },
  { symbol: "x", name: "Портичка", code: "x" },
];

export const renderLegend = () =>
  LEGEND.map(
    ({ symbol, name, code }) =>
      `<div class="legend-item" title="${cellTitle(symbol)}"><canvas data-symbol="${symbol}"></canvas><b>${name}</b><span>(${code})</span></div>`
  ).join("");

// ---------- Топлинна карта ----------

// Колко маршрута минават през всяка клетка.
export const heatOf = (routes) =>
  routes
    .flatMap((route) => route.path.map(positionKey))
    .reduce((counts, key) => ({ ...counts, [key]: (counts[key] ?? 0) + 1 }), {});

// ---------- Инвентар ----------

const countBy = (items) =>
  items.reduce((counts, item) => ({ ...counts, [item]: (counts[item] ?? 0) + 1 }), {});

export const renderInventory = (summary, maxEnergy, hint = "") => {
  if (summary === null) return `<p class="muted">${hint}</p>`;

  const hasLimit = Number.isFinite(summary.energy);
  const percent = hasLimit ? Math.max(0, Math.round((100 * summary.energy) / maxEnergy)) : 100;
  const counts = Object.entries(countBy(summary.inventory));
  const emptySlots = Math.max(0, 4 - counts.length);

  const slots = [
    ...counts.map(([key, n]) => `<div class="slot" title="${KEYS[key]}">${keyImg(key)}<span class="count">×${n}</span></div>`),
    ...Array.from({ length: emptySlots }, () => `<div class="slot"></div>`),
  ].join("");

  const doors = summary.doors.length
    ? summary.doors.map((d) => `<span class="chip">${doorImg(d)} ${d}</span>`).join("")
    : `<span>няма</span>`;

  return `
    <div class="energy" title="Енергия">
      ${icon("energy")}
      <div class="energy-bar"><div style="width:${percent}%"></div></div>
      <span class="energy-value">${hasLimit ? `${summary.energy} / ${maxEnergy}` : "∞"}</span>
    </div>
    <div class="slots">${slots}</div>
    <div class="inv-row">Отворени врати: ${doors}</div>
    ${summary.trapSprung ? `<p class="trap-warning">${icon("trap")} Капанът е задействан – портичките са затворени</p>` : ""}
  `;
};

// ---------- Статистика ----------

const ms = (value) => `${value.toFixed(2)} ms`;

// stats – от run() (summarize в stats.js).
export const renderStats = (stats) => {
  if (stats === null) return `<p class="muted">Натисни „Изследвай“, за да видиш статистиката.</p>`;

  const row = (iconName, label, value) =>
    `<tr><td>${icon(iconName)}${label}</td><td>${value}</td></tr>`;
  return `
    <table class="stats">
      ${row("calls", "Рекурсивни извиквания", stats.calls)}
      ${row("positions", "Изследвани позиции", stats.positions)}
      ${row("routes", "Открити маршрути", stats.routes)}
      ${row("time", "Време (без анимацията)", ms(stats.milliseconds))}
    </table>
  `;
};

// Броячи по време на търсенето „на живо“ (search – виж search.js).
export const renderSearchStats = (search) => {
  const row = (iconName, label, value) =>
    `<tr><td>${icon(iconName)}${label}</td><td>${value}</td></tr>`;
  return `
    <table class="stats">
      ${row("calls", "Рекурсивни извиквания", search.calls)}
      ${row("positions", "Дълбочина на рекурсията", search.depth)}
      ${row("optimal", "Намерени маршрути", search.routes.length)}
      ${row("routes", "Връщания назад (backtracking)", search.backtracks)}
    </table>
    <div class="progress searching" title="Търсенето тече"><div></div></div>
    <p class="note">Търсенето тече – колко още остава, не се знае предварително.</p>
  `;
};

// ---------- Маршрути ----------

const chips = (route) => {
  const items = route.collected.map((k) => `<span class="chip">${keyImg(k)} ${KEYS[k] ?? k}</span>`);
  const doors = route.doors.map((d) => `<span class="chip">${doorImg(d)} ${d}</span>`);
  const trap = route.trapSprung ? [`<span class="chip bad">${icon("trap")} капан</span>`] : [];
  const energy = Number.isFinite(route.energyLeft)
    ? [`<span class="chip">${icon("energy")} остават ${route.energyLeft}</span>`]
    : [];
  return `<div class="chips">${[...items, ...doors, ...trap, ...energy].join("")}</div>`;
};

export const renderOptimal = (optimal) => {
  if (optimal === null) return `<p class="muted">Натисни „Изследвай“, за да се намери оптималният маршрут.</p>`;
  if (optimal.route === null) return `<p>${optimal.reason}</p>`;
  return `<p>${optimal.reason}</p>${chips(optimal.route)}`;
};

const MAX_LISTED = 200;

// interactive = false -> маршрутите само се показват (по време на търсенето).
export const renderRoutes = (routes, selected, optimalIndex, emptyText = "Няма валиден маршрут до изхода.", interactive = true) => {
  if (routes === null) return `<p class="muted">Натисни „Изследвай“, за да се намерят маршрутите.</p>`;
  if (routes.length === 0) return `<p class="muted">${emptyText}</p>`;

  const items = routes.slice(0, MAX_LISTED).map((route, i) => {
    const coords = route.path.map((p) => `(${p.row},${p.col})`).join(" → ");
    const body = `
          <span class="route-title"><b>№${i + 1}</b> – ${route.steps} стъпки${i === optimalIndex ? `<span class="badge">оптимален</span>` : ""}</span>
          ${chips(route)}
          <span class="coords">${coords}</span>`;
    return interactive
      ? `<li><button type="button" class="route-btn ${i === selected ? "selected" : ""}" data-route="${i}">${body}</button></li>`
      : `<li><div class="route-btn static">${body}</div></li>`;
  });
  const more = routes.length > MAX_LISTED ? `<p class="muted">Показани са първите ${MAX_LISTED} от ${routes.length}.</p>` : "";
  return `<ul class="route-list">${items.join("")}</ul>${more}`;
};
