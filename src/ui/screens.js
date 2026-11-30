// Екрани преди играта: зареждане -> избор на карта -> подземието.
//
// Фоновете (assets/screens/*.png) са готови картинки. Върху тях в същите позиции
// (в проценти от картинката) стоят истинските елементи: лентата за зареждане,
// картите с реален преглед на всяко подземие и бутонът „Започни“.

import { findSymbol, START } from "../core/dungeon.js";
import { boardGeometry, drawBoard } from "./board.js";

const $ = (id) => document.getElementById(id);

// Трудност: брой черепи (от 3) – по реда на подземията.
const DIFFICULTY = [1, 2, 3];

// Минимално време на екрана за зареждане, за да не „мигне“ при бърза връзка.
const MIN_LOADING_MS = 1400;

// ---------- Зареждане ----------

let shownProgress = 0;

export const setLoadingProgress = (ready, total) => {
  const percent = total === 0 ? 100 : Math.round((100 * ready) / total);
  shownProgress = Math.max(shownProgress, percent);
  $("loading-fill").style.width = `${shownProgress}%`;
  $("loading-stage").setAttribute("aria-valuenow", String(shownProgress));
};

// Чака и минималното време, и самото зареждане.
export const finishLoading = async (loading, startedAt) => {
  const result = await loading;
  const left = MIN_LOADING_MS - (performance.now() - startedAt);
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
  setLoadingProgress(1, 1);
  await new Promise((resolve) => setTimeout(resolve, 250)); // лентата да се види пълна
  return result;
};

// ---------- Смяна на екраните ----------

const SCREENS = ["screen-loading", "screen-menu", "screen-game"];

export const showScreen = (id) => {
  SCREENS.forEach((screen) => {
    $(screen).hidden = screen !== id;
  });
};

// ---------- Меню за избор на карта ----------

const skulls = (count) =>
  [0, 1, 2].map((i) => `<span class="skull ${i < count ? "on" : ""}">💀</span>`).join("");

const cardHtml = (level, i) => `
  <button type="button" class="menu-card" data-index="${i}" role="radio" aria-checked="false"
          aria-label="${level.name}. Трудност ${DIFFICULTY[i] ?? 1} от 3. ${level.description}">
    <span class="menu-card-name">${level.name}</span>
    <canvas class="menu-preview" data-index="${i}"></canvas>
    <span class="menu-card-info">
      <span class="skulls" aria-hidden="true">${skulls(DIFFICULTY[i] ?? 1)}</span>
      <span class="menu-energy">⚡ ${level.energy}</span>
    </span>
  </button>`;

// Преглед на подземието: картата и героят на старта.
const drawPreview = (canvas, level, sprites) => {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  const geometry = boardGeometry(level.grid, width, height);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  // центрираме картата в канваса
  ctx.setTransform(dpr, 0, 0, dpr, ((width - geometry.width) / 2) * dpr, ((height - geometry.height) / 2) * dpr);
  const start = findSymbol(level.grid, START);
  drawBoard(ctx, level.grid, geometry, sprites, {
    route: start ? { path: [start] } : null,
    step: 0,
    summary: null,
    heat: null,
    total: 0,
    hover: null,
    // „празно“ търсене: героят стои на старта, без номера на стъпки
    search: { dead: {}, routeCells: {}, flashes: [] },
  });
};

// Създава менюто. onStart(индекс) се вика при „Започни“.
export const createMenu = (levels, sprites, onStart) => {
  let selected = 0;

  $("menu-cards").innerHTML = levels.slice(0, 3).map(cardHtml).join("");
  $("menu-dots").innerHTML = levels
    .slice(0, 3)
    .map((_, i) => `<button type="button" class="menu-dot" data-index="${i}" aria-label="Карта ${i + 1}"></button>`)
    .join("");

  const cards = [...document.querySelectorAll(".menu-card")];
  const dots = [...document.querySelectorAll(".menu-dot")];

  const select = (index) => {
    selected = (index + cards.length) % cards.length;
    cards.forEach((card, i) => {
      card.classList.toggle("selected", i === selected);
      card.setAttribute("aria-checked", String(i === selected));
      card.tabIndex = i === selected ? 0 : -1;
    });
    dots.forEach((dot, i) => dot.classList.toggle("active", i === selected));
    $("menu-level-info").textContent = levels[selected].description;
  };

  const drawPreviews = () =>
    document.querySelectorAll(".menu-preview").forEach((canvas) => {
      drawPreview(canvas, levels[Number(canvas.dataset.index)], sprites);
    });

  const start = () => onStart(selected);

  cards.forEach((card, i) => {
    card.addEventListener("click", () => select(i));
    card.addEventListener("dblclick", start);
  });
  dots.forEach((dot, i) => dot.addEventListener("click", () => select(i)));
  $("menu-prev").addEventListener("click", () => select(selected - 1));
  $("menu-next").addEventListener("click", () => select(selected + 1));
  $("menu-start").addEventListener("click", start);

  // клавиатура: стрелки сменят картата, Enter започва
  $("screen-menu").addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") select(selected - 1);
    else if (event.key === "ArrowRight") select(selected + 1);
    else if (event.key === "Enter" && event.target.closest(".menu-card")) start();
    else return;
    event.preventDefault();
    cards[selected].focus({ preventScroll: true });
  });

  window.addEventListener("resize", () => {
    if (!$("screen-menu").hidden) drawPreviews();
  });

  select(0);
  return {
    // показва менюто (при връщане от играта – с последно избраната карта)
    open: (index = selected) => {
      showScreen("screen-menu");
      select(index);
      drawPreviews();
      cards[selected].focus({ preventScroll: true });
    },
  };
};
