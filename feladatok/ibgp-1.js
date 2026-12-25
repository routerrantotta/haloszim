/*
 * Haloszim feladat: iBGP alapok – loopback-szomszédság, full mesh, next-hop-self (ibgp-1)
 *
 * Egy AS (65000) három routere láncban (R1 – R2 – R3), R1 eBGP-vel kapcsolódik a szolgáltatóhoz
 * (ISP, AS 65100). A loopbackek közötti elérést statikus útvonalak adják (a kiinduló állapotban kész).
 *
 * A tanuló dolga: iBGP-szomszédságok loopback címekkel (update-source / local.address), a full mesh
 * szabály megtapasztalása, majd a next-hop-self. Gyártóváltó: Cisco és MikroTik, közös célok.
 */
(function (g) {
  const PC_KIINDULO = {
    PC1: { ip: '192.168.{L}.10', maszk: '255.255.255.0', atjaro: '192.168.{L}.1' },
    PC2: { ip: '198.51.100.10', maszk: '255.255.255.0', atjaro: '198.51.100.1' },
  };
  const ESZKOZOK = [
    { nev: 'ISP', tipus: 'router', x: 170, y: 240, felirat: 'balra' },
    { nev: 'R1', tipus: 'router', x: 340, y: 240 },
    { nev: 'R2', tipus: 'router', x: 510, y: 130, felirat: 'fent' },
    { nev: 'R3', tipus: 'router', x: 680, y: 240, felirat: 'jobbra' },
    { nev: 'PC2', tipus: 'pc', x: 140, y: 370 },
    { nev: 'PC1', tipus: 'pc', x: 710, y: 370 },
  ];
  const FELIRATOK = [
    { x: 210, y: 395, igazit: 'start', szoveg: 'Internet\n198.51.100.0/24', halvany: true },
    { x: 640, y: 395, igazit: 'end', szoveg: 'LAN\n192.168.{L}.0/24', halvany: true },
    { x: 170, y: 185, szoveg: 'AS 65100' },
    { x: 510, y: 55, szoveg: 'AS 65000 (a mi hálózatunk)' },
    { x: 255, y: 275, szoveg: '203.0.113.0/30' },
    { x: 400, y: 165, igazit: 'end', szoveg: '10.0.12.0/30' },
    { x: 620, y: 165, igazit: 'start', szoveg: '10.0.23.0/30' },
    { x: 340, y: 305, szoveg: 'Lo 1.1.1.1', halvany: true },
    { x: 510, y: 200, szoveg: 'Lo 2.2.2.2', halvany: true },
    { x: 620, y: 305, szoveg: 'Lo 3.3.3.3', halvany: true },
  ];
  const CIMEK = (p) => [
    { eszkoz: 'ISP', interfesz: p.isp[0], ip: '198.51.100.1/24', hova: 'Internet (PC2)' },
    { eszkoz: 'ISP', interfesz: p.isp[1], ip: '203.0.113.1/30', hova: 'R1' },
    { eszkoz: 'R1', interfesz: p.r1[0], ip: '203.0.113.2/30', hova: 'ISP (eBGP)' },
    { eszkoz: 'R1', interfesz: p.r1[1], ip: '10.0.12.1/30', hova: 'R2' },
    { eszkoz: 'R1', interfesz: p.lo, ip: '1.1.1.1/32', hova: 'loopback' },
    { eszkoz: 'R2', interfesz: p.r2[0], ip: '10.0.12.2/30', hova: 'R1' },
    { eszkoz: 'R2', interfesz: p.r2[1], ip: '10.0.23.1/30', hova: 'R3' },
    { eszkoz: 'R2', interfesz: p.lo, ip: '2.2.2.2/32', hova: 'loopback' },
    { eszkoz: 'R3', interfesz: p.r3[0], ip: '192.168.{L}.1/24', hova: 'LAN' },
    { eszkoz: 'R3', interfesz: p.r3[1], ip: '10.0.23.2/30', hova: 'R2' },
    { eszkoz: 'R3', interfesz: p.lo, ip: '3.3.3.3/32', hova: 'loopback' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{L}.10/24', atjaro: '192.168.{L}.1', hova: 'LAN' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '198.51.100.10/24', atjaro: '198.51.100.1', hova: 'Internet' },
  ];
  const G = (n) => `GigabitEthernet0/0/${n}`;
  const MASZK30 = '255.255.255.252';
  const LOMASZK = '255.255.255.255';
  const ut = (halozat, maszk, kovetkezo) => ({ halozat, maszk, kovetkezo });

  const CELOK = [
    { tipus: 'bgp', eszkoz: 'R1', as: 65000, routerId: '1.1.1.1', szoveg: 'R1: BGP a 65000-es AS-ben, router ID 1.1.1.1' },
    { tipus: 'bgp', eszkoz: 'R2', as: 65000, routerId: '2.2.2.2', szoveg: 'R2: BGP a 65000-es AS-ben, router ID 2.2.2.2' },
    { tipus: 'bgp', eszkoz: 'R3', as: 65000, routerId: '3.3.3.3', halozatok: ['192.168.{L}.0/24'], szoveg: 'R3: a LAN-t (192.168.{L}.0/24) hirdeti' },
    { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '203.0.113.1', as: 65100, szoveg: 'R1 – ISP: eBGP-szomszédság él' },
    { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '2.2.2.2', as: 65000, szoveg: 'R1 – R2: iBGP a loopback címek között' },
    { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '3.3.3.3', as: 65000, szoveg: 'R1 – R3: iBGP (full mesh)' },
    { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '3.3.3.3', as: 65000, szoveg: 'R2 – R3: iBGP' },
    { tipus: 'bgp-ut', eszkoz: 'R1', halozat: '192.168.{L}.0/24', kovetkezo: '3.3.3.3', szoveg: 'R1: a LAN-t közvetlenül R3-tól ismeri' },
    { tipus: 'bgp-ut', eszkoz: 'R3', halozat: '198.51.100.0/24', asPath: '65100', kovetkezo: '1.1.1.1', szoveg: 'R3: az internetes hálózat NEXT_HOP-ja R1 loopbackje (next-hop-self)' },
    { tipus: 'bgp-ut', eszkoz: 'R2', halozat: '198.51.100.0/24', asPath: '65100', kovetkezo: '1.1.1.1', szoveg: 'R2: ugyanígy R1-en át éri el' },
    { tipus: 'utvonal', eszkoz: 'R3', halozat: '198.51.100.0/24', kod: 'B', szoveg: 'R3 routing táblájában ott a BGP-útvonal' },
    { tipus: 'ping', honnan: 'PC1', ip: '198.51.100.10', db: 3, szoveg: 'PC1 → internet (PC2) ping' },
    { tipus: 'ping', honnan: 'PC2', ip: '192.168.{L}.10', szoveg: 'PC2 → PC1 ping' },
  ];

  const kivalaszt = {
    hol: 'eszkoz', eszkoz: 'R1',
    szoveg: 'Kattints R1-re a rajzon (vagy fent az R1 fülre).',
    miert: 'R1 a határrouter: ő beszél a szolgáltatóval (eBGP), és neki kell továbbadnia a tanultakat a belső routereknek (iBGP).',
    kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
  };

  const MAGYARAZAT_KOZOS = [
    {
      cim: 'eBGP és iBGP: mi a különbség?',
      szoveg: [
        'eBGP: a két szomszéd MÁSIK AS-ben van. iBGP: a két szomszéd UGYANABBAN az AS-ben van. A router ezt abból tudja, hogy a '
          + 'szomszéd AS-száma egyezik-e a sajátjával.',
        'iBGP-n a router nem írja be az AS-ét az AS_PATH-ba, alapból nem cseréli le a NEXT_HOP-ot, és az útvonal 200-as '
          + 'adminisztratív távolságot kap (eBGP: 20). A szomszédnak nem kell közvetlenül kapcsolódnia.',
      ],
    },
    {
      cim: 'Miért loopback címek között?',
      szoveg: [
        'A loopback virtuális interfész: nem tud „kihúzódni”. Ha két router között több út is van, a loopbackek közti '
          + 'szomszédság egy link kiesésekor is élhet. Ehhez a loopbackeknek elérhetőnek kell lenniük (itt statikus útvonalakkal, '
          + 'a valóságban többnyire OSPF-fel).',
        'A BGP alapból a kimenő interfész címéről küldi a csomagjait, a szomszéd viszont a loopbackünket várja. Ezért kell '
          + 'megmondani a forráscímet.',
      ],
    },
    {
      cim: 'A full mesh szabály',
      szoveg: [
        'Amit egy router iBGP-n tanult, azt NEM adja tovább másik iBGP-szomszédnak. Ez hurokvédelem: AS-en belül az AS_PATH nem '
          + 'változik, így abból nem látszana a hurok.',
        'Ezért az AS minden BGP-routerének minden másikkal szomszédságban kell lennie (full mesh): 3 routernél 3, 10 routernél '
          + 'már 45 kapcsolat. Nagy hálózatban ezt route reflector vagy konföderáció váltja ki (ezek itt nincsenek).',
      ],
    },
    {
      cim: 'next-hop-self',
      szoveg: [
        'A szolgáltatótól tanult útvonal NEXT_HOP-ja a szolgáltató címe (203.0.113.1). iBGP-n ez változatlanul megy tovább, de a '
          + 'belső routerek nem ismerik a 203.0.113.0/30 hálózatot, ezért az útvonalat érvénytelennek tartják.',
        'Megoldás: a határrouter a saját címét írja be NEXT_HOP-nak a belső szomszédai felé. (Másik megoldás: a külső linket is '
          + 'hirdetni a belső protokollban.)',
      ],
    },
    {
      cim: 'Ellenőrző kérdések',
      szoveg: [
        '1. Miért nem látta R1 a LAN-t, amikor csak R1–R2 és R2–R3 szomszédság volt? (R2 az iBGP-n tanult utat nem adja tovább.)',
        '2. Miért volt érvénytelen R3-on az internetes útvonal? (A NEXT_HOP nem volt elérhető.)',
        '3. Hány iBGP-kapcsolat kell 5 routerhez? (10.)',
      ],
    },
  ];

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'ibgp-1',
    tipus: 'Dinamikus routing',
    cim: 'iBGP alapok: loopback, full mesh, next-hop-self',
    szint: 'haladó',
    valtozok: { L: { tipus: 'szam', alap: 10, min: 10, max: 250 } },
    leiras: [
      'A céged saját autonóm rendszert (AS 65000) üzemeltet három routerrel: R1 – R2 – R3. R1 kapcsolódik a szolgáltatóhoz '
        + '(ISP, AS 65100), a felhasználók gépei R3 mögött vannak.',
      'A címek ki vannak osztva, a loopbackek egymást statikus útvonalakkal elérik, a szolgáltató routere kész. A feladat: '
        + 'állítsd be az eBGP-t és az iBGP-t úgy, hogy PC1 elérje az internetes gépet (PC2).',
    ],
    lepesek: [
      {
        cel: 'Vizsgáld meg a kiinduló állapotot: R1 routing tábláját, és próbáld ki, hogy R1 eléri-e R3 loopback címét.',
        parancsok: 'R1-en: `enable`, `show ip route`, `ping 3.3.3.3`',
        tippek: ['Az S kódú sorok a statikus útvonalak: ezek viszik a loopbackek közti forgalmat.'],
      },
      {
        cel: 'Indítsd el a BGP-t R1-en (AS 65000, router ID 1.1.1.1): eBGP a szolgáltatóval, iBGP R2 loopback címével.',
        parancsok: '`configure terminal`, `router bgp 65000`, `bgp router-id 1.1.1.1`, `neighbor 203.0.113.1 remote-as 65100`, '
          + '`neighbor 2.2.2.2 remote-as 65000`',
        tippek: ['Az iBGP-szomszéd AS-száma ugyanaz, mint a saját AS.'],
      },
      {
        cel: 'Állítsd be R2-t (router ID 2.2.2.2) két iBGP-szomszéddal: R1 és R3 loopback címe. Nézd meg, felépült-e a szomszédság.',
        parancsok: 'R2-n: `enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 2.2.2.2`, `neighbor 1.1.1.1 remote-as 65000`, '
          + '`neighbor 3.3.3.3 remote-as 65000`, `do show ip bgp summary`',
        tippek: ['Ha az utolsó oszlopban Active vagy Idle áll, a szomszédság nem él. Gondold meg, milyen forráscímről mennek a csomagok.'],
      },
      {
        cel: 'Érd el, hogy R1 és R2 a loopback címéről beszéljen a belső szomszédaival.',
        parancsok: 'R2-n: `neighbor 1.1.1.1 update-source loopback0`, `neighbor 3.3.3.3 update-source loopback0`; '
          + 'R1-en: `neighbor 2.2.2.2 update-source loopback0`',
        tippek: ['Az update-source mondja meg, melyik interfész címe legyen a BGP-csomagok forrása.'],
      },
      {
        cel: 'Állítsd be R3-at (router ID 3.3.3.3) R2-vel mint iBGP-szomszéddal, és hirdesd meg a LAN-t.',
        parancsok: 'R3-on: `enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 3.3.3.3`, `neighbor 2.2.2.2 remote-as 65000`, '
          + '`neighbor 2.2.2.2 update-source loopback0`, `network 192.168.{L}.0 mask 255.255.255.0`',
        tippek: ['A network parancs csak a pontosan egyező (cím és maszk) hálózatot hirdeti.'],
      },
      {
        cel: 'Figyeld meg, hogy R2 ismeri a LAN-t, R1 viszont nem. Pótold a hiányzó iBGP-szomszédságot (full mesh).',
        parancsok: 'R1-en: `do show ip bgp`; majd `neighbor 3.3.3.3 remote-as 65000`, `neighbor 3.3.3.3 update-source loopback0`; '
          + 'R3-on: `neighbor 1.1.1.1 remote-as 65000`, `neighbor 1.1.1.1 update-source loopback0`',
        tippek: ['Amit egy router iBGP-n tanult, azt nem adja tovább iBGP-n.'],
      },
      {
        cel: 'Derítsd ki, miért nem használja R3 az internetes hálózat útvonalát, és javítsd ki R1-en.',
        parancsok: 'R3-on: `do show ip bgp` (a 198.51.100.0 sora előtt nincs * jel); R1-en: `neighbor 3.3.3.3 next-hop-self`, '
          + '`neighbor 2.2.2.2 next-hop-self`',
        tippek: ['Nézd meg a Next Hop oszlopot: van R3-nak útvonala oda?'],
      },
      {
        cel: 'Végső ellenőrzés: PC1 érje el az internetes gépet.',
        parancsok: 'PC1-en: `ping 198.51.100.10`, `tracert 198.51.100.10`',
        tippek: ['Az első ping elveszhet az ARP miatt: ismételd meg.'],
      },
    ],
    cimterv: CIMEK({ isp: ['G0/0/0', 'G0/0/1'], r1: ['G0/0/0', 'G0/0/1'], r2: ['G0/0/1', 'G0/0/2'], r3: ['G0/0/0', 'G0/0/2'], lo: 'Loopback0' }),
    topologia: {
      meret: { szel: 860, mag: 490 },
      eszkozok: ESZKOZOK,
      kabelek: [
        ['ISP', G(0), 'PC2', 'FastEthernet0'],
        ['ISP', G(1), 'R1', G(0)],
        ['R1', G(1), 'R2', G(1)],
        ['R2', G(2), 'R3', G(2)],
        ['R3', G(0), 'PC1', 'FastEthernet0'],
      ],
      feliratok: FELIRATOK,
    },
    kiindulo: {
      ISP: {
        portok: {
          [G(0)]: { ip: '198.51.100.1', maszk: '255.255.255.0', leiras: 'Internet' },
          [G(1)]: { ip: '203.0.113.1', maszk: MASZK30, leiras: 'Ugyfel (AS 65000)' },
        },
        bgp: { as: 65100, routerId: '100.100.100.100', szomszedok: [{ cim: '203.0.113.2', remoteAs: 65000 }], halozatok: [{ cim: '198.51.100.0', hossz: 24 }] },
      },
      R1: {
        portok: {
          [G(0)]: { ip: '203.0.113.2', maszk: MASZK30, leiras: 'ISP fele' },
          [G(1)]: { ip: '10.0.12.1', maszk: MASZK30, leiras: 'R2 fele' },
          Loopback0: { ip: '1.1.1.1', maszk: LOMASZK },
        },
        statikus: [ut('2.2.2.2', LOMASZK, '10.0.12.2'), ut('3.3.3.3', LOMASZK, '10.0.12.2'), ut('10.0.23.0', MASZK30, '10.0.12.2')],
      },
      R2: {
        portok: {
          [G(1)]: { ip: '10.0.12.2', maszk: MASZK30, leiras: 'R1 fele' },
          [G(2)]: { ip: '10.0.23.1', maszk: MASZK30, leiras: 'R3 fele' },
          Loopback0: { ip: '2.2.2.2', maszk: LOMASZK },
        },
        statikus: [ut('1.1.1.1', LOMASZK, '10.0.12.1'), ut('3.3.3.3', LOMASZK, '10.0.23.2')],
      },
      R3: {
        portok: {
          [G(0)]: { ip: '192.168.{L}.1', maszk: '255.255.255.0', leiras: 'LAN' },
          [G(2)]: { ip: '10.0.23.2', maszk: MASZK30, leiras: 'R2 fele' },
          Loopback0: { ip: '3.3.3.3', maszk: LOMASZK },
        },
        statikus: [ut('1.1.1.1', LOMASZK, '10.0.23.1'), ut('2.2.2.2', LOMASZK, '10.0.23.1'), ut('10.0.12.0', MASZK30, '10.0.23.1')],
      },
      ...PC_KIINDULO,
    },
    celok: CELOK,
    bemutato: [
      kivalaszt,
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg a kiinduló állapotot: `enable`, `show ip route`, majd `ping 3.3.3.3`.',
        miert: 'Az S sorok statikus útvonalak a többi router loopbackjéhez: ez az „alap”, amire az iBGP épül. A ping sikeres.',
        be: ['enable', 'show ip route', 'ping 3.3.3.3'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['ping', '3.3.3.3'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'BGP R1-en: `configure terminal`, `router bgp 65000`, `bgp router-id 1.1.1.1`, `neighbor 203.0.113.1 remote-as 65100`, '
          + '`neighbor 2.2.2.2 remote-as 65000`.',
        miert: 'Az első szomszéd másik AS-ben van (eBGP), a második a sajátunkban (iBGP). Az eBGP pár másodperc alatt felépül.',
        be: ['configure terminal', 'router bgp 65000', 'bgp router-id 1.1.1.1', 'neighbor 203.0.113.1 remote-as 65100', 'neighbor 2.2.2.2 remote-as 65000'],
        kesz: { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '203.0.113.1' },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2-n: `enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 2.2.2.2`, `neighbor 1.1.1.1 remote-as 65000`, '
          + '`neighbor 3.3.3.3 remote-as 65000`, majd `do show ip bgp summary`.',
        miert: 'A szomszédság NEM épül fel (Idle vagy Active áll az utolsó oszlopban): R2 a 10.0.12.2 címéről küld, de R1 a 2.2.2.2-t várja. Fordítva ugyanez.',
        be: ['enable', 'configure terminal', 'router bgp 65000', 'bgp router-id 2.2.2.2', 'neighbor 1.1.1.1 remote-as 65000',
          'neighbor 3.3.3.3 remote-as 65000', 'do show ip bgp summary'],
        kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['show', 'ip', 'bgp', 'summary'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Add meg a forrásinterfészt: `neighbor 1.1.1.1 update-source loopback0` és `neighbor 3.3.3.3 update-source loopback0`.',
        miert: 'Most R2 a 2.2.2.2 címről szól R1-hez, amit R1 vár, ezért felépül a kapcsolat.',
        be: ['neighbor 1.1.1.1 update-source loopback0', 'neighbor 3.3.3.3 update-source loopback0'],
        kesz: { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '1.1.1.1' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en is: `neighbor 2.2.2.2 update-source loopback0`.',
        miert: 'A kapcsolat már él (elég, ha az egyik fél jó címről kezdeményez), de mindkét oldalon beállítjuk, hogy bármelyik '
          + 'fél újra tudja építeni.',
        be: ['neighbor 2.2.2.2 update-source loopback0'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['neighbor', '2.2.2.2', 'update-source'] },
      },
      {
        hol: 'terminal', eszkoz: 'R3',
        szoveg: 'R3-on: `enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 3.3.3.3`, `neighbor 2.2.2.2 remote-as 65000`, '
          + '`neighbor 2.2.2.2 update-source loopback0`, `network 192.168.{L}.0 mask 255.255.255.0`.',
        miert: 'R3 most csak R2-vel áll szomszédságban, és neki hirdeti a LAN-t.',
        be: ['enable', 'configure terminal', 'router bgp 65000', 'bgp router-id 3.3.3.3', 'neighbor 2.2.2.2 remote-as 65000',
          'neighbor 2.2.2.2 update-source loopback0', 'network 192.168.{L}.0 mask 255.255.255.0'],
        kesz: [{ tipus: 'bgp-szomszed', eszkoz: 'R3', cim: '2.2.2.2' }, { tipus: 'bgp', eszkoz: 'R3', halozatok: ['192.168.{L}.0/24'] }],
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg R1 BGP-tábláját: `do show ip bgp`.',
        miert: 'A LAN hiányzik! R2 megkapta R3-tól, de iBGP-n tanult utat nem ad tovább iBGP-n. Ez a full mesh szabály.',
        be: ['do show ip bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Vedd fel R3-at: `neighbor 3.3.3.3 remote-as 65000`, `neighbor 3.3.3.3 update-source loopback0`.',
        miert: 'R1 és R3 nincs közvetlen kábellel összekötve, iBGP-ben ez nem is kell: elég, ha a loopbackek elérik egymást.',
        be: ['neighbor 3.3.3.3 remote-as 65000', 'neighbor 3.3.3.3 update-source loopback0'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['neighbor', '3.3.3.3', 'update-source'] },
      },
      {
        hol: 'terminal', eszkoz: 'R3',
        szoveg: 'R3-on a párja: `neighbor 1.1.1.1 remote-as 65000`, `neighbor 1.1.1.1 update-source loopback0`.',
        miert: 'Kész a full mesh: R1–R2, R2–R3, R1–R3.',
        be: ['neighbor 1.1.1.1 remote-as 65000', 'neighbor 1.1.1.1 update-source loopback0'],
        kesz: { tipus: 'bgp-szomszed', eszkoz: 'R3', cim: '1.1.1.1' },
      },
      {
        hol: 'terminal', eszkoz: 'R3',
        szoveg: 'Nézd meg R3 tábláját: `do show ip bgp`.',
        miert: 'A 198.51.100.0 ott van, de nincs előtte * (nem érvényes): a Next Hop 203.0.113.1, amelyhez R3-nak nincs útvonala.',
        be: ['do show ip bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['show', 'ip', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en: `neighbor 3.3.3.3 next-hop-self` és `neighbor 2.2.2.2 next-hop-self`.',
        miert: 'R1 innentől a saját loopbackjét írja be NEXT_HOP-nak, amit a belső routerek elérnek.',
        be: ['neighbor 3.3.3.3 next-hop-self', 'neighbor 2.2.2.2 next-hop-self'],
        kesz: [
          { tipus: 'bgp-ut', eszkoz: 'R3', halozat: '198.51.100.0/24', kovetkezo: '1.1.1.1' },
          { tipus: 'bgp-ut', eszkoz: 'R2', halozat: '198.51.100.0/24', kovetkezo: '1.1.1.1' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'R3',
        szoveg: 'Nézd meg R3 routing tábláját: `do show ip route`.',
        miert: 'B 198.51.100.0/24 [200/0] via 1.1.1.1: a 200 az iBGP adminisztratív távolsága.',
        be: ['do show ip route'],
        kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['show', 'ip', 'route'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'Próbáld ki PC1-ről: `ping 198.51.100.10`.',
        miert: 'Az oda- és a visszaút is megvan: az ISP az R1-től eBGP-n tanulta a LAN-t.',
        be: ['ping 198.51.100.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '198.51.100.10'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kattints az Ellenőrzés gombra.',
        miert: 'Minden célnak zöldnek kell lennie.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    magyarazat: [
      ...MAGYARAZAT_KOZOS,
      {
        cim: 'A szimulátor eltérései',
        szoveg: ['Nincs valódi TCP-kapcsolat, a szomszédság és a hirdetések másodpercek alatt lezajlanak. Route reflector és '
          + 'konföderáció nincs.'],
      },
    ],
    gyartok: {
      mikrotik: {
        lepesek: [
          {
            cel: 'Vizsgáld meg a kiinduló állapotot: R1 routing tábláját, és próbáld ki, hogy R1 eléri-e R3 loopback címét.',
            parancsok: 'R1-en: `/ip route print`, `/ping 3.3.3.3 count=3`',
            tippek: ['Az As jelű sorok a statikus útvonalak a loopbackekhez.'],
          },
          {
            cel: 'Hozz létre R1-en BGP-példányt (AS 65000, router ID 1.1.1.1), eBGP-kapcsolatot a szolgáltatóhoz és iBGP-kapcsolatot R2 loopback címéhez.',
            parancsok: '`/routing bgp instance add name=bgp1 as=65000 router-id=1.1.1.1`, '
              + '`/routing bgp connection add name=toISP instance=bgp1 remote.address=203.0.113.1 remote.as=65100 local.role=ebgp`, '
              + '`/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp`',
            tippek: ['iBGP-nél a local.role értéke ibgp, a remote.as a saját AS.'],
          },
          {
            cel: 'Állítsd be R2-t (router ID 2.2.2.2) két iBGP-kapcsolattal (R1 és R3 loopback címe), és nézd meg, felépültek-e.',
            parancsok: 'R2-n: `/routing bgp instance add name=bgp1 as=65000 router-id=2.2.2.2`, '
              + '`/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp`, '
              + '`/routing bgp connection add name=toR3 instance=bgp1 remote.address=3.3.3.3 remote.as=65000 local.role=ibgp`, '
              + '`/routing bgp session print`',
            tippek: ['Az E jelző hiánya: a kapcsolat nem él. Milyen forráscímről mennek a csomagok?'],
          },
          {
            cel: 'Érd el, hogy R1 és R2 a loopback címéről beszéljen a belső szomszédaival.',
            parancsok: 'R2-n: `/routing bgp connection set toR1 local.address=2.2.2.2`, `/routing bgp connection set toR3 local.address=2.2.2.2`; '
              + 'R1-en: `/routing bgp connection set toR2 local.address=1.1.1.1`',
            tippek: ['A kapcsolat local.address mezője a forráscím (a Cisco update-source párja).'],
          },
          {
            cel: 'Állítsd be R3-at (router ID 3.3.3.3) R2 felé iBGP-vel, és hirdesd meg a LAN-t címlistából.',
            parancsok: 'R3-on: `/ip firewall address-list add list=bgp-networks address=192.168.{L}.0/24`, '
              + '`/routing bgp instance add name=bgp1 as=65000 router-id=3.3.3.3`, '
              + '`/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp local.address=3.3.3.3 output.network=bgp-networks`',
            tippek: ['RouterOS-ben az output.network címlistájának hálózatai mennek ki.'],
          },
          {
            cel: 'Figyeld meg, hogy R2 ismeri a LAN-t, R1 viszont nem. Pótold a hiányzó iBGP-kapcsolatot (full mesh).',
            parancsok: 'R1-en: `/ip route print`; majd `/routing bgp connection add name=toR3 instance=bgp1 remote.address=3.3.3.3 remote.as=65000 local.role=ibgp local.address=1.1.1.1`; '
              + 'R3-on: `/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp local.address=3.3.3.3 output.network=bgp-networks`',
            tippek: ['Amit egy router iBGP-n tanult, azt nem adja tovább iBGP-n.'],
          },
          {
            cel: 'Derítsd ki, miért nem aktív R3-on az internetes hálózat útvonala, és javítsd ki R1-en.',
            parancsok: 'R3-on: `/ip route print`; R1-en: `/routing bgp connection set toR3 nexthop-choice=force-self`, '
              + '`/routing bgp connection set toR2 nexthop-choice=force-self`',
            tippek: ['Nézd meg az átjárót (GATEWAY): van R3-nak útvonala oda?'],
          },
          {
            cel: 'Végső ellenőrzés: PC1 érje el az internetes gépet.',
            parancsok: 'PC1-en: `ping 198.51.100.10`, `tracert 198.51.100.10`',
            tippek: ['Az első ping elveszhet az ARP miatt: ismételd meg.'],
          },
        ],
        cimterv: CIMEK({ isp: ['ether1', 'ether2'], r1: ['ether1', 'ether2'], r2: ['ether2', 'ether3'], r3: ['ether1', 'ether3'], lo: 'lo' }),
        topologia: {
          meret: { szel: 860, mag: 490 },
          eszkozok: ESZKOZOK,
          kabelek: [
            ['ISP', 'ether1', 'PC2', 'FastEthernet0'],
            ['ISP', 'ether2', 'R1', 'ether1'],
            ['R1', 'ether2', 'R2', 'ether2'],
            ['R2', 'ether3', 'R3', 'ether3'],
            ['R3', 'ether1', 'PC1', 'FastEthernet0'],
          ],
          feliratok: FELIRATOK,
        },
        kiindulo: {
          ISP: {
            ipCimek: [{ cim: '198.51.100.1/24', interfesz: 'ether1' }, { cim: '203.0.113.1/30', interfesz: 'ether2' }],
            cimListak: [{ lista: 'bgp-networks', cim: '198.51.100.0/24' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65100, routerId: '100.100.100.100' }],
            bgpKapcsolatok: [{ nev: 'toUgyfel', peldany: 'bgp1', remoteCim: '203.0.113.2', remoteAs: 65000, halozatLista: 'bgp-networks' }],
          },
          R1: {
            ipCimek: [{ cim: '203.0.113.2/30', interfesz: 'ether1' }, { cim: '10.0.12.1/30', interfesz: 'ether2' }, { cim: '1.1.1.1/32', interfesz: 'lo' }],
            mtUtak: [{ dst: '2.2.2.2/32', gateway: '10.0.12.2' }, { dst: '3.3.3.3/32', gateway: '10.0.12.2' }, { dst: '10.0.23.0/30', gateway: '10.0.12.2' }],
          },
          R2: {
            ipCimek: [{ cim: '10.0.12.2/30', interfesz: 'ether2' }, { cim: '10.0.23.1/30', interfesz: 'ether3' }, { cim: '2.2.2.2/32', interfesz: 'lo' }],
            mtUtak: [{ dst: '1.1.1.1/32', gateway: '10.0.12.1' }, { dst: '3.3.3.3/32', gateway: '10.0.23.2' }],
          },
          R3: {
            ipCimek: [{ cim: '192.168.{L}.1/24', interfesz: 'ether1' }, { cim: '10.0.23.2/30', interfesz: 'ether3' }, { cim: '3.3.3.3/32', interfesz: 'lo' }],
            mtUtak: [{ dst: '1.1.1.1/32', gateway: '10.0.23.1' }, { dst: '2.2.2.2/32', gateway: '10.0.23.1' }, { dst: '10.0.12.0/30', gateway: '10.0.23.1' }],
          },
          ...PC_KIINDULO,
        },
        bemutato: [
          kivalaszt,
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg a kiinduló állapotot: `/ip route print`, majd `/ping 3.3.3.3 count=3`.',
            miert: 'A statikus útvonalak viszik a loopbackek közti forgalmat: erre épül az iBGP.',
            be: ['/ip route print', '/ping 3.3.3.3 count=3'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'BGP R1-en: `/routing bgp instance add name=bgp1 as=65000 router-id=1.1.1.1`, '
              + '`/routing bgp connection add name=toISP instance=bgp1 remote.address=203.0.113.1 remote.as=65100 local.role=ebgp`, '
              + '`/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp`.',
            miert: 'Az egyik kapcsolat eBGP (másik AS), a másik iBGP (saját AS).',
            be: ['/routing bgp instance add name=bgp1 as=65000 router-id=1.1.1.1',
              '/routing bgp connection add name=toISP instance=bgp1 remote.address=203.0.113.1 remote.as=65100 local.role=ebgp',
              '/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp'],
            kesz: { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '203.0.113.1' },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'R2-n: `/routing bgp instance add name=bgp1 as=65000 router-id=2.2.2.2`, '
              + '`/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp`, '
              + '`/routing bgp connection add name=toR3 instance=bgp1 remote.address=3.3.3.3 remote.as=65000 local.role=ibgp`, '
              + 'majd `/routing bgp session print`.',
            miert: 'Nincs E jelző: R2 a 10.0.12.2 címről küld, R1 viszont a 2.2.2.2-t várja.',
            be: ['/routing bgp instance add name=bgp1 as=65000 router-id=2.2.2.2',
              '/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp',
              '/routing bgp connection add name=toR3 instance=bgp1 remote.address=3.3.3.3 remote.as=65000 local.role=ibgp',
              '/routing bgp session print'],
            kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['/routing', 'bgp', 'session', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'Add meg a forráscímet: `/routing bgp connection set toR1 local.address=2.2.2.2` és `/routing bgp connection set toR3 local.address=2.2.2.2`.',
            miert: 'Most a loopbackről szól R2, ezért R1 elfogadja a kapcsolatot.',
            be: ['/routing bgp connection set toR1 local.address=2.2.2.2', '/routing bgp connection set toR3 local.address=2.2.2.2'],
            kesz: { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '1.1.1.1' },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'R1-en is: `/routing bgp connection set toR2 local.address=1.1.1.1`.',
            miert: 'Mindkét oldalon beállítjuk, hogy bármelyik fél újra tudja építeni a kapcsolatot.',
            be: ['/routing bgp connection set toR2 local.address=1.1.1.1'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/routing', 'bgp', 'connection', 'set'] },
          },
          {
            hol: 'terminal', eszkoz: 'R3',
            szoveg: 'R3-on: `/ip firewall address-list add list=bgp-networks address=192.168.{L}.0/24`, '
              + '`/routing bgp instance add name=bgp1 as=65000 router-id=3.3.3.3`, '
              + '`/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp local.address=3.3.3.3 output.network=bgp-networks`.',
            miert: 'R3 most csak R2-nek hirdeti a LAN-t.',
            be: ['/ip firewall address-list add list=bgp-networks address=192.168.{L}.0/24',
              '/routing bgp instance add name=bgp1 as=65000 router-id=3.3.3.3',
              '/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp local.address=3.3.3.3 output.network=bgp-networks'],
            kesz: [{ tipus: 'bgp-szomszed', eszkoz: 'R3', cim: '2.2.2.2' }, { tipus: 'bgp', eszkoz: 'R3', halozatok: ['192.168.{L}.0/24'] }],
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Nézd meg R1 útvonalait: `/ip route print`.',
            miert: 'A LAN hiányzik: R2 az iBGP-n tanult utat nem adja tovább iBGP-n (full mesh szabály).',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Vedd fel R3-at: `/routing bgp connection add name=toR3 instance=bgp1 remote.address=3.3.3.3 remote.as=65000 local.role=ibgp local.address=1.1.1.1`.',
            miert: 'iBGP-ben nem kell közvetlen kábel, csak elérhető loopback.',
            be: ['/routing bgp connection add name=toR3 instance=bgp1 remote.address=3.3.3.3 remote.as=65000 local.role=ibgp local.address=1.1.1.1'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/routing', 'bgp', 'connection', 'add'] },
          },
          {
            hol: 'terminal', eszkoz: 'R3',
            szoveg: 'R3-on a párja: `/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp local.address=3.3.3.3 output.network=bgp-networks`.',
            miert: 'Kész a full mesh.',
            be: ['/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp local.address=3.3.3.3 output.network=bgp-networks'],
            kesz: { tipus: 'bgp-szomszed', eszkoz: 'R3', cim: '1.1.1.1' },
          },
          {
            hol: 'terminal', eszkoz: 'R3',
            szoveg: 'Nézd meg R3 útvonalait: `/ip route print`.',
            miert: 'A 198.51.100.0/24 sor nem aktív (nincs A jelző): az átjáró 203.0.113.1, amit R3 nem ér el.',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'R1-en: `/routing bgp connection set toR3 nexthop-choice=force-self` és `/routing bgp connection set toR2 nexthop-choice=force-self`.',
            miert: 'R1 a saját loopbackjét írja be NEXT_HOP-nak (a Cisco next-hop-self párja).',
            be: ['/routing bgp connection set toR3 nexthop-choice=force-self', '/routing bgp connection set toR2 nexthop-choice=force-self'],
            kesz: [
              { tipus: 'bgp-ut', eszkoz: 'R3', halozat: '198.51.100.0/24', kovetkezo: '1.1.1.1' },
              { tipus: 'bgp-ut', eszkoz: 'R2', halozat: '198.51.100.0/24', kovetkezo: '1.1.1.1' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'R3',
            szoveg: 'Nézd meg részletesen: `/routing route print detail`.',
            miert: 'A 198.51.100.0/24 most aktív (Ab), az átjáró 1.1.1.1, a távolság 200: ez az iBGP-útvonal.',
            be: ['/routing route print detail'],
            kesz: { tipus: 'parancs', eszkoz: 'R3', szavak: ['/routing', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'Próbáld ki PC1-ről: `ping 198.51.100.10`.',
            miert: 'Az oda- és a visszaút is megvan.',
            be: ['ping 198.51.100.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '198.51.100.10'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kattints az Ellenőrzés gombra.',
            miert: 'Minden célnak zöldnek kell lennie.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        magyarazat: [
          ...MAGYARAZAT_KOZOS,
          {
            cim: 'Cisco és MikroTik',
            szoveg: ['update-source = local.address; next-hop-self = nexthop-choice=force-self; a loopback Ciscón interface '
              + 'loopback0, RouterOS-ben a beépített lo. RouterOS-ben a saját hálózatot címlista (output.network) adja.'],
          },
        ],
      },
    },
  });
})(globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'ibgp-1'; })[0];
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

  var G = function (n) { return 'ge-0/0/' + n; };
  // A Juniper routerek portjai és címei az eredeti feladatból; a szolgáltatói routerek Ciscók maradnak.
  function juniper(k) {
    var p = f.kiindulo[k].portok, ki = [];
    Object.keys(p).forEach(function (n) {
      var h = p[n].maszk === '255.255.255.0' ? 24 : p[n].maszk === '255.255.255.255' ? 32 : 30;
      ki.push(ip(n === 'Loopback0' ? 'lo0' : nev(n), p[n].ip + '/' + h));
    });
    (f.kiindulo[k].statikus || []).forEach(function (s) {
      var h = s.maszk === '255.255.255.255' ? 32 : s.maszk === '255.255.255.0' ? 24 : 30;
      ki.push('set routing-options static route ' + s.halozat + '/' + h + ' next-hop ' + s.kovetkezo);
    });
    return ki;
  }
  function kiindulas(sajat, extra) {
    var ki = {};
    Object.keys(f.kiindulo).forEach(function (k) {
      ki[k] = sajat.indexOf(k) >= 0 ? { parancsok: juniper(k).concat((extra || {})[k] || []) } : f.kiindulo[k];
    });
    return ki;
  }
  function topo(sajat) {
    return { meret: f.topologia.meret, feliratok: f.topologia.feliratok,
      eszkozok: f.topologia.eszkozok.map(function (e) { return Object.assign({}, e, { gyarto: sajat.indexOf(e.nev) >= 0 ? 'juniper' : 'cisco' }); }),
      kabelek: f.topologia.kabelek.map(function (k) {
        return [k[0], sajat.indexOf(k[0]) >= 0 ? nev(k[1]) : k[1], k[2], sajat.indexOf(k[2]) >= 0 ? nev(k[3]) : k[3]];
      }) };
  }
  function cimterv(sajat) {
    return f.cimterv.map(function (s) {
      var t = Object.assign({}, s);
      if (sajat.indexOf(t.eszkoz) >= 0) t.interfesz = t.interfesz.replace('G0/0/', 'ge-0/0/').replace('Loopback0', 'lo0');
      return t;
    });
  }
  var ISPMEGJ = { cim: 'Vegyes hálózat', szoveg: ['A szolgáltatók routerei Cisco (IOS-szerű) eszközök: a BGP szabványos protokoll, a két gyártó gond nélkül beszélget.'] };
  function asz(as, rid) { return ['set routing-options autonomous-system ' + as, 'set routing-options router-id ' + rid]; }
  function ebgp(cim, as) { return ['set protocols bgp group ISP type external', 'set protocols bgp group ISP neighbor ' + cim + ' peer-as ' + as]; }
  function ibgp(helyi, tarsak) {
    return ['set protocols bgp group BELSO type internal', 'set protocols bgp group BELSO local-address ' + helyi]
      .concat(tarsak.map(function (c) { return 'set protocols bgp group BELSO neighbor ' + c; }));
  }
  function pol(n, s) { return 'set policy-options policy-statement ' + n + ' ' + s; }
  var NHS = [pol('NHS', 'term 1 from protocol bgp'), pol('NHS', 'term 1 then next-hop self'), 'set protocols bgp group BELSO export NHS'];
  function lan(halo) {
    return [pol('LAN', 'term 1 from protocol direct'), pol('LAN', 'term 1 from route-filter ' + halo + ' exact'), pol('LAN', 'term 1 then accept'), 'set protocols bgp group ISP export LAN', 'set protocols bgp group BELSO export LAN'];
  }
  function sz(e, c) { return { tipus: 'bgp-szomszed', eszkoz: e, cim: c }; }

  var R = ['R1', 'R2', 'R3'], LAN = '192.168.{L}.0/24';
  var lepesek = [
    L('Vizsgáld meg R1 útvonaltábláját, és próbáld ki, eléri-e R3 loopback címét.', 'R1', ['show route', 'ping 3.3.3.3 count 3'],
      'A Static sorok viszik a loopbackek közti forgalmat.', 'Erre az alapra épül az iBGP.', P('R1', 'ping', '3.3.3.3')),
    L('Indítsd el a BGP-t R1-en: külső szomszéd a szolgáltató, belső szomszéd R2 és R3 loopback címe.', 'R1',
      ['configure'].concat(asz(65000, '1.1.1.1'), ebgp('203.0.113.1', 65100), ibgp('1.1.1.1', ['2.2.2.2', '3.3.3.3']), ['commit']),
      'A belső csoportban a local-address a saját loopback.', 'iBGP-nél a peer-as nem kell: a saját AS.', sz('R1', '203.0.113.1')),
    L('Állítsd be R2-t két belső szomszéddal.', 'R2', ['configure'].concat(asz(65000, '2.2.2.2'), ibgp('2.2.2.2', ['1.1.1.1', '3.3.3.3']), ['commit and-quit']),
      'R2-nek nincs külső szomszédja.', 'Az R1–R2 kapcsolat a loopbackek között épül fel.', sz('R2', '1.1.1.1')),
    L('Állítsd be R3-at is (full mesh: mindenki mindenkivel).', 'R3', ['configure'].concat(asz(65000, '3.3.3.3'), ibgp('3.3.3.3', ['1.1.1.1', '2.2.2.2']), ['commit']),
      'iBGP-n tanult utat a router nem ad tovább iBGP-n, ezért kell a közvetlen R1–R3 szomszédság.', 'Kész a full mesh.', [sz('R3', '1.1.1.1'), sz('R3', '2.2.2.2')]),
    L('Hirdesd meg R3-ról a LAN-t.', 'R3', [pol('LAN', 'term 1 from protocol direct'), pol('LAN', 'term 1 from route-filter ' + LAN + ' exact'), pol('LAN', 'term 1 then accept'), 'set protocols bgp group BELSO export LAN', 'commit and-quit'],
      'Házirend, majd export a belső csoportban.', 'R1 megkapja, és továbbadja a szolgáltatónak.', { tipus: 'bgp', eszkoz: 'R3', halozatok: [LAN] }),
    L('Nézd meg R3-on az internet felé vezető utat.', 'R3', ['show route protocol bgp'],
      'Figyeld a következő ugrást: R3 eléri-e a 203.0.113.1 címet?', 'Az iBGP nem írja át a következő ugrást: a szolgáltató címe marad, amit R3 nem ér el, ezért az út nem használható.', P('R3', 'show', 'route', 'protocol', 'bgp')),
    L('Javítsd R1-en: a belső szomszédoknak a saját címét adja következő ugrásnak.', 'R1', NHS.concat(['commit']),
      'A házirend then next-hop self teendője, a belső csoport export sorában.', 'Ez a Cisco `next-hop-self` megfelelője.', { tipus: 'utvonal', eszkoz: 'R3', halozat: '198.51.100.0/24', kod: 'B' }),
    L('Próbáld ki PC1-ről az internetes gépet.', 'PC1', ['ping 198.51.100.10'],
      'Az első csomag elveszhet.', 'Az eBGP és az iBGP együtt viszi a forgalmat.', P('PC1', 'ping', '198.51.100.10')),
  ];
  f.gyartok.juniper = valtozat('R1', lepesek, {
    leiras: [
      'A céged saját autonóm rendszert (AS 65000) üzemeltet három Juniper routerrel: R1 – R2 – R3. R1 kapcsolódik a szolgáltatóhoz (ISP, AS 65100), a felhasználók gépei R3 mögött vannak.',
      'A címek és a loopbackek közti statikus útvonalak készen vannak, a szolgáltató routere kész. Állítsd be az eBGP-t és az iBGP-t, hogy PC1 elérje az internetes gépet (PC2).',
    ],
    cimterv: cimterv(R), topologia: topo(R), kiindulo: kiindulas(R), celok: f.celok,
    magyarazat: [JUNOS, { cim: 'iBGP', szoveg: ['A belső szomszédságot érdemes loopbackek közé tenni (`local-address`), mert az akkor is él, ha egy link kiesik. A következő ugrást házirenddel (`then next-hop self`) kell átírni.'] }, COMMIT, ISPMEGJ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
