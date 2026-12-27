// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { AttemptId, ConfigurationRevision } from '../../domain/types.ts';
import earlier from '../../services/campaign-policy.generated.json' with { type: 'json' };
import { own, policy, steps } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import { cityDirections } from '../city-walk.ts';
import { wildernessDispatch } from '../migrations/wilderness.ts';
import { ironThresholdHandover } from '../repair-handover.ts';
import { freezeMigration } from '../save-migrations.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import { measureStation, type Instrument } from './crossover-instruments.ts';
import type { FieldworkHost } from './fieldwork.ts';
import { admitWildernessCampaign } from './postern.ts';
import type { TicketReading } from './ticket-fieldwork.ts';

export type { Instrument };
type Mode = 'loan' | 'visit';
const sites = {
  span: ['spec007:X1','span',1], meter: ['spec007:X1','meter',1], trunk: ['spec007:X1','trunk',2],
  switch: ['spec007:X2','gratuitous-reply',2], island: ['spec007:X3','islands',2],
  snoop: ['spec007:X5','membership',2], wire: ['spec007:X8','ppp',1],
} as const;

// This is a detached return through the existing doors. Only an instrument
// can run here. No earlier room reducer, journal or save is opened.
function entry(snapshot: WildernessSnapshot, destination: string) {
  const { spec001, spec002 } = snapshot.episodes;
  const dispatch = wildernessDispatch(spec002);
  if (dispatch.kind === 'shutdown') return 'IC-E3';
  if (dispatch.kind !== 'service' || !dispatch.filed || spec002.activeRun.safeState === 'safe-preparation') return 'unfiled';
  const start = { ...spec002.activeRun, roomId:'spec002:C12' };
  if (destination.startsWith('spec002:')) {
    return cityDirections(start,destination) && own(earlier.cityEntries,destination+'.entry') === destination
      ? 'available' : 'unavailable';
  }
  const history = snapshot.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []);
  if (!cityDirections(start,'spec002:C01') || String(spec001.roomId) !== 'spec001:R12'
    || String(spec001.position.safePositionId) !== 'spec001:R12.entry' || !ironThresholdHandover(spec001,history)) return 'threshold';
  // R12 leads back to R11. R06 and R03 are reachable along the existing
  // return corridors via the Vault or Echo Cavern. Never restart the Rift.
  const floor = own(earlier.underworldPositions,anchor(destination));
  return floor?.roomId === destination && floor.eligibleStates.includes('stable-exploration') ? 'available' : 'unavailable';
}
function anchor(roomId: string) {
  return roomId + (roomId === 'spec001:R11' ? '.preparation' : '.entry');
}

/** A privately issued measurement belongs to one admitted owner and one
 * configuration. Recreating its fields, or even its UUID, cannot turn a
 * loan into a visit. Readers of the journal still check the issued schema. */
export function beginCrossover(host: FieldworkHost, ticket: string, attempt = 1, revision = 0) {
  const original = host.current();
  const snapshot = original && admitWildernessCampaign(original);
  const run = snapshot?.episodes.spec007.activeRun;
  const rules = own(steps,ticket);
  if (!original || !snapshot || snapshot.episodeId !== 'spec007' || !run || !rules
    || !Object.values(sites).some(([id])=>id===ticket) || !Number.isSafeInteger(attempt) || attempt < 1
    || !Number.isSafeInteger(revision) || revision < 0) return null;
  const { roomId,runId,activeSegment:{ segmentId } } = run;
  const { adventureId } = snapshot;
  let disposed = false;
  function eligible() {
    const play = !disposed && host.access.play;
    if (!play || play.roomId !== roomId || !play.loanIds.includes(ticket)
      || host.current() !== original || !agrees(original,snapshot)) disposed = true;
    return !disposed;
  }
  if (!eligible()) return null;
  const issueId = crypto.randomUUID();
  let attemptId = crypto.randomUUID() as AttemptId;
  const active = new Map<Instrument['instrument'],StationReading>();
  const receipts = new WeakMap<TicketReading,StationReading>();
  let setup: unknown;

  function access(instrument: Instrument['instrument']) {
    const site = own(sites,instrument);
    if (!site || site[0] !== ticket || !eligible()) return 'unavailable';
    const visit = own(rules!,site[1])?.find(step=>step.route==='visit' && step.roomId===roomId);
    if (!visit) return 'unavailable';
    if (!host.access.canVisitStation?.(original!,visit.sourceRoomId)) {
      if (active.get(instrument)?.route === 'visit') active.delete(instrument);
      return 'earlier-access-unavailable';
    }
    return entry(snapshot!,visit.sourceRoomId);
  }

  function change(nextAttempt: number, nextRevision: number) {
    if (!eligible() || !Number.isSafeInteger(nextAttempt) || !Number.isSafeInteger(nextRevision)
      || nextRevision < revision || nextAttempt < attempt || (nextAttempt===attempt && nextRevision===revision)) return false;
    active.clear();
    setup = undefined;
    if (nextAttempt !== attempt) attemptId = crypto.randomUUID() as AttemptId;
    attempt = nextAttempt;
    revision = nextRevision;
    return true;
  }
  function read(input: Instrument, route: Mode) {
    if (!input || typeof input !== 'object' || Object.getPrototypeOf(input) !== Object.prototype
      || !eligible() || (route !== 'loan' && route !== 'visit')) return null;
    const instrument = input.instrument;
    const site = own(sites,instrument);
    if (!site || site[0] !== ticket || (route==='visit' && access(instrument)!=='available')) return null;
    const [,stepId,layer] = site;
    const rule = own(rules!,stepId)?.find(s=>s.roomId===roomId && s.route===route);
    const profile = rule && own(policy.profiles,rule.profileId);
    if (!rule || !profile || profile.source!=='T026' || profile.profileVersion!==1) return null;
    const { instrument: _, ...settings } = input;
    if (setup && !agrees(settings,setup)) return null;
    const result = measureStation(input,route==='visit',{ attemptId, configurationRevision:revision as ConfigurationRevision });
    if (!result || !result.events.length) return null;
    // X3 and X5 include the comparison before the selected intervention.
    // Reopening that same instrument does not apply the edit again.
    if (!setup && 'intervention' in input && input.intervention !== 'none' && input.intervention !== 'wrong-static') {
      if (!Number.isSafeInteger(revision + 1)) return null;
      revision++;
    }
    const { modelId,modelVersion,profileId,profileVersion,sourceRoomId } = rule;
    const { fixtureHash } = profile;
    setup = structuredClone(settings);
    const sample = freezeMigration({ ...result, settings:structuredClone(settings),layer,instrument,route,stepId,sourceRoomId,roomId,
      safePositionId:anchor(sourceRoomId),issueId,adventureId,runId,segmentId,ticket,attempt,revision,
      modelId,modelVersion,profileId,profileVersion,fixtureHash,family:'ipv4',vrf:'default',
      atMs:result.events.at(-1)!.ms } as const);
    active.set(instrument,sample);
    return sample;
  }
  type StationReading = NonNullable<ReturnType<typeof read>>;

  function current(sample: StationReading) {
    if (!sample || active.get(sample.instrument) !== sample || !eligible()) return false;
    if (sample.route === 'visit' && access(sample.instrument) !== 'available') {
      active.delete(sample.instrument);
      return false;
    }
    return true;
  }
  function observation(sample: StationReading): TicketReading | null {
    if (!current(sample) || !sample.fields) return null;
    const { stepId, sourceRoomId, route, fields } = sample;
    const row = Object.freeze({ stepId,sourceRoomId,route,fields,kind:'observed' as const });
    receipts.set(row,sample);
    return row;
  }
  function witnessed(row: TicketReading, number: number, configuration: number, repairs: unknown) {
    const sample = receipts.get(row);
    return !!sample && current(sample) && sample.attempt === number && sample.revision === configuration
      && (!('order' in sample.settings) || agrees(repairs,sample.settings.order));
  }
  return Object.freeze({ access, change, read, current, observation, witnessed,
    dispose() { active.clear(); disposed = true; } });
}

export type StationReading = NonNullable<ReturnType<NonNullable<ReturnType<typeof beginCrossover>>['read']>>;
