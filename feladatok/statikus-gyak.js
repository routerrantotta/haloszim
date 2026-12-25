/*
 * Haloszim feladat: statikus routing összefoglaló hibakeresés – Cisco, MikroTik és Juniper.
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
  var VALTOZOK = { X: { tipus: 'lista', alap: 9, lista: [6, 9, 17, 25] }, A: { tipus: 'lista', alap: 10, lista: [10, 20, 30, 40] }, B: { tipus: 'lista', alap: 50, lista: [50, 60, 70, 80] } };
  var LANA = '192.168.{A}.0', LANB = '192.168.{B}.0';
  var CIMTERV = [
    { eszkoz: 'R1', interfesz: 'LAN', ip: '192.168.{A}.1/24', hova: 'központi LAN' },
    { eszkoz: 'R1', interfesz: 'R2 felé', ip: '10.0.12.1/30', hova: 'fő út' },
    { eszkoz: 'R1', interfesz: 'R3 felé', ip: '10.0.13.1/30', hova: 'tartalék link' },
    { eszkoz: 'R2', interfesz: 'R1 felé', ip: '10.0.12.2/30', hova: 'R1' },
    { eszkoz: 'R2', interfesz: 'R3 felé', ip: '10.0.23.1/30', hova: 'R3' },
    { eszkoz: 'R3', interfesz: 'LAN', ip: '192.168.{B}.1/24', hova: 'telephely LAN' },
    { eszkoz: 'R3', interfesz: 'R2 felé', ip: '10.0.23.2/30', hova: 'fő út' },
    { eszkoz: 'R3', interfesz: 'R1 felé', ip: '10.0.13.2/30', hova: 'tartalék link' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{A}.10/24', hova: 'R1' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.{B}.10/24', hova: 'R3' },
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
      feliratok: [
        { x: 245, y: 140, szoveg: 'fő út\n10.0.12.0/30', halvany: true },
        { x: 565, y: 140, szoveg: 'fő út\n10.0.23.0/30', halvany: true },
        { x: 400, y: 265, szoveg: 'tartalék: 10.0.13.0/30', halvany: true },
      ],
    };
  }
  var PC = {
    PC1: { ip: '192.168.{A}.10', maszk: M, atjaro: '192.168.{A}.1' },
    PC2: { ip: '192.168.{B}.10', maszk: M, atjaro: '192.168.{B}.1' },
  };
  var CP = ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1', 'GigabitEthernet0/0/2'];
  var REGI_C = {
    R1: { parancsok: [].concat(ifc('g0/0/0', '192.168.{A}.1', M), ifc('g0/0/1', '10.0.12.1', M30), ifc('g0/0/2', '10.0.13.1', M30)) },
    R2: { parancsok: [].concat(ifc('g0/0/0', '10.0.12.2', M30), ifc('g0/0/1', '10.0.23.1', M30), ['ip route ' + LANA + ' ' + M + ' 10.0.12.1', 'ip route ' + LANB + ' ' + M + ' 10.0.23.2']) },
    R3: { parancsok: [].concat(ifc('g0/0/0', '192.168.{B}.1', M), ifc('g0/0/1', '10.0.23.2', M30), ifc('g0/0/2', '10.0.13.2', M30)) },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var REGI_M = {
    R1: { parancsok: [mtip('192.168.{A}.1/24', 'ether1'), mtip('10.0.12.1/30', 'ether2'), mtip('10.0.13.1/30', 'ether3')] },
    R2: { parancsok: [mtip('10.0.12.2/30', 'ether1'), mtip('10.0.23.1/30', 'ether2'), '/ip route add dst-address=' + LANA + '/24 gateway=10.0.12.1', '/ip route add dst-address=' + LANB + '/24 gateway=10.0.23.2'] },
    R3: { parancsok: [mtip('192.168.{B}.1/24', 'ether1'), mtip('10.0.23.2/30', 'ether2'), mtip('10.0.13.2/30', 'ether3')] },
    PC1: PC.PC1, PC2: PC.PC2,
  };

  var VISSZA = 'ip route ' + LANA + ' ' + M + ' 10.0.12.1';
  var CISCO_KI = {
    R1: { parancsok: REGI_C.R1.parancsok.concat(['ip route ' + LANB + ' ' + M + ' 10.0.12.2', 'ip route ' + LANB + ' ' + M + ' 10.0.13.2']) },
    R2: { parancsok: REGI_C.R2.parancsok.filter(function (x) { return x !== VISSZA; }) },
    R3: { parancsok: REGI_C.R3.parancsok.concat(['ip route 0.0.0.0 0.0.0.0 10.0.23.{X}', 'ip route 0.0.0.0 0.0.0.0 10.0.13.1 5']) },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var MT_KI = {
    R1: { parancsok: REGI_M.R1.parancsok.concat(['/ip route add dst-address=' + LANB + '/24 gateway=10.0.12.2', '/ip route add dst-address=' + LANB + '/24 gateway=10.0.13.2']) },
    R2: { parancsok: REGI_M.R2.parancsok.filter(function (x) { return x.indexOf('dst-address=' + LANA) < 0; }) },
    R3: { parancsok: REGI_M.R3.parancsok.concat(['/ip route add dst-address=0.0.0.0/0 gateway=10.0.23.{X}', '/ip route add dst-address=0.0.0.0/0 gateway=10.0.13.1 distance=5']) },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var PINGB = 'ping 192.168.{B}.10';
  var PANASZ = L('PC1', 'Hibajegy: „a telephely hol elérhető, hol nem, és a forgalom a tartalék linken is jár”. Pingeld PC2-t', [PINGB],
    'Előfordulhat, hogy most minden ping átmegy: a hibák egy része rejtve van, és javítás közben jön elő. Haladj routerről routerre, oda és vissza.', P('PC1', PINGB), 'ping <PC2 címe>');
  var VEGE = L('PC1', 'Végső próba: nézd meg az utat PC2-ig', ['tracert 192.168.{B}.10'], 'A második ugrás 10.0.12.2: minden a fő úton megy.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>');
  var CISCO = [
    PANASZ,
    L('R1', 'Nézd meg R1 routing tábláját', ['enable', 'show ip route'], 'A telephely felé két „via” sor van, pedig a második csak tartalék lenne: hiányzik az AD.', P('R1', 'show ip route'), 'show ip route'),
    L('R1', 'Javítsd a tartalék útvonalat: az AD-ja legyen 5', ['configure terminal', 'ip route 192.168.{B}.0 255.255.255.0 10.0.13.2 5'],
      'Ugyanaz a sor új AD-vel a régi helyére lép. (Valódi IOS-en biztosabb előbb törölni: no ip route …)', ST('R1', LANB + '/24', '10.0.13.2', { ad: 5 }), 'ip route … 10.0.13.2 5'),
    L('R2', 'Nézd meg R2 tábláját: ismeri-e mindkét LAN-t?', ['enable', 'show ip route'], 'A központi LAN (192.168.{A}.0/24) hiányzik: ha R3 a fő úton válaszolna, a válasz itt elakadna.', P('R2', 'show ip route'), 'show ip route'),
    L('R2', 'Pótold a hiányzó útvonalat R1 felé', ['configure terminal', 'ip route 192.168.{A}.0 255.255.255.0 10.0.12.1'],
      'A ping kétirányú: visszaút nélkül nincs válasz.', ST('R2', LANA + '/24', '10.0.12.1'), 'ip route <központi LAN> <maszk> 10.0.12.1'),
    L('R3', 'Nézd meg R3 konfigurációját', ['enable', 'show running-config'], 'Az egyik alapértelmezett útvonal következő ugrása nem létező cím.', P('R3', 'show running-config'), 'show running-config'),
    L('R3', 'Javítsd a fő alapértelmezett útvonalat (R2: 10.0.23.1)', ['configure terminal', 'no ip route 0.0.0.0 0.0.0.0 10.0.23.{X}', 'ip route 0.0.0.0 0.0.0.0 10.0.23.1'],
      'A rossz sort törölni kell: a táblába nem kerül be, de a konfigurációban ott marad, és félrevezet.', [ST('R3', '0.0.0.0/0', '10.0.23.1'), { tipus: 'statikus-nincs', eszkoz: 'R3', kovetkezo: '10.0.23.{X}' }], 'no ip route … rossz cím, majd ip route … jó cím'),
    VEGE,
  ];
  var MT = [
    PANASZ,
    L('R1', 'Nézd meg R1 routing tábláját', ['/ip route print'], 'A telephely felé két aktív (A, +) sor van, pedig a második csak tartalék lenne.', P('R1', '/ip route print'), '/ip route print'),
    L('R1', 'Javítsd a tartalék útvonalat: distance=5', ['/ip route set [find gateway=10.0.13.2] distance=5'], 'A tartalék most inaktív marad, amíg a fő út él.', ST('R1', LANB + '/24', '10.0.13.2', { ad: 5 }), '/ip route set [find gateway=10.0.13.2] distance=5'),
    L('R2', 'Nézd meg R2 tábláját: ismeri-e mindkét LAN-t?', ['/ip route print'], 'A központi LAN hiányzik: ha R3 a fő úton válaszolna, a válasz itt elakadna.', P('R2', '/ip route print'), '/ip route print'),
    L('R2', 'Pótold a hiányzó útvonalat R1 felé', ['/ip route add dst-address=192.168.{A}.0/24 gateway=10.0.12.1'], 'Visszaút nélkül nincs válasz.', ST('R2', LANA + '/24', '10.0.12.1'), '/ip route add dst-address=… gateway=10.0.12.1'),
    L('R3', 'Nézd meg R3 útvonalait', ['/ip route print'], 'Az egyik alapértelmezett útvonal átjárója nem létező cím.', P('R3', '/ip route print'), '/ip route print'),
    L('R3', 'Javítsd a fő alapértelmezett útvonal átjáróját 10.0.23.1-re', ['/ip route set [find gateway=10.0.23.{X}] gateway=10.0.23.1'],
      'A set a meglévő sort módosítja.', ST('R3', '0.0.0.0/0', '10.0.23.1'), '/ip route set [find gateway=…] gateway=10.0.23.1'),
    VEGE,
  ];
  var LEIRAS = [
    'A háromszög (R1, R2, R3) beállítását valaki elrontotta. A fő út R2-n át vezet, a közvetlen R1–R3 link csak tartalék (AD / distance 5).',
    'Keresd meg és javítsd a három hibát.',
  ];
  var CELOK = [
    G(ST('R1', LANB + '/24', '10.0.12.2'), 'R1: fő útvonal R2 felé'),
    G(ST('R1', LANB + '/24', '10.0.13.2', { ad: 5 }), 'R1: a tartalék útvonal AD-ja 5'),
    G(ST('R2', LANA + '/24', '10.0.12.1'), 'R2: van visszaút a központi LAN-ba'),
    G(ST('R3', '0.0.0.0/0', '10.0.23.1'), 'R3: jó alapértelmezett útvonal'),
    G({ tipus: 'statikus-nincs', eszkoz: 'R3', kovetkezo: '10.0.23.{X}' }, 'R3: a rossz útvonal törölve'),
    { tipus: 'ping', honnan: 'PC1', ip: '192.168.{B}.10', vart: true, db: 3, szoveg: 'PC1 minden pingje eléri PC2-t' },
  ];
  var f = {
    azon: 'statikus-gyak', tipus: 'Statikus routing', cim: 'Statikus routing: hibakeresés', szint: 'haladó', valtozok: VALTOZOK, cimterv: CIMTERV,
    magyarazat: [
      { cim: 'A cél', szoveg: ['PC1 és PC2 minden csomagja a fő úton (R2-n át) menjen, a közvetlen link csak tartalék legyen.'] },
      { cim: 'Hasznos parancsok', szoveg: [[
        'Cisco: show ip route, show running-config.',
        'MikroTik: /ip route print.',
      ]] },
      { cim: 'Merre keresd?', szoveg: [[
        'Minden routeren: a célhálózat benne van-e a táblában, és jó irányba mutat-e?',
        'Visszaút: a válasz is eltalál-e a feladóhoz?',
        'Tartalék útvonal: nagyobb-e az AD-ja, mint a fő útvonalé?',
      ]] },
    ],
  };
  var alap = valtozat(CISCO, { leiras: LEIRAS, topologia: topologia(CP), kiindulo: CISCO_KI, celok: CELOK });
  for (var k in alap) f[k] = alap[k];
  f.gyartok = { mikrotik: valtozat(MT, { leiras: LEIRAS, topologia: topologia(['ether1', 'ether2', 'ether3']), kiindulo: MT_KI, celok: CELOK }) };


  // ---- Juniper (Junos-szerű) változat -----------------------------------
  // A beállítás „set” sorokkal készül, és csak a commit után él.
  function C(eszkoz, cel, sorok, miert, kesz, tipp) { return L(eszkoz, cel, ['configure'].concat(sorok, ['commit and-quit']), miert, kesz, tipp); }
  var JP = ['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2'];
  function jip(port, ip) { return 'set interfaces ' + port + ' unit 0 family inet address ' + ip; }
  var SR = 'set routing-options static route ';
  function jut(cel, gw) { return SR + cel + ' next-hop ' + gw; }
  var LA = LANA + '/24', LB = LANB + '/24';
  var JN_KI = {
    R1: { parancsok: [jip('ge-0/0/0', '192.168.{A}.1/24'), jip('ge-0/0/1', '10.0.12.1/30'), jip('ge-0/0/2', '10.0.13.1/30'), jut(LB, '10.0.12.2'), jut(LB, '10.0.13.2')] },
    R2: { parancsok: [jip('ge-0/0/0', '10.0.12.2/30'), jip('ge-0/0/1', '10.0.23.1/30'), jut(LB, '10.0.23.2')] },
    R3: { parancsok: [jip('ge-0/0/0', '192.168.{B}.1/24'), jip('ge-0/0/1', '10.0.23.2/30'), jip('ge-0/0/2', '10.0.13.2/30'),
      jut('0.0.0.0/0', '10.0.23.{X}'), SR + '0.0.0.0/0 qualified-next-hop 10.0.13.1 preference 7'] },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var JN = [
    PANASZ,
    L('R1', 'Nézd meg R1 routing tábláját', ['show route'], 'A telephely felé egy útvonalnak két „to” sora van, pedig a második csak tartalék lenne.', P('R1', 'show route'), 'show route'),
    C('R1', 'Javítsd: a 10.0.13.2 legyen tartalék 7-es preferenciával', ['delete routing-options static route ' + LB + ' next-hop 10.0.13.2', SR + LB + ' qualified-next-hop 10.0.13.2 preference 7'],
      'A sima next-hop helyett qualified-next-hop kell, saját preferenciával.', ST('R1', LB, '10.0.13.2', { ad: 7 }), 'delete … next-hop 10.0.13.2, majd set … qualified-next-hop 10.0.13.2 preference 7'),
    L('R2', 'Nézd meg R2 tábláját: ismeri-e mindkét LAN-t?', ['show route'], 'A központi LAN (192.168.{A}.0/24) hiányzik: ha R3 a fő úton válaszolna, a válasz itt elakadna.', P('R2', 'show route'), 'show route'),
    C('R2', 'Pótold a hiányzó útvonalat R1 felé', [jut(LA, '10.0.12.1')],
      'A ping kétirányú: visszaút nélkül nincs válasz.', ST('R2', LA, '10.0.12.1', { ad: 5 }), 'set routing-options static route <központi LAN> next-hop 10.0.12.1'),
    L('R3', 'Nézd meg R3 útvonal-beállításait', ['show configuration routing-options'], 'Az egyik alapértelmezett útvonal következő ugrása nem létező cím.', P('R3', 'show configuration routing-options'), 'show configuration routing-options'),
    C('R3', 'Javítsd a fő alapértelmezett útvonalat (R2: 10.0.23.1)', ['delete routing-options static route 0.0.0.0/0 next-hop 10.0.23.{X}', jut('0.0.0.0/0', '10.0.23.1')],
      'A rossz sort törölni kell: a táblába nem kerül be, de a konfigurációban ott marad, és félrevezet.', [ST('R3', '0.0.0.0/0', '10.0.23.1', { ad: 5 }), { tipus: 'statikus-nincs', eszkoz: 'R3', kovetkezo: '10.0.23.{X}' }], 'delete … rossz next-hop, majd set … jó next-hop'),
    VEGE,
  ];
  var JN_CELOK = [
    G(ST('R1', LB, '10.0.12.2', { ad: 5 }), 'R1: fő útvonal R2 felé'),
    G(ST('R1', LB, '10.0.13.2', { ad: 7 }), 'R1: a tartalék útvonal preferenciája 7'),
    G(ST('R2', LA, '10.0.12.1', { ad: 5 }), 'R2: van visszaút a központi LAN-ba'),
    G(ST('R3', '0.0.0.0/0', '10.0.23.1', { ad: 5 }), 'R3: jó alapértelmezett útvonal'),
    CELOK[4],
    CELOK[5],
  ];
  f.gyartok.juniper = valtozat(JN, {
    leiras: [
      'A háromszög (R1, R2, R3) beállítását valaki elrontotta. A fő út R2-n át vezet, a közvetlen R1–R3 link csak tartalék (preferencia 7).',
      'Keresd meg és javítsd a három hibát.',
    ],
    topologia: topologia(JP), kiindulo: JN_KI, celok: JN_CELOK,
    magyarazat: [
    { cim: 'Junos röviden', szoveg: [
      'A `configure` paranccsal lépsz a konfigurációs módba. A `set` és `delete` sorok egy jelölt konfigurációt írnak: csak a `commit` után lépnek életbe (`commit and-quit`: érvényesít és kilép).',
      'Hasznos: `show route`, `show interfaces terse`, `show configuration`.',
    ] },
      { cim: 'Merre keresd?', szoveg: [[
        'Minden routeren: a célhálózat benne van-e a táblában, és jó irányba mutat-e?',
        'Visszaút: a válasz is eltalál-e a feladóhoz?',
        'Tartalék útvonal: nagyobb-e a preferenciája, mint a fő útvonalé?',
      ]] },
      { cim: 'A cél', szoveg: ['PC1 és PC2 minden csomagja a fő úton (R2-n át) menjen, a közvetlen link csak tartalék legyen.'] },
    ],
  });

  g.HaloszimFeladatok = g.HaloszimFeladatok || [];
  g.HaloszimFeladatok.push(f);
})(typeof window !== 'undefined' ? window : globalThis);
