/*
 * Haloszim feladat: IPv6 statikus, alapértelmezett és tartalék útvonal – Cisco, MikroTik és Juniper.
 */
(function (g) {
  var M = '255.255.255.0';
  var M30 = '255.255.255.252';
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { var k = {}; for (var n in c) k[n] = c[n]; k.szoveg = szoveg; return k; }
  function ST(eszkoz, halozat, kovetkezo, tobbi) {
    var c = { tipus: 'statikus', eszkoz: eszkoz, halozat: halozat, kovetkezo: kovetkezo };
    for (var n in tobbi || {}) c[n] = tobbi[n];
    return c;
  }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés a routerek beállításait és próbapingeket néz.', kesz: { tipus: 'ellenorzes' } };
  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }
  function ifc(nev, ip, maszk) { return ['interface ' + nev, 'ip address ' + ip + ' ' + maszk, 'no shutdown', 'exit']; }
  function mtip(ip, port) { return '/ip address add address=' + ip + ' interface=' + port; }

  var VALTOZOK = { S: { tipus: 'lista', alap: 'ACAD', lista: ['ACAD', 'CAFE', 'BEEF', 'FACE'] } };
  var P6 = '2001:DB8:{S}:';
  var LANA = P6 + '1::/64', LANB = P6 + '4::/64';
  var CIMTERV = [
    { eszkoz: 'R1', interfesz: 'LAN', ip: P6 + '1::1/64', hova: 'link-local FE80::1' },
    { eszkoz: 'R1', interfesz: 'R2 felé', ip: P6 + '12::1/64', hova: 'fő út' },
    { eszkoz: 'R1', interfesz: 'R3 felé', ip: P6 + '13::1/64', hova: 'tartalék link' },
    { eszkoz: 'R2', interfesz: 'R1 felé', ip: P6 + '12::2/64', hova: 'link-local FE80::2' },
    { eszkoz: 'R2', interfesz: 'R3 felé', ip: P6 + '23::1/64', hova: 'link-local FE80::2' },
    { eszkoz: 'R3', interfesz: 'LAN', ip: P6 + '4::1/64', hova: 'link-local FE80::3' },
    { eszkoz: 'R3', interfesz: 'R2 felé', ip: P6 + '23::2/64', hova: 'fő út' },
    { eszkoz: 'R3', interfesz: 'R1 felé', ip: P6 + '13::2/64', hova: 'tartalék link' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: P6 + '1::10/64', hova: 'R1' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: P6 + '4::10/64', hova: 'R3' },
  ];
  function topologia(p) {
    return {
      meret: { szel: 800, mag: 480 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 190, y: 240, felirat: 'balra' },
        { nev: 'R2', tipus: 'router', x: 400, y: 80, felirat: 'fent' },
        { nev: 'R3', tipus: 'router', x: 630, y: 240 },
        { nev: 'PC1', tipus: 'pc', x: 170, y: 370 },
        { nev: 'PC2', tipus: 'pc', x: 630, y: 370 },
      ],
      kabelek: [
        ['R1', p[0], 'PC1', 'FastEthernet0'], ['R1', p[1], 'R2', p[0]], ['R1', p[2], 'R3', p[2]],
        ['R2', p[1], 'R3', p[1]], ['R3', p[0], 'PC2', 'FastEthernet0'],
      ],
      feliratok: [{ x: 400, y: 265, szoveg: 'tartalék: ' + P6 + '13::/64', halvany: true }],
    };
  }
  var CP = ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1', 'GigabitEthernet0/0/2'];
  function g6(n, cim, ll) { return ['interface ' + n, 'ipv6 address ' + cim, 'ipv6 address ' + ll + ' link-local', 'no shutdown', 'exit']; }
  var PC = {
    PC1: { ipv6: P6 + '1::10', ipv6Hossz: 64, ipv6Atjaro: 'FE80::1' },
    PC2: { ipv6: P6 + '4::10', ipv6Hossz: 64, ipv6Atjaro: 'FE80::3' },
  };
  var CISCO_KI = {
    R1: { parancsok: [].concat(g6('g0/0/0', P6 + '1::1/64', 'FE80::1'), g6('g0/0/1', P6 + '12::1/64', 'FE80::1'), g6('g0/0/2', P6 + '13::1/64', 'FE80::1')) },
    R2: { parancsok: [].concat(g6('g0/0/0', P6 + '12::2/64', 'FE80::2'), g6('g0/0/1', P6 + '23::1/64', 'FE80::2'),
      ['ipv6 route ' + LANA + ' ' + P6 + '12::1', 'ipv6 route ' + LANB + ' ' + P6 + '23::2']) },
    R3: { parancsok: [].concat(g6('g0/0/0', P6 + '4::1/64', 'FE80::3'), g6('g0/0/1', P6 + '23::2/64', 'FE80::3'), g6('g0/0/2', P6 + '13::2/64', 'FE80::3')) },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  function m6(c, port) { return '/ipv6 address add address=' + c + ' interface=' + port; }
  var MT_KI = {
    R1: { parancsok: [m6(P6 + '1::1/64', 'ether1'), m6(P6 + '12::1/64', 'ether2'), m6(P6 + '13::1/64', 'ether3')] },
    R2: { parancsok: [m6(P6 + '12::2/64', 'ether1'), m6(P6 + '23::1/64', 'ether2'), '/ipv6 route add dst-address=' + LANA + ' gateway=' + P6 + '12::1', '/ipv6 route add dst-address=' + LANB + ' gateway=' + P6 + '23::2'] },
    R3: { parancsok: [m6(P6 + '4::1/64', 'ether1'), m6(P6 + '23::2/64', 'ether2'), m6(P6 + '13::2/64', 'ether3')] },
    PC1: { ipv6: P6 + '1::10', ipv6Hossz: 64, ipv6Atjaro: P6 + '1::1' },
    PC2: { ipv6: P6 + '4::10', ipv6Hossz: 64, ipv6Atjaro: P6 + '4::1' },
  };
  var PING = 'ping ' + P6 + '4::10';
  function ping(cel, miert) { return L('PC1', cel, [PING], miert, P('PC1', 'ping ' + (P6 + '4::10')), 'ping <PC2 IPv6-címe>'); }

  var TR = L('PC1', 'Nézd meg, merre megy most a forgalom', ['tracert ' + P6 + '4::10'],
    'PC2 továbbra is elérhető, R2 nélkül, a közvetlen linken.', P('PC1', 'tracert ' + P6 + '4::10'), 'tracert <PC2 IPv6-címe>');
  var CISCO = [
    L('R1', 'Kapcsold be az IPv6-forgalomirányítást R1-en', ['enable', 'configure terminal', 'ipv6 unicast-routing'],
      'Enélkül a Cisco router nem továbbít IPv6-csomagot.', { tipus: 'ipv6-routing', eszkoz: 'R1' }, 'ipv6 unicast-routing'),
    L('R2', 'Ugyanez R2-n', ['enable', 'configure terminal', 'ipv6 unicast-routing'], 'Minden útvonalba eső routeren kell.', { tipus: 'ipv6-routing', eszkoz: 'R2' }, 'ipv6 unicast-routing'),
    L('R3', 'És R3-on is', ['enable', 'configure terminal', 'ipv6 unicast-routing'], 'A harmadik router.', { tipus: 'ipv6-routing', eszkoz: 'R3' }, 'ipv6 unicast-routing'),
    L('R3', 'Alapértelmezett útvonal R3-on, R2 link-local címével', ['ipv6 route ::/0 g0/0/1 FE80::2'],
      'Link-local következő ugrásnál a kimenő interfészt is meg kell adni, mert FE80::2 bármelyik linken lehet.', ST('R3', '::/0', 'FE80::2'), 'ipv6 route ::/0 <interfész> FE80::2'),
    L('R1', 'R1-en útvonal a telephely LAN-jára, R2 globális címével', ['ipv6 route ' + LANB + ' ' + P6 + '12::2'],
      'Globális következő ugrásnál nem kell interfész.', ST('R1', LANB, P6 + '12::2'), 'ipv6 route <előtag> <következő ugrás>'),
    ping('Próbáld ki PC1-ről', 'R2 útvonalai készen vannak.'),
    L('R1', 'Tartalék útvonal R1-en a közvetlen linken, AD 5', ['ipv6 route ' + LANB + ' ' + P6 + '13::2 5'],
      'Ugyanaz az elv, mint IPv4-en: a sor végén az AD.', ST('R1', LANB, P6 + '13::2', { ad: 5 }), '… ' + P6 + '13::2 5'),
    L('R3', 'Tartalék alapértelmezett útvonal R3-on, AD 5', ['ipv6 route ::/0 ' + P6 + '13::1 5'],
      'Visszafelé is kell tartalék.', ST('R3', '::/0', P6 + '13::1', { ad: 5 }), 'ipv6 route ::/0 ' + P6 + '13::1 5'),
    L('R1', 'Nézd meg az IPv6 routing táblát', ['end', 'show ipv6 route'], 'A telephely felé [1/0] látszik, a tartalék nem.', P('R1', 'show ipv6 route'), 'show ipv6 route'),
    L('R2', 'Hiba: R2 mindkét portja leáll (mintha elment volna az áram)', ['interface g0/0/0', 'shutdown', 'exit', 'interface g0/0/1', 'shutdown'],
      'R1 és R3 is észreveszi, mert a saját portja megy le.', P('R2', 'shutdown'), 'Mindkét interfészen shutdown'),
    TR,
  ];
  var MT = [
    L('R3', 'Alapértelmezett útvonal R3-on R2 felé', ['/ipv6 route add dst-address=::/0 gateway=' + P6 + '23::1'],
      'RouterOS-en az IPv6-továbbítás alapból be van kapcsolva.', ST('R3', '::/0', P6 + '23::1'), '/ipv6 route add dst-address=::/0 gateway=…'),
    L('R1', 'R1-en útvonal a telephely LAN-jára', ['/ipv6 route add dst-address=' + LANB + ' gateway=' + P6 + '12::2'],
      'Ez a fő út.', ST('R1', LANB, P6 + '12::2'), '/ipv6 route add dst-address=… gateway=…'),
    ping('Próbáld ki PC1-ről', 'R2 útvonalai készen vannak.'),
    L('R1', 'Tartalék útvonal R1-en a közvetlen linken, distance=5', ['/ipv6 route add dst-address=' + LANB + ' gateway=' + P6 + '13::2 distance=5'],
      'A nagyobb distance csak akkor lép be, ha a fő út kiesik.', ST('R1', LANB, P6 + '13::2', { ad: 5 }), '… distance=5'),
    L('R3', 'Tartalék alapértelmezett útvonal R3-on', ['/ipv6 route add dst-address=::/0 gateway=' + P6 + '13::1 distance=5'],
      'Visszafelé is kell tartalék.', ST('R3', '::/0', P6 + '13::1', { ad: 5 }), '/ipv6 route add dst-address=::/0 … distance=5'),
    L('R1', 'Nézd meg az IPv6-útvonalakat', ['/ipv6 route print'], 'A DISTANCE oszlopban látod a két útvonal értékét.', P('R1', '/ipv6 route print'), '/ipv6 route print'),
    L('R2', 'Hiba: R2 mindkét portja leáll', ['/interface disable ether1', '/interface disable ether2'],
      'R1 és R3 is észreveszi, mert a saját portja megy le.', P('R2', '/interface disable'), '/interface disable <port>'),
    TR,
  ];
  var LEIRAS = [
    'Ugyanaz a háromszög, mint az 1. feladatban, de IPv6-címekkel. A címek és R2 útvonalai készen vannak.',
    'Állíts be IPv6 statikus, alapértelmezett és tartalék útvonalakat, majd próbáld ki R2 kiesését.',
  ];
  function celok(mt) {
    var l = [];
    if (!mt) ['R1', 'R2', 'R3'].forEach(function (r) { l.push(G({ tipus: 'ipv6-routing', eszkoz: r }, r + ': IPv6-forgalomirányítás')); });
    return l.concat([
      G(ST('R3', '::/0', mt ? P6 + '23::1' : 'FE80::2'), 'R3: alapértelmezett útvonal R2 felé'),
      G(ST('R3', '::/0', P6 + '13::1', { ad: 5 }), 'R3: tartalék alapértelmezett útvonal (5)'),
      G(ST('R1', LANB, P6 + '12::2'), 'R1: fő útvonal a telephelyre'),
      G(ST('R1', LANB, P6 + '13::2', { ad: 5 }), 'R1: tartalék útvonal (5)'),
      { tipus: 'ping', honnan: 'PC1', ip: P6 + '4::10', vart: true, db: 2, szoveg: 'PC1 eléri PC2-t IPv6-on' },
    ]);
  }
  var f = {
    azon: 'statikus-3', tipus: 'Statikus routing', cim: 'IPv6 statikus és tartalék útvonal', szint: 'közepes', valtozok: VALTOZOK, cimterv: CIMTERV,
    magyarazat: [
      { cim: 'IPv6 röviden', szoveg: [
        'Az IPv6-cím 128 bites, a hálózat rész itt /64. Minden interfésznek van FE80:: kezdetű link-local címe is, ami csak az adott linken érvényes.',
        'A ::/0 az alapértelmezett útvonal.',
      ] },
      { cim: 'Tartalék útvonal', szoveg: ['A nagyobb AD (distance) értékű útvonal csak akkor kerül a táblába, ha a kisebb értékű kiesik.'] },
      { cim: 'IPv6 statikus útvonal', szoveg: [
        'Az elv ugyanaz, mint IPv4-en: leghosszabb egyezés, AD, következő ugrás, visszaút.',
        'Cisco: `ipv6 unicast-routing` kell. Link-local (FE80::) következő ugrásnál a kimenő interfész kötelező. MikroTiken az átjáró így írható: fe80::…%ether2.',
        'A PC-k IPv6-címe és átjárója már be van állítva.',
      ] },
    ],
  };
  var alap = valtozat(CISCO, { leiras: LEIRAS, topologia: topologia(CP), kiindulo: CISCO_KI, celok: celok(false) });
  for (var k in alap) f[k] = alap[k];
  f.gyartok = { mikrotik: valtozat(MT, { leiras: LEIRAS, topologia: topologia(['ether1', 'ether2', 'ether3']), kiindulo: MT_KI, celok: celok(true) }) };


  // ---- Juniper (Junos-szerű) változat -----------------------------------
  // A beállítás „set” sorokkal készül, és csak a commit után él.
  function C(eszkoz, cel, sorok, miert, kesz, tipp) { return L(eszkoz, cel, ['configure'].concat(sorok, ['commit and-quit']), miert, kesz, tipp); }
  var JP = ['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2'];
  function j6(port, cim, ll) { return ['set interfaces ' + port + ' unit 0 family inet6 address ' + cim].concat(ll ? ['set interfaces ' + port + ' unit 0 family inet6 address ' + ll + '/64'] : []); }
  var R6 = 'set routing-options rib inet6.0 static route ';
  var JN_KI = {
    R1: { parancsok: [].concat(j6('ge-0/0/0', P6 + '1::1/64', 'FE80::1'), j6('ge-0/0/1', P6 + '12::1/64', 'FE80::1'), j6('ge-0/0/2', P6 + '13::1/64', 'FE80::1')) },
    R2: { parancsok: [].concat(j6('ge-0/0/0', P6 + '12::2/64', 'FE80::2'), j6('ge-0/0/1', P6 + '23::1/64', 'FE80::2'),
      [R6 + LANA + ' next-hop ' + P6 + '12::1', R6 + LANB + ' next-hop ' + P6 + '23::2']) },
    R3: { parancsok: [].concat(j6('ge-0/0/0', P6 + '4::1/64', 'FE80::3'), j6('ge-0/0/1', P6 + '23::2/64', 'FE80::3'), j6('ge-0/0/2', P6 + '13::2/64', 'FE80::3')) },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var JN = [
    C('R3', 'Alapértelmezett útvonal R3-on, R2 link-local címével', [R6 + '::/0 qualified-next-hop FE80::2 interface ge-0/0/1.0'],
      'Link-local következő ugrásnál a kimenő interfészt is meg kell adni, mert FE80::2 bármelyik linken lehet.', ST('R3', '::/0', 'FE80::2', { ad: 5 }), '… rib inet6.0 static route ::/0 qualified-next-hop FE80::2 interface ge-0/0/1.0'),
    C('R1', 'R1-en útvonal a telephely LAN-jára, R2 globális címével', [R6 + LANB + ' next-hop ' + P6 + '12::2'],
      'Globális következő ugrásnál nem kell interfész.', ST('R1', LANB, P6 + '12::2', { ad: 5 }), 'set routing-options rib inet6.0 static route <előtag> next-hop <cím>'),
    ping('Próbáld ki PC1-ről', 'R2 útvonalai készen vannak.'),
    C('R1', 'Tartalék útvonal R1-en a közvetlen linken, preferencia 7', [R6 + LANB + ' qualified-next-hop ' + P6 + '13::2 preference 7'],
      'Ugyanaz az elv, mint IPv4-en.', ST('R1', LANB, P6 + '13::2', { ad: 7 }), '… qualified-next-hop … preference 7'),
    C('R3', 'Tartalék alapértelmezett útvonal R3-on, preferencia 7', [R6 + '::/0 qualified-next-hop ' + P6 + '13::1 preference 7'],
      'Visszafelé is kell tartalék.', ST('R3', '::/0', P6 + '13::1', { ad: 7 }), '… ::/0 qualified-next-hop … preference 7'),
    L('R1', 'Nézd meg az IPv6 routing táblát', ['show route table inet6.0'], 'A telephely felé *[Static/5] az aktív, alatta a 7-es tartalék vár.', P('R1', 'show route table inet6.0'), 'show route table inet6.0'),
    C('R2', 'Hiba: R2 mindkét portja leáll (mintha elment volna az áram)', ['set interfaces ge-0/0/0 disable', 'set interfaces ge-0/0/1 disable'],
      'R1 és R3 is észreveszi, mert a saját portja megy le.', P('R2', 'commit and-quit'), 'set interfaces <port> disable mindkét portra'),
    TR,
  ];
  var JN_CELOK = [
    G(ST('R3', '::/0', 'FE80::2', { ad: 5 }), 'R3: alapértelmezett útvonal R2 felé'),
    G(ST('R3', '::/0', P6 + '13::1', { ad: 7 }), 'R3: tartalék alapértelmezett útvonal (7)'),
    G(ST('R1', LANB, P6 + '12::2', { ad: 5 }), 'R1: fő útvonal a telephelyre'),
    G(ST('R1', LANB, P6 + '13::2', { ad: 7 }), 'R1: tartalék útvonal (7)'),
    { tipus: 'ping', honnan: 'PC1', ip: P6 + '4::10', vart: true, db: 2, szoveg: 'PC1 eléri PC2-t IPv6-on' },
  ];
  f.gyartok.juniper = valtozat(JN, {
    leiras: LEIRAS, topologia: topologia(JP), kiindulo: JN_KI, celok: JN_CELOK,
    magyarazat: [
    { cim: 'Junos röviden', szoveg: [
      'A `configure` paranccsal lépsz a konfigurációs módba. A `set` és `delete` sorok egy jelölt konfigurációt írnak: csak a `commit` után lépnek életbe (`commit and-quit`: érvényesít és kilép).',
      'Hasznos: `show route`, `show interfaces terse`, `show configuration`.',
    ] },
      { cim: 'IPv6 statikus útvonal Junosban', szoveg: [
        'Az IPv6-útvonalak külön táblában vannak: `inet6.0`. Beállítás: `set routing-options rib inet6.0 static route …`, megjelenítés: `show route table inet6.0`.',
        'IPv6-továbbítást nem kell külön bekapcsolni. Link-local (FE80::) következő ugrásnál a kimenő interfész kötelező.',
        'A ::/0 az alapértelmezett útvonal. A tartalék nagyobb preferenciát kap.',
      ] },
      { cim: 'IPv6 röviden', szoveg: ['Az IPv6-cím 128 bites, a hálózat rész itt /64. Minden interfésznek van FE80:: kezdetű link-local címe is, ami csak az adott linken érvényes.'] },
    ],
  });

  g.HaloszimFeladatok = g.HaloszimFeladatok || [];
  g.HaloszimFeladatok.push(f);
})(typeof window !== 'undefined' ? window : globalThis);
