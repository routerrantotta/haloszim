/**
 * Útvonal-figyelés: Cisco IP SLA + track, MikroTik check-gateway=ping.
 *
 * Mindkettő ugyanazt csinálja: a router időnként megpingel egy címet, és ha nem jön válasz,
 * a hozzá kötött statikus útvonal kikerül a routing táblából (a tartalék a helyére lép).
 *   r.slak[n]    = { cel, forras, gyakorisag (mp), idozitett, elerheto, siker, hiba }
 *   r.trackek[n] = { tipus: 'sla', sla: n }
 *   r.statikus[] = { …, ad, track, figyeles: 'ping' }  (figyeles: MikroTik, a gateway-t figyeli)
 */

import { routerPing } from './router.js';
import { ospfValtozott } from './ospf.js';
import { eigrpValtozott } from './eigrp.js';
import { ripValtozott } from './rip.js';

/** RouterOS: a check-gateway ennyi mp-enként próbál, és ennyi elmaradt válasz után ejti az útvonalat. */
export const MT_FIGYELES_MP = 10;
export const MT_FIGYELES_HIBA = 2;

const indult = new WeakSet();

function utValtozott(h, r) {
  if (r.rip || r.ripng && Object.keys(r.ripng).length) ripValtozott(r);
  if (r.ospf || r.ospf6) ospfValtozott(r);
  if (r.eigrp || r.eigrp6) eigrpValtozott(r);
  h.esemeny({ tipus: 'allapot' });
}

function slaLep(h, r, s) {
  if (!s.idozitett || s.fut || h.ora.ido < s.kovetkezoIdo) return;
  s.fut = true;
  s.kovetkezoIdo = h.ora.ido + s.gyakorisag * 1000;
  routerPing(h, r, s.cel, (v) => {
    s.fut = false;
    let jo = v.fajta === 'valasz';
    if (jo) s.siker++;
    else s.hiba++;
    // Juniper RPM: csak „successive-loss” egymás utáni veszteség után számít hibásnak.
    if (s.tures) {
      s.sorban = jo ? 0 : (s.sorban || 0) + 1;
      if (!jo && s.sorban < s.tures) return;
    }
    if (s.elerheto !== jo) {
      s.elerheto = jo;
      s.valtozas = h.ora.ido;
      utValtozott(h, r);
    }
  }, { forras: s.forras || null, varakozas: 2000 });
}

function mtLep(h, r) {
  const figyelt = new Set((r.statikus || []).filter((s) => s.figyeles === 'ping' && s.kovetkezo).map((s) => s.kovetkezo));
  if (!figyelt.size) return;
  if (!r.gwAllapot) r.gwAllapot = {};
  for (const cim of figyelt) {
    const a = r.gwAllapot[cim] || (r.gwAllapot[cim] = { hibak: 0, le: false, kovetkezoIdo: h.ora.ido, fut: false });
    if (a.fut || h.ora.ido < a.kovetkezoIdo) continue;
    a.fut = true;
    a.kovetkezoIdo = h.ora.ido + MT_FIGYELES_MP * 1000;
    routerPing(h, r, cim, (v) => {
      a.fut = false;
      const le = a.le;
      if (v.fajta === 'valasz') {
        a.hibak = 0;
        a.le = false;
      } else if (++a.hibak >= MT_FIGYELES_HIBA) a.le = true;
      if (le !== a.le) utValtozott(h, r);
    }, { varakozas: 2000 });
  }
}

/** Elindítja a figyelést a hálózaton (többször is hívható, csak egyszer indul). */
export function utFigyeloIndit(h) {
  if (!h || indult.has(h)) return;
  indult.add(h);
  const lep = () => {
    for (const r of h.eszkozok) {
      if (r.tipus !== 'router') continue;
      for (const s of Object.values(r.slak || {})) slaLep(h, r, s);
      mtLep(h, r);
    }
    h.ora.utemez(1000, lep);
  };
  h.ora.utemez(1000, lep);
}
