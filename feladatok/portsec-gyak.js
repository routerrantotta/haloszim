/*
 * Haloszim feladat: Port security hibakeresés (portsec-gyak), Cisco és MikroTik változattal
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    "azon": "portsec-gyak",
    "tipus": "Port security",
    "cim": "Port security hibakeresés",
    "szint": "haladó",
    "valtozok": {
      "V": {
        "tipus": "szam",
        "alap": 10,
        "min": 2,
        "max": 250
      }
    },
    "leiras": [
      "Egy kolléga levédte az iroda portjait, azóta panaszkodnak: PC1 és PC2 nem éri el a szervert. Ráadásul PC3 portja valójában nincs is levédve.",
      "Az elvárás: mindhárom PC portján működő port security, a saját gép címével, és mindhárom gép érje el a szervert.",
      "Keresd meg a hibákat a show parancsokkal. Figyelj rá: a letiltott portot a javítás után vissza is kell kapcsolni."
    ],
    "lepesek": [
      {
        "cel": "Próbáld ki mindkét panaszos gépről: pingeld a szervert.",
        "parancsok": "PC1: `ping 192.168.{V}.100`; PC2: `ping 192.168.{V}.100`",
        "tippek": [
          "Az első forgalomnál történik a sértés."
        ]
      },
      {
        "cel": "Nézd meg, mely portok vannak letiltva, és milyen címeket vár a switch.",
        "parancsok": "SW1: `show interfaces status err-disabled`, `show port-security address`, `show port-security`",
        "tippek": [
          "Hasonlítsd össze a címtervvel. Nézd meg azt is, hány port szerepel a listán."
        ]
      },
      {
        "cel": "PC1 portján egy régi gép sticky címe maradt bent. Töröld, és kapcsold vissza a portot.",
        "parancsok": "SW1: `interface fastEthernet 0/1`, `no switchport port-security mac-address sticky 0200.0000.0a09`, `shutdown`, `no shutdown`",
        "tippek": [
          "Törlés után a sticky tanulás a mostani gépet jegyzi meg."
        ]
      },
      {
        "cel": "PC2 portján elírták a kézi MAC-címet. Javítsd, és kapcsold vissza a portot.",
        "parancsok": "SW1: `interface fastEthernet 0/2`, `no switchport port-security mac-address 0200.0000.0a20`, `switchport port-security mac-address 0200.0000.0a02`, `shutdown`, `no shutdown`",
        "tippek": [
          "Előbb a rossz címet kell törölni, különben betelt a maximum."
        ]
      },
      {
        "cel": "PC3 portján a beállítások megvannak, de a védelem nincs bekapcsolva. Pótold.",
        "parancsok": "SW1: `interface fastEthernet 0/3`, `switchport port-security`",
        "tippek": [
          "A `show running-config interface fastEthernet 0/3` megmutatja, mi hiányzik."
        ]
      },
      {
        "cel": "Ellenőrizd mindhárom gépről a szerver elérését.",
        "parancsok": "PC1, PC2, PC3: `ping 192.168.{V}.100`",
        "tippek": [
          "Ha valamelyik port újra letiltódott, nézd meg az utolsó forráscímet."
        ]
      }
    ],
    "bemutato": [
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1-en: `ping 192.168.{V}.100`.",
        "miert": "A ping nem megy, a port letiltódik.",
        "be": [
          "ping 192.168.{V}.100"
        ],
        "kesz": {
          "tipus": "portsec-sertes",
          "eszkoz": "SW1",
          "port": "FastEthernet0/1"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC2",
        "szoveg": "PC2-n: `ping 192.168.{V}.100`.",
        "miert": "Itt is sértés történik.",
        "be": [
          "ping 192.168.{V}.100"
        ],
        "kesz": {
          "tipus": "portsec-sertes",
          "eszkoz": "SW1",
          "port": "FastEthernet0/2"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en: `show port-security address`.",
        "miert": "Fa0/1 és Fa0/2 alatt nem a PC-k címe áll, Fa0/3 pedig nincs is a listán.",
        "be": [
          "enable",
          "show port-security address"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "SW1",
          "szavak": [
            "show",
            "port-security",
            "address"
          ]
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en a Fa0/1 porton töröld a régi sticky címet, majd `shutdown` és `no shutdown`.",
        "miert": "Utána a switch a mostani gépet tanulja meg.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/1",
          "no switchport port-security mac-address sticky 0200.0000.0a09",
          "shutdown",
          "no shutdown",
          "end"
        ],
        "kesz": {
          "tipus": "link",
          "eszkoz": "SW1",
          "port": "FastEthernet0/1"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en a Fa0/2 porton javítsd a kézi címet, majd `shutdown` és `no shutdown`.",
        "miert": "Az elírt cím helyére PC2 valódi címe kerül.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/2",
          "no switchport port-security mac-address 0200.0000.0a20",
          "switchport port-security mac-address 0200.0000.0a02",
          "shutdown",
          "no shutdown",
          "end"
        ],
        "kesz": {
          "tipus": "link",
          "eszkoz": "SW1",
          "port": "FastEthernet0/2"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en a Fa0/3 porton: `switchport port-security`.",
        "miert": "Eddig a védelem ki volt kapcsolva.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/3",
          "switchport port-security",
          "end"
        ],
        "kesz": {
          "tipus": "portsec",
          "eszkoz": "SW1",
          "port": "FastEthernet0/3"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC3",
        "szoveg": "PC3-on: `ping 192.168.{V}.100`.",
        "miert": "PC3 címe megtanulódik.",
        "be": [
          "ping 192.168.{V}.100"
        ],
        "kesz": {
          "tipus": "portsec-cim",
          "eszkoz": "SW1",
          "port": "FastEthernet0/3",
          "pc": "PC3"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1-en: `ping 192.168.{V}.100`.",
        "miert": "PC1 újra működik, címe sticky.",
        "be": [
          "ping 192.168.{V}.100"
        ],
        "kesz": {
          "tipus": "portsec-cim",
          "eszkoz": "SW1",
          "port": "FastEthernet0/1",
          "pc": "PC1"
        }
      },
      {
        "hol": "ellenorzes",
        "szoveg": "Kész! Nyomd meg az Ellenőrzés gombot.",
        "miert": "Az ellenőrzés a három port védelmét és a három pinget nézi.",
        "kesz": {
          "tipus": "ellenorzes"
        }
      }
    ],
    "cimterv": [
      {
        "eszkoz": "PC1",
        "ip": "192.168.{V}.11",
        "maszk": "255.255.255.0",
        "mac": "0200.0000.0a01",
        "hova": "SW1 FastEthernet0/1"
      },
      {
        "eszkoz": "PC2",
        "ip": "192.168.{V}.12",
        "maszk": "255.255.255.0",
        "mac": "0200.0000.0a02",
        "hova": "SW1 FastEthernet0/2"
      },
      {
        "eszkoz": "PC3",
        "ip": "192.168.{V}.13",
        "maszk": "255.255.255.0",
        "mac": "0200.0000.0a03",
        "hova": "SW1 FastEthernet0/3"
      },
      {
        "eszkoz": "SRV",
        "ip": "192.168.{V}.100",
        "maszk": "255.255.255.0",
        "mac": "0200.0000.0a64",
        "hova": "SW1 FastEthernet0/24"
      }
    ],
    "topologia": {
      "meret": {
        "szel": 760,
        "mag": 420
      },
      "eszkozok": [
        {
          "nev": "SW1",
          "tipus": "switch",
          "x": 330,
          "y": 70
        },
        {
          "nev": "PC1",
          "tipus": "pc",
          "x": 30,
          "y": 270
        },
        {
          "nev": "PC2",
          "tipus": "pc",
          "x": 230,
          "y": 270
        },
        {
          "nev": "PC3",
          "tipus": "pc",
          "x": 430,
          "y": 270
        },
        {
          "nev": "SRV",
          "tipus": "pc",
          "x": 630,
          "y": 270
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
          "SW1",
          "FastEthernet0/3",
          "PC3",
          "FastEthernet0"
        ],
        [
          "SW1",
          "FastEthernet0/24",
          "SRV",
          "FastEthernet0"
        ]
      ]
    },
    "kiindulo": {
      "PC1": {
        "ip": "192.168.{V}.11",
        "maszk": "255.255.255.0",
        "mac": "020000000a01"
      },
      "PC2": {
        "ip": "192.168.{V}.12",
        "maszk": "255.255.255.0",
        "mac": "020000000a02"
      },
      "PC3": {
        "ip": "192.168.{V}.13",
        "maszk": "255.255.255.0",
        "mac": "020000000a03"
      },
      "SRV": {
        "ip": "192.168.{V}.100",
        "maszk": "255.255.255.0",
        "mac": "020000000a64"
      },
      "SW1": {
        "parancsok": [
          "vlan {V}",
          "name IRODA",
          "exit",
          "interface fastEthernet 0/1",
          "switchport access vlan {V}",
          "exit",
          "interface fastEthernet 0/2",
          "switchport access vlan {V}",
          "exit",
          "interface fastEthernet 0/3",
          "switchport access vlan {V}",
          "exit",
          "interface fastEthernet 0/24",
          "switchport access vlan {V}",
          "exit",
          "interface fastEthernet 0/1",
          "switchport mode access",
          "switchport port-security",
          "switchport port-security mac-address sticky",
          "switchport port-security mac-address sticky 0200.0000.0a09",
          "exit",
          "interface fastEthernet 0/2",
          "switchport mode access",
          "switchport port-security",
          "switchport port-security mac-address 0200.0000.0a20",
          "exit",
          "interface fastEthernet 0/3",
          "switchport mode access",
          "switchport port-security maximum 1",
          "switchport port-security mac-address sticky",
          "exit",
          "interface fastEthernet 0/24",
          "switchport mode access",
          "end"
        ]
      }
    },
    "celok": [
      {
        "tipus": "portsec",
        "eszkoz": "SW1",
        "port": "FastEthernet0/1",
        "max": 1,
        "szoveg": "SW1 Fa0/1: port security bekapcsolva, 1 cím"
      },
      {
        "tipus": "portsec-cim",
        "eszkoz": "SW1",
        "port": "FastEthernet0/1",
        "pc": "PC1",
        "szoveg": "SW1 Fa0/1: PC1 címe biztonságos cím"
      },
      {
        "tipus": "portsec",
        "eszkoz": "SW1",
        "port": "FastEthernet0/2",
        "max": 1,
        "szoveg": "SW1 Fa0/2: port security bekapcsolva, 1 cím"
      },
      {
        "tipus": "portsec-cim",
        "eszkoz": "SW1",
        "port": "FastEthernet0/2",
        "pc": "PC2",
        "szoveg": "SW1 Fa0/2: PC2 címe biztonságos cím"
      },
      {
        "tipus": "portsec",
        "eszkoz": "SW1",
        "port": "FastEthernet0/3",
        "max": 1,
        "szoveg": "SW1 Fa0/3: port security bekapcsolva, 1 cím"
      },
      {
        "tipus": "portsec-cim",
        "eszkoz": "SW1",
        "port": "FastEthernet0/3",
        "pc": "PC3",
        "szoveg": "SW1 Fa0/3: PC3 címe biztonságos cím"
      },
      {
        "tipus": "ping",
        "honnan": "PC1",
        "cel": "SRV",
        "vart": true,
        "szoveg": "Ping PC1 → SRV megy"
      },
      {
        "tipus": "ping",
        "honnan": "PC2",
        "cel": "SRV",
        "vart": true,
        "szoveg": "Ping PC2 → SRV megy"
      },
      {
        "tipus": "ping",
        "honnan": "PC3",
        "cel": "SRV",
        "vart": true,
        "szoveg": "Ping PC3 → SRV megy"
      }
    ],
    "magyarazat": [
      {
        "cim": "A három hiba",
        "szoveg": [
          [
            "Régi sticky cím: gépcsere után a port a régi gépet várja, az új letiltódik.",
            "Elírt kézi cím: ugyanaz a tünet, de a cím Configured típusú.",
            "Hiányzó `switchport port-security`: a többi sor beállítás marad, védelem nélkül."
          ]
        ]
      },
      {
        "cim": "A hibakeresés sorrendje",
        "szoveg": [
          "Először: letiltott-e a port (`show interfaces status err-disabled`)? Utána: milyen címet vár (`show port-security address`), és mit látott utoljára (`show port-security interface …`). Végül javítás, `shutdown`, `no shutdown`, próba."
        ]
      },
      {
        "cim": "Ellenőrző parancsok",
        "szoveg": [
          [
            "`show port-security`: portonként a maximum, a jelenlegi címek és a sértések száma.",
            "`show port-security interface fastEthernet 0/1`: állapot (Secure-up, Secure-shutdown), mód, utolsó forráscím.",
            "`show port-security address`: a biztonságos MAC-címek és típusuk.",
            "`show interfaces status err-disabled`: a hiba miatt letiltott portok."
          ]
        ]
      }
    ],
    "gyartok": {
      "mikrotik": {
        "gyarto": "mikrotik",
        "leiras": [
          "Egy kolléga levédte az iroda MikroTik switchének portjait, azóta panaszkodnak: PC1 és PC2 nem éri el a szervert. PC3 portja pedig valójában nincs védve.",
          "Az elvárás: mindhárom PC portján csak a saját gép forgalmazhasson, és mindhárom érje el a szervert.",
          "Nézd meg a host táblát és a bridge-szűrőt, és vesd össze a címtervvel."
        ],
        "lepesek": [
          {
            "cel": "Próbáld ki a panaszt PC1-ről és PC2-ről.",
            "parancsok": "PC1: `ping 192.168.{V}.100`; PC2: `ping 192.168.{V}.100`",
            "tippek": [
              "Itt nincs letiltott port: a forgalom csendben vész el."
            ]
          },
          {
            "cel": "Nézd meg a szűrőszabályokat és a host táblát.",
            "parancsok": "SW1: `/interface bridge filter print`, `/interface bridge host print`",
            "tippek": [
              "Figyeld a címeket, a portokat és az X (letiltva) jelzést."
            ]
          },
          {
            "cel": "Az ether1 port host-sora és szűrője egy régi gép címét tartalmazza. Javítsd mindkettőt.",
            "parancsok": "SW1: `/interface bridge host remove [find mac-address=02:00:00:00:0A:09]`, `/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:01`, `/interface bridge filter set [find in-interface=ether1] src-mac-address=!02:00:00:00:0A:01/FF:FF:FF:FF:FF:FF`",
            "tippek": [
              "A szűrőnél ne felejtsd el a `!` jelet."
            ]
          },
          {
            "cel": "PC2 host-sora rossz portra mutat. Javítsd.",
            "parancsok": "SW1: `/interface bridge host remove [find mac-address=02:00:00:00:0A:02]`, `/interface bridge host add bridge=bridge interface=ether2 mac-address=02:00:00:00:0A:02`",
            "tippek": [
              "A statikus sor a megadott portra küldi a PC2-nek szánt kereteket."
            ]
          },
          {
            "cel": "PC3 szűrője le van tiltva. Kapcsold be.",
            "parancsok": "SW1: `/interface bridge filter enable [find in-interface=ether3]`",
            "tippek": [
              "A letiltott szabály előtt X áll a listában."
            ]
          },
          {
            "cel": "Ellenőrizd mindhárom gépről a szerver elérését.",
            "parancsok": "PC1, PC2, PC3: `ping 192.168.{V}.100`",
            "tippek": [
              "Mindhárom pingnek mennie kell."
            ]
          }
        ],
        "bemutato": [
          {
            "hol": "terminal",
            "eszkoz": "PC1",
            "szoveg": "PC1-en: `ping 192.168.{V}.100`.",
            "miert": "A ping nem megy: a tünet.",
            "be": [
              "ping 192.168.{V}.100"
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
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en: `/interface bridge filter print`.",
            "miert": "Az ether1 szabályában régi cím áll, az ether3 szabálya le van tiltva.",
            "be": [
              "/interface bridge filter print"
            ],
            "kesz": {
              "tipus": "parancs",
              "eszkoz": "SW1",
              "szavak": [
                "/interface",
                "bridge",
                "filter",
                "print"
              ]
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en: `/interface bridge host print`.",
            "miert": "PC2 címe az ether4 portra van kötve.",
            "be": [
              "/interface bridge host print"
            ],
            "kesz": {
              "tipus": "parancs",
              "eszkoz": "SW1",
              "szavak": [
                "/interface",
                "bridge",
                "host",
                "print"
              ]
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en javítsd az ether1 host-sorát és szűrőjét PC1 címére.",
            "miert": "A host-sor és a szűrő is a mostani gépé lesz.",
            "be": [
              "/interface bridge host remove [find mac-address=02:00:00:00:0A:09]",
              "/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:01",
              "/interface bridge filter set [find in-interface=ether1] src-mac-address=!02:00:00:00:0A:01/FF:FF:FF:FF:FF:FF"
            ],
            "kesz": {
              "tipus": "mt-hidszuro",
              "eszkoz": "SW1",
              "port": "ether1",
              "pc": "PC1"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en tedd PC2 host-sorát az ether2 portra.",
            "miert": "A PC2-nek szánt keretek megint jó helyre mennek.",
            "be": [
              "/interface bridge host remove [find mac-address=02:00:00:00:0A:02]",
              "/interface bridge host add bridge=bridge interface=ether2 mac-address=02:00:00:00:0A:02"
            ],
            "kesz": {
              "tipus": "mt-rogzites",
              "eszkoz": "SW1",
              "port": "ether2",
              "pc": "PC2"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en: `/interface bridge filter enable [find in-interface=ether3]`.",
            "miert": "PC3 portja is védett lesz.",
            "be": [
              "/interface bridge filter enable [find in-interface=ether3]"
            ],
            "kesz": {
              "tipus": "mt-hidszuro",
              "eszkoz": "SW1",
              "port": "ether3",
              "pc": "PC3"
            }
          },
          {
            "hol": "ellenorzes",
            "szoveg": "Kész! Nyomd meg az Ellenőrzés gombot.",
            "miert": "Az ellenőrzés a három port védelmét és a három pinget nézi.",
            "kesz": {
              "tipus": "ellenorzes"
            }
          }
        ],
        "cimterv": [
          {
            "eszkoz": "PC1",
            "ip": "192.168.{V}.11",
            "maszk": "255.255.255.0",
            "mac": "0200.0000.0a01",
            "hova": "SW1 ether1"
          },
          {
            "eszkoz": "PC2",
            "ip": "192.168.{V}.12",
            "maszk": "255.255.255.0",
            "mac": "0200.0000.0a02",
            "hova": "SW1 ether2"
          },
          {
            "eszkoz": "PC3",
            "ip": "192.168.{V}.13",
            "maszk": "255.255.255.0",
            "mac": "0200.0000.0a03",
            "hova": "SW1 ether3"
          },
          {
            "eszkoz": "SRV",
            "ip": "192.168.{V}.100",
            "maszk": "255.255.255.0",
            "mac": "0200.0000.0a64",
            "hova": "SW1 ether24"
          }
        ],
        "topologia": {
          "meret": {
            "szel": 760,
            "mag": 420
          },
          "eszkozok": [
            {
              "nev": "SW1",
              "tipus": "switch",
              "x": 330,
              "y": 70
            },
            {
              "nev": "PC1",
              "tipus": "pc",
              "x": 30,
              "y": 270
            },
            {
              "nev": "PC2",
              "tipus": "pc",
              "x": 230,
              "y": 270
            },
            {
              "nev": "PC3",
              "tipus": "pc",
              "x": 430,
              "y": 270
            },
            {
              "nev": "SRV",
              "tipus": "pc",
              "x": 630,
              "y": 270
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
              "SW1",
              "ether3",
              "PC3",
              "FastEthernet0"
            ],
            [
              "SW1",
              "ether24",
              "SRV",
              "FastEthernet0"
            ]
          ]
        },
        "kiindulo": {
          "PC1": {
            "ip": "192.168.{V}.11",
            "maszk": "255.255.255.0",
            "mac": "020000000a01"
          },
          "PC2": {
            "ip": "192.168.{V}.12",
            "maszk": "255.255.255.0",
            "mac": "020000000a02"
          },
          "PC3": {
            "ip": "192.168.{V}.13",
            "maszk": "255.255.255.0",
            "mac": "020000000a03"
          },
          "SRV": {
            "ip": "192.168.{V}.100",
            "maszk": "255.255.255.0",
            "mac": "020000000a64"
          },
          "SW1": {
            "parancsok": [
              "/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:09",
              "/interface bridge port set [find interface=ether1] learn=no unknown-unicast-flood=no",
              "/interface bridge filter add chain=forward in-interface=ether1 src-mac-address=!02:00:00:00:0A:09/FF:FF:FF:FF:FF:FF action=drop comment=\"PC1 csak\"",
              "/interface bridge host add bridge=bridge interface=ether4 mac-address=02:00:00:00:0A:02",
              "/interface bridge port set [find interface=ether2] learn=no unknown-unicast-flood=no",
              "/interface bridge filter add chain=forward in-interface=ether2 src-mac-address=!02:00:00:00:0A:02/FF:FF:FF:FF:FF:FF action=drop comment=\"PC2 csak\"",
              "/interface bridge host add bridge=bridge interface=ether3 mac-address=02:00:00:00:0A:03",
              "/interface bridge port set [find interface=ether3] learn=no unknown-unicast-flood=no",
              "/interface bridge filter add chain=forward in-interface=ether3 src-mac-address=!02:00:00:00:0A:03/FF:FF:FF:FF:FF:FF action=drop comment=\"PC3 csak\" disabled=yes"
            ]
          }
        },
        "celok": [
          {
            "tipus": "mt-rogzites",
            "eszkoz": "SW1",
            "port": "ether1",
            "pc": "PC1",
            "szoveg": "SW1 ether1: PC1 címe rögzítve"
          },
          {
            "tipus": "mt-hidszuro",
            "eszkoz": "SW1",
            "port": "ether1",
            "pc": "PC1",
            "szoveg": "SW1 ether1: csak PC1 forgalmazhat"
          },
          {
            "tipus": "mt-rogzites",
            "eszkoz": "SW1",
            "port": "ether2",
            "pc": "PC2",
            "szoveg": "SW1 ether2: PC2 címe rögzítve"
          },
          {
            "tipus": "mt-hidszuro",
            "eszkoz": "SW1",
            "port": "ether2",
            "pc": "PC2",
            "szoveg": "SW1 ether2: csak PC2 forgalmazhat"
          },
          {
            "tipus": "mt-rogzites",
            "eszkoz": "SW1",
            "port": "ether3",
            "pc": "PC3",
            "szoveg": "SW1 ether3: PC3 címe rögzítve"
          },
          {
            "tipus": "mt-hidszuro",
            "eszkoz": "SW1",
            "port": "ether3",
            "pc": "PC3",
            "szoveg": "SW1 ether3: csak PC3 forgalmazhat"
          },
          {
            "tipus": "ping",
            "honnan": "PC1",
            "cel": "SRV",
            "vart": true,
            "szoveg": "Ping PC1 → SRV megy"
          },
          {
            "tipus": "ping",
            "honnan": "PC2",
            "cel": "SRV",
            "vart": true,
            "szoveg": "Ping PC2 → SRV megy"
          },
          {
            "tipus": "ping",
            "honnan": "PC3",
            "cel": "SRV",
            "vart": true,
            "szoveg": "Ping PC3 → SRV megy"
          }
        ],
        "magyarazat": [
          {
            "cim": "Miért más a MikroTik?",
            "szoveg": [
              "A RouterOS-ben nincs a Ciscóéhoz hasonló „port security” kapcsoló: nincs portonkénti MAC-darabszám, err-disabled állapot és aging sem. Ugyanazt a célt (a porton csak a megadott gép forgalmazzon) több beállításból rakjuk össze.",
              [
                "Statikus host-sor: a switch mindig erre a portra küldi a gépnek szóló kereteket.",
                "`learn=no`: a porton nem tanul új címet.",
                "`unknown-unicast-flood=no`: ismeretlen célú keretet nem küld ki a portra.",
                "Bridge-szűrő: a megadott címen kívül mindent eldob, ami a portról jön. Valójában ez állítja meg az idegen gépet."
              ]
            ]
          },
          {
            "cim": "Mire figyelj?",
            "szoveg": [
              [
                "A statikus host-sor egymagában NEM zár ki senkit.",
                "A `learn=no` sem biztonsági funkció egymagában.",
                "A bridge-szűrő a switch processzorán fut: valódi eszközön lassíthat (a hardveres gyorsítás nem érvényesül)."
              ],
              "Ellenőrzés: `/interface bridge filter print stats` (hány keretet dobott el), `/interface bridge host print`, `/interface bridge port print detail`."
            ]
          },
          {
            "cim": "Cisco megfelelő",
            "szoveg": [
              "`switchport port-security`, `switchport port-security mac-address`, `violation`: egy parancscsoport. A sértést a Cisco számolja és naplózza, MikroTiken a szűrőszabály számlálója mutatja."
            ]
          }
        ]
      }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
