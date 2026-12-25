/** Junos-szerű jelszavak és belépés (a „hash” csak utánzat). */
export function junosHash(jelszo) {
  let h = 2166136261;
  let ki = '';
  for (let k = 0; k < 3; k++) {
    for (const c of `${k}:${jelszo}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
    ki += h.toString(36).padStart(7, '0');
  }
  return `$6$sim$${ki}`;
}

const elsoErtek = (c, ...ut) => {
  const s = c.find((x) => x.length > ut.length && ut.every((w, i) => x[i] === w));
  return s && s[ut.length];
};

/** A helyi felhasználó jelszó-hashe (vagy undefined). */
export function junosBelepo(r, nev) {
  return elsoErtek(r.junos.ervenyes, 'system', 'login', 'user', nev, 'authentication', 'encrypted-password');
}

/** SSH-belépéshez: a root csak akkor, ha a root-login allow. */
export function junosFelhasznalo(r, nev) {
  const c = r.junos.ervenyes;
  if (nev === 'root') {
    const hash = r.junosRoot;
    return hash && elsoErtek(c, 'system', 'services', 'ssh', 'root-login') === 'allow' ? { nev, hash } : null;
  }
  const hash = junosBelepo(r, nev);
  return hash ? { nev, hash } : null;
}
