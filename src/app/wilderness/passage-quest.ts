// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { locatorStart, runTunnelTrial, type TunnelAction } from '../../domain/network/tunnel.ts';
import type { QuestPage } from './quest.ts';

// NW17 · Two EIDs, one pre-resolved prefix. Changing the suggestion
// turns the sign only. This station never changes the mapping or O17.
export function teleport(): QuestPage {
  function send(eid: string, suggestion: Extract<TunnelAction, { type: 'map' }>): QuestPage | null {
    const { outcome, events, residual } = runTunnelTrial('locator', locatorStart(eid), suggestion);
    const [match, packet] = events;
    if (residual.objectiveProof || match?.type !== 'eid.matched' || packet?.type !== 'lisp.addresses'
      || !Array.isArray(packet['inner']) || !Array.isArray(packet['outer'])) return null;
    const trace = [
      'Inner endpoints · ' + packet['inner'].join(' → '),
      'Outer locators · ' + packet['outer'].join(' → '),
    ];
    if (outcome === 'rejected') return { heading: 'The arrow points astray', lines: [
      'The travelling address stays inside. Aim the outer envelope at the exit for ' + match['prefix'] + '. Compare the map’s two address pairs.',
      ...trace,
    ] };
    if (outcome !== 'accepted') return null;
    if (eid === '10.18.0.7') return { heading: 'A second cousin', lines: [
      ...trace,
      'The next parcel goes to 10.18.0.254. Our map still has one entry for 10.18.0.0/24. All addresses here starting with 10.18.0 share that prefix.',
      'Where should the new outer envelope go?',
    ], actions: {
      'Same exit': () => send('10.18.0.254', { type: 'map', locatorName: 'etr' }),
      'New endpoint · 10.18.0.254': () => send('10.18.0.254', { type: 'map', outerDestination: '10.18.0.254' }),
      '203.0.113.2': () => send('10.18.0.254', { type: 'map', outerDestination: '203.0.113.2' }),
    } };
    return { complete: true, heading: 'Two cousins, one exit', lines: [
      ...trace,
      'Only the inner destination changed. Each endpoint identifier (EID) maps to the same egress routing locator (RLOC) here.',
      'Lizzie unfolds a tiny stool. “I can make a perfectly good living sitting on this sign.”',
    ] };
  }
  return { heading: 'Turn the arrow', lines: [
    'LISP keeps the endpoint address inside. The outside packet travels between tunnel routers. The first parcel is for 10.18.0.7.',
    'The map is ready. For 10.18.0.0/24, enter at 203.0.113.1 and leave at 203.0.113.2. Choose the outer destination by name or address.',
  ], actions: {
    'Endpoint · 10.18.0.7': () => send('10.18.0.7', { type: 'map', outerDestination: '10.18.0.7' }),
    'Exit router': () => send('10.18.0.7', { type: 'map', locatorName: 'etr' }),
    '203.0.113.2': () => send('10.18.0.7', { type: 'map', outerDestination: '203.0.113.2' }),
    'Entrance router': () => send('10.18.0.7', { type: 'map', locatorName: 'itr' }),
  } };
}
