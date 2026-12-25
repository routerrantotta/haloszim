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

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'snoop-gyak'; })[0];
  var ESW = ' unit 0 family ethernet-switching ';
  function acc(p, v) { return ['set interfaces ' + p + ESW + 'interface-mode access', 'set interfaces ' + p + ESW + 'vlan members ' + v]; }
  function trk(p, v) { return ['set interfaces ' + p + ESW + 'interface-mode trunk', 'set interfaces ' + p + ESW + 'vlan members ' + v]; }
  function konf(sorok) { return ['configure'].concat(sorok, ['commit and-quit']); }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c = Object.assign({}, c); c.szoveg = szoveg; return c; }
  function kiir(be) { return be.map(function (s) { return '`' + s + '`'; }).join(', '); }
  var lepesek = [], demo = [], kivalasztott = null;
  function valaszt(e) {
    if (kivalasztott === e) return;
    kivalasztott = e;
    demo.push({ hol: 'eszkoz', eszkoz: e, szoveg: 'Kattints ' + e + '-re.', miert: 'Minden eszköznek saját parancssora van.', kesz: { tipus: 'kivalasztva', eszkoz: e } });
  }
  /** Egy teendő; a bemutató lépései: [eszköz, parancsok, kész-feltétel]. */
  function L(cel, tipp, miert, resz) {
    lepesek.push({ cel: cel, parancsok: resz.map(function (r) { return r[0] + ': ' + kiir(r[1]); }).join('; '), tippek: [tipp] });
    resz.forEach(function (r) {
      valaszt(r[0]);
      demo.push({ hol: 'terminal', eszkoz: r[0], szoveg: r[0] + ': ' + kiir(r[1]), miert: miert, be: r[1], kesz: r[2] });
    });
  }
  /** A Cisco-topológia átírása: minden hálózati eszköz Juniper, a portnevek a map szerint. */
  function topo(map) {
    var t = f.topologia;
    var port = function (d, p) { return map[d] && map[d][p] ? map[d][p] : p; };
    return Object.assign({}, t, {
      eszkozok: t.eszkozok.map(function (x) { return x.tipus === 'pc' ? x : Object.assign({}, x, { gyarto: 'juniper' }); }),
      kabelek: t.kabelek.map(function (k) { return [k[0], port(k[0], k[1]), k[2], port(k[2], k[3])].concat(k.slice(4)); }),
    });
  }
  function cimterv(map) {
    return f.cimterv && f.cimterv.map(function (s) {
      var d = s.hova.split(' ');
      var hosszu = d[1].replace(/^Fa(?=\d)/, 'FastEthernet').replace(/^Gi(?=\d)/, 'GigabitEthernet');
      return map[d[0]] && map[d[0]][hosszu] ? Object.assign({}, s, { hova: d[0] + ' ' + map[d[0]][hosszu] })
        : Object.assign({}, s, { hova: s.hova.replace('Gi0/1', 'ge-0/0/23') }, s.interfesz === 'G0/0/0' ? { interfesz: 'ge-0/0/0' } : {});
    });
  }
  function kesz(map, tobbi) {
    demo.push({ hol: 'ellenorzes', szoveg: 'Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés valódi pingekkel vizsgálja a hálózatot.', kesz: { tipus: 'ellenorzes' } });
    var v = { lepesek: lepesek, bemutato: demo, topologia: topo(map) };
    if (f.cimterv) v.cimterv = cimterv(map);
    f.gyartok = Object.assign({}, f.gyartok, { juniper: Object.assign(v, tobbi) });
  }

  var SWP = { 'FastEthernet0/1': 'ge-0/0/0', 'FastEthernet0/2': 'ge-0/0/1', 'FastEthernet0/3': 'ge-0/0/2', 'FastEthernet0/4': 'ge-0/0/3',
    'FastEthernet0/24': 'ge-0/0/23', 'GigabitEthernet0/1': 'ge-0/0/23', 'FastEthernet0/5': 'ge-0/0/4' };
  var MAP = { SW1: SWP, R1: { 'GigabitEthernet0/0/0': 'ge-0/0/0' } };
  var vl = 'set vlans IRODA vlan-id {V}';
  function portok(lista) { var r = [vl]; lista.forEach(function (p) { r = r.concat(acc(p, 'IRODA')); }); return r; }
  var SO = 'set switch-options interface ';
  function korlat(p, n, mit) { return [SO + p + '.0 interface-mac-limit ' + n + ' packet-action ' + mit]; }
  var SM = 'vlans IRODA switch-options interface ';
  function statik(p, mac) { return 'set ' + SM + p + '.0 static-mac ' + mac; }
  function psc(p, o) { return Object.assign({ tipus: 'portsec', eszkoz: 'SW1', port: p }, o); }
  function cim(p, pc) { return { tipus: 'portsec-cim', eszkoz: 'SW1', port: p, pc: pc }; }
  function sertes(p) { return { tipus: 'portsec-sertes', eszkoz: 'SW1', port: p }; }
  function ping(pc) { return { tipus: 'ping', honnan: pc, cel: 'SRV', vart: true, szoveg: 'Ping ' + pc + ' → SRV megy' }; }
  var DS = 'vlans IRODA forwarding-options dhcp-security';
  var TR = 'set ' + DS + ' group MEGBIZHATO ';
  function kiind(nevek) { var o = {}; nevek.forEach(function (n) { o[n] = f.kiindulo[n]; }); return o; }
  var R1 = { parancsok: ['set interfaces ge-0/0/0 unit 0 family inet address 192.168.{V}.1/24',
    'set access address-assignment pool LAN family inet network 192.168.{V}.0/24',
    'set access address-assignment pool LAN family inet range IRODA low 192.168.{V}.101',
    'set access address-assignment pool LAN family inet range IRODA high 192.168.{V}.199',
    'set access address-assignment pool LAN family inet dhcp-attributes router 192.168.{V}.1',
    'set system services dhcp-local-server group LAN interface ge-0/0/0.0'] };
  var lanport = portok(['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2', 'ge-0/0/3', 'ge-0/0/23']);
  var nemTrust = ['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2', 'ge-0/0/3'];
  var trust = { tipus: 'trust', eszkoz: 'SW1', port: 'ge-0/0/23', nem: nemTrust };
  var snooping = { tipus: 'snooping', eszkoz: 'SW1', vlan: '{V}' };
  var daiBe = { tipus: 'dai-be', eszkoz: 'SW1', vlan: '{V}' };
  var dacl = { tipus: 'dai-acl', eszkoz: 'SW1', vlan: '{V}', ip: '192.168.{V}.5', pc: 'SRV' };
  var tiszta = { tipus: 'arp-tiszta', eszkoz: 'R1', ip: '192.168.{V}.101', pc: 'TAMADO' };
  function dh(pc) { return { tipus: 'dhcp-kliens', eszkoz: pc, halozat: '192.168.{V}.0', maszk: '255.255.255.0', atjaro: '192.168.{V}.1' }; }
  function gw(pc) { return { tipus: 'ping', honnan: pc, ip: '192.168.{V}.1', vart: true, db: 2, szoveg: 'Ping ' + pc + ' → átjáró megy' }; }

  var KEZI = 'set ' + DS + ' group KEZI interface ge-0/0/3.0 static-ip 192.168.{V}.5 mac ';
  L('Próbáld ki a hibát: PC1 kérjen címet.', '`ipconfig /renew`, és nézd meg az átjárót.', 'Először a tünetet nézzük meg.', [['PC1', ['ipconfig /renew'], P('PC1', 'ipconfig /renew')]]);
  L('Nézd meg, melyik port megbízható.', '`show configuration vlans`.', 'A csoportok `overrides trusted` beállítása a lényeg.',
    [['SW1', ['show configuration vlans'], P('SW1', 'show configuration vlans')]]);
  L('Javítsd: a ge-0/0/23 legyen megbízható, a támadó portja (ge-0/0/2) ne.', 'Egy `delete` és egy `set` a MEGBIZHATO csoportban.', 'Csak a valódi szerver felé vezető port lehet megbízható.',
    [['SW1', konf(['delete ' + DS + ' group MEGBIZHATO interface ge-0/0/2.0', TR + 'interface ge-0/0/23.0']), trust]]);
  L('PC1 kérjen címet.', '`ipconfig /renew`.', 'Most az igazi szerver válaszol.', [['PC1', ['ipconfig /renew'], dh('PC1')]]);
  L('PC2 is kérjen címet.', '`ipconfig /renew`.', 'A kiosztásból kötés is készül.', [['PC2', ['ipconfig /renew'], dh('PC2')]]);
  L('A szerver eléri az átjárót?', '`ping 192.168.{V}.1`.', 'A szerver kézi IP-című.', [['SRV', ['ping 192.168.{V}.1'], P('SRV', 'ping')]]);
  L('Nézd meg az ARP inspection számlálóit.', '`show dhcp-security arp inspection statistics`.', 'Az eldobott ARP-k száma nő.',
    [['SW1', ['show dhcp-security arp inspection statistics'], P('SW1', 'show dhcp-security arp inspection statistics')]]);
  L('A szerver kézi IP–MAC párjában rossz a MAC-cím. Javítsd.', 'A KEZI csoport `static-ip` sora alatt add meg a jó MAC-címet (02:00:00:00:0a:05).', 'Az új érték felülírja a régit.',
    [['SW1', konf([KEZI + '02:00:00:00:0a:05']), dacl]]);
  L('A szerveren ürítsd az ARP-táblát, majd próbáld újra a pinget.', '`arp -d`, majd `ping`.', 'Most már átmegy.',
    [['SRV', ['arp -d'], P('SRV', 'arp -d')], ['SRV', ['ping 192.168.{V}.1'], P('SRV', 'ping')]]);
  kesz(MAP, {
    leiras: ['Egy kolléga bevezette a DHCP snoopingot és az ARP inspectiont a Juniper switchen, azóta a gépek rossz átjárót kapnak, és a szerver (SRV, MAC-címe 02:00:00:00:0a:05) sem elérhető.',
      'Az elvárás: a védelem maradjon bekapcsolva, csak a ge-0/0/23 legyen megbízható, PC1 és PC2 kapjon jó címet, és mindenki érje el az átjárót.'],
    kiindulo: Object.assign(kiind(['PC1', 'PC2', 'TAMADO', 'SRV']), { R1: R1, SW1: { parancsok: lanport.concat(
      ['set ' + DS + ' arp-inspection', TR + 'overrides trusted', TR + 'interface ge-0/0/2.0', KEZI + '02:00:00:00:0a:50']) } }),
    celok: [G(snooping, 'SW1: DHCP snooping fut'), G(daiBe, 'SW1: ARP inspection fut'), G(trust, 'SW1: csak a ge-0/0/23 megbízható'), G(dacl, 'SW1: a szerver IP–MAC párja jó'),
      G(dh('PC1'), 'PC1 az igazi szervertől kapott címet'), G(dh('PC2'), 'PC2 az igazi szervertől kapott címet'), gw('PC1'), gw('SRV')],
  });
}(typeof window !== 'undefined' ? window : globalThis));
