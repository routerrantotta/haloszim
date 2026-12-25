/*
 * Haloszim feladat: NAT hibakeresés (nat-2) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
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

  var CISCO = [
    L('PC1', 'Valaki beállította a NAT-ot, de nem működik. Győződj meg róla: pingeld PC1-ről az internetet', ['ping 192.0.2.80'],
      'Nincs válasz.', P('PC1', 'ping 192.0.2.80'), 'Először mindig nézd meg a tünetet.'),
    L('R1', 'Nézd meg a NAT statisztikáját: mi hiányzik?', ['enable', 'show ip nat statistics'],
      'Az Outside interfaces sor üres: a router nem tudja, merre van a „kint”.', P('R1', 'show ip nat statistics'), 'Az interfészek listáját figyeld.'),
    L('R1', 'Javítsd az első hibát az interfészen', ['configure terminal', 'interface g0/0/1', 'ip nat outside'],
      'Mindkét oldalt meg kell jelölni.', O('GigabitEthernet0/0/1', 'outside'), 'A szolgáltató felé néző interfész az outside.'),
    L('R1', 'Még mindig nem fordít. Ellenőrizd, kit enged a NAT-hoz tartozó lista', ['end', 'show access-lists'],
      'Az ACL a 192.168.1.0/24-et engedi, a belső hálózat viszont 192.168.10.0/24.', P('R1', 'show access-lists'), 'show access-lists'),
    L('R1', 'Javítsd az 1-es ACL-t', ['configure terminal', 'no access-list 1', 'access-list 1 permit 192.168.10.0 0.0.0.255'],
      'A számozott ACL-t egyben kell törölni és újraírni.', N('192.168.10.{I}', NET, { src: '198.51.100.3' }), 'no access-list 1, majd a helyes sor.'),
    L('PC1', 'PC1-ről nyiss webkapcsolatot', ['telnet 192.0.2.80 80'], 'PC1 már kijut.', P('PC1', 'telnet 192.0.2.80 80'), 'telnet <cím> 80'),
    L('PC2', 'Próbáld ugyanezt PC2-ről is', ['telnet 192.0.2.80 80'],
      'PC2 nem jut ki: a poolban egyetlen cím van, azt PC1 lefoglalta, és nincs overload.', P('PC2', 'telnet 192.0.2.80 80'), 'Egy második gép a próba.'),
    L('R1', 'Tedd lehetővé, hogy több gép osztozzon a pool egyetlen címén',
      ['end', 'clear ip nat translation *', 'configure terminal', 'no ip nat inside source list 1 pool NYILVANOS', 'ip nat inside source list 1 pool NYILVANOS overload'],
      'Az overload kulcsszó hiányzott: ezzel lesz PAT a dinamikus NAT-ból.', N('192.168.10.{V}', NET, { src: '198.51.100.3', mod: 'pat' }), 'overload'),
    L('R1', 'A szerver kívülről nem érhető el. Nézd meg a statikus bejegyzést', ['end', 'show ip nat translations'],
      'A 198.51.100.2 a 192.168.10.100-ra mutat, pedig a szerver a .10.', P('R1', 'show ip nat translations'), 'Hasonlítsd össze a címtervvel.'),
    L('R1', 'Javítsd a statikus NAT-ot',
      ['configure terminal', 'no ip nat inside source static 192.168.10.100 198.51.100.2', 'ip nat inside source static 192.168.10.10 198.51.100.2'],
      'A rossz bejegyzést ki kell venni, mielőtt a jó bekerülhet.', N(NET, '198.51.100.2', { dst: WEB }), 'no ip nat inside source static …'),
    L('NET', 'Ellenőrizd kívülről a szervert', ['telnet 198.51.100.2 80'], 'Most már működik.', P('NET', 'telnet 198.51.100.2 80'), 'telnet'),
  ];

  var MT = [
    L('PC1', 'Valaki beállította a NAT-ot, de nem működik. Győződj meg róla: pingeld PC1-ről az internetet', ['ping 192.0.2.80'],
      'Nincs válasz.', P('PC1', 'ping 192.0.2.80'), 'Először mindig nézd meg a tünetet.'),
    L('R1', 'Nézd meg a NAT-szabályok számlálóit: melyik nem kap forgalmat?', ['/ip firewall nat print stats'],
      'A masquerade számlálója nulla.', P('R1', '/ip firewall nat print'), 'print stats'),
    L('R1', 'Javítsd a masquerade szabályt (a lista 0. eleme)', ['/ip firewall nat set 0 out-interface=ether1'],
      'A masquerade a belső oldalra (ether2) volt kötve, pedig kifelé, az ether1-en kell fordítani.',
      N('192.168.10.{I}', NET, { src: '203.0.113.1', mod: 'pat' }), 'Melyik interfész van az internet felé?'),
    L('WEB', 'A szervernek kifelé a 198.51.100.2 címmel kellene látszania. Nyiss tőle webkapcsolatot', ['telnet 192.0.2.80 80'],
      'A kapcsolat létrejön, de nézzük meg, milyen címmel.', P('WEB', 'telnet 192.0.2.80 80'), 'telnet'),
    L('R1', 'Nézd meg, milyen címre fordította', ['/ip firewall connection print detail'],
      'A reply-dst-address 203.0.113.1: a masquerade elkapta a szervert, mert a saját szabálya mögötte áll. Az első illeszkedő szabály dönt.',
      P('R1', '/ip firewall connection print'), 'A reply-dst-address a lefordított forrás.'),
    L('R1', 'Javítsd a szabályok sorrendjét: a szerver srcnat szabálya kerüljön előre', ['/ip firewall nat move 1 0'],
      'A pontosabb szabálynak az általános előtt a helye.', N(WEB, NET, { src: '198.51.100.2' }), 'move <melyik> <hova>'),
    L('R1', 'Kívülről sem érhető el a szerver: javítsd a dstnat szabály célcímét (2. elem)', ['/ip firewall nat set 2 to-addresses=192.168.10.10'],
      'A .100 helyett a szerver a .10.', N(NET, '198.51.100.2', { dst: WEB }), 'print, és hasonlítsd össze a címtervvel.'),
    L('R1', 'A 2222-es port sem jó helyre visz: javítsd (3. elem)', ['/ip firewall nat set 3 to-ports=22'],
      'Az SSH a 22-es port, a szabály a 23-asra küldött.', N(NET, '203.0.113.1', { port: 2222, dst: WEB, dport: 22 }), 'to-ports'),
    L('NET', 'Ellenőrizd kívülről a szerver nyilvános címét', ['telnet 198.51.100.2 80'], 'Működik.', P('NET', 'telnet 198.51.100.2 80'), 'telnet'),
    L('NET', 'Ellenőrizd a továbbított portot is', ['telnet 203.0.113.1 2222'], 'Ez is működik.', P('NET', 'telnet 203.0.113.1 2222'), 'telnet'),
  ];

  var kozosCelok = [
    G(N(WEB, NET, { src: '198.51.100.2' }), 'A szerver kifelé a 198.51.100.2 címmel látszik'),
    T('PC1', NET, 80, true, 'PC1 eléri az internetet'),
    T('PC2', NET, 80, true, 'PC2 is eléri az internetet'),
    T('NET', '198.51.100.2', 80, true, 'Az internetről a szerver elérhető'),
  ];

  var MAGYARAZAT = [
    'NAT-hibakeresés sorrendje: inside/outside jó-e, a szabály a jó címeket fogja-e meg (ACL, src-address), elég-e a cím (overload), a statikus bejegyzés a jó gépre mutat-e.',
    'Cisco: show ip nat statistics, show ip nat translations, show access-lists, debug ip nat.',
    'MikroTik: /ip firewall nat print stats, /ip firewall connection print detail; a szabályok sorrendje számít.',
    'A javítás után az élő bejegyzések még a régi fordítást használják: törölni kell őket (clear ip nat translation *, connection remove).',
  ];

  regisztral(
    { azon: 'nat-2', cim: 'NAT hibakeresés: javítsd meg az elrontott beállítást', szint: 'haladó',
      leiras: ['R1-en valaki beállította a címfordítást, de a belső gépek nem jutnak ki, és a szerver kívülről nem érhető el.',
        'A cél: minden belső gép jusson ki, a WEB szerver (192.168.10.10) pedig a 198.51.100.2 nyilvános címen legyen elérhető. Keresd meg és javítsd a hibákat.'],
      magyarazat: MAGYARAZAT },
    valtozat(CISCO, {
      topologia: topologia('GigabitEthernet0/0/1', 'GigabitEthernet0/0/0'),
      kiindulo: kiindulo(ciscoR1(['interface g0/0/0', 'ip nat inside', 'exit', 'access-list 1 permit 192.168.1.0 0.0.0.255',
        'ip nat pool NYILVANOS 198.51.100.3 198.51.100.3 netmask 255.255.255.248', 'ip nat inside source list 1 pool NYILVANOS',
        'ip nat inside source static 192.168.10.100 198.51.100.2'])),
      celok: [G(O('GigabitEthernet0/0/1', 'outside'), 'G0/0/1: ip nat outside'),
        G(N('192.168.10.{V}', NET, { src: '198.51.100.3', mod: 'pat' }), 'A belső gépek PAT-tal osztoznak a pool címén')].concat(kozosCelok),
    }),
    valtozat(MT, {
      topologia: topologia('ether1', 'ether2'),
      kiindulo: kiindulo(mtR1([
        '/ip firewall nat add chain=srcnat out-interface=ether2 action=masquerade',
        '/ip firewall nat add chain=srcnat src-address=192.168.10.10 out-interface=ether1 action=src-nat to-addresses=198.51.100.2',
        '/ip firewall nat add chain=dstnat dst-address=198.51.100.2 action=dst-nat to-addresses=192.168.10.100',
        '/ip firewall nat add chain=dstnat dst-address=203.0.113.1 protocol=tcp dst-port=2222 action=dst-nat to-addresses=192.168.10.10 to-ports=23'])),
      celok: [G(N('192.168.10.{V}', NET, { src: '203.0.113.1', mod: 'pat' }), 'A belső gépek masquerade-del jutnak ki'),
        T('NET', '203.0.113.1', 2222, true, 'A 2222-es port a szerver SSH-jára visz')].concat(kozosCelok),
    })
  );
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'nat-2'; })[0];
  var mt = f.gyartok.mikrotik;
  var WEB = '192.168.10.10', NET = '192.0.2.80', PUB = '203.0.113.1', POOL = '198.51.100.3-198.51.100.4';
  var PORT = { ether1: 'ge-0/0/1', ether2: 'ge-0/0/0' };
  var topo = { meret: mt.topologia.meret, feliratok: mt.topologia.feliratok,
    eszkozok: mt.topologia.eszkozok.map(function (e) { return Object.assign({}, e, e.nev === 'R1' ? { gyarto: 'juniper' } : e.tipus === 'pc' ? {} : { gyarto: 'cisco' }); }),
    kabelek: mt.topologia.kabelek.map(function (k) { return [k[0], k[0] === 'R1' ? PORT[k[1]] : k[1], k[2], k[2] === 'R1' ? PORT[k[3]] : k[3]].concat(k.slice(4)); }) };
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function N(forras, cel, tobbi) { return Object.assign({ tipus: 'nat', eszkoz: 'R1', forras: forras, cel: cel }, tobbi); }
  function T(honnan, ip, port, vart, szoveg) { return { tipus: 'tcp', honnan: honnan, ip: ip, port: port, vart: vart, szoveg: szoveg }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function Z(port, zona) { return { tipus: 'zona', eszkoz: 'R1', port: port, zona: zona }; }
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var p = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + p, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + p, miert: miert, be: be, kesz: kesz } };
  }
  function cim(p, c) { return 'set interfaces ' + p + ' unit 0 family inet address ' + c; }
  var ALAP = [cim('ge-0/0/0', '192.168.10.1/24'), cim('ge-0/0/1', '203.0.113.1/30'), 'set routing-options static route 0.0.0.0/0 next-hop 203.0.113.2'];
  var ZONAK = ['set security zones security-zone trust interfaces ge-0/0/0.0', 'set security zones security-zone trust host-inbound-traffic system-services ping',
    'set security zones security-zone untrust interfaces ge-0/0/1.0'];
  function szabaly(a, b, nev, cel, app, mit) {
    var u = 'set security policies from-zone ' + a + ' to-zone ' + b + ' policy ' + nev + ' ';
    return [u + 'match source-address any', u + 'match destination-address ' + cel, u + 'match application ' + app, u + 'then ' + (mit || 'permit')];
  }
  var KIFELE = szabaly('trust', 'untrust', 'KIFELE', 'any', 'any');
  var WEBCIM = 'set security address-book global address WEB 192.168.10.10/32';
  var SRC = 'set security nat source rule-set KIFELE ';
  var PATSZ = [SRC + 'from zone trust', SRC + 'to zone untrust', SRC + 'rule BELSO match source-address 192.168.10.0/24', SRC + 'rule BELSO then source-nat interface'];
  var ST = 'set security nat static rule-set STATIKUS ';
  function statikus(belso) { return [ST + 'from zone untrust', ST + 'rule WEB match destination-address 198.51.100.2/32', ST + 'rule WEB then static-nat prefix ' + belso]; }
  var DST = 'set security nat destination rule-set BEFELE ';
  function tovabbit(pool, rule, port, belsoPort) {
    return ['set security nat destination pool ' + pool + ' address 192.168.10.10/32 port ' + belsoPort, DST + 'from zone untrust',
      DST + 'rule ' + rule + ' match destination-address 203.0.113.1/32', DST + 'rule ' + rule + ' match destination-port ' + port, DST + 'rule ' + rule + ' then destination-nat pool ' + pool];
  }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'A próbák valódi forgalommal vizsgálják a címfordítást.', kesz: { tipus: 'ellenorzes' } };
  var ZONACELOK = [G(Z('ge-0/0/0', 'trust'), 'ge-0/0/0 a trust zónában'), G(Z('ge-0/0/1', 'untrust'), 'ge-0/0/1 az untrust zónában')];
  var JUNOSNAT = [
    { cim: 'Zónák: az SRX alapja', szoveg: ['Az SRX a NAT-ot és a szűrést zónákhoz köti: `security zones security-zone <név> interfaces <ifl>`. A zónák között alapból MINDEN tilos, a `security policies from-zone … to-zone …` szabályai engedik a forgalmat; a válaszok maguktól visszajöhetnek.',
      'A magának a routernek szóló forgalmat a zóna `host-inbound-traffic` beállítása engedi (ping, ssh, telnet, dhcp).'] },
    { cim: 'NAT Junosban', szoveg: [[
      '`security nat static` – 1:1, mindkét irányban.',
      '`security nat source` – a kimenő forgalom forráscíme: `interface` (PAT) vagy `pool`; a pool `port no-translation` beállítással dinamikus NAT.',
      '`security nat destination` – port-továbbítás: belső pool (cím és port) + szabály a nyilvános címre.',
      'Sorrend: statikus / cél NAT → útválasztás → zónaszabály (már a BELSŐ címet látja) → forrás NAT.',
      'Ellenőrzés: `show security nat source summary`, `… destination summary`, `… static rule all`, `show security flow session`, `show security policies`.']] },
  ];
  function kesz(lepesek, celok, kezdo, leiras) {
    f.gyartok.juniper = { lepesek: lepesek.map(function (x) { return x.teendo; }), bemutato: lepesek.map(function (x) { return x.demo; }).concat([ELLENORZES]),
      topologia: topo, kiindulo: Object.assign({}, mt.kiindulo, { R1: { parancsok: kezdo } }), celok: celok,
      leiras: leiras || f.leiras, magyarazat: [f.magyarazat[0]].concat(JUNOSNAT) };
  }

  var BE = szabaly('untrust', 'trust', 'BE-WEB', 'WEB', 'junos-http');
  var DIN = 'set security nat source pool NYILVANOS ';
  var HIBAS = ALAP.concat([ZONAK[0], ZONAK[1], 'set security zones security-zone untrust host-inbound-traffic system-services ping'], KIFELE, [WEBCIM], BE,
    [DIN + 'address 198.51.100.3/32', DIN + 'port no-translation', SRC + 'from zone trust', SRC + 'to zone untrust',
      SRC + 'rule BELSO match source-address 192.168.1.0/24', SRC + 'rule BELSO then source-nat pool NYILVANOS'], statikus('192.168.10.100/32'));
  kesz([
    L('PC1', 'Valaki beállította a NAT-ot, de nem működik. Pingeld meg PC1-ről az internetet', ['ping 192.0.2.80'], 'Nincs válasz.', P('PC1', 'ping 192.0.2.80'), 'Először a tünetet nézd meg.'),
    L('R1', 'Nézd meg a zónákat: mi hiányzik?', ['show security zones'], 'Az untrust zóna megvan, de nincs benne interfész: a ge-0/0/1 egyik zónában sincs, ezért minden forgalma elvész.', P('R1', 'show security zones'), 'show security zones'),
    L('R1', 'Tedd a külső interfészt az untrust zónába', ['configure', ZONAK[2], 'commit'], 'Zóna nélküli interfészen az SRX nem enged át semmit.', Z('ge-0/0/1', 'untrust'), 'security zones security-zone untrust interfaces …'),
    L('R1', 'Még mindig nem fordít. Nézd meg a forrás NAT szabályát', ['run show configuration security nat source'], 'A szabály a 192.168.1.0/24-re vonatkozik, a belső hálózat viszont 192.168.10.0/24.', P('R1', 'show configuration security nat source'), 'Hasonlítsd össze a címtervvel.'),
    L('R1', 'Javítsd a forráshálózatot', [SRC + 'rule BELSO match source-address 192.168.10.0/24', 'commit'], 'Az új érték felülírja a régit.', N('192.168.10.{I}', NET, { src: '198.51.100.3' }), 'match source-address'),
    L('PC1', 'PC1-ről nyiss webkapcsolatot', ['telnet 192.0.2.80 80'], 'PC1 már kijut.', P('PC1', 'telnet 192.0.2.80 80'), 'telnet <cím> 80'),
    L('PC2', 'Próbáld ugyanezt PC2-ről is', ['telnet 192.0.2.80 80'], 'Nem jut ki: a pool egyetlen címét PC1 lefoglalta, mert a pool nem fordít portot.', P('PC2', 'telnet 192.0.2.80 80'), 'Egy második gép a próba.'),
    L('R1', 'Tedd lehetővé, hogy több gép osztozzon a pool címén', ['delete security nat source pool NYILVANOS port', 'commit'],
      'A `port no-translation` törlésével a pool portot is fordít, vagyis PAT lesz.', N('192.168.10.{V}', NET, { src: '198.51.100.3', mod: 'pat' }), 'delete … pool NYILVANOS port'),
    L('R1', 'A szerver kívülről nem érhető el. Nézd meg a statikus NAT-ot', ['run show security nat static rule all'], 'A 198.51.100.2 a 192.168.10.100-ra mutat, pedig a szerver a .10.', P('R1', 'show security nat static'), 'run show security nat static rule all'),
    L('R1', 'Javítsd a statikus NAT-ot', [ST + 'rule WEB then static-nat prefix 192.168.10.10/32', 'commit'], 'A helyes belső cím.', N(NET, '198.51.100.2', { dst: WEB }), 'then static-nat prefix'),
    L('NET', 'Ellenőrizd kívülről a szervert', ['telnet 198.51.100.2 80'], 'Most már működik.', P('NET', 'telnet 198.51.100.2 80'), 'telnet'),
  ], ZONACELOK.concat([G(N('192.168.10.{V}', NET, { src: '198.51.100.3', mod: 'pat' }), 'A belső gépek PAT-tal osztoznak a pool címén'),
    G(N(WEB, NET, { src: '198.51.100.2' }), 'A szerver kifelé a 198.51.100.2 címmel látszik'),
    T('PC1', NET, 80, true, 'PC1 eléri az internetet'), T('PC2', NET, 80, true, 'PC2 is eléri az internetet'), T('NET', '198.51.100.2', 80, true, 'Az internetről a szerver elérhető')]), HIBAS);
}(typeof window !== 'undefined' ? window : globalThis));
