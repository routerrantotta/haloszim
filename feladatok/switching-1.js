/*
 * Haloszim feladat: Ethernet és MAC-tábla – tanulás, statikus sor, öregedés, link-paraméterek (switching-1),
 * Cisco és MikroTik változattal
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 *
 * Topológia (mindkét gyártónál ugyanaz): PC1, PC2 – SW1 ══ SW2 – PC3
 * A PC-k MAC-címe rögzített (a címtervben látszik), így a MAC-tábla sorai könnyen felismerhetők.
 */
(function (g) {
  const MAC = { PC1: '0200.0000.0a01', PC2: '0200.0000.0a02', PC3: '0200.0000.0a03' };
  const MAC_NYERS = { PC1: '020000000a01', PC2: '020000000a02', PC3: '020000000a03' };

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'switching-1',
    tipus: 'Kapcsolás',
    cim: 'Ethernet és MAC-tábla: tanulás, statikus sor, öregedés',
    szint: 'alap',
    valtozok: {
      V: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
      H3: { tipus: 'szam', alap: 13, min: 2, max: 250, kulonbozik: ['H1', 'H2'] },
    },
    leiras: [
      'Két Cisco switch (SW1, SW2) van összekötve a gigabites portjukon (Gi0/1). SW1-re két PC (PC1, PC2), SW2-re egy PC (PC3) csatlakozik. '
        + 'A switch nem routol: a keretek MAC-cím alapján továbbítja. Minden beérkező keret forrás-MAC-jából megtanulja, melyik porton van az adott gép (ez a MAC-tábla), '
        + 'és a következő keretet már csak oda küldi. Ismeretlen célnál minden portra kiküldi (elárasztás).',
      'Megnézed, hogyan épül a MAC-tábla egy pingtől, kitörlöd, statikus sort veszel fel, lerövidíted az öregedési időt, '
        + 'végül a két switch közti linket kézzel (sebesség és duplex) állítod be – mindkét oldalon ugyanúgy, mert az eltérés (duplex mismatch) lassú, hibás kapcsolatot ad.',
      'A PC-k IP-címe már be van állítva (lásd a címtervet); a MAC-címük rögzített.',
    ],
    lepesek: [
      {
        cel: 'Indíts pinget PC1-ről PC3-ra, hogy a switchek megtanulják a PC-k címét, majd nézd meg SW1 MAC-tábláját.',
        parancsok: 'PC1: `ping 192.168.{V}.{H3}`; SW1: `show mac address-table`',
        tippek: [
          'A tábla soraiban a MAC-cím mellett a port látszik, amelyen a switch a gépet „látta”. A PC3 címe az SW2 felé néző Gi0/1-en jelenik meg, mert onnan érkeznek tőle a keretek.',
          'A Type oszlopban DYNAMIC van: a tanult sorok egy idő után elévülnek.',
        ],
      },
      {
        cel: 'Töröld SW1 dinamikus MAC-sorait, majd nézd meg újra a táblát: üres lesz, amíg újabb keret nem érkezik.',
        parancsok: 'SW1: `clear mac address-table dynamic`, majd `show mac address-table`',
        tippek: ['A clear parancs csak privilegizált módban működik (enable). A statikus sorokat nem törli.'],
      },
      {
        cel: 'Vegyél fel SW1-en statikus sort PC3 címére az SW2 felé néző portra (Gi0/1, VLAN 1).',
        parancsok: 'SW1: `mac address-table static 0200.0000.0a03 vlan 1 interface gigabitEthernet 0/1`',
        tippek: [
          'A MAC-címet pontokkal, négyes csoportokban írd (xxxx.xxxx.xxxx). A PC3 címe a címtervben van.',
          'A statikus sor sosem évül el, és a switch nem tanulja át másik portra: ha PC3-at máshová dugnák, nem érné el senki. Ezért hasznos (és veszélyes) is.',
        ],
      },
      {
        cel: 'Rövidítsd le SW1-en a MAC-sorok öregedési idejét 60 másodpercre, és nézd meg az értéket.',
        parancsok: 'SW1: `mac address-table aging-time 60`, majd `show mac address-table aging-time`',
        tippek: ['Alapértelmezetten 300 mp. Ha ennyi ideig nem jön keret a géptől, a sor törlődik. A 0 azt jelenti: sosem évül el.'],
      },
      {
        cel: 'Állítsd be SW1 Gi0/1-én kézzel a 100 Mbit/s sebességet és a full duplexet. Nézd meg SW2-n a Gi0/1 port adatait (show interfaces): a másik oldal automatikus, mit lát?',
        parancsok: 'SW1: `interface gigabitEthernet 0/1`, `speed 100`, `duplex full`; SW2: `show interfaces gigabitEthernet 0/1`',
        tippek: [
          'Ha csak az egyik oldalt rögzíted, a másik oldal nem tudja egyeztetni a duplexet: sebességet még felismer, de „half”-ra áll. Az eredmény duplex mismatch.',
          'A hibára CRC- és late collision számlálók, valamint a CDP „duplex mismatch” üzenete utal.',
        ],
      },
      {
        cel: 'Javítsd a hibát: SW2 Gi0/1-én is állítsd be ugyanazt kézzel (100 Mbit/s, full duplex).',
        parancsok: 'SW2: `interface gigabitEthernet 0/1`, `speed 100`, `duplex full`',
        tippek: ['A kézi beállításnak mindkét oldalon egyeznie kell. A gyakorlatban vagy mindkét oldal auto, vagy mindkettő kézi.'],
      },
      {
        cel: 'Végül ellenőrizd pinggel PC1 → PC3, hogy a link jó, majd nyomd meg az Ellenőrzés gombot.',
        parancsok: 'PC1: `ping 192.168.{V}.{H3}`',
        tippek: ['Ha a ping lassú vagy részben elvész, nézd meg mindkét oldalon a Gi0/1 duplexét: nem egyezik?'],
      },
    ],
    bemutato: [
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H3}` (PC3).',
        miert: 'A ping kereteiből a két switch megtanulja a gépek MAC-címét és a portjukat.',
        be: ['ping 192.168.{V}.{H3}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `enable`, majd `show mac address-table`.',
        miert: 'Látod a tanult sorokat: PC1 a Fa0/1-en, PC3 a Gi0/1-en. A Type oszlop DYNAMIC.',
        be: ['enable', 'show mac address-table'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'mac', 'address-table'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `clear mac address-table dynamic`.',
        miert: 'A tanult sorok törlődnek; a következő forgalom újra megtölti a táblát.',
        be: ['clear mac address-table dynamic'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['clear', 'mac', 'address-table'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `configure terminal`, majd `mac address-table static 0200.0000.0a03 vlan 1 interface gigabitEthernet 0/1`.',
        miert: 'A PC3 címe statikusan a Gi0/1-hez kötött: nem évül el, és nem tanulható át.',
        be: ['configure terminal', 'mac address-table static 0200.0000.0a03 vlan 1 interface gigabitEthernet 0/1', 'end'],
        kesz: { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'GigabitEthernet0/1', vlan: 1 },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `mac address-table aging-time 60`.',
        miert: 'A tanult sorok már 60 másodperc forgalommentesség után törlődnek.',
        be: ['configure terminal', 'mac address-table aging-time 60', 'end', 'show mac address-table aging-time'],
        kesz: { tipus: 'mac-oregedes', eszkoz: 'SW1', mp: 60 },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en a Gi0/1 porton: `speed 100` és `duplex full`.',
        miert: 'Csak az egyik oldal van rögzítve: SW2 oldala nem tud duplexet egyeztetni, és „half”-ra áll.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'speed 100', 'duplex full', 'end'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['end'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `show interfaces gigabitEthernet 0/1` – a duplexnél half látszik.',
        miert: 'A mismatch jele: az egyik oldal full, a másik half; a keretek egy része elvész.',
        be: ['enable', 'show interfaces gigabitEthernet 0/1'],
        kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['show', 'interfaces'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n a Gi0/1 porton is: `speed 100` és `duplex full`.',
        miert: 'Mindkét oldal azonos kézi beállítással egyezik: nincs mismatch.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'speed 100', 'duplex full', 'end'],
        kesz: { tipus: 'link', eszkoz: 'SW1', port: 'GigabitEthernet0/1', seb: 100, duplex: 'full', kezi: true, egyezik: true },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a statikus sort, az öregedési időt és a link paramétereit nézi, és pinggel igazolja a működést.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: MAC.PC1, hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: MAC.PC2, hova: 'SW1 Fa0/2' },
      { eszkoz: 'PC3', ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: MAC.PC3, hova: 'SW2 Fa0/1' },
    ],
    topologia: {
      meret: { szel: 760, mag: 420 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', x: 120, y: 70 },
        { nev: 'SW2', tipus: 'switch', x: 520, y: 70 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 230, y: 270 },
        { nev: 'PC3', tipus: 'pc', x: 520, y: 270 },
      ],
      kabelek: [
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
        ['SW2', 'FastEthernet0/1', 'PC3', 'FastEthernet0'],
        ['SW1', 'GigabitEthernet0/1', 'SW2', 'GigabitEthernet0/1'],
      ],
    },
    kiindulo: {
      PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: MAC_NYERS.PC1 },
      PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: MAC_NYERS.PC2 },
      PC3: { ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: MAC_NYERS.PC3 },
    },
    celok: [
      { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'GigabitEthernet0/1', vlan: 1, szoveg: 'SW1: PC3 címe statikusan a Gi0/1-hez kötve (VLAN 1)' },
      { tipus: 'mac-oregedes', eszkoz: 'SW1', mp: 60, szoveg: 'SW1: az öregedési idő 60 másodperc' },
      { tipus: 'link', eszkoz: 'SW1', port: 'GigabitEthernet0/1', seb: 100, duplex: 'full', kezi: true, egyezik: true, szoveg: 'SW1–SW2 link: 100 Mbit/s, full duplex, mindkét oldalon kézzel (nincs mismatch)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC3', vart: true, szoveg: 'Ping PC2 → PC3 megy' },
    ],
    magyarazat: [
      {
        cim: 'Hogyan épül a MAC-tábla',
        szoveg: [[
          'Tanulás: minden beérkező keret forrás-MAC-címét a switch a beérkezési porthoz köti (VLAN-onként külön).',
          'Továbbítás: ismert célnál csak a megfelelő portra küldi; ismeretlen célnál és szóró (broadcast) keretnél minden más portra (elárasztás).',
          'Öregedés: ha az adott címtől az öregedési idő (alapból 300 mp) alatt nem jön keret, a sor törlődik. Statikus sor nem évül el, és nem tanulható át.',
        ], 'Egy kábelen egy időben egy MAC-cím csak egy porton lehet: ha áthelyezed a gépet, az új porton tanult sor felülírja a régit.'],
      },
      {
        cim: 'Sebesség és duplex',
        szoveg: [[
          'Az Ethernet portok automatikus egyeztetéssel (autonegotiation) választják ki a közös legnagyobb sebességet és a duplexet. A két oldalnak egyeznie kell.',
          'Ha az egyik oldalt kézzel rögzíted, a másik nem kap egyeztető üzenetet: a sebességet még felismeri, de a duplexet nem – half-ra áll. Ez a duplex mismatch: a full oldal nem vár a küldéssel, a half oldal ütközést észlel, '
            + 'ezért a linken CRC-hibák és késői ütközések (late collision) lesznek, és a forgalom nagyon lelassul, miközben a link „fent” van.',
        ], 'A gyakorlati szabály: vagy mindkét oldal auto, vagy mindkét oldal kézi, azonos értékekkel. Gigabiten az egyeztetés kötelező, ott a duplex nem rögzíthető.'],
      },
      {
        cim: 'Hibakeresés',
        szoveg: [
          'Lassú, de működő link esetén először a `show interfaces <port>` számlálóit nézd (CRC, late collision), és hasonlítsd össze a két oldal duplexét és sebességét. '
            + 'A `show mac address-table` megmutatja, melyik porton látja a switch az adott gépet; a váratlan sor (rossz port, régi statikus sor) a gyakori hibaforrás.',
          'A szimulátor egyszerűsítései: a duplex mismatch determinisztikus (a keretek minden második tagja elvész), a MAC-tábla méretkorlátja nincs modellezve, a parancsok kimenete a valós eszközhöz hasonló, de nem betűre azonos.',
        ],
      },
    ],
    gyartok: {
      mikrotik: {
        leiras: [
          'Két MikroTik switch (CRS326: SW1, SW2) van összekötve az ether24 portjukon. SW1-re két PC (PC1, PC2), SW2-re egy PC (PC3) csatlakozik, mind a gyári „bridge” bridge-ben. '
            + 'A bridge a keretek MAC-címei alapján továbbít: minden keret forrás-MAC-jából megtanulja a gép portját (a bridge host tábla), ismeretlen célnál elárasztja a portokat.',
          'Megnézed a host táblát egy ping után, statikus sort veszel fel PC3 címére, és lerövidíted az öregedési időt (ageing-time). A MikroTik switch portjainak sebességét és duplexét a szimulátor nem modellezi; '
            + 'ezt a Cisco változatban gyakorolhatod.',
          'A PC-k IP-címe már be van állítva (lásd a címtervet); a MAC-címük rögzített.',
        ],
        lepesek: [
          {
            cel: 'Indíts pinget PC1-ről PC3-ra, hogy a bridge-ek megtanulják a PC-k címét, majd nézd meg SW1 host tábláját.',
            parancsok: 'PC1: `ping 192.168.{V}.{H3}`; SW1: `/interface bridge host print`',
            tippek: [
              'A host tábla a MikroTik MAC-táblája. A PC3 címe az ether24-en jelenik meg, mert onnan érkeznek tőle a keretek. A „D” jelzés a dinamikus (tanult) sort jelöli.',
            ],
          },
          {
            cel: 'Vegyél fel SW1-en statikus sort PC3 címére az ether24 portra.',
            parancsok: 'SW1: `/interface bridge host add bridge=bridge mac-address=02:00:00:00:0A:03 interface=ether24`',
            tippek: [
              'A statikus sor a print kimenetében nem kap „D” jelzést. Ha a bridge-en VLAN-szűrés van, a `vid=` paraméter is kell; itt nincs.',
              'A MikroTiken nincs „clear” parancs a tanult sorokra: az interfész kikapcsolása és visszakapcsolása (`/interface disable`, `enable`) törli a porton tanult sorokat.',
            ],
          },
          {
            cel: 'Állítsd SW1 bridge-én az öregedési időt (ageing-time) 1 percre.',
            parancsok: 'SW1: `/interface bridge set bridge ageing-time=1m`',
            tippek: ['Alapértelmezetten 5 perc (5m). A beírható értékek 10 másodperc és 1 óra 10 perc közöttiek.'],
          },
          {
            cel: 'Ellenőrizd pinggel PC1 → PC3, majd nyomd meg az Ellenőrzés gombot.',
            parancsok: 'PC1: `ping 192.168.{V}.{H3}`',
            tippek: ['A statikus sor és az új öregedési idő nem akadályozza a forgalmat: a ping továbbra is átmegy.'],
          },
        ],
        bemutato: [
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H3}` (PC3).',
            miert: 'A ping kereteiből a két bridge megtanulja a gépek MAC-címét és a portjukat.',
            be: ['ping 192.168.{V}.{H3}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge host print`.',
            miert: 'Látod a tanult sorokat: PC1 és PC2 a saját portján, PC3 az ether24-en.',
            be: ['/interface bridge host print'],
            kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['/interface', 'bridge', 'host', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge host add bridge=bridge mac-address=02:00:00:00:0A:03 interface=ether24`.',
            miert: 'A PC3 címe statikusan az ether24-hez kötött: nem évül el.',
            be: ['/interface bridge host add bridge=bridge mac-address=02:00:00:00:0A:03 interface=ether24'],
            kesz: { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'ether24', vlan: 0 },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge set bridge ageing-time=1m`.',
            miert: 'A tanult sorok már 1 perc forgalommentesség után törlődnek.',
            be: ['/interface bridge set bridge ageing-time=1m'],
            kesz: { tipus: 'mac-oregedes', eszkoz: 'SW1', mp: 60 },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a statikus sort és az öregedési időt nézi, és pinggel igazolja a működést.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: MAC.PC1, hova: 'SW1 ether1' },
          { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: MAC.PC2, hova: 'SW1 ether2' },
          { eszkoz: 'PC3', ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: MAC.PC3, hova: 'SW2 ether1' },
        ],
        topologia: {
          meret: { szel: 760, mag: 420 },
          eszkozok: [
            { nev: 'SW1', tipus: 'switch', x: 120, y: 70 },
            { nev: 'SW2', tipus: 'switch', x: 520, y: 70 },
            { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
            { nev: 'PC2', tipus: 'pc', x: 230, y: 270 },
            { nev: 'PC3', tipus: 'pc', x: 520, y: 270 },
          ],
          kabelek: [
            ['SW1', 'ether1', 'PC1', 'FastEthernet0'],
            ['SW1', 'ether2', 'PC2', 'FastEthernet0'],
            ['SW2', 'ether1', 'PC3', 'FastEthernet0'],
            ['SW1', 'ether24', 'SW2', 'ether24'],
          ],
        },
        kiindulo: {
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: MAC_NYERS.PC1 },
          PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: MAC_NYERS.PC2 },
          PC3: { ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: MAC_NYERS.PC3 },
        },
        celok: [
          { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'ether24', vlan: 0, szoveg: 'SW1: PC3 címe statikusan az ether24-hez kötve' },
          { tipus: 'mac-oregedes', eszkoz: 'SW1', mp: 60, szoveg: 'SW1: az ageing-time 1 perc' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy' },
          { tipus: 'ping', honnan: 'PC2', cel: 'PC3', vart: true, szoveg: 'Ping PC2 → PC3 megy' },
        ],
        gyarto: 'mikrotik',
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'switching-1'; })[0];
  var ESW = ' unit 0 family ethernet-switching ';
  function acc(p, v) { return ['set interfaces ' + p + ESW + 'interface-mode access', 'set interfaces ' + p + ESW + 'vlan members ' + v]; }
  function trk(p, v) { return ['set interfaces ' + p + ESW + 'interface-mode trunk', 'set interfaces ' + p + ESW + 'vlan members ' + v]; }
  function konf(sorok) { return ['configure'].concat(sorok, ['commit and-quit']); }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c = Object.assign({}, c); c.szoveg = szoveg; return c; }
  function kiir(be) { return be.map(function (s) { return '`' + s + '`'; }).join(', '); }
  var lepesek = [], demo = [], kivalasztott = null;
  function valaszt(e) {
    if (kivalasztott === e) return;
    kivalasztott = e;
    demo.push({ hol: 'eszkoz', eszkoz: e, szoveg: 'Kattints ' + e + '-re.', miert: 'Minden eszköznek saját parancssora van.', kesz: { tipus: 'kivalasztva', eszkoz: e } });
  }
  /** Egy teendő; a bemutató lépései: [eszköz, parancsok, kész-feltétel]. */
  function L(cel, tipp, miert, resz) {
    lepesek.push({ cel: cel, parancsok: resz.map(function (r) { return r[0] + ': ' + kiir(r[1]); }).join('; '), tippek: [tipp] });
    resz.forEach(function (r) {
      valaszt(r[0]);
      demo.push({ hol: 'terminal', eszkoz: r[0], szoveg: r[0] + ': ' + kiir(r[1]), miert: miert, be: r[1], kesz: r[2] });
    });
  }
  /** A Cisco-topológia átírása: minden hálózati eszköz Juniper, a portnevek a map szerint. */
  function topo(map) {
    var t = f.topologia;
    var port = function (d, p) { return map[d] && map[d][p] ? map[d][p] : p; };
    return Object.assign({}, t, {
      eszkozok: t.eszkozok.map(function (x) { return x.tipus === 'pc' ? x : Object.assign({}, x, { gyarto: 'juniper' }); }),
      kabelek: t.kabelek.map(function (k) { return [k[0], port(k[0], k[1]), k[2], port(k[2], k[3])].concat(k.slice(4)); }),
    });
  }
  function cimterv(map) {
    return f.cimterv && f.cimterv.map(function (s) {
      var d = s.hova.split(' ');
      var hosszu = d[1].replace(/^Fa/, 'FastEthernet').replace(/^Gi/, 'GigabitEthernet');
      return Object.assign({}, s, { hova: d[0] + ' ' + map[d[0]][hosszu] });
    });
  }
  function kesz(map, tobbi) {
    demo.push({ hol: 'ellenorzes', szoveg: 'Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés valódi pingekkel vizsgálja a hálózatot.', kesz: { tipus: 'ellenorzes' } });
    var v = { lepesek: lepesek, bemutato: demo, topologia: topo(map) };
    if (f.cimterv) v.cimterv = cimterv(map);
    f.gyartok = Object.assign({}, f.gyartok, { juniper: Object.assign(v, tobbi) });
  }

  var SWP = { 'FastEthernet0/1': 'ge-0/0/0', 'FastEthernet0/2': 'ge-0/0/1', 'GigabitEthernet0/1': 'ge-0/0/23' };
  var MAP = { SW1: SWP, SW2: SWP };
  var link = { tipus: 'link', eszkoz: 'SW1', port: 'ge-0/0/23', seb: 100, duplex: 'full', kezi: true, egyezik: true };
  var statikus = { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'ge-0/0/23', vlan: 1 };
  var oreg = { tipus: 'mac-oregedes', eszkoz: 'SW1', mp: 60 };
  var seb = ['set interfaces ge-0/0/23 speed 100m', 'set interfaces ge-0/0/23 link-mode full-duplex', 'set interfaces ge-0/0/23 ether-options no-auto-negotiation'];
  L('Indíts pinget PC1-ről PC3-ra, hogy a switchek megtanulják a címeket, majd nézd meg SW1 MAC-tábláját.',
    'A `D` jelzés a tanult (dinamikus) sort jelöli; PC3 címe a ge-0/0/23-on jelenik meg, mert onnan érkeznek a keretei.',
    'A switch a beérkező keretek forrás-MAC-jából tanul.',
    [['PC1', ['ping 192.168.{V}.{H3}'], P('PC1', 'ping')], ['SW1', ['show ethernet-switching table'], P('SW1', 'show ethernet-switching table')]]);
  L('Vegyél fel SW1-en statikus sort PC3 címére a ge-0/0/23 portra (a default VLAN-ban).',
    'A statikus MAC a VLAN beállítása alatt van: `vlans <név> switch-options interface <port>.0 static-mac <cím>`.',
    'A statikus sor nem évül el, és a táblában `S` jelzést kap.',
    [['SW1', konf(['set vlans default switch-options interface ge-0/0/23.0 static-mac 02:00:00:00:0a:03']), statikus]]);
  L('Állítsd SW1-en a MAC-tábla öregedési idejét 60 másodpercre.', 'Ez a `protocols l2-learning` ágban van.',
    'Ennyi ideig marad meg egy tanult cím, ha nem jön tőle újabb keret.',
    [['SW1', konf(['set protocols l2-learning global-mac-table-aging-time 60']), oreg]]);
  L('Rögzítsd a két switch közti linket kézzel, mindkét oldalon: 100 Mbit/s, full duplex, egyeztetés nélkül.',
    'Három utasítás: `speed`, `link-mode` és `ether-options no-auto-negotiation`. Utána: `run show interfaces ge-0/0/23`.',
    'Ha csak az egyik oldalt rögzíted, a másik half duplexbe eshet (duplex mismatch).',
    [['SW1', konf(seb).concat(['show interfaces ge-0/0/23']), P('SW1', 'show interfaces ge-0/0/23')], ['SW2', konf(seb), link]]);
  L('Ellenőrizd pinggel PC2 → PC3, majd nyomd meg az Ellenőrzés gombot.', 'A statikus sor és a kézi link nem akadályozza a forgalmat.',
    'A végén mindig próbáld ki a forgalmat is.', [['PC2', ['ping 192.168.{V}.{H3}'], P('PC2', 'ping')]]);
  kesz(MAP, {
    leiras: [
      'Két Juniper switch (SW1, SW2) van összekötve a ge-0/0/23 portjukon. SW1-re két PC (PC1, PC2), SW2-re egy PC (PC3) csatlakozik, mind a default VLAN-ban. A switch a keretek forrás-MAC-jából megtanulja a gépek portját, ismeretlen célnál pedig elárasztja a portokat.',
      'Megnézed a MAC-táblát egy ping után, statikus sort veszel fel PC3 címére, lerövidíted az öregedési időt, végül a két switch közti linket kézzel (sebesség és duplex) állítod be mindkét oldalon.',
      'A beállítás a Junoson csak a véglegesítés (commit) után lép életbe.',
    ],
    celok: [
      G(statikus, 'SW1: PC3 címe statikusan a ge-0/0/23-hoz kötve'),
      G(oreg, 'SW1: az öregedési idő 60 másodperc'),
      G(link, 'SW1–SW2 link: 100 Mbit/s, full duplex, mindkét oldalon kézzel'),
      f.celok[3], f.celok[4],
    ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
