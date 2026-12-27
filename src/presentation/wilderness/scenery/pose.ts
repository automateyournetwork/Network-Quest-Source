// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { Object3D } from 'three';
import type { Clock } from './clock.ts';

/** Geometry reacts to the room's disclosed observations only. Restoring a room,
 * changing reading mode and replaying a trace cannot advance the exercise. */
export function pose(room: Object3D, section: HTMLElement, canvas: HTMLCanvasElement,
  reduced: () => boolean, redraw: () => void, win: Clock = section.ownerDocument.defaultView!) {
  const cues: Array<{ key: string; update: (instant: boolean) => void }> = [];
  const frames = new Map<Object3D, number>();
  room.traverse(node => {
    const { cue, value, effect, by } = node.userData;
    if (!cue || !node.visible) return;
    const key = String(cue);
    const rest = node.position.clone();
    const angle = node.rotation.z;
    let previous: boolean | undefined;
    cues.push({ key, update(instant) {
      const active = section.dataset[key] === value;
      if (active === previous) return;
      previous = active;
      if (effect === 'reveal' || effect === 'retire') {
        node.visible = (effect === 'reveal') === active;
        return;
      }
      const from = node.position.clone();
      const end = rest.clone();
      const turn = node.rotation.z;
      const amount = active ? Number(by) : 0;
      if (effect === 'across') end.x += amount;
      if (effect === 'raise') end.y += amount;
      const apply = (t: number) => {
        node.position.lerpVectors(from, end, t);
        if (effect === 'turn') node.rotation.z = turn + (angle + amount - turn) * t;
      };
      win.cancelAnimationFrame(frames.get(node) ?? 0);
      if (instant || reduced()) { apply(1); return; }
      const start = win.performance.now();
      function animate(now: number) {
        const t = reduced() ? 1 : Math.min(1, Math.max(0, now - start) / 370);
        apply(t*t*(3-2*t));
        redraw();
        if (t < 1) frames.set(node, win.requestAnimationFrame(animate));
        else frames.delete(node);
      }
      frames.set(node, win.requestAnimationFrame(animate));
    }});
  });
  function refresh(instant: boolean) {
    for (const { key, update } of cues) {
      update(instant);
      canvas.dataset[key] = section.dataset[key] ?? '';
    }
    if (!instant) redraw();
  }
  const watcher = new MutationObserver(() => refresh(false));
  if (cues.length) watcher.observe(section, { attributes: true, attributeFilter: cues.map(c => 'data-' + c.key) });
  refresh(true);
  return { dispose() {
    watcher.disconnect();
    for (const frame of frames.values()) win.cancelAnimationFrame(frame);
    frames.clear();
  }};
}
