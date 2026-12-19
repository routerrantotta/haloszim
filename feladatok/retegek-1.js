/*
 * Haloszim feladat: Hálózati réteg 1 – ARP és ping (retegek-1) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1, PC2 – SW1 – R1 – SRV. Véletlen változatban a két PC címe változik.
 */
(function (g) {
  var SRV = '192.168.20.10';

  var VALTOZOK = { I: { tipus: 'szam', alap: 5, min: 20, max: 99 }, V: { tipus: 'szam', alap: 15, min: 100, max: 199 } };

  var CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.10.{I}/24', atjaro: '192.168.10.1', hova: 'irodai hálózat' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.10.{V}/24', atjaro: '192.168.10.1', hova: 'irodai hálózat' },
    { eszkoz: 'SRV', interfesz: 'Fa0', ip: SRV + '/24', atjaro: '192.168.20.1', hova: 'szerver hálózat' },
  ];

  function topologia(lan, szerver) {
    return {
      meret: { szel: 900, mag: 520 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 412, y: 70, felirat: 'balra' },
        { nev: 'SRV', tipus: 'pc', modell: 'szerver', x: 700, y: 70 },
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 412, y: 220 },
        { nev: 'PC1', tipus: 'pc', x: 280, y: 380 },
        { nev: 'PC2', tipus: 'pc', x: 540, y: 380 },
      ],
      kabelek: [
        ['R1', lan, 'SW1', 'GigabitEthernet0/1'],
        ['R1', szerver, 'SRV', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
      ],
      feliratok: [
        { x: 450, y: 480, szoveg: 'irodai hálózat – 192.168.10.0/24', halvany: true },
        { x: 600, y: 140, igazit: 'start', szoveg: 'szerver hálózat\n192.168.20.0/24', halvany: true },
      ],
    };
  }

  function kiindulo(r1) {
    return {
      R1: r1,
      SRV: { ip: SRV, maszk: '255.255.255.0', atjaro: '192.168.20.1', szolgaltatasok: [{ proto: 'tcp', port: 80, nev: 'HTTP' }] },
      PC1: { ip: '192.168.10.{I}', maszk: '255.255.255.0', atjaro: '192.168.10.1' },
      PC2: { ip: '192.168.10.{V}', maszk: '255.255.255.0', atjaro: '192.168.10.1' },
    };
  }

  var CISCO_R1 = {
    portok: {
      'GigabitEthernet0/0/0': { ip: '192.168.10.1', maszk: '255.255.255.0', leiras: 'IRODA' },
      'GigabitEthernet0/0/1': { ip: '192.168.20.1', maszk: '255.255.255.0', leiras: 'SZERVER' },
    },
  };
  var MT_R1 = {
    parancsok: ['/ip address add address=192.168.10.1/24 interface=ether1', '/ip address add address=192.168.20.1/24 interface=ether2'],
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
  function PING(honnan, ip, vart) { return { tipus: 'ping', honnan: honnan, ip: ip, vart: vart !== false, db: 2 }; }
  function STAT(ip, nincs, mac) { var c = { tipus: 'arp-statikus', eszkoz: 'R1', ip: ip }; if (nincs) c.nincs = true; else if (mac) c.mac = mac; return c; }
  function IDO(port, mp) { return { tipus: 'arp-idokorlat', eszkoz: 'R1', port: port, mp: mp }; }
  function PROXY(port, be) { return { tipus: 'proxy-arp', eszkoz: 'R1', port: port, be: be }; }

  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'A próbák valódi pingekkel és az ARP-tábla vizsgálatával ellenőriznek.', kesz: { tipus: 'ellenorzes' } };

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
    L('PC1', 'Nézd meg PC1 ARP-tábláját: mit ismer eddig?', ['arp -a'],
      'Az ARP-tábla azt tárolja, melyik IP-címhez melyik MAC-cím tartozik. Még üres vagy majdnem üres: a gép még senkivel nem beszélt.',
      P('PC1', 'arp -a'), 'A PC parancssorában az arp -a listázza a táblát.'),
    L('PC1', 'Pingeld meg az átjárót (R1): PC1-ről a 192.168.10.1 címet', ['ping 192.168.10.1'],
      'A ping előtt a gép ARP-kérést küld szórással („ki az 192.168.10.1?”), a router MAC-címével válaszol. Ezért lehet az első csomag lassabb.',
      P('PC1', 'ping 192.168.10.1'), 'ping <cím>'),
    L('PC1', 'Nézd meg újra az ARP-táblát', ['arp -a'],
      'Megjelent az átjáró sora: IP-cím és MAC-cím. A bejegyzés dinamikus, vagyis a gép tanulta.',
      P('PC1', 'arp -a'), 'Ugyanaz az arp -a.'),
    L('PC1', 'Pingeld meg a szervert (192.168.20.10), amely másik hálózatban van', ['ping 192.168.20.10'],
      'A szerver másik hálózatban van, ezért a csomag az átjárónak megy. Ehhez a PC az átjáró MAC-jét használja, nem a szerverét.',
      P('PC1', 'ping 192.168.20.10'), 'ping <szerver címe>'),
    L('PC1', 'Nézd meg ismét az ARP-táblát: szerepel-e a szerver címe?', ['arp -a'],
      'Nem szerepel: a távoli gép MAC-jét a PC sosem látja. Csak ugyanazon hálózat gépeit ismeri az ARP-táblája.',
      P('PC1', 'arp -a'), 'Csak az átjáró sorát találod.'),
    L('R1', 'Nézd meg R1 ARP-tábláját', ['enable', 'show ip arp'],
      'A routernek két hálózata van, mindkettőben ismer gépeket. Az Age oszlop mutatja, hány perce tanulta a sort.',
      P('R1', 'show ip arp'), 'show ip arp'),
    L('R1', 'Írj be tévesen egy statikus ARP-sort: a szerver (192.168.20.10) legyen aaaa.bbbb.cccc MAC-címen',
      ['configure terminal', 'arp 192.168.20.10 aaaa.bbbb.cccc arpa'],
      'A statikus sor nem évül el, és nem írja felül a hálózatról tanult. Ha rossz, a router rossz MAC-re küldi a kereteket: a szerver nem kapja meg őket.',
      STAT('192.168.20.10', false, 'aaaabbbbcccc'), 'arp <ip-cím> <mac-cím> arpa'),
    L('PC1', 'Pingeld a szervert: mi történik?', ['ping 192.168.20.10'],
      'Időtúllépés: a router a hibás MAC-re küldi a kérést, a szerver nem látja. A ping a routerig eljut, mégsem ér célba.',
      P('PC1', 'ping 192.168.20.10'), 'Most nem jön válasz.'),
    L('R1', 'Töröld a hibás statikus sort, és ürítsd az ARP-gyorstárat', ['no arp 192.168.20.10 aaaa.bbbb.cccc arpa', 'end', 'clear arp-cache'],
      'A clear arp-cache a tanult (dinamikus) sorokat törli, a statikusakat nem. Ezért kellett külön a no arp.',
      [P('R1', 'clear arp-cache'), STAT('192.168.20.10', true)], 'no arp …, majd clear arp-cache'),
    L('PC2', 'Pingeld a szervert a másik géppel (PC2)', ['ping 192.168.20.10'],
      'Megint működik: a router újra megkérdezi a szerver MAC-jét, és a helyes sort tanulja meg.',
      P('PC2', 'ping 192.168.20.10'), 'Az első csomag elveszhet, amíg az ARP lezajlik.'),
    L('R1', 'Állítsd az ARP-sorok élettartamát 120 másodpercre az iroda felőli interfészen', ['configure terminal', 'interface g0/0/0', 'arp timeout 120', 'end'],
      'Ciscón a gyári érték 4 óra. Rövidebb idő gyorsabban felejti a változást (pl. cserélt gép), de több ARP-forgalmat okoz.',
      IDO('GigabitEthernet0/0/0', 120), 'interface g0/0/0, majd arp timeout 120'),
    L('R1', 'Nézd meg az interfész adatait: látszik az ARP Timeout', ['show interfaces g0/0/0'],
      'A kimenetben az „ARP Timeout 00:02:00” sor mutatja az új értéket.',
      P('R1', 'show interfaces g0/0/0'), 'show interfaces g0/0/0'),
    L('R1', 'Kapcsold ki a proxy ARP-ot az iroda felőli interfészen', ['configure terminal', 'interface g0/0/0', 'no ip proxy-arp', 'end'],
      'A proxy ARP-pal a router a saját MAC-jével válaszol olyan címekre is, amelyek másik hálózatban vannak. Hibás maszkú gépeket „megment”, de elfedi a hibát, ezért általában kikapcsolják.',
      PROXY('GigabitEthernet0/0/0', false), 'no ip proxy-arp az interfészen'),
  ];

  var MT = [
    L('PC1', 'Nézd meg PC1 ARP-tábláját: mit ismer eddig?', ['arp -a'],
      'Az ARP-tábla azt tárolja, melyik IP-címhez melyik MAC-cím tartozik. Még üres vagy majdnem üres.',
      P('PC1', 'arp -a'), 'A PC parancssorában az arp -a listázza a táblát.'),
    L('PC1', 'Pingeld meg az átjárót (R1): PC1-ről a 192.168.10.1 címet', ['ping 192.168.10.1'],
      'A ping előtt a gép ARP-kérést küld szórással, a router a MAC-címével válaszol.',
      P('PC1', 'ping 192.168.10.1'), 'ping <cím>'),
    L('PC1', 'Nézd meg újra az ARP-táblát', ['arp -a'],
      'Megjelent az átjáró sora: IP-cím és MAC-cím.', P('PC1', 'arp -a'), 'Ugyanaz az arp -a.'),
    L('PC1', 'Pingeld meg a szervert (192.168.20.10), amely másik hálózatban van', ['ping 192.168.20.10'],
      'A csomag az átjárónak megy: a PC az átjáró MAC-jét használja, nem a szerverét.',
      P('PC1', 'ping 192.168.20.10'), 'ping <szerver címe>'),
    L('PC1', 'Nézd meg ismét az ARP-táblát: szerepel-e a szerver címe?', ['arp -a'],
      'Nem szerepel: a távoli gép MAC-jét a PC sosem látja.', P('PC1', 'arp -a'), 'Csak az átjáró sorát találod.'),
    L('R1', 'Nézd meg R1 ARP-tábláját', ['/ip arp print'],
      'A D jelző a dinamikus (tanult) sort jelöli, a C pedig azt, hogy a MAC-cím ismert.',
      P('R1', '/ip arp print'), '/ip arp print'),
    L('R1', 'Írj be tévesen egy statikus ARP-sort: a szerver (192.168.20.10) legyen AA:BB:CC:DD:EE:FF MAC-címen',
      ['/ip arp add address=192.168.20.10 mac-address=AA:BB:CC:DD:EE:FF interface=ether2'],
      'A statikus sor nem évül el, és nem írja felül a hálózatról tanult. Ha rossz, a router rossz MAC-re küldi a kereteket.',
      STAT('192.168.20.10', false, 'aabbccddeeff'), '/ip arp add address=… mac-address=… interface=…'),
    L('PC1', 'Pingeld a szervert: mi történik?', ['ping 192.168.20.10'],
      'Időtúllépés: a router a hibás MAC-re küldi a kérést, a szerver nem látja.',
      P('PC1', 'ping 192.168.20.10'), 'Most nem jön válasz.'),
    L('R1', 'Töröld a hibás statikus sort', ['/ip arp remove [find address=192.168.20.10]'],
      'A find a címre keres, és a törlés csak a statikus sort érinti. A tanult (D jelzős) sort nem lehet kézzel módosítani.',
      [P('R1', '/ip arp remove'), STAT('192.168.20.10', true)], '/ip arp remove [find address=…]'),
    L('PC2', 'Pingeld a szervert a másik géppel (PC2)', ['ping 192.168.20.10'],
      'Megint működik: a router újra megkérdezi a szerver MAC-jét.', P('PC2', 'ping 192.168.20.10'), 'Az első csomag elveszhet az ARP miatt.'),
    L('R1', 'Állítsd az ARP-sorok élettartamát 2 percre az iroda felőli porton', ['/interface ethernet set ether1 arp-timeout=2m'],
      'MikroTiken az „auto” az alap, a tanult sor itt nem évül el hamar. Rövidebb idő gyorsabban felejti a változást, de több ARP-forgalmat okoz.',
      IDO('ether1', 120), '/interface ethernet set ether1 arp-timeout=…'),
    L('R1', 'Nézd meg az ethernet-portok adatait', ['/interface ethernet print detail'],
      'Az arp és az arp-timeout mező mutatja az ARP beállításait.', P('R1', '/interface ethernet print'), 'print detail'),
    L('R1', 'Kapcsold be a proxy ARP-ot az iroda felőli porton', ['/interface ethernet set ether1 arp=proxy-arp'],
      'A proxy ARP-pal a router a saját MAC-jével válaszol olyan címekre is, amelyek másik hálózatban vannak. MikroTiken gyárilag ki van kapcsolva.',
      PROXY('ether1', true), 'arp=proxy-arp'),
  ];

  var celok = function (elol, proxyBe) {
    return elol.concat([
      G(PING('PC1', SRV), 'PC1 eléri a szervert'),
      G(PING('PC2', SRV), 'PC2 eléri a szervert'),
      G(STAT(SRV, true), 'R1-en nincs hibás statikus ARP-sor a szerverhez'),
    ]);
  };

  var MAGYARAZAT = [
    'Az ARP (Address Resolution Protocol) az IP-címből MAC-címet csinál. A gép szórással kérdezi: „ki a 192.168.10.1?”, a gazdagép pedig a MAC-jével felel. Az eredményt az ARP-táblában (gyorstárban) tárolja.',
    'Másik hálózat gépéhez a PC nem a céljának, hanem az átjárónak a MAC-jét használja. A cél IP-címe a csomagban marad, a MAC-cím csak a következő ugrásig érvényes.',
    'A dinamikus sort a hálózatról tanulja a gép, és egy idő után elfelejti (Ciscón alapból 4 óra). A statikus sort kézzel adjuk meg: nem évül el, ezért hibás értéknél nehezen észrevehető hibát okoz.',
    'A ping ICMP echo kérés és válasz. Ha az ARP nem jár sikerrel, a ping el sem indul: ezért veszhet el gyakran az első csomag.',
    'A proxy ARP: a router a saját MAC-jével válaszol olyan címekre is, amelyek másik hálózatban vannak. Hibás maszkú gépet így is működésben tarthat, de elfedi a hibát.',
  ];

  regisztral(
    { azon: 'retegek-1', cim: 'Hálózati réteg 1: ARP és ping', szint: 'kezdő',
      leiras: ['Az iroda két gépe (PC1, PC2) és egy szerver (SRV) egy routeren (R1) keresztül érik el egymást.',
        'Nézd meg, hogyan talál meg a gép egy MAC-címet ARP-pal, mi kerül az ARP-táblába és mi nem, mit csinál egy rossz statikus bejegyzés, és mire jó az ARP-időkorlát és a proxy ARP.'],
      magyarazat: MAGYARAZAT },
    valtozat(CISCO, { topologia: topologia('GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'), kiindulo: kiindulo(CISCO_R1),
      celok: celok([G(IDO('GigabitEthernet0/0/0', 120), 'G0/0/0: az ARP-sorok 120 másodpercig élnek'), G(PROXY('GigabitEthernet0/0/0', false), 'G0/0/0: a proxy ARP ki van kapcsolva')]) }),
    valtozat(MT, { topologia: topologia('ether1', 'ether2'), kiindulo: kiindulo(MT_R1),
      celok: celok([G(IDO('ether1', 120), 'ether1: az ARP-sorok 120 másodpercig élnek'), G(PROXY('ether1', true), 'ether1: a proxy ARP be van kapcsolva')]) })
  );
})(typeof window !== 'undefined' ? window : globalThis);
