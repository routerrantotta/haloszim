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

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'vrrp-2'; })[0];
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
  function szerep(e, s) { return { tipus: 'fhrp-szerep', eszkoz: e, port: 'ge-0/0/0', proto: 'vrrp', csoport: '{CSOP}', szerep: s, csalad: 6 }; }
  var R1KI = ['set interfaces ge-0/0/0 disable', 'set interfaces ge-0/0/1 disable'];
  var R1BE = ['delete interfaces ge-0/0/0 disable', 'delete interfaces ge-0/0/1 disable'];
  var pc = mt.celok.filter(function (c) { return c.tipus === 'pc-ip'; });

  var UT = 'set interfaces ge-0/0/0 unit 0 family inet6 address 2001:db8:{NET}:10::';
  var g1 = UT + '2/64 vrrp-inet6-group {CSOP} ', g2 = UT + '3/64 vrrp-inet6-group {CSOP} ';
  function csoport(g, extra) { return konf(['set protocols vrrp version-3', g + 'virtual-inet6-address 2001:db8:{NET}:10::1', g + 'virtual-link-local-address fe80::{CSOP}', g + 'accept-data'].concat(extra)); }
  var lepes = [], teendo = [];
  function valaszt(e) { lepes.push({ hol: 'eszkoz', eszkoz: e, szoveg: 'Kattints ' + e + '-re.', miert: 'Minden eszköznek saját parancssora van.', kesz: { tipus: 'kivalasztva', eszkoz: e } }); }
  function T(e, cl, be, miert, k, tipp) { var x = L(e, cl, be, miert, k, tipp); lepes.push(x.demo); teendo.push(x.teendo); }
  valaszt('R1');
  T('R1', 'Az 1. routeren vedd fel az IPv6-os VRRP-csoportot ({CSOP}) a 2001:db8:{NET}:10::1 virtuális címmel és 120-as prioritással.',
    csoport(g1, [g1 + 'priority 120']), 'IPv6-hoz VRRPv3 kell, és egy közös link-local cím is.', cel(mt.celok[0]), 'A csoport a `family inet6 address … vrrp-inet6-group` ágban van.');
  valaszt('R2');
  T('R2', 'A 2. routeren ugyanez a csoport és virtuális cím, alapprioritással (100).', csoport(g2, []),
    'A csoportszámnak és a virtuális címnek egyeznie kell.', cel(mt.celok[1]), 'Itt is kell a `set protocols vrrp version-3`.');
  valaszt('PC1');
  T('PC1', 'Ellenőrizd, hogy a gépek elérik az internetet (2001:db8:ffff::1).', ['ping 2001:db8:ffff::1'], 'A gépek átjárója a virtuális cím.', P('PC1', 'ping'), 'Ha nem megy, várj pár másodpercet.');
  valaszt('R1');
  T('R1', 'Nézd meg, hogy R1 a master.', ['show vrrp summary'], 'A VR state oszlop mutatja a szerepet.', P('R1', 'show vrrp summary'), 'Operációs módban: `show vrrp summary`.');
  T('R1', 'Próbáld ki a hibatűrést: kapcsold le R1 interfészeit, és nézd meg, hogy R2 veszi át a szerepet.', konf(R1KI), 'Ha a master eltűnik, a backup átveszi.', szerep('R2', 'vezeto'), 'A port lekapcsolása: `set interfaces … disable`.');
  valaszt('PC2');
  T('PC2', 'Pingeld meg az internetet PC2-ről is: R1 nélkül is mennie kell.', ['ping 2001:db8:ffff::1'], 'Ez a redundancia lényege.', P('PC2', 'ping'), 'Ha nem megy, várj pár másodpercet.');
  valaszt('R1');
  T('R1', 'Kapcsold vissza R1 interfészeit: ő lesz újra a master.', konf(R1BE), 'A nagyobb prioritású router visszaveszi a szerepet.', szerep('R1', 'vezeto'), 'A letiltás törlése: `delete interfaces … disable`.');
  lepes.push(mt.bemutato[mt.bemutato.length - 1]);
  var cimek = function (u, h) { return ['set interfaces ge-0/0/0 unit 0 family inet6 address 2001:db8:{NET}:10::' + u + '/64', 'set interfaces ge-0/0/1 unit 0 family inet6 address 2001:db8:{NET}:' + h + '::1/64', 'set routing-options rib inet6.0 static route ::/0 next-hop 2001:db8:{NET}:' + h + '::2']; };
  f.gyartok.juniper = {
    lepesek: teendo, bemutato: lepes, celok: celok, topologia: topo(MAP),
    kiindulo: { R1: { parancsok: cimek('2', 'a1') }, R2: { parancsok: cimek('3', 'a2') }, ISP: mt.kiindulo.ISP, PC1: mt.kiindulo.PC1, PC2: mt.kiindulo.PC2 },
    leiras: [mt.leiras[0].replace(/\(MikroTik\)/g, '(Juniper)'), mt.leiras[1], mt.leiras[2], 'A Junosban az IPv6-os VRRP-csoport a LAN-port IPv6-címe alatt van, és a VRRPv3-at be kell kapcsolni.'],
  };
}(typeof window !== 'undefined' ? window : globalThis));
