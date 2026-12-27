// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { AppShellView, SceneObjectView } from '../ui/app-shell';

export function selectedSceneVerb(view: Pick<AppShellView, 'controls'>) {
  return view.controls.find(control => control.pressed && control.action.kind === 'select-verb')?.id;
}

/** Keep each clickable caption inside its stage and clear of neighboring subjects. */
export function fitVerbLabels(layer: HTMLElement) {
  const bounds = layer.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  // Protect the original click sites, including those outside the selected verb.
  const pins = [...layer.querySelectorAll<HTMLElement>('.nq-graybox-pin')];
  const obstacles = pins.map(pin => pin.getBoundingClientRect());
  // Keep signs off the apprentice's path. Reserve the body above the two
  // projected foot marks once per layout so signs stay still through a walk.
  const entry = obstacles[pins.findIndex(pin => pin.dataset['verbTarget'] === 'current')];
  const floor = obstacles[pins.findIndex(pin => pin.dataset['verbTarget'] === 'available'
    && pin.dataset['grayboxObject']?.startsWith('spec001:WALK-'))];
  if (entry && floor) {
    const scale = Math.min(bounds.width / 13, bounds.height / 9);
    const left = Math.min(entry.left, floor.left) - scale / 2;
    const top = Math.min(entry.top, floor.top) - scale * 1.5;
    obstacles.push(new DOMRect(left, top, Math.max(entry.right, floor.right) + scale / 2 - left,
      Math.max(entry.bottom, floor.bottom) - top));
  }
  const stage = layer.closest('.nq-game-stage');
  // Feedback can arrive after the verb changes. Reserve both side margins
  // even while one of the two strips is empty or in another window.
  const gutter = Math.max(3, parseFloat(getComputedStyle(layer).paddingInlineStart));
  const leftEdge = bounds.left + gutter, rightEdge = bounds.right - gutter;
  let topEdge = bounds.top + 2;
  for (const overlay of stage?.querySelectorAll(':scope > .nq-media-caption, :scope > .nq-shell-status') ?? []) {
    const rect = overlay.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    obstacles.push(rect);
    if (overlay.classList.contains('nq-media-caption') && rect.right > bounds.left + bounds.width / 2) {
      topEdge = Math.max(topEdge, rect.bottom + 2);
    }
  }
  for (const [index, pin] of pins.entries()) {
    const caption = pin.querySelector<HTMLElement>('.nq-verb-label');
    if (!caption) continue;
    const anchor = obstacles[index]!, width = caption.offsetWidth, height = caption.offsetHeight;
    const center = anchor.left + anchor.width / 2, middle = anchor.top + anchor.height / 2;
    const centered = center - width / 2, below = anchor.bottom + 3, above = anchor.top - height - 13;
    const hint = caption.hasAttribute('data-hint');
    // A top-row hint can tuck under the voice strip instead of covering
    // a neighboring instrument or the apprentice in the middle of the room.
    const high = hint && middle < bounds.top + bounds.height / 2;
    const positions = high ? [above, topEdge, below] : [below, above];
    const middleTop = middle - height / 2;
    const options = [...positions.map(y => [centered, y] as const), [anchor.right + 6, middleTop],
      [anchor.left - width - 6, middleTop], [centered, below + height / 2],
      [centered, below + height + 2], [centered, above - height - 2]] as const;
    let best = new DOMRect(), bestArea = Infinity;
    const consider = (left: number, top: number) => {
      const area = obstacles.reduce((sum, r) => sum
        + Math.max(0, Math.min(left + width, r.right + 1) - Math.max(left, r.left - 1))
        * Math.max(0, Math.min(top + height, r.bottom + 1) - Math.max(top, r.top - 1)), 0);
      if (area < bestArea) { best = new DOMRect(left, top, width, height); bestArea = area; }
    };
    for (const [x, y] of options) {
      consider(Math.max(leftEdge, Math.min(rightEdge - width, x)),
        Math.max(bounds.top + 2, Math.min(bounds.bottom - height - 2, y)));
      if (!bestArea) break;
    }
    // When all six workshop exits are live, try the nearest free space
    // along another object's edge before overlapping a hit site.
    if (bestArea && !hint) {
      const start = bounds.left + 3, end = bounds.right - width - 3;
      const columns = [Math.max(start, Math.min(end, centered)), start, end];
      const edges = obstacles.flatMap(r => [r.top - height - 3, r.bottom + 3])
        .filter(y => y >= bounds.top + 2 && y + height <= bounds.bottom - 2)
        .flatMap(y => columns.map(x => ({ x, y, distance: Math.hypot(x - centered, y - middleTop) })))
        .sort((a, b) => a.distance - b.distance);
      for (const { x, y } of edges) {
        consider(x, y);
        if (!bestArea) break;
      }
    }
    caption.style.setProperty('--label-x', `${best.left + width / 2 - center}px`);
    caption.style.setProperty('--label-y', `${best.top - anchor.bottom + pin.clientTop}px`);
    // Only one pointer hint appears at once. It never displaces a fixed destination.
    if (!hint) obstacles.push(best);
  }
}

const commands = { walk: 'Walk to', look: 'Look at', talk: 'Talk to', use: 'Use' };

/** Decorate the existing pick targets. Every interaction still uses the captured scene action. */
export function updateVerbMarkers(pins: ReadonlyMap<string, HTMLElement>, objects: readonly SceneObjectView[]) {
  const fewTargets = objects.filter(object => object.verbTarget === 'available').length <= 3;
  let changed = false;
  for (const object of objects) {
    const pin = pins.get(object.id);
    if (!pin) continue;
    const target = object.verbTarget;
    // A region may resolve to the entry anchor. Only the actual position gets
    // a position marker. The Scene list retains both original commands.
    const regionAlias = target === 'current' && object.actions[0]?.id.startsWith('walk-region:');
    if (pin.dataset['verbTarget'] !== (regionAlias ? undefined : target)) changed = true;
    if (!target || regionAlias) delete pin.dataset['verbTarget'];
    else pin.dataset['verbTarget'] = target;
    // The apprentice can walk the aisle while the logical
    // save position remains the same. Name the place, not the moving actor.
    if (target === 'current' && !regionAlias) {
      pin.dataset['positionLabel'] = object.id.endsWith('.preparation') ? 'Prep' : 'Entry';
    } else delete pin.dataset['positionLabel'];
    if (target === 'current') {
      pin.title = `${object.label} · Safe ground`;
    } else if (target === 'unavailable') {
      pin.title = `${object.label} · ${object.actions[0]?.unavailableReason ?? 'Unavailable for this verb'}`;
    } else {
      pin.title = object.label;
    }
    let caption = pin.querySelector<HTMLElement>('.nq-verb-label');
    if (target !== 'available') {
      if (caption) { caption.remove(); changed = true; }
      continue;
    }
    const action = object.actions[0]?.action;
    const exit = object.id.startsWith('exit:');
    const label = exit ? object.label.replace(/^(?:Walk (?:to|toward)|Return toward) (?:the )?/i, '') : object.label;
    const command = (exit && object.label.match(/^(?:Walk|Return) toward/i)?.[0])
      || (action?.kind === 'interact' ? commands[action.verb] : '');
    const hint = !exit && !fewTargets && !object.id.startsWith('spec001:WALK-');
    if (!caption) { caption = pin.ownerDocument.createElement('span'); caption.className = 'nq-verb-label'; pin.append(caption); }
    if (caption.dataset['command'] !== command || caption.textContent !== label || caption.hasAttribute('data-hint') !== hint) {
      caption.dataset['command'] = command;
      caption.textContent = label;
      caption.toggleAttribute('data-hint', hint);
      changed = true;
    }
  }
  const layer = pins.values().next().value?.parentElement;
  if (changed && layer?.isConnected) fitVerbLabels(layer);
}
