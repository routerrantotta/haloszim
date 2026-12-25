/*
 * Haloszim feladat: router-on-a-stick (roas-1) – VLAN-ok közötti útválasztás egy router egy portján.
 * A felépítés leírása: feladatok/vlan-1.js. A címek a Routerrántotta VLAN-leckéinek példáját követik.
 */
(function (g) {
  var NEVEK = ['IRODA', 'RAKTAR', 'PENZUGY', 'MARKETING', 'FEJLESZTES', 'VEZETOSEG', 'ERTEKESITES', 'HR',
    'VENDEG', 'LABOR', 'SZERVIZ', 'GYARTAS', 'LOGISZTIKA', 'OKTATAS', 'UGYFELSZOLGALAT'];
  var M = '255.255.255.0';
  var G1 = 'GigabitEthernet0/0/0';

  var cimterv = [
    { eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: M, atjaro: '192.168.{VLAN1}.1', vlan: '{VLAN1}', hova: 'SW1 Fa0/1' },
    { eszkoz: 'PC2', ip: '192.168.{VLAN2}.{H2}', maszk: M, atjaro: '192.168.{VLAN2}.1', vlan: '{VLAN2}', hova: 'SW1 Fa0/2' },
  ];

  /** A PC-k és a próbák céljai (mindkét gyártónál ugyanazok). */
  var pcCelok = [
    { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: M, atjaro: '192.168.{VLAN1}.1', szoveg: 'PC1: 192.168.{VLAN1}.{H1} /24, átjáró 192.168.{VLAN1}.1' },
    { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{VLAN2}.{H2}', maszk: M, atjaro: '192.168.{VLAN2}.1', szoveg: 'PC2: 192.168.{VLAN2}.{H2} /24, átjáró 192.168.{VLAN2}.1' },
    { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (a routeren át)' },
    { tipus: 'ping', honnan: 'PC2', cel: 'PC1', vart: true, szoveg: 'Ping PC2 → PC1 megy' },
    { tipus: 'szoras', honnan: 'PC1', elerje: [], neErje: ['PC2'], ellenproba: true, szoveg: 'Ellenpróba: PC1 szórása (broadcast) nem jut át PC2-höz – a VLAN-ok külön maradtak' },
  ];

  /** A PC-k beállításának bemutatója (mindkét gyártónál ugyanaz). */
  var pcBemutato = [
    {
      hol: 'eszkoz', eszkoz: 'PC1',
      szoveg: 'Jöhetnek a PC-k: kattints PC1-re.',
      miert: 'Most az IP-cím mellé átjáró is kell: ide küldi a gép a másik hálózatba szánt csomagokat.',
      kesz: { tipus: 'kivalasztva', eszkoz: 'PC1' },
    },
    {
      hol: 'pc', eszkoz: 'PC1',
      szoveg: 'IP-cím: 192.168.{VLAN1}.{H1}, maszk: 255.255.255.0, átjáró: 192.168.{VLAN1}.1, majd Mentés.',
      miert: 'Az átjáró a router címe a PC saját VLAN-jában.',
      kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: M, atjaro: '192.168.{VLAN1}.1' },
    },
    {
      hol: 'panel',
      szoveg: 'PC2-t is állítsd be a címterv szerint (IP-cím, maszk, átjáró).',
      miert: 'PC2 másik VLAN-ban van, ezért másik hálózat és másik átjáró tartozik hozzá.',
      kesz: { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{VLAN2}.{H2}', maszk: M, atjaro: '192.168.{VLAN2}.1' },
    },
    {
      hol: 'terminal', eszkoz: 'PC1',
      szoveg: 'PC1 parancssorában: `ping 192.168.{VLAN2}.{H2}` (ez PC2), és figyeld a rajzot!',
      miert: 'A csomag felmegy a routerhez {VLAN1|es} címkével, és {VLAN2|es} címkével jön vissza – ugyanazon a kábelen. '
        + 'Ezért hívják router-on-a-stick-nek (router egy pálcán).',
      be: ['ping 192.168.{VLAN2}.{H2}'],
      kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
    },
    {
      hol: 'ellenorzes',
      szoveg: 'Kész a hálózat! Nyomd meg az Ellenőrzés gombot.',
      miert: 'Az ellenőrzés valódi pingekkel nézi meg, hogy megy-e a forgalom a két VLAN között.',
      kesz: { tipus: 'ellenorzes' },
    },
  ];

  function topologia(sw1, sw2, tr, r) {
    return {
      meret: { szel: 800, mag: 400 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 520, y: 40 },
        { nev: 'SW1', tipus: 'switch', x: 250, y: 165 },
        { nev: 'PC1', tipus: 'pc', x: 150, y: 290 },
        { nev: 'PC2', tipus: 'pc', x: 500, y: 290 },
      ],
      kabelek: [
        ['SW1', sw1, 'PC1', 'FastEthernet0'],
        ['SW1', sw2, 'PC2', 'FastEthernet0'],
        ['SW1', tr, 'R1', r],
      ],
    };
  }

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'roas-1',
    tipus: 'VLAN',
    cim: 'Router-on-a-stick (VLAN-ok közötti forgalom)',
    szint: 'középhaladó',
    valtozok: {
      VLAN1: { tipus: 'szam', alap: 10, min: 2, max: 90 },
      VLAN2: { tipus: 'szam', alap: 20, min: 2, max: 90, kulonbozik: ['VLAN1'] },
      NEV1: { tipus: 'lista', alap: 'IRODA', lista: NEVEK },
      NEV2: { tipus: 'lista', alap: 'RAKTAR', lista: NEVEK, kulonbozik: ['NEV1'] },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
    },
    leiras: [
      'PC1 {VLAN1|aes} VLAN-ban ({NEV1}), PC2 {VLAN2|aes} VLAN-ban ({NEV2}) legyen. A két VLAN két külön hálózat: '
        + 'közöttük csak router tud forgalmat átvinni.',
      'R1 egyetlen kábellel kapcsolódik SW1-hez (Gi0/2 – G0/0/0). Ezen a kábelen mindkét VLAN megy (trunk), a routeren '
        + 'pedig VLAN-onként egy al-interfész kapja meg az átjáró címét (192.168.VLAN.1).',
    ],
    lepesek: [
      {
        cel: 'SW1-en legyen {VLAN1|es} VLAN {NEV1} néven és {VLAN2|es} VLAN {NEV2} néven; Fa0/1 access port {VLAN1|aes}, Fa0/2 access port {VLAN2|aes} VLAN-ban.',
        parancsok: '`vlan {VLAN1}`, `name {NEV1}`, `vlan {VLAN2}`, `name {NEV2}`, `interface fa0/1`, `switchport mode access`, `switchport access vlan {VLAN1}`, '
          + '`interface fa0/2`, `switchport mode access`, `switchport access vlan {VLAN2}`',
        tippek: ['Előbb a VLAN-ok, utána portonként az üzemmód és a VLAN száma.'],
      },
      {
        cel: 'SW1 router felé néző portja (Gi0/2) vigye át mindkét VLAN forgalmát.',
        parancsok: '`interface gi0/2`, `switchport mode trunk`',
        tippek: [
          'A router nem egyezkedik a trunkról (DTP), ezért a switch oldalán kifejezetten be kell állítani.',
          'A port üzemmódját állítsd trunkra.',
        ],
      },
      {
        cel: 'R1 fizikai portja (G0/0/0) legyen bekapcsolva, és kapjon VLAN-onként egy al-interfészt a megfelelő átjárócímmel.',
        parancsok: 'R1-en: `interface g0/0/0`, `no shutdown`, `interface g0/0/0.{VLAN1}`, `encapsulation dot1Q {VLAN1}`, `ip address 192.168.{VLAN1}.1 255.255.255.0`, '
          + '`interface g0/0/0.{VLAN2}`, `encapsulation dot1Q {VLAN2}`, `ip address 192.168.{VLAN2}.1 255.255.255.0`',
        tippek: [
          'Az al-interfész neve a fizikai port neve, pont, majd egy szám (érdemes a VLAN számát használni).',
          'A sorrend számít: előbb mondd meg, melyik VLAN-címkét figyelje (`encapsulation`), csak utána adj neki IP-címet.',
          'A router portjai gyárilag le vannak kapcsolva: a fizikai portot kell bekapcsolni.',
        ],
      },
      {
        cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet, maszkot és átjárót.',
        parancsok: 'Kattints a PC-re, töltsd ki a három mezőt, majd Mentés.',
        tippek: ['Az átjáró a router al-interfészének címe a PC VLAN-jában.'],
      },
      {
        cel: 'Ellenőrizd, hogy PC1 eléri PC2-t a routeren keresztül.',
        parancsok: 'R1-en: `show ip interface brief`, `show ip route`; PC1-en: `ping 192.168.{VLAN2}.{H2}`. Végül: Ellenőrzés.',
        tippek: ['Ha nem megy, haladj sorban: VLAN-ok a switchen, trunk, router portjai, végül a PC átjárója.'],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW1',
        szoveg: 'Kezdjük a switchcsel: kattints SW1-re.',
        miert: 'Előbb a VLAN-oknak és a portoknak kell a helyükre kerülniük, utána jöhet a router.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Lépj be a konfigurációs módba: `enable`, majd `configure terminal`.',
        miert: 'Beállítani csak a globális konfigurációs módban lehet.',
        be: ['enable', 'configure terminal'],
        kesz: { tipus: 'mod', eszkoz: 'SW1', mod: 'konfig' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'A VLAN-ok: `vlan {VLAN1}`, `name {NEV1}`, `vlan {VLAN2}`, `name {NEV2}`.',
        miert: 'A switch csak létező VLAN forgalmát viszi.',
        be: ['vlan {VLAN1}', 'name {NEV1}', 'vlan {VLAN2}', 'name {NEV2}'],
        kesz: [
          { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN1}', nev: '{NEV1}' },
          { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN2}', nev: '{NEV2}' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'A PC-k portjai: `interface fa0/1`, `switchport mode access`, `switchport access vlan {VLAN1}`, majd `interface fa0/2`, `switchport mode access`, `switchport access vlan {VLAN2}`.',
        miert: 'Az access port egyetlen VLAN-hoz tartozik, és a PC felé címke nélkül küld.',
        be: ['interface fa0/1', 'switchport mode access', 'switchport access vlan {VLAN1}', 'interface fa0/2', 'switchport mode access', 'switchport access vlan {VLAN2}'],
        kesz: [
          { tipus: 'access-port', eszkoz: 'SW1', port: 'FastEthernet0/1', vlan: '{VLAN1}' },
          { tipus: 'access-port', eszkoz: 'SW1', port: 'FastEthernet0/2', vlan: '{VLAN2}' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'A router felé néző port legyen trunk: `interface gi0/2`, `switchport mode trunk`.',
        miert: 'Egy kábelen mindkét VLAN forgalma megy, 802.1Q-címkével megjelölve.',
        be: ['interface gi0/2', 'switchport mode trunk'],
        kesz: { tipus: 'trunk', eszkoz: 'SW1', port: 'GigabitEthernet0/2' },
      },
      {
        hol: 'eszkoz', eszkoz: 'R1',
        szoveg: 'Most a router: kattints R1-re.',
        miert: 'A két VLAN között a router fogja átvinni a csomagokat.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Kapcsold be a fizikai portot: `enable`, `configure terminal`, `interface g0/0/0`, `no shutdown`.',
        miert: 'A fizikai porton nem lesz IP-cím, de bekapcsolva kell lennie, különben az al-interfészek sem működnek.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'no shutdown'],
        kesz: { tipus: 'mod', eszkoz: 'R1', mod: 'konfig-if', port: G1 },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Az első al-interfész: `interface g0/0/0.{VLAN1}`, `encapsulation dot1Q {VLAN1}`, `ip address 192.168.{VLAN1}.1 255.255.255.0`.',
        miert: 'Az `encapsulation dot1Q` mondja meg, melyik VLAN-címkéjű keretek tartoznak ide. Az IP-cím lesz a VLAN átjárója.',
        be: ['interface g0/0/0.{VLAN1}', 'encapsulation dot1Q {VLAN1}', 'ip address 192.168.{VLAN1}.1 255.255.255.0'],
        kesz: { tipus: 'alinterfesz', eszkoz: 'R1', port: G1, vlan: '{VLAN1}', ip: '192.168.{VLAN1}.1', maszk: M },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'A második: `interface g0/0/0.{VLAN2}`, `encapsulation dot1Q {VLAN2}`, `ip address 192.168.{VLAN2}.1 255.255.255.0`.',
        miert: 'Ugyanaz a fizikai port, másik VLAN-címke, másik hálózat.',
        be: ['interface g0/0/0.{VLAN2}', 'encapsulation dot1Q {VLAN2}', 'ip address 192.168.{VLAN2}.1 255.255.255.0'],
        kesz: { tipus: 'alinterfesz', eszkoz: 'R1', port: G1, vlan: '{VLAN2}', ip: '192.168.{VLAN2}.1', maszk: M },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Ellenőrizz: `end`, `show ip route`.',
        miert: 'Mindkét hálózat `C` (közvetlenül kapcsolt) útvonalként jelenik meg, az al-interfészek nevével.',
        be: ['end', 'show ip route'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'route'] },
      },
    ].concat(pcBemutato),
    cimterv: cimterv,
    topologia: topologia('FastEthernet0/1', 'FastEthernet0/2', 'GigabitEthernet0/2', G1),
    kiindulo: {},
    celok: [
      { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN1}', nev: '{NEV1}', szoveg: 'SW1: van {VLAN1|es} VLAN, a neve {NEV1}' },
      { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN2}', nev: '{NEV2}', szoveg: 'SW1: van {VLAN2|es} VLAN, a neve {NEV2}' },
      { tipus: 'access-port', eszkoz: 'SW1', port: 'FastEthernet0/1', vlan: '{VLAN1}', szoveg: 'SW1 Fa0/1 (PC1): access port, VLAN {VLAN1}' },
      { tipus: 'access-port', eszkoz: 'SW1', port: 'FastEthernet0/2', vlan: '{VLAN2}', szoveg: 'SW1 Fa0/2 (PC2): access port, VLAN {VLAN2}' },
      { tipus: 'trunk', eszkoz: 'SW1', port: 'GigabitEthernet0/2', szoveg: 'SW1 Gi0/2 (a router felé): trunk' },
      { tipus: 'alinterfesz', eszkoz: 'R1', port: G1, vlan: '{VLAN1}', ip: '192.168.{VLAN1}.1', maszk: M, szoveg: 'R1: al-interfész a {VLAN1|es} VLAN-hoz, címe 192.168.{VLAN1}.1' },
      { tipus: 'alinterfesz', eszkoz: 'R1', port: G1, vlan: '{VLAN2}', ip: '192.168.{VLAN2}.1', maszk: M, szoveg: 'R1: al-interfész a {VLAN2|es} VLAN-hoz, címe 192.168.{VLAN2}.1' },
    ].concat(pcCelok),
    magyarazat: [
      { cim: 'Mi a router-on-a-stick?', szoveg: ['A router egyetlen fizikai portja több VLAN átjárója lesz. A portot al-interfészekre bontjuk: mindegyik egy VLAN-címkét figyel, és saját IP-címe van. A switch oldalán a port trunk.'] },
      { cim: 'Mi történik egy pingnél?', szoveg: [[
        'PC1 látja, hogy PC2 másik hálózatban van, ezért a csomagot az átjárónak (a routernek) küldi.',
        'A switch a trunkon {VLAN1|es} címkével adja tovább, a router a .{VLAN1} al-interfészen veszi át.',
        'A router a célcím alapján a {VLAN2|es} al-interfészen küldi vissza, {VLAN2|es} címkével.',
        'A switch leveszi a címkét, és a PC2 portján adja ki.',
      ]] },
      { cim: 'Hibakeresési sorrend', szoveg: [[
        '`show vlan brief` – jó VLAN-ban vannak-e a PC-k portjai.',
        '`show interfaces trunk` – trunk-e a router felé néző port.',
        '`show ip interface brief` (R1) – up/up-e a fizikai port és az al-interfészek.',
        '`show running-config` (R1) – a jó VLAN-szám szerepel-e az `encapsulation` sorban.',
        'PC: helyes-e az átjáró.',
      ]] },
      { cim: 'Mikor nem elég?', szoveg: ['Minden VLAN-ok közötti forgalom ugyanazon az egy kábelen megy oda-vissza, ezért nagyobb hálózatban szűk keresztmetszet lehet. Ott 3. rétegbeli switchet használnak (lásd az SVI-s feladatot).'] },
    ],
    gyartok: {
      mikrotik: {
        leiras: [
          'PC1 {VLAN1|aes} VLAN-ban ({NEV1}), PC2 {VLAN2|aes} VLAN-ban ({NEV2}) legyen. SW1 és R1 is MikroTik.',
          'SW1 ether24 portja megy R1 ether1 portjára. Ezen mindkét VLAN címkével megy, a routeren pedig VLAN-onként egy '
            + 'VLAN-interfész kapja meg az átjáró címét (192.168.VLAN.1).',
        ],
        lepesek: [
          {
            cel: 'SW1 bridge VLAN-táblájában legyen {VLAN1|es} ({NEV1}) és {VLAN2|es} ({NEV2}) VLAN, ether24 címkézett taggal.',
            parancsok: '`/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether24 comment={NEV1}`, ugyanígy {VLAN2} ({NEV2})',
            tippek: ['MikroTiken a „trunk” a VLAN-táblában a tagged lista.'],
          },
          {
            cel: 'ether1 a {VLAN1|es}, ether2 a {VLAN2|es} VLAN access portja legyen, majd kapcsold be a VLAN-szűrést.',
            parancsok: '`/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged`, '
              + 'ether2: `pvid={VLAN2}`; `/interface bridge set bridge vlan-filtering=yes`',
            tippek: ['A port saját VLAN-ja a PVID. A VLAN-szűrést a végén kapcsold be.'],
          },
          {
            cel: 'R1 ether1 portján legyen VLAN-onként egy VLAN-interfész a megfelelő átjárócímmel.',
            parancsok: '`/interface vlan add name=vlan{VLAN1} vlan-id={VLAN1} interface=ether1`, `/ip address add address=192.168.{VLAN1}.1/24 interface=vlan{VLAN1}`, ugyanígy {VLAN2}',
            tippek: ['Előbb a VLAN-interfészt hozd létre, utána adj neki címet.'],
          },
          {
            cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet, maszkot és átjárót.',
            parancsok: 'Kattints a PC-re, töltsd ki a három mezőt, majd Mentés.',
            tippek: ['Az átjáró a router VLAN-interfészének címe.'],
          },
          {
            cel: 'Ellenőrizd, hogy PC1 eléri PC2-t a routeren keresztül.',
            parancsok: 'R1-en: `/ip address print`; PC1-en: `ping 192.168.{VLAN2}.{H2}`. Végül: Ellenőrzés.',
            tippek: ['Ha nem megy: VLAN-tábla, PVID, vlan-filtering, majd a router VLAN-interfészei.'],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz', eszkoz: 'SW1',
            szoveg: 'Kezdjük a switchcsel: kattints SW1-re.',
            miert: 'RouterOS-szerű parancssort kapsz; a ? vagy az F1 súgót ad.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'Vedd fel a két VLAN-t úgy, hogy ether24 címkézett tag: `/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether24 comment={NEV1}`, majd ugyanez: `vlan-ids={VLAN2} … comment={NEV2}`.',
            miert: 'A tagged lista mondja meg, melyik porton megy a VLAN 802.1Q-címkével.',
            be: ['/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether24 comment={NEV1}', '/interface bridge vlan add bridge=bridge vlan-ids={VLAN2} tagged=ether24 comment={NEV2}'],
            kesz: [
              { tipus: 'hid-vlan', eszkoz: 'SW1', vlan: '{VLAN1}', tagged: ['ether24'] },
              { tipus: 'hid-vlan', eszkoz: 'SW1', vlan: '{VLAN2}', tagged: ['ether24'] },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'A PC-k portjai: `/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged`, és ether2 a `pvid={VLAN2}` értékkel.',
            miert: 'A PVID-del kerül a PC címke nélküli kerete a jó VLAN-ba.',
            be: [
              '/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged',
              '/interface bridge port set [find interface=ether2] pvid={VLAN2} frame-types=admit-only-untagged-and-priority-tagged',
            ],
            kesz: [
              { tipus: 'hid-port', eszkoz: 'SW1', port: 'ether1', pvid: '{VLAN1}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
              { tipus: 'hid-port', eszkoz: 'SW1', port: 'ether2', pvid: '{VLAN2}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'Kapcsold be a VLAN-szűrést: `/interface bridge set bridge vlan-filtering=yes`.',
            miert: 'Amíg ki van kapcsolva, a PVID és a VLAN-tábla nem számít.',
            be: ['/interface bridge set bridge vlan-filtering=yes'],
            kesz: { tipus: 'vlan-szures', eszkoz: 'SW1', be: true },
          },
          {
            hol: 'eszkoz', eszkoz: 'R1',
            szoveg: 'Most a router: kattints R1-re.',
            miert: 'A két VLAN között a router fogja átvinni a csomagokat.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Az első VLAN-interfész: `/interface vlan add name=vlan{VLAN1} vlan-id={VLAN1} interface=ether1`, majd `/ip address add address=192.168.{VLAN1}.1/24 interface=vlan{VLAN1}`.',
            miert: 'A VLAN-interfész a Cisco al-interfészének megfelelője.',
            be: ['/interface vlan add name=vlan{VLAN1} vlan-id={VLAN1} interface=ether1', '/ip address add address=192.168.{VLAN1}.1/24 interface=vlan{VLAN1}'],
            kesz: { tipus: 'alinterfesz', eszkoz: 'R1', port: 'ether1', vlan: '{VLAN1}', ip: '192.168.{VLAN1}.1', maszk: M },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'A második: `/interface vlan add name=vlan{VLAN2} vlan-id={VLAN2} interface=ether1`, majd `/ip address add address=192.168.{VLAN2}.1/24 interface=vlan{VLAN2}`.',
            miert: 'Ugyanazon a porton másik VLAN-címke, másik hálózat.',
            be: ['/interface vlan add name=vlan{VLAN2} vlan-id={VLAN2} interface=ether1', '/ip address add address=192.168.{VLAN2}.1/24 interface=vlan{VLAN2}'],
            kesz: { tipus: 'alinterfesz', eszkoz: 'R1', port: 'ether1', vlan: '{VLAN2}', ip: '192.168.{VLAN2}.1', maszk: M },
          },
        ].concat(pcBemutato),
        cimterv: [
          Object.assign({}, cimterv[0], { hova: 'SW1 ether1' }),
          Object.assign({}, cimterv[1], { hova: 'SW1 ether2' }),
        ],
        topologia: topologia('ether1', 'ether2', 'ether24', 'ether1'),
        celok: [
          { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN1}', nev: '{NEV1}', szoveg: 'SW1: van {VLAN1|es} VLAN, a megjegyzése {NEV1}' },
          { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN2}', nev: '{NEV2}', szoveg: 'SW1: van {VLAN2|es} VLAN, a megjegyzése {NEV2}' },
          { tipus: 'access-port', eszkoz: 'SW1', port: 'ether1', vlan: '{VLAN1}', szoveg: 'SW1 ether1 (PC1): access port, VLAN {VLAN1}' },
          { tipus: 'access-port', eszkoz: 'SW1', port: 'ether2', vlan: '{VLAN2}', szoveg: 'SW1 ether2 (PC2): access port, VLAN {VLAN2}' },
          { tipus: 'trunk', eszkoz: 'SW1', port: 'ether24', vlanok: ['{VLAN1}', '{VLAN2}'], szoveg: 'SW1 ether24 (a router felé): mindkét VLAN címkével megy' },
          { tipus: 'alinterfesz', eszkoz: 'R1', port: 'ether1', vlan: '{VLAN1}', ip: '192.168.{VLAN1}.1', maszk: M, szoveg: 'R1: VLAN-interfész a {VLAN1|es} VLAN-hoz, címe 192.168.{VLAN1}.1' },
          { tipus: 'alinterfesz', eszkoz: 'R1', port: 'ether1', vlan: '{VLAN2}', ip: '192.168.{VLAN2}.1', maszk: M, szoveg: 'R1: VLAN-interfész a {VLAN2|es} VLAN-hoz, címe 192.168.{VLAN2}.1' },
        ].concat(pcCelok),
        magyarazat: [
          { cim: 'Mi a router-on-a-stick MikroTiken?', szoveg: ['A router fizikai portjára VLAN-onként egy VLAN-interfészt veszünk fel (/interface vlan), és ezek kapják az átjáró címét. A switchen a router felé néző port mindkét VLAN címkézett tagja.'] },
          { cim: 'Cisco és MikroTik megfelelők', szoveg: [['al-interfész + encapsulation dot1Q ↔ /interface vlan vlan-id=…', 'switchport mode trunk ↔ tagged=… a bridge VLAN-táblájában', 'switchport access vlan ↔ pvid=…']] },
          { cim: 'Hibakeresési sorrend', szoveg: [['`/interface bridge vlan print` (SW1) – tagged és untagged portok.', '`/interface bridge port print` – PVID.', '`/interface vlan print` és `/ip address print` (R1).', 'PC: helyes-e az átjáró.']] },
        ],
      },
    },
  });

  // ---- Juniper (Junos-szerű) változat -----------------------------------
  (function () {
    var f = g.HaloszimFeladatok[g.HaloszimFeladatok.length - 1];
    var lista = [];
    function add(hol, eszkoz, cel, be, miert, kesz, tipp) {
      var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
      lista.push({
        teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
        demo: { hol: hol, eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
      });
    }
    function L(eszkoz, cel, be, miert, kesz, tipp) { add('terminal', eszkoz, cel, be, miert, kesz, tipp); }
    // Beállítás: a „set” sorok csak a commit után lépnek életbe.
    function C(eszkoz, cel, sorok, miert, kesz, tipp) { L(eszkoz, cel, ['configure'].concat(sorok, ['commit and-quit']), miert, kesz, tipp); }
    function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
    function ip(port, cim) { return 'set interfaces ' + port + ' unit 0 family inet address ' + cim; }
    var JMAG = { cim: 'Junos röviden', szoveg: [
      'A `configure` paranccsal lépsz a konfigurációs módba. A `set` és `delete` sorok egy jelölt konfigurációt írnak: csak a `commit` után lépnek életbe (`commit and-quit`: érvényesít és kilép).',
      'Hasznos: `show route`, `show interfaces terse`, `show configuration`.',
    ] };
    var ELL = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés a beállításokat nézi, és valódi pingeket küld.', kesz: { tipus: 'ellenorzes' } };
    function atir(x) {
      return JSON.parse(JSON.stringify(x).replace(/GigabitEthernet0\/0\/|G0\/0\//g, 'ge-0/0/').replace(/FastEthernet0\/1"/g, 'ge-0/0/0"').replace(/FastEthernet0\/2"/g, 'ge-0/0/1"'));
    }

    var SWP = function (p, vlan) {
      return ['set interfaces ' + p + ' unit 0 family ethernet-switching interface-mode access',
        'set interfaces ' + p + ' unit 0 family ethernet-switching vlan members ' + vlan];
    };
    function alif(vlan) {
      return ['set interfaces ge-0/0/0 unit ' + vlan + ' vlan-id ' + vlan,
        'set interfaces ge-0/0/0 unit ' + vlan + ' family inet address 192.168.' + vlan + '.1/24'];
    }
    function alCel(vlan) { return { tipus: 'alinterfesz', eszkoz: 'R1', port: 'ge-0/0/0', vlan: vlan, ip: '192.168.' + vlan + '.1', maszk: M }; }
    add('eszkoz', 'SW1', 'Kezdjük a switchcsel: kattints SW1-re', [], 'Előbb a VLAN-oknak és a portoknak kell a helyükre kerülniük.', { tipus: 'kivalasztva', eszkoz: 'SW1' }, 'Kattints SW1-re.');
    C('SW1', 'Hozd létre a két VLAN-t', ['set vlans {NEV1} vlan-id {VLAN1}', 'set vlans {NEV2} vlan-id {VLAN2}'],
      'Junosban a VLAN-nak neve van, a száma a vlan-id.',
      [{ tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN1}', nev: '{NEV1}' }, { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN2}', nev: '{NEV2}' }], 'set vlans <név> vlan-id <szám>');
    C('SW1', 'A PC-k portjai legyenek access portok', SWP('ge-0/0/0', '{NEV1}').concat(SWP('ge-0/0/1', '{NEV2}')),
      'Az access port egyetlen VLAN-hoz tartozik, és a PC felé címke nélkül küld.',
      [{ tipus: 'access-port', eszkoz: 'SW1', port: 'ge-0/0/0', vlan: '{VLAN1}' }, { tipus: 'access-port', eszkoz: 'SW1', port: 'ge-0/0/1', vlan: '{VLAN2}' }], '… family ethernet-switching interface-mode access, vlan members <név>');
    C('SW1', 'A router felé néző port legyen trunk mindkét VLAN-nal', ['set interfaces ge-0/0/23 unit 0 family ethernet-switching interface-mode trunk',
      'set interfaces ge-0/0/23 unit 0 family ethernet-switching vlan members [ {NEV1} {NEV2} ]'],
      'Egy kábelen mindkét VLAN forgalma megy, 802.1Q-címkével megjelölve.', { tipus: 'trunk', eszkoz: 'SW1', port: 'ge-0/0/23' }, 'interface-mode trunk, vlan members [ … ]');
    add('eszkoz', 'R1', 'Most a router: kattints R1-re', [], 'A két VLAN között a router fogja átvinni a csomagokat.', { tipus: 'kivalasztva', eszkoz: 'R1' }, 'Kattints R1-re.');
    C('R1', 'Kapcsold be a VLAN-címkék kezelését, és vedd fel az első logikai egységet', ['set interfaces ge-0/0/0 vlan-tagging'].concat(alif('{VLAN1}')),
      'Junosban a Cisco al-interfészének a „unit” felel meg. A vlan-tagging engedélyezi a címkéket a porton, a vlan-id mondja meg, melyik VLAN tartozik az egységhez.',
      alCel('{VLAN1}'), 'set interfaces ge-0/0/0 vlan-tagging, unit <n> vlan-id <n>, family inet address …');
    C('R1', 'A második logikai egység', alif('{VLAN2}'), 'Ugyanaz a fizikai port, másik VLAN-címke, másik hálózat.', alCel('{VLAN2}'), 'unit <n> vlan-id <n> és cím');
    L('R1', 'Ellenőrizz a routing táblában', ['show route'], 'Mindkét hálózat Direct útvonalként jelenik meg, a logikai interfész nevével (ge-0/0/0.szám).', P('R1', 'show route'), 'show route');

    var sajat = lista.map(function (x) { return x.demo; });
    // Az „eszköz” lépésekhez nem tartozik parancs.
    sajat.forEach(function (d) { if (d.hol === 'eszkoz') { delete d.be; d.szoveg = d.szoveg.replace(/ – \w+: $/, '.'); } });
    var lepesek = lista.filter(function (x) { return x.demo.hol === 'terminal'; }).map(function (x) { return x.teendo; });
    var alapMt = f.gyartok.mikrotik;
    f.gyartok.juniper = {
      leiras: [
        'PC1 {VLAN1|aes} VLAN-ban ({NEV1}), PC2 {VLAN2|aes} VLAN-ban ({NEV2}) legyen. SW1 és R1 is Juniper.',
        'SW1 ge-0/0/23 portja megy R1 ge-0/0/0 portjára. Ezen mindkét VLAN címkével megy, a routeren pedig VLAN-onként egy logikai egység (unit) kapja meg az átjáró címét (192.168.VLAN.1).',
      ],
      lepesek: lepesek.concat(alapMt.lepesek.slice(-2).map(function (l, i) {
        return i ? { cel: l.cel, parancsok: 'R1-en: `show route`; PC1-en: `ping 192.168.{VLAN2}.{H2}`. Végül: Ellenőrzés.', tippek: ['Ha nem megy: VLAN-ok, portok, trunk, majd a router egységei.'] }
          : { cel: l.cel, parancsok: l.parancsok, tippek: ['Az átjáró a router logikai egységének címe.'] };
      })),
      bemutato: sajat.concat(pcBemutato),
      cimterv: [Object.assign({}, cimterv[0], { hova: 'SW1 ge-0/0/0' }), Object.assign({}, cimterv[1], { hova: 'SW1 ge-0/0/1' })],
      topologia: topologia('ge-0/0/0', 'ge-0/0/1', 'ge-0/0/23', 'ge-0/0/0'),
      celok: [
        { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN1}', nev: '{NEV1}', szoveg: 'SW1: van {VLAN1|es} VLAN, a neve {NEV1}' },
        { tipus: 'vlan', eszkoz: 'SW1', vlan: '{VLAN2}', nev: '{NEV2}', szoveg: 'SW1: van {VLAN2|es} VLAN, a neve {NEV2}' },
        { tipus: 'access-port', eszkoz: 'SW1', port: 'ge-0/0/0', vlan: '{VLAN1}', szoveg: 'SW1 ge-0/0/0 (PC1): access port, VLAN {VLAN1}' },
        { tipus: 'access-port', eszkoz: 'SW1', port: 'ge-0/0/1', vlan: '{VLAN2}', szoveg: 'SW1 ge-0/0/1 (PC2): access port, VLAN {VLAN2}' },
        { tipus: 'trunk', eszkoz: 'SW1', port: 'ge-0/0/23', szoveg: 'SW1 ge-0/0/23 (a router felé): trunk' },
        Object.assign(alCel('{VLAN1}'), { szoveg: 'R1: logikai egység a {VLAN1|es} VLAN-hoz, címe 192.168.{VLAN1}.1' }),
        Object.assign(alCel('{VLAN2}'), { szoveg: 'R1: logikai egység a {VLAN2|es} VLAN-hoz, címe 192.168.{VLAN2}.1' }),
      ].concat(pcCelok),
      magyarazat: [
        { cim: 'Router-on-a-stick Junosban', szoveg: ['A fizikai porton `vlan-tagging` kell, és VLAN-onként egy logikai egység (`unit`), saját `vlan-id` értékkel és IP-címmel. A switch oldalán a port trunk.'] },
        JMAG,
        { cim: 'Hibakeresési sorrend', szoveg: [['`show vlans` (SW1) – melyik port melyik VLAN-ban van.', '`show configuration interfaces` – trunk-e a router felé néző port, jó-e a vlan-id.', '`show interfaces terse` (R1) – up/up-e a port és az egységek.', 'PC: helyes-e az átjáró.']] },
      ],
    };
  }());
})(typeof window !== 'undefined' ? window : globalThis);
