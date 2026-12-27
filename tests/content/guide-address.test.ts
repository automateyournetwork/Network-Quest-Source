// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rooms as physical } from '../../content/spec001/world.json';
import { rooms as city } from '../../content/spec002/world.json';
import { rooms as wilderness } from '../../content/spec007/map.json';
import { roomAddress, roomAtHash } from '../../src/manual/room-address';

describe('three-volume room bookmarks', () => {
  it('resolves each qualified room against the published relative path and one actual FAQ heading', () => {
    for (const [volume, rooms, base, faq] of [
      ['underworld', physical, 'manual/', 'guides/network-quest-faq.txt'],
      ['iron-city', city, 'manual/iron-city/', 'guides/iron-city-faq.txt'],
      ['wilderness', wilderness, 'manual/wilderness/', 'guides/wilderness/faq.txt'],
    ] as const) {
      const lines = readFileSync('public/' + faq, 'ascii').split('\n');
      for (const { id } of rooms) {
        const address = roomAddress(id)!;
        const code = id.split(':')[1]!;
        const hash = '#atlas/' + code;
        expect(address).toMatchObject({ id, code, hash, volume, url: base + hash, faq });
        expect(roomAtHash(hash, volume)).toBe(id);
        expect(roomAtHash(hash, volume === 'underworld' ? 'iron-city' : 'underworld')).toBeUndefined();
        const matches = lines.filter(line => line.startsWith(address.heading));
        expect(matches).toHaveLength(1);
        expect(matches[0]).toContain(code);
      }
    }
  });

  it('looks a room up only in its own volume: each FAQ holds its own headings and none of the other volume\'s', () => {
    const faqs = { wilderness: readFileSync('public/guides/wilderness/faq.txt', 'ascii'), underworld: readFileSync('public/guides/network-quest-faq.txt', 'ascii'), 'iron-city': readFileSync('public/guides/iron-city-faq.txt', 'ascii') };
    for (const { id } of [...physical, ...city, ...wilderness]) {
      const address = roomAddress(id)!;
      expect(faqs[address.volume].split('\n').some(line => line.startsWith(address.heading)), id).toBe(true);
      for (const other of ['underworld', 'iron-city', 'wilderness'] as const) {
        if (other === address.volume) continue;
        expect(faqs[other].split('\n').some(line => line.startsWith(address.heading)), id + ' in ' + other).toBe(false);
        expect(roomAtHash(address.hash, other)).toBeUndefined();
      }
    }
  });

  it('never guesses a room from an unqualified, foreign, truncated or annotated code', () => {
    for (const bad of ['spec003:C04', 'spec001:C04', 'spec002:R04', 'C04', 'R04', 'spec002:C4',
      'spec002:C00', 'spec002:C13', 'spec001:R99', 'spec002:C04 ', 'spec002:C04\n', 'spec002:C04/help']) {
      expect(roomAddress(bad), bad).toBeUndefined();
    }
    for (const hash of ['', '#atlas', '#atlas/', '#atlas/C04?', '#atlas/c04', '#atlas/%4304', '#atlas/spec002:C04']) {
      expect(roomAtHash(hash, 'iron-city'), hash).toBeUndefined();
    }
  });
});
