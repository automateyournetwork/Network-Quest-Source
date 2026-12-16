// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C06.json';
import { crossLetter, fitLoom, type Crossing, type CrossingResult, type Landing, type Loom } from '../domain/tagbridge';
import type { DyersBench } from './dyers';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

type Hint = CityJournal['assistance'][number];
type Swatch = ReturnType<DyersBench['proof']>;
type Entry = Omit<CityObservation,'id' | 'stale' | 'staleReason'>;
interface Spindle {
  loom: Loom;
  seal: string | null;
  west?: CityObservation;
  east?: CityObservation;
  result?: CrossingResult;
  receipts: CityObservation[];
  filed: boolean;
}
const isTrial = (value: unknown): value is Crossing => typeof value === 'string' && Object.hasOwn(room.trials,value);
const belongs = (e: CityObservation) => e.roomId === room.id && (e.profileId === room.profileId || e.profileId === room.plateProfileId)
  && isTrial(e.fields['spindle']);
const sealFor = (trial: Crossing, swatch: Swatch) => trial === 'swatch' ? swatch?.evidenceId ?? null : null;

function inspect(spindle: Spindle, side: Landing, attempt: number): Entry {
  const { loom, seal } = spindle;
  const { portId, allowed, native, tagged } = loom[side];
  return { roomId:room.id, observerId:portId, profileId:room.plateProfileId, caseId:'spec002:plates-' + loom.trial,
    attempt, configurationRevision:loom.configurationRevision, stepId:'read-' + side, tick:0,
    fields:{ spindle:loom.trial, seal, allowed, native, tagged }, result:'read-trunk' };
}
function stamp(spindle: Spindle, result: CrossingResult, index: number): Entry {
  const { roomId, caseId, profileId, configurationRevision, attempt } = result.trace;
  const { stepId, observerId, tick, reason, traceIndex } = result.trace.steps[index]!;
  return { roomId, caseId, profileId, configurationRevision, attempt, stepId, observerId, tick, traceIndex, result:reason,
    fields:{ spindle:spindle.loom.trial, seal:spindle.seal, ...result.measured[index]!, counts:result.counts } };
}

// A restored reading can be kept with only a subset of fields, but it cannot
// count as the current trial unless the complete measured record still agrees.
function agrees(value: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(value) && value.length === expected.length && expected.every((v,i) => agrees(value[i],v));
  if (expected && typeof expected === 'object') return !!value && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(expected).every(([key,v]) => agrees((value as Record<string,unknown>)[key],v));
  return value === expected;
}
function reopen(trial: Crossing, swatch: Swatch, history: CityObservation[]) {
  const loom = fitLoom(trial,swatch?.lead === 'office');
  const seal = sealFor(trial,swatch);
  const spindle: Spindle = { loom, seal, receipts:[], filed:false };
  const rows = history.filter(r => r.fields['spindle'] === trial && !r.stale && r.staleReason === null && r.fields['seal'] === seal);
  for (const side of ['west','east'] as const) {
    const read = rows.filter(r => r.stepId === 'read-' + side).at(-1);
    if (read && agrees(read,inspect(spindle,side,read.attempt))) spindle[side] = read;
  }
  const draws = rows.filter(r => r.profileId === room.profileId);
  const last = draws.at(-1);
  if (!last) return spindle;
  const result = crossLetter(loom,last.attempt);
  if (!result || draws.length !== result.trace.steps.length || !draws.every((r,i) => agrees(r,stamp(spindle,result,i)))) return spindle;
  spindle.receipts = draws;
  spindle.result = result;
  spindle.filed = !!(spindle.west && spindle.east && result.delivered && seal && last.fields['filedVid'] === result.span?.vid
    && last.fields['filedNative'] === loom.west.native && last.fields['filedEdge'] === 'plain');
  return spindle;
}

const readings = (s: Spindle) => !!s.west && !!s.east;
export function nativeFinding(s: Spindle) {
  if (!readings(s)) return 'Read both ends before comparing the native settings.';
  return s.loom.west.native === s.loom.east.native
    ? 'Both ends agree. Untagged arrivals here belong to VLAN ' + s.loom.west.native + '.'
    : 'Native mismatch. An untagged arrival means ' + s.loom.west.native + ' at West and ' + s.loom.east.native + ' at East.';
}

/** Each comparison has its own fixed pair of stencils. Looking at the
 * Ferryman’s demonstration cannot alter the apprentice’s crossing. */
export function createTagLoom(run: CityRun, observations: CityObservation[], active: () => boolean,
  swatch: DyersBench['proof'], award: () => void) {
  const previous = run.journal.evidence.filter(belongs);
  const retainedHints = run.journal.assistance.filter(h => h.roomId === room.id);
  const hints: Hint[] = [];
  const spindles = new Map<Crossing,Spindle>();
  let attempt = run.attempt;
  let trial: Crossing = 'swatch';
  let earned = run.completedObjectiveIds.includes(room.objectiveId);
  let message = '';
  function current(key: Crossing = trial) {
    const seal = sealFor(key,swatch());
    let s = spindles.get(key);
    if (!s || s.seal !== seal) {
      s = reopen(key,swatch(),previous);
      spindles.set(key,s);
      if (key === trial) message = '';
    }
    return s;
  }
  function record(row: Entry) {
    const observation = { id:crypto.randomUUID(), ...row, stale:false, staleReason:null };
    observations.push(observation);
    return observation;
  }
  function choose(value: string) {
    if (!active() || !isTrial(value)) return false;
    trial = value;
    message = '';
    return true;
  }
  function read(side: Landing) {
    if (!active() || (side !== 'west' && side !== 'east')) return false;
    const s = current();
    s[side] ??= record(inspect(s,side,attempt));
    message = nativeFinding(s);
    return true;
  }
  function send() {
    if (!active()) return false;
    const s = current();
    const repeated = (e: CityObservation) => e.profileId === room.profileId && e.caseId === s.loom.caseId && e.attempt === attempt;
    const next = observations.some(repeated) || previous.some(repeated) ? attempt + 1 : attempt;
    const result = crossLetter(s.loom,next);
    if (!result) return false;
    attempt = next;
    s.result = result;
    s.filed = false;
    s.receipts = result.trace.steps.map((_,i) => record(stamp(s,result,i)));
    message = !result.span ? 'No span copy. West excludes 20. Try 10 on the same allowed lists.'
      : !result.landing ? 'East saw a tag but refused 20 before learning. No east link got a copy.'
      : 'A copy left ' + result.edgePortId!.slice(8) + '. Read the crossing slip.';
    return true;
  }
  function file(vid: string, native: string, edge: string) {
    if (!active()) return false;
    const s = current(), proof = swatch();
    const reject = (words: string) => { message = words; return false; };
    if (trial !== 'swatch') return reject('Return to Dyer’s crossing to file your own letter.');
    if (!proof || !s.seal) return reject('File a fresh swatch at the District Dyers before claiming this crossing.');
    if (s.filed) return false;
    if (!readings(s)) return reject('Read both brass stencils on this crossing.');
    const result = s.result;
    if (!result?.delivered || result.trace.caseId !== proof.caseId || s.loom.ingress !== proof.ingressPortId
      || result.span?.vid !== proof.admitVid) return reject('Send a fresh letter from the jack on your swatch.');
    const code = vid.trim();
    if (!/^(?:[0-9]+|0x[0-9a-f]+)$/i.test(code) || Number(code) !== result.span.vid) {
      return reject('Read the twelve VID bits on the span. Use decimal or start hexadecimal with 0x.');
    }
    if (native !== String(s.loom.west.native) || native !== String(s.loom.east.native)) {
      return reject('Read which native VLAN both ends send untagged. It can differ from the letter’s VLAN.');
    }
    if (edge !== 'plain') return reject('Inspect the east desk copy after it leaves the trunk. Is the tag still there?');
    const last = s.receipts.at(-1)!;
    s.receipts[s.receipts.length - 1] = { ...last, fields:{ ...last.fields,
      filedVid:result.span.vid, filedNative:s.loom.west.native, filedEdge:edge } };
    s.filed = earned = true;
    award();
    message = 'Crossing filed. O04 stamped. The desk got one plain copy. The office stayed clear.';
    return true;
  }
  function date(e: CityObservation): CityObservation {
    if (e.stale || !belongs(e)) return e;
    const key = e.fields['spindle'] as Crossing;
    const changed = e.fields['seal'] !== sealFor(key,swatch());
    const s = current(key);
    const entry = [s.west,s.east,...s.receipts].find(row => row?.id === e.id);
    if (entry && !changed) return entry;
    return { ...e, stale:true, staleReason:changed ? 'Dyer’s swatch changed' : 'Earlier loom reading' };
  }
  function hint(level: HintLevel) {
    if (!active()) return;
    const card = room.hints[level-1]!;
    if (![...retainedHints,...hints].some(h => h.hintId === card.id && h.attempt === attempt)) {
      hints.push({ roomId:room.id, objectiveId:room.objectiveId, hintId:card.id, level, attempt });
    }
    return card.text;
  }
  function proof() {
    const s = current('swatch');
    if (!s.filed || !s.seal || !s.west || !s.east || !earned) return null;
    return { swatchId:s.seal, west:s.west.id, east:s.east.id, receipts:s.receipts.map(r => r.id),
      configurationRevision:s.loom.configurationRevision, caseId:s.loom.caseId };
  }
  return { kind:'tagbridge' as const, choose, read, send, file, date, hint, proof,
    get attempt() { return attempt; },
    get view() { return { spindle:current(), trial, attempt, earned, message }; },
    get comparison() {
      const omitted = current('omit').result, control = current('control').result;
      return !!omitted && !omitted.span && control?.span?.vid === 10 && control.counts[4] === 1;
    },
    get history() { return [...previous,...observations.filter(belongs)].map(date); },
    get hints() { return [...retainedHints,...hints]; },
    get newHints() { return hints; },
  };
}
export type TagLoom = ReturnType<typeof createTagLoom>;
