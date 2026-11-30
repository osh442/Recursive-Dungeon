// Рисуване на подземието в 2.5D върху <canvas>.
// Само показва – получава подземието, избрания маршрут и докъде е стигнал играчът.
//
// Ред на рисуване (за правилна дълбочина):
//   1. подът на всички проходими клетки;
//   2. върху пода: топлинна карта, линията на маршрута, посочената клетка;
//   3. по диагонали отзад напред: номер на стъпката, стени, врати, портали, ключове,
//      изход и героят – така стена отпред закрива всичко зад нея;
//   4. най-отгоре: дъгите на телепортите (те са „във въздуха“).

import { isDoor, isKey, isPortal } from "../core/mechanics.js";
import { positionKey } from "../core/stats.js";
import { facingAt, makeIso } from "./iso.js";
import { routeSteps } from "./route-steps.js";
import { SOURCE_SLAB, SOURCE_TILE_W } from "./sprites.js";

const COLORS = {
  route: "#5fe08a",
  routeGlow: "rgba(95, 224, 138, 0.8)",
  ahead: "rgba(95, 224, 138, 0.35)",
  teleport: "#b98cff",
  heat: "224, 165, 38",
  hover: "rgba(255, 236, 190, 0.9)",
  dead: "rgba(217, 83, 79, 0.42)", // задънен клон (търсачът се е върнал оттук)
  found: "rgba(232, 178, 58, 0.38)", // част от намерен маршрут
  flash: "#ff5a52",
};

const WALL_HEIGHT = 0.26; // височина на стената спрямо ширината на плочката

// ---------- Какво стои във всяка клетка ----------

// Номер на портала -> един от трите вида портали (по реда, в който цифрите се срещат).
const portalVariants = (grid) => {
  const digits = [...new Set(grid.flat().filter(isPortal))];
  return Object.fromEntries(digits.map((d, i) => [d, `portal${(i % 3) + 1}`]));
};

const floorVariant = (row, col) => `floor${((row * 7 + col * 13) % 3) + 1}`;

// Подът под клетката (или null за стена).
const groundOf = (symbol, row, col, world) => {
  if (symbol === "#") return null;
  if (symbol === "~") return "mud";
  if (symbol === "S") return "start";
  if (symbol === "T") return world.trapSprung ? "trap_on" : "trap_off";
  return floorVariant(row, col);
};

// Обектът върху клетката: { name, kind, alpha } или null.
const objectOf = (symbol, key, world) => {
  if (symbol === "#") return { name: "wall", kind: "wall" };
  if (symbol === "E") return { name: "exit", kind: "base" };
  if (symbol === "x") return { name: world.trapSprung ? "gate_closed" : "gate_open", kind: "arch" };
  if (isPortal(symbol)) return { name: world.portals[symbol], kind: "arch" };
  if (isDoor(symbol)) {
    // вратата, през която героят вече е минал, е отворена -> полупрозрачна
    return { name: `door_${symbol}`, kind: "arch", alpha: world.passed.has(key) ? 0.3 : 1 };
  }
  if (isKey(symbol)) {
    // взетият ключ изчезва от пода
    return world.passed.has(key) ? null : { name: `key_${symbol}`, kind: "item" };
  }
  return null;
};

// ---------- Рисуване на отделни неща ----------

const drawSprite = (ctx, img, cx, bottom, scale, alpha = 1) => {
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, cx - w / 2, bottom - h, w, h);
  ctx.globalAlpha = 1;
};

const pathOf = (ctx, points) => {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
};

// Временна стена, докато няма истински спрайт: каменен блок от две стени и горна страна.
const drawWallBlock = (ctx, iso, center, sprites, scale, alpha = 1) => {
  if (sprites.wall_block) {
    drawSprite(ctx, sprites.wall_block, center.x, center.y + iso.halfH + SOURCE_SLAB * scale, scale, alpha);
    return;
  }
  ctx.globalAlpha = alpha;
  const h = iso.tileW * WALL_HEIGHT;
  const [top, right, bottom, left] = iso.diamond(center);
  const up = (p) => ({ x: p.x, y: p.y - h });

  // лява и дясна стена
  const leftFace = [up(left), up(bottom), bottom, left];
  const rightFace = [up(bottom), up(right), right, bottom];
  const faces = [
    [leftFace, "#4a3e34", "#2e261f"],
    [rightFace, "#3a3029", "#221c17"],
  ];
  faces.forEach(([face, light, dark]) => {
    const g = ctx.createLinearGradient(0, face[0].y, 0, face[2].y);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    pathOf(ctx, face);
    ctx.fill();
  });

  // фуги между камъните
  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.lineWidth = Math.max(1, iso.tileW / 120);
  [1 / 3, 2 / 3].forEach((t) => {
    ctx.beginPath();
    ctx.moveTo(left.x, left.y - h * t);
    ctx.lineTo(bottom.x, bottom.y - h * t);
    ctx.lineTo(right.x, right.y - h * t);
    ctx.stroke();
  });
  [[left, bottom], [bottom, right]].forEach(([a, b], side) =>
    [0.25, 0.5, 0.75].forEach((t, i) => {
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const band = (i + side) % 3; // разместени фуги като при зидария
      ctx.beginPath();
      ctx.moveTo(x, y - h * (band / 3));
      ctx.lineTo(x, y - h * ((band + 1) / 3));
      ctx.stroke();
    })
  );

  // горната страна: каменна плоча от пода, повдигната на височината на стената
  const topImg = sprites.floor2;
  if (topImg) {
    drawSprite(ctx, topImg, center.x, center.y - h + iso.halfH + SOURCE_SLAB * scale, scale, alpha);
    ctx.globalAlpha = alpha;
  } else {
    ctx.fillStyle = "#5a4c40";
    pathOf(ctx, [up(top), up(right), up(bottom), up(left)]);
    ctx.fill();
  }
  // тъмен ръб отгоре, за да се чете като блок
  ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
  pathOf(ctx, [up(top), up(right), up(bottom), up(left)]);
  ctx.stroke();
  ctx.globalAlpha = 1;
};

const fillDiamond = (ctx, iso, center, color, shrink = 1) => {
  const pts = iso.diamond(center).map((p) => ({
    x: center.x + (p.x - center.x) * shrink,
    y: center.y + (p.y - center.y) * shrink,
  }));
  ctx.fillStyle = color;
  pathOf(ctx, pts);
  ctx.fill();
};

const strokeDiamond = (ctx, iso, center, color, width, dash = []) => {
  ctx.lineCap = "butt";
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  pathOf(ctx, iso.diamond(center).map((p) => ({
    x: center.x + (p.x - center.x) * 0.9,
    y: center.y + (p.y - center.y) * 0.9,
  })));
  ctx.stroke();
  ctx.setLineDash([]);
};

const routeWidth = (iso) => Math.max(3, iso.tileW / 16);

// Линията на маршрута по пода: плътна до текущата позиция, прозрачна след нея.
// Телепортите се рисуват отделно (drawTeleports), над стените.
const drawRoute = (ctx, iso, route, step, at, landing) => {
  const points = route.path.map(at);
  const lw = routeWidth(iso);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  route.path.slice(1).forEach((_, i) => {
    if (landing[i + 1]) return; // телепорт – не е линия по пода
    const a = points[i];
    const b = points[i + 1];
    const done = i + 1 <= step;
    ctx.strokeStyle = done ? COLORS.route : COLORS.ahead;
    ctx.lineWidth = done ? lw : lw * 0.6;
    ctx.shadowColor = COLORS.routeGlow;
    ctx.shadowBlur = done ? lw * 2 : 0;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  });
  ctx.shadowBlur = 0;

  // точки в центровете на клетките
  points.forEach((p, i) => {
    ctx.fillStyle = i <= step ? COLORS.route : COLORS.ahead;
    ctx.beginPath();
    ctx.arc(p.x, p.y, lw * 0.9, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
};

// Телепорт: пунктирна лилава дъга във въздуха – рисува се най-отгоре.
const drawTeleports = (ctx, iso, route, step, at, landing) => {
  const lw = routeWidth(iso);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = COLORS.teleport;
  ctx.lineWidth = lw * 0.6;
  ctx.setLineDash([lw, lw * 1.2]);
  landing.forEach((isLanding, i) => {
    if (!isLanding) return;
    const a = at(route.path[i - 1]);
    const b = at(route.path[i]);
    ctx.globalAlpha = i <= step ? 1 : 0.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2, Math.min(a.y, b.y) - iso.tileW, b.x, b.y);
    ctx.stroke();
  });
  ctx.restore();
};

// Номер на стъпката в една клетка. Рисува се заедно с клетката (слой 3),
// за да го закриват стените пред нея.
const drawStepBadge = (ctx, iso, center, number) => {
  const size = Math.max(10, iso.tileW / 7);
  const x = center.x - iso.halfW * 0.45;
  const y = center.y;
  ctx.save();
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(10, 14, 10, 0.75)";
  ctx.beginPath();
  ctx.arc(x, y, size * 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#dfffe6";
  ctx.fillText(String(number), x, y + 1);
  ctx.restore();
};

// Номерата за всяка клетка: първото минаване, без изходите от портал (те не са стъпки).
const badgesOf = (route, step, steps) =>
  route.path.reduce((badges, position, i) => {
    const key = positionKey(position);
    if (i > step || steps.landing[i] || key in badges) return badges;
    return { ...badges, [key]: steps.stepNo[i] };
  }, {});

// Червен кръст там, където търсачът току-що се е ударил (стена, врата, портичка...).
const drawFlash = (ctx, iso, center, raised) => {
  const r = iso.halfH * 0.32;
  const y = center.y - raised;
  ctx.save();
  ctx.strokeStyle = COLORS.flash;
  ctx.lineWidth = Math.max(2, iso.tileW / 22);
  ctx.lineCap = "round";
  ctx.shadowColor = COLORS.flash;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(center.x - r, y - r);
  ctx.lineTo(center.x + r, y + r);
  ctx.moveTo(center.x + r, y - r);
  ctx.lineTo(center.x - r, y + r);
  ctx.stroke();
  ctx.restore();
};

// ---------- Цялата карта ----------

// Размер на плочката, така че картата да се събере в зададената ширина.
// Височината: (rows + cols) / 4 плочки за ромбовете + около 1.4 плочки за високите обекти.
export const fitTile = (grid, maxWidth, maxHeight = Infinity) => {
  const span = grid.length + grid[0].length;
  const byWidth = (2 * maxWidth) / span;
  const byHeight = maxHeight / (span / 4 + 1.4);
  return Math.max(20, Math.min(150, Math.floor(Math.min(byWidth, byHeight))));
};

// Подготвя геометрията за дадена ширина. Връща всичко, което трябва и за рисуване,
// и за разпознаване на клетката под мишката.
export const boardGeometry = (grid, maxWidth, maxHeight) => {
  const iso = makeIso(fitTile(grid, maxWidth, maxHeight));
  const headroom = iso.tileW * 1.15;
  const { width, height, origin } = iso.layout(grid.length, grid[0].length, headroom);
  const at = (position) => {
    const p = iso.toScreen(position);
    return { x: p.x + origin.x, y: p.y + origin.y };
  };
  const wallHeight = iso.tileW * WALL_HEIGHT;
  const cellAt = (x, y) => {
    // Повдигнатата горна страна на стена закрива пода зад нея -> първо проверяваме нея.
    const raised = iso.fromScreen({ x: x - origin.x, y: y - origin.y + wallHeight });
    if (grid[raised.row]?.[raised.col] === "#") return raised;
    const cell = iso.fromScreen({ x: x - origin.x, y: y - origin.y });
    const inside = grid[cell.row]?.[cell.col] !== undefined;
    return inside ? cell : null;
  };
  return { iso, width, height: height + iso.halfH, at, cellAt };
};

// options = { route, step, summary, heat, total, hover, search }
//   search (по избор) – търсенето „на живо“: { dead, routeCells, flashes }
//   (виж search.js). Тогава route е текущият клон, а номерата на стъпките не се рисуват.
export const drawBoard = (ctx, grid, geometry, sprites, options) => {
  const { iso, at } = geometry;
  const { route, step, summary, heat, total, hover, search = null } = options;
  const scale = iso.tileW / SOURCE_TILE_W;

  // Клетки, през които героят вече е минал (до текущата стъпка).
  const passed = new Set(route ? route.path.slice(0, step + 1).map(positionKey) : []);
  const world = {
    trapSprung: summary ? summary.trapSprung : false,
    portals: portalVariants(grid),
    passed,
  };

  const steps = route ? routeSteps(grid, route.path) : null;
  const badges = route && !search ? badgesOf(route, step, steps) : {};

  const cells = grid
    .flatMap((line, row) => line.map((symbol, col) => ({ row, col, symbol, key: `${row},${col}` })))
    .sort((a, b) => a.row + a.col - (b.row + b.col) || a.row - b.row);

  // 1. под (леко увеличен, за да няма фуги между плочките)
  cells.forEach(({ row, col, symbol }) => {
    const ground = groundOf(symbol, row, col, world);
    const img = ground && sprites[ground];
    if (!img) return;
    const c = at({ row, col });
    drawSprite(ctx, img, c.x, c.y + iso.halfH + SOURCE_SLAB * scale, scale * 1.025);
  });

  // 2. върху пода
  if (heat) {
    cells.forEach(({ row, col, key }) => {
      if (!heat[key]) return;
      const alpha = (0.15 + (0.6 * heat[key]) / total).toFixed(2);
      fillDiamond(ctx, iso, at({ row, col }), `rgba(${COLORS.heat}, ${alpha})`, 0.92);
    });
  }
  if (search) {
    const tint = (set, color) =>
      cells.forEach(({ row, col, key }) => {
        if (set[key]) fillDiamond(ctx, iso, at({ row, col }), color, 0.9);
      });
    // клетка от намерен маршрут не се оцветява като задънена, дори ако някой друг клон
    // през нея е бил задънен
    const deadOnly = Object.fromEntries(
      Object.keys(search.dead).filter((key) => !search.routeCells[key]).map((key) => [key, true])
    );
    tint(deadOnly, COLORS.dead);
    tint(search.routeCells, COLORS.found);
  }
  if (route) {
    route.path.forEach((position, i) => {
      if (i <= step) fillDiamond(ctx, iso, at(position), "rgba(95, 224, 138, 0.16)", 0.9);
    });
    drawRoute(ctx, iso, route, step, at, steps.landing);
  }
  if (hover) strokeDiamond(ctx, iso, at(hover), COLORS.hover, 2, [6, 4]);

  // 3. обекти и героят, отзад напред
  const heroAt = route ? positionKey(route.path[step]) : null;
  const hero = route ? route.path[step] : null;
  // стените точно пред героя стават полупрозрачни, за да не го закриват
  const inFront = (row, col) =>
    hero !== null &&
    row >= hero.row && col >= hero.col &&
    row + col > hero.row + hero.col && row + col <= hero.row + hero.col + 2;
  cells.forEach(({ row, col, symbol, key }) => {
    const c = at({ row, col });
    if (key in badges) drawStepBadge(ctx, iso, c, badges[key]);
    const object = objectOf(symbol, key, world);
    if (object?.kind === "wall") drawWallBlock(ctx, iso, c, sprites, scale, inFront(row, col) ? 0.45 : 1);
    else if (object && sprites[object.name]) {
      const img = sprites[object.name];
      if (object.kind === "base") {
        drawSprite(ctx, img, c.x, c.y + iso.halfH + SOURCE_SLAB * scale, scale);
      } else if (object.kind === "arch") {
        drawSprite(ctx, img, c.x, c.y + iso.halfH * 0.55, scale * 0.92, object.alpha ?? 1);
      } else {
        // ключ: по-малък, леко "виси" над пода
        drawSprite(ctx, img, c.x, c.y + iso.halfH * 0.3, scale * 0.72);
      }
    }
    if (key === heroAt) {
      const heroImg = sprites[`hero_${facingAt(route.path, step, steps.landing)}`];
      if (heroImg) {
        // сянка под героя
        ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + iso.halfH * 0.25, iso.halfW * 0.32, iso.halfH * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        drawSprite(ctx, heroImg, c.x, c.y + iso.halfH * 0.3, scale * 0.62);
      }
    }
  });

  if (route) drawTeleports(ctx, iso, route, step, at, steps.landing);

  // 4. ударите на търсача (над всичко, върху стената ако е стена)
  if (search) {
    search.flashes.forEach(({ position }) => {
      const symbol = grid[position.row]?.[position.col];
      if (symbol === undefined) return; // извън картата
      const raised = symbol === "#" ? iso.tileW * WALL_HEIGHT : 0;
      drawFlash(ctx, iso, at(position), raised);
    });
  }
};

// Една плочка самостоятелно (за легендата).
export const drawTile = (ctx, symbol, sprites, geometry) =>
  drawBoard(ctx, [[symbol]], geometry, sprites, {
    route: null, step: 0, summary: null, heat: null, total: 0, hover: null,
  });
