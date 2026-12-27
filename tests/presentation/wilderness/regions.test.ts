// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import register from '../../../assets-src/spec007/images/regions/regions.json';
import inventory from '../../../assets-src/spec007/inventory.json';
import map from '../../../content/spec007/map.json';
import production from '../../../content/spec007/production.json';
import { cardTimes, createRegionCards, crossing, regionArt, regions } from '../../../src/presentation/wilderness/regions';

const room = (code: string) => 'spec007:' + code;
const regionIn = new Map(map.rooms.map(r => [r.id, r.region]));

describe('Region cards · names, art and roster', () => {
  it('matches the seven production regions and their planned files', () => {
    expect(regions.map(({ id, name, palette }) => ({ id, name, palette })))
      .toEqual(production.regions.map(({ id, name, palette }) => ({ id, name, palette })));
    const planned = (inventory.additional as { task: string; runtime?: string; id: string }[]).filter(row => row.task === 'T211');
    expect(planned.map(row => row.runtime)).toEqual(regions.map((_, i) => regionArt(i)));
    expect(register.cards.map(c => [c.id, 'public/' + regionArt(regions.findIndex(r => r.id === c.region))]))
      .toEqual(planned.map((row, i) => [row.id, register.cards[i]!.export.path]));
  });

  it('pins each drawing, which uses only its own four swatches', () => {
    for (const [i, card] of register.cards.entries()) {
      for (const { path, bytes, sha256 } of [card.source, card.export]) {
        const data = readFileSync(path);
        expect([data.length, createHash('sha256').update(data).digest('hex')]).toEqual([bytes, sha256]);
      }
      const svg = readFileSync(card.source.path, 'utf8');
      expect(new Set(svg.match(/#[\da-f]{6}\b/g))).toEqual(new Set(regions[i]!.palette));
      expect(svg).not.toMatch(/<image|href|url\(/);
    }
    expect(new Set(register.cards.map(c => c.export.sha256)).size).toBe(7);
  });

  it('prints pale words on the dark swatch at 4.5 to 1 or better', () => {
    const light = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
      return .2126 * r! + .7152 * g! + .0722 * b!;
    };
    for (const { palette } of regions) expect((light(palette[3]) + .05) / (light(palette[0]) + .05)).toBeGreaterThan(4.5);
  });
});

describe('Region cards · the arrival rule', () => {
  it('announces exactly the walks whose ends lie in different regions, both ways', () => {
    let crossed = 0;
    for (const { from, to } of map.edges) for (const [a, b] of [[from, to], [to, from]] as const) {
      const expected = regionIn.get(a) === regionIn.get(b) ? -1 : regions.findIndex(r => r.id === regionIn.get(b));
      expect(crossing(a, b)).toBe(expected);
      if (expected >= 0) crossed++;
    }
    expect(crossed).toBeGreaterThanOrEqual(14);
  });
  it('welcomes a new expedition, and stays quiet for the same room or an unknown one', () => {
    expect(crossing(undefined, room('W01'))).toBe(0);
    expect(crossing(null, room('W24'))).toBe(6);
    for (const { id } of map.rooms) expect(crossing(id, id)).toBe(-1);
    expect(crossing(undefined, 'spec002:C12')).toBe(-1);
  });
});

/** Only the members a card touches. Layout and speech are browser checks. */
class Fake extends EventTarget {
  dataset: Record<string, string> = {}; attributes: Record<string, string> = {}; children: Fake[] = [];
  parent: Fake | null = null; textContent = ''; className = ''; alt = '?'; src = '';
  onerror: (() => void) | null = null; onclick: (() => void) | null = null;
  contains(node: unknown): boolean { return node === this || this.children.some(n => n.contains(node)); }
  style = { setProperty: () => undefined };
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  append(...nodes: Fake[]) { for (const n of nodes) { n.parent = this; this.children.push(n); } }
  after(...nodes: Fake[]) { this.parent!.append(...nodes); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); this.parent = null; }
  closest() { return { dataset: { motion: 'system' } }; }
}
function stage(last?: string, reduced = false) {
  const live = new Set<string>();
  class Doc extends Fake {
    defaultView = { matchMedia: () => ({ matches: reduced }) };
    createElement() { return new Fake(); }
    override addEventListener(...args: Parameters<EventTarget['addEventListener']>) { live.add(args[0]); super.addEventListener(...args); }
    override removeEventListener(...args: Parameters<EventTarget['removeEventListener']>) { live.delete(args[0]); super.removeEventListener(...args); }
  }
  const doc = new Doc();
  const cards = createRegionCards(doc as unknown as Document, last);
  let host = new Fake();
  return {
    doc, cards, live,
    // Each arrival brings a new frame, exactly as the journey installs one.
    arrive(code: string) {
      host = new Fake();
      const place = new Fake();
      host.append(place);
      cards.arrive(place as unknown as HTMLElement, room(code));
    },
    card: () => host.children.find(n => n.className === 'nq-region-card'),
    said: () => host.children.find(n => n.className === 'nq-region-said'),
    press(type: string, more = {}, target?: Fake) {
      const event = Object.assign(new Event(type, { cancelable: true }), more);
      if (target) Object.defineProperty(event, 'target', { value: target });
      doc.dispatchEvent(event);
      return event;
    },
  };
}

describe('Region cards · one card in the room', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('Document', class { /* No fake is a document. */ }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('shows, names the region once and leaves without a trace', () => {
    const { arrive, card, said, live } = stage(room('W08'));
    arrive('W09');
    expect(card()!.dataset).toEqual({ region: 'III' });
    expect(card()!.attributes).toEqual({ 'aria-hidden': 'true' });
    expect(said()!.attributes).toEqual({ role: 'status' });
    expect(said()!.textContent).toBe('');
    vi.advanceTimersByTime(cardTimes.say);
    expect(said()!.textContent).toBe('Region 3: The Forest.');
    vi.advanceTimersByTime(cardTimes.stay - cardTimes.say);
    expect(card()!.dataset).toHaveProperty('leaving');
    vi.advanceTimersByTime(cardTimes.fade);
    expect(card()).toBeUndefined();
    expect(live.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('closes on a key or press, lets that input through and still names the region', () => {
    for (const type of ['keydown', 'pointerdown']) {
      const { arrive, card, said, press, live } = stage(room('W12'));
      arrive('W13');
      // The key that made the journey may still be held down.
      press('keydown', { repeat: true });
      expect(card()).toBeDefined();
      expect(press(type).defaultPrevented).toBe(false);
      expect(card()).toBeUndefined();
      expect(live.size).toBe(0);
      vi.runAllTimers();
      expect(said()!.textContent).toBe('Region 4: Sovereign Realms.');
    }
  });

  it('closes only itself on a press on the plate, and not before the press completes', () => {
    const { arrive, card, press, live } = stage(room('W12'));
    arrive('W13');
    const plate = card()!.children[0]!;
    press('pointerdown', {}, plate.children[1]);
    expect(card()).toBeDefined();
    plate.onclick!();
    expect([card(), live.size]).toEqual([undefined, 0]);
    vi.runAllTimers();
  });

  it('never repeats inside a region or after a restore, and returns on a later visit', () => {
    const { arrive, card, said } = stage(room('W14'));
    arrive('W14');
    expect([card(), said()]).toEqual([undefined, undefined]);
    arrive('W13');
    expect(card()).toBeUndefined();
    arrive('W12');
    expect(card()!.dataset['region']).toBe('III');
    arrive('W11');
    expect(card()).toBeUndefined();
    arrive('W13');
    expect(card()!.dataset['region']).toBe('IV');
    vi.runAllTimers();
  });

  it('stops an unfinished card and its announcement on the next move or exit', () => {
    const { arrive, card, said, cards, live } = stage();
    arrive('W01');
    expect(card()!.dataset['region']).toBe('I');
    const first = said()!;
    arrive('W05');
    expect(card()!.dataset['region']).toBe('II');
    vi.advanceTimersByTime(cardTimes.say);
    expect(first.textContent).toBe('');
    cards.dispose();
    cards.dispose();
    expect([card(), said(), live.size, vi.getTimerCount()]).toEqual([undefined, undefined, 0, 0]);
  });

  it('marks the still version and drops a picture that fails', () => {
    const { arrive, card } = stage(room('W18'), true);
    arrive('W24');
    expect(card()!.dataset).toHaveProperty('still');
    const plate = card()!.children[0]!, [art] = plate.children;
    expect(art!.alt).toBe('');
    expect(art!.src).toMatch(/region-7\.webp$/);
    art!.onerror!();
    expect(plate.children.map(n => n.textContent)).toEqual(['Region VII', 'Edge of the World']);
    vi.runAllTimers();
  });
});
