/*
 * Haloszim feladat: STP – PVST+ és a gyökérhíd beállítása (stp-1)
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 * A feszítőfa (STP) ebben a feladatban szimulált: stp: true (lásd src/mag/stp.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'stp-1',
    tipus: 'STP – Cisco IOS',
    cim: 'PVST+ és a gyökérhíd beállítása',
    szint: 'haladó',
    stp: true,
    // Véletlen adatok (gyakorló és vizsga mód) – lásd vlan-1.js és src/feladat/veletlen.js.
    valtozok: {
      VLAN1: { tipus: 'szam', alap: 10, min: 2, max: 254 },
      VLAN2: { tipus: 'szam', alap: 20, min: 2, max: 254, kulonbozik: ['VLAN1'] },
      NEV1: { tipus: 'lista', alap: 'IRODA', lista: ['IRODA', 'PENZUGY', 'MARKETING', 'FEJLESZTES', 'VEZETOSEG', 'HR'] },
      NEV2: { tipus: 'lista', alap: 'RAKTAR', lista: ['RAKTAR', 'LABOR', 'GYARTAS', 'LOGISZTIKA', 'OKTATAS', 'SZERVIZ'], kulonbozik: ['NEV1'] },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
      H3: { tipus: 'szam', alap: 13, min: 2, max: 250, kulonbozik: ['H1'] },
      H4: { tipus: 'szam', alap: 14, min: 2, max: 250, kulonbozik: ['H2'] },
    },
    leiras: [
      'Három switch van háromszögben összekötve: SW1, SW2 és SW3. A kábelezés szándékosan redundáns, hogy egy kábel '
        + 'kiesése ne állítsa le a hálózatot – de a körbeérő kábelezés hurkot is jelent, amit a feszítőfa-protokoll (STP) '
        + 'old fel: egy portot blokkol, hogy a keretek ne keringhessenek körbe-körbe.',
      'A hálózat már működik, de úgy, ahogy az STP a gyári MAC-címek alapján maga kitalálta: a gyökérhíd (root bridge) '
        + 'a legkisebb azonosítójú switch lett, ami most éppen a hozzáférési SW3. Ez rossz: a gyökérnek az elosztó '
        + 'rétegben kellene lennie. A feladatod, hogy a gyökérhidat te jelöld ki, VLAN-onként más switchet választva, '
        + 'így mindkét felfelé vezető kábel használatban lesz.',
      'A switchek VLAN-jai, a trunkok és a PC-k portjai, valamint a PC-k IP-címe már be vannak állítva (lásd a címtervet).',
    ],
    // Teendők: cel (parancs nélkül), parancsok (oktató mód), tippek (gyakorló mód) – lásd vlan-1.js.
    lepesek: [
      {
        cel: 'Nézd meg, melyik switch a gyökérhíd a(z) {VLAN1|es} VLAN-ban, és melyik port blokkol a hálózatban.',
        parancsok: 'SW3: `show spanning-tree vlan {VLAN1}`; SW1: `show spanning-tree blockedports`',
        tippek: [
          'A „Root ID” blokk a gyökérhidat írja le; ha ott „This bridge is the root” áll, a kiírást adó switch a gyökér.',
          'A blokkolt portot az „Altn BLK” (alternate, blocking) sor mutatja.',
        ],
      },
      {
        cel: 'SW1 legyen a(z) {VLAN1|es} VLAN gyökérhídja, és másodlagos gyökér a(z) {VLAN2|es} VLAN-ban.',
        parancsok: 'SW1: `spanning-tree vlan {VLAN1} root primary`, `spanning-tree vlan {VLAN2} root secondary`',
        tippek: [
          'A „root primary” a prioritást annyira csökkenti, hogy a switch nyerjen (24576); a „root secondary” 28672-t állít be.',
          'A prioritás VLAN-onként külön beállítható: ez a PVST+ lényege.',
        ],
      },
      {
        cel: 'SW2 legyen a(z) {VLAN2|es} VLAN gyökérhídja, és másodlagos gyökér a(z) {VLAN1|es} VLAN-ban.',
        parancsok: 'SW2: `spanning-tree vlan {VLAN2} root primary`, `spanning-tree vlan {VLAN1} root secondary`',
        tippek: [
          'Ugyanaz a két parancs, mint SW1-en, csak a VLAN-ok felcserélve.',
          'A PVST+ a változás után nem azonnal áll össze: a portok átmenetileg listening és learning állapotba kerülnek (összesen ~30 másodperc).',
        ],
      },
      {
        cel: 'Ellenőrizd, hogy a két kábelen megoszlik a forgalom: SW3 a(z) {VLAN1|es} VLAN-ban az SW2 felőli, a(z) {VLAN2|es} VLAN-ban az SW1 felőli portját blokkolja.',
        parancsok: 'SW3: `show spanning-tree blockedports`, `show spanning-tree vlan {VLAN1}`',
        tippek: [
          'Egy kábelt egyik VLAN-ban a blokkolt, a másikban a forgalmat vivő oldalról látod – ezért a „blockedports” két sort ad.',
          'A blokkolt port mindig az a port, amelyik a gyökértől távolabbi, a kijelölt (designated) port másik végén van.',
        ],
      },
      {
        cel: 'PC1 és PC3 (és PC2 és PC4) érjék el egymást: a blokkolás nem szakíthatja meg a hálózatot.',
        parancsok: 'PC1: `ping 192.168.{VLAN1}.{H3}`; PC2: `ping 192.168.{VLAN2}.{H4}`',
        tippek: ['Ha az első ping elvész, az ARP miatt lehet: próbáld újra.'],
      },
    ],
    // Bemutató (oktató mód) – lásd vlan-1.js és src/feladat/vezetett.js.
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW3',
        szoveg: 'Kezdjük a hozzáférési SW3-mal: kattints rá.',
        miert: 'A feszítőfa állapotát a switchek parancssorából nézzük meg. Először azt kell kideríteni, ki a gyökérhíd.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW3' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'Írd be: `enable`, majd `show spanning-tree vlan {VLAN1}`.',
        miert: 'A „Bridge ID” a saját azonosítód (prioritás + VLAN-szám + MAC-cím), a „Root ID” a gyökéré. '
          + 'SW3-on a két blokk azonos, és „This bridge is the root” áll benne: a gyári 32768-as prioritásnál a '
          + 'legkisebb MAC-című switch nyer, és az most SW3. Pont az, amit NEM szeretnénk.',
        be: ['enable', 'show spanning-tree vlan {VLAN1}'],
        kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'spanning-tree', 'vlan'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `enable`, `show spanning-tree blockedports`.',
        miert: 'Háromszögben egy kábel blokkol. Most SW1 Gi0/1 portja – az SW2 felé vezető kábel – áll, mert SW2 azonosítója kisebb, '
          + 'mint SW1-é, így ő lett a kijelölt (designated) oldal.',
        be: ['enable', 'show spanning-tree blockedports'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'spanning-tree', 'blockedports'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: '`configure terminal`, `spanning-tree vlan {VLAN1} root primary`, `spanning-tree vlan {VLAN2} root secondary`.',
        miert: 'A „root primary” nem a gyökér szerepét állítja közvetlenül, hanem a prioritást csökkenti 24576-ra – úgy, hogy a '
          + 'switch (ha lehet) nyerjen. A „root secondary” 28672-t állít: ha az elsődleges kiesik, ő veszi át. '
          + 'A prioritás VLAN-onként külön érték, ez a PVST+ (per-VLAN) lényege.',
        be: ['configure terminal', 'spanning-tree vlan {VLAN1} root primary', 'spanning-tree vlan {VLAN2} root secondary'],
        kesz: [
          { tipus: 'stp-prioritas', eszkoz: 'SW1', vlan: '{VLAN1}', ertek: 24576 },
          { tipus: 'stp-prioritas', eszkoz: 'SW1', vlan: '{VLAN2}', ertek: 28672 },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `enable`, `configure terminal`, `spanning-tree vlan {VLAN2} root primary`, `spanning-tree vlan {VLAN1} root secondary`.',
        miert: 'A másik VLAN gyökere SW2 lesz, és fordítva: ha az egyik switch kiesik, a másik mindkét VLAN gyökerét átveszi. '
          + 'Az új gyökér azonnal terjed, de a portok a régi blokkolt állapotból csak lépcsőzve váltanak: listening → learning → forwarding. '
          + 'Az egyes lépések 15–15 másodpercig tartanak, ezért kell most várni.',
        be: ['enable', 'configure terminal', 'spanning-tree vlan {VLAN2} root primary', 'spanning-tree vlan {VLAN1} root secondary'],
        kesz: [
          { tipus: 'stp-prioritas', eszkoz: 'SW2', vlan: '{VLAN2}', ertek: 24576 },
          { tipus: 'stp-prioritas', eszkoz: 'SW2', vlan: '{VLAN1}', ertek: 28672 },
          { tipus: 'stp-gyoker', eszkoz: 'SW1', vlan: '{VLAN1}' },
          { tipus: 'stp-gyoker', eszkoz: 'SW2', vlan: '{VLAN2}' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'Vissza SW3-ra: `show spanning-tree blockedports`.',
        miert: 'Most két sort látsz: a(z) {VLAN1|es} VLAN-ban az SW2 felé vezető Gi0/1, a(z) {VLAN2|es} VLAN-ban az SW1 felé vezető Gi0/2 port blokkol. '
          + 'Minden kábel egyik VLAN-nak dolgozik, a másiknak tartalék – ez a terheléselosztás.',
        be: ['end', 'show spanning-tree blockedports'],
        kesz: [
          { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/1', vlan: '{VLAN1}', szerep: 'alternativ', allapot: 'blk' },
          { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/2', vlan: '{VLAN2}', szerep: 'alternativ', allapot: 'blk' },
          { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'spanning-tree', 'blockedports'] },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: '`show spanning-tree vlan {VLAN2}`.',
        miert: 'A Gi0/1 itt „Root FWD”: az SW2-hez vezető kábel a gyökérport, a Gi0/2 pedig „Altn BLK”. A „Root ID” mostantól SW2 MAC-címe.',
        be: ['show spanning-tree vlan {VLAN2}'],
        kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'spanning-tree', 'vlan'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{VLAN1}.{H3}` (PC3).',
        miert: 'A forgalom a(z) {VLAN1|es} VLAN-ban az SW1–SW3 kábelen megy (SW1 a gyökér), a blokkolt kábelt nem használja.',
        be: ['ping 192.168.{VLAN1}.{H3}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'PC2',
        szoveg: 'PC2 parancssorában: `ping 192.168.{VLAN2}.{H4}` (PC4).',
        miert: 'A(z) {VLAN2|es} VLAN-ban a gyökér SW2, ezért a PC2→PC4 forgalom ezúttal SW1 → SW2 → SW3 úton megy. A kerülő mindig hozzáadódik: ezért érdemes a gyökeret a forgalom közepére tenni.',
        be: ['ping 192.168.{VLAN2}.{H4}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenpróba azt is megnézi, hogy mindkét felfelé vezető kábel használatban van-e (nem blokkol mindkét VLAN-ban ugyanaz a kábel).',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{VLAN2}.{H2}', maszk: '255.255.255.0', vlan: '{VLAN2}', hova: 'SW1 Fa0/2' },
      { eszkoz: 'PC3', ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW3 Fa0/1' },
      { eszkoz: 'PC4', ip: '192.168.{VLAN2}.{H4}', maszk: '255.255.255.0', vlan: '{VLAN2}', hova: 'SW3 Fa0/2' },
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
      PC2: { ip: '192.168.{VLAN2}.{H2}', maszk: '255.255.255.0' },
      PC3: { ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0' },
      PC4: { ip: '192.168.{VLAN2}.{H4}', maszk: '255.255.255.0' },
      // A MAC-címek rögzítettek: SW3-é a legkisebb, ezért gyárilag ő lesz a gyökérhíd; SW2-é a második.
      SW1: {
        mac: '020000000300', vtp: { mod: 'transparent' }, vlanok: { '{VLAN1}': '{NEV1}', '{VLAN2}': '{NEV2}' },
        portok: {
          'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' }, 'FastEthernet0/2': { mod: 'access', accessVlan: '{VLAN2}' },
          'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' },
        },
      },
      SW2: {
        mac: '020000000200', vtp: { mod: 'transparent' }, vlanok: { '{VLAN1}': '{NEV1}', '{VLAN2}': '{NEV2}' },
        portok: { 'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' } },
      },
      SW3: {
        mac: '020000000100', vtp: { mod: 'transparent' }, vlanok: { '{VLAN1}': '{NEV1}', '{VLAN2}': '{NEV2}' },
        portok: {
          'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' }, 'FastEthernet0/2': { mod: 'access', accessVlan: '{VLAN2}' },
          'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' },
        },
      },
    },
    celok: [
      { tipus: 'stp-prioritas', eszkoz: 'SW1', vlan: '{VLAN1}', ertek: 24576, szoveg: 'SW1: a(z) {VLAN1|es} VLAN gyökérhídja (root primary, prioritás 24576)' },
      { tipus: 'stp-prioritas', eszkoz: 'SW1', vlan: '{VLAN2}', ertek: 28672, szoveg: 'SW1: a(z) {VLAN2|es} VLAN másodlagos gyökere (root secondary, prioritás 28672)' },
      { tipus: 'stp-prioritas', eszkoz: 'SW2', vlan: '{VLAN2}', ertek: 24576, szoveg: 'SW2: a(z) {VLAN2|es} VLAN gyökérhídja (root primary, prioritás 24576)' },
      { tipus: 'stp-prioritas', eszkoz: 'SW2', vlan: '{VLAN1}', ertek: 28672, szoveg: 'SW2: a(z) {VLAN1|es} VLAN másodlagos gyökere (root secondary, prioritás 28672)' },
      { tipus: 'stp-gyoker', eszkoz: 'SW1', vlan: '{VLAN1}', szoveg: 'A(z) {VLAN1|es} VLAN tényleges gyökérhídja SW1 (a többi switch is így látja)' },
      { tipus: 'stp-gyoker', eszkoz: 'SW2', vlan: '{VLAN2}', szoveg: 'A(z) {VLAN2|es} VLAN tényleges gyökérhídja SW2 (a többi switch is így látja)' },
      { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/1', vlan: '{VLAN1}', szerep: 'alternativ', allapot: 'blk', szoveg: 'SW3 Gi0/1 (SW2 felé): a(z) {VLAN1|es} VLAN-ban blokkol (alternate)' },
      { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/2', vlan: '{VLAN2}', szerep: 'alternativ', allapot: 'blk', szoveg: 'SW3 Gi0/2 (SW1 felé): a(z) {VLAN2|es} VLAN-ban blokkol (alternate)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy (VLAN {VLAN1})' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC4', vart: true, szoveg: 'Ping PC2 → PC4 megy (VLAN {VLAN2})' },
      {
        tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/2', vlan: '{VLAN1}', szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: SW3 Gi0/2 a(z) {VLAN1|es} VLAN-ban továbbít (gyökérport) – nem blokkol mindkét VLAN-ban ugyanaz a kábel',
      },
      {
        tipus: 'stp-szerep', eszkoz: 'SW3', port: 'GigabitEthernet0/1', vlan: '{VLAN2}', szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: SW3 Gi0/1 a(z) {VLAN2|es} VLAN-ban továbbít (gyökérport)',
      },
    ],
    magyarazat: [
      {
        cim: 'Miért kell az STP?',
        szoveg: [
          'Két switch közé redundáns kábelt húzni jó ötlet, de a körbeérő kábelezésben a szórt keretek (és az ismeretlen célú '
            + 'keretek) soha nem halnak meg: a switch nem csökkenti a TTL-t, ezért a keret örökké kering, és perceken belül '
            + 'szórási vihar (broadcast storm) állítja le a hálózatot. A feszítőfa-protokoll (STP, IEEE 802.1D) a fizikai hurkot '
            + 'logikailag fává alakítja: egyes portokat blokkol, de ha egy kábel kiesik, a blokkolt port átveszi a szerepét.',
        ],
      },
      {
        cim: 'A gyökérhíd és az azonosító (BID)',
        szoveg: [
          'Először a switchek megválasztják a gyökérhidat (root bridge): az a switch, amelyiknek a legkisebb a Bridge ID-ja. '
            + 'A BID három részből áll: prioritás (alapból 32768), VLAN-szám (PVST+-ban a prioritáshoz hozzáadódik, ezért látod '
            + 'a 32769-et az 1-es VLAN-nál) és a switch MAC-címe. Azonos prioritásnál a kisebb MAC-cím nyer – ezért lett SW3 a gyökér.',
          'A gyökeret nem szabad a véletlenre bízni: a legjobb hely a hálózat közepe (az elosztó réteg), mert minden út a gyökéren át megy. '
            + 'A `spanning-tree vlan N root primary` automatikusan olyan prioritást állít (24576, vagy a jelenlegi gyökérnél kisebbet), '
            + 'hogy a switch nyerjen; a `priority` paranccsal kézzel is megadhatod (4096 többszöröse).',
        ],
      },
      {
        cim: 'Portszerepek és állapotok',
        szoveg: [[
          'gyökérport (root) – az a port, amelyen át a legolcsóbb út vezet a gyökérhídhoz (minden nem gyökér switchnek egy van). Költség: 1 Gbit/s = 4, 100 Mbit/s = 19.',
          'kijelölt port (designated) – egy szakaszon (kábelen) az a port, amelyik a legjobb utat kínálja a gyökérhez; ez továbbít.',
          'alternatív port (alternate) – a blokkolt port: ha a gyökérport kiesik, ő veszi át. Háromszögben egy ilyen van.',
        ], 'A klasszikus STP portállapotai: blocking (20 s, csak BPDU-t hallgat) → listening (15 s) → learning (15 s) → forwarding. '
          + 'Ezért tart egy változás után ~30–50 másodpercig, amíg az új fa összeáll.'],
      },
      {
        cim: 'PVST+: VLAN-onként külön fa',
        szoveg: [
          'A Cisco PVST+ minden VLAN-hoz külön feszítőfát épít, ezért a gyökeret és a blokkolt portokat VLAN-onként más-más helyre lehet tenni. '
            + 'Ebben a feladatban a kábelek mindkét VLAN-ban felváltva dolgoznak és tartalékok: ez a VLAN-onkénti terheléselosztás. '
            + 'A hátrány a terhelés: sok VLAN esetén minden VLAN-nak saját BPDU-ja és számítása van (erre találták ki az MST-t, lásd a következő feladatot).',
          'A szimulátor egyszerűsítései: az időzítők egész másodpercekre kerekítettek, az üzenetkor (message age) nincs modellezve, '
            + 'és a gyári (nem szimulált) régi feladatokban az STP ki van kapcsolva.',
        ],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'stp-1'; })[0];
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
  var VL = ['set vlans {NEV1} vlan-id {VLAN1}', 'set vlans {NEV2} vlan-id {VLAN2}'];
  var TR = VL.concat(trk(T1, '{NEV1}'), trk(T1, '{NEV2}').slice(1), trk(T2, '{NEV1}'), trk(T2, '{NEV2}').slice(1));
  var AC = acc('ge-0/0/0', '{NEV1}').concat(acc('ge-0/0/1', '{NEV2}'));
  var kiindulo = {
    PC1: f.kiindulo.PC1, PC2: f.kiindulo.PC2, PC3: f.kiindulo.PC3, PC4: f.kiindulo.PC4,
    SW1: { mac: f.kiindulo.SW1.mac, parancsok: TR.concat(AC) },
    SW2: { mac: f.kiindulo.SW2.mac, parancsok: TR },
    SW3: { mac: f.kiindulo.SW3.mac, parancsok: TR.concat(AC) },
  };
  var V = 'set protocols vstp vlan ';
  function vstp(p1, p2) {
    var ki = ['delete protocols rstp'];
    ki.push(V + '{VLAN1}' + (p1 ? ' bridge-priority ' + p1 : ''));
    ki.push(V + '{VLAN2}' + (p2 ? ' bridge-priority ' + p2 : ''));
    return konf(ki);
  }
  function Mo(e) { return { tipus: 'stp-mod', eszkoz: e, mod: 'rapid-pvst' }; }
  function Pr(e, v, n) { return { tipus: 'stp-prioritas', eszkoz: e, vlan: v, ertek: n }; }

  L('Nézd meg, melyik switch a gyökérhíd, és melyik port blokkol a hálózatban.',
    'show spanning-tree bridge: ha nincs „Root port” sor, a switch maga a gyökér. A portszerepeket a show spanning-tree interface mutatja.',
    'A Junos gyárilag RSTP-t futtat: minden VLAN-nak egyetlen közös fája van. A legkisebb MAC-című SW3 lett a gyökér, pedig ő a hozzáférési switch.',
    [['SW3', ['show spanning-tree bridge'], P('SW3', 'show spanning-tree bridge')],
      ['SW1', ['show spanning-tree interface'], P('SW1', 'show spanning-tree interface')]]);

  L('Válts VSTP-re mindhárom switchen, hogy minden VLAN-nak saját feszítőfája legyen.',
    'Töröld az rstp-t (delete protocols rstp), és vedd fel mindkét VLAN-t: set protocols vstp vlan …',
    'A VSTP VLAN-onként külön fát épít (a Cisco Rapid PVST+ megfelelője). Közös fával nem lehetne VLAN-onként más gyökeret választani.',
    ['SW1', 'SW2', 'SW3'].map(function (s) { return [s, vstp(), Mo(s)]; }));

  L('SW1 legyen a(z) {VLAN1|es} VLAN gyökérhídja (24k), és másodlagos gyökér a(z) {VLAN2|es} VLAN-ban (28k).',
    'set protocols vstp vlan … bridge-priority …; a kisebb érték nyer, 4096 többszöröse lehet.',
    'Junoson nincs „root primary” parancs: a prioritást számmal adod meg. 24k = 24576, 28k = 28672.',
    [['SW1', konf([V + '{VLAN1} bridge-priority 24k', V + '{VLAN2} bridge-priority 28k']), [Pr('SW1', '{VLAN1}', 24576), Pr('SW1', '{VLAN2}', 28672)]]]);

  L('SW2 legyen a(z) {VLAN2|es} VLAN gyökérhídja (24k), és másodlagos gyökér a(z) {VLAN1|es} VLAN-ban (28k).',
    'Ugyanaz, mint SW1-en, a két VLAN felcserélve.',
    'Ha az egyik switch kiesik, a másik mindkét VLAN gyökerét átveszi.',
    [['SW2', konf([V + '{VLAN2} bridge-priority 24k', V + '{VLAN1} bridge-priority 28k']),
      [Pr('SW2', '{VLAN2}', 24576), Pr('SW2', '{VLAN1}', 28672), { tipus: 'stp-gyoker', eszkoz: 'SW1', vlan: '{VLAN1}' }, { tipus: 'stp-gyoker', eszkoz: 'SW2', vlan: '{VLAN2}' }]]]);

  function Sz(e, p, v, szerep, allapot, szoveg, x) { return Object.assign({ tipus: 'stp-szerep', eszkoz: e, port: p, vlan: v, szerep: szerep, allapot: allapot, szoveg: szoveg }, x || {}); }
  L('Ellenőrizd, hogy a két kábelen megoszlik-e a forgalom: SW3 VLAN-onként más portját blokkolja.',
    'show spanning-tree interface: instance-onként (VLAN-onként) külön táblát ad; a blokkolt port szerepe ALT.',
    'A(z) {VLAN1|es} VLAN-ban az SW2 felőli (ge-0/0/22), a(z) {VLAN2|es} VLAN-ban az SW1 felőli (ge-0/0/23) port blokkol: mindkét kábel dolgozik.',
    [['SW3', ['show spanning-tree interface'], [Sz('SW3', T1, '{VLAN1}', 'alternativ', 'blk'), Sz('SW3', T2, '{VLAN2}', 'alternativ', 'blk'), P('SW3', 'show spanning-tree interface')]]]);

  L('PC1 és PC3, illetve PC2 és PC4 érjék el egymást: a blokkolás nem szakíthatja meg a hálózatot.',
    'Ha az első ping elvész, az ARP miatt lehet: próbáld újra.',
    'A blokkolt port csak a hurkot szünteti meg, az elérhetőség megmarad.',
    [['PC1', ['ping 192.168.{VLAN1}.{H3}'], P('PC1', 'ping')], ['PC2', ['ping 192.168.{VLAN2}.{H4}'], P('PC2', 'ping')]]);

  var celok = [
    G(Mo('SW1'), 'SW1: VSTP fut'), G(Mo('SW2'), 'SW2: VSTP fut'), G(Mo('SW3'), 'SW3: VSTP fut'),
  ].concat(f.celok.map(function (c) {
    var x = Object.assign({}, c);
    if (x.port) x.port = x.port === 'GigabitEthernet0/1' ? T1 : T2;
    if (x.szoveg) x.szoveg = x.szoveg.replace('Gi0/1', T1).replace('Gi0/2', T2).replace('root primary, ', '').replace('root secondary, ', '');
    return x;
  }));
  kesz(PM, {
    kiindulo: kiindulo,
    celok: celok,
    cim: 'VSTP és a gyökérhíd beállítása',
    leiras: [
      f.leiras[0],
      'A Junos gyárilag RSTP-t futtat, egyetlen közös fával, és a gyökér a legkisebb MAC-című switch lett: a hozzáférési SW3. A feladatod: válts VSTP-re, és VLAN-onként te jelöld ki a gyökérhidat.',
      f.leiras[2],
    ],
    magyarazat: [
      f.magyarazat[0],
      { cim: 'A gyökérhíd és a prioritás', szoveg: ['A gyökér a legkisebb azonosítójú (prioritás + MAC-cím) switch. Az alap prioritás 32768, VSTP-ben ehhez hozzáadódik a VLAN száma. A gyökeret ne a véletlen döntse el: az elosztó rétegbe való.'] },
      { cim: 'RSTP, VSTP, MSTP', szoveg: [['RSTP: egy közös fa minden VLAN-nak (Junos alapértelmezés)', 'VSTP: VLAN-onként külön fa – terheléselosztás, de sok VLAN-nál nagy terhelés', 'MSTP: néhány példány, mindegyikhez több VLAN']] },
    ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
