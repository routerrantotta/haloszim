/**
 * MikroTik forgalommegfigyelés (RouterOS 7 jellegű):
 *   switch (CRS3xx): /interface ethernet switch [port | rule] – porttükrözés, RSPAN, VLAN alapú tükrözés,
 *   router:          /ip traffic-flow [target] – folyamstatisztika (NetFlow 5 / 9).
 * A súgószövegek saját megfogalmazások.
 */

import { mtTukor } from '../../mag/tukrozes.js';
import { mtFlow, exportUtemez } from '../../mag/netflow.js';
import { ipSzam, ipSzoveg } from '../../mag/ip.js';

// (A menuk.js-ből nem importálható: körkörös hivatkozás lenne.)
const KOMMENT = { nev: 'comment', tipus: 'szoveg', mezo: 'komment', alap: '', sugo: 'Megjegyzés az elemhez (a listában ;;; után látszik)' };
const LETILTVA = { nev: 'disabled', tipus: 'bool', mezo: 'letiltva', alap: false, sugo: 'Le van-e tiltva az elem (yes = nem működik)' };

const frissit = (r) => { if (r.halozat) r.halozat.esemeny({ tipus: 'allapot' }); };
const hibas = (t) => ({ ok: false, hiba: `invalid value for argument ${t.nev}` });
const fizikai = (sw) => sw.portok.filter((p) => !p.logikai && !p.virtualis);
const vanPort = (sw, n) => fizikai(sw).some((p) => p.nev === n);
const exportSor = (parok) => parok.filter(([, v]) => v !== '' && v !== undefined && v !== null).map(([n, v]) => `${n}=${/[\s"=;]/.test(String(v)) ? `"${v}"` : v}`).join(' ');
const vlanSzam = (v, sw, t) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 4094 ? { ok: true, ertek: Number(v) } : hibas(t));

const csipTulajdonsagok = [
  { nev: 'name', tipus: 'nev', csakOlvas: true, sugo: 'A switch chip neve', olvas: () => 'switch1' },
  {
    nev: 'mirror-target', tipus: 'szoveg', alap: 'none', sugo: 'Ide megy a tükrözött forgalom (port neve vagy none)',
    olvas: (e) => e.t.cel, ir: (e, v) => { e.t.cel = v; },
    elemez: (v, sw, t) => (v === 'none' || vanPort(sw, v) ? { ok: true, ertek: v } : hibas(t)),
  },
  { nev: 'rspan', tipus: 'bool', alap: false, sugo: 'Távoli tükrözés: a másolat külön VLAN-címkével megy ki', olvas: (e) => e.t.rspan, ir: (e, v) => { e.t.rspan = v; } },
  { nev: 'rspan-egress-vlan-id', tipus: 'szoveg', alap: 1, sugo: 'RSPAN: a kimenő másolat VLAN-címkéje', olvas: (e) => e.t.rspanKi, ir: (e, v) => { e.t.rspanKi = v; }, elemez: vlanSzam },
  { nev: 'rspan-ingress-vlan-id', tipus: 'szoveg', alap: 1, sugo: 'RSPAN: a beérkező oldalon használt VLAN-címke', olvas: (e) => e.t.rspanBe, ir: (e, v) => { e.t.rspanBe = v; }, elemez: vlanSzam },
];

const jel = (t, v) => (t.tipus === 'bool' ? (v ? 'yes' : 'no') : String(v ?? ''));

/** /interface ethernet switch – egyetlen chip („switch1”). */
export const switchChipLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/interface ethernet switch',
  elemek: (sw) => [{ nev: 'switch1', t: mtTukor(sw), _sajat: mtTukor(sw) }],
  tulajdonsagok: csipTulajdonsagok,
  zaszlok: [],
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev }, { cim: 'MIRROR-TARGET', ertek: (e) => e.t.cel },
    { cim: 'RSPAN', ertek: (e) => (e.t.rspan ? 'yes' : 'no') }, { cim: 'RSPAN-EGRESS-VLAN', ertek: (e) => String(e.t.rspanKi) },
  ],
  nincsAdd: true,
  utana: frissit,
  exportSorok: (sw) => {
    const e = { t: mtTukor(sw) };
    const parok = csipTulajdonsagok.filter((t) => !t.csakOlvas && jel(t, t.olvas(e)) !== jel(t, t.alap)).map((t) => [t.nev, jel(t, t.olvas(e))]);
    return parok.length ? [`set switch1 ${exportSor(parok)}`] : [];
  },
};

/** /interface ethernet switch port – portonként a tükrözés iránya. */
export const switchPortLista = {
  lista: true,
  nevMezo: 'name',
  szekcio: '/interface ethernet switch port',
  elemek: (sw) => fizikai(sw).map((p) => ({ nev: p.nev, p, _sajat: p })),
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', csakOlvas: true, sugo: 'A port neve', olvas: (e) => e.nev },
    { nev: 'mirror-ingress', tipus: 'bool', alap: false, sugo: 'A portra beérkező keretek tükrözése', olvas: (e) => !!e.p.mtTukorBe, ir: (e, v) => { e.p.mtTukorBe = v; } },
    { nev: 'mirror-egress', tipus: 'bool', alap: false, sugo: 'A porton kimenő keretek tükrözése', olvas: (e) => !!e.p.mtTukorKi, ir: (e, v) => { e.p.mtTukorKi = v; } },
  ],
  zaszlok: [],
  oszlopok: [
    { cim: 'NAME', ertek: (e) => e.nev }, { cim: 'MIRROR-INGRESS', ertek: (e) => (e.p.mtTukorBe ? 'yes' : 'no') },
    { cim: 'MIRROR-EGRESS', ertek: (e) => (e.p.mtTukorKi ? 'yes' : 'no') },
  ],
  nincsAdd: true,
  utana: frissit,
  exportSorok: (sw) => fizikai(sw).filter((p) => p.mtTukorBe || p.mtTukorKi)
    .map((p) => `set ${p.nev} ${exportSor([['mirror-egress', p.mtTukorKi ? 'yes' : ''], ['mirror-ingress', p.mtTukorBe ? 'yes' : '']])}`),
};

const szabalyok = (sw) => sw.mtSwitchSzabalyok || (sw.mtSwitchSzabalyok = []);

/** /interface ethernet switch rule – a tükrözéshez szükséges mezőkkel. */
export const switchSzabalyLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/interface ethernet switch rule',
  elemek: szabalyok,
  tulajdonsagok: [
    { nev: 'switch', tipus: 'szoveg', mezo: 'chip', alap: 'switch1', sugo: 'Melyik switch chip', elemez: (v, sw, t) => (v === 'switch1' ? { ok: true, ertek: v } : hibas(t)) },
    {
      nev: 'ports', tipus: 'szoveg', kotelezo: true, sugo: 'Mely portokon érkező keretekre érvényes (vesszővel)',
      olvas: (e) => e.portok.join(','), ir: (e, v) => { e.portok = v ? v.split(',') : []; },
      elemez: (v, sw, t) => (v.split(',').every((n) => vanPort(sw, n)) ? { ok: true, ertek: v } : hibas(t)),
    },
    { nev: 'vlan-id', tipus: 'szoveg', mezo: 'vlan', sugo: 'Csak ebben a VLAN-ban (VLAN-szűrős bridge)', elemez: vlanSzam },
    { nev: 'mirror', tipus: 'bool', mezo: 'tukor', alap: false, sugo: 'A megfelelő keretek másolása a mirror-target portra' },
    LETILTVA,
    KOMMENT,
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }],
  oszlopok: [{ cim: 'SWITCH', ertek: (e) => e.chip }, { cim: 'PORTS', ertek: (e) => e.portok.join(',') }, { cim: 'VLAN-ID', ertek: (e) => String(e.vlan || '') }, { cim: 'MIRROR', ertek: (e) => (e.tukor ? 'yes' : 'no') }],
  hozzaad(sw, ertekek) {
    if (!ertekek.ports) return 'failure: ports required';
    const e = { chip: 'switch1', portok: [], vlan: 0, tukor: false, letiltva: false, komment: '' };
    szabalyok(sw).push(e);
    return { elem: e };
  },
  torol(sw, e) { sw.mtSwitchSzabalyok = szabalyok(sw).filter((x) => x !== e); },
  utana: frissit,
  exportSorok: (sw) => szabalyok(sw).map((e) => `add ${exportSor([['disabled', e.letiltva ? 'yes' : ''], ['mirror', e.tukor ? 'yes' : ''], ['ports', e.portok.join(',')], ['switch', e.chip], ['vlan-id', e.vlan || '']])}`),
};

// ---------------------------------------------------------------------------
// /ip traffic-flow
// ---------------------------------------------------------------------------

const utanaFlow = (r) => {
  if (r.halozat) exportUtemez(r.halozat, r);
  frissit(r);
};

const flowTulajdonsagok = [
  { nev: 'enabled', tipus: 'bool', alap: false, sugo: 'Gyűjtsön-e folyamstatisztikát', olvas: (r) => !!mtFlow(r).be, ir: (r, v) => { mtFlow(r).be = v; } },
  {
    nev: 'interfaces', tipus: 'szoveg', alap: 'all', sugo: 'Mely interfészek forgalmát mérje (all vagy nevek vesszővel)',
    olvas: (r) => mtFlow(r).interfeszek, ir: (r, v) => { mtFlow(r).interfeszek = v; },
    elemez: (v, r, t) => (v === 'all' || v.split(',').every((n) => r.portok.some((p) => p.nev === n)) ? { ok: true, ertek: v } : hibas(t)),
  },
];

export const trafficFlowBeall = {
  lista: false,
  szekcio: '/ip traffic-flow',
  tulajdonsagok: flowTulajdonsagok,
  sajatPrint: (r) => [`             enabled: ${mtFlow(r).be ? 'yes' : 'no'}`, `          interfaces: ${mtFlow(r).interfeszek}`,
    '       cache-entries: 4k', ' active-flow-timeout: 30m', 'inactive-flow-timeout: 15s'],
  exportSorok: (r) => {
    const parok = flowTulajdonsagok.filter((t) => jel(t, t.olvas(r)) !== jel(t, t.alap)).map((t) => [t.nev, jel(t, t.olvas(r))]);
    return parok.length ? [`set ${exportSor(parok)}`] : [];
  },
  utana: utanaFlow,
};

const celok = (r) => r.mtFlowCelok || (r.mtFlowCelok = []);
const ipE = (v) => /^\d+\.\d+\.\d+\.\d+$/.test(v) && ipSzam(v) !== null;

export const trafficFlowCelLista = {
  lista: true,
  nevMezo: null,
  szekcio: '/ip traffic-flow target',
  elemek: celok,
  tulajdonsagok: [
    { nev: 'dst-address', tipus: 'ipv4', mezo: 'cim', kotelezo: true, sugo: 'A gyűjtő IP-címe', elemez: (v, sw, t) => (ipE(v) ? { ok: true, ertek: ipSzoveg(ipSzam(v)) } : hibas(t)) },
    { nev: 'port', tipus: 'szam', mezo: 'port', alap: 2055, min: 1, max: 65535, sugo: 'A gyűjtő UDP-portja' },
    { nev: 'version', tipus: 'enum', ertekek: ['1', '5', '9', 'ipfix'], mezo: 'verzio', alap: '9', sugo: 'Az exportformátum' },
    LETILTVA,
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }],
  oszlopok: [{ cim: 'DST-ADDRESS', ertek: (e) => e.cim }, { cim: 'PORT', ertek: (e) => String(e.port) }, { cim: 'VERSION', ertek: (e) => e.verzio }],
  hozzaad(r, ertekek) {
    if (!ertekek['dst-address']) return 'failure: dst-address required';
    const e = { cim: '', port: 2055, verzio: '9', letiltva: false };
    celok(r).push(e);
    return { elem: e };
  },
  torol(r, e) { r.mtFlowCelok = celok(r).filter((x) => x !== e); },
  utana: utanaFlow,
  exportSorok: (r) => celok(r).map((e) => `add ${exportSor([['disabled', e.letiltva ? 'yes' : ''], ['dst-address', e.cim], ['port', Number(e.port) !== 2055 ? e.port : ''], ['version', e.verzio !== '9' ? e.verzio : '']])}`),
};
