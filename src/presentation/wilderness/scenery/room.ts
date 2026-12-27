// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { GuestVerb } from '../../../app/wilderness/guest-room.ts';
import { stillPicture, tableView } from '../../../ui/wilderness/room-text.ts';
import './room.css';

export type Targets = Readonly<Record<string, HTMLButtonElement>>;
interface View {
  visit(key: string, verb: GuestVerb): void;
  dispose(): void;
}

/** Preserve the illustrated room, observed readings and actual controls. Text
 * mode retires the scene, including a renderer that has not arrived yet. */
export function roomView<P extends string>(room: string, host: HTMLElement,
  targets: Readonly<Record<P, HTMLButtonElement>>, guide: Record<P, string>) {
  return tableView<P, never>(host, targets, guide, 'picture',
    low => low ? stillPicture(host.parentElement!, 'scenery') : picture(room, host, targets));
}

function picture(room: string, host: HTMLElement, targets: Targets): View {
  const doc = host.ownerDocument;
  const section = host.parentElement!;
  const message = doc.createElement('div');
  message.className = 'nq-scenery-state';
  message.setAttribute('role', 'status');
  const retry = doc.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Retry 3D';
  section.before(message);
  let last = 'entry';
  let walk: ((key: string) => void) | undefined;
  let request: AbortController | undefined;

  function load() {
    const controller = new AbortController();
    const { signal } = controller;
    request = controller;
    const timer = setTimeout(failed, 12000);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    function failed() {
      if (signal.aborted) return;
      controller.abort();
      walk = undefined;
      section.dataset['scenery'] = 'fallback';
      message.replaceChildren('3D unavailable. The illustrated scene and text controls still work. ', retry);
    }
    section.dataset['scenery'] = 'loading';
    message.textContent = 'Opening the 3D scene…';
    void import('./renderer.ts').then(async ({ stage }) => {
      if (signal.aborted) return;
      const result = await stage(room, host, targets, signal, failed, () => last);
      if (signal.aborted) return;
      walk = result;
      clearTimeout(timer);
      section.dataset['scenery'] = 'ready';
      message.textContent = '';
    }).catch(failed);
  }
  retry.onclick = () => {
    (targets[last] ?? Object.values(targets)[0])?.focus({ preventScroll: true });
    load();
  };
  load();
  return {
    visit(key, verb) {
      if (verb === 'walk') { last = key; walk?.(key); }
    },
    dispose() {
      request?.abort();
      walk = undefined;
      message.remove();
      delete section.dataset['scenery'];
      retry.onclick = null;
    },
  };
}
