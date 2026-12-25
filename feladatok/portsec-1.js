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
