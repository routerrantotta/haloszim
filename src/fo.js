/**
 * Belépési pont: ebből készül a dist/szimulator.js.
 *
 * Használat egy oldalon:
 *   <link rel="stylesheet" href="dist/szimulator.css">
 *   <div id="hsz"></div>
 *   <script src="dist/szimulator.js"></script>
 *   <script src="feladatok/vlan-1.js"></script>
 *   <script>Haloszim.indit(document.getElementById('hsz'), { feladat: 'vlan-1' });</script>
 *
 * A feladat az URL-ben is megadható: ?feladat=vlan-1. Ha nincs betöltött feladat,
 * egyetlen switch-csel indul (szabad gyakorlás).
 *
 * Ha több feladat van betöltve, felül egy választó jelenik meg: feladattípus (pl. VLAN) és
 * azon belül a feladat, valamint „Újrakezdés” gomb. Ha a feladatnak több gyártói változata van
 * (pl. Cisco és MikroTik), egy „Gyártó” választó is (az URL-ben: ?gyarto=mikrotik). Váltáskor a régi hálózat leáll, és az
 * új feladat ugyanebben az elemben indul.
 */

import { Ora } from './mag/ido.js';
import { munkamenetKeszit, GYARTOK } from './gyartok/index.js';
import { Terminal } from './nezet/terminal.js';
import { Topologia } from './nezet/topologia.js';
import { Buborek } from './nezet/buborek.js';
import { Vezeto } from './feladat/vezetett.js';
import { PcAblak } from './nezet/pc-ablak.js';
import { FeladatPanel, MODOK } from './nezet/panel.js';
import { feladatKeres, feladatBetolt, feladatLista, feladatGyartok, gyartoValtozat } from './feladat/betolto.js';
import { feladatValtozat, ujMag, ervenyesMag } from './feladat/veletlen.js';

/* global __VERZIO__ */
export const VERZIO = typeof __VERZIO__ !== 'undefined' ? __VERZIO__ : 'fejlesztői';

/** A hibajelentő oldal (a weboldal ötletküldője). */
/** Az ötletküldő oldal alapértelmezett címe (a weboldalba építve relatív cím adható: indit(..., {hibajelento})). */
const HIBAJELENTO = 'https://routerrantotta.hu/otlet.html';

/** Ennyi (szimulált) ms alatt ér át egy keret egy kábelen. */
const ANIM_KESLELTETES = 260;

/**
 * A szimuláció sebessége (a szimulált idő ennyiszer gyorsabban telik, mint a valódi).
 * Lassításkor minden arányosan lassul (a csomagok útja, a ping, a link feljövetele), így a
 * hálózat ugyanúgy működik – csak jobban követhető.
 */
export const SEBESSEGEK = [
  { nev: 'Nagyon lassú', szorzo: 0.2 },
  { nev: 'Lassú', szorzo: 0.4 },
  { nev: 'Normál', szorzo: 1 },
  { nev: 'Gyors', szorzo: 2 },
];

/** Feladat nélkül: egyetlen switch, szabad gyakorlás. */
const SZABAD = {
  azon: 'szabad',
  cim: 'Szabad gyakorlás',
  topologia: { meret: { szel: 400, mag: 120 }, eszkozok: [{ nev: 'Switch', tipus: 'switch', x: 44, y: 34 }], kabelek: [] },
  celok: [],
};

function elem(tag, osztaly, szoveg) {
  const e = document.createElement(tag);
  if (osztaly) e.className = osztaly;
  if (szoveg !== undefined) e.textContent = szoveg;
  return e;
}

/** Egy feladat típusa a választóban (ha a feladatfájl nem adja meg: „Egyéb”). */
function tipusa(f) {
  return f.tipus || 'Egyéb';
}

/**
 * Elindítja a szimulátort a megadott elemben.
 * @param {HTMLElement} gyoker
 * @param {{feladat?: string, mod?: 'oktato'|'gyakorlo'|'vizsga', mag?: number, sebesseg?: number,
 *          hibajelento?: string, gyarto?: 'cisco'|'mikrotik'}} [beallitasok]
 *   hibajelento: a „Hibás a kimenet? Jelezd!” link célja (pl. '../otlet.html'); alapból a routerrantotta.hu ötletküldője
 */
export function indit(gyoker, beallitasok = {}) {
  gyoker.classList.add('hsz');
  gyoker.textContent = '';

  let azon = beallitasok.feladat;
  let mod = beallitasok.mod;
  let kezdoMag = beallitasok.mag;
  /** A választott gyártó (ha a feladatnak több gyártói változata van). */
  let gyarto = beallitasok.gyarto || 'cisco';
  try {
    const p = new URLSearchParams(window.location.search);
    azon = p.get('feladat') || azon;
    mod = p.get('mod') || mod;
    if (p.get('mag')) kezdoMag = p.get('mag');
    if (GYARTOK[p.get('gyarto')]) gyarto = p.get('gyarto');
  } catch (e) {
    // nincs URL (pl. teszt): marad a megadott
  }
  kezdoMag = ervenyesMag(kezdoMag) ? Number(kezdoMag) : null;
  if (!MODOK[mod]) mod = 'oktato';
  /** A csomagok sebessége (feladatváltáskor is megmarad, a böngészőben nem tároljuk el). */
  let sebesseg = SEBESSEGEK.some((x) => x.szorzo === beallitasok.sebesseg) ? beallitasok.sebesseg : 1;
  const sebessegKezelo = { kap: () => sebesseg, allit: (x) => { sebesseg = x; } };
  const hibajelento = typeof beallitasok.hibajelento === 'string' && beallitasok.hibajelento ? beallitasok.hibajelento : HIBAJELENTO;

  const kisKepernyo = elem('p', 'hsz-kiskepernyo', 'Tipp: nagyobb képernyőn kényelmesebb a gyakorlás.');
  const tartalom = elem('div', 'hsz-tartalom');
  gyoker.append(kisKepernyo);

  const lista = feladatLista();
  let aktualis = null;
  let fut = null;

  let mag = null;
  /** A feladatnál ténylegesen használt gyártó (ha a választott nincs meg hozzá, a feladat sajátja). */
  const aktivGyarto = (f) => (feladatGyartok(f).includes(gyarto) ? gyarto : feladatGyartok(f)[0]);
  /** A változat linkje (a tanár ezzel adhatja ugyanazt a változatot mindenkinek). */
  const valtozatLink = () => {
    try {
      const url = new URL(window.location.href);
      if (aktualis && aktualis.azon !== 'szabad') url.searchParams.set('feladat', aktualis.azon);
      url.searchParams.set('mod', mod);
      if (mag !== null) url.searchParams.set('mag', String(mag));
      else url.searchParams.delete('mag');
      if (aktualis && feladatGyartok(aktualis).length > 1) url.searchParams.set('gyarto', aktivGyarto(aktualis));
      else url.searchParams.delete('gyarto');
      return url.toString();
    } catch (e) {
      return '';
    }
  };

  /**
   * Egy feladat (újra)indítása; a régi hálózat leáll.
   * Oktató módban az alapadatokkal, a többiben véletlen adatokkal (ujMagErtek: undefined = új sorsolás,
   * szám = az a változat).
   */
  const betolt = (feladat, ujMod = mod, ujMagErtek) => {
    if (fut) fut.leallit();
    tartalom.textContent = '';
    aktualis = feladat;
    mod = ujMod;
    if (mod === 'oktato' || !feladat.valtozok) mag = null;
    else mag = ujMagErtek !== undefined && ujMagErtek !== null ? ujMagErtek : ujMag();
    fut = feladatInditas(tartalom, feladatValtozat(gyartoValtozat(feladat, aktivGyarto(feladat)), mag), mod, valtozatLink, sebessegKezelo, hibajelento);
    if (valaszto) valaszto.igazit(feladat, mod, aktivGyarto(feladat));
    try {
      window.history.replaceState(null, '', valtozatLink());
    } catch (e) {
      // file:// alatt egyes böngészők nem engedik – nem baj, csak az URL nem frissül
    }
  };

  /** Ha már dolgozott a tanuló, váltás előtt rákérdezünk. */
  const mehet = (kerdes) => !fut || !fut.piszkos || window.confirm(kerdes);
  const valaszto = lista.length ? feladatValaszto(lista, {
    feladat: (f) => {
      if (!mehet('Másik feladatra váltasz? Az eddigi beállítások elvesznek.')) return false;
      betolt(f);
      return true;
    },
    mod: (m) => {
      if (m === mod) return true;
      if (!mehet(`${MODOK[m].nev} módra váltasz? A feladat újraindul, az eddigi beállítások elvesznek.`)) return false;
      betolt(aktualis, m);
      return true;
    },
    ujra: () => {
      if (!mehet('Biztosan újrakezded? Minden eddigi beállítás elvész.')) return;
      betolt(aktualis, mod, mag);
    },
    ujValtozat: () => {
      if (!mehet('Új változatot kérsz (más számokkal és nevekkel)? Az eddigi beállítások elvesznek.')) return;
      betolt(aktualis, mod);
    },
    gyarto: (g) => {
      if (g === aktivGyarto(aktualis)) return true;
      if (!mehet(`${GYARTOK[g].nev} eszközökre váltasz? A feladat újraindul, az eddigi beállítások elvesznek.`)) return false;
      gyarto = g;
      betolt(aktualis, mod, mag);
      return true;
    },
  }) : null;
  if (valaszto) gyoker.append(valaszto.doboz);
  gyoker.append(tartalom);
  betolt(feladatKeres(azon) || SZABAD, mod, kezdoMag);

  return {
    /** Feladat betöltése azonosító szerint. */
    betolt: (az) => {
      const f = feladatKeres(az);
      if (f) betolt(f);
    },
    get mod() { return mod; },
    get mag() { return mag; },
    get gyarto() { return aktivGyarto(aktualis); },
    /** Gyártó váltása (a feladat újraindul). */
    gyartoValt: (g) => {
      if (GYARTOK[g]) {
        gyarto = g;
        betolt(aktualis, mod, mag);
      }
    },
    /** Mód váltása (a feladat újraindul). */
    modValt: (m, ujM) => {
      if (MODOK[m]) betolt(aktualis, m, ujM);
    },
    get panel() { return fut.panel; },
    get feladat() { return fut.feladat; },
    get halozat() { return fut.halozat; },
    get ora() { return fut.ora; },
    get nezetek() { return fut.nezetek; },
    get eszkoz() { return fut.eszkoz; },
    get munkamenet() { return fut.munkamenet; },
    get terminal() { return fut.terminal; },
    valaszt: (e, fokusz) => fut.valaszt(e, fokusz),
  };
}

/**
 * A feladatválasztó: két legördülő (típus, feladat), a mód (Oktató / Gyakorló / Vizsga) és
 * Újrakezdés gomb. A visszahívások false-t adnak, ha a tanuló mégsem akart váltani.
 * @param {Object[]} lista
 * @param {{feladat: (f: Object) => boolean, mod: (m: string) => boolean, ujra: () => void, ujValtozat: () => void,
 *          gyarto: (g: string) => boolean}} h
 */
function feladatValaszto(lista, h) {
  const doboz = elem('div', 'hsz-valaszto');
  doboz.setAttribute('role', 'group');
  doboz.setAttribute('aria-label', 'Feladat és mód választása');
  const mezo = (felirat) => {
    const l = elem('label', 'hsz-valaszto__mezo');
    const sel = elem('select');
    l.append(elem('span', '', felirat), sel);
    doboz.append(l);
    return sel;
  };
  const tipusSel = mezo('Feladattípus');
  const feladatSel = mezo('Feladat');
  // Gyártó: csak akkor látszik, ha a feladatnak több gyártói változata van (pl. Cisco és MikroTik).
  const gyartoSel = mezo('Gyártó');
  const gyartoMezo = gyartoSel.parentElement;
  gyartoSel.title = 'Melyik gyártó eszközein (és parancssorában) oldod meg a feladatot';
  let aktGyarto = null;
  gyartoSel.addEventListener('change', () => {
    if (!h.gyarto(gyartoSel.value)) gyartoSel.value = aktGyarto;
  });

  // Mód: három gomb egy csoportban (egyszerre egy van lenyomva).
  const modMezo = elem('div', 'hsz-valaszto__mezo');
  const modCim = elem('span', '', 'Mód');
  modCim.id = `hsz-mod-${Math.random().toString(36).slice(2, 8)}`;
  const modGombok = elem('div', 'hsz-modok');
  modGombok.setAttribute('role', 'group');
  modGombok.setAttribute('aria-labelledby', modCim.id);
  const gombok = {};
  for (const [kulcs, m] of Object.entries(MODOK)) {
    const g = elem('button', 'hsz-modgomb', m.nev);
    g.type = 'button';
    g.title = m.leiras;
    g.addEventListener('click', () => h.mod(kulcs));
    gombok[kulcs] = g;
    modGombok.append(g);
  }
  modMezo.append(modCim, modGombok);
  doboz.append(modMezo);

  const ujraGomb = elem('button', 'hsz-gomb hsz-gomb--masodlagos', 'Újrakezdés');
  ujraGomb.type = 'button';
  ujraGomb.title = 'A feladat újraindítása az elejéről (minden beállítás elvész)';
  ujraGomb.addEventListener('click', () => h.ujra());
  const ujValtGomb = elem('button', 'hsz-gomb hsz-gomb--masodlagos', 'Új változat');
  ujValtGomb.type = 'button';
  ujValtGomb.title = 'Ugyanez a feladat más véletlen adatokkal (számok, nevek, címek)';
  ujValtGomb.addEventListener('click', () => h.ujValtozat());
  doboz.append(ujraGomb, ujValtGomb);

  const tipusok = [...new Set(lista.map(tipusa))];
  for (const t of tipusok) tipusSel.append(new Option(t, t));

  const feladatokTolt = (tipus) => {
    feladatSel.textContent = '';
    for (const f of lista.filter((x) => tipusa(x) === tipus)) {
      feladatSel.append(new Option(f.szint ? `${f.cim} (${f.szint})` : f.cim, f.azon));
    }
  };
  let jelenlegi = null;
  const visszaallit = () => {
    if (jelenlegi) {
      tipusSel.value = tipusa(jelenlegi);
      feladatokTolt(tipusa(jelenlegi));
      feladatSel.value = jelenlegi.azon;
    }
  };
  tipusSel.addEventListener('change', () => {
    feladatokTolt(tipusSel.value);
    if (!h.feladat(lista.find((x) => x.azon === feladatSel.value))) visszaallit();
  });
  feladatSel.addEventListener('change', () => {
    if (!h.feladat(lista.find((x) => x.azon === feladatSel.value))) visszaallit();
  });

  return {
    doboz,
    /** A választó beállítása az éppen futó feladatra, módra és gyártóra. */
    igazit(f, mod, gy) {
      const gyartok = feladatGyartok(f);
      gyartoSel.textContent = '';
      for (const g of gyartok) gyartoSel.append(new Option(GYARTOK[g] ? GYARTOK[g].nev : g, g));
      gyartoSel.value = gy;
      aktGyarto = gy;
      gyartoMezo.hidden = gyartok.length < 2;
      for (const [kulcs, g] of Object.entries(gombok)) {
        g.setAttribute('aria-pressed', String(kulcs === mod));
        g.classList.toggle('hsz-modgomb--aktiv', kulcs === mod);
      }
      ujValtGomb.hidden = mod === 'oktato' || !f.valtozok;
      if (!lista.includes(f)) return;
      jelenlegi = f;
      visszaallit();
    },
  };
}

/**
 * A bemutató vezérlése: a Vezeto (feladat/vezetett.js) dönti el, melyik lépésnél tartunk,
 * a Buborek (nezet/buborek.js) mutatja. A lépés célja: eszköz a rajzon, terminál, PC-űrlap,
 * Ellenőrzés gomb. Ha a lépés egy másik eszköz terminálján van, a buborék előbb az eszköz fülére mutat.
 */
function bemutatoIndito({ f, feladat, gyoker, panel, topologia, nezetek, utolsoParancs, halozat, valasztott }) {
  const nevbol = (nev) => f.eszkoz(nev);
  const nevre = (eszkoz) => {
    const el = f.elemek.find((x) => x.eszkoz === eszkoz);
    return el ? el.nev : null;
  };
  const vezeto = new Vezeto(feladat.bemutato, {
    f,
    valasztott: () => nevre(valasztott()),
    munkamenet: (nev) => {
      const n = nezetek.get(nevbol(nev));
      return n && n.munkamenet;
    },
    utolsoParancs: (nev) => utolsoParancs.get(nevbol(nev)) || '',
    ellenorzesKesz: () => !!(panel && panel.utolsoEredmeny && panel.utolsoEredmeny.mind),
    foglalt: (nev) => {
      const n = nezetek.get(nevbol(nev));
      return !!(n && n.terminal.foglalt);
    },
  });
  let buborek = null;
  let aktiv = false;
  let utoljaraMutatott = null;
  let utolsoCel = null;
  let idozito = null;

  const celElem = (l) => {
    if (l.hol === 'ellenorzes') return panel ? panel.gomb : null;
    if (l.hol === 'panel') return panel ? panel.doboz : null;
    const eszkoz = l.eszkoz ? nevbol(l.eszkoz) : null;
    const n = eszkoz && nezetek.get(eszkoz);
    if (l.hol === 'eszkoz') {
      const r = topologia.rajzok.get(eszkoz);
      return r ? r.g : null;
    }
    if (!n) return null;
    if (valasztott() !== eszkoz) return n.ful;
    if (l.hol === 'pc') return n.urlap || n.doboz;
    return n.terminal.sor.hidden ? n.terminal.doboz : n.terminal.sor;
  };

  const mutat = () => {
    if (!aktiv) return;
    // Az ellenőrzés alatt a buborék nem takarja el az eredményeket.
    if (panel && panel.fut) {
      buborek.elrejt();
      utoljaraMutatott = null;
      utolsoCel = null;
      return;
    }
    const l = vezeto.aktualis();
    const bezar = () => leallitas();
    if (!l) {
      if (utoljaraMutatott === 'vege') {
        buborek.helyez();
        return;
      }
      buborek.mutat({
        cel: panel ? panel.doboz : null,
        szamlalo: 'Vége',
        szoveg: 'Gratulálok, végigértél a bemutatón! A feladatpanel alján, a Magyarázatban elolvashatod, mit miért csináltunk.',
        miert: 'Próbáld ki Gyakorló módban is: ott már csak a cél látszik, és más adatokat (számokat, neveket, címeket) kapsz.',
        gombok: [{ felirat: 'Bezárás', fn: bezar, fo: true }],
        bezar,
        gorget: utoljaraMutatott !== 'vege',
      });
      utoljaraMutatott = 'vege';
      return;
    }
    const eszkoz = l.eszkoz ? nevbol(l.eszkoz) : null;
    // Amíg a terminál ír (pl. fut a ping), a buborék nem takarja el a kimenetet és a rajzot.
    const n = eszkoz && nezetek.get(eszkoz);
    if (l.hol === 'terminal' && n && n.terminal.foglalt && valasztott() === eszkoz) {
      buborek.elrejt();
      utoljaraMutatott = null;
      utolsoCel = null;
      return;
    }
    const masikEszkoz = (l.hol === 'terminal' || l.hol === 'pc') && valasztott() !== eszkoz;
    const szoveg = masikEszkoz
      ? `Előbb válaszd ki: ${l.eszkoz} (kattints a fülére, vagy rá a rajzon). Utána: ${l.szoveg}`
      : l.szoveg;
    const kulcs = `${vezeto.index}:${masikEszkoz}`;
    const cel = celElem(l);
    // Ha semmi nem változott, csak újra elhelyezzük (a gombok és a szöveg maradnak – a fókusz sem vész el).
    if (kulcs === utoljaraMutatott && cel === utolsoCel) {
      buborek.helyez();
      return;
    }
    utolsoCel = cel;
    buborek.mutat({
      cel,
      szamlalo: `Bemutató · ${vezeto.index + 1} / ${vezeto.lepesek.length}`,
      szoveg,
      miert: l.miert,
      gombok: [
        { felirat: 'Kihagyom ezt a lépést', fn: () => { vezeto.kihagy(); frissit(); } },
        { felirat: 'Bemutató bezárása', fn: bezar },
      ],
      bezar,
      gorget: utoljaraMutatott !== kulcs,
    });
    utoljaraMutatott = kulcs;
  };

  const frissit = () => {
    if (!aktiv) return;
    vezeto.frissit();
    mutat();
  };

  const leallitas = () => {
    aktiv = false;
    clearInterval(idozito);
    if (buborek) buborek.elrejt();
  };

  let leiratkozas = null;
  return {
    indit() {
      if (!buborek) buborek = new Buborek(gyoker);
      aktiv = true;
      vezeto.index = 0;
      utoljaraMutatott = null;
      utolsoCel = null;
      clearInterval(idozito);
      // Biztonsági ellenőrzés fél másodpercenként (pl. a link feljötte, VTP-hirdetés után).
      idozito = setInterval(frissit, 500);
      if (!leiratkozas) leiratkozas = halozat.figyel((e) => { if (e.tipus === 'allapot') frissit(); });
      frissit();
    },
    frissit,
    megszuntet() {
      leallitas();
      if (buborek) buborek.megszuntet();
    },
  };
}

/**
 * „Csomagok sebessége: Nagyon lassú | Lassú | Normál | Gyors” – a rajz alatt.
 * @param {{kap: () => number, allit: (x: number) => void}} sebesseg
 */
function sebessegValaszto(sebesseg) {
  const sor = elem('div', 'hsz-sebesseg');
  const cim = elem('span', 'hsz-sebesseg__cim', 'Csomagok sebessége:');
  cim.id = `hsz-seb-${Math.random().toString(36).slice(2, 8)}`;
  const csoport = elem('div', 'hsz-modok hsz-modok--kicsi');
  csoport.setAttribute('role', 'group');
  csoport.setAttribute('aria-labelledby', cim.id);
  const gombok = SEBESSEGEK.map((s) => {
    const g = elem('button', 'hsz-modgomb', s.nev);
    g.type = 'button';
    g.title = s.szorzo === 1 ? 'Valós idő' : `${s.szorzo < 1 ? 'Lassítva' : 'Gyorsítva'}: ${String(s.szorzo).replace('.', ',')}×`;
    g.addEventListener('click', () => {
      sebesseg.allit(s.szorzo);
      frissit();
    });
    csoport.append(g);
    return { g, s };
  });
  const frissit = () => {
    for (const { g, s } of gombok) {
      const aktiv = s.szorzo === sebesseg.kap();
      g.classList.toggle('hsz-modgomb--aktiv', aktiv);
      g.setAttribute('aria-pressed', String(aktiv));
    }
  };
  frissit();
  sor.append(cim, csoport);
  return sor;
}

/**
 * Egy feladat felépítése a megadott elemben (topológia, panel, eszközök, lábléc).
 * @returns {Object} – a futó feladat adatai és egy leallit() függvény
 */
function feladatInditas(gyoker, feladat, mod, valtozatLink, sebesseg, hibajelento = HIBAJELENTO) {
  // A szimulált óra a valódi idővel halad, a választott sebességgel szorozva.
  const ora = new Ora();
  let elozo = performance.now();
  const idozito = setInterval(() => {
    const most = performance.now();
    ora.lep((most - elozo) * sebesseg.kap());
    elozo = most;
  }, 20);

  const f = feladatBetolt(feladat, { ora, kesleltetes: ANIM_KESLELTETES });
  const { halozat } = f;

  // Széles rajz (pl. három switch egy sorban): a rajz a teljes szélességet kapja, a panel alá kerül.
  const szeles = feladat.topologia.meret && feladat.topologia.meret.szel > 900;
  const felso = elem('div', `hsz-felso${!feladat.celok.length || szeles ? ' hsz-felso--egy' : ''}`);
  const munka = elem('section', 'hsz-munka');
  munka.setAttribute('aria-label', 'Az eszközök kezelése');
  gyoker.append(felso, munka);

  let valasztott = null;
  const topologia = new Topologia(felso, { elemek: f.elemek, halozat, meret: feladat.topologia.meret, feliratok: feladat.topologia.feliratok }, {
    sebesseg: sebesseg.kap,
    valaszt: (e) => valaszt(e, true),
  });
  topologia.doboz.append(sebessegValaszto(sebesseg));
  // Bemutató (oktató mód): buborékok lépésről lépésre – lásd lent, a „bemutato” résznél.
  const vanBemutato = mod === 'oktato' && Array.isArray(feladat.bemutato) && feladat.bemutato.length > 0;
  let bemutato = null;
  const panel = feladat.celok.length ? new FeladatPanel(felso, f, {
    mod,
    valtozatLink,
    bemutato: vanBemutato ? () => bemutato.indit() : undefined,
    ellenorzesUtan: () => bemutato && bemutato.frissit(),
  }) : null;
  /** Az eszközök utoljára beírt parancsa (a bemutató „parancs” feltételéhez). */
  const utolsoParancs = new Map();
  /** Dolgozott-e már a tanuló (beírt parancsot, beállított IP-t) – váltás előtt ezért kérdezünk. */
  let piszkos = false;

  // „Hibás a kimenet? Jelezd!” – az utolsó parancsot is átadja az ötletküldőnek.
  const jelzo = elem('a', 'hsz-jelzo', 'Hibás a kimenet? Jelezd!');
  jelzo.target = '_blank';
  jelzo.rel = 'noopener';
  const jelzoFrissit = (parancs) => {
    const p = new URLSearchParams({ oldal: 'szimulator/index.html' });
    // Mindig van „parancs” (üres is lehet): ebből tudja az ötletküldő, hogy a szimulátor hibajelzője hívta.
    p.set('parancs', (parancs || '').slice(0, 200));
    jelzo.href = `${hibajelento}?${p}`;
  };
  jelzoFrissit('');

  // Fülek: melyik eszközt kezeljük (a topológián kattintva is lehet választani).
  const fulek = elem('div', 'hsz-fulek');
  fulek.setAttribute('role', 'tablist');
  fulek.setAttribute('aria-label', 'Eszközök');
  const nezetHely = elem('div', 'hsz-nezetek');
  munka.append(fulek, nezetHely);

  /** eszköz → { ful, doboz, terminal, mutat(bool), cimFrissit() } */
  const nezetek = new Map();
  const frissitMind = () => {
    piszkos = true;
    topologia.frissit();
    for (const n of nezetek.values()) n.cimFrissit();
    if (bemutato) bemutato.frissit();
  };

  for (const { eszkoz, tipus, nev } of f.elemek) {
    const ful = elem('button', 'hsz-ful');
    ful.type = 'button';
    ful.setAttribute('role', 'tab');
    ful.addEventListener('click', () => valaszt(eszkoz, true));
    fulek.append(ful);

    let n;
    if (tipus === 'switch' || tipus === 'router') {
      const doboz = elem('div', 'hsz-nezet');
      // Hálózati kezelés (pl. SSH egy PC-ről a switch IP-címére): a feladat „kezeles” mezőjéből.
      const kez = feladat.kezeles && feladat.kezeles[nev];
      const munkamenet = munkamenetKeszit(eszkoz, ora, kez ? { mod: 'ssh', honnan: f.eszkoz(kez.honnan), ip: kez.ip } : undefined);
      const terminal = new Terminal(doboz, munkamenet, {
        parancsUtan: (sor) => {
          // A RouterOS-szerű parancssor a parancs teljes alakját is megadja (pl. /interface bridge vlan print).
          utolsoParancs.set(eszkoz, munkamenet.utolsoKanonikus || sor);
          jelzoFrissit(sor);
          // Késleltetve: a terminál csak ezután kezdi kiírni a kimenetet (pl. a pinget).
          if (bemutato) setTimeout(bemutato.frissit, 0);
        },
      });
      munkamenet.figyel(frissitMind);
      // A prompt magától is változhat (pl. megszakad a hálózati kapcsolat, vagy Safe Mode).
      munkamenet.figyel(() => { if (!terminal.foglalt) terminal.frissitPrompt(); });
      nezetHely.append(doboz);
      n = {
        doboz,
        terminal,
        munkamenet,
        mutat: (l) => { doboz.hidden = !l; },
        cimFrissit: () => {
          terminal.cim(munkamenet.fejlec ? munkamenet.fejlec() : `${eszkoz.hostname} – konzol`);
          ful.textContent = eszkoz.hostname;
        },
      };
    } else {
      const ablak = new PcAblak(nezetHely, {
        eszkoz,
        halozat,
        ipv6: !!feladat.ipv6,
        dhcp: !!feladat.dhcp,
        atjaroKell: f.elemek.some((x) => x.tipus === 'router'),
        valtozott: frissitMind,
        parancsUtan: (sor) => {
          utolsoParancs.set(eszkoz, sor);
          // Késleltetve: a terminál csak ezután kezdi kiírni a kimenetet (pl. a pinget).
          if (bemutato) setTimeout(bemutato.frissit, 0);
        },
      });
      n = {
        urlap: ablak.urlap,
        doboz: ablak.doboz,
        terminal: ablak.terminal,
        munkamenet: ablak.munkamenet,
        mutat: (l) => ablak.mutat(l),
        cimFrissit: () => { ful.textContent = eszkoz.hostname; },
      };
      ablak.munkamenet.figyel(frissitMind);
    }
    n.ful = ful;
    n.cimFrissit();
    n.mutat(false);
    nezetek.set(eszkoz, n);
  }

  // Az eszközök konzolüzenetei (pl. %LINK-3-UPDOWN) a saját konzoljukra kerülnek.
  halozat.figyel((e) => {
    if (e.tipus === 'naplo' && nezetek.has(e.eszkoz)) nezetek.get(e.eszkoz).terminal.aszinkronSor(e.sor);
  });

  function valaszt(eszkoz, fokusz) {
    valasztott = eszkoz;
    for (const [e, n] of nezetek) {
      n.mutat(e === eszkoz);
      n.ful.setAttribute('aria-selected', String(e === eszkoz));
      n.ful.classList.toggle('hsz-ful--aktiv', e === eszkoz);
    }
    topologia.kijelol(eszkoz);
    if (fokusz) nezetek.get(eszkoz).terminal.fokusz();
    if (bemutato) bemutato.frissit();
  }
  valaszt(f.elemek[0].eszkoz, false);

  if (vanBemutato) {
    bemutato = bemutatoIndito({
      f, feladat, gyoker, panel, topologia, nezetek, utolsoParancs, halozat,
      valasztott: () => valasztott,
    });
    bemutato.indit();
  }

  const lab = elem('div', 'hsz-lab');
  // A feliraton a használt parancssor(ok): IOS-szerű és/vagy RouterOS-szerű.
  const gyartokItt = [...new Set(f.elemek.filter((x) => x.tipus !== 'pc').map((x) => x.eszkoz.gyarto || 'cisco'))];
  const felirat = (gyartokItt.length ? gyartokItt : ['cisco']).map((g) => GYARTOK[g].felirat).join(' · ');
  const verzio = elem('span', '', `${felirat} · Haloszim v${VERZIO.replace(/\.0$/, '')}`);
  lab.append(verzio, jelzo);
  gyoker.append(lab);

  const elso = nezetek.get(f.elemek[0].eszkoz);
  return {
    feladat: f,
    halozat,
    ora,
    valaszt,
    nezetek,
    get valasztott() { return valasztott; },
    // Visszafelé kompatibilis mezők (az első eszköz):
    eszkoz: f.elemek[0].eszkoz,
    munkamenet: elso.munkamenet,
    terminal: elso.terminal,
    /** A feladat leállítása (az óra megáll, a hálózat eseményei elnémulnak). */
    panel,
    get piszkos() { return piszkos; },
    leallit() {
      clearInterval(idozito);
      if (panel) panel.leallit();
      if (bemutato) bemutato.megszuntet();
      halozat.figyelok = [];
    },
  };
}

if (typeof window !== 'undefined') {
  window.Haloszim = { indit, verzio: VERZIO };
}
