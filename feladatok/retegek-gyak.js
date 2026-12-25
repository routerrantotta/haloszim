/*
 * Haloszim feladat: Hálózati réteg összefoglaló – hibakeresés (retegek-gyak) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1 – R1 – R2 – R3 – PC2 (statikus útvonalak). A gépek címe állandó.
 */
(function (g) {
  var VALTOZOK = {};

  var CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '10.1.1.10/24', atjaro: '10.1.1.1', hova: 'bal oldali hálózat' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '10.2.2.10/24', atjaro: '10.2.2.1', hova: 'jobb oldali hálózat' },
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
      PC1: { ip: '10.1.1.10', maszk: '255.255.255.0', atjaro: '10.1.1.1' },
      PC2: { ip: '10.2.2.10', maszk: '255.255.255.0', atjaro: '10.2.2.1' },
    };
  }

  // Két rejtett hiba: (1) R2 a jobb oldali hálózatot R1 felé küldi (routing-hurok), (2) R3-on hibás statikus ARP-sor PC2-höz.
  var CISCO_R = {
    R1: {
      portok: { 'GigabitEthernet0/0/0': { ip: '10.1.1.1', maszk: '255.255.255.0' }, 'GigabitEthernet0/0/1': { ip: '10.12.0.1', maszk: '255.255.255.252' } },
      statikus: [{ halozat: '10.2.2.0', maszk: '255.255.255.0', kovetkezo: '10.12.0.2' }, { halozat: '10.23.0.0', maszk: '255.255.255.252', kovetkezo: '10.12.0.2' }],
    },
    R2: {
      portok: { 'GigabitEthernet0/0/0': { ip: '10.12.0.2', maszk: '255.255.255.252' }, 'GigabitEthernet0/0/1': { ip: '10.23.0.1', maszk: '255.255.255.252' } },
      statikus: [{ halozat: '10.1.1.0', maszk: '255.255.255.0', kovetkezo: '10.12.0.1' }, { halozat: '10.2.2.0', maszk: '255.255.255.0', kovetkezo: '10.12.0.1' }],
    },
    R3: {
      portok: { 'GigabitEthernet0/0/0': { ip: '10.23.0.2', maszk: '255.255.255.252' }, 'GigabitEthernet0/0/1': { ip: '10.2.2.1', maszk: '255.255.255.0' } },
      statikus: [{ halozat: '0.0.0.0', maszk: '0.0.0.0', kovetkezo: '10.23.0.1' }],
      parancsok: ['arp 10.2.2.10 aaaa.bbbb.cccc arpa'],
    },
  };
  var MT_R = {
    R1: { parancsok: ['/ip address add address=10.1.1.1/24 interface=ether1', '/ip address add address=10.12.0.1/30 interface=ether2',
      '/ip route add dst-address=10.2.2.0/24 gateway=10.12.0.2', '/ip route add dst-address=10.23.0.0/30 gateway=10.12.0.2'] },
    R2: { parancsok: ['/ip address add address=10.12.0.2/30 interface=ether1', '/ip address add address=10.23.0.1/30 interface=ether2',
      '/ip route add dst-address=10.1.1.0/24 gateway=10.12.0.1', '/ip route add dst-address=10.2.2.0/24 gateway=10.12.0.1'] },
    R3: { parancsok: ['/ip address add address=10.23.0.2/30 interface=ether1', '/ip address add address=10.2.2.1/24 interface=ether2',
      '/ip route add dst-address=0.0.0.0/0 gateway=10.23.0.1', '/ip arp add address=10.2.2.10 mac-address=AA:BB:CC:DD:EE:FF interface=ether2'] },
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
  function UT(eszkoz, halozat, kov) { return { tipus: 'utvonal', eszkoz: eszkoz, halozat: halozat, kovetkezo: kov }; }
  function NINCSARP() { return { tipus: 'arp-statikus', eszkoz: 'R3', ip: '10.2.2.10', nincs: true }; }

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

  var CISCO = [
    L('PC1', 'Próbáld ki: eléri-e PC1 a PC2-t?', ['ping 10.2.2.10'],
      'Nem jön válasz. A hibaüzenet („TTL expired in transit”) árulkodó: valahol körbejár a csomag.',
      P('PC1', 'ping 10.2.2.10'), 'ping <cím>'),
    L('PC1', 'Derítsd ki útvonalkövetéssel, hol akad el a csomag', ['tracert 10.2.2.10'],
      'Az ugrások listája R1 és R2 címét váltogatja: a csomag R1 és R2 között pattog, amíg a TTL el nem fogy. Ez a routing-hurok jele.',
      P('PC1', 'tracert 10.2.2.10'), 'tracert <cím>'),
    L('R2', 'Nézd meg R2 routing-tábláját: merre küldi a 10.2.2.0/24 hálózatot?', ['enable', 'show ip route'],
      'A 10.2.2.0/24 következő ugrása 10.12.0.1, vagyis R1: pedig R3 felé kellene küldenie (10.23.0.2).',
      P('R2', 'show ip route'), 'show ip route'),
    L('R2', 'Javítsd az útvonalat: a 10.2.2.0/24 R3 felé (10.23.0.2) menjen', ['configure terminal', 'no ip route 10.2.2.0 255.255.255.0 10.12.0.1', 'ip route 10.2.2.0 255.255.255.0 10.23.0.2', 'end'],
      'Előbb a hibás sort kell törölni, különben mindkét útvonal a táblában marad.',
      UT('R2', '10.2.2.0/24', '10.23.0.2'), 'no ip route …, majd ip route … a jó következő ugrással'),
    L('PC1', 'Pingeld újra PC2-t: most már a hurok megszűnt, de a ping még mindig nem megy át', ['ping -n 2 10.2.2.10'],
      'Már nincs hurok, mégis időtúllépés: a hiba R3 és PC2 között van. Az útvonalkövetés a 3. ugrásig (R3-ig) elér, PC2 már nem.',
      P('PC1', 'ping -n 2 10.2.2.10'), 'A -n a csomagok száma.'),
    L('R3', 'Nézd meg R3 ARP-tábláját', ['enable', 'show ip arp'],
      'A 10.2.2.10 sor „Age” oszlopa „-”: ez statikus bejegyzés, és a MAC-címe nem PC2-é (aaaa.bbbb.cccc), ezért az R3 a keretet rossz címre küldi.',
      P('R3', 'show ip arp'), 'show ip arp'),
    L('R3', 'Töröld a hibás statikus ARP-sort, és ürítsd az ARP-gyorstárat', ['configure terminal', 'no arp 10.2.2.10 aaaa.bbbb.cccc arpa', 'end', 'clear arp-cache'],
      'Most R3 újra megkérdezi PC2 valódi MAC-jét. A clear arp-cache a statikus sort nem törölné, ezért kell a no arp.',
      [P('R3', 'clear arp-cache'), NINCSARP()], 'no arp … majd clear arp-cache'),
    L('PC2', 'Pingeld PC1-et PC2-ről', ['ping 10.1.1.10'],
      'Működik. A hiba két külön helyen volt, és csak együtt hárította el a két javítás.',
      P('PC2', 'ping 10.1.1.10'), 'ping <cím>'),
  ];

  var MT = [
    L('PC1', 'Próbáld ki: eléri-e PC1 a PC2-t?', ['ping 10.2.2.10'],
      'Nem jön válasz. A „TTL expired in transit” árulkodó: valahol körbejár a csomag.',
      P('PC1', 'ping 10.2.2.10'), 'ping <cím>'),
    L('PC1', 'Derítsd ki útvonalkövetéssel, hol akad el a csomag', ['tracert 10.2.2.10'],
      'Az ugrások R1 és R2 címét váltogatják: a csomag R1 és R2 között pattog. Ez a routing-hurok jele.',
      P('PC1', 'tracert 10.2.2.10'), 'tracert <cím>'),
    L('R2', 'Nézd meg R2 routing-tábláját: merre küldi a 10.2.2.0/24 hálózatot?', ['/ip route print'],
      'A 10.2.2.0/24 átjárója 10.12.0.1, vagyis R1: pedig R3 felé kellene küldenie (10.23.0.2).',
      P('R2', '/ip route print'), '/ip route print'),
    L('R2', 'Javítsd az útvonalat: a 10.2.2.0/24 R3 felé (10.23.0.2) menjen', ['/ip route remove [find dst-address=10.2.2.0/24]', '/ip route add dst-address=10.2.2.0/24 gateway=10.23.0.2'],
      'Előbb a hibás sort töröljük, utána vesszük fel a jót.',
      UT('R2', '10.2.2.0/24', '10.23.0.2'), '/ip route remove [find …], majd /ip route add …'),
    L('PC1', 'Pingeld újra PC2-t: a hurok megszűnt, de a ping még mindig nem megy át', ['ping -n 2 10.2.2.10'],
      'Már nincs hurok, mégis időtúllépés: a hiba R3 és PC2 között van.',
      P('PC1', 'ping -n 2 10.2.2.10'), 'A -n a csomagok száma.'),
    L('R3', 'Nézd meg R3 ARP-tábláját', ['/ip arp print'],
      'A 10.2.2.10 sor nem D jelzős, vagyis statikus, és a MAC-címe (AA:BB:CC:DD:EE:FF) nem PC2-é.',
      P('R3', '/ip arp print'), '/ip arp print'),
    L('R3', 'Töröld a hibás statikus ARP-sort', ['/ip arp remove [find address=10.2.2.10]'],
      'Most R3 újra megkérdezi PC2 valódi MAC-jét.',
      [P('R3', '/ip arp remove'), NINCSARP()], '/ip arp remove [find address=…]'),
    L('PC2', 'Pingeld PC1-et PC2-ről', ['ping 10.1.1.10'],
      'Működik. A hiba két külön helyen volt, és csak együtt hárította el a két javítás.',
      P('PC2', 'ping 10.1.1.10'), 'ping <cím>'),
  ];

  var celok = function (elol) {
    return elol.concat([
      G(UT('R2', '10.2.2.0/24', '10.23.0.2'), 'R2 a 10.2.2.0/24 hálózatot R3 felé küldi'),
      G(NINCSARP(), 'R3-on nincs hibás statikus ARP-sor PC2-höz'),
      G(PING('PC1', '10.2.2.10'), 'PC1 eléri PC2-t'),
      G(PING('PC2', '10.1.1.10'), 'PC2 eléri PC1-et'),
    ]);
  };

  var MAGYARAZAT = [
    'Routing-hurok: két router egymásra mutat egy hálózat felé. A csomag körbe-körbe jár, amíg a TTL el nem fogy. A tracert jele: két cím váltogatja egymást. A TTL nélkül az ilyen csomag örökké keringene.',
    'A ping „TTL expired in transit” üzenete hurokra utal (vagy túl kicsi TTL-re). Időtúllépés (Request timed out) mást jelent: a csomag nem ér célba vagy a válasz nem jön vissza.',
    'Rossz statikus ARP-sor: a router a hibás MAC-re küldi a kereteket, így a cél nem kapja meg őket. Az útvonalkövetés a router utolsó ugrásáig működik, a cél már nem. Az ARP-tábla (show ip arp, /ip arp print) mutatja a hibát: a statikus sor Ciscón „-” korú, MikroTiken nem D jelzős.',
    'Hibakeresési sorrend: előbb ping és útvonalkövetés (hol akad el?), utána az adott router táblái (routing, ARP).',
  ];

  regisztral(
    { azon: 'retegek-gyak', cim: 'Hálózati réteg összefoglaló: hurok és hibás ARP-sor', szint: 'haladó',
      leiras: ['PC1 és PC2 között három router van, statikus útvonalakkal – és PC1 nem éri el PC2-t. Két külön hiba van a hálózatban.',
        'Keresd meg őket ping, útvonalkövetés, routing-tábla és ARP-tábla segítségével, és javítsd ki mindkettőt.'],
      magyarazat: MAGYARAZAT },
    valtozat(CISCO, { topologia: topologia({ R1: ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'], R2: ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'], R3: ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'] }),
      kiindulo: kiindulo(CISCO_R.R1, CISCO_R.R2, CISCO_R.R3), celok: celok([]) }),
    valtozat(MT, { topologia: topologia({ R1: ['ether1', 'ether2'], R2: ['ether1', 'ether2'], R3: ['ether1', 'ether2'] }),
      kiindulo: kiindulo(MT_R.R1, MT_R.R2, MT_R.R3), celok: celok([]) })
  );
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'retegek-gyak'; })[0];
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

  var ARP = 'interfaces ge-0/0/1 unit 0 family inet address 10.2.2.1/24 arp 10.2.2.10';
  R2.push(ut('10.2.2.0/24', '10.12.0.1'));
  R3.push(ut('0.0.0.0/0', '10.23.0.1'), 'set ' + ARP + ' mac aa:bb:cc:dd:ee:ff');
  var lepesek = [eredeti(0), eredeti(1),
    L('R2', 'Nézd meg R2 routing-tábláját: merre küldi a 10.2.2.0/24 hálózatot?', ['show route'], 'A 10.2.2.0/24 következő ugrása 10.12.0.1, vagyis R1: pedig R3 felé kellene küldenie (10.23.0.2).', P('R2', 'show route'), 'show route'),
    L('R2', 'Javítsd az útvonalat: a 10.2.2.0/24 R3 felé (10.23.0.2) menjen', ['configure', 'delete routing-options static route 10.2.2.0/24', ut('10.2.2.0/24', '10.23.0.2'), 'commit'],
      'Előbb a hibás következő ugrást töröljük, különben a két cím közötti terheléselosztás maradna.', mt.bemutato[3].kesz, 'delete …, set …, commit'),
    eredeti(4),
    L('R3', 'Nézd meg R3 ARP-tábláját', ['show arp'], 'A 10.2.2.10 címhez aa:bb:cc:dd:ee:ff tartozik: ez nem PC2 MAC-je, ezért R3 rossz címre küldi a keretet.', P('R3', 'show arp'), 'show arp'),
    L('R3', 'Töröld a hibás statikus ARP-sort', ['configure', 'delete ' + ARP, 'commit'], 'A statikus sor a konfiguráció része, ezért onnan kell törölni. Utána R3 újra megkérdezi PC2 valódi MAC-jét.',
      mt.bemutato[6].kesz[1], 'delete interfaces … arp <ip>'),
    eredeti(mt.lepesek.length - 1)];
  kesz(lepesek, { topologia: topo({ R1: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' }, R2: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' }, R3: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' } }), kiindulo: Object.assign({}, mt.kiindulo, { R1: { parancsok: R1 }, R2: { parancsok: R2 }, R3: { parancsok: R3 } }), celok: mt.celok });
}(typeof window !== 'undefined' ? window : globalThis));
