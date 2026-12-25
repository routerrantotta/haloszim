/**
 * Port security célok (v0.28).
 *   portsec          { eszkoz, port, max?, mod?, sticky?, aging?, agingTipus? } – a port security be van kapcsolva, a megadott beállításokkal
 *   portsec-cim      { eszkoz, port, pc, fajta? } – a PC címe a port biztonságos címei közt (fajta: sticky | configured | dynamic)
 *   portsec-sertes   { eszkoz, port } – volt már sértés a porton (a tanuló kipróbálta a védelmet)
 *   portsec-recovery { eszkoz, idokoz? } – errdisable recovery cause psecure-violation
 *   portsec-letiltva { eszkoz, portok: [] } – a használaton kívüli portok le vannak tiltva
 *   mt-rogzites      { eszkoz, port, pc } – MikroTik: statikus host-sor, learn=no, unknown-unicast-flood=no
 *   mt-hidszuro      { eszkoz, port, pc, talalat? } – MikroTik: a porton csak a PC címe mehet (forward, drop a többi);
 *                    talalat: a szabály már dobott el keretet (kipróbálták)
 */

import { portKeres } from '../modell/switch.js';
import { psCimek } from '../mag/portbiztonsag.js';
import { hidPortja, hidMacTabla } from '../mag/hid.js';
import { macPontos } from '../mag/ethernet.js';

const rovid = (nev) => nev.replace(/^FastEthernet/, 'Fa').replace(/^GigabitEthernet/, 'Gi');
const gyari = (f, pc) => { const g = f.eszkoz(pc); return g.gyariMac || g.mac; };
const jo = (megjegyzes) => ({ ok: true, megjegyzes });
const nem = (megjegyzes) => ({ ok: false, megjegyzes });

function cisco(f, c) {
  const sw = f.eszkoz(c.eszkoz);
  const p = portKeres(sw, c.port);
  return { sw, p, ps: p.ps, hol: `${c.eszkoz} ${rovid(p.nev)}` };
}

export const PORTSEC_CELOK = {
  portsec(f, c) {
    const { p, ps, hol } = cisco(f, c);
    if (!ps || !ps.be) {
      if (f.eszkoz(c.eszkoz).gyarto === 'juniper') return nem(`${hol}: nincs MAC-korlát a porton (switch-options … interface-mac-limit).`);
      return nem(`${hol}: nincs bekapcsolva a port security (${p.mod === 'access' || p.mod === 'trunk' ? '„switchport port-security”' : 'előbb „switchport mode access”'}).`);
    }
    const hibak = [];
    if (c.max !== undefined && ps.max !== c.max) hibak.push(`a maximum ${ps.max} (${c.max} kellene)`);
    if (c.mod !== undefined && ps.mod !== c.mod) hibak.push(`a violation mód ${ps.mod} (${c.mod} kellene)`);
    if (c.sticky !== undefined && ps.sticky !== c.sticky) hibak.push('nincs bekapcsolva a sticky tanulás');
    if (c.aging !== undefined && ps.agingIdo !== c.aging) hibak.push(`az aging idő ${ps.agingIdo} perc (${c.aging} kellene)`);
    if (c.agingTipus !== undefined && ps.agingTipus !== c.agingTipus) hibak.push(`az aging típusa ${ps.agingTipus} (${c.agingTipus} kellene)`);
    return hibak.length ? nem(`${hol}: ${hibak.join(', ')}.`) : jo(`${hol}: a port security be van állítva.`);
  },

  'portsec-cim'(f, c) {
    const { sw, p, ps, hol } = cisco(f, c);
    const mac = gyari(f, c.pc);
    if (!ps || !ps.be) return nem(`${hol}: nincs bekapcsolva a port security.`);
    const a = psCimek(sw, p).find((x) => x.mac === mac);
    if (!a) return nem(`${hol}: a(z) ${c.pc} címe (${macPontos(mac)}) nincs a biztonságos címek között.`);
    if (c.fajta && a.tipus !== c.fajta) return nem(`${hol}: a ${c.pc} címe ${a.tipus} típusú (${c.fajta} kellene).`);
    return jo(`${hol}: a(z) ${c.pc} címe biztonságos cím.`);
  },

  'portsec-sertes'(f, c) {
    const { ps, hol } = cisco(f, c);
    return ps && ps.volt ? jo(`${hol}: volt sértés – a védelem működött.`) : nem(`${hol}: még nem volt sértés; próbáld ki idegen MAC-címmel.`);
  },

  'portsec-recovery'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (!sw.psRecovery) return nem(`${c.eszkoz}: nincs „errdisable recovery cause psecure-violation”.`);
    if (c.idokoz !== undefined && sw.stp.errdisable.idokoz !== c.idokoz) return nem(`${c.eszkoz}: a recovery időköz ${sw.stp.errdisable.idokoz} mp (${c.idokoz} kellene).`);
    return jo(`${c.eszkoz}: az automatikus helyreállítás be van állítva.`);
  },

  'portsec-letiltva'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const rossz = c.portok.filter((n) => !portKeres(sw, n).leallitva);
    return rossz.length ? nem(`${c.eszkoz}: még nincs letiltva: ${rossz.map(rovid).join(', ')}.`) : jo(`${c.eszkoz}: a nem használt port(ok) le vannak tiltva.`);
  },

  'mt-rogzites'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const mac = gyari(f, c.pc);
    const hibak = [];
    const sorok = hidMacTabla(sw).filter((b) => b.statikus && b.mac === mac);
    if (!sorok.some((b) => b.port === c.port)) hibak.push(`nincs statikus host-sor a(z) ${c.pc} címére ezen a porton`);
    const hp = hidPortja(sw, c.port);
    if (!hp) return nem(`${c.eszkoz}: ${c.port} nincs a bridge-ben.`);
    if (hp.tanulas !== 'no') hibak.push('a porton még megy a tanulás (learn=no kellene)');
    if (hp.ismeretlenElaraszt !== false) hibak.push('unknown-unicast-flood=no hiányzik');
    return hibak.length ? nem(`${c.eszkoz} ${c.port}: ${hibak.join(', ')}.`) : jo(`${c.eszkoz} ${c.port}: a(z) ${c.pc} címe rögzítve.`);
  },

  'mt-hidszuro'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const mac = gyari(f, c.pc);
    const sz = (sw.hidSzurok || []).find((s) => !s.letiltva && s.lanc === 'forward' && s.beIf === c.port && s.muvelet === 'drop'
      && s.srcMac && s.srcMac.neg && s.srcMac.mac === mac && s.srcMac.maszk === 'ffffffffffff');
    if (!sz) return nem(`${c.eszkoz} ${c.port}: nincs működő bridge-szűrő, amely a(z) ${c.pc} címén kívül mindent eldob (chain=forward, src-mac-address=!…, action=drop).`);
    if (c.talalat && !sz.csomag) return nem(`${c.eszkoz} ${c.port}: a szabály még nem dobott el semmit; próbáld ki idegen MAC-címmel.`);
    return jo(`${c.eszkoz} ${c.port}: a bridge-szűrő működik.`);
  },
};
