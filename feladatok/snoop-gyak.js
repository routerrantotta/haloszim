/*
 * Haloszim feladat: DHCP snooping és DAI hibakeresés (snoop-gyak) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1, PC2, TAMADO, SRV – SW1 – R1.
 */
(function (g) {
  var M = '255.255.255.0';
  var NET = '192.168.{V}.0';
  var GW = '192.168.{V}.1';
  var SRV = '192.168.{V}.5';
  var ATT = '192.168.{V}.66';
  var PC1IP = '192.168.{V}.101';
  var PC2IP = '192.168.{V}.102';
  var MAC1 = '020000000a01';
  var MAC2 = '020000000a02';
  var MACT = '020000000a66';
  var MACS = '020000000a05';
  var VALTOZOK = { V: { tipus: 'szam', alap: 10, min: 2, max: 90 } };
  var FELH = ['FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/3', 'FastEthernet0/4'];

  function cimterv(mt) {
    var p = mt ? ['ether1', 'ether24', 'ether2', 'ether3', 'ether4', 'ether5'] : ['G0/0/0', 'Gi0/1', 'Fa0/1', 'Fa0/2', 'Fa0/3', 'Fa0/4'];
    return [
      { eszkoz: 'R1', interfesz: p[0], ip: GW + '/24', hova: 'átjáró és DHCP-szerver – SW1 ' + p[1] },
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: 'DHCP (' + PC1IP + ')', hova: 'SW1 ' + p[2] },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: 'DHCP (' + PC2IP + ')', hova: 'SW1 ' + p[3] },
      { eszkoz: 'TAMADO', interfesz: 'Fa0', ip: ATT + ' (kézi)', hova: 'SW1 ' + p[4] },
      { eszkoz: 'SRV', interfesz: 'Fa0', ip: SRV + ' (kézi)', hova: 'SW1 ' + p[5] },
    ];
  }

  function topologia(mt) {
    var sw = mt ? ['ether24', 'ether2', 'ether3', 'ether4', 'ether5']
      : ['GigabitEthernet0/1', 'FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/3', 'FastEthernet0/4'];
    return {
      meret: { szel: 800, mag: 470 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 400, y: 70, felirat: 'balra' },
        { nev: 'SW1', tipus: 'switch', x: 400, y: 220 },
        { nev: 'PC1', tipus: 'pc', x: 130, y: 370 },
        { nev: 'PC2', tipus: 'pc', x: 300, y: 370 },
        { nev: 'TAMADO', tipus: 'pc', x: 500, y: 370 },
        { nev: 'SRV', tipus: 'pc', x: 680, y: 370 },
      ],
      kabelek: [
        ['R1', mt ? 'ether1' : 'GigabitEthernet0/0/0', 'SW1', sw[0]],
        ['SW1', sw[1], 'PC1', 'FastEthernet0'],
        ['SW1', sw[2], 'PC2', 'FastEthernet0'],
        ['SW1', sw[3], 'TAMADO', 'FastEthernet0'],
        ['SW1', sw[4], 'SRV', 'FastEthernet0'],
      ],
    };
  }

  var R1CISCO = ['ip dhcp excluded-address 192.168.{V}.1 192.168.{V}.100', 'ip dhcp pool LAN', 'network ' + NET + ' ' + M, 'default-router ' + GW, 'exit',
    'interface g0/0/0', 'ip address ' + GW + ' ' + M, 'no shutdown', 'exit'];
  var R1MT = ['/ip address add address=' + GW + '/24 interface=ether1',
    '/ip pool add name=pool-lan ranges=192.168.{V}.100-192.168.{V}.199',
    '/ip dhcp-server network add address=' + NET + '/24 gateway=' + GW,
    '/ip dhcp-server add name=dhcp-lan interface=ether1 address-pool=pool-lan',
    '/ip dhcp-server lease add address=' + PC1IP + ' mac-address=02:00:00:00:0A:01 server=dhcp-lan',
    '/ip dhcp-server lease add address=' + PC2IP + ' mac-address=02:00:00:00:0A:02 server=dhcp-lan'];
  var SWVLAN = ['vlan {V}', 'exit', 'interface range fa0/1 - 4', 'switchport mode access', 'switchport access vlan {V}', 'exit',
    'interface g0/1', 'switchport mode access', 'switchport access vlan {V}', 'exit'];

  /** pc: a PC-k DHCP-módja (true: még nem kért, 'ker': betöltéskor kér). */
  function kiindulo(r1, sw, dhcp, hamis) {
    var k = {
      R1: r1,
      PC1: { dhcp: dhcp, mac: MAC1 },
      PC2: { dhcp: dhcp, mac: MAC2 },
      TAMADO: { ip: ATT, maszk: M, atjaro: GW, mac: MACT },
      SRV: { ip: SRV, maszk: M, atjaro: GW, mac: MACS },
    };
    if (hamis) k.TAMADO.hamisDhcp = true;
    if (sw) k.SW1 = sw;
    return k;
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
  function KL(pc) { return { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, atjaro: GW }; }
  function PING(pc) { return { tipus: 'ping', honnan: pc, ip: GW, vart: true, db: 2 }; }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés megnézi a beállításokat, és valódi próbát is küld a hálózaton.', kesz: { tipus: 'ellenorzes' } };

  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  var SW = 'SW1';
  var SWHIBAS = SWVLAN.concat(['ip dhcp snooping', 'ip dhcp snooping vlan {V}', 'interface g0/2', 'ip dhcp snooping trust', 'exit',
    'interface g0/1', 'ip arp inspection trust', 'exit', 'arp access-list SRV-ACL', 'permit ip host ' + SRV + ' mac host 0200.0000.0a50', 'exit',
    'ip arp inspection vlan {V}', 'ip arp inspection filter SRV-ACL vlan {V}']);
  var TRUST = { tipus: 'trust', eszkoz: SW, port: 'GigabitEthernet0/1', nem: FELH.concat(['GigabitEthernet0/2']) };
  var ACL = { tipus: 'dai-acl', eszkoz: SW, vlan: '{V}', ip: SRV, pc: 'SRV' };
  var PINGP = 'ping ' + GW;

  var CISCO = [
    L('PC1', 'Próbáld ki a hibát: PC1 kérjen címet', ['ipconfig /renew'], 'Nem kap címet (169.254.x.x).', P('PC1', 'ipconfig /renew'), 'ipconfig /renew'),
    L('SW1', 'Nézd meg a snooping beállításait', ['enable', 'show ip dhcp snooping'],
      'Két dolog gyanús: melyik port a megbízható, és az Option 82 be van kapcsolva.', P(SW, 'show ip dhcp snooping'), 'show ip dhcp snooping'),
    L('SW1', 'Javítsd a megbízható portot: a router a Gi0/1-en van', ['configure terminal', 'interface g0/1', 'ip dhcp snooping trust', 'interface g0/2', 'no ip dhcp snooping trust'],
      'Rossz porton volt a trust, ezért a kérés el sem jutott a routerig.', TRUST, 'ip dhcp snooping trust a jó porton, no … a rosszon'),
    L('SW1', 'Kapcsold ki az Option 82 beszúrását', ['exit', 'no ip dhcp snooping information option'],
      'A Cisco router az Option 82-es, relay-cím nélküli kérést eldobja.', { tipus: 'opt82', eszkoz: SW }, 'no ip dhcp snooping information option'),
    L('PC1', 'PC1 kérjen címet', ['ipconfig /renew'], 'Most megkapja, és az igazi átjárót.', KL('PC1'), 'ipconfig /renew'),
    L('PC2', 'PC2 is kérjen címet', ['ipconfig /renew'], 'Bekerül a kötéstáblába, így a DAI is átengedi.', KL('PC2'), 'ipconfig /renew'),
    L('SRV', 'A szerver eléri az átjárót?', [PINGP], 'Nem: az ARP inspection eldobja az ARP-jét.', P('SRV', PINGP), 'ping <átjáró>'),
    L('SW1', 'Nézd meg az ARP ACL-t', ['end', 'show arp access-list'],
      'Hasonlítsd össze a MAC-címet a szerver valódi címével (0200.0000.0a05).', P(SW, 'show arp access-list'), 'show arp access-list'),
    L('SW1', 'Javítsd a listát', ['configure terminal', 'arp access-list SRV-ACL', 'no permit ip host ' + SRV + ' mac host 0200.0000.0a50', 'permit ip host ' + SRV + ' mac host 0200.0000.0a05'],
      'Egyetlen elírt karakter is elég ahhoz, hogy a gép kimaradjon.', ACL, 'arp access-list SRV-ACL, no permit …, majd a jó permit sor'),
    L('SRV', 'A szerveren ürítsd az ARP-táblát', ['arp -d'], 'Hogy tiszta lappal próbáld újra.', P('SRV', 'arp -d'), 'arp -d'),
    L('SRV', 'Próbáld újra a pinget', [PINGP], 'Most már megy.', P('SRV', PINGP), 'ping <átjáró>'),
  ];

  var MTHIBAS = ['/interface bridge set bridge dhcp-snooping=yes', '/interface bridge port set [find interface=ether4] trusted=yes'];
  var MTR1 = R1MT.concat(['/ip arp add address=' + SRV + ' mac-address=02:00:00:00:0A:50 interface=ether1', '/interface ethernet set ether1 arp=reply-only']);
  var MTTRUST = { tipus: 'mt-trusted', eszkoz: SW, port: 'ether24', nem: ['ether2', 'ether3', 'ether4', 'ether5'] };
  var MTADD = { tipus: 'mt-add-arp', eszkoz: 'R1', nev: 'dhcp-lan' };
  var MTSTAT = { tipus: 'mt-statikus-arp', eszkoz: 'R1', ip: SRV, pc: 'SRV' };
  var MT = [
    L('PC1', 'Próbáld ki a hibát: PC1 kérjen címet', ['ipconfig /renew'], 'Kap címet, de az átjárója a 192.168.{V}.66: a támadó!', P('PC1', 'ipconfig /renew'), 'ipconfig /renew, majd nézd az átjárót.'),
    L('SW1', 'Melyik port trusted?', ['/interface bridge port print detail'], 'Az ether4 (a támadó portja) a trusted, az ether24 (router) nem.', P(SW, '/interface bridge port print'), '/interface bridge port print detail'),
    L('SW1', 'Javítsd: az ether24 legyen trusted, az ether4 ne', ['/interface bridge port set [find interface=ether24] trusted=yes', '/interface bridge port set [find interface=ether4] trusted=no'],
      'A hamis szerver válaszai ezentúl eldobódnak.', MTTRUST, '/interface bridge port set [find interface=…] trusted=yes|no'),
    L('R1', 'Az ether1 reply-only, de a DHCP-szerver nem tölti az ARP-táblát. Pótold', ['/ip dhcp-server set dhcp-lan add-arp=yes'],
      'add-arp nélkül a router a DHCP-s gépeknek sem felel.', MTADD, '/ip dhcp-server set dhcp-lan add-arp=yes'),
    L('PC1', 'PC1 kérjen címet', ['ipconfig /renew'], 'Most az igazi szervertől.', KL('PC1'), 'ipconfig /renew'),
    L('PC2', 'PC2 is kérjen címet', ['ipconfig /renew'], 'Ő is bekerül az ARP-táblába.', KL('PC2'), 'ipconfig /renew'),
    L('SRV', 'A szerver eléri az átjárót?', [PINGP], 'Nem megy.', P('SRV', PINGP), 'ping <átjáró>'),
    L('R1', 'Nézd meg az ARP-táblát', ['/ip arp print'], 'A szerver statikus sorában a MAC-cím el van írva (…0A:50 a 0A:05 helyett).', P('R1', '/ip arp print'), '/ip arp print'),
    L('R1', 'Javítsd a statikus sort', ['/ip arp set [find address=' + SRV + '] mac-address=02:00:00:00:0A:05'],
      'reply-only mellett a router csak a pontos IP–MAC párnak felel.', MTSTAT, '/ip arp set [find address=…] mac-address=…'),
    L('SRV', 'A szerveren ürítsd az ARP-táblát', ['arp -d'], 'Hogy tiszta lappal próbáld újra.', P('SRV', 'arp -d'), 'arp -d'),
    L('SRV', 'Próbáld újra a pinget', [PINGP], 'Most már megy.', P('SRV', PINGP), 'ping <átjáró>'),
  ];

  var LEIRAS = [
    'Egy kolléga bekapcsolta a DHCP snoopingot és az ARP inspectiont, azóta a gépek nem kapnak címet, és a szerver (SRV, MAC-címe 0200.0000.0a05, címe 192.168.{V}.5) sem elérhető.',
    'Az elvárás: a védelem maradjon bekapcsolva, csak a router felé néző port legyen megbízható, PC1 és PC2 kapjon címet, és az SRV érje el az átjárót.',
  ];
  var LEIRAS_MT = [
    'Egy kolléga bevezette a DHCP snoopingot és a reply-only ARP-t, azóta a gépek rossz átjárót kapnak, és a szerver (SRV, MAC-címe 02:00:00:00:0A:05, címe 192.168.{V}.5) sem elérhető.',
    'Az elvárás: a védelem maradjon bekapcsolva, csak az ether24 legyen trusted, PC1 és PC2 kapjon jó címet, és mindenki érje el az átjárót.',
  ];
  var KIND_CISCO = kiindulo({ parancsok: R1CISCO }, { parancsok: SWHIBAS }, true, true);
  var KIND_MT = kiindulo({ parancsok: MTR1 }, { parancsok: MTHIBAS }, true, true);
  var CELOK_CISCO = [
    G({ tipus: 'snooping', eszkoz: SW, vlan: '{V}' }, 'SW1: a DHCP snooping bekapcsolva maradt'),
    G({ tipus: 'dai-be', eszkoz: SW, vlan: '{V}' }, 'SW1: az ARP inspection bekapcsolva maradt'),
    G(TRUST, 'SW1: csak a router felé néző port megbízható'),
    G({ tipus: 'opt82', eszkoz: SW }, 'SW1: nem szúr be Option 82-t'),
    G(ACL, 'SW1: az ARP ACL-ben a szerver jó címe van'),
    G(KL('PC1'), 'PC1 az igazi szervertől kapott címet'),
    G(KL('PC2'), 'PC2 az igazi szervertől kapott címet'),
    G(PING('PC1'), 'PC1 eléri az átjárót'),
    G(PING('SRV'), 'SRV eléri az átjárót'),
  ];
  var CELOK_MT = [
    G({ tipus: 'mt-snooping', eszkoz: SW }, 'SW1: a DHCP snooping bekapcsolva maradt'),
    G(MTTRUST, 'SW1: csak az ether24 trusted'),
    G({ tipus: 'mt-arp-mod', eszkoz: 'R1', interfesz: 'ether1', ertek: 'reply-only' }, 'R1: az ether1 reply-only maradt'),
    G(MTADD, 'R1: a DHCP-szerver add-arp=yes'),
    G(MTSTAT, 'R1: a szerver statikus ARP-sora jó'),
    G(KL('PC1'), 'PC1 az igazi szervertől kapott címet'),
    G(KL('PC2'), 'PC2 az igazi szervertől kapott címet'),
    G(PING('PC1'), 'PC1 eléri az átjárót'),
    G(PING('SRV'), 'SRV eléri az átjárót'),
  ];

  var f = {
    azon: 'snoop-gyak', tipus: 'DHCP snooping és DAI', cim: 'DHCP snooping és DAI hibakeresés', szint: 'haladó', dhcp: true, valtozok: VALTOZOK,
    magyarazat: [
      { cim: 'Hibakeresési sorrend', szoveg: [[
        'Kap-e címet a gép, és a jó átjárót kapja-e?',
        'Melyik port megbízható? (`show ip dhcp snooping` / `/interface bridge port print detail`)',
        'Cisco: Option 82, kötéstábla, ARP ACL (`show arp access-list`), számlálók.',
        'MikroTik: add-arp, arp=reply-only, statikus `/ip arp` sorok.',
      ]] },
      { cim: 'Honnan látod a hibát?', szoveg: ['A 169.254.x.x cím azt jelenti, hogy nem ért el a géphez szerverválasz. A rossz átjáró hamis DHCP-szervert jelez. Ha a gépnek van jó címe, de nem pingel, az ARP-védelem tilthatja: nézd a számlálókat és a naplót.'] },
      { cim: 'Javítás után', szoveg: ['Kérj új címet (`ipconfig /renew`), és ha az ARP-val volt baj, ürítsd ki a gép ARP-tábláját (`arp -d`). A védelmet ne kapcsold ki: a hibás sort javítsd.'] },
    ],
  };

  var alap = valtozat(CISCO, { leiras: LEIRAS, cimterv: cimterv(false), topologia: topologia(false), kiindulo: KIND_CISCO, celok: CELOK_CISCO });
  for (var k in alap) f[k] = alap[k];
  f.gyartok = { mikrotik: valtozat(MT, { leiras: LEIRAS_MT, cimterv: cimterv(true), topologia: topologia(true), kiindulo: KIND_MT, celok: CELOK_MT }) };
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);
