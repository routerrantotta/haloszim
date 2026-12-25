/*
 * Haloszim feladat: Hálózati réteg 2 – TTL, traceroute, ICMP (retegek-2) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1 – R1 – R2 – R3 – PC2 (statikus útvonalak). Véletlen változatban a két PC címe változik.
 */
(function (g) {
  var VALTOZOK = { I: { tipus: 'szam', alap: 10, min: 20, max: 99 }, V: { tipus: 'szam', alap: 10, min: 100, max: 199 } };

  var CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '10.1.1.{I}/24', atjaro: '10.1.1.1', hova: 'bal oldali hálózat' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '10.2.2.{V}/24', atjaro: '10.2.2.1', hova: 'jobb oldali hálózat' },
  ];

  /** p: { R1: [PC1 felé, R2 felé], R2: [R1 felé, R3 felé], R3: [R2 felé, PC2 felé] } */
  function topologia(p) {
    return {
      meret: { szel: 900, mag: 330 },
      eszkozok: [
        { nev: 'PC1', tipus: 'pc', x: 40, y: 130 },
        { nev: 'R1', tipus: 'router', x: 240, y: 130 },
        { nev: 'R2', tipus: 'router', x: 430, y: 130 },
        { nev: 'R3', tipus: 'router', x: 620, y: 130 },
        { nev: 'PC2', tipus: 'pc', x: 770, y: 130 },
      ],
      kabelek: [
        ['PC1', 'FastEthernet0', 'R1', p.R1[0]],
        ['R1', p.R1[1], 'R2', p.R2[0]],
        ['R2', p.R2[1], 'R3', p.R3[0]],
        ['R3', p.R3[1], 'PC2', 'FastEthernet0'],
      ],
      feliratok: [
        { x: 140, y: 80, szoveg: '10.1.1.0/24', halvany: true },
        { x: 335, y: 80, szoveg: '10.12.0.0/30', halvany: true },
        { x: 525, y: 80, szoveg: '10.23.0.0/30', halvany: true },
        { x: 725, y: 80, szoveg: '10.2.2.0/24', halvany: true },
      ],
    };
  }

  function kiindulo(r1, r2, r3) {
    return {
      R1: r1, R2: r2, R3: r3,
      PC1: { ip: '10.1.1.{I}', maszk: '255.255.255.0', atjaro: '10.1.1.1' },
      PC2: { ip: '10.2.2.{V}', maszk: '255.255.255.0', atjaro: '10.2.2.1' },
    };
  }

  // R3-ból SZÁNDÉKOSAN hiányzik a visszaút (a bal oldali hálózatok): oda van út, visszafelé nincs.
  var CISCO_R = {
    R1: {
      portok: { 'GigabitEthernet0/0/0': { ip: '10.1.1.1', maszk: '255.255.255.0' }, 'GigabitEthernet0/0/1': { ip: '10.12.0.1', maszk: '255.255.255.252' } },
      statikus: [{ halozat: '10.2.2.0', maszk: '255.255.255.0', kovetkezo: '10.12.0.2' }, { halozat: '10.23.0.0', maszk: '255.255.255.252', kovetkezo: '10.12.0.2' }],
    },
    R2: {
      portok: { 'GigabitEthernet0/0/0': { ip: '10.12.0.2', maszk: '255.255.255.252' }, 'GigabitEthernet0/0/1': { ip: '10.23.0.1', maszk: '255.255.255.252' } },
      statikus: [{ halozat: '10.1.1.0', maszk: '255.255.255.0', kovetkezo: '10.12.0.1' }, { halozat: '10.2.2.0', maszk: '255.255.255.0', kovetkezo: '10.23.0.2' }],
    },
    R3: {
      portok: { 'GigabitEthernet0/0/0': { ip: '10.23.0.2', maszk: '255.255.255.252' }, 'GigabitEthernet0/0/1': { ip: '10.2.2.1', maszk: '255.255.255.0' } },
    },
  };
  var MT_R = {
    R1: { parancsok: ['/ip address add address=10.1.1.1/24 interface=ether1', '/ip address add address=10.12.0.1/30 interface=ether2',
      '/ip route add dst-address=10.2.2.0/24 gateway=10.12.0.2', '/ip route add dst-address=10.23.0.0/30 gateway=10.12.0.2'] },
    R2: { parancsok: ['/ip address add address=10.12.0.2/30 interface=ether1', '/ip address add address=10.23.0.1/30 interface=ether2',
      '/ip route add dst-address=10.1.1.0/24 gateway=10.12.0.1', '/ip route add dst-address=10.2.2.0/24 gateway=10.23.0.2'] },
    R3: { parancsok: ['/ip address add address=10.23.0.2/30 interface=ether1', '/ip address add address=10.2.2.1/24 interface=ether2'] },
  };

  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function PING(honnan, ip) { return { tipus: 'ping', honnan: honnan, ip: ip, vart: true, db: 2 }; }
  function UT(eszkoz, halozat) { return { tipus: 'utvonal', eszkoz: eszkoz, halozat: halozat }; }

  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'A próbák valódi pingekkel ellenőriznek.', kesz: { tipus: 'ellenorzes' } };

  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  function regisztral(alap, cisco, mikrotik) {
    var f = { tipus: 'Hálózati réteg', valtozok: VALTOZOK, cimterv: CIMTERV };
    [alap, cisco].forEach(function (o) { for (var k in o) f[k] = o[k]; });
    f.gyartok = { mikrotik: mikrotik };
    (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
  }

  var PC2IP = '10.2.2.{V}';

  var CISCO = [
    L('PC1', 'Futtass útvonalkövetést PC1-ről PC2 felé', ['tracert 10.2.2.{V}'],
      'A tracert sorban küld csomagokat 1, 2, 3 … TTL-lel. Minden router levon egyet, és ahol a TTL nullára fogy, onnan „time exceeded” üzenet jön vissza. Így derül ki az útvonal. Itt a harmadik ugrásnál megáll: csillagok jönnek.',
      P('PC1', 'tracert 10.2.2.{V}'), 'tracert <cím>'),
    L('R3', 'Nézd meg R3 routing-tábláját: mi hiányzik?', ['enable', 'show ip route'],
      'A „time exceeded” üzenetet R3 küldené PC1-nek, de nincs útvonala a bal oldali hálózatokhoz (csak a két közvetlenül kapcsolt hálózatot ismeri). Az oda-út működik, a vissza-út nem.',
      P('R3', 'show ip route'), 'show ip route'),
    L('R3', 'Pótold az útvonalat: R3 minden ismeretlen célt küldjön R2 felé (10.23.0.1) – alapértelmezett útvonal', ['configure terminal', 'ip route 0.0.0.0 0.0.0.0 10.23.0.1', 'end'],
      'Mindkét irányban kell útvonal. R3-nak elég egy alapértelmezett útvonal: a bal oldalról minden R2 felé van.',
      UT('R3', '0.0.0.0/0'), 'ip route 0.0.0.0 0.0.0.0 <következő ugrás>'),
    L('PC1', 'Pingeld PC2-t', ['ping 10.2.2.{V}'],
      'Most már van válasz. A válaszban látszik a TTL: a PC-k 128-ról indulnak, és minden router levon egyet, tehát 125-nek kell lennie.',
      P('PC1', 'ping 10.2.2.{V}'), 'ping <cím>'),
    L('PC1', 'Ismételd meg az útvonalkövetést', ['tracert 10.2.2.{V}'],
      'Három ugrás: R1, R2, R3, majd maga PC2. Minden sor egy router, a három szám a három próba ideje.',
      P('PC1', 'tracert 10.2.2.{V}'), 'tracert <cím>'),
    L('R1', 'Futtass útvonalkövetést R1-ről is', ['traceroute 10.2.2.{V}'],
      'A Cisco traceroute UDP-csomagokat küld egyre nagyobb TTL-lel, a cél pedig „port unreachable” üzenettel jelzi, hogy odaértünk.',
      P('R1', 'traceroute 10.2.2.{V}'), 'traceroute <cím>'),
    L('R1', 'Pingelj úgy, hogy a csomag TTL-je 2 legyen', ['ping 10.2.2.{V} ttl 2'],
      'A csomagot R1 küldi, R2 még továbbítja, R3-nál fogy el a TTL: R3 „time exceeded”-et küld. Az IOS ezt „&” jellel mutatja, a siker „!”, az időtúllépés „.”.',
      P('R1', 'ping 10.2.2.{V} ttl 2'), 'ping <cím> ttl <szám>'),
    L('R1', 'Pingelj nagyobb csomaggal és kevesebb ismétléssel', ['ping 10.2.2.{V} repeat 3 size 1400'],
      'A repeat az ismétlés, a size a csomag mérete bájtban. Nagy csomaggal a hibás MTU is kideríthető.',
      P('R1', 'ping 10.2.2.{V} repeat 3 size 1400'), 'ping <cím> repeat <db> size <bájt>'),
    L('R2', 'Kapcsold be R2-n az ICMP hibakeresést', ['enable', 'debug ip icmp'],
      'R2 mostantól kiírja az általa küldött és fogadott ICMP-üzeneteket.', P('R2', 'debug ip icmp'), 'debug ip icmp'),
    L('PC1', 'Pingelj úgy, hogy a csomag R2-nél járjon le', ['ping -n 1 -i 2 10.2.2.{V}'],
      'A -i a TTL, az -n a csomagok száma. R2 konzolján megjelenik a „time exceeded” üzenet, PC1 pedig „TTL expired in transit” választ kap R2 címéről.',
      P('PC1', 'ping -n 1 -i 2 10.2.2.{V}'), 'ping -n 1 -i 2 <cím>'),
    L('R2', 'Kapcsold ki a hibakeresést', ['undebug all'],
      'Éles routeren a debug nagy terhelést okozhat, ezért mindig kapcsold ki.', P('R2', 'undebug all'), 'undebug all'),
  ];

  var MT = [
    L('PC1', 'Futtass útvonalkövetést PC1-ről PC2 felé', ['tracert 10.2.2.{V}'],
      'A tracert sorban küld csomagokat 1, 2, 3 … TTL-lel. Minden router levon egyet, és ahol a TTL nullára fogy, onnan „time exceeded” üzenet jön vissza. Itt a harmadik ugrásnál megáll: csillagok jönnek.',
      P('PC1', 'tracert 10.2.2.{V}'), 'tracert <cím>'),
    L('R3', 'Nézd meg R3 routing-tábláját: mi hiányzik?', ['/ip route print'],
      'R3 nem tud válaszolni PC1-nek, mert nincs útvonala a bal oldali hálózatokhoz (csak a két közvetlenül kapcsolt hálózatot ismeri). Az oda-út működik, a vissza-út nem.',
      P('R3', '/ip route print'), '/ip route print'),
    L('R3', 'Pótold az útvonalat: R3 minden ismeretlen célt küldjön R2 felé (10.23.0.1) – alapértelmezett útvonal', ['/ip route add dst-address=0.0.0.0/0 gateway=10.23.0.1'],
      'Mindkét irányban kell útvonal. R3-nak elég egy alapértelmezett útvonal.', UT('R3', '0.0.0.0/0'), '/ip route add dst-address=… gateway=…'),
    L('PC1', 'Pingeld PC2-t', ['ping 10.2.2.{V}'],
      'Most már van válasz. A válaszban látszik a TTL: a PC-k 128-ról indulnak, minden router levon egyet.',
      P('PC1', 'ping 10.2.2.{V}'), 'ping <cím>'),
    L('PC1', 'Ismételd meg az útvonalkövetést', ['tracert 10.2.2.{V}'],
      'Három ugrás: R1, R2, R3, majd maga PC2.', P('PC1', 'tracert 10.2.2.{V}'), 'tracert <cím>'),
    L('R1', 'Futtass útvonalkövetést R1-ről is', ['/tool traceroute 10.2.2.{V}'],
      'A RouterOS egy táblát ír ugrásonként: ADDRESS, LOSS (veszteség), SENT (elküldött), LAST/AVG/BEST/WORST (idők).',
      P('R1', '/tool traceroute'), '/tool traceroute <cím>'),
    L('R1', 'Pingelj úgy, hogy a csomag TTL-je 2 legyen', ['/ping 10.2.2.{V} ttl=2 count=2'],
      'A csomag R3-nál jár le (R2 még továbbítja, R3-nál fogy el a TTL): a státusz „TTL exceeded”, a megjelenő cím pedig R3-é.',
      P('R1', '/ping'), '/ping <cím> ttl=<szám> count=<db>'),
    L('R3', 'Pingelj nagyobb csomaggal R3-ról PC1 felé', ['/ping 10.1.1.{I} count=3 size=1400'],
      'A SIZE oszlop mutatja a csomag méretét. Nagy csomaggal a hibás MTU is kideríthető.',
      P('R3', '/ping'), '/ping <cím> count=<db> size=<bájt>'),
    L('R2', 'Futtass útvonalkövetést R2-ről PC1 felé', ['/tool traceroute 10.1.1.{I}'],
      'Visszafelé is két ugrás: R1, majd PC1.', P('R2', '/tool traceroute'), '/tool traceroute <cím>'),
    L('PC2', 'Pingelj PC1 felé úgy, hogy a csomag R2-nél járjon le', ['ping -n 1 -i 2 10.1.1.{I}'],
      'A -i a TTL, az -n a csomagok száma. A válasz „TTL expired in transit”, és R2 címéről jön.',
      P('PC2', 'ping -n 1 -i 2 10.1.1.{I}'), 'ping -n 1 -i 2 <cím>'),
  ];

  var celok = [
    G(UT('R3', '0.0.0.0/0'), 'R3-nak van alapértelmezett útvonala R2 felé'),
    G(PING('PC1', PC2IP), 'PC1 eléri PC2-t'),
    G(PING('PC2', '10.1.1.{I}'), 'PC2 eléri PC1-et'),
  ];

  var MAGYARAZAT = [
    'A TTL (Time To Live) a csomag „élettartama”: minden router eggyel csökkenti, és ha nulla lesz, eldobja a csomagot, és ICMP „time exceeded” üzenetet küld a feladónak. Ez védi a hálózatot a végtelen körbe-körbe járástól (routing-hurok).',
    'A traceroute (Windowson tracert) erre épül: 1-es TTL-lel indul, ezért az első router lejáratja és visszajelez; aztán 2-essel, 3-assal, és így tovább. A visszajelzők címeiből áll össze az útvonal.',
    'Ha az útvonalkövetés egy ugrásnál csillagokat (vagy timeoutot) ír, az sokszor azt jelenti, hogy a visszaút hiányzik, nem az oda-út. A „time exceeded” válasznak is el kell jutnia a feladóhoz.',
    'A ping ICMP echo kérés és echo válasz. Az eredmény jelei Ciscón: ! siker, . időtúllépés, & a TTL lejárt, U elérhetetlen. A válaszban látott TTL-ből kiszámolható, hány routeren ment át a csomag.',
    'Ping kapcsolók: TTL beállítása (Cisco: ttl, MikroTik: ttl=, Windows: -i), csomagméret (size / -l), darabszám (repeat / count / -n).',
  ];

  regisztral(
    { azon: 'retegek-2', cim: 'Hálózati réteg 2: TTL, traceroute, ICMP', szint: 'közepes',
      leiras: ['Három router (R1, R2, R3) köti össze a két hálózatot (PC1 és PC2), statikus útvonalakkal. Valami nem működik: derítsd ki útvonalkövetéssel, mi.',
        'Utána nézd meg, mit árul el a TTL, hogyan működik a traceroute, és hogyan kérhetsz le szándékosan lejáró csomagot.'],
      magyarazat: MAGYARAZAT },
    valtozat(CISCO, { topologia: topologia({ R1: ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'], R2: ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'], R3: ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'] }),
      kiindulo: kiindulo(CISCO_R.R1, CISCO_R.R2, CISCO_R.R3), celok: celok }),
    valtozat(MT, { topologia: topologia({ R1: ['ether1', 'ether2'], R2: ['ether1', 'ether2'], R3: ['ether1', 'ether2'] }),
      kiindulo: kiindulo(MT_R.R1, MT_R.R2, MT_R.R3), celok: celok })
  );
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'retegek-2'; })[0];
  var mt = f.gyartok.mikrotik;
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c = Object.assign({}, c); c.szoveg = szoveg; return c; }
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var t = be.filter(function (s) { return s !== ''; }).map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + t, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + t, miert: miert, be: be, kesz: kesz } };
  }
  /** A MikroTik-topológia átírása: a routerek Juniperek, a portnevek a map szerint. */
  function topo(map) {
    var t = mt.topologia, routerek = {};
    var e = t.eszkozok.map(function (x) {
      if (x.tipus === 'router' && map[x.nev]) { routerek[x.nev] = 1; return Object.assign({}, x, { gyarto: 'juniper' }); }
      return x.tipus === 'pc' || x.gyarto ? x : Object.assign({}, x, { gyarto: 'cisco' });
    });
    var port = function (d, p) { return routerek[d] ? map[d][p] : p; };
    return Object.assign({}, t, { eszkozok: e, kabelek: t.kabelek.map(function (k) { return [k[0], port(k[0], k[1]), k[2], port(k[2], k[3])].concat(k.slice(4)); }) });
  }
  function kesz(lepesek, tobbi) {
    var vege = mt.bemutato[mt.bemutato.length - 1];
    f.gyartok.juniper = Object.assign({
      lepesek: lepesek.map(function (x) { return x.teendo; }),
      bemutato: lepesek.map(function (x) { return x.demo; }).concat([vege]),
    }, tobbi);
  }

  function cim(i, c) { return 'set interfaces ge-0/0/' + i + ' unit 0 family inet address ' + c; }
  function ut(cel, kov) { return 'set routing-options static route ' + cel + ' next-hop ' + kov; }
  var R1 = [cim(0, '10.1.1.1/24'), cim(1, '10.12.0.1/30'), ut('10.2.2.0/24', '10.12.0.2'), ut('10.23.0.0/30', '10.12.0.2')];
  var R2 = [cim(0, '10.12.0.2/30'), cim(1, '10.23.0.1/30'), ut('10.1.1.0/24', '10.12.0.1')];
  var R3 = [cim(0, '10.23.0.2/30'), cim(1, '10.2.2.1/24')];
  function eredeti(i) { return { teendo: mt.lepesek[i], demo: mt.bemutato[i] }; }

  R2.push(ut('10.2.2.0/24', '10.23.0.2'));
  var lepesek = [eredeti(0),
    L('R3', 'Nézd meg R3 routing-tábláját: mi hiányzik?', ['show route'], 'R3 csak a két közvetlenül kapcsolt hálózatot ismeri, ezért nem tud válaszolni PC1-nek: az oda-út működik, a vissza-út nem.', P('R3', 'show route'), 'show route'),
    L('R3', 'Pótold az útvonalat: R3 minden ismeretlen célt küldjön R2 felé (10.23.0.1)', ['configure', ut('0.0.0.0/0', '10.23.0.1'), 'commit'],
      'Mindkét irányban kell útvonal. R3-nak elég egy alapértelmezett útvonal.', mt.bemutato[2].kesz, 'set routing-options static route 0.0.0.0/0 next-hop …'),
    eredeti(3), eredeti(4),
    L('R1', 'Futtass útvonalkövetést R1-ről is', ['traceroute 10.2.2.{V}'], 'A Junos ugrásonként három próbát küld, és a három időt egy sorba írja.', P('R1', 'traceroute'), 'traceroute <cím>'),
    L('R1', 'Pingelj úgy, hogy a csomag TTL-je 2 legyen', ['ping 10.2.2.{V} ttl 2 count 2'], 'A csomag R3-nál jár le (R2 még továbbítja): a válasz „Time to live exceeded”, R3 címéről.', P('R1', 'ping'), 'ping <cím> ttl <szám> count <db>'),
    L('R3', 'Pingelj nagyobb csomaggal R3-ról PC1 felé', ['run ping 10.1.1.{I} count 3 size 1400'], 'A size az adatméret bájtban; nagy csomaggal a hibás MTU is kideríthető.', P('R3', 'run ping'), 'run ping <cím> count <db> size <bájt>'),
    L('R2', 'Futtass útvonalkövetést R2-ről PC1 felé', ['traceroute 10.1.1.{I}'], 'Visszafelé is két ugrás: R1, majd PC1.', P('R2', 'traceroute'), 'traceroute <cím>'),
    eredeti(mt.lepesek.length - 1)];
  kesz(lepesek, { topologia: topo({ R1: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' }, R2: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' }, R3: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' } }), kiindulo: Object.assign({}, mt.kiindulo, { R1: { parancsok: R1 }, R2: { parancsok: R2 }, R3: { parancsok: R3 } }), celok: mt.celok });
}(typeof window !== 'undefined' ? window : globalThis));
