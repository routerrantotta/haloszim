/**
 * A hálózat: eszközök, kábelek, és a keretek útja a kábeleken.
 *
 * Minden egy közös szimulált órán (mag/ido.js) történik: egy keret elküldése után
 * `kesleltetes` ms múlva érkezik meg a kábel túlsó végére. A böngészőben ez néhány száz ms,
 * hogy a csomagok mozgása látható legyen; a tesztekben 1 ms.
 *
 * A hálózat eseményeket küld a feliratkozóknak (figyel), pl. a nézetnek az animációhoz:
 *   { tipus: 'keret',   honnan: {eszkoz, port}, hova: {eszkoz, port}, keret, idotartam }
 *   { tipus: 'eldobva', eszkoz, port, keret, ok }
 *   { tipus: 'fogadva', eszkoz, port, keret }     – egy végpont (PC) megkapta a keretet
 *   { tipus: 'naplo',   eszkoz, sor }               – konzolüzenet (pl. %LINK-3-UPDOWN)
 *   { tipus: 'allapot' }                            – változott valami, amit ki kell rajzolni
 */

import { Ora } from './ido.js';
import { kapcsoloFogad, macTorolPort } from './kapcsolas.js';
import { hidFogad } from './hid.js';
import { vegpontFogad } from './vegpont.js';
import { vtpTrunkValtozas } from './vtp.js';
import { routerFogad, szomszedTorol } from './router.js';
import { ripPortValtozott } from './rip.js';
import { ospfPortValtozott } from './ospf.js';
import { eigrpPortValtozott } from './eigrp.js';
import { bgpPortValtozott } from './bgp.js';
import { fhrpPortValtozott } from './fhrp.js';
import { routoltPortE } from './l3.js';
import { alinterfeszek } from './alinterfesz.js';
import { stpPortValtozott } from './stp.js';
import { csatornaPortValtozott, logikaiPort, logikaiSzomszed, tagValaszt } from './etherchannel.js';
import { linkParam, kezi } from './linkparam.js';
import { psLinkLe } from './portbiztonsag.js';
import { esemenyNaplo } from './felugyelet.js';
import { tukroz, tukorFogad, spanCelE } from './tukrozes.js';

/** Ennyi idő után jön a „link up” üzenet a bekapcsolt porton (ms). */
export const LINK_FEL_IDO = 1000;
/** Ennyi idő után jön a „line protocol up”, és ekkor kezd forgalmazni a port (ms). */
export const PROTOKOLL_FEL_IDO = 2000;
/** Lekapcsoláskor ennyi idő után jön a „line protocol down” üzenet (ms). */
export const PROTOKOLL_LE_IDO = 1000;

export class Halozat {
  /**
   * @param {{ora?: Ora, kesleltetes?: number}} [p]
   */
  constructor({ ora, kesleltetes = 1 } = {}) {
    this.ora = ora || new Ora();
    /** Egy keret ennyi ms alatt ér át egy kábelen. */
    this.kesleltetes = kesleltetes;
    /** @type {Object[]} */
    this.eszkozok = [];
    /** @type {{a: {eszkoz: Object, port: Object}, b: {eszkoz: Object, port: Object}, fuggo: Object[]}[]} */
    this.kabelek = [];
    /** @type {Array<(e: Object) => void>} */
    this.figyelok = [];
  }

  /** Eszköz hozzáadása. Az eszköz „tudni fogja”, melyik hálózatban van. */
  hozzaad(eszkoz) {
    Object.defineProperty(eszkoz, 'halozat', { value: this, enumerable: false, configurable: true });
    this.eszkozok.push(eszkoz);
    return eszkoz;
  }

  /** Eszköz keresése név (hostname) szerint. */
  eszkoz(nev) {
    return this.eszkozok.find((e) => e.hostname === nev);
  }

  /**
   * Kábel két port között. A kábel azonnal működik (nincs „link up” üzenet), ha mindkét
   * vég be van kapcsolva – mintha a hálózat már így indult volna.
   */
  kabel(eszkozA, portNevA, eszkozB, portNevB, { soros = false } = {}) {
    const pa = eszkozA.portok.find((p) => p.nev === portNevA);
    const pb = eszkozB.portok.find((p) => p.nev === portNevB);
    if (!pa || !pb) throw new Error(`Nincs ilyen port: ${eszkozA.hostname} ${portNevA} / ${eszkozB.hostname} ${portNevB}`);
    if (this.kabelVege(eszkozA, pa) || this.kabelVege(eszkozB, pb)) throw new Error('A port már foglalt.');
    // Soros (pl. 64 kbit/s-os) vonal: a csomag lassabban ér át rajta. A „keses” a valódi késleltetés
    // (ms, ebből számol a ping és a traceroute), a „lassu” az animáció lassítása.
    const k = { a: { eszkoz: eszkozA, port: pa }, b: { eszkoz: eszkozB, port: pb }, fuggo: [], soros, keses: soros ? 10 : 0, lassu: soros ? 2 : 1 };
    this.kabelek.push(k);
    const fent = !pa.leallitva && !pb.leallitva;
    pa.fent = fent;
    pb.fent = fent;
    return k;
  }

  /** A porthoz csatlakozó kábel, vagy null. */
  kabelVege(eszkoz, port) {
    return this.kabelek.find((k) => (k.a.eszkoz === eszkoz && k.a.port === port) || (k.b.eszkoz === eszkoz && k.b.port === port)) || null;
  }

  /** A kábel túlsó vége: {eszkoz, port}, vagy null, ha nincs kábel. */
  szomszed(eszkoz, port) {
    // Logikai port (Port-channel / bond): a kötegelt tagok kábelének túlsó vége, szintén logikai portként.
    if (port.logikai) return logikaiSzomszed(this, eszkoz, port);
    const k = this.kabelVege(eszkoz, port);
    if (!k) return null;
    return k.a.eszkoz === eszkoz && k.a.port === port ? k.b : k.a;
  }

  /** Feliratkozás az eseményekre. Visszaad egy függvényt, amivel le lehet iratkozni. */
  figyel(fn) {
    this.figyelok.push(fn);
    return () => {
      this.figyelok = this.figyelok.filter((f) => f !== fn);
    };
  }

  /** @param {Object} e */
  esemeny(e) {
    for (const fn of this.figyelok.slice()) fn(e);
  }

  /** Időbélyeges konzolüzenet egy eszközön (a nézet a konzoljára írja). */
  naplo(eszkoz, uzenet) {
    // A PC-nek nincs konzolja; a RouterOS a link-üzeneteket csak a naplóba (/log) írja, a konzolra nem.
    // Juniper: a Cisco-alakú %-üzenetek nem valók ide (a Junos a naplófájlba ír, nem a konzolra).
    if (eszkoz.tipus === 'pc' || eszkoz.gyarto === 'juniper') return;
    const sor = esemenyNaplo(this, eszkoz, uzenet);
    if (sor) this.esemeny({ tipus: 'naplo', eszkoz, sor });
  }

  /**
   * Keret küldése egy porton. Ha a port nem működik, vagy nincs rajta kábel, a keret elvész.
   * @param {Object} eszkoz
   * @param {Object} port
   * @param {Object} keret
   */
  kuld(eszkoz, port, keret) {
    // Virtuális port: a switch saját IP-címének „kártyája” (mag/hid.js) – a keret a bridge-en belül marad.
    if (port.virtualis) return port.kuld(keret);
    if (!port.fent) return;
    // Logikai port: a hash szerint kiválasztott tagporton megy ki a keret.
    if (port.logikai) {
      port = tagValaszt(eszkoz, port, keret);
      if (!port) return;
    }
    const k = this.kabelVege(eszkoz, port);
    if (!k) return;
    if (eszkoz.tipus === 'switch' && !keret.tukor) {
      // SPAN-célport: csak a tükrözött másolatok mehetnek ki rajta.
      if (spanCelE(eszkoz, port.nev)) return;
      tukroz(this, eszkoz, port, keret, 'tx');
    }
    const tul = k.a.eszkoz === eszkoz && k.a.port === port ? k.b : k.a;
    // Duplex mismatch: a link fent van, de minden második keret elvész (ütközés / CRC-hiba), a számlálók nőnek.
    if (kezi(k.a.port, k.b.port) && keret.tipus !== 'stp' && keret.tipus !== 'vtp') {
      const lp = linkParam(k.a.port, k.b.port);
      if (lp.fent && lp.elteres) {
        k.elteresSzaml = (k.elteresSzaml || 0) + 1;
        if (k.elteresSzaml % 2 === 0) {
          const [felVeg, teljesVeg] = lp.a.duplex === 'half' ? [k.a.port, k.b.port] : [k.b.port, k.a.port];
          felVeg.szamlalok = felVeg.szamlalok || { crc: 0, kesoUtkozes: 0 };
          teljesVeg.szamlalok = teljesVeg.szamlalok || { crc: 0, kesoUtkozes: 0 };
          felVeg.szamlalok.kesoUtkozes += 1;
          teljesVeg.szamlalok.crc += 1;
          return this.eldob(eszkoz, port, keret, 'Duplex mismatch: a link két vége eltérő duplexszel dolgozik, ezért a keret ütközés / CRC-hiba miatt elveszett.');
        }
      }
    }
    if (k.keses && keret.adat && (keret.tipus === 'ipv4' || keret.tipus === 'ipv6')) {
      keret = { ...keret, adat: { ...keret.adat, keses: (keret.adat.keses || 0) + k.keses } };
    }
    const ido = this.kesleltetes * k.lassu;
    this.esemeny({ tipus: 'keret', honnan: { eszkoz, port }, hova: tul, keret, idotartam: ido });
    this.ora.utemez(ido, () => this.fogad(tul.eszkoz, tul.port, keret));
  }

  /** @private – egy keret megérkezett egy portra */
  fogad(eszkoz, port, keret) {
    if (!port.fent) return;
    if (eszkoz.tipus === 'switch') {
      if (keret.tukor) return tukorFogad(this, eszkoz, port, keret);
      if (spanCelE(eszkoz, port.nev)) return this.eldob(eszkoz, port, keret, `${eszkoz.hostname} ${port.rovid}: SPAN-célport – a ráérkező forgalmat a switch eldobja.`);
      tukroz(this, eszkoz, port, keret, 'rx');
    }
    // Kötegelt tagport: a keret a logikai porton érkezettnek számít (a nem kötegelt tag sima port marad).
    if (port.csatornaBe) {
      port = logikaiPort(eszkoz, port);
      if (!port.fent) return;
    }
    if (eszkoz.tipus === 'switch' && routoltPortE(eszkoz, port)) routerFogad(this, eszkoz, port, keret); // routolt port: a switch routerrésze kapja
    else if (eszkoz.tipus === 'switch' && eszkoz.gyarto === 'mikrotik') hidFogad(this, eszkoz, port, keret);
    else if (eszkoz.tipus === 'switch') kapcsoloFogad(this, eszkoz, port, keret);
    else if (eszkoz.tipus === 'router') routerFogad(this, eszkoz, port, keret);
    else vegpontFogad(this, eszkoz, port, keret);
  }

  /** Eldobott keret (a nézet egy jelet tesz ki, a tanuló láthatja, hol akadt el a csomag). */
  eldob(eszkoz, port, keret, ok) {
    this.esemeny({ tipus: 'eldobva', eszkoz, port, keret, ok });
  }

  /**
   * Egy port beállítása megváltozott (shutdown / no shutdown). Kiszámolja, működik-e a kábel,
   * és ha változott, kiírja a konzolüzeneteket – a valódi eszközhöz hasonló időzítéssel.
   */
  portValtozott(eszkoz, port) {
    const k = this.kabelVege(eszkoz, port);
    // Al-interfész: nincs saját kábele; a saját shutdownja csak a routing protokollokat érinti.
    if (port.al) {
      szomszedTorol(eszkoz, port.nev);
      ripPortValtozott(this, eszkoz, port);
      ospfPortValtozott(this, eszkoz);
      eigrpPortValtozott(this, eszkoz);
      bgpPortValtozott(this, eszkoz);
      fhrpPortValtozott(this, eszkoz);
      this.esemeny({ tipus: 'allapot' });
      return;
    }
    if (!k) {
      if (eszkoz.tipus === 'router') {
        if (port.tipus === 'Loopback') {
          const fent = !port.leallitva;
          if (fent !== port.fent) {
            port.fent = fent;
            if (fent) this.naplo(eszkoz, `%LINK-3-UPDOWN: Interface ${port.nev}, changed state to up`);
            this.naplo(eszkoz, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${port.nev}, changed state to ${fent ? 'up' : 'down'}`);
          }
        } else if (!port.leallitva) {
          this.naplo(eszkoz, `%LINK-3-UPDOWN: Interface ${port.nev}, changed state to down`);
        }
        ripPortValtozott(this, eszkoz, port);
        ospfPortValtozott(this, eszkoz);
        eigrpPortValtozott(this, eszkoz);
        bgpPortValtozott(this, eszkoz);
      fhrpPortValtozott(this, eszkoz);
      }
      this.esemeny({ tipus: 'allapot' });
      return;
    }
    for (const e of k.fuggo) this.ora.lemond(e);
    k.fuggo = [];
    const kell = !k.a.port.leallitva && !k.b.port.leallitva && !k.a.port.errdisabled && !k.b.port.errdisabled && linkParam(k.a.port, k.b.port).fent;
    const vegek = [k.a, k.b];
    const csatornaSzol = () => { for (const v of vegek) csatornaPortValtozott(this, v.eszkoz, v.port); };

    if (!kell) {
      if (k.a.port.fent) {
        for (const v of vegek) {
          v.port.fent = false;
          if (v.eszkoz.tipus === 'switch') {
            macTorolPort(v.eszkoz, v.port.nev);
            psLinkLe(v.eszkoz, v.port);
            stpPortValtozott(v.eszkoz, v.port);
            if (v.eszkoz.arpTabla) szomszedTorol(v.eszkoz, v.port.nev); // L3 switch: a routolt port szomszédai is elvesznek
          }
          if (v.eszkoz.tipus === 'router') {
            for (const al of alinterfeszek(v.eszkoz, v.port)) {
              szomszedTorol(v.eszkoz, al.nev);
              ripPortValtozott(this, v.eszkoz, al);
            }
            szomszedTorol(v.eszkoz, v.port.nev);
            ripPortValtozott(this, v.eszkoz, v.port);
            ospfPortValtozott(this, v.eszkoz);
            eigrpPortValtozott(this, v.eszkoz);
            bgpPortValtozott(this, v.eszkoz);
            fhrpPortValtozott(this, v.eszkoz);
          }
          // A túloldalon (ahol nem kapcsolták le) a fizikai link is leesik.
          if (!v.port.leallitva || v.eszkoz.gyarto === 'mikrotik') this.naplo(v.eszkoz, `%LINK-3-UPDOWN: Interface ${v.port.nev}, changed state to down`);
        }
        k.fuggo.push(this.ora.utemez(PROTOKOLL_LE_IDO, () => {
          for (const v of vegek) {
            this.naplo(v.eszkoz, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${v.port.nev}, changed state to down`);
          }
        }));
        csatornaSzol();
      }
      this.esemeny({ tipus: 'allapot' });
      return;
    }

    if (!k.a.port.fent) {
      k.fuggo.push(this.ora.utemez(LINK_FEL_IDO, () => {
        for (const v of vegek) this.naplo(v.eszkoz, `%LINK-3-UPDOWN: Interface ${v.port.nev}, changed state to up`);
      }));
      k.fuggo.push(this.ora.utemez(PROTOKOLL_FEL_IDO, () => {
        for (const v of vegek) {
          v.port.fent = true;
          this.naplo(v.eszkoz, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${v.port.nev}, changed state to up`);
        }
        if (k.a.eszkoz.tipus === 'switch') vtpTrunkValtozas(k.a.eszkoz, k.a.port);
        else if (k.b.eszkoz.tipus === 'switch') vtpTrunkValtozas(k.b.eszkoz, k.b.port);
        for (const v of vegek) if (v.eszkoz.tipus === 'switch') stpPortValtozott(v.eszkoz, v.port);
        csatornaSzol();
        for (const v of vegek) {
          if (v.eszkoz.tipus !== 'router') continue;
          ripPortValtozott(this, v.eszkoz, v.port);
          for (const al of alinterfeszek(v.eszkoz, v.port)) ripPortValtozott(this, v.eszkoz, al);
          ospfPortValtozott(this, v.eszkoz);
          eigrpPortValtozott(this, v.eszkoz);
          bgpPortValtozott(this, v.eszkoz);
            fhrpPortValtozott(this, v.eszkoz);
        }
        this.esemeny({ tipus: 'allapot' });
      }));
    }
    this.esemeny({ tipus: 'allapot' });
  }
}

/**
 * Kényelmi függvény a parancsoknak: ha az eszköz egy hálózatban van, szól neki a port
 * változásáról (egymagában álló switchnél – pl. a tesztekben – nem csinál semmit).
 */
export function portValtozott(eszkoz, port) {
  if (eszkoz.halozat) eszkoz.halozat.portValtozott(eszkoz, port);
}

/** A kábel túlsó vége (vagy null), hálózat nélkül is hívható. */
export function szomszed(eszkoz, port) {
  return eszkoz.halozat ? eszkoz.halozat.szomszed(eszkoz, port) : null;
}

/** Az aktuális szimulált idő (hálózat nélkül 0). */
export function most(eszkoz) {
  return eszkoz.halozat ? eszkoz.halozat.ora.ido : 0;
}
