/** BGP-szűrők: prefix-lista, AS_PATH-feltételek, RouterOS-szabályok. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bgpSzur, prefixBont, prefixListaEnged, ciscoRegex, mtRegex, mtSzabalyElemez } from '../src/mag/bgp-szabaly.js';

const ut = (cim, asPath = [], sajat = false) => ({ ...prefixBont(cim), asPath, sajat });

test('prefix-lista: pontos egyezés, ge/le, rejtett tiltás', () => {
  const e = (muvelet, cim, ge = null, le = null) => ({ muvelet, ...prefixBont(cim), ge, le });
  const r = { prefixListak: { A: [e('permit', '10.0.0.0/8')], B: [e('permit', '10.0.0.0/8', 16, 24)], C: [e('permit', '0.0.0.0/0', null, 32)] } };
  assert.equal(prefixListaEnged(r, 'A', ut('10.0.0.0/8')), true);
  assert.equal(prefixListaEnged(r, 'A', ut('10.1.0.0/16')), false);
  assert.equal(prefixListaEnged(r, 'B', ut('10.1.0.0/16')), true);
  assert.equal(prefixListaEnged(r, 'B', ut('10.1.1.0/25')), false);
  assert.equal(prefixListaEnged(r, 'C', ut('192.0.2.0/24')), true);
});

test('AS_PATH reguláris kifejezések (IOS és RouterOS)', () => {
  assert.ok(ciscoRegex('^$').test(''));
  assert.ok(ciscoRegex('_65100_').test('65200 65100'));
  assert.ok(!ciscoRegex('_6510_').test('65200 65100'));
  assert.equal(ciscoRegex('abc'), null);
  assert.ok(mtRegex('.65100.').test(' 1 65100 2'));
  assert.ok(mtRegex('^65100').test(' 65100 65300'));
  assert.ok(!mtRegex('6510').test(' 65100'));
  assert.ok(mtRegex('^$').test(''));
});

test('route-map: az első illeszkedő bejegyzés dönt', () => {
  const b = (o) => ({ muvelet: 'permit', localPref: null, med: null, prepend: [], prefixListak: [], asPathok: [], ...o });
  const r = { asPathListak: { 1: [{ muvelet: 'permit', minta: '_65100_' }] }, routeMaps: { M: [b({ muvelet: 'deny', asPathok: [1] }), b({ med: 7 })] } };
  assert.equal(bgpSzur(r, 'M', ut('10.0.0.0/8', [65100])), null);
  assert.equal(bgpSzur(r, 'M', ut('10.0.0.0/8', [65200])).med, 7);
  assert.equal(bgpSzur(r, 'NINCS', ut('10.0.0.0/8')), null);
});

test('RouterOS-szabály: if / else, hibás szabály', () => {
  const r = { gyarto: 'mikrotik', mtRoutingSzurok: [{ lanc: 'k', szabaly: 'if (dst in 10.0.0.0/8 && dst-len <= 24) {set bgp-path-prepend 3; accept} else {reject}' }] };
  assert.equal(bgpSzur(r, 'k', ut('10.1.0.0/16')).prependDb, 3);
  assert.equal(bgpSzur(r, 'k', ut('10.1.1.0/25')), null);
  assert.equal(mtSzabalyElemez('if (valami) {accept}'), null);
});
