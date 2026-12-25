/*
 * Haloszim feladat: Tűzfal a peremrouteren – zónák és állapotkövetés (zbf-gyak)
 *
 * Ugyanaz a lab, mint az acl-gyak-ban (R1 négy hálózattal: IRODA, VENDEG, SZERVER/DMZ, ISP + internet), de most
 * állapotkövető tűzfallal: Ciscón a Zone-Based Policy Firewall (zone security, class-map / policy-map type inspect,
 * zone-pair, zone-member), MikroTiken ugyanez a gondolat interfészlistákkal („zónák”) és a forward lánc
 * connection-state szabályaival. A szabályzat (honnan hová mehet) a weboldal „Tűzfal-szabályok a peremrouteren”
 * leckéjének táblázata; a lecke szövegét nem használjuk.
 *
 * Céltípusok: lásd feladatok/acl-gyak.js és src/feladat/ellenorzo-tuzfal.js (zona, zona-letezik, zbf-osztaly,
 * zbf-szabalyzat, zbf-par, mt-zaro, szures, tcp, dns). Véletlen változatban az irodai gép (I) és a vendéggép (V)
 * címének utolsó bájtja változik.
 */
(function (g) {
  var WEB = '192.168.30.10';
  var DNS = '192.168.30.11';
  var NET = '198.51.100.80';
  var IRODA = '192.168.10.{I}';
  var VENDEG = '192.168.20.{V}';

  var VEGPONTOK = {
    WEB: { ip: WEB, maszk: '255.255.255.0', atjaro: '192.168.30.1', szolgaltatasok: [{ proto: 'tcp', port: 80, nev: 'HTTP' }, { proto: 'tcp', port: 443, nev: 'HTTPS' }] },
    DNS: {
      ip: DNS, maszk: '255.255.255.0', atjaro: '192.168.30.1',
      szolgaltatasok: [{ proto: 'udp', port: 53, nev: 'DNS', rekordok: { 'web.ceg.lan': WEB, 'dns.ceg.lan': DNS, 'www.pelda.hu': NET } }],
    },
    NET: { ip: NET, maszk: '255.255.255.0', atjaro: '198.51.100.1', szolgaltatasok: [{ proto: 'tcp', port: 80, nev: 'HTTP' }, { proto: 'tcp', port: 443, nev: 'HTTPS' }] },
    'ADMIN-PC': { ip: '192.168.10.10', maszk: '255.255.255.0', atjaro: '192.168.10.1', dns: DNS },
    'IRODA-PC': { ip: IRODA, maszk: '255.255.255.0', atjaro: '192.168.10.1', dns: DNS },
    'VENDEG-PC': { ip: VENDEG, maszk: '255.255.255.0', atjaro: '192.168.20.1', dns: DNS },
  };

  var CIMTERV = [
    { eszkoz: 'ADMIN-PC', interfesz: 'Fa0', ip: '192.168.10.10/24', atjaro: '192.168.10.1', hova: 'BELSO zóna (IRODA)' },
    { eszkoz: 'IRODA-PC', interfesz: 'Fa0', ip: IRODA + '/24', atjaro: '192.168.10.1', hova: 'BELSO zóna (IRODA)' },
    { eszkoz: 'VENDEG-PC', interfesz: 'Fa0', ip: VENDEG + '/24', atjaro: '192.168.20.1', hova: 'VENDEG zóna' },
    { eszkoz: 'WEB', interfesz: 'Fa0', ip: WEB + '/24', atjaro: '192.168.30.1', hova: 'DMZ – webszerver (TCP 80, 443)' },
    { eszkoz: 'DNS', interfesz: 'Fa0', ip: DNS + '/24', atjaro: '192.168.30.1', hova: 'DMZ – DNS-szerver (UDP 53)' },
    { eszkoz: 'NET', interfesz: 'Fa0', ip: NET + '/24', atjaro: '198.51.100.1', hova: 'KULSO – egy internetes webszerver' },
  ];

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
        { x: 900, y: 150, szoveg: 'KULSO (internet)\n198.51.100.0/24', halvany: true },
        { x: 560, y: 175, igazit: 'start', szoveg: '203.0.113.0/30' },
        { x: 175, y: 615, szoveg: 'BELSO – 192.168.10.0/24', halvany: true },
        { x: 500, y: 615, szoveg: 'VENDEG – 192.168.20.0/24', halvany: true },
        { x: 815, y: 615, szoveg: 'DMZ – 192.168.30.0/24', halvany: true },
      ],
    };
  }

  function kiindulo(r1, ispPort, soros) {
    var portok = { 'GigabitEthernet0/0/0': { ip: '198.51.100.1', maszk: '255.255.255.0', leiras: 'internet' } };
    portok[ispPort] = { ip: '203.0.113.2', maszk: '255.255.255.252', leiras: 'ugyfel: R1' };
    if (soros) portok[ispPort].orajel = 2000000;
    var k = { R1: r1, ISP: { portok: portok, statikus: [{ halozat: '192.168.0.0', maszk: '255.255.0.0', kovetkezo: '203.0.113.1' }] } };
    for (var n in VEGPONTOK) k[n] = VEGPONTOK[n];
    return k;
  }

  var SZ = function (forras, cel, proto, port, vart) {
    var c = { tipus: 'szures', eszkoz: 'R1', forras: forras, cel: cel, proto: proto, vart: vart };
    if (port) c.port = port;
    return c;
  };

  /** A szabályzat próbái – mindkét gyártónál ugyanazok. */
  function celok(allapot) {
    return allapot.concat([
      { tipus: 'ping', honnan: 'IRODA-PC', ip: NET, vart: true, szoveg: 'BELSO → KULSO: az irodából az internet elérhető (ping)' },
      { tipus: 'tcp', honnan: 'IRODA-PC', ip: NET, port: 80, vart: true, szoveg: 'BELSO → KULSO: az irodából az internetes web elérhető' },
      { tipus: 'ping', honnan: 'NET', ip: IRODA, vart: false, ellenproba: true, szoveg: 'Ellenpróba: az internetről az irodai gép NEM érhető el' },
      { tipus: 'ping', honnan: 'VENDEG-PC', ip: NET, vart: true, szoveg: 'VENDEG → KULSO: a vendégek elérik az internetet' },
      { tipus: 'ping', honnan: 'VENDEG-PC', ip: IRODA, vart: false, ellenproba: true, szoveg: 'Ellenpróba: a vendégek NEM érik el az irodát' },
      { tipus: 'dns', honnan: 'VENDEG-PC', szerver: DNS, nev: 'www.pelda.hu', vart: true, szoveg: 'VENDEG → DMZ: a vendégek használhatják a DNS-szervert' },
      { tipus: 'tcp', honnan: 'VENDEG-PC', ip: WEB, port: 80, vart: false, ellenproba: true, szoveg: 'Ellenpróba: a vendégek NEM érik el a belső webszervert' },
      { tipus: 'tcp', honnan: 'IRODA-PC', ip: WEB, port: 80, vart: true, szoveg: 'BELSO → DMZ: az irodából a webszerver elérhető' },
      { tipus: 'ping', honnan: 'IRODA-PC', ip: WEB, vart: true, szoveg: 'BELSO → DMZ: az irodából a szerverek pingelhetők' },
      { tipus: 'tcp', honnan: 'NET', ip: WEB, port: 80, vart: true, szoveg: 'KULSO → DMZ: az internetről a webszerver elérhető (közzétett szolgáltatás)' },
      { tipus: 'ping', honnan: 'NET', ip: WEB, vart: false, ellenproba: true, szoveg: 'Ellenpróba: az internetről a szerverek NEM pingelhetők' },
      { tipus: 'ping', honnan: 'WEB', ip: IRODA, vart: false, ellenproba: true, szoveg: 'Ellenpróba: a DMZ-ből NEM lehet az irodába kapcsolódni' },
    ]);
  }

  var VALTOZOK = {
    I: { tipus: 'szam', alap: 5, min: 20, max: 99 },
    V: { tipus: 'szam', alap: 15, min: 20, max: 99 },
  };

  var SZABALYZAT = 'A szabályzat (sor = honnan, oszlop = hová): BELSO → KULSO minden (állapotkövetéssel), BELSO → DMZ web, DNS és ping, '
    + 'VENDEG → KULSO minden, VENDEG → DMZ csak a DNS, KULSO → DMZ csak a webszerver (80, 443), DMZ → KULSO web és DNS (frissítés, '
    + 'névfeloldás). Minden más tilos – és a válaszok maguktól visszajutnak, mert a tűzfal követi a kapcsolatokat.';

  var LECKE = 'A weboldal leckéi: „Tűzfal-szabályok a peremrouteren: ACL, ZBF és IPv6” (Cisco), „MikroTik – tűzfal” és „MikroTik – haladó tűzfal”. '
    + 'Ez a labor a lecke szabályzatát építi fel valódi forgalommal kipróbálva – a leckék szövegét nem ismétli.';

  // =========================================================================
  // Cisco: Zone-Based Policy Firewall
  // =========================================================================

  var CISCO = { wan: 'Serial0/1/0', ispPort: 'Serial0/1/0', soros: true, iroda: 'GigabitEthernet0/0/0', vendeg: 'GigabitEthernet0/0/1', szerver: 'GigabitEthernet0/0/2' };
  var CISCO_R1 = {
    portok: {
      'GigabitEthernet0/0/0': { ip: '192.168.10.1', maszk: '255.255.255.0', leiras: 'BELSO' },
      'GigabitEthernet0/0/1': { ip: '192.168.20.1', maszk: '255.255.255.0', leiras: 'VENDEG' },
      'GigabitEthernet0/0/2': { ip: '192.168.30.1', maszk: '255.255.255.0', leiras: 'DMZ' },
      'Serial0/1/0': { ip: '203.0.113.1', maszk: '255.255.255.252', leiras: 'KULSO (ISP)' },
    },
    statikus: [{ halozat: '0.0.0.0', maszk: '0.0.0.0', kovetkezo: '203.0.113.2' }],
  };

  var ZONAK = ['zone security BELSO', 'zone security VENDEG', 'zone security DMZ', 'zone security KULSO', 'exit'];
  var OSZTALYOK = [
    'class-map type inspect match-any CM-MINDEN', 'match protocol tcp', 'match protocol udp', 'match protocol icmp',
    'class-map type inspect match-any CM-WEB-DNS', 'match protocol http', 'match protocol https', 'match protocol dns', 'match protocol icmp',
    'ip access-list extended ACL-DNSSZERVER', 'permit udp any host ' + DNS + ' eq domain',
    'ip access-list extended ACL-WEBSZERVER', 'permit tcp any host ' + WEB + ' eq www', 'permit tcp any host ' + WEB + ' eq 443',
    'class-map type inspect match-all CM-VENDEG-DNS', 'match access-group name ACL-DNSSZERVER',
    'class-map type inspect match-all CM-KULSO-WEB', 'match access-group name ACL-WEBSZERVER', 'exit',
  ];
  var SZABALYZATOK = [
    'policy-map type inspect PM-KIFELE', 'class type inspect CM-MINDEN', 'inspect', 'class class-default', 'drop',
    'policy-map type inspect PM-WEB-DNS', 'class type inspect CM-WEB-DNS', 'inspect', 'class class-default', 'drop log',
    'policy-map type inspect PM-VENDEG-DNS', 'class type inspect CM-VENDEG-DNS', 'inspect', 'class class-default', 'drop log',
    'policy-map type inspect PM-KULSO-WEB', 'class type inspect CM-KULSO-WEB', 'inspect', 'class class-default', 'drop log', 'exit', 'exit',
  ];
  var PAROK = [
    ['BELSO-KULSO', 'BELSO', 'KULSO', 'PM-KIFELE'],
    ['VENDEG-KULSO', 'VENDEG', 'KULSO', 'PM-KIFELE'],
    ['BELSO-DMZ', 'BELSO', 'DMZ', 'PM-WEB-DNS'],
    ['DMZ-KULSO', 'DMZ', 'KULSO', 'PM-WEB-DNS'],
    ['VENDEG-DMZ', 'VENDEG', 'DMZ', 'PM-VENDEG-DNS'],
    ['KULSO-DMZ', 'KULSO', 'DMZ', 'PM-KULSO-WEB'],
  ];
  var PAR_PARANCSOK = [];
  PAROK.forEach(function (p) {
    PAR_PARANCSOK.push('zone-pair security ' + p[0] + ' source ' + p[1] + ' destination ' + p[2], 'service-policy type inspect ' + p[3]);
  });
  PAR_PARANCSOK.push('exit');
  var TAGOK = [
    'interface g0/0/0', 'zone-member security BELSO', 'interface g0/0/1', 'zone-member security VENDEG',
    'interface g0/0/2', 'zone-member security DMZ', 'interface s0/1/0', 'zone-member security KULSO',
  ];

  var CISCO_LEPESEK = [
    {
      cel: 'Nézd meg a kiinduló helyzetet: R1-en nincs tűzfal, ezért az internetről (NET) az irodai gép is elérhető – ezt kell megszüntetni.',
      parancsok: 'NET-en: `ping ' + IRODA + '`; R1-en: `enable`, `show zone security` (csak a self zóna van)',
      tippek: ['A NET egy szerver „az interneten”: a szolgáltató routerén (ISP) túl van, a 198.51.100.0/24-ben.'],
    },
    {
      cel: 'Hozd létre a négy zónát: BELSO, VENDEG, DMZ és KULSO.',
      parancsok: '`configure terminal`, `zone security BELSO`, `zone security VENDEG`, `zone security DMZ`, `zone security KULSO`',
      tippek: ['A zóna csak egy név – amíg egy interfész sincs benne, semmit nem szűr.'],
    },
    {
      cel: 'Írd meg a válogatókat (class-map type inspect): CM-MINDEN (tcp, udp, icmp), CM-WEB-DNS (http, https, dns, icmp), valamint két ACL-alapút: '
        + 'CM-VENDEG-DNS (csak a DNS-szerver UDP 53) és CM-KULSO-WEB (csak a webszerver 80-as és 443-as portja).',
      parancsok: '`class-map type inspect match-any CM-MINDEN`, `match protocol tcp` …; az ACL-esekhez előbb `ip access-list extended ACL-DNSSZERVER` / '
        + '`ACL-WEBSZERVER`, aztán `class-map type inspect match-all CM-VENDEG-DNS`, `match access-group name ACL-DNSSZERVER`',
      tippek: ['match-any: bármelyik feltétel elég; match-all: mindegyiknek teljesülnie kell (ez az alapérték).'],
    },
    {
      cel: 'Írd meg a szabályzatokat (policy-map type inspect): PM-KIFELE, PM-WEB-DNS, PM-VENDEG-DNS, PM-KULSO-WEB – mindegyikben a saját osztály '
        + '„inspect”, a class-default pedig „drop” (a kifelé menőn kívül naplózva: drop log).',
      parancsok: '`policy-map type inspect PM-KIFELE`, `class type inspect CM-MINDEN`, `inspect`, `class class-default`, `drop` – és a többi ugyanígy',
      tippek: ['inspect = engedd és kövesd az állapotát (a válasz magától visszajut); pass = engedd követés nélkül; drop = dobd el.'],
    },
    {
      cel: 'Kösd a szabályzatokat irányokhoz (zone-pair): BELSO→KULSO és VENDEG→KULSO: PM-KIFELE; BELSO→DMZ és DMZ→KULSO: PM-WEB-DNS; '
        + 'VENDEG→DMZ: PM-VENDEG-DNS; KULSO→DMZ: PM-KULSO-WEB.',
      parancsok: '`zone-pair security BELSO-KULSO source BELSO destination KULSO`, `service-policy type inspect PM-KIFELE` – és a többi',
      tippek: ['A „tilos” irányokhoz (pl. KULSO→BELSO) nem kell semmit írni: két zóna között alapból semmi nem mehet át.'],
    },
    {
      cel: 'Utolsóként sorold zónába az interfészeket – ezzel kapcsol be a szűrés. Próbáld ki a szabályzatot, és nézd meg az állapottáblát.',
      parancsok: '`interface g0/0/0`, `zone-member security BELSO` (G0/0/1: VENDEG, G0/0/2: DMZ, S0/1/0: KULSO); IRODA-PC: `telnet ' + NET + ' 80`; '
        + 'R1: `show policy-map type inspect zone-pair sessions`; NET: `ping ' + IRODA + '`. Végül: Ellenőrzés.',
      tippek: [
        'Ha az interfészeket a szabályzat előtt sorolod be, a szabályzat megírásáig minden áll – ezért ez az utolsó lépés.',
        'Egy zónába nem sorolt interfész nem tud forgalmazni a zónában lévőkkel.',
      ],
    },
  ];

  var CISCO_BEMUTATO = [
    {
      hol: 'terminal', eszkoz: 'NET',
      szoveg: 'Kezdjük egy kellemetlen próbával: az internetes gépről (NET) pingeld az irodai gépet: `ping -n 2 ' + IRODA + '`.',
      miert: 'Válaszol – vagyis az internetről bárki elérné az iroda gépeit. (A valóságban a NAT ezt részben eltakarja, de a NAT nem tűzfal.) '
        + 'Az ACL-ekkel ezt csak „lyukasan” lehetne megoldani (established, forrásport); most állapotkövető tűzfalat építünk.',
      be: ['ping -n 2 ' + IRODA],
      kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['ping', '-n', '2', IRODA] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'R1-en: `enable`, `configure terminal`, majd a zónák: `zone security BELSO`, `zone security VENDEG`, `zone security DMZ`, `zone security KULSO`, `exit`.',
      miert: 'A ZBF a forgalmat zónák között szűri. Egy zónán belül (két interfész ugyanabban a zónában) minden szabad; két zóna között alapból semmi. '
        + 'Van egy beépített zóna is, a „self”: maga a router.',
      be: ['enable', 'configure terminal'].concat(ZONAK),
      kesz: [
        { tipus: 'zona-letezik', eszkoz: 'R1', zona: 'BELSO' }, { tipus: 'zona-letezik', eszkoz: 'R1', zona: 'VENDEG' },
        { tipus: 'zona-letezik', eszkoz: 'R1', zona: 'DMZ' }, { tipus: 'zona-letezik', eszkoz: 'R1', zona: 'KULSO' },
      ],
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A válogatók: `class-map type inspect match-any CM-MINDEN` (`match protocol tcp`, `udp`, `icmp`), `class-map type inspect match-any CM-WEB-DNS` '
        + '(`match protocol http`, `https`, `dns`, `icmp`), két ACL (`ip access-list extended ACL-DNSSZERVER`: `permit udp any host ' + DNS + ' eq domain`; '
        + '`ACL-WEBSZERVER`: a webszerver 80-as és 443-as portja), végül `class-map type inspect match-all CM-VENDEG-DNS` (`match access-group name ACL-DNSSZERVER`) '
        + 'és `class-map type inspect match-all CM-KULSO-WEB` (`match access-group name ACL-WEBSZERVER`).',
      miert: 'A class-map dönti el, MILYEN forgalomról van szó. A match protocol a protokollt (és a jól ismert portot) nézi; ha a címzett is számít, '
        + 'egy ACL válogat – itt az ACL nem szűr, csak kiválaszt (permit = beletartozik az osztályba).',
      be: OSZTALYOK,
      kesz: [
        { tipus: 'zbf-osztaly', eszkoz: 'R1', nev: 'CM-MINDEN' }, { tipus: 'zbf-osztaly', eszkoz: 'R1', nev: 'CM-WEB-DNS' },
        { tipus: 'zbf-osztaly', eszkoz: 'R1', nev: 'CM-VENDEG-DNS' }, { tipus: 'zbf-osztaly', eszkoz: 'R1', nev: 'CM-KULSO-WEB' },
      ],
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A szabályzatok: `policy-map type inspect PM-KIFELE`, `class type inspect CM-MINDEN`, `inspect`, `class class-default`, `drop` – majd ugyanígy '
        + 'PM-WEB-DNS (CM-WEB-DNS), PM-VENDEG-DNS (CM-VENDEG-DNS) és PM-KULSO-WEB (CM-KULSO-WEB), ezekben `drop log`-gal.',
      miert: 'A policy-map dönti el, MIT tegyünk az osztállyal: inspect (engedd és kövesd az állapotát), pass (engedd követés nélkül) vagy drop. '
        + 'A class class-default a szabályzat „rejtett tiltása”: ami egyik osztályba sem esett. A prompt (config-pmap-c)# – egy osztályon belül vagyunk.',
      be: SZABALYZATOK,
      kesz: [
        { tipus: 'zbf-szabalyzat', eszkoz: 'R1', nev: 'PM-KIFELE' }, { tipus: 'zbf-szabalyzat', eszkoz: 'R1', nev: 'PM-WEB-DNS' },
        { tipus: 'zbf-szabalyzat', eszkoz: 'R1', nev: 'PM-VENDEG-DNS' }, { tipus: 'zbf-szabalyzat', eszkoz: 'R1', nev: 'PM-KULSO-WEB' },
      ],
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Az irányok: `zone-pair security BELSO-KULSO source BELSO destination KULSO`, `service-policy type inspect PM-KIFELE` – és sorban: VENDEG-KULSO '
        + '(PM-KIFELE), BELSO-DMZ (PM-WEB-DNS), DMZ-KULSO (PM-WEB-DNS), VENDEG-DMZ (PM-VENDEG-DNS), KULSO-DMZ (PM-KULSO-WEB).',
      miert: 'Egy zone-pair egy IRÁNY (forrás → cél). A válaszokhoz nem kell fordított pár: az inspect felírja a kapcsolatot, és a válasz ehhez a bejegyzéshez '
        + 'illeszkedve jut vissza. A tilos irányokhoz (KULSO→BELSO, VENDEG→BELSO, DMZ→BELSO …) nem írunk semmit.',
      be: PAR_PARANCSOK,
      kesz: PAROK.map(function (p) { return { tipus: 'zbf-par', eszkoz: 'R1', forras: p[1], cel: p[2], szabalyzat: p[3] }; }),
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Most az utolsó lépés: az interfészek a zónákba. `interface g0/0/0`, `zone-member security BELSO`, `interface g0/0/1`, `zone-member security VENDEG`, '
        + '`interface g0/0/2`, `zone-member security DMZ`, `interface s0/1/0`, `zone-member security KULSO`.',
      miert: 'Ez kapcsolja be a szűrést. Ha ezzel kezdted volna, a szabályzat megírásáig minden forgalom állt volna (két zóna között alapból semmi). '
        + 'Ugyanezért: ha egy interfész kimarad, az a zónás interfészekkel nem tud forgalmazni.',
      be: TAGOK,
      kesz: [
        { tipus: 'zona', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', zona: 'BELSO' }, { tipus: 'zona', eszkoz: 'R1', port: 'GigabitEthernet0/0/1', zona: 'VENDEG' },
        { tipus: 'zona', eszkoz: 'R1', port: 'GigabitEthernet0/0/2', zona: 'DMZ' }, { tipus: 'zona', eszkoz: 'R1', port: 'Serial0/1/0', zona: 'KULSO' },
        SZ(NET, IRODA, 'icmp', null, false), SZ(IRODA, NET, 'tcp', 80, true),
      ],
    },
    {
      hol: 'terminal', eszkoz: 'IRODA-PC',
      szoveg: 'Az irodai gépről nyiss egy kapcsolatot az internetes webszerverhez: `telnet ' + NET + ' 80`.',
      miert: 'BELSO → KULSO, PM-KIFELE, CM-MINDEN (tcp): inspect. A tűzfal felírja a kapcsolatot, és a SYN-ACK válasz – amelyre nincs szabály – a bejegyzés '
        + 'alapján bejut. A kapcsolat egy percig nyitva marad: nézzük meg a routeren!',
      be: ['telnet ' + NET + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'IRODA-PC', szavak: ['telnet', NET, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Az állapottábla: `do show policy-map type inspect zone-pair sessions`.',
      miert: 'A BELSO-KULSO zónapár CM-MINDEN osztályánál ott a kapcsolat: (' + IRODA + ':4915x)=>(' + NET + ':80) tcp SIS_OPEN – mikor jött létre, mikor '
        + 'volt rajta forgalom, és hány bájt ment oda-vissza. A többi zónapárnál a class-default drop számlálói látszanak.',
      be: ['do show policy-map type inspect zone-pair sessions'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'policy-map', 'type', 'inspect', 'zone-pair', 'sessions'] },
    },
    {
      hol: 'terminal', eszkoz: 'NET',
      szoveg: 'Az internetről újra: `ping ' + IRODA + '`.',
      miert: '„Request timed out”: KULSO → BELSO irányra nincs zónapár, és ehhez a pinghez nincs bejegyzés az állapottáblában – a ZBF csendben eldobja '
        + '(nem küld ICMP-tiltást, mint az ACL). A rajzon a ✕ a soros interfésznél van.',
      be: ['ping ' + IRODA],
      kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['ping', IRODA] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'A vendéggépről a névfeloldás: `nslookup www.pelda.hu ' + DNS + '`.',
      miert: 'VENDEG → DMZ, PM-VENDEG-DNS: az ACL-DNSSZERVER kiválasztja a DNS-szervernek szóló UDP 53-at – inspect, a válasz visszajut.',
      be: ['nslookup www.pelda.hu ' + DNS],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['nslookup', 'www.pelda.hu'] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'És a belső webszerver? `telnet ' + WEB + ' 80`.',
      miert: 'Nem megy: a VENDEG-DMZ szabályzatban csak a DNS van, a webkapcsolat a class-default „drop log” ágába esik. R1 konzolján: %FW-6-DROP_PKT '
        + '… on zone-pair VENDEG-DMZ class class-default. A telnet itt sokáig vár – a drop nem válaszol.',
      be: ['telnet ' + WEB + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['telnet', WEB, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'NET',
      szoveg: 'Az internetről a céges web: `telnet ' + WEB + ' 80`.',
      miert: 'Megy: KULSO → DMZ, PM-KULSO-WEB, a CM-KULSO-WEB (az ACL-WEBSZERVER) pontosan ezt választja ki. Egy ping viszont ugyanide már nem menne.',
      be: ['telnet ' + WEB + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['telnet', WEB, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Végül az áttekintés: `do show zone security`, majd `do show zone-pair security`.',
      miert: 'Az első a zónákat és a tagjaikat mutatja (a self zóna is ott van), a második az irányokat a szabályzatukkal.',
      be: ['do show zone security', 'do show zone-pair security'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'zone-pair', 'security'] },
    },
    {
      hol: 'ellenorzes',
      szoveg: 'Kész! Kattints az Ellenőrzés gombra.',
      miert: 'Az ellenőrző megnézi a zónákat és a zónapárokat, és valódi forgalommal kipróbálja a teljes szabályzatot, ellenpróbákkal – például hogy '
        + 'az internetről és a DMZ-ből tényleg nem lehet az irodába jutni.',
      kesz: { tipus: 'ellenorzes' },
    },
  ];

  var CISCO_MAGYARAZAT = [
    { cim: 'Miről szól ez a labor?', szoveg: [LECKE, SZABALYZAT] },
    {
      cim: 'Miért kevés az ACL a peremrouteren?',
      szoveg: [
        'Az ACL minden csomagot önmagában ítél meg, nem emlékszik. A belülről indított kapcsolatok válaszait ezért csak tágan lehet beengedni '
          + '(`established`: minden ACK-jelzős csomag; `permit udp any eq domain any`: bárki küldhet 53-as forrásporttal) – egy támadó ezeken át is bejuthat.',
        'Az állapotkövető tűzfal felírja a belülről induló kapcsolatokat egy állapottáblába (ki, kivel, milyen portokon, milyen állapotban), és kívülről '
          + 'csak azokat a csomagokat engedi be, amelyek egy ilyen bejegyzéshez tartoznak.',
      ],
    },
    {
      cim: 'A ZBF építőkockái',
      szoveg: [[
        'zone security – a zóna (BELSO, VENDEG, DMZ, KULSO; a beépített self = maga a router)',
        'class-map type inspect – MILYEN forgalom: match protocol …, vagy match access-group (ACL); match-any = VAGY, match-all = ÉS',
        'policy-map type inspect – MIT tegyünk vele: inspect / pass / drop [log]; a class class-default a „maradék” (alapból drop)',
        'zone-pair security … source … destination … – EGY IRÁNY, a service-policy type inspect köti hozzá a szabályzatot',
        'zone-member security – az interfész a zónába; ez kapcsolja be a szűrést – ezért mindig UTOLSÓ lépés',
      ]],
    },
    {
      cim: 'Szabályok, amelyeket a ZBF magától tud',
      szoveg: [[
        'Zónán belül minden szabad; két zóna között alapból semmi.',
        'Egy zónás és egy zóna nélküli interfész között sem megy semmi – minden forgalmazó interfészt be kell sorolni.',
        'A self zóna (a routernek szóló és a router által küldött forgalom: ping az átjáróra, SSH, OSPF) alapból szabad; csak egy kifejezett '
          + 'zone-pair (pl. source KULSO destination self) szűri – ilyenkor a saját kezelésedet és a routing protokollt is engedni kell.',
        'Az inspect miatt a válaszirányhoz nem kell zónapár; a pass-hoz igen (az nem követ állapotot).',
      ]],
    },
    {
      cim: 'Ellenőrzés',
      szoveg: [
        '`show zone security` – a zónák és a tagjaik; `show zone-pair security` – az irányok és a szabályzatuk; `show policy-map type inspect zone-pair` – '
          + 'osztályonként a számlálók; a végére írt `sessions` az állapottáblát mutatja (SIS_OPEN = élő kapcsolat).',
        'A drop log a konzolon %FW-6-DROP_PKT üzenetet ír: melyik zónapár, melyik osztály dobta el a csomagot.',
      ],
    },
    {
      cim: 'Ellenőrző kérdések',
      szoveg: [[
        'Mi a különbség az inspect és a pass között? (Az inspect követi az állapotot, a válasz magától visszajut; a pass-nál a válaszirányt külön kell engedni.)',
        'Kell-e zone-pair két, ugyanabban a zónában lévő interfész közé? (Nem: zónán belül minden szabad.)',
        'Miért utolsó lépés a zone-member? (Amint egy interfész zónába kerül, a zónák közötti forgalom tilos – a szabályzat nélkül minden állna.)',
        'Miért nem pingelhető az internetről a webszerver, ha a web elérhető? (A KULSO-DMZ szabályzat csak a CM-KULSO-WEB-et engedi; az ICMP a class-default-ba esik.)',
        'Mit csinál a ZBF egy kívülről jövő, kézzel gyártott ACK-csomaggal? (Eldobja: nincs hozzá bejegyzés az állapottáblában.)',
      ]],
    },
    {
      cim: 'A szimulátor és a valódi eszköz',
      szoveg: [
        'A szimulátor a ZBF lényegét modellezi: zónák, class-map (match protocol: tcp, udp, icmp és a gyakori alkalmazások – http, https, dns, ssh …; '
          + 'match access-group, match class-map), policy-map (inspect, pass, drop [log]), zone-pair (self is), állapottábla. A match protocol a jól '
          + 'ismert portot nézi, nem a tartalmat; nincs parameter-map, időzítő-hangolás, alkalmazásszintű vizsgálat (pl. FTP-adatcsatorna) és IPv6.',
        'A valódi IOS a hibaüzeneteit kissé más szöveggel adhatja (ezek ellenőrizendők). A Packet Tracerben a ZBF-hez biztonsági licenc kell (securityk9), '
          + 'és a match protocol után ott kevesebb protokoll választható.',
      ],
    },
    {
      cim: 'Próbáld ki!',
      szoveg: [[
        'Vedd ki az S0/1/0-t a KULSO zónából (`no zone-member security`): mi történik az irodai gép internetes pingjével? Miért?',
        'Írd át a PM-KIFELE-ben az inspect-et pass-ra: megy-e most az iroda pingje az internetre? (A válasznak nincs útja vissza.)',
        'Nyiss telnetet az irodából a NET-re, és közben nézd: `show policy-map type inspect zone-pair BELSO-KULSO sessions`.',
        'Tegyél be egy KULSO → self zónapárt egy csak ICMP-t engedő szabályzattal: pingelhető-e még kívülről a router soros címe?',
      ]],
    },
  ];

  var CISCO_CELOK = celok([
    { tipus: 'zona', eszkoz: 'R1', port: 'GigabitEthernet0/0/0', zona: 'BELSO', szoveg: 'G0/0/0 a BELSO zónában' },
    { tipus: 'zona', eszkoz: 'R1', port: 'GigabitEthernet0/0/1', zona: 'VENDEG', szoveg: 'G0/0/1 a VENDEG zónában' },
    { tipus: 'zona', eszkoz: 'R1', port: 'GigabitEthernet0/0/2', zona: 'DMZ', szoveg: 'G0/0/2 a DMZ zónában' },
    { tipus: 'zona', eszkoz: 'R1', port: 'Serial0/1/0', zona: 'KULSO', szoveg: 'S0/1/0 a KULSO zónában' },
    { tipus: 'zbf-par', eszkoz: 'R1', forras: 'BELSO', cel: 'KULSO', szoveg: 'Zónapár BELSO → KULSO, szabályzattal' },
    { tipus: 'zbf-par', eszkoz: 'R1', forras: 'KULSO', cel: 'DMZ', szoveg: 'Zónapár KULSO → DMZ, szabályzattal' },
  ]);

  // =========================================================================
  // MikroTik: zónák interfészlistákkal
  // =========================================================================

  var MT = { wan: 'ether1', ispPort: 'GigabitEthernet0/0/1', soros: false, iroda: 'ether2', vendeg: 'ether3', szerver: 'ether4' };
  var MT_R1 = {
    ipCimek: [
      { cim: '203.0.113.1/30', interfesz: 'ether1', komment: 'KULSO (ISP)' },
      { cim: '192.168.10.1/24', interfesz: 'ether2', komment: 'BELSO' },
      { cim: '192.168.20.1/24', interfesz: 'ether3', komment: 'VENDEG' },
      { cim: '192.168.30.1/24', interfesz: 'ether4', komment: 'DMZ' },
    ],
    mtUtak: [{ dst: '0.0.0.0/0', gateway: '203.0.113.2' }],
    parancsok: ['/system identity set name=R1'],
  };

  var MT_ZONAK = [
    '/interface list add name=BELSO', '/interface list add name=VENDEG', '/interface list add name=DMZ', '/interface list add name=KULSO',
    '/interface list member add list=BELSO interface=ether2', '/interface list member add list=VENDEG interface=ether3',
    '/interface list member add list=DMZ interface=ether4', '/interface list member add list=KULSO interface=ether1',
  ];
  var MT_ALAP = [
    '/ip firewall filter add chain=forward action=accept connection-state=established,related,untracked comment="ismert kapcsolatok"',
    '/ip firewall filter add chain=forward action=drop connection-state=invalid comment="ervenytelen"',
  ];
  var F = '/ip firewall filter add chain=forward action=accept connection-state=new ';
  var MT_PAROK = [
    F + 'in-interface-list=BELSO out-interface-list=KULSO comment="BELSO -> KULSO: minden"',
    F + 'in-interface-list=VENDEG out-interface-list=KULSO comment="VENDEG -> KULSO: minden"',
    F + 'in-interface-list=BELSO out-interface-list=DMZ protocol=tcp dst-port=80,443 comment="BELSO -> DMZ: web"',
    F + 'in-interface-list=BELSO out-interface-list=DMZ protocol=udp dst-port=53 comment="BELSO -> DMZ: DNS"',
    F + 'in-interface-list=BELSO out-interface-list=DMZ protocol=icmp comment="BELSO -> DMZ: ping"',
    F + 'in-interface-list=DMZ out-interface-list=KULSO protocol=tcp dst-port=80,443 comment="DMZ -> KULSO: web"',
    F + 'in-interface-list=DMZ out-interface-list=KULSO protocol=udp dst-port=53 comment="DMZ -> KULSO: DNS"',
    F + 'in-interface-list=VENDEG out-interface-list=DMZ protocol=udp dst-address=' + DNS + ' dst-port=53 comment="VENDEG -> DMZ: csak DNS"',
    F + 'in-interface-list=KULSO out-interface-list=DMZ protocol=tcp dst-address=' + WEB + ' dst-port=80,443 comment="KULSO -> DMZ: a webszerver"',
  ];
  var MT_ZARO = ['/ip firewall filter add chain=forward action=drop log=yes log-prefix=ZONA-DROP comment="minden mas tilos"'];

  var MT_LEPESEK = [
    {
      cel: 'Nézd meg a kiinduló helyzetet: R1-en nincs tűzfal, ezért az internetről (NET) az irodai gép is elérhető.',
      parancsok: 'NET-en: `ping ' + IRODA + '`; R1-en: `/ip firewall filter print` (üres), `/interface list print`',
      tippek: ['A MikroTik láncok végén nincs rejtett tiltás: üres tűzfalnál minden átmegy.'],
    },
    {
      cel: 'Készíts „zónákat” interfészlistákkal: BELSO (ether2), VENDEG (ether3), DMZ (ether4), KULSO (ether1).',
      parancsok: '`/interface list add name=BELSO` …, `/interface list member add list=BELSO interface=ether2` …',
      tippek: ['A szabályok a listára hivatkoznak (in-interface-list=BELSO) – ha új interfész jön, csak a listához kell adni.'],
    },
    {
      cel: 'A forward lánc elejére az állapotkövetés két alapszabálya: az ismert kapcsolatok (established, related, untracked) mehetnek, az érvénytelenek nem.',
      parancsok: '`/ip firewall filter add chain=forward action=accept connection-state=established,related,untracked`, `… action=drop connection-state=invalid`',
      tippek: ['Ez a ZBF „inspect”-jének megfelelője: a válaszok ezen az egy szabályon jutnak vissza.'],
    },
    {
      cel: 'Írd meg a „zónapárokat”: forrás- és céllistánként egy-egy accept szabály az új kapcsolatokra – a szabályzat szerint (lásd a magyarázatot).',
      parancsok: '`/ip firewall filter add chain=forward action=accept connection-state=new in-interface-list=BELSO out-interface-list=KULSO` – és a többi',
      tippek: ['Egy szabály egy irány, mint a zone-pair. A DMZ felé menőknél a port (és a szerver címe) is feltétel.'],
    },
    {
      cel: 'Zárd le a forward láncot egy naplózott, feltétel nélküli tiltással – ez az utolsó lépés. Próbáld ki a szabályzatot, és nézd meg a kapcsolatok tábláját.',
      parancsok: '`/ip firewall filter add chain=forward action=drop log=yes log-prefix=ZONA-DROP`; IRODA-PC: `telnet ' + NET + ' 80`; R1: '
        + '`/ip firewall connection print`; NET: `ping ' + IRODA + '`. Végül: Ellenőrzés.',
      tippek: ['Ha a drop-pal kezded, a többi szabály megírásáig minden áll – mint a Ciscón a zone-member.'],
    },
  ];

  var MT_BEMUTATO = [
    {
      hol: 'terminal', eszkoz: 'NET',
      szoveg: 'Kezdjük egy kellemetlen próbával: az internetes gépről (NET) pingeld az irodai gépet: `ping -n 2 ' + IRODA + '`.',
      miert: 'Válaszol: R1-en nincs tűzfal, és a MikroTik láncok végén nincs rejtett tiltás – minden átmegy. Ezt zárjuk le, állapotkövetéssel.',
      be: ['ping -n 2 ' + IRODA],
      kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['ping', '-n', '2', IRODA] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A „zónák”: `/interface list add name=BELSO`, `… name=VENDEG`, `… name=DMZ`, `… name=KULSO`, majd a tagok: '
        + '`/interface list member add list=BELSO interface=ether2`, VENDEG: ether3, DMZ: ether4, KULSO: ether1.',
      miert: 'A RouterOS-ben nincs külön zónafogalom, de az interfészlista pontosan erre jó: a szabályok a listára hivatkoznak, nem az egyes portokra. '
        + 'A lecke WAN/LAN listái is így működnek – itt négy zónát csinálunk.',
      be: MT_ZONAK,
      kesz: [
        { tipus: 'zona', eszkoz: 'R1', port: 'ether2', zona: 'BELSO' }, { tipus: 'zona', eszkoz: 'R1', port: 'ether3', zona: 'VENDEG' },
        { tipus: 'zona', eszkoz: 'R1', port: 'ether4', zona: 'DMZ' }, { tipus: 'zona', eszkoz: 'R1', port: 'ether1', zona: 'KULSO' },
      ],
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Az állapotkövetés alapja: `/ip firewall filter add chain=forward action=accept connection-state=established,related,untracked comment="ismert kapcsolatok"`, '
        + 'majd `… action=drop connection-state=invalid comment="ervenytelen"`.',
      miert: 'A router minden kapcsolatot követ (connection tracking). Az első szabály a már ismert kapcsolatok minden csomagját elengedi – a válaszok ezért '
        + 'maguktól visszajutnak; a második a semmihez nem illő (pl. kéretlen ACK) csomagokat dobja.',
      be: MT_ALAP,
      kesz: [{ tipus: 'mt-szabaly', eszkoz: 'R1', lanc: 'forward', komment: 'ismert kapcsolatok' }, { tipus: 'mt-szabaly', eszkoz: 'R1', lanc: 'forward', komment: 'ervenytelen' }],
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A „zónapárok” – új kapcsolatonként, irányonként egy szabály: BELSO → KULSO és VENDEG → KULSO minden; BELSO → DMZ web (tcp 80,443), DNS (udp 53) '
        + 'és ping (icmp); DMZ → KULSO web és DNS; VENDEG → DMZ csak a DNS-szerver (udp 53); KULSO → DMZ csak a webszerver (tcp 80,443). '
        + 'Mind így kezdődik: `/ip firewall filter add chain=forward action=accept connection-state=new in-interface-list=… out-interface-list=…`.',
      miert: 'Ez a ZBF zone-pair + class-map + inspect hármasa egy-egy sorban: honnan (in-interface-list), hová (out-interface-list), mit (protocol, dst-port, '
        + 'dst-address). A válaszirányhoz itt sem kell szabály.',
      be: MT_PAROK,
      kesz: [
        Object.assign(SZ(IRODA, NET, 'tcp', 80, true), { szabaly: 'BELSO -> KULSO' }),
        Object.assign(SZ(VENDEG, DNS, 'udp', 53, true), { szabaly: 'VENDEG -> DMZ' }),
        Object.assign(SZ(NET, WEB, 'tcp', 80, true), { szabaly: 'KULSO -> DMZ' }),
        Object.assign(SZ(IRODA, WEB, 'icmp', null, true), { szabaly: 'BELSO -> DMZ' }),
      ],
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Most az utolsó lépés: a záró tiltás. `/ip firewall filter add chain=forward action=drop log=yes log-prefix=ZONA-DROP comment="minden mas tilos"`.',
      miert: 'A lánc végén nincs rejtett tiltás – ezt mi tesszük oda. Ha ezzel kezdtük volna, a szabályok megírásáig minden állt volna (mint a Ciscón a zone-member '
        + 'után). Az `add` a lánc végére tesz, ezért kerül jó helyre.',
      be: MT_ZARO,
      kesz: [{ tipus: 'mt-zaro', eszkoz: 'R1', lanc: 'forward', muvelet: 'drop' }, SZ(NET, IRODA, 'icmp', null, false), SZ(VENDEG, WEB, 'tcp', 80, false)],
    },
    {
      hol: 'terminal', eszkoz: 'IRODA-PC',
      szoveg: 'Az irodai gépről nyiss kapcsolatot az internetes webszerverhez: `telnet ' + NET + ' 80`.',
      miert: 'BELSO → KULSO, új kapcsolat: a „BELSO -> KULSO: minden” szabály engedi, a router felírja a kapcsolatot, a SYN-ACK már „established”. '
        + 'A kapcsolat egy percig nyitva marad.',
      be: ['telnet ' + NET + ' 80'],
      kesz: { tipus: 'parancs', eszkoz: 'IRODA-PC', szavak: ['telnet', NET, '80'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'A kapcsolatok táblája: `/ip firewall connection print`.',
      miert: 'Ott a kapcsolat: tcp ' + IRODA + ':4915x → ' + NET + ':80, established, a jelzők közt S (seen-reply: jött válasz) és A (assured). '
        + 'A TIMEOUT oszlop: meddig él a bejegyzés forgalom nélkül (TCP-nél egy nap).',
      be: ['/ip firewall connection print'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'firewall', 'connection', 'print'] },
    },
    {
      hol: 'terminal', eszkoz: 'NET',
      szoveg: 'Az internetről újra: `ping ' + IRODA + '`.',
      miert: '„Request timed out”: KULSO → BELSO-ra nincs szabály, a ping „new” – a záró drop eldobja, és naplózza.',
      be: ['ping ' + IRODA],
      kesz: { tipus: 'parancs', eszkoz: 'NET', szavak: ['ping', IRODA] },
    },
    {
      hol: 'terminal', eszkoz: 'VENDEG-PC',
      szoveg: 'A vendéggépről a névfeloldás: `nslookup www.pelda.hu ' + DNS + '`.',
      miert: 'VENDEG → DMZ, udp 53 a DNS-szerverre: a „VENDEG -> DMZ: csak DNS” szabály engedi.',
      be: ['nslookup www.pelda.hu ' + DNS],
      kesz: { tipus: 'parancs', eszkoz: 'VENDEG-PC', szavak: ['nslookup', 'www.pelda.hu'] },
    },
    {
      hol: 'terminal', eszkoz: 'R1',
      szoveg: 'Nézd meg a naplót és a számlálókat: `/log print`, majd `/ip firewall filter print stats`.',
      miert: 'A ZONA-DROP sorok a kívülről jött pinget mutatják (in:ether1 out:ether2). A statisztikában az „ismert kapcsolatok” szabály viszi a forgalom '
        + 'nagy részét – az új kapcsolatoknak csak az első csomagja jut el a „zónapár” szabályokig.',
      be: ['/log print', '/ip firewall filter print stats'],
      kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'firewall', 'filter', 'print'] },
    },
    {
      hol: 'ellenorzes',
      szoveg: 'Kész! Kattints az Ellenőrzés gombra.',
      miert: 'Az ellenőrző megnézi a zónákat (interfészlistákat) és a záró tiltást, és valódi forgalommal kipróbálja a szabályzatot, ellenpróbákkal.',
      kesz: { tipus: 'ellenorzes' },
    },
  ];

  var MT_MAGYARAZAT = [
    { cim: 'Miről szól ez a labor?', szoveg: [LECKE, SZABALYZAT] },
    {
      cim: 'Állapotkövetés MikroTiken',
      szoveg: [
        'A RouterOS minden kapcsolatot követ, és minden csomagnak megmondja az állapotát: new (új kapcsolat első csomagja), established (ismert, élő '
          + 'kapcsolat), related (egy ismert kapcsolathoz tartozó, pl. ICMP-hibaüzenet), invalid (semmihez nem illik). A szabály a connection-state '
          + 'feltétellel erre hivatkozik.',
        'A szokásos minta: a lánc elején az ismert kapcsolatok elengedése és az érvénytelenek eldobása; utána csak az ÚJ kapcsolatokról kell dönteni; '
          + 'a végén egy kifejezett tiltás.',
      ],
    },
    {
      cim: 'Zónák interfészlistákkal – Cisco ZBF és MikroTik egymás mellett',
      szoveg: [[
        'zone security BELSO + zone-member security BELSO → /interface list add name=BELSO + /interface list member add list=BELSO interface=ether2',
        'zone-pair BELSO → KULSO + class-map + inspect → add chain=forward action=accept connection-state=new in-interface-list=BELSO out-interface-list=KULSO',
        'az inspect visszaengedi a választ → connection-state=established,related (egyszer, a lánc elején)',
        'két zóna között alapból semmi → kifejezett drop a lánc végén',
        'class class-default drop log → action=drop log=yes log-prefix=…',
        'show policy-map type inspect zone-pair sessions → /ip firewall connection print',
        'a self zóna (a router saját forgalma) → az input és az output lánc',
      ]],
    },
    {
      cim: 'Ellenőrző kérdések',
      szoveg: [[
        'Miért nem kell szabály a válaszirányhoz? (Az első szabály minden established csomagot elenged.)',
        'Mi lenne, ha a záró drop a lánc elejére kerülne? (Minden új kapcsolat elakadna; csak a már élők működnének.)',
        'Hogyan engedi a szabály csak a webszervert a KULSO felől? (protocol=tcp dst-address=' + WEB + ' dst-port=80,443.)',
        'Mire jó az interfészlista? (A szabály a listára hivatkozik: új interfészhez nem kell átírni a szabályokat.)',
      ]],
    },
    {
      cim: 'A szimulátor és a valódi eszköz',
      szoveg: [
        'A router RB5009 jellegű, üres (no-defaults) konfigurációval. Nincs NAT (az internetről a webszerver a belső címén érhető el), FastTrack, raw tábla és '
          + 'IPv6-tűzfal. Ebben a laborban a router saját védelmét (input lánc) nem építjük fel – erről az „ACL MikroTik-módra” labor és a lecke szól.',
        'A kapcsolatkövetés időkorlátai a RouterOS alapértékeihez igazodnak (TCP established: 1 nap; UDP: 10 s, kétirányú forgalom után 3 perc; ICMP: 10 s).',
      ],
    },
    {
      cim: 'Próbáld ki!',
      szoveg: [[
        'Tiltsd le az első szabályt (`/ip firewall filter disable 0`): megy-e most az iroda pingje az internetre? Miért nem? Utána `enable 0`.',
        'Vedd ki az ether1-et a KULSO listából: mi történik az iroda internetes forgalmával?',
        'Mozgasd a záró drop-ot a lista elejére (`move 11 0`), próbálj pingelni, majd tedd vissza (`move 0`).',
        'Szűrj: `/log print where message~"ZONA-DROP"`.',
      ]],
    },
  ];

  var MT_CELOK = celok([
    { tipus: 'zona', eszkoz: 'R1', port: 'ether2', zona: 'BELSO', szoveg: 'ether2 a BELSO listában (zóna)' },
    { tipus: 'zona', eszkoz: 'R1', port: 'ether3', zona: 'VENDEG', szoveg: 'ether3 a VENDEG listában (zóna)' },
    { tipus: 'zona', eszkoz: 'R1', port: 'ether4', zona: 'DMZ', szoveg: 'ether4 a DMZ listában (zóna)' },
    { tipus: 'zona', eszkoz: 'R1', port: 'ether1', zona: 'KULSO', szoveg: 'ether1 a KULSO listában (zóna)' },
    { tipus: 'mt-zaro', eszkoz: 'R1', lanc: 'forward', muvelet: 'drop', szoveg: 'A forward lánc egy feltétel nélküli tiltással zárul' },
  ]);

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'zbf-gyak',
    tipus: 'ACL és tűzfal',
    cim: 'Tűzfal a peremrouteren: zónák és állapotkövetés (ZBF)',
    szint: 'haladó',
    valtozok: VALTOZOK,
    leiras: [
      'A cég routere (R1) a peremrouter: itt találkozik a belső hálózat az internettel. Négy zóna van: BELSO (az iroda), VENDEG (vendég-wifi), DMZ '
        + '(a web- és a DNS-szerver) és KULSO (a szolgáltató és mögötte az internet, benne a NET szerverrel).',
      'Most nincs tűzfal: az internetről az iroda gépei is elérhetők. A feladat: állapotkövető tűzfal a Cisco Zone-Based Policy Firewall-jával – '
        + 'zónák, válogatók (class-map), szabályzatok (policy-map) és irányok (zone-pair) –, a lecke szabályzata szerint.',
      SZABALYZAT,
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
        cim: 'Tűzfal a peremrouteren: zónák és állapotkövetés (MikroTik)',
        leiras: [
          'A cég routere (R1, MikroTik) a peremrouter. Négy „zóna” van: BELSO (ether2, az iroda), VENDEG (ether3), DMZ (ether4: web- és DNS-szerver) és '
            + 'KULSO (ether1: a szolgáltató és mögötte az internet, benne a NET szerverrel).',
          'Most nincs tűzfal: az internetről az iroda gépei is elérhetők. A feladat: a Cisco ZBF gondolatát MikroTik-módra építsd fel – a zónák '
            + 'interfészlisták, a „zónapárok” a forward lánc szabályai, az állapotkövetést a connection-state adja.',
          SZABALYZAT,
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
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'zbf-gyak'; })[0];
  var mt = f.gyartok.mikrotik;
  var WEB = '192.168.30.10', DNS = '192.168.30.11', NET = '198.51.100.80', IRODA = '192.168.10.{I}';
  var PORT = { ether1: 'ge-0/0/3', ether2: 'ge-0/0/0', ether3: 'ge-0/0/1', ether4: 'ge-0/0/2' };
  var topo = { meret: mt.topologia.meret, feliratok: mt.topologia.feliratok,
    eszkozok: mt.topologia.eszkozok.map(function (e) { return e.nev === 'R1' ? Object.assign({}, e, { gyarto: 'juniper' }) : e.tipus === 'pc' ? e : Object.assign({}, e, { gyarto: 'cisco' }); }),
    kabelek: mt.topologia.kabelek.map(function (k) { return [k[0], k[0] === 'R1' ? PORT[k[1]] : k[1], k[2], k[2] === 'R1' ? PORT[k[3]] : k[3]].concat(k.slice(4)); }) };
  var ZN = [['BELSO', 'ge-0/0/0'], ['VENDEG', 'ge-0/0/1'], ['DMZ', 'ge-0/0/2'], ['KULSO', 'ge-0/0/3']];
  var ALAP = ['set interfaces ge-0/0/0 unit 0 family inet address 192.168.10.1/24', 'set interfaces ge-0/0/1 unit 0 family inet address 192.168.20.1/24',
    'set interfaces ge-0/0/2 unit 0 family inet address 192.168.30.1/24', 'set interfaces ge-0/0/3 unit 0 family inet address 203.0.113.1/30',
    'set routing-options static route 0.0.0.0/0 next-hop 203.0.113.2'];
  var ZONAK = [];
  ZN.forEach(function (z) {
    ZONAK.push('set security zones security-zone ' + z[0] + ' interfaces ' + z[1] + '.0');
    if (z[0] !== 'KULSO') ZONAK.push('set security zones security-zone ' + z[0] + ' host-inbound-traffic system-services ping');
  });
  var CIMEK = ['set security address-book global address WEB ' + WEB + '/32', 'set security address-book global address DNS ' + DNS + '/32'];
  function szabaly(a, b, nev, cel, app) {
    var u = 'set security policies from-zone ' + a + ' to-zone ' + b + ' policy ' + nev + ' ';
    return [u + 'match source-address any', u + 'match destination-address ' + cel, u + 'match application ' + app, u + 'then permit'];
  }
  var KIFELE = szabaly('BELSO', 'KULSO', 'KIFELE', 'any', 'any').concat(szabaly('VENDEG', 'KULSO', 'KIFELE', 'any', 'any'));
  var SZERVERHEZ = szabaly('BELSO', 'DMZ', 'SZERVEREK', 'any', '[ junos-http junos-https junos-dns-udp junos-ping ]')
    .concat(szabaly('DMZ', 'KULSO', 'FRISSITES', 'any', '[ junos-http junos-https junos-dns-udp ]'),
      szabaly('VENDEG', 'DMZ', 'CSAK-DNS', 'DNS', 'junos-dns-udp'), szabaly('KULSO', 'DMZ', 'WEB', 'WEB', '[ junos-http junos-https ]'));
  var PAROK = [['BELSO', 'KULSO'], ['VENDEG', 'KULSO'], ['BELSO', 'DMZ'], ['DMZ', 'KULSO'], ['VENDEG', 'DMZ'], ['KULSO', 'DMZ']];
  function par(p) { return { tipus: 'zbf-par', eszkoz: 'R1', forras: p[0], cel: p[1] }; }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var t = be.map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + t, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + t, miert: miert, be: be, kesz: kesz } };
  }
  function SZ(forras, cel, proto, port, vart) {
    var c = { tipus: 'szures', eszkoz: 'R1', forras: forras, cel: cel, proto: proto, vart: vart };
    if (port) c.port = port;
    return c;
  }
  var lepesek = [
    L('NET', 'Kiinduló próba: az internetről pingeld az irodai gépet', ['ping -n 2 ' + IRODA], 'Válaszol: tűzfal (zónák) nélkül az SRX egyszerű routerként mindent továbbít.', P('NET', 'ping -n 2 ' + IRODA), 'ping'),
    L('R1', 'Hozd létre a négy zónát az interfészekkel: BELSO (ge-0/0/0), VENDEG (ge-0/0/1), DMZ (ge-0/0/2), KULSO (ge-0/0/3); a belső zónákból a router pingelhető legyen', ['configure'].concat(ZONAK, ['commit']),
      'Amint van zóna, két interfész között semmi nem mehet, amíg szabály nem engedi (még a zónán belül sem).', ZN.map(function (z) { return { tipus: 'zona', eszkoz: 'R1', port: z[1], zona: z[0] }; }),
      'security zones security-zone <név> interfaces <ifl>'),
    L('R1', 'Engedd a BELSO és a VENDEG zónából az internetet (bármi)', KIFELE.concat(['commit']),
      'Egy from-zone … to-zone egy IRÁNY. A válaszokhoz nem kell szabály: az SRX követi a kapcsolatokat.', [par(PAROK[0]), par(PAROK[1]), SZ(NET, IRODA, 'icmp', null, false), SZ(IRODA, NET, 'tcp', 80, true)],
      'security policies from-zone BELSO to-zone KULSO policy KIFELE match … then permit'),
    L('R1', 'A DMZ szabályai (előbb a WEB és DNS címek a címjegyzékbe): BELSO → DMZ web, DNS, ping; DMZ → KULSO web, DNS; VENDEG → DMZ csak DNS; KULSO → DMZ csak a webszerver', CIMEK.concat(SZERVERHEZ, ['commit']),
      'Az application mondja meg a szolgáltatást (junos-http, junos-dns-udp …), a destination-address a szervert.', PAROK.slice(2).map(par), 'application [ junos-http junos-https ]'),
    L('IRODA-PC', 'Az irodai gépről nyiss kapcsolatot az internetes webszerverhez', ['telnet ' + NET + ' 80'], 'A KIFELE szabály engedi, a válasz magától visszajut.', P('IRODA-PC', 'telnet ' + NET + ' 80'), 'telnet <cím> 80'),
    L('R1', 'Nézd meg az élő kapcsolatokat', ['run show security flow session'], 'Az In és Out sor a kapcsolat két iránya.', P('R1', 'show security flow session'), 'run show security flow session'),
    L('NET', 'Az internetről újra pingeld az irodai gépet', ['ping ' + IRODA], 'Nem megy: KULSO → BELSO irányra nincs szabály, az SRX csendben eldobja.', P('NET', 'ping ' + IRODA), 'ping'),
    L('VENDEG-PC', 'A vendéggépről kérj névfeloldást a DMZ DNS-szerverétől', ['nslookup www.pelda.hu ' + DNS], 'A CSAK-DNS szabály engedi.', P('VENDEG-PC', 'nslookup www.pelda.hu'), 'nslookup <név> <szerver>'),
    L('VENDEG-PC', 'És a belső webszerver a vendégeknek?', ['telnet ' + WEB + ' 80'], 'Nem megy: VENDEG → DMZ csak a DNS engedett.', P('VENDEG-PC', 'telnet ' + WEB + ' 80'), 'telnet'),
    L('NET', 'Az internetről nyisd meg a céges webet', ['telnet ' + WEB + ' 80'], 'Megy: a KULSO → DMZ WEB szabály pontosan ezt engedi.', P('NET', 'telnet ' + WEB + ' 80'), 'telnet'),
    L('R1', 'Végül nézd át a zónákat és a szabályokat', ['run show security zones', 'run show security policies'], 'Ami nincs engedve, az tilos.', P('R1', 'show security policies'), 'run show security policies'),
  ];
  f.gyartok.juniper = {
    leiras: [
      'A cég routere (R1, Juniper SRX) a peremrouter. Négy hálózata van: BELSO (ge-0/0/0, az iroda), VENDEG (ge-0/0/1), DMZ (ge-0/0/2: web- és DNS-szerver) és KULSO (ge-0/0/3: a szolgáltató és mögötte az internet, benne a NET szerverrel).',
      'Most nincs tűzfal: az internetről az iroda gépei is elérhetők. A feladat: építsd fel biztonsági zónákkal (security zones) és a zónák közötti szabályokkal (security policies).',
      f.leiras[f.leiras.length - 1],
    ],
    lepesek: lepesek.map(function (x) { return x.teendo; }),
    bemutato: lepesek.map(function (x) { return x.demo; }).concat([{ hol: 'ellenorzes', szoveg: 'Kész! Kattints az Ellenőrzés gombra.', miert: 'Az ellenőrző valódi forgalommal próbálja végig a szabályzatot.', kesz: { tipus: 'ellenorzes' } }]),
    topologia: topo,
    kiindulo: Object.assign({}, mt.kiindulo, { R1: { parancsok: ALAP } }),
    celok: ZN.map(function (z) { return { tipus: 'zona', eszkoz: 'R1', port: z[1], zona: z[0], szoveg: z[1] + ' a ' + z[0] + ' zónában' }; })
      .concat([['BELSO', 'KULSO'], ['KULSO', 'DMZ']].map(function (p) { var c = par(p); c.szoveg = 'Engedő szabály ' + p[0] + ' → ' + p[1]; return c; }),
        mt.celok.filter(function (c) { return ['ping', 'tcp', 'dns', 'szures'].indexOf(c.tipus) >= 0; })),
    magyarazat: [f.magyarazat[0],
      { cim: 'Zónák és szabályok az SRX-en', szoveg: [[
        'security zones security-zone <név> interfaces <ifl> – a zóna; host-inbound-traffic – mi érheti el magát a routert.',
        'security address-book global address <név> <előtag> – névvel ellátott cím.',
        'security policies from-zone A to-zone B policy P – match source-address, destination-address, application; then permit vagy deny.',
        'Alapból minden tilos, a zónán belül is; a szabályok sorrendje számít; a válaszok maguktól visszajutnak.',
        'Ellenőrzés: show security zones, show security policies, show security flow session.']] },
      { cim: 'Miben más, mint a Cisco ZBF?', szoveg: ['Ciscón class-map és policy-map írja le a forgalmat, és zone-pair köti irányhoz; az SRX-en egyetlen szabályban van a cím, az alkalmazás és a teendő. A zónán belüli forgalmat az SRX alapból nem engedi (a Cisco igen), és a beállítás csak commit után él.'] },
    ],
  };
}(typeof window !== 'undefined' ? window : globalThis));
