/**
 * Junos-szerű parancssor (operációs mód „>”, konfigurációs mód „#”).
 *
 * A konfigurációs utasítások egy sémafából jönnek (SEMA): ebből van a set/delete ellenőrzése, a ? súgó,
 * a Tab-kiegészítés és a rövidítés is. A súgószövegek saját megfogalmazások.
 */

import { alatta, commit, ellenorzes, rollback, alkalmaz, egyezik } from '../../modell/junos.js';
import { routerSema, ROUTER_EXEC, routerParancs } from './router.js';
import { macTabla, macTorolDinamikus } from '../../mag/kapcsolas.js';
import { macPontos, konfigSzoveg, setSorok, osszevetes, showVlans, showMacTabla, showInterfacesTerse } from './kimenetek.js';

/** Sémacsomópont: szo (kulcsszó) vagy nev (szabad érték, ellenőrzővel). levelErtek = az érték után vége. */
const K = (sugo, gyerekek = {}, egyeb = {}) => ({ sugo, gyerekek, ...egyeb });
const V = (nev, sugo, jo, gyerekek = {}, egyeb = {}) => ({ sugo, gyerekek, valtozo: { nev, jo }, ...egyeb });

const vlanId = (s) => /^\d+$/.test(s) && +s >= 1 && +s <= 4094;
const nevJo = (s) => /^[A-Za-z_][\w-]{0,63}$/.test(s);
const tagJo = (s) => nevJo(s) || vlanId(s);

function sema(sw) {
  if (sw.tipus === 'router') return routerSema(sw);
  const portJo = (s) => sw.portok.some((p) => p.nev === s);
  return K('', {
    system: K('Rendszerbeállítások', { 'host-name': K('Az eszköz neve', { '*': V('<name>', 'Gépnév', nevJo, {}, { vege: true }) }, { egyErtek: true }) }),
    vlans: K('VLAN-ok', {
      '*': V('<vlan-name>', 'A VLAN neve', nevJo, {
        'vlan-id': K('A VLAN száma (802.1Q)', { '*': V('<id>', '1–4094', vlanId, {}, { vege: true }) }, { egyErtek: true }),
      }),
    }),
    interfaces: K('Interfészek', {
      '*': V('<interface-name>', 'Port, pl. ge-0/0/0', portJo, {
        description: K('Leírás', { '*': V('<text>', 'Szöveg', (s) => s.length > 0, {}, { vege: true }) }, { egyErtek: true }),
        disable: K('A port lekapcsolása', {}, { vege: true }),
        'native-vlan-id': K('A trunk címke nélküli VLAN-ja', { '*': V('<id>', '1–4094', vlanId, {}, { vege: true }) }, { egyErtek: true }),
        unit: K('Logikai egység', {
          '*': V('<unit>', 'Egység száma (itt: 0)', (s) => s === '0', {
            family: K('Protokollcsalád', {
              'ethernet-switching': K('Kapcsolás (2. réteg)', {
                'interface-mode': K('A port üzemmódja', {
                  access: K('Egy VLAN, címke nélkül', {}, { vege: true }),
                  trunk: K('Több VLAN, címkével', {}, { vege: true }),
                }, { egyErtek: true }),
                vlan: K('VLAN-tagság', {
                  members: K('Mely VLAN(ok) tagja a port', { '*': V('<vlan>', 'VLAN neve, száma vagy all', tagJo, {}, { vege: true }) }, { lista: true }),
                }),
              }, { vege: true }),
            }),
          }),
        }),
      }),
    }),
  });
}

/** Egyértelmű rövidítés feloldása a lehetőségek közül. */
function felold(szo, lista) {
  if (lista.includes(szo)) return { szo };
  const illik = lista.filter((x) => x.startsWith(szo));
  if (illik.length === 1) return { szo: illik[0] };
  return { tobb: illik.length > 1 };
}

/**
 * A szavak végigjárása a sémán.
 * @returns {{ut: string[], cs: Object, egyErtek: ?number, lista: boolean}|{hiba: number}} hiba: a rossz szó indexe
 */
function bejar(sorok, sw, szavak, elozmeny = []) {
  let cs = sema(sw);
  const ut = [];
  let egyErtek = null;
  let lista = false;
  const mind = [...elozmeny, ...szavak];
  for (let i = 0; i < mind.length; i++) {
    const kulcsszavak = Object.keys(cs.gyerekek).filter((k) => k !== '*');
    const f = felold(mind[i], kulcsszavak);
    let kov;
    let szo;
    if (f.szo) {
      szo = f.szo;
      kov = cs.gyerekek[szo];
    } else if (cs.gyerekek['*'] && cs.gyerekek['*'].valtozo.jo(mind[i])) {
      kov = cs.gyerekek['*'];
      // egységes alak (pl. terület 1 → 0.0.0.1, ge-0/0/0 → ge-0/0/0.0)
      szo = kov.valtozo.alak ? kov.valtozo.alak(mind[i]) : mind[i];
    } else {
      return { hiba: i - elozmeny.length };
    }
    if (cs.egyErtek) egyErtek = ut.length;
    if (cs.lista) lista = true;
    ut.push(szo);
    cs = kov;
  }
  return { ut, cs, egyErtek, lista };
}

const EXEC = {
  show: K('Információ megjelenítése', {
    configuration: K('Az érvényes konfiguráció', {}, { vege: true }),
    vlans: K('VLAN-ok és portjaik', {}, { vege: true }),
    'ethernet-switching': K('Kapcsolási adatok', { table: K('MAC-cím-tábla', {}, { vege: true }) }),
    interfaces: K('Interfészek', { terse: K('Rövid összefoglaló', {}, { vege: true }) }),
  }),
  clear: K('Törlés', { 'ethernet-switching': K('Kapcsolási adatok', { table: K('A tanult MAC-címek törlése', {}, { vege: true }) }) }),
  configure: K('Belépés a konfigurációs módba', {}, { vege: true }),
  quit: K('Kilépés', {}, { vege: true }),
  exit: K('Kilépés', {}, { vege: true }),
};

const KONFIG_PARANCSOK = {
  set: 'Utasítás felvétele a jelölt konfigurációba',
  delete: 'Utasítás törlése',
  edit: 'Belépés a hierarchia egy szintjére',
  up: 'Egy szinttel feljebb',
  top: 'Vissza a legfelső szintre',
  show: 'A jelölt konfiguráció megjelenítése',
  commit: 'A változtatások érvényesítése',
  rollback: 'Korábbi konfiguráció betöltése',
  run: 'Operációs módú parancs futtatása',
  exit: 'Egy szinttel feljebb / kilépés',
  quit: 'Kilépés a konfigurációs módból',
};

export class JunosMunkamenet {
  constructor({ eszkoz, ora }) {
    this.eszkoz = eszkoz;
    this.ora = ora;
    this.mod = 'priv'; // 'priv' = operációs, 'konfig' = konfigurációs (a bemutató is ezt nézi)
    this.szint = [];
    this.kontextus = {};
    this.tortenetLista = [];
    this.figyelok = [];
    this.utolsoKanonikus = '';
    this.varakozas = null;
    this.felirat = 'Junos-szerű parancssor';
    this.sugoBillentyu = true;
    this.vanTab = true;
    this.vanCtrlZ = false;
  }

  figyel(fn) {
    this.figyelok.push(fn);
  }

  ertesit() {
    for (const fn of this.figyelok) fn();
  }

  fejlec() {
    return `${this.eszkoz.hostname}\u00a0– konzol`;
  }

  prompt() {
    if (this.varakozas) return this.varakozas.prompt;
    return `root@${this.eszkoz.hostname}${this.mod === 'konfig' ? '#' : '>'} `;
  }

  tortenet() {
    return this.tortenetLista;
  }

  bevitel(sor) {
    this.utolsoKanonikus = '';
    let kimenet;
    if (this.varakozas) {
      const { folytat } = this.varakozas;
      this.varakozas = null;
      kimenet = folytat(sor.trim().toLowerCase());
    } else {
      if (sor.trim() === '') return { kimenet: this.mod === 'konfig' ? [this.editSor()] : [], lapozhato: false };
      if (this.tortenetLista[this.tortenetLista.length - 1] !== sor) this.tortenetLista.push(sor);
      while (this.tortenetLista.length > 20) this.tortenetLista.shift();
      kimenet = this.futtat(sor);
    }
    // Futó parancs (ping) után nem írunk [edit] sort, mert az a kimenet elé kerülne.
    if (this.mod === 'konfig' && !this.varakozas && !kimenet.some((e) => e && e.folyamat)) kimenet = [...kimenet, '', this.editSor()];
    this.ertesit();
    return { kimenet, lapozhato: kimenet.length > 23 };
  }

  editSor() {
    return `[edit${this.szint.length ? ' ' + this.szint.join(' ') : ''}]`;
  }

  hiba(sor, szavak, i, mit = 'syntax error.') {
    // A „^” a hibás szó alá kerül (a prompt hosszát is beleszámítva).
    let hol = 0;
    for (let k = 0; k <= i && k < szavak.length; k++) hol = sor.indexOf(szavak[k], k ? hol + szavak[k - 1].length : 0);
    if (i >= szavak.length) hol = sor.length + 1;
    return [' '.repeat(this.prompt().length + Math.max(0, hol)) + '^', mit];
  }

  futtat(sor) {
    const [parancsResz, ...csovek] = sor.split('|').map((s) => s.trim());
    const szavak = parancsResz.match(/"[^"]*"|\[|\]|[^\s[\]]+/g) || [];
    if (!szavak.length) return ['syntax error.'];
    let kimenet = this.mod === 'konfig' ? this.konfig(sor, szavak, csovek) : this.operacios(sor, szavak, csovek);
    for (const cs of csovek) {
      const [mit, ...tobbi] = cs.split(/\s+/);
      if (mit && 'match'.startsWith(mit)) {
        const minta = tobbi.join(' ').replace(/"/g, '');
        kimenet = kimenet.filter((s) => typeof s !== 'string' || s.includes(minta));
      }
    }
    return kimenet;
  }

  operacios(sor, szavak, csovek, eloreSzo = '') {
    const router = this.eszkoz.tipus === 'router';
    let cs = { gyerekek: router ? ROUTER_EXEC : EXEC };
    const ut = [];
    const ertekek = [];
    const set = csovek.some((c) => /^d\S*\s+s/.test(c));
    for (let i = 0; i < szavak.length; i++) {
      // show configuration <útvonal>: a konfiguráció egy részlete
      if (ut.join(' ') === 'show configuration') {
        const b = bejar([], this.eszkoz, szavak.slice(i));
        if (b.hiba !== undefined) return this.hiba(sor, szavak, i + b.hiba);
        this.utolsoKanonikus = `${eloreSzo}show configuration ${b.ut.join(' ')}`;
        const sorok = alatta(this.eszkoz.junos.ervenyes, b.ut);
        return set ? setSorok(sorok) : konfigSzoveg(sorok.map((x) => x.slice(b.ut.length)));
      }
      const f = felold(szavak[i], Object.keys(cs.gyerekek).filter((k) => k !== '*'));
      const valtozo = cs.gyerekek['*'];
      if (f.szo) {
        cs = cs.gyerekek[f.szo];
        ut.push(f.szo);
      } else if (!f.tobb && valtozo && valtozo.valtozo.jo(szavak[i])) {
        cs = valtozo;
        ut.push(szavak[i]);
        ertekek.push(szavak[i]);
      } else {
        return this.hiba(sor, szavak, i, f.tobb ? `'${szavak[i]}' is ambiguous.` : i ? 'syntax error, expecting <command>.' : 'unknown command.');
      }
    }
    if (!cs.vege) return this.hiba(sor, szavak, szavak.length, 'syntax error, expecting <command>.');
    const k = ut.join(' ');
    this.utolsoKanonikus = eloreSzo + k;
    const sw = this.eszkoz;
    switch (k) {
      case 'configure':
        this.mod = 'konfig';
        this.szint = [];
        return ['Entering configuration mode'];
      case 'show configuration':
        return set ? setSorok(sw.junos.ervenyes) : konfigSzoveg(sw.junos.ervenyes);
      case 'quit':
      case 'exit':
        return ['[Szimulátor] Innen nincs hova kilépni: ez a konzol.'];
      default:
        break;
    }
    if (router) return routerParancs(sw, ut);
    switch (k) {
      case 'show vlans':
        return showVlans(sw);
      case 'show ethernet-switching table':
        return showMacTabla(sw, macTabla(sw), macPontos);
      case 'show interfaces terse':
        return showInterfacesTerse(sw);
      case 'clear ethernet-switching table':
        macTorolDinamikus(sw);
        return [];
      default:
        return [];
    }
  }

  konfig(sor, szavak, csovek) {
    const sw = this.eszkoz;
    const j = sw.junos;
    const f = felold(szavak[0], Object.keys(KONFIG_PARANCSOK));
    if (!f.szo) return this.hiba(sor, szavak, 0, f.tobb ? `'${szavak[0]}' is ambiguous.` : 'unknown command.');
    const p = f.szo;
    const tobbi = szavak.slice(1);
    this.utolsoKanonikus = p;
    switch (p) {
      case 'set':
        return this.beallit(sor, szavak, tobbi);
      case 'delete':
        return this.torol(sor, szavak, tobbi);
      case 'edit': {
        const b = bejar(j.jelolt, sw, tobbi, this.szint);
        if (b.hiba !== undefined) return this.hiba(sor, szavak, b.hiba + 1);
        if (!tobbi.length || b.cs.vege || b.cs.egyErtek || b.cs.lista) return this.hiba(sor, szavak, szavak.length);
        this.szint = b.ut;
        return [];
      }
      case 'up':
        this.szint = this.szint.slice(0, -1);
        return [];
      case 'top':
        this.szint = [];
        return [];
      case 'run':
        if (!tobbi.length) return this.hiba(sor, szavak, 1, 'syntax error, expecting <command>.');
        return this.operacios(sor, tobbi, csovek, 'run ');
      case 'show': {
        const b = bejar(j.jelolt, sw, tobbi, this.szint);
        if (b.hiba !== undefined) return this.hiba(sor, szavak, b.hiba + 1);
        const cso = csovek[0] || '';
        if (/^c/.test(cso)) {
          this.utolsoKanonikus = 'show | compare';
          return osszevetes(j.ervenyes, j.jelolt, b.ut);
        }
        const sorok = alatta(j.jelolt, b.ut);
        if (/^d/.test(cso)) {
          this.utolsoKanonikus = 'show | display set';
          return setSorok(sorok);
        }
        return konfigSzoveg(sorok.map((s) => s.slice(b.ut.length)));
      }
      case 'commit':
        return this.commit(sor, szavak, tobbi);
      case 'rollback': {
        const n = tobbi.length ? Number(tobbi[0]) : 0;
        if (!Number.isInteger(n) || n < 0 || n > 49) return this.hiba(sor, szavak, 1);
        if (!rollback(sw, n)) return [`error: rollback ${n} is not available`];
        return ['load complete'];
      }
      default: { // exit, quit
        if (p === 'exit' && this.szint.length) {
          this.szint = this.szint.slice(0, -1);
          return [];
        }
        const kilep = () => {
          this.mod = 'priv';
          this.szint = [];
          return ['Exiting configuration mode'];
        };
        if (egyezik(j.ervenyes, j.jelolt)) return kilep();
        this.varakozas = {
          prompt: 'Exit with uncommitted changes? [yes,no] (yes) ',
          folytat: (v) => (v === '' || 'yes'.startsWith(v) ? kilep() : []),
        };
        return ['warning: uncommitted changes will be discarded on exit'];
      }
    }
  }

  beallit(sor, szavak, tobbi) {
    const sw = this.eszkoz;
    const j = sw.junos;
    // „members [ A B ]”: több érték egyszerre.
    let ertekek = null;
    let alap = tobbi;
    const nyit = tobbi.indexOf('[');
    if (nyit >= 0) {
      if (tobbi[tobbi.length - 1] !== ']') return this.hiba(sor, szavak, szavak.length);
      ertekek = tobbi.slice(nyit + 1, -1);
      alap = tobbi.slice(0, nyit);
      if (!ertekek.length) return this.hiba(sor, szavak, szavak.length);
    }
    for (const sz of ertekek || [null]) {
      const teljes = (sz === null ? alap : [...alap, sz]).map((s) => s.replace(/^"|"$/g, ''));
      if (!teljes.length) return this.hiba(sor, szavak, 1, 'syntax error, expecting <statement>.');
      const b = bejar(j.jelolt, sw, teljes, this.szint);
      if (b.hiba !== undefined) return this.hiba(sor, szavak, b.hiba + 1);
      // Teljes utasítás: érték vagy kapcsoló a végén, illetve egy nevesített objektum (pl. set vlans X).
      const kesz = b.cs.vege || (b.cs.valtozo && b.ut[0] !== 'system' && !b.cs.hianyos);
      if (!kesz) return this.hiba(sor, szavak, szavak.length, 'syntax error, expecting <statement>.');
      // Egyértékű utasítás (pl. vlan-id): az új érték a régi helyére kerül.
      if (b.egyErtek !== null) {
        const elotag = b.ut.slice(0, b.egyErtek);
        j.jelolt = j.jelolt.filter((s) => !alatta([s], elotag).length);
      }
      const uj = b.ut.join(' ');
      if (!j.jelolt.some((s) => s.join(' ') === uj)) j.jelolt.push(b.ut);
    }
    this.utolsoKanonikus = `set ${tobbi.join(' ')}`;
    return [];
  }

  torol(sor, szavak, tobbi) {
    const sw = this.eszkoz;
    const j = sw.junos;
    const b = bejar(j.jelolt, sw, tobbi.filter((s) => s !== '[' && s !== ']'), this.szint);
    if (b.hiba !== undefined) return this.hiba(sor, szavak, b.hiba + 1);
    if (!b.ut.length) return this.hiba(sor, szavak, 1, 'syntax error, expecting <statement>.');
    const elotte = j.jelolt.length;
    j.jelolt = j.jelolt.filter((s) => !alatta([s], b.ut).length);
    this.utolsoKanonikus = `delete ${tobbi.join(' ')}`;
    return elotte === j.jelolt.length ? ['warning: statement not found'] : [];
  }

  commit(sor, szavak, tobbi) {
    const sw = this.eszkoz;
    const j = sw.junos;
    const [elso, masodik] = tobbi;
    const mit = elso ? felold(elso, ['check', 'and-quit', 'confirmed']).szo : '';
    if (elso && !mit) return this.hiba(sor, szavak, 1);
    this.utolsoKanonikus = mit ? `commit ${mit}` : 'commit';
    const hibas = (h) => ['error: configuration check-out failed', ...h];
    if (mit === 'check') {
      const h = (j.ellenoriz || ellenorzes)(j.jelolt);
      return h.length ? hibas(h) : ['configuration check succeeds'];
    }
    let perc = 0;
    if (mit === 'confirmed') {
      perc = masodik ? Number(masodik) : 10;
      if (!Number.isInteger(perc) || perc < 1 || perc > 65535) return this.hiba(sor, szavak, 2);
    }
    const elozo = j.ervenyes;
    const h = commit(sw);
    if (h.length) return hibas(h);
    // Egy újabb commit megerősíti az előző „commit confirmed”-et.
    if (j.megerosites) {
      this.ora.lemond(j.megerosites);
      j.megerosites = null;
    }
    const ki = [];
    if (perc) {
      const vissza = elozo;
      j.megerosites = this.ora.utemez(perc * 60000, () => {
        j.megerosites = null;
        j.ervenyes = vissza.map((s) => [...s]);
        j.jelolt = vissza.map((s) => [...s]);
        (j.alkalmaz || alkalmaz)(sw);
        this.ertesit();
        if (sw.halozat) sw.halozat.esemeny({ tipus: 'naplo', eszkoz: sw, sor: '[Szimulátor] Nem jött megerősítő commit: az előző konfiguráció visszaállt.' });
      });
      ki.push(`commit confirmed will be automatically rolled back in ${perc} minutes unless confirmed`);
    }
    ki.push('commit complete');
    if (mit === 'and-quit') {
      this.mod = 'priv';
      this.szint = [];
      ki.push('Exiting configuration mode');
    }
    return ki;
  }

  /** A ? súgó és a Tab lehetőségei: [szó, magyarázat] párok az utolsó (félkész) szóhoz. */
  lehetosegek(sor) {
    const szavak = sor.split(/\s+/).filter(Boolean);
    const felkesz = sor === '' || /\s$/.test(sor) ? '' : szavak.pop();
    let lista = [];
    const exec = (lanc) => {
      let cs = { gyerekek: this.eszkoz.tipus === 'router' ? ROUTER_EXEC : EXEC };
      for (const sz of lanc) {
        const f = felold(sz, Object.keys(cs.gyerekek).filter((k) => k !== '*'));
        if (f.szo) cs = cs.gyerekek[f.szo];
        else if (cs.gyerekek['*'] && cs.gyerekek['*'].valtozo.jo(sz)) cs = cs.gyerekek['*'];
        else return [];
      }
      return Object.entries(cs.gyerekek).map(([k, v]) => [k === '*' ? v.valtozo.nev : k, v.sugo]);
    };
    if (this.mod !== 'konfig') {
      lista = exec(szavak);
    } else if (!szavak.length) {
      lista = Object.entries(KONFIG_PARANCSOK);
    } else {
      const p = felold(szavak[0], Object.keys(KONFIG_PARANCSOK)).szo;
      if (p === 'run') lista = exec(szavak.slice(1));
      else if (p === 'commit') lista = [['check', 'Csak ellenőrzés'], ['and-quit', 'Commit, majd kilépés'], ['confirmed', 'Visszaáll, ha nem erősíted meg']];
      else if (['set', 'delete', 'edit', 'show'].includes(p)) {
        const sw = this.eszkoz;
        const b = bejar(sw.junos.jelolt, sw, szavak.slice(1), this.szint);
        if (b.hiba === undefined) {
          for (const [k, v] of Object.entries(b.cs.gyerekek)) {
            if (k !== '*') {
              lista.push([k, v.sugo]);
              continue;
            }
            lista.push([v.valtozo.nev, v.sugo]);
            // A már meglévő nevek (VLAN-ok, beállított portok) és a VLAN-tagok is felajánlhatók.
            let meglevo = alatta(sw.junos.jelolt, b.ut).filter((s) => s.length > b.ut.length).map((s) => s[b.ut.length]);
            if (b.ut.length === 1 && b.ut[0] === 'interfaces') meglevo = sw.portok.filter((x) => !x.al).map((x) => x.nev);
            if (b.ut[b.ut.length - 1] === 'members') meglevo = alatta(sw.junos.jelolt, ['vlans']).map((s) => s[1]);
            for (const n of new Set(meglevo)) lista.push([n, '']);
          }
        }
      }
    }
    return { felkesz, lista: lista.filter(([k]) => k.startsWith(felkesz) || (!felkesz && k.startsWith('<'))) };
  }

  sugo(sor) {
    const { lista } = this.lehetosegek(sor);
    if (!lista || !lista.length) return { kimenet: ['No valid completions'], sor };
    return { kimenet: ['Possible completions:', ...lista.map(([k, s]) => `  ${k.padEnd(22)} ${s}`)], sor };
  }

  kiegeszit(sor) {
    const { felkesz, lista } = this.lehetosegek(sor);
    if (!felkesz) return null;
    const illik = (lista || []).filter(([k]) => !k.startsWith('<'));
    return illik.length === 1 ? sor.slice(0, sor.length - felkesz.length) + illik[0][0] + ' ' : null;
  }
}
