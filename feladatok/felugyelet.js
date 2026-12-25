/*
 * Haloszim feladatok: hálózatfelügyelet – NTP, syslog, SNMP (Cisco, MikroTik és vegyes).
 * Három feladat egy fájlban, közös topológiával:
 *   felugyelet-1: pontos idő és központi naplózás,
 *   felugyelet-2: SNMP (v2c, trapek, v3),
 *   felugyelet-gyak: hibakeresés egy elrontott beállításon.
 */
(function (g) {
  var M = '255.255.255.0';
  var SRV = '192.168.20.10';
  var TIPUS = 'Felügyelet: NTP, syslog, SNMP';

  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { var k = {}; for (var n in c) k[n] = c[n]; k.szoveg = szoveg; return k; }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés a beállításokat nézi, és azt is, mi érkezett meg a szerverre.', kesz: { tipus: 'ellenorzes' } };
  /** Cisco routeren az első lépés a konfigurációs módba lépéssel kezdődik. */
  function belepes(lepesek, v1, v2) {
    var volt = {};
    return lepesek.map(function (l) {
      var R = l.demo.eszkoz;
      var v = R === 'R1' ? v1 : R === 'R2' ? v2 : null;
      if (v !== 'cisco' || volt[R]) return l;
      volt[R] = true;
      return L(R, l.teendo.cel, ['enable', 'configure terminal'].concat(l.demo.be), l.demo.miert, l.demo.kesz, l.teendo.tippek[0]);
    });
  }
  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  var CIMTERV = [
    { eszkoz: 'R1', interfesz: 'LAN', ip: '192.168.20.1/24', hova: 'szerverhálózat (SW1)' },
    { eszkoz: 'R1', interfesz: 'R2 felé', ip: '10.0.0.1/30', hova: 'összekötő link' },
    { eszkoz: 'R2', interfesz: 'R1 felé', ip: '10.0.0.2/30', hova: 'összekötő link' },
    { eszkoz: 'R2', interfesz: 'LAN', ip: '192.168.30.1/24', hova: 'telephely' },
    { eszkoz: 'SRV', interfesz: 'Fa0', ip: SRV + '/24', atjaro: '192.168.20.1', hova: 'megfigyelő szerver: NTP, syslog, SNMP' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.30.10/24', atjaro: '192.168.30.1', hova: 'egy gép a telephelyen' },
  ];

  /** v1, v2: a két router gyártója ('cisco' | 'mikrotik'). */
  function portok(v) { return v === 'juniper' ? ['ge-0/0/0', 'ge-0/0/1'] : v === 'mikrotik' ? ['ether1', 'ether2'] : ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1']; }
  function topologia(v1, v2) {
    var p1 = portok(v1), p2 = portok(v2);
    return {
      meret: { szel: 800, mag: 440 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', gyarto: v1, x: 260, y: 90, felirat: 'fent' },
        { nev: 'R2', tipus: 'router', gyarto: v2, x: 560, y: 90, felirat: 'fent' },
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 190, y: 230 },
        { nev: 'SRV', tipus: 'pc', modell: 'szerver', x: 190, y: 350 },
        { nev: 'PC1', tipus: 'pc', x: 600, y: 330 },
      ],
      kabelek: [
        ['R1', p1[0], 'SW1', 'FastEthernet0/1'], ['SRV', 'FastEthernet0', 'SW1', 'FastEthernet0/2'],
        ['R1', p1[1], 'R2', p2[1]], ['R2', p2[0], 'PC1', 'FastEthernet0'],
      ],
    };
  }

  /** A routerek alapbeállítása (címek, útvonalak), a gyártó saját parancsaival. */
  function alapbeallitas(n, v) {
    if (v === 'juniper') {
      var a = function (port, cim) { return 'set interfaces ge-0/0/' + port + ' unit 0 family inet address ' + cim; };
      return n === 1
        ? [a(0, '192.168.20.1/24'), a(1, '10.0.0.1/30'), 'set routing-options static route 192.168.30.0/24 next-hop 10.0.0.2']
        : [a(0, '192.168.30.1/24'), a(1, '10.0.0.2/30'), 'set routing-options static route 0.0.0.0/0 next-hop 10.0.0.1'];
    }
    if (v === 'mikrotik') {
      return n === 1
        ? ['/ip address add address=192.168.20.1/24 interface=ether1', '/ip address add address=10.0.0.1/30 interface=ether2', '/ip route add dst-address=192.168.30.0/24 gateway=10.0.0.2']
        : ['/ip address add address=192.168.30.1/24 interface=ether1', '/ip address add address=10.0.0.2/30 interface=ether2', '/ip route add dst-address=0.0.0.0/0 gateway=10.0.0.1'];
    }
    var cimek = n === 1 ? ['192.168.20.1 ' + M, '10.0.0.1 255.255.255.252'] : ['192.168.30.1 ' + M, '10.0.0.2 255.255.255.252'];
    return ['interface g0/0/0', 'ip address ' + cimek[0], 'no shutdown', 'exit', 'interface g0/0/1', 'ip address ' + cimek[1], 'no shutdown', 'exit',
      n === 1 ? 'ip route 192.168.30.0 ' + M + ' 10.0.0.2' : 'ip route 0.0.0.0 0.0.0.0 10.0.0.1'];
  }
  function kiindulo(v1, v2, extra1, extra2) {
    return {
      R1: { parancsok: alapbeallitas(1, v1).concat(extra1 || []) },
      R2: { parancsok: alapbeallitas(2, v2).concat(extra2 || []) },
      SRV: {
        ip: SRV, maszk: M, atjaro: '192.168.20.1',
        szolgaltatasok: [
          { proto: 'udp', port: 123, nev: 'NTP', stratum: 2, kulcsok: { 1: 'Ora2027' } },
          { proto: 'udp', port: 514, nev: 'syslog' },
          { proto: 'udp', port: 162, nev: 'SNMP-trap' },
        ],
      },
      PC1: { ip: '192.168.30.10', maszk: M, atjaro: '192.168.30.1' },
    };
  }

  /** Junos: konfigurációs módba lépés, a sorok, majd véglegesítés. */
  function konf(sorok) { return ['configure'].concat(sorok, ['commit and-quit']); }
  var JUNOS_MAGY = {
    'felugyelet-1': [
      'Junoson minden beállítás a configure módban megy, és a commit után lép életbe.',
      'Idő: set system time-zone …, set system ntp … (kulcs, megbízható kulcs, szerver). Állapot: show ntp associations, show system uptime.',
      'Napló: set system syslog host <cím> any notice – a „notice” szint és a nála súlyosabbak mennek el. A helyi napló: show log messages.',
    ],
    'felugyelet-2': [
      'Junoson az SNMP a felső szintű snmp ágban van: community, location, contact, trap-group.',
      'A clients lista mondja meg, honnan kérdezhető le a community.',
      'SNMPv3: a felhasználó a v3 usm, a jogosultság a v3 vacm ágban áll össze (felhasználó → csoport → nézet).',
    ],
    'felugyelet-gyak': [
      'Hibakeresés Junoson: show ntp associations, show log messages, show configuration system ntp / system syslog / snmp.',
      'Javítani set és delete sorokkal, majd commit paranccsal lehet.',
    ],
  };

  /** A három gyártós változat összeállítása egy feladathoz. */
  function osszeallit(alapAdat, epit) {
    var f = {};
    for (var k in alapAdat) f[k] = alapAdat[k];
    var c = epit('cisco', 'cisco');
    for (var k2 in c) f[k2] = c[k2];
    f.gyartok = { mikrotik: epit('mikrotik', 'mikrotik'), vegyes: epit('cisco', 'mikrotik') };
    f.gyartok.juniper = epit('juniper', 'juniper');
    f.gyartok.juniper.magyarazat = f.magyarazat.slice(0, -1).concat([{ cim: 'Junoson', szoveg: JUNOS_MAGY[f.azon] }]);
    g.HaloszimFeladatok = g.HaloszimFeladatok || [];
    g.HaloszimFeladatok.push(f);
  }

  // -------------------------------------------------------------------------
  // Gyártónkénti lépések
  // -------------------------------------------------------------------------
  function ido(n, v, szerver) {
    var R = 'R' + n;
    var forras = n === 1 ? 'a megfigyelő szerverhez (SRV)' : 'R1-hez';
    if (v === 'juniper') {
      return [
        L(R, R + ': állítsd be a magyar időzónát', konf(['set system time-zone Europe/Budapest']),
          'Az időzóna mondja meg, mennyit kell az UTC-hez adni.', { tipus: 'idozona', eszkoz: R, perc: 60 }, 'A system ágban: time-zone, az érték Europe/Budapest.'),
        L(R, R + ': igazítsd az óráját ' + forras + ', hitelesítve',
          konf(['set system ntp authentication-key 1 type md5', 'set system ntp authentication-key 1 value Ora2027', 'set system ntp trusted-key 1', 'set system ntp server ' + szerver + ' key 1']),
          'A kulcs miatt a router csak olyan választ fogad el, amelyet a jelszót ismerő szerver küldött.', { tipus: 'ntp-hitelesitett', eszkoz: R, cim: szerver },
          'A system ntp ágban: authentication-key 1 (egy sor: type md5, egy sor: value Ora2027), trusted-key 1, végül server a cím után key 1.'),
        L(R, R + ': ellenőrizd, hogy szinkronban van-e', ['show ntp associations', 'show system uptime'],
          'A csillag a szerver előtt azt jelenti, hogy a router ehhez igazodik.', P(R, 'show system uptime'), 'Operációs módban: show ntp … és show system uptime.'),
      ];
    }
    if (v === 'mikrotik') {
      var be = ['/system ntp key add key-id=1 key=Ora2027', '/system ntp client servers add address=' + szerver + ' auth-key=1', '/system ntp client set enabled=yes'];
      if (n === 1) be.push('/system ntp server set enabled=yes');
      return [
        L(R, R + ': állítsd be a magyar időzónát', ['/system clock set time-zone-name=Europe/Budapest'],
          'A router az időt UTC-ben tartja, az időzóna mondja meg, mennyit kell hozzáadni.', P(R, '/system clock set'), 'A /system clock menüben a time-zone-name a kulcs.'),
        L(R, R + ': igazítsd az óráját ' + forras + ', hitelesítve' + (n === 1 ? ', és legyen ő maga is időszerver' : ''), be,
          'A kulcs miatt a router csak olyan választ fogad el, amelyet a jelszót ismerő szerver küldött.', P(R, n === 1 ? '/system ntp server set' : '/system ntp client set'),
          'Kell egy kulcs (key-id 1, szövege Ora2027), egy szerverbejegyzés auth-key=1-gyel, és be kell kapcsolni a klienst.' + (n === 1 ? ' A /system ntp server menüben a router szerverré is tehető.' : '')),
        L(R, R + ': ellenőrizd, hogy szinkronban van-e', ['/system ntp client print', '/system clock print'],
          'A status: synchronized azt jelenti, hogy az óra pontos. Ez néhány másodperc.', P(R, '/system clock print'), 'Az NTP-kliens és az óra print parancsa.'),
      ];
    }
    return [
      L(R, R + ': állítsd be a magyar időzónát', ['clock timezone CET 1'],
        'A router az időt UTC-ben tartja, az időzóna mondja meg, mennyit kell hozzáadni.', P(R, 'clock timezone'), 'Globális konfigurációs módban: clock timezone, név, órák száma.'),
      L(R, R + ': igazítsd az óráját ' + forras + ', hitelesítve', ['ntp authentication-key 1 md5 Ora2027', 'ntp trusted-key 1', 'ntp authenticate', 'ntp server ' + szerver + ' key 1'],
        'A kulcs miatt a router csak olyan választ fogad el, amelyet a jelszót ismerő szerver küldött.' + (n === 2 ? ' R1 a saját óráját adja tovább.' : ''), P(R, 'ntp server'),
        'Négy dolog kell: kulcs (1, Ora2027), megbízható kulcsnak jelölés, hitelesítés bekapcsolása, végül a szerver a kulcs számával.'),
      L(R, R + ': ellenőrizd, hogy szinkronban van-e', ['do show ntp status', 'do show clock'],
        '„Clock is synchronized” = az óra pontos. Az időpont elől eltűnik a csillag. Ez néhány másodperc.', P(R, 'show clock'), 'Az NTP állapota és az óra (konfigurációs módban do-val).'),
    ];
  }

  function naplo(n, v) {
    var R = 'R' + n;
    if (v === 'juniper') {
      return [L(R, R + ': küldd a naplót a szerverre, notice szintig', konf(['set system syslog host ' + SRV + ' any notice']),
        'A notice és a nála súlyosabb üzenetek mennek el. A közös, pontos idő miatt a két router naplója összevethető.', { tipus: 'syslog-cel', eszkoz: R, cim: SRV },
        'A system syslog host ágban: a szerver címe, a forrás (any) és a szint (notice).')];
    }
    if (v === 'mikrotik') {
      return [L(R, R + ': küldd a naplóüzeneteket a szerverre', ['/system logging action add name=tavoli target=remote remote=' + SRV, '/system logging add topics=info action=tavoli', '/system logging add topics=warning action=tavoli'],
        'Előbb egy „akció” mondja meg, hova menjen a napló, utána a szabályok, hogy melyik témájú üzenet.', P(R, '/system logging add'),
        'Két lépés: egy remote célú akció a szerver címével, majd szabály az info és a warning témára.')];
    }
    return [L(R, R + ': küldd a naplót a szerverre, helyi idő szerinti időbélyeggel, notifications szintig',
      ['service timestamps log datetime msec localtime', 'logging host ' + SRV, 'logging trap notifications'],
      'A 0–5 szintű (a vészhelyzettől az értesítésig) üzenetek mennek el. A közös, pontos idő miatt a két router naplója összevethető.', P(R, 'logging trap'),
      'Három parancs: az időbélyeg beállítása (localtime), a naplószerver címe és a küldési szint.')];
  }

  function fellebben(n, v, mire) {
    var R = 'R' + n;
    var port = n === 1 ? 1 : 0;
    var hova = n === 1 ? 'az R2 felé néző portot' : 'a PC1 felé néző portot';
    if (v === 'juniper') {
      var p = 'interfaces ge-0/0/' + port + ' disable';
      return L(R, R + ': kelts eseményt – kapcsold le, majd vissza ' + hova, ['configure', 'set ' + p, 'commit', 'delete ' + p, 'commit and-quit'],
        'A portváltozás naplóüzenetet (és ha be van állítva, SNMP-trapet) szül.',
        mire || { tipus: 'syslog-erkezett', szerver: 'SRV', kuldo: R, minta: 'LINK_UP: ifName ge-0/0/' + port }, 'Tiltsd le (disable) és commit, majd töröld a tiltást és megint commit.');
    }
    var be = v === 'mikrotik'
      ? ['/interface disable ' + portok(v)[port], '/interface enable ' + portok(v)[port]]
      : ['interface g0/0/' + port, 'shutdown', 'no shutdown', 'exit'];
    return L(R, R + ': kelts eseményt – kapcsold le, majd vissza ' + hova, be,
      'A portváltozás naplóüzenetet (és ha be van állítva, SNMP-trapet) szül.', P(R, v === 'mikrotik' ? '/interface enable' : 'exit'), 'Tiltsd le, majd engedélyezd újra a portot.');
  }

  // -------------------------------------------------------------------------
  // 1. feladat: NTP és syslog
  // -------------------------------------------------------------------------
  osszeallit({
    azon: 'felugyelet-1', tipus: TIPUS, cim: 'Pontos idő és központi naplózás (NTP, syslog)', szint: 'közepes', cimterv: CIMTERV,
    magyarazat: [
      { cim: 'Miért kell a pontos idő?', szoveg: [
        'A routerek órája bekapcsolás után rossz. Ha két eszköz naplója más időt mutat, nem lehet kideríteni, mi történt előbb.',
        'Az NTP (UDP 123) egy időszerverhez igazítja az órát. A stratum azt mutatja, hány lépésre vagy a pontos óraforrástól: a szerver 2, aki tőle tanul, 3.',
        'Egy router lehet egyszerre kliens és szerver: R1 a SRV-től tanulja az időt, R2 pedig R1-től.',
        'Hitelesítésnél a két oldalon ugyanaz a kulcsszám és jelszó kell.',
      ] },
      { cim: 'Syslog', szoveg: [
        'A syslog (UDP 514) a naplóüzeneteket egy központi szerverre küldi.',
        'Súlyossági szintek: 0 emergencies, 1 alerts, 2 critical, 3 errors, 4 warnings, 5 notifications, 6 informational, 7 debugging. Minél kisebb a szám, annál nagyobb a baj.',
        'Ciscón a logging trap szintje azt jelenti: ezt és a súlyosabbakat küldd el. MikroTiken témák (topics) szerint lehet válogatni.',
        'A SRV-re kattintva a beérkezett üzeneteket a naplóablakban látod, vagy a parancssorában a naplo paranccsal.',
      ] },
      { cim: 'Ciscón és MikroTiken', szoveg: [
        'Cisco: az NTP, a logging és a clock parancsok globális konfigurációs módban adhatók ki.',
        'MikroTik: a /system clock, a /system ntp és a /system logging menükben dolgozol. A naplóhoz előbb célpont (action), utána szabály kell.',
      ] },
    ],
  }, function (v1, v2) {
    var l = [].concat(ido(1, v1, SRV), ido(2, v2, '10.0.0.1'), naplo(1, v1), naplo(2, v2), [fellebben(1, v1), fellebben(2, v2),
      L('SRV', 'SRV: nézd meg a beérkezett naplóüzeneteket', ['naplo'], 'Mindkét router üzenetei itt gyűlnek, pontos időbélyeggel.', P('SRV', 'naplo'), 'A szerver parancssorában, vagy a naplóablakban.')]);
    var celok = [];
    [[1, v1, SRV], [2, v2, '10.0.0.1']].forEach(function (x) {
      var R = 'R' + x[0], v = x[1];
      celok.push(G({ tipus: 'idozona', eszkoz: R, perc: 60 }, R + ': magyar időzóna (UTC+1)'));
      celok.push(G({ tipus: 'ntp-hitelesitett', eszkoz: R, cim: x[2] }, R + ': hitelesített NTP-szinkron (' + x[2] + ')'));
      if (v === 'cisco') celok.push(G({ tipus: 'idobelyeg', eszkoz: R }, R + ': a napló helyi időt mutat'));
      celok.push(G({ tipus: 'syslog-cel', eszkoz: R, cim: SRV }, R + ': a naplót a szerverre küldi'));
      celok.push(G({ tipus: 'syslog-szint', eszkoz: R, cim: SRV, minimum: 5 }, R + ': a portváltozások üzenetei is elmennek'));
      celok.push(G({ tipus: 'syslog-erkezett', szerver: 'SRV', kuldo: R, minta: 'link' }, 'SRV megkapta ' + R + ' portüzenetét'));
    });
    return valtozat(belepes(l, v1, v2), {
      leiras: [
        'A cégnél egy szerver (SRV) a megfigyelő gép: ő az időszerver és ide gyűlnek a naplók.',
        'Állítsd be, hogy R1 a SRV-től, R2 pedig R1-től vegye a pontos időt (kulcs: 1, jelszó: Ora2027), és mindkét router küldje a naplóit a SRV-re.',
        'A címek és az útvonalak már be vannak állítva.',
      ],
      topologia: topologia(v1, v2), kiindulo: kiindulo(v1, v2), celok: celok,
    });
  });

  // -------------------------------------------------------------------------
  // 2. feladat: SNMP
  // -------------------------------------------------------------------------
  var V3 = 'snmpget -v 3 -u rrmon -l authPriv -a SHA -A LabAuth123 -x AES -X LabPriv123 192.168.20.1 sysName';

  function snmpAlap(n, v) {
    var R = 'R' + n;
    if (v === 'juniper') {
      return [L(R, R + ': SNMP community csak a szervernek, és a hely, felelős megadása',
        konf(['set snmp community RRolvaso authorization read-only', 'set snmp community RRolvaso clients ' + SRV + '/32', 'set snmp location Szerverszoba', 'set snmp contact admin@example.com']),
        'A clients lista nélkül bárki lekérdezhetné az eszközt, aki kitalálja a community-t.', { tipus: 'snmp-adat', eszkoz: R, hely: 'Szerverszoba', kapcsolat: 'admin@example.com' },
        'A snmp ágban: community RRolvaso (authorization read-only, clients a szerver /32 címe), location és contact.')];
    }
    if (v === 'mikrotik') {
      return [L(R, R + ': kapcsold be az SNMP-t, csak a szerver olvashasson, és add meg a helyet, felelőst',
        ['/snmp community add name=RRolvaso addresses=' + SRV + '/32 read-access=yes write-access=no', '/snmp community set public read-access=no', '/snmp set enabled=yes contact=admin@example.com location=Szerverszoba'],
        'A gyári public community-t mindenki ismeri, ezért azt el kell venni.', P(R, '/snmp set'),
        'Új community (RRolvaso) a szerver /32 címével, a public olvasási joga legyen no, majd a /snmp menüben enabled, contact, location.')];
    }
    return [L(R, R + ': SNMP community csak a szervernek, és a hely, felelős megadása',
      ['access-list 10 permit host ' + SRV, 'snmp-server community RRolvaso RO 10', 'snmp-server location Szerverszoba', 'snmp-server contact admin@example.com'],
      'Az ACL nélkül bárki lekérdezhetné az eszközt, aki kitalálja a community-t.', P(R, 'snmp-server contact'),
      'Standard ACL 10 a szerver címével, majd community (RRolvaso, csak olvasás, ACL 10), location és contact.')];
  }

  osszeallit({
    azon: 'felugyelet-2', tipus: TIPUS, cim: 'SNMP: lekérdezés, trapek, SNMPv3', szint: 'közepes', cimterv: CIMTERV,
    magyarazat: [
      { cim: 'Mi az SNMP?', szoveg: [
        'A megfigyelő szerver SNMP-vel kérdezi le az eszközöket (UDP 161): neve, mióta fut, melyik portja él.',
        'Az adatok számozott „címeken” (OID) vannak. A nevek, pl. sysName vagy ifOperStatus, ezeket helyettesítik.',
        'A trap (UDP 162) fordított irányú: az eszköz szól magától, ha történt valami.',
      ] },
      { cim: 'v2c és v3', szoveg: [
        'A v2c „jelszava” a community, és titkosítás nélkül megy a hálózaton. Ezért legyen csak olvasható, és csak a szerver címéről használható.',
        'A v3 felhasználóval, hitelesítéssel (SHA) és titkosítással (AES) működik. Ciscón csoport és felhasználó kell, MikroTiken egy community security=private beállítással.',
      ] },
      { cim: 'Próba a szerverről', szoveg: [
        'A SRV parancssorában az snmpget egy értéket, az snmpwalk egy egész ágat kérdez le. A válasz hiánya (Timeout) rossz community-t vagy tiltott címet jelent.',
        'A megérkezett trapek a naplóablakban látszanak, vagy a trapek paranccsal.',
      ] },
    ],
  }, function (v1, v2) {
    var mt = v1 === 'mikrotik';
    var ju = v1 === 'juniper';
    var trap = ju
      ? L('R1', 'R1: küldjön trapet a szervernek', konf(['set snmp trap-group RRolvaso version v2', 'set snmp trap-group RRolvaso targets ' + SRV]),
        'Így a szerver azonnal megtudja, ha egy port leáll, nem kell kivárni a következő lekérdezést.', { tipus: 'snmp-trap', eszkoz: 'R1', cim: SRV },
        'A snmp trap-group ágban: a csoport neve RRolvaso, version v2, targets a szerver címe.')
      : mt
      ? L('R1', 'R1: küldjön trapet a szervernek a portváltozásokról', ['/snmp set trap-target=' + SRV + ' trap-community=RRolvaso trap-version=2 trap-generators=interfaces'],
        'Így a szerver azonnal megtudja, ha egy port leáll, nem kell kivárni a következő lekérdezést.', { tipus: 'snmp-trap', eszkoz: 'R1', cim: SRV }, 'A /snmp menüben: trap-target, trap-community, trap-version, trap-generators.')
      : L('R1', 'R1: küldjön trapet a szervernek', ['snmp-server enable traps', 'snmp-server host ' + SRV + ' version 2c RRolvaso'],
        'Így a szerver azonnal megtudja, ha egy port leáll, nem kell kivárni a következő lekérdezést.', P('R1', 'snmp-server host'), 'Két parancs: a trapek engedélyezése és a célszerver.');
    var v3 = ju
      ? L('R1', 'R1: hozz létre v3 felhasználót (rrmon) hitelesítéssel és titkosítással', konf([
        'set snmp v3 usm local-engine user rrmon authentication-sha authentication-password LabAuth123',
        'set snmp v3 usm local-engine user rrmon privacy-aes128 privacy-password LabPriv123',
        'set snmp v3 vacm security-to-group security-model usm security-name rrmon group MONITOROK',
        'set snmp v3 vacm access group MONITOROK default-context-prefix security-model usm security-level privacy read-view MINDEN',
        'set snmp view MINDEN oid .1 include']),
        'A v3-ban a jelszó nem látszik a hálózaton, az adatok titkosítva mennek.', { tipus: 'snmp-v3', eszkoz: 'R1', honnan: 'SRV', felhasznalo: 'rrmon', auth: 'LabAuth123', priv: 'LabPriv123' },
        'Öt sor: a felhasználó két jelszava (v3 usm), felhasználó → csoport és csoport → nézet (v3 vacm), végül maga a nézet (snmp view).')
      : mt
      ? L('R1', 'R1: hozz létre v3 felhasználót (rrmon) hitelesítéssel és titkosítással',
        ['/snmp community add name=rrmon addresses=' + SRV + '/32 security=private authentication-protocol=SHA1 authentication-password=LabAuth123 encryption-protocol=AES encryption-password=LabPriv123'],
        'A v3-ban a jelszó nem látszik a hálózaton, az adatok titkosítva mennek.', P('R1', '/snmp community add'), 'MikroTiken a v3 felhasználó is a /snmp community menüben van, security=private.')
      : L('R1', 'R1: hozz létre v3 csoportot és felhasználót', ['snmp-server group MONITOROK v3 priv', 'snmp-server user rrmon MONITOROK v3 auth sha LabAuth123 priv aes 128 LabPriv123'],
        'A v3-ban a jelszó nem látszik a hálózaton, az adatok titkosítva mennek.', P('R1', 'snmp-server user'), 'Előbb csoport (MONITOROK, priv szint), utána a felhasználó: rrmon, jelszavak LabAuth123 és LabPriv123.');
    var l = [].concat(snmpAlap(1, v1), snmpAlap(2, v2), [
      L('SRV', 'SRV: kérdezd le R1 adatait', ['snmpwalk -v 2c -c RRolvaso 192.168.20.1 system'], 'A system ág: leírás, futási idő, felelős, név, hely.', P('SRV', 'snmpwalk'), 'snmpwalk, -v 2c, -c community, az eszköz címe, végül system.'),
      L('SRV', 'SRV: nézd meg R2 portjainak állapotát', ['snmpwalk -v 2c -c RRolvaso 10.0.0.2 ifOperStatus'], 'Portonként egy sor: up vagy down.', P('SRV', 'snmpwalk -v 2c -c RRolvaso 10.0.0.2'), 'Ugyanaz a parancs R2 címével, a név ifOperStatus.'),
      trap, fellebben(1, v1, { tipus: 'trap-erkezett', szerver: 'SRV', kuldo: 'R1' }),
      L('SRV', 'SRV: nézd meg a beérkezett trapeket', ['trapek'], 'A linkDown és a linkUp trap is megjött.', P('SRV', 'trapek'), 'A szerver parancssorában, vagy a naplóablakban.'),
      v3,
      L('SRV', 'SRV: kérdezd le R1 nevét SNMPv3-mal', [V3], 'Felhasználónév és két jelszó kell, community nincs.', P('SRV', 'snmpget -v 3'),
        'snmpget -v 3, -u felhasználó, -l authPriv, -a SHA -A jelszó, -x AES -X jelszó, cím, sysName.'),
    ]);
    var celok = [];
    [[1, v1], [2, v2]].forEach(function (x) {
      var R = 'R' + x[0];
      celok.push(G({ tipus: 'snmp-lekerdezes', eszkoz: R, honnan: 'SRV', kozosseg: 'RRolvaso' }, R + ': a szerver lekérdezheti (RRolvaso)'));
      celok.push(G({ tipus: 'snmp-korlatozott', eszkoz: R, kozosseg: 'RRolvaso', idegen: '192.168.30.10' }, R + ': más címről nem kérdezhető le'));
      celok.push(G({ tipus: 'snmp-adat', eszkoz: R, hely: 'Szerverszoba', kapcsolat: 'admin@example.com' }, R + ': hely és felelős megadva'));
      if (x[1] === 'mikrotik') celok.push(G({ tipus: 'snmp-lekerdezes', eszkoz: R, honnan: 'SRV', kozosseg: 'public', vart: false }, R + ': a public community nem olvashat'));
    });
    celok.push(G({ tipus: 'snmp-trap', eszkoz: 'R1', cim: SRV }, 'R1: trapet küld a szerverre'));
    celok.push(G({ tipus: 'trap-erkezett', szerver: 'SRV', kuldo: 'R1' }, 'SRV kapott trapet R1-től'));
    celok.push(G({ tipus: 'snmp-v3', eszkoz: 'R1', honnan: 'SRV', felhasznalo: 'rrmon', auth: 'LabAuth123', priv: 'LabPriv123' }, 'R1: SNMPv3-mal is lekérdezhető (rrmon)'));
    return valtozat(belepes(l, v1, v2), {
      leiras: [
        'A SRV megfigyelő szerver le akarja kérdezni a két routert, és értesülni akar a hibákról.',
        'Adatok: community RRolvaso (csak olvasás, csak a ' + SRV + ' címről), hely Szerverszoba, felelős admin@example.com. v3 felhasználó R1-en: rrmon, hitelesítő jelszó LabAuth123, titkosító jelszó LabPriv123.',
        'A címek és az útvonalak már be vannak állítva.',
      ],
      topologia: topologia(v1, v2), kiindulo: kiindulo(v1, v2), celok: celok,
    });
  });

  // -------------------------------------------------------------------------
  // 3. feladat: hibakeresés
  // -------------------------------------------------------------------------
  /** Az elrontott beállítás a két routeren. */
  function hibas(n, v) {
    var szerver = n === 1 ? SRV : '10.0.0.1';
    var kulcs = n === 1 ? 'Ora2027' : 'Ora2072';
    if (v === 'juniper') {
      var j = ['set system time-zone Europe/Budapest', 'set system ntp authentication-key 1 type md5', 'set system ntp authentication-key 1 value ' + kulcs, 'set system ntp trusted-key 1',
        'set system ntp server ' + szerver + ' key 1', 'set snmp community RRolvaso authorization read-only'];
      if (n === 1) j.push('set system syslog host ' + SRV + ' any error', 'set snmp community RRolvaso clients 192.168.20.100/32');
      else j.push('set system syslog host 192.168.20.100 any notice', 'set snmp community RRolvaso clients ' + SRV + '/32', 'set snmp community public authorization read-only');
      return j;
    }
    if (v === 'mikrotik') {
      var be = ['/system clock set time-zone-name=Europe/Budapest', '/system ntp key add key-id=1 key=' + kulcs,
        '/system ntp client servers add address=' + szerver + ' auth-key=1', '/system ntp client set enabled=yes'];
      if (n === 1) {
        be.push('/system ntp server set enabled=yes', '/system logging action add name=tavoli target=remote remote=' + SRV, '/system logging add topics=error action=tavoli',
          '/snmp community add name=RRolvaso addresses=192.168.20.100/32', '/snmp community set public read-access=no', '/snmp set enabled=yes');
      } else {
        be.push('/system logging action add name=tavoli target=remote remote=192.168.20.100', '/system logging add topics=info action=tavoli',
          '/snmp community add name=RRolvaso addresses=' + SRV + '/32', '/snmp set enabled=yes');
      }
      return be;
    }
    var c = ['clock timezone CET 1', 'service timestamps log datetime msec localtime', 'ntp authentication-key 1 md5 ' + kulcs, 'ntp trusted-key 1', 'ntp authenticate', 'ntp server ' + szerver + ' key 1'];
    if (n === 1) c.push('logging host ' + SRV, 'logging trap errors', 'access-list 10 permit host 192.168.20.100', 'snmp-server community RRolvaso RO 10');
    else c.push('logging host 192.168.20.100', 'access-list 10 permit host ' + SRV, 'snmp-server community RRolvaso RO 10', 'snmp-server community public RO');
    return c;
  }

  function javitJunos() {
    var lekerd = function (R, c, vart) { return { tipus: 'snmp-lekerdezes', eszkoz: R, honnan: 'SRV', kozosseg: c, vart: vart }; };
    return [
      L('R2', 'R2: nézd meg, miért nincs pontos ideje', ['show ntp associations', 'show configuration system ntp'],
        'Nincs csillag a szerver előtt. A konfigurációban a kulcs szövege nem egyezik a leírtakkal.', P('R2', 'show configuration system ntp'), 'NTP állapot, majd a konfigurációból a system ntp ág.'),
      L('R2', 'R2: javítsd az NTP-kulcsot', konf(['set system ntp authentication-key 1 value Ora2027']),
        'R1 csak a helyes jelszóra ad aláírt választ.', { tipus: 'ntp-hitelesitett', eszkoz: 'R2', cim: '10.0.0.1' }, 'Az 1-es kulcs value mezőjét írd felül.'),
      L('R1', 'R1: a portváltozások miért nem jutnak el a szerverre? Javítsd', ['show configuration system syslog'].concat(konf(['set system syslog host ' + SRV + ' any notice'])),
        'Az error szint kiszűri a kevésbé súlyos portüzeneteket.', { tipus: 'syslog-szint', eszkoz: 'R1', cim: SRV, minimum: 5 }, 'Nézd meg a system syslog ágat: milyen szintig küld?'),
      fellebben(1, 'juniper'),
      L('R2', 'R2: javítsd a naplószerver címét', konf(['delete system syslog host 192.168.20.100', 'set system syslog host ' + SRV + ' any notice']),
        'A .100 címen nincs senki.', { tipus: 'syslog-cel', eszkoz: 'R2', cim: SRV }, 'A rossz host sort töröld (delete), és add meg a jót.'),
      fellebben(2, 'juniper'),
      L('SRV', 'SRV: ellenőrizd, hogy mindkét router üzenetei megjöttek', ['naplo'], 'R1 és R2 portüzeneteit is látnod kell.', P('SRV', 'naplo'), 'A naplóablak vagy a naplo parancs.'),
      L('SRV', 'SRV: próbáld lekérdezni R1-et', ['snmpget -v 2c -c RRolvaso 192.168.20.1 sysName'], 'Timeout: a router nem válaszol – vagy a community, vagy a címkorlátozás rossz.', P('SRV', 'snmpget'), 'snmpget a sysName névre.'),
      L('R1', 'R1: javítsd, honnan kérdezhető le', ['show configuration snmp'].concat(konf(['delete snmp community RRolvaso clients 192.168.20.100/32', 'set snmp community RRolvaso clients ' + SRV + '/32'])),
        'A .100 cím volt engedélyezve a szerver .10 címe helyett.', lekerd('R1', 'RRolvaso'), 'A community clients listáját nézd.'),
      L('SRV', 'SRV: most próbáld újra', ['snmpwalk -v 2c -c RRolvaso 192.168.20.1 system'], 'Most már válaszol.', P('SRV', 'snmpwalk'), 'snmpwalk a system ágra.'),
      L('SRV', 'SRV: próbáld ki R2-n a public community-t', ['snmpget -v 2c -c public 10.0.0.2 sysName'], 'Ha erre válaszol, az biztonsági hiba: a public-ot mindenki ismeri.', P('SRV', 'snmpget -v 2c -c public'), 'Ugyanaz az snmpget, public community-vel, R2 címére.'),
      L('R2', 'R2: töröld a public community-t', konf(['delete snmp community public']), 'Az ottfelejtett public community-vel bárki olvashatta a routert.', lekerd('R2', 'public', false), 'Egy delete sor a snmp community ágban.'),
    ];
  }

  function javit(v1, v2) {
    var l = [];
    var mt1 = v1 === 'mikrotik', mt2 = v2 === 'mikrotik';
    if (v1 === 'juniper') return javitJunos();
    // NTP
    l.push(mt2
      ? L('R2', 'R2: nézd meg, miért nincs pontos ideje', ['/system ntp client print', '/system ntp key print'], 'A status: waiting – a válaszok nem jók. A kulcs szövegét vesd össze a feladatleírással.', P('R2', '/system ntp key print'), 'Az NTP-kliens állapota és a kulcsok listája.')
      : L('R2', 'R2: nézd meg, miért nincs pontos ideje', ['do show ntp status', 'do show running-config'], 'Unsynchronized. A konfigurációban a kulcs szövege nem egyezik a leírtakkal.', P('R2', 'show running-config'), 'NTP állapot, majd a konfigurációban az ntp sorok.'));
    l.push(mt2
      ? L('R2', 'R2: javítsd az NTP-kulcsot', ['/system ntp key set 0 key=Ora2027'], 'R1 csak a helyes jelszóra ad aláírt választ.', P('R2', '/system ntp key set'), 'A kulcsot a sorszámával módosíthatod.')
      : L('R2', 'R2: javítsd az NTP-kulcsot', ['ntp authentication-key 1 md5 Ora2027'], 'R1 csak a helyes jelszóra ad aláírt választ.', P('R2', 'ntp authentication-key'), 'Add meg újra az 1-es kulcsot a jó szöveggel.'));
    // syslog R1
    l.push(mt1
      ? L('R1', 'R1: a portváltozások miért nem jutnak el a szerverre? Javítsd', ['/system logging print', '/system logging add topics=info action=tavoli'], 'Csak az error témát küldte; a link-üzenet info témájú.', P('R1', '/system logging add'), 'Nézd meg, mely témák mennek a tavoli akcióra.')
      : L('R1', 'R1: a portváltozások miért nem jutnak el a szerverre? Javítsd', ['do show logging', 'logging trap notifications'], 'Az errors szint (3) kiszűri az 5-ös szintű üzeneteket.', P('R1', 'logging trap'), 'A show logging mutatja a küldési szintet.'));
    l.push(fellebben(1, v1));
    // syslog R2
    l.push(mt2
      ? L('R2', 'R2: javítsd a naplószerver címét', ['/system logging action print', '/system logging action set tavoli remote=' + SRV], 'A .100 címen nincs senki.', P('R2', '/system logging action set'), 'Az akciók listájában látszik a célcím.')
      : L('R2', 'R2: javítsd a naplószerver címét', ['do show logging', 'no logging host 192.168.20.100', 'logging host ' + SRV], 'A .100 címen nincs senki.', P('R2', 'logging host'), 'A rossz szervert vedd le (no), és add meg a jót.'));
    l.push(fellebben(2, v2));
    l.push(L('SRV', 'SRV: ellenőrizd, hogy mindkét router üzenetei megjöttek', ['naplo'], 'R1 és R2 portüzeneteit is látnod kell.', P('SRV', 'naplo'), 'A naplóablak vagy a naplo parancs.'));
    // SNMP
    l.push(L('SRV', 'SRV: próbáld lekérdezni R1-et', ['snmpget -v 2c -c RRolvaso 192.168.20.1 sysName'], 'Timeout: a router nem válaszol – vagy a community, vagy a címkorlátozás rossz.', P('SRV', 'snmpget'), 'snmpget a sysName névre.'));
    l.push(mt1
      ? L('R1', 'R1: javítsd, honnan kérdezhető le', ['/snmp community print', '/snmp community set RRolvaso addresses=' + SRV + '/32'], 'A .100 cím volt engedélyezve a szerver .10 címe helyett.', P('R1', '/snmp community set'), 'A community addresses mezőjét nézd.')
      : L('R1', 'R1: javítsd, honnan kérdezhető le', ['do show access-lists', 'no access-list 10', 'access-list 10 permit host ' + SRV], 'A .100 cím volt engedélyezve a szerver .10 címe helyett.', P('R1', 'access-list 10 permit'), 'A community ACL-hez kötött: nézd meg, mit enged az ACL 10.'));
    l.push(L('SRV', 'SRV: most próbáld újra', ['snmpwalk -v 2c -c RRolvaso 192.168.20.1 system'], 'Most már válaszol.', P('SRV', 'snmpwalk'), 'snmpwalk a system ágra.'));
    l.push(L('SRV', 'SRV: próbáld ki R2-n a public community-t', ['snmpget -v 2c -c public 10.0.0.2 sysName'], 'Ha erre válaszol, az biztonsági hiba: a public-ot mindenki ismeri.', P('SRV', 'snmpget -v 2c -c public'), 'Ugyanaz az snmpget, public community-vel, R2 címére.'));
    l.push(mt2
      ? L('R2', 'R2: vedd el a public community olvasási jogát', ['/snmp community set public read-access=no'], 'A gyári community nem törölhető, de letiltható az olvasás.', P('R2', '/snmp community set'), 'A public sor read-access mezője.')
      : L('R2', 'R2: töröld a public community-t', ['no snmp-server community public'], 'Az ottfelejtett public community-vel bárki olvashatta a routert.', P('R2', 'no snmp-server community'), 'A community törlése a no alakkal.'));
    return l;
  }

  osszeallit({
    azon: 'felugyelet-gyak', tipus: TIPUS, cim: 'Gyakorló: hibás felügyeleti beállítások', szint: 'haladó', cimterv: CIMTERV,
    magyarazat: [
      { cim: 'Mit keress?', szoveg: [
        'Valaki beállította az NTP-t, a syslogot és az SNMP-t, de több helyen hibázott.',
        'NTP: szinkronban van-e? Egyezik-e a kulcs? Syslog: jó-e a szerver címe és a küldési szint? SNMP: honnan engedi a lekérdezést, és maradt-e benne ismert community?',
      ] },
      { cim: 'Hogyan keress?', szoveg: ['Mindig előbb nézd meg az állapotot, csak utána javíts. Javítás után kelts eseményt, és nézd meg a szerveren, megérkezett-e.'] },
      { cim: 'Hasznos helyek', szoveg: ['Cisco: show ntp status, show logging, show access-lists. MikroTik: /system ntp client print, /system logging print, /snmp community print. SRV: naplo, snmpget.'] },
    ],
  }, function (v1, v2) {
    return valtozat(belepes(javit(v1, v2), v1, v2), {
      leiras: [
        'Az elvárt állapot: R1 a SRV-től (' + SRV + '), R2 az R1-től (10.0.0.1) veszi az időt, 1-es kulccsal, a jelszó Ora2027.',
        'Mindkét router küldje a portváltozások üzeneteit is a SRV-re.',
        'Mindkét routert csak a SRV kérdezhesse le, az RRolvaso community-vel. A public community ne működjön.',
        'Keresd meg és javítsd a hibákat!',
      ],
      topologia: topologia(v1, v2), kiindulo: kiindulo(v1, v2, hibas(1, v1), hibas(2, v2)),
      celok: [
        G({ tipus: 'ntp-hitelesitett', eszkoz: 'R1', cim: SRV }, 'R1: hitelesített NTP-szinkron'),
        G({ tipus: 'ntp-hitelesitett', eszkoz: 'R2', cim: '10.0.0.1' }, 'R2: hitelesített NTP-szinkron'),
        G({ tipus: 'syslog-szint', eszkoz: 'R1', cim: SRV, minimum: 5 }, 'R1: a portüzeneteket is elküldi'),
        G({ tipus: 'syslog-cel', eszkoz: 'R2', cim: SRV }, 'R2: a jó szerverre naplóz'),
        G({ tipus: 'syslog-erkezett', szerver: 'SRV', kuldo: 'R1', minta: 'link' }, 'SRV megkapta R1 portüzenetét'),
        G({ tipus: 'syslog-erkezett', szerver: 'SRV', kuldo: 'R2', minta: 'link' }, 'SRV megkapta R2 portüzenetét'),
        G({ tipus: 'snmp-lekerdezes', eszkoz: 'R1', honnan: 'SRV', kozosseg: 'RRolvaso' }, 'R1: a szerver lekérdezheti'),
        G({ tipus: 'snmp-korlatozott', eszkoz: 'R1', kozosseg: 'RRolvaso', idegen: '192.168.30.10' }, 'R1: más címről nem kérdezhető le'),
        G({ tipus: 'snmp-lekerdezes', eszkoz: 'R2', honnan: 'SRV', kozosseg: 'public', vart: false }, 'R2: a public community nem működik'),
        G({ tipus: 'snmp-lekerdezes', eszkoz: 'R2', honnan: 'SRV', kozosseg: 'RRolvaso' }, 'R2: a szerver lekérdezheti (RRolvaso)'),
      ],
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
