// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import hall from '../../content/spec002/rooms/C11.json' with { type: 'json' };
import paper from '../../content/spec002/items/hearing-docket.json' with { type: 'json' };
import { readCanopy } from './canopy-reading';
import type { AccessRepair } from './city-signature';
import { agrees, createCityOutcomes, fittedSpan } from './city-outcomes';
import { crewAccess } from './city-walk';
import { jobReceipt } from './crew-orders';
import type { CityObservation } from './exchange-journal';
import { hallStations } from './hall-briefing';
import { testHallGateway } from './hall-gateway';
import type { CityJournal, CityRun, HintLevel } from './types';

type Hint = CityJournal['assistance'][number];
type Setting = AccessRepair | null;
const observerId = 'spec002:messenger', caseId = 'spec002:gateway-check';
const setup = 'access-jack', trial = 'access-probe';
const hints = [
  'Read both dials. Which district receives the messenger’s untagged request? Which district holds the gateway?',
  'C5 hears VLAN 20. A request that reaches C5 alone says nothing about delivery on VLAN 10.',
  'Reassign C3 to VLAN 10 or move to spare C4. Send the gateway request. Check for the answer at your chosen jack and zero VLAN 10 copies at C5.',
];
const fresh = (e: CityObservation) => !e.stale && e.staleReason === null;
const legal = (value: unknown): value is Setting => value === null || value === 'port-reassignment' || value === 'spare-jack';
export function accessEntry(e: CityObservation) {
  return e.roomId === hall.id && e.profileId === hall.profileId && e.observerId === observerId &&
    e.caseId === caseId && (e.stepId === setup || e.stepId === trial);
}

function authority(run: CityRun) {
  const dispatch = run.choices['IC-B1'];
  if (!dispatch || !crewAccess(run)?.hallAction || run.safeState === 'safe-continue') return;
  const job = jobReceipt(run);
  const docket = job && run.journal.evidence.find(e => e.roomId === paper.roomId && e.profileId === paper.profileId &&
    e.observerId === paper.observerId && e.stepId === 'bind-docket' && e.result === 'docket-accepted' && fresh(e) &&
    e.caseId === 'spec002:docket-' + dispatch.option && e.attempt >= job.attempt && e.attempt <= run.attempt &&
    e.fields['runId'] === run.runId && e.fields['dispatchId'] === dispatch.operationId &&
    e.fields['charter'] === dispatch.option && e.fields['commission'] === job.id);
  if (!docket) return;
  return { runId:run.runId, dispatchId:dispatch.operationId, charter:dispatch.option, docketId:docket.id };
}

function contacts(repair: Setting) {
  const { messenger, spare } = hallStations(repair);
  return { repair, ingress:messenger.port, vid:messenger.vid, vacant:spare.port, vacantVid:spare.vid };
}

/** A jack setting is reversible. A receipt always belongs to the particular
 * setting, docket, dispatch, attempt and revision that produced it. */
export function readCityIncident(run: CityRun) {
  const identity = authority(run);
  if (!identity) return null;
  const { configurationRevision:revision, attempt } = run;
  const history = run.journal.evidence.filter(accessEntry);
  const live = history.filter(e => fresh(e) && e.configurationRevision === revision);
  const pinned = live.filter(e => e.stepId === setup);
  const setting = pinned[0];
  const value = setting?.fields['repair'];
  const recognized = setting && pinned.length === 1 && legal(value) && setting.result === 'jack-selected'
    && setting.attempt <= attempt
    && setting.tick === 0 && agrees(setting.fields,{...identity,...contacts(value)});
  const repair: Setting = recognized && legal(value) ? value : null;
  const jacks = hallStations(repair);
  const installationId = fittedSpan(run,identity);
  const link = { ...identity, settingId:recognized ? setting!.id : null, ...(installationId ? { installationId } : {}) };
  const tests = live.filter(e => e.stepId === trial && e.attempt === attempt);
  const entry = tests[0];
  const exercise = () => testHallGateway(readCanopy('span',installationId ? 0 : 2,attempt),repair,revision);
  const test = entry && tests.length === 1 && (!setting || recognized) ? exercise() : null;
  const status = repair ? 'access-verified' : 'wrong-district';
  const receipt = test && entry && entry.result === status && entry.tick === test.steps.length &&
    agrees(entry.fields,{...link,...test.fields}) ? entry : null;
  const checked = receipt ? test : null;
  const proof = receipt && repair && checked?.fields.gatewayReply && checked.fields.excluded
    ? { receiptId:receipt.id, repair, revision, attempt, ...link, fields:checked.fields } : null;
  return { revision, attempt, repair, jacks, receipt, checked, history, proof, identity, link, exercise, status };
}

export function createCityIncident(current: () => CityRun | null, record: (entry: CityObservation) => void,
  assist: (hint: Hint) => void) {
  function read() {
    const run = current();
    return run && readCityIncident(run);
  }
  function change(repair: Setting) {
    const view = read();
    if (!view || !legal(repair) || repair === view.repair || !Number.isSafeInteger(view.revision+1)) return false;
    setJack(view,repair);
    return true;
  }
  function setJack(view: IncidentView, repair: Setting) {
    record({id:crypto.randomUUID(), roomId:hall.id, observerId, profileId:hall.profileId, caseId,
      stepId:setup, attempt:view.attempt, configurationRevision:view.revision+1, tick:0,
      result:'jack-selected', fields:{...view.identity,...contacts(repair)}, stale:false, staleReason:null});
  }
  function send() {
    const view = read();
    if (!view || view.receipt) return false;
    const test = view.exercise();
    record({id:crypto.randomUUID(), roomId:hall.id, observerId, profileId:hall.profileId, caseId,
      stepId:trial, attempt:view.attempt, configurationRevision:view.revision, tick:test.steps.length,
      result:view.status, fields:{...view.link,...test.fields}, stale:false, staleReason:null});
    return true;
  }
  function hint(level: HintLevel) {
    const run = current();
    if (!run || !authority(run) || ![1,2,3].includes(level)) return;
    const hintId = 'spec002:C11-jack-hint-' + level;
    if (!run.journal.assistance.some(h => h.hintId === hintId && h.attempt === run.attempt)) {
      assist({hintId, level, roomId:hall.id, objectiveId:'spec002:O07', attempt:run.attempt});
    }
    return hints[level-1];
  }
  const span = createCityOutcomes(current,readCityIncident,record,view => setJack(view,view.repair));
  return { read, change, send, hint, span, proof:() => read()?.proof ?? null };
}
export type CityIncident = ReturnType<typeof createCityIncident>;
export type IncidentView = NonNullable<ReturnType<typeof readCityIncident>>;
export type IncidentIdentity = NonNullable<ReturnType<typeof authority>>;
