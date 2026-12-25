/**
 * A router biztonsági alapbeállításainak adatai, a bejelentkezés (konzol) és a konfigurációs sorok.
 */

export function bizt(r) {
  if (!r.biztonsag) {
    r.biztonsag = {
      enableSecret: '', enablePassword: '', titkositas: false, minHossz: 0, felhasznalok: [], banner: '',
      domain: '', domainLookup: true, rsaBit: 0, sshVerzio: 0, con: {}, vty: {},
    };
  }
  return r.biztonsag;
}

export const felhasznaloKeres = (r, nev) => bizt(r).felhasznalok.find((f) => f.nev === nev);

/** Belépéskor a banner sorai. */
export function bannerSorok(r) {
  const b = r.biztonsag && r.biztonsag.banner;
  return b ? [...b.split('\n'), ''] : [];
}

/** Konzolos bejelentkezés (Press RETURN után): jelszó vagy felhasználónév, ha be van állítva. */
export function bejelentkezes(ctx) {
  const r = ctx.eszkoz;
  const b = bizt(r);
  ctx.kiir(...bannerSorok(r));
  const helyi = b.con.login === 'local';
  if (!helyi && !(b.con.login === 'line' && b.con.jelszo)) return;
  ctx.kiir('', 'User Access Verification', '');
  let proba = 0;
  const vissza = (c) => c.kerdez('', (_, c2) => bejelentkezes(c2));
  const jelszo = (c, nev) => c.kerdez('Password: ', (v, c2) => {
    const f = helyi ? felhasznaloKeres(r, nev) : null;
    if (helyi ? f && f.jelszo === v : v === b.con.jelszo) {
      if (f && f.priv === 15) c2.modValt('priv');
      return;
    }
    if (helyi) c2.kiir('% Login invalid', '');
    if (++proba >= 3) {
      if (!helyi) c2.kiir('% Bad passwords');
      return vissza(c2);
    }
    if (helyi) felhasznalonev(c2);
    else jelszo(c2);
  }, { rejtett: true });
  const felhasznalonev = (c) => c.kerdez('Username: ', (v, c2) => jelszo(c2, v.trim()));
  if (helyi) felhasznalonev(ctx);
  else jelszo(ctx);
}

/** enable: jelszót kér, ha van (enable secret elsőbbséget élvez). */
export function enableBelepes(ctx) {
  const b = bizt(ctx.eszkoz);
  const jo = b.enableSecret || b.enablePassword;
  if (!jo) {
    if (ctx.tavoli) return ctx.kiir('% No password set');
    return ctx.modValt('priv');
  }
  let proba = 0;
  const ker = (c) => c.kerdez('Password: ', (v, c2) => {
    if (v === jo) return c2.modValt('priv');
    if (++proba >= 3) return c2.kiir('% Bad secrets', '');
    ker(c2);
  }, { rejtett: true });
  ker(ctx);
}

// ---------- running-config ----------

/** Látszólagos hash (nem a valódi algoritmus): csak a forma a lényeg. */
function hash(s, n) {
  const abc = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let h = 2166136261;
  let ki = '';
  for (let i = 0; i < n; i++) {
    for (const c of `${i}:${s}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    ki += abc[h % 64];
  }
  return ki;
}
export const secretSzoveg = (j) => `5 $1$${hash(`so:${j}`, 4)}$${hash(j, 22)}`;
const elrejtett = (j) => `7 ${[...j].map((c, i) => (c.charCodeAt(0) ^ (37 + i * 7) % 251).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
export const jelszoSzoveg = (r, j) => (r.biztonsag && r.biztonsag.titkositas ? elrejtett(j) : j);

export function enableSorok(r) {
  const b = r.biztonsag;
  if (!b) return [];
  const s = [];
  if (b.enableSecret) s.push(`enable secret ${secretSzoveg(b.enableSecret)}`);
  if (b.enablePassword) s.push(`enable password ${jelszoSzoveg(r, b.enablePassword)}`);
  if (s.length) s.push('!');
  return s;
}

export function azonositasSorok(r) {
  const b = r.biztonsag;
  if (!b) return [];
  const s = [];
  if (!b.domainLookup) s.push('no ip domain lookup');
  if (b.domain) s.push(`ip domain name ${b.domain}`);
  if (b.minHossz) s.push(`security passwords min-length ${b.minHossz}`);
  for (const f of b.felhasznalok) {
    s.push(`username ${f.nev}${f.priv !== 1 ? ` privilege ${f.priv}` : ''} ${f.tipus} ${f.tipus === 'secret' ? secretSzoveg(f.jelszo) : jelszoSzoveg(r, f.jelszo)}`);
  }
  if (b.sshVerzio) s.push(`ip ssh version ${b.sshVerzio}`);
  return s;
}

export function bannerKonfigSorok(r) {
  const b = r.biztonsag && r.biztonsag.banner;
  return b ? [`banner motd ^C${b}^C`, '!'] : [];
}

export function vonalSorok(r, v) {
  const s = [];
  if (v.idokorlat) s.push(` exec-timeout ${v.idokorlat[0]} ${v.idokorlat[1]}`);
  if (v.logging) s.push(' logging synchronous');
  return s;
}
