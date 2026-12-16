// Copyright 2026 John Capobianco and Network Quest contributors. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { rooms } from '../../content/spec002/world.json';
import { repairs } from '../../content/spec002/rooms/C11.json';
import { chapters as first } from '../../src/manual/chapters';
import { chapters as manuscript } from '../../src/manual/iron-city/chapters';
import { chapters as second, glossary } from '../../src/manual/iron-city/reference';
import { networkMap } from '../../src/manual/iron-city/network-map';
import { index } from '../../src/manual/reference';

describe('The two field guides', () => {
  it('keeps the old chapter bookmarks and binds the original manuscript only once', () => {
    expect(first.map(chapter => chapter.id)).toEqual(['first-steps', 'controls', 'fieldcraft', 'media', 'packet',
      'company', 'excursions', 'access', 'saving', 'dispatches', 'glossary', 'volumes', 'map-key', 'colophon']);
    expect(second.slice(1, manuscript.length + 1)).toEqual(manuscript);
    for (const pages of [first, second]) {
      const ids = pages.map(page => page.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain('contents'); // Already names the reader dialog.
      for (const key of ['volumes', 'map-key', 'glossary', 'colophon']) expect(ids).toContain(key);
      expect(ids.at(-1)).toBe('colophon');
    }
  });

  it('gives each chapter its own title under the right volume', () => {
    const cityBook = [...second.slice(0, 3), networkMap, ...second.slice(3)];
    for (const [pages, contents] of [[first, index.underworld], [cityBook, index['iron-city']]] as const) {
      const book = pages.filter(page => page.id !== 'volumes').map(page => [page.id, page.title]);
      // Volume I's atlas and bench are composed by the reader.
      expect(contents.filter(([id]) => id !== 'atlas' && id !== 'bench')).toEqual(book);
    }
    expect(index.underworld).toContainEqual(['atlas','Atlas of the Underworld']);
    expect(index.underworld).toContainEqual(['bench','The inspection bench']);
    expect(second.find(page => page.id === 'glossary')?.title).toBe('Words on the brass dies');
  });

  it('ties every definition and example to a real station and distinguishes all twelve stops', () => {
    expect(glossary.map(group => 'spec002:' + group.room)).toEqual(rooms.map(room => room.id));
    const entries = glossary.flatMap(group => group.entries);
    expect(new Set(entries.map(([term]) => term)).size).toBe(entries.length);
    expect(new Set(entries.map(([, , observation]) => observation)).size).toBe(entries.length);
    for (const [term, definition, observation] of entries) {
      expect(term.trim()).toBeTruthy();
      expect(definition.trim(),term).toMatch(/\.$/);
      expect(observation.trim(),term).toMatch(/[.?]$/);
    }
    const terms = entries.flat().join(' ');
    for (const acronym of ['MAC', 'NIC', 'OUI', 'MTU', 'CRC', 'FCS', 'FDB', 'CAM', 'LLC', 'SNAP',
      'CSMA/CD', 'PPP', 'HDLC', 'ARP', 'ICMPv6', 'VLAN', 'TCI', 'VID', 'PCP', 'DEI', 'SVI',
      'STP', 'RSTP', 'Rapid PVST+', 'MST', 'BPDU', 'BID', 'AP', 'SSID', 'BSSID', 'CSMA/CA', 'LACP',
      'LLDP', 'CDP', '802.1Q', '802.1X', 'DHCP', 'DAI', 'ACL']) expect(terms).toContain(acronym);
  });

  it('reserves scored values, ports, remedies and worked answers for the spoiler edition', () => {
    const terms = glossary.flatMap(group => group.entries.flat()).join(' ');
    expect(terms).not.toMatch(/(?:[\da-f]{2}[:-]){5}[\da-f]{2}|(?:\d{1,3}\.){3}\d{1,3}|\bp[1-6]\b|\b[ABC][1-5]\b|VLAN (?:10|20)|(?:Alder|Birch|Cedar) (?:is|wins|→)/i);
    for (const fix of repairs) expect(terms).not.toContain(fix);
  });
});
