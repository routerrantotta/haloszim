# Változások

A legújabb van felül.

## v0.48 (2026-12-25) – Juniper: menedzsment-VLAN és commit confirmed

- A menedzsment-VLAN feladat (mgmt-1) Juniperen is megoldható: SSH-kapcsolat az ADMIN gépről az irb címre, megszakadás, commit confirmed automatikus visszaállással, megerősítés.
- Ezzel minden Juniperen megvalósítható feladatnak van Juniper változata (kimaradt 7 Cisco-saját: VTP, EIGRP, GLBP, HSRP, PAgP-s EtherChannel).

## v0.47 (2026-12-25) – Juniper: VSTP és MSTP

- A három STP-feladat (stp-1, stp-2, mt-stp-2) Juniperen is megoldható: protocols vstp / mstp, show spanning-tree VLAN-onként és példányonként, show spanning-tree mstp configuration.
- A mt-stp-2 Juniper változata Cisco–Juniper együttműködés (SW1 Cisco, SW2 és SW3 Juniper).

## v0.46 (2026-12-25) – Juniper: RIP és RIPng

- A RIPv2 és RIPng feladat (rip-1) Juniperen is megoldható: protocols rip/ripng csoportok, export házirendek, show rip neighbor, show route protocol rip.
- Junos-viselkedés: export házirend nélkül a router semmit sem hirdet; a RIP-útvonal preferenciája 100.

## v0.45 (2026-12-25) – Juniper: SPAN (analyzer) és NetFlow

- A span-1, netflow-1 és forgalom-gyak feladat Juniperen is megoldható.
- Új parancsok: forwarding-options analyzer (input ingress/egress, output interface/vlan), sampling instance … flow-server, family inet sampling, services flow-monitoring template, show forwarding-options analyzer, show services accounting flow.

## v0.44 (2026-12-25) – Juniper: NTP, syslog, SNMP

- A felugyelet-1, felugyelet-2 és felugyelet-gyak feladat Juniper routereken is megoldható.
- Új parancsok: system time-zone / ntp / syslog, snmp community / trap-group / location / contact / view / v3, show ntp associations, show ntp status, show system uptime, show log messages.

## v0.43 (2026-12-25) – Juniper: port security, DHCP snooping, DAI

- A portsec-1, portsec-2, portsec-gyak, snoop-1, dai-1 és snoop-gyak feladat Juniper switchen is megoldható.
- Új parancsok: switch-options interface-mac-limit / persistent-learning / static-mac, recovery-timeout, forwarding-options dhcp-security (arp-inspection, group, static-ip), show dhcp-security binding, show dhcp-security arp inspection statistics, clear ethernet-switching recovery-timeout.

## v0.42 (2026-12-25) – Juniper: VRRP

- Juniperen is megoldható: vrrp-1 (IPv4), vrrp-2 (IPv6, VRRPv3).
- Új Junos-szerű parancsok routeren: `vrrp-group`, `vrrp-inet6-group`, `protocols vrrp version-3`, `show vrrp summary`.

## v0.41 (2026-12-25) – Juniper: VLAN gyakorló és kapcsolás

- Juniperen is megoldható: vlan-gyak, switching-1, switching-2, switching-gyak.
- Új Junos-szerű parancsok switchen: statikus MAC-cím (`switch-options … static-mac`), MAC-öregedési idő (`global-mac-table-aging-time`), `speed`, `link-mode`, `no-auto-negotiation`, `show interfaces <port>`.

## v0.40 (2026-12-25) – Juniper: alapbeállítás/SSH és hálózati réteg

- Juniperen is megoldható: alap-1, retegek-1, retegek-2, retegek-gyak.
- Új Junos-szerű parancsok: root jelszó, felhasználó, belépési üzenet, SSH-beállítások, statikus ARP, ARP élettartam, proxy ARP, `request system reboot`, `rescue save`, `clear arp`, ping `ttl` és `size`.

## v0.39 (2026-12-25) – Juniper: biztonsági zónák és NAT

- Junos security zones, security policies, address-book és security nat (static, source, destination)
- Juniper változat: nat-1, nat-2, nat-gyak, zbf-gyak
- show security zones / policies / nat / flow session

## v0.38 (2026-12-25) – Juniper: tűzfalszűrő

- **Juniper változat az `acl-gyak` feladatban**, bemutatóval.
- **Junos tűzfalszűrő:** `firewall family inet filter` (from: cím, protokoll, port, `tcp-established`, `icmp-type`;
  then: `accept`, `discard`, `reject`, `count`), `family inet filter input | output`, a router védelme a `lo0` szűrőjével,
  `system services telnet | ssh`, `show firewall`.
- Javítás: a konfiguráció kiírásában a `term`-ek a létrehozás sorrendjében maradnak (eddig névsorba rendeződtek).

## v0.37 (2026-12-25) – Juniper: DHCP

- **Juniper változat a három DHCP-feladatban**, bemutatóval: `dhcp-1`, `dhcp-2`, `dhcp-gyak`.
- Új Junos-parancsok: `access address-assignment pool` (network, range, dhcp-attributes, host),
  `system services dhcp-local-server`, `forwarding-options dhcp-relay`, `family inet dhcp` (kliens),
  `show dhcp server binding | statistics`, `show dhcp client binding`.

## v0.36 (2026-12-25) – Juniper: BGP

- **Juniper változat a négy BGP-feladatban**, bemutatóval: `bgp-1`, `ibgp-1`, `bgp-gyak`, `bgp-szures`.
- Új Junos-parancsok: `routing-options autonomous-system`, `protocols bgp group`, házirendek (`prefix-list`, `as-path`,
  `local-preference`, `metric`, `as-path-prepend`, `next-hop self`), `show bgp summary | neighbor`,
  `show route protocol | advertising-protocol | receive-protocol bgp`, `clear bgp neighbor`.

## v0.35 – 2026-12-25 – Juniper: IRB, routolt port, RSTP és LACP

- **Juniper változat hét további feladatban** (Gyártó választó), bemutatóval:
  `svi-1`, `routed-1`, `stp-gyak`, `mt-stp-1`, `stp-3`, `etherchannel-1`, `etherchannel-gyak`.
- **Az EX switch már routol is:** IRB (`interfaces irb unit N`, `vlans X l3-interface irb.N`), routolt port
  (`family inet`), statikus útvonal; `show route`, `show arp`, `ping`, `traceroute`.
- **RSTP:** `protocols rstp` (bridge-priority, cost, edge, bpdu-block-on-edge, no-root-port, bpdu-timeout-action,
  disable, force-version stp), `layer2-control bpdu-block`, `clear error bpdu interface`,
  `show spanning-tree bridge|interface`.
- **LACP / link-aggregáció:** `chassis aggregated-devices`, `ether-options 802.3ad`, `ae` interfész
  (lacp active|passive, minimum-links), `show lacp interfaces`.
- Kimaradt: `etherchannel-2` (a PAgP csak Cisco), `vtp-1` (Junoson nincs VTP); a köteg terheléselosztásának
  (hash) állítása a Juniper-változatokban nem feladat.
- Egyszerűsítések: a switch portjain nincs gyári `unit 0` beállítás (valódi EX-en törölni kell, mielőtt a port
  köteg tagja vagy routolt port lesz); csak RSTP/STP (MSTP, VSTP nincs); a kimenetek valódi eszközön nem ellenőrzöttek.

## v0.34 – 2026-12-25 – Juniper router: statikus útvonalak és OSPF

- **Juniper változat tíz feladatban** (Gyártó választó, vagy `?feladat=ospf-1&gyarto=juniper`), bemutatóval:
  `roas-1`, `statikus-1`, `statikus-2`, `statikus-3`, `statikus-gyak`, `ospf-1`, `ospf-2`, `ospf-ter-1`, `ospf-ter-2`, `ospf-ter-gyak`.
- **Új eszköz:** SRX300 jellegű router (ge-0/0/0–7 és lo0, VLAN-címkés logikai egységek).
- **Beállítás:** interfaces (inet, inet6, mtu, vlan-tagging), routing-options (router-id, statikus és tartalék útvonal),
  protocols ospf / ospf3 (terület, költség, prioritás, időzítők, passive, p2p, MD5, stub, NSSA, area-range,
  virtual-link), policy-options (mit hirdessen az OSPF), services rpm és ip-monitoring (útvonalfigyelés).
- **Parancsok:** `show route`, `show interfaces terse`, `show arp`, `show ospf|ospf3 neighbor|interface|database`,
  `show services …`, `ping`, `traceroute`, `clear ospf|ospf3 neighbor`.
- A motorban: a Junos stub / NSSA ABR csak `default-metric` mellett küld alapértelmezett útvonalat.
- Egyszerűsítések: egy egységen egy IPv4-cím, nincsenek biztonsági zónák (security zones), OSPF-hibakereső napló
  (traceoptions) helyett a `show ospf interface detail` segít; a kimenetek valódi eszközön nem ellenőrzöttek.

## v0.33 – 2026-12-25 – Juniper: első lépés (VLAN és trunk)

- **Új gyártó: Juniper** a „VLAN-ok két switchen, trunkkel” feladatban (Gyártó választó, vagy `?feladat=vlan-1&gyarto=juniper`), bemutatóval.
- **Új eszköz:** EX jellegű switch (24 ge port és 4 xe uplink).
- **Junos-szerű parancssor:** operációs és konfigurációs mód, jelölt konfiguráció; `set`, `delete`, `edit`, `show`,
  `show | compare`, `commit` (`check`, `and-quit`, `confirmed`), `rollback`, `show vlans`,
  `show ethernet-switching table`, `show interfaces terse`, `?` súgó, Tab, rövidítés.
- Egyszerűsítések: nincs kötelező root-jelszó, `interface-range`, IRB, RSTP és LACP; a kimenetek valódi eszközön
  nem ellenőrzöttek. A többi feladat Juniper-változata később jön.

## v0.32 – 2026-12-23 – Porttükrözés (SPAN) és NetFlow

- **Új feladattípus: „Megfigyelés: SPAN és NetFlow”** (Cisco és MikroTik változat, bemutatóval):
  `span-1` (helyi tükrözés, irány, VLAN mint forrás, RSPAN), `netflow-1` (gyűjtő, v5/v9, top talkers,
  Flexible NetFlow), `forgalom-gyak` (hibakeresés és a legnagyobb forgalmazó lekapcsolása).
- **Tükrözés:** Cisco `monitor session` (port / VLAN forrás, rx/tx/both, RSPAN, `remote-span`), `show monitor`;
  MikroTik `/interface ethernet switch` (`mirror-target`, `rspan`), `port` (`mirror-ingress/egress`), `rule`.
- **Forgalomelemzés:** Cisco `ip flow ingress|egress`, `ip flow-export`, `ip flow-top-talkers`,
  `show ip cache flow`, Flexible NetFlow (record, exporter, monitor); MikroTik `/ip traffic-flow` és `target`.
- **Gépek:** elfogott keretek ablaka és `elfogas`; NetFlow-gyűjtő ablaka és `netflow`, `netflow top`;
  `forgalom <cím> <port> <db>` próbaforgalom.

## v0.31 – 2026-12-23 – NTP, syslog, SNMP

- **Három új feladat („Felügyelet”, Cisco, MikroTik és vegyes, bemutatóval):** `felugyelet-1` (hitelesített NTP, router mint időszerver, syslog), `felugyelet-2` (SNMP v2c ACL-lel, trapek, SNMPv3), `felugyelet-gyak` (hibakeresés).
- **IOS (router):** `clock timezone`, `show clock`, `ntp server|master|authenticate|authentication-key|trusted-key`, `show ntp status|associations`, `logging host|trap|buffered|source-interface`, `service timestamps log datetime`, `show logging`, `snmp-server community|location|contact|host|enable traps|group|user`, `show snmp [community|group|user|host]`.
- **RouterOS:** új menük: `/system clock`, `/system ntp client|server|key`, `/system logging [action]`, `/snmp [community]`.
- **Megfigyelő szerver:** NTP-, syslog- és trap-fogadás, naplóablak; parancsok: `snmpget`, `snmpwalk`, `naplo`, `trapek`.
- **Motor:** src/mag/felugyelet.js. A portváltozások a MikroTik /log-jába is bekerülnek.
- Egyszerűsítések: a syslog- és trap-csomag megismétlődik, ha nem ért célba; a parancsok a routeren működnek (switchen még nem); a kimenetek eszközön nem ellenőrzöttek.

## v0.30 – 2026-12-22 – Többterületű OSPF (összevonás, stub, NSSA, virtual link)

- **Három új feladat (Cisco, MikroTik és vegyes, bemutatóval, IPv4 + IPv6):** `ospf-ter-1` (területek, virtual link, összevonás, külső útvonalak), `ospf-ter-2` (stub, totally stubby, NSSA, totally NSSA), `ospf-ter-gyak` (hibakeresés).
- **Motor:** több terület, ABR és ASBR, 3/4/5/7-es LSA, „O IA / E2 / N2” útvonalak, Null0 az összevont útvonalhoz, virtual link. Javítva: két terület router-LSA-ja eddig felülírta egymást.
- **IOS:** `area … range`, `summary-address` / `summary-prefix`, `area … stub|nssa [no-summary|default-information-originate]`, `area … default-cost`, `area … virtual-link`, `redistribute connected|static`, `show ip ospf virtual-links`, bővebb `show ip ospf` és `database`.
- **RouterOS:** új `/routing ospf` menük (instance, area, area range, interface-template, neighbor, lsa); OSPF-útvonalak az `/ip route print` és `/ipv6 route print` kimenetben.
- Egyszerűsítések: a külső útvonalak mindig E2 / N2 típusúak; RouterOS-ben nincs külső összevonás és NSSA-alapútvonal no-summaries nélkül; a kimenetek eszközön nem ellenőrzöttek.

## v0.29 – 2026-12-22 – DHCP snooping és Dynamic ARP Inspection

- **Három új feladat („DHCP snooping és DAI”, Cisco és MikroTik, bemutatóval):** `snoop-1` (hamis DHCP-szerver, Option 82, csomagkorlát), `dai-1` (ARP-hamisítás elleni védelem, statikus IP-s szerver), `snoop-gyak` (hibakeresés).
- **IOS:** `ip dhcp snooping` (vlan, information option, verify mac-address, trust, limit rate, binding), `ip arp inspection` (vlan, trust, limit rate, validate, filter), `arp access-list`, `errdisable recovery cause dhcp-rate-limit|arp-inspection`, `show ip dhcp snooping [binding]`, `show ip arp inspection [statistics|interfaces]`, `show arp access-list`, `clear ip dhcp snooping binding *`; routeren `ip dhcp relay information trust-all` / `trusted`.
- **RouterOS:** bridge `dhcp-snooping=yes`, bridge port `trusted=yes`, `/ip dhcp-server` `add-arp=yes`, valódibb `arp=reply-only`, `H` jelző az `/ip arp print`-ben.
- **PC (szimulátor-parancsok):** `hamis-dhcp be|ki`, `arp-hamisitas`, `arp-arasztas`, `dhcp-arasztas`.
- Egyszerűsítések: MikroTiken nincs Dynamic ARP Inspection (az átjárót az add-arp + reply-only védi); az Option 82 kérdés csak a Cisco-változatban szerepel.

## v0.28 – 2026-12-22 – Port security

- **Három új feladat („Port security”, Cisco és MikroTik, bemutatóval):** `portsec-1` (alapok: sticky és kézi cím, letiltás, helyreállítás), `portsec-2` (protect / restrict / shutdown, aging, errdisable recovery, támadás-próba), `portsec-gyak` (hibakeresés).
- **IOS:** `switchport port-security` (`maximum`, `violation`, `mac-address [sticky]`, `aging time|type`), `errdisable recovery cause psecure-violation`, `clear port-security`, `show port-security [interface|address]`, `show interfaces status err-disabled`, `show running-config interface`.
- **RouterOS:** `/interface bridge filter` (chain, action, in-interface, src-mac-address maszkkal és `!` tagadással), bridge port `learn` és `unknown-unicast-flood`.
- **PC (szimulátor-parancsok):** `mac-csere` (idegen eszköz utánzása), `mac-arasztas` (MAC flooding).
- **Motor:** src/mag/portbiztonsag.js, src/mag/hid-szuro.js; a biztonságos címek a MAC-táblában statikus sorok.
- Egyszerűsítések: a sticky és kézi címek nem évülnek el; MikroTiken nincs err-disabled és aging (ilyen funkció ott nincs); a switch chip szabályai nem modellezettek.

## v0.27 – 2026-12-22 – Statikus routing

- **Négy új feladat („Statikus routing”, Cisco és MikroTik, bemutatóval):** `statikus-1` (alapértelmezett és tartalék útvonal, IP SLA / check-gateway), `statikus-2` (ECMP), `statikus-3` (IPv6), `statikus-gyak` (hibakeresés).
- **IOS:** `ip route … [AD] [track N]`, `ipv6 route … [AD]`, `ip sla`, `icmp-echo`, `frequency`, `ip sla schedule`, `track N ip sla M reachability`, `show ip sla statistics`.
- **RouterOS:** `distance`, `check-gateway=ping`, `scope`, `target-scope` (rekurzív útvonal), `+` (ECMP) jelző, `/ipv6 route` distance.
- **Motor:** src/mag/utfigyelo.js (próbapingek), azonos hálózatra a legkisebb AD nyer, egyenlő AD = ECMP.
- Egyszerűsítések: az ECMP csomagonként oszt el; az IP SLA csak icmp-echo, mindig „life forever”.

## v0.26 – 2026-12-22 – DHCP szerver és relay

- **Három új feladat („DHCP”, bemutatóval):** `dhcp-1` (szerver a routeren, fix cím MAC alapján, router mint DHCP-kliens; Cisco, MikroTik), `dhcp-2` (relay, a szerver másik hálózatban; Cisco, MikroTik, vegyes), `dhcp-gyak` (hibakeresés; Cisco, MikroTik).
- **Motor:** src/mag/dhcp.js – Discover / Offer / Request / ACK valódi csomagokkal, relay (giaddr), APIPA-cím, ha nincs válasz.
- **IOS (router):** `ip dhcp excluded-address`, `ip dhcp pool` (network, default-router, dns-server, domain-name, lease, host, hardware-address, client-identifier), `ip address dhcp`, `ip helper-address`, `show ip dhcp binding|pool|conflict|server statistics`, `clear ip dhcp binding`, `debug ip dhcp server packet|events`.
- **RouterOS (router):** `/ip pool`, `/ip dhcp-server` (network, lease, make-static), `/ip dhcp-relay`, `/ip dhcp-client`.
- **PC:** `ipconfig /renew`, `/release`, `/all`; „Cím kérése DHCP-vel” gomb.
- **Rajz:** lila DHCP-csomag, fölötte az üzenet neve.
- Egyszerűsítések: a szerver nem pingeli a címet kiosztás előtt; a megújítás teljes DORA; a bérlet nem jár le; a router által kezelt DHCP-csomagra a bejövő ACL nem hat.

## v0.25 – 2026-12-22 – Alapbeállítás és SSH

- **Új feladat („Alapbeállítás és SSH”, Cisco és MikroTik, bemutatóval):** `alap-1` – gépnév, IP-cím, jelszavak, felhasználó, banner, SSH belépés a PC-ről, mentés, újraindítás.
- **IOS (csak a routeren):** `enable secret` / `enable password`, `username`, `service password-encryption`, `security passwords min-length`, `banner motd`, `ip domain-name`, `ip domain-lookup`,
  `crypto key generate rsa`, `ip ssh version`, `line console 0` (`logging synchronous`, `exec-timeout`), `copy running-config startup-config`, `show startup-config`, `reload`, `show ip ssh`.
- **Mentés:** újraindításkor a Cisco router a startup-configot tölti be, a nem mentett beállítás elveszik.
- **RouterOS:** `/user`, `/system note`, `/ip ssh`, `/file`, `/system backup save`, `/export file=`, `/system reboot`.
- **PC:** `ssh -l felhasználó cím` (vagy `ssh felhasználó@cím`), a jelszó gépelés közben nem látszik.
- **Céltípusok:** `gepnev`, `port-ip`, `ssh-belepett`, `mentve`, `ujraindult`, `ios-*`, `mt-*` (src/feladat/ellenorzo-alap.js).
- Egyszerűsítések: a jelszó-hash és a 7-es típusú jelszó csak a formát utánozza; a switchen ezek a parancsok még nincsenek.
- Tesztek: új tesztek/alap.test.js; 496 teszt.

## v0.24 – 2026-12-19 – Hálózati réteg: ARP, ICMP, ping, TTL, traceroute

- **Új feladatok („Hálózati réteg”, Cisco és MikroTik, bemutatóval):** `retegek-1` (ARP és ping: ARP-tábla a PC-n és a routeren, statikus ARP, hibás statikus sor, ARP-időkorlát, proxy ARP),
  `retegek-2` (TTL, traceroute, ICMP: hiányzó visszaút, `tracert` / `traceroute` / `/tool traceroute`, lejáró csomag, ping-kapcsolók), `retegek-gyak` (hibakeresés: routing-hurok és hibás statikus ARP-sor).
- **ARP (motor):** statikus sor (nem évül el, nem írható felül), dinamikus sor öregedése interfészenként (Cisco gyári 4 óra), proxy ARP, gratuitous ARP (a tanult sor frissítése, DUPADDR napló), `reply-only` és `disabled` mód.
- **IOS:** `arp <ip> <mac> arpa`, `no arp`, `arp timeout`, `ip proxy-arp`, `show arp`, `show ip arp [ip|interfész]`, `clear arp-cache`, `clear ip arp`, `debug arp`, `debug ip icmp`;
  `ping … repeat N size N timeout N ttl N` (`&` = lejárt TTL); a running-config és a `show interfaces` kiírja az ARP-beállításokat.
- **RouterOS:** `/ip arp` (statikus sor felvétele, módosítása, törlése; a tanult sor D jelzővel, csak olvasható), `/interface ethernet` (`arp=`, `arp-timeout=`), `/ping … ttl= size=`, új `/tool traceroute`; az export kiírja.
- **PC:** `ping -i TTL`, `ping -l méret`, `arp -a`, `arp -s`, `arp -d`; a gép IP-címének mentésekor gratuitous ARP megy.
- **Céltípusok:** `arp-statikus`, `arp-idokorlat`, `proxy-arp` (src/feladat/ellenorzo-arp.js).
- Egyszerűsítések: a MikroTik „auto” ARP-időkorlát nem évül el; a traceroute 3 próbát küld ugrásonként; az L3 switch (3560) ARP-parancsai még nincsenek.
- A leckékhez a weboldalon még nincs link (a feladatok: ?feladat=retegek-1, retegek-2, retegek-gyak, MikroTiknél &gyarto=mikrotik).
- Tesztek: új tesztek/arp.test.js; a bemutatók 6 új esettel; 485 teszt.

## v0.23 – 2026-12-19 – Ethernet, MAC-tábla, DTP

- **Új feladatok („Kapcsolás”, Cisco és MikroTik, bemutatóval):** `switching-1` (Ethernet és MAC-tábla: tanulás, törlés, statikus sor, öregedés; Cisco: kézi sebesség és duplex),
  `switching-2` (trönk-egyeztetés: DTP a Cisco-n; MikroTiken kézi trönk, tagged tagság és keretfogadás, mert ott nincs DTP), `switching-gyak` (hibakeresés: nincs trönk, rossz statikus MAC-sor, duplex mismatch / keretfogadás).
- **MAC-tábla (Cisco):** `mac address-table static`, `no mac address-table static`, `mac address-table aging-time`, `clear mac address-table dynamic [address|interface|vlan]`,
  `show mac address-table [count|aging-time|static|address|interface|vlan]`; a statikus sor nem évül el és nem tanulható át.
- **MAC-tábla (MikroTik):** `/interface bridge host add|remove|set` (statikus sor), a bridge `ageing-time` tulajdonsága.
- **Link-paraméterek (Cisco):** `speed`, `duplex`; új motor (src/mag/linkparam.js): közös sebesség, automatikus egyeztetés, duplex mismatch (lassú, hibás link, CRC- és late collision-számlálók, CDP-üzenet), sebesség-eltérés = nincs link.
  `show interfaces <port>`, `show interfaces status` és a running-config kiírja az értékeket.
- **DTP (Cisco):** `show dtp`, `show dtp interface`.
- **Céltípusok:** `mac-statikus`, `mac-tanult`, `mac-oregedes`, `link`, `port-mod` (src/feladat/ellenorzo-kapcsolas.js).
- A feladat kiindulo része rögzített MAC-címet is megad a PC-knek (`mac`), és a MikroTik switch VLAN-táblájának `vlanok` mezője lehet szám is.
- Egyszerűsítések: a duplex mismatch determinisztikus (minden második keret elvész); MikroTiken sebesség/duplex nincs; a MAC-tábla méretkorlátja nincs modellezve.
- A leckékhez a weboldalon még nincs link (a feladatok: ?feladat=switching-1, switching-2, switching-gyak).
- Tesztek: új tesztek/mac-link.test.js, a bemutatók 6 új esettel.

## v0.22 – 2026-12-18 – FHRP: HSRP, VRRP, GLBP

- **Új feladatok („FHRP”, bemutatóval):** `hsrp-1` (HSRP IPv4), `hsrp-2` (HSRPv2 IPv6, követés, preempt), `vrrp-1` (VRRP IPv4, hitelesítés), `vrrp-2` (VRRPv3 IPv6),
  `glbp-1` (GLBP IPv4 + IPv6, terheléselosztás), `fhrp-gyak` (két HSRP-csoport egy LAN-on, kézi terheléselosztás).
  A két VRRP-feladat három változatban: **Cisco**, **MikroTik** és az új **Cisco + MikroTik** fül (R1 MikroTik, R2 Cisco). A HSRP és a GLBP csak Cisco.
- **Új motor (src/mag/fhrp.js):** a virtuális IP- és MAC-cím, a prioritás, a preempt, a hello/advertisement valódi keretekkel, a követés (track), a hitelesítés,
  több csoport egy interfészen, HSRP 1-es és 2-es verzió, VRRPv2/v3, GLBP (AVG, AVF, round-robin, weighted, host-dependent, a kiesett forwarder MAC-jának átvétele).
- **IOS:** `standby`, `vrrp` (régi és VRRPv3 almód), `glbp`, `track` (vonal, ip routing, útvonal), `fhrp version vrrp v3`, `show standby|vrrp|glbp [brief]`, `show track`;
  a running-config kiírja a beállításokat.
- **RouterOS:** `/interface vrrp` (verzió, vrid, prioritás, hitelesítés, v3-protocol, `monitor`), új `/ipv6 address` és `/ipv6 route`; a `/ping` IPv6 célra is megy.
- **Céltípusok:** `fhrp`, `fhrp-szerep`, `glbp-fwd`, `track-obj`, `glbp-terheles`; a `ping` cél új `meleg` mezője (két egyenlő költségű útnál tölti fel az ARP-t).
- **Rajz:** az FHRP-hello rózsaszín pötty, saját jelmagyarázattal.
- A HSRP, VRRP és GLBP leckéihez a weboldalon még nincs link (a feladatok címei: ?feladat=hsrp-1, hsrp-2, vrrp-1, vrrp-2, glbp-1, fhrp-gyak).
- Egyszerűsítések: nincs HSRP `standby … follow`, BFD, VRRP `accept-mode`/`no-accept`, GLBP `redirect` állítható időzítés a kimenetben; a MikroTikről csak a VRRP van, a track nincs.
- Tesztek: új tesztek/fhrp.test.js, a bemutatók új esetekkel.

## v0.21 – 2026-12-12 – VLAN: trunk-beállítások és router-on-a-stick

- **Új feladatok („VLAN”, Cisco és MikroTik, bemutatóval):** `roas-1` (router-on-a-stick), `vlan-gyak` (VLAN, trunk, VTP és routing együtt).
- **Router:** al-interfész (`interface g0/0/0.10`, `encapsulation dot1Q 10 [native]`); MikroTiken `/interface vlan` a routeren is.
- **IOS switch:** `switchport trunk allowed vlan` (add, remove, except, all, none), `switchport trunk native vlan` (eltérésnél naplóüzenet),
  `switchport nonegotiate`, `show interfaces <port> switchport` a 2960-on is.
- **Céltípusok:** új `alinterfesz`; a `trunk` cél a natív VLAN-t és az átengedett listát is tudja ellenőrizni.
- Javítás: a `show ip interface brief` hosszú al-interfésznév után is hagy szóközt.
- Nincs még: `delete flash:vlan.dat`, `reload`; MikroTiken VTP nincs (a valódi eszközön sincs).
- Tesztek: 390 (új: tesztek/vlan-trunk.test.js, a bemutatók 4 új esettel).

## v0.20 – 2026-12-08 – Címfordítás: statikus, dinamikus NAT és PAT

- **Új feladatok („NAT és PAT”, Cisco és MikroTik, bemutatóval):** `nat-1` (alapok), `nat-2` (hibakeresés), `nat-gyak` (PAT, közzétett web, tűzfal, hairpin).
- **IOS:** `ip nat inside|outside`, `ip nat pool`, `ip nat inside source static` (porttal is), `ip nat inside source list … pool|interface … [overload]`,
  `show ip nat translations|statistics`, `clear ip nat translation *|statistics`, `debug ip nat`.
- **RouterOS:** `/ip firewall nat` (srcnat, dstnat; masquerade, src-nat, dst-nat, netmap, accept, log), `connection print detail` a válaszcímekkel és s/d jelzőkkel,
  `connection remove`, működő `connection-nat-state`.
- **Tűzfallal együtt:** Cisco bejövő ACL a fordítás előtt, kimenő ACL utána; MikroTik filter a dstnat után, srcnat előtt.
- **Rajz:** lila ⇄ jel mutatja, mit mire írt át a router.
- Egy TCP-kapcsolódás csak a megszólított címtől fogad választ (ettől valósághű a hairpin).
- Egyszerűsítések: Cisco-n nincs `ip nat outside source`, route-map és NVI (hairpin); az időkorlátok nem állíthatók. MikroTiken nincs redirect és jump a NAT-ban.
- Tesztek: új tesztek/nat.test.js, a bemutatók 6 új esettel.

## v0.19 – 2026-12-06 – BGP szűrés: be- és kimenő irány, feltételek, prepend, MED

- **Új feladat:** „BGP szűrés: prefix-lista, AS_PATH, prepend, MED” (`bgp-szures`, haladó, Cisco és MikroTik), bemutatóval.
- **Szűrés mindkét irányban:** a route-map és a MikroTik-szűrő most kimenő irányban is működik, feltételekkel.
- **IOS:** `ip prefix-list` (ge / le), `ip as-path access-list`, `match ip address prefix-list`, `match as-path`, `set metric`,
  `set as-path prepend`, `neighbor X route-map NÉV out`, `show ip prefix-list`, `show ip as-path-access-list`.
- **RouterOS:** `output.filter-chain`; szabályban `if (…) {…} else {…}`; feltételek: `dst`, `dst-len`, `bgp-as-path`, `bgp-path-len`;
  műveletek: `bgp-local-pref`, `bgp-med`, `bgp-out-med`, `bgp-path-prepend`, `accept`, `reject`.
- Egyszerűsítések: a változás soft clear nélkül is azonnal hat; a route-mapben nincs `continue`, community és hozzáférési listás match; a
  találatszámlálók nincsenek. A viselkedést internetes források alapján írtuk, valódi eszközön nem próbáltuk ki (docs/forrasok.md).
- Tesztek: új tesztek/bgp-szuro.test.js, a bemutatók 2 új esettel.

## v0.18 – 2026-12-06 – BGP folytatás: iBGP és eBGP + iBGP összefoglaló (Cisco és MikroTik)

- **Két új feladat** a „Dinamikus routing” témakörben, mindkettő lépésenkénti megoldással (bemutató), tippekkel és magyarázattal:
  - **„iBGP alapok: loopback, full mesh, next-hop-self”** (`ibgp-1`).
  - **„BGP összefoglaló: eBGP + iBGP, két szolgáltató, LOCAL_PREF”** (`bgp-gyak`): fő és tartalék kijárat, kiesés-próba.
- **BGP-motor:** forráscím (update-source / local.address), next-hop-self, LOCAL_PREF (a legjobb út választásában és iBGP-n továbbadva), bejövő szűrő.
- **Új IOS-parancsok:** `neighbor X update-source | next-hop-self | route-map NÉV in`, `route-map`, `set local-preference`, `show route-map`,
  `clear ip bgp … soft in|out`.
- **Új RouterOS:** beépített `lo` loopback interfész, `/routing bgp connection` `local.address`, `nexthop-choice`, `input.filter`; `/routing filter rule`.
- Egyszerűsítések: a route-map / szűrőszabály csak LOCAL_PREF-et állít és enged / eldob (nincs feltétel), a változás azonnal hat; kimenő szűrő nincs.
- Tesztek: új tesztek/ibgp.test.js, a bemutatók 4 új esettel.

## v0.17 – 2026-12-06 – EtherChannel és bonding: három új feladat (Cisco és MikroTik)

- **Három új feladat, új feladattípus: „EtherChannel”** – a link-aggregáció (több kábel egy logikai linkként) laborja. A weboldal leckéinek szövegét nem használják.
  - **„EtherChannel: LACP és statikus köteg”** (`etherchannel-1`, haladó, **Cisco és MikroTik**): három switch egymás után kötve; SW1–SW2 között LACP-köteg
    (active / passive), SW2–SW3 között statikus (`on` / `balance-xor`); trunk a Port-channelen, terheléselosztás (`port-channel load-balance` /
    `transmit-hash-policy`), kiesés-próba. Véletlen adatok: VLAN, hostok, hash-mód. 15 / 13 lépéses bemutató.
  - **„EtherChannel hibakeresés: PAgP és hibás párosítások”** (`etherchannel-2`, haladó, **Cisco**): négy switch, három elrontott köteg – PAgP auto–auto
    (senki nem kezdeményez), statikus `on` és LACP `active` (a feszítőfa védelme err-disabled állapotba teszi), eltérő portmód a kötegben (`s`). Javítás
    `show etherchannel summary` alapján. 9 lépéses bemutató, 7 cél. A PAgP csak Cisco-saját: a magyarázat kimondja, hogy MikroTikben nincs.
  - **„EtherChannel összefoglaló: routolt köteg”** (`etherchannel-gyak`, haladó, **Cisco és MikroTik**): két L3 eszköz között routolt Port-channel / bond
    (`no switchport` + IP a Port-channelen; MikroTiken IP a bondon, nem bridge-port), statikus útvonalak, terheléselosztás, kiesés-próba. 17 / 15 lépéses bemutató.
- **Új motor: link-aggregáció** (src/mag/etherchannel.js) – logikai port (Cisco Port-channel, MikroTik bond) a switch portlistájában; a tagok
  tárgyalása (LACP active / passive, PAgP desirable / auto, statikus), állapotjelzők (`P`, `I`, `s`, `D`, `H`), legfeljebb 8 tag, azonos beállítású tagok
  (sebesség, portmód, VLAN, routolt), a tárgyalás néhány másodperces késleltetése, a kiesett tag átterelése, és a hash alapú tagválasztás (egy folyam = egy tag).
  A feszítőfa, a MAC-tanulás, a VLAN-szűrés és a bridge a logikai portot egyetlen portként látja. Hibás statikus köteg (az egyik oldal `on`, a másik egyeztet) feszítőfa mellett
  err-disabled állapotba kerül (`%SPANTREE-2-CHNL_MISCFG`, `%PM-4-ERR_DISABLE`); a `shutdown` / `no shutdown` oldja fel.
- **Új IOS-parancsok:** `channel-group N mode on|active|passive|desirable|auto` (és `no channel-group`), `interface port-channel N` (és `no interface`),
  `port-channel load-balance`, `port-channel min-links`, `show etherchannel [summary|port-channel|protocol|load-balance|detail]`, `show lacp [neighbor|internal|sys-id]`,
  `show pagp [neighbor|internal]`, `test etherchannel load-balance`. A Port-channel beállításai (switchport) a tagokra is érvényesek.
  A 3560-as L3 switchen a Port-channel routolt port is lehet (`no switchport` + `ip address`).
- **Új RouterOS-menü:** `/interface bonding` (`add`, `set`, `remove`, `print`, `monitor`, `export`): `mode=802.3ad|balance-xor|active-backup|…`, `slaves`, `lacp-mode`,
  `lacp-rate`, `transmit-hash-policy`, `min-links`, `primary`. A bond bridge-port is lehet, IP-címe is lehet (ha nem bridge-port); a bridge-portot nem lehet taggá tenni.
- **Új ellenőrző céltípusok:** `ec-csatorna`, `ec-hiba`, `ec-hash`, `ec-trunk`, `ec-l3` (src/feladat/ellenorzo-csatorna.js).
- A letiltott (err-disabled) csatorna a `shutdown` / `no shutdown` paranccsal a tagon vagy a Port-channelen is feloldható.
- Tesztek: új tesztek/etherchannel.test.js (10 teszt), a bemutatók 5 új esettel; összesen 320 teszt.

## v0.16 – 2026-11-29 – ACL és tűzfal: két új gyakorló feladat (Cisco és MikroTik)

- **Két új feladat, új feladattípus: „ACL és tűzfal”** – a weboldal ACL- és tűzfal-leckéinek (acl-1 … acl-4, MikroTik – tűzfal,
  ACL MikroTik-módra, haladó tűzfal) laborja, **gyártóváltóval**. A leckék szövegét nem használják.
  - **„ACL a gyakorlatban: standard, kiterjesztett, VTY-védelem”** (`acl-gyak`, közepes): standard ACL a célnál → csere nevesített
    kiterjesztett ACL-re a forrásnál (VENDEG-BE) → a szerverek védelme kimenő ACL-lel (SZERVER-BE: web, DNS, admin, `established`,
    `deny ip any any log`) → a router kezelése `access-class`-szal. MikroTik-változat: címlisták, saját láncok (`jump` / `return`,
    reject vagy drop), `/ip service … address=`, `print stats`, `/log print`. 18 / 15 lépéses bemutató, 15 / 16 cél ellenpróbákkal.
  - **„Tűzfal a peremrouteren: zónák és állapotkövetés (ZBF)”** (`zbf-gyak`, haladó): Cisco Zone-Based Policy Firewall – négy zóna,
    class-map / policy-map type inspect, hat zone-pair, zone-member utolsóként, állapottábla (`show policy-map type inspect zone-pair
    sessions`). MikroTik-változat: zónák interfészlistákkal, `connection-state` alapszabályok, „zónapár” szabályok, záró naplózott drop,
    `/ip firewall connection print`. 14 / 11 lépéses bemutató, 18 / 17 cél.
  - A lab: R1 négy hálózattal (IRODA: ADMIN-PC + irodai gép, VENDEG, SZERVER/DMZ: web- és DNS-szerver, ISP + internetes szerver).
    Véletlen adatok: az irodai és a vendéggép címe.
- **Új motor: csomagszűrés** (src/mag/tuzfal.js) – Cisco ACL (első egyezés, rejtett tiltás, wildcard, portok, ICMP-típusok,
  `established`, számlálók, napló; tiltásnál ICMP 3/13), ZBF (zónák, self zóna, zónapárok, osztályok, inspect / pass / drop [log]),
  MikroTik `/ip firewall filter` (input / forward / output és saját láncok, connection-state, címlisták, interfészlisták, reject-with
  ICMP-kódok és tcp-reset) és közös **kapcsolatkövetés** (állapottábla). A csomag útja a routeren: bejövő ACL → útkeresés → ZBF / forward
  lánc → kimenő ACL; a routernek szóló és a router saját forgalma külön (self zóna, input / output lánc).
- **TCP és UDP a végpontokon:** új **szerver** végpont (saját rajz, szolgáltatások: web, DNS), a gépeken új parancsok:
  **`telnet <cím> <port>`** (TCP-kapcsolódás: SYN, SYN-ACK, ACK; RST zárt portnál; a kapcsolat egy percig él) és
  **`nslookup <név> <szerver>`** (DNS, UDP 53). A router is TCP-végpont: Cisco VTY (telnet 23, ssh 22: `transport input`,
  `access-class`), MikroTik `/ip service`. A rajzon új csomagszínek: TCP (türkiz), UDP (zöldessárga).
- **Új IOS-parancsok:** `access-list`, `ip access-list standard|extended` (új módok: config-std-nacl, config-ext-nacl; sorszámos
  szerkesztés, `no <sorszám>`, `remark`, `resequence`), `ip access-group … in|out`, `line vty` (config-line: `access-class`, `transport input`,
  `login`, `password`), `show access-lists`, `show ip access-lists`, `show ip interface [X]`, `clear access-list counters`;
  ZBF: `zone security`, `class-map type inspect`, `policy-map type inspect` (config-pmap, config-pmap-c), `zone-pair security`,
  `zone-member security`, `show zone security`, `show zone-pair security`, `show class-map|policy-map type inspect`,
  `show policy-map type inspect zone-pair [sessions]`, `clear zone-pair inspect sessions`. Az ACL-sor saját nyelvtannal
  (src/gyartok/ios/acl-nyelvtan.js): a `?` súgó és a Tab a sor közepén is működik.
- **Új RouterOS-menük:** `/interface list`, `/interface list member`, `/ip firewall filter` (`place-before`, `move`, `print stats`,
  `reset-counters`), `/ip firewall connection`, `/ip service`, `/log`; a `print … where név=érték [or …]` szűrés.
- Új céltípusok (src/feladat/ellenorzo-tuzfal.js): `tcp`, `dns` (próbák), `szures` („száraz” szűrőpróba – a bemutató is ezt használja),
  `acl-interfesz`, `acl-nincs`, `zona`, `zona-letezik`, `zbf-osztaly`, `zbf-szabalyzat`, `zbf-par`, `mt-cimlista`, `mt-lanc`, `mt-szabaly`, `mt-zaro`.
  A feladatfájlban új: `kiindulo.<eszköz>.parancsok` (a kezdő konfiguráció a gyártó saját parancsaival), MikroTik-routeren `mtUtak`.
- Tesztek: **295** (új: tuzfal.test.js 11 teszttel; az acl-gyak és a zbf-gyak bemutatója Cisco- és MikroTik-változatban, 4 adatváltozattal;
  formai ellenőrzés). A docs/forrasok.md új szakasza (F54, „ACL, Zone-Based Firewall és MikroTik tűzfal – v0.16”): minden sor ellenőrizendő.

## v0.15 – 2026-11-29 – Összefoglaló STP-gyakorlás (Cisco és MikroTik)

- **Új feladat: „Feszítőfa a gyakorlatban: jóslás, gyökérhíd, költség, védelem”** (`stp-gyak`, új feladattípus:
  **STP – összefoglaló gyakorlás**, haladó). A weboldal STP-leckéinek (elmélet 1–3, Cisco 1–3, MikroTik 1) anyagát
  kéri számon egyetlen hálózaton, **gyártóváltóval**: Cisco (2960 jellegű) vagy MikroTik (CRS326 jellegű) switchekkel.
  A leckék szövegét nem használja.
- **Topológia:** két elosztó (DSW1, DSW2, gerinckábellel összekötve) és két hozzáférési switch (ASW1, ASW2), mindkettő
  mindkét elosztóba bekötve, két PC. 5 kábel, 4 switch → a számlálási szabály szerint 5 − 4 + 1 = 2 blokkolt port.
  A MAC-címek rögzítettek: gyárilag **egy hozzáférési switch (ASW2) a gyökér, és a gerinc blokkol** – ezt kell
  megjósolni, majd kijavítani.
- **Hét teendő:** jóslás és ellenőrzés (gyökérhíd, gyökérport, blokkolt portok száma) → gyors mód (Cisco: PVST+ →
  Rapid PVST+; MikroTik: protocol-mode=stp → rstp) → gyökérhíd és tartalék gyökér (root primary / secondary, ill.
  priority=0x1000 / 0x2000) → költséggel terelt forgalom (ASW2 DSW2 felé megy, `spanning-tree cost`, ill. `path-cost`)
  → PortFast / edge + BPDU Guard a PC-k portjain → kiesés-próba (port le, ping, vissza) → a blokkolt portok újraszámolása.
  Bemutató: 18 lépés és 18 cél gyártónként (ellenpróbával). Véletlen adatok: VLAN-szám,
  költség (30/50/100/200), PC-címek. Magyarázat: a négy döntés ezen a hálózaton, klasszikus és gyors fa, Cisco–MikroTik
  összevetés, ellenőrző kérdések, a szimulátor egyszerűsítései; a Cisco-változat a PVST+ VLAN-onkénti fáját is megmutatja
  (a VLAN 1-nek külön gyökere marad).
- A motor és a parancsok nem változtak (a v0.14 STP-motorja elég volt). Tesztek: **272** (új: a stp-gyak bemutatója
  Cisco- és MikroTik-változatban, 4 adatváltozattal; a feladatfájl formai ellenőrzése mindkét változatra).

## v0.14 – 2026-11-28 – Feszítőfa (STP): PVST+, Rapid PVST+, MST, védelmek – Cisco és MikroTik

- **Új motor: feszítőfa-protokoll** (**src/mag/stp.js**): a switchek BPDU-kat cserélnek a szimulált órán, gyökérhidat
  választanak, portszerepeket (gyökér / kijelölt / alternatív / tartalék) és állapotokat (blocking, listening, learning,
  forwarding) számolnak, és a MAC-tábla is követi a topológiaváltozást (TC). Három család: **PVST+** (VLAN-onként),
  **Rapid PVST+ / RSTP** (proposal–agreement kézfogással, másodperces átállás) és **MST / MSTP** (példányok, régió:
  név + revízió + VLAN-leképezés digestje, HMAC-MD5). Az STP csak az `stp: true` feladatokban fut, a régi feladatok
  (és mind a korábbi 240 teszt) változatlanok.
- **Védelmek:** PortFast / edge port, **BPDU Guard** (err-disabled port, `errdisable recovery`), BPDU Filter,
  **Root Guard**, **Loop Guard**. STP nélküli hurokban a szimulátor megszakítja a szórási vihart (nem fagy le).
- **Új IOS-parancsok:** `spanning-tree mode pvst | rapid-pvst | mst`, `spanning-tree vlan … priority | root primary |
  root secondary`, `spanning-tree portfast [default]`, `portfast bpduguard | bpdufilter default`, `spanning-tree mst
  configuration` (új mód: `config-mst`: `name`, `revision`, `instance N vlan …`), `spanning-tree mst N priority | root`,
  `spanning-tree guard root | loop | none`, `bpduguard`, `bpdufilter`, `cost`, `port-priority`, `link-type`,
  `errdisable recovery cause | interval`, és a `show spanning-tree` család (`vlan N`, `summary`, `root`, `interface`,
  `blockedports`, `inconsistentports`, `mst`, `mst configuration [digest]`), `show errdisable recovery`;
  a `show interfaces status` az `err-disabled` portot is mutatja, a `show running-config` az STP-sorokat.
- **Új RouterOS-parancsok:** a bridge `protocol-mode` (`none | stp | rstp | mstp`), `priority` (hexa), `region-name`,
  `region-revision`; bridge-port `edge`, `point-to-point`, `path-cost`, `internal-path-cost`, `priority`, `bpdu-guard`;
  `/interface bridge msti`; `monitor` parancs (`/interface bridge monitor bridge once`, `… port monitor X once`);
  új `hex` paramétertípus (`0x1000` vagy tízes szám, tartomány- és lépéshiba).
- **Öt új feladat** (két új feladattípus):
  - **STP – Cisco IOS** (három switch, háromszög): **PVST+ és a gyökérhíd beállítása** (`stp-1`: gyökér- és másodlagos
    gyökérhíd VLAN-onként, terhelésmegosztás); **Rapid PVST+ és MST** (`stp-2`: átállási idő, majd régió és két példány);
    **PortFast, BPDU Guard és a többi védelem** (`stp-3`: patch-kábel a faliportok között, Root Guard próba, Loop Guard,
    BPDU Filter).
  - **MikroTik – STP:** **RSTP a MikroTik RouterOS 7-en** (`mt-stp-1`: gyökérhíd, path-cost, edge és bpdu-guard, kiesés-próba);
    **MSTP és együttműködés Cisco-val, közös MST-régióval** (`mt-stp-2`: egy Cisco és két MikroTik switch, két példány,
    példányonként másik gyökér és másik blokkolt kábel).
- **Új céltípusok az ellenőrzőben:** `stp-mod`, `stp-gyoker`, `stp-szerep`, `stp-edge`, `stp-guard`, `stp-regio`,
  `stp-hibaport`, `stp-prioritas`, `stp-koltseg` (src/feladat/ellenorzo-stp.js). A betöltő (`kiindulo`) új mezői: `mac`
  (rögzített MAC-cím, hogy kiszámítható legyen, ki a gyökér), `stp` (mód, prioritások, PortFast, régió…), és MikroTik
  switchre `hid`, `hidPortok`, `hidVlanok`.
- **Nézet:** a blokkoló port LED-je borostyánszínű (halványabb, ha csak egy példányban blokkol), a súgóbuborék az STP-állapotot
  is mondja; a BPDU-k saját színű csomagok (jelmagyarázattal); a switch önmagához kötött kábele (patch-kábel) kis hurokként
  rajzolódik, a hosszú switch–switch kábelek magasabb ívben mennek.
- Új tesztek: **tesztek/stp.test.js** (11 teszt: gyökérválasztás, átállási idő PVST+ és Rapid PVST+ között, PortFast nélküli port
  várakozása, MST-régió és digest, BPDU Guard és `errdisable recovery`, Root Guard, MikroTik RSTP, Cisco–MikroTik MSTP, hurokvédelem);
  a bemutató- és feladatteszt kibővítve az új feladatokra. Összesen **266 teszt**, mind zöld.
- Szándékos egyszerűsítések és „ellenőrizendő” kimenetek: docs/forrasok.md, „Feszítőfa (STP, RSTP, MSTP) – v0.14”.

## v0.13 – 2026-11-27 – Többrétegű (L3) switch: SVI-k, routolt portok, statikus útvonalak (Cisco és MikroTik)

- **Új eszköz: többrétegű switch** – Cisco Catalyst 3560-24 jellegű (`modell: '3560'` a feladat eszközénél) és a
  MikroTik CRS326, ami mostantól routol is. Közös alap: **src/mag/l3.js** (`l3Portok`, `tovabbitE`, `routoltPortE`,
  SVI-k) – a routermag (ARP, továbbítás, ping, routing tábla) a routereken kívül a switcheken is dolgozik.
  A Cisco L3 switchen gyárilag **nincs „ip routing”** (a switch csak kapcsol, a VLAN-ok között nem visz át forgalmat).
- **SVI (Switch Virtual Interface) és MikroTik VLAN-interfész:** az SVI a VLAN átjárója a switch belsejében. Az
  SVI **autostate**-tel működik: csak akkor up/up, ha a VLAN létezik, van benne működő port, és nincs leállítva.
  MikroTiken a VLAN-interfész a bridge-en, a VLAN-táblában a bridge `tagged` taggal (enélkül nem kap forgalmat).
- **Routolt port (routed port):** Ciscón `no switchport` után a port IP-címet kap (nincs VLAN, nincs MAC-tanulás,
  nincs közös szórási tartomány a túloldallal); `switchport` visszaállítja kapcsolóporttá (a cím törlődik).
  MikroTiken a bridge-ből kivett port (`/interface bridge port remove`), az IP-cím közvetlenül az `etherN`-en.
- **Új IOS-parancsok (L3 switch):** `ip routing` / `no ip routing`, `interface vlan <N>` (új módok:
  `konfig-if-svi`, `konfig-if-l3`), `no switchport` / `switchport`, `switchport trunk encapsulation dot1q | negotiate`
  (a `switchport mode trunk` a 3560-on nélküle elutasítva: *Command rejected … trunk encapsulation is "Auto"*),
  `ip address` az SVI-n és a routolt porton, `ip route` / `no ip route`, `show ip route`, `show ip interface brief`
  (az SVI-k elöl), `show ip arp`, `show interfaces <port> switchport`, `ping`, `traceroute`; a `show running-config`
  `ip routing`, `no switchport`, SVI és `ip route` sorokkal; `show interfaces status`: `routed`.
- **Új RouterOS-parancsok:** `/ip route add | set | remove | enable | disable | print | export` – **írható** lett
  (switchen és routeren is), a statikus sorok külön számozódnak (a dinamikusak szám nélkül), flag: `As` (aktív,
  statikus), `X` (letiltva); a gateway lehet IP-cím vagy interfész; `/ip address add … interface=etherN` a switchen is.
- **Két új feladat, mindkettő Cisco és MikroTik változattal:**
  - **VLAN-ok közötti routing SVI-vel (többrétegű switch)** (VLAN témakör, közepes, `svi-1`): három VLAN, három gép,
    egy L3 switch. Cisco: VLAN-ok, access portok, SVI-k, `ip routing`; a bemutató megmutatja, hogy az `ip routing`
    nélkül a ping nem megy át. MikroTik: VLAN-tábla `tagged=bridge`-dzsel, PVID-ek, VLAN-interfészek, `vlan-filtering`.
  - **Routolt port két többrétegű switch között (statikus útvonalakkal)** (új témakör: **Statikus routing**, közepes,
    `routed-1`): két L3 switch, a köztük lévő port routolt port (10.0.0.0/30), statikus útvonalak mindkét irányban,
    ellenpróba: a szórás nem jut át. A LAN-ok készen vannak (kiindulo: VLAN, access port, SVI / bridge-cím).
- **Új céltípusok az ellenőrzőben:** `svi`, `routed-port`, `ip-routing` (Cisco és MikroTik); a `pc-ip` új, opcionális
  mezője: `atjaro`. Az ellenőrzés hibaüzenete megmondja az okot (pl. „az SVI down: a VLAN-nak léteznie kell …”,
  „a port még a bridge tagja”).
- A betöltő (`kiindulo`) új mezői switchre: `portok` (mod, accessVlan, encapsulation, be, routed, ip, maszk),
  `svik`, `ipRouting`, `statikus` (Cisco L3), `ipCimek`, `mtUtak`, `letiltva` (MikroTik switch).
- Értelmező-javítás: a „még nincs meg” jelölésű parancs után paraméteres folytatás is lehet (pl.
  `show interfaces <port> switchport`). A router első csomagja (ARP ismeretlen) Ciscón továbbra is elvész, MikroTiken
  legfeljebb 3 csomag várakozik az ARP-ra. A topológia a 3560-at „L3 switch”-ként írja ki.
- 240 teszt (új: l3switch.test.js, 15 teszt – hibás esetekkel: `ip routing` nélkül, down SVI, rossz oldali routolt
  port, törölt útvonal, bridge-ben maradt port, letiltott útvonal; a bemutató mindkét feladatban mindkét gyártóval,
  4 adatváltozattal végigjátszva). Böngészőben (file://) az svi-1 mindkét gyártóval végiggépelve: minden cél zöld,
  konzolhiba nincs, TTL=127 a routolt úton.

## v0.12 – 2026-11-27 – BGP (eBGP, három AS) Cisco és MikroTik routerekkel

- **Új protokoll: BGP-4** (src/mag/bgp.js), IPv4-re, gyártófüggetlenül: kézzel megadott szomszédok, a kapcsolat
  állapotai (Idle → Active → OpenConfirm → Established), OPEN / KEEPALIVE / UPDATE / NOTIFICATION üzenetek (a rajzon
  narancssárga pöttyök, a buborék megmutatja a tartalmukat), rossz AS-szám esetén `NOTIFICATION 2/2 (peer in wrong AS)`,
  AS_PATH (eBGP-n a router a saját AS-ét az elejére teszi, a NEXT_HOP a saját címe), hurokvédelem (a saját AS-t
  tartalmazó hirdetést eldobja), legjobb út (saját hálózat, rövidebb AS_PATH, ORIGIN, MED, eBGP az iBGP előtt, régebbi
  út, kisebb router ID), a legjobb utak a routing táblába kerülnek (**B**, AD 20; iBGP 200). A saját hálózat csak akkor
  megy ki, ha **pontosan** ilyen útvonal van a routing táblában. Közvetlen eBGP-szomszédnál az interfész leesésekor
  a kapcsolat azonnal bomlik, egyébként a Hold-időzítő (180 mp).
- **Új eszköz: MikroTik router** (RB5009 jellegű, ether1–ether8, saját rajz, RouterOS-szerű parancssor). Új menük:
  `/ip address`, `/ip route` (a tartalék BGP-utakkal: `DAb` / `D b`), `/ip firewall address-list`,
  `/routing bgp instance`, `/routing bgp connection`, `/routing bgp session`, `/routing bgp advertisements`,
  `/routing route` (az AS_PATH-tal), `/interface`, `/system identity`; `/ping` a routerről (`count=`, `src-address=`),
  `/export`, Safe Mode. A RouterOS-parancssor menüfája mostantól eszközönként más (switch / router).
- **Új feladat: BGP alapok (eBGP, három AS)** a Dinamikus routing csoportban, **Cisco és MikroTik változattal**
  (gyártóváltó). Három router háromszögben (AS 65001, 65002, 65003), mindegyik mögött egy LAN. R3-at „egy kolléga
  már beállította”, de rossz maszkkal hirdeti a LAN-ját (beépített hiba). A tanuló felépíti a szomszédságokat,
  meghirdeti a LAN-okat, megkeresi és kijavítja a hibát, megfigyeli az AS_PATH-t és a legjobb utat (a közvetlen út nyer),
  végül kipróbálja a hibatűrést (egy link lekapcsolásakor a forgalom a hosszabb úton megy tovább). 21 lépéses bemutató
  gyártónként, 19 cél (két ellenpróbával), véletlen LAN-címek, magyarázat Cisco–MikroTik összevetéssel.
- **Új IOS-parancsok:** `router bgp` (új almód), `bgp router-id`, `bgp log-neighbor-changes`, `neighbor … remote-as`,
  `neighbor … shutdown`, `neighbor … description`, `no neighbor …`, `network … [mask …]`; `show ip bgp`,
  `show ip bgp <hálózat> [<maszk>]`, `show ip bgp summary`, `show ip bgp neighbors [<cím> [advertised-routes | routes |
  received-routes]]`, `show ip route bgp`, `clear ip bgp * | <cím> [soft]`, `debug ip bgp [updates]`; a `show ip protocols`
  és a `show running-config` BGP-része.
- **Új céltípusok az ellenőrzőben:** `bgp` (AS, router ID, a ténylegesen hirdetett saját hálózatok, a NEM kívánt
  hálózat), `bgp-szomszed`, `bgp-ut` (a legjobb út AS_PATH-ja és NEXT_HOP-ja); az `utvonal` céltípus új mezője:
  `kovetkezo` (a következő ugrás).
- A PC „Destination net unreachable” tippje MikroTik-routernél a `/ip route print` parancsot ajánlja.
- 213 teszt (új: bgp.test.js, 11 teszt; a bemutató mindkét gyártói változatban, 4 adatváltozattal végigjátszva);
  böngészőben (file://) mindkét változat végiggépelve: mind a 19 cél zöld, konzolhiba nincs, telefonszélességen sincs
  vízszintes görgetés.

## v0.11 – 2026-11-14 – EIGRP: metrika, successor és feasible successor, DUAL, auto-summary, EIGRP for IPv6

- **Új protokoll: EIGRP** (src/mag/eigrp.js) IPv4-re (`router eigrp AS`) és IPv6-ra (`ipv6 router eigrp AS`):
  szomszédfelderítés Hello csomagokkal (224.0.0.10 / FF02::A, Hello 5 / Hold 15 mp), a szomszédság csak egyező
  AS-szám és K-értékek mellett jön létre (`%DUAL-5-NBRCHANGE` naplóüzenetek); összetett metrika az alapértelmezett
  K-értékekkel: **256 × (10 000 000 / legkisebb sávszélesség + összes késleltetés / 10)**; topológiatábla a
  successorral, a feasible successorokkal és az FD/AD számpárral; **DUAL**: feasible successorral azonnali
  átváltás (az útvonal nem is tűnik el a táblából), nélküle Active állapot, Query és Reply után újraépülő útvonal;
  split horizon; **automatikus összevonás (auto-summary)** az osztályhatáron, a saját összevont útvonal a Null0-ra
  (ettől lesz „fekete lyuk” a nem összefüggő címzésnél); passzív interfész; adminisztratív távolság 90.
- **Új feladat: EIGRP (IPv4 és IPv6)** – a „Szakmai szerda · 005 · EIGRP” feladatlap alapján. Három router
  háromszögben, soros vonalakkal: két gyors (BW 1544) és egy lassú (BW 64), mindegyik mögött egy LAN és egy
  loopback. A tanuló elindítja az EIGRP-t wildcard maszkos `network` parancsokkal, kikapcsolja az összevonást
  (előtte látja, miért kell), passzívvá teszi a LAN-okat, kiszámolja és ellenőrzi a metrikát, megkeresi, melyik
  hálózathoz van feasible successor és melyikhez nincs (AD < FD, szigorúan!), kipróbálja a hibatűrést
  (`shutdown` – az uptime oszlopban látszik a különbség), végül beállítja az EIGRP for IPv6-ot is
  (`no shutdown`, `ipv6 eigrp AS` az interfészeken). 33 lépéses bemutató, 30 cél, véletlen AS-szám és LAN-címek.
- **Új parancsok (IOS):** `router eigrp` / `ipv6 router eigrp` (új almódok), `eigrp router-id`, `network` wildcard
  maszkkal és anélkül, `passive-interface [default]`, `auto-summary` / `no auto-summary`, `shutdown` / `no shutdown`,
  interfészen `ipv6 eigrp AS` és `delay`; `show ip|ipv6 eigrp neighbors | topology [<hálózat> <maszk>] | interfaces`,
  `show ip route eigrp`, `clear ip|ipv6 eigrp neighbors`, `debug eigrp packets | neighbors`, `debug ip|ipv6 eigrp`.
- **Új kimenet: `show interfaces`** a routeren (eddig „még nincs meg” volt) – a sávszélesség (BW) és a késleltetés
  (DLY) miatt is fontos: az EIGRP ezekből számol metrikát. A forgalomszámlálók nullák (ezt egy `[Szimulátor]` sor jelzi).
- **A rajzon:** az EIGRP-csomagok lila pöttyök, a jelmagyarázat is kiegészült; a pötty buborékja megmutatja a
  csomag típusát (Hello, Update, Query, Reply, Ack) és a benne lévő hálózatokat.
- **Új céltípusok az ellenőrzőben:** `eigrp` (folyamat, router ID, interfészek, passzív, auto-summary, shutdown),
  `eigrp-szomszed`, `eigrp-topologia` (FD, successor, van-e feasible successor).
- A `bandwidth` és az új `delay` parancs után a protokollok újraszámolják a metrikát.
- 196 teszt (új: eigrp.test.js, 14 teszt; a bemutató és a feladatformai tesztek az új feladatra is futnak);
  böngészőben (file://) ellenőrizve, telefonszélességen sincs vízszintes görgetés.

## v0.10 – 2026-11-08 – MikroTik: RouterOS-szerű parancssor, gyártóváltó, menedzsment-VLAN és Safe Mode

- **Új gyártó: MikroTik.** CRS326-24G-2S+ jellegű switch (ether1–ether24, sfp-sfpplus1–2, saját rajz), RouterOS 7
  jellegű parancssorral, gyári (defconf) állapotból: minden port a `bridge`-ben, a bridge-en 192.168.88.1/24.
- **Gyártóváltó:** a feladatválasztóban új „Gyártó” lista (csak ha a feladatnak több változata van). A **VLAN-ok két
  switchen, trunkkel** feladat MikroTik eszközökkel is megoldható: saját teendők, 18 lépéses bemutató (VLAN-tábla,
  PVID és frame-types, tagged = trunk, `vlan-filtering`, rövidítések), MikroTik-magyarázat (Cisco–MikroTik
  összevetéssel); a célok ugyanazok. Az URL-ben: `?gyarto=mikrotik`.
- **Új feladat: Menedzsment-VLAN és Safe Mode (MikroTik).** A switchet az ADMIN gépről, hálózaton át (SSH-val) kezeled.
  Ha a VLAN-beállítás elvágja az utat, a kapcsolat megszakad (a terminál az ADMIN gép parancssorára vált: `ssh admin@…`
  vagy `konzol`). A bemutatóban előbb szándékosan kizárod magad – a **Safe Mode (Ctrl+X)** visszavonja a változtatásokat –,
  aztán helyes sorrendben átállítod a kezelést a saját VLAN-jába (VLAN-interfész, `tagged=bridge`, felhasználói
  VLAN-ok, szűrés, átállás, új cím). 16 lépéses bemutató, 12 cél, köztük ellenpróbák (a felhasználói portokról a
  kezelő cím és a régi cím sem érhető el). Véletlen VLAN-számok.
- **RouterOS-szerű parancssor (src/gyartok/routeros):** menük (`/interface`, `/interface bridge`, `… bridge port`,
  `… bridge vlan`, `… bridge host`, `/interface vlan`, `/ip address`, `/system identity`), parancsok `add`, `set`,
  `remove`, `print` (és `print detail`), `enable`, `disable`, `export`, `/ping`; menüváltás (útvonal, `..`, `/`,
  perjeles alak), rövidítés (menü, parancs, paraméter), `név=érték`, `[find …]`, sorszám és név szerinti
  hivatkozás, kérdések (`numbers:`, a hiányzó kötelező paraméter), `?` és F1 súgó (magyarul), Tab, előzmények;
  hibaüzenetek a valódi eszköz formájában (`bad command name …`, `expected end of command …`, `input does not match
  any value of …`, `failure: …`). Kimenetek a v7-es formában (`Flags:`/`Columns:` fejléc, `;;;` megjegyzés,
  dinamikus sorok), export (csak a gyáritól eltérő értékek). Safe Mode: Ctrl+X (és gomb a terminál alatt),
  `<SAFE>` a promptban.
- **Bridge a magban (src/mag/hid.js):** VLAN-szűrés (vlan-filtering) be/ki, PVID, frame-types, ingress-filtering,
  VLAN-tábla tagged/untagged tagokkal és a PVID szerinti dinamikus untagged tagsággal; MAC-tanulás VLAN-onként; a
  switch saját IP-címei (bridge vagy VLAN-interfész) válaszolnak az ARP-ra és a pingre; elérhetőség-vizsgálat a hálózati
  kezeléshez. A MikroTik nem beszél DTP-t és VTP-t.
- **Ellenőrzés:** a `vlan`, `access-port` és `trunk` cél MikroTiken a bridge-beállításokat nézi (a feladat céljai
  gyártófüggetlenek maradnak); új cél: `kezelo-ip`; a bemutatóhoz `hid-port`, `hid-vlan`, `vlan-szures`, `safe-mode`,
  `kapcsolat` feltétel.
- **Javítás (rip-1):** a bemutató két „nézd meg” lépése (`show ip route` R2-n és R3-on) a RIP-frissítés után
  észrevétlenül átugródott; most a parancs beírását is megvárja. A bemutató-tesztek mostantól minden feladatnál
  ellenőrzik, hogy egyetlen lépés sem ugrik át.
- Forrásjegyzék: új MikroTik-szakasz (F27–F36), az „ellenőrizendő” formákkal. Tesztek: 179 (új: routeros.test.js,
  hid.test.js; a bemutató-teszt a vlan-1 MikroTik-változatát és az mgmt-1-et is végigjátssza 4 változattal).

## v0.9 – 2026-11-07 – OSPF (IPv4 és IPv6): két új feladat a Dinamikus routing csoportban

- **Új feladat: OSPF (IPv4, OSPFv2).** A routerrantotta.hu „OSPF – egyterületű” leckéinek háromszög-topológiája
  (R1, R2, R3, három LAN, Area 0), R1 mögött internetszolgáltató; a portnevek ISR 4331 jellegűek (G0/0/0 …). Nyolc rész:
  kiinduló állapot; `router ospf`, router ID, `network` + wildcard; **hibakeresés** (R3-on egy beépített, eltérő
  Hello-idő – `debug ip ospf hello`); passzív LAN és referencia-sávszélesség; alapértelmezett útvonal hirdetése
  (O*E2); pont-pont hálózattípus és DR-választás prioritással (a választás nem preemptív, `clear ip ospf process`);
  költség és útvonalváltás (`tracert`); MD5-hitelesítés. Oktató módban 29 lépéses bemutató; véletlen LAN-címek és
  MD5-jelszó. 25 cél, köztük ellenpróbák (az ISP felé nem fut OSPF, az ISP-link nem szivárog be), valódi pingek.
- **Új feladat: OSPFv3 (IPv6).** Ugyanaz a háromszög csak IPv6-tal: `ipv6 unicast-routing`, `ipv6 router ospf 1`
  (IPv4-cím híján NORTRID-üzenet: kézi router ID kell), `ipv6 ospf 1 area 0` interfészenként; **hibakeresés**
  (beépített MTU-eltérés: a szomszédság EXSTART / EXCHANGE állapotban ragad – `debug ipv6 ospf adj`); passzív LAN,
  referencia-sávszélesség, ::/0 hirdetése (OE2), pont-pont link, DR-választás, költség. 25 lépéses bemutató, 22 cél.
- **OSPF-motor a magban (src/mag/ospf.js), OSPFv2-re és OSPFv3-ra:** Hello és Dead időzítő, a Hello-adatok
  ellenőrzése (terület, időzítők, maszk, hitelesítés, azonos router ID); szomszédsági állapotok DOWN-tól FULL-ig valódi
  DBD-, LSR-, LSU- és LSAck-csomagokkal; DR/BDR-választás (Wait-időzítő, nem preemptív, 0-s prioritás), pont-pont és
  loopback hálózattípus; Router, Network, AS External LSA (OSPFv3-ban Link és Intra-Area-Prefix is), elárasztás
  (DROTHER → 224.0.0.6, DR → 224.0.0.5), SPF (Dijkstra) egyenlő költségű utakkal; költség a referencia-sávszélességből
  vagy kézzel; passzív interfész; default-information originate [always]; MD5- és egyszerű jelszavas hitelesítés;
  MTU-ellenőrzés az adatbázis-cserénél. A routing táblában O és O*E2 (IPv6-ban O és OE2) sorok, AD 110.
- **Új parancsok (router):** `router ospf`, `ipv6 router ospf` és almódjuk (`router-id`, `network … area …`,
  `passive-interface [default]`, `auto-cost reference-bandwidth`, `default-information originate [always]`,
  `maximum-paths`); interfészen `ip ospf <N> area <A>`, `ip ospf cost / priority / network / hello-interval /
  dead-interval / authentication [message-digest|null] / message-digest-key / authentication-key`, `ipv6 ospf …`
  ugyanezekkel, `ip mtu`, `ipv6 mtu`, `description`; exec: `show ip ospf [neighbor | interface [brief | <if>] | database]`,
  ugyanez `ipv6`-tal, `show ip route ospf`, `show ipv6 route ospf`, `clear ip|ipv6 ospf process` (megerősítéssel),
  `debug ip|ipv6 ospf hello|adj`, `ping … source <if|cím>`, `write [memory]`. A `show ip protocols`,
  `show ipv6 protocols` és `show running-config` az OSPF-et is mutatja.
- **Ellenőrzés:** új céltípusok – `ospf` (folyamat: router ID, interfészek és terület, passzív, referencia, default
  route), `ospf-szomszed` (állapot és szerep), `ospf-interfesz` (hálózattípus, DR, költség, prioritás, időzítők, MD5).
- **Rajz:** az OSPF-csomagok kékek, buborékuk megmondja a típusukat (Hello, DBD, LSR, LSU, LSAck); a jelmagyarázatban
  csak az a protokoll látszik, amelyik forgalmaz. Csak IPv6-os PC alatt az IPv6-cím látszik.
- Az értelmező új paramétertípusai: terület (szám vagy A.B.C.D) és „a sor maradéka” (description).
- Tesztek: mindkét OSPF-bemutató alap- és 3 véletlen változattal végigjátszva (lépésátugrás nélkül), teljes megoldások
  ellenőrzése, kimenetek formája a lecke szerint, Hello- és MTU-hiba, DR-választás és nem preemptív viselkedés,
  router ID-váltás, interfész-módszer, eltérő hálózattípus, MD5-eltérés, NORTRID; 151 teszt.

## v0.8 – 2026-11-05 – Routerek, RIPv2 és RIPng (új feladatcsoport: Dinamikus routing)

- **Új feladat: RIPv2 és RIPng** a **Dinamikus routing** csoportban (a csoport később bővül). Három router háromszögben
  (R1–R3 között lassú soros vonal), R1 mögött internetszolgáltató, három LAN, IPv4 és IPv6. Hat rész: a kiinduló állapot,
  RIPv2-alapbeállítás, az automatikus összegzés csapdája (nem összefüggő 172.16-os hálózat), alapértelmezett útvonal
  terjesztése, RIPng, végül metrika és konvergencia (a soros vonal ki- és bekapcsolása `debug ip rip` mellett).
  Oktató módban 29 lépéses bemutató, gyakorló és vizsga módban véletlen LAN-címek; részletes magyarázat (a Packet
  Tracertől való eltérésekkel együtt). 27 cél, köztük ellenpróbák (nincs összevont /16, az ISP-link nem szivárog be,
  az ISP felé nem fut RIPng), és valódi pingek IPv4-en és IPv6-on.
- **Router (ISR 4331 jellegű):** GigabitEthernet0/0/0–2, Serial0/1/0–1, létrehozható Loopback. Saját rajz a topológián,
  egyenes kábelek, szaggatott soros vonal, hálózatfeliratok a rajzon.
- **A magban:** IP-továbbítás (leghosszabb előtag, TTL, egyenlő költségű utak), ARP és IPv6-szomszédfelderítés (ND),
  ICMP „Time exceeded” és „Destination unreachable”, routing tábla (C, L, S, R; adminisztratív távolság), statikus
  útvonalak, **RIP** (v1/v2, 30 s-os frissítés, triggered update, kérés, split horizon, poisoning, invalid / holddown /
  flush, auto-summary, passzív interfész, default-information originate) és **RIPng** (link-local következő ugrás,
  interfészenkénti bekapcsolás, ::/0 hirdetése). A soros vonal késleltetése a ping- és tracert-időkben is látszik.
- **Új parancsok (router):** `ip address`, `ipv6 address` (link-local is), `ipv6 enable`, `ip route`, `ipv6 route`,
  `ipv6 unicast-routing`, `router rip` (version, network, passive-interface, auto-summary, default-information originate,
  timers basic), `ipv6 router rip`, `ipv6 rip … enable / default-information originate|only`, `clock rate`, `bandwidth`,
  `show ip interface brief`, `show ipv6 interface brief`, `show ip route [rip|connected|static]`, `show ipv6 route […]`,
  `show ip protocols`, `show ipv6 protocols`, `show ip rip database`, `show ipv6 rip [database]`, `show ip arp`,
  `show running-config`, `ping`, `traceroute`, `debug ip rip`, `debug ipv6 rip`, `undebug all`, `clear ip route *`.
- **PC:** IPv6-cím és -átjáró az űrlapon (IPv6-os feladatban), IPv6-ping, `tracert`, `ipconfig` IPv6-sorokkal,
  „Destination net unreachable” és magyarázat, ha az első csomagok az ARP miatt vesznek el.
- **Ellenőrzés:** új céltípusok (`rip`, `ripng`, `ipv6-routing`, `utvonal` – „nincs” változattal ellenpróbának);
  a ping-próba IPv6-címre és több pingre is (`db`), routerek esetén „bemelegítő” pingekkel.
- A címterv-táblázat oszlopai a feladathoz igazodnak (eszköz, interfész, IPv4, IPv6, átjáró).
- Telefonon a hosszú parancsok is törnek a panelen (nincs vízszintes görgetés).
- Tesztek: a RIP-feladat bemutatója alap- és 3 véletlen változattal végigjátszva, teljes megoldás ellenőrzése,
  kimenetek formája, auto-summary hiba, poisoning a debugban, verzióeltérés, passzív interfész; 130 teszt.

## v0.7 – 2026-10-30 – Beépíthető a weboldalba

- **Védőréteg a stílusban:** a befogadó oldal általános szabályai (`button`, `form`, `label`, `input`, `.light h2`,
  `button:hover`) nem torzítják el a szimulátort. A `:where()` miatt a védőréteg csak egy osztálynyi erős, így a
  szimulátor saját `.hsz-…` szabályai továbbra is felülírják. A routerrantotta.hu stílusával ellenőrizve: a gombok,
  fülek, címek, űrlapok mérete, betűje, színe pontosan ugyanaz, mint a kipróbáló oldalon.
- **`hibajelento` beállítás** az `indit`-ban: a „Hibás a kimenet? Jelezd!” link célja megadható (a weboldalon
  `../otlet.html`, így a helyi tesztváltozatban is a helyi ötletküldőre visz). A link mindig tartalmaz `parancs=`
  paramétert (üresen is) – ebből tudja az ötletküldő, hogy a szimulátorból jöttek.
- README: „Beépítés egy weboldalba” rész.
- A weboldal tesztváltozatába (teszt/v0.11/szimulator) beépítve – a weboldal repójába nem került fel.

## v0.6 – 2026-10-30 – Bemutató buborékokkal, állítható sebesség

- **Bemutató (oktató mód):** buborékok vezetnek végig a feladaton lépésről lépésre: a rajzon az eszközre, a terminál
  beviteli sorára, a PC-űrlapra vagy az Ellenőrzés gombra mutatnak, és megmondják, **mit** írj be és **miért**.
  - A lépés az **állapot** alapján teljesül (rövidítve is, más sorrendben is): pl. ha a VLAN megvan a jó névvel.
    Ha a tanuló előreszaladt, a bemutató átugorja a már elvégzett lépéseket.
  - Ha a lépés másik eszközön van, a buborék előbb az eszköz fülére mutat. Amíg a terminál ír (pl. fut a ping) és
    amíg az Ellenőrzés fut, a buborék nem takar.
  - „Kihagyom ezt a lépést”, „Bemutató bezárása”, és a panelen „Bemutató (buborékok)” gomb az újraindításhoz.
  - Mindkét feladathoz: VLAN-feladat 19 lépés, VTP-feladat 17 lépés (a revíziócsapda nullázásával kezdve).
- **Csomagok sebessége** a rajz alatt: Nagyon lassú (0,2×), Lassú (0,4×), Normál, Gyors (2×). Az egész szimulált idő
  lassul (a csomagok, a ping, a link feljövetele), így lassítva is ugyanúgy működik a hálózat – csak jól követhető.
  Feladatváltáskor megmarad (a böngészőben nem tároljuk el).
- A kipróbáló oldalról lekerült a „fejlesztői kipróbáló oldal” felirat.
- Új modulok: `src/feladat/vezetett.js` (a lépések logikája, rajz nélkül – tesztelhető), `src/nezet/buborek.js`.
  Feladatfájl: új `bemutato` mező (lépések: hol, eszköz, szöveg, miért, be, kesz).
- Tesztek: a bemutató végigjátszása mindkét feladatra alapadatokkal és 3–3 véletlen változattal (minden lépés
  teljesül, a végén hibátlan az ellenőrzés), előreszaladás; 119 teszt.

## v0.5 – 2026-10-30 – Véletlen adatok, megosztható változatok

- **Gyakorló és Vizsga módban minden indításkor más adatok:** VLAN-számok (2–254), VLAN-nevek, IP-címek
  (a harmadik bájt a VLAN száma, a gépek száma is véletlen), és a VTP-feladatban a tartománynév, a jelszó, a
  helyi és a „régi” VLAN, valamint a csapda revíziószáma. A szövegek, a címterv, a teendők, a tippek, a magyarázat
  és az ellenőrzés is ehhez igazodik. **Oktató módban** maradnak az alapadatok (VLAN 10 IRODA …).
- **Változatszám és link:** a panelen „Véletlen adatok – változat: #12345”, és **Link másolása** gomb. A link
  (`?feladat=…&mod=…&mag=12345`) mindenkinek pontosan ugyanazt a változatot adja – pl. a tanár így adhat ki
  egy vizsgát az osztálynak. (Ha a böngésző nem engedi a vágólapot, a link kijelölve megjelenik.)
- **Új változat** gomb (gyakorló és vizsga módban): ugyanaz a feladat más adatokkal. Az **Újrakezdés** ugyanazt a
  változatot indítja újra.
- **Feladatfájl:** új `valtozok` mező (szabályok: szám tartománnyal, lista, jelszó; „különbözzön ettől”), a
  szövegekben helyőrzők: `{VLAN1}`, `{VLAN1|es}` → „10-es”, `{VLAN1|aes}` → „a 10-es” (helyes magyar raggal és
  névelővel: 20-as, az 5-ös, 140-es …). Új modulok: `src/feladat/veletlen.js`, `src/magyar.js`.
- Javítva: a magyarázó üzenetekben a VLAN-szám ragja („a 20-as VLAN” a korábbi „20-es” helyett).
- Tesztek: 300 változat feladatonként (nincs maradék helyőrző, különböző VLAN-ok), 8–8 véletlen változat teljes
  megoldása és ellenőrzése, a VTP-csapda véletlen adatokkal is; 115 teszt.

## v0.4 – 2026-10-30 – Három mód: Oktató, Gyakorló, Vizsga

- **Módválasztó** a feladatválasztó mellett: **Oktató | Gyakorló | Vizsga**. A mód az URL-be is bekerül
  (`?feladat=vtp-1&mod=vizsga`). Ha a tanuló már dolgozott, feladat- vagy módváltás és Újrakezdés előtt rákérdez.
- **Oktató mód:** mint eddig – a teendők mellett a parancsok, Ellenőrzés bármikor, a magyarázat lenyitható.
- **Gyakorló mód:** a teendők csak a célt mondják ki (parancs nélkül). Teendőnként **Tipp** gomb, amely fokozatosan
  segít; az utolsó tipp a megoldás. Sikeres ellenőrzéskor kiírja, hány tipp kellett.
- **Vizsga mód:** csak a forgatókönyv és a követelmények; nincs parancs, nincs tipp, a magyarázat zárva.
  Az idő mérődik. **Beadás** többször is lehet: ilyenkor csak a ✔/✘ látszik, a részletes okok nem.
  Ha minden cél teljesül: „Sikeres vizsga!” idővel és a beadások számával, és megnyílik minden.
  A **Feladom** gomb is megnyitja a parancsokat, a részletes okokat és a magyarázatot.
- **Feladatfájl:** a teendők új alakja `{ cel, parancsok, tippek }` (a régi, szöveges alak is működik); mindkét
  feladat átírva. A leírások parancs nélküliek, hogy a vizsga módban se áruljanak el semmit.
- Új teszt a feladatfájlokra (a célok tényleg parancs nélküliek, minden teendőnek van parancsa és tippje); 109 teszt.

## v0.3 – 2026-10-30 – Feladatválasztó, VTP-feladat, magyarázatok

- **Főoldal:** rövid bemutatás a szimulátorról; a „Mit próbálj ki?” lista helyett minden feladat saját magyarázatot kapott.
- **Feladatválasztó:** két legördülő lista (feladattípus → feladat) és Újrakezdés gomb. Váltáskor a feladat
  azonnal betöltődik, az URL-be is bekerül (`?feladat=vtp-1`), így a link megosztható.
- **Új feladat: „VTP: server, transparent, client”** (`feladatok/vtp-1.js`): három switch sorban, SW3 egy régi
  laborból jön 15-ös revízióval (a klasszikus revíziócsapda), VTP-tartomány, jelszó, version 2, a transparent switch
  helyi VLAN-ja. 22 cél, köztük ellenpróbák (a régi VLAN-ok és a helyi VLAN nem terjedhet el).
- **Magyarázat minden feladat végén** (lenyitható): mit, miért és miért úgy állítunk be, plusz „Próbáld ki!” ötletek.
  A szövegekben a parancsok egyenközű betűvel jelennek meg.
- **VTP a szimulátorban** (`src/mag/vtp.js`): server / client / transparent, tartománynév (a NULL tartományú switch
  átveszi az elsőt, amit hall), jelszó (eltérésnél MD5-hibasor), 1-es és 2-es verzió (a transparent továbbengedés
  különbsége), revíziószám (a nagyobb nyer, kliensé is), nullázás transparent móddal vagy tartományváltással.
  A DTP eltérő tartománynévnél nem egyeztet trunkot. A rajzon a VTP-hirdetés szaggatott szélű fehér pötty.
- **Új parancsok:** `vtp mode server | client | transparent`, `vtp domain`, `vtp password`, `no vtp password`,
  `vtp version`, `show vtp status`, `show vtp password`. Kliensen a VLAN-módosítás tiltva, transparent módban a
  VTP-beállítás és a VLAN-ok a running-configban is látszanak, és kiterjesztett VLAN (1006–4094) is létrehozható.
- 103 automatikus teszt (10 új a VTP-re).

## v0.2 – 2026-10-30 – Az első feladat: VLAN-ok két switchen, trunkkel

- **Első feladat** (`feladatok/vlan-1.js`): 2 switch, 4 PC, 2 VLAN (10 IRODA, 20 RAKTAR), trunk a két switch között.
  A feladatpanelen leírás, teendők, címterv és **Ellenőrzés** gomb.
- **A hálózat magja** (`src/mag/`): kábelek, Ethernet-keretek, 802.1Q-címke (access / trunk, natív VLAN),
  MAC-tábla tanulása és öregedése (300 s), elárasztás, egyszerűsített DTP (dynamic auto / desirable), ARP, IPv4, ping.
  Minden egy közös szimulált órán fut.
- **Eredményalapú ellenőrzés ellenpróbával:** állapot (VLAN-ok, portok, trunk, IP-címek), valódi ping-próbák,
  és ellenpróbák: a szórás (broadcast) nem juthat át másik VLAN-ba, a különböző VLAN-ú gépek nem érik el egymást.
  Minden cél mellett rövid magyarázat, mi a gond.
- **Ping-animáció:** a csomagok végigcsúsznak a kábeleken (ARP = narancs, ping = fekete-sárga), a trunkon a
  VLAN-címke is látszik, az eldobott keret helyén ✕ jel.
- **Topológia:** két switch és négy PC saját rajzzal, kábelek portcímkékkel, link-LED-ek, a trunk kiemelve;
  kattintásra (vagy a fülekkel) választható, melyik eszközt kezeled.
- **PC-ablak:** IP-cím, maszk, átjáró beállítása (ellenőrzéssel), és parancssor: `ping` (`-n`), `ipconfig` (`/all`),
  `arp -a`, `arp -d`, `hostname`, `cls`, `help`.
- **Új IOS-szerű parancsok:** `switchport mode access | trunk | dynamic auto | dynamic desirable`, `no switchport mode`,
  `switchport access vlan` (nem létező VLAN-t létrehoz), `no switchport access vlan`, `show interfaces trunk`,
  `show interfaces status`, `show mac address-table` (`dynamic`).
- **Valódi viselkedés:** a `show vlan brief` nem mutatja a trunk portokat; `shutdown` / `no shutdown` után
  `%LINK-3-UPDOWN` és `%LINEPROTO-5-UPDOWN` üzenetek mindkét switch konzolján; a túloldali VLAN hiányában a
  trunk eldobja a keretet.
- 93 automatikus teszt (29 új a hálózatra, a switchport-parancsokra, a PC-re és az ellenőrzésre).

## v0.1 – 2026-10-29 – A váz

Az első kipróbálható változat: egy switch és egy IOS-szerű parancssor.

- **Repó előkészítése:** `.gitignore`, `package.json` (esbuild az építéshez), automatikus tesztek (`node --test`),
  javított README, forrásjegyzék (`docs/forrasok.md`).
- **Kipróbáló oldal** (`index.html`) a weboldal színeivel, telefonon is (vízszintes görgetés nélkül).
- **Topológianézet:** saját rajzú, 24+2 portos switch SVG-ben; a gépnév élőben frissül, a lekapcsolt portok jelölve.
- **Terminál:** fekete háttér, sárga prompt; Enter, `?`, Tab, ↑/↓ (Ctrl+P/N), Ctrl+A/E, Ctrl+Z,
  `--More--` lapozás; érintőképernyőn gombok (`?`, Tab, ↑, ↓, Ctrl+Z, Tovább, Kilépés).
- **Módok:** `Switch>`, `Switch#`, `(config)#`, `(config-if)#`, `(config-if-range)#`, `(config-vlan)#`;
  `enable`, `disable`, `configure terminal` (és csak `configure` kérdéssel), `exit`, `logout`, `end`, `do`.
  Almódban a globális parancsok is működnek (mint a valódi eszközön).
- **Rövidítés** szavanként (`conf t`, `sh vl br`, `int ra fa0/1 - 4`), kis-/nagybetű mindegy.
- **Hibaüzenetek:** kétértelmű, hiányos, érvénytelen (`^` a hiba helyén), névfeloldás exec módban
  („Translating …”), `% Unrecognized command` a súgóban.
- **Parancsok:** `hostname`, `no hostname`, `vlan`, `no vlan`, `name`, `no name`, `interface`,
  `interface range`, `shutdown`, `no shutdown`, `show vlan brief`, `show running-config`.
- **Valódi viselkedés:** a VLAN-ok VTP server módban nem látszanak a running-configban; a kiterjesztett
  VLAN-ok (1006–4094) nem hozhatók létre; a gyári VLAN-ok nem törölhetők; naplóüzenetek időbélyeggel.
- A még meg nem írt, de létező parancsokra (pl. `copy`, `ping`, `switchport`) a szimulátor megjegyzést ír
  hibaüzenet helyett – és így a rövidítés is úgy viselkedik, mint a valódi eszközön (pl. `dis` kétértelmű).
- „Hibás a kimenet? Jelezd!” link a weboldal ötletküldőjéhez.
