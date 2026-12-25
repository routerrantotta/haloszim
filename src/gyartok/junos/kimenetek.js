/**
 * Junos-szerű kimenetek: a konfiguráció kapcsos zárójeles és „set” alakja, az összevetés és a show parancsok.
 * A formák forrásai: docs/forrasok.md (valódi eszközön még nincsenek ellenőrizve).
 */
import { prefixHossz } from '../../mag/ip.js';

/** Ezek alatt a kulcsszavak alatt a következő szó egy objektum neve: egy sorban írjuk („unit 0 {”). */
const NEVES = new Set(['unit', 'family', 'area', 'route', 'rib', 'interface', 'policy-statement', 'term', 'security-zone', 'rule-set', 'rule', 'from-zone', 'to-zone', 'pool', 'range', 'host', 'probe', 'test', 'policy',
  'vrrp-group', 'vrrp-inet6-group', 'static-ip', 'interface-mac-limit', 'area-range', 'qualified-next-hop', 'neighbor-id', 'md5', 'group', 'neighbor', 'prefix-list', 'as-path', 'user', 'community', 'trap-group', 'file', 'server', 'security-name', 'analyzer', 'instance', 'flow-server', 'template']);

/** Több értéknél: „members [ A B ];”. */
const LISTAS = new Set(['members', 'next-hop', 'export', 'import', 'protocol', 'router', 'name-server',
  'source-address', 'destination-address', 'source-port', 'destination-port', 'icmp-type', 'system-services', 'application']);
// Ezeket a konfiguráció mindig idézőjelben mutatja.
// Szóközös szöveg és titkosított jelszó ($-ral kezdődik) idézőjelben jelenik meg.
const szoveg = (s) => (/\s|^\$/.test(s) ? `"${s}"` : s);

export function setSorok(sorok) {
  return rendez(sorok).map((s) => `set ${s.map(szoveg).join(' ')}`);
}

const FELSO = ['system', 'chassis', 'services', 'interfaces', 'routing-options', 'protocols', 'policy-options', 'vlans'];

function rendez(sorok) {
  const rang = (s) => (FELSO.indexOf(s[0]) + 1) || 99;
  // A termek, NAT- és zónaszabályok sorrendje számít (az első egyezés dönt), ezért ezek a létrehozás sorrendjében maradnak.
  const SORRENDES = ['term', 'rule', 'policy'];
  const termHely = new Map();
  sorok.forEach((s, i) => {
    const t = s.findIndex((x) => SORRENDES.includes(x));
    if (t < 0) return;
    const k = s.slice(0, t + 2).join(' ');
    if (!termHely.has(k)) termHely.set(k, i);
  });
  const hasonlit = (a, b) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] === b[i]) continue;
      if (i && SORRENDES.includes(a[i - 1])) return termHely.get(a.slice(0, i + 1).join(' ')) - termHely.get(b.slice(0, i + 1).join(' '));
      return a[i].localeCompare(b[i], 'en', { numeric: true });
    }
    return a.length - b.length;
  };
  return [...sorok].sort((a, b) => rang(a) - rang(b) || hasonlit(a, b));
}

function fa(sorok) {
  const gyoker = new Map();
  for (const s of rendez(sorok)) {
    let cs = gyoker;
    for (let i = 0; i < s.length; i++) {
      let k = s[i];
      if ((NEVES.has(k) || (k === 'authentication-key' && s[i - 1] === 'ntp') || k === 'msti' || (k === 'vlan' && s[i - 1] === 'vstp') || (k === 'address' && /^inet6?$|family inet6?$/.test(s[i - 1] || ''))) && i + 1 < s.length) k = `${k} ${s[++i]}`;
      if (!cs.has(k)) cs.set(k, new Map());
      cs = cs.get(k);
    }
  }
  return gyoker;
}

/** Ezeknél a kulcsszavaknál a következő szó az érték, nem egy alág. */
const ERTEKES = new Set(['bridge-priority', 'configuration-name', 'revision-level', 'host-name', 'vlan-id', 'members', 'interface-mode', 'description', 'native-vlan-id', 'router-id', 'next-hop',
  'export', 'protocol', 'reference-bandwidth', 'metric', 'priority', 'hello-interval', 'dead-interval', 'interface-type', 'preference',
  'default-metric', 'override-metric', 'transit-area', 'test-interval', 'successive-loss', 'rpm-probe', 'mtu', 'key', 'simple-password',
  'then', 'route-filter', 'l3-interface', 'bridge-priority', 'encrypted-password', 'message', 'class', 'mac', 'aging-timer', 'root-login', 'protocol-version', 'force-version', 'cost', 'mode', 'bpdu-timeout-action',
  'virtual-address', 'virtual-inet6-address', 'virtual-link-local-address', 'authentication-type', 'authentication-key', 'advertise-interval',
  'time-zone', 'type', 'value', 'any', 'daemon', 'location', 'contact', 'authorization', 'version', 'read-view', 'authentication-password', 'privacy-password', 'packet-action', 'recovery-timeout', 'static-mac', 'speed', 'link-mode', 'global-mac-table-aging-time',
  'device-count', '802.3ad', 'minimum-links', 'disable-timeout', 'lacp',
  'autonomous-system', 'type', 'peer-as', 'local-address', 'import', 'local-preference', 'as-path-prepend',
  'network', 'low', 'high', 'router', 'name-server', 'domain-name', 'maximum-lease-time', 'hardware-address', 'ip-address', 'active-server-group',
  'source-address', 'destination-address', 'source-port', 'destination-port', 'icmp-type', 'input', 'output', 'count',
  'system-services', 'application', 'zone', 'prefix', 'port']);

/** Egy csomópont kiírása (tagoló jelekkel). */
function ir(k, gy, behuzas, jel, ki) {
  const be = jel + ' '.repeat(behuzas);
  if (!gy.size) {
    const [elsoSzo, ...maradek] = k.split(' ');
    ki.push(`${be}${maradek.length === 1 && (NEVES.has(elsoSzo) || elsoSzo === 'address') ? k : szoveg(k)};`);
    return;
  }
  const [[egy, alatta]] = gy;
  const levelek = [...gy.values()].every((x) => !x.size);
  if (LISTAS.has(k) && gy.size > 1 && levelek) {
    ki.push(`${be}${k} [ ${[...gy.keys()].join(' ')} ];`);
  } else if (k === 'address' && levelek) {
    for (const cim of gy.keys()) ki.push(`${be}address ${cim};`);
  } else if (gy.size === 1 && !alatta.size && (ERTEKES.has(k) || (k === 'next-hop' && egy === 'self'))) {
    ki.push(`${be}${k} ${szoveg(egy)};`);
  } else {
    ki.push(`${be}${k} {`);
    for (const [k2, gy2] of gy) ir(k2, gy2, behuzas + 4, jel, ki);
    ki.push(`${be}}`);
  }
}

export function konfigSzoveg(sorok) {
  const ki = [];
  for (const [k, gy] of fa(sorok)) ir(k, gy, 0, '', ki);
  return ki;
}

/** show | compare: a jelölt és az érvényes konfiguráció különbsége, szintenként [edit …] fejléccel. */
export function osszevetes(ervenyes, jelolt, szint = []) {
  const ki = [];
  const azonos = (a, b) => JSON.stringify(konfigSzoveg(lapit(a))) === JSON.stringify(konfigSzoveg(lapit(b)));
  const jar = (a, b, ut) => {
    const torolt = [...a].filter(([k]) => !b.has(k));
    const uj = [...b].filter(([k]) => !a.has(k));
    // Megváltozott érték (pl. vlan-id 10 → 11): a régi és az új sor egymás alatt, a szülő fejléce alatt.
    for (const [k, gy] of a) {
      if (ERTEKES.has(k) && b.has(k) && !azonos(gy, b.get(k))) {
        torolt.push([k, gy]);
        uj.push([k, b.get(k)]);
      }
    }
    if (torolt.length || uj.length) {
      ki.push(`[edit${ut.length ? ' ' + ut.join(' ') : ''}]`);
      for (const [k, gy] of torolt) ir(k, gy, 3, '-', ki);
      for (const [k, gy] of uj) ir(k, gy, 3, '+', ki);
    }
    for (const [k, gy] of a) if (!ERTEKES.has(k) && b.has(k) && !azonos(gy, b.get(k))) jar(gy, b.get(k), [...ut, k]);
  };
  const szukit = (f) => szint.reduce((cs, k) => cs.get(k) || new Map(), f);
  jar(szukit(fa(ervenyes)), szukit(fa(jelolt)), szint);
  return ki;
}

/** Fa → sorok (az összehasonlításhoz). */
function lapit(cs, elotag = []) {
  const ki = [];
  for (const [k, gy] of cs) {
    if (!gy.size) ki.push([...elotag, k]);
    else ki.push(...lapit(gy, [...elotag, k]));
  }
  return ki;
}

export const macPontos = (mac) => mac.toLowerCase().match(/../g).join(':');

export function showVlans(sw) {
  const ki = ['', 'Routing instance        VLAN name             Tag          Interfaces'];
  const szamok = Object.keys(sw.vlanok).map(Number).sort((a, b) => a - b);
  for (const v of szamok) {
    const portok = sw.portok.filter((p) => !p.routed && (p.mod === 'trunk'
      ? (!p.engedett || p.engedett.includes(v)) : p.accessVlan === v));
    // Egy gyári switchen 28 port lenne a default VLAN-ban: csak a bekötöttek látszanak.
    const eloPortok = portok.filter((p) => p.fent);
    ki.push(`default-switch          ${sw.vlanok[v].nev.padEnd(22)}${String(v).padEnd(13)}`.trimEnd());
    for (const p of eloPortok) ki.push(`${' '.repeat(59)}${p.nev}.0*`);
  }
  return ki;
}

export function showMacTabla(sw, tabla, mac) {
  const ki = ['', 'MAC flags (S - static MAC, D - dynamic MAC)', '', '',
    `Ethernet switching table : ${tabla.length} entries, ${tabla.length} learned`,
    'Routing instance : default-switch',
    '   Vlan                MAC                 MAC       Age    Logical',
    '   name                address             flags            interface'];
  for (const b of tabla) {
    const nev = sw.vlanok[b.vlan] ? sw.vlanok[b.vlan].nev : String(b.vlan);
    ki.push(`   ${nev.padEnd(20)}${mac(b.mac).padEnd(20)}${(b.ps ? (sw.portok.some((p) => p.nev === b.port && p.ps && p.ps.sticky) ? 'P' : 'D') : b.statikus ? 'S' : 'D').padEnd(10)}-      ${b.port}.0`);
  }
  return ki;
}

export function showInterfacesTerse(sw) {
  const ki = ['Interface               Admin Link Proto    Local                 Remote'];
  const sor = (nev, admin, link, proto = '', cim = '') => ki.push(`${nev.padEnd(24)}${admin.padEnd(6)}${link.padEnd(5)}${proto.padEnd(9)}${cim}`.trimEnd());
  for (const p of sw.portok) {
    const admin = p.leallitva ? 'down' : 'up';
    const link = p.fent ? 'up' : 'down';
    sor(p.nev, admin, link);
    if (p.csatorna) sor(`${p.nev}.0`, admin, p.ecAllapot === 'P' ? 'up' : 'down', 'aenet', `--> ${p.csatorna.po}.0`);
    else if (p.routed) sor(`${p.nev}.0`, admin, link, 'inet', p.ip ? `${p.ip}/${prefixHossz(p.maszk)}` : '');
    else if (p.fent) sor(`${p.nev}.0`, admin, 'up', 'eth-switch');
  }
  if (sw.sviK.length) sor('irb', 'up', 'up');
  for (const s of sw.sviK) sor(s.nev, s.leallitva ? 'down' : 'up', s.fent ? 'up' : 'down', 'inet', s.ip ? `${s.ip}/${prefixHossz(s.maszk)}` : '');
  return ki;
}
