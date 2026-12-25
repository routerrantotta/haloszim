/**
 * Bemutató (oktató mód): a lépéseket végigjátszva minden lépés teljesül, a végén az
 * ellenőrzés hibátlan – alapadatokkal és véletlen változatokkal is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt } from './segito.js';
import { Vezeto, parancsIllik } from '../src/feladat/vezetett.js';
import { ellenoriz } from '../src/feladat/ellenorzo.js';
import { Munkamenet } from '../src/cli/terminal-munkamenet.js';
import { PcMunkamenet } from '../src/cli/pc-munkamenet.js';
import { ios } from '../src/gyartok/ios/index.js';
import { munkamenetKeszit } from '../src/gyartok/index.js';
import { ipBeallit } from '../src/mag/vegpont.js';

test('parancsIllik: rövidítés és do', () => {
  assert.ok(parancsIllik('sh vl br', ['show', 'vlan', 'brief']));
  assert.ok(parancsIllik('do show vlan brief', ['show', 'vlan', 'brief']));
  assert.ok(!parancsIllik('show vlan', ['show', 'vlan', 'brief']));
  assert.ok(!parancsIllik('show vtp status', ['show', 'vlan', 'brief']));
  assert.ok(parancsIllik('ping 10.0.0.1', ['ping']));
});

/** A bemutató végigjátszása: minden lépésnél a „be” parancsok, kattintás, IP, ellenőrzés. */
function vegigjatszik(azon, mag, gyarto = 'cisco') {
  const f = feladatTeszt(azon, mag, gyarto);
  const mmek = new Map();
  const utolso = new Map();
  let valasztott = null;
  let ellenorzesOk = false;
  const munkamenet = (nev) => {
    if (!mmek.has(nev)) {
      const e = f.eszkoz(nev);
      const kez = f.feladat.kezeles && f.feladat.kezeles[nev];
      mmek.set(nev, e.tipus === 'pc'
        ? new PcMunkamenet({ eszkoz: e, halozat: f.halozat })
        : munkamenetKeszit(e, f.halozat.ora, kez ? { mod: 'ssh', honnan: f.eszkoz(kez.honnan), ip: kez.ip } : undefined));
    }
    return mmek.get(nev);
  };
  const v = new Vezeto(f.feladat.bemutato, {
    f,
    valasztott: () => valasztott,
    munkamenet,
    utolsoParancs: (nev) => utolso.get(nev) || '',
    ellenorzesKesz: () => ellenorzesOk,
  });
  const vanRouter = f.elemek.some((x) => x.tipus === 'router');
  v.frissit();
  assert.equal(v.index, 0, 'az elején semmi nem teljesül');
  let lepesSzam = 0;
  while (!v.vege()) {
    const l = v.aktualis();
    const elotte = v.index;
    if (l.be) {
      valasztott = l.eszkoz;
      for (const sor of l.be) {
        const mm = munkamenet(l.eszkoz);
        // „^X” = Ctrl+X (RouterOS: Safe Mode be/ki)
        if (sor === '^X') {
          mm.ctrlX();
          continue;
        }
        const r = mm.bevitel(sor);
        for (const e of r.kimenet) if (e && e.folyamat) e.folyamat(() => {}, () => {});
        utolso.set(l.eszkoz, mm.utolsoKanonikus || sor);
        // A PC IP-címének átírása (a hálózati kezelés lépéseihez) az ipBeallit-tal megy, nem itt.
      }
      // Routereknél a RIP 30 másodperces frissítését, OSPF-nél a 40 másodperces Wait- és Dead-időt is ki kell várni.
      f.lep(azon === 'portsec-2' ? 40000 // port security: a 30 mp-es automatikus helyreállítást ki kell várni
        : azon === 'mgmt-1' && gyarto === 'juniper' ? 70000 // commit confirmed 1: az 1 perces visszaállást ki kell várni
        : f.feladat.stp ? 60000 // a feszítőfa összeállása (PVST+: ~30–50 s)
        : !vanRouter ? (gyarto === 'mikrotik' || f.feladat.gyarto === 'mikrotik' ? 20000 : 10000)
        : azon.startsWith('ospf') || /^(hsrp|vrrp|glbp|fhrp)/.test(azon) ? 60000 : azon.startsWith('eigrp') ? 30000 : 40000);
    } else if (l.hol === 'eszkoz') {
      valasztott = l.eszkoz;
    } else if (l.hol === 'ellenorzes') {
      let eredmeny = null;
      ellenoriz(f, { kesz: (e) => { eredmeny = e; } });
      f.lep(300000);
      const hibak = (eredmeny || []).map((e, i) => (e && !e.ok ? `${f.feladat.celok[i].szoveg}: ${e.megjegyzes}` : null)).filter(Boolean);
      assert.deepEqual(hibak, [], `${azon} #${mag}: az ellenőrzés hibátlan`);
      ellenorzesOk = true;
    } else {
      // PC-űrlap: az IP-címek a lépés feltételeiből
      const kesz = Array.isArray(l.kesz) ? l.kesz : [l.kesz];
      for (const c of kesz) if (c.tipus === 'pc-ip') ipBeallit(f.eszkoz(c.eszkoz), { ip: c.ip, maszk: c.maszk, atjaro: c.atjaro });
      f.lep(f.feladat.stp ? 60000 : 5000);
    }
    v.frissit();
    assert.ok(v.index > elotte, `${azon} #${mag}: a(z) ${elotte + 1}. lépés teljesült („${l.szoveg}”)`);
    // Nincs „ugrás”: egy lépés teljesülése nem viszi át a következő(ke)t is (különben a tanuló nem látná őket).
    assert.equal(v.index, elotte + 1, `${azon} #${mag}: a(z) ${elotte + 1}. lépés után nem ugrott át lépést`);
    lepesSzam++;
  }
  return lepesSzam;
}

for (const azon of ['vlan-1', 'vtp-1', 'rip-1', 'ospf-1', 'ospf-2', 'mgmt-1', 'eigrp-1', 'bgp-1', 'svi-1', 'routed-1']) {
  test(`${azon}: a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag) > 10);
  });
}

// Feszítőfa-feladatok: a „bemutato” lépéseit a hálózat összeállására várva játssza végig (60 s lépésenként).
for (const azon of ['stp-1', 'stp-2', 'stp-3', 'mt-stp-1', 'mt-stp-2', 'stp-gyak']) {
  test(`${azon}: a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag) >= 8);
  });
}

for (const [azon, gy] of [['etherchannel-1', 'cisco'], ['etherchannel-1', 'mikrotik'], ['etherchannel-2', 'cisco'], ['etherchannel-gyak', 'cisco'], ['etherchannel-gyak', 'mikrotik'],
  ['switching-1', 'cisco'], ['switching-1', 'mikrotik'],
  ['switching-2', 'cisco'], ['switching-2', 'mikrotik'],
  ['switching-gyak', 'cisco'], ['switching-gyak', 'mikrotik']]) {
  test(`${azon} (${gy}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gy) >= (azon.startsWith('switching') ? 5 : 8));
  });
}

test('stp-gyak (MikroTik): a bemutató végigjátszható (alapadatok és véletlen változatok)', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('stp-gyak', mag, 'mikrotik') >= 8);
});

for (const gyarto of ['cisco', 'mikrotik']) {
  test(`vlan-gyak (${gyarto}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('vlan-gyak', mag, gyarto) >= 15);
  });
  test(`roas-1 (${gyarto}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('roas-1', mag, gyarto) >= 10);
  });
}

test('vlan-1 (MikroTik): a bemutató végigjátszható (alapadatok és véletlen változatok)', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('vlan-1', mag, 'mikrotik') > 10);
});

test('svi-1 (MikroTik): a bemutató végigjátszható (alapadatok és véletlen változatok)', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('svi-1', mag, 'mikrotik') > 10);
});

test('routed-1 (MikroTik): a bemutató végigjátszható (alapadatok és véletlen változatok)', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('routed-1', mag, 'mikrotik') > 10);
});

for (const azon of ['acl-gyak', 'zbf-gyak', 'retegek-1', 'retegek-2', 'retegek-gyak']) {
  for (const gyarto of ['cisco', 'mikrotik']) {
    test(`${azon} (${gyarto}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
      for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gyarto) >= (azon === 'retegek-gyak' ? 8 : 10));
    });
  }
}

for (const azon of ['nat-1', 'nat-2', 'nat-gyak']) {
  for (const gyarto of ['cisco', 'mikrotik']) {
    test(`${azon} (${gyarto}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
      for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gyarto) >= 8);
    });
  }
}

for (const azon of ['hsrp-1', 'hsrp-2', 'glbp-1', 'fhrp-gyak']) {
  test(`${azon}: a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag) >= 8);
  });
}

for (const azon of ['vrrp-1', 'vrrp-2']) for (const gyarto of ['cisco', 'mikrotik', 'vegyes']) {
  test(`${azon} (${gyarto}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gyarto) >= 8);
  });
}

test('bgp-1 (MikroTik): a bemutató végigjátszható (alapadatok és véletlen változatok)', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('bgp-1', mag, 'mikrotik') > 10);
});

for (const azon of ['ibgp-1', 'bgp-gyak', 'bgp-szures']) {
  for (const gyarto of [undefined, 'mikrotik']) {
    test(`${azon} (${gyarto || 'Cisco'}): a bemutató végigjátszható`, () => {
      for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gyarto) >= 8);
    });
  }
}

for (const gyarto of ['cisco', 'mikrotik']) {
  test(`alap-1 (${gyarto}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('alap-1', mag, gyarto) >= 14);
  });
}

for (const azon of ['statikus-1', 'statikus-2', 'statikus-3', 'statikus-gyak']) {
  for (const gyarto of ['cisco', 'mikrotik', 'juniper']) {
    test(`${azon} (${gyarto}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
      for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gyarto) >= 8);
    });
  }
}

test('előreszaladás: ha a tanuló már túl van a lépéseken, a bemutató átugorja őket', () => {
  const f = feladatTeszt('vlan-1');
  const mm = new Munkamenet({ szemelyiseg: ios, eszkoz: f.eszkoz('SW1'), ora: f.halozat.ora });
  for (const s of ['en', 'conf t', 'vlan 10', 'name IRODA']) mm.bevitel(s);
  const v = new Vezeto(f.feladat.bemutato, {
    f, valasztott: () => 'SW1', munkamenet: () => mm, utolsoParancs: () => '', ellenorzesKesz: () => false,
  });
  v.frissit();
  assert.equal(v.aktualis().szoveg.startsWith('A második VLAN'), true);
});

for (const [azon, gy] of [['dhcp-1', 'cisco'], ['dhcp-1', 'mikrotik'], ['dhcp-2', 'cisco'], ['dhcp-2', 'mikrotik'], ['dhcp-2', 'vegyes'], ['dhcp-gyak', 'cisco'], ['dhcp-gyak', 'mikrotik']]) {
  test(`${azon} (${gy}): a bemutató végigjátszható (alapadatok és véletlen változatok)`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gy) >= 10);
  });
}

for (const azon of ['portsec-1', 'portsec-2', 'portsec-gyak']) {
  for (const gy of ['cisco', 'mikrotik']) {
    test(`${azon} (${gy}): a bemutató végigjátszható`, () => {
      for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gy) >= 7);
    });
  }
}

for (const azon of ['snoop-1', 'dai-1', 'snoop-gyak']) {
  for (const gy of ['cisco', 'mikrotik']) {
    test(`${azon} (${gy}): a bemutató végigjátszható`, () => {
      for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, gy) >= 7);
    });
  }
}

for (const azon of ['ospf-ter-1', 'ospf-ter-2', 'ospf-ter-gyak']) {
  for (const gy of ['cisco', 'mikrotik', 'vegyes', 'juniper']) {
    test(`${azon} (${gy}): a bemutató végigjátszható`, () => {
      assert.ok(vegigjatszik(azon, null, gy) >= 8);
    });
  }
}

for (const azon of ['felugyelet-1', 'felugyelet-2', 'felugyelet-gyak']) {
  for (const gyarto of ['cisco', 'mikrotik', 'vegyes']) {
    test(`bemutató végigjátszható: ${azon} (${gyarto})`, () => {
      vegigjatszik(azon, 1, gyarto);
    });
  }
}

for (const azon of ['span-1', 'netflow-1', 'forgalom-gyak']) {
  for (const gyarto of ['cisco', 'mikrotik']) {
    test(`bemutató végigjátszható: ${azon} (${gyarto})`, () => {
      vegigjatszik(azon, 1, gyarto);
    });
  }
}

test('bemutató: vlan-1 Juniperen végigjátszható, alap és véletlen adatokkal', () => {
  for (const mag of [null, 7, 4242]) vegigjatszik('vlan-1', mag, 'juniper');
});

for (const azon of ['roas-1', 'ospf-1', 'ospf-2']) {
  test(`bemutató: ${azon} Juniperen végigjátszható, alap és véletlen adatokkal`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') > 10);
  });
}

// v0.35: IRB, routolt port, RSTP és LACP Juniperen
for (const azon of ['svi-1', 'routed-1', 'stp-gyak', 'mt-stp-1', 'stp-3', 'etherchannel-1', 'etherchannel-gyak']) {
  test(`bemutató: ${azon} Juniperen végigjátszható, alap és véletlen adatokkal`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8);
  });
}

// v0.36: BGP Juniperen
for (const azon of ['bgp-1', 'ibgp-1', 'bgp-gyak', 'bgp-szures']) {
  test(`bemutató: ${azon} Juniperen végigjátszható, alap és véletlen adatokkal`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 6);
  });
}

// v0.37: DHCP Juniperen
for (const azon of ['dhcp-1', 'dhcp-2', 'dhcp-gyak']) {
  test(`bemutató: ${azon} Juniperen végigjátszható, alap és véletlen adatokkal`, () => {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 10);
  });
}

// v0.38: tűzfalszűrő Juniperen
test('bemutató: acl-gyak Juniperen végigjátszható, alap és véletlen adatokkal', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('acl-gyak', mag, 'juniper') >= 12);
});

test('Juniper NAT és zónás tűzfal bemutatók végigjátszhatók', () => {
  for (const azon of ['nat-1', 'nat-2', 'nat-gyak', 'zbf-gyak']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8, azon);
  }
});

test('Juniper alapbeállítás és hálózati réteg bemutatók végigjátszhatók', () => {
  for (const azon of ['alap-1', 'retegek-1', 'retegek-2', 'retegek-gyak']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8, azon);
  }
});

test('Juniper kapcsolás bemutatók végigjátszhatók', () => {
  for (const azon of ['vlan-gyak', 'switching-1', 'switching-2', 'switching-gyak']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8, azon);
  }
});

test('Juniper VRRP bemutatók végigjátszhatók', () => {
  for (const azon of ['vrrp-1', 'vrrp-2']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8, azon);
  }
});

test('Juniper port security, DHCP snooping és DAI bemutatók végigjátszhatók', () => {
  for (const azon of ['portsec-1', 'portsec-2', 'portsec-gyak', 'snoop-1', 'dai-1', 'snoop-gyak']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8, azon);
  }
});

test('Juniper felügyeleti (NTP, syslog, SNMP) bemutatók végigjátszhatók', () => {
  for (const azon of ['felugyelet-1', 'felugyelet-2', 'felugyelet-gyak']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8, azon);
  }
});

test('Juniper SPAN és NetFlow bemutatók végigjátszhatók', () => {
  for (const azon of ['span-1', 'netflow-1', 'forgalom-gyak']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 5, azon);
  }
});

test('Juniper RIP bemutató végigjátszható', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('rip-1', mag, 'juniper') >= 8);
});

test('Juniper STP bemutatók végigjátszhatók', () => {
  for (const azon of ['stp-1', 'stp-2', 'mt-stp-2']) {
    for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik(azon, mag, 'juniper') >= 8, azon);
  }
});

test('Juniper menedzsment-VLAN bemutató végigjátszható (SSH, commit confirmed)', () => {
  for (const mag of [null, 5, 777, 31337]) assert.ok(vegigjatszik('mgmt-1', mag, 'juniper') >= 8);
});
