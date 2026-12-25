/*
 * Haloszim feladat: DHCP snooping (snoop-1) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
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
  var TRUST = { tipus: 'trust', eszkoz: SW, port: 'GigabitEthernet0/1', nem: FELH };
  var SERTES = { tipus: 'snoop-sertes', eszkoz: SW, port: 'FastEthernet0/3', ok: 'dhcp-rate-limit' };
  var KORLAT = { tipus: 'snoop-korlat', eszkoz: SW, portok: FELH, limit: 5 };
  var REC = { tipus: 'snoop-recovery', eszkoz: SW, ok: 'dhcp-rate-limit', idokoz: 60 };
  var ROSSZ = { tipus: 'dhcp-kliens', eszkoz: 'PC1', halozat: NET, maszk: M, atjaro: ATT };
  var HAMIS = { tipus: 'hamis-dhcp', eszkoz: 'TAMADO' };

  var ELEJE = [
    L('PC1', 'PC1 kérjen címet DHCP-vel: ez még a rendes állapot', ['ipconfig /renew'],
      'A címet R1 adja, az átjáró 192.168.{V}.1. Jegyezd meg, hogy később legyen mivel összehasonlítani.', KL('PC1'), 'ipconfig /renew'),
    L('TAMADO', 'A támadó gépén indíts hamis DHCP-szervert (ez a szimulátor saját parancsa)', ['hamis-dhcp be'],
      'Egy valódi hálózatban ez lehet egy rosszindulatú program, vagy egyszerűen egy otthonról behozott kis router. Aki tőle kap címet, annak az átjárója a támadó gépe lesz.', HAMIS, 'hamis-dhcp be'),
    L('PC1', 'PC1 kérjen újra címet, és nézd meg, ki lett az átjárója', ['ipconfig /renew'],
      'A DHCP-ben az első ajánlat nyer. Most a támadó volt a gyorsabb: PC1 átjárója 192.168.{V}.66, vagyis minden forgalma rajta menne át (man-in-the-middle).', ROSSZ, 'ipconfig /renew, majd nézd meg a Default Gateway sort.'),
  ];

  var CISCO = ELEJE.concat([
    L('SW1', 'Kapcsold be a DHCP snoopingot, és add meg a {V}. VLAN-t', ['enable', 'configure terminal', 'ip dhcp snooping', 'ip dhcp snooping vlan {V}'],
      'Mindkét parancs kell: az első globálisan kapcsolja be, a második megmondja, melyik VLAN-ban figyeljen. Mostantól minden port „nem megbízható”.',
      { tipus: 'snooping', eszkoz: SW, vlan: '{V}' }, 'ip dhcp snooping és ip dhcp snooping vlan <szám>'),
    L('SW1', 'A router felé néző port (Gi0/1) legyen megbízható', ['interface g0/1', 'ip dhcp snooping trust'],
      'Szerverüzenet (Offer, ACK) csak megbízható porton jöhet be. Ide van kötve az igazi DHCP-szerver, a többi porton csak kliensek lehetnek.', TRUST, 'interface g0/1, ip dhcp snooping trust'),
    L('PC1', 'PC1 kérjen újra címet. Meglepetés: most egyáltalán nem kap!', ['ipconfig /renew'],
      'A switch alapból beszúrja a kérésbe az Option 82-t (melyik portról jött). A Cisco router az ilyen kérést eldobja, ha nem relay küldte (giaddr = 0.0.0.0). Ez a leggyakoribb hiba snooping bekapcsolásakor!',
      { tipus: 'dhcp-sikertelen', eszkoz: 'PC1' }, 'ipconfig /renew – a 169.254.x.x cím azt jelenti: nem válaszolt szerver.'),
    L('SW1', 'Kapcsold ki az Option 82 beszúrását', ['exit', 'no ip dhcp snooping information option'],
      'Ha a DHCP-szerver maga a router, nincs szükség az Option 82-re. (A másik megoldás a routeren: ip dhcp relay information trust-all.)',
      { tipus: 'opt82', eszkoz: SW }, 'no ip dhcp snooping information option – globális konfigurációs módban.'),
    L('PC1', 'PC1 kérjen címet: most már csak az igazi szerver válaszolhat', ['ipconfig /renew'],
      'A hamis szerver most is ajánl, de a switch a Fa0/3 porton eldobja. PC1 átjárója újra 192.168.{V}.1.', KL('PC1'), 'ipconfig /renew'),
    L('SW1', 'Nézd meg a kötéstáblát', ['end', 'show ip dhcp snooping binding'],
      'A switch a sikeres kiosztásokból táblát épít: MAC, IP, VLAN, port. Erre épül majd a Dynamic ARP Inspection (következő feladat).',
      P(SW, 'show ip dhcp snooping binding'), 'show ip dhcp snooping binding'),
    L('SW1', 'Korlátozd a felhasználói portokon a DHCP-csomagokat 5/mp-re, és 60 mp után álljon helyre automatikusan a letiltott port',
      ['configure terminal', 'interface range fa0/1 - 4', 'ip dhcp snooping limit rate 5', 'exit', 'errdisable recovery cause dhcp-rate-limit', 'errdisable recovery interval 60'],
      'A DHCP starvation támadás rengeteg kitalált MAC-címmel kér címet, hogy elfogyjon a pool. Egy rendes gép néhány DHCP-csomagot küld, nem tucatnyit másodpercenként.',
      [KORLAT, REC], 'ip dhcp snooping limit rate 5 (interface range módban), errdisable recovery cause dhcp-rate-limit, errdisable recovery interval 60'),
    L('TAMADO', 'Indíts DHCP-árasztást a támadó gépről', ['dhcp-arasztas 30'],
      '30 Discover megy ki, mindegyik más kitalált MAC-címmel. A switch az 5/mp korlát átlépésekor letiltja a portot.', SERTES, 'dhcp-arasztas 30'),
    L('SW1', 'Nézd meg, melyik port tiltódott le', ['end', 'show interfaces status err-disabled'],
      'A Fa0/3 err-disabled, az ok: dhcp-rate-limit. 60 másodperc múlva magától visszakapcsol.', P(SW, 'show interfaces status err-disabled'), 'show interfaces status err-disabled'),
    L('SW1', 'Végül ellenőrizd a snooping beállításait', ['show ip dhcp snooping'],
      'Látod, mely VLAN-ban fut, hogy az Option 82 ki van kapcsolva, és portonként a megbízhatóságot és a korlátot.', P(SW, 'show ip dhcp snooping'), 'show ip dhcp snooping'),
  ]);

  var MTSNOOP = { tipus: 'mt-snooping', eszkoz: SW };
  var MTTRUST = { tipus: 'mt-trusted', eszkoz: SW, port: 'ether24', nem: ['ether2', 'ether3', 'ether4', 'ether5'] };
  var MT = ELEJE.concat([
    L('SW1', 'Kapcsold be a DHCP snoopingot a bridge-en', ['/interface bridge set bridge dhcp-snooping=yes'],
      'RouterOS-ben ez a bridge tulajdonsága. Mostantól minden port „untrusted”, amíg mást nem mondasz.', MTSNOOP, '/interface bridge set bridge dhcp-snooping=yes'),
    L('PC1', 'PC1 kérjen címet. Most egyáltalán nem kap!', ['ipconfig /renew'],
      'Még egyetlen port sem megbízható, ezért a kérést a switch senki felé nem viheti tovább.', { tipus: 'dhcp-sikertelen', eszkoz: 'PC1' }, 'ipconfig /renew'),
    L('SW1', 'A router felé néző port (ether24) legyen trusted', ['/interface bridge port set [find interface=ether24] trusted=yes'],
      'Csak azon a porton lehet DHCP-szerver, ahová tényleg az igazit kötötted.', MTTRUST, '/interface bridge port set [find interface=ether24] trusted=yes'),
    L('PC1', 'PC1 kérjen címet: most csak az igazi szerver válaszolhat', ['ipconfig /renew'],
      'A hamis szerverhez a kérés el sem jut, és ha válaszolna is, az ether4 porton a switch eldobná.', KL('PC1'), 'ipconfig /renew'),
    L('SW1', 'Nézd meg a portok trusted beállítását', ['/interface bridge port print detail'],
      'Csak az ether24-nél van trusted=yes.', P(SW, '/interface bridge port print'), '/interface bridge port print detail'),
    L('R1', 'Nézd meg a routeren, kinek adott címet', ['/ip dhcp-server lease print'],
      'A STATUS bound sor mutatja, hogy PC1 tényleg R1-től kapta a címét.', P('R1', '/ip dhcp-server lease print'), '/ip dhcp-server lease print'),
  ]);

  var LEIRAS = [
    'Az irodában valaki egy saját DHCP-szervert futtat (TAMADO gép, SW1 Fa0/3), így a gépek rossz átjárót kaphatnak. Védd meg a hálózatot DHCP snoopinggal a {V}. VLAN-ban.',
    'Utána védekezz a DHCP starvation (címkészlet-kimerítés) ellen is csomagkorláttal. R1, a VLAN és a címek már be vannak állítva.',
  ];
  var LEIRAS_MT = [
    'Az irodában valaki egy saját DHCP-szervert futtat (TAMADO gép, SW1 ether4), így a gépek rossz átjárót kaphatnak. Védd meg a hálózatot a bridge DHCP snooping funkciójával.',
    'R1 (átjáró és DHCP-szerver) már be van állítva.',
  ];
  var KIND_CISCO = kiindulo({ parancsok: R1CISCO }, { parancsok: SWVLAN }, true);
  var KIND_MT = kiindulo({ parancsok: R1MT }, null, true);
  var CELOK_CISCO = [
    G({ tipus: 'snooping', eszkoz: SW, vlan: '{V}' }, 'SW1: DHCP snooping fut a {V}. VLAN-ban'),
    G(TRUST, 'SW1: csak a router felé néző port megbízható'),
    G({ tipus: 'opt82', eszkoz: SW }, 'SW1: nem szúr be Option 82-t'),
    G(KORLAT, 'SW1: 5 csomag/mp korlát a felhasználói portokon'),
    G(REC, 'SW1: automatikus helyreállítás 60 mp után'),
    G(HAMIS, 'A hamis szerver még fut (így próba is a védelem)'),
    G(KL('PC1'), 'PC1 az igazi szervertől kapott címet'),
    G(PING('PC1'), 'PC1 eléri az átjárót'),
  ];
  var CELOK_MT = [
    G(MTSNOOP, 'SW1: a bridge-en DHCP snooping fut'),
    G(MTTRUST, 'SW1: csak az ether24 trusted'),
    G(HAMIS, 'A hamis szerver még fut (így próba is a védelem)'),
    G(KL('PC1'), 'PC1 az igazi szervertől kapott címet'),
    G(PING('PC1'), 'PC1 eléri az átjárót'),
  ];

  var f = {
    azon: 'snoop-1', tipus: 'DHCP snooping és DAI', cim: 'DHCP snooping: hamis DHCP-szerver ellen', szint: 'középhaladó', dhcp: true, valtozok: VALTOZOK,
    magyarazat: [
      { cim: 'Mi a baj a DHCP-vel?', szoveg: ['A DHCP-kliens nem tudja ellenőrizni, ki válaszol neki: az első ajánlatot elfogadja. Egy hamis (rogue) szerver így saját magát adhatja meg átjárónak vagy DNS-nek.'] },
      { cim: 'DHCP snooping', szoveg: [[
        'Megbízható (trusted) port: innen jöhet szerverüzenet (Offer, ACK). Ez a router, a szerver vagy az uplink felé néz.',
        'Nem megbízható (untrusted) port: a felhasználói portok; innen csak kliensüzenet jöhet. Alapból minden port ilyen.',
        'A switch a sikeres kiosztásokból kötéstáblát épít (MAC – IP – VLAN – port).',
      ]] },
      { cim: 'Option 82 és csomagkorlát', szoveg: [[
        'Cisco switch alapból beszúrja az Option 82-t. Ha a szerver egy Cisco router, az ilyen kérést eldobja: `no ip dhcp snooping information option` (vagy a routeren `ip dhcp relay information trust-all`).',
        '`ip dhcp snooping limit rate N`: ha több DHCP-csomag jön egy porton másodpercenként, a port err-disabled lesz (starvation ellen).',
        'MikroTik (RouterOS 7): `/interface bridge set bridge dhcp-snooping=yes`, portonként `trusted=yes`. Az Option 82 kapcsoló a 7.23-as verziótól nincs meg.',
      ]] },
    ],
  };

  var alap = valtozat(CISCO, { leiras: LEIRAS, cimterv: cimterv(false), topologia: topologia(false), kiindulo: KIND_CISCO, celok: CELOK_CISCO });
  for (var k in alap) f[k] = alap[k];
  f.gyartok = { mikrotik: valtozat(MT, { leiras: LEIRAS_MT, cimterv: cimterv(true), topologia: topologia(true), kiindulo: KIND_MT, celok: CELOK_MT }) };
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);
