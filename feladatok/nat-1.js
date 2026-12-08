/*
 * Haloszim feladat: NAT alapok (nat-1) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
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

  var C = ['GigabitEthernet0/0/1', 'GigabitEthernet0/0/0'];
  var POOL = '198.51.100.3-198.51.100.4';

  var CISCO = [
    L('PC1', 'Próbáld ki NAT nélkül, eléri-e PC1 az internetes szervert', ['ping 192.0.2.80'],
      'Nem jön válasz: a kérés kijut, de a szolgáltató nem ismeri a 192.168.10.0/24 privát hálózatot, így a válasz nem talál vissza.',
      P('PC1', 'ping 192.0.2.80'), 'A PC parancssorában a ping a legegyszerűbb próba.'),
    L('R1', 'Jelöld meg R1-en a belső és a külső interfészt', ['enable', 'configure terminal', 'interface g0/0/0', 'ip nat inside', 'interface g0/0/1', 'ip nat outside'],
      'A router ebből tudja, melyik irányban kell fordítani. Enélkül a NAT-szabályok semmit nem csinálnak.',
      [O('GigabitEthernet0/0/0', 'inside'), O('GigabitEthernet0/0/1', 'outside')], 'A belső hálózat felé inside, a szolgáltató felé outside.'),
    L('R1', 'Statikus NAT: a WEB szerver (192.168.10.10) kapja a 198.51.100.2 nyilvános címet', ['exit', 'ip nat inside source static 192.168.10.10 198.51.100.2'],
      'Egy belső címhez állandóan egy nyilvános cím tartozik, mindkét irányban. Ezért kívülről is elérhető a szerver.',
      N(WEB, NET, { src: '198.51.100.2', mod: 'statikus' }), 'ip nat inside source static <belső> <nyilvános>'),
    L('NET', 'Az internetről kapcsolódj a szerver nyilvános címére', ['telnet 198.51.100.2 80'],
      'A router a célcímet 198.51.100.2-ről 192.168.10.10-re írja át (a rajzon a lila ⇄ jel mutatja).',
      P('NET', 'telnet 198.51.100.2 80'), 'A telnet <cím> <port> TCP-kapcsolódást próbál.'),
    L('R1', 'Nézd meg a fordítási táblát', ['end', 'show ip nat translations'],
      'Inside local = a gép valódi címe, Inside global = ahogy kívülről látszik. A statikus sor mindig ott van.',
      P('R1', 'show ip nat translations'), 'show ip nat …'),
    L('R1', 'Dinamikus NAT: a belső hálózat a NYILVANOS poolból (198.51.100.3–.4) kapjon címet',
      ['configure terminal', 'access-list 1 permit 192.168.10.0 0.0.0.255', 'ip nat pool NYILVANOS 198.51.100.3 198.51.100.4 netmask 255.255.255.248',
        'ip nat inside source list 1 pool NYILVANOS'],
      'Az ACL megmondja, KIT fordítson, a pool azt, MIRE. Minden gép egy teljes címet kap, amíg le nem jár: két cím = legfeljebb két gép.',
      N('192.168.10.{I}', NET, { src: POOL, mod: 'dinamikus' }), 'Három dolog kell: ACL, pool, és a kettőt összekötő ip nat inside source list … pool …'),
    L('PC2', 'PC2-ről pingeld az internetes szervert', ['ping 192.0.2.80'],
      'Most van válasz (az első csomag elveszhet az ARP miatt): PC2 a pool egyik címével látszik kívülről.',
      P('PC2', 'ping 192.0.2.80'), 'Ugyanaz a ping, mint az elején.'),
    L('R1', 'Nézd meg a NAT statisztikáját', ['end', 'show ip nat statistics'],
      'Látszanak az inside és outside interfészek, a találatok, és hogy a poolból hány cím foglalt.',
      P('R1', 'show ip nat statistics'), 'show ip nat statistics'),
    L('R1', 'Válts PAT-ra: a belső hálózat a router külső interfészének címét használja, portszámokkal megkülönböztetve',
      ['clear ip nat translation *', 'configure terminal', 'no ip nat inside source list 1 pool NYILVANOS', 'ip nat inside source list 1 interface g0/0/1 overload'],
      'Az overload a PAT: sok gép egyetlen nyilvános címen. Előbb törölni kell az élő bejegyzéseket, különben a szabály „in use”.',
      N('192.168.10.{I}', NET, { src: '203.0.113.1', mod: 'pat' }), 'Törlés, régi szabály kivétele, új szabály interface … overload végződéssel.'),
    L('PC1', 'PC1-ről nyiss webkapcsolatot az internetes szerverre', ['telnet 192.0.2.80 80'],
      'A kapcsolat a router 203.0.113.1-es címével megy ki.', P('PC1', 'telnet 192.0.2.80 80'), 'A web a 80-as port.'),
    L('R1', 'Keresd meg a PAT-bejegyzést a táblában', ['end', 'show ip nat translations'],
      'A cím mellett a portszám is szerepel: a válasz ebből tudja, melyik belső gépé.', P('R1', 'show ip nat translations'), 'Ugyanaz a show parancs.'),
    L('R1', 'Port-továbbítás: a 203.0.113.1 cím 2222-es portja a WEB szerver 22-es portjára vigyen',
      ['configure terminal', 'ip nat inside source static tcp 192.168.10.10 22 203.0.113.1 2222'],
      'Csak egyetlen port nyílik meg kívülről, nem az egész szerver. Egy nyilvános címen több szolgáltatás is megosztható így.',
      N(NET, '203.0.113.1', { port: 2222, dst: WEB, dport: 22 }), 'ip nat inside source static tcp <belső> <port> <nyilvános> <port>'),
    L('NET', 'Az internetről próbáld ki a továbbított portot', ['telnet 203.0.113.1 2222'],
      'A router a célt 192.168.10.10:22-re írja át.', P('NET', 'telnet 203.0.113.1 2222'), 'A nyilvános címet és portot add meg.'),
    L('R1', 'Kapcsold be a NAT hibakeresését', ['end', 'debug ip nat'],
      'Minden átírt csomagról sor jelenik meg: s= a forrás, d= a cél, a -> után az új cím. A NAT* a kívülről jövő irány.',
      P('R1', 'debug ip nat'), 'debug ip nat'),
    L('PC2', 'Kelts forgalmat PC2-ről, és figyeld R1 konzolját', ['telnet 192.0.2.80 80'],
      'R1 konzolján végigkövethető az oda- és visszairány átírása.', P('PC2', 'telnet 192.0.2.80 80'), 'Bármilyen forgalom jó.'),
    L('R1', 'Kapcsold ki a hibakeresést', ['undebug all'],
      'Éles routeren a debug nagy terhelést okozhat, ezért mindig kapcsold ki.', P('R1', 'undebug all'), 'undebug …'),
  ];

  var MT = [
    L('PC1', 'Próbáld ki NAT nélkül, eléri-e PC1 az internetes szervert', ['ping 192.0.2.80'],
      'Nem jön válasz: a szolgáltató nem ismeri a 192.168.10.0/24 privát hálózatot.', P('PC1', 'ping 192.0.2.80'), 'A PC parancssorában a ping.'),
    L('R1', 'Statikus NAT: a WEB szerver (192.168.10.10) legyen 198.51.100.2 mindkét irányban',
      ['/ip firewall nat add chain=dstnat dst-address=198.51.100.2 action=dst-nat to-addresses=192.168.10.10',
        '/ip firewall nat add chain=srcnat src-address=192.168.10.10 out-interface=ether1 action=src-nat to-addresses=198.51.100.2'],
      'MikroTiken a statikus NAT két szabály: dstnat a befelé, srcnat a kifelé menő kapcsolatokra.',
      [N(WEB, NET, { src: '198.51.100.2', mod: 'statikus' }), N(NET, '198.51.100.2', { dst: WEB })], 'Egy dstnat és egy srcnat szabály a /ip firewall nat menüben.'),
    L('NET', 'Az internetről kapcsolódj a szerver nyilvános címére', ['telnet 198.51.100.2 80'],
      'A router a célcímet átírja (a rajzon a lila ⇄ jel).', P('NET', 'telnet 198.51.100.2 80'), 'telnet <cím> <port>'),
    L('R1', 'Nézd meg a kapcsolatkövetést részletesen', ['/ip firewall connection print detail'],
      'A dst-address a nyilvános cím, a reply-src-address a belső: ebből látszik a fordítás. A d jelző = dstnat.',
      P('R1', '/ip firewall connection print'), 'A connection menü print detail parancsa.'),
    L('R1', 'Dinamikus NAT: a belső hálózat a 198.51.100.3–.4 tartományból kapjon címet (megjegyzés: dinamikus)',
      ['/ip firewall nat add chain=srcnat src-address=192.168.10.0/24 out-interface=ether1 action=src-nat to-addresses=198.51.100.3-198.51.100.4 comment=dinamikus'],
      'RouterOS-ben nincs külön pool-objektum: a címtartomány közvetlenül a szabályban áll. A statikus szabály ELŐTTE van, ezért a szerverre az érvényes.',
      N('192.168.10.{I}', NET, { src: '198.51.100.3-198.51.100.4', mod: 'dinamikus' }), 'to-addresses=első-utolsó'),
    L('PC2', 'PC2-ről pingeld az internetes szervert', ['ping 192.0.2.80'], 'Most már van válasz.', P('PC2', 'ping 192.0.2.80'), 'ping'),
    L('R1', 'Nézd meg a NAT-szabályok számlálóit', ['/ip firewall nat print stats'],
      'A számláló csak az új kapcsolatok első csomagját számolja: a NAT a kapcsolat elején dönt.', P('R1', '/ip firewall nat print'), 'print stats'),
    L('R1', 'Válts PAT-ra: töröld a dinamikus szabályt, és használj masquerade-et a külső interfészen',
      ['/ip firewall nat remove [find comment=dinamikus]', '/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade'],
      'A masquerade a kimenő interfész aktuális címét használja, portszám szerint megkülönböztetve (PAT).',
      N('192.168.10.{I}', NET, { src: '203.0.113.1', mod: 'pat' }), 'action=masquerade'),
    L('PC1', 'PC1-ről nyiss webkapcsolatot az internetes szerverre', ['telnet 192.0.2.80 80'],
      'A kapcsolat a 203.0.113.1 címmel megy ki.', P('PC1', 'telnet 192.0.2.80 80'), 'A web a 80-as port.'),
    L('R1', 'Port-továbbítás: a 203.0.113.1 cím 2222-es TCP-portja a WEB 22-es portjára vigyen',
      ['/ip firewall nat add chain=dstnat dst-address=203.0.113.1 protocol=tcp dst-port=2222 action=dst-nat to-addresses=192.168.10.10 to-ports=22'],
      'Csak egyetlen port nyílik meg kívülről.', N(NET, '203.0.113.1', { port: 2222, dst: WEB, dport: 22 }), 'dstnat, protocol, dst-port, to-addresses, to-ports'),
    L('NET', 'Az internetről próbáld ki a továbbított portot', ['telnet 203.0.113.1 2222'],
      'A router a célt 192.168.10.10:22-re írja át.', P('NET', 'telnet 203.0.113.1 2222'), 'telnet'),
    L('R1', 'Naplózd a kifelé induló kapcsolatokat: egy log szabály kerüljön a NAT-lista elejére',
      ['/ip firewall nat add chain=srcnat action=log log-prefix=NAT out-interface=ether1 place-before=0', '/ip firewall nat print'],
      'A log nem dönt, csak naplóz, a kiértékelés megy tovább. Ez a RouterOS-ben a debug ip nat megfelelője.',
      P('R1', '/ip firewall nat print'), 'action=log, place-before=0'),
    L('PC2', 'Kelts forgalmat PC2-ről', ['telnet 192.0.2.80 80'], 'Ez bekerül a naplóba.', P('PC2', 'telnet 192.0.2.80 80'), 'Bármilyen forgalom jó.'),
    L('R1', 'Olvasd el a naplót', ['/log print'], 'A sorban ott a be- és kimenő interfész, a forrás és a cél.', P('R1', '/log print'), '/log'),
  ];

  var celok = function (elol) {
    return elol.concat([
      G(N(WEB, NET, { src: '198.51.100.2', mod: 'statikus' }), 'A WEB szerver kifelé a 198.51.100.2 címmel látszik (statikus NAT)'),
      G(N('192.168.10.{I}', NET, { src: '203.0.113.1', mod: 'pat' }), 'A többi gép a router külső címével megy ki (PAT)'),
      G(N(NET, '203.0.113.1', { port: 2222, dst: WEB, dport: 22 }), 'A 2222-es port a szerver 22-es portjára megy'),
      T('NET', '198.51.100.2', 80, true, 'Az internetről a szerver elérhető a nyilvános címén'),
      T('NET', '203.0.113.1', 2222, true, 'Az internetről a továbbított port működik'),
      T('PC1', NET, 80, true, 'PC1 eléri az internetes webszervert'),
      T('PC2', NET, 80, true, 'PC2 eléri az internetes webszervert'),
    ]);
  };

  var MAGYARAZAT = [
    'Miért kell NAT? A belső gépek privát címet használnak (192.168.x.x, 10.x.x.x, 172.16–31.x.x), ezeket az internet nem irányítja. A router a határon nyilvános címre írja át őket.',
    'Statikus NAT: egy belső cím ↔ egy nyilvános cím, állandóan. Szerverekhez való.',
    'Dinamikus NAT: a gépek egy készletből kapnak címet, amíg a kapcsolatuk él. Ha elfogy a készlet, a következő gép nem jut ki.',
    'PAT (overload, masquerade): sok gép egy címen, a portszám különbözteti meg őket. Otthoni routerek így működnek.',
    'Port-továbbítás: a nyilvános cím egy portja egy belső gép portjára vezet.',
  ];

  regisztral(
    { azon: 'nat-1', cim: 'NAT alapok: statikus, dinamikus, PAT, port-továbbítás', szint: 'közepes',
      leiras: ['R1 a cég határroutere: mögötte a belső hálózat két géppel és egy szerverrel (WEB), előtte a szolgáltató és az internet (NET).',
        'A szolgáltató a 198.51.100.0/29 nyilvános címblokkot R1 felé irányítja. Állítsd be lépésenként a címfordítás minden fajtáját.'],
      magyarazat: MAGYARAZAT },
    valtozat(CISCO, { topologia: topologia(C[0], C[1]), kiindulo: kiindulo(ciscoR1()),
      celok: celok([G(O('GigabitEthernet0/0/0', 'inside'), 'G0/0/0: ip nat inside'), G(O('GigabitEthernet0/0/1', 'outside'), 'G0/0/1: ip nat outside')]) }),
    valtozat(MT, { topologia: topologia('ether1', 'ether2'), kiindulo: kiindulo(mtR1()), celok: celok([]) })
  );
})(typeof window !== 'undefined' ? window : globalThis);
