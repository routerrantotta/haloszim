/**
 * SSH-kapcsolat egy PC parancssorából: a TCP 22-es port próbája, jelszókérés, majd a távoli eszköz
 * parancssora a PC ablakában (amíg ki nem lépnek belőle).
 */
import { tcpKapcsolodik } from '../mag/vegpont.js';
import { munkamenetKeszit } from '../gyartok/index.js';
import { bannerSorok, felhasznaloKeres } from '../gyartok/ios/biztonsag.js';
import { mtFelhasznalok } from '../gyartok/routeros/menuk-alap.js';
import { ervenyesIp } from '../mag/ip.js';
import { junosHash, junosFelhasznalo } from '../modell/junos-hitelesites.js';

const HASZNALAT = ['usage: ssh [-l login_name] [user@]hostname', ''];

export function sshParancs(pm, arg) {
  let nev = null;
  let cel = null;
  for (let i = 0; i < arg.length; i++) {
    if (arg[i] === '-l') nev = arg[++i];
    else if (arg[i].includes('@')) [nev, cel] = arg[i].split('@');
    else cel = arg[i];
  }
  if (!nev || !cel) return HASZNALAT;
  if (!ervenyesIp(cel)) return [`ssh: Could not resolve hostname ${cel}: No such host is known.`, ''];
  return [{ folyamat: (kiir, kesz) => kapcsolodik(pm, nev, cel, kiir, kesz) }];
}

function kapcsolodik(pm, nev, cel, kiir, kesz) {
  tcpKapcsolodik(pm.halozat, pm.eszkoz, cel, 22, (e) => {
    const r = pm.halozat.eszkozok.find((x) => x.tipus === 'router' && x.portok.some((p) => p.ip === cel));
    // Cisco-n RSA-kulcs nélkül nincs SSH (a nem „szigorú” feladatokban a TCP-port ettől még válaszol).
    const kulcsNelkul = r && r.gyarto !== 'mikrotik' && r.gyarto !== 'juniper' && !(r.biztonsag && r.biztonsag.rsaBit);
    if (e.fajta !== 'kapcsolodott' || !r || kulcsNelkul) {
      const idotullepes = !kulcsNelkul && e.fajta !== 'kapcsolodott' && e.fajta !== 'elutasitva';
      kiir(`ssh: connect to host ${cel} port 22: ${idotullepes ? 'Connection timed out' : 'Connection refused'}`);
      if (kulcsNelkul) kiir('[Szimulátor] A routeren még nincs RSA-kulcs (crypto key generate rsa), ezért nem fut az SSH.');
      else if (e.fajta === 'elutasitva') kiir('[Szimulátor] A port zárva: nézd meg a transport input / access-class (MikroTiken az /ip service) beállítást.');
      kiir('');
      return kesz();
    }
    jelszoKeres(pm, r, nev, cel, 0);
    kesz();
  });
}

function jelszoKeres(pm, r, nev, cel, proba) {
  pm.varakozas = {
    prompt: `${nev}@${cel}'s password: `,
    valasz: (jelszo) => {
      const mt = r.gyarto === 'mikrotik';
      const junos = r.gyarto === 'juniper';
      const f = junos ? junosFelhasznalo(r, nev)
        : mt ? mtFelhasznalok(r).find((x) => x.nev === nev && !x.letiltva) : felhasznaloKeres(r, nev);
      const helyi = mt || junos || ((r.biztonsag && r.biztonsag.vty) && r.vty && r.vty.login === 'local');
      const jo = f && (junos ? f.hash === junosHash(jelszo) : f.jelszo === jelszo);
      if (!helyi || !jo) {
        if (proba < 2) {
          jelszoKeres(pm, r, nev, cel, proba + 1);
          return ['Permission denied, please try again.'];
        }
        const ki = [`${nev}@${cel}: Permission denied (publickey,password,keyboard-interactive).`, ''];
        if (!helyi) ki.splice(1, 0, '[Szimulátor] Az SSH-hoz a VTY-vonalakon „login local” és egy helyi felhasználó (username …) kell.');
        return ki;
      }
      return belep(pm, r, f, cel);
    },
  };
}

function belep(pm, r, f, cel) {
  const mm = munkamenetKeszit(r, pm.halozat.ora);
  const bezar = () => {
    pm.tavoli = null;
    pm.zaras = `Connection to ${cel} closed.`;
  };
  mm.bezar = bezar;
  pm.tavoli = mm;
  r.sshBelepett = f.nev;
  if (r.gyarto === 'juniper') {
    mm.felhasznalo = f.nev;
    return [...(r.junosUzenet ? [r.junosUzenet, ''] : []), '--- JUNOS-szerű parancssor ---'];
  }
  if (r.gyarto === 'mikrotik') {
    mm.felhasznalo = f.nev;
    const n = r.mtNote;
    return [...(n && n.megjelenik && n.szoveg ? [n.szoveg, ''] : []), ''];
  }
  if (f.priv === 15) mm.mod = 'priv';
  return ['', ...bannerSorok(r)];
}
