/*
 * Haloszim feladat: BGP összefoglaló – eBGP + iBGP, két szolgáltató, LOCAL_PREF (bgp-gyak)
 *
 * A saját AS (65000) két határroutere (R1, R2) egy-egy szolgáltatóhoz kapcsolódik (ISP1: AS 65100,
 * ISP2: AS 65200), mindkét szolgáltató eléri a NET routert (AS 65300). A tanuló dolga: eBGP, iBGP
 * loopbacken next-hop-self-fel, a kimenő forgalom terelése LOCAL_PREF-fel, és a tartalék kipróbálása.
 * Gyártóváltó: Cisco és MikroTik, közös célok.
 */
(function (g) {
  const PC_KIINDULO = {
    PC1: { ip: '192.168.{L}.10', maszk: '255.255.255.0', atjaro: '192.168.{L}.1' },
    PC2: { ip: '198.51.100.10', maszk: '255.255.255.0', atjaro: '198.51.100.1' },
  };
  const ESZKOZOK = [
    { nev: 'NET', tipus: 'router', x: 440, y: 130, felirat: 'jobbra' },
    { nev: 'ISP1', tipus: 'router', x: 270, y: 245, felirat: 'balra' },
    { nev: 'ISP2', tipus: 'router', x: 610, y: 245, felirat: 'jobbra' },
    { nev: 'R1', tipus: 'router', x: 270, y: 385, felirat: 'balra' },
    { nev: 'R2', tipus: 'router', x: 610, y: 385, felirat: 'jobbra' },
    { nev: 'PC2', tipus: 'pc', x: 180, y: 40 },
    { nev: 'PC1', tipus: 'pc', x: 120, y: 480 },
  ];
  const FELIRATOK = [
    { x: 275, y: 55, igazit: 'start', szoveg: '198.51.100.0/24', halvany: true },
    { x: 440, y: 80, szoveg: 'AS 65300' },
    { x: 210, y: 215, igazit: 'end', szoveg: 'AS 65100' },
    { x: 670, y: 215, igazit: 'start', szoveg: 'AS 65200' },
    { x: 440, y: 340, szoveg: 'AS 65000' },
    { x: 440, y: 410, szoveg: '10.0.12.0/30', halvany: true },
    { x: 285, y: 315, igazit: 'start', szoveg: '203.0.113.0/30' },
    { x: 595, y: 315, igazit: 'end', szoveg: '203.0.113.4/30' },
    { x: 330, y: 190, igazit: 'end', szoveg: '100.64.1.0/30', halvany: true },
    { x: 550, y: 190, igazit: 'start', szoveg: '100.64.2.0/30', halvany: true },
    { x: 220, y: 540, igazit: 'start', szoveg: 'LAN 192.168.{L}.0/24', halvany: true },
    { x: 270, y: 440, szoveg: 'Lo 1.1.1.1', halvany: true },
    { x: 610, y: 440, szoveg: 'Lo 2.2.2.2', halvany: true },
  ];
  const CIMEK = (p) => [
    { eszkoz: 'R1', interfesz: p.r1[0], ip: '192.168.{L}.1/24', hova: 'LAN' },
    { eszkoz: 'R1', interfesz: p.r1[1], ip: '203.0.113.2/30', hova: 'ISP1 (eBGP)' },
    { eszkoz: 'R1', interfesz: p.r1[2], ip: '10.0.12.1/30', hova: 'R2' },
    { eszkoz: 'R1', interfesz: p.lo, ip: '1.1.1.1/32', hova: 'loopback' },
    { eszkoz: 'R2', interfesz: p.r2[0], ip: '203.0.113.6/30', hova: 'ISP2 (eBGP)' },
    { eszkoz: 'R2', interfesz: p.r2[1], ip: '10.0.12.2/30', hova: 'R1' },
    { eszkoz: 'R2', interfesz: p.lo, ip: '2.2.2.2/32', hova: 'loopback' },
    { eszkoz: 'ISP1', interfesz: p.isp[1], ip: '203.0.113.1/30', hova: 'R1' },
    { eszkoz: 'ISP1', interfesz: p.isp[0], ip: '100.64.1.1/30', hova: 'NET' },
    { eszkoz: 'ISP2', interfesz: p.isp[1], ip: '203.0.113.5/30', hova: 'R2' },
    { eszkoz: 'ISP2', interfesz: p.isp[0], ip: '100.64.2.1/30', hova: 'NET' },
    { eszkoz: 'NET', interfesz: p.net[0], ip: '198.51.100.1/24', hova: 'PC2' },
    { eszkoz: 'NET', interfesz: p.net[1], ip: '100.64.1.2/30', hova: 'ISP1' },
    { eszkoz: 'NET', interfesz: p.net[2], ip: '100.64.2.2/30', hova: 'ISP2' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{L}.10/24', atjaro: '192.168.{L}.1', hova: 'LAN' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '198.51.100.10/24', atjaro: '198.51.100.1', hova: 'internet' },
  ];
  const G = (n) => `GigabitEthernet0/0/${n}`;
  const M30 = '255.255.255.252';
  const M32 = '255.255.255.255';
  const NETH = '198.51.100.0/24';

  const CELOK = [
    { tipus: 'bgp', eszkoz: 'R1', as: 65000, routerId: '1.1.1.1', halozatok: ['192.168.{L}.0/24'], szoveg: 'R1: AS 65000, router ID 1.1.1.1, a LAN-t hirdeti' },
    { tipus: 'bgp', eszkoz: 'R2', as: 65000, routerId: '2.2.2.2', szoveg: 'R2: AS 65000, router ID 2.2.2.2' },
    { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '203.0.113.1', as: 65100, szoveg: 'R1 – ISP1: eBGP él' },
    { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '203.0.113.5', as: 65200, szoveg: 'R2 – ISP2: eBGP él' },
    { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '2.2.2.2', as: 65000, szoveg: 'R1 – R2: iBGP a loopbackek között' },
    { tipus: 'bgp-ut', eszkoz: 'R1', halozat: NETH, asPath: '65200 65300', kovetkezo: '2.2.2.2', localPref: 200, szoveg: 'R1: az internet felé R2-n (ISP2) megy, LOCAL_PREF 200' },
    { tipus: 'bgp-ut', eszkoz: 'R2', halozat: NETH, asPath: '65200 65300', kovetkezo: '203.0.113.5', localPref: 200, szoveg: 'R2: közvetlenül ISP2 felé megy, LOCAL_PREF 200' },
    { tipus: 'bgp-ut', eszkoz: 'ISP2', halozat: '192.168.{L}.0/24', asPath: '65000', szoveg: 'ISP2 is megkapta a LAN-t (R2 továbbadta az iBGP-n tanultat)' },
    { tipus: 'utvonal', eszkoz: 'R1', halozat: NETH, kod: 'B', kovetkezo: '2.2.2.2', szoveg: 'R1 routing táblája: az internet R2 felé' },
    { tipus: 'ping', honnan: 'PC1', ip: '198.51.100.10', db: 3, szoveg: 'PC1 → PC2 ping' },
    { tipus: 'ping', honnan: 'PC2', ip: '192.168.{L}.10', szoveg: 'PC2 → PC1 ping' },
  ];

  const kivalaszt = {
    hol: 'eszkoz', eszkoz: 'R1',
    szoveg: 'Kattints R1-re.',
    miert: 'R1 és R2 a saját AS két határroutere. A szolgáltatók (ISP1, ISP2) és a NET már be vannak állítva.',
    kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
  };

  const MAGYARAZAT = [
    {
      cim: 'Két szolgáltató: melyik úton menjen a forgalom?',
      szoveg: [
        'Mindkét út két AS hosszú (65100 65300 és 65200 65300). Egyforma AS_PATH esetén a BGP az eBGP-utat előbbre veszi az '
          + 'iBGP-nél, ezért LOCAL_PREF nélkül mindkét határrouter a saját szolgáltatóját használja.',
      ],
    },
    {
      cim: 'LOCAL_PREF',
      szoveg: [
        'A LOCAL_PREF az AS-en belül mondja meg, melyik KIJÁRAT a jobb: a nagyobb nyer, az alapérték 100. iBGP-n továbbmegy, '
          + 'eBGP-n nem. A legjobb út választásakor az AS_PATH hossza ELŐTT számít (Ciscón a weight még előtte van).',
        'Bejövő irányban állítjuk be azon a routeren, amelyik a kívánt szolgáltatótól tanulja az utat. A bejövő forgalmat ez '
          + 'nem befolyásolja: a válasz jöhet a másik úton (aszimmetrikus útvonal). Arra például AS_PATH prepend szolgál.',
      ],
    },
    {
      cim: 'Tranzit AS – figyelem a valóságban',
      szoveg: [
        'Szűrés nélkül a céged az egyik szolgáltatótól tanult utakat továbbadja a másiknak, vagyis átmenő (tranzit) hálózat lesz. '
          + 'Élesben kimenő szűrővel csak a saját hálózatokat szabad hirdetni. Ezt a „BGP szűrés” feladatban gyakorolhatod.',
      ],
    },
    {
      cim: 'Ellenőrző kérdések',
      szoveg: [
        '1. Mit választott R1 LOCAL_PREF nélkül, és miért? (ISP1-et: eBGP az iBGP előtt.)',
        '2. Miért kell R2-n next-hop-self? (R1 nem ismeri a 203.0.113.4/30-at.)',
        '3. Mi történt, amikor az ISP2-link kiesett? (R1 és R2 is az ISP1-es útra váltott.)',
      ],
    },
  ];

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'bgp-gyak',
    tipus: 'Dinamikus routing',
    cim: 'BGP összefoglaló: eBGP + iBGP, két szolgáltató, LOCAL_PREF',
    szint: 'haladó',
    valtozok: { L: { tipus: 'szam', alap: 10, min: 10, max: 250 } },
    leiras: [
      'A céged (AS 65000) két szolgáltatóhoz is csatlakozik: R1 az ISP1-hez (AS 65100), R2 az ISP2-höz (AS 65200). Mindkettőn '
        + 'keresztül elérhető egy internetes hálózat (AS 65300).',
      'Elvárás: a kimenő forgalom ISP2-n menjen, ISP1 legyen a tartalék. A loopbackek közti statikus útvonalak és a '
        + 'szolgáltatók routerei készen vannak.',
    ],
    lepesek: [
      {
        cel: 'Állítsd be R1-et: AS 65000, router ID 1.1.1.1, eBGP ISP1-gyel, iBGP R2 loopbackjével (loopback forráscímmel), és hirdesd a LAN-t.',
        parancsok: 'R1-en: `enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 1.1.1.1`, `neighbor 203.0.113.1 remote-as 65100`, '
          + '`neighbor 2.2.2.2 remote-as 65000`, `neighbor 2.2.2.2 update-source loopback0`, `network 192.168.{L}.0 mask 255.255.255.0`',
        tippek: ['Két szomszéd kell: egy külső és egy belső.'],
      },
      {
        cel: 'Állítsd be R2-t: router ID 2.2.2.2, eBGP ISP2-vel, iBGP R1-gyel, úgy, hogy R1 elérje a tőle kapott utak következő ugrását.',
        parancsok: 'R2-n: `enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 2.2.2.2`, `neighbor 203.0.113.5 remote-as 65200`, '
          + '`neighbor 1.1.1.1 remote-as 65000`, `neighbor 1.1.1.1 update-source loopback0`, `neighbor 1.1.1.1 next-hop-self`',
        tippek: ['R1 is adja át a saját címét következő ugrásnak R2 felé (a következő lépés előtt).'],
      },
      {
        cel: 'Állítsd be R1-en is a saját címét következő ugrásnak R2 felé, majd nézd meg, melyik utat választja R1 az internet felé.',
        parancsok: 'R1-en: `neighbor 2.2.2.2 next-hop-self`, `do show ip bgp`',
        tippek: ['Egyforma AS_PATH-nál az eBGP-út megelőzi az iBGP-utat.'],
      },
      {
        cel: 'Tereld a teljes kimenő forgalmat ISP2-re: az ISP2-től kapott utak LOCAL_PREF értéke legyen 200.',
        parancsok: 'R2-n: `route-map ISP2-BE permit 10`, `set local-preference 200`, `exit`, `router bgp 65000`, '
          + '`neighbor 203.0.113.5 route-map ISP2-BE in`, `end`, `clear ip bgp * soft`',
        tippek: ['A route-mapet a szomszédhoz bejövő (in) irányban kell kötni.'],
      },
      {
        cel: 'Ellenőrizd R1-en a választott utat, és PC1-ről az útvonal ugrásait.',
        parancsok: 'R1-en: `show ip bgp`; PC1-en: `tracert 198.51.100.10`',
        tippek: ['A LocPrf oszlopban 200-nak kell lennie a legjobb útnál.'],
      },
      {
        cel: 'Próbáld ki a tartalékot: kapcsold le R2 szolgáltató felé néző portját, nézd meg R1 útját, majd kapcsold vissza.',
        parancsok: 'R2-n: `configure terminal`, `interface g0/0/1`, `shutdown`; R1-en: `show ip bgp`; R2-n: `no shutdown`',
        tippek: ['A közvetlen eBGP-szomszédság a port leesésekor azonnal bomlik.'],
      },
      {
        cel: 'Végső ellenőrzés: PC1 és PC2 érje el egymást.',
        parancsok: 'PC1-en: `ping 198.51.100.10`',
        tippek: ['Visszakapcsolás után várj néhány másodpercet.'],
      },
    ],
    cimterv: CIMEK({ r1: ['G0/0/0', 'G0/0/1', 'G0/0/2'], r2: ['G0/0/1', 'G0/0/2'], isp: ['G0/0/1', 'G0/0/2'], net: ['G0/0/0', 'G0/0/1', 'G0/0/2'], lo: 'Loopback0' }),
    topologia: {
      meret: { szel: 860, mag: 590 },
      eszkozok: ESZKOZOK,
      kabelek: [
        ['NET', G(0), 'PC2', 'FastEthernet0'],
        ['NET', G(1), 'ISP1', G(1)],
        ['NET', G(2), 'ISP2', G(1)],
        ['ISP1', G(2), 'R1', G(1)],
        ['ISP2', G(2), 'R2', G(1)],
        ['R1', G(2), 'R2', G(2)],
        ['R1', G(0), 'PC1', 'FastEthernet0'],
      ],
      feliratok: FELIRATOK,
    },
    kiindulo: {
      NET: {
        portok: { [G(0)]: { ip: '198.51.100.1', maszk: '255.255.255.0' }, [G(1)]: { ip: '100.64.1.2', maszk: M30 }, [G(2)]: { ip: '100.64.2.2', maszk: M30 } },
        bgp: { as: 65300, routerId: '30.30.30.30', szomszedok: [{ cim: '100.64.1.1', remoteAs: 65100 }, { cim: '100.64.2.1', remoteAs: 65200 }], halozatok: [{ cim: '198.51.100.0', hossz: 24 }] },
      },
      ISP1: {
        portok: { [G(1)]: { ip: '100.64.1.1', maszk: M30 }, [G(2)]: { ip: '203.0.113.1', maszk: M30 } },
        bgp: { as: 65100, routerId: '10.10.10.10', szomszedok: [{ cim: '100.64.1.2', remoteAs: 65300 }, { cim: '203.0.113.2', remoteAs: 65000 }], halozatok: [] },
      },
      ISP2: {
        portok: { [G(1)]: { ip: '100.64.2.1', maszk: M30 }, [G(2)]: { ip: '203.0.113.5', maszk: M30 } },
        bgp: { as: 65200, routerId: '20.20.20.20', szomszedok: [{ cim: '100.64.2.2', remoteAs: 65300 }, { cim: '203.0.113.6', remoteAs: 65000 }], halozatok: [] },
      },
      R1: {
        portok: {
          [G(0)]: { ip: '192.168.{L}.1', maszk: '255.255.255.0', leiras: 'LAN' },
          [G(1)]: { ip: '203.0.113.2', maszk: M30, leiras: 'ISP1' },
          [G(2)]: { ip: '10.0.12.1', maszk: M30, leiras: 'R2' },
          Loopback0: { ip: '1.1.1.1', maszk: M32 },
        },
        statikus: [{ halozat: '2.2.2.2', maszk: M32, kovetkezo: '10.0.12.2' }],
      },
      R2: {
        portok: {
          [G(1)]: { ip: '203.0.113.6', maszk: M30, leiras: 'ISP2' },
          [G(2)]: { ip: '10.0.12.2', maszk: M30, leiras: 'R1' },
          Loopback0: { ip: '2.2.2.2', maszk: M32 },
        },
        statikus: [{ halozat: '1.1.1.1', maszk: M32, kovetkezo: '10.0.12.1' }],
      },
      ...PC_KIINDULO,
    },
    celok: CELOK,
    bemutato: [
      kivalaszt,
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: '`enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 1.1.1.1`, `neighbor 203.0.113.1 remote-as 65100`, '
          + '`neighbor 2.2.2.2 remote-as 65000`, `neighbor 2.2.2.2 update-source loopback0`, `network 192.168.{L}.0 mask 255.255.255.0`.',
        miert: 'eBGP ISP1 felé, iBGP R2 loopbackje felé, és a saját LAN hirdetése.',
        be: ['enable', 'configure terminal', 'router bgp 65000', 'bgp router-id 1.1.1.1', 'neighbor 203.0.113.1 remote-as 65100',
          'neighbor 2.2.2.2 remote-as 65000', 'neighbor 2.2.2.2 update-source loopback0', 'network 192.168.{L}.0 mask 255.255.255.0'],
        kesz: { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '203.0.113.1' },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: '`enable`, `configure terminal`, `router bgp 65000`, `bgp router-id 2.2.2.2`, `neighbor 203.0.113.5 remote-as 65200`, '
          + '`neighbor 1.1.1.1 remote-as 65000`, `neighbor 1.1.1.1 update-source loopback0`, `neighbor 1.1.1.1 next-hop-self`.',
        miert: 'R2 az ISP2-től tanult utakat a saját loopbackjével mint következő ugrással adja át R1-nek.',
        be: ['enable', 'configure terminal', 'router bgp 65000', 'bgp router-id 2.2.2.2', 'neighbor 203.0.113.5 remote-as 65200',
          'neighbor 1.1.1.1 remote-as 65000', 'neighbor 1.1.1.1 update-source loopback0', 'neighbor 1.1.1.1 next-hop-self'],
        kesz: [{ tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '203.0.113.5' }, { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '1.1.1.1' }],
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en is: `neighbor 2.2.2.2 next-hop-self`, majd `do show ip bgp`.',
        miert: 'A 198.51.100.0-hoz két út van; a legjobb (>) az ISP1-es, mert eBGP-út, az R2-től jövő pedig iBGP (i jel).',
        be: ['neighbor 2.2.2.2 next-hop-self', 'do show ip bgp'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: '`route-map ISP2-BE permit 10`, `set local-preference 200`, `exit`, `router bgp 65000`, `neighbor 203.0.113.5 route-map ISP2-BE in`, '
          + '`end`, `clear ip bgp * soft`.',
        miert: 'Az ISP2-től bejövő utak 200-as LOCAL_PREF-et kapnak, ami iBGP-n R1-hez is eljut, így R1 is R2-t választja.',
        be: ['route-map ISP2-BE permit 10', 'set local-preference 200', 'exit', 'router bgp 65000', 'neighbor 203.0.113.5 route-map ISP2-BE in',
          'end', 'clear ip bgp * soft'],
        kesz: { tipus: 'bgp-ut', eszkoz: 'R1', halozat: NETH, kovetkezo: '2.2.2.2', localPref: 200 },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg R1-en: `end`, majd `show ip bgp 198.51.100.0`.',
        miert: 'localpref 200, internal, best: a legjobb út a 2.2.2.2 felé mutat.',
        be: ['end', 'show ip bgp 198.51.100.0'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'bgp', '198.51.100.0'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: '`tracert 198.51.100.10`',
        miert: 'Az ugrások: R1, R2 (10.0.12.2), ISP2 (203.0.113.5), NET, PC2.',
        be: ['tracert 198.51.100.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['tracert'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Szakítsd meg az ISP2-linket: `configure terminal`, `interface g0/0/1`, `shutdown`.',
        miert: 'Az eBGP-szomszédság azonnal bomlik, R2 visszavonja az utakat R1-től.',
        be: ['configure terminal', 'interface g0/0/1', 'shutdown'],
        kesz: { tipus: 'bgp-ut', eszkoz: 'R1', halozat: NETH, kovetkezo: '203.0.113.1' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: '`show ip route`',
        miert: 'A forgalom most ISP1-en megy: a tartalék működik.',
        be: ['show ip route'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'route'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Állítsd helyre: `no shutdown`.',
        miert: 'Néhány másodperc múlva ISP2 lesz újra a fő út.',
        be: ['no shutdown'],
        kesz: { tipus: 'bgp-ut', eszkoz: 'R1', halozat: NETH, kovetkezo: '2.2.2.2', localPref: 200 },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: '`ping 198.51.100.10`',
        miert: 'A végpontok elérik egymást.',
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
      ...MAGYARAZAT,
      { cim: 'A szimulátor eltérései', szoveg: ['A route-map itt azonnal hat; valódi eszközön a soft clear szükséges.'] },
    ],
    gyartok: {
      mikrotik: {
        lepesek: [
          {
            cel: 'Állítsd be R1-et: AS 65000, router ID 1.1.1.1, eBGP ISP1-gyel, iBGP R2 loopbackjével, és hirdesd a LAN-t.',
            parancsok: 'R1-en: `/ip firewall address-list add list=bgp-networks address=192.168.{L}.0/24`, '
              + '`/routing bgp instance add name=bgp1 as=65000 router-id=1.1.1.1`, '
              + '`/routing bgp connection add name=toISP1 instance=bgp1 remote.address=203.0.113.1 remote.as=65100 local.role=ebgp output.network=bgp-networks`, '
              + '`/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp local.address=1.1.1.1 output.network=bgp-networks`',
            tippek: ['Két kapcsolat kell: egy külső és egy belső.'],
          },
          {
            cel: 'Állítsd be R2-t: router ID 2.2.2.2, eBGP ISP2-vel, iBGP R1-gyel, úgy, hogy R1 elérje a tőle kapott utak következő ugrását.',
            parancsok: 'R2-n: `/routing bgp instance add name=bgp1 as=65000 router-id=2.2.2.2`, '
              + '`/routing bgp connection add name=toISP2 instance=bgp1 remote.address=203.0.113.5 remote.as=65200 local.role=ebgp`, '
              + '`/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp local.address=2.2.2.2 nexthop-choice=force-self`',
            tippek: ['A saját cím következő ugrásként: nexthop-choice.'],
          },
          {
            cel: 'Állítsd be R1-en is a saját címét következő ugrásnak R2 felé, majd nézd meg, melyik utat választja R1 az internet felé.',
            parancsok: 'R1-en: `/routing bgp connection set toR2 nexthop-choice=force-self`, `/ip route print`',
            tippek: ['Egyforma AS_PATH-nál az eBGP-út megelőzi az iBGP-utat.'],
          },
          {
            cel: 'Tereld a teljes kimenő forgalmat ISP2-re: az ISP2-től kapott utak LOCAL_PREF értéke legyen 200.',
            parancsok: 'R2-n: `/routing filter rule add chain=isp2-be rule="set bgp-local-pref 200; accept"`, '
              + '`/routing bgp connection set toISP2 input.filter=isp2-be`',
            tippek: ['A szabály végén legyen accept: a lánc végén a RouterOS eldobja az utat.'],
          },
          {
            cel: 'Ellenőrizd R1-en a választott utat, és PC1-ről az útvonal ugrásait.',
            parancsok: 'R1-en: `/routing route print detail`; PC1-en: `tracert 198.51.100.10`',
            tippek: ['A bgp.local-pref értéke a legjobb útnál 200.'],
          },
          {
            cel: 'Próbáld ki a tartalékot: kapcsold le R2 szolgáltató felé néző portját, nézd meg R1 útját, majd kapcsold vissza.',
            parancsok: 'R2-n: `/interface disable ether1`; R1-en: `/ip route print`; R2-n: `/interface enable ether1`',
            tippek: ['A közvetlen eBGP-kapcsolat a port leesésekor azonnal bomlik.'],
          },
          {
            cel: 'Végső ellenőrzés: PC1 és PC2 érje el egymást.',
            parancsok: 'PC1-en: `ping 198.51.100.10`',
            tippek: ['Visszakapcsolás után várj néhány másodpercet.'],
          },
        ],
        cimterv: CIMEK({ r1: ['ether1', 'ether2', 'ether3'], r2: ['ether1', 'ether3'], isp: ['ether2', 'ether3'], net: ['ether1', 'ether2', 'ether3'], lo: 'lo' }),
        topologia: {
          meret: { szel: 860, mag: 590 },
          eszkozok: ESZKOZOK,
          kabelek: [
            ['NET', 'ether1', 'PC2', 'FastEthernet0'],
            ['NET', 'ether2', 'ISP1', 'ether2'],
            ['NET', 'ether3', 'ISP2', 'ether2'],
            ['ISP1', 'ether3', 'R1', 'ether2'],
            ['ISP2', 'ether3', 'R2', 'ether1'],
            ['R1', 'ether3', 'R2', 'ether3'],
            ['R1', 'ether1', 'PC1', 'FastEthernet0'],
          ],
          feliratok: FELIRATOK,
        },
        kiindulo: {
          NET: {
            ipCimek: [{ cim: '198.51.100.1/24', interfesz: 'ether1' }, { cim: '100.64.1.2/30', interfesz: 'ether2' }, { cim: '100.64.2.2/30', interfesz: 'ether3' }],
            cimListak: [{ lista: 'bgp-networks', cim: '198.51.100.0/24' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65300, routerId: '30.30.30.30' }],
            bgpKapcsolatok: [
              { nev: 'toISP1', peldany: 'bgp1', remoteCim: '100.64.1.1', remoteAs: 65100, halozatLista: 'bgp-networks' },
              { nev: 'toISP2', peldany: 'bgp1', remoteCim: '100.64.2.1', remoteAs: 65200, halozatLista: 'bgp-networks' },
            ],
          },
          ISP1: {
            ipCimek: [{ cim: '100.64.1.1/30', interfesz: 'ether2' }, { cim: '203.0.113.1/30', interfesz: 'ether3' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65100, routerId: '10.10.10.10' }],
            bgpKapcsolatok: [
              { nev: 'toNET', peldany: 'bgp1', remoteCim: '100.64.1.2', remoteAs: 65300 },
              { nev: 'toUgyfel', peldany: 'bgp1', remoteCim: '203.0.113.2', remoteAs: 65000 },
            ],
          },
          ISP2: {
            ipCimek: [{ cim: '100.64.2.1/30', interfesz: 'ether2' }, { cim: '203.0.113.5/30', interfesz: 'ether3' }],
            bgpPeldanyok: [{ nev: 'bgp1', as: 65200, routerId: '20.20.20.20' }],
            bgpKapcsolatok: [
              { nev: 'toNET', peldany: 'bgp1', remoteCim: '100.64.2.2', remoteAs: 65300 },
              { nev: 'toUgyfel', peldany: 'bgp1', remoteCim: '203.0.113.6', remoteAs: 65000 },
            ],
          },
          R1: {
            ipCimek: [{ cim: '192.168.{L}.1/24', interfesz: 'ether1' }, { cim: '203.0.113.2/30', interfesz: 'ether2' }, { cim: '10.0.12.1/30', interfesz: 'ether3' }, { cim: '1.1.1.1/32', interfesz: 'lo' }],
            mtUtak: [{ dst: '2.2.2.2/32', gateway: '10.0.12.2' }],
          },
          R2: {
            ipCimek: [{ cim: '203.0.113.6/30', interfesz: 'ether1' }, { cim: '10.0.12.2/30', interfesz: 'ether3' }, { cim: '2.2.2.2/32', interfesz: 'lo' }],
            mtUtak: [{ dst: '1.1.1.1/32', gateway: '10.0.12.1' }],
          },
          ...PC_KIINDULO,
        },
        bemutato: [
          kivalaszt,
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: '`/ip firewall address-list add list=bgp-networks address=192.168.{L}.0/24`, `/routing bgp instance add name=bgp1 as=65000 router-id=1.1.1.1`, '
              + '`/routing bgp connection add name=toISP1 instance=bgp1 remote.address=203.0.113.1 remote.as=65100 local.role=ebgp output.network=bgp-networks`, '
              + '`/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp local.address=1.1.1.1 output.network=bgp-networks`.',
            miert: 'eBGP ISP1 felé, iBGP R2 loopbackje felé.',
            be: ['/ip firewall address-list add list=bgp-networks address=192.168.{L}.0/24', '/routing bgp instance add name=bgp1 as=65000 router-id=1.1.1.1',
              '/routing bgp connection add name=toISP1 instance=bgp1 remote.address=203.0.113.1 remote.as=65100 local.role=ebgp output.network=bgp-networks',
              '/routing bgp connection add name=toR2 instance=bgp1 remote.address=2.2.2.2 remote.as=65000 local.role=ibgp local.address=1.1.1.1 output.network=bgp-networks'],
            kesz: { tipus: 'bgp-szomszed', eszkoz: 'R1', cim: '203.0.113.1' },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: '`/routing bgp instance add name=bgp1 as=65000 router-id=2.2.2.2`, '
              + '`/routing bgp connection add name=toISP2 instance=bgp1 remote.address=203.0.113.5 remote.as=65200 local.role=ebgp`, '
              + '`/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp local.address=2.2.2.2 nexthop-choice=force-self`.',
            miert: 'R2 a saját loopbackjét adja következő ugrásnak R1 felé.',
            be: ['/routing bgp instance add name=bgp1 as=65000 router-id=2.2.2.2',
              '/routing bgp connection add name=toISP2 instance=bgp1 remote.address=203.0.113.5 remote.as=65200 local.role=ebgp',
              '/routing bgp connection add name=toR1 instance=bgp1 remote.address=1.1.1.1 remote.as=65000 local.role=ibgp local.address=2.2.2.2 nexthop-choice=force-self'],
            kesz: [{ tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '203.0.113.5' }, { tipus: 'bgp-szomszed', eszkoz: 'R2', cim: '1.1.1.1' }],
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: '`/routing bgp connection set toR2 nexthop-choice=force-self`, majd `/ip route print`.',
            miert: 'A 198.51.100.0/24 aktív útja az ISP1-es (eBGP, 20-as távolság), az R2-s tartalék.',
            be: ['/routing bgp connection set toR2 nexthop-choice=force-self', '/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: '`/routing filter rule add chain=isp2-be rule="set bgp-local-pref 200; accept"`, majd `/routing bgp connection set toISP2 input.filter=isp2-be`.',
            miert: 'Az ISP2-től jövő utak 200-as LOCAL_PREF-et kapnak, ez R1-hez is eljut.',
            be: ['/routing filter rule add chain=isp2-be rule="set bgp-local-pref 200; accept"', '/routing bgp connection set toISP2 input.filter=isp2-be'],
            kesz: { tipus: 'bgp-ut', eszkoz: 'R1', halozat: NETH, kovetkezo: '2.2.2.2', localPref: 200 },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: '`/routing route print detail`',
            miert: 'A legjobb út bgp.local-pref értéke 200.',
            be: ['/routing route print detail'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/routing', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: '`tracert 198.51.100.10`',
            miert: 'A forgalom R2-n és ISP2-n megy ki.',
            be: ['tracert 198.51.100.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['tracert'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'Szakítsd meg az ISP2-linket: `/interface disable ether1`.',
            miert: 'Az eBGP-kapcsolat azonnal bomlik, R1 a tartalék útra vált.',
            be: ['/interface disable ether1'],
            kesz: { tipus: 'bgp-ut', eszkoz: 'R1', halozat: NETH, kovetkezo: '203.0.113.1' },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: '`/ip route print`',
            miert: 'Most ISP1 az átjáró.',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'Állítsd helyre: `/interface enable ether1`.',
            miert: 'Néhány másodperc múlva ISP2 lesz újra a fő út.',
            be: ['/interface enable ether1'],
            kesz: { tipus: 'bgp-ut', eszkoz: 'R1', halozat: NETH, kovetkezo: '2.2.2.2', localPref: 200 },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: '`ping 198.51.100.10`',
            miert: 'A végpontok elérik egymást.',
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
          ...MAGYARAZAT,
          { cim: 'Cisco és MikroTik', szoveg: ['route-map + set local-preference = /routing filter rule + input.filter. A RouterOS-lánc végén az alapértelmezés az eldobás, ezért kell az accept.'] },
        ],
      },
    },
  });
})(globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'bgp-gyak'; })[0];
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

  var R = ['R1', 'R2'], LAN = '192.168.{L}.0/24';
  var LP = [pol('LP', 'then local-preference 200'), 'set protocols bgp group ISP import LP'];
  var lepesek = [
    L('Állítsd be R1-et: eBGP az első szolgáltatóval, iBGP R2 loopbackjével, és hirdesd a LAN-t.', 'R1',
      ['configure'].concat(asz(65000, '1.1.1.1'), ebgp('203.0.113.1', 65100), ibgp('1.1.1.1', ['2.2.2.2']), lan(LAN), [pol('NHS', 'term 1 from protocol bgp'), pol('NHS', 'term 1 then next-hop self'), 'set protocols bgp group BELSO export NHS', 'commit']),
      'Két csoport kell: egy külső és egy belső. A belső csoport két házirendet exportál: a LAN hirdetését és a next-hop self-et.', 'R1 a LAN-t a külső és a belső szomszédnak is hirdeti.', sz('R1', '203.0.113.1')),
    L('Állítsd be R2-t: eBGP a második szolgáltatóval, iBGP R1-gyel, a saját címét adva következő ugrásnak.', 'R2',
      ['configure'].concat(asz(65000, '2.2.2.2'), ebgp('203.0.113.5', 65200), ibgp('2.2.2.2', ['1.1.1.1']), NHS, ['commit']),
      'A next-hop self házirend a belső csoport export sorába kerül.', 'Az iBGP-kapcsolat felépül a loopbackek között.', sz('R2', '1.1.1.1')),
    L('Állítsd be, hogy a kimenő forgalom a második szolgáltatón menjen: az ott tanult utak kapjanak 200-as LOCAL_PREF-et.', 'R2', LP.concat(['commit and-quit']),
      'Házirend then local-preference teendővel, a külső csoport import sorában.', 'A nagyobb LOCAL_PREF az egész AS-ben nyer.', { tipus: 'bgp-ut', eszkoz: 'R1', halozat: '198.51.100.0/24', localPref: 200 }),
    L('Ellenőrizd R1-en, melyik út a legjobb az internetes hálózat felé.', 'R1', ['run show route protocol bgp'],
      'A localpref értéket és a következő ugrást figyeld.', 'R1 is R2 felé küldi a forgalmat.', P('R1', 'show', 'route', 'protocol', 'bgp')),
    L('Próbáld ki PC1-ről az internetes gépet.', 'PC1', ['ping 198.51.100.10'],
      'Az első csomag elveszhet.', 'A forgalom R1 – R2 – ISP2 útvonalon megy.', P('PC1', 'ping', '198.51.100.10')),
  ];
  f.gyartok.juniper = valtozat('R1', lepesek, {
    leiras: [
      'A céged (AS 65000) két szolgáltatóhoz is csatlakozik két Juniper routerrel: R1 az ISP1-hez (AS 65100), R2 az ISP2-höz (AS 65200).',
      'Elvárás: a kimenő forgalom ISP2-n menjen, ISP1 legyen a tartalék. A loopbackek közti statikus útvonalak és a szolgáltatók routerei készen vannak.',
    ],
    cimterv: cimterv(R), topologia: topo(R), kiindulo: kiindulas(R), celok: f.celok,
    magyarazat: [JUNOS, { cim: 'LOCAL_PREF Junosban', szoveg: ['A bejövő (`import`) házirend `then local-preference 200` teendője állítja be. Az AS-en belül az iBGP viszi tovább.'] }, COMMIT, ISPMEGJ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
