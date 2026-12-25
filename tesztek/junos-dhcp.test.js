import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';

const P = 'set access address-assignment pool LAN family inet ';

test('DHCP-kliens: egy alapútvonal Access-internal preferenciával, commit után is megmarad', () => {
  const f = feladatTeszt('dhcp-1', null, 'juniper');
  const r = f.mm('R1');
  fut(r, 'configure', 'set interfaces ge-0/0/1 unit 0 family inet dhcp', 'commit');
  f.lep(20000);
  fut(r, 'set system host-name X', 'commit and-quit');
  f.lep(20000);
  const ki = fut(r, 'show route').join('\n');
  assert.match(ki, /Access-internal\/12/);
  assert.doesNotMatch(ki, /Static\/12/);
  assert.match(fut(r, 'show dhcp client binding').join('\n'), /203\.0\.113\.\d+.*BOUND/);
});

test('hiányos pool és nem létező szervercsoport: a commit hibát ad', () => {
  const f = feladatTeszt('dhcp-1', null, 'juniper');
  const ki = fut(f.mm('R1'), 'configure', `${P}range A low 192.168.10.100`, 'set forwarding-options dhcp-relay active-server-group NINCS', 'commit').join('\n');
  assert.match(ki, /family inet network/);
  assert.match(ki, /referenced but not defined/);
});
