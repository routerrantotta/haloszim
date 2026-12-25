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

/* Juniper (Junos-szerű) változat. */
(function (g) {
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'portsec-gyak'; })[0];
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
      var hosszu = d[1].replace(/^Fa(?=\d)/, 'FastEthernet').replace(/^Gi(?=\d)/, 'GigabitEthernet');
      return map[d[0]] && map[d[0]][hosszu] ? Object.assign({}, s, { hova: d[0] + ' ' + map[d[0]][hosszu] })
        : Object.assign({}, s, { hova: s.hova.replace('Gi0/1', 'ge-0/0/23') }, s.interfesz === 'G0/0/0' ? { interfesz: 'ge-0/0/0' } : {});
    });
  }
  function kesz(map, tobbi) {
    demo.push({ hol: 'ellenorzes', szoveg: 'Nyomd meg az Ellenőrzés gombot.', miert: 'Az ellenőrzés valódi pingekkel vizsgálja a hálózatot.', kesz: { tipus: 'ellenorzes' } });
    var v = { lepesek: lepesek, bemutato: demo, topologia: topo(map) };
    if (f.cimterv) v.cimterv = cimterv(map);
    f.gyartok = Object.assign({}, f.gyartok, { juniper: Object.assign(v, tobbi) });
  }

  var SWP = { 'FastEthernet0/1': 'ge-0/0/0', 'FastEthernet0/2': 'ge-0/0/1', 'FastEthernet0/3': 'ge-0/0/2', 'FastEthernet0/4': 'ge-0/0/3',
    'FastEthernet0/24': 'ge-0/0/23', 'GigabitEthernet0/1': 'ge-0/0/23', 'FastEthernet0/5': 'ge-0/0/4' };
  var MAP = { SW1: SWP, R1: { 'GigabitEthernet0/0/0': 'ge-0/0/0' } };
  var vl = 'set vlans IRODA vlan-id {V}';
  function portok(lista) { var r = [vl]; lista.forEach(function (p) { r = r.concat(acc(p, 'IRODA')); }); return r; }
  var SO = 'set switch-options interface ';
  function korlat(p, n, mit) { return [SO + p + '.0 interface-mac-limit ' + n + ' packet-action ' + mit]; }
  var SM = 'vlans IRODA switch-options interface ';
  function statik(p, mac) { return 'set ' + SM + p + '.0 static-mac ' + mac; }
  function psc(p, o) { return Object.assign({ tipus: 'portsec', eszkoz: 'SW1', port: p }, o); }
  function cim(p, pc) { return { tipus: 'portsec-cim', eszkoz: 'SW1', port: p, pc: pc }; }
  function sertes(p) { return { tipus: 'portsec-sertes', eszkoz: 'SW1', port: p }; }
  function ping(pc) { return { tipus: 'ping', honnan: pc, cel: 'SRV', vart: true, szoveg: 'Ping ' + pc + ' → SRV megy' }; }
  var DS = 'vlans IRODA forwarding-options dhcp-security';
  var TR = 'set ' + DS + ' group MEGBIZHATO ';
  function kiind(nevek) { var o = {}; nevek.forEach(function (n) { o[n] = f.kiindulo[n]; }); return o; }
  var R1 = { parancsok: ['set interfaces ge-0/0/0 unit 0 family inet address 192.168.{V}.1/24',
    'set access address-assignment pool LAN family inet network 192.168.{V}.0/24',
    'set access address-assignment pool LAN family inet range IRODA low 192.168.{V}.101',
    'set access address-assignment pool LAN family inet range IRODA high 192.168.{V}.199',
    'set access address-assignment pool LAN family inet dhcp-attributes router 192.168.{V}.1',
    'set system services dhcp-local-server group LAN interface ge-0/0/0.0'] };
  var lanport = portok(['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2', 'ge-0/0/3', 'ge-0/0/23']);
  var nemTrust = ['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2', 'ge-0/0/3'];
  var trust = { tipus: 'trust', eszkoz: 'SW1', port: 'ge-0/0/23', nem: nemTrust };
  var snooping = { tipus: 'snooping', eszkoz: 'SW1', vlan: '{V}' };
  var daiBe = { tipus: 'dai-be', eszkoz: 'SW1', vlan: '{V}' };
  var dacl = { tipus: 'dai-acl', eszkoz: 'SW1', vlan: '{V}', ip: '192.168.{V}.5', pc: 'SRV' };
  var tiszta = { tipus: 'arp-tiszta', eszkoz: 'R1', ip: '192.168.{V}.101', pc: 'TAMADO' };
  function dh(pc) { return { tipus: 'dhcp-kliens', eszkoz: pc, halozat: '192.168.{V}.0', maszk: '255.255.255.0', atjaro: '192.168.{V}.1' }; }
  function gw(pc) { return { tipus: 'ping', honnan: pc, ip: '192.168.{V}.1', vart: true, db: 2, szoveg: 'Ping ' + pc + ' → átjáró megy' }; }

  var p = function (i) { return psc('ge-0/0/' + i, { max: 1 }); };
  var c = function (i) { return cim('ge-0/0/' + i, 'PC' + (i + 1)); };
  var torol = function (i) { return 'delete ' + SM + 'ge-0/0/' + i + '.0'; };
  L('Próbáld ki a panaszt PC1-ről és PC2-ről.', 'Egyik sem éri el a szervert.', 'Először a tünetet nézzük meg.',
    [['PC1', ['ping 192.168.{V}.100'], P('PC1', 'ping')], ['PC2', ['ping 192.168.{V}.100'], P('PC2', 'ping')]]);
  L('Nézd meg, milyen címek vannak a portokhoz kötve.', '`show configuration vlans`, és vesd össze a címtervvel.', 'A kézi MAC-címek a VLAN alatt vannak.',
    [['SW1', ['show configuration vlans'], P('SW1', 'show configuration vlans')]]);
  L('PC1 portján egy régi gép címe van. Javítsd.', 'Töröld a régi sort, majd vedd fel a jót.', 'Rossz statikus címmel a saját gép számít idegennek.',
    [['SW1', konf([torol(0), statik('ge-0/0/0', '02:00:00:00:0a:01')]), c(0)]]);
  L('PC2 portján is rossz a cím. Javítsd.', 'Ugyanaz a módszer.', 'A címet a PC ipconfig /all parancsa is megmutatja.',
    [['SW1', konf([torol(1), statik('ge-0/0/1', '02:00:00:00:0a:02')]), c(1)]]);
  L('PC3 portján nincs MAC-korlát. Tedd rá: egy cím, és PC3 címe kézzel felvéve.', '`interface-mac-limit 1 packet-action drop` és `static-mac`.',
    'Korlát nélkül a port védtelen.', [['SW1', konf(korlat('ge-0/0/2', 1, 'drop').concat([statik('ge-0/0/2', '02:00:00:00:0a:03')])), c(2)]]);
  L('Ellenőrizd a szerver elérését PC3-ról (a többiről is kipróbálhatod).', 'Mindhárom pingnek mennie kell.', 'A javítás akkor kész, ha a forgalom is átmegy.',
    [['PC3', ['ping 192.168.{V}.100'], P('PC3', 'ping')]]);
  kesz(MAP, {
    leiras: ['Egy kolléga levédte az iroda Juniper switchének portjait, azóta panaszkodnak: PC1 és PC2 nem éri el a szervert. PC3 portja pedig valójában nincs védve.',
      'Az elvárás: mindhárom PC portján csak a saját gép forgalmazhasson, és mindhárom érje el a szervert.',
      'Nézd meg a beállítást, és vesd össze a címtervvel.'],
    kiindulo: Object.assign(kiind(['PC1', 'PC2', 'PC3', 'SRV']), { SW1: { parancsok: portok(['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/2', 'ge-0/0/23']).concat(
      korlat('ge-0/0/0', 1, 'drop'), [statik('ge-0/0/0', '02:00:00:00:0a:09')], korlat('ge-0/0/1', 1, 'drop'), [statik('ge-0/0/1', '02:00:00:00:0a:20')]) } }),
    celok: [G(p(0), 'SW1 ge-0/0/0: MAC-korlát 1'), G(c(0), 'SW1 ge-0/0/0: PC1 címe'), G(p(1), 'SW1 ge-0/0/1: MAC-korlát 1'), G(c(1), 'SW1 ge-0/0/1: PC2 címe'),
      G(p(2), 'SW1 ge-0/0/2: MAC-korlát 1'), G(c(2), 'SW1 ge-0/0/2: PC3 címe'), ping('PC1'), ping('PC2'), ping('PC3')],
  });
}(typeof window !== 'undefined' ? window : globalThis));
