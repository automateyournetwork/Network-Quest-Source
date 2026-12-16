// Copyright 2026 John Capobianco and Network Quest contributors. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { chapters } from '../../src/manual/iron-city/chapters';
import { rooms, charters } from '../../content/spec002/world.json';
import { pages } from '../../content/spec002/items/hearing-docket.json';
import { sort, loom, choir } from '../../content/spec002/minigames/practices.json';
import { repairs } from '../../content/spec002/rooms/C11.json';
import { verdictsByCharter } from '../../src/services/campaign-policy.generated.json';
import { serviceOrders, shutdownOrder } from '../../src/ui/span-instrument';

// These checks cover the manuscript before it acquires a public reader URL.
// The private browser proof reads the rendered pages and checks their links.
function lines(id: string) {
  const leaf = chapters.find(page => page.id === id)!;
  return leaf.body.flatMap(block => 'paragraph' in block ? [[...block.paragraph]]
    : block.entries.map(([term, ...definition]) => [term, ' ', ...definition]));
}
const text = (id: string) => lines(id)
  .map(line => line.map(part => typeof part === 'string' ? part : part.label).join('')).join('\n');
const links = chapters.flatMap(page => lines(page.id).flatMap(line =>
  line.flatMap(part => typeof part === 'string' ? [] : [part])));
const copy = chapters.map(page => text(page.id)).join('\n');

describe('Volume II · the Switchmaster’s manuscript', () => {
  it('gives each chapter one bookmark and every station its own named atlas link', () => {
    const ids = chapters.map(page => page.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['first-steps', 'controls', 'fieldcraft', 'ethernet', 'ledger', 'seal', 'districts',
      'tree', 'dispatch', 'excursions', 'company', 'verdict', 'saving', 'replay']);
    const targets = new Set([...ids, 'bench', 'glossary', 'colophon'].map(id => '#' + id));
    expect(links).toContainEqual({ href: '#bench', label: 'the city inspection bench' });
    for (const station of rooms) {
      const code = station.id.split(':')[1]!;
      const href = '#atlas/' + code;
      expect(links).toContainEqual({ href, label: code + ' · ' + station.name });
      targets.add(href);
    }
    for (const { href, label } of links) {
      if (href.startsWith('#')) expect(targets.has(href), href).toBe(true);
      else {
        expect(href).toBe('../../guides/iron-city-faq.txt');
        expect(label).toMatch(/^Spoiler FAQ · /);
      }
    }
  });

  it('pairs each exclusive job with its room, matching Hall order and closed alternative', () => {
    const alternatives = [
      ['span-works', 'IC-E1', 'IC-E2', 'C07'],
      ['courier-escort', 'IC-E2', 'IC-E1', 'C04'],
    ] as const;
    for (const [key, service, closed, location] of alternatives) {
      const crew = charters[key];
      expect(crew.roomId).toBe('spec002:' + location);
      const order = text('dispatch').split('\n').find(line => line.startsWith('Confirm ' + crew.name))!;
      for (const word of [location, crew.job, crew.action, serviceOrders[service].name]) expect(order).toContain(word);
      expect(order).toContain(serviceOrders[closed].name + ' close for this run');
      expect(verdictsByCharter[key]).toEqual([service, 'IC-E3']);
      expect(text('verdict')).toContain('Sign ' + serviceOrders[service].name + ' ' + crew.name + ' only');
      expect(text('verdict')).toContain('Sign ' + shutdownOrder(key).name + ' Either crew');
      expect(text('verdict')).toContain(serviceOrders[service].name + ' under ' + crew.name);
      expect(text('verdict')).toContain(pages[key]);
    }
    expect(text('verdict')).toContain(pages.ports);
    expect(text('verdict')).toContain(pages.address);
  });

  it('keeps cancellation, the debrief, a diagnostic retry and a new run distinct', () => {
    for (const id of ['dispatch', 'verdict', 'replay']) {
      for (const phrase of ['Back to preparation', 'Escape', 'C01', 'guest', 'manual save']) {
        expect(text(id), id).toContain(phrase);
      }
    }
    expect(text('verdict')).toMatch(/Retry from Preparation.*charter.*stale/);
    expect(text('verdict')).toMatch(/Continue to the city debrief.*Shutdown ends with the Hall debrief/);
    expect(text('verdict')).toMatch(/C12 · Wilderness Postern.*Send to the gateway.*receipt.*File the handover/);
    for (const term of ['Retire this run and replay from C01', 'O01–O08', 'completed jobs', 'city-issued equipment',
      'loans', 'current proof', 'resting', 'Underworld completion', 'Earlier Iron City runs', 'signed outcomes']) {
      expect(text('replay')).toContain(term);
    }
    for (const term of ['Google', 'GitHub', 'single slot', 'off by default', 'Restore Save',
      'Check this decision again', 'Retry pending save', 'without saving']) expect(text('saving')).toContain(term);
  });

  it('indexes the practices and directs worked questions to the spoiler edition', () => {
    for (const practice of [sort, loom, choir]) {
      expect(text('excursions')).toContain(practice.name + ' at ' + practice.roomId.slice(-3));
    }
    for (const room of rooms) expect(copy).toContain('[I' + room.id.slice(-3) + ']');
    for (const code of ['DISPATCH', 'SPAN', 'COURIER', 'VERDICT', 'SAVE', 'REPLAY']) {
      expect(copy).toContain('[' + code + ']');
    }
    // No address keys, scored port sets, elected bridge, ordered path or jack answer.
    expect(copy).not.toMatch(/(?:[\da-f]{2}:){5}[\da-f]{2}|(?:\d{1,3}\.){3}\d{1,3}|\bp[1-6]\b|\b[ABC][1-5]\b|VLAN (?:10|20)|(?:Alder|Birch|Cedar) (?:is|wins|→)/i);
    for (const fix of repairs) expect(copy).not.toContain(fix);
  });
});
