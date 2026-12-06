/*
 * Haloszim feladat: EtherChannel hibakeresés – PAgP, hibás párosítás, eltérő portbeállítás (etherchannel-2), Cisco
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 * A feszítőfa (STP) ebben a feladatban szimulált: stp: true – a hibás statikus köteget a védelem letiltja (err-disabled).
 *
 * Topológia: PC1 – SW1 ══ SW2 ══ SW3 ══ SW4 – PC2, a switchek között két-két kábellel (három köteg).
 *   Po1 (SW1–SW2, Gi0/1-2): PAgP – mindkét oldal „auto”  → nem alakul ki köteg.
 *   Po2 (SW2–SW3, Fa0/21-22): SW2 „on”, SW3 „active”      → hibás párosítás, a statikus oldal err-disabled.
 *   Po3 (SW3–SW4, Fa0/23-24): SW4 Fa0/24 más módban van   → a port „s” (suspended).
 * A PAgP Cisco-saját protokoll: csak Cisco eszközök között működik (MikroTikben nincs).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'etherchannel-2',
    tipus: 'EtherChannel',
    cim: 'EtherChannel hibakeresés: PAgP és hibás párosítások',
    szint: 'haladó',
    stp: true,
    valtozok: {
      V: { tipus: 'szam', alap: 10, min: 2, max: 250 },
      H1: { tipus: 'szam', alap: 11, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 12, min: 2, max: 250, kulonbozik: ['H1'] },
    },
    leiras: [
      'Négy Cisco switch (SW1–SW4) van egymás után kötve, a szomszédok között két-két kábellel. Mindegyik kábelpárból EtherChannelt akartak csinálni, de valaki elrontotta a beállításokat: '
        + 'a háromból egyik köteg sem működik rendesen, és mindegyiknek más a hibája.',
      'A feladatod, hogy a show etherchannel summary kimenetéből kiolvasd, melyik köteggel mi a baj, kijavítsd a hibákat, és a végén mindhárom köteg működjön. '
        + 'Az első köteg a Cisco saját protokollját (PAgP) használja – ez a protokoll MikroTikben nem létezik.',
      'A PC-k VLAN-ja és IP-címe már be van állítva (lásd a címtervet).',
    ],
    lepesek: [
      {
        cel: 'Nézd meg SW1-en, milyen állapotban van az 1-es köteg: a portok mellett milyen jelzés áll, és van-e Port-channel egyáltalán?',
        parancsok: 'SW1: `show etherchannel summary`',
        tippek: [
          'A jelzések: P = bundled (rendben), I = stand-alone (nincs partner), s = suspended (eltérő beállítás), D = down.',
          'Ha a portok „I” állapotúak, a másik oldal nem tárgyal velük, vagy a mód nem illik a másik oldaléhoz.',
        ],
      },
      {
        cel: 'Javítsd ki az 1-es köteget: a PAgP-ben a két „auto” mód egymásra vár, senki nem kezdeményez. Állítsd az SW1 oldalát kezdeményezőre.',
        parancsok: 'SW1: `interface range gigabitEthernet 0/1 - 2`, `channel-group 1 mode desirable`',
        tippek: [
          'PAgP: desirable kezdeményez, auto csak válaszol. A desirable–desirable és a desirable–auto jó; az auto–auto nem.',
          'Az LACP-ben ugyanez az active és passive párja.',
        ],
      },
      {
        cel: 'Nézd meg SW2-n a 2-es köteget (SW3 felé): mi történt a portokkal?',
        parancsok: 'SW2: `show etherchannel summary`',
        tippek: [
          'Statikus (on) és LACP (active) között nincs egyeztetés: a két oldal nem érti egymást, és a feszítőfa védelme letiltja a statikus oldal portjait (err-disabled).',
          'A konzolon a %SPANTREE-2-CHNL_MISCFG és a %PM-4-ERR_DISABLE üzenet jelzi.',
        ],
      },
      {
        cel: 'Javítsd ki a 2-es köteget: legyen mindkét oldal LACP-s. Az err-disabled portokat a javítás után kapcsold le és vissza.',
        parancsok: 'SW2: `interface range fastEthernet 0/21 - 22`, `no channel-group`, `channel-group 2 mode active`, `shutdown`, `no shutdown`',
        tippek: [
          'A hibás oldal SW2 (a statikus). Azt kell átállítani; SW3 már jó. A csoport protokollját nem lehet menet közben átírni: előbb `no channel-group`, utána új mód.',
          'Az err-disabled portot a beállítás javítása után a shutdown, majd a no shutdown hozza vissza.',
        ],
      },
      {
        cel: 'Nézd meg SW4-en a 3-as köteget: miért „s” (suspended) az egyik port?',
        parancsok: 'SW4: `show etherchannel summary`, `show running-config`',
        tippek: [
          'Egy kötegben minden tagnak azonos beállításúnak kell lennie (sebesség, duplex, trunk vagy access, VLAN). Az eltérő tagot a switch felfüggeszti.',
          'A running-config a Fa0/24 szakaszában mutatja a switchport mode sort; a Port-channel3 trunk, a tagnak is annak kell lennie.',
        ],
      },
      {
        cel: 'Javítsd ki a 3-as köteget: az eltérő módú portot állítsd a kötegével megegyező (trunk) módba.',
        parancsok: 'SW4: `interface fastEthernet 0/24`, `switchport mode trunk`',
        tippek: [
          'A tag beállításának egyeznie kell a Port-channel beállításával: itt trunk.',
          'Pár másodperc múlva az LACP újra bekapcsolja a portot a kötegbe.',
        ],
      },
      {
        cel: 'Ellenőrizd a teljes lánc működését: PC1 érje el PC2-t.',
        parancsok: 'PC1: `ping 192.168.{V}.{H2}`',
        tippek: [
          'A feszítőfa újraszámolja a fát, amikor a kötegek kialakulnak; az első ping elveszhet.',
          'Ha nem megy át, nézd meg mindhárom köteget: `show etherchannel summary` minden switchen.',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW1',
        szoveg: 'Kezdjük SW1-gyel: kattints rá.',
        miert: 'Az 1-es köteggel kezdjük: SW1 és SW2 között.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW1' },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en (előbb `enable`): `show etherchannel summary`.',
        miert: 'A Gi0/1 és Gi0/2 mellett „I” (stand-alone) áll, a Port-channel1 mellett „SD” (Layer 2, down): a köteg nem alakult ki. '
          + 'A protokoll oszlop PAgP: mindkét oldal „auto” módban van, és senki nem kezdeményez.',
        be: ['enable', 'show etherchannel summary'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['show', 'etherchannel', 'summary'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `interface range gigabitEthernet 0/1 - 2`, majd `channel-group 1 mode desirable`.',
        miert: 'A desirable mód kezdeményezi a PAgP-egyeztetést, az auto oldal pedig válaszol rá: a köteg összeáll. '
          + 'Figyeld a megjelenő %EC-5-BUNDLE üzeneteket.',
        be: ['configure terminal', 'interface range gigabitEthernet 0/1 - 2', 'channel-group 1 mode desirable', 'end'],
        kesz: [
          { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'pagp' },
          { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'pagp' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n (előbb `enable`): `show etherchannel summary`.',
        miert: 'A Fa0/21 és Fa0/22 portok „D” (down) állapotúak: err-disabled lettek. SW2 oldala statikus (on), SW3 oldala LACP (active); '
          + 'az egyik oldal nem egyeztet, a másik igen, ezért a kötegbe kerülő forgalom hurkot okozhatna – a védelem letiltja a statikus oldal portjait.',
        be: ['enable', 'show etherchannel summary'],
        kesz: { tipus: 'parancs', eszkoz: 'SW2', szavak: ['show', 'etherchannel', 'summary'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `interface range fastEthernet 0/21 - 22`, `no channel-group`, `channel-group 2 mode active`, `shutdown`, `no shutdown`.',
        miert: 'A kötegben a protokoll nem módosítható (az IOS elutasítja: „Channel protocol mismatch”), ezért a csoportot előbb törölni kell. Mindkét oldal LACP-s lett, tehát egyeznek. '
          + 'A letiltott portokat a javítás után a shutdown / no shutdown hozza vissza.',
        be: ['configure terminal', 'interface range fastEthernet 0/21 - 22', 'no channel-group', 'channel-group 2 mode active', 'shutdown', 'no shutdown', 'end'],
        kesz: [
          { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 2, tagok: ['FastEthernet0/21', 'FastEthernet0/22'], proto: 'lacp' },
          { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 2, tagok: ['FastEthernet0/21', 'FastEthernet0/22'], proto: 'lacp' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW4',
        szoveg: 'SW4-en (előbb `enable`): `show etherchannel summary`, majd `show running-config`.',
        miert: 'A Fa0/24 portnál „s” (suspended) áll, mert a módja (access) eltér a Port-channel3-étól (trunk). '
          + 'A köteg a Fa0/23-mal egyedül működik, de a másik kábel kihasználatlan.',
        be: ['enable', 'show etherchannel summary', 'show running-config'],
        kesz: { tipus: 'parancs', eszkoz: 'SW4', szavak: ['show', 'running-config'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW4',
        szoveg: 'SW4-en: `interface fastEthernet 0/24`, `switchport mode trunk`.',
        miert: 'A port beállítása egyezik a Port-channel-ével, így az LACP visszateszi a kötegbe.',
        be: ['configure terminal', 'interface fastEthernet 0/24', 'switchport mode trunk', 'end'],
        kesz: [
          { tipus: 'ec-csatorna', eszkoz: 'SW4', po: 3, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'lacp' },
          { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 3, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'lacp' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'PC1',
        szoveg: 'PC1 parancssorában: `ping 192.168.{V}.{H2}` (PC2).',
        miert: 'Mindhárom köteg működik, a ping átmegy az egész láncon.',
        be: ['ping 192.168.{V}.{H2}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC1', szavak: ['ping'] },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a három köteg összeállását és a protokollokat nézi, és pinggel igazolja a működést.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.{V}.{H1}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW1 Fa0/1' },
      { eszkoz: 'PC2', ip: '192.168.{V}.{H2}', maszk: '255.255.255.0', vlan: '{V}', hova: 'SW4 Fa0/1' },
    ],
    topologia: {
      meret: { szel: 1090, mag: 420 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
        { nev: 'SW2', tipus: 'switch', x: 300, y: 70 },
        { nev: 'SW3', tipus: 'switch', x: 570, y: 70 },
        { nev: 'SW4', tipus: 'switch', x: 840, y: 70 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 840, y: 270 },
      ],
      kabelek: [
        ['SW1', 'FastEthernet0/1', 'PC1', 'FastEthernet0'],
        ['SW4', 'FastEthernet0/1', 'PC2', 'FastEthernet0'],
        ['SW1', 'GigabitEthernet0/1', 'SW2', 'GigabitEthernet0/1'],
        ['SW1', 'GigabitEthernet0/2', 'SW2', 'GigabitEthernet0/2'],
        ['SW2', 'FastEthernet0/21', 'SW3', 'FastEthernet0/21'],
        ['SW2', 'FastEthernet0/22', 'SW3', 'FastEthernet0/22'],
        ['SW3', 'FastEthernet0/23', 'SW4', 'FastEthernet0/23'],
        ['SW3', 'FastEthernet0/24', 'SW4', 'FastEthernet0/24'],
      ],
    },
    kiindulo: (function () {
      const vlan = ['vlan {V}', 'name ADAT', 'exit'];
      const pc = ['interface fastEthernet 0/1', 'switchport mode access', 'switchport access vlan {V}', 'exit'];
      const po = (n) => [`interface port-channel ${n}`, 'switchport mode trunk', 'exit'];
      const tag = (tart, n, mod) => [`interface range ${tart}`, `channel-group ${n} mode ${mod}`, 'exit'];
      return {
        PC1: { ip: '192.168.{V}.{H1}', maszk: '255.255.255.0' },
        PC2: { ip: '192.168.{V}.{H2}', maszk: '255.255.255.0' },
        SW1: { mac: '020000000100', parancsok: [...vlan, ...pc, ...tag('gigabitEthernet 0/1 - 2', 1, 'auto'), ...po(1), 'end'] },
        SW2: { mac: '020000000200', parancsok: [...vlan, ...tag('gigabitEthernet 0/1 - 2', 1, 'auto'), ...tag('fastEthernet 0/21 - 22', 2, 'on'), ...po(1), ...po(2), 'end'] },
        SW3: { mac: '020000000300', parancsok: [...vlan, ...tag('fastEthernet 0/21 - 22', 2, 'active'), ...tag('fastEthernet 0/23 - 24', 3, 'active'), ...po(2), ...po(3), 'end'] },
        SW4: { mac: '020000000400', parancsok: [...vlan, ...pc, ...tag('fastEthernet 0/23 - 24', 3, 'active'), ...po(3), 'interface fastEthernet 0/24', 'switchport mode access', 'end'] },
      };
    }()),
    celok: [
      { tipus: 'ec-csatorna', eszkoz: 'SW1', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'pagp', szoveg: 'SW1 Po1: Gi0/1 és Gi0/2 a kötegben, PAgP' },
      { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 1, tagok: ['GigabitEthernet0/1', 'GigabitEthernet0/2'], proto: 'pagp', szoveg: 'SW2 Po1: Gi0/1 és Gi0/2 a kötegben, PAgP' },
      { tipus: 'ec-csatorna', eszkoz: 'SW2', po: 2, tagok: ['FastEthernet0/21', 'FastEthernet0/22'], proto: 'lacp', szoveg: 'SW2 Po2: Fa0/21 és Fa0/22 a kötegben, LACP' },
      { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 2, tagok: ['FastEthernet0/21', 'FastEthernet0/22'], proto: 'lacp', szoveg: 'SW3 Po2: Fa0/21 és Fa0/22 a kötegben, LACP' },
      { tipus: 'ec-csatorna', eszkoz: 'SW3', po: 3, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'lacp', szoveg: 'SW3 Po3: Fa0/23 és Fa0/24 a kötegben, LACP' },
      { tipus: 'ec-csatorna', eszkoz: 'SW4', po: 3, tagok: ['FastEthernet0/23', 'FastEthernet0/24'], proto: 'lacp', szoveg: 'SW4 Po3: Fa0/23 és Fa0/24 a kötegben, LACP (a portmód egyezik)' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC2', vart: true, szoveg: 'Ping PC1 → PC2 megy (mindhárom köteg működik)' },
    ],
    magyarazat: [
      {
        cim: 'PAgP és LACP',
        szoveg: [[
          'PAgP (Cisco-saját): desirable kezdeményez, auto csak válaszol. desirable–desirable és desirable–auto jó, auto–auto nem. Csak Cisco eszközök között működik; a MikroTikben nincs PAgP.',
          'LACP (IEEE 802.3ad, szabvány): active kezdeményez, passive csak válaszol. active–active és active–passive jó, passive–passive nem. Bármely gyártóval együttműködik.',
          'on (statikus): nincs egyeztetés. Csak „on”-nal működik együtt; PAgP-vel vagy LACP-vel nem.',
        ], 'A javaslat: ha lehet, LACP – szabványos, gyártófüggetlen, és észreveszi a hibás párosítást.'],
      },
      {
        cim: 'A három leggyakoribb hiba',
        szoveg: [[
          'Mindkét oldal „passzív” (auto–auto vagy passive–passive): senki nem kezdeményez, a portok „I” (stand-alone) állapotban maradnak.',
          'Statikus és egyeztető oldal együtt (on–active vagy on–desirable): nem egyeztethetnek. A statikus oldal nem tudja, hogy a másik nem ért meg, ezért a feszítőfa védelme (EtherChannel Misconfig Guard) letiltja a portjait – ez az err-disabled állapot. A javítás után shutdown / no shutdown kell.',
          'Eltérő portbeállítás a kötegen belül (trunk/access mód, VLAN, sebesség, duplex): az eltérő tag „s” (suspended) lesz, és kimarad a kötegből.',
        ]],
      },
      {
        cim: 'Hibakeresés lépésről lépésre',
        szoveg: [
          'Először a `show etherchannel summary`: a jelzések (P, I, s, D) elárulják, melyik hibatípussal van dolgod. Utána mindkét oldalon nézd meg a módot (a running-config channel-group sora), '
            + 'a portok sebességét és trunk-beállítását. Az err-disabled portot a hiba javítása után kell kézzel visszakapcsolni.',
          'A szimulátor egyszerűsítései: az egyeztetés néhány másodperc alatt lezajlik, a protokoll csomagjai nem láthatók, és a védelem csak a feszítőfa mellett működik (mint a valós switchen).',
        ],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
