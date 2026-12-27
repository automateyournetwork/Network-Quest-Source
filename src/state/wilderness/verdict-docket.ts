// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { freeze } from '../../domain/network/incident-routing.ts';
import { policy, uuid } from '../../services/wilderness-rules.ts';
import type { WildernessRun, WildernessVerdict } from './campaign-types.ts';
import { wildernessMap } from './gates.ts';

export type VerdictOption = WildernessVerdict['option'];
export const titles = {
  'spec007:EW-E1': 'The Long Road Home',
  'spec007:EW-E2': 'The Living Wilderness',
  'spec007:EW-E3': 'The Master of Two Worlds',
  'spec007:EW-E4': 'The Responsible Closure',
} as const;

const effects = {
  'spec007:EW-E1': 'You are certifying delivery and return over a tracked static path. The kingdoms must keep watch over that road.',
  'spec007:EW-E2': 'You are certifying IPv4 delivery and return after your backbone recovered and the border rejected the leak.',
  'spec007:EW-E3': 'You are certifying both round trips and the translation. The Atlas will become a living globe with the Seal and Nadia on its cover.',
  'spec007:EW-E4': 'You are filing a report with Atlas and withholding delivery certification. The onward question stays open. Continue leads to a safe debrief.',
};

export function verdictWarning(option: VerdictOption, account: boolean, residualLeak: boolean) {
  const confirm = 'Sign ' + titles[option], back = 'Back to preparation';
  const others = Object.values(titles).filter(name => name !== titles[option]);
  const text = [
    effects[option],
    ...(residualLeak ? ['The leak remains unfiltered. The detour protects this letter only.'] : []),
    "The Last Router's hearing will close.",
    others[0] + ', ' + others[1] + ' and ' + others[2] + ' will close for this run. You can still explore.',
    'To choose another verdict, return to the Observatory (W09) or replay the Wilderness from W01.',
    'Return retires your Accord, O09–O24 and X4–X7. Replay retires the whole run.',
    account ? 'Confirmation records this choice on your account without replacing your save. Its receipt includes the supporting readings. Save separately to keep your place and notes.'
      : 'Confirmation records this choice in guest memory only.',
  ].join(' ');
  return Object.freeze({ option, account, title: confirm + '?', text, back, confirm, separate: true, timed: false,
    focus: back, restoreFocus: 'trigger', warningVersion: 1 } as const);
}

// A W24 arrival has already opened every gate. Use the actual walking map,
// breaking equal-length ties by room ID. No discovered shortcut is assumed.
const harbor = 'spec007:W24';
const routes = new Map([[harbor, [harbor]]]);
for (const [id, path] of routes) {
  for (const next of [...wildernessMap.room(id)!.neighbors].sort()) {
    if (!routes.has(next)) routes.set(next, [...path, next]);
  }
}
const directions = (path: readonly string[]) => path.map(id => id.slice(8)).join(' to ');

function guidance(accord: 'Link-State' | 'DUAL' | null) {
  return [
    "Watch Gary remove the frame, follow the changing packet fields and hear the Seal refuse the distant address.",
    'File a non-overlapping address plan. Check the broadcast address and the two ends of a /31.',
    'Complete X2. Watch the switch move the virtual MAC during failover and check who preempts.',
    'Complete X1. Verify light, VLAN 40 forwarding and a fresh address lease, in that order.',
    'Follow three packets through installed routes, equal paths and recursive lookups.',
    'Test the tracked primary, floating backup and Null0 summary through a failure and recovery.',
    'Stop the frogs’ loop. Mark the update that breaks the cycle and show what happens at metric 16.',
    'Restore reachability with RIPv2 masks and diagnose the authentication mismatch.',
    'Repair the adjacency. Compare shortest paths and equal costs before and after failure.',
    'Observe the DR and BDR election without preemption and test LSA filtering.' +
      (accord === 'DUAL' ? '' : ' On Link-State, verify the ABR summary and Null0 discard.'),
    'Check feasible successors, failover and variance.' +
      (accord === 'Link-State' ? '' : ' On DUAL, use a stub and hub summary to contain queries.'),
    'Check NET fields, adjacency rules, the attached bit and link-layer encapsulation.',
    'Bring up the BGP session and check next hop and AS_PATH.',
    'Compare border policy, attribute order and RPKI states.',
    'Reach the shared service from both VRFs. Verify translation, ACL order, reverse checks and Accord redistribution.',
    'Inspect listener and router exits, reverse paths, multicast trees and MAC overlap.',
    'Bring up the tunnel with an MTU that fits. Identify the confidentiality need and open the 6in4 portal.',
    'Watch label removal, keep two customers separate and account for VXLAN overhead.',
    'Check canonical IPv6 forms and EUI-64 interface identifiers.',
    'Choose addresses for each journey and verify their scope.',
    'Watch neighbor discovery, address formation, duplicate detection and router flags. Unlock Compare Neighbours.',
    'Check IPv6 static routes, OSPFv3 adjacency, your Accord’s IPv6 recalculation and Packet Too Big.',
    'Compare dual stack with DNS64 synthesis. Follow one IPv6 request and its reply through the same NAT64 binding.',
  ];
}

/** Guidance only. The live desk admits the complete ledger separately, including
 * every intervening Return and the actual retained early proof references. */
export function verdictDocket(run: WildernessRun) {
  const { proofs, choices } = run.activeSegment;
  const accord = choices['spec007:EW-B1']?.option ?? null, verdict = choices['spec007:EW-B2']?.option ?? null;
  const observations = guidance(accord);
  const rows = new Map([run.activeSegment, ...run.archivedSegments].flatMap(segment =>
    segment.journal.evidence.map(row => [uuid(row.id), row] as const)));
  const discovered = new Set([run.activeSegment, ...run.archivedSegments].flatMap(s => s.journal.mapRoomIds));
  const missing = policy.choices.objectives.flatMap((objectiveId, i) => {
    const id = proofs[objectiveId], row = id && rows.get(uuid(id));
    if (row && row.subjectId === objectiveId && row.kind === 'proof' && row.scope === 'core' && !row.staleReason) return [];
    const roomId = objectiveId.replace(':O', ':W'), name = wildernessMap.room(roomId)!.name;
    const path = routes.get(roomId)!;
    const shortcut = roomId === 'spec007:W07' && discovered.has('spec007:W08')
      ? 'Use the Atlas to reach W08, then take the creek road to W07. Walk back or return to W24 by Atlas.'
      : discovered.has(roomId) ? 'The Atlas can take you there and back to W24.' : null;
    return [{ objectiveId, roomId, name, observe: observations[i]!, path, back: [...path].reverse(), shortcut }];
  });
  const x6 = proofs['spec007:X6'];
  const masterTicket = !!x6 && rows.get(uuid(x6))?.scope === 'core';
  const observatory = routes.get('spec007:W09')!;
  const exits = [...wildernessMap.room(harbor)!.neighbors].sort();
  const text = [
    verdict ? 'Hearing closed. Signed ' + titles[verdict] + '.' : 'Hearing open. You can investigate and leave without signing.',
    'The incident began with a leaked /25 from AS 64510, loss of the G–X link and a withdrawn return summary at L.',
    'Walk out by ' + exits.map(id => id.slice(8)).join(' or ') + '.',
    accord ? 'Signed ' + accord + ' Accord.' :
      'EW-B1 is unsigned. After O09, choose an Accord. Walk ' + directions(observatory) +
      '. Return ' + directions([...observatory].reverse()) + '.',
    missing.length ? 'Missing fieldwork' : 'All 23 fieldwork proofs are present.',
    ...missing.map(row => row.objectiveId.slice(8) + ' at ' + row.roomId.slice(8) + ', ' + row.name + '. ' +
      row.observe + ' Walk ' + directions(row.path) + '. Return ' + directions(row.back) + '.' +
      (row.shortcut ? ' ' + row.shortcut : '')),
    ...(!verdict && !masterTicket ? ['Only The Master of Two Worlds also needs X6 fieldwork. Walk W24 to W23. Use the MSS caliper to test both directions. Return W23 to W24.'] : []),
  ].join('\n');
  return freeze({ accord, verdict, missing, text, masterTicket, exits });
}
