/**
 * /interface bridge filter (v0.28): 2. rétegű szűrés a bridge-en, a forrás-MAC és a bejövő port szerint.
 * forward: portról portra menő keret; input: a switch processzorának szóló keret. Az első illő szabály dönt.
 */

/** Illik-e a MAC-cím a „[!]cím/maszk” feltételre (cim, maszk: 12 hexa számjegy). */
function macIllik(f, mac) {
  let egyezik = true;
  for (let i = 0; i < 12; i++) {
    const m = parseInt(f.maszk[i], 16);
    if ((parseInt(mac[i], 16) & m) !== (parseInt(f.mac[i], 16) & m)) egyezik = false;
  }
  return f.neg ? !egyezik : egyezik;
}

/** Átmehet-e a keret? A találó szabály számlálója nő. */
export function hidSzuroAtenged(sw, lanc, bemenet, keret) {
  for (const sz of sw.hidSzurok || []) {
    if (sz.letiltva || sz.lanc !== lanc) continue;
    if (sz.beIf && sz.beIf !== bemenet) continue;
    if (sz.srcMac && !macIllik(sz.srcMac, keret.forrasMac)) continue;
    sz.csomag += 1;
    sz.bajt += 60;
    return sz.muvelet !== 'drop';
  }
  return true;
}
