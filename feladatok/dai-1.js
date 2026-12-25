/*
 * Haloszim feladat: ARP-hamisítás elleni védelem (dai-1) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1, PC2, TAMADO, SRV – SW1 – R1.
 */
(function (g) {
  var M = '255.255.255.0';
  var NET = '192.168.{V}.0';
  var GW = '192.168.{V}.1';
  var SRV = '192.168.{V}.5';
  var ATT = '192.168.{V}.66';
  var PC1IP = '192.168.{V}.101';
  var PC2IP = '192.168.{V}.102';
  var MAC1 = '020000000a01';
  var MAC2 = '020000000a02';
  var MACT = '020000000a66';
  var MACS = '020000000a05';
  var VALTOZOK = { V: { tipus: 'szam', alap: 10, min: 2, max: 90 } };
  var FELH = ['FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/3', 'FastEthernet0/4'];

  function cimterv(mt) {
    var p = mt ? ['ether1', 'ether24', 'ether2', 'ether3', 'ether4', 'ether5'] : ['G0/0/0', 'Gi0/1', 'Fa0/1', 'Fa0/2', 'Fa0/3', 'Fa0/4'];
    return [
      { eszkoz: 'R1', interfesz: p[0], ip: GW + '/24', hova: 'átjáró és DHCP-szerver – SW1 ' + p[1] },
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: 'DHCP (' + PC1IP + ')', hova: 'SW1 ' + p[2] },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: 'DHCP (' + PC2IP + ')', hova: 'SW1 ' + p[3] },
      { eszkoz: 'TAMADO', interfesz: 'Fa0', ip: ATT + ' (kézi)', hova: 'SW1 ' + p[4] },
      { eszkoz: 'SRV', interfesz: 'Fa0', ip: SRV + ' (kézi)', hova: 'SW1 ' + p[5] },
    ];
  }

  function topologia(mt) {
    var sw = mt ? ['ether24', 'ether2', 'ether3', 'ether4', 'ether5']
      : ['GigabitEthernet0/1', 'FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/3', 'FastEthernet0/4'];
    return {
      meret: { szel: 800, mag: 470 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 400, y: 70, felirat: 'balra' },
        { nev: 'SW1', tipus: 'switch', x: 400, y: 220 },
        { nev: 'PC1', tipus: 'pc', x: 130, y: 370 },
        { nev: 'PC2', tipus: 'pc', x: 300, y: 370 },
        { nev: 'TAMADO', tipus: 'pc', x: 500, y: 370 },
        { nev: 'SRV', tipus: 'pc', x: 680, y: 370 },
      ],
      kabelek: [
        ['R1', mt ? 'ether1' : 'GigabitEthernet0/0/0', 'SW1', sw[0]],
        ['SW1', sw[1], 'PC1', 'FastEthernet0'],
        ['SW1', sw[2], 'PC2', 'FastEthernet0'],
        ['SW1', sw[3], 'TAMADO', 'FastEthernet0'],
        ['SW1', sw[4], 'SRV', 'FastEthernet0'],
      ],
    };
  }

  var R1CISCO = ['ip dhcp excluded-address 192.168.{V}.1 192.168.{V}.100', 'ip dhcp pool LAN', 'network ' + NET + ' ' + M, 'default-router ' + GW, 'exit',
    'interface g0/0/0', 'ip address ' + GW + ' ' + M, 'no shutdown', 'exit'];
  var R1MT = ['/ip address add address=' + GW + '/24 interface=ether1',
    '/ip pool add name=pool-lan ranges=192.168.{V}.100-192.168.{V}.199',
    '/ip dhcp-server network add address=' + NET + '/24 gateway=' + GW,
    '/ip dhcp-server add name=dhcp-lan interface=ether1 address-pool=pool-lan',
    '/ip dhcp-server lease add address=' + PC1IP + ' mac-address=02:00:00:00:0A:01 server=dhcp-lan',
    '/ip dhcp-server lease add address=' + PC2IP + ' mac-address=02:00:00:00:0A:02 server=dhcp-lan'];
  var SWVLAN = ['vlan {V}', 'exit', 'interface range fa0/1 - 4', 'switchport mode access', 'switchport access vlan {V}', 'exit',
    'interface g0/1', 'switchport mode access', 'switchport access vlan {V}', 'exit'];

  /** pc: a PC-k DHCP-módja (true: még nem kért, 'ker': betöltéskor kér). */
  function kiindulo(r1, sw, dhcp, hamis) {
    var k = {
      R1: r1,
      PC1: { dhcp: dhcp, mac: MAC1 },
      PC2: { dhcp: dhcp, mac: MAC2 },
      TAMADO: { ip: ATT, maszk: M, atjaro: GW, mac: MACT },
      SRV: { ip: SRV, maszk: M, atjaro: GW, mac: MACS },
    };
    if (hamis) k.TAMADO.hamisDhcp = true;
    if (sw) k.SW1 = sw;
    return k;
  }

  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function KL(pc) { return { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, atjaro: GW }; }
  function PING(pc) { return { tipus: 'ping', honnan: pc, ip: GW, vart: true, db: 2 }; }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés megnézi a beállításokat, és valódi próbát is küld a hálózaton.', kesz: { tipus: 'ellenorzes' } };

  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  var SW = 'SW1';
  var SWSNOOP = SWVLAN.concat(['ip dhcp snooping', 'ip dhcp snooping vlan {V}', 'no ip dhcp snooping information option', 'interface g0/1', 'ip dhcp snooping trust', 'exit']);
  var HAMIS = { tipus: 'arp-hamis', eszkoz: 'R1', ip: PC1IP, pc: 'TAMADO' };
  var TISZTA = { tipus: 'arp-tiszta', eszkoz: 'R1', ip: PC1IP, pc: 'TAMADO' };
  var BE = { tipus: 'dai-be', eszkoz: SW, vlan: '{V}' };
  var TRUST = { tipus: 'trust', dai: true, eszkoz: SW, port: 'GigabitEthernet0/1', nem: FELH };
  var ACL = { tipus: 'dai-acl', eszkoz: SW, vlan: '{V}', ip: SRV, pc: 'SRV' };
  var VALID = { tipus: 'dai-validate', eszkoz: SW };
  var KORLAT = { tipus: 'snoop-korlat', dai: true, eszkoz: SW, portok: FELH, limit: 10 };
  var REC = { tipus: 'snoop-recovery', eszkoz: SW, ok: 'arp-inspection', idokoz: 60 };
  var SERTES = { tipus: 'snoop-sertes', eszkoz: SW, port: 'FastEthernet0/3', ok: 'arp-inspection' };
  var PINGP = 'ping ' + GW;

  var ELEJE = [
    L('PC1', 'Próbáld ki: PC1 eléri az átjárót?', [PINGP], 'Most még minden rendben: a ping válaszol.', P('PC1', PINGP), 'ping <átjáró>'),
    L('TAMADO', 'Támadás: hitesd el R1-gyel, hogy PC1 címe a támadó MAC-címén van (ARP-hamisítás)', ['arp-hamisitas ' + GW + ' ' + PC1IP],
      'Az ARP-ben nincs hitelesítés: a router elhiszi a kéretlen választ is. Innentől a PC1-nek szánt csomagok a támadóhoz mennek. (Az arp-hamisitas a szimulátor saját parancsa.)', HAMIS, 'arp-hamisitas <áldozat IP> <hamisított IP>'),
  ];

  var CISCO = ELEJE.concat([
    L('R1', 'Nézd meg R1 ARP-tábláját', ['enable', 'show ip arp'],
      'A ' + '192.168.{V}.101 sorban a támadó MAC-címe (0200.0000.0a66) áll PC1 címe helyett.', P('R1', 'show ip arp'), 'show ip arp'),
    L('SW1', 'Kapcsold be a Dynamic ARP Inspectiont, és a router felé néző port legyen megbízható', ['enable', 'configure terminal', 'ip arp inspection vlan {V}', 'interface g0/1', 'ip arp inspection trust'],
      'A switch ezentúl minden ARP-t a DHCP snooping kötéstáblájával vet össze. A snooping már be van állítva. A router felé néző porton nem vizsgál.', [BE, TRUST], 'ip arp inspection vlan <szám>, majd a porton ip arp inspection trust'),
    L('R1', 'Töröld a megmérgezett ARP-bejegyzést', ['clear arp-cache'],
      'Az ARP inspection a már elrontott táblát nem javítja ki, csak az új hamis ARP-ket fogja meg.', TISZTA, 'clear arp-cache'),
    L('PC1', 'PC1 ARP-tábláját is ürítsd ki', ['arp -d'], 'Így a következő pingnél a gép újra kérdez, és látod, hogy a rendes ARP átjut.', P('PC1', 'arp -d'), 'arp -d'),
    L('TAMADO', 'Próbáld meg újra a támadást', ['arp-hamisitas ' + GW + ' ' + PC1IP],
      'A támadó IP–MAC párja nem egyezik a kötéstáblával, ezért a switch eldobja a hamis ARP-t.', { tipus: 'dai-eldobott', eszkoz: SW, vlan: '{V}' }, 'ugyanaz a parancs, mint az előbb'),
    L('SW1', 'Nézd meg a switch számlálóit', ['end', 'show ip arp inspection statistics'],
      'A Dropped és a DHCP Drops oszlop mutatja az eldobott hamis ARP-ket. A konzolon DHCP_SNOOPING_DENY üzenet is megjelent.', P(SW, 'show ip arp inspection statistics'), 'show ip arp inspection statistics'),
    L('PC1', 'PC1 eléri-e az átjárót?', [PINGP], 'A rendes ARP átjut, mert PC1 benne van a kötéstáblában.', P('PC1', PINGP), 'ping <átjáró>'),
    L('SRV', 'És a kézi IP-című szerver? Pingelje meg az átjárót', [PINGP],
      'Nem megy! A szerver nem DHCP-vel kapta a címét, így nincs benne a kötéstáblában, és a switch az ARP-jét is eldobja.', P('SRV', PINGP), 'ping <átjáró> az SRV gépen'),
    L('SW1', 'Készíts ARP ACL-t a szervernek (SRV-ACL), és add a DAI-hoz', ['configure terminal', 'arp access-list SRV-ACL', 'permit ip host ' + SRV + ' mac host 0200.0000.0a05', 'exit', 'ip arp inspection filter SRV-ACL vlan {V}'],
      'A statikus IP-jű gépeknek kézzel kell megadni az engedélyezett IP–MAC párt. A DAI előbb az ACL-t nézi, utána a kötéstáblát.', ACL, 'arp access-list <név>, permit ip host <IP> mac host <MAC>, ip arp inspection filter <név> vlan <szám>'),
    L('SRV', 'A szerveren ürítsd az ARP-táblát', ['arp -d'], 'Hogy tiszta lappal próbáld újra.', P('SRV', 'arp -d'), 'arp -d'),
    L('SRV', 'Pingeld meg újra az átjárót a szerverről', [PINGP], 'Most megy: az ACL engedi a szervert.', P('SRV', PINGP), 'ping <átjáró>'),
    L('SW1', 'Kapcsold be a kiegészítő ellenőrzéseket', ['ip arp inspection validate src-mac dst-mac ip'],
      'A switch azt is nézi, hogy a keret MAC-címei egyeznek-e az ARP-ben lévőkkel, és érvényes-e az IP-cím. Egy parancsban add meg mindet: az új parancs felülírja a régit.', VALID, 'ip arp inspection validate src-mac dst-mac ip'),
    L('SW1', 'Korlátozd a felhasználói portokon az ARP-t 10/mp-re, automatikus helyreállítás 60 mp után',
      ['interface range fa0/1 - 4', 'ip arp inspection limit rate 10', 'exit', 'errdisable recovery cause arp-inspection', 'errdisable recovery interval 60'],
      'A nem megbízható portokon az alapkorlát 15 ARP/mp. Az ARP-árasztás a switch processzorát terhelné.', [KORLAT, REC], 'ip arp inspection limit rate 10, errdisable recovery cause arp-inspection'),
    L('TAMADO', 'Indíts ARP-árasztást', ['arp-arasztas 30'], 'A korlát átlépésekor a switch letiltja a portot.', SERTES, 'arp-arasztas 30'),
    L('SW1', 'Nézd meg a letiltott portot', ['end', 'show interfaces status err-disabled'],
      'A Fa0/3 oka: arp-inspection. 60 mp múlva magától helyreáll.', P(SW, 'show interfaces status err-disabled'), 'show interfaces status err-disabled'),
    L('SW1', 'Összegzés: nézd meg az ARP inspection állapotát', ['show ip arp inspection'],
      'Fent a validate beállítások, alatta a VLAN, a hozzá tartozó ACL és a számlálók.', P(SW, 'show ip arp inspection'), 'show ip arp inspection'),
  ]);

  var MTADD = { tipus: 'mt-add-arp', eszkoz: 'R1', nev: 'dhcp-lan' };
  var MTREPLY = { tipus: 'mt-arp-mod', eszkoz: 'R1', interfesz: 'ether1', ertek: 'reply-only' };
  var MTSTAT = { tipus: 'mt-statikus-arp', eszkoz: 'R1', ip: SRV, pc: 'SRV' };
  var MT = ELEJE.concat([
    L('R1', 'Nézd meg R1 ARP-tábláját', ['/ip arp print'],
      'PC1 címe mellett a támadó MAC-címe (02:00:00:00:0A:66) áll.', P('R1', '/ip arp print'), '/ip arp print'),
    L('R1', 'A DHCP-szerver vegye fel a kiosztott címeket az ARP-táblába', ['/ip dhcp-server set dhcp-lan add-arp=yes'],
      'Így a router a DHCP-ből tudja, melyik IP-címhez melyik MAC tartozik.', MTADD, '/ip dhcp-server set dhcp-lan add-arp=yes'),
    L('R1', 'Az ether1 csak válaszoljon az ARP-re, de ne tanuljon (reply-only)', ['/interface ethernet set ether1 arp=reply-only'],
      'A router ezentúl csak a statikus és a DHCP-ből felvett IP–MAC párokkal beszél. A korábban tanult (elrontott) sorok törlődnek.', MTREPLY, '/interface ethernet set ether1 arp=reply-only'),
    L('PC1', 'PC1 kérjen címet újra, hogy bekerüljön az ARP-táblába', ['ipconfig /renew'],
      'A bérlet megújításakor a router felveszi a párt (H jelzős sor).', { tipus: 'arp-hamis', eszkoz: 'R1', ip: PC1IP, pc: 'PC1' }, 'ipconfig /renew'),
    L('TAMADO', 'A támadó felejtse el a régi ARP-sorait', ['arp -d'], 'Így neki is újra meg kell kérdeznie R1 MAC-címét.', P('TAMADO', 'arp -d'), 'arp -d'),
    L('TAMADO', 'Próbáld meg újra a támadást', ['arp-hamisitas ' + GW + ' ' + PC1IP],
      'A router még a támadó kérdésére sem felel, mert az ő IP–MAC párja nincs a táblában. A hamis választ pedig figyelmen kívül hagyja.', P('TAMADO', 'arp-hamisitas ' + GW + ' ' + PC1IP), 'arp-hamisitas <áldozat IP> <hamisított IP>'),
    L('R1', 'Ellenőrizd az ARP-táblát', ['/ip arp print'],
      'PC1 címe mellett a saját MAC-címe áll; a H jelző azt mutatja, hogy a DHCP-szerver vette fel.', P('R1', '/ip arp print'), '/ip arp print'),
    L('PC1', 'PC1 eléri-e az átjárót?', [PINGP], 'Igen, mert a párja benne van a táblában.', P('PC1', PINGP), 'ping <átjáró>'),
    L('SRV', 'És a kézi IP-című szerver?', [PINGP], 'Nem megy: a szerver nem DHCP-vel kapta a címét, ezért a router nem ismeri.', P('SRV', PINGP), 'ping <átjáró> az SRV gépen'),
    L('R1', 'Vedd fel a szervert statikus ARP-sorként', ['/ip arp add address=' + SRV + ' mac-address=02:00:00:00:0A:05 interface=ether1'],
      'A statikus IP-jű gépeket reply-only mellett kézzel kell felvenni.', MTSTAT, '/ip arp add address=… mac-address=… interface=ether1'),
    L('SRV', 'A szerveren ürítsd az ARP-táblát', ['arp -d'], 'Hogy tiszta lappal próbáld újra.', P('SRV', 'arp -d'), 'arp -d'),
    L('SRV', 'Pingeld meg újra az átjárót a szerverről', [PINGP], 'Most már válaszol a router.', P('SRV', PINGP), 'ping <átjáró>'),
  ]);

  var LEIRAS = [
    'A DHCP snooping már működik a {V}. VLAN-ban. A TAMADO gép (Fa0/3) ARP-hamisítással a saját gépére tudja terelni a forgalmat. Állítsd be a Dynamic ARP Inspectiont.',
    'Figyelj a kézi IP-című szerverre (SRV, MAC-címe 0200.0000.0a05): a védelem mellett is el kell érnie az átjárót.',
  ];
  var LEIRAS_MT = [
    'A TAMADO gép (ether4) ARP-hamisítással a saját gépére tudja terelni a forgalmat. RouterOS-ben nincs Dynamic ARP Inspection, ezért az átjárót védd: add-arp és arp=reply-only.',
    'A kézi IP-című szervernek (SRV, MAC-címe 02:00:00:00:0A:05) is el kell érnie az átjárót. Fontos: ez a módszer R1-et védi, a gépeket egymástól nem.',
  ];
  var KIND_CISCO = kiindulo({ parancsok: R1CISCO }, { parancsok: SWSNOOP }, 'ker');
  var KIND_MT = kiindulo({ parancsok: R1MT }, null, 'ker');
  var CELOK_CISCO = [
    G(BE, 'SW1: ARP inspection fut a {V}. VLAN-ban'),
    G(TRUST, 'SW1: csak a router felé néző port megbízható'),
    G(ACL, 'SW1: ARP ACL engedi a szerver statikus címét'),
    G(VALID, 'SW1: kiegészítő ellenőrzések bekapcsolva'),
    G(KORLAT, 'SW1: 10 ARP/mp korlát a felhasználói portokon'),
    G(REC, 'SW1: automatikus helyreállítás 60 mp után'),
    G(TISZTA, 'R1 ARP-táblájában nincs hamis sor'),
    G(PING('PC1'), 'PC1 eléri az átjárót'),
    G(PING('SRV'), 'SRV eléri az átjárót'),
  ];
  var CELOK_MT = [
    G(MTADD, 'R1: a DHCP-szerver add-arp=yes'),
    G(MTREPLY, 'R1: ether1 arp=reply-only'),
    G(MTSTAT, 'R1: a szerver statikus ARP-sora jó'),
    G(TISZTA, 'R1 ARP-táblájában nincs hamis sor'),
    G(PING('PC1'), 'PC1 eléri az átjárót'),
    G(PING('SRV'), 'SRV eléri az átjárót'),
  ];

  var f = {
    azon: 'dai-1', tipus: 'DHCP snooping és DAI', cim: 'ARP-hamisítás elleni védelem (DAI)', szint: 'haladó', dhcp: true, valtozok: VALTOZOK,
    magyarazat: [
      { cim: 'ARP-hamisítás', szoveg: ['Az ARP semmit sem ellenőriz: aki azt állítja, hogy egy IP-cím az ő MAC-címén van, annak elhiszik. Így a támadó két gép közé ékelődhet, vagy megszakíthatja a forgalmat.'] },
      { cim: 'Dynamic ARP Inspection (Cisco)', szoveg: [[
        'A nem megbízható porton érkező ARP feladó IP–MAC párjának szerepelnie kell a DHCP snooping kötéstáblában (vagy egy ARP ACL-ben).',
        'Kézi IP-jű gépekhez: `arp access-list` és `ip arp inspection filter … vlan …`.',
        '`ip arp inspection validate src-mac dst-mac ip`: további ellenőrzések.',
        'Nem megbízható porton alapból 15 ARP/mp a korlát; túllépéskor a port err-disabled.',
      ]] },
      { cim: 'MikroTik', szoveg: ['RouterOS-ben nincs DAI. Az átjáró védhető: a DHCP-szerveren `add-arp=yes`, a LAN-porton `arp=reply-only`, a kézi IP-jű gépeknek statikus `/ip arp` sor. A gépek egymás elleni hamisítását ez nem akadályozza meg.'] },
    ],
  };

  var alap = valtozat(CISCO, { leiras: LEIRAS, cimterv: cimterv(false), topologia: topologia(false), kiindulo: KIND_CISCO, celok: CELOK_CISCO });
  for (var k in alap) f[k] = alap[k];
  f.gyartok = { mikrotik: valtozat(MT, { leiras: LEIRAS_MT, cimterv: cimterv(true), topologia: topologia(true), kiindulo: KIND_MT, celok: CELOK_MT }) };
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'dai-1'; })[0];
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

  var SWP = { 'FastEthernet0/1': 'ge-0/0/0', 'FastEthernet0/2': 'ge-0/0/1', 'FastEthernet0/3': 'ge-0/0/2', 'FastEthernet0/4': 'ge-0/0/3',
    'FastEthernet0/24': 'ge-0/0/23', 'GigabitEthernet0/1': 'ge-0/0/23', 'FastEthernet0/5': 'ge-0/0/4' };
  var MAP = { SW1: SWP, R1: { 'GigabitEthernet0/0/0': 'ge-0/0/0' } };
  var vl = 'set vlans IRODA vlan-id {V}';
  function portok(lista) { var r = [vl]; lista.forEach(function (p) { r = r.concat(acc(p, 'IRODA')); }); return r; }
  var SO = 'set switch-options interface ';
  function korlat(p, n, mit) { return [SO + p + '.0 interface-mac-limit ' + n + ' packet-action ' + mit]; }
  var SM = 'vlans IRODA switch-options interface ';
  function statik(p, mac) { return 'set ' + SM + p + '.0 static-mac ' + mac; }
  function psc(p, o) { return Object.assign({ tipus: 'portsec', eszkoz: 'SW1', port: p }, o); }
  function cim(p, pc) { return { tipus: 'portsec-cim', eszkoz: 'SW1', port: p, pc: pc }; }
  function sertes(p) { return { tipus: 'portsec-sertes', eszkoz: 'SW1', port: p }; }
  function ping(pc) { return { tipus: 'ping', honnan: pc, cel: 'SRV', vart: true, szoveg: 'Ping ' + pc + ' → SRV megy' }; }
  var DS = 'vlans IRODA forwarding-options dhcp-security';
  var TR = 'set ' + DS + ' group MEGBIZHATO ';
  function kiind(nevek) { var o = {}; nevek.forEach(function (n) { o[n] = f.kiindulo[n]; }); return o; }
  var R1 = { parancsok: ['set interfaces ge-0/0/0 unit 0 family inet address 192.168.{V}.1/24',
    'set access address-assignment pool LAN family inet network 192.168.{V}.0/24',
    'set access address-assignment pool LAN family inet range IRODA low 192.168.{V}.101',
    'set access address-assignment pool LAN family inet range IRODA high 192.168.{V}.199',
    'set access address-assignment pool LAN family inet dhcp-attributes router 192.168.{V}.1',
    'set system services dhcp-local-server group LAN interface ge-0/0/0.0'] };
  var lanport = portok(['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2', 'ge-0/0/3', 'ge-0/0/23']);
  var nemTrust = ['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2', 'ge-0/0/3'];
  var trust = { tipus: 'trust', eszkoz: 'SW1', port: 'ge-0/0/23', nem: nemTrust };
  var snooping = { tipus: 'snooping', eszkoz: 'SW1', vlan: '{V}' };
  var daiBe = { tipus: 'dai-be', eszkoz: 'SW1', vlan: '{V}' };
  var dacl = { tipus: 'dai-acl', eszkoz: 'SW1', vlan: '{V}', ip: '192.168.{V}.5', pc: 'SRV' };
  var tiszta = { tipus: 'arp-tiszta', eszkoz: 'R1', ip: '192.168.{V}.101', pc: 'TAMADO' };
  function dh(pc) { return { tipus: 'dhcp-kliens', eszkoz: pc, halozat: '192.168.{V}.0', maszk: '255.255.255.0', atjaro: '192.168.{V}.1' }; }
  function gw(pc) { return { tipus: 'ping', honnan: pc, ip: '192.168.{V}.1', vart: true, db: 2, szoveg: 'Ping ' + pc + ' → átjáró megy' }; }

  var SIP = TR + 'interface ge-0/0/3.0 static-ip 192.168.{V}.5 mac 02:00:00:00:0a:05';
  L('Próbáld ki: PC1 eléri az átjárót?', '`ping 192.168.{V}.1`.', 'Ez a kiindulási állapot.', [['PC1', ['ping 192.168.{V}.1'], P('PC1', 'ping')]]);
  L('Támadás: hitesd el R1-gyel, hogy PC1 címe a támadó MAC-címén van.', 'Az `arp-hamisitas` a szimulátor saját parancsa.', 'Az ARP nem ellenőrzi a feladót.',
    [['TAMADO', ['arp-hamisitas 192.168.{V}.1 192.168.{V}.101'], { tipus: 'arp-hamis', eszkoz: 'R1', ip: '192.168.{V}.101', pc: 'TAMADO' }]]);
  L('Nézd meg R1 ARP-tábláját.', '`show arp`.', 'A PC1 címénél a támadó MAC-je látszik.', [['R1', ['show arp'], P('R1', 'show arp')]]);
  L('Kapcsold be az ARP inspectiont az IRODA VLAN-ban.', '`set vlans IRODA forwarding-options dhcp-security arp-inspection`.',
    'A switch a DHCP-kötéstábla alapján ellenőrzi az ARP-ket.', [['SW1', konf(['set ' + DS + ' arp-inspection']), daiBe]]);
  L('R1 felejtse el a hamis ARP-sort.', '`clear arp`.', 'A már bekerült hamis sort törölni kell.', [['R1', ['clear arp'], tiszta]]);
  L('PC1 ürítse az ARP-tábláját, majd a támadó próbálkozzon újra.', '`arp -d`, majd `arp-hamisitas`.', 'A hamis ARP most elakad a switchen.',
    [['PC1', ['arp -d'], P('PC1', 'arp -d')], ['TAMADO', ['arp-hamisitas 192.168.{V}.1 192.168.{V}.101'], { tipus: 'dai-eldobott', eszkoz: 'SW1', vlan: '{V}' }]]);
  L('Nézd meg a switch számlálóit.', '`show dhcp-security arp inspection statistics`.', 'A Dropped oszlop mutatja az eldobott ARP-ket.',
    [['SW1', ['show dhcp-security arp inspection statistics'], P('SW1', 'show dhcp-security arp inspection statistics')]]);
  L('A kézi IP-című szerver (SRV) most nem éri el az átjárót: nincs a kötéstáblában. Vedd fel kézi IP–MAC párként.',
    'A megbízható portok csoportja alatt: `interface ge-0/0/3.0 static-ip 192.168.{V}.5 mac 02:00:00:00:0a:05` – de SRV portja ne legyen megbízható, ezért külön csoportba tedd.',
    'A statikus kötés a DHCP nélküli gépeknek kell.', [['SW1', konf([SIP.replace('MEGBIZHATO', 'KEZI')]), dacl]]);
  L('A szerveren ürítsd az ARP-táblát, majd pingeld meg az átjárót.', '`arp -d`, majd `ping`.', 'Most már a szerver ARP-ja is átmegy.',
    [['SRV', ['arp -d'], P('SRV', 'arp -d')], ['SRV', ['ping 192.168.{V}.1'], P('SRV', 'ping')]]);
  lepesek[7].tippek = ['Hozz létre egy másik csoportot (KEZI), és abban add meg a `static-ip` sort.'];
  kesz(MAP, {
    leiras: ['A TAMADO gép (ge-0/0/2) ARP-hamisítással a saját gépére tudja terelni a forgalmat. Védd meg a hálózatot a Juniper switch ARP inspection funkciójával.',
      'A DHCP snooping már fut, a router portja megbízható. A kézi IP-című szervernek (SRV, MAC-címe 02:00:00:00:0a:05) is el kell érnie az átjárót.'],
    kiindulo: Object.assign(kiind(['PC1', 'PC2', 'TAMADO', 'SRV']), { R1: R1, SW1: { parancsok: lanport.concat([TR + 'overrides trusted', TR + 'interface ge-0/0/23.0']) } }),
    celok: [G(daiBe, 'SW1: ARP inspection fut a {V|es} VLAN-ban'), G(trust, 'SW1: csak a ge-0/0/23 megbízható'), G(dacl, 'SW1: a szerver kézi IP–MAC párja felvéve'),
      G(tiszta, 'R1 ARP-táblájában nincs hamis sor'), gw('PC1'), gw('SRV')],
  });
}(typeof window !== 'undefined' ? window : globalThis));
