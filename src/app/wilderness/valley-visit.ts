// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { evaluateFences, families, farms, type FenceAction, type Plan } from '../../domain/network/fences.ts';
import { parseIpv4Address } from '../../domain/network/ipv4.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import type { WildernessRun } from '../../state/wilderness/campaign-types.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { prepareValley } from './valley-scene.ts';

function readSettlement(run: WildernessRun) {
  // Admission already checked all ten fields, including both /31 endpoints.
  // A return may reference the original survey in a much earlier segment.
  const proof = run.activeSegment.proofs['spec007:O02'];
  const row = [run.activeSegment, ...run.archivedSegments]
    .map(s => s.journal.evidence.find(e => sameId(e.id, proof))).find(Boolean);
  if (!row) return null;
  const fences = {} as Plan;
  for (const name of families) {
    const value = row.fields[name];
    if (typeof value !== 'string') return null;
    fences[name] = value;
  }
  const inspected = evaluateFences({ type: 'inspect-plan', fences }, row.attempt);
  const layout = inspected.events.find(event => event.type === 'layout.shown');
  const cottage = parseIpv4Address(row.fields['cottage']);
  const broadcast = parseIpv4Address(row.fields['broadcast']);
  const pair = row.fields['pair'];
  if (!layout || cottage.outcome !== 'accepted' || broadcast.outcome !== 'accepted' || !Array.isArray(pair)) return null;
  const family = farms.find(name => layout.rows[name].directedBroadcast === broadcast.address);
  if (!family) return null;
  return { layout, fences, family, cottage: cottage.address, broadcast: broadcast.address, pair: pair.join(' and ') };
}

/** Bind the final survey to one admitted image. NW02 registers a complete
 * plan, so partial measurements, mistakes and secret calls stay in the room. */
export function valleyVisit(host: FieldworkHost) {
  const work = beginFieldwork(host, 'spec007:W02');
  if (!work.ok) return null;
  const settlement = work.completed ? readSettlement(work.run) : null;
  if (work.completed && !settlement) return null;
  const { submit } = work;
  const image = host.current();
  let retired = false;
  function grade(action: FenceAction, attempt: number) {
    if (retired || settlement || host.current() !== image || host.access.play?.roomId !== 'spec007:W02') return null;
    const trial = prepareValley();
    if (trial.outcome !== 'prepared') return null;
    const result = evaluateFences(action, attempt, trial.allocation);
    if (result.outcome !== 'accepted') return result;
    const layout = result.events.find(e => e.type === 'layout.shown');
    const home = result.events.find(e => e.type === 'cottage.shown');
    const bridge = result.events.find(e => e.type === 'bridge31.shown');
    if (!layout || !home || !bridge || !result.residual.plan) return null;
    // Save the exact surveyed sets in compact canonical form, even when the
    // player used dotted masks, split the quilt into /32s or reversed the pair.
    const installed = submit([{ stepId: 'field-02', kind: 'proof', fields: {
      ...result.residual.plan, unused: layout.unused, cottage: home.address, broadcast: home.directedBroadcast,
      pair: bridge.endpoints, pairBroadcast: bridge.directedBroadcast,
    } }], attempt);
    if (!installed.ok) return null;
    retired = true;
    return result;
  }
  return Object.freeze({ attempt: work.attempt, settlement, grade, dispose() { retired = true; } });
}
