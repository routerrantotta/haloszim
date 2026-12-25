/**
 * Céltípusok az alapbeállításhoz és az SSH-hoz (Cisco: ios-*, MikroTik: mt-*, közös: gepnev, ssh-belepett,
 * mentve, ujraindult).
 */
import { mentveVan } from '../gyartok/ios/parancsok/alapbiztonsag.js';
import { bizt, felhasznaloKeres } from '../gyartok/ios/biztonsag.js';
import { junosHash, junosBelepo } from '../modell/junos-hitelesites.js';
import { mtFelhasznalok } from '../gyartok/routeros/menuk-alap.js';

const e = (ok, jo, rossz) => ({ ok: !!ok, megjegyzes: ok ? jo : rossz });
const ios = (fn) => (f, c) => {
  const r = f.eszkoz(c.eszkoz);
  return fn(bizt(r), c, r);
};

export const ALAP_CELOK = {
  gepnev(f, c) {
    const h = f.eszkoz(c.eszkoz).hostname;
    return e(h === c.nev, `A gép neve ${h}.`, `A gép neve most „${h}”, ennek kellene lennie: ${c.nev}.`);
  },
  'port-ip'(f, c) {
    const p = f.eszkoz(c.eszkoz).portok.find((x) => x.nev === c.port);
    return e(p && p.ip === c.ip && !p.leallitva, `${c.port}: ${c.ip}, bekapcsolva.`, `${c.port}: a ${c.ip} cím kell, bekapcsolt interfészen.`);
  },
  'ssh-belepett'(f, c) {
    const u = f.eszkoz(c.eszkoz).sshBelepett;
    return e(u && (!c.felhasznalo || u === c.felhasznalo), `SSH-belépés megtörtént (${u}).`, 'Még nem léptél be SSH-val a megadott felhasználóval.');
  },
  mentve: (f, c) => e(mentveVan(f.eszkoz(c.eszkoz)), 'A futó konfiguráció el van mentve.', 'A futó és a mentett (startup) konfiguráció eltér – mentsd el.'),
  ujraindult: (f, c) => e(f.eszkoz(c.eszkoz).ujraindulasok > 0, 'Az eszköz újraindult.', 'Az eszközt még nem indítottad újra.'),
  'ios-titkos': ios((b, c) => e(b.enableSecret === c.jelszo, 'Az enable secret jó.', 'Az enable secret hiányzik vagy nem a megadott jelszó.')),
  'ios-titkositas': ios((b) => e(b.titkositas, 'A jelszavak titkosítva látszanak.', 'A service password-encryption nincs bekapcsolva.')),
  'ios-minhossz': ios((b, c) => e(b.minHossz >= c.hossz, `Legrövidebb jelszó: ${b.minHossz}.`, `A legrövidebb jelszóhossz legalább ${c.hossz} legyen.`)),
  'ios-felhasznalo': ios((b, c, r) => {
    const u = felhasznaloKeres(r, c.nev);
    return e(u && u.jelszo === c.jelszo && u.priv === 15 && u.tipus === 'secret', `A ${c.nev} felhasználó rendben.`,
      `Kell egy ${c.nev} felhasználó (privilege 15, secret, a megadott jelszóval).`);
  }),
  'ios-banner': ios((b) => e(b.banner.trim(), 'Van belépési üzenet (banner).', 'Nincs banner motd.')),
  'ios-konzol': ios((b, c) => e(b.con.login === 'line' && b.con.jelszo === c.jelszo, 'A konzol jelszóval védett.', 'A konzolon password és login is kell, a megadott jelszóval.')),
  'ios-domain': ios((b, c) => e(b.domain === c.nev, `Domain-név: ${b.domain}.`, `A domain-név ${c.nev} legyen.`)),
  'ios-ssh': ios((b) => e(b.rsaBit >= 2048 && b.sshVerzio === 2, `RSA ${b.rsaBit} bit, SSH 2.`, 'Kell legalább 2048 bites RSA-kulcs és ip ssh version 2.')),
  'ios-vty': ios((b, c, r) => {
    const v = r.vty || {};
    return e(v.login === 'local' && v.transport === 'ssh', 'A VTY: login local, csak SSH.', 'A VTY-vonalakon login local és transport input ssh kell.');
  }),
  'junos-root'(f, c) {
    return e(f.eszkoz(c.eszkoz).junosRoot === junosHash(c.jelszo), 'A root jelszava jó.', 'A root-authentication hiányzik vagy nem a megadott jelszó.');
  },
  'junos-felhasznalo'(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const osztaly = r.junos.ervenyes.some((s) => s.join(' ') === `system login user ${c.nev} class super-user`);
    return e(osztaly && junosBelepo(r, c.nev) === junosHash(c.jelszo), `A ${c.nev} felhasználó rendben.`,
      `Kell egy ${c.nev} felhasználó (class super-user, a megadott jelszóval).`);
  },
  'junos-uzenet'(f, c) {
    return e((f.eszkoz(c.eszkoz).junosUzenet || '').trim(), 'Van belépési üzenet.', 'Nincs system login message.');
  },
  'junos-ssh'(f, c) {
    const van = (s) => f.eszkoz(c.eszkoz).junos.ervenyes.some((x) => x.join(' ') === `system services ssh ${s}`);
    return e(van('root-login deny') && van('protocol-version v2'), 'Az SSH: csak 2-es verzió, root nem léphet be.', 'Az SSH-nál root-login deny és protocol-version v2 kell.');
  },
  'junos-rescue'(f, c) {
    return e(f.eszkoz(c.eszkoz).junosRescue, 'Van mentőkonfiguráció.', 'Nincs mentőkonfiguráció (request system configuration rescue save).');
  },
  'mt-felhasznalo'(f, c) {
    const u = mtFelhasznalok(f.eszkoz(c.eszkoz)).find((x) => x.nev === c.nev);
    return e(u && !u.letiltva && u.csoport === 'full' && u.jelszo === c.jelszo, `A ${c.nev} felhasználó rendben.`,
      `Kell egy ${c.nev} felhasználó (group=full, a megadott jelszóval).`);
  },
  'mt-admin-tiltva'(f, c) {
    const a = mtFelhasznalok(f.eszkoz(c.eszkoz)).find((x) => x.nev === 'admin');
    return e(!a || a.letiltva, 'A gyári admin le van tiltva.', 'A gyári admin még használható.');
  },
  'mt-note'(f, c) {
    const n = f.eszkoz(c.eszkoz).mtNote;
    return e(n && n.szoveg.trim() && n.megjelenik, 'Van belépési üzenet.', 'Nincs belépéskor megjelenő üzenet (/system note).');
  },
  'mt-service'(f, c) {
    const nyitva = (f.eszkoz(c.eszkoz).mtSzolgaltatasok || []).filter((s) => c.tiltott.includes(s.nev) && !s.letiltva).map((s) => s.nev);
    return e(!nyitva.length, 'A fölösleges szolgáltatások le vannak tiltva.', `Még fut: ${nyitva.join(', ')}.`);
  },
  'mt-eros-ssh': (f, c) => e(f.eszkoz(c.eszkoz).mtErosSsh, 'Az SSH erős titkosítást használ.', 'A /ip ssh strong-crypto nincs bekapcsolva.'),
  'mt-fajl'(f, c) {
    return e((f.eszkoz(c.eszkoz).mtFajlok || []).some((x) => x.nev === c.nev), `${c.nev} elkészült.`, `Nincs ${c.nev} fájl.`);
  },
};
