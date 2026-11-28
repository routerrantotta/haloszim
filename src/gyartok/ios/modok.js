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
 *
 * Mezők:
 *   prompt(hostname)  – a prompt szövege
 *   exec              – exec mód-e (itt az ismeretlen szót gépnévnek veszi az eszköz)
 *   konfig            – konfigurációs mód-e (end, Ctrl+Z, do működik)
 *   visszaesik        – ha a parancs itt ismeretlen, ebben a módban is megpróbálja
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
    prompt: (h) => `${h}(config-if)#`,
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
  'konfig-mst': {
    prompt: (h) => `${h}(config-mst)#`,
    konfig: true,
    visszaesik: 'konfig',
    tortenet: 'konfig',
    sugoFejlec: 'MST configuration commands:',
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
export const ALMODOK = KONFIG_MODOK.filter((m) => m !== 'konfig');
