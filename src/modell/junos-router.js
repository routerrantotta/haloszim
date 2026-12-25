/**
 * Juniper (SRX300 jellegű) router: ge-0/0/0–0/0/7 portok és lo0.
 *
 * A Cisco-router objektumára épül (a gyártófüggetlen motor azt ismeri). A tanuló „set” sorokat ír
 * a jelölt konfigurációba; a commit után ez a modul számolja ki belőlük a router állapotát.
 */
import { ujRouter4331, ujRouterPort, ujOspf, ujOspfPort, portBeszur } from './router.js';
import { alatta } from './junos.js';
import { ujAlinterfesz } from '../mag/alinterfesz.js';
import { portValtozott } from '../mag/halozat.js';
import { ospfValtozott, ospfTorol } from '../mag/ospf.js';
import { utFigyeloIndit } from '../mag/utfigyelo.js';
import { bgpValtozott } from '../mag/bgp.js';
import { ciscoKliensBe, ciscoKliensKi, ujPool } from '../mag/dhcp.js';
import { ipSzam, ipSzoveg, maszkSzoveg, halozatSzam } from '../mag/ip.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat, linkLocalE } from '../mag/ipv6.js';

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
    const egysegek = cimek.map((s) => s[3]);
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
  for (const n of nevek(c, 'interfaces')) {
    for (const u of nevek(c, 'interfaces', n, 'unit')) {
      for (const irany of ['input', 'output']) {
        const sz = ertek(c, 'interfaces', n, 'unit', u, 'family', 'inet', 'filter', irany);
        if (sz && !van(c, ...SZUROK, sz)) hibak.push(`[edit interfaces ${n} unit ${u} family inet filter]`, `  filter ${sz} referenced but not defined`);
      }
    }
  }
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

/** Az érvényes konfiguráció alkalmazása a routerre. */
export function routerAlkalmaz(r) {
  const c = r.junos.ervenyes;
  r.hostname = ertek(c, 'system', 'host-name') || 'router';
  const elozoId = [r.ospf && r.ospf.routerId, r.ospf6 && r.ospf6.routerId];
  const valtozott = interfeszek(r, c);
  r.ipv6Routing = r.portok.some((p) => p.ipv6Be);
  const dhcpUtak = r.statikus.filter((s) => s.dhcp);
  statikusUtak(r, c);
  r.statikus.push(...dhcpUtak);
  dhcpKliensek(r, c);
  dhcpBeallit(r, c);
  szurokBeallit(r, c);
  figyeles(r, c);
  ospfFolyamat(r, c, 4);
  ospfFolyamat(r, c, 6);
  hazirendek(r, c);
  bgpBeallit(r, c);
  if (!r.halozat) return;
  for (const p of valtozott) portValtozott(r, p);
  ospfValtozott(r);
  bgpValtozott(r);
  [[4, r.ospf, elozoId[0]], [6, r.ospf6, elozoId[1]]].forEach(([cs, o, elozo]) => {
    if (o && elozo !== null && elozo !== undefined && elozo !== o.routerId) ospfTorol(r, cs);
  });
  r.halozat.esemeny({ tipus: 'allapot' });
}
