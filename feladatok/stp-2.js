/*
 * Haloszim feladat: STP – Rapid PVST+ és MST (stp-2)
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 * A feszítőfa (STP) ebben a feladatban szimulált: stp: true (lásd src/mag/stp.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'stp-2',
    tipus: 'STP – Cisco IOS',
    cim: 'Rapid PVST+ és MST',
    szint: 'haladó',
    stp: true,
    // Véletlen adatok (gyakorló és vizsga mód) – lásd vlan-1.js és src/feladat/veletlen.js.
    valtozok: {
      VLAN1: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      VLAN2: { tipus: 'szam', alap: 20, min: 2, max: 250, kulonbozik: ['VLAN1'] },
      VLAN3: { tipus: 'szam', alap: 30, min: 2, max: 250, kulonbozik: ['VLAN1', 'VLAN2'] },
      VLAN4: { tipus: 'szam', alap: 40, min: 2, max: 250, kulonbozik: ['VLAN1', 'VLAN2', 'VLAN3'] },
      REGIO: { tipus: 'lista', alap: 'KAMPUSZ', lista: ['KAMPUSZ', 'ISKOLA', 'TELEPHELY', 'KOZPONT', 'LABOR'] },
      REV: { tipus: 'szam', alap: 3, min: 1, max: 9 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
      H3: { tipus: 'szam', alap: 13, min: 2, max: 250, kulonbozik: ['H1'] },
      H4: { tipus: 'szam', alap: 14, min: 2, max: 250, kulonbozik: ['H2'] },
    },
    leiras: [
      'Ugyanaz a háromszög, mint az előző feladatban: SW1, SW2 és SW3, négy VLAN-nal. A hálózatban még a gyári PVST+ fut, '
        + 'ami két gondot okoz: egy kábelkiesés után fél percig áll a forgalom, és minden VLAN-nak külön feszítőfája van, '
        + 'pedig a négy VLAN-nak két külön fa is elég volna.',
      'Először állítsd át a switcheket Rapid PVST+-ra, és próbáld ki, mennyivel gyorsabban áll helyre a hálózat egy '
        + 'kábelkiesés után. Utána térj át az MST-re (Multiple Spanning Tree): a VLAN-okat két példányba (instance) '
        + 'rendezed, és példányonként választasz gyökérhidat. Az MST csak akkor működik együtt, ha a három switch ugyanabban '
        + 'az MST-régióban van: ugyanaz a név, ugyanaz a revíziószám, ugyanaz a VLAN–példány leképezés.',
      'A switchek VLAN-jai, a trunkok és a PC-k portjai és IP-címei már be vannak állítva (lásd a címtervet), a PC-s portokon pedig a PortFast is (erről a következő feladatban lesz szó): '
        + 'enélkül a PC-s port egy átállás után még fél percig várna.',
    ],
    lepesek: [
      {
        cel: 'Nézd meg, milyen feszítőfa-protokoll fut most a switcheken.',
        parancsok: 'SW1: `show spanning-tree summary`',
        tippek: ['A kiírás első sora mondja meg a módot: „Switch is in pvst mode”.'],
      },
      {
        cel: 'Mindhárom switch használjon Rapid PVST+-t, és SW1 legyen az összes VLAN gyökérhídja.',
        parancsok: 'Mindhárom switchen: `spanning-tree mode rapid-pvst`; SW1: `spanning-tree vlan 1,{VLAN1},{VLAN2},{VLAN3},{VLAN4} root primary`',
        tippek: [
          'A mód globális beállítás: `spanning-tree mode …`.',
          'A `vlan` után vesszővel elválasztott lista is megadható.',
        ],
      },
      {
        cel: 'Próbáld ki a kiesést: kapcsold le SW1-en az SW3 felé vezető portot, és nézd meg, hogy a forgalom azonnal átáll a másik útra, majd kapcsold vissza.',
        parancsok: 'SW1: `interface gi0/2`, `shutdown`; PC1: `ping 192.168.{VLAN1}.{H3}`; SW1: `no shutdown`',
        tippek: [
          'Rapid PVST+-ban az alternatív port másodpercen belül gyökérportra vált; PVST+-ban ez 30–50 másodperc lett volna.',
          'A portot a vizsgálat végén kapcsold vissza, különben a hálózat csökkentett redundanciával marad.',
        ],
      },
      {
        cel: 'Állítsd át mindhárom switchet MST-re, azonos régióval: név {REGIO}, revízió {REV}; az 1. példány a(z) {VLAN1|es} és {VLAN2|es}, a 2. példány a(z) {VLAN3|es} és {VLAN4|es} VLAN-t kapja.',
        parancsok: 'Mindhárom switchen: `spanning-tree mode mst`, `spanning-tree mst configuration`, `name {REGIO}`, `revision {REV}`, '
          + '`instance 1 vlan {VLAN1},{VLAN2}`, `instance 2 vlan {VLAN3},{VLAN4}`',
        tippek: [
          'A régió három adatát (név, revízió, VLAN–példány leképezés) a switchek összevetik: ha bármelyik eltér, a switch külön régiónak számít.',
          'A leképezésből ki nem hagyott VLAN-ok a 0. példányban (IST) maradnak.',
        ],
      },
      {
        cel: 'Az 1. példány gyökere SW1, a 2. példányé SW2 legyen (a másik switch a másodlagos).',
        parancsok: 'SW1: `spanning-tree mst 1 root primary`, `spanning-tree mst 2 root secondary`; SW2: `spanning-tree mst 2 root primary`, `spanning-tree mst 1 root secondary`',
        tippek: ['MST-ben a gyökeret példányonként állítod, nem VLAN-onként: `spanning-tree mst <példány> root primary`.'],
      },
      {
        cel: 'Ellenőrizd a régió egyezését és a blokkolt portokat: a három switch ujjlenyomata azonos, és SW3 mindkét példányban más kábelt blokkol.',
        parancsok: 'SW3: `show spanning-tree mst configuration digest`, `show spanning-tree mst`',
        tippek: ['Az ujjlenyomat (digest) a VLAN–példány leképezésből számolódik; a név és a revízió külön számít.'],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW1',
        szoveg: 'Kezdjük SW1-gyel: kattints rá.',
        miert: 'SW1 lesz mindhárom VLAN gyökérhídja, a hálózat közepe.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Írd be: `enable`, majd `show spanning-tree summary`.',
        miert: 'A kiírás első sora: „Switch is in pvst mode” – ez a gyári PVST+ (802.1D). Alul VLAN-onként egy sor: négy VLAN, négy külön fa.',
        be: ['enable', 'show spanning-tree summary'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'spanning-tree', 'summary'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: '`configure terminal`, `spanning-tree mode rapid-pvst`, `spanning-tree vlan 1,{VLAN1},{VLAN2},{VLAN3},{VLAN4} root primary`.',
        miert: 'A Rapid PVST+ (802.1w) a javaslat–elfogadás (proposal/agreement) egyeztetéssel másodperceken belül átállítja a portokat, '
          + 'nem várja ki a 15–15 másodperces időzítőket. A „root primary” most egy listára vonatkozik: egy paranccsal öt VLAN.',
        be: ['configure terminal', 'spanning-tree mode rapid-pvst', 'spanning-tree vlan 1,{VLAN1},{VLAN2},{VLAN3},{VLAN4} root primary'],
        kesz: [
          { tipus: 'stp-mod', eszkoz: 'SW1', mod: 'rapid-pvst' },
          { tipus: 'stp-prioritas', eszkoz: 'SW1', vlan: '{VLAN1}', ertek: 24576 },
          { tipus: 'stp-prioritas', eszkoz: 'SW1', vlan: '{VLAN4}', ertek: 24576 },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `enable`, `configure terminal`, `spanning-tree mode rapid-pvst`.',
        miert: 'A módot minden switchen át kell állítani: a Rapid PVST+ visszafelé kompatibilis, a régi PVST+ switchekkel '
          + 'együtt is működik, de azon a kábelen csak a lassú átállással.',
        be: ['enable', 'configure terminal', 'spanning-tree mode rapid-pvst'],
        kesz: { tipus: 'stp-mod', eszkoz: 'SW2', mod: 'rapid-pvst' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on: `enable`, `configure terminal`, `spanning-tree mode rapid-pvst`.',
        miert: 'Most mindhárom switch Rapid PVST+-t használ, és SW1 a gyökér. Az SW2–SW3 kábelen SW3 a kijelölt oldal (kisebb a MAC-címe), '
          + 'ezért SW2 Gi0/2 portja lesz alternatív, blokkolt. Ezt a portot kell megvárni.',
        be: ['enable', 'configure terminal', 'spanning-tree mode rapid-pvst'],
        kesz: [
          { tipus: 'stp-mod', eszkoz: 'SW3', mod: 'rapid-pvst' },
          { tipus: 'stp-gyoker', eszkoz: 'SW1', vlan: '{VLAN1}' },
          { tipus: 'stp-szerep', eszkoz: 'SW2', port: 'GigabitEthernet0/2', vlan: '{VLAN1}', szerep: 'alternativ', allapot: 'blk' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Kiesés-próba: SW1-en `interface gi0/2`, `shutdown`, `end`.',
        miert: 'SW1 Gi0/2 az SW3-hoz vezető kábel; most „elvágjuk”. SW3 elveszíti a gyökérportját, de a Gi0/1 portja (SW2 felé) azonnal gyökérportra vált: '
          + 'a Rapid PVST+ a javaslat–elfogadás egyeztetéssel másodperceken belül átáll, nem várja ki az időzítőket.',
        be: ['interface gi0/2', 'shutdown', 'end'],
        kesz: [
          { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/1', vlan: '{VLAN1}', szerep: 'gyoker', allapot: 'fwd' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{VLAN1}.{H3}` (PC3).',
        miert: 'A ping átmegy az új útvonalon, SW1 → SW2 → SW3 kerülővel. Klasszikus PVST+-ban ez a kiesés után legalább 30 másodpercig nem működne.',
        be: ['ping 192.168.{VLAN1}.{H3}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Visszakapcsolás: `configure terminal`, `interface gi0/2`, `no shutdown`, `end`.',
        miert: 'A kábel visszatér, a fa az eredeti alakot veszi fel. Mindig kapcsold vissza, amit a vizsgálathoz lekapcsoltál.',
        be: ['configure terminal', 'interface gi0/2', 'no shutdown', 'end'],
        kesz: { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/2', vlan: '{VLAN1}', szerep: 'gyoker', allapot: 'fwd' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Áttérés MST-re: `configure terminal`, `spanning-tree mode mst`, `spanning-tree mst configuration`, `name {REGIO}`, `revision {REV}`, '
          + '`instance 1 vlan {VLAN1},{VLAN2}`, `instance 2 vlan {VLAN3},{VLAN4}`, `exit`.',
        miert: 'Az MST-régiót három adat azonosítja: név, revízió és a VLAN–példány leképezés. A switch ezekből ujjlenyomatot számol, és csak '
          + 'azonos ujjlenyomatú switchek alkotnak egy régiót. Az a VLAN, amit nem soroltál fel, a 0. példányba (IST) kerül.',
        be: ['configure terminal', 'spanning-tree mode mst', 'spanning-tree mst configuration', 'name {REGIO}', 'revision {REV}',
          'instance 1 vlan {VLAN1},{VLAN2}', 'instance 2 vlan {VLAN3},{VLAN4}', 'exit'],
        kesz: [
          { tipus: 'stp-mod', eszkoz: 'SW1', mod: 'mst' },
          { tipus: 'stp-regio', eszkoz: 'SW1', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}', '{VLAN2}'], 2: ['{VLAN3}', '{VLAN4}'] } },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n ugyanez: `enable`, `configure terminal`, `spanning-tree mode mst`, `spanning-tree mst configuration`, `name {REGIO}`, `revision {REV}`, '
          + '`instance 1 vlan {VLAN1},{VLAN2}`, `instance 2 vlan {VLAN3},{VLAN4}`, `exit`.',
        miert: 'Figyelj a névre: kis- és nagybetű számít, egy elírás külön régiót csinál a switchből, és a forgalom a régióhatáron csak az IST-példányban mehet.',
        be: ['enable', 'configure terminal', 'spanning-tree mode mst', 'spanning-tree mst configuration', 'name {REGIO}', 'revision {REV}',
          'instance 1 vlan {VLAN1},{VLAN2}', 'instance 2 vlan {VLAN3},{VLAN4}', 'exit'],
        kesz: [
          { tipus: 'stp-mod', eszkoz: 'SW2', mod: 'mst' },
          { tipus: 'stp-regio', eszkoz: 'SW2', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}', '{VLAN2}'], 2: ['{VLAN3}', '{VLAN4}'] }, egyezik: 'SW1' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on is: `enable`, `configure terminal`, `spanning-tree mode mst`, `spanning-tree mst configuration`, `name {REGIO}`, `revision {REV}`, '
          + '`instance 1 vlan {VLAN1},{VLAN2}`, `instance 2 vlan {VLAN3},{VLAN4}`, `exit`.',
        miert: 'Ha mindhárom kész, egy régióban vannak: a háromszögben már csak példányonként kell a gyökeret kijelölni.',
        be: ['enable', 'configure terminal', 'spanning-tree mode mst', 'spanning-tree mst configuration', 'name {REGIO}', 'revision {REV}',
          'instance 1 vlan {VLAN1},{VLAN2}', 'instance 2 vlan {VLAN3},{VLAN4}', 'exit'],
        kesz: [
          { tipus: 'stp-mod', eszkoz: 'SW3', mod: 'mst' },
          { tipus: 'stp-regio', eszkoz: 'SW3', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}', '{VLAN2}'], 2: ['{VLAN3}', '{VLAN4}'] }, egyezik: 'SW1' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `spanning-tree mst 1 root primary`, `spanning-tree mst 2 root secondary`.',
        miert: 'MST-ben a prioritás példányonként külön érték, a VLAN-ok a példányhoz tartoznak. Az 1. példány gyökere lesz SW1, a 2.-é tartalék.',
        be: ['spanning-tree mst 1 root primary', 'spanning-tree mst 2 root secondary'],
        kesz: [
          { tipus: 'stp-prioritas', eszkoz: 'SW1', mst: 1, ertek: 24576 },
          { tipus: 'stp-prioritas', eszkoz: 'SW1', mst: 2, ertek: 28672 },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n fordítva: `spanning-tree mst 2 root primary`, `spanning-tree mst 1 root secondary`.',
        miert: 'Így a két példány gyökere két külön switch, és SW3 két kábele felváltva dolgozik.',
        be: ['spanning-tree mst 2 root primary', 'spanning-tree mst 1 root secondary'],
        kesz: [
          { tipus: 'stp-prioritas', eszkoz: 'SW2', mst: 2, ertek: 24576 },
          { tipus: 'stp-prioritas', eszkoz: 'SW2', mst: 1, ertek: 28672 },
          { tipus: 'stp-gyoker', eszkoz: 'SW1', mst: 1 },
          { tipus: 'stp-gyoker', eszkoz: 'SW2', mst: 2 },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on: `end`, `show spanning-tree mst configuration digest`, majd `show spanning-tree mst`.',
        miert: 'A digest egyezik SW1-ével és SW2-ével – ettől számítanak egy régiónak. A második kiírásban az 1. példányban a Gi0/1, a 2. példányban a Gi0/2 port „Altn BLK”.',
        be: ['end', 'show spanning-tree mst configuration digest', 'show spanning-tree mst'],
        kesz: [
          { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/1', mst: 1, szerep: 'alternativ', allapot: 'blk' },
          { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/2', mst: 2, szerep: 'alternativ', allapot: 'blk' },
          { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'spanning-tree', 'mst'] },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'PC2',
        szoveg: 'PC2 parancssorában: `ping 192.168.{VLAN3}.{H4}` (PC4).',
        miert: 'A(z) {VLAN3|es} VLAN a 2. példányba tartozik, melynek gyökere SW2: a forgalom a SW1 → SW2 → SW3 úton megy.',
        be: ['ping 192.168.{VLAN3}.{H4}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a régió egyezését, a példányok gyökerét és a blokkolt portokat nézi, és pingekkel igazolja, hogy a hálózat működik.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{VLAN3}.{H2}', maszk: '255.255.255.0', vlan: '{VLAN3}', hova: 'SW1 Fa0/2' },
      { eszkoz: 'PC3', ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW3 Fa0/1' },
      { eszkoz: 'PC4', ip: '192.168.{VLAN3}.{H4}', maszk: '255.255.255.0', vlan: '{VLAN3}', hova: 'SW3 Fa0/2' },
    ],
    topologia: {
      meret: { szel: 1090, mag: 560 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', x: 30, y: 40 },
        { nev: 'SW2', tipus: 'switch', x: 760, y: 40 },
        { nev: 'SW3', tipus: 'switch', x: 395, y: 250 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 250 },
        { nev: 'PC2', tipus: 'pc', x: 200, y: 250 },
        { nev: 'PC3', tipus: 'pc', x: 395, y: 440 },
        { nev: 'PC4', tipus: 'pc', x: 565, y: 440 },
      ],
      kabelek: [
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
        ['SW3', 'FastEthernet0/1', 'PC3', 'FastEthernet0'],
        ['SW3', 'FastEthernet0/2', 'PC4', 'FastEthernet0'],
        ['SW1', 'GigabitEthernet0/1', 'SW2', 'GigabitEthernet0/1'],
        ['SW2', 'GigabitEthernet0/2', 'SW3', 'GigabitEthernet0/1'],
        ['SW3', 'GigabitEthernet0/2', 'SW1', 'GigabitEthernet0/2'],
      ],
    },
    kiindulo: {
      PC1: { ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0' },
      PC2: { ip: '192.168.{VLAN3}.{H2}', maszk: '255.255.255.0' },
      PC3: { ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0' },
      PC4: { ip: '192.168.{VLAN3}.{H4}', maszk: '255.255.255.0' },
      // A MAC-címek rögzítettek: SW3-é a legkisebb, SW2-é a második, SW1-é a legnagyobb.
      SW1: {
        mac: '020000000300', vtp: { mod: 'transparent' },
        stp: { portok: { 'FastEthernet0/1': { portfast: true }, 'FastEthernet0/2': { portfast: true } } },
        vlanok: { '{VLAN1}': 'V1', '{VLAN2}': 'V2', '{VLAN3}': 'V3', '{VLAN4}': 'V4' },
        portok: {
          'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' }, 'FastEthernet0/2': { mod: 'access', accessVlan: '{VLAN3}' },
          'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' },
        },
      },
      SW2: {
        mac: '020000000200', vtp: { mod: 'transparent' },
        vlanok: { '{VLAN1}': 'V1', '{VLAN2}': 'V2', '{VLAN3}': 'V3', '{VLAN4}': 'V4' },
        portok: { 'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' } },
      },
      SW3: {
        mac: '020000000100', vtp: { mod: 'transparent' },
        stp: { portok: { 'FastEthernet0/1': { portfast: true }, 'FastEthernet0/2': { portfast: true } } },
        vlanok: { '{VLAN1}': 'V1', '{VLAN2}': 'V2', '{VLAN3}': 'V3', '{VLAN4}': 'V4' },
        portok: {
          'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' }, 'FastEthernet0/2': { mod: 'access', accessVlan: '{VLAN3}' },
          'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' },
        },
      },
    },
    celok: [
      { tipus: 'stp-mod', eszkoz: 'SW1', mod: 'mst', szoveg: 'SW1: MST mód' },
      { tipus: 'stp-mod', eszkoz: 'SW2', mod: 'mst', szoveg: 'SW2: MST mód' },
      { tipus: 'stp-mod', eszkoz: 'SW3', mod: 'mst', szoveg: 'SW3: MST mód' },
      {
        tipus: 'stp-regio', eszkoz: 'SW1', nev: '{REGIO}', revizio: '{REV}', peldanyok: { 1: ['{VLAN1}', '{VLAN2}'], 2: ['{VLAN3}', '{VLAN4}'] },
        szoveg: 'SW1: MST-régió {REGIO}, revízió {REV}; 1. példány: {VLAN1|es} és {VLAN2|es} VLAN, 2. példány: {VLAN3|es} és {VLAN4|es} VLAN',
      },
      { tipus: 'stp-regio', eszkoz: 'SW2', egyezik: 'SW1', szoveg: 'SW2 ugyanabban az MST-régióban van, mint SW1 (név, revízió és leképezés azonos)' },
      { tipus: 'stp-regio', eszkoz: 'SW3', egyezik: 'SW1', szoveg: 'SW3 ugyanabban az MST-régióban van, mint SW1 (név, revízió és leképezés azonos)' },
      { tipus: 'stp-gyoker', eszkoz: 'SW1', mst: 1, szoveg: 'Az 1. példány gyökérhídja SW1 (a többi switch is így látja)' },
      { tipus: 'stp-gyoker', eszkoz: 'SW2', mst: 2, szoveg: 'A 2. példány gyökérhídja SW2 (a többi switch is így látja)' },
      { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/1', mst: 1, szerep: 'alternativ', allapot: 'blk', szoveg: 'SW3 Gi0/1 (SW2 felé): az 1. példányban blokkol (alternate)' },
      { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/2', mst: 2, szerep: 'alternativ', allapot: 'blk', szoveg: 'SW3 Gi0/2 (SW1 felé): a 2. példányban blokkol (alternate)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy (VLAN {VLAN1}, 1. példány)' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC4', vart: true, szoveg: 'Ping PC2 → PC4 megy (VLAN {VLAN3}, 2. példány)' },
      {
        tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/2', mst: 1, szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: SW3 Gi0/2 az 1. példányban továbbít (gyökérport) – mindkét kábel használatban van',
      },
      {
        tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/1', mst: 2, szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: SW3 Gi0/1 a 2. példányban továbbít (gyökérport)',
      },
    ],
    magyarazat: [
      {
        cim: 'Rapid PVST+: ugyanaz a fa, gyorsabban',
        szoveg: [
          'A Rapid PVST+ (IEEE 802.1w, RSTP) nem várja ki a klasszikus időzítőket. A portok szerepe: gyökérport, kijelölt port, '
            + 'alternatív port (előre kijelölt tartalék a gyökérporthoz) és tartalék (backup) port. Az állapotok közül csak három marad: '
            + 'discarding, learning, forwarding.',
          'A gyorsaság titka a javaslat–elfogadás egyeztetés: ha egy kijelölt port pont-pont kapcsolaton új linket lát, javaslatot (proposal) küld, '
            + 'a túloldali switch pedig szinkronba hozza a többi portját (a nem élportokat átmenetileg blokkolja), és elfogadja (agreement). '
            + 'Így a link másodperc törtrésze alatt továbbítani kezd, anélkül, hogy hurkot okozna.',
          'Ugyanúgy VLAN-onként külön fát épít, mint a PVST+, ezért a gyökeret itt is VLAN-onként állíthatod.',
        ],
      },
      {
        cim: 'MST: sok VLAN, kevés fa',
        szoveg: [
          'A PVST+ és a Rapid PVST+ minden VLAN-hoz külön példányt futtat, ami sok VLAN esetén sok BPDU-t és számítást jelent. Az MST (IEEE 802.1s) '
            + 'a VLAN-okat példányokba rendezi: egy példány egy feszítőfa, a hozzá rendelt VLAN-ok mind ezt követik. Ebben a feladatban 4 VLAN két példányon osztozik, '
            + 'ezért két fa van (plusz a 0. példány, az IST).',
          'Az MST az 5 helyett 3 példányt kezel, mégis ugyanúgy megoszthatja a terhelést: az 1. példányban SW1 a gyökér, a 2.-ban SW2, így SW3 két kábele felváltva dolgozik. '
            + 'A MST útköltségei alapból a „hosszú” módszer szerintiek: 1 Gbit/s = 20000.',
        ],
      },
      {
        cim: 'Az MST-régió: név, revízió, leképezés',
        szoveg: [
          'Az MST csak azonos régión belül osztja meg a példány-információt. A régió azonosítója három dolog: a név (kis- és nagybetű számít), a revíziószám és a '
            + 'VLAN–példány leképezés ujjlenyomata (digest, `show spanning-tree mst configuration digest`).',
          'Ha a három közül egy is eltér, a switch külön régióba kerül: a régióhatáron csak a közös feszítőfa (CST/IST) működik, '
            + 'és az MST-példányok nem hozzák össze a két oldalt. Ez a leggyakoribb MST-hiba: elírt név, vagy elfelejtett VLAN a leképezésből.',
        ],
      },
      {
        cim: 'A szimulátor egyszerűsítései',
        szoveg: [
          'Az időzítők egész másodpercekre kerekítettek, a BPDU-k üzenetkora (message age) nincs modellezve, a régióhatáron a példányok a CIST-et tükrözik, '
            + 'a PVST+/MST határon csak az 1-es VLAN forgalma szimulált. A topológiaváltozás (TC) a teljes MAC-táblát törli, nem csak az érintett VLAN-ét.',
        ],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'stp-2'; })[0];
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
      if (!s.hova) {
        var h = s.interfesz.replace(/^G(?=\d)/, 'GigabitEthernet').replace(/^S(?=\d)/, 'Serial').replace(/^Lo(?=\d)/, 'Loopback');
        return map[s.eszkoz] && map[s.eszkoz][h] ? Object.assign({}, s, { interfesz: map[s.eszkoz][h] }) : s;
      }
      var d = s.hova.split(' ');
      var hosszu = d[1].replace(/^Fa(?=\d)/, 'FastEthernet').replace(/^Gi(?=\d)/, 'GigabitEthernet');
      return map[d[0]] && map[d[0]][hosszu] ? Object.assign({}, s, { hova: d[0] + ' ' + map[d[0]][hosszu] })
        : Object.assign({}, s, { hova: s.hova.replace('Gi0/1', 'ge-0/0/23') }, s.interfesz === 'G0/0/0' ? { interfesz: 'ge-0/0/0' } : {});
    });
  }
  function kesz(map, tobbi) {
    demo.push({ hol: 'ellenorzes', szoveg: 'Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés valódi pingekkel vizsgálja a hálózatot.', kesz: { tipus: 'ellenorzes' } });
    var v = { lepesek: lepesek, bemutato: demo, topologia: topo(map) };
    if (f.cimterv) v.cimterv = cimterv(map);
    f.gyartok = Object.assign({}, f.gyartok, { juniper: Object.assign(v, tobbi) });
  }

  var PM = {};
  ['SW1', 'SW2', 'SW3'].forEach(function (s) {
    PM[s] = { 'FastEthernet0/1': 'ge-0/0/0', 'FastEthernet0/2': 'ge-0/0/1', 'GigabitEthernet0/1': 'ge-0/0/22', 'GigabitEthernet0/2': 'ge-0/0/23' };
  });
  var T1 = 'ge-0/0/22', T2 = 'ge-0/0/23';
  var VL = [1, 2, 3, 4].map(function (i) { return 'set vlans V' + i + ' vlan-id {VLAN' + i + '}'; });
  var TR = VL.slice();
  [T1, T2].forEach(function (p) {
    TR = TR.concat(trk(p, 'V1'), trk(p, 'V2').slice(1), trk(p, 'V3').slice(1), trk(p, 'V4').slice(1));
  });
  var AC = acc('ge-0/0/0', 'V1').concat(acc('ge-0/0/1', 'V3'), ['set protocols rstp interface ge-0/0/0 edge', 'set protocols rstp interface ge-0/0/1 edge']);
  var kiindulo = {
    PC1: f.kiindulo.PC1, PC2: f.kiindulo.PC2, PC3: f.kiindulo.PC3, PC4: f.kiindulo.PC4,
    SW1: { mac: f.kiindulo.SW1.mac, parancsok: TR.concat(AC) },
    SW2: { mac: f.kiindulo.SW2.mac, parancsok: TR },
    SW3: { mac: f.kiindulo.SW3.mac, parancsok: TR.concat(AC) },
  };
  var M = 'set protocols mstp ';
  function mstp(edge) {
    var ki = ['delete protocols rstp', M + 'configuration-name {REGIO}', M + 'revision-level {REV}',
      M + 'msti 1 vlan {VLAN1}', M + 'msti 1 vlan {VLAN2}', M + 'msti 2 vlan {VLAN3}', M + 'msti 2 vlan {VLAN4}'];
    if (edge) ki.push(M + 'interface ge-0/0/0 edge', M + 'interface ge-0/0/1 edge');
    return konf(ki);
  }
  var PEL = { 1: ['{VLAN1}', '{VLAN2}'], 2: ['{VLAN3}', '{VLAN4}'] };
  function Mo(e) { return { tipus: 'stp-mod', eszkoz: e, mod: 'mst' }; }
  function Re(e, egyezik) {
    var c = { tipus: 'stp-regio', eszkoz: e, nev: '{REGIO}', revizio: '{REV}', peldanyok: PEL };
    if (egyezik) c.egyezik = egyezik;
    return c;
  }
  function Pr(e, m, n) { return { tipus: 'stp-prioritas', eszkoz: e, mst: m, ertek: n }; }
  function Sz(e, p, m, szerep, allapot) { return { tipus: 'stp-szerep', eszkoz: e, port: p, mst: m, szerep: szerep, allapot: allapot }; }

  L('Nézd meg, milyen feszítőfa fut most, és ki a gyökérhíd.',
    'show spanning-tree bridge: az „Enabled protocol” sor mondja meg a változatot.',
    'A Junos gyárilag RSTP-t futtat: négy VLAN-nak egyetlen közös fája van, ezért az egyik kábel mindegyiknek csak tartalék.',
    [['SW1', ['show spanning-tree bridge'], P('SW1', 'show spanning-tree bridge')]]);

  L('SW1 legyen a gyökérhíd (prioritás 4k).', 'set protocols rstp bridge-priority …',
    'A gyökér az elosztó switch legyen, ne a legkisebb MAC-című hozzáférési switch.',
    [['SW1', konf(['set protocols rstp bridge-priority 4k']), [{ tipus: 'stp-prioritas', eszkoz: 'SW1', ertek: 4096 }, { tipus: 'stp-gyoker', eszkoz: 'SW1' }]]]);

  L('Kiesés-próba: tiltsd le SW1-en az SW3 felé vezető portot (ge-0/0/23), és pingeld PC1-ről PC3-at.',
    'set interfaces ge-0/0/23 disable, commit; utána ping a PC-ről.',
    'Az RSTP a javaslat–elfogadás egyeztetéssel másodperceken belül átáll az SW2-n átvezető útra.',
    [['SW1', konf(['set interfaces ge-0/0/23 disable']), Sz('SW3', T1, undefined, 'gyoker', 'fwd')],
      ['PC1', ['ping 192.168.{VLAN1}.{H3}'], P('PC1', 'ping')]]);

  L('Kapcsold vissza SW1 letiltott portját.', 'delete interfaces ge-0/0/23 disable, commit.',
    'Amit a próbához lekapcsoltál, mindig kapcsold vissza.',
    [['SW1', konf(['delete interfaces ge-0/0/23 disable']), Sz('SW3', T2, undefined, 'gyoker', 'fwd')]]);

  L('Állítsd át mindhárom switchet MSTP-re azonos régióval: név {REGIO}, revízió {REV}; 1. példány: {VLAN1|es} és {VLAN2|es}, 2. példány: {VLAN3|es} és {VLAN4|es} VLAN. SW1-en és SW3-on a PC-portok legyenek edge portok.',
    'Töröld az rstp-t, majd protocols mstp: configuration-name, revision-level, msti … vlan …; a portoknál interface … edge.',
    'A régiót a név, a revízió és a VLAN–példány leképezés azonosítja: mindháromnak egyeznie kell. A Junos az MSTP-t és az RSTP-t nem futtatja egyszerre.',
    [['SW1', mstp(true), [Mo('SW1'), Re('SW1')]], ['SW2', mstp(false), [Mo('SW2'), Re('SW2', 'SW1')]], ['SW3', mstp(true), [Mo('SW3'), Re('SW3', 'SW1')]]]);

  L('Az 1. példány gyökere SW1, a 2. példányé SW2 legyen (24k), a másik switch a tartalék (28k).',
    'set protocols mstp msti … bridge-priority …',
    'MSTP-ben a gyökeret példányonként állítod, nem VLAN-onként.',
    [['SW1', konf([M + 'msti 1 bridge-priority 24k', M + 'msti 2 bridge-priority 28k']), [Pr('SW1', 1, 24576), Pr('SW1', 2, 28672)]],
      ['SW2', konf([M + 'msti 2 bridge-priority 24k', M + 'msti 1 bridge-priority 28k']),
        [Pr('SW2', 2, 24576), Pr('SW2', 1, 28672), { tipus: 'stp-gyoker', eszkoz: 'SW1', mst: 1 }, { tipus: 'stp-gyoker', eszkoz: 'SW2', mst: 2 }]]]);

  L('Ellenőrizd a régiót és a blokkolt portokat: SW3 a két példányban más kábelt blokkol.',
    'show spanning-tree mstp configuration és show spanning-tree interface.',
    'A „Configuration digest” mindhárom switchen azonos. Az 1. példányban a ge-0/0/22, a 2. példányban a ge-0/0/23 port ALT.',
    [['SW3', ['show spanning-tree mstp configuration', 'show spanning-tree interface'],
      [Sz('SW3', T1, 1, 'alternativ', 'blk'), Sz('SW3', T2, 2, 'alternativ', 'blk'), P('SW3', 'show spanning-tree interface')]]]);

  L('PC2 érje el PC4-et.', 'Ha az első ping elvész, próbáld újra.', 'A(z) {VLAN3|es} VLAN a 2. példányban van, amelynek gyökere SW2.',
    [['PC2', ['ping 192.168.{VLAN3}.{H4}'], P('PC2', 'ping')]]);

  var celok = f.celok.map(function (c) {
    var x = Object.assign({}, c);
    if (x.port) x.port = x.port === 'GigabitEthernet0/1' ? T1 : T2;
    if (x.tipus === 'stp-mod') x.szoveg = x.eszkoz + ': MSTP fut';
    if (x.szoveg) x.szoveg = x.szoveg.replace('Gi0/1', T1).replace('Gi0/2', T2);
    return x;
  });
  kesz(PM, {
    kiindulo: kiindulo,
    celok: celok,
    cim: 'RSTP és MSTP',
    leiras: [
      'Ugyanaz a háromszög, mint az előző feladatban: SW1, SW2 és SW3, négy VLAN-nal. A Junos gyárilag RSTP-t futtat: gyorsan átáll, de a négy VLAN-nak egyetlen közös fája van, így az egyik kábel mindig kihasználatlan.',
      'Először próbáld ki az RSTP átállását, utána térj át az MSTP-re: a VLAN-okat két példányba rendezed, és példányonként választasz gyökérhidat. Ehhez a három switchnek egy MST-régióban kell lennie.',
      'A VLAN-ok, a trunkok és a PC-k portjai és IP-címei már be vannak állítva (lásd a címtervet).',
    ],
    magyarazat: [
      { cim: 'RSTP', szoveg: ['A 802.1w a javaslat–elfogadás egyeztetéssel másodpercek alatt átállítja a portokat. A végponti (edge) port azonnal továbbít.'] },
      { cim: 'MSTP', szoveg: ['Néhány feszítőfa-példány, mindegyikhez több VLAN. A fel nem sorolt VLAN-ok a 0. példányban (IST) vannak. Példányonként más lehet a gyökér, így mindkét kábel dolgozik.'] },
      { cim: 'MST-régió', szoveg: ['Azonos név, revízió és VLAN–példány leképezés kell. A switch ebből ujjlenyomatot (digest) számol; eltérés esetén külön régiónak számít.'] },
    ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
