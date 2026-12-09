import type { MapKit } from './builder.js';
import { populateJungleMovers } from './jungle-animated.js';
import { populateJungleBreakables } from './jungle-breakable-layout.js';

/** Populates animated grapple targets and breakable props in the jungle map. */
export function populateJungleDetails(kit: MapKit) {
  populateJungleMovers(kit);
  populateJungleBreakables(kit);
}
