// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createSurvey } from './well-heard-stranger';
import room from '../../content/spec002/rooms/C08.json';
import { flights, isFlight, openFlight, queueLetter, type Finding, type Flight, type FlightPage, type FlightTrace } from '../domain/aviary';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

export const findings: Record<Finding,string> = {
  'station-unassociated': 'Swift absent from the register',
  'ordinary-data-not-admitted': 'Authorization pending',
  'wrong-wlan-mapping': 'Wrong WLAN mapping',
  'vid-excluded-at-switch': 'Tag excluded at Perch',
  'local-delivery': 'W1 reached the desk',
};
export const readings = ['beacons','register','policy'] as const;
export type Reading = typeof readings[number];
const context = (id: Flight) => room.id + '-' + id;
const faults: Flight[] = ['no-association','wrong-district'];

function explanation(page: FlightPage, trace: FlightTrace) {
  switch (trace.finding) {
    case 'station-unassociated': return 'The only entry belongs to the visitor. Excellent radio conditions cannot put our Swift on the list.';
    case 'ordinary-data-not-admitted': return 'The Swift is associated. Permission for ordinary data is pending, so W1 stays in the queue.';
    case 'wrong-wlan-mapping': return 'Perch admits VLAN 10. The desk belongs to VLAN 20. There is no route between them here.';
    case 'vid-excluded-at-switch': return 'The AP sent VLAN 20. Perch allows only 10 and 99, so W1 stops at the trunk.';
    case 'local-delivery': return 'The ' + page.radio + ' radio acknowledged reception. W1 at the desk confirms local delivery.';
  }
}

function report(page: FlightPage, trace: FlightTrace) {
  const { station, beacons, desk, skywell, native } = room.profile;
  return {
    suppliedRadio:skywell, station, ssid:beacons[0]!.ssid, bssid:page.bssid,
    association:page.association, authorization:page.authorization, policyVid:page.policyVid,
    airReceiver:trace.air?.addr1 ?? null, ack:trace.ack, wireSource:trace.uplink?.src ?? null,
    wireDestination:trace.uplink?.dst ?? null, tag:trace.uplink?.dot1qVid ?? null,
    allowed:page.allowed.join(','), native, admittedVid:trace.admittedVid, deskVid:desk.accessVid,
    egress:trace.egress[0] ?? null, receipt:trace.receipt,
  };
}

/** Each reel is a separate, immutable worked case. A filed slip can be
 * re-read, but never supplies a live Skywell observation or a story stamp. */
export function createAviary(run: CityRun, observations: CityObservation[], active: () => boolean,
  complete?: (questId:string) => void, currentAttempt?: () => number) {
  const radio = createSurvey(run, observations, place => place === room.id && active(), complete, currentAttempt);
  const retained = run.journal.assistance.filter(h => h.roomId === room.id && h.objectiveId === room.lessonId);
  const hints: CityJournal['assistance'][number][] = [];
  function filed(id: Flight) {
    const page = openFlight(id), trace = queueLetter(page);
    const fields = Object.entries(report(page,trace));
    return [...run.journal.evidence, ...observations].some(e =>
      e.roomId === room.id && e.caseId === context(id) && e.profileId === room.profileId && e.observerId === room.observerId
      && e.configurationRevision === 1 && e.tick === 8 && e.stepId === 'flight-report' && !e.stale && e.staleReason === null
      && e.result === trace.finding && fields.every(([key,value]) => e.fields[key] === value));
  }
  const records = () => flights.filter(filed).map(openFlight);
  const missing = () => faults.filter(id => !filed(id));
  let page = openFlight(missing()[0] ?? 'no-association');
  const seen = new Set<Reading>();
  let trace: FlightTrace | null = null;

  function choose(id: string) {
    if (!active() || !isFlight(id)) return false;
    page = openFlight(id);
    seen.clear();
    trace = null;
    return true;
  }
  function read(key: Reading) {
    if (!active() || !readings.includes(key)) return false;
    seen.add(key);
    return true;
  }
  function queue() {
    if (!active() || !readings.every(r => seen.has(r))) return null;
    trace = queueLetter(page);
    return trace;
  }
  function file(finding: string) {
    if (!active()) return null;
    const reject = (message:string) => ({ ok:false, message });
    if (!trace) return reject('Read all three sources and queue W1 on this flight first.');
    if (!Object.hasOwn(findings,finding)) return reject('Choose a finding for this flight.');
    if (finding !== trace.finding) {
      if (finding === 'local-delivery') return reject(trace.ack
        ? 'An ACK covers just the radio hop. Look for W1 at the desk.' : 'The desk has no letter. Check whether the Swift even sent W1.');
      if (!trace.air) return reject('W1 never left the Swift. Compare its band with both columns in the register.');
      if (trace.receipt) return reject('Read the desk receipt. Which letter actually arrived?');
      return reject('Compare the AP tag, the Perch allowed list and the desk VLAN. Where did W1 stop?');
    }
    if (!filed(page.id)) observations.push({
      id:crypto.randomUUID(), roomId:room.id, caseId:context(page.id), profileId:room.profileId, observerId:room.observerId,
      attempt:run.attempt, configurationRevision:1, tick:8, stepId:'flight-report',
      result:trace.finding, fields:report(page,trace), stale:false, staleReason:null,
    });
    return { ok:true, message:explanation(page,trace) };
  }
  function hint(level: HintLevel) {
    if (!active() || ![1,2,3].includes(level)) return;
    const hintId = context(page.id) + '-hint-' + level;
    if (![...retained,...hints].some(h => h.hintId === hintId && h.attempt === run.attempt)) {
      hints.push({ roomId:room.id, objectiveId:room.lessonId, level, hintId, attempt:run.attempt });
    }
    if (level === 1) return 'Match the Swift’s band to a register row. Follow W1 over the air, onto the wire and up to the desk.';
    if (level === 2) return room.flights[page.id].worked;
    const answer = queueLetter(page);
    return findings[answer.finding] + '. ' + explanation(page,answer);
  }
  return {
    kind:'aviary' as const, radio, choose, read, queue, file, filed, records, missing, hint,
    get page() { return page; }, get trace() { return trace; },
    readAlready: (key: Reading) => seen.has(key),
    get hints() { return [...retained,...hints]; },
    get newHints(): CityJournal['assistance'] { return [...hints,...radio.newHints]; },
  };
}
export type Aviary = ReturnType<typeof createAviary>;
