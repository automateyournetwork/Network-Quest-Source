// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { Mesh, type Object3D } from 'three';

/** Per-room allocations from the frozen register. The room owns both
 * cancellation and disposal, just as it does for a separately cast actor. */
const batches: Readonly<Record<string, readonly [number, number]>> = {
  C01: [1, 10], C02: [11, 25], C03: [26, 41],
  C04: [42, 54], C05: [55, 66], C06: [67, 80],
  C07: [81, 92], C08: [93, 104], C09: [105, 119],
  C10: [120, 131], C11: [132, 142], C12: [143, 150],
};

type Loader = (id: string, path: string, use: 'prop-placement') => Promise<{ scene: Object3D }>;

export function loadIronProps(code: string, load: Loader) {
  const bounds = batches[code];
  if (!bounds) return Promise.resolve([]);
  const [first, last] = bounds;
  return Promise.all(Array.from({ length: last-first+1 }, async (_, i) => {
    const tag = 'PR' + String(first+i).padStart(3, '0');
    const assetId = 'spec002:ASSET-' + tag;
    const { scene } = await load(assetId, 'public/assets/spec002/props/' + code + '/' + tag + '.glb', 'prop-placement');
    return { tag, assetId, scene };
  }));
}

/** Each portable GLB is centred on its own pivot. Its registration is a
 * surveyed room socket plus a local displacement in glTF metres. The
 * unaltered Canopy uses existing station, leaf and deck sockets. */
export function fitIronProps(room: Object3D, code: string, props: Awaited<ReturnType<typeof loadIronProps>>) {
  const shutters: { key: string; part: Object3D }[] = [];
  const models = new Map<string, Object3D>();
  for (const { tag, assetId, scene } of props) {
    const pivot = scene.getObjectByName(tag + '_prop');
    const data = pivot?.userData;
    const offset = data?.['offset'];
    const anchor = data?.['anchor'];
    const socket = typeof anchor === 'string' && anchor.startsWith(code + '_') && room.getObjectByName(anchor);
    if (!pivot || !socket || data?.['assetId'] !== assetId || data['subject'] !== 'spec002:' + tag
      || (code !== 'C09' && (socket.name !== code + '_' + tag || socket.userData['subject'] !== assetId))
      || !Array.isArray(offset) || offset.length !== 3 || !offset.every(Number.isFinite)
      || !(pivot.getObjectByName(tag + '_body') instanceof Mesh)) {
      throw Error('Unregistered ' + code + ' prop ' + tag);
    }
    pivot.position.fromArray(offset).add(socket.position);
    models.set(tag,pivot);
    for (const part of pivot.children) {
      const prefix = tag + '_if_';
      if (part.name.startsWith(prefix)) shutters.push({ key: part.name.slice(prefix.length), part });
    }
  }
  return {
    get(tag: string) {
      const prop = models.get(tag);
      if (!prop) throw Error('Missing prop ' + tag);
      return prop;
    },
    show(values: Readonly<Record<string, boolean>>) {
      for (const { key, part } of shutters) {
        if (!Object.hasOwn(values, key)) throw Error('Unbound prop shutter ' + key);
        part.visible = values[key]!;
      }
    },
  };
}
