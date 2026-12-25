/*
 * Haloszim feladatok: többterületű OSPF (összevonás, virtual link, stub, NSSA) – Cisco, MikroTik, vegyes, Juniper.
 */
(function (g) {
  var M = '255.255.255.0';
  var M30 = '255.255.255.252';
  var GY = {
    cisco: { R1: 'c', R2: 'c', R3: 'c', R4: 'c' },
    mikrotik: { R1: 'm', R2: 'm', R3: 'm', R4: 'm' },
    juniper: { R1: 'j', R2: 'j', R3: 'j', R4: 'j' },
  };
  function port(t, i) { return t === 'm' ? 'ether' + (i + 1) : t === 'j' ? 'ge-0/0/' + i : 'GigabitEthernet0/0/' + i; }
  function G(c, szoveg) { var k = {}; for (var n in c) k[n] = c[n]; k.szoveg = szoveg; return k; }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés a routerek beállításait és próbapingeket néz.', kesz: { tipus: 'ellenorzes' } };

  // ---- kiinduló beállítás egy routerre ----------------------------------
  // leiras: { id, ifek: [{ i | lo: true, ip, v6, t: terület (null: nincs OSPF), passziv }], teruletek: {T: típus}, statikus: [[cél, átjáró]], statikus6, ujra: 'static'|'connected' }
  function cisco(d) {
    var k = ['ipv6 unicast-routing'];
    if (d.id) {
      ['router ospf 1', 'ipv6 router ospf 1'].forEach(function (r) {
        k.push(r, 'router-id ' + d.id);
        (d.stub || []).forEach(function (x) { k.push('area ' + x); });
        if (d.ujra) k.push(d.ujra === 'connected' && r === 'router ospf 1' ? 'redistribute connected subnets' : r === 'router ospf 1' ? 'redistribute static subnets' : 'redistribute ' + d.ujra);
        k.push('exit');
      });
      (d.extra || []).forEach(function (x) { k.push(x); });
    }
    d.ifek.forEach(function (f) {
      k.push('interface ' + (f.lo ? 'Loopback0' : port('c', f.i)), 'ip address ' + f.ip + ' ' + (f.m || M));
      if (f.v6) k.push('ipv6 address ' + f.v6);
      if (f.t !== undefined && d.id) {
        k.push('ip ospf 1 area ' + f.t);
        if (f.v6) k.push('ipv6 ospf 1 area ' + f.t);
      }
      if (!f.lo) k.push('no shutdown');
      k.push('exit');
      if (f.passziv && d.id) k.push('router ospf 1', 'passive-interface ' + port('c', f.i), 'exit', 'ipv6 router ospf 1', 'passive-interface ' + port('c', f.i), 'exit');
    });
    (d.statikus || []).forEach(function (s) { k.push('ip route ' + s[0] + ' ' + s[1] + ' ' + s[2]); });
    (d.statikus6 || []).forEach(function (s) { k.push('ipv6 route ' + s[0] + ' ' + s[1]); });
    return { parancsok: k };
  }
  function mtTerulet(T) { return T === 0 ? 'backbone' : 'area' + T; }
  function mikrotik(d) {
    var k = [];
    var hossz = function (m) { return m === M30 ? '/30' : '/24'; };
    d.ifek.forEach(function (f) {
      var p = f.lo ? 'lo' : port('m', f.i);
      k.push('/ip address add address=' + f.ip + hossz(f.m) + ' interface=' + p);
      if (f.v6) k.push('/ipv6 address add address=' + f.v6 + ' interface=' + p);
    });
    (d.statikus || []).forEach(function (s) { k.push('/ip route add dst-address=' + s[0] + '/24 gateway=' + s[2]); });
    (d.statikus6 || []).forEach(function (s) { k.push('/ipv6 route add dst-address=' + s[0] + ' gateway=' + s[1]); });
    if (d.id) {
      var ter = {};
      d.ifek.forEach(function (f) { if (f.t !== undefined) ter[f.t] = true; });
      [['v2', 2, ''], ['v3', 3, '-v6']].forEach(function (v) {
        k.push('/routing ospf instance add name=' + v[0] + ' version=' + v[1] + ' router-id=' + d.id + (d.ujra ? ' redistribute=' + d.ujra : ''));
        Object.keys(ter).forEach(function (T) {
          var s = (d.stub || []).filter(function (x) { return x.split(' ')[0] === T; })[0];
          k.push('/routing ospf area add name=' + mtTerulet(Number(T)) + v[2] + ' instance=' + v[0] + ' area-id=0.0.0.' + T + (s ? ' type=' + s.split(' ')[1] : ''));
        });
        d.ifek.forEach(function (f) {
          if (f.t === undefined || (v[1] === 3 && !f.v6)) return;
          k.push('/routing ospf interface-template add area=' + mtTerulet(f.t) + v[2] + ' interfaces=' + (f.lo ? 'lo' : port('m', f.i)) + (f.passziv ? ' passive=yes' : ''));
        });
      });
    }
    return { parancsok: k };
  }
  function juniper(d) {
    var k = [];
    var hossz = function (m) { return m === M30 ? '/30' : '/24'; };
    d.ifek.forEach(function (f) {
      var p = f.lo ? 'lo0' : port('j', f.i);
      k.push('set interfaces ' + p + ' unit 0 family inet address ' + f.ip + hossz(f.m));
      if (f.v6) k.push('set interfaces ' + p + ' unit 0 family inet6 address ' + f.v6);
    });
    (d.statikus || []).forEach(function (s) { k.push('set routing-options static route ' + s[0] + '/24 next-hop ' + s[2]); });
    (d.statikus6 || []).forEach(function (s) { k.push('set routing-options rib inet6.0 static route ' + s[0] + ' next-hop ' + s[1]); });
    if (d.id) {
      k.push('set routing-options router-id ' + d.id);
      if (d.ujra) {
        k.push('set policy-options policy-statement KULSO from protocol ' + (d.ujra === 'connected' ? 'direct' : d.ujra),
          'set policy-options policy-statement KULSO then accept', 'set protocols ospf export KULSO', 'set protocols ospf3 export KULSO');
      }
      d.ifek.forEach(function (f) {
        if (f.t === undefined) return;
        var p = f.lo ? 'lo0' : port('j', f.i);
        (f.v6 ? ['ospf', 'ospf3'] : ['ospf']).forEach(function (o) {
          k.push('set protocols ' + o + ' area ' + f.t + ' interface ' + p + (f.passziv ? ' passive' : ''));
        });
      });
    }
    return { parancsok: k };
  }
  function kiindulo(gy, routerek, pc, isp) {
    var ki = {};
    Object.keys(routerek).forEach(function (n) { ki[n] = (gy[n] === 'm' ? mikrotik : gy[n] === 'j' ? juniper : cisco)(routerek[n]); });
    if (isp) ki.ISP = cisco(isp);
    for (var p in pc) ki[p] = pc[p];
    return ki;
  }

  // ---- lépések ----------------------------------------------------------
  // Ciscón a mód (konfig / privilegizált) magától követve van.
  function lepesAlkoto(gy) {
    var mod = {};
    var lista = [];
    function add(eszkoz, cel, be, miert, kesz, tipp, hol) {
      var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
      lista.push({
        teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
        demo: { hol: hol || 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
      });
    }
    return {
      lista: lista,
      // beállító lépés: c = Cisco parancsok (globális konfig módból), m = RouterOS parancsok,
      // j = Juniper: { be: set/delete sorok, miert?, tipp? } (a commit magától a végére kerül)
      beallit: function (eszkoz, cel, c, m, miert, kesz, tipp, j) {
        if (gy[eszkoz] === 'm') return add(eszkoz, cel, m, miert, kesz, tipp);
        if (gy[eszkoz] === 'j') {
          var jbe = (mod[eszkoz] === 'konfig' ? [] : ['configure']).concat(j.be, ['commit']);
          mod[eszkoz] = 'konfig';
          return add(eszkoz, cel, jbe, j.miert || miert, kesz, j.tipp || tipp);
        }
        var be = !mod[eszkoz] ? ['enable', 'configure terminal'] : mod[eszkoz] === 'priv' ? ['configure terminal'] : [];
        mod[eszkoz] = 'konfig';
        add(eszkoz, cel, be.concat(c), miert, kesz, tipp);
      },
      nez: function (eszkoz, cel, c, m, miert, tipp, j) {
        if (gy[eszkoz] === 'm') return add(eszkoz, cel, [m], miert, P(eszkoz, m), tipp || m);
        if (gy[eszkoz] === 'j') {
          var sor = (mod[eszkoz] === 'konfig' ? 'run ' : '') + j.be;
          return add(eszkoz, cel, [sor], j.miert || miert, P(eszkoz, j.be), j.be);
        }
        var be = !mod[eszkoz] ? ['enable'] : mod[eszkoz] === 'konfig' ? ['end'] : [];
        mod[eszkoz] = 'priv';
        add(eszkoz, cel, be.concat([c]), miert, P(eszkoz, c), tipp || c);
      },
      ping: function (pc, cel, ip, miert) { add(pc, cel, ['ping ' + ip], miert, P(pc, 'ping ' + ip), 'ping <cím>'); },
    };
  }
  function valtozat(l, tobbi) {
    tobbi.lepesek = l.lista.map(function (x) { return x.teendo; });
    tobbi.bemutato = l.lista.map(function (x) { return x.demo; }).concat([ELLENORZES]);
    return tobbi;
  }
  function eszkozok(lista, gy) {
    return lista.map(function (e) {
      var k = {}; for (var n in e) k[n] = e[n];
      if (e.tipus === 'router') k.gyarto = gy[e.nev] === 'm' ? 'mikrotik' : gy[e.nev] === 'j' ? 'juniper' : 'cisco';
      return k;
    });
  }
  function feladat(alap, epit, vegyesGy) {
    var f = alap;
    var c = epit(GY.cisco);
    for (var k in c) f[k] = c[k];
    var mt = epit(GY.mikrotik);
    var v = epit(vegyesGy);
    f.gyartok = { mikrotik: mt, vegyes: v, juniper: epit(GY.juniper) };
    (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
  }

  // =====================================================================
  // 1. feladat: területek, virtual link, összevonás
  // =====================================================================
  var ESZKOZ1 = [
    { nev: 'R1', tipus: 'router', x: 100, y: 200 },
    { nev: 'R2', tipus: 'router', x: 270, y: 200 },
    { nev: 'R3', tipus: 'router', x: 470, y: 200 },
    { nev: 'R4', tipus: 'router', x: 660, y: 200 },
    { nev: 'ISP', tipus: 'router', x: 470, y: 60, felirat: 'fent' },
    { nev: 'PC1', tipus: 'pc', x: 100, y: 360 },
    { nev: 'PC2', tipus: 'pc', x: 660, y: 360 },
  ];
  function topo1(gy) {
    return {
      meret: { szel: 780, mag: 475 },
      eszkozok: eszkozok(ESZKOZ1, { R1: gy.R1, R2: gy.R2, R3: gy.R3, R4: gy.R4, ISP: 'c' }),
      kabelek: [
        ['R1', port(gy.R1, 0), 'PC1', 'FastEthernet0'], ['R1', port(gy.R1, 1), 'R2', port(gy.R2, 0)],
        ['R2', port(gy.R2, 1), 'R3', port(gy.R3, 0)], ['R3', port(gy.R3, 1), 'R4', port(gy.R4, 0)],
        ['R3', port(gy.R3, 2), 'ISP', 'GigabitEthernet0/0/0'], ['R4', port(gy.R4, 1), 'PC2', 'FastEthernet0'],
      ],
    };
  }
  var PC1 = { ip: '10.1.0.10', maszk: M, atjaro: '10.1.0.1' };
  var PC2 = { ip: '10.4.0.10', maszk: M, atjaro: '10.4.0.1' };
  var ISP1 = {
    ifek: [{ i: 0, ip: '10.0.99.2', m: M30 }, { lo: true, ip: '172.16.0.1' }],
    extra: [],
    statikus: [['0.0.0.0', '0.0.0.0', '10.0.99.1']],
  };
  function isp1() {
    var k = cisco(ISP1).parancsok;
    k.push('interface Loopback1', 'ip address 172.16.1.1 255.255.255.0', 'exit');
    return { parancsok: k };
  }
  var R1_1 = { id: '1.1.1.1', ifek: [{ i: 0, ip: '10.1.0.1', v6: '2001:db8:1::1/64', t: 1, passziv: true }, { i: 1, ip: '10.0.12.1', m: M30, v6: '2001:db8:12::1/64', t: 1 }, { lo: true, ip: '10.1.1.1', v6: '2001:db8:1:1::1/64', t: 1 }] };
  function r2_1(kesz) { return { id: kesz ? '2.2.2.2' : null, ifek: [{ i: 0, ip: '10.0.12.2', m: M30, v6: '2001:db8:12::2/64', t: kesz ? 1 : undefined }, { i: 1, ip: '10.0.23.1', m: M30, v6: '2001:db8:23::1/64', t: kesz ? 0 : undefined }] }; }
  function r3_1(kesz) {
    return { id: '3.3.3.3', ifek: [{ i: 0, ip: '10.0.23.2', m: M30, v6: '2001:db8:23::2/64', t: 0 }, { i: 1, ip: '10.0.34.1', m: M30, v6: '2001:db8:34::1/64', t: kesz ? 2 : undefined }, { i: 2, ip: '10.0.99.1', m: M30 }],
      statikus: [['172.16.0.0', M, '10.0.99.2'], ['172.16.1.0', M, '10.0.99.2']] };
  }
  function r4_1(kesz) { return { id: kesz ? '4.4.4.4' : null, ifek: [{ i: 0, ip: '10.0.34.2', m: M30, v6: '2001:db8:34::2/64', t: kesz ? 2 : undefined }, { i: 1, ip: '10.4.0.1', v6: '2001:db8:4::1/64', t: kesz ? 3 : undefined, passziv: true }] }; }

  var CIMTERV1 = [
    { eszkoz: 'R1', interfesz: 'LAN (area 1)', ip: '10.1.0.1/24', hova: 'PC1; IPv6: 2001:db8:1::1/64' },
    { eszkoz: 'R1', interfesz: 'loopback (area 1)', ip: '10.1.1.1/24', hova: 'IPv6: 2001:db8:1:1::1/64' },
    { eszkoz: 'R1', interfesz: 'R2 felé (area 1)', ip: '10.0.12.1/30', hova: 'R2 (10.0.12.2)' },
    { eszkoz: 'R2', interfesz: 'R3 felé (area 0)', ip: '10.0.23.1/30', hova: 'R3 (10.0.23.2)' },
    { eszkoz: 'R3', interfesz: 'R4 felé (area 2)', ip: '10.0.34.1/30', hova: 'R4 (10.0.34.2)' },
    { eszkoz: 'R3', interfesz: 'ISP felé', ip: '10.0.99.1/30', hova: 'ISP (10.0.99.2), mögötte 172.16.0.0/24 és 172.16.1.0/24' },
    { eszkoz: 'R4', interfesz: 'LAN (area 3)', ip: '10.4.0.1/24', hova: 'PC2; IPv6: 2001:db8:4::1/64' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '10.1.0.10/24', hova: 'R1' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '10.4.0.10/24', hova: 'R4' },
  ];

  function ospfC(eszkoz, gy, ifek, csalad) {
    return ifek.map(function (x) { return { tipus: 'ospf', eszkoz: eszkoz, csalad: csalad, interfeszek: [port(gy[eszkoz], x[0])], terulet: x[1] }; });
  }
  function ciscoOspf(id, ifek, v6) {
    var k = [(v6 ? 'ipv6 ' : '') + 'router ospf 1', 'router-id ' + id, 'exit'];
    ifek.forEach(function (x) { k.push('interface g0/0/' + x[0], (v6 ? 'ipv6' : 'ip') + ' ospf 1 area ' + x[1], 'exit'); });
    return k;
  }
  function mtOspf(id, ifek, v6) {
    var inst = v6 ? 'v3' : 'v2';
    var k = ['/routing ospf instance add name=' + inst + ' version=' + (v6 ? 3 : 2) + ' router-id=' + id];
    ifek.forEach(function (x) {
      var a = mtTerulet(x[1]) + (v6 ? '-v6' : '');
      k.push('/routing ospf area add name=' + a + ' instance=' + inst + ' area-id=0.0.0.' + x[1]);
      k.push('/routing ospf interface-template add area=' + a + ' interfaces=ether' + (x[0] + 1) + (x[2] ? ' passive=yes' : ''));
    });
    return k;
  }
  function vlink(l, gy, eszkoz, szomszed, v6, elso) {
    var cs = v6 ? 6 : 4;
    var s = v6 ? '-v6' : '';
    var m = [];
    if (eszkoz === 'R4') m.push('/routing ospf area add name=backbone' + s + ' instance=' + (v6 ? 'v3' : 'v2') + ' area-id=0.0.0.0');
    m.push('/routing ospf interface-template add area=backbone' + s + ' type=virtual-link vlink-transit-area=area2' + s + ' vlink-neighbor-id=' + szomszed);
    l.beallit(eszkoz, 'Virtual link a(z) ' + szomszed + ' router felé a 2-es területen át (' + (v6 ? 'IPv6' : 'IPv4') + ')',
      [(v6 ? 'ipv6 ' : '') + 'router ospf 1', 'area 2 virtual-link ' + szomszed, 'exit'], m,
      elso ? 'Ez még csak az egyik vége: a link akkor él, ha a másik ABR is beállítja. A virtual link a túloldal router ID-jét kéri, nem az IP-címét.'
        : 'Mindkét vége kész: a 3-as terület most (logikailag) a gerinchez kapcsolódik.',
      { tipus: 'ospf-vlink', eszkoz: eszkoz, szomszed: szomszed, terulet: 2, csalad: cs, beirva: !!elso },
      'area <tranzit terület> virtual-link <a másik router ID-je>',
      { be: ['set protocols ' + (v6 ? 'ospf3' : 'ospf') + ' area 0 virtual-link neighbor-id ' + szomszed + ' transit-area 2'],
        tipp: 'area 0 virtual-link neighbor-id <a másik router ID-je> transit-area <tranzit terület>' });
  }

  // Juniper: interfész felvétele OSPF-területbe.
  function jnOspf(v6, ifek) {
    return ifek.map(function (x) { return 'set protocols ' + (v6 ? 'ospf3' : 'ospf') + ' area ' + x[1] + ' interface ge-0/0/' + x[0] + (x[2] ? ' passive' : ''); });
  }
  function epit1(gy) {
    var l = lepesAlkoto(gy);
    var vegyes = gy.R3 === 'c';
    var R2IF = [[0, 1], [1, 0]];
    l.beallit('R2', 'R2 legyen ABR: R1 felé 1-es, R3 felé 0-s terület (IPv4)', ciscoOspf('2.2.2.2', R2IF), mtOspf('2.2.2.2', R2IF),
      'Az ABR (Area Border Router) az, amelyiknek több területben is van lába. Ő viszi át az útvonalakat egyik területből a másikba.',
      ospfC('R2', gy, R2IF, 4), 'Interfészenként add meg a területet',
      { be: ['set routing-options router-id 2.2.2.2'].concat(jnOspf(false, R2IF)), tipp: 'set protocols ospf area <terület> interface <port>' });
    l.beallit('R2', 'Ugyanez IPv6-ra (OSPFv3)', ciscoOspf('2.2.2.2', R2IF, true), mtOspf('2.2.2.2', R2IF, true),
      'Az OSPFv3 külön folyamat, külön adatbázissal. A router ID itt is 32 bites, IPv4-cím alakú szám.', ospfC('R2', gy, R2IF, 6), 'ipv6 ospf 1 area … / version=3 példány',
      { be: jnOspf(true, R2IF), tipp: 'set protocols ospf3 area <terület> interface <port>' });
    var R3IF = [[1, 2]];
    l.beallit('R3', 'R3 R4 felé menő portja kerüljön a 2-es területbe (IPv4 és IPv6)',
      ['interface g0/0/1', 'ip ospf 1 area 2', 'ipv6 ospf 1 area 2', 'exit'],
      ['/routing ospf area add name=area2 instance=v2 area-id=0.0.0.2', '/routing ospf interface-template add area=area2 interfaces=ether2',
        '/routing ospf area add name=area2-v6 instance=v3 area-id=0.0.0.2', '/routing ospf interface-template add area=area2-v6 interfaces=ether2'],
      'R3 így a 0-s és a 2-es terület között ABR.', ospfC('R3', gy, R3IF, 4).concat(ospfC('R3', gy, R3IF, 6)), 'A port mindkét protokollban a 2-es területbe kerül',
      { be: jnOspf(false, R3IF).concat(jnOspf(true, R3IF)) });
    var R4IF = [[0, 2], [1, 3, true]];
    l.beallit('R4', 'R4: R3 felé 2-es, a LAN felé 3-as terület, a LAN passzív (IPv4)',
      ciscoOspf('4.4.4.4', R4IF).concat(['router ospf 1', 'passive-interface g0/0/1', 'exit']), mtOspf('4.4.4.4', R4IF),
      'A 3-as terület nem ér hozzá a gerinchez (0-s területhez). Ez alaphelyzetben tilos: a LAN-ja nem fog látszani.',
      ospfC('R4', gy, R4IF, 4), 'Két interfész, két külön terület',
      { be: ['set routing-options router-id 4.4.4.4'].concat(jnOspf(false, R4IF)) });
    l.beallit('R4', 'Ugyanez R4-en IPv6-ra', ciscoOspf('4.4.4.4', R4IF, true).concat(['ipv6 router ospf 1', 'passive-interface g0/0/1', 'exit']), mtOspf('4.4.4.4', R4IF, true),
      'A két protokollt ugyanúgy kell felépíteni.', ospfC('R4', gy, R4IF, 6), 'ipv6 ospf 1 area … / version=3 példány',
      { be: jnOspf(true, R4IF) });
    l.nez('R3', 'Nézd meg R3 útvonaltábláját: megvan a 10.4.0.0/24?', 'show ip route', '/ip route print',
      'Nincs meg. A 3-as terület útvonalait csak egy gerinchez kapcsolódó ABR vihetné tovább, R4 pedig nem az.', undefined, { be: 'show route' });
    vlink(l, gy, 'R3', '4.4.4.4', false, true);
    vlink(l, gy, 'R4', '3.3.3.3', false);
    vlink(l, gy, 'R3', '4.4.4.4', true, true);
    vlink(l, gy, 'R4', '3.3.3.3', true);
    l.nez('R3', 'Ellenőrizd a virtual linket', 'show ip ospf virtual-links', '/routing ospf neighbor print',
      'Ciscón külön parancs mutatja, MikroTiken a szomszédok között látszik a túloldali router.', undefined,
      { be: 'show ospf neighbor', miert: 'A szomszédok között megjelent egy „vl-4.4.4.4” nevű sor: ez a virtual link.' });
    l.nez('R1', 'Nézd meg R1 útvonaltábláját az összevonás előtt', 'show ip route', '/ip route print',
      'A másik területekből jövő útvonalak „O IA” (inter-area) jelűek. MikroTiken mind egyszerűen „o”.', undefined,
      { be: 'show route', miert: 'Az OSPF-útvonalak preferenciája 10 (a külsőké 150). A Junos a táblában nem jelöli külön a területek közötti útvonalakat.' });
    l.beallit('R2', 'Vond össze az 1-es terület hálózatait 10.1.0.0/16 alá', ['router ospf 1', 'area 1 range 10.1.0.0 255.255.0.0', 'exit'],
      ['/routing ospf area range add area=area1 prefix=10.1.0.0/16'],
      'Összevonást területek között csak az ABR tud. A gerincbe egyetlen útvonal megy a két kisebb helyett.',
      { tipus: 'ospf-range', eszkoz: 'R2', terulet: 1, prefix: '10.1.0.0/16' }, 'area <terület> range <hálózat> <maszk>',
      { be: ['set protocols ospf area 1 area-range 10.1.0.0/16'], tipp: 'set protocols ospf area <terület> area-range <hálózat/hossz>' });
    l.beallit('R2', 'Ugyanez IPv6-ra: 2001:db8:1::/48', ['ipv6 router ospf 1', 'area 1 range 2001:db8:1::/48', 'exit'],
      ['/routing ospf area range add area=area1-v6 prefix=2001:db8:1::/48'],
      'A 2001:db8:1::/64 és a 2001:db8:1:1::/64 is belefér.', { tipus: 'ospf-range', eszkoz: 'R2', terulet: 1, prefix: '2001:db8:1::/48', csalad: 6 }, 'area 1 range <IPv6-előtag>',
      { be: ['set protocols ospf3 area 1 area-range 2001:db8:1::/48'], tipp: 'set protocols ospf3 area 1 area-range <IPv6-előtag>' });
    l.nez('R3', 'Nézd meg újra R3 tábláját', 'show ip route', '/ip route print', 'A 10.1.x hálózatok helyett egy 10.1.0.0/16 sor áll.', undefined, { be: 'show route' });
    l.beallit('R3', 'Hirdesd be R3 statikus útvonalait az OSPF-be', ['router ospf 1', 'redistribute static subnets', 'exit'],
      ['/routing ospf instance set v2 redistribute=static'],
      'Ettől R3 ASBR lesz: kívülről jövő útvonalat tesz az OSPF-be. Ezek „E2” típusúak.',
      { tipus: 'ospf-ujraeloszt', eszkoz: 'R3', mit: 'static' }, 'redistribute static subnets',
      { be: ['set policy-options policy-statement STATIKUS from protocol static', 'set policy-options policy-statement STATIKUS then accept',
        'set protocols ospf export STATIKUS'],
        miert: 'Junosban egy házirend (policy) mondja meg, mit hirdessen az OSPF kívülről. Ettől R3 ASBR lesz, az útvonalak külsők (preferencia 150).',
        tipp: 'policy-statement … from protocol static, then accept, majd protocols ospf export' });
    if (vegyes) {
      l.beallit('R3', 'Vond össze a két külső hálózatot 172.16.0.0/22 alá', ['router ospf 1', 'summary-address 172.16.0.0 255.255.252.0', 'exit'], [],
        'Külső útvonalakat az ASBR tud összevonni (nem az area range, az csak területek között működik).',
        { tipus: 'ospf-kulso-osszegzes', eszkoz: 'R3', prefix: '172.16.0.0/22' }, 'summary-address <hálózat> <maszk>');
    }
    l.nez('R1', 'Nézd meg R1 tábláját a külső útvonalakkal', gy.R1 === 'c' ? 'show ip route ospf' : '', '/routing ospf lsa print',
      vegyes ? 'Egyetlen 172.16.0.0/22 külső útvonal látszik.' : 'Két külső (external) bejegyzés látszik. RouterOS-ben ezeket nem lehet egy paranccsal összevonni.', undefined,
      { be: 'show route protocol ospf', miert: 'Két külső útvonal látszik, [OSPF/150] preferenciával.' });
    l.ping('PC1', 'Pingeld PC1-ről a külső hálózatot', '172.16.1.1', 'A csomag három területen kívül, az ISP-nél kap választ. Ha az első ping elveszik (ARP), futtasd újra.');
    l.ping('PC1', 'Pingeld PC1-ről PC2-t', '10.4.0.10', 'A forgalom az 1-es, 0-s, 2-es és 3-as területen halad át.');

    var celok = [
      G({ tipus: 'ospf-szomszed', eszkoz: 'R2', szomszed: '1.1.1.1', allapot: 'FULL' }, 'R2 szomszédja R1'),
      G({ tipus: 'ospf-vlink', eszkoz: 'R3', szomszed: '4.4.4.4', terulet: 2 }, 'R3: virtual link R4 felé (IPv4)'),
      G({ tipus: 'ospf-vlink', eszkoz: 'R3', szomszed: '4.4.4.4', terulet: 2, csalad: 6 }, 'R3: virtual link R4 felé (IPv6)'),
      G({ tipus: 'ospf-range', eszkoz: 'R2', terulet: 1, prefix: '10.1.0.0/16' }, 'R2: az 1-es terület összevonva (IPv4)'),
      G({ tipus: 'ospf-range', eszkoz: 'R2', terulet: 1, prefix: '2001:db8:1::/48', csalad: 6 }, 'R2: az 1-es terület összevonva (IPv6)'),
      G({ tipus: 'ospf-utvonal', eszkoz: 'R3', halozat: '10.1.0.0/16', kod: 'IA' }, 'R3 az összevont útvonalat látja'),
      G({ tipus: 'ospf-utvonal', eszkoz: 'R1', halozat: '2001:db8:4::/64', kod: 'IA' }, 'R1 látja a 3-as terület IPv6-hálózatát'),
      G({ tipus: 'ospf-utvonal', eszkoz: 'R1', halozat: vegyes ? '172.16.0.0/22' : '172.16.1.0/24', kod: 'E2' }, 'R1 látja a külső útvonalat'),
      G({ tipus: 'ping', honnan: 'PC1', ip: '10.4.0.10', vart: true, db: 2, meleg: 3 }, 'PC1 eléri PC2-t'),
      G({ tipus: 'ping', honnan: 'PC1', ip: '172.16.1.1', vart: true, db: 2, meleg: 3 }, 'PC1 eléri a külső hálózatot'),
    ];
    return valtozat(l, {
      cimterv: CIMTERV1, topologia: topo1(gy), celok: celok,
      kiindulo: kiindulo(gy, { R1: R1_1, R2: r2_1(false), R3: r3_1(false), R4: r4_1(false) }, { PC1: PC1, PC2: PC2, ISP: isp1() }),
    });
  }
  feladat({
    azon: 'ospf-ter-1', tipus: 'OSPF', cim: 'Több terület: összevonás és virtual link', szint: 'haladó',
    leiras: [
      'Négy router, négy terület. R1 kész, R3-on a gerinc (0-s terület) már működik. Az IP-címek és az ISP felé menő statikus útvonalak megvannak.',
      'Építsd fel a többi területet IPv4-re és IPv6-ra is, javítsd a gerinchez nem kapcsolódó 3-as területet virtual linkkel, majd vond össze az útvonalakat.',
    ],
    magyarazat: [
      { cim: 'Miért több terület?', szoveg: [
        'Egy területen belül minden router ugyanazt a térképet (LSDB) tárolja, és minden változásnál újraszámol. Sok routernél ez sok munka.',
        'A területekkel a hálózat kisebb darabokra bontható. Minden terület a 0-s gerincterülethez kapcsolódik.',
      ] },
      { cim: 'Routerszerepek és útvonalkódok', szoveg: [[
        'ABR: több terület határán álló router.',
        'ASBR: kívülről (statikus, más protokoll) hoz be útvonalat.',
        'O = saját területből, O IA = másik területből, O E2 = OSPF-en kívülről.',
      ]] },
      { cim: 'Összevonás és virtual link', szoveg: [
        'Összevonás területek között az ABR-en (area range), külső útvonalakra az ASBR-en (summary-address) állítható.',
        'A virtual link egy „alagút” egy tranzit területen át, amellyel egy távoli ABR a gerinc tagja lesz. Szükségmegoldás, új hálózatot nem érdemes így tervezni.',
      ] },
    ],
  }, epit1, { R1: 'm', R2: 'c', R3: 'c', R4: 'm' });

  // =====================================================================
  // 2. feladat: stub, totally stubby, NSSA, totally NSSA
  // =====================================================================
  var ESZKOZ2 = [
    { nev: 'R1', tipus: 'router', x: 300, y: 90, felirat: 'fent' },
    { nev: 'R2', tipus: 'router', x: 500, y: 90, felirat: 'fent' },
    { nev: 'R3', tipus: 'router', x: 300, y: 250, felirat: 'balra' },
    { nev: 'R4', tipus: 'router', x: 660, y: 250 },
    { nev: 'ISP', tipus: 'router', x: 100, y: 90, felirat: 'fent' },
    { nev: 'PC1', tipus: 'pc', x: 300, y: 380 },
    { nev: 'PC2', tipus: 'pc', x: 660, y: 380 },
  ];
  function topo2(gy) {
    return {
      meret: { szel: 780, mag: 495 },
      eszkozok: eszkozok(ESZKOZ2, { R1: gy.R1, R2: gy.R2, R3: gy.R3, R4: gy.R4, ISP: 'c' }),
      kabelek: [
        ['R1', port(gy.R1, 0), 'R2', port(gy.R2, 0)], ['R1', port(gy.R1, 1), 'ISP', 'GigabitEthernet0/0/0'],
        ['R2', port(gy.R2, 1), 'R3', port(gy.R3, 0)], ['R2', port(gy.R2, 2), 'R4', port(gy.R4, 0)],
        ['R3', port(gy.R3, 1), 'PC1', 'FastEthernet0'], ['R4', port(gy.R4, 1), 'PC2', 'FastEthernet0'],
      ],
    };
  }
  var R1_2 = { id: '1.1.1.1', ujra: 'static', ifek: [{ i: 0, ip: '10.0.12.1', m: M30, v6: '2001:db8:12::1/64', t: 0 }, { i: 1, ip: '10.0.99.1', m: M30, v6: '2001:db8:99::1/64' }],
    statikus: [['172.16.0.0', M, '10.0.99.2'], ['172.16.1.0', M, '10.0.99.2']], statikus6: [['2001:db8:f0::/64', '2001:db8:99::2']] };
  var R2_2 = { id: '2.2.2.2', ifek: [{ i: 0, ip: '10.0.12.2', m: M30, v6: '2001:db8:12::2/64', t: 0 }, { i: 1, ip: '10.0.23.1', m: M30, v6: '2001:db8:23::1/64', t: 1 }, { i: 2, ip: '10.0.24.1', m: M30, v6: '2001:db8:24::1/64', t: 2 }] };
  var R3_2 = { id: '3.3.3.3', ifek: [{ i: 0, ip: '10.0.23.2', m: M30, v6: '2001:db8:23::2/64', t: 1 }, { i: 1, ip: '10.3.0.1', v6: '2001:db8:3::1/64', t: 1, passziv: true }] };
  var R4_2 = { id: '4.4.4.4', ujra: 'connected', ifek: [{ i: 0, ip: '10.0.24.2', m: M30, v6: '2001:db8:24::2/64', t: 2 }, { i: 1, ip: '10.4.0.1', v6: '2001:db8:4::1/64', t: 2, passziv: true }, { lo: true, ip: '192.168.100.1', v6: '2001:db8:100::1/64' }] };
  function isp2() {
    var k = cisco({ ifek: [{ i: 0, ip: '10.0.99.2', m: M30, v6: '2001:db8:99::2/64' }, { lo: true, ip: '172.16.0.1', v6: '2001:db8:f0::1/64' }], statikus: [['0.0.0.0', '0.0.0.0', '10.0.99.1']], statikus6: [['::/0', '2001:db8:99::1']] }).parancsok;
    k.push('interface Loopback1', 'ip address 172.16.1.1 255.255.255.0', 'exit');
    return { parancsok: k };
  }
  var CIMTERV2 = [
    { eszkoz: 'R1', interfesz: 'R2 felé (area 0)', ip: '10.0.12.1/30', hova: 'R2 (10.0.12.2)' },
    { eszkoz: 'R1', interfesz: 'ISP felé', ip: '10.0.99.1/30', hova: 'külső: 172.16.0.0/24, 172.16.1.0/24, 2001:db8:f0::/64' },
    { eszkoz: 'R2', interfesz: 'R3 felé (area 1)', ip: '10.0.23.1/30', hova: 'R3 (10.0.23.2)' },
    { eszkoz: 'R2', interfesz: 'R4 felé (area 2)', ip: '10.0.24.1/30', hova: 'R4 (10.0.24.2)' },
    { eszkoz: 'R3', interfesz: 'LAN (area 1)', ip: '10.3.0.1/24', hova: 'PC1' },
    { eszkoz: 'R4', interfesz: 'LAN (area 2)', ip: '10.4.0.1/24', hova: 'PC2' },
    { eszkoz: 'R4', interfesz: 'loopback (külső)', ip: '192.168.100.1/24', hova: 'IPv6: 2001:db8:100::1/64' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '10.3.0.10/24', hova: 'R3' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '10.4.0.10/24', hova: 'R4' },
  ];
  function mtArea(T, beall) { return ['/routing ospf area set area' + T + ' ' + beall, '/routing ospf area set area' + T + '-v6 ' + beall]; }
  function ciscoArea(sor) { return ['router ospf 1', sor, 'exit', 'ipv6 router ospf 1', sor, 'exit']; }
  function ter(eszkoz, T, tipus, tobbi) {
    return [4, 6].map(function (cs) { return terCel(eszkoz, T, tipus, cs, tobbi); });
  }
  function terCel(eszkoz, T, tipus, cs, tobbi) {
    var k = { tipus: 'ospf-terulet', eszkoz: eszkoz, terulet: T, csalad: cs };
    // a terület típusa külön mezőben (a „tipus” a cél fajtája)
    k.fajta = tipus;
    for (var n in tobbi || {}) k[n] = tobbi[n];
    return k;
  }
  function szomsz(eszkoz, rid) { return [4, 6].map(function (cs) { return { tipus: 'ospf-szomszed', eszkoz: eszkoz, szomszed: rid, allapot: 'FULL', csalad: cs }; }); }

  function jnArea(T, beall) { return ['set protocols ospf area ' + T + ' ' + beall, 'set protocols ospf3 area ' + T + ' ' + beall]; }

  function epit2(gy) {
    var l = lepesAlkoto(gy);
    var cR2 = gy.R2 !== 'm';
    l.nez('R3', 'Nézd meg R3 útvonaltábláját', 'show ip route', '/ip route print',
      'R3 mindent megkap: a külső 172.16.x és 192.168.100.0 hálózatokat is.', undefined, { be: 'show route' });
    l.beallit('R2', 'Legyen az 1-es terület stub az ABR-en (IPv4 és IPv6)', ciscoArea('area 1 stub'), mtArea(1, 'type=stub'),
      'A stub területbe nem mehet külső (5-ös típusú) LSA. A szomszédság most megszakad, mert R3 még nem tudja, hogy a terület stub.',
      ter('R2', 1, 'stub'), 'area 1 stub mindkét folyamatban',
      { be: jnArea(1, 'stub default-metric 10'), tipp: 'area 1 stub default-metric 10 (ospf és ospf3)',
        miert: 'A stub területbe nem mehet külső LSA. Junosban az ABR csak akkor küld helyette alapértelmezett útvonalat, ha megadod a default-metric-et. A szomszédság most megszakad, mert R3 még nem tudja, hogy a terület stub.' });
    l.beallit('R3', 'Állítsd stubra R3-on is', ciscoArea('area 1 stub'), mtArea(1, 'type=stub'),
      'A terület minden routerén egyeznie kell a stub jelzésnek, különben nincs szomszédság.',
      ter('R3', 1, 'stub').concat(szomsz('R3', '2.2.2.2')), 'Ugyanaz a parancs, mint R2-n',
      { be: jnArea(1, 'stub'), tipp: 'area 1 stub (default-metric csak az ABR-en kell)' });
    l.nez('R3', 'Nézd meg, mi változott R3 táblájában', 'show ip route ospf', '/routing ospf lsa print',
      'A külső útvonalak eltűntek, helyettük az ABR egy alapértelmezett útvonalat ad.', undefined, { be: 'show route protocol ospf' });
    l.beallit('R2', 'Legyen totally stubby: ne menjenek be a többi terület útvonalai sem', ciscoArea('area 1 stub no-summary'), mtArea(1, 'no-summaries=yes'),
      'Ezt elég az ABR-en beállítani. A területbe csak az alapértelmezett útvonal jut be.',
      ter('R2', 1, 'stub', { nincsOsszegzes: true }), 'area 1 stub no-summary',
      { be: jnArea(1, 'stub no-summaries'), tipp: 'area 1 stub no-summaries' });
    l.nez('R3', 'Nézd meg R3 adatbázisát', 'show ip ospf database', '/ip route print', 'A többi területről már csak az alapértelmezett útvonal jön be.', undefined, { be: 'show ospf database' });
    l.beallit('R2', 'A 2-es terület legyen NSSA az ABR-en', ciscoArea('area 2 nssa'), mtArea(2, 'type=nssa'),
      'R4 külső útvonalat is hirdet, ezért a terület nem lehet stub. Az NSSA olyan stub, amelyben lehet ASBR: a külső útvonal 7-es típusú LSA-ban megy.',
      ter('R2', 2, 'nssa'), 'area 2 nssa',
      { be: jnArea(2, 'nssa') });
    l.beallit('R4', 'Állítsd NSSA-ra R4-en is', ciscoArea('area 2 nssa'), mtArea(2, 'type=nssa'),
      'R4 loopback hálózata most 7-es LSA, amit az ABR 5-ösre fordít a többi terület felé.',
      ter('R4', 2, 'nssa').concat(szomsz('R4', '2.2.2.2')), 'area 2 nssa',
      { be: jnArea(2, 'nssa') });
    l.nez('R1', 'Ellenőrizd R1-en a lefordított külső útvonalat', 'show ip route', '/ip route print', 'A 192.168.100.0/24 sima külső (E2) útvonalként látszik.', undefined, { be: 'show route', miert: 'A 192.168.100.0/24 külső útvonalként látszik ([OSPF/150]).' });
    l.nez('R4', 'Nézd meg R4 tábláját: eléri az ISP-t?', 'show ip route', '/ip route print',
      'A 172.16.x hálózatok nincsenek meg, és alapértelmezett útvonal sincs: az NSSA ABR ezt magától nem adja.', undefined, { be: 'show route' });
    if (cR2) {
      l.beallit('R2', 'Adj alapértelmezett útvonalat az NSSA területnek', ciscoArea('area 2 nssa default-information-originate'), [],
        'Az ABR 7-es típusú alapértelmezett útvonalat küld be („O*N2”).',
        ter('R2', 2, 'nssa', { alapHirdet: true }), 'area 2 nssa default-information-originate',
        { be: jnArea(2, 'nssa default-lsa default-metric 10'), tipp: 'area 2 nssa default-lsa default-metric 10',
          miert: 'Az ABR 7-es típusú alapértelmezett útvonalat küld be a területbe.' });
      l.nez('R4', 'Nézd meg az alapértelmezett útvonalat', 'show ip route ospf', '/ip route print', 'Megjelent az O*N2 0.0.0.0/0.', undefined,
        { be: 'show route protocol ospf', miert: 'Megjelent a 0.0.0.0/0, [OSPF/150] preferenciával.' });
    }
    l.beallit('R2', 'Legyen totally NSSA', ciscoArea('area 2 nssa no-summary'), mtArea(2, 'no-summaries=yes'),
      'A többi terület útvonalai sem jutnak be, csak egy alapértelmezett útvonal. A saját külső útvonala megmarad.',
      ter('R2', 2, 'nssa', { nincsOsszegzes: true }), 'area 2 nssa no-summary',
      { be: jnArea(2, 'nssa no-summaries'), tipp: 'area 2 nssa no-summaries' });
    l.ping('PC1', 'Pingeld PC1-ről a külső hálózatot', '172.16.0.1', 'Egyetlen alapértelmezett útvonal is elég. Ha az első ping elveszik (ARP), futtasd újra.');
    l.ping('PC2', 'Pingeld PC2-ről is', '172.16.1.1', 'A totally NSSA területből is elérhető minden.');

    var celok = [].concat(
      [4, 6].map(function (cs) { return G(terCel('R3', 1, 'stub', cs), 'R3: az 1-es terület stub (' + (cs === 4 ? 'IPv4' : 'IPv6') + ')'); }),
      [4, 6].map(function (cs) { return G(terCel('R2', 1, 'stub', cs, { nincsOsszegzes: true }), 'R2: totally stubby (' + (cs === 4 ? 'IPv4' : 'IPv6') + ')'); }),
      [4, 6].map(function (cs) { return G(terCel('R4', 2, 'nssa', cs), 'R4: a 2-es terület NSSA (' + (cs === 4 ? 'IPv4' : 'IPv6') + ')'); }),
      [4, 6].map(function (cs) { return G(terCel('R2', 2, 'nssa', cs, { nincsOsszegzes: true }), 'R2: totally NSSA (' + (cs === 4 ? 'IPv4' : 'IPv6') + ')'); }),
      [
        G({ tipus: 'ospf-utvonal', eszkoz: 'R3', halozat: '172.16.0.0/24', nincs: true }, 'R3 táblájában nincs külső útvonal'),
        G({ tipus: 'ospf-utvonal', eszkoz: 'R3', halozat: '10.4.0.0/24', nincs: true }, 'R3 táblájában nincs másik területből jövő útvonal'),
        G({ tipus: 'ospf-utvonal', eszkoz: 'R1', halozat: '192.168.100.0/24', kod: 'E2' }, 'R1 megkapja az NSSA külső útvonalát'),
        G({ tipus: 'ping', honnan: 'PC1', ip: '172.16.0.1', vart: true, db: 2, meleg: 3 }, 'PC1 eléri a külső hálózatot'),
        G({ tipus: 'ping', honnan: 'PC2', ip: '172.16.1.1', vart: true, db: 2, meleg: 3 }, 'PC2 eléri a külső hálózatot'),
      ]);
    return valtozat(l, {
      cimterv: CIMTERV2, topologia: topo2(gy), celok: celok,
      kiindulo: kiindulo(gy, { R1: R1_2, R2: R2_2, R3: R3_2, R4: R4_2 }, { PC1: { ip: '10.3.0.10', maszk: M, atjaro: '10.3.0.1' }, PC2: PC2, ISP: isp2() }),
    });
  }
  feladat({
    azon: 'ospf-ter-2', tipus: 'OSPF', cim: 'Stub és NSSA területek', szint: 'haladó',
    leiras: [
      'Három terület, az OSPF mindenhol működik (IPv4 és IPv6). R1 és R4 külső útvonalakat is hirdet.',
      'Tedd kisebbé a szélső területek routing tábláit: az 1-es legyen totally stubby, a 2-es totally NSSA.',
    ],
    magyarazat: [
      { cim: 'Mire jó a stub terület?', szoveg: [
        'Ha egy területből csak egy kijárat van, a routereinek nem kell minden útvonalat ismerniük. Elég egy alapértelmezett útvonal.',
        'Kisebb tábla, kevesebb memória és számolás.',
      ] },
      { cim: 'A négyféle szűkített terület', szoveg: [[
        'Stub: nincs külső (E) útvonal, helyette alapértelmezett.',
        'Totally stubby: a másik területek (IA) útvonalai sincsenek.',
        'NSSA: mint a stub, de lehet benne ASBR (7-es LSA, N2).',
        'Totally NSSA: NSSA, a másik területek útvonalai nélkül.',
      ]] },
      { cim: 'Mire figyelj?', szoveg: [
        'A stub / NSSA beállításnak a terület minden routerén egyeznie kell, különben megszakad a szomszédság.',
        'A no-summary kapcsolót csak az ABR-en kell megadni. A 0-s terület nem lehet stub.',
      ] },
    ],
  }, epit2, { R1: 'm', R2: 'c', R3: 'm', R4: 'c' });

  // =====================================================================
  // 3. feladat: hibakeresés
  // =====================================================================
  function epit3(gy) {
    var l = lepesAlkoto(gy);
    l.nez('R2', 'Keresd meg, kivel nincs szomszédsága R2-nek', 'show ip ospf neighbor', '/routing ospf neighbor print',
      'R1 hiányzik a listából.', undefined, { be: 'show ospf neighbor' });
    l.beallit('R2', 'Javítsd R2 R1 felé menő portjának területét (IPv4 és IPv6)', ['interface g0/0/0', 'ip ospf 1 area 1', 'ipv6 ospf 1 area 1', 'exit'],
      ['/routing ospf interface-template set [find area=backbone interfaces=ether1] area=area1', '/routing ospf interface-template set [find area=backbone-v6 interfaces=ether1] area=area1-v6'],
      'A link két végén ugyanannak a területnek kell lennie. R1 az 1-es területben van.',
      [{ tipus: 'ospf-szomszed', eszkoz: 'R2', szomszed: '1.1.1.1', allapot: 'FULL' }, { tipus: 'ospf-szomszed', eszkoz: 'R2', szomszed: '1.1.1.1', allapot: 'FULL', csalad: 6 }],
      'Hasonlítsd össze R1 és R2 területeit',
      { be: ['delete protocols ospf area 0 interface ge-0/0/0', 'delete protocols ospf3 area 0 interface ge-0/0/0'].concat(jnOspf(false, [[0, 1]]), jnOspf(true, [[0, 1]])) });
    l.nez('R3', 'Nézd meg R3 tábláját: hiányzik a 10.4.0.0/24 és rossz az összevonás', 'show ip route', '/ip route print',
      'A 3-as terület nem látszik, és a 10.1.1.0 nincs benne az összevonásban.', undefined, { be: 'show route' });
    l.beallit('R4', 'Javítsd a virtual linket R4-en (IPv4 és IPv6)',
      ['router ospf 1', 'no area 2 virtual-link 3.3.3.33', 'area 2 virtual-link 3.3.3.3', 'exit', 'ipv6 router ospf 1', 'no area 2 virtual-link 3.3.3.33', 'area 2 virtual-link 3.3.3.3', 'exit'],
      ['/routing ospf interface-template set [find vlink-neighbor-id=3.3.3.33 area=backbone] vlink-neighbor-id=3.3.3.3', '/routing ospf interface-template set [find vlink-neighbor-id=3.3.3.33 area=backbone-v6] vlink-neighbor-id=3.3.3.3'],
      'A virtual link a szomszéd router ID-jét várja. Egy elírt számjegy elég, hogy ne álljon fel.',
      [{ tipus: 'ospf-vlink', eszkoz: 'R4', szomszed: '3.3.3.3', terulet: 2 }, { tipus: 'ospf-vlink', eszkoz: 'R4', szomszed: '3.3.3.3', terulet: 2, csalad: 6 }],
      'Vesd össze a beírt azonosítót R3 router ID-jével',
      { be: ['delete protocols ospf area 0 virtual-link neighbor-id 3.3.3.33', 'set protocols ospf area 0 virtual-link neighbor-id 3.3.3.3 transit-area 2',
        'delete protocols ospf3 area 0 virtual-link neighbor-id 3.3.3.33', 'set protocols ospf3 area 0 virtual-link neighbor-id 3.3.3.3 transit-area 2'] });
    l.beallit('R2', 'Javítsd az IPv4-összevonást 10.1.0.0/16-ra',
      ['router ospf 1', 'no area 1 range 10.1.0.0 255.255.255.0', 'area 1 range 10.1.0.0 255.255.0.0', 'exit'],
      ['/routing ospf area range set [find prefix=10.1.0.0/24] prefix=10.1.0.0/16'],
      'A /24-es tartomány csak a 10.1.0.x címeket fedte le.', { tipus: 'ospf-range', eszkoz: 'R2', terulet: 1, prefix: '10.1.0.0/16' }, 'Rossz a maszk',
      { be: ['delete protocols ospf area 1 area-range 10.1.0.0/24', 'set protocols ospf area 1 area-range 10.1.0.0/16'] });
    l.nez('R1', 'Nézd meg R1 tábláját: megvannak a külső hálózatok?', 'show ip route', '/ip route print', 'Nincsenek: R3 nem hirdeti a statikus útvonalait.', undefined, { be: 'show route' });
    l.beallit('R3', 'Hirdesd be R3 statikus útvonalait', ['router ospf 1', 'redistribute static subnets', 'exit'],
      ['/routing ospf instance set v2 redistribute=static'],
      'R3 így ASBR lesz.', { tipus: 'ospf-ujraeloszt', eszkoz: 'R3', mit: 'static' }, 'redistribute',
      { be: ['set policy-options policy-statement STATIKUS from protocol static', 'set policy-options policy-statement STATIKUS then accept',
        'set protocols ospf export STATIKUS'],
        miert: 'Junosban egy házirend (policy) mondja meg, mit hirdessen az OSPF kívülről. Ettől R3 ASBR lesz, az útvonalak külsők (preferencia 150).',
        tipp: 'policy-statement … from protocol static, then accept, majd protocols ospf export' });
    l.ping('PC1', 'Ellenőrzés: PC1-ről pingeld PC2-t', '10.4.0.10', 'Ha az első ping elveszik (ARP), futtasd újra.');
    l.ping('PC1', 'Pingeld a külső hálózatot is', '172.16.1.1', 'Minden hibát megjavítottál.');

    var celok = [
      G({ tipus: 'ospf-szomszed', eszkoz: 'R2', szomszed: '1.1.1.1', allapot: 'FULL' }, 'R2–R1 szomszédság (IPv4)'),
      G({ tipus: 'ospf-szomszed', eszkoz: 'R2', szomszed: '1.1.1.1', allapot: 'FULL', csalad: 6 }, 'R2–R1 szomszédság (IPv6)'),
      G({ tipus: 'ospf-vlink', eszkoz: 'R3', szomszed: '4.4.4.4', terulet: 2 }, 'A virtual link él (IPv4)'),
      G({ tipus: 'ospf-vlink', eszkoz: 'R3', szomszed: '4.4.4.4', terulet: 2, csalad: 6 }, 'A virtual link él (IPv6)'),
      G({ tipus: 'ospf-utvonal', eszkoz: 'R3', halozat: '10.1.0.0/16', kod: 'IA' }, 'R3 az összevont 10.1.0.0/16-ot látja'),
      G({ tipus: 'ospf-utvonal', eszkoz: 'R1', halozat: '172.16.1.0/24', kod: 'E2' }, 'R1 látja a külső útvonalat'),
      G({ tipus: 'ping', honnan: 'PC1', ip: '10.4.0.10', vart: true, db: 2, meleg: 3 }, 'PC1 eléri PC2-t'),
      G({ tipus: 'ping', honnan: 'PC1', ip: '172.16.1.1', vart: true, db: 2, meleg: 3 }, 'PC1 eléri a külső hálózatot'),
    ];
    var ki = kiindulo(gy, { R1: R1_1, R2: r2_1(true), R3: r3_1(true), R4: r4_1(true) }, { PC1: PC1, PC2: PC2, ISP: isp1() });
    // hibák: R2 R1 felőli portja a 0-s területben; rossz összevonás; elírt virtual link; nincs redistribute
    if (gy.R2 === 'm') {
      ki.R2.parancsok = ki.R2.parancsok.map(function (s) { return s.replace(/area=area1(-v6)? interfaces=ether1$/, function (m, v) { return 'area=backbone' + (v || '') + ' interfaces=ether1'; }); });
      ki.R2.parancsok.push('/routing ospf area add name=area1 instance=v2 area-id=0.0.0.1', '/routing ospf area add name=area1-v6 instance=v3 area-id=0.0.0.1');
      ki.R2.parancsok = ki.R2.parancsok.filter(function (s, i, t) { return t.indexOf(s) === i; });
      ki.R2.parancsok.push('/routing ospf area range add area=area1 prefix=10.1.0.0/24', '/routing ospf area range add area=area1-v6 prefix=2001:db8:1::/48');
    } else if (gy.R2 === 'j') {
      ki.R2.parancsok = ki.R2.parancsok.map(function (s) { return s.replace(/area 1 interface ge-0\/0\/0$/, 'area 0 interface ge-0/0/0'); });
      ki.R2.parancsok.push('set protocols ospf area 1 area-range 10.1.0.0/24', 'set protocols ospf3 area 1 area-range 2001:db8:1::/48');
    } else {
      ki.R2.parancsok.push('interface g0/0/0', 'ip ospf 1 area 0', 'ipv6 ospf 1 area 0', 'exit',
        'router ospf 1', 'area 1 range 10.1.0.0 255.255.255.0', 'exit', 'ipv6 router ospf 1', 'area 1 range 2001:db8:1::/48', 'exit');
    }
    [['R3', '4.4.4.4'], ['R4', '3.3.3.33']].forEach(function (x) {
      var n = x[0];
      if (gy[n] === 'm') {
        ['', '-v6'].forEach(function (s) {
          if (n === 'R4') ki[n].parancsok.push('/routing ospf area add name=backbone' + s + ' instance=' + (s ? 'v3' : 'v2') + ' area-id=0.0.0.0');
          ki[n].parancsok.push('/routing ospf interface-template add area=backbone' + s + ' type=virtual-link vlink-transit-area=area2' + s + ' vlink-neighbor-id=' + x[1]);
        });
      } else if (gy[n] === 'j') {
        ['ospf', 'ospf3'].forEach(function (o) { ki[n].parancsok.push('set protocols ' + o + ' area 0 virtual-link neighbor-id ' + x[1] + ' transit-area 2'); });
      } else {
        ki[n].parancsok.push('router ospf 1', 'area 2 virtual-link ' + x[1], 'exit', 'ipv6 router ospf 1', 'area 2 virtual-link ' + x[1], 'exit');
      }
    });
    return valtozat(l, { cimterv: CIMTERV1, topologia: topo1(gy), celok: celok, kiindulo: ki });
  }
  feladat({
    azon: 'ospf-ter-gyak', tipus: 'OSPF', cim: 'Gyakorló: hibakeresés több területben', szint: 'haladó',
    leiras: [
      'A többterületű hálózat „kész”, de több hiba van benne: PC1 nem éri el PC2-t és a külső hálózatot.',
      'A cél: minden szomszédság álljon fel (IPv4 és IPv6), az 1-es terület 10.1.0.0/16 néven látsszon, és a 172.16.x hálózatok legyenek elérhetők.',
    ],
    magyarazat: [
      { cim: 'Hol keresd a hibát?', szoveg: ['Haladj sorban: szomszédságok, adatbázis, útvonaltábla, végül ping. Amíg egy szint rossz, a fölötte lévő sem lehet jó.'] },
      { cim: 'Gyakori hibák', szoveg: [['eltérő terület a link két végén', 'eltérő stub / NSSA jelzés', 'rossz router ID a virtual linknél', 'túl szűk összevonás', 'hiányzó redistribute']] },
      { cim: 'Hasznos parancsok', szoveg: ['Cisco: show ip ospf neighbor, show ip ospf interface brief, show ip ospf virtual-links, show run. RouterOS-szerű: /routing ospf neighbor print, /routing ospf interface-template print, /export. Junos-szerű: show ospf neighbor, show ospf interface, show configuration protocols.'] },
    ],
  }, epit3, { R1: 'm', R2: 'c', R3: 'c', R4: 'm' });
})(typeof window !== 'undefined' ? window : globalThis);
