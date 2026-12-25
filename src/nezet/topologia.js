/**
 * Topológianézet (SVG): eszközök saját rajzú ikonokkal, kábelek portcímkékkel, link-LED-ek,
 * és a csomagok animációja a kábeleken.
 *
 * Rétegek (alulról felfelé): kábelek → eszközök → mozgó csomagok és jelek.
 * A rajzok saját készítésűek (nem gyártói ikonok).
 *
 * Az animáció a hálózat eseményeiből jön (mag/halozat.js): minden „keret” eseménynél egy
 * pötty végigcsúszik a kábelen. Színek: ARP = narancs, ping (ICMP) = fekete-sárga, VTP = fehér rombusz;
 * a trunkon a 802.1Q-címke (VLAN-szám) a pötty fölött látszik. Eldobott keret: ✕ jel.
 * A forgalomirányító protokollok színe: RIP = zöld, OSPF = kék, EIGRP = lila.
 */

import { uzemmod } from '../mag/kapcsolas.js';
import { ipSzoveg } from '../mag/ip.js';
import { ipv6Szoveg } from '../mag/ipv6.js';
import { hidPortja } from '../mag/hid.js';
import { stpPortOsszegzes } from '../mag/stp.js';
import { hidKeres } from '../modell/mikrotik.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attr = {}, szoveg) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v));
  if (szoveg !== undefined) e.textContent = szoveg;
  return e;
}

/** A switch rajzának méretei (saját egységben), és a nagyítás a topológián. */
const SW = { szel: 520, mag: 96, portSzel: 22, portMag: 17, koz: 4, nagyitas: 0.6 };
/** A PC rajzának méretei. */
const PC = { szel: 80, mag: 66 };
/** A router rajzának méretei (a középpontja a rajzon megadott x, y). */
const RT = { szel: 76, mag: 48 };

const MOD_SZOVEG = { access: 'access', trunk: 'trunk', 'dinamikus-auto': 'dynamic auto', 'dinamikus-kezdemenyezo': 'dynamic desirable' };

/** A topológia-adat feliratai (ha vannak). */
function adatFeliratok(adat) {
  return (adat && adat.feliratok) || [];
}

/** A port helye a switch saját rajzán (a bal felső sarka). A MikroTik ether1–24 a 2960 Fa0/1–24 helyén, az SFP+ a Gi helyén. */
function swPortHely(p) {
  // A Juniper portjai 0-tól számozódnak (ge-0/0/0 …), a rajzon az 1. helyre kerül a 0-s.
  const juniper = p.tipus === 'ge' || p.tipus === 'xe';
  const sorszam = juniper ? Number(p.szam.split('/')[2]) + 1 : p.szam.includes('/') ? Number(p.szam.split('/')[1]) : Number(p.szam);
  const kezdX = 82;
  if (p.tipus === 'FastEthernet' || p.tipus === 'ether' || p.tipus === 'ge') {
    const oszlop = Math.floor((sorszam - 1) / 2);
    const csoport = Math.floor(oszlop / 6);
    return {
      x: kezdX + oszlop * (SW.portSzel + SW.koz) + csoport * 10,
      y: sorszam % 2 === 1 ? 24 : 24 + SW.portMag + 14,
      sorszam,
    };
  }
  const xeX = kezdX + 12 * (SW.portSzel + SW.koz) + 2 * 10 + 34;
  // Az EX négy uplink portja két sorban fér el, a másik switchek kettője egy sorban.
  if (p.tipus === 'xe') {
    return { x: xeX + Math.floor((sorszam - 1) / 2) * (SW.portSzel + 10), y: sorszam % 2 === 1 ? 24 : 24 + SW.portMag + 14, sorszam };
  }
  return {
    x: xeX + (sorszam - 1) * (SW.portSzel + 10),
    y: 24 + (SW.portMag + 14) / 2,
    sorszam,
  };
}

/** Egy MikroTik-port állapota a rajz súgójában (bridge, PVID, címkézett VLAN-ok). */
function mtPortLeiras(sw, p) {
  if (p.leallitva) return `${p.nev} – letiltva (disabled)`;
  const hp = hidPortja(sw, p.nev);
  const hid = hp && hidKeres(sw, hp.hid);
  let leiras = p.fent ? 'működik' : 'nincs kábel';
  if (!hid) leiras += ', nincs bridge-ben';
  else if (!hid.vlanSzures) leiras += `, ${hid.nev} (VLAN-szűrés nélkül)`;
  else {
    const cimkes = sw.hidVlanok.filter((s) => !s.letiltva && s.hid === hid.nev && s.cimkezett.includes(p.nev)).map((s) => s.vlanok);
    leiras += `, PVID ${hp.pvid}`;
    if (cimkes.length) leiras += `, címkézett (trunk): ${cimkes.join(', ')}`;
  }
  return `${p.nev} – ${leiras}`;
}

export class Topologia {
  /**
   * @param {HTMLElement} szulo
   * @param {{elemek: {eszkoz: Object, x: number, y: number, tipus: string}[], halozat: Object,
   *          meret?: {szel: number, mag: number}}} adat
   * @param {{valaszt?: (eszkoz: Object) => void, sebesseg?: () => number}} [beallitasok]
   */
  constructor(szulo, { elemek, halozat, meret, feliratok }, beallitasok = {}) {
    this.elemek = elemek;
    this.halozat = halozat;
    /** Van-e értelme a VTP-jelnek a jelmagyarázatban (legalább két switch). */
    // VTP csak Cisco-switchek között van.
    this.vanVtp = elemek.filter((e) => e.tipus === 'switch' && (e.eszkoz.gyarto || 'cisco') === 'cisco').length > 1;
    this.vanSwitch = elemek.some((e) => e.tipus === 'switch');
    /** Fut-e feszítőfa-protokoll (STP) a feladatban: BPDU-jel és a blokkoló port jele a jelmagyarázatban. */
    this.vanStp = elemek.some((e) => e.tipus === 'switch' && e.eszkoz.stp && e.eszkoz.stp.aktiv);
    this.vanRouter = elemek.some((e) => e.tipus === 'router');
    this.vanSoros = halozat.kabelek.some((k) => k.soros);
    this.beallitasok = beallitasok;
    const m = meret || { szel: 800, mag: 400 };

    this.doboz = document.createElement('section');
    this.doboz.className = 'hsz-topologia';
    this.doboz.setAttribute('aria-label', 'Topológia');
    this.rajz = svg('svg', { viewBox: `0 0 ${m.szel} ${m.mag}`, class: 'hsz-topologia__rajz', role: 'group' });
    this.rajz.append(svg('title', {}, 'A hálózat rajza – kattints egy eszközre a kezeléséhez'));
    const defs = svg('defs');
    const marker = svg('marker', { id: 'hsz-nyilhegy', viewBox: '0 0 10 10', refX: 6, refY: 5, markerWidth: 4, markerHeight: 4, orient: 'auto-start-reverse' });
    marker.append(svg('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'hsz-router__nyilhegy' }));
    defs.append(marker);
    this.rajz.append(defs);
    this.kabelReteg = svg('g', { class: 'hsz-kabelek' });
    this.eszkozReteg = svg('g');
    this.animReteg = svg('g', { class: 'hsz-anim' });
    this.rajz.append(this.kabelReteg, this.eszkozReteg, this.animReteg);
    this.doboz.append(this.rajz, this.jelmagyarazat());
    szulo.append(this.doboz);

    /** eszköz → { g, felirat, ipFelirat?, portok: Map<portnév, {x, y, led, pg?, cim}> } */
    this.rajzok = new Map();
    for (const e of elemek) {
      const r = e.tipus === 'switch' ? this.switchRajz(e) : e.tipus === 'router' ? this.routerRajz(e) : this.pcRajz(e);
      this.rajzok.set(e.eszkoz, r);
    }
    // Feliratok a rajzon (pl. a linkek hálózatcímei) – a feladatfájl topologia.feliratok mezőjéből.
    for (const f of adatFeliratok({ feliratok })) this.felirat(f);
    /** a kábelek rajza: { k (a hálózat kábele), ut (path), cimkek, trunkFelirat } */
    this.kabelek = halozat.kabelek.map((k) => this.kabelRajz(k));

    /** @type {{g: SVGElement, ut: SVGPathElement, hossz: number, elore: boolean, kezd: number, ido: number}[]} */
    this.mozgok = [];
    this.animFut = false;
    this.leiratkozas = halozat.figyel((e) => this.esemeny(e));
    this.frissit();
  }

  /** @private */
  jelmagyarazat() {
    const j = document.createElement('p');
    j.className = 'hsz-jelmagyarazat';
    j.innerHTML = `<span><i class="hsz-potty hsz-potty--arp"></i>${this.vanRouter ? 'ARP / ND' : 'ARP'}</span>`
      + '<span><i class="hsz-potty hsz-potty--icmp"></i>ping (ICMP)</span>'
      + (this.vanRouter ? '<span data-fajta="rip" hidden><i class="hsz-potty hsz-potty--rip"></i>RIP / RIPng</span>' : '')
      + (this.vanRouter ? '<span data-fajta="ospf" hidden><i class="hsz-potty hsz-potty--ospf"></i>OSPF</span>' : '')
      + (this.vanRouter ? '<span data-fajta="eigrp" hidden><i class="hsz-potty hsz-potty--eigrp"></i>EIGRP</span>' : '')
      + (this.vanRouter ? '<span data-fajta="fhrp" hidden><i class="hsz-potty hsz-potty--fhrp"></i>HSRP / VRRP / GLBP</span>' : '')
      + (this.vanRouter ? '<span data-fajta="bgp" hidden><i class="hsz-potty hsz-potty--bgp"></i>BGP</span>' : '')
      + (this.vanRouter ? '<span data-fajta="tcp" hidden><i class="hsz-potty hsz-potty--tcp"></i>TCP (telnet, web)</span>' : '')
      + (this.vanRouter ? '<span data-fajta="udp" hidden><i class="hsz-potty hsz-potty--udp"></i>UDP (DNS)</span>' : '')
      + '<span data-fajta="ntp" hidden><i class="hsz-potty hsz-potty--ntp"></i>NTP</span>'
      + '<span data-fajta="syslog" hidden><i class="hsz-potty hsz-potty--syslog"></i>syslog</span>'
      + '<span data-fajta="snmp" hidden><i class="hsz-potty hsz-potty--snmp"></i>SNMP</span>'
      + '<span data-fajta="dhcp" hidden><i class="hsz-potty hsz-potty--dhcp"></i>DHCP</span>'
      + (this.vanVtp ? '<span><i class="hsz-potty hsz-potty--vtp"></i>VTP-hirdetés</span>' : '')
      + (this.vanStp ? '<span data-fajta="stp" hidden><i class="hsz-potty hsz-potty--stp"></i>STP-BPDU</span>' : '')
      + (this.vanStp ? '<span><i class="hsz-potty hsz-potty--stp-blk"></i>blokkoló port (STP)</span>' : '')
      + (this.vanSwitch ? '<span><b class="hsz-cimke-minta">10</b>802.1Q-címke (VLAN)</span>' : '')
      + '<span><b class="hsz-x-minta">✕</b>eldobott keret</span>'
      + (this.vanSwitch ? '<span><i class="hsz-vonal-minta"></i>trunk</span>' : '')
      + (this.vanSoros ? '<span><i class="hsz-vonal-minta hsz-vonal-minta--soros"></i>soros vonal (lassú)</span>' : '');
    return j;
  }

  /** @private – kattintható csoport egy eszköznek */
  kattinthato(g, eszkoz, leiras) {
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', leiras);
    const valaszt = () => this.beallitasok.valaszt && this.beallitasok.valaszt(eszkoz);
    g.addEventListener('click', valaszt);
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        valaszt();
      }
    });
  }

  /** @private – egy switch kirajzolása (kicsinyítve) */
  switchRajz({ eszkoz, x, y }) {
    const n = SW.nagyitas;
    const kulso = svg('g', { class: 'hsz-eszkoz' });
    this.kattinthato(kulso, eszkoz, `Switch: ${eszkoz.hostname} – kattints, és írj a parancssorába`);
    const g = svg('g', { transform: `translate(${x} ${y}) scale(${n})`, class: eszkoz.gyarto === 'mikrotik' ? 'hsz-switch--mt' : eszkoz.gyarto === 'juniper' ? 'hsz-switch--jn' : '' });
    g.append(svg('rect', { x: 0, y: 0, width: SW.szel, height: SW.mag, rx: 10, class: 'hsz-eszkoz__haz' }));
    g.append(svg('rect', { x: 8, y: 8, width: SW.szel - 16, height: SW.mag - 16, rx: 6, class: 'hsz-eszkoz__elolap' }));
    g.append(svg('circle', { cx: 28, cy: 34, r: 5, class: 'hsz-led hsz-led--be' }));
    g.append(svg('text', { x: 38, y: 38, class: 'hsz-eszkoz__apro' }, 'SYS'));
    g.append(svg('circle', { cx: 28, cy: 56, r: 5, class: 'hsz-led' }));
    g.append(svg('text', { x: 38, y: 60, class: 'hsz-eszkoz__apro' }, 'MODE'));

    const portok = new Map();
    for (const p of eszkoz.portok) {
      if (p.logikai) continue; // a Port-channel / bond nincs a rajzon (a tagjai vannak)
      const h = swPortHely(p);
      const pg = svg('g', { class: 'hsz-port' });
      const cim = svg('title');
      pg.append(cim);
      pg.append(svg('rect', { x: h.x, y: h.y, width: SW.portSzel, height: SW.portMag, rx: 2, class: 'hsz-port__aljzat' }));
      pg.append(svg('rect', { x: h.x + 6, y: h.y + SW.portMag - 6, width: SW.portSzel - 12, height: 4, class: 'hsz-port__nyelv' }));
      const led = svg('rect', { x: h.x + 5, y: h.y - 7, width: SW.portSzel - 10, height: 4, rx: 1, class: 'hsz-led' });
      pg.append(led);
      const also = p.tipus === 'FastEthernet' || p.tipus === 'ether' || p.tipus === 'ge';
      const felul = (also || p.tipus === 'xe') && h.sorszam % 2 === 1;
      const szam = p.tipus === 'ge' ? String(h.sorszam - 1) : p.tipus === 'xe' ? `X${h.sorszam - 1}` : also ? String(h.sorszam) : p.tipus === 'sfp-sfpplus' ? `S${h.sorszam}` : `G${h.sorszam}`;
      pg.append(svg('text', { x: h.x + SW.portSzel / 2, y: felul ? h.y - 10 : h.y + SW.portMag + 11, class: 'hsz-eszkoz__apro hsz-kozep' }, szam));
      g.append(pg);
      portok.set(p.nev, {
        x: x + n * (h.x + SW.portSzel / 2),
        y: y + n * (h.y + SW.portMag / 2),
        led,
        pg,
        cim,
      });
    }
    const felirat = svg('text', { x, y: y - 9, class: 'hsz-eszkoz__nev' });
    const nev = svg('tspan');
    const tipus = svg('tspan', { class: 'hsz-eszkoz__tipus', dx: 8 }, eszkoz.gyarto === 'juniper' ? 'EX jellegű switch' : eszkoz.gyarto === 'mikrotik' ? 'CRS326 jellegű switch' : eszkoz.l3 ? '3560-24 L3 switch' : '2960-24 jellegű switch');
    felirat.append(nev, tipus);
    kulso.append(g, felirat);
    this.eszkozReteg.append(kulso);
    return { g: kulso, felirat: nev, portok, also: y + n * SW.mag, felso: y, tipus: 'switch' };
  }

  /** @private – egy PC kirajzolása */
  pcRajz({ eszkoz, x, y }) {
    const szerver = eszkoz.modell === 'szerver';
    const g = svg('g', { class: `hsz-eszkoz hsz-eszkoz--pc${szerver ? ' hsz-eszkoz--szerver' : ''}`, transform: `translate(${x} ${y})` });
    this.kattinthato(g, eszkoz, `${szerver ? 'Szerver' : 'PC'}: ${eszkoz.hostname} – kattints a beállításaihoz és a parancssorához`);
    let led;
    if (szerver) {
      // Saját rajz: torony-szerver, három fiókkal (a szolgáltatások: web, DNS …).
      g.append(svg('rect', { x: PC.szel / 2 - 22, y: 0, width: 44, height: 66, rx: 4, class: 'hsz-eszkoz__haz' }));
      for (let i = 0; i < 3; i++) {
        g.append(svg('rect', { x: PC.szel / 2 - 16, y: 7 + i * 13, width: 32, height: 9, rx: 1.5, class: 'hsz-pc__kepernyo' }));
      }
      g.append(svg('text', { x: PC.szel / 2, y: 62, class: 'hsz-pc__prompt hsz-kozep' }, ((eszkoz.szolgaltatasok || [])[0] || { nev: '' }).nev));
      led = svg('circle', { cx: PC.szel / 2 + 15, cy: 50, r: 2.5, class: 'hsz-led' });
    } else {
      g.append(svg('rect', { x: 0, y: 0, width: PC.szel, height: 52, rx: 6, class: 'hsz-eszkoz__haz' }));
      g.append(svg('rect', { x: 6, y: 6, width: PC.szel - 12, height: 38, rx: 2, class: 'hsz-pc__kepernyo' }));
      g.append(svg('text', { x: 11, y: 20, class: 'hsz-pc__prompt' }, 'C:\\>_'));
      g.append(svg('rect', { x: PC.szel / 2 - 6, y: 52, width: 12, height: 8, class: 'hsz-eszkoz__haz' }));
      g.append(svg('rect', { x: PC.szel / 2 - 20, y: 59, width: 40, height: 7, rx: 3, class: 'hsz-eszkoz__haz' }));
      led = svg('circle', { cx: PC.szel - 9, cy: 48, r: 2.5, class: 'hsz-led' });
    }
    const cim = svg('title');
    g.append(led, cim);
    const felirat = svg('text', { x: PC.szel / 2, y: PC.mag + 18, class: 'hsz-eszkoz__nev hsz-kozep' });
    const ipFelirat = svg('text', { x: PC.szel / 2, y: PC.mag + 34, class: 'hsz-eszkoz__ip hsz-kozep' });
    g.append(felirat, ipFelirat);
    this.eszkozReteg.append(g);
    const portok = new Map([[eszkoz.portok[0].nev, { x: x + PC.szel / 2, y, led, cim }]]);
    return { g, felirat, ipFelirat, portok, tipus: 'pc' };
  }


  /** @private – egy router kirajzolása (saját rajz: henger, rajta négy nyíl) */
  routerRajz({ eszkoz, x, y, felirat: hely }) {
    const mt = eszkoz.gyarto === 'mikrotik';
    const g = svg('g', { class: `hsz-eszkoz hsz-eszkoz--router${mt ? ' hsz-router--mt' : ''}`, transform: `translate(${x} ${y})` });
    this.kattinthato(g, eszkoz, `Router: ${eszkoz.hostname} – kattints, és írj a parancssorába`);
    const w = RT.szel / 2;
    const fel = RT.mag / 2;
    const ry = 11;
    g.append(svg('path', {
      d: `M ${-w} ${-fel + ry} L ${-w} ${fel - ry} A ${w} ${ry} 0 0 0 ${w} ${fel - ry} L ${w} ${-fel + ry} Z`,
      class: 'hsz-eszkoz__haz',
    }));
    g.append(svg('ellipse', { cx: 0, cy: -fel + ry, rx: w, ry, class: 'hsz-router__teto' }));
    // Négy nyíl a tetején: kettő befelé, kettő kifelé (a „csomagtovábbító” jelkép)
    const nyil = (x1, y1, x2, y2) => g.append(svg('path', { d: `M ${x1} ${y1} L ${x2} ${y2}`, class: 'hsz-router__nyil', 'marker-end': 'url(#hsz-nyilhegy)' }));
    const ty = -fel + ry;
    nyil(-27, ty - 5, -10, ty - 1);
    nyil(27, ty + 5, 10, ty + 1);
    nyil(-6, ty + 2, -24, ty + 7);
    nyil(6, ty - 2, 24, ty - 7);
    const cim = svg('title');
    g.append(cim);
    // A név helye: lent (alapból), fent, balra vagy jobbra – hogy ne takarja a kábeleket.
    const HELYEK = {
      lent: { x: 0, y: fel + 17, d: 13, igazit: 'middle' },
      fent: { x: 0, y: -fel - 20, d: 13, igazit: 'middle' },
      balra: { x: -w - 8, y: -2, d: 14, igazit: 'end' },
      jobbra: { x: w + 8, y: -2, d: 14, igazit: 'start' },
    };
    const h = HELYEK[hely] || HELYEK.lent;
    const nev = svg('text', { x: h.x, y: h.y, class: 'hsz-eszkoz__nev', 'text-anchor': h.igazit });
    const tipus = svg('text', { x: h.x, y: h.y + h.d, class: 'hsz-eszkoz__tipus', 'text-anchor': h.igazit }, mt ? 'RB5009 jellegű router' : eszkoz.gyarto === 'juniper' ? 'SRX300 jellegű router' : 'ISR 4331 jellegű router');
    g.append(nev, tipus);
    this.eszkozReteg.append(g);
    const portok = new Map();
    for (const p of eszkoz.portok) portok.set(p.nev, { x, y });
    return { g, felirat: nev, cim, portok, tipus: 'router', kozep: { x, y } };
  }

  /** @private – szöveg a rajzon (pl. egy link hálózatcíme); több sor: \n */
  felirat({ x, y, szoveg, igazit = 'middle', halvany = false }) {
    const t = svg('text', { x, y, class: `hsz-terkep-felirat${halvany ? ' hsz-terkep-felirat--halvany' : ''}`, 'text-anchor': igazit });
    String(szoveg).split('\n').forEach((sor, i) => t.append(svg('tspan', { x, dy: i ? 13 : 0 }, sor)));
    this.kabelReteg.append(t);
  }

  /** @private – egy kábel útvonala és portcímkéi */
  kabelRajz(k) {
    const ra = this.rajzok.get(k.a.eszkoz);
    const rb = this.rajzok.get(k.b.eszkoz);
    const pa = ra.portok.get(k.a.port.nev);
    const pb = rb.portok.get(k.b.port.nev);
    let d;
    const cimkek = [];
    if (ra.tipus === 'router' || rb.tipus === 'router') {
      // Routernél egyenes vonal a középpontok (PC-nél a gép teteje) között, a portnevek a végek közelében.
      d = `M ${pa.x} ${pa.y} L ${pb.x} ${pb.y}`;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const hossz = Math.hypot(dx, dy) || 1;
      const ux = dx / hossz;
      const uy = dy / hossz;
      const cimke = (vege, r, p, tav) => {
        const elojel = vege === 'a' ? 1 : -1;
        const bx = p.x + ux * tav * elojel;
        const by = p.y + uy * tav * elojel;
        // A vonalra merőlegesen kicsit eltolva, hogy ne takarja a vonal (a két vég ellentétes oldalra,
        // így rövid kábelen sem takarják egymást).
        const szoveg = (vege === 'a' ? k.a : k.b).port.rovid;
        // Függőleges vonalnál oldalra kell tolni a szöveg felével, vízszintesnél elég kicsit fölé/alá.
        const tol = Math.abs(uy) * (szoveg.length * 3.4 + 5) + Math.abs(ux) * 9;
        const nx = -uy * tol * elojel;
        const ny = ux * tol * elojel;
        return { x: bx + nx, y: by + ny + 4, szoveg, igazit: 'middle' };
      };
      const tav = (r) => (r.tipus === 'router' ? 62 : 14);
      cimkek.push(cimke('a', ra, pa, tav(ra)));
      cimkek.push(cimke('b', rb, pb, tav(rb)));
    } else if (ra.tipus === 'switch' && rb.tipus === 'switch') {
      if (ra === rb) {
        // Egy switch két portja összekötve (pl. egy „patch-kábel”): kis hurok a switch alatt.
        const lent = ra.also + 34;
        d = `M ${pa.x} ${pa.y} L ${pa.x} ${lent} L ${pb.x} ${lent} L ${pb.x} ${pb.y}`;
        cimkek.push({ x: pa.x - 4, y: ra.also + 14, szoveg: k.a.port.rovid, igazit: 'end' });
        cimkek.push({ x: pb.x + 4, y: ra.also + 14, szoveg: k.b.port.rovid, igazit: 'start' });
      } else {
        // Két switch: a portokból felfelé, és felül át. A hosszabb (más switchek fölött átívelő) kábel magasabban megy,
        // hogy ne fusson egybe a szomszédos switchek közötti kábelekkel.
        const fesztav = Math.abs(pa.x - pb.x);
        // Ha több kábel köti össze ugyanazt a két switchet (EtherChannel), mindegyik egy kicsit magasabban fut.
        const parhuzamos = this.halozat.kabelek.filter((c) => (c.a.eszkoz === k.a.eszkoz && c.b.eszkoz === k.b.eszkoz) || (c.a.eszkoz === k.b.eszkoz && c.b.eszkoz === k.a.eszkoz));
        const fent = Math.min(ra.felso, rb.felso) - 30 - Math.floor(fesztav / 360) * 26 - parhuzamos.indexOf(k) * 9;
        d = `M ${pa.x} ${pa.y} L ${pa.x} ${fent} L ${pb.x} ${fent} L ${pb.x} ${pb.y}`;
        cimkek.push({ x: pa.x + 5, y: ra.felso - 5, szoveg: k.a.port.rovid, igazit: 'start' });
        cimkek.push({ x: pb.x - 5, y: rb.felso - 5, szoveg: k.b.port.rovid, igazit: 'end' });
      }
    } else {
      // Switch és PC: a portból lefelé, ívben a PC tetejéig.
      const [sw, swp, swk, pcp] = ra.tipus === 'switch' ? [ra, pa, k.a, pb] : [rb, pb, k.b, pa];
      const ki = sw.also + 10;
      const forditott = sw !== ra;
      // Az útvonal az „a” végtől a „b” végig tart (az animáció iránya ezen múlik).
      d = forditott
        ? `M ${pcp.x} ${pcp.y} C ${pcp.x} ${pcp.y - 80} ${swp.x} ${ki + 70} ${swp.x} ${ki} L ${swp.x} ${swp.y}`
        : `M ${swp.x} ${swp.y} L ${swp.x} ${ki} C ${swp.x} ${ki + 70} ${pcp.x} ${pcp.y - 80} ${pcp.x} ${pcp.y}`;
      const balra = pcp.x < swp.x;
      cimkek.push({ x: swp.x + (balra ? -5 : 5), y: sw.also + 14, szoveg: swk.port.rovid, igazit: balra ? 'end' : 'start' });
      cimkek.push({ x: pcp.x + 5, y: pcp.y - 6, szoveg: 'Fa0', igazit: 'start' });
    }
    const ut = svg('path', { d, class: `hsz-kabel${k.soros ? ' hsz-kabel--soros' : ''}` });
    this.kabelReteg.append(ut);
    for (const c of cimkek) {
      this.kabelReteg.append(svg('text', { x: c.x, y: c.y, class: 'hsz-kabel__cimke', 'text-anchor': c.igazit }, c.szoveg));
    }
    return { k, ut };
  }

  /** Kijelöli az éppen kezelt eszközt. */
  kijelol(eszkoz) {
    for (const [e, r] of this.rajzok) r.g.classList.toggle('hsz-eszkoz--kijelolt', e === eszkoz);
  }

  /** Újrarajzolja a változó részeket (nevek, IP-címek, LED-ek, kábelek állapota). */
  frissit() {
    for (const [eszkoz, r] of this.rajzok) {
      r.felirat.textContent = eszkoz.hostname;
      if (r.tipus === 'pc') {
        // Csak IPv6-os gépnél (pl. ospf-2) az IPv6-cím látszik a gép alatt.
        const cim = eszkoz.ip || (eszkoz.ipv6 ? eszkoz.ipv6 : '');
        r.ipFelirat.textContent = cim || 'nincs IP-cím';
        r.ipFelirat.classList.toggle('hsz-eszkoz__ip--nincs', !cim);
        const p = r.portok.get(eszkoz.portok[0].nev);
        p.led.classList.toggle('hsz-led--be', eszkoz.portok[0].fent);
        p.cim.textContent = `${eszkoz.hostname} – ${eszkoz.ip || (eszkoz.ipv6 ? 'nincs IPv4-cím' : 'nincs IP-cím')}${eszkoz.maszk ? ' / ' + eszkoz.maszk : ''}`
          + (eszkoz.ipv6 ? `, ${eszkoz.ipv6.toLowerCase()}/${eszkoz.ipv6Hossz || 64}` : '');
        continue;
      }
      if (r.tipus === 'router') {
        const sorok = eszkoz.portok.filter((p) => p.ip || p.ipv6.length).map((p) => {
          const allapot = p.leallitva ? 'shutdown' : p.fent || p.tipus === 'Loopback' ? 'működik' : 'nincs link';
          return `${p.rovid}: ${[p.ip, ...p.ipv6.map((c) => `${c.cim}/${c.hossz}`)].filter(Boolean).join(', ')} (${allapot})`;
        });
        r.cim.textContent = [`${eszkoz.hostname} – router`, ...sorok].join('\n');
        continue;
      }
      for (const p of eszkoz.portok) {
        const pe = r.portok.get(p.nev);
        if (!pe) continue; // logikai port
        pe.pg.classList.toggle('hsz-port--lekapcsolva', p.leallitva);
        const stp = stpPortOsszegzes(eszkoz, p);
        // Feszítőfa: a blokkoló port LED-je borostyánszínű (mint a valódi switcheken), a részben blokkolóé halványabb.
        pe.led.classList.toggle('hsz-led--be', p.fent && !(stp && (stp.allapot === 'blk' || stp.allapot === 'resz' || stp.allapot === 'lrn')));
        pe.led.classList.toggle('hsz-led--stp', !!stp && stp.allapot === 'blk');
        pe.led.classList.toggle('hsz-led--stp-resz', !!stp && (stp.allapot === 'resz' || stp.allapot === 'lrn'));
        const stpSzoveg = stp ? ` – ${stp.szoveg}` : '';
        if (eszkoz.gyarto === 'mikrotik') {
          pe.cim.textContent = mtPortLeiras(eszkoz, p) + stpSzoveg;
          continue;
        }
        if (eszkoz.gyarto === 'juniper') {
          const jn = p.errdisabled ? 'letiltva (BPDU-védelem)' : p.leallitva ? 'letiltva (disable)' : !p.fent ? 'nincs kábel'
            : p.csatorna ? `működik, az ${p.csatorna.po} köteg tagja` : p.routed ? `működik, routolt${p.ip ? ` (${p.ip})` : ''}`
              : p.mod === 'trunk' ? 'működik, trunk' : `működik, VLAN ${p.accessVlan}`;
          pe.cim.textContent = `${p.nev} – ${jn}${p.routed ? '' : ` (mód: ${p.mod})`}${stpSzoveg}`;
          continue;
        }
        let allapot;
        if (p.leallitva) allapot = 'lekapcsolva (shutdown)';
        else if (p.fent) allapot = uzemmod(eszkoz, p) === 'trunk' ? 'működik, trunk' : `működik, VLAN ${p.accessVlan}`;
        else allapot = 'nincs kábel';
        pe.cim.textContent = `${p.nev} – ${allapot} (mód: ${MOD_SZOVEG[p.mod]})${stpSzoveg}`;
      }
    }
    for (const kr of this.kabelek) {
      const { a, b } = kr.k;
      const fent = a.port.fent && b.port.fent;
      const trunk = fent && a.eszkoz.tipus === 'switch' && uzemmod(a.eszkoz, a.port) === 'trunk';
      kr.ut.classList.toggle('hsz-kabel--le', !fent);
      kr.ut.classList.toggle('hsz-kabel--trunk', trunk);
    }
  }

  // -------------------------------------------------------------------------
  // Animáció
  // -------------------------------------------------------------------------

  /** @private */
  esemeny(e) {
    if (e.tipus === 'keret') this.csomag(e);
    else if (e.tipus === 'eldobva') this.eldobva(e);
    else if (e.tipus === 'nat') this.forditva(e);
    else if (e.tipus === 'allapot') this.frissit();
  }

  /** @private – egy keret elindul egy kábelen */
  csomag(e) {
    const kr = this.kabelek.find((x) => x.k === this.halozat.kabelVege(e.honnan.eszkoz, e.honnan.port));
    if (!kr || typeof kr.ut.getTotalLength !== 'function') return;
    const elore = kr.k.a.eszkoz === e.honnan.eszkoz && kr.k.a.port === e.honnan.port;
    const fajta = csomagFajta(e.keret);
    // A protokoll jelmagyarázata az első csomagjánál jelenik meg (RIP-es feladatban nem kell az OSPF, és fordítva).
    if (['rip', 'ospf', 'eigrp', 'bgp', 'fhrp', 'stp', 'tcp', 'udp', 'dhcp', 'ntp', 'syslog', 'snmp'].includes(fajta)) {
      const jel = this.doboz.querySelector(`.hsz-jelmagyarazat [data-fajta="${fajta}"]`);
      if (jel && jel.hidden) jel.hidden = false;
    }
    const g = svg('g', { class: `hsz-csomag hsz-csomag--${fajta}` });
    g.append(svg('circle', { r: 7 }));
    if (e.keret.vlan !== undefined) {
      const c = svg('g', { class: 'hsz-csomag__cimke', transform: 'translate(0 -16)' });
      c.append(svg('rect', { x: -13, y: -8, width: 26, height: 15, rx: 4 }));
      c.append(svg('text', { x: 0, y: 4, class: 'hsz-kozep' }, String(e.keret.vlan)));
      g.append(c);
    }
    const dh = fajta === 'dhcp' && e.keret.adat.udp.dhcp;
    if (dh) {
      const c = svg('g', { class: 'hsz-csomag__cimke', transform: 'translate(0 16)' });
      c.append(svg('rect', { x: -30, y: -8, width: 60, height: 15, rx: 4 }));
      c.append(svg('text', { x: 0, y: 4, class: 'hsz-kozep' }, dh.tipus === 'ack' || dh.tipus === 'nak' ? dh.tipus.toUpperCase() : dh.tipus[0].toUpperCase() + dh.tipus.slice(1)));
      g.append(c);
    }
    g.append(svg('title', {}, csomagLeiras(e.keret)));
    this.animReteg.append(g);
    // A szimulált idő lassítható (sebesség < 1): ennyivel tovább tart az út valós időben.
    const sebesseg = this.beallitasok.sebesseg ? this.beallitasok.sebesseg() : 1;
    const m = { g, ut: kr.ut, hossz: kr.ut.getTotalLength(), elore, kezd: performance.now(), ido: Math.max(1, e.idotartam / sebesseg) };
    this.mozgok.push(m);
    this.helyez(m, 0);
    // Ha a lap nem látszik (nincs animációs képkocka), akkor is tűnjön el.
    setTimeout(() => this.torolMozgo(m), m.ido + 100);
    if (!this.animFut) {
      this.animFut = true;
      requestAnimationFrame((t) => this.kepkocka(t));
    }
  }

  /** @private */
  helyez(m, arany) {
    const hol = m.elore ? arany * m.hossz : (1 - arany) * m.hossz;
    const p = m.ut.getPointAtLength(hol);
    m.g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
  }

  /** @private */
  torolMozgo(m) {
    m.g.remove();
    this.mozgok = this.mozgok.filter((x) => x !== m);
  }

  /** @private */
  kepkocka(most) {
    for (const m of this.mozgok.slice()) {
      const arany = (most - m.kezd) / m.ido;
      if (arany >= 1) this.torolMozgo(m);
      else this.helyez(m, Math.max(0, arany));
    }
    if (this.mozgok.length) requestAnimationFrame((t) => this.kepkocka(t));
    else this.animFut = false;
  }

  /** @private – ⇄ jel ott, ahol a router átírta a csomag címét (NAT); rámutatva látszik, mit mire */
  forditva(e) {
    const r = this.rajzok.get(e.eszkoz);
    const p = r && r.portok.get(e.port.szulo || e.port.nev);
    if (!p) return;
    const g = svg('g', { class: 'hsz-nat', transform: `translate(${p.x} ${p.y - 10})` });
    g.append(svg('circle', { r: 10 }));
    g.append(svg('text', { x: 0, y: 5, class: 'hsz-kozep' }, '⇄'));
    g.append(svg('text', { x: 14, y: 4, class: 'hsz-nat__szoveg' }, e.szoveg));
    g.append(svg('title', {}, e.szoveg));
    this.animReteg.append(g);
    setTimeout(() => g.remove(), 2500);
  }

  /** @private – ✕ jel ott, ahol egy keret elakadt */
  eldobva(e) {
    const r = this.rajzok.get(e.eszkoz);
    const p = r && r.portok.get(e.port.szulo || e.port.nev);
    if (!p) return;
    const g = svg('g', { class: 'hsz-eldobva', transform: `translate(${p.x} ${p.y + (r.tipus === 'switch' ? 0 : -10)})` });
    g.append(svg('circle', { r: 10 }));
    g.append(svg('text', { x: 0, y: 5, class: 'hsz-kozep' }, '✕'));
    g.append(svg('title', {}, e.ok));
    this.animReteg.append(g);
    setTimeout(() => g.remove(), 2500);
  }
}

/** NTP, syslog vagy SNMP csomag? */
function felugyeletFajta(u) {
  return u.ntp ? 'ntp' : u.syslog ? 'syslog' : u.snmp || u.snmpValasz || u.snmptrap ? 'snmp' : null;
}

function felugyeletLeiras(a) {
  const u = a.udp;
  const hova = `${a.forrasIp} → ${a.celIp}`;
  if (u.ntp) return u.ntp.mod === 'keres' ? `NTP-kérés (UDP 123): ${hova}, mennyi a pontos idő?` : `NTP-válasz: ${hova}, stratum ${u.ntp.stratum}`;
  if (u.syslog) return `Syslog (UDP 514): ${hova}, súlyosság ${u.syslog.szint}`;
  if (u.snmptrap) return `SNMP-trap (UDP 162): ${hova}, ${u.snmptrap.fajta} ${u.snmptrap.port}`;
  if (u.snmpValasz) return `SNMP-válasz: ${hova}`;
  return `SNMP-lekérdezés (UDP 161, v${u.snmp.verzio}): ${hova}`;
}

/** A csomag színe a rajzon: arp (ARP és IPv6 ND), rip (RIP, RIPng), ospf, eigrp, vtp, icmp (minden más). */
function csomagFajta(k) {
  if (k.tipus === 'arp' || k.tipus === 'vtp' || k.tipus === 'stp') return k.tipus;
  const a = k.adat || {};
  if (a.protokoll === 'udp' && a.udp && a.udp.dhcp) return 'dhcp';
  if (a.protokoll === 'udp' && a.udp && felugyeletFajta(a.udp)) return felugyeletFajta(a.udp);
  if (a.protokoll === 'udp') return a.udp && (a.udp.port === 520 || a.udp.port === 521) ? 'rip' : 'udp';
  if (a.protokoll === 'tcp') return 'tcp';
  if (a.protokoll === 'ospf') return 'ospf';
  if (a.protokoll === 'eigrp') return 'eigrp';
  if (a.protokoll === 'bgp') return 'bgp';
  if (a.protokoll === 'hsrp' || a.protokoll === 'vrrp' || a.protokoll === 'glbp') return 'fhrp';
  if (a.protokoll === 'icmpv6' && (a.icmp.tipus === 'ns' || a.icmp.tipus === 'na')) return 'arp';
  return 'icmp';
}

const ICMP_NEV = {
  'echo-keres': 'ping-kérés (echo request)',
  'echo-valasz': 'ping-válasz (echo reply)',
  'ido-lejart': 'ICMP „Time exceeded” – lejárt a TTL',
  elerhetetlen: 'ICMP „Destination unreachable” – nincs útvonal, vagy tiltja egy szűrő',
};

const OSPF_NEV = {
  hello: 'Hello', dbd: 'DBD (adatbázis-leírás)', lsr: 'LSR (LSA-kérés)', lsu: 'LSU (LSA-k küldése)', ack: 'LSAck (nyugtázás)',
};

/** Egy OSPF-csomag leírása. */
const FHRP_NEV = { hsrp: 'HSRP', vrrp: 'VRRP', glbp: 'GLBP' };
const FHRP_ALLAPOT = { active: 'Active', standby: 'Standby', speak: 'Speak', listen: 'Listen', init: 'Init', master: 'Master', backup: 'Backup' };

function fhrpLeiras(a) {
  const u = a.fhrp;
  const nev = FHRP_NEV[u.proto] || u.proto;
  const fej = u.proto === 'vrrp' ? 'hirdetés (advertisement)' : 'hello';
  if (u.leall) return `${nev} ${u.szam}. csoport: lemondás (prioritás 0)`;
  return `${nev} ${u.szam}. csoport ${fej}: ${FHRP_ALLAPOT[u.allapot] || u.allapot}, prioritás ${u.prio}, virtuális cím ${u.vip || '–'}`;
}

function ospfLeiras(a) {
  const o = a.ospf;
  const v = a.forrasIp ? 'OSPF' : 'OSPFv3';
  const ut = `${a.forrasIp || a.forras} → ${a.celIp || a.cel}`;
  if (o.tipus === 'hello') {
    return `${v} Hello (${o.rid}, area ${o.terulet}): ${ut}, Hello ${o.hello} / Dead ${o.dead} mp, látott szomszédok: ${o.szomszedok.join(', ') || 'még senki'}`;
  }
  if (o.tipus === 'dbd') return `${v} ${OSPF_NEV.dbd} (${o.rid}): ${ut}, ${o.init ? 'kezdés (ki a master?)' : `${o.fejlecek.length} LSA fejléce`}, MTU ${o.mtu}`;
  if (o.tipus === 'lsr') return `${v} ${OSPF_NEV.lsr} (${o.rid}): ${ut}, ${o.kulcsok.length} LSA-t kér`;
  if (o.tipus === 'lsu') return `${v} ${OSPF_NEV.lsu} (${o.rid}): ${ut}, ${o.lsak.length} LSA`;
  return `${v} ${OSPF_NEV[o.tipus] || o.tipus} (${o.rid}): ${ut}`;
}

const EIGRP_NEV = {
  hello: 'Hello', update: 'Update (útvonalak)', query: 'Query (kérdés: tudja valaki az utat?)',
  reply: 'Reply (válasz a kérdésre)', ack: 'Ack (nyugta)',
};

/** Egy EIGRP-csomag leírása. */
function eigrpLeiras(a) {
  const e = a.eigrp;
  const ut = `${a.forrasIp || a.forras} → ${a.celIp || a.cel}`;
  const v = a.forrasIp ? 'EIGRP' : 'EIGRP IPv6';
  const fej = `${v} ${EIGRP_NEV[e.tipus] || e.tipus} (AS ${e.as}, ${e.rid}): ${ut}`;
  if (e.tipus === 'hello') return `${fej}, Hold ${e.hold} mp, K-értékek ${e.k.join('/')}`;
  if (!e.bejegyzesek) return fej;
  const cim = (b) => (a.forrasIp ? `${ipSzoveg(b.halozat)}/${b.hossz}` : `${ipv6Szoveg(b.halozat)}/${b.hossz}`);
  const lista = e.bejegyzesek.slice(0, 5)
    .map((b) => `${cim(b)}${b.torles ? ' (elérhetetlen)' : ` (BW ${b.savszel}, DLY ${b.keses})`}`)
    .join(', ');
  return `${fej}, ${e.bejegyzesek.length} hálózat: ${lista}${e.bejegyzesek.length > 5 ? ' …' : ''}`;
}

const BGP_NEV = { open: 'OPEN', keepalive: 'KEEPALIVE', update: 'UPDATE', notification: 'NOTIFICATION' };

/** Egy BGP-üzenet leírása. */
function bgpLeiras(a) {
  const b = a.bgp;
  const fej = `BGP ${BGP_NEV[b.tipus] || b.tipus} (AS ${b.as}, router ID ${b.rid}): ${a.forrasIp} → ${a.celIp}`;
  if (b.tipus === 'open') return `${fej}, Hold ${b.hold} mp${b.valasz ? ' – válasz a kapcsolódásra' : ' – kapcsolódás'}`;
  if (b.tipus === 'notification') return `${fej}, hiba ${b.kod}${b.szoveg ? ` (${b.szoveg})` : ''} – a kapcsolat bomlik`;
  if (b.tipus === 'update') {
    const uj = (b.uj || []).slice(0, 4).map((u) => `${ipSzoveg(u.halozat)}/${u.hossz} (AS_PATH ${u.asPath.join(' ')}, NEXT_HOP ${u.kovetkezo})`);
    const vissza = (b.visszavont || []).map((v) => `${ipSzoveg(v.halozat)}/${v.hossz}`);
    return `${fej}${uj.length ? `, új: ${uj.join(', ')}${b.uj.length > 4 ? ' …' : ''}` : ''}${vissza.length ? `, visszavonva: ${vissza.join(', ')}` : ''}`;
  }
  return `${fej} – „élek még”`;
}

/** Egy DHCP-üzenet leírása (a DORA négy lépése). */
function dhcpLeiras(a) {
  const m = a.udp.dhcp;
  const relay = m.giaddr ? `, relay (giaddr): ${m.giaddr}` : '';
  const hova = `${a.forrasIp} → ${a.celIp}`;
  if (m.tipus === 'discover') return `DHCP Discover: ${hova} – „Van itt DHCP-szerver?”${relay}`;
  if (m.tipus === 'offer') return `DHCP Offer: ${hova} – ajánlott cím: ${m.yiaddr}${relay}`;
  if (m.tipus === 'request') return `DHCP Request: ${hova} – „Kérem a(z) ${m.keresett} címet”${relay}`;
  if (m.tipus === 'ack') return `DHCP ACK: ${hova} – a(z) ${m.yiaddr} cím a tiéd${relay}`;
  return `DHCP NAK: ${hova} – elutasítva${relay}`;
}

/** A csomag rövid leírása (a pötty buboréka). */
function csomagLeiras(k) {
  const a = k.adat || {};
  if (a.protokoll === 'ospf') return ospfLeiras(a);
  if (a.protokoll === 'eigrp') return eigrpLeiras(a);
  if (a.protokoll === 'bgp') return bgpLeiras(a);
  if (a.fhrp) return fhrpLeiras(a);
  if (k.tipus === 'ipv4' && a.protokoll === 'tcp') {
    const j = a.tcp.jelzok || '';
    const nev = { S: 'SYN (kapcsolódás kérése)', SA: 'SYN-ACK (rendben, kapcsolódhatsz)', A: 'ACK', RA: 'RST (elutasítva / bontás)', R: 'RST (bontás)',
      FA: 'FIN-ACK (bontás)' }[j] || j;
    return `TCP ${nev}: ${a.forrasIp}:${a.tcp.forrasPort} → ${a.celIp}:${a.tcp.celPort}`;
  }
  if (k.tipus === 'ipv4' && a.protokoll === 'udp' && a.udp.dhcp) return dhcpLeiras(a);
  if (k.tipus === 'ipv4' && a.protokoll === 'udp' && a.udp.netflow) return `NetFlow v${a.udp.netflow.verzio} (folyamstatisztika) ${a.forrasIp} → ${a.celIp}`;
  if (k.tipus === 'ipv4' && a.protokoll === 'udp' && felugyeletFajta(a.udp)) return felugyeletLeiras(a);
  if (k.tipus === 'ipv4' && a.protokoll === 'udp' && a.udp.dns) {
    const d = a.udp.dns;
    if (d.kerdes) return `DNS-kérdés (UDP 53): ${a.forrasIp} → ${a.celIp}, mi a(z) ${d.kerdes} címe?`;
    return `DNS-válasz: ${a.forrasIp} → ${a.celIp}, ${d.nev} = ${d.cim || '(nincs ilyen név)'}`;
  }
  if (k.tipus === 'ipv4' && a.protokoll === 'udp' && !a.udp.adat) return `UDP ${a.forrasIp}:${a.udp.forrasPort} → ${a.celIp}:${a.udp.port}`;
  if (k.tipus === 'ipv4' && a.protokoll === 'udp') {
    const r = a.udp.adat;
    if (r.parancs === 'keres') return `RIP-kérés: ${a.forrasIp} → ${a.celIp} (küldjétek el a táblátokat!)`;
    return `RIPv${r.verzio}-frissítés: ${a.forrasIp} → ${a.celIp}, ${r.bejegyzesek.length} útvonal: `
      + r.bejegyzesek.slice(0, 6).map((e) => `${e.halozat}${e.maszk ? '' : ''} (${e.metrika})`).join(', ') + (r.bejegyzesek.length > 6 ? ' …' : '');
  }
  if (k.tipus === 'ipv6') {
    if (a.protokoll === 'udp') {
      const r = a.udp.adat;
      if (r.parancs === 'keres') return `RIPng-kérés: ${a.forras} → ${a.cel}`;
      return `RIPng-frissítés: ${a.forras} → ${a.cel}, ${r.bejegyzesek.length} útvonal: `
        + r.bejegyzesek.slice(0, 5).map((e) => `${e.prefix}/${e.hossz} (${e.metrika})`).join(', ') + (r.bejegyzesek.length > 5 ? ' …' : '');
    }
    if (a.icmp && a.icmp.tipus === 'ns') return `IPv6 szomszédkérdés (NS): kié a(z) ${a.icmp.cel}? Kérdezi: ${a.forras}`;
    if (a.icmp && a.icmp.tipus === 'na') return `IPv6 szomszédhirdetés (NA): a(z) ${a.icmp.cel} az enyém`;
    if (a.icmp) return `${ICMP_NEV[a.icmp.tipus] || 'ICMPv6'} (IPv6): ${a.forras} → ${a.cel}, hop limit ${a.hop}`;
  }
  if (k.tipus === 'ipv4' && a.icmp && a.icmp.tipus !== 'echo-keres' && a.icmp.tipus !== 'echo-valasz') {
    return `${ICMP_NEV[a.icmp.tipus]}: ${a.forrasIp} → ${a.celIp}`;
  }
  if (k.tipus === 'stp') {
    const r = (k.peldanyok || [])[0];
    const mod = { stp: 'STP', rstp: 'RSTP', mstp: 'MSTP', mst: 'MSTP', pvst: 'PVST+', 'rapid-pvst': 'Rapid PVST+' }[k.mod] || 'STP';
    const gy = r && r.root ? ` – gyökér: ${r.root.mac}, költség ${r.cost}` : '';
    return `${mod}-BPDU (${k.kuldo}), ${k.peldanyok ? k.peldanyok.length : 0} példány${gy}`;
  }
  if (k.tipus === 'vtp') {
    const a = k.adat;
    return `VTP-${a.keres ? 'kérés és hirdetés' : 'hirdetés'} (${a.kuldo}): tartomány ${a.tartomany}, revízió ${a.revizio}, `
      + `VLAN-ok: ${Object.keys(a.vlanok).join(', ') || '–'}`;
  }
  const cimke = k.vlan !== undefined ? ` – 802.1Q-címke: VLAN ${k.vlan}` : '';
  if (k.tipus === 'arp') {
    const a = k.adat;
    if (a.muvelet === 'keres') return `ARP-kérdés (szórás): kié a(z) ${a.celIp}? Kérdezi: ${a.kuldoIp}${cimke}`;
    return `ARP-válasz: a(z) ${a.kuldoIp} az enyém${cimke}`;
  }
  if (k.adat && k.adat.protokoll === 'icmp') {
    const fajta = k.adat.icmp.tipus === 'echo-keres' ? 'ping-kérés (echo request)' : 'ping-válasz (echo reply)';
    return `${fajta}: ${k.adat.forrasIp} → ${k.adat.celIp}, TTL ${k.adat.ttl}${cimke}`;
  }
  return `keret${cimke}`;
}
