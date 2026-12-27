// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { welcomeTake } from '../../../src/presentation/station-voices';

it('selects issued greetings by the connected C12 order and leaves the earlier game alone', () => {
  const postern = 'spec002:C12';
  expect(welcomeTake(postern)?.key).toBe('C12/the-road-ahead');
  expect(welcomeTake(postern,'waiting')).toBeUndefined();
  expect(welcomeTake(postern,'unverified')).toBeUndefined();
  expect(welcomeTake(postern,'service')?.key).toBe('C12/two-destinations');
  expect(welcomeTake(postern,'shutdown')?.key).toBe('C12/the-closed-postern');
  expect(welcomeTake('spec002:C11','service')).toEqual(welcomeTake('spec002:C11'));
});
