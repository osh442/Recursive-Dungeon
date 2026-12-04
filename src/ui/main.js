// Интерфейс: свързва страницата с алгоритъма. Тук няма логика на търсенето –
// само викаме функции от src/core и показваме резултата.
//
// Цялото състояние на страницата е ЕДИН обект (view), който се заменя с нов
// при всяка промяна (setView), а draw() го рисува.
//
// Режими (view.mode):
//   idle   – още не е натиснато „Изследвай“;
//   search – търсенето ТЕЧЕ: рекурсивният генератор exploreSteps се придвижва с по
//            един кадър при всеки тик на таймера – героят обикаля, удря се в стени,
//            връща се назад, маршрутите се появяват един по един. Следващите стъпки
//            още не са изчислени;
//   result – търсенето е свършило: оптималният маршрут, всички маршрути, статистика.

import { LEVELS } from "../data/levels.js";
import { run, startSearch } from "../core/explorer.js";
import { optimize } from "../core/optimizer.js";
import { replay } from "../core/replay.js";
import { boardGeometry, drawBoard, drawTile } from "./board.js";
import { routeSteps } from "./route-steps.js";
import { describe, initialSearch, nextFrame, searchAt } from "./search.js";
import { loadSprites } from "./sprites.js";
import { createMenu, finishLoading, setLoadingProgress, showScreen } from "./screens.js";
import {
  cellTitle,
  heatOf,
  renderInventory,
  renderLegend,
  renderOptimal,
  renderRoutes,
  renderSearchStats,
  renderStats,
} from "./render.js";

const $ = (id) => document.getElementById(id);

// Сменя HTML-а само ако наистина е различен – иначе по време на анимацията
// бутоните в списъка се подменят под мишката и кликът се губи.
const setHTML = (id, html) => {
  const element = $(id);
  if (element.dataset.html !== html) {
    element.innerHTML = html;
    element.dataset.html = html;
  }
};

// Скорост на показване на търсенето: милисекунди между два кадъра.
const SPEEDS = { slow: 450, normal: 140, fast: 40, turbo: 8 };
const ROUTE_STEP_MS = 320;

const freshView = (level, settings = {}) => ({
  level,
  mode: "idle",
  result: null, // { routes, stats, optimal, optimalIndex, heat } – чак след търсенето
  search: null, // състоянието на търсенето „на живо“ (виж search.js)
  selected: null, // номер на избрания маршрут
  step: 0, // докъде е стигнал играчът по избрания маршрут
  showAll: false,
  hover: null, // клетката под мишката
  speed: settings.speed ?? "normal",
});

let view = freshView(LEVELS[0]);
let sprites = {};
let geometry = null; // геометрията на последното рисуване (за мишката)
let timer = null; // текущата анимация (търсене или ходене по маршрут)

// Текущото търсене: генераторът и събитията, които вече е изпратил.
// Това е единственото място с променливо състояние – генераторът по природа се
// придвижва напред; всичко останало се смята от събитията с чисти функции.
let live = null; // { steps, events, done, result }

const newLive = (steps) => ({ steps, events: [], done: steps === null, result: null });

// i-тото събитие на търсенето; изчислява се чак когато е поискано.
const eventAt = (i) => {
  while (live.events.length <= i && !live.done) {
    const { done, value } = live.steps.next();
    if (done) {
      live.done = true;
      live.result = value;
    } else {
      live.events.push(value);
    }
  }
  return live.events[i];
};

// Изпълнява търсенето докрай (бутона „Към края“).
const runToEnd = () => {
  while (eventAt(live.events.length) !== undefined);
};

const searchFinished = () => live.done && view.search.index >= live.events.length;

const setView = (changes) => {
  view = { ...view, ...changes };
  draw();
};

const lastStep = (route) => route.path.length - 1;
const currentRoute = () =>
  view.mode === "result" && view.selected !== null ? view.result.routes[view.selected] : null;

// Какво да покажем на картата в момента: { route, step, search }.
const mapContent = () => {
  if (view.mode === "search") {
    const { path } = view.search;
    const route = path.length > 0 ? { path } : null;
    return { route, step: path.length - 1, search: view.search };
  }
  const route = view.showAll ? null : currentRoute();
  return { route, step: view.step, search: null };
};

// ---------- Рисуване ----------

const drawMap = () => {
  const { level, result, showAll, hover, mode } = view;
  const { route, step, search } = mapContent();
  const summary = route ? replay(level.grid, route.path, step, level.energy) : null;

  const canvas = $("board");
  const available = $("board-wrap").clientWidth;
  geometry = boardGeometry(level.grid, available, Math.max(320, window.innerHeight - 230));

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(geometry.width * dpr);
  canvas.height = Math.round(geometry.height * dpr);
  canvas.style.width = `${geometry.width}px`;
  canvas.style.height = `${geometry.height}px`;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, geometry.width, geometry.height);
  drawBoard(ctx, level.grid, geometry, sprites, {
    route,
    step,
    summary,
    heat: mode === "result" && showAll ? result.heat : null,
    total: result ? result.routes.length : 0,
    hover,
    search,
  });
  return summary;
};

const drawSearchPanels = (summary) => {
  const { level, search } = view;
  setHTML("stats-content", renderSearchStats(search));
  setHTML("inventory-content", renderInventory(summary, level.energy, "Търсачът е на старта."));
  setHTML("optimal-content", `<p class="muted">Търсенето още тече – оптималният маршрут се избира, след като са намерени всички.</p>`);
  // по време на търсенето списъкът само се показва (маршрутите се избират накрая)
  setHTML("routes-content", renderRoutes(search.routes, null, null, "Още не е намерен маршрут…", false));
  $("routes-count").textContent = `(${search.routes.length})`;

  // плъзгачът е по вече направените стъпки на търсенето – напред не може, те още не са сметнати
  $("step-control").hidden = false;
  $("search-tools").hidden = false;
  $("step-slider").max = live.events.length;
  $("step-slider").value = search.index;
  $("step-label").textContent = `${search.index} събития${live.done ? "" : " – търси…"}`;
  $("search-status").hidden = false;
  $("search-status").textContent = describe(search.lastEvent);
};

const drawResultPanels = (summary) => {
  const { level, result, selected, step, showAll } = view;
  const routes = result ? result.routes : null;
  const route = showAll ? null : currentRoute();

  // какво да пише в инвентара, когато няма избран маршрут
  const inventoryHint =
    result === null ? "Натисни „Изследвай“, за да видиш как търсачът обикаля подземието."
    : routes.length === 0 ? "Няма валиден маршрут – няма какво да се покаже."
    : "Избери маршрут от списъка, за да видиш инвентара по него.";
  setHTML("inventory-content", renderInventory(summary, level.energy, inventoryHint));
  setHTML("stats-content", renderStats(result ? result.stats : null));
  setHTML("optimal-content", renderOptimal(result ? result.optimal : null));
  setHTML("routes-content", renderRoutes(routes, showAll ? null : selected, result ? result.optimalIndex : null));
  $("routes-count").textContent = routes ? `(${routes.length})` : "";

  // плъзгачът не се подменя (иначе се губи при влачене), само се настройва
  $("step-control").hidden = route === null;
  $("search-tools").hidden = true;
  $("search-status").hidden = result === null;
  if (result !== null) {
    $("search-status").textContent = `Търсенето приключи: ${routes.length} маршрута. Пусни „Изследвай“ отново, за да го гледаш пак.`;
  }
  if (route) {
    $("step-slider").max = lastStep(route);
    $("step-slider").value = step;
    // позицията в пътя не е номерът на стъпката: телепортът не е стъпка
    $("step-label").textContent = `Стъпка ${routeSteps(level.grid, route.path).stepNo[step]} / ${route.steps}`;
  }
};

const draw = () => {
  const { level, mode, result, showAll } = view;
  $("level-info").textContent = `${level.description} Енергия: ${level.energy}.`;

  const summary = drawMap();
  if (mode === "search") drawSearchPanels(summary);
  else drawResultPanels(summary);

  $("play-btn").textContent = timer ? "❚❚" : "▶";
  $("play-btn").setAttribute("aria-label", timer ? "Пауза" : "Пусни");
  $("speed-select").value = view.speed;

  const hasRoutes = mode === "result" && result.routes.length > 0;
  $("show-all-btn").disabled = !hasRoutes;
  $("show-all-btn").classList.toggle("active", hasRoutes && showAll);
  $("optimal-btn").disabled = !hasRoutes || result.optimalIndex === null;
  $("start-btn").lastChild.textContent = mode === "search" ? " Отначало" : " Изследвай";
};

// ---------- Анимации ----------

const stopTimer = () => {
  clearInterval(timer);
  timer = null;
};

// Търсенето „на живо“: на всеки тик генераторът прави следващите стъпки.
const playSearch = () => {
  stopTimer();
  timer = setInterval(() => {
    const search = nextFrame(view.search, eventAt);
    view = { ...view, search };
    if (searchFinished()) finishSearch();
    else draw();
  }, SPEEDS[view.speed]);
  draw();
};

// Търсенето свърши: чак сега има всички маршрути -> избираме оптималния,
// смятаме статистиката и героят тръгва по оптималния маршрут.
const finishSearch = () => {
  stopTimer();
  runToEnd();
  const routes = live.result ? live.result.routes : [];
  const { grid, energy } = view.level;
  // статистиката (и времето) – от отделно изпълнение без анимацията
  const { stats } = run(grid, { energy });
  const optimal = optimize(routes);
  const optimalIndex = optimal.route === null ? null : routes.indexOf(optimal.route);
  setView({
    mode: "result",
    search: searchAt(live.events, live.events.length),
    result: { routes, stats, optimal, optimalIndex, heat: heatOf(routes) },
    selected: optimalIndex,
    step: 0,
    showAll: false,
  });
  if (optimalIndex !== null) playRoute();
};

// Героят тръгва по избрания маршрут стъпка по стъпка.
const playRoute = () => {
  const route = currentRoute();
  if (!route) return;
  stopTimer();
  if (view.step >= lastStep(route)) view = { ...view, step: 0 };
  timer = setInterval(() => {
    const r = currentRoute();
    if (!r || view.step >= lastStep(r)) {
      stopTimer();
      draw();
      return;
    }
    setView({ step: view.step + 1 });
  }, ROUTE_STEP_MS);
  draw();
};

// ---------- Действия ----------

// Започва НОВО търсене. Нищо не е изчислено предварително: генераторът тръгва
// от старта и прави следващата стъпка едва когато анимацията я поиска.
const explore = () => {
  stopTimer();
  const { grid, energy } = view.level;
  live = newLive(startSearch(grid, { energy }));
  view = {
    ...view,
    mode: "search",
    result: null,
    search: initialSearch(),
    selected: null,
    step: 0,
    showAll: false,
  };
  playSearch();
};

const selectRoute = (index) => {
  stopTimer();
  setView({ mode: "result", selected: index, step: lastStep(view.result.routes[index]), showAll: false });
};

const togglePlay = () => {
  if (timer) {
    stopTimer();
    draw();
  } else if (view.mode === "search") playSearch();
  else playRoute();
};

// ---------- Събития ----------

const clickRoute = (event) => {
  if (view.mode !== "result") return; // по време на търсенето маршрутите още се събират
  const button = event.target.closest("[data-route]");
  if (button) selectRoute(Number(button.dataset.route));
};

const hoverCell = (event) => {
  if (!geometry) return;
  const rect = $("board").getBoundingClientRect();
  // ако CSS е смалил канваса (тесен екран), връщаме мишката към координатите на рисунката
  const x = ((event.clientX - rect.left) * geometry.width) / rect.width;
  const y = ((event.clientY - rect.top) * geometry.height) / rect.height;
  const cell = geometry.cellAt(x, y);
  const tooltip = $("tooltip");
  const same = cell && view.hover && cell.row === view.hover.row && cell.col === view.hover.col;

  if (cell) {
    const wrap = $("board-wrap").getBoundingClientRect();
    tooltip.hidden = false;
    tooltip.textContent = `${cellTitle(view.level.grid[cell.row][cell.col])} (${cell.row},${cell.col})`;
    tooltip.style.left = `${event.clientX - wrap.left}px`;
    tooltip.style.top = `${event.clientY - wrap.top}px`;
  } else {
    tooltip.hidden = true;
  }
  // при посочване прерисуваме само картата
  if (!same && (cell || view.hover)) {
    view = { ...view, hover: cell };
    drawMap();
  }
};

const drawLegend = () => {
  $("legend").innerHTML = renderLegend();
  const dpr = window.devicePixelRatio || 1;
  document.querySelectorAll("#legend canvas").forEach((canvas) => {
    const g = boardGeometry([[canvas.dataset.symbol]], 64);
    canvas.width = Math.round(g.width * dpr);
    canvas.height = Math.round(g.height * dpr);
    canvas.style.width = `${g.width}px`;
    canvas.style.height = `${g.height}px`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTile(ctx, canvas.dataset.symbol, sprites, g);
  });
};

LEVELS.forEach((level, i) => {
  $("level-select").add(new Option(level.name, String(i)));
});

const settings = () => ({ speed: view.speed });

$("level-select").addEventListener("change", (event) => {
  stopTimer();
  live = null;
  setView(freshView(LEVELS[Number(event.target.value)], settings()));
});
$("start-btn").addEventListener("click", explore);
$("show-all-btn").addEventListener("click", () => {
  stopTimer();
  setView({ showAll: !view.showAll });
});
$("optimal-btn").addEventListener("click", () => {
  if (view.result?.optimalIndex !== null) selectRoute(view.result.optimalIndex);
});
$("play-btn").addEventListener("click", togglePlay);
$("skip-btn").addEventListener("click", () => {
  if (view.mode === "search") finishSearch();
});
$("speed-select").addEventListener("change", (event) => {
  const running = timer !== null && view.mode === "search";
  view = { ...view, speed: event.target.value };
  if (running) playSearch();
  else draw();
});
$("step-slider").addEventListener("input", (event) => {
  stopTimer();
  const value = Number(event.target.value);
  if (view.mode !== "search") {
    setView({ step: value });
    return;
  }
  view = { ...view, search: searchAt(live.events, value) };
  if (searchFinished()) finishSearch();
  else draw();
});
$("routes-content").addEventListener("click", clickRoute);
$("board").addEventListener("mousemove", hoverCell);
$("board").addEventListener("mouseleave", () => {
  $("tooltip").hidden = true;
  view = { ...view, hover: null };
  drawMap();
});
// При промяна на мащаба (Ctrl +/-) devicePixelRatio се сменя -> прерисуваме и легендата.
let lastDpr = window.devicePixelRatio || 1;
window.addEventListener("resize", () => {
  const dpr = window.devicePixelRatio || 1;
  if (dpr !== lastDpr && Object.keys(sprites).length > 0) drawLegend();
  lastDpr = dpr;
  if (!$("screen-game").hidden) draw();
});

// ---------- Старт: зареждане -> меню -> подземието ----------

// Избраната от менюто карта: показваме подземието; търсенето тръгва чак с бутона „Изследвай“.
const startLevel = (index) => {
  stopTimer();
  live = null;
  showScreen("screen-game");
  $("level-select").value = String(index);
  view = freshView(LEVELS[index], settings());
  window.scrollTo(0, 0);
  drawLegend();
  draw();
};

const boot = async () => {
  const startedAt = performance.now();
  const loading = loadSprites(setLoadingProgress, ["assets/screens/menu.png"]);
  sprites = await finishLoading(loading, startedAt);
  $("loading").hidden = true;
  const menu = createMenu(LEVELS, sprites, startLevel);
  $("menu-btn").addEventListener("click", () => {
    stopTimer();
    draw();
    menu.open(LEVELS.indexOf(view.level));
  });
  menu.open(0);
};

boot();
