/*
 * Haloszim feladat: HSRP IPv4-en (hsrp-1) – két router egy közös virtuális átjárón.
 * A felépítés leírása: feladatok/vlan-1.js. A HSRP-csoport összeállása fél percig is tarthat, ezért
 * a bemutató minden lépés után hosszan vár (lásd tesztek/bemutato.test.js).
 */
(function (g) {
  var M = '255.255.255.0';
  var G0 = 'GigabitEthernet0/0/0';
  var G1 = 'GigabitEthernet0/0/1';
  var VIP = '192.168.{NET}.1';

  var cimterv = [
    { eszkoz: 'PC1', ip: '192.168.{NET}.11', maszk: M, atjaro: VIP, hova: 'SW1 Fa0/3' },
    { eszkoz: 'PC2', ip: '192.168.{NET}.12', maszk: M, atjaro: VIP, hova: 'SW1 Fa0/4' },
  ];

  var kiindulo = {
    R1: { parancsok: ['interface g0/0/0', 'ip address 192.168.{NET}.2 255.255.255.0', 'no shutdown', 'exit',
      'interface g0/0/1', 'ip address 10.0.1.1 255.255.255.252', 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.1.2'] },
    R2: { parancsok: ['interface g0/0/0', 'ip address 192.168.{NET}.3 255.255.255.0', 'no shutdown', 'exit',
      'interface g0/0/1', 'ip address 10.0.2.1 255.255.255.252', 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.2.2'] },
    ISP: { parancsok: ['interface g0/0/0', 'ip address 10.0.1.2 255.255.255.252', 'no shutdown', 'exit',
      'interface g0/0/1', 'ip address 10.0.2.2 255.255.255.252', 'no shutdown', 'exit',
      'interface loopback 0', 'ip address 8.8.8.8 255.255.255.255', 'exit',
      'ip route 192.168.{NET}.0 255.255.255.0 10.0.1.1', 'ip route 192.168.{NET}.0 255.255.255.0 10.0.2.1'] },
  };

  var topologia = {
    meret: { szel: 800, mag: 400 },
    eszkozok: [
      { nev: 'ISP', tipus: 'router', x: 400, y: 25 },
      { nev: 'R1', tipus: 'router', x: 200, y: 145 },
      { nev: 'R2', tipus: 'router', x: 600, y: 145 },
      { nev: 'SW1', tipus: 'switch', x: 400, y: 250 },
      { nev: 'PC1', tipus: 'pc', x: 250, y: 345 },
      { nev: 'PC2', tipus: 'pc', x: 550, y: 345 },
    ],
    kabelek: [
      ['R1', G1, 'ISP', G0],
      ['R2', G1, 'ISP', G1],
      ['R1', G0, 'SW1', 'FastEthernet0/1'],
      ['R2', G0, 'SW1', 'FastEthernet0/2'],
      ['SW1', 'FastEthernet0/3', 'PC1', 'FastEthernet0'],
      ['SW1', 'FastEthernet0/4', 'PC2', 'FastEthernet0'],
    ],
  };

  var pcCelok = [
    { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{NET}.11', maszk: M, atjaro: VIP, szoveg: 'PC1: 192.168.{NET}.11 /24, átjáró a virtuális cím: 192.168.{NET}.1' },
    { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{NET}.12', maszk: M, atjaro: VIP, szoveg: 'PC2: 192.168.{NET}.12 /24, átjáró a virtuális cím: 192.168.{NET}.1' },
  ];

  var pcBemutato = [
    {
      hol: 'eszkoz', eszkoz: 'PC1',
      szoveg: 'Most a gépek: kattints PC1-re.',
      miert: 'A gépeknek nem a routerek valódi címe kell átjárónak, hanem a közös virtuális cím. Így nem kell tudniuk, melyik router dolgozik éppen.',
      kesz: { tipus: 'kivalasztva', eszkoz: 'PC1' },
    },
    {
      hol: 'pc', eszkoz: 'PC1',
      szoveg: 'IP-cím: 192.168.{NET}.11, maszk: 255.255.255.0, átjáró: 192.168.{NET}.1 (a virtuális cím), majd Mentés.',
      miert: 'Ha a gép R1 valódi címét kapná átjáróul, R1 kiesésekor nem találna másik utat.',
      kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{NET}.11', maszk: M, atjaro: VIP },
    },
    {
      hol: 'panel',
      szoveg: 'PC2-t is állítsd be: 192.168.{NET}.12, maszk 255.255.255.0, átjáró 192.168.{NET}.1.',
      miert: 'Mindkét gép ugyanazt a virtuális átjárót használja.',
      kesz: { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{NET}.12', maszk: M, atjaro: VIP },
    },
    {
      hol: 'terminal', eszkoz: 'PC1',
      szoveg: 'PC1 parancssorában: `ping 8.8.8.8` (ez az internet), és figyeld a rajzot!',
      miert: 'A csomag a virtuális MAC-címre megy, amelyet az Active router vesz át – a másik router most nem dolgozik.',
      be: ['ping 8.8.8.8'],
      kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
    },
  ];

  var celok = [
    { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', vip: VIP, prio: '{PRIO1}', preempt: true, szoveg: 'R1 G0/0/0: HSRP {CSOP}. csoport, virtuális cím 192.168.{NET}.1, prioritás {PRIO1}, preempt bekapcsolva' },
    { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', vip: VIP, prio: 100, preempt: true, szoveg: 'R2 G0/0/0: ugyanaz a csoport és virtuális cím, alapprioritás (100), preempt bekapcsolva' },
    { tipus: 'fhrp-szerep', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'vezeto', szoveg: 'R1 az Active router (ő viszi a forgalmat)' },
    { tipus: 'fhrp-szerep', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'tartalek', szoveg: 'R2 a Standby router (átveszi, ha R1 kiesik)' },
  ].concat(pcCelok, [
    { tipus: 'ping', honnan: 'PC1', ip: '8.8.8.8', meleg: 2, vart: true, szoveg: 'Ping PC1 → 8.8.8.8 (internet) megy a virtuális átjárón át' },
    { tipus: 'ping', honnan: 'PC2', ip: '8.8.8.8', meleg: 2, vart: true, szoveg: 'Ping PC2 → 8.8.8.8 (internet) megy' },
  ]);

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'hsrp-1',
    tipus: 'FHRP',
    cim: 'HSRP IPv4-en (közös virtuális átjáró)',
    szint: 'középhaladó',
    fhrp: true,
    fhrpElore: 60000,
    valtozok: {
      NET: { tipus: 'szam', alap: 10, min: 2, max: 90 },
      CSOP: { tipus: 'szam', alap: 1, min: 1, max: 50 },
      PRIO1: { tipus: 'szam', alap: 110, min: 101, max: 200 },
    },
    leiras: [
      'Az irodai hálózatnak (192.168.{NET}.0/24) két routere van: R1 és R2. Mindkettő kapcsolódik az internetszolgáltatóhoz (ISP), '
        + 'és mindkettő a LAN-on van. A gépek átjárója eddig R1 volt – ha R1 kiesik, megszakad az internet.',
      'Állíts be HSRP-t: a két router közös virtuális átjáró-címen (192.168.{NET}.1) osztozik. Az egyik (Active) viszi a forgalmat, '
        + 'a másik (Standby) figyeli, és kiesés esetén átveszi. A gépek a virtuális címet kapják átjáróul. R1 legyen az elsődleges router.',
      'A routerek LAN-címe már megvan (R1: 192.168.{NET}.2, R2: 192.168.{NET}.3), az ISP-hez vezető vonalak és az útvonalak is készek.',
    ],
    lepesek: [
      {
        cel: 'R1 LAN-portján (G0/0/0) legyen HSRP-csoport {CSOP} a 192.168.{NET}.1 virtuális címmel; R1 prioritása legyen {PRIO1}, és legyen bekapcsolva az átvétel (preempt).',
        parancsok: 'R1-en: `interface g0/0/0`, `standby {CSOP} ip 192.168.{NET}.1`, `standby {CSOP} priority {PRIO1}`, `standby {CSOP} preempt`',
        tippek: [
          'A csoportszámnak mindkét routeren egyeznie kell.',
          'Az alap prioritás 100; a nagyobb nyer, ezért R1-é legyen a nagyobb.',
          'A preempt nélkül a nagyobb prioritású router nem veszi vissza a vezetést, ha egyszer elvesztette.',
        ],
      },
      {
        cel: 'R2 LAN-portján (G0/0/0) legyen ugyanaz a HSRP-csoport és virtuális cím, alapprioritással; itt is legyen bekapcsolva a preempt.',
        parancsok: 'R2-n: `interface g0/0/0`, `standby {CSOP} ip 192.168.{NET}.1`, `standby {CSOP} preempt`',
        tippek: [
          'A prioritást nem kell állítani: az alapérték 100.',
          'A virtuális címnek pontosan ugyanannak kell lennie, mint R1-en.',
        ],
      },
      {
        cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet, maszkot, és átjárónak a virtuális címet.',
        parancsok: 'Kattints a PC-re, töltsd ki a három mezőt, majd Mentés.',
        tippek: ['Az átjáró a virtuális cím (192.168.{NET}.1), nem valamelyik router valódi címe.'],
      },
      {
        cel: 'Nézd meg, hogy R1 az Active, R2 a Standby router, és hogy a gépek elérik az internetet (8.8.8.8).',
        parancsok: 'R1-en és R2-n: `show standby brief`; PC1-en: `ping 8.8.8.8`',
        tippek: [
          'A csoport összeállása fél percig is tarthat: Init → Listen → Speak → Standby/Active.',
          'Ha mindkét router Active, a csoportszám vagy a virtuális cím eltér.',
        ],
      },
      {
        cel: 'Próbáld ki a hibatűrést: kapcsold le R1 mindkét interfészét, nézd meg, hogy R2 lett az Active és a ping továbbra is megy, majd kapcsold vissza R1-et.',
        parancsok: 'R1-en: `interface g0/0/0`, `shutdown`, `interface g0/0/1`, `shutdown`; R2-n: `show standby brief`; majd R1-en: `no shutdown` mindkét interfészen',
        tippek: [
          'R2 a hold idő (10 másodperc) után veszi át a vezetést.',
          'A preempt miatt R1 a visszakapcsolás után visszaveszi a vezető szerepet.',
          'Mindkét interfészt le kell kapcsolni, hogy R1 az ISP felől se látsszon.',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'R1',
        szoveg: 'Kezdjük az elsődleges routerrel: kattints R1-re.',
        miert: 'A HSRP-t minden routeren külön kell beállítani, a két oldal közös adatokkal (csoportszám, virtuális cím).',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Lépj be a konfigurációs módba: `enable`, `configure terminal`, `interface g0/0/0`.',
        miert: 'A HSRP az interfészen él, azon a LAN-oldali porton, amelyen a gépek elérik a routert.',
        be: ['enable', 'configure terminal', 'interface g0/0/0'],
        kesz: { tipus: 'mod', eszkoz: 'R1', mod: 'konfig-if', port: G0 },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'A virtuális cím: `standby {CSOP} ip 192.168.{NET}.1`.',
        miert: 'A csoportszám azonosítja a virtuális routert; a cím lesz a gépek átjárója. Ehhez a csoporthoz tartozik egy virtuális MAC-cím is (0000.0c07.acXX).',
        be: ['standby {CSOP} ip 192.168.{NET}.1'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', vip: VIP },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Legyen R1 az elsődleges: `standby {CSOP} priority {PRIO1}`, majd `standby {CSOP} preempt`.',
        miert: 'A nagyobb prioritású router lesz az Active. A preempt azt is megteszi, hogy ha R1 kiesés után visszatér, visszaveszi a vezetést.',
        be: ['standby {CSOP} priority {PRIO1}', 'standby {CSOP} preempt'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', prio: '{PRIO1}', preempt: true },
      },
      {
        hol: 'eszkoz', eszkoz: 'R2',
        szoveg: 'Most a tartalék router: kattints R2-re.',
        miert: 'R2 ugyanahhoz a csoporthoz csatlakozik, alapprioritással.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R2' },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Belépés: `enable`, `configure terminal`, `interface g0/0/0`, majd `standby {CSOP} ip 192.168.{NET}.1` és `standby {CSOP} preempt`.',
        miert: 'Ugyanaz a csoportszám és virtuális cím, mint R1-en. A prioritás marad 100, ezért R2 lesz a Standby.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'standby {CSOP} ip 192.168.{NET}.1', 'standby {CSOP} preempt'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', vip: VIP, preempt: true },
      },
    ].concat(pcBemutato, [
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Nézd meg az állapotot: `end`, `show standby brief`.',
        miert: 'Az Active és a Standby oszlopban látszik, melyik router mit csinál; a „local” a saját router.',
        be: ['end', 'show standby brief'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'standby', 'brief'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Próba: R1 kiesik. `configure terminal`, `interface g0/0/0`, `shutdown`, `interface g0/0/1`, `shutdown`, `end`.',
        miert: 'Mindkét interfész lekapcsolása egy teljesen kiesett routert modellez. Az ISP is látja, hogy R1 felé nincs út, és csak R2-n át küld forgalmat.',
        be: ['configure terminal', 'interface g0/0/0', 'shutdown', 'interface g0/0/1', 'shutdown', 'end'],
        kesz: { tipus: 'fhrp-szerep', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'vezeto' },
      },
      {
        hol: 'terminal', eszkoz: 'PC2',
        szoveg: 'PC2 parancssorában: `ping 8.8.8.8`.',
        miert: 'A gép semmit nem vett észre: ugyanazt a virtuális címet használja, csak most R2 válaszol rá.',
        be: ['ping 8.8.8.8'],
        kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1 visszatér: `configure terminal`, `interface g0/0/0`, `no shutdown`, `interface g0/0/1`, `no shutdown`, `end`.',
        miert: 'A preempt miatt R1 a visszatérés után újra átveszi az Active szerepet.',
        be: ['configure terminal', 'interface g0/0/0', 'no shutdown', 'interface g0/0/1', 'no shutdown', 'end'],
        kesz: { tipus: 'fhrp-szerep', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'vezeto' },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés megnézi a két router csoportját és szerepét, és valódi pingekkel azt is, hogy a gépek elérik az internetet.',
        kesz: { tipus: 'ellenorzes' },
      },
    ]),
    cimterv: cimterv,
    topologia: topologia,
    kiindulo: kiindulo,
    celok: celok,
    magyarazat: [
      {
        cim: 'Mi az az FHRP, és mit tud a HSRP?',
        szoveg: [
          'Az FHRP (First Hop Redundancy Protocol) azt oldja meg, hogy a gépek átjárója ne legyen egyetlen hibapont. Két router közös virtuális IP-címet és virtuális MAC-címet használ; a gépek ezt a címet kapják átjáróul.',
          'A HSRP (Hot Standby Router Protocol) a Cisco saját megoldása: egy router az Active (ő válaszol a virtuális címre és viszi a forgalmat), egy a Standby (figyeli, és átveszi), a többi Listen állapotban vár.',
        ],
      },
      {
        cim: 'Hogyan választ a HSRP?',
        szoveg: [[
          'A nagyobb prioritású router lesz az Active (alapérték: 100).',
          'Egyenlő prioritásnál a nagyobb IP-című nyer.',
          'A routerek 3 másodpercenként hello üzenetet küldenek (224.0.0.2-re); ha 10 másodpercig nem jön hello az Active-tól, a Standby átveszi.',
          'Preempt nélkül egy már Active router nem adja át a szerepet a később induló, jobb prioritásúnak.',
        ]],
      },
      {
        cim: 'Hibakeresési sorrend',
        szoveg: [[
          '`show standby brief` – mindkét routeren látszik-e a csoport, és ki az Active / Standby.',
          'Ha mindkettő Active: eltér a csoportszám vagy a virtuális cím, vagy a két router nem látja egymást (switch, port).',
          '`show standby` – virtuális MAC, hello és hold idő, prioritás, preempt.',
          'PC: az átjáró a virtuális cím-e.',
        ]],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
