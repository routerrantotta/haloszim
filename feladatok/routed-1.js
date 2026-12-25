/*
 * Haloszim feladat: Routolt port (routed port) két többrétegű switch között, statikus útvonalakkal (routed-1)
 *
 * Két L3 switch (Cisco: Catalyst 3560 jellegű; MikroTik: CRS) között a kapcsolat nem trunk, hanem routolt
 * port: a switchport-szerep megszűnik, a port IP-címet kap, és a két switch routerként beszélget egymással –
 * a két LAN közötti forgalmat statikus útvonalak viszik át.
 *
 * A mezők leírása: feladatok/vlan-1.js és feladatok/bgp-1.js; a céltípusok: src/feladat/ellenorzo.js
 *   routed-port – { eszkoz, port, ip, hossz }: a port nem kapcsolóport, saját IP-címe van, működik
 *   ip-routing  – { eszkoz }: a switch routol (Ciscón az „ip routing”)
 */
(function (g) {
  var PC_CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{L1}.10/24', atjaro: '192.168.{L1}.1', hova: 'MLS1 LAN-ja' },
    { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.{L2}.10/24', atjaro: '192.168.{L2}.1', hova: 'MLS2 LAN-ja' },
  ];

  function topologia(portok, modell) {
    var s1 = { nev: 'MLS1', tipus: 'switch', x: 30, y: 70 };
    var s2 = { nev: 'MLS2', tipus: 'switch', x: 430, y: 70 };
    if (modell) {
      s1.modell = modell;
      s2.modell = modell;
    }
    return {
      meret: { szel: 800, mag: 420 },
      eszkozok: [s1, s2, { nev: 'PC1', tipus: 'pc', x: 130, y: 240 }, { nev: 'PC2', tipus: 'pc', x: 530, y: 240 }],
      kabelek: [
        ['MLS1', portok.pc, 'PC1', 'FastEthernet0'],
        ['MLS2', portok.pc, 'PC2', 'FastEthernet0'],
        ['MLS1', portok.link, 'MLS2', portok.link],
      ],
      feliratok: [
        { x: 386, y: 28, szoveg: '10.0.0.0/30 – routolt portok', halvany: true },
        { x: 170, y: 385, szoveg: 'LAN1 – 192.168.{L1}.0/24', halvany: true },
        { x: 570, y: 385, szoveg: 'LAN2 – 192.168.{L2}.0/24', halvany: true },
      ],
    };
  }

  function celok(portok, ciscoE) {
    var c = [];
    c.push({ tipus: 'routed-port', eszkoz: 'MLS1', port: portok.link, ip: '10.0.0.1', hossz: 30,
      szoveg: 'MLS1 ' + portok.link + ': routolt port, 10.0.0.1 /30' });
    c.push({ tipus: 'routed-port', eszkoz: 'MLS2', port: portok.link, ip: '10.0.0.2', hossz: 30,
      szoveg: 'MLS2 ' + portok.link + ': routolt port, 10.0.0.2 /30' });
    if (ciscoE) {
      c.push({ tipus: 'ip-routing', eszkoz: 'MLS1', szoveg: 'MLS1 routol (ip routing)' });
      c.push({ tipus: 'ip-routing', eszkoz: 'MLS2', szoveg: 'MLS2 routol (ip routing)' });
    }
    c.push({ tipus: 'utvonal', eszkoz: 'MLS1', halozat: '192.168.{L2}.0/24', kod: 'S', kovetkezo: '10.0.0.2',
      szoveg: 'MLS1 routing táblájában a LAN2 statikus útvonalként (S), MLS2 felé' });
    c.push({ tipus: 'utvonal', eszkoz: 'MLS2', halozat: '192.168.{L1}.0/24', kod: 'S', kovetkezo: '10.0.0.1',
      szoveg: 'MLS2 routing táblájában a LAN1 statikus útvonalként (S), MLS1 felé' });
    c.push({ tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{L1}.10', maszk: '255.255.255.0', atjaro: '192.168.{L1}.1',
      szoveg: 'PC1: 192.168.{L1}.10 /24, átjáró 192.168.{L1}.1' });
    c.push({ tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{L2}.10', maszk: '255.255.255.0', atjaro: '192.168.{L2}.1',
      szoveg: 'PC2: 192.168.{L2}.10 /24, átjáró 192.168.{L2}.1' });
    c.push({ tipus: 'ping', honnan: 'PC1', ip: '192.168.{L2}.10', vart: true, db: 3, szoveg: 'Ping PC1 → PC2 megy, többször egymás után is' });
    c.push({ tipus: 'ping', honnan: 'PC2', ip: '192.168.{L1}.10', vart: true, szoveg: 'Ping PC2 → PC1 megy' });
    c.push({
      tipus: 'szoras', honnan: 'PC1', elerje: [], neErje: ['PC2'], ellenproba: true,
      szoveg: 'Ellenpróba: a routolt port elválasztja a szórási tartományokat – PC1 szórása nem jut át PC2-höz',
    });
    return c;
  }

  var VALTOZOK = {
    L1: { tipus: 'szam', alap: 10, min: 10, max: 250 },
    L2: { tipus: 'szam', alap: 20, min: 10, max: 250, kulonbozik: ['L1'] },
  };

  var CISCO = { pc: 'FastEthernet0/1', link: 'FastEthernet0/24' };
  var MT = { pc: 'ether1', link: 'ether24' };

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'routed-1',
    tipus: 'Statikus routing',
    cim: 'Routolt port két többrétegű switch között',
    szint: 'közepes',
    valtozok: VALTOZOK,
    leiras: [
      'Két épületben egy-egy többrétegű (L3) switch van: MLS1 (LAN1: 192.168.{L1}.0/24) és MLS2 (LAN2: 192.168.{L2}.0/24). '
        + 'A két switch között egyetlen kábel fut. A LAN-ok már készen vannak a switcheken (VLAN, gépek felé néző port, átjáró-cím).',
      'A feladat: a két switch közötti kapcsolat ne trunk legyen (nem VLAN-okat visz át), hanem routolt port: a port kapcsolóport-szerepét '
        + 'megszüntetve saját IP-címet kap (10.0.0.0/30 hálózat: MLS1 10.0.0.1, MLS2 10.0.0.2). A két LAN egymás hálózatát statikus útvonallal ismeri meg.',
      'A végén PC1 és PC2 érje el egymást a két switchen át – és a két LAN szórási tartománya maradjon külön.',
    ],
    lepesek: [
      {
        cel: 'Az MLS1 és az MLS2 közötti port (Fa0/24) mindkét oldalon legyen routolt port: ne kapcsolóport, hanem saját IP-címe legyen '
          + '(MLS1: 10.0.0.1/30, MLS2: 10.0.0.2/30), és működjön.',
        parancsok: 'Mindkét switchen: `interface fa0/24`, `no switchport`, `ip address 10.0.0.1 255.255.255.252` (MLS2-n 10.0.0.2), `no shutdown`',
        tippek: [
          'A kapcsolóportot a `no switchport` teszi routolt porttá; utána kaphat IP-címet, mint egy router portja.',
          'A /30-as maszk: 255.255.255.252 – két használható cím van benne, pont elég a két switchnek.',
        ],
      },
      {
        cel: 'Mindkét switch routoljon: kapcsold be az IP-routolást.',
        parancsok: 'Mindkét switchen, globális konfigurációs módban: `ip routing`',
        tippek: [
          'A többrétegű switch gyárilag csak kapcsol. Amíg nem routol, a routolt port sem visz át forgalmat a két LAN között.',
        ],
      },
      {
        cel: 'Tanítsd meg mindkét switchnek a másik LAN-t: statikus útvonal a túloldali hálózathoz, a szomszéd switch routolt portjának címére mutatva.',
        parancsok: 'MLS1-en: `ip route 192.168.{L2}.0 255.255.255.0 10.0.0.2`; MLS2-n: `ip route 192.168.{L1}.0 255.255.255.0 10.0.0.1`',
        tippek: [
          'A statikus útvonal három adatból áll: a célhálózat, a maszkja, és a következő ugrás (a szomszéd címe).',
          'A következő ugrás a szomszéd routolt portjának címe – nem a saját címed.',
        ],
      },
      {
        cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet, maszkot és az átjárót (a saját switchük LAN-oldali címe).',
        parancsok: 'Kattints a PC-re, írd be az IP-címet, a maszkot és az átjárót, majd Mentés.',
        tippek: ['A PC-k beállítása nem parancssorból megy: kattints a rajzon a gépre.'],
      },
      {
        cel: 'Győződj meg róla, hogy a két gép eléri egymást, és nézd meg a switchek routing tábláját.',
        parancsok: 'MLS1-en: `ping 10.0.0.2`, `show ip route`, `show ip interface brief`; PC1-en: `ping 192.168.{L2}.10`. Végül: Ellenőrzés.',
        tippek: [
          'Először a szomszéd switchet pingeld meg (10.0.0.x): ha az megy, a routolt port rendben van.',
          'Az S betűs sor a statikus útvonal; ha hiányzik, a következő ugrás nem érhető el.',
        ],
      },
    ],
    cimterv: PC_CIMTERV.concat([
      { eszkoz: 'MLS1', interfesz: 'Fa0/24', ip: '10.0.0.1/30', hova: 'MLS2 (routolt port)' },
      { eszkoz: 'MLS2', interfesz: 'Fa0/24', ip: '10.0.0.2/30', hova: 'MLS1 (routolt port)' },
    ]),
    topologia: topologia(CISCO, '3560'),
    // A LAN-ok készen vannak: VLAN, access port, SVI (az átjáró). A routolás („ip routing”) nincs bekapcsolva.
    kiindulo: {
      MLS1: {
        vlanok: { '{L1}': 'LAN1' },
        portok: { 'FastEthernet0/1': { mod: 'access', accessVlan: '{L1}' } },
        svik: { '{L1}': { ip: '192.168.{L1}.1', maszk: '255.255.255.0', be: true } },
      },
      MLS2: {
        vlanok: { '{L2}': 'LAN2' },
        portok: { 'FastEthernet0/1': { mod: 'access', accessVlan: '{L2}' } },
        svik: { '{L2}': { ip: '192.168.{L2}.1', maszk: '255.255.255.0', be: true } },
      },
    },
    celok: celok(CISCO, true),
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'MLS1',
        szoveg: 'Kezdjük az MLS1-gyel: kattints rá a rajzon (vagy fent az MLS1 fülre).',
        miert: 'A két switch között egy kábel van. Eddig egy ilyen kapcsolatot trunknak állítottunk be; most routolt port lesz belőle: '
          + 'a két switch routerként beszélget egymással, a két LAN pedig külön IP-hálózat marad.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'MLS1' },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Nézd meg a kiinduló állapotot: `enable`, majd `show ip interface brief`.',
        miert: 'A LAN már készen van: a Vlan{L1} (az SVI) up/up, 192.168.{L1}.1 címmel. A Fa0/24 még nem routolt port, nincs címe (unassigned).',
        be: ['enable', 'show ip interface brief'],
        kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['show', 'ip', 'interface', 'brief'] },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Lépj a két switch közötti portra: `configure terminal`, `interface fa0/24`.',
        miert: 'A Fa0/24 köti össze a két switchet. Ennek a portnak a szerepét fogjuk megváltoztatni.',
        be: ['configure terminal', 'interface fa0/24'],
        kesz: { tipus: 'mod', eszkoz: 'MLS1', mod: 'konfig-if', port: 'FastEthernet0/24' },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Tedd routolt porttá: `no switchport`.',
        miert: 'Gyárilag minden port kapcsolóport (switchport): VLAN-hoz tartozik, MAC-címeket tanul, IP-címe nem lehet. A `no switchport` '
          + 'kikapcsolja ezt: a port „router-porttá” válik, ahol az IP-cím közvetlenül a porton van, VLAN nélkül. A prompt marad `(config-if)#`, de itt már van `ip address`.',
        be: ['no switchport'],
        kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['no', 'switchport'] },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Adj neki címet: `ip address 10.0.0.1 255.255.255.252`, majd `no shutdown`.',
        miert: 'A 10.0.0.0/30 hálózatban két használható cím van: .1 az MLS1-é, .2 az MLS2-é. Ez a link saját IP-hálózata – nem tartozik egyik LAN-hoz sem.',
        be: ['ip address 10.0.0.1 255.255.255.252', 'no shutdown'],
        kesz: { tipus: 'routed-port', eszkoz: 'MLS1', port: 'FastEthernet0/24', ip: '10.0.0.1', hossz: 30 },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Kapcsold be a routolást: `ip routing`.',
        miert: 'A többrétegű switch gyárilag csak kapcsol. Az `ip routing` teszi routerré is. (Globális parancs: az interfész-módból is kiadható.)',
        be: ['ip routing'],
        kesz: { tipus: 'ip-routing', eszkoz: 'MLS1' },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'A túloldali LAN: `ip route 192.168.{L2}.0 255.255.255.0 10.0.0.2`.',
        miert: 'Az MLS1 csak a saját hálózatait ismeri. Ez a sor azt mondja: „a 192.168.{L2}.0/24 felé küldd a csomagot a 10.0.0.2 címre” – '
          + 'a következő ugrás az MLS2 routolt portja.',
        be: ['ip route 192.168.{L2}.0 255.255.255.0 10.0.0.2'],
        kesz: { tipus: 'utvonal', eszkoz: 'MLS1', halozat: '192.168.{L2}.0/24', kod: 'S', kovetkezo: '10.0.0.2' },
      },
      {
        hol: 'eszkoz', eszkoz: 'MLS2',
        szoveg: 'Most az MLS2 következik: kattints rá.',
        miert: 'A routolt portot mindkét oldalon be kell állítani: a másik végén is routolt portnak kell lennie.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'MLS2' },
      },
      {
        hol: 'terminal', eszkoz: 'MLS2',
        szoveg: 'Ugyanaz, mint az MLS1-en – most röviden: `en`, `conf t`, `int fa0/24`, `no switchport`, `ip address 10.0.0.2 255.255.255.252`, `no shut`.',
        miert: 'A cím a /30 hálózat másik használható címe: 10.0.0.2.',
        be: ['en', 'conf t', 'int fa0/24', 'no switchport', 'ip address 10.0.0.2 255.255.255.252', 'no shut'],
        kesz: { tipus: 'routed-port', eszkoz: 'MLS2', port: 'FastEthernet0/24', ip: '10.0.0.2', hossz: 30 },
      },
      {
        hol: 'terminal', eszkoz: 'MLS2',
        szoveg: 'Routolás és útvonal: `ip routing`, majd `ip route 192.168.{L1}.0 255.255.255.0 10.0.0.1`.',
        miert: 'Az útvonalnak mindkét irányban kell: a csomagnak oda is el kell jutnia, és a válasznak vissza is. Az MLS2 a LAN1-hez az MLS1 címére (10.0.0.1) küld.',
        be: ['ip routing', 'ip route 192.168.{L1}.0 255.255.255.0 10.0.0.1'],
        kesz: [
          { tipus: 'ip-routing', eszkoz: 'MLS2' },
          { tipus: 'utvonal', eszkoz: 'MLS2', halozat: '192.168.{L1}.0/24', kod: 'S', kovetkezo: '10.0.0.1' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'MLS2',
        szoveg: 'Próbáld ki a szomszédot: `end`, majd `ping 10.0.0.1`.',
        miert: 'A routolt port két vége egy közös /30 hálózat: a szomszéd switch címét közvetlenül elérjük. Az első ping elveszhet az ARP miatt.',
        be: ['end', 'ping 10.0.0.1'],
        kesz: { tipus: 'parancs', eszkoz: 'MLS2', szavak: ['ping', '10.0.0.1'] },
      },
      {
        hol: 'pc', eszkoz: 'PC1',
        szoveg: 'IP-cím: 192.168.{L1}.10, maszk: 255.255.255.0, átjáró: 192.168.{L1}.1, majd Mentés.',
        miert: 'Az átjáró a saját switch LAN-oldali SVI-címe.',
        kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{L1}.10', maszk: '255.255.255.0', atjaro: '192.168.{L1}.1' },
      },
      {
        hol: 'pc', eszkoz: 'PC2',
        szoveg: 'PC2: IP-cím 192.168.{L2}.10, maszk 255.255.255.0, átjáró 192.168.{L2}.1, majd Mentés.',
        miert: 'A másik LAN gépe a saját átjáróját használja.',
        kesz: { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{L2}.10', maszk: '255.255.255.0', atjaro: '192.168.{L2}.1' },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{L2}.10` (ez PC2), és figyeld a rajzot!',
        miert: 'A csomag útja: PC1 → MLS1 (SVI) → routolt port → MLS2 → SVI → PC2. A routolt porton nincs VLAN-címke: sima IP-csomag megy át, '
          + 'a switch MAC-címei között. Az első ping elveszhet az ARP miatt.',
        be: ['ping 192.168.{L2}.10'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{L2}.10'] },
      },
      {
        hol: 'terminal', eszkoz: 'MLS1',
        szoveg: 'Nézd meg az MLS1 routing tábláját: `show ip route`.',
        miert: 'C és L sorok a saját hálózatokhoz (a Vlan{L1} és a Fa0/24), és egy S sor: a LAN2 statikus útvonal, a 10.0.0.2 felé.',
        be: ['end', 'show ip route'],
        kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['show', 'ip', 'route'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész a hálózat! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés valódi pingekkel nézi meg, hogy a két gép eléri egymást – az ellenpróba pedig azt, hogy a routolt port elválasztja a két szórási tartományt.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    magyarazat: [
      {
        cim: 'Mi a routolt port (routed port)?',
        szoveg: [
          'A többrétegű switch portjai gyárilag kapcsolóportok (switchport): egy VLAN-hoz tartoznak, MAC-címeket tanulnak, és nincs IP-címük. '
            + 'A `no switchport` ezt megszünteti: a port úgy viselkedik, mint egy router portja, saját IP-címmel, VLAN nélkül. Az ilyen port '
            + 'routolt port (routed port).',
          'A routolt portnak nincs köze a VLAN-okhoz: nem tartozik VLAN-hoz, nem visz címkét, és a szórások sem jutnak át rajta. Ezért '
            + 'a két switch két külön szórási tartományban marad.',
        ],
      },
      {
        cim: 'Routolt port, SVI vagy trunk?',
        szoveg: [[
          'Trunk: a két switch közötti kábel több VLAN-t visz át. A VLAN-ok mindkét switchen ugyanazok (egy közös L2 tartomány) – a routolás máshol, egy routeren vagy SVI-n történik.',
          'SVI: a VLAN átjárója a switchen belül. Több VLAN-nál, egy switchen belüli routoláshoz.',
          'Routolt port: két L3 eszköz közötti pont-pont kapcsolat, saját IP-hálózattal (itt /30). Nem kell hozzá VLAN, a hiba nem terjed át a két oldal között (nincs közös szórási tartomány, nincs közös STP).',
        ]],
      },
      {
        cim: 'Miért kell az „ip routing” és a statikus útvonal?',
        szoveg: [
          'Az `ip routing` nélkül a switch nem továbbít IP-csomagot egyik interfészről a másikra: a routolt port sem használható a LAN-ok között. '
            + 'Ezt a hibát könnyű elfelejteni.',
          'A switch csak a közvetlenül kapcsolt hálózatokat (C) ismeri. A túloldali LAN-t egy statikus útvonal (S) tanítja meg: '
            + 'célhálózat + maszk + következő ugrás. Kétirányú útvonal kell: oda is, vissza is.',
        ],
      },
      {
        cim: 'Mi történik, ha a másik oldal nem routolt port?',
        szoveg: [
          'Ha az egyik oldalon `no switchport` van, a másikon marad a kapcsolóport, a két oldal nem találkozik: a routolt port IP-csomagot küld (VLAN-címke nélkül), '
            + 'a kapcsolóport pedig VLAN-hoz tartozó keretet vár. Ping a szomszéd címére nem megy. Ellenőrzés: `show interfaces fa0/24 switchport` ("Switchport: Disabled" a routolt porton), '
            + '`show ip interface brief`.',
        ],
      },
      {
        cim: 'MikroTik: a routolt port megfelelője',
        szoveg: [
          'A MikroTik switchen a portok a bridge-ben vannak (a bridge a „szoftveres switch”). A routolt port egy olyan port, amit '
            + 'kivettünk a bridge-ből: `/interface bridge port remove [find interface=ether24]`. Ezután az IP-cím közvetlenül az '
            + 'ether24 interfészre kerül (`/ip address add address=10.0.0.1/30 interface=ether24`).',
          'Routolni a RouterOS alapból tud: nincs „ip routing” parancs. A statikus útvonal: `/ip route add dst-address=… gateway=…`. '
            + 'A bridge IP-címe (itt a LAN átjárója) a Cisco SVI megfelelője az 1-es VLAN-ban.',
        ],
      },
      {
        cim: 'Próbáld ki!',
        szoveg: [[
          'Ciscón: `show interfaces fa0/24 switchport` – routolt porton Disabled. `interface fa0/24` + `switchport` – visszaállítja kapcsolóporttá (a cím törlődik).',
          'Ciscón: `show ip route` – az S sor a statikus útvonal. `no ip route …` – törli; utána a ping elbukik.',
          'MikroTiken: `/ip route print` – az „As” az aktív statikus útvonal; `/ip route disable [find dst-address=…]` – letiltja; `/ip route enable …`.',
          'Mindkét gyártón: ki-be kapcsold a routolt portot (`shutdown` / `/interface disable ether24`) és figyeld a routing táblát.',
        ]],
      },
    ],
    gyartok: {
      juniper: {
        leiras: [
          'Két épületben egy-egy Juniper EX switch van: MLS1 (LAN1: 192.168.{L1}.0/24) és MLS2 (LAN2: 192.168.{L2}.0/24). A két switch között egyetlen kábel fut. A LAN-ok már készen vannak (VLAN, gépek felé néző port, irb átjáró).',
          'A feladat: a két switch közötti kapcsolat legyen routolt port, saját IP-címmel (10.0.0.0/30: MLS1 10.0.0.1, MLS2 10.0.0.2). A két LAN egymás hálózatát statikus útvonallal ismeri meg.',
          'A végén PC1 és PC2 érje el egymást – és a két LAN szórási tartománya maradjon külön.',
        ],
        lepesek: [
          {
            cel: 'A ge-0/0/23 port mindkét oldalon legyen routolt port a megfelelő címmel (10.0.0.1/30 és 10.0.0.2/30).',
            parancsok: 'MLS1: `set interfaces ge-0/0/23 unit 0 family inet address 10.0.0.1/30`, `commit`; MLS2: `set interfaces ge-0/0/23 unit 0 family inet address 10.0.0.2/30`, `commit`',
            tippek: [
              'Junoson a port attól routolt, hogy `family inet` címet kap (nem `family ethernet-switching`-et).',
              'A két családot nem lehet egyszerre beállítani ugyanazon az egységen.',
            ],
          },
          {
            cel: 'Tanítsd meg mindkét switchnek a másik LAN-t statikus útvonallal.',
            parancsok: 'MLS1: `set routing-options static route 192.168.{L2}.0/24 next-hop 10.0.0.2`; MLS2: `set routing-options static route 192.168.{L1}.0/24 next-hop 10.0.0.1` (mindkettőn `commit`)',
            tippek: ['A statikus útvonal a `routing-options` alatt van.', 'A next-hop a szomszéd routolt portjának címe, nem a sajátod.'],
          },
          {
            cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet, maszkot és átjárót.',
            parancsok: 'Kattints a PC-re, írd be az adatokat, majd Mentés.',
            tippek: ['Az átjáró a saját switch irb címe (.1).'],
          },
          {
            cel: 'Győződj meg róla, hogy a két gép eléri egymást, és nézd meg a routing táblát.',
            parancsok: 'MLS1: `ping 10.0.0.2`, `show route`, `show interfaces terse`; PC1: `ping 192.168.{L2}.10`. Végül: Ellenőrzés.',
            tippek: ['Először a szomszéd switchet pingeld meg.', 'A „Static/5” sor a statikus útvonal.'],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz',
            eszkoz: 'MLS1',
            szoveg: 'Kezdjük az MLS1-gyel: kattints rá.',
            miert: 'A két switch között egy kábel van. Most routolt port lesz belőle: a két switch routerként beszélget.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'MLS1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'Az MLS1 routolt portja: `configure`, `set interfaces ge-0/0/23 unit 0 family inet address 10.0.0.1/30`, `commit and-quit`.',
            miert: 'A `family inet` cím teszi a portot routolttá (Ciscón `no switchport` + `ip address`).',
            be: ['configure', 'set interfaces ge-0/0/23 unit 0 family inet address 10.0.0.1/30', 'commit and-quit'],
            kesz: { tipus: 'routed-port', eszkoz: 'MLS1', port: 'ge-0/0/23', ip: '10.0.0.1', hossz: 30 },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS2',
            szoveg: 'Az MLS2 routolt portja: `configure`, `set interfaces ge-0/0/23 unit 0 family inet address 10.0.0.2/30`, `commit and-quit`.',
            miert: 'A /30-as hálózatban két cím használható, pont elég a két switchnek.',
            be: ['configure', 'set interfaces ge-0/0/23 unit 0 family inet address 10.0.0.2/30', 'commit and-quit'],
            kesz: { tipus: 'routed-port', eszkoz: 'MLS2', port: 'ge-0/0/23', ip: '10.0.0.2', hossz: 30 },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'Statikus útvonal az MLS1-en: `configure`, `set routing-options static route 192.168.{L2}.0/24 next-hop 10.0.0.2`, `commit and-quit`.',
            miert: 'A switch csak a közvetlenül kapcsolt hálózatokat ismeri; a túloldali LAN-t meg kell tanítani.',
            be: ['configure', 'set routing-options static route 192.168.{L2}.0/24 next-hop 10.0.0.2', 'commit and-quit'],
            kesz: { tipus: 'utvonal', eszkoz: 'MLS1', halozat: '192.168.{L2}.0/24', kod: 'S', kovetkezo: '10.0.0.2' },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS2',
            szoveg: 'És vissza, az MLS2-n: `configure`, `set routing-options static route 192.168.{L1}.0/24 next-hop 10.0.0.1`, `commit and-quit`.',
            miert: 'Kétirányú útvonal kell: a válasznak is vissza kell találnia.',
            be: ['configure', 'set routing-options static route 192.168.{L1}.0/24 next-hop 10.0.0.1', 'commit and-quit'],
            kesz: { tipus: 'utvonal', eszkoz: 'MLS2', halozat: '192.168.{L1}.0/24', kod: 'S', kovetkezo: '10.0.0.1' },
          },
          {
            hol: 'pc',
            eszkoz: 'PC1',
            szoveg: 'IP-cím: 192.168.{L1}.10, maszk: 255.255.255.0, átjáró: 192.168.{L1}.1, majd Mentés.',
            miert: 'A gép mindent az átjárónak küld, ami nem a saját hálózatában van.',
            kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{L1}.10', maszk: '255.255.255.0', atjaro: '192.168.{L1}.1' },
          },
          {
            hol: 'pc',
            eszkoz: 'PC2',
            szoveg: 'IP-cím: 192.168.{L2}.10, maszk: 255.255.255.0, átjáró: 192.168.{L2}.1, majd Mentés.',
            miert: 'A gép mindent az átjárónak küld, ami nem a saját hálózatában van.',
            kesz: { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{L2}.10', maszk: '255.255.255.0', atjaro: '192.168.{L2}.1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{L2}.10`.',
            miert: 'A csomag PC1 → MLS1 (irb) → routolt kábel → MLS2 → PC2 úton megy. Az első ping az ARP miatt elveszhet.',
            be: ['ping 192.168.{L2}.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'MLS1',
            szoveg: 'Nézd meg az MLS1 routing tábláját: `show route`.',
            miert: '„Direct” sorok a saját hálózatokhoz, és egy „Static/5” sor a LAN2 felé.',
            be: ['show route'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['show', 'route'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés pingekkel nézi meg a kapcsolatot, az ellenpróba pedig azt, hogy a routolt port elválasztja a szórási tartományokat.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: PC_CIMTERV.concat([
          { eszkoz: 'MLS1', interfesz: 'ge-0/0/23', ip: '10.0.0.1/30', hova: 'MLS2 (routolt port)' },
          { eszkoz: 'MLS2', interfesz: 'ge-0/0/23', ip: '10.0.0.2/30', hova: 'MLS1 (routolt port)' },
        ]),
        topologia: topologia({ pc: 'ge-0/0/0', link: 'ge-0/0/23' }),
        kiindulo: {
          MLS1: {
            parancsok: [
              'set vlans LAN1 vlan-id {L1}',
              'set vlans LAN1 l3-interface irb.{L1}',
              'set interfaces irb unit {L1} family inet address 192.168.{L1}.1/24',
              'set interfaces ge-0/0/0 unit 0 family ethernet-switching vlan members LAN1',
            ],
          },
          MLS2: {
            parancsok: [
              'set vlans LAN2 vlan-id {L2}',
              'set vlans LAN2 l3-interface irb.{L2}',
              'set interfaces irb unit {L2} family inet address 192.168.{L2}.1/24',
              'set interfaces ge-0/0/0 unit 0 family ethernet-switching vlan members LAN2',
            ],
          },
        },
        celok: celok({ pc: 'ge-0/0/0', link: 'ge-0/0/23' }, false),
        magyarazat: [
          {
            cim: 'Routolt port Junoson',
            szoveg: [
              'Az EX switch portja vagy kapcsol (`family ethernet-switching`), vagy routol (`family inet`). A valódi EX gyári konfigurációjában a portokon ethernet-switching van, ezért ott előbb törölni kell: `delete interfaces ge-0/0/23 unit 0 family ethernet-switching`. A szimulátorban a port ilyen sor nélkül indul.',
              'A routolt port nem tartozik VLAN-hoz, és a szórások nem jutnak át rajta.',
            ],
          },
          {
            cim: 'Statikus útvonal Junoson',
            szoveg: [
              '`set routing-options static route CÉL/HOSSZ next-hop CÍM`. A maszk az előtaghosszban van (/24), nem külön számnégyesként.',
              'A switch csak a közvetlenül kapcsolt hálózatokat ismeri (Direct); a túloldali LAN-t meg kell tanítani, oda-vissza.',
            ],
          },
          {
            cim: 'Routolt port, IRB vagy trunk?',
            szoveg: [
              [
                'Trunk: a kábel több VLAN-t visz át.',
                'IRB: a VLAN átjárója a switchen belül.',
                'Routolt port: két routoló eszköz pont-pont kapcsolata saját IP-hálózattal.',
              ],
            ],
          },
        ],
      },
      mikrotik: {
        lepesek: [
          {
            cel: 'A két switch közötti port (ether24) mindkét oldalon legyen routolt port: vedd ki a bridge-ből, és adj neki saját IP-címet '
              + '(MLS1: 10.0.0.1/30, MLS2: 10.0.0.2/30).',
            parancsok: 'Mindkét switchen: `/interface bridge port remove [find interface=ether24]`, `/ip address add address=10.0.0.1/30 interface=ether24` (MLS2-n 10.0.0.2/30)',
            tippek: [
              'Amíg a port a bridge tagja, a bridge kezeli: IP-címet csak a bridge-re vagy a bridge-en kívüli porton használhatsz.',
              'A bridge-portok listája: `/interface bridge port print`. A port eltávolítása a bridge-ből a „routolt port” megfelelője.',
            ],
          },
          {
            cel: 'Tanítsd meg mindkét switchnek a másik LAN-t: statikus útvonal a túloldali hálózathoz, a szomszéd switch routolt portjának címére mutatva.',
            parancsok: 'MLS1-en: `/ip route add dst-address=192.168.{L2}.0/24 gateway=10.0.0.2`; MLS2-n: `/ip route add dst-address=192.168.{L1}.0/24 gateway=10.0.0.1`',
            tippek: [
              'RouterOS-ben a routolás alapból be van kapcsolva, külön parancs nem kell.',
              'A gateway a szomszéd routolt portjának címe, nem a saját címed.',
            ],
          },
          {
            cel: 'PC1 és PC2 kapja meg a címterv szerinti IP-címet, maszkot és az átjárót (a saját switchük LAN-oldali címe).',
            parancsok: 'Kattints a PC-re, írd be az IP-címet, a maszkot és az átjárót, majd Mentés.',
            tippek: ['A PC-k beállítása nem parancssorból megy: kattints a rajzon a gépre.'],
          },
          {
            cel: 'Győződj meg róla, hogy a két gép eléri egymást, és nézd meg a switchek routing tábláját.',
            parancsok: 'MLS1-en: `/ping 10.0.0.2`, `/ip route print`, `/ip address print`; PC1-en: `ping 192.168.{L2}.10`. Végül: Ellenőrzés.',
            tippek: [
              'Először a szomszéd switchet pingeld meg (10.0.0.x): ha az megy, a routolt port rendben van.',
              'A routing táblában az „As” (aktív, statikus) sor a statikus útvonal; ha az A hiányzik (csak „s”), a következő ugrás nem érhető el.',
            ],
          },
        ],
        cimterv: PC_CIMTERV.concat([
          { eszkoz: 'MLS1', interfesz: 'ether24', ip: '10.0.0.1/30', hova: 'MLS2 (routolt port)' },
          { eszkoz: 'MLS2', interfesz: 'ether24', ip: '10.0.0.2/30', hova: 'MLS1 (routolt port)' },
        ]),
        topologia: topologia(MT),
        // A LAN a bridge-en van: a switch bridge-címe az átjáró (a Cisco SVI megfelelője az 1-es VLAN-ban).
        kiindulo: {
          MLS1: { ipCimek: [{ cim: '192.168.{L1}.1/24', interfesz: 'bridge' }] },
          MLS2: { ipCimek: [{ cim: '192.168.{L2}.1/24', interfesz: 'bridge' }] },
        },
        celok: celok(MT, false),
        bemutato: [
          {
            hol: 'eszkoz', eszkoz: 'MLS1',
            szoveg: 'Kezdjük az MLS1-gyel: kattints rá a rajzon (vagy fent az MLS1 fülre).',
            miert: 'Az MLS1 egy MikroTik switch (RouterOS-szerű parancssor). A két switch között egy kábel van; eddig ezt trunknak állítottuk volna be, '
              + 'most routolt port lesz belőle: a két switch routerként beszélget egymással.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'MLS1' },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Nézd meg a kiinduló állapotot: `/ip address print`, majd `/interface bridge port print`.',
            miert: 'A LAN átjárója a bridge-en van (192.168.{L1}.1/24). A bridge-portok között ott az ether24 is: ez a link portja, most még a bridge tagja.',
            be: ['/ip address print', '/interface bridge port print'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['/interface', 'bridge', 'port', 'print'] },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Vedd ki az ether24-et a bridge-ből: `/interface bridge port remove [find interface=ether24]`.',
            miert: 'Amíg a port a bridge tagja, a bridge kapcsolja (L2). A bridge-ből kivett port már nem kapcsolóport: IP-címet kaphat – ez a routolt port.',
            be: ['/interface bridge port remove [find interface=ether24]'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['/interface', 'bridge', 'port', 'remove'] },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Adj neki címet: `/ip address add address=10.0.0.1/30 interface=ether24`.',
            miert: 'A 10.0.0.0/30 hálózatban két használható cím van: .1 az MLS1-é, .2 az MLS2-é. Ez a link saját IP-hálózata.',
            be: ['/ip address add address=10.0.0.1/30 interface=ether24'],
            kesz: { tipus: 'routed-port', eszkoz: 'MLS1', port: 'ether24', ip: '10.0.0.1', hossz: 30 },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'A túloldali LAN: `/ip route add dst-address=192.168.{L2}.0/24 gateway=10.0.0.2`.',
            miert: 'Az MLS1 csak a saját hálózatait ismeri. Ez a sor azt mondja: „a 192.168.{L2}.0/24 felé küldd a csomagot a 10.0.0.2 címre” – '
              + 'a következő ugrás az MLS2 routolt portja. A RouterOS a routolást nem kell bekapcsolni.',
            be: ['/ip route add dst-address=192.168.{L2}.0/24 gateway=10.0.0.2'],
            kesz: { tipus: 'utvonal', eszkoz: 'MLS1', halozat: '192.168.{L2}.0/24', kod: 'S', kovetkezo: '10.0.0.2' },
          },
          {
            hol: 'eszkoz', eszkoz: 'MLS2',
            szoveg: 'Most az MLS2 következik: kattints rá.',
            miert: 'A routolt portot mindkét oldalon be kell állítani.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'MLS2' },
          },
          {
            hol: 'terminal', eszkoz: 'MLS2',
            szoveg: 'Ugyanaz, mint az MLS1-en: `/interface bridge port remove [find interface=ether24]`, majd `/ip address add address=10.0.0.2/30 interface=ether24`.',
            miert: 'A cím a /30 hálózat másik használható címe: 10.0.0.2.',
            be: ['/interface bridge port remove [find interface=ether24]', '/ip address add address=10.0.0.2/30 interface=ether24'],
            kesz: { tipus: 'routed-port', eszkoz: 'MLS2', port: 'ether24', ip: '10.0.0.2', hossz: 30 },
          },
          {
            hol: 'terminal', eszkoz: 'MLS2',
            szoveg: 'És az útvonal: `/ip route add dst-address=192.168.{L1}.0/24 gateway=10.0.0.1`.',
            miert: 'Az útvonalnak mindkét irányban kell: a csomagnak oda is el kell jutnia, és a válasznak vissza is.',
            be: ['/ip route add dst-address=192.168.{L1}.0/24 gateway=10.0.0.1'],
            kesz: { tipus: 'utvonal', eszkoz: 'MLS2', halozat: '192.168.{L1}.0/24', kod: 'S', kovetkezo: '10.0.0.1' },
          },
          {
            hol: 'terminal', eszkoz: 'MLS2',
            szoveg: 'Próbáld ki a szomszédot: `/ping 10.0.0.1`.',
            miert: 'A routolt port két vége egy közös /30 hálózat: a szomszéd switch címét közvetlenül elérjük.',
            be: ['/ping 10.0.0.1'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS2', szavak: ['/ping'] },
          },
          {
            hol: 'pc', eszkoz: 'PC1',
            szoveg: 'IP-cím: 192.168.{L1}.10, maszk: 255.255.255.0, átjáró: 192.168.{L1}.1, majd Mentés.',
            miert: 'Az átjáró a saját switch LAN-oldali (bridge) címe.',
            kesz: { tipus: 'pc-ip', eszkoz: 'PC1', ip: '192.168.{L1}.10', maszk: '255.255.255.0', atjaro: '192.168.{L1}.1' },
          },
          {
            hol: 'pc', eszkoz: 'PC2',
            szoveg: 'PC2: IP-cím 192.168.{L2}.10, maszk 255.255.255.0, átjáró 192.168.{L2}.1, majd Mentés.',
            miert: 'A másik LAN gépe a saját átjáróját használja.',
            kesz: { tipus: 'pc-ip', eszkoz: 'PC2', ip: '192.168.{L2}.10', maszk: '255.255.255.0', atjaro: '192.168.{L2}.1' },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'Próbáld ki PC1-ről: `ping 192.168.{L2}.10` (ez PC2), és figyeld a rajzot!',
            miert: 'A csomag útja: PC1 → MLS1 (a bridge címe) → routolt port → MLS2 → PC2. A routolt porton nincs VLAN-címke: sima IP-csomag megy át. '
              + 'Az első ping elveszhet az ARP miatt.',
            be: ['ping 192.168.{L2}.10'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping', '192.168.{L2}.10'] },
          },
          {
            hol: 'terminal', eszkoz: 'MLS1',
            szoveg: 'Nézd meg az MLS1 routing tábláját: `/ip route print`.',
            miert: 'DAc sorok a saját hálózatokhoz (a bridge és az ether24), és egy As sor (aktív, statikus): a LAN2 statikus útvonal, a 10.0.0.2 felé.',
            be: ['/ip route print'],
            kesz: { tipus: 'parancs', eszkoz: 'MLS1', szavak: ['/ip', 'route', 'print'] },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész a hálózat! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés valódi pingekkel nézi meg, hogy a két gép eléri egymást – az ellenpróba pedig azt, hogy a routolt port elválasztja a két szórási tartományt.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
