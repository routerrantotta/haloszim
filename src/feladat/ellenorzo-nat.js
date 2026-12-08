/**
 * Céltípusok a címfordításhoz (NAT / PAT) – gyártófüggetlenek.
 *   nat-oldal { eszkoz, port, oldal: 'inside'|'outside' }                       (Cisco)
 *   nat { eszkoz, forras, cel, proto?, port?, src?, dst?, dport?, mod? }
 *       – „száraz” próba: mivé alakítaná a router egy ÚJ kapcsolat első csomagját.
 *         src: a várt új forráscím (vagy „első-utolsó” tartomány); dst, dport: a várt új cél;
 *         mod: 'statikus' | 'dinamikus' | 'pat' | 'port-tovabbitas'
 */
import { natProba } from '../mag/nat.js';
import { routerPort } from '../modell/router.js';
import { ipSzam } from '../mag/ip.js';

const MOD_NEV = { statikus: 'statikus NAT', dinamikus: 'dinamikus NAT', pat: 'PAT', 'port-tovabbitas': 'port-továbbítás' };

function cimIllik(vart, ip) {
  const [a, b] = vart.split('-');
  return b ? ipSzam(ip) >= ipSzam(a) && ipSzam(ip) <= ipSzam(b) : ip === a;
}

export const NAT_CELOK = {
  'nat-oldal'(f, c) {
    const p = routerPort(f.eszkoz(c.eszkoz), c.port);
    return p.natOldal === c.oldal
      ? { ok: true, megjegyzes: `${c.port}: ip nat ${c.oldal}.` }
      : { ok: false, megjegyzes: `${c.port}: hiányzik az „ip nat ${c.oldal}”.` };
  },
  nat(f, c) {
    const r = f.eszkoz(c.eszkoz);
    const d = natProba(f.halozat, r, { forrasIp: c.forras, celIp: c.cel, protokoll: c.proto || 'tcp', port: c.port || 80 });
    const mit = `${c.forras} → ${c.cel}${c.port ? `:${c.port}` : ''}`;
    const nem = (s) => ({ ok: false, megjegyzes: `${mit}: ${s}.` });
    if (d.ok) return nem(d.ok);
    if (c.src && !cimIllik(c.src, d.src)) return nem(`a forráscím ${d.src} lenne (${c.src} kellene)`);
    if (c.dst && d.dst !== c.dst) return nem(`a célcím ${d.dst} lenne (${c.dst} kellene)`);
    if (c.dport && d.dport !== c.dport) return nem(`a célport ${d.dport} lenne (${c.dport} kellene)`);
    if (c.mod && d.mod !== c.mod) return nem(`a fordítás módja ${MOD_NEV[d.mod] || 'nincs fordítás'} (${MOD_NEV[c.mod]} kellene)`);
    return { ok: true, megjegyzes: `${mit}: a router ${d.src} → ${d.dst}${c.dport ? `:${d.dport}` : ''} alakra fordítja.` };
  },
};
