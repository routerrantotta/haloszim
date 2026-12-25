/**
 * IOS alapbeállítás és SSH a routeren: jelszavak, helyi felhasználók, banner, konzol, domain-név,
 * RSA-kulcs, ip ssh version, mentés, startup-config, reload. A súgó- és magyarázó szövegek sajátok.
 */
import { SZO } from './alap.js';
import { routerKonfiguracio } from '../kimenetek/router.js';
import { pillanatkep, visszatolt, rejtettMezo } from '../../../modell/ios-mentes.js';
import { portValtozott } from '../../../mag/halozat.js';
import { ripValtozott } from '../../../mag/rip.js';
import { ospfValtozott } from '../../../mag/ospf.js';
import { eigrpValtozott } from '../../../mag/eigrp.js';
import { bgpValtozott } from '../../../mag/bgp.js';
import { bizt, felhasznaloKeres, bejelentkezes } from '../biztonsag.js';

const W = (szo, sugo) => ({ szo, sugo });
const P = (kulcs, sugo, extra = {}) => ({ param: 'szo', kulcs, sugo, ...extra });
const k = (szavak, vegrehajt, modok = ['konfig']) => ({ modok, szavak, vegrehajt });

/** A jelszó elég hosszú-e (security passwords min-length). */
function hosszJo(ctx, jelszo) {
  const min = bizt(ctx.eszkoz).minHossz;
  if (jelszo.length >= min) return true;
  ctx.kiir(`% Password too short - must be at least ${min} characters. Password configuration failed`);
  return false;
}

// ---------- mentés, startup-config, reload ----------

export function konfiguracioMent(r) {
  rejtettMezo(r, 'startup', { adat: pillanatkep(r), szoveg: routerKonfiguracio(r) });
}

/** Megegyezik-e a mentett konfiguráció a futóval. */
export function mentveVan(r) {
  return !!r.startup && r.startup.szoveg.join('\n') === routerKonfiguracio(r).join('\n');
}

export function mentes(ctx) {
  konfiguracioMent(ctx.eszkoz);
  ctx.kiir('Building configuration...', '[OK]');
}

function ujraindit(ctx) {
  const r = ctx.eszkoz;
  const m = r.startup ? r.startup.adat : r.indulo;
  for (const p of r.portok) {
    p.leallitva = true;
    portValtozott(r, p);
  }
  if (m) visszatolt(r, m);
  for (const p of r.portok) portValtozott(r, p);
  if (r.halozat) {
    ripValtozott(r, { keres: true });
    ospfValtozott(r);
    eigrpValtozott(r);
    bgpValtozott(r);
    r.halozat.esemeny({ tipus: 'allapot' });
  }
  rejtettMezo(r, 'ujraindulasok', (r.ujraindulasok || 0) + 1);
}

function reloadMegerosit(ctx) {
  ctx.kerdez('Proceed with reload? [confirm]', (v, c) => {
    if (v.trim() !== '' && !'yes'.startsWith(v.trim().toLowerCase())) return;
    c.naplo('%SYS-5-RELOAD: Reload requested by console. Reload Reason: Reload Command.');
    c.varj(1500);
    ujraindit(c);
    c.kiir('', 'System Bootstrap ...', '[Szimulátor] A router újraindult: a startup-config töltődött be (ami nem volt mentve, elveszett).', '');
    if (c.tavoli) {
      c.kiir('Connection closed by remote host.');
      c.bezar();
      return;
    }
    c.kiir('Press RETURN to get started.', '');
    c.modValt('felhasznalo');
    c.kerdez('', (_, c2) => bejelentkezes(c2));
  });
}

function reload(ctx) {
  if (mentveVan(ctx.eszkoz)) return reloadMegerosit(ctx);
  ctx.kerdez('System configuration has been modified. Save? [yes/no]: ', function valasz(v, c) {
    const s = v.trim().toLowerCase();
    if (s && 'yes'.startsWith(s)) mentes(c);
    else if (!s || !'no'.startsWith(s)) {
      c.kiir("% Please answer 'yes' or 'no'.");
      c.kerdez('System configuration has been modified. Save? [yes/no]: ', valasz);
      return;
    }
    reloadMegerosit(c);
  });
}

// ---------- SSH ----------

function kulcsGeneral(ctx, bit) {
  const r = ctx.eszkoz;
  const b = bizt(r);
  const kesz = (c, n) => {
    if (!Number.isInteger(n) || n < 360 || n > 4096) {
      c.kiir('% A decimal number between 360 and 4096.');
      return;
    }
    b.rsaBit = n;
    c.kiir(`% Generating ${n} bit RSA keys, keys will be non-exportable...`, '[OK] (elapsed time was 1 seconds)', '');
    c.naplo('%SSH-5-ENABLED: SSH 1.99 has been enabled');
    if (n < 768) c.kiir('[Szimulátor] A 2-es SSH-verzióhoz legalább 768 bites kulcs kell (ajánlott: 2048).');
  };
  if (r.hostname === 'Router') return ctx.kiir('% Please define a hostname other than Router.');
  if (!b.domain) return ctx.kiir('% Please define a domain-name first.');
  ctx.kiir(`The name for the keys will be: ${r.hostname}.${b.domain}`);
  if (bit !== undefined) return kesz(ctx, bit);
  ctx.kiir('Choose the size of the key modulus in the range of 360 to 4096 for your',
    '  General Purpose Keys. Choosing a key modulus greater than 512 may take', '  a few minutes.', '');
  ctx.kerdez('How many bits in the modulus [512]: ', (v, c) => kesz(c, v.trim() === '' ? 512 : Number(v.trim())));
}

function showIpSsh(ctx) {
  const b = bizt(ctx.eszkoz);
  if (!b.rsaBit) {
    ctx.kiir('SSH Disabled - version 1.99', '%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).',
      'Authentication timeout: 120 secs; Authentication retries: 3');
    return;
  }
  ctx.kiir(`SSH Enabled - version ${b.sshVerzio === 2 ? '2.0' : '1.99'}`, 'Authentication timeout: 120 secs; Authentication retries: 3');
}

// ---------- banner ----------

function banner(ctx, { szoveg }) {
  const jel = szoveg[0];
  const r = ctx.eszkoz;
  const maradek = szoveg.slice(1);
  const vege = maradek.indexOf(jel);
  if (vege >= 0) {
    bizt(r).banner = maradek.slice(0, vege);
    return;
  }
  const sorok = maradek ? [maradek] : [];
  ctx.kiir(`Enter TEXT message.  End with the character '${jel}'.`);
  const gyujt = (v, c) => {
    const i = v.indexOf(jel);
    if (i >= 0) {
      if (i > 0) sorok.push(v.slice(0, i));
      bizt(c.eszkoz).banner = sorok.join('\n');
      return;
    }
    sorok.push(v);
    c.kerdez('', gyujt);
  };
  ctx.kerdez('', gyujt);
}

// ---------- felhasználók, jelszavak ----------

const USER = [W('username', 'Helyi felhasználó felvétele'), P('nev', 'A felhasználó neve')];
const PRIV = [W('privilege', 'Jogosultsági szint'), { param: 'szam', kulcs: 'priv', min: 0, max: 15, sugo: 'A szint (15 = rendszergazda)' }];

function felhasznalo(tipus) {
  return (ctx, { nev, priv, jelszo }) => {
    if (!hosszJo(ctx, jelszo)) return;
    const b = bizt(ctx.eszkoz);
    const regi = felhasznaloKeres(ctx.eszkoz, nev);
    const uj = { nev, priv: priv === undefined ? (regi ? regi.priv : 1) : priv, tipus, jelszo };
    if (regi) Object.assign(regi, uj);
    else b.felhasznalok.push(uj);
  };
}

const felhasznaloParancsok = ['secret', 'password'].flatMap((t) => {
  const vege = [W(t, t === 'secret' ? 'Titkosítva (hash) tárolt jelszó' : 'Egyszerű jelszó'), P('jelszo', 'A jelszó')];
  return [k([...USER, ...vege], felhasznalo(t)), k([...USER, ...PRIV, ...vege], felhasznalo(t))];
});

const enableJelszo = (mezo) => (ctx, { jelszo }) => {
  if (hosszJo(ctx, jelszo)) bizt(ctx.eszkoz)[mezo] = jelszo;
};
const ENABLE = W('enable', 'A privilegizált mód jelszava');
const SERVICE = [W('service', 'Szolgáltatások'), W('password-encryption', 'A jelszavak elrejtése a konfigurációban')];
const SEC = [W('security', 'Biztonsági beállítások'), W('passwords', 'Jelszavakra vonatkozó szabályok'), W('min-length', 'Legrövidebb megengedett jelszó')];
const DOMAIN_LOOKUP = [W('ip', 'IP-beállítások'), W('domain-lookup', 'Névfeloldás az elgépelt szavakra')];
const CRYPTO = [W('crypto', 'Titkosítás'), W('key', 'Kulcsok'), W('generate', 'Kulcspár készítése'), W('rsa', 'RSA kulcspár')];
const MODULUS = [W('modulus', 'A kulcs mérete'), { param: 'szam', kulcs: 'bit', min: 360, max: 4096, sugo: 'Bitek száma' }];
const domainBe = (ctx, { nev }) => { bizt(ctx.eszkoz).domain = nev; };

export const alapBiztonsagParancsok = [
  k([ENABLE, W('secret', 'Hash-elt jelszó (ezt használd)'), P('jelszo', 'A jelszó')], enableJelszo('enableSecret')),
  k([ENABLE, W('password', 'Egyszerű jelszó (elavult)'), P('jelszo', 'A jelszó')], enableJelszo('enablePassword')),
  k([SZO.no, ENABLE, W('secret', 'A hash-elt jelszó törlése')], (ctx) => { bizt(ctx.eszkoz).enableSecret = ''; }),
  k([SZO.no, ENABLE, W('password', 'Az egyszerű jelszó törlése')], (ctx) => { bizt(ctx.eszkoz).enablePassword = ''; }),
  ...felhasznaloParancsok,
  k([SZO.no, ...USER], (ctx, { nev }) => {
    const b = bizt(ctx.eszkoz);
    b.felhasznalok = b.felhasznalok.filter((f) => f.nev !== nev);
  }),
  k(SERVICE, (ctx) => { bizt(ctx.eszkoz).titkositas = true; }),
  k([SZO.no, ...SERVICE], (ctx) => { bizt(ctx.eszkoz).titkositas = false; }),
  k([...SEC, { param: 'szam', kulcs: 'n', min: 0, max: 16, sugo: 'Karakterek száma' }], (ctx, { n }) => { bizt(ctx.eszkoz).minHossz = n; }),
  k([W('banner', 'Üzenet a belépéskor'), W('motd', 'A nap üzenete'), { param: 'sor', kulcs: 'szoveg', sugo: 'Határolójel, szöveg, határolójel: #Tilos!#' }], banner),
  k([SZO.no, W('banner', 'Üzenet a belépéskor'), W('motd', 'A nap üzenete')], (ctx) => { bizt(ctx.eszkoz).banner = ''; }),
  k([SZO.no, ...DOMAIN_LOOKUP], (ctx) => { bizt(ctx.eszkoz).domainLookup = false; }),
  k(DOMAIN_LOOKUP, (ctx) => { bizt(ctx.eszkoz).domainLookup = true; }),
  k([W('ip', 'IP-beállítások'), W('domain-name', 'A router tartományneve'), P('nev', 'Pl. ceg.lan')], domainBe),
  k([W('ip', 'IP-beállítások'), W('domain', 'Tartománybeállítások'), W('name', 'A router tartományneve'), P('nev', 'Pl. ceg.lan')], domainBe),
  k(CRYPTO, (ctx) => kulcsGeneral(ctx)),
  k([...CRYPTO, ...MODULUS], (ctx, { bit }) => kulcsGeneral(ctx, bit)),
  k([...CRYPTO, W('general-keys', 'Egy kulcspár mindenre'), ...MODULUS], (ctx, { bit }) => kulcsGeneral(ctx, bit)),
  k([W('crypto', 'Titkosítás'), W('key', 'Kulcsok'), W('zeroize', 'Törlés'), W('rsa', 'RSA kulcsok')], (ctx) => { bizt(ctx.eszkoz).rsaBit = 0; }),
  k([W('ip', 'IP-beállítások'), W('ssh', 'SSH'), W('version', 'Protokollverzió'), { param: 'szam', kulcs: 'v', min: 1, max: 2, sugo: '2 ajánlott' }], (ctx, { v }) => {
    const b = bizt(ctx.eszkoz);
    if (v === 2 && b.rsaBit < 768) return ctx.kiir('Please create RSA keys (of at least 768 bits size) to enable SSH v2.');
    b.sshVerzio = v;
  }),
  k([W('line', 'Vonalak (konzol, távoli elérés) beállítása'), W('console', 'A konzolport'), { param: 'szam', kulcs: 'n', min: 0, max: 0, sugo: 'A konzol száma' }],
    (ctx) => ctx.modValt('konfig-line', { vonal: 'con' })),
  k([W('logging', 'Naplóüzenetek'), W('synchronous', 'A naplóüzenet ne vágja szét a gépelést')], (ctx) => {
    (ctx.kontextus.vonal === 'con' ? bizt(ctx.eszkoz).con : bizt(ctx.eszkoz).vty).logging = true;
  }, ['konfig-line']),
  ...[false, true].map((mpIs) => k([W('exec-timeout', 'Tétlenségi idő, ami után kiléptet'), { param: 'szam', kulcs: 'perc', min: 0, max: 35791, sugo: 'Perc' },
    ...(mpIs ? [{ param: 'szam', kulcs: 'mp', min: 0, max: 2147483, sugo: 'Másodperc' }] : [])], (ctx, { perc, mp }) => {
    (ctx.kontextus.vonal === 'con' ? bizt(ctx.eszkoz).con : bizt(ctx.eszkoz).vty).idokorlat = [perc, mp || 0];
  }, ['konfig-line'])),

  k([W('copy', 'Fájl vagy konfiguráció másolása'), W('running-config', 'A futó konfiguráció'), W('startup-config', 'Az induló konfiguráció')], (ctx) => {
    ctx.kerdez('Destination filename [startup-config]? ', (v, c) => {
      if (v.trim() && v.trim() !== 'startup-config') c.kiir('[Szimulátor] Itt csak a startup-config lehet a cél.');
      else mentes(c);
    });
  }, ['priv']),
  { modok: ['priv'], lapozhato: true, szavak: [W('show', 'Állapot megjelenítése'), W('startup-config', 'A mentett (induló) konfiguráció')],
    vegrehajt(ctx) {
      const s = ctx.eszkoz.startup;
      if (!s) return ctx.kiir('startup-config is not present');
      ctx.kiir(`Using ${s.szoveg.join('\n').length} out of 33554432 bytes`, ...s.szoveg);
    } },
  k([W('reload', 'Az eszköz újraindítása')], reload, ['priv']),
  k([W('show', 'Állapot megjelenítése'), W('ip', 'IP-beállítások'), W('ssh', 'Az SSH-szerver állapota')], showIpSsh, ['priv', 'felhasznalo']),
];
