// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import cast from '../../content/spec002/characters.json';
import exchange from '../../content/spec002/rooms/C03.json';
import quay from '../../content/spec002/rooms/C04.json';
import neighbours from '../../content/spec002/quay-neighbors.json';
import type { AbilityId, CharacterId, FlagId } from '../domain/types';
import type { CampaignState, CityRun, RecruitProgress } from './types';
import type { CityObservation } from './exchange-journal';
import { cityRecruits, mothId, partyPlaces, sealId } from './party-roster';

export const residents = cast.residents;
export type Resident = typeof residents[number];
export const meeting = (resident: Resident) => resident.id.replace(':CHAR-', ':FACT-met-');
const bookmark = 'spec002:FLAG-moth-bookmark', margin = 'spec002:FLAG-seal-margin';
const movedStation = exchange.stations.B;
type Entry = { vid: number; mac: string; portId: string; kind: string; lastSeenTick: number | null };

function entries(rows: unknown): Entry[] {
  if (!Array.isArray(rows) || !rows.every(row => row && Number.isInteger(row.vid) && typeof row.mac === 'string'
    && typeof row.portId === 'string' && (row.kind === 'dynamic' ? Number.isInteger(row.lastSeenTick)
      : row.kind === 'static' && row.lastSeenTick === null))) return [];
  return rows;
}

function movement(e: CityObservation) {
  const f = e.fields;
  if (e.stepId !== 'source-at-new-port' || f['admitVid'] !== 10 || f['source'] !== movedStation.mac
    || f['ingressPortId'] !== 'spec002:p6') return null;
  const before = entries(f['before']), after = entries(f['after']);
  const source = (row: Entry) => row.vid === 10 && row.mac === movedStation.mac && row.kind === 'dynamic';
  if (before.find(source)?.portId !== movedStation.portId || after.find(source)?.portId !== f['ingressPortId']) return null;
  return { e, before, after };
}

function mapping(e: CityObservation) {
  const f = e.fields, holder = f['receivedBy'];
  if (e.roomId !== quay.id || e.profileId !== neighbours.profileId || e.configurationRevision !== quay.revision
    || e.stale || f['jobId'] || e.stepId !== 'ipv4-letter' || (holder !== 'peer' && holder !== 'gateway')
    || !['spec002:' + holder + '-miss', 'spec002:' + holder + '-hit'].includes(e.caseId)) return null;
  const station = neighbours.stations[holder], ip = f['destinationIp'];
  const card = Object.values(quay.letters).find(letter => letter.destinationIp === ip);
  const cache = f['cache'];
  if (!card || card.nextHop !== station.address || f['nextHop'] !== card.nextHop || f['letterIp'] !== ip
    || f['destination'] !== station.mac || !Array.isArray(cache)
    || !cache.some(row => row?.owner === 'sender' && row.interface === neighbours.stations.sender.interface
      && row.address === station.address && row.mac === station.mac && row.state === 'usable')) return null;
  return { e, holder, filed: f['filed'] === holder, card, station };
}

/** Read only the player's observed fields. The book never advances an instrument
 * or contributes an observation, objective, hint or award of its own. */
export function companionEvidence(run: CityRun) {
  const log = run.journal.evidence;
  const onPlate = (e: CityObservation) => e.roomId === exchange.id && e.profileId === exchange.register.profile
    && e.configurationRevision === exchange.register.revision && e.caseId === 'spec002:station-move';
  const plate = log.filter(e => !e.stale && onPlate(e));
  const move = plate.flatMap(e => movement(e) ?? []).at(-1);
  const other = move && plate.find(e => e.attempt === move.e.attempt && e.stepId === 'other-vlan'
    && e.fields['admitVid'] === 20 && e.fields['destination'] === movedStation.mac
    && Array.isArray(e.fields['observedEgress']) && e.fields['observedEgress'].join() === 'spec002:p3');
  const mappings = log.flatMap(e => mapping(e) ?? []);
  const peer = mappings.filter(m => m.filed && m.holder === 'peer').at(-1);
  const transfer = mappings.filter(m => m.filed && m.card === quay.letters.alternate).at(-1);
  const pinned = run.flags[bookmark], annotated = run.flags[margin];
  const marked = log.find(e => e.id === pinned && onPlate(e));
  return { move, other, mappings, peer, transfer, bookmarkPages: marked && movement(marked),
    bookmarked: !!move && move.e.id === pinned, annotated: mappings.find(m => m.e.id === annotated),
    oldMark: (id: string) => log.find(e => e.id === (id === mothId ? pinned : annotated) && e.stale),
    bells: log.filter(e => !e.stale && e.profileId === exchange.profile && e.caseId === exchange.case).length,
  };
}

export type CompanionAction =
  | { kind: 'talk' | 'invite' | 'upgrade' | 'travel' | 'rest' | 'bookmark'; id: string }
  | { kind: 'annotate'; id: string; observationId: string };

export function residentPage(state: CampaignState, person: Resident) {
  const { activeRun: run, archivedRuns } = state.episodes.spec002;
  const { id } = person, here = person.roomId === run.roomId;
  const entry = meeting(person), met = run.journal.factIds.includes(entry);
  const historical = archivedRuns.flatMap((old, n) => old.journal.factIds.includes(entry) ? [n + 1] : []);
  const member = cityRecruits(state.episodes.spec002).find(r => r.characterId === id);
  const active = !!member && state.player.activeAllyIds.some(key => key === id);
  const evidence = companionEvidence(run);
  const ready = id === mothId ? !!evidence.move : id === sealId && run.completedObjectiveIds.includes(quay.objectiveId);
  const practiced = id === mothId ? !!evidence.other : id === sealId && !!evidence.peer && !!evidence.transfer;
  return { here, met, historical, member, active, evidence, invite: here && met && !member && ready,
    upgrade: here && member?.level === 1 && practiced, compare: active && member?.level === 2 && practiced,
  };
}

/** Only these fields belong to the book. The visit retains its live presses,
 * notebook, attempts, history, and every decision under their original owners. */
export type BookChange = {
  player: CampaignState['player'];
  recruits: CityRun['recruits'];
  factIds: CityRun['journal']['factIds'];
  flags: CityRun['flags'];
};
export function turnCityPage(state: CampaignState, action: CompanionAction): BookChange | null {
  if (state.episodeId !== 'spec002') return null;
  const { activeRun: run } = state.episodes.spec002;
  const { player } = state, { recruits, flags } = run;
  const { factIds } = run.journal;
  const current = { player, recruits, flags, factIds };
  const { id, kind } = action;
  if (kind === 'travel' || kind === 'rest') {
    const old = player.activeAllyIds;
    const travelling = old.some(key => key === id);
    if (travelling !== (kind === 'rest')) return null;
    const ids = travelling ? old.filter(key => key !== id) : [...old, id as CharacterId];
    const activeAllyIds = partyPlaces(ids, player.recruits, state.episodes.spec002);
    return activeAllyIds && { ...current, player: { ...player, activeAllyIds } };
  }

  const person = residents.find(row => row.id === id);
  if (!person) return null;
  const { here, met, invite, upgrade, active, evidence } = residentPage(state, person);
  if (kind === 'talk') {
    if (!here) return null;
    return met ? current : { ...current, factIds: [...factIds, meeting(person)] };
  }
  const ability = person.companion;
  if (!ability) return null;
  if (kind === 'invite' && invite) {
    const member: RecruitProgress = { characterId: id as CharacterId, level: 1, abilityIds: [],
      progressFlags: [ability.progressFlag as FlagId] };
    return { ...current, recruits: [...recruits, member] };
  }
  if (kind === 'upgrade' && upgrade) {
    return { ...current, recruits: recruits.map(member => member.characterId === id
      ? { ...member, level: 2, abilityIds: [ability.abilityId as AbilityId] } : member) };
  }
  if (!active) return null;
  if (kind === 'bookmark' && id === mothId && evidence.move)
    return { ...current, flags: { ...flags, [bookmark]: evidence.move.e.id } };
  if (kind === 'annotate' && id === sealId && evidence.mappings.some(row => row.e.id === action.observationId))
    return { ...current, flags: { ...flags, [margin]: action.observationId } };
  return null;
}

export interface CityCompanions {
  read(): CampaignState | null;
  act(action: CompanionAction): boolean;
}
