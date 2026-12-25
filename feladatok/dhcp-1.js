/*
 * Haloszim feladat: DHCP 1 – a router mint DHCP-szerver (dhcp-1) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1, PC2, NYOMTATO – SW1 – R1 – ISP. R1 a LAN-on DHCP-szerver, az ISP felé maga is DHCP-kliens.
 */
(function (g) {
  var M = '255.255.255.0';
  var DNS = '198.51.100.53';
  var NET = '192.168.{NET}.0';
  var GW = '192.168.{NET}.1';
  var FIX = '192.168.{NET}.5';
  var MAC = '005056a1b2c5';
  var VALTOZOK = { NET: { tipus: 'szam', alap: 10, min: 2, max: 90 }, KIZ: { tipus: 'szam', alap: 20, min: 10, max: 50 } };

  var CIMTERV = [
    { eszkoz: 'R1', interfesz: 'LAN', ip: GW + '/24', hova: 'irodai hálózat' },
    { eszkoz: 'R1', interfesz: 'WAN', ip: 'DHCP (az ISP adja)', hova: 'internet felé' },
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: 'DHCP', hova: 'SW1 Fa0/1' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: 'DHCP', hova: 'SW1 Fa0/2' },
    { eszkoz: 'NYOMTATO', interfesz: 'Fa0', ip: 'DHCP, mindig ' + FIX, hova: 'SW1 Fa0/3, MAC 00-50-56-A1-B2-C5' },
  ];

  function topologia(lan, wan) {
    return {
      meret: { szel: 800, mag: 470 },
      eszkozok: [
        { nev: 'ISP', tipus: 'router', gyarto: 'cisco', x: 670, y: 70 },
        { nev: 'R1', tipus: 'router', x: 340, y: 70, felirat: 'balra' },
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 340, y: 220 },
        { nev: 'PC1', tipus: 'pc', x: 160, y: 370 },
        { nev: 'PC2', tipus: 'pc', x: 340, y: 370 },
        { nev: 'NYOMTATO', tipus: 'pc', x: 540, y: 370 },
      ],
      kabelek: [
        ['R1', wan, 'ISP', 'GigabitEthernet0/0/0'],
        ['R1', lan, 'SW1', 'GigabitEthernet0/1'],
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/2', 'PC2', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/3', 'NYOMTATO', 'FastEthernet0'],
      ],
      feliratok: [{ x: 505, y: 40, szoveg: '203.0.113.0/29', halvany: true }],
    };
  }

  var ISP = {
    parancsok: ['interface g0/0/0', 'ip address 203.0.113.1 255.255.255.248', 'no shutdown', 'exit',
      'interface loopback 0', 'ip address ' + DNS + ' 255.255.255.255', 'exit',
      'ip dhcp excluded-address 203.0.113.1', 'ip dhcp pool WAN', 'network 203.0.113.0 255.255.255.248', 'default-router 203.0.113.1', 'exit'],
  };

  function kiindulo(r1) {
    return { ISP: ISP, R1: r1, PC1: { dhcp: true }, PC2: { dhcp: true }, NYOMTATO: { dhcp: true, mac: MAC } };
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
  function KL(pc) { return { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, atjaro: GW, dns: DNS }; }
  function KLFIX() { return { tipus: 'dhcp-kliens', eszkoz: 'NYOMTATO', ip: FIX, atjaro: GW }; }
  function WAN(port) { return { tipus: 'dhcp-port', eszkoz: 'R1', port: port, halozat: '203.0.113.0', maszk: '255.255.255.248' }; }
  var PING = { tipus: 'ping', honnan: 'PC1', ip: GW, vart: true, db: 2 };
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés megnézi a szerver beállításait, a gépek kapott címét és egy valódi pinget is.', kesz: { tipus: 'ellenorzes' } };

  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  var PCLEP = [
    L('PC2', 'A második gép (PC2) is kérjen címet DHCP-vel', ['ipconfig /renew'],
      'PC2 a következő szabad címet kapja. A szerver nyilvántartja, melyik MAC-cím melyik IP-címet kapta, ezért két gép nem kap egyformát.',
      KL('PC2'), 'A PC parancssorában: ipconfig /renew (vagy a „Cím kérése DHCP-vel” gomb).'),
  ];

  // ---------- Cisco ----------
  var CISCO = [
    L('R1', 'Zárd ki a kiosztásból a hálózat elejét: 192.168.{NET}.1 – 192.168.{NET}.{KIZ}', ['enable', 'configure terminal', 'ip dhcp excluded-address 192.168.{NET}.1 192.168.{NET}.{KIZ}'],
      'Ezeket a címeket kézzel osztjuk ki (router, switch, szerverek). Ha a DHCP is odaadná őket, két eszköz kapná ugyanazt a címet.',
      { tipus: 'dhcp-kizart', eszkoz: 'R1', tol: GW, ig: '192.168.{NET}.{KIZ}' }, 'ip dhcp excluded-address <első> <utolsó> – globális konfigurációs módban.'),
    L('R1', 'Hozz létre egy LAN nevű DHCP-poolt, és add meg a hálózatát (192.168.{NET}.0/24)', ['ip dhcp pool LAN', 'network 192.168.{NET}.0 255.255.255.0'],
      'A pool a kiosztható címek „készlete”. A prompt (dhcp-config)# lesz: most ennek a poolnak a beállításait adod meg.',
      { tipus: 'dhcp-pool', eszkoz: 'R1', halozat: NET, maszk: M }, 'ip dhcp pool <név>, majd network <hálózat> <maszk>'),
    L('R1', 'Add meg, milyen átjárót és DNS-szervert (198.51.100.53) kapjanak a gépek', ['default-router 192.168.{NET}.1', 'dns-server ' + DNS],
      'A gép nemcsak címet kap: az átjáró nélkül nem jutna ki a hálózatából, DNS nélkül pedig nem tudná a neveket IP-címmé alakítani.',
      { tipus: 'dhcp-pool', eszkoz: 'R1', halozat: NET, atjaro: GW, dns: DNS }, 'default-router <cím> és dns-server <cím> a pool módban.'),
    L('R1', 'Állítsd a tartománynevet lab.example.com-ra, a bérleti időt 8 órára', ['domain-name lab.example.com', 'lease 0 8 0'],
      'A bérleti idő (lease) azt mondja meg, meddig használhatja a gép a címet. A lease három száma: nap, óra, perc. Az alapérték 1 nap.',
      { tipus: 'dhcp-pool', eszkoz: 'R1', halozat: NET, domain: 'lab.example.com', berlet: 28800 }, 'domain-name <név> és lease <nap> <óra> <perc>'),
    L('R1', 'Kapcsold be a DHCP-üzenetek követését', ['end', 'debug ip dhcp server packet'],
      'Mostantól a konzolon megjelenik minden DHCP-üzenet, amit a szerver kap vagy küld. Közben a rajzon lila pöttyök mutatják ugyanezt.',
      P('R1', 'debug ip dhcp server packet'), 'debug ip dhcp server packet privilegizált módban.'),
    L('PC1', 'PC1 kérjen címet DHCP-vel, és figyeld a rajzot meg R1 konzolját', ['ipconfig /renew'],
      'Négy lépés (DORA): Discover (szórás: „van itt DHCP-szerver?”), Offer (ajánlat), Request („ezt kérem”), ACK (jóváhagyás). A pöttyök fölött látod a nevüket.',
      KL('PC1'), 'A PC parancssorában: ipconfig /renew (vagy a „Cím kérése DHCP-vel” gomb).'),
  ].concat(PCLEP, [
    L('PC1', 'Nézd meg PC1 teljes beállítását: ki adta a címet, meddig érvényes?', ['ipconfig /all'],
      'A DHCP Enabled: Yes sor mutatja, hogy a cím automatikus; alatta látszik a szerver címe, a bérleti idő és a DNS-szerver.',
      P('PC1', 'ipconfig /all'), 'ipconfig /all'),
    L('R1', 'Kapcsold ki a követést, és nézd meg a kiosztott címeket', ['undebug all', 'show ip dhcp binding'],
      'A kötéstábla (binding) sorai: IP-cím, a gép azonosítója (01 + MAC-cím), lejárat és típus (Automatic).',
      P('R1', 'show ip dhcp binding'), 'undebug all, majd show ip dhcp binding'),
    L('R1', 'A nyomtató mindig ugyanazt a címet kapja (192.168.{NET}.5): készíts neki NYOMTATO nevű fix poolt', ['configure terminal', 'ip dhcp pool NYOMTATO', 'host ' + FIX + ' 255.255.255.0', 'client-identifier 0100.5056.a1b2.c5'],
      'A kézi kötés (manual binding) egy gépet egy címhez köt. A client-identifier: 01 (Ethernet) + a MAC-cím (00-50-56-A1-B2-C5), négyesével pontozva. Az átjárót és a DNS-t a LAN pooltól örökli.',
      { tipus: 'dhcp-fix', eszkoz: 'R1', ip: FIX, mac: MAC }, 'ip dhcp pool <név>, host <cím> <maszk>, client-identifier 0100.5056.a1b2.c5'),
    L('NYOMTATO', 'A nyomtató kérjen címet DHCP-vel', ['ipconfig /renew'],
      'A szerver az azonosítóról felismeri a nyomtatót, és a neki fenntartott címet adja.',
      KLFIX(), 'A NYOMTATO parancssorában: ipconfig /renew'),
    L('R1', 'Az internet felé R1 maga is DHCP-kliens: a WAN-interfész (g0/0/1) kérjen címet, és kapcsold be', ['interface g0/0/1', 'ip address dhcp', 'no shutdown'],
      'Otthoni és kisirodai routernél gyakori, hogy a szolgáltató DHCP-vel adja a külső címet. A router az átjáróból alapértelmezett útvonalat is készít (254-es távolsággal).',
      WAN('GigabitEthernet0/0/1'), 'interface g0/0/1, ip address dhcp, no shutdown'),
    L('R1', 'Nézd meg, milyen címet kapott R1 a WAN-oldalon', ['end', 'show ip interface brief'],
      'A Method oszlopban DHCP látszik: ezt a címet nem te írtad be.',
      P('R1', 'show ip interface brief'), 'show ip interface brief'),
    L('R1', 'Nézd meg a routing táblát: lett-e alapértelmezett útvonal?', ['show ip route'],
      'Az S* 0.0.0.0/0 [254/0] sor a DHCP-ből tanult alapértelmezett útvonal.',
      P('R1', 'show ip route'), 'show ip route'),
    L('R1', 'Próbáld ki: R1-ről pingeld meg a DNS-szervert (198.51.100.53)', ['ping ' + DNS],
      'A csomag az alapértelmezett útvonalon megy az ISP felé. Ha válaszol, a WAN-oldal működik.',
      P('R1', 'ping ' + DNS), 'ping <cím>'),
  ]);

  // ---------- MikroTik ----------
  var MT = [
    L('R1', 'Hozz létre címkészletet (pool-lan): 192.168.{NET}.100 – 192.168.{NET}.199', ['/ip pool add name=pool-lan ranges=192.168.{NET}.100-192.168.{NET}.199'],
      'A RouterOS-ben a kiosztható tartományt adod meg (nem a kizártat): ami nincs a poolban, azt a szerver nem osztja ki.',
      { tipus: 'mt-pool', eszkoz: 'R1', tartomany: '192.168.{NET}.100-192.168.{NET}.199' }, '/ip pool add name=… ranges=<első>-<utolsó>'),
    L('R1', 'Add meg a hálózat beállításait: átjáró 192.168.{NET}.1, DNS-szerver 198.51.100.53', ['/ip dhcp-server network add address=192.168.{NET}.0/24 gateway=192.168.{NET}.1 dns-server=' + DNS],
      'A „network” bejegyzés mondja meg, mit kapjon a gép a cím mellé: átjárót és DNS-szervert.',
      { tipus: 'mt-dhcp-halozat', eszkoz: 'R1', halozat: NET + '/24', atjaro: GW, dns: DNS }, '/ip dhcp-server network add address=<hálózat>/24 gateway=… dns-server=…'),
    L('R1', 'Indíts DHCP-szervert a LAN-porton (ether1) dhcp-lan néven, 8 órás bérleti idővel', ['/ip dhcp-server add name=dhcp-lan interface=ether1 address-pool=pool-lan lease-time=8h'],
      'A szerver köti össze az interfészt a címkészlettel. Ettől a pillanattól válaszol a gépek kéréseire.',
      { tipus: 'mt-dhcp-szerver', eszkoz: 'R1', interfesz: 'ether1', berlet: 28800 }, '/ip dhcp-server add name=… interface=ether1 address-pool=… lease-time=8h'),
    L('R1', 'Ellenőrizd a szervert', ['/ip dhcp-server print'],
      'Látszik a neve, az interfésze, a poolja és a bérleti idő. Ha X jelzőt látsz, le van tiltva.',
      P('R1', '/ip dhcp-server print'), '/ip dhcp-server print'),
    L('PC1', 'PC1 kérjen címet DHCP-vel, és figyeld a rajzot', ['ipconfig /renew'],
      'Négy lépés (DORA): Discover, Offer, Request, ACK. A lila pöttyök fölött látod a nevüket. A MikroTik a pool végéről kezdi a kiosztást.',
      KL('PC1'), 'A PC parancssorában: ipconfig /renew (vagy a „Cím kérése DHCP-vel” gomb).'),
  ].concat(PCLEP, [
    L('PC1', 'Nézd meg PC1 teljes beállítását', ['ipconfig /all'],
      'A DHCP Enabled: Yes sor mutatja, hogy a cím automatikus; látszik a szerver, a bérleti idő és a DNS.',
      P('PC1', 'ipconfig /all'), 'ipconfig /all'),
    L('R1', 'Nézd meg a kiosztott címeket', ['/ip dhcp-server lease print'],
      'A D jelző a dinamikus bérletet jelöli; a STATUS bound = a gép megkapta és használja.',
      P('R1', '/ip dhcp-server lease print'), '/ip dhcp-server lease print'),
    L('R1', 'A nyomtató mindig ugyanazt a címet kapja (192.168.{NET}.5): vegyél fel neki statikus bérletet', ['/ip dhcp-server lease add address=' + FIX + ' mac-address=00:50:56:A1:B2:C5 server=dhcp-lan'],
      'A statikus bérlet a MAC-címhez köti az IP-címet. A címnek nem kell a poolban lennie.',
      { tipus: 'mt-lease', eszkoz: 'R1', ip: FIX, mac: MAC }, '/ip dhcp-server lease add address=… mac-address=00:50:56:A1:B2:C5 server=dhcp-lan'),
    L('NYOMTATO', 'A nyomtató kérjen címet DHCP-vel', ['ipconfig /renew'],
      'A szerver a MAC-címről felismeri a nyomtatót, és a neki fenntartott címet adja.',
      KLFIX(), 'A NYOMTATO parancssorában: ipconfig /renew'),
    L('R1', 'Az internet felé R1 maga is DHCP-kliens: az ether2 kérjen címet', ['/ip dhcp-client add interface=ether2'],
      'A szolgáltató DHCP-vel adja a külső címet. Az add-default-route alapból yes, ezért alapértelmezett útvonal is lesz.',
      WAN('ether2'), '/ip dhcp-client add interface=ether2'),
    L('R1', 'Nézd meg a DHCP-kliens állapotát', ['/ip dhcp-client print'],
      'A STATUS bound, az ADDRESS oszlopban pedig a kapott cím látszik.',
      P('R1', '/ip dhcp-client print'), '/ip dhcp-client print'),
    L('R1', 'Nézd meg a routing táblát: lett-e alapértelmezett útvonal?', ['/ip route print'],
      'A 0.0.0.0/0 sor jelzői között a d (DHCP) mutatja, honnan jött.',
      P('R1', '/ip route print'), '/ip route print'),
    L('R1', 'Próbáld ki: R1-ről pingeld meg a DNS-szervert (198.51.100.53)', ['/ping ' + DNS + ' count=3'],
      'A csomag az alapértelmezett útvonalon megy az ISP felé.',
      P('R1', '/ping'), '/ping <cím> count=3'),
    L('R1', 'Nézd meg a naplóban a DHCP-eseményeket', ['/log print'],
      'A dhcp témájú sorok mutatják, melyik gép (MAC) milyen címet kapott. Hibakeresésnél ez az első hely.',
      P('R1', '/log print'), '/log print'),
  ]);

  var LEIRAS = [
    'A kis iroda hálózata (192.168.{NET}.0/24) R1 mögött van. A gépeken senki sem akar kézzel IP-címet állítgatni, ezért R1 legyen DHCP-szerver.',
    'A nyomtató (NYOMTATO, MAC-címe 00-50-56-A1-B2-C5) mindig a 192.168.{NET}.5 címet kapja. Az internet felé R1 a címét a szolgáltatótól (ISP) kéri DHCP-vel. R1 LAN-címe (192.168.{NET}.1) és az ISP már be van állítva.',
  ];

  function celok(mt) {
    var wanPort = mt ? 'ether2' : 'GigabitEthernet0/0/1';
    var szerver = mt ? [
      G({ tipus: 'mt-pool', eszkoz: 'R1', tartomany: '192.168.{NET}.100-192.168.{NET}.199' }, 'R1: címkészlet 192.168.{NET}.100 – .199'),
      G({ tipus: 'mt-dhcp-halozat', eszkoz: 'R1', halozat: NET + '/24', atjaro: GW, dns: DNS }, 'R1: a gépek átjárót és DNS-szervert is kapnak'),
      G({ tipus: 'mt-dhcp-szerver', eszkoz: 'R1', interfesz: 'ether1', berlet: 28800 }, 'R1: DHCP-szerver fut a LAN-porton, 8 órás bérleti idővel'),
      G({ tipus: 'mt-lease', eszkoz: 'R1', ip: FIX, mac: MAC }, 'R1: a nyomtató címe a MAC-címéhez van kötve'),
    ] : [
      G({ tipus: 'dhcp-kizart', eszkoz: 'R1', tol: GW, ig: '192.168.{NET}.{KIZ}' }, 'R1: a .1 – .{KIZ} címek ki vannak zárva'),
      G({ tipus: 'dhcp-pool', eszkoz: 'R1', halozat: NET, maszk: M, atjaro: GW, dns: DNS }, 'R1: a pool hálózata, átjárója és DNS-szervere jó'),
      G({ tipus: 'dhcp-pool', eszkoz: 'R1', halozat: NET, domain: 'lab.example.com', berlet: 28800 }, 'R1: tartománynév és 8 órás bérleti idő'),
      G({ tipus: 'dhcp-fix', eszkoz: 'R1', ip: FIX, mac: MAC }, 'R1: a nyomtató fix címe a kliensazonosítójához kötve'),
    ];
    return szerver.concat([
      G(KL('PC1'), 'PC1 DHCP-vel kapott címet, átjárót és DNS-t'),
      G(KL('PC2'), 'PC2 DHCP-vel kapott címet, átjárót és DNS-t'),
      G(KLFIX(), 'A nyomtató a 192.168.{NET}.5 címet kapta'),
      G(WAN(wanPort), 'R1 WAN-portja DHCP-vel kapott címet'),
      G(PING, 'PC1 eléri az átjáróját (ping 192.168.{NET}.1)'),
    ]);
  }

  var f = {
    azon: 'dhcp-1',
    tipus: 'DHCP',
    cim: 'DHCP-szerver a routeren (fix cím, router mint kliens)',
    szint: 'kezdő',
    dhcp: true,
    valtozok: VALTOZOK,
    cimterv: CIMTERV,
    magyarazat: [
      {
        cim: 'Mire jó a DHCP?',
        szoveg: [
          'A DHCP (Dynamic Host Configuration Protocol) automatikusan adja a gépeknek az IP-címet, a maszkot, az átjárót és a DNS-szervert. A szerver UDP 67-es, a kliens UDP 68-as portot használ.',
          'Kis hálózatban maga a router szokott a DHCP-szerver lenni, nagyobban külön szerver végzi ezt.',
        ],
      },
      {
        cim: 'A négy lépés (DORA)',
        szoveg: [[
          'Discover: a kliensnek még nincs címe, ezért 0.0.0.0-ról szórást küld (255.255.255.255): „van itt DHCP-szerver?”.',
          'Offer: a szerver felajánl egy szabad címet.',
          'Request: a kliens (még mindig szórással) kéri a felajánlott címet.',
          'ACK: a szerver jóváhagyja, a kliens beállítja a címet.',
        ]],
      },
      {
        cim: 'Parancsok összefoglalva',
        szoveg: [[
          'Cisco: `ip dhcp excluded-address`, `ip dhcp pool`, `network`, `default-router`, `dns-server`, `domain-name`, `lease`; ellenőrzés: `show ip dhcp binding`, `show ip dhcp pool`, `show ip dhcp server statistics`.',
          'MikroTik: `/ip pool`, `/ip dhcp-server`, `/ip dhcp-server network`, `/ip dhcp-server lease`, `/ip dhcp-client`; napló: `/log print`.',
          'PC: `ipconfig /all`, `ipconfig /release`, `ipconfig /renew`.',
        ]],
      },
      {
        cim: 'Gyakori hibák',
        szoveg: [[
          '169.254.x.x cím a gépen: nem válaszolt DHCP-szerver.',
          'A pool hálózata nem egyezik a router interfészének hálózatával: a szerver nem ad címet.',
          'Hiányzik az átjáró: a gép a saját hálózatát eléri, mást nem.',
          'Cisco Packet Tracerben a parancsok egy része (pl. a domain-name vagy a lease) nem érhető el; a valódi IOS-ben igen.',
        ]],
      },
    ],
  };
  var alap = valtozat(CISCO, {
    leiras: LEIRAS,
    topologia: topologia('GigabitEthernet0/0/0', 'GigabitEthernet0/0/1'),
    kiindulo: kiindulo({ portok: { 'GigabitEthernet0/0/0': { ip: GW, maszk: M } } }),
    celok: celok(false),
  });
  for (var k in alap) f[k] = alap[k];
  f.gyartok = {
    mikrotik: valtozat(MT, {
      leiras: LEIRAS,
      topologia: topologia('ether1', 'ether2'),
      kiindulo: kiindulo({ parancsok: ['/ip address add address=192.168.{NET}.1/24 interface=ether1'] }),
      celok: celok(true),
    }),
  };
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'dhcp-1'; })[0];
  var M = '255.255.255.0', DNS = '198.51.100.53', NET = '192.168.{NET}.0', GW = '192.168.{NET}.1', FIX = '192.168.{NET}.5';
  var MAC = '005056a1b2c5', MACK = '00:50:56:a1:b2:c5', SZERVER = '192.168.100.2';
  var POOL = 'set access address-assignment pool LAN family inet ';
  var RELAY = 'set forwarding-options dhcp-relay ';
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var p = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + p, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + p, miert: miert, be: be, kesz: kesz } };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  function KL(pc, atjaroNelkul) {
    var c = { tipus: 'dhcp-kliens', eszkoz: pc, halozat: NET, maszk: M, dns: DNS };
    if (!atjaroNelkul) c.atjaro = GW;
    return c;
  }
  var KLFIX = { tipus: 'dhcp-kliens', eszkoz: 'NYOMTATO', ip: FIX, atjaro: GW };
  function RENEW(pc, cel, miert, kesz) { return L(pc, cel, ['ipconfig /renew'], miert, kesz, 'A PC parancssorában: ipconfig /renew'); }
  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés megnézi a beállításokat és a gépek kapott címét.', kesz: { tipus: 'ellenorzes' } };
  function nev(p) { return p.replace('GigabitEthernet', 'ge-'); }
  function topo(sajat) {
    return { meret: f.topologia.meret, feliratok: f.topologia.feliratok,
      eszkozok: f.topologia.eszkozok.map(function (e) { return sajat.indexOf(e.nev) >= 0 ? Object.assign({}, e, { gyarto: 'juniper' }) : Object.assign({ gyarto: e.tipus === 'pc' ? undefined : 'cisco' }, e); }),
      kabelek: f.topologia.kabelek.map(function (k) {
        return [k[0], sajat.indexOf(k[0]) >= 0 ? nev(k[1]) : k[1], k[2], sajat.indexOf(k[2]) >= 0 ? nev(k[3]) : k[3]];
      }) };
  }
  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }
  function ip(p, c) { return 'set interfaces ' + p + ' unit 0 family inet address ' + c; }
  var COMMIT = { cim: 'Jelölt konfiguráció', szoveg: ['A `set` és `delete` sorok csak a jelölt konfigurációt írják, `commit` érvényesíti. Konfigurációs módból a `run show …` futtat lekérdezést.'] };

  function WAN() { return { tipus: 'dhcp-port', eszkoz: 'R1', port: 'ge-0/0/1', halozat: '203.0.113.0', maszk: '255.255.255.248' }; }
  var SZ = { tipus: 'dhcp-szerver', eszkoz: 'R1', port: 'ge-0/0/0' };
  var TART = { tipus: 'dhcp-tartomany', eszkoz: 'R1', halozat: NET, tol: '192.168.{NET}.100', ig: '192.168.{NET}.199' };
  var P1 = { tipus: 'dhcp-pool', eszkoz: 'R1', halozat: NET, maszk: M, atjaro: GW, dns: DNS };
  var P2 = { tipus: 'dhcp-pool', eszkoz: 'R1', halozat: NET, domain: 'lab.example.com', berlet: 28800 };
  var FIXC = { tipus: 'dhcp-fix', eszkoz: 'R1', ip: FIX, mac: MAC };
  var PING = { tipus: 'ping', honnan: 'PC1', ip: GW, vart: true, db: 2 };
  var lepesek = [
    L('R1', 'Hozz létre egy LAN nevű poolt a 192.168.{NET}.0/24 hálózathoz, .100 – .199 kiosztható tartománnyal', ['configure', POOL + 'network 192.168.{NET}.0/24', POOL + 'range IRODA low 192.168.{NET}.100', POOL + 'range IRODA high 192.168.{NET}.199', 'commit'],
      'Junosban a kiosztható tartományt adod meg (`range`): ami ezen kívül esik, azt a szerver nem osztja ki, ezért nem kell külön kizárni semmit.', TART, 'set access address-assignment pool LAN family inet network …, majd range <név> low … és high …'),
    L('R1', 'Add meg az átjárót (192.168.{NET}.1) és a DNS-szervert (198.51.100.53)', [POOL + 'dhcp-attributes router 192.168.{NET}.1', POOL + 'dhcp-attributes name-server ' + DNS, 'commit'],
      'A `dhcp-attributes` alatt van minden, amit a gép a cím mellé kap.', P1, 'family inet dhcp-attributes router … és name-server …'),
    L('R1', 'Állítsd a tartománynevet lab.example.com-ra, a bérleti időt 8 órára', [POOL + 'dhcp-attributes domain-name lab.example.com', POOL + 'dhcp-attributes maximum-lease-time 28800', 'commit'],
      'A bérleti idő másodpercben van megadva: 8 óra = 28800.', P2, 'dhcp-attributes domain-name … és maximum-lease-time <másodperc>'),
    L('R1', 'Kapcsold be a helyi DHCP-szervert a LAN-porton (ge-0/0/0.0)', ['set system services dhcp-local-server group LAN interface ge-0/0/0.0', 'commit'],
      'A pool önmagában kevés: meg kell mondani, melyik interfészen válaszoljon a router a kérésekre.', SZ, 'set system services dhcp-local-server group LAN interface …'),
    RENEW('PC1', 'PC1 kérjen címet DHCP-vel, és figyeld a rajzot', 'Négy lépés (DORA): Discover, Offer, Request, ACK. A pöttyök fölött látod a nevüket.', KL('PC1')),
    RENEW('PC2', 'PC2 is kérjen címet', 'PC2 a következő szabad címet kapja.', KL('PC2')),
    L('PC1', 'Nézd meg PC1 teljes beállítását', ['ipconfig /all'], 'Látszik a szerver címe, a bérleti idő és a DNS-szerver.', P('PC1', 'ipconfig /all'), 'ipconfig /all'),
    L('R1', 'Nézd meg a kiosztott címeket', ['run show dhcp server binding'], 'Minden sor egy kiosztott cím: a gép MAC-címe, a hátralévő idő és az interfész.', P('R1', 'show dhcp server binding'), 'run show dhcp server binding'),
    L('R1', 'A nyomtató mindig a 192.168.{NET}.5 címet kapja: vegyél fel neki NYOMTATO nevű host bejegyzést', [POOL + 'host NYOMTATO hardware-address ' + MACK, POOL + 'host NYOMTATO ip-address ' + FIX, 'commit'],
      'A `host` a MAC-címhez köt egy fix címet. A többi beállítást (átjáró, DNS) a pooltól kapja.', FIXC, 'family inet host <név> hardware-address … és ip-address …'),
    RENEW('NYOMTATO', 'A nyomtató kérjen címet DHCP-vel', 'A szerver a MAC-címről ismeri fel.', KLFIX),
    L('R1', 'Az internet felé R1 maga is DHCP-kliens: a ge-0/0/1 kérje a címét DHCP-vel', ['set interfaces ge-0/0/1 unit 0 family inet dhcp', 'commit'],
      'A `family inet dhcp` kapcsolja kliens módba az interfészt. Az átjáróból alapértelmezett útvonal is lesz.', WAN(), 'set interfaces ge-0/0/1 unit 0 family inet dhcp'),
    L('R1', 'Nézd meg, milyen címet kapott R1 a WAN-oldalon', ['run show dhcp client binding'], 'A BOUND állapot azt jelenti, hogy megkapta a címet.', P('R1', 'show dhcp client binding'), 'run show dhcp client binding'),
    L('R1', 'Nézd meg a routing táblát: lett-e alapértelmezett útvonal?', ['run show route'], 'A 0.0.0.0/0 sor [Access-internal/12]: a DHCP-ből tanult alapútvonal.', P('R1', 'show route'), 'run show route'),
    L('R1', 'Próbáld ki: R1-ről pingeld meg a DNS-szervert (198.51.100.53)', ['run ping ' + DNS + ' count 3'], 'Ha válaszol, a WAN-oldal működik.', P('R1', 'ping ' + DNS), 'run ping <cím> count 3'),
  ];
  f.gyartok.juniper = valtozat(lepesek, {
    leiras: f.leiras, topologia: topo(['R1']),
    kiindulo: Object.assign({}, f.kiindulo, { R1: { parancsok: [ip('ge-0/0/0', '192.168.{NET}.1/24')] } }),
    celok: [G(TART, 'R1: a pool a .100 – .199 tartományból oszt'), G(P1, 'R1: a gépek átjárót és DNS-szervert is kapnak'), G(P2, 'R1: tartománynév és 8 órás bérleti idő'),
      G(SZ, 'R1: a DHCP-szerver figyel a LAN-porton'), G(FIXC, 'R1: a nyomtató fix címe a MAC-címéhez kötve'),
      G(KL('PC1'), 'PC1 DHCP-vel kapott címet, átjárót és DNS-t'), G(KL('PC2'), 'PC2 DHCP-vel kapott címet, átjárót és DNS-t'), G(KLFIX, 'A nyomtató a 192.168.{NET}.5 címet kapta'),
      G(WAN(), 'R1 WAN-portja DHCP-vel kapott címet'), G(PING, 'PC1 eléri az átjáróját')],
    magyarazat: [f.magyarazat[0], f.magyarazat[1], { cim: 'DHCP Junosban', szoveg: [[
      'A címkészlet: `access address-assignment pool <név> family inet` (network, range, dhcp-attributes, host).',
      'A szerver bekapcsolása: `system services dhcp-local-server group <név> interface <ifl>`.',
      'Kliens: `interfaces <port> unit 0 family inet dhcp`.',
      'Ellenőrzés: `show dhcp server binding`, `show dhcp server statistics`, `show dhcp client binding`.']] }, COMMIT],
  });
}(typeof window !== 'undefined' ? window : globalThis));
