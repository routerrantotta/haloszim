/**
 * Az IOS-szerű parancssor módjai.
 *
 *   felhasznalo        Switch>                  (user EXEC)
 *   priv               Switch#                  (privileged EXEC, „enable” után)
 *   konfig             Switch(config)#          (global configuration)
 *   konfig-if          Switch(config-if)#       (egy interfész beállítása)
 *   konfig-if-tartomany Switch(config-if-range)# (több interfész egyszerre)
 *   konfig-vlan        Switch(config-vlan)#     (egy VLAN beállítása)
 *   konfig-mst         Switch(config-mst)#      (spanning-tree mst configuration: az MST-régió beállítása)
 *   konfig-if-l3       Switch(config-if)#       (L3 switch: routolt port – „no switchport” után; van IP-cím, nincs switchport)
 *   konfig-if-svi      Switch(config-if)#       (L3 switch: SVI, interface vlan N)
 *   konfig-router      Router(config-router)#   (router rip – a RIP beállításai)
 *   konfig-rtr         Router(config-rtr)#      (ipv6 router rip NÉV – a RIPng-folyamat beállításai)
 *   konfig-ospf        Router(config-router)#   (router ospf N – ugyanaz a prompt, mint a RIP-nél, de más parancsok)
 *   konfig-ospf6       Router(config-rtr)#      (ipv6 router ospf N – az OSPFv3-folyamat beállításai)
 *   konfig-eigrp       Router(config-router)#   (router eigrp AS – az EIGRP-folyamat beállításai)
 *   konfig-eigrp6      Router(config-rtr)#      (ipv6 router eigrp AS – az EIGRP IPv6-folyamata)
 *   konfig-bgp         Router(config-router)#   (router bgp AS – a BGP-folyamat beállításai)
 *   konfig-std-nacl    Router(config-std-nacl)# (ip access-list standard NÉV – egy standard ACL sorai)
 *   konfig-ext-nacl    Router(config-ext-nacl)# (ip access-list extended NÉV – egy kiterjesztett ACL sorai)
 *   konfig-line        Router(config-line)#     (line vty 0 4 – a távoli elérés vonalai)
 *   konfig-sec-zone    Router(config-sec-zone)# (zone security NÉV – egy ZBF-zóna)
 *   konfig-sec-zone-pair Router(config-sec-zone-pair)# (zone-pair security … – egy irány a zónák között)
 *   konfig-cmap        Router(config-cmap)#     (class-map type inspect … – mit válogat ki)
 *   konfig-pmap        Router(config-pmap)#     (policy-map type inspect NÉV – a szabályzat)
 *   konfig-pmap-c      Router(config-pmap-c)#   (a szabályzaton belül egy osztály: inspect / pass / drop)
 *   konfig-if-vrrp     Router(config-if-vrrp)#  (VRRPv3 csoport: vrrp N address-family ipv4|ipv6)
 *   konfig-track       Router(config-track)#    (track N … után)
 *
 * Mezők:
 *   prompt(hostname)  – a prompt szövege
 *   exec              – exec mód-e (itt az ismeretlen szót gépnévnek veszi az eszköz)
 *   konfig            – konfigurációs mód-e (end, Ctrl+Z, do működik)
 *   visszaesik        – ha a parancs itt ismeretlen, ebben a módban is megpróbálja
 *   sajatExit         – az „exit” nem a konfigurációs módba visz vissza (a mód maga írja le, hová)
 *   tortenet          – melyik előzménylistát használja (az IOS az exec és a konfig módokét külön tárolja)
 *   sugoFejlec        – a csak „?” beírásakor kiírt első sor
 */
export const MODOK = {
  felhasznalo: {
    prompt: (h) => `${h}>`,
    exec: true,
    tortenet: 'exec',
    sugoFejlec: 'Exec commands:',
  },
  priv: {
    prompt: (h) => `${h}#`,
    exec: true,
    tortenet: 'exec',
    sugoFejlec: 'Exec commands:',
  },
  konfig: {
    prompt: (h) => `${h}(config)#`,
    konfig: true,
    tortenet: 'konfig',
    sugoFejlec: 'Configure commands:',
  },
  'konfig-if': {
    // Al-interfészen (pl. GigabitEthernet0/0/0.10) a valódi router „config-subif” promptot ír.
    prompt: (h, k) => `${h}(config-${k && k.portok && String(k.portok[0]).includes('.') ? 'subif' : 'if'})#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Interface configuration commands:',
  },
  'konfig-if-l3': {
    prompt: (h) => `${h}(config-if)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Interface configuration commands:',
  },
  'konfig-if-svi': {
    prompt: (h) => `${h}(config-if)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Interface configuration commands:',
  },
  'konfig-if-tartomany': {
    prompt: (h) => `${h}(config-if-range)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Interface configuration commands:',
  },
  'konfig-router': {
    prompt: (h) => `${h}(config-router)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Router configuration commands:',
  },
  'konfig-rtr': {
    prompt: (h) => `${h}(config-rtr)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'IPv6 RIP router configuration commands:',
  },
  'konfig-ospf': {
    prompt: (h) => `${h}(config-router)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Router configuration commands:',
  },
  'konfig-ospf6': {
    prompt: (h) => `${h}(config-rtr)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Router configuration commands:',
  },
  'konfig-eigrp': {
    prompt: (h) => `${h}(config-router)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Router configuration commands:',
  },
  'konfig-eigrp6': {
    prompt: (h) => `${h}(config-rtr)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Router configuration commands:',
  },
  'konfig-bgp': {
    prompt: (h) => `${h}(config-router)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Router configuration commands:',
  },
  'konfig-routemap': {
    prompt: (h) => `${h}(config-route-map)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Route Map configuration commands:',
  },
  'konfig-mst': {
    prompt: (h) => `${h}(config-mst)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'MST configuration commands:',
  },
  'konfig-std-nacl': {
    prompt: (h) => `${h}(config-std-nacl)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Standard Access List configuration commands:',
  },
  'konfig-ext-nacl': {
    prompt: (h) => `${h}(config-ext-nacl)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Ext Access List configuration commands:',
  },
  'konfig-top-talkers': {
    prompt: (h) => `${h}(config-flow-top-talkers)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Top talkers configuration commands:',
  },
  'konfig-flow-record': {
    prompt: (h) => `${h}(config-flow-record)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Flow Record configuration commands:',
  },
  'konfig-flow-exporter': {
    prompt: (h) => `${h}(config-flow-exporter)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Flow Exporter configuration commands:',
  },
  'konfig-flow-monitor': {
    prompt: (h) => `${h}(config-flow-monitor)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Flow Monitor configuration commands:',
  },
  'konfig-dhcp': {
    prompt: (h) => `${h}(dhcp-config)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'DHCP pool configuration commands:',
  },
  'konfig-line': {
    prompt: (h) => `${h}(config-line)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Line configuration commands:',
  },
  'konfig-arp-nacl': {
    prompt: (h) => `${h}(config-arp-nacl)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'ARP access-list configuration commands:',
  },
  'konfig-sec-zone': {
    prompt: (h) => `${h}(config-sec-zone)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Security zone configuration commands:',
  },
  'konfig-sec-zone-pair': {
    prompt: (h) => `${h}(config-sec-zone-pair)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Security zone-pair configuration commands:',
  },
  'konfig-cmap': {
    prompt: (h) => `${h}(config-cmap)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Inspect class-map configuration commands:',
  },
  'konfig-pmap': {
    prompt: (h) => `${h}(config-pmap)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Policy-map configuration commands:',
  },
  'konfig-pmap-c': {
    prompt: (h) => `${h}(config-pmap-c)#`,
    konfig: true,
    visszaesik: 'konfig',
    sajatExit: true,
    tortenet: 'konfig',
    sugoFejlec: 'Policy-map class configuration commands:',
  },
  'konfig-if-vrrp': {
    prompt: (h) => `${h}(config-if-vrrp)#`,
    konfig: true,
    visszaesik: 'konfig-if',
    sajatExit: true,
    tortenet: 'konfig',
    sugoFejlec: 'VRRP group configuration commands:',
  },
  'konfig-sla': {
    prompt: (h) => `${h}(config-ip-sla)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'IP SLAs entry configuration commands:',
  },
  'konfig-sla-echo': {
    prompt: (h) => `${h}(config-ip-sla-echo)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'IP SLAs Icmp Echo Configuration Commands:',
  },
  'konfig-track': {
    prompt: (h) => `${h}(config-track)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'Tracking configuration commands:',
  },
  'konfig-vlan': {
    prompt: (h) => `${h}(config-vlan)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'VLAN configuration commands:',
  },
};

/** Az összes konfigurációs mód neve (ezekben él az end, exit, do). */
export const KONFIG_MODOK = Object.keys(MODOK).filter((m) => MODOK[m].konfig);

/** A konfigurációs almódok (ezekből az exit a konfig módba visz vissza). */
export const ALMODOK = KONFIG_MODOK.filter((m) => m !== 'konfig' && !MODOK[m].sajatExit);
