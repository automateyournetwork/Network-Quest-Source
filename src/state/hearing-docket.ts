// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import item from '../../content/spec002/items/hearing-docket.json';
import exchange from '../../content/spec002/rooms/C03.json';
import quay from '../../content/spec002/rooms/C04.json';
import neighbors from '../../content/spec002/quay-neighbors.json';
import policy from '../services/campaign-policy.generated.json';
import { crewAccess } from './city-walk';
import { jobReceipt } from './crew-orders';
import type { CityIncident } from './city-incident';
import type { CityObservation } from './exchange-journal';
import type { TagLoom } from './tagbridge';
import type { CityJournal, CityRun, HintLevel } from './types';

type Crossing = Pick<NonNullable<ReturnType<TagLoom['proof']>>,'west'|'east'|'swatchId'|'receipts'> | null;
type Hint = CityJournal['assistance'][number];
const admission = policy.hearingDocket;
export const papers = ['ports','address','job'] as const;
export type Paper = typeof papers[number];
const fresh = (e: CityObservation) => !e.stale && e.staleReason === null;

function ports(value: unknown, ...names: string[]) {
  return Array.isArray(value) && value.length === names.length && names.every(name => value.includes('spec002:' + name));
}

/** Only the working bells furnish the ledger. A register plate has a different
 * case. The three sends must belong to one intact attempt, in that order. */
function bellSequence(evidence: CityObservation[]) {
  const bells = evidence.filter(e => e.roomId === exchange.id && e.profileId === exchange.profile &&
    e.caseId === exchange.case && e.observerId === exchange.bridgeId && e.configurationRevision === 1);
  const from = (e: CityObservation, port: string) => e.fields['ingressPortId'] === 'spec002:' + port;
  const empty = (value: unknown) => Array.isArray(value) && !value.length;
  const cold = bells.find(e => from(e,'p1') && empty(e.fields['before']) &&
    ports(e.fields['observedEgress'],'p2','p5') && ports(e.fields['prediction'],'p2','p5'));
  if (!cold) return;
  const reply = bells.find(e => e.attempt === cold.attempt && e.tick > cold.tick && from(e,'p2') &&
    ports(e.fields['observedEgress'],'p1'));
  if (!reply) return;
  const warm = bells.find(e => e.attempt === cold.attempt && e.tick > reply.tick && from(e,'p1') &&
    ports(e.fields['observedEgress'],'p2') && ports(e.fields['prediction'],'p2'));
  return warm && { cold, reply, warm };
}

function letter(e: CityObservation, to: 'peer' | 'gateway') {
  const station = neighbors.stations[to], f = e.fields;
  const card = Object.values(quay.letters).find(c => c.destinationIp === f['destinationIp'] && c.nextHop === station.address);
  return card && e.roomId === quay.id && e.profileId === neighbors.profileId && e.observerId === neighbors.bridgeId &&
    e.configurationRevision === quay.revision && e.stepId === 'ipv4-letter' &&
    (e.caseId === 'spec002:' + to + '-hit' || e.caseId === 'spec002:' + to + '-miss') &&
    f['receivedBy'] === to && f['destination'] === station.mac && f['nextHop'] === station.address &&
    f['letterIp'] === card.destinationIp && f['admitVid'] === neighbors.vid &&
    typeof f['suppliedFcsHex'] === 'string' && f['suppliedFcsHex'] === f['computedFcsHex'];
}

/** The existing run validator owns the wire traces and globally unique IDs.
 * A compact older reading without the necessary fields needs a fresh visit.
 * The commissioned letter cannot supply an ordinary Quay stamp. */
function source(run: CityRun, crossing: Crossing) {
  const crew = crewAccess(run);
  const dispatch = run.choices['IC-B1'];
  const earned = run.completedObjectiveIds.includes(item.objectiveId);
  // Post-hearing practice can supersede a lab reading. Once bound, the Hall
  // displays its cited originals, never the result of a later practice run.
  const record = earned && dispatch ? run.journal.evidence.find(e => e.roomId === item.roomId &&
    e.stepId === 'bind-docket' && e.profileId === item.profileId && e.fields['runId'] === run.runId &&
    e.fields['dispatchId'] === dispatch.operationId && e.fields['charter'] === dispatch.option) : undefined;
  const refs = (key: string, count: number) => {
    const values = record?.fields[key];
    return Array.isArray(values) && values.length === count && values.every(x => typeof x === 'string')
      ? values as string[] : [];
  };
  const ledger = refs('portLedger',8), addresses = refs('addressSheet',2);
  if (earned) {
    const [, , ,swatchId,west,east,...receipts] = ledger;
    crossing = swatchId && west && east ? {swatchId, west, east, receipts} : null;
  }
  const cited = new Set([...ledger,...addresses,record?.fields['commission']]);
  const evidence = run.journal.evidence.filter(e => (earned ? cited.has(e.id) : fresh(e)) && e.attempt <= run.attempt &&
    (e.fields['runId'] === undefined || e.fields['runId'] === run.runId));
  const bells = bellSequence(evidence);
  const byId = (id: string) => evidence.find(e => e.id === id);
  const swatch = crossing && byId(crossing.swatchId);
  const east = crossing && byId(crossing.receipts[1]!);
  // The loom recomputes the swatch, both stencils and wire copies on Continue.
  const span = crossing && swatch && east && crossing.receipts.length === 2 &&
    east.fields['filedVid'] === 20 && east.fields['seal'] === swatch.id &&
    [crossing.west,crossing.east,...crossing.receipts].every(byId)
    ? { crossing, swatch, east } : null;
  const filed = (to: 'peer'|'gateway') => evidence.slice().reverse().find(e =>
    !e.fields['jobId'] && !e.fields['dispatchId'] && e.fields['filed'] === to && letter(e,to));
  const peer = filed('peer'), gateway = filed('gateway');
  const order = jobReceipt(run);
  const job = order && evidence.includes(order) && (crew?.option === 'span-works'
    ? order.fields['installed'] === false
    : letter(order,'gateway') && order.fields['destinationIp'] === quay.letters.remote.destinationIp) ? order : null;
  const ids = {
    ports: bells && span ? [bells.cold.id,bells.reply.id,bells.warm.id,span.swatch.id,
      span.crossing.west,span.crossing.east,...span.crossing.receipts] : null,
    address:peer && gateway ? [peer.id,gateway.id] : null,
    job:job ? [job.id] : null,
  };
  const signed = dispatch && dispatch.evidenceIds.some(id => {
    const row = byId(id), rule = policy.dispatchReceipt;
    return row && row.roomId === rule.roomId && row.profileId === rule.profileId && row.caseId === rule.caseId &&
      row.observerId === rule.observerId && row.attempt === dispatch.attempt && row.stepId === rule.stepId &&
      row.tick === rule.tick && row.configurationRevision === rule.configurationRevision &&
      row.result === rule.result && Object.entries(rule.fields).every(([k,v]) => row.fields[k] === v);
  });
  const issued = run.issuedInventory.some(i => i.itemId === item.id);
  const closed = !!crew?.closed;
  const ready = !closed && !issued && !earned && !!signed && !!crew?.completed &&
    admission.prerequisites.every(id => run.completedObjectiveIds.includes(id)) &&
    papers.every(key => ids[key] !== null);
  return { crew, earned, closed, ready, bells, span, peer, gateway, job, ids };
}

export type DocketReading = ReturnType<typeof source>;

/** The press accepts sheet names only. It looks up all originals inside the
 * active room on each pull. A draft carries no reward and never enters a save. */
export function createHearingDocket(current: () => CityRun | null, crossing: TagLoom['proof'],
  issue: (entry: CityObservation) => void, assist: (hint: Hint) => void, incident: CityIncident) {
  function read() {
    const run = current();
    if (!run || run.roomId !== item.roomId) return null;
    return source(run,run.completedObjectiveIds.includes(item.objectiveId) ? null : crossing());
  }
  function begin() {
    const tray = new Map<Paper,string>();
    const view = read();
    let retired = false;
    function pin(key: Paper) {
      const reading = read();
      if (retired || !papers.includes(key) || !reading || reading.closed || reading.earned || !reading.ids[key]) return false;
      const refs = reading.ids[key].join('/');
      if (refs !== view?.ids[key]?.join('/') || tray.has(key)) return false;
      tray.set(key,refs);
      return true;
    }
    function bind() {
      const run = current(), reading = read();
      if (retired || !run || !reading?.ready || !papers.every(key => tray.get(key) === reading.ids[key]!.join('/'))) return false;
      const dispatch = run.choices['IC-B1']!;
      retired = true;
      issue({ id:crypto.randomUUID(), roomId:item.roomId, observerId:item.observerId, profileId:item.profileId,
        caseId:'spec002:docket-' + dispatch.option, attempt:run.attempt, configurationRevision:run.configurationRevision,
        stepId:'bind-docket', tick:0, result:'docket-accepted', stale:false, staleReason:null,
        fields:{ runId:run.runId, dispatchId:dispatch.operationId, charter:dispatch.option,
          portLedger:reading.ids.ports!, addressSheet:reading.ids.address!, commission:reading.job!.id } });
      return true;
    }
    return { pin, bind, has:(key:Paper) => tray.has(key), cancel() { retired = true; tray.clear(); } };
  }
  function hint(level: HintLevel) {
    const run = current();
    if (!run || run.roomId !== item.roomId || ![1,2,3].includes(level)) return;
    const card = item.hints[level-1]!;
    if (!run.journal.assistance.some(h => h.hintId === card.id && h.attempt === run.attempt)) {
      assist({ hintId:card.id, level, roomId:item.roomId, objectiveId:item.objectiveId, attempt:run.attempt });
    }
    return card.text;
  }
  return { kind:'docket' as const, read, begin, hint, incident };
}
export type HearingDocket = ReturnType<typeof createHearingDocket>;
