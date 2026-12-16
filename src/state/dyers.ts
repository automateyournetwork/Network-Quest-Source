// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C05.json';
import { dyeLetter, type DyeRack } from '../domain/district-dyers';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

type Hint = CityJournal['assistance'][number];
const fromRack = (e: CityObservation) => e.roomId === room.id && e.profileId === room.profileId && e.observerId === room.observerId;
const initial: DyeRack = { lead:'desk', twenty:'office' };

function retainedRack(e?: CityObservation): DyeRack | null {
  if (!e || e.stale) return null;
  const { lead, twenty } = e.fields;
  return (lead === 'desk' || lead === 'office') && (twenty === 'desk' || twenty === 'office') ? { lead, twenty } : null;
}

// Compare nested rows by field, even when a save reader has reordered object keys.
function matches(actual: unknown, measured: unknown): boolean {
  if (Array.isArray(measured)) return Array.isArray(actual) && actual.length === measured.length && measured.every((v,i) => matches(actual[i],v));
  if (measured && typeof measured === 'object') return !!actual && typeof actual === 'object'
    && Object.entries(measured).every(([k,v]) => matches((actual as Record<string,unknown>)[k],v));
  return actual === measured;
}

const counts = (f: ReturnType<typeof dyeLetter>['fields']) => 'East desk ' + f.eastDesk + ' · office ' + f.eastOffice + ' · registry ' + f.eastRegistry + '.';

/** A swatch verifies two edge observations. Tagbridge must still inspect its
 * own span before O04. This practice rack cannot change a charter or verdict. */
export function createDyersBench(run: CityRun, observations: CityObservation[], active: () => boolean) {
  const retained = run.journal.evidence.filter(fromRack);
  const retainedHints = run.journal.assistance.filter(e => e.roomId === room.id);
  const newHints: Hint[] = [];
  let reading = retained.at(-1);
  const savedRack = retainedRack(reading);
  let rack = savedRack ?? initial;
  let configurationRevision = reading?.configurationRevision ?? 1;
  let attempt = run.attempt;
  let sample: ReturnType<typeof dyeLetter> | undefined;
  if (savedRack && reading?.stepId === 'count-links') {
    const check = dyeLetter(savedRack,reading.attempt,configurationRevision);
    if (reading.caseId === check.trace.caseId && reading.tick === 2 && reading.traceIndex === 0
      && matches(reading.fields,check.fields)) sample = check;
  }
  let filed = !!sample?.delivered && reading?.fields['filedDesk'] === 1 && reading.fields['filedOffice'] === 0;
  const ready = 'Swatch filed. Take the west reading to Tagbridge to check the trunk.';
  const untested = 'Get one copy to the east desk in VLAN 20. Keep the east office clear.';
  const inspect = 'Read the counters, then file both east counts.';
  let message = filed ? ready : sample ? inspect : untested;
  function record(row: CityObservation) {
    observations.push(row);
    reading = row;
  }
  function adjust(change: 'keys' | 'lead') {
    if (!active()) return false;
    rack = change === 'keys'
      ? { ...rack, twenty:rack.twenty === 'desk' ? 'office' : 'desk' }
      : { ...rack, lead:rack.lead === 'desk' ? 'office' : 'desk' };
    configurationRevision++;
    sample = undefined;
    filed = false;
    message = (change === 'keys' ? 'Assignments swapped. The lead stayed put.' : 'Lead moved. Both keys stayed put.') + ' Send a fresh letter.';
    record({ id:crypto.randomUUID(), roomId:room.id, observerId:room.observerId, profileId:room.profileId,
      caseId:'spec002:dyers-fit', configurationRevision, attempt, stepId:'fit-' + change, tick:0, traceIndex:0,
      fields:{ ...rack }, result:message, stale:false, staleReason:null });
    return true;
  }
  function send() {
    if (!active()) return false;
    if (reading && reading.attempt === attempt && reading.stepId === 'count-links') attempt++;
    sample = dyeLetter(rack,attempt,configurationRevision);
    filed = false;
    const { fields, trace } = sample;
    const result = counts(fields);
    record({ id:crypto.randomUUID(), roomId:room.id, observerId:room.observerId,
      profileId:room.profileId, caseId:trace.caseId, configurationRevision, attempt, stepId:'count-links', tick:2, traceIndex:0,
      fields, result, stale:false, staleReason:null });
    message = sample.delivered ? inspect : 'The office link took a copy. Check the number at the plugged jack and try again.';
    return true;
  }
  function file(desk: string, office: string) {
    if (!active() || !sample || filed || !reading || reading.stepId !== 'count-links') return false;
    if (desk !== String(sample.fields.eastDesk) || office !== String(sample.fields.eastOffice)) {
      message = 'Read the east counters again. Count the copies on each link, including zero.';
      return false;
    }
    if (!sample.delivered) {
      message = 'Correct counts, wrong district. Use the west jack assigned 20, then send again.';
      return false;
    }
    const index = observations.indexOf(reading);
    // date() also projects an amended observation when filing after Continue.
    if (index < 0 && !retained.includes(reading)) return false;
    const completed = { ...reading, fields:{ ...reading.fields, filedDesk:sample.fields.eastDesk, filedOffice:sample.fields.eastOffice } };
    if (index >= 0) observations[index] = completed;
    reading = completed;
    filed = true;
    message = ready;
    return true;
  }
  function date(e: CityObservation): CityObservation {
    if (!fromRack(e) || e.stale || !reading) return e;
    if (e.id === reading.id) return reading;
    const reason = e.configurationRevision !== configurationRevision ? 'West rack changed' : 'Earlier dye trial';
    return { ...e, stale:true, staleReason:reason };
  }
  function hint(level: HintLevel) {
    if (!active()) return;
    const card = room.hints[level-1]!;
    if (![...retainedHints,...newHints].some(h => h.hintId === card.id && h.attempt === attempt))
      newHints.push({ hintId:card.id, level, roomId:room.id, objectiveId:room.objectiveId, attempt });
    return card.text;
  }
  function proof() {
    if (!filed || !reading || !sample?.delivered) return null;
    return { evidenceId:reading.id, attempt:reading.attempt, configurationRevision,
      lead:rack.lead, caseId:rack.lead === 'desk' ? 'spec002:allowed-20' : 'spec002:spare-access-20',
      ingressPortId:sample.fields.ingressPortId!, admitVid:sample.fields.admitVid };
  }
  return {
    kind:'dyers' as const, adjust, send, file, hint, date, proof,
    get view() { return { rack, configurationRevision, attempt, message, filed, sample }; },
    get history() { return [...retained,...observations.filter(fromRack)].map(date); },
    get hints(): readonly Hint[] { return [...retainedHints,...newHints]; },
    get newHints(): readonly Hint[] { return newHints; },
  };
}
export type DyersBench = ReturnType<typeof createDyersBench>;
