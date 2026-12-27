// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { issue, own, policy, reserve, sameId, type ImageIssue } from '../../services/wilderness-rules.ts';
import { validateTrials, type Proofs } from '../../services/wilderness-trials.ts';
import type { CampaignState } from '../types.ts';
import type { WildernessLedger, WildernessRun, WildernessSegment, WildernessSnapshot } from '../wilderness/campaign-types.ts';
import { citySources, pristineDirect, sameOrigin } from './wilderness-origins.ts';

const base = '/episodes/spec007';
const { choices, history } = policy;
interface Acquisition {
  visited: Set<string>;
  earned: Set<string>;
  pages: Set<string>;
}

function validCollection(ledger: WildernessLedger, { visited, earned, pages }: Acquisition) {
  const { collection } = policy;
  const { itemIds, recruits } = ledger.collection;
  if (itemIds.includes(collection.invitation) !== earned.has(choices.verdictObjective)) return false;
  for (const id of itemIds) {
    const prerequisite = own(collection.rewards, id);
    if (!collection.itemIds.includes(id) || prerequisite && !earned.has(prerequisite)) return false;
  }
  for (const id of pages) {
    const page = own(collection.compendium, id);
    if (!page || !page.roomIds.some(room => visited.has(room))) return false;
  }
  const recruited = new Set<string>();
  for (const { characterId, level, abilityIds, progressFlags } of recruits) {
    const guide = own(collection.recruits, characterId);
    if (!guide || recruited.has(characterId) || !pages.has(guide.compendiumId)
      || !(visited.has(guide.availableAt) || earned.has(guide.availableAt))
      || level !== guide.maxLevel || abilityIds.length || progressFlags.length) return false;
    recruited.add(characterId);
  }
  return true;
}

function visit(segment: WildernessSegment, proofs: Proofs, atlas: Set<string>, acquired: Acquisition) {
  const { journal } = segment;
  const start = segment.return ? history.return.roomId : history.replay.roomId;
  if (!journal.mapRoomIds.includes(start)) return false;
  for (const id of journal.mapRoomIds) {
    const room = own(policy.rooms, id);
    if (!room || !room.requires.every(key => proofs.has(key))) return false;
    atlas.add(id);
    acquired.visited.add(id);
  }
  // A return preserves discoveries. Atlas travel can skip rooms in this
  // segment, but cannot put a disconnected room on the original walking map.
  const reachable = new Set([start]);
  for (const id of reachable) {
    for (const neighbor of own(policy.rooms, id)!.neighbors) {
      if (atlas.has(neighbor) && own(policy.rooms, neighbor)!.requires.every(key => proofs.has(key))) reachable.add(neighbor);
    }
  }
  if (!journal.mapRoomIds.every(id => reachable.has(id))) return false;
  for (const id of journal.discoveryIds) {
    const found = own(policy.discoveries, id);
    if (!found || !journal.mapRoomIds.includes(found.roomId) || !acquired.pages.has(found.compendiumId)) return false;
  }
  for (const id of journal.completedQuestIds) {
    const room = own(policy.quests, id);
    if (!room || !journal.mapRoomIds.includes(room)) return false;
  }
  for (const subject of proofs.keys()) acquired.earned.add(subject);
  return true;
}

function validAnchor(run: WildernessRun) {
  const room = own(policy.rooms, run.roomId);
  return !!room && room.safePositionId === run.safePositionId && room.safeStates.includes(run.safeState)
    && run.activeSegment.journal.mapRoomIds.includes(run.roomId)
    && (run.safeState !== 'safe-continue' || !!run.activeSegment.choices['spec007:EW-B2']);
}

function replayed(run: WildernessRun, prior: WildernessRun | undefined, ids: Set<string>) {
  const { replay, origin } = run;
  if (!prior) return !replay;
  if (!replay || !sameId(replay.fromRunId, prior.runId) || !sameId(replay.fromSegmentId, prior.activeSegment.segmentId)
    || replay.warningVersion !== history.replay.warningVersion || !reserve(ids, replay.operationId)) return false;
  // Whether an eligible dispatch actually existed then belongs to the
  // authoritative replay transaction. Subsequent city play can change it.
  return replay.dispatch === 'historical' ? sameOrigin(origin, prior.origin) : origin.kind !== 'direct';
}

function returned(segment: WildernessSegment, prior: WildernessSegment | undefined, ids: Set<string>) {
  const back = segment.return;
  if (!prior) return !back;
  return back && sameId(back.fromSegmentId, prior.segmentId) && back.warningVersion === history.return.warningVersion
    && reserve(ids, back.operationId);
}

/** Validate *every* segment against its own proof set, decisions and origin.
 * Only the small retained map crosses a return. Nothing crosses a full replay. */
export function wildernessIssue(image: WildernessSnapshot, earlier: CampaignState): ImageIssue | null {
  const ledger = image.episodes.spec007;
  const runs = ledger.activeRun ? [...ledger.archivedRuns, ledger.activeRun] : [];
  if (ledger.entry && (!pristineDirect(earlier) || runs[0]?.origin.kind !== 'direct')) return issue(base + '/entry', 'safe-state');
  const events = image.outcomeHistory.flatMap((event, index) => event.episodeId === 'spec007' ? [{ event, index }] : []);
  if (!runs.length) return events.length ? issue('/outcomeHistory') : null;
  const ids = new Set<string>();
  const sourceIndex = citySources(image, ids);
  const acquired: Acquisition = { visited: new Set(), earned: new Set(), pages: new Set(ledger.collection.compendiumIds) };
  let signed = 0, previousSource = -1;
  for (const [r, run] of runs.entries()) {
    const path = base + (run === ledger.activeRun ? '/activeRun' : '/archivedRuns/' + r);
    if (!reserve(ids, run.runId) || !replayed(run, runs[r - 1], ids)) return issue(path + '/replay');
    const source = sourceIndex(run.origin);
    if (source === undefined || source < previousSource) return issue(path + '/origin', 'reference');
    previousSource = source;
    const atlas = new Set<string>();
    let retained: Proofs = new Map();
    const segments = [...run.archivedSegments, run.activeSegment];
    if ((segments.length > 1 || run !== ledger.activeRun) && !segments[0]!.choices['spec007:EW-B1']) return issue(path + '/archivedSegments');
    for (const [s, segment] of segments.entries()) {
      const here = path + (segment === run.activeSegment ? '/activeSegment' : '/archivedSegments/' + s);
      if (!reserve(ids, segment.segmentId) || !returned(segment, segments[s - 1], ids)) return issue(here + '/return');
      const read = validateTrials(segment, run.origin, retained, ids, here);
      if ('code' in read) return read;
      if (!visit(segment, read.proofs, atlas, acquired)) return issue(here + '/journal', 'reference');
      retained = new Map([...read.proofs].filter(([id]) => history.return.retained.includes(id)));
      const verdict = segment.choices['spec007:EW-B2'];
      if (verdict) {
        const record = events[signed++];
        if (!record || record.index <= source || !sameId(record.event.runId, run.runId)
          || !sameId(record.event.segmentId, segment.segmentId) || !sameId(record.event.operationId, verdict.operationId)) {
          return issue('/outcomeHistory');
        }
        acquired.earned.add(choices.verdictObjective);
      }
    }
    if (!validAnchor(run)) return issue(path + '/safePositionId', 'safe-state');
  }
  if (signed !== events.length) return issue('/outcomeHistory');
  return validCollection(ledger, acquired) ? null : issue(base + '/collection', 'reference');
}
