/*
 * Haloszim feladat: Trönk-egyeztetés – DTP (Cisco) és kézi trönk (MikroTik) (switching-2)
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 *
 * Topológia (mindkét gyártónál ugyanaz): PC1 – SW2 ══ SW1 ══ SW3 – PC2 (SW1 a közép)
 * Cisco: a DTP (Dynamic Trunking Protocol) egyeztet; a MikroTikben nincs DTP, ott a trönköt kézzel kell beállítani.
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'switching-2',
    tipus: 'Kapcsolás',
    cim: 'Trönk-egyeztetés: DTP és a kézi trönk',
    szint: 'közép',
    valtozok: {
      V: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
    },
    leiras: [
      'Három Cisco switch van összekötve: SW1 a középső, SW2 és SW3 egy-egy gigabites kábellel kapcsolódik hozzá. A két PC (PC1 SW2-n, PC2 SW3-on) ugyanabban a VLAN-ban van, ezért a forgalmuknak '
        + 'mindkét switch-közi linken át kell mennie – ez csak akkor lehet, ha a két linken trönk (trunk) működik.',
      'A Cisco switchek portjai gyárilag „dynamic auto” módban vannak: várják, hogy a másik oldal trönköt kezdeményezzen (DTP). Két „auto” oldal sosem lesz trönk. '
        + 'Egy kábelen ráadásul egy elfelejtett „nonegotiate” is van: ez kikapcsolja a DTP-t, így a szomszéd nem tudja, hogy trönköt kellene építenie.',
      'A végén a linket a javasolt módon rögzíted: mindkét oldalon `switchport mode trunk` és `switchport nonegotiate` (a DTP-t kikapcsolod, hogy ne lehessen kijátszani). A PC-k portjai és IP-címei már be vannak állítva.',
    ].map((s) => s.replace(/`/g, '')),
    lepesek: [
      {
        cel: 'Nézd meg SW1 Gi0/1 portján a DTP állapotát: milyen módban van, és mit egyeztetett a szomszéddal?',
        parancsok: 'SW1: `show dtp interface gigabitEthernet 0/1`',
        tippek: [
          'Gyári állapotban a portok „dynamic auto” módban vannak, és mivel a másik oldal is auto, a port access marad (TAS/TOS: AUTO/ACCESS).',
          'A show interfaces trunk csak a ténylegesen trönkként működő portokat sorolja fel.',
        ],
      },
      {
        cel: 'Kezdeményezz trönköt SW1 és SW2 között: állítsd SW1 Gi0/1 portját „dynamic desirable” módba. A másik oldal auto, így a DTP trönköt egyeztet.',
        parancsok: 'SW1: `interface gigabitEthernet 0/1`, `switchport mode dynamic desirable`',
        tippek: [
          'desirable aktívan kérdez, auto csak válaszol: desirable–auto és desirable–desirable trönk lesz, auto–auto nem.',
          'Pár másodperc kell az egyeztetéshez; a `show interfaces trunk` kimenetében megjelenik a port.',
        ],
      },
      {
        cel: 'A SW1–SW3 link nem lett trönk, pedig SW1 Gi0/2 portja trönk módban van. Keresd meg a hibát SW1 Gi0/2 DTP-adatai között, és javítsd.',
        parancsok: 'SW1: `show dtp interface gigabitEthernet 0/2`, majd `interface gigabitEthernet 0/2`, `no switchport nonegotiate`',
        tippek: [
          'A „nonegotiate” kikapcsolja a DTP-keretek küldését: SW3 (auto) nem tudja meg, hogy SW1 trönköt akar, ezért access marad.',
          'Trönk módú port DTP-keretet küld az auto szomszédnak, ezért elég a no switchport nonegotiate: SW3 átáll trönkre.',
        ],
      },
      {
        cel: 'Ellenőrizd pinggel, hogy PC1 eléri PC2-t a két trönkön át.',
        parancsok: 'PC1: `ping 192.168.{V}.{H2}`',
        tippek: ['Ha a ping nem megy, nézd meg a `show interfaces trunk` kimenetét mindhárom switchen, és hogy a VLAN szerepel-e a trönkön engedélyezettként.'],
      },
      {
        cel: 'Rögzítsd az SW1–SW2 linket: SW1 Gi0/1-en trönk mód és nonegotiate.',
        parancsok: 'SW1: `interface gigabitEthernet 0/1`, `switchport mode trunk`, `switchport nonegotiate`',
        tippek: [
          'Amíg csak az egyik oldalt rögzíted, a másik (desirable→auto) DTP nélkül marad: a link átmenetileg megszakadhat, mert a túloldal visszaáll accessre.',
        ],
      },
      {
        cel: 'Rögzítsd SW2 Gi0/1 portját is ugyanígy (trönk mód és nonegotiate), hogy a két oldal azonos legyen.',
        parancsok: 'SW2: `interface gigabitEthernet 0/1`, `switchport mode trunk`, `switchport nonegotiate`',
        tippek: ['A trönk módú, nonegotiate port nem küld és nem fogad DTP-t: a link mindkét oldalon kézzel beállított, ezért kiszámítható.'],
      },
    ],
    bemutato: [
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `enable`, majd `show dtp interface gigabitEthernet 0/1`.',
        miert: 'Látod, hogy a port „dynamic auto” módban van, és a link access maradt, mert a másik oldal is csak vár.',
        be: ['enable', 'show dtp interface gigabitEthernet 0/1'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'dtp', 'interface'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en a Gi0/1 porton: `switchport mode dynamic desirable`.',
        miert: 'A desirable port kezdeményez; a másik oldal (auto) válaszol, és a DTP trönköt hoz létre.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'switchport mode dynamic desirable', 'end'],
        kesz: { tipus: 'trunk', eszkoz: 'SW1', port: 'GigabitEthernet0/1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `show dtp interface gigabitEthernet 0/2`, majd a Gi0/2 porton `no switchport nonegotiate`.',
        miert: 'A nonegotiate miatt SW3 nem kap DTP-t. Törlése után a trönk módú port újra küld DTP-t, és SW3 (auto) átáll trönkre.',
        be: ['show dtp interface gigabitEthernet 0/2', 'configure terminal', 'interface gigabitEthernet 0/2', 'no switchport nonegotiate', 'end'],
        kesz: { tipus: 'trunk', eszkoz: 'SW1', port: 'GigabitEthernet0/2' },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
        miert: 'Mindkét linken trönk van, a VLAN átjut.',
        be: ['ping 192.168.{V}.{H2}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en a Gi0/1 porton: `switchport mode trunk` és `switchport nonegotiate`.',
        miert: 'Az SW1 oldal már rögzített trönk, DTP nélkül.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'switchport mode trunk', 'switchport nonegotiate', 'end'],
        kesz: { tipus: 'port-mod', eszkoz: 'SW1', port: 'GigabitEthernet0/1', mod: 'trunk', nonegotiate: true },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n a Gi0/1 porton: `switchport mode trunk` és `switchport nonegotiate`.',
        miert: 'Most mindkét oldal azonos, kézi beállítású trönk.',
        be: ['enable', 'configure terminal', 'interface gigabitEthernet 0/1', 'switchport mode trunk', 'switchport nonegotiate', 'end'],
        kesz: { tipus: 'port-mod', eszkoz: 'SW2', port: 'GigabitEthernet0/1', mod: 'trunk', nonegotiate: true },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a két trönköt, a rögzített linket és a pinget nézi.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW2 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW3 Fa0/1' },
    ],
    topologia: {
      meret: { szel: 760, mag: 420 },
      eszkozok: [
        { nev: 'SW2', tipus: 'switch', x: 30, y: 70 },
        { nev: 'SW1', tipus: 'switch', x: 300, y: 70 },
        { nev: 'SW3', tipus: 'switch', x: 570, y: 70 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 570, y: 270 },
      ],
      kabelek: [
        ['SW2', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW3', 'FastEthernet0/1', 'PC2', 'FastEthernet0'],
        ['SW1', 'GigabitEthernet0/1', 'SW2', 'GigabitEthernet0/1'],
        ['SW1', 'GigabitEthernet0/2', 'SW3', 'GigabitEthernet0/1'],
      ],
    },
    kiindulo: (function () {
      const vlan = ['vlan {V}', 'name ADAT', 'exit'];
      const pc = ['interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan {V}', 'exit'];
      return {
        PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
        PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
        SW1: { parancsok: [...vlan, 'interface gigabitEthernet 0/2', 'switchport mode trunk', 'switchport nonegotiate', 'end'] },
        SW2: { parancsok: [...vlan, ...pc, 'end'] },
        SW3: { parancsok: [...vlan, ...pc, 'end'] },
      };
    }()),
    celok: [
      { tipus: 'trunk', eszkoz: 'SW1', port: 'GigabitEthernet0/1', szoveg: 'SW1 Gi0/1 – SW2 Gi0/1: működő trönk' },
      { tipus: 'trunk', eszkoz: 'SW1', port: 'GigabitEthernet0/2', szoveg: 'SW1 Gi0/2 – SW3 Gi0/1: működő trönk' },
      { tipus: 'port-mod', eszkoz: 'SW1', port: 'GigabitEthernet0/1', mod: 'trunk', nonegotiate: true, szoveg: 'SW1 Gi0/1: mode trunk, nonegotiate' },
      { tipus: 'port-mod', eszkoz: 'SW2', port: 'GigabitEthernet0/1', mod: 'trunk', nonegotiate: true, szoveg: 'SW2 Gi0/1: mode trunk, nonegotiate' },
      { tipus: 'port-mod', eszkoz: 'SW1', port: 'GigabitEthernet0/2', mod: 'trunk', nonegotiate: false, szoveg: 'SW1 Gi0/2: trönk, a DTP engedélyezett (nincs nonegotiate)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (mindkét trönk működik)' },
    ],
    magyarazat: [
      {
        cim: 'DTP: ki kezdeményez, ki válaszol',
        szoveg: [[
          'A DTP (Dynamic Trunking Protocol, Cisco-saját) keretekkel egyeztet a link két vége, hogy legyen-e trönk. A port módja szerint: access (soha), trunk (mindig, és kéri a másikat is), '
            + 'dynamic desirable (kezdeményez), dynamic auto (csak válaszol).',
          'Eredmény: trunk–bármi (kivéve access) = trönk; desirable–desirable = trönk; desirable–auto = trönk; auto–auto = access (senki nem kezdeményez); access–bármi = access.',
          'A nonegotiate kikapcsolja a DTP-keretek küldését: a port csak a saját beállítása szerint működik. Ezért nonegotiate mellett az a szomszéd, amelyik nem trönk módban van, nem tud trönkké válni.',
        ], 'A javasolt biztonságos beállítás: switchport mode trunk + switchport nonegotiate mindkét oldalon, a felhasználói portokon pedig switchport mode access. Így a támadó nem kényszeríthet trönköt a portra.'],
      },
      {
        cim: 'MikroTik: itt nincs DTP',
        szoveg: [
          'A MikroTik nem beszél DTP-t. A switch-közi link „trönk” volta csak annyit jelent, hogy a VLAN-ok címkézve (tagged) mennek rajta. Ezt a bridge VLAN-táblában kell beállítani, mindkét oldalon, '
            + 'és a portnak el is kell fogadnia a címkézett kereteket (frame-types=admit-all vagy admit-only-vlan-tagged).',
          'Egy Cisco és egy MikroTik között ezért mindig kézi trönk kell: Cisco oldalon switchport mode trunk (és nonegotiate), MikroTik oldalon a tagged tagság a bridge VLAN-táblában.',
        ],
      },
      {
        cim: 'Hibakeresés',
        szoveg: [
          'Ha két switch között nem megy a VLAN, nézd meg mindkét oldalon: `show interfaces trunk` (Cisco) vagy a bridge VLAN tábla (MikroTik). `show dtp interface` megmutatja, milyen módban van a port, és mit egyeztetett.',
          'A szimulátor egyszerűsítései: az egyeztetés azonnali, a DTP-keretek nem látszanak, a show dtp kimenet a valós eszközhöz hasonló, de nem betűre azonos.',
        ],
      },
    ],
    gyartok: {
      mikrotik: {
        leiras: [
          'Három MikroTik switch (CRS326) van összekötve: SW1 a középső, SW2 és SW3 az ether24 portjával kapcsolódik SW1 ether1 és ether2 portjához. A két PC (PC1 SW2-n, PC2 SW3-on) ugyanabban a VLAN-ban van, '
            + 'ezért a forgalmuknak át kell mennie mindkét switch-közi linken.',
          'A MikroTikben nincs DTP: a trönköt kézzel kell megépíteni. A VLAN-szűrés már be van kapcsolva, és a VLAN a PC-k portján címkézetlen tag. A switch-közi linkeken a VLAN-t címkézett (tagged) tagként kell felvenni, '
            + 'mindkét oldalon. Egy porton ráadásul a keretfogadás is hibásan van beállítva.',
          'A PC-k IP-címe már be van állítva (lásd a címtervet).',
        ].map((s) => s.replace(/`/g, '')),
        lepesek: [
          {
            cel: 'Nézd meg SW1 bridge VLAN-tábláját: a VLAN szerepel, de a switch-közi portok még nem címkézett tagjai.',
            parancsok: 'SW1: `/interface bridge vlan print`',
            tippek: ['A MikroTik bridge VLAN-táblában a „tagged” oszlop a trönk portokat, az „untagged” az access portokat jelöli.'],
          },
          {
            cel: 'Add hozzá SW1-en a VLAN-hoz címkézett tagként mindkét switch felé néző portot (ether1 és ether2).',
            parancsok: 'SW1: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether1,ether2`',
            tippek: ['A trönk MikroTiken ennyi: a VLAN címkézve megy ki a porton. DTP-egyeztetés nincs, mindkét oldalt be kell állítani.'],
          },
          {
            cel: 'SW2-n a switch-közi portot (ether24) tedd a VLAN címkézett tagjává, hogy az SW1 ether1 felé a VLAN átmenjen.',
            parancsok: 'SW2: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether24`',
            tippek: ['Amíg az egyik oldal nem címkézett tag, a link nem működik trönkként.'],
          },
          {
            cel: 'Ugyanezt végezd el SW3-on az ether24 porttal.',
            parancsok: 'SW3: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether24`',
            tippek: ['A címkézett tagság beállítása még nem elég: a portnak el is kell fogadnia a címkézett kereteket.'],
          },
          {
            cel: 'SW3 ether24 portja csak címkézetlen kereteket fogad el, ezért a trönk nem működik. Javítsd a keretfogadást.',
            parancsok: 'SW3: `/interface bridge port set [find interface=ether24] frame-types=admit-all`',
            tippek: [
              'A frame-types=admit-only-untagged-and-priority-tagged access portokra való; trönk porton admit-all (vagy admit-only-vlan-tagged) kell.',
              'A bridge portok listája (`/interface bridge port print`) mutatja a beállítást.',
            ],
          },
          {
            cel: 'Ellenőrizd pinggel PC1 → PC2, majd nyomd meg az Ellenőrzés gombot.',
            parancsok: 'PC1: `ping 192.168.{V}.{H2}`',
            tippek: ['Ha a ping nem megy, nézd meg mindhárom switchen a bridge VLAN táblát és a bridge portok keretfogadási beállítását.'],
          },
        ],
        bemutato: [
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge vlan print`.',
            miert: 'Látod a VLAN-t: a switch-közi portok még nincsenek címkézett tagként felvéve.',
            be: ['/interface bridge vlan print'],
            kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['/interface', 'bridge', 'vlan', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether1,ether2`.',
            miert: 'A VLAN címkézve megy ki mindkét switch felé.',
            be: ['/interface bridge vlan set [find vlan-ids={V}] tagged=ether1,ether2'],
            kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['/interface', 'bridge', 'vlan', 'set'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW2',
            szoveg: 'SW2-n: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether24`.',
            miert: 'Most az SW1–SW2 link mindkét oldalán címkézett a VLAN: a trönk megvan.',
            be: ['/interface bridge vlan set [find vlan-ids={V}] tagged=ether24'],
            kesz: { tipus: 'trunk', eszkoz: 'SW1', port: 'ether1', vlanok: ['{V}'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW3',
            szoveg: 'SW3-on: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether24`.',
            miert: 'A VLAN-tagság az SW1–SW3 link mindkét oldalán megvan.',
            be: ['/interface bridge vlan set [find vlan-ids={V}] tagged=ether24'],
            kesz: { tipus: 'trunk', eszkoz: 'SW1', port: 'ether2', vlanok: ['{V}'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW3',
            szoveg: 'SW3-on: `/interface bridge port set [find interface=ether24] frame-types=admit-all`.',
            miert: 'Az ether24 most már elfogadja a címkézett kereteket is.',
            be: ['/interface bridge port set [find interface=ether24] frame-types=admit-all'],
            kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['/interface', 'bridge', 'port', 'set'] },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
            miert: 'A VLAN mindkét trönkön átjut.',
            be: ['ping 192.168.{V}.{H2}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a két trönköt nézi, és pinggel igazolja a működést.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW2 ether1' },
          { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW3 ether1' },
        ],
        topologia: {
          meret: { szel: 760, mag: 420 },
          eszkozok: [
            { nev: 'SW2', tipus: 'switch', x: 30, y: 70 },
            { nev: 'SW1', tipus: 'switch', x: 300, y: 70 },
            { nev: 'SW3', tipus: 'switch', x: 570, y: 70 },
            { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
            { nev: 'PC2', tipus: 'pc', x: 570, y: 270 },
          ],
          kabelek: [
            ['SW2', 'ether1', 'PC1', 'FastEthernet0'],
            ['SW3', 'ether1', 'PC2', 'FastEthernet0'],
            ['SW1', 'ether1', 'SW2', 'ether24'],
            ['SW1', 'ether2', 'SW3', 'ether24'],
          ],
        },
        kiindulo: {
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
          PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
          SW1: { hid: { vlanSzures: true }, hidVlanok: [{ vlanok: '{V}' }] },
          SW2: {
            hid: { vlanSzures: true },
            hidPortok: { ether1: { pvid: '{V}', kerettipus: 'admit-only-untagged-and-priority-tagged' } },
            hidVlanok: [{ vlanok: '{V}', cimkezetlen: ['ether1'] }],
          },
          SW3: {
            hid: { vlanSzures: true },
            hidPortok: {
              ether1: { pvid: '{V}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
              ether24: { kerettipus: 'admit-only-untagged-and-priority-tagged' },
            },
            hidVlanok: [{ vlanok: '{V}', cimkezetlen: ['ether1'] }],
          },
        },
        celok: [
          { tipus: 'trunk', eszkoz: 'SW1', port: 'ether1', vlanok: ['{V}'], szoveg: 'SW1 ether1 – SW2 ether24: a VLAN címkézve megy (mindkét oldalon tagged)' },
          { tipus: 'trunk', eszkoz: 'SW1', port: 'ether2', vlanok: ['{V}'], szoveg: 'SW1 ether2 – SW3 ether24: a VLAN címkézve megy (mindkét oldalon tagged)' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (mindkét trönk működik)' },
        ],
        gyarto: 'mikrotik',
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'switching-2'; })[0];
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

  var BAL = { 'FastEthernet0/1': 'ge-0/0/0', 'GigabitEthernet0/1': 'ge-0/0/23' };
  var MAP = { SW1: { 'GigabitEthernet0/1': 'ge-0/0/0', 'GigabitEthernet0/2': 'ge-0/0/1' }, SW2: BAL, SW3: BAL };
  var t1 = { tipus: 'trunk', eszkoz: 'SW1', port: 'ge-0/0/0', engedett: ['{V}'] };
  var t2 = { tipus: 'trunk', eszkoz: 'SW1', port: 'ge-0/0/1', engedett: ['{V}'] };
  var vl = 'set vlans ADAT vlan-id {V}';
  L('Próbáld ki a hibát: PC1-ről pingeld meg PC2-t, majd nézd meg SW1 portjait.',
    'A trönk portnál a `show ethernet-switching interface` címkézett (tagged) tagságot mutat.',
    'Először a tünetet nézzük meg.',
    [['PC1', ['ping 192.168.{V}.{H2}'], P('PC1', 'ping')], ['SW1', ['show ethernet-switching interface'], P('SW1', 'show ethernet-switching interface')]]);
  L('SW1 ge-0/0/0 portja (SW2 felé) legyen trunk, ADAT VLAN-tagsággal.', 'Két utasítás: `interface-mode trunk` és `vlan members`.',
    'Junoson nincs DTP-egyeztetés: a trönköt kézzel kell beállítani.',
    [['SW1', konf(trk('ge-0/0/0', 'ADAT')), P('SW1', 'commit')]]);
  L('SW2 ge-0/0/23 portja is legyen trunk, ADAT tagsággal.', 'A trönk két végén ugyanazt kell beállítani.',
    'Mostantól a VLAN címkézve megy át az első linken.', [['SW2', konf(trk('ge-0/0/23', 'ADAT')), t1]]);
  L('SW3 ge-0/0/23 portja trunk módban van, mégsem megy át rajta semmi. Nézd meg a beállítását, és javítsd.',
    'A `show configuration interfaces ge-0/0/23` kimenetéből hiányzik a `vlan members`.',
    'A Juniper trunk csak a felsorolt VLAN-okat viszi át.',
    [['SW3', ['show configuration interfaces ge-0/0/23'], P('SW3', 'show configuration interfaces ge-0/0/23')],
      ['SW3', konf(['set interfaces ge-0/0/23' + ESW + 'vlan members ADAT']), t2]]);
  L('Ellenőrizd pinggel PC2 → PC1, majd nyomd meg az Ellenőrzés gombot.', 'Ha nem megy, nézd meg mindhárom switchen: `show vlans`.',
    'Mindkét trönknek működnie kell.', [['PC2', ['ping 192.168.{V}.{H1}'], P('PC2', 'ping')]]);
  kesz(MAP, {
    leiras: [
      'Három Juniper switch van összekötve: SW1 a középső, SW2 és SW3 a ge-0/0/23 portjával kapcsolódik SW1 ge-0/0/0 és ge-0/0/1 portjához. A két PC (PC1 SW2-n, PC2 SW3-on) ugyanabban a VLAN-ban (ADAT) van, ezért a forgalmuknak mindkét switch-közi linken át kell mennie.',
      'A Junosban nincs DTP: a trönköt kézzel kell megépíteni mindkét oldalon, a VLAN-tagsággal együtt. Az egyik link be van állítva félig, a másik kettő végén még semmi.',
      'A VLAN és a PC-k portjai már be vannak állítva. A beállítás csak véglegesítés (commit) után él.',
    ],
    kiindulo: {
      PC1: f.kiindulo.PC1, PC2: f.kiindulo.PC2,
      SW1: { parancsok: [vl].concat(trk('ge-0/0/1', 'ADAT')) },
      SW2: { parancsok: [vl].concat(acc('ge-0/0/0', 'ADAT')) },
      SW3: { parancsok: [vl].concat(acc('ge-0/0/0', 'ADAT'), ['set interfaces ge-0/0/23' + ESW + 'interface-mode trunk']) },
    },
    celok: [
      G(t1, 'SW1 ge-0/0/0 – SW2 ge-0/0/23: működő trunk, rajta a {V|es} VLAN'),
      G(t2, 'SW1 ge-0/0/1 – SW3 ge-0/0/23: működő trunk, rajta a {V|es} VLAN'),
      { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (mindkét trunk működik)' },
    ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
