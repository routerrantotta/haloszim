/*
 * Haloszim feladat: alapértelmezett és tartalék (floating) útvonal, IP SLA / check-gateway – Cisco, MikroTik és Juniper.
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

  var VALTOZOK = { A: { tipus: 'lista', alap: 10, lista: [10, 20, 30, 40] }, B: { tipus: 'lista', alap: 50, lista: [50, 60, 70, 80] } };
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
  var CISCO_KI = {
    R1: { parancsok: [].concat(ifc('g0/0/0', '192.168.{A}.1', M), ifc('g0/0/1', '10.0.12.1', M30), ifc('g0/0/2', '10.0.13.1', M30)) },
    R2: { parancsok: [].concat(ifc('g0/0/0', '10.0.12.2', M30), ifc('g0/0/1', '10.0.23.1', M30), ['ip route ' + LANA + ' ' + M + ' 10.0.12.1', 'ip route ' + LANB + ' ' + M + ' 10.0.23.2']) },
    R3: { parancsok: [].concat(ifc('g0/0/0', '192.168.{B}.1', M), ifc('g0/0/1', '10.0.23.2', M30), ifc('g0/0/2', '10.0.13.2', M30)) },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var MT_KI = {
    R1: { parancsok: [mtip('192.168.{A}.1/24', 'ether1'), mtip('10.0.12.1/30', 'ether2'), mtip('10.0.13.1/30', 'ether3')] },
    R2: { parancsok: [mtip('10.0.12.2/30', 'ether1'), mtip('10.0.23.1/30', 'ether2'), '/ip route add dst-address=' + LANA + '/24 gateway=10.0.12.1', '/ip route add dst-address=' + LANB + '/24 gateway=10.0.23.2'] },
    R3: { parancsok: [mtip('192.168.{B}.1/24', 'ether1'), mtip('10.0.23.2/30', 'ether2'), mtip('10.0.13.2/30', 'ether3')] },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var PING = 'ping 192.168.{B}.10';
  function ping(cel, miert) { return L('PC1', cel, [PING], miert, P('PC1', PING), 'A PC parancssorában: ping <PC2 címe>'); }
  var TRACERT = L('PC1', 'Nézd meg, merre megy a forgalom', ['tracert 192.168.{B}.10'],
    'A második ugrás 10.0.12.2 (R2): a forgalom a fő úton halad.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>');

  var CISCO = [
    L('R1', 'Nézd meg R1 routing tábláját', ['enable', 'show ip route'],
      'Csak a közvetlenül kapcsolt (C) és a saját (L) sorok látszanak: a telephely LAN-ját R1 még nem ismeri.', P('R1', 'show ip route'), 'show ip route'),
    L('R3', 'A telephely routerén vegyél fel alapértelmezett útvonalat R2 felé', ['enable', 'configure terminal', 'ip route 0.0.0.0 0.0.0.0 10.0.23.1'],
      'A 0.0.0.0/0 minden címre illik. Egy csonka hálózatnak ennyi elég.', ST('R3', '0.0.0.0/0', '10.0.23.1'), 'ip route 0.0.0.0 0.0.0.0 <következő ugrás>'),
    L('R1', 'A központban vedd fel a telephely LAN-ját R2 felé', ['configure terminal', 'ip route 192.168.{B}.0 255.255.255.0 10.0.12.2'],
      'Ez a fő út. Az AD-ja 1 (a statikus útvonal alapértéke).', ST('R1', LANB + '/24', '10.0.12.2'), 'ip route <hálózat> <maszk> 10.0.12.2'),
    ping('Próbáld ki a kapcsolatot PC1-ről', 'R2 útvonalai már előre be vannak állítva. Az első pingek elveszhetnek az ARP miatt: ilyenkor futtasd újra.'),
    TRACERT,
    L('R1', 'Adj tartalék (floating) útvonalat a közvetlen linken, AD 5-tel', ['ip route 192.168.{B}.0 255.255.255.0 10.0.13.2 5'],
      'A sor végi 5 az adminisztratív távolság. Amíg az AD 1-es út él, ez nem kerül a táblába.', ST('R1', LANB + '/24', '10.0.13.2', { ad: 5 }), 'A parancs végére írd az AD-t: … 10.0.13.2 5'),
    L('R3', 'A tartalék mindkét irányban kell: alapértelmezett útvonal R1 felé, AD 5', ['ip route 0.0.0.0 0.0.0.0 10.0.13.1 5'],
      'Ha csak az egyik oldalon van tartalék, a válasz a rossz úton indulna vissza.', ST('R3', '0.0.0.0/0', '10.0.13.1', { ad: 5 }), 'ip route 0.0.0.0 0.0.0.0 10.0.13.1 5'),
    L('R2', 'Hiba a távolban: kapcsold le R2-n az R3 felé menő portot', ['enable', 'configure terminal', 'interface g0/0/1', 'shutdown'],
      'R3 ezt észreveszi (az ő portja is lemegy), R1 viszont nem: az ő portja fent marad.', P('R2', 'shutdown'), 'interface g0/0/1, majd shutdown'),
    ping('Pingeld újra PC2-t', 'Nem megy! R1 még mindig R2-nek küld, pedig R2 már nem éri el a telephelyet. A statikus útvonal nem veszi észre a távoli hibát.'),
    L('R1', 'Rögzítsd a mérés célját a fő útra (hosztútvonal R3 túloldali címére)', ['ip route 10.0.23.2 255.255.255.255 10.0.12.2'],
      'Így a próbaping mindig R2-n át megy. Enélkül átállás után a tartalékon érné el a célt, és az útvonal ide-oda ugrálna.', ST('R1', '10.0.23.2/32', '10.0.12.2'), 'ip route <cím> 255.255.255.255 10.0.12.2'),
    L('R1', 'Állíts be IP SLA mérést: 5 másodpercenként ping 10.0.23.2-re, és indítsd el', ['ip sla 1', 'icmp-echo 10.0.23.2', 'frequency 5', 'exit', 'ip sla schedule 1 life forever start-time now'],
      'Az IP SLA a router saját próbapingje. A schedule nélkül nem indul el.', { tipus: 'sla', eszkoz: 'R1', cel: '10.0.23.2' }, 'ip sla 1 → icmp-echo → frequency → ip sla schedule'),
    L('R1', 'Kösd a mérést egy track-objektumhoz, és a fő útvonalat a trackhez', ['track 1 ip sla 1 reachability', 'exit', 'ip route 192.168.{B}.0 255.255.255.0 10.0.12.2 track 1'],
      'A track „Down”, ha a mérés sikertelen: ilyenkor a fő útvonal kikerül, és az AD 5-ös lép a helyére.', ST('R1', LANB + '/24', '10.0.12.2', { track: true }), 'track 1 ip sla 1 reachability, majd ip route … track 1'),
    L('R1', 'Nézd meg a track állapotát és a routing táblát', ['end', 'show track', 'show ip route'],
      'A track Down, a telephely felé [5/0] via 10.0.13.2 látszik.', P('R1', 'show ip route'), 'show track, show ip route'),
    L('PC1', 'Most nézd meg, merre megy a forgalom', ['tracert 192.168.{B}.10'],
      'Megint elérhető PC2, és a második ugrás már 10.0.13.2: a tartalék linken megy.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
    L('R2', 'Javítsd meg a hibát: kapcsold vissza a portot', ['no shutdown'],
      'A mérés újra sikeres lesz, a track Up, és a fő út magától visszatér.', P('R2', 'no shutdown'), 'no shutdown az interfészen'),
    L('R1', 'Ellenőrizd a tracket: visszaállt-e a fő út', ['show track'],
      'A track újra Up, a fő útvonal visszakerült a táblába.', P('R1', 'show track'), 'show track'),
  ];

  var MT = [
    L('R1', 'Nézd meg R1 routing tábláját', ['/ip route print'],
      'Csak a kapcsolt (DAc) sorok látszanak: a telephely LAN-ját R1 még nem ismeri.', P('R1', '/ip route print'), '/ip route print'),
    L('R3', 'A telephely routerén vegyél fel alapértelmezett útvonalat R2 felé', ['/ip route add dst-address=0.0.0.0/0 gateway=10.0.23.1'],
      'A 0.0.0.0/0 minden címre illik.', ST('R3', '0.0.0.0/0', '10.0.23.1'), '/ip route add dst-address=0.0.0.0/0 gateway=…'),
    L('R1', 'A központban vedd fel a telephely LAN-ját R2 felé', ['/ip route add dst-address=192.168.{B}.0/24 gateway=10.0.12.2'],
      'Ez a fő út, a distance alapértéke 1.', ST('R1', LANB + '/24', '10.0.12.2'), '/ip route add dst-address=… gateway=10.0.12.2'),
    ping('Próbáld ki a kapcsolatot PC1-ről', 'R2 útvonalai már előre be vannak állítva.'),
    TRACERT,
    L('R1', 'Adj tartalék útvonalat a közvetlen linken, distance=5', ['/ip route add dst-address=192.168.{B}.0/24 gateway=10.0.13.2 distance=5'],
      'Amíg a distance=1 út aktív, ez inaktív marad.', ST('R1', LANB + '/24', '10.0.13.2', { ad: 5 }), '… distance=5'),
    L('R3', 'A tartalék mindkét irányban kell', ['/ip route add dst-address=0.0.0.0/0 gateway=10.0.13.1 distance=5'],
      'Ha csak az egyik oldalon van tartalék, a válasz a rossz úton indulna vissza.', ST('R3', '0.0.0.0/0', '10.0.13.1', { ad: 5 }), '/ip route add … gateway=10.0.13.1 distance=5'),
    L('R2', 'Hiba a távolban: kapcsold le R2-n az R3 felé menő portot', ['/interface disable ether2'],
      'R3 ezt észreveszi, R1 viszont nem: az ő portja fent marad.', P('R2', '/interface disable'), '/interface disable ether2'),
    ping('Pingeld újra PC2-t', 'Nem megy! R1 még mindig R2-nek küld. A sima statikus útvonal nem veszi észre a távoli hibát.'),
    L('R1', 'Rögzítsd a figyelt címet a fő útra (scope=10)', ['/ip route add dst-address=10.0.23.2/32 gateway=10.0.12.2 scope=10'],
      'Ez a segédútvonal a rekurzív útvonalhoz kell: a 10.0.23.2 mindig R2-n át érhető el.', ST('R1', '10.0.23.2/32', '10.0.12.2'), '/ip route add dst-address=10.0.23.2/32 gateway=10.0.12.2 scope=10'),
    L('R1', 'Tedd a fő útvonalat rekurzívvá, figyeléssel: átjáró a 10.0.23.2, check-gateway=ping', ['/ip route set [find gateway=10.0.12.2 dst-address=192.168.{B}.0/24] gateway=10.0.23.2 target-scope=11 check-gateway=ping'],
      'A router most a távoli címet pingeli (nem csak a szomszédot). Ha nem válaszol, a fő útvonal inaktív lesz.', ST('R1', LANB + '/24', '10.0.23.2', { figyeles: true }), '/ip route set [find …] gateway=10.0.23.2 target-scope=11 check-gateway=ping'),
    L('R1', 'Nézd meg a routing táblát (a figyelés kb. 20 másodperc alatt észleli a hibát)', ['/ip route print'],
      'A tartalék (distance=5) kapott A (aktív) jelzőt.', P('R1', '/ip route print'), '/ip route print'),
    L('PC1', 'Most nézd meg, merre megy a forgalom', ['tracert 192.168.{B}.10'],
      'Megint elérhető PC2, a második ugrás már 10.0.13.2.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
    L('R2', 'Javítsd meg a hibát: kapcsold vissza a portot', ['/interface enable ether2'],
      'A figyelés újra sikeres lesz, és a fő út magától visszatér.', P('R2', '/interface enable'), '/interface enable ether2'),
    ping('Végső próba a fő úton', 'A distance=1 útvonal újra aktív.'),
  ];

  var LEIRAS = [
    'A központ (R1) a telephelyet (R3) R2-n keresztül éri el, és van egy közvetlen tartalék link is R1 és R3 között. R2 útvonalai már készen vannak.',
    'Állíts be alapértelmezett útvonalat a telephelyen, statikus útvonalat a központban, majd tartalék (floating) útvonalakat. Végül érd el, hogy R1 a távoli hibát is észrevegye.',
  ];
  function celok(mt) {
    return [
      G(ST('R3', '0.0.0.0/0', '10.0.23.1'), 'R3: alapértelmezett útvonal R2 felé'),
      G(ST('R3', '0.0.0.0/0', '10.0.13.1', { ad: 5 }), 'R3: tartalék alapértelmezett útvonal (5)'),
      G(ST('R1', LANB + '/24', mt ? '10.0.23.2' : '10.0.12.2', mt ? { figyeles: true } : { track: true }), 'R1: figyelt fő útvonal a telephely felé'),
      G(ST('R1', LANB + '/24', '10.0.13.2', { ad: 5 }), 'R1: tartalék útvonal (5)'),
      { tipus: 'ping', honnan: 'PC1', ip: '192.168.{B}.10', vart: true, db: 2, szoveg: 'PC1 eléri PC2-t' },
    ];
  }
  var f = {
    azon: 'statikus-1', tipus: 'Statikus routing', cim: 'Alapértelmezett és tartalék útvonal', szint: 'közepes', valtozok: VALTOZOK, cimterv: CIMTERV,
    magyarazat: [
      { cim: 'Statikus útvonal röviden', szoveg: [
        'A router csak a közvetlenül kapcsolt hálózatait ismeri magától. A többit kézzel adjuk meg: célhálózat, maszk, következő ugrás.',
        'A kapcsolat akkor működik, ha oda és vissza is van útvonal.',
      ] },
      { cim: 'Alapértelmezett és tartalék útvonal', szoveg: [
        'A 0.0.0.0/0 útvonal minden címre illik, de csak akkor nyer, ha nincs pontosabb sor.',
        'Ugyanarra a hálózatra a kisebb adminisztratív távolságú (AD, MikroTiken distance) útvonal kerül a táblába. A nagyobb AD-jű „lebeg”, és csak a fő út kiesésekor lép be.',
      ] },
      { cim: 'A távoli hiba', szoveg: [
        'A statikus útvonal csak a saját portot és a következő ugrást látja. Ha a hiba egy routerrel arrébb van, figyelés kell: Cisco: IP SLA + track; MikroTik: check-gateway=ping rekurzív útvonallal.',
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
  function jip(port, ip) { return 'set interfaces ' + port + ' unit 0 family inet address ' + ip; }
  function jut(cel, gw) { return 'set routing-options static route ' + cel + ' next-hop ' + gw; }
  var JN_KI = {
    R1: { parancsok: [jip('ge-0/0/0', '192.168.{A}.1/24'), jip('ge-0/0/1', '10.0.12.1/30'), jip('ge-0/0/2', '10.0.13.1/30')] },
    R2: { parancsok: [jip('ge-0/0/0', '10.0.12.2/30'), jip('ge-0/0/1', '10.0.23.1/30'), jut(LANA + '/24', '10.0.12.1'), jut(LANB + '/24', '10.0.23.2')] },
    R3: { parancsok: [jip('ge-0/0/0', '192.168.{B}.1/24'), jip('ge-0/0/1', '10.0.23.2/30'), jip('ge-0/0/2', '10.0.13.2/30')] },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var LB = LANB + '/24';
  var JN = [
    L('R1', 'Nézd meg R1 routing tábláját', ['show route'],
      'Csak a kapcsolt (Direct) és a saját (Local) sorok látszanak: a telephely LAN-ját R1 még nem ismeri.', P('R1', 'show route'), 'show route'),
    C('R3', 'A telephely routerén vegyél fel alapértelmezett útvonalat R2 felé', [jut('0.0.0.0/0', '10.0.23.1')],
      'A 0.0.0.0/0 minden címre illik. A Junos statikus útvonalának preferenciája alapból 5.', ST('R3', '0.0.0.0/0', '10.0.23.1', { ad: 5 }), 'set routing-options static route 0.0.0.0/0 next-hop <cím>, majd commit'),
    C('R1', 'A központban vedd fel a telephely LAN-ját R2 felé', [jut(LB, '10.0.12.2')],
      'Ez a fő út.', ST('R1', LB, '10.0.12.2', { ad: 5 }), 'set routing-options static route <hálózat/hossz> next-hop 10.0.12.2'),
    ping('Próbáld ki a kapcsolatot PC1-ről', 'R2 útvonalai már előre be vannak állítva. Az első pingek elveszhetnek az ARP miatt: ilyenkor futtasd újra.'),
    TRACERT,
    C('R1', 'Adj tartalék útvonalat a közvetlen linken, 7-es preferenciával', ['set routing-options static route ' + LB + ' qualified-next-hop 10.0.13.2 preference 7'],
      'A qualified-next-hop saját preferenciát kaphat. A kisebb nyer, ezért amíg az 5-ös fő út él, ez csak várakozik.', ST('R1', LB, '10.0.13.2', { ad: 7 }), '… static route <hálózat> qualified-next-hop 10.0.13.2 preference 7'),
    C('R3', 'A tartalék mindkét irányban kell: alapértelmezett útvonal R1 felé, preferencia 7', ['set routing-options static route 0.0.0.0/0 qualified-next-hop 10.0.13.1 preference 7'],
      'Ha csak az egyik oldalon van tartalék, a válasz a rossz úton indulna vissza.', ST('R3', '0.0.0.0/0', '10.0.13.1', { ad: 7 }), '… qualified-next-hop 10.0.13.1 preference 7'),
    L('R2', 'Hiba a távolban: kapcsold le R2-n az R3 felé menő portot', ['configure', 'set interfaces ge-0/0/1 disable', 'commit'],
      'R3 ezt észreveszi (az ő portja is lemegy), R1 viszont nem: az ő portja fent marad.', P('R2', 'commit'), 'set interfaces ge-0/0/1 disable, majd commit'),
    ping('Pingeld újra PC2-t', 'Nem megy! R1 még mindig R2-nek küld, pedig R2 már nem éri el a telephelyet. A statikus útvonal nem veszi észre a távoli hibát.'),
    C('R1', 'Rögzítsd a mérés célját a fő útra (hosztútvonal R3 túloldali címére)', [jut('10.0.23.2/32', '10.0.12.2')],
      'Így a próbaping mindig R2-n át megy. Enélkül átállás után a tartalékon érné el a célt, és az útvonal ide-oda ugrálna.', ST('R1', '10.0.23.2/32', '10.0.12.2', { ad: 5 }), 'set routing-options static route 10.0.23.2/32 next-hop 10.0.12.2'),
    C('R1', 'Állíts be RPM-mérést: 5 másodpercenként ping 10.0.23.2-re, 2 veszteség után hiba', [
      'set services rpm probe FOUT test PING target address 10.0.23.2', 'set services rpm probe FOUT test PING test-interval 5',
      'set services rpm probe FOUT test PING thresholds successive-loss 2'],
      'Az RPM a router saját próbapingje (a Cisco IP SLA megfelelője).', { tipus: 'sla', eszkoz: 'R1', cel: '10.0.23.2' }, 'set services rpm probe <név> test <név> target address …'),
    C('R1', 'Ha a mérés sikertelen, a router tegye be a tartalék útvonalat (ip-monitoring)', [
      'set services ip-monitoring policy TARTALEK match rpm-probe FOUT',
      'set services ip-monitoring policy TARTALEK then preferred-route route ' + LB + ' next-hop 10.0.13.2'],
      'Hiba esetén egy 1-es preferenciájú útvonal kerül a táblába, ami megelőzi a fő utat. Ha a mérés újra jó, eltűnik.', ST('R1', LB, '10.0.13.2', { monitor: true }), 'services ip-monitoring policy … match rpm-probe, then preferred-route'),
    L('R1', 'Nézd meg a szabály állapotát (kb. 10 másodperc kell a méréshez)', ['show services ip-monitoring status'],
      'Status: FAIL, Route-Action: APPLIED – a tartalék útvonal él.', P('R1', 'show services ip-monitoring status'), 'show services ip-monitoring status'),
    L('R1', 'Nézd meg a routing táblát', ['show route'],
      'A telephely felé *[Static/1] 10.0.13.2 az aktív, alatta várakozik a másik két útvonal.', P('R1', 'show route'), 'show route'),
    L('PC1', 'Most nézd meg, merre megy a forgalom', ['tracert 192.168.{B}.10'],
      'Megint elérhető PC2, a második ugrás már 10.0.13.2: a tartalék linken megy.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
    C('R2', 'Javítsd meg a hibát: kapcsold vissza a portot', ['delete interfaces ge-0/0/1 disable'],
      'A mérés újra sikeres lesz, és a fő út magától visszatér.', P('R2', 'commit and-quit'), 'delete interfaces ge-0/0/1 disable, majd commit'),
    L('R1', 'Ellenőrizd: visszaállt-e a fő út', ['show services ip-monitoring status'],
      'Status: PASS – a tartalék útvonal kikerült.', P('R1', 'show services ip-monitoring status'), 'show services ip-monitoring status'),
  ];
  var JN_CELOK = [
    G(ST('R3', '0.0.0.0/0', '10.0.23.1', { ad: 5 }), 'R3: alapértelmezett útvonal R2 felé'),
    G(ST('R3', '0.0.0.0/0', '10.0.13.1', { ad: 7 }), 'R3: tartalék alapértelmezett útvonal (7)'),
    G(ST('R1', LB, '10.0.12.2', { ad: 5 }), 'R1: fő útvonal a telephely felé'),
    G(ST('R1', LB, '10.0.13.2', { ad: 7 }), 'R1: tartalék útvonal (7)'),
    G(ST('R1', LB, '10.0.13.2', { monitor: true }), 'R1: figyelés (RPM + ip-monitoring)'),
    { tipus: 'ping', honnan: 'PC1', ip: '192.168.{B}.10', vart: true, db: 2, szoveg: 'PC1 eléri PC2-t' },
  ];
  f.gyartok.juniper = valtozat(JN, {
    leiras: LEIRAS, topologia: topologia(JP), kiindulo: JN_KI, celok: JN_CELOK,
    magyarazat: [
    { cim: 'Junos röviden', szoveg: [
      'A `configure` paranccsal lépsz a konfigurációs módba. A `set` és `delete` sorok egy jelölt konfigurációt írnak: csak a `commit` után lépnek életbe (`commit and-quit`: érvényesít és kilép).',
      'Hasznos: `show route`, `show interfaces terse`, `show configuration`.',
    ] },
      { cim: 'Alapértelmezett és tartalék útvonal', szoveg: [
        'A 0.0.0.0/0 útvonal minden címre illik, de csak akkor nyer, ha nincs pontosabb sor.',
        'Junosban az útvonal „preferenciája” a Cisco AD megfelelője: a kisebb nyer. A statikus alapértéke 5; a tartalékot a `qualified-next-hop … preference 7` adja.',
      ] },
      { cim: 'A távoli hiba', szoveg: [
        'A statikus útvonal csak a saját portot és a következő ugrást látja. A `services rpm` rendszeresen pingel, a `services ip-monitoring` pedig sikertelen mérésnél beteszi a tartalék útvonalat.',
        'A valódi eszközön ez a két szolgáltatás az SRX típusú routereken érhető el.',
      ] },
    ],
  });

  g.HaloszimFeladatok = g.HaloszimFeladatok || [];
  g.HaloszimFeladatok.push(f);
})(typeof window !== 'undefined' ? window : globalThis);
