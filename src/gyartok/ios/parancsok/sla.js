/**
 * IP SLA (icmp-echo) és a rá épülő követés – a tartalék statikus útvonalakhoz.
 *
 *   ip sla <n>  →  icmp-echo <cím> [source-ip <cím> | source-interface <port>]  →  frequency <mp>
 *   ip sla schedule <n> life forever start-time now
 *   track <n> ip sla <m> reachability
 *   show ip sla statistics
 */
import { SZO } from './alap.js';
import { utFigyeloIndit } from '../../../mag/utfigyelo.js';

const w = (szo, sugo) => ({ szo, sugo });
const szam = (kulcs, min, max, sugo) => ({ param: 'szam', kulcs, min, max, sugo });

const IP = w('ip', 'IP-beállítások');
const SLA = w('sla', 'IP SLA: rendszeres próbamérés (pl. ping)');
const N = szam('n', 1, 1000, 'A mérés (IP SLA művelet) száma');
const ECHO = w('icmp-echo', 'A mérés egy ping a megadott címre');
const CEL = { param: 'ipv4', kulcs: 'cel', sugo: 'A megpingelendő cím' };
const SCHED = [IP, SLA, w('schedule', 'A mérés elindítása'), N, w('life', 'Meddig fusson'), w('forever', 'Örökké'), w('start-time', 'Mikor induljon'), w('now', 'Most')];

const slak = (r) => r.slak || (r.slak = {});

function uj(cel, forras) {
  return { cel, forras, gyakorisag: 60, idozitett: false, elerheto: false, siker: 0, hiba: 0, fut: false, kovetkezoIdo: 0 };
}

function echo(ctx, e, forras) {
  const r = ctx.eszkoz;
  const n = ctx.kontextus.sla;
  const s = slak(r)[n];
  if (s && s.idozitett) {
    ctx.kiir('%IP SLA entry is already scheduled and can not be modified');
    return;
  }
  slak(r)[n] = uj(e.cel, forras);
  ctx.modValt('konfig-sla-echo', { sla: n });
}

export const slaParancsok = [
  {
    modok: ['konfig'],
    szavak: [IP, SLA, N],
    vegrehajt: (ctx, e) => ctx.modValt('konfig-sla', { sla: e.n }),
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, IP, SLA, N],
    vegrehajt(ctx, e) {
      delete slak(ctx.eszkoz)[e.n];
    },
  },
  { modok: ['konfig-sla'], szavak: [ECHO, CEL], vegrehajt: (ctx, e) => echo(ctx, e, null) },
  {
    modok: ['konfig-sla'],
    szavak: [ECHO, CEL, w('source-ip', 'A ping forráscíme'), { param: 'ipv4', kulcs: 'forras', sugo: 'A router saját címe' }],
    vegrehajt: (ctx, e) => echo(ctx, e, e.forras),
  },
  {
    modok: ['konfig-sla'],
    szavak: [ECHO, CEL, w('source-interface', 'A ping ennek az interfésznek a címéről indul'), { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész' }],
    vegrehajt(ctx, e) {
      const p = ctx.eszkoz.portok.find((x) => x.nev === e.interfesz);
      echo(ctx, e, (p && p.ip) || null);
    },
  },
  {
    modok: ['konfig-sla-echo'],
    szavak: [w('frequency', 'Hány másodpercenként mérjen'), szam('mp', 1, 604800, 'Másodperc (alapérték: 60)')],
    vegrehajt(ctx, e) {
      const s = slak(ctx.eszkoz)[ctx.kontextus.sla];
      if (s) s.gyakorisag = e.mp;
    },
  },
  {
    modok: ['konfig'],
    szavak: SCHED,
    vegrehajt(ctx, e) {
      const r = ctx.eszkoz;
      const s = slak(r)[e.n];
      if (!s) {
        ctx.kiir(`%IP SLA ${e.n} is not configured`);
        return;
      }
      s.idozitett = true;
      s.kovetkezoIdo = 0;
      utFigyeloIndit(r.halozat);
    },
  },
  {
    modok: ['konfig'],
    szavak: [SZO.no, IP, SLA, w('schedule', 'A mérés leállítása'), N],
    vegrehajt(ctx, e) {
      const s = slak(ctx.eszkoz)[e.n];
      if (s) Object.assign(s, { idozitett: false, elerheto: false });
    },
  },
  {
    modok: ['konfig'],
    szavak: [w('track', 'Követett objektum'), szam('n', 1, 1000, 'A track-objektum száma'), IP, SLA, szam('sla', 1, 1000, 'A mérés (IP SLA művelet) száma'), w('reachability', 'Sikeres-e a mérés')],
    vegrehajt(ctx, e) {
      const r = ctx.eszkoz;
      if (!r.trackek) r.trackek = {};
      r.trackek[e.n] = { tipus: 'sla', sla: e.sla };
      ctx.modValt('konfig-track', { track: e.n });
    },
  },
  {
    modok: ['felhasznalo', 'priv'],
    szavak: [w('show', 'Információk megjelenítése az eszközről'), IP, SLA, w('statistics', 'A mérések eredménye')],
    lapozhato: true,
    vegrehajt(ctx) {
      const s = ['IPSLAs Latest Operation Statistics', ''];
      for (const [n, m] of Object.entries(slak(ctx.eszkoz))) {
        const kod = !m.idozitett || (!m.siker && !m.hiba) ? 'Unknown' : m.elerheto ? 'OK' : 'Timeout';
        s.push(`IPSLA operation id: ${n}`, `        Latest RTT: ${m.elerheto ? '1 milliseconds' : 'NoConnection/Busy/Timeout'}`,
          `Latest operation return code: ${kod}`, `Number of successes: ${m.siker}`, `Number of failures: ${m.hiba}`,
          `Operation time to live: ${m.idozitett ? 'Forever' : '0 sec'}`, '');
      }
      ctx.kiir(...s);
    },
  },
];

/** A running-config IP SLA sorai. */
export function slaKonfigSorok(r) {
  const s = [];
  for (const [n, m] of Object.entries(r.slak || {})) {
    s.push(`ip sla ${n}`, ` icmp-echo ${m.cel}${m.forras ? ` source-ip ${m.forras}` : ''}`);
    if (m.gyakorisag !== 60) s.push(` frequency ${m.gyakorisag}`);
    if (m.idozitett) s.push(`ip sla schedule ${n} life forever start-time now`);
  }
  if (s.length) s.push('!');
  return s;
}
