/**
 * Porttükrözés és forgalomelemzés céljai (gyártófüggetlen célfajták):
 *   tukor          { eszkoz, port | vlan, irany: 'rx'|'tx'|'both', cel }  – helyi tükrözés
 *   rspan-forras   { eszkoz, vlan, forras: port }        – a forrás switch a távoli VLAN-ba tükröz
 *   rspan-cel      { eszkoz, vlan, cel: port }           – a túlsó switch a célportra adja (csak Cisco)
 *   elfogott       { gep, forras: IP, cel: IP }          – a megfigyelő gép látta ezt a forgalmat
 *   elfogas-ures   { gep }                               – a megfigyelő gép listája törölve (vezetett lépéshez)
 *   flow-interfesz { eszkoz, port }                      – a port bejövő forgalmát méri a router
 *   flow-export    { eszkoz, cel, port, verzio }         – a gyűjtő címe, portja, verziója
 *   flow-monitor   { eszkoz, port }                      – Flexible NetFlow monitor a porton, exporterrel
 *   gyujto         { szerver, forras: IP, cel?: IP }     – a gyűjtőhöz megérkezett a folyam
 *   top-talkers    { eszkoz }                            – top talkers beállítva (Cisco)
 *   port-letiltva  { eszkoz, port }                      – a port le van kapcsolva
 */

import { portKeres } from '../modell/switch.js';
import { spanLista, mtTukor } from '../mag/tukrozes.js';
import { exportCelok } from '../mag/netflow.js';

const jo = (m) => ({ ok: true, megjegyzes: m });
const nem = (m) => ({ ok: false, megjegyzes: m });
const mt = (e) => e.gyarto === 'mikrotik';
const fedi = (van, kell) => van === 'both' || van === kell;
const rovid = (n) => n.replace('FastEthernet', 'Fa').replace('GigabitEthernet', 'Gi');

export const MEGFIGYELES_CELOK = {
  tukor(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const mit = c.port ? rovid(c.port) : `VLAN ${c.vlan}`;
    if (mt(sw)) {
      if (mtTukor(sw).cel !== c.cel) return nem(`${c.eszkoz}: a tükrözés célportja (mirror-target) nem ${c.cel}.`);
      if (c.port) {
        const p = portKeres(sw, c.port);
        // pontos: a nem kért irány se legyen bekapcsolva.
        const be = c.irany !== 'tx' ? p.mtTukorBe : !(c.pontos && p.mtTukorBe);
        const ki = c.irany !== 'rx' ? p.mtTukorKi : !(c.pontos && p.mtTukorKi);
        return be && ki ? jo(`${c.eszkoz}: ${mit} → ${c.cel}.`) : nem(`${c.eszkoz}: ${c.port} tükrözött irányai nem jók.`);
      }
      const van = (sw.mtSwitchSzabalyok || []).some((r) => !r.letiltva && r.tukor && r.vlan === c.vlan);
      return van ? jo(`${c.eszkoz}: a(z) ${c.vlan} VLAN tükrözve.`) : nem(`${c.eszkoz}: nincs tükröző switch-szabály a(z) ${c.vlan} VLAN-ra.`);
    }
    const s = spanLista(sw).find((x) => x.cel === c.cel);
    if (!s) return nem(`${c.eszkoz}: nincs olyan SPAN-munkamenet, amelynek a célja ${rovid(c.cel)}.`);
    const forrasok = c.port ? s.forrasok.filter((x) => x.port === c.port) : s.vlanok.filter((x) => x.vlan === c.vlan);
    if (!forrasok.length) return nem(`${c.eszkoz}: ${mit} nincs a források között.`);
    return forrasok.some((x) => fedi(x.irany, c.irany)) ? jo(`${c.eszkoz}: ${mit} (${c.irany}) → ${rovid(c.cel)}.`)
      : nem(`${c.eszkoz}: ${mit} iránya nem megfelelő (kell: ${c.irany}).`);
  },
  'rspan-forras'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (mt(sw)) {
      const t = mtTukor(sw);
      const p = portKeres(sw, c.forras);
      return t.rspan && Number(t.rspanKi) === c.vlan && t.cel === c.cel && p.mtTukorBe
        ? jo(`${c.eszkoz}: ${c.forras} forgalma a(z) ${c.vlan} VLAN-ban megy a ${c.cel} porton.`)
        : nem(`${c.eszkoz}: RSPAN kell (rspan=yes, VLAN ${c.vlan}, mirror-target=${c.cel}, a ${c.forras} porton mirror-ingress).`);
    }
    if (!(sw.vlanok[c.vlan] && sw.vlanok[c.vlan].rspan)) return nem(`${c.eszkoz}: a(z) ${c.vlan} VLAN nem remote-span VLAN.`);
    const s = spanLista(sw).find((x) => x.celRemote === c.vlan && x.forrasok.some((y) => y.port === c.forras));
    return s ? jo(`${c.eszkoz}: ${rovid(c.forras)} → remote vlan ${c.vlan}.`) : nem(`${c.eszkoz}: nincs munkamenet ${rovid(c.forras)} forrással és remote vlan ${c.vlan} céllal.`);
  },
  'rspan-cel'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (!(sw.vlanok[c.vlan] && sw.vlanok[c.vlan].rspan)) return nem(`${c.eszkoz}: a(z) ${c.vlan} VLAN nem remote-span VLAN.`);
    const s = spanLista(sw).find((x) => x.forrasRemote === c.vlan && x.cel === c.cel);
    return s ? jo(`${c.eszkoz}: remote vlan ${c.vlan} → ${rovid(c.cel)}.`) : nem(`${c.eszkoz}: a(z) ${c.vlan} VLAN-ból nem jut a forgalom a(z) ${rovid(c.cel)} portra.`);
  },
  elfogott(f, c) {
    const pc = f.eszkoz(c.gep);
    const van = (pc.elfogott || []).some((e) => e.tukor && e.forras === c.forras && e.cel === c.cel);
    return van ? jo(`${c.gep} elfogta a ${c.forras} → ${c.cel} forgalmat.`) : nem(`${c.gep} még nem látott ${c.forras} → ${c.cel} tükrözött keretet (küldj forgalmat a beállítás után).`);
  },
  'elfogas-ures'(f, c) {
    return (f.eszkoz(c.gep).elfogott || []).length ? nem(`${c.gep} listája még nem üres (elfogas torol).`) : jo(`${c.gep} listája üres.`);
  },
  'flow-interfesz'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (mt(r)) {
      const m = r.mtFlow;
      return m && m.be && (m.interfeszek === 'all' || m.interfeszek.split(',').includes(c.port))
        ? jo(`${c.eszkoz}: a traffic flow méri a ${c.port} portot.`) : nem(`${c.eszkoz}: a traffic flow nem méri a ${c.port} portot.`);
    }
    const p = r.portok.find((x) => x.nev === c.port);
    return p && p.flowBe ? jo(`${c.eszkoz} ${rovid(c.port)}: ip flow ingress.`) : nem(`${c.eszkoz} ${rovid(c.port)}: a bejövő forgalom mérése nincs bekapcsolva.`);
  },
  'flow-export'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const van = exportCelok(r).find((x) => x.tar === 'ip' && x.cim === c.cel);
    if (!van) return nem(`${c.eszkoz} nem küld adatot a(z) ${c.cel} gyűjtőnek.`);
    if (van.port !== c.port) return nem(`${c.eszkoz}: a gyűjtő portja ${c.port}, nem ${van.port}.`);
    if (c.verzio && van.verzio !== String(c.verzio)) return nem(`${c.eszkoz}: a gyűjtő ${c.verzio}-es verziót vár, nem ${van.verzio}-öset.`);
    return jo(`${c.eszkoz} → ${c.cel}:${c.port}, v${van.verzio}.`);
  },
  'flow-monitor'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const p = r.portok.find((x) => x.nev === c.port);
    const nev = p && (p.monitorBe || p.monitorKi);
    const m = nev && r.flow && r.flow.monitorok[nev];
    if (!m) return nem(`${c.eszkoz} ${rovid(c.port)}: nincs flow monitor a porton.`);
    const e = m.exporter && r.flow.exporterek[m.exporter];
    return m.rekord && e && e.cel ? jo(`${c.eszkoz} ${rovid(c.port)}: ${nev} monitor exporterrel.`) : nem(`${c.eszkoz}: a(z) ${nev} monitorhoz rekord és beállított exporter is kell.`);
  },
  gyujto(f, c) {
    const pc = f.eszkoz(c.szerver);
    const van = Object.values(pc.netflow || {}).some((x) => x.forras === c.forras && (!c.cel || x.cel === c.cel));
    return van ? jo(`${c.szerver} megkapta a ${c.forras} forgalmának adatait.`) : nem(`${c.szerver} még nem kapott adatot a ${c.forras} forgalmáról.`);
  },
  'top-talkers'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const t = r.flow && r.flow.top;
    return t && t.n && t.rendez ? jo(`${c.eszkoz}: top ${t.n}, rendezés: ${t.rendez}.`) : nem(`${c.eszkoz}: az ip flow-top-talkers alatt kell a top és a sort-by.`);
  },
  'port-letiltva'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    return portKeres(sw, c.port).leallitva ? jo(`${c.eszkoz} ${rovid(c.port)} le van kapcsolva.`) : nem(`${c.eszkoz} ${rovid(c.port)} még működik.`);
  },
};
