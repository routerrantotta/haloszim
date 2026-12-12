/*
 * Haloszim feladat: VLAN összefoglaló (vlan-gyak) – VLAN, trunk (natív VLAN, allowed lista), VTP és
 * router-on-a-stick egy hálózatban. A felépítés leírása: feladatok/vlan-1.js.
 * A nevek és címek a Routerrántotta VLAN-leckéinek példáját követik.
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    "azon": "vlan-gyak",
    "tipus": "VLAN",
    "cim": "VLAN összefoglaló: trunk, VTP, router-on-a-stick",
    "szint": "haladó",
    "valtozok": {
      "VLAN1": {
        "tipus": "szam",
        "alap": 10,
        "min": 2,
        "max": 90
      },
      "VLAN2": {
        "tipus": "szam",
        "alap": 20,
        "min": 2,
        "max": 90,
        "kulonbozik": [
          "VLAN1"
        ]
      },
      "NEV1": {
        "tipus": "lista",
        "alap": "IRODA",
        "lista": [
          "IRODA",
          "RAKTAR",
          "PENZUGY",
          "MARKETING",
          "FEJLESZTES",
          "VEZETOSEG",
          "ERTEKESITES",
          "HR",
          "VENDEG",
          "LABOR",
          "SZERVIZ",
          "GYARTAS",
          "LOGISZTIKA",
          "OKTATAS",
          "UGYFELSZOLGALAT"
        ]
      },
      "NEV2": {
        "tipus": "lista",
        "alap": "RAKTAR",
        "lista": [
          "IRODA",
          "RAKTAR",
          "PENZUGY",
          "MARKETING",
          "FEJLESZTES",
          "VEZETOSEG",
          "ERTEKESITES",
          "HR",
          "VENDEG",
          "LABOR",
          "SZERVIZ",
          "GYARTAS",
          "LOGISZTIKA",
          "OKTATAS",
          "UGYFELSZOLGALAT"
        ],
        "kulonbozik": [
          "NEV1"
        ]
      },
      "H1": {
        "tipus": "szam",
        "alap": 11,
        "min": 2,
        "max": 250
      },
      "H2": {
        "tipus": "szam",
        "alap": 12,
        "min": 2,
        "max": 250
      },
      "H3": {
        "tipus": "szam",
        "alap": 13,
        "min": 2,
        "max": 250,
        "kulonbozik": [
          "H1"
        ]
      },
      "H4": {
        "tipus": "szam",
        "alap": 14,
        "min": 2,
        "max": 250,
        "kulonbozik": [
          "H2"
        ]
      }
    },
    "leiras": [
      "Egy cég két szintjén egy-egy switch (SW1, SW2) és egy router (R1). PC1 és PC3 {VLAN1|aes} ({NEV1}), PC2 és PC4 {VLAN2|aes} ({NEV2}) VLAN-ba kerül.",
      "A VLAN-okat a VTP ossza szét, a switchek közötti trunk natív VLAN-ja 99 legyen, és csak a két használt VLAN mehessen át rajta. A két VLAN között a router teremtsen kapcsolatot."
    ],
    "lepesek": [
      {
        "cel": "SW1 legyen VTP-server a ROUTERRANTOTTA tartományban, és hozd létre rajta a {VLAN1|es} ({NEV1}), a {VLAN2|es} ({NEV2}) és a 99-es (NATIV) VLAN-t.",
        "parancsok": "`vtp mode server`, `vtp domain ROUTERRANTOTTA`, `vlan {VLAN1}`, `name {NEV1}`, `vlan {VLAN2}`, `name {NEV2}`, `vlan 99`, `name NATIV`",
        "tippek": [
          "Előbb a VTP szerepe és tartománya, utána a VLAN-ok.",
          "A VTP-parancsok `vtp`-vel kezdődnek."
        ]
      },
      {
        "cel": "Mindkét switchen a PC-k portjai (Fa0/1, Fa0/2) a megfelelő VLAN access portjai legyenek.",
        "parancsok": "`interface fa0/1`, `switchport mode access`, `switchport access vlan {VLAN1}`, `interface fa0/2`, `switchport mode access`, `switchport access vlan {VLAN2}`",
        "tippek": [
          "Fa0/1 a {VLAN1|es}, Fa0/2 a {VLAN2|es} VLAN."
        ]
      },
      {
        "cel": "A két switch közötti kapcsolat (Gi0/1) legyen trunk, 99-es natív VLAN-nal, és csak a {VLAN1|es} és {VLAN2|es} VLAN mehessen át rajta. A router felé néző port (SW1 Gi0/2) is legyen trunk.",
        "parancsok": "Mindkét switchen: `interface gi0/1`, `switchport mode trunk`, `switchport trunk native vlan 99`, `switchport trunk allowed vlan {VLAN1},{VLAN2}`; SW1-en: `interface gi0/2`, `switchport mode trunk`",
        "tippek": [
          "A trunk beállításai `switchport trunk`-kal kezdődnek.",
          "A natív VLAN mindkét végen ugyanaz legyen."
        ]
      },
      {
        "cel": "SW2 legyen VTP-kliens ugyanabban a tartományban, és kapja meg SW1-től a VLAN-okat.",
        "parancsok": "SW2: `vtp domain ROUTERRANTOTTA`, `vtp mode client`, ellenőrzés: `show vtp status`, `show vlan brief`",
        "tippek": [
          "A VTP-hirdetés csak trunkon megy át."
        ]
      },
      {
        "cel": "R1 portja (G0/0/0) legyen bekapcsolva, és VLAN-onként egy al-interfész adja az átjárót (192.168.VLAN.1).",
        "parancsok": "`interface g0/0/0`, `no shutdown`, `interface g0/0/0.{VLAN1}`, `encapsulation dot1Q {VLAN1}`, `ip address 192.168.{VLAN1}.1 255.255.255.0`, `interface g0/0/0.{VLAN2}`, `encapsulation dot1Q {VLAN2}`, `ip address 192.168.{VLAN2}.1 255.255.255.0`",
        "tippek": [
          "Előbb `encapsulation`, utána `ip address`."
        ]
      },
      {
        "cel": "Mind a négy PC kapja meg a címterv szerinti címet, maszkot és átjárót, majd ellenőrizd a pingeket.",
        "parancsok": "Kattints a PC-kre; PC1-en: `ping 192.168.{VLAN2}.{H4}`. Végül: Ellenőrzés.",
        "tippek": [
          "Haladj sorban: VLAN, trunk, router, átjáró."
        ]
      }
    ],
    "bemutato": [
      {
        "hol": "eszkoz",
        "eszkoz": "SW1",
        "szoveg": "Kattints SW1-re.",
        "miert": "SW1 lesz a VTP-server: itt hozzuk létre a VLAN-okat.",
        "kesz": {
          "tipus": "kivalasztva",
          "eszkoz": "SW1"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "Lépj be a konfigurációs módba: `enable`, `configure terminal`.",
        "miert": "Beállítani itt lehet.",
        "be": [
          "enable",
          "configure terminal"
        ],
        "kesz": {
          "tipus": "mod",
          "eszkoz": "SW1",
          "mod": "konfig"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "VTP: `vtp mode server`, `vtp domain ROUTERRANTOTTA`.",
        "miert": "Azonos tartománynevű switchek átveszik egymás VLAN-listáját a trunkon.",
        "be": [
          "vtp mode server",
          "vtp domain ROUTERRANTOTTA"
        ],
        "kesz": {
          "tipus": "vtp",
          "eszkoz": "SW1",
          "mod": "server",
          "tartomany": "ROUTERRANTOTTA"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "A VLAN-ok, a natív VLAN is: `vlan {VLAN1}`, `name {NEV1}`, `vlan {VLAN2}`, `name {NEV2}`, `vlan 99`, `name NATIV`.",
        "miert": "Csak SW1-en kell: SW2 a VTP-től kapja meg.",
        "be": [
          "vlan {VLAN1}",
          "name {NEV1}",
          "vlan {VLAN2}",
          "name {NEV2}",
          "vlan 99",
          "name NATIV"
        ],
        "kesz": [
          {
            "tipus": "vlan",
            "eszkoz": "SW1",
            "vlan": "{VLAN1}",
            "nev": "{NEV1}"
          },
          {
            "tipus": "vlan",
            "eszkoz": "SW1",
            "vlan": "{VLAN2}",
            "nev": "{NEV2}"
          },
          {
            "tipus": "vlan",
            "eszkoz": "SW1",
            "vlan": 99,
            "nev": "NATIV"
          }
        ]
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "A PC-k portjai: `interface fa0/1`, `switchport mode access`, `switchport access vlan {VLAN1}`, `interface fa0/2`, `switchport mode access`, `switchport access vlan {VLAN2}`.",
        "miert": "Access port: egyetlen VLAN, címke nélkül.",
        "be": [
          "interface fa0/1",
          "switchport mode access",
          "switchport access vlan {VLAN1}",
          "interface fa0/2",
          "switchport mode access",
          "switchport access vlan {VLAN2}"
        ],
        "kesz": [
          {
            "tipus": "access-port",
            "eszkoz": "SW1",
            "port": "FastEthernet0/1",
            "vlan": "{VLAN1}"
          },
          {
            "tipus": "access-port",
            "eszkoz": "SW1",
            "port": "FastEthernet0/2",
            "vlan": "{VLAN2}"
          }
        ]
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "A router felé: `interface gi0/2`, `switchport mode trunk`.",
        "miert": "A router nem egyezkedik (DTP), ezért kézzel kell trunkra állítani.",
        "be": [
          "interface gi0/2",
          "switchport mode trunk"
        ],
        "kesz": {
          "tipus": "trunk",
          "eszkoz": "SW1",
          "port": "GigabitEthernet0/2"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "Trunk SW2 felé: `interface gi0/1`, `switchport mode trunk`, `switchport trunk native vlan 99`, `switchport trunk allowed vlan {VLAN1},{VLAN2}`.",
        "miert": "A natív VLAN keretei címke nélkül mennek; az allowed lista szerint csak a felsorolt VLAN-ok mehetnek át.",
        "be": [
          "interface gi0/1",
          "switchport mode trunk",
          "switchport trunk native vlan 99",
          "switchport trunk allowed vlan {VLAN1},{VLAN2}"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "SW1",
          "szavak": [
            "switchport",
            "trunk",
            "allowed",
            "vlan"
          ]
        }
      },
      {
        "hol": "eszkoz",
        "eszkoz": "SW2",
        "szoveg": "Kattints SW2-re.",
        "miert": "A trunk másik vége következik. Amíg a két vég natív VLAN-ja eltér, a napló figyelmeztet.",
        "kesz": {
          "tipus": "kivalasztva",
          "eszkoz": "SW2"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW2",
        "szoveg": "`enable`, `configure terminal`, `interface gi0/1`, `switchport mode trunk`, `switchport trunk native vlan 99`, `switchport trunk allowed vlan {VLAN1},{VLAN2}`.",
        "miert": "A trunk két végén ugyanannak kell lennie a natív VLAN-nak.",
        "be": [
          "enable",
          "configure terminal",
          "interface gi0/1",
          "switchport mode trunk",
          "switchport trunk native vlan 99",
          "switchport trunk allowed vlan {VLAN1},{VLAN2}"
        ],
        "kesz": {
          "tipus": "trunk",
          "eszkoz": "SW1",
          "port": "GigabitEthernet0/1",
          "nativ": 99,
          "engedett": [
            "{VLAN1}",
            "{VLAN2}"
          ]
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW2",
        "szoveg": "VTP-kliens: `vtp domain ROUTERRANTOTTA`, `vtp mode client`.",
        "miert": "A kliens nem hozhat létre VLAN-t, a servertől kapja meg.",
        "be": [
          "vtp domain ROUTERRANTOTTA",
          "vtp mode client"
        ],
        "kesz": [
          {
            "tipus": "vtp",
            "eszkoz": "SW2",
            "mod": "client",
            "tartomany": "ROUTERRANTOTTA"
          },
          {
            "tipus": "vtp-szinkron",
            "eszkoz": "SW2",
            "forras": "SW1"
          }
        ]
      },
      {
        "hol": "terminal",
        "eszkoz": "SW2",
        "szoveg": "SW2 PC-portjai: `interface fa0/1`, `switchport mode access`, `switchport access vlan {VLAN1}`, `interface fa0/2`, `switchport mode access`, `switchport access vlan {VLAN2}`.",
        "miert": "A VLAN-okat a VTP átadja, a portbeállítást nem: azt switchenként kell megadni.",
        "be": [
          "interface fa0/1",
          "switchport mode access",
          "switchport access vlan {VLAN1}",
          "interface fa0/2",
          "switchport mode access",
          "switchport access vlan {VLAN2}"
        ],
        "kesz": [
          {
            "tipus": "access-port",
            "eszkoz": "SW2",
            "port": "FastEthernet0/1",
            "vlan": "{VLAN1}"
          },
          {
            "tipus": "access-port",
            "eszkoz": "SW2",
            "port": "FastEthernet0/2",
            "vlan": "{VLAN2}"
          }
        ]
      },
      {
        "hol": "eszkoz",
        "eszkoz": "R1",
        "szoveg": "Kattints R1-re.",
        "miert": "Most a router: ő viszi át a forgalmat a két VLAN között.",
        "kesz": {
          "tipus": "kivalasztva",
          "eszkoz": "R1"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "R1",
        "szoveg": "`enable`, `configure terminal`, `interface g0/0/0`, `no shutdown`.",
        "miert": "A fizikai portot be kell kapcsolni.",
        "be": [
          "enable",
          "configure terminal",
          "interface g0/0/0",
          "no shutdown"
        ],
        "kesz": {
          "tipus": "mod",
          "eszkoz": "R1",
          "mod": "konfig-if",
          "port": "GigabitEthernet0/0/0"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "R1",
        "szoveg": "`interface g0/0/0.{VLAN1}`, `encapsulation dot1Q {VLAN1}`, `ip address 192.168.{VLAN1}.1 255.255.255.0`.",
        "miert": "Al-interfész a {VLAN1|es} VLAN átjárójának.",
        "be": [
          "interface g0/0/0.{VLAN1}",
          "encapsulation dot1Q {VLAN1}",
          "ip address 192.168.{VLAN1}.1 255.255.255.0"
        ],
        "kesz": {
          "tipus": "alinterfesz",
          "eszkoz": "R1",
          "port": "GigabitEthernet0/0/0",
          "vlan": "{VLAN1}",
          "ip": "192.168.{VLAN1}.1",
          "maszk": "255.255.255.0"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "R1",
        "szoveg": "`interface g0/0/0.{VLAN2}`, `encapsulation dot1Q {VLAN2}`, `ip address 192.168.{VLAN2}.1 255.255.255.0`.",
        "miert": "Al-interfész a {VLAN2|es} VLAN átjárójának.",
        "be": [
          "interface g0/0/0.{VLAN2}",
          "encapsulation dot1Q {VLAN2}",
          "ip address 192.168.{VLAN2}.1 255.255.255.0"
        ],
        "kesz": {
          "tipus": "alinterfesz",
          "eszkoz": "R1",
          "port": "GigabitEthernet0/0/0",
          "vlan": "{VLAN2}",
          "ip": "192.168.{VLAN2}.1",
          "maszk": "255.255.255.0"
        }
      },
      {
        "hol": "eszkoz",
        "eszkoz": "PC1",
        "szoveg": "Kattints PC1-re.",
        "miert": "Jöhetnek a PC-k. Az IP-cím és a maszk mellé átjáró is kell.",
        "kesz": {
          "tipus": "kivalasztva",
          "eszkoz": "PC1"
        }
      },
      {
        "hol": "pc",
        "eszkoz": "PC1",
        "szoveg": "IP-cím: 192.168.{VLAN1}.{H1}, maszk: 255.255.255.0, átjáró: 192.168.{VLAN1}.1, majd Mentés.",
        "miert": "Az átjáró a router címe a PC saját VLAN-jában.",
        "kesz": {
          "tipus": "pc-ip",
          "eszkoz": "PC1",
          "ip": "192.168.{VLAN1}.{H1}",
          "maszk": "255.255.255.0",
          "atjaro": "192.168.{VLAN1}.1"
        }
      },
      {
        "hol": "panel",
        "szoveg": "A többi PC-t is állítsd be a címterv szerint (IP-cím, maszk, átjáró).",
        "miert": "Ugyanabban a VLAN-ban ugyanaz a hálózat és ugyanaz az átjáró.",
        "kesz": [
          {
            "tipus": "pc-ip",
            "eszkoz": "PC2",
            "ip": "192.168.{VLAN2}.{H2}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN2}.1"
          },
          {
            "tipus": "pc-ip",
            "eszkoz": "PC3",
            "ip": "192.168.{VLAN1}.{H3}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN1}.1"
          },
          {
            "tipus": "pc-ip",
            "eszkoz": "PC4",
            "ip": "192.168.{VLAN2}.{H4}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN2}.1"
          }
        ]
      },
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1-en: `ping 192.168.{VLAN2}.{H4}` (ez PC4: másik switch, másik VLAN).",
        "miert": "A csomag SW1-ről a routerhez megy, onnan vissza, majd a trunkon SW2-re.",
        "be": [
          "ping 192.168.{VLAN2}.{H4}"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "PC1",
          "szavak": [
            "ping"
          ]
        }
      },
      {
        "hol": "ellenorzes",
        "szoveg": "Kész a hálózat! Nyomd meg az Ellenőrzés gombot.",
        "miert": "Az ellenőrzés valódi pingekkel és szórásos próbával vizsgál.",
        "kesz": {
          "tipus": "ellenorzes"
        }
      }
    ],
    "cimterv": [
      {
        "eszkoz": "PC1",
        "ip": "192.168.{VLAN1}.{H1}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN1}.1",
        "vlan": "{VLAN1}",
        "hova": "SW1 Fa0/1"
      },
      {
        "eszkoz": "PC2",
        "ip": "192.168.{VLAN2}.{H2}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN2}.1",
        "vlan": "{VLAN2}",
        "hova": "SW1 Fa0/2"
      },
      {
        "eszkoz": "PC3",
        "ip": "192.168.{VLAN1}.{H3}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN1}.1",
        "vlan": "{VLAN1}",
        "hova": "SW2 Fa0/1"
      },
      {
        "eszkoz": "PC4",
        "ip": "192.168.{VLAN2}.{H4}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN2}.1",
        "vlan": "{VLAN2}",
        "hova": "SW2 Fa0/2"
      }
    ],
    "topologia": {
      "meret": {
        "szel": 800,
        "mag": 400
      },
      "eszkozok": [
        {
          "nev": "R1",
          "tipus": "router",
          "x": 180,
          "y": 40
        },
        {
          "nev": "SW1",
          "tipus": "switch",
          "x": 40,
          "y": 165
        },
        {
          "nev": "SW2",
          "tipus": "switch",
          "x": 448,
          "y": 165
        },
        {
          "nev": "PC1",
          "tipus": "pc",
          "x": 40,
          "y": 300
        },
        {
          "nev": "PC2",
          "tipus": "pc",
          "x": 210,
          "y": 300
        },
        {
          "nev": "PC3",
          "tipus": "pc",
          "x": 448,
          "y": 300
        },
        {
          "nev": "PC4",
          "tipus": "pc",
          "x": 618,
          "y": 300
        }
      ],
      "kabelek": [
        [
          "SW1",
          "FastEthernet0/1",
          "PC1",
          "FastEthernet0"
        ],
        [
          "SW1",
          "FastEthernet0/2",
          "PC2",
          "FastEthernet0"
        ],
        [
          "SW2",
          "FastEthernet0/1",
          "PC3",
          "FastEthernet0"
        ],
        [
          "SW2",
          "FastEthernet0/2",
          "PC4",
          "FastEthernet0"
        ],
        [
          "SW1",
          "GigabitEthernet0/1",
          "SW2",
          "GigabitEthernet0/1"
        ],
        [
          "SW1",
          "GigabitEthernet0/2",
          "R1",
          "GigabitEthernet0/0/0"
        ]
      ]
    },
    "kiindulo": {},
    "celok": [
      {
        "tipus": "vlan",
        "eszkoz": "SW1",
        "vlan": "{VLAN1}",
        "nev": "{NEV1}",
        "szoveg": "SW1: van {VLAN1|es} VLAN, a neve {NEV1}"
      },
      {
        "tipus": "vlan",
        "eszkoz": "SW1",
        "vlan": "{VLAN2}",
        "nev": "{NEV2}",
        "szoveg": "SW1: van {VLAN2|es} VLAN, a neve {NEV2}"
      },
      {
        "tipus": "vlan",
        "eszkoz": "SW1",
        "vlan": 99,
        "nev": "NATIV",
        "szoveg": "SW1: van 99-es VLAN, a neve NATIV"
      },
      {
        "tipus": "vlan",
        "eszkoz": "SW2",
        "vlan": "{VLAN1}",
        "nev": "{NEV1}",
        "szoveg": "SW2: van {VLAN1|es} VLAN, a neve {NEV1}"
      },
      {
        "tipus": "vlan",
        "eszkoz": "SW2",
        "vlan": "{VLAN2}",
        "nev": "{NEV2}",
        "szoveg": "SW2: van {VLAN2|es} VLAN, a neve {NEV2}"
      },
      {
        "tipus": "vtp",
        "eszkoz": "SW1",
        "mod": "server",
        "tartomany": "ROUTERRANTOTTA",
        "szoveg": "SW1: VTP-server, tartomány: ROUTERRANTOTTA"
      },
      {
        "tipus": "vtp",
        "eszkoz": "SW2",
        "mod": "client",
        "tartomany": "ROUTERRANTOTTA",
        "szoveg": "SW2: VTP-kliens, tartomány: ROUTERRANTOTTA"
      },
      {
        "tipus": "vtp-szinkron",
        "eszkoz": "SW2",
        "forras": "SW1",
        "szoveg": "SW2 átvette SW1 VLAN-listáját"
      },
      {
        "tipus": "access-port",
        "eszkoz": "SW1",
        "port": "FastEthernet0/1",
        "vlan": "{VLAN1}",
        "szoveg": "SW1 Fa0/1 (PC1): access port, VLAN {VLAN1}"
      },
      {
        "tipus": "access-port",
        "eszkoz": "SW1",
        "port": "FastEthernet0/2",
        "vlan": "{VLAN2}",
        "szoveg": "SW1 Fa0/2 (PC2): access port, VLAN {VLAN2}"
      },
      {
        "tipus": "access-port",
        "eszkoz": "SW2",
        "port": "FastEthernet0/1",
        "vlan": "{VLAN1}",
        "szoveg": "SW2 Fa0/1 (PC3): access port, VLAN {VLAN1}"
      },
      {
        "tipus": "access-port",
        "eszkoz": "SW2",
        "port": "FastEthernet0/2",
        "vlan": "{VLAN2}",
        "szoveg": "SW2 Fa0/2 (PC4): access port, VLAN {VLAN2}"
      },
      {
        "tipus": "trunk",
        "eszkoz": "SW1",
        "port": "GigabitEthernet0/1",
        "nativ": 99,
        "engedett": [
          "{VLAN1}",
          "{VLAN2}"
        ],
        "szoveg": "SW1–SW2 (Gi0/1): trunk, natív VLAN 99, csak a {VLAN1} és {VLAN2} átengedve"
      },
      {
        "tipus": "trunk",
        "eszkoz": "SW1",
        "port": "GigabitEthernet0/2",
        "szoveg": "SW1 Gi0/2 (a router felé): trunk"
      },
      {
        "tipus": "alinterfesz",
        "eszkoz": "R1",
        "port": "GigabitEthernet0/0/0",
        "vlan": "{VLAN1}",
        "ip": "192.168.{VLAN1}.1",
        "maszk": "255.255.255.0",
        "szoveg": "R1: al-interfész 192.168.{VLAN1}.1 címmel"
      },
      {
        "tipus": "alinterfesz",
        "eszkoz": "R1",
        "port": "GigabitEthernet0/0/0",
        "vlan": "{VLAN2}",
        "ip": "192.168.{VLAN2}.1",
        "maszk": "255.255.255.0",
        "szoveg": "R1: al-interfész 192.168.{VLAN2}.1 címmel"
      },
      {
        "tipus": "pc-ip",
        "eszkoz": "PC1",
        "ip": "192.168.{VLAN1}.{H1}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN1}.1",
        "szoveg": "PC1: 192.168.{VLAN1}.{H1} /24, átjáró 192.168.{VLAN1}.1"
      },
      {
        "tipus": "pc-ip",
        "eszkoz": "PC2",
        "ip": "192.168.{VLAN2}.{H2}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN2}.1",
        "szoveg": "PC2: 192.168.{VLAN2}.{H2} /24, átjáró 192.168.{VLAN2}.1"
      },
      {
        "tipus": "pc-ip",
        "eszkoz": "PC3",
        "ip": "192.168.{VLAN1}.{H3}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN1}.1",
        "szoveg": "PC3: 192.168.{VLAN1}.{H3} /24, átjáró 192.168.{VLAN1}.1"
      },
      {
        "tipus": "pc-ip",
        "eszkoz": "PC4",
        "ip": "192.168.{VLAN2}.{H4}",
        "maszk": "255.255.255.0",
        "atjaro": "192.168.{VLAN2}.1",
        "szoveg": "PC4: 192.168.{VLAN2}.{H4} /24, átjáró 192.168.{VLAN2}.1"
      },
      {
        "tipus": "ping",
        "honnan": "PC1",
        "cel": "PC3",
        "vart": true,
        "szoveg": "Ping PC1 → PC3 megy (azonos VLAN, a két switch között)"
      },
      {
        "tipus": "ping",
        "honnan": "PC2",
        "cel": "PC4",
        "vart": true,
        "szoveg": "Ping PC2 → PC4 megy (azonos VLAN, a két switch között)"
      },
      {
        "tipus": "ping",
        "honnan": "PC1",
        "cel": "PC4",
        "vart": true,
        "szoveg": "Ping PC1 → PC4 megy (másik VLAN, a routeren át)"
      },
      {
        "tipus": "ping",
        "honnan": "PC3",
        "cel": "PC2",
        "vart": true,
        "szoveg": "Ping PC3 → PC2 megy (másik VLAN, a routeren át)"
      },
      {
        "tipus": "szoras",
        "honnan": "PC1",
        "elerje": [
          "PC3"
        ],
        "neErje": [
          "PC2",
          "PC4"
        ],
        "ellenproba": true,
        "szoveg": "Ellenpróba: PC1 szórása csak PC3-hoz jut el"
      }
    ],
    "magyarazat": [
      {
        "cim": "Mit gyakoroltál?",
        "szoveg": [
          [
            "VLAN: egy switchen több, egymástól elválasztott hálózat.",
            "Trunk: egy kábelen több VLAN, 802.1Q-címkével.",
            "Natív VLAN: a címke nélküli keretek VLAN-ja a trunkon.",
            "Allowed lista: mely VLAN-ok mehetnek át.",
            "VTP: a VLAN-lista átadása a switchek között.",
            "Router-on-a-stick: VLAN-ok közötti útválasztás egy porton."
          ]
        ]
      },
      {
        "cim": "Vigyázat az allowed listával",
        "szoveg": [
          "A `switchport trunk allowed vlan 30` a teljes listát LECSERÉLI. Ha csak bővíteni akarsz: `switchport trunk allowed vlan add 30`."
        ]
      },
      {
        "cim": "Vigyázat a VTP-vel",
        "szoveg": [
          "Egy régebbi, nagyobb revíziószámú switch bekötve felülírhatja az egész hálózat VLAN-listáját. Bekötés előtt a revíziót nullázni kell (pl. transparent módba állítással)."
        ]
      }
    ],
    "gyartok": {
      "mikrotik": {
        "leiras": [
          "Ugyanaz a hálózat MikroTik eszközökkel: SW1–SW2 (ether24), SW1–R1 (ether12 – ether1).",
          "PC1 és PC3 {VLAN1|aes} ({NEV1}), PC2 és PC4 {VLAN2|aes} ({NEV2}) VLAN-ba kerül. MikroTiken nincs VTP, ezért a VLAN-okat mindkét switchen kézzel kell felvenni."
        ],
        "lepesek": [
          {
            "cel": "Mindkét switchen vedd fel a {VLAN1|es} ({NEV1}) és {VLAN2|es} ({NEV2}) VLAN-t a bridge VLAN-táblájába, a trunk portokkal címkézett tagként (SW1: ether12 és ether24, SW2: ether24).",
            "parancsok": "SW1: `/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether12,ether24 comment={NEV1}`, `/interface bridge vlan add bridge=bridge vlan-ids={VLAN2} tagged=ether12,ether24 comment={NEV2}`; SW2-n `tagged=ether24`",
            "tippek": [
              "MikroTiken nincs VTP, ezért mindkét switchen kézzel kell."
            ]
          },
          {
            "cel": "Mindkét switchen ether1 a {VLAN1|es}, ether2 a {VLAN2|es} VLAN access portja legyen, majd kapcsold be a VLAN-szűrést.",
            "parancsok": "`/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged`, `/interface bridge port set [find interface=ether2] pvid={VLAN2} frame-types=admit-only-untagged-and-priority-tagged`, `/interface bridge set bridge vlan-filtering=yes`",
            "tippek": [
              "PVID, frame-types, a végén vlan-filtering."
            ]
          },
          {
            "cel": "R1 ether1 portján VLAN-onként egy VLAN-interfész adja az átjárót (192.168.VLAN.1).",
            "parancsok": "`/interface vlan add name=vlan{VLAN1} vlan-id={VLAN1} interface=ether1`, `/ip address add address=192.168.{VLAN1}.1/24 interface=vlan{VLAN1}`, `/interface vlan add name=vlan{VLAN2} vlan-id={VLAN2} interface=ether1`, `/ip address add address=192.168.{VLAN2}.1/24 interface=vlan{VLAN2}`",
            "tippek": [
              "Előbb `/interface vlan add`, utána `/ip address add`."
            ]
          },
          {
            "cel": "Mind a négy PC kapja meg a címterv szerinti címet, maszkot és átjárót, majd ellenőrizd a pingeket.",
            "parancsok": "Kattints a PC-kre; PC1-en: `ping 192.168.{VLAN2}.{H4}`. Végül: Ellenőrzés.",
            "tippek": [
              "Haladj sorban: VLAN-tábla, PVID, router, átjáró."
            ]
          }
        ],
        "bemutato": [
          {
            "hol": "eszkoz",
            "eszkoz": "SW1",
            "szoveg": "Kattints SW1-re.",
            "miert": "RouterOS-szerű parancssor. MikroTiken nincs VTP: a VLAN-okat minden switchen kézzel vesszük fel.",
            "kesz": {
              "tipus": "kivalasztva",
              "eszkoz": "SW1"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "`/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether12,ether24 comment={NEV1}`, `/interface bridge vlan add bridge=bridge vlan-ids={VLAN2} tagged=ether12,ether24 comment={NEV2}`.",
            "miert": "A tagged lista portjain megy a VLAN címkével – ez a MikroTik „trunk”.",
            "be": [
              "/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether12,ether24 comment={NEV1}",
              "/interface bridge vlan add bridge=bridge vlan-ids={VLAN2} tagged=ether12,ether24 comment={NEV2}"
            ],
            "kesz": [
              {
                "tipus": "hid-vlan",
                "eszkoz": "SW1",
                "vlan": "{VLAN1}",
                "tagged": [
                  "ether12",
                  "ether24"
                ]
              },
              {
                "tipus": "hid-vlan",
                "eszkoz": "SW1",
                "vlan": "{VLAN2}",
                "tagged": [
                  "ether12",
                  "ether24"
                ]
              }
            ]
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "`/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged`, `/interface bridge port set [find interface=ether2] pvid={VLAN2} frame-types=admit-only-untagged-and-priority-tagged`.",
            "miert": "A PVID a PC-port saját VLAN-ja.",
            "be": [
              "/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged",
              "/interface bridge port set [find interface=ether2] pvid={VLAN2} frame-types=admit-only-untagged-and-priority-tagged"
            ],
            "kesz": [
              {
                "tipus": "hid-port",
                "eszkoz": "SW1",
                "port": "ether1",
                "pvid": "{VLAN1}",
                "kerettipus": "admit-only-untagged-and-priority-tagged"
              },
              {
                "tipus": "hid-port",
                "eszkoz": "SW1",
                "port": "ether2",
                "pvid": "{VLAN2}",
                "kerettipus": "admit-only-untagged-and-priority-tagged"
              }
            ]
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "`/interface bridge set bridge vlan-filtering=yes`.",
            "miert": "A VLAN-szűrést a végén kapcsoljuk be.",
            "be": [
              "/interface bridge set bridge vlan-filtering=yes"
            ],
            "kesz": {
              "tipus": "vlan-szures",
              "eszkoz": "SW1",
              "be": true
            }
          },
          {
            "hol": "eszkoz",
            "eszkoz": "SW2",
            "szoveg": "Kattints SW2-re.",
            "miert": "RouterOS-szerű parancssor. MikroTiken nincs VTP: a VLAN-okat minden switchen kézzel vesszük fel.",
            "kesz": {
              "tipus": "kivalasztva",
              "eszkoz": "SW2"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW2",
            "szoveg": "`/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether24 comment={NEV1}`, `/interface bridge vlan add bridge=bridge vlan-ids={VLAN2} tagged=ether24 comment={NEV2}`.",
            "miert": "A tagged lista portjain megy a VLAN címkével – ez a MikroTik „trunk”.",
            "be": [
              "/interface bridge vlan add bridge=bridge vlan-ids={VLAN1} tagged=ether24 comment={NEV1}",
              "/interface bridge vlan add bridge=bridge vlan-ids={VLAN2} tagged=ether24 comment={NEV2}"
            ],
            "kesz": [
              {
                "tipus": "hid-vlan",
                "eszkoz": "SW2",
                "vlan": "{VLAN1}",
                "tagged": [
                  "ether24"
                ]
              },
              {
                "tipus": "hid-vlan",
                "eszkoz": "SW2",
                "vlan": "{VLAN2}",
                "tagged": [
                  "ether24"
                ]
              }
            ]
          },
          {
            "hol": "terminal",
            "eszkoz": "SW2",
            "szoveg": "`/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged`, `/interface bridge port set [find interface=ether2] pvid={VLAN2} frame-types=admit-only-untagged-and-priority-tagged`.",
            "miert": "A PVID a PC-port saját VLAN-ja.",
            "be": [
              "/interface bridge port set [find interface=ether1] pvid={VLAN1} frame-types=admit-only-untagged-and-priority-tagged",
              "/interface bridge port set [find interface=ether2] pvid={VLAN2} frame-types=admit-only-untagged-and-priority-tagged"
            ],
            "kesz": [
              {
                "tipus": "hid-port",
                "eszkoz": "SW2",
                "port": "ether1",
                "pvid": "{VLAN1}",
                "kerettipus": "admit-only-untagged-and-priority-tagged"
              },
              {
                "tipus": "hid-port",
                "eszkoz": "SW2",
                "port": "ether2",
                "pvid": "{VLAN2}",
                "kerettipus": "admit-only-untagged-and-priority-tagged"
              }
            ]
          },
          {
            "hol": "terminal",
            "eszkoz": "SW2",
            "szoveg": "`/interface bridge set bridge vlan-filtering=yes`.",
            "miert": "A VLAN-szűrést a végén kapcsoljuk be.",
            "be": [
              "/interface bridge set bridge vlan-filtering=yes"
            ],
            "kesz": {
              "tipus": "vlan-szures",
              "eszkoz": "SW2",
              "be": true
            }
          },
          {
            "hol": "eszkoz",
            "eszkoz": "R1",
            "szoveg": "Kattints R1-re.",
            "miert": "Most a router: ő viszi át a forgalmat a két VLAN között.",
            "kesz": {
              "tipus": "kivalasztva",
              "eszkoz": "R1"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "R1",
            "szoveg": "`/interface vlan add name=vlan{VLAN1} vlan-id={VLAN1} interface=ether1`, `/ip address add address=192.168.{VLAN1}.1/24 interface=vlan{VLAN1}`.",
            "miert": "VLAN-interfész a {VLAN1|es} VLAN átjárójának.",
            "be": [
              "/interface vlan add name=vlan{VLAN1} vlan-id={VLAN1} interface=ether1",
              "/ip address add address=192.168.{VLAN1}.1/24 interface=vlan{VLAN1}"
            ],
            "kesz": {
              "tipus": "alinterfesz",
              "eszkoz": "R1",
              "port": "ether1",
              "vlan": "{VLAN1}",
              "ip": "192.168.{VLAN1}.1",
              "maszk": "255.255.255.0"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "R1",
            "szoveg": "`/interface vlan add name=vlan{VLAN2} vlan-id={VLAN2} interface=ether1`, `/ip address add address=192.168.{VLAN2}.1/24 interface=vlan{VLAN2}`.",
            "miert": "VLAN-interfész a {VLAN2|es} VLAN átjárójának.",
            "be": [
              "/interface vlan add name=vlan{VLAN2} vlan-id={VLAN2} interface=ether1",
              "/ip address add address=192.168.{VLAN2}.1/24 interface=vlan{VLAN2}"
            ],
            "kesz": {
              "tipus": "alinterfesz",
              "eszkoz": "R1",
              "port": "ether1",
              "vlan": "{VLAN2}",
              "ip": "192.168.{VLAN2}.1",
              "maszk": "255.255.255.0"
            }
          },
          {
            "hol": "eszkoz",
            "eszkoz": "PC1",
            "szoveg": "Kattints PC1-re.",
            "miert": "Jöhetnek a PC-k. Az IP-cím és a maszk mellé átjáró is kell.",
            "kesz": {
              "tipus": "kivalasztva",
              "eszkoz": "PC1"
            }
          },
          {
            "hol": "pc",
            "eszkoz": "PC1",
            "szoveg": "IP-cím: 192.168.{VLAN1}.{H1}, maszk: 255.255.255.0, átjáró: 192.168.{VLAN1}.1, majd Mentés.",
            "miert": "Az átjáró a router címe a PC saját VLAN-jában.",
            "kesz": {
              "tipus": "pc-ip",
              "eszkoz": "PC1",
              "ip": "192.168.{VLAN1}.{H1}",
              "maszk": "255.255.255.0",
              "atjaro": "192.168.{VLAN1}.1"
            }
          },
          {
            "hol": "panel",
            "szoveg": "A többi PC-t is állítsd be a címterv szerint (IP-cím, maszk, átjáró).",
            "miert": "Ugyanabban a VLAN-ban ugyanaz a hálózat és ugyanaz az átjáró.",
            "kesz": [
              {
                "tipus": "pc-ip",
                "eszkoz": "PC2",
                "ip": "192.168.{VLAN2}.{H2}",
                "maszk": "255.255.255.0",
                "atjaro": "192.168.{VLAN2}.1"
              },
              {
                "tipus": "pc-ip",
                "eszkoz": "PC3",
                "ip": "192.168.{VLAN1}.{H3}",
                "maszk": "255.255.255.0",
                "atjaro": "192.168.{VLAN1}.1"
              },
              {
                "tipus": "pc-ip",
                "eszkoz": "PC4",
                "ip": "192.168.{VLAN2}.{H4}",
                "maszk": "255.255.255.0",
                "atjaro": "192.168.{VLAN2}.1"
              }
            ]
          },
          {
            "hol": "terminal",
            "eszkoz": "PC1",
            "szoveg": "PC1-en: `ping 192.168.{VLAN2}.{H4}` (ez PC4: másik switch, másik VLAN).",
            "miert": "A csomag SW1-ről a routerhez megy, onnan vissza, majd a trunkon SW2-re.",
            "be": [
              "ping 192.168.{VLAN2}.{H4}"
            ],
            "kesz": {
              "tipus": "parancs",
              "eszkoz": "PC1",
              "szavak": [
                "ping"
              ]
            }
          },
          {
            "hol": "ellenorzes",
            "szoveg": "Kész a hálózat! Nyomd meg az Ellenőrzés gombot.",
            "miert": "Az ellenőrzés valódi pingekkel és szórásos próbával vizsgál.",
            "kesz": {
              "tipus": "ellenorzes"
            }
          }
        ],
        "cimterv": [
          {
            "eszkoz": "PC1",
            "ip": "192.168.{VLAN1}.{H1}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN1}.1",
            "vlan": "{VLAN1}",
            "hova": "SW1 ether1"
          },
          {
            "eszkoz": "PC2",
            "ip": "192.168.{VLAN2}.{H2}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN2}.1",
            "vlan": "{VLAN2}",
            "hova": "SW1 ether2"
          },
          {
            "eszkoz": "PC3",
            "ip": "192.168.{VLAN1}.{H3}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN1}.1",
            "vlan": "{VLAN1}",
            "hova": "SW2 ether1"
          },
          {
            "eszkoz": "PC4",
            "ip": "192.168.{VLAN2}.{H4}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN2}.1",
            "vlan": "{VLAN2}",
            "hova": "SW2 ether2"
          }
        ],
        "topologia": {
          "meret": {
            "szel": 800,
            "mag": 400
          },
          "eszkozok": [
            {
              "nev": "R1",
              "tipus": "router",
              "x": 180,
              "y": 40
            },
            {
              "nev": "SW1",
              "tipus": "switch",
              "x": 40,
              "y": 165
            },
            {
              "nev": "SW2",
              "tipus": "switch",
              "x": 448,
              "y": 165
            },
            {
              "nev": "PC1",
              "tipus": "pc",
              "x": 40,
              "y": 300
            },
            {
              "nev": "PC2",
              "tipus": "pc",
              "x": 210,
              "y": 300
            },
            {
              "nev": "PC3",
              "tipus": "pc",
              "x": 448,
              "y": 300
            },
            {
              "nev": "PC4",
              "tipus": "pc",
              "x": 618,
              "y": 300
            }
          ],
          "kabelek": [
            [
              "SW1",
              "ether1",
              "PC1",
              "FastEthernet0"
            ],
            [
              "SW1",
              "ether2",
              "PC2",
              "FastEthernet0"
            ],
            [
              "SW2",
              "ether1",
              "PC3",
              "FastEthernet0"
            ],
            [
              "SW2",
              "ether2",
              "PC4",
              "FastEthernet0"
            ],
            [
              "SW1",
              "ether24",
              "SW2",
              "ether24"
            ],
            [
              "SW1",
              "ether12",
              "R1",
              "ether1"
            ]
          ]
        },
        "celok": [
          {
            "tipus": "vlan",
            "eszkoz": "SW1",
            "vlan": "{VLAN1}",
            "nev": "{NEV1}",
            "szoveg": "SW1: van {VLAN1|es} VLAN, a megjegyzése {NEV1}"
          },
          {
            "tipus": "vlan",
            "eszkoz": "SW1",
            "vlan": "{VLAN2}",
            "nev": "{NEV2}",
            "szoveg": "SW1: van {VLAN2|es} VLAN, a megjegyzése {NEV2}"
          },
          {
            "tipus": "vlan",
            "eszkoz": "SW2",
            "vlan": "{VLAN1}",
            "nev": "{NEV1}",
            "szoveg": "SW2: van {VLAN1|es} VLAN, a megjegyzése {NEV1}"
          },
          {
            "tipus": "vlan",
            "eszkoz": "SW2",
            "vlan": "{VLAN2}",
            "nev": "{NEV2}",
            "szoveg": "SW2: van {VLAN2|es} VLAN, a megjegyzése {NEV2}"
          },
          {
            "tipus": "access-port",
            "eszkoz": "SW1",
            "port": "ether1",
            "vlan": "{VLAN1}",
            "szoveg": "SW1 ether1 (PC1): access port, VLAN {VLAN1}"
          },
          {
            "tipus": "access-port",
            "eszkoz": "SW1",
            "port": "ether2",
            "vlan": "{VLAN2}",
            "szoveg": "SW1 ether2 (PC2): access port, VLAN {VLAN2}"
          },
          {
            "tipus": "access-port",
            "eszkoz": "SW2",
            "port": "ether1",
            "vlan": "{VLAN1}",
            "szoveg": "SW2 ether1 (PC3): access port, VLAN {VLAN1}"
          },
          {
            "tipus": "access-port",
            "eszkoz": "SW2",
            "port": "ether2",
            "vlan": "{VLAN2}",
            "szoveg": "SW2 ether2 (PC4): access port, VLAN {VLAN2}"
          },
          {
            "tipus": "trunk",
            "eszkoz": "SW1",
            "port": "ether24",
            "vlanok": [
              "{VLAN1}",
              "{VLAN2}"
            ],
            "szoveg": "SW1–SW2 (ether24): mindkét VLAN címkével megy"
          },
          {
            "tipus": "trunk",
            "eszkoz": "SW1",
            "port": "ether12",
            "vlanok": [
              "{VLAN1}",
              "{VLAN2}"
            ],
            "szoveg": "SW1 ether12 (a router felé): mindkét VLAN címkével megy"
          },
          {
            "tipus": "alinterfesz",
            "eszkoz": "R1",
            "port": "ether1",
            "vlan": "{VLAN1}",
            "ip": "192.168.{VLAN1}.1",
            "maszk": "255.255.255.0",
            "szoveg": "R1: VLAN-interfész 192.168.{VLAN1}.1 címmel"
          },
          {
            "tipus": "alinterfesz",
            "eszkoz": "R1",
            "port": "ether1",
            "vlan": "{VLAN2}",
            "ip": "192.168.{VLAN2}.1",
            "maszk": "255.255.255.0",
            "szoveg": "R1: VLAN-interfész 192.168.{VLAN2}.1 címmel"
          },
          {
            "tipus": "pc-ip",
            "eszkoz": "PC1",
            "ip": "192.168.{VLAN1}.{H1}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN1}.1",
            "szoveg": "PC1: 192.168.{VLAN1}.{H1} /24, átjáró 192.168.{VLAN1}.1"
          },
          {
            "tipus": "pc-ip",
            "eszkoz": "PC2",
            "ip": "192.168.{VLAN2}.{H2}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN2}.1",
            "szoveg": "PC2: 192.168.{VLAN2}.{H2} /24, átjáró 192.168.{VLAN2}.1"
          },
          {
            "tipus": "pc-ip",
            "eszkoz": "PC3",
            "ip": "192.168.{VLAN1}.{H3}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN1}.1",
            "szoveg": "PC3: 192.168.{VLAN1}.{H3} /24, átjáró 192.168.{VLAN1}.1"
          },
          {
            "tipus": "pc-ip",
            "eszkoz": "PC4",
            "ip": "192.168.{VLAN2}.{H4}",
            "maszk": "255.255.255.0",
            "atjaro": "192.168.{VLAN2}.1",
            "szoveg": "PC4: 192.168.{VLAN2}.{H4} /24, átjáró 192.168.{VLAN2}.1"
          },
          {
            "tipus": "ping",
            "honnan": "PC1",
            "cel": "PC3",
            "vart": true,
            "szoveg": "Ping PC1 → PC3 megy (azonos VLAN, a két switch között)"
          },
          {
            "tipus": "ping",
            "honnan": "PC2",
            "cel": "PC4",
            "vart": true,
            "szoveg": "Ping PC2 → PC4 megy (azonos VLAN, a két switch között)"
          },
          {
            "tipus": "ping",
            "honnan": "PC1",
            "cel": "PC4",
            "vart": true,
            "szoveg": "Ping PC1 → PC4 megy (másik VLAN, a routeren át)"
          },
          {
            "tipus": "ping",
            "honnan": "PC3",
            "cel": "PC2",
            "vart": true,
            "szoveg": "Ping PC3 → PC2 megy (másik VLAN, a routeren át)"
          },
          {
            "tipus": "szoras",
            "honnan": "PC1",
            "elerje": [
              "PC3"
            ],
            "neErje": [
              "PC2",
              "PC4"
            ],
            "ellenproba": true,
            "szoveg": "Ellenpróba: PC1 szórása csak PC3-hoz jut el"
          }
        ],
        "magyarazat": [
          {
            "cim": "Mit gyakoroltál?",
            "szoveg": [
              [
                "VLAN-ok a bridge VLAN-táblájában.",
                "Tagged port = trunk.",
                "PVID = access port.",
                "VLAN-interfész a routeren = router-on-a-stick."
              ]
            ]
          },
          {
            "cim": "Miben más, mint a Cisco?",
            "szoveg": [
              "Nincs VTP és nincs „trunk üzemmód”: minden switchen kézzel mondod meg, melyik VLAN melyik porton megy címkével."
            ]
          },
          {
            "cim": "Hibakeresés",
            "szoveg": [
              [
                "`/interface bridge vlan print` – tagged portok.",
                "`/interface bridge port print` – PVID.",
                "`/ip address print` (R1).",
                "PC: átjáró."
              ]
            ]
          }
        ]
      }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
