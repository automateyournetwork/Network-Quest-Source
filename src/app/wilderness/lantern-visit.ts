// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { lanternFrame, runLanternTrial, type LanternAction, type LanternInitial, type LanternResult } from '../../domain/network/ndp.ts';
import type { CharacterId } from '../../domain/types.ts';
import { policy, sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import type { WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { beginFieldwork, type FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { admitWildernessCampaign } from '../../state/wilderness/postern.ts';

const room = 'spec007:W21', objective = 'spec007:O21';
const nadia = 'spec007:CHAR-nadia-the-narwhal';
const recruited = (image: WildernessSnapshot) =>
  image.episodes.spec007.collection.recruits.some(r => r.characterId === (nadia as CharacterId));

/** Compare survives both replay points. Only the active proof satisfies O21. */
export function lanternJoined(host: FieldworkHost) {
  const image = host.current();
  return !!image && host.access.play?.roomId === room && (recruited(image)
    || !!image.episodes.spec007.activeRun?.activeSegment.proofs[objective]);
}

function invite(image: WildernessSnapshot) {
  if (recruited(image)) return image;
  const { spec007 } = image.episodes, { collection } = spec007;
  const { compendiumId, maxLevel } = policy.collection.recruits[nadia];
  const friend = { characterId: nadia as CharacterId, level: maxLevel, abilityIds: [], progressFlags: [] };
  const compendiumIds = collection.compendiumIds.includes(compendiumId)
    ? collection.compendiumIds : [...collection.compendiumIds, compendiumId];
  return admitWildernessCampaign({ ...image, episodes: { ...image.episodes, spec007: { ...spec007, collection: {
    ...collection, recruits: [...collection.recruits, friend], compendiumIds,
  } } } });
}

// Extract the registered observation from the same trial shown in the trace.
// Neither a cached neighbour nor a shared group is evidence of an NA reply.
function observation(result: LanternResult) {
  const { events, residual } = result;
  const terminal = events.at(-1);
  if (result.outcome !== 'accepted' || terminal?.type !== 'friends.joined' || terminal.objective !== objective
    || !('globalV6' in residual) || !residual.globalV6) return null;
  const group = events.find(e => e.type === 'group.derived');
  const ra = events.find(e => e.type === 'ra.accepted');
  const dad = events.find(e => e.type === 'dad.passed');
  const pair = events.find(e => e.type === 'comparison.visible');
  if (!group || !ra?.router || !dad?.usable || dad.address !== residual.globalV6 || !pair) return null;
  const reply = lanternFrame(pair.nadiaReply);
  if (!('ipv6' in reply) || reply.icmpv6.type !== 136 || !reply.icmpv6.S
    || reply.icmpv6.target !== group.target || reply.ipv6.dst !== dad.address) return null;
  return { group: group.group, mac: group.mac, reply: 'unicast-NA', dad: 'clear',
    slaac: dad.address, dhcpv6: ra.dhcpv6Signal, defaultRouter: ra.router.via };
}

export function lanternVisit(host: FieldworkHost) {
  const image = host.current();
  // Keep the intermediate proof private. Install the admitted proof, recruit
  // and compendium page in one replacement without changing active allies.
  const work = beginFieldwork({
    access: host.access, current: () => host.current(),
    replace(expected, candidate) {
      const next = invite(candidate);
      return !!next && expected === image && host.current() === image && host.access.play?.roomId === room
        && host.replace(expected, next);
    },
  }, room);
  if (!image || !work.ok || host.current() !== image) return null;
  const { snapshot, run, submit } = work;
  const { journal, proofs } = run.activeSegment;
  let proof = journal.evidence.find(e => sameId(e.id, proofs[objective])) ?? null;
  if (work.completed && proof?.stepId !== 'field-21') return null;
  let retired = false, pending: LanternResult | null = null, attempt = work.attempt;
  function active() {
    const play = host.access.play;
    return !retired && !proof && image === host.current() && play?.roomId === room
      && play.objectiveId === objective && agrees(image, snapshot);
  }
  function predict(initial: LanternInitial, action: LanternAction) {
    if (!active() || pending || action.type !== 'teach-seal' || !('recording' in initial)
      || initial.attempt !== attempt) return null;
    const result = runLanternTrial(initial, action);
    if (result.outcome === 'accepted') pending = result;
    else if (result.outcome === 'rejected') attempt++;
    else return null;
    return result;
  }
  function finish(result: LanternResult) {
    if (!pending || result !== pending || !active()) return false;
    const fields = observation(result);
    if (!fields || !submit([{ stepId: 'field-21', kind: 'proof', fields }], attempt).ok) return false;
    proof = host.current()!.episodes.spec007.activeRun!.activeSegment.journal.evidence.at(-1)!;
    pending = null;
    return true;
  }
  return Object.freeze({ predict, finish, get proof() { return proof; }, get attempt() { return attempt; },
    get joined() { return !!proof || recruited(snapshot); }, dispose() { retired = true; pending = null; } });
}

export type LanternVisit = NonNullable<ReturnType<typeof lanternVisit>>;
