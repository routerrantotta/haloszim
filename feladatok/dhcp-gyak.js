/*
 * Haloszim feladat: DHCP összefoglaló hibakeresés (dhcp-gyak) – Cisco és MikroTik változat.
 * Hálózat: PC1, PC2, NYOMTATO – SW1 – R1 (relay) – R2 (DHCP-szerver). Előre elrontott beállítások:
 * rossz szervercím a relayen, hiányzó visszaút a szerveren, rossz átjáró a poolban.
 */
(function (g) {
  var M = '255.255.255.0';
  var DNS = '198.51.100.53';
  var NET = '192.168.{NET}.0';
  var GW = '192.168.{NET}.1';
  var SZERVER = '192.168.100.2';
  var FIX = '192.168.{NET}.5';
  var MAC = '005056a1b2c5';
  var VALTOZOK = {
    NET: { tipus: 'szam', alap: 10, min: 2, max: 90 },
    ROSSZ: { tipus: 'szam', alap: 254, min: 200, max: 254 },
    HIBAS: { tipus: 'lista', alap: 3, lista: [3, 4, 20, 22] },
  };
  var CIMTERV = [
    { eszkoz: 'R1', interfesz: 'LAN', ip: GW + '/24', hova: 'irodai hálózat' },
    { eszkoz: 'R1', interfesz: 'R2 felé', ip: '10.0.0.1/30', hova: 'R2' },
    { eszkoz: 'R2', interfesz: 'R1 felé', ip: '10.0.0.2/30', hova: 'R1' },
    { eszkoz: 'R2', interfesz: 'loopback', ip: SZERVER + '/32', hova: 'a DHCP-szerver címe' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: 'DHCP', hova: 'SW1 Fa0/1' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: 'DHCP', hova: 'SW1 Fa0/2' },
    { eszkoz: 'NYOMTATO', interfesz: 'Fa0', ip: 'DHCP, mindig ' + FIX, hova: 'SW1 Fa0/3, MAC 00-50-56-A1-B2-C5' },
  ];

  function topologia(lan, wan1, wan2) {
    return {
      meret: { szel: 800, mag: 470 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 300, y: 80, felirat: 'balra' },
        { nev: 'R2', tipus: 'router', x: 650, y: 80 },
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 300, y: 230 },
        { nev: 'PC1', tipus: 'pc', x: 130, y: 370 },
        { nev: 'PC2', tipus: 'pc', x: 320, y: 370 },
        { nev: 'NYOMTATO', tipus: 'pc', x: 520, y: 370 },
      ],
      kabelek: [
        ['R1', wan1, 'R2', wan2],
        ['R1', lan, 'SW1', 'GigabitEthernet0/1'],
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/3', 'NYOMTATO', 'FastEthernet0'],
      ],
      feliratok: [
        { x: 475, y: 50, szoveg: '10.0.0.0/30', halvany: true },
        { x: 650, y: 155, szoveg: 'DHCP-szerver\n192.168.100.2', halvany: true },
      ],
    };
  }

  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function KL(pc, atjaroIs) {
    var c = { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, dns: DNS };
    if (atjaroIs) c.atjaro = GW;
    return c;
  }
  var KLFIX = { tipus: 'dhcp-kliens', eszkoz: 'NYOMTATO', ip: FIX, atjaro: GW };
  var UT = { tipus: 'dhcp-utvonal', eszkoz: 'R2', ip: GW };
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Minden hiba javítva van, ha mindhárom gép jó címet és átjárót kapott.', kesz: { tipus: 'ellenorzes' } };

  var PANASZ = L('PC1', 'Hibajegy: „nincs net”. Nézd meg, kap-e PC1 címet', ['ipconfig /renew'],
    'A 169.254.x.x cím azt jelenti: egyetlen DHCP-szerver sem válaszolt. Kezdd a kliensnél, majd haladj a szerver felé: relay, útvonal, pool.',
    P('PC1', 'ipconfig /renew'), 'A PC parancssorában: ipconfig /renew');
  var PROBA2 = L('PC2', 'Próbáld ki PC2-vel is, és figyeld a rajzon, meddig jut a csomag', ['ipconfig /renew'],
    'A kérés már eljut a szerverig, de a válasz elakad. A ✕ jelre mutatva olvasható az ok.',
    P('PC2', 'ipconfig /renew'), 'Figyeld a ✕ jelet R2-nél.');
  var PC1ALL = L('PC1', 'PC1 kapott címet, mégsem jó valami. Nézd meg a teljes beállítását', ['ipconfig /all'],
    'Az alapértelmezett átjáró nem R1 címe (192.168.{NET}.1): a gép a saját hálózatán kívülre nem jut ki. Ez a pool hibája.',
    P('PC1', 'ipconfig /all'), 'Hasonlítsd össze az átjárót a címtervvel.');
  function javitottProba(pc, miert) {
    return L(pc, pc + ' kérjen új címet, most már jó átjáróval', ['ipconfig /renew'], miert, KL(pc, true), 'ipconfig /renew');
  }
  var NYOMT = L('NYOMTATO', 'A nyomtató kérjen címet DHCP-vel', ['ipconfig /renew'], 'A fix kötés miatt mindig ugyanazt a címet kapja.', KLFIX, 'ipconfig /renew');
  var PINGL = L('PC1', 'Végső próba: pingeld meg PC1-ről a szervert (192.168.100.2)', ['ping 192.168.100.2'],
    'Ha válaszol, a cím, az átjáró és az útvonalak is jók.', P('PC1', 'ping 192.168.100.2'), 'ping <cím>');

  var CISCO = [
    PANASZ,
    L('R1', 'Nézd meg R1 kliensek felőli interfészét: hova továbbítja a kéréseket?', ['enable', 'show ip interface g0/0/0'],
      'A „Helper address is …” sorban nem a szerver címe (192.168.100.2) áll.', P('R1', 'show ip interface g0/0/0'), 'Hasonlítsd a helper-address értékét a címtervhez.'),
    L('R1', 'Javítsd a relay címét a helyes szerverre (192.168.100.2)', ['configure terminal', 'interface g0/0/0', 'no ip helper-address 192.168.100.{HIBAS}', 'ip helper-address 192.168.100.2'],
      'A rossz bejegyzést törölni kell: több helper-address is lehet egyszerre, a router mindegyiknek továbbít.',
      { tipus: 'dhcp-helper', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', ip: SZERVER }, 'no ip helper-address <rossz cím>, majd ip helper-address <jó cím>'),
    PROBA2,
    L('R2', 'Javítsd a szerver visszaútját a kliensek hálózatába (R1: 10.0.0.1)', ['enable', 'configure terminal', 'ip route 192.168.{NET}.0 255.255.255.0 10.0.0.1'],
      'A szerver a relay címére (192.168.{NET}.1) válaszol: oda útvonal kell.', UT, 'ip route <hálózat> <maszk> <R1 címe>'),
    L('PC1', 'PC1 kérjen címet újra', ['ipconfig /renew'], 'Most már megjön a válasz.', KL('PC1', false), 'ipconfig /renew'),
    PC1ALL,
    L('R2', 'Nézd meg a szerver konfigurációjában a poolt', ['end', 'show running-config'],
      'Az ip dhcp pool LAN alatt a default-router sorban rossz cím áll.', P('R2', 'show running-config'), 'Keresd a default-router sort.'),
    L('R2', 'Javítsd a poolban az átjárót 192.168.{NET}.1-re', ['configure terminal', 'ip dhcp pool LAN', 'default-router 192.168.{NET}.1'],
      'Az új default-router felülírja a régit. A gépek csak a következő cím-kéréskor kapják meg.',
      { tipus: 'dhcp-pool', eszkoz: 'R2', halozat: NET, atjaro: GW }, 'ip dhcp pool LAN, majd default-router <cím>'),
    javitottProba('PC1', 'A beállítás a gépen csak új kérés (vagy megújítás) után változik meg.'),
    javitottProba('PC2', 'PC2 is megkapja a javított beállításokat.'),
    L('R2', 'Új kérés: a nyomtató mindig a 192.168.{NET}.5 címet kapja. Készíts fix poolt a szerveren', ['ip dhcp pool NYOMTATO', 'host ' + FIX + ' 255.255.255.0', 'client-identifier 0100.5056.a1b2.c5'],
      'A client-identifier: 01 + a MAC-cím. Relayen keresztül is működik, mert az azonosító a kérésben utazik.',
      { tipus: 'dhcp-fix', eszkoz: 'R2', ip: FIX, mac: MAC }, 'ip dhcp pool <név>, host, client-identifier'),
    NYOMT,
    PINGL,
  ];

  var MT = [
    PANASZ,
    L('R1', 'Nézd meg R1 DHCP-relayét: hova továbbítja a kéréseket?', ['/ip dhcp-relay print'],
      'A DHCP-SERVER oszlopban nem a szerver címe (192.168.100.2) áll.', P('R1', '/ip dhcp-relay print'), '/ip dhcp-relay print'),
    L('R1', 'Javítsd a relay szervercímét 192.168.100.2-re', ['/ip dhcp-relay set relay-lan dhcp-server=192.168.100.2'],
      'A set paranccsal a meglévő bejegyzés egy értékét módosítod.', { tipus: 'mt-relay', eszkoz: 'R1', interfesz: 'ether1', szerver: SZERVER }, '/ip dhcp-relay set relay-lan dhcp-server=…'),
    PROBA2,
    L('R2', 'Javítsd a szerver visszaútját a kliensek hálózatába (R1: 10.0.0.1)', ['/ip route add dst-address=192.168.{NET}.0/24 gateway=10.0.0.1'],
      'A szerver a relay címére (192.168.{NET}.1) válaszol: oda útvonal kell.', UT, '/ip route add dst-address=… gateway=…'),
    L('PC1', 'PC1 kérjen címet újra', ['ipconfig /renew'], 'Most már megjön a válasz.', KL('PC1', false), 'ipconfig /renew'),
    PC1ALL,
    L('R2', 'Nézd meg a szerver hálózati beállítását', ['/ip dhcp-server network print'],
      'A GATEWAY oszlopban rossz cím áll.', P('R2', '/ip dhcp-server network print'), '/ip dhcp-server network print'),
    L('R2', 'Javítsd az átjárót 192.168.{NET}.1-re', ['/ip dhcp-server network set 0 gateway=192.168.{NET}.1'],
      'A 0 a print listában látott sorszám. A gépek csak a következő cím-kéréskor kapják meg az új átjárót.',
      { tipus: 'mt-dhcp-halozat', eszkoz: 'R2', halozat: NET + '/24', atjaro: GW }, '/ip dhcp-server network set 0 gateway=…'),
    javitottProba('PC1', 'A beállítás a gépen csak új kérés (vagy megújítás) után változik meg.'),
    javitottProba('PC2', 'PC2 is megkapja a javított beállításokat.'),
    L('R2', 'Új kérés: a nyomtató mindig a 192.168.{NET}.5 címet kapja. Vegyél fel statikus bérletet', ['/ip dhcp-server lease add address=' + FIX + ' mac-address=00:50:56:A1:B2:C5 server=dhcp-lan'],
      'A MAC-cím a kérésben utazik, ezért relayen keresztül is felismeri a szerver.',
      { tipus: 'mt-lease', eszkoz: 'R2', ip: FIX, mac: MAC }, '/ip dhcp-server lease add address=… mac-address=… server=dhcp-lan'),
    NYOMT,
    PINGL,
  ];

  var LEIRAS = [
    'Az iroda (192.168.{NET}.0/24) gépei a címüket a távoli DHCP-szervertől (R2, 192.168.100.2) kapják, R1 a relay. Egy átállítás után egyik gépnek sincs hálózata.',
    'Keresd meg és javítsd a hibákat (több is van), majd teljesítsd az új kérést: a nyomtató (MAC 00-50-56-A1-B2-C5) mindig a 192.168.{NET}.5 címet kapja. A gépek a végén kérjenek új címet.',
  ];

  function celok(mt) {
    var be = mt ? [
      G({ tipus: 'mt-relay', eszkoz: 'R1', interfesz: 'ether1', szerver: SZERVER }, 'R1: a relay a jó szerverhez továbbít'),
      G({ tipus: 'mt-dhcp-halozat', eszkoz: 'R2', halozat: NET + '/24', atjaro: GW }, 'R2: a gépek jó átjárót kapnak'),
      G({ tipus: 'mt-lease', eszkoz: 'R2', ip: FIX, mac: MAC }, 'R2: a nyomtató fix címe be van állítva'),
    ] : [
      G({ tipus: 'dhcp-helper', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', ip: SZERVER }, 'R1: a relay a jó szerverhez továbbít'),
      G({ tipus: 'dhcp-pool', eszkoz: 'R2', halozat: NET, atjaro: GW }, 'R2: a gépek jó átjárót kapnak'),
      G({ tipus: 'dhcp-fix', eszkoz: 'R2', ip: FIX, mac: MAC }, 'R2: a nyomtató fix címe be van állítva'),
    ];
    return be.concat([
      G(UT, 'R2: van visszaút a kliensek hálózatába'),
      G(KL('PC1', true), 'PC1 jó címet és átjárót kapott'),
      G(KL('PC2', true), 'PC2 jó címet és átjárót kapott'),
      G(KLFIX, 'A nyomtató a 192.168.{NET}.5 címet kapta'),
      G({ tipus: 'ping', honnan: 'PC1', ip: SZERVER, vart: true, meleg: 2, db: 2 }, 'PC1 eléri a szervert (ping 192.168.100.2)'),
    ]);
  }

  var CISCO_KI = {
    R1: { parancsok: ['interface g0/0/0', 'ip address ' + GW + ' ' + M, 'ip helper-address 192.168.100.{HIBAS}', 'no shutdown', 'exit',
      'interface g0/0/1', 'ip address 10.0.0.1 255.255.255.252', 'no shutdown', 'exit', 'ip route 192.168.100.2 255.255.255.255 10.0.0.2'] },
    R2: { parancsok: ['interface g0/0/0', 'ip address 10.0.0.2 255.255.255.252', 'no shutdown', 'exit', 'interface loopback 0', 'ip address 192.168.100.2 255.255.255.255', 'exit',
      'ip dhcp excluded-address 192.168.{NET}.1 192.168.{NET}.20', 'ip dhcp pool LAN', 'network ' + NET + ' ' + M, 'default-router 192.168.{NET}.{ROSSZ}', 'dns-server ' + DNS, 'exit'] },
    PC1: { dhcp: true }, PC2: { dhcp: true }, NYOMTATO: { dhcp: true, mac: MAC },
  };
  var MT_KI = {
    R1: { parancsok: ['/ip address add address=192.168.{NET}.1/24 interface=ether1', '/ip address add address=10.0.0.1/30 interface=ether2', '/ip route add dst-address=192.168.100.2/32 gateway=10.0.0.2',
      '/ip dhcp-relay add name=relay-lan interface=ether1 dhcp-server=192.168.100.{HIBAS} local-address=192.168.{NET}.1 disabled=no'] },
    R2: { parancsok: ['/ip address add address=10.0.0.2/30 interface=ether1', '/ip address add address=192.168.100.2/32 interface=lo',
      '/ip pool add name=pool-lan ranges=192.168.{NET}.100-192.168.{NET}.199', '/ip dhcp-server network add address=192.168.{NET}.0/24 gateway=192.168.{NET}.{ROSSZ} dns-server=' + DNS,
      '/ip dhcp-server add name=dhcp-lan interface=ether1 address-pool=pool-lan relay=192.168.{NET}.1'] },
    PC1: { dhcp: true }, PC2: { dhcp: true }, NYOMTATO: { dhcp: true, mac: MAC },
  };

  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  var f = {
    azon: 'dhcp-gyak',
    tipus: 'DHCP',
    cim: 'DHCP összefoglaló: hibakeresés relay és szerver között',
    szint: 'haladó',
    dhcp: true,
    valtozok: VALTOZOK,
    cimterv: CIMTERV,
    magyarazat: [
      {
        cim: 'A DHCP röviden',
        szoveg: [
          'A kliens a címét négy lépésben kapja (DORA: Discover, Offer, Request, ACK). Ha a szerver másik hálózatban van, a kliensek routerén relay továbbítja az üzeneteket.',
        ],
      },
      {
        cim: 'Merre keresd a hibát?',
        szoveg: [[
          'Kliens: kap-e címet? (169.254.x.x = nem válaszol szerver).',
          'Relay: a kliensek felőli interfészen van-e, és jó-e a szerver címe?',
          'Útvonalak: a relaytől a szerverig, és a szervertől vissza a kliensek hálózatába.',
          'Pool: hálózat, átjáró, DNS, kizárt címek.',
        ]],
      },
      {
        cim: 'Hasznos parancsok',
        szoveg: [[
          'Cisco: `show ip interface g0/0/0`, `show ip dhcp binding`, `show ip dhcp pool`, `debug ip dhcp server packet`, `show running-config`.',
          'MikroTik: `/ip dhcp-relay print`, `/ip dhcp-server print`, `/ip dhcp-server network print`, `/ip dhcp-server lease print`, `/log print`.',
          'PC: `ipconfig /all`, `ipconfig /renew`.',
        ]],
      },
    ],
  };
  var alap = valtozat(CISCO, { leiras: LEIRAS, topologia: topologia('GigabitEthernet0/0/0', 'GigabitEthernet0/0/1', 'GigabitEthernet0/0/0'), kiindulo: CISCO_KI, celok: celok(false) });
  for (var k in alap) f[k] = alap[k];
  f.gyartok = { mikrotik: valtozat(MT, { leiras: LEIRAS, topologia: topologia('ether1', 'ether2', 'ether1'), kiindulo: MT_KI, celok: celok(true) }) };
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'dhcp-gyak'; })[0];
  var M = '255.255.255.0', DNS = '198.51.100.53', NET = '192.168.{NET}.0', GW = '192.168.{NET}.1', FIX = '192.168.{NET}.5';
  var MAC = '005056a1b2c5', MACK = '00:50:56:a1:b2:c5', SZERVER = '192.168.100.2';
  var POOL = 'set access address-assignment pool LAN family inet ';
  var RELAY = 'set forwarding-options dhcp-relay ';
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var p = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + p, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + p, miert: miert, be: be, kesz: kesz } };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function KL(pc, atjaroNelkul) {
    var c = { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, dns: DNS };
    if (!atjaroNelkul) c.atjaro = GW;
    return c;
  }
  var KLFIX = { tipus: 'dhcp-kliens', eszkoz: 'NYOMTATO', ip: FIX, atjaro: GW };
  function RENEW(pc, cel, miert, kesz) { return L(pc, cel, ['ipconfig /renew'], miert, kesz, 'A PC parancssorában: ipconfig /renew'); }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés megnézi a beállításokat és a gépek kapott címét.', kesz: { tipus: 'ellenorzes' } };
  function nev(p) { return p.replace('GigabitEthernet', 'ge-'); }
  function topo(sajat) {
    return { meret: f.topologia.meret, feliratok: f.topologia.feliratok,
      eszkozok: f.topologia.eszkozok.map(function (e) { return sajat.indexOf(e.nev) >= 0 ? Object.assign({}, e, { gyarto: 'juniper' }) : Object.assign({ gyarto: e.tipus === 'pc' ? undefined : 'cisco' }, e); }),
      kabelek: f.topologia.kabelek.map(function (k) {
        return [k[0], sajat.indexOf(k[0]) >= 0 ? nev(k[1]) : k[1], k[2], sajat.indexOf(k[2]) >= 0 ? nev(k[3]) : k[3]];
      }) };
  }
  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }
  function ip(p, c) { return 'set interfaces ' + p + ' unit 0 family inet address ' + c; }
  var COMMIT = { cim: 'Jelölt konfiguráció', szoveg: ['A `set` és `delete` sorok csak a jelölt konfigurációt írják, `commit` érvényesíti. Konfigurációs módból a `run show …` futtat lekérdezést.'] };

  var UT = { tipus: 'dhcp-utvonal', eszkoz: 'R2', ip: GW };
  var HELP = { tipus: 'dhcp-helper', eszkoz: 'R1', port: 'ge-0/0/0', ip: SZERVER };
  var SZ = { tipus: 'dhcp-szerver', eszkoz: 'R2', port: 'ge-0/0/0' };
  var R1 = [ip('ge-0/0/0', '192.168.{NET}.1/24'), ip('ge-0/0/1', '10.0.0.1/30'), 'set routing-options static route 192.168.100.2/32 next-hop 10.0.0.2'];
  var R2 = [ip('ge-0/0/0', '10.0.0.2/30'), ip('lo0', '192.168.100.2/32')];
  var VISSZAUT = 'set routing-options static route 192.168.{NET}.0/24 next-hop 10.0.0.1';
  var PINGSZ = { tipus: 'ping', honnan: 'PC1', ip: SZERVER, vart: true, meleg: 2, db: 2 };
  var RELAYM = { cim: 'DHCP Junosban', szoveg: [[
    'Szerver: `access address-assignment pool …` és `system services dhcp-local-server group … interface <ahol a kérés megérkezik>`.',
    'Relay: `forwarding-options dhcp-relay server-group <név> <szerver címe>`, `active-server-group <név>`, `group <név> interface <kliensek felőli ifl>`.',
    'Ellenőrzés a szerveren: `show dhcp server binding`, `show dhcp server statistics`.']] };

  var PGW = { tipus: 'dhcp-pool', eszkoz: 'R2', halozat: NET, atjaro: GW };
  var FIXC = { tipus: 'dhcp-fix', eszkoz: 'R2', ip: FIX, mac: MAC };
  var lepesek = [
    RENEW('PC1', 'Hibajegy: „nincs net”. Nézd meg, kap-e PC1 címet', 'A 169.254.x.x cím azt jelenti: egyetlen DHCP-szerver sem válaszolt.', P('PC1', 'ipconfig /renew')),
    L('R1', 'Nézd meg R1 relay-beállítását: hova továbbítja a kéréseket?', ['show configuration forwarding-options'],
      'A server-group alatt nem a szerver címe (192.168.100.2) áll.', P('R1', 'show configuration forwarding-options'), 'show configuration forwarding-options'),
    L('R1', 'Javítsd a relay címét a helyes szerverre (192.168.100.2)', ['configure', 'delete forwarding-options dhcp-relay server-group SZERVER 192.168.100.{HIBAS}', RELAY + 'server-group SZERVER 192.168.100.2', 'commit'],
      'A rossz címet törölni kell, mert a csoportban több szerver is lehet egyszerre.', HELP, 'delete … server-group SZERVER <rossz cím>, majd set … <jó cím>'),
    RENEW('PC2', 'Próbáld ki PC2-vel is, és figyeld a rajzon, meddig jut a csomag', 'A kérés már eljut a szerverig, de a válasz elakad.', P('PC2', 'ipconfig /renew')),
    L('R2', 'Javítsd a szerver visszaútját a kliensek hálózatába (R1: 10.0.0.1)', ['configure', VISSZAUT, 'commit'],
      'A szerver a relay címére (192.168.{NET}.1) válaszol: oda útvonal kell.', UT, 'set routing-options static route … next-hop …'),
    RENEW('PC1', 'PC1 kérjen címet újra', 'Most már megjön a válasz.', KL('PC1', true)),
    L('PC1', 'PC1 kapott címet, mégsem jó valami. Nézd meg a teljes beállítását', ['ipconfig /all'],
      'Az alapértelmezett átjáró nem R1 címe: ez a pool hibája.', P('PC1', 'ipconfig /all'), 'Hasonlítsd össze az átjárót a címtervvel.'),
    L('R2', 'Nézd meg a szerveren a pool beállítását', ['run show configuration access'],
      'A dhcp-attributes alatt a router sorban rossz cím áll.', P('R2', 'show configuration access'), 'run show configuration access'),
    L('R2', 'Javítsd a poolban az átjárót 192.168.{NET}.1-re', ['delete access address-assignment pool LAN family inet dhcp-attributes router', POOL + 'dhcp-attributes router 192.168.{NET}.1', 'commit'],
      'A `router` egy lista: a `set` csak hozzáfűzne, ezért előbb törölni kell a rosszat.', PGW, 'delete … dhcp-attributes router, majd set … router <cím>'),
    RENEW('PC1', 'PC1 kérjen új címet, most már jó átjáróval', 'A beállítás a gépen csak új kérés után változik meg.', KL('PC1')),
    RENEW('PC2', 'PC2 is kérjen új címet', 'PC2 is megkapja a javított beállításokat.', KL('PC2')),
    L('R2', 'Új kérés: a nyomtató mindig a 192.168.{NET}.5 címet kapja. Vegyél fel host bejegyzést', [POOL + 'host NYOMTATO hardware-address ' + MACK, POOL + 'host NYOMTATO ip-address ' + FIX, 'commit'],
      'A MAC-cím a kérésben utazik, ezért relayen keresztül is felismeri a szerver.', FIXC, 'family inet host <név> hardware-address … és ip-address …'),
    RENEW('NYOMTATO', 'A nyomtató kérjen címet DHCP-vel', 'A fix kötés miatt mindig ugyanazt a címet kapja.', KLFIX),
    L('PC1', 'Végső próba: pingeld meg PC1-ről a szervert (192.168.100.2)', ['ping 192.168.100.2'], 'Ha válaszol, a cím, az átjáró és az útvonalak is jók.', P('PC1', 'ping 192.168.100.2'), 'ping <cím>'),
  ];
  var HIBASR1 = R1.concat([RELAY + 'server-group SZERVER 192.168.100.{HIBAS}', RELAY + 'active-server-group SZERVER', RELAY + 'group LAN interface ge-0/0/0.0']);
  var HIBASR2 = R2.concat([POOL + 'network 192.168.{NET}.0/24', POOL + 'range IRODA low 192.168.{NET}.100', POOL + 'range IRODA high 192.168.{NET}.199',
    POOL + 'dhcp-attributes router 192.168.{NET}.{ROSSZ}', POOL + 'dhcp-attributes name-server ' + DNS, 'set system services dhcp-local-server group RELAY interface ge-0/0/0.0']);
  f.gyartok.juniper = valtozat(lepesek, {
    leiras: f.leiras, topologia: topo(['R1', 'R2']),
    kiindulo: Object.assign({}, f.kiindulo, { R1: { parancsok: HIBASR1 }, R2: { parancsok: HIBASR2 } }),
    celok: [G(HELP, 'R1: a relay a jó szerverhez továbbít'), G(PGW, 'R2: a gépek jó átjárót kapnak'), G(FIXC, 'R2: a nyomtató fix címe be van állítva'),
      G(UT, 'R2: van visszaút a kliensek hálózatába'), G(KL('PC1'), 'PC1 jó címet és átjárót kapott'), G(KL('PC2'), 'PC2 jó címet és átjárót kapott'),
      G(KLFIX, 'A nyomtató a 192.168.{NET}.5 címet kapta'), G(PINGSZ, 'PC1 eléri a szervert')],
    magyarazat: [f.magyarazat[0], RELAYM, f.magyarazat[2], COMMIT],
  });
}(typeof window !== 'undefined' ? window : globalThis));
