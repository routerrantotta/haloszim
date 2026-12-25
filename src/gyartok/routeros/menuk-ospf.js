/**
 * MikroTik /routing ospf (RouterOS 7 jellegű): instance, area, area range, interface-template, neighbor, lsa.
 * A beállításokból az mtOspfSzinkron (modell/mikrotik-router.js) építi fel a motor OSPF-folyamatait.
 * A súgószövegek saját megfogalmazások.
 */

import { KOMMENT, LETILTVA } from './menuk.js';
import { mtCimSzinkron, mtOspfSzinkron } from '../../modell/mikrotik-router.js';
import { ospfValtozott, ospfAllapot, ospfAdatbazis, ospfTorol, szomszedSzerep, lsaKor } from '../../mag/ospf.js';
import { ipSzam, ipSzoveg, halozatSzam } from '../../mag/ip.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat } from '../../mag/ipv6.js';

/** A konfiguráció változott: a motor OSPF-folyamata igazodik. */
function valtozott(r) {
  const regi = [r.ospf && r.ospf.routerId, r.ospf6 && r.ospf6.routerId];
  mtCimSzinkron(r);
  mtOspfSzinkron(r);
  ospfValtozott(r);
  // A RouterOS a router ID változásakor magától újraindítja a példányt.
  [[4, r.ospf, regi[0]], [6, r.ospf6, regi[1]]].forEach(([cs, o, elozo]) => {
    if (o && elozo !== undefined && elozo !== null && elozo !== o.routerId) ospfTorol(r, cs);
  });
  if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' });
}

const hiba = (t) => ({ ok: false, hiba: `invalid value for argument ${t.nev}` });

/** Előtag (IPv4 vagy IPv6) „cím/hossz” alakban. */
function elotagElemez(v, sw, t) {
  const m = /^(.+)\/(\d{1,3})$/.exec(v);
  if (!m) return hiba(t);
  const h = Number(m[2]);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(m[1]) && ipSzam(m[1]) !== null && h <= 32) return { ok: true, ertek: `${ipSzoveg(halozatSzam(ipSzam(m[1]), h))}/${h}` };
  const c = ipv6Elemez(m[1]);
  if (!c || h > 128) return hiba(t);
  return { ok: true, ertek: `${ipv6Szoveg(ipv6Halozat(c, h))}/${h}` };
}

/** Több előtag vesszővel. */
function elotagokElemez(v, sw, t) {
  const ki = [];
  for (const x of v.split(',')) {
    const e = elotagElemez(x, sw, t);
    if (!e.ok) return e;
    ki.push(e.ertek);
  }
  return { ok: true, ertek: ki.join(',') };
}

/** Terület-azonosító: 0.0.0.1 vagy 1 → pontozott alak. */
function teruletElemez(v, sw, t) {
  if (/^\d+$/.test(v) && Number(v) <= 4294967295) return { ok: true, ertek: ipSzoveg(Number(v)) };
  const n = ipSzam(v);
  return n === null ? hiba(t) : { ok: true, ertek: ipSzoveg(n) };
}

function szamElemez(min, max) {
  return (v, sw, t) => (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max ? { ok: true, ertek: v } : hiba(t));
}

function listaElemez(lehet) {
  return (v, sw, t) => (v === '' || v.split(',').every((x) => lehet.includes(x)) ? { ok: true, ertek: v } : { ok: false, hiba: `input does not match any value of ${t.nev}` });
}

const szam = (nev, mezo, min, max, alap, sugo) => ({
  nev, tipus: 'nev', elemez: szamElemez(min, max), sugo, alap,
  olvas: (e) => (e[mezo] === null || e[mezo] === undefined ? '' : String(e[mezo])),
  ir: (e, v) => { e[mezo] = v === '' ? null : Number(v); },
});

/** Közös: nevesített lista (instance, area). */
function nevesMenu(kulcs, szekcio, tulajdonsagok, uj, egyeb = {}) {
  const lista = (r) => r.mtOspf[kulcs];
  return {
    lista: true,
    nevMezo: 'name',
    szekcio,
    elemek: lista,
    tulajdonsagok: [{ nev: 'name', tipus: 'nev', mezo: 'nev', kotelezo: true, sugo: 'A bejegyzés neve' }, ...tulajdonsagok, KOMMENT, LETILTVA],
    zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }],
    hozzaad(r, ertekek) {
      if (lista(r).some((x) => x.nev === ertekek.name)) return 'failure: entry already exists';
      const e = { ...uj(), komment: '', letiltva: false };
      lista(r).push(e);
      return { elem: e };
    },
    torol(r, e) {
      r.mtOspf[kulcs] = lista(r).filter((x) => x !== e);
    },
    utana: valtozott,
    ...egyeb,
  };
}

const sorok = (parok) => parok.filter(([, v]) => v !== '' && v !== null && v !== undefined);

export const ospfInstance = nevesMenu('peldanyok', '/routing ospf instance', [
  { nev: 'version', tipus: 'enum', ertekek: ['2', '3'], mezo: 'verzio', alap: '2', sugo: '2 = OSPFv2 (IPv4), 3 = OSPFv3 (IPv6)' },
  { nev: 'router-id', tipus: 'ipv4', mezo: 'routerId', alap: '', sugo: 'A router azonosítója, IP-cím alakban' },
  { nev: 'redistribute', tipus: 'nev', mezo: 'redistribute', alap: '', elemez: listaElemez(['connected', 'static']), sugo: 'Mit hirdessen kívülről: connected, static (vesszővel)' },
  { nev: 'originate-default', tipus: 'enum', ertekek: ['never', 'always', 'if-installed'], mezo: 'alapUtvonal', alap: 'never', sugo: 'Alapértelmezett útvonal hirdetése' },
], () => ({ nev: '', verzio: '2', routerId: '', redistribute: '', alapUtvonal: 'never' }), {
  reszletek: (r, e) => sorok([['name', `"${e.nev}"`], ['version', e.verzio], ['router-id', e.routerId], ['redistribute', e.redistribute], ['originate-default', e.alapUtvonal === 'never' ? '' : e.alapUtvonal]]),
  reszletesKiiras: true,
});

export const ospfArea = nevesMenu('teruletek', '/routing ospf area', [
  {
    nev: 'instance', tipus: 'nev', mezo: 'peldany', kotelezo: true, sugo: 'Melyik OSPF-példányhoz tartozik',
    elemez: (v, sw) => (sw.mtOspf.peldanyok.some((p) => p.nev === v) ? { ok: true, ertek: v } : { ok: false, hiba: 'input does not match any value of instance' }),
  },
  { nev: 'area-id', tipus: 'nev', mezo: 'areaId', alap: '0.0.0.0', elemez: teruletElemez, sugo: 'A terület azonosítója, pl. 0.0.0.1 (a gerinc: 0.0.0.0)' },
  { nev: 'type', tipus: 'enum', ertekek: ['default', 'stub', 'nssa'], mezo: 'tipus', alap: 'default', sugo: 'A terület fajtája' },
  { nev: 'no-summaries', tipus: 'bool', mezo: 'nincsOsszegzes', alap: false, sugo: 'Totally stub / NSSA: az ABR csak alapútvonalat küld be' },
  szam('default-cost', 'alapKoltseg', 0, 16777214, 1, 'A stub/NSSA területbe küldött alapútvonal költsége'),
], () => ({ nev: '', peldany: '', areaId: '0.0.0.0', tipus: 'default', nincsOsszegzes: false, alapKoltseg: 1 }), {
  reszletek: (r, e) => sorok([['name', `"${e.nev}"`], ['instance', e.peldany], ['area-id', e.areaId], ['type', e.tipus], ['no-summaries', e.nincsOsszegzes ? 'yes' : '']]),
  reszletesKiiras: true,
});

const teruletRef = {
  nev: 'area', tipus: 'nev', mezo: 'terulet', kotelezo: true, sugo: 'Melyik területhez (a /routing ospf area neve)',
  elemez: (v, sw) => (sw.mtOspf.teruletek.some((t) => t.nev === v) ? { ok: true, ertek: v } : { ok: false, hiba: 'input does not match any value of area' }),
};

export const ospfRange = {
  lista: true,
  nevMezo: null,
  szekcio: '/routing ospf area range',
  elemek: (r) => r.mtOspf.tartomanyok,
  tulajdonsagok: [
    teruletRef,
    { nev: 'prefix', tipus: 'nev', mezo: 'prefix', kotelezo: true, elemez: elotagElemez, sugo: 'Az összevont hálózat, pl. 10.1.0.0/16' },
    { nev: 'advertise', tipus: 'bool', mezo: 'hirdet', alap: true, sugo: 'no = a tartomány egyáltalán ne legyen hirdetve' },
    szam('cost', 'koltseg', 1, 65535, '', 'Az összevont útvonal költsége'),
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }],
  oszlopok: [{ cim: 'AREA', ertek: (e) => e.terulet }, { cim: 'PREFIX', ertek: (e) => e.prefix }],
  hozzaad(r) {
    const e = { terulet: '', prefix: '', hirdet: true, koltseg: null, komment: '', letiltva: false };
    r.mtOspf.tartomanyok.push(e);
    return { elem: e };
  },
  torol(r, e) {
    r.mtOspf.tartomanyok = r.mtOspf.tartomanyok.filter((x) => x !== e);
  },
  utana: valtozott,
};

export const ospfSablon = {
  lista: true,
  nevMezo: null,
  szekcio: '/routing ospf interface-template',
  reszletesKiiras: true,
  elemek: (r) => r.mtOspf.sablonok,
  tulajdonsagok: [
    teruletRef,
    { nev: 'interfaces', tipus: 'interfeszLista', mezo: 'interfeszek', alap: [], sugo: 'Mely interfészek (vesszővel)' },
    { nev: 'networks', tipus: 'nev', mezo: 'halozatok', alap: '', elemez: elotagokElemez, sugo: 'Vagy: az ezekbe a hálózatokba eső címek interfészei' },
    { nev: 'type', tipus: 'enum', ertekek: ['broadcast', 'ptp', 'virtual-link'], mezo: 'tipus', alap: 'broadcast', sugo: 'A link fajtája' },
    szam('cost', 'koltseg', 1, 65535, 1, 'Az interfész költsége (alapból 1)'),
    szam('priority', 'prioritas', 0, 255, 128, 'Prioritás a DR-választáshoz (alapból 128)'),
    { nev: 'passive', tipus: 'bool', mezo: 'passziv', alap: false, sugo: 'Passzív: nem küld Hellót, a hálózatát hirdeti' },
    {
      nev: 'vlink-transit-area', tipus: 'nev', mezo: 'vlTerulet', alap: '', sugo: 'Virtual link: melyik területen megy át',
      elemez: teruletRef.elemez,
    },
    { nev: 'vlink-neighbor-id', tipus: 'ipv4', mezo: 'vlSzomszed', alap: '', sugo: 'Virtual link: a túlsó router ID-je' },
    KOMMENT,
    LETILTVA,
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }, { betu: 'I', nev: 'INACTIVE', fn: () => false, csakHaVan: true }],
  hozzaad(r) {
    const e = { terulet: '', interfeszek: [], halozatok: '', tipus: 'broadcast', koltseg: 1, prioritas: 128, passziv: false, vlTerulet: '', vlSzomszed: '', komment: '', letiltva: false };
    r.mtOspf.sablonok.push(e);
    return { elem: e };
  },
  torol(r, e) {
    r.mtOspf.sablonok = r.mtOspf.sablonok.filter((x) => x !== e);
  },
  utana: valtozott,
  reszletek: (r, e) => sorok([
    ['area', e.terulet], ['interfaces', (e.interfeszek || []).join(',')], ['networks', e.halozatok], ['type', e.tipus], ['cost', e.koltseg === null ? '' : String(e.koltseg)],
    ['priority', String(e.prioritas)], ['passive', e.passziv ? 'yes' : ''], ['vlink-transit-area', e.vlTerulet], ['vlink-neighbor-id', e.vlSzomszed],
  ]),
};

/** A területnév a motor területszámából. */
function teruletNev(r, cs, T) {
  const peldanyok = r.mtOspf.peldanyok.filter((p) => p.verzio === (cs === 4 ? '2' : '3')).map((p) => p.nev);
  const t = r.mtOspf.teruletek.find((x) => peldanyok.includes(x.peldany) && ipSzam(x.areaId) >>> 0 === T);
  return t ? t.nev : ipSzoveg(T);
}

const ALLAPOT = { DOWN: 'Down', INIT: 'Init', '2WAY': 'TwoWay', EXSTART: 'ExStart', EXCHANGE: 'Exchange', LOADING: 'Loading', FULL: 'Full' };

export const ospfSzomszed = {
  lista: true,
  csakOlvas: true,
  nevMezo: null,
  szekcio: null,
  reszletesKiiras: true,
  elemek: (r) => [4, 6].flatMap((cs) => {
    const a = ospfAllapot(r, cs);
    const o = cs === 4 ? r.ospf : r.ospf6;
    if (!o || !a.fut) return [];
    return a.ifek.flatMap((I) => I.szomszedok.map((n) => ({ ...n, peldany: o.mtNev, terulet: teruletNev(r, cs, I.terulet), szerep: szomszedSzerep(I, n) })));
  }),
  tulajdonsagok: [{ nev: 'router-id', tipus: 'nev', olvas: (e) => e.rid, csakOlvas: true, sugo: 'A szomszéd router ID-je' }],
  zaszlok: [{ betu: 'V', nev: 'virtual', fn: () => false, csakHaVan: true }, { betu: 'D', nev: 'dynamic', fn: () => true }],
  reszletek: (r, n) => sorok([
    ['instance', n.peldany], ['area', n.terulet], ['address', n.cim], ['priority', String(n.prioritas)], ['router-id', n.rid],
    ['state', `"${ALLAPOT[n.allapot] || n.allapot}"`], ['role', n.szerep === '-' ? '' : n.szerep],
  ]),
};

const LSA_NEV = { router: 'router', network: 'network', osszegzo: 'summary-network', asbr: 'summary-asbr', kulso: 'external', nssa: 'nssa', link: 'link', prefix: 'intra-area-prefix' };

export const ospfLsa = {
  lista: true,
  csakOlvas: true,
  nevMezo: null,
  szekcio: null,
  reszletesKiiras: true,
  elemek: (r) => [4, 6].flatMap((cs) => {
    const o = cs === 4 ? r.ospf : r.ospf6;
    if (!o || !ospfAllapot(r, cs).fut) return [];
    const db = ospfAdatbazis(r, cs);
    const egy = (l, area) => ({ ...l, peldany: o.mtNev, area, kor: lsaKor(r, l) });
    return [...db.teruletek.flatMap((t) => t.lsak.map((l) => egy(l, teruletNev(r, cs, t.terulet)))), ...db.kulso.map((l) => egy(l, ''))];
  }),
  tulajdonsagok: [{ nev: 'type', tipus: 'nev', olvas: (e) => LSA_NEV[e.tipus] || e.tipus, csakOlvas: true, sugo: 'Az LSA fajtája' }],
  zaszlok: [{ betu: 'D', nev: 'dynamic', fn: () => true }],
  reszletek: (r, l) => sorok([
    ['instance', l.peldany], ['area', l.area], ['type', `"${LSA_NEV[l.tipus] || l.tipus}"`], ['originator', l.adv],
    ['id', (l.torzs && l.torzs.prefix) || l.lsId], ['age', String(l.kor)],
  ]),
};
