/*
 * Haloszim feladat: EtherChannel / bonding – LACP és statikus köteg (etherchannel-1), Cisco és MikroTik változattal
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 *
 * Topológia (mindkét gyártónál ugyanaz): PC1 – SW1 ══(LACP)══ SW2 ══(statikus)══ SW3 – PC2
 * A két switch között két kábel van; a köteg (Port-channel / bond) őket egyetlen logikai linkként mutatja.
 * Vegyes (Cisco + MikroTik) kötegek a következő feladatokban jönnek; a PAgP csak Cisco–Cisco.
 */
(function (g) {
  const CISCO = {
    pc: 'FastEthernet0/1',
    a1: 'GigabitEthernet0/1', a2: 'GigabitEthernet0/2', // SW1–SW2 (LACP)
    b1: 'FastEthernet0/23', b2: 'FastEthernet0/24',       // SW2–SW3 (statikus)
  };

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'etherchannel-1',
    tipus: 'EtherChannel',
    cim: 'EtherChannel: LACP és statikus köteg',
    szint: 'haladó',
    valtozok: {
      V: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
      HASH: { tipus: 'lista', alap: 'src-dst-ip', lista: ['src-dst-ip', 'src-dst-mac', 'dst-ip'] },
    },
    leiras: [
      'Három Cisco switch (SW1, SW2, SW3) van egymás után kötve. SW1 és SW2 között két gigabites kábel fut, SW2 és SW3 között két FastEthernet kábel. '
        + 'Gyárilag mindegyik kábel külön linkként működne, de egy kábelnek a feszítőfa (vagy a kisebb sávszélesség) a gyenge pontja: a két kábelt egyetlen logikai linkké, '
        + 'EtherChannellé (Port-channel) fogjuk össze, amely a két kábel sávszélességét adja, és az egyik kiesését is túléli.',
      'Az SW1–SW2 köteget LACP-vel (szabványos egyeztető protokoll), az SW2–SW3 köteget statikusan, egyeztetés nélkül (mode on) állítod össze. '
        + 'A kötegeket trunkká teszed, beállítod a terheléselosztást, és kipróbálod, hogy egy kábel kiesésekor is működik a hálózat.',
      'A PC-k VLAN-ja és IP-címe már be van állítva (lásd a címtervet).',
    ],
    lepesek: [
      {
        cel: 'SW1 két gigabites portját (Gi0/1 és Gi0/2) tedd egy kötegbe (1-es csatornacsoport), LACP aktív móddal. Figyeld meg, hogy amíg a másik oldal nincs beállítva, a portok önállóak maradnak.',
        parancsok: 'SW1: `interface range gigabitEthernet 0/1 - 2`, `channel-group 1 mode active`, majd `do show etherchannel summary`',
        tippek: [
          'A channel-group parancs interfész-tartományon is megadható; a switch létrehozza a Port-channel1 logikai portot.',
          'Az active mód maga kezdeményezi az LACP egyeztetést. A summary kimenetében az „I” (stand-alone) azt jelzi, hogy nincs, aki válaszoljon.',
        ],
      },
      {
        cel: 'SW2 megfelelő két portját (Gi0/1 és Gi0/2) tedd az 1-es csatornacsoportba LACP passzív móddal, és ellenőrizd, hogy a köteg mindkét oldalon összeállt.',
        parancsok: 'SW2: `interface range gigabitEthernet 0/1 - 2`, `channel-group 1 mode passive`, majd `do show etherchannel summary`',
        tippek: [
          'A passive mód csak válaszol az egyeztetésre. Az active–passive páros működik; a passive–passive nem (senki nem kezdeményez).',
          'A summary-ban a portok neve mellett „P” (bundled) áll, a Port-channel mellett „SU” (Layer 2, in use).',
        ],
      },
      {
        cel: 'Tedd trunkká az 1-es Port-channelt mindkét switchen (a beállítást a logikai porton add meg, a tagok átveszik).',
        parancsok: 'SW1 és SW2: `interface port-channel 1`, `switchport mode trunk`',
        tippek: [
          'A logikai portra kiadott switchport-beállítás a tagportokra is érvényes; a tagokon külön nem kell megismételni.',
          'Ellenőrzés: `show interfaces trunk` – a Po1 szerepel a trunkok között.',
        ],
      },
      {
        cel: 'SW2 és SW3 között készíts statikus köteget: a két FastEthernet portot (Fa0/23, Fa0/24) mindkét switchen tedd a 2-es csatornacsoportba egyeztetés nélkül (mode on).',
        parancsok: 'SW2 és SW3: `interface range fastEthernet 0/23 - 24`, `channel-group 2 mode on`',
        tippek: [
          'A mode on nem küld egyeztető csomagot: mindkét oldalon „on”-nak kell lennie, különben a köteg hibásan áll össze.',
          'A statikus köteg gyorsan áll össze, de nem veszi észre, ha a másik oldal rosszul van beállítva – ezért az LACP a javasolt.',
        ],
      },
      {
        cel: 'Tedd trunkká a 2-es Port-channelt mindkét switchen, és ellenőrizd a PC-k közti kapcsolatot.',
        parancsok: 'SW2 és SW3: `interface port-channel 2`, `switchport mode trunk`; PC1: `ping 192.168.{V}.{H2}`',
        tippek: [
          'Ha a trunk már áll, a PC-k egy VLAN-ban vannak, és a ping átmegy mindkét kötegen.',
          'A `show etherchannel summary` mindkét köteget mutatja: Po1 LACP-ként, Po2 protokoll nélkül (statikus).',
        ],
      },
      {
        cel: 'Állítsd át a terheléselosztást: a kötegben a tagport kiválasztását a forrás- és célcímek együtt döntsék el ({HASH}).',
        parancsok: 'SW2: `port-channel load-balance {HASH}`, majd `show etherchannel load-balance`',
        tippek: [
          'A terheléselosztás globális beállítás a switchen, nem kötegenként állítható. Gyári értéke a forrás MAC-cím (src-mac).',
          'Egy folyam (azonos cím-pár) mindig ugyanazt a tagot használja, így nem keveredik a sorrend; a több folyam oszlik meg.',
        ],
      },
      {
        cel: 'Próbáld ki a kiesést: kapcsold le SW1 Gi0/1 portját, nézd meg, hogy a ping továbbra is megy (a köteg a másik kábelen él tovább), majd kapcsold vissza.',
        parancsok: 'SW1: `interface gigabitEthernet 0/1`, `shutdown`; PC2: `ping 192.168.{V}.{H1}`; SW1: `no shutdown`',
        tippek: [
          'A Port-channel fent marad, amíg legalább egy tagja működik; csak a sávszélessége csökken.',
          'A vizsgálat után kapcsold vissza a portot (no shutdown).',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW1',
        szoveg: 'Kezdjük SW1-gyel: kattints rá.',
        miert: 'Az SW1–SW2 kábelpárból csinálunk köteget; az egyik végén kezdjük.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en lépj be (`enable`, `configure terminal`), majd add ki: `interface range gigabitEthernet 0/1 - 2`, majd `channel-group 1 mode active`, végül `do show etherchannel summary`.',
        miert: 'A channel-group létrehozza a Port-channel1 logikai portot, és a két fizikai portot beteszi tagnak. Az active mód LACP-egyeztetést kezdeményez, '
          + 'de a másik oldalon még nincs beállítva semmi, ezért a portok „I” (stand-alone) állapotban maradnak, és a köteg nem működik.',
        be: ['enable', 'configure terminal', 'interface range gigabitEthernet 0/1 - 2', 'channel-group 1 mode active', 'do show etherchannel summary', 'end'],
        kesz: { tipus: 'ec-hiba', eszkoz: 'SW1', port: 'GigabitEthernet0/1', allapot: 'I' },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n (előbb `enable`, `configure terminal`): `interface range gigabitEthernet 0/1 - 2`, `channel-group 1 mode passive`, majd `do show etherchannel summary`.',
        miert: 'A passive mód válaszol SW1 LACP-csomagjaira, így a két oldal megegyezik, és a portok „P” (bundled) állapotba kerülnek. '
          + 'A Port-channel1 mellett „SU” áll: Layer 2 és használatban.',
        be: ['enable', 'configure terminal', 'interface range gigabitEthernet 0/1 - 2', 'channel-group 1 mode passive', 'do show etherchannel summary', 'end'],
        kesz: [
          { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp' },
          { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `interface port-channel 1`, `switchport mode trunk`.',
        miert: 'A kötegre mint egyetlen portra érvényes a trunk-beállítás; a tagok átveszik. Mindkét oldalon be kell állítani.',
        be: ['enable', 'configure terminal', 'interface port-channel 1', 'switchport mode trunk', 'end'],
        kesz: { tipus: 'ec-trunk', eszkoz: 'SW1', po: 1 },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n ugyanez: `interface port-channel 1`, `switchport mode trunk`.',
        miert: 'Ha csak az egyik oldal trunk, a VLAN-ok nem jutnak át; mindkét végen egyeznie kell.',
        be: ['enable', 'configure terminal', 'interface port-channel 1', 'switchport mode trunk', 'end'],
        kesz: { tipus: 'ec-trunk', eszkoz: 'SW2', po: 1 },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n a másik köteghez: `interface range fastEthernet 0/23 - 24`, `channel-group 2 mode on`.',
        miert: 'A mode on statikus köteg: nincs egyeztetés, a portok azonnal a kötegbe kerülnek. A másik oldalon is „on”-nak kell lennie.',
        be: ['enable', 'configure terminal', 'interface range fastEthernet 0/23 - 24', 'channel-group 2 mode on', 'end'],
        kesz: { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 2, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'static' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on (előbb `enable`, `configure terminal`): `interface range fastEthernet 0/23 - 24`, `channel-group 2 mode on`.',
        miert: 'A másik oldal is statikus. Figyeld meg: a summary-ban a protokoll oszlop üres, mert nincs egyeztető protokoll.',
        be: ['enable', 'configure terminal', 'interface range fastEthernet 0/23 - 24', 'channel-group 2 mode on', 'do show etherchannel summary', 'end'],
        kesz: { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 2, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'static' },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `interface port-channel 2`, `switchport mode trunk`.',
        miert: 'A 2-es köteget is trunkká tesszük, hogy a VLAN átjusson rajta.',
        be: ['enable', 'configure terminal', 'interface port-channel 2', 'switchport mode trunk', 'end'],
        kesz: { tipus: 'ec-trunk', eszkoz: 'SW2', po: 2 },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on: `interface port-channel 2`, `switchport mode trunk`.',
        miert: 'A másik végen is trunk kell.',
        be: ['enable', 'configure terminal', 'interface port-channel 2', 'switchport mode trunk', 'end'],
        kesz: [
          { tipus: 'ec-trunk', eszkoz: 'SW3', po: 2 },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
        miert: 'A ping két kötegen megy át: SW1 → SW2 (LACP) → SW3 (statikus). A forgalom a hash alapján választ tagot a kötegen belül.',
        be: ['ping 192.168.{V}.{H2}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `port-channel load-balance {HASH}`, majd `do show etherchannel load-balance`.',
        miert: 'A hash dönti el, melyik tagon megy ki egy keret. A forrás–cél párra számolt hash miatt egy folyam mindig ugyanazt a tagot használja, '
          + 'több folyam viszont megoszlik. A beállítás a switch minden kötegére érvényes.',
        be: ['enable', 'configure terminal', 'port-channel load-balance {HASH}', 'do show etherchannel load-balance', 'end'],
        kesz: { tipus: 'ec-hash', eszkoz: 'SW2', mod: '{HASH}' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Kiesés-próba: SW1-en `interface gigabitEthernet 0/1`, majd `shutdown`.',
        miert: 'Az egyik kábel kiesik, de a Port-channel1 a másik tagon él tovább, csak a sávszélessége csökken. A keretek átterelődnek a megmaradt tagra.',
        be: ['enable', 'configure terminal', 'interface gigabitEthernet 0/1', 'shutdown', 'end'],
        kesz: { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 1, tagok: ['GigabitEthernet0/2'], nincs: ['GigabitEthernet0/1'], proto: 'lacp' },
      },
      {
        hol: 'terminal', eszkoz: 'PC2',
        szoveg: 'PC2-n, az ellenkező irányból: `ping 192.168.{V}.{H1}` (PC1).',
        miert: 'A ping akkor is átmegy, ha az egyik kábel kiesett. Ezért használunk kötegeket: nem csak sávszélességet adnak, hanem hibatűrést is.',
        be: ['ping 192.168.{V}.{H1}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Visszakapcsolás: SW1-en `interface gigabitEthernet 0/1`, `no shutdown`.',
        miert: 'A port visszatér a kötegbe (az LACP pár másodperc alatt újra bekapcsolja). Mindig kapcsold vissza, amit a vizsgálathoz lekapcsoltál.',
        be: ['enable', 'configure terminal', 'interface gigabitEthernet 0/1', 'no shutdown', 'end'],
        kesz: { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp' },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a kötegek összeállását, a protokollt, a trunkot és a terheléselosztást nézi, és pinggel igazolja a működést.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW3 Fa0/1' },
    ],
    topologia: {
      meret: { szel: 1090, mag: 420 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
        { nev: 'SW2', tipus: 'switch', x: 389, y: 70 },
        { nev: 'SW3', tipus: 'switch', x: 748, y: 70 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 748, y: 270 },
      ],
      kabelek: [
        ['SW1', CISCO.pc, 'PC1', 'FastEthernet0'],
        ['SW3', CISCO.pc, 'PC2', 'FastEthernet0'],
        ['SW1', CISCO.a1, 'SW2', CISCO.a1],
        ['SW1', CISCO.a2, 'SW2', CISCO.a2],
        ['SW2', CISCO.b1, 'SW3', CISCO.b1],
        ['SW2', CISCO.b2, 'SW3', CISCO.b2],
      ],
    },
    kiindulo: {
      PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
      PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
      SW1: { parancsok: ['vlan {V}', 'name ADAT', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan {V}', 'end'] },
      SW2: { parancsok: ['vlan {V}', 'name ADAT', 'exit'] },
      SW3: { parancsok: ['vlan {V}', 'name ADAT', 'exit', 'interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan {V}', 'end'] },
    },
    celok: [
      { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp', szoveg: 'SW1 Po1: Gi0/1 és Gi0/2 a kötegben, LACP' },
      { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp', szoveg: 'SW2 Po1: Gi0/1 és Gi0/2 a kötegben, LACP' },
      { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 2, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'static', szoveg: 'SW2 Po2: Fa0/23 és Fa0/24 a kötegben, statikus (on)' },
      { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 2, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'static', szoveg: 'SW3 Po2: Fa0/23 és Fa0/24 a kötegben, statikus (on)' },
      { tipus: 'ec-trunk', eszkoz: 'SW1', po: 1, szoveg: 'SW1 Po1: trunk' },
      { tipus: 'ec-trunk', eszkoz: 'SW2', po: 1, szoveg: 'SW2 Po1: trunk' },
      { tipus: 'ec-trunk', eszkoz: 'SW2', po: 2, szoveg: 'SW2 Po2: trunk' },
      { tipus: 'ec-trunk', eszkoz: 'SW3', po: 2, szoveg: 'SW3 Po2: trunk' },
      { tipus: 'ec-hash', eszkoz: 'SW2', mod: '{HASH}', szoveg: 'SW2: port-channel load-balance {HASH}' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (a két köteg átviszi)' },
    ],
    magyarazat: [
      {
        cim: 'Mi az EtherChannel?',
        szoveg: [
          'Az EtherChannel (általános néven link-aggregáció) több fizikai kábelt egyetlen logikai linkké fog össze. A feszítőfa (STP) is egyetlen kábelnek látja, ezért nem blokkolja az egyiket, '
            + 'mint párhuzamos, külön kábelek esetén tenné, és a sávszélesség összeadódik. Ciscón a logikai portot Port-channelnek hívják, MikroTiken bondingnak (bond-interfész).',
          'A kötegbe csak azonos beállítású portok kerülhetnek: azonos sebesség, duplex, VLAN-/trunk-beállítás. A szimulátorban egy kötegnek legfeljebb 8 tagja lehet. '
            + 'A kábelek mindkét végén ugyanahhoz a két switchhez kell csatlakozniuk.',
        ],
      },
      {
        cim: 'Statikus és LACP köteg',
        szoveg: [[
          'on (statikus): nincs egyeztetés, a port azonnal a kötegbe kerül. Gyors, de ha a másik oldal hibásan van beállítva, nem veszi észre.',
          'LACP (IEEE 802.3ad): szabványos egyeztető protokoll. Az active kezdeményez, a passive csak válaszol; active–active és active–passive működik, passive–passive nem.',
          'PAgP: a Cisco saját protokollja (desirable / auto) – csak Cisco eszközök között; a következő feladatban jön.',
        ], 'A kötegben a keret útját a hash dönti el (Ciscón `port-channel load-balance`, MikroTiken `transmit-hash-policy`): ugyanaz a cím-pár mindig ugyanazt a tagot használja, így a keretek sorrendje nem borul fel. '
          + 'Ha egy tag kiesik, a forgalom átterelődik a megmaradtakra.'],
      },
      {
        cim: 'Cisco és MikroTik egymás mellett',
        szoveg: [[
          'Köteg létrehozása: Ciscón `channel-group N mode on|active|passive` a fizikai porton; MikroTiken `/interface bonding add slaves=ether1,ether2 mode=…`.',
          'Statikus köteg: Ciscón `mode on`; MikroTiken `mode=balance-xor`.',
          'LACP: Ciscón `mode active|passive`; MikroTiken `mode=802.3ad` (és `lacp-mode=active|passive`).',
          'Terheléselosztás: Ciscón globálisan `port-channel load-balance …`; MikroTiken a bondon `transmit-hash-policy=layer-2|layer-2-and-3|layer-3-and-4`.',
          'Ellenőrzés: Ciscón `show etherchannel summary`; MikroTiken `/interface bonding print` és `/interface bonding monitor bond1 once`.',
        ]],
      },
      {
        cim: 'A szimulátor egyszerűsítései',
        szoveg: [
          'A szimulátor az egyeztetést néhány másodperc alatt „végzi el”; a LACPDU-k, a rendszer-azonosítók és az időzítők részletei nem láthatók. '
            + 'A terheléselosztás hash-e egyszerűsített, de a viselkedése (egy folyam = egy tag) a valóshoz hasonló.',
        ],
      },
    ],
    gyartok: {
      juniper: {
        leiras: [
          'Három Juniper EX switch (SW1, SW2, SW3) van egymás után kötve: SW1 és SW2 között két kábel (ge-0/0/22, ge-0/0/23), SW2 és SW3 között is kettő (ge-0/0/20, ge-0/0/21). A két-két kábelt egy-egy logikai linkké (aggregated Ethernet, ae) fogjuk össze.',
          'Az SW1–SW2 köteg (ae0) LACP-vel, az SW2–SW3 köteg (ae1) statikusan, egyeztetés nélkül működjön. A kötegeket trunkká teszed, és kipróbálod, hogy egy kábel kiesésekor is működik a hálózat.',
          'A PC-k VLAN-ja (ADAT) és IP-címe már be van állítva.',
        ],
        lepesek: [
          {
            cel: 'SW1-en tedd a ge-0/0/22 és ge-0/0/23 portot az ae0 kötegbe, LACP aktív móddal. Figyeld meg, hogy amíg a másik oldal nincs beállítva, a köteg nem áll össze.',
            parancsok: 'SW1: `set chassis aggregated-devices ethernet device-count 2`, két `set interfaces … ether-options 802.3ad ae0`, `set interfaces ae0 aggregated-ether-options lacp active`, `commit`; `run show lacp interfaces`',
            tippek: ['A device-count nélkül az ae interfész nem jön létre.', 'Az active mód kezdeményezi az egyeztetést.'],
          },
          {
            cel: 'SW2-n ugyanez a két port legyen az ae0 tagja, LACP passzív móddal.',
            parancsok: 'SW2: ugyanígy, `lacp passive`, `commit`',
            tippek: ['Az active–passive páros működik; a passive–passive nem.'],
          },
          {
            cel: 'Tedd trunkká az ae0-t mindkét switchen, az ADAT VLAN-nal.',
            parancsok: 'SW1 és SW2: `set interfaces ae0 unit 0 family ethernet-switching interface-mode trunk`, `set interfaces ae0 unit 0 family ethernet-switching vlan members ADAT`, `commit`',
            tippek: ['A beállítás a köteg `unit 0` egységére kerül.'],
          },
          {
            cel: 'SW2 és SW3 között készíts statikus köteget (ae1) a ge-0/0/20 és ge-0/0/21 portokból.',
            parancsok: 'SW2 és SW3: két `set interfaces … ether-options 802.3ad ae1` (SW3-on előbb a device-count), `commit`',
            tippek: ['Statikus köteg: nincs `lacp` sor. Mindkét oldalon egyformán kell beállítani.'],
          },
          {
            cel: 'Tedd trunkká az ae1-et mindkét switchen, és ellenőrizd a PC-k közti kapcsolatot.',
            parancsok: 'SW2 és SW3: `set interfaces ae1 unit 0 family ethernet-switching interface-mode trunk`, `set interfaces ae1 unit 0 family ethernet-switching vlan members ADAT`, `commit`; PC1: `ping 192.168.{V}.{H2}`',
            tippek: ['Ha mindkét köteg trunk, a ping átmegy.'],
          },
          {
            cel: 'Próbáld ki a kiesést: tiltsd le SW1 ge-0/0/22 portját, nézd meg, hogy a ping továbbra is megy, majd kapcsold vissza.',
            parancsok: 'SW1: `set interfaces ge-0/0/22 disable`, `commit`; PC2: `ping 192.168.{V}.{H1}`; SW1: `delete interfaces ge-0/0/22 disable`, `commit`',
            tippek: ['A köteg él, amíg legalább egy tagja működik.', 'A próba után kapcsold vissza a portot.'],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz',
            eszkoz: 'SW1',
            szoveg: 'Kezdjük SW1-gyel: kattints rá.',
            miert: 'SW1 és SW2 között két kábel fut: ezekből egy logikai linket csinálunk.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW1',
            szoveg: 'SW1-en: `configure`, `set chassis aggregated-devices ethernet device-count 2`, `set interfaces ge-0/0/22 ether-options 802.3ad ae0`, `set interfaces ge-0/0/23 ether-options 802.3ad ae0`, `set interfaces ae0 aggregated-ether-options lacp active`, `commit and-quit`.',
            miert: 'A `device-count` hozza létre az ae interfészeket, az `802.3ad` sor teszi a portot taggá, az `lacp active` pedig egyeztetni kezd. A másik oldal még nem válaszol.',
            be: [
              'configure',
              'set chassis aggregated-devices ethernet device-count 2',
              'set interfaces ge-0/0/22 ether-options 802.3ad ae0',
              'set interfaces ge-0/0/23 ether-options 802.3ad ae0',
              'set interfaces ae0 aggregated-ether-options lacp active',
              'commit and-quit',
            ],
            kesz: { tipus: 'ec-hiba', eszkoz: 'SW1', port: 'ge-0/0/22', allapot: 'I' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'SW2-n: `configure`, `set chassis aggregated-devices ethernet device-count 2`, `set interfaces ge-0/0/22 ether-options 802.3ad ae0`, `set interfaces ge-0/0/23 ether-options 802.3ad ae0`, `set interfaces ae0 aggregated-ether-options lacp passive`, `commit and-quit`.',
            miert: 'A passzív oldal válaszol az egyeztetésre, és a köteg összeáll.',
            be: [
              'configure',
              'set chassis aggregated-devices ethernet device-count 2',
              'set interfaces ge-0/0/22 ether-options 802.3ad ae0',
              'set interfaces ge-0/0/23 ether-options 802.3ad ae0',
              'set interfaces ae0 aggregated-ether-options lacp passive',
              'commit and-quit',
            ],
            kesz: [
              { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 'ae0', tagok: ['ge-0/0/22', 'ge-0/0/23'], proto: 'lacp' },
              { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 'ae0', tagok: ['ge-0/0/22', 'ge-0/0/23'], proto: 'lacp' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'Nézd meg SW2-n: `show lacp interfaces`.',
            miert: 'Mindkét tag „Collecting distributing” állapotú: a köteg forgalmat visz.',
            be: ['show lacp interfaces'],
            kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['show', 'lacp', 'interfaces'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW1',
            szoveg: 'SW1-en a köteg trunk: `configure`, `set interfaces ae0 unit 0 family ethernet-switching interface-mode trunk`, `set interfaces ae0 unit 0 family ethernet-switching vlan members ADAT`, `commit and-quit`.',
            miert: 'A VLAN-beállítás a kötegre kerül, a tagok külön beállítást nem kapnak.',
            be: [
              'configure',
              'set interfaces ae0 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ae0 unit 0 family ethernet-switching vlan members ADAT',
              'commit and-quit',
            ],
            kesz: { tipus: 'ec-trunk', eszkoz: 'SW1', po: 'ae0' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'SW2-n ugyanez: `configure`, `set interfaces ae0 unit 0 family ethernet-switching interface-mode trunk`, `set interfaces ae0 unit 0 family ethernet-switching vlan members ADAT`, `commit and-quit`.',
            miert: 'Mindkét végén trunk kell.',
            be: [
              'configure',
              'set interfaces ae0 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ae0 unit 0 family ethernet-switching vlan members ADAT',
              'commit and-quit',
            ],
            kesz: { tipus: 'ec-trunk', eszkoz: 'SW2', po: 'ae0' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'SW2-n a másik köteg: `configure`, `set interfaces ge-0/0/20 ether-options 802.3ad ae1`, `set interfaces ge-0/0/21 ether-options 802.3ad ae1`, `commit and-quit`.',
            miert: 'LACP sor nélkül a köteg statikus: azonnal összeáll, de a hibás bekötést nem veszi észre.',
            be: ['configure', 'set interfaces ge-0/0/20 ether-options 802.3ad ae1', 'set interfaces ge-0/0/21 ether-options 802.3ad ae1', 'commit and-quit'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 'ae1', tagok: ['ge-0/0/20', 'ge-0/0/21'], proto: 'static' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'SW3-on: `configure`, `set chassis aggregated-devices ethernet device-count 2`, `set interfaces ge-0/0/20 ether-options 802.3ad ae1`, `set interfaces ge-0/0/21 ether-options 802.3ad ae1`, `commit and-quit`.',
            miert: 'Az ae1 csak akkor jön létre, ha a device-count legalább 2.',
            be: [
              'configure',
              'set chassis aggregated-devices ethernet device-count 2',
              'set interfaces ge-0/0/20 ether-options 802.3ad ae1',
              'set interfaces ge-0/0/21 ether-options 802.3ad ae1',
              'commit and-quit',
            ],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 'ae1', tagok: ['ge-0/0/20', 'ge-0/0/21'], proto: 'static' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'SW2-n az ae1 trunk: `configure`, `set interfaces ae1 unit 0 family ethernet-switching interface-mode trunk`, `set interfaces ae1 unit 0 family ethernet-switching vlan members ADAT`, `commit and-quit`.',
            miert: 'Mint az ae0-nál.',
            be: [
              'configure',
              'set interfaces ae1 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ae1 unit 0 family ethernet-switching vlan members ADAT',
              'commit and-quit',
            ],
            kesz: { tipus: 'ec-trunk', eszkoz: 'SW2', po: 'ae1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'SW3-on is: `configure`, `set interfaces ae1 unit 0 family ethernet-switching interface-mode trunk`, `set interfaces ae1 unit 0 family ethernet-switching vlan members ADAT`, `commit and-quit`.',
            miert: 'Ezzel a két PC egy VLAN-ban, végig elérhető.',
            be: [
              'configure',
              'set interfaces ae1 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ae1 unit 0 family ethernet-switching vlan members ADAT',
              'commit and-quit',
            ],
            kesz: { tipus: 'ec-trunk', eszkoz: 'SW3', po: 'ae1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}`.',
            miert: 'A ping mindkét kötegen átmegy.',
            be: ['ping 192.168.{V}.{H2}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW1',
            szoveg: 'Kiesés-próba SW1-en: `configure`, `set interfaces ge-0/0/22 disable`, `commit and-quit`.',
            miert: 'Az egyik tag kiesik, a köteg a másikon él tovább.',
            be: ['configure', 'set interfaces ge-0/0/22 disable', 'commit and-quit'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 'ae0', tagok: ['ge-0/0/23'], proto: 'lacp', nincs: ['ge-0/0/22'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'PC2',
            szoveg: 'PC2 parancssorában: `ping 192.168.{V}.{H1}`.',
            miert: 'A kapcsolat megmaradt, csak a sávszélesség lett kisebb.',
            be: ['ping 192.168.{V}.{H1}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW1',
            szoveg: 'Visszakapcsolás SW1-en: `configure`, `delete interfaces ge-0/0/22 disable`, `commit and-quit`.',
            miert: 'A port visszatér a kötegbe.',
            be: ['configure', 'delete interfaces ge-0/0/22 disable', 'commit and-quit'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 'ae0', tagok: ['ge-0/0/22', 'ge-0/0/23'], proto: 'lacp' },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a kötegeket, a trunkokat és a pinget nézi.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        valtozok: {
          V: { tipus: 'szam', alap: 10, min: 2, max: 250 },
          H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
          H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
        },
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW1 ge-0/0/0' },
          { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW3 ge-0/0/0' },
        ],
        topologia: {
          meret: { szel: 1090, mag: 420 },
          eszkozok: [
            { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
            { nev: 'SW2', tipus: 'switch', x: 389, y: 70 },
            { nev: 'SW3', tipus: 'switch', x: 748, y: 70 },
            { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
            { nev: 'PC2', tipus: 'pc', x: 748, y: 270 },
          ],
          kabelek: [
            ['SW1', 'ge-0/0/0', 'PC1', 'FastEthernet0'],
            ['SW3', 'ge-0/0/0', 'PC2', 'FastEthernet0'],
            ['SW1', 'ge-0/0/22', 'SW2', 'ge-0/0/22'],
            ['SW1', 'ge-0/0/23', 'SW2', 'ge-0/0/23'],
            ['SW2', 'ge-0/0/20', 'SW3', 'ge-0/0/20'],
            ['SW2', 'ge-0/0/21', 'SW3', 'ge-0/0/21'],
          ],
        },
        kiindulo: {
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
          PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
          SW1: { parancsok: ['set vlans ADAT vlan-id {V}', 'set interfaces ge-0/0/0 unit 0 family ethernet-switching vlan members ADAT'] },
          SW2: { parancsok: ['set vlans ADAT vlan-id {V}'] },
          SW3: { parancsok: ['set vlans ADAT vlan-id {V}', 'set interfaces ge-0/0/0 unit 0 family ethernet-switching vlan members ADAT'] },
        },
        celok: [
          {
            tipus: 'ec-csatorna',
            eszkoz: 'SW1',
            po: 'ae0',
            tagok: ['ge-0/0/22', 'ge-0/0/23'],
            proto: 'lacp',
            szoveg: 'SW1 ae0: ge-0/0/22 és ge-0/0/23 a kötegben, LACP',
          },
          {
            tipus: 'ec-csatorna',
            eszkoz: 'SW2',
            po: 'ae0',
            tagok: ['ge-0/0/22', 'ge-0/0/23'],
            proto: 'lacp',
            szoveg: 'SW2 ae0: ge-0/0/22 és ge-0/0/23 a kötegben, LACP',
          },
          {
            tipus: 'ec-csatorna',
            eszkoz: 'SW2',
            po: 'ae1',
            tagok: ['ge-0/0/20', 'ge-0/0/21'],
            proto: 'static',
            szoveg: 'SW2 ae1: ge-0/0/20 és ge-0/0/21 a kötegben, statikus',
          },
          {
            tipus: 'ec-csatorna',
            eszkoz: 'SW3',
            po: 'ae1',
            tagok: ['ge-0/0/20', 'ge-0/0/21'],
            proto: 'static',
            szoveg: 'SW3 ae1: ge-0/0/20 és ge-0/0/21 a kötegben, statikus',
          },
          { tipus: 'ec-trunk', eszkoz: 'SW1', po: 'ae0', szoveg: 'SW1 ae0: trunk' },
          { tipus: 'ec-trunk', eszkoz: 'SW2', po: 'ae0', szoveg: 'SW2 ae0: trunk' },
          { tipus: 'ec-trunk', eszkoz: 'SW2', po: 'ae1', szoveg: 'SW2 ae1: trunk' },
          { tipus: 'ec-trunk', eszkoz: 'SW3', po: 'ae1', szoveg: 'SW3 ae1: trunk' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (a két köteg átviszi)' },
        ],
        magyarazat: [
          {
            cim: 'Miért jó a köteg?',
            szoveg: [
              'Több fizikai kábel egy logikai linkké áll össze: a sávszélesség összeadódik, a feszítőfa egyetlen kábelnek látja, és egy kábel kiesése nem szakítja meg a kapcsolatot.',
              'Egy folyam (azonos cím-pár) mindig ugyanazon a tagon megy, így a keretek sorrendje nem borul fel.',
            ],
          },
          {
            cim: 'Statikus és LACP köteg',
            szoveg: [
              [
                'Statikus: nincs egyeztetés. Gyors, de a hibás bekötést nem veszi észre.',
                'LACP (IEEE 802.3ad): a két oldal egyeztet. Az active kezdeményez, a passive csak válaszol; passive–passive nem áll össze.',
              ],
            ],
          },
          {
            cim: 'Link-aggregáció Junoson',
            szoveg: [
              [
                'A köteg neve `ae0`, `ae1`…; előbb meg kell mondani, hány jöhet létre: `set chassis aggregated-devices ethernet device-count 2`.',
                'A tagport: `set interfaces ge-0/0/22 ether-options 802.3ad ae0`. A tagon nem lehet `unit` beállítás (valódi EX-en a gyári `unit 0`-t előbb törölni kell: `delete interfaces ge-0/0/22 unit 0`).',
                'LACP: `set interfaces ae0 aggregated-ether-options lacp active|passive`. Ha nincs LACP sor, a köteg statikus.',
                'A VLAN- vagy IP-beállítás az `ae` interfészre kerül, nem a tagokra.',
                'Ellenőrzés: `show lacp interfaces`, `show interfaces terse` (a tagnál `aenet --> ae0.0`).',
                'A terheléselosztás (hash) módosítása ebben a Junos-változatban nem része a feladatnak.',
              ],
            ],
          },
        ],
      },
      mikrotik: {
        leiras: [
          'Három MikroTik switch (CRS326: SW1, SW2, SW3) van egymás után kötve. SW1 és SW2 között két kábel fut (ether1, ether2), SW2 és SW3 között is kettő (ether3, ether4). '
            + 'Minden port a gyári bridge-ben van. A két kábelt egyetlen logikai linkké, bonding-interfésszé fogjuk össze: az egyik kábel kiesését így a másik átveszi, és a sávszélesség összeadódik.',
          'Az SW1–SW2 köteget LACP-vel (mode=802.3ad), az SW2–SW3 köteget statikusan, egyeztetés nélkül (mode=balance-xor) állítod össze. '
            + 'A bondot a bridge portjává teszed, beállítod a terheléselosztást, és kipróbálod a kiesést.',
          'A PC-k IP-címe már be van állítva (lásd a címtervet).',
        ],
        lepesek: [
          {
            cel: 'SW1-en vedd ki a bridge-ből az SW2 felé néző két portot (ether1, ether2): amíg bridge-port, nem lehet bond tagja.',
            parancsok: 'SW1: `/interface bridge port remove [find interface=ether1]`, `/interface bridge port remove [find interface=ether2]`',
            tippek: [
              'A bond tagja (slave) csak olyan port lehet, amely nincs bridge-ben; a bondot magát fogod bridge-porttá tenni.',
              'A `[find interface=ether1]` megkeresi a bridge-port bejegyzést; a `/interface bridge port print` mutatja az eredményt.',
            ],
          },
          {
            cel: 'SW1-en hozz létre bonding-interfészt az ether1 és ether2 tagokkal LACP (802.3ad) móddal, és tedd a bridge portjává.',
            parancsok: 'SW1: `/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad`, `/interface bridge port add bridge=bridge interface=bond1`',
            tippek: [
              'A mode=802.3ad az LACP. A lacp-mode gyári értéke active: maga kezdeményezi az egyeztetést.',
              'Amíg a másik oldal nincs kész, a `/interface bonding monitor bond1 once` üres active-ports listát mutat.',
            ],
          },
          {
            cel: 'SW2-n állítsd be ugyanezt az SW1 felé néző két porton (ether1, ether2) passzív LACP móddal, hogy a köteg összeálljon.',
            parancsok: 'SW2: `/interface bridge port remove [find interface=ether1]`, ugyanígy ether2; `/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad lacp-mode=passive`; `/interface bridge port add bridge=bridge interface=bond1`',
            tippek: [
              'A lacp-mode=passive csak válaszol az egyeztetésre. Active–passive működik; passive–passive nem.',
              'Ellenőrzés: `/interface bonding monitor bond1 once` – az active-ports mutatja a tagokat.',
            ],
          },
          {
            cel: 'SW2 és SW3 között készíts statikus köteget: mindkét oldalon az ether3 és ether4 legyen egy bond (bond2), balance-xor móddal, a bridge portjaként.',
            parancsok: 'SW2 és SW3: `/interface bridge port remove [find interface=ether3]`, ugyanígy ether4; `/interface bonding add name=bond2 slaves=ether3,ether4 mode=balance-xor`; `/interface bridge port add bridge=bridge interface=bond2`',
            tippek: [
              'A balance-xor egyeztetés nélküli köteg (a Cisco „mode on” megfelelője): mindkét oldalon statikusnak kell lennie.',
              'A hibás párosítás (az egyik oldal statikus, a másik LACP) nem áll össze.',
            ],
          },
          {
            cel: 'Ellenőrizd a PC-k közti kapcsolatot a két köteg átjárhatóságára.',
            parancsok: 'PC1: `ping 192.168.{V}.{H2}`; SW2: `/interface bonding print`',
            tippek: [
              'A ping SW1 → SW2 (LACP) → SW3 (statikus) úton megy át. A bridge-nek az újonnan hozzáadott bond-porton is át kell állnia továbbító állapotba, ez néhány másodpercig tart.',
              'A `/interface bonding print` a tagokat és a módot mutatja.',
            ],
          },
          {
            cel: 'Állítsd át SW2 bond1 terheléselosztását, hogy a tagot a MAC- és IP-címek együtt válasszák ki ({HASH}).',
            parancsok: 'SW2: `/interface bonding set bond1 transmit-hash-policy={HASH}`',
            tippek: [
              'Értékek: layer-2 (MAC; gyári), layer-2-and-3 (MAC + IP), layer-3-and-4 (IP + portszám).',
              'Egy folyam mindig ugyanazt a tagot használja, így nem keveredik a sorrend.',
            ],
          },
          {
            cel: 'Próbáld ki a kiesést: tiltsd le SW1 ether1 portját, nézd meg, hogy a ping továbbra is megy, majd kapcsold vissza.',
            parancsok: 'SW1: `/interface set ether1 disabled=yes`; PC2: `ping 192.168.{V}.{H1}`; SW1: `/interface set ether1 disabled=no`',
            tippek: [
              'A bond él, amíg van működő tagja; a monitor az active-ports listából törli a kiesett tagot.',
              'A vizsgálat után kapcsold vissza a portot.',
            ],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz', eszkoz: 'SW1',
            szoveg: 'Kezdjük SW1-gyel: kattints rá.',
            miert: 'Az SW1–SW2 kábelpárból csinálunk köteget; az egyik végén kezdjük.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bridge port remove [find interface=ether1]`, majd ugyanez az `ether2`-re.',
            miert: 'A bridge-port nem lehet bond tagja: előbb ki kell venni a portokat a bridge-ből. A bondot később maga a bridge fogja portként használni.',
            be: ['/interface bridge port remove [find interface=ether1]', '/interface bridge port remove [find interface=ether2]'],
            kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['/interface', 'bridge', 'port', 'remove'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'SW1-en: `/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad`, majd `/interface bridge port add bridge=bridge interface=bond1`.',
            miert: 'A mode=802.3ad az LACP. A bond a két portot egyetlen logikai interfészként mutatja; a bridge-nek ez az egy port kell. '
              + 'A másik oldal még nincs beállítva, ezért a bond egyelőre nem áll össze.',
            be: ['/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad', '/interface bridge port add bridge=bridge interface=bond1'],
            kesz: { tipus: 'ec-hiba', eszkoz: 'SW1', port: 'ether1', allapot: 'I' },
          },
          {
            hol: 'terminal', eszkoz: 'SW2',
            szoveg: 'SW2-n távolítsd el az ether1 és ether2 portot a bridge-ből, majd: `/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad lacp-mode=passive`, és `/interface bridge port add bridge=bridge interface=bond1`.',
            miert: 'A passive mód válaszol SW1 LACP-egyeztetésére: a két oldal megegyezik, a tagok aktívvá válnak. Active–passive páros működik; passive–passive nem.',
            be: ['/interface bridge port remove [find interface=ether1]', '/interface bridge port remove [find interface=ether2]',
              '/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad lacp-mode=passive', '/interface bridge port add bridge=bridge interface=bond1'],
            kesz: [
              { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp' },
              { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'SW2',
            szoveg: 'SW2-n: `/interface bonding monitor bond1 once`.',
            miert: 'Az active-ports mutatja, mely tagok dolgoznak; a partner-system-id a másik oldal (SW1) azonosítója: az LACP így ismeri fel, hogy ugyanahhoz a switchhez megy mindkét kábel.',
            be: ['/interface bonding monitor bond1 once'],
            kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['/interface', 'bonding', 'monitor'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW2',
            szoveg: 'SW2-n a másik köteghez: távolítsd el az `ether3` és `ether4` portot a bridge-ből, majd `/interface bonding add name=bond2 slaves=ether3,ether4 mode=balance-xor`, és add a bridge-hez.',
            miert: 'A balance-xor statikus köteg: nincs egyeztetés, a tagok azonnal aktívak. A másik oldalon is balance-xor kell.',
            be: ['/interface bridge port remove [find interface=ether3]', '/interface bridge port remove [find interface=ether4]',
              '/interface bonding add name=bond2 slaves=ether3,ether4 mode=balance-xor', '/interface bridge port add bridge=bridge interface=bond2'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 'bond2', tagok: ['ether3', 'ether4'], proto: 'static' },
          },
          {
            hol: 'terminal', eszkoz: 'SW3',
            szoveg: 'SW3-on ugyanez: ether3, ether4 ki a bridge-ből; `/interface bonding add name=bond2 slaves=ether3,ether4 mode=balance-xor`; bond2 a bridge-be.',
            miert: 'A statikus köteg mindkét oldalon statikus. Egy statikus és egy LACP-oldal együtt nem működne megbízhatóan.',
            be: ['/interface bridge port remove [find interface=ether3]', '/interface bridge port remove [find interface=ether4]',
              '/interface bonding add name=bond2 slaves=ether3,ether4 mode=balance-xor', '/interface bridge port add bridge=bridge interface=bond2'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 'bond2', tagok: ['ether3', 'ether4'], proto: 'static' },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
            miert: 'A ping két kötegen megy át: SW1 → SW2 (LACP) → SW3 (statikus).',
            be: ['ping 192.168.{V}.{H2}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW2',
            szoveg: 'SW2-n: `/interface bonding set bond1 transmit-hash-policy={HASH}`.',
            miert: 'A hash-szabály dönti el, melyik tagon megy ki egy keret. A layer-2-and-3 a MAC- és IP-címekből számol, így több gép közti forgalom jobban megoszlik, mint pusztán MAC alapján.',
            be: ['/interface bonding set bond1 transmit-hash-policy={HASH}'],
            kesz: { tipus: 'ec-hash', eszkoz: 'SW2', po: 'bond1', mod: '{HASH}' },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'Kiesés-próba: SW1-en `/interface set ether1 disabled=yes`.',
            miert: 'Az egyik kábel kiesik, a bond1 a másik tagon él tovább. A forgalom átterelődik, csak a sávszélesség csökken.',
            be: ['/interface set ether1 disabled=yes'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 'bond1', tagok: ['ether2'], nincs: ['ether1'], proto: 'lacp' },
          },
          {
            hol: 'terminal', eszkoz: 'PC2',
            szoveg: 'PC2-n, az ellenkező irányból: `ping 192.168.{V}.{H1}` (PC1).',
            miert: 'A ping átmegy a megmaradt kábelen: ezért használunk kötegeket, nem csak sávszélesség, hanem hibatűrés miatt is.',
            be: ['ping 192.168.{V}.{H1}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'SW1',
            szoveg: 'Visszakapcsolás: SW1-en `/interface set ether1 disabled=no`.',
            miert: 'A tag visszatér a kötegbe (a LACP pár másodperc alatt újra aktiválja). Mindig kapcsold vissza, amit a vizsgálathoz lekapcsoltál.',
            be: ['/interface set ether1 disabled=no'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp' },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a bondok összeállását, a módot és a terheléselosztást nézi, és pinggel igazolja a működést.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', hova: 'SW1 ether10' },
          { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', hova: 'SW3 ether10' },
        ],
        topologia: {
          meret: { szel: 1090, mag: 420 },
          eszkozok: [
            { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
            { nev: 'SW2', tipus: 'switch', x: 389, y: 70 },
            { nev: 'SW3', tipus: 'switch', x: 748, y: 70 },
            { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
            { nev: 'PC2', tipus: 'pc', x: 748, y: 270 },
          ],
          kabelek: [
            ['SW1', 'ether10', 'PC1', 'FastEthernet0'],
            ['SW3', 'ether10', 'PC2', 'FastEthernet0'],
            ['SW1', 'ether1', 'SW2', 'ether1'],
            ['SW1', 'ether2', 'SW2', 'ether2'],
            ['SW2', 'ether3', 'SW3', 'ether3'],
            ['SW2', 'ether4', 'SW3', 'ether4'],
          ],
        },
        kiindulo: {
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
          PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
        },
        celok: [
          { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp', szoveg: 'SW1 bond1: ether1 és ether2 a kötegben, LACP (802.3ad)' },
          { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp', szoveg: 'SW2 bond1: ether1 és ether2 a kötegben, LACP (802.3ad)' },
          { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 'bond2', tagok: ['ether3', 'ether4'], proto: 'static', szoveg: 'SW2 bond2: ether3 és ether4 a kötegben, statikus (balance-xor)' },
          { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 'bond2', tagok: ['ether3', 'ether4'], proto: 'static', szoveg: 'SW3 bond2: ether3 és ether4 a kötegben, statikus (balance-xor)' },
          { tipus: 'ec-hash', eszkoz: 'SW2', po: 'bond1', mod: '{HASH}', szoveg: 'SW2 bond1: transmit-hash-policy={HASH}' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (a két köteg átviszi)' },
        ],
        valtozok: {
          V: { tipus: 'szam', alap: 88, min: 2, max: 250 },
          H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
          H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
          HASH: { tipus: 'lista', alap: 'layer-2-and-3', lista: ['layer-2-and-3', 'layer-3-and-4'] },
        },
        gyarto: 'mikrotik',
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
