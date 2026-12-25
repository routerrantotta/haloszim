import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feladatTeszt, fut } from './segito.js';

const uj = () => {
  const f = feladatTeszt('alap-1', null, 'juniper');
  return { f, r: f.mm('R1'), R1: f.eszkoz('R1') };
};

test('jelszó: rövid, egyszerű vagy eltérő nem kerül be; a jó titkosítva látszik', () => {
  const { r } = uj();
  const P = 'set system root-authentication plain-text-password';
  assert.match(fut(r, 'configure', P, 'abc').join(), /minimum password length/);
  assert.match(fut(r, P, 'abcdefgh').join(), /change of case/);
  assert.match(fut(r, P, 'Titok123!', 'Titok124!').join(), /do not match/);
  assert.ok(!fut(r, 'show').join('\n').includes('encrypted-password'));
  fut(r, P, 'Titok123!', 'Titok123!');
  const ki = fut(r, 'show').join('\n');
  assert.match(ki, /encrypted-password "\$6\$sim\$/);
  assert.ok(!ki.includes('Titok123'));
});

test('újraindítás: a nem commitolt változás elvész', () => {
  const { r } = uj();
  fut(r, 'configure', 'set system host-name X', 'run request system reboot', 'yes');
  assert.ok(!fut(r, 'show configuration').join('\n').includes('host-name X'));
});
