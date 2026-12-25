/**
 * Junos-szerű parancssor (operációs mód „>”, konfigurációs mód „#”).
 *
 * A konfigurációs utasítások egy sémafából jönnek (SEMA): ebből van a set/delete ellenőrzése, a ? súgó,
 * a Tab-kiegészítés és a rövidítés is. A súgószövegek saját megfogalmazások.
 */

import { junosBelepo, junosHash } from '../../modell/junos-hitelesites.js';
import { SSH_KAPCSOLAT } from './ssh-kapcsolat.js';
import { alatta, commit, ellenorzes, rollback, alkalmaz, egyezik, bpduHibaTorol, portHibaTorol } from '../../modell/junos.js';
import { routerSema, ROUTER_EXEC, routerParancs, statikusSema, E, F, ip4, elotag4, halozat4, szam, nevJo } from './router.js';
import { showSpanningBridge, showSpanningInterface, showMstp, showLacp, showEthernetInterfaces, showInterfesz, showKotesek, showArpStat, showAnalyzer } from './kimenetek-switch.js';
import { macTabla, macTorolDinamikus } from '../../mag/kapcsolas.js';
import { macPontos, konfigSzoveg, setSorok, osszevetes, showVlans, showMacTabla, showInterfacesTerse } from './kimenetek.js';

/** Sémacsomópont: szo (kulcsszó) vagy nev (szabad érték, ellenőrzővel). levelErtek = az érték után vége. */
const K = (sugo, gyerekek = {}, egyeb = {}) => ({ sugo, gyerekek, ...egyeb });
const V = (nev, sugo, jo, gyerekek = {}, egyeb = {}) => ({ sugo, gyerekek, valtozo: { nev, jo }, ...egyeb });

const vlanId = (s) => /^\d+$/.test(s) && +s >= 1 && +s <= 4094;
const tagJo = (s) => nevJo(s) || vlanId(s);

function sema(sw) {
  if (sw.tipus === 'router') return routerSema(sw);
  const fizikai = (s) => sw.portok.some((p) => !p.logikai && p.nev === s);
  const ae = (s) => /^ae([0-9]|[1-5][0-9]|6[0-3])$/.test(s);
  const portJo = (s) => fizikai(s) || ae(s) || s === 'irb';
  const stpPort = (s) => { const n = s.replace(/\.0$/, ''); return fizikai(n) || ae(n) || s === 'all'; };
  const stpPrio = E('A híd prioritása (pl. 4k vagy 4096)', '<érték>', (s) => /^\d+k?$/i.test(s) && parseInt(s, 10) * (/k$/i.test(s) ? 1024 : 1) <= 61440);
  const stpInterfesz = K('Portonkénti beállítás', {
            '*': V('<interface-name>', 'Port, ae vagy all', stpPort, {
              cost: E('A port útköltsége', '<érték>', szam(1, 200000000)),
              priority: E('A port prioritása', '<0–240>', szam(0, 240)),
              mode: K('Link típusa', { 'point-to-point': F('Pont-pont'), shared: F('Osztott') }, { egyErtek: true }),
              edge: F('Végponti port'),
              'no-root-port': F('Root protection: innen nem jöhet gyökér'),
              'bpdu-timeout-action': K('Loop protection: mi legyen, ha elmarad a BPDU', { block: F('Blokkol'), log: F('Csak naplóz') }, { egyErtek: true }),
              disable: F('Ezen a porton ne fusson a feszítőfa'),
            }, { vege: true }),
          });
  const logikai = (s) => /^(irb\.\d+|(ge-0\/0\/\d+|xe-0\/1\/\d+|ae\d+)(\.0)?)$/.test(s);
  const logikaiAlak = (s) => (s.includes('.') ? s : `${s}.0`);
  const logikaiPort = (s) => fizikai(s.replace(/\.0$/, '')) || ae(s.replace(/\.0$/, ''));
  const macAlak = (s) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(s);
  const irbNev = (s) => /^irb\.\d+$/.test(s);
  const cim = K('IPv4-cím előtaghosszal', { '*': V('<cím/hossz>', 'pl. 192.168.1.1/24', elotag4, {}, { vege: true }) }, { lista: true });
  const interfeszLista = K('Portok', { '*': V('<interface-name>', 'Logikai port, pl. ge-0/0/0.0', logikaiPort, {}, { vege: true, alak: logikaiAlak }) }, { lista: true });
  const vlanLista = K('VLAN-ok', { '*': V('<vlan>', 'VLAN neve', tagJo, {}, { vege: true }) }, { lista: true });
  return K('', {
    'forwarding-options': K('Továbbítási beállítások', {
      analyzer: K('Porttükrözés', {
        '*': V('<analyzer-név>', 'A tükrözés neve', nevJo, {
          input: K('Mit másoljon', {
            ingress: K('A bejövő forgalmat', { interface: interfeszLista, vlan: vlanLista }),
            egress: K('A kimenő forgalmat', { interface: interfeszLista }),
          }),
          output: K('Hova küldje', {
            interface: E('Megfigyelő port', '<interface-name>', logikaiPort, logikaiAlak),
            vlan: E('Távoli tükrözés VLAN-ja (RSPAN)', '<vlan>', tagJo),
          }, { egyErtek: true }),
        }, { hianyos: true }),
      }),
    }),
    system: K('Rendszerbeállítások', { 'host-name': E('Az eszköz neve', '<name>', nevJo) }),
    chassis: K('Hardverbeállítások', {
      'aggregated-devices': K('Összevont (ae) interfészek', {
        ethernet: K('Ethernet', { 'device-count': E('Hány ae interfész jöjjön létre', '<1–64>', szam(1, 64)) }),
      }),
    }),
    vlans: K('VLAN-ok', {
      '*': V('<vlan-name>', 'A VLAN neve', nevJo, {
        'vlan-id': E('A VLAN száma (802.1Q)', '<1–4094>', vlanId),
        'l3-interface': E('A VLAN átjárója (IRB interfész)', '<irb.N>', irbNev),
        'forwarding-options': K('A VLAN továbbítási beállításai', {
          'dhcp-security': K('DHCP snooping', {
            'arp-inspection': F('Hamis ARP kiszűrése (DAI)'),
            'option-82': F('Option 82 beszúrása'),
            group: K('Portcsoport saját beállításokkal', {
              '*': V('<group-name>', 'A csoport neve', nevJo, {
                overrides: K('Felülírás', { trusted: F('Megbízható port'), untrusted: F('Nem megbízható port') }, { egyErtek: true }),
                interface: K('A csoport portjai', {
                  '*': V('<interface-name>', 'Logikai port, pl. ge-0/0/23.0', logikaiPort, {
                    'static-ip': K('Kézi IP–MAC pár', { '*': V('<cím>', 'IPv4-cím', ip4, { mac: E('A MAC-címe', '<mac>', macAlak) }, { hianyos: true }) }),
                  }, { vege: true, alak: logikaiAlak }),
                }, { lista: true }),
              }, { hianyos: true }),
            }),
          }, { vege: true }),
        }),
        'switch-options': K('Kapcsolási beállítások', {
          interface: K('Porthoz kötött beállítás', {
            '*': V('<interface-name>', 'Logikai port, pl. ge-0/0/0.0', (s) => fizikai(s.replace(/\.0$/, '')) || ae(s.replace(/\.0$/, '')), {
              'static-mac': E('Kézzel felvett (statikus) MAC-cím', '<mac>', macAlak),
            }, { hianyos: true }),
          }),
        }),
      }),
    }),
    'switch-options': K('Portonkénti kapcsolási védelmek', {
      interface: K('Port', {
        '*': V('<interface-name>', 'Logikai port, pl. ge-0/0/0.0', logikaiPort, {
          'interface-mac-limit': K('Legfeljebb ennyi MAC-cím a porton', {
            '*': V('<db>', '1–1000', szam(1, 1000), {
              'packet-action': K('Mi történjen a korlát fölött', {
                drop: F('Eldobja'), 'drop-and-log': F('Eldobja és naplózza'), shutdown: F('Lezárja a portot'),
              }, { egyErtek: true }),
            }, { vege: true }),
          }, { egyErtek: true }),
          'persistent-learning': F('A tanult címek megmaradnak'),
        }, { alak: logikaiAlak }),
      }),
    }),
    interfaces: K('Interfészek', {
      '*': V('<interface-name>', 'Port (ge-0/0/0), köteg (ae0) vagy irb', portJo, {
        description: E('Leírás', '<text>', (s) => s.length > 0),
        disable: F('A port lekapcsolása'),
        'native-vlan-id': E('A trunk címke nélküli VLAN-ja', '<1–4094>', vlanId),
        speed: K('A port sebessége', { '10m': F('10 Mbit/s'), '100m': F('100 Mbit/s'), '1g': F('1 Gbit/s') }, { egyErtek: true }),
        'link-mode': K('Duplex mód', { 'full-duplex': F('Egyszerre adhat és vehet'), 'half-duplex': F('Egyszerre csak egy irány') }, { egyErtek: true }),
        'ether-options': K('Ethernet-beállítások', {
          '802.3ad': E('A köteg, amelynek a port a tagja', '<aeN>', ae),
          'no-auto-negotiation': F('Az automatikus egyeztetés kikapcsolása'),
        }),
        'aggregated-ether-options': K('A köteg beállításai (csak ae)', {
          lacp: K('LACP egyeztetés', { active: F('Kezdeményez'), passive: F('Csak válaszol') }, { egyErtek: true }),
          'minimum-links': E('Ennyi működő tag kell, hogy a köteg éljen', '<1–8>', szam(1, 8)),
        }),
        unit: K('Logikai egység', {
          '*': V('<unit>', 'Egység száma (portnál 0, irb-nél pl. a VLAN száma)', szam(0, 16385), {
            family: K('Protokollcsalád', {
              'ethernet-switching': K('Kapcsolás (2. réteg)', {
                'interface-mode': K('A port üzemmódja', {
                  access: F('Egy VLAN, címke nélkül'),
                  trunk: F('Több VLAN, címkével'),
                }, { egyErtek: true }),
                vlan: K('VLAN-tagság', {
                  members: K('Mely VLAN(ok) tagja a port', { '*': V('<vlan>', 'VLAN neve, száma vagy all', tagJo, {}, { vege: true }) }, { lista: true }),
                }),
                'recovery-timeout': E('Lezárás után ennyi mp múlva visszakapcsol', '<10–3600>', szam(10, 3600)),
              }, { vege: true }),
              inet: K('IPv4 (routolt port vagy irb)', { address: cim }, { vege: true }),
            }),
          }),
        }),
      }),
    }),
    protocols: K('Protokollok', {
      rstp: K('Rapid Spanning Tree', {
        'bridge-priority': stpPrio,
        'force-version': K('Régebbi változat', { stp: F('Klasszikus STP (802.1D)') }, { egyErtek: true }),
        'bpdu-block-on-edge': F('BPDU érkezésekor az edge port letiltása'),
        disable: F('A feszítőfa kikapcsolása'),
        interface: stpInterfesz,
      }, { vege: true }),
      vstp: K('VSTP: VLAN-onként külön feszítőfa', {
        vlan: K('VLAN beállításai', {
          '*': V('<vlan>', 'VLAN neve vagy száma', tagJo, { 'bridge-priority': stpPrio, interface: stpInterfesz }, { vege: true }),
        }),
        'bpdu-block-on-edge': F('BPDU érkezésekor az edge port letiltása'),
        interface: stpInterfesz,
      }, { vege: true }),
      mstp: K('MSTP: több VLAN egy példányban', {
        'configuration-name': E('A régió neve', '<név>', (x) => x.length > 0 && x.length <= 32),
        'revision-level': E('A régió revíziója', '<0–65535>', szam(0, 65535)),
        'bridge-priority': stpPrio,
        msti: K('Példány', {
          '*': V('<msti-id>', 'A példány száma (1–64)', szam(1, 64), {
            vlan: K('A példány VLAN-jai', { '*': V('<vlan>', 'VLAN neve, száma vagy tartomány', tagJo, {}, { vege: true }) }, { lista: true }),
            'bridge-priority': stpPrio,
          }),
        }),
        'bpdu-block-on-edge': F('BPDU érkezésekor az edge port letiltása'),
        interface: stpInterfesz,
      }, { vege: true }),
      'l2-learning': K('MAC-tanulás', { 'global-mac-table-aging-time': E('A tanult címek élettartama (mp)', '<10–1000000>', szam(10, 1000000)) }),
      'layer2-control': K('2. rétegű védelmek', {
        'bpdu-block': K('BPDU-blokkolás', {
          interface: K('Ezen a porton', { '*': V('<interface-name>', 'Port', stpPort, {}, { vege: true }) }, { lista: true }),
          'disable-timeout': E('Ennyi mp múlva visszakapcsol', '<10–3600>', szam(10, 3600)),
        }),
      }),
    }),
    'routing-options': K('Útválasztási alapbeállítások', {
      static: statikusSema(elotag4, halozat4, ip4, logikai, logikaiAlak),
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
    'ethernet-switching': K('Kapcsolási adatok', {
      table: K('MAC-cím-tábla', {}, { vege: true }),
      interface: K('Portok a kapcsolásban', {}, { vege: true }),
    }),
    interfaces: K('Interfészek', {
      terse: K('Rövid összefoglaló', {}, { vege: true }),
      '*': V('<interface-name>', 'Egy port részletei', (x) => /^(ge|xe)-0\/[01]\/\d+$/.test(x), {}, { vege: true }),
    }),
    'dhcp-security': K('DHCP snooping és ARP inspection', {
      binding: F('A megtanult kötések'),
      arp: K('ARP inspection', { inspection: K('ARP inspection', { statistics: F('Számlálók') }) }),
    }),
    'spanning-tree': K('Feszítőfa', {
      bridge: F('A híd és a gyökér adatai'), interface: F('Portszerepek és állapotok'),
      mstp: K('MSTP', { configuration: F('A régió adatai') }),
    }),
    lacp: K('LACP', { interfaces: F('A kötegek tagjai') }),
    'forwarding-options': K('Továbbítás', { analyzer: F('Porttükrözések') }),
    route: ROUTER_EXEC.show.gyerekek.route,
    arp: ROUTER_EXEC.show.gyerekek.arp,
  }),
  ping: ROUTER_EXEC.ping,
  traceroute: ROUTER_EXEC.traceroute,
  clear: K('Törlés', {
    'ethernet-switching': K('Kapcsolási adatok', {
      table: K('A tanult MAC-címek törlése', {}, { vege: true }),
      'recovery-timeout': K('MAC-korlát miatt lezárt port visszakapcsolása', {
        interface: K('Melyik port', { '*': V('<interface-name>', 'Port, pl. ge-0/0/0.0', (x) => /^(ge|xe)-0\/[01]\/\d+(\.0)?$/.test(x), {}, { vege: true }) }),
      }),
    }),
    error: K('Hibaállapot törlése', {
      bpdu: K('BPDU-blokkolás', {
        interface: K('Port visszakapcsolása', { '*': V('<interface-name>', 'Port, pl. ge-0/0/10', (x) => /^(ge|xe)-0\/[01]\/\d+(\.0)?$/.test(x), {}, { vege: true }) }),
      }),
    }),
  }),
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
  constructor({ eszkoz, ora, kapcsolat }) {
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
    this.kapcsolatBeallit(kapcsolat);
  }

  figyel(fn) {
    this.figyelok.push(fn);
  }

  ertesit() {
    for (const fn of this.figyelok) fn();
  }

  fejlec() {
    if (this.allapot === 'megszakadt') return `${this.kapcsolat.honnan.hostname}\u00a0– parancssor (nincs kapcsolat a switch-csel)`;
    if (this.kapcsolat.mod === 'ssh') return `${this.eszkoz.hostname}\u00a0– SSH (${this.kapcsolat.honnan.hostname} → ${this.kapcsolat.ip})`;
    return `${this.eszkoz.hostname}\u00a0– konzol`;
  }

  prompt() {
    if (this.varakozas) return this.varakozas.prompt;
    if (this.allapot === 'megszakadt') return 'C:\\>';
    return `${this.felhasznalo || 'root'}@${this.eszkoz.hostname}${this.mod === 'konfig' ? '#' : '>'} `;
  }

  tortenet() {
    return this.tortenetLista;
  }

  rejtett() {
    return !!(this.varakozas && this.varakozas.rejtett);
  }

  /** „… plain-text-password”: kétszer kéri a jelszót, és titkosítva (utánzat) teszi a jelöltbe. */
  jelszoKeres(ut) {
    const kerdes = (prompt, folytat) => { this.varakozas = { prompt, folytat, rejtett: true, nyers: true }; };
    kerdes('New password:', (elso) => {
      if (elso.length < 6) return ['error: minimum password length is 6'];
      if (/^[a-z]+$/.test(elso) || /^[A-Z]+$/.test(elso)) return ['error: require change of case, digits or punctuation'];
      kerdes('Retype new password:', (masik) => {
        if (masik !== elso) return ['error: Passwords do not match'];
        const elotag = [...ut.slice(0, -1), 'encrypted-password'];
        const j = this.eszkoz.junos;
        j.jelolt = j.jelolt.filter((s) => !alatta([s], elotag).length);
        j.jelolt.push([...elotag, junosHash(elso)]);
        return [];
      });
      return [];
    });
    return [];
  }

  /** request system reboot: megerősítés után elvész a jelölt konfiguráció, és újra be kell lépni. */
  ujrainditas() {
    this.varakozas = {
      prompt: 'Reboot the system ? [yes,no] (no) ',
      folytat: (v) => {
        if (!v || !'yes'.startsWith(v)) return [];
        const sw = this.eszkoz;
        sw.junos.jelolt = sw.junos.ervenyes.map((s) => [...s]);
        for (const [ip, b] of Object.entries(sw.arpTabla || {})) if (!b.statikus) delete sw.arpTabla[ip];
        sw.ujraindulasok = (sw.ujraindulasok || 0) + 1;
        const uzenet = ['Shutdown NOW!', '[Szimulátor] A router újraindult.'];
        if (this.bezar) {
          this.bezar();
          return uzenet;
        }
        this.felhasznalo = null;
        if (sw.junosRoot) this.mod = 'felhasznalo';
        return sw.junosRoot ? [...uzenet, ...this.belepes()] : uzenet;
      },
    };
    return [];
  }

  /** A konzolos belépés újraindítás után. */
  belepes() {
    const sw = this.eszkoz;
    this.varakozas = {
      prompt: `${sw.hostname} login: `,
      nyers: true,
      folytat: (nev) => {
        this.varakozas = {
          prompt: 'Password:',
          nyers: true,
          rejtett: true,
          folytat: (jelszo) => {
            const u = nev.trim();
            const hash = u === 'root' ? sw.junosRoot : junosBelepo(sw, u);
            if (hash && hash === junosHash(jelszo)) {
              this.felhasznalo = u;
              this.mod = 'priv';
              return ['', '--- JUNOS-szerű parancssor ---'];
            }
            return ['Login incorrect', ...this.belepes()];
          },
        };
        return [];
      },
    };
    return sw.junosUzenet ? [sw.junosUzenet, ''] : [''];
  }

  bevitel(sor) {
    this.utolsoKanonikus = '';
    if (this.allapot === 'megszakadt') return { kimenet: this.pcParancs(sor), lapozhato: false };
    if (this.bezar && !this.varakozas && this.mod !== 'konfig' && /^(exit|quit)$/i.test(sor.trim())) {
      this.bezar();
      return { kimenet: [], lapozhato: false };
    }
    let kimenet;
    if (this.varakozas) {
      const { folytat, nyers } = this.varakozas;
      this.varakozas = null;
      kimenet = folytat(nyers ? sor : sor.trim().toLowerCase());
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
    if (k === 'request system reboot') return this.ujrainditas();
    if (router || ['ping', 'traceroute'].includes(ut[0]) || ['route', 'arp'].includes(ut[1])) return routerParancs(sw, ut);
    if (ut[0] === 'clear' && ut[1] === 'error') {
      const p = sw.portok.find((x) => x.nev === ut[4].replace(/\.0$/, ''));
      if (!p) return ['error: interface not found'];
      bpduHibaTorol(sw, p);
      return [];
    }
    if (ut[0] === 'clear' && ut[2] === 'recovery-timeout') {
      const p = sw.portok.find((x) => x.nev === ut[4].replace(/\.0$/, ''));
      if (!p) return ['error: interface not found'];
      portHibaTorol(sw, p);
      return [];
    }
    if (k === 'show forwarding-options analyzer') return showAnalyzer(sw);
    if (ut[1] === 'dhcp-security') return ut[2] === 'binding' ? showKotesek(sw) : showArpStat(sw);
    if (ut[0] === 'show' && ut[1] === 'interfaces' && ut.length === 3 && ut[2] !== 'terse') return showInterfesz(sw, ut[2]);
    switch (k) {
      case 'show spanning-tree bridge':
        return showSpanningBridge(sw);
      case 'show spanning-tree mstp configuration':
        return showMstp(sw);
      case 'show spanning-tree interface':
        return showSpanningInterface(sw);
      case 'show lacp interfaces':
        return showLacp(sw);
      case 'show ethernet-switching interface':
        return showEthernetInterfaces(sw);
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
      // accept és reject kizárja egymást
      const veg = b.ut[b.ut.length - 1];
      if (b.ut[b.ut.length - 2] === 'then' && (veg === 'accept' || veg === 'reject')) {
        const masik = [...b.ut.slice(0, -1), veg === 'accept' ? 'reject' : 'accept'].join(' ');
        j.jelolt = j.jelolt.filter((s) => s.join(' ') !== masik);
      }
      if (b.ut[b.ut.length - 1] === 'plain-text-password') {
        this.utolsoKanonikus = `set ${tobbi.join(' ')}`;
        return this.jelszoKeres(b.ut);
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

Object.assign(JunosMunkamenet.prototype, SSH_KAPCSOLAT);
