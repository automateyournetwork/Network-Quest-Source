// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { decodeRoomImage, startMediaDeadline } from '../presentation/recovery';
import { preventHeldActivation } from './accessibility';

type Kind = 'portrait' | 'illustration';
// A wrong-size 200 response can live in the browser's decoded cache long
// after the page was turned. Keep the repaired URL for this document.
const keys = new WeakMap<Document,Map<string,string>>();

function load(image: HTMLImageElement, src: string, kind: Kind, ready: () => void, failed: () => void) {
  const doc = image.ownerDocument;
  const urls = keys.get(doc) ?? new Map<string,string>();
  keys.set(doc, urls);
  const url = urls.get(src) ?? src;
  const owner = new AbortController();
  image.hidden = true;
  image.dataset['art'] = 'loading';
  function fail() {
    if (owner.signal.aborted) return;
    owner.abort();
    image.removeAttribute('src');
    if (!image.isConnected) return;
    if (url === (urls.get(src) ?? src) && !src.startsWith('data:')) {
      const fresh = new URL(src, doc.baseURI);
      fresh.searchParams.set('retry', crypto.randomUUID());
      urls.set(src, fresh.href);
    }
    image.dataset['art'] = 'fallback';
    failed();
  }
  const cancel = startMediaDeadline(fail);
  void decodeRoomImage(image, url, owner.signal).then(() => {
    if (owner.signal.aborted || !image.isConnected) return;
    if (src.endsWith('.webp') && (image.naturalWidth !== (kind === 'portrait' ? 384 : 576)
      || image.naturalHeight !== 384)) { fail(); return; }
    image.dataset['art'] = 'ready';
    image.hidden = false;
    ready();
  }, fail).finally(cancel);
}

// A keyboard retry can be a full screen below its selector at large text.
// Reveal that selector only once the failed control has left the layout.
function resumeAt(control: HTMLElement) {
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Each spread owns its nodes. An older response can't update a different
 * speaker or plate, steal focus, or roll a repaired URL back. */
export function mountPainting(parent: HTMLElement, src: string, kind: Kind, drawing?: () => Element) {
  const doc = parent.ownerDocument;
  const image = doc.createElement('img');
  image.className = 'city-painting';
  image.alt = ''; // The name, dialogue and all instrument fields are real text.
  parent.prepend(image);
  const retry = doc.createElement('button');
  retry.type = 'button';
  retry.className = 'retry-painting';
  retry.onkeydown = preventHeldActivation;
  function request() {
    retry.setAttribute('aria-disabled', 'true');
    load(image, src, kind, () => {
      const restore = doc.activeElement === retry;
      retry.remove();
      if (restore) {
        const target = parent.closest('.speaking-tube')?.querySelector('select')
          ?? parent.closest('.plate-leaves')?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
          ?? parent.closest('.register-person')?.querySelector('select');
        if (!target) parent.tabIndex = -1;
        resumeAt(target ?? parent);
      }
    }, () => {
      retry.removeAttribute('aria-disabled');
      if (parent.contains(retry)) return;
      if (drawing) retry.append(drawing());
      retry.append('Retry ' + kind);
      image.after(retry);
    });
  }
  retry.onclick = () => {
    if (retry.isConnected && !retry.hasAttribute('aria-disabled')) request();
  };
  request();
}

export function loadSpeaker(image: HTMLImageElement, src: string, retry: HTMLButtonElement,
  close: HTMLButtonElement, ready?: () => void) {
  retry.hidden = true;
  function request() {
    retry.setAttribute('aria-disabled', 'true');
    load(image, src, 'portrait', () => {
      const restore = image.ownerDocument.activeElement === retry;
      retry.hidden = true;
      ready?.();
      if (restore) resumeAt(close);
    }, () => {
      retry.hidden = false;
      retry.removeAttribute('aria-disabled');
    });
  }
  retry.onclick = () => {
    if (retry.isConnected && !retry.hasAttribute('aria-disabled')) request();
  };
  request();
}
