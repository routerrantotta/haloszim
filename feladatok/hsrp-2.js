/*
 * Haloszim feladat: HSRP IPv6-on, követéssel (hsrp-2) – HSRP 2-es verzió, standby ipv6 autoconfig, track, preempt.
 * A gépek IPv6-címe és átjárója (a virtuális link-local cím) kiinduló beállítás.
 */
(function (g) {
  var G0 = 'GigabitEthernet0/0/0';
  var G1 = 'GigabitEthernet0/0/1';
  var P = '2001:db8:{NET}:';
  // A HSRPv2 IPv6 virtuális MAC-je 0005.73a0.0XXX, ebből képződik a virtuális link-local cím.
  var GW6 = 'FE80::205:73FF:FEA0:{CSOP}';

  function router(n) {
    return { parancsok: ['ipv6 unicast-routing',
      'interface g0/0/0', 'ipv6 address ' + P + '10::' + (n + 1) + '/64', 'no shutdown', 'exit',
      'interface g0/0/1', 'ipv6 address ' + P + 'a' + n + '::1/64', 'no shutdown', 'exit',
      'ipv6 route ::/0 ' + P + 'a' + n + '::2'] };
  }

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'hsrp-2',
    tipus: 'FHRP',
    cim: 'HSRP IPv6-on: követés és átvétel',
    szint: 'haladó',
    fhrp: true,
    fhrpElore: 60000,
    valtozok: {
      NET: { tipus: 'szam', alap: 10, min: 2, max: 90 },
      CSOP: { tipus: 'szam', alap: 1, min: 1, max: 9 },
    },
    leiras: [
      'Az irodai hálózat (2001:db8:{NET}:10::/64) két routere R1 és R2; mindkettő az internetszolgáltatóhoz (ISP) is kapcsolódik. '
        + 'R1 legyen az elsődleges router. Eddig csak a LAN-oldali kiesésre lenne védelem – de mi történik, ha R1 ISP felé néző vonala szakad meg, miközben a LAN-oldala él?',
      'Állíts be HSRP-t IPv6-on (ehhez a 2-es verzió kell), és a követéssel (tracking) oldd meg, hogy R1 átadja a vezetést, ha elveszíti az internet felé vezető vonalát.',
      'A routerek IPv6-címei és útvonalai, valamint a gépek címe és átjárója (a virtuális link-local cím) már készen vannak.',
    ],
    lepesek: [
      { cel: 'R1 LAN-portján (G0/0/0) kapcsold be a HSRP 2-es verzióját, hozz létre {CSOP}. csoportot IPv6 autoconfig virtuális címmel, 110-es prioritással és bekapcsolt átvétellel.',
        parancsok: 'R1-en: `interface g0/0/0`, `standby version 2`, `standby {CSOP} ipv6 autoconfig`, `standby {CSOP} priority 110`, `standby {CSOP} preempt`',
        tippek: ['IPv6-hoz kell a 2-es verzió; az 1-es verzióban az ipv6 parancs el sem érhető.', 'Az autoconfig a virtuális MAC-ből képez link-local virtuális címet.'] },
      { cel: 'R2 LAN-portján (G0/0/0) ugyanezt állítsd be (2-es verzió, ugyanaz a csoport), alapprioritással, de bekapcsolt átvétellel.',
        parancsok: 'R2-n: `interface g0/0/0`, `standby version 2`, `standby {CSOP} ipv6 autoconfig`, `standby {CSOP} preempt`',
        tippek: ['A 2-es verzió mindkét routeren kell, különben nem látják egymás üzeneteit.', 'R2-n is kell a preempt: enélkül nem venné át a vezetést R1 prioritásának csökkenésekor.'] },
      { cel: 'Hozz létre R1-en egy követő objektumot az ISP felé néző vonalra (G0/0/1), és kösd a HSRP-csoporthoz 20-szal csökkentve a prioritást.',
        parancsok: 'R1-en: `track 1 interface g0/0/1 line-protocol`, `exit`; `interface g0/0/0`, `standby {CSOP} track 1 decrement 20`',
        tippek: ['A track-objektumot globális módban kell létrehozni, a HSRP-ben csak hivatkozol rá.', '110 mínusz 20 az 90: kisebb, mint R2 alapprioritása (100).'] },
      { cel: 'Nézd meg, hogy R1 az Active, R2 a Standby router, és hogy a gépek elérik az internetet (2001:db8:ffff::1).',
        parancsok: 'R1-en: `show standby brief`; PC1-en: `ping 2001:db8:ffff::1`',
        tippek: ['A csoport összeállása fél percig is tarthat.'] },
      { cel: 'Szakítsd meg R1 ISP felé vezető vonalát (shutdown a G0/0/1-en), és nézd meg, hogy R2 lett az Active router. Majd kapcsold vissza.',
        parancsok: 'R1-en: `interface g0/0/1`, `shutdown`; R2-n: `show standby brief`; majd R1-en: `no shutdown`',
        tippek: ['A LAN-oldal ép maradt, ezért R1 még hallható; a prioritás csökkenése miatt vesz át R2 (preempt).', 'A követés nélkül R1 maradna Active, és a gépek forgalma zsákutcába futna.'] },
    ],
    bemutato: [
      { hol: 'eszkoz', eszkoz: 'R1', szoveg: 'Kezdjük az elsődleges routerrel: kattints R1-re.',
        miert: 'A gépek IPv6-címe és átjárója (a virtuális link-local cím) már kész; a routerek címei is. Csak a HSRP hiányzik.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Lépj be az interfészre, és állítsd be a HSRP-t: `enable`, `configure terminal`, `interface g0/0/0`, `standby version 2`, `standby {CSOP} ipv6 autoconfig`, `standby {CSOP} priority 110`, `standby {CSOP} preempt`.',
        miert: 'IPv6-on a HSRP 2-es verziója kell (a virtuális MAC 0005.73a0.0XXX). Az autoconfig a virtuális MAC-ből képzi a link-local virtuális címet; a gépek ezt használják átjáróul.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'standby version 2', 'standby {CSOP} ipv6 autoconfig', 'standby {CSOP} priority 110', 'standby {CSOP} preempt'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', verzio: 2, prio: 110, preempt: true, vip6Auto: true } },
      { hol: 'eszkoz', eszkoz: 'R2', szoveg: 'Most a másik router: kattints R2-re.', miert: 'R2 ugyanahhoz a csoporthoz csatlakozik.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R2' } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Ugyanez R2-n: `enable`, `configure terminal`, `interface g0/0/0`, `standby version 2`, `standby {CSOP} ipv6 autoconfig`, `standby {CSOP} preempt`.',
        miert: 'A prioritás marad 100. A preempt itt azért kell, hogy R2 átvehesse a vezetést, ha R1 prioritása a követés miatt lecsökken.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'standby version 2', 'standby {CSOP} ipv6 autoconfig', 'standby {CSOP} preempt'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', verzio: 2, preempt: true, vip6Auto: true } },
      { hol: 'eszkoz', eszkoz: 'R1', szoveg: 'Vissza R1-re: kattints rá a követés beállításához.',
        miert: 'A követést azon a routeren állítjuk be, amelynek az ISP-vonalát figyelni kell.', kesz: { tipus: 'kivalasztva', eszkoz: 'R1' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Hozz létre követő objektumot a külső vonalra: `exit`, `track 1 interface g0/0/1 line-protocol`, `exit`.',
        miert: 'A track-objektum azt figyeli, hogy a G0/0/1 vonala működik-e (up/up). Önmagában még semmit nem csinál, a HSRP-nek hivatkoznia kell rá.',
        be: ['exit', 'track 1 interface g0/0/1 line-protocol', 'exit'],
        kesz: { tipus: 'track-obj', eszkoz: 'R1', szam: 1, fajta: 'vonal', interfesz: G1 } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Kösd a csoporthoz: `interface g0/0/0`, `standby {CSOP} track 1 decrement 20`.',
        miert: 'Ha a követett vonal leáll, R1 prioritása 20-szal csökken (90), R2-é (100) nagyobb lesz, és mivel R2-n be van kapcsolva a preempt, átveszi a vezetést.',
        be: ['interface g0/0/0', 'standby {CSOP} track 1 decrement 20'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', track: true, csokk: 20 } },
      { hol: 'terminal', eszkoz: 'R1', szoveg: 'Nézd meg az állapotot: `end`, `show standby brief`.',
        miert: 'Az Active és a Standby oszlopban látszik, melyik router mit csinál. Az IPv6 virtuális cím link-local.',
        be: ['end', 'show standby brief'], kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'standby', 'brief'] } },
      { hol: 'terminal', eszkoz: 'PC1', szoveg: 'PC1 parancssorában: `ping 2001:db8:ffff::1` (ez az internet).',
        miert: 'A csomag a virtuális MAC-címre megy, amelyet az Active router vesz át.',
        be: ['ping 2001:db8:ffff::1'], kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Szakítsd meg R1 ISP felé vezető vonalát: `configure terminal`, `interface g0/0/1`, `shutdown`, `end`.',
        miert: 'R1 LAN-oldala ép, tehát R1 továbbra is hallható és vezetne – de az internet felé nem jut tovább. A követés lecsökkenti a prioritását, és R2 átveszi a vezetést.',
        be: ['configure terminal', 'interface g0/0/1', 'shutdown', 'end'],
        kesz: { tipus: 'fhrp-szerep', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'vezeto' } },
      { hol: 'terminal', eszkoz: 'PC2', szoveg: 'PC2 parancssorában: `ping 2001:db8:ffff::1`.',
        miert: 'A gép semmit nem vett észre: ugyanazt a virtuális címet használja, csak most R2 válaszol rá.',
        be: ['ping 2001:db8:ffff::1'], kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Kapcsold vissza a vonalat: `configure terminal`, `interface g0/0/1`, `no shutdown`, `end`.',
        miert: 'A követés visszaadja a 20 pontot, R1 prioritása újra 110, és a preempt miatt visszaveszi a vezetést.',
        be: ['configure terminal', 'interface g0/0/1', 'no shutdown', 'end'],
        kesz: { tipus: 'fhrp-szerep', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'vezeto' } },
      { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés megnézi a két router csoportját, a követést és a szerepeket, és valódi pingekkel azt is, hogy a gépek elérik az internetet.',
        kesz: { tipus: 'ellenorzes' } },
    ],
    cimterv: [
      { eszkoz: 'R1', interfesz: 'G0/0/0', ip: '2001:db8:{NET}:10::2/64', hova: 'SW1 Fa0/1' },
      { eszkoz: 'R2', interfesz: 'G0/0/0', ip: '2001:db8:{NET}:10::3/64', hova: 'SW1 Fa0/2' },
      { eszkoz: 'HSRP', interfesz: 'virtuális', ip: 'autoconfig (FE80::205:73FF:FEA0:{CSOP})', hova: 'a gépek átjárója' },
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: '2001:db8:{NET}:10::11/64', atjaro: 'FE80::205:73FF:FEA0:{CSOP}', hova: 'SW1 Fa0/3' },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: '2001:db8:{NET}:10::12/64', atjaro: 'FE80::205:73FF:FEA0:{CSOP}', hova: 'SW1 Fa0/4' },
    ],
    topologia: {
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
        ['R1', G1, 'ISP', G0], ['R2', G1, 'ISP', G1],
        ['R1', G0, 'SW1', 'FastEthernet0/1'], ['R2', G0, 'SW1', 'FastEthernet0/2'],
        ['SW1', 'FastEthernet0/3', 'PC1', 'FastEthernet0'], ['SW1', 'FastEthernet0/4', 'PC2', 'FastEthernet0'],
      ],
    },
    kiindulo: {
      R1: router(1), R2: router(2),
      ISP: { parancsok: ['ipv6 unicast-routing',
        'interface g0/0/0', 'ipv6 address ' + P + 'a1::2/64', 'no shutdown', 'exit',
        'interface g0/0/1', 'ipv6 address ' + P + 'a2::2/64', 'no shutdown', 'exit',
        'interface loopback 0', 'ipv6 address 2001:db8:ffff::1/128', 'exit',
        'ipv6 route ' + P + '10::/64 ' + P + 'a1::1', 'ipv6 route ' + P + '10::/64 ' + P + 'a2::1'] },
      PC1: { ipv6: P + '10::11', ipv6Hossz: 64, ipv6Atjaro: GW6 },
      PC2: { ipv6: P + '10::12', ipv6Hossz: 64, ipv6Atjaro: GW6 },
    },
    celok: [
      { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', verzio: 2, vip6Auto: true, prio: 110, preempt: true, szoveg: 'R1 G0/0/0: HSRP 2-es verzió, {CSOP}. csoport, IPv6 autoconfig, prioritás 110, preempt bekapcsolva' },
      { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', verzio: 2, vip6Auto: true, preempt: true, szoveg: 'R2 G0/0/0: HSRP 2-es verzió, ugyanaz a csoport, preempt bekapcsolva' },
      { tipus: 'track-obj', eszkoz: 'R1', szam: 1, fajta: 'vonal', interfesz: G1, szoveg: 'R1: van track-objektum az ISP felé néző vonalra (G0/0/1)' },
      { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', track: true, csokk: 20, szoveg: 'R1: a HSRP-csoport követi a vonalat, kiesésekor 20-szal csökken a prioritás' },
      { tipus: 'fhrp-szerep', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'vezeto', szoveg: 'R1 az Active router' },
      { tipus: 'fhrp-szerep', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP}', szerep: 'tartalek', szoveg: 'R2 a Standby router' },
      { tipus: 'ping', honnan: 'PC1', ip: '2001:db8:ffff::1', meleg: 2, vart: true, szoveg: 'Ping PC1 → 2001:db8:ffff::1 (IPv6-internet) megy a virtuális átjárón át' },
      { tipus: 'ping', honnan: 'PC2', ip: '2001:db8:ffff::1', meleg: 2, vart: true, szoveg: 'Ping PC2 → 2001:db8:ffff::1 megy' },
    ],
    magyarazat: [
      {
        cim: 'HSRP IPv6-on',
        szoveg: [
          'IPv6-hoz a HSRP 2-es verziója kell (standby version 2): a virtuális MAC-cím 0005.73a0.0XXX, a csoportok száma 0–4095 lehet, és a hello üzenetek az FF02::66 címre mennek. Az 1-es verzió csak IPv4-et ismer.',
          'A HSRP IPv6-on a virtuális link-local címet a virtuális MAC-ből képzi (autoconfig). A gépek az átjárót link-local címként ismerik meg, ezért a hálózat nem kell, hogy tudja, melyik router éppen az Active.',
        ],
      },
      {
        cim: 'Követés (tracking): miért kell?',
        szoveg: [
          'A HSRP alapból csak a LAN-oldali kapcsolatot figyeli: ha R1 internet felé néző vonala leáll, de a LAN-oldala él, R1 továbbra is Active marad, és a gépek forgalma zsákutcába fut.',
          'A track-objektum egy külső állapotot (vonal, útvonal) figyel, a `standby … track` parancs pedig ennek kiesésekor csökkenti a prioritást. A csökkentésnek akkora kell lennie, hogy a prioritás a Standby alá kerüljön.',
        ],
      },
      {
        cim: 'A klasszikus csapda: preempt nélkül nincs átvétel',
        szoveg: [[
          'Ha a Standby routeren nincs bekapcsolva a preempt, nem veszi át a vezetést, amíg az Active él – hiába nagyobb már a prioritása.',
          'Ezért mindkét routeren kell a preempt: R1-en, hogy visszavegye a vezetést, R2-n, hogy átvehesse.',
          'Hibakeresés: `show standby` (prioritás, preempt, követés), `show track` (a követett objektum állapota).',
        ]],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
