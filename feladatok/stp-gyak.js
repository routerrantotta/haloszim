/*
 * Haloszim feladat: STP – összefoglaló gyakorlás (stp-gyak), Cisco és MikroTik változattal
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 * A feszítőfa (STP) ebben a feladatban szimulált: stp: true (lásd src/mag/stp.js).
 *
 * A weboldal STP-leckéinek (elmélet 1–3, Cisco 1–3, MikroTik 1) anyagát kéri számon egyetlen
 * négyswitches hálózaton: jóslás (gyökérhíd, gyökérport, blokkolt portok száma), gyors mód,
 * gyökérhíd, költség, PortFast / edge + BPDU Guard, kiesés-próba. A szövegüket nem használja.
 *
 * Topológia (mindkét gyártónál ugyanaz):
 *   DSW1 ══ gerinc ══ DSW2          DSW1–ASW1, DSW1–ASW2, DSW2–ASW1, DSW2–ASW2, DSW1–DSW2
 *     │  ╲        ╱  │              5 kábel, 4 switch → 5 − 4 + 1 = 2 blokkolt port
 *   ASW1           ASW2
 *    PC1            PC2
 * A MAC-címek rögzítettek: ASW2-é a legkisebb, ezért gyárilag EGY HOZZÁFÉRÉSI switch a gyökér,
 * és a DSW1–DSW2 gerinc blokkol – ezt kell a tanulónak megjósolnia és kijavítania.
 */
(function (g) {
  // Közös rajz: a port nevei gyártónként mások.
  function topologia(p) {
    return {
      meret: { szel: 1090, mag: 560 },
      eszkozok: [
        { nev: 'DSW1', tipus: 'switch', x: 30, y: 40 },
        { nev: 'DSW2', tipus: 'switch', x: 748, y: 40 },
        { nev: 'ASW1', tipus: 'switch', x: 30, y: 270 },
        { nev: 'ASW2', tipus: 'switch', x: 748, y: 270 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 430 },
        { nev: 'PC2', tipus: 'pc', x: 748, y: 430 },
      ],
      kabelek: [
        ['ASW1', p.pc, 'PC1', 'FastEthernet0'],
        ['ASW2', p.pc, 'PC2', 'FastEthernet0'],
        ['DSW1', p.gerinc, 'DSW2', p.gerinc],
        ['DSW1', p.le1, 'ASW1', p.fel1],
        ['DSW1', p.le2, 'ASW2', p.fel1],
        ['DSW2', p.le1, 'ASW1', p.fel2],
        ['DSW2', p.le2, 'ASW2', p.fel2],
      ],
    };
  }

  const CISCO = { pc: 'FastEthernet0/1', gerinc: 'GigabitEthernet0/1', le1: 'FastEthernet0/23', le2: 'FastEthernet0/24', fel1: 'FastEthernet0/23', fel2: 'FastEthernet0/24' };
  const MT = { pc: 'ether1', gerinc: 'sfp-sfpplus1', le1: 'ether23', le2: 'ether24', fel1: 'ether23', fel2: 'ether24' };

  // A MAC-címek: DSW1 …0400, DSW2 …0300, ASW1 …0200, ASW2 …0100 (a legkisebb nyer).
  const MAC = { DSW1: '020000000400', DSW2: '020000000300', ASW1: '020000000200', ASW2: '020000000100' };

  // A magyarázat közös része (mindkét gyártónál).
  const KOZOS_MAGYARAZAT = [
    {
      cim: 'Klasszikus és gyors feszítőfa, élportok',
      szoveg: [
        'A klasszikus STP (802.1D; Ciscón a PVST+, MikroTiken a protocol-mode=stp) egy új vagy átálló portot blocking → listening → learning → forwarding úton visz végig: '
          + 'ez az időzítőkkel együtt 30–50 másodperc, ennyi ideig áll a forgalom. A gyors változat (RSTP, 802.1w; Ciscón a Rapid PVST+, MikroTiken az rstp) '
          + 'a szomszédok kézfogásával (proposal–agreement) másodpercek alatt átáll, és az alternatív port azonnal átveszi a kiesett gyökérport helyét.',
        'A végponti portnak nem kell kivárnia az átállást, hiszen mögötte nem lehet hurok: ezt mondja ki a PortFast (Cisco) vagy az edge=yes (MikroTik). '
          + 'Az élportra nem szabad BPDU-nak érkeznie – ha mégis jön, valaki switchet vagy hurkot kötött oda, és a BPDU Guard letiltja a portot.',
      ],
    },
    {
      cim: 'Cisco és MikroTik egymás mellett',
      szoveg: [[
        'Mód: Ciscón `spanning-tree mode rapid-pvst` (globálisan); MikroTiken `/interface bridge set bridge protocol-mode=rstp` (a bridge tulajdonsága).',
        'Példány: a Cisco PVST+ VLAN-onként külön fát épít (a prioritás is VLAN-onként állítható); a MikroTik rstp egyetlen fát épít a bridge-re.',
        'Gyökérhíd: Ciscón `spanning-tree vlan N root primary | secondary` vagy `priority`; MikroTiken `priority=0x1000` (hexában, 0x1000 = 4096 többszöröse).',
        'Költség: Ciscón `spanning-tree cost N` az interfészen (gyári: FastEthernet 19, GigabitEthernet 4); MikroTiken a bridge-porton `path-cost=N` (a szimulátorban gyárilag 10).',
        'Élport és védelem: Ciscón `spanning-tree portfast` + `spanning-tree bpduguard enable`; MikroTiken `edge=yes bpdu-guard=yes` a bridge-porton.',
        'Ellenőrzés: Ciscón `show spanning-tree vlan N`, `show spanning-tree blockedports`; MikroTiken `/interface bridge monitor bridge once` és `/interface bridge port monitor X once`.',
      ]],
    },
    {
      cim: 'Ellenőrző kérdések és a szimulátor egyszerűsítései',
      szoveg: [[
        'Ha egy hatodik kábelt is bekötnél (ASW1–ASW2), hány port blokkolna? (6 − 4 + 1 = 3.)',
        'Miért rossz, ha egy hozzáférési switch a gyökérhíd? (A forgalom rajta át kerül, a gerinc kihasználatlan, és a gyökér a leggyengébb eszközön van.)',
        'Melyik portnak nincs soha blokkolt párja? (A gyökérhíd portjai mind kijelöltek.)',
        'Mit csinál a BPDU Guard, ha egy PortFast/edge portra switchet kötnek? (Letiltja a portot.)',
      ], 'A szimulátor egyszerűsítései: az időzítők egész másodpercekre kerekítettek, a topológiaváltozás (TC) a teljes MAC-táblát törli, a MikroTik bridge-portok '
        + 'gyári path-cost értéke 10 (a valódi RouterOS 7 a sebességhez is igazíthatja), és a MikroTiken bridge-enként egy feszítőfa fut. A kimenetek formája a valódit követi, '
        + 'de nem minden mezőjét tartalmazza.'],
    },
  ];

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'stp-gyak',
    tipus: 'STP – összefoglaló gyakorlás',
    cim: 'Feszítőfa a gyakorlatban: jóslás, gyökérhíd, költség, védelem',
    szint: 'haladó',
    stp: true,
    // Véletlen adatok (gyakorló és vizsga mód) – lásd vlan-1.js és src/feladat/veletlen.js.
    valtozok: {
      V: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      K: { tipus: 'lista', alap: 50, lista: [30, 50, 100, 200] },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
    },
    leiras: [
      'Egy kis telephely hálózata: két elosztó switch (DSW1, DSW2) és két hozzáférési switch (ASW1, ASW2). Mindkét hozzáférési switch be van kötve mindkét elosztóba, '
        + 'a két elosztót gigabites gerinckábel köti össze. Öt kábel, négy switch: a hurkokat a feszítőfa (STP) bontja.',
      'Ez az összefoglaló gyakorlás a weboldal STP-leckéinek anyagát kéri számon egyetlen hálózaton: előbb megjósolod, ki lesz a gyökérhíd és hol blokkol a fa, '
        + 'aztán gyors (Rapid PVST+) módra váltasz, kijelölöd a gyökérhidat, költséggel tereled a forgalmat, megvéded a végponti portokat, és kipróbálod, mi történik, ha kiesik egy kábel.',
      'A(z) {V|es} VLAN, a trunkok és a PC-k IP-címe már be van állítva (lásd a címtervet). A switchek gyári feszítőfa-beállítással (PVST+) futnak.',
    ],
    lepesek: [
      {
        cel: 'Mielőtt bármit állítanál, jósold meg: ki lesz a gyökérhíd (minden prioritás gyári), melyik port lesz ASW1 gyökérportja, és hány port blokkol az egész hálózatban? Aztán nézd meg a switcheken, igazad volt-e.',
        parancsok: 'ASW1: `show spanning-tree vlan {V}`; DSW1: `show spanning-tree blockedports`',
        tippek: [
          'Egyforma prioritásnál a legkisebb MAC-cím nyer. A switch saját MAC-címét a `show spanning-tree` „Bridge ID – Address” sora mutatja.',
          'Számlálási szabály: blokkolt portok száma = kábelek száma − switchek száma + 1 (itt 5 − 4 + 1 = 2).',
          'A gyökérport a gyökérhez legolcsóbban vezető port (FastEthernet: 19, GigabitEthernet: 4). Egyenlő költségnél a kisebb azonosítójú szomszéd nyer.',
        ],
      },
      {
        cel: 'Minden switchen fusson a gyors feszítőfa (Rapid PVST+), hogy egy kábel kiesésekor ne fél percig álljon a hálózat.',
        parancsok: 'mind a négy switchen: `configure terminal`, `spanning-tree mode rapid-pvst`',
        tippek: [
          'A gyári mód a PVST+ (klasszikus 802.1D, VLAN-onként); a Rapid PVST+ ennek gyors (802.1w, RSTP) változata.',
          'A `show spanning-tree summary` első sora mutatja, melyik mód fut.',
        ],
      },
      {
        cel: 'DSW1 legyen a(z) {V|es} VLAN gyökérhídja, DSW2 a tartalék (másodlagos) gyökérhíd – a switch beépített elsődleges és másodlagos gyökér-beállításával.',
        parancsok: 'DSW1: `spanning-tree vlan {V} root primary`; DSW2: `spanning-tree vlan {V} root secondary`',
        tippek: [
          'A root primary 24576-os prioritást állít be (vagy annyit, amennyivel a mostani gyökérnél jobb lesz), a root secondary 28672-t.',
          'A gyökérhíd az elosztó rétegbe való: oda fut minden kábel, onnan mindenkinek rövid az útja.',
        ],
      },
      {
        cel: 'ASW2 forgalma DSW2-n át menjen: tedd drágábbá ({K}) ASW2 DSW1 felé néző portját, így az legyen a blokkolt tartalék.',
        parancsok: 'ASW2: `interface fa0/23`, `spanning-tree cost {K}`',
        tippek: [
          'ASW2 kétféleképpen érheti el DSW1-et: közvetlenül (19), vagy DSW2-n át (19 + 4 = 23). Ha a közvetlen port költsége 23 fölé kerül, a kerülő út nyer.',
          'A `show spanning-tree vlan {V}` „Cost” oszlopában látszik a port új költsége.',
        ],
      },
      {
        cel: 'A PC-k portjain (ASW1 és ASW2 Fa0/1) legyen PortFast és BPDU Guard.',
        parancsok: 'ASW1 és ASW2: `interface fa0/1`, `spanning-tree portfast`, `spanning-tree bpduguard enable`',
        tippek: [
          'A PortFast port azonnal továbbít (élport), a BPDU Guard letiltja (err-disabled), ha switch kerül rá.',
          'Csak végponti (access) portra tedd, trunkra soha.',
        ],
      },
      {
        cel: 'Próbáld ki a kiesést: kapcsold le DSW1 ASW1 felé néző portját, nézd meg, hogy PC1 így is eléri PC2-t, aztán kapcsold vissza a portot.',
        parancsok: 'DSW1: `interface fa0/23`, `shutdown`; PC1: `ping 192.168.{V}.{H2}`; DSW1: `no shutdown`',
        tippek: [
          'ASW1 alternatív portja (Fa0/24) azonnal gyökérport lesz – Rapid PVST+-ban ez másodpercek kérdése.',
          'A próba után a portot kapcsold vissza, különben az ellenőrzés hibát jelez.',
        ],
      },
      {
        cel: 'Végül számold meg újra a blokkolt portokat: egyezik a számlálási szabállyal?',
        parancsok: 'ASW1 és ASW2: `show spanning-tree blockedports`',
        tippek: [
          'A(z) {V|es} VLAN-ban ASW1-en a Fa0/24, ASW2-n (a költség miatt) a Fa0/23 blokkol: összesen 2, ahogy a szabály mondja.',
          'A lista VLAN-onként sorol: a VLAN 1-nek saját fája van, abban (ha nem állítottad) még ASW2 a gyökér, ezért ott más port blokkol.',
          'A gyökérhídnak minden portja kijelölt: ott soha nincs blokkolt port.',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'ASW1',
        szoveg: 'Kezdjük ASW1-gyel: kattints rá.',
        miert: 'Mielőtt bármit átállítanánk, megnézzük, milyen fát épített magától a négy switch. Először tippelj: minden prioritás gyári (32768), tehát a legkisebb MAC-cím dönt.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'ASW1' },
      },
      {
        hol: 'terminal', eszkoz: 'ASW1',
        szoveg: 'Írd be: `enable`, majd `show spanning-tree vlan {V}`.',
        miert: 'A „Root ID” a gyökérhíd: ASW2 – egy hozzáférési switch, mert neki a legkisebb a MAC-címe. ASW1 mindkét úton 38-as költséggel éri el (19 + 19), '
          + 'döntetlennél a kisebb azonosítójú szomszéd nyer: DSW2, ezért a Fa0/24 a gyökérport (Root FWD), a Fa0/23 alternatív (Altn BLK).',
        be: ['enable', 'show spanning-tree vlan {V}'],
        kesz: { tipus: 'parancs', eszkoz: 'ASW1', szavak: ['show', 'spanning-tree', 'vlan'] },
      },
      {
        hol: 'terminal', eszkoz: 'DSW1',
        szoveg: 'DSW1-en: `enable`, `show spanning-tree blockedports`.',
        miert: 'DSW1-en a Gi0/1 blokkol – a gigabites gerinc! DSW1 közvetlenül 19-es költséggel éri el a gyökeret, a gerincen át 23 lenne; a gerinc másik végén DSW2 ugyanúgy 19, '
          + 'és a kisebb azonosítójú DSW2 kapja a kijelölt szerepet. Az egész hálózatban két blokkolt port van (ASW1 Fa0/23 és DSW1 Gi0/1): épp 5 − 4 + 1. A fa működik, csak rossz helyen van a gyökere. '
          + 'Figyelj: a lista VLAN-onként sorol (PVST+-ban minden VLAN-nak saját fája van), ezért itt a Gi0/1 kétszer szerepel – a VLAN 1-ben és a(z) {V|es} VLAN-ban –, és az összesítő sor is így számol.',
        be: ['enable', 'show spanning-tree blockedports'],
        kesz: { tipus: 'parancs', eszkoz: 'DSW1', szavak: ['show', 'spanning-tree', 'blockedports'] },
      },
      {
        hol: 'terminal', eszkoz: 'DSW1',
        szoveg: 'Váltsunk gyors feszítőfára. DSW1-en: `configure terminal`, `spanning-tree mode rapid-pvst`, `end`.',
        miert: 'A Rapid PVST+ a klasszikus fél perc helyett másodpercek alatt áll át. A régi módú szomszédokkal is együttműködik, de a gyorsasághoz mindenkin ez kell.',
        be: ['configure terminal', 'spanning-tree mode rapid-pvst', 'end'],
        kesz: { tipus: 'stp-mod', eszkoz: 'DSW1', mod: 'rapid-pvst' },
      },
      {
        hol: 'terminal', eszkoz: 'DSW2',
        szoveg: 'DSW2-n: `enable`, `configure terminal`, `spanning-tree mode rapid-pvst`, `end`.',
        miert: 'Ugyanaz a globális parancs. A mód a switch egészére vonatkozik, nem portonként állítjuk.',
        be: ['enable', 'configure terminal', 'spanning-tree mode rapid-pvst', 'end'],
        kesz: { tipus: 'stp-mod', eszkoz: 'DSW2', mod: 'rapid-pvst' },
      },
      {
        hol: 'terminal', eszkoz: 'ASW1',
        szoveg: 'ASW1-en: `configure terminal`, `spanning-tree mode rapid-pvst`, `end`.',
        miert: 'A hozzáférési switcheken is: az alternatív port gyors átvétele épp itt számít.',
        be: ['configure terminal', 'spanning-tree mode rapid-pvst', 'end'],
        kesz: { tipus: 'stp-mod', eszkoz: 'ASW1', mod: 'rapid-pvst' },
      },
      {
        hol: 'terminal', eszkoz: 'ASW2',
        szoveg: 'ASW2-n: `enable`, `configure terminal`, `spanning-tree mode rapid-pvst`, `end`.',
        miert: 'Most mind a négy switch Rapid PVST+-t futtat. A fa alakja nem változott, csak a sebessége.',
        be: ['enable', 'configure terminal', 'spanning-tree mode rapid-pvst', 'end'],
        kesz: { tipus: 'stp-mod', eszkoz: 'ASW2', mod: 'rapid-pvst' },
      },
      {
        hol: 'terminal', eszkoz: 'DSW1',
        szoveg: 'DSW1 legyen a gyökér: `configure terminal`, `spanning-tree vlan {V} root primary`, `end`.',
        miert: 'A root primary megnézi a jelenlegi gyökeret (ASW2, 32768), és DSW1-nek 24576-os prioritást ad: ez kisebb, tehát jobb. A gyökér szerepe átkerül, a fa újraépül.',
        be: ['configure terminal', 'spanning-tree vlan {V} root primary', 'end'],
        kesz: { tipus: 'stp-gyoker', eszkoz: 'DSW1', vlan: '{V}' },
      },
      {
        hol: 'terminal', eszkoz: 'DSW2',
        szoveg: 'DSW2 a tartalék gyökér: `configure terminal`, `spanning-tree vlan {V} root secondary`, `end`.',
        miert: 'A 28672-es prioritás rosszabb DSW1-nél, de jobb a hozzáférési switcheknél (32768). Ha DSW1 kiesik, DSW2 veszi át a gyökér szerepét – nem egy hozzáférési switch.',
        be: ['configure terminal', 'spanning-tree vlan {V} root secondary', 'end'],
        kesz: { tipus: 'stp-prioritas', eszkoz: 'DSW2', vlan: '{V}', ertek: 28672 },
      },
      {
        hol: 'terminal', eszkoz: 'ASW1',
        szoveg: 'Nézd meg újra ASW1-en: `show spanning-tree vlan {V}`.',
        miert: 'A gyökér most DSW1. ASW1 gyökérportja a Fa0/23 (közvetlenül 19), a Fa0/24 alternatív (DSW2-n át 4 + 19 = 23 lenne). A gerinc (Gi0/1) már mindkét végén továbbít.',
        be: ['show spanning-tree vlan {V}'],
        kesz: { tipus: 'parancs', eszkoz: 'ASW1', szavak: ['show', 'spanning-tree', 'vlan'] },
      },
      {
        hol: 'terminal', eszkoz: 'ASW2',
        szoveg: 'ASW2-n: `configure terminal`, `interface fa0/23`, `spanning-tree cost {K}`, `end`.',
        miert: 'ASW2 közvetlen útja DSW1-hez most {K} költségű, a DSW2-n át vezető út csak 19 + 4 = 23. Ezért a Fa0/24 lesz a gyökérport, a Fa0/23 pedig az alternatív, blokkolt tartalék: '
          + 'ASW2 forgalma DSW2-n és a gerincen át megy. Így lehet a terhelést elosztani a két elosztó között.',
        be: ['configure terminal', 'interface fa0/23', 'spanning-tree cost {K}', 'end'],
        kesz: [
          { tipus: 'stp-koltseg', eszkoz: 'ASW2', port: 'FastEthernet0/23', vlan: '{V}', ertek: '{K}' },
          { tipus: 'stp-szerep', eszkoz: 'ASW2', port: 'FastEthernet0/24', vlan: '{V}', szerep: 'gyoker', allapot: 'fwd' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'ASW1',
        szoveg: 'ASW1-en a PC-s port: `configure terminal`, `interface fa0/1`, `spanning-tree portfast`, `spanning-tree bpduguard enable`, `end`.',
        miert: 'A PortFast élporttá teszi a portot: a PC azonnal kap linket, nem vár az átállásra. A BPDU Guard letiltja a portot, ha valaki switchet köt a PC helyére.',
        be: ['configure terminal', 'interface fa0/1', 'spanning-tree portfast', 'spanning-tree bpduguard enable', 'end'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'ASW1', port: 'FastEthernet0/1' },
          { tipus: 'stp-guard', eszkoz: 'ASW1', port: 'FastEthernet0/1', vedelem: 'bpduguard' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'ASW2',
        szoveg: 'ASW2-n ugyanez: `configure terminal`, `interface fa0/1`, `spanning-tree portfast`, `spanning-tree bpduguard enable`, `end`.',
        miert: 'Minden végponti porton kell. (Globálisan is bekapcsolható: `spanning-tree portfast default` és `spanning-tree portfast bpduguard default`.)',
        be: ['configure terminal', 'interface fa0/1', 'spanning-tree portfast', 'spanning-tree bpduguard enable', 'end'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'ASW2', port: 'FastEthernet0/1' },
          { tipus: 'stp-guard', eszkoz: 'ASW2', port: 'FastEthernet0/1', vedelem: 'bpduguard' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'DSW1',
        szoveg: 'Kiesés-próba: DSW1-en `configure terminal`, `interface fa0/23`, `shutdown`, `end`.',
        miert: 'ASW1 elveszíti a gyökérportját. Az alternatív Fa0/24 azonnal átveszi: a forgalom DSW2-n és a gerincen át megy tovább.',
        be: ['configure terminal', 'interface fa0/23', 'shutdown', 'end'],
        kesz: { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'FastEthernet0/24', vlan: '{V}', szerep: 'gyoker', allapot: 'fwd' },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
        miert: 'A ping a kerülő úton megy: ASW1 → DSW2 → ASW2. Klasszikus PVST+-szal itt fél percig nem lenne kapcsolat.',
        be: ['ping 192.168.{V}.{H2}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'DSW1',
        szoveg: 'Visszakapcsolás: `configure terminal`, `interface fa0/23`, `no shutdown`, `end`.',
        miert: 'A kábel visszatér, ASW1 Fa0/23 újra gyökérport lesz. Mindig kapcsold vissza, amit a próbához lekapcsoltál.',
        be: ['configure terminal', 'interface fa0/23', 'no shutdown', 'end'],
        kesz: { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'FastEthernet0/23', vlan: '{V}', szerep: 'gyoker', allapot: 'fwd' },
      },
      {
        hol: 'terminal', eszkoz: 'ASW1',
        szoveg: 'A végső számolás: ASW1-en `show spanning-tree blockedports`.',
        miert: 'A(z) {V|es} VLAN-ban ASW1-en a Fa0/24 blokkol, ASW2-n (a költség miatt) a Fa0/23 – összesen 2, ahogy a szabály mondja; a gyökérhídon (DSW1) nincs blokkolt port. '
          + 'A VLAN0001 sorában más port áll: az 1-es VLAN-nak továbbra is ASW2 a gyökere, mert a root primary-t csak a(z) {V|es} VLAN-ra adtuk ki. PVST+-ban minden VLAN-t külön kell beállítani '
          + '(pl. `spanning-tree vlan 1,{V} root primary`).',
        be: ['show spanning-tree blockedports'],
        kesz: { tipus: 'parancs', eszkoz: 'ASW1', szavak: ['show', 'spanning-tree', 'blockedports'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a módot, a gyökérhidat, a portok szerepét, a költséget és a védelmeket nézi, és pingekkel igazolja, hogy a hálózat működik.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', vlan: '{V}', hova: 'ASW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', vlan: '{V}', hova: 'ASW2 Fa0/1' },
    ],
    topologia: topologia(CISCO),
    kiindulo: (function () {
      const k = {
        PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
        PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
      };
      const trunk = { mod: 'trunk' };
      k.DSW1 = { mac: MAC.DSW1, vtp: { mod: 'transparent' }, vlanok: { '{V}': 'ADAT' }, portok: { 'GigabitEthernet0/1': trunk, 'FastEthernet0/23': trunk, 'FastEthernet0/24': trunk } };
      k.DSW2 = { mac: MAC.DSW2, vtp: { mod: 'transparent' }, vlanok: { '{V}': 'ADAT' }, portok: { 'GigabitEthernet0/1': trunk, 'FastEthernet0/23': trunk, 'FastEthernet0/24': trunk } };
      for (const n of ['ASW1', 'ASW2']) {
        k[n] = {
          mac: MAC[n], vtp: { mod: 'transparent' }, vlanok: { '{V}': 'ADAT' },
          portok: { 'FastEthernet0/1': { mod: 'access', accessVlan: '{V}' }, 'FastEthernet0/23': trunk, 'FastEthernet0/24': trunk },
        };
      }
      return k;
    }()),
    celok: [
      { tipus: 'stp-mod', eszkoz: 'DSW1', mod: 'rapid-pvst', szoveg: 'DSW1: Rapid PVST+' },
      { tipus: 'stp-mod', eszkoz: 'DSW2', mod: 'rapid-pvst', szoveg: 'DSW2: Rapid PVST+' },
      { tipus: 'stp-mod', eszkoz: 'ASW1', mod: 'rapid-pvst', szoveg: 'ASW1: Rapid PVST+' },
      { tipus: 'stp-mod', eszkoz: 'ASW2', mod: 'rapid-pvst', szoveg: 'ASW2: Rapid PVST+' },
      { tipus: 'stp-prioritas', eszkoz: 'DSW1', vlan: '{V}', ertek: 24576, szoveg: 'DSW1: elsődleges gyökér a(z) {V|es} VLAN-ban (prioritás 24576)' },
      { tipus: 'stp-prioritas', eszkoz: 'DSW2', vlan: '{V}', ertek: 28672, szoveg: 'DSW2: másodlagos gyökér a(z) {V|es} VLAN-ban (prioritás 28672)' },
      { tipus: 'stp-gyoker', eszkoz: 'DSW1', vlan: '{V}', szoveg: 'DSW1 a(z) {V|es} VLAN gyökérhídja (a többi switch is így látja)' },
      { tipus: 'stp-szerep', eszkoz: 'DSW2', port: 'GigabitEthernet0/1', vlan: '{V}', szerep: 'gyoker', allapot: 'fwd', szoveg: 'A gerinc továbbít: DSW2 Gi0/1 gyökérport' },
      { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'FastEthernet0/24', vlan: '{V}', szerep: 'alternativ', allapot: 'blk', szoveg: 'ASW1 Fa0/24 (DSW2 felé): alternatív port, blokkol' },
      { tipus: 'stp-koltseg', eszkoz: 'ASW2', port: 'FastEthernet0/23', vlan: '{V}', ertek: '{K}', szoveg: 'ASW2 Fa0/23 (DSW1 felé): útköltség {K}' },
      { tipus: 'stp-szerep', eszkoz: 'ASW2', port: 'FastEthernet0/24', vlan: '{V}', szerep: 'gyoker', allapot: 'fwd', szoveg: 'ASW2 Fa0/24 (DSW2 felé): gyökérport, továbbít' },
      { tipus: 'stp-szerep', eszkoz: 'ASW2', port: 'FastEthernet0/23', vlan: '{V}', szerep: 'alternativ', allapot: 'blk', szoveg: 'ASW2 Fa0/23 (DSW1 felé): alternatív port, blokkol' },
      { tipus: 'stp-edge', eszkoz: 'ASW1', port: 'FastEthernet0/1', szoveg: 'ASW1 Fa0/1 (PC1): PortFast' },
      { tipus: 'stp-edge', eszkoz: 'ASW2', port: 'FastEthernet0/1', szoveg: 'ASW2 Fa0/1 (PC2): PortFast' },
      { tipus: 'stp-guard', eszkoz: 'ASW1', port: 'FastEthernet0/1', vedelem: 'bpduguard', szoveg: 'ASW1 Fa0/1: BPDU Guard' },
      { tipus: 'stp-guard', eszkoz: 'ASW2', port: 'FastEthernet0/1', vedelem: 'bpduguard', szoveg: 'ASW2 Fa0/1: BPDU Guard' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy' },
      {
        tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'FastEthernet0/23', vlan: '{V}', szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: ASW1 Fa0/23 (DSW1 felé) működik: gyökérport, továbbít (a próba után visszakapcsoltad)',
      },
    ],
    magyarazat: [
      {
        cim: 'Jósold meg: a négy döntés ezen a hálózaton',
        szoveg: [
          'A feszítőfa négy kérdésre felel, mindig ebben a sorrendben: (1) ki a gyökérhíd – a legkisebb hídazonosító (prioritás + MAC); (2) minden más switchen melyik a gyökérport – '
            + 'a gyökérhez legolcsóbban vezető port; (3) minden kábelen melyik vég a kijelölt port – amelyik olcsóbban kínálja a gyökeret; (4) ami marad, az alternatív port, és blokkol. '
            + 'Döntetlennél a kisebb küldő hídazonosító, majd a kisebb port-azonosító nyer.',
          'Gyárilag minden prioritás 32768, ezért a legkisebb MAC-című ASW2 lett a gyökér. DSW1 közvetlenül 19-es költséggel éri el, a gerincen át 4 + 19 = 23 lenne, így a gerinc DSW1 felőli vége '
            + '(Gi0/1) alternatív lett – a leggyorsabb kábel kihasználatlan volt. A javítás után (DSW1 a gyökér) ASW1 a Fa0/23-on, ASW2 a költség átírása után a Fa0/24-en éri el a gyökeret.',
          'Számlálási szabály: egy összefüggő hálózatban a blokkolt portok száma = kábelek − switchek + 1. Itt 5 − 4 + 1 = 2, akárhol is van a gyökér – csak az változik, hogy melyik kettő.',
        ],
      },
      ...KOZOS_MAGYARAZAT,
    ],
    gyartok: {
      juniper: {
        leiras: [
          'Egy kis telephely hálózata négy Juniper EX switchből: két elosztó (DSW1, DSW2) és két hozzáférési switch (ASW1, ASW2). Mindkét hozzáférési switch be van kötve mindkét elosztóba, a két elosztót az xe-0/1/0 (10 Gbit/s) portjukon gerinckábel köti össze. Öt kábel, négy switch: a hurkokat a feszítőfa bontja.',
          'Előbb megjósolod, ki lesz a gyökérhíd és hol blokkol a fa, aztán gyors (RSTP) módra váltasz, kijelölöd a gyökérhidat, költséggel tereled a forgalmat, megvéded a végponti portokat, és kipróbálod, mi történik, ha kiesik egy kábel.',
          'Minden port a gyári default VLAN-ban van, a PC-k IP-címe már be van állítva. Valaki a switcheken a régi, lassú klasszikus STP-t kényszerítette ki (force-version stp).',
        ],
        lepesek: [
          {
            cel: 'Mielőtt bármit állítanál, jósold meg: ki lesz a gyökérhíd (minden prioritás gyári), melyik port lesz ASW1 gyökérportja, és hány port blokkol? Aztán nézd meg a switcheken.',
            parancsok: 'ASW1: `show spanning-tree bridge`, `show spanning-tree interface`; DSW1: `show spanning-tree interface`',
            tippek: [
              'Egyforma prioritásnál a legkisebb MAC-cím nyer. A `show spanning-tree bridge` „Root ID” sora a gyökér prioritása és MAC-címe.',
              'Számlálási szabály: blokkolt portok száma = kábelek száma − switchek száma + 1 (itt 5 − 4 + 1 = 2).',
              'Gyári költség: 1 Gbit/s porton 20000, 10 Gbit/s porton 2000.',
            ],
          },
          {
            cel: 'Minden switchen fusson a gyors feszítőfa (RSTP).',
            parancsok: 'mind a négy switchen: `configure`, `delete protocols rstp force-version`, `commit and-quit`',
            tippek: [
              'Junoson az RSTP a gyári mód: elég törölni azt a sort, amelyik a régi STP-t kényszeríti ki.',
              'A `delete` után a `commit` érvényesíti a változást.',
            ],
          },
          {
            cel: 'DSW1 legyen a gyökérhíd (prioritás 4k), DSW2 a tartalék (8k).',
            parancsok: 'DSW1: `set protocols rstp bridge-priority 4k`; DSW2: `set protocols rstp bridge-priority 8k` (mindkettőn `commit`)',
            tippek: ['Kisebb érték = jobb. A gyári prioritás 32k, a lépésköz 4k.', 'A gyökérhíd az elosztó rétegbe való.'],
          },
          {
            cel: 'ASW2 forgalma DSW2-n át menjen: tedd drágábbá ({K}) ASW2 DSW1 felé néző portját (ge-0/0/22).',
            parancsok: 'ASW2: `set protocols rstp interface ge-0/0/22 cost {K}`, `commit`',
            tippek: [
              'A közvetlen út költsége 20000, a DSW2-n át vezetőé 20000 + 2000 = 22000. Ha a közvetlen port drágább ennél, a kerülő út nyer.',
              'A `show spanning-tree interface` mutatja a port szerepét (Role).',
            ],
          },
          {
            cel: 'A PC-k portjain (ASW1 és ASW2 ge-0/0/0) legyen élport (edge) és BPDU-védelem.',
            parancsok: 'ASW1 és ASW2: `set protocols rstp interface ge-0/0/0 edge`, `set protocols rstp bpdu-block-on-edge`, `commit`',
            tippek: ['Az edge a Cisco PortFastjának megfelelője.', 'A `bpdu-block-on-edge` minden élportot letilt, ha BPDU érkezik rá.'],
          },
          {
            cel: 'Próbáld ki a kiesést: tiltsd le DSW1 ASW1 felé néző portját (ge-0/0/22), nézd meg, hogy PC1 így is eléri PC2-t, aztán kapcsold vissza.',
            parancsok: 'DSW1: `set interfaces ge-0/0/22 disable`, `commit`; PC1: `ping 192.168.{V}.{H2}`; DSW1: `delete interfaces ge-0/0/22 disable`, `commit`',
            tippek: ['ASW1 alternatív portja azonnal gyökérport lesz.', 'A próba után a portot kapcsold vissza, különben az ellenőrzés hibát jelez.'],
          },
          {
            cel: 'Végül nézd meg ASW2-n, hogy a drágított port tényleg a tartalék.',
            parancsok: 'ASW2: `show spanning-tree interface`',
            tippek: ['ASW1-en a ge-0/0/23, ASW2-n a ge-0/0/22 ALT szerepű: összesen 2.', 'A gyökérhíd minden portja DESG: ott nincs blokkolt port.'],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz',
            eszkoz: 'ASW1',
            szoveg: 'Kezdjük ASW1-gyel: kattints rá.',
            miert: 'Mielőtt bármit átállítanánk, megnézzük, milyen fát épített magától a négy switch. Minden prioritás gyári, tehát a legkisebb MAC-cím dönt.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'ASW1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW1',
            szoveg: 'Írd be: `show spanning-tree bridge`.',
            miert: 'A „Root ID” ASW2-é: egy hozzáférési switch a gyökér, mert neki a legkisebb a MAC-címe.',
            be: ['show spanning-tree bridge'],
            kesz: { tipus: 'parancs', eszkoz: 'ASW1', szavak: ['show', 'spanning-tree', 'bridge'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'DSW1',
            szoveg: 'DSW1-en: `show spanning-tree interface`.',
            miert: 'A gerinc (xe-0/1/0) DSW1 felőli vége ALT, vagyis blokkol. A közvetlen út a gyökérhez olcsóbb, a gerinc másik végén pedig a kisebb azonosítójú DSW2 a kijelölt.',
            be: ['show spanning-tree interface'],
            kesz: { tipus: 'parancs', eszkoz: 'DSW1', szavak: ['show', 'spanning-tree', 'interface'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'DSW1',
            szoveg: 'Váltsunk gyors feszítőfára. DSW1-en: `configure`, `delete protocols rstp force-version`, `commit and-quit`.',
            miert: 'A Junos gyári módja az RSTP; itt valaki a `force-version stp` sorral a régit kényszerítette ki. Ezt töröljük.',
            be: ['configure', 'delete protocols rstp force-version', 'commit and-quit'],
            kesz: { tipus: 'stp-mod', eszkoz: 'DSW1', mod: 'rstp' },
          },
          {
            hol: 'terminal',
            eszkoz: 'DSW2',
            szoveg: 'DSW2-n ugyanez: `configure`, `delete protocols rstp force-version`, `commit and-quit`.',
            miert: 'Switchenként egy törlés és egy commit.',
            be: ['configure', 'delete protocols rstp force-version', 'commit and-quit'],
            kesz: { tipus: 'stp-mod', eszkoz: 'DSW2', mod: 'rstp' },
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW1',
            szoveg: 'ASW1-en: `configure`, `delete protocols rstp force-version`, `commit and-quit`.',
            miert: 'A hozzáférési switcheken is: az alternatív port gyors átvétele itt számít.',
            be: ['configure', 'delete protocols rstp force-version', 'commit and-quit'],
            kesz: { tipus: 'stp-mod', eszkoz: 'ASW1', mod: 'rstp' },
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW2',
            szoveg: 'ASW2-n: `configure`, `delete protocols rstp force-version`, `commit and-quit`.',
            miert: 'Most mind a négy switch RSTP-t futtat. A fa alakja nem változott, csak a sebessége.',
            be: ['configure', 'delete protocols rstp force-version', 'commit and-quit'],
            kesz: { tipus: 'stp-mod', eszkoz: 'ASW2', mod: 'rstp' },
          },
          {
            hol: 'terminal',
            eszkoz: 'DSW1',
            szoveg: 'DSW1 legyen a gyökér: `configure`, `set protocols rstp bridge-priority 4k`, `commit and-quit`.',
            miert: 'A 4k (4096) jóval kisebb a gyári 32k-nál: a gyökér szerepe átkerül DSW1-re.',
            be: ['configure', 'set protocols rstp bridge-priority 4k', 'commit and-quit'],
            kesz: { tipus: 'stp-gyoker', eszkoz: 'DSW1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'DSW2',
            szoveg: 'DSW2 a tartalék gyökér: `configure`, `set protocols rstp bridge-priority 8k`, `commit and-quit`.',
            miert: 'A 8k rosszabb DSW1-nél, de jobb a hozzáférési switcheknél. Ha DSW1 kiesik, DSW2 veszi át a szerepét.',
            be: ['configure', 'set protocols rstp bridge-priority 8k', 'commit and-quit'],
            kesz: { tipus: 'stp-prioritas', eszkoz: 'DSW2', ertek: 8192 },
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW1',
            szoveg: 'Nézd meg ASW1 portjait: `show spanning-tree interface`.',
            miert: 'A gyökér most DSW1. A ge-0/0/22 ROOT (közvetlen út, 20000), a ge-0/0/23 ALT (DSW2-n át 22000 lenne).',
            be: ['show spanning-tree interface'],
            kesz: { tipus: 'parancs', eszkoz: 'ASW1', szavak: ['show', 'spanning-tree', 'interface'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW2',
            szoveg: 'ASW2-n: `configure`, `set protocols rstp interface ge-0/0/22 cost {K}`, `commit and-quit`.',
            miert: 'A közvetlen út most {K} költségű, a DSW2-n át vezető csak 22000. A ge-0/0/23 lesz a gyökérport, a ge-0/0/22 a blokkolt tartalék.',
            be: ['configure', 'set protocols rstp interface ge-0/0/22 cost {K}', 'commit and-quit'],
            kesz: [
              { tipus: 'stp-koltseg', eszkoz: 'ASW2', port: 'ge-0/0/22', ertek: '{K}' },
              { tipus: 'stp-szerep', eszkoz: 'ASW2', port: 'ge-0/0/23', szerep: 'gyoker', allapot: 'fwd' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW1',
            szoveg: 'ASW1-en a PC-s port: `configure`, `set protocols rstp interface ge-0/0/0 edge`, `set protocols rstp bpdu-block-on-edge`, `commit and-quit`.',
            miert: 'Az edge élporttá teszi a portot, a `bpdu-block-on-edge` pedig letiltja, ha valaki switchet köt a PC helyére.',
            be: ['configure', 'set protocols rstp interface ge-0/0/0 edge', 'set protocols rstp bpdu-block-on-edge', 'commit and-quit'],
            kesz: [{ tipus: 'stp-edge', eszkoz: 'ASW1', port: 'ge-0/0/0' }, { tipus: 'stp-guard', eszkoz: 'ASW1', port: 'ge-0/0/0', vedelem: 'bpduguard' }],
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW2',
            szoveg: 'ASW2-n ugyanez: `configure`, `set protocols rstp interface ge-0/0/0 edge`, `set protocols rstp bpdu-block-on-edge`, `commit and-quit`.',
            miert: 'Minden végponti porton kell: a védelem a portnál hat.',
            be: ['configure', 'set protocols rstp interface ge-0/0/0 edge', 'set protocols rstp bpdu-block-on-edge', 'commit and-quit'],
            kesz: [{ tipus: 'stp-edge', eszkoz: 'ASW2', port: 'ge-0/0/0' }, { tipus: 'stp-guard', eszkoz: 'ASW2', port: 'ge-0/0/0', vedelem: 'bpduguard' }],
          },
          {
            hol: 'terminal',
            eszkoz: 'DSW1',
            szoveg: 'Kiesés-próba DSW1-en: `configure`, `set interfaces ge-0/0/22 disable`, `commit and-quit`.',
            miert: 'ASW1 elveszíti a gyökérportját. Az alternatív ge-0/0/23 azonnal átveszi.',
            be: ['configure', 'set interfaces ge-0/0/22 disable', 'commit and-quit'],
            kesz: { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'ge-0/0/23', szerep: 'gyoker', allapot: 'fwd' },
          },
          {
            hol: 'terminal',
            eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
            miert: 'A ping a kerülő úton megy: ASW1 → DSW2 → ASW2.',
            be: ['ping 192.168.{V}.{H2}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'DSW1',
            szoveg: 'Visszakapcsolás DSW1-en: `configure`, `delete interfaces ge-0/0/22 disable`, `commit and-quit`.',
            miert: 'A kábel visszatér, ASW1 ge-0/0/22 újra gyökérport. Mindig kapcsold vissza, amit a próbához letiltottál.',
            be: ['configure', 'delete interfaces ge-0/0/22 disable', 'commit and-quit'],
            kesz: { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'ge-0/0/22', szerep: 'gyoker', allapot: 'fwd' },
          },
          {
            hol: 'terminal',
            eszkoz: 'ASW2',
            szoveg: 'A végső ellenőrzés ASW2-n: `show spanning-tree interface`.',
            miert: 'A ge-0/0/22 ALT: a drágított port a tartalék. Az egész hálózatban két ALT port van (ASW1 ge-0/0/23, ASW2 ge-0/0/22).',
            be: ['show spanning-tree interface'],
            kesz: { tipus: 'parancs', eszkoz: 'ASW2', szavak: ['show', 'spanning-tree', 'interface'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a módot, a gyökérhidat, a portok szerepét, a költséget és a védelmeket nézi, és pinggel igazolja, hogy a hálózat működik.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        valtozok: {
          V: { tipus: 'szam', alap: 10, min: 2, max: 250 },
          K: { tipus: 'lista', alap: 50000, lista: [30000, 50000, 100000] },
          H1: { tipus: 'szam', alap: 11, min: 1, max: 100 },
          H2: { tipus: 'szam', alap: 12, min: 101, max: 200 },
        },
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', hova: 'ASW1 ge-0/0/0' },
          { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', hova: 'ASW2 ge-0/0/0' },
        ],
        topologia: topologia({ pc: 'ge-0/0/0', gerinc: 'xe-0/1/0', le1: 'ge-0/0/22', le2: 'ge-0/0/23', fel1: 'ge-0/0/22', fel2: 'ge-0/0/23' }),
        kiindulo: {
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
          PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
          // A switcheken a régi, klasszikus STP fut (force-version stp) – ezt kell törölni.
          DSW1: { mac: MAC.DSW1, parancsok: ['set protocols rstp force-version stp'] },
          DSW2: { mac: MAC.DSW2, parancsok: ['set protocols rstp force-version stp'] },
          ASW1: { mac: MAC.ASW1, parancsok: ['set protocols rstp force-version stp'] },
          ASW2: { mac: MAC.ASW2, parancsok: ['set protocols rstp force-version stp'] },
        },
        celok: [
          { tipus: 'stp-mod', eszkoz: 'DSW1', mod: 'rstp', szoveg: 'DSW1: RSTP fut' },
          { tipus: 'stp-mod', eszkoz: 'DSW2', mod: 'rstp', szoveg: 'DSW2: RSTP fut' },
          { tipus: 'stp-mod', eszkoz: 'ASW1', mod: 'rstp', szoveg: 'ASW1: RSTP fut' },
          { tipus: 'stp-mod', eszkoz: 'ASW2', mod: 'rstp', szoveg: 'ASW2: RSTP fut' },
          { tipus: 'stp-prioritas', eszkoz: 'DSW1', ertek: 4096, szoveg: 'DSW1: bridge-priority 4k' },
          { tipus: 'stp-prioritas', eszkoz: 'DSW2', ertek: 8192, szoveg: 'DSW2: bridge-priority 8k' },
          { tipus: 'stp-gyoker', eszkoz: 'DSW1', szoveg: 'DSW1 a gyökérhíd (a többi switch is így látja)' },
          {
            tipus: 'stp-szerep',
            eszkoz: 'DSW2',
            port: 'xe-0/1/0',
            szerep: 'gyoker',
            allapot: 'fwd',
            szoveg: 'A gerinc továbbít: DSW2 xe-0/1/0 gyökérport',
          },
          {
            tipus: 'stp-szerep',
            eszkoz: 'ASW1',
            port: 'ge-0/0/23',
            szerep: 'alternativ',
            allapot: 'blk',
            szoveg: 'ASW1 ge-0/0/23 (DSW2 felé): alternatív port, blokkol',
          },
          { tipus: 'stp-koltseg', eszkoz: 'ASW2', port: 'ge-0/0/22', ertek: '{K}', szoveg: 'ASW2 ge-0/0/22 (DSW1 felé): cost {K}' },
          {
            tipus: 'stp-szerep',
            eszkoz: 'ASW2',
            port: 'ge-0/0/23',
            szerep: 'gyoker',
            allapot: 'fwd',
            szoveg: 'ASW2 ge-0/0/23 (DSW2 felé): gyökérport, továbbít',
          },
          {
            tipus: 'stp-szerep',
            eszkoz: 'ASW2',
            port: 'ge-0/0/22',
            szerep: 'alternativ',
            allapot: 'blk',
            szoveg: 'ASW2 ge-0/0/22 (DSW1 felé): alternatív port, blokkol',
          },
          { tipus: 'stp-edge', eszkoz: 'ASW1', port: 'ge-0/0/0', szoveg: 'ASW1 ge-0/0/0: edge' },
          { tipus: 'stp-edge', eszkoz: 'ASW2', port: 'ge-0/0/0', szoveg: 'ASW2 ge-0/0/0: edge' },
          { tipus: 'stp-guard', eszkoz: 'ASW1', port: 'ge-0/0/0', vedelem: 'bpduguard', szoveg: 'ASW1 ge-0/0/0: BPDU-védelem' },
          { tipus: 'stp-guard', eszkoz: 'ASW2', port: 'ge-0/0/0', vedelem: 'bpduguard', szoveg: 'ASW2 ge-0/0/0: BPDU-védelem' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy' },
          {
            tipus: 'stp-szerep',
            eszkoz: 'ASW1',
            port: 'ge-0/0/22',
            szerep: 'gyoker',
            allapot: 'fwd',
            ellenproba: true,
            szoveg: 'Ellenpróba: ASW1 ge-0/0/22 (DSW1 felé) működik: gyökérport, továbbít (a próba után visszakapcsoltad)',
          },
        ],
        magyarazat: [
          {
            cim: 'Jósold meg: a négy döntés ezen a hálózaton',
            szoveg: [
              'A feszítőfa négy kérdésre felel: (1) ki a gyökérhíd (a legkisebb hídazonosító: prioritás + MAC); (2) minden más switchen melyik a gyökérport (a gyökérhez legolcsóbban vezető); (3) minden kábelen melyik vég a kijelölt; (4) ami marad, az alternatív, és blokkol.',
              'Gyárilag minden prioritás 32768, ezért a legkisebb MAC-című ASW2 a gyökér. A javítás után DSW1 a gyökér. A 10 Gbit/s gerinc költsége 2000, az 1 Gbit/s kábeleké 20000: ezért olcsó a gerincen át vezető kerülő.',
            ],
          },
          ...KOZOS_MAGYARAZAT,
          {
            cim: 'Feszítőfa Junoson: a parancsok',
            szoveg: [
              [
                'A beállítás konfigurációs módban történik (`configure`), és csak a `commit` után hat.',
                'Az EX switch gyárilag RSTP-t futtat minden porton (`protocols rstp interface all`). A klasszikus STP: `set protocols rstp force-version stp`.',
                'Prioritás: `set protocols rstp bridge-priority 4k` (vagy 4096). Költség: `set protocols rstp interface ge-0/0/22 cost 50000`.',
                'Élport: `set protocols rstp interface ge-0/0/0 edge`. BPDU-védelem az élportokon: `set protocols rstp bpdu-block-on-edge`.',
                'Ellenőrzés: `show spanning-tree bridge` (gyökér), `show spanning-tree interface` (szerep: ROOT, DESG, ALT, BKUP; állapot: FWD, BLK).',
                'A portneveket a szimulátor a protokoll alatt `ge-0/0/0` és `ge-0/0/0.0` alakban is elfogadja.',
              ],
            ],
          },
        ],
      },
      mikrotik: {
        leiras: [
          'Egy kis telephely hálózata négy MikroTik switchből (CRS326): két elosztó (DSW1, DSW2) és két hozzáférési switch (ASW1, ASW2). Mindkét hozzáférési switch be van kötve mindkét '
            + 'elosztóba, a két elosztót az sfp-sfpplus1 portjukon gerinckábel köti össze. Öt kábel, négy switch: a hurkokat a feszítőfa bontja.',
          'Ez az összefoglaló gyakorlás a weboldal STP-leckéinek anyagát kéri számon egyetlen hálózaton: előbb megjósolod, ki lesz a gyökérhíd és hol blokkol a fa, '
            + 'aztán gyors (RSTP) módra váltasz, kijelölöd a gyökérhidat, költséggel tereled a forgalmat, megvéded a végponti portokat, és kipróbálod, mi történik, ha kiesik egy kábel.',
          'Minden port a gyári bridge-ben van (VLAN-ok nélkül), a PC-k IP-címe már be van állítva (lásd a címtervet). Valaki a bridge-eken a régi, lassú klasszikus STP-t állította be.',
        ],
        lepesek: [
          {
            cel: 'Mielőtt bármit állítanál, jósold meg: ki lesz a gyökérhíd (minden prioritás gyári), melyik port lesz ASW1 gyökérportja, és hány port blokkol az egész hálózatban? Aztán nézd meg a switcheken, igazad volt-e.',
            parancsok: 'ASW1: `/interface bridge monitor bridge once`; DSW1: `/interface bridge port monitor sfp-sfpplus1 once`',
            tippek: [
              'Egyforma prioritásnál a legkisebb MAC-cím nyer. A `monitor` kimenetében a „root-bridge-id” a gyökér prioritása és MAC-címe.',
              'Számlálási szabály: blokkolt portok száma = kábelek száma − switchek száma + 1 (itt 5 − 4 + 1 = 2).',
              'A szimulátorban minden bridge-port költsége gyárilag 10. Egyenlő költségnél a kisebb azonosítójú szomszéd nyer.',
            ],
          },
          {
            cel: 'Minden switchen fusson a gyors feszítőfa (RSTP), hogy egy kábel kiesésekor ne fél percig álljon a hálózat.',
            parancsok: 'mind a négy switchen: `/interface bridge set bridge protocol-mode=rstp`',
            tippek: [
              'A protocol-mode a bridge tulajdonsága: none (nincs védelem!), stp (klasszikus, lassú), rstp (gyors, a RouterOS 7 gyári értéke) vagy mstp.',
              'A `/interface bridge print` mutatja a bridge beállításait.',
            ],
          },
          {
            cel: 'DSW1 legyen a gyökérhíd (4096-os, vagyis 0x1000-es prioritás), DSW2 a tartalék gyökérhíd (0x2000).',
            parancsok: 'DSW1: `/interface bridge set bridge priority=0x1000`; DSW2: `/interface bridge set bridge priority=0x2000`',
            tippek: [
              'A prioritást hexadecimálisan adod meg (gyári: 0x8000 = 32768), 0x1000 többszöröse lehet. Kisebb érték = jobb.',
              'A gyökérhíd az elosztó rétegbe való: oda fut minden kábel, onnan mindenkinek rövid az útja.',
            ],
          },
          {
            cel: 'ASW2 forgalma DSW2-n át menjen: tedd drágábbá ({K}) ASW2 DSW1 felé néző portját (ether23), így az legyen a blokkolt tartalék.',
            parancsok: 'ASW2: `/interface bridge port set [find interface=ether23] path-cost={K}`',
            tippek: [
              'ASW2 kétféleképpen érheti el DSW1-et: közvetlenül (10), vagy DSW2-n át (10 + 10 = 20). Ha a közvetlen port költsége 20 fölé kerül, a kerülő út nyer.',
              'A `/interface bridge port monitor ether23 once` mutatja a port szerepét (role).',
            ],
          },
          {
            cel: 'A PC-k portjain (ASW1 és ASW2 ether1) legyen élport (edge) és BPDU-védelem (bpdu-guard).',
            parancsok: 'ASW1 és ASW2: `/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes`',
            tippek: [
              'Az edge=yes a Cisco PortFastjának megfelelője: a port azonnal továbbít. A bpdu-guard=yes letiltja, ha BPDU érkezik rá.',
              'Csak végponti portra tedd, a switchek közötti kábelekre soha.',
            ],
          },
          {
            cel: 'Próbáld ki a kiesést: tiltsd le DSW1 ASW1 felé néző portját (ether23), nézd meg, hogy PC1 így is eléri PC2-t, aztán kapcsold vissza a portot.',
            parancsok: 'DSW1: `/interface set ether23 disabled=yes`; PC1: `ping 192.168.{V}.{H2}`; DSW1: `/interface set ether23 disabled=no`',
            tippek: [
              'ASW1 alternatív portja (ether24) azonnal gyökérport lesz – RSTP-ben ez másodpercek kérdése.',
              'A próba után a portot kapcsold vissza, különben az ellenőrzés hibát jelez.',
            ],
          },
          {
            cel: 'Végül nézd meg ASW2-n, hogy a drágított port tényleg a tartalék, és számold meg újra a blokkolt portokat.',
            parancsok: 'ASW2: `/interface bridge port monitor ether23 once`',
            tippek: [
              'ASW1-en az ether24, ASW2-n (a költség miatt) az ether23 alternate-port: összesen 2, ahogy a szabály mondja.',
              'A gyökérhídnak (DSW1) minden portja designated-port: ott soha nincs blokkolt port.',
            ],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz', eszkoz: 'ASW1',
            szoveg: 'Kezdjük ASW1-gyel: kattints rá.',
            miert: 'Mielőtt bármit átállítanánk, megnézzük, milyen fát épített magától a négy switch. Először tippelj: minden prioritás gyári (0x8000), tehát a legkisebb MAC-cím dönt.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'ASW1' },
          },
          {
            hol: 'terminal', eszkoz: 'ASW1',
            szoveg: 'Írd be: `/interface bridge monitor bridge once`.',
            miert: 'A „root-bridge-id” ASW2-é – egy hozzáférési switch a gyökér, mert neki a legkisebb a MAC-címe. ASW1 mindkét úton 20-as költséggel éri el (10 + 10), '
              + 'döntetlennél a kisebb azonosítójú szomszéd nyer: DSW2, ezért a „root-port” az ether24.',
            be: ['/interface bridge monitor bridge once'],
            kesz: { tipus: 'parancs', eszkoz: 'ASW1', szavak: ['/interface', 'bridge', 'monitor'] },
          },
          {
            hol: 'terminal', eszkoz: 'DSW1',
            szoveg: 'DSW1-en: `/interface bridge port monitor sfp-sfpplus1 once`.',
            miert: 'A gerinc DSW1 felőli vége „alternate-port”, nem továbbít! DSW1 közvetlenül 10-es költséggel éri el a gyökeret, a gerincen át 20 lenne; a gerinc másik végén DSW2 ugyanúgy 10, '
              + 'és a kisebb azonosítójú DSW2 lesz a kijelölt. Két blokkolt port van (ASW1 ether23 és DSW1 sfp-sfpplus1): épp 5 − 4 + 1.',
            be: ['/interface bridge port monitor sfp-sfpplus1 once'],
            kesz: { tipus: 'parancs', eszkoz: 'DSW1', szavak: ['/interface', 'bridge', 'port', 'monitor'] },
          },
          {
            hol: 'terminal', eszkoz: 'DSW1',
            szoveg: 'Váltsunk gyors feszítőfára. DSW1-en: `/interface bridge set bridge protocol-mode=rstp`.',
            miert: 'Az RSTP a klasszikus STP fél perce helyett másodpercek alatt áll át. A RouterOS 7 gyárilag is rstp-t használ – itt valaki visszaállította a régi módra.',
            be: ['/interface bridge set bridge protocol-mode=rstp'],
            kesz: { tipus: 'stp-mod', eszkoz: 'DSW1', mod: 'rstp' },
          },
          {
            hol: 'terminal', eszkoz: 'DSW2',
            szoveg: 'DSW2-n: `/interface bridge set bridge protocol-mode=rstp`.',
            miert: 'A protokoll a bridge tulajdonsága: egy parancs switchenként.',
            be: ['/interface bridge set bridge protocol-mode=rstp'],
            kesz: { tipus: 'stp-mod', eszkoz: 'DSW2', mod: 'rstp' },
          },
          {
            hol: 'terminal', eszkoz: 'ASW1',
            szoveg: 'ASW1-en: `/interface bridge set bridge protocol-mode=rstp`.',
            miert: 'A hozzáférési switcheken is: az alternatív port gyors átvétele épp itt számít.',
            be: ['/interface bridge set bridge protocol-mode=rstp'],
            kesz: { tipus: 'stp-mod', eszkoz: 'ASW1', mod: 'rstp' },
          },
          {
            hol: 'terminal', eszkoz: 'ASW2',
            szoveg: 'ASW2-n: `/interface bridge set bridge protocol-mode=rstp`.',
            miert: 'Most mind a négy switch RSTP-t futtat. A fa alakja nem változott, csak a sebessége.',
            be: ['/interface bridge set bridge protocol-mode=rstp'],
            kesz: { tipus: 'stp-mod', eszkoz: 'ASW2', mod: 'rstp' },
          },
          {
            hol: 'terminal', eszkoz: 'DSW1',
            szoveg: 'DSW1 legyen a gyökér: `/interface bridge set bridge priority=0x1000`.',
            miert: 'A 0x1000 (4096) jóval kisebb a gyári 0x8000-nél, tehát DSW1 azonosítója a legjobb: a gyökér szerepe átkerül, a fa újraépül.',
            be: ['/interface bridge set bridge priority=0x1000'],
            kesz: { tipus: 'stp-gyoker', eszkoz: 'DSW1' },
          },
          {
            hol: 'terminal', eszkoz: 'DSW2',
            szoveg: 'DSW2 a tartalék gyökér: `/interface bridge set bridge priority=0x2000`.',
            miert: 'A 0x2000 rosszabb DSW1-nél, de jobb a hozzáférési switcheknél (0x8000). Ha DSW1 kiesik, DSW2 veszi át a gyökér szerepét – nem egy hozzáférési switch.',
            be: ['/interface bridge set bridge priority=0x2000'],
            kesz: { tipus: 'stp-prioritas', eszkoz: 'DSW2', ertek: 8192 },
          },
          {
            hol: 'terminal', eszkoz: 'ASW1',
            szoveg: 'Nézd meg ASW1 gyökérportját: `/interface bridge port monitor ether23 once`.',
            miert: 'A gyökér most DSW1. ASW1 ether23 portja „root-port” (közvetlenül 10), az ether24 alternatív (DSW2-n át 10 + 10 = 20 lenne). A gerinc már mindkét végén továbbít.',
            be: ['/interface bridge port monitor ether23 once'],
            kesz: { tipus: 'parancs', eszkoz: 'ASW1', szavak: ['/interface', 'bridge', 'port', 'monitor'] },
          },
          {
            hol: 'terminal', eszkoz: 'ASW2',
            szoveg: 'ASW2-n: `/interface bridge port set [find interface=ether23] path-cost={K}`.',
            miert: 'ASW2 közvetlen útja DSW1-hez most {K} költségű, a DSW2-n át vezető út csak 10 + 10 = 20. Ezért az ether24 lesz a gyökérport, az ether23 pedig az alternatív, blokkolt tartalék: '
              + 'ASW2 forgalma DSW2-n és a gerincen át megy.',
            be: ['/interface bridge port set [find interface=ether23] path-cost={K}'],
            kesz: [
              { tipus: 'stp-koltseg', eszkoz: 'ASW2', port: 'ether23', ertek: '{K}' },
              { tipus: 'stp-szerep', eszkoz: 'ASW2', port: 'ether24', szerep: 'gyoker', allapot: 'fwd' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'ASW1',
            szoveg: 'ASW1-en a PC-s port: `/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes`.',
            miert: 'Az edge=yes élporttá teszi a portot: a PC azonnal kap linket, nem vár az átállásra. A bpdu-guard=yes letiltja a portot, ha valaki switchet köt a PC helyére.',
            be: ['/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes'],
            kesz: [
              { tipus: 'stp-edge', eszkoz: 'ASW1', port: 'ether1' },
              { tipus: 'stp-guard', eszkoz: 'ASW1', port: 'ether1', vedelem: 'bpduguard' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'ASW2',
            szoveg: 'ASW2-n ugyanez: `/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes`.',
            miert: 'Minden végponti porton kell: a védelem a portnál hat.',
            be: ['/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes'],
            kesz: [
              { tipus: 'stp-edge', eszkoz: 'ASW2', port: 'ether1' },
              { tipus: 'stp-guard', eszkoz: 'ASW2', port: 'ether1', vedelem: 'bpduguard' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'DSW1',
            szoveg: 'Kiesés-próba: DSW1-en `/interface set ether23 disabled=yes`.',
            miert: 'ASW1 elveszíti a gyökérportját. Az alternatív ether24 azonnal átveszi: a forgalom DSW2-n és a gerincen át megy tovább.',
            be: ['/interface set ether23 disabled=yes'],
            kesz: { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'ether24', szerep: 'gyoker', allapot: 'fwd' },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
            miert: 'A ping a kerülő úton megy: ASW1 → DSW2 → ASW2. A klasszikus STP-vel itt fél percig nem lenne kapcsolat.',
            be: ['ping 192.168.{V}.{H2}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'DSW1',
            szoveg: 'Visszakapcsolás: `/interface set ether23 disabled=no`.',
            miert: 'A kábel visszatér, ASW1 ether23 újra gyökérport lesz. Mindig kapcsold vissza, amit a próbához letiltottál.',
            be: ['/interface set ether23 disabled=no'],
            kesz: { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'ether23', szerep: 'gyoker', allapot: 'fwd' },
          },
          {
            hol: 'terminal', eszkoz: 'ASW2',
            szoveg: 'A végső ellenőrzés: ASW2-n `/interface bridge port monitor ether23 once`.',
            miert: 'A „role: alternate-port”: a drágított port a tartalék. Az egész hálózatban két alternatív port van (ASW1 ether24, ASW2 ether23) – ahogy a szabály mondja.',
            be: ['/interface bridge port monitor ether23 once'],
            kesz: { tipus: 'parancs', eszkoz: 'ASW2', szavak: ['/interface', 'bridge', 'port', 'monitor'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a módot, a gyökérhidat, a portok szerepét, a költséget és a védelmeket nézi, és pingekkel igazolja, hogy a hálózat működik.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', hova: 'ASW1 ether1' },
          { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', hova: 'ASW2 ether1' },
        ],
        topologia: topologia(MT),
        kiindulo: {
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
          PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
          // A bridge-eken a régi, klasszikus STP fut (protocol-mode=stp) – ezt kell rstp-re váltani.
          DSW1: { mac: MAC.DSW1, stp: { mod: 'stp' }, ipCimek: [{ cim: '192.168.{V}.251/24', interfesz: 'bridge' }] },
          DSW2: { mac: MAC.DSW2, stp: { mod: 'stp' }, ipCimek: [{ cim: '192.168.{V}.252/24', interfesz: 'bridge' }] },
          ASW1: { mac: MAC.ASW1, stp: { mod: 'stp' }, ipCimek: [{ cim: '192.168.{V}.253/24', interfesz: 'bridge' }] },
          ASW2: { mac: MAC.ASW2, stp: { mod: 'stp' }, ipCimek: [{ cim: '192.168.{V}.254/24', interfesz: 'bridge' }] },
        },
        celok: [
          { tipus: 'stp-mod', eszkoz: 'DSW1', mod: 'rstp', szoveg: 'DSW1: protocol-mode=rstp' },
          { tipus: 'stp-mod', eszkoz: 'DSW2', mod: 'rstp', szoveg: 'DSW2: protocol-mode=rstp' },
          { tipus: 'stp-mod', eszkoz: 'ASW1', mod: 'rstp', szoveg: 'ASW1: protocol-mode=rstp' },
          { tipus: 'stp-mod', eszkoz: 'ASW2', mod: 'rstp', szoveg: 'ASW2: protocol-mode=rstp' },
          { tipus: 'stp-prioritas', eszkoz: 'DSW1', ertek: 4096, szoveg: 'DSW1: bridge priority=0x1000' },
          { tipus: 'stp-prioritas', eszkoz: 'DSW2', ertek: 8192, szoveg: 'DSW2: bridge priority=0x2000' },
          { tipus: 'stp-gyoker', eszkoz: 'DSW1', szoveg: 'DSW1 a gyökérhíd (a többi switch is így látja)' },
          { tipus: 'stp-szerep', eszkoz: 'DSW2', port: 'sfp-sfpplus1', szerep: 'gyoker', allapot: 'fwd', szoveg: 'A gerinc továbbít: DSW2 sfp-sfpplus1 gyökérport' },
          { tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'ether24', szerep: 'alternativ', allapot: 'blk', szoveg: 'ASW1 ether24 (DSW2 felé): alternatív port, blokkol' },
          { tipus: 'stp-koltseg', eszkoz: 'ASW2', port: 'ether23', ertek: '{K}', szoveg: 'ASW2 ether23 (DSW1 felé): path-cost={K}' },
          { tipus: 'stp-szerep', eszkoz: 'ASW2', port: 'ether24', szerep: 'gyoker', allapot: 'fwd', szoveg: 'ASW2 ether24 (DSW2 felé): gyökérport, továbbít' },
          { tipus: 'stp-szerep', eszkoz: 'ASW2', port: 'ether23', szerep: 'alternativ', allapot: 'blk', szoveg: 'ASW2 ether23 (DSW1 felé): alternatív port, blokkol' },
          { tipus: 'stp-edge', eszkoz: 'ASW1', port: 'ether1', szoveg: 'ASW1 ether1 (PC1): edge=yes' },
          { tipus: 'stp-edge', eszkoz: 'ASW2', port: 'ether1', szoveg: 'ASW2 ether1 (PC2): edge=yes' },
          { tipus: 'stp-guard', eszkoz: 'ASW1', port: 'ether1', vedelem: 'bpduguard', szoveg: 'ASW1 ether1: bpdu-guard=yes' },
          { tipus: 'stp-guard', eszkoz: 'ASW2', port: 'ether1', vedelem: 'bpduguard', szoveg: 'ASW2 ether1: bpdu-guard=yes' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy' },
          {
            tipus: 'stp-szerep', eszkoz: 'ASW1', port: 'ether23', szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
            szoveg: 'Ellenpróba: ASW1 ether23 (DSW1 felé) működik: gyökérport, továbbít (a próba után visszakapcsoltad)',
          },
        ],
        magyarazat: [
          {
            cim: 'Jósold meg: a négy döntés ezen a hálózaton',
            szoveg: [
              'A feszítőfa négy kérdésre felel, mindig ebben a sorrendben: (1) ki a gyökérhíd – a legkisebb hídazonosító (prioritás + MAC); (2) minden más switchen melyik a gyökérport – '
                + 'a gyökérhez legolcsóbban vezető port; (3) minden kábelen melyik vég a kijelölt port – amelyik olcsóbban kínálja a gyökeret; (4) ami marad, az alternatív port, és blokkol. '
                + 'Döntetlennél a kisebb küldő hídazonosító, majd a kisebb port-azonosító nyer.',
              'Gyárilag minden prioritás 0x8000, ezért a legkisebb MAC-című ASW2 lett a gyökér. DSW1 közvetlenül 10-es költséggel éri el, a gerincen át 20 lenne, így a gerinc DSW1 felőli vége '
                + '(sfp-sfpplus1) alternatív lett. A javítás után (DSW1 a gyökér) ASW1 az ether23-on, ASW2 a path-cost átírása után az ether24-en éri el a gyökeret.',
              'Számlálási szabály: egy összefüggő hálózatban a blokkolt portok száma = kábelek − switchek + 1. Itt 5 − 4 + 1 = 2, akárhol is van a gyökér – csak az változik, hogy melyik kettő. '
                + 'A valódi RouterOS 7 a gyorsabb (SFP+) porton kisebb költséget is számolhat; a szimulátorban minden port gyárilag 10.',
            ],
          },
          ...KOZOS_MAGYARAZAT,
        ],
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
