// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { commandArt } from './command-art';
import { liftPost } from './frame-ornaments';

/** The room owns its actions. All three realms use the same metalwork, button
 * contents, shortcut treatment, tool order and keyboard scrolling. */
export function gameStage(doc: Document) {
  const stage = doc.createElement('div');
  stage.className = 'nq-game-stage';
  stage.append(liftPost(doc), liftPost(doc));
  return stage;
}

export function commandControl(button: HTMLButtonElement) {
  const doc = button.ownerDocument;
  const wrapper = doc.createElement('div');
  wrapper.className = 'nq-shell-control';
  const label = doc.createElement('span');
  const key = doc.createElement('kbd');
  key.setAttribute('aria-hidden', 'true');
  button.type = 'button';
  button.replaceChildren(label, key);
  wrapper.append(button);
  return { wrapper, button, label, key };
}

export function commandEmblem(button: HTMLButtonElement, id: string) {
  const current = button.querySelector('svg');
  if (current?.getAttribute('data-emblem') === id) return;
  current?.remove();
  const art = commandArt(button.ownerDocument, id);
  if (art) button.prepend(art);
}

/** Firefox can leave the lower line of a focused button behind the caption.
 * At double text a control can exceed the pane. Keep its middle in view. */
export function keepFocusInView(pane: HTMLElement, signal?: AbortSignal) {
  pane.addEventListener('focusin', event => {
    const item = event.target;
    if (!(item instanceof HTMLElement) || !item.matches(':is(button,select):focus-visible')
      || item.closest('dialog,[role="dialog"]') || pane.scrollHeight <= pane.clientHeight) return;
    item.scrollIntoView({
      block: item.offsetHeight > pane.clientHeight ? 'center' : 'nearest',
      inline: 'nearest', behavior: 'instant',
    });
  }, signal ? { signal } : {});
}

export function gameToolbar(controls: HTMLElement,
  open: (id: 'scene' | 'evidence', opener: HTMLButtonElement) => void, signal?: AbortSignal) {
  const doc = controls.ownerDocument;
  const tools = doc.createElement('div');
  tools.className = 'nq-frame-tools';
  for (const [id, label] of [['scene', 'Scene'], ['evidence', 'Evidence']] as const) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => open(id, button), signal ? { signal } : {});
    commandEmblem(button, id);
    tools.append(button);
  }
  const toolbar = doc.createElement('div');
  toolbar.className = 'nq-game-toolbar';
  toolbar.append(controls, tools);
  keepFocusInView(toolbar, signal);
  return toolbar;
}
