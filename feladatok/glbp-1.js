/*
 * Haloszim feladat: GLBP (glbp-1) – terheléselosztás az átjárók között, IPv4 és IPv6, csak Cisco.
 * Három PC, két router; a PC-k címe és átjárója kiinduló beállítás, a tanuló a routereken állítja be a GLBP-t.
 */
(function (g) {
  var M = '255.255.255.0';
  var G0 = 'GigabitEthernet0/0/0';
  var G1 = 'GigabitEthernet0/0/1';
  var VIP = '192.168.{NET}.1';
  var P = '2001:db8:{NET}:';
  // A GLBP IPv6 virtuális link-local címe az 1-es forwarder MAC-jából (0007.b400.0N01) képződik.
  var GW6 = 'FE80::207:B4FF:FE00:{CSOP}01';

  function router(n) {
    return { parancsok: ['ipv6 unicast-routing',
      'interface g0/0/0', 'ip address 192.168.{NET}.' + (n + 1) + ' ' + M, 'ipv6 address ' + P + '10::' + (n + 1) + '/64', 'no shutdown', 'exit',
      'interface g0/0/1', 'ip address 10.0.' + n + '.1 255.255.255.252', 'ipv6 address ' + P + 'a' + n + '::1/64', 'no shutdown', 'exit',
      'ip route 0.0.0.0 0.0.0.0 10.0.' + n + '.2', 'ipv6 route ::/0 ' + P + 'a' + n + '::2'] };
  }
  function pc(i) {
    return { ip: '192.168.{NET}.' + (10 + i), maszk: M, atjaro: VIP, ipv6: P + '10::' + (10 + i), ipv6Hossz: 64, ipv6Atjaro: GW6 };
  }

  var celok = [
    { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'glbp', csoport: '{CSOP}', vip: VIP, prio: 120, szoveg: 'R1 G0/0/0: GLBP {CSOP}. csoport, virtuális cím 192.168.{NET}.1, prioritás 120 (ő az AVG)' },
    { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'glbp', csoport: '{CSOP}', vip: VIP, szoveg: 'R2 G0/0/0: ugyanaz a GLBP-csoport és virtuális cím' },
    { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'glbp', csoport: '{CSOP}', vip6Auto: true, szoveg: 'R1: a GLBP-csoportnak IPv6-os virtuális címe is van (autoconfig)' },
    { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'glbp', csoport: '{CSOP}', vip6Auto: true, szoveg: 'R2: a GLBP-csoportnak IPv6-os virtuális címe is van (autoconfig)' },
    { tipus: 'fhrp-szerep', eszkoz: 'R1', port: G0, proto: 'glbp', csoport: '{CSOP}', szerep: 'vezeto', szoveg: 'R1 az AVG (Active Virtual Gateway: ő osztja ki a virtuális MAC-címeket)' },
    { tipus: 'glbp-fwd', eszkoz: 'R1', csoport: '{CSOP}', port: G0, db: 2, szoveg: 'A csoportban 2 működő forwarder (AVF) van: mindkét router továbbít' },
    { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'glbp', csoport: '{CSOP}', terheles: 'host-dependent', szoveg: 'R1 (AVG): host-dependent terheléselosztás, így minden gép mindig ugyanazt a virtuális MAC-et kapja' },
    { tipus: 'glbp-terheles', honnan: ['PC1', 'PC2', 'PC3'], ip: VIP, szoveg: 'A három gép legalább két különböző virtuális MAC-címet kap a közös virtuális IP-hez' },
    { tipus: 'ping', honnan: 'PC1', ip: '8.8.8.8', meleg: 2, vart: true, szoveg: 'Ping PC1 → 8.8.8.8 (IPv4-internet) megy' },
    { tipus: 'ping', honnan: 'PC3', ip: '2001:db8:ffff::1', meleg: 2, vart: true, szoveg: 'Ping PC3 → 2001:db8:ffff::1 (IPv6-internet) megy' },
  ];

  function pcLep(n, ip6) {
    var cel = ip6 ? '2001:db8:ffff::1' : '8.8.8.8';
    return { hol: 'terminal', eszkoz: 'PC' + n, szoveg: 'PC' + n + ' parancssorában: `ping ' + cel + '`.',
      miert: ip6 ? 'Az IPv6-os átjáró a GLBP virtuális link-local címe; a gép az ND-válaszban kapott virtuális MAC-re küldi a csomagot.'
        : 'A gép az ARP-válaszban kap egy virtuális MAC-et: a GLBP így osztja szét a gépeket a két router között.',
      be: ['ping ' + cel], kesz: { tipus: 'parancs', eszkoz: 'PC' + n, szavak: ['ping'] } };
  }

  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'glbp-1',
    tipus: 'FHRP',
    cim: 'GLBP: terheléselosztás IPv4-en és IPv6-on',
    szint: 'haladó',
    fhrp: true,
    fhrpElore: 60000,
    valtozok: {
      NET: { tipus: 'szam', alap: 10, min: 2, max: 90 },
      CSOP: { tipus: 'szam', alap: 1, min: 1, max: 9 },
    },
    leiras: [
      'Az irodai hálózatban (192.168.{NET}.0/24 és 2001:db8:{NET}:10::/64) három gép dolgozik, és két router (R1, R2) köti őket az internetre. '
        + 'HSRP-vel vagy VRRP-vel csak az egyik router dolgozna, a másik tétlenül várna. A GLBP-vel mindkettő továbbít.',
      'Állíts be GLBP-t: egy közös virtuális átjáró-cím (192.168.{NET}.1), de a gépek különböző routerekhez kapnak virtuális MAC-címet. '
        + 'Az egyik router az AVG (ő osztja ki a MAC-címeket), mindkettő AVF (továbbít). A csoport IPv6-on is működjön.',
      'A routerek IPv4- és IPv6-címei és útvonalai, valamint a gépek címe és átjárója (a virtuális cím) készen vannak.',
    ],
    lepesek: [
      { cel: 'R1 LAN-portján (G0/0/0) legyen GLBP-csoport {CSOP} a 192.168.{NET}.1 virtuális címmel, 120-as prioritással és bekapcsolt átvétellel (ő legyen az AVG).',
        parancsok: 'R1-en: `interface g0/0/0`, `glbp {CSOP} ip 192.168.{NET}.1`, `glbp {CSOP} priority 120`, `glbp {CSOP} preempt`',
        tippek: ['Az AVG a legnagyobb prioritású router. Az átvétel (preempt) nélkül nem veszi vissza a szerepet.', 'A csoportszám mindkét routeren egyezzen.'] },
      { cel: 'R2 LAN-portján (G0/0/0) legyen ugyanaz a GLBP-csoport és virtuális cím, alapprioritással.',
        parancsok: 'R2-n: `interface g0/0/0`, `glbp {CSOP} ip 192.168.{NET}.1`',
        tippek: ['A prioritás alapértéke 100, R2 így az AVG-tartalék (Standby).'] },
      { cel: 'Állítsd be az IPv6-os virtuális címet is mindkét routeren (autoconfig).',
        parancsok: 'R1-en és R2-n, a g0/0/0 interfészen: `glbp {CSOP} ipv6 autoconfig`',
        tippek: ['Az autoconfig a virtuális MAC-ből képez egy link-local virtuális címet, az lesz a gépek IPv6-átjárója.'] },
      { cel: 'Nézd meg a GLBP állapotát: R1 az AVG, és két forwarder van.',
        parancsok: 'R1-en: `show glbp brief`',
        tippek: ['A brief táblában az AVG és a forwarderek sorai külön látszanak (Fwd oszlop).', 'Fél percig is tarthat, amíg R2 forwardere megjelenik.'] },
      { cel: 'Pingeld az internetet mindhárom gépről, és figyeld meg, hogy a gépek különböző virtuális MAC-címet kapnak.',
        parancsok: 'PC1, PC2 és PC3 parancssorában: `ping 8.8.8.8`; PC3-on IPv6-ra: `ping 2001:db8:ffff::1`',
        tippek: ['Az AVG körforgásban (round-robin) osztja ki a MAC-eket: az első gép az 1-es, a második a 2-es forwarder MAC-jét kapja, és így tovább.'] },
      { cel: 'Próbáld ki a hibatűrést: kapcsold le R2 interfészeit, és nézd meg, hogy R1 átvette a kiesett forwarder MAC-címét, és a gépek továbbra is elérik az internetet. Majd kapcsold vissza R2-t.',
        parancsok: 'R2-n: `shutdown` a g0/0/0 és a g0/0/1 interfészen; R1-en: `show glbp brief`; végül R2-n `no shutdown` mindkettőn',
        tippek: ['A kiesett forwarder MAC-jét a másik router tíz másodperc után átveszi, ezért a gép ARP-tábláját sem kell frissíteni.'] },
      { cel: 'Állítsd át a terheléselosztást host-dependent módra az AVG-n: így minden gép mindig ugyanazt a virtuális MAC-et kapja.',
        parancsok: 'R1-en: `interface g0/0/0`, `glbp {CSOP} load-balancing host-dependent`',
        tippek: ['A másik két mód: round-robin (alap) és weighted (súly szerint). A terheléselosztást az AVG-n kell beállítani.'] },
    ],
    bemutato: [
      { hol: 'eszkoz', eszkoz: 'R1', szoveg: 'Kezdjük az AVG-nek szánt routerrel: kattints R1-re.',
        miert: 'A GLBP-t is minden routeren külön kell beállítani. Az AVG (Active Virtual Gateway) osztja ki a virtuális MAC-címeket.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Add meg a virtuális címet, a prioritást és az átvételt: `enable`, `configure terminal`, `interface g0/0/0`, `glbp {CSOP} ip 192.168.{NET}.1`, `glbp {CSOP} priority 120`, `glbp {CSOP} preempt`.',
        miert: 'A legnagyobb prioritású router lesz az AVG. A preempt azt is megteszi, hogy ha R1 kiesés után visszatér, visszaveszi az AVG szerepet.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'glbp {CSOP} ip 192.168.{NET}.1', 'glbp {CSOP} priority 120', 'glbp {CSOP} preempt'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'glbp', csoport: '{CSOP}', vip: VIP, prio: 120 } },
      { hol: 'eszkoz', eszkoz: 'R2', szoveg: 'Most a másik router: kattints R2-re.', miert: 'R2 ugyanahhoz a csoporthoz csatlakozik, alapprioritással.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R2' } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Ugyanez R2-n: `enable`, `configure terminal`, `interface g0/0/0`, `glbp {CSOP} ip 192.168.{NET}.1`.',
        miert: 'R2 is továbbítani fog (AVF lesz), a prioritása pedig az alapérték (100), ezért az AVG-tartalék.',
        be: ['enable', 'configure terminal', 'interface g0/0/0', 'glbp {CSOP} ip 192.168.{NET}.1'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'glbp', csoport: '{CSOP}', vip: VIP } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'IPv6 R2-n: `glbp {CSOP} ipv6 autoconfig`.',
        miert: 'Az autoconfig a virtuális MAC-címből képez link-local virtuális címet. Ezt kapják majd átjáróul a gépek.',
        be: ['glbp {CSOP} ipv6 autoconfig'],
        kesz: { tipus: 'fhrp', eszkoz: 'R2', port: G0, proto: 'glbp', csoport: '{CSOP}', vip6Auto: true } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'IPv6 R1-en is: `glbp {CSOP} ipv6 autoconfig`.',
        miert: 'Mindkét routeren szükséges, hogy a csoport IPv6-on is összeálljon.',
        be: ['glbp {CSOP} ipv6 autoconfig'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'glbp', csoport: '{CSOP}', vip6Auto: true } },
      { hol: 'terminal', eszkoz: 'R1', szoveg: 'Nézd meg az állapotot: `end`, `show glbp brief`.',
        miert: 'Az első sor az AVG (a csoport állapota), alatta a forwarderek: az 1-es R1-é (Active), a 2-es R2-é (Listen).',
        be: ['end', 'show glbp brief'], kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['show', 'glbp', 'brief'] } },
      pcLep(1, false), pcLep(2, false), pcLep(3, true),
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'Próba: R2 kiesik. `configure terminal`, `interface g0/0/0`, `shutdown`, `interface g0/0/1`, `shutdown`, `end`.',
        miert: 'R2 forwarderét a másik router tíz másodperc után átveszi: ugyanazt a virtuális MAC-et kezdi használni, a gépek nem vesznek észre semmit.',
        be: ['configure terminal', 'interface g0/0/0', 'shutdown', 'interface g0/0/1', 'shutdown', 'end'],
        kesz: { tipus: 'glbp-fwd', eszkoz: 'R1', port: G0, csoport: '{CSOP}', db: 1 } },
      { hol: 'terminal', eszkoz: 'PC2', szoveg: 'PC2 parancssorában: `ping 192.168.{NET}.1`.',
        miert: 'PC2 az R2-höz tartozó virtuális MAC-et használta; most R1 válaszol arra a MAC-re. A gép nem vett észre semmit.',
        be: ['ping 192.168.{NET}.1'], kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping', '192.168.{NET}.1'] } },
      { hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2 visszatér: `configure terminal`, `no shutdown` a g0/0/0 és a g0/0/1 interfészen, `end`.',
        miert: 'R2 újra forwarder lesz; a két forwarder mindegyike a saját routeréhez tartozik.',
        be: ['configure terminal', 'interface g0/0/0', 'no shutdown', 'interface g0/0/1', 'no shutdown', 'end'],
        kesz: { tipus: 'glbp-fwd', eszkoz: 'R1', port: G0, csoport: '{CSOP}', db: 2 } },
      { hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Terheléselosztás módosítása az AVG-n: `configure terminal`, `interface g0/0/0`, `glbp {CSOP} load-balancing host-dependent`.',
        miert: 'Host-dependent módban a gép MAC-címétől függ, melyik forwardert kapja: ugyanaz a gép mindig ugyanazt. Ez akkor kell, ha a gépnek stabil útvonal kell (pl. állapotkövető tűzfal mögött).',
        be: ['configure terminal', 'interface g0/0/0', 'glbp {CSOP} load-balancing host-dependent', 'end'],
        kesz: { tipus: 'fhrp', eszkoz: 'R1', port: G0, proto: 'glbp', csoport: '{CSOP}', terheles: 'host-dependent' } },
      { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés megnézi a csoportot, a forwarderek számát, és valódi pingekkel azt is, hogy a gépek különböző virtuális MAC-eket kapnak.',
        kesz: { tipus: 'ellenorzes' } },
    ],
    cimterv: [
      { eszkoz: 'R1', interfesz: 'G0/0/0', ip: '192.168.{NET}.2/24', ipv6: '2001:db8:{NET}:10::2/64', hova: 'SW1 Fa0/1' },
      { eszkoz: 'R2', interfesz: 'G0/0/0', ip: '192.168.{NET}.3/24', ipv6: '2001:db8:{NET}:10::3/64', hova: 'SW1 Fa0/2' },
      { eszkoz: 'GLBP', interfesz: 'virtuális', ip: '192.168.{NET}.1/24', ipv6: 'autoconfig (virtuális link-local)', hova: 'a gépek átjárója' },
      { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.{NET}.11/24', ipv6: '2001:db8:{NET}:10::11/64', atjaro: '192.168.{NET}.1', hova: 'SW1 Fa0/3' },
      { eszkoz: 'PC2', interfesz: 'Fa0', ip: '192.168.{NET}.12/24', ipv6: '2001:db8:{NET}:10::12/64', atjaro: '192.168.{NET}.1', hova: 'SW1 Fa0/4' },
      { eszkoz: 'PC3', interfesz: 'Fa0', ip: '192.168.{NET}.13/24', ipv6: '2001:db8:{NET}:10::13/64', atjaro: '192.168.{NET}.1', hova: 'SW1 Fa0/5' },
    ],
    topologia: {
      meret: { szel: 800, mag: 420 },
      eszkozok: [
        { nev: 'ISP', tipus: 'router', x: 400, y: 25 },
        { nev: 'R1', tipus: 'router', x: 200, y: 145 },
        { nev: 'R2', tipus: 'router', x: 600, y: 145 },
        { nev: 'SW1', tipus: 'switch', x: 400, y: 250 },
        { nev: 'PC1', tipus: 'pc', x: 190, y: 355 },
        { nev: 'PC2', tipus: 'pc', x: 400, y: 355 },
        { nev: 'PC3', tipus: 'pc', x: 610, y: 355 },
      ],
      kabelek: [
        ['R1', G1, 'ISP', G0], ['R2', G1, 'ISP', G1],
        ['R1', G0, 'SW1', 'FastEthernet0/1'], ['R2', G0, 'SW1', 'FastEthernet0/2'],
        ['SW1', 'FastEthernet0/3', 'PC1', 'FastEthernet0'], ['SW1', 'FastEthernet0/4', 'PC2', 'FastEthernet0'], ['SW1', 'FastEthernet0/5', 'PC3', 'FastEthernet0'],
      ],
    },
    kiindulo: {
      R1: router(1), R2: router(2),
      ISP: { parancsok: ['ipv6 unicast-routing',
        'interface g0/0/0', 'ip address 10.0.1.2 255.255.255.252', 'ipv6 address ' + P + 'a1::2/64', 'no shutdown', 'exit',
        'interface g0/0/1', 'ip address 10.0.2.2 255.255.255.252', 'ipv6 address ' + P + 'a2::2/64', 'no shutdown', 'exit',
        'interface loopback 0', 'ip address 8.8.8.8 255.255.255.255', 'ipv6 address 2001:db8:ffff::1/128', 'exit',
        'ip route 192.168.{NET}.0 255.255.255.0 10.0.1.1', 'ip route 192.168.{NET}.0 255.255.255.0 10.0.2.1',
        'ipv6 route ' + P + '10::/64 ' + P + 'a1::1', 'ipv6 route ' + P + '10::/64 ' + P + 'a2::1'] },
      PC1: pc(1), PC2: pc(2), PC3: pc(3),
    },
    celok: celok,
    magyarazat: [
      {
        cim: 'Mit tud a GLBP a HSRP-hez és VRRP-hez képest?',
        szoveg: [
          'A GLBP (Gateway Load Balancing Protocol) Cisco-saját protokoll. A HSRP-nél és a VRRP-nél csak egy router (Active / Master) továbbít, a másik tétlen. A GLBP-nél mindkét router továbbít: egyetlen virtuális IP-cím mellett több virtuális MAC-cím van.',
          'Az AVG (Active Virtual Gateway) a legnagyobb prioritású router: ő válaszol az ARP-kérésekre, és a gépeknek különböző virtuális MAC-eket oszt ki. Az AVF-ek (Active Virtual Forwarder) a tényleges továbbítók; egy csoportban legfeljebb négy van.',
        ],
      },
      {
        cim: 'Terheléselosztási módok',
        szoveg: [[
          'round-robin (alap): az ARP-kérések sorban kapnak más-más forwarder MAC-et.',
          'weighted: a forwarderek súlya (weighting) szerint osztja el a gépeket; a súly a követéssel (track) csökkenthető.',
          'host-dependent: ugyanaz a gép (MAC-címe alapján) mindig ugyanazt a forwardert kapja.',
        ]],
      },
      {
        cim: 'Hibakeresési sorrend',
        szoveg: [[
          '`show glbp brief` – ki az AVG, hány forwarder van, ki melyiket viszi.',
          '`show glbp` – a virtuális MAC-ek, az időzítők (redirect és forwarder timeout), a súlyok.',
          'Ha csak egy forwarder van: a másik router nincs a csoportban (csoportszám, virtuális cím, kapcsolat).',
          'A gépek ARP-táblájában a virtuális IP mellett a virtuális MAC látszik (0007.b4xx.xxxx).',
        ]],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
