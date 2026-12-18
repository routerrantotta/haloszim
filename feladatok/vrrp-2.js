/*
 * Haloszim feladat: VRRPv3 IPv6-on (vrrp-2) – Cisco, MikroTik és vegyes változat (R1 MikroTik, R2 Cisco).
 * A felépítés ugyanaz, mint a vrrp-1.js-ben: egy builder (valtozat) készíti a három változatot.
 * A gépek IPv6-címe és átjárója kiinduló beállítás, a tanuló csak a routereket állítja be.
 */
(function (g) {
  var P = '2001:db8:{NET}:';
  var VIP = P + '10::1';
  var CG0 = 'GigabitEthernet0/0/0';
  var CG1 = 'GigabitEthernet0/0/1';

  function RO(v, n, vegyes) {
    var mt = v === 'mikrotik';
    var lanIp = P + '10::' + (n + 1);
    var wanIp = P + 'a' + n + '::1';
    var hop = P + 'a' + n + '::2';
    // Cisco: a virtuális link-local cím (vegyes változatban a MikroTik által képzett, a virtuális MAC-ból származó cím)
    var ll = vegyes ? 'FE80::200:5EFF:FE00:20{CSOP}' : 'FE80::1';
    return {
      mt: mt, lan: mt ? 'ether1' : CG0, wan: mt ? 'ether2' : CG1,
      kiindulo: mt
        ? ['/ipv6 address add address=' + lanIp + '/64 interface=ether1', '/ipv6 address add address=' + wanIp + '/64 interface=ether2',
          '/ipv6 route add dst-address=::/0 gateway=' + hop]
        : ['ipv6 unicast-routing', 'interface g0/0/0', 'ipv6 address ' + lanIp + '/64', 'no shutdown', 'exit',
          'interface g0/0/1', 'ipv6 address ' + wanIp + '/64', 'no shutdown', 'exit', 'ipv6 route ::/0 ' + hop],
      konfig: function (prio) {
        return mt
          ? ['/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} priority=' + prio + ' version=3 v3-protocol=ipv6',
            '/ipv6 address add address=' + VIP + '/64 interface=vrrp{CSOP}']
          : ['enable', 'configure terminal', 'fhrp version vrrp v3', 'interface g0/0/0', 'vrrp {CSOP} address-family ipv6',
            'address ' + ll + ' primary', 'address ' + VIP + '/64', 'priority ' + prio, 'exit-vrrp'];
      },
      show: mt ? ['/interface vrrp print'] : ['end', 'show vrrp brief'],
      showSzavak: mt ? ['/interface', 'vrrp', 'print'] : ['show', 'vrrp', 'brief'],
      le: function () {
        return mt ? ['/interface disable ether1', '/interface disable ether2']
          : ['end', 'configure terminal', 'interface g0/0/0', 'shutdown', 'interface g0/0/1', 'shutdown', 'end'];
      },
      fel: function () {
        return mt ? ['/interface enable ether1', '/interface enable ether2']
          : ['configure terminal', 'interface g0/0/0', 'no shutdown', 'interface g0/0/1', 'no shutdown', 'end'];
      },
    };
  }

  function nev(v) { return v === 'mikrotik' ? 'MikroTik' : 'Cisco'; }

  function valtozat(v1, v2, explicit) {
    var vegyes = v1 !== v2;
    var a = RO(v1, 1, vegyes);
    var b = RO(v2, 2, vegyes);
    function D(o, v) { if (explicit) o.gyarto = v; return o; }

    var topologia = {
      meret: { szel: 800, mag: 400 },
      eszkozok: [
        D({ nev: 'ISP', tipus: 'router', x: 400, y: 25 }, 'cisco'),
        D({ nev: 'R1', tipus: 'router', x: 200, y: 145 }, v1),
        D({ nev: 'R2', tipus: 'router', x: 600, y: 145 }, v2),
        D({ nev: 'SW1', tipus: 'switch', x: 400, y: 250 }, 'cisco'),
        { nev: 'PC1', tipus: 'pc', x: 250, y: 345 },
        { nev: 'PC2', tipus: 'pc', x: 550, y: 345 },
      ],
      kabelek: [
        ['R1', a.wan, 'ISP', CG0], ['R2', b.wan, 'ISP', CG1],
        ['R1', a.lan, 'SW1', 'FastEthernet0/1'], ['R2', b.lan, 'SW1', 'FastEthernet0/2'],
        ['SW1', 'FastEthernet0/3', 'PC1', 'FastEthernet0'], ['SW1', 'FastEthernet0/4', 'PC2', 'FastEthernet0'],
      ],
    };
    var kiindulo = {
      R1: { parancsok: a.kiindulo },
      R2: { parancsok: b.kiindulo },
      ISP: { parancsok: ['ipv6 unicast-routing', 'interface g0/0/0', 'ipv6 address ' + P + 'a1::2/64', 'no shutdown', 'exit',
        'interface g0/0/1', 'ipv6 address ' + P + 'a2::2/64', 'no shutdown', 'exit',
        'interface loopback 0', 'ipv6 address 2001:db8:ffff::1/128', 'exit',
        'ipv6 route ' + P + '10::/64 ' + P + 'a1::1', 'ipv6 route ' + P + '10::/64 ' + P + 'a2::1'] },
      PC1: { ipv6: P + '10::11', ipv6Hossz: 64, ipv6Atjaro: VIP },
      PC2: { ipv6: P + '10::12', ipv6Hossz: 64, ipv6Atjaro: VIP },
    };

    var celok = [
      { tipus: 'fhrp', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', vip6: VIP, prio: 120, szoveg: 'R1 (' + nev(v1) + '): VRRPv3 IPv6-csoport {CSOP}, virtuális cím ' + VIP + ', prioritás 120' },
      { tipus: 'fhrp', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', vip6: VIP, prio: 100, szoveg: 'R2 (' + nev(v2) + '): ugyanaz a csoport és virtuális cím, alapprioritás (100)' },
      { tipus: 'fhrp-szerep', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', szerep: 'vezeto', szoveg: 'R1 a Master (ő viszi a forgalmat)' },
      { tipus: 'fhrp-szerep', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', szerep: 'tartalek', szoveg: 'R2 a Backup (átveszi, ha R1 kiesik)' },
      { tipus: 'ping', honnan: 'PC1', ip: '2001:db8:ffff::1', meleg: 2, vart: true, szoveg: 'Ping PC1 → 2001:db8:ffff::1 (az internet) megy a virtuális átjárón át' },
      { tipus: 'ping', honnan: 'PC2', ip: '2001:db8:ffff::1', meleg: 2, vart: true, szoveg: 'Ping PC2 → 2001:db8:ffff::1 megy' },
    ];

    function leiroParancs(rr, prio, n) {
      return rr.mt
        ? 'R' + n + '-en: `/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} priority=' + prio + ' version=3 v3-protocol=ipv6`, majd `/ipv6 address add address=' + VIP + '/64 interface=vrrp{CSOP}`'
        : 'R' + n + '-en: `fhrp version vrrp v3`, `interface g0/0/0`, `vrrp {CSOP} address-family ipv6`, `address ' + (vegyes ? 'FE80::200:5EFF:FE00:20{CSOP}' : 'FE80::1') + ' primary`, `address ' + VIP + '/64`, `priority ' + prio + '`, `exit-vrrp`';
    }
    function tipp(rr) {
      return rr.mt
        ? ['MikroTiken az IPv6-os VRRP a version=3 és a v3-protocol=ipv6 beállítással megy.', 'A virtuális címet a vrrp-interfészre tedd (/ipv6 address), nem a fizikai portra.']
        : ['Ciscón a VRRPv3-hoz előbb globálisan be kell kapcsolni: fhrp version vrrp v3.',
          'Az IPv6-os VRRP-csoportnak kell egy virtuális link-local cím (primary) és a globális virtuális cím is.'];
    }

    var lepesek = [
      { cel: 'R1 (' + nev(v1) + '): IPv6-os VRRP-csoport {CSOP} a ' + VIP + ' virtuális címmel és 120-as prioritással (ő legyen a Master).',
        parancsok: leiroParancs(a, 120, 1), tippek: tipp(a) },
      { cel: 'R2 (' + nev(v2) + '): ugyanaz a VRRP-csoport és virtuális cím, alapprioritással (100).',
        parancsok: leiroParancs(b, 100, 2), tippek: tipp(b) },
      { cel: 'Nézd meg, hogy R1 a Master, R2 a Backup, és hogy a gépek elérik az internetet (2001:db8:ffff::1).',
        parancsok: 'R1-en: ' + (a.mt ? '`/interface vrrp print`' : '`show vrrp brief`') + '; PC1-en: `ping 2001:db8:ffff::1`',
        tippek: ['Két Master esetén eltér a VRRP-verzió, a csoportszám vagy a virtuális cím.', 'A gépek IPv6-címe és átjárója (a virtuális cím) már be van állítva.'] },
      { cel: 'Próbáld ki a hibatűrést: kapcsold le R1 interfészeit, nézd meg, hogy R2 lett a Master és a ping megy, majd kapcsold vissza R1-et.',
        parancsok: a.mt ? 'R1-en: `/interface disable ether1`, `/interface disable ether2`; majd `/interface enable ether1`, `/interface enable ether2`'
          : 'R1-en: `shutdown` a g0/0/0 és g0/0/1 interfészen; majd `no shutdown` mindkettőn',
        tippek: ['R2 három hirdetés (kb. 3 másodperc) kimaradása után veszi át a Master szerepet.', 'A preempt miatt R1 visszatérés után visszaveszi a vezetést.'] },
    ];

    var bemutato = [
      { hol: 'eszkoz', eszkoz: 'R1', szoveg: 'Kezdjük az elsődleges routerrel: kattints R1-re.',
        miert: 'A gépek IPv6-címe és átjárója (a virtuális cím) már kész; a routerek LAN- és ISP-oldali IPv6-címei is. Csak a VRRP hiányzik.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: a.mt ? 'Hozd létre a VRRP-interfészt: `/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} priority=120 version=3 v3-protocol=ipv6`, majd a virtuális cím: `/ipv6 address add address=' + VIP + '/64 interface=vrrp{CSOP}`.'
          : 'Kapcsold be a VRRPv3-at, és állítsd be a csoportot: `fhrp version vrrp v3`, `interface g0/0/0`, `vrrp {CSOP} address-family ipv6`, `address ' + (vegyes ? 'FE80::200:5EFF:FE00:20{CSOP}' : 'FE80::1') + ' primary`, `address ' + VIP + '/64`, `priority 120`, `exit-vrrp`.',
        miert: 'IPv6-on a VRRP csak a 3-as verzióval megy. A virtuális link-local cím (FE80::…) az, amelyet a gépek a szomszéd-felderítéshez használnak; a globális cím a tényleges átjáró. A virtuális MAC-cím 0000.5e00.02XX.',
        be: a.konfig(120),
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', vip6: VIP, prio: 120 } },
      { hol: 'eszkoz', eszkoz: 'R2', szoveg: 'Most a tartalék router: kattints R2-re.', miert: 'R2 ugyanahhoz a csoporthoz csatlakozik, alapprioritással.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R2' } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: b.mt ? 'Ugyanezt R2-n: `/interface vrrp add name=vrrp{CSOP} interface=ether1 vrid={CSOP} version=3 v3-protocol=ipv6`, `/ipv6 address add address=' + VIP + '/64 interface=vrrp{CSOP}`.'
          : 'Ugyanezt R2-n, prioritás nélkül: `fhrp version vrrp v3`, `interface g0/0/0`, `vrrp {CSOP} address-family ipv6`, `address ' + (vegyes ? 'FE80::200:5EFF:FE00:20{CSOP}' : 'FE80::1') + ' primary`, `address ' + VIP + '/64`, `exit-vrrp`.',
        miert: 'Ugyanaz a csoportszám és virtuális cím, mint R1-en. A prioritás marad 100, ezért R2 lesz a Backup.',
        be: b.konfig(100).filter(function (s) { return !/^priority 100$/.test(s); }).map(function (s) { return s.replace(/ priority=100/, ''); }),
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', vip6: VIP } },
      { hol: 'terminal', eszkoz: 'R1', szoveg: 'Nézd meg az állapotot R1-en: ' + (a.mt ? '`/interface vrrp print`' : '`end`, `show vrrp brief`') + '.',
        miert: 'Látszik a csoportszám, a prioritás, a virtuális cím és az állapot (Master / Backup).',
        be: a.show, kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: a.showSzavak } },
      { hol: 'eszkoz', eszkoz: 'PC1', szoveg: 'Most a gépek: kattints PC1-re.', miert: 'A PC-k IPv6-átjárója a virtuális cím.', kesz: { tipus: 'kivalasztva', eszkoz: 'PC1' } },
      { hol: 'terminal', eszkoz: 'PC1', szoveg: 'PC1 parancssorában: `ping 2001:db8:ffff::1` (ez az internet).',
        miert: 'A csomag a virtuális MAC-címre megy, amelyet a Master vesz át – a Backup nem dolgozik.',
        be: ['ping 2001:db8:ffff::1'], kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Próba: R1 kiesik. ' + (a.mt ? '`/interface disable ether1`, `/interface disable ether2`.' : '`configure terminal`, majd `shutdown` a g0/0/0 és a g0/0/1 interfészen, `end`.'),
        miert: 'Mindkét interfész lekapcsolása egy teljesen kiesett routert modellez. R2 nem kap több hirdetést, és kb. 3 másodperc után Master lesz.',
        be: a.mt ? a.le() : a.le().slice(1), kesz: { tipus: 'fhrp-szerep', eszkoz: 'R2', port: b.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', szerep: 'vezeto' } },
      { hol: 'terminal', eszkoz: 'PC2', szoveg: 'PC2 parancssorában: `ping 2001:db8:ffff::1`.',
        miert: 'A gép semmit nem vett észre: ugyanazt a virtuális címet használja, csak most R2 válaszol rá.',
        be: ['ping 2001:db8:ffff::1'], kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1 visszatér: ' + (a.mt ? '`/interface enable ether1`, `/interface enable ether2`.' : '`configure terminal`, `no shutdown` a g0/0/0 és a g0/0/1 interfészen, `end`.'),
        miert: 'A VRRP preempt alapból be van kapcsolva, ezért a nagyobb prioritású R1 visszaveszi a Master szerepet.',
        be: a.fel(), kesz: { tipus: 'fhrp-szerep', eszkoz: 'R1', port: a.lan, proto: 'vrrp', csalad: 6, csoport: '{CSOP}', szerep: 'vezeto' } },
      { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés megnézi a két router csoportját és szerepét, és valódi pingekkel azt is, hogy a gépek elérik az internetet.',
        kesz: { tipus: 'ellenorzes' } },
    ];

    var leiras = [
      'Az irodai hálózat (2001:db8:{NET}:10::/64) két routere R1 (' + nev(v1) + ') és R2 (' + nev(v2) + '); mindkettő az internetszolgáltatóhoz (ISP) is kapcsolódik. '
        + 'A gépek átjárója a közös virtuális cím (' + VIP + '), de a routereken még nincs redundancia-protokoll.',
      'Állíts be VRRP-t IPv6-on (VRRPv3): R1 legyen a Master, R2 a Backup. ' + (vegyes ? 'A két router különböző gyártótól való, a VRRP mégis együttműködik.' : 'A VRRP nyílt szabvány, minden gyártónál ugyanígy működik.'),
      'A routerek IPv6-címei és útvonalai, valamint a gépek címe és átjárója már készen vannak.',
    ];
    return { leiras: leiras, lepesek: lepesek, bemutato: bemutato, celok: celok, kiindulo: kiindulo, topologia: topologia };
  }

  var f = {
    azon: 'vrrp-2',
    tipus: 'FHRP',
    cim: 'VRRPv3 IPv6-on',
    szint: 'haladó',
    fhrp: true,
    fhrpElore: 60000,
    valtozok: {
      NET: { tipus: 'szam', alap: 10, min: 2, max: 90 },
      CSOP: { tipus: 'szam', alap: 1, min: 1, max: 9 },
    },
    cimterv: [
      { eszkoz: 'R1', interfesz: 'LAN', ip: '2001:db8:{NET}:10::2/64', hova: 'SW1' },
      { eszkoz: 'R2', interfesz: 'LAN', ip: '2001:db8:{NET}:10::3/64', hova: 'SW1' },
      { eszkoz: 'R1 és R2', interfesz: 'VRRP', ip: '2001:db8:{NET}:10::1/64', hova: 'virtuális átjáró' },
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: '2001:db8:{NET}:10::11/64', atjaro: '2001:db8:{NET}:10::1', hova: 'SW1 Fa0/3' },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: '2001:db8:{NET}:10::12/64', atjaro: '2001:db8:{NET}:10::1', hova: 'SW1 Fa0/4' },
    ],
    magyarazat: [
      {
        cim: 'VRRPv3 és IPv6',
        szoveg: [
          'IPv6-on csak a VRRP 3-as verziója használható (RFC 5798): a régi, 2-es verzió csak IPv4-et tud. A Ciscón ezért kell előbb globálisan bekapcsolni az fhrp version vrrp v3 parancsot, és a csoport az interfészen egy „address-family” almódban él.',
          'A virtuális MAC-cím IPv6-on 0000.5e00.02XX (IPv4-en 0000.5e00.01XX), ahol XX a csoportszám.',
        ],
      },
      {
        cim: 'Virtuális link-local és globális cím',
        szoveg: [
          'Az IPv6-os szomszéd-felderítés (ND) link-local címekkel dolgozik, ezért az IPv6-os VRRP-csoportnak kell egy virtuális link-local cím. A Ciscón ezt kézzel adod meg (address … primary), a MikroTik a virtuális MAC-ből képzi (EUI-64).',
          'Vegyes Cisco + MikroTik hálózatban a Cisco oldalán pontosan ezt a képzett címet kell megadni, különben a két router nem ugyanazt a virtuális link-local címet hirdeti.',
        ],
      },
      {
        cim: 'Hibakeresési sorrend',
        szoveg: [[
          'Cisco: `show vrrp brief`, `show vrrp`. MikroTik: `/interface vrrp print detail`.',
          'Két Master: a VRRP-verzió (v3 kell), a csoportszám vagy a virtuális cím eltér.',
          'Ciscón: megvan-e az fhrp version vrrp v3, és a csoport address-family ipv6 almódban van-e.',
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
