/**
 * PC-ablak: a gép IP-beállításai (IP-cím, maszk, alapértelmezett átjáró; IPv6-os feladatban
 * az IPv6-cím és -átjáró is) és a parancssora (ping, tracert, ipconfig, arp -a …).
 * A beállítás a „Mentés” gombra vagy Enterre lép életbe.
 */

import { elfogasSzoveg } from '../cli/pc-megfigyeles.js';
import { gyujtoFolyamok } from '../mag/netflow.js';
import { pcDhcpKer, dhcpMegszakit } from '../mag/dhcp.js';
import { Terminal } from './terminal.js';
import { PcMunkamenet } from '../cli/pc-munkamenet.js';
import { SULYOSSAGOK } from '../mag/felugyelet.js';
import { gepcimHiba, ervenyesIp, egyHalozat, ipSzoveg } from '../mag/ip.js';
import { ipBeallit, gratuitousArp } from '../mag/vegpont.js';
import { ipv6Elemez, ipv6Normal, linkLocalE, csoportcimE } from '../mag/ipv6.js';

function elem(tag, osztaly, szoveg) {
  const e = document.createElement(tag);
  if (osztaly) e.className = osztaly;
  if (szoveg !== undefined) e.textContent = szoveg;
  return e;
}

/** „/24” vagy „24” → „255.255.255.0” (kényelmi rövidítés), egyébként változatlan. */
function maszkAlak(szoveg) {
  const m = /^\/?(\d{1,2})$/.exec(szoveg.trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 32) return szoveg.trim();
  const n = Number(m[1]);
  return ipSzoveg(n === 32 ? 0xffffffff : (~((1 << (32 - n)) - 1)) >>> 0);
}

export class PcAblak {
  /**
   * @param {HTMLElement} szulo
   * @param {{eszkoz: Object, halozat: Object, valtozott?: () => void, parancsUtan?: (sor: string) => void,
   *          ipv6?: boolean, atjaroKell?: boolean}} p
   *   ipv6: legyenek-e IPv6-mezők; atjaroKell: a feladatban kell-e átjáró (a mező mintaszövegéhez)
   */
  constructor(szulo, { eszkoz, halozat, valtozott = () => {}, parancsUtan, ipv6 = false, atjaroKell = false, dhcp = false }) {
    this.pc = eszkoz;
    this.valtozott = valtozott;
    this.doboz = elem('section', 'hsz-pc-ablak');
    this.doboz.setAttribute('aria-label', `${eszkoz.hostname} – IP-beállítások és parancssor`);

    const urlap = elem('form', 'hsz-pc-urlap');
    this.urlap = urlap;
    urlap.noValidate = true;
    const cim = elem('h3', 'hsz-pc-urlap__cim', 'IP-beállítások');
    urlap.append(cim);
    this.mezok = {
      ip: this.mezo(urlap, 'IP-cím', 'pl. 192.168.10.11'),
      maszk: this.mezo(urlap, 'Alhálózati maszk', 'pl. 255.255.255.0'),
      atjaro: this.mezo(urlap, 'Alapértelmezett átjáró', atjaroKell ? 'a router címe' : 'most nem kell'),
    };
    if (ipv6) {
      this.mezok.ipv6 = this.mezo(urlap, 'IPv6-cím / előtag', 'pl. 2001:DB8:1::10/64');
      this.mezok.ipv6Atjaro = this.mezo(urlap, 'IPv6-átjáró', 'pl. FE80::1');
      this.mezok.ipv6.inputMode = 'text';
      this.mezok.ipv6Atjaro.inputMode = 'text';
    }
    const sor = elem('div', 'hsz-pc-urlap__gombsor');
    const mentes = elem('button', 'hsz-gomb', 'Mentés');
    mentes.type = 'submit';
    this.uzenet = elem('span', 'hsz-pc-urlap__uzenet');
    this.uzenet.setAttribute('role', 'status');
    sor.append(mentes);
    if (dhcp) {
      const gomb = elem('button', 'hsz-gomb', 'Cím kérése DHCP-vel');
      gomb.type = 'button';
      gomb.addEventListener('click', () => this.dhcpKer());
      sor.append(gomb);
    }
    sor.append(this.uzenet);
    urlap.append(sor);
    urlap.addEventListener('submit', (e) => {
      e.preventDefault();
      this.ment();
    });

    this.terminalHely = elem('div', 'hsz-pc-ablak__terminal');
    this.doboz.append(urlap, this.terminalHely);
    // Megfigyelő szerver (syslog / trap szolgáltatás): élő naplóablak.
    if ((eszkoz.szolgaltatasok || []).some((s) => s.proto === 'udp' && (s.port === 514 || s.port === 162))) this.naploAblak(halozat);
    if (eszkoz.elfogo) {
      this.listaAblak(halozat, 'Elfogott keretek (mint a Wiresharkban)', 'Még egy keret sem érkezett.',
        () => (this.pc.elfogott || []).slice(-60).map((e) => ({ o: e.tukor ? 'figy' : 'info', s: elfogasSzoveg(e) })));
    }
    if ((eszkoz.szolgaltatasok || []).some((s) => s.nev === 'NetFlow')) {
      this.listaAblak(halozat, 'NetFlow-gyűjtő: a legnagyobb forgalmú folyamok', 'Még nem érkezett folyamadat.',
        () => gyujtoFolyamok(this.pc).slice(0, 40).map((f) => ({ o: 'info', s: `${f.gep} v${f.verzio} · ${f.forras} → ${f.cel}${f.cport ? ':' + f.cport : ''} ${String(f.proto).toUpperCase()} · ${f.db} csomag, ${f.bajt} bájt` })));
    }
    szulo.append(this.doboz);

    this.munkamenet = new PcMunkamenet({ eszkoz, halozat });
    this.terminal = new Terminal(this.terminalHely, this.munkamenet, { parancsUtan });
    this.terminal.cim(`${eszkoz.hostname} – parancssor`);
    // DHCP-s gépen a mezők maguktól frissülnek, amikor megjön a cím.
    halozat.figyel((e) => {
      if (e.tipus === 'allapot' && this.pc.dhcpKliens && !this.doboz.hidden) this.betolt();
    });
    this.betolt();
  }

  /** @private – a beérkezett syslog-üzenetek és trapek */
  naploAblak(halozat) {
    const doboz = elem('div', 'hsz-naplo');
    doboz.append(elem('h3', 'hsz-pc-urlap__cim', 'Beérkezett naplóüzenetek és trapek'));
    const lista = elem('ol', 'hsz-naplo__lista');
    doboz.append(lista);
    this.doboz.append(doboz);
    let db = -1;
    const frissit = () => {
      const sorok = [
        ...(this.pc.syslogNaplo || []).map((e) => ({ o: e.szint <= 3 ? 'hiba' : e.szint === 4 ? 'figy' : 'info', s: `${e.kuldo} · ${SULYOSSAGOK[e.szint]} · ${e.szoveg}` })),
        ...(this.pc.trapek || []).map((t) => ({ o: t.fajta === 'linkDown' ? 'hiba' : 'info', s: `${t.kuldo} · trap v${t.verzio} · ${t.fajta}: ${t.gep} ${t.port}` })),
      ];
      if (sorok.length === db) return;
      db = sorok.length;
      lista.replaceChildren(...(db ? sorok.map((x) => elem('li', `hsz-naplo__sor hsz-naplo__sor--${x.o}`, x.s)) : [elem('li', 'hsz-naplo__ures', 'Még semmi nem érkezett.')]));
      lista.scrollTop = lista.scrollHeight;
    };
    halozat.figyel((e) => { if (e.tipus === 'allapot') frissit(); });
    frissit();
  }

  /** @private – élő lista (elfogott keretek, NetFlow-folyamok) */
  listaAblak(halozat, cim, ures, adat) {
    const doboz = elem('div', 'hsz-naplo hsz-naplo--oszlopos');
    doboz.append(elem('h3', 'hsz-pc-urlap__cim', cim));
    const lista = elem('ol', 'hsz-naplo__lista');
    doboz.append(lista);
    this.doboz.append(doboz);
    let regi = null;
    const frissit = () => {
      const sorok = adat();
      const kulcs = JSON.stringify(sorok);
      if (kulcs === regi) return;
      regi = kulcs;
      lista.replaceChildren(...(sorok.length ? sorok.map((x) => elem('li', `hsz-naplo__sor hsz-naplo__sor--${x.o}`, x.s)) : [elem('li', 'hsz-naplo__ures', ures)]));
    };
    halozat.figyel((e) => { if (e.tipus === 'allapot') frissit(); });
    frissit();
  }

  /** @private */
  dhcpKer() {
    this.jelez('Címet kérek a DHCP-szervertől…');
    pcDhcpKer(this.munkamenet.halozat, this.pc, (ok) => {
      this.betolt();
      this.jelez(ok ? `Kapott cím: ${this.pc.ip}` : 'Nem válaszolt DHCP-szerver (169.254.x.x cím).', !ok);
      this.valtozott();
    });
    this.betolt();
    this.valtozott();
  }

  /** @private */
  mezo(urlap, felirat, pelda) {
    const l = elem('label', 'hsz-pc-urlap__mezo');
    const t = elem('span', '', felirat);
    const i = elem('input');
    Object.assign(i, { type: 'text', inputMode: 'decimal', autocomplete: 'off', spellcheck: false, placeholder: pelda });
    l.append(t, i);
    urlap.append(l);
    return i;
  }

  /** Az aktuális beállítás a mezőkbe. */
  betolt() {
    this.mezok.ip.value = this.pc.ip;
    this.mezok.maszk.value = this.pc.maszk;
    this.mezok.atjaro.value = this.pc.atjaro;
    if (this.mezok.ipv6) {
      this.mezok.ipv6.value = this.pc.ipv6 ? `${this.pc.ipv6}/${this.pc.ipv6Hossz || 64}` : '';
      this.mezok.ipv6Atjaro.value = this.pc.ipv6Atjaro || '';
    }
  }

  /** @private */
  jelez(szoveg, hiba, mezo) {
    this.uzenet.textContent = szoveg;
    this.uzenet.classList.toggle('hsz-pc-urlap__uzenet--hiba', !!hiba);
    for (const m of Object.values(this.mezok)) m.removeAttribute('aria-invalid');
    if (mezo) {
      mezo.setAttribute('aria-invalid', 'true');
      mezo.focus();
    }
  }

  /** @private – ellenőrzés és mentés */
  ment() {
    const ip = this.mezok.ip.value.trim();
    const maszk = maszkAlak(this.mezok.maszk.value);
    const atjaro = this.mezok.atjaro.value.trim();
    this.mezok.maszk.value = maszk;
    // Kézi mentés: a gép már nem DHCP-kliens.
    if (this.pc.dhcpKliens) {
      dhcpMegszakit(this.munkamenet.halozat, this.pc.portok[0]);
      this.pc.dhcpKliens = false;
      this.pc.dhcpBerlet = null;
    }

    // IPv6 (ha van ilyen mező): „cím/hossz” vagy csak cím (ekkor /64).
    const v6 = {};
    if (this.mezok.ipv6) {
      const szoveg = this.mezok.ipv6.value.trim();
      const gw = this.mezok.ipv6Atjaro.value.trim();
      if (szoveg === '') {
        v6.ipv6 = '';
      } else {
        const [cim, hossz = '64'] = szoveg.split('/');
        const c = ipv6Elemez(cim);
        const h = Number(hossz);
        if (!c || !/^\d{1,3}$/.test(hossz) || h < 1 || h > 128) return this.jelez('Érvénytelen IPv6-cím (pl. 2001:DB8:1::10/64).', true, this.mezok.ipv6);
        if (linkLocalE(c) || csoportcimE(c)) return this.jelez('Ide globális IPv6-cím kell (a link-local címet a gép magától kapja).', true, this.mezok.ipv6);
        v6.ipv6 = ipv6Normal(cim);
        v6.ipv6Hossz = h;
      }
      if (gw !== '' && !ipv6Elemez(gw)) return this.jelez('Érvénytelen IPv6-átjáró (pl. FE80::1).', true, this.mezok.ipv6Atjaro);
      v6.ipv6Atjaro = gw === '' ? '' : ipv6Normal(gw);
    }

    if (ip === '' && maszk === '' && atjaro === '') {
      ipBeallit(this.pc, { ip: '', maszk: '', atjaro: '', ...v6 });
      this.jelez(v6.ipv6 ? 'Mentve (IPv4-cím nélkül).' : 'A beállítás törölve.');
      return this.valtozott();
    }
    if (!ervenyesIp(ip)) return this.jelez('Érvénytelen IP-cím (négy 0–255 közötti szám, ponttal elválasztva).', true, this.mezok.ip);
    if (maszk === '') return this.jelez('Add meg az alhálózati maszkot is.', true, this.mezok.maszk);
    const hiba = gepcimHiba(ip, maszk);
    if (hiba) return this.jelez(hiba, true, /maszk/.test(hiba) ? this.mezok.maszk : this.mezok.ip);
    if (atjaro !== '' && !ervenyesIp(atjaro)) return this.jelez('Érvénytelen átjárócím.', true, this.mezok.atjaro);

    ipBeallit(this.pc, { ip, maszk, atjaro, ...v6 });
    gratuitousArp(this.munkamenet.halozat, this.pc);
    if (atjaro !== '' && !egyHalozat(ip, atjaro, maszk)) {
      this.jelez('Mentve – de figyelem: az átjáró nincs a gép hálózatában, így nem használható.');
    } else {
      this.jelez('Mentve.');
    }
    this.valtozott();
  }

  /** Megjelenítés / elrejtés. */
  mutat(lathato) {
    this.doboz.hidden = !lathato;
    if (lathato) this.betolt();
  }
}
