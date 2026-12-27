// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { Vector3, type Object3D, type OrthographicCamera } from 'three';
import type { Targets } from './room.ts';

/** A single native button per station. The hit is its transparent extension,
 * so the frame remains free to replace the caption when the verb changes. */
export function projectButtons(host: HTMLElement, targets: Targets,
  node: (name: string) => Object3D, camera: OrthographicCamera, room: Object3D) {
  const doc = host.ownerDocument;
  const section = host.parentElement!;
  const row = doc.createElement('div');
  row.className = 'nq-scenery-row';
  const stations = Object.entries(targets).map(([key, button]) => {
    const shape = node('control_' + key);
    const size: unknown = shape.userData['size'];
    if (!Array.isArray(size) || size.length !== 2 || !size.every(n => Number.isFinite(n) && n > 0))
      throw new Error('Invalid hit: ' + key);
    return { key, button, width: Number(size[0]), height: Number(size[1]), slot: doc.createComment(key),
      label: node('label_' + key).getWorldPosition(new Vector3()), hit: shape.getWorldPosition(new Vector3()) };
  });
  // The optional discovery buttons are owned by the shared Nearby shelf.
  // Project only the authored detail (for example, the heel on the footbridge).
  const nearby = [...section.parentElement!.querySelectorAll<HTMLButtonElement>(':scope > .nq-nearby [data-target]')];
  const details: { button: HTMLButtonElement; point: Vector3; width: number; height: number }[] = [];
  room.traverse(shape => {
    const id = shape.userData['nearby'];
    if (!id) return;
    const button = nearby.find(item => item.dataset['target'] === id);
    const size: unknown = shape.userData['size'];
    if (!button || !Array.isArray(size) || size.length !== 2 || !size.every(n => Number.isFinite(n) && n > 0)) return;
    details.push({ button, point: shape.getWorldPosition(new Vector3()), width: Number(size[0]), height: Number(size[1]) });
  });
  const focused = () => stations.find(s => s.button === doc.activeElement)?.button;
  const prior = focused();
  host.classList.add('nq-scenery-art');
  section.classList.add('nq-scenery');
  section.append(row);
  for (const { key, button, slot } of stations) {
    button.replaceWith(slot);
    button.dataset['stop'] = key;
    row.append(button);
  }
  for (const { button } of details) button.classList.add('nq-nearby-hit');
  prior?.focus({ preventScroll: true });
  return {
    highlight(place: string) {
      for (const { button, key } of stations) button.toggleAttribute('data-here', key === place);
    },
    layout(w: number, h: number) {
      const unit = w / (camera.right * 2);
      for (const { button, point, width, height } of details) {
        const p = point.clone().project(camera);
        button.style.setProperty('--hit-x', ((1 + p.x) * w / 2) + 'px');
        button.style.setProperty('--hit-y', ((1 - p.y) * h / 2) + 'px');
        button.style.setProperty('--hit-width', Math.max(44, width * unit) + 'px');
        button.style.setProperty('--hit-height', Math.max(44, height * unit) + 'px');
      }
      for (const { button, label, hit, width, height } of stations) {
        const point = label.clone().project(camera);
        const delta = hit.clone().project(camera).sub(point);
        button.style.setProperty('--stop-x', (50 + 50 * point.x) + '%');
        button.style.setProperty('--stop-y', (50 - 50 * point.y) + '%');
        button.style.setProperty('--hit-x', (delta.x * w / 2) + 'px');
        button.style.setProperty('--hit-y', (-delta.y * h / 2) + 'px');
        button.style.setProperty('--hit-width', Math.max(44, width * unit) + 'px');
        button.style.setProperty('--hit-height', Math.max(44, height * unit) + 'px');
      }
    },
    dispose() {
      const active = focused();
      for (const { button } of details) {
        button.classList.remove('nq-nearby-hit');
        for (const prop of ['hit-x','hit-y','hit-width','hit-height']) button.style.removeProperty('--' + prop);
      }
      for (const { button, slot } of stations) {
        for (const prop of ['stop-x','stop-y','hit-x','hit-y','hit-width','hit-height'])
          button.style.removeProperty('--' + prop);
        delete button.dataset['stop'];
        delete button.dataset['here'];
        slot.replaceWith(button);
      }
      row.remove();
      host.classList.remove('nq-scenery-art');
      section.classList.remove('nq-scenery');
      active?.focus({ preventScroll: true });
    },
  };
}
