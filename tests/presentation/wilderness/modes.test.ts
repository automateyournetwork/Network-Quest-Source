// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { chain, modes, observe, paintingsIn, spriteRooms, spriteShows } from '../../../src/presentation/wilderness/modes.ts';
import { fibberSprite, stillBeside } from '../../../src/presentation/wilderness/sprite.ts';
import { sceneLayers } from '../../../src/presentation/wilderness/scene-layers.ts';

describe('presentation modes', () => {
  it('names the three specified modes, two fallbacks and the rendered sprite, all shipped', () => {
    expect(modes.map(m => [m.id, m.state])).toEqual([
      ['layered', 'shipped'], ['realtime', 'shipped'], ['illustrated', 'shipped'], ['text', 'shipped'], ['sprite', 'shipped'],
    ]);
  });
  it('reads a room from its markup', () => {
    const room = 'W01', paintings = paintingsIn(room);
    expect(observe({ room, scenery: 'loading', table: false, paintings: 0 })).toBe('loading');
    expect(observe({ room, scenery: undefined, table: false, paintings: 0 })).toBe('loading');
    expect(observe({ room, scenery: 'ready', table: false, paintings })).toBe('layered');
    expect(observe({ room, scenery: 'ready', table: false, paintings: 0 })).toBe('realtime');
    expect(observe({ room, scenery: 'ready', table: false, paintings: 2 })).toBe('realtime');
    expect(observe({ room, scenery: 'fallback', table: false, paintings: 0 })).toBe('illustrated');
    // The table retires the scene, so it wins over whatever else shows.
    expect(observe({ room, scenery: 'ready', table: true, paintings })).toBe('text');
    expect(observe({ room, scenery: undefined, table: true, paintings: 0 })).toBe('text');
  });
  it('loses graphics in a fixed order that always ends in text', () => {
    expect(chain('layered')).toEqual(['layered', 'realtime', 'illustrated', 'text']);
    expect(chain('sprite')).toEqual(['sprite', 'text']);
    for (const mode of modes) expect(chain(mode.id).at(-1)).toBe('text');
  });
  it('agrees with the painting module: three levels and four images', () => {
    const [room] = Object.values(sceneLayers);
    expect(room).toBeDefined();
    // distance, middle, and the near level that is drawn twice
    expect(Object.keys(room!).filter(k => ['distance', 'middle', 'near'].includes(k))).toHaveLength(3);
    expect([paintingsIn('W01'), paintingsIn('W05'), paintingsIn('W21')]).toEqual([4, 5, 4]);
    // The hall paints its middle ground in two parts. A set of four is not complete there.
    expect(observe({ room: 'W05', scenery: 'ready', table: false, paintings: 4 })).toBe('realtime');
    expect(observe({ room: 'W05', scenery: 'ready', table: false, paintings: 5 })).toBe('layered');
  });
  it('shows the sprite only beside a record, outside Text scene, once its file loaded whole', () => {
    expect(spriteRooms).toEqual({ W05: fibberSprite.id });
    expect(spriteShows('W05', false, true)).toBe(true);
    expect(spriteShows('W05', true, true)).toBe(false);
    expect(spriteShows('W05', false, false)).toBe(false);
    expect(spriteShows('W06', false, true)).toBe(false);
  });
  it('puts the still beside the words, hides it until it loads whole and drops it when the file fails', () => {
    // No DOM library is installed: a small stand-in with only what the still uses.
    class Node {
      hidden = false; className = ''; alt = ''; src = ''; width = 0; height = 0; draggable = true; decoding = '';
      naturalWidth = 0; naturalHeight = 0; dataset: Record<string, string> = {}; kids: Node[] = []; parent: Node | undefined = undefined;
      onload: (() => void) | null = null; onerror: (() => void) | null = null; constructor(public text = '') {}
      append(...n: Node[]) { for (const k of n) { k.parent = this; this.kids.push(k); } }
      prepend(...n: Node[]) { for (const k of n) k.parent = this; this.kids.unshift(...n); }
      remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = undefined; }
      get words(): string { return this.text + this.kids.filter(k => !(k instanceof Img)).map(k => k.words).join(''); }
    }
    class Img extends Node {}
    const doc = { createElement: (tag: string) => tag === 'img' ? new Img() : new Node() } as unknown as Document;
    const asNode = (n: Node) => n as unknown as HTMLElement;
    const make = () => { const r = new Node(); r.append(new Node('The gavel falls · Dispatch 1 of 6')); return r; };

    const record = make(), before = record.words;
    const figure = stillBeside(doc, asNode(record), fibberSprite, '/game/') as unknown as Node;
    const img = figure.kids[0] as Img;
    expect(record.kids[0]).toBe(figure);
    expect(img.src).toBe('/game/assets/spec007/sprites/fibber.webp');
    expect(img.alt).not.toBe('');
    expect(figure.hidden).toBe(true);
    expect(record.words).toBe(before);
    Object.assign(img, { naturalWidth: 480, naturalHeight: 450 });
    img.onload!();
    expect(figure.hidden).toBe(false);
    expect(record.words).toBe(before);

    const wrong = make(), odd = stillBeside(doc, asNode(wrong), fibberSprite, '/game/') as unknown as Node;
    Object.assign(odd.kids[0]!, { naturalWidth: 64, naturalHeight: 64 });
    (odd.kids[0] as Img).onload!();
    expect(wrong.kids).toHaveLength(1);
    expect(wrong.words).toBe(before);

    const missing = make();
    ((stillBeside(doc, asNode(missing), fibberSprite, '/game/') as unknown as Node).kids[0] as Img).onerror!();
    expect(missing.kids).toHaveLength(1);
    expect(missing.words).toBe(before);
  });
});
