/*
 * Haloszim feladat: MikroTik – RSTP a RouterOS 7-en (mt-stp-1)
 *
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 * A szövegekben a `…` közötti rész parancsként (egyenközű betűvel) jelenik meg.
 * A feszítőfa (STP) ebben a feladatban szimulált: stp: true (lásd src/mag/stp.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    azon: 'mt-stp-1',
    tipus: 'MikroTik – STP',
    cim: 'RSTP a MikroTik RouterOS 7-en',
    szint: 'haladó',
    gyarto: 'mikrotik',
    stp: true,
    valtozok: {
      KOLTSEG: { tipus: 'lista', alap: 100, lista: [50, 100, 200, 500] },
      H1: { tipus: 'szam', alap: 21, min: 2, max: 250 },
      H2: { tipus: 'szam', alap: 22, min: 2, max: 250, kulonbozik: ['H1'] },
      H3: { tipus: 'szam', alap: 23, min: 2, max: 250, kulonbozik: ['H1', 'H2'] },
    },
    leiras: [
      'Három MikroTik switch (CRS326) van háromszögben összekötve: SW1, SW2 és SW3. Minden portjuk a gyári „bridge” nevű bridge-ben van. '
        + 'A RouterOS 7 a bridge-en alapból RSTP-t (protocol-mode=rstp) futtat, ezért a háromszög nem okoz hurkot – de azt, hogy melyik '
        + 'switch lesz a gyökérhíd és melyik kábel blokkol, a MAC-címekre bízza.',
      'A feladatod, hogy te jelöld ki a gyökérhidat (a bridge priority értékével), a path-cost beállításával kiválaszd, melyik kábel legyen a tartalék, '
        + 'és védd meg a végpontokat: edge és bpdu-guard a PC-k portjain. SW3-on valaki egy patch-kábellel összekötötte az ether10 és ether12 portot – '
        + 'a BPDU Guard észreveszi.',
      'A PC-k IP-címe már be van állítva (lásd a címtervet).',
    ],
    lepesek: [
      {
        cel: 'Nézd meg SW3-on, ki a gyökérhíd, és melyik port milyen szerepű.',
        parancsok: 'SW3: `/interface bridge monitor bridge once`, `/interface bridge port monitor sfp-sfpplus1 once`',
        tippek: [
          'A `monitor` parancs a bridge (és a bridge-port) működés közbeni állapotát mutatja: root-bridge, root-bridge-id, root-path-cost, root-port.',
          'A `once` után egyszer írja ki az értékeket, és visszaad a parancssort.',
        ],
      },
      {
        cel: 'SW1 legyen a gyökérhíd (4096-os, vagyis 0x1000-es prioritás), SW2 a másodlagos (0x2000).',
        parancsok: 'SW1: `/interface bridge set bridge priority=0x1000`; SW2: `/interface bridge set bridge priority=0x2000`',
        tippek: [
          'A prioritás a bridge tulajdonsága, hexadecimálisan adod meg (0x8000 a gyári). Kisebb érték = jobb.',
          'A prioritás 0x1000 többszöröse kell legyen.',
        ],
      },
      {
        cel: 'SW3 az SW1 felé vezető kábelét (sfp-sfpplus2) tedd drágábbá ({KOLTSEG}), így a forgalom SW2-n át megy, és ez a kábel lesz a tartalék.',
        parancsok: 'SW3: `/interface bridge port set [find interface=sfp-sfpplus2] path-cost={KOLTSEG}`',
        tippek: [
          'A path-cost a port költsége: a gyökér felé vezető út költsége a portok költségeinek összege.',
          'A gyári költség 10; ha az egyik út drágább, az STP a másikat választja gyökérútnak.',
        ],
      },
      {
        cel: 'A PC-k portjain (SW1, SW2, SW3 ether1) legyen élport (edge) és BPDU-védelem (bpdu-guard).',
        parancsok: '`/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes` mindhárom switchen',
        tippek: [
          'Az edge=yes élporttá teszi a portot (a Cisco PortFastja): azonnal továbbít, mert végpont van rajta.',
          'A bpdu-guard=yes letiltja a portot, ha BPDU érkezik rá.',
        ],
      },
      {
        cel: 'SW3 patch-kábellel összekötött két portján (ether10, ether12) is legyen BPDU-védelem – és figyeld meg, hogy az egyik letiltódik.',
        parancsok: 'SW3: `/interface bridge port set [find interface=ether10] edge=yes bpdu-guard=yes`, `/interface bridge port set [find interface=ether12] edge=yes bpdu-guard=yes`, `/interface bridge port print`',
        tippek: ['A kábel két végén lévő portok hallják egymás BPDU-ját, ezért az egyik (vagy mindkettő) letiltódik. A letiltott port „X” (DISABLED) jelzőt kap a listában.'],
      },
      {
        cel: 'Próbáld ki a kiesést: tiltsd le SW1 sfp-sfpplus1 portját, nézd meg, hogy a hálózat átáll, majd kapcsold vissza.',
        parancsok: 'SW1: `/interface set sfp-sfpplus1 disabled=yes`; PC2: `ping 192.168.88.{H1}`; SW1: `/interface set sfp-sfpplus1 disabled=no`',
        tippek: [
          'RSTP-ben az átállás másodpercen belül megtörténik: a tartalék kábel gyökérúttá válik.',
          'A vizsgálat után a portot kapcsold vissza.',
        ],
      },
    ],
    bemutato: [
      {
        hol: 'eszkoz', eszkoz: 'SW3',
        szoveg: 'Kezdjük SW3-mal: kattints rá.',
        miert: 'A bridge STP-állapotát a switch parancssorából nézzük meg.',
        kesz: { tipus: 'kivalasztva', eszkoz: 'SW3' },
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'Írd be: `/interface bridge monitor bridge once`.',
        miert: 'A „root-bridge: yes” azt jelenti, hogy SW3 a gyökérhíd: a gyári 0x8000 prioritásnál a legkisebb MAC-című switch nyer. '
          + 'Nem ezt szeretnénk. A „root-bridge-id” a prioritás és a MAC-cím, a „root-path-cost” a gyökérig tartó út költsége (itt 0).',
        be: ['/interface bridge monitor bridge once'],
        kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['/interface', 'bridge', 'monitor'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `/interface bridge print`.',
        miert: 'A bridge tulajdonságai közt ott van a protocol-mode=rstp (RouterOS 7 gyári értéke) és a priority=0x8000. '
          + 'Az `mstp` mód a következő feladatban jön.',
        be: ['/interface bridge print'],
        kesz: { tipus: 'parancs', eszkoz: 'SW1', szavak: ['/interface', 'bridge', 'print'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `/interface bridge set bridge priority=0x1000`.',
        miert: 'A kisebb prioritás jobb: a switch a gyökérhíd jelöltje lesz. A prioritást hexadecimálisan adjuk meg, és 0x1000 (4096) többszöröse kell legyen.',
        be: ['/interface bridge set bridge priority=0x1000'],
        kesz: { tipus: 'stp-prioritas', eszkoz: 'SW1', ertek: 4096 },
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n: `/interface bridge set bridge priority=0x2000`.',
        miert: 'SW2 lesz a másodlagos: ha SW1 kiesik, ő veszi át a gyökér szerepét. Az RSTP a változást másodpercek alatt átvezeti.',
        be: ['/interface bridge set bridge priority=0x2000'],
        kesz: [
          { tipus: 'stp-prioritas', eszkoz: 'SW2', ertek: 8192 },
          { tipus: 'stp-gyoker', eszkoz: 'SW1' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on: `/interface bridge port set [find interface=sfp-sfpplus2] path-cost={KOLTSEG}`.',
        miert: 'SW3 két úton érheti el a gyökeret: közvetlenül SW1-en át (költség 10), vagy SW2-n át (10+10). Az sfp-sfpplus2 költségének növelésével az SW2-n át vezető út '
          + 'lesz olcsóbb, a közvetlen kábel pedig a tartalék.',
        be: ['/interface bridge port set [find interface=sfp-sfpplus2] path-cost={KOLTSEG}'],
        kesz: [
          { tipus: 'stp-koltseg', eszkoz: 'SW3', port: 'sfp-sfpplus2', ertek: '{KOLTSEG}' },
          { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'sfp-sfpplus1', szerep: 'gyoker', allapot: 'fwd' },
          { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'sfp-sfpplus2', szerep: 'alternativ', allapot: 'blk' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: '`/interface bridge port monitor sfp-sfpplus2 once`.',
        miert: 'A „role: alternate-port” azt jelenti, hogy a port tartalék: nem továbbít (forwarding: no), de ha a gyökérport kiesik, azonnal átveszi.',
        be: ['/interface bridge port monitor sfp-sfpplus2 once'],
        kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['/interface', 'bridge', 'port', 'monitor'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'SW1-en: `/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes`.',
        miert: 'Az edge=yes élporttá teszi a portot: azonnal továbbít, mert PC van rajta, nem switch. A bpdu-guard=yes letiltja, ha mégis BPDU érkezik rá.',
        be: ['/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'SW1', port: 'ether1' },
          { tipus: 'stp-guard', eszkoz: 'SW1', port: 'ether1', vedelem: 'bpduguard' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW2',
        szoveg: 'SW2-n ugyanez: `/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes`.',
        miert: 'Minden hozzáférési switchen be kell állítani, a védelem a portnál hat.',
        be: ['/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'SW2', port: 'ether1' },
          { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ether1', vedelem: 'bpduguard' },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: 'SW3-on: `/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes`, és ugyanez az `ether10` és az `ether12` portra.',
        miert: 'Az ether10 és az ether12 faliportot valaki összekötötte. Mindkettő élport, és mindegyik küld BPDU-t: az egyik BPDU-ja a másikra érkezik, '
          + 'és a bpdu-guard azonnal letiltja a portot, mielőtt hurok vihart okozna.',
        be: ['/interface bridge port set [find interface=ether1] edge=yes bpdu-guard=yes',
          '/interface bridge port set [find interface=ether10] edge=yes bpdu-guard=yes',
          '/interface bridge port set [find interface=ether12] edge=yes bpdu-guard=yes'],
        kesz: [
          { tipus: 'stp-edge', eszkoz: 'SW3', port: 'ether1' },
          { tipus: 'stp-guard', eszkoz: 'SW3', port: 'ether1', vedelem: 'bpduguard' },
          { tipus: 'stp-hibaport', eszkoz: 'SW3', portok: ['ether10', 'ether12'], volt: true },
        ],
      },
      {
        hol: 'terminal', eszkoz: 'SW3',
        szoveg: '`/interface bridge port print`.',
        miert: 'Legalább az egyik port „X” (DISABLED) jelzőt kapott: a BPDU Guard tiltotta le. Hiba javítása után kézzel kapcsolható vissza (`disabled=no`).',
        be: ['/interface bridge port print'],
        kesz: { tipus: 'parancs', eszkoz: 'SW3', szavak: ['/interface', 'bridge', 'port', 'print'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Kiesés-próba: SW1-en `/interface set sfp-sfpplus1 disabled=yes`.',
        miert: 'SW1–SW2 kábel kiesik. SW2 elveszíti a gyökérportját, de az RSTP azonnal átáll: SW2 sfp-sfpplus2 portja (SW3 felé) lesz az új gyökérport.',
        be: ['/interface set sfp-sfpplus1 disabled=yes'],
        kesz: { tipus: 'stp-szerep', eszkoz: 'SW2', port: 'sfp-sfpplus2', szerep: 'gyoker', allapot: 'fwd' },
      },
      {
        hol: 'terminal', eszkoz: 'PC2',
        szoveg: 'PC2 parancssorában: `ping 192.168.88.{H1}` (PC1).',
        miert: 'A ping átmegy a kerülő úton (SW2 → SW3 → SW1). A klasszikus STP-vel ez fél percig állna.',
        be: ['ping 192.168.88.{H1}'],
        kesz: { tipus: 'parancs', eszkoz: 'PC2', szavak: ['ping'] },
      },
      {
        hol: 'terminal', eszkoz: 'SW1',
        szoveg: 'Visszakapcsolás: `/interface set sfp-sfpplus1 disabled=no`.',
        miert: 'A kábel visszatér, a fa az eredeti alakot veszi fel. Mindig kapcsold vissza, amit a vizsgálathoz lekapcsoltál.',
        be: ['/interface set sfp-sfpplus1 disabled=no'],
        kesz: { tipus: 'stp-szerep', eszkoz: 'SW2', port: 'sfp-sfpplus1', szerep: 'gyoker', allapot: 'fwd' },
      },
      {
        hol: 'ellenorzes',
        szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.',
        miert: 'Az ellenőrzés a gyökérhidat, a portok szerepét, a védelmeket és a letiltott portot nézi, és pingekkel igazolja a működést.',
        kesz: { tipus: 'ellenorzes' },
      },
    ],
    cimterv: [
      { eszkoz: 'PC1', ip: '192.168.88.{H1}', maszk: '255.255.255.0', hova: 'SW1 ether1' },
      { eszkoz: 'PC2', ip: '192.168.88.{H2}', maszk: '255.255.255.0', hova: 'SW2 ether1' },
      { eszkoz: 'PC3', ip: '192.168.88.{H3}', maszk: '255.255.255.0', hova: 'SW3 ether1' },
    ],
    topologia: {
      meret: { szel: 1090, mag: 420 },
      eszkozok: [
        { nev: 'SW1', tipus: 'switch', x: 30, y: 70 },
        { nev: 'SW2', tipus: 'switch', x: 389, y: 70 },
        { nev: 'SW3', tipus: 'switch', x: 748, y: 70 },
        { nev: 'PC1', tipus: 'pc', x: 30, y: 270 },
        { nev: 'PC2', tipus: 'pc', x: 389, y: 270 },
        { nev: 'PC3', tipus: 'pc', x: 748, y: 270 },
      ],
      kabelek: [
        ['SW1', 'ether1', 'PC1', 'FastEthernet0'],
        ['SW2', 'ether1', 'PC2', 'FastEthernet0'],
        ['SW3', 'ether1', 'PC3', 'FastEthernet0'],
        ['SW3', 'ether10', 'SW3', 'ether12'],
        ['SW1', 'sfp-sfpplus1', 'SW2', 'sfp-sfpplus1'],
        ['SW2', 'sfp-sfpplus2', 'SW3', 'sfp-sfpplus1'],
        ['SW3', 'sfp-sfpplus2', 'SW1', 'sfp-sfpplus2'],
      ],
    },
    kiindulo: {
      PC1: { ip: '192.168.88.{H1}', maszk: '255.255.255.0' },
      PC2: { ip: '192.168.88.{H2}', maszk: '255.255.255.0' },
      PC3: { ip: '192.168.88.{H3}', maszk: '255.255.255.0' },
      // A MAC-címek rögzítettek: SW3-é a legkisebb, ezért gyárilag ő lesz a gyökérhíd.
      SW1: { mac: '020000000300', ipCimek: [{ cim: '192.168.88.201/24', interfesz: 'bridge' }] },
      SW2: { mac: '020000000200', ipCimek: [{ cim: '192.168.88.202/24', interfesz: 'bridge' }] },
      SW3: { mac: '020000000100', ipCimek: [{ cim: '192.168.88.203/24', interfesz: 'bridge' }] },
    },
    celok: [
      { tipus: 'stp-prioritas', eszkoz: 'SW1', ertek: 4096, szoveg: 'SW1: bridge priority=0x1000' },
      { tipus: 'stp-prioritas', eszkoz: 'SW2', ertek: 8192, szoveg: 'SW2: bridge priority=0x2000' },
      { tipus: 'stp-gyoker', eszkoz: 'SW1', szoveg: 'SW1 a gyökérhíd (a többi switch is így látja)' },
      { tipus: 'stp-koltseg', eszkoz: 'SW3', port: 'sfp-sfpplus2', ertek: '{KOLTSEG}', szoveg: 'SW3 sfp-sfpplus2: path-cost={KOLTSEG}' },
      { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'sfp-sfpplus1', szerep: 'gyoker', allapot: 'fwd', szoveg: 'SW3 sfp-sfpplus1 (SW2 felé): gyökérport, továbbít' },
      { tipus: 'stp-szerep', eszkoz: 'SW3', port: 'sfp-sfpplus2', szerep: 'alternativ', allapot: 'blk', szoveg: 'SW3 sfp-sfpplus2 (SW1 felé): alternatív port, blokkol' },
      { tipus: 'stp-edge', eszkoz: 'SW1', port: 'ether1', szoveg: 'SW1 ether1 (PC1): edge=yes' },
      { tipus: 'stp-edge', eszkoz: 'SW2', port: 'ether1', szoveg: 'SW2 ether1 (PC2): edge=yes' },
      { tipus: 'stp-edge', eszkoz: 'SW3', port: 'ether1', szoveg: 'SW3 ether1 (PC3): edge=yes' },
      { tipus: 'stp-guard', eszkoz: 'SW1', port: 'ether1', vedelem: 'bpduguard', szoveg: 'SW1 ether1: bpdu-guard=yes' },
      { tipus: 'stp-guard', eszkoz: 'SW2', port: 'ether1', vedelem: 'bpduguard', szoveg: 'SW2 ether1: bpdu-guard=yes' },
      { tipus: 'stp-guard', eszkoz: 'SW3', port: 'ether1', vedelem: 'bpduguard', szoveg: 'SW3 ether1: bpdu-guard=yes' },
      { tipus: 'stp-hibaport', eszkoz: 'SW3', portok: ['ether10', 'ether12'], volt: true, szoveg: 'SW3: a patch-kábellel összekötött portok egyike letiltódott a BPDU Guard miatt' },
      { tipus: 'ping', honnan: 'PC1', cel: 'PC3', vart: true, szoveg: 'Ping PC1 → PC3 megy' },
      { tipus: 'ping', honnan: 'PC2', cel: 'PC3', vart: true, szoveg: 'Ping PC2 → PC3 megy' },
      {
        tipus: 'stp-szerep', eszkoz: 'SW2', port: 'sfp-sfpplus1', szerep: 'gyoker', allapot: 'fwd', ellenproba: true,
        szoveg: 'Ellenpróba: SW2 sfp-sfpplus1 (SW1 felé) működik: gyökérport, továbbít (a próba után visszakapcsoltad)',
      },
    ],
    magyarazat: [
      {
        cim: 'A bridge és az RSTP a RouterOS-en',
        szoveg: [
          'A MikroTik switcheken a portok egy bridge-be vannak kötve (gyárilag „bridge”), és a bridge futtatja a feszítőfa-protokollt. '
            + 'A `protocol-mode` választja ki, melyik: `none` (nincs protokoll, a hurkot nem akadályozza meg!), `stp` (klasszikus, lassú), `rstp` (gyors; a RouterOS 7 gyári értéke) vagy `mstp` (többpéldányos).',
          'A gyökérhidat a bridge prioritása és MAC-címe dönti el, ugyanúgy, mint a Cisco-n: a kisebb azonosító nyer. A prioritást itt hexadecimálisan adod meg (a gyári érték 0x8000), '
            + 'a 0x1000 többszöröse lehet.',
        ],
      },
      {
        cim: 'Portszerepek és költségek',
        szoveg: [[
          'root-port – a gyökér felé vezető legolcsóbb út a switch portja (nem gyökér switchenként egy).',
          'designated-port – a szakaszon az a port, amelyik a legjobb utat kínálja a gyökérhöz; továbbít.',
          'alternate-port – a blokkolt tartalék: ha a gyökérport kiesik, azonnal átveszi.',
        ], 'A `path-cost` a port költsége (gyárilag 10). A gyökérig tartó út költsége a portok költségeinek összege; azonos költségnél a kisebb azonosítójú híd nyer. '
          + 'Egy kábel „drágítása” a path-cost-tal a legegyszerűbb módja annak, hogy kijelöld, melyik legyen a tartalék.'],
      },
      {
        cim: 'Edge és BPDU Guard',
        szoveg: [
          'Az `edge=yes` a Cisco PortFastjának megfelelője: a port azonnal továbbít, mert végpont van rajta, nem switch. A gyári `edge=auto` '
            + 'élportnak tekinti azt a portot, amelyen nem látott BPDU-t. A `bpdu-guard=yes` letiltja azt az élportot, amelyre BPDU érkezik: '
            + 'valaki switchet kötött oda, vagy hurkot csinált. A letiltott portot a hiba javítása után kézzel kapcsolhatod vissza (`disabled=no`).',
          'A szimulátor egyszerűsítései: az időzítők egész másodpercekre kerekítettek, a path-cost gyári értéke 10 (a RouterOS 7 a sebességhez igazodó értéket is használhat), '
            + 'és a bridge-en csak egy STP-példány fut (több bridge esetén az első számít). A `monitor` kimenetének elrendezése a valódit követi, de nem minden mezőjét tartalmazza.',
        ],
      },
    ],
  });
})(typeof window !== 'undefined' ? window : globalThis);
