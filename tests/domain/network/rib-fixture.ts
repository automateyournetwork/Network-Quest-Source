// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { RibCandidate, RibInput } from '../../../src/domain/network/rib.ts';
import deck from '../../fixtures/spec007/T012/cases.json' with { type: 'json' };

/** Read only authored inputs, leaving the independent views for assertions. */
export function hallInput(configuration: string): RibInput {
  const { family, vrf, topology, tables, selection } = deck.profiles.hall;
  const configurations: Record<string, string[]> = tables.configurations;
  const offers: Record<string, RibCandidate> = tables.candidates as Record<string, RibCandidate>;
  if (!Object.hasOwn(configurations, configuration)) throw Error('Unknown configuration ' + configuration);
  return structuredClone({
    family: family as RibInput['family'], vrf, interfaces: topology.interfaces as RibInput['interfaces'],
    candidates: Object.fromEntries(configurations[configuration]!.map(id => [id, offers[id]!])),
    ospfMaximumPaths: selection.ospfMaximumPaths, maxNextHopLookups: selection.recursion.maxNextHopLookups,
  });
}
