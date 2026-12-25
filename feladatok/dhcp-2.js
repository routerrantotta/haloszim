/*
 * Haloszim feladat: DHCP 2 – relay, a szerver másik hálózatban (dhcp-2).
 * Változatok: Cisco, MikroTik, és vegyes (R1 MikroTik relay, R2 Cisco szerver).
 * Hálózat: PC1, PC2 – SW1 – R1 – R2 (DHCP-szerver, 192.168.100.2).
 */
(function (g) {
  var M = '255.255.255.0';
  var DNS = '198.51.100.53';
  var NET = '192.168.{NET}.0';
  var GW = '192.168.{NET}.1';
  var SZERVER = '192.168.100.2';
  var VALTOZOK = { NET: { tipus: 'szam', alap: 10, min: 2, max: 90 }, KIZ: { tipus: 'szam', alap: 20, min: 10, max: 50 } };
  var CIMTERV = [
    { eszkoz: 'R1', interfesz: 'LAN', ip: GW + '/24', hova: 'irodai hálózat' },
    { eszkoz: 'R1', interfesz: 'R2 felé', ip: '10.0.0.1/30', hova: 'R2' },
    { eszkoz: 'R2', interfesz: 'R1 felé', ip: '10.0.0.2/30', hova: 'R1' },
    { eszkoz: 'R2', interfesz: 'loopback', ip: SZERVER + '/32', hova: 'a DHCP-szerver címe' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: 'DHCP', hova: 'SW1 Fa0/1' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: 'DHCP', hova: 'SW1 Fa0/2' },
  ];

  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function KL(pc) { return { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, atjaro: GW, dns: DNS }; }
  var UT = { tipus: 'dhcp-utvonal', eszkoz: 'R2', ip: GW };
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés megnézi a szervert, a relayt, a visszautat és a gépek kapott címét.', kesz: { tipus: 'ellenorzes' } };

  // v1: R1 (relay) gyártója, v2: R2 (szerver) gyártója; explicit: az eszközökre is ráírja.
  function valtozat(v1, v2, explicit) {
    var mt1 = v1 === 'mikrotik';
    var mt2 = v2 === 'mikrotik';
    var lan = mt1 ? 'ether1' : 'GigabitEthernet0/0/0';
    var wan1 = mt1 ? 'ether2' : 'GigabitEthernet0/0/1';
    var wan2 = mt2 ? 'ether1' : 'GigabitEthernet0/0/0';
    function D(o, v) { if (explicit) o.gyarto = v; return o; }

    var topologia = {
      meret: { szel: 800, mag: 455 },
      eszkozok: [
        D({ nev: 'R1', tipus: 'router', x: 230, y: 90, felirat: 'balra' }, v1),
        D({ nev: 'R2', tipus: 'router', x: 620, y: 90 }, v2),
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 230, y: 230 },
        { nev: 'PC1', tipus: 'pc', x: 130, y: 355 },
        { nev: 'PC2', tipus: 'pc', x: 340, y: 355 },
      ],
      kabelek: [
        ['R1', wan1, 'R2', wan2],
        ['R1', lan, 'SW1', 'GigabitEthernet0/1'],
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
      ],
      feliratok: [
        { x: 425, y: 60, szoveg: '10.0.0.0/30', halvany: true },
        { x: 620, y: 165, szoveg: 'DHCP-szerver\n192.168.100.2', halvany: true },
      ],
    };

    var kiindulo = {
      R1: mt1
        ? { parancsok: ['/ip address add address=192.168.{NET}.1/24 interface=ether1', '/ip address add address=10.0.0.1/30 interface=ether2', '/ip route add dst-address=192.168.100.2/32 gateway=10.0.0.2'] }
        : { parancsok: ['interface g0/0/0', 'ip address ' + GW + ' ' + M, 'no shutdown', 'exit', 'interface g0/0/1', 'ip address 10.0.0.1 255.255.255.252', 'no shutdown', 'exit', 'ip route 192.168.100.2 255.255.255.255 10.0.0.2'] },
      R2: mt2
        ? { parancsok: ['/ip address add address=10.0.0.2/30 interface=ether1', '/ip address add address=192.168.100.2/32 interface=lo'] }
        : { parancsok: ['interface g0/0/0', 'ip address 10.0.0.2 255.255.255.252', 'no shutdown', 'exit', 'interface loopback 0', 'ip address 192.168.100.2 255.255.255.255', 'exit'] },
      PC1: { dhcp: true },
      PC2: { dhcp: true },
    };

    // ---------- a szerver (R2) ----------
    var szerver = mt2 ? [
      L('R2', 'A szerveren (R2) hozz létre címkészletet (pool-lan): 192.168.{NET}.100 – 192.168.{NET}.199', ['/ip pool add name=pool-lan ranges=192.168.{NET}.100-192.168.{NET}.199'],
        'A szerver olyan hálózatnak is adhat címet, amelyben nincs interfésze: a relay fogja megmondani, honnan jött a kérés.',
        { tipus: 'mt-pool', eszkoz: 'R2', tartomany: '192.168.{NET}.100-192.168.{NET}.199' }, '/ip pool add name=… ranges=…'),
      L('R2', 'Add meg a távoli hálózat beállításait: átjáró 192.168.{NET}.1, DNS-szerver 198.51.100.53', ['/ip dhcp-server network add address=192.168.{NET}.0/24 gateway=192.168.{NET}.1 dns-server=' + DNS],
        'Az átjáró a KLIENS hálózatának routere (R1), nem a szerveré.',
        { tipus: 'mt-dhcp-halozat', eszkoz: 'R2', halozat: NET + '/24', atjaro: GW, dns: DNS }, '/ip dhcp-server network add address=… gateway=… dns-server=…'),
      L('R2', 'Indíts DHCP-szervert az R1 felőli porton, amely a 192.168.{NET}.1 relay kéréseit szolgálja ki', ['/ip dhcp-server add name=dhcp-lan interface=ether1 address-pool=pool-lan relay=192.168.{NET}.1'],
        'RouterOS-ben a relay= értéket meg kell adni, különben a szerver a továbbított kéréseket figyelmen kívül hagyja. Az interface az a port, ahol a kérés megérkezik.',
        { tipus: 'mt-dhcp-szerver', eszkoz: 'R2', interfesz: 'ether1', relay: GW }, '/ip dhcp-server add name=… interface=ether1 address-pool=… relay=192.168.{NET}.1'),
    ] : [
      L('R2', 'A szerveren (R2) zárd ki a 192.168.{NET}.1 – 192.168.{NET}.{KIZ} címeket', ['enable', 'configure terminal', 'ip dhcp excluded-address 192.168.{NET}.1 192.168.{NET}.{KIZ}'],
        'A szerver olyan hálózatnak is adhat címet, amelyben nincs interfésze. A kizárt címek a router és a kézzel címzett eszközök számára maradnak.',
        { tipus: 'dhcp-kizart', eszkoz: 'R2', tol: GW, ig: '192.168.{NET}.{KIZ}' }, 'ip dhcp excluded-address <első> <utolsó>'),
      L('R2', 'Hozz létre LAN nevű poolt a kliensek hálózatához (192.168.{NET}.0/24)', ['ip dhcp pool LAN', 'network 192.168.{NET}.0 255.255.255.0'],
        'A pool hálózata a KLIENSEK hálózata. A szerver a relay címe (giaddr) alapján választja ki a megfelelő poolt.',
        { tipus: 'dhcp-pool', eszkoz: 'R2', halozat: NET, maszk: M }, 'ip dhcp pool <név>, majd network <hálózat> <maszk>'),
      L('R2', 'Add meg az átjárót (192.168.{NET}.1) és a DNS-szervert (198.51.100.53)', ['default-router 192.168.{NET}.1', 'dns-server ' + DNS],
        'Az átjáró a kliens hálózatának routere (R1), nem a szerveré.',
        { tipus: 'dhcp-pool', eszkoz: 'R2', halozat: NET, atjaro: GW, dns: DNS }, 'default-router és dns-server a pool módban.'),
    ];

    var proba1 = [
      L('PC1', 'Próbáld ki relay nélkül: PC1 kérjen címet', ['ipconfig /renew'],
        'Nem sikerül (169.254.x.x): a Discover szórás, és a router a szórást NEM viszi át másik hálózatba. A rajzon látszik, hogy R1-nél megáll.',
        P('PC1', 'ipconfig /renew'), 'A PC parancssorában: ipconfig /renew'),
    ];

    var relay = mt1 ? [
      L('R1', 'Állíts be DHCP-relayt R1 LAN-portján, amely a 192.168.100.2 szerverhez továbbít', ['/ip dhcp-relay add name=relay-lan interface=ether1 dhcp-server=192.168.100.2 local-address=192.168.{NET}.1 disabled=no'],
        'A relay a szórást egyenesen (unicastban) a szervernek küldi, és beleírja a saját címét (local-address). RouterOS-ben az új relay alapból le van tiltva, ezért kell a disabled=no.',
        { tipus: 'mt-relay', eszkoz: 'R1', interfesz: 'ether1', szerver: SZERVER }, '/ip dhcp-relay add name=… interface=ether1 dhcp-server=… local-address=… disabled=no'),
    ] : [
      L('R1', 'Állíts be DHCP-relayt R1 kliensek felőli interfészén (g0/0/0), a 192.168.100.2 szerverhez', ['enable', 'configure terminal', 'interface g0/0/0', 'ip helper-address 192.168.100.2'],
        'A helper-address arra az interfészre kerül, ahol a kliensek szórása MEGÉRKEZIK. A router a szórást unicastban küldi tovább, és beírja a saját címét (giaddr).',
        { tipus: 'dhcp-helper', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', ip: SZERVER }, 'interface g0/0/0, majd ip helper-address <szerver címe>'),
    ];

    var kovetes = mt2 ? [] : [
      L('R2', 'A szerveren kapcsold be a DHCP-üzenetek követését', ['end', 'debug ip dhcp server packet'],
        'Így látod, hogy a kérés megérkezik-e, és melyik relayen keresztül jött.',
        P('R2', 'debug ip dhcp server packet'), 'debug ip dhcp server packet'),
    ];

    var proba2 = [
      L('PC2', 'Próbáld újra a másik géppel: PC2 kérjen címet, és figyeld a rajzot', ['ipconfig /renew'],
        'Most a kérés eljut R2-ig, de a válasz nem jön vissza: R2 nem ismeri az utat a 192.168.{NET}.0/24 hálózat felé. A ✕ jelre mutatva olvasható az ok.',
        P('PC2', 'ipconfig /renew'), 'A PC2 parancssorában: ipconfig /renew'),
    ];

    var ut = mt2 ? [
      L('R2', 'Vedd fel a visszautat: a 192.168.{NET}.0/24 hálózat R1 (10.0.0.1) felé érhető el', ['/ip route add dst-address=192.168.{NET}.0/24 gateway=10.0.0.1'],
        'A relay a válaszhoz a kliens hálózatában lévő címét adta meg, ezért a szervernek útvonal kell abba a hálózatba. Ez a leggyakoribb relay-hiba.',
        UT, '/ip route add dst-address=<hálózat>/24 gateway=<R1 címe>'),
    ] : [
      L('R2', 'Vedd fel a visszautat: a 192.168.{NET}.0/24 hálózat R1 (10.0.0.1) felé érhető el', ['configure terminal', 'ip route 192.168.{NET}.0 255.255.255.0 10.0.0.1'],
        'A relay a válaszhoz a kliens hálózatában lévő címét adta meg, ezért a szervernek útvonal kell abba a hálózatba. Ez a leggyakoribb relay-hiba.',
        UT, 'ip route <hálózat> <maszk> <R1 címe>'),
    ];

    var siker = [
      L('PC1', 'Most már működik: PC1 kérjen címet', ['ipconfig /renew'],
        'Discover és Request: R1 továbbítja R2-nek; Offer és ACK: R2 küldi R1-nek, R1 adja át a gépnek.',
        KL('PC1'), 'ipconfig /renew'),
      L('PC2', 'PC2 is kérjen címet', ['ipconfig /renew'], 'PC2 a következő szabad címet kapja ugyanabból a poolból.', KL('PC2'), 'ipconfig /renew'),
    ];

    var vege = [];
    vege.push(mt2
      ? L('R2', 'Nézd meg a szerveren a kiosztott címeket', ['/ip dhcp-server lease print'], 'A bérletek a távoli hálózat címeiből valók.', P('R2', '/ip dhcp-server lease print'), '/ip dhcp-server lease print')
      : L('R2', 'Nézd meg a szerveren a kiosztott címeket', ['end', 'undebug all', 'show ip dhcp binding'], 'A bérletek a távoli hálózat címeiből valók.', P('R2', 'show ip dhcp binding'), 'undebug all, show ip dhcp binding'));
    vege.push(mt1
      ? L('R1', 'Ellenőrizd a relay beállítását', ['/ip dhcp-relay print'], 'Látszik az interfész, a szerver címe és a helyi cím.', P('R1', '/ip dhcp-relay print'), '/ip dhcp-relay print')
      : L('R1', 'Ellenőrizd R1-en, hogy a helper-address látszik az interfész adatai között', ['end', 'show ip interface g0/0/0'], 'A „Helper address is 192.168.100.2” sor mutatja a relayt.', P('R1', 'show ip interface g0/0/0'), 'show ip interface g0/0/0'));
    vege.push(L('PC1', 'Pingeld meg PC1-ről a szervert (192.168.100.2)', ['ping 192.168.100.2'],
      'A kapott átjáróval a gép eléri a másik hálózatot is.', P('PC1', 'ping 192.168.100.2'), 'ping <cím>'));

    var lepesek = szerver.concat(proba1, relay, kovetes, proba2, ut, siker, vege);

    var celok = (mt2 ? [
      G({ tipus: 'mt-pool', eszkoz: 'R2', tartomany: '192.168.{NET}.100-192.168.{NET}.199' }, 'R2: címkészlet a kliensek hálózatához'),
      G({ tipus: 'mt-dhcp-halozat', eszkoz: 'R2', halozat: NET + '/24', atjaro: GW, dns: DNS }, 'R2: átjáró és DNS a távoli hálózathoz'),
      G({ tipus: 'mt-dhcp-szerver', eszkoz: 'R2', interfesz: 'ether1', relay: GW }, 'R2: DHCP-szerver, amely a relay kéréseit fogadja'),
    ] : [
      G({ tipus: 'dhcp-kizart', eszkoz: 'R2', tol: GW, ig: '192.168.{NET}.{KIZ}' }, 'R2: a .1 – .{KIZ} címek ki vannak zárva'),
      G({ tipus: 'dhcp-pool', eszkoz: 'R2', halozat: NET, maszk: M, atjaro: GW, dns: DNS }, 'R2: pool a kliensek hálózatához, átjáróval és DNS-sel'),
    ]).concat([
      mt1 ? G({ tipus: 'mt-relay', eszkoz: 'R1', interfesz: 'ether1', szerver: SZERVER }, 'R1: DHCP-relay a 192.168.100.2 szerverhez')
        : G({ tipus: 'dhcp-helper', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', ip: SZERVER }, 'R1: helper-address a 192.168.100.2 szerverhez'),
      G({ tipus: 'dhcp-utvonal', eszkoz: 'R2', ip: GW }, 'R2: van visszaút a kliensek hálózatába'),
      G(KL('PC1'), 'PC1 a távoli szervertől kapott címet'),
      G(KL('PC2'), 'PC2 a távoli szervertől kapott címet'),
      G({ tipus: 'ping', honnan: 'PC1', ip: SZERVER, vart: true, meleg: 2, db: 2 }, 'PC1 eléri a szervert (ping 192.168.100.2)'),
    ]);

    var nev = function (v) { return v === 'mikrotik' ? 'MikroTik' : 'Cisco'; };
    return {
      topologia: topologia,
      kiindulo: kiindulo,
      celok: celok,
      lepesek: lepesek.map(function (l) { return l.teendo; }),
      bemutato: lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]),
      leiras: [
        'A DHCP-szerver nem a kliensek hálózatában van: R2 (' + nev(v2) + ', 192.168.100.2) a szerver, a gépek pedig R1 (' + nev(v1) + ') mögött vannak (192.168.{NET}.0/24).',
        'Állítsd be a szervert R2-n, a relayt R1-en, és gondoskodj róla, hogy a válasz vissza is találjon. Az IP-címek és R1 útvonala a szerver felé már készen vannak.',
      ],
    };
  }

  var f = {
    azon: 'dhcp-2',
    tipus: 'DHCP',
    cim: 'DHCP-relay: a szerver másik hálózatban van',
    szint: 'középhaladó',
    dhcp: true,
    valtozok: VALTOZOK,
    cimterv: CIMTERV,
    magyarazat: [
      {
        cim: 'Miért kell relay?',
        szoveg: [
          'A DHCP Discover szórás (broadcast), a routerek pedig a szórást nem továbbítják. Ha a szerver másik hálózatban van, a kliensek hálózatának routerén relayt kell beállítani.',
          'A relay a kérést unicastban küldi a szervernek, és a „giaddr” mezőbe beírja a saját címét. A szerver ebből tudja, melyik poolból adjon címet, és hova küldje a választ.',
        ],
      },
      {
        cim: 'Parancsok',
        szoveg: [[
          'Cisco: a kliensek felőli interfészen `ip helper-address <szerver>`; ellenőrzés: `show ip interface g0/0/0`.',
          'MikroTik: `/ip dhcp-relay add … local-address=… disabled=no`; a MikroTik-szerveren a `relay=` beállítás is kell.',
          'A helper-address Ciscón néhány más UDP-szolgáltatás szórását is továbbítja (pl. DNS, TFTP).',
        ]],
      },
      {
        cim: 'Hibakeresési sorrend',
        szoveg: [[
          'Van-e relay a megfelelő (kliens felőli) interfészen, és jó-e a szerver címe?',
          'Eléri-e a relay a szervert? (útvonal oda)',
          'Van-e a szervernek útvonala a kliensek hálózatába? (útvonal vissza)',
          'Van-e a kliensek hálózatához tartozó pool a szerveren?',
        ]],
      },
    ],
    gyartok: {
      mikrotik: valtozat('mikrotik', 'mikrotik', true),
      vegyes: valtozat('mikrotik', 'cisco', true),
    },
  };
  var alap = valtozat('cisco', 'cisco', false);
  for (var k in alap) f[k] = alap[k];
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'dhcp-2'; })[0];
  var M = '255.255.255.0', DNS = '198.51.100.53', NET = '192.168.{NET}.0', GW = '192.168.{NET}.1', FIX = '192.168.{NET}.5';
  var MAC = '005056a1b2c5', MACK = '00:50:56:a1:b2:c5', SZERVER = '192.168.100.2';
  var POOL = 'set access address-assignment pool LAN family inet ';
  var RELAY = 'set forwarding-options dhcp-relay ';
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var p = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + p, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + p, miert: miert, be: be, kesz: kesz } };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function KL(pc, atjaroNelkul) {
    var c = { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, dns: DNS };
    if (!atjaroNelkul) c.atjaro = GW;
    return c;
  }
  var KLFIX = { tipus: 'dhcp-kliens', eszkoz: 'NYOMTATO', ip: FIX, atjaro: GW };
  function RENEW(pc, cel, miert, kesz) { return L(pc, cel, ['ipconfig /renew'], miert, kesz, 'A PC parancssorában: ipconfig /renew'); }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés megnézi a beállításokat és a gépek kapott címét.', kesz: { tipus: 'ellenorzes' } };
  function nev(p) { return p.replace('GigabitEthernet', 'ge-'); }
  function topo(sajat) {
    return { meret: f.topologia.meret, feliratok: f.topologia.feliratok,
      eszkozok: f.topologia.eszkozok.map(function (e) { return sajat.indexOf(e.nev) >= 0 ? Object.assign({}, e, { gyarto: 'juniper' }) : Object.assign({ gyarto: e.tipus === 'pc' ? undefined : 'cisco' }, e); }),
      kabelek: f.topologia.kabelek.map(function (k) {
        return [k[0], sajat.indexOf(k[0]) >= 0 ? nev(k[1]) : k[1], k[2], sajat.indexOf(k[2]) >= 0 ? nev(k[3]) : k[3]];
      }) };
  }
  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }
  function ip(p, c) { return 'set interfaces ' + p + ' unit 0 family inet address ' + c; }
  var COMMIT = { cim: 'Jelölt konfiguráció', szoveg: ['A `set` és `delete` sorok csak a jelölt konfigurációt írják, `commit` érvényesíti. Konfigurációs módból a `run show …` futtat lekérdezést.'] };

  var UT = { tipus: 'dhcp-utvonal', eszkoz: 'R2', ip: GW };
  var HELP = { tipus: 'dhcp-helper', eszkoz: 'R1', port: 'ge-0/0/0', ip: SZERVER };
  var SZ = { tipus: 'dhcp-szerver', eszkoz: 'R2', port: 'ge-0/0/0' };
  var R1 = [ip('ge-0/0/0', '192.168.{NET}.1/24'), ip('ge-0/0/1', '10.0.0.1/30'), 'set routing-options static route 192.168.100.2/32 next-hop 10.0.0.2'];
  var R2 = [ip('ge-0/0/0', '10.0.0.2/30'), ip('lo0', '192.168.100.2/32')];
  var VISSZAUT = 'set routing-options static route 192.168.{NET}.0/24 next-hop 10.0.0.1';
  var PINGSZ = { tipus: 'ping', honnan: 'PC1', ip: SZERVER, vart: true, meleg: 2, db: 2 };
  var RELAYM = { cim: 'DHCP Junosban', szoveg: [[
    'Szerver: `access address-assignment pool …` és `system services dhcp-local-server group … interface <ahol a kérés megérkezik>`.',
    'Relay: `forwarding-options dhcp-relay server-group <név> <szerver címe>`, `active-server-group <név>`, `group <név> interface <kliensek felőli ifl>`.',
    'Ellenőrzés a szerveren: `show dhcp server binding`, `show dhcp server statistics`.']] };

  var P1 = { tipus: 'dhcp-pool', eszkoz: 'R2', halozat: NET, maszk: M, atjaro: GW, dns: DNS };
  var TART = { tipus: 'dhcp-tartomany', eszkoz: 'R2', halozat: NET, tol: '192.168.{NET}.100', ig: '192.168.{NET}.199' };
  var lepesek = [
    L('R2', 'A szerveren (R2) hozz létre poolt a kliensek hálózatához, .100 – .199 tartománnyal', ['configure', POOL + 'network 192.168.{NET}.0/24', POOL + 'range IRODA low 192.168.{NET}.100', POOL + 'range IRODA high 192.168.{NET}.199', 'commit'],
      'A szerver olyan hálózatnak is adhat címet, amelyben nincs interfésze.', TART, 'access address-assignment pool LAN family inet network …, range …'),
    L('R2', 'Add meg az átjárót (192.168.{NET}.1) és a DNS-szervert (198.51.100.53)', [POOL + 'dhcp-attributes router 192.168.{NET}.1', POOL + 'dhcp-attributes name-server ' + DNS, 'commit'],
      'Az átjáró a KLIENS hálózatának routere (R1), nem a szerveré.', P1, 'dhcp-attributes router … és name-server …'),
    L('R2', 'Kapcsold be a DHCP-szervert az R1 felőli interfészen (ge-0/0/0.0)', ['set system services dhcp-local-server group RELAY interface ge-0/0/0.0', 'commit'],
      'Azt az interfészt kell megadni, amelyiken a továbbított kérés megérkezik.', SZ, 'set system services dhcp-local-server group <név> interface …'),
    RENEW('PC1', 'Próbáld ki relay nélkül: PC1 kérjen címet', 'Nem sikerül (169.254.x.x): a Discover szórás, amit a router nem visz át másik hálózatba.', P('PC1', 'ipconfig /renew')),
    L('R1', 'Állíts be DHCP-relayt R1-en a 192.168.100.2 szerverhez', ['configure', RELAY + 'server-group SZERVER 192.168.100.2', RELAY + 'active-server-group SZERVER', RELAY + 'group LAN interface ge-0/0/0.0', 'commit'],
      'Három dolog kell: a szervercsoport, hogy melyik az aktív, és melyik interfészen figyelje a kliensek kéréseit.', HELP, 'forwarding-options dhcp-relay: server-group, active-server-group, group … interface'),
    RENEW('PC2', 'Próbáld újra: PC2 kérjen címet, és figyeld a rajzot', 'A kérés eljut R2-ig, de a válasz nem jön vissza: R2 nem ismeri az utat a 192.168.{NET}.0/24 hálózat felé.', P('PC2', 'ipconfig /renew')),
    L('R2', 'Vedd fel a visszautat: a 192.168.{NET}.0/24 hálózat R1 (10.0.0.1) felé érhető el', [VISSZAUT, 'commit'],
      'A relay a válaszhoz a kliens hálózatában lévő címét adta meg, ezért a szervernek útvonal kell oda.', UT, 'set routing-options static route <hálózat>/24 next-hop <R1 címe>'),
    RENEW('PC1', 'Most már működik: PC1 kérjen címet', 'R1 továbbítja a kérést R2-nek, a választ pedig visszaadja a gépnek.', KL('PC1')),
    RENEW('PC2', 'PC2 is kérjen címet', 'PC2 a következő szabad címet kapja.', KL('PC2')),
    L('R2', 'Nézd meg a szerveren a kiosztott címeket', ['run show dhcp server binding'], 'A címek a távoli hálózatból valók.', P('R2', 'show dhcp server binding'), 'run show dhcp server binding'),
    L('R1', 'Ellenőrizd a relay beállítását', ['run show configuration forwarding-options'], 'Látszik a szervercsoport és a figyelt interfész.', P('R1', 'show configuration forwarding-options'), 'run show configuration forwarding-options'),
    L('PC1', 'Pingeld meg PC1-ről a szervert (192.168.100.2)', ['ping 192.168.100.2'], 'A kapott átjáróval a gép eléri a másik hálózatot is.', P('PC1', 'ping 192.168.100.2'), 'ping <cím>'),
  ];
  f.gyartok.juniper = valtozat(lepesek, {
    leiras: [
      'A DHCP-szerver nem a kliensek hálózatában van: R2 (Juniper, 192.168.100.2) a szerver, a gépek pedig R1 (Juniper) mögött vannak (192.168.{NET}.0/24).',
      'Állítsd be a szervert R2-n, a relayt R1-en, és gondoskodj róla, hogy a válasz vissza is találjon. Az IP-címek és R1 útvonala a szerver felé már készen vannak.',
    ],
    topologia: topo(['R1', 'R2']),
    kiindulo: Object.assign({}, f.kiindulo, { R1: { parancsok: R1 }, R2: { parancsok: R2 } }),
    celok: [G(TART, 'R2: a pool a .100 – .199 tartományból oszt'), G(P1, 'R2: pool a kliensek hálózatához, átjáróval és DNS-sel'), G(SZ, 'R2: a DHCP-szerver figyel az R1 felőli porton'),
      G(HELP, 'R1: DHCP-relay a 192.168.100.2 szerverhez'), G(UT, 'R2: van visszaút a kliensek hálózatába'),
      G(KL('PC1'), 'PC1 a távoli szervertől kapott címet'), G(KL('PC2'), 'PC2 a távoli szervertől kapott címet'), G(PINGSZ, 'PC1 eléri a szervert')],
    magyarazat: [f.magyarazat[0], RELAYM, f.magyarazat[2], COMMIT],
  });
}(typeof window !== 'undefined' ? window : globalThis));
