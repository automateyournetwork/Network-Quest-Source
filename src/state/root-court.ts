// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C07.json' with { type: 'json' };
import profile from '../../content/spec002/canopy-tree.json' with { type: 'json' };
import { compareBridgeIds } from '../domain/bridge-priority';
import { readCanopy, shortId } from './canopy-reading';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

export type Hearing = keyof typeof room.hearings;
export const hearings = ['intact', 'survivors'] as const;
export const reasons = [
  ['priority', 'Lower priority field'],
  ['mac', 'Equal priority, lower MAC'],
  ['cost', 'Lower path cost'],
  ['port', 'Lower sending port ID'],
] as const;

/** View the same two settled snapshots as the Canopy. A silent port on a
 * surviving bridge has no current report. Its old root cannot win a ballot. */
export function courtSnapshot(hearing: Hearing) {
  const reading = readCanopy('root', hearing === 'intact' ? 0 : 2);
  const plaques = profile.bridges.map(bridge => {
    const leaves = reading.leaves.filter(leaf => leaf.bridge.bridgeId === bridge.bridgeId);
    const local = leaves[0]!;
    return { key: shortId(bridge.bridgeId), name: bridge.name, mac: bridge.mac, base: bridge.basePriority,
      priority: bridge.basePriority + reading.vid, online: local.online, bid: local.bridge.bid,
      leaves, root: local.online ? local.rootBid : null, cost: local.online ? local.bridge.rootCost : null };
  });
  const ranked = plaques.filter(b => b.online).sort(compareBridgeIds);
  const first = ranked[0]!, next = ranked[1]!;
  if (first.name !== reading.root) throw new Error('Inconsistent Court reading');
  const cause = first.priority === next.priority ? 'mac' : 'priority';
  const explanation = cause === 'priority'
    ? first.name + ' wins. ' + first.priority + ' is below ' + next.priority + '. A larger MAC cannot reverse a lower priority.'
    : first.name + ' wins. Both priorities are ' + first.priority + '. The first unequal MAC octets are '
      + first.mac.slice(-2) + ' and ' + next.mac.slice(-2) + ' in hexadecimal.';
  return { hearing, vid: reading.vid, revision: reading.revision, tick: reading.step,
    plaques, first, cause, explanation, label: room.hearings[hearing].label };
}
export type CourtSnapshot = ReturnType<typeof courtSnapshot>;

/** An unscored planning slate. Two distinct priority pegs sit below the
 * unchanged third base. It never mutates the two authored configurations. */
export function planCourt(primary: string, secondary: string) {
  const names = profile.bridges.map(b => b.name);
  if (!names.includes(primary) || !names.includes(secondary) || primary === secondary) return null;
  const vid = readCanopy('root', 0).vid;
  return profile.bridges.map(b => {
    const base = b.name === primary ? 20480 : b.name === secondary ? 24576 : 32768;
    return { name: b.name, mac: b.mac, priority: base + vid, base };
  }).sort(compareBridgeIds);
}

function receipt(view: CourtSnapshot, evidence: readonly CityObservation[]) {
  return evidence.find(e => e.roomId === room.id && e.observerId === room.observerId && e.profileId === room.profileId
    && e.caseId === room.hearings[view.hearing].id && e.configurationRevision === view.revision
    && e.tick === view.tick && e.stepId === 'root-election' && e.result === 'root-explained' && !e.stale && !e.staleReason
    && e.fields['winner'] === view.first.name && e.fields['bid'] === view.first.bid && e.fields['reason'] === view.cause
    && e.fields['vlan'] === view.vid);
}

/** Only a hearing record. A fresh Canopy transfer and reply still own O05. */
export function courtProof(evidence: readonly CityObservation[]) {
  const first = receipt(courtSnapshot('intact'), evidence), second = receipt(courtSnapshot('survivors'), evidence);
  return first && second ? [first.id, second.id] : null;
}

export function createRootCourt(run: CityRun, observations: CityObservation[], active: () => boolean) {
  const history = () => [...run.journal.evidence, ...observations].filter(e => e.profileId === room.profileId);
  const retained = run.journal.assistance.filter(h => h.roomId === room.id && h.objectiveId === room.objectiveId);
  const hints: CityJournal['assistance'][number][] = [];
  let view: CourtSnapshot | undefined;
  function current() {
    if (!view) {
      view = courtSnapshot('intact');
      const previous = history();
      if (receipt(view, previous) && !courtProof(previous)) view = courtSnapshot('survivors');
    }
    return view;
  }
  function choose(hearing: Hearing) {
    if (!active() || !hearings.includes(hearing)) return false;
    if (hearing === 'survivors' && !receipt(courtSnapshot('intact'), history())) return false;
    view = courtSnapshot(hearing);
    return true;
  }
  function judge(name: string, reason: string) {
    if (!active()) return null;
    const v = current(), bridge = v.plaques.find(b => b.name === name);
    const wrong = (message: string) => ({ ok: false, message });
    if (!bridge || !reasons.some(([key]) => key === reason)) return wrong('Choose a bridge and the deciding field.');
    if (!bridge.online) return wrong('That bridge is offline. Compare the two that remain.');
    if (reason === 'cost') return wrong('Root path cost measures a route to the elected root. Compare the bridge IDs first.');
    if (reason === 'port') return wrong('The sending port can break a path tie. It cannot elect a bridge.');
    if (v.first !== bridge) return wrong('Another bridge has a lower complete ID. Compare the first field before the MAC.');
    if (reason !== v.cause) return wrong(v.cause === 'mac'
      ? 'The first fields tie. Which part of the bridge ID separates them?'
      : 'The first numbers differ. Which field decides before the MAC?');
    if (!receipt(v, history())) {
      observations.push({ id: crypto.randomUUID(), profileId: room.profileId, caseId: room.hearings[v.hearing].id,
        roomId: room.id, observerId: room.observerId, attempt: run.attempt, configurationRevision: v.revision,
        tick: v.tick, stepId: 'root-election', result: 'root-explained', stale: false, staleReason: null,
        fields: { vlan: v.vid, winner: bridge.name, bid: bridge.bid, reason: v.cause } });
    }
    return { ok: true, message: v.explanation };
  }
  function hint(level: HintLevel) {
    if (!active()) return;
    const hearing = room.hearings[current().hearing];
    const hintId = hearing.id + '-hint-' + level;
    if (![...retained, ...hints].some(h => h.hintId === hintId && h.attempt === run.attempt))
      hints.push({ roomId: room.id, objectiveId: room.objectiveId, level, hintId, attempt: run.attempt });
    return hearing.hints[level - 1];
  }
  return {
    kind: 'court' as const, current, choose, judge, hint, proof: () => courtProof(history()),
    records: () => hearings.map(courtSnapshot).filter(v => receipt(v, history())),
    get hints() { return [...retained, ...hints]; },
    get newHints(): CityJournal['assistance'] { return hints; },
  };
}
export type RootCourt = ReturnType<typeof createRootCourt>;
