// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Mesh, Object3D, OrthographicCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MEDIA_LOAD_TIMEOUT_MS } from '../../src/presentation/recovery';
import manifest from '../../assets-src/spec002/images/canopy/manifest.json';
import { artPlacement, mountCanopyArt } from '../../src/ui/canopy-art';
import { canopyImage, canopyPaintings } from '../../src/ui/canopy-art-index';

const plates = ['tramways', 'haulage', 'mooring'] as const;
const manifestRoot = 'assets-src/spec002/images/canopy/';

function checked(record: { path: string; bytes: number; sha256: string }) {
  const bytes = readFileSync(record.path);
  expect(bytes.byteLength).toBe(record.bytes);
  expect(createHash('sha256').update(bytes).digest('hex'), record.path).toBe(record.sha256);
  return bytes;
}

describe('C09 original paintings', () => {
  it('binds five different source jobs, portrait inputs and placed WebPs', () => {
    expect(manifest.assets.map(a => a.name)).toEqual([...plates, 'tree', 'switchmaster']);
    for (const ids of [manifest.assets.map(a => a.eventId), manifest.assets.map(a => a.assetId),
      manifest.assets.map(a => a.original.sha256), manifest.assets.map(a => a.output.sha256)]) {
      expect(new Set(ids).size).toBe(5);
    }
    for (const asset of manifest.assets) {
      const name = asset.name as keyof typeof canopyPaintings;
      const portrait = name === 'switchmaster' || name === 'tree';
      expect(asset.kind).toBe(portrait ? 'portrait' : 'scene-layer');
      expect(asset.original.path).toBe(manifestRoot + 'originals/' + name + '.png');
      const image = checked(asset.original);
      expect(image.subarray(1, 4).toString()).toBe('PNG');
      expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([asset.original.width, asset.original.height]);
      expect(image[25]).toBe(asset.original.alpha ? 6 : 2);
      const request = JSON.parse(checked(asset.request).toString());
      const receipt = JSON.parse(checked(asset.receipt).toString());
      expect(request.transparent_background).toBe(asset.original.alpha);
      expect(request.prompt.length).toBeGreaterThan(0);
      expect(receipt).toMatchObject({ tool: manifest.generator, eventId: asset.eventId });
      expect(receipt.outputHint).toMatch(/\$CODEX_HOME\/generated_images\/[a-f0-9-]+\/exec-[a-f0-9-]+\.png/);
      expect(asset.inputs).toHaveLength(portrait ? 1 : 0);
      expect(request.referenced_image_paths ?? []).toEqual(asset.inputs.map(input => input.path));
      for (const input of asset.inputs) {
        expect(input.from.path).toBe('src/ui/canopy-' + name + '.svg');
        checked(input);
        checked(input.from);
      }
      expect(canopyImage(name)).toBe(import.meta.env.BASE_URL + asset.output.path.slice('public/'.length));
      expect([asset.output.width, asset.output.height]).toEqual(canopyPaintings[name]);
      const bytes = checked(asset.output);
      expect(bytes.subarray(8, 12).toString()).toBe('WEBP');
      expect(bytes.subarray(12, 16).toString()).toBe(asset.output.alpha ? 'VP8X' : 'VP8 ');
      const size = asset.output.alpha
        ? [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1]
        : [bytes.readUInt16LE(26), bytes.readUInt16LE(28)];
      expect(size).toEqual(canopyPaintings[name]);
      expect(asset.output.alpha).toBe(asset.original.alpha);
      if (asset.output.alpha) expect(bytes[20]! & 16).toBe(16);
    }
  });

  it('keeps the painted near corners below the walks across the full camera range', () => {
    for (const ratio of [1.7, 1430 / 725, 1200 / 540, 1270 / 545, 2.53]) {
      const height = 1200 / ratio;
      const bg = artPlacement('tramways', height);
      expect(bg.x - bg.width / 2).toBeLessThan(0);
      expect(bg.x + bg.width / 2).toBeGreaterThan(1200);
      expect(bg.y - bg.width / 4).toBeLessThan(270 - height / 2);
      expect(bg.y + bg.width / 4).toBeGreaterThan(270 + height / 2);
      for (const name of ['haulage', 'mooring'] as const) {
        const p = artPlacement(name, height);
        expect(p.y - p.width / 3).toBeGreaterThan(411.67); // furthest B/C Photon survey mark
        expect(p.x < 600 ? p.x + p.width / 2 : 1200 - p.x + p.width / 2).toBeLessThan(180);
        expect(p.y + p.width / 3).toBeGreaterThan(270 + height / 2);
      }
    }
  });
});

function theatre() {
  const camera = new OrthographicCamera(-10, 10, 4.5, -4.5, .1, 150);
  const skyline = new Object3D();
  const owner = new AbortController();
  const requests: Array<{url:string; done:()=>void; fail:()=>void}> = [];
  const canvas = {
    dataset: {},
    ownerDocument: {
      createElement() {
        const image = {
          src: '', naturalWidth: 0, naturalHeight: 0,
          removeAttribute() { image.src = ''; },
          decode() {
            const id = plates.find(key => image.src.includes(key + '.webp'))!;
            [image.naturalWidth, image.naturalHeight] = canopyPaintings[id];
            return new Promise<void>((done, fail) => requests.push({ url: image.src, done, fail }));
          },
        };
        return image;
      },
    },
  } as unknown as HTMLCanvasElement;
  let redraws = 0;
  const status = { blocked: false, suffix: '', failed() { status.blocked = true; } };
  const paint = mountCanopyArt(canvas, camera, skyline, owner.signal, status, () => redraws++);
  return { paint, camera, skyline, requests, owner, status, canvas, redraws: () => redraws };
}
const settle = () => new Promise<void>(resolve => setImmediate(resolve));

describe('C09 art lifetime', () => {
  it('offers recovery on time with an unsettled decode and keeps a late reply out of the new view', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout','clearTimeout'] });
    const v = theatre();
    try {
      v.paint(false);
      vi.advanceTimersByTime(MEDIA_LOAD_TIMEOUT_MS - 1);
      expect(v.canvas.dataset['art']).toBe('loading');
      vi.advanceTimersByTime(1);
      expect(v.canvas.dataset['art']).toBe('fallback');
      expect(v.status.blocked).toBe(true);
      expect(v.skyline.visible).toBe(true);
      v.status.blocked = false;
      v.status.suffix = '?retry=next';
      v.paint(false);
      for (const request of v.requests.slice(3)) request.done();
      await settle();
      expect(v.canvas.dataset['art']).toBe('ready');
      for (const request of v.requests.slice(0,3)) request.done();
      await settle();
      expect(v.canvas.dataset['art']).toBe('ready');
      expect(v.camera.children).toHaveLength(3);
      expect(v.redraws()).toBe(1);
      expect(vi.getTimerCount()).toBe(0);
      v.paint(true);
      v.paint(false);
      v.owner.abort();
      expect(vi.getTimerCount()).toBe(0);
      expect(v.status.blocked).toBe(false);
    } finally {
      v.owner.abort();
      vi.useRealTimers();
    }
  });

  it('publishes only the complete set, keeps its camera and releases all three maps in low detail', async () => {
    const v = theatre();
    v.paint(true);
    expect(v.requests).toHaveLength(0);
    v.paint(false); v.paint(false);
    expect(v.requests).toHaveLength(3);
    v.requests[2]!.done(); v.requests[0]!.done();
    await settle();
    expect(v.skyline.visible).toBe(true);
    expect(v.camera.children).toHaveLength(0);
    v.requests[1]!.done();
    await settle();
    expect(v.redraws()).toBe(1);
    expect(v.skyline.visible).toBe(false);
    expect(v.camera.children.map(c => c.name)).toEqual(plates.map(name => 'C09_paint_' + name));
    let released = 0;
    for (const child of v.camera.children) {
      if (!(child instanceof Mesh)) throw Error('Missing painting plane');
      child.material.map.addEventListener('dispose', () => released++);
    }
    v.paint(true);
    expect(released).toBe(3);
    expect(v.skyline.visible).toBe(true);
    expect(v.camera.children).toHaveLength(0);
    v.owner.abort();
    expect(released).toBe(3);
  });

  it('keeps a damaged image dormant, accepts a fresh key and discards stale completions', async () => {
    const v = theatre();
    v.paint(false);
    v.requests[0]!.fail();
    await settle();
    expect(v.status.blocked).toBe(true);
    expect(v.canvas.dataset['art']).toBe('fallback');
    expect(v.skyline.visible).toBe(true);
    v.paint(false);
    expect(v.requests).toHaveLength(3);
    v.status.blocked = false;
    v.status.suffix = '?retry=next';
    v.paint(false);
    expect(v.requests.slice(3).every(r => r.url.endsWith('?retry=next'))).toBe(true);
    await settle();
    v.owner.abort();
    for (const req of v.requests) req.done();
    await settle();
    expect(v.redraws()).toBe(0);
    expect(v.camera.children).toHaveLength(0);
    expect(v.status.blocked).toBe(false);
  });
});
