// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { hallCast } from '../../content/hall-dialogue.ts';
import { lanternCast, lanternPortrait } from '../../content/lantern-dialogue.ts';
import type { HallStage } from './hall-scene.ts';
import type { LanternStage } from './lantern-scene.ts';
import './reference-images.css';

const root = 'assets/spec007/images/';
const portraits = new Map<string, string>();
for (const speaker of Object.keys(hallCast)) {
  portraits.set('spec007:PORTRAIT-' + speaker, root + 'portraits/' + speaker + '.webp');
}
for (const speaker of Object.keys(lanternCast) as (keyof typeof lanternCast)[]) {
  portraits.set(lanternPortrait(speaker), speaker === 'arp-seal'
    ? 'assets/spec002/images/portraits/arp-seal.webp'
    : root + 'portraits/' + speaker + '.webp');
}

/** The ordinary client resolves public files by base path. Offline review can embed the same exports. */
export function createReferenceImages(resolve: (publicPath: string) => string = path => import.meta.env.BASE_URL + path) {
  function decorate(stage: HallStage | LanternStage, id: 'W05' | 'W21') {
    const { host, room, redraw } = stage;
    const night = id === 'W21' ? room.getObjectByName('W21_night') : undefined;
    const wasVisible = night?.visible;
    const layers: HTMLImageElement[] = [];
    const canvas = host.querySelector('canvas');
    function layer(level: 'distance' | 'middle' | 'near', side?: 'left' | 'right') {
      const img = host.ownerDocument.createElement('img');
      img.className = 'nq-painted-layer';
      img.dataset['layer'] = level;
      if (side) img.dataset['side'] = side;
      img.alt = '';
      img.draggable = false;
      // Keep the native night sky while the distance art is missing or still loading.
      if (night && level === 'distance') img.onload = () => { night.visible = false; redraw(); };
      img.onerror = () => img.remove();
      layers.push(img);
      img.src = resolve(root + 'layers/' + id + '-' + level + '.webp');
      const behind = level === 'distance' || (id === 'W21' && level === 'middle');
      host.insertBefore(img, behind ? canvas : null);
    }
    function dispose() {
      for (const img of layers) {
        img.onload = img.onerror = null;
        img.remove();
      }
      if (night && wasVisible !== undefined) night.visible = wasVisible;
    }
    try {
      layer('distance');
      if (id === 'W05') {
        layer('middle', 'left');
        layer('middle', 'right');
      } else layer('middle');
      // Crop the two ends of one foreground independently to preserve an open walk path.
      layer('near', 'left');
      layer('near', 'right');
    } catch {
      dispose();
    }
    return { dispose };
  }
  return {
    decorateHallImages: (stage: HallStage) => decorate(stage, 'W05'),
    decorateLanternImages: (stage: LanternStage) => decorate(stage, 'W21'),
    referencePortrait(portraitId: string) {
      const path = portraits.get(portraitId);
      return path && resolve(path);
    },
  };
}

export const { decorateHallImages, decorateLanternImages, referencePortrait } = createReferenceImages();
