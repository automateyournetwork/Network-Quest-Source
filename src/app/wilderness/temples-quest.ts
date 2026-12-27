// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { isisCourt, runIsisTrial } from '../../domain/network/isis.ts';
import type { QuestPage } from './quest.ts';

const changes = [{ timeS: 10, join: 'Cinder' }, { timeS: 20, join: 'Dune' }, { timeS: 30, leave: 'Cinder' }];
const { members } = isisCourt.topology;
function id(name: keyof typeof members) {
  return members[name].system + '.' + members[name].circuit;
}

// NW12 · The Court LAN is separate from the Tablet LAN and the two-crown
// route. Predict the originator of each pseudonode LSP by name or LAN ID.
export function miragePool(): QuestPage {
  function reflect(L1: string[], L2: string[], pseudonode = 'virtual-lan', backup: string | null = null): QuestPage | null {
    const trial = runIsisTrial('lan', { changes: changes.slice(0, L1.length - 1) }, { type: 'predict-dis',
      answer: { L1, L2, backup, pseudonode, originator: 'per-level-DIS' } });
    const seats = trial.events.filter(e => e.type === 'dis.elected');
    if (trial.residual.proof || seats.length !== 2 * L1.length) return null;
    const readings = seats.map(e => {
      const node = e['pseudonode'] as { id: string; originator: string };
      return e.timeS + ' s · ' + e['level'] + ' · ' + node.originator + ' · ' + node.id;
    });
    if (trial.outcome === 'rejected') {
      if (trial.reason === 'pseudonode-models-lan' || trial.reason === 'no-backup-dis') return {
        heading: 'No third router', lines: ['The reflection is a pseudonode representing the shared LAN. Each level elects its own DIS and has no backup.', ...readings] };
      if (trial.reason === 'higher-priority-preempts') return { heading: 'A taller crown', lines: [
        'At Level 1, Cinder’s priority of 95 beats Brine’s 64 immediately. The MAC only decides a tie.', ...readings.slice(-2),
      ] };
      if (trial.reason === 'higher-snpa-preempts-on-tie') return { heading: 'A longer shadow', lines: [
        'Both Level 2 candidates have priority 90. Dune’s higher MAC wins the tie immediately.', ...readings.slice(-2),
      ] };
      return null;
    }
    if (trial.outcome !== 'accepted') return null;
    if (L1.length === 1) return { heading: 'A name for the reflection', lines: [
      'Each level elects a Designated Intermediate System (DIS). It originates the pseudonode’s link-state packet for the LAN. Its system ID and a circuit number give the reflection its ID.',
      ...readings,
      'At 10 s Cinder joins with L1 priority 95 and ID ' + id('Cinder') + '. Brine has priority 64. A higher priority can take over at once. Choose the new L1 originator or its ID.',
    ], actions: {
      'Brine keeps L1': () => reflect([...L1,'Brine'], [...L2,'Ash']),
      'Cinder at L1': () => reflect([...L1,'Cinder'], [...L2,'Ash']),
      [id('Cinder')]: () => reflect([...L1,id('Cinder')], [...L2,'Ash']),
    } };
    if (L1.length === 2) return { heading: 'The second crown', lines: [
      ...readings.slice(-2),
      'At 20 s Dune joins Level 2 only. Dune and Ash tie at priority 90. The higher LAN address wins a tie, even against an incumbent.',
      'Ash · ' + members.Ash.mac + ' · Dune · ' + members.Dune.mac + '. Dune’s ID is ' + id('Dune') + '. Who now speaks for the LAN at L2?',
    ], actions: {
      'Dune at L2': () => reflect([...L1,'Cinder','Brine'], [...L2,'Dune','Dune']),
      'Ash keeps L2': () => reflect([...L1,'Cinder'], [...L2,'Ash']),
      [id('Dune')]: () => reflect([...L1,id('Cinder'),id('Brine')], [...L2,id('Dune'),id('Dune')]),
    } };
    if (L1.length !== 4) return null;
    return { complete: true, heading: 'One pool, two reflections', lines: [
      'Dune wins by MAC. At 30 s Cinder leaves and Brine wins a fresh L1 election. There is no backup DIS.',
      ...readings.slice(-4),
      '“A new inscription,” purrs the Sphinx. “Same LAN.” The pillar dissolves into ripples. No extra router ever stood on the bank.',
    ] };
  }
  return { heading: 'Count the pillars', lines: [
    'IS-IS · Court LAN. Ash and Brine each draw a line to the same symbol on their Level 1 maps. Their only shared link is this LAN.',
    'Brine speaks for the LAN at Level 1. Ash does so at Level 2. Neither appointed a deputy. What does the shared symbol represent?',
  ], actions: {
    'A standby router': () => reflect(['Brine'], ['Ash'], 'standby-router'),
    'The shared LAN': () => reflect(['Brine'], ['Ash']),
    'A backup DIS': () => reflect(['Brine'], ['Ash'], 'virtual-lan', 'other-candidate'),
  } };
}
