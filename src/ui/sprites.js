// Зареждане на спрайтовете (assets/sprites, нарязани от tools/slice_assets.py).
//
// Всички спрайтове са нарисувани за плочка с ширина SOURCE_TILE_W пиксела;
// при рисуване се мащабират спрямо реалната ширина на плочката.

export const SOURCE_TILE_W = 203;
// Дебелина на каменната плоча под горната страна на пода (в пиксели на източника).
export const SOURCE_SLAB = 10;

const NAMES = [
  "floor1", "floor2", "floor3", "mud", "trap_off", "trap_on", "start", "exit",
  "key_K", "key_r", "key_g", "door_D", "door_R", "door_G",
  "gate_open", "gate_closed", "portal1", "portal2", "portal3",
  "hero_ne", "hero_nw", "hero_se", "hero_sw",
];

// По избор: истински блок за стена (assets/sprites/wall_block.png). Зарежда се само ако
// е записан в sprites.json; иначе стената се рисува с код (без грешка 404 в конзолата).
const OPTIONAL = ["wall_block"];

const listedSprites = async () => {
  try {
    const response = await fetch("assets/sprites/sprites.json");
    return response.ok ? Object.keys(await response.json()) : [];
  } catch {
    return [];
  }
};

const loadImage = (src) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

export const spriteUrl = (name) => `assets/sprites/${name}.png`;
export const iconUrl = (name) => `assets/icons/${name}.png`;

// Връща { име: Image } само за успешно заредените файлове.
// onProgress(готови, общо) се вика след всяка картинка (за екрана за зареждане).
// extra – други картинки, които да се заредят заедно (напр. фонът на менюто).
export const loadSprites = async (onProgress = () => {}, extra = []) => {
  const listed = await listedSprites();
  const names = [...NAMES, ...OPTIONAL.filter((name) => listed.includes(name))];
  const total = names.length + extra.length;
  let ready = 0;
  const track = (promise) =>
    promise.then((img) => {
      ready += 1;
      onProgress(ready, total);
      return img;
    });
  const [images] = await Promise.all([
    Promise.all(names.map((name) => track(loadImage(spriteUrl(name))))),
    Promise.all(extra.map((src) => track(loadImage(src)))),
  ]);
  const missing = NAMES.filter((_, i) => images[i] === null);
  if (missing.length > 0) console.warn("Липсващи спрайтове:", missing.join(", "));
  return Object.fromEntries(
    names.flatMap((name, i) => (images[i] === null ? [] : [[name, images[i]]]))
  );
};
