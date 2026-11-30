// Възпроизвеждане на маршрут: какво е имал играчът след N-тата клетка от пътя?
// Чиста функция – само чете маршрута и подземието. Ползва се от интерфейса,
// за да покаже инвентара и енергията стъпка по стъпка.

import { getCell } from "./dungeon.js";
import { DOORS, TRAP, findPartner, isDoor, isKey, isPortal, stepCost } from "./mechanics.js";

// Махаме САМО едно копие на предмета.
const removeOne = (items, item) => {
  const index = items.indexOf(item);
  return items.filter((_, i) => i !== index);
};

// Какво става при стъпване в клетка (същите правила като applyCell, но върху прост обект).
const applyToSummary = (summary, cell) => {
  const paid = { ...summary, energy: summary.energy - stepCost(cell) };
  if (isKey(cell)) return { ...paid, inventory: [...paid.inventory, cell] };
  if (isDoor(cell)) {
    return {
      ...paid,
      inventory: removeOne(paid.inventory, DOORS[cell]),
      doors: [...paid.doors, cell],
    };
  }
  if (cell === TRAP) return { ...paid, trapSprung: true };
  return paid;
};

// summary = { inventory, doors, energy, trapSprung } след клетка с номер upTo от пътя.
export const replay = (dungeon, path, upTo, energy) =>
  path.slice(0, upTo + 1).reduce(
    (summary, position) => {
      // Клетката веднага след влизане в портал е мястото на излизане от телепорта:
      // не е стъпка и не струва нищо.
      if (summary.landingNext) return { ...summary, landingNext: false };

      const cell = getCell(dungeon, position);
      const stepped = applyToSummary(summary, cell);
      const teleports = isPortal(cell) && findPartner(dungeon, position) !== null;
      return { ...stepped, landingNext: teleports };
    },
    { inventory: [], doors: [], energy, trapSprung: false, landingNext: false }
  );
