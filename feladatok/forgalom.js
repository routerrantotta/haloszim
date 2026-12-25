/*
 * Haloszim feladatok: megfigyelés – porttükrözés (SPAN / port mirroring) és NetFlow / Traffic Flow (Cisco és MikroTik).
 *   span-1:       helyi tükrözés, irány, VLAN mint forrás, RSPAN két switch között,
 *   netflow-1:    klasszikus NetFlow és gyűjtő, verziók, top talkers, Flexible NetFlow,
 *   forgalom-gyak: hibakeresés elrontott tükrözésen és exporton.
 */
(function (g) {
  var M = '255.255.255.0';
  var TIPUS = 'Megfigyelés: SPAN és NetFlow';

  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { var k = {}; for (var n in c) k[n] = c[n]; k.szoveg = szoveg; return k; }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés a beállításokat nézi, és azt is, mi érkezett meg a megfigyelő géphez.', kesz: { tipus: 'ellenorzes' } };
  /** Cisco eszközön az első lépés a konfigurációs módba lépéssel kezdődik (a gépeknél nem). */
  function belepes(lepesek, gyarto) {
    var volt = {};
    return lepesek.map(function (l) {
      var R = l.demo.eszkoz;
      if (gyarto !== 'cisco' || !/^(SW|R)\d$/.test(R) || volt[R]) return l;
      volt[R] = true;
      return L(R, l.teendo.cel, ['enable', 'configure terminal'].concat(l.demo.be), l.demo.miert, l.demo.kesz, l.teendo.tippek[0]);
    });
  }
  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }
  /** Junos: konfigurációs módba lépés, a sorok, majd véglegesítés. */
  function konf(sorok) { return ['configure'].concat(sorok, ['commit and-quit']); }
  function JP(port) { return 'set interfaces ' + port + ' unit 0 family ethernet-switching '; }
  function access(port) { return [JP(port) + 'interface-mode access', JP(port) + 'vlan members IRODA']; }
  var AN = 'set forwarding-options analyzer FIGYEL ';
  var TRUNK = 'ge-0/0/23';
  var JUNOS_MAGY = {
    'span-1': [
      'Junoson a porttükrözés neve analyzer: forwarding-options analyzer NÉV input … (mit) és output … (hova).',
      'input ingress = ami a portra bejön, input egress = ami a porton kimegy. VLAN is lehet forrás.',
      'Távoli megfigyelés (RSPAN): az egyik switchen output vlan, a másikon input ingress vlan ugyanarra a VLAN-ra. Állapot: show forwarding-options analyzer.',
    ],
    'netflow-1': [
      'Junos (SRX): a porton family inet sampling input, a gyűjtő pedig a forwarding-options sampling instance … flow-server alatt adható meg.',
      'A 9-es verzióhoz sablon kell: services flow-monitoring version9 template NÉV ipv4-template.',
      'Junoson nincs „top talkers” parancs; a legnagyobb forgalmazót a gyűjtőn keresd meg.',
    ],
    'forgalom-gyak': [
      'Junos: show forwarding-options analyzer, show configuration forwarding-options, show services accounting flow.',
      'Javítani delete és set sorokkal, majd commit paranccsal lehet.',
    ],
  };

  /** Cisco, MikroTik és Juniper változat egy feladathoz. */
  function osszeallit(alapAdat, epit) {
    var f = {};
    for (var k in alapAdat) f[k] = alapAdat[k];
    var c = epit(false);
    for (var k2 in c) f[k2] = c[k2];
    f.gyartok = { mikrotik: epit(true), juniper: epit('juniper') };
    f.gyartok.juniper.magyarazat = f.magyarazat.slice(0, -1).concat([{ cim: 'Junoson', szoveg: JUNOS_MAGY[f.azon] }]);
    g.HaloszimFeladatok = g.HaloszimFeladatok || [];
    g.HaloszimFeladatok.push(f);
  }

  // =========================================================================
  // Porttükrözés: közös topológia
  // =========================================================================
  function spanNevek(mt) {
    if (mt === 'juniper') return { pc1: 'ge-0/0/0', pc2: 'ge-0/0/1', mon: 'ge-0/0/9', t1: TRUNK, t2: TRUNK, tmon: 'ge-0/0/9' };
    return mt
      ? { pc1: 'ether1', pc2: 'ether2', mon: 'ether10', t1: 'ether24', t2: 'ether24', tmon: 'ether10' }
      : { pc1: 'FastEthernet0/1', pc2: 'FastEthernet0/2', mon: 'FastEthernet0/10', t1: 'GigabitEthernet0/1', t2: 'GigabitEthernet0/1', tmon: 'FastEthernet0/10' };
  }
  function spanCimterv(mt) {
    var n = spanNevek(mt);
    return [
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.10.11/24', hova: 'SW1 ' + n.pc1 + ' (VLAN 10)' },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.10.12/24', hova: 'SW1 ' + n.pc2 + ' (VLAN 10)' },
      { eszkoz: 'MONITOR', interfesz: 'Fa0', ip: '192.168.10.99/24', hova: 'SW1 ' + n.mon + ' – megfigyelő gép' },
      { eszkoz: 'TAVMONITOR', interfesz: 'Fa0', ip: '192.168.10.98/24', hova: 'SW2 ' + n.tmon + ' – megfigyelő gép a másik switchen' },
    ];
  }
  function spanTopologia(mt) {
    var n = spanNevek(mt);
    var gy = mt === 'juniper' ? 'juniper' : mt ? 'mikrotik' : 'cisco';
    return {
      meret: { szel: 800, mag: 420 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', gyarto: gy, x: 40, y: 110, felirat: 'fent' },
        { nev: 'SW2', tipus: 'switch', gyarto: gy, x: 448, y: 110, felirat: 'fent' },
        { nev: 'PC1', tipus: 'pc', x: 80, y: 310 },
        { nev: 'PC2', tipus: 'pc', x: 210, y: 310 },
        { nev: 'MONITOR', tipus: 'pc', x: 340, y: 310 },
        { nev: 'TAVMONITOR', tipus: 'pc', x: 640, y: 310 },
      ],
      kabelek: [
        ['PC1', 'FastEthernet0', 'SW1', n.pc1], ['PC2', 'FastEthernet0', 'SW1', n.pc2], ['MONITOR', 'FastEthernet0', 'SW1', n.mon],
        ['SW1', n.t1, 'SW2', n.t2], ['TAVMONITOR', 'FastEthernet0', 'SW2', n.tmon],
      ],
    };
  }
  function spanKiindulo(mt, extra1) {
    var x = {
      PC1: { ip: '192.168.10.11', maszk: M },
      PC2: { ip: '192.168.10.12', maszk: M },
      MONITOR: { ip: '192.168.10.99', maszk: M, elfogo: true },
      TAVMONITOR: { ip: '192.168.10.98', maszk: M, elfogo: true },
    };
    if (mt === 'juniper') {
      var vl = 'set vlans IRODA vlan-id 10';
      var tr = [JP(TRUNK) + 'interface-mode trunk', JP(TRUNK) + 'vlan members IRODA'];
      x.SW1 = { parancsok: [vl].concat(access('ge-0/0/0'), access('ge-0/0/1'), tr) };
      x.SW2 = { parancsok: [vl].concat(tr) };
    } else if (mt) {
      x.SW1 = { hid: { vlanSzures: true }, hidPortok: { ether1: { pvid: 10 }, ether2: { pvid: 10 } }, hidVlanok: [{ vlanok: 10, cimkezett: [], cimkezetlen: ['ether1', 'ether2'] }], parancsok: extra1 || [] };
      x.SW2 = { hid: { vlanSzures: true } };
    } else {
      x.SW1 = {
        vlanok: { 10: 'IRODA' },
        portok: { 'FastEthernet0/1': { mod: 'access', accessVlan: 10 }, 'FastEthernet0/2': { mod: 'access', accessVlan: 10 }, 'GigabitEthernet0/1': { mod: 'trunk' } },
        parancsok: extra1 || [],
      };
      x.SW2 = { portok: { 'GigabitEthernet0/1': { mod: 'trunk' } } };
    }
    return x;
  }

  function pingLepes(cel, miert, gep, forras, hova) {
    return L('PC1', cel, ['ping 192.168.10.12'], miert, { tipus: 'elfogott', gep: gep, forras: forras || '192.168.10.11', cel: hova || '192.168.10.12' }, 'A PC1 parancssorában pingeld meg PC2-t.');
  }
  function torles() {
    return L('MONITOR', 'MONITOR: töröld az eddig elfogott kereteket', ['elfogas torol'], 'Üres listán jobban látszik, mit hoz az új beállítás.', { tipus: 'elfogas-ures', gep: 'MONITOR' }, 'elfogas torol');
  }

  // -------------------------------------------------------------------------
  // 1. feladat: SPAN / port mirroring
  // -------------------------------------------------------------------------
  osszeallit({
    azon: 'span-1', tipus: TIPUS, cim: 'Porttükrözés: helyi SPAN, VLAN mint forrás, RSPAN', szint: 'közepes',
    magyarazat: [
      { cim: 'Mire jó a porttükrözés?', szoveg: [
        'A switch a keretet csak oda küldi, ahol a címzett van, ezért egy harmadik gép nem látja mások forgalmát.',
        'Tükrözéskor a switch a kiválasztott port (vagy VLAN) forgalmáról MÁSOLATOT küld a megfigyelő portra. Ott egy elfogó program (pl. Wireshark) vagy behatolásérzékelő figyel.',
        'Irány: rx = ami a portra bejön (a gép küldi), tx = ami a porton kimegy (a gép kapja), both = mindkettő.',
        'A megfigyelő gépen az elfogott keretek az ablakában látszanak, vagy a parancssorában az elfogas paranccsal.',
      ] },
      { cim: 'Cisco: SPAN és RSPAN', szoveg: [
        'monitor session 1 source interface fa0/1 both, majd monitor session 1 destination interface fa0/10. A célport ezután csak a másolatokat adja ki, a saját forgalmát a switch eldobja.',
        'Egy munkamenetben vagy portok, vagy VLAN-ok a források, a kettő nem keverhető.',
        'RSPAN: a megfigyelő gép másik switchen van. A másolat egy külön, remote-span jelölésű VLAN-ban megy a trunkön. A VLAN-t mindkét switchen létre kell hozni.',
      ] },
      { cim: 'MikroTik (CRS3xx)', szoveg: [
        'A célport a switch chipnél adható meg: /interface ethernet switch set switch1 mirror-target=ether10.',
        'A források portonként: /interface ethernet switch port set ether1 mirror-ingress=yes mirror-egress=yes.',
        'Egy VLAN forgalma switch-szabállyal tükrözhető (csak a beérkező irány). RSPAN-hoz rspan=yes és rspan-egress-vlan-id kell, a célport pedig a másik switch felé vezető port.',
        '[Szimulátor] A MikroTik célportja a saját forgalmát is tovább viszi.',
      ] },
    ],
  }, function (mt) {
    var ju = mt === 'juniper';
    mt = mt === true;
    var lj = ju ? [
      L('SW1', 'SW1: tükrözd a PC1 portjának mindkét irányát a MONITOR portjára', konf([AN + 'input ingress interface ge-0/0/0.0', AN + 'input egress interface ge-0/0/0.0', AN + 'output interface ge-0/0/9.0']),
        'Egy analyzer: a forrás mindkét irányban a PC1 portja, a cél a MONITOR portja.', { tipus: 'tukor', eszkoz: 'SW1', port: 'ge-0/0/0', irany: 'both', cel: 'ge-0/0/9' },
        'forwarding-options analyzer FIGYEL: input ingress interface, input egress interface, output interface.'),
      pingLepes('PC1: küldj forgalmat, hogy legyen mit elfogni', 'A ping kérése a porton bejön, a válasz kimegy.', 'MONITOR'),
      L('MONITOR', 'MONITOR: nézd meg az elfogott kereteket', ['elfogas'], 'A kérés és a válasz is ott van, pedig egyik sem a MONITOR-nak szólt.', P('MONITOR', 'elfogas'), 'A parancs neve: elfogas.'),
      L('SW1', 'SW1: csak azt tükrözd, amit PC1 küld (bejövő irány)', konf(['delete forwarding-options analyzer FIGYEL input egress']).concat(['show forwarding-options analyzer']),
        'Az ingress a porton beérkező keretek iránya.', P('SW1', 'show forwarding-options analyzer'), 'Töröld az input egress ágat, majd nézd meg a show forwarding-options analyzer kimenetét.'),
      L('SW1', 'SW1: most az egész VLAN 10 (IRODA) bejövő forgalmát tükrözd', konf(['delete forwarding-options analyzer FIGYEL input ingress interface', AN + 'input ingress vlan IRODA']),
        'Forrásként VLAN is megadható.', { tipus: 'tukor', eszkoz: 'SW1', vlan: 10, irany: 'rx', cel: 'ge-0/0/9' }, 'Töröld a portos forrást, és add meg az input ingress vlan sort.'),
      torles(),
      pingLepes('PC1: küldj újra forgalmat', 'Most a kérés és a válasz is látszik, mert mindkét gép a VLAN 10-ben küld.', 'MONITOR', '192.168.10.12', '192.168.10.11'),
      L('SW2', 'SW2: hozd létre a 99-es (TUKOR) VLAN-t, engedd át a trunkön, és add ki a TAVMONITOR portjára',
        konf(['set vlans TUKOR vlan-id 99', JP(TRUNK) + 'vlan members TUKOR', AN + 'input ingress vlan TUKOR', AN + 'output interface ge-0/0/9.0']),
        'A túlsó switch a 99-es VLAN-ból veszi a másolatokat, és a megfigyelő portra adja.', { tipus: 'rspan-cel', eszkoz: 'SW2', vlan: 99, cel: 'ge-0/0/9' },
        'VLAN (TUKOR, 99), a trunk tagságához hozzáadva, majd analyzer: input ingress vlan TUKOR, output interface.'),
      L('SW1', 'SW1: küldd PC1 bejövő forgalmának másolatát a 99-es VLAN-ba',
        konf(['set vlans TUKOR vlan-id 99', JP(TRUNK) + 'vlan members TUKOR', 'delete forwarding-options analyzer FIGYEL', AN + 'input ingress interface ge-0/0/0.0', AN + 'output vlan TUKOR']),
        'Itt nem port a cél, hanem a távoli VLAN: a trunkön jut át SW2-re.', { tipus: 'rspan-forras', eszkoz: 'SW1', vlan: 99, forras: 'ge-0/0/0' },
        'Ugyanaz a VLAN SW1-en is; a régi analyzert töröld, majd input ingress interface és output vlan.'),
      pingLepes('PC1: küldj forgalmat a távoli megfigyeléshez', 'A kérés másolata a 99-es VLAN-ban jut át SW2-re.', 'TAVMONITOR'),
      L('TAVMONITOR', 'TAVMONITOR: nézd meg, megérkezett-e a másolat', ['elfogas'], 'A másik switchen lévő gép is látja PC1 kéréseit.', P('TAVMONITOR', 'elfogas'), 'Ugyanaz a parancs, mint a MONITOR-on.'),
    ] : null;
    var l = ju ? lj : mt ? [
      L('SW1', 'SW1: tükrözd a PC1 portjának mindkét irányát a MONITOR portjára', ['/interface ethernet switch set switch1 mirror-target=ether10', '/interface ethernet switch port set ether1 mirror-ingress=yes mirror-egress=yes'],
        'Először a célport (mirror-target), utána a forrásport irányai.', P('SW1', '/interface ethernet switch port set'), 'A /interface ethernet switch menüben a mirror-target, alatta a port menüben a mirror-ingress és mirror-egress.'),
      pingLepes('PC1: küldj forgalmat, hogy legyen mit elfogni', 'A ping kérése a porton bejön (rx), a válasz kimegy (tx).', 'MONITOR'),
      L('MONITOR', 'MONITOR: nézd meg az elfogott kereteket', ['elfogas'], 'A kérés és a válasz is ott van, pedig egyik sem a MONITOR-nak szólt.', P('MONITOR', 'elfogas'), 'A parancs neve: elfogas.'),
      L('SW1', 'SW1: csak azt tükrözd, amit PC1 küld (bejövő irány)', ['/interface ethernet switch port set ether1 mirror-egress=no'],
        'A beérkező (ingress) irány a gép által küldött keretek.', { tipus: 'tukor', eszkoz: 'SW1', port: 'ether1', irany: 'rx', cel: 'ether10', pontos: true }, 'Elég az egyik irányt kikapcsolni.'),
      L('SW1', 'SW1: most az egész VLAN 10 bejövő forgalmát tükrözd switch-szabállyal', ['/interface ethernet switch port set ether1 mirror-ingress=no', '/interface ethernet switch rule add switch=switch1 ports=ether1,ether2 vlan-id=10 mirror=yes'],
        'A szabály a felsorolt portokon érkező, VLAN 10-es kereteket másolja.', P('SW1', '/interface ethernet switch rule add'), 'Előbb vedd ki a portos tükrözést, majd a rule menüben add: switch, ports, vlan-id, mirror.'),
      torles(),
      pingLepes('PC1: küldj újra forgalmat', 'Most a kérés és a válasz is látszik, mert mindkét gép a VLAN 10-ben küld.', 'MONITOR', '192.168.10.12', '192.168.10.11'),
      L('SW2', 'SW2: engedd át a 99-es (RSPAN) VLAN-t a megfigyelő gépig', ['/interface bridge vlan add bridge=bridge vlan-ids=99 tagged=ether24,ether10'],
        'A VLAN-szűrős bridge csak azokat a VLAN-okat viszi, amelyek benne vannak a táblájában.', P('SW2', '/interface bridge vlan add'), 'A /interface bridge vlan menüben vlan-ids=99, tagged: a két érintett port.'),
      L('SW1', 'SW1: küldd a tükrözött forgalmat a másik switchre (RSPAN, VLAN 99)', ['/interface ethernet switch rule remove 0', '/interface ethernet switch set switch1 mirror-target=ether24 rspan=yes rspan-egress-vlan-id=99', '/interface ethernet switch port set ether1 mirror-ingress=yes'],
        'A célport most a SW2 felé vezető port, a másolat 99-es címkét kap.', { tipus: 'rspan-forras', eszkoz: 'SW1', vlan: 99, forras: 'ether1', cel: 'ether24' }, 'Egy chipnek egy célportja van: töröld a szabályt, állítsd át a mirror-targetet, kapcsold be az rspan-t, és jelöld ki újra a forrásportot.'),
      pingLepes('PC1: küldj forgalmat a távoli megfigyeléshez', 'A kérés másolata a 99-es VLAN-ban jut át SW2-re.', 'TAVMONITOR'),
      L('TAVMONITOR', 'TAVMONITOR: nézd meg, megérkezett-e a másolat', ['elfogas'], 'A keretek VLAN 99 jelöléssel érkeznek.', P('TAVMONITOR', 'elfogas'), 'Ugyanaz a parancs, mint a MONITOR-on.'),
    ] : [
      L('SW1', 'SW1: tükrözd a PC1 portjának mindkét irányát a MONITOR portjára', ['monitor session 1 source interface fa0/1 both', 'monitor session 1 destination interface fa0/10'],
        'Az 1-es munkamenet: forrás a PC1 portja, cél a MONITOR portja.', P('SW1', 'monitor session 1 destination'), 'Két parancs ugyanazzal a sorszámmal: source interface és destination interface.'),
      pingLepes('PC1: küldj forgalmat, hogy legyen mit elfogni', 'A ping kérése a porton bejön (rx), a válasz kimegy (tx).', 'MONITOR'),
      L('MONITOR', 'MONITOR: nézd meg az elfogott kereteket', ['elfogas'], 'A kérés és a válasz is ott van, pedig egyik sem a MONITOR-nak szólt.', P('MONITOR', 'elfogas'), 'A parancs neve: elfogas.'),
      L('SW1', 'SW1: csak azt tükrözd, amit PC1 küld (rx)', ['monitor session 1 source interface fa0/1 rx', 'do show monitor session 1'],
        'Az rx a porton beérkező keretek iránya.', P('SW1', 'show monitor'), 'Add meg újra a forrást rx iránnyal, majd nézd meg a show monitor kimenetét.'),
      L('SW1', 'SW1: most az egész VLAN 10 bejövő forgalmát tükrözd', ['no monitor session 1', 'monitor session 1 source vlan 10 rx', 'monitor session 1 destination interface fa0/10'],
        'Port- és VLAN-forrás nem keverhető, ezért a munkamenetet előbb törölni kell.', P('SW1', 'monitor session 1 destination'), 'Töröld a munkamenetet, majd source vlan 10 rx, és újra a célport.'),
      torles(),
      pingLepes('PC1: küldj újra forgalmat', 'Most a kérés és a válasz is látszik, mert mindkét gép a VLAN 10-ben küld.', 'MONITOR', '192.168.10.12', '192.168.10.11'),
      L('SW2', 'SW2: hozd létre a 99-es RSPAN VLAN-t, és add ki a TAVMONITOR portjára', ['vlan 99', 'remote-span', 'exit', 'monitor session 1 source remote vlan 99', 'monitor session 1 destination interface fa0/10'],
        'A túlsó switch a 99-es VLAN-ból veszi a másolatokat, és a megfigyelő portra adja.', P('SW2', 'monitor session 1 destination'), 'VLAN 99 remote-span jelöléssel, majd munkamenet: source remote vlan, destination interface.'),
      L('SW1', 'SW1: küldd PC1 bejövő forgalmának másolatát a 99-es VLAN-ba', ['vlan 99', 'remote-span', 'exit', 'no monitor session 1', 'monitor session 2 source interface fa0/1 rx', 'monitor session 2 destination remote vlan 99'],
        'Itt nem port a cél, hanem a távoli VLAN: a trunkön jut át SW2-re.', P('SW1', 'monitor session 2 destination'), 'Ugyanaz a VLAN SW1-en is, majd source interface és destination remote vlan.'),
      pingLepes('PC1: küldj forgalmat a távoli megfigyeléshez', 'A kérés másolata a 99-es VLAN-ban jut át SW2-re.', 'TAVMONITOR'),
      L('TAVMONITOR', 'TAVMONITOR: nézd meg, megérkezett-e a másolat', ['elfogas'], 'A másik switchen lévő gép is látja PC1 kéréseit.', P('TAVMONITOR', 'elfogas'), 'Ugyanaz a parancs, mint a MONITOR-on.'),
    ];
    var n = spanNevek(ju ? 'juniper' : mt);
    var celok = (mt ? [
      G({ tipus: 'rspan-forras', eszkoz: 'SW1', vlan: 99, forras: n.pc1, cel: n.t1 }, 'SW1: PC1 bejövő forgalma RSPAN-nal (VLAN 99) megy SW2 felé'),
    ] : [
      G({ tipus: 'rspan-forras', eszkoz: 'SW1', vlan: 99, forras: n.pc1 }, 'SW1: PC1 bejövő forgalma a 99-es remote-span VLAN-ba megy'),
      G({ tipus: 'rspan-cel', eszkoz: 'SW2', vlan: 99, cel: n.tmon }, 'SW2: a 99-es VLAN a TAVMONITOR portjára jut'),
    ]).concat([
      G({ tipus: 'elfogott', gep: 'MONITOR', forras: '192.168.10.11', cel: '192.168.10.12' }, 'A MONITOR elfogta PC1 → PC2 forgalmát'),
      G({ tipus: 'elfogott', gep: 'MONITOR', forras: '192.168.10.12', cel: '192.168.10.11' }, 'A MONITOR a PC2 → PC1 választ is látta'),
      G({ tipus: 'elfogott', gep: 'TAVMONITOR', forras: '192.168.10.11', cel: '192.168.10.12' }, 'A TAVMONITOR elfogta PC1 → PC2 forgalmát'),
      G({ tipus: 'ping', honnan: 'PC1', cel: 'PC2', ip: '192.168.10.12' }, 'PC1 továbbra is eléri PC2-t'),
    ]);
    return valtozat(belepes(l, ju ? 'juniper' : mt ? 'mikrotik' : 'cisco'), {
      leiras: [
        'PC1 és PC2 a VLAN 10-ben van az SW1 switchen. A MONITOR gépen keretelfogó program fut, de a switch mások forgalmát nem küldi neki.',
        'Állíts be porttükrözést: előbb PC1 portjára, majd a VLAN 10-re, végül úgy, hogy a másik switchen lévő TAVMONITOR is megkapja a másolatot.',
        'A VLAN-ok és a switchek közötti trunk már be vannak állítva.',
      ],
      cimterv: spanCimterv(ju ? 'juniper' : mt), topologia: spanTopologia(ju ? 'juniper' : mt), kiindulo: spanKiindulo(ju ? 'juniper' : mt), celok: celok,
    });
  });

  // =========================================================================
  // NetFlow / Traffic Flow: közös topológia
  // =========================================================================
  var SRV = '192.168.20.10';
  var WEB = '198.51.100.80';

  function nfPortok(mt) { return mt === 'juniper' ? ['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2'] : mt ? ['ether1', 'ether2', 'ether3'] : ['GigabitEthernet0/0/0', 'GigabitEthernet0/0/1', 'GigabitEthernet0/0/2']; }
  function nfCimterv(mt) {
    var p = nfPortok(mt);
    return [
      { eszkoz: 'R1', interfesz: p[0], ip: '192.168.10.1/24', hova: 'irodai LAN (SW1)' },
      { eszkoz: 'R1', interfesz: p[1], ip: '192.168.20.1/24', hova: 'szerverhálózat' },
      { eszkoz: 'R1', interfesz: p[2], ip: '198.51.100.1/24', hova: 'külső hálózat' },
      { eszkoz: 'SRV', interfesz: 'Fa0', ip: SRV + '/24', atjaro: '192.168.20.1', hova: 'NetFlow-gyűjtő (UDP 2055, 9-es verzió)' },
      { eszkoz: 'WEB', interfesz: 'Fa0', ip: WEB + '/24', atjaro: '198.51.100.1', hova: 'külső szerver (UDP 443 és 8080)' },
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.10.11/24', atjaro: '192.168.10.1', hova: 'irodai gép' },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.10.12/24', atjaro: '192.168.10.1', hova: 'irodai gép' },
      { eszkoz: 'PC3', interfesz: 'Fa0', ip: '192.168.10.13/24', atjaro: '192.168.10.1', hova: 'irodai gép' },
    ];
  }
  function nfTopologia(mt) {
    var p = nfPortok(mt);
    return {
      meret: { szel: 800, mag: 460 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', gyarto: mt === 'juniper' ? 'juniper' : mt ? 'mikrotik' : 'cisco', x: 250, y: 60, felirat: 'fent' },
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 50, y: 215 },
        { nev: 'PC1', tipus: 'pc', x: 80, y: 370 },
        { nev: 'PC2', tipus: 'pc', x: 190, y: 370 },
        { nev: 'PC3', tipus: 'pc', x: 300, y: 370 },
        { nev: 'SRV', tipus: 'pc', modell: 'szerver', x: 520, y: 220 },
        { nev: 'WEB', tipus: 'pc', modell: 'szerver', x: 690, y: 70 },
      ],
      kabelek: [
        ['R1', p[0], 'SW1', 'GigabitEthernet0/1'], ['R1', p[1], 'SRV', 'FastEthernet0'], ['R1', p[2], 'WEB', 'FastEthernet0'],
        ['PC1', 'FastEthernet0', 'SW1', 'FastEthernet0/1'], ['PC2', 'FastEthernet0', 'SW1', 'FastEthernet0/2'], ['PC3', 'FastEthernet0', 'SW1', 'FastEthernet0/3'],
      ],
    };
  }
  function nfKiindulo(mt, extra, gepek) {
    var p = nfPortok(mt);
    var cimek = ['192.168.10.1', '192.168.20.1', '198.51.100.1'];
    var be = [];
    cimek.forEach(function (c, i) {
      if (mt === 'juniper') be.push('set interfaces ge-0/0/' + i + ' unit 0 family inet address ' + c + '/24');
      else if (mt) be.push('/ip address add address=' + c + '/24 interface=' + p[i]);
      else be.push('interface g0/0/' + i, 'ip address ' + c + ' ' + M, 'no shutdown', 'exit');
    });
    var x = {
      R1: { parancsok: be.concat(extra || []) },
      SRV: { ip: SRV, maszk: M, atjaro: '192.168.20.1', szolgaltatasok: [{ proto: 'udp', port: 2055, nev: 'NetFlow', verziok: ['9'] }] },
      WEB: { ip: WEB, maszk: M, atjaro: '198.51.100.1', szolgaltatasok: [{ proto: 'udp', port: 443, nev: 'HTTPS' }, { proto: 'udp', port: 8080, nev: 'fájlmentés' }] },
      PC1: { ip: '192.168.10.11', maszk: M, atjaro: '192.168.10.1' },
      PC2: { ip: '192.168.10.12', maszk: M, atjaro: '192.168.10.1' },
      PC3: { ip: '192.168.10.13', maszk: M, atjaro: '192.168.10.1' },
    };
    for (var n in gepek || {}) for (var k in gepek[n]) x[n][k] = gepek[n][k];
    return x;
  }
  function forgalom(gep, db, port) {
    return L(gep, gep + ': küldj forgalmat a külső szervernek', ['forgalom ' + WEB + ' ' + port + ' ' + db],
      'A forgalom a routeren halad át, ezért bekerül a folyamstatisztikába.', P(gep, 'forgalom'), 'A forgalom parancs: cél címe, UDP-port, darabszám.');
  }

  // -------------------------------------------------------------------------
  // 2. feladat: NetFlow / Traffic Flow
  // -------------------------------------------------------------------------
  osszeallit({
    azon: 'netflow-1', tipus: TIPUS, cim: 'NetFlow és Traffic Flow: gyűjtő, v5 / v9, top talkers', szint: 'haladó',
    magyarazat: [
      { cim: 'Mi a NetFlow?', szoveg: [
        'A router a rajta áthaladó csomagokat „folyamokba” rendezi. Egy folyamba az azonos forrás- és célcímű, protokollú és portú csomagok tartoznak.',
        'Folyamonként számolja a csomagokat és a bájtokat, majd UDP-n elküldi egy gyűjtőnek (collector). A csomagok tartalmát nem küldi el.',
        'A SPAN a teljes keretet másolja, a NetFlow csak összesítést ad: kevesebb adat, de megmutatja, ki mennyit forgalmaz.',
        'Top talkers: a legtöbbet forgalmazó gépek. A gyűjtő parancssorában: netflow top.',
        '[Szimulátor] Az adatok néhány másodperc alatt megérkeznek (a valódi eszközön ez percekig is tarthat).',
      ] },
      { cim: 'v5 és v9', szoveg: [
        'Az 5-ös verzió rögzített mezőket küld, csak IPv4-re.',
        'A 9-es sablont (template) küld, ezért a mezők szabadon választhatók, és IPv6 is mehet. Az IPFIX a 9-esre épülő szabvány.',
        'A gyűjtőnek értenie kell a küldött verziót: itt csak a 9-est fogadja el, UDP 2055-ön.',
      ] },
      { cim: 'Cisco és MikroTik', szoveg: [
        'Cisco, klasszikus: interfészen ip flow ingress, globálisan ip flow-export destination és version.',
        'Cisco, Flexible NetFlow: flow record (mit gyűjtsön), flow exporter (hova küldje), flow monitor (a kettő együtt), majd a monitor a portra kerül.',
        'MikroTik: /ip traffic-flow set enabled=yes, a gyűjtő pedig /ip traffic-flow target add.',
      ] },
    ],
  }, function (mt) {
    var ju = mt === 'juniper';
    var p = nfPortok(mt);
    mt = mt === true;
    var SI = 'set forwarding-options sampling instance MINTA ';
    var FS = SI + 'family inet output flow-server ' + SRV + ' ';
    var lj = ju ? [
      L('R1', 'R1: mérd a LAN felől bejövő forgalmat', konf([SI + 'input rate 1', 'set interfaces ge-0/0/0 unit 0 family inet sampling input']),
        'A sampling input a porton BEJÖVŐ forgalomból vesz mintát; a rate 1 minden csomagot jelent.', { tipus: 'flow-interfesz', eszkoz: 'R1', port: p[0] },
        'A mintavételi példány (MINTA) input rate 1, majd az interfész family inet sampling input.'),
      L('R1', 'R1: add meg a gyűjtőt, először 5-ös verzióval', konf([FS + 'port 2055', FS + 'version 5']),
        'Kipróbáljuk, mi történik, ha a gyűjtő nem érti a verziót.', { tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 5 },
        'sampling instance MINTA family inet output flow-server <cím>: port és version.'),
      forgalom('PC1', 20, 443),
      L('SRV', 'SRV: nézd meg, mit kapott a gyűjtő', ['netflow'], 'A gyűjtő jelzi, hogy 5-ös verziót kapott, és eldobta.', P('SRV', 'netflow'), 'A gyűjtő parancsa: netflow.'),
      L('R1', 'R1: állítsd át az exportot 9-es verzióra',
        konf(['set services flow-monitoring version9 template SABLON ipv4-template', 'delete forwarding-options sampling instance MINTA family inet output flow-server ' + SRV + ' version', FS + 'version9 template SABLON']),
        'A 9-es verzió sablont küld, ezért előbb a sablont kell megadni.', { tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 9 },
        'Sablon a services flow-monitoring alatt; a régi version sort töröld, és add meg a version9 template sort.'),
      forgalom('PC2', 80, 8080),
      forgalom('PC3', 10, 443),
      L('R1', 'R1: nézd meg a beállítást és a folyamokat a routeren', ['show configuration forwarding-options', 'show services accounting flow'],
        'Látszik a gyűjtő címe és verziója, és folyamonként egy sor.', P('R1', 'show services accounting flow'), 'show configuration … és show services accounting flow.'),
      L('SRV', 'SRV: keresd meg a legnagyobb forgalmazót', ['netflow', 'netflow top'], 'A lista tetején az a cím van, amelyik a legtöbb bájtot küldte.', P('SRV', 'netflow top'), 'netflow top'),
    ] : null;
    var l = ju ? lj : mt ? [
      L('R1', 'R1: kapcsold be a Traffic Flow-t a LAN és a külső porton', ['/ip traffic-flow set enabled=yes interfaces=ether1,ether3'],
        'Alapból minden interfészt mér; itt csak az irodai és a külső oldal érdekel.', P('R1', '/ip traffic-flow set'), 'A /ip traffic-flow menüben: enabled és interfaces.'),
      L('R1', 'R1: add meg a gyűjtőt, először 5-ös verzióval', ['/ip traffic-flow target add dst-address=' + SRV + ' port=2055 version=5'],
        'Kipróbáljuk, mi történik, ha a gyűjtő nem érti a verziót.', P('R1', '/ip traffic-flow target add'), 'A target menüben add: dst-address, port, version.'),
      forgalom('PC1', 20, 443),
      L('SRV', 'SRV: nézd meg, mit kapott a gyűjtő', ['netflow'], 'A gyűjtő jelzi, hogy 5-ös verziót kapott, és eldobta.', P('SRV', 'netflow'), 'A gyűjtő parancsa: netflow.'),
      L('R1', 'R1: állítsd át az exportot 9-es verzióra', ['/ip traffic-flow target set 0 version=9'],
        'A gyűjtő ezt a verziót várja.', { tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 9 }, 'A meglévő target sorszáma 0, a version értékét kell átírni.'),
      forgalom('PC2', 80, 8080),
      forgalom('PC3', 10, 443),
      L('R1', 'R1: ellenőrizd a beállítást', ['/ip traffic-flow print', '/ip traffic-flow target print'], 'Látszik, hogy be van kapcsolva, és hova küld.', P('R1', '/ip traffic-flow target print'), 'print mindkét menüben.'),
      L('SRV', 'SRV: keresd meg a legnagyobb forgalmazót', ['netflow', 'netflow top'], 'A lista tetején az a cím van, amelyik a legtöbb bájtot küldte.', P('SRV', 'netflow top'), 'netflow top'),
    ] : [
      L('R1', 'R1: mérd a LAN felől bejövő forgalmat', ['interface g0/0/0', 'ip flow ingress', 'exit'],
        'Az ingress a porton BEJÖVŐ forgalom: itt az irodai gépek küldenek.', { tipus: 'flow-interfesz', eszkoz: 'R1', port: p[0] }, 'Az interfész alatt: ip flow ingress.'),
      L('R1', 'R1: add meg a gyűjtőt, először 5-ös verzióval', ['ip flow-export destination ' + SRV + ' 2055', 'ip flow-export version 5'],
        'Kipróbáljuk, mi történik, ha a gyűjtő nem érti a verziót.', P('R1', 'ip flow-export version'), 'Globálisan: ip flow-export destination és ip flow-export version.'),
      forgalom('PC1', 20, 443),
      L('SRV', 'SRV: nézd meg, mit kapott a gyűjtő', ['netflow'], 'A gyűjtő jelzi, hogy 5-ös verziót kapott, és eldobta.', P('SRV', 'netflow'), 'A gyűjtő parancsa: netflow.'),
      L('R1', 'R1: állítsd át az exportot 9-es verzióra', ['ip flow-export version 9'], 'A gyűjtő ezt a verziót várja.', P('R1', 'ip flow-export version 9'), 'Ugyanaz a parancs, 9-cel.'),
      forgalom('PC2', 80, 8080),
      forgalom('PC3', 10, 443),
      L('R1', 'R1: nézd meg a folyamokat a routeren', ['do show ip cache flow', 'do show ip flow export'], 'A gyorstárban folyamonként egy sor van; az export kimutatja a célt és a verziót.', P('R1', 'show ip flow export'), 'show ip cache flow és show ip flow export (konfigurációs módban do-val).'),
      L('R1', 'R1: állíts be top talkers listát (3 sor, bájt szerint)', ['ip flow-top-talkers', 'top 3', 'sort-by bytes', 'exit', 'do show ip flow top-talkers'],
        'A router maga is megmutatja a legnagyobb folyamokat.', P('R1', 'show ip flow top-talkers'), 'ip flow-top-talkers almód: top és sort-by.'),
      L('R1', 'R1: készíts Flexible NetFlow rekordot és exportert', ['flow record FNF-REC', 'match ipv4 source address', 'match ipv4 destination address', 'match transport destination-port', 'collect counter bytes', 'collect counter packets', 'exit',
        'flow exporter FNF-EXP', 'destination ' + SRV, 'transport udp 2055', 'export-protocol netflow-v9'],
      'A record mondja meg, mit gyűjtsön (match: kulcs, collect: számláló), az exporter, hogy hova küldje.', P('R1', 'export-protocol'), 'flow record … match / collect, majd flow exporter … destination, transport udp.'),
      L('R1', 'R1: kösd össze monitorral, és tedd a külső portra (kimenő irány)', ['flow monitor FNF-MON', 'record FNF-REC', 'exporter FNF-EXP', 'exit', 'interface g0/0/2', 'ip flow monitor FNF-MON output', 'exit'],
        'A monitor fogja össze a rekordot és az exportert; a porton ez mér.', { tipus: 'flow-monitor', eszkoz: 'R1', port: p[2] }, 'flow monitor: record és exporter, majd az interfészen ip flow monitor … output.'),
      L('PC1', 'PC1: pingeld meg a külső szervert', ['ping ' + WEB], 'Kell némi forgalom, hogy a monitor lásson valamit a külső porton.', P('PC1', 'ping'), 'ping és a WEB címe.'),
      L('R1', 'R1: nézd meg a monitor gyorstárát', ['do show flow monitor FNF-MON cache'], 'A külső porton kimenő csomagok látszanak.', P('R1', 'show flow monitor'), 'show flow monitor NÉV cache'),
      L('SRV', 'SRV: keresd meg a legnagyobb forgalmazót', ['netflow', 'netflow top'], 'A lista tetején az a cím van, amelyik a legtöbb bájtot küldte.', P('SRV', 'netflow top'), 'netflow top'),
    ];
    var celok = [
      G({ tipus: 'flow-interfesz', eszkoz: 'R1', port: p[0] }, 'R1: a LAN felől bejövő forgalmat méri'),
      G({ tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 9 }, 'R1: az export a gyűjtőre megy (UDP 2055, 9-es verzió)'),
    ];
    if (!mt && !ju) celok.push(G({ tipus: 'top-talkers', eszkoz: 'R1' }, 'R1: top talkers lista beállítva'), G({ tipus: 'flow-monitor', eszkoz: 'R1', port: p[2] }, 'R1: Flexible NetFlow monitor a külső porton'));
    celok.push(
      G({ tipus: 'gyujto', szerver: 'SRV', forras: '192.168.10.12', cel: WEB }, 'A gyűjtő megkapta PC2 forgalmának adatait'),
      G({ tipus: 'ping', honnan: 'PC1', cel: 'WEB', ip: WEB }, 'PC1 eléri a külső szervert'),
    );
    return valtozat(belepes(l, ju ? 'juniper' : mt ? 'mikrotik' : 'cisco'), {
      leiras: [
        'Az R1 router köti össze az irodát (PC1–PC3), a szerverhálózatot (SRV) és a külső hálózatot (WEB).',
        'A főnök tudni szeretné, ki forgalmaz a legtöbbet. Állítsd be, hogy R1 folyamstatisztikát küldjön az SRV gyűjtőnek (UDP 2055, 9-es verzió).',
        'A címek már be vannak állítva. A próbaforgalmat a gépek forgalom parancsával küldheted.',
      ],
      cimterv: nfCimterv(ju ? 'juniper' : mt), topologia: nfTopologia(ju ? 'juniper' : mt), kiindulo: nfKiindulo(ju ? 'juniper' : mt), celok: celok,
    });
  });

  // -------------------------------------------------------------------------
  // 3. feladat: gyakorló – hibakeresés
  // -------------------------------------------------------------------------
  osszeallit({
    azon: 'forgalom-gyak', tipus: TIPUS, cim: 'Gyakorló: rossz tükrözés, hiányzó export, egy nagyevő gép', szint: 'haladó',
    magyarazat: [
      { cim: 'Hogyan keress hibát?', szoveg: [
        'Tükrözés: nézd meg, melyik a forrásport, melyik irány, és hova megy a másolat.',
        'NetFlow: melyik porton mér a router, milyen címre, portra és verzióval küld. A gyűjtő itt UDP 2055-ön, 9-es verziót vár.',
        'Ha a gyűjtő már kap adatot, a netflow top megmutatja, melyik cím forgalmaz a legtöbbet.',
      ] },
      { cim: 'Ellenőrző parancsok', szoveg: [
        'Cisco: show monitor, show ip flow interface, show ip flow export.',
        'MikroTik: /interface ethernet switch port print, /ip traffic-flow print, /ip traffic-flow target print.',
      ] },
      { cim: 'A megfigyelő gép', szoveg: [
        'A MONITOR ablakában (vagy az elfogas paranccsal) látod, érkezik-e tükrözött keret. Ha üres marad, a tükrözés még hibás.',
      ] },
    ],
  }, function (mt) {
    var ju = mt === 'juniper';
    var gy = mt;
    var p = nfPortok(mt);
    mt = mt === true;
    var sp = ju ? [TRUNK, 'ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2'] : mt ? ['ether24', 'ether1', 'ether2', 'ether3'] : ['GigabitEthernet0/1', 'FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/3'];
    var mon = ju ? 'ge-0/0/9' : mt ? 'ether10' : 'FastEthernet0/10';
    var JSI = 'set forwarding-options sampling instance MINTA ';
    var JFS = JSI + 'family inet output flow-server ' + SRV + ' ';
    var hiba = ju ? [JSI + 'input rate 1', 'set interfaces ge-0/0/1 unit 0 family inet sampling input', JFS + 'port 9995', JFS + 'version 5']
      : mt
      ? ['/ip traffic-flow set enabled=yes interfaces=ether2', '/ip traffic-flow target add dst-address=' + SRV + ' port=9995 version=5']
      : ['interface g0/0/1', 'ip flow ingress', 'exit', 'ip flow-export destination ' + SRV + ' 9995', 'ip flow-export version 5'];
    var swHiba = ju ? ['set vlans IRODA vlan-id 10'].concat(access(TRUNK), access('ge-0/0/0'), access('ge-0/0/1'), access('ge-0/0/2'), [AN + 'input egress interface ge-0/0/1.0', AN + 'output interface ge-0/0/9.0'])
      : mt
      ? ['/interface ethernet switch set switch1 mirror-target=ether10', '/interface ethernet switch port set ether2 mirror-egress=yes']
      : ['monitor session 1 source interface fa0/2 tx', 'monitor session 1 destination interface fa0/10'];
    var kiindulo = nfKiindulo(gy, hiba, {
      PC1: { forgalom: { cim: WEB, port: 443, meret: 300, koz: 4000 } },
      PC3: { forgalom: { cim: WEB, port: 8080, meret: 1500, koz: 500 } },
    });
    kiindulo.MONITOR = { ip: '192.168.10.99', maszk: M, atjaro: '192.168.10.1', elfogo: true };
    kiindulo.SW1 = { parancsok: swHiba };
    var top = nfTopologia(gy);
    top.eszkozok[1].gyarto = ju ? 'juniper' : mt ? 'mikrotik' : 'cisco';
    top.kabelek[0][3] = sp[0];
    top.kabelek[3][3] = sp[1];
    top.kabelek[4][3] = sp[2];
    top.kabelek[5][3] = sp[3];
    top.eszkozok.push({ nev: 'MONITOR', tipus: 'pc', x: 430, y: 370 });
    top.kabelek.push(['MONITOR', 'FastEthernet0', 'SW1', mon]);
    var cimterv = nfCimterv(gy);
    cimterv.push({ eszkoz: 'MONITOR', interfesz: 'Fa0', ip: '192.168.10.99/24', atjaro: '192.168.10.1', hova: 'megfigyelő gép, SW1 ' + mon });

    var lj = ju ? [
      L('SW1', 'SW1: javítsd a tükrözést, hogy a PC1 által küldött keretek menjenek a MONITOR-ra',
        ['show forwarding-options analyzer'].concat(konf(['delete forwarding-options analyzer FIGYEL input', AN + 'input ingress interface ge-0/0/0.0'])),
        'A kimenetből látszik: rossz port (ge-0/0/1) és rossz irány (egress) van beállítva.', { tipus: 'tukor', eszkoz: 'SW1', port: 'ge-0/0/0', irany: 'rx', cel: 'ge-0/0/9' },
        'show forwarding-options analyzer: melyik a forrás, és melyik irány?'),
      L('R1', 'R1: javítsd, hol mér a mintavétel', ['show configuration interfaces'].concat(konf(['delete interfaces ge-0/0/1 unit 0 family inet sampling', 'set interfaces ge-0/0/0 unit 0 family inet sampling input'])),
        'A mérés a szerverhálózat portján volt, a gépek forgalma a ge-0/0/0-n érkezik.', { tipus: 'flow-interfesz', eszkoz: 'R1', port: 'ge-0/0/0' }, 'Melyik interfészen van a sampling sor?'),
      L('R1', 'R1: javítsd a gyűjtő portját és a verziót', ['show configuration forwarding-options'].concat(konf(['set services flow-monitoring version9 template SABLON ipv4-template',
        JFS + 'port 2055', 'delete forwarding-options sampling instance MINTA family inet output flow-server ' + SRV + ' version', JFS + 'version9 template SABLON'])),
        'A gyűjtő UDP 2055-ön, 9-es verziót vár.', { tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 9 }, 'A flow-server sorában a port és a verzió is rossz; a 9-eshez sablon kell.'),
      L('SRV', 'SRV: keresd meg, ki forgalmaz a legtöbbet', ['netflow top'], 'A PC3 (192.168.10.13) viszi a sávszélesség nagy részét.', P('SRV', 'netflow top'), 'netflow top'),
      L('SW1', 'SW1: kapcsold le a nagyevő gép portját', konf(['set interfaces ge-0/0/2 disable']), 'Amíg kiderül, mi fut rajta, a gép ne terhelje a hálózatot.',
        { tipus: 'port-letiltva', eszkoz: 'SW1', port: 'ge-0/0/2' }, 'A PC3 portja a ge-0/0/2: set interfaces … disable.'),
    ] : null;
    var l = ju ? lj : mt ? [
      L('SW1', 'SW1: javítsd a tükrözést, hogy a PC1 által küldött keretek menjenek a MONITOR-ra', ['/interface ethernet switch port print', '/interface ethernet switch port set ether2 mirror-egress=no', '/interface ethernet switch port set ether1 mirror-ingress=yes'],
        'A print megmutatja: rossz port (ether2) és rossz irány (egress) van beállítva.', { tipus: 'tukor', eszkoz: 'SW1', port: 'ether1', irany: 'rx', cel: 'ether10' }, 'Nézd meg a port menüt: melyik port tükröz, és melyik irányban?'),
      L('R1', 'R1: javítsd, hol mér a Traffic Flow', ['/ip traffic-flow print', '/ip traffic-flow set interfaces=ether1'], 'A mérés a szerverhálózat portján volt, a gépek forgalma az ether1-en érkezik.', { tipus: 'flow-interfesz', eszkoz: 'R1', port: 'ether1' }, 'Melyik interfészen érkezik az irodai forgalom?'),
      L('R1', 'R1: javítsd a gyűjtő portját és a verziót', ['/ip traffic-flow target print', '/ip traffic-flow target set 0 port=2055 version=9'], 'A gyűjtő UDP 2055-ön, 9-es verziót vár.', { tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 9 }, 'A target sorában a port és a version is rossz.'),
      L('SRV', 'SRV: keresd meg, ki forgalmaz a legtöbbet', ['netflow top'], 'A PC3 (192.168.10.13) viszi a sávszélesség nagy részét.', P('SRV', 'netflow top'), 'netflow top'),
      L('SW1', 'SW1: kapcsold le a nagyevő gép portját', ['/interface disable ether3'], 'Amíg kiderül, mi fut rajta, a gép ne terhelje a hálózatot.', P('SW1', '/interface disable'), 'A PC3 portja az ether3: /interface disable.'),
    ] : [
      L('SW1', 'SW1: javítsd a tükrözést, hogy a PC1 által küldött keretek menjenek a MONITOR-ra', ['do show monitor', 'no monitor session 1', 'monitor session 1 source interface fa0/1 rx', 'monitor session 1 destination interface fa0/10'],
        'A show monitor megmutatja: rossz port (Fa0/2) és rossz irány (tx) van beállítva.', P('SW1', 'monitor session 1 destination'), 'show monitor: melyik a forrás, és melyik irány?'),
      L('R1', 'R1: javítsd, hol mér a NetFlow', ['do show ip flow interface', 'interface g0/0/1', 'no ip flow ingress', 'interface g0/0/0', 'ip flow ingress', 'exit'], 'A mérés a szerverhálózat portján volt, a gépek forgalma a g0/0/0-n érkezik.', { tipus: 'flow-interfesz', eszkoz: 'R1', port: p[0] }, 'show ip flow interface: melyik porton fut a mérés?'),
      L('R1', 'R1: javítsd a gyűjtő portját és a verziót', ['do show ip flow export', 'ip flow-export destination ' + SRV + ' 2055', 'ip flow-export version 9'], 'A gyűjtő UDP 2055-ön, 9-es verziót vár.', { tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 9 }, 'show ip flow export: cím, port, verzió.'),
      L('SRV', 'SRV: keresd meg, ki forgalmaz a legtöbbet', ['netflow top'], 'A PC3 (192.168.10.13) viszi a sávszélesség nagy részét.', P('SRV', 'netflow top'), 'netflow top'),
      L('SW1', 'SW1: kapcsold le a nagyevő gép portját', ['interface fa0/3', 'shutdown', 'exit'], 'Amíg kiderül, mi fut rajta, a gép ne terhelje a hálózatot.', { tipus: 'port-letiltva', eszkoz: 'SW1', port: sp[3] }, 'A PC3 portja a Fa0/3.'),
    ];
    var celok = [
      G({ tipus: 'tukor', eszkoz: 'SW1', port: sp[1], irany: 'rx', cel: mon }, 'SW1: PC1 bejövő forgalma a MONITOR-ra tükröződik'),
      G({ tipus: 'elfogott', gep: 'MONITOR', forras: '192.168.10.11', cel: WEB }, 'A MONITOR látta PC1 forgalmát'),
      G({ tipus: 'flow-interfesz', eszkoz: 'R1', port: p[0] }, 'R1: a LAN felől bejövő forgalmat méri'),
      G({ tipus: 'flow-export', eszkoz: 'R1', cel: SRV, port: 2055, verzio: 9 }, 'R1: jó gyűjtőport és verzió'),
      G({ tipus: 'gyujto', szerver: 'SRV', forras: '192.168.10.13', cel: WEB }, 'A gyűjtő megkapta a PC3 forgalmának adatait'),
      G({ tipus: 'port-letiltva', eszkoz: 'SW1', port: sp[3] }, 'A legtöbbet forgalmazó gép portja le van kapcsolva'),
      G({ tipus: 'ping', honnan: 'PC1', cel: 'WEB', ip: WEB }, 'PC1 eléri a külső szervert'),
    ];
    return valtozat(belepes(l, ju ? 'juniper' : mt ? 'mikrotik' : 'cisco'), {
      leiras: [
        'Lassú a net az irodában. Egy kolléga beállított porttükrözést a MONITOR gépre és NetFlow-exportot az SRV gyűjtőre, de egyik sem működik.',
        'A cél: a MONITOR lássa, amit PC1 küld; az SRV (UDP 2055, 9-es verzió) kapja meg az irodai forgalom adatait; végül kapcsold le annak a gépnek a portját, amelyik a legtöbbet forgalmaz.',
      ],
      cimterv: cimterv, topologia: top, kiindulo: kiindulo, celok: celok,
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
