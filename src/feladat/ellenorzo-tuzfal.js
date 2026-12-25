/**
 * Céltípusok a csomagszűréshez (ACL, ZBF, MikroTik tűzfal) – lásd ellenorzo.js.
 *
 * Állapot-célok (azonnal eldönthetők; a bemutató is ezeket használja):
 *   szures       { eszkoz, forras, cel, proto: 'tcp'|'udp'|'icmp', port?, vart: true|false, szabaly? }
 *                 – „száraz” próba: átengedné-e a router egy ilyen ÚJ kapcsolatot (gyártófüggetlen);
 *                   szabaly (MikroTik): a döntő szabály megjegyzésének ez a része kell legyen
 *   mt-szabaly    { eszkoz, lanc, komment } – a láncban van ilyen megjegyzésű (engedélyezett) szabály     (MikroTik)
 *   acl-interfesz { eszkoz, port, irany: 'in'|'out', aclTipus?: 'standard'|'extended', nev? }   (Cisco)
 *   acl-nincs     { eszkoz, port, irany }  – az interfész adott irányában nincs ACL                (Cisco)
 *   zona          { eszkoz, port, zona } – Cisco: zone-member security; MikroTik: /interface list member
 *   zona-letezik  { eszkoz, zona } – Cisco: zone security; MikroTik: /interface list
 *   zbf-osztaly   { eszkoz, nev } – a class-map type inspect megvan, és van feltétele              (Cisco)
 *   zbf-szabalyzat { eszkoz, nev } – a policy-map type inspect megvan, és egy osztályhoz művelet tartozik (Cisco)
 *   zbf-par       { eszkoz, forras, cel, szabalyzat? } – a zónapár megvan, és van szabályzata      (Cisco)
 *   mt-cimlista   { eszkoz, lista, cim } – a címlistában benne van a cím                            (MikroTik)
 *   mt-lanc       { eszkoz, lanc, honnan: 'forward' } – egy jump szabály a saját láncba, és a láncban van szabály (MikroTik)
 *   mt-zaro       { eszkoz, lanc: 'forward', muvelet: 'drop' } – a lánc utolsó (engedélyezett) szabálya egy feltétel nélküli tiltás
 * Próbák (valódi forgalom a szimulált hálózaton):
 *   tcp { honnan, ip, port, vart }       – TCP-kapcsolódás (mint a telnet <ip> <port>)
 *   dns { honnan, szerver, nev, vart }   – névfeloldás (mint az nslookup <név> <szerver>)
 */

import { szuroProba } from '../mag/router.js';
import { tcpKapcsolodik, dnsKerdez } from '../mag/vegpont.js';
import { listaTag } from '../mag/tuzfal.js';
import { portZonaja } from '../mag/junos-biztonsag.js';
import { routerPort } from '../modell/router.js';
import { ipSzam } from '../mag/ip.js';

function rovid(nev) {
  return nev.replace(/^GigabitEthernet/, 'G').replace(/^Serial/, 'S');
}

const PROTO_NEV = { tcp: 'TCP', udp: 'UDP', icmp: 'ICMP (ping)' };

export const TUZFAL_ALLAPOT_CELOK = {
  szures(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const d = szuroProba(f.halozat, r, { forrasIp: c.forras, celIp: c.cel, protokoll: c.proto, port: c.port });
    const mit = `${PROTO_NEV[c.proto]}${c.port ? ` ${c.port}` : ''} ${c.forras} → ${c.cel}`;
    const vart = c.vart !== false;
    if (d.engedi === vart && c.szabaly && !(d.szabaly && (d.szabaly.komment || '').includes(c.szabaly))) {
      return { ok: false, megjegyzes: `${mit}: ${d.ok} – de nem a(z) „${c.szabaly}” szabály dönt róla.` };
    }
    if (d.engedi === vart) return { ok: true, megjegyzes: `${mit}: ${vart ? 'átmegy' : 'tiltva'} (${d.ok}).` };
    return { ok: false, megjegyzes: `${mit}: ${d.engedi ? `átmenne, pedig tiltani kellene (${d.ok})` : `tiltva, pedig át kellene mennie – ${d.ok}`}.` };
  },

  'acl-interfesz'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const p = routerPort(r, c.port);
    const nev = c.irany === 'in' ? p.aclBe : p.aclKi;
    const irany = c.irany === 'in' ? 'bejövő' : 'kimenő';
    if (!nev) return { ok: false, megjegyzes: `${rovid(c.port)}: nincs ${irany} ACL (${r.gyarto === 'juniper' ? `family inet filter ${c.irany === 'in' ? 'input' : 'output'} …` : `ip access-group … ${c.irany}`}).` };
    if (c.nev && nev !== c.nev) return { ok: false, megjegyzes: `${rovid(c.port)} ${c.irany}: a(z) ${nev} ACL van fent (${c.nev} kellene).` };
    const acl = r.gyarto === 'juniper' ? (r.junosSzurok || {})[nev] : (r.acl || {})[nev];
    if (r.gyarto === 'juniper') {
      return acl ? { ok: true, megjegyzes: `${c.port} ${c.irany}: ${nev} (${acl.length} term).` }
        : { ok: false, megjegyzes: `${c.port}: a(z) ${nev} szűrő nincs megadva.` };
    }
    if (!acl) return { ok: false, megjegyzes: `${rovid(c.port)} ${c.irany}: a(z) ${nev} ACL-re hivatkozik, de ilyen lista nincs (így minden átmegy).` };
    if (c.aclTipus && acl.tipus !== c.aclTipus) {
      return { ok: false, megjegyzes: `${rovid(c.port)} ${c.irany}: a(z) ${nev} ${acl.tipus === 'standard' ? 'standard' : 'kiterjesztett'} lista (${c.aclTipus === 'standard' ? 'standard' : 'kiterjesztett'} kellene).` };
    }
    return { ok: true, megjegyzes: `${rovid(c.port)} ${c.irany}: ${nev} (${acl.tipus === 'standard' ? 'standard' : 'kiterjesztett'}, ${acl.sorok.filter((s) => s.muvelet !== 'remark').length} sor).` };
  },

  'acl-nincs'(f, c) {
    const p = routerPort(f.eszkoz(c.eszkoz), c.port);
    const nev = c.irany === 'in' ? p.aclBe : p.aclKi;
    return nev
      ? { ok: false, megjegyzes: `${rovid(c.port)} ${c.irany}: még fent van a(z) ${nev} ACL (no ip access-group ${nev} ${c.irany}).` }
      : { ok: true, megjegyzes: `${rovid(c.port)} ${c.irany}: nincs rajta ACL.` };
  },

  zona(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (r.gyarto === 'juniper') {
      return portZonaja(r, c.port) === c.zona
        ? { ok: true, megjegyzes: `${c.port} a(z) ${c.zona} zónában van.` }
        : { ok: false, megjegyzes: `${c.port} nincs a(z) ${c.zona} zónában (set security zones security-zone ${c.zona} interfaces ${c.port}.0).` };
    }
    if (r.gyarto === 'mikrotik') {
      const lista = (r.ifListak || []).find((l) => l.nev === c.zona);
      if (!lista) return { ok: false, megjegyzes: `Nincs ${c.zona} nevű interfészlista (/interface list add name=${c.zona}).` };
      return listaTag(r, c.zona, c.port)
        ? { ok: true, megjegyzes: `${c.port} a(z) ${c.zona} listában van.` }
        : { ok: false, megjegyzes: `${c.port} nincs benne a(z) ${c.zona} listában (/interface list member add list=${c.zona} interface=${c.port}).` };
    }
    const p = routerPort(r, c.port);
    if (p.zona === c.zona) return { ok: true, megjegyzes: `${rovid(c.port)}: zone-member security ${c.zona}.` };
    return { ok: false, megjegyzes: p.zona ? `${rovid(c.port)} most a(z) ${p.zona} zónában van (${c.zona} kellene).` : `${rovid(c.port)} még nincs zónában.` };
  },

  'zona-letezik'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (r.gyarto === 'juniper') {
      return r.junosBiztonsag && r.junosBiztonsag.zonak[c.zona]
        ? { ok: true, megjegyzes: `A(z) ${c.zona} zóna megvan.` }
        : { ok: false, megjegyzes: `Nincs ${c.zona} nevű zóna (set security zones security-zone ${c.zona} …).` };
    }
    const van = r.gyarto === 'mikrotik' ? (r.ifListak || []).some((l) => l.nev === c.zona) : !!(r.zbf && r.zbf.zonak[c.zona]);
    if (van) return { ok: true, megjegyzes: `A(z) ${c.zona} ${r.gyarto === 'mikrotik' ? 'interfészlista' : 'zóna'} megvan.` };
    return { ok: false, megjegyzes: r.gyarto === 'mikrotik' ? `Nincs ${c.zona} nevű interfészlista.` : `Nincs ${c.zona} nevű zóna (zone security ${c.zona}).` };
  },

  'zbf-osztaly'(f, c) {
    const z = f.eszkoz(c.eszkoz).zbf;
    const o = z && z.osztalyok[c.nev];
    if (!o) return { ok: false, megjegyzes: `Nincs ${c.nev} nevű class-map type inspect.` };
    if (!o.feltetelek.length) return { ok: false, megjegyzes: `A(z) ${c.nev} osztálynak még nincs feltétele (match …).` };
    return { ok: true, megjegyzes: `${c.nev} (${o.mod}): ${o.feltetelek.length} feltétel.` };
  },

  'zbf-szabalyzat'(f, c) {
    const z = f.eszkoz(c.eszkoz).zbf;
    const pm = z && z.szabalyzatok[c.nev];
    if (!pm) return { ok: false, megjegyzes: `Nincs ${c.nev} nevű policy-map type inspect.` };
    if (!pm.osztalyok.some((x) => x.muvelet)) return { ok: false, megjegyzes: `A(z) ${c.nev} szabályzatban még egyik osztályhoz sincs művelet (inspect / pass / drop).` };
    return { ok: true, megjegyzes: `${c.nev}: ${pm.osztalyok.map((x) => `${x.osztaly} → ${x.muvelet || 'nincs művelet'}`).join(', ')}; class-default → ${pm.alap.muvelet}.` };
  },

  'zbf-par'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    if (r.gyarto === 'juniper') {
      const sz = ((r.junosBiztonsag && r.junosBiztonsag.szabalyok) || []).filter((x) => x.honnan === c.forras && x.hova === c.cel && x.muvelet === 'permit');
      return sz.length ? { ok: true, megjegyzes: `${c.forras} → ${c.cel}: ${sz.map((x) => x.nev).join(', ')}.` }
        : { ok: false, megjegyzes: `Nincs engedő szabály a(z) ${c.forras} → ${c.cel} irányra (set security policies from-zone ${c.forras} to-zone ${c.cel} …).` };
    }
    const z = r.zbf;
    const par = z && Object.entries(z.parok).find(([, p]) => p.forras === c.forras && p.cel === c.cel);
    if (!par) return { ok: false, megjegyzes: `Nincs zónapár a(z) ${c.forras} → ${c.cel} irányra.` };
    const [nev, p] = par;
    if (!p.szabalyzat) return { ok: false, megjegyzes: `A(z) ${nev} zónapárnak még nincs szabályzata (service-policy type inspect …).` };
    if (c.szabalyzat && p.szabalyzat !== c.szabalyzat) return { ok: false, megjegyzes: `A(z) ${nev} szabályzata ${p.szabalyzat} (${c.szabalyzat} kellene).` };
    if (!z.szabalyzatok[p.szabalyzat]) return { ok: false, megjegyzes: `A(z) ${nev} a(z) ${p.szabalyzat} szabályzatra hivatkozik, de az nem létezik.` };
    return { ok: true, megjegyzes: `${nev}: ${c.forras} → ${c.cel}, ${p.szabalyzat}.` };
  },

  'mt-cimlista'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const [cim, h] = c.cim.split('/');
    const hossz = h === undefined ? 32 : Number(h);
    const van = (r.cimListak || []).some((x) => x.lista === c.lista && !x.letiltva && x.hossz === hossz && ipSzam(x.cim) === ipSzam(cim));
    return van
      ? { ok: true, megjegyzes: `A(z) ${c.lista} címlistában: ${c.cim}.` }
      : { ok: false, megjegyzes: `A(z) ${c.lista} címlistából hiányzik: ${c.cim} (/ip firewall address-list add list=${c.lista} address=${c.cim}).` };
  },

  'mt-lanc'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const sz = (r.mtSzurok || []).filter((x) => !x.letiltva);
    const ugras = sz.find((x) => x.lanc === (c.honnan || 'forward') && x.muvelet === 'jump' && x.ugrasCel === c.lanc);
    if (!ugras) return { ok: false, megjegyzes: `A(z) ${c.honnan || 'forward'} láncból nincs jump a(z) „${c.lanc}” láncba.` };
    const db = sz.filter((x) => x.lanc === c.lanc).length;
    if (!db) return { ok: false, megjegyzes: `A(z) „${c.lanc}” lánc még üres.` };
    return { ok: true, megjegyzes: `A(z) „${c.lanc}” lánc: ${db} szabály, a(z) ${c.honnan || 'forward'} láncból ugrik bele egy jump.` };
  },

  'mt-szabaly'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const sz = (r.mtSzurok || []).find((x) => !x.letiltva && x.lanc === c.lanc && (x.komment || '').includes(c.komment));
    return sz
      ? { ok: true, megjegyzes: `A(z) ${c.lanc} láncban megvan: „${sz.komment}”.` }
      : { ok: false, megjegyzes: `A(z) ${c.lanc} láncból hiányzik a(z) „${c.komment}” szabály.` };
  },

  'mt-zaro'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const sz = (r.mtSzurok || []).filter((x) => !x.letiltva && x.lanc === (c.lanc || 'forward'));
    const utolso = sz[sz.length - 1];
    const feltetelNelkul = utolso && ['allapot', 'natAllapot', 'protokoll', 'srcCim', 'dstCim', 'srcLista', 'dstLista', 'beIf', 'kiIf', 'beIfLista', 'kiIfLista',
      'srcPort', 'dstPort', 'icmpOpciok'].every((m) => !utolso[m]);
    if (utolso && utolso.muvelet === (c.muvelet || 'drop') && feltetelNelkul) {
      return { ok: true, megjegyzes: `A(z) ${c.lanc || 'forward'} lánc egy feltétel nélküli ${utolso.muvelet} szabállyal zárul.` };
    }
    return { ok: false, megjegyzes: `A(z) ${c.lanc || 'forward'} lánc végén nincs feltétel nélküli ${c.muvelet || 'drop'} (a MikroTik láncok végén nincs rejtett tiltás).` };
  },
};

const TCP_SZOVEG = {
  kapcsolodott: 'létrejött a kapcsolat',
  elutasitva: 'RST jött vissza (a port zárva, vagy egy tűzfal tcp-resettel tiltja)',
  elerhetetlen: 'ICMP-hibaüzenet jött (egy ACL vagy tűzfalszabály tiltja)',
  idotullepes: 'nem jött válasz (valami csendben eldobta)',
  hiba: 'el sem indult (nincs IP-cím vagy átjáró)',
  arp: 'nem jött ARP-válasz',
};

const DNS_SZOVEG = {
  valasz: 'megjött a válasz',
  nincs: 'a szerver nem ismeri a nevet',
  elerhetetlen: 'ICMP-hibaüzenet jött (egy ACL vagy tűzfalszabály tiltja)',
  idotullepes: 'nem jött válasz (valami csendben eldobta)',
  hiba: 'el sem indult',
  arp: 'nem jött ARP-válasz',
};

export const TUZFAL_PROBA_CELOK = {
  tcp(f, c, kesz) {
    const pc = f.eszkoz(c.honnan);
    const vart = c.vart !== false;
    tcpKapcsolodik(f.halozat, pc, c.ip, c.port, (e) => {
      const ok = (e.fajta === 'kapcsolodott') === vart;
      let m = `${c.honnan} → ${c.ip}:${c.port} (TCP): ${TCP_SZOVEG[e.fajta] || e.fajta}`;
      if (e.kitol && e.fajta !== 'kapcsolodott') m += ` (${e.kitol})`;
      if (!vart && e.fajta === 'kapcsolodott') m += ' – pedig ennek nem szabadna sikerülnie!';
      kesz({ ok, megjegyzes: `${m}.` });
    }, { nyitvaTart: 1000 });
  },

  dns(f, c, kesz) {
    const pc = f.eszkoz(c.honnan);
    const vart = c.vart !== false;
    let proba = 0;
    const egy = () => {
      dnsKerdez(f.halozat, pc, c.szerver, c.nev, (e) => {
        // Az első kérés elveszhet, amíg útközben egy router ARP-oz: egyszer újrapróbálja (mint az nslookup).
        if (e.fajta === 'idotullepes' && proba++ < 1) return f.halozat.ora.utemez(1, egy);
        const ok = (e.fajta === 'valasz') === vart;
        let m = `${c.honnan}: ${c.nev} feloldása a(z) ${c.szerver} szervertől: ${DNS_SZOVEG[e.fajta] || e.fajta}`;
        if (e.fajta === 'valasz') m += ` (${e.cim})`;
        if (!vart && e.fajta === 'valasz') m += ' – pedig ennek nem szabadna sikerülnie!';
        kesz({ ok, megjegyzes: `${m}.` });
      });
    };
    egy();
  },
};
