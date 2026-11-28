/*
 * Haloszim feladat: MikroTik – MSTP és együttműködés Cisco-val, közös MST-régióban (mt-stp-2)
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * Vegyes gyártós hálózat: SW1 Cisco, SW2 és SW3 MikroTik (az eszközök „gyarto” mezője adja meg).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 * A feszítőfa (STP) ebben a feladatban szimulált: stp: true (lásd src/mag/stp.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'mt-stp-2',
    tipus: 'MikroTik – STP',
    cim: 'MSTP és együttműködés Cisco-val, közös MST-régióval',
    szint: 'haladó',
    stp: true,
    valtozok: {
      VLAN1: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      VLAN2: { tipus: 'szam', alap: 20, min: 2, max: 250, kulonbozik: ['VLAN1'] },
      REGIO: { tipus: 'lista', alap: 'KAMPUSZ', lista: ['KAMPUSZ', 'ISKOLA', 'TELEPHELY', 'KOZPONT', 'LABOR'] },
      REV: { tipus: 'szam', alap: 2, min: 1, max: 9 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
      H3: { tipus: 'szam', alap: 13, min: 2, max: 250, kulonbozik: ['H1'] },
      H4: { tipus: 'szam', alap: 14, min: 2, max: 250, kulonbozik: ['H2'] },
    },
    leiras: [
      'Az iskola két épületét három switch köti össze háromszögben: SW1 egy Cisco switch, SW2 és SW3 MikroTik (RouterOS 7). '
        + 'Két VLAN van: {VLAN1|aes} (PC1 és PC3) és {VLAN2|aes} (PC2 és PC4). Egyetlen közös feszítőfával az egyik kábel mindkét VLAN-nak '
        + 'blokkolna, ezért két MST-példányt használsz: az egyik VLAN fája SW1 felé, a másiké SW2 felé gyökerezik, így a háromszög mindhárom kábele dolgozik.',
      'A Cisco és a MikroTik csak akkor működik együtt MST-vel, ha a három switch ugyanabban az MST-régióban van: ugyanaz a név, '
        + 'ugyanaz a revíziószám és ugyanaz a VLAN–példány leképezés. Ha ezek közül bármi eltér, a switchek egymást „idegen” régiónak látják, '
        + 'és csak a közös (CIST) fa köti össze őket.',
      'A VLAN-ok, a trunkok és a PC-k portjai és IP-címei már be vannak állítva (lásd a címtervet). A switchek még Rapid PVST+-t (Cisco), illetve RSTP-t (MikroTik) használnak.',
    ],
    lepesek: [
      {
        cel: 'Állítsd át mindhárom switchet MST-re: SW1-en mode mst, SW2-n és SW3-on protocol-mode=mstp.',
        parancsok: 'SW1: `spanning-tree mode mst`; SW2 és SW3: `/interface bridge set bridge protocol-mode=mstp`',
        tippek: [
          'A Cisco-n a mód globális beállítás; a MikroTiken a bridge tulajdonsága.',
          'A mód váltásakor a switch újraindítja a feszítőfát, ezért pár másodpercig kisebb kiesés lehet.',
        ],
      },
      {
        cel: 'SW1-en hozd létre az MST-régiót: név {REGIO}, revízió {REV}, az 1. példányban a {VLAN1|es}, a 2. példányban a {VLAN2|es} VLAN.',
        parancsok: 'SW1: `spanning-tree mst configuration`, `name {REGIO}`, `revision {REV}`, `instance 1 vlan {VLAN1}`, `instance 2 vlan {VLAN2}`',
        tippek: [
          'Az `spanning-tree mst configuration` külön módba lép (config-mst); az `exit` menti a beállításokat.',
          'A név kis- és nagybetűre érzékeny.',
        ],
      },
      {
        cel: 'SW2-n és SW3-on is legyen ugyanez a régió: region-name={REGIO}, region-revision={REV}, és ugyanaz a két példány (msti).',
        parancsok: 'SW2 és SW3: `/interface bridge set bridge region-name={REGIO} region-revision={REV}`, `/interface bridge msti add bridge=bridge identifier=1 vlan-mapping={VLAN1}`, `/interface bridge msti add bridge=bridge identifier=2 vlan-mapping={VLAN2}`',
        tippek: [
          'A MikroTiken az `msti` menü tartalmazza a példányokat; a VLAN-ok a `vlan-mapping` mezőben vannak.',
          'Ha a VLAN-leképezés eltér a Cisco-étól, az MST-régiók nem egyeznek.',
        ],
      },
      {
        cel: 'Ellenőrizd, hogy a három switch tényleg egy régióban van: az SW1 MST-kimenetében egyik port sem „Bound” (régióhatár) port.',
        parancsok: 'SW1: `show spanning-tree mst configuration`, `show spanning-tree mst`; SW2: `/interface bridge monitor bridge once`',
        tippek: [
          'Ha a régió nem egyezik, a Cisco a porton „Bound(RSTP)” jelzést ír.',
          'A régió ujjlenyomata (digest) a név, a revízió és a VLAN-leképezés alapján számolódik.',
        ],
      },
      {
        cel: 'Az 1. példány (a {VLAN1|es} VLAN) gyökérhídja SW1 legyen (prioritás 4096), a 2. példányé (a {VLAN2|es} VLAN) pedig SW2 (prioritás 0x1000).',
        parancsok: 'SW1: `spanning-tree mst 1 priority 4096`; SW2: `/interface bridge msti set [find identifier=2] priority=0x1000`',
        tippek: [
          'A prioritás a Cisco-n 4096 többszöröse, a MikroTiken hexadecimálisan adható meg (0x1000 = 4096).',
          'A példányokat külön fák kezelik, ezért mindegyiknek lehet másik gyökere.',
        ],
      },
      {
        cel: 'Nézd meg, hogy a két példányban más kábel blokkol: SW2 az 1., SW1 a 2. példányban tartja tartalékban az egyik portját.',
        parancsok: 'SW1: `show spanning-tree mst 2`; SW2: `/interface bridge port monitor sfp-sfpplus2 once`',
        tippek: [
          'Az „Altn” (alternate) port blokkol. A két példányban nem ugyanaz a kábel a tartalék, ezért terhelés-megosztás van.',
          'A MikroTik `monitor` kimenete a bridge alap (CIST) fáját mutatja; a Cisco `show spanning-tree mst 1` és `mst 2` példányonként ír ki szerepeket.',
        ],
      },
      {
        cel: 'Próbáld ki a kiesést: kapcsold le SW1-en az SW2 felé vezető portot, nézd meg, hogy a forgalom a SW3-on át megy tovább, majd kapcsold vissza.',
        parancsok: 'SW1: `interface gi0/1`, `shutdown`; PC2: `ping 192.168.{VLAN2}.{H4}`; SW1: `no shutdown`',
        tippek: [
          'A 2. példány gyökere SW2: SW1 a kiesés után SW3-on át éri el, a tartalék port átvált.',
          'A portot a vizsgálat végén kapcsold vissza.',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW1',
        szoveg: 'Kezdjük a Cisco switchsel: kattints SW1-re.',
        miert: 'SW1 az egyetlen Cisco a hálózatban; SW2 és SW3 MikroTik. Ugyanazt a feszítőfát kell mindhárom gyártónál összehangolni.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Írd be: `enable`, `configure terminal`, `spanning-tree mode mst`, `end`.',
        miert: 'Az MST (802.1s) a VLAN-okat példányokba (instance) rendezi, és példányonként egy-egy feszítőfát épít. Nem minden VLAN-nak kell külön fa (mint a PVST+-ban), '
          + 'így kevesebb BPDU-t és kevesebb memóriát igényel.',
        be: ['enable', 'configure terminal', 'spanning-tree mode mst', 'end'],
        kesz: { tipus: 'stp-mod', eszkoz: 'SW1', mod: 'mst' },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `/interface bridge set bridge protocol-mode=mstp`.',
        miert: 'A MikroTiken a bridge `protocol-mode` tulajdonsága dönt: `rstp` (alap), `mstp`, `stp` vagy `none`.',
        be: ['/interface bridge set bridge protocol-mode=mstp'],
        kesz: { tipus: 'stp-mod', eszkoz: 'SW2', mod: 'mstp' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on ugyanez: `/interface bridge set bridge protocol-mode=mstp`.',
        miert: 'Mindhárom switchnek MST-t kell futtatnia, különben a protokoll csak a közös RSTP-szintű kapcsolatot találja meg.',
        be: ['/interface bridge set bridge protocol-mode=mstp'],
        kesz: { tipus: 'stp-mod', eszkoz: 'SW3', mod: 'mstp' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `configure terminal`, `spanning-tree mst configuration`, `name {REGIO}`, `revision {REV}`, `instance 1 vlan {VLAN1}`, `instance 2 vlan {VLAN2}`, `end`.',
        miert: 'A régiót három adat azonosítja: a név, a revízió és a VLAN–példány táblázat (ennek ujjlenyomata megy a BPDU-kban). Ha ebből akár egy is eltér, '
          + 'a switch egy másik régió határának veszi a szomszédot. A VLAN-ok, amelyek nincsenek példányhoz rendelve, a 0. példányban (IST/CIST) maradnak.',
        be: ['configure terminal', 'spanning-tree mst configuration', 'name {REGIO}', 'revision {REV}', 'instance 1 vlan {VLAN1}', 'instance 2 vlan {VLAN2}', 'end'],
        kesz: { tipus: 'stp-regio', eszkoz: 'SW1', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}'], 2: ['{VLAN2}'] } },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `/interface bridge set bridge region-name={REGIO} region-revision={REV}`, majd két példány: `/interface bridge msti add bridge=bridge identifier=1 vlan-mapping={VLAN1}`, `/interface bridge msti add bridge=bridge identifier=2 vlan-mapping={VLAN2}`.',
        miert: 'A MikroTik ugyanazt a három adatot kéri: `region-name`, `region-revision` és az `msti` sorok `vlan-mapping`-ja. A Cisco-val csak akkor kerül egy régióba, ha mindhárom azonos.',
        be: [
          '/interface bridge set bridge region-name={REGIO} region-revision={REV}',
          '/interface bridge msti add bridge=bridge identifier=1 vlan-mapping={VLAN1}',
          '/interface bridge msti add bridge=bridge identifier=2 vlan-mapping={VLAN2}',
        ],
        kesz: { tipus: 'stp-regio', eszkoz: 'SW2', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}'], 2: ['{VLAN2}'] }, egyezik: 'SW1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on ugyanezek a parancsok: `/interface bridge set bridge region-name={REGIO} region-revision={REV}`, majd a két `msti add`.',
        miert: 'Az SW3 beállításai a másik két switchével azonosak kell legyenek: ez minden MST-hálózat leggyakoribb hibaforrása, mert egy elgépelt név vagy revízió is elég a szétváláshoz.',
        be: [
          '/interface bridge set bridge region-name={REGIO} region-revision={REV}',
          '/interface bridge msti add bridge=bridge identifier=1 vlan-mapping={VLAN1}',
          '/interface bridge msti add bridge=bridge identifier=2 vlan-mapping={VLAN2}',
        ],
        kesz: { tipus: 'stp-regio', eszkoz: 'SW3', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}'], 2: ['{VLAN2}'] }, egyezik: 'SW1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `enable`, `show spanning-tree mst configuration`.',
        miert: 'A kiírás a régió nevét, a revíziót és a példány–VLAN táblázatot mutatja. Az ujjlenyomat (digest) a `show spanning-tree mst configuration digest` parancsban látszik.',
        be: ['enable', 'show spanning-tree mst configuration'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'spanning-tree', 'mst', 'configuration'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `configure terminal`, `spanning-tree mst 1 priority 4096`, `end`.',
        miert: 'SW1 prioritása az 1. példányban 4096: ő lesz a {VLAN1|es} VLAN fájának gyökere. A 2. példányban ugyanennek a switchnek az alapértelmezett 32768-as prioritása marad, ott másik switch nyer.',
        be: ['configure terminal', 'spanning-tree mst 1 priority 4096', 'end'],
        kesz: { tipus: 'stp-gyoker', eszkoz: 'SW1', mst: 1 },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `/interface bridge msti set [find identifier=2] priority=0x1000`.',
        miert: 'A 2. példányban (a {VLAN2|es} VLAN fájában) SW2 a gyökér. Így a {VLAN1|es} és a {VLAN2|es} VLAN más-más kábelen megy át, a háromszög mindhárom kábele használatban van.',
        be: ['/interface bridge msti set [find identifier=2] priority=0x1000'],
        kesz: { tipus: 'stp-gyoker', eszkoz: 'SW2', mst: 2 },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `show spanning-tree mst 2`.',
        miert: 'A 2. példányban a gyökér SW2, ezért SW1 gyökérportja az SW2 felé néz (Gi0/1, Root), az SW3 felé vezető Gi0/2 pedig tartalék (Altn, blokkol). '
          + 'Az 1. példányban SW1 a gyökér, és az SW2–SW3 kábelen blokkol az SW2 SW3 felé néző portja. A két példány tehát más kábelt hagy pihenni.',
        be: ['show spanning-tree mst 2'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'spanning-tree', 'mst'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `/interface bridge port monitor sfp-sfpplus2 once`.',
        miert: 'A MikroTik `monitor` a port szerepét és állapotát mutatja (role, forwarding, learning) a bridge alap (CIST) fájában. A példányonkénti blokkolás a Cisco `show spanning-tree mst N` kimenetén látszik jobban.',
        be: ['/interface bridge port monitor sfp-sfpplus2 once'],
        kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['/interface', 'bridge', 'port', 'monitor'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{VLAN1}.{H3}` (PC3).',
        miert: 'A {VLAN1|es} VLAN forgalma az 1. példány fáján halad: SW1 és SW3 közvetlenül van összekötve, a ping azon a kábelen megy.',
        be: ['ping 192.168.{VLAN1}.{H3}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Kiesés-próba: SW1-en `configure terminal`, `interface gi0/1`, `shutdown`, `end`.',
        miert: 'Az SW1–SW2 kábel kiesik. A 2. példány gyökere SW2, ezért SW1 mostantól SW3-on át éri el: a tartalék (Altn) port másodpercek alatt gyökérportra vált.',
        be: ['configure terminal', 'interface gi0/1', 'shutdown', 'end'],
        kesz: { tipus: 'stp-szerep', eszkoz: 'SW1', port: 'GigabitEthernet0/2', mst: 2, szerep: 'gyoker', allapot: 'fwd' },
      },
      {
        hol: 'terminal', eszkoz: 'PC2',
        szoveg: 'PC2 parancssorában: `ping 192.168.{VLAN2}.{H4}` (PC4).',
        miert: 'A ping a kerülő úton megy (SW1 → SW3 → SW2). Az MSTP az átállást RSTP-sebességgel, másodpercek alatt végzi.',
        be: ['ping 192.168.{VLAN2}.{H4}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Visszakapcsolás: SW1-en `configure terminal`, `interface gi0/1`, `no shutdown`, `end`.',
        miert: 'A kábel visszatér, és a 2. példány fája az eredeti alakra áll vissza: SW1 gyökérportja újra a Gi0/1. Mindig kapcsold vissza, amit a vizsgálathoz lekapcsoltál.',
        be: ['configure terminal', 'interface gi0/1', 'no shutdown', 'end'],
        kesz: { tipus: 'stp-szerep', eszkoz: 'SW1', port: 'GigabitEthernet0/1', mst: 2, szerep: 'gyoker', allapot: 'fwd' },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a három switch módját, közös régióját, a példányok gyökerét, a blokkolt portokat és pingekkel a működést nézi.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{VLAN2}.{H2}', maszk: '255.255.255.0', vlan: '{VLAN2}', hova: 'SW1 Fa0/2' },
      { eszkoz: 'PC3', ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW3 ether1' },
      { eszkoz: 'PC4', ip: '192.168.{VLAN2}.{H4}', maszk: '255.255.255.0', vlan: '{VLAN2}', hova: 'SW2 ether1' },
    ],
    topologia: {
      meret: { szel: 1090, mag: 420 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
        { nev: 'SW2', tipus: 'switch', x: 389, y: 70, gyarto: 'mikrotik' },
        { nev: 'SW3', tipus: 'switch', x: 748, y: 70, gyarto: 'mikrotik' },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 200, y: 270 },
        { nev: 'PC4', tipus: 'pc', x: 389, y: 270 },
        { nev: 'PC3', tipus: 'pc', x: 748, y: 270 },
      ],
      kabelek: [
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
        ['SW2', 'ether1', 'PC4', 'FastEthernet0'],
        ['SW3', 'ether1', 'PC3', 'FastEthernet0'],
        ['SW1', 'GigabitEthernet0/1', 'SW2', 'sfp-sfpplus1'],
        ['SW2', 'sfp-sfpplus2', 'SW3', 'sfp-sfpplus1'],
        ['SW3', 'sfp-sfpplus2', 'SW1', 'GigabitEthernet0/2'],
      ],
    },
    kiindulo: {
      PC1: { ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0' },
      PC2: { ip: '192.168.{VLAN2}.{H2}', maszk: '255.255.255.0' },
      PC3: { ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0' },
      PC4: { ip: '192.168.{VLAN2}.{H4}', maszk: '255.255.255.0' },
      // A MAC-címek rögzítettek: SW3-é a legkisebb, SW2-é a második, SW1-é a legnagyobb.
      SW1: {
        mac: '020000000300', vtp: { mod: 'transparent' },
        vlanok: { '{VLAN1}': 'ADAT1', '{VLAN2}': 'ADAT2' },
        stp: { mod: 'rapid-pvst' },
        portok: {
          'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' }, 'FastEthernet0/2': { mod: 'access', accessVlan: '{VLAN2}' },
          'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' },
        },
      },
      SW2: {
        mac: '020000000200',
        stp: { mod: 'rstp' },
        hid: { vlanSzures: true },
        hidPortok: { ether1: { pvid: '{VLAN2}', kerettipus: 'admit-only-untagged-and-priority-tagged' } },
        hidVlanok: [
          { vlanok: '{VLAN1}', cimkezett: ['sfp-sfpplus1', 'sfp-sfpplus2'] },
          { vlanok: '{VLAN2}', cimkezett: ['sfp-sfpplus1', 'sfp-sfpplus2'], cimkezetlen: ['ether1'] },
        ],
      },
      SW3: {
        mac: '020000000100',
        stp: { mod: 'rstp' },
        hid: { vlanSzures: true },
        hidPortok: { ether1: { pvid: '{VLAN1}', kerettipus: 'admit-only-untagged-and-priority-tagged' } },
        hidVlanok: [
          { vlanok: '{VLAN1}', cimkezett: ['sfp-sfpplus1', 'sfp-sfpplus2'], cimkezetlen: ['ether1'] },
          { vlanok: '{VLAN2}', cimkezett: ['sfp-sfpplus1', 'sfp-sfpplus2'] },
        ],
      },
    },
    celok: [
      { tipus: 'stp-mod', eszkoz: 'SW1', mod: 'mst', szoveg: 'SW1: MST mód (spanning-tree mode mst)' },
      { tipus: 'stp-mod', eszkoz: 'SW2', mod: 'mstp', szoveg: 'SW2: protocol-mode=mstp' },
      { tipus: 'stp-mod', eszkoz: 'SW3', mod: 'mstp', szoveg: 'SW3: protocol-mode=mstp' },
      { tipus: 'stp-regio', eszkoz: 'SW1', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}'], 2: ['{VLAN2}'] }, szoveg: 'SW1: MST-régió {REGIO}, revízió {REV}, példányok: 1 = {VLAN1|es} VLAN, 2 = {VLAN2|es} VLAN' },
      { tipus: 'stp-regio', eszkoz: 'SW2', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}'], 2: ['{VLAN2}'] }, egyezik: 'SW1', szoveg: 'SW2: ugyanaz a régió, mint SW1-é' },
      { tipus: 'stp-regio', eszkoz: 'SW3', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}'], 2: ['{VLAN2}'] }, egyezik: 'SW1', szoveg: 'SW3: ugyanaz a régió, mint SW1-é' },
      { tipus: 'stp-gyoker', eszkoz: 'SW1', mst: 1, szoveg: 'Az 1. példány ({VLAN1|es} VLAN) gyökérhídja SW1' },
      { tipus: 'stp-gyoker', eszkoz: 'SW2', mst: 2, szoveg: 'A 2. példány ({VLAN2|es} VLAN) gyökérhídja SW2' },
      { tipus: 'stp-szerep', eszkoz: 'SW2', port: 'sfp-sfpplus2', mst: 1, szerep: 'alternativ', allapot: 'blk', szoveg: '1. példány: SW2 sfp-sfpplus2 (SW3 felé) alternatív port, blokkol' },
      { tipus: 'stp-szerep', eszkoz: 'SW1', port: 'GigabitEthernet0/2', mst: 2, szerep: 'alternativ', allapot: 'blk', szoveg: '2. példány: SW1 Gi0/2 (SW3 felé) alternatív port, blokkol' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy ({VLAN1|es} VLAN)' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC4', vart: true, szoveg: 'Ping PC2 → PC4 megy ({VLAN2|es} VLAN)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC4', vart: false, szoveg: 'Ping PC1 → PC4 nem megy (más VLAN)' },
      {
        tipus: 'stp-szerep', eszkoz: 'SW1', port: 'GigabitEthernet0/1', mst: 2, szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: SW1 Gi0/1 a 2. példányban gyökérport és továbbít (a kiesés-próba után visszakapcsoltad)',
      },
    ],
    magyarazat: [
      {
        cim: 'Az MSTP lényege: példányok és régió',
        szoveg: [
          'A PVST+ minden VLAN-nak külön feszítőfát épít (sok BPDU, sok memória), a sima RSTP/STP pedig az összes VLAN-nak egyet (az egyik kábel mindenkinek tartalék). '
            + 'Az MST (802.1s) a kettő között van: a VLAN-okat néhány példányba (instance) rendezed, és példányonként egy-egy fát számol. '
            + 'Ami nincs példányhoz rendelve, az a 0. példányban (IST) marad.',
          'Hogy két switch ugyanazt a példánytáblát használja-e, azt az MST-régió dönti el: a régió neve, a revíziószáma és a VLAN–példány leképezés ujjlenyomata (digest) együtt azonosít. '
            + 'Ha bármelyik eltér, a switch a szomszédot idegen régiónak veszi, és a határ-portján csak az egyetlen közös fát (CIST) használja.',
        ],
      },
      {
        cim: 'Cisco és MikroTik együtt',
        szoveg: [[
          'Cisco: `spanning-tree mode mst`, majd `spanning-tree mst configuration` alatt `name`, `revision`, `instance N vlan …`.',
          'MikroTik: a bridge `protocol-mode=mstp`, `region-name`, `region-revision`, és az `/interface bridge msti` sorok (`identifier`, `vlan-mapping`, `priority`).',
          'Mindhárom eszközön azonos név, revízió és leképezés kell; a példányonkénti gyökeret a prioritás adja (Cisco: 4096 többszöröse, MikroTik: hexadecimálisan, 0x1000 többszöröse).',
        ], 'Az eszközök a BPDU-kat a szabvány szerint cserélik, ezért a gyártó nem számít, csak a három azonosító adat.'],
      },
      {
        cim: 'Útköltségek és a szimulátor egyszerűsítései',
        szoveg: [
          'A Cisco az MST-ben a „hosszú” költségmódszert használja (Gigabit port: 20000), a MikroTik RouterOS 7 gyári költsége 10 portonként. A kettő keveredhet, '
            + 'mert a költségek a fán belül adódnak össze, de éles hálózatban érdemes mindkét oldalon ugyanazt az értéket beállítani (Cisco: `spanning-tree mst cost`, MikroTik: `path-cost`, `internal-path-cost`), '
            + 'különben a fa alakja az eszközöktől függ, nem a tervtől.',
          'A szimulátor egyszerűsítései: a régióhatáron a példányok a közös fát tükrözik, egy példányban egyetlen gyökérvektor van (nincs külön CIST- és IST-gyökér), '
            + 'a PVST+ és az MST csak az 1. VLAN-on működik együtt, és a MikroTik egyetlen bridge-en tud STP-t futtatni.',
        ],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
