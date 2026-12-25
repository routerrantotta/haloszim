/*
 * Haloszim feladat: Dinamikus forgalomirányítás – BGP alapok, három autonóm rendszer (bgp-1)
 *
 * Három router, három AS (65001, 65002, 65003), háromszögben: mindegyik mögött egy LAN egy PC-vel.
 * A routerek közötti linkek és a LAN-ok címei ki vannak osztva. R3-at (AS 65003) „egy kolléga már
 * beállította” – de a saját hálózatát rossz maszkkal hirdeti (beépített hiba).
 *
 * A tanuló dolga: eBGP-szomszédság R1-en és R2-n, a saját LAN-ok hirdetése, a hiba megtalálása R3-on,
 * az AS_PATH és a legjobb út megfigyelése (a közvetlen, egy AS-es út nyer a két AS-es ellen), végül a
 * hibatűrés: egy link kiesésekor a forgalom a hosszabb úton megy tovább.
 *
 * Gyártóváltó: Cisco (IOS-szerű, router bgp / neighbor / network) és MikroTik (RouterOS 7-szerű,
 * /routing bgp instance, /routing bgp connection, /ip firewall address-list) – a célok közösek.
 *
 * Újdonság a feladatfájlban: céltípusok bgp, bgp-szomszed, bgp-ut, és az utvonal céltípus
 * „kovetkezo” mezője (src/feladat/ellenorzo.js); a kiindulo.<router>.bgp (Cisco) és a MikroTik-router
 * kiinduló beállítása (ipCimek, cimListak, bgpPeldanyok, bgpKapcsolatok – src/feladat/betolto.js).
 * Véletlen változatban a LAN-ok harmadik bájtja változik.
 */
(function (g) {
  const PC_KIINDULO = {
    PC1: { ip: '192.168.{L1}.10', maszk: '255.255.255.0', atjaro: '192.168.{L1}.1' },
    PC2: { ip: '192.168.{L2}.10', maszk: '255.255.255.0', atjaro: '192.168.{L2}.1' },
    PC3: { ip: '192.168.{L3}.10', maszk: '255.255.255.0', atjaro: '192.168.{L3}.1' },
  };
  const PC_CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{L1}.10/24', atjaro: '192.168.{L1}.1', hova: 'LAN1 (AS 65001)' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.{L2}.10/24', atjaro: '192.168.{L2}.1', hova: 'LAN2 (AS 65002)' },
    { eszkoz: 'PC3', interfesz: 'Fa0', ip: '192.168.{L3}.10/24', atjaro: '192.168.{L3}.1', hova: 'LAN3 (AS 65003)' },
  ];
  const FELIRATOK = [
    { x: 372, y: 36, igazit: 'start', szoveg: 'LAN1\n192.168.{L1}.0/24', halvany: true },
    { x: 452, y: 150, igazit: 'start', szoveg: 'AS 65001' },
    { x: 268, y: 246, igazit: 'end', szoveg: '10.0.12.0/30' },
    { x: 492, y: 246, igazit: 'start', szoveg: '10.0.13.0/30' },
    { x: 385, y: 342, szoveg: '10.0.23.0/30' },
    { x: 150, y: 300, igazit: 'end', szoveg: 'AS 65002' },
    { x: 620, y: 300, igazit: 'start', szoveg: 'AS 65003' },
    { x: 150, y: 470, igazit: 'end', szoveg: 'LAN2\n192.168.{L2}.0/24', halvany: true },
    { x: 752, y: 470, igazit: 'end', szoveg: 'LAN3\n192.168.{L3}.0/24', halvany: true },
  ];
  const ESZKOZOK = [
    { nev: 'R1', tipus: 'router', x: 385, y: 180, felirat: 'jobbra' },
    { nev: 'R2', tipus: 'router', x: 215, y: 350, felirat: 'balra' },
    { nev: 'R3', tipus: 'router', x: 555, y: 350, felirat: 'jobbra' },
    { nev: 'PC1', tipus: 'pc', x: 300, y: 52 },
    { nev: 'PC2', tipus: 'pc', x: 160, y: 420 },
    { nev: 'PC3', tipus: 'pc', x: 600, y: 420 },
  ];

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'bgp-1',
    tipus: 'Dinamikus routing',
    cim: 'BGP alapok (eBGP, három AS)',
    szint: 'haladó',
    valtozok: {
      L1: { tipus: 'szam', alap: 10, min: 10, max: 250 },
      L2: { tipus: 'szam', alap: 20, min: 10, max: 250, kulonbozik: ['L1'] },
      L3: { tipus: 'szam', alap: 30, min: 10, max: 250, kulonbozik: ['L1', 'L2'] },
    },
    leiras: [
      'Három szolgáltató (három autonóm rendszer, AS) routere van összekötve háromszögben: R1 az AS 65001, R2 az AS 65002, '
        + 'R3 az AS 65003 routere. Mindegyik mögött egy-egy LAN van egy PC-vel. Az AS-ek közötti forgalomirányításra a BGP-t '
        + '(Border Gateway Protocol) használjuk – ez az internet „ragasztója”.',
      'A címek ki vannak osztva, a PC-k készen vannak. R3-at egy kolléga már beállította, R1 és R2 még semmit nem tud a BGP-ről. '
        + 'A feladat: építsd fel az eBGP-szomszédságokat, hirdesd meg a LAN-okat, és derítsd ki, miért nem látja senki a LAN3-at.',
      'Végül figyeld meg, melyik utat választja a BGP (és miért), és mi történik, ha kiesik egy link.',
    ],
    lepesek: [
      {
        cel: 'Vizsgáld meg a kiinduló állapotot: R1 címeit és routing tábláját, R3 meglévő BGP-beállítását és a szomszédjai '
          + 'állapotát, és győződj meg róla, hogy PC1 még nem éri el PC2-t.',
        parancsok: 'R1-en: `enable`, `show ip interface brief`, `show ip route`; R3-on: `show running-config` (a router bgp rész) és '
          + '`show ip bgp summary`; PC1-en: `ping 192.168.{L2}.10`',
        tippek: [
          'A routing táblában most csak C és L kódú sorok vannak: a router csak a saját hálózatait ismeri.',
          'R3-on a show ip bgp summary alján a szomszédok sora: az utolsó oszlop most az állapotot mutatja, nem egy számot.',
        ],
      },
      {
        cel: 'Indítsd el a BGP-t R1-en a 65001-es AS-ben, add meg kézzel a router ID-t (1.1.1.1), és állítsd be a két '
          + 'eBGP-szomszédot: R2-t (65002-es AS) és R3-at (65003-as AS) – mindkettőt a közvetlenül kapcsolt címével.',
        parancsok: '`configure terminal`, `router bgp 65001`, `bgp router-id 1.1.1.1`, `neighbor 10.0.12.2 remote-as 65002`, '
          + '`neighbor 10.0.13.2 remote-as 65003`; ellenőrzés: `do show ip bgp summary`',
        tippek: [
          'A BGP nem keresi magától a szomszédait: minden szomszédot kézzel kell megadni, a címével és az AS-ével.',
          'A szomszéd címe a túloldali router interfészének címe ugyanazon a linken (pl. 10.0.12.2).',
          'R3 már be van állítva, ezért az R1–R3 szomszédság rögtön felépül (%BGP-5-ADJCHANGE … Up).',
        ],
      },
      {
        cel: 'Állítsd be R2-t is: 65002-es AS, router ID 2.2.2.2, szomszédok R1 (65001) és R3 (65003).',
        parancsok: '`enable`, `configure terminal`, `router bgp 65002`, `bgp router-id 2.2.2.2`, '
          + '`neighbor 10.0.12.1 remote-as 65001`, `neighbor 10.0.23.2 remote-as 65003`',
        tippek: [
          'Ha elírod a szomszéd AS-számát, a szomszédság nem épül fel: a konzolon NOTIFICATION üzenet jelenik meg (peer in wrong AS).',
          'A show ip bgp summary State/PfxRcd oszlopában szám jelenti, hogy a szomszédság él (Established).',
        ],
      },
      {
        cel: 'Hirdesd meg BGP-ben R1-en a LAN1-et, R2-n a LAN2-t – pontosan a hálózat címével és maszkjával.',
        parancsok: 'R1-en: `network 192.168.{L1}.0 mask 255.255.255.0`; R2-n: `network 192.168.{L2}.0 mask 255.255.255.0`; '
          + 'utána R1-en: `do show ip bgp`, `do show ip route bgp`, PC1-en: `tracert 192.168.{L2}.10`',
        tippek: [
          'A BGP csak azt a hálózatot hirdeti, amely PONTOSAN így (címmel és maszkkal) benne van a routing táblában.',
          'A show ip bgp kimenetében a *> jelzi az érvényes és legjobb utat; a Path oszlop az AS_PATH.',
          'A routing táblában a BGP-útvonalak B kóddal, 20-as adminisztratív távolsággal jelennek meg.',
        ],
      },
      {
        cel: 'Derítsd ki, miért nem jelenik meg a LAN3 egyik router BGP-táblájában sem, és javítsd ki R3 beállítását.',
        parancsok: 'R3-on: `show running-config` (network 192.168.0.0 mask 255.255.0.0 – rossz maszk!), majd `configure terminal`, '
          + '`router bgp 65003`, `no network 192.168.0.0 mask 255.255.0.0`, `network 192.168.{L3}.0 mask 255.255.255.0`; '
          + 'ellenőrzés R2-n: `do show ip bgp`',
        tippek: [
          'A LAN3 a routing táblában /24-es; a BGP-ben megadott hálózat maszkja ettől eltér, így nincs pontos egyezés.',
          'A hibás sort a no alakkal törölheted, utána add meg a jót.',
        ],
      },
      {
        cel: 'Figyeld meg R1-en, hány út ismert a LAN2 felé, melyik a legjobb és miért: hasonlítsd össze a két út AS_PATH-ját.',
        parancsok: 'R1-en: `do show ip bgp`, `do show ip bgp 192.168.{L2}.0`',
        tippek: [
          'A közvetlen út AS_PATH-ja egyetlen AS (65002), a másiké kettő (65003 65002): a rövidebb AS_PATH nyer.',
          'A részletes kimenetben a „best” szó jelzi a legjobb utat; a másik tartalék, de érvényes.',
          'R1 saját LAN-jának útja nem jön vissza hozzá: az AS_PATH-ban ott lenne a 65001, ezért a router eldobná (hurokvédelem).',
        ],
      },
      {
        cel: 'Próbáld ki a hibatűrést: kapcsold le R1-en az R2 felé néző interfészt, nézd meg, merre megy most a LAN2 felé a forgalom, '
          + 'majd kapcsold vissza az interfészt.',
        parancsok: 'R1-en: `interface g0/0/1`, `shutdown`, `do show ip bgp`; PC1-en: `ping 192.168.{L2}.10`; '
          + 'végül R1-en: `no shutdown`',
        tippek: [
          'A közvetlenül kapcsolt eBGP-szomszédság az interfész leesésekor azonnal bomlik (%BGP-5-ADJCHANGE … Down Interface flap).',
          'A tartalék út (R3-on át) már ott volt a táblában, ezért a váltás azonnali.',
          'Visszakapcsolás után néhány másodperc, és újra a rövidebb út a legjobb.',
        ],
      },
      {
        cel: 'Végső ellenőrzés: mindhárom PC érje el a másik kettőt.',
        parancsok: 'PC1-en: `ping 192.168.{L2}.10`, `ping 192.168.{L3}.10`; PC2-n: `ping 192.168.{L3}.10`',
        tippek: [
          'Az első ping elveszhet az ARP miatt – ismételd meg, mielőtt hibát keresnél.',
          'Ha valami nem megy: show ip bgp summary (él-e a szomszédság), show ip bgp (megvan-e a hálózat), show ip route (bekerült-e).',
        ],
      },
    ],
    cimterv: [
      { eszkoz: 'R1', interfesz: 'G0/0/0', ip: '192.168.{L1}.1/24', hova: 'LAN1' },
      { eszkoz: 'R1', interfesz: 'G0/0/1', ip: '10.0.12.1/30', hova: 'R2 (AS 65002)' },
      { eszkoz: 'R1', interfesz: 'G0/0/2', ip: '10.0.13.1/30', hova: 'R3 (AS 65003)' },
      { eszkoz: 'R2', interfesz: 'G0/0/0', ip: '192.168.{L2}.1/24', hova: 'LAN2' },
      { eszkoz: 'R2', interfesz: 'G0/0/1', ip: '10.0.12.2/30', hova: 'R1 (AS 65001)' },
      { eszkoz: 'R2', interfesz: 'G0/0/2', ip: '10.0.23.1/30', hova: 'R3 (AS 65003)' },
      { eszkoz: 'R3', interfesz: 'G0/0/0', ip: '192.168.{L3}.1/24', hova: 'LAN3' },
      { eszkoz: 'R3', interfesz: 'G0/0/1', ip: '10.0.13.2/30', hova: 'R1 (AS 65001)' },
      { eszkoz: 'R3', interfesz: 'G0/0/2', ip: '10.0.23.2/30', hova: 'R2 (AS 65002)' },
      ...PC_CIMTERV,
    ],
    topologia: {
      meret: { szel: 760, mag: 540 },
      eszkozok: ESZKOZOK,
      kabelek: [
        ['R1', 'GigabitEthernet0/0/0', 'PC1', 'FastEthernet0'],
        ['R1', 'GigabitEthernet0/0/1', 'R2', 'GigabitEthernet0/0/1'],
        ['R1', 'GigabitEthernet0/0/2', 'R3', 'GigabitEthernet0/0/1'],
        ['R2', 'GigabitEthernet0/0/2', 'R3', 'GigabitEthernet0/0/2'],
        ['R2', 'GigabitEthernet0/0/0', 'PC2', 'FastEthernet0'],
        ['R3', 'GigabitEthernet0/0/0', 'PC3', 'FastEthernet0'],
      ],
      feliratok: FELIRATOK,
    },
    kiindulo: {
      R1: {
        portok: {
          'GigabitEthernet0/0/0': { ip: '192.168.{L1}.1', maszk: '255.255.255.0', leiras: 'LAN1' },
          'GigabitEthernet0/0/1': { ip: '10.0.12.1', maszk: '255.255.255.252', leiras: 'R2 fele (AS 65002)' },
          'GigabitEthernet0/0/2': { ip: '10.0.13.1', maszk: '255.255.255.252', leiras: 'R3 fele (AS 65003)' },
        },
      },
      R2: {
        portok: {
          'GigabitEthernet0/0/0': { ip: '192.168.{L2}.1', maszk: '255.255.255.0', leiras: 'LAN2' },
          'GigabitEthernet0/0/1': { ip: '10.0.12.2', maszk: '255.255.255.252', leiras: 'R1 fele (AS 65001)' },
          'GigabitEthernet0/0/2': { ip: '10.0.23.1', maszk: '255.255.255.252', leiras: 'R3 fele (AS 65003)' },
        },
      },
      R3: {
        portok: {
          'GigabitEthernet0/0/0': { ip: '192.168.{L3}.1', maszk: '255.255.255.0', leiras: 'LAN3' },
          'GigabitEthernet0/0/1': { ip: '10.0.13.2', maszk: '255.255.255.252', leiras: 'R1 fele (AS 65001)' },
          'GigabitEthernet0/0/2': { ip: '10.0.23.2', maszk: '255.255.255.252', leiras: 'R2 fele (AS 65002)' },
        },
        // A beépített hiba: a LAN3 hirdetése /16-os maszkkal (a táblában /24 van → nem megy ki).
        bgp: {
          as: 65003,
          routerId: '3.3.3.3',
          szomszedok: [{ cim: '10.0.13.1', remoteAs: 65001 }, { cim: '10.0.23.1', remoteAs: 65002 }],
          halozatok: [{ cim: '192.168.{L3}.0', hossz: 16 }],
        },
      },
      ...PC_KIINDULO,
    },
    celok: [
      // --- a BGP-folyamatok ---
      { tipus: 'bgp', eszkoz: 'R1', as: 65001, routerId: '1.1.1.1', halozatok: ['192.168.{L1}.0/24'],
        szoveg: 'R1: BGP a 65001-es AS-ben, router ID 1.1.1.1, a LAN1-et (192.168.{L1}.0/24) hirdeti' },
      { tipus: 'bgp', eszkoz: 'R2', as: 65002, routerId: '2.2.2.2', halozatok: ['192.168.{L2}.0/24'],
        szoveg: 'R2: BGP a 65002-es AS-ben, router ID 2.2.2.2, a LAN2-t hirdeti' },
      { tipus: 'bgp', eszkoz: 'R3', as: 65003, routerId: '3.3.3.3', halozatok: ['192.168.{L3}.0/24'], nincsHalozat: ['192.168.0.0/16'],
        szoveg: 'R3: a LAN3-at a helyes, /24-es maszkkal hirdeti (a hibás /16-os beállítás eltűnt)' },
      // --- szomszédságok ---
      { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.12.2', as: 65002, szoveg: 'R1 – R2 (10.0.12.2, AS 65002): Established' },
      { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.13.2', as: 65003, szoveg: 'R1 – R3 (10.0.13.2, AS 65003): Established' },
      { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '10.0.23.2', as: 65003, szoveg: 'R2 – R3 (10.0.23.2, AS 65003): Established' },
      // --- a legjobb utak: a rövidebb AS_PATH nyer ---
      { tipus: 'bgp-ut', eszkoz: 'R1', halozat: '192.168.{L2}.0/24', asPath: '65002', kovetkezo: '10.0.12.2',
        szoveg: 'R1: a LAN2 felé a közvetlen út a legjobb (AS_PATH: 65002), nem a 65003 65002' },
      { tipus: 'bgp-ut', eszkoz: 'R1', halozat: '192.168.{L3}.0/24', asPath: '65003',
        szoveg: 'R1: a LAN3 felé az AS_PATH 65003 (közvetlenül R3-tól)' },
      { tipus: 'bgp-ut', eszkoz: 'R2', halozat: '192.168.{L1}.0/24', asPath: '65001',
        szoveg: 'R2: a LAN1 felé az AS_PATH 65001' },
      { tipus: 'bgp-ut', eszkoz: 'R3', halozat: '192.168.{L2}.0/24', asPath: '65002',
        szoveg: 'R3: a LAN2 felé az AS_PATH 65002' },
      // --- a routing táblák ---
      { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.{L2}.0/24', kod: 'B', kovetkezo: '10.0.12.2',
        szoveg: 'R1 routing táblájában a LAN2 BGP-ből (B), R2 felé' },
      { tipus: 'utvonal', eszkoz: 'R2', halozat: '192.168.{L3}.0/24', kod: 'B', kovetkezo: '10.0.23.2',
        szoveg: 'R2 routing táblájában a LAN3 BGP-ből, R3 felé' },
      { tipus: 'utvonal', eszkoz: 'R3', halozat: '192.168.{L1}.0/24', kod: 'B', kovetkezo: '10.0.13.1',
        szoveg: 'R3 routing táblájában a LAN1 BGP-ből, R1 felé' },
      { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.0.0/16', nincs: true, ellenproba: true,
        szoveg: 'R1 táblájában NINCS 192.168.0.0/16 (a hibás hirdetés nem jutott ki)' },
      { tipus: 'utvonal', eszkoz: 'R2', halozat: '10.0.13.0/30', nincs: true, ellenproba: true,
        szoveg: 'R2 nem ismeri az R1–R3 linket (10.0.13.0/30): a BGP csak a hirdetett hálózatokat viszi át' },
      // --- próbák ---
      { tipus: 'ping', honnan: 'PC1', ip: '192.168.{L2}.10', szoveg: 'PC1 → PC2 ping' },
      { tipus: 'ping', honnan: 'PC1', ip: '192.168.{L3}.10', db: 3, szoveg: 'PC1 → PC3 ping, többször egymás után is' },
      { tipus: 'ping', honnan: 'PC2', ip: '192.168.{L3}.10', szoveg: 'PC2 → PC3 ping' },
      { tipus: 'ping', honnan: 'PC3', ip: '192.168.{L1}.10', szoveg: 'PC3 → PC1 ping' },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'R1',
        szoveg: 'Kezdjük R1-gyel: kattints rá a rajzon (vagy fent az R1 fülre).',
        miert: 'R1 az AS 65001 routere. Két szomszédos AS-hez kapcsolódik: R2-höz (AS 65002) és R3-hoz (AS 65003).',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg a kiinduló állapotot: `enable`, majd `show ip interface brief` és `show ip route`.',
        miert: 'A három interfész up/up, a címek megvannak. A routing táblában csak C és L sorok vannak: R1 nem tud a LAN2-ről '
          + 'és a LAN3-ról. A BGP-t kell beállítani, hogy az AS-ek megosszák egymással a hálózataikat.',
        be: ['enable', 'show ip interface brief', 'show ip route'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'route'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{L2}.10`.',
        miert: 'Nem megy: R1 visszaszól, hogy nem ismeri a célhálózatot (Destination net unreachable).',
        be: ['ping 192.168.{L2}.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{L2}.10'] },
      },
      {
        hol: 'terminal', eszkoz: 'R3',
        szoveg: 'Nézd meg R3 beállítását: `enable`, majd `show running-config` (görgess a router bgp részig).',
        miert: 'R3-on már van BGP: `router bgp 65003`, `bgp router-id 3.3.3.3`, két szomszéd (`neighbor … remote-as …`), és egy '
          + '`network 192.168.0.0 mask 255.255.0.0` sor. Jegyezd meg ezt a sort – később visszatérünk rá.',
        be: ['enable', 'show running-config'],
        kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['show', 'running-config'] },
      },
      {
        hol: 'terminal', eszkoz: 'R3',
        szoveg: 'Most nézd meg R3 szomszédait: `show ip bgp summary`.',
        miert: 'A két szomszéd sorában az Up/Down oszlop „never” (még soha nem épült fel), a State oszlop pedig Active: R3 '
          + 'próbál kapcsolódni, de a túloldalon (R1, R2) még nincs BGP. A BGP-ben a szomszédságot mindkét oldalon be kell állítani.',
        be: ['show ip bgp summary'],
        kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['show', 'ip', 'bgp', 'summary'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Indítsd el a BGP-t R1-en: `configure terminal`, `router bgp 65001`, `bgp router-id 1.1.1.1`, majd a két szomszéd: '
          + '`neighbor 10.0.12.2 remote-as 65002` és `neighbor 10.0.13.2 remote-as 65003`.',
        miert: 'A `router bgp` után a SAJÁT AS-szám áll, a `remote-as` után a szomszédé. A szomszéd címe a túloldali router címe a '
          + 'közös linken. Mivel R3 már várja R1-et, pár másodperc múlva megjelenik a konzolon: `%BGP-5-ADJCHANGE: neighbor '
          + '10.0.13.2 Up`. A rajzon a narancssárga pöttyök a BGP-üzenetek (OPEN, KEEPALIVE, UPDATE).',
        be: ['configure terminal', 'router bgp 65001', 'bgp router-id 1.1.1.1', 'neighbor 10.0.12.2 remote-as 65002',
          'neighbor 10.0.13.2 remote-as 65003'],
        kesz: { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.13.2' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg R1 szomszédait: `do show ip bgp summary`.',
        miert: 'A 10.0.13.2 (R3) sorában az utolsó oszlopban már egy szám áll: ez azt jelenti, hogy a szomszédság Established, és '
          + 'ennyi hálózatot kapott tőle (most 0, mert R3 még semmit nem hirdet helyesen). A 10.0.12.2 (R2) még Active.',
        be: ['do show ip bgp summary'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp', 'summary'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Állítsd be R2-t is: `enable`, `configure terminal`, `router bgp 65002`, `bgp router-id 2.2.2.2`, '
          + '`neighbor 10.0.12.1 remote-as 65001`, `neighbor 10.0.23.2 remote-as 65003`.',
        miert: 'Mindkét szomszédság felépül: R2–R1 és R2–R3. Most már minden router mindkét másikkal közvetlenül „beszélget” – '
          + 'de hálózatot még senki nem hirdet.',
        be: ['enable', 'configure terminal', 'router bgp 65002', 'bgp router-id 2.2.2.2', 'neighbor 10.0.12.1 remote-as 65001',
          'neighbor 10.0.23.2 remote-as 65003'],
        kesz: [
          { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '10.0.12.1' },
          { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '10.0.23.2' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Hirdesd meg R1-en a LAN1-et: `network 192.168.{L1}.0 mask 255.255.255.0`.',
        miert: 'Ez a `network` parancs mást jelent, mint az IGP-kben: nem interfészeket választ ki, hanem azt mondja meg, melyik '
          + 'hálózatot hirdesse a router – és csak akkor hirdeti, ha PONTOSAN ez a hálózat (cím ÉS maszk) benne van a routing táblában.',
        be: ['network 192.168.{L1}.0 mask 255.255.255.0'],
        kesz: { tipus: 'bgp', eszkoz: 'R1', halozatok: ['192.168.{L1}.0/24'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2-n a LAN2: `network 192.168.{L2}.0 mask 255.255.255.0`.',
        miert: 'A rajzon megjelennek az UPDATE üzenetek: R2 elküldi a LAN2-t mindkét szomszédjának, a saját AS-számával (65002) '
          + 'az AS_PATH elején.',
        be: ['network 192.168.{L2}.0 mask 255.255.255.0'],
        kesz: { tipus: 'bgp', eszkoz: 'R2', halozatok: ['192.168.{L2}.0/24'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg R1 BGP-tábláját: `do show ip bgp`.',
        miert: 'A saját LAN1 next hopja 0.0.0.0 (saját hálózat, Weight 32768). A LAN2-höz KÉT út van: közvetlenül R2-től '
          + '(Path: 65002 i) és R3-on át (Path: 65003 65002 i). A *> a legjobb. LAN3 viszont sehol – ez a hiba, amit keresünk.',
        be: ['do show ip bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg a routing táblát is: `do show ip route bgp`.',
        miert: 'Csak a LEGJOBB BGP-út kerül a routing táblába: `B 192.168.{L2}.0/24 [20/0] via 10.0.12.2`. A 20 az eBGP '
          + 'adminisztratív távolsága (kisebb, mint bármelyik IGP-é), a 0 a MED (metrika).',
        be: ['do show ip route bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'route', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'Kövesd a csomag útját PC1-ről: `tracert 192.168.{L2}.10`.',
        miert: 'Az első ugrás R1 (192.168.{L1}.1), a második R2 a közös linken (10.0.12.2), a harmadik PC2. A forgalom a '
          + 'rövidebb AS_PATH-ú úton megy.',
        be: ['tracert 192.168.{L2}.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['tracert'] },
      },
      {
        hol: 'terminal', eszkoz: 'R3',
        szoveg: 'Javítsd ki R3-at: `configure terminal`, `router bgp 65003`, `no network 192.168.0.0 mask 255.255.0.0`, majd '
          + '`network 192.168.{L3}.0 mask 255.255.255.0`.',
        miert: 'A hiba: R3 a 192.168.0.0/16-ot akarta hirdetni, de a routing táblájában a LAN3 /24-es (192.168.{L3}.0/24). '
          + 'Nincs pontos egyezés, ezért a BGP semmit nem hirdetett – hibaüzenet sincs! Ez az egyik leggyakoribb BGP-hiba.',
        be: ['configure terminal', 'router bgp 65003', 'no network 192.168.0.0 mask 255.255.0.0', 'network 192.168.{L3}.0 mask 255.255.255.0'],
        kesz: { tipus: 'bgp', eszkoz: 'R3', halozatok: ['192.168.{L3}.0/24'], nincsHalozat: ['192.168.0.0/16'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Ellenőrizd R2-n: `do show ip bgp`.',
        miert: 'Megjelent a LAN3 is, két úttal: közvetlenül R3-tól (65003 i) és R1-en át (65001 65003 i). Minden hálózathoz két '
          + 'út van – egy rövidebb és egy hosszabb. Ezt a „tartalékot” mindjárt kipróbáljuk.',
        be: ['do show ip bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['show', 'ip', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg részletesen R1-en a LAN2 két útját: `do show ip bgp 192.168.{L2}.0`.',
        miert: 'Paths: (2 available, best #1): az első blokk a 65002-es AS_PATH-ú, „external, best” út R2-től, a második a 65003 '
          + '65002-es R3-tól. Mindkettő Origin IGP, localpref 100 – a döntést itt az AS_PATH hossza hozza.',
        be: ['do show ip bgp 192.168.{L2}.0'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp', '192.168.{L2}.0'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Most kapcsold le R1-en az R2 felé néző interfészt: `interface g0/0/1`, `shutdown`.',
        miert: 'A konzolon: `%BGP-5-ADJCHANGE: neighbor 10.0.12.2 Down Interface flap`. Közvetlen eBGP-szomszédnál a router nem '
          + 'várja ki a 180 másodperces Hold-időt: az interfész leesésekor azonnal bontja a szomszédságot.',
        be: ['interface g0/0/1', 'shutdown'],
        kesz: { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.{L2}.0/24', kod: 'B', kovetkezo: '10.0.13.2' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg újra a BGP-táblát: `do show ip bgp`.',
        miert: 'A LAN2-höz most csak egy út maradt: 10.0.13.2 felé, 65003 65002 AS_PATH-tal – ez lett a legjobb (*>). A tartalék '
          + 'út már előtte is a táblában volt, ezért a váltás azonnali.',
        be: ['do show ip bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{L2}.10`.',
        miert: 'Működik – csak most R3-on át. (A válasz is R3-on át jön vissza, mert R2 is elvesztette a közvetlen szomszédságot R1-gyel.)',
        be: ['ping 192.168.{L2}.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{L2}.10'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Kapcsold vissza az interfészt: `no shutdown`.',
        miert: 'A link feljön, R1 újra kapcsolódik R2-höz (pár másodperc), és a rövidebb AS_PATH-ú út ismét a legjobb lesz.',
        be: ['no shutdown'],
        kesz: [
          { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.12.2' },
          { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.{L2}.0/24', kod: 'B', kovetkezo: '10.0.12.2' },
        ],
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Kattints az Ellenőrzés gombra.',
        miert: 'Az ellenőrző megnézi a BGP-folyamatokat, a szomszédságokat, a legjobb utakat (AS_PATH), a routing táblákat – két '
          + 'ellenpróbával is –, és pingel a PC-k között.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    magyarazat: [
      {
        cim: 'Mi a BGP, és miben más, mint a RIP, az OSPF vagy az EIGRP?',
        szoveg: [
          'A RIP, az OSPF és az EIGRP belső (IGP) protokollok: egy szervezeten, egy autonóm rendszeren (AS) belül keresik a '
            + 'legrövidebb utat. A BGP külső (EGP) protokoll: az AS-ek KÖZÖTT cserél útvonal-információt. Ezen működik az internet – '
            + 'minden szolgáltató egy AS, saját számmal (a 64512–65534 tartomány magáncélú, mint itt a 65001–65003).',
          'A BGP nem keres szomszédot magától (nincs Hello-alapú felderítés): minden szomszédot kézzel kell megadni a címével és '
            + 'az AS-ével. A szomszédok TCP-kapcsolatot építenek (179-es port), és azon küldik az üzeneteket: OPEN (bemutatkozás), '
            + 'KEEPALIVE (élek még, 60 másodpercenként), UPDATE (új vagy visszavont hálózatok), NOTIFICATION (hiba – a kapcsolat bomlik).',
          'eBGP: a szomszéd másik AS-ben van (itt mindegyik ilyen). iBGP: ugyanabban az AS-ben – ezt nagyobb hálózatok használják, '
            + 'hogy a külső útvonalakat az AS-en belül is szétosszák.',
        ],
      },
      {
        cim: 'A szomszédság állapotai',
        szoveg: [
          'Idle (tétlen) → Connect / Active (kapcsolódik) → OpenSent → OpenConfirm (bemutatkoztak) → Established (él). A '
            + '`show ip bgp summary` utolsó oszlopa: ha SZÁM áll benne, a szomszédság Established, és ennyi hálózatot kapott tőle; '
            + 'ha egy állapot neve (Idle, Active), akkor nincs kapcsolat.',
          'Active általában azt jelenti, hogy a router próbál kapcsolódni, de nem kap választ: a túloldalon nincs beállítva a '
            + 'szomszéd, rossz a cím, vagy nincs útvonal. Ha a szomszéd AS-száma rossz, a kapcsolat az OPEN-nél bukik el: '
            + '`%BGP-3-NOTIFICATION: … 2/2 (peer in wrong AS)`.',
          'A `neighbor … shutdown` lekapcsolja a szomszédságot a beállítás törlése nélkül (Idle (Admin)); a `clear ip bgp *` újraindít minden kapcsolatot.',
        ],
      },
      {
        cim: 'A network parancs: pontos egyezés kell',
        szoveg: [
          'A BGP-ben a `network` nem interfészeket választ ki (mint az OSPF-ben vagy az EIGRP-ben), hanem megmondja, melyik hálózatot '
            + 'hirdesse a router. Csak akkor hirdeti, ha PONTOSAN ilyen hálózat (cím és maszk) van a routing táblában – bármilyen '
            + 'forrásból (kapcsolt, statikus, IGP).',
          'R3 hibája: `network 192.168.0.0 mask 255.255.0.0`, a táblában viszont 192.168.{L3}.0/24 van – nincs egyezés, nincs hirdetés, '
            + 'és hibaüzenet sincs. Ezért fontos a `show ip bgp`: amit a router hirdet, az a saját táblájában is megjelenik 0.0.0.0 next hoppal.',
          'Maszk nélkül a `network` az osztályos maszkot jelenti (192.168.x.0 → /24, 172.16.0.0 → /16, 10.0.0.0 → /8).',
        ],
      },
      {
        cim: 'AS_PATH, hurokvédelem és a legjobb út',
        szoveg: [
          'Minden hirdetett hálózathoz megy az AS_PATH: azoknak az AS-eknek a listája, amelyeken át az út vezet. Amikor egy router '
            + 'eBGP-szomszédnak továbbad egy utat, a saját AS-számát az elejére teszi (65002 → 65003 65002), és a NEXT_HOP a saját '
            + 'címe lesz.',
          'Hurokvédelem: ha egy router olyan hirdetést kap, amelynek AS_PATH-jában a saját AS-e szerepel, eldobja (a `debug ip bgp '
            + 'updates` ezt mutatja: DENIED due to: AS-PATH contains our own AS). Ezért nem jön vissza R1-hez a saját LAN1-e.',
          'Ha több út van, a BGP szabályok sorával dönt (Ciscón, egyszerűsítve): 1. legnagyobb weight (a saját hálózat 32768), '
            + '2. legnagyobb LOCAL_PREF, 3. a saját hálózat, 4. legrövidebb AS_PATH, 5. ORIGIN (IGP < EGP < incomplete), 6. kisebb MED, '
            + '7. eBGP az iBGP előtt, 8. a régebbi eBGP-út, 9. a kisebb router ID. Itt a 4. pont dönt: a közvetlen út nyer.',
          'Csak a legjobb út kerül a routing táblába (B kód, eBGP: 20-as, iBGP: 200-as adminisztratív távolság); a többi tartalék, '
            + 'de a BGP-táblában ott marad – ezért lehet a váltás azonnali.',
        ],
      },
      {
        cim: 'Ellenőrző kérdések',
        szoveg: [[
          'Miért kell a BGP-szomszédot kézzel megadni? (A BGP nem fedezi fel a szomszédait; a kapcsolat TCP-n épül, egy adott címre.)',
          'Mit jelent a show ip bgp summary utolsó oszlopában a szám? (A szomszédság él, és ennyi hálózatot kapott tőle.)',
          'Miért nem hirdette R3 a LAN3-at? (A network maszkja nem egyezett a routing táblával.)',
          'Mi kerül az AS_PATH elejére eBGP-hirdetéskor? (A hirdető router saját AS-száma.)',
          'Miért nem fogadja el R1 a saját LAN1-ét, ha egy szomszéd visszahirdetné? (Az AS_PATH-ban ott a 65001: hurok lenne.)',
          'Mennyi az eBGP adminisztratív távolsága? (20 – kisebb, mint az OSPF 110-e vagy az EIGRP 90-e.)',
        ]],
      },
      {
        cim: 'A szimulátor és a valódi eszköz',
        szoveg: [
          'A routerek ISR 4331 jellegűek (GigabitEthernet0/0/0–0/0/2). A szimulátorban nincs valódi TCP: a BGP-üzenetek egy-egy '
            + 'csomagként mennek (a rajzon narancssárga pötty). A sikertelen kapcsolódást a router 5 másodpercenként újrapróbálja, '
            + 'a változásokat 1 másodpercen belül hirdeti – a valódi eszköz ennél lassabb (eBGP-n kb. 30 másodperces hirdetési '
            + 'időköz, 60 másodperces ellenőrzés).',
          'A `show ip bgp summary` memóriasorai a bejegyzések számából vannak számolva; a `show ip bgp neighbors` kimenete rövidített. '
            + 'Nincs route-map, prefix-list, közösség (community), aggregálás, multihop és IPv6 (address-family) – ezek későbbi feladatokba kerülhetnek.',
          'A Packet Tracer is ismeri a `router bgp`, `neighbor … remote-as` és `network … mask` parancsokat, a kimenetei rövidebbek.',
        ],
      },
      {
        cim: 'Próbáld ki!',
        szoveg: [[
          'Írd el szándékosan R2-n az egyik szomszéd AS-ét (`neighbor 10.0.12.1 remote-as 65009`): milyen üzenet jelenik meg a két routeren?',
          'R1-en `debug ip bgp updates`, majd R2-n `clear ip bgp *`: kövesd a kapott hirdetéseket és az elutasítottakat.',
          'R1-en `neighbor 10.0.13.2 shutdown`: mit mutat a show ip bgp summary? (Idle (Admin)) Utána `no neighbor 10.0.13.2 shutdown`.',
          'Nézd meg, mit hirdet R1 R3-nak: `show ip bgp neighbors 10.0.13.2 advertised-routes`.',
          'Hirdesd meg R1-en a 10.0.12.0/30 linket is (`network 10.0.12.0 mask 255.255.255.252`), és nézd meg R3-on a show ip bgp-t.',
        ]],
      },
    ],

    // =======================================================================
    // MikroTik-változat (RouterOS 7 jellegű parancssor)
    // =======================================================================
    gyartok: {
      mikrotik: {
        lepesek: [
          {
            cel: 'Vizsgáld meg a kiinduló állapotot: R1 címeit és routing tábláját, R3 meglévő BGP-beállítását és a kapcsolatai '
              + 'állapotát, és győződj meg róla, hogy PC1 még nem éri el PC2-t.',
            parancsok: 'R1-en: `/ip address print`, `/ip route print`; R3-on: `/export` és `/routing bgp session print`; '
              + 'PC1-en: `ping 192.168.{L2}.10`',
            tippek: [
              'A routing táblában most csak DAc (dinamikus, aktív, connect) sorok vannak: a router csak a saját hálózatait ismeri.',
              'A /export az egész konfigurációt kiírja parancsként – ebből látszik, mit állított be a kolléga R3-on.',
            ],
          },
          {
            cel: 'Hozz létre R1-en egy BGP-példányt a 65001-es AS-szel és 1.1.1.1-es router ID-val, és vedd fel a két eBGP-kapcsolatot: '
              + 'R2-t (65002-es AS) és R3-at (65003-as AS). Mindkét kapcsolat a bgp-networks címlista hálózatait hirdesse.',
            parancsok: '`/routing bgp instance add name=bgp1 as=65001 router-id=1.1.1.1`, '
              + '`/routing bgp connection add name=toR2 instance=bgp1 remote.address=10.0.12.2 remote.as=65002 local.role=ebgp output.network=bgp-networks`, '
              + '`/routing bgp connection add name=toR3 instance=bgp1 remote.address=10.0.13.2 remote.as=65003 local.role=ebgp output.network=bgp-networks`; '
              + 'ellenőrzés: `/routing bgp session print`',
            tippek: [
              'A RouterOS 7.20-tól a saját AS és a router ID a példányban (instance) van, a szomszédok a kapcsolatokban (connection).',
              'A local.role kötelező: ebgp, ha a szomszéd másik AS-ben van.',
              'A /routing bgp session print-ben az E jelző (ESTABLISHED) mutatja, hogy a kapcsolat él.',
            ],
          },
          {
            cel: 'Állítsd be R2-t is: példány a 65002-es AS-szel (router ID 2.2.2.2), kapcsolatok R1-hez (65001) és R3-hoz (65003).',
            parancsok: '`/routing bgp instance add name=bgp1 as=65002 router-id=2.2.2.2`, '
              + '`/routing bgp connection add name=toR1 instance=bgp1 remote.address=10.0.12.1 remote.as=65001 local.role=ebgp output.network=bgp-networks`, '
              + '`/routing bgp connection add name=toR3 instance=bgp1 remote.address=10.0.23.2 remote.as=65003 local.role=ebgp output.network=bgp-networks`',
            tippek: [
              'A parancsok rövidíthetők: /rou bgp con add … – amíg egyértelmű.',
              'A connection kapcsolatonként felülírhatja a példány AS-ét (as=…), de erre itt nincs szükség.',
            ],
          },
          {
            cel: 'Hirdesd meg BGP-ben R1-en a LAN1-et, R2-n a LAN2-t: tedd a hálózatot (pontosan a maszkjával) a bgp-networks címlistába.',
            parancsok: 'R1-en: `/ip firewall address-list add list=bgp-networks address=192.168.{L1}.0/24`; R2-n ugyanez a '
              + '192.168.{L2}.0/24-gyel; utána R1-en: `/ip route print`, `/routing route print detail`, PC1-en: `tracert 192.168.{L2}.10`',
            tippek: [
              'A RouterOS a kapcsolat output.network-jében megadott címlista hálózatait hirdeti – de csak azokat, amelyek PONTOSAN így '
                + 'benne vannak a routing táblában.',
              'Az /ip route print-ben a BGP-útvonalak b betűvel jelennek meg; az A (ACTIVE) a használt, a nélküle lévő a tartalék.',
              'Az AS_PATH a /routing route print detail kimenetében látszik (bgp… .as-path=).',
            ],
          },
          {
            cel: 'Derítsd ki, miért nem jelenik meg a LAN3 egyik router routing táblájában sem, és javítsd ki R3 beállítását.',
            parancsok: 'R3-on: `/ip firewall address-list print` (192.168.0.0/16 – rossz maszk!), majd '
              + '`/ip firewall address-list set [find list=bgp-networks] address=192.168.{L3}.0/24`; ellenőrzés R2-n: `/ip route print`',
            tippek: [
              'A LAN3 a routing táblában /24-es; a címlistában lévő hálózat maszkja ettől eltér, így nincs pontos egyezés.',
              'A címlistában a RouterOS a hálózat címét tárolja: a 192.168.{L3}.0/16-ból 192.168.0.0/16 lett.',
            ],
          },
          {
            cel: 'Figyeld meg R1-en, hány út ismert a LAN2 felé, melyik az aktív és miért, és nézd meg, mit hirdet R1 a szomszédainak.',
            parancsok: 'R1-en: `/ip route print`, `/routing route print detail`, `/routing bgp advertisements print`',
            tippek: [
              'A közvetlen út AS_PATH-ja egyetlen AS (65002), a másiké kettő (65003,65002): a rövidebb nyer.',
              'Az advertisements listában a saját hálózat AS_PATH-ja már a saját AS-szel kezdődik (sequence 65001).',
            ],
          },
          {
            cel: 'Próbáld ki a hibatűrést: tiltsd le R1-en az R2 felé néző interfészt, nézd meg, merre megy most a LAN2 felé a forgalom, '
              + 'majd engedélyezd újra az interfészt.',
            parancsok: 'R1-en: `/interface disable ether2`, `/ip route print`; PC1-en: `ping 192.168.{L2}.10`; végül R1-en: `/interface enable ether2`',
            tippek: [
              'A közvetlenül kapcsolt eBGP-kapcsolat az interfész leesésekor azonnal bomlik, a tartalék út rögtön aktív lesz.',
              'Visszakapcsolás után néhány másodperc, és újra a rövidebb út az aktív.',
            ],
          },
          {
            cel: 'Végső ellenőrzés: mindhárom PC érje el a másik kettőt.',
            parancsok: 'PC1-en: `ping 192.168.{L2}.10`, `ping 192.168.{L3}.10`; PC2-n: `ping 192.168.{L3}.10`',
            tippek: [
              'Az első ping elveszhet az ARP miatt – ismételd meg, mielőtt hibát keresnél.',
              'Ha valami nem megy: /routing bgp session print (él-e a kapcsolat), /ip route print (bekerült-e az útvonal).',
            ],
          },
        ],
        cimterv: [
          { eszkoz: 'R1', interfesz: 'ether1', ip: '192.168.{L1}.1/24', hova: 'LAN1' },
          { eszkoz: 'R1', interfesz: 'ether2', ip: '10.0.12.1/30', hova: 'R2 (AS 65002)' },
          { eszkoz: 'R1', interfesz: 'ether3', ip: '10.0.13.1/30', hova: 'R3 (AS 65003)' },
          { eszkoz: 'R2', interfesz: 'ether1', ip: '192.168.{L2}.1/24', hova: 'LAN2' },
          { eszkoz: 'R2', interfesz: 'ether2', ip: '10.0.12.2/30', hova: 'R1 (AS 65001)' },
          { eszkoz: 'R2', interfesz: 'ether3', ip: '10.0.23.1/30', hova: 'R3 (AS 65003)' },
          { eszkoz: 'R3', interfesz: 'ether1', ip: '192.168.{L3}.1/24', hova: 'LAN3' },
          { eszkoz: 'R3', interfesz: 'ether2', ip: '10.0.13.2/30', hova: 'R1 (AS 65001)' },
          { eszkoz: 'R3', interfesz: 'ether3', ip: '10.0.23.2/30', hova: 'R2 (AS 65002)' },
          ...PC_CIMTERV,
        ],
        topologia: {
          meret: { szel: 760, mag: 540 },
          eszkozok: ESZKOZOK,
          kabelek: [
            ['R1', 'ether1', 'PC1', 'FastEthernet0'],
            ['R1', 'ether2', 'R2', 'ether2'],
            ['R1', 'ether3', 'R3', 'ether2'],
            ['R2', 'ether3', 'R3', 'ether3'],
            ['R2', 'ether1', 'PC2', 'FastEthernet0'],
            ['R3', 'ether1', 'PC3', 'FastEthernet0'],
          ],
          feliratok: FELIRATOK,
        },
        kiindulo: {
          R1: {
            ipCimek: [
              { cim: '192.168.{L1}.1/24', interfesz: 'ether1' },
              { cim: '10.0.12.1/30', interfesz: 'ether2' },
              { cim: '10.0.13.1/30', interfesz: 'ether3' },
            ],
          },
          R2: {
            ipCimek: [
              { cim: '192.168.{L2}.1/24', interfesz: 'ether1' },
              { cim: '10.0.12.2/30', interfesz: 'ether2' },
              { cim: '10.0.23.1/30', interfesz: 'ether3' },
            ],
          },
          R3: {
            ipCimek: [
              { cim: '192.168.{L3}.1/24', interfesz: 'ether1' },
              { cim: '10.0.13.2/30', interfesz: 'ether2' },
              { cim: '10.0.23.2/30', interfesz: 'ether3' },
            ],
            // A beépített hiba: a címlistában /16-os hálózat (a táblában /24 van → nem megy ki).
            cimListak: [{ lista: 'bgp-networks', cim: '192.168.{L3}.0/16' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65003, routerId: '3.3.3.3' }],
            bgpKapcsolatok: [
              { nev: 'toR1', peldany: 'bgp1', remoteCim: '10.0.13.1', remoteAs: 65001, szerep: 'ebgp', halozatLista: 'bgp-networks' },
              { nev: 'toR2', peldany: 'bgp1', remoteCim: '10.0.23.1', remoteAs: 65002, szerep: 'ebgp', halozatLista: 'bgp-networks' },
            ],
          },
          ...PC_KIINDULO,
        },
        bemutato: [
          {
            hol: 'eszkoz', eszkoz: 'R1',
            szoveg: 'Kezdjük R1-gyel: kattints rá a rajzon (vagy fent az R1 fülre).',
            miert: 'R1 az AS 65001 routere (MikroTik, RouterOS-szerű parancssor). Két szomszédos AS-hez kapcsolódik: R2-höz (AS 65002) '
              + 'az ether2-n és R3-hoz (AS 65003) az ether3-on.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg a kiinduló állapotot: `/ip address print`, majd `/ip route print`.',
            miert: 'A címek megvannak. A routing táblában csak DAc sorok vannak (D = dinamikus, A = aktív, c = connect): R1 nem tud a '
              + 'LAN2-ről és a LAN3-ról. A BGP-t kell beállítani, hogy az AS-ek megosszák egymással a hálózataikat.',
            be: ['/ip address print', '/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{L2}.10`.',
            miert: 'Nem megy: R1 nem ismeri a célhálózatot.',
            be: ['ping 192.168.{L2}.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{L2}.10'] },
          },
          {
            hol: 'terminal', eszkoz: 'R3',
            szoveg: 'Nézd meg R3 beállítását: `/export`.',
            miert: 'R3-on már van BGP: egy példány (`/routing bgp instance … as=65003 … router-id=3.3.3.3`), két kapcsolat '
              + '(`/routing bgp connection … output.network=bgp-networks`), és egy címlista: `/ip firewall address-list add '
              + 'address=192.168.0.0/16 list=bgp-networks`. Jegyezd meg ezt a sort – később visszatérünk rá.',
            be: ['/export'],
            kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['/export'] },
          },
          {
            hol: 'terminal', eszkoz: 'R3',
            szoveg: 'Most nézd meg R3 kapcsolatait: `/routing bgp session print`.',
            miert: 'Két sor van, de egyiken sincs E (ESTABLISHED) jelző: R3 próbál kapcsolódni, de a túloldalon (R1, R2) még nincs BGP. '
              + 'A BGP-ben a kapcsolatot mindkét oldalon be kell állítani.',
            be: ['/routing bgp session print'],
            kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['/routing', 'bgp', 'session', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Hozd létre R1-en a BGP-példányt: `/routing bgp instance add name=bgp1 as=65001 router-id=1.1.1.1`, majd a két '
              + 'kapcsolatot: `/routing bgp connection add name=toR2 instance=bgp1 remote.address=10.0.12.2 remote.as=65002 '
              + 'local.role=ebgp output.network=bgp-networks` és ugyanez `name=toR3 … remote.address=10.0.13.2 remote.as=65003` értékekkel.',
            miert: 'A példányban (instance) a SAJÁT AS és a router ID van, a kapcsolatban (connection) a szomszéd címe és AS-e. A '
              + 'local.role=ebgp jelzi, hogy a szomszéd másik AS-ben van. Az output.network azt a címlistát adja meg, amelynek a '
              + 'hálózatait hirdetni fogja (ezt mindjárt feltöltjük). Mivel R3 már várja R1-et, a toR3 kapcsolat pár másodperc alatt felépül.',
            be: ['/routing bgp instance add name=bgp1 as=65001 router-id=1.1.1.1',
              '/routing bgp connection add name=toR2 instance=bgp1 remote.address=10.0.12.2 remote.as=65002 local.role=ebgp output.network=bgp-networks',
              '/routing bgp connection add name=toR3 instance=bgp1 remote.address=10.0.13.2 remote.as=65003 local.role=ebgp output.network=bgp-networks'],
            kesz: { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.13.2' },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg R1 kapcsolatait: `/routing bgp session print`.',
            miert: 'A toR3 sorában ott az E (ESTABLISHED) jelző, a remote.id=3.3.3.3, és a végén az uptime meg a prefix-count '
              + '(hány hálózatot kapott – most 0, mert R3 még semmit nem hirdet helyesen). A toR2 még nem él (R2-n nincs BGP).',
            be: ['/routing bgp session print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/routing', 'bgp', 'session', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'Állítsd be R2-t is: `/routing bgp instance add name=bgp1 as=65002 router-id=2.2.2.2`, majd a kapcsolatok: '
              + '`name=toR1 … remote.address=10.0.12.1 remote.as=65001` és `name=toR3 … remote.address=10.0.23.2 remote.as=65003` '
              + '(instance=bgp1 local.role=ebgp output.network=bgp-networks).',
            miert: 'Mindkét kapcsolat felépül: R2–R1 és R2–R3. A rajzon a narancssárga pöttyök a BGP-üzenetek (OPEN, KEEPALIVE, '
              + 'UPDATE). Hálózatot még senki nem hirdet – üresek a címlisták.',
            be: ['/routing bgp instance add name=bgp1 as=65002 router-id=2.2.2.2',
              '/routing bgp connection add name=toR1 instance=bgp1 remote.address=10.0.12.1 remote.as=65001 local.role=ebgp output.network=bgp-networks',
              '/routing bgp connection add name=toR3 instance=bgp1 remote.address=10.0.23.2 remote.as=65003 local.role=ebgp output.network=bgp-networks'],
            kesz: [
              { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '10.0.12.1' },
              { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '10.0.23.2' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Hirdesd meg R1-en a LAN1-et: `/ip firewall address-list add list=bgp-networks address=192.168.{L1}.0/24`.',
            miert: 'A RouterOS 7 a kapcsolat output.network címlistájának hálózatait hirdeti – de csak azokat, amelyek PONTOSAN így '
              + '(címmel és maszkkal) benne vannak a routing táblában. A LAN1 kapcsolt hálózatként ott van.',
            be: ['/ip firewall address-list add list=bgp-networks address=192.168.{L1}.0/24'],
            kesz: { tipus: 'bgp', eszkoz: 'R1', halozatok: ['192.168.{L1}.0/24'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'R2-n a LAN2: `/ip firewall address-list add list=bgp-networks address=192.168.{L2}.0/24`.',
            miert: 'A rajzon megjelennek az UPDATE üzenetek: R2 elküldi a LAN2-t mindkét szomszédjának, a saját AS-számával (65002) az '
              + 'AS_PATH elején.',
            be: ['/ip firewall address-list add list=bgp-networks address=192.168.{L2}.0/24'],
            kesz: { tipus: 'bgp', eszkoz: 'R2', halozatok: ['192.168.{L2}.0/24'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg R1 routing tábláját: `/ip route print`.',
            miert: 'A LAN2-höz KÉT sor van: `DAb … 10.0.12.2 … 20` – ez az aktív (A), közvetlenül R2-től –, és `D b … 10.0.13.2 … 20` – '
              + 'a tartalék R3-on át. A 20 az eBGP adminisztratív távolsága. A LAN3 viszont sehol – ez a hiba, amit keresünk.',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg az utak AS_PATH-ját is: `/routing route print detail`.',
            miert: 'A BGP-sorok végén: `bgp… .as-path="65002"` az aktív úton, és `.as-path="65003,65002"` a tartalékon. A rövidebb AS_PATH nyert.',
            be: ['/routing route print detail'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/routing', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'Kövesd a csomag útját PC1-ről: `tracert 192.168.{L2}.10`.',
            miert: 'Az első ugrás R1 (192.168.{L1}.1), a második R2 a közös linken (10.0.12.2), a harmadik PC2.',
            be: ['tracert 192.168.{L2}.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['tracert'] },
          },
          {
            hol: 'terminal', eszkoz: 'R3',
            szoveg: 'Javítsd ki R3-at: `/ip firewall address-list set [find list=bgp-networks] address=192.168.{L3}.0/24`.',
            miert: 'A hiba: a címlistában 192.168.0.0/16 volt (a RouterOS a 192.168.{L3}.0/16-ból a hálózat címét tárolja), a routing '
              + 'táblában viszont a LAN3 /24-es. Nincs pontos egyezés, ezért a BGP semmit nem hirdetett – hibaüzenet sincs!',
            be: ['/ip firewall address-list set [find list=bgp-networks] address=192.168.{L3}.0/24'],
            kesz: { tipus: 'bgp', eszkoz: 'R3', halozatok: ['192.168.{L3}.0/24'], nincsHalozat: ['192.168.0.0/16'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'Ellenőrizd R2-n: `/ip route print`.',
            miert: 'Megjelent a LAN3 is, két úttal: aktívan közvetlenül R3-tól (10.0.23.2) és tartalékként R1-en át (10.0.12.1). '
              + 'Minden hálózathoz két út van – ezt a „tartalékot” mindjárt kipróbáljuk.',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg, mit hirdet R1 a szomszédainak: `/routing bgp advertisements print`.',
            miert: 'A toR2 felé a LAN1 (as-path=sequence 65001) és a LAN3 (sequence 65001 65003) megy, a toR3 felé a LAN1 és a LAN2. '
              + 'Az AS_PATH elején mindig a saját AS áll, a nexthop pedig R1 saját címe az adott linken.',
            be: ['/routing bgp advertisements print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/routing', 'bgp', 'advertisements', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Most tiltsd le R1-en az R2 felé néző interfészt: `/interface disable ether2`.',
            miert: 'A közvetlenül kapcsolt eBGP-kapcsolat az interfész leesésekor azonnal bomlik (nem várja ki a 3 perces Hold-időt), '
              + 'és a tartalék út – R3-on át – rögtön aktív lesz.',
            be: ['/interface disable ether2'],
            kesz: { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.{L2}.0/24', kod: 'B', kovetkezo: '10.0.13.2' },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg újra a routing táblát: `/ip route print`.',
            miert: 'A LAN2-höz most csak egy sor maradt: `DAb … 10.0.13.2` – a 65003,65002 AS_PATH-ú út lett az aktív.',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{L2}.10`.',
            miert: 'Működik – csak most R3-on át. (A válasz is R3-on át jön vissza, mert R2 is elvesztette a közvetlen kapcsolatot R1-gyel.)',
            be: ['ping 192.168.{L2}.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{L2}.10'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Engedélyezd újra az interfészt: `/interface enable ether2`.',
            miert: 'A link feljön, R1 újra kapcsolódik R2-höz (pár másodperc), és a rövidebb AS_PATH-ú út ismét aktív lesz.',
            be: ['/interface enable ether2'],
            kesz: [
              { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.12.2' },
              { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.{L2}.0/24', kod: 'B', kovetkezo: '10.0.12.2' },
            ],
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Kattints az Ellenőrzés gombra.',
            miert: 'Az ellenőrző megnézi a BGP-példányokat és -kapcsolatokat, a legjobb utakat (AS_PATH), a routing táblákat – két '
              + 'ellenpróbával is –, és pingel a PC-k között.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        magyarazat: [
          {
            cim: 'Mi a BGP, és miben más, mint a RIP, az OSPF vagy az EIGRP?',
            szoveg: [
              'A RIP, az OSPF és az EIGRP belső (IGP) protokollok: egy autonóm rendszeren (AS) belül keresik a legrövidebb utat. A BGP '
                + 'külső (EGP) protokoll: az AS-ek KÖZÖTT cserél útvonal-információt – ezen működik az internet. A 64512–65534 tartomány '
                + 'magáncélú AS-számokat jelent (mint itt a 65001–65003).',
              'A BGP nem keres szomszédot magától: minden kapcsolatot kézzel kell megadni a szomszéd címével (és általában az AS-ével). '
                + 'A szomszédok TCP-kapcsolatot építenek (179-es port), és azon küldik az üzeneteket: OPEN, KEEPALIVE (60 másodpercenként), '
                + 'UPDATE (új vagy visszavont hálózatok), NOTIFICATION (hiba – a kapcsolat bomlik).',
            ],
          },
          {
            cim: 'A RouterOS 7 BGP-menüi',
            szoveg: [
              '/routing bgp instance: a BGP-példány – a saját AS (`as=`) és a router ID (`router-id=`). Ez a menü a RouterOS 7.20-tól van '
                + 'meg; a korábbi 7-es verziókban az AS-t a kapcsolatnál vagy a sablonnál (/routing bgp template) kellett megadni.',
              '/routing bgp connection: a kapcsolatok (a Cisco „neighbor” sorai). Kötelező a név, a példány (`instance=`) és a szerep '
                + '(`local.role=ebgp` vagy `ibgp`); a szomszéd címe `remote.address=`, az AS-e `remote.as=` (ha elhagyod, az OPEN-ből tanulja).',
              '/routing bgp session: az élő kapcsolatok – az E (ESTABLISHED) jelző mutatja, hogy él; itt látszik a szomszéd router ID-ja '
                + '(remote.id), az uptime és a kapott hálózatok száma (prefix-count). /routing bgp advertisements: amit a router hirdet.',
            ],
          },
          {
            cim: 'Saját hálózatok hirdetése: címlista és pontos egyezés',
            szoveg: [
              'A RouterOS 7-ben a hirdetendő saját hálózatok egy címlistában vannak (/ip firewall address-list), és a kapcsolat '
                + '`output.network=` paramétere mondja meg, melyik listát hirdesse. Egy hálózat csak akkor megy ki, ha PONTOSAN ilyen '
                + '(cím és maszk) útvonal van a routing táblában – ugyanaz a szabály, mint a Cisco network parancsánál.',
              'R3 hibája: a listában 192.168.0.0/16 volt, a táblában viszont 192.168.{L3}.0/24 – nincs egyezés, nincs hirdetés, hibaüzenet sincs.',
            ],
          },
          {
            cim: 'AS_PATH, hurokvédelem és a legjobb út',
            szoveg: [
              'Minden hirdetett hálózathoz megy az AS_PATH: azoknak az AS-eknek a listája, amelyeken át az út vezet. eBGP-szomszédnak '
                + 'továbbadáskor a router a saját AS-ét az elejére teszi, a nexthop a saját címe lesz.',
              'Hurokvédelem: ha egy hirdetés AS_PATH-jában a saját AS szerepel, a router eldobja – ezért nem jön vissza R1-hez a saját LAN1-e.',
              'Több út közül a legjobb (egyszerűsítve): nagyobb LOCAL_PREF, rövidebb AS_PATH, ORIGIN, kisebb MED, eBGP az iBGP előtt, '
                + 'kisebb router ID. Itt az AS_PATH hossza dönt. Az /ip route print-ben a legjobb út DAb (aktív), a tartalék D b – a '
                + 'tartalék már a táblában van, ezért a váltás azonnali.',
            ],
          },
          {
            cim: 'Cisco és MikroTik egymás mellett',
            szoveg: [[
              'router bgp 65001 → /routing bgp instance add name=bgp1 as=65001',
              'bgp router-id 1.1.1.1 → … router-id=1.1.1.1 (a példányban)',
              'neighbor 10.0.12.2 remote-as 65002 → /routing bgp connection add name=toR2 instance=bgp1 remote.address=10.0.12.2 remote.as=65002 local.role=ebgp',
              'network 192.168.1.0 mask 255.255.255.0 → /ip firewall address-list add list=bgp-networks address=192.168.1.0/24 (és output.network=bgp-networks)',
              'show ip bgp summary → /routing bgp session print',
              'show ip route bgp → /ip route print (a b jelzős sorok)',
              'neighbor … shutdown → /routing bgp connection disable toR2',
            ]],
          },
          {
            cim: 'A szimulátor és a valódi eszköz',
            szoveg: [
              'A routerek RB5009 jellegűek (ether1–ether8), üres konfigurációval indulnak (mint a no-defaults visszaállítás után). '
                + 'A szimulátorban nincs valódi TCP: a BGP-üzenetek egy-egy csomagként mennek (narancssárga pötty). A sikertelen '
                + 'kapcsolódást a router 5 másodpercenként újrapróbálja, a változásokat 1 másodpercen belül hirdeti.',
              'A /routing bgp session print és a /routing route print detail kimenete rövidített (a valódi több mezőt ír); a bájtszámok '
                + 'kitaláltak. Nincs routing filter, template, multihop és IPv6 – ezek későbbi feladatokba kerülhetnek.',
            ],
          },
          {
            cim: 'Próbáld ki!',
            szoveg: [[
              'Írd el szándékosan R2-n az egyik kapcsolat AS-ét (`/routing bgp connection set toR1 remote.as=65009`): felépül-e a kapcsolat?',
              'Tiltsd le R1-en a toR3 kapcsolatot (`/routing bgp connection disable toR3`): mit mutat a session print? Utána `enable toR3`.',
              'Vedd fel a bgp-networks listába R1-en a 10.0.12.0/30 linket is, és nézd meg R3-on az /ip route print-et.',
              'Nézd meg R1-en a `/routing bgp connection print` és a `/export` kimenetét: így néz ki a teljes BGP-konfiguráció.',
            ]],
          },
        ],
      },
    },
  });
}(typeof window !== 'undefined' ? window : globalThis));

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'bgp-1'; })[0];
  function ip(p, c) { return 'set interfaces ' + p + ' unit 0 family inet address ' + c; }
  function nev(p) { return p.replace('GigabitEthernet', 'ge-'); }
  // Egy lépés: [teendő célja, eszköz, parancsok, tipp, magyarázat, kész-feltétel]
  function L(cel, eszkoz, be, tipp, miert, kesz) {
    var p = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + '-en: ' + p, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: eszkoz + ': ' + p + '.', miert: miert, be: be, kesz: kesz } };
  }
  function P(eszkoz) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: Array.prototype.slice.call(arguments, 1) }; }
  function valtozat(elso, lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (x) { return x.teendo; });
    tobbi.bemutato = [{ hol: 'eszkoz', eszkoz: elso, szoveg: 'Kattints ' + elso + '-re.', miert: 'Juniper router: a beállítás a `configure` módban készül, és a `commit` után lép életbe.', kesz: { tipus: 'kivalasztva', eszkoz: elso } }]
      .concat(lepesek.map(function (x) { return x.demo; }))
      .concat([{ hol: 'ellenorzes', szoveg: 'Kész! Kattints az Ellenőrzés gombra.', miert: 'Az ellenőrző az eredményt nézi: szomszédságok, BGP-utak, próbák.', kesz: { tipus: 'ellenorzes' } }]);
    return tobbi;
  }
  var JUNOS = { cim: 'BGP Junosban', szoveg: [
    'A saját AS-szám és a router ID a `routing-options` alatt van (`autonomous-system`, `router-id`). A szomszédok csoportokban vannak: `protocols bgp group <név>`, `type external` (eBGP) vagy `type internal` (iBGP).',
    'Nincs `network` parancs: amit a router hirdet, azt házirend (`policy-options policy-statement`) és `export` dönti el. A tanult BGP-utak maguktól továbbmennek, a kapcsolt és statikus hálózatok csak akkor, ha egy házirend elfogadja őket.',
    ['Ellenőrzés: `show bgp summary`, `show route protocol bgp`, `show route advertising-protocol bgp <szomszéd>`, `show route receive-protocol bgp <szomszéd>`.',
      'A BGP-útvonal preferenciája 170 (a Cisco 20 / 200 helyett).'],
  ] };
  var COMMIT = { cim: 'Jelölt konfiguráció', szoveg: ['A `set` és `delete` sorok csak a jelölt konfigurációt írják. `show | compare` mutatja a változást, `commit` érvényesíti, `commit and-quit` ki is lép.'] };

  var EX = function (n) { return 'set policy-options policy-statement LAN term 1 ' + n; };
  function lanHirdet(halo) {
    return [EX('from protocol direct'), EX('from route-filter ' + halo + ' exact'), EX('then accept'), 'set protocols bgp group EBGP export LAN'];
  }
  function alap(as, rid, sz) {
    return ['set routing-options autonomous-system ' + as, 'set routing-options router-id ' + rid, 'set protocols bgp group EBGP type external']
      .concat(sz.map(function (x) { return 'set protocols bgp group EBGP neighbor ' + x[0] + ' peer-as ' + x[1]; }));
  }
  var L1 = '192.168.{L1}', L2 = '192.168.{L2}', L3 = '192.168.{L3}';
  var lepesek = [
    L('Vizsgáld meg R1 kiinduló állapotát: a címeit és az útvonaltábláját.', 'R1', ['show interfaces terse', 'show route'],
      'Most csak Direct és Local sorok vannak: a router csak a saját hálózatait ismeri.', 'BGP még nincs: R1 nem tud a másik két LAN-ról.', P('R1', 'show', 'route')),
    L('Nézd meg R3 meglévő BGP-beállítását és a szomszédai állapotát.', 'R3', ['show configuration protocols bgp', 'show configuration policy-options', 'show bgp summary'],
      'Figyeld meg a házirend route-filter sorát.', 'R3-on már van BGP, de a másik oldalon még nincs, ezért a szomszédok nem Establ állapotúak.', P('R3', 'show', 'bgp', 'summary')),
    L('Indítsd el a BGP-t R1-en a 65001-es AS-ben, 1.1.1.1 router ID-vel, a két külső szomszéddal.', 'R1',
      ['configure'].concat(alap(65001, '1.1.1.1', [['10.0.12.2', 65002], ['10.0.13.2', 65003]]), ['commit']),
      'A szomszéd címe a túloldali router címe a közös linken, a peer-as az ő AS-száma.', 'A commit után R3-mal rögtön felépül a kapcsolat.', { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.13.2' }),
    L('Állítsd be R2-t is: 65002-es AS, 2.2.2.2 router ID, szomszédok R1 és R3.', 'R2',
      ['configure'].concat(alap(65002, '2.2.2.2', [['10.0.12.1', 65001], ['10.0.23.2', 65003]]), ['commit']),
      'Ha rossz a peer-as, a szomszédság nem épül fel.', 'Most mindhárom szomszédság él, de hálózatot még senki nem hirdet helyesen.',
      [{ tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '10.0.12.1' }, { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '10.0.23.2' }]),
    L('Hirdesd meg R1-en a LAN1-et egy házirenddel.', 'R1', lanHirdet(L1 + '.0/24').concat(['commit']),
      'A házirend a közvetlenül kapcsolt LAN-t fogadja el, és a csoport export sora alkalmazza.', 'Junosban a hirdetést házirend vezérli, nem `network` parancs.', { tipus: 'bgp', eszkoz: 'R1', halozatok: [L1 + '.0/24'] }),
    L('Hirdesd meg R2-n a LAN2-t ugyanígy.', 'R2', lanHirdet(L2 + '.0/24').concat(['commit and-quit']),
      'Ugyanaz a házirend, a LAN2 előtagjával.', 'R2 a saját AS-számával hirdeti a LAN2-t mindkét szomszédnak.', { tipus: 'bgp', eszkoz: 'R2', halozatok: [L2 + '.0/24'] }),
    L('Derítsd ki, miért nem látja senki a LAN3-at, és javítsd ki R3 házirendjét.', 'R3',
      ['configure', 'delete policy-options policy-statement LAN term 1 from route-filter 192.168.0.0/16', EX('from route-filter ' + L3 + '.0/24 exact'), 'commit and-quit'],
      'Az exact csak pontosan egyező előtagot fogad el. Mekkora a LAN3 az útvonaltáblában?', 'A /16-os szűrő semmire nem illett: a táblában /24 van.', { tipus: 'bgp', eszkoz: 'R3', halozatok: [L3 + '.0/24'] }),
    L('Figyeld meg R1-en, melyik út a legjobb a LAN2 felé, és mekkora az AS_PATH-ja.', 'R1', ['run show route protocol bgp'],
      'A *[BGP/170] sor a legjobb út; az AS path végén az I az eredetet jelzi.', 'A rövidebb AS_PATH nyer: a közvetlen út egy AS, a kerülő kettő.', P('R1', 'show', 'route', 'protocol', 'bgp')),
    L('Próbáld ki a hibatűrést: kapcsold le R1-en az R2 felé néző portot.', 'R1', ['set interfaces ge-0/0/1 disable', 'commit'],
      'A port lekapcsolása is konfigurációs sor.', 'A közvetlen szomszédság azonnal bomlik, a forgalom R3-on át megy.', { tipus: 'utvonal', eszkoz: 'R1', halozat: L2 + '.0/24', kod: 'B', kovetkezo: '10.0.13.2' }),
    L('Ellenőrizd PC1-ről, hogy a LAN2 most is elérhető.', 'PC1', ['ping ' + L2 + '.10'],
      'Ha az első csomag elvész, próbáld újra.', 'A tartalék út már a táblában volt.', P('PC1', 'ping', L2 + '.10')),
    L('Kapcsold vissza a portot R1-en.', 'R1', ['delete interfaces ge-0/0/1 disable', 'commit and-quit'],
      'A delete törli a disable sort.', 'A link feljön, és újra a rövidebb út lesz a legjobb.', [{ tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '10.0.12.2' }, { tipus: 'utvonal', eszkoz: 'R1', halozat: L2 + '.0/24', kod: 'B', kovetkezo: '10.0.12.2' }]),
  ];
  function router(k) {
    var p = f.kiindulo[k].portok;
    return Object.keys(p).map(function (n) { return ip(nev(n), p[n].ip + '/' + (p[n].maszk === '255.255.255.0' ? 24 : 30)); });
  }
  f.gyartok.juniper = valtozat('R1', lepesek, {
    leiras: [
      'Három autonóm rendszer Juniper routere van háromszögben: R1 az AS 65001, R2 az AS 65002, R3 az AS 65003 routere. Mindegyik mögött egy LAN van egy PC-vel.',
      'A címek ki vannak osztva. R3-at egy kolléga már beállította, R1 és R2 még semmit nem tud a BGP-ről. Építsd fel a szomszédságokat, hirdesd a LAN-okat, és derítsd ki, miért nem látja senki a LAN3-at.',
    ],
    cimterv: f.cimterv.map(function (s) { var t = Object.assign({}, s); t.interfesz = t.interfesz.replace('G0/0/', 'ge-0/0/'); return t; }),
    topologia: { meret: f.topologia.meret, eszkozok: f.topologia.eszkozok, feliratok: f.topologia.feliratok,
      kabelek: f.topologia.kabelek.map(function (k) { return [k[0], nev(k[1]), k[2], nev(k[3])]; }) },
    kiindulo: {
      R1: { parancsok: router('R1') }, R2: { parancsok: router('R2') },
      R3: { parancsok: router('R3').concat(alap(65003, '3.3.3.3', [['10.0.13.1', 65001], ['10.0.23.1', 65002]]), lanHirdet('192.168.0.0/16')) },
      PC1: f.kiindulo.PC1, PC2: f.kiindulo.PC2, PC3: f.kiindulo.PC3,
    },
    celok: f.celok,
    magyarazat: [JUNOS, COMMIT, { cim: 'Az AS_PATH', szoveg: ['Minden AS a saját számát az út elejére teszi. A rövidebb út nyer, és ha egy router a saját AS-ét látja az útban, eldobja (hurokvédelem).'] }],
  });
}(typeof window !== 'undefined' ? window : globalThis));
