// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
export type RoomView = 'picture' | 'low' | 'text';

// Travel prepares a new scene off screen before the previous one retires.
// Choose the paint before loading any models. Reloading clears this preference.
const lowDetail = new WeakSet<Document>();

/** Scene and Sound and reading share a single choice. The station table
 * temporarily covers the picture and remembers which picture to restore. */
export function roomViews(room: HTMLElement, initial: 'picture' | 'text', hasRenderer: boolean,
  show: (view: RoomView) => void) {
  const doc = room.ownerDocument;
  const frame = room.closest('.nq-game');
  const reading = frame?.querySelector('.nq-frame-window[aria-label="Sound and reading"]');
  const scene = frame?.querySelector('[data-room-views]');
  const guides = frame?.querySelector('.nq-frame-window[aria-label="Player guides"]');
  const guide = doc.createElement('p');
  guide.textContent = (scene ? 'In Scene or Sound and reading, ' : 'In Sound and reading, ') +
    (hasRenderer ? 'choose Low detail for a still picture or Text scene' : 'choose Text scene') +
    ' for a table of stations. Switching views keeps your work.';
  let current: RoomView | undefined;
  function controls(primary: boolean) {
    const group = doc.createElement('div');
    group.className = 'nq-room-views';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Wilderness view');
    function button(name: string, action: () => void) {
      const el = doc.createElement('button');
      el.type = 'button';
      el.textContent = name;
      el.setAttribute('aria-label', name);
      el.onclick = action;
      group.append(el);
      return el;
    }
    const detail = hasRenderer && button('Low detail', () => {
      if (current === 'low') lowDetail.delete(doc);
      else lowDetail.add(doc);
      picture();
    });
    const text = button('Text scene', () => current === 'text' ? picture() : select('text'));
    if (primary) {
      // The expedition transfers this one setting when staging a restart.
      text.className = 'nq-room-mode';
      if (detail) {
        const hint = doc.createElement('p');
        hint.textContent = 'Low detail uses still pictures throughout the Wilderness. Text scene shows a table of stations.';
        group.append(hint);
      }
    }
    return { group, update(view: RoomView) {
      if (detail) detail.setAttribute('aria-pressed', String(view === 'low'));
      text.setAttribute('aria-pressed', String(view === 'text'));
    } };
  }
  const primary = controls(true);
  const secondary = scene ? controls(false) : null;
  function select(view: RoomView) {
    if (current === view) return;
    current = view;
    primary.update(view);
    secondary?.update(view);
    show(view);
  }
  function picture() {
    select(hasRenderer && lowDetail.has(doc) ? 'low' : 'picture');
  }
  function detach() {
    primary.group.remove();
    secondary?.group.remove();
    guide.remove();
  }
  function attach() {
    if (frame && !frame.contains(room)) return detach();
    if (reading) reading.append(primary.group);
    else room.before(primary.group);
    if (secondary) scene?.append(secondary.group);
    guides?.append(guide);
    if (current === 'text' || (!current && initial === 'text')) select('text');
    else picture();
  }
  // A diagnostic visit can park and later reuse a room inside the same
  // frame. Leave controls for the mounted room alone in the shared menus.
  const outlet = reading && room.closest('.nq-shell-presentation');
  const observer = outlet && new MutationObserver(attach);
  if (outlet) observer?.observe(outlet, { childList: true });
  attach();
  return { picture, dispose() { observer?.disconnect(); detach(); } };
}
