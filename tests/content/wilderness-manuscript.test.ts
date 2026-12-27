// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chapters } from '../../src/manual/wilderness/manuscript';
import { walkthroughs } from '../../src/manual/wilderness/walkthrough';
import { roomAddress } from '../../src/manual/room-address';
import { rooms } from '../../content/spec007/map.json';
import { routes } from '../../content/spec007/dispatches.json';
import { rooms as practices } from '../../content/spec007/practices.json';
import { titles, verdictWarning } from '../../src/state/wilderness/verdict-docket';
import { campaignRoomAccess } from '../../src/state/wilderness/access';
import { wildernessStart } from '../../src/app/wilderness/entry';
import { assets } from '../../assets-src/spec007/images/reference.json';

const lines = (id: string) => chapters.find(page => page.id === id)!.body.flatMap(block =>
  'paragraph' in block ? [block.paragraph] : 'entries' in block
    ? block.entries.map(([term, ...rest]) => [term, ' ', ...rest])
    : [[block.portrait.alt, ' ', block.portrait.caption]]);
const page = (id: string) => lines(id).map(line => line.map(part =>
  typeof part === 'string' ? part : part.label).join('')).join('\n');
const contains = (id: string, words: string[]) => {
  for (const word of words) expect(page(id), id + ' · ' + word).toContain(word);
};
const whole = chapters.map(({ id, title }) => title + '\n' + page(id)).join('\n');
const links = chapters.flatMap(({ id }) => lines(id).flatMap(line =>
  line.flatMap(word => typeof word === 'string' ? [] : [word])));

describe('Volume III · The Pathfinder’s Field Guide', () => {
  it('opens with Atlas and links every room from the neutral, printable book', () => {
    const ids = chapters.map(chapter => chapter.id);
    expect(ids).toEqual(['first-steps', 'origins', 'controls', 'fieldcraft', 'roads', 'letter', 'addressing',
      'gateways', 'tribunal', 'static', 'rip', 'ospf', 'accord', 'dual', 'isis', 'bgp', 'ministry',
      'multicast', 'tunnels', 'labels', 'dominion', 'lanterns', 'citadel', 'company', 'tickets',
      'hearing', 'verdict', 'replay', 'saving']);
    contains('first-steps', ['Dear apprentice', 'Atlas', 'Pathfinder', 'The Lost', 'NQ']);
    const hashes = new Set([...ids, ...walkthroughs.map(walk => walk.id)].map(id => '#' + id));
    for (const { name, id } of rooms) {
      const code = id.slice(-3);
      const href = '#atlas/' + code;
      expect(links).toContainEqual({ href, label: code + ' · ' + name });
      hashes.add(href);
    }
    for (const [code, id] of [['R12', 'spec001:R12'], ['C12', 'spec002:C12']] as const) {
      const link = links.find(link => link.href.endsWith('#atlas/' + code))!;
      expect(new URL(link.href, 'https://guide.invalid/nested/game/manual/wilderness/').href)
        .toBe('https://guide.invalid/nested/game/' + roomAddress(id)!.url);
      hashes.add(link.href);
    }
    for (const { href, label } of links) {
      expect(label.trim()).not.toBe('');
      expect(hashes.has(href), href).toBe(true);
    }
  });

  it('separates main controls, optional practices and the way out at all 24 desks', () => {
    const desks = [
      'NQ letter', 'folding fence', 'X2 loan cart', 'X1 loan station', 'Longshot’s desk', 'drawbridge',
      'Ripley', 'Prince Ripley II', 'Dijkstra', 'Dora', 'Eddie', 'Isidora', 'Baron von BGP',
      'Lord Local Preference', 'library', 'Pimothy', 'Gregory', 'Montgomery', 'rune gate',
      'Effie’s ferry', 'Friendship dock', 'Osprey’s globe', 'Friendship bridge', 'Last Router',
    ];
    for (const [index, desk] of desks.entries()) {
      const id = 'spec007:W' + String(index + 1).padStart(2,'0');
      const practice = Object.values(practices).find(entry => entry.roomId === id)!;
      const code = id.slice(-3);
      const stop = chapters.flatMap(({ body }) => body.filter(block => 'entries' in block &&
        block.entries.some(([term]) => typeof term !== 'string' && term.href === '#atlas/' + code)));
      expect(stop, code).toHaveLength(1);
      const block = stop[0]!;
      if (!('entries' in block)) throw Error('Expected field notes');
      const [core, extra] = block.entries;
      expect(core![1], code).toBe('Use ' + desk);
      expect(extra![0], code).toBe('Optional practice · ' + practice.title);
      expect(extra![1], code).toBe(practice.entry);
    }
    contains('fieldcraft', ['Back to room', 'Escape', 'Retry practice', 'side quests', 'engineering', 'no proof']);
    contains('controls', ['Look at NQ letter', 'Walk or use the Atlas', 'Game', 'Scene', 'Evidence',
      'Text scene', 'Sound and reading', 'Text size', 'Tab', 'Enter', 'Space', 'Escape']);
    contains('fieldcraft', ['Record hypothesis', 'Compare a reading', 'Supports', 'Contradicts', 'Ask for a hint',
      'Show method', 'Show worked step', 'Show answer', 'Reveal answer', 'Open leads', 'My field notes']);
  });

  it('distinguishes dispatches, earlier play, guest starts, return travel and the scenic boundary', () => {
    for (const route of Object.values(routes)) {
      const note = page('origins').split('\n').find(line => line.startsWith(route.title + ' ·'))!;
      expect(note).toContain(route.roomId.slice(-3));
    }
    contains('origins', [wildernessStart.label, 'Begin at the Outer Postern', 'Replace this adventure', 'IC-E1',
      'IC-E2', 'IC-E3', 'Check Wilderness routes', 'Cross to the Outer Postern', 'Investigate the Dead Letter',
      'Postmistress', 'earlier signed', 'gate stays closed', 'copy', 'example', 'Birch', 'Root Bailiff',
      'File the handover', 'Return to C12', 'Resume Level 3 · The Endless Wilderness']);
    expect(rooms.filter(({ id }) => campaignRoomAccess(id, {}) === 'play').map(r => r.id))
      .toEqual(['spec007:W01','spec007:W02','spec007:W03']);
    contains('saving', ['W01–W03', 'W04–W24', 'Scenic', 'Guest · This tab only', 'Google', 'GitHub',
      'Load Existing Save', 'Replace With This Adventure', 'one slot', 'off by default', 'Retry same operation',
      'Retry the same signature', 'Resume first import', 'Restore Save', 'without saving',
      'Account saving is unavailable here', 'only where the register offers account saving']);
  });

  it('teaches each realm with a question and keeps the route ticket in reading order', () => {
    for (const [id, terms] of Object.entries({
      letter: ['Gary', 'Ethernet', 'MAC', 'ARP', 'IPv4', 'TTL', 'checksum'],
      addressing: ['prefix', 'subnet', 'broadcast', '/31', '/32'],
      gateways: ['gateway', 'virtual', 'VLAN', 'DHCP', 'X1', 'X2'],
      tribunal: ['RIB', 'FIB', 'administrative distance', 'same prefix', 'longest', 'metric', 'ECMP'],
      static: ['tracking', 'floating', 'Null0'], rip: ['RIPv1', 'RIPv2', 'mask'],
      ospf: ['OSPF', 'adjacency', 'SPF', 'election'], dual: ['EIGRP', 'feasible distance', 'reported distance'],
      isis: ['IS-IS', 'Level 1', 'Level 2', 'TLV'], bgp: ['BGP', 'Established', 'AS_PATH', 'RPKI'],
      ministry: ['VRF', 'translation', 'ACL'], multicast: ['multicast', 'listener', 'source'],
      tunnels: ['MTU', 'GRE', '6in4'], labels: ['MPLS', 'VXLAN'],
      dominion: ['IPv6', 'hextet', 'link-local'], lanterns: ['Nadia', 'ARP', 'NDP', 'SLAAC', 'DAD'],
      citadel: ['OSPFv3', 'Packet Too Big', 'NAT64', 'DNS64', 'dual stack'],
    })) contains(id, [...terms, '?']);
    contains('company', ['two places', 'Inspect solo', 'Travel solo', 'Compare Neighbours', 'Count Downula',
      'The Black Hole', 'Border Guardian Phoenix', 'Nadia', 'Photon', 'Echo', 'Atlas', 'ARP Seal']);
    expect(page('fieldcraft')).toMatch(/Which prefix matched\?.*Which source installed it\?.*What is the next hop and its link address\?.*What changed after the failure\?.*How does the reply come home\?/s);
  });

  it('separates each gate, the 23 proofs, the ticket exceptions and the unplayable crossing', () => {
    contains('roads', ['O04', 'W05', 'O08', 'W09', 'O17', 'W19', 'O18 and O23', 'W24',
      'Discovered rooms', 'Fast travel', 'Network observations', 'unfinished work']);
    contains('hearing', ['Look at Hearing docket', 'O01–O23', '23', 'signed Accord', 'The Responsible Closure',
      'Send the letter', 'Change the plan', 'What can I sign?', 'W18', 'W23', 'future boundary']);
    for (const [key, room, need] of [
      ['X1','W04','required'], ['X2','W03','required'], ['X3','W03','optional'], ['X4','W18','optional'],
      ['X5','W16','optional'], ['X6','W17','only for EW-E3'], ['X7','W24','optional'], ['X8','W06','optional'],
    ] as const) {
      const row = page('tickets').split('\n').find(line => line.startsWith(key))!;
      expect(row, key).toContain(room);
      expect(row, key).toContain(need);
      if (key === 'X6') expect(row).toContain('W23');
    }
    contains('tickets', ['loan', 'Back to room', 'O03', 'O04', 'Optional station only', 'Start EW-E3 fieldwork']);
  });

  it('quotes the affirmative controls, names the work that closes and leaves the other lessons open', () => {
    const accord = page('accord');
    expect(accord).toMatch(/Sign the Link-State Accord.*Abraham.*W10.*Eddie.*W11.*close.*W15.*OSPF.*W22.*OSPFv3.*W24.*SPF/);
    expect(accord).toMatch(/Sign the DUAL Accord.*Eddie.*W11.*Abraham.*W10.*close.*W15.*EIGRP.*W22.*EIGRP for IPv6.*W24.*feasible successor/);
    contains('accord', ['O09', 'both main lessons', 'OSPFv3 adjacency', 'all four verdicts', 'BFD']);
    for (const choice of Object.keys(titles) as (keyof typeof titles)[]) {
      const warning = verdictWarning(choice, false, false);
      const answer = page('verdict').split('\n').find(line => line.startsWith(warning.confirm))!;
      expect(answer).toContain(choice.slice(8));
    }
    contains('verdict', ['other three', 'tracked static', 'floating backup', 'IPv4', 'BGP', 'IPv6', 'NAT64',
      'X6', 'Prepare report for Atlas', 'unverified', 'Continue', 'Safe debrief']);
    expect(page('verdict')).toMatch(/EW-E1.*primary withdraw.*backup won.*reply home.*filtered the leak.*protects only this letter/);
    expect(page('verdict')).toMatch(/EW-E2.*IPv4.*filtered.*recovered.*BGP/);
    expect(page('verdict')).toMatch(/EW-E3.*native IPv6.*EW-E2.*NAT64.*both ways.*X6/);
    expect(page('verdict')).toMatch(/EW-E4.*Withhold.*risk, finding and retest.*neither family/);
    for (const id of ['accord','verdict','replay']) {
      contains(id, ['Back to preparation', 'Escape', 'Return to the Observatory', 'Replay the Wilderness', 'W09', 'W01']);
    }
    expect(page('replay')).toMatch(/Return to the Observatory.*W09.*O09–O24.*X4–X7.*O01–O08.*X1, X2, X3 and X8.*origin/);
    expect(page('replay')).toMatch(/Replay the Wilderness.*W01.*O01–O24.*every ticket/);
    contains('replay', ['Expedition register', 'Past Wilderness segments', 'historical exercise', 'every companion',
      'every item', 'history', 'hints', 'Retry', 'Restore Save']);
  });

  it('uses actual licensed exports and withholds addresses, repairs, field answers and ending scenes', () => {
    const pictures = chapters.flatMap(({ body }) => body.flatMap(block => 'portrait' in block ? [block.portrait] : []));
    expect(new Set(pictures.map(p => p.assetId)).size).toBe(pictures.length);
    expect(new Set(pictures.map(p => p.roomId))).toEqual(new Set(['spec007:W05', 'spec007:W21']));
    for (const pic of pictures) {
      const source = assets.find(entry => entry.assetId === pic.assetId)!;
      expect(source.kind).toBe('portrait');
      expect(source.roomId).toBe(pic.roomId);
      expect(source.license).toBe('CC-BY-4.0');
      expect(source.output.path).toBe(pic.src.replace(/^\.\.\/\.\.\//,'public/'));
      expect(createHash('sha256').update(readFileSync(source.output.path)).digest('hex')).toBe(source.output.sha256);
      expect(pic.alt.trim()).not.toBe('');
      expect(pic.caption.trim()).not.toBe('');
    }
    expect(whole).not.toMatch(/(?:\d{1,3}\.){3}\d{1,3}|(?:[\da-f]{2}:){5}[\da-f]{2}|2001:db8|\b(?:64510|64498|1476|1,476|10050|10051|401|402)\b|tag (?:77|88)|VLAN \d|TTL \d|(?:[A-Z] → ){2}|living globe|1, 3, 4, 3|Quartermaster.s Invitation/i);
    for (const route of Object.values(routes)) {
      expect(whole).not.toContain(route.reply);
      expect(whole).not.toContain(route.report);
      expect(whole).not.toContain(route.filed);
    }
  });
});
