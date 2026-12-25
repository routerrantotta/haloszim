/**
 * RouterOS-szerű alapbeállítások: /user, /system note, /system backup, /system reboot, /ip ssh, /file.
 * A RouterOS a beállításokat azonnal menti – külön „mentés” parancs nincs. A súgószövegek sajátok.
 */
import { portValtozott } from '../../mag/halozat.js';

export function mtFelhasznalok(r) {
  if (!r.mtFelhasznalok) r.mtFelhasznalok = [{ nev: 'admin', csoport: 'full', jelszo: '', letiltva: false, komment: '' }];
  return r.mtFelhasznalok;
}

const van = (r) => mtFelhasznalok(r).some((u) => u.csoport === 'full' && !u.letiltva);

export const userMenu = {
  lista: true,
  nevMezo: 'name',
  szekcio: null,
  elemek: (r) => mtFelhasznalok(r),
  tulajdonsagok: [
    { nev: 'name', tipus: 'nev', mezo: 'nev', kotelezo: true, sugo: 'A felhasználó neve' },
    { nev: 'group', tipus: 'enum', ertekek: ['full', 'read', 'write'], mezo: 'csoport', kotelezo: true, sugo: 'Jogosultsági csoport (full = mindent szabad)' },
    { nev: 'password', tipus: 'szoveg', mezo: 'jelszo', olvas: () => '', sugo: 'A jelszó (nem olvasható vissza)' },
    { nev: 'disabled', tipus: 'bool', mezo: 'letiltva', alap: false, sugo: 'Le van-e tiltva' },
  ],
  zaszlok: [{ betu: 'X', nev: 'DISABLED', fn: (e) => !!e.letiltva, csakHaVan: true }],
  oszlopok: [{ cim: 'NAME', ertek: (e) => e.nev }, { cim: 'GROUP', ertek: (e) => e.csoport }],
  hozzaad(r, ertekek) {
    if (ertekek.name && mtFelhasznalok(r).some((u) => u.nev === ertekek.name)) return 'failure: user with the same name already exists';
    const u = { nev: '', csoport: 'read', jelszo: '', letiltva: false, komment: '' };
    mtFelhasznalok(r).push(u);
    return { elem: u };
  },
  torol(r, e) {
    r.mtFelhasznalok = mtFelhasznalok(r).filter((x) => x !== e);
    if (!van(r)) r.mtFelhasznalok.push(e);
  },
  utana(r) {
    // Az utolsó teljes jogú felhasználót nem lehet elveszíteni.
    if (!van(r)) mtFelhasznalok(r)[0].letiltva = false;
  },
};

const jegyzet = (r) => r.mtNote || (r.mtNote = { szoveg: '', megjelenik: true });

export const noteMenu = {
  lista: false,
  szekcio: '/system note',
  tulajdonsagok: [
    { nev: 'note', tipus: 'szoveg', sugo: 'A belépéskor megjelenő szöveg', olvas: (r) => jegyzet(r).szoveg, ir: (r, v) => { jegyzet(r).szoveg = v; }, alap: '' },
    { nev: 'show-at-login', tipus: 'bool', sugo: 'Megjelenjen-e belépéskor', olvas: (r) => jegyzet(r).megjelenik, ir: (r, v) => { jegyzet(r).megjelenik = v; }, alap: true },
  ],
};

export const sshMenu = {
  lista: false,
  szekcio: '/ip ssh',
  tulajdonsagok: [
    { nev: 'strong-crypto', tipus: 'bool', sugo: 'Csak erős titkosítás', olvas: (r) => !!r.mtErosSsh, ir: (r, v) => { r.mtErosSsh = v; }, alap: false },
  ],
};

export const fileMenu = {
  lista: true,
  csakOlvas: true,
  torolheto: true,
  nevMezo: 'name',
  szekcio: null,
  elemek: (r) => r.mtFajlok || [],
  tulajdonsagok: [{ nev: 'name', tipus: 'nev', olvas: (e) => e.nev, csakOlvas: true, sugo: 'A fájl neve' }],
  zaszlok: [],
  oszlopok: [{ cim: 'NAME', ertek: (e) => e.nev }, { cim: 'TYPE', ertek: (e) => e.tipus }],
  torol(r, e) {
    r.mtFajlok = (r.mtFajlok || []).filter((x) => x !== e);
  },
};

export function fajlMent(r, nev, tipus) {
  const teljes = nev.endsWith(`.${tipus === 'script' ? 'rsc' : tipus}`) ? nev : `${nev}.${tipus === 'script' ? 'rsc' : tipus}`;
  r.mtFajlok = [...(r.mtFajlok || []).filter((f) => f.nev !== teljes), { nev: teljes, tipus }];
}

/** Saját parancsok egy menüben (parancssor.js): név → { sugo, parameterek, futtat(r, ertekek) }. */
export const backupParancsok = {
  save: {
    sugo: 'A teljes beállítás mentése egy fájlba',
    parameterek: [{ nev: 'name', tipus: 'szoveg', sugo: 'A mentés neve' }],
    futtat(r, { name }) {
      fajlMent(r, name || r.hostname, 'backup');
      return { kimenet: ['Saving system configuration', 'Configuration backup saved'], valtozott: true };
    },
  },
};

export const systemParancsok = {
  reboot: {
    sugo: 'Az eszköz újraindítása',
    parameterek: [],
    futtat(r) {
      return {
        kimenet: [],
        kerdes: {
          prompt: 'Reboot, yes? [y/N]: ',
          folytat: (v) => {
            if (!/^y(es)?$/i.test(v.trim())) return { kimenet: [] };
            const portok = r.portok.filter((p) => !p.leallitva);
            for (const p of portok) {
              p.leallitva = true;
              portValtozott(r, p);
            }
            for (const p of portok) {
              p.leallitva = false;
              portValtozott(r, p);
            }
            for (const [ip, b] of Object.entries(r.arpTabla || {})) if (!b.statikus) delete r.arpTabla[ip];
            Object.defineProperty(r, 'ujraindulasok', { value: (r.ujraindulasok || 0) + 1, enumerable: false, writable: true, configurable: true });
            return {
              kimenet: ['system will reboot shortly', { varj: 1500 }, '[Szimulátor] A router újraindult. A RouterOS a beállításokat azonnal menti, ezért minden megmaradt.'],
              valtozott: true,
              ujraindult: true,
            };
          },
        },
      };
    },
  },
};
