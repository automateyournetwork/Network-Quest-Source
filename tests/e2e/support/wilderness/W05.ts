// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createTribunalRoom, type HallOptions } from '../../../../src/app/wilderness/W05.ts';
import { mountGuestFieldwork } from './mount.ts';
import { tools as book } from './notebook.ts';
import { tools as help } from './hints.ts';

export function mountHall(host: HTMLElement, options: HallOptions = {}) {
  const hall = createTribunalRoom(options);
  const disposeFrame = mountGuestFieldwork(host, [hall], hall, { ...book, ...help });
  return () => {
    hall.dispose();
    disposeFrame();
  };
}
