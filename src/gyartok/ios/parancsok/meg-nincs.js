/**
 * Valódi parancsok, amelyek a szimulátorban MÉG NINCSENEK meg.
 *
 * Miért kellenek? Két okból:
 *  1. A rövidítés így ugyanúgy viselkedik, mint a valódi eszközön: pl. „dis” a valódi
 *     switchen kétértelmű (disable, disconnect), itt is az.
 *  2. Ha a tanuló egy létező parancsot ír be, nem „hibás parancs” üzenetet kap (ami
 *     megtévesztő lenne), hanem azt, hogy ez a szimulátorban még nincs meg.
 *
 * Csak a parancsok NEVEI szerepelnek itt; a magyarázat saját szöveg.
 * Ha egy parancs elkészül, innen törölni kell, és a saját fájljába kerül.
 */

const MEG_NINCS = '(a szimulátorban még nincs meg)';

/** Mód → a még hiányzó parancsok nevei (több szóból is állhat, pl. „switchport trunk”). */
const LISTA = {
  felhasznalo: ['connect', 'disconnect', 'ping', 'ssh', 'telnet', 'terminal', 'traceroute', 'show interfaces', 'show vtp counters', 'show spanning-tree detail'],
  priv: ['clear', 'clock', 'connect', 'copy', 'debug', 'delete', 'dir', 'disconnect', 'erase', 'more',
    'ping', 'reload', 'setup', 'ssh', 'telnet', 'terminal', 'traceroute', 'undebug', 'write', 'show interfaces', 'show vtp counters'],
  konfig: ['aaa', 'access-list', 'banner', 'boot', 'cdp', 'clock', 'crypto', 'default', 'enable', 'ip',
    'line', 'logging', 'mac', 'ntp', 'service', 'snmp-server', 'username',
    'spanning-tree uplinkfast', 'spanning-tree backbonefast', 'spanning-tree etherchannel', 'spanning-tree transmit',
    'spanning-tree loopguard', 'spanning-tree mst forward-time', 'spanning-tree mst hello-time', 'spanning-tree mst max-age',
    'spanning-tree mst max-hops', 'vtp pruning', 'vtp interface', 'vtp file'],
  'konfig-if': ['cdp', 'description', 'duplex', 'ip', 'spanning-tree etherchannel', 'speed',
    'switchport port-security', 'switchport voice'],
  'konfig-if-tartomany': ['cdp', 'description', 'duplex', 'spanning-tree etherchannel', 'speed',
    'switchport port-security', 'switchport voice'],
};

/** A „még nincs meg” parancsok egy listából (mód → nevek). */
export function megNincsBol(lista) {
  return Object.entries(lista).flatMap(([mod, nevek]) =>
  nevek.map((nev) => ({
    modok: [mod],
    // Csak az utolsó szó új; az előtte lévők (pl. switchport) már meglévő parancsok szavai.
    szavak: nev.split(' ').map((szo) => ({ szo, sugo: MEG_NINCS })),
    nincsMeg: true,
    vegrehajt(ctx) {
      ctx.kiir(`[Szimulátor] A(z) „${nev}” parancs a valódi eszközön létezik, de a szimulátorban még nincs meg.`, '');
    },
  })),
  );
}

export const megNincsParancsok = [...megNincsBol(LISTA), {
  // Egy port teljes „show interfaces” kimenete a 2960-on még nincs meg (a „… switchport” alakja igen).
  modok: ['felhasznalo', 'priv'],
  szavak: [{ szo: 'show', sugo: MEG_NINCS }, { szo: 'interfaces', sugo: MEG_NINCS }, { param: 'interfesz', kulcs: 'interfesz', sugo: 'Az interfész neve' }],
  nincsMeg: true,
  vegrehajt(ctx) {
    ctx.kiir('[Szimulátor] A(z) „show interfaces <port>” parancs a valódi eszközön létezik, de a szimulátorban még nincs meg.', '');
  },
}];

/** A router még hiányzó parancsai. */
export const routerMegNincsParancsok = megNincsBol({
  felhasznalo: ['connect', 'disconnect', 'ssh', 'telnet', 'terminal', 'show version', 'show clock', 'show cdp',
    'show ipv6 neighbors'],
  priv: ['clock', 'connect', 'copy', 'delete', 'dir', 'disconnect', 'erase', 'more', 'reload', 'setup', 'ssh', 'telnet', 'terminal',
    'show version', 'show clock', 'show cdp', 'show startup-config', 'show ipv6 neighbors',
    'debug ip icmp', 'debug ip ospf events', 'debug ip ospf packet', 'clear arp-cache', 'clear ip ospf counters'],
  konfig: ['aaa', 'banner', 'boot', 'cdp', 'clock', 'crypto', 'enable', 'line', 'logging', 'ntp', 'service',
    'snmp-server', 'username', 'ip dhcp', 'ip domain-name', 'ip ssh', 'ip name-server',
    'ipv6 dhcp', 'ipv6 access-list', 'parameter-map'],
  'konfig-if': ['cdp', 'duplex', 'speed', 'ip helper-address',
    'ipv6 traffic-filter', 'ip summary-address', 'ipv6 nd', 'ip ospf retransmit-interval', 'ip ospf transmit-delay',
    'ipv6 ospf retransmit-interval', 'ipv6 ospf transmit-delay'],
  'konfig-router': ['distance', 'distribute-list', 'maximum-paths', 'neighbor', 'offset-list', 'redistribute'],
  'konfig-rtr': ['distance', 'maximum-paths', 'redistribute', 'split-horizon', 'poison-reverse', 'timers'],
  'konfig-ospf': ['area', 'distance', 'distribute-list', 'log-adjacency-changes', 'neighbor', 'redistribute', 'summary-address', 'timers'],
  'konfig-ospf6': ['area', 'distance', 'log-adjacency-changes', 'redistribute', 'summary-prefix', 'timers'],
  'konfig-eigrp': ['distance', 'distribute-list', 'eigrp stub', 'eigrp log-neighbor-changes', 'maximum-paths',
    'metric', 'neighbor', 'offset-list', 'redistribute', 'variance', 'traffic-share'],
  'konfig-bgp': ['address-family', 'aggregate-address', 'auto-summary', 'bgp bestpath', 'bgp default', 'default-information',
    'distance', 'maximum-paths', 'redistribute', 'synchronization', 'timers'],
  'konfig-line': ['exec-timeout', 'logging', 'privilege', 'history'],
  'konfig-eigrp6': ['distance', 'distribute-list', 'eigrp stub', 'eigrp log-neighbor-changes', 'maximum-paths',
    'metric', 'neighbor', 'redistribute', 'variance'],
});
