/**
 * Céltípusok az FHRP-hoz (HSRP, VRRP, GLBP) – gyártófüggetlenek (a MikroTik VRRP-je is a közös magra képződik).
 * Állapot-célok (azonnal eldönthetők):
 *   fhrp        { eszkoz, port, proto: 'hsrp'|'vrrp'|'glbp', csoport, csalad?: 4|6 (VRRP-nél), vip?, vip6?, prio?, preempt?: bool,
 *                 verzio?: 2 (HSRP) | 3 (VRRP), auth?: true|'jelszó', track?: true, csokk?, terheles?: 'round-robin'|'weighted'|'host-dependent' }
 *                 – a csoport be van állítva, és az adott értékek egyeznek
 *   fhrp-szerep { eszkoz, port, proto, csoport, csalad?, szerep: 'vezeto'|'tartalek' }
 *                 – a csoport MOST ebben a szerepben van (vezeto = Active / Master; tartalek = Standby / Backup)
 *   glbp-fwd    { eszkoz, port, csoport, db } – a GLBP-csoportban ennyi működő forwarder van
 *   track-obj   { eszkoz, szam, fajta?: 'vonal'|'ip-routing'|'utvonal', interfesz? } – a Cisco track-objektum megvan
 * Próba:
 *   glbp-terheles { honnan: [PC…], ip } – a gépek pingelik a virtuális címet, és legalább két különböző virtuális MAC-ot kapnak
 */

import { routerPort } from '../modell/router.js';
import { csoportKeres, csaladok, fhrpLeiras } from '../mag/fhrp.js';
import { ipv6Elemez, ipv6Szoveg } from '../mag/ipv6.js';
import { egyPing } from '../mag/vegpont.js';

const PROTO_NEV = { hsrp: 'HSRP', vrrp: 'VRRP', glbp: 'GLBP' };
const ROVID = (n) => n.replace(/^GigabitEthernet/, 'Gi').replace(/^FastEthernet/, 'Fa');

function csalad(c) {
  return c.csalad || (c.vip6 && !c.vip ? 6 : 4);
}

/** A hiányzó csoport leírása: milyen parancs kell hozzá. */
function hianyzik(r, c) {
  const mt = r.gyarto === 'mikrotik';
  const n = PROTO_NEV[c.proto];
  const tipp = mt ? ' (/interface vrrp add …, majd a virtuális cím a vrrp-interfészre)'
    : { hsrp: ` (standby ${c.csoport} ip …)`, vrrp: ` (vrrp ${c.csoport} ip …)`, glbp: ` (glbp ${c.csoport} ip …)` }[c.proto];
  return `${c.eszkoz} ${ROVID(c.port)}: nincs beállítva a(z) ${c.csoport}. ${n}-csoport${tipp}.`;
}

function csoportAdat(f, c) {
  const r = f.eszkoz(c.eszkoz);
  const p = routerPort(r, c.port);
  const g = p ? csoportKeres(p, c.proto, c.csoport, c.proto === 'vrrp' ? csalad(c) : null) : null;
  return { r, p, g };
}

const SZEREP_NEV = { active: 'Active', standby: 'Standby', master: 'Master', backup: 'Backup', init: 'Init', listen: 'Listen', speak: 'Speak' };

export const FHRP_CELOK = {
  fhrp(f, c) {
    const { r, p, g } = csoportAdat(f, c);
    if (!g) return { ok: false, megjegyzes: hianyzik(r, c) };
    const nev = `${c.eszkoz} ${ROVID(c.port)} ${PROTO_NEV[c.proto]} ${c.csoport}`;
    const hibak = [];
    if (c.vip !== undefined && g.vip4 !== c.vip) hibak.push(g.vip4 ? `a virtuális cím most ${g.vip4} (${c.vip} kellene)` : `nincs virtuális IPv4-cím (${c.vip} kellene)`);
    if (c.vip6 !== undefined) {
      const kell = ipv6Szoveg(ipv6Elemez(c.vip6));
      if (!g.vip6.some((x) => x.cim === kell)) hibak.push(`nincs ${c.vip6} virtuális IPv6-cím`);
    }
    if (c.vip6Auto && !g.vip6Auto) hibak.push('hiányzik az IPv6 autoconfig (a virtuális link-local cím)');
    if (c.prio !== undefined && g.prio !== c.prio) hibak.push(`a prioritás most ${g.prio} (${c.prio} kellene)`);
    if (c.preempt !== undefined && g.preempt !== c.preempt) hibak.push(c.preempt ? 'nincs bekapcsolva a preempt (átvétel)' : 'a preempt be van kapcsolva, pedig itt nem kell');
    if (c.verzio !== undefined) {
      const most = c.proto === 'hsrp' ? p.fhrp.hsrpVerzio : (g.v3 || g.csalad === 6 ? 3 : 2);
      if (most !== c.verzio) hibak.push(`a verzió most ${most} (${c.verzio} kellene)`);
    }
    if (c.auth) {
      if (!g.hitelesites) hibak.push('nincs hitelesítés beállítva');
      else if (typeof c.auth === 'string' && g.hitelesites.kulcs !== c.auth) hibak.push('a hitelesítő jelszó nem az előírt');
    }
    if (c.track && !g.track.length) hibak.push('nincs követés (track) beállítva');
    if (c.csokk !== undefined && !g.track.some((t) => t.csokk === c.csokk)) hibak.push(`a követés csökkentése nem ${c.csokk}`);
    if (c.terheles !== undefined && g.terheles !== c.terheles) hibak.push(`a terheléselosztás most ${g.terheles} (${c.terheles} kellene)`);
    if (c.suly !== undefined && g.suly !== c.suly) hibak.push(`a súly most ${g.suly} (${c.suly} kellene)`);
    if (hibak.length) return { ok: false, megjegyzes: `${nev}: ${hibak.join('; ')}.` };
    return { ok: true, megjegyzes: `${nev}: rendben.` };
  },

  'fhrp-szerep'(f, c) {
    const { r, p, g } = csoportAdat(f, c);
    if (!g) return { ok: false, megjegyzes: hianyzik(r, c) };
    const fam = c.csalad || (csaladok(g).includes(4) ? 4 : 6);
    if (!csaladok(g).includes(fam)) return { ok: false, megjegyzes: `${c.eszkoz}: a ${c.csoport}. csoportnak még nincs virtuális IPv${fam}-címe.` };
    const l = fhrpLeiras(r, p, g, fam);
    const vart = c.szerep === 'vezeto' ? ['active', 'master'] : ['standby', 'backup'];
    const nev = `${c.eszkoz} ${ROVID(c.port)} ${PROTO_NEV[c.proto]} ${c.csoport}`;
    if (vart.includes(l.allapot)) return { ok: true, megjegyzes: `${nev}: ${SZEREP_NEV[l.allapot]}.` };
    const kell = c.szerep === 'vezeto' ? (c.proto === 'vrrp' ? 'Master' : 'Active') : (c.proto === 'vrrp' ? 'Backup' : 'Standby');
    if (['init', 'listen', 'speak'].includes(l.allapot)) {
      return { ok: false, megjegyzes: `${nev}: még nem állt össze (állapota: ${SZEREP_NEV[l.allapot]}, ${kell} kellene). A HSRP és a GLBP csoportja fél percig is tarthat – várj egy kicsit, és ellenőrizz újra.` };
    }
    return { ok: false, megjegyzes: `${nev}: most ${SZEREP_NEV[l.allapot]} (${kell} kellene). Ezt a prioritás, a preempt és a követés dönti el.` };
  },

  'glbp-fwd'(f, c) {
    const { r, p, g } = csoportAdat(f, { ...c, proto: 'glbp' });
    if (!g) return { ok: false, megjegyzes: hianyzik(r, { ...c, proto: 'glbp' }) };
    const l = fhrpLeiras(r, p, g, 4);
    const db = l.kiosztas.filter((x) => !x.halott && !x.letiltva).length;
    if (db === c.db) return { ok: true, megjegyzes: `${c.eszkoz}: ${db} működő forwarder.` };
    return { ok: false, megjegyzes: `${c.eszkoz}: ${db} működő forwarder van (${c.db} kellene). Mindkét routeren be kell állítani a GLBP-csoportot, és meg kell várni az összeállását.` };
  },

  'track-obj'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const t = (r.trackek || {})[c.szam];
    if (!t) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${c.szam}. track-objektum (track ${c.szam} …).` };
    if (c.fajta && t.tipus !== c.fajta) return { ok: false, megjegyzes: `${c.eszkoz}: a ${c.szam}. track-objektum típusa nem megfelelő.` };
    if (c.interfesz && t.interfesz !== c.interfesz) return { ok: false, megjegyzes: `${c.eszkoz}: a ${c.szam}. track-objektum nem a ${c.interfesz} interfészt követi.` };
    return { ok: true, megjegyzes: `${c.eszkoz}: track ${c.szam} megvan.` };
  },
};

export const FHRP_PROBA_CELOK = {
  'glbp-terheles'(f, c, kesz) {
    const nevek = c.honnan;
    const macok = [];
    let i = 0;
    const kovetkezo = () => {
      if (i >= nevek.length) {
        const kul = new Set(macok.filter(Boolean));
        const ok = kul.size >= 2;
        return kesz({
          ok,
          megjegyzes: ok ? `A gépek ${kul.size} különböző virtuális MAC-címet kaptak a közös virtuális IP-hez – a terhelés megoszlik.`
            : `A gépek ${kul.size ? 'mind ugyanazt' : 'egyetlen'} virtuális MAC-címet kapták (${[...kul].join(', ') || 'nem érkezett válasz'}). A GLBP-nek több forwarderre kellene osztania őket.`,
        });
      }
      const pc = f.eszkoz(nevek[i++]);
      // Két ping: az első gyakran elvész az ARP-ra várva; az ARP-tábla a válasz után áll be.
      egyPing(f.halozat, pc, c.ip, () => egyPing(f.halozat, pc, c.ip, () => {
        const e = pc.arpTabla && pc.arpTabla[c.ip];
        macok.push(e ? e.mac : null);
        f.halozat.ora.utemez(1, kovetkezo);
      }));
    };
    kovetkezo();
  },
};
