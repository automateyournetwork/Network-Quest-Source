// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { publicPaths } from '../../config.ts';
import './sprite.css';

/** The rendered sprite: one still of Fibber, rendered in Blender from W05.blend on the Stride frame
 * of his Dispatch motion. The record in words is the result. The still only sits beside it. */
export const fibberSprite = {
  id: 'spec007:SPRITE-fibber',
  path: 'assets/spec007/sprites/fibber.webp',
  width: 480,
  height: 450,
  alt: 'Fibber the rabbit mid-stride, a forwarding card tucked under one arm. A still picture.',
} as const;

/** Put Fibber's still beside the text record of a local send. The figure holds no words that the
 * record lacks, is not announced as a result, stays hidden until its file has loaded at the right
 * size, and leaves nothing behind if the file is missing, wrong or slow. */
export function stillBeside(doc: Document, record: HTMLElement, sprite = fibberSprite, base = publicPaths.gameBase) {
  const figure = doc.createElement('figure');
  figure.className = 'nq-sprite';
  figure.dataset['sprite'] = sprite.id;
  figure.dataset['state'] = 'loading';
  figure.hidden = true;
  const img = doc.createElement('img');
  img.alt = sprite.alt;
  img.width = sprite.width;
  img.height = sprite.height;
  img.draggable = false;
  img.decoding = 'async';
  const drop = () => { figure.remove(); img.onload = img.onerror = null; };
  img.onerror = drop;
  img.onload = () => {
    if (img.naturalWidth !== sprite.width || img.naturalHeight !== sprite.height) return drop();
    figure.hidden = false;
    figure.dataset['state'] = 'ready';
  };
  figure.append(img);
  record.prepend(figure);
  img.src = base + sprite.path;
  return figure;
}
