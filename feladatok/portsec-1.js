/*
 * Haloszim feladat: Port security alapok (portsec-1), Cisco és MikroTik változattal
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    "azon": "portsec-1",
    "tipus": "Port security",
    "cim": "Port security alapok: sticky és kézi MAC-cím",
    "szint": "kezdő",
    "valtozok": {
      "V": {
        "tipus": "szam",
        "alap": 10,
        "min": 2,
        "max": 250
      }
    },
    "leiras": [
      "Egy iroda switchére két PC és egy szerver csatlakozik. Jelenleg bárki bedughat bármilyen eszközt a fali aljzatba, és azonnal a hálózaton van.",
      "Védd le a két PC portját: PC1 portján a switch tanulja meg és jegyezze is fel a gép MAC-címét (sticky), PC2 portján te add meg kézzel. Sértés esetén a port tiltódjon le (ez a gyári viselkedés).",
      "Ezután próbáld ki egy idegen eszközzel (a PC-n a „mac-csere” szimulátor-paranccsal), majd hozd vissza a letiltott portot."
    ],
    "lepesek": [
      {
        "cel": "Próbáld ki a hálózatot: PC1-ről indíts pinget a szerverre.",
        "parancsok": "PC1: `ping 192.168.{V}.100`",
        "tippek": [
          "Ha ez megy, a kiinduló hálózat rendben van."
        ]
      },
      {
        "cel": "Kapcsold be a port securityt PC1 portján. A portot előbb rögzített (access) módba kell állítani.",
        "parancsok": "SW1: `interface fastEthernet 0/1`, `switchport mode access`, `switchport port-security`",
        "tippek": [
          "A gyári „dynamic” módú porton a switch visszautasítja a parancsot."
        ]
      },
      {
        "cel": "Kérd, hogy a megtanult MAC-cím kerüljön be a futó konfigurációba (sticky).",
        "parancsok": "SW1: `switchport port-security mac-address sticky`",
        "tippek": [
          "A sticky címet a mentés (copy running-config startup-config) teszi maradandóvá."
        ]
      },
      {
        "cel": "Küldj forgalmat PC1-ről, majd nézd meg a biztonságos címeket a switchen.",
        "parancsok": "PC1: `ping 192.168.{V}.100`; SW1: `show port-security address`",
        "tippek": [
          "A switch csak forgalomból tud címet tanulni."
        ]
      },
      {
        "cel": "PC2 portján is kapcsold be a védelmet, és add meg kézzel PC2 MAC-címét.",
        "parancsok": "SW1: `interface fastEthernet 0/2`, `switchport mode access`, `switchport port-security`, `switchport port-security mac-address 0200.0000.0a02`",
        "tippek": [
          "PC2 címe a címtervben és az `ipconfig /all` kimenetében is látszik."
        ]
      },
      {
        "cel": "Játssz idegen eszközt PC1 helyén: változtasd meg a gép MAC-címét, és pingelj.",
        "parancsok": "PC1: `mac-csere 0200.0000.0099`, `ping 192.168.{V}.100`",
        "tippek": [
          "A maximum 1 cím, a második címre a port letiltódik."
        ]
      },
      {
        "cel": "Nézd meg a switchen, melyik port tiltódott le és miért.",
        "parancsok": "SW1: `show interfaces status err-disabled`, `show port-security interface fastEthernet 0/1`",
        "tippek": [
          "Az állapot „Secure-shutdown”, a sértésszámláló 1."
        ]
      },
      {
        "cel": "Tedd vissza a saját gépet (eredeti MAC-cím), majd kapcsold vissza a portot.",
        "parancsok": "PC1: `mac-csere vissza`; SW1: `interface fastEthernet 0/1`, `shutdown`, `no shutdown`",
        "tippek": [
          "Egy letiltott porton a `no shutdown` egymagában nem elég: előbb `shutdown` kell."
        ]
      }
    ],
    "bemutato": [
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1 parancssorában: `ping 192.168.{V}.100`.",
        "miert": "Kiindulásként minden működik.",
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
        "szoveg": "SW1-en a Fa0/1 porton: `switchport mode access`, majd `switchport port-security`.",
        "miert": "Port security csak rögzített módú porton kapcsolható be.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/1",
          "switchport mode access",
          "switchport port-security",
          "end"
        ],
        "kesz": {
          "tipus": "portsec",
          "eszkoz": "SW1",
          "port": "FastEthernet0/1"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "Ugyanitt: `switchport port-security mac-address sticky`.",
        "miert": "A megtanult cím bekerül a konfigurációba.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/1",
          "switchport port-security mac-address sticky",
          "end"
        ],
        "kesz": {
          "tipus": "portsec",
          "eszkoz": "SW1",
          "port": "FastEthernet0/1",
          "sticky": true
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1-ről: `ping 192.168.{V}.100`.",
        "miert": "A forgalomból a switch megtanulja PC1 címét.",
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
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en: `show port-security address`.",
        "miert": "A cím SecureSticky típusú.",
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
        "szoveg": "SW1-en a Fa0/2 porton kapcsold be a védelmet, és add meg PC2 címét: `switchport port-security mac-address 0200.0000.0a02`.",
        "miert": "Kézi (configured) cím: a switch nem tanul, te mondod meg.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/2",
          "switchport mode access",
          "switchport port-security",
          "switchport port-security mac-address 0200.0000.0a02",
          "end"
        ],
        "kesz": {
          "tipus": "portsec-cim",
          "eszkoz": "SW1",
          "port": "FastEthernet0/2",
          "pc": "PC2"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1-en: `mac-csere 0200.0000.0099`, majd `ping 192.168.{V}.100`.",
        "miert": "Idegen MAC-cím a védett porton: sértés.",
        "be": [
          "mac-csere 0200.0000.0099",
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
        "eszkoz": "SW1",
        "szoveg": "SW1-en: `show interfaces status err-disabled`.",
        "miert": "A port err-disabled, ok: psecure-violation.",
        "be": [
          "enable",
          "show interfaces status err-disabled"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "SW1",
          "szavak": [
            "show",
            "interfaces",
            "status",
            "err-disabled"
          ]
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1-en: `mac-csere vissza`.",
        "miert": "Előbb az idegen eszközt kell eltávolítani.",
        "be": [
          "mac-csere vissza"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "PC1",
          "szavak": [
            "mac-csere",
            "vissza"
          ]
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en a Fa0/1 porton: `shutdown`, majd `no shutdown`.",
        "miert": "Így áll helyre egy err-disabled port.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/1",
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
        "hol": "ellenorzes",
        "szoveg": "Kész! Nyomd meg az Ellenőrzés gombot.",
        "miert": "Az ellenőrzés a beállításokat, a sértést és a működést nézi.",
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
          "nev": "SRV",
          "tipus": "pc",
          "x": 430,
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
          "interface fastEthernet 0/24",
          "switchport access vlan {V}",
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
        "sticky": true,
        "max": 1,
        "mod": "shutdown",
        "szoveg": "SW1 Fa0/1: port security sticky tanulással"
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
        "mod": "shutdown",
        "szoveg": "SW1 Fa0/2: port security bekapcsolva"
      },
      {
        "tipus": "portsec-cim",
        "eszkoz": "SW1",
        "port": "FastEthernet0/2",
        "pc": "PC2",
        "szoveg": "SW1 Fa0/2: PC2 címe biztonságos cím"
      },
      {
        "tipus": "portsec-sertes",
        "eszkoz": "SW1",
        "port": "FastEthernet0/1",
        "szoveg": "Kipróbáltad a védelmet idegen eszközzel PC1 portján"
      },
      {
        "tipus": "link",
        "eszkoz": "SW1",
        "port": "FastEthernet0/1",
        "szoveg": "SW1 Fa0/1: a port újra működik"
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
      }
    ],
    "magyarazat": [
      {
        "cim": "Mit véd a port security?",
        "szoveg": [
          "Megszabja, hány és melyik MAC-cím forgalmazhat egy access porton. Így nem lehet észrevétlenül idegen eszközt bedugni, és a MAC-tábla elárasztása sem megy át.",
          "Gyári értékek bekapcsoláskor: legfeljebb 1 cím, violation shutdown."
        ]
      },
      {
        "cim": "Háromféle biztonságos cím",
        "szoveg": [
          [
            "Configured (kézi): te adod meg, a konfigurációban marad.",
            "Sticky: a switch tanulja, és beírja a futó konfigurációba; mentés után újraindítás után is él.",
            "Dynamic: a switch tanulja, de a link leesésekor vagy újraindításkor elvész."
          ]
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
          "Egy iroda MikroTik switchére (CRS326) két PC és egy szerver csatlakozik. Jelenleg bárki bedughat bármilyen eszközt a fali aljzatba.",
          "Érd el, hogy PC1 portján (ether1) csak PC1 forgalmazhasson. A RouterOS-ben nincs „port security” kapcsoló: statikus host-sorból, a tanulás kikapcsolásából és bridge-szűrőből rakd össze.",
          "Végül próbáld ki idegen eszközzel (a PC-n a „mac-csere” szimulátor-paranccsal)."
        ],
        "lepesek": [
          {
            "cel": "Próbáld ki a hálózatot: PC1-ről indíts pinget a szerverre.",
            "parancsok": "PC1: `ping 192.168.{V}.100`",
            "tippek": [
              "Ha ez megy, a kiinduló hálózat rendben van."
            ]
          },
          {
            "cel": "Rögzítsd PC1 MAC-címét az ether1 portra statikus host-sorral.",
            "parancsok": "SW1: `/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:01`",
            "tippek": [
              "PC1 címe a címtervben látszik; RouterOS-ben kettőspontos alakban kell megadni."
            ]
          },
          {
            "cel": "Kapcsold ki a porton a tanulást és az ismeretlen célú keretek kiküldését.",
            "parancsok": "SW1: `/interface bridge port set [find interface=ether1] learn=no unknown-unicast-flood=no`",
            "tippek": [
              "A `/interface bridge port print detail` mutatja a két beállítást."
            ]
          },
          {
            "cel": "Vegyél fel bridge-szűrőt: az ether1 porton PC1 címén kívül minden dobódjon el.",
            "parancsok": "SW1: `/interface bridge filter add chain=forward in-interface=ether1 src-mac-address=!02:00:00:00:0A:01/FF:FF:FF:FF:FF:FF action=drop comment=\"PC1 csak\"`",
            "tippek": [
              "A `!` azt jelenti: minden, ami NEM ez a cím.",
              "A lánc forward (portról portra menő forgalom)."
            ]
          },
          {
            "cel": "Játssz idegen eszközt: változtasd meg PC1 MAC-címét, és pingelj.",
            "parancsok": "PC1: `mac-csere 0200.0000.0099`, `ping 192.168.{V}.100`",
            "tippek": [
              "A ping most nem mehet át."
            ]
          },
          {
            "cel": "Nézd meg, hány keretet dobott el a szabály.",
            "parancsok": "SW1: `/interface bridge filter print stats`",
            "tippek": [
              "A PACKETS oszlop nő, ha idegen próbálkozik."
            ]
          },
          {
            "cel": "Tedd vissza a saját gépet, és ellenőrizd, hogy megint működik.",
            "parancsok": "PC1: `mac-csere vissza`, `ping 192.168.{V}.100`",
            "tippek": [
              "Itt nincs err-disabled állapot: a port végig fent maradt."
            ]
          }
        ],
        "bemutato": [
          {
            "hol": "terminal",
            "eszkoz": "PC1",
            "szoveg": "PC1 parancssorában: `ping 192.168.{V}.100`.",
            "miert": "Kiindulásként minden működik.",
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
            "szoveg": "SW1-en: `/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:01`.",
            "miert": "A switch így mindig az ether1 felé küldi PC1 kereteit.",
            "be": [
              "/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:01"
            ],
            "kesz": {
              "tipus": "parancs",
              "eszkoz": "SW1",
              "szavak": [
                "/interface",
                "bridge",
                "host",
                "add"
              ]
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en: `/interface bridge port set [find interface=ether1] learn=no unknown-unicast-flood=no`.",
            "miert": "A porton nem tanul új címet, és ismeretlen célú keretet sem kap.",
            "be": [
              "/interface bridge port set [find interface=ether1] learn=no unknown-unicast-flood=no"
            ],
            "kesz": {
              "tipus": "mt-rogzites",
              "eszkoz": "SW1",
              "port": "ether1",
              "pc": "PC1"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en: `/interface bridge filter add chain=forward in-interface=ether1 src-mac-address=!02:00:00:00:0A:01/FF:FF:FF:FF:FF:FF action=drop comment=\"PC1 csak\"`.",
            "miert": "Ez dobja el az idegen gép forgalmát.",
            "be": [
              "/interface bridge filter add chain=forward in-interface=ether1 src-mac-address=!02:00:00:00:0A:01/FF:FF:FF:FF:FF:FF action=drop comment=\"PC1 csak\""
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
            "eszkoz": "PC1",
            "szoveg": "PC1-en: `mac-csere 0200.0000.0099`, majd `ping 192.168.{V}.100`.",
            "miert": "Idegen cím: a szűrő eldobja.",
            "be": [
              "mac-csere 0200.0000.0099",
              "ping 192.168.{V}.100"
            ],
            "kesz": {
              "tipus": "mt-hidszuro",
              "eszkoz": "SW1",
              "port": "ether1",
              "pc": "PC1",
              "talalat": true
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en: `/interface bridge filter print stats`.",
            "miert": "Látszik az eldobott keretek száma.",
            "be": [
              "/interface bridge filter print stats"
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
            "eszkoz": "PC1",
            "szoveg": "PC1-en: `mac-csere vissza`.",
            "miert": "A saját gép megint forgalmazhat; a port végig fent maradt.",
            "be": [
              "mac-csere vissza"
            ],
            "kesz": {
              "tipus": "parancs",
              "eszkoz": "PC1",
              "szavak": [
                "mac-csere",
                "vissza"
              ]
            }
          },
          {
            "hol": "ellenorzes",
            "szoveg": "Kész! Nyomd meg az Ellenőrzés gombot.",
            "miert": "Az ellenőrzés a host-sort, a portbeállítást, a szűrőt és a pinget nézi.",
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
              "nev": "SRV",
              "tipus": "pc",
              "x": 430,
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
          "SRV": {
            "ip": "192.168.{V}.100",
            "maszk": "255.255.255.0",
            "mac": "020000000a64"
          },
          "SW1": {}
        },
        "celok": [
          {
            "tipus": "mt-rogzites",
            "eszkoz": "SW1",
            "port": "ether1",
            "pc": "PC1",
            "szoveg": "SW1 ether1: PC1 címe rögzítve, tanulás kikapcsolva"
          },
          {
            "tipus": "mt-hidszuro",
            "eszkoz": "SW1",
            "port": "ether1",
            "pc": "PC1",
            "talalat": true,
            "szoveg": "SW1 ether1: csak PC1 forgalmazhat, és ezt ki is próbáltad"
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
  var f = g.HaloszimFeladatok.filter(function (x) { return x.azon === 'portsec-1'; })[0];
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

  var p0 = psc('ge-0/0/0', { max: 1, mod: 'shutdown', sticky: true }), p1 = psc('ge-0/0/1', { max: 1, mod: 'shutdown' });
  var link = { tipus: 'link', eszkoz: 'SW1', port: 'ge-0/0/0' };
  L('Próbáld ki a hálózatot: PC1-ről indíts pinget a szerverre.', 'Előbb nézzük, hogy védelem nélkül minden megy.', 'Ez a kiindulási állapot.',
    [['PC1', ['ping 192.168.{V}.100'], P('PC1', 'ping')]]);
  L('SW1 ge-0/0/0 portján engedj legfeljebb egy MAC-címet, sértéskor záródjon le a port, és a tanult cím maradjon meg.',
    'A `switch-options interface ge-0/0/0.0` ágban: `interface-mac-limit 1 packet-action shutdown` és `persistent-learning`.',
    'Ez a Juniper megfelelője a port securitynek; a persistent-learning a Cisco sticky tanulása.',
    [['SW1', konf(korlat('ge-0/0/0', 1, 'shutdown').concat([SO + 'ge-0/0/0.0 persistent-learning'])), p0]]);
  L('PC1-ről pingelj újra, hogy a switch megtanulja és megjegyezze a címét.', 'A tanult cím a MAC-táblában `P` jelzést kap.', 'Az első keretből tanul a switch.',
    [['PC1', ['ping 192.168.{V}.100'], cim('ge-0/0/0', 'PC1')]]);
  L('PC2 portján (ge-0/0/1) ugyanígy egy cím legyen, de PC2 MAC-címét kézzel vedd fel.',
    'A statikus cím a VLAN alatt van: `vlans IRODA switch-options interface ge-0/0/1.0 static-mac …`.',
    'A kézzel felvett cím nem tanulás útján kerül be.',
    [['SW1', konf(korlat('ge-0/0/1', 1, 'shutdown').concat([statik('ge-0/0/1', '02:00:00:00:0a:02')])), cim('ge-0/0/1', 'PC2')]]);
  L('Játssz idegen eszközt: változtasd meg PC1 MAC-címét, és pingelj.', 'A `mac-csere` a szimulátor saját parancsa.', 'A port az idegen címtől lezár.',
    [['PC1', ['mac-csere 0200.0000.0099', 'ping 192.168.{V}.100'], sertes('ge-0/0/0')]]);
  L('Nézd meg a lezárt portot.', '`show interfaces ge-0/0/0` – a link Down.', 'A shutdown művelet a portot kapcsolja le.',
    [['SW1', ['show interfaces ge-0/0/0'], P('SW1', 'show interfaces ge-0/0/0')]]);
  L('Tedd vissza a saját gépet, és kapcsold vissza a portot.', '`clear ethernet-switching recovery-timeout interface ge-0/0/0.0`.',
    'A lezárt port magától csak akkor jön vissza, ha recovery-timeout van beállítva.',
    [['PC1', ['mac-csere vissza'], P('PC1', 'mac-csere vissza')], ['SW1', ['clear ethernet-switching recovery-timeout interface ge-0/0/0.0'], link]]);
  L('Ellenőrizd pinggel, hogy PC2 eléri a szervert, majd nyomd meg az Ellenőrzés gombot.', 'Ha nem megy, nézd meg a MAC-táblát.', 'A védelem a saját gépet nem zavarja.',
    [['PC2', ['ping 192.168.{V}.100'], P('PC2', 'ping')]]);
  kesz(MAP, {
    leiras: ['Egy iroda Juniper switchére (SW1) két PC és egy szerver csatlakozik. Jelenleg bárki bedughat bármilyen eszközt a fali aljzatba.',
      'Érd el, hogy a PC1 és PC2 portján csak egy-egy MAC-cím forgalmazhasson, és idegen eszköznél a port záródjon le. Junoson ezt MAC-korlátnak (MAC limiting) hívják.',
      'Végül próbáld ki idegen eszközzel (a PC-n a mac-csere szimulátor-paranccsal).'],
    kiindulo: Object.assign(kiind(['PC1', 'PC2', 'SRV']), { SW1: { parancsok: portok(['ge-0/0/0', 'ge-0/0/1', 'ge-0/0/23']) } }),
    celok: [G(p0, 'SW1 ge-0/0/0: MAC-korlát 1, lezárás, persistent-learning'), G(cim('ge-0/0/0', 'PC1'), 'SW1 ge-0/0/0: PC1 címe a port biztonságos címe'),
      G(p1, 'SW1 ge-0/0/1: MAC-korlát 1, lezárás'), G(cim('ge-0/0/1', 'PC2'), 'SW1 ge-0/0/1: PC2 címe a port biztonságos címe'),
      G(sertes('ge-0/0/0'), 'SW1 ge-0/0/0: a védelmet kipróbáltad'), G(link, 'SW1 ge-0/0/0: a port újra él'), ping('PC1'), ping('PC2')],
  });
}(typeof window !== 'undefined' ? window : globalThis));
