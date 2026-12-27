// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Painted scenery for the shared 3D stage. W05 and W21 keep their own module.
// A later part adds one scene-layers-N.json file and no code.
import type { Object3D } from 'three';
import './scene-layers.css';

/** Metres of the room, measured from the centre of the view. */
interface Painting { width: number; x?: number; line: number; ground: number }
export interface SceneLayers {
  /** Sky color above the painting in a very tall frame. */
  sky: string;
  /** Modelled backdrop parts that the distance painting stands in for. */
  replaces: string[];
  distance: Painting;
  middle: Painting;
  near: { width: number };
}
interface Stage {
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  room: Object3D;
  redraw: () => void;
  signal: AbortSignal;
}
type Level = 'distance' | 'middle' | 'near';

export const sceneLayers: Readonly<Record<string, SceneLayers>> = Object.assign({},
  ...Object.values(import.meta.glob<Record<string, SceneLayers>>('./scene-layers-*.json', { eager: true, import: 'default' })));
export const layerSize = [1440, 600] as const;
const file = (id: string, level: Level) => import.meta.env.BASE_URL + 'assets/spec007/images/layers/' + id + '-' + level + '.webp';

/** Add each painting once it is whole. The modelled sky stays until then, and
 * for good when the painting is missing or wrong. Abort removes everything. */
export function paintLayers(id: string, { host, canvas, room, redraw, signal }: Stage) {
  const scene = Object.hasOwn(sceneLayers, id) ? sceneLayers[id] : undefined;
  if (!scene || signal.aborted) return;
  const doc = host.ownerDocument;
  function insert(before: Node | null) {
    const frame = doc.createElement('div');
    frame.className = 'nq-scene-layers';
    frame.setAttribute('aria-hidden', 'true');
    host.insertBefore(frame, before);
    return frame;
  }
  const back = insert(canvas), front = insert(null);
  const backdrop = scene.replaces.flatMap(name => room.getObjectByName(id + '_' + name) ?? []);
  signal.addEventListener('abort', () => {
    back.remove();
    front.remove();
    for (const part of backdrop) part.visible = true;
  }, { once: true });

  async function add(level: Level, frame: HTMLElement, numbers: object, side?: string) {
    const img = doc.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.dataset['layer'] = level;
    if (side) img.dataset['side'] = side;
    for (const [key, value] of Object.entries(numbers)) img.style.setProperty('--' + key, String(value));
    img.src = file(id, level);
    await img.decode();
    if (signal.aborted) return;
    if (img.naturalWidth !== layerSize[0] || img.naturalHeight !== layerSize[1]) throw new Error('Wrong painting');
    // The distance always lies behind the middle ground.
    if (level === 'distance') frame.prepend(img);
    else frame.append(img);
    if (level !== 'distance' || backdrop.length !== scene!.replaces.length) return;
    frame.style.setProperty('--sky', scene!.sky);
    for (const part of backdrop) part.visible = false;
    redraw();
  }
  const keep = () => {}; // The room is complete without any painting.
  add('distance', back, scene.distance).catch(keep);
  add('middle', back, scene.middle).catch(keep);
  // The two ends of one painting frame the corners and leave the path open.
  for (const side of ['left', 'right']) add('near', front, scene.near, side).catch(keep);
}
