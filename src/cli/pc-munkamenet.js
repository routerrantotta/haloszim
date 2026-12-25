/**
 * A PC egyszerű parancssora (asztali gépek parancssorához hasonló forma):
 *   ping [-n db] <IPv4- vagy IPv6-cím>, tracert <cím>, ipconfig [/all], arp -a, arp -d, hostname, cls, help,
 *   telnet <cím> [port] (TCP-kapcsolódás próbája), nslookup <név> [szerver] (DNS-kérdés, UDP 53)
 *
 * Ugyanazt a felületet adja, mint a switch munkamenete (prompt, bevitel, tortenet …), így
 * ugyanaz a terminál-komponens jeleníti meg. A ping kimenete fokozatosan jön (ahogy a
 * válaszok megérkeznek): ezt egy { folyamat } elem jelzi a kimenetben.
 */

import { elfogasParancs, netflowParancs, forgalomParancs } from './pc-megfigyeles.js';
import { pcDhcpKer, pcDhcpElenged } from '../mag/dhcp.js';
import { sshParancs } from './pc-ssh.js';
import { snmpParancs, syslogSorok, trapSorok } from './pc-felugyelet.js';
import { arpStatikus, egyPing, vanIp, vanIpv6, kovetkezoUgras, pcLinkLocal, tcpKapcsolodik, dnsKerdez, TCP_NYITVA, pcMacCsere, pcMacArasztas, pcArpHamisit, pcArpArasztas, pcDhcpArasztas } from '../mag/vegpont.js';
import { ervenyesIp } from '../mag/ip.js';
import { ipv6Normal } from '../mag/ipv6.js';
import { macKotojeles } from '../mag/ethernet.js';
import { ALAP_TTL } from '../mag/vegpont.js';
import { TORTENET_MERET } from './terminal-munkamenet.js';

const PROMPT = 'C:\\>';

export class PcMunkamenet {
  /**
   * @param {{eszkoz: Object, halozat: import('../mag/halozat.js').Halozat}} p
   */
  constructor({ eszkoz, halozat }) {
    this.eszkoz = eszkoz;
    this.halozat = halozat;
    this.lista = [];
    this.figyelok = [];
    /** SSH: a távoli eszköz munkamenete, a jelszókérés, és a bontás üzenete. */
    this.tavoli = null;
    this.varakozas = null;
    this.zaras = null;
  }

  /** A terminál csak távoli (SSH) munkamenetben fogja el a ? billentyűt, és ott van Tab, Ctrl+Z. */
  get sugoBillentyu() {
    return !!this.tavoli && this.tavoli.sugoBillentyu !== false;
  }

  get vanCtrlZ() {
    return !!this.tavoli && this.tavoli.vanCtrlZ !== false;
  }

  get vanTab() {
    return !!this.tavoli;
  }

  get f1Sugo() {
    return !!this.tavoli && !!this.tavoli.f1Sugo;
  }

  rejtett() {
    if (this.varakozas) return true;
    return !!(this.tavoli && this.tavoli.rejtett && this.tavoli.rejtett());
  }

  figyel(fn) {
    this.figyelok.push(fn);
  }

  prompt() {
    if (this.varakozas) return this.varakozas.prompt;
    if (this.tavoli) return this.tavoli.prompt();
    return PROMPT;
  }

  tortenet() {
    if (this.tavoli) return this.tavoli.tortenet();
    return this.lista;
  }

  sugo(sor) {
    if (this.tavoli) return this.tavoli.sugo(sor);
    return { kimenet: [], sor };
  }

  kiegeszit(sor) {
    return this.tavoli ? this.tavoli.kiegeszit(sor) : null;
  }

  ctrlZ() {
    return this.tavoli && this.tavoli.ctrlZ ? this.tavoli.ctrlZ() : { kimenet: [] };
  }

  /**
   * @param {string} sor
   * @returns {{kimenet: Array<string|{varj:number}|{folyamat: Function}|{torles: true}>, lapozhato: boolean}}
   */
  bevitel(sor) {
    const kimenet = [];
    const s = sor.trim();
    if (this.varakozas) {
      const { valasz } = this.varakozas;
      this.varakozas = null;
      kimenet.push(...valasz(sor));
      for (const fn of this.figyelok) fn();
      return { kimenet, lapozhato: false };
    }
    if (this.tavoli) {
      const r = this.tavoli.bevitel(sor);
      if (this.zaras) {
        r.kimenet.push(this.zaras, '');
        this.zaras = null;
      }
      for (const fn of this.figyelok) fn();
      return r;
    }
    if (s === '') return { kimenet, lapozhato: false };
    if (this.lista[this.lista.length - 1] !== s) this.lista.push(s);
    while (this.lista.length > TORTENET_MERET * 2) this.lista.shift();

    const szavak = s.split(/\s+/);
    const parancs = szavak[0].toLowerCase();
    const arg = szavak.slice(1);
    if (parancs === 'ping') kimenet.push(...this.ping(arg));
    else if (parancs === 'tracert') kimenet.push(...this.tracert(arg));
    else if (parancs === 'ipconfig') kimenet.push(...this.ipconfig(arg));
    else if (parancs === 'arp') kimenet.push(...this.arp(arg));
    else if (parancs === 'telnet') kimenet.push(...this.telnet(arg));
    else if (parancs === 'ssh') kimenet.push(...sshParancs(this, arg));
    else if (parancs === 'nslookup') kimenet.push(...this.nslookup(arg));
    else if (parancs === 'snmpget') kimenet.push(...snmpParancs(this, arg, 'get'));
    else if (parancs === 'snmpwalk') kimenet.push(...snmpParancs(this, arg, 'walk'));
    else if (parancs === 'naplo') kimenet.push(...syslogSorok(this.eszkoz));
    else if (parancs === 'trapek') kimenet.push(...trapSorok(this.eszkoz));
    else if (parancs === 'elfogas') kimenet.push(...elfogasParancs(this, arg));
    else if (parancs === 'netflow') kimenet.push(...netflowParancs(this, arg));
    else if (parancs === 'forgalom') kimenet.push(...forgalomParancs(this, arg));
    else if (parancs === 'mac-csere') kimenet.push(...this.macCsere(arg));
    else if (parancs === 'mac-arasztas') kimenet.push(...this.macArasztas(arg));
    else if (parancs === 'hamis-dhcp') kimenet.push(...this.hamisDhcp(arg));
    else if (parancs === 'arp-hamisitas') kimenet.push(...this.arpHamisitas(arg));
    else if (parancs === 'arp-arasztas') kimenet.push(...this.arasztas(arg, pcArpArasztas, 'ARP-kérés'));
    else if (parancs === 'dhcp-arasztas') kimenet.push(...this.arasztas(arg, pcDhcpArasztas, 'DHCP Discover'));
    else if (parancs === 'hostname') kimenet.push(this.eszkoz.hostname, '');
    else if (parancs === 'cls') kimenet.push({ torles: true });
    else if (parancs === 'help' || parancs === '?' || parancs === '/?') kimenet.push(...sugoSzoveg());
    else {
      kimenet.push(`'${szavak[0]}' is not recognized as an internal or external command,`,
        'operable program or batch file.', '',
        '[Szimulátor] A gépen használható parancsok: ping, tracert, telnet, ssh, nslookup, ipconfig, arp, snmpget, snmpwalk, naplo, trapek, elfogas, netflow, forgalom, mac-csere, mac-arasztas, hamis-dhcp, arp-hamisitas, arp-arasztas, dhcp-arasztas, hostname, cls, help', '');
    }
    for (const fn of this.figyelok) fn();
    return { kimenet, lapozhato: false };
  }

  /** @private – [Szimulátor] mac-csere <MAC>|vissza: úgy viselkedik, mintha idegen eszközt dugtak volna a kábelre */
  macCsere(arg) {
    const pc = this.eszkoz;
    const a = (arg[0] || '').toLowerCase();
    const hex = a.replace(/[-:.]/g, '');
    if (a !== 'vissza' && !/^[0-9a-f]{12}$/.test(hex)) {
      return ['', '[Szimulátor] Használat: mac-csere <MAC-cím> (idegen eszköz utánzása, pl. mac-csere 0200.0000.0099)',
        '[Szimulátor]           mac-csere vissza (a gép eredeti MAC-címe)', ''];
    }
    if (a !== 'vissza' && parseInt(hex.slice(0, 2), 16) % 2 === 1) return ['', '[Szimulátor] Forráscím nem lehet csoport- vagy szórási cím (az első bájt legyen páros).', ''];
    pcMacCsere(pc, a === 'vissza' ? null : hex);
    return ['', `[Szimulátor] A gép hálózati kártyája mostantól ezzel a címmel küld: ${macKotojeles(pc.mac)}`, ''];
  }

  /** @private – [Szimulátor] mac-arasztas [db]: MAC flooding támadás utánzása */
  macArasztas(arg) {
    const db = arg[0] === undefined ? 20 : Number(arg[0]);
    if (!Number.isInteger(db) || db < 1 || db > 100) return ['', '[Szimulátor] Használat: mac-arasztas [1-100] (alapból 20 keret)', ''];
    if (!this.eszkoz.portok[0].fent) return ['', '[Szimulátor] Nincs link: a keretek el sem indulnak.', ''];
    return [`[Szimulátor] ${db} keret indul, mindegyik más kitalált forrás-MAC-címmel...`, {
      folyamat: (kiir, kesz) => pcMacArasztas(this.halozat, this.eszkoz, db, () => {
        kiir('[Szimulátor] Kész. Nézd meg a switchen, mi történt.');
        kiir('');
        kesz();
      }),
    }];
  }

  /** @private – [Szimulátor] hamis-dhcp be|ki */
  hamisDhcp(arg) {
    const a = (arg[0] || '').toLowerCase();
    if (a !== 'be' && a !== 'ki') return ['', '[Szimulátor] Használat: hamis-dhcp be | hamis-dhcp ki (hamis DHCP-szerver ezen a gépen)', ''];
    this.eszkoz.hamisDhcp = a === 'be';
    return ['', a === 'be'
      ? `[Szimulátor] Elindult a hamis DHCP-szerver: aki tőle kap címet, annak az átjárója és a DNS-e ez a gép (${this.eszkoz.ip}) lesz.`
      : '[Szimulátor] A hamis DHCP-szerver leállt.', ''];
  }

  /** @private – [Szimulátor] arp-hamisitas <áldozat IP> <hamisított IP> */
  arpHamisitas(arg) {
    const [aldozat, hamis] = arg;
    if (!aldozat || !hamis || !ervenyesIp(aldozat) || !ervenyesIp(hamis)) {
      return ['', '[Szimulátor] Használat: arp-hamisitas <áldozat IP> <hamisított IP>', '[Szimulátor] Az áldozat azt fogja hinni, hogy a hamisított IP-cím ennek a gépnek a MAC-címén van.', ''];
    }
    return [`[Szimulátor] Hamis ARP-válaszok küldése ${aldozat} felé: „${hamis} az én MAC-címemen van (${macKotojeles(this.eszkoz.mac)})”...`, {
      folyamat: (kiir, kesz) => pcArpHamisit(this.halozat, this.eszkoz, aldozat, hamis, (ok) => {
        kiir(ok ? '[Szimulátor] Elküldve. Nézd meg az áldozat ARP-tábláját.' : '[Szimulátor] Az áldozat nem válaszolt az ARP-kérdésre, nem sikerült megszólítani.');
        kiir('');
        kesz();
      }),
    }];
  }

  /** @private – [Szimulátor] arp-arasztas [db] / dhcp-arasztas [db] */
  arasztas(arg, indit, mi) {
    const db = arg[0] === undefined ? 30 : Number(arg[0]);
    if (!Number.isInteger(db) || db < 1 || db > 100) return ['', '[Szimulátor] A darabszám 1 és 100 közötti lehet (alapból 30).', ''];
    if (!this.eszkoz.portok[0].fent) return ['', '[Szimulátor] Nincs link: a csomagok el sem indulnak.', ''];
    return [`[Szimulátor] ${db} ${mi} indul gyors egymásutánban...`, {
      folyamat: (kiir, kesz) => indit(this.halozat, this.eszkoz, db, () => {
        kiir('[Szimulátor] Kész. Nézd meg a switchen, mi történt.');
        kiir('');
        kesz();
      }),
    }];
  }

  /** @private */
  ping(arg) {
    let db = 4;
    let cel = null;
    let ttl = ALAP_TTL;
    let meret = 32;
    for (let i = 0; i < arg.length; i++) {
      const a = arg[i].toLowerCase();
      if (a === '-i' || a === '/i') {
        const n = Number(arg[++i]);
        if (!Number.isInteger(n) || n < 1 || n > 255) return ['Bad value for option -i, valid range is from 1 to 255.', ''];
        ttl = n;
      } else if (a === '-l' || a === '/l') {
        const n = Number(arg[++i]);
        if (!Number.isInteger(n) || n < 0 || n > 65500) return ['Bad value for option -l, valid range is from 0 to 65500.', ''];
        meret = n;
      } else if (a === '-n' || a === '/n') {
        const n = Number(arg[++i]);
        if (!Number.isInteger(n) || n < 1 || n > 100) {
          return ['Bad value for option -n, valid range is from 1 to 100.', ''];
        }
        db = n;
      } else if (a.startsWith('-') || a.startsWith('/')) {
        return [`Bad option ${arg[i]}.`, '', ...pingHasznalat()];
      } else {
        cel = arg[i];
      }
    }
    if (cel === null) return pingHasznalat();
    if (!ervenyesIp(cel) && !ipv6Normal(cel)) {
      return [`Ping request could not find host ${cel}. Please check the name and try again.`, ''];
    }
    const v6 = !ervenyesIp(cel);
    if (v6) cel = ipv6Normal(cel).toLowerCase();
    return ['', `Pinging ${cel} with ${meret} bytes of data:`, { folyamat: (kiir, kesz) => this.pingFolyamat(cel, db, kiir, kesz, { ttl, meret }) }];
  }

  /** @private – a ping válaszai egyenként, ahogy megérkeznek */
  pingFolyamat(cel, db, kiir, kesz, { ttl = ALAP_TTL, meret = 32 } = {}) {
    const h = this.halozat;
    const pc = this.eszkoz;
    const v6 = cel.includes(':');
    let elkuldve = 0;
    let fogadva = 0;
    const idok = [];
    const fajtak = [];
    const ido = (ms) => (ms ? `=${ms}ms` : '<1ms');
    const egy = () => {
      if (elkuldve >= db) return vege();
      elkuldve++;
      egyPing(h, pc, cel, (e) => {
        fajtak.push(e);
        let szunet = 1000;
        if (e.fajta === 'valasz') {
          kiir(v6 ? `Reply from ${cel}: time${ido(e.keses)}` : `Reply from ${cel}: bytes=${meret} time${ido(e.keses)} TTL=${e.ttl}`);
          fogadva++;
          idok.push(e.keses || 0);
        } else if (e.fajta === 'idotullepes') {
          kiir('Request timed out.');
          szunet = 0;
        } else if (e.fajta === 'elerhetetlen') {
          // Ezt a választ a saját gép adja, ezért a statisztika „kapott” csomagnak számolja.
          kiir(`Reply from ${v6 ? (pc.ipv6 || pcLinkLocal(pc)).toLowerCase() : pc.ip}: Destination host unreachable.`);
          fogadva++;
          szunet = 0;
        } else if (e.fajta === 'halozat-elerhetetlen') {
          // A 13-as kódot (administratively prohibited) a Windows is „net unreachable”-ként írja ki.
          kiir(`Reply from ${v6 ? e.kitol.toLowerCase() : e.kitol}: Destination ${e.kod === 1 || e.kod === 10 ? 'host' : 'net'} unreachable.`);
          fogadva++;
        } else if (e.fajta === 'ttl-lejart') {
          kiir(`Reply from ${v6 ? e.kitol.toLowerCase() : e.kitol}: TTL expired in transit.`);
          fogadva++;
        } else {
          kiir('PING: transmit failed. General failure. ');
          szunet = 500;
        }
        if (elkuldve >= db) return vege();
        h.ora.utemez(szunet, egy);
      }, { ttl });
    };
    const vege = () => {
      const elveszett = elkuldve - fogadva;
      kiir('');
      kiir(`Ping statistics for ${cel}:`);
      kiir(`    Packets: Sent = ${elkuldve}, Received = ${fogadva}, Lost = ${elveszett} (${Math.round((elveszett / elkuldve) * 100)}% loss),`);
      if (idok.length > 0) {
        const atl = Math.round(idok.reduce((a, b) => a + b, 0) / idok.length);
        kiir('Approximate round trip times in milli-seconds:');
        kiir(`    Minimum = ${Math.min(...idok)}ms, Maximum = ${Math.max(...idok)}ms, Average = ${atl}ms`);
      }
      kiir('');
      for (const m of this.magyarazat(cel, fajtak)) kiir(m);
      kesz();
    };
    egy();
  }

  /** @private – rövid magyarázat a sikertelen pinghez (a szimulátor saját megjegyzése) */
  magyarazat(cel, eredmenyek) {
    const pc = this.eszkoz;
    const fajtak = new Set(eredmenyek.map((e) => e.fajta));
    const v6 = cel.includes(':');
    const m = [];
    if (fajtak.has('hiba')) {
      if (v6 && !vanIpv6(pc)) m.push('[Szimulátor] Ennek a gépnek még nincs IPv6-címe (kattints a beállításokra fent).');
      else if (!v6 && !vanIp(pc)) m.push('[Szimulátor] Ennek a gépnek még nincs IP-címe vagy maszkja (kattints a beállításokra fent).');
      else if (!pc.portok[0].fent) m.push('[Szimulátor] Nincs link: a gép kábele egy lekapcsolt portra csatlakozik.');
      else if (!kovetkezoUgras(pc, v6 ? ipv6Normal(cel) : cel)) {
        m.push('[Szimulátor] A cél másik hálózatban van, és nincs alapértelmezett átjáró, ezért a csomag el sem indul.');
      }
    }
    if (fajtak.has('elerhetetlen')) {
      m.push(v6
        ? '[Szimulátor] A „Destination host unreachable” a saját gépedtől jön: senki nem válaszolt a szomszédkérdésre (ND).'
        : '[Szimulátor] A „Destination host unreachable” a saját gépedtől jön: senki nem válaszolt az ARP-kérdésre,'
          + ' hogy kié ez a cím. A gép ezt is „Received”-nek számolja.');
    }
    const tiltva = eredmenyek.find((e) => e.fajta === 'halozat-elerhetetlen' && e.kod);
    if (tiltva) {
      m.push(`[Szimulátor] A válasz a(z) ${tiltva.kitol} routertől jött, ICMP ${3}/${tiltva.kod} kóddal (${tiltva.kod === 13 ? 'administratively prohibited' : 'tiltás'}):`
        + ' egy ACL vagy tűzfalszabály tiltja ezt a forgalmat – nem útvonalhiba.');
    }
    const nincsUt = eredmenyek.find((e) => e.fajta === 'halozat-elerhetetlen' && !e.kod);
    if (nincsUt) {
      // A tipp a router gyártójának parancsát mondja (RouterOS: /ip route print).
      const h = this.halozat;
      const rt = h && h.eszkozok.find((e) => e.tipus === 'router' && e.portok.some((p) => p.ip === nincsUt.kitol));
      const parancs = rt && rt.gyarto === 'mikrotik' ? '/ip route print' : rt && rt.gyarto === 'juniper' ? 'show route' : 'show ip route';
      m.push(`[Szimulátor] A „Destination net unreachable” a(z) ${nincsUt.kitol} routertől jött: nincs útvonala a célhálózat felé`
        + ` (nézd meg a routing tábláját: ${parancs}).`);
    }
    const elso = eredmenyek.findIndex((e) => e.fajta !== 'idotullepes');
    const elsoElveszett = elso > 0 && eredmenyek.slice(elso).every((e) => e.fajta === 'valasz');
    if (fajtak.has('idotullepes') && !fajtak.has('valasz') && this.halozat && this.halozat.eszkozok.some((x) => x.tipus === 'router' && tuzfalasE(x))) {
      m.push('[Szimulátor] Nem jött válasz: ha útközben tűzfal van (ZBF, MikroTik drop), az a tiltott csomagot csendben eldobja – a rajzon látszik, hol akadt el.');
    }
    if (elsoElveszett) {
      m.push(`[Szimulátor] ${elso === 1 ? 'Az első csomag elveszett' : 'Az első csomagok elvesztek'}, a többi átment: útközben egy router még nem ismerte a következő ugrás`
        + ` MAC-címét. Ilyenkor ${v6 ? 'szomszédkérdést (ND)' : 'ARP-kérdést'} küld, az éppen továbbítandó csomagot pedig eldobja.`);
    }
    if (m.length) m.push('');
    return m;
  }

  /** @private – tracert: ugrásonként 3 próba egyre nagyobb TTL-lel */
  tracert(arg) {
    const cel0 = arg.find((a) => !a.startsWith('-') && !a.startsWith('/'));
    if (!cel0) return ['', 'Usage: tracert target_name', '', '[Szimulátor] Példa: tracert 172.16.3.10', ''];
    if (!ervenyesIp(cel0) && !ipv6Normal(cel0)) return [`Unable to resolve target system name ${cel0}.`, ''];
    const v6 = !ervenyesIp(cel0);
    const cel = v6 ? ipv6Normal(cel0).toLowerCase() : cel0;
    return ['', `Tracing route to ${cel} over a maximum of 30 hops`, '', {
      folyamat: (kiir, kesz) => this.tracertFolyamat(cel, kiir, kesz),
    }];
  }

  /** @private */
  tracertFolyamat(cel, kiir, kesz) {
    const h = this.halozat;
    const pc = this.eszkoz;
    const v6 = cel.includes(':');
    let ttl = 1;
    let ures = 0;
    const oszlop = (e) => {
      if (e.fajta === 'idotullepes' || e.fajta === 'hiba' || e.fajta === 'elerhetetlen') return '    *    ';
      return (e.keses ? `${e.keses} ms` : '<1 ms').padStart(9);
    };
    const ugras = () => {
      const valaszok = [];
      const egy = () => {
        egyPing(h, pc, cel, (e) => {
          valaszok.push(e);
          if (valaszok.length < 3 && e.fajta !== 'hiba') return h.ora.utemez(1, egy);
          return sorKesz();
        }, { ttl });
      };
      const sorKesz = () => {
        const sor = String(ttl).padStart(3);
        if (valaszok[0].fajta === 'hiba') {
          kiir('Unable to contact IP driver. General failure.');
          kiir('');
          return kesz();
        }
        const ki = valaszok.find((e) => e.kitol);
        const halozat = valaszok.find((e) => e.fajta === 'halozat-elerhetetlen');
        if (halozat) {
          kiir(`${sor}  ${v6 ? halozat.kitol.toLowerCase() : halozat.kitol}  reports: Destination net unreachable.`);
          kiir('');
          kiir('Trace complete.');
          kiir('');
          return kesz();
        }
        const cimek = valaszok.map(oszlop).join('');
        if (!ki) {
          kiir(`${sor}${cimek}  Request timed out.`);
          ures++;
        } else {
          kiir(`${sor}${cimek}  ${v6 ? ki.kitol.toLowerCase() : ki.kitol}`);
          ures = 0;
        }
        if (valaszok.some((e) => e.fajta === 'valasz') || ttl >= 30) {
          kiir('');
          kiir('Trace complete.');
          kiir('');
          return kesz();
        }
        if (ures >= 5) {
          kiir('');
          kiir('[Szimulátor] Több ugrás óta nem jön válasz – a valódi gép 30 ugrásig próbálkozna (megszakítás: Ctrl+C).');
          kiir('');
          return kesz();
        }
        ttl++;
        ugras();
      };
      egy();
    };
    ugras();
  }

  /** @private – telnet <cím> [port]: TCP-kapcsolódás (a valódi gépen a telnet kliens is ezt csinálja) */
  telnet(arg) {
    const cel = arg[0];
    if (!cel) return ['', '[Szimulátor] Használat: telnet <IP-cím> [port] – pl. telnet 192.168.30.10 80 (alapból a 23-as port)', ''];
    if (!ervenyesIp(cel)) return [`Connecting To ${cel}...Could not open connection to the host, on port ${arg[1] || 23}: Connect failed`, ''];
    const port = arg[1] === undefined ? 23 : Number(arg[1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return ['', `[Szimulátor] Érvénytelen port: ${arg[1]} (1–65535 lehet).`, ''];
    return [{ folyamat: (kiir, kesz) => this.telnetFolyamat(cel, port, kiir, kesz) }];
  }

  /** @private */
  telnetFolyamat(cel, port, kiir, kesz) {
    kiir(`Connecting To ${cel}...`);
    tcpKapcsolodik(this.halozat, this.eszkoz, cel, port, (e) => {
      if (e.fajta === 'kapcsolodott') {
        kiir(`[Szimulátor] A kapcsolat létrejött: a(z) ${cel} a ${port}-es TCP-porton válaszolt (SYN → SYN-ACK → ACK).`);
        kiir(`[Szimulátor] A valódi gépen most a szolgáltatás felülete jönne; itt a kapcsolat ${Math.round(TCP_NYITVA / 1000)} másodpercig`
          + ' nyitva marad (közben látszik a tűzfalak állapottáblájában), aztán a gép bontja (FIN).');
        kiir('');
        return kesz();
      }
      kiir(`Could not open connection to the host, on port ${port}: Connect failed`);
      kiir('');
      const m = this.kapcsolatMagyarazat(e, cel, `${port}-es TCP-porton`);
      if (m) {
        kiir(m);
        kiir('');
      }
      kesz();
    });
  }

  /** @private – a sikertelen TCP/DNS-próba oka (a szimulátor saját megjegyzése) */
  kapcsolatMagyarazat(e, cel, mit) {
    const tuzfal = (ip) => {
      const h = this.halozat;
      const r = h && h.eszkozok.find((x) => x.tipus === 'router' && x.portok.some((p) => p.ip === ip));
      return r ? r.hostname : ip;
    };
    if (e.fajta === 'elutasitva') {
      const rt = this.halozat && this.halozat.eszkozok.find((x) => x.tipus === 'router' && x.portok.some((p) => p.ip === cel));
      if (rt && e.kitol === cel) {
        return `[Szimulátor] RST jött vissza: a(z) ${rt.hostname} router nem enged be erre a ${mit} – a távoli elérése korlátozva van `
          + `(${rt.gyarto === 'mikrotik' ? '/ip service … address=, vagy a szolgáltatás le van tiltva' : 'line vty: access-class vagy transport input'}), vagy nem figyel ezen a porton.`;
      }
      return e.kitol === cel
        ? `[Szimulátor] RST jött vissza: a(z) ${cel} gépen a ${mit} nem fut szolgáltatás (a port zárva), vagy a gép elutasította a kapcsolatot.`
        : `[Szimulátor] RST jött vissza ${tuzfal(e.kitol)} felől: egy tűzfalszabály „tcp-reset”-tel tiltja ezt a kapcsolatot.`;
    }
    if (e.fajta === 'elerhetetlen') {
      if (e.kod === 13 || e.kod === 9 || e.kod === 10) {
        return `[Szimulátor] ICMP „administratively prohibited” (3/${e.kod}) jött ${tuzfal(e.kitol)} felől: egy ACL vagy tűzfalszabály tiltja ezt a forgalmat.`;
      }
      if (e.kod === 3) return `[Szimulátor] ICMP „port unreachable” jött ${e.kitol === cel ? 'a céltól' : tuzfal(e.kitol) + ' felől'}: a ${mit} senki nem figyel.`;
      return `[Szimulátor] ICMP „destination unreachable” (3/${e.kod || 0}) jött ${tuzfal(e.kitol)} felől: nincs útvonal a cél felé – vagy egy tűzfal reject-szabálya válaszol így.`;
    }
    if (e.fajta === 'idotullepes') {
      return '[Szimulátor] Nem jött válasz: útközben valami csendben eldobta a csomagot (egy tűzfal „drop” szabálya, a ZBF), vagy a válasz nem talál vissza.';
    }
    if (e.fajta === 'arp') return '[Szimulátor] Nem jött ARP-válasz: a cél (vagy az átjáró) nem érhető el ebben a szórási tartományban.';
    return '[Szimulátor] A próba el sem indult: nincs IP-cím, nincs link, vagy a cél másik hálózatban van, és nincs alapértelmezett átjáró.';
  }

  /** @private – nslookup <név> [szerver]: DNS-kérdés (A rekord) */
  nslookup(arg) {
    const pc = this.eszkoz;
    const nev = arg[0];
    if (!nev || nev.startsWith('-')) {
      return ['', '[Szimulátor] Használat: nslookup <név> [DNS-szerver címe] – pl. nslookup web.ceg.lan 192.168.30.11', ''];
    }
    const szerver = arg[1] || pc.dns;
    if (!szerver) return ['*** Default servers are not available', '', '[Szimulátor] Add meg a DNS-szerver címét is: nslookup <név> <szerver>', ''];
    if (!ervenyesIp(szerver)) return [`*** Can't find address for server ${szerver}: Non-existent domain`, ''];
    return [{ folyamat: (kiir, kesz) => this.nslookupFolyamat(nev, szerver, kiir, kesz) }];
  }

  /** @private – két próbálkozás, mint a valódi nslookup (2-2 másodperc várakozással) */
  nslookupFolyamat(nev, szerver, kiir, kesz) {
    const h = this.halozat;
    const fej = () => {
      kiir('Server:  UnKnown');
      kiir(`Address:  ${szerver}`);
      kiir('');
    };
    let proba = 0;
    let fejKiirva = false;
    const egy = () => {
      dnsKerdez(h, this.eszkoz, szerver, nev, (e) => {
        if (e.fajta === 'valasz' || e.fajta === 'nincs') {
          if (!fejKiirva) fej();
          if (e.fajta === 'valasz') {
            kiir(`Name:    ${nev}`);
            kiir(`Address:  ${e.cim}`);
          } else {
            kiir(`*** UnKnown can't find ${nev}: Non-existent domain`);
          }
          kiir('');
          return kesz();
        }
        if (e.fajta === 'idotullepes') {
          kiir('DNS request timed out.');
          kiir('    timeout was 2 seconds.');
          if (!fejKiirva) {
            fej();
            fejKiirva = true;
          }
          proba++;
          if (proba < 2) return h.ora.utemez(1, egy);
          kiir('*** Request to UnKnown timed-out');
          kiir('');
          kiir(this.kapcsolatMagyarazat(e, szerver, '53-as UDP-porton'));
          kiir('');
          return kesz();
        }
        if (!fejKiirva) fej();
        kiir('*** UnKnown can\'t find ' + nev + ': No response from server');
        kiir('');
        kiir(this.kapcsolatMagyarazat(e, szerver, '53-as UDP-porton'));
        kiir('');
        return kesz();
      });
    };
    egy();
  }

  /** @private */
  ipconfig(arg) {
    const pc = this.eszkoz;
    const kapcsolo = (arg[0] || '').toLowerCase();
    if (kapcsolo === '/renew') return this.ipconfigRenew();
    if (kapcsolo === '/release') {
      if (!pc.dhcpKliens) return ['', 'The operation failed as no adapter is in the state permissible for', 'this operation.', '', '[Szimulátor] Ennek a gépnek fix (kézzel beállított) címe van. DHCP-re a fenti gombbal vagy az ipconfig /renew paranccsal állíthatod.', ''];
      pcDhcpElenged(this.halozat, pc);
      return this.ipconfig([]);
    }
    const minden = kapcsolo === '/all';
    if (arg.length && !minden) return ['', `Error: unrecognized or incomplete command line.`, '', '[Szimulátor] Használat: ipconfig, ipconfig /all, ipconfig /renew, ipconfig /release', ''];
    const s = [''];
    if (minden) s.push(`   Host Name . . . . . . . . . . . . : ${pc.hostname}`, '');
    s.push('Ethernet adapter FastEthernet0:', '');
    if (!pc.portok[0].fent) {
      s.push('   Media State . . . . . . . . . . . : Media disconnected');
    }
    s.push('   Connection-specific DNS Suffix  . :');
    if (minden) {
      s.push(`   Physical Address. . . . . . . . . : ${macKotojeles(pc.mac)}`);
      s.push(`   DHCP Enabled. . . . . . . . . . . : ${pc.dhcpKliens ? 'Yes' : 'No'}`);
    }
    const v6 = vanIpv6(pc) || !!pc.ipv6Atjaro;
    if (v6 && pc.ipv6) s.push(`   IPv6 Address. . . . . . . . . . . : ${pc.ipv6.toLowerCase()}`);
    if (v6) s.push(`   Link-local IPv6 Address . . . . . : ${pcLinkLocal(pc).toLowerCase()}`);
    s.push(`   IPv4 Address. . . . . . . . . . . : ${pc.ip || '0.0.0.0'}`);
    s.push(`   Subnet Mask . . . . . . . . . . . : ${pc.maszk || '0.0.0.0'}`);
    if (v6 && pc.ipv6Atjaro) {
      s.push(`   Default Gateway . . . . . . . . . : ${pc.ipv6Atjaro.toLowerCase()}`);
      if (pc.atjaro) s.push(`                                       ${pc.atjaro}`);
    } else {
      s.push(`   Default Gateway . . . . . . . . . : ${pc.atjaro}`.trimEnd());
    }
    const b = pc.dhcpKliens && pc.dhcpBerlet;
    if (minden && b) s.push(`   DHCP Server . . . . . . . . . . . : ${b.szerver}`, `   Lease Duration (seconds). . . . . : ${b.berlet}`);
    if (minden && pc.dns) s.push(`   DNS Servers . . . . . . . . . . . : ${pc.dns}`);
    if (pc.dhcpKliens && !b && pc.ip.startsWith('169.254.')) {
      s.push('', '[Szimulátor] A 169.254.x.x cím azt jelenti: a gép DHCP-t kért, de egyetlen szerver sem válaszolt (automatikus, „APIPA” cím).');
    }
    s.push('');
    return s;
  }

  /** @private – ipconfig /renew: cím kérése DHCP-vel */
  ipconfigRenew() {
    const pc = this.eszkoz;
    if (!pc.portok[0].fent) return ['', 'No operation can be performed on FastEthernet0 while it has its media disconnected.', ''];
    return ['', {
      folyamat: (kiir, kesz) => {
        pcDhcpKer(this.halozat, pc, (ok) => {
          if (!ok) kiir('An error occurred while renewing interface FastEthernet0 : unable to contact your DHCP server. Request has timed out.');
          for (const sor of this.ipconfig([])) kiir(sor);
          kesz();
        });
      },
    }];
  }

  /** @private – arp -a [cím], arp -d [cím|*], arp -s <cím> <MAC> (statikus bejegyzés; a MAC-cím 00-11-22-33-44-55 alakú) */
  arp(arg) {
    const pc = this.eszkoz;
    const kapcsolo = (arg[0] || '').toLowerCase();
    if (kapcsolo === '-a' || kapcsolo === '-g') {
      const szuro = arg[1];
      const sorok = Object.entries(pc.arpTabla).filter(([ip]) => !szuro || ip === szuro);
      if (sorok.length === 0) return ['No ARP Entries Found.', ''];
      const s = ['', `Interface: ${pc.ip || '0.0.0.0'} --- 0x2`, '  Internet Address      Physical Address      Type'];
      for (const [ip, b] of sorok) s.push(`  ${ip.padEnd(22)}${macKotojeles(b.mac).toLowerCase().padEnd(22)}${b.statikus ? 'static' : 'dynamic'}`);
      s.push('');
      return s;
    }
    if (kapcsolo === '-d') {
      const cel = arg[1];
      if (!cel || cel === '*') {
        pc.arpTabla = {};
        return [''];
      }
      if (!ervenyesIp(cel)) return ['The parameter is incorrect.', ''];
      if (!pc.arpTabla[cel]) return ['The specified entry was not found.', ''];
      delete pc.arpTabla[cel];
      return [''];
    }
    if (kapcsolo === '-s') {
      const [, cim, mac] = arg;
      const hex = mac ? mac.replace(/[-:.]/g, '').toLowerCase() : '';
      if (!cim || !ervenyesIp(cim) || !/^[0-9a-f]{12}$/.test(hex)) return ['The parameter is incorrect.', '', '[Szimulátor] Példa: arp -s 192.168.10.1 00-11-22-33-44-55', ''];
      arpStatikus(pc, cim, hex);
      return [''];
    }
    return ['', '[Szimulátor] Használat: arp -a [IP] (a gyorstár kiírása), arp -d [IP] (törlés), arp -s <IP> <MAC> (statikus bejegyzés, pl. 00-11-22-33-44-55)', ''];
  }
}

/** Van-e a routeren csomagszűrés (ACL egy interfészen, ZBF-zóna, MikroTik tűzfalszabály). */
function tuzfalasE(r) {
  if (r.gyarto === 'mikrotik') return (r.mtSzurok || []).some((s) => !s.letiltva);
  return r.portok.some((p) => p.aclBe || p.aclKi || p.zona);
}

function pingHasznalat() {
  return ['', 'Usage: ping [-n count] [-l size] [-i TTL] target_name', '',
    '[Szimulátor] Példa: ping 192.168.10.13 (a -n után megadható, hány csomagot küldjön; alapból 4; -i: a TTL; -l: az adatmező mérete)', ''];
}

function sugoSzoveg() {
  return [
    '',
    '[Szimulátor] A gépen használható parancsok:',
    '[Szimulátor]   ping <IP-cím>      – elér-e egy másik gépet (ping -n 2 … = csak 2 csomag; IPv6-címmel is)',
    '[Szimulátor]   tracert <IP-cím>   – merre, mely routereken át jut el a csomag a célig',
    '[Szimulátor]   ipconfig           – a gép IP-beállításai (/all: részletesen; /renew: cím kérése DHCP-vel; /release: elengedés)',
    '[Szimulátor]   telnet <cím> <port> – TCP-kapcsolódás egy szolgáltatáshoz (pl. telnet 192.168.30.10 80 = webszerver)',
    '[Szimulátor]   ssh -l <név> <cím>  – titkosított távoli belépés egy routerre',
    '[Szimulátor]   nslookup <név> <szerver> – névfeloldás egy DNS-szervertől (UDP 53)',
    '[Szimulátor]   arp -a             – az ARP-gyorstár: melyik IP-címhez melyik MAC tartozik',
    '[Szimulátor]   arp -d             – az ARP-gyorstár törlése (arp -d <IP>: egy bejegyzés; arp -s <IP> <MAC>: statikus)',
    '[Szimulátor]   mac-csere <MAC>    – idegen eszköz utánzása: a gép más MAC-címmel küld (mac-csere vissza: az eredeti)',
    '[Szimulátor]   mac-arasztas [db]  – MAC flooding utánzása: sok keret kitalált forrás-MAC-címmel',
    '[Szimulátor]   hostname           – a gép neve',
    '[Szimulátor]   cls                – a képernyő törlése',
    '',
  ];
}
