// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// A test-only room switch. No active slot, edition, provider or published route.
import book from '../../../../assets-src/spec007/audio/reference.json';
import { createReferenceAudio } from '../../../../src/presentation/wilderness/reference-audio.ts';

type Code = keyof typeof book.rooms;
const main = document.querySelector('main')!;
let exit: (() => void) | undefined;
let prepareAudio: (() => Promise<void>) | undefined;

function dispose() {
  exit?.();
  exit = prepareAudio = undefined;
  main.replaceChildren();
}

async function enter(code: Code) {
  dispose();
  const progress = document.createElement('p');
  progress.setAttribute('role', 'status');
  progress.textContent = 'Loading ' + code + '…';
  main.append(progress);
  const { mount } = code === 'W05' ? await import('./reference-hall.ts') : await import('./reference-lanterns.ts');
  progress.remove();

  // T091's offline audition mixer accepts embedded, hash-checked takes only.
  // The test requests this room's files explicitly before starting sound.
  const takes = new Map<string, string>();
  const sound = createReferenceAudio(code, path => takes.get(path));
  prepareAudio = async () => {
    await Promise.all(book.rooms[code].clips.map(async ({ path }) => {
      const response = await fetch(import.meta.env.BASE_URL + path);
      if (!response.ok) throw Error('Missing test take ' + path);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const parts = [];
      for (let i = 0; i < bytes.length; i += 8192) parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
      takes.set(path, 'data:audio/mpeg;base64,' + btoa(parts.join('')));
    }));
  };
  exit = mount(main, sound);
  sound.mount(main);
}

declare global {
  interface Window {
    referenceRoom: { enter: typeof enter; dispose: typeof dispose; prepareAudio(): Promise<void> };
  }
}
window.referenceRoom = { enter, dispose, prepareAudio: () => prepareAudio!() };
window.addEventListener('pagehide', e => { if (!e.persisted) dispose(); });
void enter(location.search === '?W21' ? 'W21' : 'W05');
