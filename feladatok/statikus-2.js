/*
 * Haloszim feladat: két egyenlő statikus útvonal (ECMP) – Cisco, MikroTik és Juniper.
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
    { eszkoz: 'R1', interfesz: 'LAN', ip: '192.168.{A}.1/24', hova: 'PC1' },
    { eszkoz: 'R1', interfesz: 'R2 felé', ip: '10.0.12.1/30', hova: 'R2 (10.0.12.2)' },
    { eszkoz: 'R1', interfesz: 'R3 felé', ip: '10.0.13.1/30', hova: 'R3 (10.0.13.2)' },
    { eszkoz: 'R4', interfesz: 'R2 felé', ip: '10.0.24.2/30', hova: 'R2 (10.0.24.1)' },
    { eszkoz: 'R4', interfesz: 'R3 felé', ip: '10.0.34.2/30', hova: 'R3 (10.0.34.1)' },
    { eszkoz: 'R4', interfesz: 'LAN', ip: '192.168.{B}.1/24', hova: 'PC2' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{A}.10/24', hova: 'R1' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.{B}.10/24', hova: 'R4' },
  ];
  function topologia(p) {
    return {
      meret: { szel: 800, mag: 480 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 190, y: 220, felirat: 'balra' },
        { nev: 'R2', tipus: 'router', x: 400, y: 80, felirat: 'fent' },
        { nev: 'R3', tipus: 'router', x: 400, y: 340 },
        { nev: 'R4', tipus: 'router', x: 630, y: 220 },
        { nev: 'PC1', tipus: 'pc', x: 110, y: 370 },
        { nev: 'PC2', tipus: 'pc', x: 690, y: 370 },
      ],
      kabelek: [
        ['R1', p[0], 'PC1', 'FastEthernet0'], ['R1', p[1], 'R2', p[0]], ['R1', p[2], 'R3', p[0]],
        ['R2', p[1], 'R4', p[1]], ['R3', p[1], 'R4', p[2]], ['R4', p[0], 'PC2', 'FastEthernet0'],
      ],
    };
  }
  var PC = {
    PC1: { ip: '192.168.{A}.10', maszk: M, atjaro: '192.168.{A}.1' },
    PC2: { ip: '192.168.{B}.10', maszk: M, atjaro: '192.168.{B}.1' },
  };
  var CP = ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1', 'GigabitEthernet0/0/2'];
  function kozep(a, b, na, nb) { return [].concat(ifc('g0/0/0', a, M30), ifc('g0/0/1', b, M30), ['ip route ' + LANA + ' ' + M + ' ' + na, 'ip route ' + LANB + ' ' + M + ' ' + nb]); }
  var CISCO_KI = {
    R1: { parancsok: [].concat(ifc('g0/0/0', '192.168.{A}.1', M), ifc('g0/0/1', '10.0.12.1', M30), ifc('g0/0/2', '10.0.13.1', M30)) },
    R2: { parancsok: kozep('10.0.12.2', '10.0.24.1', '10.0.12.1', '10.0.24.2') },
    R3: { parancsok: kozep('10.0.13.2', '10.0.34.1', '10.0.13.1', '10.0.34.2') },
    R4: { parancsok: [].concat(ifc('g0/0/0', '192.168.{B}.1', M), ifc('g0/0/1', '10.0.24.2', M30), ifc('g0/0/2', '10.0.34.2', M30)) },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  function mtkozep(a, b, na, nb) { return [mtip(a + '/30', 'ether1'), mtip(b + '/30', 'ether2'), '/ip route add dst-address=' + LANA + '/24 gateway=' + na, '/ip route add dst-address=' + LANB + '/24 gateway=' + nb]; }
  var MT_KI = {
    R1: { parancsok: [mtip('192.168.{A}.1/24', 'ether1'), mtip('10.0.12.1/30', 'ether2'), mtip('10.0.13.1/30', 'ether3')] },
    R2: { parancsok: mtkozep('10.0.12.2', '10.0.24.1', '10.0.12.1', '10.0.24.2') },
    R3: { parancsok: mtkozep('10.0.13.2', '10.0.34.1', '10.0.13.1', '10.0.34.2') },
    R4: { parancsok: [mtip('192.168.{B}.1/24', 'ether1'), mtip('10.0.24.2/30', 'ether2'), mtip('10.0.34.2/30', 'ether3')] },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var PINGB = 'ping 192.168.{B}.10', PINGA = 'ping 192.168.{A}.10';
  function ping(cel, miert) { return L('PC1', cel, [PINGB], miert, P('PC1', PINGB), 'ping <PC2 címe>'); }
  var VISSZA = L('PC2', 'Próbáld ki visszafelé is, PC2-ről', [PINGA], 'Mindkét irányban felváltva használják a routerek a két utat.', P('PC2', PINGA), 'ping <PC1 címe>');

  var CISCO = [
    L('R1', 'Vedd fel a PC2 hálózatát R2 felé', ['enable', 'configure terminal', 'ip route 192.168.{B}.0 255.255.255.0 10.0.12.2'],
      'Ez az első út.', ST('R1', LANB + '/24', '10.0.12.2'), 'ip route <hálózat> <maszk> 10.0.12.2'),
    L('R1', 'Vedd fel ugyanazt a hálózatot R3 felé is', ['ip route 192.168.{B}.0 255.255.255.0 10.0.13.2'],
      'Ugyanaz a cél, ugyanaz az AD: mindkét út bekerül a táblába. Ez az ECMP.', ST('R1', LANB + '/24', '10.0.13.2'), 'Ugyanaz a parancs a másik következő ugrással.'),
    L('R4', 'R4-en két alapértelmezett útvonal kell: R2 és R3 felé', ['enable', 'configure terminal', 'ip route 0.0.0.0 0.0.0.0 10.0.24.1', 'ip route 0.0.0.0 0.0.0.0 10.0.34.1'],
      'A visszaút is két ágon halad.', [ST('R4', '0.0.0.0/0', '10.0.24.1'), ST('R4', '0.0.0.0/0', '10.0.34.1')], 'Két ip route 0.0.0.0 0.0.0.0 sor'),
    L('R1', 'Nézd meg a routing táblát', ['end', 'show ip route'],
      'A 192.168.{B}.0/24 alatt két „via” sor áll.', P('R1', 'show ip route'), 'show ip route'),
    ping('Pingeld PC2-t', 'A rajzon látszik: a csomagok hol fent, hol lent mennek. Az első pingek elveszhetnek, amíg a routerek ARP-pal megkeresik a szomszédaikat: ilyenkor futtasd újra.'),
    VISSZA,
    L('PC1', 'Nézd meg az utat is', ['tracert 192.168.{B}.10'], 'Az ugrások hol R2, hol R3 címét mutatják.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
    L('R1', 'Próbaüzem: kapcsold le R1-en az R2 felé menő portot', ['configure terminal', 'interface g0/0/1', 'shutdown'],
      'R1 a kiesett utat azonnal törli a táblából. R4 viszont nem veszi észre a hibát.', P('R1', 'shutdown'), 'interface g0/0/1, shutdown'),
    ping('Pingeld újra PC2-t, és figyeld az eredményt', 'A válaszok egy része elvész: R4 minden második választ még R2 felé küldi. Az ECMP sem figyeli a távoli hibát (lásd: 1. feladat, IP SLA).'),
    L('R1', 'Kapcsold vissza a portot', ['no shutdown'], 'Az útvonal magától visszakerül a táblába.', P('R1', 'no shutdown'), 'no shutdown'),
    L('R1', 'Ellenőrizd, hogy újra két út van', ['end', 'show ip route'], 'Ismét két „via” sor látszik.', P('R1', 'show ip route'), 'show ip route'),
    L('PC1', 'Végső próba: nézd meg újra az utat', ['tracert 192.168.{B}.10'], 'Minden ugrás válaszol.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
  ];
  var MT = [
    L('R1', 'Vedd fel a PC2 hálózatát R2 felé', ['/ip route add dst-address=192.168.{B}.0/24 gateway=10.0.12.2'],
      'Ez az első út.', ST('R1', LANB + '/24', '10.0.12.2'), '/ip route add dst-address=… gateway=10.0.12.2'),
    L('R1', 'Vedd fel ugyanazt a hálózatot R3 felé is', ['/ip route add dst-address=192.168.{B}.0/24 gateway=10.0.13.2'],
      'Ugyanaz a cél, ugyanaz a distance: mindkét út aktív. Ez az ECMP.', ST('R1', LANB + '/24', '10.0.13.2'), 'Ugyanaz a parancs a másik átjáróval.'),
    L('R4', 'R4-en két alapértelmezett útvonal kell', ['/ip route add dst-address=0.0.0.0/0 gateway=10.0.24.1', '/ip route add dst-address=0.0.0.0/0 gateway=10.0.34.1'],
      'A visszaút is két ágon halad.', [ST('R4', '0.0.0.0/0', '10.0.24.1'), ST('R4', '0.0.0.0/0', '10.0.34.1')], 'Két /ip route add sor'),
    L('R1', 'Nézd meg a routing táblát', ['/ip route print'], 'Mindkét sor A (aktív) és + (ECMP) jelzőt kapott.', P('R1', '/ip route print'), '/ip route print'),
    ping('Pingeld PC2-t', 'A rajzon látszik: a csomagok hol fent, hol lent mennek. (A valódi RouterOS kapcsolatonként oszt el, a szimulátor csomagonként.)'),
    VISSZA,
    L('PC1', 'Nézd meg az utat is', ['tracert 192.168.{B}.10'], 'Az ugrások hol R2, hol R3 címét mutatják.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
    L('R1', 'Próbaüzem: kapcsold le R1-en az R2 felé menő portot', ['/interface disable ether2'],
      'R1 a kiesett utat inaktívvá teszi. R4 viszont nem veszi észre a hibát.', P('R1', '/interface disable'), '/interface disable ether2'),
    ping('Pingeld újra PC2-t, és figyeld az eredményt', 'A válaszok egy része elvész: R4 még R2 felé is küld. Az ECMP sem figyeli a távoli hibát.'),
    L('R1', 'Kapcsold vissza a portot', ['/interface enable ether2'], 'Az útvonal magától visszakerül.', P('R1', '/interface enable'), '/interface enable ether2'),
    L('R1', 'Ellenőrizd, hogy újra két út van', ['/ip route print'], 'Ismét két aktív sor látszik.', P('R1', '/ip route print'), '/ip route print'),
    L('PC1', 'Végső próba: nézd meg újra az utat', ['tracert 192.168.{B}.10'], 'Minden ugrás válaszol.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
  ];
  var LEIRAS = [
    'R1 és R4 között két egyforma út van: R2-n és R3-on át. A két középső router útvonalai már készen vannak.',
    'Állíts be R1-en és R4-en egyszerre mindkét utat (ECMP), nézd meg, hogyan oszlik el a forgalom, és mi történik, ha az egyik ág kiesik.',
  ];
  var CELOK = [
    G(ST('R1', LANB + '/24', '10.0.12.2'), 'R1: útvonal R2 felé'),
    G(ST('R1', LANB + '/24', '10.0.13.2'), 'R1: útvonal R3 felé'),
    G(ST('R4', '0.0.0.0/0', '10.0.24.1'), 'R4: alapértelmezett útvonal R2 felé'),
    G(ST('R4', '0.0.0.0/0', '10.0.34.1'), 'R4: alapértelmezett útvonal R3 felé'),
    { tipus: 'ping', honnan: 'PC1', ip: '192.168.{B}.10', vart: true, db: 2, meleg: 3, szoveg: 'PC1 minden pingje eléri PC2-t' },
  ];
  var f = {
    azon: 'statikus-2', tipus: 'Statikus routing', cim: 'Két egyenlő út egyszerre (ECMP)', szint: 'közepes', valtozok: VALTOZOK, cimterv: CIMTERV,
    magyarazat: [
      { cim: 'Mikor jön létre?', szoveg: [
        'Ugyanarra a hálózatra, ugyanazzal a maszkkal két statikus útvonalat veszel fel, más-más következő ugrással.',
        'A routing táblában egy hálózat alatt két „via” sor (MikroTiken két aktív, + jelű sor) látszik.',
      ] },
      { cim: 'Mire jó, és mire nem?', szoveg: [[
        'Jó: mindkét linket kihasználja, és ha a saját portod leáll, a másik út marad.',
        'Nem jó: a távolabbi hibát nem veszi észre, oda figyelés (IP SLA, check-gateway) kell.',
      ]] },
      { cim: 'Mi az ECMP?', szoveg: [
        'Equal Cost Multi-Path: ha ugyanarra a hálózatra több útvonalnak egyforma az AD-ja, a router mindegyiket használja.',
        'A szimulátor csomagonként váltogat. A valódi eszközök általában folyamonként (cím, port alapján) osztanak el, ezért egy ping mindig ugyanazon az ágon megy.',
      ] },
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
  function jut(cel, gw) { return 'set routing-options static route ' + cel + ' next-hop ' + gw; }
  function jkozep(a, b, na, nb) { return [jip('ge-0/0/0', a + '/30'), jip('ge-0/0/1', b + '/30'), jut(LANA + '/24', na), jut(LANB + '/24', nb)]; }
  var JN_KI = {
    R1: { parancsok: [jip('ge-0/0/0', '192.168.{A}.1/24'), jip('ge-0/0/1', '10.0.12.1/30'), jip('ge-0/0/2', '10.0.13.1/30')] },
    R2: { parancsok: jkozep('10.0.12.2', '10.0.24.1', '10.0.12.1', '10.0.24.2') },
    R3: { parancsok: jkozep('10.0.13.2', '10.0.34.1', '10.0.13.1', '10.0.34.2') },
    R4: { parancsok: [jip('ge-0/0/0', '192.168.{B}.1/24'), jip('ge-0/0/1', '10.0.24.2/30'), jip('ge-0/0/2', '10.0.34.2/30')] },
    PC1: PC.PC1, PC2: PC.PC2,
  };
  var LB = LANB + '/24';
  var JN = [
    C('R1', 'Vedd fel a PC2 hálózatát R2 felé', [jut(LB, '10.0.12.2')],
      'Ez az első út.', ST('R1', LB, '10.0.12.2', { ad: 5 }), 'set routing-options static route <hálózat/hossz> next-hop 10.0.12.2'),
    C('R1', 'Vedd fel ugyanazt a hálózatot R3 felé is', [jut(LB, '10.0.13.2')],
      'Ugyanarra az útvonalra egy második next-hop kerül, azonos preferenciával: ez az ECMP.', ST('R1', LB, '10.0.13.2', { ad: 5 }), 'Ugyanaz a sor a másik következő ugrással.'),
    C('R4', 'R4-en két alapértelmezett útvonal kell: R2 és R3 felé', [jut('0.0.0.0/0', '10.0.24.1'), jut('0.0.0.0/0', '10.0.34.1')],
      'A visszaút is két ágon halad.', [ST('R4', '0.0.0.0/0', '10.0.24.1', { ad: 5 }), ST('R4', '0.0.0.0/0', '10.0.34.1', { ad: 5 })], 'Két next-hop ugyanarra a 0.0.0.0/0 útvonalra'),
    L('R1', 'Nézd meg a routing táblát', ['show route'],
      'A 192.168.{B}.0/24 alatt két „to” sor áll.', P('R1', 'show route'), 'show route'),
    ping('Pingeld PC2-t', 'A rajzon látszik: a csomagok hol fent, hol lent mennek. Az első pingek elveszhetnek az ARP miatt: ilyenkor futtasd újra.'),
    VISSZA,
    L('PC1', 'Nézd meg az utat is', ['tracert 192.168.{B}.10'], 'Az ugrások hol R2, hol R3 címét mutatják.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
    L('R1', 'Próbaüzem: kapcsold le R1-en az R2 felé menő portot', ['configure', 'set interfaces ge-0/0/1 disable', 'commit'],
      'R1 a kiesett utat azonnal törli a táblából. R4 viszont nem veszi észre a hibát.', P('R1', 'commit'), 'set interfaces ge-0/0/1 disable, majd commit'),
    ping('Pingeld újra PC2-t, és figyeld az eredményt', 'A válaszok egy része elvész: R4 minden második választ még R2 felé küldi. Az ECMP sem figyeli a távoli hibát (lásd: 1. feladat).'),
    C('R1', 'Kapcsold vissza a portot', ['delete interfaces ge-0/0/1 disable'], 'Az útvonal magától visszakerül a táblába.', P('R1', 'commit and-quit'), 'delete interfaces ge-0/0/1 disable, majd commit'),
    L('R1', 'Ellenőrizd, hogy újra két út van', ['show route'], 'Ismét két „to” sor látszik.', P('R1', 'show route'), 'show route'),
    L('PC1', 'Végső próba: nézd meg újra az utat', ['tracert 192.168.{B}.10'], 'Minden ugrás válaszol.', P('PC1', 'tracert 192.168.{B}.10'), 'tracert <cím>'),
  ];
  var JN_CELOK = [
    G(ST('R1', LB, '10.0.12.2', { ad: 5 }), 'R1: útvonal R2 felé'),
    G(ST('R1', LB, '10.0.13.2', { ad: 5 }), 'R1: útvonal R3 felé'),
    G(ST('R4', '0.0.0.0/0', '10.0.24.1', { ad: 5 }), 'R4: alapértelmezett útvonal R2 felé'),
    G(ST('R4', '0.0.0.0/0', '10.0.34.1', { ad: 5 }), 'R4: alapértelmezett útvonal R3 felé'),
    CELOK[CELOK.length - 1],
  ];
  f.gyartok.juniper = valtozat(JN, {
    leiras: LEIRAS, topologia: topologia(JP), kiindulo: JN_KI, celok: JN_CELOK,
    magyarazat: [
    { cim: 'Junos röviden', szoveg: [
      'A `configure` paranccsal lépsz a konfigurációs módba. A `set` és `delete` sorok egy jelölt konfigurációt írnak: csak a `commit` után lépnek életbe (`commit and-quit`: érvényesít és kilép).',
      'Hasznos: `show route`, `show interfaces terse`, `show configuration`.',
    ] },
      { cim: 'ECMP Junosban', szoveg: [
        'Ha egy útvonalnak két `next-hop` értéke van azonos preferenciával, a router mindkettőt használhatja.',
        'A valódi Junos a továbbítótáblába alapból csak egy utat tesz be; a terheléselosztáshoz külön házirend kell (`load-balance`). A szimulátor enélkül is váltogat.',
      ] },
      { cim: 'Mire jó, és mire nem?', szoveg: ['Kihasználja mindkét linket, és ha a saját portod leáll, a másik út marad. A távolabbi hibát nem veszi észre, ahhoz figyelés kell.'] },
    ],
  });

  g.HaloszimFeladatok = g.HaloszimFeladatok || [];
  g.HaloszimFeladatok.push(f);
})(typeof window !== 'undefined' ? window : globalThis);
