/**
 * Melyik menüfa tartozik az eszközhöz: a switché (menuk.js) vagy a routeré (menuk-router.js).
 * Külön fájlban, hogy a két menüfa ne importálja egymást.
 */

import { MENUFA, EXPORT_SORREND, menuUtbol as utbol } from './menuk.js';
import { ROUTER_MENUFA, ROUTER_EXPORT_SORREND } from './menuk-router.js';

/** Az eszköz menüfájának gyökere. */
export function menufa(eszkoz) {
  return eszkoz && eszkoz.tipus === 'router' ? ROUTER_MENUFA : MENUFA;
}

/** Az export szekcióinak sorrendje az eszközön. */
export function exportSorrend(eszkoz) {
  return eszkoz && eszkoz.tipus === 'router' ? ROUTER_EXPORT_SORREND : EXPORT_SORREND;
}

/** Egy menü az útvonala szerint az eszköz menüfájában. */
export function menuUtbol(ut, eszkoz) {
  return utbol(ut, menufa(eszkoz));
}

/** Egy menü gyökere (a főmenü). */
export function gyoker(menu) {
  let m = menu;
  while (m.szulo) m = m.szulo;
  return m;
}
