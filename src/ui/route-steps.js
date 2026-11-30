// Кои позиции от пътя са стъпки и кои са излизане от портал.
//
// В пътя телепортът добавя клетката на излизане, но НЕ е стъпка (виж teleportTo
// в state.js). Затова номерът на позицията в пътя не е номерът на стъпката.
// Правилото е същото като в replay.js: клетката веднага след влизане в портал,
// който има двойка, е мястото на излизане.

import { getCell } from "../core/dungeon.js";
import { findPartner, isPortal } from "../core/mechanics.js";

// Връща { landing, stepNo }:
//   landing[i] – true, ако path[i] е мястото на излизане от портал;
//   stepNo[i]  – колко истински стъпки са направени до path[i] включително.
export const routeSteps = (grid, path) =>
  path.reduce(
    (acc, position, i) => {
      const previous = path[i - 1];
      const landing =
        i > 0 &&
        !acc.landing[i - 1] &&
        isPortal(getCell(grid, previous)) &&
        findPartner(grid, previous) !== null;
      const last = i === 0 ? 0 : acc.stepNo[i - 1];
      return {
        landing: [...acc.landing, landing],
        stepNo: [...acc.stepNo, i === 0 || landing ? last : last + 1],
      };
    },
    { landing: [], stepNo: [] }
  );
