// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationMixer, Group, Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import detail from '../../assets-src/spec004/detail.json';
import room from '../../content/spec001/rooms/R01.json';
import composition from '../../content/spec001/presentation/R01.json';
import { acquireFitting, fittings, mountFittings } from '../../src/presentation/model-detail';
import { createResourcePool, createResourceScope } from '../../src/presentation/resource-pool';
import { createRoomResource, modelResidency, type RoomResource } from '../../src/presentation/three-room';

const limits = { maxEntries: 1, maxInFlight: 1, maxPrefetch: 0, maxBytes: 4_194_304, maxLeases: 3 };
const parse = (bytes: Uint8Array) => new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
function meshes(root: Object3D) {
  const found: Mesh[] = [];
  root.traverse(node => { if (node instanceof Mesh) found.push(node); });
  return found;
}

afterEach(() => { vi.useRealTimers(); });

describe('optional lift and costume models', () => {
  it('fits the exported sockets to the original subjects and keeps the animated joints in register', async () => {
    const sources = await Promise.all(fittings.map(async fitting => {
      const record = detail.exports.find(item => item.path === fitting.exportPath)!;
      const bytes = await readFile(record.path);
      expect(bytes.byteLength).toBe(record.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(record.sha256);
      const gltf = await parse(bytes);
      expect(modelResidency(gltf)).toBeLessThanOrEqual(fitting.bytes);
      expect(gltf.animations).toHaveLength(0);
      const parts = meshes(gltf.scene);
      expect(parts).toHaveLength(record.primitives);
      expect(parts.reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0)).toBe(record.triangles);
      expect(gltf.scene.children.map(part => part.name).sort()).toEqual(record.mounts.map(name => 'trim__' + name).sort());
      return gltf.scene;
    }));
    const expected = detail.exports.flatMap(item => item.mounts);
    expect(expected).toHaveLength(17);
    const mounted: string[] = [];
    for (const model of composition.models) {
      const binding = room.mediaBindings.find(item => item.assetId === model.assetId)!;
      const base = await parse(await readFile(binding.exportPath));
      const root = clone(base.scene);
      const joints = mountFittings(root, sources);
      const subject = model.semanticId.split(':')[1]!;
      expect(joints.sort()).toEqual(expected.filter(name => name.startsWith(subject + '_')).sort());
      expect(mountFittings(root, sources)).toEqual([]);
      mounted.push(...joints);
      for (const name of joints) {
        const part = root.getObjectByName('trim__' + name)!;
        expect(part.parent).toBe(root.getObjectByName(name));
        expect(base.scene.getObjectByName(part.name)).toBeUndefined();
        const original = sources.flatMap(source => source.children).find(node => node.name === part.name)!;
        expect(part).not.toBe(original);
        const copies = meshes(part), originals = meshes(original);
        expect(copies.length).toBeGreaterThan(0);
        expect(copies).toHaveLength(originals.length);
        for (const [index, copy] of copies.entries()) {
          expect(copy).not.toBe(originals[index]);
          expect(copy.geometry).toBe(originals[index]!.geometry);
          expect(copy.material).toBe(originals[index]!.material);
        }
      }
      if (subject !== 'CH01') continue;
      const mixer = new AnimationMixer(root);
      const knee = root.getObjectByName('CH01_knee_L')!;
      root.updateMatrixWorld();
      const initial = knee.matrixWorld.clone();
      mixer.clipAction(base.animations.find(clip => clip.name === 'walk')!).play();
      mixer.setTime(.25);
      root.updateMatrixWorld();
      expect(knee.matrixWorld.equals(initial)).toBe(false);
      for (const name of joints) {
        const part = root.getObjectByName('trim__' + name)!;
        expect(part.matrixWorld.equals(part.parent!.matrixWorld)).toBe(true);
      }
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    }
    expect(mounted.sort()).toEqual(expected.sort());
  });

  it('ignores unknown, unnamed and duplicate sockets, even on an unnamed model', () => {
    const root = new Group(), joint = new Group(), source = new Group();
    joint.name = 'CH01_head';
    root.add(joint);
    for (const name of ['CH01_head', 'trim__', 'trim__missing', 'trim__CH01_head', 'trim__CH01_head']) {
      const part = new Group();
      part.name = name;
      source.add(part);
    }
    expect(mountFittings(root, [source, source])).toEqual(['CH01_head']);
    expect(root.children).toHaveLength(1);
    expect(joint.children).toHaveLength(1);
    expect(source.children).toHaveLength(5);
  });

  it('shares a decoded costume, rejects a canceled cache hit and disposes only on last release', async () => {
    const pool = createResourcePool<RoomResource>(limits);
    const first = createResourceScope(pool), second = createResourceScope(pool);
    const costume = fittings[0];
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(await readFile(costume.exportPath)));
    const spec = createRoomResource(costume, '/game/', globalThis.document, { bytes: costume.bytes });
    const departing = createResourceScope(pool);
    const pending = acquireFitting(departing, spec);
    const shared = Promise.all([acquireFitting(first, spec), acquireFitting(second, spec)]);
    departing.dispose();
    await expect(pending).resolves.toBeNull();
    const [a, b] = await shared;
    expect(a).toBeTruthy();
    expect(b).toBe(a);
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/game/assets/models/detail/apprentice.glb', expect.anything());
    const mesh = meshes(a!.scene)[0]!;
    const geometry = vi.spyOn(mesh.geometry, 'dispose');
    const material = vi.spyOn(Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material, 'dispose');
    const canceled = createResourceScope(pool);
    const cached = acquireFitting(canceled, spec);
    canceled.dispose();
    await expect(cached).resolves.toBeNull();
    first.dispose();
    expect(pool.stats()).toMatchObject({ leases: 1, residentBytes: modelResidency(a!) });
    expect(geometry).not.toHaveBeenCalled();
    expect(material).not.toHaveBeenCalled();
    second.dispose();
    pool.dispose();
    expect(geometry).toHaveBeenCalledTimes(1);
    expect(material).toHaveBeenCalledTimes(1);
    expect(pool.stats()).toMatchObject({ entries: 0, leases: 0, reservedBytes: 0, residentBytes: 0, disposalErrors: 0 });
  });

  it('keeps a timed-out decode charged until its late rejection and handles capacity failure', async () => {
    vi.useFakeTimers();
    const pool = createResourcePool<RoomResource>(limits);
    const scope = createResourceScope(pool);
    let reject!: (error: Error) => void;
    const loading = new Promise<never>((_, fail) => { reject = fail; });
    const load = vi.fn((_signal: AbortSignal) => loading);
    const spec = { key: 'lift', load, dispose: vi.fn(), bytes: fittings[1].bytes };
    const pending = acquireFitting(scope, spec);
    await vi.advanceTimersByTimeAsync(8_000);
    await expect(pending).resolves.toBeNull();
    expect(load.mock.calls[0]![0].aborted).toBe(true);
    expect(pool.stats()).toMatchObject({ leases: 0, inFlight: 1, reservedBytes: spec.bytes });
    await expect(acquireFitting(scope, spec)).resolves.toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    reject(new Error('decoder stopped after timeout'));
    await vi.advanceTimersByTimeAsync(0);
    expect(pool.stats()).toMatchObject({ leases: 0, entries: 0, inFlight: 0, reservedBytes: 0, disposalErrors: 0 });
    expect(spec.dispose).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    scope.dispose();
    pool.dispose();
  });
});
