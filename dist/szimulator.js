/* Haloszim v0.19.0 – routerrantotta.hu – minden jog fenntartva. */
(() => {
  // src/mag/ido.js
  var Ora = class {
    constructor() {
      this.ido = 0;
      this.sor = [];
      this.kovetkezoSorszam = 0;
    }
    /**
     * Beütemez egy teendőt, ami `kesleltetes` ms múlva fut le.
     * @param {number} kesleltetes
     * @param {() => void} teendo
     * @returns {Esemeny} – ezzel később visszavonható (lemond)
     */
    utemez(kesleltetes, teendo) {
      const esemeny = { mikor: this.ido + Math.max(0, kesleltetes), sorszam: this.kovetkezoSorszam++, teendo };
      this.sor.push(esemeny);
      this.sor.sort((a, b) => a.mikor - b.mikor || a.sorszam - b.sorszam);
      return esemeny;
    }
    /** Visszavon egy korábban beütemezett eseményt. */
    lemond(esemeny) {
      this.sor = this.sor.filter((e) => e !== esemeny);
    }
    /**
     * Előre lépteti az órát `ms` ezredmásodperccel, és közben sorban lefuttatja
     * az esedékes eseményeket (ha egy esemény újat ütemez, az is lefut, ha belefér).
     * @param {number} ms
     */
    lep(ms) {
      const cel = this.ido + Math.max(0, ms);
      while (this.sor.length > 0 && this.sor[0].mikor <= cel) {
        const esemeny = this.sor.shift();
        this.ido = esemeny.mikor;
        esemeny.teendo();
      }
      this.ido = cel;
    }
  };
  var HONAPOK = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function naploIdobelyeg(ms) {
    const osszMp = Math.floor(ms / 1e3);
    const nap = 1 + Math.floor(osszMp / 86400);
    const ora = Math.floor(osszMp % 86400 / 3600);
    const perc = Math.floor(osszMp % 3600 / 60);
    const mp = osszMp % 60;
    const ezred = Math.floor(ms % 1e3);
    const k = (n, h = 2) => String(n).padStart(h, "0");
    return `*${HONAPOK[2]} ${String(nap).padStart(2, " ")} ${k(ora)}:${k(perc)}:${k(mp)}.${k(ezred, 3)}`;
  }

  // src/cli/interfesznev.js
  function tipusIllesztes(elotag, tipusok) {
    const kis = elotag.toLowerCase();
    const nevek = Object.keys(tipusok);
    const pontos = nevek.find((n) => n.toLowerCase() === kis);
    if (pontos) return { tipus: pontos, jeloltek: [pontos] };
    const jeloltek = nevek.filter((n) => n.toLowerCase().startsWith(kis));
    if (jeloltek.length === 1) return { tipus: jeloltek[0], jeloltek };
    if (jeloltek.length === 0) return { hiba: "nincs", jeloltek };
    return { hiba: "ketertelmu", jeloltek };
  }
  function szamEllenorzes(szam, letezok) {
    const normal = szam.split("/").map((r) => String(Number(r))).join("/");
    if (letezok.includes(normal)) return { ok: true };
    const reszek = szam.split("/");
    const letezoReszek = letezok.map((s) => s.split("/"));
    let eltolas = 0;
    for (let i = 0; i < reszek.length; i++) {
      const elotag = reszek.slice(0, i + 1);
      const vanIlyen = letezoReszek.some((lr) => elotag.every((r, j) => lr[j] === String(Number(r)) && /^\d+$/.test(r)));
      if (!vanIlyen) return { ok: false, eltolas };
      eltolas += reszek[i].length + 1;
    }
    return { ok: false, eltolas: szam.length };
  }
  function interfeszElemez(tokenek, i, tipusok) {
    const t = tokenek[i];
    const m = /^([a-zA-Z-]+)(.*)$/.exec(t.szoveg);
    if (!m) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet };
    const illesztes = tipusIllesztes(m[1], tipusok);
    if (illesztes.hiba === "ketertelmu") return { ok: false, hiba: "ketertelmu" };
    if (illesztes.hiba) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet };
    const tipus2 = illesztes.tipus;
    let szam = m[2];
    let szamKezdet = t.kezdet + m[1].length;
    let kovetkezo = i + 1;
    if (szam === "") {
      const kov = tokenek[i + 1];
      if (!kov) return { ok: false, hiba: "hianyos" };
      szam = kov.szoveg;
      szamKezdet = kov.kezdet;
      kovetkezo = i + 2;
    }
    if (!/^\d+(\/\d+)*$/.test(szam)) {
      const rossz = szam.search(/[^\d/]/);
      return { ok: false, hiba: "ervenytelen", oszlop: szamKezdet + Math.max(0, rossz) };
    }
    const ell = szamEllenorzes(szam, tipusok[tipus2]);
    if (!ell.ok) {
      if (ell.eltolas >= szam.length) return { ok: false, hiba: "hianyos" };
      return { ok: false, hiba: "ervenytelen", oszlop: szamKezdet + ell.eltolas };
    }
    const normalSzam = szam.split("/").map((r) => String(Number(r))).join("/");
    return { ok: true, nev: tipus2 + normalSzam, tipus: tipus2, szam: normalSzam, kovetkezo };
  }
  function tartomanyElemez(szoveg, kezdet, tipusok) {
    const nevek = [];
    let pozicio = 0;
    const darabok = szoveg.split(",");
    for (let d = 0; d < darabok.length; d++) {
      const darab = darabok[d];
      const darabKezdet = kezdet + pozicio;
      pozicio += darab.length + 1;
      const vezeto = darab.length - darab.trimStart().length;
      const tiszta = darab.trim();
      if (tiszta === "") {
        return { ok: false, hiba: d === darabok.length - 1 ? "hianyos" : "ervenytelen", oszlop: darabKezdet + vezeto };
      }
      const m = /^([a-zA-Z-]+)(\s*)(\d+(?:\/\d+)*)?(?:(\s*-\s*)(\d+)?)?(.*)$/.exec(tiszta);
      const elemKezdet = darabKezdet + vezeto;
      const illesztes = tipusIllesztes(m ? m[1] : tiszta, tipusok);
      if (!m || illesztes.hiba === "nincs") return { ok: false, hiba: "ervenytelen", oszlop: elemKezdet };
      if (illesztes.hiba === "ketertelmu") return { ok: false, hiba: "ketertelmu" };
      const tipus2 = illesztes.tipus;
      const [, tipusSzoveg, koz1, szam, kotojel, veg, maradek] = m;
      const szamKezdet = elemKezdet + tipusSzoveg.length + koz1.length;
      if (!szam) {
        if (maradek) return { ok: false, hiba: "ervenytelen", oszlop: szamKezdet };
        return { ok: false, hiba: "hianyos" };
      }
      const ell = szamEllenorzes(szam, tipusok[tipus2]);
      if (!ell.ok) {
        if (ell.eltolas >= szam.length && !kotojel && !maradek) return { ok: false, hiba: "hianyos" };
        return { ok: false, hiba: "ervenytelen", oszlop: szamKezdet + Math.min(ell.eltolas, szam.length) };
      }
      const vegKezdet = szamKezdet + szam.length + (kotojel ? kotojel.length : 0);
      if (maradek) return { ok: false, hiba: "ervenytelen", oszlop: vegKezdet + (veg ? veg.length : 0) };
      if (kotojel && !veg) return { ok: false, hiba: "hianyos" };
      const reszek = szam.split("/").map(Number);
      const elsoPort = reszek[reszek.length - 1];
      const utolsoPort = veg !== void 0 ? Number(veg) : elsoPort;
      const elotag = reszek.slice(0, -1).join("/");
      if (utolsoPort < elsoPort) return { ok: false, hiba: "ervenytelen", oszlop: vegKezdet };
      for (let p = elsoPort; p <= utolsoPort; p++) {
        const sz = (elotag ? elotag + "/" : "") + p;
        if (!tipusok[tipus2].includes(sz)) return { ok: false, hiba: "ervenytelen", oszlop: vegKezdet };
        const nev = tipus2 + sz;
        if (!nevek.includes(nev)) nevek.push(nev);
      }
    }
    return { ok: true, nevek };
  }

  // src/mag/ip.js
  function ipSzam(szoveg) {
    if (typeof szoveg !== "string") return null;
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(szoveg.trim());
    if (!m) return null;
    const reszek = m.slice(1).map(Number);
    if (reszek.some((r) => r > 255)) return null;
    return (reszek[0] << 24 >>> 0) + (reszek[1] << 16) + (reszek[2] << 8) + reszek[3];
  }
  function ipSzoveg(szam) {
    return [24, 16, 8, 0].map((t) => szam >>> t & 255).join(".");
  }
  function ervenyesIp(szoveg) {
    return ipSzam(szoveg) !== null;
  }
  function ervenyesMaszk(szoveg) {
    const m = ipSzam(szoveg);
    if (m === null || m === 0) return false;
    const inv = ~m >>> 0;
    return (inv + 1 & inv) === 0;
  }
  function prefixHossz(maszk) {
    let m = ipSzam(maszk);
    let n = 0;
    while (m & 2147483648) {
      n++;
      m = m << 1 >>> 0;
    }
    return n;
  }
  function egyHalozat(a, b, maszk) {
    const x = ipSzam(a);
    const y = ipSzam(b);
    const m = ipSzam(maszk);
    if (x === null || y === null || m === null) return false;
    return (x & m) >>> 0 === (y & m) >>> 0;
  }
  function gepcimHiba(ip, maszk) {
    const x = ipSzam(ip);
    const m = ipSzam(maszk);
    if (x === null) return "Érvénytelen IP-cím.";
    if (m === null || !ervenyesMaszk(maszk)) return "Érvénytelen alhálózati maszk.";
    const elso = x >>> 24;
    if (elso === 0 || elso === 127 || elso >= 224) return "Ez a cím nem adható egy gépnek.";
    const gep = (x & ~m) >>> 0;
    const gepResz = ~m >>> 0;
    if (gepResz > 1 && gep === 0) return "Ez a hálózat címe, gépnek nem adható.";
    if (gepResz > 1 && gep === gepResz) return "Ez a hálózat szórási címe, gépnek nem adható.";
    return null;
  }
  function maszkSzam(hossz) {
    return hossz === 0 ? 0 : 4294967295 << 32 - hossz >>> 0;
  }
  function maszkSzoveg(hossz) {
    return ipSzoveg(maszkSzam(hossz));
  }
  function halozatSzam(ip, hossz) {
    return (ip & maszkSzam(hossz)) >>> 0;
  }
  function osztalyos(ip) {
    const elso = ip >>> 24;
    const hossz = elso < 128 ? 8 : elso < 192 ? 16 : 24;
    return { halozat: halozatSzam(ip, hossz), hossz };
  }

  // src/mag/ipv6.js
  function ipv6Elemez(szoveg) {
    if (typeof szoveg !== "string") return null;
    const s = szoveg.trim();
    if (!/^[0-9a-fA-F:]+$/.test(s) || s.length < 2) return null;
    const dupla = s.split("::");
    if (dupla.length > 2) return null;
    const darabol = (r) => r === "" ? [] : r.split(":");
    const eleje = darabol(dupla[0]);
    const vege = dupla.length === 2 ? darabol(dupla[1]) : [];
    const jo = (x) => /^[0-9a-fA-F]{1,4}$/.test(x);
    if (!eleje.every(jo) || !vege.every(jo)) return null;
    let reszek;
    if (dupla.length === 2) {
      const hiany = 8 - eleje.length - vege.length;
      if (hiany < 1) return null;
      reszek = [...eleje, ...new Array(hiany).fill("0"), ...vege];
    } else {
      reszek = eleje;
    }
    if (reszek.length !== 8) return null;
    return reszek.map((r) => parseInt(r, 16));
  }
  function ipv6Szoveg(c) {
    let legKezd = -1;
    let legHossz = 0;
    for (let i = 0; i < 8; ) {
      if (c[i] !== 0) {
        i++;
        continue;
      }
      let j = i;
      while (j < 8 && c[j] === 0) j++;
      if (j - i > legHossz && j - i >= 2) {
        legKezd = i;
        legHossz = j - i;
      }
      i = j;
    }
    const hex = (x) => x.toString(16).toUpperCase();
    if (legKezd < 0) return c.map(hex).join(":");
    const eleje = c.slice(0, legKezd).map(hex).join(":");
    const vege = c.slice(legKezd + legHossz).map(hex).join(":");
    return `${eleje}::${vege}`;
  }
  function ipv6Normal(szoveg) {
    const c = ipv6Elemez(szoveg);
    return c ? ipv6Szoveg(c) : null;
  }
  function ipv6PrefixElemez(szoveg) {
    const m = /^([^/\s]+)\/(\d{1,3})$/.exec(String(szoveg).trim());
    if (!m) return null;
    const cim2 = ipv6Elemez(m[1]);
    const hossz = Number(m[2]);
    if (!cim2 || hossz > 128) return null;
    return { cim: cim2, hossz };
  }
  function ipv6Halozat(c, hossz) {
    return c.map((x, i) => {
      const bitek = Math.max(0, Math.min(16, hossz - i * 16));
      const maszk = bitek === 0 ? 0 : 65535 << 16 - bitek & 65535;
      return x & maszk;
    });
  }
  function ipv6EgyHalozat(a, b, hossz) {
    const x = ipv6Halozat(a, hossz);
    const y = ipv6Halozat(b, hossz);
    return x.every((v, i) => v === y[i]);
  }
  function linkLocalE(c) {
    return (c[0] & 65472) === 65152;
  }
  function csoportcimE(c) {
    return (c[0] & 65280) === 65280;
  }
  function eui64LinkLocal(mac) {
    const b = mac.match(/../g).map((x) => parseInt(x, 16));
    b[0] ^= 2;
    return [65152, 0, 0, 0, b[0] << 8 | b[1], b[2] << 8 | 255, 254 << 8 | b[3], b[4] << 8 | b[5]];
  }
  function ipv6CsoportMac(c) {
    const h4 = (x) => x.toString(16).padStart(4, "0");
    return "3333" + h4(c[6]) + h4(c[7]);
  }
  function solicitedNode(c) {
    return [65282, 0, 0, 0, 0, 1, 65280 | c[6] & 255, c[7]];
  }
  var RIPNG_CSOPORT = [65282, 0, 0, 0, 0, 0, 0, 9];

  // src/cli/ertelmezo.js
  function szavakra(sor2) {
    const tokenek = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(sor2)) !== null) tokenek.push({ szoveg: m[0], kezdet: m.index });
    return tokenek;
  }
  var PARAM_TIPUSOK = {
    /** Egész szám egy tartományban, pl. <1-4094> */
    szam: {
      nev: (e) => e.nev || `<${e.min}-${e.max}>`,
      illeszt(e, tokenek, i) {
        const t = tokenek[i];
        if (!/^\d+$/.test(t.szoveg)) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet };
        const n = Number(t.szoveg);
        if (n < e.min || n > e.max) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet };
        return { ok: true, ertek: n, kovetkezo: i + 1 };
      },
      sugoElemek: (e) => [{ nev: PARAM_TIPUSOK.szam.nev(e), sugo: e.sugo }],
      reszleges: (e, r) => /^\d+$/.test(r) ? [PARAM_TIPUSOK.szam.nev(e)] : [],
      kiegeszit: () => null
    },
    /** Egyetlen szó (szóköz nélkül), pl. gépnév, VLAN-név */
    szo: {
      nev: (e) => e.nev || "WORD",
      illeszt(e, tokenek, i) {
        const t = tokenek[i];
        if (e.maxHossz && t.szoveg.length > e.maxHossz) {
          return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet + e.maxHossz };
        }
        return { ok: true, ertek: t.szoveg, kovetkezo: i + 1 };
      },
      sugoElemek: (e) => [{ nev: PARAM_TIPUSOK.szo.nev(e), sugo: e.sugo }],
      reszleges: (e) => [PARAM_TIPUSOK.szo.nev(e)],
      kiegeszit: () => null
    },
    /** IPv4-cím vagy -maszk pontozott alakban, pl. 10.1.12.0 (az érték egységes szöveg) */
    ipv4: {
      nev: (e) => e.nev || "A.B.C.D",
      illeszt(e, tokenek, i) {
        const t = tokenek[i];
        const n = ipSzam(t.szoveg);
        if (n === null) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet + ipv4HibaHely(t.szoveg) };
        return { ok: true, ertek: ipSzoveg(n), kovetkezo: i + 1 };
      },
      sugoElemek: (e) => [{ nev: PARAM_TIPUSOK.ipv4.nev(e), sugo: e.sugo }],
      reszleges: (e, r) => /^[\d.]+$/.test(r) ? [PARAM_TIPUSOK.ipv4.nev(e)] : [],
      kiegeszit: () => null
    },
    /** IPv6-cím előtaghossz nélkül, pl. FE80::1 (az érték egységes, nagybetűs rövid alak) */
    ipv6: {
      nev: (e) => e.nev || "X:X:X:X::X",
      illeszt(e, tokenek, i) {
        const t = tokenek[i];
        const c = t.szoveg.includes("/") ? null : ipv6Elemez(t.szoveg);
        if (!c) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet };
        return { ok: true, ertek: ipv6Szoveg(c), kovetkezo: i + 1 };
      },
      sugoElemek: (e) => [{ nev: PARAM_TIPUSOK.ipv6.nev(e), sugo: e.sugo }],
      reszleges: (e, r) => /^[0-9a-fA-F:]+$/.test(r) ? [PARAM_TIPUSOK.ipv6.nev(e)] : [],
      kiegeszit: () => null
    },
    /** IPv6-cím előtaghosszal, pl. 2001:DB8:ACAD:1::1/64 → { cim, hossz } */
    "ipv6-prefix": {
      nev: (e) => e.nev || "X:X:X:X::X/<0-128>",
      illeszt(e, tokenek, i) {
        const t = tokenek[i];
        const m = /^([^/]+)\/(\d{1,3})$/.exec(t.szoveg);
        const c = m && ipv6Elemez(m[1]);
        if (!c) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet };
        const hossz = Number(m[2]);
        if (hossz > 128) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet + m[1].length + 1 };
        return { ok: true, ertek: { cim: ipv6Szoveg(c), hossz }, kovetkezo: i + 1 };
      },
      sugoElemek: (e) => [{ nev: PARAM_TIPUSOK["ipv6-prefix"].nev(e), sugo: e.sugo }],
      reszleges: (e, r) => /^[0-9a-fA-F:/]+$/.test(r) ? [PARAM_TIPUSOK["ipv6-prefix"].nev(e)] : [],
      kiegeszit: () => null
    },
    /** OSPF-terület: szám (0–4294967295) vagy IPv4-alakú azonosító (0.0.0.0) → szám */
    terulet: {
      nev: () => "<0-4294967295>",
      illeszt(e, tokenek, i) {
        const t = tokenek[i];
        if (/^\d+$/.test(t.szoveg)) {
          const n2 = Number(t.szoveg);
          if (n2 > 4294967295) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet };
          return { ok: true, ertek: n2, kovetkezo: i + 1 };
        }
        const n = ipSzam(t.szoveg);
        if (n === null) return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet + (/^[\d.]+$/.test(t.szoveg) ? ipv4HibaHely(t.szoveg) : 0) };
        return { ok: true, ertek: n >>> 0, kovetkezo: i + 1 };
      },
      sugoElemek: (e) => [{ nev: "<0-4294967295>", sugo: e.sugo }, { nev: "A.B.C.D", sugo: `${e.sugo} (IP-cím alakban)` }],
      reszleges: (e, r) => /^[\d.]+$/.test(r) ? ["<0-4294967295>", "A.B.C.D"] : [],
      kiegeszit: () => null
    },
    /** A sor teljes maradéka szövegként (pl. description) */
    sor: {
      maradekot: true,
      nev: (e) => e.nev || "LINE",
      illeszt(e, tokenek, i, sor2) {
        return { ok: true, ertek: sor2.slice(tokenek[i].kezdet).trimEnd(), kovetkezo: tokenek.length };
      },
      sugoElemek: (e) => [{ nev: e.nev || "LINE", sugo: e.sugo }],
      reszleges: (e) => [e.nev || "LINE"],
      kiegeszit: () => null
    },
    /** Egy interfész, pl. fa0/1 vagy „FastEthernet 0/1” (egy vagy két szó) */
    interfesz: {
      illeszt(e, tokenek, i, sor2, kornyezet) {
        const r = interfeszElemez(tokenek, i, kornyezet.portTipusok || {});
        if (!r.ok) return r;
        return { ok: true, ertek: r.nev, kovetkezo: r.kovetkezo };
      },
      sugoElemek: (e, kornyezet) => tipusSugo(e, kornyezet),
      reszleges: (e, r, kornyezet) => interfeszReszleges(r, kornyezet),
      kiegeszit: (e, r, kornyezet) => interfeszKiegeszit(r, kornyezet)
    },
    /** Interfész-tartomány: az interface range utáni teljes szöveg */
    "interfesz-tartomany": {
      maradekot: true,
      illeszt(e, tokenek, i, sor2, kornyezet) {
        const kezdet = tokenek[i].kezdet;
        const r = tartomanyElemez(sor2.slice(kezdet), kezdet, kornyezet.portTipusok || {});
        if (!r.ok) return r;
        return { ok: true, ertek: r.nevek, kovetkezo: tokenek.length };
      },
      sugoElemek: (e, kornyezet) => tipusSugo(e, kornyezet),
      reszleges: (e, r, kornyezet) => interfeszReszleges(r, kornyezet),
      kiegeszit: (e, r, kornyezet) => interfeszKiegeszit(r, kornyezet)
    }
  };
  function paramTipusHozzaad(nev, tipus2) {
    PARAM_TIPUSOK[nev] = tipus2;
  }
  function ipv4HibaHely(szoveg) {
    const reszek = szoveg.split(".");
    let hely = 0;
    for (let i = 0; i < reszek.length; i++) {
      const r = reszek[i];
      if (i > 3 || !/^\d{1,3}$/.test(r) || Number(r) > 255) {
        const m = /^\d*/.exec(r)[0];
        return hely + (Number(m) > 255 || m.length > 3 ? 0 : m.length);
      }
      hely += r.length + 1;
    }
    return szoveg.length;
  }
  function tipusSugo(e, kornyezet) {
    const tipusok = Object.keys(kornyezet.portTipusok || {});
    const leirasok = kornyezet.tipusLeirasok || {};
    return tipusok.map((t) => ({ nev: t, sugo: leirasok[t] || t }));
  }
  function interfeszReszleges(r, kornyezet) {
    const tipusok = kornyezet.portTipusok || {};
    const m = /^([a-zA-Z-]+)(.*)$/.exec(r);
    if (!m) return [];
    if (m[2] === "") return tipusIllesztes(m[1], tipusok).jeloltek;
    const ill = tipusIllesztes(m[1], tipusok);
    if (!ill.tipus) return [];
    return szamReszleges(m[2], tipusok[ill.tipus]);
  }
  function szamReszleges(szam, letezok) {
    const reszek = szam.split("/");
    const melyikResz = reszek.length - 1;
    const elotag = reszek.slice(0, -1).join("/");
    const illok = letezok.filter((s) => s.startsWith(elotag ? elotag + "/" : ""));
    if (illok.length === 0) return [];
    const ertekek2 = [...new Set(illok.map((s) => Number(s.split("/")[melyikResz])))].sort((a, b) => a - b);
    const utolso = reszek[melyikResz];
    if (utolso !== "" && !ertekek2.some((v) => String(v).startsWith(utolso))) return [];
    const teljes = utolso !== "" && ertekek2.includes(Number(utolso));
    const vanMeg = illok.some((s) => s.split("/").length > melyikResz + 1);
    if (teljes && vanMeg) return ["/"];
    return [`<${ertekek2[0]}-${ertekek2[ertekek2.length - 1]}>`];
  }
  function interfeszKiegeszit(r, kornyezet) {
    if (!/^[a-zA-Z-]+$/.test(r)) return null;
    const ill = tipusIllesztes(r, kornyezet.portTipusok || {});
    return ill.tipus || null;
  }
  function ujCsomopont() {
    return { kulcsszavak: [], parameterek: [], parancs: null, tovabb: null };
  }
  function azonosParam(a, b) {
    return a.param === b.param && a.kulcs === b.kulcs && a.min === b.min && a.max === b.max;
  }
  function faEpites(parancsok2) {
    const fak = {};
    for (const parancs of parancsok2) {
      for (const mod of parancs.modok) {
        let cs = fak[mod] = fak[mod] || ujCsomopont();
        for (const elem6 of parancs.szavak) {
          if (elem6.tovabb) {
            cs.tovabb = elem6.tovabb;
            break;
          }
          if (elem6.szo) {
            let gy = cs.kulcsszavak.find((k) => k.elem.szo.toLowerCase() === elem6.szo.toLowerCase());
            if (!gy) cs.kulcsszavak.push(gy = { elem: elem6, csomopont: ujCsomopont() });
            cs = gy.csomopont;
          } else if (elem6.param) {
            if (!PARAM_TIPUSOK[elem6.param]) throw new Error(`Ismeretlen paramétertípus: ${elem6.param}`);
            let gy = cs.parameterek.find((p) => azonosParam(p.elem, elem6));
            if (!gy) cs.parameterek.push(gy = { elem: elem6, csomopont: ujCsomopont() });
            cs = gy.csomopont;
          } else {
            throw new Error("Hibás parancsleírás: " + JSON.stringify(elem6));
          }
        }
        if (!parancs.szavak.some((e) => e.tovabb)) {
          if (cs.parancs) {
            throw new Error(`Kétszer van leírva ugyanaz a parancs (${mod}): ${parancs.szavak.map((e) => e.szo || e.param).join(" ")}`);
          }
          cs.parancs = parancs;
        }
      }
    }
    return fak;
  }
  function kulcsszoJeloltek(cs, szoveg) {
    const kis = szoveg.toLowerCase();
    const pontos = cs.kulcsszavak.find((k) => k.elem.szo.toLowerCase() === kis);
    if (pontos) return [pontos];
    return cs.kulcsszavak.filter((k) => k.elem.szo.toLowerCase().startsWith(kis));
  }
  function bejar(fak, mod, tokenek, sor2, kornyezet, { megallMaradeknal = false } = {}) {
    let aktMod = mod;
    let cs = fak[aktMod];
    let gyokerKezdet = 0;
    const ertekek2 = {};
    if (!cs) return { ok: false, hiba: "ervenytelen", oszlop: tokenek[0] ? tokenek[0].kezdet : 0, tokenIndex: 0, mod, ertekek: ertekek2, gyokerKezdet };
    let i = 0;
    while (i < tokenek.length) {
      if (cs.tovabb) {
        aktMod = cs.tovabb;
        cs = fak[aktMod];
        gyokerKezdet = i;
        continue;
      }
      const t = tokenek[i];
      const jeloltek = kulcsszoJeloltek(cs, t.szoveg);
      if (cs.parancs && cs.parancs.nincsMeg && jeloltek.length === 0 && cs.parameterek.length === 0) break;
      if (jeloltek.length === 1) {
        cs = jeloltek[0].csomopont;
        i++;
        continue;
      }
      if (jeloltek.length > 1) {
        return { ok: false, hiba: "ketertelmu", tokenIndex: i, mod: aktMod, ertekek: ertekek2, gyokerKezdet };
      }
      let illett = false;
      let legjobbHiba = null;
      for (const p of cs.parameterek) {
        const tipus2 = PARAM_TIPUSOK[p.elem.param];
        if (megallMaradeknal && tipus2.maradekot) {
          return { ok: true, cs, mod: aktMod, ertekek: ertekek2, gyokerKezdet, maradekParam: p, maradekIndex: i };
        }
        const r = tipus2.illeszt(p.elem, tokenek, i, sor2, kornyezet);
        if (r.ok) {
          ertekek2[p.elem.kulcs] = r.ertek;
          cs = p.csomopont;
          i = r.kovetkezo;
          illett = true;
          break;
        }
        if (!legjobbHiba) legjobbHiba = r;
        else if (legjobbHiba.hiba === "ervenytelen" && (r.hiba !== "ervenytelen" || r.oszlop > legjobbHiba.oszlop)) legjobbHiba = r;
      }
      if (illett) continue;
      if (legjobbHiba) {
        return {
          ok: false,
          hiba: legjobbHiba.hiba,
          oszlop: legjobbHiba.oszlop,
          tokenIndex: i,
          mod: aktMod,
          ertekek: ertekek2,
          gyokerKezdet,
          felbeHagyott: legjobbHiba.hiba === "hianyos"
        };
      }
      return { ok: false, hiba: "ervenytelen", oszlop: t.kezdet, tokenIndex: i, mod: aktMod, ertekek: ertekek2, gyokerKezdet };
    }
    return { ok: true, cs, mod: aktMod, ertekek: ertekek2, gyokerKezdet, tokenIndex: i };
  }
  function illeszt(fak, mod, sor2, kornyezet = {}) {
    const tokenek = szavakra(sor2);
    const b = bejar(fak, mod, tokenek, sor2, kornyezet);
    if (!b.ok) return { ...b, tokenek };
    if (b.cs.tovabb || !b.cs.parancs) {
      return { ok: false, hiba: "hianyos", tokenIndex: tokenek.length, gyokerKezdet: b.gyokerKezdet, mod: b.mod, tokenek };
    }
    return { ok: true, parancs: b.cs.parancs, ertekek: b.ertekek, mod: b.mod, tokenek };
  }
  function sugo(fak, mod, sor2, kornyezet = {}) {
    const tokenek = szavakra(sor2);
    const reszleges = sor2 === "" || /\s$/.test(sor2) ? "" : tokenek.pop().szoveg;
    const b = bejar(fak, mod, tokenek, sor2, kornyezet, { megallMaradeknal: true });
    if (!b.ok) {
      if (b.felbeHagyott && reszleges === "") {
        return interfeszSzamSugo(tokenek, b, kornyezet) || { ...b, tokenek };
      }
      if (b.felbeHagyott && reszleges !== "") {
        const t = tokenek[b.tokenIndex];
        const ill = tipusIllesztes(t.szoveg, kornyezet.portTipusok || {});
        if (ill.tipus) {
          const szavak2 = szamReszleges(reszleges, kornyezet.portTipusok[ill.tipus]);
          if (szavak2.length) return { ok: true, fajta: "szavak", szavak: szavak2 };
        }
      }
      return { ...b, tokenek };
    }
    if (b.maradekParam) {
      return tartomanySugo(b, tokenek, reszleges, sor2, kornyezet);
    }
    let cs = b.cs;
    if (cs.tovabb) cs = fak[cs.tovabb];
    if (tokenek.length > 0 && cs.parancs && cs.parancs.nincsMeg) {
      const nincsTovabb = cs.kulcsszavak.length === 0 && cs.parameterek.length === 0;
      if (nincsTovabb) {
        const szavak2 = cs.parancs.szavak;
        return { ok: true, fajta: "lista", elemek: [{ nev: "<cr>", sugo: szavak2[szavak2.length - 1].sugo }], cr: false, gyoker: false };
      }
    }
    if (reszleges === "") {
      const elemek = [];
      for (const p of cs.parameterek) elemek.push(...PARAM_TIPUSOK[p.elem.param].sugoElemek(p.elem, kornyezet));
      const kulcsok = cs.kulcsszavak.map((k) => ({ nev: k.elem.szo, sugo: k.elem.sugo || "" }));
      kulcsok.sort((a, b2) => a.nev.localeCompare(b2.nev, "en"));
      elemek.push(...kulcsok);
      return { ok: true, fajta: "lista", elemek, cr: !!cs.parancs, gyoker: tokenek.length === 0 };
    }
    const kis = reszleges.toLowerCase();
    const szavak = cs.kulcsszavak.filter((k) => k.elem.szo.toLowerCase().startsWith(kis)).map((k) => k.elem.szo);
    szavak.sort((a, c) => a.localeCompare(c, "en"));
    for (const p of cs.parameterek) szavak.push(...PARAM_TIPUSOK[p.elem.param].reszleges(p.elem, reszleges, kornyezet));
    if (szavak.length === 0) {
      return { ok: false, hiba: "ismeretlen", tokenIndex: tokenek.length, gyokerKezdet: b.gyokerKezdet, tokenek };
    }
    return { ok: true, fajta: "szavak", szavak: [...new Set(szavak)] };
  }
  function interfeszSzamSugo(tokenek, b, kornyezet) {
    const t = tokenek[b.tokenIndex];
    if (!t) return null;
    const ill = tipusIllesztes(t.szoveg, kornyezet.portTipusok || {});
    if (!ill.tipus) return null;
    const letezok = kornyezet.portTipusok[ill.tipus];
    const elsok = [...new Set(letezok.map((s) => Number(s.split("/")[0])))].sort((a, c) => a - c);
    return {
      ok: true,
      fajta: "lista",
      elemek: [{ nev: `<${elsok[0]}-${elsok[elsok.length - 1]}>`, sugo: `${ill.tipus}-port száma (modul/port)` }],
      cr: false,
      gyoker: false
    };
  }
  function tartomanySugo(b, tokenek, reszleges, sor2, kornyezet) {
    const p = b.maradekParam;
    const tipus2 = PARAM_TIPUSOK[p.elem.param];
    const eddigiTokenek = tokenek.slice(b.maradekIndex);
    if (tipus2.maradekSugo) {
      const r = tipus2.maradekSugo(p.elem, eddigiTokenek, reszleges, kornyezet);
      if (!r.ok) return { ...r, tokenIndex: r.tokenIndex === void 0 ? tokenek.length : b.maradekIndex + r.tokenIndex, gyokerKezdet: b.gyokerKezdet, tokenek };
      return r;
    }
    if (eddigiTokenek.length === 0) {
      if (reszleges === "") return { ok: true, fajta: "lista", elemek: tipus2.sugoElemek(p.elem, kornyezet), cr: false, gyoker: false };
      const szavak = tipus2.reszleges(p.elem, reszleges, kornyezet);
      if (szavak.length) return { ok: true, fajta: "szavak", szavak };
      return { ok: false, hiba: "ismeretlen", tokenIndex: tokenek.length, gyokerKezdet: b.gyokerKezdet, tokenek };
    }
    if (p.elem.param === "sor") {
      if (reszleges !== "") return { ok: true, fajta: "szavak", szavak: tipus2.reszleges(p.elem, reszleges, kornyezet) };
      return { ok: true, fajta: "lista", elemek: tipus2.sugoElemek(p.elem, kornyezet), cr: true, gyoker: false };
    }
    const kezdet = eddigiTokenek[0].kezdet;
    const vizsgalt = reszleges === "" ? sor2 : sor2.slice(0, sor2.length - reszleges.length);
    const szoveg = vizsgalt.slice(kezdet).trimEnd();
    if (reszleges === "") {
      if (/[-,]$/.test(szoveg)) {
        return { ok: true, fajta: "lista", elemek: /-$/.test(szoveg) ? [{ nev: "<1-24>", sugo: "A tartomány utolsó portja" }] : tipus2.sugoElemek(p.elem, kornyezet), cr: false, gyoker: false };
      }
      const r = tartomanyElemez(szoveg, kezdet, kornyezet.portTipusok || {});
      if (!r.ok) return { ok: false, hiba: r.hiba, oszlop: r.oszlop, tokenIndex: tokenek.length, gyokerKezdet: b.gyokerKezdet, tokenek };
      return {
        ok: true,
        fajta: "lista",
        elemek: [
          { nev: "-", sugo: "Tartomány: az első és az utolsó port között mindegyik" },
          { nev: ",", sugo: "Újabb port vagy tartomány hozzáadása a listához" }
        ],
        cr: true,
        gyoker: false
      };
    }
    return { ok: true, fajta: "szavak", szavak: tipus2.reszleges(p.elem, reszleges, kornyezet) };
  }
  function kiegeszit(fak, mod, sor2, kornyezet = {}) {
    if (sor2 === "" || /\s$/.test(sor2)) return null;
    const tokenek = szavakra(sor2);
    const utolso = tokenek.pop();
    const b = bejar(fak, mod, tokenek, sor2, kornyezet, { megallMaradeknal: true });
    if (!b.ok) return null;
    const eleje = sor2.slice(0, utolso.kezdet);
    if (b.maradekParam) {
      const tipus2 = PARAM_TIPUSOK[b.maradekParam.elem.param];
      const t = tipus2.maradekKiegeszit ? tipus2.maradekKiegeszit(b.maradekParam.elem, tokenek.slice(b.maradekIndex), utolso.szoveg, kornyezet) : tipus2.kiegeszit(b.maradekParam.elem, utolso.szoveg, kornyezet);
      return t ? eleje + t : null;
    }
    let cs = b.cs;
    if (cs.tovabb) cs = fak[cs.tovabb];
    const jeloltek = kulcsszoJeloltek(cs, utolso.szoveg);
    if (jeloltek.length === 1) return eleje + jeloltek[0].elem.szo + " ";
    if (jeloltek.length > 1) return null;
    for (const p of cs.parameterek) {
      const t = PARAM_TIPUSOK[p.elem.param].kiegeszit(p.elem, utolso.szoveg, kornyezet);
      if (t) return eleje + t;
    }
    return null;
  }

  // src/cli/terminal-munkamenet.js
  var TORTENET_MERET = 10;
  var Munkamenet = class {
    /**
     * @param {Object} p
     * @param {Object} p.szemelyiseg – a gyártói réteg (pl. ios)
     * @param {Object} p.eszkoz      – az eszköz állapota (modell)
     * @param {Ora} [p.ora]          – szimulált óra (a naplóüzenetek időbélyegéhez)
     */
    constructor({ szemelyiseg: szemelyiseg2, eszkoz, ora }) {
      this.szemelyiseg = szemelyiseg2;
      this.eszkoz = eszkoz;
      this.ora = ora || new Ora();
      this.fak = faEpites(szemelyiseg2.parancsok);
      this.mod = szemelyiseg2.kezdoMod;
      this.kontextus = {};
      this.tortenetek = {};
      this.varakozas = null;
      this.figyelok = [];
    }
    /** Feliratkozás: minden parancs után szól (pl. a nézetnek, hogy frissítse a gépnevet). */
    figyel(fn) {
      this.figyelok.push(fn);
    }
    /** Az aktuális prompt, pl. „Switch(config)#”. */
    prompt() {
      if (this.varakozas) return this.varakozas.prompt;
      return this.szemelyiseg.modok[this.mod].prompt(this.eszkoz.hostname);
    }
    /** Az eszköz adatai, amelyekre az értelmezőnek szüksége van (pl. milyen portok vannak). */
    kornyezet() {
      return this.szemelyiseg.kornyezet(this.eszkoz);
    }
    /** Az aktuális módcsoport előzményei (a legrégebbi elöl). */
    tortenet() {
      const csoport = this.szemelyiseg.modok[this.mod].tortenet;
      return this.tortenetek[csoport] || [];
    }
    /** @private */
    tortenetbe(sor2) {
      const csoport = this.szemelyiseg.modok[this.mod].tortenet;
      const lista7 = this.tortenetek[csoport] = this.tortenetek[csoport] || [];
      if (lista7[lista7.length - 1] !== sor2) lista7.push(sor2);
      while (lista7.length > TORTENET_MERET) lista7.shift();
    }
    /**
     * A parancsoknak átadott „eszköztár”.
     * @private
     * @param {KimenetElem[]} kimenet – ide gyűlik a kiírt szöveg
     */
    ctx(kimenet) {
      const mm = this;
      return {
        eszkoz: mm.eszkoz,
        ora: mm.ora,
        get mod() {
          return mm.mod;
        },
        get kontextus() {
          return mm.kontextus;
        },
        /** Sorok kiírása. */
        kiir: (...sorok2) => kimenet.push(...sorok2),
        /** Időbélyeges naplóüzenet, pl. „*Mar  1 00:01:02.345: %SYS-5-…”. */
        naplo: (uzenet) => kimenet.push(`${naploIdobelyeg(mm.ora.ido)}: ${uzenet}`),
        /** Várakozás a kiírás közben (pl. névfeloldás). */
        varj: (ms) => kimenet.push({ varj: ms }),
        /** Módváltás; a személyiség „modValtasKor” része is lefut (pl. naplóüzenet). */
        modValt: (uj, kontextus = {}) => {
          const regi = mm.mod;
          mm.mod = uj;
          mm.kontextus = kontextus;
          if (mm.szemelyiseg.modValtasKor) mm.szemelyiseg.modValtasKor(regi, uj, mm.ctx(kimenet), mm);
        },
        /** Kérdés az eszköz részéről: a következő beírt sort a `valasz` kapja meg. */
        kerdez: (promptSzoveg, valasz) => {
          mm.varakozas = { prompt: promptSzoveg, valasz };
        },
        /** Az aktuális prompt (pl. a naplóüzenet előtti sorhoz). */
        prompt: () => mm.prompt()
      };
    }
    /** @private */
    ertesit() {
      for (const fn of this.figyelok) fn();
    }
    /**
     * Egy beírt sor (Enter) feldolgozása.
     * @param {string} sor
     * @returns {{kimenet: KimenetElem[], lapozhato: boolean}}
     */
    bevitel(sor2) {
      const kimenet = [];
      const ctx = this.ctx(kimenet);
      if (this.varakozas) {
        const { valasz } = this.varakozas;
        this.varakozas = null;
        valasz(sor2, ctx);
        this.ertesit();
        return { kimenet, lapozhato: false };
      }
      if (sor2.trim() === "") return { kimenet, lapozhato: false };
      this.tortenetbe(sor2);
      const kornyezet = this.kornyezet();
      const promptSzoveg = this.prompt();
      let r = illeszt(this.fak, this.mod, sor2, kornyezet);
      const visszaesik = this.szemelyiseg.modok[this.mod].visszaesik;
      if (!r.ok && visszaesik) {
        const r2 = illeszt(this.fak, visszaesik, sor2, kornyezet);
        if (r2.ok) {
          this.mod = visszaesik;
          this.kontextus = {};
          r = r2;
        } else if (r.hiba === "ervenytelen" && (r2.hiba !== "ervenytelen" || r2.oszlop > r.oszlop)) {
          r = r2;
        }
      }
      if (!r.ok) {
        const info = { sor: sor2, prompt: promptSzoveg, mod: this.mod, modAdat: this.szemelyiseg.modok[this.mod] };
        kimenet.push(...this.szemelyiseg.formazHiba(r, info));
        return { kimenet, lapozhato: false };
      }
      r.parancs.vegrehajt(ctx, r.ertekek);
      this.ertesit();
      return { kimenet, lapozhato: !!r.parancs.lapozhato };
    }
    /**
     * A ? súgó. A `sor` a ? ELŐTTI szöveg.
     * @returns {{kimenet: string[], sor: string}} – a kiírandó súgó, és a sor, amit vissza kell írni a beviteli mezőbe
     */
    sugo(sor2) {
      if (this.varakozas) return { kimenet: [], sor: sor2 };
      const kornyezet = this.kornyezet();
      let r = sugo(this.fak, this.mod, sor2, kornyezet);
      const visszaesik = this.szemelyiseg.modok[this.mod].visszaesik;
      if (!r.ok && visszaesik && sor2.trim() !== "") {
        const r2 = sugo(this.fak, visszaesik, sor2, kornyezet);
        if (r2.ok) r = r2;
      }
      const info = { sor: sor2, prompt: this.prompt(), mod: this.mod, modAdat: this.szemelyiseg.modok[this.mod] };
      return { kimenet: this.szemelyiseg.formazSugo(r, info), sor: sor2 };
    }
    /**
     * Tab-kiegészítés.
     * @returns {string|null} – a kiegészített sor, vagy null
     */
    kiegeszit(sor2) {
      if (this.varakozas) return null;
      const kornyezet = this.kornyezet();
      const r = kiegeszit(this.fak, this.mod, sor2, kornyezet);
      if (r !== null) return r;
      const visszaesik = this.szemelyiseg.modok[this.mod].visszaesik;
      return visszaesik ? kiegeszit(this.fak, visszaesik, sor2, kornyezet) : null;
    }
    /**
     * Ctrl+Z: konfigurációs módból vissza a privilegizált módba (mint az „end”).
     * @returns {{kimenet: KimenetElem[]}}
     */
    ctrlZ() {
      const kimenet = [];
      if (!this.varakozas && this.szemelyiseg.ctrlZ) {
        this.szemelyiseg.ctrlZ(this.ctx(kimenet), this);
        this.ertesit();
      }
      return { kimenet };
    }
  };

  // src/gyartok/ios/modok.js
  var MODOK = {
    felhasznalo: {
      prompt: (h) => `${h}>`,
      exec: true,
      tortenet: "exec",
      sugoFejlec: "Exec commands:"
    },
    priv: {
      prompt: (h) => `${h}#`,
      exec: true,
      tortenet: "exec",
      sugoFejlec: "Exec commands:"
    },
    konfig: {
      prompt: (h) => `${h}(config)#`,
      konfig: true,
      tortenet: "konfig",
      sugoFejlec: "Configure commands:"
    },
    "konfig-if": {
      prompt: (h) => `${h}(config-if)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Interface configuration commands:"
    },
    "konfig-if-l3": {
      prompt: (h) => `${h}(config-if)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Interface configuration commands:"
    },
    "konfig-if-svi": {
      prompt: (h) => `${h}(config-if)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Interface configuration commands:"
    },
    "konfig-if-tartomany": {
      prompt: (h) => `${h}(config-if-range)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Interface configuration commands:"
    },
    "konfig-router": {
      prompt: (h) => `${h}(config-router)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Router configuration commands:"
    },
    "konfig-rtr": {
      prompt: (h) => `${h}(config-rtr)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "IPv6 RIP router configuration commands:"
    },
    "konfig-ospf": {
      prompt: (h) => `${h}(config-router)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Router configuration commands:"
    },
    "konfig-ospf6": {
      prompt: (h) => `${h}(config-rtr)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Router configuration commands:"
    },
    "konfig-eigrp": {
      prompt: (h) => `${h}(config-router)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Router configuration commands:"
    },
    "konfig-eigrp6": {
      prompt: (h) => `${h}(config-rtr)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Router configuration commands:"
    },
    "konfig-bgp": {
      prompt: (h) => `${h}(config-router)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Router configuration commands:"
    },
    "konfig-routemap": {
      prompt: (h) => `${h}(config-route-map)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Route Map configuration commands:"
    },
    "konfig-mst": {
      prompt: (h) => `${h}(config-mst)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "MST configuration commands:"
    },
    "konfig-std-nacl": {
      prompt: (h) => `${h}(config-std-nacl)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Standard Access List configuration commands:"
    },
    "konfig-ext-nacl": {
      prompt: (h) => `${h}(config-ext-nacl)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Ext Access List configuration commands:"
    },
    "konfig-line": {
      prompt: (h) => `${h}(config-line)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Line configuration commands:"
    },
    "konfig-sec-zone": {
      prompt: (h) => `${h}(config-sec-zone)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Security zone configuration commands:"
    },
    "konfig-sec-zone-pair": {
      prompt: (h) => `${h}(config-sec-zone-pair)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Security zone-pair configuration commands:"
    },
    "konfig-cmap": {
      prompt: (h) => `${h}(config-cmap)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Inspect class-map configuration commands:"
    },
    "konfig-pmap": {
      prompt: (h) => `${h}(config-pmap)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "Policy-map configuration commands:"
    },
    "konfig-pmap-c": {
      prompt: (h) => `${h}(config-pmap-c)#`,
      konfig: true,
      visszaesik: "konfig",
      sajatExit: true,
      tortenet: "konfig",
      sugoFejlec: "Policy-map class configuration commands:"
    },
    "konfig-vlan": {
      prompt: (h) => `${h}(config-vlan)#`,
      konfig: true,
      visszaesik: "konfig",
      tortenet: "konfig",
      sugoFejlec: "VLAN configuration commands:"
    }
  };
  var KONFIG_MODOK = Object.keys(MODOK).filter((m) => MODOK[m].konfig);
  var ALMODOK = KONFIG_MODOK.filter((m) => m !== "konfig" && !MODOK[m].sajatExit);

  // src/gyartok/ios/uzenetek.js
  var NEVFELOLDAS_VARAKOZAS = 1500;
  function jelzoSor(prompt, oszlop) {
    return " ".repeat(prompt.length + oszlop) + "^";
  }
  function formazHiba(r, info) {
    if (r.hiba === "ketertelmu") return [`% Ambiguous command:  "${info.sor.trim()}"`];
    if (r.hiba === "hianyos") return ["% Incomplete command.", ""];
    if (info.modAdat.exec && r.gyokerKezdet === 0 && r.tokenIndex === 0) {
      if (r.tokenek.length === 1) {
        return [
          `Translating "${r.tokenek[0].szoveg}"...domain server (255.255.255.255)`,
          { varj: NEVFELOLDAS_VARAKOZAS },
          "% Unknown command or computer name, or unable to find computer address"
        ];
      }
      return [jelzoSor(info.prompt, r.tokenek[1].kezdet), "% Invalid input detected at '^' marker.", ""];
    }
    return [jelzoSor(info.prompt, r.oszlop || 0), "% Invalid input detected at '^' marker.", ""];
  }
  function formazSugo(r, info) {
    if (!r.ok) {
      if (r.hiba === "ismeretlen" || r.hiba === "ervenytelen" && r.tokenIndex === 0) return ["% Unrecognized command"];
      if (r.hiba === "ketertelmu") return [`% Ambiguous command:  "${info.sor.trim()}"`];
      if (r.hiba === "hianyos") return ["% Incomplete command.", ""];
      return [jelzoSor(info.prompt, r.oszlop || 0), "% Invalid input detected at '^' marker.", ""];
    }
    if (r.fajta === "szavak") {
      const szel2 = Math.max(...r.szavak.map((s) => s.length)) + 2;
      const egySorban = Math.max(1, Math.floor(80 / szel2));
      const sorok3 = [];
      for (let i = 0; i < r.szavak.length; i += egySorban) {
        sorok3.push(r.szavak.slice(i, i + egySorban).map((s) => s.padEnd(szel2)).join("").trimEnd());
      }
      return [...sorok3, ""];
    }
    const sorok2 = [];
    if (r.gyoker && info.modAdat.sugoFejlec) sorok2.push(info.modAdat.sugoFejlec);
    const szel = Math.max(0, ...r.elemek.map((e) => e.nev.length));
    for (const e of r.elemek) sorok2.push(`  ${e.nev.padEnd(szel)}  ${e.sugo}`.trimEnd());
    if (r.cr) sorok2.push("  <cr>");
    sorok2.push("");
    return sorok2;
  }

  // src/mag/ethernet.js
  var SZORAS = "ffffffffffff";
  var kovetkezoAzon = 1;
  function ujKeretAzon() {
    return kovetkezoAzon++;
  }
  function macNevbol(nev) {
    let h = 2166136261;
    for (let i = 0; i < nev.length; i++) {
      h ^= nev.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    const kever = (x) => {
      x ^= x >>> 16;
      x = Math.imul(x, 2246822507) >>> 0;
      x ^= x >>> 13;
      x = Math.imul(x, 3266489909) >>> 0;
      x ^= x >>> 16;
      return x >>> 0;
    };
    const a = kever(h);
    const b = kever(a ^ 2654435769);
    return "02" + a.toString(16).padStart(8, "0") + (b & 255).toString(16).padStart(2, "0");
  }
  function macPontos(mac) {
    return `${mac.slice(0, 4)}.${mac.slice(4, 8)}.${mac.slice(8, 12)}`;
  }
  function macKotojeles(mac) {
    return mac.toUpperCase().match(/../g).join("-");
  }

  // src/mag/vtp.js
  var VTP_IDOKOZ = 3e5;
  var VTP_MAC = "01000ccccccc";
  function kivonat(szoveg) {
    let h1 = 2166136261;
    let h2 = 16777619;
    for (let i = 0; i < szoveg.length; i++) {
      const c = szoveg.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ c, 1540483477) >>> 0;
    }
    return [h1, h2, Math.imul(h1 ^ h2, 2246822507) >>> 0, Math.imul(h2 + 2654435769, 3266489909) >>> 0];
  }
  function jelszoKivonat(jelszo) {
    return kivonat("jelszo:" + jelszo).join("-");
  }
  function vtpVlanok(sw) {
    const v = {};
    for (const [szam, adat] of Object.entries(sw.vlanok)) if (!adat.gyari) v[szam] = adat.nev;
    return v;
  }
  function vtpMd5(sw) {
    const szoveg = JSON.stringify([sw.vtpTartomany, sw.vtpJelszo, sw.vtpRevizio, vtpVlanok(sw)]);
    const bajtok2 = [];
    for (const sz of kivonat(szoveg)) for (let i = 0; i < 4; i++) bajtok2.push(sz >>> 24 - 8 * i & 255);
    return bajtok2;
  }
  function trunkPortok(sw) {
    return sw.portok.filter((p) => p.fent && !p.csatornaBe && uzemmod(sw, p) === "trunk");
  }
  function hirdethet(sw) {
    return !!sw.halozat && !!sw.vtpTartomany && sw.vtpMod !== "transparent";
  }
  function keret(sw, keres) {
    return {
      forrasMac: sw.mac,
      celMac: VTP_MAC,
      tipus: "vtp",
      adat: {
        kuldo: sw.hostname,
        tartomany: sw.vtpTartomany,
        revizio: sw.vtpRevizio,
        verzio: sw.vtpVerzio,
        jelszoKivonat: jelszoKivonat(sw.vtpJelszo),
        vlanok: vtpVlanok(sw),
        keres
      }
    };
  }
  function vtpHirdet(sw, { keres = false, kiveve = null, csak = null } = {}) {
    if (!hirdethet(sw)) return;
    const portok = csak ? [csak] : trunkPortok(sw).filter((p) => p !== kiveve);
    for (const p of portok) sw.halozat.kuld(sw, p, keret(sw, keres));
  }
  function vtpVlanValtozas(sw) {
    if (sw.vtpMod === "transparent") return;
    sw.vtpRevizio++;
    sw.vtpModositva = sw.halozat ? sw.halozat.ora.ido : 0;
    vtpHirdet(sw);
    if (sw.halozat) sw.halozat.esemeny({ tipus: "allapot" });
  }
  function vtpBeallitasValtozas(sw) {
    vtpHirdet(sw, { keres: true });
  }
  function vtpTrunkValtozas(sw, port3) {
    if (!sw.halozat) return;
    const tul = sw.halozat.szomszed(sw, port3);
    for (const [e, p] of [[sw, port3], tul ? [tul.eszkoz, tul.port] : [null, null]]) {
      if (e && e.tipus === "switch" && p.fent && uzemmod(e, p) === "trunk") vtpHirdet(e, { keres: true, csak: p });
    }
  }
  function atvesz(sw, a) {
    for (const szam of Object.keys(sw.vlanok)) {
      if (!sw.vlanok[szam].gyari && !(szam in a.vlanok)) delete sw.vlanok[szam];
    }
    for (const [szam, nev] of Object.entries(a.vlanok)) {
      const v = sw.vlanok[szam];
      if (v && v.gyari) continue;
      sw.vlanok[szam] = { nev: nev || alapVlanNev(szam), gyari: false, tamogatott: true };
    }
    sw.vtpRevizio = a.revizio;
    if (a.verzio === 2) sw.vtpVerzio = 2;
    sw.vtpModositva = sw.halozat.ora.ido;
  }
  function vtpFogad(h, sw, port3, k) {
    if (uzemmod(sw, port3) !== "trunk") return;
    const a = k.adat;
    if (sw.vtpMod === "transparent") {
      if (sw.vtpVerzio === 2 || a.tartomany === sw.vtpTartomany) {
        for (const p of trunkPortok(sw)) if (p !== port3) h.kuld(sw, p, k);
      }
      return;
    }
    if (!sw.vtpTartomany && a.tartomany) {
      sw.vtpTartomany = a.tartomany;
    }
    if (a.tartomany !== sw.vtpTartomany) return;
    if (a.jelszoKivonat !== jelszoKivonat(sw.vtpJelszo)) {
      sw.vtpMd5Hiba = port3.rovid;
      return h.eldob(sw, port3, k, `A VTP-hirdetés jelszava nem egyezik (${sw.hostname}), ezért nem fogadta el.`);
    }
    sw.vtpMd5Hiba = null;
    if (a.revizio > sw.vtpRevizio) {
      atvesz(sw, a);
      h.esemeny({ tipus: "allapot" });
      vtpHirdet(sw, { kiveve: port3 });
    } else if (a.revizio < sw.vtpRevizio || a.keres) {
      vtpHirdet(sw, { csak: port3 });
    }
  }
  function vtpIdozitoIndit(h) {
    const kor3 = () => {
      for (const e of h.eszkozok) if (e.tipus === "switch") vtpHirdet(e);
      h.ora.utemez(VTP_IDOKOZ, kor3);
    };
    h.ora.utemez(VTP_IDOKOZ, kor3);
  }

  // src/magyar.js
  var EGYES = ["", "es", "es", "as", "es", "ös", "os", "es", "as", "es"];
  var TIZES = ["", "es", "as", "as", "es", "es", "as", "es", "as", "es"];
  function esRag(n) {
    const x = Math.abs(Math.trunc(Number(n)));
    let rag;
    if (x === 0) rag = "s";
    else if (x % 10 !== 0) rag = EGYES[x % 10];
    else if (x % 100 !== 0) rag = TIZES[x % 100 / 10];
    else if (x % 1e3 !== 0) rag = "as";
    else rag = "es";
    return `${n}-${rag}`;
  }
  function nevelo(n) {
    const s = String(Math.abs(Math.trunc(Number(n))));
    if (s === "1" || s[0] === "5") return "az";
    if (s.length === 4 && s[0] === "1") return "az";
    return "a";
  }

  // src/mag/rip.js
  var VEGTELEN = 16;
  var UZENET_MERET = 25;
  var MAX_UT = 4;
  var RIPNG_IDOZITOK = { frissites: 30, ervenytelen: 180, visszatartas: 0, torles: 120 };
  var VILLAM_KESES = 1e3;
  var belso = /* @__PURE__ */ new WeakMap();
  function ujCsaladAllapot() {
    return {
      /** kulcs → { halozat, hossz, metrika, utak: [{kovetkezo, port, ido}], le, leKezd, utolsoJo, eloMetrika } */
      db: /* @__PURE__ */ new Map(),
      /** port neve → Map(kulcs → metrika): amit legutóbb ott hirdetett (a poisoninghoz és a változásokhoz) */
      hirdetett: /* @__PURE__ */ new Map(),
      /** szomszéd címe → utolsó frissítés ideje */
      forrasok: /* @__PURE__ */ new Map(),
      kovetkezo: null,
      villam: null,
      periodikus: 0,
      valtozasra: 0
    };
  }
  function all(r, csalad2) {
    let a = belso.get(r);
    if (!a) belso.set(r, a = { 4: ujCsaladAllapot(), 6: ujCsaladAllapot() });
    return a[csalad2];
  }
  function most(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function naplo(r, ...sorok2) {
    if (!r.halozat) return;
    for (const s of sorok2) r.halozat.naplo(r, s);
  }
  function idozitok(r, csalad2) {
    const t = csalad2 === 4 ? r.rip ? r.rip.idozitok : { frissites: 30, ervenytelen: 180, visszatartas: 180, torles: 240 } : RIPNG_IDOZITOK;
    return { frissites: t.frissites * 1e3, ervenytelen: t.ervenytelen * 1e3, visszatartas: t.visszatartas * 1e3, torles: t.torles * 1e3 };
  }
  function ripPorton4(r, p) {
    if (!r.rip || !p.ip) return false;
    const o = osztalyos(ipSzam(p.ip)).halozat;
    return r.rip.halozatok.some((n) => ipSzam(n) === o);
  }
  function ripPorton6(r, p) {
    return !!(r.ipv6Routing && p.ripng && r.ripng[p.ripng] && ipv6Engedelyezve(p));
  }
  function porton(r, p, csalad2) {
    return csalad2 === 4 ? ripPorton4(r, p) : ripPorton6(r, p);
  }
  function kuldhet(r, p, csalad2) {
    if (!porton(r, p, csalad2) || !portFent(p) || p.tipus === "Loopback") return false;
    if (csalad2 === 4 && r.rip.passziv.includes(p.nev)) return false;
    return true;
  }
  function ripPortok(r, csalad2) {
    return r.portok.filter((p) => porton(r, p, csalad2));
  }
  function aktiv(r, csalad2) {
    return csalad2 === 4 ? !!r.rip : !!r.ipv6Routing && Object.keys(r.ripng).length > 0;
  }
  function kulcs(csalad2, halozat, hossz) {
    return csalad2 === 4 ? `${ipSzoveg(halozat)}/${hossz}` : `${ipv6Szoveg(halozat)}/${hossz}`;
  }
  function azonosSzomszed(csalad2, a, b) {
    return csalad2 === 4 ? a === b : ipv6Szoveg(a) === ipv6Szoveg(b);
  }
  function leTesz(r, csalad2, e) {
    e.le = true;
    e.leKezd = most(r);
    e.eloMetrika = e.metrika;
    e.metrika = VEGTELEN;
    e.utak = e.utak.length ? [e.utak[0]] : e.utak;
  }
  function frissit(r, csalad2, halozat, hossz, u) {
    const a = all(r, csalad2);
    const k = kulcs(csalad2, halozat, hossz);
    const t = idozitok(r, csalad2);
    const ido2 = most(r);
    let e = a.db.get(k);
    const ut = { kovetkezo: u.kovetkezo, port: u.port, ido: ido2 };
    if (u.metrika >= VEGTELEN) {
      if (!e || e.le) return false;
      const i2 = e.utak.findIndex((x) => x.port === u.port && azonosSzomszed(csalad2, x.kovetkezo, u.kovetkezo));
      if (i2 < 0) return false;
      if (e.utak.length > 1) {
        e.utak.splice(i2, 1);
        return true;
      }
      leTesz(r, csalad2, e);
      return true;
    }
    if (!e) {
      a.db.set(k, { halozat, hossz, metrika: u.metrika, utak: [ut], le: false, utolsoJo: ido2 });
      return true;
    }
    if (e.le) {
      if (ido2 < e.leKezd + t.visszatartas && u.metrika > e.eloMetrika) return false;
      Object.assign(e, { le: false, metrika: u.metrika, utak: [ut], utolsoJo: ido2 });
      return true;
    }
    const i = e.utak.findIndex((x) => x.port === u.port && azonosSzomszed(csalad2, x.kovetkezo, u.kovetkezo));
    if (i >= 0) {
      e.utak[i].ido = ido2;
      e.utolsoJo = ido2;
      if (u.metrika === e.metrika) return false;
      if (u.metrika < e.metrika) {
        e.metrika = u.metrika;
        e.utak = [e.utak[i]];
        return true;
      }
      if (e.utak.length > 1) e.utak.splice(i, 1);
      else e.metrika = u.metrika;
      return true;
    }
    if (u.metrika < e.metrika) {
      Object.assign(e, { metrika: u.metrika, utak: [ut], utolsoJo: ido2 });
      return true;
    }
    if (u.metrika === e.metrika && e.utak.length < MAX_UT) {
      e.utak.push(ut);
      e.utolsoJo = ido2;
      return true;
    }
    return false;
  }
  function oregit(r, csalad2) {
    const a = all(r, csalad2);
    const t = idozitok(r, csalad2);
    const ido2 = most(r);
    let valtozott9 = false;
    for (const [k, e] of a.db) {
      if (e.le) {
        const torles = csalad2 === 4 ? e.utolsoJo + t.torles : e.leKezd + t.torles;
        if (ido2 >= Math.max(torles, e.leKezd + 1)) a.db.delete(k);
        continue;
      }
      const maradt = e.utak.filter((u) => ido2 - u.ido < t.ervenytelen);
      if (maradt.length === e.utak.length) continue;
      valtozott9 = true;
      if (maradt.length) e.utak = maradt;
      else leTesz(r, csalad2, e);
    }
    return valtozott9;
  }
  function kapcsoltak(r, csalad2) {
    const l = [];
    for (const p of r.portok) {
      if (!porton(r, p, csalad2) || !portFent(p)) continue;
      if (csalad2 === 4) {
        const h = prefixHossz(p.maszk);
        l.push({ halozat: halozatSzam(ipSzam(p.ip), h), hossz: h, port: p.nev });
      } else {
        for (const c of p.ipv6) l.push({ halozat: ipv6Halozat(ipv6Elemez(c.cim), c.hossz), hossz: c.hossz, port: p.nev });
      }
    }
    return l;
  }
  function hirdetes(r, csalad2, p) {
    const ki = /* @__PURE__ */ new Map();
    const tesz = (halozat, hossz, metrika2) => {
      const k = kulcs(csalad2, halozat, hossz);
      const regi = ki.get(k);
      if (!regi || metrika2 < regi.metrika) ki.set(k, { halozat, hossz, metrika: metrika2 });
    };
    const alap = csalad2 === 4 ? r.rip.alapUtvonal : p.ripngAlap;
    const nulla = csalad2 === 4 ? 0 : [0, 0, 0, 0, 0, 0, 0, 0];
    if (csalad2 === 6 && alap === "only") {
      tesz(nulla, 0, 1);
      return ki;
    }
    const kapcs = kapcsoltak(r, csalad2);
    const kapcsKulcs = new Set(kapcs.map((c) => kulcs(csalad2, c.halozat, c.hossz)));
    for (const c of kapcs) if (c.port !== p.nev) tesz(c.halozat, c.hossz, 1);
    const rib = csalad2 === 4 ? tabla4(r) : tabla6(r);
    const ribKod = new Map(rib.filter((e) => e.kod !== "L").map((e) => [kulcs(csalad2, e.halozat, e.hossz), e.kod]));
    for (const [k, e] of all(r, csalad2).db) {
      if (kapcsKulcs.has(k)) continue;
      if (!e.le && ribKod.get(k) !== "R") continue;
      if (e.utak.some((u) => u.port === p.nev)) continue;
      const m = e.le ? VEGTELEN : Math.min(VEGTELEN, e.metrika + (csalad2 === 4 ? 1 : 0));
      tesz(e.halozat, e.hossz, m);
    }
    if (alap) tesz(nulla, 0, 1);
    if (csalad2 === 4 && (r.rip.autoSummary || r.rip.verzio !== 2)) {
      const sajat3 = osztalyos(ipSzam(p.ip));
      const v1 = r.rip.verzio !== 2;
      const osszegzett = /* @__PURE__ */ new Map();
      for (const [k, e] of ki) {
        if (e.hossz === 0) {
          osszegzett.set(k, e);
          continue;
        }
        const o = osztalyos(e.halozat);
        if (o.halozat !== sajat3.halozat) {
          if (e.hossz < o.hossz) continue;
          const ok = kulcs(4, o.halozat, o.hossz);
          const regi = osszegzett.get(ok);
          if (!regi || e.metrika < regi.metrika) osszegzett.set(ok, { halozat: o.halozat, hossz: o.hossz, metrika: e.metrika });
        } else if (!v1 || e.hossz === prefixHossz(p.maszk) || e.hossz === 32) {
          osszegzett.set(k, e);
        }
      }
      return osszegzett;
    }
    return ki;
  }
  function kuldVerzio(r) {
    return r.rip && r.rip.verzio === 2 ? 2 : 1;
  }
  function csomagKuld4(r, p, bejegyzesek, parancs = "valasz") {
    const h = r.halozat;
    const v = kuldVerzio(r);
    const celIp = v === 2 ? "224.0.0.9" : "255.255.255.255";
    const celMac = v === 2 ? "01005e000009" : SZORAS;
    const lista7 = bejegyzesek.map((e) => ({
      halozat: ipSzoveg(e.halozat),
      maszk: v === 2 ? maszkSzoveg(e.hossz) : null,
      kovetkezo: "0.0.0.0",
      metrika: e.metrika
    }));
    if (r.debug.rip) {
      if (parancs === "keres") naplo(r, `RIP: sending request on ${p.nev} to ${celIp}`);
      else {
        naplo(r, `RIP: sending v${v} update to ${celIp} via ${p.nev} (${p.ip})`, "RIP: build update entries");
        for (const e of lista7) {
          naplo(r, v === 2 ? `      ${e.halozat}/${prefixHossz(e.maszk)} via 0.0.0.0, metric ${e.metrika}, tag 0` : `      network ${e.halozat} metric ${e.metrika}`);
        }
      }
    }
    const darabok = parancs === "keres" ? [[]] : [];
    for (let i = 0; i < lista7.length; i += UZENET_MERET) darabok.push(lista7.slice(i, i + UZENET_MERET));
    for (const d of darabok) {
      keretKuld(h, r, p, celMac, "ipv4", {
        forrasIp: p.ip,
        celIp,
        ttl: 2,
        protokoll: "udp",
        keses: 0,
        udp: { port: 520, adat: { parancs, verzio: v, bejegyzesek: d } }
      });
    }
  }
  function csomagKuld6(r, p, bejegyzesek, parancs = "valasz") {
    const h = r.halozat;
    const forras = ipv6Szoveg(portLinkLocal(p));
    const lista7 = bejegyzesek.map((e) => ({ prefix: ipv6Szoveg(e.halozat), hossz: e.hossz, metrika: e.metrika }));
    if (r.debug.ripng) {
      if (parancs === "keres") {
        naplo(r, `RIPng: Sending multicast request on ${p.nev} for ${p.ripng}`, `       src=${forras}`, `       dst=FF02::9 (${p.nev})`);
      } else {
        naplo(
          r,
          `RIPng: Sending multicast update on ${p.nev} for ${p.ripng}`,
          `       src=${forras}`,
          `       dst=FF02::9 (${p.nev})`,
          `       sport=521, dport=521, length=${4 + 20 * lista7.length}`,
          `       command=2, version=1, mbz=0, #rte=${lista7.length}`
        );
        for (const e of lista7) naplo(r, `       tag=0, metric=${e.metrika}, prefix=${e.prefix}/${e.hossz}`);
      }
    }
    const darabok = parancs === "keres" ? [[]] : [];
    for (let i = 0; i < lista7.length; i += UZENET_MERET) darabok.push(lista7.slice(i, i + UZENET_MERET));
    for (const d of darabok) {
      keretKuld(h, r, p, "333300000009", "ipv6", {
        forras,
        cel: ipv6Szoveg(RIPNG_CSOPORT),
        hop: 255,
        protokoll: "udp",
        keses: 0,
        udp: { port: 521, adat: { parancs, folyamat: p.ripng, bejegyzesek: d } }
      });
    }
  }
  function csomagKuld(r, p, csalad2, bejegyzesek, parancs) {
    if (csalad2 === 4) csomagKuld4(r, p, bejegyzesek, parancs);
    else csomagKuld6(r, p, bejegyzesek, parancs);
  }
  function frissitesKuld(r, csalad2, p, teljes) {
    const a = all(r, csalad2);
    const uj = hirdetes(r, csalad2, p);
    const regi = a.hirdetett.get(p.nev) || /* @__PURE__ */ new Map();
    const kimegy = [];
    for (const [k, e] of uj) if (teljes || regi.get(k) !== e.metrika) kimegy.push(e);
    for (const [k, m] of regi) {
      if (uj.has(k) || m >= VEGTELEN) continue;
      const [h, l] = k.split("/");
      kimegy.push({ halozat: csalad2 === 4 ? ipSzam(h) : ipv6Elemez(h), hossz: Number(l), metrika: VEGTELEN });
    }
    const tarol = /* @__PURE__ */ new Map();
    for (const [k, e] of uj) if (e.metrika < VEGTELEN) tarol.set(k, e.metrika);
    a.hirdetett.set(p.nev, tarol);
    if (kimegy.length) csomagKuld(r, p, csalad2, kimegy, "valasz");
  }
  function periodikus(r, csalad2) {
    const a = all(r, csalad2);
    a.periodikus++;
    for (const p of r.portok) if (kuldhet(r, p, csalad2)) frissitesKuld(r, csalad2, p, true);
  }
  function villamUtemez(r, csalad2) {
    const a = all(r, csalad2);
    if (!r.halozat || a.villam) return;
    a.villam = r.halozat.ora.utemez(VILLAM_KESES, () => {
      a.villam = null;
      if (!aktiv(r, csalad2)) return;
      a.valtozasra++;
      for (const p of r.portok) if (kuldhet(r, p, csalad2)) frissitesKuld(r, csalad2, p, false);
    });
  }
  function keresKuld(r, csalad2, csakPort) {
    for (const p of r.portok) {
      if (csakPort && p !== csakPort) continue;
      if (kuldhet(r, p, csalad2)) csomagKuld(r, p, csalad2, [], "keres");
    }
  }
  function ripFogad4(h, r, p, cs) {
    if (!ripPorton4(r, p)) return;
    const u = cs.udp.adat;
    if (!portHalozataban(p, cs.forrasIp)) {
      if (r.debug.rip) naplo(r, `RIP: ignored v${u.verzio} update from bad source ${cs.forrasIp} on ${p.nev}`);
      return;
    }
    const fogad = r.rip.verzio === 2 ? [2] : r.rip.verzio === 1 ? [1] : [1, 2];
    if (!fogad.includes(u.verzio)) {
      if (r.debug.rip) naplo(r, `RIP: ignored v${u.verzio} packet from ${cs.forrasIp} (illegal version)`);
      return;
    }
    if (u.parancs === "keres") {
      if (r.debug.rip) naplo(r, `RIP: received v${u.verzio} request from ${cs.forrasIp} on ${p.nev}`);
      if (kuldhet(r, p, 4)) frissitesKuld(r, 4, p, true);
      return;
    }
    const a = all(r, 4);
    a.forrasok.set(cs.forrasIp, most(r));
    if (r.debug.rip) {
      naplo(r, `RIP: received v${u.verzio} update from ${cs.forrasIp} on ${p.nev}`);
      for (const e of u.bejegyzesek) {
        naplo(r, e.maszk ? `     ${e.halozat}/${prefixHossz(e.maszk)} via ${e.kovetkezo} in ${e.metrika} hops` : `     ${e.halozat} in ${e.metrika} hops`);
      }
    }
    let valtozott9 = false;
    const sajat3 = osztalyos(ipSzam(p.ip));
    for (const e of u.bejegyzesek) {
      if (e.metrika < 1 || e.metrika > VEGTELEN) continue;
      const n = ipSzam(e.halozat);
      let hossz;
      if (e.maszk) hossz = prefixHossz(e.maszk);
      else if (n === 0) hossz = 0;
      else if (osztalyos(n).halozat === sajat3.halozat) hossz = halozatSzam(n, prefixHossz(p.maszk)) === n ? prefixHossz(p.maszk) : 32;
      else hossz = osztalyos(n).hossz;
      if (frissit(r, 4, halozatSzam(n, hossz), hossz, { kovetkezo: ipSzam(cs.forrasIp), port: p.nev, metrika: e.metrika })) valtozott9 = true;
    }
    if (valtozott9) {
      valtozas(r);
      villamUtemez(r, 4);
    }
  }
  function ripFogad6(h, r, p, cs) {
    if (!ripPorton6(r, p)) return;
    const u = cs.udp.adat;
    if (!linkLocalE(ipv6Elemez(cs.forras))) return;
    if (u.parancs === "keres") {
      if (r.debug.ripng) naplo(r, `RIPng: request received from ${cs.forras} on ${p.nev} for ${p.ripng}`);
      if (kuldhet(r, p, 6)) frissitesKuld(r, 6, p, true);
      return;
    }
    const a = all(r, 6);
    a.forrasok.set(cs.forras, most(r));
    if (r.debug.ripng) {
      naplo(
        r,
        `RIPng: response received from ${cs.forras} on ${p.nev} for ${p.ripng}`,
        `       src=${cs.forras} (${p.nev})`,
        "       dst=FF02::9",
        `       sport=521, dport=521, length=${4 + 20 * u.bejegyzesek.length}`,
        `       command=2, version=1, mbz=0, #rte=${u.bejegyzesek.length}`
      );
      for (const e of u.bejegyzesek) naplo(r, `       tag=0, metric=${e.metrika}, prefix=${e.prefix}/${e.hossz}`);
    }
    let valtozott9 = false;
    for (const e of u.bejegyzesek) {
      if (e.metrika < 1 || e.metrika > VEGTELEN) continue;
      const m = Math.min(VEGTELEN, e.metrika + 1);
      const hal = ipv6Halozat(ipv6Elemez(e.prefix), e.hossz);
      if (frissit(r, 6, hal, e.hossz, { kovetkezo: ipv6Elemez(cs.forras), port: p.nev, metrika: m })) valtozott9 = true;
    }
    if (valtozott9) {
      valtozas(r);
      villamUtemez(r, 6);
    }
  }
  function valtozas(r) {
    if (r.halozat) r.halozat.esemeny({ tipus: "allapot" });
  }
  function ripValtozott(r, { keres = false, csalad: csalad2 } = {}) {
    if (!r.halozat) return;
    for (const c of csalad2 ? [csalad2] : [4, 6]) {
      if (!aktiv(r, c)) {
        all(r, c).db.clear();
        all(r, c).hirdetett.clear();
        continue;
      }
      const a = all(r, c);
      for (const [k, e] of a.db) {
        e.utak = e.utak.filter((u) => {
          const p = r.portok.find((x) => x.nev === u.port);
          return p && porton(r, p, c);
        });
        if (!e.utak.length) a.db.delete(k);
      }
      for (const nev of [...a.hirdetett.keys()]) {
        const p = r.portok.find((x) => x.nev === nev);
        if (!p || !kuldhet(r, p, c)) a.hirdetett.delete(nev);
      }
      if (keres) keresKuld(r, c);
      villamUtemez(r, c);
    }
    valtozas(r);
  }
  function ripPortValtozott(h, r, p) {
    for (const c of [4, 6]) {
      if (!aktiv(r, c)) continue;
      const a = all(r, c);
      if (!portFent(p)) {
        for (const [k, e] of a.db) {
          e.utak = e.utak.filter((u) => u.port !== p.nev);
          if (!e.utak.length) a.db.delete(k);
        }
        a.hirdetett.delete(p.nev);
      } else {
        keresKuld(r, c, p);
      }
      villamUtemez(r, c);
    }
  }
  function ripTorol(r) {
    if (!aktiv(r, 4)) return;
    const a = all(r, 4);
    a.db.clear();
    a.hirdetett.clear();
    keresKuld(r, 4);
    valtozas(r);
  }
  function ripIndit(h) {
    const routerek = h.eszkozok.filter((e) => e.tipus === "router");
    if (!routerek.length) return;
    const lep = () => {
      routerek.forEach((r, i) => {
        for (const c of [4, 6]) {
          const a = all(r, c);
          if (!aktiv(r, c)) {
            a.kovetkezo = null;
            continue;
          }
          if (oregit(r, c)) {
            valtozas(r);
            villamUtemez(r, c);
          }
          const t = idozitok(r, c);
          if (a.kovetkezo === null) a.kovetkezo = h.ora.ido + 5e3 + (i * 7e3 + (c === 6 ? 3e3 : 0)) % t.frissites;
          if (h.ora.ido >= a.kovetkezo) {
            a.kovetkezo = h.ora.ido + t.frissites;
            periodikus(r, c);
          }
        }
      });
      h.ora.utemez(1e3, lep);
    };
    h.ora.utemez(1e3, lep);
  }
  function ripUtvonalak(r, csalad2) {
    if (!aktiv(r, csalad2)) return [];
    return [...all(r, csalad2).db.values()].map((e) => ({ ...e, utak: e.utak.map((u) => ({ ...u })) }));
  }
  function ripAdatbazis(r, csalad2) {
    if (!aktiv(r, csalad2)) return { kapcsolt: [], tanult: [] };
    return {
      kapcsolt: kapcsoltak(r, csalad2),
      tanult: ripUtvonalak(r, csalad2)
    };
  }
  function ripForrasok(r, csalad2) {
    return [...all(r, csalad2).forrasok.entries()].map(([cim2, ido2]) => ({ cim: cim2, ido: ido2 }));
  }
  function ripKovetkezo(r, csalad2) {
    const a = all(r, csalad2);
    if (a.kovetkezo === null) return null;
    return Math.max(0, Math.ceil((a.kovetkezo - most(r)) / 1e3));
  }
  function ripSzamlalok(r, csalad2) {
    const a = all(r, csalad2);
    return { periodikus: a.periodikus, valtozasra: a.valtozasra };
  }

  // src/mag/ospf.js
  var ELSO_SORSZAM = 2147483649;
  var RXMT = 5e3;
  var SPF_KESES = 50;
  var CSOPORT = {
    4: { minden: "224.0.0.5", dr: "224.0.0.6", mindenMac: "01005e000005", drMac: "01005e000006" },
    6: { minden: "FF02::5", dr: "FF02::6", mindenMac: "333300000005", drMac: "333300000006" }
  };
  var ALLAPOTOK = ["DOWN", "INIT", "2WAY", "EXSTART", "EXCHANGE", "LOADING", "FULL"];
  var SZINT = Object.fromEntries(ALLAPOTOK.map((a, i) => [a, i]));
  function ospfBeall(r, csalad2) {
    return csalad2 === 4 ? r.ospf : r.ospf6;
  }
  function portBeall(p, csalad2) {
    return csalad2 === 4 ? p.ospf : p.ospf6;
  }
  function savszelesseg(p) {
    if (p.savszel) return p.savszel;
    if (p.tipus === "Serial") return 1544;
    if (p.tipus === "Loopback") return 8e6;
    return 1e6;
  }
  function koltseg(r, p, csalad2) {
    const pb = portBeall(p, csalad2);
    if (pb.koltseg) return pb.koltseg;
    const o = ospfBeall(r, csalad2);
    const ref = o ? o.referencia : 100;
    return Math.max(1, Math.min(65535, Math.floor(ref * 1e3 / savszelesseg(p))));
  }
  function halozatTipus(p, csalad2) {
    if (p.tipus === "Loopback") return "LOOPBACK";
    const t = portBeall(p, csalad2).halozatTipus;
    if (t === "point-to-point") return "POINT_TO_POINT";
    if (t === "broadcast") return "BROADCAST";
    return p.tipus === "Serial" ? "POINT_TO_POINT" : "BROADCAST";
  }
  function idokozok(p, csalad2) {
    const pb = portBeall(p, csalad2);
    const hello = pb.hello || 10;
    const dead = pb.dead || hello * 4;
    return { hello, dead };
  }
  function mtu(p, csalad2) {
    return (csalad2 === 4 ? p.mtu : p.mtu6) || 1500;
  }
  function interfeszAzon(r, p) {
    if (p.tipus === "Loopback") return 20 + Number(p.szam);
    return r.portok.filter((x) => x.tipus !== "Loopback").indexOf(p) + 1;
  }
  function popcount(n) {
    let c = 0;
    for (let x = n >>> 0; x; x >>>= 1) c += x & 1;
    return c;
  }
  function ospfTerulet(r, p, csalad2) {
    const o = ospfBeall(r, csalad2);
    if (!o) return null;
    const pb = portBeall(p, csalad2);
    if (csalad2 === 6) {
      if (!r.ipv6Routing || !ipv6Engedelyezve(p)) return null;
      if (pb.folyamat === o.folyamat && pb.terulet !== null) return { terulet: pb.terulet, mod: "interfesz" };
      return null;
    }
    if (!p.ip) return null;
    if (pb.folyamat !== null) return pb.folyamat === o.folyamat ? { terulet: pb.terulet, mod: "interfesz" } : null;
    const ip = ipSzam(p.ip);
    let jo = null;
    for (const n of o.halozatok) {
      const wc = ipSzam(n.wildcard);
      if ((ip & ~wc) >>> 0 !== (ipSzam(n.cim) & ~wc) >>> 0) continue;
      if (!jo || popcount(wc) < popcount(ipSzam(jo.wildcard))) jo = n;
    }
    return jo ? { terulet: jo.terulet, mod: "network" } : null;
  }
  function passzivE(r, p, csalad2) {
    const o = ospfBeall(r, csalad2);
    if (!o) return false;
    if (o.passzivAlap) return !o.nemPassziv.includes(p.nev);
    return o.passziv.includes(p.nev);
  }
  var belso2 = /* @__PURE__ */ new WeakMap();
  function ujAllapot() {
    return {
      fut: false,
      rid: null,
      // router ID (szövegesen)
      indulas: 0,
      nortrid: false,
      // a „nem tudok router ID-t választani” üzenet már kiment
      /** port neve → interfész-állapot */
      ifek: /* @__PURE__ */ new Map(),
      /** terület → Map(kulcs → LSA); a 'K' kulcs alatt a külső (AS External) LSA-k */
      lsdb: /* @__PURE__ */ new Map(),
      /** saját LSA-k legutóbbi sorszámai (a folyamat újraindítása után is innen folytatja) */
      sorszamok: /* @__PURE__ */ new Map(),
      utvonalak: [],
      utvonalIdo: /* @__PURE__ */ new Map(),
      spf: null,
      spfSzam: 0,
      spfIdo: null,
      forrasok: /* @__PURE__ */ new Map(),
      // rid → az utolsó változás ideje (show ip protocols)
      dupNaplo: /* @__PURE__ */ new Map()
    };
  }
  function all2(r, csalad2) {
    let a = belso2.get(r);
    if (!a) belso2.set(r, a = { 4: ujAllapot(), 6: ujAllapot() });
    return a[csalad2];
  }
  function most2(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function naplo2(r, ...sorok2) {
    if (!r.halozat) return;
    for (const s of sorok2) r.halozat.naplo(r, s);
  }
  function valtozas2(r) {
    if (r.halozat) r.halozat.esemeny({ tipus: "allapot" });
  }
  function rovid(nev) {
    return nev.replace(/^GigabitEthernet/, "Gi").replace(/^Serial/, "Se").replace(/^Loopback/, "Lo");
  }
  function dbgElo(r, csalad2, fajta2, p) {
    const o = ospfBeall(r, csalad2);
    const fej = csalad2 === 4 ? `OSPF-${o ? o.folyamat : 1}` : `OSPFv3-${o ? o.folyamat : 1}-IPv6`;
    return `${fej} ${fajta2.padEnd(5)} ${rovid(p.nev)}: `;
  }
  function dbgHello(r, csalad2, p, szoveg) {
    if (csalad2 === 4 ? r.debug.ospfHello : r.debug.ospf6Hello) naplo2(r, dbgElo(r, csalad2, "HELLO", p) + szoveg);
  }
  function dbgAdj(r, csalad2, p, szoveg) {
    if (csalad2 === 4 ? r.debug.ospfAdj : r.debug.ospf6Adj) naplo2(r, dbgElo(r, csalad2, "ADJ", p) + szoveg);
  }
  function adjNaplo(r, csalad2, p, nbr, regi, uj, ok) {
    const o = ospfBeall(r, csalad2);
    const fej = csalad2 === 4 ? `%OSPF-5-ADJCHG: Process ${o.folyamat}` : `%OSPFv3-5-ADJCHG: Process ${o.folyamat}`;
    naplo2(r, `${fej}, Nbr ${nbr.rid} on ${p.nev} from ${regi} to ${uj}, ${ok}`);
  }
  function sajatCim(p, csalad2) {
    return csalad2 === 4 ? p.ip : ipv6Szoveg(portLinkLocal(p));
  }
  function autoRouterId(r) {
    const valaszt = (lista7) => lista7.reduce((m, p) => m === null || ipSzam(p.ip) > ipSzam(m) ? p.ip : m, null);
    const lo = r.portok.filter((p) => p.tipus === "Loopback" && p.ip && portFent(p));
    if (lo.length) return valaszt(lo);
    const tobbi = r.portok.filter((p) => p.ip && portFent(p));
    return tobbi.length ? valaszt(tobbi) : null;
  }
  function kuld(r, p, csalad2, ospf, cel) {
    const h = r.halozat;
    if (!h) return;
    const cs = CSOPORT[csalad2];
    let celCim;
    let mac;
    if (cel === "minden") {
      celCim = cs.minden;
      mac = cs.mindenMac;
    } else if (cel === "dr") {
      celCim = cs.dr;
      mac = cs.drMac;
    } else {
      celCim = cel.cim;
      mac = cel.mac;
    }
    const a = all2(r, csalad2);
    const adat = { ...ospf, rid: a.rid, terulet: a.ifek.get(p.nev).terulet, hit: hitelesites(p, csalad2) };
    if (csalad2 === 4) {
      keretKuld(h, r, p, mac, "ipv4", { forrasIp: p.ip, celIp: celCim, ttl: 1, protokoll: "ospf", keses: 0, ospf: adat });
    } else {
      keretKuld(h, r, p, mac, "ipv6", { forras: sajatCim(p, 6), cel: celCim, hop: 1, protokoll: "ospf", keses: 0, ospf: adat });
    }
  }
  function hitelesites(p, csalad2) {
    if (csalad2 === 6) return { tipus: 0 };
    const pb = p.ospf;
    if (pb.hitelesites === "md5") {
      const ids = Object.keys(pb.kulcsok).map(Number).sort((a, b) => b - a);
      return ids.length ? { tipus: 2, kulcsId: ids[0], jelszo: pb.kulcsok[ids[0]] } : { tipus: 2, kulcsId: null };
    }
    if (pb.hitelesites === "egyszeru") return { tipus: 1, jelszo: pb.jelszo };
    return { tipus: 0 };
  }
  function helloKuld(r, csalad2, p, I) {
    const { hello, dead } = idokozok(p, csalad2);
    const nbrek = [...I.szomszedok.values()].map((n) => n.rid);
    const dek = (x) => x ? csalad2 === 4 ? x.cim : x.rid : "0.0.0.0";
    const h = {
      tipus: "hello",
      hello,
      dead,
      prioritas: portBeall(p, csalad2).prioritas,
      maszk: csalad2 === 4 ? p.maszk : void 0,
      dr: I.tipus === "BROADCAST" ? dek(I.dr) : "0.0.0.0",
      bdr: I.tipus === "BROADCAST" ? dek(I.bdr) : "0.0.0.0",
      szomszedok: nbrek,
      ifId: interfeszAzon(r, p)
    };
    dbgHello(r, csalad2, p, `Send hello to ${CSOPORT[csalad2].minden} area ${I.terulet} from ${sajatCim(p, csalad2)}`);
    kuld(r, p, csalad2, h, "minden");
  }
  function ifIndit(r, csalad2, p, terulet) {
    const a = all2(r, csalad2);
    const tipus2 = halozatTipus(p, csalad2);
    const I = {
      port: p.nev,
      terulet,
      tipus: tipus2,
      allapot: "DOWN",
      dr: null,
      bdr: null,
      szomszedok: /* @__PURE__ */ new Map(),
      kovHello: most2(r),
      waitVege: null,
      passziv: passzivE(r, p, csalad2),
      idok: idokozok(p, csalad2),
      mtu: mtu(p, csalad2)
    };
    a.ifek.set(p.nev, I);
    if (tipus2 === "LOOPBACK") I.allapot = "LOOPBACK";
    else if (tipus2 === "POINT_TO_POINT") I.allapot = "P2P";
    else if (I.passziv) {
      valasztas(r, csalad2, p, I);
    } else {
      I.allapot = "WAITING";
      I.waitVege = most2(r) + I.idok.dead * 1e3;
    }
    if (!I.passziv && tipus2 !== "LOOPBACK") helloKuld(r, csalad2, p, I);
    I.kovHello = most2(r) + I.idok.hello * 1e3;
    return I;
  }
  function ifLeall(r, csalad2, nev, ok = "Interface down or detached") {
    const a = all2(r, csalad2);
    const I = a.ifek.get(nev);
    if (!I) return;
    const p = r.portok.find((x) => x.nev === nev);
    for (const n of [...I.szomszedok.values()]) szomszedLe(r, csalad2, p, I, n, ok, false);
    a.ifek.delete(nev);
  }
  function allapotValt(r, csalad2, p, I, n, uj, ok) {
    const regi = n.allapot;
    if (regi === uj) return;
    n.allapot = uj;
    if (uj === "FULL") {
      adjNaplo(r, csalad2, p, n, regi, uj, ok || "Loading Done");
      all2(r, csalad2).forrasok.set(n.rid, most2(r));
    }
    valtozas2(r);
  }
  function szomszedLe(r, csalad2, p, I, n, ok, ujravalaszt = true) {
    const regi = n.allapot;
    I.szomszedok.delete(n.rid);
    if (regi !== "INIT" && regi !== "DOWN") adjNaplo(r, csalad2, p, n, regi, "DOWN", `Neighbor Down: ${ok}`);
    if (ujravalaszt && I.tipus === "BROADCAST" && I.allapot !== "WAITING") valasztas(r, csalad2, p, I);
    if (SZINT[regi] >= SZINT.EXSTART) lsaFrissit(r, csalad2);
    valtozas2(r);
  }
  function kellSzomszedsag(I, n) {
    if (I.tipus !== "BROADCAST") return true;
    const en = I.allapot === "DR" || I.allapot === "BDR";
    const o = I.dr && I.dr.rid === n.rid || I.bdr && I.bdr.rid === n.rid;
    return en || o;
  }
  function szomszedsagokIgazit(r, csalad2, p, I) {
    for (const n of I.szomszedok.values()) {
      if (SZINT[n.allapot] < SZINT["2WAY"]) continue;
      const kell = kellSzomszedsag(I, n);
      if (kell && n.allapot === "2WAY") exstartIndit(r, csalad2, p, I, n);
      else if (!kell && SZINT[n.allapot] > SZINT["2WAY"]) {
        allapotValt(r, csalad2, p, I, n, "2WAY");
        n.keresek = /* @__PURE__ */ new Set();
        lsaFrissit(r, csalad2);
      }
    }
  }
  function exstartIndit(r, csalad2, p, I, n) {
    allapotValt(r, csalad2, p, I, n, "EXSTART");
    n.fejlecKapott = false;
    n.keresek = /* @__PURE__ */ new Set();
    dbgAdj(r, csalad2, p, `Nbr ${n.rid}: Prepare dbase exchange`);
    dbdKuld(r, csalad2, p, I, n, true);
  }
  function nagyobb(a, b) {
    if (a.prioritas !== b.prioritas) return a.prioritas > b.prioritas;
    return ipSzam(a.rid) > ipSzam(b.rid);
  }
  function legjobb(lista7) {
    return lista7.reduce((m, x) => !m || nagyobb(x, m) ? x : m, null);
  }
  function valasztas(r, csalad2, p, I) {
    const a = all2(r, csalad2);
    const pr = portBeall(p, csalad2).prioritas;
    const en = { rid: a.rid, cim: sajatCim(p, csalad2), prioritas: pr, en: true };
    const regiAllapot = I.allapot;
    const regiDr = I.dr && I.dr.rid;
    const jeloltek = [];
    for (const n of I.szomszedok.values()) {
      if (SZINT[n.allapot] < SZINT["2WAY"] || n.prioritas === 0) continue;
      jeloltek.push({ rid: n.rid, cim: n.cim, prioritas: n.prioritas, drNek: n.drNek, bdrNek: n.bdrNek });
    }
    let enDr = !!(I.dr && I.dr.rid === a.rid);
    let enBdr = !!(I.bdr && I.bdr.rid === a.rid);
    let dr = null;
    let bdr = null;
    for (let kor3 = 0; kor3 < 3; kor3++) {
      const mind = pr > 0 ? [...jeloltek, { ...en, drNek: enDr, bdrNek: enBdr }] : jeloltek;
      const nemDr = mind.filter((x) => !x.drNek);
      const bdrVallo = nemDr.filter((x) => x.bdrNek);
      bdr = legjobb(bdrVallo.length ? bdrVallo : nemDr);
      const drVallo = mind.filter((x) => x.drNek);
      dr = drVallo.length ? legjobb(drVallo) : bdr;
      if (dr && bdr && dr.rid === bdr.rid) bdr = legjobb(mind.filter((x) => x.rid !== dr.rid));
      const ujDr = !!(dr && dr.rid === a.rid);
      const ujBdr = !!(bdr && bdr.rid === a.rid);
      if (ujDr === enDr && ujBdr === enBdr) break;
      enDr = ujDr;
      enBdr = ujBdr;
    }
    I.dr = dr ? { rid: dr.rid, cim: dr.cim } : null;
    I.bdr = bdr ? { rid: bdr.rid, cim: bdr.cim } : null;
    I.allapot = enDr ? "DR" : enBdr ? "BDR" : "DROTHER";
    I.waitVege = null;
    if (regiAllapot !== I.allapot || regiDr !== (I.dr && I.dr.rid)) {
      dbgAdj(r, csalad2, p, "DR/BDR election");
      dbgAdj(r, csalad2, p, `Elect BDR ${I.bdr ? I.bdr.rid : "0.0.0.0"}`);
      dbgAdj(r, csalad2, p, `Elect DR ${I.dr ? I.dr.rid : "0.0.0.0"}`);
    }
    szomszedsagokIgazit(r, csalad2, p, I);
    lsaFrissit(r, csalad2);
    valtozas2(r);
  }
  function ospfFogad(h, r, p, cs, csalad2, forrasMac) {
    const a = all2(r, csalad2);
    if (!a.fut) return;
    const I = a.ifek.get(p.nev);
    const o = cs.ospf;
    if (!I || I.passziv || I.tipus === "LOOPBACK") return;
    const forras = csalad2 === 4 ? cs.forrasIp : cs.forras;
    if (csalad2 === 4 && !portHalozataban(p, forras)) return;
    if ((cs.celIp || cs.cel) === CSOPORT[csalad2].dr && I.allapot !== "DR" && I.allapot !== "BDR") return;
    if (csalad2 === 4) {
      const sajat3 = hitelesites(p, 4);
      const jott = o.hit || { tipus: 0 };
      if (sajat3.tipus !== jott.tipus) {
        dbgAdj(r, csalad2, p, `Rcv pkt from ${forras} : Mismatched Authentication type. Input packet specified type ${jott.tipus}, we use type ${sajat3.tipus}`);
        return;
      }
      if (sajat3.tipus === 2) {
        const kulcs5 = p.ospf.kulcsok[jott.kulcsId];
        if (kulcs5 === void 0) {
          dbgAdj(r, csalad2, p, `Rcv pkt from ${forras} : Mismatched Authentication Key - No message digest key ${jott.kulcsId} on interface`);
          return;
        }
        if (kulcs5 !== jott.jelszo) {
          dbgAdj(r, csalad2, p, `Rcv pkt from ${forras} : Mismatched Authentication Key - Message Digest Key ${jott.kulcsId}`);
          return;
        }
      }
      if (sajat3.tipus === 1 && sajat3.jelszo !== jott.jelszo) {
        dbgAdj(r, csalad2, p, `Rcv pkt from ${forras} : Mismatched Authentication Key - Clear Text`);
        return;
      }
    }
    if (o.terulet !== I.terulet) {
      dbgHello(r, csalad2, p, `Rcv pkt from ${forras}, area ${ipSzoveg(o.terulet)}, mismatched area ${ipSzoveg(I.terulet)} in the header`);
      return;
    }
    if (o.tipus === "hello") return helloFogad(r, csalad2, p, I, o, forras, forrasMac);
    const n = I.szomszedok.get(o.rid);
    if (!n) return;
    if (o.tipus === "dbd") return dbdFogad(r, csalad2, p, I, n, o);
    if (o.tipus === "lsr") return lsrFogad(r, csalad2, p, I, n, o);
    if (o.tipus === "lsu") return lsuFogad(r, csalad2, p, I, n, o);
    return void 0;
  }
  function helloFogad(r, csalad2, p, I, o, forras, forrasMac) {
    const a = all2(r, csalad2);
    const { hello, dead } = I.idok;
    const maszkHiba = csalad2 === 4 && I.tipus === "BROADCAST" && o.maszk !== p.maszk;
    if (o.hello !== hello || o.dead !== dead || maszkHiba) {
      dbgHello(r, csalad2, p, `Mismatched hello parameters from ${forras}`);
      dbgHello(r, csalad2, p, `Dead R ${o.dead} C ${dead}, Hello R ${o.hello} C ${hello}` + (csalad2 === 4 ? ` Mask R ${o.maszk} C ${p.maszk}` : ""));
      return;
    }
    if (o.rid === a.rid) {
      const utolso = a.dupNaplo.get(p.nev);
      if (utolso === void 0 || most2(r) - utolso >= 6e4) {
        a.dupNaplo.set(p.nev, most2(r));
        naplo2(r, csalad2 === 4 ? `%OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id ${o.rid} from ${forras} on interface ${p.nev}` : `%OSPFv3-4-DUP_RTRID_NBR: OSPFv3 detected duplicate router-id ${o.rid} from ${forras} on interface ${p.nev}`);
      }
      return;
    }
    dbgHello(r, csalad2, p, `Rcv hello from ${o.rid} area ${I.terulet} ${forras}`);
    let n = I.szomszedok.get(o.rid);
    const uj = !n;
    if (!n) {
      n = { rid: o.rid, allapot: "DOWN", keresek: /* @__PURE__ */ new Set(), fejlecKapott: false, rxmtKov: null };
      I.szomszedok.set(o.rid, n);
    }
    const regiPr = n.prioritas;
    const regiDr = n.drNek;
    const regiBdr = n.bdrNek;
    n.cim = forras;
    n.mac = forrasMac;
    n.prioritas = o.prioritas;
    n.ifId = o.ifId;
    n.deadLejar = most2(r) + dead * 1e3;
    n.drVallott = o.dr;
    n.bdrVallott = o.bdr;
    const sajatAzon = csalad2 === 4 ? forras : o.rid;
    n.drNek = o.dr === sajatAzon;
    n.bdrNek = o.bdr === sajatAzon;
    if (n.allapot === "DOWN") allapotValt(r, csalad2, p, I, n, "INIT");
    if (uj) valtozas2(r);
    const latnak = o.szomszedok.includes(a.rid);
    if (latnak && n.allapot === "INIT") {
      allapotValt(r, csalad2, p, I, n, "2WAY");
      dbgAdj(r, csalad2, p, `2 Way Communication to ${n.rid}, state 2WAY`);
      if (I.tipus === "BROADCAST") {
        if (I.allapot !== "WAITING") valasztas(r, csalad2, p, I);
        else if (n.bdrNek || n.drNek && o.bdr === "0.0.0.0") valasztas(r, csalad2, p, I);
      }
      if (n.allapot === "2WAY" && kellSzomszedsag(I, n)) exstartIndit(r, csalad2, p, I, n);
      return;
    }
    if (!latnak && SZINT[n.allapot] >= SZINT["2WAY"]) {
      const regi = n.allapot;
      n.allapot = "INIT";
      n.keresek = /* @__PURE__ */ new Set();
      dbgAdj(r, csalad2, p, `Nbr ${n.rid}: 1-Way Hello received, state INIT`);
      if (I.tipus === "BROADCAST" && I.allapot !== "WAITING") valasztas(r, csalad2, p, I);
      if (SZINT[regi] >= SZINT.EXSTART) lsaFrissit(r, csalad2);
      valtozas2(r);
      return;
    }
    if (I.tipus === "BROADCAST" && SZINT[n.allapot] >= SZINT["2WAY"]) {
      if (I.allapot === "WAITING") {
        if (n.bdrNek || n.drNek && o.bdr === "0.0.0.0") valasztas(r, csalad2, p, I);
      } else if (regiPr !== n.prioritas || regiDr !== n.drNek || regiBdr !== n.bdrNek) {
        valasztas(r, csalad2, p, I);
      }
    }
  }
  function fejlecek(r, csalad2, terulet, portNev2) {
    const db = lsdb(r, csalad2, terulet);
    const kulso = lsdb(r, csalad2, "K");
    return [...db.values(), ...kulso.values()].filter((l) => !l.maxAge && (l.hatokor !== "link" || l.link === portNev2)).map((l) => ({ kulcs: l.kulcs, sorszam: l.sorszam }));
  }
  function dbdKuld(r, csalad2, p, I, n, init) {
    const dbd = { tipus: "dbd", init, mtu: I.mtu, fejlecek: init ? [] : fejlecek(r, csalad2, I.terulet, p.nev), kerValaszt: !n.fejlecKapott };
    dbgAdj(r, csalad2, p, `Send DBD to ${n.rid} ${init ? "flag 0x7" : "flag 0x0"} len ${32 + dbd.fejlecek.length * 20}`);
    kuld(r, p, csalad2, dbd, { cim: n.cim, mac: n.mac });
    n.rxmtKov = most2(r) + RXMT;
  }
  function dbdFogad(r, csalad2, p, I, n, d) {
    if (SZINT[n.allapot] < SZINT.EXSTART) return;
    dbgAdj(r, csalad2, p, `Rcv DBD from ${n.rid} ${d.init ? "flag 0x7" : "flag 0x0"} len ${32 + d.fejlecek.length * 20}  mtu ${d.mtu} state ${n.allapot}`);
    if (d.mtu > I.mtu) {
      dbgAdj(r, csalad2, p, `Nbr ${n.rid} has larger interface MTU`);
      return;
    }
    if (n.allapot === "EXSTART") {
      const a = all2(r, csalad2);
      dbgAdj(r, csalad2, p, `NBR Negotiation Done. We are the ${ipSzam(a.rid) > ipSzam(n.rid) ? "MASTER" : "SLAVE"}`);
      allapotValt(r, csalad2, p, I, n, "EXCHANGE");
      dbdKuld(r, csalad2, p, I, n, false);
      if (d.init) return;
    }
    if (d.init) {
      if (n.allapot !== "EXSTART") dbdKuld(r, csalad2, p, I, n, false);
      return;
    }
    if (d.kerValaszt && n.fejlecKapott) dbdKuld(r, csalad2, p, I, n, false);
    if (n.fejlecKapott) return;
    n.fejlecKapott = true;
    for (const f of d.fejlecek) {
      const sajat3 = lsaKeres(r, csalad2, I.terulet, f.kulcs);
      if (!sajat3 || sajat3.sorszam < f.sorszam) n.keresek.add(f.kulcs);
    }
    if (n.allapot === "EXCHANGE") {
      dbgAdj(r, csalad2, p, `Exchange Done with ${n.rid}`);
      if (n.keresek.size) {
        allapotValt(r, csalad2, p, I, n, "LOADING");
        lsrKuld(r, csalad2, p, n);
      } else {
        allapotValt(r, csalad2, p, I, n, "FULL", "Exchange Done");
        dbgAdj(r, csalad2, p, `Synchronized with ${n.rid}, state FULL`);
        n.rxmtKov = null;
        lsaFrissit(r, csalad2);
      }
    }
  }
  function lsrKuld(r, csalad2, p, n) {
    kuld(r, p, csalad2, { tipus: "lsr", kulcsok: [...n.keresek] }, { cim: n.cim, mac: n.mac });
    n.rxmtKov = most2(r) + RXMT;
  }
  function lsrFogad(r, csalad2, p, I, n, k) {
    if (SZINT[n.allapot] < SZINT.EXCHANGE) return;
    const lsak = k.kulcsok.map((x) => lsaKeres(r, csalad2, I.terulet, x)).filter(Boolean);
    if (lsak.length) kuld(r, p, csalad2, { tipus: "lsu", lsak: lsak.map(masol) }, { cim: n.cim, mac: n.mac });
  }
  function masol(l) {
    return JSON.parse(JSON.stringify(l));
  }
  function lsuFogad(r, csalad2, p, I, n, u) {
    if (SZINT[n.allapot] < SZINT.EXCHANGE) return;
    const a = all2(r, csalad2);
    const ujak = [];
    let sajatVissza = false;
    for (const l of u.lsak) {
      const terulet = l.tipus === "kulso" ? "K" : I.terulet;
      const db = lsdb(r, csalad2, terulet);
      const regi = db.get(l.kulcs);
      n.keresek.delete(l.kulcs);
      if (regi && regi.sorszam >= l.sorszam) continue;
      if (l.adv === a.rid) {
        a.sorszamok.set(l.kulcs, Math.max(a.sorszamok.get(l.kulcs) || 0, l.sorszam));
        if (!regi) db.set(l.kulcs, { ...l, link: l.hatokor === "link" ? p.nev : void 0 });
        sajatVissza = true;
        continue;
      }
      if (l.maxAge) db.delete(l.kulcs);
      else db.set(l.kulcs, { ...l, link: l.hatokor === "link" ? p.nev : void 0 });
      if (l.hatokor !== "link") ujak.push(l);
    }
    kuld(r, p, csalad2, { tipus: "ack", db: u.lsak.length }, { cim: n.cim, mac: n.mac });
    if (sajatVissza) lsaFrissit(r, csalad2);
    if (ujak.length) {
      elaraszt(r, csalad2, ujak, { port: p.nev, rid: n.rid });
      spfUtemez(r, csalad2);
    }
    if (n.allapot === "LOADING" && n.keresek.size === 0) {
      allapotValt(r, csalad2, p, I, n, "FULL", "Loading Done");
      dbgAdj(r, csalad2, p, `Synchronized with ${n.rid}, state FULL`);
      n.rxmtKov = null;
      lsaFrissit(r, csalad2);
    }
  }
  function elaraszt(r, csalad2, lsak, honnan = null) {
    const a = all2(r, csalad2);
    for (const [nev, I] of a.ifek) {
      if (I.passziv || I.tipus === "LOOPBACK") continue;
      const teljes = [...I.szomszedok.values()].filter((n) => SZINT[n.allapot] >= SZINT.EXCHANGE);
      if (!teljes.length) continue;
      if (honnan && honnan.port === nev) {
        if (I.tipus !== "BROADCAST" || I.allapot !== "DR") continue;
        if (teljes.every((n) => n.rid === honnan.rid)) continue;
      }
      const p = r.portok.find((x) => x.nev === nev);
      const kimegy = lsak.filter((l) => (l.terulet === I.terulet || l.tipus === "kulso") && (l.hatokor !== "link" || l.link === nev));
      if (!kimegy.length) continue;
      const cel = I.tipus === "BROADCAST" && I.allapot === "DROTHER" ? "dr" : "minden";
      kuld(r, p, csalad2, { tipus: "lsu", lsak: kimegy.map(masol) }, cel);
    }
  }
  function lsdb(r, csalad2, terulet) {
    const a = all2(r, csalad2);
    if (!a.lsdb.has(terulet)) a.lsdb.set(terulet, /* @__PURE__ */ new Map());
    return a.lsdb.get(terulet);
  }
  function lsaKeres(r, csalad2, terulet, kulcs5) {
    const l = lsdb(r, csalad2, terulet).get(kulcs5) || lsdb(r, csalad2, "K").get(kulcs5);
    return l && !l.maxAge ? l : null;
  }
  function teljesSzomszedok(I) {
    return [...I.szomszedok.values()].filter((n) => n.allapot === "FULL");
  }
  function tranzitE(r, csalad2, I) {
    if (I.tipus !== "BROADCAST" || !I.dr) return false;
    const a = all2(r, csalad2);
    if (I.dr.rid === a.rid) return teljesSzomszedok(I).length > 0;
    const n = I.szomszedok.get(I.dr.rid);
    return !!n && n.allapot === "FULL";
  }
  function elotagok6(p, I, k) {
    if (I.tipus === "LOOPBACK") {
      return p.ipv6.map((c) => ({ prefix: `${ipv6Szoveg(ipv6Elemez(c.cim))}/128`, metrika: 0 }));
    }
    return p.ipv6.map((c) => ({ prefix: `${ipv6Szoveg(ipv6Halozat(ipv6Elemez(c.cim), c.hossz))}/${c.hossz}`, metrika: k }));
  }
  function kivantLsak(r, csalad2) {
    const a = all2(r, csalad2);
    const o = ospfBeall(r, csalad2);
    const ki = /* @__PURE__ */ new Map();
    const tesz = (l) => {
      l.kulcs = `${l.tipus}|${l.lsId}|${a.rid}${l.link ? "|" + l.link : ""}`;
      ki.set(l.kulcs, l);
    };
    const vanAlap = alapNemOspf(r, csalad2);
    const kulsoAlap = o.alapUtvonal === "always" || o.alapUtvonal === "originate" && vanAlap;
    const teruletek = new Set([...a.ifek.values()].map((I) => I.terulet));
    for (const T of teruletek) {
      const linkek = [];
      const prefixek = [];
      for (const [nev, I] of a.ifek) {
        if (I.terulet !== T) continue;
        const p = r.portok.find((x) => x.nev === nev);
        const k = koltseg(r, p, csalad2);
        if (csalad2 === 4) {
          const hossz = prefixHossz(p.maszk);
          const halo = ipSzoveg(halozatSzam(ipSzam(p.ip), hossz));
          if (I.tipus === "LOOPBACK") {
            linkek.push({ tipus: "stub", id: p.ip, adat: "255.255.255.255", koltseg: 1 });
          } else if (I.tipus === "POINT_TO_POINT") {
            for (const n of teljesSzomszedok(I)) linkek.push({ tipus: "p2p", id: n.rid, adat: p.ip, koltseg: k });
            linkek.push({ tipus: "stub", id: halo, adat: p.maszk, koltseg: k });
          } else if (tranzitE(r, csalad2, I)) {
            linkek.push({ tipus: "transit", id: I.dr.cim, adat: p.ip, koltseg: k });
          } else {
            linkek.push({ tipus: "stub", id: halo, adat: p.maszk, koltseg: k });
          }
          if (I.allapot === "DR" && tranzitE(r, csalad2, I)) {
            tesz({ tipus: "network", lsId: p.ip, terulet: T, torzs: { maszk: p.maszk, routerek: [a.rid, ...teljesSzomszedok(I).map((n) => n.rid)].sort() } });
          }
        } else {
          const ifId = interfeszAzon(r, p);
          if (I.tipus === "POINT_TO_POINT") {
            for (const n of teljesSzomszedok(I)) linkek.push({ tipus: "p2p", sajatIf: ifId, szomszedIf: n.ifId, szomszed: n.rid, koltseg: k });
            prefixek.push(...elotagok6(p, I, k));
          } else if (I.tipus === "BROADCAST" && tranzitE(r, csalad2, I)) {
            const drIf = I.dr.rid === a.rid ? ifId : I.szomszedok.get(I.dr.rid).ifId;
            linkek.push({ tipus: "transit", sajatIf: ifId, drIf, dr: I.dr.rid, koltseg: k });
            if (I.allapot === "DR") {
              tesz({ tipus: "network", lsId: String(ifId), terulet: T, torzs: { routerek: [a.rid, ...teljesSzomszedok(I).map((n) => n.rid)].sort() } });
              tesz({ tipus: "prefix", lsId: String(ifId * 1024), terulet: T, torzs: { ref: "network", refId: String(ifId), prefixek: elotagok6(p, I, 0) } });
            }
          } else {
            prefixek.push(...elotagok6(p, I, k));
          }
          if (I.tipus !== "LOOPBACK") {
            tesz({ tipus: "link", lsId: String(ifId), terulet: T, hatokor: "link", link: nev, torzs: { linkLocal: sajatCim(p, 6), prefixek: elotagok6(p, I, 0).map((x) => x.prefix) } });
          }
        }
      }
      linkek.sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
      tesz({ tipus: "router", lsId: "0", terulet: T, torzs: { linkek, asbr: kulsoAlap } });
      if (csalad2 === 6) tesz({ tipus: "prefix", lsId: "0", terulet: T, torzs: { ref: "router", refId: "0", prefixek } });
    }
    if (kulsoAlap && teruletek.size) {
      tesz({ tipus: "kulso", lsId: "0.0.0.0", terulet: "K", torzs: { prefix: csalad2 === 4 ? "0.0.0.0/0" : "::/0", metrika: 1, e2: true, tag: 1 } });
    }
    if (csalad2 === 4) {
      for (const l of ki.values()) if (l.tipus === "router") l.lsId = a.rid;
    }
    const vegso = /* @__PURE__ */ new Map();
    for (const l of ki.values()) {
      l.kulcs = `${l.tipus}|${l.lsId}|${a.rid}${l.link ? "|" + l.link : ""}`;
      vegso.set(l.kulcs, l);
    }
    return vegso;
  }
  function lsaFrissit(r, csalad2) {
    const a = all2(r, csalad2);
    if (!a.fut) return;
    const kivant = kivantLsak(r, csalad2);
    const kimegy = [];
    for (const [T, db] of a.lsdb) {
      for (const [k, l] of [...db]) {
        if (l.adv !== a.rid || l.maxAge) continue;
        if (!kivant.has(k)) {
          const torolt = { ...l, maxAge: true, sorszam: l.sorszam + 1 };
          a.sorszamok.set(k, torolt.sorszam);
          db.delete(k);
          kimegy.push(torolt);
        }
      }
      void T;
    }
    for (const [k, l] of kivant) {
      const T = l.terulet;
      const db = lsdb(r, csalad2, T);
      const regi = db.get(k);
      const ismert = a.sorszamok.get(k) || 0;
      if (regi && JSON.stringify(regi.torzs) === JSON.stringify(l.torzs) && regi.sorszam >= ismert) continue;
      const sorszam = Math.max(ELSO_SORSZAM, Math.max(regi ? regi.sorszam : 0, ismert) + 1);
      const uj = { ...l, adv: a.rid, sorszam, ido: most2(r) };
      a.sorszamok.set(k, uj.sorszam);
      db.set(k, uj);
      kimegy.push(uj);
    }
    if (kimegy.length) {
      elaraszt(r, csalad2, kimegy);
      spfUtemez(r, csalad2);
    }
  }
  function spfUtemez(r, csalad2) {
    const a = all2(r, csalad2);
    if (!r.halozat || a.spf) return;
    a.spf = r.halozat.ora.utemez(SPF_KESES, () => {
      a.spf = null;
      spf(r, csalad2);
    });
  }
  function routerLsa(db, csalad2, rid) {
    return db.get(`router|${csalad2 === 4 ? rid : "0"}|${rid}`);
  }
  function dijkstra(r, csalad2, T, a) {
    const db = lsdb(r, csalad2, T);
    const halok = /* @__PURE__ */ new Map();
    for (const l of db.values()) {
      if (l.maxAge || l.tipus !== "network") continue;
      halok.set(csalad2 === 4 ? l.lsId : `${l.adv}:${l.lsId}`, l);
    }
    const o = ospfBeall(r, csalad2);
    const max = o ? o.maxUtak : 4;
    const szomszedai = (csucs) => {
      const ki = [];
      if (csucs.startsWith("R:")) {
        const rid = csucs.slice(2);
        const l = routerLsa(db, csalad2, rid);
        if (!l || l.maxAge) return ki;
        for (const e of l.torzs.linkek) {
          if (e.tipus === "p2p") {
            const masik = routerLsa(db, csalad2, e.id || e.szomszed);
            const vissza = masik && !masik.maxAge && masik.torzs.linkek.some((x) => x.tipus === "p2p" && (x.id || x.szomszed) === rid);
            if (vissza) ki.push({ csucs: `R:${e.id || e.szomszed}`, koltseg: e.koltseg, el: e });
          } else if (e.tipus === "transit") {
            const azon = csalad2 === 4 ? e.id : `${e.dr}:${e.drIf}`;
            const n = halok.get(azon);
            if (n && n.torzs.routerek.includes(rid)) ki.push({ csucs: `N:${azon}`, koltseg: e.koltseg, el: e });
          }
        }
      } else {
        const azon = csucs.slice(2);
        const n = halok.get(azon);
        for (const rid of n.torzs.routerek) {
          const l = routerLsa(db, csalad2, rid);
          if (!l || l.maxAge) continue;
          const kapcs = l.torzs.linkek.find((x) => x.tipus === "transit" && (csalad2 === 4 ? x.id === azon : `${x.dr}:${x.drIf}` === azon));
          if (kapcs) ki.push({ csucs: `R:${rid}`, koltseg: 0, el: kapcs });
        }
      }
      return ki;
    };
    const tav = /* @__PURE__ */ new Map([[`R:${a.rid}`, 0]]);
    const elso = /* @__PURE__ */ new Map([[`R:${a.rid}`, []]]);
    const kesz = /* @__PURE__ */ new Set();
    for (; ; ) {
      let min = null;
      for (const [c, d] of tav) if (!kesz.has(c) && (min === null || d < tav.get(min))) min = c;
      if (min === null) break;
      kesz.add(min);
      for (const sz of szomszedai(min)) {
        if (kesz.has(sz.csucs)) continue;
        const d = tav.get(min) + sz.koltseg;
        let ugrasok;
        if (min === `R:${a.rid}`) {
          ugrasok = elsoUgras(r, csalad2, sz, null);
        } else if (min.startsWith("N:") && elso.get(min).some((u) => u.kovetkezo === null)) {
          ugrasok = elso.get(min).filter((u) => u.kovetkezo === null).map((u) => elsoUgras(r, csalad2, sz, u.port)).flat();
        } else {
          ugrasok = elso.get(min);
        }
        const regi = tav.get(sz.csucs);
        if (regi === void 0 || d < regi) {
          tav.set(sz.csucs, d);
          elso.set(sz.csucs, ugrasok.slice(0, max));
        } else if (d === regi) {
          const l = elso.get(sz.csucs);
          for (const u of ugrasok) if (l.length < max && !l.some((x) => x.port === u.port && x.kovetkezo === u.kovetkezo)) l.push(u);
        }
      }
    }
    return { tav, elso, db };
  }
  function elsoUgras(r, csalad2, sz, halozatPort) {
    const a = all2(r, csalad2);
    if (halozatPort === null) {
      const port3 = csalad2 === 4 ? r.portok.find((p) => p.ip === sz.el.adat) : r.portok.find((p) => interfeszAzon(r, p) === sz.el.sajatIf);
      if (!port3 || !a.ifek.has(port3.nev)) return [];
      if (sz.csucs.startsWith("N:")) return [{ port: port3.nev, kovetkezo: null }];
      const n2 = a.ifek.get(port3.nev).szomszedok.get(sz.csucs.slice(2));
      return n2 ? [{ port: port3.nev, kovetkezo: n2.cim }] : [];
    }
    const rid = sz.csucs.slice(2);
    if (rid === a.rid) return [];
    if (csalad2 === 4) return [{ port: halozatPort, kovetkezo: sz.el.adat }];
    const I = a.ifek.get(halozatPort);
    const n = I && I.szomszedok.get(rid);
    return n ? [{ port: halozatPort, kovetkezo: n.cim }] : [];
  }
  function spf(r, csalad2) {
    const a = all2(r, csalad2);
    if (!a.fut) {
      a.utvonalak = [];
      return;
    }
    a.spfSzam++;
    a.spfIdo = most2(r);
    const legjobbak = /* @__PURE__ */ new Map();
    const tesz = (prefix, metrika2, ugrasok, alKod = "") => {
      if (!ugrasok.length || ugrasok.some((u) => u.kovetkezo === null)) return;
      const regi = legjobbak.get(prefix);
      if (!regi || metrika2 < regi.metrika) legjobbak.set(prefix, { prefix, metrika: metrika2, utak: ugrasok.map((u) => ({ ...u })), alKod });
      else if (metrika2 === regi.metrika) {
        for (const u of ugrasok) if (!regi.utak.some((x) => x.port === u.port && x.kovetkezo === u.kovetkezo)) regi.utak.push({ ...u });
      }
    };
    const elerheto2 = /* @__PURE__ */ new Map();
    for (const T of a.lsdb.keys()) {
      if (T === "K") continue;
      const { tav, elso, db } = dijkstra(r, csalad2, T, a);
      for (const [c, d] of tav) {
        if (c === `R:${a.rid}`) continue;
        const ugr = elso.get(c);
        if (c.startsWith("R:")) {
          const rid = c.slice(2);
          if (!elerheto2.has(rid)) elerheto2.set(rid, ugr);
          if (csalad2 === 4) {
            const l = routerLsa(db, 4, rid);
            for (const e of l.torzs.linkek) {
              if (e.tipus !== "stub") continue;
              const hossz = prefixHossz(e.adat);
              tesz(`${ipSzoveg(halozatSzam(ipSzam(e.id), hossz))}/${hossz}`, d + e.koltseg, ugr);
            }
          }
        } else if (csalad2 === 4) {
          const n = db.get([...db.keys()].find((k) => k.startsWith(`network|${c.slice(2)}|`)));
          if (n) {
            const hossz = prefixHossz(n.torzs.maszk);
            tesz(`${ipSzoveg(halozatSzam(ipSzam(n.lsId), hossz))}/${hossz}`, d, ugr);
          }
        }
      }
      if (csalad2 === 6) {
        for (const l of db.values()) {
          if (l.maxAge || l.tipus !== "prefix") continue;
          const csucs = l.torzs.ref === "router" ? `R:${l.adv}` : `N:${l.adv}:${l.torzs.refId}`;
          if (!tav.has(csucs) || csucs === `R:${a.rid}`) continue;
          for (const x of l.torzs.prefixek) tesz(x.prefix, tav.get(csucs) + x.metrika, elso.get(csucs));
        }
      }
    }
    for (const l of lsdb(r, csalad2, "K").values()) {
      if (l.maxAge || l.adv === a.rid || !elerheto2.has(l.adv)) continue;
      tesz(l.torzs.prefix, l.torzs.metrika, elerheto2.get(l.adv), "E2");
    }
    const ido2 = most2(r);
    const ujIdok = /* @__PURE__ */ new Map();
    a.utvonalak = [...legjobbak.values()].map((e) => {
      const [h, hossz] = e.prefix.split("/");
      const alairas2 = `${e.metrika}|${e.utak.map((u) => u.port + u.kovetkezo).sort().join(",")}`;
      const regi = a.utvonalIdo.get(e.prefix);
      const t = regi && regi.alairas === alairas2 ? regi.ido : ido2;
      ujIdok.set(e.prefix, { alairas: alairas2, ido: t });
      e.utak.sort((x, y) => x.port < y.port ? -1 : x.port > y.port ? 1 : 0);
      return {
        halozat: csalad2 === 4 ? ipSzam(h) : ipv6Elemez(h),
        hossz: Number(hossz),
        metrika: e.metrika,
        alKod: e.alKod,
        utak: e.utak.map((u) => ({ port: u.port, kovetkezo: csalad2 === 4 ? ipSzam(u.kovetkezo) : ipv6Elemez(u.kovetkezo), ido: t }))
      };
    });
    a.utvonalIdo = ujIdok;
    valtozas2(r);
  }
  function leallit(r, csalad2, ok) {
    const a = all2(r, csalad2);
    for (const nev of [...a.ifek.keys()]) ifLeall(r, csalad2, nev, ok);
    a.fut = false;
    a.lsdb = /* @__PURE__ */ new Map();
    a.utvonalak = [];
    a.utvonalIdo = /* @__PURE__ */ new Map();
    a.forrasok = /* @__PURE__ */ new Map();
    if (a.spf && r.halozat) r.halozat.ora.lemond(a.spf);
    a.spf = null;
  }
  function ospfValtozott(r, { csalad: csalad2 } = {}) {
    if (!r.halozat) return;
    for (const c of csalad2 ? [csalad2] : [4, 6]) igazit(r, c);
  }
  function igazit(r, c) {
    const a = all2(r, c);
    const o = ospfBeall(r, c);
    if (!o) {
      if (a.fut) leallit(r, c, "Interface down or detached");
      a.nortrid = false;
      valtozas2(r);
      return;
    }
    if (c === 6 && !r.ipv6Routing) {
      if (a.fut) leallit(r, c, "Interface down or detached");
      return;
    }
    const kell = o.routerId || autoRouterId(r);
    if (!a.fut) {
      if (!kell) {
        if (!a.nortrid) {
          a.nortrid = true;
          naplo2(r, c === 4 ? `%OSPF-4-NORTRID: OSPF process ${o.folyamat} failed to allocate unique router-id and cannot start` : `%OSPFv3-4-NORTRID: OSPFv3 process ${o.folyamat} could not pick a router-id, please configure manually`);
        }
        return;
      }
      a.fut = true;
      a.rid = kell;
      a.indulas = most2(r);
      a.nortrid = false;
    } else if (o.routerId && o.routerId !== a.rid && !vanSzomszed(r, c)) {
      ujraindit(r, c);
      return;
    }
    for (const p of r.portok) {
      const t = ospfTerulet(r, p, c);
      const fent = portFent(p);
      const I = a.ifek.get(p.nev);
      if (!t || !fent) {
        if (I) ifLeall(r, c, p.nev);
        continue;
      }
      const tipus2 = halozatTipus(p, c);
      const pass = passzivE(r, p, c);
      if (I && (I.terulet !== t.terulet || I.tipus !== tipus2 || I.passziv !== pass)) {
        ifLeall(r, c, p.nev, "Interface down or detached");
        ifIndit(r, c, p, t.terulet);
        continue;
      }
      if (!I) {
        ifIndit(r, c, p, t.terulet);
        continue;
      }
      I.idok = idokozok(p, c);
      I.mtu = mtu(p, c);
    }
    lsaFrissit(r, c);
    spfUtemez(r, c);
    valtozas2(r);
  }
  function vanSzomszed(r, csalad2) {
    const a = all2(r, csalad2);
    return [...a.ifek.values()].some((I) => I.szomszedok.size > 0);
  }
  function ujraindit(r, csalad2) {
    leallit(r, csalad2, "Interface down or detached");
    igazit(r, csalad2);
  }
  function ospfTorol(r, csalad2) {
    const a = all2(r, csalad2);
    if (!a.fut && !ospfBeall(r, csalad2)) return;
    a.nortrid = false;
    ujraindit(r, csalad2);
  }
  function ospfPortValtozott(h, r) {
    for (const c of [4, 6]) if (ospfBeall(r, c)) igazit(r, c);
  }
  function ospfVanSzomszed(r, csalad2) {
    return all2(r, csalad2).fut && vanSzomszed(r, csalad2);
  }
  function ospfIndit(h) {
    const routerek = h.eszkozok.filter((e) => e.tipus === "router");
    if (!routerek.length) return;
    const lep = () => {
      for (const r of routerek) {
        for (const c of [4, 6]) {
          const a = all2(r, c);
          if (!a.fut) continue;
          const ido2 = h.ora.ido;
          for (const [nev, I] of [...a.ifek]) {
            const p = r.portok.find((x) => x.nev === nev);
            if (I.allapot === "WAITING" && I.waitVege !== null && ido2 >= I.waitVege) valasztas(r, c, p, I);
            if (I.passziv || I.tipus === "LOOPBACK") continue;
            for (const n of [...I.szomszedok.values()]) {
              if (ido2 >= n.deadLejar) {
                szomszedLe(r, c, p, I, n, "Dead timer expired");
                continue;
              }
              if (n.rxmtKov !== null && ido2 >= n.rxmtKov) {
                if (n.allapot === "EXSTART") dbdKuld(r, c, p, I, n, true);
                else if (n.allapot === "EXCHANGE" && !n.fejlecKapott) dbdKuld(r, c, p, I, n, false);
                else if (n.allapot === "LOADING" && n.keresek.size) lsrKuld(r, c, p, n);
                else n.rxmtKov = null;
              }
            }
            if (a.ifek.get(nev) === I && ido2 >= I.kovHello) {
              helloKuld(r, c, p, I);
              I.kovHello = ido2 + I.idok.hello * 1e3;
            }
          }
        }
      }
      h.ora.utemez(1e3, lep);
    };
    h.ora.utemez(1e3, lep);
  }
  function ospfUtvonalak(r, csalad2) {
    const a = all2(r, csalad2);
    if (!a.fut) return [];
    return a.utvonalak.map((e) => ({ ...e, utak: e.utak.map((u) => ({ ...u })) }));
  }
  function ospfAllapot(r, csalad2) {
    const a = all2(r, csalad2);
    return {
      fut: a.fut,
      rid: a.rid,
      indulas: a.indulas,
      spfSzam: a.spfSzam,
      spfIdo: a.spfIdo,
      forrasok: [...a.forrasok.entries()].map(([rid, ido2]) => ({ rid, ido: ido2 })),
      ifek: [...a.ifek.values()].map((I) => ({
        ...I,
        szomszedok: [...I.szomszedok.values()].map((n) => ({ ...n, keresek: n.keresek.size }))
      }))
    };
  }
  function szomszedSzerep(I, n) {
    if (I.tipus !== "BROADCAST") return "-";
    if (I.dr && I.dr.rid === n.rid) return "DR";
    if (I.bdr && I.bdr.rid === n.rid) return "BDR";
    return "DROTHER";
  }
  function ospfAdatbazis(r, csalad2) {
    const a = all2(r, csalad2);
    const teruletek = [];
    let kulso = [];
    for (const [T, db] of a.lsdb) {
      const lsak = [...db.values()].filter((l) => !l.maxAge);
      if (T === "K") kulso = lsak;
      else teruletek.push({ terulet: T, lsak });
    }
    teruletek.sort((x, y) => x.terulet - y.terulet);
    return { teruletek, kulso };
  }
  function lsaKor(r, l) {
    return Math.max(0, Math.floor((most2(r) - l.ido) / 1e3));
  }
  function lsaOsszeg(l) {
    const s = JSON.stringify([l.kulcs, l.sorszam, l.torzs]);
    let x = 0;
    for (let i = 0; i < s.length; i++) x = x * 31 + s.charCodeAt(i) & 65535;
    return `0x00${x.toString(16).toUpperCase().padStart(4, "0")}`;
  }

  // src/mag/eigrp.js
  var EIGRP_AD = 90;
  var EIGRP_KULSO_AD = 170;
  var VEGTELEN2 = 4294967295;
  var ALAP_HELLO = 5;
  var ALAP_HOLD = 15;
  var ACTIVE_TURELEM = 6e4;
  var CSOPORT2 = {
    4: { cim: "224.0.0.10", mac: "01005e00000a" },
    6: { cim: "FF02::A", mac: "33330000000a" }
  };
  var ALAP_KESES = { Serial: 2e4, GigabitEthernet: 10, FastEthernet: 100, Loopback: 5e3 };
  function eigrpBeall(r, csalad2) {
    return csalad2 === 4 ? r.eigrp : r.eigrp6;
  }
  function keseses(p) {
    if (p.keses) return p.keses;
    return ALAP_KESES[p.tipus] || 1e3;
  }
  function metrika(savszel, keses) {
    if (!savszel || savszel <= 0) return VEGTELEN2;
    return 256 * (Math.floor(1e7 / savszel) + Math.floor(keses / 10));
  }
  function sajatVektor(p) {
    return { savszel: savszelesseg(p), keses: keseses(p), hop: 0 };
  }
  function vektorAt(v, p) {
    return { savszel: Math.min(v.savszel, savszelesseg(p)), keses: v.keses + keseses(p), hop: v.hop + 1 };
  }
  function vektorMetrika(v) {
    return metrika(v.savszel, v.keses);
  }
  function eigrpPorton(r, p, csalad2) {
    const e = eigrpBeall(r, csalad2);
    if (!e || e.leallitva) return false;
    if (csalad2 === 6) {
      return !!r.ipv6Routing && p.eigrp6 === e.as && ipv6Engedelyezve(p);
    }
    if (!p.ip) return false;
    const ip = ipSzam(p.ip);
    return e.halozatok.some((n) => {
      if (n.wildcard) {
        const wc = ipSzam(n.wildcard);
        return (ip & ~wc) >>> 0 === (ipSzam(n.cim) & ~wc) >>> 0;
      }
      const o = osztalyos(ip);
      return o.halozat === ipSzam(n.cim);
    });
  }
  function passzivE2(r, p, csalad2) {
    const e = eigrpBeall(r, csalad2);
    if (!e) return false;
    if (e.passzivAlap) return !e.nemPassziv.includes(p.nev);
    return e.passziv.includes(p.nev);
  }
  function eigrpPortok(r, csalad2) {
    return r.portok.filter((p) => eigrpPorton(r, p, csalad2) && portFent(p));
  }
  var belso3 = /* @__PURE__ */ new WeakMap();
  function ujAllapot2() {
    return {
      fut: false,
      rid: null,
      indulas: 0,
      /** port neve → interfész-állapot */
      ifek: /* @__PURE__ */ new Map(),
      /** kulcs ('X/n') → topológiabejegyzés */
      topologia: /* @__PURE__ */ new Map(),
      /** a routing táblának átadott útvonalak */
      utvonalak: [],
      /** szomszéd kulcsa → utolsó frissítés ideje (show ip protocols) */
      forrasok: /* @__PURE__ */ new Map(),
      /** a következő szomszéd „H” sorszáma */
      hKovetkezo: 0,
      sorszam: 1
    };
  }
  function all3(r, csalad2) {
    let a = belso3.get(r);
    if (!a) belso3.set(r, a = { 4: ujAllapot2(), 6: ujAllapot2() });
    return a[csalad2];
  }
  function most3(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function naplo3(r, ...sorok2) {
    if (!r.halozat) return;
    for (const s of sorok2) r.halozat.naplo(r, s);
  }
  function valtozas3(r) {
    if (r.halozat) r.halozat.esemeny({ tipus: "allapot" });
  }
  function csaladNev(csalad2) {
    return csalad2 === 4 ? "IPv4" : "IPv6";
  }
  function dbgCsomag(r, szoveg) {
    if (r.debug.eigrpCsomag) naplo3(r, `EIGRP: ${szoveg}`);
  }
  function dbgSzomszed(r, szoveg) {
    if (r.debug.eigrpSzomszed) naplo3(r, `EIGRP: ${szoveg}`);
  }
  function dbgUtvonal(r, szoveg) {
    if (r.debug.eigrp) naplo3(r, `DUAL: ${szoveg}`);
  }
  function kulcs2(csalad2, halozat, hossz) {
    return csalad2 === 4 ? `${ipSzoveg(halozat)}/${hossz}` : `${ipv6Szoveg(halozat)}/${hossz}`;
  }
  function kulcsBont(csalad2, k) {
    const [h, l] = k.split("/");
    return { halozat: csalad2 === 4 ? ipSzam(h) : ipv6Elemez(h), hossz: Number(l) };
  }
  function sajatCim2(p, csalad2) {
    return csalad2 === 4 ? p.ip : ipv6Szoveg(portLinkLocal(p));
  }
  function portHalozatai(p, csalad2) {
    if (csalad2 === 4) {
      if (!p.ip) return [];
      const h = prefixHossz(p.maszk);
      return [{ halozat: halozatSzam(ipSzam(p.ip), h), hossz: h }];
    }
    return p.ipv6.map((c) => ({ halozat: ipv6Halozat(ipv6Elemez(c.cim), c.hossz), hossz: c.hossz }));
  }
  function autoRouterId2(r) {
    const valaszt = (lista7) => lista7.reduce((m, p) => m === null || ipSzam(p.ip) > ipSzam(m) ? p.ip : m, null);
    const lo = r.portok.filter((p) => p.tipus === "Loopback" && p.ip && portFent(p));
    if (lo.length) return valaszt(lo);
    const tobbi = r.portok.filter((p) => p.ip && portFent(p));
    return tobbi.length ? valaszt(tobbi) : null;
  }
  function kuld2(r, p, csalad2, torzs, cel) {
    const h = r.halozat;
    if (!h) return;
    const a = all3(r, csalad2);
    const e = eigrpBeall(r, csalad2);
    const adat = { ...torzs, as: e.as, rid: a.rid, k: [1, 0, 1, 0, 0], csalad: csalad2 };
    const celCim = cel === "minden" ? CSOPORT2[csalad2].cim : cel.cim;
    const mac = cel === "minden" ? CSOPORT2[csalad2].mac : cel.mac;
    if (csalad2 === 4) {
      keretKuld(h, r, p, mac, "ipv4", {
        forrasIp: p.ip,
        celIp: celCim,
        ttl: 2,
        protokoll: "eigrp",
        keses: 0,
        eigrp: adat
      });
    } else {
      keretKuld(h, r, p, mac, "ipv6", {
        forras: sajatCim2(p, 6),
        cel: celCim,
        hop: 2,
        protokoll: "eigrp",
        keses: 0,
        eigrp: adat
      });
    }
  }
  function helloKuld2(r, csalad2, p, I) {
    dbgCsomag(r, `Sending HELLO on ${p.nev}`);
    kuld2(r, p, csalad2, { tipus: "hello", hold: I.hold }, "minden");
  }
  function ackKuld(r, csalad2, p, n) {
    kuld2(r, p, csalad2, { tipus: "ack" }, { cim: n.cim, mac: n.mac });
  }
  function updateKuld(r, csalad2, p, bejegyzesek, { n = null, init = false } = {}) {
    if (!bejegyzesek.length && !init) return;
    dbgCsomag(r, `Sending UPDATE on ${p.nev}${n ? ` nbr ${n.cim}` : ""} (${bejegyzesek.length} prefix)`);
    kuld2(r, p, csalad2, { tipus: "update", init, bejegyzesek }, n ? { cim: n.cim, mac: n.mac } : "minden");
  }
  function hirdetes2(r, csalad2, p) {
    const a = all3(r, csalad2);
    const ki = /* @__PURE__ */ new Map();
    const tesz = (halozat, hossz, v, honnan) => {
      const k = kulcs2(csalad2, halozat, hossz);
      const regi = ki.get(k);
      if (!regi || vektorMetrika(v) < vektorMetrika(regi)) ki.set(k, { halozat, hossz, ...v, honnan });
    };
    for (const [k, t] of a.topologia) {
      if (t.osszegzes) continue;
      if (t.sajat) {
        tesz(t.halozat, t.hossz, t.sajat, a.rid);
        continue;
      }
      if (t.allapot === "A" || !t.utak.length) continue;
      if (t.utak.some((u) => u.port === p.nev)) continue;
      void k;
      tesz(t.halozat, t.hossz, t.legjobbVektor, t.honnan || a.rid);
    }
    if (csalad2 === 6 || !eigrpBeall(r, 4).autoSummary) return [...ki.values()];
    const sajat3 = osztalyos(ipSzam(p.ip));
    const vegso = /* @__PURE__ */ new Map();
    for (const [k, e] of ki) {
      const o = osztalyos(e.halozat);
      if (o.halozat === sajat3.halozat || e.hossz <= o.hossz) {
        vegso.set(k, e);
        continue;
      }
      const ok = kulcs2(4, o.halozat, o.hossz);
      const regi = vegso.get(ok);
      const uj = { halozat: o.halozat, hossz: o.hossz, savszel: e.savszel, keses: e.keses, hop: e.hop, honnan: e.honnan };
      if (!regi || vektorMetrika(uj) < vektorMetrika(regi)) vegso.set(ok, uj);
    }
    return [...vegso.values()];
  }
  function hirdetMindenhol(r, csalad2) {
    const a = all3(r, csalad2);
    for (const [nev, I] of a.ifek) {
      if (!I.szomszedok.size) continue;
      const p = r.portok.find((x) => x.nev === nev);
      const uj = hirdetes2(r, csalad2, p);
      const regi = I.hirdetett || /* @__PURE__ */ new Map();
      const kimegy = [];
      for (const e of uj) {
        const k = kulcs2(csalad2, e.halozat, e.hossz);
        const m = vektorMetrika(e);
        if (regi.get(k) !== m) kimegy.push(e);
      }
      const ujKulcsok = new Set(uj.map((e) => kulcs2(csalad2, e.halozat, e.hossz)));
      for (const k of regi.keys()) {
        if (ujKulcsok.has(k)) continue;
        const b = kulcsBont(csalad2, k);
        kimegy.push({ ...b, savszel: 0, keses: 0, hop: 0, torles: true });
      }
      I.hirdetett = new Map(uj.map((e) => [kulcs2(csalad2, e.halozat, e.hossz), vektorMetrika(e)]));
      if (kimegy.length) updateKuld(r, csalad2, p, kimegy);
    }
  }
  function ujBejegyzes(halozat, hossz) {
    return {
      halozat,
      hossz,
      /** a saját kapcsolt hálózat vektora (ha a miénk), vagy null */
      sajat: null,
      /** szomszéd kulcsa → { cim, port, vektor (a mi távolságunk vektora), ad } */
      forrasok: /* @__PURE__ */ new Map(),
      fd: VEGTELEN2,
      allapot: "P",
      /** a successorok (a táblába kerülő utak) */
      utak: [],
      legjobb: VEGTELEN2,
      legjobbVektor: null,
      honnan: null,
      ido: null,
      /** Active állapotban: kiknek küldtünk Query-t, és mikor */
      kerdezett: null,
      kerdezKezd: 0,
      osszegzes: false
    };
  }
  function bejegyzes(a, csalad2, halozat, hossz) {
    const k = kulcs2(csalad2, halozat, hossz);
    let t = a.topologia.get(k);
    if (!t) a.topologia.set(k, t = ujBejegyzes(halozat, hossz));
    return t;
  }
  function forrasErvenyes(r, csalad2, t, sk) {
    const f = t.forrasok.get(sk);
    if (!f) return false;
    const I = all3(r, csalad2).ifek.get(f.port);
    return !!I && I.szomszedok.has(sk);
  }
  function feltetelTeljesul(f, fd) {
    return f.ad < fd;
  }
  function sajatokIgazit(r, csalad2) {
    const a = all3(r, csalad2);
    let valtozott9 = false;
    const kell = /* @__PURE__ */ new Map();
    for (const p of r.portok) {
      if (!eigrpPorton(r, p, csalad2) || !portFent(p)) continue;
      for (const h of portHalozatai(p, csalad2)) kell.set(kulcs2(csalad2, h.halozat, h.hossz), { h, p });
    }
    for (const [k, t] of a.topologia) {
      if (t.sajat && !kell.has(k)) {
        t.sajat = null;
        valtozott9 = true;
      }
    }
    for (const [k, { h, p }] of kell) {
      const t = bejegyzes(a, csalad2, h.halozat, h.hossz);
      const v = sajatVektor(p);
      if (!t.sajat || t.sajat.savszel !== v.savszel || t.sajat.keses !== v.keses) {
        t.sajat = v;
        valtozott9 = true;
      }
      void k;
    }
    return valtozott9;
  }
  function forrasokUjraszamol(r, csalad2) {
    const a = all3(r, csalad2);
    for (const t of a.topologia.values()) {
      for (const f of t.forrasok.values()) {
        if (!f.hirdetett) continue;
        const p = r.portok.find((x) => x.nev === f.port);
        if (!p) continue;
        f.vektor = vektorAt(f.hirdetett, p);
        f.metrika = vektorMetrika(f.vektor);
        f.hop = f.vektor.hop;
      }
    }
  }
  function dualErtekel(r, csalad2) {
    const a = all3(r, csalad2);
    const e = eigrpBeall(r, csalad2);
    const maxUtak = e ? e.maxUtak : 4;
    const kerdezendo = [];
    for (const [k, t] of [...a.topologia]) {
      if (t.osszegzes) continue;
      for (const sk of [...t.forrasok.keys()]) if (!forrasErvenyes(r, csalad2, t, sk)) t.forrasok.delete(sk);
      if (t.sajat) {
        t.legjobb = vektorMetrika(t.sajat);
        t.legjobbVektor = t.sajat;
        t.fd = t.legjobb;
        t.allapot = "P";
        t.utak = [];
        t.kerdezett = null;
        continue;
      }
      if (!t.forrasok.size) {
        if (t.allapot === "A" && t.kerdezett && t.kerdezett.size) continue;
        a.topologia.delete(k);
        continue;
      }
      const legjobb2 = Math.min(...[...t.forrasok.values()].map((f) => f.metrika));
      if (t.allapot === "A") {
        continue;
      }
      const voltUt = t.utak.length > 0;
      if (voltUt && legjobb2 > t.fd) {
        const fs = [...t.forrasok.values()].filter((f) => feltetelTeljesul(f, t.fd));
        if (!fs.length) {
          t.allapot = "A";
          t.utak = [];
          t.ido = null;
          kerdezendo.push(t);
          dbgUtvonal(r, `${k} going active`);
          continue;
        }
      }
      t.legjobb = legjobb2;
      t.fd = Math.min(t.fd === VEGTELEN2 ? legjobb2 : t.fd, legjobb2);
      const successorok = [...t.forrasok.values()].filter((f) => f.metrika === legjobb2).slice(0, maxUtak);
      t.legjobbVektor = successorok[0].vektor;
      t.honnan = successorok[0].honnan;
      const regiAlairas = t.utak.map((u) => `${u.port}|${u.cim}`).sort().join(",");
      t.utak = successorok.map((f) => ({ port: f.port, cim: f.cim, metrika: f.metrika }));
      const ujAlairas = t.utak.map((u) => `${u.port}|${u.cim}`).sort().join(",");
      if (t.ido === null) t.ido = most3(r);
      if (regiAlairas !== ujAlairas) dbgUtvonal(r, `${k} successor: ${t.utak.map((u) => u.cim).join(", ")} (FD ${t.fd})`);
    }
    for (const t of kerdezendo) kerdezKuld(r, csalad2, t);
    osszegzesIgazit(r, csalad2);
    utvonalakOssze(r, csalad2);
  }
  function osszegzesIgazit(r, csalad2) {
    const a = all3(r, csalad2);
    const e = eigrpBeall(r, 4);
    for (const [k, t] of [...a.topologia]) if (t.osszegzes) a.topologia.delete(k);
    if (csalad2 !== 4 || !e || !e.autoSummary) return;
    const portok = eigrpPortok(r, 4);
    for (const t of [...a.topologia.values()]) {
      if (t.osszegzes || t.legjobbVektor === null) continue;
      if (!t.sajat && !t.utak.length) continue;
      const o = osztalyos(t.halozat);
      if (t.hossz <= o.hossz) continue;
      const kell = portok.some((p) => osztalyos(ipSzam(p.ip)).halozat !== o.halozat);
      if (!kell) continue;
      const k = kulcs2(4, o.halozat, o.hossz);
      const regi = a.topologia.get(k);
      const m = vektorMetrika(t.legjobbVektor);
      if (regi && regi.osszegzes && regi.legjobb <= m) continue;
      if (regi && !regi.osszegzes) continue;
      const s = ujBejegyzes(o.halozat, o.hossz);
      s.osszegzes = true;
      s.legjobb = m;
      s.fd = m;
      s.legjobbVektor = t.legjobbVektor;
      s.utak = [{ port: "Null0", cim: null, metrika: m }];
      s.ido = regi ? regi.ido : most3(r);
      a.topologia.set(k, s);
    }
  }
  function utvonalakOssze(r, csalad2) {
    const a = all3(r, csalad2);
    const lista7 = [];
    for (const t of a.topologia.values()) {
      if (t.sajat || !t.utak.length || t.allapot === "A") continue;
      lista7.push({
        halozat: t.halozat,
        hossz: t.hossz,
        metrika: t.legjobb,
        osszegzes: t.osszegzes,
        utak: t.utak.map((u) => ({
          port: u.port,
          kovetkezo: u.cim === null ? null : csalad2 === 4 ? ipSzam(u.cim) : ipv6Elemez(u.cim),
          ido: t.ido === null ? most3(r) : t.ido
        }))
      });
    }
    a.utvonalak = lista7;
    valtozas3(r);
  }
  function kerdezKuld(r, csalad2, t) {
    const a = all3(r, csalad2);
    t.kerdezett = /* @__PURE__ */ new Set();
    t.kerdezKezd = most3(r);
    const b = { halozat: t.halozat, hossz: t.hossz, savszel: 0, keses: 0, hop: 0, torles: true };
    for (const [nev, I] of a.ifek) {
      const p = r.portok.find((x) => x.nev === nev);
      for (const n of I.szomszedok.values()) {
        t.kerdezett.add(n.kulcs);
        dbgCsomag(r, `Sending QUERY on ${nev} nbr ${n.cim}`);
        kuld2(r, p, csalad2, { tipus: "query", bejegyzesek: [b] }, { cim: n.cim, mac: n.mac });
      }
    }
    if (!t.kerdezett.size) {
      t.allapot = "P";
      t.kerdezett = null;
      t.fd = VEGTELEN2;
    }
  }
  function activeLezar(r, csalad2, k, t) {
    const a = all3(r, csalad2);
    t.allapot = "P";
    t.kerdezett = null;
    for (const sk of [...t.forrasok.keys()]) if (!forrasErvenyes(r, csalad2, t, sk)) t.forrasok.delete(sk);
    if (!t.forrasok.size) {
      a.topologia.delete(k);
      dbgUtvonal(r, `${k} unreachable (active → removed)`);
      return;
    }
    const legjobb2 = Math.min(...[...t.forrasok.values()].map((f) => f.metrika));
    t.legjobb = legjobb2;
    t.fd = legjobb2;
    const successorok = [...t.forrasok.values()].filter((f) => f.metrika === legjobb2);
    t.legjobbVektor = successorok[0].vektor;
    t.honnan = successorok[0].honnan;
    t.utak = successorok.map((f) => ({ port: f.port, cim: f.cim, metrika: f.metrika }));
    t.ido = most3(r);
    dbgUtvonal(r, `${k} active → passive, FD ${t.fd}`);
  }
  function nbrFel(r, csalad2, p, I, forras, mac, hold) {
    const a = all3(r, csalad2);
    const n = {
      kulcs: forras,
      cim: forras,
      mac,
      port: p.nev,
      h: a.hKovetkezo++,
      hold,
      holdLejar: most3(r) + hold * 1e3,
      kezd: most3(r),
      seq: 0
    };
    I.szomszedok.set(forras, n);
    naplo3(r, `%DUAL-5-NBRCHANGE: EIGRP-${csaladNev(csalad2)} ${eigrpBeall(r, csalad2).as}: Neighbor ${forras} (${p.nev}) is up: new adjacency`);
    dbgSzomszed(r, `New peer ${forras} on ${p.nev}`);
    const teljes = hirdetes2(r, csalad2, p);
    updateKuld(r, csalad2, p, teljes, { n, init: true });
    I.hirdetett = new Map(teljes.map((x) => [kulcs2(csalad2, x.halozat, x.hossz), vektorMetrika(x)]));
    valtozas3(r);
    return n;
  }
  function nbrLe(r, csalad2, p, I, n, ok) {
    I.szomszedok.delete(n.kulcs);
    const a = all3(r, csalad2);
    a.forrasok.delete(n.kulcs);
    naplo3(r, `%DUAL-5-NBRCHANGE: EIGRP-${csaladNev(csalad2)} ${eigrpBeall(r, csalad2) ? eigrpBeall(r, csalad2).as : ""}: Neighbor ${n.cim} (${p ? p.nev : n.port}) is down: ${ok}`);
    dbgSzomszed(r, `Peer ${n.cim} went down: ${ok}`);
    for (const [k, t] of a.topologia) {
      if (t.kerdezett && t.kerdezett.has(n.kulcs)) {
        t.kerdezett.delete(n.kulcs);
        if (!t.kerdezett.size) activeLezar(r, csalad2, k, t);
      }
    }
    valtozas3(r);
  }
  function eigrpFogad(h, r, p, cs, csalad2, forrasMac) {
    const a = all3(r, csalad2);
    if (!a.fut) return;
    const I = a.ifek.get(p.nev);
    const d = cs.eigrp;
    if (!I || I.passziv) return;
    const e = eigrpBeall(r, csalad2);
    const forras = csalad2 === 4 ? cs.forrasIp : cs.forras;
    if (d.as !== e.as) {
      dbgCsomag(r, `Ignored packet from ${forras} on ${p.nev}: AS ${d.as} (ours is ${e.as})`);
      return;
    }
    if (csalad2 === 4 && !portHalozataban(p, forras)) return;
    if (csalad2 === 6 && !linkLocalE(ipv6Elemez(forras))) return;
    if (d.k && d.k.join() !== "1,0,1,0,0") {
      naplo3(r, `%DUAL-5-NBRCHANGE: EIGRP-${csaladNev(csalad2)} ${e.as}: Neighbor ${forras} (${p.nev}) is down: K-value mismatch`);
      return;
    }
    let n = I.szomszedok.get(forras);
    if (!n) {
      if (d.tipus !== "hello") return;
      n = nbrFel(r, csalad2, p, I, forras, forrasMac, d.hold || ALAP_HOLD);
      return;
    }
    n.mac = forrasMac;
    n.holdLejar = most3(r) + (d.hold || n.hold) * 1e3;
    if (d.tipus === "hello") {
      n.hold = d.hold || n.hold;
      return;
    }
    if (d.tipus === "ack") return;
    dbgCsomag(r, `Received ${d.tipus.toUpperCase()} on ${p.nev} nbr ${forras}`);
    a.forrasok.set(n.kulcs, most3(r));
    if (d.tipus === "update") {
      frissitesFogad(r, csalad2, p, n, d.bejegyzesek || []);
      ackKuld(r, csalad2, p, n);
      if (d.init) updateKuld(r, csalad2, p, hirdetes2(r, csalad2, p), { n });
      return;
    }
    if (d.tipus === "query") {
      queryFogad(r, csalad2, p, n, d.bejegyzesek || []);
      return;
    }
    if (d.tipus === "reply") {
      replyFogad(r, csalad2, p, n, d.bejegyzesek || []);
      ackKuld(r, csalad2, p, n);
    }
  }
  function forrasFrissit(r, csalad2, p, n, b) {
    const a = all3(r, csalad2);
    const t = bejegyzes(a, csalad2, csalad2 === 4 ? halozatSzam(b.halozat, b.hossz) : ipv6Halozat(b.halozat, b.hossz), b.hossz);
    if (b.torles || !b.savszel) {
      t.forrasok.delete(n.kulcs);
      return t;
    }
    const v = vektorAt({ savszel: b.savszel, keses: b.keses, hop: b.hop }, p);
    t.forrasok.set(n.kulcs, {
      kulcs: n.kulcs,
      cim: n.cim,
      port: p.nev,
      hirdetett: { savszel: b.savszel, keses: b.keses, hop: b.hop },
      vektor: v,
      metrika: vektorMetrika(v),
      ad: metrika(b.savszel, b.keses),
      hop: v.hop,
      honnan: b.honnan || n.cim
    });
    return t;
  }
  function frissitesFogad(r, csalad2, p, n, bejegyzesek) {
    for (const b of bejegyzesek) forrasFrissit(r, csalad2, p, n, b);
    dualErtekel(r, csalad2);
    hirdetMindenhol(r, csalad2);
  }
  function queryFogad(r, csalad2, p, n, bejegyzesek) {
    const a = all3(r, csalad2);
    const valasz = [];
    for (const b of bejegyzesek) {
      const t = forrasFrissit(r, csalad2, p, n, { ...b, torles: true });
      const k = kulcs2(csalad2, t.halozat, t.hossz);
      let v = null;
      if (t.sajat) v = t.sajat;
      else {
        const jok = [...t.forrasok.values()].filter((f) => f.kulcs !== n.kulcs);
        if (jok.length) {
          const m = Math.min(...jok.map((f) => f.metrika));
          v = jok.find((f) => f.metrika === m).vektor;
        }
      }
      if (v) valasz.push({ halozat: t.halozat, hossz: t.hossz, savszel: v.savszel, keses: v.keses, hop: v.hop, honnan: t.sajat ? a.rid : t.honnan });
      else valasz.push({ halozat: t.halozat, hossz: t.hossz, savszel: 0, keses: 0, hop: 0, torles: true });
      void k;
    }
    dbgCsomag(r, `Sending REPLY on ${p.nev} nbr ${n.cim}`);
    kuld2(r, p, csalad2, { tipus: "reply", bejegyzesek: valasz }, { cim: n.cim, mac: n.mac });
    dualErtekel(r, csalad2);
    hirdetMindenhol(r, csalad2);
    void a;
  }
  function replyFogad(r, csalad2, p, n, bejegyzesek) {
    const a = all3(r, csalad2);
    for (const b of bejegyzesek) {
      const t = forrasFrissit(r, csalad2, p, n, b);
      const k = kulcs2(csalad2, t.halozat, t.hossz);
      if (t.kerdezett) {
        t.kerdezett.delete(n.kulcs);
        if (!t.kerdezett.size) activeLezar(r, csalad2, k, t);
      }
    }
    dualErtekel(r, csalad2);
    hirdetMindenhol(r, csalad2);
    void a;
  }
  function ifIndit2(r, csalad2, p) {
    const a = all3(r, csalad2);
    const I = {
      port: p.nev,
      hello: ALAP_HELLO,
      hold: ALAP_HOLD,
      kovHello: most3(r),
      passziv: passzivE2(r, p, csalad2),
      szomszedok: /* @__PURE__ */ new Map(),
      hirdetett: /* @__PURE__ */ new Map()
    };
    a.ifek.set(p.nev, I);
    if (!I.passziv) {
      helloKuld2(r, csalad2, p, I);
      I.kovHello = most3(r) + I.hello * 1e3;
    }
    return I;
  }
  function ifLeall2(r, csalad2, nev, ok = "interface down") {
    const a = all3(r, csalad2);
    const I = a.ifek.get(nev);
    if (!I) return;
    const p = r.portok.find((x) => x.nev === nev);
    for (const n of [...I.szomszedok.values()]) nbrLe(r, csalad2, p, I, n, ok);
    a.ifek.delete(nev);
  }
  function leallit2(r, csalad2, ok) {
    const a = all3(r, csalad2);
    for (const nev of [...a.ifek.keys()]) ifLeall2(r, csalad2, nev, ok);
    a.fut = false;
    a.topologia = /* @__PURE__ */ new Map();
    a.utvonalak = [];
    a.forrasok = /* @__PURE__ */ new Map();
  }
  function igazit2(r, csalad2) {
    const a = all3(r, csalad2);
    const e = eigrpBeall(r, csalad2);
    if (!e || e.leallitva || csalad2 === 6 && !r.ipv6Routing) {
      if (a.fut) leallit2(r, csalad2, "interface down");
      valtozas3(r);
      return;
    }
    const rid = e.routerId || autoRouterId2(r);
    if (!a.fut) {
      if (!rid) {
        if (!a.ridHiba) {
          a.ridHiba = true;
          naplo3(r, `%EIGRP: Router-ID not configured. EIGRP-${csaladNev(csalad2)} ${e.as} cannot start.`);
        }
        return;
      }
      a.fut = true;
      a.rid = rid;
      a.indulas = most3(r);
      a.ridHiba = false;
    } else if (e.routerId && e.routerId !== a.rid) {
      a.rid = e.routerId;
    }
    for (const p of r.portok) {
      const kell = eigrpPorton(r, p, csalad2) && portFent(p);
      const I = a.ifek.get(p.nev);
      if (!kell) {
        if (I) ifLeall2(r, csalad2, p.nev);
        continue;
      }
      if (!I) {
        ifIndit2(r, csalad2, p);
        continue;
      }
      const pass = passzivE2(r, p, csalad2);
      if (I.passziv !== pass) {
        ifLeall2(r, csalad2, p.nev, "interface down");
        ifIndit2(r, csalad2, p);
      }
    }
    sajatokIgazit(r, csalad2);
    forrasokUjraszamol(r, csalad2);
    dualErtekel(r, csalad2);
    hirdetMindenhol(r, csalad2);
    valtozas3(r);
  }
  function eigrpValtozott(r, { csalad: csalad2 } = {}) {
    if (!r.halozat) return;
    for (const c of csalad2 ? [csalad2] : [4, 6]) igazit2(r, c);
  }
  function eigrpPortValtozott(h, r) {
    for (const c of [4, 6]) if (eigrpBeall(r, c)) igazit2(r, c);
  }
  function eigrpTorol(r, csalad2) {
    const a = all3(r, csalad2);
    if (!a.fut) return;
    leallit2(r, csalad2, "manually cleared");
    a.ridHiba = false;
    igazit2(r, csalad2);
  }
  function eigrpIndit(h) {
    const routerek = h.eszkozok.filter((e) => e.tipus === "router");
    if (!routerek.length) return;
    const lep = () => {
      for (const r of routerek) {
        for (const c of [4, 6]) {
          const a = all3(r, c);
          if (!a.fut) continue;
          const ido2 = h.ora.ido;
          for (const [nev, I] of [...a.ifek]) {
            const p = r.portok.find((x) => x.nev === nev);
            if (I.passziv) continue;
            for (const n of [...I.szomszedok.values()]) {
              if (ido2 >= n.holdLejar) {
                nbrLe(r, c, p, I, n, "holding time expired");
                dualErtekel(r, c);
                hirdetMindenhol(r, c);
              }
            }
            if (a.ifek.get(nev) === I && ido2 >= I.kovHello) {
              helloKuld2(r, c, p, I);
              I.kovHello = ido2 + I.hello * 1e3;
            }
          }
          for (const [k, t] of [...a.topologia]) {
            if (t.allapot === "A" && ido2 - t.kerdezKezd >= ACTIVE_TURELEM) {
              t.kerdezett = /* @__PURE__ */ new Set();
              activeLezar(r, c, k, t);
              dualErtekel(r, c);
              hirdetMindenhol(r, c);
            }
          }
        }
      }
      h.ora.utemez(1e3, lep);
    };
    h.ora.utemez(1e3, lep);
  }
  function eigrpUtvonalak(r, csalad2) {
    const a = all3(r, csalad2);
    if (!a.fut) return [];
    return a.utvonalak.map((e) => ({ ...e, utak: e.utak.map((u) => ({ ...u })) }));
  }
  function eigrpAllapot(r, csalad2) {
    const a = all3(r, csalad2);
    return {
      fut: a.fut,
      rid: a.rid,
      indulas: a.indulas,
      forrasok: [...a.forrasok.entries()].map(([cim2, ido2]) => ({ cim: cim2, ido: ido2 })),
      ifek: [...a.ifek.values()].map((I) => ({ ...I, szomszedok: [...I.szomszedok.values()].map((n) => ({ ...n })) }))
    };
  }
  function eigrpSzomszedok(r, csalad2) {
    const a = all3(r, csalad2);
    const l = [];
    for (const I of a.ifek.values()) for (const n of I.szomszedok.values()) l.push({ ...n, ido: most3(r) });
    return l.sort((x, y) => x.h - y.h);
  }
  function eigrpTopologia(r, csalad2) {
    const a = all3(r, csalad2);
    if (!a.fut) return [];
    const l = [];
    for (const [k, t] of a.topologia) {
      const successorok = t.utak.map((u) => u.cim).filter(Boolean);
      l.push({
        kulcs: k,
        halozat: t.halozat,
        hossz: t.hossz,
        allapot: t.allapot,
        fd: t.sajat || t.osszegzes ? t.legjobb : t.utak.length ? t.fd : t.fd,
        legjobb: t.legjobb,
        sajat: t.sajat,
        osszegzes: t.osszegzes,
        ido: t.ido,
        utak: t.utak.map((u) => ({ ...u })),
        honnan: t.honnan,
        forrasok: [...t.forrasok.values()].map((f) => ({
          cim: f.cim,
          port: f.port,
          metrika: f.metrika,
          ad: f.ad,
          hop: f.hop,
          vektor: f.vektor,
          honnan: f.honnan,
          successor: successorok.includes(f.cim),
          fs: !successorok.includes(f.cim) && feltetelTeljesul(f, t.fd)
        }))
      });
    }
    return l.sort((x, y) => (csalad2 === 4 ? x.halozat - y.halozat : String(x.kulcs).localeCompare(String(y.kulcs))) || x.hossz - y.hossz);
  }
  function eigrpBejegyzes(r, csalad2, szoveg) {
    const [h, l] = String(szoveg).split("/");
    const hossz = Number(l);
    const cim2 = csalad2 === 4 ? halozatSzam(ipSzam(h), hossz) : ipv6Halozat(ipv6Elemez(h), hossz);
    return eigrpTopologia(r, csalad2).find((t) => t.kulcs === kulcs2(csalad2, cim2, hossz)) || null;
  }

  // src/mag/bgp-szabaly.js
  function prefixBont(s) {
    const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(String(s));
    if (!m || m[1].split(".").some((x) => Number(x) > 255) || Number(m[2]) > 32) return null;
    const hossz = Number(m[2]);
    return { halozat: halozatSzam(ipSzam(m[1]), hossz), hossz };
  }
  var benne = (u, p) => u.hossz >= p.hossz && halozatSzam(u.halozat, p.hossz) === p.halozat;
  function prefixListaEnged(r, nev, u) {
    var _a, _b;
    const lista7 = (r.prefixListak || {})[nev];
    if (!lista7 || !lista7.length) return true;
    for (const e of lista7) {
      if (!benne(u, e)) continue;
      const min = (_a = e.ge) != null ? _a : e.hossz;
      const max = (_b = e.le) != null ? _b : e.ge !== null ? 32 : e.hossz;
      if (u.hossz >= min && u.hossz <= max) return e.muvelet === "permit";
    }
    return false;
  }
  function ciscoRegex(minta) {
    if (!/^[0-9 ^$.*+?|()[\]_-]+$/.test(minta)) return null;
    try {
      return new RegExp(minta.replace(/_/g, "(?:^|$| )"));
    } catch (e) {
      return null;
    }
  }
  function asListaEnged(r, szam, u) {
    const szoveg = u.asPath.join(" ");
    for (const e of (r.asPathListak || {})[szam] || []) {
      const re = ciscoRegex(e.minta);
      if (re && re.test(szoveg)) return e.muvelet === "permit";
    }
    return false;
  }
  function ciscoSzur(r, nev, u) {
    var _a, _b, _c;
    for (const b of (r.routeMaps || {})[nev] || []) {
      if (((_a = b.prefixListak) == null ? void 0 : _a.length) && !b.prefixListak.some((n) => prefixListaEnged(r, n, u))) continue;
      if (((_b = b.asPathok) == null ? void 0 : _b.length) && !b.asPathok.some((n) => asListaEnged(r, n, u))) continue;
      if (b.muvelet === "deny") return null;
      return { localPref: b.localPref, med: (_c = b.med) != null ? _c : null, prepend: b.prepend || [] };
    }
    return null;
  }
  function mtRegex(minta) {
    const jelek = minta.match(/\d+|\[\^?[\d ,]+\]|[\^$.*+?|()]|\s+|./g) || [];
    let ki = "";
    for (const j of jelek) {
      if (/^\d+$/.test(j)) ki += `(?: ${j}(?!\\d))`;
      else if (j.startsWith("[") && j.length > 1) {
        const szamok = j.match(/\d+/g).join("|");
        ki += j[1] === "^" ? `(?: (?!(?:${szamok})(?!\\d))\\d+(?!\\d))` : `(?: (?:${szamok})(?!\\d))`;
      } else if (j === ".") ki += "(?: \\d+(?!\\d))";
      else if ("^$*+?|()".includes(j)) ki += j;
      else if (!/^\s+$/.test(j)) return null;
    }
    try {
      return ki ? new RegExp(ki) : null;
    } catch (e) {
      return null;
    }
  }
  var HASONLIT = {
    "==": (a, b) => a === b,
    "!=": (a, b) => a !== b,
    "<": (a, b) => a < b,
    ">": (a, b) => a > b,
    "<=": (a, b) => a <= b,
    ">=": (a, b) => a >= b
  };
  function feltetel(s) {
    let m = /^dst\s*(in\s|==|!=)\s*(\S+)$/.exec(s);
    if (m) {
      const p = prefixBont(m[2]);
      if (!p) return null;
      const op = m[1].trim();
      if (op === "in") return (u) => benne(u, p);
      const egyenlo = (u) => u.halozat === p.halozat && u.hossz === p.hossz;
      return op === "==" ? egyenlo : (u) => !egyenlo(u);
    }
    m = /^(dst-len|bgp-path-len)\s+in\s+(\d+)(?:-|\.\.)(\d+)$/.exec(s);
    const ertek = (nev, u) => nev === "dst-len" ? u.hossz : u.asPath.length;
    if (m) {
      const [, nev, a, b] = m;
      return (u) => ertek(nev, u) >= Number(a) && ertek(nev, u) <= Number(b);
    }
    m = /^(dst-len|bgp-path-len)\s*(==|!=|<=|>=|<|>)\s*(\d+)$/.exec(s);
    if (m) {
      const [, nev, op, n] = m;
      return (u) => HASONLIT[op](ertek(nev, u), Number(n));
    }
    m = /^bgp-as-path\s+(.+)$/.exec(s);
    if (m) {
      const re = mtRegex(m[1].replace(/^"|"$/g, ""));
      return re ? (u) => !u.sajat && re.test(u.asPath.map((x) => ` ${x}`).join("")) : null;
    }
    return null;
  }
  var BEALLIT = {
    "bgp-local-pref": "localPref",
    "bgp-med": "med",
    "bgp-out-med": "outMed",
    "bgp-path-prepend": "prependDb"
  };
  function muveletek(s) {
    const ki = [];
    for (const x of s.split(";").map((y) => y.trim()).filter(Boolean)) {
      const m = /^set\s+(\S+)\s+(\d+)$/.exec(x);
      if (m && BEALLIT[m[1]] && Number(m[2]) <= (m[1] === "bgp-path-prepend" ? 16 : 4294967295)) ki.push([BEALLIT[m[1]], Number(m[2])]);
      else if (x === "accept" || x === "reject") ki.push(["dontes", x]);
      else return null;
    }
    return ki;
  }
  function mtSzabalyElemez(szabaly) {
    const s = String(szabaly).replace(/\\\$/g, "$").trim().replace(/;\s*$/, "");
    if (!s) return null;
    const m = /^if\s*\((.*)\)\s*\{([^{}]*)\}(?:\s*else\s*\{([^{}]*)\})?$/.exec(s);
    if (!m) {
      const akkor2 = muveletek(s);
      return akkor2 && akkor2.length ? { feltetelek: [], akkor: akkor2, egyebkent: [] } : null;
    }
    const feltetelek = m[1].split("&&").map((x) => feltetel(x.trim()));
    const akkor = muveletek(m[2]);
    const egyebkent = muveletek(m[3] || "");
    return feltetelek.every(Boolean) && akkor && egyebkent ? { feltetelek, akkor, egyebkent } : null;
  }
  function mtSzur(r, lanc, u) {
    var _a, _b, _c, _d;
    const m = {};
    for (const s of r.mtRoutingSzurok || []) {
      if (s.letiltva || s.lanc !== lanc) continue;
      const e = mtSzabalyElemez(s.szabaly);
      if (!e) continue;
      for (const [mit, ertek] of e.feltetelek.every((f) => f(u)) ? e.akkor : e.egyebkent) {
        if (mit !== "dontes") m[mit] = ertek;
        else if (ertek === "reject") return null;
        else return { localPref: (_a = m.localPref) != null ? _a : null, med: (_b = m.med) != null ? _b : null, outMed: (_c = m.outMed) != null ? _c : null, prependDb: (_d = m.prependDb) != null ? _d : null, prepend: [] };
      }
    }
    return null;
  }
  function bgpSzur(r, nev, u) {
    if (!nev) return { localPref: null, med: null, prepend: [] };
    return r.gyarto === "mikrotik" ? mtSzur(r, nev, u) : ciscoSzur(r, nev, u);
  }

  // src/mag/bgp.js
  var BGP_AD = { ebgp: 20, ibgp: 200 };
  var ALAP_HOLD2 = 180;
  var ALAP_KEEPALIVE = 60;
  var ALAP_LOCAL_PREF = 100;
  var UJRAPROBA = 5e3;
  var SAJAT_SULY = 32768;
  var ORIGIN_SORREND = { i: 0, e: 1, "?": 2 };
  function bgpKonfig(r) {
    if (r.gyarto === "mikrotik") {
      const peldanyok = (r.bgpPeldanyok || []).filter((p) => !p.letiltva);
      const kapcsolatok = r.bgpKapcsolatok || [];
      if (!peldanyok.length && !kapcsolatok.length) return null;
      const szomszedok = [];
      for (const k of kapcsolatok) {
        const p = peldanyok.find((x) => x.nev === k.peldany);
        if (!p || !k.remoteCim) continue;
        const halozatok2 = (r.cimListak || []).filter((c) => !c.letiltva && k.halozatLista && c.lista === k.halozatLista).map((c) => ({ halozat: halozatSzam(ipSzam(c.cim), c.hossz), hossz: c.hossz }));
        szomszedok.push({
          kulcs: k.nev,
          cim: k.remoteCim,
          remoteAs: k.remoteAs || null,
          helyiAs: k.as || p.as || null,
          leallitva: !!k.letiltva,
          halozatok: halozatok2,
          nev: k.nev,
          routerId: p.routerId || "",
          szerep: k.szerep,
          helyiCimBeall: k.helyiCim || "",
          nextHopSelf: k.nexthopChoice === "force-self",
          beSzuro: k.beSzuro || "",
          kiSzuro: k.kiSzuro || ""
        });
      }
      const p0 = peldanyok[0];
      return { as: p0 ? p0.as || null : null, routerId: p0 ? p0.routerId || "" : "", naplo: false, szomszedok, ros: true };
    }
    const b = r.bgp;
    if (!b) return null;
    const halozatok = b.halozatok.map((n) => ({ halozat: halozatSzam(ipSzam(n.cim), n.hossz), hossz: n.hossz }));
    return {
      as: b.as,
      routerId: b.routerId,
      naplo: b.naplo !== false,
      ros: false,
      szomszedok: b.szomszedok.map((n) => ({
        kulcs: n.cim,
        cim: n.cim,
        remoteAs: n.remoteAs,
        helyiAs: b.as,
        leallitva: !!n.leallitva,
        halozatok,
        nev: n.cim,
        leiras: n.leiras || "",
        helyiCimBeall: forrasCim(r, n.updateSource),
        nextHopSelf: !!n.nextHopSelf,
        beSzuro: n.routeMapBe || "",
        kiSzuro: n.routeMapKi || ""
      }))
    };
  }
  function forrasCim(r, nev) {
    const p = nev ? r.portok.find((x) => x.nev === nev) : null;
    return p ? p.ip : "";
  }
  var belso4 = /* @__PURE__ */ new WeakMap();
  function all4(r) {
    let a = belso4.get(r);
    if (!a) {
      belso4.set(r, a = {
        fut: false,
        rid: null,
        /** kulcs → szomszéd-állapot */
        szomszedok: /* @__PURE__ */ new Map(),
        /** 'X/n' → az összes ismert út (a legjobb az első) */
        tabla: /* @__PURE__ */ new Map(),
        /** a routing táblának átadott útvonalak */
        utvonalak: [],
        verzio: 1,
        /** a saját, ténylegesen hirdethető hálózatok kulcsai */
        sajatok: /* @__PURE__ */ new Set(),
        ridHiba: false
      });
    }
    return a;
  }
  function most4(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function naplo4(r, ...sorok2) {
    if (!r.halozat) return;
    for (const s of sorok2) r.halozat.naplo(r, s);
  }
  function valtozas4(r) {
    if (r.halozat) r.halozat.esemeny({ tipus: "allapot" });
  }
  function dbg(r, szoveg) {
    if (r.debug && r.debug.bgp) naplo4(r, `BGP: ${szoveg}`);
  }
  function dbgUpd(r, szoveg) {
    if (r.debug && r.debug.bgpUpdate) naplo4(r, `BGP(0): ${szoveg}`);
  }
  function bgpKulcs(halozat, hossz) {
    return `${ipSzoveg(halozat)}/${hossz}`;
  }
  function kulcsBont2(k) {
    const [h, l] = k.split("/");
    return { halozat: ipSzam(h), hossz: Number(l) };
  }
  function asHex(n) {
    return (Number(n) >>> 0).toString(16).toUpperCase().padStart(4, "0");
  }
  function bgpAutoRouterId(r) {
    const valaszt = (lista7) => lista7.reduce((m, p) => m === null || ipSzam(p.ip) > ipSzam(m) ? p.ip : m, null);
    const lo = r.portok.filter((p) => p.tipus === "Loopback" && p.ip && portFent(p));
    if (lo.length) return valaszt(lo);
    const tobbi = r.portok.filter((p) => p.ip && portFent(p));
    return tobbi.length ? valaszt(tobbi) : null;
  }
  function szomszedPortja(r, cim2) {
    const nev = kapcsoltPort4(r, ipSzam(cim2));
    return nev ? r.portok.find((p) => p.nev === nev) : null;
  }
  function fajta(n) {
    return n.remoteAs !== null && n.helyiAs !== null && n.remoteAs === n.helyiAs ? "ibgp" : "ebgp";
  }
  function kuld3(r, N, torzs, { szamol = true } = {}) {
    const h = r.halozat;
    if (!h) return false;
    const a = all4(r);
    const adat = { ...torzs, as: N.b.helyiAs, rid: N.b.routerId || a.rid };
    if (szamol) {
      N.kuldott++;
      if (N.stat[torzs.tipus]) N.stat[torzs.tipus][0]++;
    }
    const forrasIp = N.helyiCim || N.b.helyiCimBeall || void 0;
    return routerKuld4(h, r, N.b.cim, { protokoll: "bgp", bgp: adat }, { ttl: fajta(N.b) === "ebgp" ? 1 : 255, forrasIp });
  }
  function allapotValt2(r, N, uj) {
    if (N.allapot === uj) return;
    dbg(r, `${N.b.cim} went from ${N.allapot} to ${uj}`);
    N.allapot = uj;
  }
  function ujSzomszed(b) {
    return {
      b,
      allapot: "Idle",
      /** mióta Established (ms), vagy null */
      fel: null,
      /** mikor bomlott utoljára (ms), vagy null = még soha nem volt fent */
      le: null,
      remoteRid: null,
      tanultAs: null,
      /** kapott utak: 'X/n' → út */
      kapott: /* @__PURE__ */ new Map(),
      /** amit kihirdettünk neki: 'X/n' → aláírás */
      hirdetett: /* @__PURE__ */ new Map(),
      kuldott: 0,
      kapottDb: 0,
      /** üzenetfajtánként: [küldött, kapott] */
      stat: { open: [0, 0], notification: [0, 0], update: [0, 0], keepalive: [0, 0] },
      /** hányszor épült fel (Connections established) */
      felepulesek: 0,
      kovProba: 0,
      probak: 0,
      holdLejar: 0,
      kovKeepalive: 0,
      utolsoOlvas: 0,
      utolsoIr: 0,
      flapok: 0,
      utolsoOk: "",
      port: null,
      utolsoFrissites: 0,
      /** a kapcsolat helyi címe, ha a szomszéd kezdeményezte (a megszólított címünkről válaszolunk) */
      helyiCim: null
    };
  }
  function lebont(r, N, ok, { ertesit = null, naplozz = true } = {}) {
    const fent = N.allapot === "Established";
    if (ertesit) kuld3(r, N, { tipus: "notification", kod: ertesit });
    if (fent) {
      N.le = most4(r);
      N.flapok++;
      N.utolsoOk = ok;
      const cfg = bgpKonfig(r);
      if (naplozz && cfg && cfg.naplo) {
        naplo4(
          r,
          `%BGP-5-ADJCHANGE: neighbor ${N.b.cim} Down ${ok}`,
          `%BGP_SESSION-5-ADJCHANGE: neighbor ${N.b.cim} IPv4 Unicast topology base removed from session  ${ok}`
        );
      }
    }
    allapotValt2(r, N, "Idle");
    N.fel = null;
    N.kapott = /* @__PURE__ */ new Map();
    N.hirdetett = /* @__PURE__ */ new Map();
    N.helyiCim = null;
    N.kovProba = most4(r) + UJRAPROBA;
    N.probak = 0;
  }
  function felepult(r, N) {
    allapotValt2(r, N, "Established");
    N.fel = most4(r);
    N.felepulesek++;
    N.holdLejar = most4(r) + ALAP_HOLD2 * 1e3;
    N.kovKeepalive = most4(r) + ALAP_KEEPALIVE * 1e3;
    N.kapott = /* @__PURE__ */ new Map();
    N.hirdetett = /* @__PURE__ */ new Map();
    const cfg = bgpKonfig(r);
    if (cfg && cfg.naplo) naplo4(r, `%BGP-5-ADJCHANGE: neighbor ${N.b.cim} Up `);
  }
  function proba(r, N) {
    const ido2 = most4(r);
    N.probak++;
    N.kovProba = ido2 + (N.probak <= 2 ? 1e3 : UJRAPROBA);
    const p = szomszedPortja(r, N.b.cim);
    if (!p && fajta(N.b) === "ebgp") {
      allapotValt2(r, N, keres4(r, ipSzam(N.b.cim)) ? "Active" : "Idle");
      return;
    }
    if (N.b.helyiAs === null) return;
    allapotValt2(r, N, "Active");
    N.port = p ? p.nev : null;
    N.helyiCim = null;
    if (kuld3(r, N, { tipus: "open", hold: ALAP_HOLD2, valasz: false }, { szamol: false })) N.utolsoIr = ido2;
  }
  function bgpFogad(h, r, p, cs) {
    const a = all4(r);
    const cfg = bgpKonfig(r);
    if (!cfg || !a.fut) return;
    const d = cs.bgp;
    const N = [...a.szomszedok.values()].find((x) => x.b.cim === cs.forrasIp);
    if (!N || N.b.leallitva) {
      if (d.tipus === "open") dbg(r, `passive open failed - ${cs.forrasIp} is not configured as a neighbor`);
      return;
    }
    N.kapottDb++;
    if (N.stat[d.tipus]) N.stat[d.tipus][1]++;
    N.utolsoOlvas = most4(r);
    if (d.tipus === "open") return openFogad(r, N, d, cs.celIp);
    if (d.tipus === "notification") return ertesitesFogad(r, N, d);
    if (d.tipus === "keepalive") {
      N.holdLejar = most4(r) + ALAP_HOLD2 * 1e3;
      if (N.allapot === "OpenConfirm") {
        felepult(r, N);
        igazit3(r);
      }
      return;
    }
    if (d.tipus === "update" && N.allapot === "Established") {
      N.holdLejar = most4(r) + ALAP_HOLD2 * 1e3;
      frissitesFogad2(r, N, d);
      igazit3(r);
    }
  }
  function openFogad(r, N, d, celIp) {
    if (N.b.remoteAs !== null && d.as !== N.b.remoteAs) {
      const cfg = bgpKonfig(r);
      if (cfg.naplo) naplo4(r, `%BGP-3-NOTIFICATION: sent to neighbor ${N.b.cim} passive 2/2 (peer in wrong AS) 2 bytes ${asHex(d.as)}`);
      kuld3(r, N, { tipus: "notification", kod: "2/2", szoveg: "peer in wrong AS", adat: asHex(d.as) });
      if (N.allapot === "Established") lebont(r, N, "BGP Notification sent");
      else allapotValt2(r, N, "Active");
      return;
    }
    if (N.b.helyiAs === null) return;
    N.remoteRid = d.rid;
    N.tanultAs = d.as;
    N.port = (szomszedPortja(r, N.b.cim) || {}).nev || null;
    if (N.allapot === "Established") {
      lebont(r, N, "Peer closed the session");
    }
    N.helyiCim = celIp;
    if (d.valasz) {
      N.kuldott++;
      N.stat.open[0]++;
    } else kuld3(r, N, { tipus: "open", hold: ALAP_HOLD2, valasz: true });
    kuld3(r, N, { tipus: "keepalive" });
    N.utolsoIr = most4(r);
    allapotValt2(r, N, "OpenConfirm");
  }
  function ertesitesFogad(r, N, d) {
    const cfg = bgpKonfig(r);
    const szoveg = d.szoveg ? ` (${d.szoveg})` : "";
    if (cfg.naplo) {
      naplo4(r, `%BGP-3-NOTIFICATION: received from neighbor ${N.b.cim} ${N.allapot === "Established" ? "" : "active "}${d.kod}${szoveg} ${d.adat ? `2 bytes ${d.adat}` : "0 bytes"}`);
    }
    if (N.allapot === "Established") lebont(r, N, "BGP Notification received");
    else {
      allapotValt2(r, N, "Idle");
      N.kovProba = most4(r) + UJRAPROBA;
    }
    igazit3(r);
  }
  function frissitesFogad2(r, N, d) {
    const helyi = N.b.helyiAs;
    for (const v of d.visszavont || []) {
      const k = bgpKulcs(v.halozat, v.hossz);
      if (N.kapott.delete(k)) dbgUpd(r, `${N.b.cim} rcv UPDATE about ${k} -- withdrawn`);
    }
    for (const u of d.uj || []) {
      const k = bgpKulcs(u.halozat, u.hossz);
      if (fajta(N.b) === "ebgp" && u.asPath.includes(helyi)) {
        dbgUpd(r, `${N.b.cim} rcv UPDATE about ${k} -- DENIED due to: AS-PATH contains our own AS;`);
        N.kapott.delete(k);
        continue;
      }
      dbgUpd(r, `${N.b.cim} rcvd UPDATE w/ attr: nexthop ${u.kovetkezo}, origin ${u.origin}${u.med !== void 0 ? `, metric ${u.med}` : ""}, path ${u.asPath.join(" ")}`);
      dbgUpd(r, `${N.b.cim} rcvd ${k}`);
      const regi = N.kapott.get(k);
      const azonos = regi && regi.asPath.join(" ") === u.asPath.join(" ") && regi.kovetkezo === u.kovetkezo && regi.localPref === u.localPref && regi.med === u.med;
      N.kapott.set(k, {
        halozat: u.halozat,
        hossz: u.hossz,
        asPath: [...u.asPath],
        kovetkezo: u.kovetkezo,
        origin: u.origin,
        med: u.med,
        honnan: N.b.kulcs,
        cim: N.b.cim,
        rid: N.remoteRid,
        fajta: fajta(N.b),
        ido: azonos ? regi.ido : most4(r),
        localPref: u.localPref
      });
    }
    N.utolsoFrissites = most4(r);
  }
  function igpTabla(r) {
    return tabla4(r, { bgpNelkul: true });
  }
  function elerheto(tabla, ip) {
    const n = ipSzam(ip);
    return tabla.some((e) => !e.lehetLe && halozatSzam(n, e.hossz) === e.halozat);
  }
  function osszehasonlit(a, b, ros) {
    const s = (x) => x.honnan === null ? SAJAT_SULY : 0;
    if (s(a) !== s(b)) return s(b) - s(a);
    const lp = (x) => x.localPref === void 0 ? ALAP_LOCAL_PREF : x.localPref;
    if (lp(a) !== lp(b)) return lp(b) - lp(a);
    if (a.asPath.length !== b.asPath.length) return a.asPath.length - b.asPath.length;
    if (a.origin !== b.origin) return ORIGIN_SORREND[a.origin] - ORIGIN_SORREND[b.origin];
    const ma = a.med || 0;
    const mb = b.med || 0;
    if (a.asPath[0] === b.asPath[0] && ma !== mb) return ma - mb;
    if (a.fajta !== b.fajta) return a.fajta === "ebgp" ? -1 : 1;
    if (!ros && a.fajta === "ebgp" && b.fajta === "ebgp" && a.ido !== b.ido) return a.ido - b.ido;
    const ra = ipSzam(a.rid || "0.0.0.0");
    const rb = ipSzam(b.rid || "0.0.0.0");
    if (ra !== rb) return ra - rb;
    return ipSzam(a.cim || "0.0.0.0") - ipSzam(b.cim || "0.0.0.0");
  }
  function sajatHalozatok(r, cfg, igp) {
    const ki = /* @__PURE__ */ new Map();
    for (const n of cfg.szomszedok) {
      for (const x of n.halozatok) {
        const k = bgpKulcs(x.halozat, x.hossz);
        if (ki.has(k)) continue;
        const e = igp.find((t) => t.halozat === x.halozat && t.hossz === x.hossz && t.kod !== "L" && !t.lehetLe);
        if (e) ki.set(k, { halozat: x.halozat, hossz: x.hossz, med: e.metrika || 0 });
      }
    }
    return ki;
  }
  function tablaSzamol(r, cfg) {
    const a = all4(r);
    const igp = igpTabla(r);
    const sajat3 = sajatHalozatok(r, cfg, igp);
    a.sajatok = new Set(sajat3.keys());
    const uj = /* @__PURE__ */ new Map();
    if (!cfg.ros) {
      for (const [k, s] of sajat3) {
        uj.set(k, [{
          halozat: s.halozat,
          hossz: s.hossz,
          asPath: [],
          kovetkezo: "0.0.0.0",
          origin: "i",
          med: s.med,
          honnan: null,
          cim: null,
          rid: a.rid,
          fajta: "sajat",
          ido: 0,
          ervenyes: true
        }]);
      }
    }
    for (const N of a.szomszedok.values()) {
      if (N.allapot !== "Established") continue;
      for (const [k, u] of N.kapott) {
        const sz = bgpSzur(r, N.b.beSzuro, u);
        if (!sz) continue;
        const ut = { ...u, ervenyes: elerheto(igp, u.kovetkezo) };
        if (sz.localPref !== null) ut.localPref = sz.localPref;
        if (sz.med !== null) ut.med = sz.med;
        if (sz.prepend.length) ut.asPath = [...sz.prepend, ...u.asPath];
        if (!uj.has(k)) uj.set(k, []);
        uj.get(k).push(ut);
      }
    }
    const utvonalak = [];
    let valtozott9 = false;
    for (const [k, utak] of uj) {
      utak.sort((x, y) => x.ervenyes !== y.ervenyes ? x.ervenyes ? -1 : 1 : osszehasonlit(x, y, cfg.ros));
      const legjobb2 = utak[0];
      legjobb2.legjobb = legjobb2.ervenyes;
      const regi = a.tabla.get(k);
      const regiLegjobb = regi && regi[0];
      if (!regiLegjobb || regiLegjobb.honnan !== legjobb2.honnan || regiLegjobb.asPath.join() !== legjobb2.asPath.join() || regiLegjobb.localPref !== legjobb2.localPref || regiLegjobb.med !== legjobb2.med || regiLegjobb.ervenyes !== legjobb2.ervenyes) valtozott9 = true;
      const ad = BGP_AD[legjobb2.fajta === "ibgp" ? "ibgp" : "ebgp"];
      const igpBej = igp.find((t) => t.halozat === legjobb2.halozat && t.hossz === legjobb2.hossz && t.kod !== "L");
      legjobb2.ribHiba = legjobb2.honnan !== null && !!igpBej && igpBej.ad <= ad;
      if (legjobb2.ervenyes && legjobb2.honnan !== null && !legjobb2.ribHiba) {
        utvonalak.push({
          halozat: legjobb2.halozat,
          hossz: legjobb2.hossz,
          ad,
          metrika: legjobb2.med || 0,
          belso: legjobb2.fajta === "ibgp",
          utak: [{ kovetkezo: ipSzam(legjobb2.kovetkezo), port: null, ido: legjobb2.ido }]
        });
      }
    }
    for (const k of a.tabla.keys()) if (!uj.has(k)) valtozott9 = true;
    if (valtozott9) a.verzio++;
    a.tabla = uj;
    a.utvonalak = utvonalak;
    return valtozott9;
  }
  function kimeno(r, N, cfg) {
    const a = all4(r);
    const ki = /* @__PURE__ */ new Map();
    const p = szomszedPortja(r, N.b.cim);
    const eb = fajta(N.b) === "ebgp";
    const kimenoPort = p || r.portok.find((x) => x.nev === (keres4(r, ipSzam(N.b.cim)) || {}).port);
    const sajatCim3 = N.helyiCim || N.b.helyiCimBeall || kimenoPort && kimenoPort.ip || bgpAutoRouterId(r) || "0.0.0.0";
    const hozzaad2 = (k, u) => {
      var _a, _b;
      const sz = bgpSzur(r, N.b.kiSzuro, { ...u, sajat: u.honnan === null });
      if (!sz) return;
      const sajatAs = eb ? Array(Math.max(1, sz.prependDb || 1)).fill(N.b.helyiAs) : [];
      const beallitott = cfg.ros ? eb ? sz.outMed : sz.med : sz.med;
      const med = beallitott != null ? beallitott : !eb || u.honnan === null ? u.med : void 0;
      const helyiPref = (_b = (_a = sz.localPref) != null ? _a : u.localPref) != null ? _b : ALAP_LOCAL_PREF;
      ki.set(k, {
        halozat: u.halozat,
        hossz: u.hossz,
        asPath: [...sajatAs, ...sz.prepend, ...u.asPath],
        kovetkezo: eb || u.honnan === null || N.b.nextHopSelf && u.fajta === "ebgp" ? sajatCim3 : u.kovetkezo,
        // A LOCAL_PREF csak AS-en belül (iBGP) utazik.
        localPref: eb ? void 0 : helyiPref,
        origin: u.origin,
        med
      });
    };
    const igp = igpTabla(r);
    for (const x of N.b.halozatok) {
      const k = bgpKulcs(x.halozat, x.hossz);
      if (!a.sajatok.has(k)) continue;
      const e = igp.find((t) => t.halozat === x.halozat && t.hossz === x.hossz && t.kod !== "L");
      hozzaad2(k, { halozat: x.halozat, hossz: x.hossz, asPath: [], origin: "i", med: cfg.ros ? void 0 : e ? e.metrika || 0 : 0, honnan: null });
    }
    for (const [k, utak] of a.tabla) {
      if (ki.has(k)) continue;
      const u = utak[0];
      if (!u.ervenyes || u.honnan === null) continue;
      if (u.honnan === N.b.kulcs && (cfg.ros || !eb)) continue;
      if (!eb && u.fajta === "ibgp") continue;
      hozzaad2(k, u);
    }
    return ki;
  }
  function alairas(u) {
    return `${u.asPath.join(" ")}|${u.kovetkezo}|${u.origin}|${u.med === void 0 ? "" : u.med}|${u.localPref === void 0 ? "" : u.localPref}`;
  }
  function hirdetMindenkinek(r, cfg) {
    const a = all4(r);
    for (const N of a.szomszedok.values()) {
      if (N.allapot !== "Established") continue;
      const ki = kimeno(r, N, cfg);
      const uj = [];
      const visszavont = [];
      for (const [k, u] of ki) {
        const s = alairas(u);
        if (N.hirdetett.get(k) !== s) {
          uj.push(u);
          N.hirdetett.set(k, s);
        }
      }
      for (const k of [...N.hirdetett.keys()]) {
        if (!ki.has(k)) {
          visszavont.push(kulcsBont2(k));
          N.hirdetett.delete(k);
        }
      }
      if (uj.length || visszavont.length) {
        kuld3(r, N, { tipus: "update", uj, visszavont });
        N.utolsoIr = most4(r);
      }
    }
  }
  function leallit3(r) {
    const a = all4(r);
    for (const N of a.szomszedok.values()) lebont(r, N, "Neighbor deleted", { ertesit: N.allapot === "Established" ? "6/3" : null });
    a.szomszedok = /* @__PURE__ */ new Map();
    a.tabla = /* @__PURE__ */ new Map();
    a.utvonalak = [];
    a.sajatok = /* @__PURE__ */ new Set();
    a.fut = false;
  }
  function igazit3(r) {
    const a = all4(r);
    const cfg = bgpKonfig(r);
    if (!cfg) {
      if (a.fut) leallit3(r);
      return;
    }
    const rid = cfg.routerId || bgpAutoRouterId(r);
    if (!rid) {
      if (a.fut) leallit3(r);
      return;
    }
    if (a.fut && a.rid !== rid) {
      for (const N of a.szomszedok.values()) lebont(r, N, "Router ID changed", { ertesit: N.allapot === "Established" ? "6/6" : null });
    }
    a.fut = true;
    a.rid = rid;
    const kulcsok = new Set(cfg.szomszedok.map((n) => n.kulcs));
    for (const [k, N] of [...a.szomszedok]) {
      if (!kulcsok.has(k)) {
        lebont(r, N, "Neighbor deleted", { ertesit: N.allapot === "Established" ? "6/3" : null });
        a.szomszedok.delete(k);
      }
    }
    for (const b of cfg.szomszedok) {
      let N = a.szomszedok.get(b.kulcs);
      if (!N) {
        N = ujSzomszed(b);
        a.szomszedok.set(b.kulcs, N);
        N.kovProba = most4(r);
      } else {
        const regi = N.b;
        N.b = b;
        if (regi.cim !== b.cim || regi.remoteAs !== b.remoteAs || regi.helyiAs !== b.helyiAs || regi.helyiCimBeall !== b.helyiCimBeall) {
          N.helyiCim = null;
          if (N.allapot !== "Idle") lebont(r, N, "Remote AS changed", { ertesit: N.allapot === "Established" ? "6/6" : null });
          N.kovProba = most4(r);
        }
      }
      if (b.leallitva) {
        if (N.allapot === "Established") lebont(r, N, "Admin. shutdown", { ertesit: "6/2" });
        allapotValt2(r, N, "Idle");
        N.adminLe = true;
        continue;
      }
      if (N.adminLe) {
        N.adminLe = false;
        N.kovProba = most4(r);
      }
      if (N.allapot === "Established" && fajta(b) === "ebgp") {
        const p = szomszedPortja(r, b.cim);
        if (!p) lebont(r, N, "Interface flap");
      }
    }
    tablaSzamol(r, cfg);
    hirdetMindenkinek(r, cfg);
    valtozas4(r);
  }
  function bgpValtozott(r) {
    if (!r.halozat) return;
    igazit3(r);
  }
  function bgpPortValtozott(h, r) {
    if (bgpKonfig(r) || all4(r).fut) igazit3(r);
  }
  function bgpTorol(r, cim2 = null, { soft = false } = {}) {
    const a = all4(r);
    if (!a.fut) return;
    for (const N of a.szomszedok.values()) {
      if (cim2 && N.b.cim !== cim2) continue;
      if (soft) {
        N.hirdetett = /* @__PURE__ */ new Map();
        continue;
      }
      if (N.allapot === "Established") lebont(r, N, "User reset", { ertesit: "6/4" });
      N.kovProba = most4(r) + 1e3;
    }
    igazit3(r);
  }
  function bgpIndit(h) {
    const routerek = h.eszkozok.filter((e) => e.tipus === "router");
    if (!routerek.length) return;
    const lep = () => {
      for (const r of routerek) {
        const a = all4(r);
        const cfg = bgpKonfig(r);
        if (!cfg) {
          if (a.fut) igazit3(r);
          continue;
        }
        if (!a.fut) {
          igazit3(r);
          if (!a.fut) continue;
        }
        const ido2 = h.ora.ido;
        for (const N of [...a.szomszedok.values()]) {
          if (N.b.leallitva) continue;
          if (N.allapot === "Established") {
            if (ido2 >= N.holdLejar) {
              if (cfg.naplo) naplo4(r, `%BGP-3-NOTIFICATION: sent to neighbor ${N.b.cim} 4/0 (hold time expired) 0 bytes`);
              lebont(r, N, "BGP Notification sent", { ertesit: "4/0" });
              continue;
            }
            if (ido2 >= N.kovKeepalive) {
              kuld3(r, N, { tipus: "keepalive" });
              N.utolsoIr = ido2;
              N.kovKeepalive = ido2 + ALAP_KEEPALIVE * 1e3;
            }
          } else if (ido2 >= N.kovProba) {
            proba(r, N);
          }
        }
        tablaSzamol(r, cfg);
        hirdetMindenkinek(r, cfg);
      }
      h.ora.utemez(1e3, lep);
    };
    h.ora.utemez(1e3, lep);
  }
  function bgpUtvonalak(r) {
    const a = belso4.get(r);
    if (!a || !a.fut) return [];
    return a.utvonalak.map((e) => ({ ...e, utak: e.utak.map((u) => ({ ...u })) }));
  }
  function bgpAllapot(r) {
    const a = all4(r);
    const cfg = bgpKonfig(r);
    return { fut: a.fut, rid: a.rid, verzio: a.verzio, as: cfg ? cfg.as : null, sajatok: [...a.sajatok] };
  }
  function bgpSzomszedok(r) {
    const a = all4(r);
    const ido2 = most4(r);
    return [...a.szomszedok.values()].map((N) => ({
      kulcs: N.b.kulcs,
      nev: N.b.nev,
      cim: N.b.cim,
      remoteAs: N.b.remoteAs,
      tanultAs: N.tanultAs,
      helyiAs: N.b.helyiAs,
      leallitva: N.b.leallitva,
      leiras: N.b.leiras || "",
      fajta: fajta(N.b),
      allapot: N.allapot,
      fel: N.fel,
      le: N.le,
      ido: ido2,
      remoteRid: N.remoteRid,
      kuldott: N.kuldott,
      kapottDb: N.kapottDb,
      stat: JSON.parse(JSON.stringify(N.stat)),
      felepulesek: N.felepulesek,
      elotag: N.kapott.size,
      hirdetettDb: N.hirdetett.size,
      flapok: N.flapok,
      utolsoOk: N.utolsoOk,
      utolsoOlvas: N.utolsoOlvas,
      utolsoIr: N.utolsoIr,
      utolsoFrissites: N.utolsoFrissites,
      port: N.port,
      helyiCim: N.helyiCim || N.b.helyiCimBeall || (szomszedPortja(r, N.b.cim) || {}).ip || "",
      routerId: N.b.routerId || a.rid
    })).sort((x, y) => ipSzam(x.cim) - ipSzam(y.cim));
  }
  function bgpTabla(r) {
    const a = all4(r);
    if (!a.fut) return [];
    return [...a.tabla.entries()].map(([kulcs5, utak]) => ({ kulcs: kulcs5, halozat: utak[0].halozat, hossz: utak[0].hossz, utak: utak.map((u) => ({ ...u, asPath: [...u.asPath] })) })).sort((x, y) => x.halozat - y.halozat || x.hossz - y.hossz);
  }
  function bgpBejegyzes(r, szoveg) {
    const [h, l] = String(szoveg).split("/");
    const hossz = Number(l);
    const k = bgpKulcs(halozatSzam(ipSzam(h), hossz), hossz);
    return bgpTabla(r).find((t) => t.kulcs === k) || null;
  }
  function bgpHirdetett(r, kulcs5) {
    const a = all4(r);
    const N = a.szomszedok.get(kulcs5);
    const cfg = bgpKonfig(r);
    if (!N || N.allapot !== "Established" || !cfg) return [];
    return [...kimeno(r, N, cfg).entries()].map(([k, u]) => ({ kulcs: k, ...u })).sort((x, y) => x.halozat - y.halozat || x.hossz - y.hossz);
  }
  function bgpKapott(r, kulcs5) {
    const a = all4(r);
    const N = a.szomszedok.get(kulcs5);
    if (!N) return [];
    return [...N.kapott.entries()].map(([k, u]) => ({ kulcs: k, ...u, asPath: [...u.asPath] })).sort((x, y) => x.halozat - y.halozat || x.hossz - y.hossz);
  }

  // src/mag/utvonal.js
  var AD = { C: 0, L: 0, S: 1, B: 20, D: 90, O: 110, R: 120 };
  var NULL0 = "Null0";
  function portFent(p) {
    if (p.leallitva) return false;
    return p.tipus === "Loopback" ? true : !!p.fent;
  }
  function ipv6Engedelyezve(p) {
    return p.ipv6.length > 0 || !!p.linkLocal || p.ipv6Be;
  }
  function portLinkLocal(p) {
    if (!ipv6Engedelyezve(p)) return null;
    return p.linkLocal ? ipv6Elemez(p.linkLocal) : eui64LinkLocal(p.mac);
  }
  function kapcsolt4(r) {
    const t = [];
    for (const p of l3Portok(r)) {
      if (!p.ip || !portFent(p)) continue;
      const ip = ipSzam(p.ip);
      const hossz = prefixHossz(p.maszk);
      t.push({ kod: "C", halozat: halozatSzam(ip, hossz), hossz, ad: 0, metrika: 0, utak: [{ kovetkezo: null, port: p.nev }] });
      if (hossz < 32) t.push({ kod: "L", halozat: ip, hossz: 32, ad: 0, metrika: 0, utak: [{ kovetkezo: null, port: p.nev }] });
    }
    return t;
  }
  function kapcsoltPort4(r, ip) {
    for (const p of l3Portok(r)) {
      if (!p.ip || !portFent(p)) continue;
      const h = prefixHossz(p.maszk);
      if (halozatSzam(ipSzam(p.ip), h) === halozatSzam(ip, h)) return p.nev;
    }
    return null;
  }
  function statikus4(r, alap) {
    const t = [];
    for (const s of r.statikus) {
      const halozat = ipSzam(s.halozat);
      const hossz = prefixHossz(s.maszk);
      let ut = null;
      if (s.interfesz) {
        const p = l3Portok(r).find((x) => x.nev === s.interfesz);
        if (p && portFent(p)) ut = { kovetkezo: s.kovetkezo ? ipSzam(s.kovetkezo) : null, port: p.nev };
      } else {
        const kov = ipSzam(s.kovetkezo);
        const talalt = legjobb4(alap, kov);
        if (talalt) ut = { kovetkezo: kov, port: null };
      }
      if (!ut) continue;
      let e = t.find((x) => x.halozat === halozat && x.hossz === hossz);
      if (!e) t.push(e = { kod: "S", halozat, hossz, ad: 1, metrika: 0, utak: [] });
      e.utak.push(ut);
    }
    return t;
  }
  function legjobb4(tabla, ip) {
    let jo = null;
    for (const e of tabla) {
      if (e.lehetLe) continue;
      if (halozatSzam(ip, e.hossz) !== e.halozat) continue;
      if (!jo || e.hossz > jo.hossz) jo = e;
    }
    return jo;
  }
  function tabla4(r, { ospfNelkul = false, bgpNelkul = false } = {}) {
    const kapcsolt = kapcsolt4(r);
    const rip = ripUtvonalak(r, 4).map((e) => ({
      kod: "R",
      halozat: e.halozat,
      hossz: e.hossz,
      ad: AD.R,
      metrika: e.metrika,
      utak: e.utak,
      lehetLe: e.le
    }));
    const ospf = ospfNelkul ? [] : ospfUtvonalak(r, 4).map((e) => ({
      kod: "O",
      alKod: e.alKod,
      halozat: e.halozat,
      hossz: e.hossz,
      ad: AD.O,
      metrika: e.metrika,
      utak: e.utak
    }));
    const eigrp = eigrpUtvonalak(r, 4).map((e) => ({
      kod: "D",
      halozat: e.halozat,
      hossz: e.hossz,
      ad: AD.D,
      metrika: e.metrika,
      utak: e.utak,
      osszegzes: e.osszegzes
    }));
    const bgp = bgpNelkul ? [] : bgpUtvonalak(r).map((e) => ({
      kod: "B",
      halozat: e.halozat,
      hossz: e.hossz,
      ad: e.ad,
      metrika: e.metrika,
      utak: e.utak,
      belso: e.belso
    }));
    const statikus = statikus4(r, [...kapcsolt, ...eigrp, ...ospf, ...rip]);
    const nyertes = /* @__PURE__ */ new Map();
    for (const e of [...kapcsolt, ...statikus, ...bgp, ...eigrp, ...ospf, ...rip]) {
      const kulcs5 = `${e.halozat}/${e.hossz}/${e.kod === "L" ? "L" : ""}`;
      const regi = nyertes.get(kulcs5);
      if (!regi || e.ad < regi.ad || regi.lehetLe && !e.lehetLe) nyertes.set(kulcs5, e);
    }
    const t = [...nyertes.values()];
    for (const e of t) e.alap = e.hossz === 0;
    t.sort((a, b) => a.halozat - b.halozat || a.hossz - b.hossz);
    return t;
  }
  var ecmpSzamlalo = /* @__PURE__ */ new WeakMap();
  function utValaszt(r, e) {
    if (e.utak.length === 1) return e.utak[0];
    const n = ecmpSzamlalo.get(r) || 0;
    ecmpSzamlalo.set(r, n + 1);
    return e.utak[n % e.utak.length];
  }
  function keres4(r, ip) {
    const t = tabla4(r);
    let e = legjobb4(t, ip);
    if (!e) return null;
    let ut = utValaszt(r, e);
    let kov = ut.kovetkezo;
    let port3 = ut.port;
    for (let i = 0; !port3 && i < 4; i++) {
      const e2 = legjobb4(t, kov);
      if (!e2) return null;
      const u2 = utValaszt(r, e2);
      port3 = u2.port;
      if (u2.kovetkezo !== null) kov = u2.kovetkezo;
    }
    if (!port3) return null;
    return { port: port3, kovetkezo: kov === null ? ip : kov, bejegyzes: e };
  }
  function utolsoMenedek4(r) {
    const e = tabla4(r).find((x) => x.hossz === 0 && !x.lehetLe);
    return e || null;
  }
  function kapcsolt6(r) {
    const t = [];
    for (const p of l3Portok(r)) {
      if (!portFent(p)) continue;
      for (const c of p.ipv6) {
        const cim2 = ipv6Elemez(c.cim);
        t.push({ kod: "C", halozat: ipv6Halozat(cim2, c.hossz), hossz: c.hossz, ad: 0, metrika: 0, utak: [{ kovetkezo: null, port: p.nev }] });
        t.push({ kod: "L", halozat: cim2, hossz: 128, ad: 0, metrika: 0, utak: [{ kovetkezo: null, port: p.nev }] });
      }
    }
    return t;
  }
  function legjobb6(tabla, cim2) {
    let jo = null;
    for (const e of tabla) {
      if (e.lehetLe) continue;
      if (!ipv6EgyHalozat(cim2, e.halozat, e.hossz)) continue;
      if (!jo || e.hossz > jo.hossz) jo = e;
    }
    return jo;
  }
  function statikus6(r, alap) {
    const t = [];
    for (const s of r.statikus6) {
      const pr = ipv6PrefixElemez(s.prefix);
      let ut = null;
      const kov = s.kovetkezo ? ipv6Elemez(s.kovetkezo) : null;
      if (s.interfesz) {
        const p = l3Portok(r).find((x) => x.nev === s.interfesz);
        if (p && portFent(p) && ipv6Engedelyezve(p)) ut = { kovetkezo: kov, port: p.nev };
      } else if (kov && !linkLocalE(kov)) {
        if (legjobb6(alap, kov)) ut = { kovetkezo: kov, port: null };
      }
      if (!ut) continue;
      const halozat = ipv6Halozat(pr.cim, pr.hossz);
      let e = t.find((x) => x.hossz === pr.hossz && ipv6EgyHalozat(x.halozat, halozat, 128));
      if (!e) t.push(e = { kod: "S", halozat, hossz: pr.hossz, ad: 1, metrika: 0, utak: [] });
      e.utak.push(ut);
    }
    return t;
  }
  function tabla6(r, { ospfNelkul = false } = {}) {
    const kapcsolt = kapcsolt6(r);
    const rip = ripUtvonalak(r, 6).map((e) => ({
      kod: "R",
      halozat: e.halozat,
      hossz: e.hossz,
      ad: AD.R,
      metrika: e.metrika,
      utak: e.utak,
      lehetLe: e.le
    }));
    const ospf = ospfNelkul ? [] : ospfUtvonalak(r, 6).map((e) => ({
      kod: "O",
      alKod: e.alKod,
      halozat: e.halozat,
      hossz: e.hossz,
      ad: AD.O,
      metrika: e.metrika,
      utak: e.utak
    }));
    const eigrp = eigrpUtvonalak(r, 6).map((e) => ({
      kod: "D",
      halozat: e.halozat,
      hossz: e.hossz,
      ad: AD.D,
      metrika: e.metrika,
      utak: e.utak,
      osszegzes: e.osszegzes
    }));
    const statikus = statikus6(r, [...kapcsolt, ...eigrp, ...ospf, ...rip]);
    const nyertes = /* @__PURE__ */ new Map();
    for (const e of [...kapcsolt, ...statikus, ...eigrp, ...ospf, ...rip]) {
      const kulcs5 = `${ipv6Szoveg(e.halozat)}/${e.hossz}`;
      const regi = nyertes.get(kulcs5);
      if (!regi || e.ad < regi.ad) nyertes.set(kulcs5, e);
    }
    const t = [...nyertes.values()];
    const cmp = (a, b) => {
      for (let i = 0; i < 8; i++) if (a.halozat[i] !== b.halozat[i]) return a.halozat[i] - b.halozat[i];
      return a.hossz - b.hossz;
    };
    t.sort(cmp);
    return t;
  }
  function keres6(r, cim2) {
    const t = tabla6(r);
    const e = legjobb6(t, cim2);
    if (!e) return null;
    let ut = utValaszt(r, e);
    let kov = ut.kovetkezo;
    let port3 = ut.port;
    for (let i = 0; !port3 && i < 4; i++) {
      const e2 = legjobb6(t, kov);
      if (!e2) return null;
      const u2 = utValaszt(r, e2);
      port3 = u2.port;
      if (u2.kovetkezo) kov = u2.kovetkezo;
    }
    if (!port3) return null;
    return { port: port3, kovetkezo: kov || cim2, bejegyzes: e };
  }
  function alapNemOspf(r, csalad2) {
    if (csalad2 === 4) return tabla4(r, { ospfNelkul: true }).some((e) => e.hossz === 0 && !e.lehetLe);
    return tabla6(r, { ospfNelkul: true }).some((e) => e.hossz === 0 && !e.lehetLe);
  }
  function bejegyzes2(r, szoveg) {
    const [h, l] = String(szoveg).split("/");
    const hossz = Number(l);
    if (h.includes(":")) {
      const c = ipv6Elemez(h);
      if (!c) return null;
      return tabla6(r).find((e) => e.hossz === hossz && ipv6EgyHalozat(e.halozat, c, 128)) || null;
    }
    const n = ipSzam(h);
    return tabla4(r).find((e) => e.hossz === hossz && e.halozat === halozatSzam(n, hossz) && e.kod !== "L") || null;
  }

  // src/mag/tuzfal.js
  function protokollja(cs) {
    return cs.protokoll === "bgp" ? "tcp" : cs.protokoll;
  }
  function portjai(cs) {
    if (cs.protokoll === "tcp" && cs.tcp) return { forras: cs.tcp.forrasPort, cel: cs.tcp.celPort };
    if (cs.protokoll === "udp" && cs.udp) return { forras: cs.udp.forrasPort || cs.udp.port, cel: cs.udp.port };
    if (cs.protokoll === "bgp") return { forras: 179, cel: 179 };
    return null;
  }
  function jelzok(cs) {
    return cs.protokoll === "tcp" && cs.tcp ? cs.tcp.jelzok || "" : "";
  }
  var ICMP_TIPUSSZAM = { "echo-valasz": 0, elerhetetlen: 3, "echo-keres": 8, "ido-lejart": 11 };
  function icmpSzam(cs) {
    if (cs.protokoll !== "icmp" || !cs.icmp) return null;
    return { tipus: ICMP_TIPUSSZAM[cs.icmp.tipus], kod: cs.icmp.kod || 0 };
  }
  function csomagMeret(cs) {
    if (cs.protokoll === "icmp") return 60;
    if (cs.protokoll === "tcp") return /S/.test(jelzok(cs)) ? 60 : 52;
    if (cs.protokoll === "udp") return cs.udp && cs.udp.dns ? 74 : 64;
    return 64;
  }
  var IDOKORLAT = {
    mikrotik: { tcp: 864e5, tcpZaras: 1e4, tcpNyitas: 5e3, udp: 1e4, udpKetiranyu: 18e4, icmp: 1e4 },
    cisco: { tcp: 36e5, tcpZaras: 5e3, tcpNyitas: 3e4, udp: 3e4, udpKetiranyu: 3e4, icmp: 1e4 }
  };
  var ctBelso = /* @__PURE__ */ new WeakMap();
  function ctTabla(r) {
    let t = ctBelso.get(r);
    if (!t) ctBelso.set(r, t = { kapcsolatok: /* @__PURE__ */ new Map(), kovetkezoAzon: 1 });
    return t;
  }
  function kulcs3(proto, forras, fp, cel, cp) {
    return `${proto}|${forras}|${fp}|${cel}|${cp}`;
  }
  function otos(cs) {
    const proto = protokollja(cs);
    const pp = portjai(cs);
    if (pp) return { proto, fp: pp.forras, cp: pp.cel };
    if (proto === "icmp" && cs.icmp && (cs.icmp.tipus === "echo-keres" || cs.icmp.tipus === "echo-valasz")) {
      return { proto, fp: cs.icmp.sorszam, cp: cs.icmp.sorszam };
    }
    return { proto, fp: 0, cp: 0 };
  }
  function most5(h) {
    return h && h.ora ? h.ora.ido : 0;
  }
  function takarit(r, ido2) {
    const t = ctTabla(r);
    for (const [k, e] of t.kapcsolatok) if (e.lejar <= ido2) t.kapcsolatok.delete(k);
  }
  function ctKeres(r, cs, ido2 = Infinity) {
    const t = ctTabla(r);
    const o = otos(cs);
    const echo = o.proto === "icmp" && cs.icmp ? cs.icmp.tipus : null;
    const oda = echo !== "echo-valasz" && t.kapcsolatok.get(kulcs3(o.proto, cs.forrasIp, o.fp, cs.celIp, o.cp));
    if (oda && oda.lejar > ido2) return { e: oda, irany: "oda" };
    const vissza = echo !== "echo-keres" && t.kapcsolatok.get(kulcs3(o.proto, cs.celIp, o.cp, cs.forrasIp, o.fp));
    if (vissza && vissza.lejar > ido2) return { e: vissza, irany: "vissza" };
    return null;
  }
  function ctRokon(r, cs, ido2) {
    if (cs.protokoll !== "icmp" || !cs.icmp || !cs.icmp.eredeti) return null;
    const er = cs.icmp.eredeti;
    const proto = er.protokoll === "bgp" ? "tcp" : er.protokoll || "icmp";
    const fp = proto === "icmp" ? er.sorszam : er.forrasPort;
    const cp = proto === "icmp" ? er.sorszam : er.celPort;
    const t = ctTabla(r);
    const e = t.kapcsolatok.get(kulcs3(proto, er.forrasIp, fp, er.celIp, cp)) || t.kapcsolatok.get(kulcs3(proto, er.celIp, cp, er.forrasIp, fp));
    return e && e.lejar > ido2 ? e : null;
  }
  function ctAllapot(h, r, cs) {
    const ido2 = most5(h);
    const k = ctKeres(r, cs, ido2);
    if (k) {
      if (k.irany === "vissza" || k.e.valaszJott) return "established";
      return "new";
    }
    if (ctRokon(r, cs, ido2)) return "related";
    const proto = protokollja(cs);
    if (proto === "tcp") return jelzok(cs) === "S" ? "new" : "invalid";
    if (proto === "icmp") return cs.icmp && cs.icmp.tipus === "echo-keres" ? "new" : "invalid";
    return "new";
  }
  function ctRogzit(h, r, cs, { gyarto = r.gyarto === "mikrotik" ? "mikrotik" : "cisco", zbf: zbf2 = null, letrehoz = true } = {}) {
    const ido2 = most5(h);
    takarit(r, ido2);
    const t = ctTabla(r);
    const kor3 = IDOKORLAT[gyarto];
    const meret = csomagMeret(cs);
    let talalat = ctKeres(r, cs, ido2);
    if (!talalat) {
      if (!letrehoz) return null;
      const proto = protokollja(cs);
      if (proto === "tcp" && jelzok(cs) !== "S") return null;
      if (proto === "icmp" && (!cs.icmp || cs.icmp.tipus !== "echo-keres")) return null;
      const o = otos(cs);
      const kulcsUj = kulcs3(proto, cs.forrasIp, o.fp, cs.celIp, o.cp);
      const e2 = {
        azon: t.kovetkezoAzon++,
        proto,
        forras: cs.forrasIp,
        forrasPort: o.fp,
        cel: cs.celIp,
        celPort: o.cp,
        valaszJott: false,
        letrehozva: ido2,
        utolso: ido2,
        lejar: ido2 + (proto === "tcp" ? kor3.tcpNyitas : proto === "udp" ? kor3.udp : kor3.icmp),
        tcpAllapot: proto === "tcp" ? "syn-sent" : "",
        finOda: false,
        finVissza: false,
        bajtOda: meret,
        bajtVissza: 0,
        csomagOda: 1,
        csomagVissza: 0,
        zbf: zbf2
      };
      t.kapcsolatok.set(kulcsUj, e2);
      return e2;
    }
    const { e, irany } = talalat;
    e.utolso = ido2;
    if (irany === "oda") {
      e.bajtOda += meret;
      e.csomagOda++;
    } else {
      e.bajtVissza += meret;
      e.csomagVissza++;
      e.valaszJott = true;
    }
    if (e.proto === "tcp") {
      const j = jelzok(cs);
      if (j.includes("R")) {
        e.tcpAllapot = "close";
        e.lejar = ido2 + kor3.tcpZaras;
        return e;
      }
      if (j.includes("F")) {
        if (irany === "oda") e.finOda = true;
        else e.finVissza = true;
        e.tcpAllapot = e.finOda && e.finVissza ? "time-wait" : "fin-wait";
        e.lejar = ido2 + kor3.tcpZaras;
        return e;
      }
      if (e.tcpAllapot === "syn-sent" && irany === "vissza" && j.includes("S")) e.tcpAllapot = "syn-received";
      else if (e.tcpAllapot === "syn-received" && irany === "oda" && j.includes("A")) e.tcpAllapot = "established";
      else if (e.tcpAllapot === "time-wait" || e.tcpAllapot === "fin-wait") return e;
      e.lejar = ido2 + (e.tcpAllapot === "established" ? kor3.tcp : kor3.tcpNyitas);
    } else if (e.proto === "udp") {
      e.lejar = ido2 + (e.valaszJott ? kor3.udpKetiranyu : kor3.udp);
    } else {
      e.lejar = ido2 + kor3.icmp;
    }
    return e;
  }
  function ctLista(h, r) {
    const ido2 = most5(h);
    takarit(r, ido2);
    return [...ctTabla(r).kapcsolatok.values()].sort((a, b) => a.azon - b.azon);
  }
  function ctTorol(r, szuro = () => true) {
    const t = ctTabla(r);
    for (const [k, e] of t.kapcsolatok) if (szuro(e)) t.kapcsolatok.delete(k);
  }
  function cimIllik(c, ip) {
    if (!c) return true;
    const n = ipSzam(ip);
    return ((n ^ c.cim) & ~c.wc) >>> 0 === 0;
  }
  function portIllik(f, port3) {
    if (!f) return true;
    if (port3 === null || port3 === void 0) return false;
    switch (f.op) {
      case "eq":
        return port3 === f.a;
      case "neq":
        return port3 !== f.a;
      case "lt":
        return port3 < f.a;
      case "gt":
        return port3 > f.a;
      case "range":
        return port3 >= f.a && port3 <= f.b;
      default:
        return false;
    }
  }
  var PROTO_SZAM = { icmp: 1, igmp: 2, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89, pim: 103 };
  function aceIllik(ace, cs) {
    if (ace.muvelet === "remark") return false;
    if (!cimIllik(ace.forras, cs.forrasIp)) return false;
    if (!ace.proto) return true;
    if (!cimIllik(ace.cel, cs.celIp)) return false;
    const proto = protokollja(cs);
    if (ace.proto !== "ip") {
      const kert = /^\d+$/.test(ace.proto) ? Number(ace.proto) : PROTO_SZAM[ace.proto];
      if (kert !== PROTO_SZAM[proto]) return false;
    }
    if (ace.forrasPort || ace.celPort) {
      const pp = portjai(cs);
      if (!pp) return false;
      if (!portIllik(ace.forrasPort, pp.forras) || !portIllik(ace.celPort, pp.cel)) return false;
    }
    if (ace.established) {
      const j = jelzok(cs);
      if (!j.includes("A") && !j.includes("R")) return false;
    }
    if (ace.icmp) {
      const ic = icmpSzam(cs);
      if (!ic || ic.tipus !== ace.icmp.tipus) return false;
      if (ace.icmp.kod !== void 0 && ace.icmp.kod !== null && ic.kod !== ace.icmp.kod) return false;
    }
    return true;
  }
  function aclDont(r, nev, cs, { szamol = true } = {}) {
    const acl = r.acl && r.acl[nev];
    if (!acl) return { engedi: true, ace: null, letezik: false };
    for (const ace of acl.sorok) {
      if (!aceIllik(ace, cs)) continue;
      if (szamol) ace.talalat = (ace.talalat || 0) + 1;
      return { engedi: ace.muvelet === "permit", ace, letezik: true };
    }
    return { engedi: false, ace: null, letezik: true };
  }
  var ZBF_PROTOKOLLOK = {
    tcp: { proto: "tcp" },
    udp: { proto: "udp" },
    icmp: { proto: "icmp" },
    http: { proto: "tcp", port: 80 },
    https: { proto: "tcp", port: 443 },
    dns: { proto: ["udp", "tcp"], port: 53 },
    telnet: { proto: "tcp", port: 23 },
    ssh: { proto: "tcp", port: 22 },
    ftp: { proto: "tcp", port: 21 },
    smtp: { proto: "tcp", port: 25 },
    pop3: { proto: "tcp", port: 110 },
    imap: { proto: "tcp", port: 143 },
    ntp: { proto: "udp", port: 123 },
    snmp: { proto: "udp", port: 161 },
    tftp: { proto: "udp", port: 69 },
    bgp: { proto: "tcp", port: 179 }
  };
  function protokollIllik(nev, cs) {
    const d = ZBF_PROTOKOLLOK[nev];
    if (!d) return false;
    const proto = protokollja(cs);
    const protok = Array.isArray(d.proto) ? d.proto : [d.proto];
    if (!protok.includes(proto)) return false;
    if (d.port === void 0) return true;
    const pp = portjai(cs);
    return !!pp && pp.cel === d.port;
  }
  function osztalyIllik(r, osztaly2, cs) {
    const feltetelek = osztaly2.feltetelek || [];
    if (!feltetelek.length) return false;
    const egy = (f) => {
      if (f.fajta === "protocol") return protokollIllik(f.ertek, cs);
      if (f.fajta === "access-group") return aclDont(r, f.ertek, cs, { szamol: false }).engedi && !!(r.acl && r.acl[f.ertek]);
      if (f.fajta === "class-map") {
        const o = r.zbf.osztalyok[f.ertek];
        return !!o && osztalyIllik(r, o, cs);
      }
      return false;
    };
    return osztaly2.mod === "match-any" ? feltetelek.some(egy) : feltetelek.every(egy);
  }
  function ujZbf() {
    return { zonak: {}, osztalyok: {}, szabalyzatok: {}, parok: {} };
  }
  function zbfDont(h, r, beP, kiP, cs, { szamol = true } = {}) {
    const zi = beP ? beP.zona || null : "self";
    const zo = kiP ? kiP.zona || null : "self";
    if (!r.zbf) return { engedi: true };
    if (zi === "self" || zo === "self") {
      const masik = zi === "self" ? zo : zi;
      if (!masik) return { engedi: true };
      const zp2 = parKeres(r, zi, zo);
      if (!zp2) return { engedi: true };
      return szabalyzatAlapjan(h, r, zp2, cs, szamol);
    }
    if (!zi && !zo) return { engedi: true };
    if (!zi || !zo) {
      return { engedi: false, ok: `az egyik interfész (${!zi ? beP.nev : kiP.nev}) nincs zónában, a másik igen – ilyenkor a ZBF nem enged át semmit` };
    }
    if (zi === zo) return { engedi: true };
    const k = ctKeres(r, cs, most5(h));
    if (k && k.e.zbf) return { engedi: true, ismert: true };
    if (protokollja(cs) === "icmp" && cs.icmp && cs.icmp.eredeti) {
      if (ctRokon(r, cs, most5(h))) return { engedi: true, ismert: true };
    }
    const zp = parKeres(r, zi, zo);
    if (!zp) return { engedi: false, ok: `nincs zone-pair a(z) ${zi} → ${zo} irányra (két zóna között alapból semmi nem mehet át)`, nincsPar: true, zi, zo };
    return szabalyzatAlapjan(h, r, zp, cs, szamol);
  }
  function parKeres(r, zi, zo) {
    return Object.entries(r.zbf.parok).map(([nev, p]) => ({ nev, ...p })).find((p) => p.forras === zi && p.cel === zo) || null;
  }
  function szabalyzatAlapjan(h, r, zp, cs, szamol = true) {
    const pm = zp.szabalyzat && r.zbf.szabalyzatok[zp.szabalyzat];
    if (!pm) return { engedi: false, ok: `a(z) ${zp.nev} zone-pairhez nincs szabályzat (service-policy) rendelve`, zp: zp.nev };
    for (const c of pm.osztalyok) {
      const o = r.zbf.osztalyok[c.osztaly];
      if (!o || !osztalyIllik(r, o, cs)) continue;
      if (szamol) c.talalat = (c.talalat || 0) + 1;
      return muveletEredmeny(c, zp, c.osztaly);
    }
    const alap = pm.alap || { muvelet: "drop", log: false };
    if (szamol) alap.talalat = (alap.talalat || 0) + 1;
    return muveletEredmeny(alap, zp, "class-default");
  }
  function muveletEredmeny(c, zp, osztaly2) {
    const muvelet = c.muvelet || "drop";
    const alap = { zp: zp.nev, szabalyzat: zp.szabalyzat, osztaly: osztaly2, muvelet, log: !!c.log };
    if (muvelet === "inspect") return { ...alap, engedi: true, inspect: true };
    if (muvelet === "pass") return { ...alap, engedi: true };
    return { ...alap, engedi: false, ok: `a(z) ${zp.nev} zone-pair ${zp.szabalyzat} szabályzatában a(z) ${osztaly2} osztály: drop` };
  }
  var BEEPITETT_LISTAK = ["all", "none", "dynamic", "static"];
  function listaTag(r, lista7, interfesz) {
    if (!interfesz) return false;
    if (lista7 === "all" || lista7 === "static") return true;
    if (lista7 === "none" || lista7 === "dynamic") return false;
    const l = (r.ifListak || []).find((x) => x.nev === lista7);
    if (!l) return false;
    return (r.ifListaTagok || []).some((t) => t.lista === lista7 && t.interfesz === interfesz && !t.letiltva);
  }
  function negalt(f, illik) {
    return f.neg ? !illik : illik;
  }
  function cimTartomanyIllik(f, ip) {
    if (!ip) return false;
    const n = ipSzam(ip);
    if (f.ig !== void 0) return n >= f.tol && n <= f.ig;
    const m = f.hossz === 0 ? 0 : 4294967295 << 32 - f.hossz >>> 0;
    return (n & m) >>> 0 === (f.cim & m) >>> 0;
  }
  function cimListaIllik(r, lista7, ip) {
    if (!ip) return false;
    const n = ipSzam(ip);
    return (r.cimListak || []).some((c) => {
      if (c.lista !== lista7 || c.letiltva) return false;
      const m = c.hossz === 0 ? 0 : 4294967295 << 32 - c.hossz >>> 0;
      return (n & m) >>> 0 === (ipSzam(c.cim) & m) >>> 0;
    });
  }
  function portListaIllik(f, port3) {
    if (port3 === null || port3 === void 0) return false;
    return negalt(f, f.tartomanyok.some((t) => port3 >= t.tol && port3 <= t.ig));
  }
  function mtSzabalyIllik(r, sz, ctx) {
    const { cs } = ctx;
    const proto = protokollja(cs);
    if (sz.protokoll && negalt(sz.protokoll, proto !== sz.protokoll.ertek)) return false;
    if (sz.srcCim && !negalt(sz.srcCim, cimTartomanyIllik(sz.srcCim, cs.forrasIp))) return false;
    if (sz.dstCim && !negalt(sz.dstCim, cimTartomanyIllik(sz.dstCim, cs.celIp))) return false;
    if (sz.srcLista && !negalt(sz.srcLista, cimListaIllik(r, sz.srcLista.ertek, cs.forrasIp))) return false;
    if (sz.dstLista && !negalt(sz.dstLista, cimListaIllik(r, sz.dstLista.ertek, cs.celIp))) return false;
    if (sz.srcPort || sz.dstPort) {
      const pp = portjai(cs);
      if (!pp) return false;
      if (sz.srcPort && !portListaIllik(sz.srcPort, pp.forras)) return false;
      if (sz.dstPort && !portListaIllik(sz.dstPort, pp.cel)) return false;
    }
    if (sz.beIf && !negalt(sz.beIf, ctx.be === sz.beIf.ertek)) return false;
    if (sz.kiIf && !negalt(sz.kiIf, ctx.ki === sz.kiIf.ertek)) return false;
    if (sz.beIfLista && !negalt(sz.beIfLista, listaTag(r, sz.beIfLista.ertek, ctx.be))) return false;
    if (sz.kiIfLista && !negalt(sz.kiIfLista, listaTag(r, sz.kiIfLista.ertek, ctx.ki))) return false;
    if (sz.allapot && !negalt(sz.allapot, sz.allapot.ertekek.includes(ctx.allapot))) return false;
    if (sz.icmpOpciok) {
      const ic = icmpSzam(cs);
      if (!ic || ic.tipus !== sz.icmpOpciok.tipus) return false;
      if (sz.icmpOpciok.kod !== null && sz.icmpOpciok.kod !== void 0 && ic.kod !== sz.icmpOpciok.kod) return false;
    }
    return true;
  }
  function mtLancFut(h, r, lanc, ctx, melyseg = 0) {
    if (melyseg > 16) return { dontes: "drop", szabaly: null };
    const szabalyok = (r.mtSzurok || []).filter((s) => s.lanc === lanc && !s.letiltva);
    for (const sz of szabalyok) {
      if (!mtSzabalyIllik(r, sz, ctx)) continue;
      if (!ctx.szaraz) {
        sz.bajt = (sz.bajt || 0) + csomagMeret(ctx.cs);
        sz.csomag = (sz.csomag || 0) + 1;
        if (sz.naplo || sz.muvelet === "log") mtNaplo(h, r, sz, ctx);
      }
      switch (sz.muvelet) {
        case "accept":
        case "drop":
        case "reject":
          return { dontes: sz.muvelet, szabaly: sz };
        case "jump": {
          const al = mtLancFut(h, r, sz.ugrasCel, ctx, melyseg + 1);
          if (al.dontes) return al;
          continue;
        }
        case "return":
          return { dontes: null, szabaly: sz };
        default:
          continue;
      }
    }
    return { dontes: null, szabaly: null };
  }
  function mtNaplo(h, r, sz, ctx) {
    const { cs } = ctx;
    const pp = portjai(cs);
    const proto = protokollja(cs).toUpperCase();
    let reszlet;
    if (pp) reszlet = `proto ${proto}${cs.tcp ? ` (${tcpJelzoNevek(cs.tcp.jelzok)})` : ""}, ${cs.forrasIp}:${pp.forras}->${cs.celIp}:${pp.cel}`;
    else if (cs.protokoll === "icmp") {
      const ic = icmpSzam(cs);
      reszlet = `proto ICMP (type ${ic.tipus}, code ${ic.kod}), ${cs.forrasIp}->${cs.celIp}`;
    } else reszlet = `proto ${proto}, ${cs.forrasIp}->${cs.celIp}`;
    const elo = sz.naploElotag ? `${sz.naploElotag} ` : "";
    const uzenet = `${elo}${sz.lanc}: in:${ctx.be || "(unknown 0)"} out:${ctx.ki || "(unknown 0)"}, connection-state:${ctx.allapot} ${reszlet}, len ${csomagMeret(cs)}`;
    if (!r.mtNaplo) r.mtNaplo = [];
    r.mtNaplo.push({ ido: most5(h), temak: "firewall,info", uzenet });
    if (r.mtNaplo.length > 200) r.mtNaplo.shift();
  }
  function tcpJelzoNevek(j) {
    const n = { S: "SYN", A: "ACK", F: "FIN", R: "RST", P: "PSH" };
    return [...j || ""].map((c) => n[c]).filter(Boolean).join(",");
  }
  var ELUTASITAS = {
    "icmp-network-unreachable": 0,
    "icmp-host-unreachable": 1,
    "icmp-protocol-unreachable": 2,
    "icmp-port-unreachable": 3,
    "icmp-net-prohibited": 9,
    "icmp-host-prohibited": 10,
    "icmp-admin-prohibited": 13,
    "tcp-reset": "rst"
  };
  function mtSzur2(h, r, lanc, cs, be, ki, { szaraz = false } = {}) {
    const allapot3 = szaraz ? "new" : ctAllapot(h, r, cs);
    const ctx = { cs, be: be || null, ki: ki || null, allapot: allapot3, szaraz };
    const e = mtLancFut(h, r, lanc, ctx);
    if (!e.dontes || e.dontes === "accept") {
      if (!szaraz) ctRogzit(h, r, cs, { gyarto: "mikrotik" });
      return { engedi: true, allapot: allapot3, szabaly: e.szabaly };
    }
    const leiras = e.szabaly && e.szabaly.komment ? `„${e.szabaly.komment}”` : `a(z) ${e.szabaly ? e.szabaly.lanc : lanc} lánc egyik szabálya`;
    if (e.dontes === "drop") return { engedi: false, ok: `${leiras}: drop (csendben eldobja)`, allapot: allapot3, szabaly: e.szabaly };
    const mit = e.szabaly.elutasitas || "icmp-network-unreachable";
    const kod = ELUTASITAS[mit];
    if (kod === "rst" && protokollja(cs) === "tcp") return { engedi: false, ok: `${leiras}: reject (tcp-reset)`, rst: true, allapot: allapot3, szabaly: e.szabaly };
    return { engedi: false, ok: `${leiras}: reject (${mit})`, icmpKod: kod === "rst" ? 0 : kod, allapot: allapot3, szabaly: e.szabaly };
  }

  // src/mag/router.js
  var CSOPORT4 = ["224.0.0.9", "224.0.0.5", "224.0.0.6", "224.0.0.10"];
  var ROUTER_TTL = 255;
  var ELERHETETLEN_KORLAT = 500;
  var ROUTER_PING_VARAKOZAS = 2e3;
  var belso5 = /* @__PURE__ */ new WeakMap();
  function allapot(r) {
    let a = belso5.get(r);
    if (!a) belso5.set(r, a = { varok: /* @__PURE__ */ new Map(), sorszam: 1, utolsoElerhetetlen: -Infinity, ndSor: /* @__PURE__ */ new Map(), arpSor: /* @__PURE__ */ new Map() });
    return a;
  }
  function csoportMac(mac) {
    return mac.startsWith("01005e") || mac.startsWith("3333");
  }
  function port(r, nev) {
    return l3Portok(r).find((p) => p.nev === nev);
  }
  function keretKuld(h, r, p, celMac, tipus2, adat) {
    h.kuld(r, p, { azon: ujKeretAzon(), forrasMac: p.mac, celMac, tipus: tipus2, adat });
  }
  function sajat4(r, ip) {
    return l3Portok(r).some((p) => p.ip === ip && portFent(p));
  }
  function sajat6(r, cel, bePort) {
    const c = ipv6Elemez(cel);
    if (!c) return false;
    if (linkLocalE(c)) {
      const ll = bePort && portLinkLocal(bePort);
      return !!ll && ipv6Szoveg(ll) === cel;
    }
    return l3Portok(r).some((p) => portFent(p) && p.ipv6.some((x) => x.cim === cel));
  }
  function portForras6(p) {
    if (p.ipv6.length) return p.ipv6[0].cim;
    const ll = portLinkLocal(p);
    return ll ? ipv6Szoveg(ll) : null;
  }
  function arpKerdez(h, r, p, celIp) {
    keretKuld(h, r, p, SZORAS, "arp", { muvelet: "keres", kuldoMac: p.mac, kuldoIp: p.ip, celMac: "000000000000", celIp });
  }
  function ndKerdez(h, r, p, cel) {
    const c = ipv6Elemez(cel);
    const sn = solicitedNode(c);
    const forras = ipv6Szoveg(portLinkLocal(p));
    keretKuld(h, r, p, ipv6CsoportMac(sn), "ipv6", {
      forras,
      cel: ipv6Szoveg(sn),
      hop: 255,
      protokoll: "icmpv6",
      icmp: { tipus: "ns", cel },
      keses: 0
    });
  }
  function kuld4Porton(h, r, p, kovetkezo, csomag) {
    const b = r.arpTabla[kovetkezo];
    if (b && b.port === p.nev) {
      keretKuld(h, r, p, b.mac, "ipv4", csomag);
      return true;
    }
    if (r.gyarto === "mikrotik") {
      const a = allapot(r);
      const kulcs5 = `${p.nev}|${kovetkezo}`;
      let sor2 = a.arpSor.get(kulcs5);
      if (sor2) {
        if (sor2.csomagok.length >= 3) return false;
        sor2.csomagok.push(csomag);
        return true;
      }
      sor2 = { csomagok: [csomag], idozito: null };
      a.arpSor.set(kulcs5, sor2);
      sor2.idozito = h.ora.utemez(ND_VARAKOZAS, () => a.arpSor.delete(kulcs5));
      arpKerdez(h, r, p, kovetkezo);
      return true;
    }
    arpKerdez(h, r, p, kovetkezo);
    return false;
  }
  var ND_VARAKOZAS = 3e3;
  function kuld6Porton(h, r, p, kovetkezo, csomag) {
    const b = r.ndTabla[kovetkezo];
    if (b && b.port === p.nev) {
      keretKuld(h, r, p, b.mac, "ipv6", csomag);
      return true;
    }
    const a = allapot(r);
    const kulcs5 = `${p.nev}|${kovetkezo}`;
    let sor2 = a.ndSor.get(kulcs5);
    if (sor2) {
      if (sor2.csomagok.length >= 3) return false;
      sor2.csomagok.push(csomag);
      return true;
    }
    sor2 = { csomagok: [csomag], idozito: null };
    a.ndSor.set(kulcs5, sor2);
    sor2.idozito = h.ora.utemez(ND_VARAKOZAS, () => a.ndSor.delete(kulcs5));
    ndKerdez(h, r, p, kovetkezo);
    return true;
  }
  function ndTanul(h, r, p, cim2, mac) {
    r.ndTabla[cim2] = { mac, port: p.nev, ido: h.ora.ido };
    const a = allapot(r);
    const kulcs5 = `${p.nev}|${cim2}`;
    const sor2 = a.ndSor.get(kulcs5);
    if (!sor2) return;
    a.ndSor.delete(kulcs5);
    h.ora.lemond(sor2.idozito);
    for (const cs of sor2.csomagok) keretKuld(h, r, p, mac, "ipv6", cs);
  }
  function routerKuld4(h, r, celIp, adat, { forrasIp, ttl = ROUTER_TTL, szuretlen = false } = {}) {
    const ut = keres4(r, ipSzam(celIp));
    if (!ut || ut.port === NULL0) return false;
    const p = port(r, ut.port);
    const csomag = { forrasIp: forrasIp || p.ip, celIp, ttl, keses: 0, ...adat };
    if (!szuretlen && !szuroKi(h, r, p, csomag)) return false;
    return kuld4Porton(h, r, p, ipSzoveg(ut.kovetkezo), csomag);
  }
  function routerKuld6(h, r, cel, adat, { forras, hop = 64 } = {}) {
    const c = ipv6Elemez(cel);
    const ut = keres6(r, c);
    if (!ut || ut.port === NULL0) return false;
    const p = port(r, ut.port);
    const src = forras || (linkLocalE(c) ? ipv6Szoveg(portLinkLocal(p)) : portForras6(p));
    return kuld6Porton(h, r, p, ipv6Szoveg(ut.kovetkezo), { forras: src, cel, hop, keses: 0, ...adat });
  }
  function hibaUzenet(csomag) {
    return csomag.icmp && (csomag.icmp.tipus === "ido-lejart" || csomag.icmp.tipus === "elerhetetlen");
  }
  function eredetiFejlec(csomag) {
    const pp = portjai(csomag);
    return {
      sorszam: csomag.icmp && csomag.icmp.sorszam,
      forrasIp: csomag.forrasIp,
      celIp: csomag.celIp,
      protokoll: csomag.protokoll,
      forrasPort: pp ? pp.forras : void 0,
      celPort: pp ? pp.cel : void 0
    };
  }
  function icmpHiba4(h, r, bePort, csomag, tipus2, kod = 0, forrasIp = null) {
    if (hibaUzenet(csomag) || !bePort.ip) return;
    if (tipus2 === "elerhetetlen") {
      const a = allapot(r);
      if (h.ora.ido - a.utolsoElerhetetlen < ELERHETETLEN_KORLAT) return;
      a.utolsoElerhetetlen = h.ora.ido;
    }
    const icmp = { tipus: tipus2, eredeti: eredetiFejlec(csomag) };
    if (kod) icmp.kod = kod;
    routerKuld4(h, r, csomag.forrasIp, { protokoll: "icmp", icmp, keses: csomag.keses || 0 }, { forrasIp: forrasIp || bePort.ip });
  }
  function icmpHiba6(h, r, bePort, csomag, tipus2) {
    if (hibaUzenet(csomag)) return;
    if (tipus2 === "elerhetetlen") {
      const a = allapot(r);
      if (h.ora.ido - a.utolsoElerhetetlen < ELERHETETLEN_KORLAT) return;
      a.utolsoElerhetetlen = h.ora.ido;
    }
    const eredeti = { sorszam: csomag.icmp && csomag.icmp.sorszam, forras: csomag.forras, cel: csomag.cel };
    routerKuld6(
      h,
      r,
      csomag.forras,
      { protokoll: "icmpv6", icmp: { tipus: tipus2, eredeti }, keses: csomag.keses || 0 },
      { forras: portForras6(bePort) }
    );
  }
  function routerFogad(h, r, p, keret2) {
    if (keret2.vlan !== void 0) {
      return h.eldob(r, p, keret2, "A router ezen a porton nem ismeri a 802.1Q-címkés keretet (nincs alinterfész).");
    }
    if (keret2.celMac !== p.mac && keret2.celMac !== SZORAS && !csoportMac(keret2.celMac)) return;
    if (!portFent(p)) return;
    h.esemeny({ tipus: "fogadva", eszkoz: r, port: p, keret: keret2 });
    if (keret2.tipus === "arp") return arpFogad(h, r, p, keret2.adat);
    if (keret2.tipus === "ipv4") return ipv4Fogad(h, r, p, keret2.adat, keret2);
    if (keret2.tipus === "ipv6") return ipv6Fogad(h, r, p, keret2);
    return void 0;
  }
  function arpFogad(h, r, p, arp) {
    if (!p.ip || arp.celIp !== p.ip || arp.kuldoIp === "0.0.0.0") return;
    r.arpTabla[arp.kuldoIp] = { mac: arp.kuldoMac, port: p.nev, ido: h.ora.ido };
    const sor2 = allapot(r).arpSor.get(`${p.nev}|${arp.kuldoIp}`);
    if (sor2) {
      allapot(r).arpSor.delete(`${p.nev}|${arp.kuldoIp}`);
      h.ora.lemond(sor2.idozito);
      for (const cs of sor2.csomagok) keretKuld(h, r, p, arp.kuldoMac, "ipv4", cs);
    }
    if (arp.muvelet === "keres") {
      keretKuld(h, r, p, arp.kuldoMac, "arp", { muvelet: "valasz", kuldoMac: p.mac, kuldoIp: p.ip, celMac: arp.kuldoMac, celIp: arp.kuldoIp });
    }
  }
  function ipv4Fogad(h, r, p, cs, keret2) {
    if (!p.ip) return;
    if (!szuroBe(h, r, p, cs)) return;
    if (cs.celIp === "255.255.255.255" || CSOPORT4.includes(cs.celIp) || sajat4(r, cs.celIp)) {
      if (!szuroHelyi(h, r, p, cs)) return;
      return helyi4(h, r, p, cs, keret2);
    }
    if (cs.protokoll === "ospf" || cs.protokoll === "eigrp") return;
    if (!tovabbitE(r)) return h.eldob(r, p, { tipus: "ipv4", adat: cs }, `${r.hostname}: az „ip routing” nincs bekapcsolva, ezért a switch nem továbbítja a csomagot a(z) ${cs.celIp} felé.`);
    const ttl = cs.ttl - 1;
    if (ttl <= 0) return icmpHiba4(h, r, p, cs, "ido-lejart");
    const ut = keres4(r, ipSzam(cs.celIp));
    if (!ut) {
      h.eldob(r, p, { tipus: "ipv4", adat: cs }, `${r.hostname}: nincs útvonal ide: ${cs.celIp} – a router eldobta a csomagot.`);
      return icmpHiba4(h, r, p, cs, "elerhetetlen");
    }
    if (ut.port === NULL0) {
      h.eldob(r, p, { tipus: "ipv4", adat: cs }, `${r.hostname}: a(z) ${cs.celIp} címre csak az összevont (auto-summary) útvonal illik, az pedig a Null0 interfészre megy – a router eldobta a csomagot.`);
      return icmpHiba4(h, r, p, cs, "elerhetetlen");
    }
    const ki = port(r, ut.port);
    const kov = ipSzoveg(ut.kovetkezo);
    if (!szuroAt(h, r, p, ki, cs)) return;
    if (!kuld4Porton(h, r, ki, kov, { ...cs, ttl })) {
      h.eldob(r, ki, { tipus: "ipv4", adat: cs }, `${r.hostname} még nem ismeri ${kov} MAC-címét: ARP-kérdést küldött, ezt a csomagot pedig eldobta.`);
    }
  }
  function helyi4(h, r, p, cs, keret2) {
    if (cs.protokoll === "icmp") {
      const t = cs.icmp.tipus;
      if (t === "echo-keres") {
        routerKuld4(
          h,
          r,
          cs.forrasIp,
          { protokoll: "icmp", icmp: { tipus: "echo-valasz", sorszam: cs.icmp.sorszam }, keses: cs.keses || 0 },
          { forrasIp: cs.celIp }
        );
        return;
      }
      const sorszam = t === "echo-valasz" ? cs.icmp.sorszam : cs.icmp.eredeti && cs.icmp.eredeti.sorszam;
      const v = allapot(r).varok.get(sorszam);
      if (v) v({ tipus: t, kitol: cs.forrasIp, ttl: cs.ttl, keses: cs.keses || 0 });
      return;
    }
    if (cs.protokoll === "udp" && cs.udp.port === 520) ripFogad4(h, r, p, cs);
    else if (cs.protokoll === "udp" && sajat4(r, cs.celIp)) icmpHiba4(h, r, p, cs, "elerhetetlen", 3, cs.celIp);
    if (cs.protokoll === "tcp" && sajat4(r, cs.celIp)) routerTcp(h, r, p, cs);
    if (cs.protokoll === "ospf") ospfFogad(h, r, p, cs, 4, keret2.forrasMac);
    if (cs.protokoll === "eigrp") eigrpFogad(h, r, p, cs, 4, keret2.forrasMac);
    if (cs.protokoll === "bgp" && sajat4(r, cs.celIp)) bgpFogad(h, r, p, cs);
  }
  function ipv6Fogad(h, r, p, keret2) {
    const cs = keret2.adat;
    if (!ipv6Engedelyezve(p)) return;
    if (cs.protokoll === "icmpv6" && cs.icmp.tipus === "ns") {
      if (!sajat6(r, cs.icmp.cel, p)) return;
      ndTanul(h, r, p, cs.forras, keret2.forrasMac);
      keretKuld(h, r, p, keret2.forrasMac, "ipv6", {
        forras: cs.icmp.cel,
        cel: cs.forras,
        hop: 255,
        protokoll: "icmpv6",
        icmp: { tipus: "na", cel: cs.icmp.cel },
        keses: 0
      });
      return;
    }
    if (cs.protokoll === "icmpv6" && cs.icmp.tipus === "na") {
      ndTanul(h, r, p, cs.icmp.cel, keret2.forrasMac);
      return;
    }
    const c = ipv6Elemez(cs.cel);
    if (csoportcimE(c) || sajat6(r, cs.cel, p)) return helyi6(h, r, p, cs, keret2);
    if (!r.ipv6Routing) return;
    const hop = cs.hop - 1;
    if (hop <= 0) return icmpHiba6(h, r, p, cs, "ido-lejart");
    const ut = keres6(r, c);
    if (!ut) {
      h.eldob(r, p, { tipus: "ipv6", adat: cs }, `${r.hostname}: nincs útvonal ide: ${cs.cel} – a router eldobta a csomagot.`);
      return icmpHiba6(h, r, p, cs, "elerhetetlen");
    }
    if (ut.port === NULL0) {
      h.eldob(r, p, { tipus: "ipv6", adat: cs }, `${r.hostname}: a(z) ${cs.cel} címre csak összevont útvonal illik (Null0) – a router eldobta a csomagot.`);
      return icmpHiba6(h, r, p, cs, "elerhetetlen");
    }
    const ki = port(r, ut.port);
    const kov = ipv6Szoveg(ut.kovetkezo);
    if (!kuld6Porton(h, r, ki, kov, { ...cs, hop })) {
      h.eldob(r, ki, { tipus: "ipv6", adat: cs }, `${r.hostname} még nem ismeri ${kov} MAC-címét, és már túl sok csomag vár rá – ezt eldobta.`);
    }
  }
  function helyi6(h, r, p, cs, keret2) {
    if (cs.forras && linkLocalE(ipv6Elemez(cs.forras))) ndTanul(h, r, p, cs.forras, keret2.forrasMac);
    if (cs.protokoll === "icmpv6") {
      const t = cs.icmp.tipus;
      if (t === "echo-keres") {
        routerKuld6(
          h,
          r,
          cs.forras,
          { protokoll: "icmpv6", icmp: { tipus: "echo-valasz", sorszam: cs.icmp.sorszam }, keses: cs.keses || 0 },
          { forras: cs.cel }
        );
        return;
      }
      const sorszam = t === "echo-valasz" ? cs.icmp.sorszam : cs.icmp.eredeti && cs.icmp.eredeti.sorszam;
      const v = allapot(r).varok.get(sorszam);
      if (v) v({ tipus: t, kitol: cs.forras, ttl: cs.hop, keses: cs.keses || 0 });
      return;
    }
    if (cs.protokoll === "udp" && cs.udp.port === 521) ripFogad6(h, r, p, cs);
    if (cs.protokoll === "ospf") ospfFogad(h, r, p, cs, 6, keret2.forrasMac);
    if (cs.protokoll === "eigrp") eigrpFogad(h, r, p, cs, 6, keret2.forrasMac);
  }
  function csomagLeiras(cs) {
    const pp = portjai(cs);
    const proto = protokollja(cs).toUpperCase();
    if (pp) return `${proto} ${cs.forrasIp}:${pp.forras} → ${cs.celIp}:${pp.cel}`;
    if (cs.protokoll === "icmp") {
      const nev = { "echo-keres": "echo", "echo-valasz": "echo-reply", elerhetetlen: "unreachable", "ido-lejart": "time-exceeded" }[cs.icmp.tipus];
      return `ICMP ${nev || cs.icmp.tipus} ${cs.forrasIp} → ${cs.celIp}`;
    }
    return `${proto} ${cs.forrasIp} → ${cs.celIp}`;
  }
  function aclNaplo(h, r, nev, d, cs) {
    const a = allapot(r);
    if (!a.aclNaplo) a.aclNaplo = /* @__PURE__ */ new Map();
    const pp = portjai(cs);
    const kulcs5 = `${nev}|${d.ace ? d.ace.sorszam : "x"}|${cs.forrasIp}|${cs.celIp}|${protokollja(cs)}|${pp ? pp.cel : ""}`;
    const utolso = a.aclNaplo.get(kulcs5);
    if (utolso !== void 0 && h.ora.ido - utolso < 3e5) return;
    a.aclNaplo.set(kulcs5, h.ora.ido);
    const mit = d.engedi ? "permitted" : "denied";
    const proto = protokollja(cs);
    if (pp) {
      h.naplo(r, `%SEC-6-IPACCESSLOGP: list ${nev} ${mit} ${proto} ${cs.forrasIp}(${pp.forras}) -> ${cs.celIp}(${pp.cel}), 1 packet`);
    } else if (proto === "icmp") {
      const ic = icmpSzam(cs);
      h.naplo(r, `%SEC-6-IPACCESSLOGDP: list ${nev} ${mit} icmp ${cs.forrasIp} -> ${cs.celIp} (${ic.tipus}/${ic.kod}), 1 packet`);
    } else {
      h.naplo(r, `%SEC-6-IPACCESSLOGNP: list ${nev} ${mit} ${proto} ${cs.forrasIp} -> ${cs.celIp}, 1 packet`);
    }
  }
  function aclAlkalmaz(h, r, p, nev, irany, cs, valaszPort = p) {
    const d = aclDont(r, nev, cs);
    if (d.ace && d.ace.log) aclNaplo(h, r, nev, d, cs);
    if (d.engedi) return true;
    const sor2 = d.ace ? `a(z) ${d.ace.sorszam}. sora (${d.ace.muvelet === "deny" ? "deny" : d.ace.muvelet})` : "a lista végén álló rejtett tiltás (deny any)";
    h.eldob(r, p, { tipus: "ipv4", adat: cs }, `${r.hostname}: a(z) ${p.nev} interfész ${irany === "in" ? "bejövő" : "kimenő"} „${nev}” ACL-jének ${sor2} eldobta a csomagot (${csomagLeiras(cs)}).`);
    if (valaszPort && valaszPort.ip) icmpHiba4(h, r, valaszPort, cs, "elerhetetlen", 13);
    return false;
  }
  function szuroBe(h, r, p, cs) {
    if (r.gyarto === "mikrotik" || !p.aclBe) return true;
    return aclAlkalmaz(h, r, p, p.aclBe, "in", cs);
  }
  function zbfAlkalmaz(h, r, beP, kiP, cs, hol) {
    if (!r.zbf) return true;
    const d = zbfDont(h, r, beP, kiP, cs);
    if (d.engedi) {
      if (d.inspect) ctRogzit(h, r, cs, { gyarto: "cisco", zbf: { zp: d.zp, osztaly: d.osztaly, szabalyzat: d.szabalyzat } });
      else if (d.ismert) ctRogzit(h, r, cs, { gyarto: "cisco", letrehoz: false });
      return true;
    }
    if (d.log || d.nincsPar) {
      const pp = portjai(cs) || { forras: 0, cel: 0 };
      const proto = protokollja(cs);
      const zp = d.zp || `${d.zi}-${d.zo}`;
      if (d.log) {
        h.naplo(r, `%FW-6-DROP_PKT: Dropping ${proto} session ${cs.forrasIp}:${pp.forras} ${cs.celIp}:${pp.cel} on zone-pair ${zp} class ${d.osztaly} with ip ident 0`);
      }
    }
    h.eldob(r, beP || kiP, { tipus: "ipv4", adat: cs }, `${r.hostname} (ZBF, ${hol}): ${d.ok} – a csomag (${csomagLeiras(cs)}) csendben eldobva.`);
    return false;
  }
  function szuroHelyi(h, r, p, cs) {
    if (r.gyarto === "mikrotik") return mtAlkalmaz(h, r, "input", p, null, cs);
    return zbfAlkalmaz(h, r, p, null, cs, "a routernek szól");
  }
  function szuroAt(h, r, be, ki, cs) {
    if (r.gyarto === "mikrotik") return mtAlkalmaz(h, r, "forward", be, ki, cs);
    if (!zbfAlkalmaz(h, r, be, ki, cs, `${be.nev} → ${ki.nev}`)) return false;
    if (ki.aclKi && !aclAlkalmaz(h, r, ki, ki.aclKi, "out", cs, be)) return false;
    return true;
  }
  function szuroKi(h, r, ki, cs) {
    if (r.gyarto === "mikrotik") return mtAlkalmaz(h, r, "output", null, ki, cs);
    return zbfAlkalmaz(h, r, null, ki, cs, "a router küldi");
  }
  function mtAlkalmaz(h, r, lanc, be, ki, cs) {
    const d = mtSzur2(h, r, lanc, cs, be && be.nev, ki && ki.nev);
    if (d.engedi) return true;
    h.eldob(r, be || ki, { tipus: "ipv4", adat: cs }, `${r.hostname}: a tűzfal ${lanc} láncában ${d.ok} (${csomagLeiras(cs)}, connection-state=${d.allapot}).`);
    if (lanc !== "output" && be) {
      if (d.rst) {
        const pp = portjai(cs);
        routerKuld4(
          h,
          r,
          cs.forrasIp,
          { protokoll: "tcp", tcp: { forrasPort: pp.cel, celPort: pp.forras, jelzok: "RA" } },
          { forrasIp: cs.celIp, szuretlen: true }
        );
      } else if (d.icmpKod !== void 0) {
        icmpHiba4(h, r, be, cs, "elerhetetlen", d.icmpKod);
      }
    }
    return false;
  }
  function szuroProba(h, r, { forrasIp, celIp, protokoll, port: celPort }) {
    const cs = { forrasIp, celIp, ttl: 64, protokoll };
    if (protokoll === "tcp") cs.tcp = { forrasPort: 49999, celPort, jelzok: "S" };
    else if (protokoll === "udp") cs.udp = { port: celPort, forrasPort: 49999 };
    else cs.icmp = { tipus: "echo-keres", sorszam: 0 };
    const beUt = keres4(r, ipSzam(forrasIp));
    const be = beUt && beUt.port !== NULL0 ? port(r, beUt.port) : null;
    const helyi = sajat4(r, celIp);
    const kiUt = helyi ? null : keres4(r, ipSzam(celIp));
    const ki = kiUt && kiUt.port !== NULL0 ? port(r, kiUt.port) : null;
    if (!be) return { engedi: false, ok: `${r.hostname} nem tudja, melyik interfészén érkezne a(z) ${forrasIp} csomagja (nincs útvonal)` };
    if (!helyi && !ki) return { engedi: false, ok: `${r.hostname}-nek nincs útvonala ide: ${celIp}` };
    if (r.gyarto === "mikrotik") {
      const d = mtSzur2(h, r, helyi ? "input" : "forward", cs, be.nev, ki && ki.nev, { szaraz: true });
      if (!d.engedi) return { engedi: false, szabaly: d.szabaly, ok: `a(z) ${helyi ? "input" : "forward"} lánc ${d.szabaly && d.szabaly.komment ? `„${d.szabaly.komment}” szabálya` : "egyik szabálya"} tiltja` };
      if (helyi && protokoll === "tcp" && !routerFigyel(r, celPort, forrasIp)) return { engedi: false, ok: `a router ${celPort}-es szolgáltatása nem engedi be (/ip service)` };
      return { engedi: true, szabaly: d.szabaly, ok: d.szabaly ? `a(z) ${d.szabaly.lanc} lánc ${d.szabaly.komment ? `„${d.szabaly.komment}” szabálya` : "egyik szabálya"} engedi` : "egyik szabály sem tiltja" };
    }
    if (be.aclBe) {
      const d = aclDont(r, be.aclBe, cs, { szamol: false });
      if (!d.engedi) return { engedi: false, ok: `a(z) ${be.nev} bejövő ${be.aclBe} ACL-je tiltja${d.ace ? ` (${d.ace.sorszam}. sor)` : " (rejtett deny)"}` };
    }
    const z = zbfDont(h, r, be, ki, cs, { szamol: false });
    if (!z.engedi) return { engedi: false, ok: `a ZBF tiltja: ${z.ok}` };
    if (ki && ki.aclKi) {
      const d = aclDont(r, ki.aclKi, cs, { szamol: false });
      if (!d.engedi) return { engedi: false, ok: `a(z) ${ki.nev} kimenő ${ki.aclKi} ACL-je tiltja${d.ace ? ` (${d.ace.sorszam}. sor)` : " (rejtett deny)"}` };
    }
    if (helyi && protokoll === "tcp" && !routerFigyel(r, celPort, forrasIp)) {
      return { engedi: false, ok: r.vty && r.vty.accessClass ? `a VTY-vonalak access-class ${r.vty.accessClass} szabálya nem engedi be` : `a router nem figyel a ${celPort}-es porton` };
    }
    return { engedi: true, ok: z.zp ? `a(z) ${z.zp} zónapár engedi (${z.osztaly}: ${z.muvelet})` : "átmegy" };
  }
  var MT_SZOLGALTATASOK = { ftp: 21, ssh: 22, telnet: 23, www: 80, winbox: 8291, api: 8728, "api-ssl": 8729 };
  function routerFigyel(r, port3, forrasIp) {
    if (r.gyarto === "mikrotik") {
      const sz = (r.mtSzolgaltatasok || []).find((x) => x.port === port3);
      if (!sz || sz.letiltva) return false;
      if (!sz.cimek) return true;
      const n = ipSzam(forrasIp);
      return sz.cimek.split(",").some((c) => {
        const [cim2, h] = c.split("/");
        const hossz = h === void 0 ? 32 : Number(h);
        const m = hossz === 0 ? 0 : 4294967295 << 32 - hossz >>> 0;
        return (n & m) >>> 0 === (ipSzam(cim2) & m) >>> 0;
      });
    }
    const v = r.vty || { transport: "all", accessClass: "" };
    const proto = port3 === 23 ? "telnet" : port3 === 22 ? "ssh" : null;
    if (!proto) return false;
    if (v.transport === "none" || v.transport !== "all" && !v.transport.split(" ").includes(proto)) return false;
    if (v.accessClass) {
      const d = aclDont(r, v.accessClass, { forrasIp, celIp: "0.0.0.0", protokoll: "tcp", tcp: { forrasPort: 0, celPort: port3, jelzok: "S" } });
      if (!d.engedi) return false;
    }
    return true;
  }
  function routerTcp(h, r, p, cs) {
    const t = cs.tcp;
    const j = t.jelzok || "";
    const valasz = (jelzok3) => routerKuld4(
      h,
      r,
      cs.forrasIp,
      { protokoll: "tcp", tcp: { forrasPort: t.celPort, celPort: t.forrasPort, jelzok: jelzok3 } },
      { forrasIp: cs.celIp }
    );
    if (j.includes("R")) return;
    if (j === "S") {
      if (routerFigyel(r, t.celPort, cs.forrasIp)) valasz("SA");
      else {
        if (r.gyarto !== "mikrotik" && r.vty && r.vty.accessClass && (t.celPort === 22 || t.celPort === 23)) {
          h.eldob(r, p, { tipus: "ipv4", adat: cs }, `${r.hostname}: a VTY-vonalak „access-class ${r.vty.accessClass} in” szabálya nem engedi be a(z) ${cs.forrasIp} gépet – a router bontja a kapcsolatot (RST).`);
        }
        valasz("RA");
      }
      return;
    }
    if (j.includes("F")) valasz("FA");
  }
  function routerPing(h, r, cel, cb, { ttl, varakozas = ROUTER_PING_VARAKOZAS, forras = null } = {}) {
    const a = allapot(r);
    const v6 = cel.includes(":");
    const celNormal = v6 ? ipv6Normal(cel) : cel;
    if (v6 ? sajat6(r, celNormal, null) : sajat4(r, celNormal)) {
      return h.ora.utemez(1, () => cb({ fajta: "valasz", kitol: celNormal, keses: 0 }));
    }
    const sorszam = a.sorszam++;
    let kesz = false;
    const vege = (e) => {
      if (kesz) return;
      kesz = true;
      a.varok.delete(sorszam);
      h.ora.lemond(idozito);
      cb(e);
    };
    const idozito = h.ora.utemez(varakozas, () => vege({ fajta: "idotullepes" }));
    a.varok.set(sorszam, (v) => {
      if (v.tipus === "echo-valasz") vege({ fajta: "valasz", kitol: v.kitol, keses: v.keses, ttl: v.ttl });
      else if (v.tipus === "ido-lejart") vege({ fajta: "ido-lejart", kitol: v.kitol, keses: v.keses });
      else vege({ fajta: "elerhetetlen", kitol: v.kitol, keses: v.keses });
    });
    if (v6) {
      routerKuld6(h, r, celNormal, { protokoll: "icmpv6", icmp: { tipus: "echo-keres", sorszam } }, { hop: ttl || 64, forras: forras || void 0 });
    } else {
      routerKuld4(h, r, celNormal, { protokoll: "icmp", icmp: { tipus: "echo-keres", sorszam } }, { ttl: ttl || ROUTER_TTL, forrasIp: forras || void 0 });
    }
    return idozito;
  }
  function szomszedTorol(r, portNev2) {
    for (const t of [r.arpTabla, r.ndTabla]) {
      for (const k of Object.keys(t)) if (t[k].port === portNev2) delete t[k];
    }
  }
  function portHalozataban(p, ip) {
    if (!p.ip) return false;
    const hl = prefixHossz(p.maszk);
    return halozatSzam(ipSzam(p.ip), hl) === halozatSzam(ipSzam(ip), hl);
  }

  // src/mag/kapcsolas.js
  var MAC_ELETKOR = 3e5;
  function uzemmod(sw, port3) {
    if (sw.gyarto === "mikrotik") return hidUzemmod(sw, port3);
    if (port3.mod === "trunk") return "trunk";
    if (port3.mod === "access") return "access";
    if (!port3.fent || !sw.halozat) return "access";
    const tul = sw.halozat.szomszed(sw, port3);
    if (!tul || tul.eszkoz.tipus !== "switch" || tul.eszkoz.gyarto === "mikrotik") return "access";
    const m = tul.port.mod;
    const t1 = sw.vtpTartomany;
    const t2 = tul.eszkoz.vtpTartomany;
    if (t1 && t2 && t1 !== t2 && m !== "trunk") return "access";
    if (port3.mod === "dinamikus-auto") return m === "trunk" || m === "dinamikus-kezdemenyezo" ? "trunk" : "access";
    if (port3.mod === "dinamikus-kezdemenyezo") return m === "access" ? "access" : "trunk";
    return "access";
  }
  function vlanAktiv(sw, vlan) {
    const v = sw.vlanok[vlan];
    return !!v && v.tamogatott !== false;
  }
  function portTagja(sw, port3, vlan) {
    if (port3.routed) return false;
    if (uzemmod(sw, port3) === "trunk") return vlanAktiv(sw, vlan);
    return port3.accessVlan === vlan;
  }
  function macTabla(sw) {
    const ido2 = sw.halozat ? sw.halozat.ora.ido : 0;
    sw.macTabla = (sw.macTabla || []).filter((b) => ido2 - b.ido < MAC_ELETKOR);
    return sw.macTabla;
  }
  function macTorolPort(sw, portNev2) {
    sw.macTabla = (sw.macTabla || []).filter((b) => b.port !== portNev2);
  }
  function macTanul(sw, vlan, mac, portNev2, ido2) {
    const t = macTabla(sw);
    const b = t.find((x) => x.vlan === vlan && x.mac === mac);
    if (b) {
      b.port = portNev2;
      b.ido = ido2;
    } else {
      t.push({ vlan, mac, port: portNev2, ido: ido2 });
    }
  }
  function kapcsoloFogad(h, sw, port3, keret2) {
    if (keret2.tipus === "vtp") return vtpFogad(h, sw, port3, keret2);
    if (keret2.tipus === "stp") return stpFogad(h, sw, port3, keret2);
    if (stpHurok(sw, keret2)) return h.eldob(sw, port3, keret2, `Hurok: ugyanaz a keret már többször áthaladt a(z) ${sw.hostname} switchen (szórási vihar) – a szimulátor megszakította.`);
    let vlan;
    if (uzemmod(sw, port3) === "trunk") {
      vlan = keret2.vlan !== void 0 ? keret2.vlan : port3.nativVlan;
    } else {
      if (keret2.vlan !== void 0) return h.eldob(sw, port3, keret2, "Címkés (802.1Q) keret érkezett egy access portra.");
      vlan = port3.accessVlan;
    }
    if (!vlanAktiv(sw, vlan)) {
      return h.eldob(sw, port3, keret2, `${nevelo(vlan) === "az" ? "Az" : "A"} ${esRag(vlan)} VLAN nem létezik ezen a switchen (${sw.hostname}), ezért a keretet eldobta.`);
    }
    const stpAll = stpAllapot(sw, port3, vlan);
    if (stpAll !== "fwd") {
      if (stpAll === "lrn" && keret2.forrasMac !== SZORAS) macTanul(sw, vlan, keret2.forrasMac, port3.nev, h.ora.ido);
      return h.eldob(sw, port3, keret2, `A(z) ${port3.rovid} port STP-állapota most ${stpAll === "lrn" ? "learning (csak a MAC-címeket tanulja)" : "blokkolt"}, ezért nem továbbít adatkeretet.`);
    }
    if (keret2.forrasMac !== SZORAS) macTanul(sw, vlan, keret2.forrasMac, port3.nev, h.ora.ido);
    const svi = sw.l3 ? sviKeres(sw, vlan) : null;
    if (svi && portFent(svi)) {
      routerFogad(h, sw, svi, { ...keret2, vlan: void 0 });
      if (keret2.celMac === svi.mac) return;
    }
    let kimenok;
    const ismert = keret2.celMac !== SZORAS && macTabla(sw).find((b) => b.vlan === vlan && b.mac === keret2.celMac);
    if (ismert) {
      if (ismert.port === port3.nev) return;
      kimenok = sw.portok.filter((p) => p.nev === ismert.port);
    } else {
      kimenok = sw.portok.filter((p) => p !== port3 && !p.csatornaBe);
    }
    for (const p of kimenok) {
      if (!p.fent || !portTagja(sw, p, vlan) || stpAllapot(sw, p, vlan) !== "fwd") continue;
      const trunk = uzemmod(sw, p) === "trunk";
      const cimke = trunk && vlan !== p.nativVlan ? vlan : void 0;
      h.kuld(sw, p, { ...keret2, vlan: cimke });
    }
  }
  function sviKuld(h, sw, svi, keret2) {
    if (!h || !portFent(svi)) return;
    const vlan = svi.vlan;
    const ismert = keret2.celMac !== SZORAS && macTabla(sw).find((b) => b.vlan === vlan && b.mac === keret2.celMac);
    const kimenok = ismert ? sw.portok.filter((p) => p.nev === ismert.port) : sw.portok.filter((p) => !p.csatornaBe);
    for (const p of kimenok) {
      if (!p.fent || !portTagja(sw, p, vlan) || stpAllapot(sw, p, vlan) !== "fwd") continue;
      const trunk = uzemmod(sw, p) === "trunk";
      const cimke = trunk && vlan !== p.nativVlan ? vlan : void 0;
      h.kuld(sw, p, { ...keret2, azon: keret2.azon || ujKeretAzon(), vlan: cimke });
    }
  }

  // src/mag/stp.js
  var HELLO = 2e3;
  var MAX_KOR = 2e4;
  var ELORE_KESLELTETES = 15e3;
  var STP_CIM = "0180c2000000";
  var FUT = /* @__PURE__ */ new WeakMap();
  function fut(sw) {
    let f = FUT.get(sw);
    if (!f) {
      f = { pelok: /* @__PURE__ */ new Map(), port: {}, latott: /* @__PURE__ */ new Map(), kuldFuggo: false, tickInditva: false };
      FUT.set(sw, f);
    }
    return f;
  }
  function ujStp(gyarto) {
    const mt3 = gyarto === "mikrotik";
    return {
      /** Fut-e az STP-szimuláció ezen a switchen (a feladat kapcsolja be; a régi feladatokban nem fut). */
      aktiv: false,
      /** Cisco: 'pvst' | 'rapid-pvst' | 'mst'; MikroTik: 'none' | 'stp' | 'rstp' | 'mstp'. */
      mod: mt3 ? "rstp" : "pvst",
      /** MikroTik: a híd (bridge) prioritása. */
      prio: 32768,
      /** Cisco: VLAN → alap prioritás (alapból 32768). */
      vlanPrio: {},
      /** Cisco MST: példány → alap prioritás. */
      mstPrio: {},
      /** Cisco MST-konfiguráció: név, revízió, példány → VLAN-számok. */
      mst: { nev: "", revizio: 0, peldanyok: {} },
      /** MikroTik MSTP: region-name, region-revision. */
      regio: { nev: "", revizio: 0 },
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
      portok: {}
    };
  }
  function portCfg(sw, nev) {
    if (!sw.stp.portok[nev]) sw.stp.portok[nev] = {};
    return sw.stp.portok[nev];
  }
  var ido = (sw) => sw.halozat ? sw.halozat.ora.ido : 0;
  var mt = (sw) => sw.gyarto === "mikrotik";
  function bidHasonlit(a, b) {
    return a.prio - b.prio || (a.mac < b.mac ? -1 : a.mac > b.mac ? 1 : 0);
  }
  function vektorHasonlit(a, b) {
    return bidHasonlit(a.root, b.root) || a.cost - b.cost || bidHasonlit(a.des, b.des) || a.desPort - b.desPort || (a.rcv || 0) - (b.rcv || 0);
  }
  function vlanLista(szoveg) {
    const ki = [];
    for (const resz of String(szoveg).split(",")) {
      const m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(resz.trim());
      if (!m) return null;
      const a = Number(m[1]);
      const b = m[2] !== void 0 ? Number(m[2]) : a;
      if (a < 1 || b > 4094 || b < a) return null;
      for (let v = a; v <= b; v++) if (!ki.includes(v)) ki.push(v);
    }
    return ki.sort((x, y) => x - y);
  }
  function vlanSzoveg(lista7) {
    const l = [...lista7].sort((a, b) => a - b);
    const ki = [];
    for (let i = 0; i < l.length; i++) {
      let j = i;
      while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++;
      ki.push(j > i + 1 ? `${l[i]}-${l[j]}` : j === i + 1 ? `${l[i]},${l[j]}` : String(l[i]));
      i = j;
    }
    return ki.join(",");
  }
  function vlanAktivCisco(sw, v) {
    const x = sw.vlanok[v];
    return !!x && x.tamogatott !== false;
  }
  function bidMac(sw) {
    if (mt(sw)) return sw.hidak[0] && sw.hidak[0].mac || sw.mac;
    return sw.mac;
  }
  function resztVesz(sw, p) {
    if (p.csatornaBe) return false;
    if (p.logikai && !p.fent) return false;
    if (mt(sw)) {
      const hp = sw.hidPortok.find((x) => x.interfesz === p.nev && !x.letiltva);
      return !!hp && !!sw.hidak.find((h) => h.nev === hp.hid && !h.letiltva);
    }
    return !p.routed;
  }
  var mukodo = (sw, p) => !!p && p.fent && !p.leallitva && resztVesz(sw, p);
  function mstTerkep(sw) {
    const t = /* @__PURE__ */ new Map();
    if (mt(sw)) {
      for (const m of sw.stp.mstiK) for (const v of vlanLista(m.vlanok) || []) t.set(v, m.id);
    } else {
      for (const [id, lista7] of Object.entries(sw.stp.mst.peldanyok)) for (const v of lista7) t.set(v, Number(id));
    }
    return t;
  }
  function mstRegio(sw) {
    return mt(sw) ? { nev: sw.stp.regio.nev, revizio: sw.stp.regio.revizio } : { nev: sw.stp.mst.nev, revizio: sw.stp.mst.revizio };
  }
  function mstRegioAzon(sw) {
    const r = mstRegio(sw);
    return `${r.nev}|${r.revizio}|${mstDigest(mstTerkep(sw))}`;
  }
  function md5(bajtok2) {
    const K = [];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    const hossz = bajtok2.length;
    const kitoltott = new Uint8Array((hossz + 8 >> 6 << 6) + 64);
    kitoltott.set(bajtok2);
    kitoltott[hossz] = 128;
    const dv = new DataView(kitoltott.buffer);
    dv.setUint32(kitoltott.length - 8, hossz * 8 >>> 0, true);
    dv.setUint32(kitoltott.length - 4, Math.floor(hossz / 536870912), true);
    let a0 = 1732584193, b0 = 4023233417, c0 = 2562383102, d0 = 271733878;
    for (let o = 0; o < kitoltott.length; o += 64) {
      const M = [];
      for (let i = 0; i < 16; i++) M[i] = dv.getUint32(o + i * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) {
          F = B & C | ~B & D;
          g = i;
        } else if (i < 32) {
          F = D & B | ~D & C;
          g = (5 * i + 1) % 16;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) % 16;
        } else {
          F = C ^ (B | ~D);
          g = 7 * i % 16;
        }
        F = F + A + K[i] + M[g] >>> 0;
        A = D;
        D = C;
        C = B;
        const s = S[(i >> 4) * 4 + i % 4];
        B = B + (F << s | F >>> 32 - s) >>> 0;
      }
      a0 = a0 + A >>> 0;
      b0 = b0 + B >>> 0;
      c0 = c0 + C >>> 0;
      d0 = d0 + D >>> 0;
    }
    const ki = new Uint8Array(16);
    const kv = new DataView(ki.buffer);
    kv.setUint32(0, a0, true);
    kv.setUint32(4, b0, true);
    kv.setUint32(8, c0, true);
    kv.setUint32(12, d0, true);
    return ki;
  }
  function hmacMd5(kulcs5, uzenet) {
    const blokk = new Uint8Array(64);
    blokk.set(kulcs5);
    const ipad = blokk.map((b) => b ^ 54);
    const opad = blokk.map((b) => b ^ 92);
    const bel = new Uint8Array(64 + uzenet.length);
    bel.set(ipad);
    bel.set(uzenet, 64);
    const h1 = md5(bel);
    const ki = new Uint8Array(64 + 16);
    ki.set(opad);
    ki.set(h1, 64);
    return md5(ki);
  }
  function mstDigest(terkep) {
    const tabla = new Uint8Array(8192);
    for (const [v, id] of terkep) {
      tabla[v * 2] = id >> 8;
      tabla[v * 2 + 1] = id & 255;
    }
    const kulcs5 = Uint8Array.from("13AC06A62E47FD51F95D2BA243CD0346".match(/../g).map((x) => parseInt(x, 16)));
    return Array.from(hmacMd5(kulcs5, tabla)).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  function csalad(mod) {
    if (mod === "rapid-pvst" || mod === "rstp") return "rapid";
    if (mod === "mst" || mod === "mstp") return "mst";
    if (mod === "pvst" || mod === "stp") return "klasszikus";
    return "nincs";
  }
  var gyorsMod = (sw) => csalad(sw.stp.mod) !== "klasszikus" && csalad(sw.stp.mod) !== "nincs";
  function edgeBeallitva(sw, p) {
    const c = sw.stp.portok[p.nev] || {};
    if (mt(sw)) return c.edge === "igen" || (c.edge === void 0 || c.edge === "auto");
    if (c.portfast !== void 0) return c.portfast;
    return sw.stp.portfastAlap && p.mod === "access";
  }
  function edgeMukodik(sw, p) {
    const c = sw.stp.portok[p.nev] || {};
    if (mt(sw) && c.edge === "nem") return false;
    const r = fut(sw).port[p.nev];
    return edgeBeallitva(sw, p) && !(r && r.bpduLatott);
  }
  function bpduguardBe(sw, p) {
    const c = sw.stp.portok[p.nev] || {};
    if (c.bpduguard !== void 0) return c.bpduguard;
    return !mt(sw) && sw.stp.bpduguardAlap && edgeBeallitva(sw, p);
  }
  function bpdufilterBe(sw, p) {
    const c = sw.stp.portok[p.nev] || {};
    if (c.bpdufilter !== void 0) return c.bpdufilter;
    return !mt(sw) && sw.stp.bpdufilterAlap && edgeBeallitva(sw, p);
  }
  function sebesseg(p) {
    if (p.logikai) return p.osszSebesseg || 100;
    if (p.tipus === "FastEthernet") return 100;
    if (p.tipus === "sfp-sfpplus") return 1e4;
    return 1e3;
  }
  function portKoltseg(sw, p, pel, pp) {
    const c = sw.stp.portok[p.nev] || {};
    const st = sw.stp;
    if (mt(sw)) {
      const kulso = csalad(st.mod) !== "mst" || pp && pp.hatar;
      if (kulso) return c.koltseg !== void 0 ? c.koltseg : 10;
      return c.belsoKoltseg !== void 0 ? c.belsoKoltseg : 10;
    }
    if (pel.tip === "vlan" && c.vlanKoltseg && c.vlanKoltseg[pel.id] !== void 0) return c.vlanKoltseg[pel.id];
    if (pel.tip === "mst" && c.mstKoltseg && c.mstKoltseg[pel.id] !== void 0) return c.mstKoltseg[pel.id];
    if (c.koltseg !== void 0) return c.koltseg;
    const hosszu = (st.koltsegMod || (csalad(st.mod) === "mst" ? "hosszu" : "rovid")) === "hosszu";
    const mbit = sebesseg(p);
    if (hosszu) return Math.max(1, Math.round(2e7 / mbit));
    if (p.logikai) return mbit >= 1e4 ? 2 : mbit >= 2e3 ? 3 : mbit >= 1e3 ? 4 : mbit >= 400 ? 9 : mbit >= 200 ? 12 : mbit >= 100 ? 19 : 100;
    return mbit >= 1e4 ? 2 : mbit >= 1e3 ? 4 : mbit >= 100 ? 19 : 100;
  }
  function sajatBid(sw, pel) {
    const st = sw.stp;
    let prio;
    if (mt(sw)) {
      if (pel.tip === "mst" && pel.id > 0) {
        const m = st.mstiK.find((x) => x.id === pel.id);
        prio = (m && m.prio !== void 0 ? m.prio : st.prio) + pel.id;
      } else prio = st.prio + (pel.tip === "mst" ? 0 : 0);
    } else if (pel.tip === "vlan") prio = (st.vlanPrio[pel.id] !== void 0 ? st.vlanPrio[pel.id] : 32768) + pel.id;
    else prio = (st.mstPrio[pel.id] !== void 0 ? st.mstPrio[pel.id] : 32768) + pel.id;
    return { prio, mac: bidMac(sw) };
  }
  function portAzon(sw, p, idx) {
    const c = sw.stp.portok[p.nev] || {};
    const pr = c.portPrio !== void 0 ? c.portPrio : 128;
    return pr * 256 + idx + 1;
  }
  function peldanyTerv(sw) {
    const st = sw.stp;
    if (!st.aktiv) return [];
    switch (st.mod) {
      case "pvst":
      case "rapid-pvst":
        return Object.keys(sw.vlanok).map(Number).filter((v) => vlanAktivCisco(sw, v)).sort((a, b) => a - b).map((v) => ({ kulcs: `v${v}`, tip: "vlan", id: v }));
      case "stp":
      case "rstp":
        return [{ kulcs: "c0", tip: "cst", id: 0 }];
      case "mst":
      case "mstp": {
        const idk = /* @__PURE__ */ new Set([0, ...mstTerkep(sw).values()]);
        return [...idk].sort((a, b) => a - b).map((id) => ({ kulcs: `m${id}`, tip: "mst", id }));
      }
      default:
        return [];
    }
  }
  function stpKulcsVlanra(sw, vlan) {
    const st = sw.stp;
    if (!st || !st.aktiv) return null;
    switch (st.mod) {
      case "pvst":
      case "rapid-pvst":
        return vlan !== null && vlan !== void 0 && vlanAktivCisco(sw, vlan) ? `v${vlan}` : null;
      case "stp":
      case "rstp":
        return "c0";
      case "mst":
      case "mstp": {
        const id = vlan === null || vlan === void 0 ? 0 : mstTerkep(sw).get(vlan) || 0;
        return `m${id}`;
      }
      default:
        return null;
    }
  }
  function ujPelPort(p, idx, sw) {
    return {
      nev: p.nev,
      azon: portAzon(sw, p, idx),
      idx,
      szerep: "letiltva",
      allapot: "blk",
      kapott: null,
      javasol: false,
      megegyezesKuld: false,
      idozito: null,
      rootInk: false,
      rootInkLejar: 0,
      loopInk: false,
      hatar: false,
      rapidTars: false
    };
  }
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
        pel = { ...t, portok: /* @__PURE__ */ new Map(), gyoker: null, gyokerPort: null, tcIdo: 0 };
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
  function portObj(sw, nev) {
    return sw.portok.find((p) => p.nev === nev);
  }
  function gyorsPort(sw, pp) {
    return gyorsMod(sw) && !(pp.kapott && !pp.kapott.rapid);
  }
  function ujraszamol(h, sw, pel) {
    const sajat3 = sajatBid(sw, pel);
    const most11 = ido(sw);
    const regi = new Map([...pel.portok].map(([n, pp]) => [n, pp.szerep]));
    const ismert = (k) => k.v.des.mac === sajat3.mac && k.v.des.prio === sajat3.prio;
    let legjobb2 = { root: sajat3, cost: 0, des: sajat3, desPort: 0, rcv: 0 };
    let gyokerPp = null;
    for (const pp of pel.portok.values()) {
      const p = portObj(sw, pp.nev);
      if (!mukodo(sw, p)) {
        pp.kapott = null;
        continue;
      }
      if (pp.kapott && pp.kapott.lejar <= most11) kapottLejart(h, sw, pel, pp);
      if (!pp.kapott || pp.rootInk || pp.loopInk || ismert(pp.kapott)) continue;
      const k = pp.kapott.v;
      const v = { root: k.root, cost: k.cost + portKoltseg(sw, p, pel, pp), des: k.des, desPort: k.desPort, rcv: pp.azon };
      if (vektorHasonlit(v, legjobb2) < 0) {
        legjobb2 = v;
        gyokerPp = pp;
      }
    }
    pel.gyoker = legjobb2;
    pel.gyokerPort = gyokerPp ? gyokerPp.nev : null;
    for (const pp of pel.portok.values()) {
      const p = portObj(sw, pp.nev);
      if (!mukodo(sw, p)) pp.szerep = "letiltva";
      else if (pp === gyokerPp) pp.szerep = "gyoker";
      else if (pp.loopInk) pp.szerep = "alternativ";
      else if (!pp.kapott || pp.rootInk) pp.szerep = "kijelolt";
      else if (ismert(pp.kapott)) pp.szerep = "tartalek";
      else {
        const pv = { root: legjobb2.root, cost: legjobb2.cost, des: sajat3, desPort: pp.azon };
        pp.szerep = vektorHasonlit(pv, pp.kapott.v) <= 0 ? "kijelolt" : "alternativ";
      }
    }
    if (pel.tip === "mst" && pel.id > 0) {
      const m0 = fut(sw).pelok.get("m0");
      if (m0) {
        for (const pp of pel.portok.values()) {
          const x = m0.portok.get(pp.nev);
          if (x && x.hatar && pp.szerep !== "letiltva") {
            pp.szerep = x.szerep === "gyoker" ? "gyoker" : x.szerep === "kijelolt" ? "kijelolt" : "alternativ";
            pp.hatar = true;
          } else pp.hatar = false;
        }
      }
    }
    const valtozott9 = [];
    for (const pp of pel.portok.values()) {
      if (regi.get(pp.nev) !== pp.szerep) valtozott9.push(pp);
      szerepAllapot(h, sw, pel, pp, regi.get(pp.nev));
    }
    if (valtozott9.length) kuldesIgeny(h, sw);
  }
  function kapottLejart(h, sw, pel, pp) {
    const p = portObj(sw, pp.nev);
    const c = sw.stp.portok[pp.nev] || {};
    pp.kapott = null;
    if (c.loopguard && (pp.szerep === "gyoker" || pp.szerep === "alternativ") && !pp.loopInk) {
      pp.loopInk = true;
      h.naplo(sw, `%SPANTREE-2-LOOPGUARD_BLOCK: Loop guard blocking port ${p.nev} on ${pelNev(pel)}.`);
    }
  }
  function pelNev(pel) {
    return pel.tip === "vlan" ? `VLAN${String(pel.id).padStart(4, "0")}` : pel.tip === "mst" ? `MST${pel.id}` : "CST";
  }
  function allapotVaslt(h, sw, pel, pp, uj) {
    if (pp.allapot === uj) return;
    const regi = pp.allapot;
    pp.allapot = uj;
    const p = portObj(sw, pp.nev);
    if ((regi === "fwd" || uj === "fwd") && !edgeMukodik(sw, p)) tcJelez(h, sw, pel);
    h.esemeny({ tipus: "allapot" });
  }
  function tcJelez(h, sw, pel) {
    const most11 = ido(sw);
    sw.macTabla = [];
    const tartam = gyorsMod(sw) ? 2 * HELLO + 1e3 : MAX_KOR + ELORE_KESLELTETES;
    pel.tcIdo = Math.max(pel.tcIdo, most11 + tartam);
    kuldesIgeny(h, sw);
  }
  function szerepAllapot(h, sw, pel, pp, regiSzerep) {
    const p = portObj(sw, pp.nev);
    const uj = pp.szerep;
    if (uj === "letiltva") {
      idozitoTorol(sw, pp);
      pp.javasol = false;
      pp.megegyezesKuld = false;
      allapotVaslt(h, sw, pel, pp, "blk");
      return;
    }
    if (uj === "alternativ" || uj === "tartalek") {
      idozitoTorol(sw, pp);
      pp.javasol = false;
      allapotVaslt(h, sw, pel, pp, "blk");
      return;
    }
    if (pp.rootInk || pp.loopInk) {
      idozitoTorol(sw, pp);
      allapotVaslt(h, sw, pel, pp, "blk");
      return;
    }
    if (pp.allapot === "fwd") {
      if (uj === "kijelolt" && !edgeMukodik(sw, p) && pp.edgeVolt) {
        pp.edgeVolt = false;
        allapotVaslt(h, sw, pel, pp, "blk");
        pp.javasol = true;
        eloreInditas(h, sw, pel, pp);
      } else if (uj === "gyoker" && regiSzerep !== "gyoker" && gyorsPort(sw, pp)) {
        szinkron(h, sw, pel, pp);
      }
      return;
    }
    if (pp.idozito && regiSzerep === uj) return;
    eloreInditas(h, sw, pel, pp);
  }
  function eloreInditas(h, sw, pel, pp) {
    const p = portObj(sw, pp.nev);
    idozitoTorol(sw, pp);
    if (pp.szerep === "kijelolt" && edgeMukodik(sw, p)) {
      pp.edgeVolt = true;
      allapotVaslt(h, sw, pel, pp, "fwd");
      return;
    }
    if (pp.szerep === "gyoker" && gyorsPort(sw, pp) && pp.kapott && pp.kapott.rapid) {
      szinkron(h, sw, pel, pp);
      allapotVaslt(h, sw, pel, pp, "fwd");
      return;
    }
    if (pp.szerep === "kijelolt" && gyorsPort(sw, pp)) {
      allapotVaslt(h, sw, pel, pp, "blk");
      pp.javasol = true;
      kuldesIgeny(h, sw);
    } else if (pp.allapot === "blk") {
      allapotVaslt(h, sw, pel, pp, "lis");
    }
    const lepcso = () => {
      if (pp.szerep !== "kijelolt" && pp.szerep !== "gyoker") return;
      if (pp.allapot === "blk" || pp.allapot === "lis") {
        allapotVaslt(h, sw, pel, pp, "lrn");
        idozitoAllit(sw, pp, ELORE_KESLELTETES, lepcso);
      } else if (pp.allapot === "lrn") {
        pp.javasol = false;
        allapotVaslt(h, sw, pel, pp, "fwd");
      }
    };
    idozitoAllit(sw, pp, ELORE_KESLELTETES, lepcso);
  }
  function szinkron(h, sw, pel, gyokerPp) {
    for (const q of pel.portok.values()) {
      if (q === gyokerPp || q.szerep !== "kijelolt") continue;
      const qp = portObj(sw, q.nev);
      if (edgeMukodik(sw, qp) || q.allapot === "blk") continue;
      idozitoTorol(sw, q);
      allapotVaslt(h, sw, pel, q, "blk");
      q.javasol = true;
      eloreInditas(h, sw, pel, q);
    }
  }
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
    const most11 = ido(sw);
    return {
      tip: pel.tip,
      id: pel.id,
      kulcs: pel.kulcs,
      root: pel.gyoker.root,
      cost: pel.gyoker.cost,
      des: sajatBid(sw, pel),
      desPort: pp.azon,
      szerep: pp.szerep,
      javasol: pp.szerep === "kijelolt" && pp.javasol,
      megegyezes: !!megegyezes,
      tc: pel.tcIdo > most11,
      tanul: pp.allapot === "lrn" || pp.allapot === "fwd",
      tovabbit: pp.allapot === "fwd"
    };
  }
  function portKuld(h, sw, p) {
    if (!mukodo(sw, p) || bpdufilterBe(sw, p)) return;
    const f = fut(sw);
    const rekordok = [];
    for (const pel of f.pelok.values()) {
      const pp = pel.portok.get(p.nev);
      if (!pp || !pel.gyoker) continue;
      if (pp.szerep === "kijelolt" && !pp.rootInk) rekordok.push(rekord(sw, pel, pp, false));
      else if (pp.megegyezesKuld) {
        rekordok.push(rekord(sw, pel, pp, true));
        pp.megegyezesKuld = false;
      }
    }
    if (!rekordok.length) return;
    const csal = csalad(sw.stp.mod);
    const keret2 = {
      tipus: "stp",
      azon: 0,
      forrasMac: p.mac || sw.mac,
      celMac: STP_CIM,
      mod: sw.stp.mod,
      verzio: csal === "klasszikus" ? 0 : csal === "rapid" ? 2 : 3,
      kuldo: sw.hostname,
      peldanyok: rekordok
    };
    if (csal === "mst") keret2.regio = { ...mstRegio(sw), digest: mstDigest(mstTerkep(sw)) };
    h.kuld(sw, p, keret2);
  }
  function mindKuld(h, sw) {
    if (!sw.stp.aktiv || sw.stp.mod === "none") return;
    for (const p of sw.portok) portKuld(h, sw, p);
  }
  function celPeldany(sw, p, keret2, rek) {
    const f = fut(sw);
    const sajat3 = csalad(sw.stp.mod);
    const kuldo = csalad(keret2.mod);
    const bejon = (kulcs5) => f.pelok.get(kulcs5) || null;
    if (sajat3 === "mst") {
      if (kuldo === "mst") {
        const azonos = keret2.regio && keret2.regio.nev === mstRegio(sw).nev && keret2.regio.revizio === mstRegio(sw).revizio && keret2.regio.digest === mstDigest(mstTerkep(sw));
        if (azonos) return bejon(`m${rek.id}`) ? { pel: bejon(`m${rek.id}`), kulso: false } : null;
        return rek.id === 0 && bejon("m0") ? { pel: bejon("m0"), kulso: true } : null;
      }
      if (rek.tip === "vlan" && rek.id !== 1) return null;
      return bejon("m0") ? { pel: bejon("m0"), kulso: true } : null;
    }
    if (sajat3 === "rapid" || sajat3 === "klasszikus") {
      if (rek.tip === "vlan") {
        if (sw.stp.mod === "rstp" || sw.stp.mod === "stp") return rek.id === 1 && bejon("c0") ? { pel: bejon("c0"), kulso: false } : null;
        const pel = bejon(`v${rek.id}`);
        if (!pel) return null;
        if (uzemmod(sw, p) !== "trunk" && p.accessVlan !== rek.id) return null;
        return { pel, kulso: false };
      }
      if (rek.id !== 0) return null;
      if (sw.stp.mod === "rstp" || sw.stp.mod === "stp") return bejon("c0") ? { pel: bejon("c0"), kulso: false } : null;
      return bejon("v1") ? { pel: bejon("v1"), kulso: true } : null;
    }
    return null;
  }
  function stpFogad(h, sw, port3, keret2) {
    const st = sw.stp;
    if (!st || !st.aktiv || st.mod === "none" || !mukodo(sw, port3)) return;
    const f = fut(sw);
    if (bpdufilterBe(sw, port3)) return;
    const r = f.port[port3.nev] || (f.port[port3.nev] = { bpduLatott: false });
    if (bpduguardBe(sw, port3)) return errDisable(h, sw, port3, "bpduguard");
    if (!r.bpduLatott && edgeBeallitva(sw, port3)) {
      r.bpduLatott = true;
      for (const pel of f.pelok.values()) {
        const pp = pel.portok.get(port3.nev);
        if (pp && pp.allapot === "fwd") pp.edgeVolt = true;
      }
    }
    r.bpduLatott = true;
    const most11 = ido(sw);
    const modositott = /* @__PURE__ */ new Set();
    const cel = [];
    for (const rek of keret2.peldanyok) {
      const c = celPeldany(sw, port3, keret2, rek);
      if (c) cel.push({ ...c, rek });
    }
    for (const { pel, kulso, rek } of cel) {
      const pp = pel.portok.get(port3.nev);
      if (!pp) continue;
      pp.hatar = kulso;
      pp.rapidTars = keret2.verzio >= 2;
      const uj = {
        v: { root: rek.root, cost: rek.cost, des: rek.des, desPort: rek.desPort },
        ido: most11,
        rapid: keret2.verzio >= 2 && gyorsMod(sw),
        lejar: most11 + (keret2.verzio >= 2 && gyorsMod(sw) ? 3 * HELLO : MAX_KOR),
        szerep: rek.szerep
      };
      const regi = pp.kapott;
      const ugyanaz = regi && regi.v.des.mac === uj.v.des.mac && regi.v.desPort === uj.v.desPort;
      if (pp.loopInk) {
        pp.loopInk = false;
        h.naplo(sw, `%SPANTREE-2-LOOPGUARD_UNBLOCK: Loop guard unblocking port ${port3.nev} on ${pelNev(pel)}.`);
      }
      if (pp.rootInk) {
        if (vektorHasonlit({ ...uj.v, cost: uj.v.cost + portKoltseg(sw, port3, pel, pp) }, pel.gyoker) < 0) {
          pp.rootInkLejar = most11 + 2 * HELLO + 1e3;
        } else if (pp.rootInkLejar <= most11) {
          pp.rootInk = false;
          h.naplo(sw, `%SPANTREE-2-ROOTGUARD_UNBLOCK: Root guard unblocking port ${port3.nev} on ${pelNev(pel)}.`);
        }
        continue;
      }
      if (!regi || ugyanaz || vektorHasonlit(uj.v, regi.v) <= 0) pp.kapott = uj;
      else {
        if (pp.szerep === "kijelolt") kuldesIgeny(h, sw);
        continue;
      }
      modositott.add(pel);
      const c = sw.stp.portok[port3.nev] || {};
      if (c.rootguard) {
        ujraszamol(h, sw, pel);
        if (pel.gyokerPort === port3.nev) {
          pp.kapott = null;
          pp.rootInk = true;
          pp.rootInkLejar = most11 + 2 * HELLO + 1e3;
          h.naplo(sw, `%SPANTREE-2-ROOTGUARD_BLOCK: Root guard blocking port ${port3.nev} on ${pelNev(pel)}.`);
          ujraszamol(h, sw, pel);
          h.esemeny({ tipus: "allapot" });
          continue;
        }
      }
    }
    for (const pel of modositott) ujraszamol(h, sw, pel);
    for (const { pel, rek } of cel) {
      const pp = pel.portok.get(port3.nev);
      if (!pp || !pp.kapott || pp.rootInk) continue;
      if (rek.javasol && gyorsMod(sw) && keret2.verzio >= 2) {
        if (pp.szerep === "gyoker") {
          szinkron(h, sw, pel, pp);
          pp.megegyezesKuld = true;
          if (pp.allapot !== "fwd") {
            idozitoTorol(sw, pp);
            allapotVaslt(h, sw, pel, pp, "fwd");
          }
          portKuld(h, sw, port3);
        } else if (pp.szerep === "alternativ" || pp.szerep === "tartalek") {
          pp.megegyezesKuld = true;
          portKuld(h, sw, port3);
        }
      }
      if (rek.megegyezes && pp.szerep === "kijelolt" && pp.javasol && pp.allapot !== "fwd" && bidHasonlit(rek.root, pel.gyoker.root) === 0 && rek.cost >= pel.gyoker.cost) {
        pp.javasol = false;
        idozitoTorol(sw, pp);
        allapotVaslt(h, sw, pel, pp, "fwd");
      }
      if (rek.tc && pel.tcIdo <= ido(sw) && !edgeMukodik(sw, port3)) tcJelez(h, sw, pel);
    }
    h.esemeny({ tipus: "allapot" });
  }
  function errDisable(h, sw, p, ok) {
    const nev = p.nev;
    if (mt(sw)) {
      const hp = sw.hidPortok.find((x) => x.interfesz === nev);
      if (!hp || hp.letiltva) return;
      hp.letiltva = true;
      hp.stpLetiltva = true;
      hp.stpVolt = true;
      stpValtozott(sw);
      h.esemeny({ tipus: "allapot" });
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
  }
  function tick(h, sw) {
    const f = fut(sw);
    if (sw.stp.aktiv && sw.stp.mod !== "none") {
      const most11 = ido(sw);
      if (!mt(sw) && sw.stp.errdisable.bpduguard) {
        for (const p of sw.portok) {
          if (p.errdisabled === "bpduguard" && most11 - p.errdisIdo >= sw.stp.errdisable.idokoz * 1e3) {
            p.errdisabled = null;
            p.leallitva = false;
            h.naplo(sw, `%PM-4-ERR_RECOVER: Attempting to recover from bpduguard err-disable state on ${p.rovid}`);
            h.portValtozott(sw, p);
          }
        }
      }
      for (const pel of f.pelok.values()) ujraszamol(h, sw, pel);
      for (const pel of f.pelok.values()) {
        for (const pp of pel.portok.values()) {
          if (pp.rootInk && pp.rootInkLejar <= most11) {
            pp.rootInk = false;
            h.naplo(sw, `%SPANTREE-2-ROOTGUARD_UNBLOCK: Root guard unblocking port ${pp.nev} on ${pelNev(pel)}.`);
            ujraszamol(h, sw, pel);
          }
        }
      }
      if (Math.round(most11 / 1e3) % 2 === 0) mindKuld(h, sw);
      for (const [azon, x] of f.latott) if (most11 - x.ido > 5e3) f.latott.delete(azon);
    }
    h.ora.utemez(1e3, () => tick(h, sw));
  }
  function stpIndit(h, opciok = {}) {
    for (const sw of h.eszkozok) {
      if (sw.tipus !== "switch" || !sw.stp) continue;
      sw.stp.aktiv = true;
      const f = fut(sw);
      epit(sw);
      if (!f.tickInditva) {
        f.tickInditva = true;
        h.ora.utemez(1e3, () => tick(h, sw));
      }
      for (const pel of f.pelok.values()) ujraszamol(h, sw, pel);
      f.mukodoVolt = {};
      for (const p of sw.portok) f.mukodoVolt[p.nev] = mukodo(sw, p);
    }
    for (const sw of h.eszkozok) if (sw.tipus === "switch" && sw.stp && sw.stp.aktiv) kuldesIgeny(h, sw);
    if (opciok.elokonvergal) {
      const naplozott = h.naplo;
      h.naplo = () => {
      };
      h.ora.lep(opciok.elokonvergal);
      h.naplo = naplozott;
    }
  }
  function stpValtozott(sw) {
    if (!sw.stp || !sw.stp.aktiv || !sw.halozat) return;
    const h = sw.halozat;
    const f = fut(sw);
    const modValtozott = f.utolsoMod !== void 0 && f.utolsoMod !== sw.stp.mod;
    if (modValtozott) {
      for (const pel of f.pelok.values()) for (const pp of pel.portok.values()) idozitoTorol(sw, pp);
      f.pelok.clear();
    }
    f.utolsoMod = sw.stp.mod;
    if (f.mukodoVolt) {
      for (const p of sw.portok) {
        const most11 = mukodo(sw, p);
        if (f.mukodoVolt[p.nev] !== void 0 && f.mukodoVolt[p.nev] !== most11) stpPortValtozott(sw, p);
      }
    }
    epit(sw);
    for (const pel of f.pelok.values()) {
      if (modValtozott) for (const pp of pel.portok.values()) {
        pp.kapott = null;
        pp.allapot = "blk";
      }
      ujraszamol(h, sw, pel);
    }
    kuldesIgeny(h, sw);
    h.esemeny({ tipus: "allapot" });
  }
  function stpPortValtozott(sw, port3) {
    if (!sw.stp || !sw.stp.aktiv || !sw.halozat) return;
    const h = sw.halozat;
    const f = fut(sw);
    epit(sw);
    const r = f.port[port3.nev] || (f.port[port3.nev] = {});
    r.bpduLatott = false;
    for (const pel of f.pelok.values()) {
      const pp = pel.portok.get(port3.nev);
      if (!pp) continue;
      pp.kapott = null;
      pp.rootInk = false;
      pp.loopInk = false;
      pp.javasol = false;
      pp.edgeVolt = false;
      idozitoTorol(sw, pp);
      pp.allapot = "blk";
      if (!mukodo(sw, port3)) {
        pp.szerep = "letiltva";
      }
    }
    if (!f.mukodoVolt) f.mukodoVolt = {};
    f.mukodoVolt[port3.nev] = mukodo(sw, port3);
    for (const pel of f.pelok.values()) {
      ujraszamol(h, sw, pel);
      if (!mukodo(sw, port3)) tcJelez(h, sw, pel);
    }
    kuldesIgeny(h, sw);
  }
  function stpAllapot(sw, port3, vlan) {
    const st = sw.stp;
    if (!st || !st.aktiv || st.mod === "none") return "fwd";
    const kulcs5 = stpKulcsVlanra(sw, vlan);
    if (!kulcs5) return "fwd";
    const pel = fut(sw).pelok.get(kulcs5);
    const pp = pel && pel.portok.get(port3.nev);
    if (!pp) return "fwd";
    return pp.allapot === "fwd" ? "fwd" : pp.allapot === "lrn" ? "lrn" : "blk";
  }
  function stpPortOsszegzes(sw, p) {
    const st = sw.stp;
    if (!st || !st.aktiv || st.mod === "none" || !p.fent) return null;
    const mt3 = sw.gyarto === "mikrotik";
    const trunk = !mt3 && p.mod === "trunk";
    const lista7 = [];
    for (const pel of stpPeldanyok(sw)) {
      const pp = pel.portok.get(p.nev);
      if (!pp) continue;
      if (!mt3 && !trunk && /^v\d+$/.test(pel.kulcs) && Number(pel.kulcs.slice(1)) !== p.accessVlan) continue;
      lista7.push({ kulcs: pel.kulcs, allapot: pp.allapot, szerep: pp.szerep });
    }
    if (!lista7.length) return null;
    const nev = (k) => /^v/.test(k) ? `${k.slice(1)}. VLAN` : /^m/.test(k) ? `${k.slice(1)}. példány` : "alap fa";
    const blk = lista7.filter((x) => x.allapot === "blk");
    const lrn = lista7.filter((x) => x.allapot === "lrn" || x.allapot === "lis");
    const SZEREP3 = { gyoker: "root", kijelolt: "designated", alternativ: "alternate", tartalek: "backup", letiltva: "disabled" };
    if (blk.length === lista7.length) return { allapot: "blk", szoveg: `STP: blokkol (${[...new Set(blk.map((x) => SZEREP3[x.szerep]))].join(", ")})` };
    if (blk.length) return { allapot: "resz", szoveg: `STP: részben blokkol – ${blk.map((x) => nev(x.kulcs)).join(", ")} (${[...new Set(blk.map((x) => SZEREP3[x.szerep]))].join(", ")})` };
    if (lrn.length) return { allapot: "lrn", szoveg: "STP: a fa épül (tanul / hallgat)" };
    return { allapot: "fwd", szoveg: "STP: továbbít" };
  }
  function stpHurok(sw, keret2) {
    const st = sw.stp;
    if (!st || !st.aktiv || !keret2.azon) return false;
    const f = fut(sw);
    const x = f.latott.get(keret2.azon) || { db: 0, ido: ido(sw) };
    x.db++;
    f.latott.set(keret2.azon, x);
    return x.db > 3;
  }
  function stpPeldanyok(sw) {
    if (!sw.stp || !sw.stp.aktiv) return [];
    epit(sw);
    return [...fut(sw).pelok.values()];
  }
  function stpPel(sw, kulcs5) {
    return stpPeldanyok(sw).find((x) => x.kulcs === kulcs5);
  }
  function stpGyoker(sw, pel) {
    const s = sajatBid(sw, pel);
    return !!pel.gyoker && pel.gyoker.root.mac === s.mac && pel.gyoker.root.prio === s.prio;
  }
  function stpPortAdat(sw, kulcs5, portNev2) {
    const pel = stpPel(sw, kulcs5);
    const pp = pel && pel.portok.get(portNev2);
    return pp ? { szerep: pp.szerep, allapot: pp.allapot, kapott: pp.kapott, rootInk: pp.rootInk, loopInk: pp.loopInk, azon: pp.azon, hatar: pp.hatar } : null;
  }
  function stpPortTipus(sw, p) {
    const c = sw.stp.portok[p.nev] || {};
    if (edgeMukodik(sw, p)) return "P2p Edge";
    return c.linkTipus === "osztott" ? "Shr" : "P2p";
  }

  // src/mag/etherchannel.js
  var MAX_TAG = 8;
  var TARGYALAS_IDO = 3e3;
  var ALAP_HASH = "src-mac";
  var HASH_MODOK = ["dst-ip", "dst-mac", "src-dst-ip", "src-dst-mac", "src-ip", "src-mac"];
  var MT_HASH_MODOK = ["layer-2", "layer-2-and-3", "layer-3-and-4"];
  var MT_BOND_MODOK = ["802.3ad", "balance-xor", "active-backup", "balance-rr", "balance-tlb", "balance-alb", "broadcast"];
  var mt2 = (sw) => sw.gyarto === "mikrotik";
  function sebesseg2(p) {
    if (p.tipus === "FastEthernet") return 100;
    if (p.tipus === "sfp-sfpplus") return 1e4;
    return 1e3;
  }
  function poLetrehoz(sw, szam) {
    const nev = `Port-channel${szam}`;
    let po = sw.portok.find((p) => p.nev === nev);
    if (po) return po;
    po = {
      nev,
      rovid: `Po${szam}`,
      tipus: "Port-channel",
      szam: String(szam),
      logikai: true,
      leallitva: false,
      accessVlan: 1,
      mod: "dinamikus-auto",
      nativVlan: 1,
      fent: false,
      tagok: [],
      minLinks: 1,
      errdisabled: null,
      mac: macNevbol(`po:${sw.hostname}:${szam}`)
    };
    if (sw.l3) {
      po.routed = false;
      po.encapsulation = "";
      l3PortKeszit(po);
    }
    sw.portok.push(po);
    return po;
  }
  function bondLetrehoz(sw, nev, b = {}) {
    const szam = (/(\d+)$/.exec(nev) || [0, "0"])[1];
    const po = {
      nev,
      rovid: nev,
      tipus: "bonding",
      szam,
      logikai: true,
      leallitva: false,
      fent: false,
      mac: macNevbol(`bond:${sw.hostname}:${nev}`),
      komment: "",
      tagok: [],
      minLinks: 0,
      errdisabled: null,
      bond: {
        mod: b.mod || "balance-rr",
        slaves: [],
        lacpMode: b.lacpMode || "active",
        lacpRate: b.lacpRate || "30secs",
        hash: b.hash || "layer-2",
        minLinks: 0,
        primary: "none"
      }
    };
    sw.portok.push(po);
    return po;
  }
  function poKeres(sw, nev) {
    return sw.portok.find((p) => p.logikai && p.nev === nev);
  }
  function logikaiPortok(sw) {
    return sw.portok.filter((p) => p.logikai);
  }
  function tagokKonfig(sw, po) {
    return sw.portok.filter((p) => !p.logikai && p.csatorna && p.csatorna.po === po.nev);
  }
  function tagProto(sw, p) {
    if (!p.csatorna) return null;
    if (mt2(sw)) {
      const po = poKeres(sw, p.csatorna.po);
      if (!po) return null;
      const b = po.bond;
      if (b.mod === "802.3ad") return b.lacpMode === "passive" ? "lacp-passive" : "lacp-active";
      if (b.mod === "balance-xor" || b.mod === "balance-rr" || b.mod === "broadcast") return "static";
      return "ab";
    }
    return { on: "static", active: "lacp-active", passive: "lacp-passive", desirable: "pagp-desirable", auto: "pagp-auto" }[p.csatorna.mod] || "static";
  }
  function protoCsalad(proto) {
    if (!proto) return null;
    return proto.split("-")[0] === "lacp" ? "lacp" : proto.split("-")[0] === "pagp" ? "pagp" : proto;
  }
  function egyeztethetoE(a, b) {
    if (!a || !b) return false;
    if (a === "static" && b === "static") return true;
    const ok = (x, y) => x === "lacp-active" && (y === "lacp-active" || y === "lacp-passive") || x === "lacp-passive" && y === "lacp-active" || x === "pagp-desirable" && (y === "pagp-desirable" || y === "pagp-auto") || x === "pagp-auto" && y === "pagp-desirable";
    return ok(a, b);
  }
  function fizSzomszed(h, sw, p) {
    if (!h) return null;
    const k = h.kabelVege(sw, p);
    if (!k) return null;
    return k.a.eszkoz === sw && k.a.port === p ? k.b : k.a;
  }
  function beallitasEgyezik(sw, po, p) {
    if (mt2(sw)) return true;
    if (!!po.routed !== !!p.routed) return false;
    if (po.routed) return true;
    return po.mod === p.mod && po.accessVlan === p.accessVlan && po.nativVlan === p.nativVlan;
  }
  function kiertekel(sw, po, targyalva) {
    const h = sw.halozat;
    const tagok = tagokKonfig(sw, po);
    const allapot3 = /* @__PURE__ */ new Map();
    const mukodo2 = tagok.filter((p) => p.fent && !p.leallitva);
    for (const p of tagok) if (!mukodo2.includes(p)) allapot3.set(p.nev, "D");
    let jok = mukodo2.slice();
    if (jok.length) {
      const seb = sebesseg2(jok[0]);
      for (const p of jok.filter((x) => sebesseg2(x) !== seb)) allapot3.set(p.nev, "s");
      jok = jok.filter((p) => !allapot3.has(p.nev));
    }
    for (const p of jok.filter((x) => !beallitasEgyezik(sw, po, x))) allapot3.set(p.nev, "s");
    jok = jok.filter((p) => !allapot3.has(p.nev));
    const csoportok2 = /* @__PURE__ */ new Map();
    const statikus = [];
    const abTagok = [];
    let hiba = null;
    for (const p of jok) {
      const proto = tagProto(sw, p);
      if (proto === "static") {
        statikus.push(p);
        continue;
      }
      if (proto === "ab") {
        abTagok.push(p);
        continue;
      }
      const tul = fizSzomszed(h, sw, p);
      const tp = tul && tul.eszkoz.portok && tul.port.csatorna ? tagProto(tul.eszkoz, tul.port) : null;
      if (!tul || !egyeztethetoE(proto, tp) || !targyalva && !p.csatornaBe) {
        allapot3.set(p.nev, "I");
        continue;
      }
      const kulcs5 = `${tul.eszkoz.hostname}|${tul.port.csatorna.po}`;
      if (!csoportok2.has(kulcs5)) csoportok2.set(kulcs5, []);
      csoportok2.get(kulcs5).push(p);
    }
    let kotegelt = [];
    if (statikus.length) kotegelt = statikus;
    else if (abTagok.length) {
      const elso = abTagok.find((p) => p.nev === po.bond.primary) || abTagok[0];
      kotegelt = [elso];
      for (const p of abTagok.filter((x) => x !== elso)) allapot3.set(p.nev, "H");
    } else if (csoportok2.size) {
      const elsoCsoport = [...csoportok2.entries()].sort((a, b) => tagok.indexOf(a[1][0]) - tagok.indexOf(b[1][0]))[0];
      kotegelt = elsoCsoport[1];
      for (const [kulcs5, lista7] of csoportok2) if (kulcs5 !== elsoCsoport[0]) for (const p of lista7) allapot3.set(p.nev, "I");
    }
    if (kotegelt.length > MAX_TAG && !mt2(sw)) {
      const proto = tagProto(sw, kotegelt[0]);
      for (const p of kotegelt.slice(MAX_TAG)) allapot3.set(p.nev, proto === "static" || protoCsalad(proto) === "pagp" ? "s" : "H");
      kotegelt = kotegelt.slice(0, MAX_TAG);
    }
    if (targyalva && statikus.length >= 2 && !po.errdisabled && !mt2(sw) && sw.stp && sw.stp.aktiv) {
      const eszkozonkent = /* @__PURE__ */ new Map();
      for (const p of kotegelt) {
        const tul = fizSzomszed(h, sw, p);
        if (!tul) continue;
        const lista7 = eszkozonkent.get(tul.eszkoz) || [];
        lista7.push(tul);
        eszkozonkent.set(tul.eszkoz, lista7);
      }
      for (const lista7 of eszkozonkent.values()) {
        if (lista7.length >= 2 && lista7.some((t) => tagProto(t.eszkoz, t.port) !== "static")) hiba = "channel-misconfig";
      }
    }
    for (const p of kotegelt) allapot3.set(p.nev, "P");
    return { allapot: allapot3, kotegelt: kotegelt.map((p) => p.nev), hiba, csoport: null };
  }
  function csatornaSzamol(sw, targyalva = true) {
    const h = sw.halozat;
    let valtozott9 = false;
    for (const po of logikaiPortok(sw)) {
      const regiTagok = new Set(po.tagok);
      const regiFent = po.fent;
      const regiAllapot = Object.fromEntries(tagokKonfig(sw, po).map((p) => [p.nev, p.ecAllapot]));
      const e = kiertekel(sw, po, targyalva);
      if (e.hiba && !po.errdisabled) {
        po.errdisabled = e.hiba;
        if (h) {
          h.naplo(sw, `%SPANTREE-2-CHNL_MISCFG: Detected loop due to etherchannel misconfiguration of ${po.rovid} ${tagokKonfig(sw, po).map((p) => p.rovid).join(" ")}`);
          h.naplo(sw, `%PM-4-ERR_DISABLE: channel-misconfig (STP) error detected on ${po.rovid}, putting ${po.rovid} in err-disable state`);
        }
      }
      const bontva = !!po.errdisabled;
      const tagok = tagokKonfig(sw, po);
      for (const p of tagok) {
        const all5 = bontva && e.allapot.get(p.nev) === "P" ? "D" : e.allapot.get(p.nev) || "I";
        p.ecAllapot = all5;
        p.csatornaBe = all5 === "P";
      }
      po.tagok = bontva ? [] : e.kotegelt;
      po.osszSebesseg = po.tagok.reduce((o, n) => o + sebesseg2(sw.portok.find((x) => x.nev === n)), 0);
      const minLinks = mt2(sw) ? po.bond.minLinks : po.minLinks;
      po.fent = po.tagok.length > 0 && !po.leallitva && po.tagok.length >= Math.max(1, minLinks || 0);
      po.minNemTeljesul = po.tagok.length > 0 && po.tagok.length < Math.max(1, minLinks || 0);
      if (tagok[0] && !mt2(sw)) po.mac = tagok[0].mac || po.mac;
      po.ecProto = tagok.length ? protoCsalad(tagProto(sw, tagok[0])) : null;
      const ujTagok = new Set(po.tagok);
      const valt = ujTagok.size !== regiTagok.size || [...ujTagok].some((n) => !regiTagok.has(n)) || regiFent !== po.fent || tagok.some((p) => regiAllapot[p.nev] !== p.ecAllapot);
      if (!valt) continue;
      valtozott9 = true;
      po.valtozasIdo = h ? h.ora.ido : 0;
      if (h) {
        for (const n of po.tagok) if (!regiTagok.has(n)) h.naplo(sw, `%EC-5-BUNDLE: Interface ${rovidNev(sw, n)} joined port-channel ${po.rovid}`);
        for (const n of regiTagok) if (!ujTagok.has(n) && !bontva) h.naplo(sw, `%EC-5-UNBUNDLE: Interface ${rovidNev(sw, n)} left the port-channel ${po.rovid}`);
        if (regiFent !== po.fent) {
          h.naplo(sw, `%LINK-3-UPDOWN: Interface ${po.nev}, changed state to ${po.fent ? "up" : "down"}`);
          h.naplo(sw, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${po.nev}, changed state to ${po.fent ? "up" : "down"}`);
        }
      }
      macTorolPort(sw, po.nev);
      for (const n of [...regiTagok, ...ujTagok]) macTorolPort(sw, n);
      if (regiFent !== po.fent && !po.fent && sw.arpTabla) szomszedTorol(sw, po.nev);
    }
    if (valtozott9) {
      stpValtozott(sw);
      if (h) h.esemeny({ tipus: "allapot" });
    }
    return valtozott9;
  }
  function rovidNev(sw, nev) {
    const p = sw.portok.find((x) => x.nev === nev);
    return p ? p.rovid : nev;
  }
  function csatornaMind(h, eszkoz, targyalva = true) {
    if (!h) return csatornaSzamol(eszkoz, true);
    let valt = false;
    for (const e of h.eszkozok) if ((e.tipus === "switch" || e.tipus === "router") && e.portok.some((p) => p.logikai)) valt = csatornaSzamol(e, targyalva) || valt;
    return valt;
  }
  function targyalasIdozit(h, eszkoz) {
    if (h.ecIdozito) h.ora.lemond(h.ecIdozito);
    h.ecIdozito = h.ora.utemez(TARGYALAS_IDO, () => {
      h.ecIdozito = null;
      csatornaMind(h, eszkoz, true);
    });
  }
  function csatornaValtozott(eszkoz, { azonnal = false } = {}) {
    const h = eszkoz.halozat;
    csatornaMind(h, eszkoz, !h || azonnal);
    if (h && !azonnal) targyalasIdozit(h, eszkoz);
  }
  function csatornaPortValtozott(h, eszkoz, port3) {
    const tul = fizSzomszed(h, eszkoz, port3);
    if (!port3.csatorna && !(tul && tul.port.csatorna)) return;
    csatornaMind(h, eszkoz, false);
    targyalasIdozit(h, eszkoz);
  }
  function logikaiPort(eszkoz, port3) {
    if (!port3.csatornaBe || !port3.csatorna) return port3;
    return poKeres(eszkoz, port3.csatorna.po) || port3;
  }
  function hashAdat(keret2) {
    const mac = (m) => parseInt(String(m || "0").slice(-2), 16) || 0;
    const ip = (s) => s ? Number(String(s).split(".")[3]) || 0 : 0;
    const adat = keret2.adat || {};
    const l4 = adat.tcp || adat.udp || {};
    return {
      sm: mac(keret2.forrasMac),
      dm: mac(keret2.celMac),
      van3: keret2.tipus === "ipv4" && !!adat.forrasIp,
      si: ip(adat.forrasIp),
      di: ip(adat.celIp),
      sp: Number(l4.forrasPort) || 0,
      dp: Number(l4.celPort) || 0,
      van4: !!(adat.tcp || adat.udp)
    };
  }
  function hashErtek(sw, po, keret2) {
    const d = hashAdat(keret2);
    if (mt2(sw)) {
      const pol = po.bond.hash;
      let v = d.sm ^ d.dm;
      if (pol === "layer-2-and-3" && d.van3) v ^= d.si ^ d.di;
      if (pol === "layer-3-and-4" && d.van3) v = d.si ^ d.di ^ (d.van4 ? (d.sp ^ d.dp) & 255 : 0);
      return v;
    }
    const mod = sw.ecHash || ALAP_HASH;
    const ip = mod.includes("ip") && d.van3;
    const forras = ip ? d.si : d.sm;
    const cel = ip ? d.di : d.dm;
    if (mod === "src-mac" || mod === "src-ip") return forras;
    if (mod === "dst-mac" || mod === "dst-ip") return cel;
    return forras ^ cel;
  }
  function tagValaszt(eszkoz, po, keret2) {
    const tagok = po.tagok.map((n) => eszkoz.portok.find((p) => p.nev === n)).filter((p) => p && p.fent && !p.leallitva);
    if (!tagok.length) return null;
    if (tagok.length === 1) return tagok[0];
    if (mt2(eszkoz) && po.bond.mod === "broadcast") return tagok[0];
    const v = hashErtek(eszkoz, po, keret2);
    return tagok[mt2(eszkoz) ? v % tagok.length : (v & 7) % tagok.length];
  }
  function logikaiSzomszed(h, eszkoz, po) {
    for (const n of po.tagok) {
      const p = eszkoz.portok.find((x) => x.nev === n);
      if (!p || !p.fent) continue;
      const tul = fizSzomszed(h, eszkoz, p);
      if (tul) return { eszkoz: tul.eszkoz, port: logikaiPort(tul.eszkoz, tul.port) };
    }
    return null;
  }

  // src/modell/mikrotik.js
  var MODELL = "CRS326-24G-2S+";
  var ROS_VERZIO = "7.24";
  var KERETTIPUSOK = ["admit-all", "admit-only-untagged-and-priority-tagged", "admit-only-vlan-tagged"];
  function ujPort(tipus2, szam) {
    const nev = tipus2 + szam;
    return { nev, rovid: nev, tipus: tipus2, szam: String(szam), leallitva: false, fent: false, mac: "", komment: "" };
  }
  function ujHid(nev, mac) {
    return { nev, mac, vlanSzures: false, pvid: 1, kerettipus: "admit-all", bemenetiSzures: true, komment: "", letiltva: false };
  }
  function ujHidPort(interfesz, hid) {
    return { interfesz, hid, pvid: 1, kerettipus: "admit-all", bemenetiSzures: true, komment: "", letiltva: false };
  }
  function ujCrs326(b = {}) {
    const hostname = b.hostname || "MikroTik";
    const portok = [];
    for (let i = 1; i <= 24; i++) portok.push(ujPort("ether", i));
    for (let i = 1; i <= 2; i++) portok.push(ujPort("sfp-sfpplus", i));
    for (const p of portok) p.mac = macNevbol(`mikrotik:${hostname}:${p.nev}`);
    const sw = {
      tipus: "switch",
      gyarto: "mikrotik",
      modell: MODELL,
      hostname,
      felhasznalo: "admin",
      portok,
      hidak: [],
      hidPortok: [],
      hidVlanok: [],
      vlanIfek: [],
      ipCimek: [],
      macTabla: [],
      mac: portok[0].mac,
      // A RouterOS routol is (a switch-chip L3-képességét a szimulátor szoftveres routolásként modellezi):
      // a routermag mezői – ARP, statikus útvonalak – a Cisco-routeréval egyeznek (modell/router.js).
      arpTabla: {},
      ndTabla: {},
      /** /ip route: { dst, gateway, komment, letiltva } (az útvonal a statikus listából számolódik, lásd mtUtSzinkron) */
      mtUtak: [],
      statikus: [],
      statikus6: [],
      ipv6Routing: false,
      rip: null,
      ripng: {},
      ospf: null,
      ospf6: null,
      eigrp: null,
      eigrp6: null,
      bgp: null,
      cimListak: [],
      bgpPeldanyok: [],
      bgpKapcsolatok: [],
      debug: { rip: false, ripng: false },
      stp: ujStp("mikrotik")
    };
    if (b.gyari !== false) {
      const h = ujHid("bridge", portok[0].mac);
      h.komment = "defconf";
      h.adminMac = portok[0].mac;
      sw.hidak.push(h);
      for (const p of portok) sw.hidPortok.push({ ...ujHidPort(p.nev, "bridge"), komment: "defconf" });
      sw.ipCimek.push({ cim: "192.168.88.1", hossz: 24, interfesz: "bridge", komment: "defconf", letiltva: false });
    }
    return sw;
  }
  function mtUtSzinkron(r) {
    r.statikus = [];
    for (const u of r.mtUtak || []) {
      if (u.letiltva) continue;
      const [halozat, hossz] = u.dst.split("/");
      const e = { halozat, maszk: maszkSzoveg(Number(hossz)) };
      if (/^\d+\.\d+\.\d+\.\d+$/.test(u.gateway)) e.kovetkezo = u.gateway;
      else e.interfesz = u.gateway;
      r.statikus.push(e);
    }
  }
  function mtPort(sw, nev) {
    return sw.portok.find((p) => p.nev === nev);
  }
  function hidKeres(sw, nev) {
    return sw.hidak.find((h) => h.nev === nev);
  }
  function interfeszek(sw) {
    return [
      ...sw.portok.filter((p) => !p.logikai).map((p) => ({ nev: p.nev, fajta: "ether", elem: p })),
      ...sw.portok.filter((p) => p.logikai).map((p) => ({ nev: p.nev, fajta: "bond", elem: p })),
      ...sw.hidak.map((h) => ({ nev: h.nev, fajta: "bridge", elem: h })),
      ...sw.vlanIfek.map((v) => ({ nev: v.nev, fajta: "vlan", elem: v }))
    ];
  }
  function interfeszKeres(sw, nev) {
    return interfeszek(sw).find((i) => i.nev === nev) || null;
  }
  function vlanListaElemez(szoveg) {
    const ki = [];
    for (const resz of String(szoveg).split(",")) {
      const m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(resz.trim());
      if (!m) return null;
      const a = Number(m[1]);
      const b = m[2] !== void 0 ? Number(m[2]) : a;
      if (a < 1 || b > 4094 || b < a) return null;
      for (let v = a; v <= b; v++) if (!ki.includes(v)) ki.push(v);
    }
    return ki;
  }
  function sorVlanjai(sor2) {
    return vlanListaElemez(sor2.vlanok) || [];
  }
  function macSzoveg(mac) {
    return mac.toUpperCase().match(/.{2}/g).join(":");
  }
  function konfigMentes(sw) {
    const m = JSON.parse(JSON.stringify({
      hostname: sw.hostname,
      hidak: sw.hidak,
      hidPortok: sw.hidPortok,
      hidVlanok: sw.hidVlanok,
      vlanIfek: sw.vlanIfek,
      ipCimek: sw.ipCimek,
      mtUtak: sw.mtUtak
    }));
    m.portok = sw.portok.filter((p) => !p.logikai).map((p) => ({ nev: p.nev, leallitva: p.leallitva, komment: p.komment }));
    m.bondok = sw.portok.filter((p) => p.logikai).map((p) => ({ nev: p.nev, leallitva: p.leallitva, komment: p.komment, bond: JSON.parse(JSON.stringify(p.bond)) }));
    return m;
  }
  function konfigVisszaallit(sw, m) {
    sw.hostname = m.hostname;
    sw.hidak = m.hidak;
    sw.hidPortok = m.hidPortok;
    sw.hidVlanok = m.hidVlanok;
    sw.vlanIfek = m.vlanIfek;
    sw.ipCimek = m.ipCimek;
    sw.mtUtak = m.mtUtak || [];
    mtUtSzinkron(sw);
    const valtozott9 = [];
    if (m.bondok) {
      for (const p of sw.portok.filter((x) => !x.logikai)) p.csatorna = null;
      sw.portok = sw.portok.filter((p) => !p.logikai);
      for (const b of m.bondok) {
        const po = bondLetrehoz(sw, b.nev, {});
        po.leallitva = b.leallitva;
        po.komment = b.komment;
        po.bond = JSON.parse(JSON.stringify(b.bond));
        for (const n of po.bond.slaves) {
          const p = sw.portok.find((x) => x.nev === n && !x.logikai);
          if (p) p.csatorna = { po: po.nev };
        }
      }
      csatornaValtozott(sw, { azonnal: true });
    }
    for (const mp of m.portok) {
      const p = mtPort(sw, mp.nev);
      p.komment = mp.komment;
      if (p.leallitva !== mp.leallitva) {
        p.leallitva = mp.leallitva;
        valtozott9.push(p);
      }
    }
    sw.macTabla = [];
    return valtozott9;
  }

  // src/mag/hid.js
  var HID_MAC_ELETKOR = 3e5;
  function hidPortja(sw, interfesz) {
    return sw.hidPortok.find((hp) => hp.interfesz === interfesz && !hp.letiltva) || null;
  }
  function aktivTag(sw, hid, nev) {
    if (nev === hid.nev) return !hid.letiltva;
    const p = sw.portok.find((x) => x.nev === nev);
    return !!(p && p.fent && hidPortja(sw, nev) && hidPortja(sw, nev).hid === hid.nev);
  }
  function tagsag(sw, hid, vlan, { csakAktiv = false } = {}) {
    const cimkezett = [];
    const cimkezetlen = [];
    const hozza = (lista7, nev) => {
      if (!lista7.includes(nev) && (!csakAktiv || aktivTag(sw, hid, nev))) lista7.push(nev);
    };
    for (const s of sw.hidVlanok) {
      if (s.letiltva || s.hid !== hid.nev || !sorVlanjai(s).includes(vlan)) continue;
      for (const n of s.cimkezett) hozza(cimkezett, n);
      for (const n of s.cimkezetlen) if (!cimkezett.includes(n)) hozza(cimkezetlen, n);
    }
    for (const d of dinamikusTagok(sw, hid, vlan)) if (!cimkezett.includes(d)) hozza(cimkezetlen, d);
    return { cimkezett, cimkezetlen };
  }
  function dinamikusTagok(sw, hid, vlan) {
    const ki = [];
    if (hid.pvid === vlan && hid.kerettipus !== "admit-only-vlan-tagged") ki.push(hid.nev);
    for (const hp of sw.hidPortok) {
      if (hp.hid !== hid.nev || hp.letiltva) continue;
      if (hp.pvid === vlan && hp.kerettipus !== "admit-only-vlan-tagged") ki.push(hp.interfesz);
    }
    return ki;
  }
  function ismertVlanok(sw, hid) {
    const v = /* @__PURE__ */ new Set();
    for (const s of sw.hidVlanok) if (s.hid === hid.nev && !s.letiltva) for (const n of sorVlanjai(s)) v.add(n);
    v.add(hid.pvid);
    for (const hp of sw.hidPortok) if (hp.hid === hid.nev && !hp.letiltva) v.add(hp.pvid);
    return [...v].sort((a, b) => a - b);
  }
  function bemenetBeall(sw, hid, bemenet) {
    return bemenet === hid.nev ? hid : hidPortja(sw, bemenet);
  }
  function hidBe(sw, hid, bemenet, cimke) {
    if (!hid.vlanSzures) return { ok: true, vlan: null };
    const b = bemenetBeall(sw, hid, bemenet);
    if (cimke === void 0 && b.kerettipus === "admit-only-vlan-tagged") {
      return { ok: false, miert: `${bemenet}: csak címkés keretet fogad (frame-types=admit-only-vlan-tagged), ez pedig címke nélküli.` };
    }
    if (cimke !== void 0 && b.kerettipus === "admit-only-untagged-and-priority-tagged") {
      return { ok: false, miert: `${bemenet}: csak címke nélküli keretet fogad (frame-types=admit-only-untagged-and-priority-tagged), ez pedig ${cimke}-es címkével jött.` };
    }
    const vlan = cimke !== void 0 ? cimke : b.pvid;
    if (b.bemenetiSzures) {
      const t = tagsag(sw, hid, vlan);
      if (!t.cimkezett.includes(bemenet) && !t.cimkezetlen.includes(bemenet)) {
        return { ok: false, miert: `${bemenet} nem tagja a ${vlan}-es VLAN-nak (bemeneti szűrés), ezért ${sw.hostname} eldobta a keretet.` };
      }
    }
    return { ok: true, vlan };
  }
  function hidKi(sw, hid, vlan, kimenet, eredetiCimke) {
    if (vlan === null) return { ok: true, cimke: eredetiCimke };
    const t = tagsag(sw, hid, vlan);
    if (t.cimkezett.includes(kimenet)) return { ok: true, cimke: vlan };
    if (t.cimkezetlen.includes(kimenet)) return { ok: true, cimke: void 0 };
    return { ok: false };
  }
  function hidUzemmod(sw, port3) {
    const hp = hidPortja(sw, port3.nev);
    if (!hp) return "access";
    const hid = hidKeres(sw, hp.hid);
    if (!hid || !hid.vlanSzures) return "access";
    const trunk = sw.hidVlanok.some((s) => !s.letiltva && s.hid === hid.nev && s.cimkezett.includes(port3.nev));
    return trunk ? "trunk" : "access";
  }
  function hidMacTabla(sw) {
    const ido2 = sw.halozat ? sw.halozat.ora.ido : 0;
    sw.macTabla = (sw.macTabla || []).filter((b) => ido2 - b.ido < HID_MAC_ELETKOR);
    return sw.macTabla;
  }
  function macTanul2(sw, hid, vlan, mac, port3, ido2) {
    const t = hidMacTabla(sw);
    const v = vlan === null ? 0 : vlan;
    const b = t.find((x) => x.hid === hid.nev && x.vlan === v && x.mac === mac);
    if (b) {
      b.port = port3;
      b.ido = ido2;
    } else {
      t.push({ hid: hid.nev, vlan: v, mac, port: port3, ido: ido2 });
    }
  }
  function hidFogad(h, sw, port3, keret2) {
    if (keret2.tipus === "vtp") return;
    if (keret2.tipus === "stp") return stpFogad(h, sw, port3, keret2);
    if (stpHurok(sw, keret2)) return h.eldob(sw, port3, keret2, `Hurok: ugyanaz a keret már többször áthaladt a(z) ${sw.hostname} switchen (szórási vihar) – a szimulátor megszakította.`);
    const hp = hidPortja(sw, port3.nev);
    if (!hp) return h.eldob(sw, port3, keret2, `${port3.nev} nincs egyetlen bridge-ben sem, ezért ${sw.hostname} nem továbbítja a keretet.`);
    const hid = hidKeres(sw, hp.hid);
    if (!hid || hid.letiltva) return h.eldob(sw, port3, keret2, `A(z) ${hp.hid} bridge le van tiltva.`);
    const be = hidBe(sw, hid, port3.nev, keret2.vlan);
    if (!be.ok) return h.eldob(sw, port3, keret2, be.miert);
    const stpAll = stpAllapot(sw, port3, be.vlan);
    if (stpAll !== "fwd") {
      if (stpAll === "lrn" && keret2.forrasMac !== SZORAS) macTanul2(sw, hid, be.vlan, keret2.forrasMac, port3.nev, h.ora.ido);
      return h.eldob(sw, port3, keret2, `A(z) ${port3.nev} port STP-állapota most ${stpAll === "lrn" ? "learning (csak a MAC-címeket tanulja)" : "blokkolt"}, ezért nem továbbít adatkeretet.`);
    }
    tovabbit(h, sw, hid, port3.nev, be.vlan, keret2);
  }
  function tovabbit(h, sw, hid, forras, vlan, keret2) {
    if (forras !== hid.nev && keret2.forrasMac !== SZORAS) macTanul2(sw, hid, vlan, keret2.forrasMac, forras, h.ora.ido);
    const v = vlan === null ? 0 : vlan;
    let celok;
    if (keret2.celMac === hid.mac) {
      celok = [hid.nev];
    } else {
      const ismert = keret2.celMac !== SZORAS && hidMacTabla(sw).find((b) => b.hid === hid.nev && b.vlan === v && b.mac === keret2.celMac);
      if (ismert) {
        if (ismert.port === forras) return;
        celok = [ismert.port];
      } else {
        celok = [hid.nev, ...sw.hidPortok.filter((hp) => hp.hid === hid.nev && !hp.letiltva).map((hp) => hp.interfesz)].filter((n) => n !== forras);
      }
    }
    for (const cel of celok) {
      const ki = hidKi(sw, hid, vlan, cel, keret2.vlan);
      if (!ki.ok) continue;
      if (cel === hid.nev) {
        cpuFogad(h, sw, hid, ki.cimke, keret2);
        continue;
      }
      const p = sw.portok.find((x) => x.nev === cel);
      if (!p || !p.fent || stpAllapot(sw, p, vlan) !== "fwd") continue;
      h.kuld(sw, p, { ...keret2, vlan: ki.cimke });
    }
  }
  function l3Kapcsolat(sw, ifNev) {
    const hid = hidKeres(sw, ifNev);
    if (hid) return hid.letiltva ? null : { hid, cimke: void 0 };
    const v = sw.vlanIfek.find((x) => x.nev === ifNev);
    if (!v || v.letiltva) return null;
    const szulo = hidKeres(sw, v.interfesz);
    if (!szulo || szulo.letiltva) return null;
    return { hid: szulo, cimke: v.vlanId };
  }
  function sajatVegpontok(sw) {
    return l3Portok(sw).filter((p) => p.virtualis && p.fent).map((p) => ({ ip: p.ip, ifNev: p.nev, mac: p.mac }));
  }
  function cpuFogad(h, sw, hid, cimke, keret2) {
    let ifNev = hid.nev;
    if (cimke !== void 0) {
      const v = sw.vlanIfek.find((x) => !x.letiltva && x.interfesz === hid.nev && x.vlanId === cimke);
      if (!v) return;
      ifNev = v.nev;
    }
    const p = l3Portok(sw).find((x) => x.nev === ifNev);
    if (p) routerFogad(h, sw, p, { ...keret2, vlan: void 0 });
  }
  function cpuKuld(sw, ifNev, keret2) {
    const h = sw.halozat;
    if (!h) return;
    const k = l3Kapcsolat(sw, ifNev);
    if (!k) return;
    const be = hidBe(sw, k.hid, k.hid.nev, k.cimke);
    if (!be.ok) return;
    tovabbit(h, sw, k.hid, k.hid.nev, be.vlan, { ...keret2, vlan: k.cimke });
  }
  function elarasztas(h, kezdo) {
    const pc = [];
    const cpu = [];
    const latott = /* @__PURE__ */ new Set();
    const sor2 = [];
    const kuldPortrol = (eszkoz, port3, cimke) => {
      if (!port3.fent) return;
      const tul = h.szomszed(eszkoz, port3);
      if (tul) sor2.push({ eszkoz: tul.eszkoz, port: tul.port, cimke });
    };
    const hidban = (sw, hid, forras, vlan, eredetiCimke) => {
      const tagok = [hid.nev, ...sw.hidPortok.filter((hp) => hp.hid === hid.nev && !hp.letiltva).map((hp) => hp.interfesz)];
      for (const cel of tagok) {
        if (cel === forras) continue;
        const ki = hidKi(sw, hid, vlan, cel, eredetiCimke);
        if (!ki.ok) continue;
        if (cel === hid.nev) {
          let ifNev = hid.nev;
          if (ki.cimke !== void 0) {
            const v = sw.vlanIfek.find((x) => !x.letiltva && x.interfesz === hid.nev && x.vlanId === ki.cimke);
            if (!v) continue;
            ifNev = v.nev;
          }
          cpu.push({ sw, ifNev });
          continue;
        }
        const p = sw.portok.find((x) => x.nev === cel);
        if (p) kuldPortrol(sw, p, ki.cimke);
      }
    };
    if (kezdo.hid) {
      const be = hidBe(kezdo.sw, kezdo.hid, kezdo.hid.nev, kezdo.cimke);
      if (be.ok) hidban(kezdo.sw, kezdo.hid, kezdo.hid.nev, be.vlan, kezdo.cimke);
    } else {
      kuldPortrol(kezdo.eszkoz, kezdo.port, void 0);
    }
    while (sor2.length) {
      const { eszkoz, port: port3, cimke } = sor2.shift();
      const kulcs5 = `${eszkoz.hostname}|${port3.nev}|${cimke}`;
      if (latott.has(kulcs5) || !port3.fent) continue;
      latott.add(kulcs5);
      if (eszkoz.tipus === "pc") {
        if (cimke === void 0 && !pc.includes(eszkoz)) pc.push(eszkoz);
        continue;
      }
      if (eszkoz.gyarto !== "mikrotik") continue;
      const hp = hidPortja(eszkoz, port3.nev);
      if (!hp) continue;
      const hid = hidKeres(eszkoz, hp.hid);
      if (!hid || hid.letiltva) continue;
      const be = hidBe(eszkoz, hid, port3.nev, cimke);
      if (be.ok) hidban(eszkoz, hid, port3.nev, be.vlan, cimke);
    }
    return { pc, cpu };
  }
  function kezelhetoE(h, pc, sw, ip) {
    if (!pc.ip || !pc.maszk || !pc.portok[0].fent) return false;
    const ep = sajatVegpontok(sw).find((x) => x.ip === ip);
    if (!ep) return false;
    const hossz = sw.ipCimek.find((x) => x.cim === ip && x.interfesz === ep.ifNev).hossz;
    const maszkHossz = pc.maszk.split(".").reduce((a, o) => a + (Number(o) >>> 0).toString(2).replace(/0/g, "").length, 0);
    if (halozatSzam(ipSzam(pc.ip), maszkHossz) !== halozatSzam(ipSzam(ip), maszkHossz)) return false;
    if (halozatSzam(ipSzam(pc.ip), hossz) !== halozatSzam(ipSzam(ip), hossz)) return false;
    const oda = elarasztas(h, { eszkoz: pc, port: pc.portok[0] });
    if (!oda.cpu.some((c) => c.sw === sw && c.ifNev === ep.ifNev)) return false;
    const k = l3Kapcsolat(sw, ep.ifNev);
    const vissza = elarasztas(h, { sw, hid: k.hid, cimke: k.cimke });
    return vissza.pc.includes(pc);
  }

  // src/modell/router.js
  var ALAP_ROUTER_HOSTNAME = "Router";
  var ROUTER_ROVID = { GigabitEthernet: "Gi", Serial: "Se", Loopback: "Lo" };
  var LOOPBACK_MAX = 99;
  function ujOspfPort() {
    return { folyamat: null, terulet: null, koltseg: null, prioritas: 1, halozatTipus: "", hello: null, dead: null, hitelesites: "", kulcsok: {}, jelszo: "" };
  }
  function ujPort2(hostname, tipus2, szam) {
    return ujRouterPort(hostname, tipus2, szam, tipus2 + szam, ROUTER_ROVID[tipus2] + szam);
  }
  function ujRouterPort(hostname, tipus2, szam, nev, rovid8) {
    return {
      nev,
      rovid: rovid8,
      tipus: tipus2,
      szam,
      leallitva: tipus2 !== "Loopback",
      fent: false,
      mac: macNevbol(`router:${hostname}:${nev}`),
      ip: "",
      maszk: "",
      ipv6: [],
      linkLocal: "",
      ipv6Be: false,
      ripng: "",
      ripngAlap: "",
      eigrp6: null,
      ospf: ujOspfPort(),
      ospf6: ujOspfPort(),
      mtu: null,
      mtu6: null,
      leiras: "",
      /** ip access-group … in / out: a bejövő és a kimenő ACL neve (számozottnál a szám szövegként; '' = nincs) */
      aclBe: "",
      aclKi: "",
      /** zone-member security …: melyik ZBF-zónában van ('' = egyikben sem) */
      zona: ""
    };
  }
  function ujRip() {
    return {
      verzio: null,
      halozatok: [],
      passziv: [],
      autoSummary: true,
      alapUtvonal: false,
      idozitok: { frissites: 30, ervenytelen: 180, visszatartas: 180, torles: 240 }
    };
  }
  function ujOspf(folyamat) {
    return { folyamat, routerId: "", halozatok: [], passziv: [], passzivAlap: false, nemPassziv: [], referencia: 100, alapUtvonal: "", maxUtak: 4 };
  }
  function ujEigrp(as, csalad2 = 4) {
    return {
      as,
      routerId: "",
      halozatok: [],
      passziv: [],
      passzivAlap: false,
      nemPassziv: [],
      autoSummary: true,
      leallitva: csalad2 === 6,
      maxUtak: 4
    };
  }
  function ujBgp(as) {
    return { as, routerId: "", szomszedok: [], halozatok: [], naplo: true };
  }
  function ujRouter4331(b = {}) {
    const hostname = b.hostname || ALAP_ROUTER_HOSTNAME;
    const portok = [];
    for (let i = 0; i <= 2; i++) portok.push(ujPort2(hostname, "GigabitEthernet", `0/0/${i}`));
    for (let i = 0; i <= 1; i++) portok.push(ujPort2(hostname, "Serial", `0/1/${i}`));
    return {
      tipus: "router",
      modell: "ISR4331",
      hostname,
      portok,
      /** IPv4 ARP-gyorstár: ip → { mac, port, ido } */
      arpTabla: {},
      /** IPv6-szomszédok (ND): cím (normál alak) → { mac, port, ido } */
      ndTabla: {},
      /** ip route: { halozat, maszk, kovetkezo?, interfesz? } (szövegként) */
      statikus: [],
      /** ipv6 route: { prefix: 'X::/n', kovetkezo?, interfesz? } */
      statikus6: [],
      ipv6Routing: false,
      /** @type {RipBeallitas|null} */
      rip: null,
      /** RIPng-folyamatok: név → {} (a beállítások az interfészeken vannak) */
      ripng: {},
      /** @type {OspfBeallitas|null} router ospf N */
      ospf: null,
      /** @type {OspfBeallitas|null} ipv6 router ospf N */
      ospf6: null,
      /** @type {EigrpBeallitas|null} router eigrp AS */
      eigrp: null,
      /** @type {EigrpBeallitas|null} ipv6 router eigrp AS */
      eigrp6: null,
      /** @type {BgpBeallitas|null} router bgp AS */
      bgp: null,
      /**
       * Hozzáférési listák (access-list N …, ip access-list standard|extended NÉV): név → { tipus: 'standard'|'extended',
       * szamozott, sorok: [ACE] } – az ACE leírása: mag/tuzfal.js
       */
      acl: {},
      /** Zone-Based Firewall: { zonak, osztalyok (class-map type inspect), szabalyzatok (policy-map type inspect), parok (zone-pair) } – null = nincs */
      zbf: null,
      /** line vty 0 4: access-class (a bejelentkezők szűrése) és transport input ('all' | 'none' | 'telnet' | 'ssh' | 'telnet ssh') */
      vty: { accessClass: "", transport: "all" },
      /** debug ip rip, debug ipv6 rip, debug ip|ipv6 ospf hello/adj, debug eigrp packets/neighbors, debug ip eigrp */
      debug: {
        rip: false,
        ripng: false,
        ospfHello: false,
        ospfAdj: false,
        ospf6Hello: false,
        ospf6Adj: false,
        eigrp: false,
        eigrpCsomag: false,
        eigrpSzomszed: false,
        bgp: false,
        bgpUpdate: false
      }
    };
  }
  function routerPort(r, nev) {
    return r.portok.find((p) => p.nev === nev) || r.sviK && r.sviK.find((p) => p.nev === nev);
  }
  function loopbackLetrehoz(r, szam) {
    const nev = `Loopback${szam}`;
    let p = routerPort(r, nev);
    if (!p) {
      p = ujPort2(r.hostname, "Loopback", String(szam));
      p.fent = true;
      r.portok.push(p);
      r.portok.sort(portSorrend);
    }
    return p;
  }
  var TIPUS_SORREND = { GigabitEthernet: 0, Serial: 1, Loopback: 2 };
  function portSorrend(a, b) {
    if (a.tipus !== b.tipus) return TIPUS_SORREND[a.tipus] - TIPUS_SORREND[b.tipus];
    const x = a.szam.split("/").map(Number);
    const y = b.szam.split("/").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  }
  function routerPortTipusok(r) {
    const e = {};
    for (const p of r.portok) if (p.tipus !== "Loopback") (e[p.tipus] = e[p.tipus] || []).push(p.szam);
    e.Loopback = [];
    for (let i = 0; i <= LOOPBACK_MAX; i++) e.Loopback.push(String(i));
    return e;
  }

  // src/mag/l3.js
  function l3Mezok() {
    return {
      ip: "",
      maszk: "",
      ipv6: [],
      linkLocal: "",
      ipv6Be: false,
      ripng: "",
      ripngAlap: "",
      eigrp6: null,
      ospf: ujOspfPort(),
      ospf6: ujOspfPort(),
      mtu: null,
      mtu6: null,
      leiras: ""
    };
  }
  function l3PortKeszit(p) {
    if (!p.ipv6) {
      const m = l3Mezok();
      for (const k of Object.keys(m)) if (!(k in p)) p[k] = m[k];
    }
    return p;
  }
  function l3Portok(r) {
    if (r.tipus !== "switch") return r.portok;
    if (r.gyarto === "mikrotik") return mtL3Portok(r);
    if (!r.l3) return [];
    return [...r.portok.filter((p) => p.routed), ...r.sviK];
  }
  function tovabbitE(r) {
    return r.ipRouting !== false;
  }
  function routoltPortE(sw, port3) {
    if (sw.gyarto === "mikrotik") return !port3.virtualis && l3Portok(sw).includes(port3);
    return !!(sw.l3 && port3.routed);
  }
  function sviFent(sw, svi) {
    if (!vlanAktiv(sw, svi.vlan)) return false;
    return sw.portok.some((q) => !q.routed && !q.leallitva && q.fent && portTagja(sw, q, svi.vlan));
  }
  function ujSvi(sw, vlan) {
    const p = {
      nev: `Vlan${vlan}`,
      rovid: `Vl${vlan}`,
      tipus: "Vlan",
      szam: String(vlan),
      vlan,
      virtualis: true,
      leallitva: vlan === 1,
      mac: sw.mac,
      ...l3Mezok()
    };
    Object.defineProperty(p, "fent", { get: () => sviFent(sw, p), enumerable: false, configurable: true });
    p.kuld = (keret2) => sviKuld(sw.halozat, sw, p, keret2);
    return p;
  }
  function sviKeres(sw, vlan) {
    return (sw.sviK || []).find((s) => s.vlan === vlan) || null;
  }
  function sviLetrehoz(sw, vlan) {
    let s = sviKeres(sw, vlan);
    if (!s) {
      s = ujSvi(sw, vlan);
      sw.sviK.push(s);
      sw.sviK.sort((a, b) => a.vlan - b.vlan);
    }
    return s;
  }
  var mtVirtualisak = /* @__PURE__ */ new WeakMap();
  function mtVirtualisPort(sw, nev, tipus2) {
    const p = {
      nev,
      rovid: nev,
      tipus: tipus2,
      szam: "",
      virtualis: true,
      leallitva: false,
      ...l3Mezok()
    };
    Object.defineProperty(p, "fent", { get: () => !!l3Kapcsolat(sw, nev), enumerable: false, configurable: true });
    Object.defineProperty(p, "mac", { get: () => {
      const k = l3Kapcsolat(sw, nev);
      return k ? k.hid.mac : "";
    }, enumerable: false, configurable: true });
    p.kuld = (keret2) => cpuKuld(sw, nev, keret2);
    return p;
  }
  function mtL3Portok(sw) {
    let tar = mtVirtualisak.get(sw);
    if (!tar) mtVirtualisak.set(sw, tar = /* @__PURE__ */ new Map());
    const ki = [];
    const hasznalt = /* @__PURE__ */ new Set();
    for (const c of sw.ipCimek || []) {
      if (c.letiltva || hasznalt.has(c.interfesz)) continue;
      const fiz = sw.portok.find((p2) => p2.nev === c.interfesz);
      let p = null;
      if (fiz) {
        if (hidPortja(sw, fiz.nev)) continue;
        p = l3PortKeszit(fiz);
      } else {
        const fajta2 = sw.hidak.some((h) => h.nev === c.interfesz) ? "bridge" : sw.vlanIfek.some((v) => v.nev === c.interfesz) ? "vlan" : null;
        if (!fajta2) continue;
        p = tar.get(c.interfesz);
        if (!p) tar.set(c.interfesz, p = mtVirtualisPort(sw, c.interfesz, fajta2));
      }
      p.ip = c.cim;
      p.maszk = maszkSzoveg(c.hossz);
      hasznalt.add(c.interfesz);
      ki.push(p);
    }
    for (const q of sw.portok) {
      if (!hasznalt.has(q.nev) && q.ip) {
        q.ip = "";
        q.maszk = "";
      }
    }
    for (const nev of [...tar.keys()]) if (!hasznalt.has(nev)) tar.delete(nev);
    return ki;
  }

  // src/modell/switch.js
  var ALAP_HOSTNAME = "Switch";
  function gyariVlanok() {
    return {
      1: { nev: "default", gyari: true, tamogatott: true },
      1002: { nev: "fddi-default", gyari: true, tamogatott: false },
      1003: { nev: "token-ring-default", gyari: true, tamogatott: false },
      1004: { nev: "fddinet-default", gyari: true, tamogatott: false },
      1005: { nev: "trnet-default", gyari: true, tamogatott: false }
    };
  }
  var ROVID_TIPUSNEV = { FastEthernet: "Fa", GigabitEthernet: "Gi" };
  function ujPort3(tipus2, szam) {
    return {
      nev: tipus2 + szam,
      rovid: ROVID_TIPUSNEV[tipus2] + szam,
      tipus: tipus2,
      szam,
      leallitva: false,
      accessVlan: 1,
      mod: "dinamikus-auto",
      nativVlan: 1,
      fent: false
    };
  }
  function ujSwitch2960(beallitasok = {}) {
    const portok = [];
    for (let i = 1; i <= 24; i++) portok.push(ujPort3("FastEthernet", `0/${i}`));
    for (let i = 1; i <= 2; i++) portok.push(ujPort3("GigabitEthernet", `0/${i}`));
    return {
      tipus: "switch",
      modell: "2960-24",
      hostname: beallitasok.hostname || ALAP_HOSTNAME,
      vtpMod: "server",
      vlanok: gyariVlanok(),
      portok,
      macTabla: [],
      mac: macNevbol("switch:" + (beallitasok.hostname || ALAP_HOSTNAME)),
      vtpTartomany: "",
      vtpJelszo: "",
      vtpVerzio: 1,
      vtpRevizio: 0,
      vtpModositva: null,
      vtpMd5Hiba: null,
      stp: ujStp("cisco")
    };
  }
  function ujSwitch3560(beallitasok = {}) {
    const sw = ujSwitch2960(beallitasok);
    sw.modell = "3560-24";
    sw.l3 = true;
    sw.ipRouting = false;
    sw.sviK = [];
    Object.assign(sw, {
      arpTabla: {},
      ndTabla: {},
      statikus: [],
      statikus6: [],
      ipv6Routing: false,
      rip: null,
      ripng: {},
      ospf: null,
      ospf6: null,
      eigrp: null,
      eigrp6: null,
      bgp: null,
      debug: { rip: false, ripng: false }
    });
    for (const p of sw.portok) {
      p.routed = false;
      p.encapsulation = "";
      p.mac = macNevbol(`switch:${sw.hostname}:${p.nev}`);
      l3PortKeszit(p);
    }
    sviLetrehoz(sw, 1);
    return sw;
  }
  function portKeres(sw, nev) {
    return sw.portok.find((p) => p.nev === nev) || sw.sviK && sw.sviK.find((s) => s.nev === nev);
  }
  function portTipusok(sw) {
    const eredmeny = {};
    for (const p of sw.portok) {
      if (p.logikai) continue;
      (eredmeny[p.tipus] = eredmeny[p.tipus] || []).push(p.szam);
    }
    eredmeny["Port-channel"] = Array.from({ length: sw.l3 ? 48 : 6 }, (_, i) => String(i + 1));
    return eredmeny;
  }
  function alapVlanNev(szam) {
    return "VLAN" + String(szam).padStart(4, "0");
  }

  // src/gyartok/ios/parancsok/alap.js
  var SZO = {
    no: { szo: "no", sugo: "Parancs visszavonása, alapérték visszaállítása" }
  };
  function kijelentkezes(ctx) {
    ctx.kiir("", `${ctx.eszkoz.hostname} con0 is now available`, "", "", "", "", "", "Press RETURN to get started.", "");
    ctx.modValt("felhasznalo");
    ctx.kerdez("", () => {
    });
  }
  function konfigBe(ctx) {
    ctx.kiir("Enter configuration commands, one per line.  End with CNTL/Z.");
    ctx.modValt("konfig");
  }
  function ervenyesGepnev(nev) {
    return /^[A-Za-z][\x21-\x7e]*$/.test(nev);
  }
  var alapParancsok = [
    // ---------- felhasználói és privilegizált mód ----------
    {
      modok: ["felhasznalo", "priv"],
      szavak: [{ szo: "enable", sugo: "Belépés privilegizált (rendszergazdai) módba" }],
      vegrehajt(ctx) {
        if (ctx.mod === "felhasznalo") ctx.modValt("priv");
      }
    },
    {
      modok: ["priv"],
      szavak: [{ szo: "disable", sugo: "Vissza a felhasználói módba" }],
      vegrehajt(ctx) {
        ctx.modValt("felhasznalo");
      }
    },
    {
      modok: ["felhasznalo", "priv"],
      szavak: [{ szo: "exit", sugo: "Kilépés az eszközről (a munkamenet bezárása)" }],
      vegrehajt: kijelentkezes
    },
    {
      modok: ["felhasznalo", "priv"],
      szavak: [{ szo: "logout", sugo: "Kilépés az eszközről (ugyanaz, mint az exit)" }],
      vegrehajt: kijelentkezes
    },
    {
      modok: ["priv"],
      szavak: [
        { szo: "configure", sugo: "Belépés konfigurációs módba" },
        { szo: "terminal", sugo: "Beállítás innen, a parancssorból" }
      ],
      vegrehajt: konfigBe
    },
    {
      // Csak „configure”: az eszköz megkérdezi, honnan jön a konfiguráció.
      modok: ["priv"],
      szavak: [{ szo: "configure", sugo: "Belépés konfigurációs módba" }],
      vegrehajt(ctx) {
        ctx.kerdez("Configuring from terminal, memory, or network [terminal]? ", (valasz, c) => {
          const v = valasz.trim().toLowerCase();
          if (v === "" || "terminal".startsWith(v)) konfigBe(c);
          else if ("memory".startsWith(v) || "network".startsWith(v)) c.kiir("[Szimulátor] Ez a lehetőség a szimulátorban még nincs meg.");
          else c.kiir('?Must be "terminal", "memory" or "network"');
        });
      }
    },
    // ---------- konfigurációs módok ----------
    {
      modok: ["konfig"],
      szavak: [{ szo: "exit", sugo: "Kilépés a konfigurációs módból" }],
      vegrehajt(ctx) {
        ctx.modValt("priv");
      }
    },
    {
      modok: ALMODOK,
      szavak: [{ szo: "exit", sugo: "Kilépés ebből az almódból (vissza a konfigurációs módba)" }],
      vegrehajt(ctx) {
        ctx.modValt("konfig");
      }
    },
    {
      modok: KONFIG_MODOK,
      szavak: [{ szo: "end", sugo: "Kilépés a konfigurációból, vissza a privilegizált módba" }],
      vegrehajt(ctx) {
        ctx.modValt("priv");
      }
    },
    {
      modok: KONFIG_MODOK,
      szavak: [{ szo: "do", sugo: "Privilegizált módú parancs futtatása (pl. do show vlan brief)" }, { tovabb: "priv" }]
    },
    {
      modok: ["konfig"],
      szavak: [
        { szo: "hostname", sugo: "Az eszköz nevének beállítása" },
        { param: "szo", kulcs: "nev", sugo: "Az eszköz új neve" }
      ],
      vegrehajt(ctx, { nev }) {
        if (!ervenyesGepnev(nev)) {
          ctx.kiir("% Hostname contains one or more illegal characters.");
          return;
        }
        ctx.eszkoz.hostname = nev.slice(0, 63);
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, { szo: "hostname", sugo: "Az eszköz nevének visszaállítása az alapértékre" }],
      vegrehajt(ctx) {
        ctx.eszkoz.hostname = ALAP_HOSTNAME;
      }
    }
  ];

  // src/gyartok/ios/parancsok/vlan.js
  var VLAN_SZO = { szo: "vlan", sugo: "VLAN létrehozása vagy szerkesztése" };
  var VLAN_SZAM = { param: "szam", kulcs: "vlan", min: 1, max: 4094, sugo: "A VLAN száma" };
  var KITERJESZTETT_TOL = 1006;
  function kliensTiltas(ctx) {
    if (ctx.eszkoz.vtpMod !== "client") return false;
    ctx.kiir("VTP VLAN configuration not allowed when device is in CLIENT mode.");
    return true;
  }
  var vlanParancsok = [
    {
      modok: ["konfig"],
      szavak: [VLAN_SZO, VLAN_SZAM],
      vegrehajt(ctx, { vlan }) {
        const sw = ctx.eszkoz;
        if (kliensTiltas(ctx)) return;
        if (vlan >= KITERJESZTETT_TOL && sw.vtpMod !== "transparent") {
          ctx.kiir("Extended VLAN(s) not allowed in current VTP mode.", "%Failed to commit extended VLAN(s) changes.");
          return;
        }
        if (!sw.vlanok[vlan]) {
          sw.vlanok[vlan] = { nev: alapVlanNev(vlan), gyari: false, tamogatott: true };
          vtpVlanValtozas(sw);
        }
        ctx.modValt("konfig-vlan", { vlan });
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, { szo: "vlan", sugo: "VLAN törlése" }, VLAN_SZAM],
      vegrehajt(ctx, { vlan }) {
        const sw = ctx.eszkoz;
        if (kliensTiltas(ctx)) return;
        const v = sw.vlanok[vlan];
        if (v && v.gyari) {
          ctx.kiir(`%Default VLAN ${vlan} may not be deleted.`);
          return;
        }
        if (!v) return;
        delete sw.vlanok[vlan];
        vtpVlanValtozas(sw);
      }
    },
    {
      modok: ["konfig-vlan"],
      szavak: [
        { szo: "name", sugo: "A VLAN nevének megadása" },
        { param: "szo", kulcs: "nev", maxHossz: 32, sugo: "A VLAN neve (legfeljebb 32 karakter, szóköz nélkül)" }
      ],
      vegrehajt(ctx, { nev }) {
        const szam = ctx.kontextus.vlan;
        const v = ctx.eszkoz.vlanok[szam];
        if (v.gyari) {
          ctx.kiir(`%Default VLAN ${szam} may not have its name changed.`);
          return;
        }
        if (v.nev === nev) return;
        v.nev = nev;
        vtpVlanValtozas(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig-vlan"],
      szavak: [SZO.no, { szo: "name", sugo: "A VLAN nevének visszaállítása (VLANxxxx)" }],
      vegrehajt(ctx) {
        const szam = ctx.kontextus.vlan;
        const v = ctx.eszkoz.vlanok[szam];
        if (!v.gyari && v.nev !== alapVlanNev(szam)) {
          v.nev = alapVlanNev(szam);
          vtpVlanValtozas(ctx.eszkoz);
        }
      }
    }
  ];

  // src/mag/vegpont.js
  var ARP_VARAKOZAS = 3e3;
  var PING_VARAKOZAS = 4e3;
  var ALAP_TTL = 128;
  var TCP_VARAKOZAS = 1e4;
  var TCP_NYITVA = 6e4;
  var DNS_VARAKOZAS = 2e3;
  var ELSO_KLIENS_PORT = 49152;
  var belso6 = /* @__PURE__ */ new WeakMap();
  function allapot2(pc) {
    let a = belso6.get(pc);
    if (!a) {
      belso6.set(pc, a = {
        arpVarok: /* @__PURE__ */ new Map(),
        ndVarok: /* @__PURE__ */ new Map(),
        pingVarok: /* @__PURE__ */ new Map(),
        kovetkezoSorszam: 1,
        tcpVarok: /* @__PURE__ */ new Map(),
        udpVarok: /* @__PURE__ */ new Map(),
        kovetkezoPort: ELSO_KLIENS_PORT,
        dnsAzon: 1
      });
    }
    return a;
  }
  function nic(pc) {
    return pc.portok[0];
  }
  function kuld4(h, pc, keret2) {
    h.kuld(pc, nic(pc), { azon: ujKeretAzon(), forrasMac: pc.mac, ...keret2 });
  }
  function vanIp(pc) {
    return !!pc.ip && !!pc.maszk;
  }
  function vanIpv6(pc) {
    return !!pc.ipv6;
  }
  function pcLinkLocal(pc) {
    return ipv6Szoveg(eui64LinkLocal(pc.mac));
  }
  function kovetkezoUgras(pc, celIp) {
    if (celIp.includes(":")) return kovetkezoUgras6(pc, celIp);
    if (egyHalozat(pc.ip, celIp, pc.maszk)) return celIp;
    if (pc.atjaro && egyHalozat(pc.ip, pc.atjaro, pc.maszk)) return pc.atjaro;
    return null;
  }
  function kovetkezoUgras6(pc, cel) {
    const c = ipv6Elemez(cel);
    if (linkLocalE(c)) return cel;
    if (pc.ipv6 && ipv6EgyHalozat(ipv6Elemez(pc.ipv6), c, pc.ipv6Hossz || 64)) return cel;
    return pc.ipv6Atjaro || null;
  }
  function sajat62(pc, cim2) {
    return cim2 === pc.ipv6 || cim2 === pcLinkLocal(pc);
  }
  function arpFelold(h, pc, ip, cb) {
    if (ip.includes(":")) return ndFelold(h, pc, ip, cb);
    const b = pc.arpTabla[ip];
    if (b) return cb(b.mac);
    const a = allapot2(pc);
    const var_ = a.arpVarok.get(ip);
    if (var_) {
      var_.cbk.push(cb);
      return;
    }
    const uj = { cbk: [cb], idozito: null };
    a.arpVarok.set(ip, uj);
    uj.idozito = h.ora.utemez(ARP_VARAKOZAS, () => {
      a.arpVarok.delete(ip);
      for (const f of uj.cbk) f(null);
    });
    kuld4(h, pc, {
      celMac: SZORAS,
      tipus: "arp",
      adat: { muvelet: "keres", kuldoMac: pc.mac, kuldoIp: pc.ip, celMac: "000000000000", celIp: ip }
    });
  }
  function ndFelold(h, pc, cim2, cb) {
    const b = pc.ndTabla[cim2];
    if (b) return cb(b.mac);
    const a = allapot2(pc);
    const var_ = a.ndVarok.get(cim2);
    if (var_) {
      var_.cbk.push(cb);
      return;
    }
    const uj = { cbk: [cb], idozito: null };
    a.ndVarok.set(cim2, uj);
    uj.idozito = h.ora.utemez(ARP_VARAKOZAS, () => {
      a.ndVarok.delete(cim2);
      for (const f of uj.cbk) f(null);
    });
    const sn = solicitedNode(ipv6Elemez(cim2));
    kuld4(h, pc, {
      celMac: ipv6CsoportMac(sn),
      tipus: "ipv6",
      adat: { forras: pcLinkLocal(pc), cel: ipv6Szoveg(sn), hop: 255, protokoll: "icmpv6", icmp: { tipus: "ns", cel: cim2 }, keses: 0 }
    });
  }
  function arpTanul(h, pc, ip, mac) {
    pc.arpTabla[ip] = { mac, ido: h.ora.ido };
    const a = allapot2(pc);
    const var_ = a.arpVarok.get(ip);
    if (var_) {
      a.arpVarok.delete(ip);
      h.ora.lemond(var_.idozito);
      for (const f of var_.cbk) f(mac);
    }
  }
  function ndTanul2(h, pc, cim2, mac) {
    pc.ndTabla[cim2] = { mac, ido: h.ora.ido };
    const a = allapot2(pc);
    const var_ = a.ndVarok.get(cim2);
    if (var_) {
      a.ndVarok.delete(cim2);
      h.ora.lemond(var_.idozito);
      for (const f of var_.cbk) f(mac);
    }
  }
  function ipKuld(h, pc, celIp, adat, hibaCb) {
    const v6 = celIp.includes(":");
    const ugras = kovetkezoUgras(pc, celIp);
    if (!ugras) return hibaCb && hibaCb("nincs-ut");
    arpFelold(h, pc, ugras, (mac) => {
      if (!mac) return hibaCb && hibaCb("arp");
      if (v6) {
        const forras = linkLocalE(ipv6Elemez(celIp)) ? pcLinkLocal(pc) : pc.ipv6;
        kuld4(h, pc, { celMac: mac, tipus: "ipv6", adat: { forras, cel: celIp, hop: ALAP_TTL, keses: 0, ...adat } });
      } else {
        kuld4(h, pc, { celMac: mac, tipus: "ipv4", adat: { forrasIp: pc.ip, celIp, ttl: ALAP_TTL, keses: 0, ...adat } });
      }
    });
  }
  function egyPing(h, pc, celIp, cb, { ttl = ALAP_TTL } = {}) {
    const v6 = celIp.includes(":");
    const cel = v6 ? ipv6Normal(celIp) : celIp;
    if (!nic(pc).fent) return cb({ fajta: "hiba" });
    if (v6) {
      if (!cel) return cb({ fajta: "hiba" });
      if (sajat62(pc, cel)) return cb({ fajta: "valasz", ttl: ALAP_TTL, keses: 0 });
      if (!vanIpv6(pc) && !linkLocalE(ipv6Elemez(cel))) return cb({ fajta: "hiba" });
    } else {
      if (!vanIp(pc)) return cb({ fajta: "hiba" });
      if (cel === pc.ip) return cb({ fajta: "valasz", ttl: ALAP_TTL, keses: 0 });
    }
    const a = allapot2(pc);
    const sorszam = a.kovetkezoSorszam++;
    let kesz = false;
    const vege = (e) => {
      if (kesz) return;
      kesz = true;
      a.pingVarok.delete(sorszam);
      cb(e);
    };
    const ugras = kovetkezoUgras(pc, cel);
    if (!ugras) return vege({ fajta: "hiba" });
    arpFelold(h, pc, ugras, (mac) => {
      if (!mac) return vege({ fajta: "elerhetetlen" });
      const idozito = h.ora.utemez(PING_VARAKOZAS, () => vege({ fajta: "idotullepes" }));
      a.pingVarok.set(sorszam, (v) => {
        h.ora.lemond(idozito);
        vege(v);
      });
      if (v6) {
        const forras = linkLocalE(ipv6Elemez(cel)) ? pcLinkLocal(pc) : pc.ipv6;
        kuld4(h, pc, {
          celMac: mac,
          tipus: "ipv6",
          adat: { forras, cel, hop: ttl, protokoll: "icmpv6", icmp: { tipus: "echo-keres", sorszam }, keses: 0 }
        });
      } else {
        kuld4(h, pc, {
          celMac: mac,
          tipus: "ipv4",
          adat: { forrasIp: pc.ip, celIp: cel, ttl, protokoll: "icmp", icmp: { tipus: "echo-keres", sorszam }, keses: 0 }
        });
      }
    });
  }
  function szorasProba(h, pc, cb) {
    const azon = ujKeretAzon();
    const kik = [];
    const leiratkozas = h.figyel((e) => {
      if (e.tipus === "fogadva" && e.keret.azon === azon && !kik.includes(e.eszkoz)) kik.push(e.eszkoz);
    });
    h.kuld(pc, nic(pc), {
      azon,
      forrasMac: pc.mac,
      celMac: SZORAS,
      tipus: "arp",
      adat: { muvelet: "keres", kuldoMac: pc.mac, kuldoIp: "0.0.0.0", celMac: "000000000000", celIp: pc.ip || "0.0.0.0" }
    });
    h.ora.utemez(h.kesleltetes * 12 + 50, () => {
      leiratkozas();
      cb(kik);
    });
  }
  function pingnek(pc, icmp, kitol, ttl, keses) {
    const a = allapot2(pc);
    if (icmp.tipus === "echo-valasz") {
      const v2 = a.pingVarok.get(icmp.sorszam);
      if (v2) v2({ fajta: "valasz", ttl, kitol, keses });
      return;
    }
    const v = icmp.eredeti && a.pingVarok.get(icmp.eredeti.sorszam);
    if (!v) return;
    if (icmp.tipus === "ido-lejart") v({ fajta: "ttl-lejart", kitol, keses });
    else if (icmp.tipus === "elerhetetlen") v({ fajta: "halozat-elerhetetlen", kitol, keses, kod: icmp.kod || 0 });
  }
  function szolgaltatas(pc, proto, port3) {
    return (pc.szolgaltatasok || []).find((s) => s.proto === proto && s.port === port3);
  }
  function tcpKuld(h, pc, celIp, forrasPort, celPort, jelzok3, keses = 0) {
    ipKuld(h, pc, celIp, { protokoll: "tcp", tcp: { forrasPort, celPort, jelzok: jelzok3 }, keses });
  }
  function tcpFogad(h, pc, ip) {
    const t = ip.tcp;
    const j = t.jelzok || "";
    const a = allapot2(pc);
    const v = a.tcpVarok.get(t.celPort);
    if (v) {
      v({ fajta: "tcp", jelzok: j, kitol: ip.forrasIp, port: t.forrasPort, keses: ip.keses || 0 });
      return;
    }
    if (j.includes("R")) return;
    if (j === "S") {
      tcpKuld(h, pc, ip.forrasIp, t.celPort, t.forrasPort, szolgaltatas(pc, "tcp", t.celPort) ? "SA" : "RA", ip.keses || 0);
      return;
    }
    if (j.includes("F")) tcpKuld(h, pc, ip.forrasIp, t.celPort, t.forrasPort, szolgaltatas(pc, "tcp", t.celPort) ? "FA" : "R");
  }
  function udpFogad(h, pc, ip) {
    const u = ip.udp;
    const a = allapot2(pc);
    const v = a.udpVarok.get(u.port);
    if (v) {
      v({ fajta: "udp", adat: u, kitol: ip.forrasIp, keses: ip.keses || 0 });
      return;
    }
    const sz = szolgaltatas(pc, "udp", u.port);
    if (!sz) {
      const eredeti = { forrasIp: ip.forrasIp, celIp: ip.celIp, protokoll: "udp", forrasPort: u.forrasPort, celPort: u.port };
      ipKuld(h, pc, ip.forrasIp, { protokoll: "icmp", icmp: { tipus: "elerhetetlen", kod: 3, eredeti } });
      return;
    }
    if (u.dns && u.dns.kerdes) {
      const nev = u.dns.kerdes.toLowerCase().replace(/\.$/, "");
      const rek = sz.rekordok || {};
      const cim2 = Object.prototype.hasOwnProperty.call(rek, nev) ? rek[nev] : null;
      ipKuld(h, pc, ip.forrasIp, {
        protokoll: "udp",
        udp: { port: u.forrasPort, forrasPort: u.port, dns: { azon: u.dns.azon, nev: u.dns.kerdes, cim: cim2 } },
        keses: ip.keses || 0
      });
    }
  }
  function kliensPort(pc) {
    const a = allapot2(pc);
    const p = a.kovetkezoPort;
    a.kovetkezoPort = p >= 65e3 ? ELSO_KLIENS_PORT : p + 1;
    return p;
  }
  function tcpKapcsolodik(h, pc, celIp, port3, cb, { varakozas = TCP_VARAKOZAS, nyitvaTart = TCP_NYITVA } = {}) {
    if (!nic(pc).fent || !vanIp(pc)) return cb({ fajta: "hiba" });
    if (!kovetkezoUgras(pc, celIp)) return cb({ fajta: "hiba" });
    const a = allapot2(pc);
    const sajat3 = kliensPort(pc);
    let kesz = false;
    let idozito = null;
    const vege = (e) => {
      if (kesz) return;
      kesz = true;
      h.ora.lemond(idozito);
      if (e.fajta !== "kapcsolodott") a.tcpVarok.delete(sajat3);
      cb(e);
    };
    a.tcpVarok.set(sajat3, (v) => {
      if (kesz) {
        if (v.fajta === "tcp" && v.jelzok.includes("F")) {
          tcpKuld(h, pc, celIp, sajat3, port3, "A");
          a.tcpVarok.delete(sajat3);
        } else if (v.fajta === "tcp" && v.jelzok.includes("R")) a.tcpVarok.delete(sajat3);
        return;
      }
      if (v.fajta === "icmp") return vege({ fajta: "elerhetetlen", kitol: v.kitol, kod: v.kod, tipus: v.tipus });
      if (v.jelzok.includes("R")) return vege({ fajta: "elutasitva", kitol: v.kitol });
      if (v.jelzok.includes("S") && v.jelzok.includes("A")) {
        tcpKuld(h, pc, celIp, sajat3, port3, "A");
        vege({ fajta: "kapcsolodott", keses: v.keses });
        h.ora.utemez(nyitvaTart, () => {
          if (a.tcpVarok.has(sajat3)) tcpKuld(h, pc, celIp, sajat3, port3, "FA");
          h.ora.utemez(5e3, () => a.tcpVarok.delete(sajat3));
        });
      }
    });
    arpFelold(h, pc, kovetkezoUgras(pc, celIp), (mac) => {
      if (!mac) return vege({ fajta: "arp" });
      idozito = h.ora.utemez(varakozas, () => vege({ fajta: "idotullepes" }));
      tcpKuld(h, pc, celIp, sajat3, port3, "S");
      for (const t of [3e3, 6e3]) {
        if (t < varakozas) h.ora.utemez(t, () => {
          if (!kesz) tcpKuld(h, pc, celIp, sajat3, port3, "S");
        });
      }
    });
  }
  function dnsKerdez(h, pc, szerver, nev, cb, { varakozas = DNS_VARAKOZAS } = {}) {
    if (!nic(pc).fent || !vanIp(pc) || !kovetkezoUgras(pc, szerver)) return cb({ fajta: "hiba" });
    const a = allapot2(pc);
    const sajat3 = kliensPort(pc);
    const azon = a.dnsAzon++;
    let kesz = false;
    let idozito = null;
    const vege = (e) => {
      if (kesz) return;
      kesz = true;
      h.ora.lemond(idozito);
      a.udpVarok.delete(sajat3);
      cb(e);
    };
    a.udpVarok.set(sajat3, (v) => {
      if (v.fajta === "icmp") return vege({ fajta: "elerhetetlen", kitol: v.kitol, kod: v.kod });
      const d = v.adat && v.adat.dns;
      if (!d || d.azon !== azon) return;
      vege(d.cim ? { fajta: "valasz", cim: d.cim, kitol: v.kitol } : { fajta: "nincs", nev, kitol: v.kitol });
    });
    arpFelold(h, pc, kovetkezoUgras(pc, szerver), (mac) => {
      if (!mac) return vege({ fajta: "arp" });
      idozito = h.ora.utemez(varakozas, () => vege({ fajta: "idotullepes" }));
      ipKuld(h, pc, szerver, { protokoll: "udp", udp: { port: 53, forrasPort: sajat3, dns: { azon, kerdes: nev } } });
    });
  }
  function vegpontFogad(h, pc, port3, keret2) {
    if (keret2.vlan !== void 0) return h.eldob(pc, port3, keret2, "A PC nem ismeri a 802.1Q-címkés keretet.");
    const csoport = keret2.celMac.startsWith("3333");
    if (keret2.celMac !== pc.mac && keret2.celMac !== SZORAS && !csoport) return;
    if (keret2.tipus === "ipv6") return ipv6Fogad2(h, pc, port3, keret2);
    if (csoport) return;
    h.esemeny({ tipus: "fogadva", eszkoz: pc, port: port3, keret: keret2 });
    if (keret2.tipus === "arp") {
      const arp = keret2.adat;
      if (!vanIp(pc) || arp.kuldoIp === "0.0.0.0") return;
      if (arp.celIp !== pc.ip) return;
      arpTanul(h, pc, arp.kuldoIp, arp.kuldoMac);
      if (arp.muvelet === "keres") {
        kuld4(h, pc, {
          celMac: arp.kuldoMac,
          tipus: "arp",
          adat: { muvelet: "valasz", kuldoMac: pc.mac, kuldoIp: pc.ip, celMac: arp.kuldoMac, celIp: arp.kuldoIp }
        });
      }
      return;
    }
    if (keret2.tipus === "ipv4") {
      const ip = keret2.adat;
      if (!vanIp(pc) || ip.celIp !== pc.ip) return;
      if (ip.protokoll === "icmp" && ip.icmp.tipus === "echo-keres") {
        ipKuld(h, pc, ip.forrasIp, { protokoll: "icmp", icmp: { tipus: "echo-valasz", sorszam: ip.icmp.sorszam }, keses: ip.keses || 0 });
      } else if (ip.protokoll === "icmp" && ip.icmp.eredeti && (ip.icmp.eredeti.protokoll === "tcp" || ip.icmp.eredeti.protokoll === "udp")) {
        const a = allapot2(pc);
        const varok = ip.icmp.eredeti.protokoll === "tcp" ? a.tcpVarok : a.udpVarok;
        const v = varok.get(ip.icmp.eredeti.forrasPort);
        if (v) v({ fajta: "icmp", tipus: ip.icmp.tipus, kod: ip.icmp.kod || 0, kitol: ip.forrasIp });
      } else if (ip.protokoll === "icmp") {
        pingnek(pc, ip.icmp, ip.forrasIp, ip.ttl, ip.keses || 0);
      } else if (ip.protokoll === "tcp") {
        tcpFogad(h, pc, ip);
      } else if (ip.protokoll === "udp") {
        udpFogad(h, pc, ip);
      }
    }
  }
  function ipv6Fogad2(h, pc, port3, keret2) {
    const cs = keret2.adat;
    if (cs.protokoll === "icmpv6" && cs.icmp.tipus === "ns") {
      if (!sajat62(pc, cs.icmp.cel)) return;
      h.esemeny({ tipus: "fogadva", eszkoz: pc, port: port3, keret: keret2 });
      ndTanul2(h, pc, cs.forras, keret2.forrasMac);
      kuld4(h, pc, {
        celMac: keret2.forrasMac,
        tipus: "ipv6",
        adat: { forras: cs.icmp.cel, cel: cs.forras, hop: 255, protokoll: "icmpv6", icmp: { tipus: "na", cel: cs.icmp.cel }, keses: 0 }
      });
      return;
    }
    if (!sajat62(pc, cs.cel)) return;
    h.esemeny({ tipus: "fogadva", eszkoz: pc, port: port3, keret: keret2 });
    if (cs.protokoll !== "icmpv6") return;
    if (cs.icmp.tipus === "na") {
      ndTanul2(h, pc, cs.icmp.cel, keret2.forrasMac);
      return;
    }
    if (cs.icmp.tipus === "echo-keres") {
      ipKuld(h, pc, cs.forras, { protokoll: "icmpv6", icmp: { tipus: "echo-valasz", sorszam: cs.icmp.sorszam }, keses: cs.keses || 0 });
      return;
    }
    pingnek(pc, cs.icmp, cs.forras, cs.hop, cs.keses || 0);
  }
  function ipBeallit(pc, { ip, maszk, atjaro, ipv6, ipv6Hossz, ipv6Atjaro, dns }) {
    if (ip !== void 0) pc.ip = ip;
    if (dns !== void 0) pc.dns = dns;
    if (maszk !== void 0) pc.maszk = maszk;
    if (atjaro !== void 0) pc.atjaro = atjaro;
    if (ipv6 !== void 0) pc.ipv6 = ipv6 ? ipv6Normal(ipv6) || "" : "";
    if (ipv6Hossz !== void 0) pc.ipv6Hossz = ipv6Hossz;
    if (ipv6Atjaro !== void 0) pc.ipv6Atjaro = ipv6Atjaro ? ipv6Normal(ipv6Atjaro) || "" : "";
    pc.arpTabla = {};
    pc.ndTabla = {};
  }

  // src/mag/halozat.js
  var LINK_FEL_IDO = 1e3;
  var PROTOKOLL_FEL_IDO = 2e3;
  var PROTOKOLL_LE_IDO = 1e3;
  var Halozat = class {
    /**
     * @param {{ora?: Ora, kesleltetes?: number}} [p]
     */
    constructor({ ora, kesleltetes = 1 } = {}) {
      this.ora = ora || new Ora();
      this.kesleltetes = kesleltetes;
      this.eszkozok = [];
      this.kabelek = [];
      this.figyelok = [];
    }
    /** Eszköz hozzáadása. Az eszköz „tudni fogja”, melyik hálózatban van. */
    hozzaad(eszkoz) {
      Object.defineProperty(eszkoz, "halozat", { value: this, enumerable: false, configurable: true });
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
      if (this.kabelVege(eszkozA, pa) || this.kabelVege(eszkozB, pb)) throw new Error("A port már foglalt.");
      const k = { a: { eszkoz: eszkozA, port: pa }, b: { eszkoz: eszkozB, port: pb }, fuggo: [], soros, keses: soros ? 10 : 0, lassu: soros ? 2 : 1 };
      this.kabelek.push(k);
      const fent = !pa.leallitva && !pb.leallitva;
      pa.fent = fent;
      pb.fent = fent;
      return k;
    }
    /** A porthoz csatlakozó kábel, vagy null. */
    kabelVege(eszkoz, port3) {
      return this.kabelek.find((k) => k.a.eszkoz === eszkoz && k.a.port === port3 || k.b.eszkoz === eszkoz && k.b.port === port3) || null;
    }
    /** A kábel túlsó vége: {eszkoz, port}, vagy null, ha nincs kábel. */
    szomszed(eszkoz, port3) {
      if (port3.logikai) return logikaiSzomszed(this, eszkoz, port3);
      const k = this.kabelVege(eszkoz, port3);
      if (!k) return null;
      return k.a.eszkoz === eszkoz && k.a.port === port3 ? k.b : k.a;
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
      if (eszkoz.tipus === "pc" || eszkoz.gyarto === "mikrotik") return;
      this.esemeny({ tipus: "naplo", eszkoz, sor: `${naploIdobelyeg(this.ora.ido)}: ${uzenet}` });
    }
    /**
     * Keret küldése egy porton. Ha a port nem működik, vagy nincs rajta kábel, a keret elvész.
     * @param {Object} eszkoz
     * @param {Object} port
     * @param {Object} keret
     */
    kuld(eszkoz, port3, keret2) {
      if (port3.virtualis) return port3.kuld(keret2);
      if (!port3.fent) return;
      if (port3.logikai) {
        port3 = tagValaszt(eszkoz, port3, keret2);
        if (!port3) return;
      }
      const k = this.kabelVege(eszkoz, port3);
      if (!k) return;
      const tul = k.a.eszkoz === eszkoz && k.a.port === port3 ? k.b : k.a;
      if (k.keses && keret2.adat && (keret2.tipus === "ipv4" || keret2.tipus === "ipv6")) {
        keret2 = { ...keret2, adat: { ...keret2.adat, keses: (keret2.adat.keses || 0) + k.keses } };
      }
      const ido2 = this.kesleltetes * k.lassu;
      this.esemeny({ tipus: "keret", honnan: { eszkoz, port: port3 }, hova: tul, keret: keret2, idotartam: ido2 });
      this.ora.utemez(ido2, () => this.fogad(tul.eszkoz, tul.port, keret2));
    }
    /** @private – egy keret megérkezett egy portra */
    fogad(eszkoz, port3, keret2) {
      if (!port3.fent) return;
      if (port3.csatornaBe) {
        port3 = logikaiPort(eszkoz, port3);
        if (!port3.fent) return;
      }
      if (eszkoz.tipus === "switch" && routoltPortE(eszkoz, port3)) routerFogad(this, eszkoz, port3, keret2);
      else if (eszkoz.tipus === "switch" && eszkoz.gyarto === "mikrotik") hidFogad(this, eszkoz, port3, keret2);
      else if (eszkoz.tipus === "switch") kapcsoloFogad(this, eszkoz, port3, keret2);
      else if (eszkoz.tipus === "router") routerFogad(this, eszkoz, port3, keret2);
      else vegpontFogad(this, eszkoz, port3, keret2);
    }
    /** Eldobott keret (a nézet egy jelet tesz ki, a tanuló láthatja, hol akadt el a csomag). */
    eldob(eszkoz, port3, keret2, ok) {
      this.esemeny({ tipus: "eldobva", eszkoz, port: port3, keret: keret2, ok });
    }
    /**
     * Egy port beállítása megváltozott (shutdown / no shutdown). Kiszámolja, működik-e a kábel,
     * és ha változott, kiírja a konzolüzeneteket – a valódi eszközhöz hasonló időzítéssel.
     */
    portValtozott(eszkoz, port3) {
      const k = this.kabelVege(eszkoz, port3);
      if (!k) {
        if (eszkoz.tipus === "router") {
          if (port3.tipus === "Loopback") {
            const fent = !port3.leallitva;
            if (fent !== port3.fent) {
              port3.fent = fent;
              if (fent) this.naplo(eszkoz, `%LINK-3-UPDOWN: Interface ${port3.nev}, changed state to up`);
              this.naplo(eszkoz, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${port3.nev}, changed state to ${fent ? "up" : "down"}`);
            }
          } else if (!port3.leallitva) {
            this.naplo(eszkoz, `%LINK-3-UPDOWN: Interface ${port3.nev}, changed state to down`);
          }
          ripPortValtozott(this, eszkoz, port3);
          ospfPortValtozott(this, eszkoz);
          eigrpPortValtozott(this, eszkoz);
          bgpPortValtozott(this, eszkoz);
        }
        this.esemeny({ tipus: "allapot" });
        return;
      }
      for (const e of k.fuggo) this.ora.lemond(e);
      k.fuggo = [];
      const kell = !k.a.port.leallitva && !k.b.port.leallitva;
      const vegek = [k.a, k.b];
      const csatornaSzol = () => {
        for (const v of vegek) csatornaPortValtozott(this, v.eszkoz, v.port);
      };
      if (!kell) {
        if (k.a.port.fent) {
          for (const v of vegek) {
            v.port.fent = false;
            if (v.eszkoz.tipus === "switch") {
              macTorolPort(v.eszkoz, v.port.nev);
              stpPortValtozott(v.eszkoz, v.port);
              if (v.eszkoz.arpTabla) szomszedTorol(v.eszkoz, v.port.nev);
            }
            if (v.eszkoz.tipus === "router") {
              szomszedTorol(v.eszkoz, v.port.nev);
              ripPortValtozott(this, v.eszkoz, v.port);
              ospfPortValtozott(this, v.eszkoz);
              eigrpPortValtozott(this, v.eszkoz);
              bgpPortValtozott(this, v.eszkoz);
            }
            if (!v.port.leallitva) this.naplo(v.eszkoz, `%LINK-3-UPDOWN: Interface ${v.port.nev}, changed state to down`);
          }
          k.fuggo.push(this.ora.utemez(PROTOKOLL_LE_IDO, () => {
            for (const v of vegek) {
              this.naplo(v.eszkoz, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${v.port.nev}, changed state to down`);
            }
          }));
          csatornaSzol();
        }
        this.esemeny({ tipus: "allapot" });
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
          if (k.a.eszkoz.tipus === "switch") vtpTrunkValtozas(k.a.eszkoz, k.a.port);
          else if (k.b.eszkoz.tipus === "switch") vtpTrunkValtozas(k.b.eszkoz, k.b.port);
          for (const v of vegek) if (v.eszkoz.tipus === "switch") stpPortValtozott(v.eszkoz, v.port);
          csatornaSzol();
          for (const v of vegek) {
            if (v.eszkoz.tipus !== "router") continue;
            ripPortValtozott(this, v.eszkoz, v.port);
            ospfPortValtozott(this, v.eszkoz);
            eigrpPortValtozott(this, v.eszkoz);
            bgpPortValtozott(this, v.eszkoz);
          }
          this.esemeny({ tipus: "allapot" });
        }));
      }
      this.esemeny({ tipus: "allapot" });
    }
  };
  function portValtozott(eszkoz, port3) {
    if (eszkoz.halozat) eszkoz.halozat.portValtozott(eszkoz, port3);
  }

  // src/gyartok/ios/kimenetek/etherchannel.js
  var PROTO_NEV = { lacp: "LACP", pagp: "PAgP", static: "-", ab: "-" };
  function csoportok(sw, szam) {
    const lista7 = logikaiPortok(sw).sort((a, b) => Number(a.szam) - Number(b.szam));
    return szam === void 0 ? lista7 : lista7.filter((p) => Number(p.szam) === Number(szam));
  }
  function protoSzoveg(sw, po) {
    const t = tagokKonfig(sw, po);
    return t.length ? PROTO_NEV[protoCsalad(tagProto(sw, t[0]))] : "-";
  }
  var FLAGEK = [
    "Flags:  D - down        P - bundled in port-channel",
    "        I - stand-alone s - suspended",
    "        H - Hot-standby (LACP only)",
    "        R - Layer3      S - Layer2",
    "        U - in use      f - failed to allocate aggregator",
    "",
    "        M - not in use, minimum links not met",
    "        u - unsuitable for bundling",
    "        w - waiting to be aggregated",
    "        d - default port",
    ""
  ];
  function showEtherchannelSummary(sw, szam) {
    const lista7 = csoportok(sw, szam);
    const s = [...FLAGEK, ""];
    if (!lista7.length) {
      s.push("Number of channel-groups in use: 0", "Number of aggregators:           0", "", "Group  Port-channel  Protocol    Ports", "------+-------------+-----------+-----------------------------------------------", "");
      return s;
    }
    s.push(`Number of channel-groups in use: ${lista7.length}`, `Number of aggregators:           ${lista7.length}`, "");
    s.push("Group  Port-channel  Protocol    Ports");
    s.push("------+-------------+-----------+-----------------------------------------------");
    for (const po of lista7) {
      const jel2 = (po.routed ? "R" : "S") + (po.errdisabled || !po.fent ? po.minNemTeljesul ? "M" : "D" : "U");
      const tagok = tagokKonfig(sw, po).map((p) => `${p.rovid}(${p.ecAllapot || "D"})`.padEnd(12)).join("");
      s.push(`${po.szam.padEnd(7)}${`${po.rovid}(${jel2})`.padEnd(16)}${protoSzoveg(sw, po).padEnd(10)}${tagok}`.trimEnd());
    }
    s.push("");
    return s;
  }
  function kor(sw, po) {
    const most11 = sw.halozat ? sw.halozat.ora.ido : 0;
    const mp = Math.max(0, Math.floor((most11 - (po.valtozasIdo || 0)) / 1e3));
    const d = Math.floor(mp / 86400);
    const o = Math.floor(mp % 86400 / 3600);
    const p = Math.floor(mp % 3600 / 60);
    const m = mp % 60;
    const k = (x) => String(x).padStart(2, "0");
    return `${d}d:${k(o)}h:${k(p)}m:${k(m)}s`;
  }
  function showEtherchannelPortChannel(sw, szam) {
    const lista7 = csoportok(sw, szam);
    const s = ["                Channel-group listing: ", "                ----------------------", ""];
    for (const po of lista7) {
      const tagok = tagokKonfig(sw, po);
      const protoNev = protoSzoveg(sw, po);
      s.push(`Group: ${po.szam} `, "----------", "                Port-channels in the group: ", "                ---------------------------", "");
      s.push(`Port-channel: ${po.rovid}    (Primary Aggregator)`, "", "------------", "");
      s.push(`Age of the Port-channel   = ${kor(sw, po)}`);
      s.push(`Logical slot/port   = 2/${po.szam}          Number of ports = ${po.tagok.length}`);
      s.push("HotStandBy port = null");
      s.push(`Port state          = ${po.fent ? "Port-channel Ag-Inuse" : po.errdisabled ? "Port-channel Ag-Not-Inuse err-disabled" : "Port-channel Ag-Not-Inuse"}`);
      s.push(`Protocol            =   ${protoNev === "-" ? "-" : protoNev}`);
      s.push("Port security       = Disabled", "", "Ports in the Port-channel: ", "");
      s.push("Index   Load   Port     EC state        No of bits");
      s.push("------+------+------+------------------+-----------");
      const n = po.tagok.length;
      tagok.forEach((p) => {
        const idx = po.tagok.indexOf(p.nev);
        const bit = n ? Math.floor(8 / n) + (idx >= 0 && idx < 8 % n ? 1 : 0) : 0;
        let ec = "Not in Bndl";
        if (p.ecAllapot === "P") ec = protoNev === "LACP" ? "Active" : protoNev === "PAgP" ? "Desirable-Sl" : "On";
        if (p.ecAllapot === "P" && protoNev === "LACP" && protoCsalad(tagProto(sw, p)) === "lacp" && tagProto(sw, p) === "lacp-passive") ec = "Passive";
        if (p.ecAllapot === "P" && protoNev === "PAgP" && tagProto(sw, p) === "pagp-auto") ec = "Automatic-Sl";
        const load = idx >= 0 ? n === 1 ? "FF" : n === 2 ? idx === 0 ? "55" : "AA" : (255 >> 8 - bit).toString(16).toUpperCase().padStart(2, "0") : "00";
        s.push(`  ${idx >= 0 ? idx : 0}     ${load}     ${p.rovid.padEnd(8)}${ec.padEnd(19)}${idx >= 0 ? bit : 0}`);
      });
      s.push("", `Time since last port bundled:    ${kor(sw, po)}    ${po.tagok.length ? sw.portok.find((p) => p.nev === po.tagok[po.tagok.length - 1]).rovid : ""}`.trimEnd(), "");
    }
    return s;
  }
  function showEtherchannelProtocol(sw, szam) {
    const s = ["                Channel-group listing: ", "                ----------------------", ""];
    for (const po of csoportok(sw, szam)) {
      const pr = protoSzoveg(sw, po);
      s.push(`Group: ${po.szam} `, "----------", `Protocol:  ${pr === "-" ? "-  (Mode ON)" : pr}`, "");
    }
    return s;
  }
  var HASH_LEIRAS = {
    "src-mac": ["Source MAC address", "Source MAC address", "Source MAC address"],
    "dst-mac": ["Destination MAC address", "Destination MAC address", "Destination MAC address"],
    "src-dst-mac": ["Source XOR Destination MAC address", "Source XOR Destination MAC address", "Source XOR Destination MAC address"],
    "src-ip": ["Source MAC address", "Source IP address", "Source IP address"],
    "dst-ip": ["Destination MAC address", "Destination IP address", "Destination IP address"],
    "src-dst-ip": ["Source XOR Destination MAC address", "Source XOR Destination IP address", "Source XOR Destination IP address"]
  };
  function showEtherchannelLoadBalance(sw) {
    const mod = sw.ecHash || ALAP_HASH;
    const [nonip, v4, v6] = HASH_LEIRAS[mod];
    return [
      "EtherChannel Load-Balancing Configuration:",
      `        ${mod}`,
      "",
      "EtherChannel Load-Balancing Addresses Used Per-Protocol:",
      `Non-IP: ${nonip}`,
      `  IPv4: ${v4}`,
      `  IPv6: ${v6}`,
      ""
    ];
  }
  function showEtherchannelDetail(sw, szam) {
    const lista7 = csoportok(sw, szam);
    const s = [`                Channel-group listing: `, "                ----------------------", ""];
    for (const po of lista7) {
      s.push(
        `Group: ${po.szam} `,
        "----------",
        `Group state = ${po.routed ? "L3" : "L2"}`,
        `Ports: ${tagokKonfig(sw, po).length}   Maxports = ${MAX_TAG}`,
        `Port-channels: 1 Max Port-channels = 1`,
        `Protocol:  ${protoSzoveg(sw, po) === "-" ? "-" : protoSzoveg(sw, po)}`,
        "Minimum Links: " + (po.minLinks || 1),
        ""
      );
      for (const p of tagokKonfig(sw, po)) {
        s.push(
          `                Ports in the group:`,
          "                -------------------",
          `Port: ${p.nev}`,
          "------------",
          "",
          `Port state    = ${p.ecAllapot === "P" ? "Up Mstr In-Bndl" : p.ecAllapot === "D" ? "Down Not-in-Bndl" : p.ecAllapot === "s" ? "Up Not-in-Bndl Suspended" : "Up Not-in-Bndl"}`,
          `Channel group = ${po.szam}           Mode = ${{ on: "On", active: "Active", passive: "Passive", desirable: "Desirable-Sl", auto: "Automatic-Sl" }[p.csatorna.mod]}          Gcchange = -`,
          `Port-channel  = ${po.rovid}     GC   =   -             Pseudo port-channel = ${po.rovid}`,
          ""
        );
      }
    }
    return s;
  }
  function szomszedAdat(sw, p) {
    const h = sw.halozat;
    const k = h && h.kabelVege(sw, p);
    if (!k) return null;
    const tul = k.a.eszkoz === sw && k.a.port === p ? k.b : k.a;
    return tul.port.csatorna ? tul : null;
  }
  var LACP_FLAGEK = [
    "Flags:  S - Device is requesting Slow LACPDUs",
    "        F - Device is requesting Fast LACPDUs",
    "        A - Device is in Active mode       P - Device is in Passive mode",
    ""
  ];
  function lacpTagok(sw, szam) {
    return csoportok(sw, szam).filter((po) => protoSzoveg(sw, po) === "LACP");
  }
  var portSzam = (sw, p) => "0x" + (256 + sw.portok.indexOf(p) + 1).toString(16);
  function showLacpNeighbor(sw, szam) {
    const s = [...LACP_FLAGEK];
    for (const po of lacpTagok(sw, szam)) {
      s.push(`Channel group ${po.szam} neighbors`, "", "Partner's information:", "");
      s.push("                  LACP port                        Admin  Oper   Port    Port");
      s.push("Port      Flags   Priority  Dev ID          Age    key    Key    Number  State");
      for (const p of tagokKonfig(sw, po)) {
        const tul = szomszedAdat(sw, p);
        if (!tul || p.ecAllapot === "D") continue;
        const tp = tagProto(tul.eszkoz, tul.port);
        const flag = "S" + (tp === "lacp-active" ? "A" : "P");
        const kulcs5 = "0x" + Number(tul.port.csatorna.po.replace(/\D/g, "") || 1).toString(16);
        const allapot3 = p.ecAllapot === "P" ? tp === "lacp-active" ? "0x3D" : "0x3C" : "0x45";
        s.push(`${p.rovid.padEnd(10)}${flag.padEnd(8)}32768     ${macPontos(tul.eszkoz.mac).padEnd(16)}${"9s".padStart(2)}    0x0    ${kulcs5.padEnd(7)}${portSzam(tul.eszkoz, tul.port).padEnd(8)}${allapot3}`);
      }
      s.push("");
    }
    return s;
  }
  function showLacpInternal(sw, szam) {
    const s = [...LACP_FLAGEK];
    for (const po of lacpTagok(sw, szam)) {
      s.push(`Channel group ${po.szam}`, "                            LACP port     Admin     Oper    Port        Port");
      s.push("Port      Flags   State     Priority      Key       Key     Number      State");
      for (const p of tagokKonfig(sw, po)) {
        const flag = "S" + (tagProto(sw, p) === "lacp-active" ? "A" : "P");
        const all5 = p.ecAllapot === "P" ? "bndl" : p.ecAllapot === "D" ? "down" : p.ecAllapot === "s" ? "susp" : "indep";
        const allapot3 = p.ecAllapot === "P" ? "0x3D" : p.ecAllapot === "D" ? "0x5" : "0x7D";
        s.push(`${p.rovid.padEnd(10)}${flag.padEnd(8)}${all5.padEnd(10)}32768         0x${Number(po.szam).toString(16)}       0x${Number(po.szam).toString(16)}     ${portSzam(sw, p).padEnd(12)}${allapot3}`);
      }
      s.push("");
    }
    return s;
  }
  function showLacpSysId(sw) {
    return [`32768,${macPontos(sw.mac)}`];
  }
  function showPagpNeighbor(sw, szam) {
    const s = [
      "Flags:  S - Device is sending Slow hello.  C - Device is in Consistent state.",
      "        A - Device is in Auto mode.        P - Device learns on physical port."
    ];
    for (const po of csoportok(sw, szam).filter((x) => protoSzoveg(sw, x) === "PAgP")) {
      s.push(
        `Channel group ${po.szam} neighbors`,
        "          Partner              Partner          Partner         Partner Group",
        "Port      Name                 Device ID        Port       Age  Flags   Cap."
      );
      for (const p of tagokKonfig(sw, po)) {
        const tul = szomszedAdat(sw, p);
        if (!tul || p.ecAllapot === "D") continue;
        const flag = "S" + (p.ecAllapot === "P" ? "C" : "") + (tagProto(tul.eszkoz, tul.port) === "pagp-auto" ? "A" : "");
        s.push(`${p.rovid.padEnd(10)}${tul.eszkoz.hostname.padEnd(21)}${macPontos(tul.eszkoz.mac).padEnd(17)}${tul.port.rovid.padEnd(10)} ${"12s".padStart(3)} ${flag.padEnd(7)} ${String(1e4 + Number(tul.port.csatorna.po.replace(/\D/g, "") || 1))}`);
      }
      s.push("");
    }
    return s;
  }
  function showPagpInternal(sw, szam) {
    const s = [
      "Flags:  S - Device is sending Slow hello.  C - Device is in Consistent state.",
      "        A - Device is in Auto mode.        d - PAgP is down",
      "Timers: H - Hello timer is running.        Q - Quit timer is running.",
      "        S - Switching timer is running.    I - Interface timer is running.",
      ""
    ];
    for (const po of csoportok(sw, szam).filter((x) => protoSzoveg(sw, x) === "PAgP")) {
      s.push(
        `Channel group ${po.szam}`,
        "                           Hello    Partner  PAgP     Learning  Group",
        "Port      Flags State   Timers  Interval Count   Priority   Method  Ifindex"
      );
      for (const p of tagokKonfig(sw, po)) {
        const flag = (p.ecAllapot === "P" ? "SC" : p.ecAllapot === "D" ? "d" : "S") + (tagProto(sw, p) === "pagp-auto" ? "A" : "");
        const allapot3 = p.ecAllapot === "P" ? "U6/S7" : p.ecAllapot === "D" ? "U1/S1" : "U5/S5";
        s.push(`${p.rovid.padEnd(10)}${flag.padEnd(6)}${allapot3.padEnd(8)}${(p.ecAllapot === "P" ? "H" : "HQ").padEnd(8)}30s      1        128        Any      ${5e3 + sw.portok.indexOf(p) + 1}`);
      }
      s.push("");
    }
    return s;
  }
  function probaKimenet(sw, po, keret2) {
    const tag = tagValaszt(sw, po, keret2);
    return tag ? [`Would select ${tag.rovid} of ${po.rovid}`] : [`% Port-channel ${po.szam} has no active member port`];
  }

  // src/gyartok/ios/parancsok/etherchannel.js
  var IF_MODOK = ["konfig-if", "konfig-if-tartomany", "konfig-if-l3"];
  var PO_MODOK = ["konfig-if", "konfig-if-l3"];
  var EXEC = ["felhasznalo", "priv"];
  var CHANNEL_GROUP = { szo: "channel-group", sugo: "Port hozzárendelése egy EtherChannel-csoporthoz" };
  var SHOW = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  var ETHERCHANNEL = { szo: "etherchannel", sugo: "Az EtherChannel (összefogott linkek) adatai" };
  var SZAM = (kulcs5) => ({ param: "szam", kulcs: kulcs5, min: 1, max: 48, sugo: "A csatornacsoport száma" });
  var MODOK2 = [
    ["on", "Statikus köteg: nincs egyeztetés (LACP/PAgP nélkül), a másik oldalon is „on” kell"],
    ["active", "LACP: maga kezdeményezi az egyeztetést"],
    ["passive", "LACP: csak válaszol, ha a másik oldal kezdeményez"],
    ["desirable", "PAgP: maga kezdeményezi az egyeztetést (Cisco-saját protokoll)"],
    ["auto", "PAgP: csak válaszol, ha a másik oldal kezdeményez (Cisco-saját protokoll)"]
  ];
  var MOD_PROTO = { on: "static", active: "lacp-active", passive: "lacp-passive", desirable: "pagp-desirable", auto: "pagp-auto" };
  function maxCsoport(sw) {
    return sw.l3 ? 48 : 6;
  }
  function poVaros(ctx, nev) {
    const m = /^Port-channel(\d+)$/.exec(nev);
    if (!m) return;
    if (!poKeres(ctx.eszkoz, nev)) {
      poLetrehoz(ctx.eszkoz, Number(m[1]));
      csatornaValtozott(ctx.eszkoz, { azonnal: true });
    }
  }
  function portjai2(ctx) {
    return ctx.kontextus.portok.map((n) => portKeres(ctx.eszkoz, n));
  }
  function csoportba(ctx, szam, mod) {
    const sw = ctx.eszkoz;
    if (szam > maxCsoport(sw)) {
      ctx.kiir(`% Invalid input detected at '^' marker.`);
      return;
    }
    let hiba = false;
    for (const p of portjai2(ctx)) {
      if (p.logikai || p.virtualis) {
        ctx.kiir("% Interface is not a physical port; it can not be added to a channel-group.");
        hiba = true;
        continue;
      }
      let po = poKeres(sw, `Port-channel${szam}`);
      const masok = po ? tagokKonfig(sw, po).filter((x) => x !== p) : [];
      if (masok.length && protoCsalad(MOD_PROTO[mod]) !== protoCsalad(tagProto(sw, masok[0]))) {
        ctx.kiir(`Command rejected (Channel protocol mismatch for interface ${p.rovid} in group ${szam}): the interface can not be added to the channel group`);
        hiba = true;
        continue;
      }
      if (!po) {
        po = poLetrehoz(sw, szam);
        po.mod = p.mod;
        po.accessVlan = p.accessVlan;
        po.nativVlan = p.nativVlan;
        if (sw.l3) po.routed = !!p.routed;
        ctx.kiir(`Creating a port-channel interface Port-channel ${szam}`);
      }
      p.csatorna = { po: po.nev, mod };
      macTorolPort(sw, p.nev);
    }
    if (!hiba || portjai2(ctx).some((p) => p.csatorna)) csatornaValtozott(sw);
  }
  function csoportbol(ctx) {
    const sw = ctx.eszkoz;
    for (const p of portjai2(ctx)) {
      if (!p.csatorna) continue;
      p.csatorna = null;
      p.csatornaBe = false;
      p.ecAllapot = null;
      macTorolPort(sw, p.nev);
    }
    csatornaValtozott(sw, { azonnal: true });
  }
  var channelGroup = MODOK2.map(([szo, sugo3]) => ({
    modok: IF_MODOK,
    szavak: [CHANNEL_GROUP, SZAM("csoport"), { szo: "mode", sugo: "Az egyeztetés módja" }, { szo, sugo: sugo3 }],
    vegrehajt(ctx, { csoport }) {
      csoportba(ctx, csoport, szo);
    }
  }));
  var csoportEgyeztetes = [
    {
      modok: IF_MODOK,
      szavak: [SZO.no, CHANNEL_GROUP],
      vegrehajt: csoportbol
    }
  ];
  var hashParancsok = HASH_MODOK.map((mod) => ({
    modok: ["konfig"],
    szavak: [
      { szo: "port-channel", sugo: "Port-channel beállítások" },
      { szo: "load-balance", sugo: "A terheléselosztás módja a tagok között" },
      { szo: mod, sugo: { "dst-ip": "Cél IP-cím alapján", "dst-mac": "Cél MAC-cím alapján", "src-dst-ip": "Forrás XOR cél IP-cím alapján", "src-dst-mac": "Forrás XOR cél MAC-cím alapján", "src-ip": "Forrás IP-cím alapján", "src-mac": "Forrás MAC-cím alapján" }[mod] }
    ],
    vegrehajt(ctx) {
      ctx.eszkoz.ecHash = mod;
    }
  }));
  var sajat = [
    ...channelGroup,
    ...csoportEgyeztetes,
    ...hashParancsok,
    {
      modok: ["konfig"],
      szavak: [SZO.no, { szo: "port-channel", sugo: "Port-channel beállítások" }, { szo: "load-balance", sugo: "Vissza a gyári módra (src-mac)" }],
      vegrehajt(ctx) {
        ctx.eszkoz.ecHash = ALAP_HASH;
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, { szo: "interface", sugo: "Interfész törlése (Port-channel)" }, { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }],
      vegrehajt(ctx, { interfesz }) {
        const sw = ctx.eszkoz;
        const po = poKeres(sw, interfesz);
        if (!po) {
          if (/^Port-channel/.test(interfesz)) return;
          ctx.kiir("% Invalid interface type and number");
          return;
        }
        for (const p of tagokKonfig(sw, po)) {
          p.csatorna = null;
          p.csatornaBe = false;
          p.ecAllapot = null;
          macTorolPort(sw, p.nev);
        }
        po.tagok = [];
        po.fent = false;
        sw.portok.splice(sw.portok.indexOf(po), 1);
        delete sw.stp.portok[po.nev];
        csatornaValtozott(sw, { azonnal: true });
      }
    },
    {
      modok: PO_MODOK,
      szavak: [
        { szo: "port-channel", sugo: "Port-channel beállítások" },
        { szo: "min-links", sugo: "Legalább ennyi működő tag kell a Port-channel működéséhez" },
        { param: "szam", kulcs: "n", min: 2, max: 8, sugo: "A működő tagok minimális száma" }
      ],
      vegrehajt(ctx, { n }) {
        for (const p of portjai2(ctx)) {
          if (!p.logikai) {
            ctx.kiir("% Command allowed only on Port-channel interfaces.");
            return;
          }
          p.minLinks = n;
        }
        csatornaValtozott(ctx.eszkoz, { azonnal: true });
      }
    },
    {
      modok: PO_MODOK,
      szavak: [SZO.no, { szo: "port-channel", sugo: "Port-channel beállítások" }, { szo: "min-links", sugo: "Vissza az 1-es alapértékre" }],
      vegrehajt(ctx) {
        for (const p of portjai2(ctx)) if (p.logikai) p.minLinks = 1;
        csatornaValtozott(ctx.eszkoz, { azonnal: true });
      }
    }
  ];
  function showValtozatok(szavak, fn) {
    return [{ modok: EXEC, szavak: [SHOW, ...szavak], lapozhato: true, vegrehajt(ctx) {
      ctx.kiir(...fn(ctx.eszkoz));
    } }];
  }
  function ecShow(szo, sugo3, fn) {
    return [
      { modok: EXEC, szavak: [SHOW, ETHERCHANNEL, { szo, sugo: sugo3 }], lapozhato: true, vegrehajt(ctx) {
        ctx.kiir(...fn(ctx.eszkoz));
      } },
      { modok: EXEC, szavak: [SHOW, ETHERCHANNEL, SZAM("csoport"), { szo, sugo: sugo3 }], lapozhato: true, vegrehajt(ctx, { csoport }) {
        ctx.kiir(...fn(ctx.eszkoz, csoport));
      } }
    ];
  }
  var showParancsok = [
    ...ecShow("summary", "Egy soros összefoglaló csoportonként", showEtherchannelSummary),
    ...ecShow("port-channel", "A Port-channel adatai", showEtherchannelPortChannel),
    ...ecShow("protocol", "Melyik protokollt használja a csoport", showEtherchannelProtocol),
    ...ecShow("detail", "Részletes adatok csoportonként és portonként", showEtherchannelDetail),
    { modok: EXEC, szavak: [SHOW, ETHERCHANNEL, { szo: "load-balance", sugo: "A terheléselosztás beállítása" }], lapozhato: true, vegrehajt(ctx) {
      ctx.kiir(...showEtherchannelLoadBalance(ctx.eszkoz));
    } },
    { modok: EXEC, szavak: [SHOW, ETHERCHANNEL], lapozhato: true, vegrehajt(ctx) {
      ctx.kiir(...showEtherchannelDetail(ctx.eszkoz));
    } },
    ...showValtozatok([{ szo: "lacp", sugo: "Az LACP adatai" }, { szo: "sys-id", sugo: "Az LACP rendszerazonosító (prioritás, MAC)" }], showLacpSysId),
    { modok: EXEC, szavak: [SHOW, { szo: "lacp", sugo: "Az LACP adatai" }, { szo: "neighbor", sugo: "A túloldal (partner) adatai" }], lapozhato: true, vegrehajt(ctx) {
      ctx.kiir(...showLacpNeighbor(ctx.eszkoz));
    } },
    { modok: EXEC, szavak: [SHOW, { szo: "lacp", sugo: "Az LACP adatai" }, SZAM("csoport"), { szo: "neighbor", sugo: "A túloldal (partner) adatai" }], lapozhato: true, vegrehajt(ctx, { csoport }) {
      ctx.kiir(...showLacpNeighbor(ctx.eszkoz, csoport));
    } },
    { modok: EXEC, szavak: [SHOW, { szo: "lacp", sugo: "Az LACP adatai" }, { szo: "internal", sugo: "A saját oldal adatai" }], lapozhato: true, vegrehajt(ctx) {
      ctx.kiir(...showLacpInternal(ctx.eszkoz));
    } },
    { modok: EXEC, szavak: [SHOW, { szo: "lacp", sugo: "Az LACP adatai" }, SZAM("csoport"), { szo: "internal", sugo: "A saját oldal adatai" }], lapozhato: true, vegrehajt(ctx, { csoport }) {
      ctx.kiir(...showLacpInternal(ctx.eszkoz, csoport));
    } },
    { modok: EXEC, szavak: [SHOW, { szo: "pagp", sugo: "A PAgP adatai (Cisco-saját)" }, { szo: "neighbor", sugo: "A túloldal (partner) adatai" }], lapozhato: true, vegrehajt(ctx) {
      ctx.kiir(...showPagpNeighbor(ctx.eszkoz));
    } },
    { modok: EXEC, szavak: [SHOW, { szo: "pagp", sugo: "A PAgP adatai (Cisco-saját)" }, SZAM("csoport"), { szo: "neighbor", sugo: "A túloldal (partner) adatai" }], lapozhato: true, vegrehajt(ctx, { csoport }) {
      ctx.kiir(...showPagpNeighbor(ctx.eszkoz, csoport));
    } },
    { modok: EXEC, szavak: [SHOW, { szo: "pagp", sugo: "A PAgP adatai (Cisco-saját)" }, { szo: "internal", sugo: "A saját oldal adatai" }], lapozhato: true, vegrehajt(ctx) {
      ctx.kiir(...showPagpInternal(ctx.eszkoz));
    } },
    { modok: EXEC, szavak: [SHOW, { szo: "pagp", sugo: "A PAgP adatai (Cisco-saját)" }, SZAM("csoport"), { szo: "internal", sugo: "A saját oldal adatai" }], lapozhato: true, vegrehajt(ctx, { csoport }) {
      ctx.kiir(...showPagpInternal(ctx.eszkoz, csoport));
    } }
  ];
  function probaParancs(fajta2, sugo3, parok) {
    return {
      modok: ["priv"],
      szavak: [
        { szo: "test", sugo: "Kipróbálás" },
        ETHERCHANNEL,
        { szo: "load-balance", sugo: "A terheléselosztás kipróbálása" },
        { szo: "interface", sugo: "Melyik Port-channel" },
        { szo: "port-channel", sugo: "Port-channel interfész" },
        SZAM("csoport"),
        { szo: fajta2, sugo: sugo3 },
        { param: "szo", kulcs: "forras", sugo: "Forrás" },
        { param: "szo", kulcs: "cel", sugo: "Cél" }
      ],
      vegrehajt(ctx, { csoport, forras, cel }) {
        const po = poKeres(ctx.eszkoz, `Port-channel${csoport}`);
        if (!po) {
          ctx.kiir(`% Port-channel ${csoport} does not exist`);
          return;
        }
        const keret2 = parok(forras, cel);
        if (!keret2) {
          ctx.kiir("% Invalid address");
          return;
        }
        ctx.kiir(...probaKimenet(ctx.eszkoz, po, keret2));
      }
    };
  }
  var MAC_MINTA = /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i;
  var IP_MINTA = /^\d{1,3}(\.\d{1,3}){3}$/;
  var tesztParancsok = [
    probaParancs("mac", "MAC-címek alapján (pl. 0000.0000.0001 0000.0000.0002)", (a, b) => MAC_MINTA.test(a) && MAC_MINTA.test(b) ? { tipus: "arp", forrasMac: a.replace(/\./g, "").toLowerCase(), celMac: b.replace(/\./g, "").toLowerCase(), adat: {} } : null),
    probaParancs("ip", "IP-címek alapján (pl. 10.0.0.1 10.0.0.2)", (a, b) => IP_MINTA.test(a) && IP_MINTA.test(b) ? { tipus: "ipv4", forrasMac: "000000000001", celMac: "000000000002", adat: { forrasIp: a, celIp: b } } : null)
  ];
  var etherchannelParancsok = [...sajat, ...showParancsok, ...tesztParancsok];

  // src/gyartok/ios/parancsok/interfesz.js
  function csatornaHibaTorol(sw, p) {
    const po = p.logikai ? p : p.csatorna && poKeres(sw, p.csatorna.po);
    if (po) po.errdisabled = null;
  }
  var INTERFACE_SZO = { szo: "interface", sugo: "Interfész (port) kiválasztása a beállításhoz" };
  var IF_MODOK2 = ["konfig-if", "konfig-if-tartomany", "konfig-if-l3", "konfig-if-svi"];
  var interfeszValaszto = {
    modok: ["konfig"],
    szavak: [INTERFACE_SZO, { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }],
    vegrehajt(ctx, { interfesz }) {
      poVaros(ctx, interfesz);
      ctx.modValt("konfig-if", { portok: [interfesz] });
    }
  };
  var interfeszKozos = [
    {
      modok: ["konfig"],
      szavak: [
        INTERFACE_SZO,
        { szo: "range", sugo: "Több interfész kiválasztása egyszerre (pl. fa0/1 - 4)" },
        { param: "interfesz-tartomany", kulcs: "portok", sugo: "Interfészek listája vagy tartománya" }
      ],
      vegrehajt(ctx, { portok }) {
        ctx.modValt("konfig-if-tartomany", { portok });
      }
    },
    {
      modok: IF_MODOK2,
      szavak: [{ szo: "shutdown", sugo: "Az interfész lekapcsolása" }],
      vegrehajt(ctx) {
        for (const nev of ctx.kontextus.portok) {
          const p = portKeres(ctx.eszkoz, nev);
          p.errdisabled = null;
          csatornaHibaTorol(ctx.eszkoz, p);
          if (!p.leallitva) {
            p.leallitva = true;
            ctx.naplo(`%LINK-5-CHANGED: Interface ${p.nev}, changed state to administratively down`);
            if (p.virtualis) ctx.naplo(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${p.nev}, changed state to down`);
            portValtozott(ctx.eszkoz, p);
          }
        }
      }
    },
    {
      modok: IF_MODOK2,
      szavak: [SZO.no, { szo: "shutdown", sugo: "Az interfész bekapcsolása" }],
      vegrehajt(ctx) {
        for (const nev of ctx.kontextus.portok) {
          const p = portKeres(ctx.eszkoz, nev);
          p.errdisabled = null;
          csatornaHibaTorol(ctx.eszkoz, p);
          if (!p.leallitva) {
            csatornaValtozott(ctx.eszkoz, { azonnal: true });
            continue;
          }
          p.leallitva = false;
          portValtozott(ctx.eszkoz, p);
          if (p.virtualis && p.fent) {
            ctx.naplo(`%LINK-3-UPDOWN: Interface ${p.nev}, changed state to up`);
            ctx.naplo(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${p.nev}, changed state to up`);
          }
        }
      }
    }
  ];
  var interfeszParancsok = [interfeszValaszto, ...interfeszKozos];

  // src/gyartok/ios/kimenetek/vlan-brief.js
  var PORT_OSZLOP_SZELESSEG = 31;
  var BEHUZAS = " ".repeat(4 + 1 + 32 + 1 + 9 + 1);
  function portSorok(portok) {
    const sorok2 = [];
    let aktualis2 = "";
    for (const p of portok) {
      const jelolt = aktualis2 === "" ? p : `${aktualis2}, ${p}`;
      if (aktualis2 !== "" && jelolt.length > PORT_OSZLOP_SZELESSEG) {
        sorok2.push(aktualis2);
        aktualis2 = p;
      } else {
        aktualis2 = jelolt;
      }
    }
    if (aktualis2 !== "") sorok2.push(aktualis2);
    return sorok2;
  }
  function showVlanBrief(sw) {
    const sorok2 = [
      "",
      "VLAN Name                             Status    Ports",
      "---- -------------------------------- --------- -------------------------------"
    ];
    const szamok = Object.keys(sw.vlanok).map(Number).sort((a, b) => a - b);
    for (const szam of szamok) {
      const vlan = sw.vlanok[szam];
      const allapot3 = vlan.tamogatott === false ? "act/unsup" : "active";
      const portok = sw.portok.filter((p) => !p.routed && p.accessVlan === szam && uzemmod(sw, p) !== "trunk").map((p) => p.rovid);
      const elso = `${String(szam).padEnd(4)} ${vlan.nev.padEnd(32)} ${allapot3.padEnd(9)} `;
      const ps = portSorok(portok);
      sorok2.push((elso + (ps[0] || "")).trimEnd());
      for (const folytatas of ps.slice(1)) sorok2.push(BEHUZAS + folytatas);
    }
    return sorok2;
  }

  // src/gyartok/ios/kimenetek/stp.js
  var hatarJel = (sw, pp) => pp.hatar && csalad(sw.stp.mod) === "mst" ? " Bound(RSTP)" : "";
  var SZEREP = { gyoker: "Root", kijelolt: "Desg", alternativ: "Altn", tartalek: "Back", letiltva: "Dis" };
  var ALLAPOT = { fwd: "FWD", lrn: "LRN", lis: "LIS", blk: "BLK" };
  var PROTOKOLL = { pvst: "ieee", "rapid-pvst": "rstp", mst: "mstp" };
  var cim = (bid) => macPontos(bid.mac);
  function portKozte(sw, pel, p, pp) {
    if (pp.szerep === "letiltva") return false;
    if (pel.tip === "vlan") return uzemmod(sw, p) === "trunk" || p.accessVlan === pel.id;
    if (pel.tip === "mst" && pel.id > 0) {
      const t = mstTerkep(sw);
      return uzemmod(sw, p) === "trunk" || t.get(p.accessVlan) === pel.id;
    }
    return true;
  }
  function allapotSzoveg(pp) {
    if (pp.rootInk || pp.loopInk) return "BKN*";
    return ALLAPOT[pp.allapot];
  }
  function portTabla(sw, pel, szel = 19) {
    const s = [`${"Interface".padEnd(szel)} Role Sts Cost      Prio.Nbr Type`, `${"-".repeat(szel)} ---- --- --------- -------- --------------------------------`];
    const sorok2 = [];
    for (const [nev, pp] of pel.portok) {
      const p = sw.portok.find((x) => x.nev === nev);
      if (!portKozte(sw, pel, p, pp)) continue;
      const prio = Math.floor(pp.azon / 256);
      const szam = pp.azon % 256;
      sorok2.push({ szam, sor: `${p.rovid.padEnd(szel)} ${SZEREP[pp.szerep].padEnd(4)} ${allapotSzoveg(pp).padEnd(3)} ${String(portKoltseg(sw, p, pel, pp)).padEnd(9)} ${`${prio}.${szam}`.padEnd(8)} ${stpPortTipus(sw, p)}${hatarJel(sw, pp)}` });
    }
    sorok2.sort((a, b) => a.szam - b.szam);
    for (const x of sorok2) s.push(x.sor);
    return s;
  }
  function vlanNev(id) {
    return `VLAN${String(id).padStart(4, "0")}`;
  }
  function vlanBlokk(sw, pel) {
    const s = [vlanNev(pel.id), `  Spanning tree enabled protocol ${PROTOKOLL[sw.stp.mod]}`];
    const sajat3 = sajatBid(sw, pel);
    const gy = pel.gyoker;
    const gyoker2 = stpGyoker(sw, pel);
    s.push(`  Root ID    Priority    ${gy.root.prio}`, `             Address     ${cim(gy.root)}`);
    if (gyoker2) s.push("             This bridge is the root");
    else {
      s.push(`             Cost        ${gy.cost}`);
      const p = sw.portok.find((x) => x.nev === pel.gyokerPort);
      const pp = pel.portok.get(pel.gyokerPort);
      s.push(`             Port        ${pp.azon % 256} (${p.nev})`);
    }
    s.push("             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec", "");
    s.push(
      `  Bridge ID  Priority    ${sajat3.prio}  (priority ${sajat3.prio - pel.id} sys-id-ext ${pel.id})`,
      `             Address     ${cim(sajat3)}`,
      "             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec",
      "             Aging Time  300 sec",
      ""
    );
    s.push(...portTabla(sw, pel), "");
    return s;
  }
  function mstBlokk(sw, pel) {
    const t = mstTerkep(sw);
    const vlanok = [];
    for (let v = 1; v <= 4094; v++) if ((t.get(v) || 0) === pel.id) vlanok.push(v);
    const sajat3 = sajatBid(sw, pel);
    const gy = pel.gyoker;
    const s = [`##### MST${pel.id}    vlans mapped:   ${vlanSzoveg(vlanok)}`];
    s.push(`Bridge        address ${cim(sajat3)}  priority      ${sajat3.prio} (${sajat3.prio - pel.id} sysid ${pel.id})`);
    if (stpGyoker(sw, pel)) s.push(`Root          this switch for ${pel.id === 0 ? "the CIST" : `MST${pel.id}`}`);
    else {
      const p = sw.portok.find((x) => x.nev === pel.gyokerPort);
      s.push(`Root          address ${cim(gy.root)}  priority      ${gy.root.prio} (${gy.root.prio - pel.id} sysid ${pel.id})`);
      s.push(`              port   ${p.rovid.padEnd(15)} path cost     ${gy.cost}`);
    }
    s.push(
      "Operational   hello time 2 , forward delay 15, max age 20, txholdcount 6 ",
      "Configured    hello time 2 , forward delay 15, max age 20, max hops    20",
      ""
    );
    s.push(...portTabla(sw, pel, 16), "");
    return s;
  }
  function nincsFut(sw) {
    if (!sw.stp.aktiv) return ["[Szimulátor] Ebben a feladatban az STP nincs szimulálva: a portok mindig továbbítanak."];
    return null;
  }
  function showSpanningTree(sw, szuro = {}) {
    const hiba = nincsFut(sw);
    if (hiba) return hiba;
    let pelok = stpPeldanyok(sw);
    if (csalad(sw.stp.mod) === "nincs") return ["No spanning tree instance exists."];
    if (szuro.vlan !== void 0) {
      pelok = pelok.filter((x) => x.tip === "vlan" ? x.id === szuro.vlan : false);
      if (!pelok.length) return [`No spanning tree instance exists for VLAN${String(szuro.vlan).padStart(4, "0")}.`];
    }
    const s = [""];
    for (const pel of pelok) {
      if (pel.tip === "mst") s.push(...mstBlokk(sw, pel));
      else if (pel.tip === "vlan") s.push(...vlanBlokk(sw, pel));
    }
    return s;
  }
  function showSpanningTreeSummary(sw) {
    const hiba = nincsFut(sw);
    if (hiba) return hiba;
    const pelok = stpPeldanyok(sw);
    const gyokerek = pelok.filter((x) => stpGyoker(sw, x)).map((x) => x.tip === "vlan" ? vlanNev(x.id) : `MST${x.id}`);
    const s = [`Switch is in ${sw.stp.mod} mode`];
    s.push(`Root bridge for: ${gyokerek.length ? gyokerek.join(", ") : "none"}`);
    s.push("EtherChannel misconfig guard is enabled", "Extended system ID           is enabled");
    s.push(`Portfast Default             is ${sw.stp.portfastAlap ? "enabled" : "disabled"}`);
    s.push(`PortFast BPDU Guard Default  is ${sw.stp.bpduguardAlap ? "enabled" : "disabled"}`);
    s.push(`Portfast BPDU Filter Default is ${sw.stp.bpdufilterAlap ? "enabled" : "disabled"}`);
    s.push("Loopguard Default            is disabled", "UplinkFast                   is disabled", "BackboneFast                 is disabled");
    s.push(`Configured Pathcost method used is ${(sw.stp.koltsegMod || (sw.stp.mod === "mst" ? "hosszu" : "rovid")) === "hosszu" ? "long" : "short"}`, "");
    s.push("Name                   Blocking Listening Learning Forwarding STP Active", "---------------------- -------- --------- -------- ---------- ----------");
    let o = [0, 0, 0, 0, 0];
    for (const pel of pelok) {
      const m = [0, 0, 0, 0, 0];
      for (const [nev, pp] of pel.portok) {
        const p = sw.portok.find((x) => x.nev === nev);
        if (!portKozte(sw, pel, p, pp)) continue;
        m[pp.allapot === "blk" ? 0 : pp.allapot === "lis" ? 1 : pp.allapot === "lrn" ? 2 : 3]++;
        m[4]++;
      }
      o = o.map((x, i) => x + m[i]);
      s.push(`${(pel.tip === "vlan" ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(22)} ${String(m[0]).padStart(8)} ${String(m[1]).padStart(9)} ${String(m[2]).padStart(8)} ${String(m[3]).padStart(10)} ${String(m[4]).padStart(10)}`);
    }
    s.push("---------------------- -------- --------- -------- ---------- ----------");
    s.push(`${`${pelok.length} ${sw.stp.mod === "mst" ? "msts" : "vlans"}`.padEnd(22)} ${String(o[0]).padStart(8)} ${String(o[1]).padStart(9)} ${String(o[2]).padStart(8)} ${String(o[3]).padStart(10)} ${String(o[4]).padStart(10)}`);
    return s;
  }
  function showSpanningTreeRoot(sw) {
    const hiba = nincsFut(sw);
    if (hiba) return hiba;
    const s = [
      "                                        Root    Hello Max Fwd",
      "Vlan                   Root ID          Cost    Time  Age Dly  Root Port",
      "---------------- -------------------- --------- ----- --- ---  ------------------------"
    ];
    for (const pel of stpPeldanyok(sw)) {
      const p = pel.gyokerPort && sw.portok.find((x) => x.nev === pel.gyokerPort);
      const nev = pel.tip === "vlan" ? vlanNev(pel.id) : `MST${pel.id}`;
      s.push(`${nev.padEnd(16)} ${`${pel.gyoker.root.prio} ${cim(pel.gyoker.root)}`.padEnd(20)} ${String(pel.gyoker.cost).padStart(9)}    2   20  15  ${p ? p.rovid : ""}`);
    }
    return s;
  }
  function showSpanningTreeInterface(sw, portNev2) {
    const hiba = nincsFut(sw);
    if (hiba) return hiba;
    const p = sw.portok.find((x) => x.nev === portNev2);
    const s = ["", "Vlan             Role Sts Cost      Prio.Nbr Type", "---------------- ---- --- --------- -------- --------------------------------"];
    for (const pel of stpPeldanyok(sw)) {
      const pp = pel.portok.get(portNev2);
      if (!pp || !portKozte(sw, pel, p, pp)) continue;
      s.push(`${(pel.tip === "vlan" ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(16)} ${SZEREP[pp.szerep].padEnd(4)} ${allapotSzoveg(pp).padEnd(3)} ${String(portKoltseg(sw, p, pel, pp)).padEnd(9)} ${`${Math.floor(pp.azon / 256)}.${pp.azon % 256}`.padEnd(8)} ${stpPortTipus(sw, p)}${hatarJel(sw, pp)}`);
    }
    return s;
  }
  function showSpanningTreeBlocked(sw) {
    const hiba = nincsFut(sw);
    if (hiba) return hiba;
    const s = ["Name                 Blocked Interfaces List", "-------------------- ------------------------------------"];
    let db = 0;
    for (const pel of stpPeldanyok(sw)) {
      const lista7 = [];
      for (const [nev, pp] of pel.portok) {
        const p = sw.portok.find((x) => x.nev === nev);
        if (pp.allapot === "blk" && portKozte(sw, pel, p, pp)) lista7.push(p.rovid);
      }
      if (lista7.length) {
        s.push(`${(pel.tip === "vlan" ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(20)} ${lista7.join(", ")}`);
        db += lista7.length;
      }
    }
    s.push("", `Number of blocked ports (segments) in the system : ${db}`);
    return s;
  }
  function showSpanningTreeInconsistent(sw) {
    const hiba = nincsFut(sw);
    if (hiba) return hiba;
    const s = ["Name                 Interface              Inconsistency", "-------------------- ---------------------- ------------------"];
    let db = 0;
    for (const pel of stpPeldanyok(sw)) {
      for (const [nev, pp] of pel.portok) {
        if (!pp.rootInk && !pp.loopInk) continue;
        s.push(`${(pel.tip === "vlan" ? vlanNev(pel.id) : `MST${pel.id}`).padEnd(20)} ${nev.padEnd(22)} ${pp.rootInk ? "Root Inconsistent" : "Loop Inconsistent"}`);
        db++;
      }
    }
    s.push("", `Number of inconsistent ports (segments) in the system : ${db}`);
    return s;
  }
  function showSpanningTreeMst(sw, id) {
    const hiba = nincsFut(sw);
    if (hiba) return hiba;
    if (sw.stp.mod !== "mst") return ["Spanning tree is not in mst mode"];
    const s = [""];
    for (const pel of stpPeldanyok(sw)) if (id === void 0 || pel.id === id) s.push(...mstBlokk(sw, pel));
    return s;
  }
  function showMstKonfiguracio(sw, digest) {
    const r = mstRegio(sw);
    const t = mstTerkep(sw);
    const idk = new Set(t.values());
    const s = [`Name      [${r.nev}]`, `Revision  ${String(r.revizio).padEnd(5)} Instances configured ${idk.size + 1}`];
    if (digest) {
      s.push(`Digest                    0x${mstDigest(t)}`, "Pre-std Digest            0x" + mstDigest(t));
      return s;
    }
    s.push("", "Instance  Vlans mapped", "--------  ---------------------------------------------------------------------");
    const rest = [];
    for (let v = 1; v <= 4094; v++) if (!t.has(v)) rest.push(v);
    s.push(`${"0".padEnd(9)} ${vlanSzoveg(rest)}`);
    for (const id of [...idk].sort((a, b) => a - b)) s.push(`${String(id).padEnd(9)} ${vlanSzoveg([...t].filter(([, i]) => i === id).map(([v]) => v))}`);
    s.push("-------------------------------------------------------------------------------");
    return s;
  }
  function showErrdisableRecovery(sw) {
    const s = [
      "ErrDisable Reason            Timer Status",
      "-----------------            --------------",
      `bpduguard                    ${sw.stp.errdisable.bpduguard ? "Enabled" : "Disabled"}`,
      "",
      `Timer interval: ${sw.stp.errdisable.idokoz} seconds`,
      ""
    ];
    const lista7 = sw.portok.filter((p) => p.errdisabled && sw.stp.errdisable.bpduguard);
    if (lista7.length) {
      s.push("Interfaces that will be enabled at the next timeout:", "", "Interface       Errdisable reason       Time left(sec)", "---------       -----------------       --------------");
      const most11 = sw.halozat ? sw.halozat.ora.ido : 0;
      for (const p of lista7) s.push(`${p.rovid.padEnd(15)} ${p.errdisabled.padEnd(23)} ${Math.max(0, Math.round(sw.stp.errdisable.idokoz - (most11 - p.errdisIdo) / 1e3))}`);
    }
    return s;
  }
  function stpGlobalisSorok(sw) {
    const st = sw.stp;
    const s = [];
    if (st.errdisable.bpduguard) s.push("errdisable recovery cause bpduguard");
    if (st.errdisable.idokoz !== 300) s.push(`errdisable recovery interval ${st.errdisable.idokoz}`);
    s.push(`spanning-tree mode ${st.mod}`);
    if (st.portfastAlap) s.push("spanning-tree portfast default");
    if (st.bpduguardAlap) s.push("spanning-tree portfast bpduguard default");
    if (st.bpdufilterAlap) s.push("spanning-tree portfast bpdufilter default");
    if (st.koltsegMod) s.push(`spanning-tree pathcost method ${st.koltsegMod === "hosszu" ? "long" : "short"}`);
    s.push("spanning-tree extend system-id");
    const csoport = /* @__PURE__ */ new Map();
    for (const [v, pr] of Object.entries(st.vlanPrio)) {
      if (!csoport.has(pr)) csoport.set(pr, []);
      csoport.get(pr).push(Number(v));
    }
    for (const [pr, lista7] of csoport) s.push(`spanning-tree vlan ${vlanSzoveg(lista7)} priority ${pr}`);
    for (const [id, pr] of Object.entries(st.mstPrio)) s.push(`spanning-tree mst ${id} priority ${pr}`);
    return s;
  }
  function stpMstBlokk(sw) {
    const m = sw.stp.mst;
    const van = m.nev || m.revizio || Object.keys(m.peldanyok).length;
    if (!van && sw.stp.mod !== "mst") return [];
    const s = ["spanning-tree mst configuration"];
    if (m.nev) s.push(` name ${m.nev}`);
    if (m.revizio) s.push(` revision ${m.revizio}`);
    for (const [id, lista7] of Object.entries(m.peldanyok)) if (lista7.length) s.push(` instance ${id} vlan ${vlanSzoveg(lista7)}`);
    s.push("!");
    return s;
  }
  function stpPortSorok(sw, p) {
    const c = sw.stp.portok[p.nev];
    if (!c) return [];
    const s = [];
    if (c.portfast === true) s.push(" spanning-tree portfast");
    else if (c.portfast === false) s.push(" spanning-tree portfast disable");
    if (c.bpduguard !== void 0) s.push(` spanning-tree bpduguard ${c.bpduguard ? "enable" : "disable"}`);
    if (c.bpdufilter !== void 0) s.push(` spanning-tree bpdufilter ${c.bpdufilter ? "enable" : "disable"}`);
    if (c.rootguard) s.push(" spanning-tree guard root");
    if (c.loopguard) s.push(" spanning-tree guard loop");
    if (c.koltseg !== void 0) s.push(` spanning-tree cost ${c.koltseg}`);
    if (c.portPrio !== void 0) s.push(` spanning-tree port-priority ${c.portPrio}`);
    if (c.linkTipus === "p2p") s.push(" spanning-tree link-type point-to-point");
    if (c.linkTipus === "osztott") s.push(" spanning-tree link-type shared");
    for (const [v, k] of Object.entries(c.vlanKoltseg || {})) s.push(` spanning-tree vlan ${v} cost ${k}`);
    for (const [v, k] of Object.entries(c.mstKoltseg || {})) s.push(` spanning-tree mst ${v} cost ${k}`);
    return s;
  }

  // src/gyartok/ios/kimenetek/running-config.js
  function konfiguracioTorzs(sw) {
    const s = [];
    s.push(
      "!",
      "version 15.0",
      "no service pad",
      "service timestamps debug datetime msec",
      "service timestamps log datetime msec",
      "no service password-encryption",
      "!"
    );
    s.push(`hostname ${sw.hostname}`, "!");
    s.push("boot-start-marker", "boot-end-marker", "!", "!");
    s.push("no aaa new-model", "system mtu routing 1500");
    if (sw.l3 && sw.ipRouting) s.push("ip routing");
    if (sw.ecHash && sw.ecHash !== "src-mac") s.push(`port-channel load-balance ${sw.ecHash}`);
    if (sw.vtpMod === "transparent") {
      if (sw.vtpTartomany) s.push(`vtp domain ${sw.vtpTartomany}`);
      s.push("vtp mode transparent");
    }
    s.push("!", "!", "!", "!", "!", "!");
    s.push(...stpGlobalisSorok(sw), "!");
    s.push(...stpMstBlokk(sw));
    s.push("vlan internal allocation policy ascending", "!");
    if (sw.vtpMod === "transparent") {
      const szamok = Object.keys(sw.vlanok).map(Number).filter((n) => !sw.vlanok[n].gyari).sort((a, b) => a - b);
      for (const n of szamok) {
        s.push(`vlan ${n}`);
        const v = sw.vlanok[n];
        if (v.nev !== "VLAN" + String(n).padStart(4, "0")) s.push(` name ${v.nev}`);
        s.push("!");
      }
    }
    s.push("!", "!", "!", "!", "!");
    const rendezett = [...sw.portok.filter((p) => p.logikai).sort((a, b) => Number(a.szam) - Number(b.szam)), ...sw.portok.filter((p) => !p.logikai)];
    for (const p of rendezett) {
      s.push(`interface ${p.nev}`);
      if (p.routed) {
        s.push(" no switchport");
        s.push(p.ip ? ` ip address ${p.ip} ${p.maszk}` : " no ip address");
      } else {
        if (p.accessVlan !== 1) s.push(` switchport access vlan ${p.accessVlan}`);
        if (p.encapsulation === "dot1q") s.push(" switchport trunk encapsulation dot1q");
        if (p.mod === "access") s.push(" switchport mode access");
        else if (p.mod === "trunk") s.push(" switchport mode trunk");
        else if (p.mod === "dinamikus-kezdemenyezo") s.push(" switchport mode dynamic desirable");
      }
      if (p.logikai && p.minLinks > 1) s.push(` port-channel min-links ${p.minLinks}`);
      if (p.csatorna) s.push(` channel-group ${p.csatorna.po.replace("Port-channel", "")} mode ${p.csatorna.mod}`);
      s.push(...stpPortSorok(sw, p));
      if (p.leallitva && !p.errdisabled) s.push(" shutdown");
      s.push("!");
    }
    if (sw.l3) {
      for (const v of sw.sviK) {
        s.push(`interface ${v.nev}`);
        s.push(v.ip ? ` ip address ${v.ip} ${v.maszk}` : " no ip address");
        if (v.leallitva) s.push(" shutdown");
        s.push("!");
      }
    } else {
      s.push("interface Vlan1", " no ip address", " shutdown", "!");
    }
    s.push("ip http server", "ip http secure-server", "!");
    if (sw.l3) {
      for (const r of sw.statikus) s.push(`ip route ${r.halozat} ${r.maszk} ${r.kovetkezo || r.interfesz}`);
      if (sw.statikus.length) s.push("!");
    }
    s.push("!", "!");
    s.push("line con 0", "line vty 0 4", " login", "line vty 5 15", " login", "!", "end");
    return s;
  }
  function showRunningConfig(sw) {
    const torzs = konfiguracioTorzs(sw);
    const bajt = torzs.reduce((osszeg, sor2) => osszeg + sor2.length + 1, 0);
    return ["Building configuration...", "", `Current configuration : ${bajt} bytes`, ...torzs, ""];
  }

  // src/gyartok/ios/kimenetek/interfaces.js
  function vlanListaTomor(szamok) {
    const s = [...szamok].sort((a, b) => a - b);
    const reszek = [];
    for (let i = 0; i < s.length; i++) {
      let j = i;
      while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
      reszek.push(j > i ? `${s[i]}-${s[j]}` : String(s[i]));
      i = j;
    }
    return reszek.join(",");
  }
  var MOD_NEV = { trunk: "on", "dinamikus-auto": "auto", "dinamikus-kezdemenyezo": "desirable" };
  function showInterfacesTrunk(sw) {
    const portok = sw.portok.filter((p) => !p.csatornaBe).filter((p) => p.mod === "trunk" || p.mod !== "access" && uzemmod(sw, p) === "trunk");
    if (portok.length === 0) return [];
    const aktivak = Object.keys(sw.vlanok).map(Number).filter((n) => n < 1002 || n > 1005).filter((n) => vlanAktiv(sw, n));
    const sor2 = (port3, szoveg) => `${port3.padEnd(12)}${szoveg}`;
    const s = ["", "Port        Mode             Encapsulation  Status        Native vlan"];
    for (const p of portok) {
      s.push(sor2(p.rovid, `${MOD_NEV[p.mod].padEnd(17)}${"802.1q".padEnd(15)}${(p.fent ? "trunking" : "other").padEnd(14)}${p.nativVlan}`));
    }
    const szakasz = (cim2, ertek) => {
      s.push("", sor2("Port", cim2));
      for (const p of portok) s.push(sor2(p.rovid, p.fent ? ertek : "none"));
    };
    szakasz("Vlans allowed on trunk", "1-4094");
    szakasz("Vlans allowed and active in management domain", vlanListaTomor(aktivak));
    s.push("", sor2("Port", "Vlans in spanning tree forwarding state and not pruned"));
    for (const p of portok) {
      const tovabbito = aktivak.filter((v) => stpAllapot(sw, p, v) === "fwd");
      s.push(sor2(p.rovid, p.fent ? vlanListaTomor(tovabbito) || "none" : "none"));
    }
    return s;
  }
  function showInterfacesStatus(sw) {
    const s = ["", "Port      Name               Status       Vlan       Duplex  Speed Type"];
    for (const p of sw.portok) {
      let allapot3;
      if (p.errdisabled) allapot3 = "err-disabled";
      else if (p.leallitva) allapot3 = "disabled";
      else if (p.fent) allapot3 = "connected";
      else allapot3 = "notconnect";
      const vlan = p.routed ? "routed" : p.fent && uzemmod(sw, p) === "trunk" ? "trunk" : String(p.accessVlan);
      const giga = p.tipus === "GigabitEthernet";
      const duplex = p.fent ? "a-full" : "auto";
      const sebesseg3 = p.fent ? giga ? "a-1000" : "a-100" : "auto";
      const tipus2 = giga ? "10/100/1000BaseTX" : "10/100BaseTX";
      s.push(`${p.rovid.padEnd(9)} ${"".padEnd(18)} ${allapot3.padEnd(12)} ${vlan.padEnd(10)} ${duplex.padStart(6)} ${sebesseg3.padStart(6)} ${tipus2}`);
    }
    return s;
  }

  // src/gyartok/ios/kimenetek/mac-tabla.js
  var STATIKUS = [
    "0100.0ccc.cccc",
    "0100.0ccc.cccd",
    ...Array.from({ length: 16 }, (_, i) => `0180.c200.00${i.toString(16).padStart(2, "0")}`),
    "0180.c200.0010",
    "ffff.ffff.ffff"
  ];
  function rovidPortnev(nev) {
    if (nev.startsWith("Port-channel")) return "Po" + nev.slice(12);
    const m = /^([A-Za-z]+)(.*)$/.exec(nev);
    return (ROVID_TIPUSNEV[m[1]] || m[1]) + m[2];
  }
  function sor(vlan, mac, tipus2, port3) {
    return `${String(vlan).padStart(4)}    ${mac}    ${tipus2.padEnd(8)}    ${port3}`;
  }
  function showMacTabla(sw, { csakDinamikus = false } = {}) {
    const s = [
      "          Mac Address Table",
      "-------------------------------------------",
      "",
      "Vlan    Mac Address       Type        Ports",
      "----    -----------       --------    -----"
    ];
    let db = 0;
    if (!csakDinamikus) {
      for (const m of STATIKUS) s.push(sor("All", m, "STATIC", "CPU"));
      db += STATIKUS.length;
    }
    const dinamikus = macTabla(sw).slice().sort((a, b) => a.vlan - b.vlan || a.mac.localeCompare(b.mac));
    for (const b of dinamikus) s.push(sor(b.vlan, macPontos(b.mac), "DYNAMIC", rovidPortnev(b.port)));
    db += dinamikus.length;
    s.push(`Total Mac Addresses for this criterion: ${db}`);
    return s;
  }

  // src/gyartok/ios/parancsok/show.js
  var SHOW2 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  var VLAN = { szo: "vlan", sugo: "A VLAN-ok adatai" };
  var INTERFACES = { szo: "interfaces", sugo: "Az interfészek (portok) állapota" };
  var MAC = { szo: "mac", sugo: "MAC-beállítások" };
  var ADDRESS_TABLE = { szo: "address-table", sugo: "A MAC-címtábla: melyik cím melyik porton és VLAN-ban van" };
  var EXEC2 = ["felhasznalo", "priv"];
  var showParancsok2 = [
    {
      modok: ["felhasznalo", "priv"],
      szavak: [SHOW2, VLAN, { szo: "brief", sugo: "Rövid összefoglaló: VLAN-ok, állapotuk és portjaik" }],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showVlanBrief(ctx.eszkoz));
      }
    },
    {
      // A teljes „show vlan” a valódi eszközön működik; a szimulátorban még nincs meg.
      modok: ["felhasznalo", "priv"],
      szavak: [SHOW2, VLAN],
      vegrehajt(ctx) {
        ctx.kiir("[Szimulátor] A teljes „show vlan” még nincs meg. Próbáld így: show vlan brief", "");
      }
    },
    {
      modok: ["priv"],
      szavak: [SHOW2, { szo: "running-config", sugo: "Az éppen futó (érvényes) konfiguráció" }],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showRunningConfig(ctx.eszkoz));
      }
    },
    {
      modok: EXEC2,
      szavak: [SHOW2, INTERFACES, { szo: "trunk", sugo: "A trunk portok: mód, natív VLAN, átengedett VLAN-ok" }],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showInterfacesTrunk(ctx.eszkoz));
      }
    },
    {
      modok: EXEC2,
      szavak: [SHOW2, INTERFACES, { szo: "status", sugo: "Összefoglaló: portonként állapot, VLAN, sebesség" }],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showInterfacesStatus(ctx.eszkoz));
      }
    },
    {
      modok: EXEC2,
      szavak: [SHOW2, MAC, ADDRESS_TABLE],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showMacTabla(ctx.eszkoz));
      }
    },
    {
      modok: EXEC2,
      szavak: [SHOW2, MAC, ADDRESS_TABLE, { szo: "dynamic", sugo: "Csak a megtanult (dinamikus) címek" }],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showMacTabla(ctx.eszkoz, { csakDinamikus: true }));
      }
    }
  ];

  // src/gyartok/ios/parancsok/switchport.js
  var IF_MODOK3 = ["konfig-if", "konfig-if-tartomany"];
  var SWITCHPORT_SZO = { szo: "switchport", sugo: "Kapcsolóport-beállítások (VLAN, üzemmód)" };
  var SWITCHPORT = { szo: "switchport", sugo: "Kapcsolóport-beállítások (VLAN, üzemmód)" };
  var MODE = { szo: "mode", sugo: "A port üzemmódja (access, trunk …)" };
  var ACCESS = { szo: "access", sugo: "Access mód beállításai" };
  var VLAN2 = { szo: "vlan", sugo: "Melyik VLAN-hoz tartozzon a port access módban" };
  var KITERJESZTETT_TOL2 = 1006;
  function portokra(ctx, fn) {
    const lista7 = [];
    for (const nev of ctx.kontextus.portok) {
      const p = portKeres(ctx.eszkoz, nev);
      lista7.push(p);
      if (p.logikai) lista7.push(...tagokKonfig(ctx.eszkoz, p));
    }
    for (const p of lista7) {
      fn(p);
      macTorolPort(ctx.eszkoz, p.nev);
      const tul = ctx.eszkoz.halozat && ctx.eszkoz.halozat.szomszed(ctx.eszkoz, p);
      if (tul && tul.eszkoz.tipus === "switch") macTorolPort(tul.eszkoz, tul.port.nev);
      portValtozott(ctx.eszkoz, p);
      vtpTrunkValtozas(ctx.eszkoz, p);
    }
    csatornaValtozott(ctx.eszkoz, { azonnal: true });
  }
  function modParancs(szavak, mod) {
    return {
      modok: IF_MODOK3,
      szavak: [SWITCHPORT, MODE, ...szavak],
      vegrehajt(ctx) {
        if (mod === "trunk" && ctx.eszkoz.l3 && ctx.kontextus.portok.some((n) => portKeres(ctx.eszkoz, n).encapsulation !== "dot1q")) {
          ctx.kiir('Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.');
          return;
        }
        portokra(ctx, (p) => {
          p.mod = mod;
        });
      }
    };
  }
  var DYNAMIC = { szo: "dynamic", sugo: "Dinamikus mód: a trunkról a két switch egyezteti (DTP)" };
  var switchportParancsok = [
    modParancs([{ szo: "access", sugo: "Access port: egyetlen VLAN, címke nélküli keretek" }], "access"),
    modParancs([{ szo: "trunk", sugo: "Trunk port: több VLAN forgalma, 802.1Q-címkével" }], "trunk"),
    modParancs([DYNAMIC, { szo: "auto", sugo: "Akkor lesz trunk, ha a túloldal kezdeményezi (gyári érték)" }], "dinamikus-auto"),
    modParancs([DYNAMIC, { szo: "desirable", sugo: "Maga kezdeményezi a trunkot" }], "dinamikus-kezdemenyezo"),
    {
      modok: IF_MODOK3,
      szavak: [SZO.no, SWITCHPORT, { szo: "mode", sugo: "Az üzemmód visszaállítása a gyári értékre (dynamic auto)" }],
      vegrehajt(ctx) {
        portokra(ctx, (p) => {
          p.mod = "dinamikus-auto";
        });
      }
    },
    {
      modok: IF_MODOK3,
      szavak: [SWITCHPORT, ACCESS, VLAN2, { param: "szam", kulcs: "vlan", min: 1, max: 4094, sugo: "A VLAN száma" }],
      vegrehajt(ctx, { vlan }) {
        const sw = ctx.eszkoz;
        if (!sw.vlanok[vlan] && sw.vtpMod !== "client") {
          if (vlan >= KITERJESZTETT_TOL2 && sw.vtpMod !== "transparent") {
            ctx.kiir("Extended VLAN(s) not allowed in current VTP mode.", "%Failed to commit extended VLAN(s) changes.");
            return;
          }
          ctx.kiir(`% Access VLAN does not exist. Creating vlan ${vlan}`);
          sw.vlanok[vlan] = { nev: alapVlanNev(vlan), gyari: false, tamogatott: true };
          vtpVlanValtozas(sw);
        }
        portokra(ctx, (p) => {
          p.accessVlan = vlan;
        });
      }
    },
    {
      modok: IF_MODOK3,
      szavak: [SZO.no, SWITCHPORT, ACCESS, { szo: "vlan", sugo: "Vissza az 1-es VLAN-ba" }],
      vegrehajt(ctx) {
        portokra(ctx, (p) => {
          p.accessVlan = 1;
        });
      }
    }
  ];

  // src/gyartok/ios/kimenetek/vtp-status.js
  var MOD_NEV2 = { server: "Server", client: "Client", transparent: "Transparent" };
  function datum(ms) {
    const mp = Math.floor(ms / 1e3);
    const k = (n) => String(n).padStart(2, "0");
    const nap = 1 + Math.floor(mp / 86400);
    return `3-${nap}-93 ${k(Math.floor(mp % 86400 / 3600))}:${k(Math.floor(mp % 3600 / 60))}:${k(mp % 60)}`;
  }
  function showVtpStatus(sw) {
    const sor2 = (cim2, ertek) => `${cim2.padEnd(32)}: ${ertek}`.trimEnd();
    const sor22 = (cim2, ertek) => `${cim2.padEnd(34)}: ${ertek}`.trimEnd();
    const md52 = vtpMd5(sw).map((b) => "0x" + b.toString(16).toUpperCase().padStart(2, "0"));
    const s = [
      sor2("VTP Version capable", "1 to 3"),
      sor2("VTP version running", String(sw.vtpVerzio)),
      sor2("VTP Domain Name", sw.vtpTartomany),
      sor2("VTP Pruning Mode", "Disabled"),
      sor2("VTP Traps Generation", "Disabled"),
      sor2("Device ID", macPontos(sw.mac)),
      `Configuration last modified by 0.0.0.0 at ${sw.vtpModositva === null ? "0-0-00 00:00:00" : datum(sw.vtpModositva)}`
    ];
    if (sw.vtpMod === "server") s.push("Local updater ID is 0.0.0.0 (no valid interface found)");
    s.push(
      "",
      "Feature VLAN:",
      "--------------",
      sor22("VTP Operating Mode", MOD_NEV2[sw.vtpMod]),
      sor22("Maximum VLANs supported locally", "255"),
      sor22("Number of existing VLANs", String(Object.keys(sw.vlanok).length)),
      sor22("Configuration Revision", String(sw.vtpMod === "transparent" ? 0 : sw.vtpRevizio)),
      sor22("MD5 digest", md52.slice(0, 8).join(" ")),
      " ".repeat(36) + md52.slice(8).join(" ")
    );
    if (sw.vtpMd5Hiba) s.push(`*** MD5 digest checksum mismatch on trunk: ${sw.vtpMd5Hiba} ***`);
    return s;
  }
  function showVtpPassword(sw) {
    if (!sw.vtpJelszo) return ["The VTP password is not configured."];
    return [`VTP Password: ${sw.vtpJelszo}`];
  }

  // src/gyartok/ios/parancsok/vtp.js
  var VTP = { szo: "vtp", sugo: "VTP (VLAN Trunking Protocol) beállításai" };
  var MODE2 = { szo: "mode", sugo: "A switch VTP-szerepe" };
  var MOD_NEV3 = { server: "SERVER", client: "CLIENT", transparent: "TRANSPARENT" };
  function modParancs2(mod, sugo3) {
    return {
      modok: ["konfig"],
      szavak: [VTP, MODE2, { szo: mod, sugo: sugo3 }],
      vegrehajt(ctx) {
        const sw = ctx.eszkoz;
        if (sw.vtpMod === mod) {
          ctx.kiir(`Device mode already VTP ${MOD_NEV3[mod]}.`);
          return;
        }
        sw.vtpMod = mod;
        if (mod === "transparent") sw.vtpRevizio = 0;
        ctx.kiir(`Setting device to VTP ${MOD_NEV3[mod]} mode.`);
        vtpBeallitasValtozas(sw);
      }
    };
  }
  var vtpParancsok = [
    modParancs2("server", "Server: VLAN-okat hoz létre és hirdet (gyári érték)"),
    modParancs2("client", "Client: a serverek hirdetéséből veszi át a VLAN-okat, maga nem módosíthat"),
    modParancs2("transparent", "Transparent: saját, helyi VLAN-ok; mások hirdetését csak továbbengedi"),
    {
      modok: ["konfig"],
      szavak: [
        VTP,
        { szo: "domain", sugo: "A VTP-tartomány neve" },
        { param: "szo", kulcs: "nev", maxHossz: 32, sugo: "A tartomány neve (legfeljebb 32 karakter, kis- és nagybetű számít)" }
      ],
      vegrehajt(ctx, { nev }) {
        const sw = ctx.eszkoz;
        if (sw.vtpTartomany === nev) {
          ctx.kiir(`Domain name already set to ${nev}.`);
          return;
        }
        ctx.kiir(`Changing VTP domain name from ${sw.vtpTartomany || "NULL"} to ${nev}`);
        sw.vtpTartomany = nev;
        sw.vtpRevizio = 0;
        vtpBeallitasValtozas(sw);
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        VTP,
        { szo: "password", sugo: "A VTP-jelszó (a tartomány minden switchén azonos legyen)" },
        { param: "szo", kulcs: "jelszo", maxHossz: 64, sugo: "A jelszó (szóköz nélkül)" }
      ],
      vegrehajt(ctx, { jelszo }) {
        ctx.eszkoz.vtpJelszo = jelszo;
        ctx.kiir(`Setting device VLAN database password to ${jelszo}`);
        vtpBeallitasValtozas(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, VTP, { szo: "password", sugo: "A VTP-jelszó törlése" }],
      vegrehajt(ctx) {
        ctx.eszkoz.vtpJelszo = "";
        ctx.kiir("Clearing device VLAN database password.");
        vtpBeallitasValtozas(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        VTP,
        { szo: "version", sugo: "A VTP verziója" },
        { param: "szam", kulcs: "verzio", min: 1, max: 3, sugo: "A verzió (1, 2 vagy 3)" }
      ],
      vegrehajt(ctx, { verzio }) {
        const sw = ctx.eszkoz;
        if (verzio === 3) {
          ctx.kiir("[Szimulátor] A VTP 3-as verziója a szimulátorban még nincs meg. Használd a 2-est: vtp version 2", "");
          return;
        }
        if (sw.vtpMod === "client") {
          ctx.kiir("Cannot modify version in VTP client mode");
          return;
        }
        if (sw.vtpVerzio === verzio) return;
        sw.vtpVerzio = verzio;
        if (sw.vtpMod === "server") vtpVlanValtozas(sw);
      }
    },
    {
      modok: ["felhasznalo", "priv"],
      szavak: [
        { szo: "show", sugo: "Információk megjelenítése az eszközről" },
        VTP,
        { szo: "status", sugo: "A VTP állapota: szerep, tartomány, verzió, revíziószám" }
      ],
      vegrehajt(ctx) {
        ctx.kiir(...showVtpStatus(ctx.eszkoz));
      }
    },
    {
      modok: ["priv"],
      szavak: [
        { szo: "show", sugo: "Információk megjelenítése az eszközről" },
        VTP,
        { szo: "password", sugo: "A beállított VTP-jelszó" }
      ],
      vegrehajt(ctx) {
        ctx.kiir(...showVtpPassword(ctx.eszkoz));
      }
    }
  ];

  // src/gyartok/ios/parancsok/meg-nincs.js
  var MEG_NINCS = "(a szimulátorban még nincs meg)";
  var LISTA = {
    felhasznalo: ["connect", "disconnect", "ping", "ssh", "telnet", "terminal", "traceroute", "show interfaces", "show vtp counters", "show spanning-tree detail"],
    priv: [
      "clear",
      "clock",
      "connect",
      "copy",
      "debug",
      "delete",
      "dir",
      "disconnect",
      "erase",
      "more",
      "ping",
      "reload",
      "setup",
      "ssh",
      "telnet",
      "terminal",
      "traceroute",
      "undebug",
      "write",
      "show interfaces",
      "show vtp counters"
    ],
    konfig: [
      "aaa",
      "access-list",
      "banner",
      "boot",
      "cdp",
      "clock",
      "crypto",
      "default",
      "enable",
      "ip",
      "line",
      "logging",
      "mac",
      "ntp",
      "service",
      "snmp-server",
      "username",
      "spanning-tree uplinkfast",
      "spanning-tree backbonefast",
      "spanning-tree etherchannel",
      "spanning-tree transmit",
      "spanning-tree loopguard",
      "spanning-tree mst forward-time",
      "spanning-tree mst hello-time",
      "spanning-tree mst max-age",
      "spanning-tree mst max-hops",
      "vtp pruning",
      "vtp interface",
      "vtp file"
    ],
    "konfig-if": [
      "cdp",
      "description",
      "duplex",
      "ip",
      "spanning-tree etherchannel",
      "speed",
      "switchport trunk",
      "switchport nonegotiate",
      "switchport port-security",
      "switchport voice"
    ],
    "konfig-if-tartomany": [
      "cdp",
      "description",
      "duplex",
      "spanning-tree etherchannel",
      "speed",
      "switchport trunk",
      "switchport nonegotiate",
      "switchport port-security",
      "switchport voice"
    ]
  };
  function megNincsBol(lista7) {
    return Object.entries(lista7).flatMap(
      ([mod, nevek]) => nevek.map((nev) => ({
        modok: [mod],
        // Csak az utolsó szó új; az előtte lévők (pl. switchport) már meglévő parancsok szavai.
        szavak: nev.split(" ").map((szo) => ({ szo, sugo: MEG_NINCS })),
        nincsMeg: true,
        vegrehajt(ctx) {
          ctx.kiir(`[Szimulátor] A(z) „${nev}” parancs a valódi eszközön létezik, de a szimulátorban még nincs meg.`, "");
        }
      }))
    );
  }
  var megNincsParancsok = megNincsBol(LISTA);
  var routerMegNincsParancsok = megNincsBol({
    felhasznalo: [
      "connect",
      "disconnect",
      "ssh",
      "telnet",
      "terminal",
      "show version",
      "show clock",
      "show cdp",
      "show ipv6 neighbors"
    ],
    priv: [
      "clock",
      "connect",
      "copy",
      "delete",
      "dir",
      "disconnect",
      "erase",
      "more",
      "reload",
      "setup",
      "ssh",
      "telnet",
      "terminal",
      "show version",
      "show clock",
      "show cdp",
      "show startup-config",
      "show ipv6 neighbors",
      "debug ip icmp",
      "debug ip ospf events",
      "debug ip ospf packet",
      "clear arp-cache",
      "clear ip ospf counters"
    ],
    konfig: [
      "aaa",
      "banner",
      "boot",
      "cdp",
      "clock",
      "crypto",
      "enable",
      "line",
      "logging",
      "ntp",
      "service",
      "snmp-server",
      "username",
      "ip dhcp",
      "ip domain-name",
      "ip nat",
      "ip ssh",
      "ip name-server",
      "ipv6 dhcp",
      "ipv6 access-list",
      "parameter-map"
    ],
    "konfig-if": [
      "cdp",
      "duplex",
      "speed",
      "encapsulation",
      "ip nat",
      "ip helper-address",
      "ipv6 traffic-filter",
      "ip summary-address",
      "ipv6 nd",
      "ip ospf retransmit-interval",
      "ip ospf transmit-delay",
      "ipv6 ospf retransmit-interval",
      "ipv6 ospf transmit-delay"
    ],
    "konfig-router": ["distance", "distribute-list", "maximum-paths", "neighbor", "offset-list", "redistribute"],
    "konfig-rtr": ["distance", "maximum-paths", "redistribute", "split-horizon", "poison-reverse", "timers"],
    "konfig-ospf": ["area", "distance", "distribute-list", "log-adjacency-changes", "neighbor", "redistribute", "summary-address", "timers"],
    "konfig-ospf6": ["area", "distance", "log-adjacency-changes", "redistribute", "summary-prefix", "timers"],
    "konfig-eigrp": [
      "distance",
      "distribute-list",
      "eigrp stub",
      "eigrp log-neighbor-changes",
      "maximum-paths",
      "metric",
      "neighbor",
      "offset-list",
      "redistribute",
      "variance",
      "traffic-share"
    ],
    "konfig-bgp": [
      "address-family",
      "aggregate-address",
      "auto-summary",
      "bgp bestpath",
      "bgp default",
      "default-information",
      "distance",
      "maximum-paths",
      "redistribute",
      "synchronization",
      "timers"
    ],
    "konfig-line": ["exec-timeout", "logging", "privilege", "history"],
    "konfig-eigrp6": [
      "distance",
      "distribute-list",
      "eigrp stub",
      "eigrp log-neighbor-changes",
      "maximum-paths",
      "metric",
      "neighbor",
      "redistribute",
      "variance"
    ]
  });

  // src/gyartok/ios/parancsok/router.js
  var IP = { szo: "ip", sugo: "IPv4-beállítások" };
  var IPV6 = { szo: "ipv6", sugo: "IPv6-beállítások" };
  var ADDRESS = { szo: "address", sugo: "Az interfész címe" };
  var ROUTE = { szo: "route", sugo: "Statikus útvonal" };
  var RIP = { szo: "rip", sugo: "RIP (Routing Information Protocol)" };
  var ROUTER = { szo: "router", sugo: "Forgalomirányító protokoll indítása / beállítása" };
  var IF_MODOK4 = ["konfig-if", "konfig-if-tartomany"];
  var EGY_IF = ["konfig-if"];
  function portjai3(ctx) {
    return ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
  }
  function valtozott(ctx, b) {
    ripValtozott(ctx.eszkoz, b);
    ospfValtozott(ctx.eszkoz);
    eigrpValtozott(ctx.eszkoz);
    if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: "allapot" });
  }
  function hexMaszk(m) {
    return "0x" + (ipSzam(m) >>> 0).toString(16).toUpperCase().padStart(8, "0");
  }
  var interfeszParancsokR = [
    {
      modok: ["konfig"],
      szavak: [{ szo: "interface", sugo: "Interfész (port) kiválasztása a beállításhoz" }, { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }],
      vegrehajt(ctx, { interfesz }) {
        if (/^Loopback/.test(interfesz) && !routerPort(ctx.eszkoz, interfesz)) {
          loopbackLetrehoz(ctx.eszkoz, Number(interfesz.slice(8)));
          ctx.naplo(`%LINK-3-UPDOWN: Interface ${interfesz}, changed state to up`);
          ctx.naplo(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${interfesz}, changed state to up`);
          valtozott(ctx);
        }
        ctx.modValt("konfig-if", { portok: [interfesz] });
      }
    },
    {
      modok: EGY_IF,
      szavak: [IP, ADDRESS, { param: "ipv4", kulcs: "cim", sugo: "IP-cím" }, { param: "ipv4", kulcs: "maszk", sugo: "Alhálózati maszk" }],
      vegrehajt(ctx, { cim: cim2, maszk }) {
        const p = portjai3(ctx)[0];
        if (!ervenyesMaszk(maszk)) {
          ctx.kiir(`Bad mask ${hexMaszk(maszk)} for address ${cim2}`);
          return;
        }
        const h = prefixHossz(maszk);
        const n = ipSzam(cim2);
        const elso = n >>> 24;
        if (h < 31 && ((n & ~maszkSzam(h)) >>> 0 === 0 || (n | ~maszkSzam(h)) >>> 0 === 4294967295)) {
          ctx.kiir(`Bad mask /${h} for address ${cim2}`);
          return;
        }
        if (elso === 0 || elso === 127 || elso >= 224) {
          ctx.kiir(`Not a valid host address - ${cim2}`);
          return;
        }
        for (const q of ctx.eszkoz.portok) {
          if (q === p || !q.ip) continue;
          const hq = Math.min(h, prefixHossz(q.maszk));
          if (halozatSzam(ipSzam(q.ip), hq) === halozatSzam(n, hq)) {
            ctx.kiir(`% ${ipSzoveg(halozatSzam(n, h))} overlaps with ${q.nev}`);
            return;
          }
        }
        p.ip = cim2;
        p.maszk = maszk;
        for (const k of Object.keys(ctx.eszkoz.arpTabla)) if (ctx.eszkoz.arpTabla[k].port === p.nev) delete ctx.eszkoz.arpTabla[k];
        valtozott(ctx, { keres: true, csalad: 4 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [SZO.no, IP, { szo: "address", sugo: "Az IPv4-cím törlése" }],
      vegrehajt(ctx) {
        for (const p of portjai3(ctx)) {
          p.ip = "";
          p.maszk = "";
        }
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      // ipv6 address 2001:DB8:ACAD:1::1/64
      modok: EGY_IF,
      szavak: [IPV6, ADDRESS, { param: "ipv6-prefix", kulcs: "pr", sugo: "IPv6-cím és előtaghossz (pl. 2001:DB8:1::1/64)" }],
      vegrehajt(ctx, { pr }) {
        const p = portjai3(ctx)[0];
        const c = ipv6Elemez(pr.cim);
        if (linkLocalE(c)) {
          ctx.kiir("% Use the link-local keyword to configure a link-local address");
          return;
        }
        if (csoportcimE(c) || pr.hossz === 0) {
          ctx.kiir(`% Invalid address ${pr.cim}/${pr.hossz}`);
          return;
        }
        for (const q of ctx.eszkoz.portok) {
          if (q === p) continue;
          for (const x of q.ipv6) {
            const hl = Math.min(x.hossz, pr.hossz);
            if (ipv6EgyHalozat(ipv6Elemez(x.cim), c, hl)) {
              ctx.kiir(`% ${ipv6Szoveg(ipv6Halozat(c, pr.hossz))}/${pr.hossz} overlaps with ${q.nev}`);
              return;
            }
          }
        }
        if (!p.ipv6.some((x) => x.cim === pr.cim)) p.ipv6.push({ cim: pr.cim, hossz: pr.hossz });
        valtozott(ctx, { keres: true, csalad: 6 });
      }
    },
    {
      // ipv6 address FE80::1 link-local
      modok: IF_MODOK4,
      szavak: [
        IPV6,
        ADDRESS,
        { param: "ipv6", kulcs: "cim", sugo: "IPv6-cím (link-local címhez)" },
        { szo: "link-local", sugo: "Ez a cím legyen az interfész link-local címe" }
      ],
      vegrehajt(ctx, { cim: cim2 }) {
        if (!linkLocalE(ipv6Elemez(cim2))) {
          ctx.kiir(`% Invalid link-local address ${cim2}`);
          return;
        }
        for (const p of portjai3(ctx)) p.linkLocal = cim2;
        valtozott(ctx, { keres: true, csalad: 6 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [SZO.no, IPV6, { szo: "address", sugo: "Az IPv6-címek törlése" }],
      vegrehajt(ctx) {
        for (const p of portjai3(ctx)) {
          p.ipv6 = [];
          p.linkLocal = "";
        }
        valtozott(ctx, { csalad: 6 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [SZO.no, IPV6, ADDRESS, { param: "ipv6-prefix", kulcs: "pr", sugo: "A törlendő IPv6-cím" }],
      vegrehajt(ctx, { pr }) {
        for (const p of portjai3(ctx)) p.ipv6 = p.ipv6.filter((x) => !(x.cim === pr.cim && x.hossz === pr.hossz));
        valtozott(ctx, { csalad: 6 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [IPV6, { szo: "enable", sugo: "IPv6 bekapcsolása (csak link-local címmel)" }],
      vegrehajt(ctx) {
        for (const p of portjai3(ctx)) p.ipv6Be = true;
        valtozott(ctx, { keres: true, csalad: 6 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [SZO.no, IPV6, { szo: "enable", sugo: "Az IPv6 kikapcsolása (ha nincs globális cím)" }],
      vegrehajt(ctx) {
        for (const p of portjai3(ctx)) p.ipv6Be = false;
        valtozott(ctx, { csalad: 6 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [
        IPV6,
        { szo: "rip", sugo: "RIPng ezen az interfészen" },
        { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A RIPng-folyamat neve" },
        { szo: "enable", sugo: "RIPng bekapcsolása ezen az interfészen" }
      ],
      vegrehajt(ctx, { nev }) {
        const r = ctx.eszkoz;
        if (!r.ipv6Routing) {
          ctx.kiir("% IPv6 routing not enabled");
          return;
        }
        if (!r.ripng[nev]) r.ripng[nev] = {};
        for (const p of portjai3(ctx)) p.ripng = nev;
        valtozott(ctx, { keres: true, csalad: 6 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [
        SZO.no,
        IPV6,
        { szo: "rip", sugo: "RIPng ezen az interfészen" },
        { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A RIPng-folyamat neve" },
        { szo: "enable", sugo: "RIPng kikapcsolása ezen az interfészen" }
      ],
      vegrehajt(ctx, { nev }) {
        for (const p of portjai3(ctx)) {
          if (p.ripng === nev) {
            p.ripng = "";
            p.ripngAlap = "";
          }
        }
        valtozott(ctx, { csalad: 6 });
      }
    },
    ...["originate", "only"].map((mit) => ({
      modok: IF_MODOK4,
      szavak: [
        IPV6,
        { szo: "rip", sugo: "RIPng ezen az interfészen" },
        { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A RIPng-folyamat neve" },
        { szo: "default-information", sugo: "Alapértelmezett útvonal (::/0) hirdetése ezen az interfészen" },
        mit === "originate" ? { szo: "originate", sugo: "A ::/0 hirdetése a többi útvonallal együtt" } : { szo: "only", sugo: "Csak a ::/0 hirdetése (a többi útvonal nélkül)" }
      ],
      vegrehajt(ctx, { nev }) {
        const r = ctx.eszkoz;
        if (!r.ipv6Routing) {
          ctx.kiir("% IPv6 routing not enabled");
          return;
        }
        if (!r.ripng[nev]) r.ripng[nev] = {};
        for (const p of portjai3(ctx)) {
          if (p.ripng && p.ripng !== nev) continue;
          p.ripngAlap = mit;
        }
        valtozott(ctx, { csalad: 6 });
      }
    })),
    {
      modok: IF_MODOK4,
      szavak: [
        SZO.no,
        IPV6,
        { szo: "rip", sugo: "RIPng ezen az interfészen" },
        { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A RIPng-folyamat neve" },
        { szo: "default-information", sugo: "Az alapértelmezett útvonal hirdetésének kikapcsolása" }
      ],
      vegrehajt(ctx) {
        for (const p of portjai3(ctx)) p.ripngAlap = "";
        valtozott(ctx, { csalad: 6 });
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [
        { szo: "clock", sugo: "Órajel (soros vonal DCE oldalán)" },
        { szo: "rate", sugo: "Az órajel sebessége" },
        { param: "szam", kulcs: "n", min: 1200, max: 8e6, nev: "<1200-8000000>", sugo: "Bit/másodperc" }
      ],
      vegrehajt(ctx, { n }) {
        for (const p of portjai3(ctx)) {
          if (p.tipus !== "Serial") {
            ctx.kiir("[Szimulátor] Órajelet csak soros interfészen lehet megadni.");
            continue;
          }
          p.orajel = n;
        }
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [
        { szo: "bandwidth", sugo: "Az interfész sávszélessége (a protokollok számolnak vele, a RIP nem)" },
        { param: "szam", kulcs: "n", min: 1, max: 1e7, nev: "<1-10000000>", sugo: "Sávszélesség kbit/s-ban" }
      ],
      vegrehajt(ctx, { n }) {
        for (const p of portjai3(ctx)) p.savszel = n;
        valtozott(ctx);
      }
    },
    {
      modok: IF_MODOK4,
      szavak: [SZO.no, { szo: "bandwidth", sugo: "A sávszélesség visszaállítása az alapértékre" }],
      vegrehajt(ctx) {
        for (const p of portjai3(ctx)) delete p.savszel;
        valtozott(ctx);
      }
    }
  ];
  var KOVETKEZO4 = { param: "ipv4", kulcs: "kovetkezo", sugo: "A következő ugrás (szomszéd router) címe" };
  var KIMENO = { param: "interfesz", kulcs: "interfesz", sugo: "A kimenő interfész" };
  function ipRoute(ctx, { halozat, maszk, kovetkezo, interfesz }, torol) {
    const r = ctx.eszkoz;
    if (!ervenyesMaszk(maszk) && maszk !== "0.0.0.0") {
      ctx.kiir("%Inconsistent address and mask");
      return;
    }
    const h = prefixHossz(maszk);
    if (halozatSzam(ipSzam(halozat), h) !== ipSzam(halozat)) {
      ctx.kiir("%Inconsistent address and mask");
      return;
    }
    if (interfesz && !routerPort(r, interfesz)) {
      ctx.kiir("% Interface not found");
      return;
    }
    const egyezik = (s) => s.halozat === halozat && s.maszk === maszk && (s.kovetkezo || null) === (kovetkezo || null) && (s.interfesz || null) === (interfesz || null);
    if (torol) {
      const elotte = r.statikus.length;
      r.statikus = r.statikus.filter((s) => !egyezik(s));
      if (r.statikus.length === elotte) ctx.kiir("%No matching route to delete");
    } else {
      if (kovetkezo && r.portok.some((p) => p.ip === kovetkezo)) {
        ctx.kiir("%Invalid next hop address (it's this router)");
        return;
      }
      if (!r.statikus.some(egyezik)) r.statikus.push({ halozat, maszk, kovetkezo, interfesz });
    }
    valtozott(ctx, { csalad: 4 });
  }
  function ipv6Route(ctx, { pr, kovetkezo, interfesz }, torol) {
    const r = ctx.eszkoz;
    if (kovetkezo && linkLocalE(ipv6Elemez(kovetkezo)) && !interfesz) {
      ctx.kiir("% Interface has to be specified for a link-local nexthop");
      return;
    }
    const halozat = ipv6Elemez(pr.cim);
    const prefix = `${ipv6Szoveg(ipv6Halozat(halozat, pr.hossz))}/${pr.hossz}`;
    const egyezik = (s) => s.prefix === prefix && (s.kovetkezo || null) === (kovetkezo || null) && (s.interfesz || null) === (interfesz || null);
    if (torol) {
      const elotte = r.statikus6.length;
      r.statikus6 = r.statikus6.filter((s) => !egyezik(s));
      if (r.statikus6.length === elotte) ctx.kiir("%No matching route to delete");
    } else if (!r.statikus6.some(egyezik)) {
      r.statikus6.push({ prefix, kovetkezo, interfesz });
    }
    valtozott(ctx, { csalad: 6 });
  }
  function utvonalParancsok() {
    const l = [];
    for (const torol of [false, true]) {
      const eleje = torol ? [SZO.no, IP, ROUTE] : [IP, ROUTE];
      const cel = [{ param: "ipv4", kulcs: "halozat", sugo: "A célhálózat címe" }, { param: "ipv4", kulcs: "maszk", sugo: "A célhálózat maszkja" }];
      l.push({ modok: ["konfig"], szavak: [...eleje, ...cel, KOVETKEZO4], vegrehajt: (ctx, e) => ipRoute(ctx, e, torol) });
      l.push({ modok: ["konfig"], szavak: [...eleje, ...cel, KIMENO], vegrehajt: (ctx, e) => ipRoute(ctx, e, torol) });
      l.push({ modok: ["konfig"], szavak: [...eleje, ...cel, KIMENO, { ...KOVETKEZO4, sugo: "A következő ugrás címe (a kimenő interfészen)" }], vegrehajt: (ctx, e) => ipRoute(ctx, e, torol) });
      const eleje6 = torol ? [SZO.no, IPV6, ROUTE] : [IPV6, ROUTE];
      const pr = { param: "ipv6-prefix", kulcs: "pr", sugo: "A célhálózat (előtag/hossz, pl. ::/0)" };
      const kov6 = { param: "ipv6", kulcs: "kovetkezo", sugo: "A következő ugrás IPv6-címe" };
      l.push({ modok: ["konfig"], szavak: [...eleje6, pr, kov6], vegrehajt: (ctx, e) => ipv6Route(ctx, e, torol) });
      l.push({ modok: ["konfig"], szavak: [...eleje6, pr, KIMENO], vegrehajt: (ctx, e) => ipv6Route(ctx, e, torol) });
      l.push({ modok: ["konfig"], szavak: [...eleje6, pr, KIMENO, kov6], vegrehajt: (ctx, e) => ipv6Route(ctx, e, torol) });
    }
    return l;
  }
  var RR = ["konfig-router"];
  var ripParancsok = [
    {
      modok: ["konfig"],
      szavak: [ROUTER, RIP],
      vegrehajt(ctx) {
        if (!ctx.eszkoz.rip) ctx.eszkoz.rip = ujRip();
        ctx.modValt("konfig-router", { protokoll: "rip" });
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ROUTER, RIP],
      vegrehajt(ctx) {
        ctx.eszkoz.rip = null;
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [{ szo: "version", sugo: "A RIP verziója" }, { param: "szam", kulcs: "v", min: 1, max: 2, nev: "<1-2>", sugo: "Verziószám (1 vagy 2)" }],
      vegrehajt(ctx, { v }) {
        ctx.eszkoz.rip.verzio = v;
        valtozott(ctx, { keres: true, csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [SZO.no, { szo: "version", sugo: "Vissza az alapértékre (v1-et küld, v1-et és v2-t fogad)" }],
      vegrehajt(ctx) {
        ctx.eszkoz.rip.verzio = null;
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [
        { szo: "network", sugo: "Hálózat felvétele: ezeken az interfészeken fut a RIP, és ezeket hirdeti" },
        { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím (osztályos hálózatként tárolódik)" }
      ],
      vegrehajt(ctx, { cim: cim2 }) {
        const n = osztalyos(ipSzam(cim2));
        const szoveg = ipSzoveg(n.halozat);
        const rip = ctx.eszkoz.rip;
        if (!rip.halozatok.includes(szoveg)) {
          rip.halozatok.push(szoveg);
          rip.halozatok.sort((a, b) => ipSzam(a) - ipSzam(b));
        }
        valtozott(ctx, { keres: true, csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [SZO.no, { szo: "network", sugo: "Hálózat törlése a RIP-ből" }, { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím" }],
      vegrehajt(ctx, { cim: cim2 }) {
        const szoveg = ipSzoveg(osztalyos(ipSzam(cim2)).halozat);
        const rip = ctx.eszkoz.rip;
        if (!rip.halozatok.includes(szoveg)) {
          ctx.kiir(`%RIP: Network ${szoveg} not configured`);
          return;
        }
        rip.halozatok = rip.halozatok.filter((x) => x !== szoveg);
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [
        { szo: "passive-interface", sugo: "Ezen az interfészen nem küld frissítést (a hálózatát továbbra is hirdeti)" },
        { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }
      ],
      vegrehajt(ctx, { interfesz }) {
        const rip = ctx.eszkoz.rip;
        if (!routerPort(ctx.eszkoz, interfesz)) return;
        if (!rip.passziv.includes(interfesz)) rip.passziv.push(interfesz);
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [
        SZO.no,
        { szo: "passive-interface", sugo: "Az interfész ismét küld frissítést" },
        { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }
      ],
      vegrehajt(ctx, { interfesz }) {
        const rip = ctx.eszkoz.rip;
        rip.passziv = rip.passziv.filter((x) => x !== interfesz);
        valtozott(ctx, { keres: true, csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [{ szo: "auto-summary", sugo: "Automatikus összegzés az osztályhatáron (gyárilag bekapcsolva)" }],
      vegrehajt(ctx) {
        ctx.eszkoz.rip.autoSummary = true;
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [SZO.no, { szo: "auto-summary", sugo: "Az automatikus összegzés kikapcsolása: az alhálózatok maszkkal együtt mennek ki" }],
      vegrehajt(ctx) {
        ctx.eszkoz.rip.autoSummary = false;
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [{ szo: "default-information", sugo: "Alapértelmezett útvonal hirdetése" }, { szo: "originate", sugo: "A 0.0.0.0/0 hirdetése a többi routernek" }],
      vegrehajt(ctx) {
        ctx.eszkoz.rip.alapUtvonal = true;
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [SZO.no, { szo: "default-information", sugo: "Az alapértelmezett útvonal hirdetésének kikapcsolása" }, { szo: "originate", sugo: "A 0.0.0.0/0 hirdetése" }],
      vegrehajt(ctx) {
        ctx.eszkoz.rip.alapUtvonal = false;
        valtozott(ctx, { csalad: 4 });
      }
    },
    {
      modok: RR,
      szavak: [
        { szo: "timers", sugo: "A RIP időzítői" },
        { szo: "basic", sugo: "Frissítés, invalid, holddown, flush (másodpercben)" },
        { param: "szam", kulcs: "u", min: 1, max: 4294967, nev: "<1-4294967>", sugo: "Frissítési időköz (alapból 30)" },
        { param: "szam", kulcs: "i", min: 1, max: 4294967, nev: "<1-4294967>", sugo: "Ennyi idő után érvénytelen az útvonal (alapból 180)" },
        { param: "szam", kulcs: "hd", min: 0, max: 4294967, nev: "<0-4294967>", sugo: "Visszatartás – holddown (alapból 180)" },
        { param: "szam", kulcs: "fl", min: 1, max: 4294967, nev: "<1-4294967>", sugo: "Ennyi idő után törlődik az útvonal (alapból 240)" }
      ],
      vegrehajt(ctx, { u, i, hd, fl }) {
        ctx.eszkoz.rip.idozitok = { frissites: u, ervenytelen: i, visszatartas: hd, torles: fl };
      }
    },
    {
      modok: RR,
      szavak: [SZO.no, { szo: "timers", sugo: "Az időzítők visszaállítása" }, { szo: "basic", sugo: "Az alapértékek: 30, 180, 180, 240" }],
      vegrehajt(ctx) {
        ctx.eszkoz.rip.idozitok = ujRip().idozitok;
      }
    },
    // IPv6
    {
      modok: ["konfig"],
      szavak: [IPV6, { szo: "unicast-routing", sugo: "IPv6-csomagok továbbítása (gyárilag kikapcsolva)" }],
      vegrehajt(ctx) {
        ctx.eszkoz.ipv6Routing = true;
        valtozott(ctx, { keres: true, csalad: 6 });
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, IPV6, { szo: "unicast-routing", sugo: "Az IPv6-továbbítás kikapcsolása" }],
      vegrehajt(ctx) {
        ctx.eszkoz.ipv6Routing = false;
        valtozott(ctx, { csalad: 6 });
      }
    },
    {
      modok: ["konfig"],
      szavak: [IPV6, ROUTER, { szo: "rip", sugo: "RIPng (RIP IPv6-hoz)" }, { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A folyamat neve (csak ezen a routeren számít)" }],
      vegrehajt(ctx, { nev }) {
        if (!ctx.eszkoz.ipv6Routing) {
          ctx.kiir("% IPv6 routing not enabled");
          return;
        }
        if (!ctx.eszkoz.ripng[nev]) ctx.eszkoz.ripng[nev] = {};
        ctx.modValt("konfig-rtr", { ripng: nev });
        valtozott(ctx, { csalad: 6 });
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, IPV6, ROUTER, { szo: "rip", sugo: "RIPng-folyamat törlése" }, { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A folyamat neve" }],
      vegrehajt(ctx, { nev }) {
        delete ctx.eszkoz.ripng[nev];
        for (const p of ctx.eszkoz.portok) {
          if (p.ripng === nev) {
            p.ripng = "";
            p.ripngAlap = "";
          }
        }
        valtozott(ctx, { csalad: 6 });
      }
    }
  ];
  var routerKonfigParancsok = [...interfeszParancsokR, ...utvonalParancsok(), ...ripParancsok];

  // src/gyartok/ios/kimenetek/ospf.js
  function most6(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function hms(ms) {
    const s = Math.max(0, Math.ceil(ms / 1e3));
    const p = (x) => String(x).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }
  function hmsEzred(ms) {
    const e = Math.max(0, Math.floor(ms));
    const s = Math.floor(e / 1e3);
    const p = (x) => String(x).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}.${String(e % 1e3).padStart(3, "0")}`;
  }
  function rovid2(nev) {
    return nev.replace(/^GigabitEthernet/, "Gi").replace(/^Serial/, "Se").replace(/^Loopback/, "Lo");
  }
  function fejlec(r, csalad2) {
    const o = ospfBeall(r, csalad2);
    const a = ospfAllapot(r, csalad2);
    return csalad2 === 4 ? `            OSPF Router with ID (${a.rid}) (Process ID ${o.folyamat})` : `          OSPFv3 Router with ID (${a.rid}) (Process ID ${o.folyamat})`;
  }
  function fut2(r, csalad2) {
    return !!ospfBeall(r, csalad2) && ospfAllapot(r, csalad2).fut;
  }
  var ALLAPOT_ROVID = { BROADCAST: "", POINT_TO_POINT: "P2P", LOOPBACK: "LOOP" };
  function ifAllapotRovid(I) {
    if (I.allapot === "DROTHER") return "DROTH";
    if (I.allapot === "WAITING") return "WAIT";
    return ALLAPOT_ROVID[I.tipus] || I.allapot;
  }
  function showOspfNeighbor(r, csalad2) {
    if (!fut2(r, csalad2)) return [];
    const a = ospfAllapot(r, csalad2);
    const s = csalad2 === 4 ? ["", "Neighbor ID     Pri   State           Dead Time   Address         Interface"] : ["", fejlec(r, 6), "", "Neighbor ID     Pri   State           Dead Time   Interface ID    Interface"];
    const ifek = [...a.ifek].reverse();
    for (const I of ifek) {
      for (const n of I.szomszedok) {
        const szerep = szomszedSzerep(I, n);
        const allapot3 = `${n.allapot}/${szerep === "-" ? "  -" : szerep}`;
        const dead = hms(n.deadLejar - most6(r));
        const kozep = csalad2 === 4 ? n.cim.padEnd(16) : String(n.ifId).padEnd(16);
        s.push(`${n.rid.padEnd(15)}${String(n.prioritas).padStart(4)}   ${allapot3.padEnd(16)}${dead.padEnd(12)}${kozep}${I.port}`);
      }
    }
    if (csalad2 === 6) s.push("");
    return s;
  }
  function showOspfIntBrief(r, csalad2) {
    if (!fut2(r, csalad2)) return [];
    const o = ospfBeall(r, csalad2);
    const a = ospfAllapot(r, csalad2);
    const s = [csalad2 === 4 ? "Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C" : "Interface    PID   Area            Intf ID    Cost  State Nbrs F/C"];
    for (const I of [...a.ifek].reverse()) {
      const p = r.portok.find((x) => x.nev === I.port);
      const teljes = I.szomszedok.filter((n) => n.allapot === "FULL").length;
      const kozep = csalad2 === 4 ? `${p.ip}/${prefixHossz(p.maszk)}`.padEnd(19) : String(interfeszAzon(r, p)).padEnd(11);
      s.push(`${rovid2(p.nev).padEnd(13)}${String(o.folyamat).padEnd(6)}${String(I.terulet).padEnd(16)}${kozep}${String(koltseg(r, p, csalad2)).padEnd(6)}${ifAllapotRovid(I).padEnd(6)}${teljes}/${I.szomszedok.length}`);
    }
    return s;
  }
  function ifReszletek(r, csalad2, p) {
    const o = ospfBeall(r, csalad2);
    const a = ospfAllapot(r, csalad2);
    const I = a.ifek.find((x) => x.port === p.nev);
    const fejSor = `${p.nev} is ${p.leallitva ? "administratively down" : portFent(p) ? "up" : "down"}, line protocol is ${portFent(p) ? "up" : "down"}`;
    const t = ospfTerulet(r, p, csalad2);
    if (!t) return [fejSor, `  ${csalad2 === 4 ? "OSPF" : "OSPFv3"} not enabled on this interface`];
    if (!I) {
      return [
        fejSor,
        csalad2 === 4 ? `  Internet Address ${p.ip}/${prefixHossz(p.maszk)}, Area ${t.terulet}` : `  Area ${t.terulet}, Process ID ${o.folyamat}`,
        `  Process ID ${o.folyamat}, Router ID ${a.rid || "0.0.0.0"}, Network Type ${I ? I.tipus : "BROADCAST"}, Cost: ${koltseg(r, p, csalad2)}`,
        "  Interface is down"
      ];
    }
    const s = [fejSor];
    const tip = I.tipus;
    if (csalad2 === 4) {
      s.push(`  Internet Address ${p.ip}/${prefixHossz(p.maszk)}, Area ${I.terulet}, Attached via ${t.mod === "network" ? "Network Statement" : "Interface Enable"}`);
      s.push(`  Process ID ${o.folyamat}, Router ID ${a.rid}, Network Type ${tip}, Cost: ${koltseg(r, p, csalad2)}`);
    } else {
      s.push(`  Link Local Address ${ipv6Szoveg(portLinkLocal(p))}, Interface ID ${interfeszAzon(r, p)}`);
      s.push(`  Area ${I.terulet}, Process ID ${o.folyamat}, Instance ID 0, Router ID ${a.rid}`);
      s.push(`  Network Type ${tip}, Cost: ${koltseg(r, p, csalad2)}`);
    }
    if (tip === "LOOPBACK") {
      s.push(`  Loopback interface is treated as a stub Host`);
      return s;
    }
    const allapotNev = I.allapot === "P2P" ? "POINT_TO_POINT" : I.allapot;
    s.push(`  Transmit Delay is 1 sec, State ${allapotNev}${tip === "BROADCAST" ? `, Priority ${(csalad2 === 4 ? p.ospf : p.ospf6).prioritas}` : ""}`);
    if (tip === "BROADCAST") {
      if (I.dr) s.push(csalad2 === 4 ? `  Designated Router (ID) ${I.dr.rid}, Interface address ${I.dr.cim}` : `  Designated Router (ID) ${I.dr.rid}, local address ${I.dr.cim}`);
      else s.push("  No designated router on this network");
      if (I.bdr) s.push(csalad2 === 4 ? `  Backup Designated router (ID) ${I.bdr.rid}, Interface address ${I.bdr.cim}` : `  Backup Designated router (ID) ${I.bdr.rid}, local address ${I.bdr.cim}`);
      else s.push("  No backup designated router on this network");
    }
    s.push(`  Timer intervals configured, Hello ${I.idok.hello}, Dead ${I.idok.dead}, Wait ${I.idok.dead}, Retransmit 5`);
    if (I.passziv) s.push("    No Hellos (Passive interface)");
    else s.push(`    Hello due in ${hms(I.kovHello - most6(r))}`);
    if (csalad2 === 4) {
      const h = p.ospf.hitelesites;
      if (h === "md5") {
        const ids = Object.keys(p.ospf.kulcsok).map(Number).sort((x, y) => y - x);
        s.push("  Cryptographic authentication enabled");
        s.push(ids.length ? `    Youngest key id is ${ids[0]}` : "    No key configured, using default key id 0");
      } else if (h === "egyszeru") {
        s.push("  Simple password authentication enabled");
      }
    }
    const teljes = I.szomszedok.filter((n) => n.allapot === "FULL");
    s.push(`  Neighbor Count is ${I.szomszedok.length}, Adjacent neighbor count is ${teljes.length}`);
    for (const n of teljes) {
      const sz = szomszedSzerep(I, n);
      const megj = sz === "DR" ? "  (Designated Router)" : sz === "BDR" ? "  (Backup Designated Router)" : "";
      s.push(`    Adjacent with neighbor ${n.rid}${megj}`);
    }
    s.push("  Suppress hello for 0 neighbor(s)");
    return s;
  }
  function showOspfInterface(r, csalad2, nev = null) {
    if (!ospfBeall(r, csalad2)) return [];
    if (nev) {
      const p = r.portok.find((x) => x.nev === nev);
      return p ? ifReszletek(r, csalad2, p) : [];
    }
    if (!fut2(r, csalad2)) return [];
    const a = ospfAllapot(r, csalad2);
    const s = [];
    for (const I of a.ifek) s.push(...ifReszletek(r, csalad2, r.portok.find((x) => x.nev === I.port)));
    return s;
  }
  function seq(n) {
    return `0x${(n >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;
  }
  function showOspfDatabase(r, csalad2) {
    if (!fut2(r, csalad2)) return [];
    const db = ospfAdatbazis(r, csalad2);
    const s = ["", fejlec(r, csalad2)];
    const kor3 = (l) => String(lsaKor(r, l)).padEnd(12);
    if (csalad2 === 4) {
      for (const { terulet, lsak } of db.teruletek) {
        const rt = lsak.filter((l) => l.tipus === "router").sort((x, y) => ipSzam(x.lsId) - ipSzam(y.lsId));
        const nt = lsak.filter((l) => l.tipus === "network").sort((x, y) => ipSzam(x.lsId) - ipSzam(y.lsId));
        s.push("", `                Router Link States (Area ${terulet})`, "", "Link ID         ADV Router      Age         Seq#       Checksum Link count");
        for (const l of rt) s.push(`${l.lsId.padEnd(16)}${l.adv.padEnd(16)}${kor3(l)}${seq(l.sorszam)} ${lsaOsszeg(l)} ${l.torzs.linkek.length}`);
        if (nt.length) {
          s.push("", `                Net Link States (Area ${terulet})`, "", "Link ID         ADV Router      Age         Seq#       Checksum");
          for (const l of nt) s.push(`${l.lsId.padEnd(16)}${l.adv.padEnd(16)}${kor3(l)}${seq(l.sorszam)} ${lsaOsszeg(l)}`);
        }
      }
      if (db.kulso.length) {
        s.push("", "                Type-5 AS External Link States", "", "Link ID         ADV Router      Age         Seq#       Checksum Tag");
        for (const l of db.kulso) s.push(`${l.lsId.padEnd(16)}${l.adv.padEnd(16)}${kor3(l)}${seq(l.sorszam)} ${lsaOsszeg(l)} ${l.torzs.tag}`);
      }
      s.push("");
      return s;
    }
    const kor6 = (l) => String(lsaKor(r, l)).padEnd(12);
    const rendez = (x, y) => ipSzam(x.adv) - ipSzam(y.adv) || Number(x.lsId) - Number(y.lsId);
    for (const { terulet, lsak } of db.teruletek) {
      const rt = lsak.filter((l) => l.tipus === "router").sort(rendez);
      const nt = lsak.filter((l) => l.tipus === "network").sort(rendez);
      const lt = lsak.filter((l) => l.tipus === "link").sort(rendez);
      const pt = lsak.filter((l) => l.tipus === "prefix").sort(rendez);
      s.push("", `                Router Link States (Area ${terulet})`, "", "ADV Router       Age         Seq#        Fragment ID  Link count  Bits");
      for (const l of rt) {
        s.push(`${l.adv.padEnd(17)}${kor6(l)}${seq(l.sorszam).padEnd(12)}${"0".padEnd(13)}${String(l.torzs.linkek.length).padEnd(12)}${l.torzs.asbr ? "E" : "None"}`);
      }
      if (nt.length) {
        s.push("", `                Net Link States (Area ${terulet})`, "", "ADV Router       Age         Seq#        Link ID    Rtr count");
        for (const l of nt) s.push(`${l.adv.padEnd(17)}${kor6(l)}${seq(l.sorszam).padEnd(12)}${l.lsId.padEnd(11)}${l.torzs.routerek.length}`);
      }
      if (lt.length) {
        s.push("", `                Link (Type-8) Link States (Area ${terulet})`, "", "ADV Router       Age         Seq#        Link ID    Interface");
        for (const l of lt) s.push(`${l.adv.padEnd(17)}${kor6(l)}${seq(l.sorszam).padEnd(12)}${l.lsId.padEnd(11)}${rovid2(l.link || "")}`);
      }
      if (pt.length) {
        s.push("", `                Intra Area Prefix Link States (Area ${terulet})`, "", "ADV Router       Age         Seq#        Link ID    Ref-lstype  Ref-LSID");
        for (const l of pt) {
          s.push(`${l.adv.padEnd(17)}${kor6(l)}${seq(l.sorszam).padEnd(12)}${l.lsId.padEnd(11)}${(l.torzs.ref === "router" ? "0x2001" : "0x2002").padEnd(12)}${l.torzs.refId}`);
        }
      }
    }
    if (db.kulso.length) {
      s.push("", "                Type-5 AS External Link States", "", "ADV Router       Age         Seq#        Prefix");
      for (const l of db.kulso) s.push(`${l.adv.padEnd(17)}${kor6(l)}${seq(l.sorszam).padEnd(12)}${l.torzs.prefix}`);
    }
    s.push("");
    return s;
  }
  function showOspf(r, csalad2) {
    if (!fut2(r, csalad2)) return [];
    const o = ospfBeall(r, csalad2);
    const a = ospfAllapot(r, csalad2);
    const db = ospfAdatbazis(r, csalad2);
    const s = [csalad2 === 4 ? ` Routing Process "ospf ${o.folyamat}" with ID ${a.rid}` : ` Routing Process "ospfv3 ${o.folyamat}" with ID ${a.rid}`];
    s.push(` Start time: ${hmsEzred(a.indulas)}, Time elapsed: ${hmsEzred(most6(r) - a.indulas)}`);
    if (csalad2 === 4) s.push(" Supports only single TOS(TOS0) routes");
    const asbr = db.kulso.some((l) => l.adv === a.rid);
    if (asbr) s.push(" It is an autonomous system boundary router", " Redistributing External Routes from,");
    s.push(` Number of external LSA ${db.kulso.length}`);
    const teruletek = [...new Set(a.ifek.map((I) => I.terulet))].sort((x, y) => x - y);
    s.push(` Number of areas in this router is ${teruletek.length}. ${teruletek.length} normal 0 stub 0 nssa`);
    s.push(` Reference bandwidth unit is ${o.referencia} mbps`);
    for (const T of teruletek) {
      const lsak = (db.teruletek.find((x) => x.terulet === T) || { lsak: [] }).lsak;
      const ifSzam = a.ifek.filter((I) => I.terulet === T).length;
      s.push(`    Area ${T === 0 ? "BACKBONE(0)" : T}`);
      s.push(`        Number of interfaces in this area is ${ifSzam}`);
      if (csalad2 === 4) {
        const md52 = r.portok.some((p) => a.ifek.some((I) => I.port === p.nev && I.terulet === T) && p.ospf.hitelesites === "md5");
        s.push(md52 ? "        Area has no authentication (interface-level authentication is configured)" : "        Area has no authentication");
      }
      if (a.spfIdo !== null) s.push(`        SPF algorithm last executed ${hmsEzred(most6(r) - a.spfIdo)} ago`);
      s.push(`        SPF algorithm executed ${a.spfSzam} times`);
      s.push(`        Number of LSA ${lsak.length}`);
    }
    s.push("");
    return s;
  }
  function ipProtocolsOspf(r) {
    const o = r.ospf;
    if (!o) return [];
    const a = ospfAllapot(r, 4);
    const db = ospfAdatbazis(r, 4);
    const s = [
      `Routing Protocol is "ospf ${o.folyamat}"`,
      "  Outgoing update filter list for all interfaces is not set",
      "  Incoming update filter list for all interfaces is not set",
      `  Router ID ${a.fut ? a.rid : o.routerId || "0.0.0.0"}`
    ];
    if (db.kulso.some((l) => l.adv === a.rid)) s.push("  It is an autonomous system boundary router", " Redistributing External Routes from,");
    const teruletek = [...new Set(a.ifek.map((I) => I.terulet))];
    const n = Math.max(teruletek.length, o.halozatok.length ? 1 : 0);
    s.push(`  Number of areas in this router is ${n}. ${n} normal 0 stub 0 nssa`);
    s.push(`  Maximum path: ${o.maxUtak}`);
    s.push("  Routing for Networks:");
    for (const h of o.halozatok) s.push(`    ${h.cim} ${h.wildcard} area ${h.terulet}`);
    const expl = r.portok.filter((p) => p.ospf.folyamat === o.folyamat && p.ospf.terulet !== null);
    const expT = [...new Set(expl.map((p) => p.ospf.terulet))].sort((x, y) => x - y);
    for (const T of expT) {
      s.push(`  Routing on Interfaces Configured Explicitly (Area ${T}):`);
      for (const p of expl.filter((x) => x.ospf.terulet === T)) s.push(`    ${p.nev}`);
    }
    const passz = r.portok.filter((p) => passzivE(r, p, 4));
    if (passz.length) {
      s.push("  Passive Interface(s):");
      for (const p of passz) s.push(`    ${p.nev}`);
    }
    s.push("  Routing Information Sources:", "    Gateway         Distance      Last Update");
    const forrasok = [];
    for (const { lsak } of db.teruletek) for (const l of lsak) if (l.tipus === "router" && l.adv !== a.rid) forrasok.push(l);
    forrasok.sort((x, y) => ipSzam(x.adv) - ipSzam(y.adv));
    for (const l of forrasok) s.push(`    ${l.adv.padEnd(15)}${"110".padStart(9)}      ${hms(most6(r) - l.ido)}`);
    s.push("  Distance: (default is 110)", "");
    return s;
  }
  function ipv6ProtocolsOspf(r) {
    const o = r.ospf6;
    if (!o) return [];
    const a = ospfAllapot(r, 6);
    const db = ospfAdatbazis(r, 6);
    const s = [`IPv6 Routing Protocol is "ospf ${o.folyamat}"`, `  Router ID ${a.fut ? a.rid : o.routerId || "0.0.0.0"}`];
    if (db.kulso.some((l) => l.adv === a.rid)) s.push("  Autonomous system boundary router");
    const teruletek = [...new Set(a.ifek.map((I) => I.terulet))].sort((x, y) => x - y);
    s.push(`  Number of areas: ${teruletek.length} normal, 0 stub, 0 nssa`);
    for (const T of teruletek) {
      s.push(`  Interfaces (Area ${T}):`);
      for (const I of a.ifek.filter((x) => x.terulet === T)) s.push(`    ${I.port}`);
    }
    s.push("  Redistribution:", "    None");
    return s;
  }

  // src/gyartok/ios/kimenetek/eigrp.js
  function most7(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function hms2(ms) {
    const s = Math.max(0, Math.floor(ms / 1e3));
    const p = (x) => String(x).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }
  function rovid3(nev) {
    return nev.replace(/^GigabitEthernet/, "Gi").replace(/^FastEthernet/, "Fa").replace(/^Serial/, "Se").replace(/^Loopback/, "Lo");
  }
  function fut3(r, csalad2) {
    const e = eigrpBeall(r, csalad2);
    return !!e && eigrpAllapot(r, csalad2).fut;
  }
  function fejlec2(r, csalad2, mi) {
    const e = eigrpBeall(r, csalad2);
    return `EIGRP-${csalad2 === 4 ? "IPv4" : "IPv6"} ${mi} for AS(${e.as})`;
  }
  function cimSzoveg(csalad2, halozat, hossz) {
    return csalad2 === 4 ? `${ipSzoveg(halozat)}/${hossz}` : `${ipv6Szoveg(halozat)}/${hossz}`;
  }
  function showEigrpNeighbors(r, csalad2) {
    if (!fut3(r, csalad2)) return [];
    const s = [
      fejlec2(r, csalad2, "Neighbors"),
      "H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq",
      "                                                   (sec)         (ms)       Cnt Num"
    ];
    for (const n of eigrpSzomszedok(r, csalad2)) {
      const hold = Math.max(0, Math.ceil((n.holdLejar - most7(r)) / 1e3));
      const vege = `${String(hold).padStart(4)} ${hms2(most7(r) - n.kezd)}${String(10).padStart(5)}${String(100).padStart(6)}  0  ${n.seq || 1}`;
      if (csalad2 === 4) {
        s.push(`${String(n.h).padEnd(4)}${n.cim.padEnd(24)}${rovid3(n.port).padEnd(23)}${vege}`);
      } else {
        s.push(`${String(n.h).padEnd(4)}${"Link-local address:".padEnd(24)}${rovid3(n.port).padEnd(23)}${vege}`);
        s.push(`    ${n.cim}`);
      }
    }
    return s;
  }
  function showEigrpInterfaces(r, csalad2) {
    if (!fut3(r, csalad2)) return [];
    const a = eigrpAllapot(r, csalad2);
    const s = [
      fejlec2(r, csalad2, "Interfaces"),
      "                        Xmit Queue   PeerQ        Mean   Pacing Time   Multicast    Pending",
      "Interface        Peers  Un/Reliable  Un/Reliable  SRTT   Un/Reliable   Flow Timer   Routes"
    ];
    for (const I of a.ifek) {
      if (I.passziv) continue;
      const srtt = I.szomszedok.length ? 10 : 0;
      s.push(`${rovid3(I.port).padEnd(17)}${String(I.szomszedok.length).padStart(2)}        0/0       0/0     ${String(srtt).padStart(6)}       0/${I.szomszedok.length ? 15 : 0}${String(I.szomszedok.length ? 50 : 0).padStart(12)}${"0".padStart(12)}`);
    }
    return s;
  }
  var KODOK = [
    "Codes: P - Passive, A - Active, U - Update, Q - Query, R - Reply,",
    "       r - reply Status, s - sia Status"
  ];
  function showEigrpTopology(r, csalad2) {
    if (!fut3(r, csalad2)) return [];
    const e = eigrpBeall(r, csalad2);
    const a = eigrpAllapot(r, csalad2);
    const s = [`EIGRP-${csalad2 === 4 ? "IPv4" : "IPv6"} Topology Table for AS(${e.as})/ID(${a.rid})`, ...KODOK, ""];
    for (const t of eigrpTopologia(r, csalad2)) {
      const cim2 = cimSzoveg(csalad2, t.halozat, t.hossz);
      if (t.sajat) {
        s.push(`${t.allapot} ${cim2}, 1 successors, FD is ${t.legjobb}`);
        const port3 = r.portok.find((p) => portE(r, p, csalad2, t));
        s.push(`        via Connected, ${port3 ? port3.nev : ""}`);
        continue;
      }
      if (t.osszegzes) {
        s.push(`${t.allapot} ${cim2}, 1 successors, FD is ${t.legjobb}`);
        s.push("        via Summary (" + t.legjobb + "/0), Null0");
        continue;
      }
      const successorok = t.forrasok.filter((f) => f.successor);
      const fsek = t.forrasok.filter((f) => f.fs);
      s.push(`${t.allapot} ${cim2}, ${successorok.length} successors, FD is ${t.fd}`);
      for (const f of [...successorok, ...fsek]) {
        s.push(`        via ${f.cim} (${f.metrika}/${f.ad}), ${f.port}`);
      }
    }
    return s;
  }
  function portE(r, p, csalad2, t) {
    if (csalad2 === 4) {
      if (!p.ip) return false;
      return prefixHossz(p.maszk) === t.hossz && halozatSzam(ipSzam(p.ip), t.hossz) === t.halozat;
    }
    return p.ipv6.some((c) => c.hossz === t.hossz && ipv6Szoveg(ipv6Halozat(ipv6Elemez(c.cim), c.hossz)) === ipv6Szoveg(t.halozat));
  }
  function showEigrpTopologyHalozat(r, csalad2, szoveg) {
    if (!fut3(r, csalad2)) return [];
    const e = eigrpBeall(r, csalad2);
    const a = eigrpAllapot(r, csalad2);
    const [h, l] = szoveg.split("/");
    const hossz = Number(l);
    const cim2 = csalad2 === 4 ? halozatSzam(ipSzam(h), hossz) : ipv6Halozat(ipv6Elemez(h), hossz);
    const t = eigrpTopologia(r, csalad2).find((x) => x.hossz === hossz && cimSzoveg(csalad2, x.halozat, x.hossz) === cimSzoveg(csalad2, cim2, hossz));
    if (!t) return [`%Entry ${cimSzoveg(csalad2, cim2, hossz)} not in topology table`];
    const s = [`EIGRP-${csalad2 === 4 ? "IPv4" : "IPv6"} Topology Entry for AS(${e.as})/ID(${a.rid}) for ${cimSzoveg(csalad2, t.halozat, t.hossz)}`];
    const successorok = t.forrasok.filter((f) => f.successor);
    const fsek = t.forrasok.filter((f) => f.fs);
    const db = t.sajat || t.osszegzes ? 1 : successorok.length;
    s.push(`  State is ${t.allapot === "A" ? "Active" : "Passive"}, Query origin flag is 1, ${db} Successor(s), FD is ${t.sajat || t.osszegzes ? t.legjobb : t.fd}`);
    s.push("  Descriptor Blocks:");
    if (t.sajat) {
      const port3 = r.portok.find((p) => portE(r, p, csalad2, t));
      s.push(`  0.0.0.0 (${port3 ? port3.nev : ""}), from Connected, Send flag is 0x0`);
      s.push(`      Composite metric is (${t.legjobb}/0), Route is Internal`);
      s.push(...vektorSorok(r, t.sajat, port3, a.rid));
      return s;
    }
    if (t.osszegzes) {
      s.push("  0.0.0.0 (Null0), from Summary, Send flag is 0x0");
      s.push(`      Composite metric is (${t.legjobb}/0), Route is Internal`);
      return s;
    }
    for (const f of [...successorok, ...fsek]) {
      s.push(`  ${f.cim} (${f.port}), from ${f.cim}, Send flag is 0x0`);
      s.push(`      Composite metric is (${f.metrika}/${f.ad}), Route is Internal`);
      s.push(...vektorSorok(r, f.vektor, null, f.honnan, f.hop));
    }
    return s;
  }
  function vektorSorok(r, v, port3, honnan, hop = 0) {
    const sav = port3 ? savszelesseg(port3) : v.savszel;
    const kes = port3 ? keseses(port3) : v.keses;
    return [
      "      Vector metric:",
      `        Minimum bandwidth is ${sav} Kbit`,
      `        Total delay is ${kes} microseconds`,
      "        Reliability is 255/255",
      "        Load is 1/255",
      "        Minimum MTU is 1500",
      `        Hop count is ${hop}`,
      `        Originating router is ${honnan || "0.0.0.0"}`
    ];
  }
  function ipProtocolsEigrp(r) {
    const e = r.eigrp;
    if (!e) return [];
    const a = eigrpAllapot(r, 4);
    const s = [
      `Routing Protocol is "eigrp ${e.as}"`,
      "  Outgoing update filter list for all interfaces is not set",
      "  Incoming update filter list for all interfaces is not set",
      "  Default networks flagged in outgoing updates",
      "  Default networks accepted from incoming updates",
      `  Redistributing: eigrp ${e.as}`,
      `  EIGRP-IPv4 Protocol for AS(${e.as})`,
      "    Metric weight K1=1, K2=0, K3=1, K4=0, K5=0",
      "    NSF-aware route hold timer is 240",
      `    Router-ID: ${a.rid || "0.0.0.0"}`,
      "    Topology : 0 (base)",
      "      Active Timer: 3 min",
      `      Distance: internal ${EIGRP_AD} external ${EIGRP_KULSO_AD}`,
      `      Maximum path: ${e.maxUtak}`,
      "      Maximum hopcount 100",
      "      Maximum metric variance 1",
      "",
      `  Automatic Summarization: ${e.autoSummary ? "enabled" : "disabled"}`,
      `  Maximum path: ${e.maxUtak}`,
      "  Routing for Networks:"
    ];
    for (const n of e.halozatok) {
      s.push(`    ${n.wildcard ? `${n.cim}/${prefixHossz(invertal(n.wildcard))}` : n.cim}`);
    }
    const passz = r.portok.filter((p) => passzivE2(r, p, 4));
    if (passz.length) {
      s.push("  Passive Interface(s):");
      for (const p of passz) s.push(`    ${p.nev}`);
    }
    s.push("  Routing Information Sources:", "    Gateway         Distance      Last Update");
    for (const f of a.forrasok.slice().sort((x, y) => ipSzam(x.cim) - ipSzam(y.cim))) {
      s.push(`    ${f.cim.padEnd(15)}${String(EIGRP_AD).padStart(9)}      ${hms2(most7(r) - f.ido)}`);
    }
    s.push(`  Distance: internal ${EIGRP_AD} external ${EIGRP_KULSO_AD}`, "");
    return s;
  }
  function invertal(wc) {
    return ipSzoveg(~ipSzam(wc) >>> 0);
  }
  function ipv6ProtocolsEigrp(r) {
    const e = r.eigrp6;
    if (!e) return [];
    const a = eigrpAllapot(r, 6);
    const s = [
      `IPv6 Routing Protocol is "eigrp ${e.as}"`,
      "  EIGRP-IPv6 Protocol for AS(" + e.as + ")",
      "    Metric weight K1=1, K2=0, K3=1, K4=0, K5=0",
      "    NSF-aware route hold timer is 240",
      `    Router-ID: ${a.rid || "0.0.0.0"}`,
      "    Topology : 0 (base)",
      "      Active Timer: 3 min",
      `      Distance: internal ${EIGRP_AD} external ${EIGRP_KULSO_AD}`,
      `      Maximum path: ${e.maxUtak}`,
      "      Maximum hopcount 100",
      "      Maximum metric variance 1"
    ];
    if (e.leallitva) s.push("    EIGRP is shutdown");
    s.push("  Interfaces:");
    for (const I of a.ifek) s.push(`    ${I.port}`);
    s.push("  Redistribution:", "    None");
    return s;
  }
  function eigrpKonfigSorok(e, fej, csalad2) {
    const s = [`${fej} ${e.as}`];
    if (e.leallitva) s.push(" shutdown");
    if (e.routerId) s.push(` eigrp router-id ${e.routerId}`);
    if (e.passzivAlap) {
      s.push(" passive-interface default");
      for (const p of e.nemPassziv) s.push(` no passive-interface ${p}`);
    } else {
      for (const p of e.passziv) s.push(` passive-interface ${p}`);
    }
    for (const n of e.halozatok) s.push(` network ${n.cim}${n.wildcard ? ` ${n.wildcard}` : ""}`);
    if (csalad2 === 4 && !e.autoSummary) s.push(" no auto-summary");
    if (e.maxUtak !== 4) s.push(` maximum-paths ${e.maxUtak}`);
    s.push("!");
    return s;
  }

  // src/gyartok/ios/kimenetek/bgp.js
  var STATUSZ_FEJ = [
    "Status codes: s suppressed, d damped, h history, * valid, > best, i - internal, ",
    "              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter, ",
    "              x best-external, a additional-path, c RIB-compressed, ",
    "              t secondary path, L long-lived-stale,",
    "Origin codes: i - IGP, e - EGP, ? - incomplete",
    "RPKI validation codes: V valid, I invalid, N Not found",
    "",
    "     Network          Next Hop            Metric LocPrf Weight Path"
  ];
  function halozatIr(halozat, hossz) {
    const o = osztalyos(halozat);
    if (o.halozat === halozat && o.hossz === hossz) return ipSzoveg(halozat);
    return `${ipSzoveg(halozat)}/${hossz}`;
  }
  function utSor(u, elsoSor, halozatSzoveg) {
    const st = ` ${u.ribHiba ? "r" : u.ervenyes ? "*" : " "}${u.legjobb ? ">" : " "}${u.fajta === "ibgp" ? "i" : " "} `;
    const halo = elsoSor ? halozatSzoveg : "";
    const metrika2 = u.med === void 0 ? "" : String(u.med);
    const lp = u.localPref !== void 0 ? String(u.localPref) : u.fajta === "ibgp" ? "100" : "";
    const suly = u.honnan === null ? SAJAT_SULY : 0;
    const ut = [...u.asPath, u.origin].join(" ");
    return `${st}${halo.padEnd(17)}${u.kovetkezo.padEnd(20)}${metrika2.padStart(6)} ${lp.padStart(6)} ${String(suly).padStart(6)} ${ut}`;
  }
  function tablaSorok(bejegyzesek) {
    const s = [];
    for (const b of bejegyzesek) {
      const nev = halozatIr(b.halozat, b.hossz);
      b.utak.forEach((u, i) => s.push(utSor(u, i === 0, nev)));
    }
    return s;
  }
  function showIpBgp(r) {
    const a = bgpAllapot(r);
    if (!a.fut) return [];
    const t = bgpTabla(r);
    if (!t.length) return [];
    return [`BGP table version is ${a.verzio}, local router ID is ${a.rid}`, ...STATUSZ_FEJ, ...tablaSorok(t)];
  }
  function showIpBgpHalozat(r, cim2, maszk) {
    const a = bgpAllapot(r);
    if (!a.fut) return ["% BGP not active"];
    const t = bgpTabla(r);
    const n = ipSzam(cim2);
    let b;
    if (maszk) b = t.find((x) => x.halozat === n && x.hossz === prefixHossz(maszk));
    else {
      for (const x of t) {
        const h = x.hossz;
        const m = h === 0 ? 0 : 4294967295 << 32 - h >>> 0;
        if ((n & m) >>> 0 === x.halozat && (!b || h > b.hossz)) b = x;
      }
    }
    if (!b) return ["% Network not in table"];
    const legjobbIdx = b.utak.findIndex((u) => u.legjobb);
    const s = [
      `BGP routing table entry for ${ipSzoveg(b.halozat)}/${b.hossz}, version ${a.verzio}`,
      `Paths: (${b.utak.length} available, ${legjobbIdx >= 0 ? `best #${legjobbIdx + 1}` : "no best path"}, table default)`
    ];
    const hirdetett = bgpSzomszedok(r).filter((n2) => n2.allapot === "Established" && bgpHirdetett(r, n2.kulcs).some((x) => x.kulcs === b.kulcs));
    if (hirdetett.length) s.push("  Advertised to update-groups:", "     1");
    else s.push("  Not advertised to any peer");
    for (const u of b.utak) {
      s.push("  Refresh Epoch 1");
      if (u.honnan === null) {
        s.push("  Local", `    0.0.0.0 from 0.0.0.0 (${a.rid})`);
        s.push(`      Origin IGP, metric ${u.med || 0}, localpref 100, weight ${SAJAT_SULY}, valid, sourced, local${u.legjobb ? ", best" : ""}`);
      } else {
        s.push(`  ${u.asPath.join(" ")}`, `    ${u.kovetkezo} from ${u.cim} (${u.rid})`);
        const reszek = [`Origin ${u.origin === "i" ? "IGP" : u.origin === "e" ? "EGP" : "incomplete"}`];
        if (u.med !== void 0) reszek.push(`metric ${u.med}`);
        reszek.push(`localpref ${u.localPref === void 0 ? 100 : u.localPref}`, u.ervenyes ? "valid" : "inaccessible", u.fajta === "ibgp" ? "internal" : "external");
        if (u.legjobb) reszek.push("best");
        s.push(`      ${reszek.join(", ")}`);
      }
      s.push(`      rx pathid: 0, tx pathid: ${u.legjobb ? "0x0" : "0"}`);
    }
    return s;
  }
  function fenLent(n) {
    if (n.allapot === "Established") return kor2(n.ido - n.fel);
    if (n.le === null) return "never";
    return kor2(n.ido - n.le);
  }
  function showIpBgpSummary(r) {
    const a = bgpAllapot(r);
    const cfg = bgpKonfig(r);
    if (!cfg) return ["% BGP not active"];
    const t = bgpTabla(r);
    const utDb = t.reduce((x, b) => x + b.utak.length, 0);
    const attrDb = new Set(t.flatMap((b) => b.utak.map((u) => `${u.asPath.join(" ")}|${u.kovetkezo}`))).size;
    const asDb = new Set(t.flatMap((b) => b.utak.filter((u) => u.asPath.length).map((u) => u.asPath.join(" ")))).size;
    const legjobbDb = t.filter((b) => b.utak.some((u) => u.legjobb)).length;
    const mem = t.length * 248 + utDb * 136 + attrDb * 280 + asDb * 24;
    const s = [
      `BGP router identifier ${a.rid || "0.0.0.0"}, local AS number ${cfg.as}`,
      `BGP table version is ${a.verzio}, main routing table version ${a.verzio}`
    ];
    if (t.length) {
      s.push(
        `${t.length} network entries using ${t.length * 248} bytes of memory`,
        `${utDb} path entries using ${utDb * 136} bytes of memory`,
        `${attrDb}/${legjobbDb} BGP path/bestpath attribute entries using ${attrDb * 280} bytes of memory`,
        `${asDb} BGP AS-PATH entries using ${asDb * 24} bytes of memory`,
        "0 BGP route-map cache entries using 0 bytes of memory",
        "0 BGP filter-list cache entries using 0 bytes of memory",
        `BGP using ${mem} total bytes of memory`,
        `BGP activity ${t.length}/0 prefixes, ${utDb}/0 paths, scan interval 60 secs`
      );
    }
    s.push("", "Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd");
    for (const n of bgpSzomszedok(r)) {
      const allapot3 = n.leallitva ? "Idle (Admin)" : n.allapot === "Established" ? String(n.elotag).padStart(8) : n.allapot;
      const tbl = n.allapot === "Established" ? a.verzio : 1;
      s.push(`${n.cim.padEnd(16)}4${String(n.remoteAs).padStart(13)}${String(n.kapottDb).padStart(8)}${String(n.kuldott).padStart(8)}` + `${String(tbl).padStart(9)}${"0".padStart(5)}${"0".padStart(5)} ${fenLent(n).padEnd(8)} ${allapot3}`.trimEnd());
    }
    return s;
  }
  function showIpBgpNeighbors(r, cim2 = null) {
    const a = bgpAllapot(r);
    const cfg = bgpKonfig(r);
    if (!cfg) return ["% BGP not active"];
    const lista7 = bgpSzomszedok(r).filter((n) => !cim2 || n.cim === cim2);
    if (cim2 && !lista7.length) return ["% No such neighbor or address family"];
    const s = [];
    for (const n of lista7) {
      const ido2 = n.ido;
      s.push(`BGP neighbor is ${n.cim},  remote AS ${n.remoteAs}, ${n.fajta === "ibgp" ? "internal" : "external"} link`);
      if (n.leiras) s.push(` Description: ${n.leiras}`);
      s.push(`  BGP version 4, remote router ID ${n.allapot === "Established" ? n.remoteRid : "0.0.0.0"}`);
      if (n.leallitva) s.push("  BGP state = Idle, Administratively shut down");
      else s.push(`  BGP state = ${n.allapot}${n.allapot === "Established" ? `, up for ${kor2(ido2 - n.fel)}` : ""}`);
      if (n.allapot === "Established") {
        s.push(`  Last read ${kor2(ido2 - n.utolsoOlvas)}, last write ${kor2(ido2 - n.utolsoIr)}, hold time is ${ALAP_HOLD2}, keepalive interval is ${ALAP_KEEPALIVE} seconds`);
        s.push("  Neighbor sessions:", "    1 active, is not multisession capable (disabled)");
      } else {
        s.push(`  Last read never, last write never, hold time is ${ALAP_HOLD2}, keepalive interval is ${ALAP_KEEPALIVE} seconds`);
      }
      const st = n.stat;
      const sor2 = (nev, x) => `    ${nev.padEnd(15)}${String(x[0]).padStart(10)}${String(x[1]).padStart(11)}`;
      const ossz = [0, 1].map((i) => st.open[i] + st.notification[i] + st.update[i] + st.keepalive[i]);
      s.push(
        "  Message statistics:",
        "    InQ depth is 0",
        "    OutQ depth is 0",
        "",
        "                         Sent       Rcvd",
        sor2("Opens:", st.open),
        sor2("Notifications:", st.notification),
        sor2("Updates:", st.update),
        sor2("Keepalives:", st.keepalive),
        sor2("Route Refresh:", [0, 0]),
        sor2("Total:", ossz),
        ""
      );
      s.push(
        " For address family: IPv4 Unicast",
        `  Session: ${n.cim}`,
        `  BGP table version ${a.verzio}, neighbor version ${n.allapot === "Established" ? a.verzio : 1}/0`,
        "  Output queue size : 0",
        "                                 Sent       Rcvd",
        "  Prefix activity:               ----       ----",
        `    Prefixes Current:       ${String(n.hirdetettDb).padStart(10)}${String(n.elotag).padStart(11)}`,
        ""
      );
      s.push(`  Connections established ${n.felepulesek}; dropped ${n.flapok}`);
      s.push(`  Last reset ${n.le === null ? "never" : `${kor2(ido2 - n.le)}, due to ${n.utolsoOk}`}`);
      if (n.allapot === "Established") {
        s.push(`Local host: ${n.helyiCim}, Local port: 179`, `Foreign host: ${n.cim}, Foreign port: ${3e4 + ipSzam(n.cim) % 2e4}`);
      }
      s.push("[Szimulátor] A kimenet rövidített: a valódi eszköz ennél sokkal több sort ír (időzítők, képességek, TCP-adatok).", "");
    }
    return s;
  }
  function showIpBgpNeighborUtak(r, cim2, mit) {
    const a = bgpAllapot(r);
    const n = bgpSzomszedok(r).find((x) => x.cim === cim2);
    if (!n) return ["% No such neighbor or address family"];
    if (mit === "received-routes") return [`% Inbound soft reconfiguration not enabled on ${cim2}`];
    const tabla = bgpTabla(r);
    let utak;
    if (mit === "advertised-routes") {
      utak = bgpHirdetett(r, n.kulcs).map((h) => {
        const b = tabla.find((x) => x.kulcs === h.kulcs);
        if (b) return { ...b.utak[0], legjobb: true };
        return { ...h, asPath: n.fajta === "ebgp" ? h.asPath.slice(1) : h.asPath, kovetkezo: "0.0.0.0", honnan: null, ervenyes: true, legjobb: true, fajta: "sajat" };
      });
    } else {
      utak = bgpKapott(r, n.kulcs).map((u) => {
        const b = tabla.find((x) => x.kulcs === u.kulcs);
        const sajat3 = b && b.utak.find((x) => x.honnan === n.kulcs);
        return { ...u, ervenyes: sajat3 ? sajat3.ervenyes : true, legjobb: !!(sajat3 && sajat3.legjobb) };
      });
    }
    if (!utak.length) return [];
    const s = [`BGP table version is ${a.verzio}, local router ID is ${a.rid}`, ...STATUSZ_FEJ];
    for (const u of utak) s.push(utSor(u, true, halozatIr(u.halozat, u.hossz)));
    s.push("", `Total number of prefixes ${utak.length} `);
    return s;
  }
  function ipProtocolsBgp(r) {
    const cfg = bgpKonfig(r);
    if (!cfg || r.gyarto === "mikrotik") return [];
    const szomszedok = bgpSzomszedok(r);
    const s = [
      `Routing Protocol is "bgp ${cfg.as}"`,
      "  Outgoing update filter list for all interfaces is not set",
      "  Incoming update filter list for all interfaces is not set",
      "  IGP synchronization is disabled",
      "  Automatic route summarization is disabled"
    ];
    if (szomszedok.length) {
      s.push("  Neighbor(s):", "    Address          FiltIn FiltOut DistIn DistOut Weight RouteMap");
      for (const n of szomszedok) s.push(`    ${n.cim}`);
    }
    s.push("  Maximum path: 1", "  Routing Information Sources:", "    Gateway         Distance      Last Update");
    for (const n of szomszedok) {
      if (n.allapot !== "Established" || !n.utolsoFrissites) continue;
      s.push(`    ${n.cim.padEnd(16)}${String(n.fajta === "ibgp" ? 200 : 20).padStart(8)}      ${kor2(n.ido - n.utolsoFrissites)}`);
    }
    s.push("  Distance: external 20 internal 200 local 200", "");
    return s;
  }
  function showRouteMap(r) {
    var _a, _b, _c;
    const s = [];
    for (const [nev, lista7] of Object.entries(r.routeMaps || {})) {
      for (const b of lista7) {
        s.push(`route-map ${nev}, ${b.muvelet}, sequence ${b.sorszam}`, "  Match clauses:");
        if ((_a = b.prefixListak) == null ? void 0 : _a.length) s.push(`    ip address prefix-lists: ${b.prefixListak.join(" ")} `);
        if ((_b = b.asPathok) == null ? void 0 : _b.length) s.push(`    as-path (as-path filter): ${b.asPathok.join(" ")} `);
        s.push("  Set clauses:");
        if ((_c = b.prepend) == null ? void 0 : _c.length) s.push(`    as-path prepend ${b.prepend.join(" ")}`);
        if (b.localPref !== null) s.push(`    local-preference ${b.localPref}`);
        if (b.med !== null && b.med !== void 0) s.push(`    metric ${b.med}`);
        s.push("  Policy routing matches: 0 packets, 0 bytes");
      }
    }
    return s;
  }
  var prefixSor = (e) => `seq ${e.sorszam} ${e.muvelet} ${ipSzoveg(e.halozat)}/${e.hossz}${e.ge !== null ? ` ge ${e.ge}` : ""}${e.le !== null ? ` le ${e.le}` : ""}`;
  function showPrefixList(r) {
    return Object.entries(r.prefixListak || {}).flatMap(([nev, lista7]) => [
      `ip prefix-list ${nev}: ${lista7.length} entries`,
      ...lista7.map((e) => `   ${prefixSor(e)}`)
    ]);
  }
  function showAsPathListak(r) {
    return Object.entries(r.asPathListak || {}).flatMap(([szam, lista7]) => [
      `AS path access list ${szam}`,
      ...lista7.map((e) => `    ${e.muvelet} ${e.minta}`)
    ]);
  }
  function routeMapKonfigSorok(r) {
    var _a, _b, _c;
    const s = [];
    for (const [szam, lista7] of Object.entries(r.asPathListak || {})) {
      for (const e of lista7) s.push(`ip as-path access-list ${szam} ${e.muvelet} ${e.minta}`);
    }
    if (s.length) s.push("!");
    const pl = Object.entries(r.prefixListak || {}).flatMap(([nev, lista7]) => lista7.map((e) => `ip prefix-list ${nev} ${prefixSor(e)}`));
    if (pl.length) s.push(...pl, "!");
    for (const [nev, lista7] of Object.entries(r.routeMaps || {})) {
      for (const b of lista7) {
        s.push(`route-map ${nev} ${b.muvelet} ${b.sorszam}`);
        if ((_a = b.prefixListak) == null ? void 0 : _a.length) s.push(` match ip address prefix-list ${b.prefixListak.join(" ")}`);
        if ((_b = b.asPathok) == null ? void 0 : _b.length) s.push(` match as-path ${b.asPathok.join(" ")}`);
        if ((_c = b.prepend) == null ? void 0 : _c.length) s.push(` set as-path prepend ${b.prepend.join(" ")}`);
        if (b.localPref !== null) s.push(` set local-preference ${b.localPref}`);
        if (b.med !== null && b.med !== void 0) s.push(` set metric ${b.med}`);
        s.push("!");
      }
    }
    return s;
  }
  function bgpKonfigSorok(r) {
    const b = r.bgp;
    if (!b) return [];
    const s = [`router bgp ${b.as}`];
    if (b.routerId) s.push(` bgp router-id ${b.routerId}`);
    if (b.naplo !== false) s.push(" bgp log-neighbor-changes");
    for (const n of b.halozatok) {
      const o = osztalyos(ipSzam(n.cim));
      s.push(o.hossz === n.hossz && o.halozat === ipSzam(n.cim) ? ` network ${n.cim}` : ` network ${n.cim} mask ${maszkSzoveg(n.hossz)}`);
    }
    for (const n of b.szomszedok) {
      s.push(` neighbor ${n.cim} remote-as ${n.remoteAs}`);
      if (n.leiras) s.push(` neighbor ${n.cim} description ${n.leiras}`);
      if (n.updateSource) s.push(` neighbor ${n.cim} update-source ${n.updateSource}`);
      if (n.nextHopSelf) s.push(` neighbor ${n.cim} next-hop-self`);
      if (n.routeMapBe) s.push(` neighbor ${n.cim} route-map ${n.routeMapBe} in`);
      if (n.routeMapKi) s.push(` neighbor ${n.cim} route-map ${n.routeMapKi} out`);
      if (n.leallitva) s.push(` neighbor ${n.cim} shutdown`);
    }
    s.push("!");
    return s;
  }

  // src/gyartok/ios/acl-nyelvtan.js
  var TCP_PORTOK = {
    bgp: 179,
    chargen: 19,
    daytime: 13,
    discard: 9,
    domain: 53,
    echo: 7,
    finger: 79,
    ftp: 21,
    "ftp-data": 20,
    ident: 113,
    nntp: 119,
    pop2: 109,
    pop3: 110,
    smtp: 25,
    telnet: 23,
    www: 80
  };
  var UDP_PORTOK = {
    biff: 512,
    bootpc: 68,
    bootps: 67,
    discard: 9,
    domain: 53,
    echo: 7,
    isakmp: 500,
    "netbios-ns": 137,
    ntp: 123,
    rip: 520,
    snmp: 161,
    snmptrap: 162,
    syslog: 514,
    tftp: 69,
    time: 37
  };
  var PORT_SUGO = {
    bgp: "BGP (179)",
    domain: "DNS (53)",
    ftp: "FTP-vezérlés (21)",
    "ftp-data": "FTP-adat (20)",
    pop3: "POP3 (110)",
    smtp: "SMTP (25)",
    telnet: "Telnet (23)",
    www: "Web, HTTP (80)",
    bootpc: "DHCP-kliens (68)",
    bootps: "DHCP-szerver (67)",
    ntp: "NTP (123)",
    rip: "RIP (520)",
    snmp: "SNMP (161)",
    snmptrap: "SNMP-értesítés (162)",
    syslog: "Syslog (514)",
    tftp: "TFTP (69)"
  };
  var ICMP_NEVEK = {
    "administratively-prohibited": { tipus: 3, kod: 13 },
    echo: { tipus: 8 },
    "echo-reply": { tipus: 0 },
    "host-unreachable": { tipus: 3, kod: 1 },
    "net-unreachable": { tipus: 3, kod: 0 },
    "packet-too-big": { tipus: 3, kod: 4 },
    "parameter-problem": { tipus: 12 },
    "port-unreachable": { tipus: 3, kod: 3 },
    redirect: { tipus: 5 },
    "source-quench": { tipus: 4 },
    "time-exceeded": { tipus: 11 },
    "timestamp-reply": { tipus: 14 },
    "timestamp-request": { tipus: 13 },
    traceroute: { tipus: 30 },
    "ttl-exceeded": { tipus: 11, kod: 0 },
    unreachable: { tipus: 3 }
  };
  var ICMP_SUGO = {
    echo: "Ping-kérés (8-as típus)",
    "echo-reply": "Ping-válasz (0-s típus)",
    unreachable: "„Nem elérhető” üzenetek (3-as típus)",
    "time-exceeded": "Lejárt a TTL (11-es típus) – erre épül a traceroute",
    "administratively-prohibited": "Tiltás miatti „nem elérhető” (3/13)",
    "packet-too-big": "„Túl nagy csomag” (3/4) – az MTU-felderítéshez kell"
  };
  var PROTOKOLLOK = {
    ip: "Bármilyen IP-forgalom",
    tcp: "TCP (kapcsolatalapú: web, SSH …)",
    udp: "UDP (DNS, DHCP …)",
    icmp: "ICMP (ping, hibaüzenetek)",
    ospf: "OSPF",
    eigrp: "EIGRP",
    gre: "GRE-alagút",
    esp: "IPsec ESP",
    ahp: "IPsec AH",
    igmp: "IGMP",
    pim: "PIM"
  };
  var CIM_ALT = (ki) => [
    { nev: "A.B.C.D", sugo: `${ki} címe (utána a wildcard maszk)` },
    { nev: "any", sugo: `Bármilyen ${ki}` },
    { nev: "host", sugo: `Egyetlen gép mint ${ki}` }
  ];
  var PORT_OP = [
    { nev: "eq", sugo: "Ezzel a porttal egyező" },
    { nev: "gt", sugo: "Ennél nagyobb portok" },
    { nev: "lt", sugo: "Ennél kisebb portok" },
    { nev: "neq", sugo: "Ettől különböző portok" },
    { nev: "range", sugo: "Porttartomány (két szám között)" }
  ];
  var Vege = class {
    constructor(vart, cr) {
      this.vart = vart;
      this.cr = cr;
    }
  };
  var Hiba = class {
    constructor(index, hiba = "ervenytelen") {
      this.index = index;
      this.hiba = hiba;
    }
  };
  function kulcsIllik(szo, lehetsegesek) {
    const k = szo.toLowerCase();
    if (lehetsegesek.includes(k)) return k;
    const e = lehetsegesek.filter((l) => l.startsWith(k));
    if (e.length === 1) return e[0];
    if (e.length > 1) return { ketertelmu: true };
    return null;
  }
  function wcSzam(s) {
    return ipSzam(s);
  }
  function aceElemez(szavak, standard) {
    let i = 0;
    const van = () => i < szavak.length;
    const kov = () => szavak[i];
    const ace = { proto: null, forras: null, forrasPort: null, cel: null, celPort: null, icmp: null, established: false, log: false };
    let vegeVart = null;
    const vegen = (vart) => {
      if (!vegeVart) vegeVart = vart;
    };
    const kulcs5 = (lista7, vart, cr = false) => {
      if (!van()) throw new Vege(vart, cr);
      const k = kulcsIllik(kov(), lista7);
      if (k && k.ketertelmu) throw new Hiba(i, "ketertelmu");
      return k;
    };
    const cim2 = (ki, wcOpcionalis) => {
      const vart = CIM_ALT(ki);
      if (!van()) throw new Vege(vart, false);
      const k = kulcsIllik(kov(), ["any", "host"]);
      if (k && k.ketertelmu) throw new Hiba(i, "ketertelmu");
      if (k === "any") {
        i++;
        return { cim: 0, wc: 4294967295 };
      }
      if (k === "host") {
        i++;
        if (!van()) throw new Vege([{ nev: "A.B.C.D", sugo: `A(z) ${ki} gép címe` }], false);
        const n2 = ipSzam(kov());
        if (n2 === null) throw new Hiba(i);
        i++;
        return { cim: n2, wc: 0 };
      }
      const n = ipSzam(kov());
      if (n === null) throw new Hiba(i);
      i++;
      if (!van()) {
        if (wcOpcionalis) {
          vegen([{ nev: "A.B.C.D", sugo: "Wildcard maszk (0 = egyezzen, 1 = bármi)" }, { nev: "log", sugo: "Naplózás az illeszkedő csomagokról" }]);
          return { cim: n, wc: 0 };
        }
        throw new Vege([{ nev: "A.B.C.D", sugo: `A(z) ${ki} wildcard maszkja (pl. 0.0.0.255)` }], false);
      }
      const w = wcSzam(kov());
      if (w === null) {
        if (wcOpcionalis) return { cim: n, wc: 0 };
        throw new Hiba(i);
      }
      i++;
      return { cim: (n & ~w) >>> 0, wc: w >>> 0 };
    };
    const portSzam2 = (proto) => {
      const nevek = proto === "tcp" ? TCP_PORTOK : UDP_PORTOK;
      const vart = [{ nev: "<0-65535>", sugo: "Portszám" }, ...Object.keys(nevek).filter((n) => PORT_SUGO[n]).map((n) => ({ nev: n, sugo: PORT_SUGO[n] }))];
      if (!van()) throw new Vege(vart, false);
      const s = kov();
      if (/^\d+$/.test(s)) {
        const n = Number(s);
        if (n > 65535) throw new Hiba(i);
        i++;
        return n;
      }
      const k = kulcsIllik(s, Object.keys(nevek));
      if (!k || k.ketertelmu) throw new Hiba(i, k ? "ketertelmu" : "ervenytelen");
      i++;
      return nevek[k];
    };
    const port3 = (proto, utana, cr) => {
      if (!van()) {
        if (!cr) throw new Vege([...PORT_OP, ...utana], false);
        vegen([...PORT_OP, ...utana]);
        return null;
      }
      const k = kulcsIllik(kov(), ["eq", "neq", "lt", "gt", "range"]);
      if (!k) return null;
      if (k.ketertelmu) throw new Hiba(i, "ketertelmu");
      i++;
      const a = portSzam2(proto);
      if (k === "range") {
        const b = portSzam2(proto);
        return { op: "range", a, b };
      }
      return { op: k, a };
    };
    try {
      if (standard) {
        ace.forras = cim2("feladó", true);
      } else {
        if (!van()) throw new Vege([{ nev: "<0-255>", sugo: "IP-protokoll száma" }, ...Object.entries(PROTOKOLLOK).map(([n, s2]) => ({ nev: n, sugo: s2 }))], false);
        const s = kov();
        if (/^\d+$/.test(s)) {
          if (Number(s) > 255) throw new Hiba(i);
          const nev = Object.entries({ icmp: 1, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89 }).find(([, v]) => v === Number(s));
          ace.proto = nev ? nev[0] : s;
        } else {
          const k = kulcsIllik(s, Object.keys(PROTOKOLLOK));
          if (!k) throw new Hiba(i);
          if (k.ketertelmu) throw new Hiba(i, "ketertelmu");
          ace.proto = k;
        }
        i++;
        const portos = ace.proto === "tcp" || ace.proto === "udp";
        ace.forras = cim2("feladó", false);
        if (portos) ace.forrasPort = port3(ace.proto, CIM_ALT("címzett"), false);
        ace.cel = cim2("címzett", false);
        const opciok = () => {
          const o = [{ nev: "log", sugo: "Naplózás az illeszkedő csomagokról" }, { nev: "log-input", sugo: "Naplózás a bejövő interfésszel együtt" }];
          if (ace.proto === "tcp") o.unshift({ nev: "established", sugo: "Csak a folyó kapcsolat csomagjai (ACK vagy RST jelzővel)" });
          return o;
        };
        if (portos) ace.celPort = port3(ace.proto, opciok(), true);
        if (ace.proto === "icmp" && van()) {
          const t = kov();
          if (/^\d+$/.test(t)) {
            if (Number(t) > 255) throw new Hiba(i);
            ace.icmp = { tipus: Number(t) };
            i++;
            if (van() && /^\d+$/.test(kov())) {
              if (Number(kov()) > 255) throw new Hiba(i);
              ace.icmp.kod = Number(kov());
              i++;
            }
          } else {
            const k = kulcsIllik(t, Object.keys(ICMP_NEVEK));
            if (k && k.ketertelmu) throw new Hiba(i, "ketertelmu");
            if (k) {
              ace.icmp = { ...ICMP_NEVEK[k], nev: k };
              i++;
            }
          }
        } else if (ace.proto === "icmp" && !van()) {
          vegen([{ nev: "<0-255>", sugo: "ICMP-típus száma" }, ...Object.keys(ICMP_SUGO).map((n) => ({ nev: n, sugo: ICMP_SUGO[n] })), ...opciok()]);
        } else if (!van()) {
          vegen(opciok());
        }
        while (van()) {
          const lista7 = ace.proto === "tcp" ? ["established", "log", "log-input"] : ["log", "log-input"];
          const k = kulcsIllik(kov(), lista7);
          if (!k) throw new Hiba(i);
          if (k.ketertelmu) throw new Hiba(i, "ketertelmu");
          if (k === "established") ace.established = true;
          else ace.log = k;
          i++;
        }
        return { ok: true, ace, vegeVart: vegeVart || opciok().filter((o) => !(o.nev === "established" && ace.established) && !(ace.log && o.nev.startsWith("log"))) };
      }
      while (van()) {
        const k = kulcsIllik(kov(), ["log"]);
        if (!k) throw new Hiba(i);
        ace.log = "log";
        i++;
      }
      return { ok: true, ace, vegeVart: vegeVart || (ace.log ? [] : [{ nev: "log", sugo: "Naplózás az illeszkedő csomagokról" }]) };
    } catch (e) {
      if (e instanceof Vege) return { ok: false, vege: true, vart: e.vart, cr: e.cr };
      if (e instanceof Hiba) return { ok: false, hiba: e.hiba, index: e.index };
      throw e;
    }
  }
  function cimIr(c, stilus) {
    if (c.wc === 4294967295) return "any";
    if (c.wc === 0) return stilus === "show-std" ? ipSzoveg(c.cim) : `host ${ipSzoveg(c.cim)}`;
    if (stilus === "show-std") return `${ipSzoveg(c.cim)}, wildcard bits ${ipSzoveg(c.wc)}`;
    return `${ipSzoveg(c.cim)} ${ipSzoveg(c.wc)}`;
  }
  function portNev(proto, n) {
    const nevek = proto === "tcp" ? TCP_PORTOK : UDP_PORTOK;
    const k = Object.keys(nevek).find((x) => nevek[x] === n);
    return k || String(n);
  }
  function portIr(proto, p) {
    if (!p) return "";
    if (p.op === "range") return ` range ${portNev(proto, p.a)} ${portNev(proto, p.b)}`;
    return ` ${p.op} ${portNev(proto, p.a)}`;
  }
  function icmpIr(ic) {
    if (!ic) return "";
    if (ic.nev) return ` ${ic.nev}`;
    const nev = Object.keys(ICMP_NEVEK).find((n) => ICMP_NEVEK[n].tipus === ic.tipus && ICMP_NEVEK[n].kod === ic.kod && (ic.kod !== void 0 || ICMP_NEVEK[n].kod === void 0));
    if (nev) return ` ${nev}`;
    return ` ${ic.tipus}${ic.kod !== void 0 ? ` ${ic.kod}` : ""}`;
  }
  function aceSzoveg(ace, standard, hol = "config") {
    if (ace.muvelet === "remark") return `remark ${ace.szoveg}`;
    const muvelet = standard && ace.muvelet === "deny" ? "deny  " : ace.muvelet;
    if (standard) return `${muvelet} ${ace.forras.wc === 0 ? ipSzoveg(ace.forras.cim) : cimIr(ace.forras, hol === "show" ? "show-std" : "config")}${ace.log ? " log" : ""}`;
    let s = `${ace.muvelet} ${ace.proto} ${cimIr(ace.forras)}${portIr(ace.proto, ace.forrasPort)} ${cimIr(ace.cel)}${portIr(ace.proto, ace.celPort)}`;
    s += icmpIr(ace.icmp);
    if (ace.established) s += " established";
    if (ace.log) s += ` ${ace.log === true ? "log" : ace.log}`;
    return s;
  }
  function aceAzonos(a, b) {
    return aceSzoveg(a, !a.proto) === aceSzoveg(b, !b.proto) && a.muvelet === b.muvelet;
  }
  function tipus(standard) {
    return {
      maradekot: true,
      nev: () => standard ? "A.B.C.D" : "<0-255>",
      illeszt(e, tokenek, i) {
        const szavak = tokenek.slice(i).map((t2) => t2.szoveg);
        const r = aceElemez(szavak, standard);
        if (r.ok) return { ok: true, ertek: r.ace, kovetkezo: tokenek.length };
        if (r.vege) return { ok: false, hiba: "hianyos", oszlop: tokenek[tokenek.length - 1].kezdet };
        const t = tokenek[i + r.index];
        return { ok: false, hiba: r.hiba === "ketertelmu" ? "ketertelmu" : "ervenytelen", oszlop: t ? t.kezdet : tokenek[tokenek.length - 1].kezdet };
      },
      sugoElemek: () => standard ? CIM_ALT("feladó") : [{ nev: "<0-255>", sugo: "IP-protokoll száma" }, ...Object.entries(PROTOKOLLOK).map(([n, s]) => ({ nev: n, sugo: s }))],
      reszleges: (e, r) => (standard ? ["A.B.C.D", "any", "host"] : Object.keys(PROTOKOLLOK)).filter((x) => x.startsWith(r.toLowerCase())),
      kiegeszit: () => null,
      maradekSugo(e, tokenek, reszleges) {
        const szavak = tokenek.map((t) => t.szoveg);
        const r = aceElemez(szavak, standard);
        let vart;
        let cr;
        if (r.ok) {
          vart = r.vegeVart;
          cr = true;
        } else if (r.vege) {
          ({ vart, cr } = r);
        } else {
          return { ok: false, hiba: r.hiba, oszlop: tokenek[r.index] ? tokenek[r.index].kezdet : 0, tokenIndex: r.index };
        }
        if (reszleges === "") return { ok: true, fajta: "lista", elemek: vart, cr, gyoker: false };
        const kis = reszleges.toLowerCase();
        const szavakOk = vart.filter((v) => /^[a-z]/.test(v.nev) ? v.nev.startsWith(kis) : /^[\d.]+$/.test(reszleges)).map((v) => v.nev);
        if (!szavakOk.length) return { ok: false, hiba: "ismeretlen", tokenIndex: tokenek.length };
        return { ok: true, fajta: "szavak", szavak: szavakOk };
      },
      maradekKiegeszit(e, tokenek, reszleges) {
        const r = aceElemez(tokenek.map((t) => t.szoveg), standard);
        const vart = r.ok ? r.vegeVart : r.vege ? r.vart : [];
        const kis = reszleges.toLowerCase();
        const j = vart.filter((v) => /^[a-z]/.test(v.nev) && v.nev.startsWith(kis));
        return j.length === 1 ? `${j[0].nev} ` : null;
      }
    };
  }
  paramTipusHozzaad("acl-std", tipus(true));
  paramTipusHozzaad("acl-ext", tipus(false));

  // src/gyartok/ios/parancsok/acl.js
  var EXEC3 = ["felhasznalo", "priv"];
  var IF_MODOK5 = ["konfig-if", "konfig-if-tartomany"];
  var NACL = ["konfig-std-nacl", "konfig-ext-nacl"];
  var ACCESS_LIST = { szo: "access-list", sugo: "Számozott hozzáférési lista (ACL) sorának felvétele" };
  var IP2 = { szo: "ip", sugo: "IPv4-beállítások" };
  var PERMIT = { szo: "permit", sugo: "Engedélyező sor: az illeszkedő csomag átmehet" };
  var DENY = { szo: "deny", sugo: "Tiltó sor: az illeszkedő csomagot eldobja" };
  var REMARK = { szo: "remark", sugo: "Megjegyzés (nem szabály, a döntésben nem számít)" };
  var SOR_STD = { param: "acl-std", kulcs: "ace", sugo: "A feladó" };
  var SOR_EXT = { param: "acl-ext", kulcs: "ace", sugo: "A protokoll" };
  var MEGJEGYZES = { param: "sor", kulcs: "szoveg", nev: "LINE", sugo: "A megjegyzés szövege (legfeljebb 100 karakter)" };
  var SZAM_STD = [{ min: 1, max: 99 }, { min: 1300, max: 1999 }];
  var SZAM_EXT = [{ min: 100, max: 199 }, { min: 2e3, max: 2699 }];
  function aclFajtaSzambol(n) {
    if (n >= 1 && n <= 99 || n >= 1300 && n <= 1999) return "standard";
    if (n >= 100 && n <= 199 || n >= 2e3 && n <= 2699) return "extended";
    return null;
  }
  function aclok(r) {
    if (!r.acl) r.acl = {};
    return r.acl;
  }
  function valtozott2(ctx) {
    if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: "allapot" });
  }
  function kovetkezoSorszam(acl) {
    const max = Math.max(0, ...acl.sorok.filter((s) => s.muvelet !== "remark").map((s) => s.sorszam));
    return max + 10;
  }
  function aclKeres(ctx, nev, tipus2, { letrehoz = true } = {}) {
    const a = aclok(ctx.eszkoz);
    const l = a[nev];
    if (l) {
      if (l.tipus !== tipus2) {
        ctx.kiir(`% A named ${l.tipus} IP access list with this name already exists`);
        return null;
      }
      return l;
    }
    if (!letrehoz) return null;
    const uj = { tipus: tipus2, szamozott: /^\d+$/.test(nev), sorok: [] };
    a[nev] = uj;
    return uj;
  }
  function sorFelvesz(ctx, acl, ace, sorszam = null) {
    if (ace.muvelet === "remark") {
      acl.sorok.push({ muvelet: "remark", szoveg: ace.szoveg, sorszam: null });
      return true;
    }
    const szam = sorszam === null ? kovetkezoSorszam(acl) : sorszam;
    if (acl.sorok.some((s) => s.sorszam === szam)) {
      ctx.kiir("% Duplicate sequence number");
      return false;
    }
    if (acl.sorok.some((s) => s.muvelet !== "remark" && aceAzonos(s, ace))) {
      return true;
    }
    if (acl.tipus === "standard" && ace.forras.wc === 0) {
      const fedo = acl.sorok.find((s) => s.muvelet !== "remark" && s.sorszam < szam && s.forras.wc !== 0 && ((ace.forras.cim ^ s.forras.cim) & ~s.forras.wc) >>> 0 === 0);
      if (fedo) {
        ctx.kiir(`% Access rule can't be configured at higher sequence num as it is part of the existing rule at sequence num ${fedo.sorszam}`);
        return false;
      }
    }
    const uj = { ...ace, sorszam: szam, talalat: 0 };
    let hely = acl.sorok.findIndex((s) => s.muvelet !== "remark" && s.sorszam > szam);
    if (hely < 0) hely = acl.sorok.length;
    else while (hely > 0 && acl.sorok[hely - 1].muvelet === "remark") hely--;
    acl.sorok.splice(hely, 0, uj);
    return true;
  }
  function szamozottSor(tipus2, rng, muvelet) {
    const szo = muvelet === "permit" ? PERMIT : DENY;
    return {
      modok: ["konfig"],
      szavak: [
        ACCESS_LIST,
        { param: "szam", kulcs: "n", min: rng.min, max: rng.max, sugo: tipus2 === "standard" ? "Standard ACL száma" : "Kiterjesztett ACL száma" },
        szo,
        tipus2 === "standard" ? SOR_STD : SOR_EXT
      ],
      vegrehajt(ctx, { n, ace }) {
        const acl = aclKeres(ctx, String(n), tipus2);
        if (!acl) return;
        sorFelvesz(ctx, acl, { ...ace, muvelet });
        valtozott2(ctx);
      }
    };
  }
  function szamozottRemark(tipus2, rng) {
    return {
      modok: ["konfig"],
      szavak: [
        ACCESS_LIST,
        { param: "szam", kulcs: "n", min: rng.min, max: rng.max, sugo: tipus2 === "standard" ? "Standard ACL száma" : "Kiterjesztett ACL száma" },
        REMARK,
        MEGJEGYZES
      ],
      vegrehajt(ctx, { n, szoveg }) {
        const acl = aclKeres(ctx, String(n), tipus2);
        if (!acl) return;
        sorFelvesz(ctx, acl, { muvelet: "remark", szoveg: szoveg.slice(0, 100) });
      }
    };
  }
  function aclTorles(rng) {
    const szam = { param: "szam", kulcs: "n", min: rng.min, max: rng.max, sugo: "Az ACL száma (az egész lista törlődik!)" };
    const fn = (ctx, { n }) => {
      delete aclok(ctx.eszkoz)[String(n)];
      valtozott2(ctx);
    };
    return [
      { modok: ["konfig"], szavak: [SZO.no, ACCESS_LIST, szam], vegrehajt: fn },
      { modok: ["konfig"], szavak: [SZO.no, ACCESS_LIST, szam, { param: "sor", kulcs: "maradek", nev: "LINE", sugo: "A sor (figyelem: az egész lista törlődik)" }], vegrehajt: fn }
    ];
  }
  var STANDARD = { szo: "standard", sugo: "Standard ACL: csak a feladó címét vizsgálja" };
  var EXTENDED = { szo: "extended", sugo: "Kiterjesztett ACL: protokoll, feladó, címzett, portok" };
  var ACL_NEV = { param: "szo", kulcs: "nev", nev: "WORD", sugo: "Az ACL neve (vagy a száma)" };
  function nevesitettBelep(tipus2) {
    return {
      modok: ["konfig"],
      szavak: [IP2, { szo: "access-list", sugo: "Nevesített (vagy számozott) ACL szerkesztése" }, tipus2 === "standard" ? STANDARD : EXTENDED, ACL_NEV],
      vegrehajt(ctx, { nev }) {
        if (/^\d+$/.test(nev) && aclFajtaSzambol(Number(nev)) !== tipus2) {
          ctx.kiir(`% Invalid access list name.`);
          return;
        }
        const acl = aclKeres(ctx, nev, tipus2);
        if (!acl) return;
        ctx.modValt(tipus2 === "standard" ? "konfig-std-nacl" : "konfig-ext-nacl", { acl: nev });
      }
    };
  }
  function nevesitettTorol(tipus2) {
    return {
      modok: ["konfig"],
      szavak: [SZO.no, IP2, { szo: "access-list", sugo: "ACL törlése" }, tipus2 === "standard" ? STANDARD : EXTENDED, ACL_NEV],
      vegrehajt(ctx, { nev }) {
        const a = aclok(ctx.eszkoz);
        if (a[nev] && a[nev].tipus === tipus2) delete a[nev];
        valtozott2(ctx);
      }
    };
  }
  function szerkesztett(ctx) {
    return aclok(ctx.eszkoz)[ctx.kontextus.acl];
  }
  function naclSor(tipusMod, muvelet, sorszamos) {
    const standard = tipusMod === "konfig-std-nacl";
    const szavak = [];
    if (sorszamos) szavak.push({ param: "szam", kulcs: "sorszam", min: 1, max: 2147483647, sugo: "A sor sorszáma (ide kerül a listában)" });
    szavak.push(muvelet === "permit" ? PERMIT : DENY, standard ? SOR_STD : SOR_EXT);
    return {
      modok: [tipusMod],
      szavak,
      vegrehajt(ctx, { sorszam, ace }) {
        const acl = szerkesztett(ctx);
        if (!acl) return;
        sorFelvesz(ctx, acl, { ...ace, muvelet }, sorszam === void 0 ? null : sorszam);
        valtozott2(ctx);
      }
    };
  }
  function naclNoSor(tipusMod, muvelet) {
    const standard = tipusMod === "konfig-std-nacl";
    return {
      modok: [tipusMod],
      szavak: [SZO.no, muvelet === "permit" ? PERMIT : DENY, standard ? SOR_STD : SOR_EXT],
      vegrehajt(ctx, { ace }) {
        const acl = szerkesztett(ctx);
        if (!acl) return;
        acl.sorok = acl.sorok.filter((s) => !(s.muvelet === muvelet && aceAzonos(s, { ...ace, muvelet })));
        valtozott2(ctx);
      }
    };
  }
  var naclParancsok = [];
  for (const m of NACL) {
    for (const muvelet of ["permit", "deny"]) {
      naclParancsok.push(naclSor(m, muvelet, false), naclSor(m, muvelet, true), naclNoSor(m, muvelet));
    }
  }
  naclParancsok.push(
    {
      modok: NACL,
      szavak: [REMARK, MEGJEGYZES],
      vegrehajt(ctx, { szoveg }) {
        const acl = szerkesztett(ctx);
        if (acl) sorFelvesz(ctx, acl, { muvelet: "remark", szoveg: szoveg.slice(0, 100) });
      }
    },
    {
      modok: NACL,
      szavak: [{ param: "szam", kulcs: "sorszam", min: 1, max: 2147483647, sugo: "A sor sorszáma" }, REMARK, MEGJEGYZES],
      vegrehajt(ctx, { szoveg }) {
        const acl = szerkesztett(ctx);
        if (acl) sorFelvesz(ctx, acl, { muvelet: "remark", szoveg: szoveg.slice(0, 100) });
      }
    },
    {
      modok: NACL,
      szavak: [SZO.no, { param: "szam", kulcs: "sorszam", min: 1, max: 2147483647, sugo: "A törlendő sor sorszáma" }],
      vegrehajt(ctx, { sorszam }) {
        const acl = szerkesztett(ctx);
        if (!acl) return;
        acl.sorok = acl.sorok.filter((s) => s.sorszam !== sorszam);
        valtozott2(ctx);
      }
    },
    {
      modok: NACL,
      szavak: [SZO.no, REMARK, MEGJEGYZES],
      vegrehajt(ctx, { szoveg }) {
        const acl = szerkesztett(ctx);
        if (acl) acl.sorok = acl.sorok.filter((s) => !(s.muvelet === "remark" && s.szoveg === szoveg));
      }
    }
  );
  var resequence = {
    modok: ["konfig"],
    szavak: [
      IP2,
      { szo: "access-list", sugo: "ACL-beállítások" },
      { szo: "resequence", sugo: "A lista sorainak újraszámozása" },
      ACL_NEV,
      { param: "szam", kulcs: "kezdet", min: 1, max: 2147483647, sugo: "Az első sor új sorszáma" },
      { param: "szam", kulcs: "lepes", min: 1, max: 2147483647, sugo: "A lépésköz" }
    ],
    vegrehajt(ctx, { nev, kezdet, lepes }) {
      const acl = aclok(ctx.eszkoz)[nev];
      if (!acl) {
        ctx.kiir(`% Access list ${nev} does not exist`);
        return;
      }
      let n = kezdet;
      for (const s of acl.sorok) {
        if (s.muvelet === "remark") continue;
        s.sorszam = n;
        n += lepes;
      }
    }
  };
  function ifPortok(ctx) {
    return ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
  }
  var ACCESS_GROUP = { szo: "access-group", sugo: "Hozzáférési lista (ACL) az interfészre, egy irányba" };
  var IRANYOK = [
    ["in", { szo: "in", sugo: "Bejövő irány: az ide érkező csomagokra (a routing előtt)" }],
    ["out", { szo: "out", sugo: "Kimenő irány: az innen távozó csomagokra (a routing után)" }]
  ];
  var ACL_HIVATKOZAS = { param: "szo", kulcs: "nev", nev: "WORD", sugo: "Az ACL neve vagy száma (1–199, 1300–2699)" };
  var accessGroup = IRANYOK.flatMap(([irany, szo]) => [
    {
      modok: IF_MODOK5,
      szavak: [IP2, ACCESS_GROUP, ACL_HIVATKOZAS, szo],
      vegrehajt(ctx, { nev }) {
        if (/^\d+$/.test(nev) && !aclFajtaSzambol(Number(nev))) {
          ctx.kiir("% Invalid access list name.");
          return;
        }
        for (const p of ifPortok(ctx)) p[irany === "in" ? "aclBe" : "aclKi"] = nev;
        valtozott2(ctx);
      }
    },
    {
      modok: IF_MODOK5,
      szavak: [SZO.no, IP2, ACCESS_GROUP, ACL_HIVATKOZAS, szo],
      vegrehajt(ctx, { nev }) {
        for (const p of ifPortok(ctx)) {
          const mezo = irany === "in" ? "aclBe" : "aclKi";
          if (p[mezo] === nev) p[mezo] = "";
        }
        valtozott2(ctx);
      }
    },
    {
      modok: IF_MODOK5,
      szavak: [SZO.no, IP2, ACCESS_GROUP, szo],
      vegrehajt(ctx) {
        for (const p of ifPortok(ctx)) p[irany === "in" ? "aclBe" : "aclKi"] = "";
        valtozott2(ctx);
      }
    }
  ]);
  function vty(r) {
    if (!r.vty) r.vty = { accessClass: "", transport: "all" };
    return r.vty;
  }
  var LINE = { szo: "line", sugo: "Vonalak (konzol, távoli elérés) beállítása" };
  var VTY = { szo: "vty", sugo: "A távoli elérés (Telnet, SSH) vonalai" };
  var vonalBelep = (ctx, { elso, utolso }) => {
    ctx.modValt("konfig-line", { elso, utolso: utolso === void 0 ? elso : utolso });
  };
  var ACCESS_CLASS = { szo: "access-class", sugo: "A bejelentkezők szűrése egy standard ACL-lel" };
  var lineParancsok = [
    { modok: ["konfig"], szavak: [LINE, VTY, { param: "szam", kulcs: "elso", min: 0, max: 15, sugo: "Az első vonal száma" }], vegrehajt: vonalBelep },
    {
      modok: ["konfig"],
      szavak: [
        LINE,
        VTY,
        { param: "szam", kulcs: "elso", min: 0, max: 15, sugo: "Az első vonal száma" },
        { param: "szam", kulcs: "utolso", min: 1, max: 15, sugo: "Az utolsó vonal száma" }
      ],
      vegrehajt: vonalBelep
    },
    {
      modok: ["konfig-line"],
      szavak: [ACCESS_CLASS, ACL_HIVATKOZAS, { szo: "in", sugo: "A vonalra bejelentkezők szűrése" }],
      vegrehajt(ctx, { nev }) {
        vty(ctx.eszkoz).accessClass = nev;
      }
    },
    {
      modok: ["konfig-line"],
      szavak: [SZO.no, ACCESS_CLASS, ACL_HIVATKOZAS, { szo: "in", sugo: "A vonalra bejelentkezők szűrése" }],
      vegrehajt(ctx) {
        vty(ctx.eszkoz).accessClass = "";
      }
    },
    ...[["all", "Minden protokoll (Telnet és SSH)"], ["none", "Semmilyen távoli bejelentkezés"], ["ssh", "Csak SSH"], ["telnet", "Csak Telnet"]].map(([m, sugo3]) => ({
      modok: ["konfig-line"],
      szavak: [{ szo: "transport", sugo: "A vonal protokolljai" }, { szo: "input", sugo: "Milyen protokollal lehet bejelentkezni" }, { szo: m, sugo: sugo3 }],
      vegrehajt(ctx) {
        vty(ctx.eszkoz).transport = m;
      }
    })),
    {
      modok: ["konfig-line"],
      szavak: [
        { szo: "transport", sugo: "A vonal protokolljai" },
        { szo: "input", sugo: "Milyen protokollal lehet bejelentkezni" },
        { szo: "telnet", sugo: "Telnet" },
        { szo: "ssh", sugo: "és SSH" }
      ],
      vegrehajt(ctx) {
        vty(ctx.eszkoz).transport = "telnet ssh";
      }
    },
    {
      modok: ["konfig-line"],
      szavak: [{ szo: "login", sugo: "Bejelentkezés jelszóval" }],
      vegrehajt(ctx) {
        vty(ctx.eszkoz).login = "line";
      }
    },
    {
      modok: ["konfig-line"],
      szavak: [{ szo: "login", sugo: "Bejelentkezés" }, { szo: "local", sugo: "A helyi felhasználókkal (username …)" }],
      vegrehajt(ctx) {
        vty(ctx.eszkoz).login = "local";
      }
    },
    {
      modok: ["konfig-line"],
      szavak: [{ szo: "password", sugo: "A vonal jelszava" }, { param: "szo", kulcs: "jelszo", nev: "LINE", sugo: "A jelszó" }],
      vegrehajt(ctx, { jelszo }) {
        vty(ctx.eszkoz).jelszo = jelszo;
      }
    }
  ];
  function showAccessLists(r, nev = null) {
    const a = r.acl || {};
    const nevek = nev ? a[nev] ? [nev] : [] : Object.keys(a).sort((x, y) => {
      const nx = /^\d+$/.test(x);
      const ny = /^\d+$/.test(y);
      if (nx && ny) return Number(x) - Number(y);
      if (nx !== ny) return nx ? -1 : 1;
      return x.localeCompare(y);
    });
    const s = [];
    for (const n of nevek) {
      const acl = a[n];
      const standard = acl.tipus === "standard";
      s.push(`${standard ? "Standard" : "Extended"} IP access list ${n}`);
      let sorok2 = acl.sorok.filter((x) => x.muvelet !== "remark");
      if (standard) sorok2 = [...sorok2.filter((x) => x.forras.wc === 0), ...sorok2.filter((x) => x.forras.wc !== 0)];
      for (const ace of sorok2) {
        s.push(`    ${ace.sorszam} ${aceSzoveg(ace, standard, "show")}${ace.talalat ? ` (${ace.talalat} match${ace.talalat === 1 ? "" : "es"})` : ""}`);
      }
    }
    return s;
  }
  function aclKonfigSorok(r) {
    const a = r.acl || {};
    const s = [];
    const nevesitett = Object.keys(a).filter((n) => !a[n].szamozott).sort();
    for (const n of nevesitett) {
      const acl = a[n];
      const standard = acl.tipus === "standard";
      s.push(`ip access-list ${acl.tipus} ${n}`);
      for (const ace of acl.sorok) s.push(` ${aceSzoveg(ace, standard)}`);
    }
    if (nevesitett.length) s.push("!");
    const szamozott = Object.keys(a).filter((n) => a[n].szamozott).sort((x, y) => Number(x) - Number(y));
    for (const n of szamozott) {
      const acl = a[n];
      for (const ace of acl.sorok) s.push(`access-list ${n} ${aceSzoveg(ace, acl.tipus === "standard")}`);
    }
    if (szamozott.length) s.push("!");
    return s;
  }
  function vtyKonfigSorok(r) {
    const v = r.vty || { accessClass: "", transport: "all" };
    const s = ["line vty 0 4"];
    if (v.accessClass) s.push(` access-class ${v.accessClass} in`);
    if (v.jelszo) s.push(` password ${v.jelszo}`);
    s.push(v.login === "local" ? " login local" : " login");
    if (v.transport !== "all") s.push(` transport input ${v.transport}`);
    return s;
  }
  function ifAllapot(p) {
    if (p.leallitva) return "administratively down";
    return portFent(p) ? "up" : "down";
  }
  function showIpInterface(r, nev = null) {
    const portok = l3Portok(r).filter((p) => !nev || p.nev === nev);
    const s = [];
    for (const p of portok) {
      s.push(`${p.nev} is ${ifAllapot(p)}, line protocol is ${portFent(p) ? "up" : "down"}`);
      if (!p.ip) {
        s.push("  Internet protocol processing disabled");
        continue;
      }
      const h = prefixH(p.maszk);
      s.push(
        `  Internet address is ${p.ip}/${h}`,
        "  Broadcast address is 255.255.255.255",
        "  Address determined by setup command",
        `  MTU is ${p.mtu || 1500} bytes`,
        "  Helper address is not set",
        "  Directed broadcast forwarding is disabled",
        "  Outgoing Common access list is not set ",
        `  Outgoing access list is ${p.aclKi || "not set"}`,
        "  Inbound Common access list is not set ",
        `  Inbound  access list is ${p.aclBe || "not set"}`,
        "  Proxy ARP is enabled",
        "  Local Proxy ARP is disabled",
        "  Security level is default",
        "  Split horizon is enabled",
        "  ICMP redirects are always sent",
        "  ICMP unreachables are always sent",
        "  ICMP mask replies are never sent",
        "  IP fast switching is enabled",
        "  IP Flow switching is disabled",
        "  IP CEF switching is enabled"
      );
    }
    return s;
  }
  function prefixH(maszk) {
    let n = ipSzam(maszk);
    let h = 0;
    while (n & 2147483648) {
      h++;
      n = n << 1 >>> 0;
    }
    return h;
  }
  var SHOW3 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  var ACCESS_LISTS = { szo: "access-lists", sugo: "A hozzáférési listák (ACL) és a sorok találatszámlálói" };
  var lista = (szavak, fn) => ({ modok: EXEC3, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) });
  var showParancsok3 = [
    lista([SHOW3, ACCESS_LISTS], (r) => showAccessLists(r)),
    lista([SHOW3, ACCESS_LISTS, { param: "szo", kulcs: "nev", nev: "WORD", sugo: "Egy ACL neve vagy száma" }], (r, e) => showAccessLists(r, e.nev)),
    lista([SHOW3, IP2, ACCESS_LISTS], (r) => showAccessLists(r)),
    lista([SHOW3, IP2, ACCESS_LISTS, { param: "szo", kulcs: "nev", nev: "WORD", sugo: "Egy ACL neve vagy száma" }], (r, e) => showAccessLists(r, e.nev)),
    lista([SHOW3, IP2, { szo: "interface", sugo: "Az interfészek IP-beállításai" }], (r) => showIpInterface(r)),
    lista(
      [SHOW3, IP2, { szo: "interface", sugo: "Az interfészek IP-beállításai" }, { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }],
      (r, e) => showIpInterface(r, e.interfesz)
    ),
    {
      modok: ["priv"],
      szavak: [{ szo: "clear", sugo: "Törlés (táblák, számlálók)" }, { szo: "access-list", sugo: "ACL-ek" }, { szo: "counters", sugo: "A találatszámlálók nullázása" }],
      vegrehajt(ctx) {
        for (const acl of Object.values(ctx.eszkoz.acl || {})) for (const s of acl.sorok) s.talalat = 0;
      }
    },
    {
      modok: ["priv"],
      szavak: [
        { szo: "clear", sugo: "Törlés (táblák, számlálók)" },
        { szo: "access-list", sugo: "ACL-ek" },
        { szo: "counters", sugo: "A találatszámlálók nullázása" },
        { param: "szo", kulcs: "nev", nev: "WORD", sugo: "Csak ennek az ACL-nek a számlálói" }
      ],
      vegrehajt(ctx, { nev }) {
        const acl = (ctx.eszkoz.acl || {})[nev];
        if (acl) for (const s of acl.sorok) s.talalat = 0;
      }
    }
  ];
  var aclParancsok = [
    ...SZAM_STD.flatMap((rng) => [szamozottSor("standard", rng, "permit"), szamozottSor("standard", rng, "deny"), szamozottRemark("standard", rng), ...aclTorles(rng)]),
    ...SZAM_EXT.flatMap((rng) => [szamozottSor("extended", rng, "permit"), szamozottSor("extended", rng, "deny"), szamozottRemark("extended", rng), ...aclTorles(rng)]),
    nevesitettBelep("standard"),
    nevesitettBelep("extended"),
    nevesitettTorol("standard"),
    nevesitettTorol("extended"),
    resequence,
    ...naclParancsok,
    ...accessGroup,
    ...lineParancsok,
    ...showParancsok3
  ];

  // src/gyartok/ios/parancsok/zbf.js
  var EXEC4 = ["felhasznalo", "priv"];
  var IF_MODOK6 = ["konfig-if", "konfig-if-tartomany"];
  var PMAP = ["konfig-pmap", "konfig-pmap-c"];
  function zbf(r) {
    if (!r.zbf) r.zbf = ujZbf();
    return r.zbf;
  }
  function valtozott3(ctx) {
    if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: "allapot" });
  }
  var NEV = (sugo3) => ({ param: "szo", kulcs: "nev", nev: "WORD", sugo: sugo3 });
  var ZONE = { szo: "zone", sugo: "Zónaalapú tűzfal: zóna" };
  var SECURITY = { szo: "security", sugo: "Biztonsági zóna" };
  var TYPE = { szo: "type", sugo: "A fajta" };
  var INSPECT = { szo: "inspect", sugo: "Tűzfal (állapotkövető vizsgálat)" };
  var CLASS_MAP = { szo: "class-map", sugo: "Forgalomosztály: mit válogasson ki" };
  var POLICY_MAP = { szo: "policy-map", sugo: "Szabályzat: mit tegyen az egyes osztályokkal" };
  var ZONE_PAIR = { szo: "zone-pair", sugo: "Zónapár: egy irány két zóna között (forrás → cél)" };
  var zonaParancsok = [
    {
      modok: ["konfig"],
      szavak: [ZONE, SECURITY, NEV("A zóna neve (pl. BELSO, KULSO, DMZ)")],
      vegrehajt(ctx, { nev }) {
        if (nev === "self") {
          ctx.kiir("% self zone is system defined zone");
          return;
        }
        const z = zbf(ctx.eszkoz);
        if (!z.zonak[nev]) z.zonak[nev] = { leiras: "" };
        ctx.modValt("konfig-sec-zone", { zona: nev });
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ZONE, SECURITY, NEV("A törlendő zóna neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (Object.values(z.parok).some((p) => p.forras === nev || p.cel === nev)) {
          ctx.kiir(`% Zone ${nev} is in use by a zone-pair; remove the zone-pair first`);
          return;
        }
        delete z.zonak[nev];
        for (const p of l3Portok(ctx.eszkoz)) if (p.zona === nev) p.zona = "";
        valtozott3(ctx);
      }
    },
    {
      modok: ["konfig-sec-zone", "konfig-sec-zone-pair"],
      szavak: [{ szo: "description", sugo: "Leírás (megjegyzés)" }, { param: "sor", kulcs: "szoveg", nev: "LINE", sugo: "A leírás szövege" }],
      vegrehajt(ctx, { szoveg }) {
        const z = zbf(ctx.eszkoz);
        if (ctx.mod === "konfig-sec-zone") z.zonak[ctx.kontextus.zona].leiras = szoveg;
        else z.parok[ctx.kontextus.zp].leiras = szoveg;
      }
    }
  ];
  var PROTO_SUGO = {
    tcp: "Minden TCP-forgalom",
    udp: "Minden UDP-forgalom",
    icmp: "ICMP (ping és társai)",
    http: "Web (TCP 80)",
    https: "Titkosított web (TCP 443)",
    dns: "Névfeloldás (UDP/TCP 53)",
    telnet: "Telnet (TCP 23)",
    ssh: "SSH (TCP 22)",
    ftp: "FTP (TCP 21)",
    smtp: "E-mail küldés (TCP 25)",
    pop3: "POP3 (TCP 110)",
    imap: "IMAP (TCP 143)",
    ntp: "Időszinkron (UDP 123)",
    snmp: "SNMP (UDP 161)",
    tftp: "TFTP (UDP 69)",
    bgp: "BGP (TCP 179)"
  };
  function osztaly(ctx) {
    return zbf(ctx.eszkoz).osztalyok[ctx.kontextus.osztaly];
  }
  function feltetelParancs(szavak, fajta2, ertekKulcs, fix) {
    return [
      {
        modok: ["konfig-cmap"],
        szavak: [{ szo: "match", sugo: "Feltétel: mire illeszkedjen az osztály" }, ...szavak],
        vegrehajt(ctx, e) {
          const o = osztaly(ctx);
          const ertek = fix !== void 0 ? fix : String(e[ertekKulcs]);
          if (fajta2 === "class-map" && !zbf(ctx.eszkoz).osztalyok[ertek]) {
            ctx.kiir(`% inspect class-map ${ertek} not configured`);
            return;
          }
          if (!o.feltetelek.some((f) => f.fajta === fajta2 && f.ertek === ertek)) o.feltetelek.push({ fajta: fajta2, ertek });
        }
      },
      {
        modok: ["konfig-cmap"],
        szavak: [SZO.no, { szo: "match", sugo: "Feltétel törlése" }, ...szavak],
        vegrehajt(ctx, e) {
          const o = osztaly(ctx);
          const ertek = fix !== void 0 ? fix : String(e[ertekKulcs]);
          o.feltetelek = o.feltetelek.filter((f) => !(f.fajta === fajta2 && f.ertek === ertek));
        }
      }
    ];
  }
  var PROTOCOL = { szo: "protocol", sugo: "Protokoll szerint" };
  var ACCESS_GROUP2 = { szo: "access-group", sugo: "Egy ACL szerint (amit az ACL engedélyez, az illeszkedik)" };
  var osztalyParancsok = [
    ...["match-any", "match-all", null].map((mod) => ({
      modok: ["konfig"],
      szavak: [
        CLASS_MAP,
        TYPE,
        INSPECT,
        ...mod ? [{ szo: mod, sugo: mod === "match-any" ? "Bármelyik feltétel elég (VAGY)" : "Minden feltételnek teljesülnie kell (ÉS) – ez az alapérték" }] : [],
        NEV("Az osztály neve")
      ],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (!z.osztalyok[nev]) z.osztalyok[nev] = { mod: mod || "match-all", feltetelek: [] };
        else if (mod) z.osztalyok[nev].mod = mod;
        ctx.modValt("konfig-cmap", { osztaly: nev });
      }
    })),
    {
      modok: ["konfig"],
      szavak: [SZO.no, CLASS_MAP, TYPE, INSPECT, NEV("A törlendő osztály neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (Object.values(z.szabalyzatok).some((pm) => pm.osztalyok.some((c) => c.osztaly === nev))) {
          ctx.kiir(`% class-map ${nev} is being used by a policy-map`);
          return;
        }
        delete z.osztalyok[nev];
      }
    },
    ...Object.keys(ZBF_PROTOKOLLOK).flatMap((p) => feltetelParancs([PROTOCOL, { szo: p, sugo: PROTO_SUGO[p] || p }], "protocol", null, p)),
    ...feltetelParancs([ACCESS_GROUP2, { szo: "name", sugo: "Nevesített ACL" }, NEV("Az ACL neve")], "access-group", "nev"),
    ...feltetelParancs([ACCESS_GROUP2, { param: "szam", kulcs: "szam", min: 1, max: 2699, sugo: "Számozott ACL" }], "access-group", "szam"),
    ...feltetelParancs([{ szo: "class-map", sugo: "Egy másik osztály (beágyazva)" }, NEV("Az osztály neve")], "class-map", "nev"),
    {
      modok: ["konfig-cmap"],
      szavak: [{ szo: "description", sugo: "Leírás (megjegyzés)" }, { param: "sor", kulcs: "szoveg", nev: "LINE", sugo: "A leírás szövege" }],
      vegrehajt(ctx, { szoveg }) {
        osztaly(ctx).leiras = szoveg;
      }
    }
  ];
  function szabalyzat(ctx) {
    return zbf(ctx.eszkoz).szabalyzatok[ctx.kontextus.pm];
  }
  function osztalyBejegyzes(ctx) {
    const pm = szabalyzat(ctx);
    if (ctx.kontextus.osztaly === "class-default") return pm.alap;
    return pm.osztalyok.find((c) => c.osztaly === ctx.kontextus.osztaly);
  }
  var CLASS = { szo: "class", sugo: "Egy osztály kiválasztása a szabályzatban" };
  var szabalyzatParancsok = [
    {
      modok: ["konfig"],
      szavak: [POLICY_MAP, TYPE, INSPECT, NEV("A szabályzat neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (!z.szabalyzatok[nev]) z.szabalyzatok[nev] = { osztalyok: [], alap: { muvelet: "drop", log: false } };
        ctx.modValt("konfig-pmap", { pm: nev });
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, POLICY_MAP, TYPE, INSPECT, NEV("A törlendő szabályzat neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (Object.values(z.parok).some((p) => p.szabalyzat === nev)) {
          ctx.kiir(`% Policy-map ${nev} is being used by a zone-pair`);
          return;
        }
        delete z.szabalyzatok[nev];
      }
    },
    {
      modok: PMAP,
      szavak: [CLASS, TYPE, INSPECT, NEV("Az osztály (class-map type inspect) neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (!z.osztalyok[nev]) {
          ctx.kiir(`% inspect class-map ${nev} not configured`);
          return;
        }
        const pm = z.szabalyzatok[ctx.kontextus.pm];
        if (!pm.osztalyok.some((c) => c.osztaly === nev)) pm.osztalyok.push({ osztaly: nev, muvelet: null, log: false });
        ctx.modValt("konfig-pmap-c", { pm: ctx.kontextus.pm, osztaly: nev });
      }
    },
    {
      modok: PMAP,
      szavak: [CLASS, { szo: "class-default", sugo: "Az alapértelmezett osztály: ami egyik osztályba sem esett (alapból: drop)" }],
      vegrehajt(ctx) {
        ctx.modValt("konfig-pmap-c", { pm: ctx.kontextus.pm, osztaly: "class-default" });
      }
    },
    {
      modok: PMAP,
      szavak: [SZO.no, CLASS, TYPE, INSPECT, NEV("Az osztály neve")],
      vegrehajt(ctx, { nev }) {
        const pm = zbf(ctx.eszkoz).szabalyzatok[ctx.kontextus.pm];
        pm.osztalyok = pm.osztalyok.filter((c) => c.osztaly !== nev);
        if (ctx.mod === "konfig-pmap-c" && ctx.kontextus.osztaly === nev) ctx.modValt("konfig-pmap", { pm: ctx.kontextus.pm });
      }
    },
    ...[
      ["inspect", "Átengedi, és követi az állapotát: a válaszok maguktól visszajutnak"],
      ["pass", "Átengedi állapotkövetés nélkül (a válaszirányt külön kell engedni)"],
      ["drop", "Eldobja (csendben)"]
    ].flatMap(([m, sugo3]) => [
      {
        modok: ["konfig-pmap-c"],
        szavak: [{ szo: m, sugo: sugo3 }],
        vegrehajt(ctx) {
          if (m === "inspect" && ctx.kontextus.osztaly === "class-default") {
            ctx.kiir("% inspect action is not supported for class-default");
            return;
          }
          const c = osztalyBejegyzes(ctx);
          c.muvelet = m;
          c.log = false;
        }
      },
      ...m === "inspect" ? [] : [{
        modok: ["konfig-pmap-c"],
        szavak: [{ szo: m, sugo: sugo3 }, { szo: "log", sugo: "Naplózás (konzolüzenet az érintett csomagokról)" }],
        vegrehajt(ctx) {
          const c = osztalyBejegyzes(ctx);
          c.muvelet = m;
          c.log = true;
        }
      }],
      {
        modok: ["konfig-pmap-c"],
        szavak: [SZO.no, { szo: m, sugo: "A művelet törlése" }],
        vegrehajt(ctx) {
          const c = osztalyBejegyzes(ctx);
          if (c.muvelet === m) {
            c.muvelet = ctx.kontextus.osztaly === "class-default" ? "drop" : null;
            c.log = false;
          }
        }
      }
    ]),
    {
      modok: ["konfig-pmap-c"],
      szavak: [{ szo: "exit", sugo: "Vissza a szabályzat (policy-map) szintjére" }],
      vegrehajt(ctx) {
        ctx.modValt("konfig-pmap", { pm: ctx.kontextus.pm });
      }
    }
  ];
  var ZONA_NEV = (sugo3) => ({ param: "szo", kulcs: sugo3 === "forrás" ? "forras" : "cel", nev: "WORD", sugo: `A ${sugo3}zóna neve (vagy self: maga a router)` });
  var parParancsok = [
    {
      modok: ["konfig"],
      szavak: [
        ZONE_PAIR,
        SECURITY,
        NEV("A zónapár neve (pl. BELSO-KULSO)"),
        { szo: "source", sugo: "Honnan: a forrászóna" },
        ZONA_NEV("forrás"),
        { szo: "destination", sugo: "Hová: a célzóna" },
        ZONA_NEV("cél")
      ],
      vegrehajt(ctx, { nev, forras, cel }) {
        const z = zbf(ctx.eszkoz);
        for (const zn of [forras, cel]) {
          if (zn !== "self" && !z.zonak[zn]) {
            ctx.kiir(`% Zone ${zn} not found`);
            return;
          }
        }
        if (forras === cel) {
          ctx.kiir("% Source and destination zone cannot be the same");
          return;
        }
        const meglevo = z.parok[nev];
        if (meglevo && (meglevo.forras !== forras || meglevo.cel !== cel)) {
          ctx.kiir(`% Zone-pair ${nev} already exists with different zones`);
          return;
        }
        const masik = Object.entries(z.parok).find(([n, p]) => n !== nev && p.forras === forras && p.cel === cel);
        if (masik) {
          ctx.kiir(`% Zone-pair ${masik[0]} already exists for the same source and destination zones`);
          return;
        }
        if (!meglevo) z.parok[nev] = { forras, cel, szabalyzat: "", leiras: "" };
        ctx.modValt("konfig-sec-zone-pair", { zp: nev });
        valtozott3(ctx);
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ZONE_PAIR, SECURITY, NEV("A törlendő zónapár neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        delete z.parok[nev];
        ctTorol(ctx.eszkoz, (e) => e.zbf && e.zbf.zp === nev);
        valtozott3(ctx);
      }
    },
    {
      modok: ["konfig-sec-zone-pair"],
      szavak: [{ szo: "service-policy", sugo: "A zónapár szabályzata" }, TYPE, INSPECT, NEV("A szabályzat (policy-map type inspect) neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (!z.szabalyzatok[nev]) {
          ctx.kiir(`% Policy-map ${nev} not configured`);
          return;
        }
        z.parok[ctx.kontextus.zp].szabalyzat = nev;
        valtozott3(ctx);
      }
    },
    {
      modok: ["konfig-sec-zone-pair"],
      szavak: [SZO.no, { szo: "service-policy", sugo: "A szabályzat levétele" }, TYPE, INSPECT, NEV("A szabályzat neve")],
      vegrehajt(ctx, { nev }) {
        const p = zbf(ctx.eszkoz).parok[ctx.kontextus.zp];
        if (p.szabalyzat === nev) p.szabalyzat = "";
        valtozott3(ctx);
      }
    }
  ];
  var ZONE_MEMBER = { szo: "zone-member", sugo: "Az interfész zónába sorolása (ezzel kapcsol be a szűrés)" };
  var tagParancsok = [
    {
      modok: IF_MODOK6,
      szavak: [ZONE_MEMBER, SECURITY, NEV("A zóna neve")],
      vegrehajt(ctx, { nev }) {
        const z = zbf(ctx.eszkoz);
        if (!z.zonak[nev]) {
          ctx.kiir(`% Zone ${nev} not found`);
          return;
        }
        for (const n of ctx.kontextus.portok) {
          const p = routerPort(ctx.eszkoz, n);
          if (p.zona && p.zona !== nev) {
            ctx.kiir(`% Interface ${p.nev} is already part of zone ${p.zona}`);
            continue;
          }
          p.zona = nev;
        }
        valtozott3(ctx);
      }
    },
    ...[[], [NEV("A zóna neve")]].map((v) => ({
      modok: IF_MODOK6,
      szavak: [SZO.no, ZONE_MEMBER, SECURITY, ...v],
      vegrehajt(ctx) {
        for (const n of ctx.kontextus.portok) routerPort(ctx.eszkoz, n).zona = "";
        valtozott3(ctx);
      }
    }))
  ];
  function idoIr(ms) {
    const s = Math.max(0, Math.floor(ms / 1e3));
    const p = (x) => String(x).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }
  function showZoneSecurity(r, nev = null) {
    const z = r.zbf || ujZbf();
    const s = [];
    if (!nev || nev === "self") s.push("zone self", "  Description: System defined zone", "");
    for (const zn of Object.keys(z.zonak)) {
      if (nev && zn !== nev) continue;
      s.push(`zone ${zn}`);
      if (z.zonak[zn].leiras) s.push(`  Description: ${z.zonak[zn].leiras}`);
      const tagok = l3Portok(r).filter((p) => p.zona === zn);
      if (tagok.length) s.push("  Member Interfaces:", ...tagok.map((p) => `    ${p.nev}`));
      s.push("");
    }
    return s;
  }
  function showZonePairSecurity(r) {
    const z = r.zbf || ujZbf();
    const s = [];
    for (const [nev, p] of Object.entries(z.parok)) {
      s.push(`Zone-pair name ${nev}`);
      if (p.leiras) s.push(`    Description: ${p.leiras}`);
      s.push(`    Source-Zone ${p.forras}  Destination-Zone ${p.cel} `);
      s.push(`    service-policy ${p.szabalyzat || "not present"}`);
    }
    return s;
  }
  function feltetelSzoveg(f) {
    if (f.fajta === "protocol") return `protocol ${f.ertek}`;
    if (f.fajta === "access-group") return /^\d+$/.test(f.ertek) ? `access-group ${f.ertek}` : `access-group name ${f.ertek}`;
    return `class-map ${f.ertek}`;
  }
  function showClassMapInspect(r) {
    const z = r.zbf || ujZbf();
    const s = [];
    for (const [nev, o] of Object.entries(z.osztalyok)) {
      s.push(` Class Map type inspect ${o.mod} ${nev} (id ${Object.keys(z.osztalyok).indexOf(nev) + 1})`);
      for (const f of o.feltetelek) s.push(`   Match ${feltetelSzoveg(f)} `);
      s.push("");
    }
    return s;
  }
  function muveletNev(m) {
    return { inspect: "Inspect", pass: "Pass", drop: "Drop" }[m] || "Drop";
  }
  function showPolicyMapInspect(r) {
    const z = r.zbf || ujZbf();
    const s = [];
    for (const [nev, pm] of Object.entries(z.szabalyzatok)) {
      s.push(`  Policy Map type inspect ${nev}`);
      for (const c of pm.osztalyok) s.push(`    Class ${c.osztaly}`, `      ${muveletNev(c.muvelet)}${c.log ? " log" : ""}`);
      s.push("    Class class-default", `      ${muveletNev(pm.alap.muvelet)}${pm.alap.log ? " log" : ""}`, "");
    }
    return s;
  }
  function sessionAllapot(e) {
    if (e.proto !== "tcp") return "SIS_OPEN";
    if (e.tcpAllapot === "established" || e.tcpAllapot === "fin-wait") return "SIS_OPEN";
    if (e.tcpAllapot === "syn-sent" || e.tcpAllapot === "syn-received") return "SIS_OPENING";
    return "SIS_CLOSING";
  }
  function showPolicyMapZonePair(r, { nev = null, sessions = false } = {}) {
    const z = r.zbf || ujZbf();
    const h = r.halozat;
    const most11 = h ? h.ora.ido : 0;
    const lista7 = h ? ctLista(h, r) : [];
    const s = [];
    for (const [zpNev, zp] of Object.entries(z.parok)) {
      if (nev && zpNev !== nev) continue;
      s.push("", `policy exists on zp ${zpNev}`, `  Zone-pair: ${zpNev}`, "");
      const pm = zp.szabalyzat && z.szabalyzatok[zp.szabalyzat];
      if (!pm) {
        s.push("  Service-policy inspect : not present");
        continue;
      }
      s.push(`  Service-policy inspect : ${zp.szabalyzat}`, "");
      for (const c of pm.osztalyok) {
        const o = z.osztalyok[c.osztaly];
        s.push(`    Class-map: ${c.osztaly} (${o ? o.mod : "match-all"})  `);
        for (const f of o ? o.feltetelek : []) s.push(`      Match: ${feltetelSzoveg(f)}`);
        if (c.muvelet === "inspect") {
          s.push("", "      Inspect");
          const sajat3 = lista7.filter((e) => e.zbf && e.zbf.zp === zpNev && e.zbf.osztaly === c.osztaly);
          if (sessions) {
            s.push(`        Number of Established Sessions = ${sajat3.length}`);
            if (sajat3.length) s.push("        Established Sessions");
            for (const e of sajat3) {
              const port3 = e.proto === "icmp" ? 0 : e.forrasPort;
              const cport = e.proto === "icmp" ? 0 : e.celPort;
              s.push(
                `         Session ${(1042391040 + e.azon * 72).toString(16).toUpperCase()} (${e.forras}:${port3})=>(${e.cel}:${cport}) ${e.proto} ${sessionAllapot(e)}`,
                `          Created ${idoIr(most11 - e.letrehozva)}, Last heard ${idoIr(most11 - e.utolso)}`,
                `          Bytes sent (initiator:responder) [${e.bajtOda}:${e.bajtVissza}]`
              );
            }
          } else {
            s.push(
              `        Session creations since subsystem startup or last reset ${c.talalat || 0}`,
              `        Current session counts (estab/half-open/terminating) [${lista7.filter((e) => e.zbf && e.zbf.zp === zpNev && e.zbf.osztaly === c.osztaly).length}:0:0]`
            );
          }
        } else {
          s.push("", `      ${muveletNev(c.muvelet)}`, `        ${c.talalat || 0} packets, ${(c.talalat || 0) * 60} bytes`);
        }
        s.push("");
      }
      s.push(
        "    Class-map: class-default (match-any)  ",
        "      Match: any ",
        `      ${muveletNev(pm.alap.muvelet)}${pm.alap.log ? " (log)" : ""}`,
        `        ${pm.alap.talalat || 0} packets, ${(pm.alap.talalat || 0) * 60} bytes`,
        ""
      );
    }
    return s;
  }
  function zbfKonfigSorok(r) {
    const z = r.zbf;
    if (!z) return [];
    const s = [];
    for (const [nev, o] of Object.entries(z.osztalyok)) {
      s.push(`class-map type inspect ${o.mod} ${nev}`);
      if (o.leiras) s.push(` description ${o.leiras}`);
      for (const f of o.feltetelek) s.push(` match ${feltetelSzoveg(f)}`);
    }
    if (Object.keys(z.osztalyok).length) s.push("!");
    for (const [nev, pm] of Object.entries(z.szabalyzatok)) {
      s.push(`policy-map type inspect ${nev}`);
      for (const c of pm.osztalyok) {
        s.push(` class type inspect ${c.osztaly}`);
        if (c.muvelet) s.push(`  ${c.muvelet}${c.log ? " log" : ""}${c.muvelet === "inspect" ? " " : ""}`);
      }
      s.push(" class class-default", `  ${pm.alap.muvelet || "drop"}${pm.alap.log ? " log" : ""}`);
    }
    if (Object.keys(z.szabalyzatok).length) s.push("!");
    for (const [nev, zn] of Object.entries(z.zonak)) {
      s.push(`zone security ${nev}`);
      if (zn.leiras) s.push(` description ${zn.leiras}`);
    }
    for (const [nev, p] of Object.entries(z.parok)) {
      s.push(`zone-pair security ${nev} source ${p.forras} destination ${p.cel}`);
      if (p.leiras) s.push(` description ${p.leiras}`);
      if (p.szabalyzat) s.push(` service-policy type inspect ${p.szabalyzat}`);
    }
    if (Object.keys(z.zonak).length || Object.keys(z.parok).length) s.push("!");
    return s;
  }
  var SHOW4 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  var lista2 = (szavak, fn) => ({ modok: EXEC4, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) });
  var ZP = { szo: "zone-pair", sugo: "Zónapáronként, a számlálókkal" };
  var SESSIONS = { szo: "sessions", sugo: "Az állapottábla: a követett kapcsolatok" };
  var showParancsok4 = [
    lista2([SHOW4, ZONE, SECURITY], (r) => showZoneSecurity(r)),
    lista2([SHOW4, ZONE, SECURITY, NEV("Egy zóna neve")], (r, e) => showZoneSecurity(r, e.nev)),
    lista2([SHOW4, ZONE_PAIR, SECURITY], (r) => showZonePairSecurity(r)),
    lista2([SHOW4, CLASS_MAP, TYPE, INSPECT], (r) => showClassMapInspect(r)),
    lista2([SHOW4, POLICY_MAP, TYPE, INSPECT], (r) => showPolicyMapInspect(r)),
    lista2([SHOW4, POLICY_MAP, TYPE, INSPECT, ZP], (r) => showPolicyMapZonePair(r)),
    lista2([SHOW4, POLICY_MAP, TYPE, INSPECT, ZP, SESSIONS], (r) => showPolicyMapZonePair(r, { sessions: true })),
    lista2([SHOW4, POLICY_MAP, TYPE, INSPECT, ZP, NEV("Egy zónapár neve")], (r, e) => showPolicyMapZonePair(r, { nev: e.nev })),
    lista2([SHOW4, POLICY_MAP, TYPE, INSPECT, ZP, NEV("Egy zónapár neve"), SESSIONS], (r, e) => showPolicyMapZonePair(r, { nev: e.nev, sessions: true })),
    {
      modok: ["priv"],
      szavak: [{ szo: "clear", sugo: "Törlés (táblák, számlálók)" }, ZP, { szo: "inspect", sugo: "A tűzfal" }, SESSIONS],
      vegrehajt(ctx) {
        ctTorol(ctx.eszkoz, (e) => !!e.zbf);
      }
    }
  ];
  var zbfParancsok = [...zonaParancsok, ...osztalyParancsok, ...szabalyzatParancsok, ...parParancsok, ...tagParancsok, ...showParancsok4];

  // src/gyartok/ios/kimenetek/router.js
  function kor2(ms) {
    const s = Math.max(0, Math.floor(ms / 1e3));
    const p = (x) => String(x).padStart(2, "0");
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }
  function most8(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function allapotSzoveg2(p) {
    if (p.leallitva) return "administratively down";
    return portFent(p) ? "up" : "down";
  }
  function ifLista(r) {
    return r.l3 ? [...[...r.sviK].sort((a, b) => a.vlan - b.vlan), ...r.portok] : r.portok;
  }
  function showIpIntBrief(r) {
    const s = ["Interface              IP-Address      OK? Method Status                Protocol"];
    for (const p of ifLista(r)) {
      const ip = p.ip || "unassigned";
      const mod = p.ip ? "manual" : "unset ";
      const allapot3 = allapotSzoveg2(p);
      const proto = portFent(p) ? "up" : "down";
      s.push(`${p.nev.padEnd(23)}${ip.padEnd(16)}YES ${mod.padEnd(7)}${allapot3.padEnd(22)}${proto}`.trimEnd());
    }
    return s;
  }
  function showIpv6IntBrief(r) {
    const s = [];
    for (const p of r.portok) {
      s.push(`${p.nev.padEnd(23)}[${allapotSzoveg2(p)}/${portFent(p) ? "up" : "down"}]`);
      if (!ipv6Engedelyezve(p)) {
        s.push("    unassigned");
        continue;
      }
      s.push(`    ${ipv6Szoveg(portLinkLocal(p))}`);
      for (const c of p.ipv6) s.push(`    ${c.cim}`);
    }
    return s;
  }
  var KODOK4 = [
    "Codes: L - local, C - connected, S - static, R - RIP, B - BGP, O - OSPF, D - EIGRP",
    "       E1 - OSPF external type 1, E2 - OSPF external type 2",
    "       * - candidate default"
  ];
  function utSorok(r, e, eleje) {
    if (e.kod === "C" || e.kod === "L") return [`${eleje} is directly connected, ${e.utak[0].port}`];
    if (e.osszegzes) return [`${eleje} is a summary, ${kor2(most8(r) - e.utak[0].ido)}, Null0`];
    if (e.lehetLe) {
      const u = e.utak[0];
      return [`${eleje} is possibly down, routing via ${ipSzoveg(u.kovetkezo)}, ${u.port}`];
    }
    const sorok2 = [];
    e.utak.forEach((u, i) => {
      let resz;
      if (e.kod === "S" && u.kovetkezo === null) resz = `is directly connected, ${u.port}`;
      else {
        resz = `[${e.ad}/${e.metrika}] via ${ipSzoveg(u.kovetkezo)}`;
        if (e.kod === "R" || e.kod === "O" || e.kod === "D" || e.kod === "B") resz += `, ${kor2(most8(r) - u.ido)}`;
        if (u.port) resz += `, ${u.port}`;
      }
      if (i === 0) sorok2.push(`${eleje} ${resz}`);
      else sorok2.push(`${" ".repeat(eleje.length + 1)}${resz}`);
    });
    return sorok2;
  }
  function showIpRoute(r, szuro = null) {
    if (r.ipRouting === false) {
      return ["Default gateway is not set", "", "Host               Gateway           Last Use    Total Uses  Interface", "ICMP redirect cache is empty"];
    }
    const s = [...KODOK4, ""];
    const gw = utolsoMenedek4(r);
    if (gw && !szuro) {
      const u = gw.utak[0];
      s.push(`Gateway of last resort is ${u.kovetkezo !== null ? ipSzoveg(u.kovetkezo) : "0.0.0.0"} to network 0.0.0.0`);
    } else if (!szuro) {
      s.push("Gateway of last resort is not set");
    } else if (gw) {
      s.push(`Gateway of last resort is ${gw.utak[0].kovetkezo !== null ? ipSzoveg(gw.utak[0].kovetkezo) : "0.0.0.0"} to network 0.0.0.0`);
    } else {
      s.push("Gateway of last resort is not set");
    }
    s.push("");
    const teljes = tabla4(r);
    const kell = (e) => !szuro || szuro === "rip" && e.kod === "R" || szuro === "static" && e.kod === "S" || szuro === "ospf" && e.kod === "O" || szuro === "eigrp" && e.kod === "D" || szuro === "bgp" && e.kod === "B" || szuro === "connected" && (e.kod === "C" || e.kod === "L");
    const csoportok2 = /* @__PURE__ */ new Map();
    for (const e of teljes) {
      const o = e.hossz === 0 ? { halozat: 0, hossz: 0 } : osztalyos(e.halozat);
      const k = `${o.halozat}/${o.hossz}`;
      if (!csoportok2.has(k)) csoportok2.set(k, { o, elemek: [] });
      csoportok2.get(k).elemek.push(e);
    }
    const kod = (e) => `${e.kod}${e.alap ? "*" : ""}${e.alKod || ""}`;
    for (const { o, elemek } of [...csoportok2.values()].sort((a, b) => a.o.halozat - b.o.halozat)) {
      const latszik = elemek.filter(kell);
      if (!latszik.length) continue;
      if (o.hossz === 0 || elemek.length === 1 && elemek[0].hossz === o.hossz) {
        for (const e of latszik) s.push(...utSorok(r, e, `${kod(e).padEnd(6)}${ipSzoveg(e.halozat)}/${e.hossz}`));
        continue;
      }
      const maszkok = new Set(elemek.map((e) => e.hossz));
      if (maszkok.size === 1) {
        const h = elemek[0].hossz;
        s.push(`      ${ipSzoveg(o.halozat)}/${h} is subnetted, ${elemek.length} subnets`);
        for (const e of latszik) s.push(...utSorok(r, e, `${kod(e).padEnd(9)}${ipSzoveg(e.halozat)}`));
      } else {
        s.push(`      ${ipSzoveg(o.halozat)}/${o.hossz} is variably subnetted, ${elemek.length} subnets, ${maszkok.size} masks`);
        for (const e of latszik) s.push(...utSorok(r, e, `${kod(e).padEnd(9)}${ipSzoveg(e.halozat)}/${e.hossz}`));
      }
    }
    return s;
  }
  function showIpv6Route(r, szuro = null) {
    const t = tabla6(r);
    const kell = (e) => !szuro || szuro === "rip" && e.kod === "R" || szuro === "static" && e.kod === "S" || szuro === "ospf" && e.kod === "O" || szuro === "eigrp" && e.kod === "D" || szuro === "connected" && (e.kod === "C" || e.kod === "L");
    const latszik = t.filter(kell);
    const null0 = !szuro || szuro === "connected";
    const s = [
      `IPv6 Routing Table - default - ${t.length + 1} entries`,
      "Codes: C - Connected, L - Local, S - Static, R - RIP, O - OSPF Intra, D - EIGRP",
      "       OE1 - OSPF ext 1, OE2 - OSPF ext 2",
      ""
    ];
    for (const e of latszik) {
      const cim2 = `${ipv6Szoveg(e.halozat)}/${e.hossz}`;
      if (e.lehetLe) {
        s.push(`${e.kod.padEnd(4)}${cim2} [${e.ad}/16]`, `     via ${ipv6Szoveg(e.utak[0].kovetkezo)}, ${e.utak[0].port}`);
        continue;
      }
      s.push(`${(e.kod + (e.alKod || "")).padEnd(4)}${cim2} [${e.ad}/${e.metrika}]${e.alKod ? ", tag 1" : ""}`);
      for (const u of e.utak) {
        if (e.kod === "C") s.push(`     via ${u.port}, directly connected`);
        else if (e.kod === "L") s.push(`     via ${u.port}, receive`);
        else if (!u.kovetkezo) s.push(`     via ${u.port}, directly connected`);
        else s.push(`     via ${ipv6Szoveg(u.kovetkezo)}${u.port ? `, ${u.port}` : ""}`);
      }
    }
    if (null0) s.push("L   FF00::/8 [0/0]", "     via Null0, receive");
    return s;
  }
  function showIpProtocols(r) {
    const s = ["*** IP Routing is NSF aware ***", ""];
    s.push(...ipProtocolsEigrp(r));
    s.push(...ipProtocolsOspf(r));
    s.push(...ipProtocolsBgp(r));
    const rip = r.rip;
    if (!rip) return s;
    const t = rip.idozitok;
    const kov = ripKovetkezo(r, 4);
    s.push(
      'Routing Protocol is "rip"',
      "  Outgoing update filter list for all interfaces is not set",
      "  Incoming update filter list for all interfaces is not set",
      `  Sending updates every ${t.frissites} seconds${kov !== null ? `, next due in ${kov} seconds` : ""}`,
      `  Invalid after ${t.ervenytelen} seconds, hold down ${t.visszatartas}, flushed after ${t.torles}`,
      "  Redistributing: rip"
    );
    const kuld5 = rip.verzio === 2 ? "2" : "1";
    const fogad = rip.verzio === 2 ? "2" : rip.verzio === 1 ? "1" : "1 2";
    const fogadSzoveg = rip.verzio ? `receive version ${rip.verzio}` : "receive any version";
    s.push(`  Default version control: send version ${kuld5}, ${fogadSzoveg}`);
    s.push("    Interface                           Send  Recv  Triggered RIP  Key-chain");
    for (const p of ripPortok(r, 4)) {
      if (rip.passziv.includes(p.nev)) continue;
      s.push(`    ${p.nev.padEnd(36)}${kuld5.padEnd(6)}${fogad.padEnd(6)}     No        none`);
    }
    s.push(`  Automatic network summarization is ${rip.autoSummary ? "" : "not "}in effect`);
    s.push("  Maximum path: 4", "  Routing for Networks:");
    for (const n of rip.halozatok) s.push(`    ${n}`);
    if (rip.passziv.length) {
      s.push("  Passive Interface(s):");
      for (const p of rip.passziv) s.push(`    ${p}`);
    }
    s.push("  Routing Information Sources:", "    Gateway         Distance      Last Update");
    for (const f of ripForrasok(r, 4).sort((a, b) => ipSzam(a.cim) - ipSzam(b.cim))) {
      s.push(`    ${f.cim.padEnd(15)}${"120".padStart(9)}      ${kor2(most8(r) - f.ido)}`);
    }
    s.push("  Distance: (default is 120)", "");
    return s;
  }
  function showIpv6Protocols(r) {
    const s = ['IPv6 Routing Protocol is "connected"', 'IPv6 Routing Protocol is "application"', 'IPv6 Routing Protocol is "ND"'];
    if (r.statikus6.length) s.push('IPv6 Routing Protocol is "static"');
    s.push(...ipv6ProtocolsEigrp(r));
    s.push(...ipv6ProtocolsOspf(r));
    for (const nev of Object.keys(r.ripng)) {
      s.push(`IPv6 Routing Protocol is "rip ${nev}"`, "  Interfaces:");
      for (const p of r.portok) if (p.ripng === nev) s.push(`    ${p.nev}`);
      s.push("  Redistribution:", "    None");
    }
    s.push("");
    return s;
  }
  function showIpRipDatabase(r) {
    if (!r.rip) return [];
    const db = ripAdatbazis(r, 4);
    const sorok2 = [];
    for (const c of db.kapcsolt) sorok2.push({ h: c.halozat, l: c.hossz, s: [`${ipSzoveg(c.halozat)}/${c.hossz}    directly connected, ${c.port}`] });
    for (const e of db.tanult) {
      if (db.kapcsolt.some((c) => c.halozat === e.halozat && c.hossz === e.hossz)) continue;
      const fej = `${ipSzoveg(e.halozat)}/${e.hossz}`;
      if (e.le) {
        sorok2.push({ h: e.halozat, l: e.hossz, s: [`${fej}    is possibly down`] });
        continue;
      }
      sorok2.push({ h: e.halozat, l: e.hossz, s: [fej, ...e.utak.map((u) => `    [${e.metrika}] via ${ipSzoveg(u.kovetkezo)}, ${kor2(most8(r) - u.ido)}, ${u.port}`)] });
    }
    if (r.rip.autoSummary) {
      const fok = /* @__PURE__ */ new Map();
      for (const x of sorok2) {
        if (x.l === 0) continue;
        const o = osztalyos(x.h);
        if (o.hossz < x.l) fok.set(o.halozat, o);
      }
      for (const o of fok.values()) sorok2.push({ h: o.halozat, l: o.hossz - 0.5, s: [`${ipSzoveg(o.halozat)}/${o.hossz}    auto-summary`] });
    }
    if (r.rip.alapUtvonal) sorok2.push({ h: 0, l: -0.5, s: ["0.0.0.0/0    auto-summary"] });
    sorok2.sort((a, b) => a.h - b.h || a.l - b.l);
    return sorok2.flatMap((x) => x.s);
  }
  function showIpv6Rip(r) {
    const s = [];
    let pid = 290;
    for (const nev of Object.keys(r.ripng)) {
      const sz = ripSzamlalok(r, 6);
      const alap = r.portok.some((p) => p.ripng === nev && p.ripngAlap);
      const t = RIPNG_IDOZITOK;
      s.push(
        `RIP process "${nev}", port 521, multicast-group FF02::9, pid ${pid++}`,
        "     Administrative distance is 120. Maximum paths is 16",
        `     Updates every ${t.frissites} seconds, expire after ${t.ervenytelen}`,
        `     Holddown lasts ${t.visszatartas} seconds, garbage collect after ${t.torles}`,
        "     Split horizon is on; poison reverse is off",
        `     Default routes are ${alap ? "" : "not "}generated`,
        `     Periodic updates ${sz.periodikus}, trigger updates ${sz.valtozasra}`,
        "     Full Advertisement 0, Delayed Events 0",
        "  Interfaces:"
      );
      for (const p of r.portok) if (p.ripng === nev) s.push(`    ${p.nev}`);
      s.push("  Redistribution:", "    None");
    }
    if (!s.length) s.push("");
    return s;
  }
  function showIpv6RipDatabase(r) {
    const s = [];
    const rib = new Map(tabla6(r).map((e) => [`${ipv6Szoveg(e.halozat)}/${e.hossz}`, e.kod]));
    for (const nev of Object.keys(r.ripng)) {
      s.push(`RIP process "${nev}", local RIB`);
      if (!r.ipv6Routing) continue;
      for (const e of ripAdatbazis(r, 6).tanult) {
        const k = `${ipv6Szoveg(e.halozat)}/${e.hossz}`;
        if (e.le) {
          s.push(` ${k}, metric 16, expired`);
          continue;
        }
        s.push(` ${k}, metric ${e.metrika}${rib.get(k) === "R" ? ", installed" : ""}`);
        for (const u of e.utak) {
          const lejar = Math.max(0, Math.ceil((u.ido + RIPNG_IDOZITOK.ervenytelen * 1e3 - most8(r)) / 1e3));
          s.push(`     ${u.port}/${ipv6Szoveg(u.kovetkezo)}, expires in ${lejar} secs`);
        }
      }
    }
    return s;
  }
  function showIpArp(r) {
    const s = ["Protocol  Address          Age (min)  Hardware Addr   Type   Interface"];
    const sorok2 = [];
    for (const p of l3Portok(r)) {
      if (p.ip && portFent(p) && p.tipus !== "Serial") sorok2.push([p.ip, "-", p.mac, p.nev]);
    }
    for (const [ip, b] of Object.entries(r.arpTabla)) {
      const port3 = l3Portok(r).find((p) => p.nev === b.port);
      if (port3 && port3.tipus !== "Serial") sorok2.push([ip, String(Math.floor((most8(r) - b.ido) / 6e4)), b.mac, b.port]);
    }
    sorok2.sort((a, b) => ipSzam(a[0]) - ipSzam(b[0]));
    for (const [ip, kor_, mac, port3] of sorok2) {
      s.push(`Internet  ${ip.padEnd(17)}${kor_.padStart(9)}   ${macPontos(mac)}  ARPA   ${port3}`);
    }
    return s;
  }
  var HARDVER = {
    GigabitEthernet: "Hardware is ISR4331-3x1GE",
    Serial: "Hardware is NIM-2T",
    Loopback: "Hardware is Loopback"
  };
  function showInterfaces(r, nev = null) {
    const portok = nev ? r.portok.filter((p) => p.nev === nev) : r.portok;
    const s = [];
    for (const p of portok) {
      const fent = portFent(p);
      s.push(`${p.nev} is ${p.leallitva ? "administratively down" : fent ? "up" : "down"}, line protocol is ${fent ? "up" : "down"}`);
      s.push(`  ${HARDVER[p.tipus] || "Hardware is unknown"}${p.tipus === "GigabitEthernet" ? `, address is ${macPontos(p.mac)} (bia ${macPontos(p.mac)})` : ""}`);
      if (p.leiras) s.push(`  Description: ${p.leiras}`);
      s.push(p.ip ? `  Internet address is ${p.ip}/${prefixHossz(p.maszk)}` : "  Internet protocol processing disabled");
      s.push(`  MTU ${p.mtu || 1500} bytes, BW ${savszelesseg(p)} Kbit/sec, DLY ${keseses(p)} usec,`);
      s.push("     reliability 255/255, txload 1/255, rxload 1/255");
      if (p.tipus === "Serial") {
        s.push("  Encapsulation HDLC, loopback not set", "  Keepalive set (10 sec)");
        if (p.orajel) s.push(`  Clock rate is ${p.orajel} bps (DCE)`);
      } else if (p.tipus === "Loopback") {
        s.push("  Encapsulation LOOPBACK, loopback not set", "  Keepalive not supported");
      } else {
        s.push(
          "  Encapsulation ARPA, loopback not set",
          "  Keepalive not supported",
          "  Full Duplex, 1000Mbps, link type is auto, media type is RJ45"
        );
      }
      s.push(
        "  ARP type: ARPA, ARP Timeout 04:00:00",
        "  Last input never, output never, output hang never",
        '  Last clearing of "show interface" counters never',
        "  Input queue: 0/375/0/0 (size/max/drops/flushes); Total output drops: 0",
        "  Queueing strategy: fifo",
        "  Output queue: 0/40 (size/max)",
        "  5 minute input rate 0 bits/sec, 0 packets/sec",
        "  5 minute output rate 0 bits/sec, 0 packets/sec",
        "     0 packets input, 0 bytes, 0 no buffer",
        "     0 packets output, 0 bytes, 0 underruns",
        "  [Szimulátor] A forgalomszámlálók itt nem működnek – a BW és a DLY érték viszont valódi (ebből számol az EIGRP)."
      );
    }
    if (!s.length) s.push("                                   ^", "% Invalid input detected at '^' marker.");
    return s;
  }
  function routerKonfiguracio(r) {
    const s = [
      "!",
      "version 16.9",
      "service timestamps debug datetime msec",
      "service timestamps log datetime msec",
      "platform qfp utilization monitor load 80",
      "no platform punt-keepalive disable-kernel-core",
      "!",
      `hostname ${r.hostname}`,
      "!",
      "boot-start-marker",
      "boot-end-marker",
      "!",
      "!",
      "no aaa new-model",
      "!"
    ];
    if (r.ipv6Routing) s.push("ipv6 unicast-routing");
    s.push("!", "!", "!", "!");
    s.push(...zbfKonfigSorok(r));
    for (const p of r.portok) {
      s.push(`interface ${p.nev}`);
      if (p.leiras) s.push(` description ${p.leiras}`);
      if (p.savszel) s.push(` bandwidth ${p.savszel}`);
      if (p.keses) s.push(` delay ${Math.round(p.keses / 10)}`);
      s.push(p.ip ? ` ip address ${p.ip} ${p.maszk}` : " no ip address");
      if (p.aclBe) s.push(` ip access-group ${p.aclBe} in`);
      if (p.aclKi) s.push(` ip access-group ${p.aclKi} out`);
      if (p.mtu) s.push(` ip mtu ${p.mtu}`);
      if (p.zona) s.push(` zone-member security ${p.zona}`);
      s.push(...ospfInterfeszSorok(p.ospf, "ip"));
      if (p.leallitva) s.push(" shutdown");
      if (p.tipus === "GigabitEthernet") s.push(" negotiation auto");
      if (p.tipus === "Serial" && p.orajel) s.push(` clock rate ${p.orajel}`);
      if (p.linkLocal) s.push(` ipv6 address ${p.linkLocal} link-local`);
      for (const c of p.ipv6) s.push(` ipv6 address ${c.cim}/${c.hossz}`);
      if (p.ipv6Be) s.push(" ipv6 enable");
      if (p.mtu6) s.push(` ipv6 mtu ${p.mtu6}`);
      s.push(...ospfInterfeszSorok(p.ospf6, "ipv6"));
      if (p.eigrp6) s.push(` ipv6 eigrp ${p.eigrp6}`);
      if (p.ripng) {
        s.push(` ipv6 rip ${p.ripng} enable`);
        if (p.ripngAlap) s.push(` ipv6 rip ${p.ripng} default-information ${p.ripngAlap}`);
      }
      s.push("!");
    }
    if (r.eigrp) s.push(...eigrpKonfigSorok(r.eigrp, "router eigrp", 4));
    if (r.ospf) s.push(...ospfFolyamatSorok(r.ospf, "router ospf"));
    if (r.rip) {
      const rip = r.rip;
      s.push("router rip");
      if (rip.verzio) s.push(` version ${rip.verzio}`);
      const t = rip.idozitok;
      if (t.frissites !== 30 || t.ervenytelen !== 180 || t.visszatartas !== 180 || t.torles !== 240) {
        s.push(` timers basic ${t.frissites} ${t.ervenytelen} ${t.visszatartas} ${t.torles}`);
      }
      for (const p of rip.passziv) s.push(` passive-interface ${p}`);
      for (const n of rip.halozatok) s.push(` network ${n}`);
      if (rip.alapUtvonal) s.push(" default-information originate");
      if (!rip.autoSummary) s.push(" no auto-summary");
      s.push("!");
    }
    s.push(...bgpKonfigSorok(r));
    s.push("ip forward-protocol nd", "no ip http server", "ip http secure-server");
    for (const st of r.statikus) {
      s.push(`ip route ${st.halozat} ${st.maszk}${st.interfesz ? ` ${st.interfesz}` : ""}${st.kovetkezo ? ` ${st.kovetkezo}` : ""}`);
    }
    s.push(...routeMapKonfigSorok(r));
    s.push("!");
    s.push(...aclKonfigSorok(r));
    for (const st of r.statikus6) {
      s.push(`ipv6 route ${st.prefix}${st.interfesz ? ` ${st.interfesz}` : ""}${st.kovetkezo ? ` ${st.kovetkezo}` : ""}`);
    }
    for (const nev of Object.keys(r.ripng)) s.push(`ipv6 router rip ${nev}`);
    if (r.eigrp6) s.push(...eigrpKonfigSorok(r.eigrp6, "ipv6 router eigrp", 6));
    if (r.ospf6) s.push(...ospfFolyamatSorok(r.ospf6, "ipv6 router ospf"));
    s.push(
      "!",
      "!",
      "!",
      "control-plane",
      "!",
      "!",
      "line con 0",
      " transport input none",
      " stopbits 1",
      "line aux 0",
      " stopbits 1",
      ...vtyKonfigSorok(r),
      "!",
      "!",
      "end"
    );
    return s;
  }
  function ospfInterfeszSorok(o, elo) {
    const s = [];
    if (elo === "ip") {
      if (o.hitelesites === "md5") s.push(" ip ospf authentication message-digest");
      else if (o.hitelesites === "egyszeru") s.push(" ip ospf authentication");
      else if (o.hitelesites === "null") s.push(" ip ospf authentication null");
      if (o.jelszo) s.push(` ip ospf authentication-key ${o.jelszo}`);
      for (const k of Object.keys(o.kulcsok).map(Number).sort((a, b) => a - b)) s.push(` ip ospf message-digest-key ${k} md5 ${o.kulcsok[k]}`);
    }
    if (o.halozatTipus) s.push(` ${elo} ospf network ${o.halozatTipus}`);
    if (o.hello) s.push(` ${elo} ospf hello-interval ${o.hello}`);
    if (o.dead) s.push(` ${elo} ospf dead-interval ${o.dead}`);
    if (o.prioritas !== 1) s.push(` ${elo} ospf priority ${o.prioritas}`);
    if (o.folyamat !== null) s.push(` ${elo} ospf ${o.folyamat} area ${o.terulet}`);
    if (o.koltseg) s.push(` ${elo} ospf cost ${o.koltseg}`);
    return s;
  }
  function ospfFolyamatSorok(o, fej) {
    const s = [`${fej} ${o.folyamat}`];
    if (o.routerId) s.push(` router-id ${o.routerId}`);
    if (o.referencia !== 100) s.push(` auto-cost reference-bandwidth ${o.referencia}`);
    if (o.passzivAlap) {
      s.push(" passive-interface default");
      for (const p of o.nemPassziv) s.push(` no passive-interface ${p}`);
    } else {
      for (const p of o.passziv) s.push(` passive-interface ${p}`);
    }
    for (const n of o.halozatok || []) s.push(` network ${n.cim} ${n.wildcard} area ${n.terulet}`);
    if (o.alapUtvonal) s.push(` default-information originate${o.alapUtvonal === "always" ? " always" : ""}`);
    if (o.maxUtak !== 4) s.push(` maximum-paths ${o.maxUtak}`);
    s.push("!");
    return s;
  }
  function showRunningConfigRouter(r) {
    const torzs = routerKonfiguracio(r);
    const bajt = torzs.reduce((o, sor2) => o + sor2.length + 1, 0);
    return ["Building configuration...", "", `Current configuration : ${bajt} bytes`, ...torzs, ""];
  }

  // src/gyartok/ios/parancsok/router-exec.js
  var EXEC5 = ["felhasznalo", "priv"];
  var SHOW5 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  var IP3 = { szo: "ip", sugo: "IPv4-információk" };
  var IPV62 = { szo: "ipv6", sugo: "IPv6-információk" };
  var ROUTE2 = { szo: "route", sugo: "A routing tábla (melyik hálózat merre érhető el)" };
  var RIP2 = { szo: "rip", sugo: "Csak a RIP-ből tanult útvonalak" };
  var INTERFACE = { szo: "interface", sugo: "Az interfészek IP-beállításai" };
  var BRIEF = { szo: "brief", sugo: "Rövid összefoglaló: interfészenként cím és állapot" };
  var PROTOCOLS = { szo: "protocols", sugo: "A futó forgalomirányító protokollok és beállításaik" };
  var DATABASE = { szo: "database", sugo: "A RIP adatbázisa (minden tanult útvonal)" };
  function lista3(modok, szavak, fn, lapozhato = true) {
    return { modok, szavak, lapozhato, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) };
  }
  var szurok = [
    [null, null],
    ["rip", RIP2],
    ["connected", { szo: "connected", sugo: "Csak a közvetlenül kapcsolt hálózatok" }],
    ["static", { szo: "static", sugo: "Csak a statikus útvonalak" }],
    ["ospf", { szo: "ospf", sugo: "Csak az OSPF-ből tanult útvonalak" }],
    ["eigrp", { szo: "eigrp", sugo: "Csak az EIGRP-ből tanult útvonalak" }],
    ["bgp", { szo: "bgp", sugo: "Csak a BGP-ből tanult útvonalak" }]
  ];
  var showParancsok5 = [
    lista3(["priv"], [SHOW5, { szo: "running-config", sugo: "Az éppen futó (érvényes) konfiguráció" }], (r) => showRunningConfigRouter(r)),
    lista3(EXEC5, [SHOW5, IP3, INTERFACE, BRIEF], (r) => showIpIntBrief(r)),
    lista3(EXEC5, [SHOW5, IPV62, INTERFACE, BRIEF], (r) => showIpv6IntBrief(r)),
    ...szurok.map(([sz, szo]) => lista3(EXEC5, [SHOW5, IP3, ROUTE2, ...szo ? [szo] : []], (r) => showIpRoute(r, sz))),
    ...szurok.map(([sz, szo]) => lista3(EXEC5, [SHOW5, IPV62, ROUTE2, ...szo ? [szo] : []], (r) => showIpv6Route(r, sz))),
    lista3(EXEC5, [SHOW5, IP3, PROTOCOLS], (r) => showIpProtocols(r)),
    lista3(EXEC5, [SHOW5, IPV62, PROTOCOLS], (r) => showIpv6Protocols(r)),
    lista3(EXEC5, [SHOW5, IP3, { szo: "rip", sugo: "RIP-információk" }, DATABASE], (r) => showIpRipDatabase(r)),
    lista3(EXEC5, [SHOW5, IPV62, { szo: "rip", sugo: "RIPng-folyamatok és beállításaik" }], (r) => showIpv6Rip(r)),
    lista3(EXEC5, [SHOW5, IPV62, { szo: "rip", sugo: "RIPng-információk" }, { szo: "database", sugo: "A RIPng adatbázisa" }], (r) => showIpv6RipDatabase(r)),
    lista3(EXEC5, [SHOW5, IP3, { szo: "arp", sugo: "Az ARP-tábla: IP-cím → MAC-cím" }], (r) => showIpArp(r)),
    lista3(EXEC5, [SHOW5, { szo: "interfaces", sugo: "Az interfészek részletesen (sávszélesség, késleltetés, MTU, számlálók)" }], (r) => showInterfaces(r)),
    lista3(
      EXEC5,
      [SHOW5, { szo: "interfaces", sugo: "Az interfészek részletesen" }, { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }],
      (r, e) => showInterfaces(r, e.interfesz)
    )
  ];
  function pingFolyamat(r, cel, forras) {
    return {
      folyamat: (kiir, kesz, hozzafuz) => {
        let jelek = "";
        const fuz = (j) => {
          jelek += j;
          if (hozzafuz) hozzafuz(j);
        };
        const idok = [];
        let i = 0;
        const egy = () => {
          if (i >= 5 || !r.halozat) return vege();
          i++;
          routerPing(r.halozat, r, cel, (e) => {
            if (e.fajta === "valasz") {
              idok.push(Math.max(1, e.keses || 0));
              fuz("!");
            } else if (e.fajta === "elerhetetlen") fuz("U");
            else if (e.fajta === "ido-lejart") fuz("&");
            else fuz(".");
            r.halozat.ora.utemez(e.fajta === "elerhetetlen" ? 300 : 1, egy);
          }, { forras });
        };
        const vege = () => {
          if (!hozzafuz) kiir(jelek.padEnd(5, "."));
          const db = idok.length;
          let sor2 = `Success rate is ${Math.round(db / 5 * 100)} percent (${db}/5)`;
          if (db) {
            const min = Math.min(...idok);
            const max = Math.max(...idok);
            const atl = Math.round(idok.reduce((a, b) => a + b, 0) / db);
            sor2 += `, round-trip min/avg/max = ${min}/${atl}/${max} ms`;
          }
          kiir(sor2);
          kesz();
        };
        egy();
      }
    };
  }
  function ping(ctx, { cim: cim2, forrasIf, forrasCim: forrasCim2 }) {
    const r = ctx.eszkoz;
    const v6 = cim2.includes(":");
    const cel = v6 ? ipv6Normal(cim2) : cim2;
    let forras = null;
    if (forrasIf) {
      const p = l3Portok(r).find((x) => x.nev === forrasIf);
      forras = p && (v6 ? portForras6(p) : p.ip);
      if (!forras) {
        ctx.kiir(`% Invalid source interface - ${v6 ? "IPv6" : "IP"} not enabled`);
        return;
      }
    } else if (forrasCim2) {
      forras = forrasCim2.includes(":") ? ipv6Normal(forrasCim2) : forrasCim2;
      const sajat3 = v6 ? l3Portok(r).some((p) => p.ipv6.some((x) => x.cim === forras)) : l3Portok(r).some((p) => p.ip === forras);
      if (!sajat3) {
        ctx.kiir(`% Invalid source address- ${forras} is not a local address`);
        return;
      }
    }
    const sorok2 = ["Type escape sequence to abort.", `Sending 5, 100-byte ICMP Echos to ${cel}, timeout is 2 seconds:`];
    if (forras) sorok2.push(`Packet sent with a source address of ${forras}`);
    ctx.kiir(...sorok2, pingFolyamat(r, cel, forras));
  }
  var TRACE_TURELEM = 5;
  function traceFolyamat(r, cel) {
    return {
      folyamat: (kiir, kesz) => {
        let ttl = 1;
        let ures = 0;
        const ugras = () => {
          if (!r.halozat || ttl > 30) return kesz();
          const valaszok = [];
          let proba2 = 0;
          const egy = () => {
            proba2++;
            routerPing(r.halozat, r, cel, (e) => {
              valaszok.push(e);
              if (proba2 < 3) return r.halozat.ora.utemez(1, egy);
              return sorKesz();
            }, { ttl, varakozas: 3e3 });
          };
          const sorKesz = () => {
            let sor2 = `  ${ttl}`;
            let elozo = null;
            let celba = false;
            for (const v of valaszok) {
              if (v.fajta === "idotullepes") {
                sor2 += " *";
                continue;
              }
              if (v.kitol !== elozo) {
                sor2 += ` ${v.kitol}`;
                elozo = v.kitol;
              }
              if (v.fajta === "elerhetetlen") {
                sor2 += " !N";
                celba = true;
              } else {
                sor2 += ` ${Math.max(1, v.keses || 0)} msec`;
                if (v.fajta === "valasz") celba = true;
              }
            }
            kiir(sor2);
            ures = valaszok.every((v) => v.fajta === "idotullepes") ? ures + 1 : 0;
            if (celba) return kesz();
            if (ures >= TRACE_TURELEM) {
              kiir("[Szimulátor] Több ugrás óta nem jön válasz – a valódi eszköz 30 ugrásig próbálkozna (megszakítás: Ctrl+Shift+6).");
              return kesz();
            }
            ttl++;
            ugras();
          };
          egy();
        };
        ugras();
      }
    };
  }
  function traceroute(ctx, { cim: cim2 }) {
    const cel = cim2.includes(":") ? ipv6Normal(cim2) : cim2;
    ctx.kiir("Type escape sequence to abort.", `Tracing the route to ${cel}`, "VRF info: (vrf in name/id, vrf out name/id)", traceFolyamat(ctx.eszkoz, cel));
  }
  var CIM4 = { param: "ipv4", kulcs: "cim", sugo: "A cél IPv4-címe" };
  var CIM6 = { param: "ipv6", kulcs: "cim", sugo: "A cél IPv6-címe" };
  var PING = { szo: "ping", sugo: "Elérhető-e egy cím (ICMP echo)" };
  var FORRAS = { szo: "source", sugo: "A ping forráscíme (pl. a LAN-interfészé – így a visszautat is próbálja)" };
  var TRACE = { szo: "traceroute", sugo: "Merre jutnak el a csomagok a célig (ugrásonként)" };
  var DEBUG = { szo: "debug", sugo: "Hibakereső üzenetek bekapcsolása" };
  var UNDEBUG = { szo: "undebug", sugo: "Hibakereső üzenetek kikapcsolása" };
  var RIP_D = { szo: "rip", sugo: "A RIP üzenetei (küldött és fogadott frissítések)" };
  function debugAll(ctx, mit, be) {
    ctx.eszkoz.debug[mit] = be;
    const nev = mit === "rip" ? "RIP protocol debugging" : "RIP Routing Protocol debugging";
    ctx.kiir(`${nev} is ${be ? "on" : "off"}`);
  }
  function mindKi(ctx) {
    for (const k of Object.keys(ctx.eszkoz.debug)) ctx.eszkoz.debug[k] = false;
    ctx.kiir("All possible debugging has been turned off");
  }
  var egyebParancsok = [
    { modok: EXEC5, szavak: [PING, CIM4], vegrehajt: ping },
    { modok: EXEC5, szavak: [PING, CIM6], vegrehajt: ping },
    ...[CIM4, CIM6].flatMap((cim2) => [
      { modok: EXEC5, szavak: [PING, cim2, FORRAS, { param: "interfesz", kulcs: "forrasIf", sugo: "Erről az interfészről (annak címével) induljon" }], vegrehajt: ping },
      { modok: EXEC5, szavak: [PING, cim2, FORRAS, { param: cim2 === CIM4 ? "ipv4" : "ipv6", kulcs: "forrasCim", sugo: "Ezzel a (saját) forráscímmel induljon" }], vegrehajt: ping }
    ]),
    { modok: EXEC5, szavak: [TRACE, CIM4], vegrehajt: traceroute },
    { modok: EXEC5, szavak: [TRACE, CIM6], vegrehajt: traceroute },
    { modok: ["priv"], szavak: [DEBUG, { szo: "ip", sugo: "IPv4-es hibakeresés" }, RIP_D], vegrehajt: (ctx) => debugAll(ctx, "rip", true) },
    { modok: ["priv"], szavak: [DEBUG, { szo: "ipv6", sugo: "IPv6-os hibakeresés" }, { szo: "rip", sugo: "A RIPng üzenetei" }], vegrehajt: (ctx) => debugAll(ctx, "ripng", true) },
    { modok: ["priv"], szavak: [UNDEBUG, { szo: "ip", sugo: "IPv4-es hibakeresés" }, RIP_D], vegrehajt: (ctx) => debugAll(ctx, "rip", false) },
    { modok: ["priv"], szavak: [UNDEBUG, { szo: "ipv6", sugo: "IPv6-os hibakeresés" }, { szo: "rip", sugo: "A RIPng üzenetei" }], vegrehajt: (ctx) => debugAll(ctx, "ripng", false) },
    { modok: ["priv"], szavak: [UNDEBUG, { szo: "all", sugo: "Minden hibakereső üzenet kikapcsolása" }], vegrehajt: mindKi },
    { modok: ["priv"], szavak: [SZO.no, { szo: "debug", sugo: "Hibakereső üzenetek kikapcsolása" }, { szo: "all", sugo: "Mindegyiket" }], vegrehajt: mindKi },
    { modok: ["priv"], szavak: [SZO.no, { szo: "debug", sugo: "Hibakereső üzenetek kikapcsolása" }, { szo: "ip", sugo: "IPv4-es hibakeresés" }, RIP_D], vegrehajt: (ctx) => debugAll(ctx, "rip", false) },
    {
      modok: ["priv"],
      szavak: [
        { szo: "clear", sugo: "Törlés (táblák, számlálók)" },
        { szo: "ip", sugo: "IPv4-táblák" },
        { szo: "route", sugo: "A routing tábla" },
        { szo: "*", sugo: "Minden tanult útvonal törlése (a RIP újra megkérdezi a szomszédokat)" }
      ],
      vegrehajt(ctx) {
        ripTorol(ctx.eszkoz);
      }
    }
  ];
  var routerExecParancsok = [...showParancsok5, ...egyebParancsok];

  // src/gyartok/ios/parancsok/ospf.js
  var IF_MODOK7 = ["konfig-if", "konfig-if-tartomany"];
  var MINDKET_MOD = ["konfig-ospf", "konfig-ospf6"];
  var IP4 = { szo: "ip", sugo: "IPv4-beállítások" };
  var IPV63 = { szo: "ipv6", sugo: "IPv6-beállítások" };
  var OSPF = { szo: "ospf", sugo: "OSPF-beállítások ezen az interfészen" };
  var ROUTER2 = { szo: "router", sugo: "Forgalomirányító protokoll indítása / beállítása" };
  var FOLYAMAT = { param: "szam", kulcs: "id", min: 1, max: 65535, nev: "<1-65535>", sugo: "A folyamat azonosítója (csak ezen a routeren számít)" };
  var AREA = { szo: "area", sugo: "A terület (area), amelybe az interfész kerül" };
  var TERULET = { param: "terulet", kulcs: "terulet", sugo: "A terület azonosítója" };
  function csaladja(ctx) {
    return ctx.mod === "konfig-ospf6" ? 6 : 4;
  }
  function beall(ctx) {
    return csaladja(ctx) === 4 ? ctx.eszkoz.ospf : ctx.eszkoz.ospf6;
  }
  function portjai4(ctx) {
    return ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
  }
  function valtozott4(ctx, csalad2) {
    ospfValtozott(ctx.eszkoz, csalad2 ? { csalad: csalad2 } : {});
    if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: "allapot" });
  }
  function egyFolyamat(ctx, regi, uj) {
    ctx.kiir(`[Szimulátor] Egy routeren egyszerre csak egy OSPF-folyamat futhat (most a(z) ${regi}-es). Ha másikat szeretnél, előbb töröld: no router ospf ${regi} (ezt a(z) ${uj}-es helyett írd be).`);
  }
  var folyamatParancsok = [
    {
      modok: ["konfig"],
      szavak: [ROUTER2, { szo: "ospf", sugo: "OSPF (Open Shortest Path First)" }, FOLYAMAT],
      vegrehajt(ctx, { id }) {
        const r = ctx.eszkoz;
        if (r.ospf && r.ospf.folyamat !== id) return egyFolyamat(ctx, r.ospf.folyamat, id);
        if (!r.ospf) r.ospf = ujOspf(id);
        ctx.modValt("konfig-ospf", { ospf: id });
        valtozott4(ctx, 4);
        return void 0;
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ROUTER2, { szo: "ospf", sugo: "Az OSPF-folyamat törlése" }, FOLYAMAT],
      vegrehajt(ctx, { id }) {
        const r = ctx.eszkoz;
        if (!r.ospf || r.ospf.folyamat !== id) return;
        r.ospf = null;
        for (const p of r.portok) if (p.ospf.folyamat === id) Object.assign(p.ospf, { folyamat: null, terulet: null });
        valtozott4(ctx, 4);
      }
    },
    {
      modok: ["konfig"],
      szavak: [IPV63, ROUTER2, { szo: "ospf", sugo: "OSPFv3 (OSPF IPv6-hoz)" }, FOLYAMAT],
      vegrehajt(ctx, { id }) {
        const r = ctx.eszkoz;
        if (!r.ipv6Routing) {
          ctx.kiir("% IPv6 routing not enabled");
          return void 0;
        }
        if (r.ospf6 && r.ospf6.folyamat !== id) return egyFolyamat(ctx, r.ospf6.folyamat, id);
        if (!r.ospf6) r.ospf6 = ujOspf(id);
        ctx.modValt("konfig-ospf6", { ospf6: id });
        valtozott4(ctx, 6);
        return void 0;
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, IPV63, ROUTER2, { szo: "ospf", sugo: "Az OSPFv3-folyamat törlése" }, FOLYAMAT],
      vegrehajt(ctx, { id }) {
        const r = ctx.eszkoz;
        if (!r.ospf6 || r.ospf6.folyamat !== id) return;
        r.ospf6 = null;
        for (const p of r.portok) if (p.ospf6.folyamat === id) Object.assign(p.ospf6, { folyamat: null, terulet: null });
        valtozott4(ctx, 6);
      }
    }
  ];
  function ujrainditasKell(ctx) {
    const c = csaladja(ctx);
    ctx.kiir(c === 4 ? '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect' : '% OSPFv3: Reload or use "clear ipv6 ospf process" command, for this to take effect');
  }
  var almodParancsok = [
    {
      modok: MINDKET_MOD,
      szavak: [{ szo: "router-id", sugo: "A router azonosítója (router ID) kézzel" }, { param: "ipv4", kulcs: "rid", sugo: "Router ID IP-cím alakban, pl. 1.1.1.1" }],
      vegrehajt(ctx, { rid }) {
        const o = beall(ctx);
        if (rid === "0.0.0.0") {
          ctx.kiir("% OSPF: Invalid router-id");
          return;
        }
        if (o.routerId === rid) return;
        o.routerId = rid;
        if (ospfVanSzomszed(ctx.eszkoz, csaladja(ctx))) ujrainditasKell(ctx);
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [SZO.no, { szo: "router-id", sugo: "Vissza az automatikus router ID-ra" }],
      vegrehajt(ctx) {
        const o = beall(ctx);
        if (!o.routerId) return;
        o.routerId = "";
        if (ospfVanSzomszed(ctx.eszkoz, csaladja(ctx))) ujrainditasKell(ctx);
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: ["konfig-ospf"],
      szavak: [
        { szo: "network", sugo: "Ezeken az interfészeken fusson az OSPF (cím + wildcard maszk + terület)" },
        { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím (vagy az interfész címe)" },
        { param: "ipv4", kulcs: "wc", sugo: "Wildcard maszk (0 = egyeznie kell, 1 = bármi lehet), pl. 0.0.0.255" },
        AREA,
        TERULET
      ],
      vegrehajt(ctx, { cim: cim2, wc, terulet }) {
        const o = ctx.eszkoz.ospf;
        const n = ipSzoveg((ipSzam(cim2) & ~ipSzam(wc)) >>> 0);
        const regi = o.halozatok.find((x) => x.cim === n && x.wildcard === wc);
        if (regi) {
          if (regi.terulet !== terulet) ctx.kiir(`% OSPF: "network ${n} ${wc}" is already configured in area ${regi.terulet}`);
          return;
        }
        o.halozatok.push({ cim: n, wildcard: wc, terulet });
        valtozott4(ctx, 4);
      }
    },
    {
      modok: ["konfig-ospf"],
      szavak: [
        SZO.no,
        { szo: "network", sugo: "Egy network parancs törlése" },
        { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím" },
        { param: "ipv4", kulcs: "wc", sugo: "Wildcard maszk" },
        AREA,
        TERULET
      ],
      vegrehajt(ctx, { cim: cim2, wc, terulet }) {
        const o = ctx.eszkoz.ospf;
        const n = ipSzoveg((ipSzam(cim2) & ~ipSzam(wc)) >>> 0);
        const elotte = o.halozatok.length;
        o.halozatok = o.halozatok.filter((x) => !(x.cim === n && x.wildcard === wc && x.terulet === terulet));
        if (o.halozatok.length === elotte) ctx.kiir("% OSPF: Specified network not found");
        valtozott4(ctx, 4);
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [
        { szo: "passive-interface", sugo: "Ezen az interfészen nincs Hello (a hálózatát továbbra is hirdeti)" },
        { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }
      ],
      vegrehajt(ctx, { interfesz }) {
        const o = beall(ctx);
        if (!routerPort(ctx.eszkoz, interfesz)) return;
        if (o.passzivAlap) o.nemPassziv = o.nemPassziv.filter((x) => x !== interfesz);
        else if (!o.passziv.includes(interfesz)) o.passziv.push(interfesz);
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [
        SZO.no,
        { szo: "passive-interface", sugo: "Az interfész ismét küld Hellót" },
        { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }
      ],
      vegrehajt(ctx, { interfesz }) {
        const o = beall(ctx);
        if (o.passzivAlap) {
          if (!o.nemPassziv.includes(interfesz)) o.nemPassziv.push(interfesz);
        } else {
          o.passziv = o.passziv.filter((x) => x !== interfesz);
        }
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [
        { szo: "passive-interface", sugo: "Ezen az interfészen nincs Hello (a hálózatát továbbra is hirdeti)" },
        { szo: "default", sugo: "Minden interfész passzív (a kivételeket „no passive-interface …” jelöli)" }
      ],
      vegrehajt(ctx) {
        const o = beall(ctx);
        o.passzivAlap = true;
        o.nemPassziv = [];
        o.passziv = [];
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [
        SZO.no,
        { szo: "passive-interface", sugo: "Az interfész ismét küld Hellót" },
        { szo: "default", sugo: "Alapból egyik interfész se legyen passzív" }
      ],
      vegrehajt(ctx) {
        const o = beall(ctx);
        o.passzivAlap = false;
        o.nemPassziv = [];
        o.passziv = [];
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [
        { szo: "auto-cost", sugo: "A költség számítása a sávszélességből" },
        { szo: "reference-bandwidth", sugo: "A referencia-sávszélesség (ennyi Mbit/s-os link költsége 1)" },
        { param: "szam", kulcs: "mbps", min: 1, max: 4294967, nev: "<1-4294967>", sugo: "Mbit/s-ban (alapból 100)" }
      ],
      vegrehajt(ctx, { mbps }) {
        beall(ctx).referencia = mbps;
        ctx.kiir(`% ${csaladja(ctx) === 4 ? "OSPF" : "OSPFv3"}: Reference bandwidth is changed.`, "        Please ensure reference bandwidth is consistent across all routers.");
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [
        SZO.no,
        { szo: "auto-cost", sugo: "A költség számítása a sávszélességből" },
        { szo: "reference-bandwidth", sugo: "Vissza az alapértékre (100 Mbit/s)" }
      ],
      vegrehajt(ctx) {
        beall(ctx).referencia = 100;
        ctx.kiir(`% ${csaladja(ctx) === 4 ? "OSPF" : "OSPFv3"}: Reference bandwidth is changed.`, "        Please ensure reference bandwidth is consistent across all routers.");
        valtozott4(ctx, csaladja(ctx));
      }
    },
    ...[false, true].map((always) => ({
      modok: MINDKET_MOD,
      szavak: [
        { szo: "default-information", sugo: "Alapértelmezett útvonal hirdetése" },
        { szo: "originate", sugo: "Az alapértelmezett útvonal hirdetése (ha a routernek van ilyen)" },
        ...always ? [{ szo: "always", sugo: "Akkor is hirdesse, ha a routernek nincs alapértelmezett útvonala" }] : []
      ],
      vegrehajt(ctx) {
        beall(ctx).alapUtvonal = always ? "always" : "originate";
        valtozott4(ctx, csaladja(ctx));
      }
    })),
    {
      modok: MINDKET_MOD,
      szavak: [
        SZO.no,
        { szo: "default-information", sugo: "Az alapértelmezett útvonal hirdetésének kikapcsolása" },
        { szo: "originate", sugo: "Az alapértelmezett útvonal hirdetése" }
      ],
      vegrehajt(ctx) {
        beall(ctx).alapUtvonal = "";
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [
        { szo: "maximum-paths", sugo: "Legfeljebb ennyi egyenlő költségű utat használ" },
        { param: "szam", kulcs: "n", min: 1, max: 32, nev: "<1-32>", sugo: "Az utak száma (alapból 4)" }
      ],
      vegrehajt(ctx, { n }) {
        beall(ctx).maxUtak = n;
        valtozott4(ctx, csaladja(ctx));
      }
    },
    {
      modok: MINDKET_MOD,
      szavak: [SZO.no, { szo: "maximum-paths", sugo: "Vissza az alapértékre (4)" }],
      vegrehajt(ctx) {
        beall(ctx).maxUtak = 4;
        valtozott4(ctx, csaladja(ctx));
      }
    }
  ];
  function kozosInterfesz(csalad2) {
    const ELO = csalad2 === 4 ? [IP4, OSPF] : [IPV63, { ...OSPF, sugo: "OSPFv3-beállítások ezen az interfészen" }];
    const NO = [SZO.no, ...ELO];
    const pb = (p) => csalad2 === 4 ? p.ospf : p.ospf6;
    const allit = (mezo, ertek) => (ctx, e) => {
      for (const p of portjai4(ctx)) pb(p)[mezo] = typeof ertek === "function" ? ertek(e) : ertek;
      valtozott4(ctx, csalad2);
    };
    return [
      {
        modok: IF_MODOK7,
        szavak: [...ELO, FOLYAMAT, AREA, TERULET],
        vegrehajt(ctx, { id, terulet }) {
          const r = ctx.eszkoz;
          if (csalad2 === 6 && !r.ipv6Routing) {
            ctx.kiir("% IPv6 routing not enabled");
            return void 0;
          }
          const o = csalad2 === 4 ? r.ospf : r.ospf6;
          if (o && o.folyamat !== id) return egyFolyamat(ctx, o.folyamat, id);
          if (!o) {
            if (csalad2 === 4) r.ospf = ujOspf(id);
            else r.ospf6 = ujOspf(id);
          }
          for (const p of portjai4(ctx)) Object.assign(pb(p), { folyamat: id, terulet });
          valtozott4(ctx, csalad2);
          return void 0;
        }
      },
      {
        modok: IF_MODOK7,
        szavak: [...NO, FOLYAMAT, AREA, TERULET],
        vegrehajt(ctx, { id }) {
          for (const p of portjai4(ctx)) if (pb(p).folyamat === id) Object.assign(pb(p), { folyamat: null, terulet: null });
          valtozott4(ctx, csalad2);
        }
      },
      {
        modok: IF_MODOK7,
        szavak: [
          ...ELO,
          { szo: "cost", sugo: "Az interfész költsége kézzel (felülírja a számoltat)" },
          { param: "szam", kulcs: "n", min: 1, max: 65535, nev: "<1-65535>", sugo: "Költség" }
        ],
        vegrehajt: allit("koltseg", (e) => e.n)
      },
      { modok: IF_MODOK7, szavak: [...NO, { szo: "cost", sugo: "Vissza a sávszélességből számolt költségre" }], vegrehajt: allit("koltseg", null) },
      {
        modok: IF_MODOK7,
        szavak: [
          ...ELO,
          { szo: "priority", sugo: "Prioritás a DR/BDR-választáshoz" },
          { param: "szam", kulcs: "n", min: 0, max: 255, nev: "<0-255>", sugo: "Prioritás (alapból 1; 0 = soha nem lesz DR/BDR)" }
        ],
        vegrehajt: allit("prioritas", (e) => e.n)
      },
      { modok: IF_MODOK7, szavak: [...NO, { szo: "priority", sugo: "Vissza az alapértékre (1)" }], vegrehajt: allit("prioritas", 1) },
      ...["point-to-point", "broadcast"].map((t) => ({
        modok: IF_MODOK7,
        szavak: [
          ...ELO,
          { szo: "network", sugo: "A hálózattípus kézi megadása" },
          t === "point-to-point" ? { szo: "point-to-point", sugo: "Pont-pont: két router, nincs DR/BDR-választás" } : { szo: "broadcast", sugo: "Többhozzáférésű (pl. Ethernet): DR/BDR-választással" }
        ],
        vegrehajt: allit("halozatTipus", t)
      })),
      { modok: IF_MODOK7, szavak: [...NO, { szo: "network", sugo: "Vissza az interfész alapértelmezett hálózattípusára" }], vegrehajt: allit("halozatTipus", "") },
      {
        modok: IF_MODOK7,
        szavak: [
          ...ELO,
          { szo: "hello-interval", sugo: "Ennyi másodpercenként küld Hellót (a szomszéddal egyeznie kell)" },
          { param: "szam", kulcs: "n", min: 1, max: 65535, nev: "<1-65535>", sugo: "Másodperc (alapból 10)" }
        ],
        vegrehajt: allit("hello", (e) => e.n)
      },
      { modok: IF_MODOK7, szavak: [...NO, { szo: "hello-interval", sugo: "Vissza az alapértékre (10 mp)" }], vegrehajt: allit("hello", null) },
      {
        modok: IF_MODOK7,
        szavak: [
          ...ELO,
          { szo: "dead-interval", sugo: "Ennyi másodperc Hello nélkül = a szomszéd halott (egyeznie kell)" },
          { param: "szam", kulcs: "n", min: 1, max: 65535, nev: "<1-65535>", sugo: "Másodperc (alapból a Hello négyszerese)" }
        ],
        vegrehajt: allit("dead", (e) => e.n)
      },
      { modok: IF_MODOK7, szavak: [...NO, { szo: "dead-interval", sugo: "Vissza az alapértékre (a Hello négyszerese)" }], vegrehajt: allit("dead", null) }
    ];
  }
  var hitelesitesParancsok = [
    ...[["", ""], ["message-digest", "md5"], ["null", "null"]].map(([szo, ertek]) => ({
      modok: IF_MODOK7,
      szavak: [
        IP4,
        OSPF,
        { szo: "authentication", sugo: "Hitelesítés ezen az interfészen" },
        ...szo === "message-digest" ? [{ szo: "message-digest", sugo: "MD5-hitelesítés (a kulcs: ip ospf message-digest-key)" }] : szo === "null" ? [{ szo: "null", sugo: "Nincs hitelesítés (felülírja a terület beállítását)" }] : []
      ],
      vegrehajt(ctx) {
        for (const p of portjai4(ctx)) p.ospf.hitelesites = ertek || "egyszeru";
        valtozott4(ctx, 4);
      }
    })),
    {
      modok: IF_MODOK7,
      szavak: [SZO.no, IP4, OSPF, { szo: "authentication", sugo: "A hitelesítés kikapcsolása" }],
      vegrehajt(ctx) {
        for (const p of portjai4(ctx)) p.ospf.hitelesites = "";
        valtozott4(ctx, 4);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [
        IP4,
        OSPF,
        { szo: "message-digest-key", sugo: "MD5-kulcs (a szomszéddal azonos számmal és jelszóval)" },
        { param: "szam", kulcs: "n", min: 1, max: 255, nev: "<1-255>", sugo: "A kulcs száma" },
        { szo: "md5", sugo: "MD5-algoritmus" },
        { param: "szo", kulcs: "jelszo", nev: "LINE", sugo: "A jelszó (legfeljebb 16 karakter)", maxHossz: 16 }
      ],
      vegrehajt(ctx, { n, jelszo }) {
        for (const p of portjai4(ctx)) {
          if (p.ospf.kulcsok[n] !== void 0 && p.ospf.kulcsok[n] !== jelszo) {
            ctx.kiir(`OSPF: Key ${n} already exists`);
            continue;
          }
          p.ospf.kulcsok[n] = jelszo;
        }
        valtozott4(ctx, 4);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [
        SZO.no,
        IP4,
        OSPF,
        { szo: "message-digest-key", sugo: "Egy MD5-kulcs törlése" },
        { param: "szam", kulcs: "n", min: 1, max: 255, nev: "<1-255>", sugo: "A kulcs száma" }
      ],
      vegrehajt(ctx, { n }) {
        for (const p of portjai4(ctx)) delete p.ospf.kulcsok[n];
        valtozott4(ctx, 4);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [
        IP4,
        OSPF,
        { szo: "authentication-key", sugo: "Egyszerű (titkosítatlan) jelszó" },
        { param: "szo", kulcs: "jelszo", nev: "LINE", sugo: "A jelszó (legfeljebb 8 karakter)", maxHossz: 8 }
      ],
      vegrehajt(ctx, { jelszo }) {
        for (const p of portjai4(ctx)) p.ospf.jelszo = jelszo;
        valtozott4(ctx, 4);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [SZO.no, IP4, OSPF, { szo: "authentication-key", sugo: "Az egyszerű jelszó törlése" }],
      vegrehajt(ctx) {
        for (const p of portjai4(ctx)) p.ospf.jelszo = "";
        valtozott4(ctx, 4);
      }
    }
  ];
  var egyebInterfesz = [
    {
      modok: IF_MODOK7,
      szavak: [
        IP4,
        { szo: "mtu", sugo: "Az IPv4-csomagok legnagyobb mérete ezen az interfészen" },
        { param: "szam", kulcs: "n", min: 68, max: 1500, nev: "<68-1500>", sugo: "Bájt (alapból 1500)" }
      ],
      vegrehajt(ctx, { n }) {
        for (const p of portjai4(ctx)) p.mtu = n === 1500 ? null : n;
        valtozott4(ctx, 4);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [SZO.no, IP4, { szo: "mtu", sugo: "Vissza az alapértékre (1500)" }],
      vegrehajt(ctx) {
        for (const p of portjai4(ctx)) p.mtu = null;
        valtozott4(ctx, 4);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [
        IPV63,
        { szo: "mtu", sugo: "Az IPv6-csomagok legnagyobb mérete ezen az interfészen" },
        { param: "szam", kulcs: "n", min: 1280, max: 1500, nev: "<1280-1500>", sugo: "Bájt (alapból 1500)" }
      ],
      vegrehajt(ctx, { n }) {
        for (const p of portjai4(ctx)) p.mtu6 = n === 1500 ? null : n;
        valtozott4(ctx, 6);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [SZO.no, IPV63, { szo: "mtu", sugo: "Vissza az alapértékre (1500)" }],
      vegrehajt(ctx) {
        for (const p of portjai4(ctx)) p.mtu6 = null;
        valtozott4(ctx, 6);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [
        { szo: "description", sugo: "Szöveges leírás az interfészhez (pl. merre megy)" },
        { param: "sor", kulcs: "szoveg", nev: "LINE", sugo: "A leírás (legfeljebb 200 karakter)" }
      ],
      vegrehajt(ctx, { szoveg }) {
        for (const p of portjai4(ctx)) p.leiras = szoveg.slice(0, 200);
      }
    },
    {
      modok: IF_MODOK7,
      szavak: [SZO.no, { szo: "description", sugo: "A leírás törlése" }],
      vegrehajt(ctx) {
        for (const p of portjai4(ctx)) p.leiras = "";
      }
    }
  ];
  var EXEC6 = ["felhasznalo", "priv"];
  var SHOW6 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  function lista4(modok, szavak, fn) {
    return { modok, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) };
  }
  function showParancsok6(csalad2) {
    const ELO = [
      SHOW6,
      csalad2 === 4 ? { szo: "ip", sugo: "IPv4-információk" } : { szo: "ipv6", sugo: "IPv6-információk" },
      { szo: "ospf", sugo: csalad2 === 4 ? "Az OSPF-folyamat adatai" : "Az OSPFv3-folyamat adatai" }
    ];
    const IFACE = { szo: "interface", sugo: "Az OSPF-interfészek: költség, állapot, időzítők, DR/BDR" };
    return [
      lista4(EXEC6, ELO, (r) => showOspf(r, csalad2)),
      lista4(EXEC6, [...ELO, { szo: "neighbor", sugo: "A szomszédok és a szomszédság állapota" }], (r) => showOspfNeighbor(r, csalad2)),
      lista4(EXEC6, [...ELO, IFACE], (r) => showOspfInterface(r, csalad2)),
      lista4(EXEC6, [...ELO, IFACE, { szo: "brief", sugo: "Rövid táblázat interfészenként" }], (r) => showOspfIntBrief(r, csalad2)),
      lista4(EXEC6, [...ELO, IFACE, { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }], (r, e) => showOspfInterface(r, csalad2, e.interfesz)),
      lista4(EXEC6, [...ELO, { szo: "database", sugo: "A link-state adatbázis (LSDB): az összegyűjtött LSA-k" }], (r) => showOspfDatabase(r, csalad2))
    ];
  }
  function clearParancs(csalad2) {
    return {
      modok: ["priv"],
      szavak: [
        { szo: "clear", sugo: "Törlés (táblák, számlálók)" },
        csalad2 === 4 ? { szo: "ip", sugo: "IPv4" } : { szo: "ipv6", sugo: "IPv6" },
        { szo: "ospf", sugo: csalad2 === 4 ? "OSPF" : "OSPFv3" },
        { szo: "process", sugo: "A folyamat újraindítása (minden szomszédság újraépül)" }
      ],
      vegrehajt(ctx) {
        const r = ctx.eszkoz;
        if (!(csalad2 === 4 ? r.ospf : r.ospf6)) return;
        ctx.kerdez(csalad2 === 4 ? "Reset ALL OSPF processes? [no]: " : "Reset ALL OSPFv3 processes? [no]: ", (valasz) => {
          const v = valasz.trim().toLowerCase();
          if (v === "y" || v === "yes") ospfTorol(r, csalad2);
        });
      }
    };
  }
  var DBG_NEV = {
    ospfHello: "OSPF hello debugging is",
    ospfAdj: "OSPF adjacency debugging is",
    ospf6Hello: "OSPFv3 hello debugging is",
    ospf6Adj: "OSPFv3 adjacency debugging is"
  };
  function debugParancsok() {
    const l = [];
    for (const csalad2 of [4, 6]) {
      for (const [szo, mezo, sugo3] of [["hello", "Hello", "A Hello csomagok (küldés, fogadás, eltérések)"], ["adj", "Adj", "A szomszédság felépülése (DBD, DR/BDR, hitelesítés)"]]) {
        const kulcs5 = `${csalad2 === 4 ? "ospf" : "ospf6"}${mezo}`;
        const elo = [
          csalad2 === 4 ? { szo: "ip", sugo: "IPv4-es hibakeresés" } : { szo: "ipv6", sugo: "IPv6-os hibakeresés" },
          { szo: "ospf", sugo: csalad2 === 4 ? "Az OSPF üzenetei" : "Az OSPFv3 üzenetei" },
          { szo, sugo: sugo3 }
        ];
        const be = (ertek) => (ctx) => {
          ctx.eszkoz.debug[kulcs5] = ertek;
          ctx.kiir(`${DBG_NEV[kulcs5]} ${ertek ? "on" : "off"}`);
        };
        l.push({ modok: ["priv"], szavak: [{ szo: "debug", sugo: "Hibakereső üzenetek bekapcsolása" }, ...elo], vegrehajt: be(true) });
        l.push({ modok: ["priv"], szavak: [{ szo: "undebug", sugo: "Hibakereső üzenetek kikapcsolása" }, ...elo], vegrehajt: be(false) });
      }
    }
    return l;
  }
  function mentes(ctx) {
    ctx.kiir("Building configuration...", "[OK]");
  }
  var execParancsok = [
    ...showParancsok6(4),
    ...showParancsok6(6),
    clearParancs(4),
    clearParancs(6),
    ...debugParancsok(),
    { modok: ["priv"], szavak: [{ szo: "write", sugo: "A konfiguráció mentése" }], vegrehajt: mentes },
    { modok: ["priv"], szavak: [{ szo: "write", sugo: "A konfiguráció mentése" }, { szo: "memory", sugo: "A futó konfiguráció mentése az indulóba (startup-config)" }], vegrehajt: mentes }
  ];
  var ospfParancsok = [
    ...folyamatParancsok,
    ...almodParancsok,
    ...kozosInterfesz(4),
    ...kozosInterfesz(6),
    ...hitelesitesParancsok,
    ...egyebInterfesz,
    ...execParancsok
  ];

  // src/gyartok/ios/parancsok/eigrp.js
  var IF_MODOK8 = ["konfig-if", "konfig-if-tartomany"];
  var MINDKET_MOD2 = ["konfig-eigrp", "konfig-eigrp6"];
  var EXEC7 = ["felhasznalo", "priv"];
  var IPV64 = { szo: "ipv6", sugo: "IPv6-beállítások" };
  var ROUTER3 = { szo: "router", sugo: "Forgalomirányító protokoll indítása / beállítása" };
  var EIGRP = { szo: "eigrp", sugo: "EIGRP (Enhanced Interior Gateway Routing Protocol)" };
  var AS = { param: "szam", kulcs: "as", min: 1, max: 65535, nev: "<1-65535>", sugo: "Az autonóm rendszer (AS) száma – a szomszédokon ugyanennyinek kell lennie" };
  var SHOW7 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  function csaladja2(ctx) {
    return ctx.mod === "konfig-eigrp6" ? 6 : 4;
  }
  function beall2(ctx) {
    return eigrpBeall(ctx.eszkoz, csaladja2(ctx));
  }
  function portjai5(ctx) {
    return ctx.kontextus.portok.map((n) => routerPort(ctx.eszkoz, n)).filter(Boolean);
  }
  function valtozott5(ctx, csalad2) {
    eigrpValtozott(ctx.eszkoz, csalad2 ? { csalad: csalad2 } : {});
    if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: "allapot" });
  }
  function egyFolyamat2(ctx, regi, uj, elo) {
    ctx.kiir(`[Szimulátor] Egy routeren egyszerre csak egy ${elo}-folyamat futhat (most a(z) ${regi}-es AS). Ha másikat szeretnél, előbb töröld: no ${elo === "EIGRP" ? "router eigrp" : "ipv6 router eigrp"} ${regi} (ezt a(z) ${uj} helyett írd be).`);
  }
  var folyamatParancsok2 = [
    {
      modok: ["konfig"],
      szavak: [ROUTER3, EIGRP, AS],
      vegrehajt(ctx, { as }) {
        const r = ctx.eszkoz;
        if (r.eigrp && r.eigrp.as !== as) return egyFolyamat2(ctx, r.eigrp.as, as, "EIGRP");
        if (!r.eigrp) r.eigrp = ujEigrp(as, 4);
        ctx.modValt("konfig-eigrp", { eigrp: as });
        valtozott5(ctx, 4);
        return void 0;
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ROUTER3, { ...EIGRP, sugo: "Az EIGRP-folyamat törlése" }, AS],
      vegrehajt(ctx, { as }) {
        const r = ctx.eszkoz;
        if (!r.eigrp || r.eigrp.as !== as) return;
        r.eigrp = null;
        valtozott5(ctx, 4);
      }
    },
    {
      modok: ["konfig"],
      szavak: [IPV64, ROUTER3, { ...EIGRP, sugo: "EIGRP IPv6-hoz (külön folyamat)" }, AS],
      vegrehajt(ctx, { as }) {
        const r = ctx.eszkoz;
        if (!r.ipv6Routing) {
          ctx.kiir("% IPv6 routing not enabled");
          return void 0;
        }
        if (r.eigrp6 && r.eigrp6.as !== as) return egyFolyamat2(ctx, r.eigrp6.as, as, "EIGRP IPv6");
        if (!r.eigrp6) r.eigrp6 = ujEigrp(as, 6);
        ctx.modValt("konfig-eigrp6", { eigrp6: as });
        valtozott5(ctx, 6);
        return void 0;
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, IPV64, ROUTER3, { ...EIGRP, sugo: "Az IPv6-os EIGRP-folyamat törlése" }, AS],
      vegrehajt(ctx, { as }) {
        const r = ctx.eszkoz;
        if (!r.eigrp6 || r.eigrp6.as !== as) return;
        r.eigrp6 = null;
        for (const p of r.portok) if (p.eigrp6 === as) p.eigrp6 = null;
        valtozott5(ctx, 6);
      }
    }
  ];
  var almodParancsok2 = [
    {
      modok: MINDKET_MOD2,
      szavak: [
        { szo: "eigrp", sugo: "EIGRP-beállítás" },
        { szo: "router-id", sugo: "A router azonosítója (router ID) kézzel" },
        { param: "ipv4", kulcs: "rid", sugo: "Router ID IP-cím alakban, pl. 1.1.1.1" }
      ],
      vegrehajt(ctx, { rid }) {
        const e = beall2(ctx);
        if (rid === "0.0.0.0") {
          ctx.kiir("EIGRP: Invalid router-id");
          return;
        }
        e.routerId = rid;
        valtozott5(ctx, csaladja2(ctx));
      }
    },
    {
      modok: MINDKET_MOD2,
      szavak: [SZO.no, { szo: "eigrp", sugo: "EIGRP-beállítás" }, { szo: "router-id", sugo: "Vissza az automatikus router ID-ra" }],
      vegrehajt(ctx) {
        beall2(ctx).routerId = "";
        valtozott5(ctx, csaladja2(ctx));
      }
    },
    {
      modok: ["konfig-eigrp"],
      szavak: [
        { szo: "network", sugo: "Ezeken az interfészeken fusson az EIGRP (és ezeket hirdesse)" },
        { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím (wildcard maszk nélkül osztályos hálózatként értendő)" }
      ],
      vegrehajt(ctx, { cim: cim2 }) {
        halozatFelvesz(ctx, cim2, null);
      }
    },
    {
      modok: ["konfig-eigrp"],
      szavak: [
        { szo: "network", sugo: "Ezeken az interfészeken fusson az EIGRP (és ezeket hirdesse)" },
        { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím" },
        { param: "ipv4", kulcs: "wc", sugo: "Wildcard maszk (0 = egyeznie kell, 1 = bármi lehet), pl. 0.0.0.3" }
      ],
      vegrehajt(ctx, { cim: cim2, wc }) {
        halozatFelvesz(ctx, cim2, wc);
      }
    },
    {
      modok: ["konfig-eigrp"],
      szavak: [SZO.no, { szo: "network", sugo: "Hálózat törlése az EIGRP-ből" }, { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím" }],
      vegrehajt(ctx, { cim: cim2 }) {
        halozatTorol(ctx, cim2, null);
      }
    },
    {
      modok: ["konfig-eigrp"],
      szavak: [
        SZO.no,
        { szo: "network", sugo: "Hálózat törlése az EIGRP-ből" },
        { param: "ipv4", kulcs: "cim", sugo: "Hálózatcím" },
        { param: "ipv4", kulcs: "wc", sugo: "Wildcard maszk" }
      ],
      vegrehajt(ctx, { cim: cim2, wc }) {
        halozatTorol(ctx, cim2, wc);
      }
    },
    {
      modok: MINDKET_MOD2,
      szavak: [
        { szo: "passive-interface", sugo: "Ezen az interfészen nincs Hello (a hálózatát továbbra is hirdeti)" },
        { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }
      ],
      vegrehajt(ctx, { interfesz }) {
        const e = beall2(ctx);
        if (!routerPort(ctx.eszkoz, interfesz)) return;
        if (e.passzivAlap) e.nemPassziv = e.nemPassziv.filter((x) => x !== interfesz);
        else if (!e.passziv.includes(interfesz)) e.passziv.push(interfesz);
        valtozott5(ctx, csaladja2(ctx));
      }
    },
    {
      modok: MINDKET_MOD2,
      szavak: [
        SZO.no,
        { szo: "passive-interface", sugo: "Az interfész ismét küld Hellót" },
        { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }
      ],
      vegrehajt(ctx, { interfesz }) {
        const e = beall2(ctx);
        if (e.passzivAlap) {
          if (!e.nemPassziv.includes(interfesz)) e.nemPassziv.push(interfesz);
        } else {
          e.passziv = e.passziv.filter((x) => x !== interfesz);
        }
        valtozott5(ctx, csaladja2(ctx));
      }
    },
    {
      modok: MINDKET_MOD2,
      szavak: [
        { szo: "passive-interface", sugo: "Ezen az interfészen nincs Hello" },
        { szo: "default", sugo: "Minden interfész passzív (a kivételeket „no passive-interface …” jelöli)" }
      ],
      vegrehajt(ctx) {
        Object.assign(beall2(ctx), { passzivAlap: true, passziv: [], nemPassziv: [] });
        valtozott5(ctx, csaladja2(ctx));
      }
    },
    {
      modok: MINDKET_MOD2,
      szavak: [
        SZO.no,
        { szo: "passive-interface", sugo: "Az interfészek ismét küldenek Hellót" },
        { szo: "default", sugo: "Alapból egyik interfész se legyen passzív" }
      ],
      vegrehajt(ctx) {
        Object.assign(beall2(ctx), { passzivAlap: false, passziv: [], nemPassziv: [] });
        valtozott5(ctx, csaladja2(ctx));
      }
    },
    {
      modok: ["konfig-eigrp"],
      szavak: [{ szo: "auto-summary", sugo: "Automatikus összevonás az osztályhatáron" }],
      vegrehajt(ctx) {
        ctx.eszkoz.eigrp.autoSummary = true;
        valtozott5(ctx, 4);
      }
    },
    {
      modok: ["konfig-eigrp"],
      szavak: [SZO.no, { szo: "auto-summary", sugo: "Az automatikus összevonás kikapcsolása: az alhálózatok maszkkal mennek ki" }],
      vegrehajt(ctx) {
        ctx.eszkoz.eigrp.autoSummary = false;
        valtozott5(ctx, 4);
      }
    },
    ...[true, false].map((le) => ({
      modok: MINDKET_MOD2,
      szavak: [...le ? [] : [SZO.no], { szo: "shutdown", sugo: le ? "A folyamat leállítása (minden szomszédság megszakad)" : "A folyamat elindítása" }],
      vegrehajt(ctx) {
        beall2(ctx).leallitva = le;
        valtozott5(ctx, csaladja2(ctx));
      }
    }))
  ];
  function halozatFelvesz(ctx, cim2, wc) {
    const e = ctx.eszkoz.eigrp;
    if (wc && !ervenyesMaszk(ipSzoveg(~ipSzam(wc) >>> 0))) {
      ctx.kiir("%Invalid wildcard mask");
      return;
    }
    const szoveg = wc ? ipSzoveg((ipSzam(cim2) & ~ipSzam(wc)) >>> 0) : ipSzoveg(osztalyos(ipSzam(cim2)).halozat);
    if (!e.halozatok.some((n) => n.cim === szoveg && (n.wildcard || null) === (wc || null))) {
      e.halozatok.push({ cim: szoveg, wildcard: wc || null });
      e.halozatok.sort((a, b) => ipSzam(a.cim) - ipSzam(b.cim));
    }
    valtozott5(ctx, 4);
  }
  function halozatTorol(ctx, cim2, wc) {
    const e = ctx.eszkoz.eigrp;
    const szoveg = wc ? ipSzoveg((ipSzam(cim2) & ~ipSzam(wc)) >>> 0) : ipSzoveg(osztalyos(ipSzam(cim2)).halozat);
    const elotte = e.halozatok.length;
    e.halozatok = e.halozatok.filter((n) => !(n.cim === szoveg && (n.wildcard || null) === (wc || null)));
    if (e.halozatok.length === elotte) ctx.kiir(`% Network ${szoveg} not found`);
    valtozott5(ctx, 4);
  }
  var interfeszParancsok2 = [
    {
      modok: IF_MODOK8,
      szavak: [IPV64, { ...EIGRP, sugo: "EIGRP IPv6-on ezen az interfészen" }, AS],
      vegrehajt(ctx, { as }) {
        const r = ctx.eszkoz;
        if (!r.ipv6Routing) {
          ctx.kiir("% IPv6 routing not enabled");
          return;
        }
        if (!r.eigrp6) r.eigrp6 = ujEigrp(as, 6);
        else if (r.eigrp6.as !== as) {
          egyFolyamat2(ctx, r.eigrp6.as, as, "EIGRP IPv6");
          return;
        }
        for (const p of portjai5(ctx)) p.eigrp6 = as;
        valtozott5(ctx, 6);
      }
    },
    {
      modok: IF_MODOK8,
      szavak: [SZO.no, IPV64, { ...EIGRP, sugo: "Az EIGRP kikapcsolása ezen az interfészen" }, AS],
      vegrehajt(ctx, { as }) {
        for (const p of portjai5(ctx)) if (p.eigrp6 === as) p.eigrp6 = null;
        valtozott5(ctx, 6);
      }
    },
    {
      modok: IF_MODOK8,
      szavak: [
        { szo: "delay", sugo: "Az interfész késleltetése (az EIGRP metrikájába számít bele)" },
        { param: "szam", kulcs: "n", min: 1, max: 16777215, nev: "<1-16777215>", sugo: "Tízmikroszekundumban (pl. 2000 = 20 000 µs)" }
      ],
      vegrehajt(ctx, { n }) {
        for (const p of portjai5(ctx)) p.keses = n * 10;
        valtozott5(ctx);
      }
    },
    {
      modok: IF_MODOK8,
      szavak: [SZO.no, { szo: "delay", sugo: "Vissza az interfész gyári késleltetésére" }],
      vegrehajt(ctx) {
        for (const p of portjai5(ctx)) delete p.keses;
        valtozott5(ctx);
      }
    }
  ];
  function lista5(modok, szavak, fn) {
    return { modok, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) };
  }
  function showParancsok7(csalad2) {
    const ELO = [
      SHOW7,
      csalad2 === 4 ? { szo: "ip", sugo: "IPv4-információk" } : { szo: "ipv6", sugo: "IPv6-információk" },
      { szo: "eigrp", sugo: csalad2 === 4 ? "Az EIGRP-folyamat adatai" : "Az EIGRP IPv6-folyamatának adatai" }
    ];
    const TOPOLOGY = { szo: "topology", sugo: "A topológiatábla: minden ismert út, a successorokkal és FD/AD-vel" };
    const l = [
      lista5(EXEC7, [...ELO, { szo: "neighbors", sugo: "A szomszédok (cím, interfész, Hold, uptime)" }], (r) => showEigrpNeighbors(r, csalad2)),
      lista5(EXEC7, [...ELO, TOPOLOGY], (r) => showEigrpTopology(r, csalad2)),
      lista5(EXEC7, [...ELO, TOPOLOGY, { szo: "all-links", sugo: "Minden ismert út (a feltételt nem teljesítők is)" }], (r) => showEigrpTopology(r, csalad2)),
      lista5(EXEC7, [...ELO, { szo: "interfaces", sugo: "Az EIGRP-ben részt vevő interfészek (a passzívak nélkül)" }], (r) => showEigrpInterfaces(r, csalad2))
    ];
    if (csalad2 === 4) {
      l.push(lista5(
        EXEC7,
        [
          ...ELO,
          TOPOLOGY,
          { param: "ipv4", kulcs: "halozat", sugo: "A célhálózat címe" },
          { param: "ipv4", kulcs: "maszk", sugo: "A célhálózat alhálózati maszkja" }
        ],
        (r, e) => showEigrpTopologyHalozat(r, 4, `${e.halozat}/${prefixHossz(e.maszk)}`)
      ));
    } else {
      l.push(lista5(
        EXEC7,
        [...ELO, TOPOLOGY, { param: "ipv6-prefix", kulcs: "pr", sugo: "A célhálózat (előtag/hossz)" }],
        (r, e) => showEigrpTopologyHalozat(r, 6, `${ipv6Szoveg(ipv6Halozat(ipv6Elemez(e.pr.cim), e.pr.hossz))}/${e.pr.hossz}`)
      ));
    }
    return l;
  }
  function clearParancs2(csalad2) {
    return {
      modok: ["priv"],
      szavak: [
        { szo: "clear", sugo: "Törlés (táblák, számlálók)" },
        csalad2 === 4 ? { szo: "ip", sugo: "IPv4" } : { szo: "ipv6", sugo: "IPv6" },
        { szo: "eigrp", sugo: "EIGRP" },
        { szo: "neighbors", sugo: "Minden szomszédság újraépítése" }
      ],
      vegrehajt(ctx) {
        eigrpTorol(ctx.eszkoz, csalad2);
      }
    };
  }
  var DBG = [
    ["packets", "eigrpCsomag", "A Hello, Update, Query és Reply csomagok", "EIGRP Packet debugging"],
    ["neighbors", "eigrpSzomszed", "A szomszédságok épülése és megszakadása", "EIGRP Neighbor debugging"]
  ];
  function debugParancsok2() {
    const l = [];
    for (const [szo, mezo, sugo3, nev] of DBG) {
      const elo = [{ szo: "eigrp", sugo: "Az EIGRP üzenetei" }, { szo, sugo: sugo3 }];
      const be = (ertek) => (ctx) => {
        ctx.eszkoz.debug[mezo] = ertek;
        ctx.kiir(`${nev} is ${ertek ? "on" : "off"}`);
      };
      l.push({ modok: ["priv"], szavak: [{ szo: "debug", sugo: "Hibakereső üzenetek bekapcsolása" }, ...elo], vegrehajt: be(true) });
      l.push({ modok: ["priv"], szavak: [{ szo: "undebug", sugo: "Hibakereső üzenetek kikapcsolása" }, ...elo], vegrehajt: be(false) });
      l.push({ modok: ["priv"], szavak: [SZO.no, { szo: "debug", sugo: "Hibakereső üzenetek kikapcsolása" }, ...elo], vegrehajt: be(false) });
    }
    for (const csalad2 of [4, 6]) {
      const elo = [
        csalad2 === 4 ? { szo: "ip", sugo: "IPv4-es hibakeresés" } : { szo: "ipv6", sugo: "IPv6-os hibakeresés" },
        { szo: "eigrp", sugo: "A DUAL algoritmus útvonal-döntései" }
      ];
      const be = (ertek) => (ctx) => {
        ctx.eszkoz.debug.eigrp = ertek;
        ctx.kiir(`EIGRP Route Event debugging is ${ertek ? "on" : "off"}`);
      };
      l.push({ modok: ["priv"], szavak: [{ szo: "debug", sugo: "Hibakereső üzenetek bekapcsolása" }, ...elo], vegrehajt: be(true) });
      l.push({ modok: ["priv"], szavak: [{ szo: "undebug", sugo: "Hibakereső üzenetek kikapcsolása" }, ...elo], vegrehajt: be(false) });
    }
    return l;
  }
  var eigrpParancsok = [
    ...folyamatParancsok2,
    ...almodParancsok2,
    ...interfeszParancsok2,
    ...showParancsok7(4),
    ...showParancsok7(6),
    clearParancs2(4),
    clearParancs2(6),
    ...debugParancsok2()
  ];

  // src/gyartok/ios/parancsok/bgp.js
  var EXEC8 = ["felhasznalo", "priv"];
  var BGP_MOD = ["konfig-bgp"];
  var ROUTER4 = { szo: "router", sugo: "Forgalomirányító protokoll indítása / beállítása" };
  var BGP = { szo: "bgp", sugo: "BGP (Border Gateway Protocol) – útválasztás autonóm rendszerek között" };
  var AS2 = { param: "szam", kulcs: "as", min: 1, max: 4294967295, nev: "<1-4294967295>", sugo: "Az autonóm rendszer (AS) száma" };
  var NEIGHBOR = { szo: "neighbor", sugo: "Egy BGP-szomszéd (peer) beállítása" };
  var CIM = { param: "ipv4", kulcs: "cim", sugo: "A szomszéd IP-címe" };
  var NETWORK = { szo: "network", sugo: "Saját hálózat hirdetése BGP-ben (csak ha pontosan így van a routing táblában)" };
  var SHOW8 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  var IP5 = { szo: "ip", sugo: "IPv4-információk" };
  function valtozott6(ctx) {
    bgpValtozott(ctx.eszkoz);
    if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: "allapot" });
  }
  function szomszed(ctx, cim2) {
    return ctx.eszkoz.bgp.szomszedok.find((n) => n.cim === cim2);
  }
  function nincsMeg(ctx) {
    ctx.kiir("% Specify remote-as or peer-group commands first");
  }
  var UPDATE_SOURCE = { szo: "update-source", sugo: "A BGP-kapcsolat forrásinterfésze (iBGP-nél jellemzően a loopback)" };
  var NHS = { szo: "next-hop-self", sugo: "NEXT_HOP-ként a saját címünket hirdetjük ennek a szomszédnak" };
  var ROUTE_MAP = { szo: "route-map", sugo: "Szűrő / módosító szabályrendszer" };
  var RM_NEV = { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A route-map neve" };
  function beallit(ctx, cim2, fn) {
    const n = szomszed(ctx, cim2);
    if (!n) return nincsMeg(ctx);
    fn(n);
    valtozott6(ctx);
    return void 0;
  }
  function routeMapNyit(ctx, nev, muvelet = "permit", sorszam = 10) {
    const r = ctx.eszkoz;
    if (!r.routeMaps) r.routeMaps = {};
    const lista7 = r.routeMaps[nev] || (r.routeMaps[nev] = []);
    let b = lista7.find((x) => x.sorszam === sorszam);
    if (!b) {
      lista7.push(b = { sorszam, muvelet, localPref: null, med: null, prepend: [], prefixListak: [], asPathok: [] });
      lista7.sort((x, y) => x.sorszam - y.sorszam);
    }
    b.muvelet = muvelet;
    ctx.modValt("konfig-routemap", { routeMap: nev, sorszam });
    valtozott6(ctx);
  }
  var SORSZAM = { param: "szam", kulcs: "sorszam", min: 0, max: 65535, nev: "<0-65535>", sugo: "A bejegyzés sorszáma" };
  var PERMIT2 = { szo: "permit", sugo: "Az illeszkedő utakat elfogadja (és módosítja)" };
  var DENY2 = { szo: "deny", sugo: "Az illeszkedő utakat eldobja" };
  var SET = { szo: "set", sugo: "Az út tulajdonságának módosítása" };
  var LOCPREF = { szo: "local-preference", sugo: "LOCAL_PREF: a nagyobb nyer (alapból 100)" };
  var SHOW_ = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  function aktualis(ctx) {
    const { routeMap, sorszam } = ctx.kontextus;
    return ((ctx.eszkoz.routeMaps || {})[routeMap] || []).find((x) => x.sorszam === sorszam);
  }
  function bejegyzes3(ctx, fn) {
    const b = aktualis(ctx);
    if (b) fn(b);
    valtozott6(ctx);
  }
  var MATCH = { szo: "match", sugo: "Feltétel: melyik utakra érvényes a bejegyzés" };
  var MATCH_IP = [MATCH, { szo: "ip", sugo: "IPv4" }, { szo: "address", sugo: "A hirdetett hálózat" }, { szo: "prefix-list", sugo: "Prefix-lista alapján" }];
  var MATCH_AS = [MATCH, { szo: "as-path", sugo: "AS_PATH-lista alapján" }];
  var MED = { szo: "metric", sugo: "MED: a szomszéd AS-nek adott javaslat (a kisebb nyer)" };
  var PREPEND = [SET, { szo: "as-path", sugo: "Az AS_PATH módosítása" }, { szo: "prepend", sugo: "AS-számok hozzáfűzése az út elejére" }];
  var sorParam = (sugo3, nev) => ({ param: "sor", kulcs: "sor", nev, sugo: sugo3 });
  var szavakra2 = (sor2) => sor2.trim().split(/\s+/);
  var HIBAS = "% Invalid input detected.";
  var szuroParancsok = [
    {
      modok: ["konfig-routemap"],
      szavak: [...MATCH_IP, sorParam("A prefix-listák neve(i)", "WORD")],
      vegrehajt: (ctx, { sor: sor2 }) => bejegyzes3(ctx, (b) => {
        b.prefixListak = [.../* @__PURE__ */ new Set([...b.prefixListak, ...szavakra2(sor2)])];
      })
    },
    { modok: ["konfig-routemap"], szavak: [SZO.no, ...MATCH_IP], vegrehajt: (ctx) => bejegyzes3(ctx, (b) => {
      b.prefixListak = [];
    }) },
    {
      modok: ["konfig-routemap"],
      szavak: [...MATCH_AS, sorParam("Az as-path access-list száma(i)", "<1-500>")],
      vegrehajt(ctx, { sor: sor2 }) {
        const szamok = szavakra2(sor2).map(Number);
        if (!szamok.every((n) => Number.isInteger(n) && n >= 1 && n <= 500)) return ctx.kiir(HIBAS);
        return bejegyzes3(ctx, (b) => {
          b.asPathok = [.../* @__PURE__ */ new Set([...b.asPathok, ...szamok])];
        });
      }
    },
    { modok: ["konfig-routemap"], szavak: [SZO.no, ...MATCH_AS], vegrehajt: (ctx) => bejegyzes3(ctx, (b) => {
      b.asPathok = [];
    }) },
    {
      modok: ["konfig-routemap"],
      szavak: [SET, MED, { param: "szam", kulcs: "ertek", min: 0, max: 4294967295, nev: "<0-4294967295>", sugo: "A MED értéke" }],
      vegrehajt: (ctx, { ertek }) => bejegyzes3(ctx, (b) => {
        b.med = ertek;
      })
    },
    { modok: ["konfig-routemap"], szavak: [SZO.no, SET, MED], vegrehajt: (ctx) => bejegyzes3(ctx, (b) => {
      b.med = null;
    }) },
    {
      modok: ["konfig-routemap"],
      szavak: [...PREPEND, sorParam("AS-számok, pl. 65000 65000", "<1-4294967295>")],
      vegrehajt(ctx, { sor: sor2 }) {
        const szamok = szavakra2(sor2).map(Number);
        if (!szamok.every((n) => Number.isInteger(n) && n >= 1 && n <= 4294967295)) return ctx.kiir(HIBAS);
        return bejegyzes3(ctx, (b) => {
          b.prepend = szamok;
        });
      }
    },
    { modok: ["konfig-routemap"], szavak: [SZO.no, ...PREPEND], vegrehajt: (ctx) => bejegyzes3(ctx, (b) => {
      b.prepend = [];
    }) },
    {
      modok: ["konfig"],
      szavak: [
        { szo: "ip", sugo: "IPv4" },
        { szo: "prefix-list", sugo: "Hálózatok listája szűréshez" },
        { param: "szo", kulcs: "nev", nev: "WORD", sugo: "A lista neve" },
        sorParam("[seq <n>] permit|deny <cím/hossz> [ge <n>] [le <n>]", "LINE")
      ],
      vegrehajt(ctx, { nev, sor: sor2 }) {
        const m = /^(?:seq\s+(\d+)\s+)?(permit|deny)\s+(\S+)(?:\s+ge\s+(\d+))?(?:\s+le\s+(\d+))?$/.exec(sor2.trim());
        const p = m && prefixBont(m[3]);
        if (!p) return ctx.kiir(HIBAS);
        const ge = m[4] === void 0 ? null : Number(m[4]);
        const le = m[5] === void 0 ? null : Number(m[5]);
        if (ge !== null && (ge <= p.hossz || ge > 32) || le !== null && (le <= p.hossz || le > 32 || ge !== null && le < ge)) {
          return ctx.kiir(`% Invalid prefix range for ${m[3]}, make sure: len < ge-value <= le-value`);
        }
        const r = ctx.eszkoz;
        if (!r.prefixListak) r.prefixListak = {};
        const lista7 = r.prefixListak[nev] || (r.prefixListak[nev] = []);
        const sorszam = m[1] ? Number(m[1]) : lista7.length ? lista7[lista7.length - 1].sorszam + 5 : 5;
        const uj = { sorszam, muvelet: m[2], halozat: p.halozat, hossz: p.hossz, ge, le };
        r.prefixListak[nev] = [...lista7.filter((x) => x.sorszam !== sorszam), uj].sort((x, y) => x.sorszam - y.sorszam);
        return valtozott6(ctx);
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, { szo: "ip", sugo: "IPv4" }, { szo: "prefix-list", sugo: "A lista törlése" }, sorParam("A lista neve [seq <n>]", "WORD")],
      vegrehajt(ctx, { sor: sor2 }) {
        var _a;
        const [nev, ...tobbi] = szavakra2(sor2);
        const listak = ctx.eszkoz.prefixListak || {};
        const m = /^seq (\d+)/.exec(tobbi.join(" "));
        if (m && listak[nev]) listak[nev] = listak[nev].filter((x) => x.sorszam !== Number(m[1]));
        if (!m || !((_a = listak[nev]) == null ? void 0 : _a.length)) delete listak[nev];
        valtozott6(ctx);
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        { szo: "ip", sugo: "IPv4" },
        { szo: "as-path", sugo: "AS_PATH-szűrő" },
        { szo: "access-list", sugo: "AS_PATH-lista" },
        { param: "szam", kulcs: "szam", min: 1, max: 500, nev: "<1-500>", sugo: "A lista száma" },
        sorParam("permit|deny <reguláris kifejezés>", "LINE")
      ],
      vegrehajt(ctx, { szam, sor: sor2 }) {
        const m = /^(permit|deny)\s+(\S+)$/.exec(sor2.trim());
        if (!m || !ciscoRegex(m[2])) return ctx.kiir(HIBAS);
        const r = ctx.eszkoz;
        if (!r.asPathListak) r.asPathListak = {};
        const lista7 = r.asPathListak[szam] || (r.asPathListak[szam] = []);
        if (!lista7.some((x) => x.muvelet === m[1] && x.minta === m[2])) lista7.push({ muvelet: m[1], minta: m[2] });
        return valtozott6(ctx);
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        SZO.no,
        { szo: "ip", sugo: "IPv4" },
        { szo: "as-path", sugo: "AS_PATH-szűrő" },
        { szo: "access-list", sugo: "A lista törlése" },
        { param: "szam", kulcs: "szam", min: 1, max: 500, nev: "<1-500>", sugo: "A lista száma" }
      ],
      vegrehajt(ctx, { szam }) {
        if (ctx.eszkoz.asPathListak) delete ctx.eszkoz.asPathListak[szam];
        valtozott6(ctx);
      }
    },
    {
      modok: EXEC8,
      szavak: [SHOW_, { szo: "ip", sugo: "IPv4-információk" }, { szo: "prefix-list", sugo: "A prefix-listák" }],
      lapozhato: true,
      vegrehajt: (ctx) => ctx.kiir(...showPrefixList(ctx.eszkoz))
    },
    {
      modok: EXEC8,
      szavak: [SHOW_, { szo: "ip", sugo: "IPv4-információk" }, { szo: "as-path-access-list", sugo: "Az AS_PATH-listák" }],
      lapozhato: true,
      vegrehajt: (ctx) => ctx.kiir(...showAsPathListak(ctx.eszkoz))
    }
  ];
  var routeMapParancsok = [
    { modok: ["konfig"], szavak: [ROUTE_MAP, RM_NEV], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev) },
    { modok: ["konfig"], szavak: [ROUTE_MAP, RM_NEV, PERMIT2], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, "permit") },
    { modok: ["konfig"], szavak: [ROUTE_MAP, RM_NEV, DENY2], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, "deny") },
    { modok: ["konfig"], szavak: [ROUTE_MAP, RM_NEV, PERMIT2, SORSZAM], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, "permit", e.sorszam) },
    { modok: ["konfig"], szavak: [ROUTE_MAP, RM_NEV, DENY2, SORSZAM], vegrehajt: (ctx, e) => routeMapNyit(ctx, e.nev, "deny", e.sorszam) },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ROUTE_MAP, RM_NEV],
      vegrehajt(ctx, { nev }) {
        if (ctx.eszkoz.routeMaps) delete ctx.eszkoz.routeMaps[nev];
        valtozott6(ctx);
      }
    },
    {
      modok: ["konfig-routemap"],
      szavak: [SET, LOCPREF, { param: "szam", kulcs: "ertek", min: 0, max: 4294967295, nev: "<0-4294967295>", sugo: "A LOCAL_PREF értéke" }],
      vegrehajt(ctx, { ertek }) {
        const b = aktualis(ctx);
        if (b) b.localPref = ertek;
        valtozott6(ctx);
      }
    },
    {
      modok: ["konfig-routemap"],
      szavak: [SZO.no, SET, LOCPREF],
      vegrehajt(ctx) {
        const b = aktualis(ctx);
        if (b) b.localPref = null;
        valtozott6(ctx);
      }
    },
    {
      modok: EXEC8,
      szavak: [{ szo: "show", sugo: "Információk megjelenítése az eszközről" }, { ...ROUTE_MAP, sugo: "A route-mapek" }],
      lapozhato: true,
      vegrehajt: (ctx) => ctx.kiir(...showRouteMap(ctx.eszkoz))
    }
  ];
  var folyamatParancsok3 = [
    {
      modok: ["konfig"],
      szavak: [ROUTER4, BGP, AS2],
      vegrehajt(ctx, { as }) {
        const r = ctx.eszkoz;
        if (r.bgp && r.bgp.as !== as) {
          ctx.kiir(`BGP is already running; AS is ${r.bgp.as}`);
          return void 0;
        }
        if (!r.bgp) r.bgp = ujBgp(as);
        ctx.modValt("konfig-bgp", { bgp: as });
        valtozott6(ctx);
        return void 0;
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ROUTER4, { ...BGP, sugo: "A BGP-folyamat törlése (minden szomszédság bomlik)" }, AS2],
      vegrehajt(ctx, { as }) {
        const r = ctx.eszkoz;
        if (!r.bgp || r.bgp.as !== as) return;
        r.bgp = null;
        valtozott6(ctx);
      }
    }
  ];
  function halozatBol(cim2, maszk) {
    const n = ipSzam(cim2);
    const hossz = maszk ? prefixHossz(maszk) : osztalyos(n).hossz;
    return { cim: ipSzoveg(halozatSzam(n, hossz)), hossz };
  }
  var almodParancsok3 = [
    {
      modok: BGP_MOD,
      szavak: [
        { szo: "bgp", sugo: "BGP-beállítás" },
        { szo: "router-id", sugo: "A router azonosítója (router ID) kézzel" },
        { param: "ipv4", kulcs: "rid", sugo: "Router ID IP-cím alakban, pl. 1.1.1.1" }
      ],
      vegrehajt(ctx, { rid }) {
        if (rid === "0.0.0.0") {
          ctx.kiir("% Invalid router-id");
          return;
        }
        ctx.eszkoz.bgp.routerId = rid;
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, { szo: "bgp", sugo: "BGP-beállítás" }, { szo: "router-id", sugo: "Vissza az automatikus router ID-ra" }],
      vegrehajt(ctx) {
        ctx.eszkoz.bgp.routerId = "";
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [{ szo: "bgp", sugo: "BGP-beállítás" }, { szo: "log-neighbor-changes", sugo: "Naplóüzenet a szomszédság felépülésekor és bomlásakor (gyárilag be)" }],
      vegrehajt(ctx) {
        ctx.eszkoz.bgp.naplo = true;
      }
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, { szo: "bgp", sugo: "BGP-beállítás" }, { szo: "log-neighbor-changes", sugo: "Ne legyen naplóüzenet a szomszédságváltozásról" }],
      vegrehajt(ctx) {
        ctx.eszkoz.bgp.naplo = false;
      }
    },
    {
      modok: BGP_MOD,
      szavak: [
        NEIGHBOR,
        CIM,
        { szo: "remote-as", sugo: "A szomszéd autonóm rendszere (ezzel jön létre a szomszéd)" },
        { ...AS2, sugo: "A szomszéd AS-száma (ha ugyanaz, mint a miénk: iBGP, ha más: eBGP)" }
      ],
      vegrehajt(ctx, { cim: cim2, as }) {
        if (ctx.eszkoz.portok.some((p) => p.ip === cim2)) {
          ctx.kiir("% Cannot configure the local system as neighbor");
          return;
        }
        const n = szomszed(ctx, cim2);
        if (n) n.remoteAs = as;
        else ctx.eszkoz.bgp.szomszedok.push({ cim: cim2, remoteAs: as, leallitva: false, leiras: "" });
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [NEIGHBOR, CIM, { szo: "shutdown", sugo: "A szomszédság lekapcsolása (a beállítás megmarad)" }],
      vegrehajt(ctx, { cim: cim2 }) {
        const n = szomszed(ctx, cim2);
        if (!n) return nincsMeg(ctx);
        n.leallitva = true;
        valtozott6(ctx);
        return void 0;
      }
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, CIM, { szo: "shutdown", sugo: "A szomszédság visszakapcsolása" }],
      vegrehajt(ctx, { cim: cim2 }) {
        const n = szomszed(ctx, cim2);
        if (!n) return nincsMeg(ctx);
        n.leallitva = false;
        valtozott6(ctx);
        return void 0;
      }
    },
    {
      modok: BGP_MOD,
      szavak: [
        NEIGHBOR,
        CIM,
        { szo: "description", sugo: "Szöveges leírás a szomszédhoz" },
        { param: "sor", kulcs: "szoveg", nev: "LINE", sugo: "A leírás (legfeljebb 80 karakter)" }
      ],
      vegrehajt(ctx, { cim: cim2, szoveg }) {
        const n = szomszed(ctx, cim2);
        if (!n) return nincsMeg(ctx);
        n.leiras = szoveg.slice(0, 80);
        return void 0;
      }
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, CIM, { szo: "description", sugo: "A leírás törlése" }],
      vegrehajt(ctx, { cim: cim2 }) {
        const n = szomszed(ctx, cim2);
        if (n) n.leiras = "";
      }
    },
    {
      modok: BGP_MOD,
      szavak: [NEIGHBOR, CIM, UPDATE_SOURCE, { param: "interfesz", kulcs: "interfesz", sugo: "Melyik interfész címéről beszéljen (pl. loopback0)" }],
      vegrehajt: (ctx, { cim: cim2, interfesz }) => beallit(ctx, cim2, (n) => {
        n.updateSource = interfesz;
      })
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, CIM, UPDATE_SOURCE],
      vegrehajt: (ctx, { cim: cim2 }) => beallit(ctx, cim2, (n) => {
        n.updateSource = "";
      })
    },
    {
      modok: BGP_MOD,
      szavak: [NEIGHBOR, CIM, NHS],
      vegrehajt: (ctx, { cim: cim2 }) => beallit(ctx, cim2, (n) => {
        n.nextHopSelf = true;
      })
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, CIM, NHS],
      vegrehajt: (ctx, { cim: cim2 }) => beallit(ctx, cim2, (n) => {
        n.nextHopSelf = false;
      })
    },
    {
      modok: BGP_MOD,
      szavak: [NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: "in", sugo: "A szomszédtól bejövő utakra" }],
      vegrehajt: (ctx, { cim: cim2, nev }) => beallit(ctx, cim2, (n) => {
        n.routeMapBe = nev;
      })
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: "in", sugo: "A bejövő irány" }],
      vegrehajt: (ctx, { cim: cim2 }) => beallit(ctx, cim2, (n) => {
        n.routeMapBe = "";
      })
    },
    {
      modok: BGP_MOD,
      szavak: [NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: "out", sugo: "A szomszédnak küldött utakra" }],
      vegrehajt: (ctx, { cim: cim2, nev }) => beallit(ctx, cim2, (n) => {
        n.routeMapKi = nev;
      })
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, CIM, ROUTE_MAP, RM_NEV, { szo: "out", sugo: "A kimenő irány" }],
      vegrehajt: (ctx, { cim: cim2 }) => beallit(ctx, cim2, (n) => {
        n.routeMapKi = "";
      })
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, { ...CIM, sugo: "A törlendő szomszéd címe (minden beállításával együtt)" }],
      vegrehajt(ctx, { cim: cim2 }) {
        const b = ctx.eszkoz.bgp;
        b.szomszedok = b.szomszedok.filter((n) => n.cim !== cim2);
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NEIGHBOR, CIM, { szo: "remote-as", sugo: "A szomszéd törlése" }, AS2],
      vegrehajt(ctx, { cim: cim2 }) {
        const b = ctx.eszkoz.bgp;
        b.szomszedok = b.szomszedok.filter((n) => n.cim !== cim2);
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [NETWORK, { param: "ipv4", kulcs: "cim", sugo: "A hálózat címe (maszk nélkül az osztályos maszkkal)" }],
      vegrehajt(ctx, { cim: cim2 }) {
        const n = halozatBol(cim2, null);
        const b = ctx.eszkoz.bgp;
        if (!b.halozatok.some((x) => x.cim === n.cim && x.hossz === n.hossz)) b.halozatok.push(n);
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [
        NETWORK,
        { param: "ipv4", kulcs: "cim", sugo: "A hálózat címe" },
        { szo: "mask", sugo: "A hálózat maszkja – ennek is pontosan egyeznie kell a routing táblával" },
        { param: "ipv4", kulcs: "maszk", sugo: "Alhálózati maszk, pl. 255.255.255.0" }
      ],
      vegrehajt(ctx, { cim: cim2, maszk }) {
        if (!ervenyesMaszk(maszk)) {
          ctx.kiir("% Invalid mask");
          return;
        }
        const n = halozatBol(cim2, maszk);
        const b = ctx.eszkoz.bgp;
        if (!b.halozatok.some((x) => x.cim === n.cim && x.hossz === n.hossz)) b.halozatok.push(n);
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [SZO.no, NETWORK, { param: "ipv4", kulcs: "cim", sugo: "A hálózat címe" }],
      vegrehajt(ctx, { cim: cim2 }) {
        const n = halozatBol(cim2, null);
        const b = ctx.eszkoz.bgp;
        b.halozatok = b.halozatok.filter((x) => !(x.cim === n.cim && x.hossz === n.hossz));
        valtozott6(ctx);
      }
    },
    {
      modok: BGP_MOD,
      szavak: [
        SZO.no,
        NETWORK,
        { param: "ipv4", kulcs: "cim", sugo: "A hálózat címe" },
        { szo: "mask", sugo: "A hálózat maszkja" },
        { param: "ipv4", kulcs: "maszk", sugo: "Alhálózati maszk" }
      ],
      vegrehajt(ctx, { cim: cim2, maszk }) {
        const n = halozatBol(cim2, ervenyesMaszk(maszk) ? maszk : null);
        const b = ctx.eszkoz.bgp;
        b.halozatok = b.halozatok.filter((x) => !(x.cim === n.cim && x.hossz === n.hossz));
        valtozott6(ctx);
      }
    }
  ];
  function lista6(modok, szavak, fn) {
    return { modok, szavak, lapozhato: true, vegrehajt: (ctx, e) => ctx.kiir(...fn(ctx.eszkoz, e)) };
  }
  var BGP_SHOW = { szo: "bgp", sugo: "A BGP-tábla és a BGP-szomszédok" };
  var NEIGHBORS = { szo: "neighbors", sugo: "A szomszédok részletes adatai" };
  var showParancsok8 = [
    lista6(EXEC8, [SHOW8, IP5, BGP_SHOW], (r) => showIpBgp(r)),
    lista6(EXEC8, [SHOW8, IP5, BGP_SHOW, { param: "ipv4", kulcs: "cim", sugo: "Egy hálózat minden útja részletesen" }], (r, e) => showIpBgpHalozat(r, e.cim, null)),
    lista6(
      EXEC8,
      [SHOW8, IP5, BGP_SHOW, { param: "ipv4", kulcs: "cim", sugo: "A hálózat címe" }, { param: "ipv4", kulcs: "maszk", sugo: "A hálózat maszkja" }],
      (r, e) => showIpBgpHalozat(r, e.cim, e.maszk)
    ),
    lista6(EXEC8, [SHOW8, IP5, BGP_SHOW, { szo: "summary", sugo: "Összefoglaló: a szomszédok állapota és a kapott hálózatok száma" }], (r) => showIpBgpSummary(r)),
    lista6(EXEC8, [SHOW8, IP5, BGP_SHOW, NEIGHBORS], (r) => showIpBgpNeighbors(r)),
    lista6(EXEC8, [SHOW8, IP5, BGP_SHOW, NEIGHBORS, { param: "ipv4", kulcs: "cim", sugo: "A szomszéd címe" }], (r, e) => showIpBgpNeighbors(r, e.cim)),
    ...[
      ["advertised-routes", "Amit a router ennek a szomszédnak hirdet"],
      ["routes", "Amit a router ettől a szomszédtól kapott és elfogadott"],
      ["received-routes", "A szomszédtól kapott összes út (szűrés előtt) – soft-reconfiguration kell hozzá"]
    ].map(([szo, sugo3]) => lista6(
      EXEC8,
      [SHOW8, IP5, BGP_SHOW, NEIGHBORS, { param: "ipv4", kulcs: "cim", sugo: "A szomszéd címe" }, { szo, sugo: sugo3 }],
      (r, e) => showIpBgpNeighborUtak(r, e.cim, szo)
    ))
  ];
  var CLEAR = { szo: "clear", sugo: "Törlés (táblák, számlálók)" };
  var CLEAR_BGP = { szo: "bgp", sugo: "BGP-kapcsolatok újraindítása" };
  var clearParancsok = [
    {
      modok: ["priv"],
      szavak: [CLEAR, { szo: "ip", sugo: "IPv4" }, CLEAR_BGP, { szo: "*", sugo: "Minden BGP-kapcsolat (a szomszédságok bomlanak és újraépülnek)" }],
      vegrehajt: (ctx) => bgpTorol(ctx.eszkoz, null)
    },
    {
      modok: ["priv"],
      szavak: [CLEAR, { szo: "ip", sugo: "IPv4" }, CLEAR_BGP, { szo: "*", sugo: "Minden BGP-kapcsolat" }, { szo: "soft", sugo: "Csak újrahirdetés, a szomszédság nem bomlik" }],
      vegrehajt: (ctx) => bgpTorol(ctx.eszkoz, null, { soft: true })
    },
    {
      modok: ["priv"],
      szavak: [CLEAR, { szo: "ip", sugo: "IPv4" }, CLEAR_BGP, { param: "ipv4", kulcs: "cim", sugo: "Egy szomszéd kapcsolata" }],
      vegrehajt: (ctx, { cim: cim2 }) => bgpTorol(ctx.eszkoz, cim2)
    },
    {
      modok: ["priv"],
      szavak: [CLEAR, { szo: "ip", sugo: "IPv4" }, CLEAR_BGP, { param: "ipv4", kulcs: "cim", sugo: "Egy szomszéd kapcsolata" }, { szo: "soft", sugo: "Csak újrahirdetés" }],
      vegrehajt: (ctx, { cim: cim2 }) => bgpTorol(ctx.eszkoz, cim2, { soft: true })
    },
    ...["in", "out"].flatMap((irany) => {
      const veg = [{ szo: "soft", sugo: "A szomszédság nem bomlik" }, { szo: irany, sugo: irany === "in" ? "A bejövő utak újraértékelése" : "Újrahirdetés" }];
      const elo = [CLEAR, { szo: "ip", sugo: "IPv4" }, CLEAR_BGP];
      return [
        { modok: ["priv"], szavak: [...elo, { szo: "*", sugo: "Minden BGP-kapcsolat" }, ...veg], vegrehajt: (ctx) => bgpTorol(ctx.eszkoz, null, { soft: true }) },
        { modok: ["priv"], szavak: [...elo, { param: "ipv4", kulcs: "cim", sugo: "Egy szomszéd kapcsolata" }, ...veg], vegrehajt: (ctx, { cim: cim2 }) => bgpTorol(ctx.eszkoz, cim2, { soft: true }) }
      ];
    })
  ];
  function debugParancsok3() {
    const l = [];
    const valtozatok = [
      [[], "bgp", "BGP debugging is %s for address family: IPv4 Unicast", "A szomszédságok állapotváltozásai"],
      [[{ szo: "updates", sugo: "A kapott hirdetések (UPDATE) és az elutasítottak" }], "bgpUpdate", "BGP updates debugging is %s for address family: IPv4 Unicast", ""]
    ];
    for (const [vege, mezo, uzenet, sugo3] of valtozatok) {
      const elo = [{ szo: "ip", sugo: "IPv4-es hibakeresés" }, { szo: "bgp", sugo: sugo3 || "BGP-üzenetek" }, ...vege];
      const be = (ertek) => (ctx) => {
        ctx.eszkoz.debug[mezo] = ertek;
        ctx.kiir(uzenet.replace("%s", ertek ? "on" : "off"));
      };
      l.push({ modok: ["priv"], szavak: [{ szo: "debug", sugo: "Hibakereső üzenetek bekapcsolása" }, ...elo], vegrehajt: be(true) });
      l.push({ modok: ["priv"], szavak: [{ szo: "undebug", sugo: "Hibakereső üzenetek kikapcsolása" }, ...elo], vegrehajt: be(false) });
      l.push({ modok: ["priv"], szavak: [SZO.no, { szo: "debug", sugo: "Hibakereső üzenetek kikapcsolása" }, ...elo], vegrehajt: be(false) });
    }
    return l;
  }
  var bgpParancsok = [...folyamatParancsok3, ...routeMapParancsok, ...szuroParancsok, ...almodParancsok3, ...showParancsok8, ...clearParancsok, ...debugParancsok3()];

  // src/gyartok/ios/kimenetek/l3switch.js
  var ADMIN_MOD = {
    "dinamikus-auto": "dynamic auto",
    "dinamikus-kezdemenyezo": "dynamic desirable",
    access: "static access",
    trunk: "trunk"
  };
  function showInterfacesSwitchport(sw, nev) {
    const p = portKeres(sw, nev);
    if (!p || p.virtualis) {
      return ["% Interface does not support switchport."];
    }
    const s = [`Name: ${p.rovid}`];
    if (p.routed) {
      s.push("Switchport: Disabled");
      return s;
    }
    const uzemi = uzemmod(sw, p) === "trunk" ? "trunk" : "static access";
    const encap = p.encapsulation === "dot1q" ? "dot1q" : "negotiate";
    s.push(
      "Switchport: Enabled",
      `Administrative Mode: ${ADMIN_MOD[p.mod]}`,
      `Operational Mode: ${p.fent ? uzemi : "down"}`,
      `Administrative Trunking Encapsulation: ${encap}`,
      `Operational Trunking Encapsulation: ${p.fent && uzemi === "trunk" ? "dot1q" : "native"}`,
      `Negotiation of Trunking: ${p.mod === "access" || p.mod === "trunk" ? "Off" : "On"}`,
      `Access Mode VLAN: ${p.accessVlan} (${p.accessVlan === 1 ? "default" : sw.vlanok[p.accessVlan] ? sw.vlanok[p.accessVlan].nev : alapVlanNev(p.accessVlan)})`,
      `Trunking Native Mode VLAN: ${p.nativVlan} (default)`,
      "Trunking VLANs Enabled: ALL"
    );
    return s;
  }

  // src/gyartok/ios/parancsok/l3switch.js
  var IF_KAPCSOLO = ["konfig-if", "konfig-if-tartomany"];
  var INTERFACE2 = { szo: "interface", sugo: "Interfész (port, SVI) kiválasztása a beállításhoz" };
  var IP6 = { szo: "ip", sugo: "IPv4-beállítások" };
  function jel(p) {
    return `${p.modok.join("|")}::${p.szavak.map((s) => s.szo || `<${s.param}>`).join(" ")}`;
  }
  function valtozott7(ctx) {
    if (ctx.eszkoz.halozat) ctx.eszkoz.halozat.esemeny({ tipus: "allapot" });
  }
  function portjai6(ctx) {
    return ctx.kontextus.portok.map((n) => portKeres(ctx.eszkoz, n)).filter(Boolean);
  }
  function tagokkal(ctx) {
    const ki = [];
    for (const p of portjai6(ctx)) {
      ki.push(p);
      if (p.logikai) ki.push(...tagokKonfig(ctx.eszkoz, p));
    }
    return ki;
  }
  function routoltta(ctx, p) {
    p.routed = true;
    p.ip = "";
    p.maszk = "";
    macTorolPort(ctx.eszkoz, p.nev);
    const tul = ctx.eszkoz.halozat && ctx.eszkoz.halozat.szomszed(ctx.eszkoz, p);
    if (tul && tul.eszkoz.tipus === "switch") macTorolPort(tul.eszkoz, tul.port.nev);
    portValtozott(ctx.eszkoz, p);
  }
  function kapcsoloporttA(ctx, p) {
    p.routed = false;
    p.ip = "";
    p.maszk = "";
    for (const k of Object.keys(ctx.eszkoz.arpTabla)) if (ctx.eszkoz.arpTabla[k].port === p.nev) delete ctx.eszkoz.arpTabla[k];
    portValtozott(ctx.eszkoz, p);
  }
  var sajat2 = [
    {
      // interface vlan 10 – az SVI létrejön, ha még nincs (a VLAN-nak nem kell léteznie: akkor down/down)
      modok: ["konfig"],
      szavak: [INTERFACE2, { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve (pl. fa0/1, gi0/1, vlan 10)" }],
      vegrehajt(ctx, { interfesz }) {
        const m = /^Vlan(\d+)$/.exec(interfesz);
        if (m) sviLetrehoz(ctx.eszkoz, Number(m[1]));
        poVaros(ctx, interfesz);
        const p = portKeres(ctx.eszkoz, interfesz);
        ctx.modValt(p.virtualis ? "konfig-if-svi" : p.routed ? "konfig-if-l3" : "konfig-if", { portok: [interfesz] });
        valtozott7(ctx);
      }
    },
    {
      modok: ["konfig"],
      szavak: [IP6, { szo: "routing", sugo: "IP-routolás bekapcsolása (a switch routerként is működik)" }],
      vegrehajt(ctx) {
        ctx.eszkoz.ipRouting = true;
        valtozott7(ctx);
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, IP6, { szo: "routing", sugo: "IP-routolás kikapcsolása (a switch csak 2. rétegben kapcsol)" }],
      vegrehajt(ctx) {
        ctx.eszkoz.ipRouting = false;
        valtozott7(ctx);
      }
    },
    {
      modok: [...IF_KAPCSOLO],
      szavak: [SZO.no, SWITCHPORT_SZO],
      vegrehajt(ctx) {
        for (const p of tagokkal(ctx)) routoltta(ctx, p);
        csatornaValtozott(ctx.eszkoz, { azonnal: true });
        if (ctx.mod === "konfig-if") ctx.modValt("konfig-if-l3", { portok: ctx.kontextus.portok });
      }
    },
    {
      modok: ["konfig-if-l3"],
      szavak: [SWITCHPORT_SZO],
      vegrehajt(ctx) {
        for (const p of tagokkal(ctx)) kapcsoloporttA(ctx, p);
        csatornaValtozott(ctx.eszkoz, { azonnal: true });
        ctx.modValt("konfig-if", { portok: ctx.kontextus.portok });
      }
    },
    {
      modok: IF_KAPCSOLO,
      szavak: [
        SWITCHPORT_SZO,
        { szo: "trunk", sugo: "Trunk-beállítások" },
        { szo: "encapsulation", sugo: "A trunk becsomagolása (802.1Q vagy ISL)" },
        { szo: "dot1q", sugo: "IEEE 802.1Q címkézés" }
      ],
      vegrehajt(ctx) {
        for (const p of tagokkal(ctx)) p.encapsulation = "dot1q";
      }
    },
    {
      modok: IF_KAPCSOLO,
      szavak: [
        SWITCHPORT_SZO,
        { szo: "trunk", sugo: "Trunk-beállítások" },
        { szo: "encapsulation", sugo: "A trunk becsomagolása (802.1Q vagy ISL)" },
        { szo: "negotiate", sugo: "A két switch egyezteti (gyári érték)" }
      ],
      vegrehajt(ctx) {
        for (const p of tagokkal(ctx)) p.encapsulation = "";
      }
    },
    {
      modok: ["felhasznalo", "priv"],
      szavak: [
        { szo: "show", sugo: "Információk megjelenítése az eszközről" },
        { szo: "interfaces", sugo: "Az interfészek (portok) állapota" },
        { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" },
        { szo: "switchport", sugo: "Kapcsolóport-beállítások: él-e a switchport, üzemmód, VLAN" }
      ],
      lapozhato: true,
      vegrehajt(ctx, { interfesz }) {
        ctx.kiir(...showInterfacesSwitchport(ctx.eszkoz, interfesz));
      }
    }
  ];
  var IP_CIM = routerKonfigParancsok.filter((p) => ["konfig-if::ip address <ipv4> <ipv4>", "konfig-if|konfig-if-tartomany::no ip address"].includes(jel(p))).map((p) => ({ ...p, modok: ["konfig-if-l3", "konfig-if-svi"] }));
  var IP_ROUTE = routerKonfigParancsok.filter((p) => /^konfig::(no )?ip route /.test(jel(p)));
  var KIMENETEK = routerExecParancsok.filter((p) => {
    const j = jel(p);
    return /^felhasznalo\|priv::show ip (route|interface brief|arp)\b/.test(j) && !/ipv6/.test(j) || /^felhasznalo\|priv::(ping|traceroute) <ipv4>/.test(j);
  });
  var SHOW_IF_PORT = {
    modok: ["felhasznalo", "priv"],
    szavak: [
      { szo: "show", sugo: "Információk megjelenítése az eszközről" },
      { szo: "interfaces", sugo: "Az interfészek (portok) állapota" },
      { param: "interfesz", kulcs: "interfesz", sugo: "Az interfész neve" }
    ],
    nincsMeg: true,
    vegrehajt(ctx) {
      ctx.kiir("[Szimulátor] A(z) „show interfaces <port>” parancs a valódi eszközön létezik, de a szimulátorban még nincs meg. A „show interfaces <port> switchport”, a „show interfaces status” és a „show ip interface brief” megvan.", "");
    }
  };
  var l3SwitchParancsok = [...sajat2, SHOW_IF_PORT, ...IP_CIM, ...IP_ROUTE, ...KIMENETEK];
  var l3MegNincsParancsok = megNincsBol({
    felhasznalo: ["connect", "disconnect", "ssh", "telnet", "terminal", "show interfaces", "show vtp counters"],
    priv: [
      "clear",
      "clock",
      "connect",
      "copy",
      "debug",
      "delete",
      "dir",
      "disconnect",
      "erase",
      "more",
      "reload",
      "setup",
      "ssh",
      "telnet",
      "terminal",
      "undebug",
      "write",
      "show interfaces",
      "show vtp counters"
    ],
    konfig: [
      "aaa",
      "access-list",
      "banner",
      "boot",
      "cdp",
      "clock",
      "crypto",
      "default",
      "enable",
      "line",
      "logging",
      "mac",
      "ntp",
      "service",
      "snmp-server",
      "spanning-tree uplinkfast",
      "spanning-tree backbonefast",
      "spanning-tree etherchannel",
      "spanning-tree transmit",
      "spanning-tree loopguard",
      "username",
      "vtp pruning",
      "vtp interface",
      "vtp file",
      "ip dhcp",
      "ip domain-name",
      "ip ssh",
      "ip access-list",
      "ip name-server",
      "ip default-gateway",
      "router"
    ],
    "konfig-if": [
      "cdp",
      "description",
      "duplex",
      "spanning-tree etherchannel",
      "speed",
      "switchport trunk allowed",
      "switchport trunk native",
      "switchport trunk pruning",
      "switchport nonegotiate",
      "switchport port-security",
      "switchport voice"
    ],
    "konfig-if-tartomany": [
      "cdp",
      "description",
      "duplex",
      "spanning-tree etherchannel",
      "speed",
      "switchport trunk allowed",
      "switchport trunk native",
      "switchport trunk pruning",
      "switchport nonegotiate",
      "switchport port-security",
      "switchport voice"
    ],
    "konfig-if-l3": ["cdp", "description", "duplex", "speed", "ip helper-address", "ip access-group", "ip ospf", "ip mtu"],
    "konfig-if-svi": ["description", "ip helper-address", "ip access-group", "ip ospf", "ip mtu"]
  });

  // src/gyartok/ios/parancsok/stp.js
  var SHOW9 = { szo: "show", sugo: "Információk megjelenítése az eszközről" };
  var ST = { szo: "spanning-tree", sugo: "Feszítőfa-protokoll (STP) beállításai" };
  var EXEC9 = ["felhasznalo", "priv"];
  var IF_MODOK9 = ["konfig-if", "konfig-if-tartomany", "konfig-if-l3"];
  var VLAN3 = { szo: "vlan", sugo: "A beállítás VLAN-ra (VLAN-onkénti fa: PVST+, Rapid PVST+)" };
  var VLAN_LISTA = { param: "szo", kulcs: "lista", nev: "WORD", sugo: "VLAN-ok listája, pl. 10 vagy 1,10,20-30" };
  var MST = { szo: "mst", sugo: "MST (többpéldányos feszítőfa) beállításai" };
  var MST_LISTA = { param: "szo", kulcs: "lista", nev: "WORD", sugo: "MST-példányok listája, pl. 1 vagy 0-2" };
  var PRIORITY = { szo: "priority", sugo: "A híd prioritása (4096 többszöröse; kisebb = jobb)" };
  var ROOT = { szo: "root", sugo: "A híd legyen gyökérhíd (a prioritást a switch maga állítja be)" };
  var COST = { szo: "cost", sugo: "A port útköltsége (kisebb = jobb)" };
  var PORT_PRIO = { szo: "port-priority", sugo: "A port prioritása (16 többszöröse, alapból 128)" };
  function prioEllenor(ctx, n) {
    if (n % 4096 === 0) return true;
    ctx.kiir(
      "% Bridge Priority must be in increments of 4096.",
      "% Allowed values are:",
      "  0     4096  8192  12288 16384 20480 24576 28672",
      "  32768 36864 40960 45056 49152 53248 57344 61440"
    );
    return false;
  }
  function listaElemez(ctx, szoveg, max = 4094) {
    const l = vlanLista(szoveg);
    if (!l || l.some((x) => x > max)) {
      ctx.kiir("% Invalid input detected: a lista alakja pl. 10 vagy 1,10,20-30");
      return null;
    }
    return l;
  }
  function gyokerPrio(sw, pel, primary) {
    if (!primary) return 28672;
    const gy = pel && pel.gyoker;
    if (!gy || stpGyoker(sw, pel)) {
      const sajat3 = pel ? sajatBid(sw, pel).prio - pel.id : 32768;
      return Math.min(sajat3, 24576);
    }
    const alap = gy.root.prio - pel.id;
    return alap > 24576 ? 24576 : Math.max(0, alap - 4096);
  }
  function sajatPort(ctx, nev) {
    return portKeres(ctx.eszkoz, nev);
  }
  function portokra2(ctx, fn) {
    for (const nev of ctx.kontextus.portok) fn(portCfg(ctx.eszkoz, nev), sajatPort(ctx, nev));
    stpValtozott(ctx.eszkoz);
  }
  var PORTFAST_FIGYELMEZTETES = [
    "%Warning: portfast should only be enabled on ports connected to a single host. Connecting hubs, concentrators, switches, bridges, etc... to this interface  when portfast is enabled, can cause temporary bridging loops. Use with CAUTION",
    ""
  ];
  var stpParancsok = [
    // ---------- globális ----------
    ...[
      ["pvst", "PVST+: VLAN-onként egy feszítőfa (802.1D, lassú; gyári)"],
      ["rapid-pvst", "Rapid PVST+: VLAN-onként egy fa, gyors (802.1w) konvergenciával"],
      ["mst", "MST (802.1s): példányonként egy fa, a VLAN-ok példányokba rendezve"]
    ].map(([mod, sugo3]) => ({
      modok: ["konfig"],
      szavak: [ST, { szo: "mode", sugo: "A feszítőfa-protokoll változata" }, { szo: mod, sugo: sugo3 }],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.mod = mod;
        stpValtozott(ctx.eszkoz);
      }
    })),
    {
      modok: ["konfig"],
      szavak: [ST, VLAN3, VLAN_LISTA, PRIORITY, { param: "szam", kulcs: "prio", min: 0, max: 61440, sugo: "A prioritás (0–61440, 4096 többszöröse)" }],
      vegrehajt(ctx, { lista: lista7, prio }) {
        const l = listaElemez(ctx, lista7);
        if (!l || !prioEllenor(ctx, prio)) return;
        for (const v of l) ctx.eszkoz.stp.vlanPrio[v] = prio;
        stpValtozott(ctx.eszkoz);
      }
    },
    ...[
      ["primary", true, "Elsődleges gyökérhíd: a switch olyan prioritást vesz fel, amivel (ha lehet) ő lesz a gyökér"],
      ["secondary", false, "Másodlagos gyökérhíd: 28672 prioritás, ha az elsődleges kiesik, ez veszi át"]
    ].map(([nev, primary, sugo3]) => ({
      modok: ["konfig"],
      szavak: [ST, VLAN3, VLAN_LISTA, ROOT, { szo: nev, sugo: sugo3 }],
      vegrehajt(ctx, { lista: lista7 }) {
        const l = listaElemez(ctx, lista7);
        if (!l) return;
        for (const v of l) ctx.eszkoz.stp.vlanPrio[v] = gyokerPrio(ctx.eszkoz, stpPel(ctx.eszkoz, `v${v}`), primary);
        stpValtozott(ctx.eszkoz);
      }
    })),
    {
      modok: ["konfig"],
      szavak: [SZO.no, ST, VLAN3, VLAN_LISTA, PRIORITY],
      vegrehajt(ctx, { lista: lista7 }) {
        const l = listaElemez(ctx, lista7);
        if (!l) return;
        for (const v of l) delete ctx.eszkoz.stp.vlanPrio[v];
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [ST, { szo: "portfast", sugo: "PortFast beállításai" }, { szo: "default", sugo: "PortFast minden access porton (a trunkon nem)" }],
      vegrehajt(ctx) {
        ctx.kiir("%Warning: this command enables portfast by default on all interfaces. You should now disable portfast explicitly on switched ports leading to hubs, switches and bridges as they may create temporary bridging loops.");
        ctx.eszkoz.stp.portfastAlap = true;
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [SZO.no, ST, { szo: "portfast", sugo: "PortFast beállításai" }, { szo: "default", sugo: "A globális PortFast kikapcsolása" }],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.portfastAlap = false;
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        ST,
        { szo: "portfast", sugo: "PortFast beállításai" },
        { szo: "bpduguard", sugo: "BPDU Guard" },
        { szo: "default", sugo: "BPDU Guard minden PortFast porton" }
      ],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.bpduguardAlap = true;
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        SZO.no,
        ST,
        { szo: "portfast", sugo: "PortFast beállításai" },
        { szo: "bpduguard", sugo: "BPDU Guard" },
        { szo: "default", sugo: "A globális BPDU Guard kikapcsolása" }
      ],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.bpduguardAlap = false;
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        ST,
        { szo: "portfast", sugo: "PortFast beállításai" },
        { szo: "bpdufilter", sugo: "BPDU Filter" },
        { szo: "default", sugo: "BPDU Filter minden PortFast porton" }
      ],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.bpdufilterAlap = true;
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig"],
      szavak: [ST, { szo: "extend", sugo: "Kiterjesztések" }, { szo: "system-id", sugo: "A VLAN-szám a híd prioritásába (gyári, nem kapcsolható ki)" }],
      vegrehajt() {
      }
    },
    ...[["long", "hosszú útköltségek (pl. 1 Gbit/s = 20000), MST alapértéke"], ["short", "rövid útköltségek (pl. 1 Gbit/s = 4)"]].map(([nev, sugo3]) => ({
      modok: ["konfig"],
      szavak: [ST, { szo: "pathcost", sugo: "Az útköltség-számítás módja" }, { szo: "method", sugo: "Útköltség-módszer" }, { szo: nev, sugo: sugo3 }],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.koltsegMod = nev === "long" ? "hosszu" : "rovid";
        stpValtozott(ctx.eszkoz);
      }
    })),
    // ---------- MST ----------
    {
      modok: ["konfig"],
      szavak: [ST, MST, { szo: "configuration", sugo: "Az MST-régió beállítása: név, revízió, VLAN–példány leképezés" }],
      vegrehajt(ctx) {
        ctx.modValt("konfig-mst");
      }
    },
    {
      modok: ["konfig"],
      szavak: [ST, MST, MST_LISTA, PRIORITY, { param: "szam", kulcs: "prio", min: 0, max: 61440, sugo: "A prioritás (0–61440, 4096 többszöröse)" }],
      vegrehajt(ctx, { lista: lista7, prio }) {
        const l = listaElemez(ctx, lista7);
        if (!l || !prioEllenor(ctx, prio)) return;
        for (const id of l) ctx.eszkoz.stp.mstPrio[id] = prio;
        stpValtozott(ctx.eszkoz);
      }
    },
    ...[["primary", true], ["secondary", false]].map(([nev, primary]) => ({
      modok: ["konfig"],
      szavak: [ST, MST, MST_LISTA, ROOT, { szo: nev, sugo: primary ? "Elsődleges gyökér (24576, vagy a jelenlegi gyökérnél 4096-tal kisebb)" : "Másodlagos gyökér (28672)" }],
      vegrehajt(ctx, { lista: lista7 }) {
        const l = listaElemez(ctx, lista7);
        if (!l) return;
        for (const id of l) ctx.eszkoz.stp.mstPrio[id] = gyokerPrio(ctx.eszkoz, stpPel(ctx.eszkoz, `m${id}`), primary);
        stpValtozott(ctx.eszkoz);
      }
    })),
    // ---------- MST konfigurációs mód ----------
    {
      modok: ["konfig-mst"],
      szavak: [{ szo: "name", sugo: "A régió neve (a régióban minden switchen azonos)" }, { param: "szo", kulcs: "nev", maxHossz: 32, sugo: "A régió neve (legfeljebb 32 karakter)" }],
      vegrehajt(ctx, { nev }) {
        ctx.eszkoz.stp.mst.nev = nev;
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig-mst"],
      szavak: [{ szo: "revision", sugo: "A régió revíziószáma (a régióban minden switchen azonos)" }, { param: "szam", kulcs: "rev", min: 0, max: 65535, sugo: "A revízió (0–65535)" }],
      vegrehajt(ctx, { rev }) {
        ctx.eszkoz.stp.mst.revizio = rev;
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig-mst"],
      szavak: [
        { szo: "instance", sugo: "MST-példány és a hozzá tartozó VLAN-ok" },
        { param: "szam", kulcs: "id", min: 0, max: 4094, sugo: "A példány száma (1–4094; a 0 a CIST/IST)" },
        { szo: "vlan", sugo: "A példányhoz tartozó VLAN-ok" },
        { param: "szo", kulcs: "lista", nev: "WORD", sugo: "VLAN-ok listája, pl. 10 vagy 10,20-30" }
      ],
      vegrehajt(ctx, { id, lista: lista7 }) {
        const l = listaElemez(ctx, lista7);
        if (!l) return;
        if (id === 0) {
          ctx.kiir("% Instance 0 always contains the VLANs not mapped to any other instance.");
          return;
        }
        const m = ctx.eszkoz.stp.mst.peldanyok;
        for (const k of Object.keys(m)) m[k] = m[k].filter((v) => !l.includes(v));
        m[id] = [.../* @__PURE__ */ new Set([...m[id] || [], ...l])].sort((a, b) => a - b);
        stpValtozott(ctx.eszkoz);
      }
    },
    {
      modok: ["konfig-mst"],
      szavak: [SZO.no, { szo: "instance", sugo: "MST-példány törlése (a VLAN-jai a 0-ba kerülnek)" }, { param: "szam", kulcs: "id", min: 1, max: 4094, sugo: "A példány száma" }],
      vegrehajt(ctx, { id }) {
        delete ctx.eszkoz.stp.mst.peldanyok[id];
        stpValtozott(ctx.eszkoz);
      }
    },
    ...["show current", "show pending", "show"].map((nev) => ({
      modok: ["konfig-mst"],
      szavak: nev.split(" ").map((szo) => ({ szo, sugo: szo === "show" ? "A régió beállításainak kiírása" : szo === "current" ? "A jelenleg érvényes beállítás" : "A függőben lévő beállítás" })),
      vegrehajt(ctx) {
        ctx.kiir(...showMstKonfiguracio(ctx.eszkoz), "");
      }
    })),
    // ---------- hibaellenőrzés / errdisable ----------
    {
      modok: ["konfig"],
      szavak: [
        { szo: "errdisable", sugo: "Err-disable (hiba miatt letiltott port) beállításai" },
        { szo: "recovery", sugo: "Automatikus helyreállítás" },
        { szo: "cause", sugo: "Melyik okból letiltott portot állítsa vissza" },
        { szo: "bpduguard", sugo: "A BPDU Guard miatt letiltott portok" }
      ],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.errdisable.bpduguard = true;
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        SZO.no,
        { szo: "errdisable", sugo: "Err-disable (hiba miatt letiltott port) beállításai" },
        { szo: "recovery", sugo: "Automatikus helyreállítás" },
        { szo: "cause", sugo: "Melyik okból letiltott portot állítsa vissza" },
        { szo: "bpduguard", sugo: "A BPDU Guard miatt letiltott portok" }
      ],
      vegrehajt(ctx) {
        ctx.eszkoz.stp.errdisable.bpduguard = false;
      }
    },
    {
      modok: ["konfig"],
      szavak: [
        { szo: "errdisable", sugo: "Err-disable (hiba miatt letiltott port) beállításai" },
        { szo: "recovery", sugo: "Automatikus helyreállítás" },
        { szo: "interval", sugo: "Ennyi másodperc után kapcsolja vissza a portot" },
        { param: "szam", kulcs: "mp", min: 30, max: 86400, sugo: "Másodperc (30–86400)" }
      ],
      vegrehajt(ctx, { mp }) {
        ctx.eszkoz.stp.errdisable.idokoz = mp;
      }
    },
    // ---------- interfész ----------
    {
      modok: IF_MODOK9,
      szavak: [ST, { szo: "portfast", sugo: "PortFast: a port azonnal továbbít (csak végponti eszköz portján!)" }],
      vegrehajt(ctx) {
        const sw = ctx.eszkoz;
        ctx.kiir(...PORTFAST_FIGYELMEZTETES, ...ctx.kontextus.portok.map((n) => `%Portfast has been configured on ${n} but will only have effect when the interface is in a non-trunking mode.`));
        portokra2(ctx, (c) => {
          c.portfast = true;
        });
        void sw;
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [ST, { szo: "portfast", sugo: "PortFast" }, { szo: "disable", sugo: "PortFast kikapcsolása ezen a porton (a globális alap ellenére is)" }],
      vegrehajt(ctx) {
        portokra2(ctx, (c) => {
          c.portfast = false;
        });
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [SZO.no, ST, { szo: "portfast", sugo: "PortFast beállításának törlése (a globális alap érvényes)" }],
      vegrehajt(ctx) {
        portokra2(ctx, (c) => {
          delete c.portfast;
        });
      }
    },
    ...[["bpduguard", "BPDU Guard: ha a portra BPDU érkezik, a port err-disabled lesz"], ["bpdufilter", "BPDU Filter: a port nem küld és nem fogad BPDU-t"]].flatMap(([nev, sugo3]) => [
      ...[["enable", true, "Bekapcsolás"], ["disable", false, "Kikapcsolás (a globális alap ellenére is)"]].map(([ige, ertek, s2]) => ({
        modok: IF_MODOK9,
        szavak: [ST, { szo: nev, sugo: sugo3 }, { szo: ige, sugo: s2 }],
        vegrehajt(ctx) {
          portokra2(ctx, (c) => {
            c[nev] = ertek;
          });
        }
      })),
      {
        modok: IF_MODOK9,
        szavak: [SZO.no, ST, { szo: nev, sugo: sugo3 }],
        vegrehajt(ctx) {
          portokra2(ctx, (c) => {
            delete c[nev];
          });
        }
      }
    ]),
    ...[["root", "Root Guard: a porton át nem lehet gyökérhíd (jobb BPDU esetén a port blokkol)"], ["loop", "Loop Guard: ha a BPDU-k elmaradnak, a port nem lesz kijelölt (hurokvédelem)"], ["none", "Védelem kikapcsolása"]].map(([nev, sugo3]) => ({
      modok: IF_MODOK9,
      szavak: [ST, { szo: "guard", sugo: "Védelmek (Root Guard, Loop Guard)" }, { szo: nev, sugo: sugo3 }],
      vegrehajt(ctx) {
        portokra2(ctx, (c) => {
          delete c.rootguard;
          delete c.loopguard;
          if (nev === "root") c.rootguard = true;
          if (nev === "loop") c.loopguard = true;
        });
      }
    })),
    {
      modok: IF_MODOK9,
      szavak: [SZO.no, ST, { szo: "guard", sugo: "Védelmek törlése" }],
      vegrehajt(ctx) {
        portokra2(ctx, (c) => {
          delete c.rootguard;
          delete c.loopguard;
        });
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [ST, COST, { param: "szam", kulcs: "koltseg", min: 1, max: 2e8, sugo: "Az útköltség (1–200000000)" }],
      vegrehajt(ctx, { koltseg: koltseg2 }) {
        portokra2(ctx, (c) => {
          c.koltseg = koltseg2;
        });
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [SZO.no, ST, COST],
      vegrehajt(ctx) {
        portokra2(ctx, (c) => {
          delete c.koltseg;
        });
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [ST, VLAN3, VLAN_LISTA, COST, { param: "szam", kulcs: "koltseg", min: 1, max: 2e8, sugo: "Az útköltség" }],
      vegrehajt(ctx, { lista: lista7, koltseg: koltseg2 }) {
        const l = listaElemez(ctx, lista7);
        if (!l) return;
        portokra2(ctx, (c) => {
          c.vlanKoltseg = c.vlanKoltseg || {};
          for (const v of l) c.vlanKoltseg[v] = koltseg2;
        });
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [ST, MST, MST_LISTA, COST, { param: "szam", kulcs: "koltseg", min: 1, max: 2e8, sugo: "Az útköltség" }],
      vegrehajt(ctx, { lista: lista7, koltseg: koltseg2 }) {
        const l = listaElemez(ctx, lista7);
        if (!l) return;
        portokra2(ctx, (c) => {
          c.mstKoltseg = c.mstKoltseg || {};
          for (const v of l) c.mstKoltseg[v] = koltseg2;
        });
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [ST, PORT_PRIO, { param: "szam", kulcs: "prio", min: 0, max: 240, sugo: "A port prioritása (0–240, 16 többszöröse)" }],
      vegrehajt(ctx, { prio }) {
        if (prio % 16 !== 0) {
          ctx.kiir("% Port priority must be in increments of 16.");
          return;
        }
        portokra2(ctx, (c) => {
          c.portPrio = prio;
        });
      }
    },
    {
      modok: IF_MODOK9,
      szavak: [SZO.no, ST, PORT_PRIO],
      vegrehajt(ctx) {
        portokra2(ctx, (c) => {
          delete c.portPrio;
        });
      }
    },
    ...[["point-to-point", "p2p", "Pont-pont kapcsolat (gyors átmenet engedélyezett)"], ["shared", "osztott", "Osztott közeg (a gyors átmenet nem működik)"]].map(([nev, ertek, sugo3]) => ({
      modok: IF_MODOK9,
      szavak: [ST, { szo: "link-type", sugo: "A kapcsolat típusa" }, { szo: nev, sugo: sugo3 }],
      vegrehajt(ctx) {
        portokra2(ctx, (c) => {
          c.linkTipus = ertek;
        });
      }
    })),
    // ---------- show ----------
    {
      modok: EXEC9,
      szavak: [SHOW9, ST],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showSpanningTree(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, { szo: "active", sugo: "Csak a működő portok" }],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showSpanningTree(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, VLAN3, { param: "szam", kulcs: "vlan", min: 1, max: 4094, sugo: "A VLAN száma" }],
      lapozhato: true,
      vegrehajt(ctx, { vlan }) {
        ctx.kiir(...showSpanningTree(ctx.eszkoz, { vlan }));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, { szo: "summary", sugo: "Összefoglaló: mód, gyökérhíd, portok száma állapotonként" }],
      vegrehajt(ctx) {
        ctx.kiir(...showSpanningTreeSummary(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, { szo: "root", sugo: "A gyökérhidak példányonként" }],
      vegrehajt(ctx) {
        ctx.kiir(...showSpanningTreeRoot(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, { szo: "interface", sugo: "Egy port szerepe és állapota példányonként" }, { param: "interfesz", kulcs: "interfesz", sugo: "A port neve" }],
      vegrehajt(ctx, { interfesz }) {
        ctx.kiir(...showSpanningTreeInterface(ctx.eszkoz, interfesz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, { szo: "blockedports", sugo: "A blokkolt portok" }],
      vegrehajt(ctx) {
        ctx.kiir(...showSpanningTreeBlocked(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, { szo: "inconsistentports", sugo: "A védelem (Root Guard, Loop Guard) által blokkolt portok" }],
      vegrehajt(ctx) {
        ctx.kiir(...showSpanningTreeInconsistent(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, MST],
      lapozhato: true,
      vegrehajt(ctx) {
        ctx.kiir(...showSpanningTreeMst(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, MST, { param: "szam", kulcs: "id", min: 0, max: 4094, sugo: "A példány száma" }],
      lapozhato: true,
      vegrehajt(ctx, { id }) {
        ctx.kiir(...showSpanningTreeMst(ctx.eszkoz, id));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, MST, { szo: "configuration", sugo: "Az MST-régió beállítása (név, revízió, VLAN–példány)" }],
      vegrehajt(ctx) {
        ctx.kiir(...showMstKonfiguracio(ctx.eszkoz));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, ST, MST, { szo: "configuration", sugo: "Az MST-régió beállítása" }, { szo: "digest", sugo: "A VLAN–példány leképezés ujjlenyomata (azonos régióban azonos)" }],
      vegrehajt(ctx) {
        ctx.kiir(...showMstKonfiguracio(ctx.eszkoz, true));
      }
    },
    {
      modok: EXEC9,
      szavak: [SHOW9, { szo: "errdisable", sugo: "Err-disabled (hiba miatt letiltott) portok" }, { szo: "recovery", sugo: "Az automatikus helyreállítás beállítása" }],
      vegrehajt(ctx) {
        ctx.kiir(...showErrdisableRecovery(ctx.eszkoz));
      }
    }
  ];

  // src/gyartok/ios/index.js
  var TIPUS_LEIRASOK = {
    FastEthernet: "FastEthernet (100 Mbit/s) port",
    GigabitEthernet: "GigabitEthernet (1 Gbit/s) port",
    Serial: "Soros (WAN) port",
    Loopback: "Loopback (virtuális, mindig működő) interfész",
    Vlan: "VLAN-interfész (SVI): a VLAN átjárója az L3 switchen",
    "Port-channel": "Port-channel (EtherChannel): több fizikai link egy logikai linkként"
  };
  var ios = {
    nev: "ios",
    felirat: "IOS-szerű parancssor",
    modok: MODOK,
    kezdoMod: "felhasznalo",
    parancsok: [...alapParancsok, ...vlanParancsok, ...interfeszParancsok, ...switchportParancsok, ...showParancsok2, ...vtpParancsok, ...stpParancsok, ...etherchannelParancsok, ...megNincsParancsok],
    formazHiba,
    formazSugo,
    /** Az értelmezőnek szükséges eszközadatok. */
    kornyezet(eszkoz) {
      return { portTipusok: portTipusok(eszkoz), tipusLeirasok: TIPUS_LEIRASOK };
    },
    /**
     * Módváltáskor: ha a konfigurációs módból kilépünk, az eszköz naplóüzenetet ír
     * (először kiírja az új promptot, utána jön az üzenet – így néz ki a valódi konzolon is).
     */
    modValtasKor(regi, uj, ctx) {
      if (MODOK[regi].konfig && !MODOK[uj].konfig) {
        ctx.kiir(ctx.prompt());
        ctx.naplo("%SYS-5-CONFIG_I: Configured from console by console");
      }
    },
    /** Ctrl+Z: konfigurációs módból vissza a privilegizált módba. */
    ctrlZ(ctx) {
      if (MODOK[ctx.mod].konfig) ctx.modValt("priv");
    }
  };
  var iosRouter = {
    ...ios,
    parancsok: [
      ...alapParancsok,
      ...interfeszKozos,
      ...routerKonfigParancsok,
      ...routerExecParancsok,
      ...ospfParancsok,
      ...eigrpParancsok,
      ...bgpParancsok,
      ...aclParancsok,
      ...zbfParancsok,
      ...routerMegNincsParancsok
    ],
    kornyezet(eszkoz) {
      return { portTipusok: routerPortTipusok(eszkoz), tipusLeirasok: TIPUS_LEIRASOK };
    }
  };
  var iosL3Switch = {
    ...ios,
    parancsok: [
      ...[...alapParancsok, ...vlanParancsok, ...interfeszKozos, ...switchportParancsok, ...showParancsok2, ...vtpParancsok, ...stpParancsok, ...etherchannelParancsok],
      ...l3SwitchParancsok,
      ...l3MegNincsParancsok
    ],
    kornyezet(eszkoz) {
      const tipusok = { ...portTipusok(eszkoz), Vlan: Array.from({ length: 4094 }, (_, i) => String(i + 1)) };
      return { portTipusok: tipusok, tipusLeirasok: TIPUS_LEIRASOK };
    }
  };
  function szemelyiseg(eszkoz) {
    if (eszkoz && eszkoz.tipus === "router") return iosRouter;
    if (eszkoz && eszkoz.l3) return iosL3Switch;
    return ios;
  }

  // src/gyartok/routeros/menuk-bonding.js
  var MOD_SUGO = {
    "802.3ad": "LACP (IEEE 802.3ad): a két oldal egyeztet, a hibás tagot kiveszi (Cisco: active / passive)",
    "balance-xor": "statikus köteg, egyeztetés nélkül; a másik oldalon is statikus kell (Cisco: on)",
    "active-backup": "egyetlen aktív tag, a többi tartalék; a másik oldalon nem kell semmi",
    "balance-rr": "körforgásos küldés (statikus köteget kér a másik oldalon; sorrendcserét okozhat)",
    "balance-tlb": "adaptív terheléselosztás küldéskor; a másik oldalon nem kell semmi",
    "balance-alb": "adaptív terheléselosztás küldéskor és fogadáskor; a másik oldalon nem kell semmi",
    broadcast: "minden keretet minden tagon elküld (hibatűrés, nem sávszélesség)"
  };
  var monitorSorok = (parok) => {
    const szel = Math.max(...parok.map(([n]) => n.length));
    return parok.map(([n, v]) => `${n.padStart(szel + 2)}: ${v}`);
  };
  function tagokBeallit(sw, bond, nevek) {
    for (const p of tagokKonfig(sw, bond)) {
      if (!nevek.includes(p.nev)) {
        p.csatorna = null;
        p.csatornaBe = false;
        p.ecAllapot = null;
      }
    }
    bond.bond.slaves = [...nevek];
    for (const n of nevek) {
      const p = sw.portok.find((x) => x.nev === n && !x.logikai);
      if (p) p.csatorna = { po: bond.nev };
    }
  }
  function tagEllenorzes(sw, bond, nevek) {
    for (const n of nevek) {
      const p = sw.portok.find((x) => x.nev === n && !x.logikai);
      if (!p) return `failure: ${n} is not a physical interface`;
      if (p.csatorna && (!bond || p.csatorna.po !== bond.nev)) return `failure: ${n} is already a slave of ${p.csatorna.po}`;
      if (sw.hidPortok.some((hp) => hp.interfesz === n)) return `failure: ${n} is a bridge port (remove it from the bridge first)`;
    }
    return null;
  }
  var bondLista = {
    lista: true,
    nevMezo: "name",
    szekcio: "/interface bonding",
    elemek: (sw) => sw.portok.filter((p) => p.logikai),
    reszletesKiiras: true,
    tulajdonsagok: [
      { nev: "name", tipus: "nev", mezo: "nev", sugo: "A bond-interfész neve", alapNev: "bond" },
      {
        nev: "mode",
        tipus: "enum",
        ertekek: MT_BOND_MODOK,
        alap: "balance-rr",
        ertekSugo: MOD_SUGO,
        sugo: "A bonding üzemmódja (a másik oldal beállításához igazodni kell)",
        olvas: (e) => e.bond.mod,
        ir: (e, v) => {
          e.bond.mod = v;
        }
      },
      {
        nev: "slaves",
        tipus: "interfeszLista",
        fajtak: ["ether"],
        alap: [],
        sugo: "A bond tagjai: a fizikai portok, amelyek együtt egy logikai linket alkotnak",
        olvas: (e) => e.bond.slaves,
        ir: (e, v, sw) => {
          tagokBeallit(sw, e, v);
        }
      },
      {
        nev: "lacp-mode",
        tipus: "enum",
        ertekek: ["active", "passive"],
        alap: "active",
        sugo: "LACP: kezdeményez-e (active) vagy csak válaszol (passive)",
        ertekSugo: { active: "maga kezdeményezi az egyeztetést (gyári)", passive: "csak válaszol, ha a másik oldal kezdeményez" },
        olvas: (e) => e.bond.lacpMode,
        ir: (e, v) => {
          e.bond.lacpMode = v;
        }
      },
      {
        nev: "lacp-rate",
        tipus: "enum",
        ertekek: ["30secs", "1sec"],
        alap: "30secs",
        sugo: "LACP: milyen gyakran küld LACPDU-t (a gyors = 1 mp)",
        ertekSugo: { "30secs": "lassú: 30 másodpercenként (gyári)", "1sec": "gyors: másodpercenként" },
        olvas: (e) => e.bond.lacpRate,
        ir: (e, v) => {
          e.bond.lacpRate = v;
        }
      },
      {
        nev: "transmit-hash-policy",
        tipus: "enum",
        ertekek: MT_HASH_MODOK,
        alap: "layer-2",
        sugo: "Melyik tagon megy ki egy keret (terheléselosztás)",
        ertekSugo: { "layer-2": "MAC-címek alapján (gyári)", "layer-2-and-3": "MAC- és IP-címek alapján", "layer-3-and-4": "IP-címek és portszámok alapján" },
        olvas: (e) => e.bond.hash,
        ir: (e, v) => {
          e.bond.hash = v;
        }
      },
      {
        nev: "min-links",
        tipus: "szam",
        min: 0,
        max: 32,
        alap: 0,
        sugo: "Legalább ennyi működő tag kell, különben a bond lekapcsol (0 = nincs korlát)",
        olvas: (e) => e.bond.minLinks,
        ir: (e, v) => {
          e.bond.minLinks = v;
        }
      },
      {
        nev: "primary",
        tipus: "szoveg",
        alap: "none",
        sugo: "active-backup: melyik tag legyen az aktív, ha működik",
        olvas: (e) => e.bond.primary,
        ir: (e, v) => {
          e.bond.primary = v;
        }
      },
      { nev: "comment", tipus: "szoveg", mezo: "komment", alap: "", sugo: "Megjegyzés az elemhez (a listában ;;; után látszik)" },
      {
        nev: "disabled",
        tipus: "bool",
        alap: false,
        sugo: "Le van-e tiltva az elem (yes = nem működik)",
        olvas: (e) => e.leallitva,
        ir: (e, v, sw) => {
          e.leallitva = v;
          portValtozott(sw, e);
          csatornaValtozott(sw, { azonnal: true });
        }
      }
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.leallitva },
      { betu: "R", nev: "RUNNING", fn: (e) => e.fent }
    ],
    utana: (sw) => csatornaValtozott(sw),
    hozzaad(sw, ertekek2) {
      let nev = ertekek2.name;
      if (!nev) for (let i = 1; !nev || interfeszKeres(sw, nev); i++) nev = `bond${i}`;
      if (interfeszKeres(sw, nev)) return "failure: already have interface with such name";
      const h = tagEllenorzes(sw, null, ertekek2.slaves || []);
      if (h) return h;
      return { elem: bondLetrehoz(sw, nev) };
    },
    modosit(sw, e, ertekek2) {
      if (ertekek2.name !== void 0 && ertekek2.name !== e.nev) {
        if (interfeszKeres(sw, ertekek2.name)) return "failure: already have interface with such name";
        for (const p of tagokKonfig(sw, e)) p.csatorna.po = ertekek2.name;
        for (const hp of sw.hidPortok) if (hp.interfesz === e.nev) hp.interfesz = ertekek2.name;
        e.rovid = ertekek2.name;
      }
      if (ertekek2.slaves !== void 0) {
        const h = tagEllenorzes(sw, e, ertekek2.slaves);
        if (h) return h;
      }
      return null;
    },
    torol(sw, e) {
      tagokBeallit(sw, e, []);
      for (const hp of sw.hidPortok.filter((x) => x.interfesz === e.nev)) sw.hidPortok.splice(sw.hidPortok.indexOf(hp), 1);
      sw.portok.splice(sw.portok.indexOf(e), 1);
      delete sw.stp.portok[e.nev];
    },
    oszlopok: [
      { cim: "NAME", ertek: (e) => e.nev },
      { cim: "MODE", ertek: (e) => e.bond.mod },
      { cim: "SLAVES", ertek: (e) => e.bond.slaves.join(",") }
    ],
    reszletek(sw, e) {
      const r = [
        ["name", `"${e.nev}"`],
        ["mtu", "1500"],
        ["mac-address", macSzoveg(e.mac)],
        ["arp", "enabled"],
        ["arp-timeout", "auto"],
        ["slaves", e.bond.slaves.join(",")],
        ["mode", e.bond.mod],
        ["primary", e.bond.primary],
        ["link-monitoring", "mii"],
        ["transmit-hash-policy", e.bond.hash]
      ];
      if (e.bond.mod === "802.3ad") r.push(["lacp-rate", e.bond.lacpRate], ["lacp-mode", e.bond.lacpMode]);
      r.push(["min-links", String(e.bond.minLinks)]);
      return r;
    },
    monitor(sw, e) {
      const aktiv2 = e.tagok.join(",");
      const inaktiv = e.bond.slaves.filter((n) => !e.tagok.includes(n)).join(",");
      const sor2 = [["mode", e.bond.mod], ["active-ports", aktiv2], ["inactive-ports", inaktiv]];
      if (e.bond.mod === "802.3ad") {
        sor2.push(["lacp-system-id", macSzoveg(sw.mac)], ["lacp-system-priority", "65535"]);
        const elso = tagokKonfig(sw, e).find((p) => p.ecAllapot === "P");
        const tul = elso && sw.halozat && sw.halozat.kabelVege(sw, elso);
        const partner = tul ? tul.a.eszkoz === sw && tul.a.port === elso ? tul.b : tul.a : null;
        sor2.push(["partner-system-id", partner ? macSzoveg(partner.eszkoz.mac) : "00:00:00:00:00:00"], ["partner-mac-address", partner ? macSzoveg(partner.eszkoz.mac) : "00:00:00:00:00:00"]);
      }
      return monitorSorok(sor2);
    }
  };

  // src/gyartok/routeros/menuk.js
  var KOMMENT = { nev: "comment", tipus: "szoveg", mezo: "komment", alap: "", sugo: "Megjegyzés az elemhez (a listában ;;; után látszik)" };
  var LETILTVA = { nev: "disabled", tipus: "bool", mezo: "letiltva", alap: false, sugo: "Le van-e tiltva az elem (yes = nem működik)" };
  var KERETTIPUS_SUGO = {
    "admit-all": "címkés és címke nélküli keretet is fogad",
    "admit-only-untagged-and-priority-tagged": "csak címke nélküli keretet fogad (access port)",
    "admit-only-vlan-tagged": "csak VLAN-címkés keretet fogad (trunk port)"
  };
  var hexSzoveg = (n) => `0x${Number(n).toString(16)}`;
  var stpUtana = (sw) => {
    for (const hp of sw.hidPortok) if (!hp.letiltva) delete hp.stpLetiltva;
    stpValtozott(sw);
  };
  var hidAzon = (bid) => `${hexSzoveg(bid.prio)}.${macSzoveg(bid.mac)}`;
  function fut4(sw, nev) {
    const i = interfeszKeres(sw, nev);
    if (!i) return false;
    if (i.fajta === "ether" || i.fajta === "bond") return i.elem.fent && !i.elem.leallitva;
    if (i.fajta === "bridge") return !i.elem.letiltva;
    return !i.elem.letiltva && fut4(sw, i.elem.interfesz);
  }
  function ifTipus(i) {
    if (i.elem && i.elem.tipus === "Loopback") return "loopback";
    return i.fajta === "ether" ? "ether" : i.fajta;
  }
  var interfaceLista = {
    lista: true,
    nevMezo: "name",
    szekcio: null,
    elemek: (sw) => interfeszek(sw).map((i) => ({ ...i, _sajat: i.elem })),
    tulajdonsagok: [
      { nev: "name", tipus: "nev", olvas: (e) => e.nev, csakOlvas: true, sugo: "Az interfész neve" },
      { nev: "default-name", tipus: "nev", olvas: (e) => e.fajta === "ether" ? e.nev : "", csakOlvas: true, sugo: "A gyári név (csak a fizikai portoknál)" },
      { nev: "type", tipus: "nev", olvas: (e) => ifTipus(e), csakOlvas: true, sugo: "Az interfész fajtája" },
      {
        nev: "comment",
        tipus: "szoveg",
        alap: "",
        sugo: KOMMENT.sugo,
        olvas: (e) => e.elem.komment || "",
        ir: (e, v) => {
          e.elem.komment = v;
        }
      },
      {
        nev: "disabled",
        tipus: "bool",
        alap: false,
        sugo: LETILTVA.sugo,
        olvas: (e) => e.fajta === "ether" || e.fajta === "bond" ? e.elem.leallitva : e.elem.letiltva,
        ir: (e, v, sw) => {
          if (e.fajta === "ether" || e.fajta === "bond") {
            if (e.elem.leallitva !== v) {
              e.elem.leallitva = v;
              portValtozott(sw, e.elem);
              csatornaValtozott(sw, { azonnal: true });
            }
          } else e.elem.letiltva = v;
        }
      }
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.fajta === "ether" || e.fajta === "bond" ? e.elem.leallitva : e.elem.letiltva },
      { betu: "R", nev: "RUNNING", fn: (e, sw) => fut4(sw, e.nev) },
      { betu: "S", nev: "SLAVE", fn: (e, sw) => e.fajta === "ether" && (!!hidPortja(sw, e.nev) || !!e.elem.csatorna) }
    ],
    oszlopok: [
      { cim: "NAME", ertek: (e) => e.nev },
      { cim: "TYPE", ertek: (e) => ifTipus(e) },
      { cim: "ACTUAL-MTU", ertek: () => "1500", jobbra: true },
      { cim: "L2MTU", ertek: (e) => e.fajta === "vlan" ? "1588" : "1592", jobbra: true },
      { cim: "MAX-L2MTU", ertek: (e) => e.fajta === "ether" ? "10218" : "", jobbra: true },
      { cim: "MAC-ADDRESS", ertek: (e, sw) => macSzoveg(e.fajta === "ether" || e.fajta === "bond" ? e.elem.mac : e.fajta === "bridge" ? e.elem.mac : (hidKeres(sw, e.elem.interfesz) || { mac: sw.mac }).mac) }
    ],
    nincsAdd: true
  };
  var bridgeLista = {
    lista: true,
    nevMezo: "name",
    szekcio: "/interface bridge",
    elemek: (sw) => sw.hidak,
    tulajdonsagok: [
      { nev: "name", tipus: "nev", mezo: "nev", sugo: "A bridge neve", alapNev: "bridge" },
      { nev: "vlan-filtering", tipus: "bool", mezo: "vlanSzures", alap: false, sugo: "VLAN-szűrés: csak bekapcsolva számít a PVID és a VLAN-tábla" },
      { nev: "pvid", tipus: "szam", min: 1, max: 4094, mezo: "pvid", alap: 1, sugo: "A bridge saját (a switch processzora felé néző) VLAN-ja" },
      { nev: "frame-types", tipus: "enum", ertekek: KERETTIPUSOK, ertekSugo: KERETTIPUS_SUGO, mezo: "kerettipus", alap: "admit-all", sugo: "Milyen kereteket fogad a bridge a processzortól" },
      { nev: "ingress-filtering", tipus: "bool", mezo: "bemenetiSzures", alap: true, sugo: "Bemeneti szűrés: eldobja a keretet, ha a bridge nem tagja a VLAN-jának" },
      {
        nev: "protocol-mode",
        tipus: "enum",
        ertekek: ["none", "stp", "rstp", "mstp"],
        alap: "rstp",
        ertekSugo: {
          none: "nincs feszítőfa-protokoll (a kábelhurok így hurkot okoz!)",
          stp: "klasszikus STP (802.1D): lassú, ~30 s az átváltás",
          rstp: "gyors STP (802.1w): másodpercen belüli átváltás (gyári érték)",
          mstp: "többpéldányos STP (802.1s): a VLAN-ok példányokba rendezve, régióval"
        },
        sugo: "Melyik feszítőfa-protokollt használja a bridge",
        olvas: (e, sw) => sw.stp.mod,
        ir: (e, v, sw) => {
          sw.stp.mod = v;
        }
      },
      {
        nev: "priority",
        tipus: "hex",
        min: 0,
        max: 61440,
        lepes: 4096,
        alap: "0x8000",
        sugo: "A bridge prioritása (hexa, 0x1000 többszöröse; kisebb = jobb, a gyökérhíd a legkisebb azonosítójú)",
        olvas: (e, sw) => hexSzoveg(sw.stp.prio),
        ir: (e, v, sw) => {
          sw.stp.prio = v;
        }
      },
      {
        nev: "region-name",
        tipus: "szoveg",
        alap: "",
        sugo: "MSTP: az MST-régió neve (a régióban minden switchen azonos kell legyen)",
        olvas: (e, sw) => sw.stp.regio.nev,
        ir: (e, v, sw) => {
          sw.stp.regio.nev = v;
        }
      },
      {
        nev: "region-revision",
        tipus: "szam",
        min: 0,
        max: 65535,
        alap: 0,
        sugo: "MSTP: az MST-régió revíziószáma (a régióban minden switchen azonos kell legyen)",
        olvas: (e, sw) => sw.stp.regio.revizio,
        ir: (e, v, sw) => {
          sw.stp.regio.revizio = v;
        }
      },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva },
      { betu: "R", nev: "RUNNING", fn: (e) => !e.letiltva }
    ],
    reszletesKiiras: true,
    utana: stpUtana,
    monitor: hidMonitor,
    hozzaad(sw, ertekek2) {
      let nev = ertekek2.name;
      if (!nev) for (let i = 1; !nev || interfeszKeres(sw, nev); i++) nev = `bridge${i}`;
      if (interfeszKeres(sw, nev)) return "failure: already have interface with such name";
      const h = ujHid(nev, sw.portok[0].mac);
      sw.hidak.push(h);
      return { elem: h };
    },
    modosit(sw, e, ertekek2) {
      if (ertekek2.name !== void 0 && ertekek2.name !== e.nev && interfeszKeres(sw, ertekek2.name)) return "failure: already have interface with such name";
      return null;
    },
    torol(sw, e) {
      sw.hidak = sw.hidak.filter((x) => x !== e);
    },
    /** A részletes (detail) kiírás tulajdonságai – a valódi eszköz sorrendjét követve, rövidítve. */
    reszletek(sw, e) {
      const r = [
        ["name", `"${e.nev}"`],
        ["mtu", "auto"],
        ["actual-mtu", "1500"],
        ["l2mtu", "1592"],
        ["arp", "enabled"],
        ["arp-timeout", "auto"],
        ["mac-address", macSzoveg(e.mac)],
        ["protocol-mode", sw.stp.mod],
        ["fast-forward", "yes"],
        ["igmp-snooping", "no"]
      ];
      if (e.adminMac) r.push(["auto-mac", "no"], ["admin-mac", macSzoveg(e.adminMac)]);
      else r.push(["auto-mac", "yes"]);
      r.push(
        ["ageing-time", "5m"],
        ["priority", hexSzoveg(sw.stp.prio)],
        ["max-message-age", "20s"],
        ["forward-delay", "15s"],
        ["transmit-hold-count", "6"],
        ["vlan-filtering", e.vlanSzures ? "yes" : "no"]
      );
      if (e.vlanSzures) r.push(["ether-type", "0x8100"], ["pvid", String(e.pvid)], ["frame-types", e.kerettipus], ["ingress-filtering", e.bemenetiSzures ? "yes" : "no"]);
      if (sw.stp.mod === "mstp") r.push(["region-name", `"${sw.stp.regio.nev}"`], ["region-revision", String(sw.stp.regio.revizio)]);
      r.push(["dhcp-snooping", "no"]);
      return r;
    },
    exportExtra: (e) => e.adminMac ? [["admin-mac", macSzoveg(e.adminMac)], ["auto-mac", "no"]] : []
  };
  var bridgePortLista = {
    lista: true,
    nevMezo: "interface",
    szekcio: "/interface bridge port",
    elemek: (sw) => sw.hidPortok,
    tulajdonsagok: [
      { nev: "interface", tipus: "interfesz", fajtak: ["ether", "bond", "vlan"], mezo: "interfesz", kotelezo: true, sugo: "Melyik interfész legyen a bridge portja" },
      { nev: "bridge", tipus: "hid", mezo: "hid", kotelezo: true, sugo: "Melyik bridge-hez tartozzon" },
      { nev: "pvid", tipus: "szam", min: 1, max: 4094, mezo: "pvid", alap: 1, sugo: "A port VLAN-ja: a címke nélkül érkező keretek ebbe a VLAN-ba kerülnek" },
      { nev: "frame-types", tipus: "enum", ertekek: KERETTIPUSOK, ertekSugo: KERETTIPUS_SUGO, mezo: "kerettipus", alap: "admit-all", sugo: "Milyen kereteket fogad a port (címkés, címke nélküli, mindkettő)" },
      { nev: "ingress-filtering", tipus: "bool", mezo: "bemenetiSzures", alap: true, sugo: "Bemeneti szűrés: eldobja a keretet, ha a port nem tagja a VLAN-jának" },
      {
        nev: "edge",
        tipus: "enum",
        ertekek: ["auto", "yes", "no"],
        alap: "auto",
        ertekSugo: { auto: "automatikus: élport, amíg nem érkezik rá BPDU (gyári)", yes: "élport: azonnal továbbít (végponti eszköz portja)", no: "nem élport: a szokásos szerepegyeztetés" },
        sugo: "Élport (a PortFast megfelelője): végponti eszköz portja, azonnal továbbít",
        olvas: (e, sw) => ({ igen: "yes", nem: "no" })[portCfg(sw, e.interfesz).edge] || "auto",
        ir: (e, v, sw) => {
          portCfg(sw, e.interfesz).edge = { yes: "igen", no: "nem" }[v] || "auto";
        }
      },
      {
        nev: "point-to-point",
        tipus: "enum",
        ertekek: ["auto", "yes", "no"],
        alap: "auto",
        ertekSugo: { auto: "automatikus (gyári)", yes: "pont-pont kapcsolat: a gyors átmenet működik", no: "osztott közeg: a gyors átmenet nem működik" },
        sugo: "Pont-pont kapcsolat-e a link (a gyors, javaslat–elfogadás alapú átmenethez kell)",
        olvas: (e, sw) => ({ p2p: "yes", osztott: "no" })[portCfg(sw, e.interfesz).linkTipus] || "auto",
        ir: (e, v, sw) => {
          const c = portCfg(sw, e.interfesz);
          if (v === "auto") delete c.linkTipus;
          else c.linkTipus = v === "yes" ? "p2p" : "osztott";
        }
      },
      {
        nev: "path-cost",
        tipus: "szam",
        min: 1,
        max: 2e8,
        alap: 10,
        sugo: "A port útköltsége (kisebb = jobb)",
        olvas: (e, sw) => portCfg(sw, e.interfesz).koltseg !== void 0 ? portCfg(sw, e.interfesz).koltseg : 10,
        ir: (e, v, sw) => {
          portCfg(sw, e.interfesz).koltseg = v;
        }
      },
      {
        nev: "internal-path-cost",
        tipus: "szam",
        min: 1,
        max: 2e8,
        alap: 10,
        sugo: "MSTP: a port útköltsége a régión belül (példányokban)",
        olvas: (e, sw) => portCfg(sw, e.interfesz).belsoKoltseg !== void 0 ? portCfg(sw, e.interfesz).belsoKoltseg : 10,
        ir: (e, v, sw) => {
          portCfg(sw, e.interfesz).belsoKoltseg = v;
        }
      },
      {
        nev: "priority",
        tipus: "hex",
        min: 0,
        max: 240,
        lepes: 16,
        alap: "0x80",
        sugo: "A port prioritása (hexa, 0x10 többszöröse; azonos költségnél kisebb = jobb)",
        olvas: (e, sw) => hexSzoveg(portCfg(sw, e.interfesz).portPrio !== void 0 ? portCfg(sw, e.interfesz).portPrio : 128),
        ir: (e, v, sw) => {
          portCfg(sw, e.interfesz).portPrio = v;
        }
      },
      {
        nev: "bpdu-guard",
        tipus: "bool",
        alap: false,
        sugo: "BPDU Guard: ha a portra BPDU érkezik, a port letiltódik (élporton a védelem a szabálytalan switch ellen)",
        olvas: (e, sw) => !!portCfg(sw, e.interfesz).bpduguard,
        ir: (e, v, sw) => {
          portCfg(sw, e.interfesz).bpduguard = v;
        }
      },
      KOMMENT,
      LETILTVA
    ],
    monitor: hidPortMonitor,
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "I", nev: "INACTIVE", fn: (e, sw) => e.letiltva || !hidKeres(sw, e.hid) || !fut4(sw, e.interfesz) },
      { betu: "H", nev: "HW-OFFLOAD", fn: (e, sw) => !e.letiltva && !!hidKeres(sw, e.hid) && fut4(sw, e.interfesz) && interfeszKeres(sw, e.interfesz).fajta === "ether" }
    ],
    oszlopok: [
      { cim: "INTERFACE", ertek: (e) => e.interfesz },
      { cim: "BRIDGE", ertek: (e) => e.hid },
      { cim: "HW", ertek: (e, sw) => interfeszKeres(sw, e.interfesz) && interfeszKeres(sw, e.interfesz).fajta === "ether" ? "yes" : "" },
      { cim: "PVID", ertek: (e) => String(e.pvid), jobbra: true },
      { cim: "PRIORITY", ertek: (e, sw) => hexSzoveg(portCfg(sw, e.interfesz).portPrio !== void 0 ? portCfg(sw, e.interfesz).portPrio : 128) },
      { cim: "PATH-COST", ertek: (e, sw) => String(portCfg(sw, e.interfesz).koltseg !== void 0 ? portCfg(sw, e.interfesz).koltseg : 10), jobbra: true },
      { cim: "INTERNAL-PATH-COST", ertek: (e, sw) => String(portCfg(sw, e.interfesz).belsoKoltseg !== void 0 ? portCfg(sw, e.interfesz).belsoKoltseg : 10), jobbra: true },
      { cim: "HORIZON", ertek: () => "none" }
    ],
    hozzaad(sw, ertekek2) {
      if (sw.hidPortok.some((hp2) => hp2.interfesz === ertekek2.interface)) return "failure: device already added as bridge port";
      const hp = ujHidPort(ertekek2.interface, ertekek2.bridge);
      sw.hidPortok.push(hp);
      return { elem: hp };
    },
    modosit(sw, e, ertekek2) {
      if (ertekek2.interface !== void 0 && ertekek2.interface !== e.interfesz && sw.hidPortok.some((hp) => hp.interfesz === ertekek2.interface)) {
        return "failure: device already added as bridge port";
      }
      return null;
    },
    torol(sw, e) {
      sw.hidPortok = sw.hidPortok.filter((x) => x !== e);
    },
    utana: (sw) => {
      sw.macTabla = [];
      stpUtana(sw);
    },
    reszletek(sw, e) {
      const c = portCfg(sw, e.interfesz);
      return [
        ["interface", e.interfesz],
        ["bridge", e.hid],
        ["priority", hexSzoveg(c.portPrio !== void 0 ? c.portPrio : 128)],
        ["path-cost", String(c.koltseg !== void 0 ? c.koltseg : 10)],
        ["internal-path-cost", String(c.belsoKoltseg !== void 0 ? c.belsoKoltseg : 10)],
        ["edge", { igen: "yes", nem: "no" }[c.edge] || "auto"],
        ["point-to-point", { p2p: "yes", osztott: "no" }[c.linkTipus] || "auto"],
        ["bpdu-guard", c.bpduguard ? "yes" : "no"],
        ["learn", "auto"],
        ["horizon", "none"],
        ["hw", "yes"],
        ["pvid", String(e.pvid)],
        ["frame-types", e.kerettipus],
        ["ingress-filtering", e.bemenetiSzures ? "yes" : "no"],
        ["unknown-unicast-flood", "yes"],
        ["unknown-multicast-flood", "yes"],
        ["broadcast-flood", "yes"],
        ["tag-stacking", "no"]
      ];
    }
  };
  function monitorSorok2(parok) {
    const szel = Math.max(...parok.map(([n]) => n.length));
    return parok.map(([n, v]) => `${n.padStart(szel + 2)}: ${v}`);
  }
  function foPeldany(sw) {
    return stpPeldanyok(sw).find((x) => x.kulcs === "c0" || x.kulcs === "m0");
  }
  function hidMonitor(sw, e) {
    const fut_ = !e.letiltva;
    const parok = [["state", fut_ ? "enabled" : "disabled"], ["current-mac-address", macSzoveg(e.mac)]];
    const pel = foPeldany(sw);
    if (sw.stp.mod === "none" || !pel || !pel.gyoker) {
      parok.push(["root-bridge", "yes"], ["root-bridge-id", hidAzon({ prio: sw.stp.prio, mac: e.mac })], ["root-path-cost", "0"], ["root-port", "none"]);
    } else {
      const gyoker2 = stpGyoker(sw, pel);
      parok.push(
        ["root-bridge", gyoker2 ? "yes" : "no"],
        ["root-bridge-id", hidAzon(pel.gyoker.root)],
        ["root-path-cost", String(pel.gyoker.cost)],
        ["root-port", gyoker2 ? "none" : pel.gyokerPort || "none"]
      );
    }
    const tagok = sw.hidPortok.filter((x) => x.hid === e.nev && !x.letiltva);
    parok.push(["port-count", String(tagok.length)]);
    if (pel && sw.stp.mod !== "none") {
      const kijelolt = tagok.filter((x) => {
        const pp = pel.portok.get(x.interfesz);
        return pp && pp.szerep === "kijelolt";
      }).length;
      parok.push(["designated-port-count", String(kijelolt)]);
    }
    parok.push(["fast-forward", "yes"]);
    return monitorSorok2(parok);
  }
  function hidPortMonitor(sw, e) {
    const p = sw.portok.find((x) => x.nev === e.interfesz);
    const pel = foPeldany(sw);
    const pp = pel && pel.portok.get(e.interfesz);
    const SZEREP3 = { gyoker: "root-port", kijelolt: "designated-port", alternativ: "alternate-port", tartalek: "backup-port", letiltva: "disabled-port" };
    const szerep = !p || e.letiltva || !pp ? "disabled-port" : SZEREP3[pp.szerep];
    const tovabbit2 = !!pp && pp.allapot === "fwd";
    const tanul = !!pp && (pp.allapot === "fwd" || pp.allapot === "lrn");
    const c = portCfg(sw, e.interfesz);
    const sorszam = p ? sw.portok.indexOf(p) + 1 : 0;
    return monitorSorok2([
      ["status", e.letiltva ? "disabled" : "in-bridge"],
      ["port-number", String(sorszam)],
      ["role", szerep],
      ["edge-port", p && pp && !e.letiltva && edgeMukodik(sw, p) ? "yes" : "no"],
      ["edge-port-discovery", c.edge === void 0 || c.edge === "auto" ? "yes" : "no"],
      ["point-to-point-port", c.linkTipus === "osztott" ? "no" : "yes"],
      ["external-fdb", "no"],
      ["sending-rstp", sw.stp.mod === "stp" ? "no" : "yes"],
      ["learning", tanul ? "yes" : "no"],
      ["forwarding", tovabbit2 ? "yes" : "no"]
    ]);
  }
  var mstiLista = {
    lista: true,
    nevMezo: "identifier",
    szekcio: "/interface bridge msti",
    elemek: (sw) => sw.stp.mstiK,
    tulajdonsagok: [
      { nev: "bridge", tipus: "hid", mezo: "hid", kotelezo: true, sugo: "Melyik bridge-hez tartozzon a példány" },
      { nev: "identifier", tipus: "szam", min: 1, max: 31, mezo: "id", kotelezo: true, sugo: "A példány azonosítója (1–31; a 0 a CIST, az mindig van)" },
      { nev: "vlan-mapping", tipus: "vlanLista", mezo: "vlanok", alap: "", sugo: "A példányhoz tartozó VLAN-ok (a többi VLAN a 0. példányban marad)" },
      {
        nev: "priority",
        tipus: "hex",
        min: 0,
        max: 61440,
        lepes: 4096,
        alap: "0x8000",
        sugo: "A bridge prioritása ebben a példányban (hexa, 0x1000 többszöröse)",
        olvas: (e) => hexSzoveg(e.prio),
        ir: (e, v) => {
          e.prio = v;
        }
      },
      KOMMENT
    ],
    zaszlok: [],
    oszlopok: [
      { cim: "BRIDGE", ertek: (e) => e.hid },
      { cim: "IDENTIFIER", ertek: (e) => String(e.id), jobbra: true },
      { cim: "VLAN-MAPPING", ertek: (e) => e.vlanok },
      { cim: "PRIORITY", ertek: (e) => hexSzoveg(e.prio) }
    ],
    hozzaad(sw, ertekek2) {
      if (ertekek2.identifier !== void 0 && sw.stp.mstiK.some((m2) => m2.id === ertekek2.identifier)) return "failure: such instance already exists";
      const m = { hid: "", id: 0, vlanok: "", prio: 32768, komment: "" };
      sw.stp.mstiK.push(m);
      return { elem: m };
    },
    modosit(sw, e, ertekek2) {
      if (ertekek2.identifier !== void 0 && ertekek2.identifier !== e.id && sw.stp.mstiK.some((m) => m.id === ertekek2.identifier)) return "failure: such instance already exists";
      return null;
    },
    torol(sw, e) {
      sw.stp.mstiK = sw.stp.mstiK.filter((x) => x !== e);
    },
    utana: stpUtana,
    reszletek(sw, e) {
      return [["bridge", e.hid], ["identifier", String(e.id)], ["vlan-mapping", e.vlanok], ["priority", hexSzoveg(e.prio)]];
    }
  };
  function vlanSorok(sw) {
    const ki = [...sw.hidVlanok];
    for (const hid of sw.hidak) {
      for (const v of ismertVlanok(sw, hid)) {
        const vanStatikus = sw.hidVlanok.some((s) => !s.letiltva && s.hid === hid.nev && sorVlanjai(s).includes(v));
        if (vanStatikus) continue;
        const dyn = dinamikusTagok(sw, hid, v);
        if (!dyn.length) continue;
        ki.push({ hid: hid.nev, vlanok: String(v), cimkezett: [], cimkezetlen: dyn, komment: "", letiltva: false, _dinamikus: true });
      }
    }
    return ki;
  }
  function aktualisTagok(sw, s) {
    const hid = hidKeres(sw, s.hid);
    if (!hid || s.letiltva) return { cimkezett: [], cimkezetlen: [] };
    const c = [];
    const u = [];
    for (const v of sorVlanjai(s)) {
      const t = tagsag(sw, hid, v, { csakAktiv: true });
      for (const n of t.cimkezett) if (!c.includes(n) && (s.cimkezett.includes(n) || s._dinamikus)) c.push(n);
      for (const n of t.cimkezetlen) if (!u.includes(n) && !c.includes(n)) u.push(n);
    }
    return { cimkezett: c, cimkezetlen: u };
  }
  var bridgeVlanLista = {
    lista: true,
    nevMezo: null,
    szekcio: "/interface bridge vlan",
    elemek: (sw) => vlanSorok(sw),
    tulajdonsagok: [
      { nev: "bridge", tipus: "hid", mezo: "hid", kotelezo: true, sugo: "Melyik bridge VLAN-táblájába kerüljön a sor" },
      { nev: "vlan-ids", tipus: "vlanLista", mezo: "vlanok", kotelezo: true, sugo: "A VLAN-azonosító(k): pl. 10, vagy 10,20, vagy 30-35" },
      { nev: "tagged", tipus: "interfeszLista", fajtak: ["ether", "bond", "bridge", "vlan"], mezo: "cimkezett", alap: [], sugo: "Címkézett tagok: ezeken a portokon 802.1Q-címkével megy a VLAN (trunk)" },
      { nev: "untagged", tipus: "interfeszLista", fajtak: ["ether", "bond", "bridge", "vlan"], mezo: "cimkezetlen", alap: [], sugo: "Címkézetlen tagok: ezeken címke nélkül megy ki a VLAN forgalma (access)" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "D", nev: "DYNAMIC", fn: (e) => !!e._dinamikus }
    ],
    oszlopok: [
      { cim: "BRIDGE", ertek: (e) => e.hid },
      { cim: "VLAN-IDS", ertek: (e) => e.vlanok, jobbra: true },
      { cim: "CURRENT-TAGGED", ertek: (e, sw) => aktualisTagok(sw, e).cimkezett },
      { cim: "CURRENT-UNTAGGED", ertek: (e, sw) => aktualisTagok(sw, e).cimkezetlen }
    ],
    hozzaad(sw, ertekek2) {
      const s = { hid: ertekek2.bridge, vlanok: ertekek2["vlan-ids"], cimkezett: [], cimkezetlen: [], komment: "", letiltva: false };
      sw.hidVlanok.push(s);
      return { elem: s };
    },
    torol(sw, e) {
      sw.hidVlanok = sw.hidVlanok.filter((x) => x !== e);
    },
    utana: (sw) => {
      sw.macTabla = [];
    },
    reszletek(sw, e) {
      const a = aktualisTagok(sw, e);
      return [
        ["bridge", e.hid],
        ["vlan-ids", e.vlanok],
        ["tagged", e.cimkezett.join(",")],
        ["untagged", e.cimkezetlen.join(",")],
        ["current-tagged", a.cimkezett.join(",")],
        ["current-untagged", a.cimkezetlen.join(",")]
      ];
    }
  };
  var bridgeHostLista = {
    lista: true,
    csakOlvas: true,
    nevMezo: null,
    szekcio: null,
    elemek: (sw) => {
      const sajat3 = sw.hidak.filter((h) => !h.letiltva).map((h) => ({ mac: h.mac, vlan: 0, port: h.nev, hid: h.nev, _helyi: true }));
      return [...sajat3, ...hidMacTabla(sw)];
    },
    tulajdonsagok: [],
    zaszlok: [
      { betu: "D", nev: "DYNAMIC", fn: (e) => !e._helyi },
      { betu: "L", nev: "LOCAL", fn: (e) => !!e._helyi }
    ],
    oszlopok: [
      { cim: "MAC-ADDRESS", ertek: (e) => macSzoveg(e.mac) },
      { cim: "VID", ertek: (e) => e.vlan ? String(e.vlan) : "", jobbra: true },
      { cim: "ON-INTERFACE", ertek: (e) => e.port },
      { cim: "BRIDGE", ertek: (e) => e.hid }
    ]
  };
  var vlanLista2 = {
    lista: true,
    nevMezo: "name",
    szekcio: "/interface vlan",
    elemek: (sw) => sw.vlanIfek,
    tulajdonsagok: [
      { nev: "name", tipus: "nev", mezo: "nev", sugo: "A VLAN-interfész neve" },
      { nev: "vlan-id", tipus: "szam", min: 1, max: 4094, mezo: "vlanId", kotelezo: true, sugo: "A VLAN azonosítója (ezt a címkét kapják a keretei)" },
      { nev: "interface", tipus: "interfesz", fajtak: ["ether", "bond", "bridge", "vlan"], mezo: "interfesz", kotelezo: true, sugo: "Melyik interfészen (pl. a bridge-en) legyen ez a VLAN" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "R", nev: "RUNNING", fn: (e, sw) => fut4(sw, e.nev) }
    ],
    oszlopok: [
      { cim: "NAME", ertek: (e) => e.nev },
      { cim: "MTU", ertek: () => "1500", jobbra: true },
      { cim: "ARP", ertek: () => "enabled" },
      { cim: "VLAN-ID", ertek: (e) => String(e.vlanId), jobbra: true },
      { cim: "INTERFACE", ertek: (e) => e.interfesz }
    ],
    hozzaad(sw, ertekek2) {
      let nev = ertekek2.name;
      if (!nev) for (let i = 1; !nev || interfeszKeres(sw, nev); i++) nev = `vlan${i}`;
      if (interfeszKeres(sw, nev)) return "failure: already have interface with such name";
      const v = { nev, vlanId: ertekek2["vlan-id"], interfesz: ertekek2.interface, komment: "", letiltva: false };
      sw.vlanIfek.push(v);
      return { elem: v };
    },
    modosit(sw, e, ertekek2) {
      if (ertekek2.name !== void 0 && ertekek2.name !== e.nev && interfeszKeres(sw, ertekek2.name)) return "failure: already have interface with such name";
      return null;
    },
    torol(sw, e) {
      sw.vlanIfek = sw.vlanIfek.filter((x) => x !== e);
    },
    utana: (sw) => {
      sw.macTabla = [];
    }
  };
  function halozatSz(e) {
    return ipSzoveg(halozatSzam(ipSzam(e.cim), e.hossz));
  }
  var ipAddressLista = {
    lista: true,
    nevMezo: null,
    szekcio: "/ip address",
    elemek: (sw) => sw.ipCimek,
    tulajdonsagok: [
      {
        nev: "address",
        tipus: "cim",
        kotelezo: true,
        sugo: "Az IP-cím előtaghosszal, pl. 192.168.99.2/24",
        olvas: (e) => `${e.cim}/${e.hossz}`,
        ir: (e, v) => {
          e.cim = v.cim;
          e.hossz = v.hossz;
        }
      },
      { nev: "network", tipus: "nev", olvas: (e) => halozatSz(e), csakOlvas: true, sugo: "A hálózat címe (a címből számolja ki)" },
      { nev: "interface", tipus: "interfesz", fajtak: ["ether", "bond", "bridge", "vlan"], mezo: "interfesz", kotelezo: true, sugo: "Melyik interfészen legyen a cím" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "I", nev: "INVALID", fn: (e, sw) => !e.letiltva && !l3Kapcsolat(sw, e.interfesz) && !interfeszKeres(sw, e.interfesz), csakHaVan: true },
      { betu: "D", nev: "DYNAMIC", fn: () => false }
    ],
    oszlopok: [
      { cim: "ADDRESS", ertek: (e) => `${e.cim}/${e.hossz}` },
      { cim: "NETWORK", ertek: (e) => halozatSz(e) },
      { cim: "INTERFACE", ertek: (e) => e.interfesz }
    ],
    hozzaad(sw, ertekek2) {
      const c = { cim: ertekek2.address.cim, hossz: ertekek2.address.hossz, interfesz: ertekek2.interface, komment: "", letiltva: false };
      sw.ipCimek.push(c);
      return { elem: c };
    },
    torol(sw, e) {
      sw.ipCimek = sw.ipCimek.filter((x) => x !== e);
    },
    exportExtra: (e) => [["network", halozatSz(e)]]
  };
  var identityBeall = {
    lista: false,
    szekcio: "/system identity",
    tulajdonsagok: [
      { nev: "name", tipus: "nev", sugo: "Az eszköz neve (ez látszik a promptban is)", olvas: (sw) => sw.hostname, ir: (sw, v) => {
        sw.hostname = v;
      }, alap: "MikroTik" }
    ]
  };
  var MENUFA = {
    nev: "",
    sugo: "A főmenü",
    almenuk: [
      {
        nev: "interface",
        sugo: "Interfészek: portok, bridge-ek, VLAN-interfészek",
        adat: interfaceLista,
        almenuk: [
          {
            nev: "bridge",
            sugo: "Bridge-ek: a portokat összekapcsoló „szoftveres switch” és beállításai",
            adat: bridgeLista,
            almenuk: [
              { nev: "host", sugo: "A bridge MAC-táblája: melyik MAC-cím melyik porton (és VLAN-ban) van", adat: bridgeHostLista, almenuk: [] },
              { nev: "port", sugo: "A bridge portjai és VLAN-beállításaik (PVID, kerettípus, bemeneti szűrés)", adat: bridgePortLista, almenuk: [] },
              { nev: "vlan", sugo: "A bridge VLAN-táblája: VLAN-onként a címkézett és címkézetlen tagok", adat: bridgeVlanLista, almenuk: [] },
              { nev: "msti", sugo: "MSTP-példányok: melyik VLAN-ok tartoznak az egyes feszítőfákhoz", adat: mstiLista, almenuk: [] }
            ]
          },
          { nev: "bonding", sugo: "Bonding (link-aggregáció): több fizikai port egyetlen logikai linkként – LACP, statikus, active-backup", adat: bondLista, almenuk: [] },
          { nev: "vlan", sugo: "VLAN-interfészek: a switch saját „lába” egy VLAN-ban (pl. a kezelő IP-címhez)", adat: vlanLista2, almenuk: [] }
        ]
      },
      {
        nev: "ip",
        sugo: "IP-beállítások",
        almenuk: [
          { nev: "address", sugo: "Az eszköz saját IP-címei", adat: ipAddressLista, almenuk: [] }
        ]
      },
      {
        nev: "system",
        sugo: "Rendszerbeállítások",
        almenuk: [
          { nev: "identity", sugo: "Az eszköz neve (identity)", adat: identityBeall, almenuk: [] }
        ]
      }
    ]
  };
  function szulokBeallit(fa) {
    (function szulok(cs, szulo, ut) {
      cs.szulo = szulo;
      cs.ut = ut;
      for (const a of cs.almenuk) szulok(a, cs, [...ut, a.nev]);
    })(fa, null, []);
  }
  szulokBeallit(MENUFA);
  function menuUtbol(ut, fa = MENUFA) {
    let cs = fa;
    for (const n of ut) {
      cs = cs.almenuk.find((a) => a.nev === n);
      if (!cs) return null;
    }
    return cs;
  }
  var EXPORT_SORREND = [
    ["interface", "bridge"],
    ["interface", "ethernet"],
    ["interface", "bonding"],
    ["interface", "vlan"],
    ["interface", "bridge", "port"],
    ["interface", "bridge", "msti"],
    ["interface", "bridge", "vlan"],
    ["ip", "address"],
    ["ip", "route"],
    ["system", "identity"]
  ];

  // src/modell/mikrotik-router.js
  var MT_ROUTER_MODELL = "RB5009UG+S+";
  function ujMtRouter(b = {}) {
    const hostname = b.hostname || "MikroTik";
    const r = ujRouter4331({ hostname });
    const portok = [];
    for (let i = 1; i <= 8; i++) portok.push(ujRouterPort(`mt:${hostname}`, "ether", String(i), `ether${i}`, `ether${i}`));
    portok.push(ujRouterPort(`mt:${hostname}`, "sfp-sfpplus", "1", "sfp-sfpplus1", "sfp-sfpplus1"));
    const lo = ujRouterPort(`mt:${hostname}`, "Loopback", "0", "lo", "lo");
    lo.fent = true;
    portok.push(lo);
    for (const p of portok) {
      p.leallitva = false;
      p.komment = "";
    }
    Object.assign(r, {
      gyarto: "mikrotik",
      modell: MT_ROUTER_MODELL,
      felhasznalo: "admin",
      portok,
      mac: portok[0].mac,
      // A switch-menük (interface lista) közös kódja miatt: a routeren nincs bridge és VLAN-interfész.
      hidak: [],
      hidPortok: [],
      hidVlanok: [],
      vlanIfek: [],
      macTabla: [],
      /** @type {MtIpCim[]} /ip address */
      ipCimek: [],
      /** /ip route (statikus): { dst: '192.168.20.0/24', gateway: '10.0.0.2' | interfész, komment, letiltva } */
      mtUtak: [],
      /** /ip firewall address-list: { lista, cim, hossz, komment, letiltva, ido } */
      cimListak: [],
      /** /routing bgp instance: { nev, as, routerId, komment, letiltva } */
      bgpPeldanyok: [],
      /** /routing bgp connection: { nev, peldany, as, remoteCim, remoteAs, szerep, halozatLista, komment, letiltva } */
      bgpKapcsolatok: [],
      /** /routing filter rule: { lanc, szabaly, komment, letiltva } */
      mtRoutingSzurok: [],
      /** /ip firewall filter: a tűzfalszabályok sorrendben (leírás: mag/tuzfal.js, menük: gyartok/routeros/menuk-tuzfal.js) */
      mtSzurok: [],
      /** /interface list: { nev, komment, letiltva } (a beépített all, none … nincs benne) */
      ifListak: [],
      /** /interface list member: { lista, interfesz, komment, letiltva } */
      ifListaTagok: [],
      /** /log: { ido, temak, uzenet } */
      mtNaplo: [],
      /** /ip service: { nev, port, letiltva, cimek } – a router saját szolgáltatásai (gyárilag mind engedélyezett) */
      mtSzolgaltatasok: Object.entries(MT_SZOLGALTATASOK).map(([nev, port3]) => ({ nev, port: port3, letiltva: false, cimek: "" }))
    });
    return r;
  }
  function mtCimSzinkron(r) {
    const valtozott9 = [];
    for (const p of r.portok) {
      const c = r.ipCimek.find((x) => x.interfesz === p.nev && !x.letiltva);
      const ip = c ? c.cim : "";
      const maszk = c ? maszkSzoveg(c.hossz) : "";
      if (p.ip !== ip || p.maszk !== maszk) {
        p.ip = ip;
        p.maszk = maszk;
        for (const k of Object.keys(r.arpTabla)) if (r.arpTabla[k].port === p.nev) delete r.arpTabla[k];
        valtozott9.push(p);
      }
    }
    return valtozott9;
  }
  function mtRouterMentes(r) {
    const m = JSON.parse(JSON.stringify({
      hostname: r.hostname,
      ipCimek: r.ipCimek,
      mtUtak: r.mtUtak,
      cimListak: r.cimListak,
      bgpPeldanyok: r.bgpPeldanyok,
      bgpKapcsolatok: r.bgpKapcsolatok,
      mtRoutingSzurok: r.mtRoutingSzurok
    }));
    m.portok = r.portok.map((p) => ({ nev: p.nev, leallitva: p.leallitva, komment: p.komment }));
    return m;
  }
  function mtRouterVisszaallit(r, m) {
    r.hostname = m.hostname;
    r.ipCimek = m.ipCimek;
    r.mtUtak = m.mtUtak || [];
    mtUtSzinkron(r);
    r.cimListak = m.cimListak;
    r.bgpPeldanyok = m.bgpPeldanyok;
    r.bgpKapcsolatok = m.bgpKapcsolatok;
    r.mtRoutingSzurok = m.mtRoutingSzurok || [];
    const valtozott9 = [];
    for (const mp of m.portok) {
      const p = r.portok.find((x) => x.nev === mp.nev);
      p.komment = mp.komment;
      if (p.leallitva !== mp.leallitva) {
        p.leallitva = mp.leallitva;
        valtozott9.push(p);
      }
    }
    mtCimSzinkron(r);
    return valtozott9;
  }

  // src/gyartok/routeros/menuk-tuzfal.js
  var most9 = (r) => r.halozat ? r.halozat.ora.ido : 0;
  function valtozott8(r) {
    if (r.halozat) r.halozat.esemeny({ tipus: "allapot" });
  }
  function negalas(v) {
    return v.startsWith("!") ? { neg: true, v: v.slice(1) } : { neg: false, v };
  }
  var hibas = (t) => ({ ok: false, hiba: `invalid value for argument ${t.nev}` });
  var nemIlleszkedik = (t) => ({ ok: false, hiba: `input does not match any value of ${t.nev}` });
  function feltetel2(nev, mezo, sugo3, elemez, extra = {}) {
    return {
      nev,
      tipus: "feltetel",
      sugo: sugo3,
      olvas: (e) => e[mezo] ? e[mezo].szoveg : "",
      ir: (e, v) => {
        e[mezo] = v === null ? null : v;
      },
      elemez(v, sw, t) {
        if (v === "") return { ok: true, ertek: null };
        const { neg, v: m } = negalas(v);
        const r = elemez(m, sw, t);
        if (!r.ok) return r;
        return { ok: true, ertek: { neg, ...r.ertek, szoveg: v } };
      },
      ...extra
    };
  }
  var PROTOKOLLOK2 = ["tcp", "udp", "icmp", "ospf", "gre", "igmp", "ipsec-esp", "ipsec-ah", "pim", "vrrp"];
  var PROTO_SUGO2 = { tcp: "TCP", udp: "UDP", icmp: "ICMP (ping …)", ospf: "OSPF", gre: "GRE-alagút" };
  function protokollElemez(v, sw, t) {
    if (/^\d+$/.test(v)) {
      const n = Number(v);
      if (n > 255) return hibas(t);
      const nev = Object.keys(PROTO_SZAM).find((k) => PROTO_SZAM[k] === n);
      return { ok: true, ertek: { ertek: nev || v } };
    }
    return PROTOKOLLOK2.includes(v) ? { ok: true, ertek: { ertek: v } } : nemIlleszkedik(t);
  }
  function cimElemez(v, sw, t) {
    const tart = /^(\d+\.\d+\.\d+\.\d+)-(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    if (tart) {
      const a = ipSzam(tart[1]);
      const b = ipSzam(tart[2]);
      if (a === null || b === null || a > b) return hibas(t);
      return { ok: true, ertek: { tol: a, ig: b } };
    }
    const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d{1,2}))?$/.exec(v);
    const n = m && ipSzam(m[1]);
    const hossz = m && m[2] !== void 0 ? Number(m[2]) : 32;
    if (!m || n === null || hossz > 32) return hibas(t);
    const maszk = hossz === 0 ? 0 : 4294967295 << 32 - hossz >>> 0;
    return { ok: true, ertek: { cim: (n & maszk) >>> 0, hossz } };
  }
  function portElemez(v, sw, t) {
    const tartomanyok = [];
    for (const resz of v.split(",")) {
      const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(resz);
      if (!m) return hibas(t);
      const a = Number(m[1]);
      const b = m[2] !== void 0 ? Number(m[2]) : a;
      if (a > 65535 || b > 65535 || a > b) return hibas(t);
      tartomanyok.push({ tol: a, ig: b });
    }
    return { ok: true, ertek: { tartomanyok } };
  }
  function interfeszElemez2(v, sw, t) {
    return interfeszKeres(sw, v) ? { ok: true, ertek: { ertek: v } } : nemIlleszkedik(t);
  }
  function ifListaElemez(v, sw, t) {
    return BEEPITETT_LISTAK.includes(v) || (sw.ifListak || []).some((l) => l.nev === v) ? { ok: true, ertek: { ertek: v } } : nemIlleszkedik(t);
  }
  function cimListaElemez(v, sw, t) {
    return v === "" ? hibas(t) : { ok: true, ertek: { ertek: v } };
  }
  var ALLAPOTOK2 = ["established", "invalid", "new", "related", "untracked"];
  function allapotElemez(v, sw, t) {
    const ertekek2 = v.split(",");
    if (!ertekek2.every((x) => ALLAPOTOK2.includes(x))) return nemIlleszkedik(t);
    return { ok: true, ertek: { ertekek: ertekek2 } };
  }
  function natAllapotElemez(v, sw, t) {
    const ertekek2 = v.split(",");
    if (!ertekek2.every((x) => ["srcnat", "dstnat"].includes(x))) return nemIlleszkedik(t);
    return { ok: true, ertek: { ertekek: ertekek2 } };
  }
  var ifLehetosegek = (sw) => [
    ...sw.portok.map((p) => ({ nev: p.nev, sugo: "port" })),
    ...(sw.hidak || []).map((h) => ({ nev: h.nev, sugo: "bridge" })),
    ...(sw.vlanIfek || []).map((v) => ({ nev: v.nev, sugo: "vlan" }))
  ];
  var listaLehetosegek = (sw) => [
    ...BEEPITETT_LISTAK.map((n) => ({ nev: n, sugo: "beépített lista" })),
    ...(sw.ifListak || []).map((l) => ({ nev: l.nev, sugo: "interfészlista" }))
  ];
  var cimListaLehetosegek = (sw) => [...new Set((sw.cimListak || []).map((c) => c.lista))].map((n) => ({ nev: n, sugo: "címlista" }));
  var AKCIOK = ["accept", "drop", "reject", "jump", "return", "log", "passthrough"];
  var AKCIO_SUGO = {
    accept: "átengedi (a döntés végleges)",
    drop: "csendben eldobja",
    reject: "eldobja, és visszaszól a feladónak (ICMP-üzenet vagy TCP RST)",
    jump: "átugrik egy saját láncba (jump-target)",
    return: "visszatér a hívó láncba",
    log: "csak naplóz, és megy tovább a következő szabályra",
    passthrough: "csak számol, és megy tovább"
  };
  var lancTulajdonsag = (nev, mezo, sugo3, kotelezo = false) => ({
    nev,
    tipus: "lanc",
    mezo,
    kotelezo,
    sugo: sugo3,
    forma: "a lánc neve: input, forward, output vagy egy saját lánc",
    elemez(v, sw, t) {
      return /^[A-Za-z0-9_.-]+$/.test(v) ? { ok: true, ertek: v } : hibas(t);
    },
    lehetosegek: (sw) => [
      { nev: "forward", sugo: "átmenő forgalom (a router továbbítja)" },
      { nev: "input", sugo: "a routernek szóló forgalom" },
      { nev: "output", sugo: "a router által küldött forgalom" },
      ...[...new Set((sw.mtSzurok || []).map((s) => s.lanc).filter((l) => !["input", "forward", "output"].includes(l)))].map((l) => ({ nev: l, sugo: "saját lánc" }))
    ]
  });
  var SZABALY_TULAJDONSAGOK = [
    lancTulajdonsag("chain", "lanc", "Melyik láncba kerüljön: input, forward, output, vagy egy saját lánc neve", true),
    { nev: "action", tipus: "enum", ertekek: AKCIOK, mezo: "muvelet", alap: "accept", sugo: "Mit tegyen az illeszkedő csomaggal", ertekSugo: AKCIO_SUGO },
    { ...lancTulajdonsag("jump-target", "ugrasCel", "Melyik láncba ugorjon (action=jump)"), alap: "" },
    {
      nev: "reject-with",
      tipus: "enum",
      ertekek: Object.keys(ELUTASITAS),
      mezo: "elutasitas",
      alap: "",
      sugo: "reject esetén a válasz fajtája",
      ertekSugo: { "icmp-admin-prohibited": "ICMP „tiltva” (3/13)", "icmp-network-unreachable": "ICMP „hálózat nem elérhető” (az alapérték)", "tcp-reset": "TCP RST (csak TCP-nél)" }
    },
    feltetel2(
      "connection-state",
      "allapot",
      "A kapcsolat állapota: new, established, related, invalid, untracked (vesszővel több is)",
      allapotElemez,
      { lehetosegek: () => ALLAPOTOK2.map((a) => ({ nev: a, sugo: { new: "új kapcsolat", established: "ismert, élő kapcsolat", related: "egy ismert kapcsolathoz tartozó (pl. ICMP-hiba)", invalid: "semmihez sem illő, érvénytelen", untracked: "követés nélküli" }[a] })) }
    ),
    feltetel2("connection-nat-state", "natAllapot", "NAT-állapot: srcnat, dstnat (a szimulátorban nincs NAT, így egyik sem)", natAllapotElemez),
    feltetel2(
      "protocol",
      "protokoll",
      "Protokoll (tcp, udp, icmp … vagy szám)",
      protokollElemez,
      { lehetosegek: () => PROTOKOLLOK2.map((p) => ({ nev: p, sugo: PROTO_SUGO2[p] || p })) }
    ),
    feltetel2("src-address", "srcCim", "A feladó címe, hálózata vagy tartománya (pl. 192.168.20.0/24)", cimElemez, { forma: "cím, cím/előtag vagy cím-cím; ! = nem" }),
    feltetel2("dst-address", "dstCim", "A címzett címe, hálózata vagy tartománya", cimElemez, { forma: "cím, cím/előtag vagy cím-cím; ! = nem" }),
    feltetel2("src-address-list", "srcLista", "A feladó benne van-e egy címlistában (/ip firewall address-list)", cimListaElemez, { lehetosegek: cimListaLehetosegek }),
    feltetel2("dst-address-list", "dstLista", "A címzett benne van-e egy címlistában", cimListaElemez, { lehetosegek: cimListaLehetosegek }),
    feltetel2("in-interface", "beIf", "Melyik interfészen érkezett", interfeszElemez2, { lehetosegek: ifLehetosegek }),
    feltetel2("in-interface-list", "beIfLista", "Melyik interfészlistába tartozó interfészen érkezett", ifListaElemez, { lehetosegek: listaLehetosegek }),
    feltetel2("out-interface", "kiIf", "Melyik interfészen távozik", interfeszElemez2, { lehetosegek: ifLehetosegek }),
    feltetel2("out-interface-list", "kiIfLista", "Melyik interfészlistába tartozó interfészen távozik", ifListaElemez, { lehetosegek: listaLehetosegek }),
    feltetel2("src-port", "srcPort", "A forrásport(ok) (tcp/udp), pl. 1024-65535", portElemez, { forma: "port, port,port vagy port-port; ! = nem" }),
    feltetel2("dst-port", "dstPort", "A célport(ok) (tcp/udp), pl. 80,443", portElemez, { forma: "port, port,port vagy port-port; ! = nem" }),
    {
      nev: "icmp-options",
      tipus: "icmp",
      sugo: "ICMP-típus és -kód, pl. 8:0 (ping-kérés)",
      forma: "típus[:kód], pl. 8:0",
      olvas: (e) => e.icmpOpciok ? e.icmpOpciok.szoveg : "",
      ir: (e, v) => {
        e.icmpOpciok = v;
      },
      elemez(v, sw, t) {
        if (v === "") return { ok: true, ertek: null };
        const m = /^(\d{1,3})(?::(\d{1,3}))?$/.exec(v);
        if (!m) return hibas(t);
        return { ok: true, ertek: { tipus: Number(m[1]), kod: m[2] === void 0 ? null : Number(m[2]), szoveg: v } };
      }
    },
    { nev: "log", tipus: "bool", mezo: "naplo", alap: false, sugo: "Naplózza-e az illeszkedő csomagokat (/log print)" },
    { nev: "log-prefix", tipus: "szoveg", mezo: "naploElotag", alap: "", sugo: "A naplóbejegyzés előtagja (pl. SZERVER-DROP)" },
    {
      nev: "place-before",
      tipus: "szam",
      min: 0,
      max: 99999,
      sugo: "Hová kerüljön: ennek a (print szerinti) sorszámú szabálynak az elé",
      olvas: () => "",
      ir: () => {
      },
      csakAdd: true
    },
    KOMMENT,
    LETILTVA
  ];
  function ujSzabaly() {
    return {
      lanc: "",
      muvelet: "accept",
      ugrasCel: "",
      elutasitas: "",
      allapot: null,
      natAllapot: null,
      protokoll: null,
      srcCim: null,
      dstCim: null,
      srcLista: null,
      dstLista: null,
      beIf: null,
      beIfLista: null,
      kiIf: null,
      kiIfLista: null,
      srcPort: null,
      dstPort: null,
      icmpOpciok: null,
      naplo: false,
      naploElotag: "",
      komment: "",
      letiltva: false,
      bajt: 0,
      csomag: 0
    };
  }
  function ervenytelen(sz) {
    if (sz.muvelet === "jump" && !sz.ugrasCel) return true;
    if ((sz.srcPort || sz.dstPort) && !(sz.protokoll && ["tcp", "udp"].includes(sz.protokoll.ertek) && !sz.protokoll.neg)) return true;
    return false;
  }
  var kiirando = SZABALY_TULAJDONSAGOK.filter((t) => !["comment", "disabled", "place-before"].includes(t.nev));
  function szabalyParok(sz) {
    const parok = [];
    for (const t of kiirando) {
      let v;
      if (t.olvas) v = t.olvas(sz);
      else v = sz[t.mezo];
      if (t.tipus === "bool") {
        if (!v) continue;
        v = "yes";
      }
      if (v === "" || v === null || v === void 0) continue;
      if (t.nev === "reject-with" && sz.muvelet !== "reject") continue;
      parok.push([t.nev, String(v)]);
    }
    return parok;
  }
  function ezres(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }
  var filterLista = {
    lista: true,
    nevMezo: null,
    szekcio: "/ip firewall filter",
    reszletesKiiras: true,
    mozgathato: true,
    elemek: (r) => r.mtSzurok,
    tulajdonsagok: SZABALY_TULAJDONSAGOK,
    zaszlok: [
      { betu: "X", nev: "disabled", fn: (e) => e.letiltva, csoport: 0 },
      { betu: "I", nev: "invalid", fn: (e) => ervenytelen(e), csoport: 0 },
      { betu: "D", nev: "dynamic", fn: () => false, csoport: 1 }
    ],
    reszletesFejlec: "Flags: X - disabled, I - invalid; D - dynamic ",
    mindigFejlec: true,
    hozzaad(r, ertekek2) {
      const sz = ujSzabaly();
      const hely = ertekek2["place-before"];
      if (hely === void 0 || hely >= r.mtSzurok.length) r.mtSzurok.push(sz);
      else r.mtSzurok.splice(hely, 0, sz);
      return { elem: sz };
    },
    torol(r, e) {
      r.mtSzurok = r.mtSzurok.filter((x) => x !== e);
    },
    mozgat(r, elemek, cel) {
      const marad = r.mtSzurok.filter((x) => !elemek.includes(x));
      const hely = cel ? marad.indexOf(cel) : marad.length;
      marad.splice(hely < 0 ? marad.length : hely, 0, ...elemek);
      r.mtSzurok = marad;
    },
    szamlalokNullaz(r) {
      for (const s of r.mtSzurok) {
        s.bajt = 0;
        s.csomag = 0;
      }
    },
    utana: valtozott8,
    reszletek: (r, e) => szabalyParok(e),
    /** print stats: lánc, művelet, bájt, csomag */
    statisztika(r, adat) {
      const elemek = adat.elemek(r);
      const szamok = adat.eredetiSorszam ? elemek.map((e) => adat.eredetiSorszam(e)) : elemek.map((e, i) => i);
      const sor2 = (a, b, c, d, e) => `${a.padStart(3)}    ${b.padEnd(9)}${c.padEnd(9)}${d.padStart(7)}${e.padStart(9)}`;
      const ki = ["Flags: X - disabled, I - invalid; D - dynamic ", sor2("#", "CHAIN", "ACTION", "BYTES", "PACKETS")];
      elemek.forEach((e, i) => {
        if (e.komment) ki.push(`${String(szamok[i]).padStart(3)}    ;;; ${e.komment}`);
        ki.push(sor2(e.komment ? "" : String(szamok[i]), e.lanc, e.muvelet, ezres(e.bajt || 0), ezres(e.csomag || 0)));
      });
      return ki;
    }
  };
  function vegpont(e, melyik) {
    const cim2 = melyik === "forras" ? e.forras : e.cel;
    if (e.proto === "icmp") return cim2;
    return `${cim2}:${melyik === "forras" ? e.forrasPort : e.celPort}`;
  }
  var TCP_ALLAPOT = { "syn-sent": "syn-sent", "syn-received": "syn-received", established: "established", "fin-wait": "fin-wait", "time-wait": "time-wait", close: "close" };
  var connectionLista = {
    lista: true,
    csakOlvas: true,
    nevMezo: null,
    szekcio: null,
    /** A TIMEOUT oszlophoz a hátralévő idő az elemhez kerül (a táblázat oszlopa csak az elemet kapja). */
    elemek: (r) => {
      const ido2 = most9(r);
      return (r.halozat ? ctLista(r.halozat, r) : []).map((e) => ({ ...e, _hatra: Math.floor(Math.max(0, e.lejar - ido2) / 1e3) * 1e3 }));
    },
    tulajdonsagok: [
      { nev: "protocol", tipus: "nev", olvas: (e) => e.proto, csakOlvas: true, sugo: "Protokoll" },
      { nev: "src-address", tipus: "nev", olvas: (e) => vegpont(e, "forras"), csakOlvas: true, sugo: "A kezdeményező címe (és portja)" },
      { nev: "dst-address", tipus: "nev", olvas: (e) => vegpont(e, "cel"), csakOlvas: true, sugo: "A címzett címe (és portja)" },
      { nev: "tcp-state", tipus: "nev", olvas: (e) => TCP_ALLAPOT[e.tcpAllapot] || "", csakOlvas: true, sugo: "A TCP-kapcsolat állapota" }
    ],
    zaszlok: [
      { betu: "E", nev: "EXPECTED", fn: () => false, csoport: 0 },
      { betu: "S", nev: "SEEN-REPLY", fn: (e) => e.valaszJott, csoport: 1 },
      { betu: "A", nev: "ASSURED", fn: (e) => e.valaszJott && (e.proto !== "tcp" || e.tcpAllapot === "established" || e.tcpAllapot === "fin-wait"), csoport: 2 },
      { betu: "C", nev: "CONFIRMED", fn: () => true, csoport: 3 }
    ],
    oszlopok: [
      { cim: "PROTOCOL", ertek: (e) => e.proto },
      { cim: "SRC-ADDRESS", ertek: (e) => vegpont(e, "forras") },
      { cim: "DST-ADDRESS", ertek: (e) => vegpont(e, "cel") },
      { cim: "TCP-STATE", ertek: (e) => TCP_ALLAPOT[e.tcpAllapot] || "" },
      { cim: "TIMEOUT", ertek: (e) => rosIdo(e._hatra) },
      { cim: "ORIG-PACKETS", ertek: (e) => String(e.csomagOda), jobbra: true },
      { cim: "REPL-PACKETS", ertek: (e) => String(e.csomagVissza), jobbra: true }
    ],
    reszletek: (r, e) => [
      ["protocol", e.proto],
      ["src-address", vegpont(e, "forras")],
      ["dst-address", vegpont(e, "cel")],
      ...e.tcpAllapot ? [["tcp-state", TCP_ALLAPOT[e.tcpAllapot]]] : [],
      ["timeout", rosIdo(e._hatra)],
      ["orig-packets", String(e.csomagOda)],
      ["orig-bytes", String(e.bajtOda)],
      ["repl-packets", String(e.csomagVissza)],
      ["repl-bytes", String(e.bajtVissza)]
    ]
  };
  var ifListaMenu = {
    lista: true,
    nevMezo: "name",
    szekcio: "/interface list",
    elemek: (r) => [
      ...BEEPITETT_LISTAK.map((n) => ({ nev: n, komment: "", letiltva: false, _dinamikus: true, _beepitett: true })),
      ...r.ifListak
    ],
    dinamikusSzamNelkul: false,
    tulajdonsagok: [
      { nev: "name", tipus: "nev", mezo: "nev", kotelezo: true, sugo: "A lista neve (pl. WAN, LAN, BELSO)" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "D", nev: "DYNAMIC", fn: (e) => !!e._dinamikus },
      { betu: "B", nev: "BUILTIN", fn: (e) => !!e._beepitett }
    ],
    oszlopok: [{ cim: "NAME", ertek: (e) => e.nev }],
    hozzaad(r, ertekek2) {
      if (BEEPITETT_LISTAK.includes(ertekek2.name) || r.ifListak.some((l2) => l2.nev === ertekek2.name)) return "failure: list with such name already exists";
      const l = { nev: ertekek2.name, komment: "", letiltva: false };
      r.ifListak.push(l);
      return { elem: l };
    },
    torol(r, e) {
      r.ifListak = r.ifListak.filter((x) => x !== e);
      r.ifListaTagok = r.ifListaTagok.filter((t) => t.lista !== e.nev);
    },
    utana: valtozott8
  };
  var ifListaTagMenu = {
    lista: true,
    nevMezo: null,
    szekcio: "/interface list member",
    elemek: (r) => r.ifListaTagok,
    tulajdonsagok: [
      {
        nev: "list",
        tipus: "iflista",
        mezo: "lista",
        kotelezo: true,
        sugo: "Melyik listába",
        elemez: (v, sw, t) => (sw.ifListak || []).some((l) => l.nev === v) ? { ok: true, ertek: v } : nemIlleszkedik(t),
        lehetosegek: (sw) => (sw.ifListak || []).map((l) => ({ nev: l.nev, sugo: "interfészlista" }))
      },
      { nev: "interface", tipus: "interfesz", mezo: "interfesz", kotelezo: true, sugo: "Melyik interfész" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "D", nev: "DYNAMIC", fn: () => false }
    ],
    oszlopok: [{ cim: "LIST", ertek: (e) => e.lista }, { cim: "INTERFACE", ertek: (e) => e.interfesz }],
    hozzaad(r, ertekek2) {
      if (r.ifListaTagok.some((t2) => t2.lista === ertekek2.list && t2.interfesz === ertekek2.interface)) return "failure: already have such entry";
      const t = { lista: "", interfesz: "", komment: "", letiltva: false };
      r.ifListaTagok.push(t);
      return { elem: t };
    },
    torol(r, e) {
      r.ifListaTagok = r.ifListaTagok.filter((x) => x !== e);
    },
    utana: valtozott8
  };
  function cimekElemez(v, sw, t) {
    if (v === "") return { ok: true, ertek: "" };
    const reszek = v.split(",");
    for (const r of reszek) {
      const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d{1,2}))?$/.exec(r);
      if (!m || ipSzam(m[1]) === null || m[2] !== void 0 && Number(m[2]) > 32) return hibas(t);
    }
    return { ok: true, ertek: reszek.map((r) => {
      const [c, h] = r.split("/");
      const hossz = h === void 0 ? 32 : Number(h);
      const maszk = hossz === 0 ? 0 : 4294967295 << 32 - hossz >>> 0;
      return `${ipSzoveg((ipSzam(c) & maszk) >>> 0)}/${hossz}`;
    }).join(",") };
  }
  var serviceLista = {
    lista: true,
    nincsAdd: true,
    nevMezo: "name",
    szekcio: null,
    elemek: (r) => r.mtSzolgaltatasok || [],
    tulajdonsagok: [
      { nev: "name", tipus: "nev", mezo: "nev", csakOlvas: true, sugo: "A szolgáltatás neve" },
      { nev: "port", tipus: "szam", min: 1, max: 65535, mezo: "port", sugo: "A port, amin a router figyel" },
      { nev: "address", tipus: "cimek", mezo: "cimek", sugo: "Csak ezekről a címekről/hálózatokról lehet kapcsolódni (üres = bárhonnan)", elemez: cimekElemez, forma: "cím/előtag vesszővel elválasztva, pl. 192.168.10.10/32" },
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva },
      { betu: "I", nev: "INVALID", fn: () => false }
    ],
    oszlopok: [
      { cim: "NAME", ertek: (e) => e.nev },
      { cim: "PORT", ertek: (e) => String(e.port), jobbra: true },
      { cim: "ADDRESS", ertek: (e) => e.cimek || "" },
      { cim: "VRF", ertek: () => "main" }
    ],
    /** Az export csak a gyáritól eltérő beállításokat írja (set telnet disabled=yes …). */
    exportSorok(r) {
      return (r.mtSzolgaltatasok || []).filter((s) => s.letiltva || s.cimek).map((s) => {
        const p = [];
        if (s.cimek) p.push(`address=${s.cimek}`);
        if (s.letiltva) p.push("disabled=yes");
        return `set ${s.nev} ${p.join(" ")}`;
      });
    },
    utana: valtozott8
  };
  var k2 = (n) => String(n).padStart(2, "0");
  function oraPerc(ido2) {
    const d = new Date(Date.UTC(1970, 0, 2) + (ido2 || 0));
    return `${k2(d.getUTCHours())}:${k2(d.getUTCMinutes())}:${k2(d.getUTCSeconds())}`;
  }
  var logMenu = {
    lista: true,
    csakOlvas: true,
    nevMezo: null,
    szekcio: null,
    elemek: (r) => r.mtNaplo || [],
    tulajdonsagok: [],
    szuroMezok: [
      { nev: "message", tipus: "nev", olvas: (e) => e.uzenet },
      { nev: "topics", tipus: "nev", olvas: (e) => e.temak }
    ],
    zaszlok: [],
    oszlopok: [],
    sajatPrint(r, { feltetelek }) {
      if (typeof feltetelek === "string") return [feltetelek];
      const lista7 = (r.mtNaplo || []).filter((e) => !feltetelek || feltetelek(e));
      return lista7.map((e) => ` ${oraPerc(e.ido)} ${e.temak} ${e.uzenet}`);
    }
  };

  // src/gyartok/routeros/menuk-router.js
  function routerValtozott(r) {
    mtCimSzinkron(r);
    bgpValtozott(r);
    if (r.halozat) r.halozat.esemeny({ tipus: "allapot" });
  }
  function rosIdo(ms) {
    const n = Math.max(0, Math.round(ms));
    const d = Math.floor(n / 864e5);
    const h = Math.floor(n / 36e5) % 24;
    const m = Math.floor(n / 6e4) % 60;
    const s = Math.floor(n / 1e3) % 60;
    const e = n % 1e3;
    const r = `${d ? `${d}d` : ""}${h ? `${h}h` : ""}${m ? `${m}m` : ""}${s ? `${s}s` : ""}${e ? `${e}ms` : ""}`;
    return r || "0s";
  }
  var k22 = (n) => String(n).padStart(2, "0");
  function rosDatum(ido2) {
    const d = new Date(Date.UTC(1970, 0, 2) + (ido2 || 0));
    return `${d.getUTCFullYear()}-${k22(d.getUTCMonth() + 1)}-${k22(d.getUTCDate())} ${k22(d.getUTCHours())}:${k22(d.getUTCMinutes())}:${k22(d.getUTCSeconds())}`;
  }
  function most10(r) {
    return r.halozat ? r.halozat.ora.ido : 0;
  }
  function cimIr2(c, hossz) {
    return hossz === 32 ? c : `${c}/${hossz}`;
  }
  var routerIpAddress = {
    ...ipAddressLista,
    tulajdonsagok: ipAddressLista.tulajdonsagok.map((t) => t.nev === "interface" ? { ...t, fajtak: ["ether", "bond"] } : t),
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "D", nev: "DYNAMIC", fn: () => false }
    ],
    utana: routerValtozott
  };
  function utvonalSorok(r) {
    const sorok2 = [];
    for (const e of tabla4(r)) {
      if (e.kod !== "C") continue;
      const port3 = e.utak[0].port;
      const p = l3Portok(r).find((x) => x.nev === port3);
      sorok2.push({ dst: `${ipSzoveg(e.halozat)}/${e.hossz}`, gw: port3, tav: 0, aktiv: true, fajta: "c", _dinamikus: true, port: port3, helyi: p ? p.ip : "" });
    }
    for (const b of bgpTabla(r)) {
      for (const u of b.utak) {
        if (u.honnan === null) continue;
        const aktiv2 = u.legjobb && !u.ribHiba;
        const kov = ipSzam(u.kovetkezo);
        const port3 = l3Portok(r).find((p) => p.ip && halozatSzam(ipSzam(p.ip), prefixH2(p.maszk)) === halozatSzam(kov, prefixH2(p.maszk)));
        sorok2.push({
          dst: `${ipSzoveg(b.halozat)}/${b.hossz}`,
          gw: u.kovetkezo,
          tav: u.fajta === "ibgp" ? 200 : 20,
          aktiv: aktiv2,
          fajta: "b",
          _dinamikus: true,
          port: port3 ? port3.nev : "",
          ut: u,
          ervenyes: u.ervenyes
        });
      }
    }
    return sorok2.sort((x, y) => {
      const [ax, al] = x.dst.split("/");
      const [bx, bl] = y.dst.split("/");
      return ipSzam(ax) - ipSzam(bx) || Number(al) - Number(bl) || y.aktiv - x.aktiv;
    });
  }
  function prefixH2(maszk) {
    let n = ipSzam(maszk);
    let h = 0;
    while (n & 2147483648) {
      h++;
      n = n << 1 >>> 0;
    }
    return h;
  }
  var fajtaja = (e) => e.fajta || "s";
  function statikusAktiv(r, e) {
    if (e.letiltva) return false;
    return tabla4(r).some((t) => t.kod === "S" && `${ipSzoveg(t.halozat)}/${t.hossz}` === e.dst && t.utak.some((u) => u.kovetkezo !== null && u.kovetkezo !== void 0 && ipSzoveg(u.kovetkezo) === e.gateway || u.port === e.gateway));
  }
  function osszesUtvonal(r) {
    return [...r.mtUtak || [], ...utvonalSorok(r)].sort((x, y) => {
      const [ax, al] = x.dst.split("/");
      const [bx, bl] = y.dst.split("/");
      return ipSzam(ax) - ipSzam(bx) || Number(al) - Number(bl) || !!y._dinamikus - !!x._dinamikus;
    });
  }
  var gwOlvas = (e) => e.gateway !== void 0 ? e.gateway : e.gw;
  var aktivE = (e, r) => e._dinamikus ? e.aktiv : statikusAktiv(r, e);
  var ipRouteLista = {
    lista: true,
    nevMezo: null,
    szekcio: "/ip route",
    dinamikusSzamNelkul: true,
    elemek: (r) => osszesUtvonal(r),
    tulajdonsagok: [
      {
        nev: "dst-address",
        tipus: "cim",
        kotelezo: true,
        sugo: "A célhálózat előtaghosszal, pl. 192.168.20.0/24",
        olvas: (e) => e.dst,
        ir: (e, v) => {
          e.dst = `${ipSzoveg(halozatSzam(ipSzam(v.cim), v.hossz))}/${v.hossz}`;
        }
      },
      {
        nev: "gateway",
        tipus: "atjaro",
        kotelezo: true,
        sugo: "Merre: a következő ugrás IP-címe, vagy az interfész neve",
        olvas: (e) => gwOlvas(e),
        ir: (e, v) => {
          e.gateway = v;
        }
      },
      { nev: "distance", tipus: "nev", olvas: (e) => String(e.tav === void 0 ? 1 : e.tav), csakOlvas: true, sugo: "Adminisztratív távolság (kisebb = megbízhatóbb forrás)" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => !!e.letiltva, csakHaVan: true, csoport: 0 },
      { betu: "D", nev: "DYNAMIC", fn: (e) => !!e._dinamikus, csoport: 0 },
      { betu: "A", nev: "ACTIVE", fn: (e, r) => aktivE(e, r), csoport: 1 },
      { betu: "c", nev: "CONNECT", fn: (e) => fajtaja(e) === "c", csoport: 2 },
      { betu: "s", nev: "STATIC", fn: (e) => fajtaja(e) === "s", csoport: 2 },
      { betu: "b", nev: "BGP", fn: (e) => fajtaja(e) === "b", csoport: 2 }
    ],
    oszlopok: [
      { cim: "DST-ADDRESS", ertek: (e) => e.dst },
      { cim: "GATEWAY", ertek: (e) => gwOlvas(e) },
      { cim: "ROUTING-TABLE", ertek: () => "main" },
      { cim: "DISTANCE", ertek: (e) => String(e.tav === void 0 ? 1 : e.tav), jobbra: true }
    ],
    hozzaad(sw, ertekek2) {
      const u = { dst: "", gateway: "", komment: "", letiltva: false };
      sw.mtUtak.push(u);
      return { elem: u };
    },
    torol(sw, e) {
      sw.mtUtak = sw.mtUtak.filter((x) => x !== e);
    },
    utana(sw) {
      if (sw.tipus === "router") routerValtozott(sw);
      mtUtSzinkron(sw);
      if (sw.halozat) sw.halozat.esemeny({ tipus: "allapot" });
    },
    reszletek(r, e) {
      if (fajtaja(e) === "c") {
        return [
          ["dst-address", e.dst],
          ["routing-table", "main"],
          ["gateway", e.gw],
          ["immediate-gw", e.gw],
          ["distance", "0"],
          ["scope", "10"],
          ["target-scope", "5"],
          ["local-address", `${e.helyi}%${e.port}`]
        ];
      }
      const gw = gwOlvas(e);
      const sor2 = [
        ["dst-address", e.dst],
        ["routing-table", "main"],
        ["gateway", gw],
        ["immediate-gw", e.port ? `${gw}%${e.port}` : gw],
        ["distance", String(e.tav === void 0 ? 1 : e.tav)],
        ["scope", "30"],
        ["target-scope", "10"]
      ];
      if (fajtaja(e) === "b") sor2.push(["belongs-to", `"bgp-IP-${e.ut.cim}"`]);
      if (e.komment) sor2.push(["comment", e.komment]);
      return sor2;
    }
  };
  var routeCsakOlvas = {
    lista: true,
    csakOlvas: true,
    nevMezo: null,
    szekcio: null,
    dinamikusSzamNelkul: true,
    elemek: (r) => [...utvonalSorok(r), ...(r.mtUtak || []).filter((u) => !u.letiltva).map((u) => ({
      dst: u.dst,
      gw: u.gateway,
      tav: 1,
      aktiv: statikusAktiv(r, u),
      fajta: "s",
      _dinamikus: false
    }))],
    tulajdonsagok: [
      { nev: "dst-address", tipus: "nev", olvas: (e) => e.dst, csakOlvas: true, sugo: "A célhálózat" },
      { nev: "gateway", tipus: "nev", olvas: (e) => e.gw, csakOlvas: true, sugo: "Merre: a következő ugrás címe vagy az interfész" },
      { nev: "distance", tipus: "nev", olvas: (e) => String(e.tav), csakOlvas: true, sugo: "Adminisztratív távolság (kisebb = megbízhatóbb forrás)" }
    ],
    zaszlok: [],
    oszlopok: [],
    reszletek: () => []
  };
  var routingRouteLista = {
    ...routeCsakOlvas,
    oszlopok: [
      { cim: "DST-ADDRESS", ertek: (e) => e.dst },
      { cim: "GATEWAY", ertek: (e) => e.gw },
      { cim: "AFI", ertek: () => "ip4" },
      { cim: "DISTANCE", ertek: (e) => String(e.tav), jobbra: true },
      { cim: "SCOPE", ertek: (e) => e.fajta === "c" ? "10" : "40", jobbra: true },
      { cim: "TARGET-SCOPE", ertek: (e) => e.fajta === "c" ? "5" : "10", jobbra: true },
      { cim: "IMMEDIATE-GW", ertek: (e) => e.fajta === "c" ? e.gw : e.port ? `${e.gw}%${e.port}` : "" }
    ],
    zaszlok: [
      { betu: "A", nev: "ACTIVE", fn: (e) => e.aktiv, csoport: 0 },
      { betu: "c", nev: "CONNECT", fn: (e) => e.fajta === "c", csoport: 1 },
      { betu: "s", nev: "STATIC", fn: (e) => e.fajta === "s", csoport: 1 },
      { betu: "b", nev: "BGP", fn: (e) => e.fajta === "b", csoport: 1 }
    ],
    reszletek(r, e) {
      const sor2 = [
        ["afi", "ip4"],
        ["contribution", e.aktiv ? "active" : "candidate"],
        ["dst-address", e.dst],
        ["routing-table", "main"],
        ["gateway", e.gw],
        ["immediate-gw", e.fajta === "c" ? e.gw : e.port ? `${e.gw}%${e.port}` : ""],
        ["distance", String(e.tav)],
        ["scope", e.fajta === "c" ? "10" : "40"],
        ["target-scope", e.fajta === "c" ? "5" : "10"]
      ];
      if (e.fajta === "b") {
        const u = e.ut;
        sor2.push(
          ["belongs-to", `"bgp-IP-${u.cim}"`],
          ["\n"],
          ["bgp.peer-cache-id", `*${(ipSzam(u.cim) % 65535).toString(16).toUpperCase()}`],
          [".as-path", `"${u.asPath.join(",")}"`],
          [".origin", u.origin === "i" ? "igp" : u.origin === "e" ? "egp" : "incomplete"]
        );
        if (u.localPref !== void 0) sor2.push([".local-pref", String(u.localPref)]);
        if (u.med !== void 0) sor2.push([".med", String(u.med)]);
      }
      return sor2;
    },
    reszletesFejlec: "Flags: X - disabled, F - filtered, U - unreachable, A - active; c - connect, s - static, b - bgp; H - hw-offloaded; + - ecmp"
  };
  var addressList = {
    lista: true,
    nevMezo: null,
    szekcio: "/ip firewall address-list",
    elemek: (r) => r.cimListak,
    tulajdonsagok: [
      { nev: "list", tipus: "nev", mezo: "lista", kotelezo: true, sugo: "A lista neve (ugyanazzal a névvel több cím is lehet egy listában)" },
      {
        nev: "address",
        tipus: "cim",
        kotelezo: true,
        sugo: "A cím vagy hálózat, pl. 192.168.1.0/24 (a hálózat címét tárolja)",
        olvas: (e) => cimIr2(e.cim, e.hossz),
        // A RouterOS a hálózat címét tárolja: 192.168.30.0/16 → 192.168.0.0/16.
        ir: (e, v) => {
          e.cim = ipSzoveg(halozatSzam(ipSzam(v.cim), v.hossz));
          e.hossz = v.hossz;
        }
      },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "D", nev: "DYNAMIC", fn: () => false }
    ],
    oszlopok: [
      { cim: "LIST", ertek: (e) => e.lista },
      { cim: "ADDRESS", ertek: (e) => cimIr2(e.cim, e.hossz) },
      { cim: "CREATION-TIME", ertek: (e) => rosDatum(e.ido) }
    ],
    hozzaad(r, ertekek2) {
      const c = { lista: ertekek2.list, cim: "0.0.0.0", hossz: 32, komment: "", letiltva: false, ido: most10(r) };
      if (r.cimListak.some((x) => x.lista === ertekek2.list && x.cim === ipSzoveg(halozatSzam(ipSzam(ertekek2.address.cim), ertekek2.address.hossz)) && x.hossz === ertekek2.address.hossz)) {
        return "failure: already have such entry";
      }
      r.cimListak.push(c);
      return { elem: c };
    },
    torol(r, e) {
      r.cimListak = r.cimListak.filter((x) => x !== e);
    },
    utana: routerValtozott
  };
  var SZEREPEK = ["ebgp", "ebgp-customer", "ebgp-peer", "ebgp-provider", "ebgp-rs", "ebgp-rs-client", "ibgp", "ibgp-rr", "ibgp-rr-client"];
  var bgpInstance = {
    lista: true,
    nevMezo: "name",
    szekcio: "/routing bgp instance",
    reszletesKiiras: true,
    elemek: (r) => r.bgpPeldanyok,
    tulajdonsagok: [
      { nev: "name", tipus: "nev", mezo: "nev", kotelezo: true, sugo: "A példány neve (a kapcsolatok erre hivatkoznak)" },
      { nev: "as", tipus: "as", mezo: "as", sugo: "A saját autonóm rendszer (AS) száma" },
      { nev: "router-id", tipus: "ipv4", mezo: "routerId", alap: "", sugo: "A router azonosítója (router ID), IP-cím alakban" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true },
      { betu: "I", nev: "INACTIVE", fn: (e) => !e.as, csakHaVan: true }
    ],
    hozzaad(r, ertekek2) {
      if (r.bgpPeldanyok.some((x) => x.nev === ertekek2.name)) return "failure: entry already exists";
      const p = { nev: ertekek2.name, as: null, routerId: "", komment: "", letiltva: false };
      r.bgpPeldanyok.push(p);
      return { elem: p };
    },
    modosit(r, e, ertekek2) {
      if (ertekek2.name !== void 0 && ertekek2.name !== e.nev && r.bgpPeldanyok.some((x) => x.nev === ertekek2.name)) return "failure: entry already exists";
      return null;
    },
    torol(r, e) {
      r.bgpPeldanyok = r.bgpPeldanyok.filter((x) => x !== e);
    },
    utana: routerValtozott,
    reszletek(r, e) {
      const sor2 = [["name", `"${e.nev}"`]];
      if (e.as) sor2.push(["as", String(e.as)]);
      if (e.routerId) sor2.push(["router-id", e.routerId]);
      return sor2;
    }
  };
  var bgpConnection = {
    lista: true,
    nevMezo: "name",
    szekcio: "/routing bgp connection",
    reszletesKiiras: true,
    elemek: (r) => r.bgpKapcsolatok,
    tulajdonsagok: [
      { nev: "name", tipus: "nev", mezo: "nev", kotelezo: true, sugo: "A kapcsolat neve (pl. toR2)" },
      { nev: "instance", tipus: "peldany", mezo: "peldany", kotelezo: true, sugo: "Melyik BGP-példányhoz tartozik (abból jön a saját AS és a router ID)" },
      { nev: "as", tipus: "as", mezo: "as", sugo: "A saját AS – ha meg van adva, felülírja a példányét" },
      { nev: "remote.address", tipus: "ipv4", mezo: "remoteCim", sugo: "A szomszéd IP-címe" },
      { nev: "remote.as", tipus: "as", mezo: "remoteAs", sugo: "A szomszéd AS-száma (ha nincs megadva, az OPEN üzenetből tanulja)" },
      {
        nev: "local.role",
        tipus: "enum",
        ertekek: SZEREPEK,
        mezo: "szerep",
        kotelezo: true,
        sugo: "A kapcsolat fajtája: ebgp (másik AS) vagy ibgp (azonos AS) …",
        ertekSugo: {
          ebgp: "külső BGP: a szomszéd másik AS-ben van",
          "ebgp-customer": "külső BGP, mi vagyunk az ügyfél (a szomszéd a szolgáltatónk)",
          "ebgp-peer": "külső BGP, egyenrangú partner (peering)",
          "ebgp-provider": "külső BGP, mi vagyunk a szolgáltató (a szomszéd az ügyfelünk)",
          "ebgp-rs": "külső BGP, mi vagyunk az útvonalszerver (route server)",
          "ebgp-rs-client": "külső BGP, a szomszéd egy útvonalszerver, mi az ügyfele",
          ibgp: "belső BGP: a szomszéd ugyanabban az AS-ben van",
          "ibgp-rr": "belső BGP, mi vagyunk az útvonal-tükröző (route reflector)",
          "ibgp-rr-client": "belső BGP, a szomszéd útvonal-tükröző, mi az ügyfele"
        }
      },
      { nev: "local.address", tipus: "ipv4", mezo: "helyiCim", alap: "", sugo: "A kapcsolat saját címe (iBGP-nél jellemzően a loopback címe)" },
      {
        nev: "nexthop-choice",
        tipus: "enum",
        ertekek: ["default", "force-self", "propagate"],
        mezo: "nexthopChoice",
        alap: "default",
        sugo: "Melyik NEXT_HOP-ot hirdesse a szomszédnak",
        ertekSugo: { default: "a szokásos viselkedés", "force-self": "mindig a saját címünket (next-hop-self)", propagate: "a kapott NEXT_HOP marad" }
      },
      { nev: "input.filter", tipus: "nev", mezo: "beSzuro", alap: "", sugo: "Bejövő szűrő: a /routing filter rule egyik lánca" },
      { nev: "output.filter-chain", tipus: "nev", mezo: "kiSzuro", alap: "", sugo: "Kimenő szűrő: a /routing filter rule egyik lánca" },
      { nev: "output.network", tipus: "nev", mezo: "halozatLista", alap: "", sugo: "Melyik címlista (/ip firewall address-list) hálózatait hirdesse" },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [
      { betu: "D", nev: "DYNAMIC", fn: () => false },
      { betu: "X", nev: "DISABLED", fn: (e) => e.letiltva },
      { betu: "I", nev: "INACTIVE", fn: (e, r) => !r.bgpPeldanyok.some((p) => p.nev === e.peldany && !p.letiltva) }
    ],
    hozzaad(r, ertekek2) {
      if (r.bgpKapcsolatok.some((x) => x.nev === ertekek2.name)) return "failure: entry already exists";
      const k = { nev: ertekek2.name, peldany: "", as: null, remoteCim: "", remoteAs: null, szerep: "ebgp", halozatLista: "", helyiCim: "", nexthopChoice: "default", beSzuro: "", kiSzuro: "", komment: "", letiltva: false };
      r.bgpKapcsolatok.push(k);
      return { elem: k };
    },
    modosit(r, e, ertekek2) {
      if (ertekek2.name !== void 0 && ertekek2.name !== e.nev && r.bgpKapcsolatok.some((x) => x.nev === ertekek2.name)) return "failure: entry already exists";
      return null;
    },
    torol(r, e) {
      r.bgpKapcsolatok = r.bgpKapcsolatok.filter((x) => x !== e);
    },
    utana: routerValtozott,
    reszletek(r, e) {
      const sor2 = [["name", `"${e.nev}"`], ["instance", e.peldany]];
      if (e.remoteCim || e.remoteAs) {
        sor2.push(["\n"]);
        if (e.remoteCim) sor2.push(["remote.address", e.remoteCim]);
        if (e.remoteAs) sor2.push([e.remoteCim ? ".as" : "remote.as", String(e.remoteAs)]);
      }
      sor2.push(["\n"], ["local.role", e.szerep]);
      if (e.helyiCim) sor2.push([".address", e.helyiCim]);
      if (e.nexthopChoice && e.nexthopChoice !== "default") sor2.push(["\n"], ["nexthop-choice", e.nexthopChoice]);
      if (e.beSzuro) sor2.push(["\n"], ["input.filter", e.beSzuro]);
      if (e.kiSzuro) sor2.push(["\n"], ["output.filter-chain", e.kiSzuro]);
      if (e.halozatLista) sor2.push(...e.kiSzuro ? [[".network", e.halozatLista]] : [["\n"], ["output.network", e.halozatLista]]);
      if (e.as) sor2.push(["\n"], ["as", String(e.as)]);
      return sor2;
    }
  };
  var SZABALY_HIBA = "failure: [Szimulátor] a szabályt nem értem. Feltétel: dst, dst-len, bgp-as-path, bgp-path-len; művelet: set bgp-local-pref | bgp-med | bgp-out-med | bgp-path-prepend, accept, reject";
  var routingFilter = {
    lista: true,
    nevMezo: null,
    szekcio: "/routing filter rule",
    reszletesKiiras: true,
    elemek: (r) => r.mtRoutingSzurok,
    tulajdonsagok: [
      { nev: "chain", tipus: "nev", mezo: "lanc", kotelezo: true, sugo: "A lánc neve (a BGP-kapcsolat input.filter / output.filter-chain beállítása hivatkozik rá)" },
      { nev: "rule", tipus: "szoveg", mezo: "szabaly", kotelezo: true, sugo: 'A szabály, idézőjelben, pl. "set bgp-local-pref 200; accept"' },
      KOMMENT,
      LETILTVA
    ],
    zaszlok: [{ betu: "X", nev: "DISABLED", fn: (e) => e.letiltva, csakHaVan: true }],
    hozzaad(r, ertekek2) {
      if (!mtSzabalyElemez(ertekek2.rule)) return SZABALY_HIBA;
      const s = { lanc: ertekek2.chain, szabaly: "", komment: "", letiltva: false };
      r.mtRoutingSzurok.push(s);
      return { elem: s };
    },
    modosit(r, e, ertekek2) {
      return ertekek2.rule !== void 0 && !mtSzabalyElemez(ertekek2.rule) ? SZABALY_HIBA : null;
    },
    torol(r, e) {
      r.mtRoutingSzurok = r.mtRoutingSzurok.filter((x) => x !== e);
    },
    utana: routerValtozott,
    reszletek: (r, e) => [["chain", e.lanc], ["rule", `"${e.szabaly}"`]]
  };
  function bajtok(db) {
    return 19 * db + 40;
  }
  var bgpSession = {
    lista: true,
    csakOlvas: true,
    nevMezo: "name",
    szekcio: null,
    reszletesKiiras: true,
    elemek: (r) => {
      const cfg = bgpKonfig(r);
      if (!cfg) return [];
      const k = r.bgpKapcsolatok;
      return bgpSzomszedok(r).filter((n) => !n.leallitva && n.allapot !== "Idle").map((n) => ({ ...n, peldany: (k.find((x) => x.nev === n.kulcs) || {}).peldany || "" }));
    },
    tulajdonsagok: [{ nev: "name", tipus: "nev", olvas: (e) => e.nev, csakOlvas: true, sugo: "A kapcsolat neve" }],
    zaszlok: [{ betu: "E", nev: "ESTABLISHED", fn: (e) => e.allapot === "Established" }],
    reszletek(r, n) {
      const k = r.bgpKapcsolatok.find((x) => x.nev === n.kulcs) || {};
      const fent = n.allapot === "Established";
      const sor2 = [["name", `"${n.nev}"`], ["instance", n.peldany], ["\n"], ["remote.address", n.cim]];
      if (fent || n.remoteAs) sor2.push([".as", String(n.tanultAs || n.remoteAs)]);
      if (fent) {
        sor2.push(
          [".id", n.remoteRid],
          [".capabilities", "mp,rr,gr,as4"],
          [".afi", "ip"],
          [".messages", String(n.kapottDb)],
          [".bytes", String(bajtok(n.kapottDb))],
          [".eor", '""']
        );
      }
      sor2.push(["\n"], ["local.role", k.szerep || n.fajta], [".address", n.helyiCim || "::"], [".as", String(n.helyiAs)], [".id", n.routerId || ""]);
      if (fent) sor2.push([".capabilities", "mp,rr,gr,as4"], [".messages", String(n.kuldott)], [".bytes", String(bajtok(n.kuldott))]);
      if (fent) {
        sor2.push(["\n"], ["output.procid", "20"]);
        if (k.halozatLista) sor2.push([".network", k.halozatLista]);
        sor2.push(["\n"], ["input.procid", "20"], [n.fajta, null]);
        sor2.push(
          ["\n"],
          ["hold-time", "3m"],
          ["keepalive-time", "1m"],
          ["uptime", rosIdo(n.ido - n.fel)],
          ["last-started", rosDatum(n.fel)],
          ["prefix-count", String(n.elotag)]
        );
      }
      return sor2;
    }
  };
  var bgpAdvertisements = {
    lista: true,
    csakOlvas: true,
    nevMezo: null,
    szekcio: null,
    reszletesKiiras: true,
    elemek: (r) => {
      const ki = [];
      for (const n of bgpSzomszedok(r)) {
        if (n.allapot !== "Established") continue;
        for (const h of bgpHirdetett(r, n.kulcs)) ki.push({ peer: n.nev, ...h });
      }
      return ki;
    },
    tulajdonsagok: [],
    zaszlok: [],
    reszletek: (r, e) => [
      ["peer", e.peer],
      ["dst", `${ipSzoveg(e.halozat)}/${e.hossz}`],
      ["afi", "ip"],
      ["\n"],
      ["nexthop", e.kovetkezo],
      ["origin", e.origin === "i" ? "0" : e.origin === "e" ? "1" : "2"],
      ["as-path", `sequence ${e.asPath.join(" ")}`]
    ]
  };
  var routerInterface = {
    ...interfaceLista,
    zaszlok: interfaceLista.zaszlok.filter((z) => z.betu !== "S")
  };
  var ROUTER_MENUFA = {
    nev: "",
    sugo: "A főmenü",
    almenuk: [
      {
        nev: "interface",
        sugo: "Interfészek: a router portjai",
        adat: routerInterface,
        almenuk: [
          {
            nev: "list",
            sugo: "Interfészlisták (pl. WAN, LAN – a tűzfal szabályai hivatkozhatnak rájuk)",
            adat: ifListaMenu,
            almenuk: [{ nev: "member", sugo: "A listák tagjai: melyik interfész melyik listában", adat: ifListaTagMenu, almenuk: [] }]
          }
        ]
      },
      {
        nev: "ip",
        sugo: "IP-beállítások",
        almenuk: [
          { nev: "address", sugo: "A router IP-címei (interfészenként)", adat: routerIpAddress, almenuk: [] },
          {
            nev: "firewall",
            sugo: "Tűzfal: szűrőszabályok, címlisták, kapcsolatkövetés",
            almenuk: [
              { nev: "address-list", sugo: "Címlisták: elnevezett cím- és hálózatlisták (szabályokhoz, BGP-hirdetéshez)", adat: addressList, almenuk: [] },
              { nev: "connection", sugo: "A kapcsolatkövetés táblája: a router által ismert kapcsolatok (csak olvasható)", adat: connectionLista, almenuk: [] },
              { nev: "filter", sugo: "Szűrőszabályok: input, forward, output és saját láncok", adat: filterLista, almenuk: [] }
            ]
          },
          { nev: "route", sugo: "A routing tábla: melyik hálózat merre érhető el", adat: ipRouteLista, almenuk: [] },
          { nev: "service", sugo: "A router saját szolgáltatásai (telnet, ssh, winbox …): tiltás, címkorlátozás", adat: serviceLista, almenuk: [] }
        ]
      },
      { nev: "log", sugo: "A napló (pl. a tűzfal log=yes szabályainak bejegyzései)", adat: logMenu, almenuk: [] },
      {
        nev: "routing",
        sugo: "Forgalomirányító protokollok",
        almenuk: [
          {
            nev: "bgp",
            sugo: "BGP (Border Gateway Protocol): útválasztás autonóm rendszerek között",
            almenuk: [
              { nev: "advertisements", sugo: "Amit a router a szomszédainak hirdet (csak olvasható)", adat: bgpAdvertisements, almenuk: [] },
              { nev: "connection", sugo: "A BGP-kapcsolatok (szomszédok) beállítása", adat: bgpConnection, almenuk: [] },
              { nev: "instance", sugo: "A BGP-példány: a saját AS-szám és a router ID", adat: bgpInstance, almenuk: [] },
              { nev: "session", sugo: "Az élő BGP-kapcsolatok állapota (csak olvasható)", adat: bgpSession, almenuk: [] }
            ]
          },
          {
            nev: "filter",
            sugo: "Útvonalszűrők",
            almenuk: [{ nev: "rule", sugo: "Szűrőszabályok láncokban (pl. a LOCAL_PREF beállítása)", adat: routingFilter, almenuk: [] }]
          },
          { nev: "route", sugo: "Minden útvonal a protokollok adataival (pl. a BGP AS-PATH-ja)", adat: routingRouteLista, almenuk: [] }
        ]
      },
      {
        nev: "system",
        sugo: "Rendszerbeállítások",
        almenuk: [{ nev: "identity", sugo: "Az eszköz neve (identity)", adat: identityBeall, almenuk: [] }]
      }
    ]
  };
  szulokBeallit(ROUTER_MENUFA);
  var ROUTER_EXPORT_SORREND = [
    ["interface", "ethernet"],
    ["interface", "list"],
    ["routing", "bgp", "instance"],
    ["interface", "list", "member"],
    ["ip", "address"],
    ["ip", "firewall", "address-list"],
    ["ip", "firewall", "filter"],
    ["ip", "route"],
    ["ip", "service"],
    ["routing", "bgp", "connection"],
    ["routing", "filter", "rule"],
    ["system", "identity"]
  ];
  MENUFA.almenuk.find((a) => a.nev === "ip").almenuk.push(
    { nev: "route", sugo: "A routing tábla: melyik hálózat merre érhető el (statikus útvonalak is)", adat: ipRouteLista, almenuk: [] }
  );
  szulokBeallit(MENUFA);

  // src/gyartok/routeros/fa.js
  function menufa(eszkoz) {
    return eszkoz && eszkoz.tipus === "router" ? ROUTER_MENUFA : MENUFA;
  }
  function exportSorrend(eszkoz) {
    return eszkoz && eszkoz.tipus === "router" ? ROUTER_EXPORT_SORREND : EXPORT_SORREND;
  }
  function menuUtbol2(ut, eszkoz) {
    return menuUtbol(ut, menufa(eszkoz));
  }
  function gyoker(menu) {
    let m = menu;
    while (m.szulo) m = m.szulo;
    return m;
  }

  // src/gyartok/routeros/kimenetek.js
  function jelzok2(adat, elemek, sw) {
    const hasznalt = (adat.zaszlok || []).filter((z) => elemek.some((e) => z.fn(e, sw)));
    const csop = (z, i) => z.csoport === void 0 ? `#${i}` : `c${z.csoport}`;
    const csoportok2 = [];
    hasznalt.forEach((z, i) => {
      const k = csop(z, i);
      let c = csoportok2.find((x) => x.k === k);
      if (!c) csoportok2.push(c = { k, z: [] });
      c.z.push(z);
    });
    const betuk = (e) => csoportok2.map((c) => {
      const z = c.z.find((x) => x.fn(e, sw));
      return z ? z.betu : " ";
    }).join("");
    const fejlec3 = csoportok2.length ? `Flags: ${csoportok2.map((c) => c.z.map((z) => `${z.betu} - ${z.nev}`).join(", ")).join("; ")}` : null;
    return { szel: Math.max(1, csoportok2.length), betuk, fejlec: fejlec3 };
  }
  function tablaKiir(adat, sw) {
    const elemek = adat.elemek(sw);
    const j = jelzok2(adat, elemek, sw);
    const osz = adat.oszlopok;
    const cellak = elemek.map((e) => osz.map((o) => {
      const v = o.ertek(e, sw);
      return Array.isArray(v) ? v : [v];
    }));
    const szel = osz.map((o, i) => Math.max(o.cim.length, ...cellak.map((c) => Math.max(0, ...c[i].map((x) => x.length)))));
    const iw = Math.max(1, String(Math.max(0, elemek.length - 1)).length);
    const sorBol = (idx, betuk, ertekek2) => {
      const reszek = ertekek2.map((v, i) => osz[i].jobbra ? v.padStart(szel[i]) : v.padEnd(szel[i]));
      return `${idx.padEnd(iw)} ${betuk.padEnd(j.szel)} ${reszek.join("  ")}`.replace(/\s+$/, "");
    };
    const ki = [];
    if (j.fejlec) ki.push(j.fejlec);
    ki.push(`Columns: ${osz.map((o) => o.cim).join(", ")}`);
    ki.push(sorBol("#", "", osz.map((o) => o.cim)));
    const szamok = sorszamok(adat, elemek);
    elemek.forEach((e, n) => {
      if (e.komment || e.elem && e.elem.komment) ki.push(`;;; ${e.komment || e.elem.komment}`);
      const c = cellak[n];
      const sorok2 = Math.max(1, ...c.map((x) => x.length));
      for (let s = 0; s < sorok2; s++) {
        const sorszam = szamok[n] === null ? "" : String(szamok[n]);
        ki.push(sorBol(s === 0 ? sorszam : "", s === 0 ? j.betuk(e) : "", c.map((x) => x[s] || "")));
      }
    });
    return ki;
  }
  function tordel(parok, behuzas, szel = 100) {
    const sorok2 = [];
    let sor2 = "";
    for (const [n, v] of parok) {
      if (n === "\n") {
        if (sor2) sorok2.push(sor2);
        sor2 = "";
        continue;
      }
      const resz = v === null ? n : `${n}=${v}`;
      if (sor2 && behuzas + sor2.length + 1 + resz.length > szel) {
        sorok2.push(sor2);
        sor2 = resz;
      } else sor2 = sor2 ? `${sor2} ${resz}` : resz;
    }
    if (sor2) sorok2.push(sor2);
    return sorok2.map((s) => " ".repeat(behuzas) + s);
  }
  function reszletesKiir(adat, sw, { detail = false } = {}) {
    const elemek = adat.elemek(sw);
    const j = jelzok2(adat, elemek, sw);
    const iw = Math.max(2, String(Math.max(0, elemek.length - 1)).length + 1);
    const ki = [];
    if ((detail || adat.mindigFejlec) && adat.reszletesFejlec) ki.push(adat.reszletesFejlec);
    else if (j.fejlec) ki.push(j.fejlec);
    const szamok = sorszamok(adat, elemek);
    elemek.forEach((e, n) => {
      const parok = adat.reszletek ? adat.reszletek(sw, e) : adat.tulajdonsagok.filter((t) => !["comment", "disabled"].includes(t.nev)).map((t) => [t.nev, olvas(t, e, sw)]);
      const sorszam = szamok[n] === null ? "" : String(szamok[n]);
      const fej = `${sorszam.padStart(iw)} ${j.betuk(e).padEnd(j.szel)} `;
      const komment = e.komment || e.elem && e.elem.komment;
      const behuz = fej.length;
      const sorok2 = tordel(parok.map(([a, b]) => [a, b === "" ? '""' : b]), behuz);
      if (!sorok2.length) sorok2.push("");
      if (komment) {
        ki.push(`${fej};;; ${komment}`);
        ki.push(...sorok2);
      } else {
        ki.push(fej + sorok2[0].trimStart());
        ki.push(...sorok2.slice(1));
      }
      ki.push("");
    });
    return ki;
  }
  function identityKiir(sw) {
    return [`  name: ${sw.hostname}`];
  }
  var k23 = (n) => String(n).padStart(2, "0");
  function datum2(ora) {
    const d = new Date(Date.UTC(1970, 0, 2) + (ora ? ora.ido : 0));
    return `${d.getUTCFullYear()}-${k23(d.getUTCMonth() + 1)}-${k23(d.getUTCDate())} ${k23(d.getUTCHours())}:${k23(d.getUTCMinutes())}:${k23(d.getUTCSeconds())}`;
  }
  function sorszamok(adat, elemek) {
    if (adat.eredetiSorszam) return elemek.map((e) => adat.eredetiSorszam(e));
    let n = 0;
    return elemek.map((e) => adat.dinamikusSzamNelkul && e._dinamikus ? null : n++);
  }
  function azonosito(mac, hossz, abc) {
    let h = 0;
    for (const c of mac) h = h * 31 + c.charCodeAt(0) >>> 0;
    let s = "";
    for (let i = 0; i < hossz; i++) {
      h = Math.imul(h, 1103515245) + 12345 >>> 0;
      s += abc[(h >>> 16) % abc.length];
    }
    return s;
  }
  function elemExport(adat, e, sw) {
    const parok = [];
    for (const t of adat.tulajdonsagok) {
      if (t.csakOlvas) continue;
      const v = olvas(t, e, sw);
      const alap = t.alap === void 0 ? void 0 : t.tipus === "bool" ? t.alap ? "yes" : "no" : Array.isArray(t.alap) ? t.alap.join(",") : String(t.alap);
      if (alap !== void 0 && v === alap) continue;
      if (v === "" && alap === void 0) continue;
      parok.push([t.nev, v]);
    }
    if (adat.exportExtra) parok.push(...adat.exportExtra(e));
    parok.sort((a, b) => a[0].localeCompare(b[0]));
    return `add ${parok.map(([n, v]) => `${n}=${ertekIr(v)}`).join(" ")}`;
  }
  function szekcio(ut, sw) {
    if (ut.join(" ") === "interface ethernet") {
      const sorok2 = sw.portok.filter((p) => p.leallitva || p.komment).map((p) => {
        const parok = [];
        if (p.komment) parok.push(`comment=${ertekIr(p.komment)}`);
        if (p.leallitva) parok.push("disabled=yes");
        return `set [ find default-name=${p.nev} ] ${parok.join(" ")}`;
      });
      return sorok2.length ? ["/interface ethernet", ...sorok2] : [];
    }
    const menu = menuUtbol2(ut, sw);
    const adat = menu.adat;
    if (adat.exportSorok) {
      const sorok2 = adat.exportSorok(sw);
      return sorok2.length ? [`/${ut.join(" ")}`, ...sorok2] : [];
    }
    if (!adat.lista) {
      const parok = adat.tulajdonsagok.map((t) => [t.nev, olvas(t, sw, sw), t.alap]).filter(([, v, a]) => v !== a);
      return parok.length ? [`/${ut.join(" ")}`, `set ${parok.map(([n, v]) => `${n}=${ertekIr(v)}`).join(" ")}`] : [];
    }
    const elemek = adat.elemek(sw).filter((e) => !e._dinamikus);
    if (!elemek.length) return [];
    return [`/${ut.join(" ")}`, ...elemek.map((e) => elemExport(adat, e, sw))];
  }
  function exportKiir(sw, menu, ora) {
    const ki = [
      `# ${datum2(ora)} by RouterOS ${ROS_VERZIO}`,
      `# software id = ${azonosito(sw.mac, 4, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789")}-${azonosito(sw.mac + "x", 4, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789")}`,
      "#",
      `# model = ${sw.modell}`,
      `# serial number = ${azonosito(sw.mac + "s", 11, "0123456789ABCDEF")}`
    ];
    const elotag = menu.ut;
    for (const ut of exportSorrend(sw)) {
      if (elotag.some((n, i) => ut[i] !== n)) continue;
      ki.push(...szekcio(ut, sw));
    }
    return ki;
  }
  var PING_FEJ = "  SEQ HOST                                     SIZE TTL TIME       STATUS";
  function pingSor(seq2, cim2, e) {
    const eleje = `${String(seq2).padStart(5)} ${cim2.padEnd(40)}`;
    if (e.fajta === "valasz") return `${eleje} ${"56".padStart(4)} ${String(e.ttl).padStart(3)} ${`${Math.round(e.keses || 0)}ms`.padEnd(10)}`.replace(/\s+$/, "");
    return `${eleje}${" ".repeat(20)}timeout`;
  }
  function routerPingFolyamat(r, cel, db, forras = null) {
    return {
      folyamat: (kiir, kesz) => {
        kiir(PING_FEJ);
        const h = r.halozat;
        const idok = [];
        let i = 0;
        const vege = () => {
          const n = idok.length;
          let sor2 = `    sent=${db} received=${n} packet-loss=${Math.round((db - n) / db * 100)}%`;
          if (n) {
            const atl = Math.round(idok.reduce((a, b) => a + b, 0) / n);
            sor2 += ` min-rtt=${Math.min(...idok)}ms avg-rtt=${atl}ms max-rtt=${Math.max(...idok)}ms`;
          }
          kiir(sor2);
          kesz();
        };
        const egy = () => {
          if (i >= db || !h) return vege();
          const seq2 = i++;
          routerPing(h, r, cel, (e) => {
            if (e.fajta === "valasz") {
              idok.push(Math.round(e.keses || 0));
              kiir(pingSor(seq2, cel, { ...e, ttl: e.ttl || 64 }));
            } else if (e.fajta === "elerhetetlen") {
              kiir(`${String(seq2).padStart(5)} ${cel.padEnd(40)}${" ".repeat(20)}no route to host`);
            } else if (e.fajta === "ido-lejart") {
              kiir(`${String(seq2).padStart(5)} ${(e.kitol || cel).padEnd(40)}${" ".repeat(20)}TTL exceeded`);
            } else kiir(pingSor(seq2, cel, e));
            h.ora.utemez(e.fajta === "valasz" ? 1e3 : 1, egy);
          }, { varakozas: 1e3, forras });
        };
        egy();
      }
    };
  }

  // src/gyartok/routeros/parancssor.js
  function tokenekre(sor2) {
    const t = [];
    let i = 0;
    while (i < sor2.length) {
      if (/\s/.test(sor2[i])) {
        i++;
        continue;
      }
      const kezdet = i;
      let melyseg = 0;
      let idezet = false;
      while (i < sor2.length) {
        const c = sor2[i];
        if (idezet) {
          if (c === '"') idezet = false;
        } else if (c === '"') idezet = true;
        else if (c === "[") melyseg++;
        else if (c === "]") melyseg = Math.max(0, melyseg - 1);
        else if (/\s/.test(c) && melyseg === 0) break;
        i++;
      }
      t.push({ szoveg: sor2.slice(kezdet, i), kezdet });
    }
    return t;
  }
  function idezetNelkul(s) {
    return s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s;
  }
  function ertekIr(v) {
    const s = String(v);
    return s === "" || /[\s"$;\\[\]=]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
  }
  var PARANCS_SUGO = {
    add: "Új elem létrehozása",
    set: "Elem(ek) beállításainak módosítása",
    remove: "Elem(ek) törlése",
    print: "Az elemek listázása (print detail: minden beállítással)",
    enable: "Elem(ek) engedélyezése",
    disable: "Elem(ek) letiltása",
    monitor: "Az elem működés közbeni állapota (STP: gyökérhíd, port szerepe)",
    export: "A beállítások kiírása parancsként (ebből a menüből és az almenükből)",
    ping: "Ping egy IP-címre (az eszköz saját címéről)",
    move: "Elem áthelyezése a listában (move <melyiket> <ez elé>)",
    "reset-counters": "A számlálók nullázása"
  };
  function parancsok(menu) {
    if (!menu.szulo) return ["export", "ping"];
    const a = menu.adat;
    if (!a) return ["export"];
    if (!a.lista) return ["export", "print", "set"];
    if (a.csakOlvas) return ["print"];
    const ki = a.nincsAdd ? ["disable", "enable", "export", "print", "set"] : ["add", "disable", "enable", "export", "print", "remove", "set"];
    if (a.monitor) ki.splice(ki.indexOf("print") + 1, 0, "monitor");
    if (a.mozgathato) ki.splice(ki.indexOf("print"), 0, "move");
    if (a.szamlalokNullaz) ki.splice(ki.indexOf("set"), 0, "reset-counters");
    return ki;
  }
  function elemesParancs(parancs, menu) {
    return menu.adat && menu.adat.lista && ["set", "remove", "enable", "disable", "monitor", "move"].includes(parancs);
  }
  function nevesParameterek(parancs, menu) {
    if (parancs === "ping") {
      return [
        { nev: "count", tipus: "szam", min: 1, max: 100, sugo: "Hány pinget küldjön (alapból 4)" },
        { nev: "src-address", tipus: "ipv4", sugo: "A ping forráscíme (az eszköz egyik saját címe; alapból a kimenő interfészé)" }
      ];
    }
    if (parancs !== "add" && parancs !== "set") return [];
    return (menu.adat.tulajdonsagok || []).filter((t) => !t.csakOlvas);
  }
  function pozicios(parancs, menu) {
    if (parancs === "print") return ["detail", ...menu && menu.adat && menu.adat.statisztika ? ["stats"] : [], "where"];
    if (parancs === "monitor") return ["once"];
    return [];
  }
  function szoIllesztes(menu, szo, csakMenu = false) {
    const lehetosegek = [
      ...menu.almenuk.map((a) => ({ fajta: "menu", nev: a.nev, menu: a })),
      ...csakMenu ? [] : parancsok(menu).map((p) => ({ fajta: "parancs", nev: p }))
    ];
    const pontos = lehetosegek.filter((l) => l.nev === szo);
    if (pontos.length) return { ok: true, ...pontos.find((l) => l.fajta === "menu") || pontos[0] };
    const elotag = lehetosegek.filter((l) => l.nev.startsWith(szo));
    if (elotag.length === 1) return { ok: true, ...elotag[0] };
    return { ok: false, tobb: elotag.length > 1, lehetosegek: elotag };
  }
  function utvonal(tokenek, kezdoMenu) {
    let menu = kezdoMenu;
    let i = 0;
    for (; i < tokenek.length; i++) {
      const t = tokenek[i];
      if (t.szoveg.includes("=") || t.szoveg.startsWith("[")) break;
      let resz = t.szoveg;
      let eltolas = 0;
      if (resz.startsWith("/")) {
        menu = gyoker(menu);
        resz = resz.slice(1);
        eltolas = 1;
      }
      const szavak = resz.split("/");
      for (let j = 0; j < szavak.length; j++) {
        const szo = szavak[j];
        const oszlop = t.kezdet + eltolas + 1;
        eltolas += szo.length + 1;
        if (szo === "") continue;
        if (szo === "..") {
          menu = menu.szulo || menu;
          continue;
        }
        const r = szoIllesztes(menu, szo);
        if (!r.ok) return { ok: false, hiba: `${r.tobb ? "ambiguous" : "bad"} command name ${szo} (line 1 column ${oszlop})` };
        if (r.fajta === "menu") {
          menu = r.menu;
          continue;
        }
        if (j < szavak.length - 1) return { ok: false, hiba: `expected end of command (line 1 column ${oszlop + szo.length})` };
        return { ok: true, menu, parancs: r.nev, maradek: tokenek.slice(i + 1) };
      }
    }
    if (i < tokenek.length) return { ok: false, hiba: `expected end of command (line 1 column ${tokenek[i].kezdet + 1})` };
    return { ok: true, menu, parancs: null, maradek: [] };
  }
  function ertekElemez(t, nyers, sw) {
    const v = idezetNelkul(nyers);
    const nincs = { ok: false, hiba: `input does not match any value of ${t.nev}` };
    if (t.elemez) return t.elemez(v, sw, t);
    switch (t.tipus) {
      case "nev":
        return v === "" ? { ok: false, hiba: `invalid value for argument ${t.nev}` } : { ok: true, ertek: v };
      case "szoveg":
        return { ok: true, ertek: v };
      case "bool":
        if (v === "yes") return { ok: true, ertek: true };
        if (v === "no") return { ok: true, ertek: false };
        return nincs;
      case "szam": {
        if (!/^\d+$/.test(v)) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
        const n = Number(v);
        if (n < t.min || n > t.max) return { ok: false, hiba: `value of ${t.nev} out of range (${t.min}..${t.max})` };
        return { ok: true, ertek: n };
      }
      case "enum":
        return t.ertekek.includes(v) ? { ok: true, ertek: v } : nincs;
      case "hex": {
        if (!/^(0x[0-9a-fA-F]+|\d+)$/.test(v)) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
        const n = v.toLowerCase().startsWith("0x") ? parseInt(v.slice(2), 16) : Number(v);
        if (n < t.min || n > t.max) return { ok: false, hiba: `value of ${t.nev} out of range (0x${t.min.toString(16)}..0x${t.max.toString(16)})` };
        if (t.lepes && n % t.lepes !== 0) return { ok: false, hiba: `invalid value for argument ${t.nev}: must be a multiple of 0x${t.lepes.toString(16)}` };
        return { ok: true, ertek: n };
      }
      case "hid":
        return hidKeres(sw, v) ? { ok: true, ertek: v } : nincs;
      case "interfesz": {
        const i = interfeszKeres(sw, v);
        return i && (!t.fajtak || t.fajtak.includes(i.fajta)) ? { ok: true, ertek: v } : nincs;
      }
      case "interfeszLista": {
        if (v === "") return { ok: true, ertek: [] };
        const nevek = v.split(",");
        for (const n of nevek) {
          const i = interfeszKeres(sw, n);
          if (!i || t.fajtak && !t.fajtak.includes(i.fajta)) return nincs;
        }
        return { ok: true, ertek: [...new Set(nevek)] };
      }
      case "vlanLista": {
        if (!/^[\d,-]+$/.test(v) || v === "") return { ok: false, hiba: `invalid value for argument ${t.nev}` };
        const l = vlanListaElemez(v);
        if (!l) return { ok: false, hiba: `value of ${t.nev} out of range (1..4094)` };
        return { ok: true, ertek: v };
      }
      case "ipv4": {
        const n = ipSzam(v);
        return n === null || !/^\d+\.\d+\.\d+\.\d+$/.test(v) ? { ok: false, hiba: `invalid value for argument ${t.nev}` } : { ok: true, ertek: ipSzoveg(n) };
      }
      case "as": {
        if (!/^\d+$/.test(v)) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
        const n = Number(v);
        if (n < 1 || n > 4294967295) return { ok: false, hiba: `value of ${t.nev} out of range (1..4294967295)` };
        return { ok: true, ertek: n };
      }
      case "peldany":
        return (sw.bgpPeldanyok || []).some((p) => p.nev === v) ? { ok: true, ertek: v } : nincs;
      case "atjaro": {
        if (/^\d+\.\d+\.\d+\.\d+$/.test(v)) {
          const n = ipSzam(v);
          return n === null ? { ok: false, hiba: `invalid value for argument ${t.nev}` } : { ok: true, ertek: ipSzoveg(n) };
        }
        return interfeszKeres(sw, v) ? { ok: true, ertek: v } : nincs;
      }
      case "cim": {
        const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d{1,2}))?$/.exec(v);
        const n = m && ipSzam(m[1]);
        const hossz = m && m[2] !== void 0 ? Number(m[2]) : 32;
        if (n === null || !m || hossz > 32) return { ok: false, hiba: `invalid value for argument ${t.nev}` };
        return { ok: true, ertek: { cim: ipSzoveg(n), hossz } };
      }
      default:
        return nincs;
    }
  }
  function olvas(t, e, sw) {
    const raw = t.olvas ? t.olvas(e, sw) : e[t.mezo];
    if (t.tipus === "bool") return raw ? "yes" : "no";
    if (Array.isArray(raw)) return raw.join(",");
    return raw === void 0 || raw === null ? "" : String(raw);
  }
  function ir(t, e, ertek, sw) {
    if (t.ir) t.ir(e, ertek, sw);
    else e[t.mezo] = ertek;
  }
  function nevErtek(szoveg) {
    const h = szoveg.indexOf("=");
    return { nev: szoveg.slice(0, h), ertek: szoveg.slice(h + 1) };
  }
  function paramIllesztes(defs, nev) {
    const pontos = defs.find((d) => d.nev === nev);
    if (pontos) return pontos;
    const e = defs.filter((d) => d.nev.startsWith(nev));
    return e.length === 1 ? e[0] : null;
  }
  function elemekKeres(nyers, menu, sw) {
    const a = menu.adat;
    const mind = a.elemek(sw);
    const s = nyers.trim();
    if (s.startsWith("[")) {
      const belso7 = tokenekre(s.replace(/^\[\s*/, "").replace(/\s*\]$/, ""));
      if (!belso7.length || belso7[0].szoveg !== "find") return { ok: false, hiba: "expected end of command (line 1 column 2)" };
      let feltetelek = belso7.slice(1);
      if (feltetelek.length && feltetelek[0].szoveg === "where") feltetelek = feltetelek.slice(1);
      let talalt = mind;
      for (const f of feltetelek) {
        if (!f.szoveg.includes("=")) return { ok: false, hiba: "expected end of command" };
        const { nev, ertek } = nevErtek(f.szoveg);
        const t = a.tulajdonsagok.find((x) => x.nev === nev);
        if (!t) return { ok: false, hiba: "expected end of command" };
        const keresett = idezetNelkul(ertek);
        talalt = talalt.filter((e) => olvas(t, e, sw) === keresett);
      }
      return { ok: true, elemek: talalt };
    }
    const ki = [];
    for (const resz of s.split(",")) {
      let e = null;
      if (/^\d+$/.test(resz)) e = mind.filter((x) => !(a.dinamikusSzamNelkul && x._dinamikus))[Number(resz)];
      else if (a.nevMezo) {
        const t = a.tulajdonsagok.find((x) => x.nev === a.nevMezo);
        e = mind.find((x) => olvas(t, x, sw) === idezetNelkul(resz));
      }
      if (!e) return { ok: false, hiba: "no such item" };
      if (!ki.includes(e)) ki.push(e);
    }
    return { ok: true, elemek: ki };
  }
  function vegrehajt(sor2, k) {
    const tokenek = tokenekre(sor2);
    if (!tokenek.length) return { kimenet: [] };
    const u = utvonal(tokenek, k.menu);
    if (!u.ok) return { kimenet: [u.hiba] };
    if (!u.parancs) return { kimenet: [], ut: u.menu.ut };
    const kanonikus = `/${[...u.menu.ut, u.parancs].join(" ")}`;
    const r = parancsFuttat(u.menu, u.parancs, u.maradek, k);
    return { ...r, kanonikus };
  }
  function parancsFuttat(menu, parancs, tokenek, k) {
    const { sw } = k;
    const defs = nevesParameterek(parancs, menu);
    const poz = pozicios(parancs, menu);
    const ertekek2 = {};
    const kulcsszavak = [];
    let numbers = null;
    let cim2 = null;
    let cel = null;
    let feltetelek = null;
    for (const t of tokenek) {
      if (feltetelek) {
        feltetelek.push(t);
        continue;
      }
      if (parancs === "print" && t.szoveg.length >= 2 && "where".startsWith(t.szoveg)) {
        feltetelek = [];
        continue;
      }
      if (parancs === "move" && numbers !== null && cel === null && !t.szoveg.includes("=")) {
        cel = t.szoveg;
        continue;
      }
      if (t.szoveg.includes("=") && !t.szoveg.startsWith("[")) {
        const { nev, ertek } = nevErtek(t.szoveg);
        const d = paramIllesztes(defs, nev);
        if (!d) return { kimenet: [`expected end of command (line 1 column ${t.kezdet + 1})`] };
        const e = ertekElemez(d, ertek, sw);
        if (!e.ok) return { kimenet: [e.hiba] };
        ertekek2[d.nev] = e.ertek;
        continue;
      }
      if (elemesParancs(parancs, menu) && numbers === null) {
        numbers = t.szoveg;
        continue;
      }
      if (parancs === "ping" && cim2 === null) {
        cim2 = t.szoveg;
        continue;
      }
      const kulcs5 = poz.find((p) => p === t.szoveg || p.startsWith(t.szoveg));
      if (kulcs5) {
        kulcsszavak.push(kulcs5);
        continue;
      }
      return { kimenet: [`expected end of command (line 1 column ${t.kezdet + 1})`] };
    }
    switch (parancs) {
      case "print": {
        if (menu.adat.sajatPrint) return { kimenet: menu.adat.sajatPrint(sw, { feltetelek: feltetelek && whereSzuro(feltetelek, menu, sw) }) };
        if (!menu.adat.lista) return { kimenet: identityKiir(sw) };
        if (feltetelek) {
          const szuro = whereSzuro(feltetelek, menu, sw);
          if (typeof szuro === "string") return { kimenet: [szuro] };
          const mind = menu.adat.elemek(sw);
          const szamok = sorszamok(menu.adat, mind);
          const marad = mind.filter(szuro);
          const adat = { ...menu.adat, elemek: () => marad, eredetiSorszam: (e) => szamok[mind.indexOf(e)] };
          if (kulcsszavak.includes("stats")) return { kimenet: menu.adat.statisztika(sw, adat) };
          if (kulcsszavak.includes("detail") && adat.reszletek) return { kimenet: reszletesKiir(adat, sw, { detail: true }) };
          if (kulcsszavak.includes("detail") || adat.reszletesKiiras) return { kimenet: reszletesKiir(adat, sw) };
          return { kimenet: tablaKiir(adat, sw) };
        }
        if (kulcsszavak.includes("stats")) return { kimenet: menu.adat.statisztika(sw, menu.adat) };
        if (kulcsszavak.includes("detail") && menu.adat.reszletek) return { kimenet: reszletesKiir(menu.adat, sw, { detail: true }) };
        if (kulcsszavak.includes("detail") || menu.adat.reszletesKiiras) return { kimenet: reszletesKiir(menu.adat, sw) };
        return { kimenet: tablaKiir(menu.adat, sw) };
      }
      case "move": {
        if (numbers === null) return kerdez("numbers: ", (v) => v.trim() === "" ? { kimenet: [] } : mozgat(menu, v, null, k));
        return mozgat(menu, numbers, cel, k);
      }
      case "reset-counters":
        menu.adat.szamlalokNullaz(sw);
        return { kimenet: [] };
      case "export":
        return { kimenet: exportKiir(sw, menu, k.ora) };
      case "monitor": {
        const run = (nev) => {
          const ker = elemekKeres(nev, menu, sw);
          if (!ker.ok) return { kimenet: [ker.hiba] };
          return { kimenet: ker.elemek.flatMap((e, i) => [...i ? [""] : [], ...menu.adat.monitor(sw, e.elem || e)]) };
        };
        if (numbers === null) return kerdez("numbers: ", (v) => v.trim() === "" ? { kimenet: [] } : run(v));
        return run(numbers);
      }
      case "ping":
        if (cim2 === null) return kerdez("address: ", (v) => pingInditas(sw, v, ertekek2.count, ertekek2["src-address"]));
        return pingInditas(sw, cim2, ertekek2.count, ertekek2["src-address"]);
      case "add":
        return hozzaad(menu, ertekek2, k);
      case "set":
        if (!menu.adat.lista) {
          for (const [n, v] of Object.entries(ertekek2)) ir(menu.adat.tulajdonsagok.find((t) => t.nev === n), sw, v, sw);
          return { kimenet: [], valtozott: true };
        }
      // falls through
      case "remove":
      case "enable":
      case "disable":
        if (numbers === null) return kerdez("numbers: ", (v) => v.trim() === "" ? { kimenet: [] } : elemMuvelet(menu, parancs, v, ertekek2, k));
        return elemMuvelet(menu, parancs, numbers, ertekek2, k);
      default:
        return { kimenet: [] };
    }
  }
  function whereSzuro(tokenek, menu, sw) {
    const a = menu.adat;
    let fn = null;
    let kapocs = "and";
    for (const t of tokenek) {
      const sz = t.szoveg;
      if (sz === "and" || sz === "or") {
        kapocs = sz;
        continue;
      }
      const m = /^([a-z0-9.-]+)(=|~)(.*)$/.exec(sz);
      if (!m) return `syntax error (line 1 column ${t.kezdet + 1})`;
      const [, nev, op, nyers] = m;
      const tul = (a.tulajdonsagok || []).find((x) => x.nev === nev) || (a.szuroMezok || []).find((x) => x.nev === nev);
      if (!tul) return `expected end of command (line 1 column ${t.kezdet + 1})`;
      const ertek = idezetNelkul(nyers);
      const olvaso = (e) => tul.olvas || tul.mezo ? olvas(tul, e, sw) : "";
      let egy;
      if (op === "=") egy = (e) => olvaso(e) === ertek;
      else {
        let re;
        try {
          re = new RegExp(ertek);
        } catch (e) {
          return "invalid regular expression";
        }
        egy = (e) => re.test(olvaso(e));
      }
      if (!fn) fn = egy;
      else {
        const elozo = fn;
        fn = kapocs === "or" ? (e) => elozo(e) || egy(e) : (e) => elozo(e) && egy(e);
      }
      kapocs = "and";
    }
    return fn || (() => true);
  }
  function mozgat(menu, numbers, cel, k) {
    const a = menu.adat;
    const ker = elemekKeres(numbers, menu, k.sw);
    if (!ker.ok) return { kimenet: [ker.hiba] };
    let celElem = null;
    if (cel !== null) {
      const c = elemekKeres(cel, menu, k.sw);
      if (!c.ok) return { kimenet: [c.hiba] };
      celElem = c.elemek[0];
    }
    a.mozgat(k.sw, ker.elemek, celElem);
    if (a.utana) a.utana(k.sw);
    return { kimenet: [], valtozott: true };
  }
  function kerdez(prompt, folytat) {
    return { kimenet: [], kerdes: { prompt, folytat } };
  }
  function pingInditas(sw, cim2, db, forras) {
    const n = ipSzam(cim2);
    if (n === null) return { kimenet: ["invalid value for argument address"] };
    if (forras && !l3Portok(sw).some((p) => p.ip === forras)) return { kimenet: ["failure: src-address is not local"] };
    return { kimenet: [routerPingFolyamat(sw, ipSzoveg(n), db || 4, forras)] };
  }
  function hozzaad(menu, ertekek2, k) {
    const a = menu.adat;
    const hianyzo = a.tulajdonsagok.find((t) => t.kotelezo && ertekek2[t.nev] === void 0);
    if (hianyzo) {
      return kerdez(`${hianyzo.nev}: `, (v) => {
        if (v.trim() === "") return { kimenet: [] };
        const e = ertekElemez(hianyzo, v.trim(), k.sw);
        if (!e.ok) return { kimenet: [e.hiba] };
        return hozzaad(menu, { ...ertekek2, [hianyzo.nev]: e.ertek }, k);
      });
    }
    const r = a.hozzaad(k.sw, ertekek2);
    if (typeof r === "string") return { kimenet: [r] };
    for (const [n, v] of Object.entries(ertekek2)) ir(a.tulajdonsagok.find((t) => t.nev === n), r.elem, v, k.sw);
    if (a.utana) a.utana(k.sw);
    return { kimenet: [], valtozott: true };
  }
  function elemMuvelet(menu, parancs, numbers, ertekek2, k) {
    const { sw } = k;
    const a = menu.adat;
    const ker = elemekKeres(numbers, menu, sw);
    if (!ker.ok) return { kimenet: [ker.hiba] };
    for (const e of ker.elemek) {
      if (e._dinamikus) return { kimenet: ["failure: can not modify dynamic entry"] };
    }
    for (const e of ker.elemek) {
      if (parancs === "remove") {
        if (a.torol) a.torol(sw, e);
        continue;
      }
      const uj = parancs === "enable" ? { disabled: false } : parancs === "disable" ? { disabled: true } : ertekek2;
      if (a.modosit) {
        const h = a.modosit(sw, e, uj);
        if (h) return { kimenet: [h] };
      }
      for (const [n, v] of Object.entries(uj)) ir(a.tulajdonsagok.find((t) => t.nev === n), e, v, sw);
    }
    if (a.utana) a.utana(sw);
    return { kimenet: [], valtozott: true };
  }
  function sugoSorok(cim2, elemek) {
    const szel = Math.max(0, ...elemek.map((e) => e.nev.length));
    return [cim2, "", ...elemek.map((e) => `${e.nev.padEnd(szel)} -- ${e.sugo}`)];
  }
  function menuSugoElemek(menu) {
    const ki = [];
    if (menu.szulo) ki.push({ nev: "..", sugo: `vissza a(z) ${!menu.szulo.szulo ? "főmenübe" : `/${menu.szulo.ut.join("/")} menübe`}` });
    for (const a of menu.almenuk) ki.push({ nev: a.nev, sugo: `[menü] ${a.sugo}` });
    for (const p of parancsok(menu)) ki.push({ nev: p, sugo: PARANCS_SUGO[p] });
    return ki.sort((x, y) => x.nev === ".." ? -1 : y.nev === ".." ? 1 : x.nev.localeCompare(y.nev));
  }
  function ertekLehetosegek(t, sw) {
    if (t.lehetosegek) return t.lehetosegek(sw);
    switch (t.tipus) {
      case "bool":
        return [{ nev: "yes", sugo: "igen" }, { nev: "no", sugo: "nem" }];
      case "enum":
        return t.ertekek.map((v) => ({ nev: v, sugo: t.ertekSugo && t.ertekSugo[v] || "" }));
      case "hid":
        return sw.hidak.map((h) => ({ nev: h.nev, sugo: "bridge" }));
      case "peldany":
        return (sw.bgpPeldanyok || []).map((p) => ({ nev: p.nev, sugo: `BGP-példány${p.as ? ` (AS ${p.as})` : ""}` }));
      case "interfesz":
      case "interfeszLista": {
        const ifek = [...sw.portok.map((p) => ({ nev: p.nev, f: p.logikai ? "bond" : "ether" })), ...sw.hidak.map((h) => ({ nev: h.nev, f: "bridge" })), ...sw.vlanIfek.map((v) => ({ nev: v.nev, f: "vlan" }))];
        return ifek.filter((i) => !t.fajtak || t.fajtak.includes(i.f)).map((i) => ({ nev: i.nev, sugo: i.f === "ether" ? "port" : i.f }));
      }
      default:
        return [];
    }
  }
  function ertekForma(t) {
    if (t.forma) return t.forma;
    switch (t.tipus) {
      case "szam":
        return `szám: ${t.min}..${t.max}`;
      case "hex":
        return `hexa vagy tízes szám: 0x${t.min.toString(16)}..0x${t.max.toString(16)}, ${t.lepes ? `0x${t.lepes.toString(16)} többszöröse` : ""}`;
      case "vlanLista":
        return "VLAN-azonosító(k), pl. 10 vagy 10,20 vagy 30-35";
      case "atjaro":
        return "IP-cím vagy interfész neve";
      case "cim":
        return "IP-cím/előtaghossz, pl. 192.168.99.2/24";
      case "ipv4":
        return "IP-cím, pl. 10.0.12.2";
      case "as":
        return "AS-szám: 1..4294967295";
      case "interfeszLista":
        return "interfésznevek vesszővel elválasztva, pl. ether23,ether24";
      case "nev":
        return "név";
      case "szoveg":
        return "szöveg (szóközzel: idézőjelek között)";
      default:
        return "";
    }
  }
  function sugo2(sor2, k) {
    const vegeUres = sor2 === "" || /\s$/.test(sor2);
    const tokenek = tokenekre(sor2);
    const utolso = vegeUres ? null : tokenek[tokenek.length - 1];
    const elozok = utolso ? tokenek.slice(0, -1) : tokenek;
    const u = utvonal(elozok, k.menu);
    if (!u.ok) return [u.hiba];
    if (!u.parancs) {
      let menu = u.menu;
      let resz2 = utolso ? utolso.szoveg : "";
      if (resz2.includes("/")) {
        const r = utvonal([{ szoveg: resz2.slice(0, resz2.lastIndexOf("/") + 1) || "/", kezdet: 0 }], menu);
        if (!r.ok || r.parancs) return [r.ok ? "" : r.hiba];
        menu = r.menu;
        resz2 = resz2.slice(resz2.lastIndexOf("/") + 1);
      }
      const elemek2 = menuSugoElemek(menu).filter((e) => e.nev.startsWith(resz2));
      return sugoSorok(!menu.szulo ? "Főmenü" : menu.sugo, elemek2);
    }
    const defs = nevesParameterek(u.parancs, u.menu);
    if (utolso && utolso.szoveg.includes("=") && !utolso.szoveg.startsWith("[")) {
      const { nev, ertek } = nevErtek(utolso.szoveg);
      const d = paramIllesztes(defs, nev);
      if (!d) return [`expected end of command (line 1 column ${utolso.kezdet + 1})`];
      const l = ertekLehetosegek(d, k.sw).filter((e) => e.nev.startsWith(ertek));
      if (l.length) return sugoSorok(`${d.nev} -- ${d.sugo}`, l);
      return [`${d.nev} -- ${d.sugo}`, ertekForma(d)].filter(Boolean);
    }
    const parameterek = u.maradek;
    const hasznalt = parameterek.map((t) => t.szoveg.includes("=") ? nevErtek(t.szoveg).nev : null).filter(Boolean);
    const vanPozicios = parameterek.some((t) => !t.szoveg.includes("=") || t.szoveg.startsWith("["));
    const resz = utolso ? utolso.szoveg : "";
    const elemek = defs.filter((d) => !hasznalt.includes(d.nev) && d.nev.startsWith(resz)).map((d) => ({ nev: d.nev, sugo: d.sugo }));
    if (elemesParancs(u.parancs, u.menu) && !vanPozicios) {
      elemek.unshift({ nev: "<numbers>", sugo: "melyik elem(ek): sorszám a print szerint (0, 1 …), név, vagy [find …]" });
    }
    const POZ_SUGO = { detail: "részletes lista, minden beállítással", stats: "a szabályok számlálói (bájt, csomag)", where: "csak a feltételnek megfelelő elemek (pl. where chain=forward)", once: "egyszeri kiírás" };
    for (const p of pozicios(u.parancs, u.menu)) if (p.startsWith(resz)) elemek.push({ nev: p, sugo: POZ_SUGO[p] || "" });
    if (u.parancs === "ping" && !vanPozicios) elemek.unshift({ nev: "<address>", sugo: "a pingelendő IP-cím" });
    return sugoSorok(PARANCS_SUGO[u.parancs], elemek);
  }
  function kozosElotag(lista7) {
    if (!lista7.length) return "";
    let p = lista7[0];
    for (const s of lista7) while (!s.startsWith(p)) p = p.slice(0, -1);
    return p;
  }
  function kiegeszit2(sor2, k) {
    if (sor2 === "" || /\s$/.test(sor2)) return null;
    const tokenek = tokenekre(sor2);
    const utolso = tokenek[tokenek.length - 1];
    const u = utvonal(tokenek.slice(0, -1), k.menu);
    if (!u.ok) return null;
    const eleje = sor2.slice(0, utolso.kezdet);
    const s = utolso.szoveg;
    if (!u.parancs) {
      let menu = u.menu;
      const perPoz = s.lastIndexOf("/");
      let resz = s;
      if (perPoz >= 0) {
        const r = utvonal([{ szoveg: s.slice(0, perPoz + 1), kezdet: 0 }], menu);
        if (!r.ok || r.parancs) return null;
        menu = r.menu;
        resz = s.slice(perPoz + 1);
      }
      const nevek2 = [...menu.almenuk.map((a) => a.nev), ...parancsok(menu)].filter((n) => n.startsWith(resz));
      if (!nevek2.length) return null;
      const uj2 = nevek2.length === 1 ? `${nevek2[0]} ` : kozosElotag(nevek2);
      if (uj2.length <= resz.length) return null;
      return eleje + s.slice(0, perPoz + 1) + uj2;
    }
    const defs = nevesParameterek(u.parancs, u.menu);
    if (s.includes("=") && !s.startsWith("[")) {
      const { nev, ertek } = nevErtek(s);
      const d = paramIllesztes(defs, nev);
      if (!d) return null;
      const lista7 = d.tipus === "interfeszLista" ? ertek.split(",") : [ertek];
      const reszErtek = lista7[lista7.length - 1];
      const nevek2 = ertekLehetosegek(d, k.sw).map((e) => e.nev).filter((n) => n.startsWith(reszErtek));
      if (!nevek2.length) return null;
      const uj2 = nevek2.length === 1 ? nevek2[0] : kozosElotag(nevek2);
      if (uj2.length <= reszErtek.length) return null;
      lista7[lista7.length - 1] = uj2;
      return `${eleje}${d.nev}=${lista7.join(",")}${nevek2.length === 1 && d.tipus !== "interfeszLista" ? " " : ""}`;
    }
    const nevek = [...defs.map((d) => `${d.nev}=`), ...pozicios(u.parancs, u.menu)].filter((n) => n.startsWith(s));
    if (!nevek.length) return null;
    const uj = nevek.length === 1 ? nevek[0] : kozosElotag(nevek);
    if (uj.length <= s.length) return null;
    return eleje + uj;
  }

  // src/gyartok/routeros/munkamenet.js
  var TORTENET_MERET2 = 50;
  var KAPCSOLAT_FIGYELES = 500;
  var KAPCSOLAT_TURES = 2e3;
  var VISSZAVONAS_IDO = 1e4;
  var RouterOsMunkamenet = class {
    /**
     * @param {Object} p
     * @param {Object} p.eszkoz – a MikroTik switch (modell/mikrotik.js)
     * @param {Ora} [p.ora]
     * @param {{mod: 'konzol'}|{mod: 'ssh', honnan: Object, ip: string}} [p.kapcsolat]
     */
    constructor({ eszkoz, ora, kapcsolat }) {
      this.eszkoz = eszkoz;
      this.ora = ora || new Ora();
      this.felirat = "RouterOS-szerű parancssor";
      this.vanCtrlZ = false;
      this.f1Sugo = true;
      this.ut = [];
      this.kontextus = {};
      this.mod = "routeros";
      this.tortenetLista = [];
      this.varakozas = null;
      this.figyelok = [];
      this.utolsoKanonikus = "";
      this.safeMode = false;
      this.mentes = null;
      this.kapcsolat = kapcsolat && kapcsolat.mod === "ssh" ? { ...kapcsolat } : { mod: "konzol" };
      this.allapot = "el";
      this.ujraBelepesek = 0;
      this.rosszIdo = null;
      this.figyeles = null;
      if (this.kapcsolat.mod === "ssh") this.figyelesIndit();
    }
    figyel(fn) {
      this.figyelok.push(fn);
    }
    /** @private */
    ertesit() {
      for (const fn of this.figyelok) fn();
    }
    /** A terminál fejléce. */
    fejlec() {
      if (this.allapot === "megszakadt") return `${this.kapcsolat.honnan.hostname} – parancssor (nincs kapcsolat a switch-csel)`;
      if (this.kapcsolat.mod === "ssh") return `${this.eszkoz.hostname} – SSH (${this.kapcsolat.honnan.hostname} → ${this.kapcsolat.ip})`;
      return `${this.eszkoz.hostname} – konzol`;
    }
    prompt() {
      if (this.varakozas) return this.varakozas.prompt;
      if (this.allapot === "megszakadt") return "C:\\>";
      const menu = this.ut.length ? `/${this.ut.join("/")}` : "";
      const vege = this.safeMode ? "<SAFE>" : ">";
      return `[${this.eszkoz.felhasznalo}@${this.eszkoz.hostname}] ${menu}${vege} `;
    }
    tortenet() {
      return this.tortenetLista;
    }
    /** @private */
    kornyezet() {
      return { sw: this.eszkoz, menu: menuUtbol2(this.ut, this.eszkoz) || menufa(this.eszkoz), ora: this.ora };
    }
    /**
     * Egy beírt sor feldolgozása.
     * @returns {{kimenet: Array, lapozhato: boolean}}
     */
    bevitel(sor2) {
      if (this.varakozas) {
        const { folytat } = this.varakozas;
        this.varakozas = null;
        return this.eredmeny(folytat(sor2));
      }
      if (this.allapot === "megszakadt") return { kimenet: this.pcParancs(sor2), lapozhato: false };
      this.utolsoKanonikus = "";
      if (sor2.trim() === "") return { kimenet: [], lapozhato: false };
      if (this.tortenetLista[this.tortenetLista.length - 1] !== sor2) this.tortenetLista.push(sor2);
      while (this.tortenetLista.length > TORTENET_MERET2) this.tortenetLista.shift();
      return this.eredmeny(vegrehajt(sor2, this.kornyezet()));
    }
    /** @private – a parancs eredményének feldolgozása (menüváltás, kérdés, változás) */
    eredmeny(r) {
      if (r.ut) this.ut = r.ut;
      if (r.kerdes) {
        const k = r.kerdes;
        this.varakozas = { prompt: k.prompt, folytat: (v) => k.folytat(v) };
      }
      if (r.kanonikus) this.utolsoKanonikus = r.kanonikus;
      if (r.valtozott && this.eszkoz.halozat) this.eszkoz.halozat.esemeny({ tipus: "allapot" });
      this.ertesit();
      if (r.valtozott) this.kapcsolatEllenoriz();
      return { kimenet: r.kimenet || [], lapozhato: false };
    }
    sugo(sor2) {
      if (this.varakozas) return { kimenet: [], sor: sor2 };
      if (this.allapot === "megszakadt") {
        return {
          kimenet: [
            "[Szimulátor] Most a(z) " + this.kapcsolat.honnan.hostname + " gép parancssorában vagy. Amit itt írhatsz:",
            "[Szimulátor]   ssh admin@<cím>  – belépés a switchre a hálózaton át (a switch egyik IP-címére)",
            "[Szimulátor]   konzol           – a soros konzolkábel (mindig működik, de oda kell menni a switchhez)"
          ],
          sor: sor2
        };
      }
      return { kimenet: sugo2(sor2, this.kornyezet()), sor: sor2 };
    }
    kiegeszit(sor2) {
      if (this.varakozas || this.allapot === "megszakadt") return null;
      return kiegeszit2(sor2, this.kornyezet());
    }
    // -------------------------------------------------------------------------
    // Safe Mode
    // -------------------------------------------------------------------------
    /**
     * Ctrl+X: Safe Mode be/ki.
     * @returns {{kimenet: string[]}}
     */
    ctrlX() {
      if (this.allapot !== "el" || this.varakozas) return { kimenet: [] };
      let kimenet;
      if (!this.safeMode) {
        this.safeMode = true;
        this.mentes = this.eszkoz.tipus === "router" ? mtRouterMentes(this.eszkoz) : konfigMentes(this.eszkoz);
        kimenet = ["[Safe Mode taken]"];
      } else {
        this.safeMode = false;
        this.mentes = null;
        kimenet = ["[Safe Mode released]"];
      }
      this.ertesit();
      return { kimenet };
    }
    /** @private – a Safe Mode óta tett változtatások visszavonása */
    visszavon(mentes2) {
      const sw = this.eszkoz;
      const valtozott9 = sw.tipus === "router" ? mtRouterVisszaallit(sw, mentes2) : konfigVisszaallit(sw, mentes2);
      for (const p of valtozott9) portValtozott(sw, p);
      if (sw.tipus === "router") bgpValtozott(sw);
      if (sw.halozat) sw.halozat.esemeny({ tipus: "allapot" });
    }
    // -------------------------------------------------------------------------
    // Hálózati kezelés (SSH) – figyelés, megszakadás, újracsatlakozás
    // -------------------------------------------------------------------------
    /** Él-e most az út a kezelő PC és a switch címe között. */
    kapcsolatElo() {
      const h = this.eszkoz.halozat;
      if (this.kapcsolat.mod !== "ssh" || !h) return true;
      return kezelhetoE(h, this.kapcsolat.honnan, this.eszkoz, this.kapcsolat.ip);
    }
    /** @private */
    figyelesIndit() {
      if (this.figyeles) return;
      const tick2 = () => {
        this.figyeles = null;
        if (this.allapot !== "el" || this.kapcsolat.mod !== "ssh") return;
        this.kapcsolatEllenoriz();
        if (this.allapot === "el" && this.kapcsolat.mod === "ssh") this.figyeles = this.ora.utemez(KAPCSOLAT_FIGYELES, tick2);
      };
      this.figyeles = this.ora.utemez(KAPCSOLAT_FIGYELES, tick2);
    }
    /** @private – ha az út elég ideje nem él, megszakad a kapcsolat */
    kapcsolatEllenoriz() {
      if (this.allapot !== "el" || this.kapcsolat.mod !== "ssh") return;
      if (this.kapcsolatElo()) {
        this.rosszIdo = null;
        return;
      }
      if (this.rosszIdo === null) {
        this.rosszIdo = this.ora.ido;
        return;
      }
      if (this.ora.ido - this.rosszIdo >= KAPCSOLAT_TURES) this.megszakad();
    }
    /** @private */
    aszinkron(sor2) {
      const h = this.eszkoz.halozat;
      if (h) h.esemeny({ tipus: "naplo", eszkoz: this.eszkoz, sor: sor2 });
    }
    /** @private – a kapcsolat megszakadt */
    megszakad() {
      const k = this.kapcsolat;
      this.allapot = "megszakadt";
      this.varakozas = null;
      this.rosszIdo = null;
      this.aszinkron(`[Szimulátor] Megszakadt a kapcsolat: ${k.honnan.hostname} nem éri el a switch ${k.ip} címét (az SSH-kapcsolat lefagyott, majd bezárult).`);
      if (this.safeMode) {
        const mentes2 = this.mentes;
        this.safeMode = false;
        this.mentes = null;
        this.aszinkron(`[Szimulátor] A switch Safe Mode-ban volt: hamarosan visszavonja a Safe Mode óta tett változtatásokat (a valódi eszközön a TCP időtúllépése miatt ez kb. 9 perc; itt ${VISSZAVONAS_IDO / 1e3} másodperc).`);
        this.ora.utemez(VISSZAVONAS_IDO, () => {
          this.visszavon(mentes2);
          this.aszinkron(`[Szimulátor] ${this.eszkoz.hostname} visszavonta a változtatásokat. Lépj be újra: ssh admin@${k.ip}`);
          this.ertesit();
        });
      } else {
        this.aszinkron("[Szimulátor] Safe Mode nélkül a változtatások megmaradtak. Ha a switch egyik címét sem éred el, kizártad magad: csak a soros konzolkábellel tudsz belépni (konzol).");
      }
      this.aszinkron("[Szimulátor] Most a gép parancssorában vagy: ssh admin@<cím> vagy konzol (a ? megmutatja).");
      this.ertesit();
    }
    /** @private – parancs a kezelő PC parancssorában (kapcsolat nélkül) */
    pcParancs(sor2) {
      const s = sor2.trim();
      if (!s) return [];
      if (/^konzol$/i.test(s)) {
        this.kapcsolat = { mod: "konzol" };
        this.allapot = "el";
        this.ujraBelepesek++;
        this.ut = [];
        this.ertesit();
        return [`[Szimulátor] A konzolkábellel csatlakoztál ${this.eszkoz.hostname} soros portjára (ehhez a valóságban oda kell menni a switchhez).`];
      }
      const m = /^ssh\s+(?:(\S+)@)?(\d+\.\d+\.\d+\.\d+)$/i.exec(s);
      if (!m) {
        if (/^ssh\b/i.test(s)) return ["usage: ssh [-l login_name] [user@]hostname"];
        return [`[Szimulátor] Itt csak az ssh és a konzol parancs működik; a gép többi parancsához kattints a rajzon a gépre (${this.kapcsolat.honnan.hostname}).`];
      }
      const ip = m[2];
      const h = this.eszkoz.halozat;
      const ok = h && kezelhetoE(h, this.kapcsolat.honnan, this.eszkoz, ip);
      if (!ok) return [{ varj: 1500 }, `ssh: connect to host ${ip} port 22: Connection timed out`];
      this.kapcsolat = { mod: "ssh", honnan: this.kapcsolat.honnan, ip };
      this.allapot = "el";
      this.ujraBelepesek++;
      this.ut = [];
      this.rosszIdo = null;
      this.figyelesIndit();
      this.ertesit();
      return [`[Szimulátor] Bejelentkezve: ${this.eszkoz.hostname} (${ip}), felhasználó: ${m[1] || "admin"}.`];
    }
  };

  // src/gyartok/index.js
  var GYARTOK = {
    cisco: { nev: "Cisco", felirat: "IOS-szerű parancssor" },
    mikrotik: { nev: "MikroTik", felirat: "RouterOS-szerű parancssor" }
  };
  function gyartoja(eszkoz) {
    return eszkoz && eszkoz.gyarto || "cisco";
  }
  function munkamenetKeszit(eszkoz, ora, kapcsolat) {
    if (gyartoja(eszkoz) === "mikrotik") return new RouterOsMunkamenet({ eszkoz, ora, kapcsolat });
    return new Munkamenet({ szemelyiseg: szemelyiseg(eszkoz), eszkoz, ora });
  }

  // src/nezet/terminal.js
  var OLDAL_SOROK = 23;
  var MAX_SOROK = 1e3;
  function elem(tag, osztaly2, szoveg) {
    const e = document.createElement(tag);
    if (osztaly2) e.className = osztaly2;
    if (szoveg !== void 0) e.textContent = szoveg;
    return e;
  }
  var Terminal = class {
    /**
     * @param {HTMLElement} szulo – ide kerül a terminál
     * @param {import('../cli/terminal-munkamenet.js').Munkamenet} munkamenet
     * @param {{cim?: string, parancsUtan?: (sor: string) => void}} [beallitasok]
     */
    constructor(szulo, munkamenet, beallitasok = {}) {
      this.mm = munkamenet;
      this.beallitasok = beallitasok;
      this.tortenetIndex = null;
      this.piszkozat = "";
      this.foglalt = false;
      this.lapozas = null;
      this.doboz = elem("section", "hsz-terminal");
      this.doboz.setAttribute("aria-label", munkamenet.felirat || "IOS-szerű parancssor");
      this.fej = elem("div", "hsz-terminal__fej");
      this.fejCim = elem("span", "hsz-terminal__cim");
      this.fej.append(elem("span", "hsz-terminal__pottyok"), this.fejCim);
      this.kepernyo = elem("div", "hsz-terminal__kepernyo");
      this.kimenet = elem("div", "hsz-terminal__kimenet");
      this.kimenet.setAttribute("role", "log");
      this.kimenet.setAttribute("aria-live", "polite");
      this.sor = elem("div", "hsz-terminal__sor");
      this.promptElem = elem("span", "hsz-terminal__prompt");
      this.bevitel = elem("input", "hsz-terminal__bevitel");
      Object.assign(this.bevitel, { type: "text", autocomplete: "off", spellcheck: false });
      this.bevitel.setAttribute("autocapitalize", "off");
      this.bevitel.setAttribute("autocorrect", "off");
      this.bevitel.setAttribute("aria-label", "Parancs");
      this.bevitel.setAttribute("enterkeyhint", "send");
      this.sor.append(this.promptElem, this.bevitel);
      this.kepernyo.append(this.kimenet, this.sor);
      this.gombsor = elem("div", "hsz-terminal__gombok");
      this.gombok = {
        sugo: this.gomb("?", "Súgó", () => this.sugo()),
        tab: this.gomb("Tab", "Kiegészítés", () => this.tab()),
        fel: this.gomb("↑", "Előző parancs", () => this.tortenetLep(-1)),
        le: this.gomb("↓", "Következő parancs", () => this.tortenetLep(1)),
        ctrlz: this.gomb("Ctrl+Z", "Kilépés a konfigurációs módból", () => this.ctrlZ()),
        ctrlx: this.gomb("Ctrl+X", "Safe Mode be/ki (a változtatások visszavonhatók, ha megszakad a kapcsolat)", () => this.ctrlX()),
        tovabb: this.gomb("Tovább", "Következő oldal (szóköz)", () => this.lapozasLep("oldal")),
        kilep: this.gomb("Kilépés", "A lista vége (q)", () => this.lapozasLep("kilep"))
      };
      this.doboz.append(this.fej, this.kepernyo, this.gombsor);
      szulo.append(this.doboz);
      this.bevitel.addEventListener("keydown", (e) => this.billentyu(e));
      this.bevitel.addEventListener("input", () => this.bevitelValtozott());
      this.kepernyo.addEventListener("click", () => {
        if (!window.getSelection || String(window.getSelection()) === "") this.fokusz();
      });
      this.kepernyo.tabIndex = -1;
      this.kepernyo.addEventListener("keydown", (e) => {
        if (this.lapozas && e.target === this.kepernyo) this.lapozasBillentyu(e);
      });
      this.frissitPrompt();
      this.gombAllapot();
    }
    /** @private */
    gomb(felirat, cim2, fn) {
      const g = elem("button", "hsz-terminal__gomb", felirat);
      g.type = "button";
      g.title = cim2;
      g.setAttribute("aria-label", cim2);
      g.addEventListener("mousedown", (e) => e.preventDefault());
      g.addEventListener("click", () => {
        fn();
        if (!this.lapozas) this.fokusz();
      });
      this.gombsor.append(g);
      return g;
    }
    fokusz() {
      if (this.lapozas) this.kepernyo.focus({ preventScroll: true });
      else this.bevitel.focus({ preventScroll: true });
    }
    /** A fejléc felirata (pl. a gépnév). */
    cim(szoveg) {
      this.fejCim.textContent = szoveg;
    }
    // -------------------------------------------------------------------------
    // Kiírás
    // -------------------------------------------------------------------------
    /** Egy kimeneti sor. A „[Szimulátor]” kezdetű sorok a szimulátor saját megjegyzései. */
    kiirSor(szoveg) {
      const s = elem("div", "hsz-terminal__kisor");
      if (szoveg.startsWith("[Szimulátor]")) s.classList.add("hsz-terminal__megjegyzes");
      s.textContent = szoveg === "" ? " " : szoveg;
      this.kimenet.append(s);
      this.vagas();
    }
    /** A beírt sor visszaírása: sárga prompt + fehér parancs. */
    visszhang(prompt, szoveg) {
      const s = elem("div", "hsz-terminal__kisor");
      s.append(elem("span", "hsz-terminal__prompt", prompt), document.createTextNode(szoveg));
      if (!prompt && !szoveg) s.textContent = " ";
      this.kimenet.append(s);
      this.vagas();
    }
    /** @private – a túl régi sorok eldobása, és görgetés az aljára */
    vagas() {
      while (this.kimenet.childElementCount > MAX_SOROK) this.kimenet.firstElementChild.remove();
      this.kepernyo.scrollTop = this.kepernyo.scrollHeight;
    }
    frissitPrompt() {
      this.promptElem.textContent = this.mm.prompt();
    }
    /** @private */
    gombAllapot() {
      const lapoz = !!this.lapozas;
      const nincs = {
        sugo: this.mm.sugoBillentyu === false,
        tab: this.mm.vanTab === false,
        ctrlz: this.mm.vanCtrlZ === false,
        ctrlx: typeof this.mm.ctrlX !== "function"
      };
      for (const [nev, g] of Object.entries(this.gombok)) {
        const lapozoGomb = nev === "tovabb" || nev === "kilep";
        g.hidden = lapoz ? !lapozoGomb : lapozoGomb || !!nincs[nev];
        g.disabled = this.foglalt && !lapoz;
      }
    }
    /**
     * Magától érkező sor (pl. az eszköz naplóüzenete, %LINK-3-UPDOWN): a beírás alatt álló
     * sor fölé kerül, a gépelést nem zavarja.
     */
    aszinkronSor(szoveg) {
      this.kiirSor(szoveg);
    }
    /**
     * Kimenet kiírása sorban. A { varj: ms } elemeknél vár; a { folyamat } elem fokozatosan ír
     * (pl. a ping válaszai, ahogy megérkeznek); { torles } = képernyőtörlés. Lapozható kimenetnél
     * oldalanként megáll (--More--).
     * @param {Array<string|{varj:number}|{folyamat: Function}|{torles: true}>} elemek
     * @param {boolean} lapozhato
     */
    async kiirMind(elemek, lapozhato) {
      this.foglalt = true;
      this.sor.hidden = true;
      this.gombAllapot();
      if (lapozhato && elemek.length > OLDAL_SOROK) {
        await new Promise((kesz) => this.lapozasIndit(elemek, kesz));
      } else {
        for (const e of elemek) {
          if (typeof e === "string") this.kiirSor(e);
          else if (e.folyamat) {
            let folytatott = null;
            const kiir = (sor2) => {
              folytatott = null;
              this.kiirSor(sor2);
            };
            const hozzafuz = (t) => {
              if (!folytatott) {
                folytatott = elem("div", "hsz-terminal__kisor");
                this.kimenet.append(folytatott);
              }
              folytatott.textContent += t;
              this.vagas();
            };
            await new Promise((kesz) => e.folyamat(kiir, kesz, hozzafuz));
          } else if (e.torles) this.kimenet.textContent = "";
          else await new Promise((r) => setTimeout(r, e.varj));
        }
      }
      this.foglalt = false;
      this.sor.hidden = false;
      this.frissitPrompt();
      this.gombAllapot();
      this.vagas();
      this.fokusz();
    }
    // -------------------------------------------------------------------------
    // Lapozás (--More--)
    // -------------------------------------------------------------------------
    /** @private */
    lapozasIndit(sorok2, kesz) {
      this.lapozas = { sorok: sorok2.filter((s) => typeof s === "string"), hol: 0, kesz, more: null };
      this.lapozasKiir(OLDAL_SOROK);
    }
    /** @private – `db` sor kiírása, utána --More--, vagy vége */
    lapozasKiir(db) {
      const l = this.lapozas;
      if (l.more) l.more.remove();
      const veg = Math.min(l.sorok.length, l.hol + db);
      for (; l.hol < veg; l.hol++) this.kiirSor(l.sorok[l.hol]);
      if (l.hol >= l.sorok.length) return this.lapozasVege();
      l.more = elem("div", "hsz-terminal__kisor hsz-terminal__more", " --More-- ");
      this.kimenet.append(l.more);
      this.vagas();
      this.gombAllapot();
      this.kepernyo.focus({ preventScroll: true });
    }
    /** @private */
    lapozasVege() {
      const l = this.lapozas;
      if (l.more) l.more.remove();
      this.lapozas = null;
      l.kesz();
    }
    /** @private */
    lapozasLep(mit) {
      if (!this.lapozas) return;
      if (mit === "oldal") this.lapozasKiir(OLDAL_SOROK);
      else if (mit === "sor") this.lapozasKiir(1);
      else this.lapozasVege();
    }
    /** @private */
    lapozasBillentyu(e) {
      e.preventDefault();
      if (e.key === " ") this.lapozasLep("oldal");
      else if (e.key === "Enter") this.lapozasLep("sor");
      else if (e.key.length === 1 || e.key === "Escape") this.lapozasLep("kilep");
    }
    // -------------------------------------------------------------------------
    // Bevitel
    // -------------------------------------------------------------------------
    /** @private */
    billentyu(e) {
      if (this.lapozas) return this.lapozasBillentyu(e);
      if (this.foglalt) {
        e.preventDefault();
        return;
      }
      const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
      const k = e.key;
      if (k === "Enter") {
        e.preventDefault();
        this.enter();
      } else if (k === "Tab") {
        e.preventDefault();
        this.tab();
      } else if (k === "?" && this.mm.sugoBillentyu !== false || k === "F1" && this.mm.f1Sugo) {
        e.preventDefault();
        this.sugo();
      } else if (k === "ArrowUp" || ctrl && (k === "p" || k === "P")) {
        e.preventDefault();
        this.tortenetLep(-1);
      } else if (k === "ArrowDown" || ctrl && (k === "n" || k === "N")) {
        e.preventDefault();
        this.tortenetLep(1);
      } else if (ctrl && (k === "z" || k === "Z")) {
        e.preventDefault();
        this.ctrlZ();
      } else if (ctrl && (k === "x" || k === "X") && typeof this.mm.ctrlX === "function") {
        e.preventDefault();
        this.ctrlX();
      } else if (ctrl && (k === "a" || k === "A")) {
        e.preventDefault();
        this.bevitel.setSelectionRange(0, 0);
      } else if (ctrl && (k === "e" || k === "E")) {
        e.preventDefault();
        const n = this.bevitel.value.length;
        this.bevitel.setSelectionRange(n, n);
      }
    }
    /** Telefonon a ? nem mindig jön billentyűeseményként: itt kapjuk el. */
    bevitelValtozott() {
      if (this.mm.sugoBillentyu === false) return;
      const v = this.bevitel.value;
      const hol = v.indexOf("?");
      if (hol >= 0) {
        this.bevitel.value = v.slice(0, hol) + v.slice(hol + 1);
        this.bevitel.setSelectionRange(hol, hol);
        this.sugo();
      }
    }
    /** @private */
    enter() {
      const szoveg = this.bevitel.value;
      const prompt = this.mm.prompt();
      this.bevitel.value = "";
      this.tortenetIndex = null;
      this.visszhang(prompt, szoveg);
      const r = this.mm.bevitel(szoveg);
      if (this.beallitasok.parancsUtan && szoveg.trim() !== "") this.beallitasok.parancsUtan(szoveg);
      this.kiirMind(r.kimenet, r.lapozhato);
    }
    /** ? – súgó a kurzor előtti szöveghez; utána a sor visszakerül a mezőbe. */
    sugo() {
      var _a;
      if (this.foglalt) return;
      const teljes = this.bevitel.value;
      const kurzor = (_a = this.bevitel.selectionStart) != null ? _a : teljes.length;
      const eleje = teljes.slice(0, kurzor);
      this.visszhang(this.mm.prompt(), eleje + "?");
      const r = this.mm.sugo(eleje);
      for (const s of r.kimenet) this.kiirSor(s);
      this.bevitel.value = eleje;
      this.frissitPrompt();
      this.fokusz();
    }
    /** Tab – kiegészítés (ha nem egyértelmű, nem változik semmi, mint a valódi eszközön). */
    tab() {
      if (this.foglalt) return;
      const uj = this.mm.kiegeszit(this.bevitel.value);
      if (uj !== null) this.bevitel.value = uj;
      const n = this.bevitel.value.length;
      this.bevitel.setSelectionRange(n, n);
    }
    /** Ctrl+Z – vissza a privilegizált módba. */
    ctrlZ() {
      if (this.foglalt || this.mm.vanCtrlZ === false) return;
      const prompt = this.mm.prompt();
      const szoveg = this.bevitel.value;
      this.bevitel.value = "";
      this.tortenetIndex = null;
      this.visszhang(prompt, szoveg + "^Z");
      const r = this.mm.ctrlZ();
      this.kiirMind(r.kimenet, false);
    }
    /** Ctrl+X – (RouterOS) Safe Mode be/ki; a beírás alatt álló sor megmarad. */
    ctrlX() {
      if (this.foglalt || typeof this.mm.ctrlX !== "function") return;
      const r = this.mm.ctrlX();
      for (const sor2 of r.kimenet) this.kiirSor(sor2);
      this.frissitPrompt();
      this.fokusz();
    }
    /** Előzmények: -1 = régebbi, +1 = újabb. */
    tortenetLep(irany) {
      if (this.foglalt) return;
      const lista7 = this.mm.tortenet();
      if (lista7.length === 0) return;
      if (this.tortenetIndex === null) {
        if (irany > 0) return;
        this.piszkozat = this.bevitel.value;
        this.tortenetIndex = lista7.length;
      }
      const uj = this.tortenetIndex + irany;
      if (uj < 0) return;
      if (uj >= lista7.length) {
        this.tortenetIndex = null;
        this.bevitel.value = this.piszkozat;
      } else {
        this.tortenetIndex = uj;
        this.bevitel.value = lista7[uj];
      }
      const n = this.bevitel.value.length;
      requestAnimationFrame(() => this.bevitel.setSelectionRange(n, n));
    }
  };

  // src/nezet/topologia.js
  var SVG_NS = "http://www.w3.org/2000/svg";
  function svg(tag, attr = {}, szoveg) {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v));
    if (szoveg !== void 0) e.textContent = szoveg;
    return e;
  }
  var SW = { szel: 520, mag: 96, portSzel: 22, portMag: 17, koz: 4, nagyitas: 0.6 };
  var PC = { szel: 80, mag: 66 };
  var RT = { szel: 76, mag: 48 };
  var MOD_SZOVEG = { access: "access", trunk: "trunk", "dinamikus-auto": "dynamic auto", "dinamikus-kezdemenyezo": "dynamic desirable" };
  function adatFeliratok(adat) {
    return adat && adat.feliratok || [];
  }
  function swPortHely(p) {
    const sorszam = p.szam.includes("/") ? Number(p.szam.split("/")[1]) : Number(p.szam);
    const kezdX = 82;
    if (p.tipus === "FastEthernet" || p.tipus === "ether") {
      const oszlop = Math.floor((sorszam - 1) / 2);
      const csoport = Math.floor(oszlop / 6);
      return {
        x: kezdX + oszlop * (SW.portSzel + SW.koz) + csoport * 10,
        y: sorszam % 2 === 1 ? 24 : 24 + SW.portMag + 14,
        sorszam
      };
    }
    return {
      x: kezdX + 12 * (SW.portSzel + SW.koz) + 2 * 10 + 34 + (sorszam - 1) * (SW.portSzel + 10),
      y: 24 + (SW.portMag + 14) / 2,
      sorszam
    };
  }
  function mtPortLeiras(sw, p) {
    if (p.leallitva) return `${p.nev} – letiltva (disabled)`;
    const hp = hidPortja(sw, p.nev);
    const hid = hp && hidKeres(sw, hp.hid);
    let leiras = p.fent ? "működik" : "nincs kábel";
    if (!hid) leiras += ", nincs bridge-ben";
    else if (!hid.vlanSzures) leiras += `, ${hid.nev} (VLAN-szűrés nélkül)`;
    else {
      const cimkes = sw.hidVlanok.filter((s) => !s.letiltva && s.hid === hid.nev && s.cimkezett.includes(p.nev)).map((s) => s.vlanok);
      leiras += `, PVID ${hp.pvid}`;
      if (cimkes.length) leiras += `, címkézett (trunk): ${cimkes.join(", ")}`;
    }
    return `${p.nev} – ${leiras}`;
  }
  var Topologia = class {
    /**
     * @param {HTMLElement} szulo
     * @param {{elemek: {eszkoz: Object, x: number, y: number, tipus: string}[], halozat: Object,
     *          meret?: {szel: number, mag: number}}} adat
     * @param {{valaszt?: (eszkoz: Object) => void, sebesseg?: () => number}} [beallitasok]
     */
    constructor(szulo, { elemek, halozat, meret, feliratok }, beallitasok = {}) {
      this.elemek = elemek;
      this.halozat = halozat;
      this.vanVtp = elemek.filter((e) => e.tipus === "switch" && e.eszkoz.gyarto !== "mikrotik").length > 1;
      this.vanSwitch = elemek.some((e) => e.tipus === "switch");
      this.vanStp = elemek.some((e) => e.tipus === "switch" && e.eszkoz.stp && e.eszkoz.stp.aktiv);
      this.vanRouter = elemek.some((e) => e.tipus === "router");
      this.vanSoros = halozat.kabelek.some((k) => k.soros);
      this.beallitasok = beallitasok;
      const m = meret || { szel: 800, mag: 400 };
      this.doboz = document.createElement("section");
      this.doboz.className = "hsz-topologia";
      this.doboz.setAttribute("aria-label", "Topológia");
      this.rajz = svg("svg", { viewBox: `0 0 ${m.szel} ${m.mag}`, class: "hsz-topologia__rajz", role: "group" });
      this.rajz.append(svg("title", {}, "A hálózat rajza – kattints egy eszközre a kezeléséhez"));
      const defs = svg("defs");
      const marker = svg("marker", { id: "hsz-nyilhegy", viewBox: "0 0 10 10", refX: 6, refY: 5, markerWidth: 4, markerHeight: 4, orient: "auto-start-reverse" });
      marker.append(svg("path", { d: "M 0 0 L 10 5 L 0 10 z", class: "hsz-router__nyilhegy" }));
      defs.append(marker);
      this.rajz.append(defs);
      this.kabelReteg = svg("g", { class: "hsz-kabelek" });
      this.eszkozReteg = svg("g");
      this.animReteg = svg("g", { class: "hsz-anim" });
      this.rajz.append(this.kabelReteg, this.eszkozReteg, this.animReteg);
      this.doboz.append(this.rajz, this.jelmagyarazat());
      szulo.append(this.doboz);
      this.rajzok = /* @__PURE__ */ new Map();
      for (const e of elemek) {
        const r = e.tipus === "switch" ? this.switchRajz(e) : e.tipus === "router" ? this.routerRajz(e) : this.pcRajz(e);
        this.rajzok.set(e.eszkoz, r);
      }
      for (const f of adatFeliratok({ feliratok })) this.felirat(f);
      this.kabelek = halozat.kabelek.map((k) => this.kabelRajz(k));
      this.mozgok = [];
      this.animFut = false;
      this.leiratkozas = halozat.figyel((e) => this.esemeny(e));
      this.frissit();
    }
    /** @private */
    jelmagyarazat() {
      const j = document.createElement("p");
      j.className = "hsz-jelmagyarazat";
      j.innerHTML = `<span><i class="hsz-potty hsz-potty--arp"></i>${this.vanRouter ? "ARP / ND" : "ARP"}</span><span><i class="hsz-potty hsz-potty--icmp"></i>ping (ICMP)</span>` + (this.vanRouter ? '<span data-fajta="rip" hidden><i class="hsz-potty hsz-potty--rip"></i>RIP / RIPng</span>' : "") + (this.vanRouter ? '<span data-fajta="ospf" hidden><i class="hsz-potty hsz-potty--ospf"></i>OSPF</span>' : "") + (this.vanRouter ? '<span data-fajta="eigrp" hidden><i class="hsz-potty hsz-potty--eigrp"></i>EIGRP</span>' : "") + (this.vanRouter ? '<span data-fajta="bgp" hidden><i class="hsz-potty hsz-potty--bgp"></i>BGP</span>' : "") + (this.vanRouter ? '<span data-fajta="tcp" hidden><i class="hsz-potty hsz-potty--tcp"></i>TCP (telnet, web)</span>' : "") + (this.vanRouter ? '<span data-fajta="udp" hidden><i class="hsz-potty hsz-potty--udp"></i>UDP (DNS)</span>' : "") + (this.vanVtp ? '<span><i class="hsz-potty hsz-potty--vtp"></i>VTP-hirdetés</span>' : "") + (this.vanStp ? '<span data-fajta="stp" hidden><i class="hsz-potty hsz-potty--stp"></i>STP-BPDU</span>' : "") + (this.vanStp ? '<span><i class="hsz-potty hsz-potty--stp-blk"></i>blokkoló port (STP)</span>' : "") + (this.vanSwitch ? '<span><b class="hsz-cimke-minta">10</b>802.1Q-címke (VLAN)</span>' : "") + '<span><b class="hsz-x-minta">✕</b>eldobott keret</span>' + (this.vanSwitch ? '<span><i class="hsz-vonal-minta"></i>trunk</span>' : "") + (this.vanSoros ? '<span><i class="hsz-vonal-minta hsz-vonal-minta--soros"></i>soros vonal (lassú)</span>' : "");
      return j;
    }
    /** @private – kattintható csoport egy eszköznek */
    kattinthato(g, eszkoz, leiras) {
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", leiras);
      const valaszt = () => this.beallitasok.valaszt && this.beallitasok.valaszt(eszkoz);
      g.addEventListener("click", valaszt);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          valaszt();
        }
      });
    }
    /** @private – egy switch kirajzolása (kicsinyítve) */
    switchRajz({ eszkoz, x, y }) {
      const n = SW.nagyitas;
      const kulso = svg("g", { class: "hsz-eszkoz" });
      this.kattinthato(kulso, eszkoz, `Switch: ${eszkoz.hostname} – kattints, és írj a parancssorába`);
      const g = svg("g", { transform: `translate(${x} ${y}) scale(${n})`, class: eszkoz.gyarto === "mikrotik" ? "hsz-switch--mt" : "" });
      g.append(svg("rect", { x: 0, y: 0, width: SW.szel, height: SW.mag, rx: 10, class: "hsz-eszkoz__haz" }));
      g.append(svg("rect", { x: 8, y: 8, width: SW.szel - 16, height: SW.mag - 16, rx: 6, class: "hsz-eszkoz__elolap" }));
      g.append(svg("circle", { cx: 28, cy: 34, r: 5, class: "hsz-led hsz-led--be" }));
      g.append(svg("text", { x: 38, y: 38, class: "hsz-eszkoz__apro" }, "SYS"));
      g.append(svg("circle", { cx: 28, cy: 56, r: 5, class: "hsz-led" }));
      g.append(svg("text", { x: 38, y: 60, class: "hsz-eszkoz__apro" }, "MODE"));
      const portok = /* @__PURE__ */ new Map();
      for (const p of eszkoz.portok) {
        if (p.logikai) continue;
        const h = swPortHely(p);
        const pg = svg("g", { class: "hsz-port" });
        const cim2 = svg("title");
        pg.append(cim2);
        pg.append(svg("rect", { x: h.x, y: h.y, width: SW.portSzel, height: SW.portMag, rx: 2, class: "hsz-port__aljzat" }));
        pg.append(svg("rect", { x: h.x + 6, y: h.y + SW.portMag - 6, width: SW.portSzel - 12, height: 4, class: "hsz-port__nyelv" }));
        const led = svg("rect", { x: h.x + 5, y: h.y - 7, width: SW.portSzel - 10, height: 4, rx: 1, class: "hsz-led" });
        pg.append(led);
        const also = p.tipus === "FastEthernet" || p.tipus === "ether";
        const felul = also && h.sorszam % 2 === 1;
        const szam = also ? String(h.sorszam) : p.tipus === "sfp-sfpplus" ? `S${h.sorszam}` : `G${h.sorszam}`;
        pg.append(svg("text", { x: h.x + SW.portSzel / 2, y: felul ? h.y - 10 : h.y + SW.portMag + 11, class: "hsz-eszkoz__apro hsz-kozep" }, szam));
        g.append(pg);
        portok.set(p.nev, {
          x: x + n * (h.x + SW.portSzel / 2),
          y: y + n * (h.y + SW.portMag / 2),
          led,
          pg,
          cim: cim2
        });
      }
      const felirat = svg("text", { x, y: y - 9, class: "hsz-eszkoz__nev" });
      const nev = svg("tspan");
      const tipus2 = svg("tspan", { class: "hsz-eszkoz__tipus", dx: 8 }, eszkoz.gyarto === "mikrotik" ? "CRS326 jellegű switch" : eszkoz.l3 ? "3560-24 L3 switch" : "2960-24 jellegű switch");
      felirat.append(nev, tipus2);
      kulso.append(g, felirat);
      this.eszkozReteg.append(kulso);
      return { g: kulso, felirat: nev, portok, also: y + n * SW.mag, felso: y, tipus: "switch" };
    }
    /** @private – egy PC kirajzolása */
    pcRajz({ eszkoz, x, y }) {
      const szerver = eszkoz.modell === "szerver";
      const g = svg("g", { class: `hsz-eszkoz hsz-eszkoz--pc${szerver ? " hsz-eszkoz--szerver" : ""}`, transform: `translate(${x} ${y})` });
      this.kattinthato(g, eszkoz, `${szerver ? "Szerver" : "PC"}: ${eszkoz.hostname} – kattints a beállításaihoz és a parancssorához`);
      let led;
      if (szerver) {
        g.append(svg("rect", { x: PC.szel / 2 - 22, y: 0, width: 44, height: 66, rx: 4, class: "hsz-eszkoz__haz" }));
        for (let i = 0; i < 3; i++) {
          g.append(svg("rect", { x: PC.szel / 2 - 16, y: 7 + i * 13, width: 32, height: 9, rx: 1.5, class: "hsz-pc__kepernyo" }));
        }
        g.append(svg("text", { x: PC.szel / 2, y: 62, class: "hsz-pc__prompt hsz-kozep" }, ((eszkoz.szolgaltatasok || [])[0] || { nev: "" }).nev));
        led = svg("circle", { cx: PC.szel / 2 + 15, cy: 50, r: 2.5, class: "hsz-led" });
      } else {
        g.append(svg("rect", { x: 0, y: 0, width: PC.szel, height: 52, rx: 6, class: "hsz-eszkoz__haz" }));
        g.append(svg("rect", { x: 6, y: 6, width: PC.szel - 12, height: 38, rx: 2, class: "hsz-pc__kepernyo" }));
        g.append(svg("text", { x: 11, y: 20, class: "hsz-pc__prompt" }, "C:\\>_"));
        g.append(svg("rect", { x: PC.szel / 2 - 6, y: 52, width: 12, height: 8, class: "hsz-eszkoz__haz" }));
        g.append(svg("rect", { x: PC.szel / 2 - 20, y: 59, width: 40, height: 7, rx: 3, class: "hsz-eszkoz__haz" }));
        led = svg("circle", { cx: PC.szel - 9, cy: 48, r: 2.5, class: "hsz-led" });
      }
      const cim2 = svg("title");
      g.append(led, cim2);
      const felirat = svg("text", { x: PC.szel / 2, y: PC.mag + 18, class: "hsz-eszkoz__nev hsz-kozep" });
      const ipFelirat = svg("text", { x: PC.szel / 2, y: PC.mag + 34, class: "hsz-eszkoz__ip hsz-kozep" });
      g.append(felirat, ipFelirat);
      this.eszkozReteg.append(g);
      const portok = /* @__PURE__ */ new Map([[eszkoz.portok[0].nev, { x: x + PC.szel / 2, y, led, cim: cim2 }]]);
      return { g, felirat, ipFelirat, portok, tipus: "pc" };
    }
    /** @private – egy router kirajzolása (saját rajz: henger, rajta négy nyíl) */
    routerRajz({ eszkoz, x, y, felirat: hely }) {
      const mt3 = eszkoz.gyarto === "mikrotik";
      const g = svg("g", { class: `hsz-eszkoz hsz-eszkoz--router${mt3 ? " hsz-router--mt" : ""}`, transform: `translate(${x} ${y})` });
      this.kattinthato(g, eszkoz, `Router: ${eszkoz.hostname} – kattints, és írj a parancssorába`);
      const w = RT.szel / 2;
      const fel = RT.mag / 2;
      const ry = 11;
      g.append(svg("path", {
        d: `M ${-w} ${-fel + ry} L ${-w} ${fel - ry} A ${w} ${ry} 0 0 0 ${w} ${fel - ry} L ${w} ${-fel + ry} Z`,
        class: "hsz-eszkoz__haz"
      }));
      g.append(svg("ellipse", { cx: 0, cy: -fel + ry, rx: w, ry, class: "hsz-router__teto" }));
      const nyil = (x1, y1, x2, y2) => g.append(svg("path", { d: `M ${x1} ${y1} L ${x2} ${y2}`, class: "hsz-router__nyil", "marker-end": "url(#hsz-nyilhegy)" }));
      const ty = -fel + ry;
      nyil(-27, ty - 5, -10, ty - 1);
      nyil(27, ty + 5, 10, ty + 1);
      nyil(-6, ty + 2, -24, ty + 7);
      nyil(6, ty - 2, 24, ty - 7);
      const cim2 = svg("title");
      g.append(cim2);
      const HELYEK = {
        lent: { x: 0, y: fel + 17, d: 13, igazit: "middle" },
        fent: { x: 0, y: -fel - 20, d: 13, igazit: "middle" },
        balra: { x: -w - 8, y: -2, d: 14, igazit: "end" },
        jobbra: { x: w + 8, y: -2, d: 14, igazit: "start" }
      };
      const h = HELYEK[hely] || HELYEK.lent;
      const nev = svg("text", { x: h.x, y: h.y, class: "hsz-eszkoz__nev", "text-anchor": h.igazit });
      const tipus2 = svg("text", { x: h.x, y: h.y + h.d, class: "hsz-eszkoz__tipus", "text-anchor": h.igazit }, mt3 ? "RB5009 jellegű router" : "ISR 4331 jellegű router");
      g.append(nev, tipus2);
      this.eszkozReteg.append(g);
      const portok = /* @__PURE__ */ new Map();
      for (const p of eszkoz.portok) portok.set(p.nev, { x, y });
      return { g, felirat: nev, cim: cim2, portok, tipus: "router", kozep: { x, y } };
    }
    /** @private – szöveg a rajzon (pl. egy link hálózatcíme); több sor: \n */
    felirat({ x, y, szoveg, igazit: igazit4 = "middle", halvany = false }) {
      const t = svg("text", { x, y, class: `hsz-terkep-felirat${halvany ? " hsz-terkep-felirat--halvany" : ""}`, "text-anchor": igazit4 });
      String(szoveg).split("\n").forEach((sor2, i) => t.append(svg("tspan", { x, dy: i ? 13 : 0 }, sor2)));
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
      if (ra.tipus === "router" || rb.tipus === "router") {
        d = `M ${pa.x} ${pa.y} L ${pb.x} ${pb.y}`;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const hossz = Math.hypot(dx, dy) || 1;
        const ux = dx / hossz;
        const uy = dy / hossz;
        const cimke = (vege, r, p, tav2) => {
          const elojel = vege === "a" ? 1 : -1;
          const bx = p.x + ux * tav2 * elojel;
          const by = p.y + uy * tav2 * elojel;
          const szoveg = (vege === "a" ? k.a : k.b).port.rovid;
          const tol = Math.abs(uy) * (szoveg.length * 3.4 + 5) + Math.abs(ux) * 9;
          const nx = -uy * tol * elojel;
          const ny = ux * tol * elojel;
          return { x: bx + nx, y: by + ny + 4, szoveg, igazit: "middle" };
        };
        const tav = (r) => r.tipus === "router" ? 62 : 14;
        cimkek.push(cimke("a", ra, pa, tav(ra)));
        cimkek.push(cimke("b", rb, pb, tav(rb)));
      } else if (ra.tipus === "switch" && rb.tipus === "switch") {
        if (ra === rb) {
          const lent = ra.also + 34;
          d = `M ${pa.x} ${pa.y} L ${pa.x} ${lent} L ${pb.x} ${lent} L ${pb.x} ${pb.y}`;
          cimkek.push({ x: pa.x - 4, y: ra.also + 14, szoveg: k.a.port.rovid, igazit: "end" });
          cimkek.push({ x: pb.x + 4, y: ra.also + 14, szoveg: k.b.port.rovid, igazit: "start" });
        } else {
          const fesztav = Math.abs(pa.x - pb.x);
          const parhuzamos = this.halozat.kabelek.filter((c) => c.a.eszkoz === k.a.eszkoz && c.b.eszkoz === k.b.eszkoz || c.a.eszkoz === k.b.eszkoz && c.b.eszkoz === k.a.eszkoz);
          const fent = Math.min(ra.felso, rb.felso) - 30 - Math.floor(fesztav / 360) * 26 - parhuzamos.indexOf(k) * 9;
          d = `M ${pa.x} ${pa.y} L ${pa.x} ${fent} L ${pb.x} ${fent} L ${pb.x} ${pb.y}`;
          cimkek.push({ x: pa.x + 5, y: ra.felso - 5, szoveg: k.a.port.rovid, igazit: "start" });
          cimkek.push({ x: pb.x - 5, y: rb.felso - 5, szoveg: k.b.port.rovid, igazit: "end" });
        }
      } else {
        const [sw, swp, swk, pcp] = ra.tipus === "switch" ? [ra, pa, k.a, pb] : [rb, pb, k.b, pa];
        const ki = sw.also + 10;
        const forditott = sw !== ra;
        d = forditott ? `M ${pcp.x} ${pcp.y} C ${pcp.x} ${pcp.y - 80} ${swp.x} ${ki + 70} ${swp.x} ${ki} L ${swp.x} ${swp.y}` : `M ${swp.x} ${swp.y} L ${swp.x} ${ki} C ${swp.x} ${ki + 70} ${pcp.x} ${pcp.y - 80} ${pcp.x} ${pcp.y}`;
        const balra = pcp.x < swp.x;
        cimkek.push({ x: swp.x + (balra ? -5 : 5), y: sw.also + 14, szoveg: swk.port.rovid, igazit: balra ? "end" : "start" });
        cimkek.push({ x: pcp.x + 5, y: pcp.y - 6, szoveg: "Fa0", igazit: "start" });
      }
      const ut = svg("path", { d, class: `hsz-kabel${k.soros ? " hsz-kabel--soros" : ""}` });
      this.kabelReteg.append(ut);
      for (const c of cimkek) {
        this.kabelReteg.append(svg("text", { x: c.x, y: c.y, class: "hsz-kabel__cimke", "text-anchor": c.igazit }, c.szoveg));
      }
      return { k, ut };
    }
    /** Kijelöli az éppen kezelt eszközt. */
    kijelol(eszkoz) {
      for (const [e, r] of this.rajzok) r.g.classList.toggle("hsz-eszkoz--kijelolt", e === eszkoz);
    }
    /** Újrarajzolja a változó részeket (nevek, IP-címek, LED-ek, kábelek állapota). */
    frissit() {
      for (const [eszkoz, r] of this.rajzok) {
        r.felirat.textContent = eszkoz.hostname;
        if (r.tipus === "pc") {
          const cim2 = eszkoz.ip || (eszkoz.ipv6 ? eszkoz.ipv6 : "");
          r.ipFelirat.textContent = cim2 || "nincs IP-cím";
          r.ipFelirat.classList.toggle("hsz-eszkoz__ip--nincs", !cim2);
          const p = r.portok.get(eszkoz.portok[0].nev);
          p.led.classList.toggle("hsz-led--be", eszkoz.portok[0].fent);
          p.cim.textContent = `${eszkoz.hostname} – ${eszkoz.ip || (eszkoz.ipv6 ? "nincs IPv4-cím" : "nincs IP-cím")}${eszkoz.maszk ? " / " + eszkoz.maszk : ""}` + (eszkoz.ipv6 ? `, ${eszkoz.ipv6.toLowerCase()}/${eszkoz.ipv6Hossz || 64}` : "");
          continue;
        }
        if (r.tipus === "router") {
          const sorok2 = eszkoz.portok.filter((p) => p.ip || p.ipv6.length).map((p) => {
            const allapot3 = p.leallitva ? "shutdown" : p.fent || p.tipus === "Loopback" ? "működik" : "nincs link";
            return `${p.rovid}: ${[p.ip, ...p.ipv6.map((c) => `${c.cim}/${c.hossz}`)].filter(Boolean).join(", ")} (${allapot3})`;
          });
          r.cim.textContent = [`${eszkoz.hostname} – router`, ...sorok2].join("\n");
          continue;
        }
        for (const p of eszkoz.portok) {
          const pe = r.portok.get(p.nev);
          if (!pe) continue;
          pe.pg.classList.toggle("hsz-port--lekapcsolva", p.leallitva);
          const stp = stpPortOsszegzes(eszkoz, p);
          pe.led.classList.toggle("hsz-led--be", p.fent && !(stp && (stp.allapot === "blk" || stp.allapot === "resz" || stp.allapot === "lrn")));
          pe.led.classList.toggle("hsz-led--stp", !!stp && stp.allapot === "blk");
          pe.led.classList.toggle("hsz-led--stp-resz", !!stp && (stp.allapot === "resz" || stp.allapot === "lrn"));
          const stpSzoveg = stp ? ` – ${stp.szoveg}` : "";
          if (eszkoz.gyarto === "mikrotik") {
            pe.cim.textContent = mtPortLeiras(eszkoz, p) + stpSzoveg;
            continue;
          }
          let allapot3;
          if (p.leallitva) allapot3 = "lekapcsolva (shutdown)";
          else if (p.fent) allapot3 = uzemmod(eszkoz, p) === "trunk" ? "működik, trunk" : `működik, VLAN ${p.accessVlan}`;
          else allapot3 = "nincs kábel";
          pe.cim.textContent = `${p.nev} – ${allapot3} (mód: ${MOD_SZOVEG[p.mod]})${stpSzoveg}`;
        }
      }
      for (const kr of this.kabelek) {
        const { a, b } = kr.k;
        const fent = a.port.fent && b.port.fent;
        const trunk = fent && a.eszkoz.tipus === "switch" && uzemmod(a.eszkoz, a.port) === "trunk";
        kr.ut.classList.toggle("hsz-kabel--le", !fent);
        kr.ut.classList.toggle("hsz-kabel--trunk", trunk);
      }
    }
    // -------------------------------------------------------------------------
    // Animáció
    // -------------------------------------------------------------------------
    /** @private */
    esemeny(e) {
      if (e.tipus === "keret") this.csomag(e);
      else if (e.tipus === "eldobva") this.eldobva(e);
      else if (e.tipus === "allapot") this.frissit();
    }
    /** @private – egy keret elindul egy kábelen */
    csomag(e) {
      const kr = this.kabelek.find((x) => x.k === this.halozat.kabelVege(e.honnan.eszkoz, e.honnan.port));
      if (!kr || typeof kr.ut.getTotalLength !== "function") return;
      const elore = kr.k.a.eszkoz === e.honnan.eszkoz && kr.k.a.port === e.honnan.port;
      const fajta2 = csomagFajta(e.keret);
      if (["rip", "ospf", "eigrp", "bgp", "stp", "tcp", "udp"].includes(fajta2)) {
        const jel2 = this.doboz.querySelector(`.hsz-jelmagyarazat [data-fajta="${fajta2}"]`);
        if (jel2 && jel2.hidden) jel2.hidden = false;
      }
      const g = svg("g", { class: `hsz-csomag hsz-csomag--${fajta2}` });
      g.append(svg("circle", { r: 7 }));
      if (e.keret.vlan !== void 0) {
        const c = svg("g", { class: "hsz-csomag__cimke", transform: "translate(0 -16)" });
        c.append(svg("rect", { x: -13, y: -8, width: 26, height: 15, rx: 4 }));
        c.append(svg("text", { x: 0, y: 4, class: "hsz-kozep" }, String(e.keret.vlan)));
        g.append(c);
      }
      g.append(svg("title", {}, csomagLeiras2(e.keret)));
      this.animReteg.append(g);
      const sebesseg3 = this.beallitasok.sebesseg ? this.beallitasok.sebesseg() : 1;
      const m = { g, ut: kr.ut, hossz: kr.ut.getTotalLength(), elore, kezd: performance.now(), ido: Math.max(1, e.idotartam / sebesseg3) };
      this.mozgok.push(m);
      this.helyez(m, 0);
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
      m.g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
    }
    /** @private */
    torolMozgo(m) {
      m.g.remove();
      this.mozgok = this.mozgok.filter((x) => x !== m);
    }
    /** @private */
    kepkocka(most11) {
      for (const m of this.mozgok.slice()) {
        const arany = (most11 - m.kezd) / m.ido;
        if (arany >= 1) this.torolMozgo(m);
        else this.helyez(m, Math.max(0, arany));
      }
      if (this.mozgok.length) requestAnimationFrame((t) => this.kepkocka(t));
      else this.animFut = false;
    }
    /** @private – ✕ jel ott, ahol egy keret elakadt */
    eldobva(e) {
      const r = this.rajzok.get(e.eszkoz);
      const p = r && r.portok.get(e.port.nev);
      if (!p) return;
      const g = svg("g", { class: "hsz-eldobva", transform: `translate(${p.x} ${p.y + (r.tipus === "switch" ? 0 : -10)})` });
      g.append(svg("circle", { r: 10 }));
      g.append(svg("text", { x: 0, y: 5, class: "hsz-kozep" }, "✕"));
      g.append(svg("title", {}, e.ok));
      this.animReteg.append(g);
      setTimeout(() => g.remove(), 2500);
    }
  };
  function csomagFajta(k) {
    if (k.tipus === "arp" || k.tipus === "vtp" || k.tipus === "stp") return k.tipus;
    const a = k.adat || {};
    if (a.protokoll === "udp") return a.udp && (a.udp.port === 520 || a.udp.port === 521) ? "rip" : "udp";
    if (a.protokoll === "tcp") return "tcp";
    if (a.protokoll === "ospf") return "ospf";
    if (a.protokoll === "eigrp") return "eigrp";
    if (a.protokoll === "bgp") return "bgp";
    if (a.protokoll === "icmpv6" && (a.icmp.tipus === "ns" || a.icmp.tipus === "na")) return "arp";
    return "icmp";
  }
  var ICMP_NEV = {
    "echo-keres": "ping-kérés (echo request)",
    "echo-valasz": "ping-válasz (echo reply)",
    "ido-lejart": "ICMP „Time exceeded” – lejárt a TTL",
    elerhetetlen: "ICMP „Destination unreachable” – nincs útvonal, vagy tiltja egy szűrő"
  };
  var OSPF_NEV = {
    hello: "Hello",
    dbd: "DBD (adatbázis-leírás)",
    lsr: "LSR (LSA-kérés)",
    lsu: "LSU (LSA-k küldése)",
    ack: "LSAck (nyugtázás)"
  };
  function ospfLeiras(a) {
    const o = a.ospf;
    const v = a.forrasIp ? "OSPF" : "OSPFv3";
    const ut = `${a.forrasIp || a.forras} → ${a.celIp || a.cel}`;
    if (o.tipus === "hello") {
      return `${v} Hello (${o.rid}, area ${o.terulet}): ${ut}, Hello ${o.hello} / Dead ${o.dead} mp, látott szomszédok: ${o.szomszedok.join(", ") || "még senki"}`;
    }
    if (o.tipus === "dbd") return `${v} ${OSPF_NEV.dbd} (${o.rid}): ${ut}, ${o.init ? "kezdés (ki a master?)" : `${o.fejlecek.length} LSA fejléce`}, MTU ${o.mtu}`;
    if (o.tipus === "lsr") return `${v} ${OSPF_NEV.lsr} (${o.rid}): ${ut}, ${o.kulcsok.length} LSA-t kér`;
    if (o.tipus === "lsu") return `${v} ${OSPF_NEV.lsu} (${o.rid}): ${ut}, ${o.lsak.length} LSA`;
    return `${v} ${OSPF_NEV[o.tipus] || o.tipus} (${o.rid}): ${ut}`;
  }
  var EIGRP_NEV = {
    hello: "Hello",
    update: "Update (útvonalak)",
    query: "Query (kérdés: tudja valaki az utat?)",
    reply: "Reply (válasz a kérdésre)",
    ack: "Ack (nyugta)"
  };
  function eigrpLeiras(a) {
    const e = a.eigrp;
    const ut = `${a.forrasIp || a.forras} → ${a.celIp || a.cel}`;
    const v = a.forrasIp ? "EIGRP" : "EIGRP IPv6";
    const fej = `${v} ${EIGRP_NEV[e.tipus] || e.tipus} (AS ${e.as}, ${e.rid}): ${ut}`;
    if (e.tipus === "hello") return `${fej}, Hold ${e.hold} mp, K-értékek ${e.k.join("/")}`;
    if (!e.bejegyzesek) return fej;
    const cim2 = (b) => a.forrasIp ? `${ipSzoveg(b.halozat)}/${b.hossz}` : `${ipv6Szoveg(b.halozat)}/${b.hossz}`;
    const lista7 = e.bejegyzesek.slice(0, 5).map((b) => `${cim2(b)}${b.torles ? " (elérhetetlen)" : ` (BW ${b.savszel}, DLY ${b.keses})`}`).join(", ");
    return `${fej}, ${e.bejegyzesek.length} hálózat: ${lista7}${e.bejegyzesek.length > 5 ? " …" : ""}`;
  }
  var BGP_NEV = { open: "OPEN", keepalive: "KEEPALIVE", update: "UPDATE", notification: "NOTIFICATION" };
  function bgpLeiras(a) {
    const b = a.bgp;
    const fej = `BGP ${BGP_NEV[b.tipus] || b.tipus} (AS ${b.as}, router ID ${b.rid}): ${a.forrasIp} → ${a.celIp}`;
    if (b.tipus === "open") return `${fej}, Hold ${b.hold} mp${b.valasz ? " – válasz a kapcsolódásra" : " – kapcsolódás"}`;
    if (b.tipus === "notification") return `${fej}, hiba ${b.kod}${b.szoveg ? ` (${b.szoveg})` : ""} – a kapcsolat bomlik`;
    if (b.tipus === "update") {
      const uj = (b.uj || []).slice(0, 4).map((u) => `${ipSzoveg(u.halozat)}/${u.hossz} (AS_PATH ${u.asPath.join(" ")}, NEXT_HOP ${u.kovetkezo})`);
      const vissza = (b.visszavont || []).map((v) => `${ipSzoveg(v.halozat)}/${v.hossz}`);
      return `${fej}${uj.length ? `, új: ${uj.join(", ")}${b.uj.length > 4 ? " …" : ""}` : ""}${vissza.length ? `, visszavonva: ${vissza.join(", ")}` : ""}`;
    }
    return `${fej} – „élek még”`;
  }
  function csomagLeiras2(k) {
    const a = k.adat || {};
    if (a.protokoll === "ospf") return ospfLeiras(a);
    if (a.protokoll === "eigrp") return eigrpLeiras(a);
    if (a.protokoll === "bgp") return bgpLeiras(a);
    if (k.tipus === "ipv4" && a.protokoll === "tcp") {
      const j = a.tcp.jelzok || "";
      const nev = {
        S: "SYN (kapcsolódás kérése)",
        SA: "SYN-ACK (rendben, kapcsolódhatsz)",
        A: "ACK",
        RA: "RST (elutasítva / bontás)",
        R: "RST (bontás)",
        FA: "FIN-ACK (bontás)"
      }[j] || j;
      return `TCP ${nev}: ${a.forrasIp}:${a.tcp.forrasPort} → ${a.celIp}:${a.tcp.celPort}`;
    }
    if (k.tipus === "ipv4" && a.protokoll === "udp" && a.udp.dns) {
      const d = a.udp.dns;
      if (d.kerdes) return `DNS-kérdés (UDP 53): ${a.forrasIp} → ${a.celIp}, mi a(z) ${d.kerdes} címe?`;
      return `DNS-válasz: ${a.forrasIp} → ${a.celIp}, ${d.nev} = ${d.cim || "(nincs ilyen név)"}`;
    }
    if (k.tipus === "ipv4" && a.protokoll === "udp" && !a.udp.adat) return `UDP ${a.forrasIp}:${a.udp.forrasPort} → ${a.celIp}:${a.udp.port}`;
    if (k.tipus === "ipv4" && a.protokoll === "udp") {
      const r = a.udp.adat;
      if (r.parancs === "keres") return `RIP-kérés: ${a.forrasIp} → ${a.celIp} (küldjétek el a táblátokat!)`;
      return `RIPv${r.verzio}-frissítés: ${a.forrasIp} → ${a.celIp}, ${r.bejegyzesek.length} útvonal: ` + r.bejegyzesek.slice(0, 6).map((e) => `${e.halozat}${e.maszk ? "" : ""} (${e.metrika})`).join(", ") + (r.bejegyzesek.length > 6 ? " …" : "");
    }
    if (k.tipus === "ipv6") {
      if (a.protokoll === "udp") {
        const r = a.udp.adat;
        if (r.parancs === "keres") return `RIPng-kérés: ${a.forras} → ${a.cel}`;
        return `RIPng-frissítés: ${a.forras} → ${a.cel}, ${r.bejegyzesek.length} útvonal: ` + r.bejegyzesek.slice(0, 5).map((e) => `${e.prefix}/${e.hossz} (${e.metrika})`).join(", ") + (r.bejegyzesek.length > 5 ? " …" : "");
      }
      if (a.icmp && a.icmp.tipus === "ns") return `IPv6 szomszédkérdés (NS): kié a(z) ${a.icmp.cel}? Kérdezi: ${a.forras}`;
      if (a.icmp && a.icmp.tipus === "na") return `IPv6 szomszédhirdetés (NA): a(z) ${a.icmp.cel} az enyém`;
      if (a.icmp) return `${ICMP_NEV[a.icmp.tipus] || "ICMPv6"} (IPv6): ${a.forras} → ${a.cel}, hop limit ${a.hop}`;
    }
    if (k.tipus === "ipv4" && a.icmp && a.icmp.tipus !== "echo-keres" && a.icmp.tipus !== "echo-valasz") {
      return `${ICMP_NEV[a.icmp.tipus]}: ${a.forrasIp} → ${a.celIp}`;
    }
    if (k.tipus === "stp") {
      const r = (k.peldanyok || [])[0];
      const mod = { stp: "STP", rstp: "RSTP", mstp: "MSTP", mst: "MSTP", pvst: "PVST+", "rapid-pvst": "Rapid PVST+" }[k.mod] || "STP";
      const gy = r && r.root ? ` – gyökér: ${r.root.mac}, költség ${r.cost}` : "";
      return `${mod}-BPDU (${k.kuldo}), ${k.peldanyok ? k.peldanyok.length : 0} példány${gy}`;
    }
    if (k.tipus === "vtp") {
      const a2 = k.adat;
      return `VTP-${a2.keres ? "kérés és hirdetés" : "hirdetés"} (${a2.kuldo}): tartomány ${a2.tartomany}, revízió ${a2.revizio}, VLAN-ok: ${Object.keys(a2.vlanok).join(", ") || "–"}`;
    }
    const cimke = k.vlan !== void 0 ? ` – 802.1Q-címke: VLAN ${k.vlan}` : "";
    if (k.tipus === "arp") {
      const a2 = k.adat;
      if (a2.muvelet === "keres") return `ARP-kérdés (szórás): kié a(z) ${a2.celIp}? Kérdezi: ${a2.kuldoIp}${cimke}`;
      return `ARP-válasz: a(z) ${a2.kuldoIp} az enyém${cimke}`;
    }
    if (k.adat && k.adat.protokoll === "icmp") {
      const fajta2 = k.adat.icmp.tipus === "echo-keres" ? "ping-kérés (echo request)" : "ping-válasz (echo reply)";
      return `${fajta2}: ${k.adat.forrasIp} → ${k.adat.celIp}, TTL ${k.adat.ttl}${cimke}`;
    }
    return `keret${cimke}`;
  }

  // src/nezet/buborek.js
  function elem2(tag, osztaly2, szoveg) {
    const e = document.createElement(tag);
    if (osztaly2) e.className = osztaly2;
    if (szoveg !== void 0) e.textContent = szoveg;
    return e;
  }
  function szovegbe(cel, szoveg) {
    String(szoveg || "").split("`").forEach((resz, i) => {
      if (resz === "") return;
      cel.append(i % 2 === 1 ? elem2("code", "hsz-kod", resz) : document.createTextNode(resz));
    });
    return cel;
  }
  var KOZ = 14;
  var Buborek = class {
    /** @param {HTMLElement} szulo */
    constructor(szulo) {
      this.doboz = elem2("div", "hsz-buborek");
      this.doboz.setAttribute("role", "dialog");
      this.doboz.setAttribute("aria-label", "Bemutató");
      this.doboz.hidden = true;
      this.nyil = elem2("div", "hsz-buborek__nyil");
      this.fej = elem2("div", "hsz-buborek__fej");
      this.szamlalo = elem2("span", "hsz-buborek__szamlalo");
      this.bezar = elem2("button", "hsz-buborek__x", "×");
      this.bezar.type = "button";
      this.bezar.title = "A bemutató bezárása";
      this.bezar.setAttribute("aria-label", "A bemutató bezárása");
      this.fej.append(this.szamlalo, this.bezar);
      this.szoveg = elem2("p", "hsz-buborek__szoveg");
      this.szoveg.setAttribute("aria-live", "polite");
      this.miert = elem2("p", "hsz-buborek__miert");
      this.gombok = elem2("div", "hsz-buborek__gombok");
      this.doboz.append(this.nyil, this.fej, this.szoveg, this.miert, this.gombok);
      szulo.append(this.doboz);
      this.cel = null;
      this.helyezFn = () => this.helyez();
      window.addEventListener("resize", this.helyezFn);
      window.addEventListener("scroll", this.helyezFn, true);
      this.idozito = setInterval(this.helyezFn, 400);
    }
    /**
     * @param {{cel: Element|null, szamlalo: string, szoveg: string, miert?: string,
     *          gombok: {felirat: string, fn: () => void, fo?: boolean}[], bezar: () => void, gorget?: boolean}} p
     */
    mutat(p) {
      if (this.cel && this.cel !== p.cel) this.cel.classList.remove("hsz-kiemelt");
      this.cel = p.cel;
      if (this.cel) this.cel.classList.add("hsz-kiemelt");
      this.szamlalo.textContent = p.szamlalo;
      this.szoveg.textContent = "";
      szovegbe(this.szoveg, p.szoveg);
      this.miert.textContent = "";
      if (p.miert) {
        this.miert.append(elem2("b", "", "Miért? "));
        szovegbe(this.miert, p.miert);
      }
      this.miert.hidden = !p.miert;
      this.gombok.textContent = "";
      for (const g of p.gombok) {
        const b = elem2("button", g.fo ? "hsz-gomb hsz-gomb--kicsi" : "hsz-tippgomb", g.felirat);
        b.type = "button";
        b.addEventListener("click", g.fn);
        this.gombok.append(b);
      }
      this.bezar.onclick = p.bezar;
      this.doboz.hidden = false;
      if (p.gorget && this.cel && this.cel.scrollIntoView) {
        const r = this.cel.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) this.cel.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      this.helyez();
    }
    /** Elhelyezés a cél alá (ha nem fér, fölé), vízszintesen a nézetablakon belül. */
    helyez() {
      if (this.doboz.hidden) return;
      const w = this.doboz.offsetWidth;
      const h = this.doboz.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (!this.cel || !this.cel.isConnected) {
        this.doboz.style.left = `${Math.max(8, (vw - w) / 2)}px`;
        this.doboz.style.top = `${Math.max(8, vh - h - 16)}px`;
        this.nyil.hidden = true;
        return;
      }
      const r = this.cel.getBoundingClientRect();
      let top;
      let lent = true;
      if (r.bottom + KOZ + h <= vh - 8) top = r.bottom + KOZ;
      else if (r.top - KOZ - h >= 8) {
        top = r.top - KOZ - h;
        lent = false;
      } else top = Math.max(8, vh - h - 8);
      const kozep = r.left + r.width / 2;
      const left = Math.min(Math.max(8, kozep - w / 2), Math.max(8, vw - w - 8));
      this.doboz.style.left = `${left}px`;
      this.doboz.style.top = `${top}px`;
      const latszik = r.bottom > 0 && r.top < vh;
      this.nyil.hidden = !latszik;
      this.nyil.className = `hsz-buborek__nyil hsz-buborek__nyil--${lent ? "fent" : "lent"}`;
      this.nyil.style.left = `${Math.min(Math.max(14, kozep - left), w - 14)}px`;
    }
    elrejt() {
      this.doboz.hidden = true;
      if (this.cel) this.cel.classList.remove("hsz-kiemelt");
      this.cel = null;
    }
    /** Végleges eltávolítás (feladatváltáskor). */
    megszuntet() {
      this.elrejt();
      clearInterval(this.idozito);
      window.removeEventListener("resize", this.helyezFn);
      window.removeEventListener("scroll", this.helyezFn, true);
      this.doboz.remove();
    }
  };

  // src/feladat/ellenorzo-mikrotik.js
  var aVlan = (n) => `${nevelo(n)} ${esRag(n)}`;
  var AVlan = (n) => {
    const t = aVlan(n);
    return t[0].toUpperCase() + t.slice(1);
  };
  function sorok(sw, vlan) {
    return sw.hidVlanok.filter((s) => !s.letiltva && sorVlanjai(s).includes(vlan));
  }
  function portHid(sw, portNev2) {
    const p = sw.portok.find((x) => x.nev === portNev2);
    const hp = hidPortja(sw, portNev2);
    if (!hp) return { hiba: `${portNev2} nincs a bridge-ben` };
    const hid = hidKeres(sw, hp.hid);
    if (!hid) return { hiba: `${portNev2} egy nem létező bridge-hez (${hp.hid}) tartozik` };
    return { p, hp, hid };
  }
  function cimkezettVlanok(sw, hid, portNev2) {
    const v = [];
    for (const s of sw.hidVlanok) {
      if (s.letiltva || s.hid !== hid.nev || !s.cimkezett.includes(portNev2)) continue;
      for (const n of sorVlanjai(s)) if (!v.includes(n)) v.push(n);
    }
    return v.sort((a, b) => a - b);
  }
  var MT_CELOK = {
    svi(f, c) {
      return MT_CELOK["kezelo-ip"](f, { ...c, ip: `${c.ip}/${c.hossz}` });
    },
    "routed-port"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const p = sw.portok.find((x) => x.nev === c.port);
      if (!p) return { ok: false, megjegyzes: `${c.eszkoz}-nek nincs ${c.port} portja.` };
      const hibak = [];
      const hp = hidPortja(sw, c.port);
      if (hp) hibak.push(`a(z) ${c.port} még a(z) ${hp.hid} bridge tagja (vedd ki: /interface bridge port remove)`);
      const ip = sw.ipCimek.find((x) => x.interfesz === c.port && !x.letiltva);
      if (!ip) hibak.push(`a(z) ${c.port} interfészen nincs IP-cím`);
      else if (ip.cim !== c.ip || String(ip.hossz) !== String(c.hossz)) hibak.push(`a cím most ${ip.cim}/${ip.hossz} (${c.ip}/${c.hossz} kellene)`);
      if (p.leallitva) hibak.push("a port le van tiltva (disabled)");
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `${c.port}: ${c.ip}/${c.hossz}, nincs a bridge-ben.` };
    },
    "ip-routing"() {
      return { ok: true, megjegyzes: "RouterOS-ben az IP-továbbítás alapból be van kapcsolva." };
    },
    "hid-port"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const hp = hidPortja(sw, c.port);
      if (!hp) return { ok: false, megjegyzes: `${c.port} nincs a bridge-ben.` };
      const hibak = [];
      if (c.pvid !== void 0 && hp.pvid !== c.pvid) hibak.push(`a PVID most ${hp.pvid} (${c.pvid} kellene)`);
      if (c.kerettipus && hp.kerettipus !== c.kerettipus) hibak.push(`frame-types most ${hp.kerettipus} (${c.kerettipus} kellene)`);
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `${c.port}: PVID ${hp.pvid}, ${hp.kerettipus}.` };
    },
    "hid-vlan"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const s = sorok(sw, c.vlan);
      const cimkes = new Set(s.flatMap((x) => x.cimkezett));
      const cimke = new Set(s.flatMap((x) => x.cimkezetlen));
      const hiany = [
        ...(c.tagged || []).filter((n) => !cimkes.has(n)).map((n) => `${n} (tagged)`),
        ...(c.untagged || []).filter((n) => !cimke.has(n)).map((n) => `${n} (untagged)`)
      ];
      if (!s.length) return { ok: false, megjegyzes: `${AVlan(c.vlan)} VLAN nincs a VLAN-táblában.` };
      if (hiany.length) return { ok: false, megjegyzes: `${AVlan(c.vlan)} VLAN-ból hiányzik: ${hiany.join(", ")}.` };
      return { ok: true, megjegyzes: `${c.vlan}: tagged ${[...cimkes].join(",") || "–"}, untagged ${[...cimke].join(",") || "–"}.` };
    },
    "vlan-szures"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const be = sw.hidak.some((h) => h.vlanSzures && !h.letiltva);
      const kell = c.be !== false;
      return be === kell ? { ok: true, megjegyzes: `A VLAN-szűrés ${be ? "be" : "ki"} van kapcsolva.` } : { ok: false, megjegyzes: `A VLAN-szűrés most ${be ? "be" : "ki"} van kapcsolva (${kell ? "be" : "ki"} kellene).` };
    },
    "kezelo-ip"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const [cim2, hossz] = c.ip.split("/");
      const ip = sw.ipCimek.find((x) => x.cim === cim2 && !x.letiltva);
      if (!ip) return { ok: false, megjegyzes: `${c.eszkoz}-nek nincs ${cim2} címe.` };
      const hibak = [];
      if (String(ip.hossz) !== hossz) hibak.push(`az előtaghossz most /${ip.hossz} (/${hossz} kellene)`);
      const v = sw.vlanIfek.find((x) => x.nev === ip.interfesz);
      if (!v) hibak.push(`a cím a(z) ${ip.interfesz} interfészen van, nem egy VLAN-interfészen`);
      else {
        if (v.vlanId !== c.vlan) hibak.push(`a(z) ${v.nev} VLAN-interfész most a ${v.vlanId}-es VLAN-ban van (${c.vlan} kellene)`);
        if (!l3Kapcsolat(sw, v.nev)) hibak.push(`a(z) ${v.nev} nem egy működő bridge-en van (vagy le van tiltva)`);
      }
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `${c.ip} a(z) ${v.nev} interfészen (VLAN ${v.vlanId}).` };
    },
    vlan(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const s = sorok(sw, c.vlan);
      if (!s.length) return { ok: false, megjegyzes: `${AVlan(c.vlan)} VLAN nincs a bridge VLAN-táblájában (${c.eszkoz}).` };
      if (c.nev && !s.some((x) => x.komment === c.nev)) {
        const most11 = s.map((x) => x.komment || "(nincs)").join(", ");
        return { ok: false, megjegyzes: `A VLAN-tábla sorának megjegyzése (comment) most: ${most11} (${c.nev} kellene; kis- és nagybetű számít).` };
      }
      return { ok: true, megjegyzes: `Megvan: ${c.vlan}${c.nev ? ` (${c.nev})` : ""}` };
    },
    "access-port"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const ph = portHid(sw, c.port);
      if (ph.hiba) return { ok: false, megjegyzes: `${ph.hiba}.` };
      const { p, hp, hid } = ph;
      const hibak = [];
      if (hp.pvid !== c.vlan) hibak.push(`a PVID most ${hp.pvid} (${c.vlan} kellene)`);
      if (hp.kerettipus !== "admit-only-untagged-and-priority-tagged") hibak.push(`a port most ${hp.kerettipus === "admit-all" ? "címkés keretet is fogad" : "csak címkés keretet fogad"} (frame-types=${hp.kerettipus})`);
      const cimkes = cimkezettVlanok(sw, hid, c.port);
      if (cimkes.length) hibak.push(`a port címkézett (tagged) tag is ebben: ${cimkes.join(", ")}`);
      if (!hid.vlanSzures) hibak.push(`a ${hid.nev} bridge-en nincs bekapcsolva a VLAN-szűrés (vlan-filtering), így a PVID még nem számít`);
      if (p.leallitva) hibak.push("a port le van tiltva (disabled)");
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `access, PVID ${c.vlan}` };
    },
    trunk(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const p = sw.portok.find((x) => x.nev === c.port);
      if (!p.fent) return { ok: false, megjegyzes: `Nincs link a(z) ${p.nev} porton (le van tiltva?).` };
      const tul = sw.halozat.szomszed(sw, p);
      const vegek = [[sw, p], [tul.eszkoz, tul.port]];
      const hibak = [];
      const leirasok = [];
      for (const [e, pp] of vegek) {
        if (e.gyarto !== "mikrotik") continue;
        const ph = portHid(e, pp.nev);
        if (ph.hiba) {
          hibak.push(`${e.hostname}: ${ph.hiba}`);
          continue;
        }
        const cimkes = cimkezettVlanok(e, ph.hid, pp.nev);
        const kell = (c.vlanok || []).map(Number);
        const hiany = kell.filter((v) => !cimkes.includes(v));
        if (!ph.hid.vlanSzures) hibak.push(`${e.hostname}: nincs bekapcsolva a VLAN-szűrés`);
        if (hiany.length) hibak.push(`${e.hostname} ${pp.nev}: nem címkézett tagja ennek: ${hiany.join(", ")}`);
        else if (!cimkes.length) hibak.push(`${e.hostname} ${pp.nev}: egyetlen VLAN-nak sem címkézett tagja`);
        leirasok.push(`${e.hostname}: ${cimkes.join(", ") || "–"}`);
      }
      if (hibak.length) return { ok: false, megjegyzes: `Nem működik trunkként (${hibak.join("; ")}).` };
      return { ok: true, megjegyzes: `Mindkét vég címkézett tagja (${leirasok.join("; ")}).` };
    }
  };

  // src/feladat/ellenorzo-stp.js
  var rovid4 = (nev) => nev.replace(/^FastEthernet/, "Fa").replace(/^GigabitEthernet/, "Gi");
  var SZEREP2 = { gyoker: "root", kijelolt: "designated", alternativ: "alternate", tartalek: "backup", letiltva: "disabled" };
  var ALLAPOT2 = { fwd: "forwarding", lrn: "learning", lis: "listening", blk: "blocking" };
  function port2(sw, nev) {
    return sw.portok.find((p) => p.nev === nev || p.rovid === nev) || portKeres(sw, nev);
  }
  function kulcs4(sw, c) {
    if (c.vlan !== void 0) return `v${c.vlan}`;
    if (c.mst !== void 0) return `m${c.mst}`;
    switch (sw.stp.mod) {
      case "pvst":
      case "rapid-pvst":
        return "v1";
      case "mst":
      case "mstp":
        return "m0";
      default:
        return "c0";
    }
  }
  var peldanyNev = (k) => k[0] === "v" ? `VLAN ${k.slice(1)}` : k === "m0" ? "a CIST/IST (0. példány)" : k[0] === "m" ? `az MST${k.slice(1)} példány` : "a feszítőfa";
  function peldany(sw, c) {
    if (!sw.stp || !sw.stp.aktiv) return { hiba: `${sw.hostname}: az STP nem fut ebben a feladatban.` };
    if (sw.stp.mod === "none") return { hiba: `${sw.hostname}: a protokoll ki van kapcsolva (protocol-mode=none), nincs feszítőfa – a kábelhurok hurkot okoz.` };
    const k = kulcs4(sw, c);
    const pel = stpPel(sw, k);
    if (!pel) return { hiba: `${sw.hostname}: nincs ilyen STP-példány (${peldanyNev(k)}) – ellenőrizd a módot és a VLAN–példány leképezést.` };
    return { pel, k };
  }
  function atmenetiPort(pel) {
    for (const pp of pel.portok.values()) if (pp.allapot === "lis" || pp.allapot === "lrn") return pp.nev;
    return null;
  }
  var MOD_SZOVEG2 = {
    pvst: "pvst (PVST+)",
    "rapid-pvst": "rapid-pvst (Rapid PVST+)",
    mst: "mst (MST)",
    none: "none (nincs STP)",
    stp: "stp",
    rstp: "rstp",
    mstp: "mstp"
  };
  var STP_CELOK = {
    "stp-mod"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.stp.mod !== c.mod) return { ok: false, megjegyzes: `${c.eszkoz}: a protokoll most ${MOD_SZOVEG2[sw.stp.mod] || sw.stp.mod} (${MOD_SZOVEG2[c.mod] || c.mod} kellene).` };
      return { ok: true, megjegyzes: `${c.eszkoz}: ${MOD_SZOVEG2[c.mod] || c.mod}` };
    },
    "stp-gyoker"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const r = peldany(sw, c);
      if (r.hiba) return { ok: false, megjegyzes: r.hiba };
      const atm = atmenetiPort(r.pel);
      if (atm) return { ok: false, megjegyzes: `A fa még épül (a(z) ${rovid4(atm)} port átmeneti állapotban van): várj, amíg a portok blokkolnak vagy továbbítanak, aztán ellenőrizz újra.` };
      const gy = r.pel.gyoker && r.pel.gyoker.root;
      if (!stpGyoker(sw, r.pel)) {
        const ki = f.halozat.eszkozok.find((e) => e.tipus === "switch" && e.stp && e.stp.aktiv && stpPel(e, r.k) && stpGyoker(e, stpPel(e, r.k)));
        const sajat3 = sajatBid(sw, r.pel);
        return {
          ok: false,
          megjegyzes: `${c.eszkoz} nem a gyökérhíd ${peldanyNev(r.k)}ban: a gyökér most ${ki ? ki.hostname : gy ? `a ${gy.mac} című híd` : "ismeretlen"} (a mi azonosítónk: prioritás ${sajat3.prio}, MAC ${sajat3.mac}). A kisebb azonosító nyer.`
        };
      }
      const nemEgyet = f.halozat.eszkozok.filter((e) => e !== sw && e.tipus === "switch" && e.stp && e.stp.aktiv && stpPel(e, r.k) && stpPel(e, r.k).gyoker && stpPel(e, r.k).gyoker.root.mac !== gy.mac);
      if (nemEgyet.length) return { ok: false, megjegyzes: `${c.eszkoz} gyökérnek tartja magát, de ${nemEgyet.map((e) => e.hostname).join(", ")} még mást lát gyökérnek (a fa nem áll össze: nézd a kábelezést, a trunkokat, a régiót).` };
      return { ok: true, megjegyzes: `${c.eszkoz} a gyökérhíd (${peldanyNev(r.k)}), azonosító: ${gy.prio} / ${gy.mac}` };
    },
    "stp-szerep"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const r = peldany(sw, c);
      if (r.hiba) return { ok: false, megjegyzes: r.hiba };
      const p = port2(sw, c.port);
      const adat = stpPortAdat(sw, r.k, p.nev);
      if (!adat) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: a port nem vesz részt ebben a feszítőfában (nem trunk / nem bridge-port / nincs link).` };
      if (c.inkonzisztens) {
        const be = c.inkonzisztens === "root" ? adat.rootInk : adat.loopInk;
        if (!be) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: nincs ${c.inkonzisztens === "root" ? "Root" : "Loop"} Inconsistent állapotban (a védelem nem lépett működésbe).` };
        return { ok: true, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: ${c.inkonzisztens === "root" ? "Root" : "Loop"} Inconsistent – a védelem blokkolja a portot.` };
      }
      const atm = atmenetiPort(r.pel);
      if (atm) return { ok: false, megjegyzes: `A fa még épül (a(z) ${rovid4(atm)} port átmeneti állapotban van): várj, aztán ellenőrizz újra.` };
      const hibak = [];
      if (c.szerep && adat.szerep !== c.szerep) hibak.push(`a szerepe most ${SZEREP2[adat.szerep]} (${SZEREP2[c.szerep]} kellene)`);
      if (c.allapot && adat.allapot !== c.allapot) hibak.push(`az állapota most ${ALLAPOT2[adat.allapot]} (${ALLAPOT2[c.allapot]} kellene)`);
      if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: ${hibak.join("; ")}.` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: ${SZEREP2[adat.szerep]}, ${ALLAPOT2[adat.allapot]}` };
    },
    "stp-edge"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const p = port2(sw, c.port);
      const cfg = sw.stp.portok[p.nev] || {};
      if (sw.gyarto === "mikrotik") {
        if (cfg.edge !== "igen") return { ok: false, megjegyzes: `${c.eszkoz} ${p.nev}: az edge most ${cfg.edge === "nem" ? "no" : "auto"} (yes kellene).` };
        return { ok: true, megjegyzes: `${c.eszkoz} ${p.nev}: edge=yes` };
      }
      if (p.mod === "trunk") return { ok: false, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: trunk porton a PortFast nem hat (access port kell).` };
      if (!edgeBeallitva(sw, p)) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: nincs PortFast (spanning-tree portfast, vagy globálisan portfast default).` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: PortFast be` };
    },
    "stp-guard"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const st = sw.stp;
      const glob = {
        "portfast-default": [st.portfastAlap, "spanning-tree portfast default"],
        "bpduguard-default": [st.bpduguardAlap, "spanning-tree portfast bpduguard default"],
        "bpdufilter-default": [st.bpdufilterAlap, "spanning-tree portfast bpdufilter default"],
        "errdisable-recovery": [st.errdisable.bpduguard, "errdisable recovery cause bpduguard"]
      };
      if (glob[c.vedelem]) {
        const [be2, parancs] = glob[c.vedelem];
        return be2 ? { ok: true, megjegyzes: `${c.eszkoz}: ${parancs}` } : { ok: false, megjegyzes: `${c.eszkoz}: hiányzik a globális beállítás (${parancs}).` };
      }
      const p = port2(sw, c.port);
      const cfg = st.portok[p.nev] || {};
      const be = {
        bpduguard: () => bpduguardBe(sw, p),
        bpdufilter: () => bpdufilterBe(sw, p),
        rootguard: () => !!cfg.rootguard,
        loopguard: () => !!cfg.loopguard
      }[c.vedelem];
      if (!be) throw new Error(`Ismeretlen STP-védelem: ${c.vedelem}`);
      const nev = sw.gyarto === "mikrotik" ? p.nev : rovid4(p.nev);
      if (!be()) {
        const mit = sw.gyarto === "mikrotik" ? "bpdu-guard=yes" : { bpduguard: "spanning-tree bpduguard enable", bpdufilter: "spanning-tree bpdufilter enable", rootguard: "spanning-tree guard root", loopguard: "spanning-tree guard loop" }[c.vedelem];
        return { ok: false, megjegyzes: `${c.eszkoz} ${nev}: nincs bekapcsolva a(z) ${c.vedelem} (${mit}).` };
      }
      return { ok: true, megjegyzes: `${c.eszkoz} ${nev}: ${c.vedelem} be` };
    },
    "stp-regio"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const r = mstRegio(sw);
      const t = mstTerkep(sw);
      const hibak = [];
      if (c.nev !== void 0 && r.nev !== c.nev) hibak.push(`a régió neve most „${r.nev}” („${c.nev}” kellene)`);
      if (c.revizio !== void 0 && r.revizio !== c.revizio) hibak.push(`a revízió most ${r.revizio} (${c.revizio} kellene)`);
      for (const [id, lista7] of Object.entries(c.peldanyok || {})) {
        const van = [...t].filter(([, i]) => i === Number(id)).map(([v]) => v).sort((a, b) => a - b);
        const kell = [...lista7].sort((a, b) => a - b);
        if (van.join(",") !== kell.join(",")) hibak.push(`a(z) ${id}. példányban most: ${vlanSzoveg(van) || "nincs VLAN"} (${vlanSzoveg(kell)} kellene)`);
      }
      if (c.egyezik) {
        const masik = f.eszkoz(c.egyezik);
        if (mstRegioAzon(sw) !== mstRegioAzon(masik)) {
          const m = mstRegio(masik);
          hibak.push(`nem azonos a régió ${c.egyezik}-ével (név: ${r.nev || "–"} / ${m.nev || "–"}, revízió: ${r.revizio} / ${m.revizio}, a VLAN–példány leképezés ujjlenyomata is számít)`);
        }
      }
      if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz}: ${hibak.join("; ")}.` };
      return { ok: true, megjegyzes: `${c.eszkoz}: régió „${r.nev}”, revízió ${r.revizio}${c.egyezik ? `, azonos ${c.egyezik}-ével` : ""}` };
    },
    "stp-hibaport"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const nevek = c.portok || [c.port];
      const portok = nevek.map((n) => port2(sw, n));
      const mt3 = sw.gyarto === "mikrotik";
      const allapot3 = (p) => {
        if (mt3) {
          const hp = sw.hidPortok.find((x) => x.interfesz === p.nev);
          return { most: !!hp && !!hp.stpLetiltva, volt: !!hp && !!hp.stpVolt };
        }
        return { most: !!p.errdisabled, volt: !!p.errdisVolt };
      };
      const kiir = (p) => mt3 ? p.nev : rovid4(p.nev);
      const lista7 = portok.map(kiir).join(" / ");
      const vart = c.hibas !== false;
      if (!vart) {
        const rossz = portok.filter((p) => allapot3(p).most);
        return rossz.length ? { ok: false, megjegyzes: `${c.eszkoz} ${kiir(rossz[0])}: le van tiltva a BPDU Guard miatt${mt3 ? " (disabled=no)" : " (shutdown, majd no shutdown; vagy errdisable recovery)"}.` } : { ok: true, megjegyzes: `${c.eszkoz} ${lista7}: működik, nincs letiltva` };
      }
      const volt = portok.some((p) => c.volt ? allapot3(p).volt || allapot3(p).most : allapot3(p).most);
      if (volt) return { ok: true, megjegyzes: `${c.eszkoz} ${lista7}: a BPDU Guard letiltotta a portot (err-disabled)` };
      return { ok: false, megjegyzes: `${c.eszkoz} ${lista7}: nincs letiltva – a BPDU Guard nem lépett működésbe (nincs bekapcsolva, vagy nem érkezett BPDU a portra).` };
    },
    "stp-prioritas"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      let van;
      if (sw.gyarto === "mikrotik") {
        const m = c.mst ? sw.stp.mstiK.find((x) => x.id === c.mst) : null;
        van = m && m.prio !== void 0 ? m.prio : sw.stp.prio;
      } else if (c.mst !== void 0) van = sw.stp.mstPrio[c.mst] !== void 0 ? sw.stp.mstPrio[c.mst] : 32768;
      else {
        const v = c.vlan === void 0 ? 1 : c.vlan;
        van = sw.stp.vlanPrio[v] !== void 0 ? sw.stp.vlanPrio[v] : 32768;
      }
      if (van !== c.ertek) return { ok: false, megjegyzes: `${c.eszkoz}: a prioritás most ${van} (${c.ertek} kellene).` };
      return { ok: true, megjegyzes: `${c.eszkoz}: prioritás ${van}` };
    },
    "stp-koltseg"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const r = peldany(sw, c);
      if (r.hiba) return { ok: false, megjegyzes: r.hiba };
      const p = port2(sw, c.port);
      const pp = r.pel.portok.get(p.nev);
      if (!pp) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: a port nem vesz részt ebben a feszítőfában.` };
      const van = portKoltseg(sw, p, r.pel, pp);
      if (van !== c.ertek) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: az útköltség most ${van} (${c.ertek} kellene).` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${rovid4(p.nev)}: útköltség ${van}` };
    }
  };

  // src/feladat/ellenorzo-csatorna.js
  var poNev = (sw, po) => sw.gyarto === "mikrotik" ? String(po) : `Port-channel${po}`;
  var poSzoveg = (sw, po) => sw.gyarto === "mikrotik" ? `bond „${po}”` : `Po${po}`;
  var rovid5 = (nev) => nev.replace(/^FastEthernet/, "Fa").replace(/^GigabitEthernet/, "Gi").replace(/^TenGigabitEthernet/, "Te");
  var PROTO_NEV2 = { static: "statikus (on / balance-xor)", lacp: "LACP", pagp: "PAgP" };
  function poTag(sw, c) {
    const po = poKeres(sw, poNev(sw, c.po));
    return { po, hely: poSzoveg(sw, c.po) };
  }
  var CSATORNA_CELOK = {
    "ec-csatorna"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const { po, hely } = poTag(sw, c);
      if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${hely} (${sw.gyarto === "mikrotik" ? "/interface bonding add" : "channel-group"} kell).` };
      const hibak = [];
      const be = new Set(po.tagok || []);
      for (const t of c.tagok || []) {
        const p = sw.portok.find((x) => x.nev === t || x.rovid === t);
        if (!p || !p.csatorna || p.csatorna.po !== po.nev) hibak.push(`${rovid5(t)} nincs a ${hely} tagjai közt`);
        else if (!be.has(p.nev)) hibak.push(`${rovid5(t)} még nem állt be a kötegbe (állapota: ${p.ecAllapot || "–"})`);
      }
      for (const t of c.nincs || []) {
        const p = sw.portok.find((x) => x.nev === t || x.rovid === t);
        if (p && be.has(p.nev)) hibak.push(`${rovid5(t)} még a kötegben van`);
      }
      if (c.proto) {
        const tag = tagokKonfig(sw, po)[0];
        const most11 = tag ? protoCsalad(tagProto(sw, tag)) : null;
        if (most11 !== c.proto) hibak.push(`a protokoll most: ${most11 ? PROTO_NEV2[most11] || most11 : "nincs"} (${PROTO_NEV2[c.proto]} kellene)`);
      }
      if (c.mind && be.size < (c.tagok || []).length) hibak.push("nem minden tag aktív");
      if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${hely}: ${hibak.join("; ")}.` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${hely}: ${(c.tagok || []).map(rovid5).join(", ")} a kötegben${c.proto ? `, ${PROTO_NEV2[c.proto]}` : ""}.` };
    },
    "ec-hiba"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const p = sw.portok.find((x) => x.nev === c.port || x.rovid === c.port);
      if (!p) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${c.port} port.` };
      if (c.allapot === "errdisable") {
        return p.errdisabled ? { ok: true, megjegyzes: `${rovid5(p.nev)}: err-disabled (${p.errdisabled}).` } : { ok: false, megjegyzes: `${rovid5(p.nev)}: nincs err-disabled állapotban.` };
      }
      const most11 = p.ecAllapot || (p.csatorna ? "I" : "–");
      return most11 === c.allapot ? { ok: true, megjegyzes: `${rovid5(p.nev)}: ${c.allapot} állapotú.` } : { ok: false, megjegyzes: `${rovid5(p.nev)}: most ${most11} (${c.allapot} kellene).` };
    },
    "ec-hash"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.gyarto === "mikrotik") {
        const po = poKeres(sw, c.po);
        if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs „${c.po}” bond.` };
        return po.bond.hash === c.mod ? { ok: true, megjegyzes: `${c.eszkoz} ${c.po}: transmit-hash-policy=${c.mod}.` } : { ok: false, megjegyzes: `${c.eszkoz} ${c.po}: transmit-hash-policy most ${po.bond.hash} (${c.mod} kellene).` };
      }
      const most11 = sw.ecHash || ALAP_HASH;
      return most11 === c.mod ? { ok: true, megjegyzes: `${c.eszkoz}: load-balance ${c.mod}.` } : { ok: false, megjegyzes: `${c.eszkoz}: a terheléselosztás most ${most11} (${c.mod} kellene).` };
    },
    "ec-trunk"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const po = poKeres(sw, poNev(sw, c.po));
      if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${poSzoveg(sw, c.po)}.` };
      if (po.mod !== "trunk") return { ok: false, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: nem trunk (most: ${po.mod}).` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: trunk.` };
    },
    "ec-l3"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const po = poKeres(sw, poNev(sw, c.po));
      if (!po) return { ok: false, megjegyzes: `${c.eszkoz}: nincs ${poSzoveg(sw, c.po)}.` };
      const hibak = [];
      if (sw.gyarto === "mikrotik") {
        const cim2 = (sw.ipCimek || []).find((x) => x.interfesz === po.nev && !x.letiltva);
        if (po.tagok.length === 0 && !po.fent) hibak.push("a bondnak nincs működő tagja");
        if (sw.hidPortok.some((hp) => hp.interfesz === po.nev)) hibak.push("a bond bridge-port: az IP-cím nem működik rajta");
        if (!cim2) hibak.push(`nincs IP-cím (${c.ip}/${c.hossz} kellene)`);
        else if (cim2.cim !== c.ip || Number(cim2.hossz) !== Number(c.hossz)) hibak.push(`a cím most ${cim2.cim}/${cim2.hossz} (${c.ip}/${c.hossz} kellene)`);
        if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: ${hibak.join("; ")}.` };
        return { ok: true, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: ${c.ip}/${c.hossz}, nem bridge-port.` };
      }
      if (!po.routed) hibak.push("még kapcsolóport (kell a „no switchport”)");
      if (po.ip !== c.ip) hibak.push(po.ip ? `a cím most ${po.ip} (${c.ip} kellene)` : `nincs IP-cím (${c.ip} kellene)`);
      else if (po.maszk !== maszkSzoveg(c.hossz)) hibak.push(`a maszk most ${po.maszk} (${maszkSzoveg(c.hossz)} kellene)`);
      if (po.leallitva) hibak.push("le van kapcsolva");
      if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: ${hibak.join("; ")}.` };
      return { ok: true, megjegyzes: `${c.eszkoz} ${poSzoveg(sw, c.po)}: routolt port, ${c.ip}/${c.hossz}.` };
    }
  };

  // src/feladat/ellenorzo-tuzfal.js
  function rovid6(nev) {
    return nev.replace(/^GigabitEthernet/, "G").replace(/^Serial/, "S");
  }
  var PROTO_NEV3 = { tcp: "TCP", udp: "UDP", icmp: "ICMP (ping)" };
  var TUZFAL_ALLAPOT_CELOK = {
    szures(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const d = szuroProba(f.halozat, r, { forrasIp: c.forras, celIp: c.cel, protokoll: c.proto, port: c.port });
      const mit = `${PROTO_NEV3[c.proto]}${c.port ? ` ${c.port}` : ""} ${c.forras} → ${c.cel}`;
      const vart = c.vart !== false;
      if (d.engedi === vart && c.szabaly && !(d.szabaly && (d.szabaly.komment || "").includes(c.szabaly))) {
        return { ok: false, megjegyzes: `${mit}: ${d.ok} – de nem a(z) „${c.szabaly}” szabály dönt róla.` };
      }
      if (d.engedi === vart) return { ok: true, megjegyzes: `${mit}: ${vart ? "átmegy" : "tiltva"} (${d.ok}).` };
      return { ok: false, megjegyzes: `${mit}: ${d.engedi ? `átmenne, pedig tiltani kellene (${d.ok})` : `tiltva, pedig át kellene mennie – ${d.ok}`}.` };
    },
    "acl-interfesz"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const p = routerPort(r, c.port);
      const nev = c.irany === "in" ? p.aclBe : p.aclKi;
      const irany = c.irany === "in" ? "bejövő" : "kimenő";
      if (!nev) return { ok: false, megjegyzes: `${rovid6(c.port)}: nincs ${irany} ACL (ip access-group … ${c.irany}).` };
      if (c.nev && nev !== c.nev) return { ok: false, megjegyzes: `${rovid6(c.port)} ${c.irany}: a(z) ${nev} ACL van fent (${c.nev} kellene).` };
      const acl = (r.acl || {})[nev];
      if (!acl) return { ok: false, megjegyzes: `${rovid6(c.port)} ${c.irany}: a(z) ${nev} ACL-re hivatkozik, de ilyen lista nincs (így minden átmegy).` };
      if (c.aclTipus && acl.tipus !== c.aclTipus) {
        return { ok: false, megjegyzes: `${rovid6(c.port)} ${c.irany}: a(z) ${nev} ${acl.tipus === "standard" ? "standard" : "kiterjesztett"} lista (${c.aclTipus === "standard" ? "standard" : "kiterjesztett"} kellene).` };
      }
      return { ok: true, megjegyzes: `${rovid6(c.port)} ${c.irany}: ${nev} (${acl.tipus === "standard" ? "standard" : "kiterjesztett"}, ${acl.sorok.filter((s) => s.muvelet !== "remark").length} sor).` };
    },
    "acl-nincs"(f, c) {
      const p = routerPort(f.eszkoz(c.eszkoz), c.port);
      const nev = c.irany === "in" ? p.aclBe : p.aclKi;
      return nev ? { ok: false, megjegyzes: `${rovid6(c.port)} ${c.irany}: még fent van a(z) ${nev} ACL (no ip access-group ${nev} ${c.irany}).` } : { ok: true, megjegyzes: `${rovid6(c.port)} ${c.irany}: nincs rajta ACL.` };
    },
    zona(f, c) {
      const r = f.eszkoz(c.eszkoz);
      if (r.gyarto === "mikrotik") {
        const lista7 = (r.ifListak || []).find((l) => l.nev === c.zona);
        if (!lista7) return { ok: false, megjegyzes: `Nincs ${c.zona} nevű interfészlista (/interface list add name=${c.zona}).` };
        return listaTag(r, c.zona, c.port) ? { ok: true, megjegyzes: `${c.port} a(z) ${c.zona} listában van.` } : { ok: false, megjegyzes: `${c.port} nincs benne a(z) ${c.zona} listában (/interface list member add list=${c.zona} interface=${c.port}).` };
      }
      const p = routerPort(r, c.port);
      if (p.zona === c.zona) return { ok: true, megjegyzes: `${rovid6(c.port)}: zone-member security ${c.zona}.` };
      return { ok: false, megjegyzes: p.zona ? `${rovid6(c.port)} most a(z) ${p.zona} zónában van (${c.zona} kellene).` : `${rovid6(c.port)} még nincs zónában.` };
    },
    "zona-letezik"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const van = r.gyarto === "mikrotik" ? (r.ifListak || []).some((l) => l.nev === c.zona) : !!(r.zbf && r.zbf.zonak[c.zona]);
      if (van) return { ok: true, megjegyzes: `A(z) ${c.zona} ${r.gyarto === "mikrotik" ? "interfészlista" : "zóna"} megvan.` };
      return { ok: false, megjegyzes: r.gyarto === "mikrotik" ? `Nincs ${c.zona} nevű interfészlista.` : `Nincs ${c.zona} nevű zóna (zone security ${c.zona}).` };
    },
    "zbf-osztaly"(f, c) {
      const z = f.eszkoz(c.eszkoz).zbf;
      const o = z && z.osztalyok[c.nev];
      if (!o) return { ok: false, megjegyzes: `Nincs ${c.nev} nevű class-map type inspect.` };
      if (!o.feltetelek.length) return { ok: false, megjegyzes: `A(z) ${c.nev} osztálynak még nincs feltétele (match …).` };
      return { ok: true, megjegyzes: `${c.nev} (${o.mod}): ${o.feltetelek.length} feltétel.` };
    },
    "zbf-szabalyzat"(f, c) {
      const z = f.eszkoz(c.eszkoz).zbf;
      const pm = z && z.szabalyzatok[c.nev];
      if (!pm) return { ok: false, megjegyzes: `Nincs ${c.nev} nevű policy-map type inspect.` };
      if (!pm.osztalyok.some((x) => x.muvelet)) return { ok: false, megjegyzes: `A(z) ${c.nev} szabályzatban még egyik osztályhoz sincs művelet (inspect / pass / drop).` };
      return { ok: true, megjegyzes: `${c.nev}: ${pm.osztalyok.map((x) => `${x.osztaly} → ${x.muvelet || "nincs művelet"}`).join(", ")}; class-default → ${pm.alap.muvelet}.` };
    },
    "zbf-par"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const z = r.zbf;
      const par = z && Object.entries(z.parok).find(([, p2]) => p2.forras === c.forras && p2.cel === c.cel);
      if (!par) return { ok: false, megjegyzes: `Nincs zónapár a(z) ${c.forras} → ${c.cel} irányra.` };
      const [nev, p] = par;
      if (!p.szabalyzat) return { ok: false, megjegyzes: `A(z) ${nev} zónapárnak még nincs szabályzata (service-policy type inspect …).` };
      if (c.szabalyzat && p.szabalyzat !== c.szabalyzat) return { ok: false, megjegyzes: `A(z) ${nev} szabályzata ${p.szabalyzat} (${c.szabalyzat} kellene).` };
      if (!z.szabalyzatok[p.szabalyzat]) return { ok: false, megjegyzes: `A(z) ${nev} a(z) ${p.szabalyzat} szabályzatra hivatkozik, de az nem létezik.` };
      return { ok: true, megjegyzes: `${nev}: ${c.forras} → ${c.cel}, ${p.szabalyzat}.` };
    },
    "mt-cimlista"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const [cim2, h] = c.cim.split("/");
      const hossz = h === void 0 ? 32 : Number(h);
      const van = (r.cimListak || []).some((x) => x.lista === c.lista && !x.letiltva && x.hossz === hossz && ipSzam(x.cim) === ipSzam(cim2));
      return van ? { ok: true, megjegyzes: `A(z) ${c.lista} címlistában: ${c.cim}.` } : { ok: false, megjegyzes: `A(z) ${c.lista} címlistából hiányzik: ${c.cim} (/ip firewall address-list add list=${c.lista} address=${c.cim}).` };
    },
    "mt-lanc"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const sz = (r.mtSzurok || []).filter((x) => !x.letiltva);
      const ugras = sz.find((x) => x.lanc === (c.honnan || "forward") && x.muvelet === "jump" && x.ugrasCel === c.lanc);
      if (!ugras) return { ok: false, megjegyzes: `A(z) ${c.honnan || "forward"} láncból nincs jump a(z) „${c.lanc}” láncba.` };
      const db = sz.filter((x) => x.lanc === c.lanc).length;
      if (!db) return { ok: false, megjegyzes: `A(z) „${c.lanc}” lánc még üres.` };
      return { ok: true, megjegyzes: `A(z) „${c.lanc}” lánc: ${db} szabály, a(z) ${c.honnan || "forward"} láncból ugrik bele egy jump.` };
    },
    "mt-szabaly"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const sz = (r.mtSzurok || []).find((x) => !x.letiltva && x.lanc === c.lanc && (x.komment || "").includes(c.komment));
      return sz ? { ok: true, megjegyzes: `A(z) ${c.lanc} láncban megvan: „${sz.komment}”.` } : { ok: false, megjegyzes: `A(z) ${c.lanc} láncból hiányzik a(z) „${c.komment}” szabály.` };
    },
    "mt-zaro"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const sz = (r.mtSzurok || []).filter((x) => !x.letiltva && x.lanc === (c.lanc || "forward"));
      const utolso = sz[sz.length - 1];
      const feltetelNelkul = utolso && [
        "allapot",
        "natAllapot",
        "protokoll",
        "srcCim",
        "dstCim",
        "srcLista",
        "dstLista",
        "beIf",
        "kiIf",
        "beIfLista",
        "kiIfLista",
        "srcPort",
        "dstPort",
        "icmpOpciok"
      ].every((m) => !utolso[m]);
      if (utolso && utolso.muvelet === (c.muvelet || "drop") && feltetelNelkul) {
        return { ok: true, megjegyzes: `A(z) ${c.lanc || "forward"} lánc egy feltétel nélküli ${utolso.muvelet} szabállyal zárul.` };
      }
      return { ok: false, megjegyzes: `A(z) ${c.lanc || "forward"} lánc végén nincs feltétel nélküli ${c.muvelet || "drop"} (a MikroTik láncok végén nincs rejtett tiltás).` };
    }
  };
  var TCP_SZOVEG = {
    kapcsolodott: "létrejött a kapcsolat",
    elutasitva: "RST jött vissza (a port zárva, vagy egy tűzfal tcp-resettel tiltja)",
    elerhetetlen: "ICMP-hibaüzenet jött (egy ACL vagy tűzfalszabály tiltja)",
    idotullepes: "nem jött válasz (valami csendben eldobta)",
    hiba: "el sem indult (nincs IP-cím vagy átjáró)",
    arp: "nem jött ARP-válasz"
  };
  var DNS_SZOVEG = {
    valasz: "megjött a válasz",
    nincs: "a szerver nem ismeri a nevet",
    elerhetetlen: "ICMP-hibaüzenet jött (egy ACL vagy tűzfalszabály tiltja)",
    idotullepes: "nem jött válasz (valami csendben eldobta)",
    hiba: "el sem indult",
    arp: "nem jött ARP-válasz"
  };
  var TUZFAL_PROBA_CELOK = {
    tcp(f, c, kesz) {
      const pc = f.eszkoz(c.honnan);
      const vart = c.vart !== false;
      tcpKapcsolodik(f.halozat, pc, c.ip, c.port, (e) => {
        const ok = e.fajta === "kapcsolodott" === vart;
        let m = `${c.honnan} → ${c.ip}:${c.port} (TCP): ${TCP_SZOVEG[e.fajta] || e.fajta}`;
        if (e.kitol && e.fajta !== "kapcsolodott") m += ` (${e.kitol})`;
        if (!vart && e.fajta === "kapcsolodott") m += " – pedig ennek nem szabadna sikerülnie!";
        kesz({ ok, megjegyzes: `${m}.` });
      }, { nyitvaTart: 1e3 });
    },
    dns(f, c, kesz) {
      const pc = f.eszkoz(c.honnan);
      const vart = c.vart !== false;
      let proba2 = 0;
      const egy = () => {
        dnsKerdez(f.halozat, pc, c.szerver, c.nev, (e) => {
          if (e.fajta === "idotullepes" && proba2++ < 1) return f.halozat.ora.utemez(1, egy);
          const ok = e.fajta === "valasz" === vart;
          let m = `${c.honnan}: ${c.nev} feloldása a(z) ${c.szerver} szervertől: ${DNS_SZOVEG[e.fajta] || e.fajta}`;
          if (e.fajta === "valasz") m += ` (${e.cim})`;
          if (!vart && e.fajta === "valasz") m += " – pedig ennek nem szabadna sikerülnie!";
          kesz({ ok, megjegyzes: `${m}.` });
        });
      };
      egy();
    }
  };

  // src/feladat/ellenorzo.js
  var aVlan2 = (n) => `${nevelo(n)} ${esRag(n)}`;
  var AVlan2 = (n) => {
    const t = aVlan2(n);
    return t[0].toUpperCase() + t.slice(1);
  };
  var MOD_SZOVEG3 = { access: "access", trunk: "trunk", "dinamikus-auto": "dynamic auto", "dinamikus-kezdemenyezo": "dynamic desirable" };
  function rovid7(nev) {
    return nev.replace(/^FastEthernet/, "Fa").replace(/^GigabitEthernet/, "Gi").replace(/^Serial/, "Se").replace(/^Loopback/, "Lo");
  }
  function kovSzoveg(k) {
    return Array.isArray(k) ? ipv6Szoveg(k) : ipSzoveg(k);
  }
  var ALLAPOT_CELOK = {
    /** Feszítőfa (STP) célok – lásd ellenorzo-stp.js. */
    ...STP_CELOK,
    /** EtherChannel / bonding célok – lásd ellenorzo-csatorna.js. */
    ...CSATORNA_CELOK,
    /** Csomagszűrés (ACL, ZBF, MikroTik tűzfal) – lásd ellenorzo-tuzfal.js. */
    ...TUZFAL_ALLAPOT_CELOK,
    /** A MikroTik-switch kezelő IP-címe egy VLAN-interfészen (lásd ellenorzo-mikrotik.js). */
    "kezelo-ip": (f, c) => MT_CELOK["kezelo-ip"](f, c),
    "hid-port": (f, c) => MT_CELOK["hid-port"](f, c),
    "hid-vlan": (f, c) => MT_CELOK["hid-vlan"](f, c),
    "vlan-szures": (f, c) => MT_CELOK["vlan-szures"](f, c),
    /** Az L3 switch routol-e („ip routing”; MikroTiken mindig). { eszkoz } */
    "ip-routing"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.gyarto === "mikrotik") return MT_CELOK["ip-routing"](f, c);
      return sw.ipRouting ? { ok: true, megjegyzes: `${c.eszkoz}-en be van kapcsolva az ip routing.` } : { ok: false, megjegyzes: `${c.eszkoz} még nem routol: hiányzik az „ip routing” (a switch alapból csak kapcsol).` };
    },
    /** SVI: { eszkoz, vlan, ip, hossz } – az interface vlan N megvan, a címe jó, nincs leállítva, és „up/up”. */
    svi(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.gyarto === "mikrotik") return MT_CELOK.svi(f, c);
      const v = (sw.sviK || []).find((x) => x.vlan === c.vlan);
      if (!v) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs „interface vlan ${c.vlan}” (SVI).` };
      const hibak = [];
      if (v.ip !== c.ip) hibak.push(v.ip ? `a cím most ${v.ip} (${c.ip} kellene)` : `nincs IP-cím (${c.ip} kellene)`);
      else if (v.maszk !== maszkSzoveg(c.hossz)) hibak.push(`a maszk most ${v.maszk} (${maszkSzoveg(c.hossz)} kellene)`);
      if (v.leallitva) hibak.push("az SVI le van kapcsolva (no shutdown kell)");
      else if (!v.fent) hibak.push(`az SVI down: ${aVlan2(c.vlan)} VLAN-nak léteznie kell, és legalább egy működő portnak kell lennie benne`);
      if (hibak.length) return { ok: false, megjegyzes: `Vlan${c.vlan}: ${hibak.join("; ")}.` };
      return { ok: true, megjegyzes: `Vlan${c.vlan}: ${c.ip}/${c.hossz}, up/up.` };
    },
    /** Routolt port: { eszkoz, port, ip, hossz } – „no switchport”, saját IP-cím, nincs leállítva. */
    "routed-port"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.gyarto === "mikrotik") return MT_CELOK["routed-port"](f, c);
      const p = portKeres(sw, c.port);
      const hibak = [];
      if (!p.routed) hibak.push("a port még kapcsolóport (kell a „no switchport”)");
      if (p.ip !== c.ip) hibak.push(p.ip ? `a cím most ${p.ip} (${c.ip} kellene)` : `nincs IP-cím (${c.ip} kellene)`);
      else if (p.maszk !== maszkSzoveg(c.hossz)) hibak.push(`a maszk most ${p.maszk} (${maszkSzoveg(c.hossz)} kellene)`);
      if (p.leallitva) hibak.push("a port le van kapcsolva (no shutdown kell)");
      if (hibak.length) return { ok: false, megjegyzes: `${rovid7(c.port)}: ${hibak.join("; ")}.` };
      return { ok: true, megjegyzes: `${rovid7(c.port)}: routolt port, ${c.ip}/${c.hossz}.` };
    },
    vlan(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.gyarto === "mikrotik") return MT_CELOK.vlan(f, c);
      const v = sw.vlanok[c.vlan];
      if (!v) return { ok: false, megjegyzes: `${AVlan2(c.vlan)} VLAN nincs létrehozva (${c.eszkoz}).` };
      if (c.nev && v.nev !== c.nev) return { ok: false, megjegyzes: `A VLAN neve most: ${v.nev} (${c.nev} kellene).` };
      return { ok: true, megjegyzes: `Megvan: ${c.vlan} ${v.nev}` };
    },
    "access-port"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.gyarto === "mikrotik") return MT_CELOK["access-port"](f, c);
      const p = portKeres(sw, c.port);
      const hibak = [];
      if (p.mod !== "access") hibak.push(`a port üzemmódja most ${MOD_SZOVEG3[p.mod]} (access kellene)`);
      if (p.accessVlan !== c.vlan) hibak.push(`a port most ${aVlan2(p.accessVlan)} VLAN-ban van`);
      else if (!sw.vlanok[c.vlan]) hibak.push(`${aVlan2(c.vlan)} VLAN nem létezik ezen a switchen`);
      if (p.leallitva) hibak.push("a port le van kapcsolva (shutdown)");
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `access, VLAN ${c.vlan}` };
    },
    trunk(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      if (sw.gyarto === "mikrotik") return MT_CELOK.trunk(f, c);
      const p = portKeres(sw, c.port);
      if (!p.fent) return { ok: false, megjegyzes: `Nincs link a(z) ${rovid7(p.nev)} porton (le van kapcsolva?).` };
      const tul = sw.halozat.szomszed(sw, p);
      const vegek = [[sw, p], [tul.eszkoz, tul.port]];
      const rossz = vegek.filter(([e, pp]) => uzemmod(e, pp) !== "trunk");
      if (rossz.length) {
        const leiras = rossz.map(([e, pp]) => `${e.hostname} ${rovid7(pp.nev)}: ${MOD_SZOVEG3[pp.mod]}`).join(", ");
        return { ok: false, megjegyzes: `Nem lett trunk (${leiras}). Két „dynamic auto” port nem kezdeményez trunkot.` };
      }
      const modok = vegek.map(([e, pp]) => `${e.hostname}: ${MOD_SZOVEG3[pp.mod]}`).join(", ");
      return { ok: true, megjegyzes: `Mindkét vég trunkként működik (${modok}).` };
    },
    "vlan-nincs"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const v = sw.vlanok[c.vlan];
      if (v) return { ok: false, megjegyzes: `${AVlan2(c.vlan)} VLAN (${v.nev}) megvan ezen: ${c.eszkoz}, pedig itt nem szabadna lennie.` };
      return { ok: true, megjegyzes: `${AVlan2(c.vlan)} VLAN nincs ezen: ${c.eszkoz} – ahogy kell.` };
    },
    vtp(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const hibak = [];
      if (c.mod && sw.vtpMod !== c.mod) hibak.push(`a szerep most ${sw.vtpMod} (${c.mod} kellene)`);
      if (c.tartomany !== void 0 && sw.vtpTartomany !== c.tartomany) {
        hibak.push(`a tartomány most ${sw.vtpTartomany ? `„${sw.vtpTartomany}”` : "nincs megadva"} („${c.tartomany}” kellene; kis- és nagybetű számít)`);
      }
      if (c.jelszo !== void 0 && sw.vtpJelszo !== c.jelszo) hibak.push(sw.vtpJelszo ? "a jelszó nem egyezik" : "nincs jelszó");
      if (c.verzio && sw.vtpVerzio !== c.verzio) hibak.push(`a verzió most ${sw.vtpVerzio} (${c.verzio} kellene)`);
      if (c.revizio !== void 0 && sw.vtpRevizio !== c.revizio) hibak.push(`a revízió most ${sw.vtpRevizio} (${c.revizio} kellene)`);
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `${sw.vtpMod}, tartomány: ${sw.vtpTartomany}, verzió: ${sw.vtpVerzio}, revízió: ${sw.vtpMod === "transparent" ? 0 : sw.vtpRevizio}` };
    },
    "vtp-szinkron"(f, c) {
      const sw = f.eszkoz(c.eszkoz);
      const forras = f.eszkoz(c.forras);
      const lista7 = (e) => Object.entries(e.vlanok).filter(([, v]) => !v.gyari).map(([n, v]) => `${n} ${v.nev}`).sort().join(", ");
      const sajat3 = lista7(sw);
      const ott = lista7(forras);
      if (sw.vtpRevizio === forras.vtpRevizio && sajat3 === ott) {
        return { ok: true, megjegyzes: `Azonos revízió (${sw.vtpRevizio}) és azonos VLAN-ok: ${sajat3 || "–"}.` };
      }
      let megj = `${c.eszkoz}: revízió ${sw.vtpRevizio}, VLAN-ok: ${sajat3 || "–"}. ${c.forras}: revízió ${forras.vtpRevizio}, VLAN-ok: ${ott || "–"}.`;
      if (sw.vtpRevizio > forras.vtpRevizio) megj += ` ${c.eszkoz} revíziója nagyobb – ő írná felül a többieket!`;
      else if (sw.vtpRevizio === forras.vtpRevizio) megj += " Egyenlő revíziónál nincs átvétel: módosíts valamit a serveren (pl. hozz létre és törölj egy VLAN-t).";
      else megj += " A hirdetés nem ért ide: nézd meg a trunkokat, a tartománynevet, a jelszót és a köztes switch verzióját.";
      return { ok: false, megjegyzes: megj };
    },
    /** RIP-beállítás egy routeren: verzió, hálózatok, passzív interfészek, auto-summary, default route hirdetése. */
    rip(f, c) {
      const r = f.eszkoz(c.eszkoz);
      if (!r.rip) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut RIP.` };
      const hibak = [];
      if (c.verzio && r.rip.verzio !== c.verzio) hibak.push(`a verzió most ${r.rip.verzio || "nincs megadva (v1-et küld)"} (${c.verzio} kellene)`);
      for (const n of c.halozatok || []) {
        const o = ipSzoveg(osztalyos(ipSzam(n)).halozat);
        if (!r.rip.halozatok.includes(o)) hibak.push(`hiányzik a ${o} hálózat`);
      }
      for (const n of c.nemHalozatok || []) {
        const o = ipSzoveg(osztalyos(ipSzam(n)).halozat);
        if (r.rip.halozatok.includes(o)) hibak.push(`a ${o} hálózat nem kellene a RIP-be`);
      }
      for (const p of c.passziv || []) if (!r.rip.passziv.includes(p)) hibak.push(`${rovid7(p)} nem passzív`);
      if (c.autoSummary !== void 0 && r.rip.autoSummary !== c.autoSummary) {
        hibak.push(c.autoSummary ? "az automatikus összegzés ki van kapcsolva" : "az automatikus összegzés még be van kapcsolva");
      }
      if (c.alapUtvonal !== void 0 && r.rip.alapUtvonal !== c.alapUtvonal) {
        hibak.push(c.alapUtvonal ? "nem hirdeti az alapértelmezett útvonalat" : "hirdeti az alapértelmezett útvonalat, pedig nem kellene");
      }
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      const reszek = [`RIPv${r.rip.verzio || 1}`, `hálózatok: ${r.rip.halozatok.join(", ") || "–"}`];
      if (r.rip.passziv.length) reszek.push(`passzív: ${r.rip.passziv.map(rovid7).join(", ")}`);
      reszek.push(r.rip.autoSummary ? "auto-summary be" : "auto-summary ki");
      return { ok: true, megjegyzes: reszek.join(", ") + "." };
    },
    /** RIPng egy routeren: IPv6-továbbítás, mely interfészeken fut (és melyiken nem), default route hirdetése. */
    ripng(f, c) {
      const r = f.eszkoz(c.eszkoz);
      if (!r.ipv6Routing) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs bekapcsolva az IPv6-továbbítás (unicast routing).` };
      const hibak = [];
      const port3 = (n) => r.portok.find((p) => p.nev === n);
      for (const n of c.interfeszek || []) if (!port3(n).ripng) hibak.push(`${rovid7(n)}: nincs rajta RIPng`);
      for (const n of c.nemInterfeszek || []) if (port3(n).ripng) hibak.push(`${rovid7(n)}: fut rajta RIPng, pedig nem kellene`);
      for (const [n, mit] of Object.entries(c.alapUtvonal || {})) {
        if (port3(n).ripngAlap !== mit) hibak.push(`${rovid7(n)}: nem hirdeti a ::/0-t (${mit})`);
      }
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      const be = r.portok.filter((p) => p.ripng).map((p) => rovid7(p.nev));
      return { ok: true, megjegyzes: `RIPng fut itt: ${be.join(", ") || "–"}.` };
    },
    /**
     * OSPF-folyamat egy routeren: { eszkoz, csalad?: 4|6, routerId, interfeszek, nemInterfeszek, terulet,
     * passziv, referencia, alapUtvonal }. A router ID a ténylegesen használt (nem csak a beírt) érték.
     */
    ospf(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const cs = c.csalad || 4;
      const o = ospfBeall(r, cs);
      const nev = cs === 4 ? "OSPF" : "OSPFv3";
      if (!o) {
        if (c.nemInterfeszek && !c.interfeszek && !c.routerId) return { ok: true, megjegyzes: `${c.eszkoz}-en nem fut ${nev} – ahogy kell.` };
        return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${nev}.` };
      }
      const a = ospfAllapot(r, cs);
      const hibak = [];
      if (c.routerId) {
        if (!a.fut) hibak.push(`a folyamat nem fut (nincs router ID)`);
        else if (a.rid !== c.routerId) {
          hibak.push(o.routerId === c.routerId ? `a router ID be van írva (${c.routerId}), de még a régi (${a.rid}) érvényes – újra kell indítani a folyamatot` : `a router ID most ${a.rid} (${c.routerId} kellene)`);
        }
      }
      for (const n of c.interfeszek || []) {
        const t = ospfTerulet(r, r.portok.find((p) => p.nev === n), cs);
        if (!t) hibak.push(`${rovid7(n)}: nincs az ${nev}-ben`);
        else if (c.terulet !== void 0 && t.terulet !== c.terulet) hibak.push(`${rovid7(n)}: a ${t.terulet}-s területben van (${c.terulet} kellene)`);
      }
      for (const n of c.nemInterfeszek || []) {
        if (ospfTerulet(r, r.portok.find((p) => p.nev === n), cs)) hibak.push(`${rovid7(n)}: fut rajta az ${nev}, pedig nem kellene`);
      }
      for (const n of c.passziv || []) if (!passzivE(r, r.portok.find((p) => p.nev === n), cs)) hibak.push(`${rovid7(n)} nem passzív`);
      if (c.referencia !== void 0 && o.referencia !== c.referencia) hibak.push(`a referencia-sávszélesség most ${o.referencia} (${c.referencia} kellene)`);
      if (c.alapUtvonal !== void 0 && !!o.alapUtvonal !== c.alapUtvonal) {
        hibak.push(c.alapUtvonal ? "nem hirdeti az alapértelmezett útvonalat" : "hirdeti az alapértelmezett útvonalat, pedig nem kellene");
      }
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      const be = r.portok.filter((p) => ospfTerulet(r, p, cs)).map((p) => rovid7(p.nev));
      return { ok: true, megjegyzes: `${nev}, router ID ${a.rid || "–"}, interfészek: ${be.join(", ") || "–"}.` };
    },
    /** Egy szomszédság: { eszkoz, szomszed (router ID), port?, allapot: 'FULL', szerep?: 'DR'|'BDR'|'DROTHER'|'-', csalad? } */
    "ospf-szomszed"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const cs = c.csalad || 4;
      const a = ospfAllapot(r, cs);
      if (!a.fut) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${cs === 4 ? "OSPF" : "OSPFv3"}.` };
      let talalt = null;
      for (const I2 of a.ifek) {
        if (c.port && I2.port !== c.port) continue;
        const n2 = I2.szomszedok.find((x) => x.rid === c.szomszed);
        if (n2) talalt = { I: I2, n: n2 };
      }
      if (!talalt) return { ok: false, megjegyzes: `${c.eszkoz} nem látja szomszédként a(z) ${c.szomszed} routert${c.port ? ` a(z) ${rovid7(c.port)} interfészen` : ""}.` };
      const { I, n } = talalt;
      const szerep = szomszedSzerep(I, n);
      const leiras = `${n.allapot}/${szerep}`;
      if (c.allapot && n.allapot !== c.allapot) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.szomszed}: most ${leiras} (${c.allapot} kellene).` };
      if (c.szerep && szerep !== c.szerep) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.szomszed}: most ${leiras} (${c.szerep === "-" ? "pont-pont link kellene" : `${c.szerep} kellene`}).` };
      return { ok: true, megjegyzes: `${c.eszkoz} – ${c.szomszed} (${rovid7(I.port)}): ${leiras}.` };
    },
    /**
     * Egy OSPF-interfész: { eszkoz, port, csalad?, halozatTipus: 'POINT_TO_POINT'|'BROADCAST', allapot: 'DR'|'BDR'|…,
     * koltseg, prioritas, hello, dead, hitelesites: 'md5', kulcs: { 1: 'jelszó' } }
     */
    "ospf-interfesz"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const cs = c.csalad || 4;
      const p = r.portok.find((x) => x.nev === c.port);
      const pb = cs === 4 ? p.ospf : p.ospf6;
      const a = ospfAllapot(r, cs);
      const I = a.ifek.find((x) => x.port === c.port);
      const hibak = [];
      if (c.halozatTipus && halozatTipus(p, cs) !== c.halozatTipus) hibak.push(`a hálózattípus most ${halozatTipus(p, cs)} (${c.halozatTipus} kellene)`);
      if (c.koltseg !== void 0 && koltseg(r, p, cs) !== c.koltseg) hibak.push(`a költség most ${koltseg(r, p, cs)} (${c.koltseg} kellene)`);
      if (c.prioritas !== void 0 && pb.prioritas !== c.prioritas) hibak.push(`a prioritás most ${pb.prioritas} (${c.prioritas} kellene)`);
      const idok = idokozok(p, cs);
      if (c.hello !== void 0 && idok.hello !== c.hello) hibak.push(`a Hello-idő most ${idok.hello} mp (${c.hello} kellene)`);
      if (c.dead !== void 0 && idok.dead !== c.dead) hibak.push(`a Dead-idő most ${idok.dead} mp (${c.dead} kellene)`);
      if (c.hitelesites && pb.hitelesites !== c.hitelesites) hibak.push(c.hitelesites === "md5" ? "nincs bekapcsolva az MD5-hitelesítés" : `a hitelesítés most: ${pb.hitelesites || "nincs"}`);
      for (const [k, v] of Object.entries(c.kulcs || {})) {
        if (pb.kulcsok[k] === void 0) hibak.push(`nincs ${k}-es MD5-kulcs`);
        else if (pb.kulcsok[k] !== v) hibak.push(`a(z) ${k}-es kulcs jelszava nem egyezik`);
      }
      if (c.allapot) {
        if (!I) hibak.push("az interfészen nem fut az OSPF (vagy le van kapcsolva)");
        else if (I.allapot !== c.allapot) hibak.push(`az interfész szerepe most ${I.allapot === "P2P" ? "pont-pont" : I.allapot} (${c.allapot} kellene)`);
      }
      if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} ${rovid7(c.port)}: ${hibak.join("; ")}.` };
      const reszek = [halozatTipus(p, cs), `költség ${koltseg(r, p, cs)}`];
      if (I && I.tipus === "BROADCAST") reszek.push(`szerep ${I.allapot}`);
      if (pb.hitelesites === "md5") reszek.push("MD5");
      return { ok: true, megjegyzes: `${c.eszkoz} ${rovid7(c.port)}: ${reszek.join(", ")}.` };
    },
    /**
     * EIGRP-folyamat egy routeren: { eszkoz, csalad?: 4|6, as?, routerId?, interfeszek?, nemInterfeszek?,
     * passziv?, autoSummary?, leallitva? }. A router ID a ténylegesen használt (nem csak a beírt) érték.
     */
    eigrp(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const cs = c.csalad || 4;
      const e = eigrpBeall(r, cs);
      const nev = cs === 4 ? "EIGRP" : "EIGRP IPv6";
      if (!e) {
        if (c.nemInterfeszek && !c.interfeszek && !c.routerId) return { ok: true, megjegyzes: `${c.eszkoz}-en nem fut ${nev} – ahogy kell.` };
        return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${nev} (nincs „${cs === 4 ? "router eigrp" : "ipv6 router eigrp"}”).` };
      }
      const a = eigrpAllapot(r, cs);
      const hibak = [];
      if (c.as !== void 0 && e.as !== c.as) hibak.push(`az AS-szám most ${e.as} (${c.as} kellene)`);
      if (c.leallitva !== void 0 && !!e.leallitva !== c.leallitva) {
        hibak.push(c.leallitva ? "a folyamat fut, pedig le kellene állítani" : "a folyamat le van állítva (shutdown) – kell rá a „no shutdown”");
      }
      if (c.routerId) {
        if (!a.fut) hibak.push("a folyamat nem fut");
        else if (a.rid !== c.routerId) hibak.push(`a router ID most ${a.rid} (${c.routerId} kellene)`);
      }
      for (const n of c.interfeszek || []) {
        const p = r.portok.find((x) => x.nev === n);
        if (!eigrpPorton(r, p, cs)) hibak.push(`${rovid7(n)}: nincs az ${nev}-ben`);
      }
      for (const n of c.nemInterfeszek || []) {
        const p = r.portok.find((x) => x.nev === n);
        if (eigrpPorton(r, p, cs)) hibak.push(`${rovid7(n)}: fut rajta az ${nev}, pedig nem kellene`);
      }
      for (const n of c.passziv || []) if (!passzivE2(r, r.portok.find((p) => p.nev === n), cs)) hibak.push(`${rovid7(n)} nem passzív`);
      if (c.autoSummary !== void 0 && !!e.autoSummary !== c.autoSummary) {
        hibak.push(c.autoSummary ? "az automatikus összevonás ki van kapcsolva" : "az automatikus összevonás (auto-summary) még be van kapcsolva");
      }
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      const be = r.portok.filter((p) => eigrpPorton(r, p, cs)).map((p) => rovid7(p.nev));
      return { ok: true, megjegyzes: `${nev} AS ${e.as}, router ID ${a.rid || "–"}, interfészek: ${be.join(", ") || "–"}.` };
    },
    /** Egy EIGRP-szomszédság: { eszkoz, cim (a szomszéd címe), port?, csalad? } */
    "eigrp-szomszed"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const cs = c.csalad || 4;
      const nev = cs === 4 ? "EIGRP" : "EIGRP IPv6";
      if (!eigrpAllapot(r, cs).fut) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut ${nev}.` };
      const lista7 = eigrpSzomszedok(r, cs);
      const cim2 = cs === 4 ? c.cim : ipv6Szoveg(ipv6Elemez(c.cim));
      const n = lista7.find((x) => x.cim === cim2 && (!c.port || x.port === c.port));
      if (!n) {
        const vannak = lista7.map((x) => `${x.cim} (${rovid7(x.port)})`).join(", ") || "senki";
        return { ok: false, megjegyzes: `${c.eszkoz} nem látja szomszédként ${cim2}-t. Most ezeket látja: ${vannak}.` };
      }
      return { ok: true, megjegyzes: `${c.eszkoz} – ${n.cim} (${rovid7(n.port)}): szomszédság él.` };
    },
    /**
     * Topológiabejegyzés: { eszkoz, halozat: '172.16.1.0/24', csalad?, fd?, successor? (a következő
     * ugrás címe), fs?: true|false (van-e feasible successor), allapot?: 'P'|'A' }
     */
    "eigrp-topologia"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const cs = c.csalad || 4;
      if (!eigrpAllapot(r, cs).fut) return { ok: false, megjegyzes: `${c.eszkoz}-en nem fut EIGRP.` };
      const t = eigrpBejegyzes(r, cs, c.halozat);
      if (!t) return { ok: false, megjegyzes: `${c.eszkoz} topológiatáblájában nincs ${c.halozat}.` };
      const succ = t.forrasok.filter((x) => x.successor);
      const fsek = t.forrasok.filter((x) => x.fs);
      const hibak = [];
      if (c.allapot && t.allapot !== c.allapot) hibak.push(`az állapota most ${t.allapot === "A" ? "Active" : "Passive"}`);
      if (c.fd !== void 0 && t.fd !== c.fd) hibak.push(`az FD most ${t.fd} (${c.fd} kellene)`);
      if (c.successor && !succ.some((x) => x.cim === c.successor)) {
        hibak.push(`a successor most ${succ.map((x) => x.cim).join(", ") || "nincs"} (${c.successor} kellene)`);
      }
      if (c.fs !== void 0 && fsek.length > 0 !== c.fs) {
        hibak.push(c.fs ? "nincs feasible successora, pedig kellene lennie (AD < FD)" : `van feasible successora (${fsek.map((x) => x.cim).join(", ")}), pedig nem szabadna lennie`);
      }
      if (hibak.length) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.halozat}: ${hibak.join("; ")}.` };
      return {
        ok: true,
        megjegyzes: `${c.eszkoz} – ${c.halozat}: FD ${t.fd}, successor ${succ.map((x) => x.cim).join(", ") || "–"}, feasible successor: ${fsek.length ? fsek.map((x) => `${x.cim} (AD ${x.ad})`).join(", ") : "nincs"}.`
      };
    },
    /** IPv6-továbbítás be van-e kapcsolva. */
    "ipv6-routing"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      return r.ipv6Routing ? { ok: true, megjegyzes: "Az IPv6-továbbítás be van kapcsolva." } : { ok: false, megjegyzes: `${c.eszkoz} nem továbbít IPv6-csomagokat (gyárilag ki van kapcsolva).` };
    },
    /**
     * Útvonal a routing táblában: { eszkoz, halozat: '172.16.3.0/24', kod?: 'R', port?: 'Serial0/1/0', nincs?: true }.
     * „nincs: true” – ellenpróba: ez az útvonal NE legyen a táblában.
     */
    utvonal(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const e = bejegyzes2(r, c.halozat);
      const jo = e && !e.lehetLe;
      if (c.nincs) {
        if (jo) return { ok: false, megjegyzes: `${c.eszkoz} táblájában ott van: ${e.kod} ${c.halozat} – pedig nem kellene.` };
        return { ok: true, megjegyzes: `${c.eszkoz} táblájában nincs ${c.halozat} – ahogy kell.` };
      }
      if (!jo) return { ok: false, megjegyzes: `${c.eszkoz} táblájában nincs ${c.halozat}${e && e.lehetLe ? " (csak „possibly down” állapotban)" : ""}.` };
      if (c.kod && e.kod !== c.kod) return { ok: false, megjegyzes: `${c.halozat} megvan, de ${e.kod} kódú (${c.kod} kellene).` };
      const utak = e.utak.map((u) => u.port || (u.kovetkezo !== null && u.kovetkezo !== void 0 ? kovSzoveg(u.kovetkezo) : "")).filter(Boolean);
      if (c.port && !e.utak.some((u) => u.port === c.port)) {
        return { ok: false, megjegyzes: `${c.halozat} most erre megy: ${utak.map(rovid7).join(", ")} (${rovid7(c.port)} felé kellene).` };
      }
      if (c.kovetkezo && !e.utak.some((u) => u.kovetkezo !== null && u.kovetkezo !== void 0 && kovSzoveg(u.kovetkezo) === c.kovetkezo)) {
        return { ok: false, megjegyzes: `${c.halozat} most erre megy: ${utak.map(rovid7).join(", ") || "–"} (a(z) ${c.kovetkezo} felé kellene).` };
      }
      return { ok: true, megjegyzes: `${e.kod} ${c.halozat} [${e.ad}/${e.metrika}]${utak.length ? " – " + utak.map(rovid7).join(", ") : ""}` };
    },
    /**
     * BGP-folyamat: { eszkoz, as, routerId, halozatok: ['X/n'] (amit ténylegesen hirdet), nincsHalozat: ['X/n']
     * (ami NE legyen beállítva) }. Gyártófüggetlen: Ciscón a router bgp, RouterOS-ben az instance és a
     * kapcsolatok címlistái.
     */
    bgp(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const cfg = bgpKonfig(r);
      if (!cfg) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs BGP beállítva.` };
      const a = bgpAllapot(r);
      const hibak = [];
      if (c.as !== void 0 && cfg.as !== c.as) hibak.push(cfg.as ? `a saját AS most ${cfg.as} (${c.as} kellene)` : `nincs megadva a saját AS (${c.as} kellene)`);
      if (c.routerId && a.rid !== c.routerId) hibak.push(`a router ID most ${a.rid || "nincs"} (${c.routerId} kellene)`);
      const beallitott = new Set(cfg.szomszedok.flatMap((n) => n.halozatok.map((x) => `${ipSzoveg(x.halozat)}/${x.hossz}`)));
      if (!cfg.ros && r.bgp) for (const n of r.bgp.halozatok) beallitott.add(`${n.cim}/${n.hossz}`);
      for (const h of c.halozatok || []) {
        if (a.sajatok.includes(h)) continue;
        hibak.push(beallitott.has(h) ? `a(z) ${h} be van állítva, de nincs pontosan így a routing táblában` : `nem hirdeti a(z) ${h} hálózatot`);
      }
      for (const h of c.nincsHalozat || []) if (beallitott.has(h)) hibak.push(`a hibás ${h} még mindig be van állítva`);
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `AS ${cfg.as}, router ID ${a.rid}, hirdetett saját hálózat: ${a.sajatok.join(", ") || "–"}.` };
    },
    /** Egy BGP-szomszédság: { eszkoz, cim, as?, allapot: 'Established' } */
    "bgp-szomszed"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      if (!bgpKonfig(r)) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs BGP beállítva.` };
      const n = bgpSzomszedok(r).find((x) => x.cim === c.cim);
      if (!n) return { ok: false, megjegyzes: `${c.eszkoz}-en nincs beállítva a(z) ${c.cim} szomszéd.` };
      if (c.as !== void 0 && n.remoteAs !== null && n.remoteAs !== c.as) return { ok: false, megjegyzes: `${c.eszkoz}: a(z) ${c.cim} szomszéd AS-e most ${n.remoteAs} (${c.as} kellene).` };
      const allapot3 = c.allapot || "Established";
      const most11 = n.leallitva ? "lekapcsolva (shutdown / disabled)" : n.allapot;
      if (n.leallitva || n.allapot !== allapot3) return { ok: false, megjegyzes: `${c.eszkoz} – ${c.cim}: most ${most11} (${allapot3} kellene).` };
      return { ok: true, megjegyzes: `${c.eszkoz} – ${c.cim} (AS ${n.tanultAs || n.remoteAs}): ${n.allapot}, ${n.elotag} hálózatot kapott.` };
    },
    /** A legjobb BGP-út egy hálózathoz: { eszkoz, halozat: 'X/n', asPath: '65002' | '65003 65002', kovetkezo?, localPref? } */
    "bgp-ut"(f, c) {
      var _a;
      const r = f.eszkoz(c.eszkoz);
      const b = bgpBejegyzes(r, c.halozat);
      const legjobb2 = b && b.utak.find((u) => u.legjobb);
      if (!legjobb2) return { ok: false, megjegyzes: `${c.eszkoz} BGP-táblájában nincs (érvényes) út ide: ${c.halozat}.` };
      const ut = legjobb2.asPath.join(" ");
      if (c.asPath !== void 0 && ut !== String(c.asPath)) {
        return { ok: false, megjegyzes: `${c.halozat}: a legjobb út AS_PATH-ja most „${ut || "saját"}” („${c.asPath}” kellene).` };
      }
      if (c.kovetkezo && legjobb2.kovetkezo !== c.kovetkezo) return { ok: false, megjegyzes: `${c.halozat}: a legjobb út most ${legjobb2.kovetkezo} felé megy (${c.kovetkezo} kellene).` };
      const lp = legjobb2.localPref === void 0 ? 100 : legjobb2.localPref;
      if (c.localPref !== void 0 && lp !== c.localPref) return { ok: false, megjegyzes: `${c.halozat}: a legjobb út LOCAL_PREF-je most ${lp} (${c.localPref} kellene).` };
      if (c.med !== void 0 && legjobb2.med !== c.med) return { ok: false, megjegyzes: `${c.halozat}: a legjobb út MED-je most ${(_a = legjobb2.med) != null ? _a : "nincs"} (${c.med} kellene).` };
      return { ok: true, megjegyzes: `${c.halozat}: legjobb út ${legjobb2.kovetkezo}, AS_PATH ${ut || "(saját)"}; összesen ${b.utak.length} út ismert.` };
    },
    /** A router NEM hirdeti ezt a hálózatot ennek a szomszédnak: { eszkoz, cim, halozat: 'X/n' } */
    "bgp-nem-hirdet"(f, c) {
      const r = f.eszkoz(c.eszkoz);
      const n = bgpKonfig(r) && bgpSzomszedok(r).find((x) => x.cim === c.cim);
      if (!n || n.allapot !== "Established") return { ok: false, megjegyzes: `${c.eszkoz} – ${c.cim}: nincs élő BGP-szomszédság.` };
      if (bgpHirdetett(r, n.kulcs).some((x) => x.kulcs === c.halozat)) return { ok: false, megjegyzes: `${c.eszkoz} még hirdeti ezt a(z) ${c.cim} szomszédnak: ${c.halozat}.` };
      return { ok: true, megjegyzes: `${c.eszkoz} nem hirdeti ${c.cim} felé: ${c.halozat}.` };
    },
    "pc-ip"(f, c) {
      const pc = f.eszkoz(c.eszkoz);
      if (!pc.ip) return { ok: false, megjegyzes: `${c.eszkoz}-nek még nincs IP-címe (kattints a gépre).` };
      const hibak = [];
      if (pc.ip !== c.ip) hibak.push(`IP-cím most: ${pc.ip} (${c.ip} kellene)`);
      if (pc.maszk !== c.maszk) hibak.push(`maszk most: ${pc.maszk || "nincs"} (${c.maszk} kellene)`);
      if (c.atjaro && pc.atjaro !== c.atjaro) hibak.push(`alapértelmezett átjáró most: ${pc.atjaro || "nincs"} (${c.atjaro} kellene)`);
      if (hibak.length) return { ok: false, megjegyzes: hibak.join("; ") + "." };
      return { ok: true, megjegyzes: `${pc.ip} / ${pc.maszk}` };
    }
  };
  function tervezettIp(f, nev) {
    const sor2 = (f.feladat.cimterv || []).find((s) => s.eszkoz === nev);
    return sor2 ? sor2.ip : f.eszkoz(nev).ip;
  }
  var PING_SZOVEG = {
    valasz: "Megjött a válasz.",
    idotullepes: "Nem jött válasz (Request timed out).",
    elerhetetlen: "Nem jött ARP-válasz: a cél nem érhető el ebben a szórási tartományban (Destination host unreachable).",
    hiba: "A ping el sem indult: nincs IP-cím, vagy a cél másik hálózatban van, és nincs alapértelmezett átjáró.",
    "halozat-elerhetetlen": "Egy router visszaszólt: nincs útvonala a célhálózat felé, vagy egy ACL / tűzfalszabály tiltja (Destination net unreachable).",
    "ttl-lejart": "Lejárt a TTL útközben (hurok?).",
    "ido-lejart": "Lejárt a TTL útközben (hurok?)."
  };
  function egyProbaPing(f, honnan, ip, cb) {
    const e = f.eszkoz(honnan);
    if (e.tipus === "router") {
      routerPing(f.halozat, e, ip, (v) => cb(v.fajta === "elerhetetlen" ? { ...v, fajta: "halozat-elerhetetlen" } : v));
    } else {
      egyPing(f.halozat, e, ip, cb);
    }
  }
  var PROBA_CELOK = {
    /** TCP-kapcsolódás és névfeloldás (ellenorzo-tuzfal.js). */
    ...TUZFAL_PROBA_CELOK,
    /**
     * ping { honnan, cel (a címterv szerinti gép) vagy ip, vart: true|false, db: hány pingnek kell sikerülnie }
     * Ha routerek is vannak, előtte „bemelegítő” pingek mennek (nem számítanak): az első csomagok
     * gyakran elvesznek, amíg a routerek ARP-pal megkeresik a következő ugrást.
     */
    ping(f, c, kesz) {
      const ip = c.ip || tervezettIp(f, c.cel);
      const db = c.db || 1;
      const vart = c.vart !== false;
      const eredmenyek = [];
      let bemelegites = f.halozat.eszkozok.some((x) => x.tipus === "router" || x.l3 || x.tipus === "switch" && x.mtUtak) ? 3 : 0;
      let elment = bemelegites === 0;
      const kovetkezo = () => {
        egyProbaPing(f, c.honnan, ip, (e) => {
          if (bemelegites > 0) {
            if (e.fajta === "valasz") elment = true;
            bemelegites = e.fajta === "idotullepes" ? bemelegites - 1 : 0;
            return f.halozat.ora.utemez(1, kovetkezo);
          }
          eredmenyek.push(e);
          const kell = elment || e.fajta === "valasz" ? db : 1;
          if (eredmenyek.length < kell) return f.halozat.ora.utemez(1, kovetkezo);
          const sikeres = eredmenyek.filter((x) => x.fajta === "valasz").length;
          const ok = vart ? sikeres === db && eredmenyek.length === db : sikeres === 0;
          const rossz = eredmenyek.find((x) => x.fajta === "valasz" !== vart) || eredmenyek[0];
          let megjegyzes = `${c.honnan} → ${ip}: `;
          if (eredmenyek.length > 1) megjegyzes += `${eredmenyek.length} pingből ${sikeres} sikerült. `;
          megjegyzes += PING_SZOVEG[rossz.fajta] || rossz.fajta;
          if (rossz.kitol && rossz.fajta !== "valasz") megjegyzes += ` (${rossz.kitol})`;
          if (!vart && sikeres) megjegyzes += " Pedig ennek nem szabadna sikerülnie!";
          if (vart && eredmenyek.length > 1 && sikeres > 0 && sikeres < eredmenyek.length) megjegyzes += " Hol megy, hol nem – nézd meg, nincs-e két út ugyanoda.";
          kesz({ ok, megjegyzes });
        });
      };
      kovetkezo();
    },
    szoras(f, c, kesz) {
      szorasProba(f.halozat, f.eszkoz(c.honnan), (kik) => {
        const nevek = c.elerje.concat(c.neErje);
        const elerte = nevek.filter((n) => kik.includes(f.eszkoz(n)));
        const hianyzik = (c.elerje || []).filter((n) => !elerte.includes(n));
        const tilos = (c.neErje || []).filter((n) => elerte.includes(n));
        const reszek = [`Eljutott ide: ${elerte.length ? elerte.join(", ") : "senkihez"}.`];
        if (hianyzik.length) reszek.push(`Nem jutott el ide, pedig kellene: ${hianyzik.join(", ")}.`);
        if (tilos.length) reszek.push(`Ide nem szabadna eljutnia (más VLAN): ${tilos.join(", ")}.`);
        kesz({ ok: hianyzik.length === 0 && tilos.length === 0, megjegyzes: reszek.join(" ") });
      });
    }
  };
  function allapotCel(f, c) {
    const fn = ALLAPOT_CELOK[c.tipus];
    return fn ? fn(f, c) : null;
  }
  function probaE(cel) {
    return !!PROBA_CELOK[cel.tipus];
  }
  function ellenoriz(f, { indul = () => {
  }, lepes = () => {
  }, kesz = () => {
  }, szunet = 0 } = {}) {
    const celok = f.feladat.celok;
    const eredmenyek = new Array(celok.length).fill(null);
    const probak = [];
    celok.forEach((c, i) => {
      if (ALLAPOT_CELOK[c.tipus]) {
        eredmenyek[i] = ALLAPOT_CELOK[c.tipus](f, c);
        lepes(i, eredmenyek[i]);
      } else if (PROBA_CELOK[c.tipus]) {
        probak.push(i);
      } else {
        throw new Error(`Ismeretlen céltípus: ${c.tipus}`);
      }
    });
    const kovetkezo = (k) => {
      if (k >= probak.length) return kesz(eredmenyek);
      const i = probak[k];
      indul(i);
      PROBA_CELOK[celok[i].tipus](f, celok[i], (e) => {
        eredmenyek[i] = e;
        lepes(i, e);
        f.halozat.ora.utemez(szunet, () => kovetkezo(k + 1));
      });
    };
    kovetkezo(0);
    return eredmenyek;
  }

  // src/feladat/vezetett.js
  var MOD_SZINT = { felhasznalo: 0, priv: 1, konfig: 2 };
  function modSzint(mod) {
    return mod in MOD_SZINT ? MOD_SZINT[mod] : 3;
  }
  var ATMENETI = ["kivalasztva", "mod", "parancs", "safe-mode", "kapcsolat"];
  function atmeneti(lepes) {
    const k = Array.isArray(lepes.kesz) ? lepes.kesz : [lepes.kesz];
    return k.every((c) => ATMENETI.includes(c.tipus));
  }
  function parancsIllik(sor2, szavak) {
    let t = String(sor2 || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (t[0] === "do" && szavak[0] !== "do") t = t.slice(1);
    if (t.length < szavak.length) return false;
    return szavak.every((sz, i) => sz.toLowerCase().startsWith(t[i]) || t[i] === sz.toLowerCase());
  }
  var Vezeto = class {
    /**
     * @param {Object[]} lepesek – a feladat „bemutato” mezője (már a változat értékeivel)
     * @param {Object} k – a környezet:
     *   f: a betöltött feladat; valasztott(): a kiválasztott eszköz neve;
     *   munkamenet(nev): az eszköz parancssori munkamenete; utolsoParancs(nev): az utolsó beírt sor;
     *   ellenorzesKesz(): igaz, ha az utolsó Ellenőrzés hibátlan volt;
     *   foglalt(nev) (nem kötelező): az eszköz terminálja éppen ír (pl. fut a ping)
     */
    constructor(lepesek, k) {
      this.lepesek = lepesek;
      this.k = k;
      this.index = 0;
    }
    /** Az aktuális lépés (vagy null, ha a bemutató végére értünk). */
    aktualis() {
      return this.index < this.lepesek.length ? this.lepesek[this.index] : null;
    }
    vege() {
      return this.index >= this.lepesek.length;
    }
    /** Egy feltétel teljesül-e. */
    feltetel(c) {
      const k = this.k;
      switch (c.tipus) {
        case "kivalasztva":
          return k.valasztott() === c.eszkoz;
        case "mod": {
          const mm = k.munkamenet(c.eszkoz);
          if (!mm || mm.mod === void 0) return false;
          if (modSzint(mm.mod) < modSzint(c.mod)) return false;
          if (c.port) return modSzint(mm.mod) === 3 && (mm.kontextus.portok || []).includes(c.port);
          return true;
        }
        case "parancs":
          return parancsIllik(k.utolsoParancs(c.eszkoz), c.szavak) && !(k.foglalt && k.foglalt(c.eszkoz));
        case "ellenorzes":
          return !!k.ellenorzesKesz();
        case "safe-mode": {
          const mm = k.munkamenet(c.eszkoz);
          return !!mm && !!mm.safeMode === (c.be !== false);
        }
        case "kapcsolat": {
          const mm = k.munkamenet(c.eszkoz);
          if (!mm || mm.allapot !== c.allapot) return false;
          if (c.ujra && !mm.ujraBelepesek) return false;
          return !c.ip || mm.kapcsolat && mm.kapcsolat.ip === c.ip;
        }
        default: {
          const e = allapotCel(k.f, c);
          return !!(e && e.ok);
        }
      }
    }
    /** A lépés teljesült-e (több feltételnél mindegyiknek teljesülnie kell). */
    kesz(lepes) {
      const k = Array.isArray(lepes.kesz) ? lepes.kesz : [lepes.kesz];
      return k.every((c) => this.feltetel(c));
    }
    /**
     * Továbblépés, amíg a lépések teljesülnek. Visszaadja, hogy változott-e az aktuális lépés.
     * @returns {boolean}
     */
    frissit() {
      const regi = this.index;
      for (; ; ) {
        const l = this.aktualis();
        if (!l) break;
        if (this.kesz(l)) {
          this.index++;
          continue;
        }
        if (atmeneti(l)) {
          let j = this.index + 1;
          while (j < this.lepesek.length && atmeneti(this.lepesek[j])) j++;
          if (j < this.lepesek.length && this.kesz(this.lepesek[j])) {
            this.index = j + 1;
            continue;
          }
        }
        break;
      }
      return this.index !== regi;
    }
    /** A lépés kihagyása (a tanuló „Tovább” gombja). */
    kihagy() {
      if (!this.vege()) this.index++;
    }
    /** Vissza az előző lépéshez. */
    vissza() {
      if (this.index > 0) this.index--;
    }
  };

  // src/cli/pc-munkamenet.js
  var PROMPT = "C:\\>";
  var PcMunkamenet = class {
    /**
     * @param {{eszkoz: Object, halozat: import('../mag/halozat.js').Halozat}} p
     */
    constructor({ eszkoz, halozat }) {
      this.eszkoz = eszkoz;
      this.halozat = halozat;
      this.lista = [];
      this.figyelok = [];
      this.sugoBillentyu = false;
      this.vanCtrlZ = false;
      this.vanTab = false;
    }
    figyel(fn) {
      this.figyelok.push(fn);
    }
    prompt() {
      return PROMPT;
    }
    tortenet() {
      return this.lista;
    }
    sugo(sor2) {
      return { kimenet: [], sor: sor2 };
    }
    kiegeszit() {
      return null;
    }
    ctrlZ() {
      return { kimenet: [] };
    }
    /**
     * @param {string} sor
     * @returns {{kimenet: Array<string|{varj:number}|{folyamat: Function}|{torles: true}>, lapozhato: boolean}}
     */
    bevitel(sor2) {
      const kimenet = [];
      const s = sor2.trim();
      if (s === "") return { kimenet, lapozhato: false };
      if (this.lista[this.lista.length - 1] !== s) this.lista.push(s);
      while (this.lista.length > TORTENET_MERET * 2) this.lista.shift();
      const szavak = s.split(/\s+/);
      const parancs = szavak[0].toLowerCase();
      const arg = szavak.slice(1);
      if (parancs === "ping") kimenet.push(...this.ping(arg));
      else if (parancs === "tracert") kimenet.push(...this.tracert(arg));
      else if (parancs === "ipconfig") kimenet.push(...this.ipconfig(arg));
      else if (parancs === "arp") kimenet.push(...this.arp(arg));
      else if (parancs === "telnet") kimenet.push(...this.telnet(arg));
      else if (parancs === "nslookup") kimenet.push(...this.nslookup(arg));
      else if (parancs === "hostname") kimenet.push(this.eszkoz.hostname, "");
      else if (parancs === "cls") kimenet.push({ torles: true });
      else if (parancs === "help" || parancs === "?" || parancs === "/?") kimenet.push(...sugoSzoveg());
      else {
        kimenet.push(
          `'${szavak[0]}' is not recognized as an internal or external command,`,
          "operable program or batch file.",
          "",
          "[Szimulátor] A gépen használható parancsok: ping, tracert, telnet, nslookup, ipconfig, arp -a, hostname, cls, help",
          ""
        );
      }
      for (const fn of this.figyelok) fn();
      return { kimenet, lapozhato: false };
    }
    /** @private */
    ping(arg) {
      let db = 4;
      let cel = null;
      for (let i = 0; i < arg.length; i++) {
        const a = arg[i].toLowerCase();
        if (a === "-n" || a === "/n") {
          const n = Number(arg[++i]);
          if (!Number.isInteger(n) || n < 1 || n > 100) {
            return ["Bad value for option -n, valid range is from 1 to 100.", ""];
          }
          db = n;
        } else if (a.startsWith("-") || a.startsWith("/")) {
          return [`Bad option ${arg[i]}.`, "", ...pingHasznalat()];
        } else {
          cel = arg[i];
        }
      }
      if (cel === null) return pingHasznalat();
      if (!ervenyesIp(cel) && !ipv6Normal(cel)) {
        return [`Ping request could not find host ${cel}. Please check the name and try again.`, ""];
      }
      const v6 = !ervenyesIp(cel);
      if (v6) cel = ipv6Normal(cel).toLowerCase();
      return ["", `Pinging ${cel} with 32 bytes of data:`, { folyamat: (kiir, kesz) => this.pingFolyamat(cel, db, kiir, kesz) }];
    }
    /** @private – a ping válaszai egyenként, ahogy megérkeznek */
    pingFolyamat(cel, db, kiir, kesz) {
      const h = this.halozat;
      const pc = this.eszkoz;
      const v6 = cel.includes(":");
      let elkuldve = 0;
      let fogadva = 0;
      const idok = [];
      const fajtak = [];
      const ido2 = (ms) => ms ? `=${ms}ms` : "<1ms";
      const egy = () => {
        if (elkuldve >= db) return vege();
        elkuldve++;
        egyPing(h, pc, cel, (e) => {
          fajtak.push(e);
          let szunet = 1e3;
          if (e.fajta === "valasz") {
            kiir(v6 ? `Reply from ${cel}: time${ido2(e.keses)}` : `Reply from ${cel}: bytes=32 time${ido2(e.keses)} TTL=${e.ttl}`);
            fogadva++;
            idok.push(e.keses || 0);
          } else if (e.fajta === "idotullepes") {
            kiir("Request timed out.");
            szunet = 0;
          } else if (e.fajta === "elerhetetlen") {
            kiir(`Reply from ${v6 ? (pc.ipv6 || pcLinkLocal(pc)).toLowerCase() : pc.ip}: Destination host unreachable.`);
            fogadva++;
            szunet = 0;
          } else if (e.fajta === "halozat-elerhetetlen") {
            kiir(`Reply from ${v6 ? e.kitol.toLowerCase() : e.kitol}: Destination ${e.kod === 1 || e.kod === 10 ? "host" : "net"} unreachable.`);
            fogadva++;
          } else if (e.fajta === "ttl-lejart") {
            kiir(`Reply from ${v6 ? e.kitol.toLowerCase() : e.kitol}: TTL expired in transit.`);
            fogadva++;
          } else {
            kiir("PING: transmit failed. General failure. ");
            szunet = 500;
          }
          if (elkuldve >= db) return vege();
          h.ora.utemez(szunet, egy);
        });
      };
      const vege = () => {
        const elveszett = elkuldve - fogadva;
        kiir("");
        kiir(`Ping statistics for ${cel}:`);
        kiir(`    Packets: Sent = ${elkuldve}, Received = ${fogadva}, Lost = ${elveszett} (${Math.round(elveszett / elkuldve * 100)}% loss),`);
        if (idok.length > 0) {
          const atl = Math.round(idok.reduce((a, b) => a + b, 0) / idok.length);
          kiir("Approximate round trip times in milli-seconds:");
          kiir(`    Minimum = ${Math.min(...idok)}ms, Maximum = ${Math.max(...idok)}ms, Average = ${atl}ms`);
        }
        kiir("");
        for (const m of this.magyarazat(cel, fajtak)) kiir(m);
        kesz();
      };
      egy();
    }
    /** @private – rövid magyarázat a sikertelen pinghez (a szimulátor saját megjegyzése) */
    magyarazat(cel, eredmenyek) {
      const pc = this.eszkoz;
      const fajtak = new Set(eredmenyek.map((e) => e.fajta));
      const v6 = cel.includes(":");
      const m = [];
      if (fajtak.has("hiba")) {
        if (v6 && !vanIpv6(pc)) m.push("[Szimulátor] Ennek a gépnek még nincs IPv6-címe (kattints a beállításokra fent).");
        else if (!v6 && !vanIp(pc)) m.push("[Szimulátor] Ennek a gépnek még nincs IP-címe vagy maszkja (kattints a beállításokra fent).");
        else if (!pc.portok[0].fent) m.push("[Szimulátor] Nincs link: a gép kábele egy lekapcsolt portra csatlakozik.");
        else if (!kovetkezoUgras(pc, v6 ? ipv6Normal(cel) : cel)) {
          m.push("[Szimulátor] A cél másik hálózatban van, és nincs alapértelmezett átjáró, ezért a csomag el sem indul.");
        }
      }
      if (fajtak.has("elerhetetlen")) {
        m.push(v6 ? "[Szimulátor] A „Destination host unreachable” a saját gépedtől jön: senki nem válaszolt a szomszédkérdésre (ND)." : "[Szimulátor] A „Destination host unreachable” a saját gépedtől jön: senki nem válaszolt az ARP-kérdésre, hogy kié ez a cím. A gép ezt is „Received”-nek számolja.");
      }
      const tiltva = eredmenyek.find((e) => e.fajta === "halozat-elerhetetlen" && e.kod);
      if (tiltva) {
        m.push(`[Szimulátor] A válasz a(z) ${tiltva.kitol} routertől jött, ICMP ${3}/${tiltva.kod} kóddal (${tiltva.kod === 13 ? "administratively prohibited" : "tiltás"}): egy ACL vagy tűzfalszabály tiltja ezt a forgalmat – nem útvonalhiba.`);
      }
      const nincsUt = eredmenyek.find((e) => e.fajta === "halozat-elerhetetlen" && !e.kod);
      if (nincsUt) {
        const h = this.halozat;
        const rt = h && h.eszkozok.find((e) => e.tipus === "router" && e.portok.some((p) => p.ip === nincsUt.kitol));
        const parancs = rt && rt.gyarto === "mikrotik" ? "/ip route print" : "show ip route";
        m.push(`[Szimulátor] A „Destination net unreachable” a(z) ${nincsUt.kitol} routertől jött: nincs útvonala a célhálózat felé (nézd meg a routing tábláját: ${parancs}).`);
      }
      const elso = eredmenyek.findIndex((e) => e.fajta !== "idotullepes");
      const elsoElveszett = elso > 0 && eredmenyek.slice(elso).every((e) => e.fajta === "valasz");
      if (fajtak.has("idotullepes") && !fajtak.has("valasz") && this.halozat && this.halozat.eszkozok.some((x) => x.tipus === "router" && tuzfalasE(x))) {
        m.push("[Szimulátor] Nem jött válasz: ha útközben tűzfal van (ZBF, MikroTik drop), az a tiltott csomagot csendben eldobja – a rajzon látszik, hol akadt el.");
      }
      if (elsoElveszett) {
        m.push(`[Szimulátor] ${elso === 1 ? "Az első csomag elveszett" : "Az első csomagok elvesztek"}, a többi átment: útközben egy router még nem ismerte a következő ugrás MAC-címét. Ilyenkor ${v6 ? "szomszédkérdést (ND)" : "ARP-kérdést"} küld, az éppen továbbítandó csomagot pedig eldobja.`);
      }
      if (m.length) m.push("");
      return m;
    }
    /** @private – tracert: ugrásonként 3 próba egyre nagyobb TTL-lel */
    tracert(arg) {
      const cel0 = arg.find((a) => !a.startsWith("-") && !a.startsWith("/"));
      if (!cel0) return ["", "Usage: tracert target_name", "", "[Szimulátor] Példa: tracert 172.16.3.10", ""];
      if (!ervenyesIp(cel0) && !ipv6Normal(cel0)) return [`Unable to resolve target system name ${cel0}.`, ""];
      const v6 = !ervenyesIp(cel0);
      const cel = v6 ? ipv6Normal(cel0).toLowerCase() : cel0;
      return ["", `Tracing route to ${cel} over a maximum of 30 hops`, "", {
        folyamat: (kiir, kesz) => this.tracertFolyamat(cel, kiir, kesz)
      }];
    }
    /** @private */
    tracertFolyamat(cel, kiir, kesz) {
      const h = this.halozat;
      const pc = this.eszkoz;
      const v6 = cel.includes(":");
      let ttl = 1;
      let ures = 0;
      const oszlop = (e) => {
        if (e.fajta === "idotullepes" || e.fajta === "hiba" || e.fajta === "elerhetetlen") return "    *    ";
        return (e.keses ? `${e.keses} ms` : "<1 ms").padStart(9);
      };
      const ugras = () => {
        const valaszok = [];
        const egy = () => {
          egyPing(h, pc, cel, (e) => {
            valaszok.push(e);
            if (valaszok.length < 3 && e.fajta !== "hiba") return h.ora.utemez(1, egy);
            return sorKesz();
          }, { ttl });
        };
        const sorKesz = () => {
          const sor2 = String(ttl).padStart(3);
          if (valaszok[0].fajta === "hiba") {
            kiir("Unable to contact IP driver. General failure.");
            kiir("");
            return kesz();
          }
          const ki = valaszok.find((e) => e.kitol);
          const halozat = valaszok.find((e) => e.fajta === "halozat-elerhetetlen");
          if (halozat) {
            kiir(`${sor2}  ${v6 ? halozat.kitol.toLowerCase() : halozat.kitol}  reports: Destination net unreachable.`);
            kiir("");
            kiir("Trace complete.");
            kiir("");
            return kesz();
          }
          const cimek = valaszok.map(oszlop).join("");
          if (!ki) {
            kiir(`${sor2}${cimek}  Request timed out.`);
            ures++;
          } else {
            kiir(`${sor2}${cimek}  ${v6 ? ki.kitol.toLowerCase() : ki.kitol}`);
            ures = 0;
          }
          if (valaszok.some((e) => e.fajta === "valasz") || ttl >= 30) {
            kiir("");
            kiir("Trace complete.");
            kiir("");
            return kesz();
          }
          if (ures >= 5) {
            kiir("");
            kiir("[Szimulátor] Több ugrás óta nem jön válasz – a valódi gép 30 ugrásig próbálkozna (megszakítás: Ctrl+C).");
            kiir("");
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
      if (!cel) return ["", "[Szimulátor] Használat: telnet <IP-cím> [port] – pl. telnet 192.168.30.10 80 (alapból a 23-as port)", ""];
      if (!ervenyesIp(cel)) return [`Connecting To ${cel}...Could not open connection to the host, on port ${arg[1] || 23}: Connect failed`, ""];
      const port3 = arg[1] === void 0 ? 23 : Number(arg[1]);
      if (!Number.isInteger(port3) || port3 < 1 || port3 > 65535) return ["", `[Szimulátor] Érvénytelen port: ${arg[1]} (1–65535 lehet).`, ""];
      return [{ folyamat: (kiir, kesz) => this.telnetFolyamat(cel, port3, kiir, kesz) }];
    }
    /** @private */
    telnetFolyamat(cel, port3, kiir, kesz) {
      kiir(`Connecting To ${cel}...`);
      tcpKapcsolodik(this.halozat, this.eszkoz, cel, port3, (e) => {
        if (e.fajta === "kapcsolodott") {
          kiir(`[Szimulátor] A kapcsolat létrejött: a(z) ${cel} a ${port3}-es TCP-porton válaszolt (SYN → SYN-ACK → ACK).`);
          kiir(`[Szimulátor] A valódi gépen most a szolgáltatás felülete jönne; itt a kapcsolat ${Math.round(TCP_NYITVA / 1e3)} másodpercig nyitva marad (közben látszik a tűzfalak állapottáblájában), aztán a gép bontja (FIN).`);
          kiir("");
          return kesz();
        }
        kiir(`Could not open connection to the host, on port ${port3}: Connect failed`);
        kiir("");
        const m = this.kapcsolatMagyarazat(e, cel, `${port3}-es TCP-porton`);
        if (m) {
          kiir(m);
          kiir("");
        }
        kesz();
      });
    }
    /** @private – a sikertelen TCP/DNS-próba oka (a szimulátor saját megjegyzése) */
    kapcsolatMagyarazat(e, cel, mit) {
      const tuzfal = (ip) => {
        const h = this.halozat;
        const r = h && h.eszkozok.find((x) => x.tipus === "router" && x.portok.some((p) => p.ip === ip));
        return r ? r.hostname : ip;
      };
      if (e.fajta === "elutasitva") {
        const rt = this.halozat && this.halozat.eszkozok.find((x) => x.tipus === "router" && x.portok.some((p) => p.ip === cel));
        if (rt && e.kitol === cel) {
          return `[Szimulátor] RST jött vissza: a(z) ${rt.hostname} router nem enged be erre a ${mit} – a távoli elérése korlátozva van (${rt.gyarto === "mikrotik" ? "/ip service … address=, vagy a szolgáltatás le van tiltva" : "line vty: access-class vagy transport input"}), vagy nem figyel ezen a porton.`;
        }
        return e.kitol === cel ? `[Szimulátor] RST jött vissza: a(z) ${cel} gépen a ${mit} nem fut szolgáltatás (a port zárva), vagy a gép elutasította a kapcsolatot.` : `[Szimulátor] RST jött vissza ${tuzfal(e.kitol)} felől: egy tűzfalszabály „tcp-reset”-tel tiltja ezt a kapcsolatot.`;
      }
      if (e.fajta === "elerhetetlen") {
        if (e.kod === 13 || e.kod === 9 || e.kod === 10) {
          return `[Szimulátor] ICMP „administratively prohibited” (3/${e.kod}) jött ${tuzfal(e.kitol)} felől: egy ACL vagy tűzfalszabály tiltja ezt a forgalmat.`;
        }
        if (e.kod === 3) return `[Szimulátor] ICMP „port unreachable” jött ${e.kitol === cel ? "a céltól" : tuzfal(e.kitol) + " felől"}: a ${mit} senki nem figyel.`;
        return `[Szimulátor] ICMP „destination unreachable” (3/${e.kod || 0}) jött ${tuzfal(e.kitol)} felől: nincs útvonal a cél felé – vagy egy tűzfal reject-szabálya válaszol így.`;
      }
      if (e.fajta === "idotullepes") {
        return "[Szimulátor] Nem jött válasz: útközben valami csendben eldobta a csomagot (egy tűzfal „drop” szabálya, a ZBF), vagy a válasz nem talál vissza.";
      }
      if (e.fajta === "arp") return "[Szimulátor] Nem jött ARP-válasz: a cél (vagy az átjáró) nem érhető el ebben a szórási tartományban.";
      return "[Szimulátor] A próba el sem indult: nincs IP-cím, nincs link, vagy a cél másik hálózatban van, és nincs alapértelmezett átjáró.";
    }
    /** @private – nslookup <név> [szerver]: DNS-kérdés (A rekord) */
    nslookup(arg) {
      const pc = this.eszkoz;
      const nev = arg[0];
      if (!nev || nev.startsWith("-")) {
        return ["", "[Szimulátor] Használat: nslookup <név> [DNS-szerver címe] – pl. nslookup web.ceg.lan 192.168.30.11", ""];
      }
      const szerver = arg[1] || pc.dns;
      if (!szerver) return ["*** Default servers are not available", "", "[Szimulátor] Add meg a DNS-szerver címét is: nslookup <név> <szerver>", ""];
      if (!ervenyesIp(szerver)) return [`*** Can't find address for server ${szerver}: Non-existent domain`, ""];
      return [{ folyamat: (kiir, kesz) => this.nslookupFolyamat(nev, szerver, kiir, kesz) }];
    }
    /** @private – két próbálkozás, mint a valódi nslookup (2-2 másodperc várakozással) */
    nslookupFolyamat(nev, szerver, kiir, kesz) {
      const h = this.halozat;
      const fej = () => {
        kiir("Server:  UnKnown");
        kiir(`Address:  ${szerver}`);
        kiir("");
      };
      let proba2 = 0;
      let fejKiirva = false;
      const egy = () => {
        dnsKerdez(h, this.eszkoz, szerver, nev, (e) => {
          if (e.fajta === "valasz" || e.fajta === "nincs") {
            if (!fejKiirva) fej();
            if (e.fajta === "valasz") {
              kiir(`Name:    ${nev}`);
              kiir(`Address:  ${e.cim}`);
            } else {
              kiir(`*** UnKnown can't find ${nev}: Non-existent domain`);
            }
            kiir("");
            return kesz();
          }
          if (e.fajta === "idotullepes") {
            kiir("DNS request timed out.");
            kiir("    timeout was 2 seconds.");
            if (!fejKiirva) {
              fej();
              fejKiirva = true;
            }
            proba2++;
            if (proba2 < 2) return h.ora.utemez(1, egy);
            kiir("*** Request to UnKnown timed-out");
            kiir("");
            kiir(this.kapcsolatMagyarazat(e, szerver, "53-as UDP-porton"));
            kiir("");
            return kesz();
          }
          if (!fejKiirva) fej();
          kiir("*** UnKnown can't find " + nev + ": No response from server");
          kiir("");
          kiir(this.kapcsolatMagyarazat(e, szerver, "53-as UDP-porton"));
          kiir("");
          return kesz();
        });
      };
      egy();
    }
    /** @private */
    ipconfig(arg) {
      const pc = this.eszkoz;
      const minden = arg.some((a) => a.toLowerCase() === "/all");
      if (arg.length && !minden) return ["", `Error: unrecognized or incomplete command line.`, "", "[Szimulátor] Használat: ipconfig vagy ipconfig /all", ""];
      const s = [""];
      if (minden) s.push(`   Host Name . . . . . . . . . . . . : ${pc.hostname}`, "");
      s.push("Ethernet adapter FastEthernet0:", "");
      if (!pc.portok[0].fent) {
        s.push("   Media State . . . . . . . . . . . : Media disconnected");
      }
      s.push("   Connection-specific DNS Suffix  . :");
      if (minden) s.push(`   Physical Address. . . . . . . . . : ${macKotojeles(pc.mac)}`);
      const v6 = vanIpv6(pc) || !!pc.ipv6Atjaro;
      if (v6 && pc.ipv6) s.push(`   IPv6 Address. . . . . . . . . . . : ${pc.ipv6.toLowerCase()}`);
      if (v6) s.push(`   Link-local IPv6 Address . . . . . : ${pcLinkLocal(pc).toLowerCase()}`);
      s.push(`   IPv4 Address. . . . . . . . . . . : ${pc.ip || "0.0.0.0"}`);
      s.push(`   Subnet Mask . . . . . . . . . . . : ${pc.maszk || "0.0.0.0"}`);
      if (v6 && pc.ipv6Atjaro) {
        s.push(`   Default Gateway . . . . . . . . . : ${pc.ipv6Atjaro.toLowerCase()}`);
        if (pc.atjaro) s.push(`                                       ${pc.atjaro}`);
      } else {
        s.push(`   Default Gateway . . . . . . . . . : ${pc.atjaro}`.trimEnd());
      }
      s.push("");
      return s;
    }
    /** @private */
    arp(arg) {
      const pc = this.eszkoz;
      const kapcsolo = (arg[0] || "").toLowerCase();
      if (kapcsolo === "-a" || kapcsolo === "-g") {
        const sorok2 = Object.entries(pc.arpTabla);
        if (sorok2.length === 0) return ["No ARP Entries Found.", ""];
        const s = ["", `Interface: ${pc.ip || "0.0.0.0"} --- 0x2`, "  Internet Address      Physical Address      Type"];
        for (const [ip, b] of sorok2) s.push(`  ${ip.padEnd(22)}${macKotojeles(b.mac).toLowerCase().padEnd(22)}dynamic`);
        s.push("");
        return s;
      }
      if (kapcsolo === "-d") {
        pc.arpTabla = {};
        return [""];
      }
      return ["", "[Szimulátor] Használat: arp -a (az ARP-gyorstár kiírása), arp -d (törlése)", ""];
    }
  };
  function tuzfalasE(r) {
    if (r.gyarto === "mikrotik") return (r.mtSzurok || []).some((s) => !s.letiltva);
    return r.portok.some((p) => p.aclBe || p.aclKi || p.zona);
  }
  function pingHasznalat() {
    return [
      "",
      "Usage: ping [-n count] target_name",
      "",
      "[Szimulátor] Példa: ping 192.168.10.13 (a -n után megadható, hány csomagot küldjön; alapból 4)",
      ""
    ];
  }
  function sugoSzoveg() {
    return [
      "",
      "[Szimulátor] A gépen használható parancsok:",
      "[Szimulátor]   ping <IP-cím>      – elér-e egy másik gépet (ping -n 2 … = csak 2 csomag; IPv6-címmel is)",
      "[Szimulátor]   tracert <IP-cím>   – merre, mely routereken át jut el a csomag a célig",
      "[Szimulátor]   ipconfig           – a gép IP-beállításai (ipconfig /all: MAC-címmel együtt)",
      "[Szimulátor]   telnet <cím> <port> – TCP-kapcsolódás egy szolgáltatáshoz (pl. telnet 192.168.30.10 80 = webszerver)",
      "[Szimulátor]   nslookup <név> <szerver> – névfeloldás egy DNS-szervertől (UDP 53)",
      "[Szimulátor]   arp -a             – az ARP-gyorstár: melyik IP-címhez melyik MAC tartozik",
      "[Szimulátor]   arp -d             – az ARP-gyorstár törlése",
      "[Szimulátor]   hostname           – a gép neve",
      "[Szimulátor]   cls                – a képernyő törlése",
      ""
    ];
  }

  // src/nezet/pc-ablak.js
  function elem3(tag, osztaly2, szoveg) {
    const e = document.createElement(tag);
    if (osztaly2) e.className = osztaly2;
    if (szoveg !== void 0) e.textContent = szoveg;
    return e;
  }
  function maszkAlak(szoveg) {
    const m = /^\/?(\d{1,2})$/.exec(szoveg.trim());
    if (!m || Number(m[1]) < 1 || Number(m[1]) > 32) return szoveg.trim();
    const n = Number(m[1]);
    return ipSzoveg(n === 32 ? 4294967295 : ~((1 << 32 - n) - 1) >>> 0);
  }
  var PcAblak = class {
    /**
     * @param {HTMLElement} szulo
     * @param {{eszkoz: Object, halozat: Object, valtozott?: () => void, parancsUtan?: (sor: string) => void,
     *          ipv6?: boolean, atjaroKell?: boolean}} p
     *   ipv6: legyenek-e IPv6-mezők; atjaroKell: a feladatban kell-e átjáró (a mező mintaszövegéhez)
     */
    constructor(szulo, { eszkoz, halozat, valtozott: valtozott9 = () => {
    }, parancsUtan, ipv6 = false, atjaroKell = false }) {
      this.pc = eszkoz;
      this.valtozott = valtozott9;
      this.doboz = elem3("section", "hsz-pc-ablak");
      this.doboz.setAttribute("aria-label", `${eszkoz.hostname} – IP-beállítások és parancssor`);
      const urlap = elem3("form", "hsz-pc-urlap");
      this.urlap = urlap;
      urlap.noValidate = true;
      const cim2 = elem3("h3", "hsz-pc-urlap__cim", "IP-beállítások");
      urlap.append(cim2);
      this.mezok = {
        ip: this.mezo(urlap, "IP-cím", "pl. 192.168.10.11"),
        maszk: this.mezo(urlap, "Alhálózati maszk", "pl. 255.255.255.0"),
        atjaro: this.mezo(urlap, "Alapértelmezett átjáró", atjaroKell ? "a router címe" : "most nem kell")
      };
      if (ipv6) {
        this.mezok.ipv6 = this.mezo(urlap, "IPv6-cím / előtag", "pl. 2001:DB8:1::10/64");
        this.mezok.ipv6Atjaro = this.mezo(urlap, "IPv6-átjáró", "pl. FE80::1");
        this.mezok.ipv6.inputMode = "text";
        this.mezok.ipv6Atjaro.inputMode = "text";
      }
      const sor2 = elem3("div", "hsz-pc-urlap__gombsor");
      const mentes2 = elem3("button", "hsz-gomb", "Mentés");
      mentes2.type = "submit";
      this.uzenet = elem3("span", "hsz-pc-urlap__uzenet");
      this.uzenet.setAttribute("role", "status");
      sor2.append(mentes2, this.uzenet);
      urlap.append(sor2);
      urlap.addEventListener("submit", (e) => {
        e.preventDefault();
        this.ment();
      });
      this.terminalHely = elem3("div", "hsz-pc-ablak__terminal");
      this.doboz.append(urlap, this.terminalHely);
      szulo.append(this.doboz);
      this.munkamenet = new PcMunkamenet({ eszkoz, halozat });
      this.terminal = new Terminal(this.terminalHely, this.munkamenet, { parancsUtan });
      this.terminal.cim(`${eszkoz.hostname} – parancssor`);
      this.betolt();
    }
    /** @private */
    mezo(urlap, felirat, pelda) {
      const l = elem3("label", "hsz-pc-urlap__mezo");
      const t = elem3("span", "", felirat);
      const i = elem3("input");
      Object.assign(i, { type: "text", inputMode: "decimal", autocomplete: "off", spellcheck: false, placeholder: pelda });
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
        this.mezok.ipv6.value = this.pc.ipv6 ? `${this.pc.ipv6}/${this.pc.ipv6Hossz || 64}` : "";
        this.mezok.ipv6Atjaro.value = this.pc.ipv6Atjaro || "";
      }
    }
    /** @private */
    jelez(szoveg, hiba, mezo) {
      this.uzenet.textContent = szoveg;
      this.uzenet.classList.toggle("hsz-pc-urlap__uzenet--hiba", !!hiba);
      for (const m of Object.values(this.mezok)) m.removeAttribute("aria-invalid");
      if (mezo) {
        mezo.setAttribute("aria-invalid", "true");
        mezo.focus();
      }
    }
    /** @private – ellenőrzés és mentés */
    ment() {
      const ip = this.mezok.ip.value.trim();
      const maszk = maszkAlak(this.mezok.maszk.value);
      const atjaro = this.mezok.atjaro.value.trim();
      this.mezok.maszk.value = maszk;
      const v6 = {};
      if (this.mezok.ipv6) {
        const szoveg = this.mezok.ipv6.value.trim();
        const gw = this.mezok.ipv6Atjaro.value.trim();
        if (szoveg === "") {
          v6.ipv6 = "";
        } else {
          const [cim2, hossz = "64"] = szoveg.split("/");
          const c = ipv6Elemez(cim2);
          const h = Number(hossz);
          if (!c || !/^\d{1,3}$/.test(hossz) || h < 1 || h > 128) return this.jelez("Érvénytelen IPv6-cím (pl. 2001:DB8:1::10/64).", true, this.mezok.ipv6);
          if (linkLocalE(c) || csoportcimE(c)) return this.jelez("Ide globális IPv6-cím kell (a link-local címet a gép magától kapja).", true, this.mezok.ipv6);
          v6.ipv6 = ipv6Normal(cim2);
          v6.ipv6Hossz = h;
        }
        if (gw !== "" && !ipv6Elemez(gw)) return this.jelez("Érvénytelen IPv6-átjáró (pl. FE80::1).", true, this.mezok.ipv6Atjaro);
        v6.ipv6Atjaro = gw === "" ? "" : ipv6Normal(gw);
      }
      if (ip === "" && maszk === "" && atjaro === "") {
        ipBeallit(this.pc, { ip: "", maszk: "", atjaro: "", ...v6 });
        this.jelez(v6.ipv6 ? "Mentve (IPv4-cím nélkül)." : "A beállítás törölve.");
        return this.valtozott();
      }
      if (!ervenyesIp(ip)) return this.jelez("Érvénytelen IP-cím (négy 0–255 közötti szám, ponttal elválasztva).", true, this.mezok.ip);
      if (maszk === "") return this.jelez("Add meg az alhálózati maszkot is.", true, this.mezok.maszk);
      const hiba = gepcimHiba(ip, maszk);
      if (hiba) return this.jelez(hiba, true, /maszk/.test(hiba) ? this.mezok.maszk : this.mezok.ip);
      if (atjaro !== "" && !ervenyesIp(atjaro)) return this.jelez("Érvénytelen átjárócím.", true, this.mezok.atjaro);
      ipBeallit(this.pc, { ip, maszk, atjaro, ...v6 });
      if (atjaro !== "" && !egyHalozat(ip, atjaro, maszk)) {
        this.jelez("Mentve – de figyelem: az átjáró nincs a gép hálózatában, így nem használható.");
      } else {
        this.jelez("Mentve.");
      }
      this.valtozott();
    }
    /** Megjelenítés / elrejtés. */
    mutat(lathato) {
      this.doboz.hidden = !lathato;
      if (lathato) this.betolt();
    }
  };

  // src/nezet/panel.js
  function elem4(tag, osztaly2, szoveg) {
    const e = document.createElement(tag);
    if (osztaly2) e.className = osztaly2;
    if (szoveg !== void 0) e.textContent = szoveg;
    return e;
  }
  function szovegbe2(cel, szoveg) {
    String(szoveg).split("`").forEach((resz, i) => {
      if (resz === "") return;
      cel.append(i % 2 === 1 ? elem4("code", "hsz-kod", resz) : document.createTextNode(resz));
    });
    return cel;
  }
  function lepesAlak(l) {
    if (typeof l === "string") return { cel: l, parancsok: "", tippek: [] };
    return { cel: l.cel || "", parancsok: l.parancsok || "", tippek: l.tippek || [] };
  }
  function idoSzoveg(ms) {
    const mp = Math.floor(ms / 1e3);
    const k = (n) => String(n).padStart(2, "0");
    const ora = Math.floor(mp / 3600);
    return ora ? `${ora}:${k(Math.floor(mp % 3600 / 60))}:${k(mp % 60)}` : `${k(Math.floor(mp / 60))}:${k(mp % 60)}`;
  }
  var MODOK3 = {
    oktato: { nev: "Oktató", leiras: "Lépésről lépésre, a parancsokkal és magyarázattal." },
    gyakorlo: { nev: "Gyakorló", leiras: "Csak a cél látszik; ha elakadsz, kérj tippet." },
    vizsga: { nev: "Vizsga", leiras: "Önellenőrzés: nincs parancs, nincs tipp; az idő mérődik, a végén Beadás." }
  };
  var PROBA_SZUNET = 500;
  var FeladatPanel = class {
    /**
     * @param {HTMLElement} szulo
     * @param {import('../feladat/betolto.js').BetoltottFeladat} f
     * @param {{mod?: 'oktato'|'gyakorlo'|'vizsga', most?: () => number, valtozatLink?: () => string,
     *          bemutato?: () => void, ellenorzesUtan?: () => void}} [beallitasok]
     */
    constructor(szulo, f, beallitasok = {}) {
      this.f = f;
      this.mod = MODOK3[beallitasok.mod] ? beallitasok.mod : "oktato";
      this.most = beallitasok.most || (() => typeof performance !== "undefined" ? performance.now() : Date.now());
      this.vizsga = this.mod === "vizsga";
      this.beallitasok = beallitasok;
      this.feloldva = !this.vizsga;
      this.tippekSzama = 0;
      this.beadasok = 0;
      this.kezdes = this.most();
      this.vegeIdo = null;
      const fd = f.feladat;
      this.doboz = elem4("section", `hsz-panel hsz-panel--${this.mod}`);
      this.doboz.setAttribute("aria-label", "Feladat");
      const fej = elem4("div", "hsz-panel__fej");
      fej.append(elem4("h2", "hsz-panel__cim", fd.cim));
      if (fd.szint) fej.append(elem4("span", "hsz-panel__szint", fd.szint));
      fej.append(elem4("span", `hsz-panel__mod hsz-panel__mod--${this.mod}`, `${MODOK3[this.mod].nev} mód`));
      this.doboz.append(fej);
      this.doboz.append(elem4("p", "hsz-panel__modleiras", MODOK3[this.mod].leiras));
      if (fd.mag !== null && fd.mag !== void 0) this.doboz.append(valtozatSor(fd.mag, beallitasok.valtozatLink));
      if (this.vizsga) {
        this.ora = elem4("p", "hsz-panel__ora");
        this.ora.setAttribute("aria-live", "off");
        this.doboz.append(this.ora);
        this.oraFrissit();
        this.oraIdozito = setInterval(() => this.oraFrissit(), 1e3);
      }
      for (const bek of fd.leiras || []) this.doboz.append(szovegbe2(elem4("p", "hsz-panel__szoveg"), bek));
      this.lepesSorok = [];
      if (fd.lepesek && fd.lepesek.length) {
        this.doboz.append(elem4("h3", "hsz-panel__alcim", this.vizsga ? "Követelmények" : "Teendők"));
        const ol = elem4("ol", "hsz-panel__lepesek");
        for (const nyers of fd.lepesek) ol.append(this.lepesSor(lepesAlak(nyers)));
        this.doboz.append(ol);
      }
      if (fd.cimterv && fd.cimterv.length) this.doboz.append(...cimtervTabla(fd.cimterv));
      this.lista = elem4("ul", "hsz-celok");
      this.lista.hidden = true;
      this.doboz.append(this.lista);
      if (fd.magyarazat && fd.magyarazat.length) {
        this.magyarazat = magyarazatElem(fd.magyarazat);
        this.doboz.append(this.magyarazat);
        if (this.vizsga) {
          this.magyarazatZar = elem4(
            "p",
            "hsz-panel__zarva",
            "A magyarázat a vizsga végén nyílik meg (ha minden cél teljesült, vagy ha feladod)."
          );
          this.magyarazat.hidden = true;
          this.doboz.append(this.magyarazatZar);
        }
      }
      const lab = elem4("div", "hsz-panel__lab");
      this.osszegzes = elem4("p", "hsz-panel__osszegzes");
      this.osszegzes.setAttribute("role", "status");
      const gombok = elem4("div", "hsz-panel__gombok");
      this.gomb = elem4("button", "hsz-gomb hsz-gomb--fo", this.vizsga ? "Beadás" : "Ellenőrzés");
      this.gomb.type = "button";
      this.gomb.addEventListener("click", () => this.ellenoriz());
      gombok.append(this.gomb);
      if (beallitasok.bemutato) {
        this.bemutatoGomb = elem4("button", "hsz-gomb hsz-gomb--masodlagos", "Bemutató (buborékok)");
        this.bemutatoGomb.type = "button";
        this.bemutatoGomb.title = "Lépésről lépésre végigvezet a feladaton";
        this.bemutatoGomb.addEventListener("click", beallitasok.bemutato);
        gombok.append(this.bemutatoGomb);
      }
      if (this.vizsga) {
        this.feladGomb = elem4("button", "hsz-gomb hsz-gomb--masodlagos", "Feladom – mutasd a megoldást");
        this.feladGomb.type = "button";
        this.feladGomb.addEventListener("click", () => {
          const ok = typeof window === "undefined" || !window.confirm || window.confirm("Biztosan feladod? Megjelennek a parancsok, a részletes okok és a magyarázat.");
          if (ok) this.felold("feladva");
        });
        gombok.append(this.feladGomb);
      }
      lab.append(this.osszegzes, gombok);
      this.doboz.append(lab);
      szulo.append(this.doboz);
    }
    /** @private – egy teendő sora a módnak megfelelően */
    lepesSor(l) {
      const li = elem4("li", "hsz-lepes");
      li.append(szovegbe2(elem4("span", "hsz-lepes__cel"), l.cel));
      const parancs = l.parancsok ? szovegbe2(elem4("span", "hsz-lepes__parancs"), l.parancsok) : null;
      if (parancs) {
        li.append(parancs);
        parancs.hidden = this.mod !== "oktato";
      }
      const sor2 = { li, parancs, tippHely: null };
      if (this.mod === "gyakorlo") {
        const tippek = [...l.tippek];
        if (l.parancsok) tippek.push(`Megoldás: ${l.parancsok}`);
        if (tippek.length) {
          const hely = elem4("span", "hsz-lepes__tippek");
          const gomb = elem4("button", "hsz-tippgomb", "Tipp");
          gomb.type = "button";
          let hanyadik = 0;
          gomb.addEventListener("click", () => {
            if (hanyadik >= tippek.length) return;
            hely.append(szovegbe2(elem4("span", "hsz-lepes__tipp"), tippek[hanyadik]));
            hanyadik++;
            this.tippekSzama++;
            if (hanyadik >= tippek.length) {
              gomb.disabled = true;
              gomb.textContent = "Nincs több tipp";
            } else {
              gomb.textContent = `Még egy tipp (${hanyadik}/${tippek.length})`;
            }
          });
          li.append(hely, gomb);
          sor2.tippHely = hely;
        }
      }
      this.lepesSorok.push(sor2);
      return li;
    }
    /** @private */
    eltelt() {
      return (this.vegeIdo !== null ? this.vegeIdo : this.most()) - this.kezdes;
    }
    /** @private */
    oraFrissit() {
      if (!this.ora) return;
      this.ora.textContent = `Eltelt idő: ${idoSzoveg(this.eltelt())}${this.beadasok ? ` · Beadások: ${this.beadasok}` : ""}`;
    }
    /**
     * Vizsgában a részletek megnyitása (siker vagy feladás után): parancsok, okok, magyarázat.
     * @param {'siker'|'feladva'} miert
     */
    felold(miert) {
      if (this.feloldva) return;
      this.feloldva = true;
      this.vegeIdo = this.most();
      clearInterval(this.oraIdozito);
      this.oraFrissit();
      for (const s of this.lepesSorok) if (s.parancs) s.parancs.hidden = false;
      if (this.magyarazat) {
        this.magyarazat.hidden = false;
        if (this.magyarazatZar) this.magyarazatZar.remove();
      }
      for (const m of this.lista.querySelectorAll(".hsz-cel__megj")) m.hidden = false;
      if (this.feladGomb) this.feladGomb.remove();
      if (miert === "feladva") {
        this.osszegzes.textContent = `Feladva ${idoSzoveg(this.eltelt())} után. Most már látszanak a parancsok, a részletes okok és a magyarázat – javítsd ki, és nyomd meg az Ellenőrzést.`;
        this.osszegzes.className = "hsz-panel__osszegzes";
        this.gomb.textContent = "Ellenőrzés";
        this.vizsgaVege = true;
      }
    }
    /** Az ellenőrzés (vizsgában: beadás) indítása. */
    ellenoriz() {
      if (this.fut) return;
      this.fut = true;
      const beadas = this.vizsga && !this.vizsgaVege;
      if (beadas) this.beadasok++;
      this.oraFrissit();
      this.gomb.disabled = true;
      this.gomb.textContent = beadas ? "Értékelés folyik…" : "Ellenőrzés folyik…";
      this.osszegzes.textContent = "A próbák futnak – figyeld a csomagokat a rajzon!";
      this.osszegzes.className = "hsz-panel__osszegzes";
      this.lista.textContent = "";
      this.lista.hidden = false;
      const sorok2 = this.f.feladat.celok.map((c) => {
        const li = elem4("li", "hsz-cel hsz-cel--var");
        const jel2 = elem4("span", "hsz-cel__jel", "·");
        jel2.setAttribute("aria-hidden", "true");
        const szoveg = elem4("span", "hsz-cel__szoveg");
        const cim2 = elem4("span", "hsz-cel__cim", c.szoveg);
        if (c.ellenproba) cim2.classList.add("hsz-cel__cim--ellenproba");
        const megj = elem4("span", "hsz-cel__megj");
        megj.hidden = !this.feloldva;
        const allapot3 = elem4("span", "hsz-rejtett", probaE(c) ? "vár" : "");
        szoveg.append(cim2, megj);
        li.append(jel2, allapot3, szoveg);
        this.lista.append(li);
        return { li, jel: jel2, megj, allapot: allapot3 };
      });
      ellenoriz(this.f, {
        szunet: PROBA_SZUNET,
        indul: (i) => {
          sorok2[i].li.className = "hsz-cel hsz-cel--fut";
          sorok2[i].jel.textContent = "…";
          sorok2[i].allapot.textContent = "fut";
          if (sorok2[i].li.scrollIntoView) sorok2[i].li.scrollIntoView({ block: "nearest", behavior: "smooth" });
        },
        lepes: (i, e) => {
          const s = sorok2[i];
          s.li.className = `hsz-cel ${e.ok ? "hsz-cel--ok" : "hsz-cel--hiba"}`;
          s.jel.textContent = e.ok ? "✔" : "✘";
          s.allapot.textContent = e.ok ? "teljesült" : "nem teljesült";
          s.megj.textContent = e.megjegyzes;
        },
        kesz: (eredmenyek) => this.kiertekel(eredmenyek, beadas)
      });
    }
    /** @private */
    kiertekel(eredmenyek, beadas) {
      const jo = eredmenyek.filter((e) => e.ok).length;
      const osszes = eredmenyek.length;
      const mind = jo === osszes;
      this.utolsoEredmeny = { jo, osszes, mind };
      this.fut = false;
      this.gomb.disabled = false;
      if (this.beallitasok.ellenorzesUtan) setTimeout(this.beallitasok.ellenorzesUtan, 0);
      if (beadas) {
        if (mind) {
          this.felold("siker");
          this.vizsgaVege = true;
          this.osszegzes.textContent = `Sikeres vizsga! Mind a ${osszes} cél teljesült, az ellenpróbák is. Idő: ${idoSzoveg(this.eltelt())}, ${this.beadasok}. beadásra. A magyarázat most már elolvasható.`;
          this.osszegzes.classList.add("hsz-panel__osszegzes--siker");
          this.gomb.textContent = "Ellenőrzés";
        } else {
          this.osszegzes.textContent = `${jo} / ${osszes} cél teljesült (${this.beadasok}. beadás). A ✘ jelűeket nézd át – a részletes okokat a vizsga végén látod. Javíts, és add be újra!`;
          this.gomb.textContent = "Beadás újra";
        }
        return;
      }
      if (mind) {
        const tipp = this.mod === "gyakorlo" ? this.tippekSzama ? ` (${this.tippekSzama} tipp segítségével)` : " – tipp nélkül!" : "";
        this.osszegzes.textContent = `Kész! Mind a ${osszes} cél teljesült, az ellenpróbák is${tipp}. Szép munka!`;
        this.osszegzes.classList.add("hsz-panel__osszegzes--siker");
      } else {
        this.osszegzes.textContent = `${jo} / ${osszes} cél teljesült. A ✘ jelűeknél olvasd el, mi a gond, javítsd, és ellenőrizz újra.`;
      }
      this.gomb.textContent = "Ellenőrzés újra";
    }
    /** A panel leállítása (az óra megáll). */
    leallit() {
      clearInterval(this.oraIdozito);
    }
  };
  function valtozatSor(mag, link) {
    const p = elem4("p", "hsz-panel__valtozat");
    p.append(document.createTextNode("Véletlen adatok – változat: "), elem4("b", "", `#${mag}`));
    if (!link) return p;
    const gomb = elem4("button", "hsz-tippgomb", "Link másolása");
    gomb.type = "button";
    gomb.title = "Ezzel a linkkel bárki pontosan ezt a változatot kapja (pl. a tanár az osztálynak)";
    const mezo = elem4("input", "hsz-panel__link");
    mezo.type = "text";
    mezo.readOnly = true;
    mezo.hidden = true;
    mezo.setAttribute("aria-label", "A változat linkje");
    const megmutat = () => {
      mezo.value = link();
      mezo.hidden = false;
      mezo.focus();
      mezo.select();
    };
    gomb.addEventListener("click", () => {
      const url = link();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
          gomb.textContent = "Kimásolva!";
          setTimeout(() => {
            gomb.textContent = "Link másolása";
          }, 2e3);
        }, megmutat);
      } else {
        megmutat();
      }
    });
    p.append(document.createTextNode(" "), gomb, mezo);
    return p;
  }
  function cimtervTabla(cimterv) {
    const cim2 = elem4("h3", "hsz-panel__alcim", "Címterv");
    const tabla = elem4("table", "hsz-panel__tabla");
    const vanInterfesz = cimterv.some((s) => s.interfesz);
    const OSZLOPOK = [
      ["eszkoz", vanInterfesz ? "Eszköz" : "Gép"],
      ["interfesz", "Interfész"],
      ["ip", vanInterfesz ? "IPv4-cím" : "IP-cím"],
      ["maszk", "Maszk"],
      ["ipv6", "IPv6-cím"],
      ["atjaro", "Átjáró"],
      ["vlan", "VLAN"],
      ["hova", "Port"]
    ].filter(([k]) => cimterv.some((s) => s[k] !== void 0 && s[k] !== ""));
    const fejsor = elem4("tr");
    for (const [, c] of OSZLOPOK) fejsor.append(elem4("th", "", c));
    const thead = elem4("thead");
    thead.append(fejsor);
    const tbody = elem4("tbody");
    let elozo = null;
    for (const s of cimterv) {
      const tr = elem4("tr");
      for (const [k] of OSZLOPOK) {
        const v = k === "eszkoz" && vanInterfesz && s.eszkoz === elozo ? "" : s[k];
        tr.append(elem4("td", "", v === void 0 ? "" : String(v)));
      }
      elozo = s.eszkoz;
      tbody.append(tr);
    }
    tabla.append(thead, tbody);
    const gorgeto = elem4("div", "hsz-panel__tablahely");
    gorgeto.append(tabla);
    return [cim2, gorgeto];
  }
  function magyarazatElem(magyarazat) {
    const d = elem4("details", "hsz-magyarazat");
    d.append(elem4("summary", "hsz-magyarazat__cim", "Magyarázat: mit, miért és miért így állítunk be?"));
    for (const resz of magyarazat) {
      d.append(szovegbe2(elem4("h4", "hsz-magyarazat__alcim"), resz.cim));
      for (const bek of resz.szoveg || []) {
        if (Array.isArray(bek)) {
          const ul = elem4("ul", "hsz-magyarazat__lista");
          for (const li of bek) ul.append(szovegbe2(elem4("li"), li));
          d.append(ul);
        } else {
          d.append(szovegbe2(elem4("p", "hsz-magyarazat__szoveg"), bek));
        }
      }
    }
    return d;
  }

  // src/modell/pc.js
  function ujPc({ nev, modell = "pc" }) {
    return {
      tipus: "pc",
      modell,
      hostname: nev,
      mac: macNevbol("pc:" + nev),
      ip: "",
      maszk: "",
      atjaro: "",
      arpTabla: {},
      ipv6: "",
      ipv6Hossz: 64,
      ipv6Atjaro: "",
      ndTabla: {},
      dns: "",
      szolgaltatasok: [],
      portok: [{ nev: "FastEthernet0", rovid: "Fa0", tipus: "FastEthernet", szam: "0", leallitva: false, fent: false }]
    };
  }

  // src/feladat/betolto.js
  function feladatLista() {
    const g = typeof window !== "undefined" ? window : globalThis;
    return g.HaloszimFeladatok || [];
  }
  function feladatKeres(azon) {
    const lista7 = feladatLista();
    if (!azon) return lista7[0] || null;
    return lista7.find((f) => f.azon === azon) || null;
  }
  function feladatGyartok(feladat) {
    return [feladat.gyarto || "cisco", ...Object.keys(feladat.gyartok || {})];
  }
  function gyartoValtozat(feladat, gyarto) {
    const { gyartok, ...alap } = feladat;
    if (!gyartok || !gyartok[gyarto]) return alap;
    return { ...alap, ...gyartok[gyarto], gyarto, azon: feladat.azon };
  }
  function feladatBetolt(feladat, beallitasok = {}) {
    const halozat = new Halozat(beallitasok);
    const nevek = /* @__PURE__ */ new Map();
    const elemek = [];
    for (const e of feladat.topologia.eszkozok) {
      let eszkoz;
      const gyarto = e.gyarto || feladat.gyarto || "cisco";
      if (e.tipus === "switch" && gyarto === "mikrotik") eszkoz = ujCrs326({ hostname: e.nev });
      else if (e.tipus === "switch" && e.modell === "3560") eszkoz = ujSwitch3560({ hostname: e.nev });
      else if (e.tipus === "switch") eszkoz = ujSwitch2960({ hostname: e.nev });
      else if (e.tipus === "pc") eszkoz = ujPc({ nev: e.nev, modell: e.modell === "szerver" ? "szerver" : "pc" });
      else if (e.tipus === "router" && gyarto === "mikrotik") eszkoz = ujMtRouter({ hostname: e.nev });
      else if (e.tipus === "router") eszkoz = ujRouter4331({ hostname: e.nev });
      else throw new Error(`Ismeretlen eszköztípus: ${e.tipus}`);
      halozat.hozzaad(eszkoz);
      nevek.set(e.nev, eszkoz);
      elemek.push({ nev: e.nev, eszkoz, x: e.x, y: e.y, tipus: e.tipus, felirat: e.felirat });
    }
    for (const [nev, beall3] of Object.entries(feladat.kiindulo || {})) {
      const eszkoz = nevek.get(nev);
      if (eszkoz.tipus === "pc") {
        ipBeallit(eszkoz, beall3);
        if (beall3.szolgaltatasok) eszkoz.szolgaltatasok = beall3.szolgaltatasok.map((sz) => ({ ...sz, rekordok: sz.rekordok ? { ...sz.rekordok } : void 0 }));
        continue;
      }
      if (eszkoz.tipus === "router" && eszkoz.gyarto === "mikrotik") {
        mtRouterBeallit(eszkoz, beall3);
        continue;
      }
      if (eszkoz.tipus === "router") {
        routerBeallit(eszkoz, beall3);
        continue;
      }
      if (eszkoz.gyarto === "mikrotik") {
        mtSwitchBeallit(eszkoz, beall3);
        continue;
      }
      if (beall3.hostname) eszkoz.hostname = beall3.hostname;
      if (beall3.mac) {
        eszkoz.mac = beall3.mac;
        for (const p of eszkoz.portok) p.mac = macTobb(beall3.mac, eszkoz.portok.indexOf(p) + 1);
      }
      if (beall3.stp) stpBeallit(eszkoz, beall3.stp);
      const v = beall3.vtp || {};
      if (v.mod) eszkoz.vtpMod = v.mod;
      if (v.tartomany) eszkoz.vtpTartomany = v.tartomany;
      if (v.jelszo) eszkoz.vtpJelszo = v.jelszo;
      if (v.verzio) eszkoz.vtpVerzio = v.verzio;
      if (v.revizio) eszkoz.vtpRevizio = v.revizio;
      for (const [szam, vnev] of Object.entries(beall3.vlanok || {})) {
        eszkoz.vlanok[szam] = { nev: vnev, gyari: false, tamogatott: true };
      }
      switchPortBeallit(eszkoz, beall3);
    }
    for (const [a, pa, b, pb, opciok] of feladat.topologia.kabelek || []) {
      halozat.kabel(nevek.get(a), pa, nevek.get(b), pb, opciok || {});
    }
    for (const [nev, beall3] of Object.entries(feladat.kiindulo || {})) {
      if (beall3.parancsok) parancsokFuttat(nevek.get(nev), beall3.parancsok, halozat.ora);
    }
    vtpIdozitoIndit(halozat);
    if (feladat.stp) stpIndit(halozat, { elokonvergal: feladat.stpElore === void 0 ? 6e4 : feladat.stpElore });
    ripIndit(halozat);
    ospfIndit(halozat);
    eigrpIndit(halozat);
    bgpIndit(halozat);
    for (const e of halozat.eszkozok) {
      if (e.tipus !== "router") continue;
      ripValtozott(e, { keres: true });
      ospfValtozott(e);
      eigrpValtozott(e);
      bgpValtozott(e);
    }
    return {
      feladat,
      halozat,
      elemek,
      eszkoz: (nev) => {
        const e = nevek.get(nev);
        if (!e) throw new Error(`Nincs ilyen eszköz a feladatban: ${nev}`);
        return e;
      }
    };
  }
  function routerBeallit(r, b) {
    if (b.hostname) r.hostname = b.hostname;
    for (const [pnev, pb] of Object.entries(b.portok || {})) {
      let p = routerPort(r, pnev);
      if (!p && /^Loopback\d+$/.test(pnev)) p = loopbackLetrehoz(r, Number(pnev.slice(8)));
      if (!p) throw new Error(`Nincs ilyen port: ${r.hostname} ${pnev}`);
      if (pb.ip) {
        p.ip = pb.ip;
        p.maszk = pb.maszk;
      }
      for (const c of pb.ipv6 || []) {
        const pr = ipv6PrefixElemez(c);
        if (!pr) throw new Error(`Hibás IPv6-cím: ${c}`);
        p.ipv6.push({ cim: ipv6Normal(c.split("/")[0]), hossz: pr.hossz });
      }
      if (pb.linkLocal) p.linkLocal = ipv6Normal(pb.linkLocal);
      if (pb.ospf) Object.assign(p.ospf, pb.ospf);
      if (pb.ospf6) Object.assign(p.ospf6, pb.ospf6);
      if (pb.savszel) p.savszel = pb.savszel;
      if (pb.orajel) p.orajel = pb.orajel;
      if (pb.keses) p.keses = pb.keses;
      if (pb.eigrp6) p.eigrp6 = pb.eigrp6;
      if (pb.mtu) p.mtu = pb.mtu;
      if (pb.mtu6) p.mtu6 = pb.mtu6;
      if (pb.leiras) p.leiras = pb.leiras;
      p.leallitva = pb.be === false;
      if (p.tipus === "Loopback") p.fent = !p.leallitva;
    }
    for (const s of b.statikus || []) r.statikus.push({ ...s });
    for (const s of b.statikus6 || []) r.statikus6.push({ prefix: s.prefix, kovetkezo: s.kovetkezo ? ipv6Normal(s.kovetkezo) : void 0, interfesz: s.interfesz });
    if (b.ipv6Routing) r.ipv6Routing = true;
    if (b.ospf) r.ospf = { ...ujOspf(b.ospf.folyamat || 1), ...b.ospf };
    if (b.ospf6) r.ospf6 = { ...ujOspf(b.ospf6.folyamat || 1), ...b.ospf6 };
    if (b.eigrp) r.eigrp = { ...ujEigrp(b.eigrp.as || 1, 4), ...b.eigrp };
    if (b.eigrp6) r.eigrp6 = { ...ujEigrp(b.eigrp6.as || 1, 6), ...b.eigrp6 };
    if (b.bgp) {
      r.bgp = {
        ...ujBgp(b.bgp.as),
        ...b.bgp,
        szomszedok: (b.bgp.szomszedok || []).map((n) => ({ leallitva: false, leiras: "", ...n })),
        halozatok: (b.bgp.halozatok || []).map((n) => ({ cim: ipSzoveg(halozatSzam(ipSzam(n.cim), n.hossz)), hossz: n.hossz }))
      };
    }
  }
  function switchPortBeallit(sw, b) {
    for (const [pnev, pb] of Object.entries(b.portok || {})) {
      const p = sw.portok.find((x) => x.nev === pnev);
      if (!p) throw new Error(`Nincs ilyen port: ${sw.hostname} ${pnev}`);
      if (pb.mod) p.mod = pb.mod;
      if (pb.accessVlan) p.accessVlan = pb.accessVlan;
      if (pb.encapsulation) p.encapsulation = pb.encapsulation;
      if (pb.be === false) p.leallitva = true;
      if (pb.routed) {
        p.routed = true;
        p.ip = pb.ip || "";
        p.maszk = pb.maszk || "";
      }
    }
    if (!sw.l3) return;
    if (b.ipRouting) sw.ipRouting = true;
    for (const [vlan, sb] of Object.entries(b.svik || {})) {
      const s = sviLetrehoz(sw, Number(vlan));
      s.ip = sb.ip || "";
      s.maszk = sb.maszk || "";
      s.leallitva = sb.be === false;
    }
    for (const r of b.statikus || []) sw.statikus.push({ ...r });
  }
  function mtSwitchBeallit(sw, b) {
    if (b.hostname) sw.hostname = b.hostname;
    if (b.mac) {
      sw.mac = b.mac;
      sw.portok.forEach((p, i) => {
        p.mac = macTobb(b.mac, i);
      });
      for (const h of sw.hidak) {
        h.mac = sw.portok[0].mac;
        if (h.adminMac) h.adminMac = sw.portok[0].mac;
      }
    }
    if (b.stp) stpBeallit(sw, b.stp);
    for (const h of sw.hidak) Object.assign(h, b.hid || {});
    for (const [n, v] of Object.entries(b.hidPortok || {})) {
      const hp = sw.hidPortok.find((x) => x.interfesz === n);
      if (!hp) throw new Error(`Nincs ilyen bridge-port: ${sw.hostname} ${n}`);
      Object.assign(hp, v);
    }
    for (const v of b.hidVlanok || []) {
      sw.hidVlanok.push({ hid: v.hid || "bridge", vlanok: v.vlanok, cimkezett: v.cimkezett || [], cimkezetlen: v.cimkezetlen || [], komment: v.komment || "", letiltva: false });
    }
    if (b.ipCimek) {
      sw.ipCimek = b.ipCimek.map((c) => {
        const { cim: cim2, hossz } = cimHossz(c.cim);
        return { cim: cim2, hossz, interfesz: c.interfesz, komment: c.komment || "", letiltva: false };
      });
    }
    for (const u of b.mtUtak || []) sw.mtUtak.push({ dst: u.dst, gateway: u.gateway, komment: u.komment || "", letiltva: false });
    mtUtSzinkron(sw);
    for (const n of b.letiltva || []) {
      const p = sw.portok.find((x) => x.nev === n);
      if (p) p.leallitva = true;
    }
  }
  function macTobb(mac, n) {
    const e = parseInt(mac.slice(-2), 16);
    return mac.slice(0, -2) + ((e + n) % 256).toString(16).padStart(2, "0");
  }
  function stpBeallit(sw, seed) {
    const { portok, mst, regio, mstiK, errdisable, ...egyeb } = seed;
    Object.assign(sw.stp, egyeb);
    for (const [n, c] of Object.entries(portok || {})) sw.stp.portok[n] = { ...sw.stp.portok[n] || {}, ...c };
    if (mst) sw.stp.mst = { ...sw.stp.mst, ...mst, peldanyok: { ...mst.peldanyok || {} } };
    if (regio) sw.stp.regio = { ...sw.stp.regio, ...regio };
    if (mstiK) sw.stp.mstiK = mstiK.map((m) => ({ hid: "bridge", prio: 32768, komment: "", ...m }));
    if (errdisable) sw.stp.errdisable = { ...sw.stp.errdisable, ...errdisable };
  }
  function cimHossz(szoveg) {
    const [c, h] = String(szoveg).split("/");
    return { cim: c, hossz: h === void 0 ? 32 : Number(h) };
  }
  function mtRouterBeallit(r, b) {
    if (b.hostname) r.hostname = b.hostname;
    for (const c of b.ipCimek || []) {
      const { cim: cim2, hossz } = cimHossz(c.cim);
      r.ipCimek.push({ cim: cim2, hossz, interfesz: c.interfesz, komment: c.komment || "", letiltva: false });
    }
    for (const c of b.cimListak || []) {
      const { cim: cim2, hossz } = cimHossz(c.cim);
      r.cimListak.push({ lista: c.lista, cim: ipSzoveg(halozatSzam(ipSzam(cim2), hossz)), hossz, komment: c.komment || "", letiltva: false, ido: 0 });
    }
    for (const p of b.bgpPeldanyok || []) r.bgpPeldanyok.push({ nev: p.nev, as: p.as, routerId: p.routerId || "", komment: "", letiltva: false });
    for (const k of b.bgpKapcsolatok || []) {
      r.bgpKapcsolatok.push({
        nev: k.nev,
        peldany: k.peldany,
        as: k.as || null,
        remoteCim: k.remoteCim,
        remoteAs: k.remoteAs || null,
        szerep: k.szerep || "ebgp",
        halozatLista: k.halozatLista || "",
        komment: k.komment || "",
        letiltva: false,
        helyiCim: k.helyiCim || "",
        nexthopChoice: k.nexthopChoice || "default",
        beSzuro: k.beSzuro || "",
        kiSzuro: k.kiSzuro || ""
      });
    }
    for (const n of b.letiltva || []) {
      const p = routerPort(r, n);
      if (p) p.leallitva = true;
    }
    for (const u of b.mtUtak || []) r.mtUtak.push({ dst: u.dst, gateway: u.gateway, komment: u.komment || "", letiltva: false });
    mtUtSzinkron(r);
    mtCimSzinkron(r);
  }
  function parancsokFuttat(eszkoz, sorok2, ora) {
    const mm = munkamenetKeszit(eszkoz, ora);
    const elotte = eszkoz.gyarto === "mikrotik" ? [] : ["enable", "configure terminal"];
    for (const sor2 of [...elotte, ...sorok2]) {
      const r = mm.bevitel(sor2);
      const hiba = r.kimenet.find((k) => typeof k === "string" && /^(%|bad command|expected|syntax error|invalid value|input does not|failure)/.test(k.trim()));
      if (hiba) throw new Error(`Hibás kiinduló parancs (${eszkoz.hostname}): „${sor2}” → ${hiba}`);
    }
  }

  // src/feladat/veletlen.js
  function generator(mag) {
    let a = Number(mag) >>> 0 || 1;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function ujMag() {
    return 1 + Math.floor(Math.random() * 99999);
  }
  function ervenyesMag(m) {
    return /^\d{1,9}$/.test(String(m)) && Number(m) > 0;
  }
  function ertekek(valtozok = {}, mag = null) {
    const e = {};
    const r = mag === null ? null : generator(mag);
    for (const [nev, sz] of Object.entries(valtozok)) {
      if (!r) {
        e[nev] = sz.alap;
        continue;
      }
      const tilos = (sz.kulonbozik || []).map((n) => e[n]);
      let ertek;
      for (let proba2 = 0; proba2 < 200; proba2++) {
        ertek = sorsol(sz, r);
        if (!tilos.includes(ertek)) break;
      }
      if (tilos.includes(ertek)) throw new Error(`Nem sikerült különböző értéket sorsolni: ${nev}`);
      e[nev] = ertek;
    }
    return e;
  }
  function sorsol(sz, r) {
    if (sz.tipus === "szam") return sz.min + Math.floor(r() * (sz.max - sz.min + 1));
    if (sz.tipus === "lista") return sz.lista[Math.floor(r() * sz.lista.length)];
    if (sz.tipus === "jelszo") {
      const szo = sz.lista[Math.floor(r() * sz.lista.length)];
      const jegyek = 2 + Math.floor(r() * 3);
      let szam = "";
      for (let i = 0; i < jegyek; i++) szam += Math.floor(r() * 10);
      return szo + szam;
    }
    throw new Error(`Ismeretlen változótípus: ${sz.tipus}`);
  }
  var HELYORZO = /\{([A-Z][A-Z0-9_]*)(?:\|(es|a|aes|Aes))?\}/g;
  var CSAK_HELYORZO = /^\{([A-Z][A-Z0-9_]*)\}$/;
  function behelyettesit(szoveg, e) {
    const csak = CSAK_HELYORZO.exec(szoveg);
    if (csak && typeof e[csak[1]] === "number") return e[csak[1]];
    return szoveg.replace(HELYORZO, (teljes, nev, mod) => {
      if (!(nev in e)) return teljes;
      const v = e[nev];
      if (!mod) return String(v);
      if (mod === "es") return esRag(v);
      if (mod === "a") return `${nevelo(v)} ${v}`;
      const t = `${nevelo(v)} ${esRag(v)}`;
      return mod === "Aes" ? t[0].toUpperCase() + t.slice(1) : t;
    });
  }
  function bejar2(x, e) {
    if (typeof x === "string") return behelyettesit(x, e);
    if (Array.isArray(x)) return x.map((y) => bejar2(y, e));
    if (x && typeof x === "object") {
      const uj = {};
      for (const [k, v] of Object.entries(x)) uj[behelyettesit(k, e)] = bejar2(v, e);
      return uj;
    }
    return x;
  }
  function feladatValtozat(feladat, mag = null) {
    const e = ertekek(feladat.valtozok, mag);
    const { valtozok, ...tobbi } = feladat;
    const v = bejar2(tobbi, e);
    v.mag = mag;
    v.ertekek = e;
    v.eredeti = feladat;
    void valtozok;
    return v;
  }

  // src/fo.js
  var VERZIO = true ? "0.19.0" : "fejlesztői";
  var HIBAJELENTO = "https://routerrantotta.hu/otlet.html";
  var ANIM_KESLELTETES = 260;
  var SEBESSEGEK = [
    { nev: "Nagyon lassú", szorzo: 0.2 },
    { nev: "Lassú", szorzo: 0.4 },
    { nev: "Normál", szorzo: 1 },
    { nev: "Gyors", szorzo: 2 }
  ];
  var SZABAD = {
    azon: "szabad",
    cim: "Szabad gyakorlás",
    topologia: { meret: { szel: 400, mag: 120 }, eszkozok: [{ nev: "Switch", tipus: "switch", x: 44, y: 34 }], kabelek: [] },
    celok: []
  };
  function elem5(tag, osztaly2, szoveg) {
    const e = document.createElement(tag);
    if (osztaly2) e.className = osztaly2;
    if (szoveg !== void 0) e.textContent = szoveg;
    return e;
  }
  function tipusa(f) {
    return f.tipus || "Egyéb";
  }
  function indit(gyoker2, beallitasok = {}) {
    gyoker2.classList.add("hsz");
    gyoker2.textContent = "";
    let azon = beallitasok.feladat;
    let mod = beallitasok.mod;
    let kezdoMag = beallitasok.mag;
    let gyarto = beallitasok.gyarto || "cisco";
    try {
      const p = new URLSearchParams(window.location.search);
      azon = p.get("feladat") || azon;
      mod = p.get("mod") || mod;
      if (p.get("mag")) kezdoMag = p.get("mag");
      if (GYARTOK[p.get("gyarto")]) gyarto = p.get("gyarto");
    } catch (e) {
    }
    kezdoMag = ervenyesMag(kezdoMag) ? Number(kezdoMag) : null;
    if (!MODOK3[mod]) mod = "oktato";
    let sebesseg3 = SEBESSEGEK.some((x) => x.szorzo === beallitasok.sebesseg) ? beallitasok.sebesseg : 1;
    const sebessegKezelo = { kap: () => sebesseg3, allit: (x) => {
      sebesseg3 = x;
    } };
    const hibajelento = typeof beallitasok.hibajelento === "string" && beallitasok.hibajelento ? beallitasok.hibajelento : HIBAJELENTO;
    const kisKepernyo = elem5("p", "hsz-kiskepernyo", "Tipp: nagyobb képernyőn kényelmesebb a gyakorlás.");
    const tartalom = elem5("div", "hsz-tartalom");
    gyoker2.append(kisKepernyo);
    const lista7 = feladatLista();
    let aktualis2 = null;
    let fut5 = null;
    let mag = null;
    const aktivGyarto = (f) => feladatGyartok(f).includes(gyarto) ? gyarto : feladatGyartok(f)[0];
    const valtozatLink = () => {
      try {
        const url = new URL(window.location.href);
        if (aktualis2 && aktualis2.azon !== "szabad") url.searchParams.set("feladat", aktualis2.azon);
        url.searchParams.set("mod", mod);
        if (mag !== null) url.searchParams.set("mag", String(mag));
        else url.searchParams.delete("mag");
        if (aktualis2 && feladatGyartok(aktualis2).length > 1) url.searchParams.set("gyarto", aktivGyarto(aktualis2));
        else url.searchParams.delete("gyarto");
        return url.toString();
      } catch (e) {
        return "";
      }
    };
    const betolt = (feladat, ujMod = mod, ujMagErtek) => {
      if (fut5) fut5.leallit();
      tartalom.textContent = "";
      aktualis2 = feladat;
      mod = ujMod;
      if (mod === "oktato" || !feladat.valtozok) mag = null;
      else mag = ujMagErtek !== void 0 && ujMagErtek !== null ? ujMagErtek : ujMag();
      fut5 = feladatInditas(tartalom, feladatValtozat(gyartoValtozat(feladat, aktivGyarto(feladat)), mag), mod, valtozatLink, sebessegKezelo, hibajelento);
      if (valaszto) valaszto.igazit(feladat, mod, aktivGyarto(feladat));
      try {
        window.history.replaceState(null, "", valtozatLink());
      } catch (e) {
      }
    };
    const mehet = (kerdes) => !fut5 || !fut5.piszkos || window.confirm(kerdes);
    const valaszto = lista7.length ? feladatValaszto(lista7, {
      feladat: (f) => {
        if (!mehet("Másik feladatra váltasz? Az eddigi beállítások elvesznek.")) return false;
        betolt(f);
        return true;
      },
      mod: (m) => {
        if (m === mod) return true;
        if (!mehet(`${MODOK3[m].nev} módra váltasz? A feladat újraindul, az eddigi beállítások elvesznek.`)) return false;
        betolt(aktualis2, m);
        return true;
      },
      ujra: () => {
        if (!mehet("Biztosan újrakezded? Minden eddigi beállítás elvész.")) return;
        betolt(aktualis2, mod, mag);
      },
      ujValtozat: () => {
        if (!mehet("Új változatot kérsz (más számokkal és nevekkel)? Az eddigi beállítások elvesznek.")) return;
        betolt(aktualis2, mod);
      },
      gyarto: (g) => {
        if (g === aktivGyarto(aktualis2)) return true;
        if (!mehet(`${GYARTOK[g].nev} eszközökre váltasz? A feladat újraindul, az eddigi beállítások elvesznek.`)) return false;
        gyarto = g;
        betolt(aktualis2, mod, mag);
        return true;
      }
    }) : null;
    if (valaszto) gyoker2.append(valaszto.doboz);
    gyoker2.append(tartalom);
    betolt(feladatKeres(azon) || SZABAD, mod, kezdoMag);
    return {
      /** Feladat betöltése azonosító szerint. */
      betolt: (az) => {
        const f = feladatKeres(az);
        if (f) betolt(f);
      },
      get mod() {
        return mod;
      },
      get mag() {
        return mag;
      },
      get gyarto() {
        return aktivGyarto(aktualis2);
      },
      /** Gyártó váltása (a feladat újraindul). */
      gyartoValt: (g) => {
        if (GYARTOK[g]) {
          gyarto = g;
          betolt(aktualis2, mod, mag);
        }
      },
      /** Mód váltása (a feladat újraindul). */
      modValt: (m, ujM) => {
        if (MODOK3[m]) betolt(aktualis2, m, ujM);
      },
      get panel() {
        return fut5.panel;
      },
      get feladat() {
        return fut5.feladat;
      },
      get halozat() {
        return fut5.halozat;
      },
      get ora() {
        return fut5.ora;
      },
      get nezetek() {
        return fut5.nezetek;
      },
      get eszkoz() {
        return fut5.eszkoz;
      },
      get munkamenet() {
        return fut5.munkamenet;
      },
      get terminal() {
        return fut5.terminal;
      },
      valaszt: (e, fokusz) => fut5.valaszt(e, fokusz)
    };
  }
  function feladatValaszto(lista7, h) {
    const doboz = elem5("div", "hsz-valaszto");
    doboz.setAttribute("role", "group");
    doboz.setAttribute("aria-label", "Feladat és mód választása");
    const mezo = (felirat) => {
      const l = elem5("label", "hsz-valaszto__mezo");
      const sel = elem5("select");
      l.append(elem5("span", "", felirat), sel);
      doboz.append(l);
      return sel;
    };
    const tipusSel = mezo("Feladattípus");
    const feladatSel = mezo("Feladat");
    const gyartoSel = mezo("Gyártó");
    const gyartoMezo = gyartoSel.parentElement;
    gyartoSel.title = "Melyik gyártó eszközein (és parancssorában) oldod meg a feladatot";
    let aktGyarto = null;
    gyartoSel.addEventListener("change", () => {
      if (!h.gyarto(gyartoSel.value)) gyartoSel.value = aktGyarto;
    });
    const modMezo = elem5("div", "hsz-valaszto__mezo");
    const modCim = elem5("span", "", "Mód");
    modCim.id = `hsz-mod-${Math.random().toString(36).slice(2, 8)}`;
    const modGombok = elem5("div", "hsz-modok");
    modGombok.setAttribute("role", "group");
    modGombok.setAttribute("aria-labelledby", modCim.id);
    const gombok = {};
    for (const [kulcs5, m] of Object.entries(MODOK3)) {
      const g = elem5("button", "hsz-modgomb", m.nev);
      g.type = "button";
      g.title = m.leiras;
      g.addEventListener("click", () => h.mod(kulcs5));
      gombok[kulcs5] = g;
      modGombok.append(g);
    }
    modMezo.append(modCim, modGombok);
    doboz.append(modMezo);
    const ujraGomb = elem5("button", "hsz-gomb hsz-gomb--masodlagos", "Újrakezdés");
    ujraGomb.type = "button";
    ujraGomb.title = "A feladat újraindítása az elejéről (minden beállítás elvész)";
    ujraGomb.addEventListener("click", () => h.ujra());
    const ujValtGomb = elem5("button", "hsz-gomb hsz-gomb--masodlagos", "Új változat");
    ujValtGomb.type = "button";
    ujValtGomb.title = "Ugyanez a feladat más véletlen adatokkal (számok, nevek, címek)";
    ujValtGomb.addEventListener("click", () => h.ujValtozat());
    doboz.append(ujraGomb, ujValtGomb);
    const tipusok = [...new Set(lista7.map(tipusa))];
    for (const t of tipusok) tipusSel.append(new Option(t, t));
    const feladatokTolt = (tipus2) => {
      feladatSel.textContent = "";
      for (const f of lista7.filter((x) => tipusa(x) === tipus2)) {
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
    tipusSel.addEventListener("change", () => {
      feladatokTolt(tipusSel.value);
      if (!h.feladat(lista7.find((x) => x.azon === feladatSel.value))) visszaallit();
    });
    feladatSel.addEventListener("change", () => {
      if (!h.feladat(lista7.find((x) => x.azon === feladatSel.value))) visszaallit();
    });
    return {
      doboz,
      /** A választó beállítása az éppen futó feladatra, módra és gyártóra. */
      igazit(f, mod, gy) {
        const gyartok = feladatGyartok(f);
        gyartoSel.textContent = "";
        for (const g of gyartok) gyartoSel.append(new Option(GYARTOK[g] ? GYARTOK[g].nev : g, g));
        gyartoSel.value = gy;
        aktGyarto = gy;
        gyartoMezo.hidden = gyartok.length < 2;
        for (const [kulcs5, g] of Object.entries(gombok)) {
          g.setAttribute("aria-pressed", String(kulcs5 === mod));
          g.classList.toggle("hsz-modgomb--aktiv", kulcs5 === mod);
        }
        ujValtGomb.hidden = mod === "oktato" || !f.valtozok;
        if (!lista7.includes(f)) return;
        jelenlegi = f;
        visszaallit();
      }
    };
  }
  function bemutatoIndito({ f, feladat, gyoker: gyoker2, panel, topologia, nezetek, utolsoParancs, halozat, valasztott }) {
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
      utolsoParancs: (nev) => utolsoParancs.get(nevbol(nev)) || "",
      ellenorzesKesz: () => !!(panel && panel.utolsoEredmeny && panel.utolsoEredmeny.mind),
      foglalt: (nev) => {
        const n = nezetek.get(nevbol(nev));
        return !!(n && n.terminal.foglalt);
      }
    });
    let buborek = null;
    let aktiv2 = false;
    let utoljaraMutatott = null;
    let utolsoCel = null;
    let idozito = null;
    const celElem = (l) => {
      if (l.hol === "ellenorzes") return panel ? panel.gomb : null;
      if (l.hol === "panel") return panel ? panel.doboz : null;
      const eszkoz = l.eszkoz ? nevbol(l.eszkoz) : null;
      const n = eszkoz && nezetek.get(eszkoz);
      if (l.hol === "eszkoz") {
        const r = topologia.rajzok.get(eszkoz);
        return r ? r.g : null;
      }
      if (!n) return null;
      if (valasztott() !== eszkoz) return n.ful;
      if (l.hol === "pc") return n.urlap || n.doboz;
      return n.terminal.sor.hidden ? n.terminal.doboz : n.terminal.sor;
    };
    const mutat = () => {
      if (!aktiv2) return;
      if (panel && panel.fut) {
        buborek.elrejt();
        utoljaraMutatott = null;
        utolsoCel = null;
        return;
      }
      const l = vezeto.aktualis();
      const bezar = () => leallitas();
      if (!l) {
        if (utoljaraMutatott === "vege") {
          buborek.helyez();
          return;
        }
        buborek.mutat({
          cel: panel ? panel.doboz : null,
          szamlalo: "Vége",
          szoveg: "Gratulálok, végigértél a bemutatón! A feladatpanel alján, a Magyarázatban elolvashatod, mit miért csináltunk.",
          miert: "Próbáld ki Gyakorló módban is: ott már csak a cél látszik, és más adatokat (számokat, neveket, címeket) kapsz.",
          gombok: [{ felirat: "Bezárás", fn: bezar, fo: true }],
          bezar,
          gorget: utoljaraMutatott !== "vege"
        });
        utoljaraMutatott = "vege";
        return;
      }
      const eszkoz = l.eszkoz ? nevbol(l.eszkoz) : null;
      const n = eszkoz && nezetek.get(eszkoz);
      if (l.hol === "terminal" && n && n.terminal.foglalt && valasztott() === eszkoz) {
        buborek.elrejt();
        utoljaraMutatott = null;
        utolsoCel = null;
        return;
      }
      const masikEszkoz = (l.hol === "terminal" || l.hol === "pc") && valasztott() !== eszkoz;
      const szoveg = masikEszkoz ? `Előbb válaszd ki: ${l.eszkoz} (kattints a fülére, vagy rá a rajzon). Utána: ${l.szoveg}` : l.szoveg;
      const kulcs5 = `${vezeto.index}:${masikEszkoz}`;
      const cel = celElem(l);
      if (kulcs5 === utoljaraMutatott && cel === utolsoCel) {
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
          { felirat: "Kihagyom ezt a lépést", fn: () => {
            vezeto.kihagy();
            frissit2();
          } },
          { felirat: "Bemutató bezárása", fn: bezar }
        ],
        bezar,
        gorget: utoljaraMutatott !== kulcs5
      });
      utoljaraMutatott = kulcs5;
    };
    const frissit2 = () => {
      if (!aktiv2) return;
      vezeto.frissit();
      mutat();
    };
    const leallitas = () => {
      aktiv2 = false;
      clearInterval(idozito);
      if (buborek) buborek.elrejt();
    };
    let leiratkozas = null;
    return {
      indit() {
        if (!buborek) buborek = new Buborek(gyoker2);
        aktiv2 = true;
        vezeto.index = 0;
        utoljaraMutatott = null;
        utolsoCel = null;
        clearInterval(idozito);
        idozito = setInterval(frissit2, 500);
        if (!leiratkozas) leiratkozas = halozat.figyel((e) => {
          if (e.tipus === "allapot") frissit2();
        });
        frissit2();
      },
      frissit: frissit2,
      megszuntet() {
        leallitas();
        if (buborek) buborek.megszuntet();
      }
    };
  }
  function sebessegValaszto(sebesseg3) {
    const sor2 = elem5("div", "hsz-sebesseg");
    const cim2 = elem5("span", "hsz-sebesseg__cim", "Csomagok sebessége:");
    cim2.id = `hsz-seb-${Math.random().toString(36).slice(2, 8)}`;
    const csoport = elem5("div", "hsz-modok hsz-modok--kicsi");
    csoport.setAttribute("role", "group");
    csoport.setAttribute("aria-labelledby", cim2.id);
    const gombok = SEBESSEGEK.map((s) => {
      const g = elem5("button", "hsz-modgomb", s.nev);
      g.type = "button";
      g.title = s.szorzo === 1 ? "Valós idő" : `${s.szorzo < 1 ? "Lassítva" : "Gyorsítva"}: ${String(s.szorzo).replace(".", ",")}×`;
      g.addEventListener("click", () => {
        sebesseg3.allit(s.szorzo);
        frissit2();
      });
      csoport.append(g);
      return { g, s };
    });
    const frissit2 = () => {
      for (const { g, s } of gombok) {
        const aktiv2 = s.szorzo === sebesseg3.kap();
        g.classList.toggle("hsz-modgomb--aktiv", aktiv2);
        g.setAttribute("aria-pressed", String(aktiv2));
      }
    };
    frissit2();
    sor2.append(cim2, csoport);
    return sor2;
  }
  function feladatInditas(gyoker2, feladat, mod, valtozatLink, sebesseg3, hibajelento = HIBAJELENTO) {
    const ora = new Ora();
    let elozo = performance.now();
    const idozito = setInterval(() => {
      const most11 = performance.now();
      ora.lep((most11 - elozo) * sebesseg3.kap());
      elozo = most11;
    }, 20);
    const f = feladatBetolt(feladat, { ora, kesleltetes: ANIM_KESLELTETES });
    const { halozat } = f;
    const szeles = feladat.topologia.meret && feladat.topologia.meret.szel > 900;
    const felso = elem5("div", `hsz-felso${!feladat.celok.length || szeles ? " hsz-felso--egy" : ""}`);
    const munka = elem5("section", "hsz-munka");
    munka.setAttribute("aria-label", "Az eszközök kezelése");
    gyoker2.append(felso, munka);
    let valasztott = null;
    const topologia = new Topologia(felso, { elemek: f.elemek, halozat, meret: feladat.topologia.meret, feliratok: feladat.topologia.feliratok }, {
      sebesseg: sebesseg3.kap,
      valaszt: (e) => valaszt(e, true)
    });
    topologia.doboz.append(sebessegValaszto(sebesseg3));
    const vanBemutato = mod === "oktato" && Array.isArray(feladat.bemutato) && feladat.bemutato.length > 0;
    let bemutato = null;
    const panel = feladat.celok.length ? new FeladatPanel(felso, f, {
      mod,
      valtozatLink,
      bemutato: vanBemutato ? () => bemutato.indit() : void 0,
      ellenorzesUtan: () => bemutato && bemutato.frissit()
    }) : null;
    const utolsoParancs = /* @__PURE__ */ new Map();
    let piszkos = false;
    const jelzo = elem5("a", "hsz-jelzo", "Hibás a kimenet? Jelezd!");
    jelzo.target = "_blank";
    jelzo.rel = "noopener";
    const jelzoFrissit = (parancs) => {
      const p = new URLSearchParams({ oldal: "szimulator/index.html" });
      p.set("parancs", (parancs || "").slice(0, 200));
      jelzo.href = `${hibajelento}?${p}`;
    };
    jelzoFrissit("");
    const fulek = elem5("div", "hsz-fulek");
    fulek.setAttribute("role", "tablist");
    fulek.setAttribute("aria-label", "Eszközök");
    const nezetHely = elem5("div", "hsz-nezetek");
    munka.append(fulek, nezetHely);
    const nezetek = /* @__PURE__ */ new Map();
    const frissitMind = () => {
      piszkos = true;
      topologia.frissit();
      for (const n of nezetek.values()) n.cimFrissit();
      if (bemutato) bemutato.frissit();
    };
    for (const { eszkoz, tipus: tipus2, nev } of f.elemek) {
      const ful = elem5("button", "hsz-ful");
      ful.type = "button";
      ful.setAttribute("role", "tab");
      ful.addEventListener("click", () => valaszt(eszkoz, true));
      fulek.append(ful);
      let n;
      if (tipus2 === "switch" || tipus2 === "router") {
        const doboz = elem5("div", "hsz-nezet");
        const kez = feladat.kezeles && feladat.kezeles[nev];
        const munkamenet = munkamenetKeszit(eszkoz, ora, kez ? { mod: "ssh", honnan: f.eszkoz(kez.honnan), ip: kez.ip } : void 0);
        const terminal = new Terminal(doboz, munkamenet, {
          parancsUtan: (sor2) => {
            utolsoParancs.set(eszkoz, munkamenet.utolsoKanonikus || sor2);
            jelzoFrissit(sor2);
            if (bemutato) setTimeout(bemutato.frissit, 0);
          }
        });
        munkamenet.figyel(frissitMind);
        munkamenet.figyel(() => {
          if (!terminal.foglalt) terminal.frissitPrompt();
        });
        nezetHely.append(doboz);
        n = {
          doboz,
          terminal,
          munkamenet,
          mutat: (l) => {
            doboz.hidden = !l;
          },
          cimFrissit: () => {
            terminal.cim(munkamenet.fejlec ? munkamenet.fejlec() : `${eszkoz.hostname} – konzol`);
            ful.textContent = eszkoz.hostname;
          }
        };
      } else {
        const ablak = new PcAblak(nezetHely, {
          eszkoz,
          halozat,
          ipv6: !!feladat.ipv6,
          atjaroKell: f.elemek.some((x) => x.tipus === "router"),
          valtozott: frissitMind,
          parancsUtan: (sor2) => {
            utolsoParancs.set(eszkoz, sor2);
            if (bemutato) setTimeout(bemutato.frissit, 0);
          }
        });
        n = {
          urlap: ablak.urlap,
          doboz: ablak.doboz,
          terminal: ablak.terminal,
          munkamenet: ablak.munkamenet,
          mutat: (l) => ablak.mutat(l),
          cimFrissit: () => {
            ful.textContent = eszkoz.hostname;
          }
        };
        ablak.munkamenet.figyel(frissitMind);
      }
      n.ful = ful;
      n.cimFrissit();
      n.mutat(false);
      nezetek.set(eszkoz, n);
    }
    halozat.figyel((e) => {
      if (e.tipus === "naplo" && nezetek.has(e.eszkoz)) nezetek.get(e.eszkoz).terminal.aszinkronSor(e.sor);
    });
    function valaszt(eszkoz, fokusz) {
      valasztott = eszkoz;
      for (const [e, n] of nezetek) {
        n.mutat(e === eszkoz);
        n.ful.setAttribute("aria-selected", String(e === eszkoz));
        n.ful.classList.toggle("hsz-ful--aktiv", e === eszkoz);
      }
      topologia.kijelol(eszkoz);
      if (fokusz) nezetek.get(eszkoz).terminal.fokusz();
      if (bemutato) bemutato.frissit();
    }
    valaszt(f.elemek[0].eszkoz, false);
    if (vanBemutato) {
      bemutato = bemutatoIndito({
        f,
        feladat,
        gyoker: gyoker2,
        panel,
        topologia,
        nezetek,
        utolsoParancs,
        halozat,
        valasztott: () => valasztott
      });
      bemutato.indit();
    }
    const lab = elem5("div", "hsz-lab");
    const gyartokItt = [...new Set(f.elemek.filter((x) => x.tipus !== "pc").map((x) => x.eszkoz.gyarto || "cisco"))];
    const felirat = (gyartokItt.length ? gyartokItt : ["cisco"]).map((g) => GYARTOK[g].felirat).join(" · ");
    const verzio = elem5("span", "", `${felirat} · Haloszim v${VERZIO.replace(/\.0$/, "")}`);
    lab.append(verzio, jelzo);
    gyoker2.append(lab);
    const elso = nezetek.get(f.elemek[0].eszkoz);
    return {
      feladat: f,
      halozat,
      ora,
      valaszt,
      nezetek,
      get valasztott() {
        return valasztott;
      },
      // Visszafelé kompatibilis mezők (az első eszköz):
      eszkoz: f.elemek[0].eszkoz,
      munkamenet: elso.munkamenet,
      terminal: elso.terminal,
      /** A feladat leállítása (az óra megáll, a hálózat eseményei elnémulnak). */
      panel,
      get piszkos() {
        return piszkos;
      },
      leallit() {
        clearInterval(idozito);
        if (panel) panel.leallit();
        if (bemutato) bemutato.megszuntet();
        halozat.figyelok = [];
      }
    };
  }
  if (typeof window !== "undefined") {
    window.Haloszim = { indit, verzio: VERZIO };
  }
})();
