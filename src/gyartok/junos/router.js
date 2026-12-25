/**
 * A Junos-szerű router parancsai: a konfigurációs sémafa, az operációs mód parancsfája és végrehajtása.
 * A súgószövegek saját megfogalmazások.
 */
import { folyamok, exportCelok } from '../../mag/netflow.js';
import { ripPortok } from '../../mag/rip.js';
import { SYSLOG_SZINT, ntp, naploz, datum, eszkozIdo, zonaPerc, idoPontos } from '../../mag/felugyelet.js';
import { routerPing } from '../../mag/router.js';
import { ospfTorol } from '../../mag/ospf.js';
import { ipSzam, ipSzoveg, halozatSzam } from '../../mag/ip.js';
import { ipv6Elemez, ipv6Szoveg, ipv6Halozat } from '../../mag/ipv6.js';
import {
  showRoute, showTerse, showOspfSzomszed, showOspfInterfesz, showOspfAdatbazis, showArp, showVrrp, showRpm, showIpMonitoring,
  pingFolyamat, traceFolyamat, showBgpSummary, showBgpNeighbor, showBgpHirdetett, showBgpKapott,
  showDhcpKotes, showDhcpStat, showDhcpKliens, showFirewall,
  showZonak, showSzabalyok, showSession, showNat,
} from './kimenetek-router.js';
import { JUNOS_ALKALMAZASOK } from '../../mag/junos-biztonsag.js';
import { portTartomany, JUNOS_ICMP } from '../../mag/junos-szuro.js';
import { bgpTorol } from '../../mag/bgp.js';
import { junosRegex } from '../../mag/junos-hazirend.js';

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
const macJo = (s) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(s);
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
const IDOZONAK = { 'Europe/Budapest': 'CET', 'Europe/London': 'GMT', UTC: 'UTC' };

export function routerSema(r) {
  const fizikai = (s) => s === 'lo0' || r.portok.some((p) => !p.al && p.tipus !== 'Loopback' && p.nev === s);
  const logikai = (s) => {
    const [n, u, tobb] = s.split('.');
    return tobb === undefined && fizikai(n) && (u === undefined || szam(0, 16385)(u));
  };
  const logikaiAlak = (s) => (s.includes('.') ? s : `${s}.0`);

  const vrrpKozos = {
    priority: E('Prioritás (a nagyobb lesz a master; alap: 100)', '<1–254>', szam(1, 254)),
    preempt: F('A nagyobb prioritású visszaveszi a master szerepet (alapból be van kapcsolva)'),
    'no-preempt': F('Nem veszi vissza a master szerepet'),
    'accept-data': F('A master a virtuális címre küldött csomagokat is fogadja'),
  };
  const vrrp4 = K('VRRP-csoport', { '*': V('<csoport>', '1–255', szam(1, 255), {
    'virtual-address': E('A közös virtuális IP-cím', '<cím>', ip4),
    'authentication-type': K('Hitelesítés módja', { simple: F('Egyszerű jelszó'), md5: F('MD5') }, { egyErtek: true }),
    'authentication-key': E('Hitelesítő jelszó', '<jelszó>', (s) => s.length > 0),
    ...vrrpKozos,
  }, { hianyos: true }) });
  const vrrp6 = K('IPv6-os VRRP-csoport', { '*': V('<csoport>', '1–255', szam(1, 255), {
    'virtual-inet6-address': E('A közös virtuális IPv6-cím', '<cím>', ip6),
    'virtual-link-local-address': E('A közös link-local cím', '<fe80::…>', ip6),
    ...vrrpKozos,
  }, { hianyos: true }) });

  const csalad = K('Protokollcsalád', {
    inet: K('IPv4', {
      address: K('IPv4-cím előtaghosszal', { '*': V('<cím/hossz>', 'pl. 192.168.1.1/24', elotag4, {
        arp: K('Statikus ARP-bejegyzés ezen a hálózaton', { '*': V('<cím>', 'A szomszéd IP-címe', ip4, { mac: E('A MAC-címe', '<xx:xx:xx:xx:xx:xx>', macJo) }, { hianyos: true }) }),
        'vrrp-group': vrrp4,
      }, { vege: true }) }, { lista: true }),
      dhcp: F('A címet DHCP-szervertől kéri (kliens)'),
      filter: K('Csomagszűrő az interfészen', {
        input: E('Bejövő csomagokra', '<filter-név>', nevJo),
        output: E('Kimenő csomagokra', '<filter-név>', nevJo),
      }),
      sampling: K('Forgalmi mintavétel ezen a porton', { input: F('A bejövő csomagokból'), output: F('A kimenő csomagokból') }),
      mtu: E('IP MTU (bájt)', '<bájt>', szam(256, 9192)),
    }, { vege: true }),
    inet6: K('IPv6', {
      address: K('IPv6-cím előtaghosszal', { '*': V('<cím/hossz>', 'pl. 2001:db8::1/64', elotag6, { 'vrrp-inet6-group': vrrp6 }, { vege: true, alak: cim6 }) }, { lista: true }),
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

  const hazirendLista = (sugo) => K(sugo, { '*': V('<policy-name>', 'A policy neve', nevJo, {}, { vege: true }) }, { lista: true });
  const asSzam = szam(1, 4294967295);
  /** Amit a csoportban és a szomszédnál is meg lehet adni. */
  const bgpKozos = () => ({
    'peer-as': E('A szomszéd AS-száma', '<as>', asSzam),
    'local-address': E('A kapcsolat helyi címe (iBGP-nél a loopback)', '<cím>', ip4),
    import: hazirendLista('Házirend a bejövő útvonalakra'),
    export: hazirendLista('Házirend a kimenő útvonalakra'),
    description: E('Leírás', '<text>', (x) => x.length > 0),
  });
  const ripAg = (sugo) => K(sugo, {
    group: K('Szomszédcsoport', {
      '*': V('<group-name>', 'A csoport neve', nevJo, {
        neighbor: K('Ezen az interfészen beszél RIP-et', { '*': V('<interfész>', 'pl. ge-0/0/0.0', logikai, {}, { vege: true, alak: logikaiAlak }) }, { lista: true }),
        export: K('Házirend: mit hirdessen', { '*': V('<policy-name>', 'A policy neve', nevJo, {}, { vege: true }) }, { lista: true }),
      }, { hianyos: true }),
    }),
  });
  const bgp = K('BGP', {
    group: K('Szomszédcsoport', {
      '*': V('<group-name>', 'A csoport neve', nevJo, {
        type: K('A csoport fajtája', { internal: F('iBGP: a saját AS-en belül'), external: F('eBGP: másik AS felé') }, { egyErtek: true }),
        neighbor: K('Szomszéd', { '*': V('<cím>', 'A szomszéd IP-címe', ip4, bgpKozos()) }),
        ...bgpKozos(),
      }, { hianyos: true }),
    }),
  });

  return K('', {
    snmp: snmpAg(),
    system: K('Rendszerbeállítások', {
      'host-name': E('Az eszköz neve', '<name>', nevJo),
      'time-zone': E('Időzóna', '<zóna>', (x) => Object.prototype.hasOwnProperty.call(IDOZONAK, x)),
      ntp: K('Pontos idő (NTP)', {
        server: K('Időszerver', { '*': V('<cím>', 'Az időszerver címe', ip4, { key: E('Melyik kulccsal hitelesítsen', '<szám>', szam(1, 65534)) }, { vege: true }) }),
        'authentication-key': K('Hitelesítő kulcs', {
          '*': V('<szám>', 'A kulcs száma', szam(1, 65534), { type: K('A kulcs fajtája', { md5: F('MD5') }, { egyErtek: true }), value: E('A közös jelszó', '<jelszó>', (x) => x.length > 0) }, { hianyos: true }),
        }),
        'trusted-key': K('Megbízható kulcsok', { '*': V('<szám>', 'Kulcs száma', szam(1, 65534), {}, { vege: true }) }, { lista: true }),
      }),
      syslog: K('Naplózás', {
        host: K('Naplószerver (syslog)', { '*': V('<cím>', 'A szerver címe', ip4, syslogAg(), { hianyos: true }) }),
        file: K('Helyi naplófájl', { '*': V('<név>', 'A fájl neve', nevJo, syslogAg(), { hianyos: true }) }),
      }),
      'root-authentication': jelszoAg('A root (rendszergazda) jelszava'),
      login: K('Belépés és felhasználók', {
        message: E('Belépés előtt megjelenő figyelmeztetés', '"<szöveg>"', (x) => x.length > 0),
        user: K('Helyi felhasználó', {
          '*': V('<név>', 'A felhasználó neve', nevJo, {
            class: K('Jogosultsági osztály', { 'super-user': F('Mindent megtehet'), operator: F('Üzemeltető'), 'read-only': F('Csak nézelődhet') }, { egyErtek: true }),
            authentication: jelszoAg('A felhasználó jelszava'),
          }, { hianyos: true }),
        }),
      }),
      arp: K('ARP-beállítások', { 'aging-timer': E('A tanult bejegyzések élettartama percben (alapból 20)', '<perc>', szam(1, 240)) }),
      services: K('A router saját szolgáltatásai', {
        telnet: F('Távoli elérés telnettel'),
        ssh: K('Távoli elérés SSH-val', {
          'root-login': K('Beléphet-e a root SSH-n', { allow: F('Igen'), deny: F('Nem'), 'deny-password': F('Jelszóval nem') }, { egyErtek: true }),
          'protocol-version': K('SSH-verzió', { v2: F('Csak a 2-es') }, { egyErtek: true }),
        }, { vege: true }),
        'dhcp-local-server': K('Helyi DHCP-szerver', {
          group: K('Interfészcsoport', {
            '*': V('<group-name>', 'A csoport neve', nevJo, {
              interface: K('Ezen az interfészen válaszol', { '*': V('<interfész>', 'pl. ge-0/0/0.0', logikai, {}, { vege: true, alak: logikaiAlak }) }),
            }, { hianyos: true }),
          }),
        }),
      }),
    }),
    access: K('Hozzáférés: címkiosztás', {
      'address-assignment': K('Címkiosztás', {
        pool: K('Címkészlet', {
          '*': V('<pool-name>', 'A pool neve', nevJo, {
            family: K('Protokollcsalád', {
              inet: K('IPv4', {
                network: E('A pool hálózata', '<cím/hossz>', elotag4, halozat4),
                range: K('Kiosztható tartomány (ha nincs, az egész hálózat)', {
                  '*': V('<tartomány-név>', 'A tartomány neve', nevJo, { low: E('Első cím', '<cím>', ip4), high: E('Utolsó cím', '<cím>', ip4) }, { hianyos: true }),
                }),
                'dhcp-attributes': K('Amit a kliens a cím mellé kap', {
                  router: K('Alapértelmezett átjáró', { '*': V('<cím>', 'Az átjáró címe', ip4, {}, { vege: true }) }, { lista: true }),
                  'name-server': K('DNS-szerver', { '*': V('<cím>', 'A DNS-szerver címe', ip4, {}, { vege: true }) }, { lista: true }),
                  'domain-name': E('Tartománynév', '<név>', (x) => /^[\w.-]+$/.test(x)),
                  'maximum-lease-time': E('Bérleti idő másodpercben (alapból 86400 = 1 nap)', '<mp>', szam(60, 4294967295)),
                }),
                host: K('Fix cím egy géphez', {
                  '*': V('<név>', 'A kötés neve', nevJo, {
                    'hardware-address': E('A gép MAC-címe', '<xx:xx:xx:xx:xx:xx>', (x) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(x)),
                    'ip-address': E('A gép mindig ezt a címet kapja', '<cím>', ip4),
                  }, { hianyos: true }),
                }),
              }),
            }),
          }, { hianyos: true }),
        }),
      }),
    }),
    security: K('Biztonsági beállítások (SRX)', {
      zones: K('Zónák', {
        'security-zone': K('Egy zóna', {
          '*': V('<zóna-név>', 'pl. trust, untrust, dmz', nevJo, {
            interfaces: K('A zóna interfészei', { '*': V('<interfész>', 'pl. ge-0/0/0.0', logikai, { 'host-inbound-traffic': bejovo() }, { vege: true, alak: logikaiAlak }) }),
            'host-inbound-traffic': bejovo(),
          }, { hianyos: true }),
        }),
      }),
      'address-book': K('Címjegyzék', {
        global: K('Közös címjegyzék', { address: K('Névvel ellátott cím', { '*': V('<név>', 'A cím neve', nevJo, { '*': V('<cím/hossz>', 'pl. 192.168.1.10/32', elotag4, {}, { vege: true }) }, { hianyos: true }) }) }),
      }),
      policies: K('Zónák közötti szabályok', {
        'from-zone': K('Forrászóna', {
          '*': V('<zóna>', 'A forrászóna', nevJo, {
            'to-zone': K('Célzóna', {
              '*': V('<zóna>', 'A célzóna', nevJo, { policy: K('Szabály', { '*': V('<név>', 'A szabály neve', nevJo, szabalyAg(), { hianyos: true }) }) }, { hianyos: true }),
            }),
          }, { hianyos: true }),
        }),
      }),
      nat: K('Címfordítás', {
        static: K('Statikus NAT (1:1)', { 'rule-set': natCsoport('static') }),
        source: K('Forráscím fordítása', {
          pool: K('Címkészlet', {
            '*': V('<pool-név>', 'A pool neve', nevJo, {
              address: K('Cím (vagy tartomány)', { '*': V('<cím/32>', 'pl. 198.51.100.3/32', elotag4, { to: E('Tartomány vége', '<cím/32>', elotag4) }, { vege: true }) }),
              port: K('Portok kezelése', { 'no-translation': F('Nem fordít portot: egy gép = egy cím (dinamikus NAT)') }, { egyErtek: true }),
            }, { hianyos: true }),
          }),
          'rule-set': natCsoport('source'),
        }),
        destination: K('Célcím fordítása (port-továbbítás)', {
          pool: K('Belső célpont', {
            '*': V('<pool-név>', 'A pool neve', nevJo, { address: K('Belső cím', { '*': V('<cím/32>', 'pl. 192.168.1.10/32', elotag4, { port: E('Belső port', '<port>', szam(1, 65535)) }, { vege: true }) }) }, { hianyos: true }),
          }),
          'rule-set': natCsoport('destination'),
        }),
      }),
    }),
    firewall: K('Csomagszűrők', {
      family: K('Protokollcsalád', {
        inet: K('IPv4', {
          filter: K('Szűrő', { '*': V('<filter-név>', 'A szűrő neve', nevJo, { term: K('Szabály', { '*': V('<term-név>', 'A szabály neve', (s) => /^[\w-]{1,63}$/.test(s), szuroTerm(), { hianyos: true }) }) }, { hianyos: true }) }),
        }),
      }),
    }),
    'forwarding-options': K('Továbbítási beállítások', {
      sampling: K('Forgalmi mintavétel (NetFlow)', {
        instance: K('Mintavételi példány', {
          '*': V('<név>', 'A példány neve', nevJo, {
            input: K('Mintavétel', { rate: E('Minden hányadik csomagot (1 = mindet)', '<szám>', szam(1, 65535)) }),
            family: K('Protokollcsalád', { inet: K('IPv4', { output: K('Export', {
              'flow-server': K('Gyűjtő', { '*': V('<cím>', 'A gyűjtő címe', ip4, {
                port: E('UDP-port', '<port>', szam(1, 65535)),
                version: E('Régi formátum', '<5|8>', (x) => x === '5' || x === '8'),
                version9: K('9-es verzió (sablonos)', { template: E('A sablon neve', '<sablon>', nevJo) }),
              }, { hianyos: true }) }),
              'inline-jflow': K('A router maga küldi', { 'source-address': E('Feladó cím', '<cím>', ip4) }),
            }) }) }),
          }, { hianyos: true }),
        }),
      }),
      'dhcp-relay': K('DHCP-relay', {
        'server-group': K('Szervercsoport', {
          '*': V('<group-name>', 'A csoport neve', nevJo, { '*': V('<cím>', 'A DHCP-szerver címe', ip4, {}, { vege: true }) }, { hianyos: true }),
        }),
        'active-server-group': E('Melyik szervercsoporthoz továbbítson', '<group-name>', nevJo),
        group: K('Kliensek felőli interfészek csoportja', {
          '*': V('<group-name>', 'A csoport neve', nevJo, {
            interface: K('A kliensek felőli interfész', { '*': V('<interfész>', 'pl. ge-0/0/0.0', logikai, {}, { vege: true, alak: logikaiAlak }) }),
            'active-server-group': E('A csoport saját szervercsoportja', '<group-name>', nevJo),
          }, { hianyos: true }),
        }),
      }),
    }),
    services: K('Szolgáltatások', {
      'flow-monitoring': K('Folyam-export sablonok', {
        version9: K('9-es verzió', { template: K('Sablon', { '*': V('<sablon>', 'A sablon neve', nevJo, { 'ipv4-template': F('IPv4 mezők') }, { hianyos: true }) }) }),
      }),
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
            'proxy-arp': F('A router más hálózatba tartozó címekre is felel az ARP-kérdésre'),
            family: csalad,
          }),
        }),
      }),
    }),
    'routing-options': K('Útválasztási alapbeállítások', {
      'router-id': E('A router azonosítója', '<cím>', ip4),
      'autonomous-system': E('A saját AS-szám (BGP)', '<as>', asSzam),
      static: statikus(elotag4, halozat4, ip4),
      rib: K('Másik útvonaltábla', { 'inet6.0': K('IPv6 tábla', { static: statikus(elotag6, halozat6, ip6) }) }),
    }),
    protocols: K('Útválasztó protokollok', {
      ospf: ospf(false), ospf3: ospf(true), bgp,
      rip: ripAg('RIP (IPv4, 2-es verzió)'), ripng: ripAg('RIPng (IPv6)'),
      vrrp: K('VRRP általános beállításai', { 'version-3': F('VRRPv3 (IPv6-hoz)') }),
    }),
    'policy-options': K('Házirendek', {
      'prefix-list': K('Előtaglista', {
        '*': V('<list-name>', 'A lista neve', nevJo, { '*': V('<előtag>', 'pl. 192.168.1.0/24', elotag4, {}, { vege: true, alak: halozat4 }) }, { hianyos: true }),
      }),
      'as-path': K('AS_PATH-kifejezés', {
        '*': V('<név>', 'A kifejezés neve', nevJo, { '*': V('<regex>', 'pl. "()" = üres AS_PATH (saját útvonal)', (x) => !!junosRegex(x), {}, { vege: true }) }, { hianyos: true }),
      }),
      'policy-statement': K('Házirend', {
        '*': V('<policy-name>', 'A policy neve', nevJo, {
          term: K('Szabály', { '*': V('<term-név>', 'A szabály neve', (s) => /^[\w-]{1,63}$/.test(s), hazirendAg(), { hianyos: true }) }),
          ...hazirendAg(),
        }, { hianyos: true }),
      }),
    }),
  });
}

function jelszoAg(sugo) {
  return K(sugo, {
    'plain-text-password': F('A jelszót a router külön megkérdezi (nem látszik gépelés közben)'),
    'encrypted-password': E('Már titkosított jelszó', '"<hash>"', (x) => x.startsWith('$')),
  });
}

function syslogAg() {
  const szintek = () => Object.fromEntries(Object.keys(SYSLOG_SZINT).map((n) => [n, F(n)]));
  return Object.fromEntries(['any', 'daemon', 'kernel', 'authorization', 'interactive-commands'].map((n) => [n, K(`Forrás: ${n}`, szintek(), { egyErtek: true })]));
}

function snmpAg() {
  const szoveg = (x) => x.length > 0;
  const lista = (sugo, nev, jo) => K(sugo, { '*': V(nev, sugo, jo, {}, { vege: true }) }, { lista: true });
  return K('SNMP (lekérdezés és trapek)', {
    location: E('Hol van az eszköz', '"<szöveg>"', szoveg),
    contact: E('Ki a felelőse', '"<szöveg>"', szoveg),
    community: K('Community (v1/v2c „jelszó”)', {
      '*': V('<név>', 'A community neve', nevJo, {
        authorization: K('Jogosultság', { 'read-only': F('Csak olvasás'), 'read-write': F('Írás is') }, { egyErtek: true }),
        clients: lista('Honnan kérdezhető le', '<cím/hossz>', elotag4),
      }, { vege: true }),
    }),
    'trap-group': K('Trap-célpontok csoportja', {
      '*': V('<név>', 'A csoport neve (ez lesz a trap community-je)', nevJo, {
        version: K('Trap-verzió', { v1: F('v1'), v2: F('v2c'), all: F('mindkettő') }, { egyErtek: true }),
        targets: lista('Ide küldje a trapet', '<cím>', ip4),
        categories: K('Milyen események', { link: F('Portváltozás'), chassis: F('Hardver'), authentication: F('Hitelesítési hiba') }, { lista: true }),
      }, { hianyos: true }),
    }),
    view: K('Nézet: mely adatok látszanak', { '*': V('<név>', 'A nézet neve', nevJo, { oid: K('Ág', { '*': V('<oid>', 'pl. .1', (x) => /^\.?\d+(\.\d+)*$/.test(x), { include: F('Benne van'), exclude: F('Kimarad') }, { hianyos: true }) }) }, { hianyos: true }) }),
    v3: K('SNMPv3', {
      usm: K('Felhasználók', {
        'local-engine': K('Ezen az eszközön', {
          user: K('Felhasználó', {
            '*': V('<név>', 'A felhasználó neve', nevJo, {
              'authentication-sha': K('Hitelesítés SHA-val', { 'authentication-password': E('Jelszó (legalább 8 jel)', '<jelszó>', (x) => x.length >= 8) }),
              'privacy-aes128': K('Titkosítás AES-128-cal', { 'privacy-password': E('Jelszó (legalább 8 jel)', '<jelszó>', (x) => x.length >= 8) }),
            }, { hianyos: true }),
          }),
        }),
      }),
      vacm: vacmAg(),
    }),
  });
}

function vacmAg() {
  const nevek = (sugo, gyerekek) => K(sugo, { '*': V('<név>', sugo, nevJo, gyerekek, { hianyos: true }) });
  const szintek = Object.fromEntries(['none', 'authentication', 'privacy']
    .map((n) => [n, K(`Biztonsági szint: ${n}`, { 'read-view': E('Melyik nézetet olvashatja', '<nézet>', nevJo) })]));
  const modell = (tartalom) => K('Biztonsági modell', { usm: K('Felhasználó alapú (v3)', tartalom) });
  return K('Jogosultságok', {
    'security-to-group': K('Felhasználó → csoport', {
      'security-model': modell({ 'security-name': nevek('Felhasználó', { group: E('A csoportja', '<csoport>', nevJo) }) }),
    }),
    access: K('Csoportjogok', {
      group: nevek('Csoport', {
        'default-context-prefix': K('Alapkörnyezet', { 'security-model': modell({ 'security-level': K('Biztonsági szint', szintek) }) }),
      }),
    }),
  });
}

function bejovo() {
  const kapcsolok = (lista) => Object.fromEntries(lista.map((n) => [n, F(n)]));
  return K('Mi érheti el magát a routert ebből a zónából', {
    'system-services': K('Szolgáltatások', kapcsolok(['ping', 'ssh', 'telnet', 'dhcp', 'all']), { lista: true }),
    protocols: K('Útválasztó protokollok', kapcsolok(['ospf', 'bgp', 'all']), { lista: true }),
  });
}

function szabalyAg() {
  const lista = (sugo) => K(sugo, { '*': V('<név>', 'any vagy egy címjegyzék-név', nevJo, {}, { vege: true }) }, { lista: true });
  return {
    match: K('Mire vonatkozik', {
      'source-address': lista('Feladó (any vagy címjegyzék-név)'),
      'destination-address': lista('Címzett (any vagy címjegyzék-név)'),
      application: K('Alkalmazás', Object.fromEntries(Object.keys(JUNOS_ALKALMAZASOK).map((n) => [n, F(n)])), { lista: true }),
    }),
    then: K('Teendő', { permit: F('Engedi'), deny: F('Tiltja') }, { egyErtek: true }),
  };
}

function natCsoport(fajta) {
  const zona = (sugo) => K(sugo, { zone: E('Zóna', '<zóna>', nevJo) }, { egyErtek: true });
  const match = fajta === 'source' ? {
    'source-address': E('Forráshálózat', '<cím/hossz>', elotag4),
    'destination-address': E('Célhálózat', '<cím/hossz>', elotag4),
  } : {
    'destination-address': E('A nyilvános cím', '<cím/32>', elotag4),
    ...(fajta === 'destination' ? { 'destination-port': E('A nyilvános port', '<port>', szam(1, 65535)) } : {}),
  };
  const then = fajta === 'static' ? { 'static-nat': K('Fordítás', { prefix: E('A belső cím', '<cím/32>', elotag4) }) }
    : fajta === 'destination' ? { 'destination-nat': K('Fordítás', { pool: E('Melyik belső célpontra', '<pool-név>', nevJo) }) }
      : { 'source-nat': K('Fordítás', { interface: F('A kimenő interfész címére (PAT)'), pool: E('Egy címkészletre', '<pool-név>', nevJo), off: F('Nem fordít') }, { egyErtek: true }) };
  return K('Szabálycsoport', {
    '*': V('<rule-set>', 'A csoport neve', nevJo, {
      from: zona('Honnan érkezik'),
      ...(fajta === 'source' ? { to: zona('Hova megy') } : {}),
      rule: K('Szabály', { '*': V('<név>', 'A szabály neve', nevJo, { match: K('Feltétel', match), then: K('Teendő', then) }, { hianyos: true }) }),
    }, { hianyos: true }),
  });
}

function szuroTerm() {
  const lista = (sugo, nev, jo) => K(sugo, { '*': V(nev, sugo, jo, {}, { vege: true }) }, { lista: true });
  const portJo = (s) => !!portTartomany(s);
  return {
    from: K('Feltétel (mind teljesüljön)', {
      'source-address': lista('Feladó címe / hálózata', '<cím/hossz>', elotag4),
      'destination-address': lista('Címzett címe / hálózata', '<cím/hossz>', elotag4),
      protocol: K('Protokoll', { tcp: F('TCP'), udp: F('UDP'), icmp: F('ICMP'), ospf: F('OSPF') }, { lista: true }),
      'source-port': lista('Forrásport (szám, név vagy tartomány)', '<port>', portJo),
      'destination-port': lista('Célport (pl. http, https, domain, telnet, 8000-8080)', '<port>', portJo),
      'tcp-established': F('Már felépült TCP-kapcsolat csomagja (ACK vagy RST)'),
      'icmp-type': K('ICMP-típus', Object.fromEntries(Object.keys(JUNOS_ICMP).map((n) => [n, F(n)])), { lista: true }),
    }),
    then: K('Teendő', {
      accept: F('Átengedi'),
      discard: F('Csendben eldobja'),
      reject: F('Eldobja, és ICMP-üzenettel jelzi'),
      count: E('Számlálja a találatokat', '<számláló>', nevJo),
    }),
  };
}

function hazirendAg() {
  const lista = (sugo, nev) => K(sugo, { '*': V(nev, sugo, nevJo, {}, { vege: true }) }, { lista: true });
  return {
    from: K('Feltétel', {
      protocol: K('Honnan jön az útvonal', { static: F('Statikus'), direct: F('Közvetlenül kapcsolt'), ospf: F('OSPF'), bgp: F('BGP'), rip: F('RIP'), ripng: F('RIPng') }, { lista: true }),
      'route-filter': K('Előtagszűrő', {
        '*': V('<előtag>', 'pl. 0.0.0.0/0', (s) => elotag4(s) || elotag6(s), {
          exact: F('Pontosan ez az előtag'),
          orlonger: F('Ez vagy hosszabb (szűkebb) előtag'),
          longer: F('Csak a hosszabb előtagok'),
          upto: E('Ez, legfeljebb ilyen hosszig', '</hossz>', (x) => /^\/\d{1,2}$/.test(x)),
        }),
      }),
      'prefix-list': lista('Előtaglista', '<list-name>'),
      'as-path': lista('AS_PATH-kifejezés', '<név>'),
    }),
    then: K('Teendő', {
      accept: F('Elfogadás'),
      reject: F('Elutasítás'),
      'local-preference': E('LOCAL_PREF beállítása (nagyobb = jobb)', '<szám>', szam(0, 4294967295)),
      metric: E('MED beállítása (kisebb = jobb)', '<szám>', szam(0, 4294967295)),
      'as-path-prepend': E('AS-számok az út elejére, idézőjelben', '"<as as …>"', (x) => /^\d+( \d+)*$/.test(x)),
      'next-hop': K('Következő ugrás', { self: F('A router saját címe (iBGP felé)') }, { egyErtek: true }),
    }),
  };
}

// ---------------------------------------------------------------------------
// Operációs mód
// ---------------------------------------------------------------------------

const cimJo = (s) => ip4(s) || ip6(s);

/** A ping opciói (bármilyen sorrendben). */
function pingOpciok(melyseg = 4) {
  if (!melyseg) return {};
  const tovabb = () => pingOpciok(melyseg - 1);
  return {
    count: K('Hány csomag', { '*': V('<db>', '1–100', szam(1, 100), tovabb(), { vege: true }) }),
    source: K('Forráscím', { '*': V('<cím>', 'A router egyik címe', cimJo, tovabb(), { vege: true }) }),
    inet6: K('IPv6', tovabb(), { vege: true }),
    ttl: K('A csomag TTL-je', { '*': V('<ttl>', '1–255', szam(1, 255), tovabb(), { vege: true }) }),
    size: K('Adatméret bájtban', { '*': V('<bájt>', '0–65468', szam(0, 65468), tovabb(), { vege: true }) }),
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
      protocol: K('Csak egy forrásból', { static: F('Statikus'), rip: F('RIP (IPv4)'), ripng: F('RIPng'), ospf: F('OSPF (IPv4)'), ospf3: F('OSPFv3'), bgp: F('BGP'), direct: F('Közvetlen') }),
      'advertising-protocol': K('Amit egy szomszédnak küldünk', { bgp: K('BGP', { '*': V('<cím>', 'A szomszéd címe', ip4, {}, { vege: true }) }) }),
      'receive-protocol': K('Amit egy szomszédtól kaptunk', { bgp: K('BGP', { '*': V('<cím>', 'A szomszéd címe', ip4, {}, { vege: true }) }) }),
      table: K('Melyik tábla', { 'inet.0': F('IPv4'), 'inet6.0': F('IPv6') }),
      '*': V('<cím>', 'Merre menne ez a cím?', cimJo, {}, { vege: true }),
    }, { vege: true }),
    ospf: ospfExec('OSPF'),
    rip: K('RIP', { neighbor: F('RIP-interfészek') }),
    ripng: K('RIPng', { neighbor: F('RIPng-interfészek') }),
    ospf3: ospfExec('OSPFv3'),
    bgp: K('BGP', {
      summary: F('A szomszédok rövid állapota'),
      neighbor: K('Szomszédok részletesen', { '*': V('<cím>', 'Egy szomszéd címe', ip4, {}, { vege: true }) }, { vege: true }),
    }),
    ntp: K('Pontos idő', { associations: F('Időszerverek állapota'), status: F('Az óra állapota') }),
    system: K('Az eszköz egésze', { uptime: F('Pontos idő és futási idő') }),
    log: K('Naplófájlok', { messages: F('A rendszernapló') }),
    arp: K('ARP-tábla', {}, { vege: true }),
    vrrp: K('VRRP-csoportok', { summary: F('Rövid összefoglaló') }, { vege: true }),
    firewall: K('Csomagszűrők számlálói', {}, { vege: true }),
    security: K('Biztonság', {
      zones: K('Zónák', {}, { vege: true }),
      policies: K('Szabályok', {}, { vege: true }),
      nat: K('Címfordítás', {
        source: K('Forrás NAT', { summary: F('Szabályok') }),
        destination: K('Cél NAT', { summary: F('Szabályok') }),
        static: K('Statikus NAT', { rule: K('Szabályok', { all: F('Mind') }) }),
      }),
      flow: K('Kapcsolatok', { session: F('Élő kapcsolatok') }),
    }),
    dhcp: K('DHCP', {
      server: K('A helyi DHCP-szerver', { binding: F('Kiosztott címek'), statistics: F('Üzenetszámlálók') }),
      client: K('A router mint kliens', { binding: F('Kapott címek') }),
    }),
    services: K('Szolgáltatások', { accounting: K('Forgalmi statisztika', { flow: F('A mintavett folyamok') }),
      rpm: K('Próbamérés', { 'probe-results': F('Eredmények') }),
      'ip-monitoring': K('Útvonalváltás', { status: F('Állapot') }),
    }),
  }),
  ping: K('Elérhetőség vizsgálata', { '*': V('<cím>', 'Célcím', cimJo, pingOpciok(), { vege: true }) }),
  traceroute: K('Útvonal követése', { '*': V('<cím>', 'Célcím', cimJo, {}, { vege: true }) }),
  clear: K('Törlés', {
    bgp: K('BGP', { neighbor: K('Kapcsolatok újraindítása', { all: F('Minden szomszéd'), '*': V('<cím>', 'Szomszéd címe', ip4, {}, { vege: true }) }, { vege: true }) }),
    ospf: K('OSPF', { neighbor: F('Szomszédságok újraépítése (újraindítja az OSPF-et)') }),
    ospf3: K('OSPFv3', { neighbor: F('Szomszédságok újraépítése (újraindítja az OSPFv3-at)') }),
    arp: F('A tanult ARP-bejegyzések törlése'),
  }),
  request: K('Rendszerműveletek', {
    system: K('Az eszköz egésze', {
      reboot: F('Újraindítás'),
      configuration: K('Konfiguráció', { rescue: K('Mentőkonfiguráció', { save: F('A mostani érvényes konfiguráció elmentése') }) }),
    }),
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
    return [pingFolyamat(r, routerPing, ut[1], Number(opc('count') || 5), opc('source'), { ttl: Number(opc('ttl')) || undefined, meret: Number(opc('size') ?? 56) })];
  }
  if (ut[0] === 'traceroute') return [traceFolyamat(r, routerPing, ut[1])];
  if (k === 'clear arp') {
    for (const [ip, b] of Object.entries(r.arpTabla)) if (!b.statikus) delete r.arpTabla[ip];
    return [];
  }
  if (k === 'request system configuration rescue save') {
    r.junosRescue = r.junos.ervenyes.map((s) => [...s]);
    return ['[Szimulátor] A mentőkonfiguráció elmentve (rollback rescue hozza vissza).'];
  }
  if (ut[1] === 'bgp') {
    if (ut[0] === 'clear') {
      bgpTorol(r, ut[3] && ut[3] !== 'all' ? ut[3] : null);
      return [];
    }
    return ut[2] === 'summary' ? showBgpSummary(r) : showBgpNeighbor(r, ut[3]);
  }
  if (ut[1] === 'security') {
    if (ut[2] === 'zones') return showZonak(r);
    if (ut[2] === 'policies') return showSzabalyok(r);
    if (ut[2] === 'flow') return showSession(r);
    return showNat(r, ut[3]);
  }
  if (ut[1] === 'dhcp') {
    if (ut[2] === 'client') return showDhcpKliens(r);
    return ut[3] === 'statistics' ? showDhcpStat(r) : showDhcpKotes(r);
  }
  if (ut[0] === 'show' && ut[1] === 'route') {
    if (ut[2] === 'advertising-protocol') return showBgpHirdetett(r, ut[4]);
    if (ut[2] === 'receive-protocol') return showBgpKapott(r, ut[4]);
    if (ut[2] === 'protocol') return showRoute(r, { protokoll: ut[3] });
    if (ut[2] === 'table') return showRoute(r, { tabla: ut[3] });
    return showRoute(r, { cim: ut[2] });
  }
  if (ut[1] === 'rip' || ut[1] === 'ripng') return showRipSzomszed(r, ut[1] === 'rip' ? 4 : 6);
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
    case 'show firewall':
      return showFirewall(r);
    case 'show vrrp':
    case 'show vrrp summary':
      return showVrrp(r);
    case 'show arp':
      return showArp(r);
    case 'show ntp associations':
      return showNtpTarsak(r);
    case 'show ntp status':
      return showNtpAllapot(r);
    case 'show system uptime':
      return showIdo(r);
    case 'show services accounting flow':
      return showFolyamok(r);
    case 'show log messages':
      return showNaplo(r);
    case 'show services rpm probe-results':
      return showRpm(r);
    case 'show services ip-monitoring status':
      return showIpMonitoring(r);
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// Felügyelet: idő és napló
// ---------------------------------------------------------------------------

function showNtpTarsak(r) {
  const n = ntp(r);
  if (!n.szerverek.length) return ['[Szimulátor] Nincs beállított NTP-szerver (system ntp server).'];
  return ['     remote           refid           st t  when poll reach   delay   offset',
    '==============================================================================',
    ...n.szerverek.map((s) => {
      const ok = n.szinkron && n.szinkron.cim === s.cim;
      return `${ok ? '*' : ' '}${s.cim.padEnd(20)}${(ok ? '.GPS.' : '.INIT.').padEnd(16)}${String(ok ? n.szinkron.stratum : 16).padStart(2)} u     4   64 ${ok ? '  377   1.204   -0.310' : '    0   0.000    0.000'}`;
    })];
}

function showNtpAllapot(r) {
  const n = ntp(r);
  return n.szinkron
    ? [`status=0644 leap_none, sync_ntp, stratum=${n.szinkron.stratum + 1}, refid=${n.szinkron.cim}`]
    : ['status=c011 leap_alarm, sync_unspec, stratum=16, refid=INIT'];
}

function showIdo(r) {
  const d = datum(eszkozIdo(r.halozat, r) + zonaPerc(r) * 60000);
  const zona = r.idozona ? IDOZONAK[r.idozona.nev] : 'UTC';
  return [`Current time: ${d.szam} ${d.ido} ${zona}`, `Time Source:  ${idoPontos(r) ? 'NTP CLOCK' : 'LOCAL CLOCK'}`];
}

function showNaplo(r) {
  const p = naploz(r).puffer;
  return p.length ? [...p] : ['[Szimulátor] A naplóban még nincs esemény.'];
}

function showFolyamok(r) {
  const lista = folyamok(r);
  const celok = exportCelok(r);
  return [
    ...celok.map((c) => `Gyűjtő: ${c.cim}:${c.port}, ${c.verzio}-ös verzió`),
    `Aktív folyamok: ${lista.length}`,
    ...(lista.length ? ['Forrás           Cél              Prot  Célport  Csomag     Bájt',
      ...lista.slice(0, 20).map((f) => `${String(f.forras).padEnd(17)}${String(f.cel).padEnd(17)}${String(f.proto).padEnd(6)}${String(f.celPort ?? '-').padEnd(9)}${String(f.db).padEnd(11)}${f.bajt}`)] : []),
  ];
}

function showRipSzomszed(r, csalad) {
  const portok = ripPortok(r, csalad);
  if (!portok.length) return ['[Szimulátor] Nem fut ' + (csalad === 4 ? 'RIP' : 'RIPng') + ' egyik interfészen sem.'];
  return ['Neighbor             State   Send Mode   Receive Mode',
    ...portok.map((p) => `${p.nev.padEnd(21)}${(p.fent && !p.leallitva ? 'Up' : 'Dn').padEnd(8)}${(csalad === 4 ? 'mcast' : 'multicast').padEnd(12)}both`)];
}
