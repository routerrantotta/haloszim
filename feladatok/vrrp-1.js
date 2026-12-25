/*
 * Haloszim feladat: VRRP IPv4-en (vrrp-1) – nyílt szabvány, Cisco és MikroTik routerekkel.
 * Három változat (a gyártóváltó fülei): Cisco (R1 és R2 is Cisco), MikroTik (mindkettő MikroTik),
 * Cisco + MikroTik (R1 MikroTik, R2 Cisco – a VRRP éppen azért jó, mert gyártók között is működik).
 * Egy builder (valtozat) készíti a három változatot, mert a lépések szerkezete ugyanaz, csak a parancsok mások.
 * A MikroTik alapértelmezett VRRP-verziója 3, a Ciscóé (régi parancsok) 2 – ezért a feladat a version=2 értéket kéri.
 */
(function (g) {
  var M = '255.255.255.0';
  var VIP = '192.168.{NET}.1';
  var CG0 = 'GigabitEthernet0/0/0';
  var CG1 = 'GigabitEthernet0/0/1';

  // Egy router parancsai gyártó szerint. n: 1 vagy 2; prio: a VRRP-prioritás.
  function RO(v, n) {
    var mt = v === 'mikrotik';
    var lan = mt ? 'ether1' : CG0;
    var wan = mt ? 'ether2' : CG1;
    var lanIp = '192.168.{NET}.' + (n + 1);
    var wanIp = '10.0.' + n + '.1';
    var hop = '10.0.' + n + '.2';
    return {
      mt: mt, lan: lan, wan: wan,
      kiindulo: mt
        ? ['/ip address add address=' + lanIp + '/24 interface=ether1', '/ip address add address=' + wanIp + '/30 interface=ether2',
          '/ip route add dst-address=0.0.0.0/0 gateway=' + hop]
        : ['interface g0/0/0', 'ip address ' + lanIp + ' ' + M, 'no shutdown', 'exit',
          'interface g0/0/1', 'ip address ' + wanIp + ' 255.255.255.252', 'no shutdown', 'exit', 'ip route 0.0.0.0 0.0.0.0 ' + hop],
      // A VRRP beállítása (kezdetben exec módban vagyunk).
      konfig: function (prio) {
        return mt
          ? ['/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} priority=' + prio + ' version=2',
            '/ip address add address=192.168.{NET}.1/24 interface=vrrp{CSOP}']
          : ['enable', 'configure terminal', 'interface g0/0/0', 'vrrp {CSOP} ip 192.168.{NET}.1', 'vrrp {CSOP} priority ' + prio];
      },
      // Hitelesítés; belép: honnan: 'exec' (R1) vagy 'if' (már az interfészen vagyunk)
      auth: function (honnan) {
        if (mt) return ['/interface vrrp set vrrp{CSOP} authentication=simple password={KULCS}'];
        return (honnan === 'exec' ? ['configure terminal'] : []).concat(['interface g0/0/0', 'vrrp {CSOP} authentication text {KULCS}']);
      },
      show: mt ? ['/interface vrrp print'] : ['end', 'show vrrp brief'],
      showSzavak: mt ? ['/interface', 'vrrp', 'print'] : ['show', 'vrrp', 'brief'],
      le: function (elol) {
        return mt ? ['/interface disable ether1', '/interface disable ether2']
          : (elol === 'if' ? ['end'] : []).concat(['configure terminal', 'interface g0/0/0', 'shutdown', 'interface g0/0/1', 'shutdown', 'end']);
      },
      fel: function () {
        return mt ? ['/interface enable ether1', '/interface enable ether2']
          : ['configure terminal', 'interface g0/0/0', 'no shutdown', 'interface g0/0/1', 'no shutdown', 'end'];
      },
    };
  }

  function nev(v) { return v === 'mikrotik' ? 'MikroTik' : 'Cisco'; }

  function valtozat(v1, v2, explicit) {
    var a = RO(v1, 1);
    var b = RO(v2, 2);
    var gy = function (v) { return explicit ? { gyarto: v } : {}; };
    function D(o, v) { for (var k in gy(v)) o[k] = gy(v)[k]; return o; }
    var cisco = function () { return explicit ? { gyarto: 'cisco' } : {}; };
    function CD(o) { for (var k in cisco()) o[k] = cisco()[k]; return o; }

    var topologia = {
      meret: { szel: 800, mag: 400 },
      eszkozok: [
        CD({ nev: 'ISP', tipus: 'router', x: 400, y: 25 }),
        D({ nev: 'R1', tipus: 'router', x: 200, y: 145 }, v1),
        D({ nev: 'R2', tipus: 'router', x: 600, y: 145 }, v2),
        CD({ nev: 'SW1', tipus: 'switch', x: 400, y: 250 }),
        { nev: 'PC1', tipus: 'pc', x: 250, y: 345 },
        { nev: 'PC2', tipus: 'pc', x: 550, y: 345 },
      ],
      kabelek: [
        ['R1', a.wan, 'ISP', CG0],
        ['R2', b.wan, 'ISP', CG1],
        ['R1', a.lan, 'SW1', 'FastEthernet0/1'],
        ['R2', b.lan, 'SW1', 'FastEthernet0/2'],
        ['SW1', 'FastEthernet0/3', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/4', 'PC2', 'FastEthernet0'],
      ],
    };
    var kiindulo = {
      R1: { parancsok: a.kiindulo },
      R2: { parancsok: b.kiindulo },
      ISP: { parancsok: ['interface g0/0/0', 'ip address 10.0.1.2 255.255.255.252', 'no shutdown', 'exit',
        'interface g0/0/1', 'ip address 10.0.2.2 255.255.255.252', 'no shutdown', 'exit',
        'interface loopback 0', 'ip address 8.8.8.8 255.255.255.255', 'exit',
        'ip route 192.168.{NET}.0 255.255.255.0 10.0.1.1', 'ip route 192.168.{NET}.0 255.255.255.0 10.0.2.1'] },
    };

    var celok = [
      { tipus: 'fhrp', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csoport: '{CSOP}', vip: VIP, prio: 120, szoveg: 'R1 (' + nev(v1) + '): VRRP {CSOP}. csoport, virtuális cím 192.168.{NET}.1, prioritás 120' },
      { tipus: 'fhrp', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csoport: '{CSOP}', vip: VIP, prio: 100, szoveg: 'R2 (' + nev(v2) + '): ugyanaz a csoport és virtuális cím, alapprioritás (100)' },
      { tipus: 'fhrp', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csoport: '{CSOP}', auth: '{KULCS}', szoveg: 'R1: a VRRP-csoport hitelesítése be van állítva ({KULCS})' },
      { tipus: 'fhrp', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csoport: '{CSOP}', auth: '{KULCS}', szoveg: 'R2: ugyanaz a hitelesítő jelszó' },
      { tipus: 'fhrp-szerep', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csoport: '{CSOP}', szerep: 'vezeto', szoveg: 'R1 a Master (ő viszi a forgalmat)' },
      { tipus: 'fhrp-szerep', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csoport: '{CSOP}', szerep: 'tartalek', szoveg: 'R2 a Backup (átveszi, ha R1 kiesik)' },
      { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{NET}.11', maszk: M, atjaro: VIP, szoveg: 'PC1: 192.168.{NET}.11 /24, átjáró a virtuális cím: 192.168.{NET}.1' },
      { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{NET}.12', maszk: M, atjaro: VIP, szoveg: 'PC2: 192.168.{NET}.12 /24, átjáró a virtuális cím: 192.168.{NET}.1' },
      { tipus: 'ping', honnan: 'PC1', ip: '8.8.8.8', meleg: 2, vart: true, szoveg: 'Ping PC1 → 8.8.8.8 (internet) megy a virtuális átjárón át' },
      { tipus: 'ping', honnan: 'PC2', ip: '8.8.8.8', meleg: 2, vart: true, szoveg: 'Ping PC2 → 8.8.8.8 (internet) megy' },
    ];

    var T1 = v1 === 'mikrotik' ? 'a MikroTik' : 'a Cisco';
    var leiras = [
      'Az irodai hálózatnak (192.168.{NET}.0/24) két routere van: R1 (' + nev(v1) + ') és R2 (' + nev(v2) + '). Mindkettő kapcsolódik az internetszolgáltatóhoz (ISP), '
        + 'és mindkettő a LAN-on van. Ha az átjáró R1, akkor R1 kiesésekor megszakad az internet.',
      'Állíts be VRRP-t: a két router közös virtuális átjáró-címen (192.168.{NET}.1) osztozik. Az egyik (Master) viszi a forgalmat, a másik (Backup) '
        + 'figyeli, és kiesés esetén átveszi. A VRRP nyílt szabvány, ezért ' + (v1 !== v2 ? 'Cisco és MikroTik eszköz között is működik.' : 'minden gyártó eszközével együttműködik.'),
      'A routerek LAN-címe (R1: 192.168.{NET}.2, R2: 192.168.{NET}.3), az ISP felé vezető vonalak és az útvonalak már készen vannak. R1 legyen a Master, a csoportot hitelesítsd is.',
    ];

    var csoportCel = function (n, v, prioSzoveg) {
      return n + '. router (' + nev(v) + '): VRRP-csoport {CSOP} a 192.168.{NET}.1 virtuális címmel' + prioSzoveg;
    };
    function parancsLeiras(rr, prio, n) {
      return rr.mt
        ? 'R' + n + '-en: `/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} priority=' + prio + ' version=2`, majd `/ip address add address=192.168.{NET}.1/24 interface=vrrp{CSOP}`'
        : 'R' + n + '-en: `interface g0/0/0`, `vrrp {CSOP} ip 192.168.{NET}.1`, `vrrp {CSOP} priority ' + prio + '`';
    }
    var tippV = function (rr) {
      return rr.mt
        ? ['A MikroTiken a VRRP külön interfész: előbb azt hozd létre a LAN-porton (interface=ether1), és a virtuális cím erre a vrrp-interfészre kerül.',
          'A MikroTik alapból 3-as VRRP-verziót használ, a Cisco régi parancsai 2-est – állítsd version=2-re.']
        : ['A csoportszám mindkét routeren egyezzen. Az alap prioritás 100, a nagyobb nyer.', 'A VRRP-nél a preempt alapból be van kapcsolva, külön parancs nem kell hozzá.'];
    };

    var lepesek = [
      {
        cel: csoportCel(1, v1, ' és 120-as prioritással (ő legyen a Master).'),
        parancsok: parancsLeiras(a, 120, 1),
        tippek: tippV(a),
      },
      {
        cel: csoportCel(2, v2, ', alapprioritással (100).'),
        parancsok: parancsLeiras(b, 100, 2).replace(/ priority=100/, '').replace(/, `vrrp \{CSOP\} priority 100`/, ''),
        tippek: tippV(b),
      },
      {
        cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet, maszkot, és átjárónak a virtuális címet.',
        parancsok: 'Kattints a PC-re, töltsd ki a három mezőt, majd Mentés.',
        tippek: ['Az átjáró a virtuális cím (192.168.{NET}.1), nem valamelyik router valódi címe.'],
      },
      {
        cel: 'Nézd meg, hogy R1 a Master, R2 a Backup, és hogy a gépek elérik az internetet (8.8.8.8).',
        parancsok: 'R1-en: ' + (a.mt ? '`/interface vrrp print`' : '`show vrrp brief`') + '; PC1-en: `ping 8.8.8.8`',
        tippek: ['Ha mindkét router Master: eltér a csoportszám, a VRRP-verzió vagy a virtuális cím.', 'A MikroTiken az R jelző mutatja a Mastert.'],
      },
      {
        cel: 'Védd a csoportot hitelesítéssel: mindkét routeren ugyanaz a jelszó ({KULCS}).',
        parancsok: a.mt ? 'MikroTiken: `/interface vrrp set vrrp{CSOP} authentication=simple password={KULCS}`' : 'Cisco: `vrrp {CSOP} authentication text {KULCS}`',
        tippek: ['Eltérő jelszónál a routerek nem fogadják el egymás üzeneteit, és mindketten Masternek hiszik magukat.', 'A hitelesítést az utolsó routeren állítsd be, és mindkettő végén ellenőrizd a szerepeket.'],
      },
      {
        cel: 'Próbáld ki a hibatűrést: kapcsold le R1 interfészeit, nézd meg, hogy R2 lett a Master és a ping megy, majd kapcsold vissza R1-et.',
        parancsok: a.mt ? 'R1-en: `/interface disable ether1`, `/interface disable ether2`; majd `/interface enable ether1`, `/interface enable ether2`'
          : 'R1-en: `shutdown` a g0/0/0 és g0/0/1 interfészen; majd `no shutdown` mindkettőn',
        tippek: ['R2 három hirdetés (kb. 3 másodperc) kimaradása után veszi át a Master szerepet.', 'R1 magasabb prioritású, és a preempt miatt visszaveszi a vezetést.'],
      },
    ];

    function pcLepes(eszk, ip) {
      return { hol: 'pc', eszkoz: eszk, szoveg: 'Állítsd be ' + eszk + '-t: IP-cím: 192.168.{NET}.' + ip + ', maszk: 255.255.255.0, átjáró: 192.168.{NET}.1 (a virtuális cím), majd Mentés.',
        miert: 'A gépek átjárója a közös virtuális cím, így nem kell tudniuk, melyik router dolgozik éppen.',
        kesz: { tipus: 'pc-ip', eszkoz: eszk, ip: '192.168.{NET}.' + ip, maszk: M, atjaro: VIP } };
    }

    var bemutato = [
      { hol: 'eszkoz', eszkoz: 'R1', szoveg: 'Kezdjük az elsődleges routerrel: kattints R1-re.',
        miert: 'A VRRP-t minden routeren külön kell beállítani, a két oldal közös adatokkal (csoportszám, virtuális cím).',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: a.mt ? 'Hozd létre a VRRP-interfészt: `/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} priority=120 version=2`, majd add meg a virtuális címet: `/ip address add address=192.168.{NET}.1/24 interface=vrrp{CSOP}`.'
          : 'Lépj be az interfészre, és add meg a virtuális címet és a prioritást: `interface g0/0/0`, `vrrp {CSOP} ip 192.168.{NET}.1`, `vrrp {CSOP} priority 120`.',
        miert: 'A csoportszám (VRID) azonosítja a virtuális routert; a cím lesz a gépek átjárója. A virtuális MAC-cím 0000.5e00.01XX, ahol XX a csoportszám.',
        be: a.konfig(120),
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csoport: '{CSOP}', vip: VIP, prio: 120 } },
      { hol: 'eszkoz', eszkoz: 'R2', szoveg: 'Most a tartalék router: kattints R2-re.', miert: 'R2 ugyanahhoz a csoporthoz csatlakozik, alapprioritással.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R2' } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: b.mt ? 'Ugyanezt R2-n: `/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} version=2`, `/ip address add address=192.168.{NET}.1/24 interface=vrrp{CSOP}`.'
          : 'Ugyanezt R2-n, prioritás nélkül: `interface g0/0/0`, `vrrp {CSOP} ip 192.168.{NET}.1`.',
        miert: 'Ugyanaz a csoportszám és virtuális cím, mint R1-en. A prioritás marad 100, ezért R2 lesz a Backup.',
        be: b.mt ? ['/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} version=2', '/ip address add address=192.168.{NET}.1/24 interface=vrrp{CSOP}']
          : ['enable', 'configure terminal', 'interface g0/0/0', 'vrrp {CSOP} ip 192.168.{NET}.1'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csoport: '{CSOP}', vip: VIP } },
      { hol: 'eszkoz', eszkoz: 'PC1', szoveg: 'Most a gépek: kattints PC1-re.',
        miert: 'A gépeknek nem a routerek valódi címe kell átjárónak, hanem a közös virtuális cím.', kesz: { tipus: 'kivalasztva', eszkoz: 'PC1' } },
      pcLepes('PC1', 11),
      pcLepes('PC2', 12),
      { hol: 'terminal', eszkoz: 'PC1', szoveg: 'PC1 parancssorában: `ping 8.8.8.8` (ez az internet).',
        miert: 'A csomag a virtuális MAC-címre megy, amelyet a Master vesz át – a Backup nem dolgozik.',
        be: ['ping 8.8.8.8'], kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] } },
      { hol: 'terminal', eszkoz: 'R1', szoveg: 'Nézd meg az állapotot R1-en: ' + (a.mt ? '`/interface vrrp print`' : '`end`, `show vrrp brief`') + '.',
        miert: 'Látszik a csoportszám, a prioritás, a virtuális cím és az állapot (Master / Backup).',
        be: a.show, kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: a.showSzavak } },
      { hol: 'terminal', eszkoz: 'R1', szoveg: 'Hitelesítés R1-en: ' + (a.mt ? '`/interface vrrp set vrrp{CSOP} authentication=simple password={KULCS}`' : '`configure terminal`, `interface g0/0/0`, `vrrp {CSOP} authentication text {KULCS}`') + '.',
        miert: 'A jelszó nélküli VRRP-üzenetet bárki elküldheti a LAN-on, és átveheti a Master szerepet. A jelszó megakadályozza ezt (a sima szöveges jelszó azonban csak elvi védelem).',
        be: a.auth('exec'), kesz: { tipus: 'fhrp', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csoport: '{CSOP}', auth: '{KULCS}' } },
      { hol: 'terminal', eszkoz: 'R2', szoveg: 'Ugyanaz a jelszó R2-n: ' + (b.mt ? '`/interface vrrp set vrrp{CSOP} authentication=simple password={KULCS}`' : '`interface g0/0/0`, `vrrp {CSOP} authentication text {KULCS}`') + '.',
        miert: 'Amíg a jelszavak nem egyeznek, a két router nem fogadja el egymás üzeneteit. Ezért most R2 egy időre szintén Masternek hiszi magát.',
        be: b.auth('if'), kesz: { tipus: 'fhrp', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csoport: '{CSOP}', auth: '{KULCS}' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Próba: R1 kiesik. ' + (a.mt ? '`/interface disable ether1`, `/interface disable ether2`.' : '`end`, `configure terminal`, majd `shutdown` a g0/0/0 és a g0/0/1 interfészen, `end`.'),
        miert: 'Mindkét interfész lekapcsolása egy teljesen kiesett routert modellez. R2 nem kap több hirdetést, és kb. 3 másodperc után Master lesz.',
        be: a.le('if'), kesz: { tipus: 'fhrp-szerep', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csoport: '{CSOP}', szerep: 'vezeto' } },
      { hol: 'terminal', eszkoz: 'PC2', szoveg: 'PC2 parancssorában: `ping 8.8.8.8`.',
        miert: 'A gép semmit nem vett észre: ugyanazt a virtuális címet használja, csak most R2 válaszol rá.',
        be: ['ping 8.8.8.8'], kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1 visszatér: ' + (a.mt ? '`/interface enable ether1`, `/interface enable ether2`.' : '`configure terminal`, `no shutdown` a g0/0/0 és a g0/0/1 interfészen, `end`.'),
        miert: 'A VRRP preempt alapból be van kapcsolva, ezért a nagyobb prioritású R1 a visszatérése után újra átveszi a Master szerepet.',
        be: a.fel(), kesz: { tipus: 'fhrp-szerep', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csoport: '{CSOP}', szerep: 'vezeto' } },
      { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés megnézi a két router csoportját, hitelesítését és szerepét, és valódi pingekkel azt is, hogy a gépek elérik az internetet.',
        kesz: { tipus: 'ellenorzes' } },
    ];

    return { leiras: leiras, lepesek: lepesek, bemutato: bemutato, celok: celok, kiindulo: kiindulo, topologia: topologia };
  }

  var cimterv = [
    { eszkoz: 'PC1', ip: '192.168.{NET}.11', maszk: M, atjaro: VIP, hova: 'SW1 Fa0/3' },
    { eszkoz: 'PC2', ip: '192.168.{NET}.12', maszk: M, atjaro: VIP, hova: 'SW1 Fa0/4' },
  ];

  var f = {
    azon: 'vrrp-1',
    tipus: 'FHRP',
    cim: 'VRRP IPv4-en (gyártófüggetlen átjáró-redundancia)',
    szint: 'középhaladó',
    fhrp: true,
    fhrpElore: 60000,
    valtozok: {
      NET: { tipus: 'szam', alap: 10, min: 2, max: 90 },
      CSOP: { tipus: 'szam', alap: 1, min: 1, max: 50 },
      KULCS: { tipus: 'lista', alap: 'Titok42', lista: ['Titok42', 'Kulcs77', 'Rant123', 'Ajto2026'] },
    },
    cimterv: cimterv,
    magyarazat: [
      {
        cim: 'Miben más a VRRP, mint a HSRP?',
        szoveg: [
          'A VRRP (Virtual Router Redundancy Protocol) nyílt szabvány (RFC 5798), ezért különböző gyártók eszközei között is működik – ez a Cisco-saját HSRP-vel szemben a legnagyobb előnye. A virtuális router egy Master és egy vagy több Backup routerből áll.',
          'A Master 1 másodpercenként hirdetést (advertisement) küld a 224.0.0.18 címre; ha a Backup három hirdetést nem hall, átveszi a vezetést. Nincs külön Standby/Listen/Speak lépcső, ezért a VRRP gyorsabban áll össze, mint a HSRP.',
        ],
      },
      {
        cim: 'Szerepválasztás',
        szoveg: [[
          'A nagyobb prioritású router lesz a Master (alapérték: 100; 255 jelenti azt, hogy a router a virtuális cím tulajdonosa).',
          'Egyenlő prioritásnál a nagyobb IP-című nyer.',
          'A preempt a VRRP-ben alapból be van kapcsolva: a visszatérő, nagyobb prioritású router visszaveszi a vezetést (HSRP-nél ez külön parancs).',
          'A virtuális MAC-cím 0000.5e00.01XX, ahol XX a csoportszám (VRID).',
        ]],
      },
      {
        cim: 'Gyakori hibák Cisco és MikroTik között',
        szoveg: [[
          'Verzióeltérés: a MikroTik alapból VRRPv3-at használ, a Cisco régi vrrp parancsai a 2-es verziót; a version=2 beállításig mindkét router Masternek hiszi magát.',
          'Eltérő csoportszám (vrid) vagy virtuális cím.',
          'Eltérő hitelesítő jelszó: a routerek nem fogadják el egymás hirdetéseit.',
          'MikroTiken a virtuális címet a vrrp-interfészre kell tenni, nem a fizikai portra.',
        ]],
      },
      {
        cim: 'Hibakeresési sorrend',
        szoveg: [[
          'Cisco: `show vrrp brief`, `show vrrp`. MikroTik: `/interface vrrp print`, `/interface vrrp print detail`.',
          'Két Master: verzió, csoportszám, jelszó vagy a switch/kábel hibája.',
          'PC: az átjáró a virtuális cím-e.',
        ]],
      },
    ],
    gyartok: {
      mikrotik: valtozat('mikrotik', 'mikrotik', true),
      vegyes: valtozat('mikrotik', 'cisco', true),
    },
  };
  var alap = valtozat('cisco', 'cisco', false);
  for (var k in alap) f[k] = alap[k];
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'vrrp-1'; })[0];
  var mt = f.gyartok.mikrotik;
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c = Object.assign({}, c); c.szoveg = szoveg; return c; }
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var t = be.filter(function (s) { return s !== ''; }).map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + t, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + t, miert: miert, be: be, kesz: kesz } };
  }
  /** A MikroTik-topológia átírása: a routerek Juniperek, a portnevek a map szerint. */
  function topo(map) {
    var t = mt.topologia, routerek = {};
    var e = t.eszkozok.map(function (x) {
      if (x.tipus === 'router' && map[x.nev]) { routerek[x.nev] = 1; return Object.assign({}, x, { gyarto: 'juniper' }); }
      return x.tipus === 'pc' || x.gyarto ? x : Object.assign({}, x, { gyarto: 'cisco' });
    });
    var port = function (d, p) { return routerek[d] ? map[d][p] : p; };
    return Object.assign({}, t, { eszkozok: e, kabelek: t.kabelek.map(function (k) { return [k[0], port(k[0], k[1]), k[2], port(k[2], k[3])].concat(k.slice(4)); }) });
  }
  function kesz(lepesek, tobbi) {
    var vege = mt.bemutato[mt.bemutato.length - 1];
    f.gyartok.juniper = Object.assign({
      lepesek: lepesek.map(function (x) { return x.teendo; }),
      bemutato: lepesek.map(function (x) { return x.demo; }).concat([vege]),
    }, tobbi);
  }

  var MAP = { R1: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' }, R2: { ether1: 'ge-0/0/0', ether2: 'ge-0/0/1' } };
  function konf(sorok) { return ['configure'].concat(sorok, ['commit and-quit']); }
  function V(e) { return f.gyartok.mikrotik.celok.filter(function (c) { return c.tipus === 'fhrp' && c.eszkoz === e && !c.auth; })[0]; }
  function cel(c) { c = Object.assign({}, c, { port: 'ge-0/0/0' }); c.szoveg = c.szoveg.replace('(MikroTik)', '(Juniper)'); return c; }
  var celok = mt.celok.map(function (c) { return c.port ? cel(c) : c; });
  function szerep(e, s) { return { tipus: 'fhrp-szerep', eszkoz: e, port: 'ge-0/0/0', proto: 'vrrp', csoport: '{CSOP}', szerep: s, csalad: 4 }; }
  var R1KI = ['set interfaces ge-0/0/0 disable', 'set interfaces ge-0/0/1 disable'];
  var R1BE = ['delete interfaces ge-0/0/0 disable', 'delete interfaces ge-0/0/1 disable'];
  var pc = mt.celok.filter(function (c) { return c.tipus === 'pc-ip'; });

  var UT = 'set interfaces ge-0/0/0 unit 0 family inet address 192.168.{NET}.';
  var g1 = UT + '2/24 vrrp-group {CSOP} ', g2 = UT + '3/24 vrrp-group {CSOP} ';
  var auth = function (g) { return [g + 'authentication-type simple', g + 'authentication-key {KULCS}']; };
  var l = [
    L('R1', 'Az 1. routeren vedd fel a {CSOP}. VRRP-csoportot a 192.168.{NET}.1 virtuális címmel és 120-as prioritással (ő legyen a master).',
      konf([g1 + 'virtual-address 192.168.{NET}.1', g1 + 'priority 120', g1 + 'accept-data']),
      'A VRRP-csoport a LAN-port IP-címe alatt van.', cel(V('R1')), 'A csoport a `family inet address … vrrp-group` ágban van.'),
    L('R2', 'A 2. routeren ugyanez a csoport és virtuális cím, alapprioritással (100).',
      konf([g2 + 'virtual-address 192.168.{NET}.1', g2 + 'accept-data']),
      'A két router a csoportszám és a virtuális cím alapján tartozik össze.', cel(V('R2')), 'A prioritást nem kell megadni: alapból 100.'),
  ];
  kesz([], {});
  var demo = [f.gyartok.juniper.bemutato.pop()];
  var teendo = l.map(function (x) { return x.teendo; });
  var lepes = [];
  function valaszt(e) { lepes.push({ hol: 'eszkoz', eszkoz: e, szoveg: 'Kattints ' + e + '-re.', miert: 'Minden eszköznek saját parancssora van.', kesz: { tipus: 'kivalasztva', eszkoz: e } }); }
  function T(e, cl, be, miert, k, tipp) { var x = L(e, cl, be, miert, k, tipp); lepes.push(x.demo); return x.teendo; }
  valaszt('R1'); lepes.push(l[0].demo);
  valaszt('R2'); lepes.push(l[1].demo);
  teendo.push({ cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet és maszkot, átjárónak a virtuális címet.', parancsok: 'Kattints a PC-re, töltsd ki a három mezőt, majd Mentés.', tippek: ['Az átjáró a virtuális cím, nem valamelyik router saját címe.'] });
  valaszt('PC1');
  pc.forEach(function (c) { lepes.push({ hol: 'pc', eszkoz: c.eszkoz, szoveg: c.eszkoz + ': IP-cím ' + c.ip + ', maszk ' + c.maszk + ', átjáró ' + c.atjaro + ', majd Mentés.', miert: 'A gépek a virtuális címet használják átjárónak.', kesz: c }); });
  teendo.push(T('PC1', 'Ellenőrizd, hogy a gépek elérik az internetet (8.8.8.8).', ['ping 8.8.8.8'], 'A forgalom a virtuális átjárón, azaz a master routeren megy.', P('PC1', 'ping'), 'Ha nem megy, nézd meg a PC átjáróját.'));
  valaszt('R1');
  teendo.push(T('R1', 'Nézd meg, hogy R1 a master.', ['show vrrp summary'], 'A VR state oszlop mutatja a szerepet.', P('R1', 'show vrrp summary'), 'Operációs módban: `show vrrp summary`.'));
  teendo.push(T('R1', 'Védd a csoportot hitelesítéssel R1-en ({KULCS}).', konf(auth(g1)), 'Azonos jelszó nélkül a routerek nem fogadják el egymás hirdetéseit.', mt.celok[2] && cel(mt.celok[2]), '`authentication-type` és `authentication-key`.'));
  valaszt('R2');
  teendo.push(T('R2', 'Ugyanazt a jelszót add meg R2-n is.', konf(auth(g2)), 'Mindkét oldalon egyeznie kell.', cel(mt.celok[3]), 'Ugyanaz a két utasítás, mint R1-en.'));
  valaszt('R1');
  teendo.push(T('R1', 'Próbáld ki a hibatűrést: kapcsold le R1 interfészeit, és nézd meg, hogy R2 veszi át a szerepet.', konf(R1KI), 'Ha a master eltűnik, a backup néhány másodperc múlva átveszi.', szerep('R2', 'vezeto'), 'A port lekapcsolása: `set interfaces … disable`.'));
  valaszt('PC2');
  teendo.push(T('PC2', 'Pingeld meg az internetet PC2-ről is: R1 nélkül is mennie kell.', ['ping 8.8.8.8'], 'Ez a redundancia lényege.', P('PC2', 'ping'), 'Ha nem megy, várj pár másodpercet.'));
  valaszt('R1');
  teendo.push(T('R1', 'Kapcsold vissza R1 interfészeit: ő lesz újra a master.', konf(R1BE), 'A nagyobb prioritású router a preempt miatt visszaveszi a szerepet.', szerep('R1', 'vezeto'), 'A letiltás törlése: `delete interfaces … disable`.'));
  f.gyartok.juniper = {
    lepesek: teendo, bemutato: lepes.concat(demo), celok: celok, topologia: topo(MAP),
    kiindulo: {
      R1: { parancsok: ['set interfaces ge-0/0/0 unit 0 family inet address 192.168.{NET}.2/24', 'set interfaces ge-0/0/1 unit 0 family inet address 10.0.1.1/30', 'set routing-options static route 0.0.0.0/0 next-hop 10.0.1.2'] },
      R2: { parancsok: ['set interfaces ge-0/0/0 unit 0 family inet address 192.168.{NET}.3/24', 'set interfaces ge-0/0/1 unit 0 family inet address 10.0.2.1/30', 'set routing-options static route 0.0.0.0/0 next-hop 10.0.2.2'] },
      ISP: mt.kiindulo.ISP,
    },
    leiras: [mt.leiras[0].replace(/\(MikroTik\)/g, '(Juniper)'), mt.leiras[1], mt.leiras[2], 'A Junosban a VRRP-csoport a LAN-port IP-címe alatt van; a beállítás a véglegesítés (commit) után él.'],
  };
}(typeof window !== 'undefined' ? window : globalThis));
