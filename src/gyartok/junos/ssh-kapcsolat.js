/**
 * Hálózati kezelés (SSH egy PC-ről a switch irb címére) a Junos-szerű parancssorhoz.
 *
 * A konzol mindig működik. SSH-nál figyeljük, él-e az út a kezelő PC és a switch címe között; ha egy
 * commit elvágja, a kapcsolat megszakad, és a prompt a PC parancssorára vált. A „commit confirmed”
 * időzítője ettől függetlenül fut: ha nem jön megerősítés, a switch visszaállítja az előző konfigurációt.
 *
 * Egyszerűsítés: a kezelő PC közvetlenül a switch egyik portján van.
 */
import { ipSzam, halozatSzam, prefixHossz } from '../../mag/ip.js';

/** A kapcsolat ellenőrzése ilyen sűrűn (ms, szimulált idő). */
const FIGYELES = 1000;
/** Ennyi ideig tartó elérhetetlenség után szakad meg a kapcsolat (ms). */
const TURES = 3000;

/** Eléri-e a PC a switch adott irb címét. */
export function junosKezelhetoE(h, pc, sw, ip) {
  if (!pc.ip || !pc.maszk || !pc.portok[0].fent) return false;
  const irb = (sw.sviK || []).find((x) => x.ip === ip && x.fent && !x.leallitva);
  if (!irb) return false;
  for (const maszk of [pc.maszk, irb.maszk]) {
    const hossz = prefixHossz(maszk);
    if (halozatSzam(ipSzam(pc.ip), hossz) !== halozatSzam(ipSzam(ip), hossz)) return false;
  }
  const k = h.kabelVege(pc, pc.portok[0]);
  if (!k) return false;
  const tul = k.a.eszkoz === pc ? k.b : k.a;
  if (tul.eszkoz !== sw || !tul.port.fent || tul.port.routed) return false;
  return (tul.port.mod === 'trunk' ? tul.port.nativVlan : tul.port.accessVlan) === irb.vlan;
}

/** A JunosMunkamenet metódusai SSH-s kezeléshez (Object.assign a prototípusra). */
export const SSH_KAPCSOLAT = {
  kapcsolatBeallit(kapcsolat) {
    this.kapcsolat = kapcsolat && kapcsolat.mod === 'ssh' ? { ...kapcsolat } : { mod: 'konzol' };
    this.allapot = 'el';
    this.ujraBelepesek = 0;
    this.rosszIdo = null;
    this.figyeles = null;
    if (this.kapcsolat.mod === 'ssh') this.figyelesIndit();
  },

  figyelesIndit() {
    if (this.figyeles) return;
    const tick = () => {
      this.figyeles = null;
      if (this.allapot !== 'el' || this.kapcsolat.mod !== 'ssh') return;
      this.kapcsolatEllenoriz();
      if (this.allapot === 'el') this.figyeles = this.ora.utemez(FIGYELES, tick);
    };
    this.figyeles = this.ora.utemez(FIGYELES, tick);
  },

  kapcsolatEllenoriz() {
    const h = this.eszkoz.halozat;
    if (this.allapot !== 'el' || this.kapcsolat.mod !== 'ssh' || !h) return;
    if (junosKezelhetoE(h, this.kapcsolat.honnan, this.eszkoz, this.kapcsolat.ip)) {
      this.rosszIdo = null;
      return;
    }
    if (this.rosszIdo === null) this.rosszIdo = this.ora.ido;
    else if (this.ora.ido - this.rosszIdo >= TURES) this.megszakad();
  },

  megszakad() {
    const k = this.kapcsolat;
    const h = this.eszkoz.halozat;
    const ki = (sor) => h.esemeny({ tipus: 'naplo', eszkoz: this.eszkoz, sor });
    this.allapot = 'megszakadt';
    this.varakozas = null;
    this.rosszIdo = null;
    this.mod = 'priv';
    this.szint = [];
    ki(`[Szimulátor] Megszakadt a kapcsolat: ${k.honnan.hostname} nem éri el a switch ${k.ip} címét (az SSH-kapcsolat lefagyott, majd bezárult).`);
    ki(this.eszkoz.junos.megerosites
      ? '[Szimulátor] „commit confirmed” van folyamatban: ha nem erősíted meg, a switch visszaállítja az előző konfigurációt.'
      : '[Szimulátor] A változtatás végleges (nem „commit confirmed” volt). Ha a switch egyik címét sem éred el, csak a konzolkábel segít.');
    ki('[Szimulátor] Most a gép parancssorában vagy: ssh admin@<cím> vagy konzol (a ? megmutatja).');
    this.ertesit();
  },

  pcParancs(sor) {
    const s = sor.trim();
    if (!s) return [];
    const belep = (kapcsolat) => {
      this.kapcsolat = kapcsolat;
      this.allapot = 'el';
      this.ujraBelepesek++;
      this.mod = 'priv';
      this.szint = [];
      this.rosszIdo = null;
    };
    if (/^konzol$/i.test(s)) {
      belep({ mod: 'konzol' });
      this.ertesit();
      return [`[Szimulátor] A konzolkábellel csatlakoztál ${this.eszkoz.hostname} soros portjára (ehhez a valóságban oda kell menni a switchhez).`];
    }
    const m = /^ssh\s+(?:(\S+)@)?(\d+\.\d+\.\d+\.\d+)$/i.exec(s);
    if (!m) return [/^ssh\b/i.test(s) ? 'usage: ssh [user@]hostname' : `[Szimulátor] Itt csak az ssh és a konzol parancs működik; a gép többi parancsához kattints a rajzon a gépre (${this.kapcsolat.honnan.hostname}).`];
    const honnan = this.kapcsolat.honnan;
    if (!junosKezelhetoE(this.eszkoz.halozat, honnan, this.eszkoz, m[2])) return [{ varj: 1500 }, `ssh: connect to host ${m[2]} port 22: Connection timed out`];
    belep({ mod: 'ssh', honnan, ip: m[2] });
    this.figyelesIndit();
    this.ertesit();
    return [`[Szimulátor] Bejelentkezve: ${this.eszkoz.hostname} (${m[2]}), felhasználó: ${m[1] || 'root'}.`];
  },
};
