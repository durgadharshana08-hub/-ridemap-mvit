import { normName } from './geo.js';
import {
  allStopNames,
  busMatchesLocation,
  findBusByNumber,
  isBusAvailable,
  hasStopCoords,
  nearestStopIndex,
} from './format.js';

export { allStopNames, busMatchesLocation, findBusByNumber, isBusAvailable, hasStopCoords, nearestStopIndex };

// Loose normalisation used for list search (keeps digits meaningful).
export function normNameLoose(s) {
  return normName(String(s || '').replace(/[()]/g, ' '));
}
