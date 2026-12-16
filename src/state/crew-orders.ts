// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import neighbors from '../../content/spec002/quay-neighbors.json' with { type: 'json' };
import quay from '../../content/spec002/rooms/C04.json' with { type: 'json' };
import court from '../../content/spec002/rooms/C07.json' with { type: 'json' };
import canopy from '../../content/spec002/rooms/C09.json' with { type: 'json' };
import world from '../../content/spec002/world.json' with { type: 'json' };
import { escortLetter } from '../domain/escorted-letter';
import { parseMacAddress } from '../domain/mac-address';
import { readCanopy, shortId } from './canopy-reading';
import { createCanopyTest } from './canopy-test';
import { crewAccess } from './city-walk';
import { quayReading } from './quay';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

const span = world.charters['span-works'], courier = world.charters['courier-escort'];
type Hint = CityJournal['assistance'][number];
type Trip = ReturnType<typeof escortLetter>;
type Phase = 'ready' | 'asked' | 'answered' | 'cedar' | 'birch' | 'gateway';

/** Permanent credit belongs to one signature on this run. Store its operation
 * with the observation, separate from an ordinary ARP receipt or Court hearing. */
export function jobReceipt(run: CityRun) {
  const dispatch = run.choices['IC-B1'], crew = crewAccess(run);
  if (!dispatch || !crew?.completed) return;
  return run.journal.evidence.find(e => e.roomId === crew.charter.roomId && e.attempt >= dispatch.attempt &&
    e.fields['dispatchId'] === dispatch.operationId && e.fields['jobId'] === crew.charter.questId &&
    e.fields['runId'] === run.runId && !e.stale && !e.staleReason && (crew.option === 'span-works'
      ? e.profileId === court.commission.profile && e.caseId === court.commission.caseId && e.stepId === 'seal-order'
        && e.result === 'replacement-ordered' && e.fields['alder'] === 'A2' && e.fields['cedar'] === 'C1'
      : e.profileId === neighbors.profileId && e.caseId === 'spec002:gateway-miss' && e.stepId === 'ipv4-letter'
        && e.fields['receivedBy'] === 'gateway' && e.fields['gateway'] === neighbors.stations.gateway.mac
        && e.fields['receivedAt'] === 'spec002:A3'));
}

export function createCrewOrders(current: () => CityRun | null,
  file: (reading: CityObservation, questId?: string) => void, assist: (hint: Hint) => void,
  reserveCourier: (current: number) => number) {
  const test = createCanopyTest(current, file);
  let trip: Trip | null = null;
  let phase: Phase = 'ready';
  function authorized(job: typeof span) {
    const run = current();
    const crew = run && crewAccess(run);
    return crew?.job && crew.charter.questId === job.questId ? run : null;
  }
  function issue(run: CityRun, reading: CityObservation) {
    const { questId } = crewAccess(run)!.charter;
    const { operationId } = run.choices['IC-B1']!;
    file({ ...reading, fields:{ ...reading.fields, jobId:questId, dispatchId:operationId, runId:run.runId } }, questId);
  }
  function match(alder: string, cedar: string) {
    const run = authorized(span);
    if (!run) return 'No open replacement order here.';
    const loss = readCanopy('span',2,run.attempt);
    const sockets = loss.leaves.filter(l => !l.up);
    if (sockets.length !== 2 || !sockets.some(l => l.id === alder && l.name === 'Alder' && l.peerId === cedar)) {
      return 'Leave the working line intact. Match the two ends without carrier.';
    }
    issue(run, { id:crypto.randomUUID(), roomId:court.id, observerId:'spec002:Root-Bailiff', profileId:court.commission.profile,
      caseId:court.commission.caseId, attempt:run.attempt, configurationRevision:loss.revision, tick:loss.step,
      stepId:'seal-order', result:'replacement-ordered', stale:false, staleReason:null,
      fields:{ alder, cedar, vlan:loss.vid, installed:false } });
    return '';
  }
  function escort(action: 'ask'|'listen'|'address'|'step'|'file', answer = '') {
    const run = authorized(courier);
    if (!run) return 'No open courier assignment here.';
    if (action === 'ask' && phase === 'ready') {
      trip = escortLetter(reserveCourier(run.attempt));
      phase = 'asked';
    } else if (action === 'listen' && trip && phase === 'asked') {
      phase = 'answered';
    } else if (action === 'address' && trip && phase === 'answered') {
      if (parseMacAddress(answer.trim(),'destination').canonical !== trip.envelope.ethernet.dst) {
        return 'Match the MAC in the reply from the supplied gateway. Keep the far IPv4 address inside.';
      }
      phase = 'cedar';
    } else if (action === 'step' && trip && (phase === 'cedar' || phase === 'birch')) {
      phase = phase === 'cedar' ? 'birch' : 'gateway';
    } else if (action === 'file' && phase === 'gateway' && trip) {
      if (answer !== trip.press.receipt?.observer) return 'Name the local interface that took this letter. There is no far receipt.';
      const slip = quayReading(trip.press,2,trip.press.cacheAfter);
      const delivery = trip.trips[2]!;
      issue(run, { ...slip, fields:{ ...slip.fields, gateway:trip.reply.senderHardware, receivedAt:delivery.receivedAt,
        relayRevision:trip.revision, via:delivery.steps.map(s => shortId(s.ingressPortId!) + ' → ' + shortId(s.egress[0]!.portId)) } });
      trip = null;
      phase = 'ready';
    } else return 'Read the next step of the active letter first.';
    return '';
  }
  function hint(level: HintLevel) {
    const run = current();
    if (!run || ![1,2,3].includes(level)) return;
    const isTest = run.roomId === canopy.id && !run.choices['IC-B1'];
    const sheet = isTest ? canopy : authorized(span) ? court.commission : authorized(courier) ? quay.commission : null;
    if (!sheet) return;
    const hintId = run.roomId + '-crew-hint-' + level;
    if (!run.journal.assistance.some(h => h.hintId === hintId && h.attempt === run.attempt)) {
      assist({ hintId, level, roomId:run.roomId, objectiveId:isTest ? canopy.objectiveId : 'spec002:O06', attempt:run.attempt });
    }
    return sheet.hints[level-1];
  }
  return { test, match, escort, hint, current,
    get trip() { return trip; }, get phase() { return phase; } };
}
export type CrewOrders = ReturnType<typeof createCrewOrders>;
