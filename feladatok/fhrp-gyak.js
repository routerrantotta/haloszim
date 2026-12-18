/*
 * Haloszim feladat: FHRP gyakorló (fhrp-gyak) – két HSRP-csoport ugyanazon a LAN-on, terheléselosztás kézzel:
 * R1 az egyik, R2 a másik csoport Active routere; hitelesítés, követés, preempt. Kevesebb vezetés, a tanuló dönt.
 * A szerkezet a hsrp-1.js-t követi.
 */
(function (g) {
  var M = '255.255.255.0';
  var G0 = 'GigabitEthernet0/0/0';
  var G1 = 'GigabitEthernet0/0/1';
  var V1 = '192.168.{NET}.1';
  var V2 = '192.168.{NET}.254';

  function router(n) {
    return { parancsok: ['interface g0/0/0', 'ip address 192.168.{NET}.' + (n + 1) + ' ' + M, 'no shutdown', 'exit',
      'interface g0/0/1', 'ip address 10.0.' + n + '.1 255.255.255.252', 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.0.' + n + '.2'] };
  }

  var F = function (r, csop, tobbi, szoveg) {
    var c = { tipus: 'fhrp', eszkoz: r, port: G0, proto: 'hsrp', csoport: csop, szoveg: szoveg };
    for (var k in tobbi) c[k] = tobbi[k];
    return c;
  };
  var S = function (r, csop, szerep, szoveg) {
    return { tipus: 'fhrp-szerep', eszkoz: r, port: G0, proto: 'hsrp', csoport: csop, szerep: szerep, szoveg: szoveg };
  };

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'fhrp-gyak',
    tipus: 'FHRP',
    cim: 'FHRP gyakorlás: két HSRP-csoport, kézi terheléselosztás',
    szint: 'haladó',
    fhrp: true,
    fhrpElore: 60000,
    valtozok: {
      NET: { tipus: 'szam', alap: 10, min: 2, max: 90 },
      CSOP1: { tipus: 'szam', alap: 10, min: 1, max: 50 },
      CSOP2: { tipus: 'szam', alap: 20, min: 51, max: 100 },
      KULCS: { tipus: 'lista', alap: 'Titok42', lista: ['Titok42', 'Kulcs77', 'Rant123', 'Ajto2026'] },
    },
    leiras: [
      'Az irodai hálózat (192.168.{NET}.0/24) két routere R1 és R2, mindkettő az ISP-hez kapcsolódik. Ha csak egy HSRP-csoport van, az egyik router tétlen. '
        + 'A főnök azt kéri, hogy mindkét router dolgozzon: PC1 forgalmát R1, PC2 forgalmát R2 vigye, és ha az egyik kiesik, a másik vegye át mindkettőt.',
      'Állíts be két HSRP-csoportot ugyanazon a LAN-on: a {CSOP1}. csoport virtuális címe 192.168.{NET}.1 (R1 az Active), a {CSOP2}. csoporté 192.168.{NET}.254 (R2 az Active). '
        + 'Mindkét csoport hitelesítése {KULCS} jelszóval történjen, és a routerek az ISP felé néző vonaluk kiesésekor 20-szal csökkentsék a prioritásukat azokban a csoportokban, amelyekben ők az Active routerek.',
      'A routerek és az ISP címei és útvonalai készen vannak. A gépeket neked kell beállítani: PC1 átjárója az első, PC2 átjárója a második virtuális cím legyen.',
    ],
    lepesek: [
      { cel: 'R1 LAN-portján állítsd be a {CSOP1}. csoportot (192.168.{NET}.1, 110-es prioritás) és a {CSOP2}. csoportot (192.168.{NET}.254, alapprioritás); mindkettőben legyen átvétel és {KULCS} jelszavas hitelesítés.',
        parancsok: 'R1-en, `interface g0/0/0`: `standby {CSOP1} ip 192.168.{NET}.1`, `standby {CSOP1} priority 110`, `standby {CSOP1} preempt`, `standby {CSOP1} authentication {KULCS}`; ugyanígy a {CSOP2}. csoport prioritás nélkül',
        tippek: ['Egy interfészen több HSRP-csoport is lehet, a csoportszám különbözteti meg őket.', 'A hitelesítő jelszó kis- és nagybetű-érzékeny.'] },
      { cel: 'R2 LAN-portján ugyanezt tükrözve: a {CSOP2}. csoportban 110-es prioritás, a {CSOP1}. csoportban alapprioritás; mindkettőben átvétel és ugyanaz a jelszó.',
        parancsok: 'R2-n, `interface g0/0/0`: `standby {CSOP2} ip 192.168.{NET}.254`, `standby {CSOP2} priority 110`, `standby {CSOP2} preempt`, `standby {CSOP2} authentication {KULCS}`; ugyanígy a {CSOP1}. csoport prioritás nélkül',
        tippek: ['A virtuális címek és a jelszó pontosan egyezzenek R1-gyel.'] },
      { cel: 'Állíts be követést mindkét routeren az ISP felé néző vonalra (G0/0/1): R1 a {CSOP1}., R2 a {CSOP2}. csoportban csökkentse 20-szal a prioritást.',
        parancsok: 'Mindkét routeren: `track 1 interface g0/0/1 line-protocol`; R1: `standby {CSOP1} track 1 decrement 20`; R2: `standby {CSOP2} track 1 decrement 20`',
        tippek: ['Csak ott kell a követés, ahol a router Active; a másik csoportban úgysem ő viszi a forgalmat.', 'A 110−20=90 kisebb, mint a társ 100-as prioritása.'] },
      { cel: 'PC1 átjárója a 192.168.{NET}.1, PC2 átjárója a 192.168.{NET}.254 legyen (címek a címtervben).',
        parancsok: 'Kattints a PC-re, töltsd ki az IP-címet, a maszkot és az átjárót, majd Mentés.',
        tippek: ['Így a két gép a két különböző routerhez kerül.'] },
      { cel: 'Ellenőrizd: R1 az Active a {CSOP1}., R2 az Active a {CSOP2}. csoportban, és mindkét gép eléri az internetet (8.8.8.8).',
        parancsok: 'Mindkét routeren: `show standby brief`; a gépeken: `ping 8.8.8.8`',
        tippek: ['Ha valamelyik csoport „Init” vagy „Listen” állapotban ragad: jelszó, csoportszám vagy cím eltér.'] },
      { cel: 'Próbáld ki a kiesést: R1 ISP felé néző vonala szakadjon meg, és nézd meg, hogy R2 lett az Active mindkét csoportban. Majd kapcsold vissza.',
        parancsok: 'R1-en: `interface g0/0/1`, `shutdown`; `show standby brief` R2-n; végül `no shutdown`',
        tippek: ['R1 prioritása a követés miatt 90 lesz, R2-é 100, a preempt miatt R2 átveszi.', 'A visszakapcsolás után R1 újra átveszi a saját csoportját.'] },
    ],
    bemutato: [
      { hol: 'eszkoz', eszkoz: 'R1', szoveg: 'Kezdjük R1-gyel: kattints rá.', miert: 'Két csoportot állítunk be egy interfészen: a csoportszám különbözteti meg őket.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Az első csoport: `enable`, `configure terminal`, `interface g0/0/0`, `standby {CSOP1} ip 192.168.{NET}.1`, `standby {CSOP1} priority 110`, `standby {CSOP1} preempt`, `standby {CSOP1} authentication {KULCS}`.',
        miert: 'R1 lesz ennek a csoportnak az Active routere. A hitelesítés megakadályozza, hogy illetéktelen eszköz a csoportba szóljon.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'standby {CSOP1} ip 192.168.{NET}.1', 'standby {CSOP1} priority 110', 'standby {CSOP1} preempt', 'standby {CSOP1} authentication {KULCS}'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP1}', vip: V1, prio: 110, preempt: true, auth: '{KULCS}' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'A második csoport (R1 itt Standby): `standby {CSOP2} ip 192.168.{NET}.254`, `standby {CSOP2} preempt`, `standby {CSOP2} authentication {KULCS}`.',
        miert: 'Alapprioritás (100): ezt a csoportot R2 viszi majd, R1 csak tartalék.',
        be: ['standby {CSOP2} ip 192.168.{NET}.254', 'standby {CSOP2} preempt', 'standby {CSOP2} authentication {KULCS}'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP2}', vip: V2, preempt: true, auth: '{KULCS}' } },
      { hol: 'eszkoz', eszkoz: 'R2', szoveg: 'Most R2: kattints rá.', miert: 'R2-n ugyanezt tükrözve állítjuk be.', kesz: { tipus: 'kivalasztva', eszkoz: 'R2' } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Belépés és a {CSOP2}. csoport (itt R2 az Active): `enable`, `configure terminal`, `interface g0/0/0`, `standby {CSOP2} ip 192.168.{NET}.254`, `standby {CSOP2} priority 110`, `standby {CSOP2} preempt`, `standby {CSOP2} authentication {KULCS}`.',
        miert: 'A második csoportban R2 a nagyobb prioritású.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'standby {CSOP2} ip 192.168.{NET}.254', 'standby {CSOP2} priority 110', 'standby {CSOP2} preempt', 'standby {CSOP2} authentication {KULCS}'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP2}', vip: V2, prio: 110, preempt: true, auth: '{KULCS}' } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Az első csoport (R2 itt Standby): `standby {CSOP1} ip 192.168.{NET}.1`, `standby {CSOP1} preempt`, `standby {CSOP1} authentication {KULCS}`.',
        miert: 'Ugyanaz a virtuális cím és jelszó, mint R1-en.',
        be: ['standby {CSOP1} ip 192.168.{NET}.1', 'standby {CSOP1} preempt', 'standby {CSOP1} authentication {KULCS}'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP1}', vip: V1, preempt: true, auth: '{KULCS}' } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Követés R2-n: `exit`, `track 1 interface g0/0/1 line-protocol`, `exit`, `interface g0/0/0`, `standby {CSOP2} track 1 decrement 20`.',
        miert: 'R2 az ISP-vonal kiesésekor lemond a saját csoportjáról (110−20=90).',
        be: ['exit', 'track 1 interface g0/0/1 line-protocol', 'exit', 'interface g0/0/0', 'standby {CSOP2} track 1 decrement 20'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP2}', track: true, csokk: 20 } },
      { hol: 'eszkoz', eszkoz: 'R1', szoveg: 'Vissza R1-re a követéshez: kattints rá.', miert: 'R1-en az első csoport követése kell.', kesz: { tipus: 'kivalasztva', eszkoz: 'R1' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Követés R1-en: `exit`, `track 1 interface g0/0/1 line-protocol`, `exit`, `interface g0/0/0`, `standby {CSOP1} track 1 decrement 20`.',
        miert: 'R1 az ISP-vonal kiesésekor lemond a saját csoportjáról.',
        be: ['exit', 'track 1 interface g0/0/1 line-protocol', 'exit', 'interface g0/0/0', 'standby {CSOP1} track 1 decrement 20'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP1}', track: true, csokk: 20 } },
      { hol: 'eszkoz', eszkoz: 'PC1', szoveg: 'Most a gépek: kattints PC1-re.', miert: 'A két gép két különböző virtuális átjárót kap.', kesz: { tipus: 'kivalasztva', eszkoz: 'PC1' } },
      { hol: 'pc', eszkoz: 'PC1', szoveg: 'IP-cím: 192.168.{NET}.11, maszk: 255.255.255.0, átjáró: 192.168.{NET}.1, majd Mentés.',
        miert: 'PC1 az első virtuális átjárót használja, amelyet R1 visz.',
        kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{NET}.11', maszk: M, atjaro: V1 } },
      { hol: 'panel', szoveg: 'PC2: 192.168.{NET}.12, maszk 255.255.255.0, átjáró 192.168.{NET}.254.',
        miert: 'PC2 a második virtuális átjárót használja, amelyet R2 visz: így mindkét router dolgozik.',
        kesz: { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{NET}.12', maszk: M, atjaro: V2 } },
      { hol: 'terminal', eszkoz: 'R1', szoveg: 'Nézd meg az állapotot: `end`, `show standby brief`.',
        miert: 'Két sor van: az egyik csoportban R1 Active, a másikban Standby.',
        be: ['end', 'show standby brief'], kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'standby', 'brief'] } },
      { hol: 'terminal', eszkoz: 'PC1', szoveg: 'PC1 parancssorában: `ping 8.8.8.8`.', miert: 'A csomag R1 virtuális MAC-jére megy.',
        be: ['ping 8.8.8.8'], kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Próba: R1 ISP-vonala szakad: `configure terminal`, `interface g0/0/1`, `shutdown`, `end`.',
        miert: 'R1 prioritása a követés miatt 90 lesz az első csoportban, R2 pedig (100) átveszi. R2 így mindkét csoportot viszi.',
        be: ['configure terminal', 'interface g0/0/1', 'shutdown', 'end'],
        kesz: { tipus: 'fhrp-szerep', eszkoz: 'R2', port: G0, proto: 'hsrp', csoport: '{CSOP1}', szerep: 'vezeto' } },
      { hol: 'terminal', eszkoz: 'PC1', szoveg: 'PC1 parancssorában: `ping 192.168.{NET}.254`.', miert: 'PC1 is tovább dolgozik: a saját virtuális átjárója mostantól R2-nél van.',
        be: ['ping 192.168.{NET}.254'], kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{NET}.254'] } },
      { hol: 'terminal', eszkoz: 'R1', szoveg: 'Kapcsold vissza: `configure terminal`, `interface g0/0/1`, `no shutdown`, `end`.',
        miert: 'A követés visszaadja a 20 pontot, R1 a preempt miatt visszaveszi az első csoportot.',
        be: ['configure terminal', 'interface g0/0/1', 'no shutdown', 'end'],
        kesz: { tipus: 'fhrp-szerep', eszkoz: 'R1', port: G0, proto: 'hsrp', csoport: '{CSOP1}', szerep: 'vezeto' } },
      { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés megnézi mindkét csoportot, a szerepeket és a követést, és valódi pingekkel azt is, hogy a gépek elérik az internetet.',
        kesz: { tipus: 'ellenorzes' } },
    ],
    cimterv: [
      { eszkoz: 'R1', interfesz: 'G0/0/0', ip: '192.168.{NET}.2/24', hova: 'SW1 Fa0/1' },
      { eszkoz: 'R2', interfesz: 'G0/0/0', ip: '192.168.{NET}.3/24', hova: 'SW1 Fa0/2' },
      { eszkoz: 'HSRP {CSOP1}', interfesz: 'virtuális', ip: '192.168.{NET}.1/24', hova: 'PC1 átjárója (R1 az Active)' },
      { eszkoz: 'HSRP {CSOP2}', interfesz: 'virtuális', ip: '192.168.{NET}.254/24', hova: 'PC2 átjárója (R2 az Active)' },
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{NET}.11/24', atjaro: V1, hova: 'SW1 Fa0/3' },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.{NET}.12/24', atjaro: V2, hova: 'SW1 Fa0/4' },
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
      ISP: { parancsok: ['interface g0/0/0', 'ip address 10.0.1.2 255.255.255.252', 'no shutdown', 'exit',
        'interface g0/0/1', 'ip address 10.0.2.2 255.255.255.252', 'no shutdown', 'exit',
        'interface loopback 0', 'ip address 8.8.8.8 255.255.255.255', 'exit',
        'ip route 192.168.{NET}.0 255.255.255.0 10.0.1.1', 'ip route 192.168.{NET}.0 255.255.255.0 10.0.2.1'] },
    },
    celok: [
      F('R1', '{CSOP1}', { vip: V1, prio: 110, preempt: true, auth: '{KULCS}' }, 'R1: {CSOP1}. csoport, virtuális cím 192.168.{NET}.1, prioritás 110, preempt, hitelesítés'),
      F('R1', '{CSOP2}', { vip: V2, preempt: true, auth: '{KULCS}' }, 'R1: {CSOP2}. csoport, virtuális cím 192.168.{NET}.254, preempt, hitelesítés'),
      F('R2', '{CSOP2}', { vip: V2, prio: 110, preempt: true, auth: '{KULCS}' }, 'R2: {CSOP2}. csoport, virtuális cím 192.168.{NET}.254, prioritás 110, preempt, hitelesítés'),
      F('R2', '{CSOP1}', { vip: V1, preempt: true, auth: '{KULCS}' }, 'R2: {CSOP1}. csoport, virtuális cím 192.168.{NET}.1, preempt, hitelesítés'),
      F('R1', '{CSOP1}', { track: true, csokk: 20 }, 'R1: a {CSOP1}. csoport követi az ISP-vonalat (20-szal csökken)'),
      F('R2', '{CSOP2}', { track: true, csokk: 20 }, 'R2: a {CSOP2}. csoport követi az ISP-vonalat (20-szal csökken)'),
      S('R1', '{CSOP1}', 'vezeto', 'R1 az Active a {CSOP1}. csoportban'),
      S('R2', '{CSOP1}', 'tartalek', 'R2 a Standby a {CSOP1}. csoportban'),
      S('R2', '{CSOP2}', 'vezeto', 'R2 az Active a {CSOP2}. csoportban'),
      S('R1', '{CSOP2}', 'tartalek', 'R1 a Standby a {CSOP2}. csoportban'),
      { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{NET}.11', maszk: M, atjaro: V1, szoveg: 'PC1: 192.168.{NET}.11 /24, átjáró 192.168.{NET}.1' },
      { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{NET}.12', maszk: M, atjaro: V2, szoveg: 'PC2: 192.168.{NET}.12 /24, átjáró 192.168.{NET}.254' },
      { tipus: 'ping', honnan: 'PC1', ip: '8.8.8.8', meleg: 2, vart: true, szoveg: 'Ping PC1 → 8.8.8.8 megy' },
      { tipus: 'ping', honnan: 'PC2', ip: '8.8.8.8', meleg: 2, vart: true, szoveg: 'Ping PC2 → 8.8.8.8 megy' },
    ],
    magyarazat: [
      {
        cim: 'Két csoport, két Active router',
        szoveg: [
          'Egy HSRP-csoportban csak egy router dolgozik. Ha két csoportot állítasz be ugyanazon a LAN-on, és a prioritásokat tükrözöd (az egyiket R1, a másikat R2 viszi), a két router megosztja a terhelést, a gépeket pedig kézzel osztod szét: egyik a 1. virtuális átjárót, másik a 2. kapja.',
          'Kiesésnél a Standby router mindkét csoportot átveszi, ezért a rendszer továbbra is hibatűrő. A GLBP ezt automatikusan, egyetlen virtuális címmel csinálja.',
        ],
      },
      {
        cim: 'Hitelesítés és követés',
        szoveg: [[
          'A hitelesítő jelszónak mindkét routeren pontosan egyeznie kell, különben a routerek nem fogadják el egymás üzeneteit, és mindketten Active-nak hiszik magukat.',
          'A követést csak ott érdemes beállítani, ahol az adott router Active: az ISP-vonal kiesésekor onnan kell lemondania.',
          'Preempt nélkül nincs átvétel: mindkét routeren minden csoportban kell.',
        ]],
      },
      {
        cim: 'Hibakeresési sorrend',
        szoveg: [[
          '`show standby brief` – minden csoport, minden routeren: ki az Active, ki a Standby.',
          '`show standby` – prioritás, preempt, hitelesítés, követett objektumok.',
          '`show track` – a követett vonal állapota.',
          'PC: az átjáró a megfelelő virtuális cím-e.',
        ]],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
