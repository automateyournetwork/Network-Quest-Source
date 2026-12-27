// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { networkSheets } from '../../src/manual/wilderness/overlays';

it('traces the two synchronized views, AS offers and isolated Express stacks', () => {
  const sheets = networkSheets();
  expect(sheets).toHaveLength(8);
  expect(sheets[0]!.edges).toHaveLength(7);
  for (const i of [1,6]) {
    expect(sheets[i]!.rows[0]!.slice(1,3)).toEqual(['A → C → B','8']);
    expect(sheets[i+1]!.rows[0]!.slice(1,3)).toEqual(['A → B','10']);
    expect(sheets[i+1]!.edges.find(e => e.state === 'down')).toMatchObject({from:'C',to:'B'});
  }
  expect(sheets[6]!.rows[0]![3]).toBe('fe80::c on Gi0/2');
  expect(sheets[7]!.rows[0]![3]).toBe('fe80::b on Gi0/1');
  expect(sheets[3]!.rows.map(row => row[2])).toEqual(['64497 → 64498','64499 → 64510 → 64498']);
  for (const [i, tag] of ['401','402'].entries()) {
    expect(sheets[i+4]!.rows.map(row=>row[1])).toEqual(['160 / '+tag,'240 / '+tag,tag,'Empty']);
    expect(sheets[i+4]!.rows[3]![2]).toBe(i ? 'E-blue' : 'E-red');
  }
});
