/*
 * Haloszim feladat: Alapbeállítás és SSH (alap-1) – Cisco (IOS-szerű) és MikroTik (RouterOS-szerű) változat.
 * Hálózat: PC1 – R1. A tanuló a gyári routert konzolról beállítja, SSH-val belép, ment és újraindít.
 */
(function (g) {
  var VALTOZOK = { I: { tipus: 'szam', alap: 10, min: 20, max: 99 } };
  var IP = '192.168.10.1';
  var ENABLE = 'Titok123!';
  var KONZOL = 'Konzol123!';
  var JELSZO = 'Rendszer123!';

  var CIMTERV = [
    { eszkoz: 'PC1', interfesz: 'Fa0', ip: '192.168.10.{I}/24', atjaro: IP, hova: 'irodai hálózat' },
  ];

  function topologia(lan) {
    return {
      meret: { szel: 900, mag: 360 },
      eszkozok: [
        { nev: 'R1', tipus: 'router', x: 600, y: 160 },
        { nev: 'PC1', tipus: 'pc', x: 260, y: 160 },
      ],
      kabelek: [['R1', lan, 'PC1', 'FastEthernet0']],
      feliratok: [{ x: 430, y: 280, szoveg: 'irodai hálózat – 192.168.10.0/24, R1: ' + IP, halvany: true }],
    };
  }

  function kiindulo(nev) {
    return { R1: { hostname: nev }, PC1: { ip: '192.168.10.{I}', maszk: '255.255.255.0', atjaro: IP } };
  }

  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var parancsok = be.filter(function (s) { return s !== ''; }).map(function (s) { return '`' + s + '`'; }).join(', ');
    return {
      teendo: { cel: cel, parancsok: eszkoz + ': ' + parancsok, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + parancsok, miert: miert, be: be, kesz: kesz },
    };
  }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function C(tipus, tobbi) {
    var c = { tipus: tipus, eszkoz: 'R1' };
    for (var k in tobbi) c[k] = tobbi[k];
    return c;
  }
  function G(c, szoveg) { c.szoveg = szoveg; return c; }
  var SSH_TCP = { tipus: 'tcp', honnan: 'PC1', ip: IP, port: 22, vart: true };
  var TELNET_TCP = { tipus: 'tcp', honnan: 'PC1', ip: IP, port: 23, vart: false };

  var ELLENORZES = { hol: 'ellenorzes', szoveg: 'Kész! Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés a router állapotát nézi, és próbából kapcsolódik a 22-es és a 23-as portra.', kesz: { tipus: 'ellenorzes' } };

  function valtozat(lepesek, tobbi) {
    tobbi.lepesek = lepesek.map(function (l) { return l.teendo; });
    tobbi.bemutato = lepesek.map(function (l) { return l.demo; }).concat([ELLENORZES]);
    return tobbi;
  }

  var CISCO = [
    L('R1', 'Lépj be konfigurációs módba, és nevezd el a routert R1-nek', ['enable', 'configure terminal', 'hostname R1'],
      'A gépnév megjelenik a promptban, így mindig látod, melyik eszközön dolgozol. SSH-kulcsot sem lehet a gyári „Router” néven készíteni.',
      C('gepnev', { nev: 'R1' }), 'enable, configure terminal, hostname …'),
    L('R1', 'Kapcsold ki az elgépelt szavak névfeloldását, és adj IP-címet a PC felőli interfésznek',
      ['no ip domain-lookup', 'interface g0/0/0', 'ip address ' + IP + ' 255.255.255.0', 'no shutdown', 'exit'],
      'A router portjai gyárilag le vannak tiltva. A no ip domain-lookup miatt egy elgépelés nem indít hosszú DNS-keresést.',
      C('port-ip', { port: 'GigabitEthernet0/0/0', ip: IP }), 'interface g0/0/0, ip address, no shutdown'),
    L('R1', 'Írd elő, hogy a jelszavak legalább 8 karakteresek legyenek, és adj enable secretet: ' + ENABLE,
      ['security passwords min-length 8', 'enable secret ' + ENABLE],
      'Az enable secret a privilegizált módot védi, és hash-elve tárolódik. A régi enable password helyett mindig ezt használd.',
      [C('ios-minhossz', { hossz: 8 }), C('ios-titkos', { jelszo: ENABLE })], 'security passwords min-length, enable secret'),
    L('R1', 'Védd a konzolt jelszóval (' + KONZOL + '), és állíts be 5 perces tétlenségi időt',
      ['line console 0', 'password ' + KONZOL, 'login', 'logging synchronous', 'exec-timeout 5 0', 'exit'],
      'A password csak a login paranccsal együtt kérdez rá a jelszóra. A logging synchronous miatt a naplóüzenet nem vágja szét a gépelést.',
      C('ios-konzol', { jelszo: KONZOL }), 'line console 0, password, login'),
    L('R1', 'Titkosítsd a konfigurációban látható jelszavakat', ['service password-encryption'],
      'Enélkül a vonali jelszó olvasható a show running-config kimenetében. Ez csak gyenge elrejtés (7-es típus), nem igazi védelem.',
      C('ios-titkositas', {}), 'service password-encryption'),
    L('R1', 'Írj figyelmeztető bannert', ['banner motd #Csak engedellyel! A jogosulatlan belepes tilos.#'],
      'A banner minden belépéskor megjelenik. Jogi figyelmeztetés legyen, ne üdvözlés. A # a határolójel, a szövegben nem szerepelhet.',
      C('ios-banner', {}), 'banner motd #szöveg#'),
    L('R1', 'Vedd fel az admin felhasználót 15-ös jogosultsággal, jelszava: ' + JELSZO, ['username admin privilege 15 secret ' + JELSZO],
      'Az SSH-hoz helyi felhasználó kell. A 15-ös szint azonnal privilegizált módba enged.',
      C('ios-felhasznalo', { nev: 'admin', jelszo: JELSZO }), 'username … privilege 15 secret …'),
    L('R1', 'Állítsd be a ceg.lan domain-nevet, készíts 2048 bites RSA-kulcsot, és kérj SSH 2-es verziót',
      ['ip domain-name ceg.lan', 'crypto key generate rsa modulus 2048', 'ip ssh version 2'],
      'A kulcs neve a gépnévből és a domain-névből áll össze. Az SSH 1-es verziója elavult és törhető.',
      [C('ios-domain', { nev: 'ceg.lan' }), C('ios-ssh', {})], 'ip domain-name, crypto key generate rsa, ip ssh version 2'),
    L('R1', 'A távoli vonalakon csak SSH-t engedj, helyi felhasználóval', ['line vty 0 4', 'login local', 'transport input ssh', 'end'],
      'A Telnet titkosítatlanul küldi a jelszót, ezért kikapcsoljuk. A login local a username parancsokból azonosít.',
      C('ios-vty', {}), 'line vty 0 4, login local, transport input ssh'),
    L('PC1', 'Próbáld ki a Telnetet a PC-ről: el kell utasítania', ['telnet ' + IP],
      'A router bontja a kapcsolatot, mert a vonalakon csak az SSH engedélyezett.', P('PC1', 'telnet ' + IP), 'telnet <cím>'),
    L('PC1', 'Lépj be SSH-val a PC-ről admin felhasználóval', ['ssh -l admin ' + IP],
      'Az SSH titkosított: a jelszó és a parancsok sem olvashatók le a hálózatról.', P('PC1', 'ssh'), 'ssh -l <név> <cím>'),
    L('PC1', 'Írd be a jelszót: ' + JELSZO, [JELSZO],
      'Gépelés közben a jelszó nem látszik. Sikeres belépés után a router promptja jelenik meg a PC ablakában.',
      C('ssh-belepett', { felhasznalo: 'admin' }), 'A username parancsnál megadott jelszó.'),
    L('PC1', 'Zárd be az SSH-kapcsolatot', ['exit'], 'Kilépés után újra a PC parancssorában vagy.', P('PC1', 'exit'), 'exit'),
    L('R1', 'Mentsd el a konfigurációt', ['copy running-config startup-config', ''],
      'A beállítások eddig csak a RAM-ban voltak (running-config). Mentés nélkül újraindításkor elvesznének. (Enter a fájlnévre.)',
      C('mentve', {}), 'copy running-config startup-config (vagy write)'),
    L('R1', 'Indítsd újra a routert', ['reload', ''],
      'Újraindításkor a router a startup-configot tölti be. (Enter a megerősítésre.)',
      C('ujraindult', {}), 'reload, majd Enter'),
    L('R1', 'Lépj be újra a konzolon, és menj privilegizált módba', ['', KONZOL, 'enable', ENABLE],
      'Enter után látod a bannert, a router kéri a konzoljelszót, az enable pedig az enable secretet. Minden megmaradt, mert mentettél.',
      { tipus: 'mod', eszkoz: 'R1', mod: 'priv' }, 'Enter, konzoljelszó, enable, enable secret'),
  ];

  var MT = [
    L('R1', 'Nevezd el a routert R1-nek', ['/system identity set name=R1'],
      'A név megjelenik a promptban, így mindig látod, melyik eszközön dolgozol.', C('gepnev', { nev: 'R1' }), '/system identity set name=…'),
    L('R1', 'Adj IP-címet a PC felőli portnak', ['/ip address add address=' + IP + '/24 interface=ether1'],
      'A RouterOS portjai gyárilag bekapcsoltak, csak cím kell.', C('port-ip', { port: 'ether1', ip: IP }), '/ip address add …'),
    L('R1', 'Vedd fel a rendszer nevű, teljes jogú felhasználót (jelszó: ' + JELSZO + ')', ['/user add name=rendszer group=full password=' + JELSZO],
      'Saját névvel nehezebb kitalálni a belépési adatokat, mint a gyári admin fiókkal.',
      C('mt-felhasznalo', { nev: 'rendszer', jelszo: JELSZO }), '/user add name=… group=full password=…'),
    L('R1', 'Tiltsd le a gyári admin felhasználót', ['/user disable admin'],
      'A gyári fiókot próbálják először a támadók. Előbb kell a másik teljes jogú fiók, különben kizárod magad.',
      C('mt-admin-tiltva', {}), '/user disable admin'),
    L('R1', 'Állíts be belépési üzenetet', ['/system note set note="Csak engedellyel! A jogosulatlan belepes tilos." show-at-login=yes'],
      'Ez a RouterOS megfelelője a Cisco bannerének.', C('mt-note', {}), '/system note set note="…" show-at-login=yes'),
    L('R1', 'Tiltsd le a fölösleges szolgáltatásokat: telnet, ftp, www, api, api-ssl', ['/ip service disable telnet,ftp,www,api,api-ssl'],
      'Ami nem fut, azt nem lehet megtámadni. Az ssh és a winbox marad.',
      C('mt-service', { tiltott: ['telnet', 'ftp', 'www', 'api', 'api-ssl'] }), '/ip service disable a,b,c'),
    L('R1', 'Kapcsold be az SSH erős titkosítását', ['/ip ssh set strong-crypto=yes'],
      'A gyengébb algoritmusokat így a router nem fogadja el.', C('mt-eros-ssh', {}), '/ip ssh set strong-crypto=yes'),
    L('PC1', 'Próbáld ki a Telnetet a PC-ről: nem szabad sikerülnie', ['telnet ' + IP],
      'A Telnet szolgáltatás le van tiltva, ráadásul titkosítatlan lenne.', P('PC1', 'telnet ' + IP), 'telnet <cím>'),
    L('PC1', 'Lépj be SSH-val rendszer felhasználóval', ['ssh -l rendszer ' + IP],
      'Az SSH titkosított: a jelszó nem olvasható le a hálózatról.', P('PC1', 'ssh'), 'ssh -l <név> <cím>'),
    L('PC1', 'Írd be a jelszót: ' + JELSZO, [JELSZO], 'Gépelés közben a jelszó nem látszik.',
      C('ssh-belepett', { felhasznalo: 'rendszer' }), 'A /user add-nál megadott jelszó.'),
    L('PC1', 'Lépj ki az SSH-kapcsolatból', ['/quit'], 'Kilépés után újra a PC parancssorában vagy.', P('PC1', '/quit'), '/quit'),
    L('R1', 'Készíts biztonsági mentést alap néven', ['/system backup save name=alap'],
      'A RouterOS a beállításokat azonnal menti, külön „write” nincs. A backup egy visszaállítható másolat.',
      C('mt-fajl', { nev: 'alap.backup' }), '/system backup save name=…'),
    L('R1', 'Mentsd ki a beállításokat szöveges fájlba is', ['/export file=alap'],
      'Az export olvasható parancslista (.rsc), más routerre is átvihető.', C('mt-fajl', { nev: 'alap.rsc' }), '/export file=…'),
    L('R1', 'Indítsd újra a routert', ['/system reboot', 'y'], 'Újraindítás után is minden beállítás megmarad.',
      C('ujraindult', {}), '/system reboot, majd y'),
    L('R1', 'Ellenőrizd a fájlokat', ['/file print'], 'A backup és az export is ott van a router fájljai között.', P('R1', '/file print'), '/file print'),
  ];

  var KOZOS = [
    G({ tipus: 'ping', honnan: 'PC1', ip: IP, db: 2 }, 'PC1 eléri a routert'),
    G(C('gepnev', { nev: 'R1' }), 'A router neve R1'),
    G(Object.assign({}, SSH_TCP), 'Az SSH (22-es port) elérhető'),
    G(Object.assign({}, TELNET_TCP), 'A Telnet (23-as port) zárva van'),
    G(C('ujraindult', {}), 'A router újraindult'),
  ];

  var CISCO_CELOK = KOZOS.concat([
    G(C('ios-minhossz', { hossz: 8 }), 'A jelszavak legalább 8 karakteresek'),
    G(C('ios-titkos', { jelszo: ENABLE }), 'Enable secret beállítva'),
    G(C('ios-konzol', { jelszo: KONZOL }), 'A konzol jelszóval védett'),
    G(C('ios-titkositas', {}), 'A jelszavak titkosítva látszanak'),
    G(C('ios-banner', {}), 'Van figyelmeztető banner'),
    G(C('ios-felhasznalo', { nev: 'admin', jelszo: JELSZO }), 'Az admin felhasználó 15-ös szintű'),
    G(C('ios-domain', { nev: 'ceg.lan' }), 'A domain-név ceg.lan'),
    G(C('ios-ssh', {}), '2048 bites RSA-kulcs, SSH 2'),
    G(C('ios-vty', {}), 'A vty vonalakon login local, csak SSH'),
    G(C('ssh-belepett', { felhasznalo: 'admin' }), 'Beléptél SSH-val'),
    G(C('mentve', {}), 'A konfiguráció el van mentve'),
  ]);

  var MT_CELOK = KOZOS.concat([
    G(C('mt-felhasznalo', { nev: 'rendszer', jelszo: JELSZO }), 'A rendszer felhasználó teljes jogú'),
    G(C('mt-admin-tiltva', {}), 'A gyári admin le van tiltva'),
    G(C('mt-note', {}), 'Van belépési üzenet'),
    G(C('mt-service', { tiltott: ['telnet', 'ftp', 'www', 'api', 'api-ssl'] }), 'A fölösleges szolgáltatások tiltva'),
    G(C('mt-eros-ssh', {}), 'Erős SSH-titkosítás'),
    G(C('ssh-belepett', { felhasznalo: 'rendszer' }), 'Beléptél SSH-val'),
    G(C('mt-fajl', { nev: 'alap.backup' }), 'Van biztonsági mentés'),
    G(C('mt-fajl', { nev: 'alap.rsc' }), 'Van szöveges export'),
  ]);

  var MAGYARAZAT = [
    'Az alapbeállítás minden új eszköz első lépése: név, jelszavak, figyelmeztető üzenet, távoli elérés, mentés.',
    'Cisco: a running-config a RAM-ban van, a startup-config az NVRAM-ban. Újraindításkor csak a mentett konfiguráció marad meg. MikroTik: a beállítások azonnal mentődnek, a backup és az export biztonsági másolat.',
    'Az SSH titkosítja a kapcsolatot, a Telnet nem. Ciscón az SSH-hoz gépnév, domain-név, RSA-kulcs, helyi felhasználó és a vty vonalakon login local kell.',
    '[Szimulátor] A jelszó-hash és a titkosított jelszó itt csak a formát mutatja, nem a valódi algoritmus eredménye. Az SSH és a banner a routeren működik, a switchen még nem.',
  ];

  var f = {
    azon: 'alap-1', tipus: 'Alapbeállítás és SSH', cim: 'IOS alapbeállítás és SSH', szint: 'kezdő',
    leiras: ['Új router (R1) érkezett, rajta csak a gyári beállítás van. Konzolról állítsd be: gépnév, IP-cím, jelszavak, felhasználó, figyelmeztető üzenet, SSH.',
      'Ezután lépj be SSH-val a PC1-ről, mentsd el a munkádat, és indítsd újra a routert. A jelszavak a teendőknél szerepelnek.'],
    magyarazat: MAGYARAZAT, valtozok: VALTOZOK, cimterv: CIMTERV, sshSzigoru: true,
  };
  var cisco = valtozat(CISCO, { topologia: topologia('GigabitEthernet0/0/0'), kiindulo: kiindulo('Router'), celok: CISCO_CELOK });
  for (var k in cisco) f[k] = cisco[k];
  f.gyartok = { mikrotik: valtozat(MT, { topologia: topologia('ether1'), kiindulo: kiindulo('MikroTik'), celok: MT_CELOK }) };
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push(f);
})(typeof window !== 'undefined' ? window : globalThis);

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'alap-1'; })[0];
  var mt = f.gyartok.mikrotik;
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c = Object.assign({}, c); c.szoveg = szoveg; return c; }
  function L(eszkoz, cel, be, miert, kesz, tipp) {
    var t = be.filter(function (s) { return s !== ''; }).map(function (s) { return '`' + s + '`'; }).join(', ');
    return { teendo: { cel: cel, parancsok: eszkoz + ': ' + t, tippek: [tipp] },
      demo: { hol: 'terminal', eszkoz: eszkoz, szoveg: cel + ' – ' + eszkoz + ': ' + t, miert: miert, be: be, kesz: kesz } };
  }
  /** A MikroTik-topológia átírása: a routerek Juniperek, a portnevek a map szerint. */
  function topo(map) {
    var t = mt.topologia, routerek = {};
    var e = t.eszkozok.map(function (x) {
      if (x.tipus === 'router' && map[x.nev]) { routerek[x.nev] = 1; return Object.assign({}, x, { gyarto: 'juniper' }); }
      return x.tipus === 'pc' || x.gyarto ? x : Object.assign({}, x, { gyarto: 'cisco' });
    });
    var port = function (d, p) { return routerek[d] ? map[d][p] : p; };
    return Object.assign({}, t, { eszkozok: e, kabelek: t.kabelek.map(function (k) { return [k[0], port(k[0], k[1]), k[2], port(k[2], k[3])].concat(k.slice(4)); }) });
  }
  function kesz(lepesek, tobbi) {
    var vege = mt.bemutato[mt.bemutato.length - 1];
    f.gyartok.juniper = Object.assign({
      lepesek: lepesek.map(function (x) { return x.teendo; }),
      bemutato: lepesek.map(function (x) { return x.demo; }).concat([vege]),
    }, tobbi);
  }

  var IP = '192.168.10.1', ROOT = 'Titok123!', JELSZO = 'Rendszer123!';
  function C(tipus, tobbi) { return Object.assign({ tipus: tipus, eszkoz: 'R1' }, tobbi); }
  var UZ = 'set system login message "Csak engedellyel! A jogosulatlan belepes tilos."';
  var lepesek = [
    L('R1', 'Lépj be konfigurációs módba, és nevezd el a routert R1-nek', ['configure', 'set system host-name R1'],
      'A változás először csak a jelölt (candidate) konfigurációba kerül: a commitig a router még a régi neven fut.', P('R1', 'set system host-name R1'), 'configure, set system host-name'),
    L('R1', 'Adj IP-címet a PC felőli interfésznek, és érvényesítsd', ['set interfaces ge-0/0/0 unit 0 family inet address 192.168.10.1/24', 'commit'],
      'A commit ellenőrzi és egyszerre élesíti a jelölt konfigurációt.', [C('gepnev', { nev: 'R1' }), C('port-ip', { port: 'ge-0/0/0', ip: IP })], 'set interfaces …, commit'),
    L('R1', 'Állítsd be a root jelszavát: ' + ROOT, ['set system root-authentication plain-text-password', ROOT, ROOT, 'commit'],
      'A jelszót a router kétszer kéri, gépelés közben nem látszik, a konfigurációba pedig titkosítva (hash) kerül.', C('junos-root', { jelszo: ROOT }), 'set system root-authentication plain-text-password'),
    L('R1', 'Vedd fel a rendszer nevű, teljes jogú felhasználót (jelszó: ' + JELSZO + ')',
      ['set system login user rendszer class super-user', 'set system login user rendszer authentication plain-text-password', JELSZO, JELSZO, 'commit'],
      'A super-user osztály mindent megtehet. A mindennapi munkához saját felhasználót használunk, nem a rootot.', C('junos-felhasznalo', { nev: 'rendszer', jelszo: JELSZO }), 'set system login user …'),
    L('R1', 'Írj figyelmeztető üzenetet a belépéshez', [UZ, 'commit'], 'Ez a Cisco „banner motd” megfelelője.', C('junos-uzenet'), 'set system login message "…"'),
    L('R1', 'Kapcsold be az SSH-t: csak 2-es verzió, root ne léphessen be; nézd meg a változást, majd érvényesítsd',
      ['set system services ssh root-login deny', 'set system services ssh protocol-version v2', 'show | compare', 'commit'],
      'A show | compare commit előtt megmutatja a különbséget. A telnet szolgáltatást nem kapcsoljuk be, mert titkosítatlan.', C('junos-ssh'), 'set system services ssh …'),
    L('PC1', 'Próbáld ki a Telnetet a PC-ről: nem szabad sikerülnie', ['telnet ' + IP], 'A Telnet szolgáltatás nincs bekapcsolva.', P('PC1', 'telnet ' + IP), 'telnet <cím>'),
    L('PC1', 'Lépj be SSH-val rendszer felhasználóval', ['ssh -l rendszer ' + IP], 'Az SSH titkosított: a jelszó nem olvasható le a hálózatról.', P('PC1', 'ssh'), 'ssh -l <név> <cím>'),
    L('PC1', 'Írd be a jelszót: ' + JELSZO, [JELSZO], 'Gépelés közben a jelszó nem látszik.', C('ssh-belepett', { felhasznalo: 'rendszer' }), 'A felhasználó jelszava.'),
    L('PC1', 'Zárd be az SSH-kapcsolatot', ['exit'], 'Kilépés után újra a PC parancssorában vagy.', P('PC1', 'exit'), 'exit'),
    L('R1', 'Mentsd el a mostani állapotot mentőkonfigurációnak', ['run request system configuration rescue save'],
      'A commit után a beállítás már tartós. A mentőkonfiguráció egy ismert jó állapot, amelyre baj esetén vissza lehet állni.', C('junos-rescue'), 'run request system configuration rescue save'),
    L('R1', 'Indítsd újra a routert', ['run request system reboot', 'yes'], 'Újraindításkor az utoljára commitolt konfiguráció töltődik be.', C('ujraindult'), 'run request system reboot, majd yes'),
    L('R1', 'Lépj be újra a konzolon a rendszer felhasználóval', ['rendszer', JELSZO], 'Előbb az üzenet látszik, utána a név és a jelszó kérése.', { tipus: 'mod', eszkoz: 'R1', mod: 'priv' }, 'név, majd jelszó'),
  ];
  var t = topo({ R1: { ether1: 'ge-0/0/0' } });
  kesz(lepesek, {
    topologia: t,
    kiindulo: Object.assign({}, mt.kiindulo, { R1: {} }),
    leiras: [f.leiras[0], 'Ezután lépj be SSH-val a PC1-ről, ments mentőkonfigurációt, és indítsd újra a routert. A jelszavak a teendőknél szerepelnek.'],
    magyarazat: [f.magyarazat[0],
      'Junosban a set parancsok a jelölt konfigurációt írják, a commit teszi érvényessé és tartóssá – külön „mentés” nincs. A show | compare a különbséget, a rollback a korábbi állapotot adja.',
      'A rootot csak konzolról használjuk; SSH-n saját, super-user osztályú felhasználóval lépünk be. A jelszavak hash-elve látszanak.',
      '[Szimulátor] A jelszó-hash csak a formát utánozza. A valódi SRX-en az SSH-hoz zónák esetén host-inbound-traffic is kell.'],
    celok: mt.celok.filter(function (c) { return ['ping', 'gepnev', 'tcp', 'ujraindult'].indexOf(c.tipus) >= 0; }).concat([
      G(C('junos-root', { jelszo: ROOT }), 'A root jelszava beállítva'),
      G(C('junos-felhasznalo', { nev: 'rendszer', jelszo: JELSZO }), 'A rendszer felhasználó super-user'),
      G(C('junos-uzenet'), 'Van belépési üzenet'),
      G(C('junos-ssh'), 'SSH: v2, root-login deny'),
      G(C('ssh-belepett', { felhasznalo: 'rendszer' }), 'Beléptél SSH-val'),
      G(C('junos-rescue'), 'Van mentőkonfiguráció')]),
  });
}(typeof window !== 'undefined' ? window : globalThis));
