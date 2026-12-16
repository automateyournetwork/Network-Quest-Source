// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C10.json';
import { crossings, ferryWatch, isCrossing, shortName, type Crossing, type FerryWatch } from '../domain/ferry-watch';
import { createGangway } from './optical-gangway';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

const caseId = (id: Crossing) => room.id + '-' + id;
const comparison = ['dock-initiates','lose-second'] as const;

function reading({ config, members, bundle, frames, receipts }: FerryWatch) {
  return {
    dockMode:config.dockMode, quayMode:config.quayMode, configuredMinimum:config.configuredMinimum,
    m1:members[0]!.reason, m2:members[1]!.reason, carriers:members.map(m => m.carrier),
    peers:members.map(m => shortName(m.peerPortId)), speedMbps:members.map(m => m.speedMbps),
    duplex:members.map(m => m.duplex), accessVid:members.map(m => Number(shortName(m.dockAccessVlanId!).slice(3))),
    eligible:bundle.eligible.map(shortName), minimum:bundle.minimum, operational:bundle.operational,
    dataMembers:bundle.dataMembers.map(shortName), nominalMbps:bundle.nominalMbps, stpPorts:bundle.stpPorts.map(shortName),
    deskLinkUp:config.deskLinkUp, marks:frames.map(f => f.mark), sources:frames.map(f => f.source), destination:config.deskMac,
    egress:frames.map(f => f.dockEgress && shortName(f.dockEgress.linkId)),
    ingress:frames.map(f => f.peerIngress && shortName(f.peerIngress.portId)),
    desk:frames.map(f => f.deskReceipt && shortName(f.deskReceipt.portId) + '/' + f.deskReceipt.mark), receipts,
  };
}

function same(observed: unknown, expected: unknown) {
  if (!Array.isArray(expected)) return observed === expected;
  return Array.isArray(observed) && observed.length === expected.length && expected.every((v,i) => observed[i] === v);
}

function explanation(w: FerryWatch) {
  const { bundle, receipts } = w;
  const status = bundle.nominalMbps + ' Mb/s · ' + receipts + ' desk receipts. ';
  if (!bundle.operational) return status + (bundle.eligible.length
    ? 'One link qualifies, but the minimum is two. No marked frame left Dock.'
    : 'Both ends waited for a caller. Carrier alone cannot start the bundle.');
  if (!receipts) return status + 'All three marks reached Quay. The separate desk cable is down.';
  if (bundle.dataMembers.length === 1) return status + shortName(bundle.dataMembers[0]!) + ' carried every mark. Po7 stayed up at reduced capacity.';
  return status + 'F1 and F3 share a sender. The ferry used the same member for both.';
}

/** Independent demonstrations. Only a complete, accurately interpreted slip
 * is retained. These copper observations can never satisfy an optical ticket. */
export function createFerry(run: CityRun, observations: CityObservation[], active: () => boolean, complete?: (questId: string) => void,
  currentAttempt?: () => number) {
  const optical = createGangway(run,observations,where => where === room.id && active(),complete,currentAttempt);
  const retained = run.journal.assistance.filter(h => h.roomId === room.id && h.objectiveId === room.lessonId);
  const requests: CityJournal['assistance'][number][] = [];
  const filed = new Set<Crossing>();
  const earlier = run.journal.evidence.filter(e => e.roomId === room.id && e.profileId === room.profileId &&
    e.observerId === room.observerId && e.stepId === 'crossing-report' && e.tick === 12 &&
    e.configurationRevision === 1 && e.attempt <= run.attempt && !e.stale && e.staleReason === null);
  if (earlier.length) {
    for (const id of crossings) {
      const w = ferryWatch(id);
      if (earlier.some(e => e.caseId === caseId(id) && e.result === w.outcome &&
        Object.entries(reading(w)).every(([key,value]) => same(e.fields[key],value)))) filed.add(id);
    }
  }
  const remaining = () => comparison.filter(id => !filed.has(id));
  let crossing: Crossing = remaining()[0] ?? comparison[0];
  let current: FerryWatch | undefined;
  let stage = 0;
  const watch = () => current ??= ferryWatch(crossing);
  function choose(id: string) {
    if (!active() || !isCrossing(id)) return false;
    crossing = id;
    stage = 0;
    current = undefined;
    return true;
  }
  function inspect(step: 1|2|3) {
    if (!active() || ![1,2,3].includes(step) || step > stage+1) return false;
    watch();
    stage = Math.max(stage,step);
    return true;
  }
  function file(rate: string, count: string) {
    if (!active()) return null;
    const reject = (message: string) => ({ ok:false, message });
    if (stage < 3) return reject('Check both members, read Po7 and send all three marks first.');
    if (!rate || !count) return reject('Set the rate and the desk count on this crossing.');
    const w = watch();
    if (rate !== String(w.bundle.nominalMbps)) {
      return reject(w.bundle.operational ? 'Count only the links carrying data. Each contributes 100 Mb/s.'
        : 'Check the minimum. An eligible link can still be idle when Po7 is down.');
    }
    if (count !== String(w.receipts)) return reject('Count matching marks in the Desk column. A frame at Quay still has one cable to cross.');
    if (!filed.has(crossing)) {
      observations.push({
        id:crypto.randomUUID(), roomId:room.id, observerId:room.observerId, profileId:room.profileId, caseId:caseId(crossing),
        attempt:run.attempt, configurationRevision:1, stepId:'crossing-report', tick:12,
        fields:reading(w), result:w.outcome, stale:false, staleReason:null,
      });
      filed.add(crossing);
    }
    return { ok:true, message:explanation(w) };
  }
  function hint(level: HintLevel) {
    if (!active() || ![1,2,3].includes(level)) return;
    const hintId = caseId(crossing) + '-hint-' + level;
    if (![...retained,...requests].some(h => h.hintId === hintId && h.attempt === run.attempt)) {
      requests.push({ roomId:room.id, objectiveId:room.lessonId, level, hintId, attempt:run.attempt });
    }
    if (level === 1) return 'Compare eligible links with the minimum. Add the rates of carrying links. Count only stamps at the desk.';
    if (level === 2) return room.crossings[crossing].worked;
    return explanation(watch());
  }
  return {
    kind:'ferry' as const, optical, choose, inspect, file, hint, remaining,
    get crossing() { return crossing; },
    get stage() { return stage; },
    get reading() { return stage ? watch() : undefined; },
    isFiled:(id: Crossing) => filed.has(id),
    records:() => crossings.filter(id => filed.has(id)).map(ferryWatch),
    get hints() { return [...retained,...requests]; },
    get newHints(): CityJournal['assistance'] { return [...requests,...optical.newHints]; },
  };
}
export type Ferry = ReturnType<typeof createFerry>;
