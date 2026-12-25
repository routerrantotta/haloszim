# Kimenet-forrásjegyzék

Itt van összegyűjtve, hogy a szimulátor egy-egy parancsának kimenete és hibaüzenete **milyen formát** követ, és
ezt a formát milyen nyilvános forrásokból állítottuk össze. Szöveget nem másolunk: csak a formát jegyezzük fel
(oszlopok, sorrend, szóközök, hibaüzenetek), a súgószövegek és a magyarázatok saját megfogalmazások.

Utánzott eszközök: **2960-24 jellegű switch, IOS 15.0 jellegű kimenetek**; **ISR 4331 jellegű router** (IOS XE 16);
v0.10-től **CRS326-24G-2S+ jellegű MikroTik switch, RouterOS 7 jellegű kimenetek** (lásd a MikroTik-szakaszt lent);
v0.12-től **RB5009UG+S+ jellegű MikroTik router** (BGP); v0.13-tól **3560-24 jellegű L3 switch** (SVI, routolt port).
Homelab még nincs.
Szabály: parancsonként legalább 2 forrás. Ahol ez még nincs meg, ott **„ellenőrizendő”** a jelölés –
ezeket érdemes elsőként összevetni egy valódi eszközzel vagy újabb forrásokkal.

## Források

| # | Forrás | Mire jó |
|---|--------|---------|
| F1 | [Cisco – Using the Command-Line Interface (ME 3600X/3800X konfigurációs útmutató)](https://cisco.com/en/US/docs/switches/metro/me3600x_3800x/trash/swcli.html) | hibaüzenetek, ? súgó alakjai, rövidítés, előzmények alapmérete (10) |
| F2 | [Cisco Tech Note 46253 – ip domain-lookup](https://cisco.com/c/en/us/support/docs/routers/10000-series-routers/46253-ipdomain-lookup.html) | elgépelt parancs exec módban → „Translating …” |
| F3 | [Cisco Community – show vlan brief vs. show vlan id 1](https://community.cisco.com/t5/switching/different-output-show-vlan-brief-and-show-vlan-id-1/m-p/3754258) | show vlan brief oszlopszélességei; a trunk portok nem látszanak benne |
| F4 | [ITExamAnswers – 3.4.6 Lab: Configure VLANs and Trunking](https://itexamanswers.net/3-4-6-lab-configure-vlans-and-trunking-answers.html) | show vlan brief elrendezése, 1002–1005 act/unsup, port nélküli VLAN sora |
| F5 | [NetworkAcademy.io – VLAN Concept](https://www.networkacademy.io/ccna/ethernet/vlan-concept) | show vlan brief: portok tördelése, VLAN 1 portjai, gyári VLAN-ok |
| F6 | [Aliyun – 2960-24 konfiguráció (éles környezet)](https://developer.aliyun.com/article/519446) | 2960 running-config felépítése, sorrendje (12.2-es példány) |
| F7 | [Cisco Community – VTP server és transparent mód különbsége](https://community.cisco.com/t5/switching/the-difference-between-vtp-server-and-transparent-mode-on/m-p/2490961) | VTP server módban a VLAN-ok nincsenek a running-configban |
| F8 | [Cisco NetAcad tananyag (Tartui Egyetem tükre), 3.2.1.1](https://courses.cs.ut.ee/all/MTAT.08.003/mat/2mrs/course/module3/3.2.1.1/3.2.1.1.html) | a normál VLAN-ok a vlan.dat fájlban vannak |
| F9 | [KSU – Lab 02: Switch Configuration](https://faculty.ksu.edu.sa/sites/default/files/lab02_switchconfig_0.pdf) | promptok, „Enter configuration commands …”, %SYS-5-CONFIG_I, „con0 is now available”, „Press RETURN …” |
| F10 | [Cisco Community – VLAN description, 2960](https://community.cisco.com/t5/switching/vlan-description-switch-2960/m-p/3693786) | alapértelmezett VLAN-név (VLAN0010), a név legfeljebb 32 karakter |
| F11 | [Cisco Community – trunk portok egy Catalyst 2960-on](https://community.cisco.com/t5/switching/create-trunkports-on-catalyst-2960/m-p/2159710) | show interfaces trunk: a négy szakasz; link nélküli trunk port: status „other”, VLAN-listák „none” |
| F12 | [administrator.de – show mac address-table IOS 15-ön](https://administrator.de/forum/cisco-switch-ios-15-show-mac-address-table-249926.html) | show mac address-table: fejléc, STATIC/CPU és DYNAMIC sorok, összesítő sor |
| F13 | [Cisco Community – auto/auto: a-full, a-100](https://community.cisco.com/t5/switching/default-auto-negotiate-shows-a-full-a-100/td-p/4747925) | show interfaces status: valódi eszközön a-full / a-100 (a Packet Tracer itt „auto”-t mutat) |
| F14 | [Cisco Community – VTP egy 2960XR-en](https://community.cisco.com/t5/switching/vtp-in-switch-2960xr/m-p/3192215) | show vtp status IOS 15-ös formája (VTP Version capable, Feature VLAN szakasz), `*** MD5 digest checksum mismatch on trunk: … ***` |
| F15 | [UCG – Lab 3 (2017), VTP-gyakorlat](https://www.ucg.ac.me/skladiste/blog_2904/objava_20332/fajlovi/lab3_2017.pdf) | a vtp mode / domain / password válaszüzenetei, kliens VLAN-tiltás, régi (12.x) show vtp status |
| F16 | [Cisco fórum – transparent → client váltás](https://supportforums.cisco.com/t5/switching/behavior-when-changing-vtp-transparent-to-vtp-client/m-p/1935598/highlight/true) | `Setting device to VTP CLIENT mode.`; transparentben a revízió 0, kliensként átveszi a server nagyobb revízióját |
| F17 | A felhasználó megoldókulcsa: „Dinamikus forgalomirányítás: RIPv2 és RIPng” (Packet Tracer 9.0-ban mérve, 2026-11-03) | show ip protocols, show ip route (RIP-sorok), show ipv6 route, debug ip rip (poisoning), tracert, `% IPv6 routing not enabled` |
| F18 | [Cisco IOS IP Routing: RIP Command Reference](https://www3-realm.cisco.com/en/US/docs/ios/iproute_rip/command/reference/irr_rip.html) | show ip protocols, show ip rip database, debug ip rip mezői és alakja |
| F19 | [Cisco IOS IPv6 Command Reference – show ipv6 rip](https://cisco.com/en/US/docs/ios/ipv6/command/reference/ipv6_16.html) | show ipv6 rip (folyamat-adatok, időzítők: 30/180/0/120), show ipv6 rip database |
| F20 | [amitsciscozone – Basic RIPng Configuration](https://sites.google.com/site/amitsciscozone/ipv6/basic-ripng-configuration), [RIPng Holddown Timer](https://sites.google.com/site/amitsciscozone/ipv6/ripng-holddown-timer) | valódi RIPng-kimenetek: show ipv6 route (R-sorok, via FE80::…), show ipv6 rip database |
| F21 | [Cisco NetAcad tananyag (Tartui Egyetem tükre), 7.3.1.5](https://courses.cs.ut.ee/all/MTAT.08.003/mat/2mrs/course/module7/7.3.1.5/7.3.1.5.html) | show ip protocols RIP-pel |
| F22 | [Cisco Community – ISR4331](https://community.cisco.com/t5/routing/isr4331-can-t-even-ping-itself/m-p/4735505) | ISR 4331 portnevei (GigabitEthernet0/0/0 …), show ip interface brief IOS XE-n |
| F23 | [basicitnetworking – Troubleshooting RIP v2](https://basicitnetworking.blogspot.com/2012/11/troubleshooting-rip-v2.html?m=1), [NetworkLessons fórum – RIP](https://forum.networklessons.com/t/rip-distance-vector-routing-protocol/876/4) | debug ip rip valódi kimenete (sending/received, build update entries, `in N hops`) |
| F24 | A Routerrántotta saját tananyaga: „OSPF – egyterületű” 1–4. lecke (weboldal, teszt/v0.17/tananyag/ospf-*.html) | show ip ospf neighbor, show ip ospf interface [brief], show ip ospf database, show ip route ospf (O, O*E2), show ip protocols (OSPF), debug ip ospf hello (Mismatched hello parameters, Dead R/C …), %OSPF-5-ADJCHG, `% OSPF: Reload or use …`, `% OSPF: Reference bandwidth is changed.` |
| F25 | [ITExamAnswers – Lab 79: Configuring Single-Area OSPFv3](https://itexamanswers.net/lab-79-configuring-single-area-ospfv3.html) | %OSPFv3-4-NORTRID és %OSPFv3-5-ADJCHG alakja, show ipv6 ospf neighbor fejléce (Interface ID oszlop) |
| F26 | [Cisco Community – OSPFv3 Packet Tracer 7.3-ban](https://community.cisco.com/t5/ipv6/ospfv3/td-p/4089888), [ipSpace – OSPFv3 Router ID](https://blog.ipspace.net/2008/04/ipv4-forever/) | IPv4-cím nélkül az OSPFv3 nem tud router ID-t választani; a PT nem ismeri a `router ospfv3` formát |
| E | Saját emlékezet (CCNA-oktatás, Packet Tracer-gyakorlat) | csak kiegészítésként; egyedül nem elég |

## Parancsok és üzenetek

| Mit | Forma a szimulátorban | Források | Állapot |
|-----|------------------------|----------|---------|
| Kétértelmű rövidítés | `% Ambiguous command:  "sor"` (két szóköz a kettőspont után) | F1, E | rendben |
| Hiányos parancs | `% Incomplete command.` + üres sor | F1, E | az üres sor: ellenőrizendő |
| Érvénytelen szó | `^` a hibás karakter alatt (a prompt hosszát is számolva), majd `% Invalid input detected at '^' marker.` + üres sor | F1, E | rendben; az üres sor: ellenőrizendő |
| Ismeretlen szó exec módban (egy szó) | `Translating "x"...domain server (255.255.255.255)`, várakozás, `% Unknown command or computer name, or unable to find computer address` | F2, E | rendben (F2-ben kétszer jelenik meg a Translating sor – egyszerűsítés) |
| Ismeretlen első szó exec módban (több szó) | `^` a MÁSODIK szó alatt (az első szót gépnévnek veszi) | E | ellenőrizendő |
| ? súgó szó közben (`sh?`) | az illő szavak oszlopokban, majd üres sor | F1, E | rendben |
| ? súgó szóköz után (`show ?`) | `  szó  magyarázat` sorok, a végén `  <cr>`, ha Enter is jó; csak `?`-nél fejléc (pl. `Exec commands:`) | F1, E | a `<cr>` és a fejléc: ellenőrizendő |
| ? ismeretlen szóra | `% Unrecognized command` | E | ellenőrizendő |
| Tab | egyértelmű előtag → teljes szó + szóköz; különben nincs változás | F1, E | rendben |
| Előzmények | módcsoportonként (exec / konfig) külön, 10 sor | F1, E | a külön lista: ellenőrizendő |
| `configure terminal` | `Enter configuration commands, one per line.  End with CNTL/Z.` | F9, E | rendben |
| csak `configure` | `Configuring from terminal, memory, or network [terminal]? `; rossz válaszra `?Must be "terminal", "memory" or "network"` | E | ellenőrizendő |
| Kilépés a konfigurációból (`end`, `exit`, Ctrl+Z) | új prompt, majd `*Mar  1 hh:mm:ss.mmm: %SYS-5-CONFIG_I: Configured from console by console` | F9, E | rendben; az időbélyeg (óra beállítása nélkül, `service timestamps … datetime msec`): ellenőrizendő |
| `exit` exec módban | `Switch con0 is now available`, üres sorok, `Press RETURN to get started.` | F9, E | rendben |
| Promptok | `Switch>`, `Switch#`, `(config)#`, `(config-if)#`, `(config-if-range)#`, `(config-vlan)#` | F9, E | rendben |
| `hostname` hibás karakterrel | `% Hostname contains one or more illegal characters.` | E | ellenőrizendő |
| `vlan 1006–4094` VTP server módban | `Extended VLAN(s) not allowed in current VTP mode.` + `%Failed to commit extended VLAN(s) changes.` | E | ellenőrizendő |
| gyári VLAN törlése / átnevezése | `%Default VLAN 1 may not be deleted.` / `%Default VLAN 1002 may not have its name changed.` | E | ellenőrizendő |
| Alap VLAN-név, névhossz | `VLAN0010`, legfeljebb 32 karakter | F10, E | rendben |
| `shutdown` | `*Mar  1 …: %LINK-5-CHANGED: Interface FastEthernet0/1, changed state to administratively down` | E | ellenőrizendő |
| `show vlan brief` | üres sor; fejléc; elválasztó 4-32-9-31 kötőjellel; portok vesszővel, soronként ≤31 karakter (4 port), folytatás a Ports oszlop alatt (48 szóköz); 1002–1005 `act/unsup` | F3, F4, F5 | rendben |
| `show running-config` | `Building configuration...`, üres sor, `Current configuration : N bytes`, majd a konfiguráció `!`-ekkel tagolva, `end`; a sorrend F6 szerint | F6, F7, F8, E | a `version 15.0` és a pontos `!`-számok: ellenőrizendő |
| VLAN-ok a running-configban | VTP server módban NEM látszanak (vlan.dat), transparent módban igen | F7, F8 | rendben |
| `switchport mode access/trunk/dynamic …` | a running-configban: ` switchport access vlan N`, utána ` switchport mode access`; trunknál ` switchport mode trunk`; a gyári dynamic auto nem látszik | E | ellenőrizendő |
| `switchport access vlan` nem létező VLAN-nal | `% Access VLAN does not exist. Creating vlan N`, és a VLAN létrejön (VLAN00NN névvel) | E | ellenőrizendő |
| `show interfaces trunk` | üres sor; 4 szakasz (Mode/Encapsulation/Status/Native vlan; allowed; allowed and active; forwarding), Port oszlop 12 karakter; mód: on / auto / desirable; `802.1q`; ha nincs trunk: üres kimenet | F11, E | az oszlopszélességek: ellenőrizendő |
| `show interfaces status` | Port (9+1), Name (18+1), Status (12+1), Vlan (10+1), Duplex (6, jobbra), Speed (6, jobbra), Type; connected / notconnect / disabled; trunk portnál Vlan = `trunk` | F13, E | az oszlopszélességek: ellenőrizendő |
| `show mac address-table` | cím, 43 kötőjel, üres sor, fejléc; sor: VLAN jobbra 4 karakteren, 4 szóköz, MAC, 4 szóköz, típus 8 karakteren, 4 szóköz, port; előbb a 20 STATIC/CPU sor; végül `Total Mac Addresses for this criterion: N` | F12, E | a dinamikus sor: rendben; a statikus sorok listája: ellenőrizendő |
| `show vlan brief` trunk porttal | a trunkként működő port nem szerepel | F3 | rendben |
| Link le / fel | `%LINK-3-UPDOWN: Interface …, changed state to down/up`, utána `%LINEPROTO-5-UPDOWN: Line protocol on Interface …, changed state to down/up` (a szimulátorban 1 s, illetve 2 s múlva) | E | az időzítés: ellenőrizendő |
| PC: `ping` | üres sor, `Pinging X with 32 bytes of data:`, `Reply from X: bytes=32 time<1ms TTL=128` / `Request timed out.` / `Reply from <saját IP>: Destination host unreachable.` / `PING: transmit failed. General failure.`; statisztika (`Packets: Sent = …, Received = …, Lost = … (…% loss),`) | E | ellenőrizendő (asztali gépek parancssorának formája; gyártónév nélkül) |
| PC: `ipconfig`, `arp -a` | `Ethernet adapter FastEthernet0:`, pontozott címkék; `Interface: IP --- 0x2`, `Internet Address / Physical Address / Type` | E | ellenőrizendő |
| `vtp mode …` | `Setting device to VTP SERVER/CLIENT/TRANSPARENT mode.`; ha már az: `Device mode already VTP SERVER.` | F15, F16 | rendben (régebbi IOS-forma; a 15.x a „… mode for VLANS.” alakot is írhatja: ellenőrizendő) |
| `vtp domain …` | `Changing VTP domain name from NULL to X`; azonos névnél `Domain name already set to X.` | F15, E | a második: ellenőrizendő |
| `vtp password …` / `no vtp password` | `Setting device VLAN database password to X` / `Clearing device VLAN database password.` | F15, E | a második: ellenőrizendő |
| `vtp version` kliensen | `Cannot modify version in VTP client mode` | E | ellenőrizendő |
| VLAN létrehozása kliensen | `VTP VLAN configuration not allowed when device is in CLIENT mode.` | F15, E | a % jel nélküli alak: ellenőrizendő |
| `show vtp status` | IOS 15-ös forma: 7 fejsor (címke 32 karakteren, `: `), server esetén `Local updater ID …`, üres sor, `Feature VLAN:`, 14 kötőjel, 5 sor (címke 34 karakteren), MD5 két sorban 8-8 bájt; eltérő jelszónál `*** MD5 digest checksum mismatch on trunk: Gi0/1 ***` | F14, F15 | a pontos szélességek és a `3-1-93` dátumforma: ellenőrizendő |
| `show vtp password` | `VTP Password: X`; ha nincs: `The VTP password is not configured.` | E | ellenőrizendő |
| VTP a running-configban | csak transparent módban: `vtp domain X`, `vtp mode transparent`, és a VLAN-ok | F7, E | rendben |
| `--More--` | 24 soros terminál: 23 sor, majd ` --More-- `; szóköz = oldal, Enter = sor, más = vége | E | ellenőrizendő |

## Router, RIP, RIPng (v0.8-tól)

Utánzott eszköz: **ISR 4331 jellegű router, IOS XE 16 jellegű kimenetek**.

| Mit | Forma a szimulátorban | Források | Állapot |
|-----|------------------------|----------|---------|
| `show ip interface brief` | `Interface` 23, `IP-Address` 16, `OK?` 4, `Method` 7, `Status` 22 karakter, majd `Protocol`; `unassigned` / `YES unset` | F22, F17, E | rendben |
| `show ipv6 interface brief` | `Név [up/up]`, alatta 4 szóközzel a link-local, majd a globális címek; cím nélkül `unassigned` | F17, E | ellenőrizendő |
| `show ip route` | rövidített kódsor (csak a használt kódok), `Gateway of last resort is …`, osztályos csoportok: `… is subnetted, N subnets` (egy maszk: a sorokban nincs /hossz), `… is variably subnetted, N subnets, M masks`; kód 6 (csoportban 9) karakteren; második egyenlő út a `[` alá igazítva; `is possibly down, routing via …` | F17, F18, E | rendben; a kódsor szándékosan rövid |
| `show ipv6 route` | `IPv6 Routing Table - default - N entries`, rövidített kódsor, `R   előtag [120/m]`, alatta `     via FE80::x, interfész`; a végén `L   FF00::/8` `via Null0, receive` | F20, F17 | rendben |
| `show ip protocols` | `*** IP Routing is NSF aware ***`, `Routing Protocol is "rip"`, időzítők, `Default version control: send version 2, receive version 2` (PT-ben „receive 2”), interfésztábla, `Automatic network summarization is (not) in effect`, `Maximum path: 4`, hálózatok, passzív interfészek, `Routing Information Sources`, `Distance: (default is 120)` | F18, F21, F17 | rendben |
| `show ipv6 protocols` | `IPv6 Routing Protocol is "connected"` / `"application"` / `"ND"` / `"rip NÉV"`, `Interfaces:`, `Redistribution:` | F17, E | ellenőrizendő |
| `show ip rip database` | `hálózat/hossz    directly connected, interfész`, tanultnál alatta `    [metrika] via cím, kor, interfész`; `auto-summary` sorok | F18, E | ellenőrizendő |
| `show ipv6 rip` / `database` | `RIP process "NÉV", port 521, multicast-group FF02::9, pid …`, időzítők (30, 180, holddown 0, garbage 120); adatbázis: ` előtag, metric m, installed`, alatta `interfész/FE80::x, expires in N secs` | F19, F20 | rendben |
| `debug ip rip` | `RIP: sending v2 update to 224.0.0.9 via IF (cím)`, `RIP: build update entries`, `cím/hossz via 0.0.0.0, metric m, tag 0`; fogadás: `RIP: received v2 update from cím on IF`, `     cím/hossz via 0.0.0.0 in N hops`; bekapcsolva: `RIP protocol debugging is on` | F23, F17, F18 | rendben |
| `debug ipv6 rip` | `RIPng: Sending multicast update on IF for NÉV`, `src=`, `dst=`, `sport/dport`, `command=2, version=1, mbz=0, #rte=N`, `tag=0, metric=m, prefix=…` | E | ellenőrizendő |
| `undebug all` | `All possible debugging has been turned off` | E | ellenőrizendő |
| router `ping` | `Type escape sequence to abort.`, `Sending 5, 100-byte ICMP Echos to X, timeout is 2 seconds:`, `!!!!!` (`.` időtúllépés, `U` elérhetetlen), `Success rate is N percent (a/5), round-trip min/avg/max = …` | E (közismert) | ellenőrizendő (2. forrás) |
| router `traceroute` | `Tracing the route to X`, `VRF info: (vrf in name/id, vrf out name/id)`, `  1 cím 20 msec 20 msec 20 msec` | E | ellenőrizendő |
| PC `tracert` | `Tracing route to X over a maximum of 30 hops`, `  1    <1 ms    <1 ms    <1 ms  cím`, `Request timed out.`, `Trace complete.` | F17, E | rendben |
| Hibaüzenetek | `% IPv6 routing not enabled`; `%Inconsistent address and mask`; `% X overlaps with IF`; `Bad mask /N for address X`; `% Use the link-local keyword …`; `%No matching route to delete` | F17 (az első), E | a többi ellenőrizendő |
| `show running-config` (router) | IOS XE 16.9 jellegű váz: interfészenként `ip address`/`no ip address`, `shutdown`, `negotiation auto`, IPv6-címek, `ipv6 rip NÉV enable`; `router rip` blokk (version, passive-interface, network, default-information originate, no auto-summary); `ip route`, `ipv6 route`, `ipv6 router rip NÉV` | E | ellenőrizendő |

### OSPF (v0.9)

| Mit | Forma a szimulátorban | Források | Állapot |
|-----|------------------------|----------|---------|
| `show ip ospf neighbor` | üres sor, `Neighbor ID     Pri   State           Dead Time   Address         Interface`, sorok: RID (15), Pri (jobbra, 4), `FULL/DR` (16), `00:00:33` (12), cím (16), interfész; pont-pont linken `FULL/  -` | F24, E | rendben |
| `show ipv6 ospf neighbor` | fejléc: `OSPFv3 Router with ID (…) (Process ID 1)`, oszlopok: … `Dead Time   Interface ID    Interface` | F25, E | rendben |
| `show ip ospf interface brief` | `Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C`; állapotok: DR, BDR, DROTH, P2P, LOOP, WAIT, DOWN; OSPFv3-ban `Intf ID` oszlop | F24, E | az IPv6-os változat ellenőrizendő |
| `show ip ospf interface <if>` | a lecke sorai (Internet Address, Process ID / Router ID / Network Type / Cost, Transmit Delay / State / Priority, DR, BDR, Timer intervals, Hello due in, Neighbor Count, Adjacent with) + `Attached via Network Statement / Interface Enable`, `No Hellos (Passive interface)`, MD5-sorok | F24, E | a kiegészítő sorok ellenőrizendők |
| `show ip ospf database` | `Router Link States (Area 0)` (Link ID, ADV Router, Age, Seq#, Checksum, Link count), `Net Link States`, `Type-5 AS External Link States` (Tag) | F24, E | rendben (az ellenőrzőösszeg ál-érték) |
| `show ipv6 ospf database` | Router, Net, Link (Type-8), Intra Area Prefix, Type-5 AS External szakaszok | E | ellenőrizendő |
| `show ip route` OSPF-sorai | `O        10.0.23.0/30 [110/20] via …, 00:04:51, Gi…` (ECMP: második sor behúzva), `O*E2  0.0.0.0/0 [110/1] via …`; IPv6: `O   pfx [110/20]`, `OE2 ::/0 [110/1], tag 1` | F24, E | az IPv6-os sorok ellenőrizendők |
| `show ip protocols` (OSPF) | `Routing Protocol is "ospf 1"`, Router ID, ASBR-sor, `Number of areas …`, `Maximum path: 4`, `Routing for Networks:`, `Routing on Interfaces Configured Explicitly (Area 0):`, `Passive Interface(s):`, `Routing Information Sources:`, `Distance: (default is 110)` | F24, E | rendben |
| `show ipv6 protocols` (OSPF) | `IPv6 Routing Protocol is "ospf 1"`, Router ID, `Number of areas: …`, `Interfaces (Area 0):`, `Redistribution:` | E | ellenőrizendő |
| `show ip ospf` / `show ipv6 ospf` | rövidített összefoglaló (Routing Process, Start time, ASBR, Reference bandwidth unit, Area BACKBONE(0), SPF executed …) | E | ellenőrizendő |
| Naplóüzenetek | `%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on Gi… from LOADING to FULL, Loading Done` (`EXCHANGE to FULL, Exchange Done`; `FULL to DOWN, Neighbor Down: Dead timer expired / Interface down or detached`); `%OSPFv3-5-ADJCHG: …` ugyanígy; `%OSPFv3-4-NORTRID: OSPFv3 process 1 could not pick a router-id, please configure manually`; `%OSPF-4-DUP_RTRID_NBR …` | F24, F25, E | az IOS XE 16-os OSPFv3-forma („Process 1, IPv6, …”) eltérhet – ellenőrizendő |
| `debug ip ospf hello` | `OSPF-1 HELLO Gi0/0/0: Send hello to 224.0.0.5 area 0 from …`, `Rcv hello from …`, `Mismatched hello parameters from …`, `Dead R 40 C 20, Hello R 10 C 5 Mask R … C …` (IOS XE-forma; a lecke a régi `OSPF: …` formát mutatja) | F24, E | ellenőrizendő |
| `debug ip ospf adj` | `2 Way Communication to …`, `DR/BDR election`, `Elect BDR/DR …`, `Send/Rcv DBD …`, `NBR Negotiation Done. We are the MASTER/SLAVE`, `Nbr … has larger interface MTU`, `Exchange Done with …`, `Synchronized with …, state FULL`, `Mismatched Authentication type/Key …` | E | ellenőrizendő |
| Válaszüzenetek | `% OSPF: Reload or use "clear ip ospf process" command, for this to take effect`; `% OSPF: Reference bandwidth is changed.` + `Please ensure …`; `Reset ALL OSPF processes? [no]:`; `OSPF: Key 1 already exists`; OSPFv3-ban ugyanez `% OSPFv3:` kezdettel, `Reset ALL OSPFv3 processes? [no]:` | F24 (az első kettő), E | a többi ellenőrizendő |

### EIGRP (v0.11)

Utánzott eszköz ugyanaz (ISR 4331 jellegű router, IOS 15 / IOS XE jellegű EIGRP-kimenetek).

| Forrás | Hol | Mit igazol |
|--------|-----|------------|
| F37 | [Cisco – Troubleshoot EIGRP (118974)](https://www.cisco.com/c/en/us/support/docs/ip/enhanced-interior-gateway-routing-protocol-eigrp/118974-technote-eigrp-00.html) | `show ip eigrp neighbors` oszlopai (H, Address, Interface, Hold (sec), Uptime, SRTT (ms), RTO, Q Cnt, Seq Num) |
| F38 | [learncisco – EIGRP ellenőrzése (ICND2)](https://www.learncisco.net/courses/icnd-2/implementing-an-eigrp-based-solution/verification-of-eigrp-configuration.html) | az IOS 15-ös fejlécek: `EIGRP-IPv4 Neighbors for AS(100)`, `EIGRP-IPv4 Interfaces for AS(100)` és annak oszlopai |
| F39 | [networklessons – EIGRP K values formula](https://networklessons.com/eigrp/eigrp-k-values-formula) | a metrika képlete: 256 × (10^7/BW + késleltetés/10); gigabites interfész = 2816 |
| F40 | [networklessons – EIGRP Neighbor and Topology Table](https://networklessons.com/eigrp/eigrp-neighbor-and-topology-table-explained) | `show ip eigrp topology`: `Codes: P - Passive, A - Active …`, `P hálózat, N successors, FD is …`, `via cím (FD/AD), interfész` |
| F41 | Cisco Community: [topology table contents](https://community.cisco.com/t5/routing/topology-table-contents/m-p/4071766/highlight/true), [EIGRP route selection](https://community.cisco.com/t5/routing/eigrp-route-selection/m-p/5024511/highlight/true) | a részletes bejegyzés: `EIGRP-IPv4 Topology Entry for AS(x)/ID(y) for hálózat`, `State is Passive, Query origin flag is 1, N Successor(s), FD is …`, `Descriptor Blocks:`, `cím (interfész), from cím, Send flag is 0x0`, `Composite metric is (FD/AD), Route is Internal`, `Vector metric:` (Minimum bandwidth, Total delay, Reliability 255/255, Load 1/255, Minimum MTU, Hop count, Originating router) |
| F42 | [CCNA3-tananyag (tükör) – EIGRP for IPv6](https://cisco.tu-sofia.bg/wp-content/uploads/courses/CCNA3/course/module7/7.4.2.3/7.4.2.3.html), [szomszédok](https://cisco.tu-sofia.bg/wp-content/uploads/courses/CCNA3/course/module7/7.4.3.1/7.4.3.1.html) | az IPv6-os folyamat gyárilag shutdown állapotban van (kell a `no shutdown`), a router ID kötelező, a szomszédokat link-local címmel azonosítja |
| F43 | [Cisco – EIGRP for IPv6 konfigurációs példa (113267)](https://bxin.cisco.com/c/en/us/support/docs/ip/enhanced-interior-gateway-routing-protocol-eigrp/113267-eigrp-ipv6-00.html) | `ipv6 router eigrp 1` / `eigrp router-id` / `no shutdown`, és az interfészen `ipv6 eigrp 1` |
| F45 | A felhasználó feladatlapja: „Szakmai szerda · 005 · EIGRP – gyakorlófeladat, AS 100” (Packet Tracer 9.0-ban mérve, 2026) | a topológia, a sávszélességek, a metrikaértékek (2 682 112, 2 170 112, 2816) és a feasible successor két esete; a PT-eltérések (clock rate, show ipv6 route eigrp, terminal length 0, all-links) |
| F44 | [CCNA3-tananyag (tükör) – hitelesítés](https://cisco.tu-sofia.bg/wp-content/uploads/courses/CCNA3/course/module8/8.1.5.4/8.1.5.4.html), [Cisco Community – DUAL-5-NBRCHANGE](https://community.cisco.com/t5/routing/error-eigrp-message-ict-dual-5-nbrchange-eigrp-ipv4-1-neighbor/td-p/4772964) | a naplóüzenet alakja: `%DUAL-5-NBRCHANGE: EIGRP-IPv4 1: Neighbor 172.16.3.2 (Serial0/0/0) is up: new adjacency`, `… is down: holding time expired`, `… is down: interface down` |

| Mit | Forma a szimulátorban | Források | Állapot |
|-----|------------------------|----------|---------|
| Metrika | 256 × (10 000 000 / legkisebb sávszélesség[kbit/s] + összes késleltetés[µs] / 10); gigabit BW 1 000 000 / DLY 10, soros BW 1544 / DLY 20 000, loopback BW 8 000 000 / DLY 5000 (2816, 2 170 112, 128 256 …) | F39, F41, a feladatlap (F45) | rendben |
| `show ip eigrp neighbors` | `EIGRP-IPv4 Neighbors for AS(100)`, `H   Address … Hold Uptime   SRTT   RTO  Q  Seq` + a `(sec)` / `(ms)` / `Cnt Num` második fejsor | F37, F38 | rendben (SRTT, RTO, Q, Seq állandó értékek) |
| `show ipv6 eigrp neighbors` | ugyanez, de a cím helyén `Link-local address:` és alatta a FE80::x cím | F42, E | ellenőrizendő (a behúzás) |
| `show ip eigrp interfaces` | `EIGRP-IPv4 Interfaces for AS(100)`, oszlopok: Interface, Peers, Xmit Queue, PeerQ, Mean SRTT, Pacing Time, Multicast Flow Timer, Pending Routes; a passzív interfész nem szerepel | F38, E | a PeerQ-oszlop és az oszlopszélességek: ellenőrizendő |
| `show ip eigrp topology` | `EIGRP-IPv4 Topology Table for AS(100)/ID(1.1.1.1)`, `Codes: P - Passive …`, `P hálózat, N successors, FD is …`, alatta `via cím (FD/AD), interfész`, kapcsolt hálózatnál `via Connected, interfész`, összevonásnál `via Summary (m/0), Null0`; csak a successor és a feasible successorok | F40, F41 | rendben |
| `show ip eigrp topology <hálózat> <maszk>` | `EIGRP-IPv4 Topology Entry for AS(x)/ID(y) for hálózat`, `State is Passive, Query origin flag is 1, N Successor(s), FD is …`, `Descriptor Blocks:`, blokkonként `Composite metric is (FD/AD), Route is Internal` és a `Vector metric:` hét sora | F41 | rendben (a Reliability, Load és MTU állandó) |
| `show ip protocols` (EIGRP) | `Routing Protocol is "eigrp 100"`, `EIGRP-IPv4 Protocol for AS(100)`, `Metric weight K1=1, K2=0, K3=1, K4=0, K5=0`, `Router-ID:`, `Topology : 0 (base)`, `Distance: internal 90 external 170`, `Automatic Summarization: enabled/disabled`, `Routing for Networks:`, `Passive Interface(s):`, `Routing Information Sources:` | F38, E | ellenőrizendő (a sorok sorrendje) |
| `show ip route` EIGRP-sorai | `D   192.168.2.0/24 [90/2170112] via 10.0.12.2, 00:02:19, Serial0/1/0`; összevonásnál `D   172.16.0.0/16 is a summary, 00:00:29, Null0`; IPv6-ban `D   2001:DB8:ACAD:2::/64 [90/2170112]` + `via FE80::2, Serial0/1/0` | F41, E | rendben |
| Naplóüzenetek | `%DUAL-5-NBRCHANGE: EIGRP-IPv4 100: Neighbor 10.0.12.2 (Serial0/1/0) is up: new adjacency`; `… is down: holding time expired` / `interface down` / `manually cleared`; IPv6-ban `EIGRP-IPv6 100:` | F44 | rendben (az IOS-ok egy részében `EIGRP-IPv4:(id) 100:` alak van) |
| `show interfaces` (router, v0.11) | `IF is up, line protocol is up`, `Hardware is …`, `Internet address is …`, `MTU 1500 bytes, BW 1544 Kbit/sec, DLY 20000 usec,`, `reliability 255/255, txload 1/255, rxload 1/255`, `Encapsulation HDLC/ARPA`, sorok a számlálókkal | F41 (BW/DLY), E | a számlálók nullák – a kimenet végén `[Szimulátor]` megjegyzés jelzi |
| EIGRP for IPv6 | `ipv6 router eigrp AS` (gyárilag `shutdown`), `eigrp router-id`, `no shutdown`, interfészen `ipv6 eigrp AS`; nincs network parancs | F42, F43 | rendben (IOS 15.2-től / CML-ben a folyamat már alapból fut – lásd az egyszerűsítéseket) |

### BGP (v0.12)

Utánzott eszköz ugyanaz (ISR 4331 jellegű router, IOS XE 16 jellegű BGP-kimenetek).

| Forrás | Hol | Mit igazol |
|--------|-----|------------|
| F46 | [Cisco Community – Understanding „show ip bgp summary” output](https://community.cisco.com/t5/routing/understanding-quot-show-ip-bgp-summary-quot-output/m-p/2071683), [O'Reilly – Cisco BGP-4 Command Reference, show ip bgp summary](https://www.oreilly.com/library/view/cisco-bgp-4-command/158705017X/158705017X_ch14lev1sec114.html) | `BGP router identifier …, local AS number …`, `BGP table version is …, main routing table version …`, a memóriasorok (`network entries using`, `path entries using`, `path/bestpath attribute entries`, `AS-PATH entries`, `route-map cache`, `filter-list cache`, `BGP using … total bytes`), a szomszédtábla oszlopai (`Neighbor V AS MsgRcvd MsgSent TblVer InQ OutQ Up/Down State/PfxRcd`) |
| F47 | [Cisco IOS IP Routing: BGP Command Reference – show ip bgp](https://www3-realm.cisco.com/en/US/docs/ios-xml/ios/iproute_bgp/command/bgp-s1.html) | a `show ip bgp` fejléce (`Status codes:` … `RPKI validation codes:`), oszlopai (`Network Next Hop Metric LocPrf Weight Path`), a `show ip bgp <hálózat>` bejegyzés (`Paths: (n available, best #k, table default)`, `Origin IGP, metric 0, localpref 100, valid, external, best`) |
| F48 | Cisco Community: [NOTIFICATION 2/2](https://community.cisco.com/t5/ratings/ratingdetailpage/message-uid/1612404/rating-system/forum_topic_metoo), [BGP-3-NOTIFICATION 2/8](https://community.cisco.com/t5/routing/bgp-3-notification-received-from-neighbor-lt-neighbor-ip-gt-2-8/m-p/3764299/highlight/true); [RIPE 42 – Peer Establishment](https://ripe42.ripe.net/presentations/ripe42-eof-bgp/tsld102.html) | `%BGP-3-NOTIFICATION: sent to neighbor 10.1.0.1 passive 2/2 (peer in wrong AS) 2 bytes FC05` (az adat a kapott AS hexában), `received from neighbor … active 2/2 …`, `%BGP_SESSION-5-ADJCHANGE: … topology base removed from session  BGP Notification sent`, `debug`: `went from OpenSent to Idle` |
| E | emlékezet | `%BGP-5-ADJCHANGE: neighbor X Up` / `Down Interface flap`, `Admin. shutdown`, `User reset`; `show ip bgp neighbors` sorai; `% Specify remote-as or peer-group commands first`; `BGP is already running; AS is …`; a `debug ip bgp updates` sorai (`rcvd UPDATE w/ attr`, `DENIED due to: AS-PATH contains our own AS;`) |

| Mit | Forma a szimulátorban | Források | Állapot |
|-----|------------------------|----------|---------|
| `show ip bgp summary` | lásd F46; élő szomszédnál a kapott hálózatok száma jobbra igazítva, egyébként `Idle`, `Active`, `Idle (Admin)`; `never`, ha még soha nem volt fent | F46 | a memóriasorok számai számoltak (nem a valódi bájtszámok) |
| `show ip bgp` | ` *>  192.168.1.0      0.0.0.0                  0         32768 i`; a további utak sorában a Network üres; osztályos maszknál a hálózat maszk nélkül, egyébként `/hossz`-szal; üres táblánál nincs kimenet | F47 | rendben |
| `show ip bgp <hálózat>` | `BGP routing table entry for …, version …`, `Paths: (…)`, `Advertised to update-groups:`, `Refresh Epoch 1`, AS_PATH, `next hop from cím (router ID)`, `Origin IGP, …`, `rx pathid: 0, tx pathid: 0x0` | F47, E | ellenőrizendő (az utak sorrendje: itt a legjobb az első) |
| `show ip bgp neighbors` | rövidített: állapot, időzítők, üzenetstatisztika, Prefixes Current, Connections established, Last reset, Local/Foreign host + `[Szimulátor]` megjegyzés | E | ellenőrizendő |
| Naplóüzenetek | `%BGP-5-ADJCHANGE: neighbor 10.0.12.2 Up` / `Down <ok>`, `%BGP_SESSION-5-ADJCHANGE: neighbor … IPv4 Unicast topology base removed from session  <ok>`, `%BGP-3-NOTIFICATION: sent to / received from neighbor …` | F48, E | rendben |
| `show ip route` BGP-sorai | `B     192.168.2.0/24 [20/0] via 10.0.12.2, 00:01:23` (kimenő interfész nélkül), a kódmagyarázatban `B - BGP` | E | rendben |
| running-config | `router bgp 65001`, ` bgp router-id …`, ` bgp log-neighbor-changes`, ` network … [mask …]`, ` neighbor … remote-as …` (a RIP után) | E | ellenőrizendő (a sorrend) |

### MikroTik router és BGP (v0.12)

Utánzott eszköz: **RB5009UG+S+ jellegű router** (ether1–ether8, sfp-sfpplus1), RouterOS 7.24 jellegű kimenetek, üres
(no-defaults) konfigurációból.

| # | Forrás | Mire jó |
|---|--------|---------|
| F49 | [MikroTik 7.24 – BGP peering sessions](https://manual.mikrotik.com/docs/7.24/user-guides/routing-and-networking-protocols/unicast/bgp/peering-sessions) | `/routing/bgp/instance add name=… as=…`, `/routing/bgp/connection add name=… remote.address=… instance=… local.role=ebgp`; a `/routing/bgp/session print` alakja (`Flags: E - established`, `name=… instance=…`, `remote.address=… .as=… .id=… .capabilities=… .afi=… .messages=… .bytes=… .eor=""`, `local.…`, `output.procid=…`, `input.procid=… ebgp`, `hold-time=3m keepalive-time=1m uptime=4s70ms`, `last-started=…`, `prefix-count=…`) |
| F50 | [MikroTik 7.24 CLI – /routing/bgp/connection](https://manual.mikrotik.com/docs/7.24/cli-reference/routing/bgp/connection), [/routing/bgp/instance](https://manual.mikrotik.com/docs/7.24/cli-reference/routing/bgp/instance) | kötelező: name, instance, local.role (értékei); `remote.as` elhagyható (az OPEN-ből tanulja); `as` felülírja a példányét; `output.network` = címlista neve; az instance-ban `as`, `router-id` |
| F51 | [MikroTik – BGP (output.network)](https://help.mikrotik.com/docs/x/4QDYBg), [oneuptime – MikroTik BGP v7](https://oneuptime.com/blog/post/2026-03-20-mikrotik-bgp-ipv4/view) | a hálózat csak akkor megy ki, ha egyező útvonal van a routing táblában; `/ip firewall address-list add list=… address=…` + `output.network=…` |
| F52 | [MikroTik 7.24 – routing decision](https://manual.mikrotik.com/docs/7.24/user-guides/routing-and-networking-protocols/routing-decision), [IP Routing](https://help.mikrotik.com/docs/spaces/ROS/pages/328084/IP+Routing) | `/ip route print`: `Flags: D - DYNAMIC; A - ACTIVE; c - CONNECT, …` (csoportonként `;`, azon belül `,`), `Columns: DST-ADDRESS, GATEWAY, ROUTING-TABLE, DISTANCE`, a sorok `DAc`, `As` jelzői; `/routing route print detail` mezői (`afi=`, `contribution=`, `immediate-gw=…%ether1`, `bgp.… .as-path="…" .origin=igp`) |
| F53 | MikroTik fórum: [advertisements print](https://forum.mikrotik.com/t/routeros-7-8-how-to-see-how-many-routes-are-received-by-a-bgp-peer/166218), [inaktív BGP-utak a táblában](https://forum.mikrotik.com/t/advert-represenation-possible-bug/110959) | `/routing bgp advertisements print`: `0 peer=… dst=… afi=ip` / `nexthop=… origin=0 as-path=sequence …`; a nem aktív BGP-utak is látszanak (`Db`) |
| F54 | A Routerrántotta saját tananyaga: „ACL és tűzfal” 1–4. lecke és a MikroTik-tűzfal leckéi (weboldal, teszt/v0.41/tananyag/acl-1-alapok … acl-4-tuzfal, mikrotik-4-tuzfal, mikrotik-tuzfal-1-acl, mikrotik-tuzfal-2-halado) – mintakimenetek | show access-lists, show ip interface (access list sorai), %SEC-6-IPACCESSLOG…, show policy-map type inspect zone-pair sessions, /ip firewall filter print stats, /ip firewall address-list print, /log print |

| Mit | Forma a szimulátorban | Források | Állapot |
|-----|------------------------|----------|---------|
| `/routing bgp session print` | F49 szerint; az élő kapcsolatnál `E`; a próbálkozó (még nem élő) kapcsolat is látszik, rövid sorokkal | F49 | a nem élő kapcsolat megjelenése és a bájtszámok ellenőrizendők |
| `/routing bgp connection print` | `name="toR2" instance=bgp1` / `remote.address=… .as=…` / `local.role=ebgp` / `output.network=…` (csoportonként új sor) | F49, F50 | ellenőrizendő (a sortörések) |
| `/ip firewall address-list` | `Columns: LIST, ADDRESS, CREATION-TIME`; a cím a hálózat címével tárolódik (192.168.30.0/16 → 192.168.0.0/16) | F51, E | a normalizálás ellenőrizendő |
| `/ip route print` | F52; a dinamikus soroknak nincs sorszáma; tartalék BGP-út `D b` | F52, F53 | rendben |
| export | `/routing bgp instance`, `/ip address`, `/ip firewall address-list`, `/routing bgp connection`, `/system identity` sorrendben | E | ellenőrizendő (a szekciók sorrendje) |

## MikroTik – RouterOS 7 jellegű parancssor (v0.10)

Utánzott eszköz: **CRS326-24G-2S+ jellegű switch** (ether1–ether24, sfp-sfpplus1–2), RouterOS 7, gyári (defconf)
állapotból: minden port a `bridge`-ben, a bridge-en `192.168.88.1/24`. A gyártó neve csak szövegként szerepel;
a gyári bejelentkezési „logó” (ASCII-rajz) szándékosan NINCS a szimulátorban.

### Források

| # | Forrás | Mire jó |
|---|--------|---------|
| F27 | [MikroTik RouterOS dokumentáció – Configuration Management (Safe Mode)](https://help.mikrotik.com/docs/spaces/ROS/pages/328155/Configuration+Management), [7.24-es változat](https://manual.mikrotik.com/docs/7.24/getting-started/configuration-management/) | Ctrl+X / F4, `[Safe Mode taken]`, a prompt `<SAFE>` végződése, visszavonás a TCP időtúllépése (kb. 9 perc) után, 100 művelet korlát |
| F28 | [MikroTik RouterOS dokumentáció – Console](https://help.mikrotik.com/docs/display/ROS/Console) | promptok (`[admin@MikroTik] > `), a parancs- ÉS paraméternevek rövidítése, Tab (egy / kétszer), F1 súgó, `/` és `..`, a sorszámok print nélkül is működnek, `set [ find default-name=ether5 ]` |
| F29 | [MikroTik fórum – Bridge VLANS hEX S v7.2rc4: /interface bridge vlan print](https://forum.mikrotik.com/t/bridge-vlans-hex-s-v7-2rc4-interface-bridge-vlan-print/156544) | a v7-es print felépítése: `Flags:` és `Columns:` sor, `#` oszlop, jelzőbetűk, `;;;` megjegyzés; bridge vlan és bridge port oszlopai; CURRENT-… csak a működő portok |
| F30 | [MikroTik fórum – a bridge dinamikusan untagged tag lesz](https://forum.mikrotik.com/t/bridge1-dynamically-being-added-as-an-untagged-port/133893) | dinamikus (D) VLAN-sor: a PVID szerinti untagged tagság; admit-only-vlan-tagged esetén nincs; a bridge maga az 1-es VLAN tagja |
| F31 | [MikroTik fórum – a MAC-tábla megtekintése (v7.19)](https://forum.mikrotik.com/t/how-can-you-view-the-mac-address-table-of-a-hw-offloaded-bridge-for-example-on-rb760igs-with-v7-19-6/266024) | /interface bridge host print: `Flags: D - DYNAMIC; L - LOCAL`, oszlopok MAC-ADDRESS, VID, ON-INTERFACE, BRIDGE |
| F32 | [MikroTik fórum – Using RouterOS to VLAN your network](https://forum.mikrotik.com/t/using-routeros-to-vlan-your-network/126489?page=12) | RouterOS 7-ben a bridge-port ingress-filtering alapból be van kapcsolva |
| F33 | [mikrotikdocs.fyi – VLAN trunk és access portok](https://mikrotikdocs.fyi/bridging-and-switching/vlan-trunk-access-configuration/) | frame-types alapértéke admit-all; a vlan-filtering bekapcsolása az utolsó lépés; a kezelő VLAN-ban a bridge tagged tag legyen |
| F34 | MikroTik fórum: [bad command name … (line 1 column 1)](https://forum.mikrotik.com/t/bad-command-name-dude-line-1-column-1/100423), [expected end of command (line 1 column 49)](https://forum.mikrotik.com/t/expected-end-of-command/46290), [input does not match any value of interface](https://forum.mikrotik.com/t/basic-bridge-commands-failing/56461) | a hibaüzenetek alakja |
| F35 | MikroTik fórum (találati címek): [device already added as bridge port](https://forum.mikrotik.com/t/loop-for-in-interface-bridge-port/183662), [already have interface with such name](https://forum.mikrotik.com/t/when-import-script-dies-if-interface-name-is-the-same/33468) | a `failure: …` üzenetek szövege |
| F36 | [MikroTik fórum – váratlan „numbers:” kérdés](https://forum.mikrotik.com/t/unexpected-cli-prompt-when-modifying-settings-on-bridge-port/268435) | ha a `set` után nincs elem megnevezve, a switch `numbers: ` kérdéssel kéri |

### Parancsok és üzenetek

| Mit | Forma a szimulátorban | Források | Állapot |
|-----|------------------------|----------|---------|
| Prompt | `[admin@SW1] > `; menüben `[admin@SW1] /interface/bridge> `; Safe Mode-ban `…<SAFE> ` | F27, F28 | rendben |
| Menüváltás, útvonal | csak útvonal → abba a menübe lép; `/…` a főmenüből indul, a menü nem változik; `..`, `/`; perjeles alak (`/interface/bridge/port/print`) | F28, E | rendben |
| Rövidítés | menü-, parancs- és paraméternév egyértelmű előtaggal (`/int br vl add br=bridge vl=10`) | F28 | rendben (a „részszó-illesztés” – nem előtag – nincs meg) |
| Tab | egyértelmű → teljes szó + szóköz (paraméternévnél `=`), több lehetőségnél a közös részig | F28 | rendben (a második Tab listája még nincs meg) |
| Súgó | `?` és F1; saját, magyar leírás „név -- leírás” sorokban | F28 (F1), E (?) | a `?` billentyű: ellenőrizendő; a szöveg szándékosan saját |
| Elem megnevezése | sorszám (print szerint, print nélkül is), név, `[find kulcs=érték]`, `[find where …]` | F28, E | a bridge-port megnevezése az interfész nevével (`set ether2 …`): ellenőrizendő |
| `set` elem nélkül | `numbers: ` kérdés | F36, E | rendben |
| `add` kötelező paraméter nélkül | `interface: ` (a hiányzó paraméter neve) kérdés | E | ellenőrizendő |
| Ismeretlen menü/parancs | `bad command name X (line 1 column N)` | F34, E | az oszlopszám számolása: ellenőrizendő |
| Kétértelmű rövidítés | `ambiguous command name X (line 1 column N)` | E | ellenőrizendő |
| Ismeretlen paraméter, fölösleges szó | `expected end of command (line 1 column N)` | F34, E | rendben |
| Rossz érték | `input does not match any value of NÉV` | F34, E | rendben |
| Számtartomány, formátum | `value of pvid out of range (1..4094)`, `invalid value for argument address` | E | ellenőrizendő |
| Nem létező elem | `no such item` | E | ellenőrizendő |
| Dinamikus elem módosítása | `failure: can not modify dynamic entry` | E | ellenőrizendő |
| Már bridge-port / foglalt név | `failure: device already added as bridge port`, `failure: already have interface with such name` | F35 | ellenőrizendő (egy forrás) |
| `/interface bridge vlan print` | `Flags: D - DYNAMIC`, `Columns: BRIDGE, VLAN-IDS, CURRENT-TAGGED, CURRENT-UNTAGGED`; a listák soronként egy elemmel; a CURRENT-oszlopokban csak a működő portok | F29, F30 | a soronkénti lista: ellenőrizendő |
| `/interface bridge port print` | `Flags: I - INACTIVE; H - HW-OFFLOAD` (csak a ténylegesen előforduló jelzők), `Columns: INTERFACE, BRIDGE, HW, PVID, PRIORITY, PATH-COST, INTERNAL-PATH-COST, HORIZON`, `;;; defconf` | F29, E | az oszlopszélességek: ellenőrizendő |
| Dinamikus untagged tagság | a PVID szerinti VLAN-ban minden port (és a bridge) untagged tag, kivéve admit-only-vlan-tagged esetén | F30, F29 | rendben |
| `/interface bridge host print` | `Flags: D - DYNAMIC; L - LOCAL`, `Columns: MAC-ADDRESS, VID, ON-INTERFACE, BRIDGE` | F31 | ellenőrizendő (egy forrás; a helyi sorok listája egyszerűsítve) |
| `/interface bridge print` | részletes (név=érték) forma, `name="bridge"`, `vlan-filtering=…`, szűréssel `pvid`, `frame-types`, `ingress-filtering` is | E | ellenőrizendő |
| `/interface print`, `/interface vlan print`, `/ip address print` | Flags/Columns-táblázat (R, S, X, I jelzők) | F29 (forma), E | az oszlopok: ellenőrizendő |
| Alapértékek | frame-types=admit-all, ingress-filtering=yes (v7), pvid=1 | F33, F32 | az ingress-filtering: ellenőrizendő |
| `export` | `# ÉÉÉÉ-HH-NN óó:pp:mm by RouterOS 7.24`, `# software id = …`, `# model = …`, `# serial number = …`; szakaszonként (`/interface bridge` …), csak a gyáritól eltérő értékek, betűrendben; letiltott port: `set [ find default-name=etherN ] disabled=yes` | F28 (find default-name), E | a fejléc és a sorrend: ellenőrizendő; a software id és a sorozatszám kitalált |
| `/system identity print` | `  name: SW1` | E | ellenőrizendő |
| `/ping` | `SEQ HOST SIZE TTL TIME STATUS` fejléc, soronként egy válasz / `timeout`, a végén `sent= received= packet-loss=` (+ rtt) | E | ellenőrizendő; a valódi ping Ctrl+C-ig fut, itt count (alapból 4) után megáll |
| Safe Mode | Ctrl+X: `[Safe Mode taken]`; újra Ctrl+X: `[Safe Mode released]`, a változtatások maradnak | F27, F28 | a `[Safe Mode released]` szövege: ellenőrizendő |
| Megszakadás Safe Mode-ban | a Safe Mode óta tett változtatások visszavonása | F27, F28 | rendben; az idő a szimulátorban 10 s (valódi: kb. 9 perc) |
| SSH a PC-ről | `ssh: connect to host X port 22: Connection timed out` | E | ellenőrizendő (asztali OpenSSH-forma) |

### Szándékos egyszerűsítések (MikroTik)

- Csak a VLAN-feladatokhoz szükséges menük vannak meg: /interface, /interface bridge (port, vlan, host), /interface vlan,
  /ip address, /system identity, valamint a főmenüben export és ping. Nincs: /interface ethernet menü, /log, /tool,
  Winbox-szerű ablak, STP-beállítások, `print where`, `:` szkriptek, Ctrl+D, `/quit`.
- A hálózati kezelés (SSH) nem valódi TCP-kapcsolat: a szimulátor folyamatosan nézi, eléri-e a kezelő PC a switch
  címét a VLAN-szabályok szerint (mindkét irányban); 2 s elérhetetlenség után a kapcsolat megszakad.
- A Safe Mode a szimulátorban csak a megszakadáskor von vissza; a 100 műveletes korlát és a többi felhasználóval
  való „átvétel” (hijack) nincs meg.
- A bridge-port INACTIVE jelzője csak a link hiányát (vagy a hiányzó bridge-et) mutatja.
- A VLAN-táblában a tagged/untagged listába bármely interfész beírható (a valódi eszköz ellenőrzi, hogy bridge-port-e).

### Többrétegű (L3) switch (v0.13)

Utánzott eszköz: **Catalyst 3560-24 jellegű L3 switch** (IOS 15.0 jellegű kimenetek, mint a 2960-nál) és a **CRS326**,
routolva. Ennél a szakasznál a formákat az eddigi forrásokból és emlékezetből (E) állítottuk össze, külön új
forrás még nincs felvéve – ezért **minden sor „ellenőrizendő”**, érdemes valódi 3560-nal / CRS-szel összevetni.

| Parancs / üzenet | A szimulátor kimenete | Forrás | Állapot |
|------------------|-----------------------|--------|---------|
| `show ip route` `ip routing` nélkül | `Default gateway is not set` + üres sor + `Host  Gateway  Last Use  Total Uses  Interface` + `ICMP redirect cache is empty` | E | ellenőrizendő (a „Default gateway” az `ip default-gateway`-től függ) |
| `show ip interface brief` | az SVI-k (Vlan1, Vlan10 …) a fizikai portok ELŐTT; SVI: `manual`, `up`/`up`, `down`/`down`, `administratively down`/`down` | E | ellenőrizendő (a sorrend) |
| `show interfaces <port> switchport` | `Name: Fa0/1`, `Switchport: Enabled`, `Administrative Mode`, `Operational Mode`, `…Trunking Encapsulation`, `Negotiation of Trunking`, `Access Mode VLAN: 10 (neve)`, `Trunking Native Mode VLAN`, `Trunking VLANs Enabled: ALL`; routolt porton csak `Name` + `Switchport: Disabled` | E | ellenőrizendő (a rövidített kimenet: a valódiban több sor van) |
| `show interfaces status` routolt porton | `Vlan` oszlopban `routed` | E | rendben (jól ismert), az oszlopszélesség ellenőrizendő |
| `switchport mode trunk` encapsulation nélkül (3560) | `Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.` | E | ellenőrizendő (a pontos szöveg) |
| Az SVI állapota (autostate) | up/up, ha a VLAN létezik, van benne működő (up) port, és az SVI nincs leállítva; egyébként down/down | E | rendben |
| `shutdown` / `no shutdown` SVI-n | `%LINK-5-CHANGED: … administratively down` + `%LINEPROTO-5-UPDOWN: Line protocol on Interface VlanN, changed state to down`; visszakapcsoláskor `%LINK-3-UPDOWN …up` | E | ellenőrizendő |
| `no switchport` (routolt port) | nincs kimenet; `show running-config`: ` no switchport` az interfész alatt | E | rendben |
| `/ip route print` (RouterOS) | `Flags: X - DISABLED, D - DYNAMIC; A - ACTIVE; c - CONNECT, s - STATIC`, `Columns: DST-ADDRESS, GATEWAY, ROUTING-TABLE, DISTANCE`; statikus sor `As`, dinamikus `DAc`; a statikusak 0-tól számozva, a dinamikusak szám nélkül | F49–F53, E | a flag-sorrend és az oszlopok ellenőrizendő |
| `/ip route add` (RouterOS) | `dst-address`, `gateway` (IP-cím vagy interfész), `comment`, `disabled`; hibás érték: `invalid value for argument …` | F49–F53, E | ellenőrizendő (a hibaüzenetek) |
| `/export` (RouterOS) | új `/ip route` szakasz (`add disabled=yes dst-address=… gateway=…`), az `/ip address` után | E | ellenőrizendő (a szekciósorrend) |

### Szándékos egyszerűsítések (v0.13-tól, L3 switch)

- A Cisco L3 switch **nem** modellez minden 3560-as funkciót: nincs SDM-sablon (`sdm prefer`), nincs `ip routing` nélküli
  `ip default-gateway` és `show ip route` default gateway sor, nincs HSRP, nincs ACL (az SVI-n sem), nincs `ip helper-address`.
- A `show interfaces <port> switchport` rövidített: csak a tanításhoz fontos sorok vannak benne. A `show interfaces <port>`
  (teljes) és a `show interfaces` még nincs meg.
- Az SVI MAC-címe a switch MAC-címe (a valódiban a switch bázis-MAC-je is ugyanez, VLAN-onként azonos).
- A routolt port a szimulátorban nem tanul MAC-t, és nem vesz részt a VLAN-ban; az STP-t az STP-s feladatokban (v0.14-től) modellezzük, az L3 portokat ezek nem érintik.
- Az `ip routing` nélküli switch az SVI-ről érkező, nem a saját címére szóló csomagot eldobja (a valódi switch is, a forgalom
  továbbítása hiányában); a saját SVI-címeit (ping) kiszolgálja.
- A MikroTik switchen (CRS) a routolás alapból be van kapcsolva, és hardveres gyorsítás nélkül a routermag viszi az
  útvonalat (a valóságban a CRS326 routolása nagyrészt a processzoron fut: ez a szimulátor és a valóság egyezik).
- A MikroTik `/ip route` csak egy `main` routing táblát ismer (nincs `routing-table=`, `distance=`, `check-gateway=`, ECMP,
  `scope`/`target-scope` módosítás).
- A MikroTik-switchen az IP-címet a bridge-portként használt etherN-re is fel lehet venni (a RouterOS elfogadja), de a cím
  nem működik, amíg a port a bridge tagja; a routolt portnál a portot előbb ki kell venni a bridge-ből.

### Feszítőfa (STP, RSTP, MSTP) – v0.14

Utánzott működés: **PVST+** (802.1D, VLAN-onként), **Rapid PVST+** / **RSTP** (802.1w), **MST** / **MSTP** (802.1s); Cisco IOS 15.0
jellegű kimenetek és RouterOS 7 jellegű bridge-beállítások. Ennél a szakasznál a formákat a szabványból (802.1D/w/s),
a Cisco- és MikroTik-tananyagok általános ismeretéből és emlékezetből (E) állítottuk össze, a vendor-dokumentációból
szöveget **nem** másoltunk (csak a parancsok és kimenetek alakját követjük). Új forrás még nincs felvéve a
forrástáblába – ezért **minden sor „ellenőrizendő”**, érdemes valódi switchekkel összevetni, majd a forrásokat felvenni.

| Parancs / üzenet | A szimulátor kimenete | Forrás | Állapot |
|------------------|-----------------------|--------|---------|
| `show spanning-tree [vlan N]` | `VLANnnnn` + `Spanning tree enabled protocol ieee \| rstp \| mstp`, `Root ID` (Priority, Address, `This bridge is the root` vagy Cost / Port, Hello / Max Age / Forward Delay), `Bridge ID`, `Aging Time`, majd `Interface Role Sts Cost Prio.Nbr Type` (Root / Desg / Altn / Back, FWD / LRN / LIS / BLK, `P2p`, `P2p Edge`, `Shr`) | E | ellenőrizendő (a szóközök, a „sys-id-ext” szöveg) |
| `show spanning-tree summary` | `Switch is in … mode`, `Root bridge for: …`, az állapot-számlálók (EtherChannel misconfig guard, Extended system ID, Portfast Default, PortFast BPDU Guard Default, Portfast BPDU Filter Default, Loopguard Default, UplinkFast / BackboneFast), példányonkénti összesítő tábla | E | ellenőrizendő (a sorok sorrendje) |
| `show spanning-tree root` | `Vlan  Root ID  Root Cost  Hello Time  Max Age  Fwd Dly  Root Port` | E | ellenőrizendő |
| `show spanning-tree interface X` / `blockedports` / `inconsistentports` | a port szerepe/állapota példányonként; a blokkolt portok VLAN-onként; `Root Inconsistent` / `Loop Inconsistent` lista | E | ellenőrizendő |
| `show spanning-tree mst [N]` / `mst configuration [digest]` | `##### MST0 vlans mapped: …`, Bridge/Root, `Interface Role Sts Cost Prio.Nbr Type`; konfiguráció: `Name`, `Revision`, `Instances configured`, a példány–VLAN tábla; az alapértelmezett régió digestje `AC36177F50283CD4B83821D8AB26DE62` | E | a digest számítása (HMAC-MD5, a 8192 bájtos VLAN–példány táblán) jól ismert; a kimenet alakja ellenőrizendő |
| `show errdisable recovery` | `ErrDisable Reason  Timer Status` tábla (bpduguard), `Timer interval: N seconds` | E | ellenőrizendő |
| Naplóüzenetek | `%SPANTREE-2-BLOCK_BPDUGUARD`, `%PM-4-ERR_DISABLE`, `%PM-4-ERR_RECOVER`, `%SPANTREE-2-ROOTGUARD_BLOCK` / `_UNBLOCK`, `%SPANTREE-2-LOOPGUARD_BLOCK` / `_UNBLOCK` | E | ellenőrizendő (a pontos szöveg) |
| `show interfaces status` | `err-disabled` állapot (BPDU Guard miatt letiltott portnál) | E | rendben (jól ismert) |
| `/interface bridge print` (RouterOS) | `protocol-mode` (`none`, `stp`, `rstp`, `mstp`), `priority` (hexa, pl. `0x8000`), `region-name`, `region-revision` | E | ellenőrizendő |
| `/interface bridge monitor bridge once` | `state`, `current-mac-address`, `root-bridge`, `root-bridge-id` (`0x8000.AA:BB:…`), `root-path-cost`, `root-port`, `port-count`, `designated-port-count`, `fast-forward` | E | ellenőrizendő (a mezők köre és sorrendje) |
| `/interface bridge port monitor X once` | `status`, `port-number`, `role` (`root-port`, `designated-port`, `alternate-port`, `backup-port`, `disabled-port`), `edge-port`, `edge-port-discovery`, `point-to-point-port`, `external-fdb`, `sending-rstp`, `learning`, `forwarding` | E | ellenőrizendő |
| `/interface bridge port set … edge=yes bpdu-guard=yes path-cost=…` | `edge` (`yes` / `no` / `auto`), `bpdu-guard`, `path-cost`, `internal-path-cost`, `point-to-point`, `priority` (hexa, 16-os lépés) | E | ellenőrizendő |
| `/interface bridge msti add\|print` | `bridge`, `identifier` (1–31), `vlan-mapping`, `priority` (hexa, 4096-os lépés), `comment` | E | ellenőrizendő |

### Szándékos egyszerűsítések (v0.14-től, feszítőfa)

- A feszítőfa csak azokban a feladatokban fut, amelyek kérik (`stp: true`); a régebbi feladatokban a portok továbbra is
  blokkolás nélkül működnek. A feladat betöltésekor a szimulált óra 60 másodpercet előreugrik, így a tanuló már az
  összeállt (konvergált) hálózatot látja.
- A szimulált óra 1 másodperces rácson halad: a hello (2 s), a forward delay (15 s) és a max age (20 s) értéke a szokásos,
  de nincs „message age” növekedés a BPDU-ban, és az időzítők egész másodpercre kerekítettek.
- Topológiaváltozáskor (TC) a switch a **teljes** MAC-táblát törli (a valódi eszköz csak az érintett portokét, rapid módban
  a TC-t kapó port kivételével).
- Rapid módban a proposal / agreement kézfogás működik (az élport azonnal továbbít), a nem élport pedig a szinkronizálás
  alatt blokkol: PortFast nélküli hozzáférési porton az átállás után kb. fél percig nem megy a forgalom (a kézfogásra a PC nem válaszol).
- A **PVST+ és az MST/RSTP** csak az 1. VLAN-on működik együtt (a valódi PVST+ szimulációs szabályokat egyszerűsítettük);
  az STP-keretek áthaladása (BPDU-átengedés) nincs szimulálva.
- Az **MST**-ben egy példányban egyetlen gyökérvektor van (nincs külön CIST- és IST-gyökér); a régióhatáron a példányok
  a közös fa (CIST) szerepét tükrözik; `show spanning-tree mst` a határportot `Bound(RSTP)` jelzéssel írja.
- A **költségek**: a Cisco az MST-ben a „hosszú” módszert használja (Gigabit: 20000, Fast: 200000; a PVST+/Rapid PVST+ rövid módszert:
  4 és 19), a MikroTik gyári költsége portonként 10. Vegyes hálózatban ezt a feladat magyarázata kiemeli; a szimulátor a
  RouterOS 7 sebességfüggő költségeit (`path-cost=auto`) nem ismeri.
- A MikroTik switchen **egy** bridge futtat STP-t (több bridge esetén az első számít). A `monitor` kimenete a bridge alap (CIST)
  fáját mutatja; a példányonkénti (MSTI) portállapotot a RouterOS `monitor`-ja nem külön mezőkben adja meg ellenőrizendő módon.
- Nincs UDLD, UplinkFast, BackboneFast, `spanning-tree etherchannel guard misconfig`, BPDU Filter globális módja (`bpdufilter default`
  csak az élportokra), `show spanning-tree detail`, `debug spanning-tree`, EtherChannel.
- A **Loop Guard** beállítása és a védelem logikája (a BPDU kimaradásakor loop-inconsistent) megvan, de egyirányú kábelhibát
  a szimulátor nem tud előidézni (a link mindig kétirányú), ezért a feladatokban csak a beállítást ellenőrizzük.
- A **BPDU Filter** a porton a BPDU-küldést és -fogadást is leállítja (az `enable` forma); a globális `portfast bpdufilter default`
  csak a PortFast portokra hat.
- A **szórási vihar** elleni védelem: ha ugyanaz a keret háromnál többször halad át egy switchen, a szimulátor eldobja,
  és „Hurok” üzenetet ír (STP nélküli hurokban a szimulátor így nem fagy le).

### ACL, Zone-Based Firewall és MikroTik tűzfal – v0.16

Utánzott működés: Cisco IOS XE 16 jellegű ACL-ek (standard / kiterjesztett, számozott / nevesített, `ip access-group`,
`access-class`), Zone-Based Policy Firewall (zone, class-map / policy-map type inspect, zone-pair, self zóna, állapottábla) és
RouterOS 7 jellegű tűzfal (`/ip firewall filter` láncok, jump / return, connection-state, címlisták, interfészlisták,
`/ip firewall connection`, `/ip service`, `/log`). A gépeken új próba: `telnet <cím> <port>` (Windows-kliens jellegű kimenet)
és `nslookup <név> <szerver>`. Ennél a szakasznál is a parancsok és kimenetek általános ismeretéből, a weboldal saját
ACL- és tűzfal-leckéinek (teszt/v0.41: acl-1 … acl-4, mikrotik-4-tuzfal, mikrotik-tuzfal-1/2) mintakimeneteiből és
emlékezetből (E) dolgoztunk; gyártói dokumentáció szövegét nem másoltuk. **Minden sor „ellenőrizendő”**.

| Parancs / üzenet | A szimulátor kimenete | Forrás | Állapot |
|------------------|-----------------------|--------|---------|
| `show access-lists [NÉV]`, `show ip access-lists` | `Standard IP access list N` / `Extended IP access list NÉV`, sorok: `    10 deny   192.168.20.0, wildcard bits 0.0.0.255 (4 matches)`; a standard listában a host-sorok elöl, a kulcsszavas portok (`www`, `domain`) | F54, E | ellenőrizendő (a „match” / „matches” alak, a host-sorok sorrendje) |
| `show running-config` – ACL | `ip access-list standard\|extended NÉV` + ` permit …` sorok sorszám nélkül, `access-list N …` sorok; interfészen ` ip access-group X in\|out`; `line vty 0 4` alatt ` access-class X in` | E | ellenőrizendő (az IOS XE 16 újabb kiadásai a nevesített lista sorszámait is kiírhatják) |
| ACL-hibaüzenetek | `% Duplicate sequence number`, `% Access rule can't be configured at higher sequence num as it is part of the existing rule at sequence num N`, `% A named standard IP access list with this name already exists`, `% Invalid access list name.` | E | ellenőrizendő |
| ACL-napló | `%SEC-6-IPACCESSLOGP: list X denied tcp A(p) -> B(p), 1 packet`, ICMP-nél `%SEC-6-IPACCESSLOGDP … (8/0), 1 packet`, egyébként `IPACCESSLOGNP` | F54, E | ellenőrizendő |
| ACL-tiltás a hálózaton | a router ICMP 3/13 (administratively prohibited) üzenetet küld (500 ms-onként legfeljebb egyet); a Windows-ping `Reply from X: Destination net unreachable.` | E | **ellenőrizendő** (a Windows a 13-as kódot hogyan írja ki) |
| `show ip interface [X]` | rövidített: `Internet address is …`, `Outgoing access list is …`, `Inbound  access list is …` és néhány további sor | F54, E | ellenőrizendő (a sorok köre rövidített) |
| `show zone security`, `show zone-pair security` | `zone self` + `Description: System defined zone`, `zone X` + `Member Interfaces:`; `Zone-pair name X` / `Source-Zone A  Destination-Zone B` / `service-policy PM` | E | ellenőrizendő |
| `show policy-map type inspect zone-pair [NÉV] [sessions]` | `policy exists on zp X`, `Zone-pair: X`, `Service-policy inspect : PM`, `Class-map: CM (match-any)`, `Match: protocol tcp`, `Inspect`, `Established Sessions`, `Session … (A:p)=>(B:p) tcp SIS_OPEN`, `Created …, Last heard …`, `Bytes sent (initiator:responder) [x:y]`, `Class-map: class-default (match-any)`, `Drop`, `N packets, M bytes` | F54, E | ellenőrizendő (a számlálók osztályonként, nem feltételenként) |
| ZBF-hibaüzenetek, napló | `% Zone X not found`, `% inspect class-map X not configured`, `% Policy-map X not configured`, `% inspect action is not supported for class-default`; `%FW-6-DROP_PKT: Dropping tcp session A:p B:p on zone-pair ZP class CD with ip ident 0` | E | **ellenőrizendő** (a pontos szövegek) |
| `/ip firewall filter print` (RouterOS) | `Flags: X - disabled, I - invalid; D - dynamic`, soronként `;;; megjegyzés` és `chain=… action=… …` | F49–F53 (MikroTik), lecke, E | ellenőrizendő (a tulajdonságok sorrendje) |
| `/ip firewall filter print stats [where …]` | `#  CHAIN  ACTION  BYTES  PACKETS`, ezres tagolású számokkal | lecke, E | ellenőrizendő (a bájtszám becsült) |
| `/ip firewall connection print` | `Flags: S - SEEN-REPLY; A - ASSURED; C - CONFIRMED`, `Columns: PROTOCOL, SRC-ADDRESS, DST-ADDRESS, TCP-STATE, TIMEOUT, ORIG-PACKETS, REPL-PACKETS` | E | ellenőrizendő (a valódi eszköz több oszlopot és jelzőt mutat) |
| `/ip service print`, `/log print` | `NAME, PORT, ADDRESS, VRF`; a napló: `hh:mm:ss firewall,info ELŐTAG lánc: in:… out:…, connection-state:new proto ICMP (type 8, code 0), A->B, len 60` | lecke, E | ellenőrizendő |
| `telnet <cím> <port>` (PC) | `Connecting To X...`, sikertelen: `Could not open connection to the host, on port P: Connect failed` | E | ellenőrizendő; a sikeres kapcsolatnál a valódi kliens képernyője helyett szimulátor-megjegyzés |
| `nslookup <név> <szerver>` (PC) | `Server:  UnKnown`, `Address:  …`, `Name: …`, `Address: …`; időtúllépésnél `DNS request timed out.` / `    timeout was 2 seconds.` / `*** Request to UnKnown timed-out`; ismeretlen névnél `*** UnKnown can't find X: Non-existent domain` | E | ellenőrizendő (a fordított névfeloldás kérése kimarad) |

### EtherChannel és bonding – v0.17

Utánzott működés: Cisco IOS 15 jellegű EtherChannel (`channel-group`, Port-channel, LACP, PAgP, statikus), valamint RouterOS 7 jellegű
`/interface bonding` (802.3ad, balance-xor, active-backup). A parancsok és kimenetek általános ismeretből és emlékezetből (E) készültek,
a weboldal saját leckéinek mintakimeneteit követik; gyártói dokumentáció szövegét nem másoltuk. **Minden sor „ellenőrizendő”**.

| Parancs / üzenet | A szimulátor kimenete | Forrás | Állapot |
|------------------|-----------------------|--------|---------|
| `show etherchannel summary` | a jelzések magyarázata (`D - down`, `P - bundled in port-channel`, `I - stand-alone`, `s - suspended`, `H - Hot-standby`, `R - Layer3`, `S - Layer2`, `U - in use` …), `Number of channel-groups in use`, `Number of aggregators`, soronként `1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)` | E | ellenőrizendő (az oszlopok szélessége) |
| `show etherchannel port-channel`, `protocol`, `load-balance`, `detail` | rövidített alakok: a Port-channel adatai, a protokoll neve, `EtherChannel Load-Balancing Configuration:` + `src-mac`, a tagok részletei | E | ellenőrizendő (a részletes kimenet rövidített) |
| `show lacp neighbor`, `show lacp internal`, `show pagp neighbor`, `show pagp internal` | rövidített: a saját és a partner azonosítója, a portállapotok (`SA`, `SP`…), PAgP: `Learn Method`, `Partner Name` | E | **ellenőrizendő** (a mezők köre és a jelzők) |
| `channel-group` hibaüzenetek | `Command rejected (Channel protocol mismatch for interface Fa0/21 in group 2): the interface can not be added to the channel group`; `% Interface is not a physical port; it can not be added to a channel-group.` | E | **ellenőrizendő** (a pontos szöveg) |
| EtherChannel-naplóüzenetek | `%EC-5-BUNDLE: Interface Gi0/1 joined port-channel Po1`, `%EC-5-UNBUNDLE: …`, `%LINK-3-UPDOWN: Interface Port-channel1, changed state to up`, `%SPANTREE-2-CHNL_MISCFG: Detected loop due to etherchannel misconfiguration of Po2 Fa0/21 Fa0/22`, `%PM-4-ERR_DISABLE: channel-misconfig (STP) error detected on Po2, putting Po2 in err-disable state` | E | ellenőrizendő |
| `/interface bonding print`, `monitor` | `Flags: R - RUNNING`, soronként `name=… mtu=1500 mac-address=… slaves=… mode=… transmit-hash-policy=…` (+ `lacp-rate`, `lacp-mode` 802.3ad módban); a monitor: `mode`, `active-ports`, `inactive-ports`, `lacp-system-id`, `partner-system-id` | E | ellenőrizendő (a monitor mezői rövidítettek) |

### Szándékos egyszerűsítések (v0.17-től, EtherChannel)

- A tárgyalás néhány másodperc alatt „zajlik le” (a kötegbe lépés 3 s, a kiesés és a statikus kötegelés azonnali); a LACPDU-k és PAgP-csomagok nem látszanak a hálózaton.
- A kötegben a keret útját egyszerűsített hash adja (Cisco: `src-mac` gyári, `dst-mac`, `src-dst-mac`, `src-ip`, `dst-ip`, `src-dst-ip`; MikroTik: `layer-2`, `layer-2-and-3`, `layer-3-and-4`);
  a viselkedés (egy folyam = egy tag, a kiesett tag forgalma átterelődik) a valóshoz hasonló, a pontos tagválasztás nem.
- A feszítőfa-védelem (hibás statikus köteg → err-disabled) csak aktív feszítőfa mellett működik, mint a valós switchen; a tagokat a `shutdown` / `no shutdown` állítja vissza.
- Egy kötegnek legfeljebb 8 tagja van; a Port-channel sebessége a működő tagok összege; a speed és a duplex parancs még nincs meg (az eltérést a portmód és a VLAN-beállítás jelzi).
- A PAgP csak Cisco–Cisco között működik; Cisco és MikroTik között csak LACP vagy statikus köteg áll össze. MikroTiken a `balance-rr` és a `broadcast` is statikusnak számít, az `active-backup`, `balance-tlb`, `balance-alb` nem kér partnerbeállítást.

### Szándékos egyszerűsítések (v0.16-tól, csomagszűrés)

- A szállítási réteg modellje: TCP-nél csak a kapcsolódás és a bontás (SYN, SYN-ACK, ACK, FIN, RST), adat nincs; UDP-nél a
  DNS-kérdés és -válasz. A gépek telnetje 3 és 6 másodpercnél megismétli a SYN-t, 10 másodperc után feladja; a létrejött kapcsolatot
  60 másodperc múlva bontja (hogy az állapottáblában látni lehessen). A szerverek szolgáltatásait a feladat adja meg.
- ACL: csak IPv4; nincs objektumcsoport, időalapú ACL, `log-input` külön formája (a `log`-gal azonos), `dynamic` / `reflexive`
  lista; a protokollszámok és a port-kulcsszavak a gyakoriakra korlátozottak. A számlálók csomagonként nőnek.
- ZBF: a `match protocol` a jól ismert célportot nézi, nem az alkalmazás tartalmát; nincs parameter-map, időkorlát-hangolás,
  alkalmazásszintű vizsgálat (FTP-adatcsatorna, SIP), `match protocol` alá-osztályok, IPv6. Az állapottábla időkorlátai: TCP 1 óra
  (nyitás 30 s), UDP és ICMP 30 / 10 s.
- MikroTik: nincs NAT (srcnat / dstnat, masquerade – a `connection-nat-state` feltétel elfogadott, de mindig „nincs NAT”), raw tábla,
  mangle, FastTrack, IPv6-tűzfal, layer7, időzített címlista-bejegyzés, `address-list` akció, psd. A kapcsolatkövetés RouterOS-szerű
  időkorlátokkal fut (TCP established 1 nap, UDP 10 s / 3 perc, ICMP 10 s); az „untracked” állapot nem fordul elő.
- A kapcsolatkövetés közös motor (src/mag/tuzfal.js); a Cisco csak a ZBF `inspect` által engedett kapcsolatokat jegyzi fel.

## Többterületű OSPF (v0.30)

A parancsnevek és a kimenetek formája emlékezetből készült, gyártói dokumentáció szövege nélkül. **Mind ellenőrizendő** valódi eszközön:

- IOS: `show ip ospf database` (Summary, ASB, Type-7, Type-5 szakaszok, IPv6 változat), `show ip ospf virtual-links`, `show ip ospf neighbor` OSPF_VL sorok, `O IA` / `O E2` / `O*N2` jelölés.
- RouterOS 7: `/routing ospf area|area range|interface-template|neighbor|lsa print` kimenete és mezőnevei; NSSA `no-summaries=yes` esetén küldött alapútvonal; `lo` interfész teljes maszkkal hirdetve.
- Egyszerűsítés: a virtual link LSA-cseréje közvetlen átadás (nem valódi csomag); külső útvonal csak E2 / N2.

## Szándékos egyszerűsítések (v0.12-től, BGP)

- Csak IPv4 unicast, egy BGP-folyamat routerenként. Nincs valódi TCP-kapcsolat: a BGP-üzenetek (OPEN, KEEPALIVE,
  UPDATE, NOTIFICATION) egy-egy „bgp” protokollú IP-csomagként mennek (eBGP-n TTL 1, így a szomszédnak közvetlenül
  kapcsoltnak kell lennie – multihop nincs).
- A sikertelen kapcsolódást a router 5 másodpercenként (az első kettőt 1 másodperc után) újrapróbálja; a változásokat
  1 másodpercen belül hirdeti (a valódi eszközön eBGP-n kb. 30 másodperces MRAI, 60 másodperces scanner van).
- Közvetlen eBGP-szomszédnál az interfész leesésekor a kapcsolat azonnal bomlik (fast external fallover); a Hold-idő
  180, a KEEPALIVE 60 másodperc, nem egyeztethető.
- A legjobb út: (Cisco) a saját hálózat (weight 32768) → rövidebb AS_PATH → ORIGIN → MED (azonos szomszéd-AS-nél) →
  eBGP az iBGP előtt → (Cisco) a régebbi eBGP-út → kisebb router ID → kisebb szomszédcím. Nincs LOCAL_PREF- és
  weight-állítás, route-map, prefix-list, community, aggregálás, redistribute, maximum-paths (multipath).
- Az IOS eBGP-n a szomszédnak is visszaküldi a tőle tanult legjobb utat (a szomszéd az AS_PATH miatt eldobja – ez
  látszik a `debug ip bgp updates` kimenetében); a RouterOS-változat ezt nem küldi vissza.
- A RouterOS-ben a hálózatok csak a kapcsolatok `output.network` címlistájából hirdethetők (nincs `/routing filter`,
  template, `output.redistribute`). A MikroTik-router nem ír a konzolra naplóüzenetet (a valódi is csak a /log-ba).

## Szándékos egyszerűsítések (v0.11-től, EIGRP)

- Egy routeren címcsaládonként egy EIGRP-folyamat lehet (`router eigrp AS`, `ipv6 router eigrp AS`); másik AS-számnál
  a szimulátor szól. Nincs „named mode” (`router eigrp NÉV` + `address-family`).
- **Az automatikus összevonás (auto-summary) gyárilag BE van kapcsolva.** A valódi IOS 15 / IOS XE verziókban ez már
  alapból ki van kapcsolva, a Packet Tracerben (és a régebbi IOS-ekben) viszont be – a feladat (a felhasználó
  EIGRP-feladatlapja, PT 9.0-ban mérve) erre a viselkedésre épül, ezért itt a PT-t követjük. A magyarázat kiírja az eltérést.
- Az IPv6-os folyamat leállított (shutdown) állapotban jön létre: kell rá a `no shutdown`. Ez a klasszikus viselkedés
  (F42, F43); IOS 15.2-től és a Cisco CML-ben a folyamat már alapból fut.
- A megbízható szállítás (RTP) egyszerűsített: az Update, Query és Reply után nyugta (Ack) megy, de nincs újraküldés,
  SRTT- és RTO-mérés (a show kimenetekben állandó értékek), és nincs „retry limit exceeded”.
- A Query-t fogadó router a saját táblájából válaszol, és nem megy maga is Active állapotba (egy háromszög alakú
  hálózatban ez nem szükséges); nincs „stuck in active” (SIA), a szimulátor 60 másodperc után elérhetetlennek veszi
  a hálózatot, ha nem jön minden Reply.
- Nincs variance (egyenlőtlen terhelésmegosztás), offset-list, `metric weights`, EIGRP-stub, kézi összegzés
  (`ip summary-address eigrp`), hitelesítés és redistribute. A K-értékek rögzítettek: K1 = K3 = 1.
- A Hello 5, a Hold 15 másodperc minden interfészen (a valódi eszköz a lassú, többpontos vonalakon 60/180-at használ).
- Az auto-summary által keletkező saját összevont útvonal a Null0-ra megy, és az oda kerülő csomagokat a router
  eldobja (a valódi eszköz is így tesz; ettől lesz „fekete lyuk” a nem összefüggő címzésnél).

## Szándékos egyszerűsítések (v0.9-től, OSPF)

- Egy routeren címcsaládonként egy OSPF-folyamat lehet (`router ospf 1` és `ipv6 router ospf 1`); másik számnál a
  szimulátor szól. Több terület beállítható, de területek közötti összegzés (ABR, 3-as LSA) nincs.
- A Hello pontosan 10 másodpercenként megy (a valódi eszköz kis eltérést ad hozzá); a DR/BDR-választás a Wait-idő
  (= Dead-idő, 40 s) után vagy egy DR-t/BDR-t valló szomszéd Hellójára (BackupSeen) történik, ahogy a szabvány leírja.
- Az adatbázis-csere egyszerűsített: egy DBD a kezdéshez, egy a fejlécekkel; újraküldés 5 másodpercenként. MTU-eltérésnél
  a szomszédság nem bomlik le magától (a valódi eszköz egy idő után „Too many DBD retransmissions” miatt újrakezdi).
- Az LSA-k nem öregszenek (nincs 30 perces frissítés és 60 perces lejárat); a kor a keletkezés óta eltelt idő.
- Az SPF egy változás után 50 ms-mal fut (a valódi eszközön 5 s-os kezdő késleltetés van, „SPF throttling”).
- Egyenlő költségű utaknál a router csomagonként váltogat (lásd a RIP-nél).
- OSPFv3-ban nincs IPsec-hitelesítés, és a címcsaládos forma (`router ospfv3`, `address-family`) sincs meg.
- A loopback OSPFv2-ben /32-es, OSPFv3-ban /128-as stub; a soros vonal alapból pont-pont.

## Szándékos egyszerűsítések (v0.8-tól, router és RIP)

- A RIP periodikus frissítése pontosan 30 másodpercenként megy (a valódi eszköz kis véletlen eltérést ad hozzá).
- Változáskor (triggered update) 1 másodperc múlva csak a változott bejegyzések mennek ki; a már nem hirdetett
  útvonalakat a router egyszer 16-os metrikával kihirdeti (poisoning). Poison reverse nincs (a Cisco alapból sem).
- Ha egy interfész leesik, az onnan tanult útvonalak azonnal törlődnek (holddown nélkül); holddown akkor van, ha a
  szomszéd 16-os metrikát küld, vagy lejár az útvonal (invalid).
- Egyenlő költségű utaknál a router csomagonként váltogat (a valódi eszköz CEF-fel általában célcímenként osztja el).
- A `default-information originate` (RIP) feltétel nélkül hirdeti a 0.0.0.0/0-t.
- IPv4-ben az ismeretlen MAC-ű következő ugrás felé a router ARP-ot küld, és a csomagot eldobja (mint a valódi);
  IPv6-ban a szomszédfelderítés idejére legfeljebb 3 csomagot sorba tesz.
- A soros vonal 64 kbit/s-os késleltetése irányonként 10 ms (a ping/tracert ideje ebből jön); a gigabites link 0 ms.
- A router traceroute-ja ICMP echóval dolgozik (a valódi UDP-vel), a kimenet formája ugyanaz.
- Nincs `clock rate`-függés (a soros vonal órajel nélkül is működik), nincs CDP, nincs a 4331 GigabitEthernet0 menedzsmentportja.

## Szándékos egyszerűsítések (v0.3-tól, VTP)

- A VTP-hirdetés a szimulátorban egyetlen üzenet (a valódiban summary / subset / request), és a beállításváltozás vagy
  a trunk feljötte után azonnal megy (kérés + válasz); 5 percenként is mindenki hirdet.
- Minden VLAN-módosítás (létrehozás, átnevezés, törlés) külön +1 revízió – a valódi eszköz a vlan-almódból kilépéskor
  ment, így ott kisebb lehet a szám.
- Egyenlő revíziónál nincs átvétel (a valódi eszközön is így van), és nincs külön hibaüzenet.
- VTP 3-as verzió, pruning, `vtp interface`, `vtp file` még nincs.

## Szándékos egyszerűsítések (v0.2-től)

- Feszítőfa (STP) a v0.2-ben még nincs; a v0.14-től az `stp: true` feladatokban van (lásd fent). Az STP nélküli feladatokban a port a link feljötte után azonnal továbbít (a valódi eszközön portfast nélkül kb. 30 s).
- DTP egyszerűsítve: dynamic auto + trunk/desirable → trunk; auto + auto → access. A trunkon minden VLAN átmegy
  (1–4094), a natív VLAN mindig 1 (a `switchport trunk …` parancsok még nincsenek meg).
- VTP-terjesztés nincs (gyári állapotban, üres tartománynévvel a valódi eszközök sem terjesztenek).
- A ping ideje `time<1ms` (v0.8-tól: soros vonalon a vonal késleltetése, pl. `time=20ms`): az animáció miatti késleltetés nem számít bele.
- Access portra érkező címkés keretet a switch eldob.
- Az üzemmód (access/trunk) váltásakor a link nem „pattan” le és fel.

## Szándékos egyszerűsítések (v0.1)

- A `vlan` parancs a szimulátorban azonnal létrehozza a VLAN-t (a valódi eszköz az almódból kilépéskor menti).
- A kiterjesztett VLAN-hibát rögtön a `vlan` parancsnál írja ki.
- `no shutdown` kábel nélkül nem ír üzenetet.
- A valódi running-configban (15.0) a `ip http secure-server` miatt tanúsítványsorok is lehetnek – ezeket kihagytuk.

## v0.18-tól, iBGP és LOCAL_PREF (E: emlékezet – minden sor ellenőrizendő)

- IOS: `show route-map` formája, a LocPrf oszlop eBGP-útnál, a `neighbor … update-source / next-hop-self / route-map` helye a running-configban.
- RouterOS: `local.address`, `nexthop-choice`, `input.filter`, `/routing filter rule` és a `.local-pref` kiírása; a `lo` interfész sora a `/interface print`-ben.
- Egyszerűsítés: a route-map / szűrőlánc csak LOCAL_PREF-et állít, nincs match és kimenő irány, a változás soft clear nélkül is azonnal hat.

## v0.19, BGP-szűrés (internetes források, valódi eszközön NEM ellenőrizve)

- https://manual.mikrotik.com/docs/user-guides/routing-and-networking-protocols/route-selection-and-filtering – feltételek, AS_PATH-regex, bgp-path-prepend, bgp-med / bgp-out-med, a lánc végén eldobás.
- https://manual.mikrotik.com/docs/user-guides/routing-and-networking-protocols/moving-from-rosv6-to-rosv7/ – input.filter, output.filter-chain, output.network.
- https://www.cisco.com/c/en/us/td/docs/ios/iproute_bgp/command/reference/irg_book/irg_bgp5.html – show ip as-path-access-list.
- https://community.cisco.com/t5/routing/verify-match-of-a-prefix-list/td-p/2218455 és https://www.pinglabz.com/bgp-route-filtering-prefix-lists/ – show ip prefix-list.
- https://www.oreilly.com/library/view/cisco-ios-access/1565923855/ch06s05.html – show route-map felépítése.
- https://blog.ipspace.net/2009/03/as-path-prepending-technical-details/ – AS_PATH prepend működése.

Még ellenőrizendő: a `show route-map` prefix-listás és as-path feltételsorának pontos szövege (csak részben igazolt), a `.med` kiírása a
`/routing route print detail`-ben, és a `/routing bgp connection print` tördelése output.filter-chain mellett. A v0.18-as lista többi pontja is nyitott
(a LocPrf oszlop eBGP-útnál üres – ezt közösségi forrás megerősíti).

## v0.20, NAT / PAT (emlékezet alapján, valódi eszközön NEM ellenőrizve)

Minden sor ellenőrizendő: a `show ip nat translations` és `show ip nat statistics` oszlopai és mezői, a `debug ip nat` sorformája,
a „Dynamic mapping in use” és „already mapped” hibaüzenetek szövege, a statikus port-sor `extendable` végződése, a RouterOS
`/ip firewall nat print` és `connection print detail` tördelése, a src-nat címtartományon belüli címválasztás.

## v0.21, VLAN trunk és router-on-a-stick (emlékezet alapján, valódi eszközön NEM ellenőrizve)

A feladatok neveihez és címeihez a Routerrántotta saját VLAN-leckéi adták a példát (vlan-1-alapok, vlan-2-trunk,
vlan-3-router-on-a-stick, mikrotik-intervlan-1), a szövegüket nem másoltuk.

Ellenőrizendő: az al-interfész hibaüzenetei (`ip address` becsomagolás nélkül, kétszer használt VLAN-szám), a
`%CDP-4-NATIVE_VLAN_MISMATCH` sor pontos alakja, a „Bad VLAN list” és a `nonegotiate`-hibaüzenet, valamint a
`show interfaces <port> switchport` sorai a 2960-on.

## v0.22, FHRP: HSRP, VRRP, GLBP (emlékezet alapján, valódi eszközön NEM ellenőrizve)

Minden sor ellenőrizendő: a `show standby`, `show standby brief`, `show vrrp`, `show vrrp brief`, `show glbp`, `show glbp brief`, `show track` kimeneteinek
oszlopai és sorai (különösen a GLBP forwarder-sorai és a „learnt” / „default” jelölés), a VRRPv3 almód parancsai (`vrrp N address-family ipv4|ipv6`,
`address … primary`, `exit-vrrp`) és a `fhrp version vrrp v3` hatása a régi `vrrp` parancsokra, a HSRP IPv6 virtuális MAC-je (0005.73a0.0xxx),
a MikroTik `/interface vrrp print` (jelzők, oszlopok), `monitor` kimenete, a `v3-protocol` és a `version` alapértéke (3), valamint a
`/ipv6 address` és `/ipv6 route` listák tördelése.

A protokoll-adatok (hello-, hold-, advertisement-idők, a virtuális MAC-ek, a csoportcímek) a szabványokból és a gyártói tananyagokból ismertek:
RFC 5798 (VRRPv3), RFC 3768 (VRRPv2), RFC 2281 (HSRP, tájékoztató jellegű); a GLBP dokumentált, de nem szabványos protokoll.
A feladatok szövege saját megfogalmazás.

## v0.23, Ethernet, MAC-tábla, DTP (emlékezet alapján, valódi eszközön NEM ellenőrizve)

Minden sor ellenőrizendő: a `show mac address-table` (Type oszlop, `Total Mac Addresses` sor), `show mac address-table count` és `aging-time` kimenete,
a `show dtp` és `show dtp interface` sorai (TOS/TAS/TNS/TOT/TAT/TNT jelölések, a számlálók), a `show interfaces <port>` duplex/sebesség sora és a CRC / late collision számlálók,
a `show interfaces status` „a-full / a-100” jelölése, a `%CDP-4-DUPLEX_MISMATCH` üzenet pontos alakja, a `speed 1000` elutasításának üzenete Fast Ethernet porton,
valamint a RouterOS `/interface bridge host print` oszlopai és a `ageing-time` megengedett tartománya.

Az IEEE 802.3 automatikus egyeztetés (clause 28) és a párhuzamos felismerés egyszerűsítve van modellezve: a rögzített oldalú link automatikus párja half duplexre áll.
A feladatok szövege saját megfogalmazás.

## v0.24, Hálózati réteg: ARP, ICMP, ping, TTL, traceroute (emlékezet alapján, valódi eszközön NEM ellenőrizve)

Minden sor ellenőrizendő: a `show ip arp` (Protocol / Address / Age (min) / Hardware Addr / Type / Interface, a statikus sor „-” kora), a `show interfaces` „ARP type: ARPA, ARP Timeout 04:00:00” sora,
az `arp timeout`, `ip proxy-arp`, `clear arp-cache` és az `arp <ip> <mac> arpa` parancsok, a `debug arp` és `debug ip icmp` sorai (IP ARP: rcvd/sent …, ICMP: time exceeded …),
a Cisco `ping … repeat … size … ttl …` fejsora és a `&` (TTL lejárt) jel, a Cisco `traceroute` kimenete;
a Windows `arp -a / -s / -d`, `ping -i -l` és `tracert` kimenete (a „TTL expired in transit” sor);
a RouterOS `/ip arp print` (D, C, I jelzők, oszlopok), az `arp=` (enabled, disabled, proxy-arp, reply-only) és az `arp-timeout=` tulajdonság az `/interface ethernet` alatt,
a `/ping … ttl= size=` (SIZE oszlop, „TTL exceeded” állapot) és a `/tool traceroute` oszlopai (ADDRESS, LOSS, SENT, LAST, AVG, BEST, WORST, STD-DEV, STATUS).

Egyszerűsítések: a MikroTik gyári ARP-időkorlát (auto) itt „nem évül el”; a traceroute ugrásonként 3 próbát küld, 5 válasz nélküli ugrás után abbahagyja;
az ARP-bejegyzés öregedése a használatkor derül ki, nem óramű törli; L3 switch (3560) ARP-parancsai még nincsenek.
A feladatok szövege saját megfogalmazás.

## v0.25, Alapbeállítás és SSH (emlékezet alapján, valódi eszközön NEM ellenőrizve)

Minden sor ellenőrizendő: a `show running-config` / `show startup-config` jelszó-, username-, banner- és line-sorai, a `reload` és a `copy running-config startup-config` kérdései,
a `crypto key generate rsa` és `show ip ssh` kimenete, a konzol- és SSH-belépés üzenetei (% Bad secrets, % No password set, Permission denied),
a RouterOS `/user print`, `/file print`, `/system note`, `/system backup save`, `/export file=` és `/system reboot` kimenete és kérdései.

Az `enable secret` hash-e és a 7-es típusú jelszó NEM a valódi algoritmus, csak a formát utánozza. A feladat szövege saját megfogalmazás.

## v0.26, DHCP (emlékezet alapján, valódi eszközön NEM ellenőrizve)

Minden sor ellenőrizendő: a `show ip dhcp binding` / `pool` / `conflict` / `server statistics` kimenete, a `debug ip dhcp server packet` sorai, a DHCP sorai a running-configban,
a `%DHCP-6-ADDRESS_ASSIGN` üzenet, a RouterOS `/ip pool`, `/ip dhcp-server` (network, lease), `/ip dhcp-relay`, `/ip dhcp-client` print és export formája, a `/log` dhcp sorai,
a Windows `ipconfig /renew` hibaüzenete és az `ipconfig /all` DHCP-sorai.

Egyszerűsítések: nincs ping a kiosztás előtt (nincs ütközés-érzékelés), a megújítás teljes DORA, a bérlet nem jár le, a router saját DHCP-kezelése előtt nincs bejövő ACL,
a switchen (L2, L3) nincs DHCP-szerver / relay, DHCP snooping nincs. A feladatok szövege saját megfogalmazás.

## v0.27, statikus routing (emlékezet alapján, valódi eszközön NEM ellenőrizve)

Minden sor ellenőrizendő: `show ip route` tartalék útvonallal, `show track`, `show ip sla statistics`, az `ip sla` és `track` sorai a running-configban,
a RouterOS `/ip route print` jelzői (A, s, +) és DISTANCE oszlopa, `/ip route export`, `/ipv6 route print`, a check-gateway észlelési ideje.

Egyszerűsítések: az ECMP csomagonként oszt el (a valódi eszközök folyamonként), az IP SLA csak icmp-echo. A feladatok szövege saját megfogalmazás.

## v0.28, port security (emlékezet és a saját leckék alapján, valódi eszközön NEM ellenőrizve)

Saját anyag: a `l2-1-port-security` és a `mikrotik-biztonsag-1-l2-vedelmek` lecke. Minden sor ellenőrizendő: `show port-security` (interface, address), `show errdisable recovery`,
`show interfaces status err-disabled`, a %PORT_SECURITY / %PM naplóüzenetek, a port security sorai és sorrendje a running-configban, a „Command rejected” üzenetek,
a RouterOS `/interface bridge filter print` / `print stats` / `export` formája.

Egyszerűsítések: a sticky és kézi címek nem évülnek el, a restrict napló legfeljebb másodpercenként egy, a bridge-szűrő bájtszámlálója keretenként 60-at számol.
A `mac-csere` és `mac-arasztas` a szimulátor saját segédparancsai. A feladatok szövege saját megfogalmazás.

## v0.29, DHCP snooping és DAI (emlékezet alapján, valódi eszközön NEM ellenőrizve – ellenőrizendő)

- IOS show kimenetek (`show ip dhcp snooping [binding]`, `show ip arp inspection …`), a %DHCP_SNOOPING, %SW_DAI és %PM naplóüzenetek formája és sorrendje.
- A router „relay information option exists, but giaddr is zero” debug üzenete.
- RouterOS: az `/ip arp print` H jelzője a DHCP-ből felvett soroknál; reply-only mellett a router csak egyező statikus / DHCP-s párnak felel.

## v0.31, NTP, syslog, SNMP (emlékezet és a saját leckék alapján, valódi eszközön NEM ellenőrizve – ellenőrizendő)

- IOS: `show clock`, `show ntp status`, `show ntp associations`, `show logging`, `show snmp …` kimenetek; a `%SYS-6-LOGGINGHOST_STARTSTOP` üzenet; az időbélyeg alakja szinkron után.
- RouterOS 7: a `/system ntp`, `/system logging`, `/snmp` menük mezőnevei, a print és export alakja, a /log „link up / link down” bejegyzés.
- Az SNMP-válaszok és hibaüzenetek alakja (snmpget / snmpwalk) a net-snmp eszközökét utánozza.
- Az OID-k a szabványos MIB-II számok.

## v0.32 – SPAN, port mirroring, NetFlow, Traffic Flow

- MikroTik tükrözés és RSPAN: manual.mikrotik.com, „Marvell Prestera switch chip features” (a parancsok formája).
- MikroTik Traffic Flow: manual.mikrotik.com, „Traffic Flow” (beállítások, target, verziók).
- Cisco SPAN / RSPAN / NetFlow parancsok és `show` kimenetek: emlékezetből, saját megfogalmazású súgóval.
  **Ellenőrizendő** valódi eszközön: `show monitor`, `show ip cache flow`, `show ip flow export`,
  `show ip flow top-talkers`, `show flow monitor … cache`, a RouterOS `print` kimenetek.
- Egyszerűsítések: az export néhány másodpercenként megy; a MikroTik tükör-célport a saját forgalmát is viszi.

## v0.33, Junos-szerű parancssor (emlékezet alapján, valódi eszközön NEM ellenőrizve – ellenőrizendő)

- Módok és promptok, `commit` / `commit check` / `commit confirmed`, `rollback`, `show | compare` alakja.
- A konfiguráció kapcsos zárójeles és `display set` alakja; a hibaüzenetek szövege.
- `show vlans`, `show ethernet-switching table`, `show interfaces terse` kimenetek.
- Egyszerűsítés: valódi eszközön az első commit root-jelszót kér, itt nem.

## v0.34, Junos-szerű router (emlékezet alapján, valódi eszközön NEM ellenőrizve – ellenőrizendő)

- Beállítás: `set interfaces … vlan-tagging / unit / vlan-id / family inet|inet6`, `routing-options static` és
  `rib inet6.0 static` (next-hop, qualified-next-hop, preference), `protocols ospf|ospf3`, `policy-options`,
  `services rpm` és `services ip-monitoring` (SRX).
- Kimenetek formája: `show route`, `show interfaces terse`, `show ospf|ospf3 neighbor|interface|database`,
  `show arp`, `show services rpm probe-results`, `show services ip-monitoring status`, `ping`, `traceroute`.
- Alapértékek: statikus preferencia 5, OSPF 10 / külső 150, OSPF-prioritás 128, stub területben alapútvonal
  csak `default-metric` megadásakor.
- Ellenőrizendő egyszerűsítések: ECMP valódi eszközön `load-balance` házirendet kíván; `clear ospf neighbor`
  a szimulátorban a teljes folyamatot újraindítja.

## v0.35, Junos-szerű switch: IRB, RSTP, LACP (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- RSTP beállítási ágak, `bpdu-block-on-edge`, `layer2-control bpdu-block disable-timeout`,
  `clear error bpdu interface`: a gyártó nyilvános dokumentációjának (juniper.net, STP témakör) megnevezései alapján,
  saját megfogalmazású súgóval.
- IRB, routolt port, `aggregated-devices`, `802.3ad`, `aggregated-ether-options`: emlékezetből.
- Kimenetek (`show spanning-tree bridge|interface`, `show lacp interfaces`, `show interfaces terse` irb / ae / aenet
  sorai, `show ethernet-switching interface`): emlékezetből.
- Alapértékek: RSTP gyárilag be, költség 1G = 20000, 10G = 2000, prioritás 32768.

## v0.36, Junos-szerű: Juniper: BGP (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.37, Junos-szerű: Juniper: DHCP (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.38, Junos-szerű: Juniper: tűzfalszűrő (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.39, Junos-szerű: Juniper: biztonsági zónák és NAT (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.40, Junos-szerű: Juniper: alapbeállítás/SSH és hálózati réteg (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.41, Junos-szerű: Juniper: VLAN gyakorló és kapcsolás (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.42, Junos-szerű: Juniper: VRRP (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.43, Junos-szerű: Juniper: port security, DHCP snooping, DAI (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.44, Junos-szerű: Juniper: NTP, syslog, SNMP (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.45, Junos-szerű: Juniper: SPAN (analyzer) és NetFlow (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.46, Junos-szerű: Juniper: RIP és RIPng (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.47, Junos-szerű: Juniper: VSTP és MSTP (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.

## v0.48, Junos-szerű: Juniper: menedzsment-VLAN és commit confirmed (valódi eszközön NEM ellenőrizve – ellenőrizendő)

- A parancsok, a kimenetek és az alapértékek emlékezetből készültek; a súgó és a magyarázat saját megfogalmazás.
