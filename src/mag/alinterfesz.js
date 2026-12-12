/**
 * Al-interfészek a routeren (router-on-a-stick): egy fizikai porton VLAN-onként egy virtuális port.
 *
 *   Ciscón:    interface GigabitEthernet0/0/0.10  +  encapsulation dot1Q 10
 *   MikroTiken: /interface vlan add name=vlan10 vlan-id=10 interface=ether1
 *
 * A virtuális port a router-mag szemében ugyanolyan port (ip, maszk, mac, fent), mint a fizikai:
 * küldéskor a keretre rákerül a 802.1Q-címke (a natív VLAN-nál nem), és a fizikai porton megy ki;
 * fogadáskor a címke alapján a routerFogad (mag/router.js) választja ki.
 */
import { ujRouterPort } from '../modell/router.js';

/**
 * Új al-interfész a `szulo` fizikai porton. Amíg nincs VLAN-száma (vlan === null), nem működik.
 * @param {Object} r
 * @param {Object} szulo – a fizikai port
 * @param {string} nev
 * @param {string} rovid
 */
export function ujAlinterfesz(r, szulo, nev, rovid) {
  const p = ujRouterPort(r.hostname, szulo.tipus, `${szulo.szam}.${nev.split('.')[1] || 0}`, nev, rovid);
  Object.assign(p, { al: true, virtualis: true, szulo: szulo.nev, vlan: null, nativ: false, leallitva: false, komment: '' });
  Object.defineProperty(p, 'fent', {
    get: () => p.vlan !== null && !szulo.leallitva && !!szulo.fent, set: () => {}, enumerable: false, configurable: true,
  });
  Object.defineProperty(p, 'mac', { get: () => szulo.mac, set: () => {}, enumerable: false, configurable: true });
  p.kuld = (keret) => {
    if (!p.fent || p.leallitva) return;
    r.halozat.kuld(r, szulo, p.nativ ? keret : { ...keret, vlan: p.vlan });
  };
  return p;
}

/** A fizikai port al-interfészei. */
export function alinterfeszek(r, szulo) {
  return (r.portok || []).filter((x) => x.al && x.szulo === szulo.nev);
}

/**
 * Melyik al-interfésznek szól a fizikai porton érkezett keret.
 * @returns {Object|null|undefined} – az al-interfész; null: nincs az al-interfészek között (a fizikai porté
 *   a címke nélküli keret); undefined: címkés keret, amelyhez nincs al-interfész (el kell dobni)
 */
export function erkezoAlinterfesz(r, port, keret) {
  const lista = alinterfeszek(r, port);
  if (keret.vlan !== undefined) return lista.find((x) => x.vlan === keret.vlan);
  return lista.find((x) => x.nativ) || null;
}
