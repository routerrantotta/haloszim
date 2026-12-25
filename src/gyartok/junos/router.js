/**
 * A Junos-szerű router parancsai: a konfigurációs sémafa, az operációs mód parancsfája és végrehajtása.
 * A súgószövegek saját megfogalmazások.
 */
import { routerPing } from '../../mag/router.js';
import { ospfTorol } from '../../mag/ospf.js';
import { ipSzam, ipSzoveg, halozatSzam } from '../../mag/ip.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat } from '../../mag/ipv6.js';
import {
  showRoute, showTerse, showOspfSzomszed, showOspfInterfesz, showOspfAdatbazis, showArp, showRpm, showIpMonitoring,
  pingFolyamat, traceFolyamat,
} from './kimenetek-router.js';

export const K = (sugo, gyerekek = {}, egyeb = {}) => ({ sugo, gyerekek, ...egyeb });
export const V = (nev, sugo, jo, gyerekek = {}, egyeb = {}) => {
  const { alak, ...tobbi } = egyeb;
  return { sugo, gyerekek, valtozo: { nev, jo, alak }, ...tobbi };
};
/** Egyetlen értéket váró kulcsszó: „vlan-id <id>”. */
export const E = (sugo, nev, jo, alak) => K(sugo, { '*': V(nev, sugo, jo, {}, { vege: true, alak }) }, { egyErtek: true });
/** Kapcsoló (érték nélküli kulcsszó). */
export const F = (sugo) => K(sugo, {}, { vege: true });

// ---------------------------------------------------------------------------
// Értékek ellenőrzése
// ---------------------------------------------------------------------------

export const nevJo = (s) => /^[A-Za-z_][\w-]{0,63}$/.test(s);
export const szam = (min, max) => (s) => /^\d+$/.test(s) && +s >= min && +s <= max;
export const ip4 = (s) => /^\d+\.\d+\.\d+\.\d+$/.test(s) && ipSzam(s) !== null;
const ip6 = (s) => s.includes(':') && !!ipv6Elemez(s);
const elotag = (ip, max) => (s) => {
  const [c, h, tobb] = s.split('/');
  return tobb === undefined && h !== undefined && ip(c) && szam(0, max)(h);
};
export const elotag4 = elotag(ip4, 32);
const elotag6 = elotag(ip6, 128);
export const halozat4 = (s) => { const [c, h] = s.split('/'); return `${ipSzoveg(halozatSzam(ipSzam(c), +h))}/${+h}`; };
const halozat6 = (s) => { const [c, h] = s.split('/'); return `${ipv6Szoveg(ipv6Halozat(ipv6Elemez(c), +h))}/${+h}`; };
const cim6 = (s) => { const [c, h] = s.split('/'); return h === undefined ? ipv6Szoveg(ipv6Elemez(c)) : `${ipv6Szoveg(ipv6Elemez(c))}/${+h}`; };
const teruletJo = (s) => ip4(s) || szam(0, 4294967295)(s);
const terulet = (s) => (/^\d+$/.test(s) ? ipSzoveg(Number(s)) : ipSzoveg(ipSzam(s)));
const savszelJo = (s) => /^\d+[kmg]?$/i.test(s);

/** routing-options static: a router és az EX switch közös sémája. */
export const statikusSema = (jo, alak, cim, logikai, logikaiAlak) => K('Statikus útvonalak', {
    route: K('Célhálózat', {
      '*': V('<cél/hossz>', 'Célhálózat előtaghosszal', jo, {
        'next-hop': K('Következő ugrás (cím vagy interfész)', {
          '*': V('<cím>', 'A következő router címe', (s) => cim(s) || logikai(s), {}, { vege: true, alak: (s) => (cim(s) ? (s.includes(':') ? cim6(s) : s) : logikaiAlak(s)) }),
        }, { lista: true }),
        'qualified-next-hop': K('Következő ugrás saját preferenciával (tartalék)', {
          '*': V('<cím>', 'A tartalék következő router címe', cim, {
            preference: E('Preferencia (kisebb = jobb; alapból 5)', '<szám>', szam(0, 4294967295)),
            interface: E('Kimenő interfész (link-local címnél kötelező)', '<interfész>', logikai, logikaiAlak),
          }, { alak: (s) => (s.includes(':') ? cim6(s) : s) }),
        }),
        preference: E('Az útvonal preferenciája (alapból 5)', '<szám>', szam(0, 4294967295)),
      }, { alak, hianyos: true }),
    }),
  });

/** A router konfigurációs sémafája. */
export function routerSema(r) {
  const fizikai = (s) => s === 'lo0' || r.portok.some((p) => !p.al && p.tipus !== 'Loopback' && p.nev === s);
  const logikai = (s) => {
    const [n, u, tobb] = s.split('.');
    return tobb === undefined && fizikai(n) && (u === undefined || szam(0, 16385)(u));
  };
  const logikaiAlak = (s) => (s.includes('.') ? s : `${s}.0`);

  const csalad = K('Protokollcsalád', {
    inet: K('IPv4', {
      address: K('IPv4-cím előtaghosszal', { '*': V('<cím/hossz>', 'pl. 192.168.1.1/24', elotag4, {}, { vege: true }) }, { lista: true }),
      mtu: E('IP MTU (bájt)', '<bájt>', szam(256, 9192)),
    }, { vege: true }),
    inet6: K('IPv6', {
      address: K('IPv6-cím előtaghosszal', { '*': V('<cím/hossz>', 'pl. 2001:db8::1/64', elotag6, {}, { vege: true, alak: cim6 }) }, { lista: true }),
      mtu: E('IPv6 MTU (bájt)', '<bájt>', szam(1280, 9192)),
    }, { vege: true }),
  });

  const statikus = (jo, alak, cim) => statikusSema(jo, alak, cim, logikai, logikaiAlak);

  const teruletAg = (v6) => K('OSPF-terület', {
    '*': V('<area-id>', 'pl. 0.0.0.0 vagy 1', teruletJo, {
      interface: K('Interfész a területben', {
        '*': V('<interfész>', 'pl. ge-0/0/0.0', logikai, {
          metric: E('Költség', '<1–65535>', szam(1, 65535)),
          priority: E('DR-választási prioritás (alapból 128)', '<0–255>', szam(0, 255)),
          'hello-interval': E('Hello-idő (mp)', '<mp>', szam(1, 255)),
          'dead-interval': E('Dead-idő (mp)', '<mp>', szam(1, 65535)),
          'interface-type': K('Hálózattípus', { p2p: F('Pont-pont link') }, { egyErtek: true }),
          passive: F('Passzív: hirdeti a hálózatot, de Hellót nem küld'),
          ...(v6 ? {} : {
            authentication: K('Hitelesítés', {
              md5: K('MD5-kulcs', {
                '*': V('<kulcs-id>', '0–255', szam(0, 255), { key: E('A közös jelszó', '<jelszó>', (s) => s.length > 0) }, { hianyos: true }),
              }),
              'simple-password': E('Egyszerű jelszó', '<jelszó>', (s) => s.length > 0),
            }),
          }),
        }, { alak: logikaiAlak }),
      }),
      stub: K('Stub terület', { 'no-summaries': F('Totally stubby: más területek útvonalai sem jönnek be'), 'default-metric': E('Alapútvonal küldése ezzel a költséggel (ABR)', '<szám>', szam(1, 16777215)) }, { vege: true }),
      nssa: K('NSSA terület', {
        'no-summaries': F('Totally NSSA'),
        'default-lsa': K('Alapútvonal küldése a területbe (ABR)', { 'default-metric': E('Költség', '<szám>', szam(1, 16777215)) }),
      }, { vege: true }),
      'area-range': K('Összevonás (ABR)', {
        '*': V('<előtag>', 'Összevont hálózat', v6 ? elotag6 : elotag4, {
          restrict: F('Az összevont hálózatot ne hirdesse'),
          'override-metric': E('Az összevont útvonal költsége', '<szám>', szam(1, 16777215)),
        }, { vege: true, alak: v6 ? halozat6 : halozat4 }),
      }),
      'virtual-link': K('Virtual link', {
        'neighbor-id': K('A másik ABR router ID-je', {
          '*': V('<router-id>', 'pl. 3.3.3.3', ip4, { 'transit-area': E('A tranzit terület', '<area-id>', teruletJo, terulet) }, { hianyos: true }),
        }),
      }),
    }, { alak: terulet, hianyos: true }),
  });

  const ospf = (v6) => K(v6 ? 'OSPFv3 (IPv6)' : 'OSPF (IPv4)', {
    'reference-bandwidth': E('Referencia-sávszélesség (pl. 10g)', '<érték>', savszelJo),
    export: K('Házirend: mit hirdessen be kívülről', { '*': V('<policy-name>', 'A policy neve', nevJo, {}, { vege: true }) }, { lista: true }),
    area: teruletAg(v6),
  });

  return K('', {
    system: K('Rendszerbeállítások', { 'host-name': E('Az eszköz neve', '<name>', nevJo) }),
    services: K('Szolgáltatások', {
      rpm: K('Próbamérés (Real-time Performance Monitoring)', {
        probe: K('Mérés', {
          '*': V('<probe-név>', 'A mérés neve', nevJo, {
            test: K('Teszt', {
              '*': V('<teszt-név>', 'A teszt neve', nevJo, {
                target: K('Célpont', { address: E('A pingelt cím', '<cím>', ip4) }),
                'test-interval': E('Két teszt között (mp)', '<mp>', szam(1, 86400)),
                thresholds: K('Küszöbök', { 'successive-loss': E('Ennyi egymás utáni veszteség = hiba', '<szám>', szam(1, 15)) }),
              }, { hianyos: true }),
            }),
          }, { hianyos: true }),
        }),
      }),
      'ip-monitoring': K('Útvonalváltás a mérés alapján', {
        policy: K('Szabály', {
          '*': V('<policy-név>', 'A szabály neve', nevJo, {
            match: K('Feltétel', { 'rpm-probe': E('Melyik mérés sikertelensége esetén', '<probe-név>', nevJo) }),
            then: K('Teendő', {
              'preferred-route': K('Előnyben részesített (tartalék) útvonal', {
                route: K('Célhálózat', {
                  '*': V('<cél/hossz>', 'Célhálózat', elotag4, { 'next-hop': E('Következő ugrás', '<cím>', ip4) }, { alak: halozat4, hianyos: true }),
                }),
              }),
            }),
          }, { hianyos: true }),
        }),
      }),
    }),
    interfaces: K('Interfészek', {
      '*': V('<interface-name>', 'Port, pl. ge-0/0/0 vagy lo0', fizikai, {
        description: E('Leírás', '<text>', (s) => s.length > 0),
        disable: F('A port lekapcsolása'),
        'vlan-tagging': F('VLAN-címkék kezelése (al-interfészekhez)'),
        unit: K('Logikai egység', {
          '*': V('<unit>', 'Egység száma', szam(0, 16385), {
            'vlan-id': E('VLAN-címke (802.1Q)', '<id>', szam(1, 4094)),
            disable: F('Az egység lekapcsolása'),
            family: csalad,
          }),
        }),
      }),
    }),
    'routing-options': K('Útválasztási alapbeállítások', {
      'router-id': E('A router azonosítója', '<cím>', ip4),
      static: statikus(elotag4, halozat4, ip4),
      rib: K('Másik útvonaltábla', { 'inet6.0': K('IPv6 tábla', { static: statikus(elotag6, halozat6, ip6) }) }),
    }),
    protocols: K('Útválasztó protokollok', { ospf: ospf(false), ospf3: ospf(true) }),
    'policy-options': K('Házirendek', {
      'policy-statement': K('Házirend', {
        '*': V('<policy-name>', 'A policy neve', nevJo, {
          term: K('Szabály', { '*': V('<term-név>', 'A szabály neve', (s) => /^[\w-]{1,63}$/.test(s), hazirendAg(), { hianyos: true }) }),
          ...hazirendAg(),
        }, { hianyos: true }),
      }),
    }),
  });
}

function hazirendAg() {
  return {
    from: K('Feltétel', {
      protocol: K('Honnan jön az útvonal', { static: F('Statikus'), direct: F('Közvetlenül kapcsolt') }, { lista: true }),
      'route-filter': K('Előtagszűrő', {
        '*': V('<előtag>', 'pl. 0.0.0.0/0', (s) => elotag4(s) || elotag6(s), { exact: F('Pontosan ez az előtag') }),
      }),
    }),
    then: K('Teendő', { accept: F('Elfogadás'), reject: F('Elutasítás') }, { egyErtek: true }),
  };
}

// ---------------------------------------------------------------------------
// Operációs mód
// ---------------------------------------------------------------------------

const cimJo = (s) => ip4(s) || ip6(s);

/** A ping opciói (bármilyen sorrendben). */
function pingOpciok(melyseg = 3) {
  if (!melyseg) return {};
  const tovabb = () => pingOpciok(melyseg - 1);
  return {
    count: K('Hány csomag', { '*': V('<db>', '1–100', szam(1, 100), tovabb(), { vege: true }) }),
    source: K('Forráscím', { '*': V('<cím>', 'A router egyik címe', cimJo, tovabb(), { vege: true }) }),
    inet6: K('IPv6', tovabb(), { vege: true }),
  };
}

const ospfExec = (nev) => K(`${nev} adatai`, {
  neighbor: K('Szomszédok', {}, { vege: true }),
  interface: K('Interfészek', { detail: F('Részletesen') }, { vege: true }),
  database: K('Link-state adatbázis', {}, { vege: true }),
});

export const ROUTER_EXEC = {
  show: K('Információ megjelenítése', {
    configuration: K('Az érvényes konfiguráció', {}, { vege: true }),
    interfaces: K('Interfészek', { terse: F('Rövid összefoglaló') }),
    route: K('Útvonaltábla', {
      protocol: K('Csak egy forrásból', { static: F('Statikus'), ospf: F('OSPF (IPv4)'), ospf3: F('OSPFv3'), direct: F('Közvetlen') }),
      table: K('Melyik tábla', { 'inet.0': F('IPv4'), 'inet6.0': F('IPv6') }),
      '*': V('<cím>', 'Merre menne ez a cím?', cimJo, {}, { vege: true }),
    }, { vege: true }),
    ospf: ospfExec('OSPF'),
    ospf3: ospfExec('OSPFv3'),
    arp: K('ARP-tábla', {}, { vege: true }),
    services: K('Szolgáltatások', {
      rpm: K('Próbamérés', { 'probe-results': F('Eredmények') }),
      'ip-monitoring': K('Útvonalváltás', { status: F('Állapot') }),
    }),
  }),
  ping: K('Elérhetőség vizsgálata', { '*': V('<cím>', 'Célcím', cimJo, pingOpciok(), { vege: true }) }),
  traceroute: K('Útvonal követése', { '*': V('<cím>', 'Célcím', cimJo, {}, { vege: true }) }),
  clear: K('Törlés', {
    ospf: K('OSPF', { neighbor: F('Szomszédságok újraépítése (újraindítja az OSPF-et)') }),
    ospf3: K('OSPFv3', { neighbor: F('Szomszédságok újraépítése (újraindítja az OSPFv3-at)') }),
  }),
  configure: F('Belépés a konfigurációs módba'),
  quit: F('Kilépés'),
  exit: F('Kilépés'),
};

/** Az operációs mód router-parancsai. ut: a feloldott szavak. */
export function routerParancs(r, ut) {
  const k = ut.join(' ');
  if (ut[0] === 'ping') {
    const opc = (n) => (ut.indexOf(n, 2) > 0 ? ut[ut.indexOf(n, 2) + 1] : null);
    return [pingFolyamat(r, routerPing, ut[1], Number(opc('count') || 5), opc('source'))];
  }
  if (ut[0] === 'traceroute') return [traceFolyamat(r, routerPing, ut[1])];
  if (ut[0] === 'show' && ut[1] === 'route') {
    if (ut[2] === 'protocol') return showRoute(r, { protokoll: ut[3] });
    if (ut[2] === 'table') return showRoute(r, { tabla: ut[3] });
    return showRoute(r, { cim: ut[2] });
  }
  if (ut[1] === 'ospf' || ut[1] === 'ospf3') {
    const cs = ut[1] === 'ospf' ? 4 : 6;
    if (ut[0] === 'clear') {
      ospfTorol(r, cs);
      return [];
    }
    if (ut[2] === 'neighbor') return showOspfSzomszed(r, cs);
    if (ut[2] === 'interface') return showOspfInterfesz(r, cs, ut[3] === 'detail');
    return showOspfAdatbazis(r, cs);
  }
  switch (k) {
    case 'show interfaces terse':
      return showTerse(r);
    case 'show arp':
      return showArp(r);
    case 'show services rpm probe-results':
      return showRpm(r);
    case 'show services ip-monitoring status':
      return showIpMonitoring(r);
    default:
      return [];
  }
}
