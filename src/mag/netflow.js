/**
 * Forgalomelemzés a routeren: Cisco NetFlow (klasszikus és Flexible), MikroTik Traffic Flow.
 *
 * A router a TOVÁBBÍTOTT IPv4-csomagokból „folyamokat” gyűjt (forrás, cél, protokoll, portok,
 * csomag- és bájtszám), és az adatokat UDP-n elküldi a gyűjtőnek (collector).
 *
 * A beállítások:
 *   Cisco:    port.flowBe / port.flowKi (ip flow ingress|egress), port.monitorBe / port.monitorKi,
 *             r.flow = { export: {cel, port, verzio, forras}, top: {n, rendez}, rekordok, exporterek, monitorok }
 *   MikroTik: r.mtFlow = { be, interfeszek: 'all'|'ether1,…' }, r.mtFlowCelok = [{ cim, port, verzio, letiltva }]
 *
 * [Szimulátor] A valódi eszköz a lezárult folyamokat küldi el (percek múlva); a szimulátor
 * néhány másodpercenként az addigi összesítést küldi, hogy ne kelljen várni.
 */

import { routerKuld4 } from './router.js';

export const EXPORT_IDO = 3000;

export function flow(r) {
  if (!r.flow) r.flow = { export: { cel: null, port: null, verzio: 9, forras: null }, top: null, rekordok: {}, exporterek: {}, monitorok: {} };
  return r.flow;
}

export function mtFlow(r) {
  if (!r.mtFlow) r.mtFlow = { be: false, interfeszek: 'all' };
  return r.mtFlow;
}

const tarak = new WeakMap();

/** A router gyorstárai: 'ip' (klasszikus / MikroTik) és monitoronként 'm:NÉV'. */
export function flowTar(r, kulcs = 'ip') {
  let t = tarak.get(r);
  if (!t) tarak.set(r, (t = new Map()));
  let m = t.get(kulcs);
  if (!m) t.set(kulcs, (m = new Map()));
  return m;
}

export function flowTorol(r, kulcs = 'ip') {
  flowTar(r, kulcs).clear();
}

export function folyamok(r, kulcs = 'ip') {
  return [...flowTar(r, kulcs).values()].sort((a, b) => b.bajt - a.bajt);
}

export function csomagMeret(cs) {
  return (cs.udp && cs.udp.meret) || (cs.tcp && cs.tcp.meret) || (cs.icmp && cs.icmp.meret) || 60;
}

function rogzit(h, r, kulcs, be, ki, cs) {
  const fport = cs.udp ? cs.udp.forrasPort || 0 : cs.tcp ? cs.tcp.forrasPort : 0;
  const cport = cs.udp ? cs.udp.port : cs.tcp ? cs.tcp.celPort : 0;
  const azon = [be.nev, cs.forrasIp, cs.celIp, cs.protokoll, fport, cport].join('|');
  const t = flowTar(r, kulcs);
  let f = t.get(azon);
  if (!f) t.set(azon, (f = { be: be.nev, ki: ki.nev, forras: cs.forrasIp, cel: cs.celIp, proto: cs.protokoll, fport, cport, db: 0, bajt: 0, elso: h.ora.ido }));
  f.db += 1;
  f.bajt += csomagMeret(cs);
  f.utolso = h.ora.ido;
}

const mtIllik = (m, be, ki) => m.interfeszek === 'all' || m.interfeszek.split(',').some((n) => n === be.nev || n === ki.nev);

/** Egy továbbított csomag (a router.js hívja). */
export function netflowRogzit(h, r, be, ki, cs) {
  let volt = false;
  if (r.gyarto === 'mikrotik') {
    if (!r.mtFlow || !r.mtFlow.be || !mtIllik(r.mtFlow, be, ki)) return;
    rogzit(h, r, 'ip', be, ki, cs);
    volt = true;
  } else {
    if (be.flowBe || ki.flowKi) {
      rogzit(h, r, 'ip', be, ki, cs);
      volt = true;
    }
    for (const nev of new Set([be.monitorBe, ki.monitorKi])) {
      if (!nev || !r.flow || !r.flow.monitorok[nev]) continue;
      rogzit(h, r, `m:${nev}`, be, ki, cs);
      volt = true;
    }
  }
  if (volt) exportUtemez(h, r);
}

/** A beállított exportcélok: [{ cim, port, verzio, tar }]. */
export function exportCelok(r) {
  if (r.gyarto === 'mikrotik') {
    if (!r.mtFlow || !r.mtFlow.be) return [];
    return (r.mtFlowCelok || []).filter((c) => !c.letiltva && c.cim).map((c) => ({ cim: c.cim, port: Number(c.port), verzio: String(c.verzio), tar: 'ip' }));
  }
  const f = r.flow;
  if (!f) return [];
  const celok = [];
  if (f.export.cel) celok.push({ cim: f.export.cel, port: f.export.port, verzio: String(f.export.verzio), tar: 'ip' });
  for (const [nev, m] of Object.entries(f.monitorok)) {
    const e = m.exporter && f.exporterek[m.exporter];
    if (e && e.cel) celok.push({ cim: e.cel, port: e.port || 9995, verzio: e.verzio === 'netflow-v5' ? '5' : '9', tar: `m:${nev}` });
  }
  return celok;
}

const idozitok = new WeakMap();

export function exportUtemez(h, r) {
  if (idozitok.get(r) || !exportCelok(r).length) return;
  idozitok.set(r, h.ora.utemez(EXPORT_IDO, () => {
    idozitok.delete(r);
    exportKuld(h, r);
  }));
}

function exportKuld(h, r) {
  for (const c of exportCelok(r)) {
    const lista = [...flowTar(r, c.tar).values()].map((f) => ({ ...f }));
    if (!lista.length) continue;
    const u = { verzio: c.verzio, gep: r.hostname, folyamok: lista, megjott: false };
    let probak = 0;
    const kuld = () => {
      if (u.megjott || probak >= 3) return;
      probak += 1;
      routerKuld4(h, r, c.cim, { protokoll: 'udp', udp: { port: c.port, forrasPort: 52055, netflow: u } });
      h.ora.utemez(Math.max(500, h.kesleltetes * 12), kuld);
    };
    kuld();
  }
}

/** A gyűjtőn: a routerektől kapott folyamok, a legnagyobb forgalmúval kezdve. */
export function gyujtoFolyamok(pc) {
  return Object.values(pc.netflow || {}).sort((a, b) => b.bajt - a.bajt);
}

/** Forrás-IP-címenként összesítve („top talkers”). */
export function topKuldok(pc) {
  const m = new Map();
  for (const f of gyujtoFolyamok(pc)) {
    const x = m.get(f.forras) || { forras: f.forras, db: 0, bajt: 0 };
    x.db += f.db;
    x.bajt += f.bajt;
    m.set(f.forras, x);
  }
  return [...m.values()].sort((a, b) => b.bajt - a.bajt);
}
