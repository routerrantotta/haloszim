/**
 * Feszítőfa-protokoll (STP): 802.1D (PVST+ / STP), 802.1w (Rapid PVST+ / RSTP) és 802.1s (MST / MSTP),
 * gyártófüggetlenül. A Cisco (src/gyartok/ios) és a MikroTik (src/gyartok/routeros) parancssora is ennek
 * a beállításait (sw.stp) módosítja; a kapcsolók (kapcsolas.js, hid.js) innen kérdezik, melyik port melyik
 * VLAN-ban továbbíthat (stpAllapot).
 *
 * A működés NEM számolt eredmény, hanem a valódi protokoll: a switchek BPDU-kat (keret.tipus === 'stp')
 * küldenek egymásnak a szimulált órán, és mindegyik maga dönti el, ki a gyökérhíd, melyik a gyökérport,
 * és mely portok kapnak „kijelölt” vagy „alternatív” szerepet.
 *
 * Példány (instancia) = egy fa. PVST+/Rapid PVST+: VLAN-onként egy ('v10'); RSTP/STP: egyetlen közös ('c0');
 * MST/MSTP: a régió példányai ('m0' = IST/CIST, 'm1' …). A BPDU egy keretben viszi a példányok rekordjait.
 *
 * Port állapotai: 'blk' (blokkolt/discarding), 'lis' (listening), 'lrn' (learning), 'fwd' (továbbít).
 * Szerepek: 'gyoker', 'kijelolt', 'alternativ', 'tartalek', 'letiltva'.
 *
 * Szándékos egyszerűsítések (docs/forrasok.md „STP”): az idő 1 s-os rácsra esik; a BPDU „message age” nincs
 * (a tárolt információ 6 s (RSTP) vagy 20 s (STP) után jár le); a topológiaváltozás (TC) a MAC-táblát
 * teljesen törli; az MST-régió határán a MSTI-k a CIST szerepét követik; PVST+ és MST között csak a VLAN 1
 * (CST) cserél információt; a kapcsolók nem továbbítják az STP-keretet (nincs „STP nélküli” átengedés).
 */

import { SZORAS } from './ethernet.js';
import { uzemmod } from './kapcsolas.js';

/** A BPDU-k küldési ideje (hello). */
export const HELLO = 2000;
/** A tárolt BPDU élettartama klasszikus STP-ben (max age). */
export const MAX_KOR = 20000;
/** Forward delay: a listening és a learning állapot hossza. */
export const ELORE_KESLELTETES = 15000;
/** Az STP-keretek célcíme (a valódi: 01-80-C2-00-00-00). */
export const STP_CIM = '0180c2000000';

const FUT = new WeakMap();

/** A switch futási (nem konfigurációs) STP-adatai. */
function fut(sw) {
  let f = FUT.get(sw);
  if (!f) {
    f = { pelok: new Map(), port: {}, latott: new Map(), kuldFuggo: false, tickInditva: false };
    FUT.set(sw, f);
  }
  return f;
}

/**
 * Új, gyári STP-beállítás. Cisco: PVST+ (gyári), MikroTik: RSTP (gyári).
 * @param {'cisco'|'mikrotik'} gyarto
 */
export function ujStp(gyarto) {
  const mt = gyarto === 'mikrotik';
  return {
    /** Fut-e az STP-szimuláció ezen a switchen (a feladat kapcsolja be; a régi feladatokban nem fut). */
    aktiv: false,
    /** Cisco: 'pvst' | 'rapid-pvst' | 'mst'; MikroTik: 'none' | 'stp' | 'rstp' | 'mstp'. */
    mod: mt ? 'rstp' : 'pvst',
    /** MikroTik: a híd (bridge) prioritása. */
    prio: 0x8000,
    /** Cisco: VLAN → alap prioritás (alapból 32768). */
    vlanPrio: {},
    /** Cisco MST: példány → alap prioritás. */
    mstPrio: {},
    /** Cisco MST-konfiguráció: név, revízió, példány → VLAN-számok. */
    mst: { nev: '', revizio: 0, peldanyok: {} },
    /** MikroTik MSTP: region-name, region-revision. */
    regio: { nev: '', revizio: 0 },
    /** MikroTik MSTP példányai: { id, vlanok: '10,20', prio }. */
    mstiK: [],
    portfastAlap: false,
    bpduguardAlap: false,
    bpdufilterAlap: false,
    /** Cisco: 'rovid' | 'hosszu' (alapból a módtól függ: MST-nél hosszú). */
    koltsegMod: null,
    /** Cisco: errdisable recovery. */
    errdisable: { bpduguard: false, idokoz: 300 },
    /** Portonkénti beállítás: nev → { portfast, edge, bpduguard, bpdufilter, rootguard, loopguard, koltseg, vlanKoltseg, mstKoltseg, belsoKoltseg, portPrio, linkTipus }. */
    portok: {},
  };
}

/** Egy port STP-beállításai (létrehozza, ha még nincs). */
export function portCfg(sw, nev) {
  if (!sw.stp.portok[nev]) sw.stp.portok[nev] = {};
  return sw.stp.portok[nev];
}

// ---------------------------------------------------------------------------
// Segédek
// ---------------------------------------------------------------------------

const ido = (sw) => (sw.halozat ? sw.halozat.ora.ido : 0);
const mt = (sw) => sw.gyarto === 'mikrotik';

/** Azonosító (BID) összehasonlítása: negatív, ha a kisebb (jobb). */
function bidHasonlit(a, b) {
  return a.prio - b.prio || (a.mac < b.mac ? -1 : a.mac > b.mac ? 1 : 0);
}

/** Két prioritásvektor összehasonlítása: negatív, ha az `a` a jobb (kisebb). */
export function vektorHasonlit(a, b) {
  return bidHasonlit(a.root, b.root) || a.cost - b.cost || bidHasonlit(a.des, b.des) || a.desPort - b.desPort || (a.rcv || 0) - (b.rcv || 0);
}

/** „10,20,30-35” → [10, 20, 30, …, 35]; hibás alaknál null. */
export function vlanLista(szoveg) {
  const ki = [];
  for (const resz of String(szoveg).split(',')) {
    const m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(resz.trim());
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    if (a < 1 || b > 4094 || b < a) return null;
    for (let v = a; v <= b; v++) if (!ki.includes(v)) ki.push(v);
  }
  return ki.sort((x, y) => x - y);
}

/** Számlista tömörítve: [10,11,12,20] → "10-12,20". */
export function vlanSzoveg(lista) {
  const l = [...lista].sort((a, b) => a - b);
  const ki = [];
  for (let i = 0; i < l.length; i++) {
    let j = i;
    while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++;
    ki.push(j > i + 1 ? `${l[i]}-${l[j]}` : j === i + 1 ? `${l[i]},${l[j]}` : String(l[i]));
    i = j;
  }
  return ki.join(',');
}

function vlanAktivCisco(sw, v) {
  const x = sw.vlanok[v];
  return !!x && x.tamogatott !== false;
}

/** A híd MAC-címe (a BID része). */
function bidMac(sw) {
  if (mt(sw)) return (sw.hidak[0] && sw.hidak[0].mac) || sw.mac;
  return sw.mac;
}

/** Részt vesz-e a port az STP-ben (bridge-tag / nem routolt port). */
function resztVesz(sw, p) {
  if (p.csatornaBe) return false; // a kötegelt tag helyett a logikai port (Port-channel / bond) vesz részt
  if (p.logikai && !p.fent) return false;
  if (mt(sw)) {
    const hp = sw.hidPortok.find((x) => x.interfesz === p.nev && !x.letiltva);
    return !!hp && !!sw.hidak.find((h) => h.nev === hp.hid && !h.letiltva);
  }
  return !p.routed;
}

const mukodo = (sw, p) => !!p && p.fent && !p.leallitva && resztVesz(sw, p);

// ---------------------------------------------------------------------------
// MST-régió
// ---------------------------------------------------------------------------

/** VLAN → példány az MST-ben (a nem felsorolt VLAN-ok a 0-ban vannak). */
export function mstTerkep(sw) {
  const t = new Map();
  if (mt(sw)) {
    for (const m of sw.stp.mstiK) for (const v of vlanLista(m.vlanok) || []) t.set(v, m.id);
  } else {
    for (const [id, lista] of Object.entries(sw.stp.mst.peldanyok)) for (const v of lista) t.set(v, Number(id));
  }
  return t;
}

/** A régió neve és revíziója. */
export function mstRegio(sw) {
  return mt(sw) ? { nev: sw.stp.regio.nev, revizio: sw.stp.regio.revizio } : { nev: sw.stp.mst.nev, revizio: sw.stp.mst.revizio };
}

/** A régió „ujjlenyomata”: név, revízió és a VLAN-térkép digestje (ez dönti el, ugyanabban a régióban van-e két switch). */
export function mstRegioAzon(sw) {
  const r = mstRegio(sw);
  return `${r.nev}|${r.revizio}|${mstDigest(mstTerkep(sw))}`;
}

// --- MD5 (az MST-digesthez; a valódi eszköz is HMAC-MD5-öt használ a VLAN–példány táblán) ---
function md5(bajtok) {
  const K = [];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const hossz = bajtok.length;
  const kitoltott = new Uint8Array(((hossz + 8) >> 6 << 6) + 64);
  kitoltott.set(bajtok);
  kitoltott[hossz] = 0x80;
  const dv = new DataView(kitoltott.buffer);
  dv.setUint32(kitoltott.length - 8, (hossz * 8) >>> 0, true);
  dv.setUint32(kitoltott.length - 4, Math.floor(hossz / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let o = 0; o < kitoltott.length; o += 64) {
    const M = [];
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(o + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const ki = new Uint8Array(16);
  const kv = new DataView(ki.buffer);
  kv.setUint32(0, a0, true); kv.setUint32(4, b0, true); kv.setUint32(8, c0, true); kv.setUint32(12, d0, true);
  return ki;
}

function hmacMd5(kulcs, uzenet) {
  const blokk = new Uint8Array(64);
  blokk.set(kulcs);
  const ipad = blokk.map((b) => b ^ 0x36);
  const opad = blokk.map((b) => b ^ 0x5c);
  const bel = new Uint8Array(64 + uzenet.length);
  bel.set(ipad); bel.set(uzenet, 64);
  const h1 = md5(bel);
  const ki = new Uint8Array(64 + 16);
  ki.set(opad); ki.set(h1, 64);
  return md5(ki);
}

/** Az MST-konfiguráció digestje (32 hexa számjegy, nagybetűvel): a 4096 elemű VLAN → példány táblából. */
export function mstDigest(terkep) {
  const tabla = new Uint8Array(8192);
  for (const [v, id] of terkep) {
    tabla[v * 2] = id >> 8;
    tabla[v * 2 + 1] = id & 0xff;
  }
  const kulcs = Uint8Array.from('13AC06A62E47FD51F95D2BA243CD0346'.match(/../g).map((x) => parseInt(x, 16)));
  return Array.from(hmacMd5(kulcs, tabla)).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

// ---------------------------------------------------------------------------
// Beállítások kiértékelése (egy porton, egy példányban)
// ---------------------------------------------------------------------------

/** A mód „családja”: klasszikus (stp), gyors (rstp) vagy többpéldányos (mst). */
export function csalad(mod) {
  if (mod === 'rapid-pvst' || mod === 'rstp') return 'rapid';
  if (mod === 'mst' || mod === 'mstp') return 'mst';
  if (mod === 'pvst' || mod === 'stp') return 'klasszikus';
  return 'nincs';
}

/** Gyors (rapid) módban van-e a switch (RSTP-képes). */
const gyorsMod = (sw) => csalad(sw.stp.mod) !== 'klasszikus' && csalad(sw.stp.mod) !== 'nincs';

/** A port PortFast/edge beállítása (a konfigurációból, a BPDU-figyelés nélkül). */
export function edgeBeallitva(sw, p) {
  const c = sw.stp.portok[p.nev] || {};
  if (mt(sw)) return c.edge === 'igen' || (c.edge === undefined || c.edge === 'auto');
  if (c.portfast !== undefined) return c.portfast;
  return sw.stp.portfastAlap && p.mod === 'access';
}

/** A port ténylegesen edge-e (PortFast működik): beállítva és még nem érkezett rá BPDU. */
export function edgeMukodik(sw, p) {
  const c = sw.stp.portok[p.nev] || {};
  if (mt(sw) && c.edge === 'nem') return false;
  const r = fut(sw).port[p.nev];
  return edgeBeallitva(sw, p) && !(r && r.bpduLatott);
}

/** BPDU Guard érvényes-e a porton (Cisco: interfész-szintű, vagy a globális alap PortFast-os portokon; MikroTik: bpdu-guard). */
export function bpduguardBe(sw, p) {
  const c = sw.stp.portok[p.nev] || {};
  if (c.bpduguard !== undefined) return c.bpduguard;
  return !mt(sw) && sw.stp.bpduguardAlap && edgeBeallitva(sw, p);
}

/** BPDU Filter érvényes-e a porton. */
export function bpdufilterBe(sw, p) {
  const c = sw.stp.portok[p.nev] || {};
  if (c.bpdufilter !== undefined) return c.bpdufilter;
  return !mt(sw) && sw.stp.bpdufilterAlap && edgeBeallitva(sw, p);
}

/** Port sebessége Mbit/s-ban (a költség számításához). */
function sebesseg(p) {
  if (p.logikai) return p.osszSebesseg || 100;
  if (p.tipus === 'FastEthernet') return 100;
  if (p.tipus === 'sfp-sfpplus' || p.tipus === 'xe') return 10000;
  return 1000;
}

/** Útköltség a porton az adott példányban. */
export function portKoltseg(sw, p, pel, pp) {
  const c = sw.stp.portok[p.nev] || {};
  const st = sw.stp;
  if (mt(sw)) {
    const kulso = csalad(st.mod) !== 'mst' || (pp && pp.hatar);
    if (kulso) return c.koltseg !== undefined ? c.koltseg : 10;
    return c.belsoKoltseg !== undefined ? c.belsoKoltseg : 10;
  }
  if (pel.tip === 'vlan' && c.vlanKoltseg && c.vlanKoltseg[pel.id] !== undefined) return c.vlanKoltseg[pel.id];
  if (pel.tip === 'mst' && c.mstKoltseg && c.mstKoltseg[pel.id] !== undefined) return c.mstKoltseg[pel.id];
  if (c.koltseg !== undefined) return c.koltseg;
  const hosszu = (st.koltsegMod || (csalad(st.mod) === 'mst' ? 'hosszu' : 'rovid')) === 'hosszu';
  const mbit = sebesseg(p);
  if (hosszu) return Math.max(1, Math.round(20000000 / mbit));
  if (p.logikai) return mbit >= 10000 ? 2 : mbit >= 2000 ? 3 : mbit >= 1000 ? 4 : mbit >= 400 ? 9 : mbit >= 200 ? 12 : mbit >= 100 ? 19 : 100;
  return mbit >= 10000 ? 2 : mbit >= 1000 ? 4 : mbit >= 100 ? 19 : 100;
}

/** A híd azonosítója (BID) egy példányban. */
export function sajatBid(sw, pel) {
  const st = sw.stp;
  let prio;
  if (mt(sw)) {
    if (pel.tip === 'mst' && pel.id > 0) {
      const m = st.mstiK.find((x) => x.id === pel.id);
      prio = (m && m.prio !== undefined ? m.prio : st.prio) + pel.id;
    } else prio = st.prio + (pel.tip === 'mst' ? 0 : 0);
  } else if (pel.tip === 'vlan') prio = (st.vlanPrio[pel.id] !== undefined ? st.vlanPrio[pel.id] : 32768) + pel.id;
  else prio = (st.mstPrio[pel.id] !== undefined ? st.mstPrio[pel.id] : 32768) + pel.id;
  return { prio, mac: bidMac(sw) };
}

/** A port azonosítója (prioritás.sorszám) – számként: prioritás * 256 + sorszám. */
function portAzon(sw, p, idx) {
  const c = sw.stp.portok[p.nev] || {};
  const pr = c.portPrio !== undefined ? c.portPrio : 128;
  return pr * 256 + idx + 1;
}

// ---------------------------------------------------------------------------
// Példányok felépítése
// ---------------------------------------------------------------------------

function peldanyTerv(sw) {
  const st = sw.stp;
  if (!st.aktiv) return [];
  switch (st.mod) {
    case 'pvst':
    case 'rapid-pvst':
      return Object.keys(sw.vlanok).map(Number).filter((v) => vlanAktivCisco(sw, v)).sort((a, b) => a - b)
        .map((v) => ({ kulcs: `v${v}`, tip: 'vlan', id: v }));
    case 'stp':
    case 'rstp':
      return [{ kulcs: 'c0', tip: 'cst', id: 0 }];
    case 'mst':
    case 'mstp': {
      const idk = new Set([0, ...mstTerkep(sw).values()]);
      return [...idk].sort((a, b) => a - b).map((id) => ({ kulcs: `m${id}`, tip: 'mst', id }));
    }
    default:
      return [];
  }
}

/** Melyik példányba tartozik egy VLAN (a kulcsa), vagy null, ha nincs (pl. nem létező VLAN, STP kikapcsolva). */
export function stpKulcsVlanra(sw, vlan) {
  const st = sw.stp;
  if (!st || !st.aktiv) return null;
  switch (st.mod) {
    case 'pvst':
    case 'rapid-pvst':
      return vlan !== null && vlan !== undefined && vlanAktivCisco(sw, vlan) ? `v${vlan}` : null;
    case 'stp':
    case 'rstp':
      return 'c0';
    case 'mst':
    case 'mstp': {
      const id = vlan === null || vlan === undefined ? 0 : mstTerkep(sw).get(vlan) || 0;
      return `m${id}`;
    }
    default:
      return null;
  }
}

function ujPelPort(p, idx, sw) {
  return {
    nev: p.nev, azon: portAzon(sw, p, idx), idx, szerep: 'letiltva', allapot: 'blk', kapott: null,
    javasol: false, megegyezesKuld: false, idozito: null, rootInk: false, rootInkLejar: 0, loopInk: false, hatar: false, rapidTars: false,
  };
}

/** A példányok és a portjaik összehangolása a konfigurációval (a régi állapotot megtartja, ahol lehet). */
function epit(sw) {
  const f = fut(sw);
  const terv = peldanyTerv(sw);
  const kulcsok = new Set(terv.map((t) => t.kulcs));
  for (const [k, pel] of f.pelok) {
    if (!kulcsok.has(k)) {
      for (const pp of pel.portok.values()) idozitoTorol(sw, pp);
      f.pelok.delete(k);
    }
  }
  for (const t of terv) {
    let pel = f.pelok.get(t.kulcs);
    if (!pel) {
      pel = { ...t, portok: new Map(), gyoker: null, gyokerPort: null, tcIdo: 0 };
      f.pelok.set(t.kulcs, pel);
    }
    sw.portok.forEach((p, idx) => {
      if (!resztVesz(sw, p)) {
        const regi = pel.portok.get(p.nev);
        if (regi) {
          idozitoTorol(sw, regi);
          pel.portok.delete(p.nev);
        }
        return;
      }
      if (!pel.portok.has(p.nev)) pel.portok.set(p.nev, ujPelPort(p, idx, sw));
      else pel.portok.get(p.nev).azon = portAzon(sw, p, idx);
    });
  }
  for (const p of sw.portok) if (!f.port[p.nev]) f.port[p.nev] = { bpduLatott: false };
}

function idozitoTorol(sw, pp) {
  if (pp.idozito && sw.halozat) sw.halozat.ora.lemond(pp.idozito);
  pp.idozito = null;
}

function idozitoAllit(sw, pp, ms, fn) {
  idozitoTorol(sw, pp);
  pp.idozito = sw.halozat.ora.utemez(ms, () => {
    pp.idozito = null;
    fn();
  });
}

// ---------------------------------------------------------------------------
// A szerepek kiszámítása
// ---------------------------------------------------------------------------

function portObj(sw, nev) {
  return sw.portok.find((p) => p.nev === nev);
}

/** Egy port az adott példányban gyors (RSTP) módon működik-e: a switch gyors módban van, és a szomszéd is. */
function gyorsPort(sw, pp) {
  return gyorsMod(sw) && !(pp.kapott && !pp.kapott.rapid);
}

function ujraszamol(h, sw, pel) {
  const sajat = sajatBid(sw, pel);
  const most = ido(sw);
  const regi = new Map([...pel.portok].map(([n, pp]) => [n, pp.szerep]));
  const ismert = (k) => k.v.des.mac === sajat.mac && k.v.des.prio === sajat.prio;
  let legjobb = { root: sajat, cost: 0, des: sajat, desPort: 0, rcv: 0 };
  let gyokerPp = null;
  for (const pp of pel.portok.values()) {
    const p = portObj(sw, pp.nev);
    if (!mukodo(sw, p)) {
      pp.kapott = null;
      continue;
    }
    if (pp.kapott && pp.kapott.lejar <= most) kapottLejart(h, sw, pel, pp);
    if (!pp.kapott || pp.rootInk || pp.loopInk || ismert(pp.kapott)) continue;
    const k = pp.kapott.v;
    const v = { root: k.root, cost: k.cost + portKoltseg(sw, p, pel, pp), des: k.des, desPort: k.desPort, rcv: pp.azon };
    if (vektorHasonlit(v, legjobb) < 0) {
      legjobb = v;
      gyokerPp = pp;
    }
  }
  pel.gyoker = legjobb;
  pel.gyokerPort = gyokerPp ? gyokerPp.nev : null;
  for (const pp of pel.portok.values()) {
    const p = portObj(sw, pp.nev);
    if (!mukodo(sw, p)) pp.szerep = 'letiltva';
    else if (pp === gyokerPp) pp.szerep = 'gyoker';
    else if (pp.loopInk) pp.szerep = 'alternativ';
    else if (!pp.kapott || pp.rootInk) pp.szerep = 'kijelolt';
    else if (ismert(pp.kapott)) pp.szerep = 'tartalek';
    else {
      const pv = { root: legjobb.root, cost: legjobb.cost, des: sajat, desPort: pp.azon };
      pp.szerep = vektorHasonlit(pv, pp.kapott.v) <= 0 ? 'kijelolt' : 'alternativ';
    }
  }
  // MST: a régió határán a MSTI-k a CIST (m0) szerepét követik.
  if (pel.tip === 'mst' && pel.id > 0) {
    const m0 = fut(sw).pelok.get('m0');
    if (m0) {
      for (const pp of pel.portok.values()) {
        const x = m0.portok.get(pp.nev);
        if (x && x.hatar && pp.szerep !== 'letiltva') {
          pp.szerep = x.szerep === 'gyoker' ? 'gyoker' : x.szerep === 'kijelolt' ? 'kijelolt' : 'alternativ';
          pp.hatar = true;
        } else pp.hatar = false;
      }
    }
  }
  const valtozott = [];
  for (const pp of pel.portok.values()) {
    if (regi.get(pp.nev) !== pp.szerep) valtozott.push(pp);
    szerepAllapot(h, sw, pel, pp, regi.get(pp.nev));
  }
  if (valtozott.length) kuldesIgeny(h, sw);
}

/** A tárolt információ lejárt: törölni kell; Loop Guard esetén a port „loop-inconsistent” lesz. */
function kapottLejart(h, sw, pel, pp) {
  const p = portObj(sw, pp.nev);
  const c = sw.stp.portok[pp.nev] || {};
  pp.kapott = null;
  if (c.loopguard && (pp.szerep === 'gyoker' || pp.szerep === 'alternativ') && !pp.loopInk) {
    pp.loopInk = true;
    h.naplo(sw, `%SPANTREE-2-LOOPGUARD_BLOCK: Loop guard blocking port ${p.nev} on ${pelNev(pel)}.`);
  }
}

function pelNev(pel) {
  return pel.tip === 'vlan' ? `VLAN${String(pel.id).padStart(4, '0')}` : pel.tip === 'mst' ? `MST${pel.id}` : 'CST';
}

// ---------------------------------------------------------------------------
// Állapotváltások
// ---------------------------------------------------------------------------

function allapotVaslt(h, sw, pel, pp, uj) {
  if (pp.allapot === uj) return;
  const regi = pp.allapot;
  pp.allapot = uj;
  const p = portObj(sw, pp.nev);
  if ((regi === 'fwd' || uj === 'fwd') && !edgeMukodik(sw, p)) tcJelez(h, sw, pel);
  h.esemeny({ tipus: 'allapot' });
}

/** Topológiaváltozás: a MAC-tábla törlése és a TC-jelzés a BPDU-kban. */
function tcJelez(h, sw, pel) {
  const most = ido(sw);
  sw.macTabla = (sw.macTabla || []).filter((b) => b.statikus);
  const tartam = gyorsMod(sw) ? 2 * HELLO + 1000 : MAX_KOR + ELORE_KESLELTETES;
  pel.tcIdo = Math.max(pel.tcIdo, most + tartam);
  kuldesIgeny(h, sw);
}

/** A szerep megváltozása után a port állapotának igazítása (blokkolás, vagy az előrehaladás elindítása). */
function szerepAllapot(h, sw, pel, pp, regiSzerep) {
  const p = portObj(sw, pp.nev);
  const uj = pp.szerep;
  if (uj === 'letiltva') {
    idozitoTorol(sw, pp);
    pp.javasol = false;
    pp.megegyezesKuld = false;
    allapotVaslt(h, sw, pel, pp, 'blk');
    return;
  }
  if (uj === 'alternativ' || uj === 'tartalek') {
    idozitoTorol(sw, pp);
    pp.javasol = false;
    allapotVaslt(h, sw, pel, pp, 'blk');
    return;
  }
  if (pp.rootInk || pp.loopInk) {
    idozitoTorol(sw, pp);
    allapotVaslt(h, sw, pel, pp, 'blk');
    return;
  }
  // gyoker vagy kijelolt
  if (pp.allapot === 'fwd') {
    // Edge-ből nem-edge lett (BPDU érkezett): újra kell egyeztetni.
    if (uj === 'kijelolt' && !edgeMukodik(sw, p) && pp.edgeVolt) {
      pp.edgeVolt = false;
      allapotVaslt(h, sw, pel, pp, 'blk');
      pp.javasol = true;
      eloreInditas(h, sw, pel, pp);
    } else if (uj === 'gyoker' && regiSzerep !== 'gyoker' && gyorsPort(sw, pp)) {
      szinkron(h, sw, pel, pp);
    }
    return;
  }
  if (pp.idozito && regiSzerep === uj) return;
  eloreInditas(h, sw, pel, pp);
}

/** Egy blokkolt, de forgalmazhatna port elindul a továbbítás felé. */
function eloreInditas(h, sw, pel, pp) {
  const p = portObj(sw, pp.nev);
  idozitoTorol(sw, pp);
  if (pp.szerep === 'kijelolt' && edgeMukodik(sw, p)) {
    pp.edgeVolt = true;
    allapotVaslt(h, sw, pel, pp, 'fwd');
    return;
  }
  if (pp.szerep === 'gyoker' && gyorsPort(sw, pp) && pp.kapott && pp.kapott.rapid) {
    // Gyors (RSTP) gyökérport: a többi kijelölt portot blokkolja, majd azonnal továbbít.
    szinkron(h, sw, pel, pp);
    allapotVaslt(h, sw, pel, pp, 'fwd');
    return;
  }
  if (pp.szerep === 'kijelolt' && gyorsPort(sw, pp)) {
    allapotVaslt(h, sw, pel, pp, 'blk');
    pp.javasol = true;
    kuldesIgeny(h, sw);
  } else if (pp.allapot === 'blk') {
    allapotVaslt(h, sw, pel, pp, 'lis');
  }
  // Tartalék: ha nem jön megegyezés, az időzítők viszik végig (listening → learning → forwarding).
  const lepcso = () => {
    if (pp.szerep !== 'kijelolt' && pp.szerep !== 'gyoker') return;
    if (pp.allapot === 'blk' || pp.allapot === 'lis') {
      allapotVaslt(h, sw, pel, pp, 'lrn');
      idozitoAllit(sw, pp, ELORE_KESLELTETES, lepcso);
    } else if (pp.allapot === 'lrn') {
      pp.javasol = false;
      allapotVaslt(h, sw, pel, pp, 'fwd');
    }
  };
  idozitoAllit(sw, pp, ELORE_KESLELTETES, lepcso);
}

/** Szinkronizálás: a többi (nem edge) kijelölt port blokkol, és maga is javaslatot küld. */
function szinkron(h, sw, pel, gyokerPp) {
  for (const q of pel.portok.values()) {
    if (q === gyokerPp || q.szerep !== 'kijelolt') continue;
    const qp = portObj(sw, q.nev);
    if (edgeMukodik(sw, qp) || q.allapot === 'blk') continue;
    idozitoTorol(sw, q);
    allapotVaslt(h, sw, pel, q, 'blk');
    q.javasol = true;
    eloreInditas(h, sw, pel, q);
  }
}

// ---------------------------------------------------------------------------
// BPDU küldése és fogadása
// ---------------------------------------------------------------------------

/** A BPDU-küldés azonnali kérése (több változás egy küldésben). */
function kuldesIgeny(h, sw) {
  const f = fut(sw);
  if (f.kuldFuggo) return;
  f.kuldFuggo = true;
  h.ora.utemez(0, () => {
    f.kuldFuggo = false;
    mindKuld(h, sw);
  });
}

function rekord(sw, pel, pp, megegyezes) {
  const most = ido(sw);
  return {
    tip: pel.tip, id: pel.id, kulcs: pel.kulcs,
    root: pel.gyoker.root, cost: pel.gyoker.cost, des: sajatBid(sw, pel), desPort: pp.azon,
    szerep: pp.szerep, javasol: pp.szerep === 'kijelolt' && pp.javasol, megegyezes: !!megegyezes,
    tc: pel.tcIdo > most, tanul: pp.allapot === 'lrn' || pp.allapot === 'fwd', tovabbit: pp.allapot === 'fwd',
  };
}

/** Egy portról elküldi a BPDU-t: a kijelölt szerepű példányok rekordjait (és a függő megegyezéseket). */
function portKuld(h, sw, p) {
  if (!mukodo(sw, p) || bpdufilterBe(sw, p)) return;
  const f = fut(sw);
  const rekordok = [];
  for (const pel of f.pelok.values()) {
    const pp = pel.portok.get(p.nev);
    if (!pp || !pel.gyoker) continue;
    if (pp.szerep === 'kijelolt' && !pp.rootInk) rekordok.push(rekord(sw, pel, pp, false));
    else if (pp.megegyezesKuld) {
      rekordok.push(rekord(sw, pel, pp, true));
      pp.megegyezesKuld = false;
    }
  }
  if (!rekordok.length) return;
  const csal = csalad(sw.stp.mod);
  const keret = {
    tipus: 'stp', azon: 0, forrasMac: p.mac || sw.mac, celMac: STP_CIM,
    mod: sw.stp.mod, verzio: csal === 'klasszikus' ? 0 : csal === 'rapid' ? 2 : 3,
    kuldo: sw.hostname, peldanyok: rekordok,
  };
  if (csal === 'mst') keret.regio = { ...mstRegio(sw), digest: mstDigest(mstTerkep(sw)) };
  h.kuld(sw, p, keret);
}

function mindKuld(h, sw) {
  if (!sw.stp.aktiv || sw.stp.mod === 'none') return;
  for (const p of sw.portok) portKuld(h, sw, p);
}

/**
 * Melyik példányhoz tartozik a beérkezett rekord ezen a switchen, és külső (régióhatáron túli) információ-e.
 * @returns {{pel: Object, kulso: boolean}|null}
 */
function celPeldany(sw, p, keret, rek) {
  const f = fut(sw);
  const sajat = csalad(sw.stp.mod);
  const kuldo = csalad(keret.mod);
  const bejon = (kulcs) => f.pelok.get(kulcs) || null;
  if (sajat === 'mst') {
    if (kuldo === 'mst') {
      const azonos = keret.regio && keret.regio.nev === mstRegio(sw).nev && keret.regio.revizio === mstRegio(sw).revizio
        && keret.regio.digest === mstDigest(mstTerkep(sw));
      if (azonos) return bejon(`m${rek.id}`) ? { pel: bejon(`m${rek.id}`), kulso: false } : null;
      return rek.id === 0 && bejon('m0') ? { pel: bejon('m0'), kulso: true } : null;
    }
    // PVST+ / RSTP szomszéd: csak a közös (CST) fa – a VLAN 1 rekordja, illetve az egyetlen példány.
    if (rek.tip === 'vlan' && rek.id !== 1) return null;
    return bejon('m0') ? { pel: bejon('m0'), kulso: true } : null;
  }
  if (sajat === 'rapid' || sajat === 'klasszikus') {
    if (rek.tip === 'vlan') {
      if (sw.stp.mod === 'rstp' || sw.stp.mod === 'stp') return rek.id === 1 && bejon('c0') ? { pel: bejon('c0'), kulso: false } : null;
      // PVST+ ↔ PVST+: azonos VLAN; a port csak akkor viszi, ha trunk, vagy a VLAN az access VLAN-ja.
      const pel = bejon(`v${rek.id}`);
      if (!pel) return null;
      if (uzemmod(sw, p) !== 'trunk' && p.accessVlan !== rek.id) return null;
      return { pel, kulso: false };
    }
    // RSTP / MST szomszéd: közös fa. PVST+ switchen ez a VLAN 1.
    if (rek.id !== 0) return null;
    if (sw.stp.mod === 'rstp' || sw.stp.mod === 'stp') return bejon('c0') ? { pel: bejon('c0'), kulso: false } : null;
    return bejon('v1') ? { pel: bejon('v1'), kulso: true } : null;
  }
  return null;
}

/** Egy BPDU (STP-keret) megérkezett egy portra. */
export function stpFogad(h, sw, port, keret) {
  const st = sw.stp;
  if (!st || !st.aktiv || st.mod === 'none' || !mukodo(sw, port)) return;
  const f = fut(sw);
  if (bpdufilterBe(sw, port)) return;
  const r = f.port[port.nev] || (f.port[port.nev] = { bpduLatott: false });
  if (bpduguardBe(sw, port)) return errDisable(h, sw, port, 'bpduguard');
  // Ha a porton PortFast/edge volt, BPDU-t kapva megszűnik (és a port újra tárgyal).
  if (!r.bpduLatott && edgeBeallitva(sw, port)) {
    r.bpduLatott = true;
    for (const pel of f.pelok.values()) {
      const pp = pel.portok.get(port.nev);
      if (pp && pp.allapot === 'fwd') pp.edgeVolt = true;
    }
  }
  r.bpduLatott = true;
  const most = ido(sw);
  const modositott = new Set();
  const cel = [];
  for (const rek of keret.peldanyok) {
    const c = celPeldany(sw, port, keret, rek);
    if (c) cel.push({ ...c, rek });
  }
  for (const { pel, kulso, rek } of cel) {
    const pp = pel.portok.get(port.nev);
    if (!pp) continue;
    pp.hatar = kulso;
    pp.rapidTars = keret.verzio >= 2;
    const uj = {
      v: { root: rek.root, cost: rek.cost, des: rek.des, desPort: rek.desPort },
      ido: most, rapid: keret.verzio >= 2 && gyorsMod(sw),
      lejar: most + (keret.verzio >= 2 && gyorsMod(sw) ? 3 * HELLO : MAX_KOR), szerep: rek.szerep,
    };
    const regi = pp.kapott;
    const ugyanaz = regi && regi.v.des.mac === uj.v.des.mac && regi.v.desPort === uj.v.desPort;
    // Loop Guard: újra jön BPDU → a port visszaáll.
    if (pp.loopInk) {
      pp.loopInk = false;
      h.naplo(sw, `%SPANTREE-2-LOOPGUARD_UNBLOCK: Loop guard unblocking port ${port.nev} on ${pelNev(pel)}.`);
    }
    if (pp.rootInk) {
      // Root Guard: addig blokkol, amíg jobb (gyökérnek kijáró) BPDU-k jönnek.
      if (vektorHasonlit({ ...uj.v, cost: uj.v.cost + portKoltseg(sw, port, pel, pp) }, pel.gyoker) < 0) {
        pp.rootInkLejar = most + 2 * HELLO + 1000;
      } else if (pp.rootInkLejar <= most) {
        pp.rootInk = false;
        h.naplo(sw, `%SPANTREE-2-ROOTGUARD_UNBLOCK: Root guard unblocking port ${port.nev} on ${pelNev(pel)}.`);
      }
      continue;
    }
    if (!regi || ugyanaz || vektorHasonlit(uj.v, regi.v) <= 0) pp.kapott = uj;
    else {
      // Alacsonyabb rendű (rosszabb) információt kaptunk egy másik hídtól: ha mi vagyunk a kijelölt, válaszolunk a sajátunkkal.
      if (pp.szerep === 'kijelolt') kuldesIgeny(h, sw);
      continue;
    }
    modositott.add(pel);
    // Root Guard: ha a kapott információtól ez a port gyökérport lenne, nem fogadjuk el.
    const c = sw.stp.portok[port.nev] || {};
    if (c.rootguard) {
      ujraszamol(h, sw, pel);
      if (pel.gyokerPort === port.nev) {
        pp.kapott = null;
        pp.rootInk = true;
        pp.rootInkLejar = most + 2 * HELLO + 1000;
        h.naplo(sw, `%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port ${port.nev} on ${pelNev(pel)}.`);
        ujraszamol(h, sw, pel);
        h.esemeny({ tipus: 'allapot' });
        continue;
      }
    }
  }
  for (const pel of modositott) ujraszamol(h, sw, pel);
  // Javaslat / megegyezés / topológiaváltozás
  for (const { pel, rek } of cel) {
    const pp = pel.portok.get(port.nev);
    if (!pp || !pp.kapott || pp.rootInk) continue;
    if (rek.javasol && gyorsMod(sw) && keret.verzio >= 2) {
      if (pp.szerep === 'gyoker') {
        szinkron(h, sw, pel, pp);
        pp.megegyezesKuld = true;
        if (pp.allapot !== 'fwd') {
          idozitoTorol(sw, pp);
          allapotVaslt(h, sw, pel, pp, 'fwd');
        }
        portKuld(h, sw, port);
      } else if (pp.szerep === 'alternativ' || pp.szerep === 'tartalek') {
        pp.megegyezesKuld = true;
        portKuld(h, sw, port);
      }
    }
    if (rek.megegyezes && pp.szerep === 'kijelolt' && pp.javasol && pp.allapot !== 'fwd'
      && bidHasonlit(rek.root, pel.gyoker.root) === 0 && rek.cost >= pel.gyoker.cost) {
      pp.javasol = false;
      idozitoTorol(sw, pp);
      allapotVaslt(h, sw, pel, pp, 'fwd');
    }
    if (rek.tc && pel.tcIdo <= ido(sw) && !edgeMukodik(sw, port)) tcJelez(h, sw, pel);
  }
  h.esemeny({ tipus: 'allapot' });
}

// ---------------------------------------------------------------------------
// Err-disable (BPDU Guard)
// ---------------------------------------------------------------------------

function errDisable(h, sw, p, ok) {
  const nev = p.nev;
  if (mt(sw)) {
    const hp = sw.hidPortok.find((x) => x.interfesz === nev);
    if (!hp || hp.letiltva) return;
    hp.letiltva = true;
    hp.stpLetiltva = true;
    hp.stpVolt = true;
    stpValtozott(sw);
    h.esemeny({ tipus: 'allapot' });
    return;
  }
  if (p.errdisabled) return;
  h.naplo(sw, `%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${nev} with BPDU Guard enabled. Disabling port.`);
  h.naplo(sw, `%PM-4-ERR_DISABLE: bpduguard error detected on ${p.rovid}, putting ${p.rovid} in err-disable state`);
  p.errdisabled = ok;
  p.errdisVolt = true;
  p.errdisIdo = ido(sw);
  p.leallitva = true;
  h.portValtozott(sw, p);
  // A Junos nem ír a konzolra: a szimulátor saját megjegyzése jelzi a letiltást.
  if (sw.gyarto === 'juniper') h.esemeny({ tipus: 'naplo', eszkoz: sw, sor: `[Szimulátor] ${nev}: BPDU érkezett egy védett portra, a switch letiltotta (bpdu-block).` });
}

/** Az err-disable állapot törlése (no shutdown). */
export function errDisableTorol(sw, p) {
  p.errdisabled = null;
  if (mt(sw)) return;
}

// ---------------------------------------------------------------------------
// Időzítők, indítás, változások
// ---------------------------------------------------------------------------

function tick(h, sw) {
  const f = fut(sw);
  if (sw.stp.aktiv && sw.stp.mod !== 'none') {
    const most = ido(sw);
    // Err-disable helyreállítás
    if (!mt(sw) && sw.stp.errdisable.bpduguard) {
      for (const p of sw.portok) {
        if (p.errdisabled === 'bpduguard' && most - p.errdisIdo >= sw.stp.errdisable.idokoz * 1000) {
          p.errdisabled = null;
          p.leallitva = false;
          h.naplo(sw, `%PM-4-ERR_RECOVER: Attempting to recover from bpduguard err-disable state on ${p.rovid}`);
          h.portValtozott(sw, p);
        }
      }
    }
    for (const pel of f.pelok.values()) ujraszamol(h, sw, pel);
    // Root Guard: ha már nem érkezik jobb BPDU, a port feloldódik.
    for (const pel of f.pelok.values()) {
      for (const pp of pel.portok.values()) {
        if (pp.rootInk && pp.rootInkLejar <= most) {
          pp.rootInk = false;
          h.naplo(sw, `%SPANTREE-2-ROOTGUARD_UNBLOCK: Root guard unblocking port ${pp.nev} on ${pelNev(pel)}.`);
          ujraszamol(h, sw, pel);
        }
      }
    }
    if (Math.round(most / 1000) % 2 === 0) mindKuld(h, sw);
    for (const [azon, x] of f.latott) if (most - x.ido > 5000) f.latott.delete(azon);
  }
  h.ora.utemez(1000, () => tick(h, sw));
}

/**
 * Az STP indítása a hálózatban: bekapcsolja a switcheken, és (opcionálisan) előre lefuttatja az indulást,
 * hogy a tanuló már a „bejáratott” hálózatot lássa.
 * @param {import('./halozat.js').Halozat} h
 * @param {{elokonvergal?: number}} [opciok] – milyen hosszan (ms) fusson előre az óra
 */
export function stpIndit(h, opciok = {}) {
  for (const sw of h.eszkozok) {
    if (sw.tipus !== 'switch' || !sw.stp) continue;
    sw.stp.aktiv = true;
    const f = fut(sw);
    epit(sw);
    if (!f.tickInditva) {
      f.tickInditva = true;
      h.ora.utemez(1000, () => tick(h, sw));
    }
    for (const pel of f.pelok.values()) ujraszamol(h, sw, pel);
    f.mukodoVolt = {};
    for (const p of sw.portok) f.mukodoVolt[p.nev] = mukodo(sw, p);
  }
  for (const sw of h.eszkozok) if (sw.tipus === 'switch' && sw.stp && sw.stp.aktiv) kuldesIgeny(h, sw);
  if (opciok.elokonvergal) {
    const naplozott = h.naplo;
    h.naplo = () => {};
    h.ora.lep(opciok.elokonvergal);
    h.naplo = naplozott;
  }
}

/** A konfiguráció megváltozott (parancs): példányok újraépítése és az újraszámolás. */
export function stpValtozott(sw) {
  if (!sw.stp || !sw.stp.aktiv || !sw.halozat) return;
  const h = sw.halozat;
  const f = fut(sw);
  const modValtozott = f.utolsoMod !== undefined && f.utolsoMod !== sw.stp.mod;
  if (modValtozott) {
    for (const pel of f.pelok.values()) for (const pp of pel.portok.values()) idozitoTorol(sw, pp);
    f.pelok.clear();
  }
  f.utolsoMod = sw.stp.mod;
  // Ha egy port „részt vevő” volta megváltozott (pl. bridge-porthoz adták / kivették, letiltották), azt úgy kezeljük, mint a link ki-be kapcsolását.
  if (f.mukodoVolt) {
    for (const p of sw.portok) {
      const most = mukodo(sw, p);
      if (f.mukodoVolt[p.nev] !== undefined && f.mukodoVolt[p.nev] !== most) stpPortValtozott(sw, p);
    }
  }
  epit(sw);
  for (const pel of f.pelok.values()) {
    if (modValtozott) for (const pp of pel.portok.values()) { pp.kapott = null; pp.allapot = 'blk'; }
    ujraszamol(h, sw, pel);
  }
  kuldesIgeny(h, sw);
  h.esemeny({ tipus: 'allapot' });
}

/** Egy port linkje fel- vagy lekapcsolt (vagy a szerepe megváltozott): az információ törlése és újraszámolás. */
export function stpPortValtozott(sw, port) {
  if (!sw.stp || !sw.stp.aktiv || !sw.halozat) return;
  const h = sw.halozat;
  const f = fut(sw);
  epit(sw);
  const r = f.port[port.nev] || (f.port[port.nev] = {});
  r.bpduLatott = false;
  for (const pel of f.pelok.values()) {
    const pp = pel.portok.get(port.nev);
    if (!pp) continue;
    pp.kapott = null;
    pp.rootInk = false;
    pp.loopInk = false;
    pp.javasol = false;
    pp.edgeVolt = false;
    idozitoTorol(sw, pp);
    pp.allapot = 'blk';
    if (!mukodo(sw, port)) {
      pp.szerep = 'letiltva';
    }
  }
  if (!f.mukodoVolt) f.mukodoVolt = {};
  f.mukodoVolt[port.nev] = mukodo(sw, port);
  for (const pel of f.pelok.values()) {
    ujraszamol(h, sw, pel);
    if (!mukodo(sw, port)) tcJelez(h, sw, pel);
  }
  kuldesIgeny(h, sw);
}

// ---------------------------------------------------------------------------
// Kapcsoló-hurkok elleni védelem és az adatút kérdései
// ---------------------------------------------------------------------------

/**
 * Melyik állapotban van a port a VLAN-ra nézve: 'fwd' (továbbít), 'lrn' (csak tanul) vagy 'blk' (blokkolt).
 * Ha az STP nem fut a switchen, mindig 'fwd'.
 */
export function stpAllapot(sw, port, vlan) {
  const st = sw.stp;
  if (!st || !st.aktiv || st.mod === 'none') return 'fwd';
  const kulcs = stpKulcsVlanra(sw, vlan);
  if (!kulcs) return 'fwd';
  const pel = fut(sw).pelok.get(kulcs);
  const pp = pel && pel.portok.get(port.nev);
  if (!pp) return 'fwd';
  return pp.allapot === 'fwd' ? 'fwd' : pp.allapot === 'lrn' ? 'lrn' : 'blk';
}

/**
 * A port STP-állapota egy szóban a nézetnek (LED színe, súgószöveg): a porthoz tartozó példányokban
 * 'fwd' (mindenben továbbít), 'lrn' (tanul), 'resz' (egy részükben blokkol) vagy 'blk' (mindben blokkol).
 * Access porton csak a saját VLAN fája számít (PVST+/Rapid PVST+-ban).
 * @returns {{allapot: string, szoveg: string}|null} null, ha a switchen nem fut az STP, vagy a port nem működik
 */
export function stpPortOsszegzes(sw, p) {
  const st = sw.stp;
  if (!st || !st.aktiv || st.mod === 'none' || !p.fent) return null;
  const mt = sw.gyarto === 'mikrotik';
  const trunk = !mt && p.mod === 'trunk';
  const lista = [];
  for (const pel of stpPeldanyok(sw)) {
    const pp = pel.portok.get(p.nev);
    if (!pp) continue;
    if (!mt && !trunk && /^v\d+$/.test(pel.kulcs) && Number(pel.kulcs.slice(1)) !== p.accessVlan) continue;
    lista.push({ kulcs: pel.kulcs, allapot: pp.allapot, szerep: pp.szerep });
  }
  if (!lista.length) return null;
  const nev = (k) => (/^v/.test(k) ? `${k.slice(1)}. VLAN` : /^m/.test(k) ? `${k.slice(1)}. példány` : 'alap fa');
  const blk = lista.filter((x) => x.allapot === 'blk');
  const lrn = lista.filter((x) => x.allapot === 'lrn' || x.allapot === 'lis');
  const SZEREP = { gyoker: 'root', kijelolt: 'designated', alternativ: 'alternate', tartalek: 'backup', letiltva: 'disabled' };
  if (blk.length === lista.length) return { allapot: 'blk', szoveg: `STP: blokkol (${[...new Set(blk.map((x) => SZEREP[x.szerep]))].join(', ')})` };
  if (blk.length) return { allapot: 'resz', szoveg: `STP: részben blokkol – ${blk.map((x) => nev(x.kulcs)).join(', ')} (${[...new Set(blk.map((x) => SZEREP[x.szerep]))].join(', ')})` };
  if (lrn.length) return { allapot: 'lrn', szoveg: 'STP: a fa épül (tanul / hallgat)' };
  return { allapot: 'fwd', szoveg: 'STP: továbbít' };
}

/**
 * Hurokvédelem: ugyanaz a (nem BPDU) keret többször is áthaladt ezen a switchen – a hurok miatti szórási vihart
 * a szimulátor itt megszakítja (különben végtelen sok keretet kellene számolnia).
 * @returns {boolean} igaz, ha a keretet el kell dobni
 */
export function stpHurok(sw, keret) {
  const st = sw.stp;
  if (!st || !st.aktiv || !keret.azon) return false;
  const f = fut(sw);
  const x = f.latott.get(keret.azon) || { db: 0, ido: ido(sw) };
  x.db++;
  f.latott.set(keret.azon, x);
  return x.db > 3;
}

// ---------------------------------------------------------------------------
// Lekérdezések a parancssoroknak és az ellenőrzőnek
// ---------------------------------------------------------------------------

/** A példányok listája (a példányok sorrendjében). */
export function stpPeldanyok(sw) {
  if (!sw.stp || !sw.stp.aktiv) return [];
  epit(sw);
  return [...fut(sw).pelok.values()];
}

/** Egy példány (kulcs: 'v10', 'c0', 'm1'), vagy undefined. */
export function stpPel(sw, kulcs) {
  return stpPeldanyok(sw).find((x) => x.kulcs === kulcs);
}

/** A switch gyökérhíd-e a példányban. */
export function stpGyoker(sw, pel) {
  const s = sajatBid(sw, pel);
  return !!pel.gyoker && pel.gyoker.root.mac === s.mac && pel.gyoker.root.prio === s.prio;
}

/** Egy port szerepe/állapota a példányban ({szerep, allapot}) vagy null. */
export function stpPortAdat(sw, kulcs, portNev) {
  const pel = stpPel(sw, kulcs);
  const pp = pel && pel.portok.get(portNev);
  return pp ? { szerep: pp.szerep, allapot: pp.allapot, kapott: pp.kapott, rootInk: pp.rootInk, loopInk: pp.loopInk, azon: pp.azon, hatar: pp.hatar } : null;
}

/** A port típusa a kimenetben: 'P2p', 'P2p Edge' vagy 'Shr'. */
export function stpPortTipus(sw, p) {
  const c = sw.stp.portok[p.nev] || {};
  if (edgeMukodik(sw, p)) return 'P2p Edge';
  return c.linkTipus === 'osztott' ? 'Shr' : 'P2p';
}

/** A futási adatok (a kimenetek számára: pl. hiba jelzők). */
export function stpFutAdat(sw) {
  return fut(sw);
}

export { SZORAS as STP_SZORAS };
