// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layerSize, paintLayers, sceneLayers } from '../../../src/presentation/wilderness/scene-layers.ts';

const levels = ['distance', 'middle', 'near'] as const;
const web = (id: string, level: string) => 'public/assets/spec007/images/layers/' + id + '-' + level + '.webp';

/** Only the few browser parts that the module touches. */
class Box {
  dataset: Record<string, string> = {};
  style = { values: {} as Record<string, string>, setProperty(k: string, v: string) { this.values[k] = v; } };
  children: Box[] = [];
  parent: Box | undefined;
  className = ''; alt = 'unset'; src = ''; draggable = true;
  naturalWidth = 1440; naturalHeight = 600;
  tag: string;
  document: { createElement(tag: string): Box };
  constructor(tag: string, document: { createElement(tag: string): Box }) { this.tag = tag; this.document = document; }
  get ownerDocument() { return this.document; }
  setAttribute() {}
  insertBefore(child: Box, before: Box | null) {
    child.parent = this;
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, child);
  }
  append(child: Box) { this.insertBefore(child, null); }
  prepend(child: Box) { this.insertBefore(child, this.children[0] ?? null); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); }
  decode = () => new Promise<void>((yes, no) => { this.finish = ok => ok ? yes() : no(new Error('No picture')); });
  finish = (_ok: boolean) => {};
}
function stage(id = 'W01', parts = ['skylight', 'ridge']) {
  const images: Box[] = [];
  const document = { createElement(tag: string): Box {
    const box = new Box(tag, document);
    if (tag === 'img') images.push(box);
    return box;
  } };
  const host = new Box('div', document), canvas = new Box('canvas', document);
  host.append(canvas);
  const nodes = new Map(parts.map(name => [id + '_' + name, { visible: true }]));
  const redraw = vi.fn(), controller = new AbortController();
  paintLayers(id, { host, canvas, room: { getObjectByName: (name: string) => nodes.get(name) }, redraw, signal: controller.signal } as never);
  const settle = async (level: string, ok = true) => {
    for (const img of images.filter(i => i.dataset['layer'] === level)) img.finish(ok);
    await new Promise(done => setTimeout(done));
  };
  const sky = () => [...nodes.values()].map(n => n.visible);
  return { host, canvas, images, redraw, controller, settle, sky };
}
afterEach(() => vi.restoreAllMocks());

describe('painted scene layers', () => {
  it('lists complete rooms with their own files', () => {
    const rooms = Object.keys(sceneLayers);
    expect(rooms).toEqual(expect.arrayContaining(['W01', 'W02', 'W03', 'W04']));
    expect(rooms).not.toContain('W05');
    expect(rooms).not.toContain('W21');
    const seen = new Set<string>();
    for (const id of rooms) {
      const scene = sceneLayers[id]!;
      expect(scene.sky).toMatch(/^#[0-9a-f]{6}$/);
      expect(scene.replaces.length).toBeGreaterThan(0);
      // The camera shows up to 24.6 m at 1280 by 720.
      expect(scene.distance.width).toBeGreaterThanOrEqual(24.6);
      for (const p of [scene.distance, scene.middle]) {
        expect(p.line).toBeGreaterThan(0);
        expect(p.line).toBeLessThan(1);
      }
      expect(scene.near.width).toBeLessThanOrEqual(8);
      for (const level of levels) {
        const data = readFileSync(web(id, level));
        expect(data.subarray(8, 12).toString()).toBe('WEBP');
        expect(data.length).toBeLessThan(150_000);
        seen.add(createHash('sha256').update(data).digest('hex'));
      }
    }
    expect(seen.size).toBe(rooms.length * 3);
  });

  it('puts the view behind the canvas and the corners in front', async () => {
    const s = stage();
    // The middle may arrive first. The distance still goes behind it.
    for (const level of ['middle', 'near', 'distance']) await s.settle(level);
    const [back, canvas, front] = s.host.children;
    expect(canvas).toBe(s.canvas);
    expect(back!.children.map(i => i.dataset['layer'])).toEqual(['distance', 'middle']);
    expect(front!.children.map(i => i.dataset['side'])).toEqual(['left', 'right']);
    expect(s.images.every(i => i.alt === '' && !i.draggable)).toBe(true);
    expect(s.images[0]!.src).toContain('assets/spec007/images/layers/W01-distance.webp');
  });

  it('keeps the modelled sky until the distance is ready, and gives it back', async () => {
    const s = stage();
    await s.settle('middle');
    expect(s.sky()).toEqual([true, true]);
    expect(s.redraw).not.toHaveBeenCalled();
    await s.settle('distance');
    expect(s.sky()).toEqual([false, false]);
    expect(s.redraw).toHaveBeenCalledOnce();
    s.controller.abort();
    expect(s.sky()).toEqual([true, true]);
    expect(s.host.children).toEqual([s.canvas]);
  });

  it('leaves the room as it was when a file is missing or wrong', async () => {
    const s = stage();
    for (const img of s.images) if (img.dataset['layer'] === 'middle') img.naturalWidth = 384;
    await s.settle('distance', false);
    await s.settle('middle');
    await s.settle('near', false);
    expect(s.sky()).toEqual([true, true]);
    expect(s.host.children.flatMap(c => c.children)).toEqual([]);
  });

  it('drops a picture that arrives after the room has closed', async () => {
    const s = stage();
    s.controller.abort();
    for (const level of levels) await s.settle(level);
    expect(s.sky()).toEqual([true, true]);
    expect(s.redraw).not.toHaveBeenCalled();
    expect(s.host.children).toEqual([s.canvas]);
  });

  it('keeps the whole model when a named part is absent', async () => {
    const s = stage('W01', ['skylight']);
    await s.settle('distance');
    expect(s.sky()).toEqual([true]);
  });

  it('does nothing in a room without data', () => {
    for (const id of ['W05', 'W21', 'toString']) expect(stage(id).host.children).toHaveLength(1);
  });

  it('uses the one export size', () => expect(layerSize).toEqual([1440, 600]));
});
