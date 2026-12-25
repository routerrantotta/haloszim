/*
 * Haloszim feladat: STP – PortFast, BPDU Guard és a többi védelem (stp-3)
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 * A feszítőfa (STP) ebben a feladatban szimulált: stp: true (lásd src/mag/stp.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'stp-3',
    tipus: 'STP – Cisco IOS',
    cim: 'PortFast, BPDU Guard és a többi védelem',
    szint: 'haladó',
    stp: true,
    // Véletlen adatok (gyakorló és vizsga mód) – lásd vlan-1.js és src/feladat/veletlen.js.
    valtozok: {
      VLAN1: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      REC: { tipus: 'lista', alap: 30, lista: [30, 45, 60, 90, 120] },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
      H3: { tipus: 'szam', alap: 13, min: 2, max: 250, kulonbozik: ['H1'] },
      H4: { tipus: 'szam', alap: 14, min: 2, max: 250, kulonbozik: ['H2'] },
    },
    leiras: [
      'A három switch háromszögben van összekötve, és már Rapid PVST+ fut rajtuk: SW1 a gyökérhíd. A feszítőfa tehát rendben van, '
        + 'de egy hozzáférési hálózatban a legtöbb baj nem a switchek között, hanem a végpontoknál keletkezik: valaki egy '
        + 'mini-switchet dug a falba, két faliportot összeköt egy kábellel, vagy egy ismeretlen switch jobb prioritással jelentkezik a hálózatba.',
      'A feladatod a védelmek beállítása: PortFast a végpontoknak, BPDU Guard, amelyik letiltja azt a portot, ahová nem szabadna BPDU-nak '
        + 'érkeznie, Root Guard, amelyik megvédi a gyökérhidat, és Loop Guard a felfelé vezető kábelekre. '
        + 'SW3-on valaki már egy patch-kábellel összekötötte a Fa0/10 és Fa0/12 faliportot, úgy, hogy ez észrevétlen maradt.',
      'A switchek VLAN-ja, a trunkok és a PC-k portjai és IP-címei már be vannak állítva (lásd a címtervet).',
    ],
    lepesek: [
      {
        cel: 'Nézd meg SW3-on, hogyan viselkedik a hálózat a két összekötött faliporttal: melyik port hol blokkol?',
        parancsok: 'SW3: `show spanning-tree vlan {VLAN1}`',
        tippek: ['A patch-kábellel összekötött két port közül az egyik „Back” (backup) szerepű lesz, a másik kijelölt (designated).'],
      },
      {
        cel: 'SW1 és SW2 végponti portjain legyen PortFast, és mindenhol legyen BPDU Guard a PortFast portokon.',
        parancsok: 'SW1 és SW2: `spanning-tree portfast default`, `spanning-tree portfast bpduguard default`',
        tippek: [
          'A `portfast default` csak az access portokra hat; a trunkokra nem.',
          'A PortFast portnak azonnal továbbít (nem várja ki a listening és learning fázist), de ha BPDU érkezik rá, kilép belőle.',
        ],
      },
      {
        cel: 'SW3-on ugyanezt állítsd be, és figyeld meg, hogy a BPDU Guard letiltja a patch-kábellel összekötött portot.',
        parancsok: 'SW3: `spanning-tree portfast default`, `spanning-tree portfast bpduguard default`; majd `show interfaces status`',
        tippek: [
          'A port „err-disabled” lesz: hiba miatt a switch letiltotta. A napló is jelzi („%SPANTREE-2-BLOCK_BPDUGUARD”).',
          'Az egyik portra a másik BPDU-ja érkezik, ezért az egyik tiltódik le.',
        ],
      },
      {
        cel: 'A letiltott portokat a switch {REC} másodperc múlva magától próbálja újra engedélyezni (a hibás kábel miatt újra letiltja).',
        parancsok: 'SW3: `errdisable recovery cause bpduguard`, `errdisable recovery interval {REC}`',
        tippek: [
          'A helyreállítás csak akkor hasznos, ha a hibát (a kábelt) közben kijavították.',
          'Az interfész kézzel is visszaállítható: `shutdown`, majd `no shutdown`.',
        ],
      },
      {
        cel: 'SW1 és SW2 a SW3 felé néző portján legyen Root Guard, hogy SW3 sose válhasson gyökérré.',
        parancsok: 'SW1: `interface gi0/2`, `spanning-tree guard root`; SW2: `interface gi0/2`, `spanning-tree guard root`',
        tippek: [
          'A Root Guard azon a porton hasznos, amelyen túl olyan switch van, amely nem lehet gyökér.',
          'Ha jobb BPDU érkezik a védett portra, a port „root-inconsistent” állapotba kerül és blokkol, amíg a jobb BPDU-k elmaradnak.',
        ],
      },
      {
        cel: 'Próbáld ki a Root Guardot: SW3 kapjon jobb prioritást ({VLAN1|es} VLAN), és nézd meg, hogy SW1 és SW2 védett portja blokkol; utána állítsd vissza.',
        parancsok: 'SW3: `spanning-tree vlan {VLAN1} priority 0`; SW1: `show spanning-tree inconsistentports`; SW3: `no spanning-tree vlan {VLAN1} priority`',
        tippek: [
          'Priority 0 mindenkinél jobb: SW3 gyökér akarna lenni. A védett portok blokkolnak (BKN*), a gyökér SW1 marad.',
          'A próba után a prioritást vissza kell állítani, különben SW3 le marad a hálózatról.',
        ],
      },
      {
        cel: 'SW3 két felfelé vezető portján legyen Loop Guard: ha a BPDU-k elmaradnak (egyirányú link), a port ne válhasson kijelöltté.',
        parancsok: 'SW3: `interface range gi0/1 - 2`, `spanning-tree guard loop`',
        tippek: ['A Loop Guard a gyökér- és alternatív porton véd az egyirányú kábelhibák (BPDU elmarad, de a link él) ellen.'],
      },
      {
        cel: 'SW2 Fa0/2 portján (nyomtató) ne menjenek BPDU-k: kapcsold be a BPDU Filtert.',
        parancsok: 'SW2: `interface fa0/2`, `spanning-tree bpdufilter enable`',
        tippek: ['A BPDU Filter nem küld és nem fogad BPDU-t a porton – ezzel a Guard sem látja. Használd óvatosan!'],
      },
      {
        cel: 'Ellenőrizd, hogy a hálózat működik: PC1 eléri PC3-at, PC2 eléri PC1-et.',
        parancsok: 'PC1: `ping 192.168.{VLAN1}.{H3}`; PC2: `ping 192.168.{VLAN1}.{H1}`',
        tippek: ['Ha SW3 még le van szakadva, nézd meg, nem maradt-e rajta a 0-s prioritás.'],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW3',
        szoveg: 'Kezdjük SW3-mal: kattints rá.',
        miert: 'SW3-on valaki két faliportot összekötött egy kábellel. Nézzük meg, mit csinál ezzel a feszítőfa.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW3' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'Írd be: `enable`, majd `show spanning-tree vlan {VLAN1}`.',
        miert: 'A Fa0/10 és Fa0/12 egy kábellel össze van kötve: az egyik port a saját BPDU-ját hallja vissza a másikon, ezért az egyik kijelölt (Desg), '
          + 'a másik tartalék (Back, blokkolt). A hurok tehát nem okoz vihart – de csak azért, mert az STP még dolgozik rajta. '
          + 'Egy végpont (PC) ide kötve is fél perces várakozás lenne.',
        be: ['enable', 'show spanning-tree vlan {VLAN1}'],
        kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'spanning-tree', 'vlan'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `enable`, `configure terminal`, `spanning-tree portfast default`, `spanning-tree portfast bpduguard default`.',
        miert: 'A `portfast default` minden access portot élporttá tesz (a trunkokat nem): a végpontok azonnal kapnak linket. '
          + 'A `portfast bpduguard default` pedig minden PortFast porton bekapcsolja a BPDU Guardot: ha egy ilyen portra BPDU érkezik, '
          + 'vagyis valaki switchet kötött oda, a port err-disabled lesz.',
        be: ['enable', 'configure terminal', 'spanning-tree portfast default', 'spanning-tree portfast bpduguard default'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'SW1', port: 'FastEthernet0/1' },
          { tipus: 'stp-guard', eszkoz: 'SW1', port: 'FastEthernet0/1', vedelem: 'bpduguard' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n ugyanez: `enable`, `configure terminal`, `spanning-tree portfast default`, `spanning-tree portfast bpduguard default`.',
        miert: 'Ugyanaz a két globális parancs minden hozzáférési switchen. Az interfészenként külön beállítás hosszabb és könnyű kihagyni.',
        be: ['enable', 'configure terminal', 'spanning-tree portfast default', 'spanning-tree portfast bpduguard default'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'SW2', port: 'FastEthernet0/1' },
          { tipus: 'stp-guard', eszkoz: 'SW2', port: 'FastEthernet0/1', vedelem: 'bpduguard' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on: `configure terminal`, `spanning-tree portfast default`, `spanning-tree portfast bpduguard default`.',
        miert: 'Most a két faliport is élporttá lett, és mindkettő továbbít. Az egyik BPDU-ja megérkezik a másikra – és a BPDU Guard azonnal letiltja a portot. '
          + 'A switch naplóban jelzi, a hurok ezzel megszűnik, mielőtt vihart okozna.',
        be: ['configure terminal', 'spanning-tree portfast default', 'spanning-tree portfast bpduguard default'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'SW3', port: 'FastEthernet0/1' },
          { tipus: 'stp-hibaport', eszkoz: 'SW3', portok: ['FastEthernet0/10', 'FastEthernet0/12'], volt: true },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: '`end`, majd `show interfaces status`.',
        miert: 'Az egyik faliport „err-disabled” állapotú: ezt a switch hiba miatt tiltotta le. Magától nem lép ki belőle, amíg valaki be nem avatkozik.',
        be: ['end', 'show interfaces status'],
        kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'interfaces', 'status'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: '`configure terminal`, `errdisable recovery cause bpduguard`, `errdisable recovery interval {REC}`.',
        miert: 'Az automatikus helyreállítás {REC} másodperc múlva újra engedélyezi a portot. Ha a hiba (a kábel) megvan, a port újra letiltódik – '
          + 'ezért a helyreállítás csak javított hiba után hasznos. A `show errdisable recovery` mutatja a hátralévő időt.',
        be: ['configure terminal', 'errdisable recovery cause bpduguard', 'errdisable recovery interval {REC}', 'end'],
        kesz: { tipus: 'stp-guard', eszkoz: 'SW3', vedelem: 'errdisable-recovery' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `configure terminal`, `interface gi0/2`, `spanning-tree guard root`, `end`.',
        miert: 'A Root Guard azon a porton véd, amelyen túl nem lehet gyökér: ha onnan jobb BPDU jön, a port blokkol (root-inconsistent), '
          + 'a gyökér SW1 marad. SW1 Gi0/2 az SW3 felé vezet.',
        be: ['configure terminal', 'interface gi0/2', 'spanning-tree guard root', 'end'],
        kesz: { tipus: 'stp-guard', eszkoz: 'SW1', port: 'GigabitEthernet0/2', vedelem: 'rootguard' },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `configure terminal`, `interface gi0/2`, `spanning-tree guard root`, `end`.',
        miert: 'SW2 Gi0/2 is az SW3 felé néz. Ez most alternatív (blokkolt) port, de a védelem ott is kell: ha SW1 kiesik, ez a port lesz az út.',
        be: ['configure terminal', 'interface gi0/2', 'spanning-tree guard root', 'end'],
        kesz: { tipus: 'stp-guard', eszkoz: 'SW2', port: 'GigabitEthernet0/2', vedelem: 'rootguard' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'A próba: SW3-on `configure terminal`, `spanning-tree vlan {VLAN1} priority 0`.',
        miert: 'SW3 prioritása 0: mindenkinél jobb, gyökér akarna lenni (egy rosszul beállított vagy idegen switch viselkedése). '
          + 'A védett portok nem fogadják el: root-inconsistent állapotba kerülnek, és SW3 elszigetelődik – a hálózat többi része nem látja kárát.',
        be: ['configure terminal', 'spanning-tree vlan {VLAN1} priority 0'],
        kesz: [
          { tipus: 'stp-szerep', eszkoz: 'SW1', port: 'GigabitEthernet0/2', vlan: '{VLAN1}', inkonzisztens: 'root' },
          { tipus: 'stp-szerep', eszkoz: 'SW2', port: 'GigabitEthernet0/2', vlan: '{VLAN1}', inkonzisztens: 'root' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `enable`, `show spanning-tree inconsistentports`.',
        miert: 'A „Root Inconsistent” sor mutatja a védelem által blokkolt portot. A gyökér SW1 maradt – ezt a `show spanning-tree vlan {VLAN1}` is mutatja.',
        be: ['end', 'show spanning-tree inconsistentports'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'spanning-tree', 'inconsistentports'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'Állítsd vissza: `no spanning-tree vlan {VLAN1} priority`.',
        miert: 'Amint SW3 már nem küld jobb BPDU-t, a Root Guard magától feloldja a portot („ROOTGUARD_UNBLOCK”), és a fa visszaáll.',
        be: ['no spanning-tree vlan {VLAN1} priority', 'end'],
        kesz: [
          { tipus: 'stp-gyoker', eszkoz: 'SW1', vlan: '{VLAN1}' },
          { tipus: 'stp-szerep', eszkoz: 'SW1', port: 'GigabitEthernet0/2', vlan: '{VLAN1}', szerep: 'kijelolt', allapot: 'fwd' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: '`configure terminal`, `interface range gi0/1 - 2`, `spanning-tree guard loop`, `end`.',
        miert: 'A Loop Guard azt védi, hogy egy port tévedésből ne váljon kijelöltté. Ha egy blokkolt vagy gyökérport BPDU-ja elmarad (pl. egyirányú link), '
          + 'a nélküle kijelöltnek hinné magát, és hurkot csinálna – a Loop Guard ilyenkor „loop-inconsistent” állapotban tartja.',
        be: ['configure terminal', 'interface range gi0/1 - 2', 'spanning-tree guard loop', 'end'],
        kesz: [
          { tipus: 'stp-guard', eszkoz: 'SW3', port: 'GigabitEthernet0/1', vedelem: 'loopguard' },
          { tipus: 'stp-guard', eszkoz: 'SW3', port: 'GigabitEthernet0/2', vedelem: 'loopguard' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `configure terminal`, `interface fa0/2`, `spanning-tree bpdufilter enable`, `end`.',
        miert: 'A BPDU Filter elnémítja a portot: nem küld, és nem fogad BPDU-t, így a BPDU Guard sem lát semmit. '
          + 'Ott használd, ahol feltétlenül kell (pl. két külön STP-tartomány határán), mert elrejti a hurkot.',
        be: ['configure terminal', 'interface fa0/2', 'spanning-tree bpdufilter enable', 'end'],
        kesz: { tipus: 'stp-guard', eszkoz: 'SW2', port: 'FastEthernet0/2', vedelem: 'bpdufilter' },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{VLAN1}.{H3}` (PC3).',
        miert: 'A hálózat a védelmek után is működik: a forgalom SW1 és SW3 között megy, a hurok megszűnt.',
        be: ['ping 192.168.{VLAN1}.{H3}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a védelmeket, a letiltott portot és a gyökérhíd helyét nézi, és pinggel igazolja, hogy a hálózat működik.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{VLAN1}.{H2}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW2 Fa0/1' },
      { eszkoz: 'PC3', ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW3 Fa0/1' },
      { eszkoz: 'PC4', ip: '192.168.{VLAN1}.{H4}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW2 Fa0/2 (nyomtató)' },
    ],
    topologia: {
      meret: { szel: 1090, mag: 420 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
        { nev: 'SW2', tipus: 'switch', x: 389, y: 70 },
        { nev: 'SW3', tipus: 'switch', x: 748, y: 70 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 389, y: 270 },
        { nev: 'PC4', tipus: 'pc', x: 559, y: 270 },
        { nev: 'PC3', tipus: 'pc', x: 748, y: 270 },
      ],
      kabelek: [
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW2', 'FastEthernet0/1', 'PC2', 'FastEthernet0'],
        ['SW2', 'FastEthernet0/2', 'PC4', 'FastEthernet0'],
        ['SW3', 'FastEthernet0/1', 'PC3', 'FastEthernet0'],
        ['SW3', 'FastEthernet0/10', 'SW3', 'FastEthernet0/12'],
        ['SW1', 'GigabitEthernet0/1', 'SW2', 'GigabitEthernet0/1'],
        ['SW2', 'GigabitEthernet0/2', 'SW3', 'GigabitEthernet0/1'],
        ['SW3', 'GigabitEthernet0/2', 'SW1', 'GigabitEthernet0/2'],
      ],
    },
    kiindulo: {
      PC1: { ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0' },
      PC2: { ip: '192.168.{VLAN1}.{H2}', maszk: '255.255.255.0' },
      PC3: { ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0' },
      PC4: { ip: '192.168.{VLAN1}.{H4}', maszk: '255.255.255.0' },
      SW1: {
        mac: '020000000300', vtp: { mod: 'transparent' }, vlanok: { '{VLAN1}': 'ADAT' },
        stp: { mod: 'rapid-pvst', vlanPrio: { 1: 4096, '{VLAN1}': 4096 } },
        portok: { 'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' }, 'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' } },
      },
      SW2: {
        mac: '020000000200', vtp: { mod: 'transparent' }, vlanok: { '{VLAN1}': 'ADAT' }, stp: { mod: 'rapid-pvst' },
        portok: {
          'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' }, 'FastEthernet0/2': { mod: 'access', accessVlan: '{VLAN1}' },
          'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' },
        },
      },
      SW3: {
        mac: '020000000100', vtp: { mod: 'transparent' }, vlanok: { '{VLAN1}': 'ADAT' }, stp: { mod: 'rapid-pvst' },
        portok: {
          'FastEthernet0/1': { mod: 'access', accessVlan: '{VLAN1}' },
          'FastEthernet0/10': { mod: 'access', accessVlan: '{VLAN1}' }, 'FastEthernet0/12': { mod: 'access', accessVlan: '{VLAN1}' },
          'GigabitEthernet0/1': { mod: 'trunk' }, 'GigabitEthernet0/2': { mod: 'trunk' },
        },
      },
    },
    celok: [
      { tipus: 'stp-edge', eszkoz: 'SW1', port: 'FastEthernet0/1', szoveg: 'SW1 Fa0/1 (PC1): PortFast' },
      { tipus: 'stp-edge', eszkoz: 'SW2', port: 'FastEthernet0/1', szoveg: 'SW2 Fa0/1 (PC2): PortFast' },
      { tipus: 'stp-edge', eszkoz: 'SW3', port: 'FastEthernet0/1', szoveg: 'SW3 Fa0/1 (PC3): PortFast' },
      { tipus: 'stp-guard', eszkoz: 'SW1', port: 'FastEthernet0/1', vedelem: 'bpduguard', szoveg: 'SW1 Fa0/1: BPDU Guard' },
      { tipus: 'stp-guard', eszkoz: 'SW2', port: 'FastEthernet0/1', vedelem: 'bpduguard', szoveg: 'SW2 Fa0/1: BPDU Guard' },
      { tipus: 'stp-guard', eszkoz: 'SW3', port: 'FastEthernet0/1', vedelem: 'bpduguard', szoveg: 'SW3 Fa0/1: BPDU Guard' },
      { tipus: 'stp-hibaport', eszkoz: 'SW3', portok: ['FastEthernet0/10', 'FastEthernet0/12'], volt: true, szoveg: 'SW3: a patch-kábellel összekötött faliport(ok) egyike letiltódott a BPDU Guard miatt (err-disabled)' },
      { tipus: 'stp-guard', eszkoz: 'SW3', vedelem: 'errdisable-recovery', szoveg: 'SW3: errdisable recovery a BPDU Guard miatt letiltott portokra' },
      { tipus: 'stp-guard', eszkoz: 'SW1', port: 'GigabitEthernet0/2', vedelem: 'rootguard', szoveg: 'SW1 Gi0/2 (SW3 felé): Root Guard' },
      { tipus: 'stp-guard', eszkoz: 'SW2', port: 'GigabitEthernet0/2', vedelem: 'rootguard', szoveg: 'SW2 Gi0/2 (SW3 felé): Root Guard' },
      { tipus: 'stp-guard', eszkoz: 'SW3', port: 'GigabitEthernet0/1', vedelem: 'loopguard', szoveg: 'SW3 Gi0/1: Loop Guard' },
      { tipus: 'stp-guard', eszkoz: 'SW3', port: 'GigabitEthernet0/2', vedelem: 'loopguard', szoveg: 'SW3 Gi0/2: Loop Guard' },
      { tipus: 'stp-guard', eszkoz: 'SW2', port: 'FastEthernet0/2', vedelem: 'bpdufilter', szoveg: 'SW2 Fa0/2 (nyomtató): BPDU Filter' },
      { tipus: 'stp-gyoker', eszkoz: 'SW1', vlan: '{VLAN1}', szoveg: 'A(z) {VLAN1|es} VLAN gyökérhídja SW1 maradt (a próba prioritása vissza van állítva)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC1', vart: true, szoveg: 'Ping PC2 → PC1 megy' },
      {
        tipus: 'stp-szerep', eszkoz: 'SW1', port: 'GigabitEthernet0/2', vlan: '{VLAN1}', szerep: 'kijelolt', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: SW1 Gi0/2 nem root-inconsistent: továbbít (SW3 prioritása vissza van állítva)',
      },
    ],
    magyarazat: [
      {
        cim: 'PortFast: azonnali port a végpontoknak',
        szoveg: [
          'A klasszikus STP-ben egy új port blocking → listening → learning állapotokon megy át, mielőtt továbbítana: ~30 másodperc. '
            + 'A végpont (PC, nyomtató) mögött nem lehet hurok, ezért ezt a várakozást a PortFast kihagyja: a port azonnal továbbít. '
            + 'Rapid PVST+-ban az élport (edge port) ugyanez, és a Cisco ezt is PortFast néven állítja.',
          'Ha PortFast portra BPDU érkezik, a port kilép az élport állapotból, és normál STP-portként folytatja: ez az első védelem a tévedés ellen. '
            + 'Trunk porton a PortFast nem hat (a `spanning-tree portfast default` csak az access portokat teszi élporttá).',
        ],
      },
      {
        cim: 'BPDU Guard, Root Guard, Loop Guard, BPDU Filter',
        szoveg: [[
          'BPDU Guard – a PortFast porton megjelenő BPDU azt jelenti, hogy valaki switchet kötött oda: a port err-disabled lesz. Az `errdisable recovery` bizonyos idő után újra engedélyezi.',
          'Root Guard – a porton túli switch nem lehet gyökér: jobb BPDU esetén a port root-inconsistent állapotba kerül és blokkol; ha megszűnik a jobb BPDU, magától helyreáll.',
          'Loop Guard – a gyökér- és az alternatív porton véd az egyirányú link ellen: ha a BPDU elmarad, a port nem kerül forwardingba, hanem loop-inconsistent lesz.',
          'BPDU Filter – a port nem küld és nem fogad BPDU-t. Hatástalanítja a feszítőfát a porton, ezért ritkán és tudatosan használd.',
        ]],
      },
      {
        cim: 'Mikor melyiket?',
        szoveg: [
          'Hozzáférési (végponti) portokra: PortFast + BPDU Guard. A gyökértől lefelé néző portokra, ahová nem engedsz gyökeret: Root Guard. '
            + 'Az elosztó–hozzáférési felfelé vezető kábelekre: Loop Guard (és UDLD). A BPDU Filtert csak kivételes helyre.',
          'A szimulátor egyszerűsítései: a Loop Guard-ot nem lehet egyirányú kábelhibával kipróbálni (a link mindig kétirányú), ezért itt csak a beállítását ellenőrizzük; '
            + 'az UDLD nincs szimulálva. A BPDU Guard hatására a port állapota „err-disabled”, az `errdisable recovery` a megadott idő után visszakapcsolja.',
        ],
      },
    ],
    gyartok: {
      juniper: {
        leiras: [
          'Három Juniper EX switch háromszögben van összekötve, és RSTP fut rajtuk: SW1 a gyökérhíd. A feszítőfa rendben van, de egy hozzáférési hálózatban a legtöbb baj a végpontoknál keletkezik: valaki switchet dug a falba, két faliportot összeköt, vagy egy ismeretlen switch jobb prioritással jelentkezik.',
          'A feladatod a védelmek beállítása: élport (edge) a végpontoknak, BPDU-védelem, root protection (no-root-port) a gyökérhíd védelmére, és loop protection (bpdu-timeout-action block) a felfelé vezető kábelekre. SW3-on valaki egy patch-kábellel összekötötte a ge-0/0/10 és ge-0/0/12 faliportot.',
          'A VLAN, a trunkok és a PC-k IP-címei már be vannak állítva (lásd a címtervet).',
        ],
        lepesek: [
          {
            cel: 'Nézd meg SW3-on, hogyan viselkedik a hálózat a két összekötött faliporttal.',
            parancsok: 'SW3: `show spanning-tree interface`',
            tippek: ['A patch-kábellel összekötött két port közül az egyik BKUP (backup) szerepű, a másik DESG.'],
          },
          {
            cel: 'SW1 és SW2 PC-s portja (ge-0/0/1) legyen élport, BPDU-védelemmel.',
            parancsok: 'SW1 és SW2: `set protocols rstp interface ge-0/0/1 edge`, `set protocols rstp bpdu-block-on-edge`, `commit`',
            tippek: ['Junoson portonként jelölöd ki az élportot, a BPDU-védelmet pedig egyszerre minden élportra kapcsolod be.'],
          },
          {
            cel: 'SW3-on legyen élport a ge-0/0/1, ge-0/0/10 és ge-0/0/12, BPDU-védelemmel – és figyeld meg, hogy az egyik faliport letiltódik.',
            parancsok: 'SW3: három `set protocols rstp interface … edge`, `set protocols rstp bpdu-block-on-edge`, `commit`, `run show spanning-tree interface`',
            tippek: ['Az egyik faliportra a másik BPDU-ja érkezik, ezért tiltódik le.', 'Kézzel a `clear error bpdu interface ge-0/0/10` kapcsolja vissza.'],
          },
          {
            cel: 'A letiltott port {REC} másodperc múlva magától kapcsoljon vissza.',
            parancsok: 'SW3: `set protocols layer2-control bpdu-block disable-timeout {REC}`, `commit`',
            tippek: ['A beállítás a `protocols layer2-control` alatt van, nem az rstp alatt.', 'Ha a hibás kábel még bent van, a port újra letiltódik.'],
          },
          {
            cel: 'SW1 és SW2 a SW3 felé néző portján (ge-0/0/23) legyen root protection.',
            parancsok: 'SW1 és SW2: `set protocols rstp interface ge-0/0/23 no-root-port`, `commit`',
            tippek: ['Ezen a porton túl olyan switch van, amely nem lehet gyökér.', 'Ha jobb BPDU érkezik rá, a port blokkol (root-inconsistent).'],
          },
          {
            cel: 'Próbáld ki: SW3 kapjon 0-s prioritást, nézd meg SW1-en a védett portot, majd állítsd vissza.',
            parancsok: 'SW3: `set protocols rstp bridge-priority 0`, `commit`; SW1: `show spanning-tree interface`; SW3: `delete protocols rstp bridge-priority`, `commit`',
            tippek: ['A 0 mindenkinél jobb: SW3 gyökér akarna lenni.', 'A próba után a prioritást vissza kell állítani.'],
          },
          {
            cel: 'SW3 két felfelé vezető portján (ge-0/0/22, ge-0/0/23) legyen loop protection.',
            parancsok: 'SW3: `set protocols rstp interface ge-0/0/22 bpdu-timeout-action block` (a ge-0/0/23-on is), `commit`',
            tippek: ['Ha a BPDU-k elmaradnak (egyirányú link), a port nem válhat kijelöltté.'],
          },
          {
            cel: 'SW2 ge-0/0/2 portján (nyomtató) ne menjenek BPDU-k: kapcsold ki rajta a feszítőfát.',
            parancsok: 'SW2: `set protocols rstp interface ge-0/0/2 disable`, `commit`',
            tippek: ['Junoson ez a BPDU Filter megfelelője. Óvatosan használd: a port védtelen marad a hurok ellen.'],
          },
          {
            cel: 'Ellenőrizd, hogy a hálózat működik: PC1 eléri PC3-at, PC2 eléri PC1-et.',
            parancsok: 'PC1: `ping 192.168.{VLAN1}.{H3}`; PC2: `ping 192.168.{VLAN1}.{H1}`',
            tippek: ['Ha SW3 leszakadt, nézd meg, nem maradt-e rajta a 0-s prioritás.'],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz',
            eszkoz: 'SW3',
            szoveg: 'Kezdjük SW3-mal: kattints rá.',
            miert: 'SW3-on valaki két faliportot összekötött egy kábellel. Nézzük meg, mit csinál ezzel a feszítőfa.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'SW3' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'Írd be: `show spanning-tree interface`.',
            miert: 'A ge-0/0/10 és ge-0/0/12 egy kábellel össze van kötve: az egyik DESG, a másik BKUP (blokkolt). Most nem okoz vihart, mert a feszítőfa dolgozik rajta.',
            be: ['show spanning-tree interface'],
            kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'spanning-tree', 'interface'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW1',
            szoveg: 'SW1-en: `configure`, `set protocols rstp interface ge-0/0/1 edge`, `set protocols rstp bpdu-block-on-edge`, `commit and-quit`.',
            miert: 'Az edge a végponti port (Ciscón PortFast). A `bpdu-block-on-edge` minden élportot letilt, ha BPDU érkezik rá (Ciscón BPDU Guard).',
            be: ['configure', 'set protocols rstp interface ge-0/0/1 edge', 'set protocols rstp bpdu-block-on-edge', 'commit and-quit'],
            kesz: [{ tipus: 'stp-edge', eszkoz: 'SW1', port: 'ge-0/0/1' }, { tipus: 'stp-guard', eszkoz: 'SW1', port: 'ge-0/0/1', vedelem: 'bpduguard' }],
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'SW2-n ugyanez: `configure`, `set protocols rstp interface ge-0/0/1 edge`, `set protocols rstp bpdu-block-on-edge`, `commit and-quit`.',
            miert: 'Ugyanaz a két beállítás minden hozzáférési switchen.',
            be: ['configure', 'set protocols rstp interface ge-0/0/1 edge', 'set protocols rstp bpdu-block-on-edge', 'commit and-quit'],
            kesz: [{ tipus: 'stp-edge', eszkoz: 'SW2', port: 'ge-0/0/1' }, { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ge-0/0/1', vedelem: 'bpduguard' }],
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'SW3-on: `configure`, `set protocols rstp interface ge-0/0/1 edge`, `set protocols rstp interface ge-0/0/10 edge`, `set protocols rstp interface ge-0/0/12 edge`, `set protocols rstp bpdu-block-on-edge`, `commit and-quit`.',
            miert: 'Most a két faliport is élport. Az egyik BPDU-ja megérkezik a másikra, és a védelem letiltja a portot: a hurok megszűnik.',
            be: [
              'configure',
              'set protocols rstp interface ge-0/0/1 edge',
              'set protocols rstp interface ge-0/0/10 edge',
              'set protocols rstp interface ge-0/0/12 edge',
              'set protocols rstp bpdu-block-on-edge',
              'commit and-quit',
            ],
            kesz: [
              { tipus: 'stp-edge', eszkoz: 'SW3', port: 'ge-0/0/1' },
              { tipus: 'stp-hibaport', eszkoz: 'SW3', portok: ['ge-0/0/10', 'ge-0/0/12'], volt: true },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: '`show spanning-tree interface`.',
            miert: 'Az egyik faliport le van tiltva. Magától csak akkor jön vissza, ha időzítőt állítunk be.',
            be: ['show spanning-tree interface'],
            kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['show', 'spanning-tree', 'interface'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'SW3-on: `configure`, `set protocols layer2-control bpdu-block disable-timeout {REC}`, `commit and-quit`.',
            miert: 'A port {REC} másodperc múlva újra engedélyeződik. Ha a kábel még bent van, megint letiltódik.',
            be: ['configure', 'set protocols layer2-control bpdu-block disable-timeout {REC}', 'commit and-quit'],
            kesz: { tipus: 'stp-guard', eszkoz: 'SW3', vedelem: 'errdisable-recovery' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW1',
            szoveg: 'SW1-en: `configure`, `set protocols rstp interface ge-0/0/23 no-root-port`, `commit and-quit`.',
            miert: 'Root protection (Ciscón Root Guard): ha erről a portról jobb BPDU jön, a port blokkol, a gyökér SW1 marad.',
            be: ['configure', 'set protocols rstp interface ge-0/0/23 no-root-port', 'commit and-quit'],
            kesz: { tipus: 'stp-guard', eszkoz: 'SW1', port: 'ge-0/0/23', vedelem: 'rootguard' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'SW2-n: `configure`, `set protocols rstp interface ge-0/0/23 no-root-port`, `commit and-quit`.',
            miert: 'SW2 ge-0/0/23 is SW3 felé néz. Most blokkolt, de ha SW1 útja kiesik, ez a port élne.',
            be: ['configure', 'set protocols rstp interface ge-0/0/23 no-root-port', 'commit and-quit'],
            kesz: { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ge-0/0/23', vedelem: 'rootguard' },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'A próba SW3-on: `configure`, `set protocols rstp bridge-priority 0`, `commit and-quit`.',
            miert: 'SW3 gyökér akarna lenni (rosszul beállított vagy idegen switch). A védett portok nem fogadják el.',
            be: ['configure', 'set protocols rstp bridge-priority 0', 'commit and-quit'],
            kesz: [
              { tipus: 'stp-szerep', eszkoz: 'SW1', port: 'ge-0/0/23', inkonzisztens: 'root' },
              { tipus: 'stp-szerep', eszkoz: 'SW2', port: 'ge-0/0/23', inkonzisztens: 'root' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'SW1',
            szoveg: 'SW1-en: `show spanning-tree interface`.',
            miert: 'A ge-0/0/23 mellett a „root-inconsistent” megjegyzés mutatja, hogy a védelem blokkolja.',
            be: ['show spanning-tree interface'],
            kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'spanning-tree', 'interface'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'Állítsd vissza SW3-on: `configure`, `delete protocols rstp bridge-priority`, `commit and-quit`.',
            miert: 'Amint SW3 nem küld jobb BPDU-t, a port magától felold, és a fa visszaáll.',
            be: ['configure', 'delete protocols rstp bridge-priority', 'commit and-quit'],
            kesz: [{ tipus: 'stp-gyoker', eszkoz: 'SW1' }, { tipus: 'stp-szerep', eszkoz: 'SW1', port: 'ge-0/0/23', szerep: 'kijelolt', allapot: 'fwd' }],
          },
          {
            hol: 'terminal',
            eszkoz: 'SW3',
            szoveg: 'SW3 felfelé vezető portjai: `configure`, `set protocols rstp interface ge-0/0/22 bpdu-timeout-action block`, `set protocols rstp interface ge-0/0/23 bpdu-timeout-action block`, `commit and-quit`.',
            miert: 'Loop protection (Ciscón Loop Guard): ha a BPDU elmarad, a port blokkolva marad, nem lesz kijelölt.',
            be: [
              'configure',
              'set protocols rstp interface ge-0/0/22 bpdu-timeout-action block',
              'set protocols rstp interface ge-0/0/23 bpdu-timeout-action block',
              'commit and-quit',
            ],
            kesz: [
              { tipus: 'stp-guard', eszkoz: 'SW3', port: 'ge-0/0/22', vedelem: 'loopguard' },
              { tipus: 'stp-guard', eszkoz: 'SW3', port: 'ge-0/0/23', vedelem: 'loopguard' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'SW2',
            szoveg: 'SW2-n a nyomtató portja: `configure`, `set protocols rstp interface ge-0/0/2 disable`, `commit and-quit`.',
            miert: 'A porton nem fut feszítőfa: nem küld és nem fogad BPDU-t (Ciscón BPDU Filter). Ott használd, ahol feltétlenül kell.',
            be: ['configure', 'set protocols rstp interface ge-0/0/2 disable', 'commit and-quit'],
            kesz: { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ge-0/0/2', vedelem: 'bpdufilter' },
          },
          {
            hol: 'terminal',
            eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{VLAN1}.{H3}` (PC3).',
            miert: 'A hálózat a védelmek után is működik.',
            be: ['ping 192.168.{VLAN1}.{H3}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a védelmeket, a letiltott portot és a gyökérhíd helyét nézi, és pinggel igazolja, hogy a hálózat működik.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW1 ge-0/0/1' },
          { eszkoz: 'PC2', ip: '192.168.{VLAN1}.{H2}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW2 ge-0/0/1' },
          { eszkoz: 'PC3', ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW3 ge-0/0/1' },
          { eszkoz: 'PC4', ip: '192.168.{VLAN1}.{H4}', maszk: '255.255.255.0', vlan: '{VLAN1}', hova: 'SW2 ge-0/0/2 (nyomtató)' },
        ],
        topologia: {
          meret: { szel: 1090, mag: 420 },
          eszkozok: [
            { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
            { nev: 'SW2', tipus: 'switch', x: 389, y: 70 },
            { nev: 'SW3', tipus: 'switch', x: 748, y: 70 },
            { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
            { nev: 'PC2', tipus: 'pc', x: 389, y: 270 },
            { nev: 'PC4', tipus: 'pc', x: 559, y: 270 },
            { nev: 'PC3', tipus: 'pc', x: 748, y: 270 },
          ],
          kabelek: [
            ['SW1', 'ge-0/0/1', 'PC1', 'FastEthernet0'],
            ['SW2', 'ge-0/0/1', 'PC2', 'FastEthernet0'],
            ['SW2', 'ge-0/0/2', 'PC4', 'FastEthernet0'],
            ['SW3', 'ge-0/0/1', 'PC3', 'FastEthernet0'],
            ['SW3', 'ge-0/0/10', 'SW3', 'ge-0/0/12'],
            ['SW1', 'ge-0/0/22', 'SW2', 'ge-0/0/22'],
            ['SW2', 'ge-0/0/23', 'SW3', 'ge-0/0/22'],
            ['SW3', 'ge-0/0/23', 'SW1', 'ge-0/0/23'],
          ],
        },
        kiindulo: {
          PC1: { ip: '192.168.{VLAN1}.{H1}', maszk: '255.255.255.0' },
          PC2: { ip: '192.168.{VLAN1}.{H2}', maszk: '255.255.255.0' },
          PC3: { ip: '192.168.{VLAN1}.{H3}', maszk: '255.255.255.0' },
          PC4: { ip: '192.168.{VLAN1}.{H4}', maszk: '255.255.255.0' },
          SW1: {
            mac: '020000000300',
            parancsok: [
              'set vlans ADAT vlan-id {VLAN1}',
              'set interfaces ge-0/0/1 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/22 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ge-0/0/22 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/23 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ge-0/0/23 unit 0 family ethernet-switching vlan members ADAT',
              'set protocols rstp bridge-priority 4k',
            ],
          },
          SW2: {
            mac: '020000000200',
            parancsok: [
              'set vlans ADAT vlan-id {VLAN1}',
              'set interfaces ge-0/0/1 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/2 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/22 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ge-0/0/22 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/23 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ge-0/0/23 unit 0 family ethernet-switching vlan members ADAT',
            ],
          },
          SW3: {
            mac: '020000000100',
            parancsok: [
              'set vlans ADAT vlan-id {VLAN1}',
              'set interfaces ge-0/0/1 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/10 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/12 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/22 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ge-0/0/22 unit 0 family ethernet-switching vlan members ADAT',
              'set interfaces ge-0/0/23 unit 0 family ethernet-switching interface-mode trunk',
              'set interfaces ge-0/0/23 unit 0 family ethernet-switching vlan members ADAT',
            ],
          },
        },
        celok: [
          { tipus: 'stp-edge', eszkoz: 'SW1', port: 'ge-0/0/1', szoveg: 'SW1 ge-0/0/1: edge' },
          { tipus: 'stp-edge', eszkoz: 'SW2', port: 'ge-0/0/1', szoveg: 'SW2 ge-0/0/1: edge' },
          { tipus: 'stp-edge', eszkoz: 'SW3', port: 'ge-0/0/1', szoveg: 'SW3 ge-0/0/1: edge' },
          { tipus: 'stp-guard', eszkoz: 'SW1', port: 'ge-0/0/1', vedelem: 'bpduguard', szoveg: 'SW1 ge-0/0/1: BPDU-védelem' },
          { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ge-0/0/1', vedelem: 'bpduguard', szoveg: 'SW2 ge-0/0/1: BPDU-védelem' },
          { tipus: 'stp-guard', eszkoz: 'SW3', port: 'ge-0/0/1', vedelem: 'bpduguard', szoveg: 'SW3 ge-0/0/1: BPDU-védelem' },
          {
            tipus: 'stp-hibaport',
            eszkoz: 'SW3',
            portok: ['ge-0/0/10', 'ge-0/0/12'],
            volt: true,
            szoveg: 'SW3: az összekötött faliportok egyike letiltódott a BPDU-védelem miatt',
          },
          {
            tipus: 'stp-guard',
            eszkoz: 'SW3',
            vedelem: 'errdisable-recovery',
            szoveg: 'SW3: a letiltott port magától visszakapcsol (disable-timeout)',
          },
          { tipus: 'stp-guard', eszkoz: 'SW1', port: 'ge-0/0/23', vedelem: 'rootguard', szoveg: 'SW1 ge-0/0/23 (SW3 felé): no-root-port' },
          { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ge-0/0/23', vedelem: 'rootguard', szoveg: 'SW2 ge-0/0/23 (SW3 felé): no-root-port' },
          { tipus: 'stp-guard', eszkoz: 'SW3', port: 'ge-0/0/22', vedelem: 'loopguard', szoveg: 'SW3 ge-0/0/22: loop protection' },
          { tipus: 'stp-guard', eszkoz: 'SW3', port: 'ge-0/0/23', vedelem: 'loopguard', szoveg: 'SW3 ge-0/0/23: loop protection' },
          { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ge-0/0/2', vedelem: 'bpdufilter', szoveg: 'SW2 ge-0/0/2 (nyomtató): nem fut rajta feszítőfa' },
          { tipus: 'stp-gyoker', eszkoz: 'SW1', szoveg: 'SW1 maradt a gyökérhíd' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy' },
          { tipus: 'ping', honnan: 'PC2', cel: 'PC1', vart: true, szoveg: 'Ping PC2 → PC1 megy' },
          {
            tipus: 'stp-szerep',
            eszkoz: 'SW1',
            port: 'ge-0/0/23',
            szerep: 'kijelolt',
            allapot: 'fwd',
            ellenproba: true,
            szoveg: 'Ellenpróba: SW1 ge-0/0/23 újra kijelölt és továbbít (a próbaprioritást visszaállítottad)',
          },
        ],
        magyarazat: [
          {
            cim: 'Védelmek: Cisco és Junos nevek',
            szoveg: [
              [
                'PortFast → `interface … edge`',
                'BPDU Guard → `bpdu-block-on-edge` (a letiltás feloldása: `clear error bpdu interface …`)',
                'errdisable recovery → `layer2-control bpdu-block disable-timeout`',
                'Root Guard → `no-root-port`',
                'Loop Guard → `bpdu-timeout-action block`',
                'BPDU Filter → `interface … disable`',
              ],
            ],
          },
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
          {
            cim: 'Miért a végpontoknál van a baj?',
            szoveg: [
              'A switchek közötti kábeleket a hálózat gazdája köti be, a faliportokra viszont bárki dughat bármit: mini-switchet, hurkot okozó kábelt, vagy egy rosszul beállított eszközt.',
              'A védelmek ezért portonként hatnak: az élport gyorsan feljön, de BPDU-ra letiltódik; a root és a loop protection a fa alakját őrzi.',
            ],
          },
        ],
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
