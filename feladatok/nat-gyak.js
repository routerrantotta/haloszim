/*
 * Haloszim feladat: NAT összefoglaló (nat-gyak) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1, PC2, WEB – SW1 – R1 – ISP – NET. Véletlen változatban a két PC címe változik.
 */
(function (g) {
  var NET = '192.0.2.80';
  var WEB = '192.168.10.10';

  var VALTOZOK = { I: { tipus: 'szam', alap: 5, min: 20, max: 99 }, V: { tipus: 'szam', alap: 15, min: 100, max: 199 } };

  var CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.10.{I}/24', atjaro: '192.168.10.1', hova: 'belső hálózat' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.10.{V}/24', atjaro: '192.168.10.1', hova: 'belső hálózat' },
    { eszkoz: 'WEB', interfesz: 'Fa0', ip: WEB + '/24', atjaro: '192.168.10.1', hova: 'belső szerver (TCP 80, 22)' },
    { eszkoz: 'NET', interfesz: 'Fa0', ip: NET + '/24', atjaro: '192.0.2.1', hova: 'internet – külső szerver' },
  ];

  function topologia(wan, lan) {
    return {
      meret: { szel: 900, mag: 575 },
      eszkozok: [
        { nev: 'NET', tipus: 'pc', modell: 'szerver', x: 700, y: 20 },
        { nev: 'ISP', tipus: 'router', gyarto: 'cisco', x: 412, y: 55, felirat: 'balra' },
        { nev: 'R1', tipus: 'router', x: 412, y: 200, felirat: 'balra' },
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 294, y: 300 },
        { nev: 'PC1', tipus: 'pc', x: 180, y: 430 },
        { nev: 'PC2', tipus: 'pc', x: 410, y: 430 },
        { nev: 'WEB', tipus: 'pc', modell: 'szerver', x: 640, y: 430 },
      ],
      kabelek: [
        ['ISP', 'GigabitEthernet0/0/0', 'NET', 'FastEthernet0'],
        ['R1', wan, 'ISP', 'GigabitEthernet0/0/1'],
        ['R1', lan, 'SW1', 'GigabitEthernet0/1'],
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/24', 'WEB', 'FastEthernet0'],
      ],
      feliratok: [
        { x: 820, y: 150, szoveg: 'internet\n192.0.2.0/24', halvany: true },
        { x: 480, y: 150, igazit: 'start', szoveg: '203.0.113.0/30\nR1 = .1' },
        { x: 620, y: 220, igazit: 'start', szoveg: 'nyilvános blokk R1-nek:\n198.51.100.0/29', halvany: true },
        { x: 450, y: 550, szoveg: 'belső hálózat – 192.168.10.0/24', halvany: true },
      ],
    };
  }

  /** A gépek és a szolgáltató (az ISP nem ismeri a belső, privát címeket!). */
  function kiindulo(r1) {
    return {
      R1: r1,
      ISP: {
        portok: {
          'GigabitEthernet0/0/0': { ip: '192.0.2.1', maszk: '255.255.255.0', leiras: 'internet' },
          'GigabitEthernet0/0/1': { ip: '203.0.113.2', maszk: '255.255.255.252', leiras: 'ugyfel: R1' },
        },
        statikus: [{ halozat: '198.51.100.0', maszk: '255.255.255.248', kovetkezo: '203.0.113.1' }],
      },
      NET: { ip: NET, maszk: '255.255.255.0', atjaro: '192.0.2.1', szolgaltatasok: [{ proto: 'tcp', port: 80, nev: 'HTTP' }] },
      WEB: { ip: WEB, maszk: '255.255.255.0', atjaro: '192.168.10.1', szolgaltatasok: [{ proto: 'tcp', port: 80, nev: 'HTTP' }, { proto: 'tcp', port: 22, nev: 'SSH' }] },
      PC1: { ip: '192.168.10.{I}', maszk: '255.255.255.0', atjaro: '192.168.10.1' },
      PC2: { ip: '192.168.10.{V}', maszk: '255.255.255.0', atjaro: '192.168.10.1' },
    };
  }

  function ciscoR1(extra) {
    var k = {
      portok: {
        'GigabitEthernet0/0/0': { ip: '192.168.10.1', maszk: '255.255.255.0', leiras: 'BELSO' },
        'GigabitEthernet0/0/1': { ip: '203.0.113.1', maszk: '255.255.255.252', leiras: 'ISP' },
      },
      statikus: [{ halozat: '0.0.0.0', maszk: '0.0.0.0', kovetkezo: '203.0.113.2' }],
    };
    if (extra) k.parancsok = extra;
    return k;
  }

  function mtR1(extra) {
    return {
      parancsok: ['/ip address add address=203.0.113.1/30 interface=ether1', '/ip address add address=192.168.10.1/24 interface=ether2',
        '/ip route add dst-address=0.0.0.0/0 gateway=203.0.113.2'].concat(extra || []),
    };
  }

  /** Egy lépés: feladat-szöveg (cel), bemutató (szoveg, miert), parancsok (be), kész-feltétel, tipp. */
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  /** „Ez a parancs volt az utolsó” feltétel. */
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function N(forras, cel, tobbi) {
    var c = { tipus: 'nat', eszkoz: 'R1', forras: forras, cel: cel };
    for (var k in tobbi) c[k] = tobbi[k];
    return c;
  }
  function T(honnan, ip, port, vart, szoveg) { return { tipus: 'tcp', honnan: honnan, ip: ip, port: port, vart: vart, szoveg: szoveg }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function O(port, oldal) { return { tipus: 'nat-oldal', eszkoz: 'R1', port: port, oldal: oldal }; }

  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'A próbák valódi forgalommal vizsgálják a címfordítást.', kesz: { tipus: 'ellenorzes' } };

  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  function regisztral(alap, cisco, mikrotik) {
    var f = { tipus: 'NAT és PAT', valtozok: VALTOZOK, cimterv: CIMTERV };
    [alap, cisco].forEach(function (o) { for (var k in o) f[k] = o[k]; });
    f.gyartok = { mikrotik: mikrotik };
    (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
  }

  var PUB = '203.0.113.1';

  var CISCO = [
    L('R1', 'Állítsd be a PAT-ot: a belső hálózat a külső interfész címével jusson ki',
      ['enable', 'configure terminal', 'interface g0/0/0', 'ip nat inside', 'interface g0/0/1', 'ip nat outside', 'exit',
        'access-list 1 permit 192.168.10.0 0.0.0.255', 'ip nat inside source list 1 interface g0/0/1 overload'],
      'Egyetlen nyilvános címmel az egész hálózat kijut.', N('192.168.10.{I}', NET, { src: PUB, mod: 'pat' }), 'inside, outside, ACL, overload'),
    L('R1', 'Tedd közzé a webszervert a 203.0.113.1 cím 80-as portján', ['ip nat inside source static tcp 192.168.10.10 80 203.0.113.1 80'],
      'Port-továbbítás a router saját külső címén.', N(NET, PUB, { port: 80, dst: WEB, dport: 80 }), 'ip nat inside source static tcp …'),
    L('R1', 'Védd a külső oldalt egy KINTROL nevű ACL-lel: csak a web, a belülről indított kapcsolatok válaszai és a ping-válasz jöhet be',
      ['ip access-list extended KINTROL', 'permit tcp any host 203.0.113.1 eq 80', 'permit tcp any host 203.0.113.1 established',
        'permit icmp any host 203.0.113.1 echo-reply', 'deny ip any any log', 'interface g0/0/1', 'ip access-group KINTROL in'],
      'A bejövő ACL a NAT ELŐTT fut, ezért a nyilvános címet (203.0.113.1) kell benne megadni, nem a szerver belső címét!',
      [{ tipus: 'acl-interfesz', eszkoz: 'R1', port: 'GigabitEthernet0/0/1', irany: 'in', nev: 'KINTROL' },
        { tipus: 'szures', eszkoz: 'R1', forras: NET, cel: PUB, proto: 'tcp', port: 80, vart: true },
        { tipus: 'szures', eszkoz: 'R1', forras: NET, cel: PUB, proto: 'tcp', port: 23, vart: false }], 'Melyik címet látja a router a fordítás előtt?'),
    L('NET', 'Ellenőrizd kívülről a webet', ['telnet 203.0.113.1 80'], 'Átmegy az ACL-en, majd a NAT a szerverre irányítja.', P('NET', 'telnet 203.0.113.1 80'), 'telnet'),
    L('NET', 'Próbáld meg kívülről a router telnetjét', ['telnet 203.0.113.1 23'], 'Az ACL tiltja.', P('NET', 'telnet 203.0.113.1 23'), 'A 23-as port a telnet.'),
    L('R1', 'Nézd meg az ACL találatszámlálóit', ['end', 'show access-lists'], 'Látszik, melyik sor hány csomagot fogott meg.', P('R1', 'show access-lists'), 'show access-lists'),
    L('PC1', 'Hairpin-próba: belülről a NYILVÁNOS címen nyisd meg a saját webszervert', ['telnet 203.0.113.1 80'],
      'Nem megy: az inside/outside alapú NAT nem fordítja a belülről a saját külső címre küldött forgalmat. Cisco-n ilyenkor a belső címet (vagy belső DNS-t) használjuk; MikroTiken hairpin NAT-szabállyal megoldható.',
      P('PC1', 'telnet 203.0.113.1 80'), 'Belülről a külső címre.'),
  ];

  var MT = [
    L('R1', 'Állítsd be a PAT-ot a külső interfészen', ['/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade'],
      'Egyetlen nyilvános címmel az egész hálózat kijut.', N('192.168.10.{I}', NET, { src: PUB, mod: 'pat' }), 'masquerade'),
    L('R1', 'Tedd közzé a webszervert a 203.0.113.1 cím 80-as portján (interfész-feltétel nélkül)',
      ['/ip firewall nat add chain=dstnat dst-address=203.0.113.1 protocol=tcp dst-port=80 action=dst-nat to-addresses=192.168.10.10'],
      'Az in-interface szándékosan hiányzik: így a szabály a belülről jövő kérésekre is illik (hairpinhez kell).',
      N(NET, PUB, { port: 80, dst: WEB, dport: 80 }), 'dstnat + dst-port'),
    L('R1', 'Védd a hálózatot: kívülről csak a válaszok és a továbbított (dstnat) kapcsolatok jöhetnek; a router maga legyen zárt',
      ['/ip firewall filter add chain=forward connection-state=established,related action=accept',
        '/ip firewall filter add chain=forward in-interface=ether1 connection-nat-state=dstnat action=accept',
        '/ip firewall filter add chain=forward in-interface=ether1 action=drop',
        '/ip firewall filter add chain=input connection-state=established,related action=accept',
        '/ip firewall filter add chain=input in-interface=ether1 action=drop'],
      'MikroTiken a filter a dstnat UTÁN fut, ezért a belső címet látja. A connection-nat-state=dstnat pont a közzétett kapcsolatokat engedi.',
      [{ tipus: 'szures', eszkoz: 'R1', forras: NET, cel: PUB, proto: 'tcp', port: 23, vart: false }], 'forward és input lánc, a végén drop az ether1 felől.'),
    L('NET', 'Ellenőrizd kívülről a webet', ['telnet 203.0.113.1 80'], 'Működik.', P('NET', 'telnet 203.0.113.1 80'), 'telnet'),
    L('PC1', 'Hairpin-próba: belülről a NYILVÁNOS címen nyisd meg a webszervert', ['telnet 203.0.113.1 80'],
      'Nem megy: a szerver ugyanabban a hálózatban van, ezért a választ közvetlenül PC1-nek küldi a saját címével. PC1 nem tőle várta, és eldobja.',
      P('PC1', 'telnet 203.0.113.1 80'), 'Belülről a külső címre.'),
    L('R1', 'Hairpin NAT: a belső hálózatból a szerver felé menő webforgalom forrását is fordítsd a router címére',
      ['/ip firewall nat add chain=srcnat src-address=192.168.10.0/24 dst-address=192.168.10.10 protocol=tcp dst-port=80 out-interface=ether2 action=masquerade'],
      'Így a szerver a routernek válaszol, az pedig mindkét címet visszaírja.',
      N('192.168.10.{V}', PUB, { port: 80, src: '192.168.10.1', dst: WEB }), 'srcnat, out-interface a belső port.'),
    L('PC2', 'Próbáld ki PC2-ről ugyanezt', ['telnet 203.0.113.1 80'], 'Most működik.', P('PC2', 'telnet 203.0.113.1 80'), 'telnet'),
    L('R1', 'Nézd meg a kapcsolatot részletesen', ['/ip firewall connection print detail'],
      'A kapcsolat egyszerre srcnat és dstnat: mindkét cím átíródott.', P('R1', '/ip firewall connection print'), 'print detail'),
  ];

  var kozosCelok = [
    G(N(NET, PUB, { port: 80, dst: WEB, dport: 80 }), 'A 80-as port a webszerverre van továbbítva'),
    T('NET', PUB, 80, true, 'Az internetről a web elérhető'),
    T('PC1', NET, 80, true, 'A belső gép eléri az internetet'),
    T('NET', PUB, 23, false, 'Ellenpróba: kívülről a router telnetje nem érhető el'),
    { tipus: 'ping', honnan: 'PC2', ip: NET, vart: true, szoveg: 'A ping is működik kifelé' },
  ];

  var MAGYARAZAT = [
    'NAT és tűzfal sorrendje. Cisco: a bejövő ACL a fordítás előtt (nyilvános címet lát), a kimenő ACL a fordítás után fut.',
    'MikroTik: dstnat → útkeresés → filter → srcnat, ezért a filter a belső címeket látja.',
    'Hairpin NAT: belső gép a nyilvános címen éri el a belső szervert. A forrást is fordítani kell, különben a válasz kikerüli a routert.',
  ];

  regisztral(
    { azon: 'nat-gyak', cim: 'NAT összefoglaló: PAT, közzétett web, tűzfal, hairpin', szint: 'haladó',
      leiras: ['R1 még nincs beállítva. A belső gépek jussanak ki az internetre, a webszervert tedd elérhetővé a router nyilvános címén, és védd a hálózatot kívülről.',
        'Végül vizsgáld meg, elérik-e a belső gépek a webet a nyilvános címen.'],
      magyarazat: MAGYARAZAT },
    valtozat(CISCO, { topologia: topologia('GigabitEthernet0/0/1', 'GigabitEthernet0/0/0'), kiindulo: kiindulo(ciscoR1()), celok: kozosCelok }),
    valtozat(MT, { topologia: topologia('ether1', 'ether2'), kiindulo: kiindulo(mtR1()),
      celok: kozosCelok.concat([T('PC1', PUB, 80, true, 'Hairpin: belülről a nyilvános címen is elérhető a web')]) })
  );
})(typeof window !== 'undefined' ? window : globalThis);
