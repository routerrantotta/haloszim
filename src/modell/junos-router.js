/**
 * Juniper (SRX300 jellegű) router: ge-0/0/0–0/0/7 portok és lo0.
 *
 * A Cisco-router objektumára épül (a gyártófüggetlen motor azt ismeri). A tanuló „set” sorokat ír
 * a jelölt konfigurációba; a commit után ez a modul számolja ki belőlük a router állapotát.
 */
import { ujRouter4331, ujRouterPort, ujOspf, ujOspfPort, ujRip, portBeszur } from './router.js';
import { alatta } from './junos.js';
import { ujAlinterfesz } from '../mag/alinterfesz.js';
import { portValtozott } from '../mag/halozat.js';
import { ospfValtozott, ospfTorol } from '../mag/ospf.js';
import { utFigyeloIndit } from '../mag/utfigyelo.js';
import { bgpValtozott } from '../mag/bgp.js';
import { ciscoKliensBe, ciscoKliensKi, ujPool } from '../mag/dhcp.js';
import { ipSzam, ipSzoveg, maszkSzoveg, halozatSzam } from '../mag/ip.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat, linkLocalE, eui64LinkLocal } from '../mag/ipv6.js';
import { flow } from '../mag/netflow.js';
import { ripValtozott } from '../mag/rip.js';
import { ntp, naploz, snmp, ntpValtozott, SYSLOG_SZINT } from '../mag/felugyelet.js';
import { csoportKeres, csoportLetrehoz, csoportTorol, vmac, fhrpValtozott } from '../mag/fhrp.js';

/** A Junos alapértelmezett preferenciái. */
export const JUNOS_STATIKUS = 5;

function fizikaiPort(hostname, i) {
  const nev = `ge-0/0/${i}`;
  const p = ujRouterPort(hostname, 'GigabitEthernet', `0/0/${i}`, nev, nev);
  p.leallitva = false; // a Junosban a port gyárilag be van kapcsolva
  p.proxyArp = false;
  return p;
}

export function ujJunosRouter(b = {}) {
  const hostname = b.hostname || 'router';
  const r = ujRouter4331({ hostname });
  r.gyarto = 'juniper';
  r.modell = 'srx300';
  r.portok = [];
  for (let i = 0; i < 8; i++) r.portok.push(fizikaiPort(hostname, i));
  const alap = [['system', 'host-name', hostname]];
  r.junos = {
    ervenyes: alap, jelolt: alap.map((s) => [...s]), elozmeny: [], megerosites: null,
    ellenoriz: routerEllenorzes, alkalmaz: routerAlkalmaz, // a commit ezeket használja
  };
  return r;
}

const ertek = (c, ...ut) => {
  const s = alatta(c, ut).find((x) => x.length === ut.length + 1);
  return s ? s[ut.length] : undefined;
};
const ertekek = (c, ...ut) => alatta(c, ut).filter((x) => x.length === ut.length + 1).map((x) => x[ut.length]);
const nevek = (c, ...ut) => [...new Set(alatta(c, ut).filter((s) => s.length > ut.length).map((s) => s[ut.length]))];
const van = (c, ...ut) => alatta(c, ut).length > 0;

/** Interfésznév a konfigurációban („ge-0/0/0.10”) → a motor portneve. */
export const portNev = (n) => n.replace(/\.0$/, '');
/** A motor portneve → Junos logikai interfésznév. */
export const logikaiNev = (n) => (n.includes('.') ? n : `${n}.0`);

const ZONAK = ['security', 'zones', 'security-zone'];
const SZAB = ['security', 'policies', 'from-zone'];
const CIMEK = ['security', 'address-book', 'global', 'address'];
const NAT = ['security', 'nat'];

function biztonsagEllenorzes(c, hibak) {
  const zona = (z, hely) => { if (!van(c, ...ZONAK, z)) hibak.push(hely, `  Security zone ${z} must be defined`); };
  for (const honnan of nevek(c, ...SZAB)) {
    for (const hova of nevek(c, ...SZAB, honnan, 'to-zone')) {
      const alap = [...SZAB, honnan, 'to-zone', hova, 'policy'];
      for (const p of nevek(c, ...alap)) {
        const hely = `[edit security policies from-zone ${honnan} to-zone ${hova} policy ${p}]`;
        zona(honnan, hely);
        zona(hova, hely);
        for (const m of ['source-address', 'destination-address', 'application']) {
          if (!van(c, ...alap, p, 'match', m)) hibak.push(hely, `  Missing mandatory statement: match ${m}`);
        }
        for (const m of ['source-address', 'destination-address']) {
          for (const a of ertekek(c, ...alap, p, 'match', m)) if (a !== 'any' && !van(c, ...CIMEK, a)) hibak.push(hely, `  address ${a} must be defined in the address book`);
        }
        if (!van(c, ...alap, p, 'then')) hibak.push(hely, '  Missing mandatory statement: then');
      }
    }
  }
  for (const fajta of ['static', 'source', 'destination']) {
    for (const rs of nevek(c, ...NAT, fajta, 'rule-set')) {
      const ut = [...NAT, fajta, 'rule-set', rs];
      const hely = `[edit security nat ${fajta} rule-set ${rs}]`;
      const oldalak = fajta === 'source' ? ['from', 'to'] : ['from'];
      for (const o of oldalak) {
        const z = ertek(c, ...ut, o, 'zone');
        if (!z) hibak.push(hely, `  Missing mandatory statement: ${o} zone`);
        else zona(z, hely);
      }
      for (const rule of nevek(c, ...ut, 'rule')) {
        const then = [...ut, 'rule', rule, 'then'];
        if (!van(c, ...then) || !van(c, ...ut, 'rule', rule, 'match')) hibak.push(`${hely.slice(0, -1)} rule ${rule}]`, '  Missing mandatory statement: match és then is kell');
        const pool = ertek(c, ...then, `${fajta}-nat`, 'pool');
        if (pool && !van(c, ...NAT, fajta, 'pool', pool, 'address')) hibak.push(`${hely.slice(0, -1)} rule ${rule}]`, `  Pool ${pool} referenced but not defined`);
      }
    }
  }
}

/** security zones / policies / nat → a motor beállításai. */
function biztonsagBeallit(r, c) {
  const zonak = {};
  for (const z of nevek(c, ...ZONAK)) {
    const ut = [...ZONAK, z];
    const portok = nevek(c, ...ut, 'interfaces');
    const gyujt = (mit) => [...new Set([...ertekek(c, ...ut, 'host-inbound-traffic', mit), ...portok.flatMap((p) => ertekek(c, ...ut, 'interfaces', p, 'host-inbound-traffic', mit))])];
    zonak[z] = { portok: portok.map(portNev), szolgaltatasok: gyujt('system-services'), protokollok: gyujt('protocols') };
  }
  const regi = (r.junosBiztonsag && r.junosBiztonsag.szabalyok) || [];
  const cim = (a) => (a === 'any' ? 'any' : ertek(c, ...CIMEK, a));
  const szabalyok = [];
  for (const honnan of nevek(c, ...SZAB)) {
    for (const hova of nevek(c, ...SZAB, honnan, 'to-zone')) {
      const alap = [...SZAB, honnan, 'to-zone', hova, 'policy'];
      for (const nev of nevek(c, ...alap)) {
        const m = [...alap, nev, 'match'];
        const elozo = regi.find((x) => x.honnan === honnan && x.hova === hova && x.nev === nev);
        szabalyok.push({
          honnan, hova, nev, forras: ertekek(c, ...m, 'source-address').map(cim), cel: ertekek(c, ...m, 'destination-address').map(cim),
          alkalmazas: ertekek(c, ...m, 'application'), muvelet: van(c, ...alap, nev, 'then', 'permit') ? 'permit' : 'deny',
          talalat: elozo ? elozo.talalat : 0,
        });
      }
    }
  }
  r.junosBiztonsag = { zonak, szabalyok };

  const nat = { statikus: [], cel: [], forras: [] };
  const szabalyai = (fajta) => nevek(c, ...NAT, fajta, 'rule-set').flatMap((rs) => {
    const ut = [...NAT, fajta, 'rule-set', rs];
    return nevek(c, ...ut, 'rule').map((rule) => ({ rs, rule, honnan: ertek(c, ...ut, 'from', 'zone'), hova: ertek(c, ...ut, 'to', 'zone'), m: [...ut, 'rule', rule, 'match'], t: [...ut, 'rule', rule, 'then'] }));
  });
  const csupasz = (s) => s && s.split('/')[0];
  for (const x of szabalyai('static')) {
    const cimKint = csupasz(ertek(c, ...x.m, 'destination-address'));
    const belso = csupasz(ertek(c, ...x.t, 'static-nat', 'prefix'));
    if (cimKint && belso) nat.statikus.push({ zona: x.honnan, cim: cimKint, belso, rs: x.rs, nev: x.rule });
  }
  for (const x of szabalyai('destination')) {
    const pool = ertek(c, ...x.t, 'destination-nat', 'pool');
    const cimKint = csupasz(ertek(c, ...x.m, 'destination-address'));
    if (!pool || !cimKint) continue;
    const p = [...NAT, 'destination', 'pool', pool, 'address'];
    const [ujCim] = nevek(c, ...p);
    const ujPort = ertek(c, ...p, ujCim, 'port');
    const port = ertek(c, ...x.m, 'destination-port');
    nat.cel.push({ zona: x.honnan, cim: cimKint, port: port ? Number(port) : null, ujCim: csupasz(ujCim), ujPort: ujPort ? Number(ujPort) : null, rs: x.rs, nev: x.rule, pool });
  }
  for (const x of szabalyai('source')) {
    const pool = ertek(c, ...x.t, 'source-nat', 'pool');
    let cimek = [];
    if (pool) {
      const p = [...NAT, 'source', 'pool', pool, 'address'];
      for (const also of nevek(c, ...p)) {
        const a = ipSzam(csupasz(also));
        const b = ipSzam(csupasz(ertek(c, ...p, also, 'to') || also));
        for (let n = a; n <= b && cimek.length < 256; n++) cimek.push(ipSzoveg(n));
      }
    }
    nat.forras.push({
      honnan: x.honnan, hova: x.hova, forrasok: ertekek(c, ...x.m, 'source-address'), celok: ertekek(c, ...x.m, 'destination-address'),
      mod: van(c, ...x.t, 'source-nat', 'interface') ? 'interface' : pool ? 'pool' : 'off', cimek,
      portNelkul: !!pool && van(c, ...NAT, 'source', 'pool', pool, 'port', 'no-translation'), rs: x.rs, nev: x.rule, pool,
    });
  }
  r.junosNat = nat.statikus.length || nat.cel.length || nat.forras.length ? nat : null;
}

const SZUROK = ['firewall', 'family', 'inet', 'filter'];
const POOL = ['access', 'address-assignment', 'pool'];
const RELAY = ['forwarding-options', 'dhcp-relay'];
const DHCPSRV = ['system', 'services', 'dhcp-local-server', 'group'];

/** A DHCP-beállítás ellenőrzése commitkor. */
function dhcpEllenorzes(c, hibak) {
  for (const n of nevek(c, ...POOL)) {
    const ut = [...POOL, n, 'family', 'inet'];
    if (!ertek(c, ...ut, 'network')) hibak.push(`[edit access address-assignment pool ${n}]`, '  Missing mandatory statement: family inet network');
    for (const rg of nevek(c, ...ut, 'range')) {
      const also = ertek(c, ...ut, 'range', rg, 'low');
      const felso = ertek(c, ...ut, 'range', rg, 'high');
      if (!also || !felso || ipSzam(also) > ipSzam(felso)) hibak.push(`[edit access address-assignment pool ${n} family inet range ${rg}]`, '  [Szimulátor] A tartományhoz low és high is kell (low ≤ high).');
    }
    for (const h of nevek(c, ...ut, 'host')) {
      if (!ertek(c, ...ut, 'host', h, 'hardware-address') || !ertek(c, ...ut, 'host', h, 'ip-address')) hibak.push(`[edit access address-assignment pool ${n} family inet host ${h}]`, '  [Szimulátor] A fix címhez hardware-address és ip-address is kell.');
    }
  }
  const aktiv = ertek(c, ...RELAY, 'active-server-group');
  if (aktiv && !van(c, ...RELAY, 'server-group', aktiv)) hibak.push('[edit forwarding-options dhcp-relay active-server-group]', `  server-group ${aktiv} referenced but not defined`);
  for (const g of nevek(c, ...RELAY, 'group')) {
    if (!aktiv && !ertek(c, ...RELAY, 'group', g, 'active-server-group')) hibak.push(`[edit forwarding-options dhcp-relay group ${g}]`, '  [Szimulátor] Add meg, melyik szervercsoport az aktív: active-server-group <név>.');
  }
}

/** A commit ellenőrzése. */
function flowEllenorzes(c, hibak) {
  for (const nev of nevek(c, 'forwarding-options', 'sampling', 'instance')) {
    const ut = ['forwarding-options', 'sampling', 'instance', nev, 'family', 'inet', 'output', 'flow-server'];
    for (const cim of nevek(c, ...ut)) {
      const hely = `[edit forwarding-options sampling instance ${nev} family inet output flow-server ${cim}]`;
      const v9 = ertek(c, ...ut, cim, 'version9', 'template');
      if (v9 !== undefined && ertek(c, ...ut, cim, 'version') !== undefined) hibak.push(hely, '  version and version9 cannot both be configured');
      if (v9 !== undefined && !van(c, 'services', 'flow-monitoring', 'version9', 'template', v9)) hibak.push(hely, `  Template ${v9} is not defined under services flow-monitoring`);
    }
  }
}

export function routerEllenorzes(c) {
  const hibak = [];
  for (const n of nevek(c, 'interfaces')) {
    const tag = van(c, 'interfaces', n, 'vlan-tagging');
    for (const u of nevek(c, 'interfaces', n, 'unit')) {
      const hely = `[edit interfaces ${n} unit ${u}]`;
      const vid = ertek(c, 'interfaces', n, 'unit', u, 'vlan-id');
      const csalad = van(c, 'interfaces', n, 'unit', u, 'family');
      if (!tag && u !== '0') hibak.push(hely, '  Only unit 0 is valid for this encapsulation');
      if (!tag && vid !== undefined) hibak.push(hely, '  vlan-id can only be set on vlan-tagging interfaces');
      if (tag && csalad && vid === undefined) hibak.push(hely, '  VLAN-ID must be specified on tagged ethernet interfaces');
    }
    const cimek = alatta(c, ['interfaces', n, 'unit']).filter((s) => s[4] === 'family' && s[5] === 'inet' && s[6] === 'address');
    const egysegek = [...new Set(cimek.map((s) => `${s[3]} ${s[7]}`))].map((x) => x.split(' ')[0]);
    if (new Set(egysegek).size !== egysegek.length) {
      hibak.push(`[edit interfaces ${n}]`, '  [Szimulátor] Egy egységen egy IPv4-cím lehet: a régit töröld (delete … address).');
    }
  }
  for (const cs of ['ospf', 'ospf3']) {
    for (const nev of ertekek(c, 'protocols', cs, 'export')) {
      if (!van(c, 'policy-options', 'policy-statement', nev)) hibak.push(`[edit protocols ${cs} export]`, `  Policy error: Policy ${nev} referenced but not defined`);
    }
  }
  const bgp = ['protocols', 'bgp'];
  if (van(c, ...bgp)) {
    if (!van(c, 'routing-options', 'autonomous-system')) hibak.push('[edit protocols bgp]', '  Error in neighbor configuration: autonomous-system must be configured (routing-options)');
    for (const g of nevek(c, ...bgp, 'group')) {
      const gu = [...bgp, 'group', g];
      const tipus = ertek(c, ...gu, 'type');
      if (!tipus) hibak.push(`[edit protocols bgp group ${g}]`, '  [Szimulátor] Add meg a csoport típusát: type internal vagy type external.');
      if (tipus === 'external') {
        for (const n of nevek(c, ...gu, 'neighbor')) {
          if (!van(c, ...gu, 'peer-as') && !van(c, ...gu, 'neighbor', n, 'peer-as')) hibak.push(`[edit protocols bgp group ${g} neighbor ${n}]`, '  Peer AS number must be configured for an external peer');
        }
      }
      const hivatkozott = [...['import', 'export'].flatMap((m) => [...ertekek(c, ...gu, m), ...nevek(c, ...gu, 'neighbor').flatMap((n) => ertekek(c, ...gu, 'neighbor', n, m))])];
      for (const nev of hivatkozott) {
        if (!van(c, 'policy-options', 'policy-statement', nev)) hibak.push(`[edit protocols bgp group ${g}]`, `  Policy error: Policy ${nev} referenced but not defined`);
      }
    }
  }
  for (const nev of nevek(c, 'policy-options', 'policy-statement')) {
    for (const s of alatta(c, ['policy-options', 'policy-statement', nev])) {
      const i = s.indexOf('from') + 1;
      if (i && (s[i] === 'prefix-list' || s[i] === 'as-path') && !van(c, 'policy-options', s[i], s[i + 1])) {
        hibak.push(`[edit policy-options policy-statement ${nev}]`, `  Policy error: ${s[i]} ${s[i + 1]} referenced but not defined`);
      }
    }
  }
  dhcpEllenorzes(c, hibak);
  biztonsagEllenorzes(c, hibak);
  for (const n of nevek(c, 'interfaces')) {
    for (const u of nevek(c, 'interfaces', n, 'unit')) {
      for (const irany of ['input', 'output']) {
        const sz = ertek(c, 'interfaces', n, 'unit', u, 'family', 'inet', 'filter', irany);
        if (sz && !van(c, ...SZUROK, sz)) hibak.push(`[edit interfaces ${n} unit ${u} family inet filter]`, `  filter ${sz} referenced but not defined`);
      }
    }
  }
  flowEllenorzes(c, hibak);
  return hibak;
}

function portBeallit(r, p, c, ut) {
  const inet = ertek(c, ...ut, 'family', 'inet', 'address');
  if (inet) {
    const [cim, h] = inet.split('/');
    p.ip = cim;
    p.maszk = maszkSzoveg(h === undefined ? 32 : Number(h));
  } else if (!(p.dhcpKliens && van(c, ...ut, 'family', 'inet', 'dhcp'))) {
    // A DHCP-vel kapott címet a commit nem törli.
    p.ip = '';
    p.maszk = '';
  }
  p.ipv6 = [];
  p.linkLocal = '';
  for (const x of ertekek(c, ...ut, 'family', 'inet6', 'address')) {
    const [cim, h] = x.split('/');
    const a = ipv6Elemez(cim);
    if (linkLocalE(a)) p.linkLocal = ipv6Szoveg(a);
    else p.ipv6.push({ cim: ipv6Szoveg(a), hossz: h === undefined ? 128 : Number(h) });
  }
  p.ipv6Be = van(c, ...ut, 'family', 'inet6');
  const m6 = ertek(c, ...ut, 'family', 'inet6', 'mtu');
  p.mtu6 = m6 ? Number(m6) : null;
  const m4 = ertek(c, ...ut, 'family', 'inet', 'mtu');
  p.mtu = m4 ? Number(m4) : null;
}

/** Statikus ARP (interfaces … address … arp), proxy ARP és az élettartam (system arp aging-timer). */
function arpBeallit(r, c) {
  r.junosUzenet = ertek(c, 'system', 'login', 'message') || '';
  r.junosRoot = ertek(c, 'system', 'root-authentication', 'encrypted-password') || '';
  const perc = Number(ertek(c, 'system', 'arp', 'aging-timer') || 20);
  for (const [ip, b] of Object.entries(r.arpTabla)) if (b.statikus) delete r.arpTabla[ip];
  for (const p of r.portok) {
    const [n, u = '0'] = p.nev.split('.');
    const ut = ['interfaces', n, 'unit', u];
    p.arpIdo = perc * 60;
    p.proxyArp = van(c, ...ut, 'proxy-arp');
    for (const cim of nevek(c, ...ut, 'family', 'inet', 'address')) {
      const arp = [...ut, 'family', 'inet', 'address', cim, 'arp'];
      for (const ip of nevek(c, ...arp)) {
        const mac = ertek(c, ...arp, ip, 'mac');
        if (mac) r.arpTabla[ip] = { mac: mac.replace(/:/g, '').toLowerCase(), port: p.nev, ido: 0, statikus: true };
      }
    }
  }
}

function interfeszek(r, c) {
  const valtozott = [];
  const kellAl = new Set();
  for (const p of r.portok.filter((x) => !x.al && x.tipus !== 'Loopback')) {
    const ut = ['interfaces', p.nev];
    const tag = van(c, ...ut, 'vlan-tagging');
    portBeallit(r, p, c, tag ? [...ut, 'unit', '-'] : [...ut, 'unit', '0']);
    p.leiras = ertek(c, ...ut, 'description') || '';
    const le = van(c, ...ut, 'disable');
    if (p.leallitva !== le) {
      p.leallitva = le;
      valtozott.push(p);
    }
    if (!tag) continue;
    for (const u of nevek(c, ...ut, 'unit')) {
      const vid = ertek(c, ...ut, 'unit', u, 'vlan-id');
      if (vid === undefined) continue;
      const nev = `${p.nev}.${u}`;
      let al = r.portok.find((x) => x.nev === nev);
      if (!al) {
        al = ujAlinterfesz(r, p, nev, nev);
        al.proxyArp = false;
        portBeszur(r, al);
      }
      al.vlan = Number(vid);
      al.leallitva = van(c, ...ut, 'unit', u, 'disable');
      portBeallit(r, al, c, [...ut, 'unit', u]);
      kellAl.add(nev);
    }
  }
  // lo0
  let lo = r.portok.find((x) => x.nev === 'lo0');
  if (van(c, 'interfaces', 'lo0')) {
    if (!lo) {
      lo = ujRouterPort(r.hostname, 'Loopback', '0', 'lo0', 'lo0');
      lo.fent = true;
      portBeszur(r, lo);
    }
    portBeallit(r, lo, c, ['interfaces', 'lo0', 'unit', '0']);
  } else if (lo) {
    lo.ip = '';
    lo.ipv6 = [];
    lo.ipv6Be = false;
    ospfValtozott(r);
    r.portok = r.portok.filter((x) => x !== lo);
  }
  const torlendo = r.portok.filter((x) => x.al && !kellAl.has(x.nev));
  if (torlendo.length) {
    for (const p of torlendo) {
      p.ip = '';
      p.ipv6 = [];
      p.ipv6Be = false;
      p.vlan = null;
    }
    ospfValtozott(r);
    r.portok = r.portok.filter((x) => !torlendo.includes(x));
  }
  return valtozott;
}

export function statikusUtak(r, c) {
  r.statikus = [];
  r.statikus6 = [];
  const beolvas = (ut, v6) => {
    for (const cel of nevek(c, ...ut)) {
      const [cim, h] = cel.split('/');
      const hossz = Number(h);
      const alapPref = ertek(c, ...ut, cel, 'preference');
      const uj = (kov, pref, ifesz) => {
        const interfesz = ifesz ? portNev(ifesz) : undefined;
        const ad = Number(pref ?? alapPref ?? JUNOS_STATIKUS);
        if (v6) r.statikus6.push({ prefix: `${ipv6Szoveg(ipv6Halozat(ipv6Elemez(cim), hossz))}/${hossz}`, kovetkezo: kov ? ipv6Szoveg(ipv6Elemez(kov)) : undefined, interfesz, ad });
        else r.statikus.push({ halozat: ipSzoveg(halozatSzam(ipSzam(cim), hossz)), maszk: maszkSzoveg(hossz), kovetkezo: kov, interfesz, ad });
      };
      const cimE = (x) => (v6 ? !!ipv6Elemez(x) : /^\d+\.\d+\.\d+\.\d+$/.test(x));
      for (const nh of ertekek(c, ...ut, cel, 'next-hop')) {
        if (cimE(nh)) uj(nh);
        else uj(undefined, undefined, nh);
      }
      for (const nh of nevek(c, ...ut, cel, 'qualified-next-hop')) {
        const q = [...ut, cel, 'qualified-next-hop', nh];
        uj(nh, ertek(c, ...q, 'preference'), ertek(c, ...q, 'interface'));
      }
    }
  };
  beolvas(['routing-options', 'static', 'route'], false);
  beolvas(['routing-options', 'rib', 'inet6.0', 'static', 'route'], true);
}

/** services rpm (próbaping) + services ip-monitoring (tartalék útvonal, ha a próba sikertelen). */
function figyeles(r, c) {
  const regi = r.slak || {};
  r.slak = {};
  r.trackek = {};
  for (const probe of nevek(c, 'services', 'rpm', 'probe')) {
    for (const test of nevek(c, 'services', 'rpm', 'probe', probe, 'test')) {
      const ut = ['services', 'rpm', 'probe', probe, 'test', test];
      const cel = ertek(c, ...ut, 'target', 'address');
      if (!cel) continue;
      const kulcs = `${probe}/${test}`;
      const elozo = regi[kulcs] && regi[kulcs].cel === cel ? regi[kulcs] : { siker: 0, hiba: 0, kovetkezoIdo: 0 };
      r.slak[kulcs] = Object.assign(elozo, {
        cel, probe, forras: null, idozitett: true,
        gyakorisag: Number(ertek(c, ...ut, 'test-interval') || 5),
        tures: Number(ertek(c, ...ut, 'thresholds', 'successive-loss') || 3),
      });
    }
  }
  r.ipFigyeles = [];
  for (const nev of nevek(c, 'services', 'ip-monitoring', 'policy')) {
    const ut = ['services', 'ip-monitoring', 'policy', nev];
    const probe = ertek(c, ...ut, 'match', 'rpm-probe');
    const utak = [...ut, 'then', 'preferred-route', 'route'];
    for (const cel of nevek(c, ...utak)) {
      const nh = ertek(c, ...utak, cel, 'next-hop');
      if (!nh || !probe) continue;
      const [cim, h] = cel.split('/');
      const kulcs = `${nev}|${probe}`;
      r.trackek[kulcs] = { tipus: 'rpm-hiba', probe };
      r.statikus.push({ halozat: ipSzoveg(halozatSzam(ipSzam(cim), Number(h))), maszk: maszkSzoveg(Number(h)), kovetkezo: nh, ad: 1, track: kulcs, monitor: true });
      r.ipFigyeles.push({ nev, probe, cel, nh });
    }
  }
  if (Object.keys(r.slak).length && r.halozat) utFigyeloIndit(r.halozat);
}

const teruletSzam = (a) => ipSzam(a) >>> 0;

function ospfFolyamat(r, c, cs) {
  const proto = cs === 4 ? 'ospf' : 'ospf3';
  const kulcs = cs === 4 ? 'ospf' : 'ospf6';
  for (const p of r.portok) p[kulcs] = Object.assign(ujOspfPort(), { prioritas: 128 });
  const teruletek = nevek(c, 'protocols', proto, 'area');
  if (!teruletek.length) {
    r[kulcs] = null;
    return;
  }
  const o = ujOspf(1);
  o.routerId = ertek(c, 'routing-options', 'router-id') || '';
  const ref = ertek(c, 'protocols', proto, 'reference-bandwidth');
  if (ref) {
    const m = /^(\d+)([kmg]?)$/i.exec(ref);
    const szorzo = { '': 1e-6, k: 1e-3, m: 1, g: 1000 }[m[2].toLowerCase()];
    o.referencia = Number(m[1]) * szorzo;
  }
  const irT = (T) => {
    if (!o.teruletek[T]) o.teruletek[T] = { tipus: '', nincsOsszegzes: false, alapKoltseg: null, nssaAlap: false, tartomanyok: [], virtualLink: [] };
    return o.teruletek[T];
  };
  for (const a of teruletek) {
    const T = teruletSzam(a);
    const ut = ['protocols', proto, 'area', a];
    for (const tipus of ['stub', 'nssa']) {
      if (!van(c, ...ut, tipus)) continue;
      const t = irT(T);
      t.tipus = tipus;
      t.nincsOsszegzes = van(c, ...ut, tipus, 'no-summaries');
      const m = tipus === 'stub' ? ertek(c, ...ut, 'stub', 'default-metric') : ertek(c, ...ut, 'nssa', 'default-lsa', 'default-metric');
      t.alapKoltseg = m ? Number(m) : null;
      if (tipus === 'nssa') t.nssaAlap = !!m && !t.nincsOsszegzes;
    }
    for (const prefix of nevek(c, ...ut, 'area-range')) {
      const koltseg = ertek(c, ...ut, 'area-range', prefix, 'override-metric');
      irT(T).tartomanyok.push({ prefix, nemHirdet: van(c, ...ut, 'area-range', prefix, 'restrict'), koltseg: koltseg ? Number(koltseg) : undefined });
    }
    for (const rid of nevek(c, ...ut, 'virtual-link', 'neighbor-id')) {
      const at = ertek(c, ...ut, 'virtual-link', 'neighbor-id', rid, 'transit-area');
      if (at) irT(teruletSzam(at)).virtualLink.push(rid);
    }
    for (const ifn of nevek(c, ...ut, 'interface')) {
      const p = r.portok.find((x) => x.nev === portNev(ifn));
      if (!p) continue;
      const i = [...ut, 'interface', ifn];
      const szam = (k) => (ertek(c, ...i, k) !== undefined ? Number(ertek(c, ...i, k)) : null);
      const tipus = ertek(c, ...i, 'interface-type');
      Object.assign(p[kulcs], {
        folyamat: 1, terulet: T, koltseg: szam('metric'), prioritas: szam('priority') ?? 128,
        hello: szam('hello-interval'), dead: szam('dead-interval'), halozatTipus: tipus === 'p2p' ? 'point-to-point' : '',
      });
      const kulcsId = nevek(c, ...i, 'authentication', 'md5')[0];
      const egyszeru = ertek(c, ...i, 'authentication', 'simple-password');
      if (kulcsId !== undefined) {
        p[kulcs].hitelesites = 'md5';
        for (const k of nevek(c, ...i, 'authentication', 'md5')) p[kulcs].kulcsok[k] = ertek(c, ...i, 'authentication', 'md5', k, 'key');
      } else if (egyszeru !== undefined) {
        p[kulcs].hitelesites = 'egyszeru';
        p[kulcs].jelszo = egyszeru;
      }
      if (van(c, ...i, 'passive')) o.passziv.push(p.nev);
    }
  }
  // export házirendek: ami a Ciscón redistribute, illetve default-information originate.
  for (const nev of ertekek(c, 'protocols', proto, 'export')) {
    const hu = ['policy-options', 'policy-statement', nev];
    const agak = van(c, ...hu, 'term') ? nevek(c, ...hu, 'term').map((t) => [...hu, 'term', t]) : [hu];
    for (const ag of agak) {
      if (!van(c, ...ag, 'then', 'accept')) continue;
      const protok = ertekek(c, ...ag, 'from', 'protocol');
      const szuro = nevek(c, ...ag, 'from', 'route-filter');
      const csakAlap = szuro.length > 0 && szuro.every((s) => s === '0.0.0.0/0' || s === '::/0');
      if (protok.includes('static')) {
        o.alapUtvonal = 'originate';
        if (!csakAlap) o.ujraeloszt.static = { metrika: null };
      }
      if (protok.includes('direct') && !csakAlap) o.ujraeloszt.connected = { metrika: null };
    }
  }
  r[kulcs] = o;
}

/** policy-options → a motor házirendjei (mag/junos-hazirend.js). */
function hazirendek(r, c) {
  const h = { szabalyok: {}, prefixListak: {}, asPathok: {} };
  const po = ['policy-options'];
  for (const n of nevek(c, ...po, 'prefix-list')) h.prefixListak[n] = nevek(c, ...po, 'prefix-list', n);
  for (const n of nevek(c, ...po, 'as-path')) h.asPathok[n] = ertek(c, ...po, 'as-path', n);
  for (const nev of nevek(c, ...po, 'policy-statement')) {
    const hu = [...po, 'policy-statement', nev];
    const agak = nevek(c, ...hu, 'term').map((t) => [...hu, 'term', t]);
    agak.push(hu); // a term nélküli from / then a termek után fut
    h.szabalyok[nev] = agak.filter((ag) => van(c, ...ag, 'then') || van(c, ...ag, 'from')).map((ag) => {
      const t = [...ag, 'then'];
      const lp = ertek(c, ...t, 'local-preference');
      const med = ertek(c, ...t, 'metric');
      const pre = ertek(c, ...t, 'as-path-prepend');
      return {
        from: {
          protokollok: ertekek(c, ...ag, 'from', 'protocol'),
          szurok: alatta(c, [...ag, 'from', 'route-filter']).map((s) => {
            const [elotag, mod, hossz] = s.slice(ag.length + 2);
            return { elotag, mod: mod || 'exact', hossz: hossz ? Number(hossz.replace('/', '')) : undefined };
          }),
          prefixListak: ertekek(c, ...ag, 'from', 'prefix-list'),
          asPathok: ertekek(c, ...ag, 'from', 'as-path'),
        },
        then: {
          localPref: lp === undefined ? undefined : Number(lp),
          med: med === undefined ? undefined : Number(med),
          prepend: pre === undefined ? undefined : pre.split(' ').map(Number),
          nextHopSelf: van(c, ...t, 'next-hop', 'self'),
          dontes: van(c, ...t, 'reject') ? 'reject' : van(c, ...t, 'accept') ? 'accept' : undefined,
        },
      };
    });
  }
  r.junosHazirend = h;
}

/** access address-assignment, dhcp-local-server, dhcp-relay → a motor DHCP-beállítása. */
function dhcpBeallit(r, c) {
  const poolok = {};
  for (const n of nevek(c, ...POOL)) {
    const ut = [...POOL, n, 'family', 'inet'];
    const halozat = ertek(c, ...ut, 'network');
    if (!halozat) continue;
    const [cim, h] = halozat.split('/');
    const a = [...ut, 'dhcp-attributes'];
    const berlet = ertek(c, ...a, 'maximum-lease-time');
    const maszk = maszkSzoveg(Number(h));
    poolok[n] = Object.assign(ujPool(), {
      halozat: ipSzoveg(halozatSzam(ipSzam(cim), Number(h))), maszk,
      atjaro: ertekek(c, ...a, 'router'), dns: ertekek(c, ...a, 'name-server'), domain: ertek(c, ...a, 'domain-name') || '',
      berlet: berlet ? Number(berlet) : null,
      tartomanyok: nevek(c, ...ut, 'range').map((x) => [ipSzam(ertek(c, ...ut, 'range', x, 'low')), ipSzam(ertek(c, ...ut, 'range', x, 'high'))]),
    });
    for (const host of nevek(c, ...ut, 'host')) {
      const mac = ertek(c, ...ut, 'host', host, 'hardware-address').replace(/[^0-9a-f]/gi, '').toLowerCase();
      poolok[`${n}/${host}`] = Object.assign(ujPool(), { host: { ip: ertek(c, ...ut, 'host', host, 'ip-address'), maszk }, hwAddr: mac });
    }
  }
  const portok = nevek(c, ...DHCPSRV).flatMap((g) => nevek(c, ...DHCPSRV, g, 'interface')).map(portNev);
  r.dhcp = Object.keys(poolok).length ? { be: true, kizart: [], poolok, portok } : null;
  for (const p of r.portok) p.helperek = [];
  for (const g of nevek(c, ...RELAY, 'group')) {
    const aktiv = ertek(c, ...RELAY, 'group', g, 'active-server-group') ?? ertek(c, ...RELAY, 'active-server-group');
    const szerverek = aktiv ? nevek(c, ...RELAY, 'server-group', aktiv) : [];
    for (const ifn of nevek(c, ...RELAY, 'group', g, 'interface')) {
      const p = r.portok.find((x) => x.nev === portNev(ifn));
      if (p) p.helperek = szerverek;
    }
  }
}

/** DHCP-kliens portok (family inet dhcp) indítása és leállítása. */
function dhcpKliensek(r, c) {
  for (const p of r.portok.filter((x) => x.tipus !== 'Loopback')) {
    const [n, u] = p.al ? p.nev.split('.') : [p.nev, '0'];
    const kell = van(c, 'interfaces', n, 'unit', u, 'family', 'inet', 'dhcp');
    if (kell && !p.dhcpKliens) ciscoKliensBe(r, p);
    else if (!kell && p.dhcpKliens) {
      const cim = { ip: p.ip, maszk: p.maszk };
      const uj = ertek(c, 'interfaces', n, 'unit', u, 'family', 'inet', 'address');
      ciscoKliensKi(r, p);
      if (uj) Object.assign(p, { ip: uj.split('/')[0], maszk: cim.maszk && maszkSzoveg(Number(uj.split('/')[1] ?? 32)) });
    }
  }
}

/** firewall family inet filter → a motor szűrői; az interfészeken az input / output hivatkozás. */
function szurokBeallit(r, c) {
  const regi = r.junosSzurok || {};
  r.junosSzurok = {};
  for (const nev of nevek(c, ...SZUROK)) {
    r.junosSzurok[nev] = nevek(c, ...SZUROK, nev, 'term').map((t) => {
      const ut = [...SZUROK, nev, 'term', t];
      const f = (k) => ertekek(c, ...ut, 'from', k);
      const elozo = (regi[nev] || []).find((x) => x.nev === t);
      return {
        nev: t,
        from: {
          forras: f('source-address'), cel: f('destination-address'), protokoll: f('protocol'), forrasPort: f('source-port'),
          celPort: f('destination-port'), icmp: f('icmp-type'), established: van(c, ...ut, 'from', 'tcp-established'),
        },
        muvelet: van(c, ...ut, 'then', 'discard') ? 'discard' : van(c, ...ut, 'then', 'reject') ? 'reject' : 'accept',
        count: ertek(c, ...ut, 'then', 'count') || '',
        talalat: elozo ? elozo.talalat : 0,
        bajt: elozo ? elozo.bajt : 0,
      };
    });
  }
  for (const p of r.portok) {
    const [n, u] = p.al ? p.nev.split('.') : [p.nev, '0'];
    const ut = ['interfaces', n, 'unit', u, 'family', 'inet', 'filter'];
    p.aclBe = ertek(c, ...ut, 'input') || '';
    p.aclKi = ertek(c, ...ut, 'output') || '';
  }
  r.junosSzolgaltatas = { telnet: van(c, 'system', 'services', 'telnet'), ssh: van(c, 'system', 'services', 'ssh') };
}

/** protocols bgp + routing-options autonomous-system → a motor BGP-beállítása. */
function bgpBeallit(r, c) {
  const szomszedok = [];
  for (const g of nevek(c, 'protocols', 'bgp', 'group')) {
    const gu = ['protocols', 'bgp', 'group', g];
    const belso = ertek(c, ...gu, 'type') === 'internal';
    for (const cim of nevek(c, ...gu, 'neighbor')) {
      const nu = [...gu, 'neighbor', cim];
      const lista = (mit) => {
        const sajat = ertekek(c, ...nu, mit);
        return (sajat.length ? sajat : ertekek(c, ...gu, mit)).join(' ');
      };
      const as = ertek(c, ...nu, 'peer-as') ?? ertek(c, ...gu, 'peer-as');
      szomszedok.push({
        cim, csoport: g,
        remoteAs: belso ? Number(ertek(c, 'routing-options', 'autonomous-system')) : as === undefined ? null : Number(as),
        helyiCim: ertek(c, ...nu, 'local-address') ?? ertek(c, ...gu, 'local-address') ?? '',
        leiras: ertek(c, ...nu, 'description') ?? '',
        import: lista('import'), export: lista('export'),
      });
    }
  }
  const as = ertek(c, 'routing-options', 'autonomous-system');
  r.bgp = van(c, 'protocols', 'bgp') && as !== undefined
    ? { as: Number(as), routerId: ertek(c, 'routing-options', 'router-id') || '', szomszedok, halozatok: [] } : null;
}

/** interfaces … address … vrrp-group / vrrp-inet6-group → az FHRP-mag VRRP-csoportjai. */
function vrrpBeallit(r, c) {
  const v3 = van(c, 'protocols', 'vrrp', 'version-3');
  for (const p of r.portok) {
    const [n, u = '0'] = p.nev.split('.');
    const kell = new Set();
    for (const csalad of [4, 6]) {
      const fam = csalad === 4 ? 'inet' : 'inet6';
      const kulcs = csalad === 4 ? 'vrrp-group' : 'vrrp-inet6-group';
      const ut = ['interfaces', n, 'unit', u, 'family', fam, 'address'];
      for (const cim of nevek(c, ...ut)) {
        for (const id of nevek(c, ...ut, cim, kulcs)) {
          const g = csoportKeres(p, 'vrrp', Number(id), csalad) || csoportLetrehoz(p, 'vrrp', Number(id), csalad);
          const gu = [...ut, cim, kulcs, id];
          g.junos = true;
          kell.add(g);
          g.prio = Number(ertek(c, ...gu, 'priority') || 100);
          g.preempt = !van(c, ...gu, 'no-preempt');
          g.v3 = v3;
          const jelszo = ertek(c, ...gu, 'authentication-key');
          g.hitelesites = jelszo ? { mod: ertek(c, ...gu, 'authentication-type') === 'md5' ? 'md5' : 'text', kulcs: jelszo } : null;
          if (csalad === 4) g.vip4 = ertek(c, ...gu, 'virtual-address') || '';
          else {
            const vip = ertek(c, ...gu, 'virtual-inet6-address');
            const ll = ertek(c, ...gu, 'virtual-link-local-address');
            const szoveg = (x) => ipv6Szoveg(ipv6Elemez(x));
            g.vip6 = vip ? [{ cim: ll ? szoveg(ll) : ipv6Szoveg(eui64LinkLocal(vmac(p, g, 6))), hossz: 64 }, { cim: szoveg(vip), hossz: 64 }] : [];
          }
        }
      }
    }
    if (p.fhrp) for (const g of [...p.fhrp.csoportok]) if (g.junos && !kell.has(g)) csoportTorol(p, g);
  }
  if (r.halozat) fhrpValtozott(r.halozat, r);
}

const IDOZONA_PERC = { 'Europe/Budapest': 60, 'Europe/London': 0, UTC: 0 };

/** system time-zone / ntp / syslog és snmp → a felügyeleti mag (mag/felugyelet.js) beállításai. */
function felugyeletBeallit(r, c) {
  const zona = ertek(c, 'system', 'time-zone');
  r.idozona = zona ? { nev: zona, perc: IDOZONA_PERC[zona] || 0 } : null;

  const n = ntp(r);
  const alap = ['system', 'ntp'];
  n.szerverek = nevek(c, ...alap, 'server').map((cim) => ({ cim, kulcs: ertek(c, ...alap, 'server', cim, 'key') || null }));
  n.kulcsok = {};
  for (const id of nevek(c, ...alap, 'authentication-key')) {
    const j = ertek(c, ...alap, 'authentication-key', id, 'value');
    if (j) n.kulcsok[id] = j;
  }
  n.megbizhato = ertekek(c, ...alap, 'trusted-key');
  n.hitelesit = n.szerverek.some((s) => s.kulcs);

  const nl = naploz(r);
  nl.hosztok = nevek(c, 'system', 'syslog', 'host');
  nl.szintek = {};
  for (const cim of nl.hosztok) {
    const u = ['system', 'syslog', 'host', cim];
    const szintek = ['any', 'daemon'].map((f) => SYSLOG_SZINT[ertek(c, ...u, f)]).filter((x) => x !== undefined);
    nl.szintek[cim] = szintek.length ? Math.max(...szintek) : -1;
  }
  nl.trap = nl.hosztok.length ? Math.max(...nl.hosztok.map((x) => nl.szintek[x])) : 6;
  nl.localtime = true;

  const s = snmp(r);
  s.helyszin = ertek(c, 'snmp', 'location') || '';
  s.kapcsolat = ertek(c, 'snmp', 'contact') || '';
  s.kozossegek = nevek(c, 'snmp', 'community').map((nev) => ({ nev, cimek: ertekek(c, 'snmp', 'community', nev, 'clients').join(',') || null }));
  s.trapHosztok = [];
  for (const g of nevek(c, 'snmp', 'trap-group')) {
    const verzio = ertek(c, 'snmp', 'trap-group', g, 'version') === 'v1' ? '1' : '2c';
    for (const cim of ertekek(c, 'snmp', 'trap-group', g, 'targets')) s.trapHosztok.push({ cim, verzio, nev: g });
  }
  s.trapek = s.trapHosztok.length > 0;
  const vacm = ['snmp', 'v3', 'vacm'];
  s.csoportok = [];
  for (const g of nevek(c, ...vacm, 'access', 'group')) {
    const u = [...vacm, 'access', 'group', g, 'default-context-prefix', 'security-model', 'usm', 'security-level'];
    // Olvasni csak az tud, akinek nézete (read-view) is van.
    const szint = [['none', 'noauth'], ['authentication', 'auth'], ['privacy', 'priv']].find(([j]) => ertek(c, ...u, j, 'read-view'));
    if (szint) s.csoportok.push({ nev: g, szint: szint[1] });
  }
  s.felhasznalok = nevek(c, 'snmp', 'v3', 'usm', 'local-engine', 'user').map((nev) => {
    const u = ['snmp', 'v3', 'usm', 'local-engine', 'user', nev];
    const a = ertek(c, ...u, 'authentication-sha', 'authentication-password');
    const p = ertek(c, ...u, 'privacy-aes128', 'privacy-password');
    return {
      nev, csoport: ertek(c, ...vacm, 'security-to-group', 'security-model', 'usm', 'security-name', nev, 'group'),
      auth: a ? { alg: 'sha', jelszo: a } : null, priv: p ? { alg: 'aes', jelszo: p } : null,
    };
  });
}

/** family inet sampling + forwarding-options sampling → a NetFlow-mag (mag/netflow.js) beállításai. */
function flowBeallit(r, c) {
  for (const p of r.portok) {
    const [n, u = '0'] = p.nev.split('.');
    const ut = ['interfaces', n, 'unit', u, 'family', 'inet', 'sampling'];
    p.flowBe = van(c, ...ut, 'input');
    p.flowKi = van(c, ...ut, 'output');
  }
  const f = flow(r);
  f.export = { cel: null, port: null, verzio: 9, forras: null };
  for (const nev of nevek(c, 'forwarding-options', 'sampling', 'instance')) {
    const ut = ['forwarding-options', 'sampling', 'instance', nev, 'family', 'inet', 'output', 'flow-server'];
    for (const cim of nevek(c, ...ut)) {
      const port = ertek(c, ...ut, cim, 'port');
      const v9 = ertek(c, ...ut, cim, 'version9', 'template');
      const v = ertek(c, ...ut, cim, 'version');
      if (port && (v9 !== undefined || v !== undefined)) f.export = { cel: cim, port: Number(port), verzio: v9 !== undefined ? 9 : Number(v), forras: null };
    }
  }
}

/** protocols rip / ripng → a RIP-mag (mag/rip.js): a csoportok szomszéd-interfészei és export házirendjei. */
function ripBeallit(r, c) {
  const szedd = (proto) => {
    const lista = {};
    for (const g of nevek(c, 'protocols', proto, 'group')) {
      const gu = ['protocols', proto, 'group', g];
      const lanc = ertekek(c, ...gu, 'export').join(' ');
      for (const n of nevek(c, ...gu, 'neighbor')) lista[n.replace(/\.0$/, '')] = lanc;
    }
    return lista;
  };
  const v4 = szedd('rip');
  const v6 = szedd('ripng');
  const voltak = !!(r.rip || (r.ripExport6 && Object.keys(r.ripExport6).length));
  r.rip = Object.keys(v4).length
    ? Object.assign(ujRip(), { verzio: 2, autoSummary: false, portok: Object.keys(v4), export: v4 }) : null;
  r.ripExport6 = v6;
  r.ripng = Object.keys(v6).length ? { junos: {} } : {};
  for (const p of r.portok) p.ripng = v6[p.nev] !== undefined ? 'junos' : null;
  return voltak || !!r.rip || Object.keys(v6).length > 0;
}

/** Az érvényes konfiguráció alkalmazása a routerre. */
export function routerAlkalmaz(r) {
  const c = r.junos.ervenyes;
  r.hostname = ertek(c, 'system', 'host-name') || 'router';
  const elozoId = [r.ospf && r.ospf.routerId, r.ospf6 && r.ospf6.routerId];
  const valtozott = interfeszek(r, c);
  arpBeallit(r, c);
  vrrpBeallit(r, c);
  r.ipv6Routing = r.portok.some((p) => p.ipv6Be);
  const dhcpUtak = r.statikus.filter((s) => s.dhcp);
  statikusUtak(r, c);
  r.statikus.push(...dhcpUtak);
  dhcpKliensek(r, c);
  dhcpBeallit(r, c);
  szurokBeallit(r, c);
  biztonsagBeallit(r, c);
  figyeles(r, c);
  ospfFolyamat(r, c, 4);
  ospfFolyamat(r, c, 6);
  hazirendek(r, c);
  bgpBeallit(r, c);
  const rip = ripBeallit(r, c);
  felugyeletBeallit(r, c);
  flowBeallit(r, c);
  if (!r.halozat) return;
  ntpValtozott(r);
  for (const p of valtozott) portValtozott(r, p);
  ospfValtozott(r);
  bgpValtozott(r);
  if (rip) ripValtozott(r, { keres: true });
  [[4, r.ospf, elozoId[0]], [6, r.ospf6, elozoId[1]]].forEach(([cs, o, elozo]) => {
    if (o && elozo !== null && elozo !== undefined && elozo !== o.routerId) ospfTorol(r, cs);
  });
  r.halozat.esemeny({ tipus: 'allapot' });
}
