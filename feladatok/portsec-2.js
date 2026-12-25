/*
 * Haloszim feladat: Port security: violation módok, aging, helyreállítás (portsec-2), Cisco és MikroTik változattal
 * Egy feladat = egy fájl (a felépítés leírása: feladatok/vlan-1.js).
 */
(function (g) {
  (g.HaloszimFeladatok = g.HaloszimFeladatok || []).push({
    "azon": "portsec-2",
    "tipus": "Port security",
    "cim": "Violation módok, aging, automatikus helyreállítás",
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
      "Egy iroda három PC-jének portját kell levédened, mindegyiket más viselkedéssel.",
      "PC1 portja (Fa0/1): 2 cím engedett (IP-telefon és PC), sértéskor a switch naplózzon és számoljon, de a port maradjon fent; a megtanult címek 5 perc tétlenség után évüljenek el. PC2 portja (Fa0/2): sértéskor csendben dobjon. PC3 portja (Fa0/3): sértéskor tiltódjon le, de 30 másodperc után magától álljon helyre.",
      "Mindegyiket próbáld ki: a PC-ken a „mac-csere” és a „mac-arasztas” szimulátor-paranccsal tudsz támadást utánozni."
    ],
    "lepesek": [
      {
        "cel": "PC1 portján engedj legfeljebb 2 címet, restrict móddal, és kapcsold be a port securityt.",
        "parancsok": "SW1: `interface fastEthernet 0/1`, `switchport mode access`, `switchport port-security maximum 2`, `switchport port-security violation restrict`, `switchport port-security`",
        "tippek": [
          "A beállítások csak a `switchport port-security` sorral lépnek életbe."
        ]
      },
      {
        "cel": "Állítsd be, hogy a megtanult címek 5 perc tétlenség után évüljenek el.",
        "parancsok": "SW1: `switchport port-security aging time 5`, `switchport port-security aging type inactivity`",
        "tippek": [
          "Az „absolute” típus a tanulástól számol, az „inactivity” az utolsó forgalomtól."
        ]
      },
      {
        "cel": "Előbb küldj forgalmat PC1-ről (hogy a saját címe legyen megtanulva), aztán áraszd el a switchet kitalált címekkel.",
        "parancsok": "PC1: `ping 192.168.{V}.100`, `mac-arasztas 20`; SW1: `show port-security`",
        "tippek": [
          "Ha előbb árasztasz, a kitalált címek foglalják el a helyeket. Ekkor: `clear port-security dynamic`."
        ]
      },
      {
        "cel": "PC2 portján kapcsold be a védelmet protect móddal, majd küldj forgalmat PC2-ről.",
        "parancsok": "SW1: `interface fastEthernet 0/2`, `switchport mode access`, `switchport port-security violation protect`, `switchport port-security`; PC2: `ping 192.168.{V}.100`",
        "tippek": [
          "A protect mód a legcsendesebb: se napló, se számláló."
        ]
      },
      {
        "cel": "Próbáld ki a protect módot idegen címmel, nézd meg a számlálót, majd állítsd vissza a gépet.",
        "parancsok": "PC2: `mac-csere 0200.0000.0099`, `ping 192.168.{V}.100`; SW1: `show port-security interface fastEthernet 0/2`; PC2: `mac-csere vissza`",
        "tippek": [
          "A ping elakad, a sértésszámláló mégis 0 marad."
        ]
      },
      {
        "cel": "Kapcsold be a port security sértés utáni automatikus helyreállítást, 30 másodperces időközzel.",
        "parancsok": "SW1: `errdisable recovery cause psecure-violation`, `errdisable recovery interval 30`",
        "tippek": [
          "Ezek globális parancsok (nem interfész alatt)."
        ]
      },
      {
        "cel": "PC3 portján kapcsold be a védelmet a gyári (shutdown) móddal, majd küldj forgalmat PC3-ról.",
        "parancsok": "SW1: `interface fastEthernet 0/3`, `switchport mode access`, `switchport port-security`; PC3: `ping 192.168.{V}.100`",
        "tippek": [
          "A violation módot nem kell megadni: a shutdown az alapérték."
        ]
      },
      {
        "cel": "Okozz sértést PC3 portján, majd azonnal tedd vissza az eredeti címet.",
        "parancsok": "PC3: `mac-csere 0200.0000.0098`, `ping 192.168.{V}.100`, `mac-csere vissza`",
        "tippek": [
          "Ha az idegen eszköz marad, a helyreállítás után azonnal újra letilt."
        ]
      },
      {
        "cel": "Várj 30 másodpercet, és ellenőrizd, hogy a port magától visszajött-e.",
        "parancsok": "SW1: `show errdisable recovery`, `show port-security`; PC3: `ping 192.168.{V}.100`",
        "tippek": [
          "A konzolon a %PM-4-ERR_RECOVER üzenet jelzi a helyreállítást."
        ]
      }
    ],
    "bemutato": [
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en a Fa0/1 porton: access mód, `maximum 2`, `violation restrict`, majd `switchport port-security`.",
        "miert": "Két cím fér el, sértésnél a port fent marad.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/1",
          "switchport mode access",
          "switchport port-security maximum 2",
          "switchport port-security violation restrict",
          "switchport port-security",
          "end"
        ],
        "kesz": {
          "tipus": "portsec",
          "eszkoz": "SW1",
          "port": "FastEthernet0/1",
          "max": 2,
          "mod": "restrict"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "Ugyanitt: `switchport port-security aging time 5` és `aging type inactivity`.",
        "miert": "A tétlen címek 5 perc után törlődnek.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/1",
          "switchport port-security aging time 5",
          "switchport port-security aging type inactivity",
          "end"
        ],
        "kesz": {
          "tipus": "portsec",
          "eszkoz": "SW1",
          "port": "FastEthernet0/1",
          "aging": 5,
          "agingTipus": "inactivity"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC1",
        "szoveg": "PC1-en: `ping 192.168.{V}.100`.",
        "miert": "Előbb a saját cím tanulódjon meg.",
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
        "eszkoz": "PC1",
        "szoveg": "PC1-en: `mac-arasztas 20`.",
        "miert": "MAC flooding: az egyik kitalált cím még befér, a többi sértés.",
        "be": [
          "mac-arasztas 20"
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
        "szoveg": "SW1-en: `show port-security`.",
        "miert": "A számláló nőtt, a port fent maradt.",
        "be": [
          "enable",
          "show port-security"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "SW1",
          "szavak": [
            "show",
            "port-security"
          ]
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en a Fa0/2 porton: access mód, `violation protect`, `switchport port-security`.",
        "miert": "Sértéskor csendben eldob.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/2",
          "switchport mode access",
          "switchport port-security violation protect",
          "switchport port-security",
          "end"
        ],
        "kesz": {
          "tipus": "portsec",
          "eszkoz": "SW1",
          "port": "FastEthernet0/2",
          "mod": "protect"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC2",
        "szoveg": "PC2-n: `ping 192.168.{V}.100`.",
        "miert": "PC2 címe megtanulódik.",
        "be": [
          "ping 192.168.{V}.100"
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
        "eszkoz": "PC2",
        "szoveg": "PC2-n: `mac-csere 0200.0000.0099`, majd `ping 192.168.{V}.100`.",
        "miert": "A ping elakad, de se napló, se számláló.",
        "be": [
          "mac-csere 0200.0000.0099",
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
        "eszkoz": "PC2",
        "szoveg": "PC2-n: `mac-csere vissza`.",
        "miert": "Visszaáll a saját gép.",
        "be": [
          "mac-csere vissza"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "PC2",
          "szavak": [
            "mac-csere",
            "vissza"
          ]
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en: `errdisable recovery cause psecure-violation` és `errdisable recovery interval 30`.",
        "miert": "A letiltott port 30 mp múlva magától visszajön.",
        "be": [
          "enable",
          "configure terminal",
          "errdisable recovery cause psecure-violation",
          "errdisable recovery interval 30",
          "end"
        ],
        "kesz": {
          "tipus": "portsec-recovery",
          "eszkoz": "SW1",
          "idokoz": 30
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "SW1-en a Fa0/3 porton: access mód és `switchport port-security`.",
        "miert": "A gyári mód a shutdown.",
        "be": [
          "enable",
          "configure terminal",
          "interface fastEthernet 0/3",
          "switchport mode access",
          "switchport port-security",
          "end"
        ],
        "kesz": {
          "tipus": "portsec",
          "eszkoz": "SW1",
          "port": "FastEthernet0/3",
          "mod": "shutdown"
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
        "eszkoz": "PC3",
        "szoveg": "PC3-on: `mac-csere 0200.0000.0098`, majd `ping 192.168.{V}.100`.",
        "miert": "Sértés: a port letiltódik.",
        "be": [
          "mac-csere 0200.0000.0098",
          "ping 192.168.{V}.100"
        ],
        "kesz": {
          "tipus": "portsec-sertes",
          "eszkoz": "SW1",
          "port": "FastEthernet0/3"
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "PC3",
        "szoveg": "PC3-on: `mac-csere vissza`.",
        "miert": "Az idegen eszközt el kell venni, különben újra letilt.",
        "be": [
          "mac-csere vissza"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "PC3",
          "szavak": [
            "mac-csere",
            "vissza"
          ]
        }
      },
      {
        "hol": "terminal",
        "eszkoz": "SW1",
        "szoveg": "Várj 30 másodpercet, majd SW1-en: `show errdisable recovery`.",
        "miert": "A port magától helyreáll.",
        "be": [
          "enable",
          "show errdisable recovery"
        ],
        "kesz": {
          "tipus": "parancs",
          "eszkoz": "SW1",
          "szavak": [
            "show",
            "errdisable",
            "recovery"
          ]
        }
      },
      {
        "hol": "ellenorzes",
        "szoveg": "Kész! Nyomd meg az Ellenőrzés gombot.",
        "miert": "Az ellenőrzés a három port beállításait, a sértéseket és a működést nézi.",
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
        "max": 2,
        "mod": "restrict",
        "aging": 5,
        "agingTipus": "inactivity",
        "szoveg": "SW1 Fa0/1: 2 cím, restrict, 5 perc tétlenségi elévülés"
      },
      {
        "tipus": "portsec-sertes",
        "eszkoz": "SW1",
        "port": "FastEthernet0/1",
        "szoveg": "Fa0/1: kipróbáltad az elárasztást"
      },
      {
        "tipus": "portsec",
        "eszkoz": "SW1",
        "port": "FastEthernet0/2",
        "mod": "protect",
        "szoveg": "SW1 Fa0/2: protect mód"
      },
      {
        "tipus": "portsec-sertes",
        "eszkoz": "SW1",
        "port": "FastEthernet0/2",
        "szoveg": "Fa0/2: kipróbáltad idegen címmel"
      },
      {
        "tipus": "portsec",
        "eszkoz": "SW1",
        "port": "FastEthernet0/3",
        "mod": "shutdown",
        "szoveg": "SW1 Fa0/3: shutdown mód"
      },
      {
        "tipus": "portsec-recovery",
        "eszkoz": "SW1",
        "idokoz": 30,
        "szoveg": "Automatikus helyreállítás 30 másodperces időközzel"
      },
      {
        "tipus": "portsec-sertes",
        "eszkoz": "SW1",
        "port": "FastEthernet0/3",
        "szoveg": "Fa0/3: kipróbáltad a letiltást"
      },
      {
        "tipus": "link",
        "eszkoz": "SW1",
        "port": "FastEthernet0/3",
        "szoveg": "SW1 Fa0/3: a port újra működik"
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
        "honnan": "PC3",
        "cel": "SRV",
        "vart": true,
        "szoveg": "Ping PC3 → SRV megy"
      }
    ],
    "magyarazat": [
      {
        "cim": "A három violation mód",
        "szoveg": [
          [
            "protect: az idegen keretet eldobja, semmit nem jelez.",
            "restrict: eldobja, naplóz, és növeli a sértésszámlálót.",
            "shutdown (gyári): a portot err-disabled állapotba teszi."
          ]
        ]
      },
      {
        "cim": "Aging",
        "szoveg": [
          "Az elévülés törli a dinamikusan tanult biztonságos címeket, hogy egy gépcsere után felszabaduljon a hely. „absolute”: a tanulástól számít; „inactivity”: az utolsó forgalomtól. A sticky és a kézi címek ebben a szimulátorban nem évülnek el."
        ]
      },
      {
        "cim": "MAC flooding",
        "szoveg": [
          "A támadó rengeteg kitalált forrás-MAC-címmel tölti meg a switch MAC-tábláját, hogy az ismeretlen célú kereteket mindenfelé küldje, és lehallgathatóak legyenek. A port security a maximum fölötti címeket meg sem tanulja."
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
          "Egy iroda MikroTik switchén (CRS326) PC1 (ether1) és PC2 (ether2) portját kell levédened: mindkét porton csak a saját gép forgalmazhasson.",
          "A nem használt ether5 portot tiltsd le. PC3 (ether3) és a szerver (ether24) marad, ahogy van.",
          "Próbáld ki a védelmet: PC1-ről MAC-elárasztással, PC2-ről idegen MAC-címmel."
        ],
        "lepesek": [
          {
            "cel": "Rögzítsd PC1 címét az ether1 portra (host-sor), és kapcsold ki ott a tanulást és az ismeretlen célú elárasztást.",
            "parancsok": "SW1: `/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:01`, `/interface bridge port set [find interface=ether1] learn=no unknown-unicast-flood=no`",
            "tippek": [
              "Két külön parancs: host-sor, majd portbeállítás."
            ]
          },
          {
            "cel": "Vegyél fel szűrőt az ether1 portra, amely csak PC1 címét engedi.",
            "parancsok": "SW1: `/interface bridge filter add chain=forward in-interface=ether1 src-mac-address=!02:00:00:00:0A:01/FF:FF:FF:FF:FF:FF action=drop comment=\"PC1 csak\"`",
            "tippek": [
              "chain=forward, a címnél `!`, action=drop."
            ]
          },
          {
            "cel": "Áraszd el a switchet PC1-ről, majd nézd meg a szűrő számlálóját és a host táblát.",
            "parancsok": "PC1: `mac-arasztas 20`; SW1: `/interface bridge filter print stats`, `/interface bridge host print`",
            "tippek": [
              "A kitalált címek nem kerülnek a host táblába, mert a porton nincs tanulás."
            ]
          },
          {
            "cel": "Csináld meg ugyanezt a védelmet PC2 portján (ether2) is.",
            "parancsok": "SW1: `/interface bridge host add bridge=bridge interface=ether2 mac-address=02:00:00:00:0A:02`, `/interface bridge port set [find interface=ether2] learn=no unknown-unicast-flood=no`, `/interface bridge filter add chain=forward in-interface=ether2 src-mac-address=!02:00:00:00:0A:02/FF:FF:FF:FF:FF:FF action=drop comment=\"PC2 csak\"`",
            "tippek": [
              "Ugyanaz a három lépés, PC2 címével."
            ]
          },
          {
            "cel": "Próbáld ki PC2 portját idegen címmel, majd állítsd vissza a gépet.",
            "parancsok": "PC2: `mac-csere 0200.0000.0099`, `ping 192.168.{V}.100`, `mac-csere vissza`",
            "tippek": [
              "A ping elakad, a port fent marad."
            ]
          },
          {
            "cel": "Tiltsd le a nem használt ether5 portot.",
            "parancsok": "SW1: `/interface disable ether5`",
            "tippek": [
              "A letiltott portba dugott eszköz semmit sem lát a hálózatból."
            ]
          }
        ],
        "bemutato": [
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en vedd fel PC1 host-sorát, majd állítsd be a portot (learn=no, unknown-unicast-flood=no).",
            "miert": "A port címe rögzített, tanulás nincs.",
            "be": [
              "/interface bridge host add bridge=bridge interface=ether1 mac-address=02:00:00:00:0A:01",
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
            "miert": "Csak PC1 címe mehet tovább.",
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
            "szoveg": "PC1-en: `mac-arasztas 20`.",
            "miert": "MAC flooding: a szűrő mindet eldobja.",
            "be": [
              "mac-arasztas 20"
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
            "miert": "Látszik a sok eldobott keret.",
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
            "eszkoz": "SW1",
            "szoveg": "SW1-en ugyanez a védelem az ether2 portra, PC2 címével: host-sor, portbeállítás, szűrő.",
            "miert": "A második port is védett.",
            "be": [
              "/interface bridge host add bridge=bridge interface=ether2 mac-address=02:00:00:00:0A:02",
              "/interface bridge port set [find interface=ether2] learn=no unknown-unicast-flood=no",
              "/interface bridge filter add chain=forward in-interface=ether2 src-mac-address=!02:00:00:00:0A:02/FF:FF:FF:FF:FF:FF action=drop comment=\"PC2 csak\""
            ],
            "kesz": {
              "tipus": "mt-hidszuro",
              "eszkoz": "SW1",
              "port": "ether2",
              "pc": "PC2"
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "PC2",
            "szoveg": "PC2-n: `mac-csere 0200.0000.0099`, majd `ping 192.168.{V}.100`.",
            "miert": "Idegen cím: eldobva.",
            "be": [
              "mac-csere 0200.0000.0099",
              "ping 192.168.{V}.100"
            ],
            "kesz": {
              "tipus": "mt-hidszuro",
              "eszkoz": "SW1",
              "port": "ether2",
              "pc": "PC2",
              "talalat": true
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "PC2",
            "szoveg": "PC2-n: `mac-csere vissza`.",
            "miert": "Visszaáll a saját gép.",
            "be": [
              "mac-csere vissza"
            ],
            "kesz": {
              "tipus": "parancs",
              "eszkoz": "PC2",
              "szavak": [
                "mac-csere",
                "vissza"
              ]
            }
          },
          {
            "hol": "terminal",
            "eszkoz": "SW1",
            "szoveg": "SW1-en: `/interface disable ether5`.",
            "miert": "A nem használt port ne legyen nyitva.",
            "be": [
              "/interface disable ether5"
            ],
            "kesz": {
              "tipus": "portsec-letiltva",
              "eszkoz": "SW1",
              "portok": [
                "ether5"
              ]
            }
          },
          {
            "hol": "ellenorzes",
            "szoveg": "Kész! Nyomd meg az Ellenőrzés gombot.",
            "miert": "Az ellenőrzés a két port védelmét, a letiltott portot és a pinget nézi.",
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
          "SW1": {}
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
            "talalat": true,
            "szoveg": "SW1 ether1: szűrő, elárasztással kipróbálva"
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
            "talalat": true,
            "szoveg": "SW1 ether2: szűrő, idegen címmel kipróbálva"
          },
          {
            "tipus": "portsec-letiltva",
            "eszkoz": "SW1",
            "portok": [
              "ether5"
            ],
            "szoveg": "SW1 ether5 (nem használt) letiltva"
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
