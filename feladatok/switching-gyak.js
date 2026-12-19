/*
 * Haloszim feladat: Kapcsolás – hibakeresés (switching-gyak), Cisco és MikroTik változattal
 *
 * Összefoglaló gyakorlat: a hálózatban három, egymást elfedő hiba van (nincs trönk, rossz statikus MAC-sor,
 * duplex mismatch / keretfogadás). A tanuló maga keresi meg és javítja őket.
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'switching-gyak',
    tipus: 'Kapcsolás',
    cim: 'Kapcsolás hibakeresés: trönk, MAC-tábla, duplex',
    szint: 'haladó',
    valtozok: {
      V: { tipus: 'szam', alap: 20, min: 2, max: 250 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
      H3: { tipus: 'szam', alap: 13, min: 2, max: 250, kulonbozik: ['H1', 'H2'] },
    },
    leiras: [
      'Egy kisvállalati hálózat két Cisco switchből (SW1, SW2) áll. SW1-re két PC (PC1, PC2), SW2-re egy PC (PC3) csatlakozik, mind ugyanabban a VLAN-ban. '
        + 'A PC-k IP-címe rendben van, mégsem éri el PC3-at senki.',
      'A hálózatot egy kolléga felére beállította, és három hibát hagyott benne: a switch-közi linken nincs trönk, egy statikus MAC-sor rossz portra mutat, '
        + 'és a link sebessége és duplexe csak az egyik oldalon van rögzítve. Keresd meg és javítsd mindhármat, és ellenőrizd a működést.',
      'Útmutató: először a tünetet nézd meg (ping), azután rétegenként haladj: link (sebesség, duplex), trönk, MAC-tábla.',
    ],
    lepesek: [
      {
        cel: 'Próbáld ki a hibát: PC1-ről indíts pinget PC3-ra, és nézd meg, mi történik.',
        parancsok: 'PC1: `ping 192.168.{V}.{H3}`',
        tippek: ['A ping nem ér célba. A hiba lehet bármelyik rétegben: link, trönk, MAC-tábla – ezért megyünk rétegenként.'],
      },
      {
        cel: 'Nézd meg SW1-en, mely portok trönkök. A switch-közi link szerepel a listán?',
        parancsok: 'SW1: `show interfaces trunk`',
        tippek: ['Üres a lista: egyetlen port sem trönk. A gyári dynamic auto mód két oldalon nem hoz létre trönköt.'],
      },
      {
        cel: 'Építs trönköt SW1 és SW2 között: SW1 Gi0/1 portját állítsd „dynamic desirable” módba.',
        parancsok: 'SW1: `interface gigabitEthernet 0/1`, `switchport mode dynamic desirable`',
        tippek: ['A desirable kezdeményez, az auto válaszol: a DTP trönköt egyeztet. (Éles hálózaton inkább kézi trönk + nonegotiate.)'],
      },
      {
        cel: 'Nézd meg SW1 MAC-tábláját, és töröld a hibás statikus sort (PC3 címe nem a PC2 portjára való).',
        parancsok: 'SW1: `show mac address-table static`, majd `no mac address-table static 0200.0000.0b03 vlan {V} interface fastEthernet 0/2`',
        tippek: [
          'A statikus sor nem évül el és nem tanulható át: ha rossz portra mutat, a PC3-nak szánt keretek oda mennek, és el is vesznek.',
          'Törléskor ugyanazt a sort kell megadni, mint felvételkor (cím, VLAN, port).',
        ],
      },
      {
        cel: 'Nézd meg SW2 Gi0/1 portját, és hozd összhangba a link két oldalát: a duplexnek mindkét oldalon egyeznie kell (az egyik oldal kézi, a másik automatikus).',
        parancsok: 'SW2: `show interfaces gigabitEthernet 0/1`; SW1: `interface gigabitEthernet 0/1`, `speed auto`, `duplex auto`',
        tippek: [
          'Az egyik oldalon 100/full kézzel, a másik auto: a másik oldal half duplexre áll, ez a duplex mismatch (CRC- és késői ütközés-számlálók nőnek).',
          'Vagy mindkét oldalt auto-ra, vagy mindkettőt kézzel azonosra kell állítani; a javítás itt a kézi beállítás törlése.',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H3}` (PC3).',
        miert: 'A ping nem megy – a tünet. Ezután rétegenként keresünk.',
        be: ['ping 192.168.{V}.{H3}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `enable`, majd `show interfaces trunk`.',
        miert: 'A lista üres: egyetlen port sem trönk, a VLAN nem jut át a switch-közi linken.',
        be: ['enable', 'show interfaces trunk'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'interfaces', 'trunk'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en a Gi0/1 porton: `switchport mode dynamic desirable`.',
        miert: 'A kezdeményező port trönköt egyeztet az auto szomszéddal.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'switchport mode dynamic desirable', 'end'],
        kesz: { tipus: 'port-mod', eszkoz: 'SW1', port: 'GigabitEthernet0/1', mod: 'dynamic-desirable' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `show mac address-table static`, majd töröld a hibás sort: `no mac address-table static 0200.0000.0b03 vlan {V} interface fastEthernet 0/2`.',
        miert: 'A PC3 címe a PC2 portjára volt kötve, ezért a PC3-nak szánt keretek a rossz portra mentek.',
        be: ['show mac address-table static', 'configure terminal', 'no mac address-table static 0200.0000.0b03 vlan {V} interface fastEthernet 0/2', 'end'],
        kesz: { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'FastEthernet0/2', vlan: '{V}', nincs: true },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `show interfaces gigabitEthernet 0/1` – a duplex half. Majd SW1-en a Gi0/1 porton: `speed auto` és `duplex auto`.',
        miert: 'A mismatch oka: SW1 kézzel 100/full, SW2 auto. A kézi beállítás törlésével mindkét oldal újra egyeztet.',
        be: ['enable', 'show interfaces gigabitEthernet 0/1'],
        kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['show', 'interfaces'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en a Gi0/1 porton: `speed auto` és `duplex auto`.',
        miert: 'Mindkét oldal automatikus: nincs mismatch.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'speed auto', 'duplex auto', 'end'],
        kesz: { tipus: 'link', eszkoz: 'SW1', port: 'GigabitEthernet0/1', egyezik: true },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a trönköt, a MAC-sort és a linket nézi, és pinggel igazolja a működést.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: '0200.0000.0b01', vlan: '{V}', hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: '0200.0000.0b02', vlan: '{V}', hova: 'SW1 Fa0/2' },
      { eszkoz: 'PC3', ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: '0200.0000.0b03', vlan: '{V}', hova: 'SW2 Fa0/1' },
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
    kiindulo: (function () {
      const vlan = ['vlan {V}', 'name ADAT', 'exit'];
      const pc = (n) => [`interface fastEthernet 0/${n}`, 'switchport mode access', 'switchport access vlan {V}', 'exit'];
      return {
        PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: '020000000b01' },
        PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: '020000000b02' },
        PC3: { ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: '020000000b03' },
        SW1: {
          parancsok: [...vlan, ...pc(1), ...pc(2),
            'mac address-table static 0200.0000.0b03 vlan {V} interface fastEthernet 0/2',
            'interface gigabitEthernet 0/1', 'speed 100', 'duplex full', 'end'],
        },
        SW2: { parancsok: [...vlan, ...pc(1), 'end'] },
      };
    }()),
    celok: [
      { tipus: 'trunk', eszkoz: 'SW1', port: 'GigabitEthernet0/1', szoveg: 'SW1 Gi0/1 – SW2 Gi0/1: működő trönk' },
      { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'FastEthernet0/2', vlan: '{V}', nincs: true, szoveg: 'SW1: nincs hibás statikus sor PC3 címére a Fa0/2 porton' },
      { tipus: 'link', eszkoz: 'SW1', port: 'GigabitEthernet0/1', egyezik: true, szoveg: 'SW1–SW2 link: a két oldal egyezik (nincs duplex mismatch)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC3', vart: true, szoveg: 'Ping PC2 → PC3 megy' },
    ],
    magyarazat: [
      {
        cim: 'A három hiba és a tünetük',
        szoveg: [[
          'Nincs trönk (auto–auto): a VLAN nem jut át a switch-közi linken, a ping nem megy. A tünet teljes kapcsolatvesztés; `show interfaces trunk` üres.',
          'Rossz statikus MAC-sor: a switch a megadott porton keresi a gépet, bármi más van a valóságban. A keretek a rossz portra mennek; a tünet „semmi nem jön vissza”, miközben minden más rendben látszik.',
          'Duplex mismatch: a link fent van, a ping néha átmegy, de lassú, a számlálókon CRC- és késői ütközés-hiba van. Ez a legalattomosabb: nem teljes kimaradás, hanem „valahogy lassú”.',
        ], 'Az elv: rétegenként haladj alulról felfelé (fizikai link → trönk → MAC-tábla → IP), és mindig a jelenség alapján keresd az okot, ne találgass.'],
      },
      {
        cim: 'MikroTik megfelelők',
        szoveg: [
          'A MikroTik változatban a trönköt a bridge VLAN-tábla „tagged” oszlopa és a port keretfogadási módja (frame-types) adja; a statikus MAC-sor a /interface bridge host táblában van. '
            + 'A duplex mismatch ott nem modellezett, helyette a keretfogadás hibáját gyakorolod.',
        ],
      },
      {
        cim: 'Hibakeresés lépésről lépésre',
        szoveg: [
          'Cisco: `show interfaces trunk`, `show mac address-table`, `show interfaces <port>` (duplex, számlálók), `show dtp interface`. MikroTik: `/interface bridge vlan print`, `/interface bridge host print`, `/interface bridge port print`.',
          'Egyszerre csak egy dolgot módosíts, és minden módosítás után próbáld ki újra: így tudod, melyik javítás mit oldott meg.',
        ],
      },
    ],
    gyartok: {
      mikrotik: {
        leiras: [
          'Egy kisvállalati hálózat két MikroTik switchből (CRS326: SW1, SW2) áll. SW1-re két PC (PC1, PC2), SW2-re egy PC (PC3) csatlakozik, mind ugyanabban a VLAN-ban. '
            + 'A PC-k IP-címe rendben van, mégsem éri el PC3-at senki.',
          'A hálózatot egy kolléga felére beállította, és három hibát hagyott benne: SW2 oldalán a VLAN nincs címkézve a switch-közi linken, SW1 switch-közi portja csak címkézetlen kereteket fogad, '
            + 'és egy statikus host-sor PC3 címét a PC2 portjához köti. Keresd meg és javítsd mindhármat.',
          'Útmutató: a tünetet nézd meg (ping), azután haladj: VLAN-tábla (trönk), port keretfogadás, host tábla.',
        ],
        lepesek: [
          {
            cel: 'Próbáld ki a hibát: PC1-ről indíts pinget PC3-ra.',
            parancsok: 'PC1: `ping 192.168.{V}.{H3}`',
            tippek: ['A ping nem ér célba. Rétegenként keresünk: VLAN-tagság, keretfogadás, MAC-tábla.'],
          },
          {
            cel: 'Nézd meg SW2 bridge VLAN-tábláját: a switch-közi port (ether24) címkézett tagja a VLAN-nak?',
            parancsok: 'SW2: `/interface bridge vlan print`',
            tippek: ['A „tagged” oszlop üres: az ether24 nincs a VLAN címkézett tagjai között, így a VLAN nem megy át a linken.'],
          },
          {
            cel: 'Javítsd: add hozzá SW2-n az ether24 portot a VLAN címkézett tagjaihoz.',
            parancsok: 'SW2: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether24`',
            tippek: ['A trönkhöz a címkézett tagságnak mindkét oldalon meg kell lennie.'],
          },
          {
            cel: 'SW1 switch-közi portja (ether24) csak címkézetlen kereteket fogad: javítsd a keretfogadást.',
            parancsok: 'SW1: `/interface bridge port set [find interface=ether24] frame-types=admit-all`',
            tippek: ['A bridge portok listája (`/interface bridge port print`) mutatja a keretfogadási módot.'],
          },
          {
            cel: 'Nézd meg SW1 host tábláját, és töröld a hibás statikus sort (PC3 címe nem a PC2 portjára való).',
            parancsok: 'SW1: `/interface bridge host print`, majd `/interface bridge host remove [find mac-address=02:00:00:00:0B:03]`',
            tippek: [
              'A statikus sort a „D” jelzés hiánya árulja el; a dinamikus (tanult) sorok D-vel jelöltek.',
              'A statikus sor nem évül el: ha rossz portra mutat, a keretek oda mennek, a PC3 nem kapja meg őket.',
            ],
          },
        ],
        bemutato: [
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H3}` (PC3).',
            miert: 'A ping nem megy – a tünet. Ezután rétegenként keresünk.',
            be: ['ping 192.168.{V}.{H3}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW2',
            szoveg: 'SW2-n: `/interface bridge vlan print`.',
            miert: 'A „tagged” oszlop üres: az ether24 nem címkézett tag, a VLAN nem jut át.',
            be: ['/interface bridge vlan print'],
            kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['/interface', 'bridge', 'vlan', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW2',
            szoveg: 'SW2-n: `/interface bridge vlan set [find vlan-ids={V}] tagged=ether24`.',
            miert: 'Az SW2 oldal már címkézve küldi a VLAN-t; SW1 ether24 még nem fogadja el.',
            be: ['/interface bridge vlan set [find vlan-ids={V}] tagged=ether24'],
            kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['/interface', 'bridge', 'vlan', 'set'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge port set [find interface=ether24] frame-types=admit-all`.',
            miert: 'Az ether24 most már elfogadja a címkézett kereteket: a trönk kész.',
            be: ['/interface bridge port set [find interface=ether24] frame-types=admit-all'],
            kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['/interface', 'bridge', 'port', 'set'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge host print`, majd `/interface bridge host remove [find mac-address=02:00:00:00:0B:03]`.',
            miert: 'A hibás statikus sor törlése után a switch újra a helyes portról tanulja PC3-at.',
            be: ['/interface bridge host remove [find mac-address=02:00:00:00:0B:03]'],
            kesz: { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'ether2', vlan: '{V}', nincs: true },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a trönköt és a host táblát nézi, és pinggel igazolja a működést.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: '0200.0000.0b01', vlan: '{V}', hova: 'SW1 ether1' },
          { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: '0200.0000.0b02', vlan: '{V}', hova: 'SW1 ether2' },
          { eszkoz: 'PC3', ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: '0200.0000.0b03', vlan: '{V}', hova: 'SW2 ether1' },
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
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', mac: '020000000b01' },
          PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', mac: '020000000b02' },
          PC3: { ip: '192.168.{V}.{H3}', maszk: '255.255.255.0', mac: '020000000b03' },
          SW1: {
            hid: { vlanSzures: true },
            hidPortok: {
              ether1: { pvid: '{V}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
              ether2: { pvid: '{V}', kerettipus: 'admit-only-untagged-and-priority-tagged' },
              ether24: { kerettipus: 'admit-only-untagged-and-priority-tagged' },
            },
            hidVlanok: [{ vlanok: '{V}', cimkezett: ['ether24'], cimkezetlen: ['ether1', 'ether2'] }],
            parancsok: ['/interface bridge host add bridge=bridge mac-address=02:00:00:00:0B:03 interface=ether2 vid={V}'],
          },
          SW2: {
            hid: { vlanSzures: true },
            hidPortok: { ether1: { pvid: '{V}', kerettipus: 'admit-only-untagged-and-priority-tagged' } },
            hidVlanok: [{ vlanok: '{V}', cimkezetlen: ['ether1'] }],
          },
        },
        celok: [
          { tipus: 'trunk', eszkoz: 'SW1', port: 'ether24', vlanok: ['{V}'], szoveg: 'SW1 ether24 – SW2 ether24: a VLAN címkézve megy (mindkét oldalon tagged)' },
          { tipus: 'mac-statikus', eszkoz: 'SW1', pc: 'PC3', port: 'ether2', vlan: '{V}', nincs: true, szoveg: 'SW1: nincs hibás statikus host-sor PC3 címére az ether2 porton' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy' },
          { tipus: 'ping', honnan: 'PC2', cel: 'PC3', vart: true, szoveg: 'Ping PC2 → PC3 megy' },
        ],
        gyarto: 'mikrotik',
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
