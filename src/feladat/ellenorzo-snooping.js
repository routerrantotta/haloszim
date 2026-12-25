/** A DHCP snooping és Dynamic ARP Inspection feladatok céljai (v0.29). */

const jo = (megjegyzes) => ({ ok: true, megjegyzes });
const nem = (megjegyzes) => ({ ok: false, megjegyzes });
const dontes = (ok, igen, hiba) => (ok ? jo(igen) : nem(hiba));

const port = (f, c, nev = c.port) => f.eszkoz(c.eszkoz).portok.find((p) => p.nev === nev);
const bridge = (f, c) => (f.eszkoz(c.eszkoz).hidak || [])[0];
const hidPort = (f, c, nev) => (f.eszkoz(c.eszkoz).hidPortok || []).find((x) => x.interfesz === nev);
/** Az eszköz (router vagy PC) ARP-táblájában a megadott IP-hez tartozó MAC. */
const arpMac = (f, c) => { const s = f.eszkoz(c.eszkoz).arpTabla[c.ip]; return s ? (typeof s === 'string' ? s : s.mac) : null; };

export const SNOOPING_CELOK = {
  'hamis-dhcp'(f, c) {
    return dontes(!!f.eszkoz(c.eszkoz).hamisDhcp, `${c.eszkoz}: fut a hamis DHCP-szerver.`, `${c.eszkoz}: még nem fut a hamis DHCP-szerver.`);
  },
  'dhcp-sikertelen'(f, c) {
    const pc = f.eszkoz(c.eszkoz);
    return dontes(!pc.dhcpBerlet && /^169\.254\./.test(pc.ip || ''), `${c.eszkoz}: nem kapott címet (${pc.ip}).`, `${c.eszkoz}: a címe ${pc.ip || 'nincs'}.`);
  },
  snooping(f, c) {
    const s = f.eszkoz(c.eszkoz).snoop;
    if (!s || !s.be) return nem(`${c.eszkoz}: a DHCP snooping nincs bekapcsolva (${f.eszkoz(c.eszkoz).gyarto === 'juniper' ? 'vlans … forwarding-options dhcp-security' : 'ip dhcp snooping'}).`);
    return dontes(s.vlanok.includes(Number(c.vlan)), `${c.eszkoz}: DHCP snooping fut a ${c.vlan}. VLAN-ban.`, `${c.eszkoz}: a ${c.vlan}. VLAN nincs a snooping VLAN-jai között.`);
  },
  /** portok: a megbízható portok; nem: amelyek nem lehetnek azok. mezo: snoopTrust | daiTrust */
  trust(f, c) {
    const mezo = c.dai ? 'daiTrust' : 'snoopTrust';
    const p = port(f, c);
    if (!p || !p[mezo]) return nem(`${c.eszkoz}: a(z) ${c.port} nem megbízható port.`);
    const rossz = (c.nem || []).find((n) => port(f, c, n) && port(f, c, n)[mezo]);
    return dontes(!rossz, `${c.eszkoz}: a(z) ${c.port} megbízható.`, `${c.eszkoz}: a(z) ${rossz} felhasználói/felesleges port, nem lehet megbízható.`);
  },
  opt82(f, c) {
    const s = f.eszkoz(c.eszkoz).snoop;
    return dontes(!!s && !s.opt82, `${c.eszkoz}: az Option 82 beszúrása ki van kapcsolva.`, `${c.eszkoz}: a switch még beszúrja az Option 82-t.`);
  },
  'snoop-korlat'(f, c) {
    const mezo = c.dai ? 'daiLimit' : 'snoopLimit';
    const rossz = c.portok.filter((n) => port(f, c, n)[mezo] !== c.limit);
    return dontes(!rossz.length, `${c.eszkoz}: a portkorlát ${c.limit} csomag/mp.`, `${c.eszkoz}: nincs ${c.limit} csomag/mp korlát itt: ${rossz.join(', ')}.`);
  },
  'snoop-recovery'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    if (!(sw.snoopRecovery && sw.snoopRecovery[c.ok])) return nem(`${c.eszkoz}: nincs automatikus helyreállítás (errdisable recovery cause ${c.ok}).`);
    return dontes(sw.stp.errdisable.idokoz === c.idokoz, `${c.eszkoz}: automatikus helyreállítás ${c.idokoz} mp után.`, `${c.eszkoz}: a helyreállítási idő nem ${c.idokoz} mp.`);
  },
  'snoop-sertes'(f, c) {
    const p = port(f, c);
    return dontes(!!(p.korlatSertes && p.korlatSertes[c.ok]), `${c.eszkoz}: a(z) ${c.port} port korlátja működött (${c.ok}).`, `${c.eszkoz}: a(z) ${c.port} porton még nem volt korlátsértés.`);
  },
  'dai-be'(f, c) {
    const d = f.eszkoz(c.eszkoz).dai;
    return dontes(!!d && d.vlanok.includes(Number(c.vlan)), `${c.eszkoz}: ARP inspection fut a ${c.vlan}. VLAN-ban.`, `${c.eszkoz}: a ${c.vlan}. VLAN-ban nincs ARP inspection.`);
  },
  'dai-acl'(f, c) {
    const sw = f.eszkoz(c.eszkoz);
    const szuro = sw.dai && sw.dai.szurok[c.vlan];
    if (!szuro) return nem(`${c.eszkoz}: nincs ARP ACL a ${c.vlan}. VLAN-hoz (ip arp inspection filter).`);
    const mac = f.eszkoz(c.pc).mac;
    const jok = ((sw.arpAclek || {})[szuro.nev] || []).some((s) => s.muvelet === 'permit' && s.ip === c.ip && s.mac === mac);
    return dontes(jok, `${c.eszkoz}: az ARP ACL engedi ${c.pc} statikus címét.`, `${c.eszkoz}: a(z) ${szuro.nev} listában nincs jó permit sor ${c.pc} IP- és MAC-címével.`);
  },
  'dai-validate'(f, c) {
    const v = f.eszkoz(c.eszkoz).dai && f.eszkoz(c.eszkoz).dai.validate;
    return dontes(!!v && v.srcMac && v.dstMac && v.ip, `${c.eszkoz}: mindhárom kiegészítő ellenőrzés be van kapcsolva.`, `${c.eszkoz}: az „ip arp inspection validate src-mac dst-mac ip” még hiányzik.`);
  },
  'dai-eldobott'(f, c) {
    const s = f.eszkoz(c.eszkoz).dai && f.eszkoz(c.eszkoz).dai.stat[c.vlan];
    return dontes(!!s && s.eldobott > 0, `${c.eszkoz}: az ARP inspection eldobott hamis ARP-t.`, `${c.eszkoz}: még nem dobott el ARP-t.`);
  },
  'arp-hamis'(f, c) {
    return dontes(arpMac(f, c) === f.eszkoz(c.pc).mac, `${c.eszkoz}: a ${c.ip} címhez a támadó MAC-je tartozik.`, `${c.eszkoz}: az ARP-tábla még nincs megmérgezve.`);
  },
  'arp-tiszta'(f, c) {
    return dontes(arpMac(f, c) !== f.eszkoz(c.pc).mac, `${c.eszkoz}: az ARP-táblában nincs hamis bejegyzés.`, `${c.eszkoz}: a ${c.ip} címhez még a támadó MAC-je tartozik.`);
  },
  'mt-snooping'(f, c) {
    const h = bridge(f, c);
    return dontes(!!h && !!h.dhcpSnooping, `${c.eszkoz}: a bridge-en be van kapcsolva a DHCP snooping.`, `${c.eszkoz}: a bridge-en nincs dhcp-snooping=yes.`);
  },
  'mt-trusted'(f, c) {
    const p = hidPort(f, c, c.port);
    if (!p || !p.megbizhato) return nem(`${c.eszkoz}: a(z) ${c.port} port nem trusted.`);
    const rossz = (c.nem || []).find((n) => hidPort(f, c, n) && hidPort(f, c, n).megbizhato);
    return dontes(!rossz, `${c.eszkoz}: a(z) ${c.port} trusted.`, `${c.eszkoz}: a(z) ${rossz} felhasználói port, nem lehet trusted.`);
  },
  'mt-add-arp'(f, c) {
    const s = (f.eszkoz(c.eszkoz).mtDhcpSzerverek || []).find((x) => x.nev === c.nev);
    return dontes(!!s && !!s.addArp, `${c.eszkoz}: a DHCP-szerver felveszi a címeket az ARP-táblába (add-arp=yes).`, `${c.eszkoz}: a(z) ${c.nev} szerveren nincs add-arp=yes.`);
  },
  'mt-arp-mod'(f, c) {
    const p = f.eszkoz(c.eszkoz).portok.find((x) => x.nev === c.interfesz);
    return dontes(!!p && p.arp === c.ertek, `${c.eszkoz}: ${c.interfesz} arp=${c.ertek}.`, `${c.eszkoz}: a(z) ${c.interfesz} interfészen nem arp=${c.ertek}.`);
  },
  'mt-statikus-arp'(f, c) {
    const s = f.eszkoz(c.eszkoz).arpTabla[c.ip];
    return dontes(!!s && !!s.statikus && s.mac === f.eszkoz(c.pc).mac, `${c.eszkoz}: ${c.pc} statikus ARP-sora jó.`, `${c.eszkoz}: nincs jó statikus ARP-sor a ${c.ip} címhez (${c.pc} MAC-címével).`);
  },
};
