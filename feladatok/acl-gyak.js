/*
 * Haloszim feladat: ACL a gyakorlatban – standard, kiterjesztett, VTY-védelem (acl-gyak)
 *
 * A weboldal ACL-leckéinek laborja: egy router (R1) négy hálózattal – IRODA (ADMIN-PC és egy irodai gép),
 * VENDEG (egy vendéggép), SZERVER (webszerver és DNS-szerver), és az internetszolgáltató (ISP) felé egy
 * internetes szerver (NET). Kezdetben a router mindent átenged; a tanuló lépésenként szigorít.
 *
 * Gyártóváltó: Cisco (IOS-szerű: access-list, ip access-list, ip access-group, access-class) és MikroTik
 * (RouterOS-szerű: /ip firewall address-list, saját láncok jumppal, /ip service) – a célok (próbák) közösek.
 *
 * Újdonságok a feladatfájlban:
 *   - szerver végpont: topologia.eszkozok[].modell = 'szerver', kiindulo.<szerver>.szolgaltatasok
 *     (pl. { proto: 'tcp', port: 80, nev: 'HTTP' }, { proto: 'udp', port: 53, nev: 'DNS', rekordok: { név: cím } })
 *   - céltípusok (src/feladat/ellenorzo-tuzfal.js): tcp, dns (próbák), szures („száraz” szűrőpróba), acl-interfesz,
 *     acl-nincs, mt-cimlista, mt-lanc
 *   - kiindulo.<eszköz>.parancsok: a kezdő konfiguráció a gyártó saját parancsaival (src/feladat/betolto.js)
 * Véletlen változatban az irodai gép (I) és a vendéggép (V) címének utolsó bájtja változik.
 */
(function (g) {
  var WEB = '192.168.30.10';
  var DNS = '192.168.30.11';
  var NET = '198.51.100.80';

  var SZERVER_KIINDULO = {
    WEB: { ip: WEB, maszk: '255.255.255.0', atjaro: '192.168.30.1', szolgaltatasok: [{ proto: 'tcp', port: 80, nev: 'HTTP' }, { proto: 'tcp', port: 443, nev: 'HTTPS' }] },
    DNS: {
      ip: DNS, maszk: '255.255.255.0', atjaro: '192.168.30.1',
      szolgaltatasok: [{ proto: 'udp', port: 53, nev: 'DNS', rekordok: { 'web.ceg.lan': WEB, 'dns.ceg.lan': DNS, 'www.pelda.hu': NET } }],
    },
    NET: { ip: NET, maszk: '255.255.255.0', atjaro: '198.51.100.1', szolgaltatasok: [{ proto: 'tcp', port: 80, nev: 'HTTP' }, { proto: 'tcp', port: 443, nev: 'HTTPS' }] },
    'ADMIN-PC': { ip: '192.168.10.10', maszk: '255.255.255.0', atjaro: '192.168.10.1', dns: DNS },
    'IRODA-PC': { ip: '192.168.10.{I}', maszk: '255.255.255.0', atjaro: '192.168.10.1', dns: DNS },
    'VENDEG-PC': { ip: '192.168.20.{V}', maszk: '255.255.255.0', atjaro: '192.168.20.1', dns: DNS },
  };

  var CIMTERV = [
    { eszkoz: 'ADMIN-PC', interfesz: 'Fa0', ip: '192.168.10.10/24', atjaro: '192.168.10.1', hova: 'IRODA – a rendszergazda gépe' },
    { eszkoz: 'IRODA-PC', interfesz: 'Fa0', ip: '192.168.10.{I}/24', atjaro: '192.168.10.1', hova: 'IRODA – egy irodai gép' },
    { eszkoz: 'VENDEG-PC', interfesz: 'Fa0', ip: '192.168.20.{V}/24', atjaro: '192.168.20.1', hova: 'VENDEG (vendég-wifi)' },
    { eszkoz: 'WEB', interfesz: 'Fa0', ip: WEB + '/24', atjaro: '192.168.30.1', hova: 'SZERVER – webszerver (TCP 80, 443)' },
    { eszkoz: 'DNS', interfesz: 'Fa0', ip: DNS + '/24', atjaro: '192.168.30.1', hova: 'SZERVER – DNS-szerver (UDP 53)' },
    { eszkoz: 'NET', interfesz: 'Fa0', ip: NET + '/24', atjaro: '198.51.100.1', hova: 'internet – egy külső webszerver' },
  ];

  /** A topológia: a portnevek gyártónként (R1 portjai és az ISP R1 felé néző portja). */
  function topologia(p) {
    return {
      meret: { szel: 1000, mag: 640 },
      eszkozok: [
        { nev: 'NET', tipus: 'pc', modell: 'szerver', x: 760, y: 20 },
        { nev: 'ISP', tipus: 'router', gyarto: 'cisco', x: 462, y: 70, felirat: 'balra' },
        { nev: 'R1', tipus: 'router', x: 462, y: 240, felirat: 'jobbra' },
        { nev: 'SW1', tipus: 'switch', gyarto: 'cisco', x: 30, y: 330 },
        { nev: 'SW2', tipus: 'switch', gyarto: 'cisco', x: 650, y: 330 },
        { nev: 'ADMIN-PC', tipus: 'pc', x: 50, y: 450 },
        { nev: 'IRODA-PC', tipus: 'pc', x: 220, y: 450 },
        { nev: 'VENDEG-PC', tipus: 'pc', x: 460, y: 450 },
        { nev: 'WEB', tipus: 'pc', modell: 'szerver', x: 690, y: 450 },
        { nev: 'DNS', tipus: 'pc', modell: 'szerver', x: 860, y: 450 },
      ],
      kabelek: [
        ['ISP', 'GigabitEthernet0/0/0', 'NET', 'FastEthernet0'],
        ['R1', p.wan, 'ISP', p.ispPort].concat(p.soros ? [{ soros: true }] : []),
        ['R1', p.iroda, 'SW1', 'GigabitEthernet0/1'],
        ['R1', p.vendeg, 'VENDEG-PC', 'FastEthernet0'],
        ['R1', p.szerver, 'SW2', 'FastEthernet0/1'],
        ['SW1', 'FastEthernet0/1', 'ADMIN-PC', 'FastEthernet0'],
        ['SW1', 'FastEthernet0/3', 'IRODA-PC', 'FastEthernet0'],
        ['SW2', 'FastEthernet0/23', 'WEB', 'FastEthernet0'],
        ['SW2', 'FastEthernet0/24', 'DNS', 'FastEthernet0'],
      ],
      feliratok: [
        { x: 900, y: 150, szoveg: 'internet\n198.51.100.0/24', halvany: true },
        { x: 560, y: 175, igazit: 'start', szoveg: '203.0.113.0/30' },
        { x: 175, y: 615, szoveg: 'IRODA – 192.168.10.0/24', halvany: true },
        { x: 500, y: 615, szoveg: 'VENDEG – 192.168.20.0/24', halvany: true },
        { x: 815, y: 615, szoveg: 'SZERVER – 192.168.30.0/24', halvany: true },
      ],
    };
  }

  var ISP_KIINDULO = function (ispPort, soros) {
    var portok = { 'GigabitEthernet0/0/0': { ip: '198.51.100.1', maszk: '255.255.255.0', leiras: 'internet' } };
    portok[ispPort] = { ip: '203.0.113.2', maszk: '255.255.255.252', leiras: 'ugyfel: R1' };
    if (soros) portok[ispPort].orajel = 2000000;
    return { portok: portok, statikus: [{ halozat: '192.168.0.0', maszk: '255.255.0.0', kovetkezo: '203.0.113.1' }] };
  };

  function kiindulo(r1, ispPort, soros) {
    var k = { R1: r1, ISP: ISP_KIINDULO(ispPort, soros) };
    for (var n in SZERVER_KIINDULO) k[n] = SZERVER_KIINDULO[n];
    return k;
  }

  /** A célok: a próbák közösek, az állapot-célok gyártónként. */
  function celok(allapot) {
    return allapot.concat([
      { tipus: 'dns', honnan: 'VENDEG-PC', szerver: DNS, nev: 'web.ceg.lan', vart: true, szoveg: 'VENDEG: a névfeloldás (DNS) működik' },
      { tipus: 'tcp', honnan: 'VENDEG-PC', ip: WEB, port: 80, vart: false, ellenproba: true,
        szoveg: 'Ellenpróba: a vendéggép NEM éri el a webszervert (TCP 80)' },
      { tipus: 'ping', honnan: 'VENDEG-PC', ip: '192.168.10.{I}', vart: false, ellenproba: true, szoveg: 'Ellenpróba: a vendéggép NEM pingeli az irodai gépet' },
      { tipus: 'ping', honnan: 'VENDEG-PC', ip: '192.168.20.1', vart: true, szoveg: 'VENDEG: a saját átjáróját (192.168.20.1) pingelheti' },
      { tipus: 'ping', honnan: 'VENDEG-PC', ip: NET, vart: true, szoveg: 'VENDEG: az internet (NET) elérhető' },
      { tipus: 'tcp', honnan: 'IRODA-PC', ip: WEB, port: 80, vart: true, szoveg: 'IRODA: a webszerver elérhető (TCP 80)' },
      { tipus: 'ping', honnan: 'IRODA-PC', ip: WEB, vart: false, ellenproba: true, szoveg: 'Ellenpróba: az irodai gép NEM pingelheti a szervereket (csak a web és a DNS szabad)' },
      { tipus: 'dns', honnan: 'IRODA-PC', szerver: DNS, nev: 'www.pelda.hu', vart: true, szoveg: 'IRODA: a névfeloldás működik' },
      { tipus: 'ping', honnan: 'ADMIN-PC', ip: WEB, vart: true, szoveg: 'ADMIN-PC: mindent elér a szerverhálózatban (ping is)' },
      { tipus: 'tcp', honnan: 'NET', ip: WEB, port: 80, vart: true, szoveg: 'Az internetről a webszerver elérhető (közzétett szolgáltatás)' },
      { tipus: 'ping', honnan: 'NET', ip: WEB, vart: false, ellenproba: true, szoveg: 'Ellenpróba: az internetről a szerverek nem pingelhetők' },
      { tipus: 'tcp', honnan: 'ADMIN-PC', ip: '192.168.10.1', port: 23, vart: true, szoveg: 'A routert az ADMIN-PC eléri távolról (telnet)' },
      { tipus: 'tcp', honnan: 'IRODA-PC', ip: '192.168.10.1', port: 23, vart: false, ellenproba: true,
        szoveg: 'Ellenpróba: a többi gép NEM kapcsolódhat a router kezelőfelületére' },
    ]);
  }

  var VALTOZOK = {
    I: { tipus: 'szam', alap: 5, min: 20, max: 99 },
    V: { tipus: 'szam', alap: 15, min: 20, max: 99 },
  };

  var LECKEK = 'A weboldal leckéi: „Mi az ACL? Működés és wildcard maszk”, „Standard ACL: számozott, nevesített, VTY”, '
    + '„Kiterjesztett ACL: protokoll és port szerint”; MikroTiken: „MikroTik – tűzfal”, „ACL MikroTik-módra”. '
    + 'Ez a labor ugyanazt a hálózatot és szabályzatot kéri számon – a leckék szövegét nem ismétli.';

  var PROBAK_SZOVEG = [
    'A gépeken három próba van: `ping <cím>` (ICMP), `telnet <cím> <port>` (TCP-kapcsolódás: a 80-as port a web, a 23-as a router '
      + 'telnetje) és `nslookup <név> <szerver>` (DNS, UDP 53). A gépek neve és címe a címtervben; a DNS-szerver ismeri a '
      + 'web.ceg.lan, a dns.ceg.lan és a www.pelda.hu nevet.',
    'Egy tiltás háromféleképpen látszik: ICMP „administratively prohibited” üzenet jön (Cisco ACL, MikroTik reject) – ilyenkor a '
      + 'ping „Destination net unreachable”-t ír, a telnet azonnal „Connect failed”-et; RST jön (zárt port, vagy tcp-reset); vagy nem '
      + 'jön semmi (drop) – a ping „Request timed out”-ot ír, a telnet sokáig vár. A rajzon az eldobott csomagnál ✕ látszik, a '
      + 'buborékban az ok.',
  ];

  // =========================================================================
  // Cisco
  // =========================================================================

  var CISCO = { wan: 'Serial0/1/0', ispPort: 'Serial0/1/0', soros: true, iroda: 'GigabitEthernet0/0/0', vendeg: 'GigabitEthernet0/0/1', szerver: 'GigabitEthernet0/0/2' };

  var CISCO_R1 = {
    portok: {
      'GigabitEthernet0/0/0': { ip: '192.168.10.1', maszk: '255.255.255.0', leiras: 'IRODA' },
      'GigabitEthernet0/0/1': { ip: '192.168.20.1', maszk: '255.255.255.0', leiras: 'VENDEG' },
      'GigabitEthernet0/0/2': { ip: '192.168.30.1', maszk: '255.255.255.0', leiras: 'SZERVER' },
      'Serial0/1/0': { ip: '203.0.113.1', maszk: '255.255.255.252', leiras: 'ISP' },
    },
    statikus: [{ halozat: '0.0.0.0', maszk: '0.0.0.0', kovetkezo: '203.0.113.2' }],
  };

  var VENDEG_BE = [
    'ip access-list extended VENDEG-BE',
    'remark VENDEG: csak internet es DNS',
    'permit udp 192.168.20.0 0.0.0.255 host ' + DNS + ' eq domain',
    'permit icmp 192.168.20.0 0.0.0.255 host 192.168.20.1 echo',
    'deny ip 192.168.20.0 0.0.0.255 192.168.0.0 0.0.255.255',
    'permit ip 192.168.20.0 0.0.0.255 any',
  ];
  var SZERVER_BE = [
    'ip access-list extended SZERVER-BE',
    'remark web mindenkinek',
    'permit tcp any host ' + WEB + ' eq www',
    'permit tcp any host ' + WEB + ' eq 443',
    'remark DNS a belso halozatoknak',
    'permit udp 192.168.0.0 0.0.255.255 host ' + DNS + ' eq domain',
    'remark az admin mindent',
    'permit ip host 192.168.10.10 192.168.30.0 0.0.0.255',
    'remark a szerverek altal inditott kapcsolatok valaszai',
    'permit tcp any 192.168.30.0 0.0.0.255 established',
    'permit udp any eq domain host ' + DNS,
    'permit icmp any 192.168.30.0 0.0.0.255 echo-reply',
    'deny ip any any log',
  ];

  var SZ = function (forras, cel, proto, port, vart) {
    var c = { tipus: 'szures', eszkoz: 'R1', forras: forras, cel: cel, proto: proto, vart: vart };
    if (port) c.port = port;
    return c;
  };

  var CISCO_LEPESEK = [
    {
      cel: 'Nézd meg a kiinduló állapotot: R1 interfészeit és útvonalait, és győződj meg róla, hogy most még mindenki mindent elér '
        + '(a vendéggép például a webszervert is).',
      parancsok: 'R1-en: `enable`, `show ip interface brief`, `show ip route`, `show access-lists` (üres); VENDEG-PC-n: `telnet ' + WEB + ' 80`',
      tippek: ['A `telnet <cím> <port>` itt csak azt próbálja ki, létrejön-e a TCP-kapcsolat – a 80-as port a webszerveré.'],
    },
    {
      cel: 'Standard ACL-lel zárd el a VENDEG hálózatot (192.168.20.0/24) a SZERVER hálózattól – mindenki más érje el a szervereket. '
        + 'Használj 10-es számozott listát, és tedd a megfelelő interfészre, a megfelelő irányba.',
      parancsok: '`configure terminal`, `access-list 10 deny 192.168.20.0 0.0.0.255`, `access-list 10 permit any`, '
        + '`interface g0/0/2`, `ip access-group 10 out`',
      tippek: [
        'A standard ACL csak a feladót látja, ezért a CÉLHOZ közel a helye: a szerverek felé néző interfészen, kifelé.',
        'A `permit any` nélkül a lista végén álló rejtett tiltás mindenkit kizárna.',
        'Ellenőrzés: VENDEG-PC-ről `ping ' + WEB + '` (nem megy), `ping ' + NET + '` (megy); R1-en `show access-lists` – a számlálók.',
      ],
    },
    {
      cel: 'Cseréld le a standard listát egy nevesített kiterjesztett ACL-re (VENDEG-BE) a vendéghálózat interfészén, befelé: a vendégek a '
        + 'DNS-szervert (UDP 53) és a saját átjárójukat (ping) elérhetik, a belső hálózatokat (192.168.0.0/16) nem, az internetet igen.',
      parancsok: '`interface g0/0/2`, `no ip access-group 10 out`, `exit`, `no access-list 10`, majd `ip access-list extended VENDEG-BE` és a négy sor; '
        + 'végül `interface g0/0/1`, `ip access-group VENDEG-BE in`',
      tippek: [
        'A kiterjesztett ACL a célt is látja, ezért a FORRÁSHOZ közel a helye – a tiltott csomag már a router „kapujában” fennakad.',
        'A sorrend a lényeg: a két kivétel (DNS, ping az átjáróra) a tiltás elé kerül.',
        'A bejövő ACL a routernek szóló csomagokat is szűri: a 192.168.20.1 is a 192.168.0.0/16-ban van!',
      ],
    },
    {
      cel: 'Védd a SZERVER hálózatot mindenki ellen egy kimenő kiterjesztett ACL-lel (SZERVER-BE): a web (TCP 80, 443) mindenkinek, a DNS a '
        + 'belső hálózatoknak, az ADMIN-PC (192.168.10.10) mindent elér, a szerverek saját kapcsolatainak válaszai bejöhetnek, minden más tilos és naplózott.',
      parancsok: '`ip access-list extended SZERVER-BE` és a sorok (lásd a bemutatót), majd `interface g0/0/2`, `ip access-group SZERVER-BE out`',
      tippek: [
        'Itt a forrás bárhol lehet (iroda, vendég, internet) – ezért a védendő hálózat elé, kifelé kerül a lista.',
        'Az ACL nem emlékszik: a szerverek által indított kapcsolatok válaszait külön kell engedni (`established` TCP-nél, forrásport UDP-nél).',
        'A `deny ip any any log` naplózza a tiltott próbálkozásokat (a konzolon %SEC-6-IPACCESSLOG… üzenet).',
      ],
    },
    {
      cel: 'A router távoli kezelését (telnet/SSH) csak az ADMIN-PC kaphassa meg: standard ACL a VTY-vonalakon.',
      parancsok: '`ip access-list standard ADMIN`, `permit host 192.168.10.10`, `line vty 0 4`, `access-class ADMIN in`',
      tippek: [
        'Az `access-class` nem interfészre kerül: a vonalra bejelentkezőt szűri, bármelyik címére jön a kapcsolat.',
        'Elég egyetlen permit: mindenki mást a rejtett tiltás kizár.',
      ],
    },
    {
      cel: 'Próbáld ki a szabályzatot a gépekről, és nézd meg a számlálókat: melyik sor dolgozik?',
      parancsok: 'VENDEG-PC: `nslookup web.ceg.lan ' + DNS + '`, `telnet ' + WEB + ' 80`; IRODA-PC: `ping ' + WEB + '`, `telnet 192.168.10.1`; '
        + 'ADMIN-PC: `ping ' + WEB + '`; R1: `show access-lists`, `show ip interface g0/0/2`. Végül: Ellenőrzés.',
      tippek: ['Ha egy sor számlálója 0 marad, pedig dolgoznia kellene, valószínűleg egy fölötte lévő sor elkapja a csomagokat.'],
    },
  ];

  var CISCO_BEMUTATO = [
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Kezdd R1-en: `enable`, majd `show ip interface brief`.',
      miert: 'Négy működő interfész: G0/0/0 az IRODA, G0/0/1 a VENDEG, G0/0/2 a SZERVER hálózaté, a Serial0/1/0 a szolgáltató felé megy. '
        + 'ACL még sehol nincs – a router mindent továbbít, amihez útvonala van.',
      be: ['enable', 'show ip interface brief'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'ip', 'interface', 'brief'] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'A vendéggépen próbáld ki a webszervert: `telnet ' + WEB + ' 80`.',
      miert: 'Létrejön a TCP-kapcsolat (SYN → SYN-ACK → ACK – a rajzon a türkiz pöttyök). Most még a vendég-wifi bármelyik gépe '
        + 'elérné a cég szervereit – ezt kell megszüntetni.',
      be: ['telnet ' + WEB + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['telnet', WEB, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Első próbálkozás: standard ACL. `configure terminal`, `access-list 10 remark VENDEG ne erje el a szervereket`, '
        + '`access-list 10 deny 192.168.20.0 0.0.0.255`, `access-list 10 permit any`, majd `interface g0/0/2`, `ip access-group 10 out`.',
      miert: 'A standard ACL csak a feladót látja – ezért a cél (a szerverek) előtt, kifelé a helye. Így csak a szerverek felé menő vendégforgalom '
        + 'akad fenn. A `permit any` nélkül a rejtett tiltás az irodát és az internetet is elzárná a szerverektől.',
      be: ['configure terminal', 'access-list 10 remark VENDEG ne erje el a szervereket', 'access-list 10 deny 192.168.20.0 0.0.0.255',
        'access-list 10 permit any', 'interface g0/0/2', 'ip access-group 10 out'],
      kesz: [
        { tipus: 'acl-interfesz', eszkoz: 'R1', port: 'GigabitEthernet0/0/2', irany: 'out', aclTipus: 'standard' },
        SZ('192.168.20.{V}', WEB, 'tcp', 80, false),
        SZ('192.168.10.{I}', WEB, 'tcp', 80, true),
      ],
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'Próbáld ki a vendéggépről: `ping ' + WEB + '`.',
      miert: '„Destination net unreachable” – de nem útvonalhiba: R1 ICMP „administratively prohibited” (3/13) üzenettel jelzi, hogy egy ACL '
        + 'tiltja a csomagot. A rajzon a ✕ a G0/0/2-nél van: a csomag átment a routeren, és csak a kimenő interfészen akadt fenn.',
      be: ['ping ' + WEB],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['ping', WEB] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'És az internet? `ping ' + NET + '`.',
      miert: 'Megy: a 10-es lista csak a G0/0/2-n van, az internet felé menő forgalomra nem hat. Ha a forráshoz (G0/0/1 in) tettük volna, '
        + 'a vendégek az internetet sem érnék el – a standard ACL nem tudja megkülönböztetni, hová tart a csomag.',
      be: ['ping ' + NET],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['ping', NET] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Nézd meg a számlálókat: `do show access-lists`.',
      miert: 'A 10-es sor (deny) melletti „matches” a vendéggép eldobott pingjeit számolja. A remark nem kap sorszámot, és a döntésben sem számít.',
      be: ['do show access-lists'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'access-lists'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Most pontosítunk: a 10-es listát lecseréljük egy kiterjesztettre. Előbb levesszük és töröljük: `no ip access-group 10 out`, `exit`, '
        + '`no access-list 10`. Utána: `ip access-list extended VENDEG-BE`, `remark VENDEG: csak internet es DNS`, '
        + '`permit udp 192.168.20.0 0.0.0.255 host ' + DNS + ' eq domain`, `permit icmp 192.168.20.0 0.0.0.255 host 192.168.20.1 echo`, '
        + '`deny ip 192.168.20.0 0.0.0.255 192.168.0.0 0.0.255.255`, `permit ip 192.168.20.0 0.0.0.255 any`, végül `interface g0/0/1`, `ip access-group VENDEG-BE in`.',
      miert: 'Sorrend: előbb le az interfészről, aztán törlés – így nincs olyan pillanat, amikor egy félkész lista a kelleténél többet tilt. '
        + 'A kiterjesztett ACL a forráshoz közel kerül (G0/0/1 in): ami úgyis tiltott, az már a router „kapujában” fennakad. '
        + 'A két kivétel a tiltás ELŐTT áll; a 192.168.20.1 (az átjáró) is a 192.168.0.0/16-ban van, ezért kell rá külön sor.',
      be: ['no ip access-group 10 out', 'exit', 'no access-list 10'].concat(VENDEG_BE, ['interface g0/0/1', 'ip access-group VENDEG-BE in']),
      kesz: [
        { tipus: 'acl-nincs', eszkoz: 'R1', port: 'GigabitEthernet0/0/2', irany: 'out' },
        { tipus: 'acl-interfesz', eszkoz: 'R1', port: 'GigabitEthernet0/0/1', irany: 'in', nev: 'VENDEG-BE', aclTipus: 'extended' },
        SZ('192.168.20.{V}', DNS, 'udp', 53, true),
        SZ('192.168.20.{V}', WEB, 'tcp', 80, false),
        SZ('192.168.20.{V}', '192.168.20.1', 'icmp', null, true),
        SZ('192.168.20.{V}', NET, 'icmp', null, true),
      ],
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'A vendéggépen: `nslookup web.ceg.lan ' + DNS + '`.',
      miert: 'A névfeloldás megy (UDP 53 – a rajzon zöld pötty): a VENDEG-BE első sora engedi. A válasz a DNS-szervertől a G0/0/1-en kifelé '
        + 'megy vissza – arra az irányra nincs lista.',
      be: ['nslookup web.ceg.lan ' + DNS],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['nslookup', 'web.ceg.lan'] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'És a webszerver? `telnet ' + WEB + ' 80`.',
      miert: '„Connect failed”: a VENDEG-BE harmadik sora (deny … 192.168.0.0 0.0.255.255) eldobja a SYN-t már a G0/0/1-en, és a router ICMP-vel '
        + 'jelzi a tiltást. A ✕ most a vendég interfészén van – a csomag a routeren belülre sem jutott.',
      be: ['telnet ' + WEB + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['telnet', WEB, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Most a szerverek védelme mindenki ellen: `ip access-list extended SZERVER-BE`, és sorban: web mindenkinek '
        + '(`permit tcp any host ' + WEB + ' eq www`, `… eq 443`), DNS a belső hálózatoknak (`permit udp 192.168.0.0 0.0.255.255 host ' + DNS + ' eq domain`), '
        + 'az admin mindent (`permit ip host 192.168.10.10 192.168.30.0 0.0.0.255`), a válaszok (`permit tcp any 192.168.30.0 0.0.0.255 established`, '
        + '`permit udp any eq domain host ' + DNS + '`, `permit icmp any 192.168.30.0 0.0.0.255 echo-reply`), végül `deny ip any any log`. '
        + 'Fel a G0/0/2-re kifelé: `interface g0/0/2`, `ip access-group SZERVER-BE out`.',
      miert: 'A forrás itt bárhol lehet – iroda, vendég, internet –, ezért egyetlen kimenő lista a szerverek előtt mindhármat lefedi. A lista második '
        + 'fele azért kell, mert az ACL nem emlékszik: a szerverek által indított kapcsolatok válaszai is „idegen” csomagnak látszanak.',
      be: SZERVER_BE.concat(['interface g0/0/2', 'ip access-group SZERVER-BE out']),
      kesz: [
        { tipus: 'acl-interfesz', eszkoz: 'R1', port: 'GigabitEthernet0/0/2', irany: 'out', nev: 'SZERVER-BE', aclTipus: 'extended' },
        SZ('192.168.10.{I}', WEB, 'tcp', 80, true),
        SZ('192.168.10.{I}', WEB, 'icmp', null, false),
        SZ('192.168.10.10', WEB, 'icmp', null, true),
        SZ(NET, WEB, 'tcp', 80, true),
      ],
    },
    {
      hol: 'terminal', eszkoz: 'IRODA-PC',
      szoveg: 'Az irodai gépről: `ping ' + WEB + '`.',
      miert: 'Tiltva: az irodai gép (nem az admin) csak a webet és a DNS-t használhatja. Nézd meg R1 konzolját: a `deny ip any any log` sor '
        + '%SEC-6-IPACCESSLOGDP üzenetet írt – ki, kinek, milyen ICMP-típussal (8/0 = ping-kérés).',
      be: ['ping ' + WEB],
      kesz: { tipus: 'parancs', eszkoz: 'IRODA-PC', szavak: ['ping', WEB] },
    },
    {
      hol: 'terminal', eszkoz: 'ADMIN-PC',
      szoveg: 'Az ADMIN-PC-ről ugyanez: `ping ' + WEB + '`.',
      miert: 'Megy: a `permit ip host 192.168.10.10 …` sor mindent megenged neki. A válasz (echo-reply) a G0/0/0-n megy vissza – oda nincs lista.',
      be: ['ping ' + WEB],
      kesz: { tipus: 'parancs', eszkoz: 'ADMIN-PC', szavak: ['ping', WEB] },
    },
    {
      hol: 'terminal', eszkoz: 'NET',
      szoveg: 'Az internetes szerverről (NET) próbáld ki a céges weboldalt: `telnet ' + WEB + ' 80`.',
      miert: 'Megy: a web „közzétett” szolgáltatás. (A valóságban a belső gépek NAT mögött vannak, ezért kívülről a webszerver nyilvános címe '
        + 'szerepelne – a lab a NAT-ot elhagyja.)',
      be: ['telnet ' + WEB + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['telnet', WEB, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Nézd meg a SZERVER-BE számlálóit: `do show access-lists SZERVER-BE`.',
      miert: 'A „www” sor a web-kapcsolatok szegmenseit számolja (az irodáét és a NET-ét), a 40-es az adminét, a 80-as (deny … log) az irodai gép '
        + 'pingjét. A show a 80-as portot „www”-nek, az 53-ast „domain”-nek írja – a 443-nak nincs kulcsszava, az szám marad.',
      be: ['do show access-lists SZERVER-BE'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'access-lists', 'SZERVER-BE'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Végül a router kezelése: `ip access-list standard ADMIN`, `permit host 192.168.10.10`, majd `line vty 0 4`, `access-class ADMIN in`.',
      miert: 'Az `access-class` a VTY-vonalakra (telnet, SSH) bejelentkezőt szűri – nem interfészre kerül, így a router bármelyik címére jövő '
        + 'kapcsolatra hat. Egyetlen permit elég: mindenki mást a rejtett tiltás kizár.',
      be: ['ip access-list standard ADMIN', 'permit host 192.168.10.10', 'line vty 0 4', 'access-class ADMIN in'],
      kesz: [SZ('192.168.10.{I}', '192.168.10.1', 'tcp', 23, false), SZ('192.168.10.10', '192.168.10.1', 'tcp', 23, true)],
    },
    {
      hol: 'terminal', eszkoz: 'IRODA-PC',
      szoveg: 'Próbáld ki az irodai gépről: `telnet 192.168.10.1`.',
      miert: '„Connect failed”: a router a kapcsolatot RST-vel elutasítja (a valódi eszköz kliense „Connection refused by remote host”-ot írna). '
        + 'Az ADMIN-PC-ről ugyanez működne.',
      be: ['telnet 192.168.10.1'],
      kesz: { tipus: 'parancs', eszkoz: 'IRODA-PC', szavak: ['telnet', '192.168.10.1'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Nézd meg a teljes konfigurációt: `do show running-config`.',
      miert: 'Az interfészeken az `ip access-group` sorok, a nevesített listák `ip access-list …` blokkokban, a remarkokkal együtt; a line vty 0 4 '
        + 'alatt az `access-class ADMIN in`. A számozott 10-es lista már nincs sehol.',
      be: ['do show running-config'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'running-config'] },
    },
    {
      hol: 'ellenorzes',
      szoveg: 'Kész! Kattints az Ellenőrzés gombra.',
      miert: 'Az ellenőrző megnézi, hol vannak a listák, és valódi forgalommal (ping, telnet, DNS) kipróbálja a teljes szabályzatot – az '
        + 'ellenpróbákkal együtt: aminek tilosnak kell lennie, az tényleg tilos-e.',
      kesz: { tipus: 'ellenorzes' },
    },
  ];

  var KOZOS_MAGYARAZAT_ELEJE = [
    { cim: 'Miről szól ez a labor?', szoveg: [LECKEK].concat(PROBAK_SZOVEG) },
  ];

  var CISCO_MAGYARAZAT = KOZOS_MAGYARAZAT_ELEJE.concat([
    {
      cim: 'Standard vagy kiterjesztett – és hová kerül?',
      szoveg: [
        'A standard ACL (1–99, 1300–1999) csak a feladó címét vizsgálja. Mivel a célt nem látja, a CÉLHOZ közel tesszük: a védendő hálózat '
          + 'felé néző interfészen, kifelé. A forrás közelében a feladó minden forgalmát tiltaná – itt a vendégek az internetet sem érnék el.',
        'A kiterjesztett ACL (100–199, 2000–2699) a protokollt, a címzettet és a portokat is látja, ezért a FORRÁSHOZ közel kerül: ami úgyis '
          + 'tiltott, az el se induljon a hálózaton át. Kivétel, ha egy hálózatot sok irányból kell védeni – ilyenkor egy kimenő lista a védett '
          + 'hálózat előtt (a SZERVER-BE) egyszerűbb, mint három bejövő.',
        'Egy interfészen irányonként egy IPv4-es ACL lehet; egy új `ip access-group` ugyanabba az irányba lecseréli a régit. Ha nem létező ACL-re '
          + 'hivatkozol, a router mindent átenged – ezért előbb a lista, aztán a felrakás.',
      ],
    },
    {
      cim: 'Az első egyezés, a rejtett tiltás és a számlálók',
      szoveg: [
        'A router a sorokat felülről lefelé nézi, és az első illeszkedő sornál megáll. Ha egyik sem illik, a lista végén ott a rejtett `deny any` – '
          + 'ezért minden listába kell legalább egy permit, és a kivételek (DNS, ping az átjáróra) a tiltás ELÉ kerülnek.',
        'A `show access-lists` sorai mellett a „matches” a legjobb barátod: ha egy sor számlálója 0 marad, pedig dolgoznia kellene, egy fölötte '
          + 'lévő sor elkapja a csomagokat. Nullázás: `clear access-list counters`.',
        'Csapda: a számozott listánál a `no access-list 10 …` az EGÉSZ listát törli, nem egy sort. Soronként a nevesített (vagy `ip access-list '
          + 'standard 10`) módban lehet szerkeszteni: `15 deny host …` beszúr, `no 15` töröl, `ip access-list resequence NÉV 10 10` újraszámoz.',
      ],
    },
    {
      cim: 'A válaszok gondja: established és társai',
      szoveg: [
        'Az ACL nem emlékszik semmire. A kimenő SZERVER-BE szemében a szerverek által indított kapcsolatok válaszai is idegen csomagok – ezért '
          + 'kell az `established` (TCP: az ACK vagy RST jelzős szegmensek), a `permit udp any eq domain …` (a DNS-válaszok forrásportja 53) és '
          + 'az `echo-reply`.',
        'Ez kompromisszum: egy kézzel gyártott ACK-csomag is átmegy, és bárki küldhet 53-as forrásporttal bármit a DNS-szervernek. A valódi '
          + 'megoldás az állapotkövető tűzfal – Ciscón a ZBF, MikroTiken a connection-state; erről szól a „Tűzfal a peremrouteren” labor.',
      ],
    },
    {
      cim: 'A router kezelése: access-class',
      szoveg: [
        'Az `access-class NÉV in` a `line vty` alatt a távoli bejelentkezőket szűri, attól függetlenül, melyik interfészen érkezik a kapcsolat. '
          + 'Ha a routernek 16 vonala van (`line vty 0 15`), mindegyikre fel kell tenni.',
        'A `transport input ssh` a Telnetet tiltja – a valódi hálózatban ez is kötelező (az SSH-hoz még hostname, domain-név, RSA-kulcs és helyi '
          + 'felhasználó kell; a szimulátorban az SSH-t nem modellezzük, a próba a telnet).',
      ],
    },
    {
      cim: 'Ellenőrző kérdések',
      szoveg: [[
        'Miért nem jó a vendégek tiltását standard ACL-lel a G0/0/1-re tenni befelé? (Minden forgalmukat tiltaná, az internetet is.)',
        'Mit jelent a 192.168.0.0 0.0.255.255? (A teljes 192.168.0.0/16: az első két bájtnak egyeznie kell, a többi bármi.)',
        'Mi történik, ha a VENDEG-BE-ből kihagyod a `permit icmp … host 192.168.20.1 echo` sort? (A vendég a saját átjáróját sem pingelheti: a bejövő ACL a routernek szóló csomagot is szűri.)',
        'Mit enged a `permit tcp any any established`? (Minden ACK vagy RST jelzős szegmenst – egy új kapcsolat SYN-jét nem.)',
        'Mi a különbség az `ip access-group` és az `access-class` között? (Az első egy interfészen átmenő csomagokat, a második a VTY-bejelentkezést szűri.)',
      ]],
    },
    {
      cim: 'A szimulátor és a valódi eszköz',
      szoveg: [
        'A router ISR 4331 jellegű (G0/0/0–0/0/2, Serial0/1/0). A Cisco router ACL-tiltásnál ICMP „administratively prohibited” (3/13) üzenetet küld '
          + 'a feladónak (500 ms-onként legfeljebb egyet); a Windows ezt „Destination net unreachable”-ként írja ki – ez a forma ellenőrizendő.',
        'A gépek telnetje csak a TCP-kapcsolódást próbálja ki (SYN, SYN-ACK, ACK), adatot nem küld; a kapcsolat 60 másodperc múlva bomlik. '
          + 'A log-üzenetet a router az első csomagnál írja, utána legfeljebb 5 percenként. Nincs IPv6-os ACL, objektumcsoport és időalapú ACL.',
        'A Packet Tracerben a PC-n a telnet és az nslookup is megvan; a szerverek szolgáltatásait ott a Services fülön kell bekapcsolni.',
      ],
    },
    {
      cim: 'Próbáld ki!',
      szoveg: [[
        'Cseréld fel a VENDEG-BE két sorát (`no 10`, majd `40 permit udp …`): mi történik a vendég névfeloldásával? Mit mutatnak a számlálók?',
        'Tegyél egy host-sort a 10-es standard lista közepére (`ip access-list standard 10`, `15 deny host 192.168.20.66`) – milyen sorrendben írja ki a `show access-lists`?',
        'Írd be: `access-list 10 permit 192.168.10.77 0.0.0.255`, majd `show access-lists` – mivé lett a cím?',
        'Vedd le a SZERVER-BE-ből az `established` sort (`no 50`): milyen forgalmat érint? (A szerverek által indított TCP-kapcsolatok válaszait.)',
      ]],
    },
  ]);

  var CISCO_CELOK = celok([
    { tipus: 'acl-interfesz', eszkoz: 'R1', port: 'GigabitEthernet0/0/1', irany: 'in', aclTipus: 'extended', szoveg: 'R1 G0/0/1: kiterjesztett ACL befelé (a vendégek forrásánál)' },
    { tipus: 'acl-interfesz', eszkoz: 'R1', port: 'GigabitEthernet0/0/2', irany: 'out', aclTipus: 'extended', szoveg: 'R1 G0/0/2: kiterjesztett ACL kifelé (a szerverek előtt)' },
  ]);

  // =========================================================================
  // MikroTik
  // =========================================================================

  var MT = { wan: 'ether1', ispPort: 'GigabitEthernet0/0/1', soros: false, iroda: 'ether2', vendeg: 'ether3', szerver: 'ether4' };

  var MT_R1 = {
    ipCimek: [
      { cim: '203.0.113.1/30', interfesz: 'ether1', komment: 'ISP' },
      { cim: '192.168.10.1/24', interfesz: 'ether2', komment: 'IRODA' },
      { cim: '192.168.20.1/24', interfesz: 'ether3', komment: 'VENDEG' },
      { cim: '192.168.30.1/24', interfesz: 'ether4', komment: 'SZERVER' },
    ],
    mtUtak: [{ dst: '0.0.0.0/0', gateway: '203.0.113.2' }],
    // Az alap tűzfal (a „MikroTik – tűzfal” lecke szerint): a router kívülről zárt, a LAN-ok között minden szabad.
    parancsok: [
      '/system identity set name=R1',
      '/interface list add name=WAN',
      '/interface list add name=LAN',
      '/interface list member add list=WAN interface=ether1',
      '/interface list member add list=LAN interface=ether2',
      '/interface list member add list=LAN interface=ether3',
      '/interface list member add list=LAN interface=ether4',
      '/ip firewall filter add chain=input action=accept connection-state=established,related,untracked comment="input: ismert kapcsolatok"',
      '/ip firewall filter add chain=input action=drop connection-state=invalid comment="input: ervenytelen"',
      '/ip firewall filter add chain=input action=accept protocol=icmp comment="input: ICMP"',
      '/ip firewall filter add chain=input action=drop in-interface-list=!LAN comment="input: minden mas csak a LAN-rol"',
      '/ip firewall filter add chain=forward action=accept connection-state=established,related,untracked comment="forward: ismert kapcsolatok"',
      '/ip firewall filter add chain=forward action=drop connection-state=invalid comment="forward: ervenytelen"',
    ],
  };

  var CIMLISTAK = [
    '/ip firewall address-list add list=BELSO address=192.168.0.0/16 comment="minden belso halozat"',
    '/ip firewall address-list add list=ADMIN address=192.168.10.10 comment=ADMIN-PC',
    '/ip firewall address-list add list=WEBSZERVER address=' + WEB,
    '/ip firewall address-list add list=DNSSZERVER address=' + DNS,
  ];
  var VENDEG_LANC = [
    '/ip firewall filter add chain=forward action=jump jump-target=vendeg in-interface=ether3 connection-state=new comment="VENDEG szabalyai"',
    '/ip firewall filter add chain=vendeg action=accept protocol=udp dst-address-list=DNSSZERVER dst-port=53 comment="vendeg: DNS"',
    '/ip firewall filter add chain=vendeg action=reject reject-with=icmp-admin-prohibited dst-address-list=BELSO comment="vendeg: belso halozatok tilosak"',
    '/ip firewall filter add chain=vendeg action=return comment="vendeg: a tobbi mehet tovabb"',
  ];
  var SZERVER_LANC = [
    '/ip firewall filter add chain=forward action=jump jump-target=szerver out-interface=ether4 connection-state=new comment="SZERVER vedelme"',
    '/ip firewall filter add chain=szerver action=accept protocol=tcp dst-address-list=WEBSZERVER dst-port=80,443 comment="szerver: web mindenkinek"',
    '/ip firewall filter add chain=szerver action=accept protocol=udp dst-address-list=DNSSZERVER dst-port=53 src-address-list=BELSO comment="szerver: DNS belulrol"',
    '/ip firewall filter add chain=szerver action=accept src-address-list=ADMIN comment="szerver: admin mindent"',
    '/ip firewall filter add chain=szerver action=drop log=yes log-prefix=SZERVER-DROP comment="szerver: minden mas tilos"',
  ];

  var MT_LEPESEK = [
    {
      cel: 'Nézd meg a kiinduló állapotot: R1 címeit és az alap tűzfalat (input és forward lánc), és győződj meg róla, hogy a LAN-ok között most '
        + 'minden szabad (a vendéggép például a webszervert is eléri).',
      parancsok: 'R1-en: `/ip address print`, `/ip firewall filter print`; VENDEG-PC-n: `telnet ' + WEB + ' 80`',
      tippek: ['A forward lánc első szabálya minden ismert (established, related) kapcsolat csomagját elengedi – a válaszokhoz nem kell külön szabály.'],
    },
    {
      cel: 'Hozz létre címlistákat: BELSO (192.168.0.0/16), ADMIN (192.168.10.10), WEBSZERVER (' + WEB + '), DNSSZERVER (' + DNS + ').',
      parancsok: '`/ip firewall address-list add list=BELSO address=192.168.0.0/16` – és a többi ugyanígy',
      tippek: ['A szabály a lista nevére hivatkozik; ha a cím változik, csak a listát kell átírni.', 'A RouterOS nem ismeri a wildcard maszkot: prefix (/16) vagy tartomány kell.'],
    },
    {
      cel: 'Írd meg a VENDEG szabályzatát egy saját láncban (vendeg): a DNS-szerver (UDP 53) elérhető, a belső hálózatok tilosak (reject, '
        + 'icmp-admin-prohibited), minden más mehet tovább. A forward láncból az ether3-ról jövő új kapcsolatok ugorjanak bele.',
      parancsok: '`/ip firewall filter add chain=forward action=jump jump-target=vendeg in-interface=ether3 connection-state=new`, majd a vendeg lánc három szabálya',
      tippek: [
        'A jump csak az új kapcsolatokra fut – a válaszokat a forward lánc első szabálya már elengedte.',
        'A vendég a saját átjáróját akkor is pingelheti: az a routernek szól, az input láncba megy, ott az ICMP engedélyezett.',
      ],
    },
    {
      cel: 'Védd a SZERVER hálózatot egy saját láncban (szerver): web (TCP 80, 443) mindenkinek, DNS a belső hálózatoknak, az ADMIN mindent, '
        + 'minden más tilos és naplózott (log-prefix=SZERVER-DROP). Az ether4 felé induló új kapcsolatok ugorjanak bele.',
      parancsok: '`/ip firewall filter add chain=forward action=jump jump-target=szerver out-interface=ether4 connection-state=new`, majd a szerver lánc négy szabálya',
      tippek: ['A `dst-port=80,443` egy szabályban két portot ad meg – Ciscón ez két sor.', 'Az `add` mindig a lánc végére tesz; máshová: `place-before=` vagy `move`.'],
    },
    {
      cel: 'A router kezelését (telnet, ssh, winbox) csak az ADMIN-PC kaphassa meg.',
      parancsok: '`/ip service set telnet,ssh,winbox address=192.168.10.10/32`',
      tippek: ['Ez a Cisco `access-class`-ának legegyszerűbb megfelelője: a szolgáltatás csak ezekről a címekről fogad kapcsolatot.'],
    },
    {
      cel: 'Próbáld ki a szabályzatot a gépekről, és nézd meg a számlálókat és a naplót.',
      parancsok: 'VENDEG-PC: `nslookup web.ceg.lan ' + DNS + '`, `telnet ' + WEB + ' 80`; IRODA-PC: `ping ' + WEB + '`, `telnet 192.168.10.1`; '
        + 'R1: `/ip firewall filter print stats`, `/log print`. Végül: Ellenőrzés.',
      tippek: ['A drop csendben dob el (a ping „Request timed out”-ot ír), a reject visszaszól (a ping azonnal „Destination net unreachable”-t ír).'],
    },
  ];

  var MT_BEMUTATO = [
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Kezdd R1-en: `/ip firewall filter print`.',
      miert: 'Hat szabály: az input lánc a routert védi (ismert kapcsolatok, érvénytelen, ICMP, minden más csak a LAN-ról), a forward lánc két szabálya '
        + 'a válaszokat engedi és az érvénytelen csomagokat dobja. A LAN-ok közötti új kapcsolatokról még semmi nem dönt – a MikroTik láncok végén '
        + 'nincs rejtett tiltás, ezért most minden átmegy.',
      be: ['/ip firewall filter print'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'firewall', 'filter', 'print'] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'A vendéggépen: `telnet ' + WEB + ' 80`.',
      miert: 'Létrejön a kapcsolat – a vendég-wifi bármelyik gépe elérné a cég szervereit. Ezt szabályozzuk.',
      be: ['telnet ' + WEB + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['telnet', WEB, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Címlisták: `/ip firewall address-list add list=BELSO address=192.168.0.0/16 comment="minden belso halozat"`, '
        + '`… list=ADMIN address=192.168.10.10`, `… list=WEBSZERVER address=' + WEB + '`, `… list=DNSSZERVER address=' + DNS + '`.',
      miert: 'A címlista egy név, amely több címet, hálózatot vagy tartományt jelenthet. A szabályok a névre hivatkoznak: `src-address-list=ADMIN`, '
        + '`dst-address-list=!BELSO` (a ! = „nincs a listában”).',
      be: CIMLISTAK,
      kesz: [
        { tipus: 'mt-cimlista', eszkoz: 'R1', lista: 'BELSO', cim: '192.168.0.0/16' },
        { tipus: 'mt-cimlista', eszkoz: 'R1', lista: 'ADMIN', cim: '192.168.10.10' },
        { tipus: 'mt-cimlista', eszkoz: 'R1', lista: 'WEBSZERVER', cim: WEB },
        { tipus: 'mt-cimlista', eszkoz: 'R1', lista: 'DNSSZERVER', cim: DNS },
      ],
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A VENDEG szabályai saját láncban: `/ip firewall filter add chain=forward action=jump jump-target=vendeg in-interface=ether3 connection-state=new`, '
        + 'majd `add chain=vendeg action=accept protocol=udp dst-address-list=DNSSZERVER dst-port=53`, '
        + '`add chain=vendeg action=reject reject-with=icmp-admin-prohibited dst-address-list=BELSO`, `add chain=vendeg action=return` (a megjegyzésekkel).',
      miert: 'A jump átviszi a csomagot a vendeg lánc szabályaira. Ha ott egy szabály dönt (accept, reject), az végleges; ha egyik sem, vagy return '
        + 'jön, a csomag visszatér a forward láncba, a jump utáni szabályra. Ez a MikroTik-féle „ACL”: forrásonként egy lánc.',
      be: VENDEG_LANC,
      kesz: [
        { tipus: 'mt-lanc', eszkoz: 'R1', lanc: 'vendeg', honnan: 'forward' },
        SZ('192.168.20.{V}', DNS, 'udp', 53, true),
        SZ('192.168.20.{V}', WEB, 'tcp', 80, false),
        SZ('192.168.20.{V}', NET, 'icmp', null, true),
      ],
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'A vendéggépen: `nslookup web.ceg.lan ' + DNS + '`.',
      miert: 'Megy: a vendeg lánc első szabálya engedi. A válasz már „established” – a forward lánc első szabálya elengedi, nem kell hozzá semmi '
        + '(Ciscón az ACL-nél ehhez külön sor kellett).',
      be: ['nslookup web.ceg.lan ' + DNS],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['nslookup', 'web.ceg.lan'] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'És a webszerver? `telnet ' + WEB + ' 80`.',
      miert: '„Connect failed” – azonnal: a reject visszaszól (ICMP 3/13), így a kliens nem vár hiába. Befelé, a saját hálózataid felé ez a '
        + 'barátságosabb; az internet felé a drop a jobb, mert nem árul el semmit.',
      be: ['telnet ' + WEB + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['telnet', WEB, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'A saját átjáró: `ping 192.168.20.1`.',
      miert: 'Megy, pedig a 192.168.20.1 is a BELSO listában van: a routernek szóló csomag az INPUT láncba megy, nem a forwardba – ott az ICMP engedélyezett.',
      be: ['ping 192.168.20.1'],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['ping', '192.168.20.1'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A szerverek védelme: `/ip firewall filter add chain=forward action=jump jump-target=szerver out-interface=ether4 connection-state=new`, majd a '
        + 'szerver lánc: web (`protocol=tcp dst-address-list=WEBSZERVER dst-port=80,443`), DNS belülről (`protocol=udp dst-address-list=DNSSZERVER dst-port=53 '
        + 'src-address-list=BELSO`), admin (`src-address-list=ADMIN`), és a záró `action=drop log=yes log-prefix=SZERVER-DROP`.',
      miert: 'Egy vendég DNS-kérése a vendeg láncban már elfogadódott – a szerver lánc rá sem fut. A szerverek által indított kapcsolatok válaszai '
        + 'is mennek: a jump csak az ether4 felé induló ÚJ kapcsolatokra fut.',
      be: SZERVER_LANC,
      kesz: [
        { tipus: 'mt-lanc', eszkoz: 'R1', lanc: 'szerver', honnan: 'forward' },
        SZ('192.168.10.{I}', WEB, 'tcp', 80, true),
        SZ('192.168.10.{I}', WEB, 'icmp', null, false),
        SZ('192.168.10.10', WEB, 'icmp', null, true),
        SZ(NET, WEB, 'tcp', 80, true),
      ],
    },
    {
      hol: 'terminal', eszkoz: 'IRODA-PC',
      szoveg: 'Az irodai gépről: `ping ' + WEB + '`.',
      miert: '„Request timed out”: a szerver lánc utolsó szabálya csendben eldobja (drop) – a ✕ a routernél látszik. A drop naplóz is.',
      be: ['ping ' + WEB],
      kesz: { tipus: 'parancs', eszkoz: 'IRODA-PC', szavak: ['ping', WEB] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Nézd meg a naplót: `/log print`.',
      miert: 'A SZERVER-DROP előtagú sorok pontosan mutatják, ki próbálkozott és mivel: in:ether2 out:ether4, ICMP (type 8, code 0) – az irodai gép pingje.',
      be: ['/log print'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/log', 'print'] },
    },
    {
      hol: 'terminal', eszkoz: 'ADMIN-PC',
      szoveg: 'Az ADMIN-PC-ről: `ping ' + WEB + '`.',
      miert: 'Megy: a szerver lánc harmadik szabálya (src-address-list=ADMIN) mindent megenged neki.',
      be: ['ping ' + WEB],
      kesz: { tipus: 'parancs', eszkoz: 'ADMIN-PC', szavak: ['ping', WEB] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A router kezelése: `/ip service set telnet,ssh,winbox address=192.168.10.10/32`, majd `/ip service print`.',
      miert: 'A szolgáltatás csak az ADMIN-PC címéről fogad kapcsolatot – ez a Cisco `access-class`-ának megfelelője. Érdemes a tűzfal input láncával '
        + 'is megerősíteni (pl. a VENDEG felől csak DNS és DHCP mehessen a routerre).',
      be: ['/ip service set telnet,ssh,winbox address=192.168.10.10/32', '/ip service print'],
      kesz: [SZ('192.168.10.{I}', '192.168.10.1', 'tcp', 23, false), SZ('192.168.10.10', '192.168.10.1', 'tcp', 23, true)],
    },
    {
      hol: 'terminal', eszkoz: 'IRODA-PC',
      szoveg: 'Próbáld ki az irodai gépről: `telnet 192.168.10.1`.',
      miert: '„Connect failed”: a router a nem engedélyezett címről jövő kapcsolatot elutasítja. Az ADMIN-PC-ről ugyanez működik.',
      be: ['telnet 192.168.10.1'],
      kesz: { tipus: 'parancs', eszkoz: 'IRODA-PC', szavak: ['telnet', '192.168.10.1'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Végül a számlálók: `/ip firewall filter print stats`.',
      miert: 'Szabályonként a bájtok és a csomagok. A vendeg lánc reject-je a vendég próbálkozásait, a szerver lánc drop-ja az irodai pinget számolja; '
        + 'a forward lánc első szabálya (ismert kapcsolatok) viszi a forgalom nagy részét.',
      be: ['/ip firewall filter print stats'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'firewall', 'filter', 'print'] },
    },
    {
      hol: 'ellenorzes',
      szoveg: 'Kész! Kattints az Ellenőrzés gombra.',
      miert: 'Az ellenőrző megnézi a címlistákat és a láncokat, és valódi forgalommal kipróbálja a szabályzatot – az ellenpróbákkal együtt.',
      kesz: { tipus: 'ellenorzes' },
    },
  ];

  var MT_MAGYARAZAT = KOZOS_MAGYARAZAT_ELEJE.concat([
    {
      cim: 'ACL MikroTik-módra: a forward lánc',
      szoveg: [
        'A RouterOS-ben nincs „ACL” nevű dolog: a hálózatok közötti forgalmat a tűzfal forward lánca szűri. A „melyik interfészen, melyik irányba” '
          + 'a szabály feltétele: in-interface (honnan jött), out-interface (hová megy) – vagy interfészlista (in-interface-list=LAN).',
        'A routernek szóló forgalom az input láncba megy (ping az átjáróra, telnet, winbox), a router saját forgalma az outputba.',
        'A láncok végén NINCS rejtett tiltás: ami egyik szabályra sem illeszkedik, az átmegy. Ezért kell a szerver lánc végére a kifejezett drop.',
      ],
    },
    {
      cim: 'Címlisták és saját láncok',
      szoveg: [
        'A címlista (/ip firewall address-list) egy név több címhez, hálózathoz vagy tartományhoz. Wildcard maszk nincs: a folytonos tartomány '
          + 'prefixszel írható (0.0.255.255 → /16), a „lyukas” Cisco-wildcardot egyenként kell felvenni.',
        'Saját lánc: a forward láncból egy `action=jump jump-target=…` szabály ugrik bele. Ha a láncban egy szabály dönt, az végleges; ha egyik sem '
          + '(vagy return jön), a csomag visszatér a forward láncba, a jump utáni szabályra.',
        'Az `add` a lánc végére tesz. Máshová: `place-before=<sorszám>` (a print szerinti sorszám, a teljes táblában számolva), vagy utólag `move`.',
      ],
    },
    {
      cim: 'Állapotkövetés: miért egyszerűbb, mint az ACL?',
      szoveg: [
        'A MikroTik tűzfala állapotkövető: a forward lánc első szabálya (connection-state=established,related) minden ismert kapcsolat csomagját '
          + 'elengedi, a jump-ok csak az új kapcsolatokról döntenek. Nincs szükség `established`-trükkre és a DNS-válaszok külön engedésére.',
        'A kapcsolatok táblája: `/ip firewall connection print` – egy telnet után ott látszik a kapcsolat (S = seen-reply, A = assured).',
      ],
    },
    {
      cim: 'Cisco és MikroTik egymás mellett',
      szoveg: [[
        'ip access-list extended VENDEG-BE + ip access-group … in (G0/0/1) → chain=vendeg + jump a forward láncból, in-interface=ether3',
        'permit / deny → action=accept / drop (vagy reject)',
        '192.168.20.0 0.0.0.255 → src-address=192.168.20.0/24 (vagy címlista); host X → X; any → a feltétel elhagyása',
        'tcp … eq www → protocol=tcp dst-port=80; két port → dst-port=80,443 (egy szabály)',
        'established → connection-state=established,related (a lánc elején, egyszer)',
        'log → log=yes log-prefix=…; remark → comment=…; rejtett deny any → nincs: kifejezett drop a végére',
        'access-class ADMIN in (line vty) → /ip service set … address=…; show access-lists → /ip firewall filter print stats',
      ]],
    },
    {
      cim: 'Ellenőrző kérdések',
      szoveg: [[
        'Hogyan írod le RouterOS-ben a 10.1.0.0 0.0.255.255 tartományt? (10.1.0.0/16.)',
        'Mi történik egy csomaggal, amely a vendeg lánc egyik szabályára sem illik? (Visszatér a forward láncba, a jump utáni szabályra.)',
        'Miért pingelheti a vendég a 192.168.20.1-et, ha a BELSO lista tiltott? (Az a routernek szól: az input láncba megy, nem a forwardba.)',
        'Mikor jobb a reject, és mikor a drop? (Befelé reject: a kliens azonnal tudja; kifelé drop: nem árul el semmit.)',
      ]],
    },
    {
      cim: 'A szimulátor és a valódi eszköz',
      szoveg: [
        'A router RB5009 jellegű, üres (no-defaults) konfigurációval indult; az alap tűzfalat a feladat előre beírta. A szimulátorban nincs NAT, ezért '
          + 'a lecke „WAN felől csak port forward” szabálya kimaradt, és az internetről a webszerver a belső címén érhető el.',
        'Nincs FastTrack, raw tábla, IPv6-tűzfal és időzített címlista-bejegyzés. A `print stats` bájtszámai becsültek; a napló formája rövidített.',
        'A gépek telnetje csak a TCP-kapcsolódást próbálja ki; a /ip service címkorlátozásánál a router RST-vel utasít el.',
      ],
    },
    {
      cim: 'Próbáld ki!',
      szoveg: [[
        'Cseréld a vendeg lánc reject-jét drop-ra (`set [find comment="vendeg: belso halozatok tilosak"] action=drop`): mit ír most a vendég pingje?',
        'Tiltsd le a forward lánc első szabályát (`disable 4`): mi lesz a vendég DNS-ével? Miért? Utána `enable 4`.',
        'Nézd meg a kapcsolatokat egy telnet után: `/ip firewall connection print`.',
        'Szűrj: `/ip firewall filter print stats where chain=vendeg or chain=szerver`.',
      ]],
    },
  ]);

  var MT_CELOK = celok([
    { tipus: 'mt-cimlista', eszkoz: 'R1', lista: 'BELSO', cim: '192.168.0.0/16', szoveg: 'Címlista: BELSO = 192.168.0.0/16' },
    { tipus: 'mt-lanc', eszkoz: 'R1', lanc: 'vendeg', honnan: 'forward', szoveg: 'A vendeg lánc megvan, és a forward láncból ugrik bele egy jump' },
    { tipus: 'mt-lanc', eszkoz: 'R1', lanc: 'szerver', honnan: 'forward', szoveg: 'A szerver lánc megvan, és a forward láncból ugrik bele egy jump' },
  ]);

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'acl-gyak',
    tipus: 'ACL és tűzfal',
    cim: 'ACL a gyakorlatban: standard, kiterjesztett, VTY-védelem',
    szint: 'közepes',
    valtozok: VALTOZOK,
    leiras: [
      'Egy cég routeréhez (R1) négy hálózat csatlakozik: az IRODA (benne a rendszergazda gépe, az ADMIN-PC, és egy irodai gép), a VENDEG '
        + '(vendég-wifi), a SZERVER (webszerver és DNS-szerver) és a szolgáltató (ISP), mögötte az internet egy szerverrel (NET).',
      'Most a router mindent átenged: a vendégek elérik a szervereket, bárki pingelheti őket, és a router kezelőfelületére is bárki kapcsolódhat. '
        + 'A feladat: hozzáférési listákkal (ACL) szabályozd a forgalmat – előbb egy egyszerű standard listával, aztán pontos, kiterjesztett listákkal, '
        + 'végül a router távoli kezelését is védd.',
      'A gépeken próbálgathatsz: ping, telnet <cím> <port> (TCP-kapcsolódás) és nslookup <név> <szerver> (DNS).',
    ],
    lepesek: CISCO_LEPESEK,
    cimterv: CIMTERV,
    topologia: topologia(CISCO),
    kiindulo: kiindulo(CISCO_R1, CISCO.ispPort, true),
    bemutato: CISCO_BEMUTATO,
    celok: CISCO_CELOK,
    magyarazat: CISCO_MAGYARAZAT,

    gyartok: {
      mikrotik: {
        cim: 'Szűrés MikroTiken: címlisták, saját láncok, kezelés',
        leiras: [
          'Egy cég routeréhez (R1, MikroTik) négy hálózat csatlakozik: az IRODA (ether2; benne az ADMIN-PC és egy irodai gép), a VENDEG (ether3), a '
            + 'SZERVER (ether4: webszerver és DNS-szerver) és a szolgáltató (ether1), mögötte az internet egy szerverrel (NET).',
          'A routeren már fut az alap tűzfal: kívülről a router zárt, de a LAN-ok között minden szabad. A feladat: a Cisco-s ACL-szabályzatot '
            + 'MikroTik-módra építsd fel – címlistákkal és saját láncokkal a forward láncban –, és korlátozd a router kezelését.',
          'A gépeken próbálgathatsz: ping, telnet <cím> <port> (TCP-kapcsolódás) és nslookup <név> <szerver> (DNS).',
        ],
        lepesek: MT_LEPESEK,
        topologia: topologia(MT),
        kiindulo: kiindulo(MT_R1, MT.ispPort, false),
        bemutato: MT_BEMUTATO,
        celok: MT_CELOK,
        magyarazat: MT_MAGYARAZAT,
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'acl-gyak'; })[0];
  var mt = f.gyartok.mikrotik;
  var WEB = '192.168.30.10', DNS = '192.168.30.11', NET = '198.51.100.80';
  var PORT = { ether1: 'ge-0/0/3', ether2: 'ge-0/0/0', ether3: 'ge-0/0/1', ether4: 'ge-0/0/2' };
  var topo = { meret: mt.topologia.meret, feliratok: mt.topologia.feliratok,
    eszkozok: mt.topologia.eszkozok.map(function (e) { return Object.assign({}, e, e.nev === 'R1' ? { gyarto: 'juniper' } : e.tipus === 'pc' ? {} : { gyarto: 'cisco' }); }),
    kabelek: mt.topologia.kabelek.map(function (k) { return [k[0], k[0] === 'R1' ? PORT[k[1]] : k[1], k[2], k[2] === 'R1' ? PORT[k[3]] : k[3]].concat(k.slice(4)); }) };
  function cim(p, c) { return 'set interfaces ' + p + ' unit 0 family inet address ' + c; }
  var R1 = [cim('ge-0/0/0', '192.168.10.1/24'), cim('ge-0/0/1', '192.168.20.1/24'), cim('ge-0/0/2', '192.168.30.1/24'), cim('ge-0/0/3', '203.0.113.1/30'),
    'set routing-options static route 0.0.0.0/0 next-hop 203.0.113.2', 'set system services telnet'];
  function sz(szuro, term, mi) { return 'set firewall family inet filter ' + szuro + ' term ' + term + ' ' + mi; }
  function ifsz(p, irany, n) { return 'set interfaces ' + p + ' unit 0 family inet filter ' + irany + ' ' + n; }
  var ELSO = [sz('SZERVER-KI', 'VENDEG', 'from source-address 192.168.20.0/24'), sz('SZERVER-KI', 'VENDEG', 'then count VENDEG-TILTOTT'),
    sz('SZERVER-KI', 'VENDEG', 'then reject'), sz('SZERVER-KI', 'MASOK', 'then accept'), ifsz('ge-0/0/2', 'output', 'SZERVER-KI')];
  var VENDEG = [sz('VENDEG-BE', 'DNS', 'from destination-address ' + DNS + '/32'), sz('VENDEG-BE', 'DNS', 'from protocol udp'), sz('VENDEG-BE', 'DNS', 'from destination-port domain'), sz('VENDEG-BE', 'DNS', 'then accept'),
    sz('VENDEG-BE', 'ATJARO', 'from destination-address 192.168.20.1/32'), sz('VENDEG-BE', 'ATJARO', 'from protocol icmp'), sz('VENDEG-BE', 'ATJARO', 'from icmp-type echo-request'), sz('VENDEG-BE', 'ATJARO', 'then accept'),
    sz('VENDEG-BE', 'BELSO', 'from destination-address 192.168.0.0/16'), sz('VENDEG-BE', 'BELSO', 'then reject'),
    sz('VENDEG-BE', 'INTERNET', 'then accept'), ifsz('ge-0/0/1', 'input', 'VENDEG-BE')];
  var SZERVER = [sz('SZERVER-BE', 'WEB', 'from destination-address ' + WEB + '/32'), sz('SZERVER-BE', 'WEB', 'from protocol tcp'), sz('SZERVER-BE', 'WEB', 'from destination-port [ http https ]'), sz('SZERVER-BE', 'WEB', 'then accept'),
    sz('SZERVER-BE', 'DNS', 'from source-address 192.168.0.0/16'), sz('SZERVER-BE', 'DNS', 'from destination-address ' + DNS + '/32'), sz('SZERVER-BE', 'DNS', 'from protocol udp'), sz('SZERVER-BE', 'DNS', 'from destination-port domain'), sz('SZERVER-BE', 'DNS', 'then accept'),
    sz('SZERVER-BE', 'ADMIN', 'from source-address 192.168.10.10/32'), sz('SZERVER-BE', 'ADMIN', 'then accept'),
    sz('SZERVER-BE', 'TCP-VALASZ', 'from protocol tcp'), sz('SZERVER-BE', 'TCP-VALASZ', 'from tcp-established'), sz('SZERVER-BE', 'TCP-VALASZ', 'then accept'),
    sz('SZERVER-BE', 'DNS-VALASZ', 'from protocol udp'), sz('SZERVER-BE', 'DNS-VALASZ', 'from source-port domain'), sz('SZERVER-BE', 'DNS-VALASZ', 'from destination-address ' + DNS + '/32'), sz('SZERVER-BE', 'DNS-VALASZ', 'then accept'),
    sz('SZERVER-BE', 'PING-VALASZ', 'from protocol icmp'), sz('SZERVER-BE', 'PING-VALASZ', 'from icmp-type echo-reply'), sz('SZERVER-BE', 'PING-VALASZ', 'then accept'),
    sz('SZERVER-BE', 'TILT', 'then count TILTOTT'), sz('SZERVER-BE', 'TILT', 'then discard'), ifsz('ge-0/0/2', 'output', 'SZERVER-BE')];
  var KEZELES = [sz('KEZELES', 'ADMIN', 'from source-address 192.168.10.10/32'), sz('KEZELES', 'ADMIN', 'from protocol tcp'), sz('KEZELES', 'ADMIN', 'from destination-port [ telnet ssh ]'), sz('KEZELES', 'ADMIN', 'then accept'),
    sz('KEZELES', 'TILT', 'from protocol tcp'), sz('KEZELES', 'TILT', 'from destination-port [ telnet ssh ]'), sz('KEZELES', 'TILT', 'then reject'),
    sz('KEZELES', 'EGYEB', 'then accept'), ifsz('lo0', 'input', 'KEZELES')];

  function SZ(forras, cel, proto, port, vart) {
    var c = { tipus: 'szures', eszkoz: 'R1', forras: forras, cel: cel, proto: proto, vart: vart };
    if (port) c.port = port;
    return c;
  }
  function IF(port, irany, nev) { return { tipus: 'acl-interfesz', eszkoz: 'R1', port: port, irany: irany, nev: nev }; }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var p = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + p, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + p, miert: miert, be: be, kesz: kesz } };
  }
  var lepesek = [
    L('R1', 'Nézd meg R1 interfészeit: most még nincs rajtuk szűrő', ['show interfaces terse'], 'ge-0/0/0 az IRODA, ge-0/0/1 a VENDEG, ge-0/0/2 a SZERVER, ge-0/0/3 a szolgáltató felé.', P('R1', 'show interfaces terse'), 'show interfaces terse'),
    L('VENDEG-PC', 'Próbáld ki a vendéggépről a webszervert', ['telnet ' + WEB + ' 80'], 'Létrejön a TCP-kapcsolat: most még a vendég-wifi is eléri a szervereket.', P('VENDEG-PC', 'telnet ' + WEB), 'telnet <cím> 80'),
    L('R1', 'Első szűrő: a VENDEG hálózat ne érje el a szervereket (SZERVER-KI, a ge-0/0/2 kimenetén)', ['configure'].concat(ELSO, ['commit']),
      'A szűrő termekből áll, felülről lefelé az első egyező dönt. A végén rejtett discard van, ezért kell a MASOK term. A `reject` ICMP-üzenettel jelez, a `discard` csendben dob el.',
      [IF('ge-0/0/2', 'out', 'SZERVER-KI'), SZ('192.168.20.{V}', WEB, 'tcp', 80, false), SZ('192.168.10.{I}', WEB, 'tcp', 80, true)], 'firewall family inet filter … term …, majd az interfészen filter output …'),
    L('VENDEG-PC', 'Próbáld ki a vendéggépről a ping-et a szerverre', ['ping ' + WEB], 'A `reject` miatt „Destination net unreachable” jön vissza.', P('VENDEG-PC', 'ping ' + WEB), 'ping <cím>'),
    L('R1', 'Nézd meg a számlálót', ['run show firewall'], 'A `then count` számolja, hány csomag esett a termre.', P('R1', 'show firewall'), 'run show firewall'),
    L('R1', 'Pontosítunk: vedd le az első szűrőt, és tegyél a vendégek interfészére befelé egy VENDEG-BE szűrőt (DNS és az átjáró pingje szabad, a belső hálózatok tilosak, az internet szabad)',
      ['delete interfaces ge-0/0/2 unit 0 family inet filter', 'delete firewall family inet filter SZERVER-KI'].concat(VENDEG, ['commit']),
      'A forráshoz közel szűrünk. A két kivétel a tiltás ELŐTT van; az átjáró (192.168.20.1) is a 192.168.0.0/16-ban van.',
      [{ tipus: 'acl-nincs', eszkoz: 'R1', port: 'ge-0/0/2', irany: 'out' }, IF('ge-0/0/1', 'in', 'VENDEG-BE'), SZ('192.168.20.{V}', DNS, 'udp', 53, true), SZ('192.168.20.{V}', WEB, 'tcp', 80, false), SZ('192.168.20.{V}', NET, 'icmp', null, true)],
      'delete … filter, majd termek: DNS, ATJARO, BELSO, INTERNET'),
    L('VENDEG-PC', 'A vendéggépen működik a névfeloldás?', ['nslookup web.ceg.lan ' + DNS], 'Igen: a DNS term engedi.', P('VENDEG-PC', 'nslookup web.ceg.lan'), 'nslookup <név> <szerver>'),
    L('VENDEG-PC', 'És a webszerver?', ['telnet ' + WEB + ' 80'], 'Nem: a BELSO term elutasítja, már a ge-0/0/1-en.', P('VENDEG-PC', 'telnet ' + WEB), 'telnet <cím> 80'),
    L('R1', 'Védd a SZERVER hálózatot mindenki ellen (SZERVER-BE, a ge-0/0/2 kimenetén): web mindenkinek, DNS belülről, az ADMIN-PC mindent, a válaszok jöhetnek, minden más tilos',
      SZERVER.concat(['commit']),
      'A szűrő nem emlékszik a kapcsolatokra, ezért a szerverek saját kapcsolatainak válaszait külön termek engedik (`tcp-established`, DNS-forrásport, echo-reply).',
      [IF('ge-0/0/2', 'out', 'SZERVER-BE'), SZ('192.168.10.{I}', WEB, 'tcp', 80, true), SZ('192.168.10.{I}', WEB, 'icmp', null, false), SZ('192.168.10.10', WEB, 'icmp', null, true), SZ(NET, WEB, 'tcp', 80, true)],
      'Termek: WEB, DNS, ADMIN, TCP-VALASZ, DNS-VALASZ, PING-VALASZ, TILT'),
    L('IRODA-PC', 'Az irodai gépről pingeld meg a webszervert', ['ping ' + WEB], 'Tiltva: a TILT term csendben eldobja (discard), ezért „Request timed out”.', P('IRODA-PC', 'ping ' + WEB), 'ping <cím>'),
    L('ADMIN-PC', 'Az ADMIN-PC-ről ugyanez', ['ping ' + WEB], 'Megy: az ADMIN term mindent enged.', P('ADMIN-PC', 'ping ' + WEB), 'ping <cím>'),
    L('NET', 'Az internetes szerverről próbáld ki a céges weboldalt', ['telnet ' + WEB + ' 80'], 'Megy: a web közzétett szolgáltatás.', P('NET', 'telnet ' + WEB), 'telnet <cím> 80'),
    L('R1', 'Végül a router kezelése: telnetet és SSH-t csak az ADMIN-PC kaphasson (KEZELES szűrő a lo0 bemenetén)', KEZELES.concat(['commit']),
      'Junosban a lo0 bemeneti szűrője MINDEN, magának a routernek szóló csomagra hat, bármelyik porton érkezik. Ezért kell a végére az EGYEB term, különben a ping és minden más is elakadna.',
      [SZ('192.168.10.{I}', '192.168.10.1', 'tcp', 23, false), SZ('192.168.10.10', '192.168.10.1', 'tcp', 23, true)], 'set interfaces lo0 unit 0 family inet filter input KEZELES'),
    L('IRODA-PC', 'Próbáld ki az irodai gépről a router telnetjét', ['telnet 192.168.10.1'], 'Elutasítva. Az ADMIN-PC-ről működne.', P('IRODA-PC', 'telnet 192.168.10.1'), 'telnet <cím>'),
    L('R1', 'Nézd meg a szűrőket a konfigurációban', ['run show configuration firewall'], 'A termek a létrehozás sorrendjében látszanak: ez a kiértékelés sorrendje.', P('R1', 'show configuration firewall'), 'run show configuration firewall'),
  ];
  var ELL = { hol: 'ellenorzes', szoveg: 'Kész! Kattints az Ellenőrzés gombra.', miert: 'Az ellenőrző valódi forgalommal is kipróbálja a szabályzatot.', kesz: { tipus: 'ellenorzes' } };
  var probak = mt.celok.filter(function (c) { return c.tipus.indexOf('mt-') !== 0; });
  function G(c, sz2) { c.szoveg = sz2; return c; }
  f.gyartok.juniper = {
    cim: 'Szűrés Juniperen: tűzfalszűrők és a router védelme',
    leiras: [
      'Egy cég routeréhez (R1, Juniper) négy hálózat csatlakozik: az IRODA (ge-0/0/0; benne az ADMIN-PC és egy irodai gép), a VENDEG (ge-0/0/1), a SZERVER (ge-0/0/2: webszerver és DNS-szerver) és a szolgáltató (ge-0/0/3), mögötte az internet egy szerverrel (NET).',
      'Most a router mindent átenged. Tűzfalszűrőkkel (firewall filter) szabályozd a forgalmat, és védd a router kezelését.',
      'A gépeken próbálgathatsz: ping, telnet <cím> <port> és nslookup <név> <szerver>.',
    ],
    lepesek: lepesek.map(function (x) { return x.teendo; }),
    bemutato: lepesek.map(function (x) { return x.demo; }).concat([ELL]),
    topologia: topo,
    kiindulo: Object.assign({}, mt.kiindulo, { R1: { parancsok: R1 } }),
    celok: [G(IF('ge-0/0/1', 'in', 'VENDEG-BE'), 'R1: VENDEG-BE szűrő a ge-0/0/1 bemenetén'), G(IF('ge-0/0/2', 'out', 'SZERVER-BE'), 'R1: SZERVER-BE szűrő a ge-0/0/2 kimenetén')].concat(probak),
    magyarazat: [f.magyarazat[0],
      { cim: 'Tűzfalszűrő Junosban', szoveg: [
        'A szűrő `firewall family inet filter <név>` alatt van, termekből áll. Egy termben a `from` feltételeknek mind teljesülniük kell; a `then` mondja meg a teendőt: `accept`, `discard` (csendben eldob), `reject` (ICMP-t küld), `count`.',
        'A termek sorrendben futnak, az első egyező dönt, a végén rejtett discard áll. Az interfészen `family inet filter input|output <név>` kapcsolja be.',
        'Ellenőrzés: `show firewall`, `show configuration firewall`.'] },
      { cim: 'A router védelme: lo0', szoveg: ['A Cisco `access-class` helyett Junosban a lo0 bemeneti szűrője védi magát a routert. Vigyázz: mindenre hat, amit a routernek küldenek (ping, DHCP, útválasztó protokollok), ezért ezeket engedni kell.'] },
      { cim: 'Jelölt konfiguráció', szoveg: ['A `set` és `delete` sorok csak a jelölt konfigurációt írják, a `commit` érvényesíti. Ez tűzfalnál különösen hasznos: félkész szűrő soha nem lép életbe.'] },
    ],
  };
}(typeof window !== 'undefined' ? window : globalThis));
