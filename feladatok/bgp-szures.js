/*
 * Haloszim feladat: BGP szűrés – prefix-lista, AS_PATH-feltétel, prepend, MED (bgp-szures)
 * A bgp-gyak hálózata, kész BGP-vel; a tanuló a kimenő szűrőket készíti el.
 */
(function (g) {
  const PC_KIINDULO = {
    PC1: { ip: '192.168.{L}.10', maszk: '255.255.255.0', atjaro: '192.168.{L}.1' },
    PC2: { ip: '198.51.100.10', maszk: '255.255.255.0', atjaro: '198.51.100.1' },
  };
  const ESZKOZOK = [
    { nev: 'NET', tipus: 'router', x: 440, y: 130, felirat: 'jobbra' },
    { nev: 'ISP1', tipus: 'router', x: 270, y: 245, felirat: 'balra' },
    { nev: 'ISP2', tipus: 'router', x: 610, y: 245, felirat: 'jobbra' },
    { nev: 'R1', tipus: 'router', x: 270, y: 385, felirat: 'balra' },
    { nev: 'R2', tipus: 'router', x: 610, y: 385, felirat: 'jobbra' },
    { nev: 'PC2', tipus: 'pc', x: 180, y: 40 },
    { nev: 'PC1', tipus: 'pc', x: 120, y: 480 },
  ];
  const FELIRATOK = [
    { x: 275, y: 55, igazit: 'start', szoveg: '198.51.100.0/24', halvany: true },
    { x: 440, y: 80, szoveg: 'AS 65300' },
    { x: 210, y: 215, igazit: 'end', szoveg: 'AS 65100' },
    { x: 670, y: 215, igazit: 'start', szoveg: 'AS 65200' },
    { x: 440, y: 340, szoveg: 'AS 65000' },
    { x: 440, y: 410, szoveg: '10.0.12.0/30', halvany: true },
    { x: 285, y: 315, igazit: 'start', szoveg: '203.0.113.0/30' },
    { x: 595, y: 315, igazit: 'end', szoveg: '203.0.113.4/30' },
    { x: 330, y: 190, igazit: 'end', szoveg: '100.64.1.0/30', halvany: true },
    { x: 550, y: 190, igazit: 'start', szoveg: '100.64.2.0/30', halvany: true },
    { x: 220, y: 540, igazit: 'start', szoveg: 'LAN 192.168.{L}.0/24', halvany: true },
    { x: 270, y: 440, szoveg: 'Lo 1.1.1.1', halvany: true },
    { x: 610, y: 440, szoveg: 'Lo 2.2.2.2', halvany: true },
  ];
  const CIMEK = (p) => [
    { eszkoz: 'R1', interfesz: p.r1[0], ip: '192.168.{L}.1/24', hova: 'LAN' },
    { eszkoz: 'R1', interfesz: p.r1[1], ip: '203.0.113.2/30', hova: 'ISP1 (eBGP)' },
    { eszkoz: 'R1', interfesz: p.r1[2], ip: '10.0.12.1/30', hova: 'R2' },
    { eszkoz: 'R1', interfesz: p.lo, ip: '1.1.1.1/32', hova: 'loopback' },
    { eszkoz: 'R2', interfesz: p.r2[0], ip: '203.0.113.6/30', hova: 'ISP2 (eBGP)' },
    { eszkoz: 'R2', interfesz: p.r2[1], ip: '10.0.12.2/30', hova: 'R1' },
    { eszkoz: 'R2', interfesz: p.lo, ip: '2.2.2.2/32', hova: 'loopback' },
    { eszkoz: 'ISP1', interfesz: p.isp[1], ip: '203.0.113.1/30', hova: 'R1' },
    { eszkoz: 'ISP1', interfesz: p.isp[0], ip: '100.64.1.1/30', hova: 'NET' },
    { eszkoz: 'ISP2', interfesz: p.isp[1], ip: '203.0.113.5/30', hova: 'R2' },
    { eszkoz: 'ISP2', interfesz: p.isp[0], ip: '100.64.2.1/30', hova: 'NET' },
    { eszkoz: 'NET', interfesz: p.net[0], ip: '198.51.100.1/24', hova: 'PC2' },
    { eszkoz: 'NET', interfesz: p.net[1], ip: '100.64.1.2/30', hova: 'ISP1' },
    { eszkoz: 'NET', interfesz: p.net[2], ip: '100.64.2.2/30', hova: 'ISP2' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{L}.10/24', atjaro: '192.168.{L}.1', hova: 'LAN' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '198.51.100.10/24', atjaro: '198.51.100.1', hova: 'internet' },
  ];
  const G = (n) => `GigabitEthernet0/0/${n}`;
  const M30 = '255.255.255.252';
  const M32 = '255.255.255.255';
  const NETH = '198.51.100.0/24';

  const CELOK = [
    { tipus: 'bgp-nem-hirdet', eszkoz: 'R1', cim: '203.0.113.1', halozat: '198.51.100.0/24', szoveg: 'R1 nem hirdeti ISP1-nek az internetes hálózatot' },
    { tipus: 'bgp-nem-hirdet', eszkoz: 'R2', cim: '203.0.113.5', halozat: '198.51.100.0/24', szoveg: 'R2 nem hirdeti ISP2-nek az internetes hálózatot' },
    { tipus: 'bgp-ut', eszkoz: 'ISP1', halozat: '192.168.{L}.0/24', asPath: '65300 65200 65000', szoveg: 'ISP1 a hosszabbított közvetlen út helyett a NET-en át éri el a LAN-t' },
    { tipus: 'bgp-ut', eszkoz: 'ISP2', halozat: '192.168.{L}.0/24', asPath: '65000', med: 50, szoveg: 'ISP2 a LAN-t 50-es MED-del kapja' },
    { tipus: 'bgp-ut', eszkoz: 'NET', halozat: '192.168.{L}.0/24', asPath: '65200 65000', szoveg: 'A bejövő forgalom ISP2-n jön' },
    { tipus: 'ping', honnan: 'PC1', ip: '198.51.100.10', db: 3, szoveg: 'PC1 → PC2 ping' },
  ];

  const kivalaszt = {
    hol: 'eszkoz', eszkoz: 'R1',
    szoveg: 'Kattints R1-re.',
    miert: 'A BGP már működik (LOCAL_PREF-fel ISP2 a fő kijárat); most a hirdetéseket szűrjük.',
    kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
  };

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'bgp-szures',
    tipus: 'Dinamikus routing',
    cim: 'BGP szűrés: prefix-lista, AS_PATH, prepend, MED',
    szint: 'haladó',
    valtozok: { L: { tipus: 'szam', alap: 10, min: 10, max: 250 } },
    leiras: [
      'A céged (AS 65000) két szolgáltatóhoz csatlakozik, a BGP már működik, a kimenő forgalom ISP2-n megy.',
      'Elvárás: a céged ne legyen tranzit (csak a saját LAN-t hirdesse), a bejövő forgalom is ISP2-n jöjjön, és ISP2 50-es MED-del kapja a LAN-t.',
    ],
    lepesek: [
      {
        cel: 'Nézd meg, mit hirdet R1 az ISP1-nek.',
        parancsok: 'R1-en: `enable`, `show ip bgp neighbors 203.0.113.1 advertised-routes`',
        tippek: ['Ha a 198.51.100.0 is köztük van, a céged átmenő (tranzit) hálózat lett.'],
      },
      {
        cel: 'R1 az ISP1 felé csak a saját AS-ből származó utakat hirdesse (AS_PATH-feltétel), és hosszabbítsa meg az utat a saját AS háromszori hozzáfűzésével.',
        parancsok: 'R1-en: `configure terminal`, `ip as-path access-list 1 permit ^$`, `route-map ISP1-KI permit 10`, `match as-path 1`, `set as-path prepend 65000 65000 65000`, `exit`, `router bgp 65000`, `neighbor 203.0.113.1 route-map ISP1-KI out`',
        tippek: ['A ^$ az üres AS_PATH, vagyis a saját utak.'],
      },
      {
        cel: 'R2 az ISP2 felé csak a LAN-t hirdesse (prefix-lista), 50-es MED értékkel.',
        parancsok: 'R2-n: `enable`, `configure terminal`, `ip prefix-list SAJAT permit 192.168.{L}.0/24`, `route-map ISP2-KI permit 10`, `match ip address prefix-list SAJAT`, `set metric 50`, `exit`, `router bgp 65000`, `neighbor 203.0.113.5 route-map ISP2-KI out`',
        tippek: ['A route-map végén rejtett tiltás van: ami nem illeszkedik, nem megy ki.'],
      },
      {
        cel: 'Ellenőrizd a szűrőket R2-n.',
        parancsok: 'R2-n: `end`, `show route-map`, `show ip prefix-list`',
        tippek: ['A match és set sorokat nézd.'],
      },
      {
        cel: 'Ellenőrizd a NET routeren, merre jön vissza a forgalom a LAN felé.',
        parancsok: 'NET-en: `enable`, `show ip bgp`',
        tippek: ['A prepend miatt az ISP1-es út hosszabb.'],
      },
      {
        cel: 'Végső ellenőrzés: PC1 és PC2 érje el egymást.',
        parancsok: 'PC1-en: `ping 198.51.100.10`',
        tippek: ['Várj néhány másodpercet a változások után.'],
      },
    ],
    cimterv: CIMEK({ r1: ['G0/0/0', 'G0/0/1', 'G0/0/2'], r2: ['G0/0/1', 'G0/0/2'], isp: ['G0/0/1', 'G0/0/2'], net: ['G0/0/0', 'G0/0/1', 'G0/0/2'], lo: 'Loopback0' }),
    topologia: {
      meret: { szel: 860, mag: 590 },
      eszkozok: ESZKOZOK,
      kabelek: [
        ['NET', G(0), 'PC2', 'FastEthernet0'],
        ['NET', G(1), 'ISP1', G(1)],
        ['NET', G(2), 'ISP2', G(1)],
        ['ISP1', G(2), 'R1', G(1)],
        ['ISP2', G(2), 'R2', G(1)],
        ['R1', G(2), 'R2', G(2)],
        ['R1', G(0), 'PC1', 'FastEthernet0'],
      ],
      feliratok: FELIRATOK,
    },
    kiindulo: {
      NET: {
        portok: { [G(0)]: { ip: '198.51.100.1', maszk: '255.255.255.0' }, [G(1)]: { ip: '100.64.1.2', maszk: M30 }, [G(2)]: { ip: '100.64.2.2', maszk: M30 } },
        bgp: { as: 65300, routerId: '30.30.30.30', szomszedok: [{ cim: '100.64.1.1', remoteAs: 65100 }, { cim: '100.64.2.1', remoteAs: 65200 }], halozatok: [{ cim: '198.51.100.0', hossz: 24 }] },
      },
      ISP1: {
        portok: { [G(1)]: { ip: '100.64.1.1', maszk: M30 }, [G(2)]: { ip: '203.0.113.1', maszk: M30 } },
        bgp: { as: 65100, routerId: '10.10.10.10', szomszedok: [{ cim: '100.64.1.2', remoteAs: 65300 }, { cim: '203.0.113.2', remoteAs: 65000 }], halozatok: [] },
      },
      ISP2: {
        portok: { [G(1)]: { ip: '100.64.2.1', maszk: M30 }, [G(2)]: { ip: '203.0.113.5', maszk: M30 } },
        bgp: { as: 65200, routerId: '20.20.20.20', szomszedok: [{ cim: '100.64.2.2', remoteAs: 65300 }, { cim: '203.0.113.6', remoteAs: 65000 }], halozatok: [] },
      },
      R1: {
        portok: {
          [G(0)]: { ip: '192.168.{L}.1', maszk: '255.255.255.0', leiras: 'LAN' },
          [G(1)]: { ip: '203.0.113.2', maszk: M30, leiras: 'ISP1' },
          [G(2)]: { ip: '10.0.12.1', maszk: M30, leiras: 'R2' },
          Loopback0: { ip: '1.1.1.1', maszk: M32 },
        },
        statikus: [{ halozat: '2.2.2.2', maszk: M32, kovetkezo: '10.0.12.2' }],
        parancsok: ['router bgp 65000', 'bgp router-id 1.1.1.1', 'neighbor 203.0.113.1 remote-as 65100', 'neighbor 2.2.2.2 remote-as 65000', 'neighbor 2.2.2.2 update-source loopback0', 'neighbor 2.2.2.2 next-hop-self', 'network 192.168.{L}.0 mask 255.255.255.0'],
      },
      R2: {
        portok: {
          [G(1)]: { ip: '203.0.113.6', maszk: M30, leiras: 'ISP2' },
          [G(2)]: { ip: '10.0.12.2', maszk: M30, leiras: 'R1' },
          Loopback0: { ip: '2.2.2.2', maszk: M32 },
        },
        statikus: [{ halozat: '1.1.1.1', maszk: M32, kovetkezo: '10.0.12.1' }],
        parancsok: ['route-map ISP2-BE permit 10', 'set local-preference 200', 'exit', 'router bgp 65000', 'bgp router-id 2.2.2.2', 'neighbor 203.0.113.5 remote-as 65200', 'neighbor 203.0.113.5 route-map ISP2-BE in', 'neighbor 1.1.1.1 remote-as 65000', 'neighbor 1.1.1.1 update-source loopback0', 'neighbor 1.1.1.1 next-hop-self'],
      },
      ...PC_KIINDULO,
    },
    celok: CELOK,
    bemutato: [
      kivalaszt,
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: '`enable`, majd `show ip bgp neighbors 203.0.113.1 advertised-routes`.',
        miert: 'R1 a LAN mellett az ISP2-től tanult 198.51.100.0-t is továbbadja ISP1-nek: ez tranzit.',
        be: ['enable', 'show ip bgp neighbors 203.0.113.1 advertised-routes'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp', 'neighbors'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: '`configure terminal`, `ip as-path access-list 1 permit ^$`, `route-map ISP1-KI permit 10`, `match as-path 1`, `set as-path prepend 65000 65000 65000`, `exit`, `router bgp 65000`, `neighbor 203.0.113.1 route-map ISP1-KI out`.',
        miert: 'Csak az üres AS_PATH-ú (saját) út mehet ki, háromszoros hozzáfűzéssel.',
        be: ['configure terminal', 'ip as-path access-list 1 permit ^$', 'route-map ISP1-KI permit 10', 'match as-path 1', 'set as-path prepend 65000 65000 65000', 'exit', 'router bgp 65000', 'neighbor 203.0.113.1 route-map ISP1-KI out'],
        kesz: { tipus: 'bgp-ut', eszkoz: 'NET', halozat: '192.168.{L}.0/24', asPath: '65200 65000' },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: '`enable`, `configure terminal`, `ip prefix-list SAJAT permit 192.168.{L}.0/24`, `route-map ISP2-KI permit 10`, `match ip address prefix-list SAJAT`, `set metric 50`, `exit`, `router bgp 65000`, `neighbor 203.0.113.5 route-map ISP2-KI out`.',
        miert: 'Csak a LAN megy ki, MED 50-nel.',
        be: ['enable', 'configure terminal', 'ip prefix-list SAJAT permit 192.168.{L}.0/24', 'route-map ISP2-KI permit 10', 'match ip address prefix-list SAJAT', 'set metric 50', 'exit', 'router bgp 65000', 'neighbor 203.0.113.5 route-map ISP2-KI out'],
        kesz: { tipus: 'bgp-ut', eszkoz: 'ISP2', halozat: '192.168.{L}.0/24', asPath: '65000', med: 50 },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: '`end`, `show route-map`, `show ip prefix-list`.',
        miert: 'Látszik a feltétel (Match clauses) és a módosítás (Set clauses).',
        be: ['end', 'show route-map', 'show ip prefix-list'],
        kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['show', 'ip', 'prefix-list'] },
      },
      {
        hol: 'terminal', eszkoz: 'NET',
        szoveg: '`enable`, majd `show ip bgp`.',
        miert: 'A legjobb út a LAN felé a 65200 65000: a bejövő forgalom is ISP2-n jön.',
        be: ['enable', 'show ip bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['show', 'ip', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: '`ping 198.51.100.10`',
        miert: 'A szűrés után is elérik egymást.',
        be: ['ping 198.51.100.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '198.51.100.10'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kattints az Ellenőrzés gombra.',
        miert: 'Minden célnak zöldnek kell lennie.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    magyarazat: [
      { cim: 'Miért kell kimenő szűrő?', szoveg: ['Szűrés nélkül a határrouter az egyik szolgáltatótól tanult utat a másiknak is hirdeti. Élesben a cég csak a saját hálózatait hirdesse.'] },
      { cim: 'Feltétel és módosítás', szoveg: ['A route-map bejegyzései sorszám szerint futnak: az első illeszkedő dönt. Egy sorban felsorolt több lista VAGY kapcsolat, a különböző match sorok ÉS kapcsolat. Ha egy bejegyzés sem illeszkedik, az út kiesik.'] },
      { cim: 'AS_PATH prepend és MED', szoveg: ['A prepend hosszabbnak mutatja az utat, így a bejövő forgalom a másik szolgáltatón jön. A MED csak ugyanazon szomszéd AS két bejárata között dönt, ezért itt csak látszik ISP2-n, a választást nem változtatja meg.'] },
      { cim: 'A szimulátor eltérései', szoveg: ['A szűrők itt azonnal hatnak; valódi Cisco eszközön a módosítás után clear ip bgp * soft out kell.'] },
    ],
    gyartok: {
      mikrotik: {
        lepesek: [
          {
            cel: 'Nézd meg R1 BGP-útjait és kapcsolatait.',
            parancsok: 'R1-en: `/routing route print detail`, `/routing bgp connection print`',
            tippek: ['Szűrő nélkül a RouterOS minden legjobb BGP-utat továbbad: ez tranzit.'],
          },
          {
            cel: 'R1 az ISP1 felé csak a saját AS-ből származó utakat hirdesse (AS_PATH hossza 0), és a saját AS négyszer szerepeljen az úton.',
            parancsok: 'R1-en: `/routing filter rule add chain=isp1-ki rule="if (bgp-path-len == 0) {set bgp-path-prepend 4; accept}"`, `/routing bgp connection set toISP1 output.filter-chain=isp1-ki`',
            tippek: ['A bgp-path-prepend azt adja meg, hányszor szerepeljen a saját AS összesen.'],
          },
          {
            cel: 'R2 az ISP2 felé csak a LAN-t hirdesse, 50-es MED értékkel.',
            parancsok: 'R2-n: `/routing filter rule add chain=isp2-ki rule="if (dst == 192.168.{L}.0/24) {set bgp-out-med 50; accept}"`, `/routing bgp connection set toISP2 output.filter-chain=isp2-ki`',
            tippek: ['eBGP felé a MED-et a bgp-out-med állítja.'],
          },
          {
            cel: 'Ellenőrizd a szűrőszabályokat R2-n.',
            parancsok: 'R2-n: `/routing filter rule print`',
            tippek: ['A lánc végén rejtett eldobás van.'],
          },
          {
            cel: 'Ellenőrizd a NET routeren, merre jön vissza a forgalom a LAN felé.',
            parancsok: 'NET-en: `/routing route print detail`',
            tippek: ['A prepend miatt az ISP1-es út hosszabb.'],
          },
          {
            cel: 'Végső ellenőrzés: PC1 és PC2 érje el egymást.',
            parancsok: 'PC1-en: `ping 198.51.100.10`',
            tippek: ['Várj néhány másodpercet a változások után.'],
          },
        ],
        cimterv: CIMEK({ r1: ['ether1', 'ether2', 'ether3'], r2: ['ether1', 'ether3'], isp: ['ether2', 'ether3'], net: ['ether1', 'ether2', 'ether3'], lo: 'lo' }),
        topologia: {
          meret: { szel: 860, mag: 590 },
          eszkozok: ESZKOZOK,
          kabelek: [
            ['NET', 'ether1', 'PC2', 'FastEthernet0'],
            ['NET', 'ether2', 'ISP1', 'ether2'],
            ['NET', 'ether3', 'ISP2', 'ether2'],
            ['ISP1', 'ether3', 'R1', 'ether2'],
            ['ISP2', 'ether3', 'R2', 'ether1'],
            ['R1', 'ether3', 'R2', 'ether3'],
            ['R1', 'ether1', 'PC1', 'FastEthernet0'],
          ],
          feliratok: FELIRATOK,
        },
        kiindulo: {
          NET: {
            ipCimek: [{ cim: '198.51.100.1/24', interfesz: 'ether1' }, { cim: '100.64.1.2/30', interfesz: 'ether2' }, { cim: '100.64.2.2/30', interfesz: 'ether3' }],
            cimListak: [{ lista: 'bgp-networks', cim: '198.51.100.0/24' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65300, routerId: '30.30.30.30' }],
            bgpKapcsolatok: [
              { nev: 'toISP1', peldany: 'bgp1', remoteCim: '100.64.1.1', remoteAs: 65100, halozatLista: 'bgp-networks' },
              { nev: 'toISP2', peldany: 'bgp1', remoteCim: '100.64.2.1', remoteAs: 65200, halozatLista: 'bgp-networks' },
            ],
          },
          ISP1: {
            ipCimek: [{ cim: '100.64.1.1/30', interfesz: 'ether2' }, { cim: '203.0.113.1/30', interfesz: 'ether3' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65100, routerId: '10.10.10.10' }],
            bgpKapcsolatok: [
              { nev: 'toNET', peldany: 'bgp1', remoteCim: '100.64.1.2', remoteAs: 65300 },
              { nev: 'toUgyfel', peldany: 'bgp1', remoteCim: '203.0.113.2', remoteAs: 65000 },
            ],
          },
          ISP2: {
            ipCimek: [{ cim: '100.64.2.1/30', interfesz: 'ether2' }, { cim: '203.0.113.5/30', interfesz: 'ether3' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65200, routerId: '20.20.20.20' }],
            bgpKapcsolatok: [
              { nev: 'toNET', peldany: 'bgp1', remoteCim: '100.64.2.2', remoteAs: 65300 },
              { nev: 'toUgyfel', peldany: 'bgp1', remoteCim: '203.0.113.6', remoteAs: 65000 },
            ],
          },
          R1: {
            ipCimek: [{ cim: '192.168.{L}.1/24', interfesz: 'ether1' }, { cim: '203.0.113.2/30', interfesz: 'ether2' }, { cim: '10.0.12.1/30', interfesz: 'ether3' }, { cim: '1.1.1.1/32', interfesz: 'lo' }],
            mtUtak: [{ dst: '2.2.2.2/32', gateway: '10.0.12.2' }],
            parancsok: ['/ip firewall address-list add list=bgp-networks address=192.168.{L}.0/24', '/routing bgp instance add name=bgp1 as=65000 router-id=1.1.1.1', '/routing bgp connection add name=toISP1 instance=bgp1 remote.address=203.0.113.1 remote.as=65100 local.role=ebgp output.network=bgp-networks', '/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp local.address=1.1.1.1 nexthop-choice=force-self output.network=bgp-networks'],
          },
          R2: {
            ipCimek: [{ cim: '203.0.113.6/30', interfesz: 'ether1' }, { cim: '10.0.12.2/30', interfesz: 'ether3' }, { cim: '2.2.2.2/32', interfesz: 'lo' }],
            mtUtak: [{ dst: '1.1.1.1/32', gateway: '10.0.12.1' }],
            parancsok: ['/routing bgp instance add name=bgp1 as=65000 router-id=2.2.2.2', '/routing filter rule add chain=isp2-be rule="set bgp-local-pref 200; accept"', '/routing bgp connection add name=toISP2 instance=bgp1 remote.address=203.0.113.5 remote.as=65200 local.role=ebgp input.filter=isp2-be', '/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp local.address=2.2.2.2 nexthop-choice=force-self'],
          },
          ...PC_KIINDULO,
        },
        bemutato: [
          kivalaszt,
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: '`/routing route print detail`',
            miert: 'R1 az ISP2-s utat tartja a legjobbnak, és szűrő nélkül ISP1-nek is továbbadná.',
            be: ['/routing route print detail'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/routing', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: '`/routing filter rule add chain=isp1-ki rule="if (bgp-path-len == 0) {set bgp-path-prepend 4; accept}"`, majd `/routing bgp connection set toISP1 output.filter-chain=isp1-ki`.',
            miert: 'Csak a saját (AS_PATH nélküli) út mehet ki, meghosszabbítva.',
            be: ['/routing filter rule add chain=isp1-ki rule="if (bgp-path-len == 0) {set bgp-path-prepend 4; accept}"', '/routing bgp connection set toISP1 output.filter-chain=isp1-ki'],
            kesz: { tipus: 'bgp-ut', eszkoz: 'NET', halozat: '192.168.{L}.0/24', asPath: '65200 65000' },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: '`/routing filter rule add chain=isp2-ki rule="if (dst == 192.168.{L}.0/24) {set bgp-out-med 50; accept}"`, majd `/routing bgp connection set toISP2 output.filter-chain=isp2-ki`.',
            miert: 'Csak a LAN megy ki, MED 50-nel.',
            be: ['/routing filter rule add chain=isp2-ki rule="if (dst == 192.168.{L}.0/24) {set bgp-out-med 50; accept}"', '/routing bgp connection set toISP2 output.filter-chain=isp2-ki'],
            kesz: { tipus: 'bgp-ut', eszkoz: 'ISP2', halozat: '192.168.{L}.0/24', asPath: '65000', med: 50 },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: '`/routing filter rule print`',
            miert: 'Látszik a lánc neve és a szabály.',
            be: ['/routing filter rule print'],
            kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['/routing', 'filter', 'rule', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'NET',
            szoveg: '`/routing route print detail`',
            miert: 'A legjobb út a LAN felé: 65200,65000.',
            be: ['/routing route print detail'],
            kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['/routing', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: '`ping 198.51.100.10`',
            miert: 'A szűrés után is elérik egymást.',
            be: ['ping 198.51.100.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '198.51.100.10'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kattints az Ellenőrzés gombra.',
            miert: 'Minden célnak zöldnek kell lennie.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        magyarazat: [
          { cim: 'Miért kell kimenő szűrő?', szoveg: ['Szűrés nélkül a határrouter az egyik szolgáltatótól tanult utat a másiknak is hirdeti. Élesben a cég csak a saját hálózatait hirdesse.'] },
          { cim: 'Feltétel és módosítás', szoveg: ['A route-map bejegyzései sorszám szerint futnak: az első illeszkedő dönt. Egy sorban felsorolt több lista VAGY kapcsolat, a különböző match sorok ÉS kapcsolat. Ha egy bejegyzés sem illeszkedik, az út kiesik.'] },
          { cim: 'AS_PATH prepend és MED', szoveg: ['A prepend hosszabbnak mutatja az utat, így a bejövő forgalom a másik szolgáltatón jön. A MED csak ugyanazon szomszéd AS két bejárata között dönt, ezért itt csak látszik ISP2-n, a választást nem változtatja meg.'] },
          { cim: 'Cisco és MikroTik', szoveg: ['route-map + prefix-list + as-path access-list helyett RouterOS-ben /routing filter rule van, if feltétellel. Az AS_PATH reguláris kifejezés itt AS-számokon illeszkedik, nem karaktereken.'] },
        ],
      },
    },
  });
})(globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'bgp-szures'; })[0];
  function ip(p, c) { return 'set interfaces ' + p + ' unit 0 family inet address ' + c; }
  function nev(p) { return p.replace('GigabitEthernet', 'ge-'); }
  // Egy lépés: [teendő célja, eszköz, parancsok, tipp, magyarázat, kész-feltétel]
  function L(cel, eszkoz, be, tipp, miert, kesz) {
    var p = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + '-en: ' + p, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: eszkoz + ': ' + p + '.', miert: miert, be: be, kesz: kesz } };
  }
  function P(eszkoz) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: Array.prototype.slice.call(arguments, 1) }; }
  function valtozat(elso, lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (x) { return x.teendo; });
    tobbi.bemutato = [{ hol: 'eszkoz', eszkoz: elso, szoveg: 'Kattints ' + elso + '-re.', miert: 'Juniper router: a beállítás a `configure` módban készül, és a `commit` után lép életbe.', kesz: { tipus: 'kivalasztva', eszkoz: elso } }]
      .concat(lepesek.map(function (x) { return x.demo; }))
      .concat([{ hol: 'ellenorzes', szoveg: 'Kész! Kattints az Ellenőrzés gombra.', miert: 'Az ellenőrző az eredményt nézi: szomszédságok, BGP-utak, próbák.', kesz: { tipus: 'ellenorzes' } }]);
    return tobbi;
  }
  var JUNOS = { cim: 'BGP Junosban', szoveg: [
    'A saját AS-szám és a router ID a `routing-options` alatt van (`autonomous-system`, `router-id`). A szomszédok csoportokban vannak: `protocols bgp group <név>`, `type external` (eBGP) vagy `type internal` (iBGP).',
    'Nincs `network` parancs: amit a router hirdet, azt házirend (`policy-options policy-statement`) és `export` dönti el. A tanult BGP-utak maguktól továbbmennek, a kapcsolt és statikus hálózatok csak akkor, ha egy házirend elfogadja őket.',
    ['Ellenőrzés: `show bgp summary`, `show route protocol bgp`, `show route advertising-protocol bgp <szomszéd>`, `show route receive-protocol bgp <szomszéd>`.',
      'A BGP-útvonal preferenciája 170 (a Cisco 20 / 200 helyett).'],
  ] };
  var COMMIT = { cim: 'Jelölt konfiguráció', szoveg: ['A `set` és `delete` sorok csak a jelölt konfigurációt írják. `show | compare` mutatja a változást, `commit` érvényesíti, `commit and-quit` ki is lép.'] };

  var G = function (n) { return 'ge-0/0/' + n; };
  // A Juniper routerek portjai és címei az eredeti feladatból; a szolgáltatói routerek Ciscók maradnak.
  function juniper(k) {
    var p = f.kiindulo[k].portok, ki = [];
    Object.keys(p).forEach(function (n) {
      var h = p[n].maszk === '255.255.255.0' ? 24 : p[n].maszk === '255.255.255.255' ? 32 : 30;
      ki.push(ip(n === 'Loopback0' ? 'lo0' : nev(n), p[n].ip + '/' + h));
    });
    (f.kiindulo[k].statikus || []).forEach(function (s) {
      var h = s.maszk === '255.255.255.255' ? 32 : s.maszk === '255.255.255.0' ? 24 : 30;
      ki.push('set routing-options static route ' + s.halozat + '/' + h + ' next-hop ' + s.kovetkezo);
    });
    return ki;
  }
  function kiindulas(sajat, extra) {
    var ki = {};
    Object.keys(f.kiindulo).forEach(function (k) {
      ki[k] = sajat.indexOf(k) >= 0 ? { parancsok: juniper(k).concat((extra || {})[k] || []) } : f.kiindulo[k];
    });
    return ki;
  }
  function topo(sajat) {
    return { meret: f.topologia.meret, feliratok: f.topologia.feliratok,
      eszkozok: f.topologia.eszkozok.map(function (e) { return Object.assign({}, e, { gyarto: sajat.indexOf(e.nev) >= 0 ? 'juniper' : 'cisco' }); }),
      kabelek: f.topologia.kabelek.map(function (k) {
        return [k[0], sajat.indexOf(k[0]) >= 0 ? nev(k[1]) : k[1], k[2], sajat.indexOf(k[2]) >= 0 ? nev(k[3]) : k[3]];
      }) };
  }
  function cimterv(sajat) {
    return f.cimterv.map(function (s) {
      var t = Object.assign({}, s);
      if (sajat.indexOf(t.eszkoz) >= 0) t.interfesz = t.interfesz.replace('G0/0/', 'ge-0/0/').replace('Loopback0', 'lo0');
      return t;
    });
  }
  var ISPMEGJ = { cim: 'Vegyes hálózat', szoveg: ['A szolgáltatók routerei Cisco (IOS-szerű) eszközök: a BGP szabványos protokoll, a két gyártó gond nélkül beszélget.'] };
  function asz(as, rid) { return ['set routing-options autonomous-system ' + as, 'set routing-options router-id ' + rid]; }
  function ebgp(cim, as) { return ['set protocols bgp group ISP type external', 'set protocols bgp group ISP neighbor ' + cim + ' peer-as ' + as]; }
  function ibgp(helyi, tarsak) {
    return ['set protocols bgp group BELSO type internal', 'set protocols bgp group BELSO local-address ' + helyi]
      .concat(tarsak.map(function (c) { return 'set protocols bgp group BELSO neighbor ' + c; }));
  }
  function pol(n, s) { return 'set policy-options policy-statement ' + n + ' ' + s; }
  var NHS = [pol('NHS', 'term 1 from protocol bgp'), pol('NHS', 'term 1 then next-hop self'), 'set protocols bgp group BELSO export NHS'];
  function lan(halo) {
    return [pol('LAN', 'term 1 from protocol direct'), pol('LAN', 'term 1 from route-filter ' + halo + ' exact'), pol('LAN', 'term 1 then accept'), 'set protocols bgp group ISP export LAN', 'set protocols bgp group BELSO export LAN'];
  }
  function sz(e, c) { return { tipus: 'bgp-szomszed', eszkoz: e, cim: c }; }

  var R = ['R1', 'R2'], LAN = '192.168.{L}.0/24';
  // Kész BGP (mint a Cisco-változat kiindulása): eBGP, iBGP, LAN-hirdetés, ISP2 a fő kijárat.
  var LP = [pol('LP', 'then local-preference 200'), 'set protocols bgp group ISP import LP'];
  var KESZ = {
    R1: asz(65000, '1.1.1.1').concat(ebgp('203.0.113.1', 65100), ibgp('1.1.1.1', ['2.2.2.2']), lan(LAN), NHS),
    R2: asz(65000, '2.2.2.2').concat(ebgp('203.0.113.5', 65200), ibgp('2.2.2.2', ['1.1.1.1']), lan(LAN), NHS, LP),
  };
  // A szűrő házirend az „export” sorban a LAN elé kerül, ezért a régi sort újra kell írni.
  function szuro(n) { return ['delete protocols bgp group ISP export', 'set protocols bgp group ISP export [ ' + n + ' LAN ]']; }
  var TRANZIT = [pol('TRANZIT', 'term 1 from protocol bgp'), pol('TRANZIT', 'term 1 from route-filter 198.51.100.0/24 exact'), pol('TRANZIT', 'term 1 then reject')];
  var lepesek = [
    L('Nézd meg R1-en, mit hirdetsz most az első szolgáltatónak.', 'R1', ['show route advertising-protocol bgp 203.0.113.1'],
      'A saját LAN-on kívül más is kimegy?', 'A tanult internetes hálózat is kimegy: a céged átmenő (tranzit) AS lett.', P('R1', 'show', 'route', 'advertising-protocol')),
    L('Tiltsd meg R1-en, hogy az internetes hálózatot visszahirdesse az első szolgáltatónak.', 'R1', ['configure'].concat(TRANZIT, szuro('TRANZIT'), ['commit']),
      'Házirend reject teendővel, a külső csoport export listájának elején.', 'A lánc első döntése számít.', { tipus: 'bgp-nem-hirdet', eszkoz: 'R1', cim: '203.0.113.1', halozat: '198.51.100.0/24' }),
    L('Ugyanezt állítsd be R2-n is.', 'R2', ['configure'].concat(TRANZIT, szuro('TRANZIT'), ['commit']),
      'Ugyanaz a házirend R2-n.', 'Most R2 amúgy sem küldi vissza ISP2-nek, amit tőle tanult, de ha az a link kiesne, az ISP1-től tanult utat már hirdetné neki. A szűrő ezt előzi meg.', P('R2', 'commit')),
    L('R1-en hosszabbítsd meg az AS_PATH-t az első szolgáltató felé, hogy a bejövő forgalom a másik úton jöjjön.', 'R1',
      [pol('PREPEND', 'term 1 from protocol direct'), pol('PREPEND', 'term 1 from route-filter ' + LAN + ' exact'), pol('PREPEND', 'term 1 then as-path-prepend "65000 65000 65000"'), pol('PREPEND', 'term 1 then accept')].concat(szuro('TRANZIT PREPEND'), ['commit']),
      'Külön házirendet írj, és csak a külső csoportban használd, különben a belső szomszéd is a hosszabbított utat kapja.', 'A hosszabb AS_PATH-ot a távoli routerek kerülik.', { tipus: 'bgp-ut', eszkoz: 'NET', halozat: LAN, asPath: '65200 65000' }),
    L('R2-n adj 50-es MED-et a saját LAN-nak a második szolgáltató felé.', 'R2',
      [pol('MED', 'term 1 from protocol bgp'), pol('MED', 'term 1 from route-filter ' + LAN + ' exact'), pol('MED', 'term 1 then metric 50'), pol('MED', 'term 1 then accept')].concat(szuro('TRANZIT MED'), ['commit and-quit']),
      'A MED a metric teendő; a házirend az export listában a LAN elé kerüljön.', 'A MED a szomszéd AS-nek szóló kérés: merre küldje a forgalmat.', { tipus: 'bgp-ut', eszkoz: 'ISP2', halozat: LAN, asPath: '65000', med: 50 }),
    L('Nézd meg R2-n, mi megy most a második szolgáltatónak.', 'R2', ['show route advertising-protocol bgp 203.0.113.5'],
      'A MED oszlopot figyeld.', 'Csak a saját LAN, 50-es MED-del.', P('R2', 'show', 'route', 'advertising-protocol')),
    L('Ellenőrizd PC1-ről az internetes gépet.', 'PC1', ['ping 198.51.100.10'],
      'Az első csomag elveszhet.', 'A szűrés után is működik az internet.', P('PC1', 'ping', '198.51.100.10')),
  ];
  f.gyartok.juniper = valtozat('R1', lepesek, {
    leiras: [
      'A BGP már működik a két Juniper routeren (R2 a fő kijárat). Most a hirdetéseket kell szűrni.',
      'Elvárás: ne legyél tranzit AS, a bejövő forgalom a második szolgáltatón jöjjön, és az ő felé küldött LAN-hirdetés MED-je 50 legyen.',
    ],
    cimterv: cimterv(R), topologia: topo(R), kiindulo: kiindulas(R, KESZ), celok: f.celok,
    magyarazat: [JUNOS, { cim: 'Házirendláncok', szoveg: ['Az `export [ A B ]` házirendjei sorban futnak; az első `accept` vagy `reject` dönt. A `set` a listához hozzáfűz, ezért ha a sorrend számít, előbb töröld az `export` sort.',
      'AS_PATH-feltétel is írható: `policy-options as-path SAJAT "()"` (üres út = saját hálózat), majd `from as-path SAJAT`.'] }, COMMIT, ISPMEGJ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
