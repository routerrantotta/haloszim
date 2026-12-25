/*
 * Haloszim feladat: VLAN-ok közötti routing SVI-kkel, többrétegű (L3) switchen (svi-1)
 *
 * Egy többrétegű switch (Cisco: Catalyst 3560 jellegű; MikroTik: CRS) három VLAN-t kapcsol össze úgy, hogy
 * nincs külön router: a switch maga routol a VLAN-ok között. Cisco-n ehhez SVI (interface vlan N) és
 * „ip routing” kell, MikroTiken VLAN-interfész (/interface vlan) a bridge-en és VLAN-tábla.
 *
 * A mezők leírása: feladatok/vlan-1.js és feladatok/bgp-1.js. Új céltípusok (src/feladat/ellenorzo.js):
 *   svi        – { eszkoz, vlan, ip, hossz }: az SVI / VLAN-interfész megvan, a címe jó, és működik (up/up)
 *   ip-routing – { eszkoz }: a switch routol (Ciscón az „ip routing” be van kapcsolva)
 */
(function (g) {
  var NEVEK = ['IRODA', 'RAKTAR', 'PENZUGY', 'MARKETING', 'FEJLESZTES', 'VEZETOSEG', 'ERTEKESITES', 'HR',
    'VENDEG', 'LABOR', 'SZERVIZ', 'GYARTAS', 'LOGISZTIKA', 'OKTATAS', 'UGYFELSZOLGALAT'];

  /** A három gép címe és átjárója: minden VLAN-hoz egy /24-es hálózat, az átjáró a .1 (az SVI). */
  var PC_CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{V1}.10/24', atjaro: '192.168.{V1}.1', hova: '{N1} (VLAN {V1})' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.{V2}.10/24', atjaro: '192.168.{V2}.1', hova: '{N2} (VLAN {V2})' },
    { eszkoz: 'PC3', interfesz: 'Fa0', ip: '192.168.{V3}.10/24', atjaro: '192.168.{V3}.1', hova: '{N3} (VLAN {V3})' },
  ];

  function feliratok() {
    return [
      { x: 100, y: 372, szoveg: 'VLAN {V1} – {N1}\n192.168.{V1}.0/24', halvany: true },
      { x: 320, y: 372, szoveg: 'VLAN {V2} – {N2}\n192.168.{V2}.0/24', halvany: true },
      { x: 540, y: 372, szoveg: 'VLAN {V3} – {N3}\n192.168.{V3}.0/24', halvany: true },
    ];
  }

  function topologia(portok, modell) {
    var sw = { nev: 'MLS1', tipus: 'switch', x: 164, y: 60 };
    if (modell) sw.modell = modell;
    return {
      meret: { szel: 640, mag: 420 },
      eszkozok: [
        sw,
        { nev: 'PC1', tipus: 'pc', x: 60, y: 230 },
        { nev: 'PC2', tipus: 'pc', x: 280, y: 230 },
        { nev: 'PC3', tipus: 'pc', x: 500, y: 230 },
      ],
      kabelek: [
        ['MLS1', portok[0], 'PC1', 'FastEthernet0'],
        ['MLS1', portok[1], 'PC2', 'FastEthernet0'],
        ['MLS1', portok[2], 'PC3', 'FastEthernet0'],
      ],
      feliratok: feliratok(),
    };
  }

  /** A célok: a portnevek gyártónként mások, minden más közös. */
  function celok(portok) {
    var c = [];
    [1, 2, 3].forEach(function (i) {
      c.push({ tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V' + i + '}', nev: '{N' + i + '}', szoveg: 'MLS1: van {V' + i + '|es} VLAN {N' + i + '} néven' });
    });
    [1, 2, 3].forEach(function (i) {
      c.push({ tipus: 'access-port', eszkoz: 'MLS1', port: portok[i - 1], vlan: '{V' + i + '}', szoveg: 'MLS1 ' + portok[i - 1] + ' (PC' + i + '): access port, VLAN {V' + i + '}' });
    });
    [1, 2, 3].forEach(function (i) {
      c.push({ tipus: 'svi', eszkoz: 'MLS1', vlan: '{V' + i + '}', ip: '192.168.{V' + i + '}.1', hossz: 24, szoveg: 'MLS1: a(z) {V' + i + '|es} VLAN átjárója (SVI) 192.168.{V' + i + '}.1 /24, működik' });
    });
    c.push({ tipus: 'ip-routing', eszkoz: 'MLS1', szoveg: 'MLS1 routol (a VLAN-ok között átviszi a forgalmat)' });
    [1, 2, 3].forEach(function (i) {
      c.push({ tipus: 'pc-ip', eszkoz: 'PC' + i, ip: '192.168.{V' + i + '}.10', maszk: '255.255.255.0', atjaro: '192.168.{V' + i + '}.1',
        szoveg: 'PC' + i + ': 192.168.{V' + i + '}.10 /24, átjáró 192.168.{V' + i + '}.1' });
    });
    c.push({ tipus: 'ping', honnan: 'PC1', ip: '192.168.{V2}.10', vart: true, szoveg: 'Ping PC1 → PC2 megy (két VLAN között, a switch routolja)' });
    c.push({ tipus: 'ping', honnan: 'PC2', ip: '192.168.{V3}.10', vart: true, szoveg: 'Ping PC2 → PC3 megy' });
    c.push({ tipus: 'ping', honnan: 'PC3', ip: '192.168.{V1}.10', vart: true, db: 3, szoveg: 'Ping PC3 → PC1 megy, többször egymás után is' });
    c.push({
      tipus: 'szoras', honnan: 'PC1', elerje: [], neErje: ['PC2', 'PC3'], ellenproba: true,
      szoveg: 'Ellenpróba: PC1 szórása (broadcast) nem jut át a másik két VLAN-ba (a routing nem köti össze a szórási tartományokat)',
    });
    return c;
  }

  var VALTOZOK = {
    V1: { tipus: 'szam', alap: 10, min: 2, max: 254 },
    V2: { tipus: 'szam', alap: 20, min: 2, max: 254, kulonbozik: ['V1'] },
    V3: { tipus: 'szam', alap: 30, min: 2, max: 254, kulonbozik: ['V1', 'V2'] },
    N1: { tipus: 'lista', alap: 'IRODA', lista: NEVEK },
    N2: { tipus: 'lista', alap: 'RAKTAR', lista: NEVEK, kulonbozik: ['N1'] },
    N3: { tipus: 'lista', alap: 'SZERVER', lista: NEVEK.concat(['SZERVER']), kulonbozik: ['N1', 'N2'] },
  };

  var CISCO_PORTOK = ['FastEthernet0/1', 'FastEthernet0/9', 'FastEthernet0/17'];
  var MT_PORTOK = ['ether1', 'ether9', 'ether17'];

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'svi-1',
    tipus: 'VLAN',
    cim: 'VLAN-ok közötti routing SVI-vel (többrétegű switch)',
    szint: 'közepes',
    valtozok: VALTOZOK,
    leiras: [
      'Egy kis cég három csoportja három VLAN-ban van: PC1 {V1|aes} VLAN-ban ({N1}), PC2 {V2|aes} VLAN-ban ({N2}), '
        + 'PC3 {V3|aes} VLAN-ban ({N3}). Mindhárom gép ugyanahhoz a többrétegű (L3) switchhez (MLS1) csatlakozik, külön router nincs.',
      'A VLAN-ok külön szórási tartományok, és külön IP-hálózatok is (192.168.<VLAN száma>.0/24): egymást csak routolással érhetik el. '
        + 'Most a switch fogja ezt végezni: minden VLAN-hoz kap egy „lábat” a VLAN-ban (SVI, a VLAN átjárója, a .1-es címmel), '
        + 'és a switchet routolásra kell kapcsolni.',
      'A végén bármelyik gép érje el a másik kettőt, a szórások (broadcast) viszont ne jussanak át a VLAN-ok között.',
    ],
    lepesek: [
      {
        cel: 'Az MLS1-en legyen meg a három VLAN: {V1|es} {N1}, {V2|es} {N2} és {V3|es} {N3} néven.',
        parancsok: '`enable`, `configure terminal`, `vlan {V1}`, `name {N1}`, `exit`, majd ugyanígy a {V2}-es és a {V3}-as VLAN',
        tippek: [
          'A VLAN-t globális konfigurációs módban hozod létre; a nevét a VLAN saját almódjában adod meg.',
          'Ez ugyanaz, mint a VLAN-feladatban – csak most mindhárom VLAN ugyanazon a switchen van.',
        ],
      },
      {
        cel: 'A három gép felé néző portok (Fa0/1, Fa0/9, Fa0/17) legyenek access portok a gép VLAN-jában.',
        parancsok: '`interface fa0/1`, `switchport mode access`, `switchport access vlan {V1}`; ugyanígy Fa0/9 a {V2}-es, Fa0/17 a {V3}-as VLAN-ban',
        tippek: [
          'Az üzemmódot és a VLAN-t a `switchport` paranccsal adod meg, interfész-módban.',
          'Az interface range-dzsel több portot is beállíthatsz egyszerre, de itt mindegyik más VLAN-ba megy.',
        ],
      },
      {
        cel: 'Minden VLAN-hoz hozz létre egy átjárót a switchen (SVI): a címe 192.168.<VLAN száma>.1, maszk 255.255.255.0, és működjön is (ne legyen leállítva).',
        parancsok: '`interface vlan {V1}`, `ip address 192.168.{V1}.1 255.255.255.0`, `no shutdown`; ugyanígy a {V2}-es és a {V3}-as VLAN-nal',
        tippek: [
          'Az SVI neve az `interface vlan` és a VLAN száma. Ez nem fizikai port: a VLAN „belső lába” a switchen.',
          'Az SVI csak akkor lesz up/up, ha a VLAN létezik, és van benne működő port. A `no shutdown` biztosítja, hogy az SVI nincs leállítva (a gyári Vlan1 le van állítva).',
          'Ha az SVI down/down marad, nézd meg: `show vlan brief` (van-e ilyen VLAN, van-e benne port), `show ip interface brief`.',
        ],
      },
      {
        cel: 'Kapcsold be a switchen az IP-routolást, hogy a VLAN-ok között át is vigye a forgalmat.',
        parancsok: 'Globális konfigurációs módban: `ip routing`',
        tippek: [
          'A többrétegű switch gyárilag csak kapcsol (2. réteg), a routolást külön be kell kapcsolni.',
          'Amíg ez nincs bekapcsolva, a gépek elérik a saját átjárójukat, de egymást nem.',
        ],
      },
      {
        cel: 'Minden gép kapja meg a címterv szerinti IP-címet, maszkot és alapértelmezett átjárót (a saját VLAN-jának SVI-címét).',
        parancsok: 'Kattints a PC-re, írd be az IP-címet, a maszkot és az átjárót, majd Mentés.',
        tippek: [
          'A gép az átjárónak küldi mindazt, ami nem a saját hálózatában van – ezért kell minden gépnek átjáró.',
          'Az átjáró a gép VLAN-jához tartozó SVI címe (.1).',
        ],
      },
      {
        cel: 'Győződj meg róla, hogy bármelyik gép eléri a másik kettőt, és nézd meg a switch routing tábláját.',
        parancsok: 'PC1-en: `ping 192.168.{V2}.10`, `ping 192.168.{V3}.10`; az MLS1-en: `show ip route`, `show ip interface brief`. Végül: Ellenőrzés.',
        tippek: [
          'Az első ping elveszhet az ARP miatt – ismételd meg, mielőtt hibát keresnél.',
          'A routing táblában a három VLAN-hálózat C (connected) sorként látszik, a Vlan interfészeken.',
        ],
      },
    ],
    cimterv: PC_CIMTERV.concat([
      { eszkoz: 'MLS1', interfesz: 'Vlan{V1}', ip: '192.168.{V1}.1/24', hova: '{N1} átjárója (SVI)' },
      { eszkoz: 'MLS1', interfesz: 'Vlan{V2}', ip: '192.168.{V2}.1/24', hova: '{N2} átjárója (SVI)' },
      { eszkoz: 'MLS1', interfesz: 'Vlan{V3}', ip: '192.168.{V3}.1/24', hova: '{N3} átjárója (SVI)' },
    ]),
    topologia: topologia(CISCO_PORTOK, '3560'),
    celok: celok(CISCO_PORTOK),
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'MLS1',
        szoveg: 'Kezdjük az MLS1-gyel: kattints rá a rajzon (vagy fent az MLS1 fülre).',
        miert: 'Az MLS1 egy többrétegű (L3) switch: kapcsolni is tud (2. réteg), és routolni is (3. réteg). '
          + 'Ma a routolást használjuk: a switch lesz a három VLAN közös átjárója.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'MLS1' },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Lépj be a konfigurációs módba: `enable`, majd `configure terminal`.',
        miert: 'Ugyanúgy, mint a 2960-as switcheken: a `Switch(config)#` promptnál lehet beállítani.',
        be: ['enable', 'configure terminal'],
        kesz: { tipus: 'mod', eszkoz: 'MLS1', mod: 'konfig' },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Hozd létre a három VLAN-t: `vlan {V1}`, `name {N1}`, `vlan {V2}`, `name {N2}`, `vlan {V3}`, `name {N3}`.',
        miert: 'Az SVI csak akkor működik, ha a VLAN létezik. Ezért a VLAN-okkal kezdünk.',
        be: ['vlan {V1}', 'name {N1}', 'vlan {V2}', 'name {N2}', 'vlan {V3}', 'name {N3}'],
        kesz: [
          { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V1}', nev: '{N1}' },
          { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V2}', nev: '{N2}' },
          { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V3}', nev: '{N3}' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Állítsd be a portokat: `interface fa0/1`, `switchport mode access`, `switchport access vlan {V1}`; '
          + 'ugyanígy `fa0/9` a {V2}-es, `fa0/17` a {V3}-as VLAN-nal.',
        miert: 'PC1 {V1|aes}, PC2 {V2|aes}, PC3 {V3|aes} VLAN-ba kerül. Az access port egyetlen VLAN-hoz tartozik, a gép nem is tud róla.',
        be: ['interface fa0/1', 'switchport mode access', 'switchport access vlan {V1}',
          'interface fa0/9', 'switchport mode access', 'switchport access vlan {V2}',
          'interface fa0/17', 'switchport mode access', 'switchport access vlan {V3}'],
        kesz: [
          { tipus: 'access-port', eszkoz: 'MLS1', port: 'FastEthernet0/1', vlan: '{V1}' },
          { tipus: 'access-port', eszkoz: 'MLS1', port: 'FastEthernet0/9', vlan: '{V2}' },
          { tipus: 'access-port', eszkoz: 'MLS1', port: 'FastEthernet0/17', vlan: '{V3}' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Az első átjáró: `interface vlan {V1}`, `ip address 192.168.{V1}.1 255.255.255.0`, `no shutdown`.',
        miert: 'Az SVI (Switch Virtual Interface) a VLAN „lába” a switch belsejében: ez az átjáró, a címe a VLAN hálózatában van. '
          + 'Neve `Vlan{V1}`. A `no shutdown` biztosítja, hogy az SVI nincs leállítva (a gyári Vlan1 le van állítva). Az SVI fel is jön (up/up), mert a VLAN létezik, és van benne működő port.',
        be: ['interface vlan {V1}', 'ip address 192.168.{V1}.1 255.255.255.0', 'no shutdown'],
        kesz: { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V1}', ip: '192.168.{V1}.1', hossz: 24 },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'A másik két VLAN átjárója: `interface vlan {V2}`, `ip address 192.168.{V2}.1 255.255.255.0`, `no shutdown`, '
          + 'majd `interface vlan {V3}`, `ip address 192.168.{V3}.1 255.255.255.0`, `no shutdown`.',
        miert: 'Minden VLAN-nak saját SVI-je van, mindegyik más IP-hálózatban. Az `interface vlan` kiadásakor az SVI magától létrejön.',
        be: ['interface vlan {V2}', 'ip address 192.168.{V2}.1 255.255.255.0', 'no shutdown',
          'interface vlan {V3}', 'ip address 192.168.{V3}.1 255.255.255.0', 'no shutdown'],
        kesz: [
          { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V2}', ip: '192.168.{V2}.1', hossz: 24 },
          { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V3}', ip: '192.168.{V3}.1', hossz: 24 },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Nézd meg az eredményt: `end`, majd `show ip interface brief` (röviden: `sh ip int br`).',
        miert: 'A listában a Vlan{V1}, Vlan{V2} és Vlan{V3} interfész up/up, a megadott címmel. A Vlan1 (gyári SVI) administratively down – ez rendben van.',
        be: ['end', 'show ip interface brief'],
        kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['show', 'ip', 'interface', 'brief'] },
      },
      {
        hol: 'pc', eszkoz: 'PC1',
        szoveg: 'IP-cím: 192.168.{V1}.10, maszk: 255.255.255.0, átjáró: 192.168.{V1}.1, majd Mentés.',
        miert: 'Az átjáró a VLAN SVI-jának címe. A gép mindent az átjárónak küld, ami nem a saját hálózatában van.',
        kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{V1}.10', maszk: '255.255.255.0', atjaro: '192.168.{V1}.1' },
      },
      {
        hol: 'panel',
        szoveg: 'A másik két gépet (PC2, PC3) is állítsd be a címterv szerint: az átjáró mindig a saját VLAN-juk .1-es címe.',
        miert: 'Minden VLAN külön IP-hálózat, saját átjáróval.',
        kesz: [
          { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{V2}.10', maszk: '255.255.255.0', atjaro: '192.168.{V2}.1' },
          { tipus: 'pc-ip', eszkoz: 'PC3', ip: '192.168.{V3}.10', maszk: '255.255.255.0', atjaro: '192.168.{V3}.1' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{V2}.10` (ez PC2). Figyeld a rajzot!',
        miert: 'A ping nem fog menni! A switch eléri a VLAN-okat (van lába mindegyikben), de még nem routol: a gép kérdésére az átjáró '
          + '(az SVI) válaszol az ARP-kérdésre, a csomagot viszont nem adja tovább a másik VLAN-ba. Ez a gyári állapot.',
        be: ['ping 192.168.{V2}.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{V2}.10'] },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Kapcsold be a routolást az MLS1-en: `configure terminal`, majd `ip routing`.',
        miert: 'Az `ip routing` teszi a switchet routerré is: ettől kezdve a VLAN-ok (SVI-k) között átviszi a csomagokat, a `show ip route` pedig már mutat routing táblát.',
        be: ['configure terminal', 'ip routing'],
        kesz: { tipus: 'ip-routing', eszkoz: 'MLS1' },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'Próbáld újra PC1-ről, most PC3-ra: `ping 192.168.{V3}.10`.',
        miert: 'Most megy: PC1 az átjárónak ({V1|aes} VLAN SVI-je) küldi a csomagot, a switch a routing tábla alapján a {V3|aes} VLAN-ba '
          + 'routolja, és ott az SVI ARP-pal megkeresi PC3-at. (Az első ping elveszhet az ARP miatt.)',
        be: ['ping 192.168.{V3}.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{V3}.10'] },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Nézd meg a routing táblát: `end`, majd `show ip route`.',
        miert: 'Három C (connected) sor van, mindegyik egy Vlan interfészen, és három L (local) sor a switch saját címeivel. '
          + 'Más útvonal nem kell: a három hálózat mind közvetlenül a switchhez tartozik.',
        be: ['end', 'show ip route'],
        kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['show', 'ip', 'route'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész a hálózat! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés valódi pingekkel nézi meg, hogy a gépek elérik egymást – és az ellenpróba azt, hogy a szórások nem jutnak át a VLAN-ok között.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    magyarazat: [
      {
        cim: 'Mi az SVI, és miért kell?',
        szoveg: [
          'A VLAN-ok külön szórási tartományok: a switch csak azonos VLAN-ban lévő portok között kapcsol. Két VLAN között csak routolással '
            + 'lehet forgalmat vinni, mert a két VLAN két külön IP-hálózat. Ehhez kell egy átjáró minden VLAN-ban.',
          'Régen ezt egy külön router végezte (egy kábelen, trunkön keresztül: „router-on-a-stick”). A többrétegű switchen az átjáró a switch '
            + 'belsejében van: ez az SVI (Switch Virtual Interface). Nincs hozzá kábel, port: a VLAN „belső lába”, amelynek IP-címe van. '
            + 'A VLAN gépei ezt a címet használják átjáróként.',
        ],
      },
      {
        cim: 'Miért nem megy a ping az „ip routing” előtt?',
        szoveg: [
          'A többrétegű switch gyárilag csak kapcsol. Az SVI-k címeit ismeri (a saját átjáróját a gép elérheti), de a csomagokat nem '
            + 'viszi át egyik VLAN-ból a másikba. Az `ip routing` kapcsolja be a routolást – ettől lesz a switch router is.',
          'Ez az egyik leggyakoribb hiba: minden SVI megvan, a gépek jól vannak beállítva, mégsem megy – mert elfelejtették az `ip routing`-ot.',
        ],
      },
      {
        cim: 'Miért lehet down az SVI?',
        szoveg: [[
          'A VLAN nem létezik a switchen (nincs `vlan N`) – az SVI line protocol down.',
          'A VLAN-ban nincs egyetlen működő (up) port sem – „autostate”: az SVI csak akkor up, ha van mivel kapcsolatot tartani.',
          'Az SVI le van kapcsolva (`shutdown`) – a `no shutdown` kell. A gyári Vlan1 le van kapcsolva.',
        ]],
      },
      {
        cim: 'Az átjáró a gépen',
        szoveg: [
          'A gép a saját hálózatán belül közvetlenül (ARP-pal) beszél; minden máshoz az alapértelmezett átjárót (default gateway) használja. '
            + 'A gép átjárója a saját VLAN-jának SVI-címe. Ha a gépen rossz az átjáró (pl. másik VLAN .1-es címe), a gép a saját VLAN-ján belül működik, '
            + 'de másik VLAN-ba nem jut el.',
        ],
      },
      {
        cim: 'Cisco és MikroTik – ugyanaz a cél, más parancsok',
        szoveg: [[
          'VLAN: Ciscón `vlan N` + `name`; MikroTiken sor a bridge VLAN-táblájában (a CPU-t is címkézett tagként: `tagged=bridge`).',
          'SVI: Ciscón `interface vlan N` + `ip address`; MikroTiken VLAN-interfész a bridge-en (`/interface vlan add … interface=bridge`), arra `/ip address add`.',
          'Routolás: Ciscón az `ip routing` kapcsolja be; MikroTiken alapból be van kapcsolva, nincs külön parancs.',
          'Bekapcsolás: Ciscón az SVI `no shutdown`-nal; MikroTiken a `vlan-filtering=yes` a bridge-en kapcsolja be a VLAN-okat, ezért a végén.',
          'Ellenőrzés: Ciscón `show ip interface brief`, `show ip route`; MikroTiken `/ip address print`, `/ip route print`.',
        ]],
      },
    ],
    gyartok: {
      juniper: {
        leiras: [
          'Egy kis cég három csoportja három VLAN-ban van: PC1 {V1|aes} VLAN-ban ({N1}), PC2 {V2|aes} VLAN-ban ({N2}), PC3 {V3|aes} VLAN-ban ({N3}). Mindhárom gép ugyanahhoz a Juniper EX switchhez (MLS1) csatlakozik, külön router nincs.',
          'A VLAN-ok külön szórási tartományok és külön IP-hálózatok (192.168.<VLAN száma>.0/24). A switch fogja őket routolni: minden VLAN kap egy átjárót. Junoson ez az IRB (integrated routing and bridging) interfész egy egysége (irb.N), amelyet a VLAN l3-interface beállítása köt a VLAN-hoz.',
          'A végén bármelyik gép érje el a másik kettőt, a szórások viszont ne jussanak át a VLAN-ok között.',
        ],
        lepesek: [
          {
            cel: 'Az MLS1-en legyen meg a három VLAN: {V1|es} {N1}, {V2|es} {N2} és {V3|es} {N3} néven.',
            parancsok: 'Konfigurációs módban (`configure`): `set vlans {N1} vlan-id {V1}`, `set vlans {N2} vlan-id {V2}`, `set vlans {N3} vlan-id {V3}`, majd `commit`',
            tippek: ['Junoson a VLAN-t a neve azonosítja, a száma a `vlan-id` beállítás.', 'A változás csak a `commit` után hat.'],
          },
          {
            cel: 'A három gép felé néző port (ge-0/0/0, ge-0/0/8, ge-0/0/16) legyen access port a gép VLAN-jában.',
            parancsok: '`set interfaces ge-0/0/0 unit 0 family ethernet-switching vlan members {N1}`, `set interfaces ge-0/0/8 unit 0 family ethernet-switching vlan members {N2}`, `set interfaces ge-0/0/16 unit 0 family ethernet-switching vlan members {N3}`, `commit`',
            tippek: ['A port gyárilag access üzemű, elég megadni a VLAN-tagságot (`vlan members`).', 'A VLAN-t a nevével vagy a számával is megadhatod.'],
          },
          {
            cel: 'Minden VLAN-hoz hozz létre átjárót: irb egység a 192.168.<VLAN száma>.1/24 címmel, és kösd a VLAN-hoz.',
            parancsok: '`set interfaces irb unit {V1} family inet address 192.168.{V1}.1/24`, `set vlans {N1} l3-interface irb.{V1}`, és ugyanígy a másik két VLAN, majd `commit`',
            tippek: [
              'Két dolog kell: az irb egység címe, és a VLAN-nál az `l3-interface irb.N`.',
              'Az irb egység száma bármi lehet, de átlátható, ha a VLAN száma.',
              'Ellenőrzés: `show interfaces terse` – az irb.N sor legyen up.',
            ],
          },
          {
            cel: 'Minden gép kapja meg a címterv szerinti IP-címet, maszkot és átjárót.',
            parancsok: 'Kattints a PC-re, írd be az adatokat, majd Mentés.',
            tippek: ['Az átjáró a gép VLAN-jához tartozó irb címe (.1).'],
          },
          {
            cel: 'Győződj meg róla, hogy bármelyik gép eléri a másik kettőt, és nézd meg a switch routing tábláját.',
            parancsok: 'PC1-en: `ping 192.168.{V2}.10`, `ping 192.168.{V3}.10`; az MLS1-en: `show route`. Végül: Ellenőrzés.',
            tippek: [
              'Az EX switch routolni külön bekapcsolás nélkül tud (Ciscón ehhez `ip routing` kell).',
              'A három VLAN-hálózat „Direct” útvonalként látszik, az irb egységeken.',
            ],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz',
            eszkoz: 'MLS1',
            szoveg: 'Kezdjük az MLS1-gyel: kattints rá.',
            miert: 'Az MLS1 egy Juniper EX switch: kapcsolni is tud, és routolni is. Ő lesz a három VLAN közös átjárója.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'MLS1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'A három VLAN: `configure`, `set vlans {N1} vlan-id {V1}`, `set vlans {N2} vlan-id {V2}`, `set vlans {N3} vlan-id {V3}`, `commit and-quit`.',
            miert: 'Junoson a beállítás egy „jelölt” konfigurációba kerül, és a `commit` teszi érvényessé.',
            be: ['configure', 'set vlans {N1} vlan-id {V1}', 'set vlans {N2} vlan-id {V2}', 'set vlans {N3} vlan-id {V3}', 'commit and-quit'],
            kesz: [
              { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V1}', nev: '{N1}' },
              { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V2}', nev: '{N2}' },
              { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V3}', nev: '{N3}' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'A portok: `configure`, `set interfaces ge-0/0/0 unit 0 family ethernet-switching vlan members {N1}`, `set interfaces ge-0/0/8 unit 0 family ethernet-switching vlan members {N2}`, `set interfaces ge-0/0/16 unit 0 family ethernet-switching vlan members {N3}`, `commit and-quit`.',
            miert: 'Az access port egyetlen VLAN-hoz tartozik, a gép nem is tud róla.',
            be: [
              'configure',
              'set interfaces ge-0/0/0 unit 0 family ethernet-switching vlan members {N1}',
              'set interfaces ge-0/0/8 unit 0 family ethernet-switching vlan members {N2}',
              'set interfaces ge-0/0/16 unit 0 family ethernet-switching vlan members {N3}',
              'commit and-quit',
            ],
            kesz: [
              { tipus: 'access-port', eszkoz: 'MLS1', port: 'ge-0/0/0', vlan: '{V1}' },
              { tipus: 'access-port', eszkoz: 'MLS1', port: 'ge-0/0/8', vlan: '{V2}' },
              { tipus: 'access-port', eszkoz: 'MLS1', port: 'ge-0/0/16', vlan: '{V3}' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'Az első átjáró: `configure`, `set interfaces irb unit {V1} family inet address 192.168.{V1}.1/24`, `set vlans {N1} l3-interface irb.{V1}`, `commit and-quit`.',
            miert: 'Az `irb` egység a VLAN „lába” a switchen belül (Ciscón SVI, `interface vlan`). Az `l3-interface` sor köti a VLAN-hoz.',
            be: [
              'configure',
              'set interfaces irb unit {V1} family inet address 192.168.{V1}.1/24',
              'set vlans {N1} l3-interface irb.{V1}',
              'commit and-quit',
            ],
            kesz: { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V1}', ip: '192.168.{V1}.1', hossz: 24 },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'A másik két átjáró: `configure`, `set interfaces irb unit {V2} family inet address 192.168.{V2}.1/24`, `set vlans {N2} l3-interface irb.{V2}`, `set interfaces irb unit {V3} family inet address 192.168.{V3}.1/24`, `set vlans {N3} l3-interface irb.{V3}`, `commit and-quit`.',
            miert: 'Minden VLAN külön IP-hálózat, saját átjáróval.',
            be: [
              'configure',
              'set interfaces irb unit {V2} family inet address 192.168.{V2}.1/24',
              'set vlans {N2} l3-interface irb.{V2}',
              'set interfaces irb unit {V3} family inet address 192.168.{V3}.1/24',
              'set vlans {N3} l3-interface irb.{V3}',
              'commit and-quit',
            ],
            kesz: [
              { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V2}', ip: '192.168.{V2}.1', hossz: 24 },
              { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V3}', ip: '192.168.{V3}.1', hossz: 24 },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'Nézd meg az eredményt: `show interfaces terse`.',
            miert: 'Az irb egységek up állapotúak a megadott címmel. Az irb csak akkor up, ha a VLAN-ban van működő port.',
            be: ['show interfaces terse'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['show', 'interfaces', 'terse'] },
          },
          {
            hol: 'pc',
            eszkoz: 'PC1',
            szoveg: 'IP-cím: 192.168.{V1}.10, maszk: 255.255.255.0, átjáró: 192.168.{V1}.1, majd Mentés.',
            miert: 'A gép mindent az átjárónak küld, ami nem a saját hálózatában van.',
            kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{V1}.10', maszk: '255.255.255.0', atjaro: '192.168.{V1}.1' },
          },
          {
            hol: 'panel',
            szoveg: 'A másik két gépet (PC2, PC3) is állítsd be a címterv szerint.',
            miert: 'Az átjáró mindig a saját VLAN .1-es címe.',
            kesz: [
              { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{V2}.10', maszk: '255.255.255.0', atjaro: '192.168.{V2}.1' },
              { tipus: 'pc-ip', eszkoz: 'PC3', ip: '192.168.{V3}.10', maszk: '255.255.255.0', atjaro: '192.168.{V3}.1' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V2}.10`.',
            miert: 'PC1 az átjárónak küldi a csomagot, a switch pedig átroutolja a másik VLAN-ba. Az első ping az ARP miatt elveszhet.',
            be: ['ping 192.168.{V2}.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'Nézd meg a routing táblát: `show route`.',
            miert: 'Három „Direct” és három „Local” útvonal: a hálózatok mind közvetlenül a switchhez tartoznak.',
            be: ['show route'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['show', 'route'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés valódi pingekkel nézi meg a kapcsolatot, az ellenpróba pedig azt, hogy a szórások nem jutnak át a VLAN-ok között.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: PC_CIMTERV.concat([
          { eszkoz: 'MLS1', interfesz: 'irb.{V1}', ip: '192.168.{V1}.1/24', hova: '{N1} átjárója (IRB)' },
          { eszkoz: 'MLS1', interfesz: 'irb.{V2}', ip: '192.168.{V2}.1/24', hova: '{N2} átjárója (IRB)' },
          { eszkoz: 'MLS1', interfesz: 'irb.{V3}', ip: '192.168.{V3}.1/24', hova: '{N3} átjárója (IRB)' },
        ]),
        topologia: topologia(['ge-0/0/0', 'ge-0/0/8', 'ge-0/0/16']),
        celok: celok(['ge-0/0/0', 'ge-0/0/8', 'ge-0/0/16']).filter(function (c) { return c.tipus !== 'ip-routing'; }),
        magyarazat: [
          {
            cim: 'Mi az IRB?',
            szoveg: [
              'Két VLAN között csak routolással mehet forgalom. Az IRB interfész egy egysége (irb.N) a VLAN átjárója a switchen belül – ugyanaz a szerepe, mint a Cisco SVI-nek.',
              'Két lépés köti össze: `set interfaces irb unit 10 family inet address 192.168.10.1/24` és `set vlans IRODA l3-interface irb.10`. Ha a második sor hiányzik, az irb nem tartozik VLAN-hoz, és down marad.',
            ],
          },
          {
            cim: 'Cisco és Junos',
            szoveg: [
              [
                '`vlan 10` + `name` → `set vlans IRODA vlan-id 10`',
                '`switchport access vlan 10` → `set interfaces … unit 0 family ethernet-switching vlan members IRODA`',
                '`interface vlan 10` → `irb unit 10` + `l3-interface irb.10`',
                '`ip routing` → Junoson nem kell',
                '`show ip route` → `show route`; `show ip interface brief` → `show interfaces terse`',
              ],
            ],
          },
          {
            cim: 'Miért lehet down az irb?',
            szoveg: [
              [
                'A VLAN-nál hiányzik az `l3-interface irb.N` sor.',
                'A VLAN-ban nincs egyetlen működő port sem.',
                'Az irb vagy az egysége le van tiltva (`disable`).',
                'Még nem volt `commit`.',
              ],
            ],
          },
        ],
      },
      mikrotik: {
        lepesek: [
          {
            cel: 'A switch bridge-ének VLAN-táblájában legyen meg a három VLAN ({V1|es} {N1}, {V2|es} {N2}, {V3|es} {N3} megjegyzéssel), '
              + 'és mindháromban maga a bridge (a switch processzora) címkézett tag legyen.',
            parancsok: '`/interface bridge vlan add bridge=bridge vlan-ids={V1} tagged=bridge comment={N1}`; ugyanígy a {V2}-es és a {V3}-as VLAN',
            tippek: [
              'A VLAN-tábla a bridge-hez tartozik. Itt kell a switch saját „lábát” (a bridge-et) is hozzáadni, címkézett tagként: tagged=bridge.',
              'Ez a leggyakrabban kihagyott lépés: a VLAN-interfész csak akkor kap forgalmat, ha a bridge is tagja a VLAN-nak.',
            ],
          },
          {
            cel: 'A három gép felé néző portok (ether1, ether9, ether17) legyenek access portok a gép VLAN-jában.',
            parancsok: '`/interface bridge port set [find interface=ether1] pvid={V1} frame-types=admit-only-untagged-and-priority-tagged`; '
              + 'ugyanígy az ether9 a {V2}-es, az ether17 a {V3}-as PVID-del',
            tippek: [
              'Access port MikroTiken: PVID + csak címke nélküli keretek (frame-types).',
              'A bridge-portok menüjében a `set [find interface=…]` választja ki a portot.',
            ],
          },
          {
            cel: 'Minden VLAN-hoz hozz létre egy VLAN-interfészt a bridge-en, és add neki a VLAN átjáró-címét: 192.168.<VLAN száma>.1/24.',
            parancsok: '`/interface vlan add name=vlan{V1} vlan-id={V1} interface=bridge`, `/ip address add address=192.168.{V1}.1/24 interface=vlan{V1}`; '
              + 'ugyanígy a {V2}-es és a {V3}-as VLAN-nal',
            tippek: [
              'A VLAN-interfész a switch „lába” a VLAN-ban: ez a MikroTik megfelelője az SVI-nek. Az IP-cím erre kerül, nem a bridge-re.',
              'VLAN-interfész: az interfészek menüjében, a vlan almenüben. IP-cím: az ip menü address almenüjében.',
            ],
          },
          {
            cel: 'Kapcsold be a VLAN-szűrést a bridge-en – ez az utolsó lépés, ekkor lépnek életbe a VLAN-ok.',
            parancsok: '`/interface bridge set bridge vlan-filtering=yes`',
            tippek: [
              'Amíg a VLAN-szűrés ki van kapcsolva, a bridge mindent továbbít, és a PVID meg a VLAN-tábla nem számít.',
              'A routolást nem kell külön bekapcsolni: RouterOS-ben az IP-továbbítás alapból be van kapcsolva.',
            ],
          },
          {
            cel: 'Minden gép kapja meg a címterv szerinti IP-címet, maszkot és alapértelmezett átjárót (a saját VLAN-jának átjáró-címét).',
            parancsok: 'Kattints a PC-re, írd be az IP-címet, a maszkot és az átjárót, majd Mentés.',
            tippek: [
              'A PC-k beállítása nem parancssorból megy: kattints a rajzon a gépre.',
              'Az átjáró a gép VLAN-jához tartozó VLAN-interfész címe (.1).',
            ],
          },
          {
            cel: 'Győződj meg róla, hogy bármelyik gép eléri a másik kettőt, és nézd meg a switch routing tábláját.',
            parancsok: 'PC1-en: `ping 192.168.{V2}.10`, `ping 192.168.{V3}.10`; a switchen: `/ip address print`, `/ip route print`. Végül: Ellenőrzés.',
            tippek: [
              'Az első ping elveszhet az ARP miatt – ismételd meg, mielőtt hibát keresnél.',
              'A routing táblában a három hálózat DAc (dinamikus, aktív, connect) sor, a VLAN-interfészeken.',
            ],
          },
        ],
        cimterv: PC_CIMTERV.concat([
          { eszkoz: 'MLS1', interfesz: 'vlan{V1}', ip: '192.168.{V1}.1/24', hova: '{N1} átjárója (VLAN-interfész)' },
          { eszkoz: 'MLS1', interfesz: 'vlan{V2}', ip: '192.168.{V2}.1/24', hova: '{N2} átjárója (VLAN-interfész)' },
          { eszkoz: 'MLS1', interfesz: 'vlan{V3}', ip: '192.168.{V3}.1/24', hova: '{N3} átjárója (VLAN-interfész)' },
        ]),
        topologia: topologia(MT_PORTOK),
        // A gyári (defconf) 192.168.88.1/24-es cím nélkül indul, hogy ne zavarjon.
        kiindulo: { MLS1: { ipCimek: [] } },
        celok: celok(MT_PORTOK),
        bemutato: [
          {
            hol: 'eszkoz', eszkoz: 'MLS1',
            szoveg: 'Kezdjük az MLS1-gyel: kattints rá a rajzon (vagy fent az MLS1 fülre).',
            miert: 'Az MLS1 egy MikroTik switch (RouterOS-szerű parancssor). A MikroTik switchek routolni is tudnak, külön router nem kell: '
              + 'a switch lesz a három VLAN közös átjárója.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'MLS1' },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'A VLAN-tábla: `/interface bridge vlan add bridge=bridge vlan-ids={V1} tagged=bridge comment={N1}`, majd ugyanígy a {V2}-es és a {V3}-as VLAN.',
            miert: 'A bridge VLAN-táblájában a VLAN-ok mellett a bridge maga is címkézett tag (tagged=bridge): a switch processzora így kapja meg '
              + 'a VLAN-ok forgalmát, és tudja, melyik VLAN-interfészhez tartozik. Ez a leggyakrabban kihagyott lépés.',
            be: ['/interface bridge vlan add bridge=bridge vlan-ids={V1} tagged=bridge comment={N1}',
              '/interface bridge vlan add bridge=bridge vlan-ids={V2} tagged=bridge comment={N2}',
              '/interface bridge vlan add bridge=bridge vlan-ids={V3} tagged=bridge comment={N3}'],
            kesz: [
              { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V1}', nev: '{N1}' },
              { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V2}', nev: '{N2}' },
              { tipus: 'vlan', eszkoz: 'MLS1', vlan: '{V3}', nev: '{N3}' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'A portok: `/interface bridge port set [find interface=ether1] pvid={V1} frame-types=admit-only-untagged-and-priority-tagged`, '
              + 'és ugyanígy az ether9 a {V2}-es, az ether17 a {V3}-as PVID-del.',
            miert: 'A PVID mondja meg, melyik VLAN-ba kerüljenek a portra címke nélkül érkező keretek. A frame-types csak a címke nélküli '
              + 'keretet engedi be: ez a Cisco „switchport mode access” megfelelője.',
            be: ['/interface bridge port set [find interface=ether1] pvid={V1} frame-types=admit-only-untagged-and-priority-tagged',
              '/interface bridge port set [find interface=ether9] pvid={V2} frame-types=admit-only-untagged-and-priority-tagged',
              '/interface bridge port set [find interface=ether17] pvid={V3} frame-types=admit-only-untagged-and-priority-tagged'],
            kesz: [
              { tipus: 'hid-port', eszkoz: 'MLS1', port: 'ether1', pvid: '{V1}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
              { tipus: 'hid-port', eszkoz: 'MLS1', port: 'ether9', pvid: '{V2}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
              { tipus: 'hid-port', eszkoz: 'MLS1', port: 'ether17', pvid: '{V3}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Az első átjáró: `/interface vlan add name=vlan{V1} vlan-id={V1} interface=bridge`, majd `/ip address add address=192.168.{V1}.1/24 interface=vlan{V1}`.',
            miert: 'A VLAN-interfész a switch saját „lába” a {V1|aes} VLAN-ban – a MikroTik megfelelője a Cisco SVI-jének. '
              + 'A bridge-en van (interface=bridge), a VLAN száma jelöli ki, melyik VLAN keretei jutnak hozzá. Az IP-cím erre kerül, nem a bridge-re.',
            be: ['/interface vlan add name=vlan{V1} vlan-id={V1} interface=bridge', '/ip address add address=192.168.{V1}.1/24 interface=vlan{V1}'],
            kesz: { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V1}', ip: '192.168.{V1}.1', hossz: 24 },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Ugyanez a {V2}-es VLAN-nal: `/interface vlan add name=vlan{V2} vlan-id={V2} interface=bridge`, `/ip address add address=192.168.{V2}.1/24 interface=vlan{V2}`.',
            miert: 'Minden VLAN-nak saját VLAN-interfésze van, mindegyik más IP-hálózatban.',
            be: ['/interface vlan add name=vlan{V2} vlan-id={V2} interface=bridge', '/ip address add address=192.168.{V2}.1/24 interface=vlan{V2}'],
            kesz: { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V2}', ip: '192.168.{V2}.1', hossz: 24 },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'És a {V3}-as VLAN: `/interface vlan add name=vlan{V3} vlan-id={V3} interface=bridge`, `/ip address add address=192.168.{V3}.1/24 interface=vlan{V3}`.',
            miert: 'Három VLAN, három átjáró: ezek lesznek a gépek alapértelmezett átjárói.',
            be: ['/interface vlan add name=vlan{V3} vlan-id={V3} interface=bridge', '/ip address add address=192.168.{V3}.1/24 interface=vlan{V3}'],
            kesz: { tipus: 'svi', eszkoz: 'MLS1', vlan: '{V3}', ip: '192.168.{V3}.1', hossz: 24 },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Végül kapcsold be a VLAN-szűrést: `/interface bridge set bridge vlan-filtering=yes`.',
            miert: 'A bekapcsolás pillanatában lépnek életbe a PVID-k és a VLAN-tábla. A routolást nem kell külön bekapcsolni: a RouterOS alapból továbbítja az IP-csomagokat.',
            be: ['/interface bridge set bridge vlan-filtering=yes'],
            kesz: { tipus: 'vlan-szures', eszkoz: 'MLS1', be: true },
          },
          {
            hol: 'pc', eszkoz: 'PC1',
            szoveg: 'IP-cím: 192.168.{V1}.10, maszk: 255.255.255.0, átjáró: 192.168.{V1}.1, majd Mentés.',
            miert: 'Az átjáró a VLAN-interfész címe. A gép mindent az átjárónak küld, ami nem a saját hálózatában van.',
            kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{V1}.10', maszk: '255.255.255.0', atjaro: '192.168.{V1}.1' },
          },
          {
            hol: 'panel',
            szoveg: 'A másik két gépet (PC2, PC3) is állítsd be a címterv szerint: az átjáró mindig a saját VLAN-juk .1-es címe.',
            miert: 'Minden VLAN külön IP-hálózat, saját átjáróval.',
            kesz: [
              { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{V2}.10', maszk: '255.255.255.0', atjaro: '192.168.{V2}.1' },
              { tipus: 'pc-ip', eszkoz: 'PC3', ip: '192.168.{V3}.10', maszk: '255.255.255.0', atjaro: '192.168.{V3}.1' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{V3}.10` (ez PC3). Figyeld a rajzot!',
            miert: 'PC1 az átjárónak ({V1|aes} VLAN-interfésze) küldi a csomagot; a switch a routing tábla alapján a {V3|aes} VLAN-ba routolja, '
              + 'és ott ARP-pal megkeresi PC3-at. (Az első ping elveszhet az ARP miatt.)',
            be: ['ping 192.168.{V3}.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{V3}.10'] },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Nézd meg a switch routing tábláját: `/ip route print`.',
            miert: 'Három DAc sor van (D = dinamikus, A = aktív, c = connect): a három VLAN-hálózat, mindegyik a saját VLAN-interfészén. '
              + 'Más útvonal nem kell: mindhárom közvetlenül a switchhez tartozik.',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész a hálózat! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés valódi pingekkel nézi meg, hogy a gépek elérik egymást – az ellenpróba pedig azt, hogy a szórások nem jutnak át a VLAN-ok között.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
