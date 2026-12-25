/*
 * Haloszim feladat: EtherChannel – összefoglaló gyakorlás (etherchannel-gyak), Cisco és MikroTik változattal
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 *
 * Az EtherChannel-leckék (LACP, statikus köteg, hibák) anyagát kéri számon egy ROUTOLT (L3) kötegen:
 * két router-szerepű eszköz között két kábel fut, a kábelpárt egyetlen logikai linkké (Port-channel / bond) fogja össze,
 * ennek van IP-címe, és a két telephely PC-i statikus útvonalakon át érik el egymást.
 *
 *   PC1 ── R1 ══(köteg: 10.0.0.0/30)══ R2 ── PC2
 *
 * Cisco: két 3560-as L3 switch, routolt Port-channel („no switchport” + IP a Port-channelen).
 * MikroTik: két CRS326, a bond-interfésznek közvetlenül van IP-címe (nem bridge-port).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'etherchannel-gyak',
    tipus: 'EtherChannel',
    cim: 'EtherChannel összefoglaló: routolt köteg',
    szint: 'haladó',
    valtozok: {
      V: { tipus: 'szam', alap: 10, min: 2, max: 120 },
      W: { tipus: 'szam', alap: 20, min: 121, max: 250 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
      HASH: { tipus: 'lista', alap: 'src-dst-ip', lista: ['src-dst-ip', 'src-dst-mac', 'dst-ip'] },
    },
    leiras: [
      'Két telephely routere (R1 és R2) két gigabites kábellel van összekötve, mindegyik mögött egy-egy PC van. A két kábelt egyetlen routolt EtherChannellé fogod össze, '
        + 'amelynek IP-címe van (a két router ezen a 10.0.0.0/30 hálózaton éri el egymást), és statikus útvonalakkal teszed elérhetővé a PC-k hálózatát.',
      'Ez az összefoglaló gyakorlás: kötegprotokoll (LACP) választása és beállítása, routolt (L3) köteg, terheléselosztás, és a kiesés kipróbálása. '
        + 'A PC-k IP-címe és alapértelmezett átjárója már be van állítva (lásd a címtervet).',
    ],
    lepesek: [
      {
        cel: 'Kapcsold be az útválasztást mindkét eszközön (a 3560-as switch gyárilag csak kapcsol).',
        parancsok: 'R1 és R2: `ip routing`',
        tippek: [
          'Az „ip routing” a globális konfigurációs módban adható ki.',
          'Enélkül az eszköz nem továbbít csomagot a hálózatok között.',
        ],
      },
      {
        cel: 'Állítsd be a PC-k felé néző portot routolt porttá, és add meg az átjáró-címet (a PC-k alapértelmezett átjárója).',
        parancsok: 'R1: `interface fastEthernet 0/1`, `no switchport`, `ip address 192.168.{V}.1 255.255.255.0`; R2: ugyanígy 192.168.{W}.1',
        tippek: [
          'A no switchport a portot kapcsolóportból routolt porttá (L3) teszi, amelyre IP-cím adható.',
          'A routolt port nem tartozik VLAN-hoz; nincs szükség SVI-re.',
        ],
      },
      {
        cel: 'Fogd össze a két gigabites portot az 1-es csoportba LACP-vel (R1 kezdeményezzen, R2 válaszoljon): a tagok routolt portok legyenek.',
        parancsok: 'R1: `interface range gigabitEthernet 0/1 - 2`, `no switchport`, `channel-group 1 mode active`; R2: ugyanígy `mode passive`',
        tippek: [
          'Az L3 köteg tagjainak is routolt portnak kell lenniük (no switchport), különben a köteg nem áll össze.',
          'Az active–passive páros működik. Ellenőrzés: `show etherchannel summary`, a Port-channel mellett „RU” (Layer 3, in use) áll.',
        ],
      },
      {
        cel: 'Add meg a kötegnek a címét: a Port-channel is routolt port, a két router a 10.0.0.0/30 hálózaton van (R1 a .1, R2 a .2).',
        parancsok: 'R1: `interface port-channel 1`, `no switchport`, `ip address 10.0.0.1 255.255.255.252`; R2: 10.0.0.2',
        tippek: [
          'Az IP-cím a logikai porton van, nem a tagokon. A tagoknak nincs saját címük.',
          'A /30 hálózatban két használható cím van, pontosan a két routernek.',
        ],
      },
      {
        cel: 'Vezess statikus útvonalat mindkét routeren a másik telephely PC-hálózata felé, a köteg túloldali címére.',
        parancsok: 'R1: `ip route 192.168.{W}.0 255.255.255.0 10.0.0.2`; R2: `ip route 192.168.{V}.0 255.255.255.0 10.0.0.1`',
        tippek: [
          'A következő ugrás a túloldali router címe a kötegen.',
          'Ellenőrzés: `show ip route` – az útvonal „S” jelzéssel szerepel.',
        ],
      },
      {
        cel: 'Állítsd át R1 terheléselosztását, hogy a tagot a forrás- és célcím együtt válassza ki ({HASH}), majd nézd meg az eredményt.',
        parancsok: 'R1: `port-channel load-balance {HASH}`, majd `show etherchannel load-balance`',
        tippek: [
          'A beállítás globális, nem kötegenként állítható.',
          'Egy forrás–cél pár mindig ugyanazt a tagot használja; csak több folyam oszlik meg.',
        ],
      },
      {
        cel: 'Ellenőrizd a működést: PC1 érje el PC2-t.',
        parancsok: 'PC1: `ping 192.168.{W}.{H2}`',
        tippek: [
          'A ping a köteg egyik tagján megy át. Ha nem érkezik válasz, nézd meg a címeket és az útvonalakat mindkét routeren.',
          'Az első ping az ARP miatt elveszhet.',
        ],
      },
      {
        cel: 'Próbáld ki a kiesést: kapcsold le R1 Gi0/1 portját, nézd meg, hogy a PC-k így is elérik egymást (PC2 felől), majd kapcsold vissza.',
        parancsok: 'R1: `interface gigabitEthernet 0/1`, `shutdown`; PC2: `ping 192.168.{V}.{H1}`; R1: `no shutdown`',
        tippek: [
          'A routolt Port-channel a megmaradt tagon él tovább; a forgalom átterelődik, a sávszélesség felére csökken.',
          'A vizsgálat után kapcsold vissza a portot.',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'R1',
        szoveg: 'Kezdjük R1-gyel: kattints rá.',
        miert: 'R1 és R2 között készítünk egy routolt köteget; az egyik végén kezdjük.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en: `enable`, `configure terminal`, majd `ip routing`.',
        miert: 'A 3560-as L3 switch gyárilag csak kapcsol; az ip routing kapcsolja be az útválasztást.',
        be: ['enable', 'configure terminal', 'ip routing', 'end'],
        kesz: { tipus: 'ip-routing', eszkoz: 'R1' },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2-n ugyanez: `enable`, `configure terminal`, `ip routing`.',
        miert: 'Mindkét oldalon be kell kapcsolni.',
        be: ['enable', 'configure terminal', 'ip routing', 'end'],
        kesz: { tipus: 'ip-routing', eszkoz: 'R2' },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en: `interface fastEthernet 0/1`, `no switchport`, `ip address 192.168.{V}.1 255.255.255.0`.',
        miert: 'A no switchport routolt porttá alakítja a portot, amelyre IP-cím adható. A PC alapértelmezett átjárója ez a cím.',
        be: ['configure terminal', 'interface fastEthernet 0/1', 'no switchport', 'ip address 192.168.{V}.1 255.255.255.0', 'no shutdown', 'end'],
        kesz: { tipus: 'routed-port', eszkoz: 'R1', port: 'FastEthernet0/1', ip: '192.168.{V}.1', hossz: 24 },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2-n: `interface fastEthernet 0/1`, `no switchport`, `ip address 192.168.{W}.1 255.255.255.0`.',
        miert: 'A másik telephely PC-jének átjárója.',
        be: ['configure terminal', 'interface fastEthernet 0/1', 'no switchport', 'ip address 192.168.{W}.1 255.255.255.0', 'no shutdown', 'end'],
        kesz: { tipus: 'routed-port', eszkoz: 'R2', port: 'FastEthernet0/1', ip: '192.168.{W}.1', hossz: 24 },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en: `interface range gigabitEthernet 0/1 - 2`, `no switchport`, `channel-group 1 mode active`.',
        miert: 'A routolt köteg tagjai maguk is routolt portok. Az active mód LACP-egyeztetést kezdeményez; R2 még nincs kész, ezért a portok egyelőre önállóak.',
        be: ['configure terminal', 'interface range gigabitEthernet 0/1 - 2', 'no switchport', 'channel-group 1 mode active', 'end'],
        kesz: { tipus: 'ec-hiba', eszkoz: 'R1', port: 'GigabitEthernet0/1', allapot: 'I' },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2-n: `interface range gigabitEthernet 0/1 - 2`, `no switchport`, `channel-group 1 mode passive`.',
        miert: 'A passive oldal válaszol az egyeztetésre, így a köteg összeáll.',
        be: ['configure terminal', 'interface range gigabitEthernet 0/1 - 2', 'no switchport', 'channel-group 1 mode passive', 'end'],
        kesz: [
          { tipus: 'ec-csatorna', eszkoz: 'R2', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp' },
          { tipus: 'ec-csatorna', eszkoz: 'R1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en: `interface port-channel 1`, `no switchport`, `ip address 10.0.0.1 255.255.255.252`.',
        miert: 'Az IP-cím a Port-channelen van: a két fizikai kábel egyetlen L3 interfészként viselkedik.',
        be: ['configure terminal', 'interface port-channel 1', 'no switchport', 'ip address 10.0.0.1 255.255.255.252', 'no shutdown', 'end'],
        kesz: { tipus: 'ec-l3', eszkoz: 'R1', po: 1, ip: '10.0.0.1', hossz: 30 },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2-n: `interface port-channel 1`, `no switchport`, `ip address 10.0.0.2 255.255.255.252`.',
        miert: 'A másik végén a /30 hálózat másik címe.',
        be: ['configure terminal', 'interface port-channel 1', 'no switchport', 'ip address 10.0.0.2 255.255.255.252', 'no shutdown', 'end'],
        kesz: { tipus: 'ec-l3', eszkoz: 'R2', po: 1, ip: '10.0.0.2', hossz: 30 },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en: `ip route 192.168.{W}.0 255.255.255.0 10.0.0.2`.',
        miert: 'R1 nem ismeri a másik telephely hálózatát; a statikus útvonal a következő ugrást, R2-t adja meg a kötegen.',
        be: ['configure terminal', 'ip route 192.168.{W}.0 255.255.255.0 10.0.0.2'],
        kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['ip', 'route'] },
      },
      {
        hol: 'terminal', eszkoz: 'R2',
        szoveg: 'R2-n: `ip route 192.168.{V}.0 255.255.255.0 10.0.0.1`.',
        miert: 'A válasznak is vissza kell találnia: R2-nek is kell útvonal R1 mögötti hálózathoz.',
        be: ['configure terminal', 'ip route 192.168.{V}.0 255.255.255.0 10.0.0.1'],
        kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['ip', 'route'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'R1-en: `port-channel load-balance {HASH}`, majd `show etherchannel load-balance`.',
        miert: 'A hash dönti el, melyik tagon megy ki egy csomag. A forrás- és célcímből számolt hash miatt egy PC-pár forgalma mindig ugyanazt a tagot használja.',
        be: ['configure terminal', 'port-channel load-balance {HASH}', 'do show etherchannel load-balance', 'end'],
        kesz: { tipus: 'ec-hash', eszkoz: 'R1', mod: '{HASH}' },
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{W}.{H2}` (PC2).',
        miert: 'A csomag R1-re, onnan a köteg egyik tagján át R2-re, végül PC2-re megy.',
        be: ['ping 192.168.{W}.{H2}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Kiesés-próba: R1-en `interface gigabitEthernet 0/1`, majd `shutdown`.',
        miert: 'Az egyik tag kiesik, a routolt Port-channel a másikon él tovább; a címe nem változik, az útvonalak érvényben maradnak.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'shutdown', 'end'],
        kesz: { tipus: 'ec-csatorna', eszkoz: 'R1', po: 1, tagok: ['GigabitEthernet0/2'], nincs: ['GigabitEthernet0/1'], proto: 'lacp' },
      },
      {
        hol: 'terminal', eszkoz: 'PC2',
        szoveg: 'PC2-n az ellenkező irányból: `ping 192.168.{V}.{H1}` (PC1).',
        miert: 'A forgalom átterelődött a megmaradt tagra, a kapcsolat megszakítás nélkül (vagy egy elveszett csomaggal) működik.',
        be: ['ping 192.168.{V}.{H1}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'R1',
        szoveg: 'Visszakapcsolás: R1-en `interface gigabitEthernet 0/1`, `no shutdown`.',
        miert: 'A tag visszatér a kötegbe. Mindig kapcsold vissza, amit a vizsgálathoz lekapcsoltál.',
        be: ['configure terminal', 'interface gigabitEthernet 0/1', 'no shutdown', 'end'],
        kesz: { tipus: 'ec-csatorna', eszkoz: 'R1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp' },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés az útválasztást, a kötegprotokollt, a Port-channel címét és a terheléselosztást nézi, és pinggel igazolja a működést.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', atjaro: '192.168.{V}.1', hova: 'R1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{W}.{H2}', maszk: '255.255.255.0', atjaro: '192.168.{W}.1', hova: 'R2 Fa0/1' },
      { eszkoz: 'R1 Po1', ip: '10.0.0.1', maszk: '255.255.255.252', hova: 'R1 Gi0/1-2' },
      { eszkoz: 'R2 Po1', ip: '10.0.0.2', maszk: '255.255.255.252', hova: 'R2 Gi0/1-2' },
    ],
    topologia: {
      meret: { szel: 1090, mag: 420 },
      eszkozok: [
        { nev: 'R1', tipus: 'switch', modell: '3560', x: 120, y: 70 },
        { nev: 'R2', tipus: 'switch', modell: '3560', x: 660, y: 70 },
        { nev: 'PC1', tipus: 'pc', x: 120, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 660, y: 270 },
      ],
      kabelek: [
        ['R1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['R2', 'FastEthernet0/1', 'PC2', 'FastEthernet0'],
        ['R1', 'GigabitEthernet0/1', 'R2', 'GigabitEthernet0/1'],
        ['R1', 'GigabitEthernet0/2', 'R2', 'GigabitEthernet0/2'],
      ],
    },
    kiindulo: {
      PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', atjaro: '192.168.{V}.1' },
      PC2: { ip: '192.168.{W}.{H2}', maszk: '255.255.255.0', atjaro: '192.168.{W}.1' },
    },
    celok: [
      { tipus: 'ip-routing', eszkoz: 'R1', szoveg: 'R1: ip routing' },
      { tipus: 'ip-routing', eszkoz: 'R2', szoveg: 'R2: ip routing' },
      { tipus: 'routed-port', eszkoz: 'R1', port: 'FastEthernet0/1', ip: '192.168.{V}.1', hossz: 24, szoveg: 'R1 Fa0/1: routolt port, 192.168.{V}.1/24' },
      { tipus: 'routed-port', eszkoz: 'R2', port: 'FastEthernet0/1', ip: '192.168.{W}.1', hossz: 24, szoveg: 'R2 Fa0/1: routolt port, 192.168.{W}.1/24' },
      { tipus: 'ec-csatorna', eszkoz: 'R1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp', szoveg: 'R1 Po1: Gi0/1 és Gi0/2 a kötegben, LACP' },
      { tipus: 'ec-csatorna', eszkoz: 'R2', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'lacp', szoveg: 'R2 Po1: Gi0/1 és Gi0/2 a kötegben, LACP' },
      { tipus: 'ec-l3', eszkoz: 'R1', po: 1, ip: '10.0.0.1', hossz: 30, szoveg: 'R1 Po1: routolt port, 10.0.0.1/30' },
      { tipus: 'ec-l3', eszkoz: 'R2', po: 1, ip: '10.0.0.2', hossz: 30, szoveg: 'R2 Po1: routolt port, 10.0.0.2/30' },
      { tipus: 'ec-hash', eszkoz: 'R1', mod: '{HASH}', szoveg: 'R1: port-channel load-balance {HASH}' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (a routolt köteg átviszi)' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC1', vart: true, szoveg: 'Ping PC2 → PC1 megy' },
    ],
    magyarazat: [
      {
        cim: 'Routolt (L3) EtherChannel',
        szoveg: [
          'A kötegnek lehet IP-címe is: ekkor a logikai port routolt port, és a két fizikai kábel egyetlen L3 kapcsolatként viselkedik. Ciscón a tagportokra és a Port-channelre is ki kell adni a `no switchport` parancsot, '
            + 'az IP-cím pedig a Port-channelre kerül; MikroTiken a bond-interfész kap IP-címet, és nem lehet bridge-port (a bridge-portra tett cím nem működik).',
          'Az L3 köteg előnye: nincs feszítőfa, nincs hurok, és a kábelek közt nem kell útvonalakat kezelni; a terheléselosztást a hash intézi (csomagonként a címek és portok alapján), és a kiesett tag forgalma átterelődik.',
        ],
      },
      {
        cim: 'A teljes kép: mit, mivel',
        szoveg: [[
          'Mód: on / balance-xor (statikus), active / passive vagy 802.3ad (LACP, szabvány), desirable / auto (PAgP, csak Cisco).',
          'Összepárosítás: active–passive jó, passive–passive nem; desirable–auto jó, auto–auto nem; statikus csak statikussal.',
          'Hiba esetén: „I” = nincs partner, „s” = eltérő beállítás, „D” = lekapcsolt; hibás statikus párosításnál err-disabled (shutdown / no shutdown a javítás után).',
          'Terheléselosztás: egy folyam egy tagon; a hash alapja Ciscón globális (`port-channel load-balance`), MikroTiken a bondon belüli `transmit-hash-policy`.',
        ]],
      },
      {
        cim: 'Cisco és MikroTik egymás mellett',
        szoveg: [[
          'Köteg: Cisco `channel-group N mode …` a tagon, `interface port-channel N` a logikai porton; MikroTik `/interface bonding add slaves=… mode=…`.',
          'LACP: Cisco `mode active|passive`; MikroTik `mode=802.3ad lacp-mode=active|passive`. Az LACP a két gyártó között is együttműködik.',
          'L3: Cisco `no switchport` + `ip address` a Port-channelen; MikroTik `/ip address add address=… interface=bond1`.',
          'Ellenőrzés: Cisco `show etherchannel summary`, `show etherchannel load-balance`; MikroTik `/interface bonding print`, `/interface bonding monitor bond1 once`.',
        ]],
      },
    ],
    gyartok: {
      juniper: {
        leiras: [
          'Két telephely eszköze (R1 és R2, Juniper EX) két kábellel van összekötve, mindegyik mögött egy-egy PC. A két kábelt egyetlen routolt köteggé (ae0) fogod össze, amelynek IP-címe van (10.0.0.0/30), és statikus útvonalakkal teszed elérhetővé a PC-k hálózatát.',
          'Összefoglaló gyakorlás: LACP, routolt köteg, statikus útvonal és a kiesés kipróbálása. A PC-k IP-címe és átjárója már be van állítva.',
        ],
        lepesek: [
          {
            cel: 'A PC-k felé néző port (ge-0/0/0) legyen routolt port az átjáró-címmel.',
            parancsok: 'R1: `set interfaces ge-0/0/0 unit 0 family inet address 192.168.{V}.1/24`; R2: `set interfaces ge-0/0/0 unit 0 family inet address 192.168.{W}.1/24` (mindkettőn `commit`)',
            tippek: ['A port attól routolt, hogy `family inet` címet kap.'],
          },
          {
            cel: 'Fogd össze a ge-0/0/22 és ge-0/0/23 portot az ae0 kötegbe LACP-vel (R1 active, R2 passive).',
            parancsok: '`set chassis aggregated-devices ethernet device-count 1`, két `ether-options 802.3ad ae0`, `lacp active` / `lacp passive`, `commit`',
            tippek: ['A device-count nélkül nincs ae interfész.', 'Ellenőrzés: `show lacp interfaces`.'],
          },
          {
            cel: 'Adj címet a kötegnek: R1 10.0.0.1/30, R2 10.0.0.2/30.',
            parancsok: 'R1: `set interfaces ae0 unit 0 family inet address 10.0.0.1/30`; R2: `set interfaces ae0 unit 0 family inet address 10.0.0.2/30`, `commit`',
            tippek: ['Az IP-cím az ae0 egységén van, nem a tagokon.'],
          },
          {
            cel: 'Vezess statikus útvonalat mindkét eszközön a másik telephely hálózata felé.',
            parancsok: 'R1: `set routing-options static route 192.168.{W}.0/24 next-hop 10.0.0.2`; R2: `set routing-options static route 192.168.{V}.0/24 next-hop 10.0.0.1`, `commit`',
            tippek: ['A next-hop a túloldali cím a kötegen.', 'Ellenőrzés: `show route` – „Static/5”.'],
          },
          { cel: 'Ellenőrizd: PC1 érje el PC2-t.', parancsok: 'PC1: `ping 192.168.{W}.{H2}`', tippek: ['Az első ping az ARP miatt elveszhet.'] },
          {
            cel: 'Próbáld ki a kiesést: tiltsd le R1 ge-0/0/22 portját, nézd meg PC2 felől, hogy a kapcsolat él, majd kapcsold vissza.',
            parancsok: 'R1: `set interfaces ge-0/0/22 disable`, `commit`; PC2: `ping 192.168.{V}.{H1}`; R1: `delete interfaces ge-0/0/22 disable`, `commit`',
            tippek: ['A köteg a megmaradt tagon él tovább.'],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz',
            eszkoz: 'R1',
            szoveg: 'Kezdjük R1-gyel: kattints rá.',
            miert: 'R1 és R2 EX switch, de itt routerként dolgoznak: minden használt portjuk routolt lesz.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'R1',
            szoveg: 'R1 átjáró-portja: `configure`, `set interfaces ge-0/0/0 unit 0 family inet address 192.168.{V}.1/24`, `commit and-quit`.',
            miert: 'A PC1 felé néző port routolt port, ez lesz PC1 átjárója.',
            be: ['configure', 'set interfaces ge-0/0/0 unit 0 family inet address 192.168.{V}.1/24', 'commit and-quit'],
            kesz: { tipus: 'routed-port', eszkoz: 'R1', port: 'ge-0/0/0', ip: '192.168.{V}.1', hossz: 24 },
          },
          {
            hol: 'terminal',
            eszkoz: 'R2',
            szoveg: 'R2 átjáró-portja: `configure`, `set interfaces ge-0/0/0 unit 0 family inet address 192.168.{W}.1/24`, `commit and-quit`.',
            miert: 'Ugyanez a másik telephelyen.',
            be: ['configure', 'set interfaces ge-0/0/0 unit 0 family inet address 192.168.{W}.1/24', 'commit and-quit'],
            kesz: { tipus: 'routed-port', eszkoz: 'R2', port: 'ge-0/0/0', ip: '192.168.{W}.1', hossz: 24 },
          },
          {
            hol: 'terminal',
            eszkoz: 'R1',
            szoveg: 'A köteg R1-en: `configure`, `set chassis aggregated-devices ethernet device-count 1`, `set interfaces ge-0/0/22 ether-options 802.3ad ae0`, `set interfaces ge-0/0/23 ether-options 802.3ad ae0`, `set interfaces ae0 aggregated-ether-options lacp active`, `commit and-quit`.',
            miert: 'R1 kezdeményezi az LACP egyeztetést; a másik oldal még nincs kész.',
            be: [
              'configure',
              'set chassis aggregated-devices ethernet device-count 1',
              'set interfaces ge-0/0/22 ether-options 802.3ad ae0',
              'set interfaces ge-0/0/23 ether-options 802.3ad ae0',
              'set interfaces ae0 aggregated-ether-options lacp active',
              'commit and-quit',
            ],
            kesz: { tipus: 'ec-hiba', eszkoz: 'R1', port: 'ge-0/0/22', allapot: 'I' },
          },
          {
            hol: 'terminal',
            eszkoz: 'R2',
            szoveg: 'A köteg R2-n: `configure`, `set chassis aggregated-devices ethernet device-count 1`, `set interfaces ge-0/0/22 ether-options 802.3ad ae0`, `set interfaces ge-0/0/23 ether-options 802.3ad ae0`, `set interfaces ae0 aggregated-ether-options lacp passive`, `commit and-quit`.',
            miert: 'R2 válaszol, a köteg összeáll.',
            be: [
              'configure',
              'set chassis aggregated-devices ethernet device-count 1',
              'set interfaces ge-0/0/22 ether-options 802.3ad ae0',
              'set interfaces ge-0/0/23 ether-options 802.3ad ae0',
              'set interfaces ae0 aggregated-ether-options lacp passive',
              'commit and-quit',
            ],
            kesz: [
              { tipus: 'ec-csatorna', eszkoz: 'R1', po: 'ae0', tagok: ['ge-0/0/22', 'ge-0/0/23'], proto: 'lacp' },
              { tipus: 'ec-csatorna', eszkoz: 'R2', po: 'ae0', tagok: ['ge-0/0/22', 'ge-0/0/23'], proto: 'lacp' },
            ],
          },
          {
            hol: 'terminal',
            eszkoz: 'R1',
            szoveg: 'A köteg címe R1-en: `configure`, `set interfaces ae0 unit 0 family inet address 10.0.0.1/30`, `commit and-quit`.',
            miert: 'Az ae0 routolt interfész lesz.',
            be: ['configure', 'set interfaces ae0 unit 0 family inet address 10.0.0.1/30', 'commit and-quit'],
            kesz: { tipus: 'ec-l3', eszkoz: 'R1', po: 'ae0', ip: '10.0.0.1', hossz: 30 },
          },
          {
            hol: 'terminal',
            eszkoz: 'R2',
            szoveg: 'És R2-n: `configure`, `set interfaces ae0 unit 0 family inet address 10.0.0.2/30`, `commit and-quit`.',
            miert: 'A /30-as hálózat két címe.',
            be: ['configure', 'set interfaces ae0 unit 0 family inet address 10.0.0.2/30', 'commit and-quit'],
            kesz: { tipus: 'ec-l3', eszkoz: 'R2', po: 'ae0', ip: '10.0.0.2', hossz: 30 },
          },
          {
            hol: 'terminal',
            eszkoz: 'R1',
            szoveg: 'Statikus útvonal R1-en: `configure`, `set routing-options static route 192.168.{W}.0/24 next-hop 10.0.0.2`, `commit and-quit`.',
            miert: 'R1 nem ismeri a túloldali LAN-t, meg kell tanítani.',
            be: ['configure', 'set routing-options static route 192.168.{W}.0/24 next-hop 10.0.0.2', 'commit and-quit'],
            kesz: { tipus: 'utvonal', eszkoz: 'R1', halozat: '192.168.{W}.0/24', kod: 'S', kovetkezo: '10.0.0.2' },
          },
          {
            hol: 'terminal',
            eszkoz: 'R2',
            szoveg: 'És vissza, R2-n: `configure`, `set routing-options static route 192.168.{V}.0/24 next-hop 10.0.0.1`, `commit and-quit`.',
            miert: 'Kétirányú útvonal kell.',
            be: ['configure', 'set routing-options static route 192.168.{V}.0/24 next-hop 10.0.0.1', 'commit and-quit'],
            kesz: { tipus: 'utvonal', eszkoz: 'R2', halozat: '192.168.{V}.0/24', kod: 'S', kovetkezo: '10.0.0.1' },
          },
          {
            hol: 'terminal',
            eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{W}.{H2}`.',
            miert: 'A ping a köteg egyik tagján megy át.',
            be: ['ping 192.168.{W}.{H2}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'R1',
            szoveg: 'Kiesés-próba R1-en: `configure`, `set interfaces ge-0/0/22 disable`, `commit and-quit`.',
            miert: 'Az egyik tag kiesik, a köteg a másikon él tovább.',
            be: ['configure', 'set interfaces ge-0/0/22 disable', 'commit and-quit'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'R1', po: 'ae0', tagok: ['ge-0/0/23'], proto: 'lacp', nincs: ['ge-0/0/22'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'PC2',
            szoveg: 'PC2 parancssorában: `ping 192.168.{V}.{H1}`.',
            miert: 'A kapcsolat megmaradt.',
            be: ['ping 192.168.{V}.{H1}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
          },
          {
            hol: 'terminal',
            eszkoz: 'R1',
            szoveg: 'Visszakapcsolás R1-en: `configure`, `delete interfaces ge-0/0/22 disable`, `commit and-quit`.',
            miert: 'A tag visszatér a kötegbe.',
            be: ['configure', 'delete interfaces ge-0/0/22 disable', 'commit and-quit'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'R1', po: 'ae0', tagok: ['ge-0/0/22', 'ge-0/0/23'], proto: 'lacp' },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a routolt portokat, a köteget, az útvonalakat és a pinget nézi.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        valtozok: {
          V: { tipus: 'szam', alap: 10, min: 2, max: 120 },
          W: { tipus: 'szam', alap: 20, min: 121, max: 250 },
          H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
          H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
        },
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', atjaro: '192.168.{V}.1', hova: 'R1 ge-0/0/0' },
          { eszkoz: 'PC2', ip: '192.168.{W}.{H2}', maszk: '255.255.255.0', atjaro: '192.168.{W}.1', hova: 'R2 ge-0/0/0' },
          { eszkoz: 'R1', interfesz: 'ae0', ip: '10.0.0.1/30', hova: 'R2 (köteg)' },
          { eszkoz: 'R2', interfesz: 'ae0', ip: '10.0.0.2/30', hova: 'R1 (köteg)' },
        ],
        topologia: {
          meret: { szel: 800, mag: 420 },
          eszkozok: [
            { nev: 'R1', tipus: 'switch', x: 30, y: 70 },
            { nev: 'R2', tipus: 'switch', x: 430, y: 70 },
            { nev: 'PC1', tipus: 'pc', x: 130, y: 270 },
            { nev: 'PC2', tipus: 'pc', x: 530, y: 270 },
          ],
          kabelek: [
            ['R1', 'ge-0/0/0', 'PC1', 'FastEthernet0'],
            ['R2', 'ge-0/0/0', 'PC2', 'FastEthernet0'],
            ['R1', 'ge-0/0/22', 'R2', 'ge-0/0/22'],
            ['R1', 'ge-0/0/23', 'R2', 'ge-0/0/23'],
          ],
        },
        kiindulo: {
          PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', atjaro: '192.168.{V}.1' },
          PC2: { ip: '192.168.{W}.{H2}', maszk: '255.255.255.0', atjaro: '192.168.{W}.1' },
        },
        celok: [
          {
            tipus: 'routed-port',
            eszkoz: 'R1',
            port: 'ge-0/0/0',
            ip: '192.168.{V}.1',
            hossz: 24,
            szoveg: 'R1 ge-0/0/0: routolt port, 192.168.{V}.1 /24',
          },
          {
            tipus: 'routed-port',
            eszkoz: 'R2',
            port: 'ge-0/0/0',
            ip: '192.168.{W}.1',
            hossz: 24,
            szoveg: 'R2 ge-0/0/0: routolt port, 192.168.{W}.1 /24',
          },
          {
            tipus: 'ec-csatorna',
            eszkoz: 'R1',
            po: 'ae0',
            tagok: ['ge-0/0/22', 'ge-0/0/23'],
            proto: 'lacp',
            szoveg: 'R1 ae0: mindkét tag a kötegben, LACP',
          },
          {
            tipus: 'ec-csatorna',
            eszkoz: 'R2',
            po: 'ae0',
            tagok: ['ge-0/0/22', 'ge-0/0/23'],
            proto: 'lacp',
            szoveg: 'R2 ae0: mindkét tag a kötegben, LACP',
          },
          { tipus: 'ec-l3', eszkoz: 'R1', po: 'ae0', ip: '10.0.0.1', hossz: 30, szoveg: 'R1 ae0: 10.0.0.1 /30' },
          { tipus: 'ec-l3', eszkoz: 'R2', po: 'ae0', ip: '10.0.0.2', hossz: 30, szoveg: 'R2 ae0: 10.0.0.2 /30' },
          {
            tipus: 'utvonal',
            eszkoz: 'R1',
            halozat: '192.168.{W}.0/24',
            kod: 'S',
            kovetkezo: '10.0.0.2',
            szoveg: 'R1: statikus útvonal a PC2 hálózata felé',
          },
          {
            tipus: 'utvonal',
            eszkoz: 'R2',
            halozat: '192.168.{V}.0/24',
            kod: 'S',
            kovetkezo: '10.0.0.1',
            szoveg: 'R2: statikus útvonal a PC1 hálózata felé',
          },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy' },
        ],
        magyarazat: [
          {
            cim: 'Miért jó a köteg?',
            szoveg: [
              'Több fizikai kábel egy logikai linkké áll össze: a sávszélesség összeadódik, a feszítőfa egyetlen kábelnek látja, és egy kábel kiesése nem szakítja meg a kapcsolatot.',
              'Egy folyam (azonos cím-pár) mindig ugyanazon a tagon megy, így a keretek sorrendje nem borul fel.',
            ],
          },
          {
            cim: 'Statikus és LACP köteg',
            szoveg: [
              [
                'Statikus: nincs egyeztetés. Gyors, de a hibás bekötést nem veszi észre.',
                'LACP (IEEE 802.3ad): a két oldal egyeztet. Az active kezdeményez, a passive csak válaszol; passive–passive nem áll össze.',
              ],
            ],
          },
          {
            cim: 'Link-aggregáció Junoson',
            szoveg: [
              [
                'A köteg neve `ae0`, `ae1`…; előbb meg kell mondani, hány jöhet létre: `set chassis aggregated-devices ethernet device-count 2`.',
                'A tagport: `set interfaces ge-0/0/22 ether-options 802.3ad ae0`. A tagon nem lehet `unit` beállítás (valódi EX-en a gyári `unit 0`-t előbb törölni kell: `delete interfaces ge-0/0/22 unit 0`).',
                'LACP: `set interfaces ae0 aggregated-ether-options lacp active|passive`. Ha nincs LACP sor, a köteg statikus.',
                'A VLAN- vagy IP-beállítás az `ae` interfészre kerül, nem a tagokra.',
                'Ellenőrzés: `show lacp interfaces`, `show interfaces terse` (a tagnál `aenet --> ae0.0`).',
                'A terheléselosztás (hash) módosítása ebben a Junos-változatban nem része a feladatnak.',
              ],
            ],
          },
        ],
      },
      mikrotik: {
        leiras: [
          'Két telephely routere (R1 és R2, MikroTik CRS326) két kábellel van összekötve (ether1 és ether2), mindegyik mögött egy-egy PC van (ether10). A két kábelt egyetlen bonding-interfésszé fogod össze, '
            + 'amelynek IP-címe van (a két router ezen a 10.0.0.0/30 hálózaton éri el egymást), és statikus útvonalakkal teszed elérhetővé a PC-k hálózatát.',
          'Ez az összefoglaló gyakorlás: LACP-s bond, routolt (L3) köteg, terheléselosztás, és a kiesés kipróbálása. Minden port a gyári bridge-ben van – a routolt portokat ki kell venni belőle. '
            + 'A PC-k IP-címe és alapértelmezett átjárója már be van állítva (lásd a címtervet).',
        ],
        lepesek: [
          {
            cel: 'Vedd ki a bridge-ből a PC felé néző portot (ether10), és add meg rajta az átjáró-címet: a PC-k alapértelmezett átjárója ez a cím lesz.',
            parancsok: 'R1: `/interface bridge port remove [find interface=ether10]`, `/ip address add address=192.168.{V}.1/24 interface=ether10`; R2: ugyanígy 192.168.{W}.1',
            tippek: [
              'A bridge-portra tett IP-cím nem működik: a portnak a routerhez kell tartoznia, nem a bridge-hez.',
              'Ellenőrzés: `/ip address print`.',
            ],
          },
          {
            cel: 'Vedd ki a bridge-ből a két összekötő portot (ether1, ether2), és fogd össze őket LACP-s bondba (R1 kezdeményezzen, R2 válaszoljon).',
            parancsok: 'R1: `/interface bridge port remove [find interface=ether1]`, ugyanígy ether2; `/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad`; R2: ugyanígy `lacp-mode=passive`',
            tippek: [
              'A bond tagja nem lehet bridge-port. A bond maga sem kerül a bridge-be: routolt interfész lesz.',
              'Ellenőrzés: `/interface bonding monitor bond1 once` – az active-ports mindkét tagot mutatja.',
            ],
          },
          {
            cel: 'Add meg a bondnak a címét: a két router a 10.0.0.0/30 hálózaton van (R1 a .1, R2 a .2).',
            parancsok: 'R1: `/ip address add address=10.0.0.1/30 interface=bond1`; R2: `/ip address add address=10.0.0.2/30 interface=bond1`',
            tippek: [
              'Az IP-cím a bond-interfészen van, nem a tagokon.',
              'A /30 hálózatban két használható cím van, pontosan a két routernek.',
            ],
          },
          {
            cel: 'Vezess statikus útvonalat mindkét routeren a másik telephely PC-hálózata felé, a bond túloldali címére.',
            parancsok: 'R1: `/ip route add dst-address=192.168.{W}.0/24 gateway=10.0.0.2`; R2: `/ip route add dst-address=192.168.{V}.0/24 gateway=10.0.0.1`',
            tippek: [
              'A gateway a túloldali router címe a bonden.',
              'Ellenőrzés: `/ip route print` – az útvonal „S” (static) jelzéssel szerepel.',
            ],
          },
          {
            cel: 'Állítsd át R1 bondjának terheléselosztását, hogy a tagot az IP-címek és a portszámok együtt válasszák ki ({HASH}).',
            parancsok: 'R1: `/interface bonding set bond1 transmit-hash-policy={HASH}`',
            tippek: [
              'Értékek: layer-2 (MAC; gyári), layer-2-and-3 (MAC + IP), layer-3-and-4 (IP + portszám).',
              'Routolt kötegen a MAC-címek mindig ugyanazok (a két router), ezért a layer-2 nem oszt: az IP-alapú hash jobb.',
            ],
          },
          {
            cel: 'Ellenőrizd a működést: PC1 érje el PC2-t.',
            parancsok: 'PC1: `ping 192.168.{W}.{H2}`',
            tippek: [
              'A ping a bond egyik tagján megy át. Ha nem érkezik válasz, nézd meg a címeket és az útvonalakat mindkét routeren.',
              'Az első ping az ARP miatt elveszhet.',
            ],
          },
          {
            cel: 'Próbáld ki a kiesést: tiltsd le R1 ether1 portját, nézd meg, hogy a PC-k így is elérik egymást (PC2 felől), majd kapcsold vissza.',
            parancsok: 'R1: `/interface set ether1 disabled=yes`; PC2: `ping 192.168.{V}.{H1}`; R1: `/interface set ether1 disabled=no`',
            tippek: [
              'A bond a megmaradt tagon él tovább; az IP-címe és az útvonalak változatlanok.',
              'A vizsgálat után kapcsold vissza a portot.',
            ],
          },
        ],
        bemutato: [
          {
            hol: 'eszkoz', eszkoz: 'R1',
            szoveg: 'Kezdjük R1-gyel: kattints rá.',
            miert: 'R1 és R2 között készítünk egy routolt köteget; az egyik végén kezdjük.',
            kesz: { tipus: 'kivalasztva', eszkoz: 'R1' },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'R1-en: `/interface bridge port remove [find interface=ether10]`, majd `/ip address add address=192.168.{V}.1/24 interface=ether10`.',
            miert: 'A PC felé néző port kikerül a bridge-ből, és saját IP-címet kap: ez a PC átjárója. Bridge-porton az IP-cím nem működne.',
            be: ['/interface bridge port remove [find interface=ether10]', '/ip address add address=192.168.{V}.1/24 interface=ether10'],
            kesz: { tipus: 'routed-port', eszkoz: 'R1', port: 'ether10', ip: '192.168.{V}.1', hossz: 24 },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'R2-n: `/interface bridge port remove [find interface=ether10]`, majd `/ip address add address=192.168.{W}.1/24 interface=ether10`.',
            miert: 'A másik telephely PC-jének átjárója.',
            be: ['/interface bridge port remove [find interface=ether10]', '/ip address add address=192.168.{W}.1/24 interface=ether10'],
            kesz: { tipus: 'routed-port', eszkoz: 'R2', port: 'ether10', ip: '192.168.{W}.1', hossz: 24 },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'R1-en: távolítsd el az ether1 és ether2 portot a bridge-ből, majd `/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad`.',
            miert: 'A mode=802.3ad az LACP. A bondot most nem tesszük a bridge-be: routolt interfész lesz. R2 még nincs kész, ezért a tagok egyelőre önállóak.',
            be: ['/interface bridge port remove [find interface=ether1]', '/interface bridge port remove [find interface=ether2]',
              '/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad'],
            kesz: { tipus: 'ec-hiba', eszkoz: 'R1', port: 'ether1', allapot: 'I' },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'R2-n ugyanez passzív móddal: `/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad lacp-mode=passive`.',
            miert: 'A passive oldal válaszol az egyeztetésre, így a köteg összeáll.',
            be: ['/interface bridge port remove [find interface=ether1]', '/interface bridge port remove [find interface=ether2]',
              '/interface bonding add name=bond1 slaves=ether1,ether2 mode=802.3ad lacp-mode=passive'],
            kesz: [
              { tipus: 'ec-csatorna', eszkoz: 'R2', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp' },
              { tipus: 'ec-csatorna', eszkoz: 'R1', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp' },
            ],
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'R1-en: `/ip address add address=10.0.0.1/30 interface=bond1`.',
            miert: 'Az IP-cím a bonden van: a két fizikai kábel egyetlen L3 interfészként viselkedik.',
            be: ['/ip address add address=10.0.0.1/30 interface=bond1'],
            kesz: { tipus: 'ec-l3', eszkoz: 'R1', po: 'bond1', ip: '10.0.0.1', hossz: 30 },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'R2-n: `/ip address add address=10.0.0.2/30 interface=bond1`.',
            miert: 'A másik végén a /30 hálózat másik címe.',
            be: ['/ip address add address=10.0.0.2/30 interface=bond1'],
            kesz: { tipus: 'ec-l3', eszkoz: 'R2', po: 'bond1', ip: '10.0.0.2', hossz: 30 },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'R1-en: `/ip route add dst-address=192.168.{W}.0/24 gateway=10.0.0.2`.',
            miert: 'R1 nem ismeri a másik telephely hálózatát; a statikus útvonal a következő ugrást, R2-t adja meg a bonden.',
            be: ['/ip route add dst-address=192.168.{W}.0/24 gateway=10.0.0.2'],
            kesz: { tipus: 'parancs', eszkoz: 'R1', szavak: ['/ip', 'route', 'add'] },
          },
          {
            hol: 'terminal', eszkoz: 'R2',
            szoveg: 'R2-n: `/ip route add dst-address=192.168.{V}.0/24 gateway=10.0.0.1`.',
            miert: 'A válasznak is vissza kell találnia: R2-nek is kell útvonal R1 mögötti hálózathoz.',
            be: ['/ip route add dst-address=192.168.{V}.0/24 gateway=10.0.0.1'],
            kesz: { tipus: 'parancs', eszkoz: 'R2', szavak: ['/ip', 'route', 'add'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'R1-en: `/interface bonding set bond1 transmit-hash-policy={HASH}`.',
            miert: 'Routolt kötegen a két router MAC-címe mindig ugyanaz, ezért a MAC-alapú hash nem osztana. Az IP-címekből és portszámokból számolt hash a folyamokat elosztja a tagok közt.',
            be: ['/interface bonding set bond1 transmit-hash-policy={HASH}'],
            kesz: { tipus: 'ec-hash', eszkoz: 'R1', po: 'bond1', mod: '{HASH}' },
          },
          {
            hol: 'terminal', eszkoz: 'PC1',
            szoveg: 'PC1 parancssorában: `ping 192.168.{W}.{H2}` (PC2).',
            miert: 'A csomag R1-re, onnan a bond egyik tagján át R2-re, végül PC2-re megy.',
            be: ['ping 192.168.{W}.{H2}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Kiesés-próba: R1-en `/interface set ether1 disabled=yes`.',
            miert: 'Az egyik tag kiesik, a bond a másikon él tovább; az IP-címe nem változik, az útvonalak érvényben maradnak.',
            be: ['/interface set ether1 disabled=yes'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'R1', po: 'bond1', tagok: ['ether2'], nincs: ['ether1'], proto: 'lacp' },
          },
          {
            hol: 'terminal', eszkoz: 'PC2',
            szoveg: 'PC2-n az ellenkező irányból: `ping 192.168.{V}.{H1}` (PC1).',
            miert: 'A forgalom átterelődött a megmaradt tagra, a kapcsolat működik.',
            be: ['ping 192.168.{V}.{H1}'],
            kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
          },
          {
            hol: 'terminal', eszkoz: 'R1',
            szoveg: 'Visszakapcsolás: R1-en `/interface set ether1 disabled=no`.',
            miert: 'A tag visszatér a bondba. Mindig kapcsold vissza, amit a vizsgálathoz lekapcsoltál.',
            be: ['/interface set ether1 disabled=no'],
            kesz: { tipus: 'ec-csatorna', eszkoz: 'R1', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp' },
          },
          {
            hol: 'ellenorzes',
            szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
            miert: 'Az ellenőrzés a bond protokollját, a címét és a terheléselosztását nézi, és pinggel igazolja a működést.',
            kesz: { tipus: 'ellenorzes' },
          },
        ],
        cimterv: [
          { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', atjaro: '192.168.{V}.1', hova: 'R1 ether10' },
          { eszkoz: 'PC2', ip: '192.168.{W}.{H2}', maszk: '255.255.255.0', atjaro: '192.168.{W}.1', hova: 'R2 ether10' },
          { eszkoz: 'R1 bond1', ip: '10.0.0.1', maszk: '255.255.255.252', hova: 'R1 ether1-2' },
          { eszkoz: 'R2 bond1', ip: '10.0.0.2', maszk: '255.255.255.252', hova: 'R2 ether1-2' },
        ],
        topologia: {
          meret: { szel: 1090, mag: 420 },
          eszkozok: [
            { nev: 'R1', tipus: 'switch', x: 120, y: 70 },
            { nev: 'R2', tipus: 'switch', x: 660, y: 70 },
            { nev: 'PC1', tipus: 'pc', x: 120, y: 270 },
            { nev: 'PC2', tipus: 'pc', x: 660, y: 270 },
          ],
          kabelek: [
            ['R1', 'ether10', 'PC1', 'FastEthernet0'],
            ['R2', 'ether10', 'PC2', 'FastEthernet0'],
            ['R1', 'ether1', 'R2', 'ether1'],
            ['R1', 'ether2', 'R2', 'ether2'],
          ],
        },
        celok: [
          { tipus: 'routed-port', eszkoz: 'R1', port: 'ether10', ip: '192.168.{V}.1', hossz: 24, szoveg: 'R1 ether10: 192.168.{V}.1/24, nem bridge-port' },
          { tipus: 'routed-port', eszkoz: 'R2', port: 'ether10', ip: '192.168.{W}.1', hossz: 24, szoveg: 'R2 ether10: 192.168.{W}.1/24, nem bridge-port' },
          { tipus: 'ec-csatorna', eszkoz: 'R1', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp', szoveg: 'R1 bond1: ether1 és ether2 a kötegben, LACP (802.3ad)' },
          { tipus: 'ec-csatorna', eszkoz: 'R2', po: 'bond1', tagok: ['ether1', 'ether2'], proto: 'lacp', szoveg: 'R2 bond1: ether1 és ether2 a kötegben, LACP (802.3ad)' },
          { tipus: 'ec-l3', eszkoz: 'R1', po: 'bond1', ip: '10.0.0.1', hossz: 30, szoveg: 'R1 bond1: 10.0.0.1/30, nem bridge-port' },
          { tipus: 'ec-l3', eszkoz: 'R2', po: 'bond1', ip: '10.0.0.2', hossz: 30, szoveg: 'R2 bond1: 10.0.0.2/30, nem bridge-port' },
          { tipus: 'ec-hash', eszkoz: 'R1', po: 'bond1', mod: '{HASH}', szoveg: 'R1 bond1: transmit-hash-policy={HASH}' },
          { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (a routolt bond átviszi)' },
          { tipus: 'ping', honnan: 'PC2', cel: 'PC1', vart: true, szoveg: 'Ping PC2 → PC1 megy' },
        ],
        valtozok: {
          V: { tipus: 'szam', alap: 10, min: 2, max: 120 },
          W: { tipus: 'szam', alap: 20, min: 121, max: 250 },
          H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
          H2: { tipus: 'szam', alap: 12, min: 2, max: 250 },
          HASH: { tipus: 'lista', alap: 'layer-3-and-4', lista: ['layer-2-and-3', 'layer-3-and-4'] },
        },
        gyarto: 'mikrotik',
      },
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
