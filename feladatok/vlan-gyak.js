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

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'vlan-gyak'; })[0];
  var ESW = ' unit 0 family ethernet-switching ';
  function acc(p, v) { return ['set interfaces ' + p + ESW + 'interface-mode access', 'set interfaces ' + p + ESW + 'vlan members ' + v]; }
  function trk(p, v) { return ['set interfaces ' + p + ESW + 'interface-mode trunk', 'set interfaces ' + p + ESW + 'vlan members ' + v]; }
  function konf(sorok) { return ['configure'].concat(sorok, ['commit and-quit']); }
  function P(eszkoz, parancs) { return { tipus: 'parancs', eszkoz: eszkoz, szavak: parancs.split(' ') }; }
  function G(c, szoveg) { c = Object.assign({}, c); c.szoveg = szoveg; return c; }
  function kiir(be) { return be.map(function (s) { return '`' + s + '`'; }).join(', '); }
  var lepesek = [], demo = [], kivalasztott = null;
  function valaszt(e) {
    if (kivalasztott === e) return;
    kivalasztott = e;
    demo.push({ hol: 'eszkoz', eszkoz: e, szoveg: 'Kattints ' + e + '-re.', miert: 'Minden eszköznek saját parancssora van.', kesz: { tipus: 'kivalasztva', eszkoz: e } });
  }
  /** Egy teendő; a bemutató lépései: [eszköz, parancsok, kész-feltétel]. */
  function L(cel, tipp, miert, resz) {
    lepesek.push({ cel: cel, parancsok: resz.map(function (r) { return r[0] + ': ' + kiir(r[1]); }).join('; '), tippek: [tipp] });
    resz.forEach(function (r) {
      valaszt(r[0]);
      demo.push({ hol: 'terminal', eszkoz: r[0], szoveg: r[0] + ': ' + kiir(r[1]), miert: miert, be: r[1], kesz: r[2] });
    });
  }
  /** A Cisco-topológia átírása: minden hálózati eszköz Juniper, a portnevek a map szerint. */
  function topo(map) {
    var t = f.topologia;
    var port = function (d, p) { return map[d] && map[d][p] ? map[d][p] : p; };
    return Object.assign({}, t, {
      eszkozok: t.eszkozok.map(function (x) { return x.tipus === 'pc' ? x : Object.assign({}, x, { gyarto: 'juniper' }); }),
      kabelek: t.kabelek.map(function (k) { return [k[0], port(k[0], k[1]), k[2], port(k[2], k[3])].concat(k.slice(4)); }),
    });
  }
  function cimterv(map) {
    return f.cimterv && f.cimterv.map(function (s) {
      var d = s.hova.split(' ');
      var hosszu = d[1].replace(/^Fa/, 'FastEthernet').replace(/^Gi/, 'GigabitEthernet');
      return Object.assign({}, s, { hova: d[0] + ' ' + map[d[0]][hosszu] });
    });
  }
  function kesz(map, tobbi) {
    demo.push({ hol: 'ellenorzes', szoveg: 'Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés valódi pingekkel vizsgálja a hálózatot.', kesz: { tipus: 'ellenorzes' } });
    var v = { lepesek: lepesek, bemutato: demo, topologia: topo(map) };
    if (f.cimterv) v.cimterv = cimterv(map);
    f.gyartok = Object.assign({}, f.gyartok, { juniper: Object.assign(v, tobbi) });
  }

  var SWP = { 'FastEthernet0/1': 'ge-0/0/0', 'FastEthernet0/2': 'ge-0/0/1', 'GigabitEthernet0/1': 'ge-0/0/23', 'GigabitEthernet0/2': 'ge-0/0/22' };
  var MAP = { SW1: SWP, SW2: SWP, R1: { 'GigabitEthernet0/0/0': 'ge-0/0/0' } };
  var vlanok = ['set vlans {NEV1} vlan-id {VLAN1}', 'set vlans {NEV2} vlan-id {VLAN2}', 'set vlans NATIV vlan-id 99'];
  function vlanCel(e, v, n) { return { tipus: 'vlan', eszkoz: e, vlan: v, nev: n }; }
  function ap(e, p, v) { return { tipus: 'access-port', eszkoz: e, port: p, vlan: v }; }
  var portok = acc('ge-0/0/0', '{NEV1}').concat(acc('ge-0/0/1', '{NEV2}'));
  var koz = trk('ge-0/0/23', '[ {NEV1} {NEV2} ]').concat(['set interfaces ge-0/0/23 native-vlan-id 99']);
  var rtr = trk('ge-0/0/22', '[ {NEV1} {NEV2} ]');
  var trunk = { tipus: 'trunk', eszkoz: 'SW1', port: 'ge-0/0/23', nativ: 99, engedett: ['{VLAN1}', '{VLAN2}'] };
  var trunkR = { tipus: 'trunk', eszkoz: 'SW1', port: 'ge-0/0/22' };
  function egyseg(v) { return ['set interfaces ge-0/0/0 unit ' + v + ' vlan-id ' + v, 'set interfaces ge-0/0/0 unit ' + v + ' family inet address 192.168.' + v + '.1/24']; }
  function al(v) { return { tipus: 'alinterfesz', eszkoz: 'R1', port: 'ge-0/0/0', vlan: v, ip: '192.168.' + v + '.1', maszk: '255.255.255.0' }; }
  L('Mindkét switchen vedd fel a {VLAN1|es} ({NEV1}), a {VLAN2|es} ({NEV2}) és a 99-es (NATIV) VLAN-t.',
    'Junoson nincs VTP, ezért mindkét switchen kézzel kell: `set vlans <név> vlan-id <szám>`.',
    'A VLAN-t a neve azonosítja, a száma a beállítása.',
    [['SW1', konf(vlanok), vlanCel('SW1', 99, 'NATIV')], ['SW2', konf(vlanok), vlanCel('SW2', 99, 'NATIV')]]);
  L('Mindkét switchen ge-0/0/0 a {VLAN1|es}, ge-0/0/1 a {VLAN2|es} VLAN access portja legyen.', 'Portonként: `interface-mode access` és `vlan members`.',
    'Access port: egyetlen VLAN, címke nélkül.',
    [['SW1', konf(portok), ap('SW1', 'ge-0/0/1', '{VLAN2}')], ['SW2', konf(portok), ap('SW2', 'ge-0/0/1', '{VLAN2}')]]);
  L('A két switch közti port (ge-0/0/23) legyen trunk a két VLAN-nal és 99-es natív VLAN-nal. SW1 router felé néző portja (ge-0/0/22) is legyen trunk.',
    'A natív VLAN a porton van: `set interfaces ge-0/0/23 native-vlan-id 99`. A tagság felsorolása egyben az engedélyezett lista.',
    'A trunk csak a felsorolt VLAN-okat viszi át.',
    [['SW1', konf(koz.concat(rtr)), trunkR], ['SW2', konf(koz), trunk]]);
  L('R1 ge-0/0/0 portján VLAN-onként egy logikai egység adja az átjárót (192.168.VLAN.1).',
    'Előbb `vlan-tagging` a porton, aztán egységenként `vlan-id` és `family inet address`.',
    'Ez a Juniper router-on-a-stick.',
    [['R1', konf(['set interfaces ge-0/0/0 vlan-tagging'].concat(egyseg('{VLAN1}'))), al('{VLAN1}')], ['R1', konf(egyseg('{VLAN2}')), al('{VLAN2}')]]);
  lepesek.push({ cel: 'Mind a négy PC kapja meg a címterv szerinti címet, maszkot és átjárót.', parancsok: 'Kattints a PC-kre, töltsd ki a három mezőt, majd Mentés.', tippek: ['Az átjáró a router címe a PC saját VLAN-jában.'] });
  [1, 2, 3, 4].forEach(function (i) {
    var c = f.celok.filter(function (x) { return x.tipus === 'pc-ip' && x.eszkoz === 'PC' + i; })[0];
    valaszt('PC' + i);
    demo.push({ hol: 'pc', eszkoz: 'PC' + i, szoveg: 'IP-cím: ' + c.ip + ', maszk: ' + c.maszk + ', átjáró: ' + c.atjaro + ', majd Mentés.', miert: 'Az átjáró a PC saját VLAN-jának címe.', kesz: c });
  });
  L('Ellenőrizd pinggel a két VLAN közötti kapcsolatot, majd nyomd meg az Ellenőrzés gombot.', 'Ha nem megy: VLAN, port, trunk, router – ebben a sorrendben.',
    'A csomag SW1-ről a routerhez megy, onnan vissza, majd a trunkon SW2-re.', [['PC1', ['ping 192.168.{VLAN2}.{H4}'], P('PC1', 'ping')]]);
  var celok = f.celok.filter(function (c) { return c.tipus !== 'vtp' && c.tipus !== 'vtp-szinkron'; }).map(function (c) {
    if (c.tipus === 'access-port') return G(ap(c.eszkoz, SWP[c.port], c.vlan), c.szoveg.replace('Fa0/1', 'ge-0/0/0').replace('Fa0/2', 'ge-0/0/1'));
    if (c.tipus === 'trunk') return c.nativ ? G(trunk, 'SW1–SW2 (ge-0/0/23): trunk, natív VLAN 99, csak a {VLAN1} és {VLAN2} átengedve') : G(trunkR, 'SW1 ge-0/0/22 (a router felé): trunk');
    if (c.tipus === 'alinterfesz') return G(al(c.vlan), 'R1: logikai egység 192.168.' + c.vlan + '.1 címmel');
    return c;
  });
  kesz(MAP, {
    leiras: [
      'Egy cég két szintjén egy-egy Juniper switch (SW1, SW2) és egy Juniper router (R1) van. PC1 és PC3 {VLAN1|aes} ({NEV1}), PC2 és PC4 {VLAN2|aes} ({NEV2}) VLAN-ba kerül.',
      'Junoson nincs VTP, ezért a VLAN-okat mindkét switchen kézzel veszed fel. A switchek közötti trunk natív VLAN-ja 99 legyen, és csak a két használt VLAN mehessen át rajta. A két VLAN között a router teremtsen kapcsolatot.',
    ],
    celok: celok,
    magyarazat: [
      { cim: 'Mit gyakoroltál?', szoveg: [['VLAN: egy switchen több, egymástól elválasztott hálózat.', 'Trunk: egy kábelen több VLAN, 802.1Q-címkével.', 'Natív VLAN: a címke nélküli keretek VLAN-ja (`native-vlan-id`).', 'Router-on-a-stick: VLAN-ok közötti útválasztás egy porton, logikai egységekkel.']] },
      { cim: 'Különbség a Ciscóhoz képest', szoveg: ['Nincs VTP és DTP. A trunk engedélyezett listája a `vlan members` felsorolása. Új VLAN hozzáadása egy újabb `set … vlan members` utasítás, ami nem írja felül a többit.'] },
      { cim: 'Commit', szoveg: ['A módosítás csak `commit` után él. A `show | compare` előtte megmutatja, mi fog változni.'] },
    ],
  });
}(typeof window !== 'undefined' ? window : globalThis));
