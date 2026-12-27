// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Private T076 text host for the actual navigation, account and save readers.
import { AccountService, browserAccountWindowPort } from '../../../../src/services/account';
import { GameApi, type Session } from '../../../../src/services/game-api';
import { own, policy } from '../../../../src/services/wilderness-rules';
import { agrees } from '../../../../src/state/city-outcomes';
import { cityExits } from '../../../../src/state/city-walk';
import { createWildernessAccess } from '../../../../src/state/wilderness/access';
import type { WildernessAccord, WildernessSnapshot } from '../../../../src/state/wilderness/campaign-types';
import { worldLocation } from '../../../../src/state/wilderness/run';
import type { TravelRequest } from '../../../../src/state/wilderness/transition';
import { bytes, earlierStep, first, grants, legacy, readCampaign, recordFieldwork, withAccord } from './resume-path';

const base = '/arcade/play/network-quest/api/v1';
const api = new GameApi({ origin:location.origin, apiBase:base });
const identity = new AccountService(api, browserAccountWindowPort(window));
const title = document.createElement('h1'), status = document.createElement('p');
const panel = document.createElement('section');
status.setAttribute('role','status');
title.tabIndex = -1;
document.querySelector('main')!.append(title, status, panel);
let image: WildernessSnapshot;
let revision = 0;
const access = createWildernessAccess(() => ({ snapshot:image, activity:worldLocation(image)!.safeState }), () => grants);
const point = 'spec007:EW-B1';
const account = () => {
  const session = api.session;
  if (!session || session.state !== 'authenticated') throw Error('Sign in again.');
  return session;
};

function button(text: string, action: () => Promise<void> | void) {
  const control = document.createElement('button');
  control.textContent = text;
  control.type = 'button';
  control.onclick = async event => {
    if (event.detail > 1 || !panel.contains(control) || panel.inert) return;
    panel.inert = true;
    try { await action(); }
    catch (error) { status.textContent = error instanceof Error ? error.message : 'Operation failed.'; }
    finally { panel.inert = false; }
  };
  panel.append(control);
  return control;
}
function text(value: string) {
  const p = document.createElement('p');
  p.textContent = value;
  panel.append(p);
}

async function decision(command?: { proof:WildernessSnapshot; key:string }) {
  const current = account();
  const response = await fetch(base + (command ? '/resume/choice' : '/resume/decisions'), {
    credentials:'same-origin', cache:'no-store', redirect:'error',
    headers:{ 'X-CSRF-Token':current.csrfToken, ...(command && {
      'Idempotency-Key':command.key, 'Content-Type':'application/json',
    }) },
    ...(command && { method:'POST', body:JSON.stringify({
      confirmed:true, revision, action:point, proof:command.proof,
    }) }),
  });
  if (!response.ok || account() !== current || !response.headers.get('Cache-Control')?.includes('no-store')) {
    throw Error('Check the decision again.');
  }
  return response.json();
}

function travel(request: TravelRequest) {
  const staged = access.travel.begin(request);
  if (!staged.ok) throw Error(staged.message);
  const arrived = staged.finish(staged.destination);
  if (!arrived.ok) throw Error(arrived.message);
  image = request.kind === 'walk' || request.kind === 'postern'
    ? recordFieldwork(arrived.snapshot) : arrived.snapshot;
  show();
}

// Only the one-signature suffix on the exact saved W09 segment can be
// installed by this host. A replay or missing reading requires another flow.
async function load() {
  const current = account();
  const result = await api.getSave();
  if (!result.ok || current !== account() || result.data.summary.revision !== current.saveSummary?.revision) {
    throw Error('Check your current save.');
  }
  const { snapshot, summary } = result.data;
  const fresh = readCampaign(snapshot, summary.saveSchemaVersion === 2);
  revision = summary.revision;
  if (fresh.adventureId !== summary.adventureId || worldLocation(fresh)?.roomId !== summary.roomId) throw Error('Save changed.');
  if (fresh.episodeId !== 'spec007') {
    image = fresh;
    show('Opened the two-realm save in memory.');
    return;
  }
  const overlay = await decision();
  const run = fresh.episodes.spec007.activeRun!;
  const segment = run.activeSegment;
  const next = overlay.active;
  const signed: WildernessAccord | null = next.choices[point];
  if (account() !== current || overlay.revision !== revision || overlay.adventureId !== fresh.adventureId
      || overlay.savedEpoch !== 0 || overlay.epoch !== (signed ? 1 : 0)
      || overlay.savedSegmentId !== segment.segmentId || next.segmentId !== segment.segmentId
      || next.runId !== run.runId || !agrees(next.origin, run.origin)
      || next.roomId !== run.roomId || next.safePositionId !== run.safePositionId || next.safeState !== run.safeState
      || overlay.missingObservationIds.length || Object.keys(overlay.staleObservations).length
      || !agrees(next.proofReferences, segment.proofs) || next.choices['spec007:EW-B2'] !== null
      || overlay.changes.length !== overlay.epoch || (signed && (overlay.changes[0]?.action !== point
        || !agrees(overlay.changes[0].signature, signed)))) throw Error('Cannot reconcile this decision.');
  image = signed ? withAccord(fresh, signed) : fresh;
  travel({ kind:'resume' });
}

async function save(mode: 'sample' | 'migrate' | 'generation' | 'earlier') {
  status.textContent = '';
  const old = mode === 'sample';
  const body = old ? legacy() : mode === 'earlier'
    ? { ...image, notebook:{ ...image.notebook, personalNotes:'Unauthorized change to earlier notes' } } : image;
  // These two failure controls change only the request. Neither replaces
  // the playing client's session, campaign or chosen revision.
  const writer = mode === 'generation' ? new GameApi({ origin:location.origin, apiBase:base, commercialLaunch:true }) : api;
  if (writer !== api && !(await writer.getSession()).ok) throw Error('Unavailable trial session.');
  const prepared = writer.prepareSaveWrite({ requestId:crypto.randomUUID().toUpperCase(), mode:'manual', confirmAdventureReplacement:false,
    precondition:old ? { header:'If-None-Match', value:'*' } : { header:'If-Match', value:'"save-' + revision + '"' },
    bodyBytes:bytes(body) });
  if (!prepared.ok) throw Error('Unavailable save input.');
  const sent = await writer.putSave(prepared.request);
  if (writer !== api) writer.dispose();
  if (!sent.ok || sent.data.committedRevision !== (old ? 1 : 2)) throw Error('Save was not confirmed.');
  const current = await api.getSession();
  if (!current.ok || account().saveSummary?.revision !== sent.data.committedRevision) throw Error('Refresh the account.');
  revision = sent.data.committedRevision;
  if (old) signedIn(current.data);
  else show('Saved before signing.');
}

async function sign(option: WildernessAccord['option']) {
  const run = image.episodes.spec007.activeRun!;
  const proofId = run.activeSegment.proofs['spec007:O09'];
  if (!proofId || access.play?.bindingId !== point || run.activeSegment.choices[point]) throw Error('Check the Observatory.');
  const key = crypto.randomUUID();
  const proposed = withAccord(image, { option, proofId, operationId:key, warningVersion:1 });
  const receipt = await decision({ key, proof:proposed });
  if (receipt.revision !== revision || receipt.action !== point || receipt.operationId !== key
      || receipt.adventureId !== image.adventureId || receipt.segmentId !== run.activeSegment.segmentId
      || receipt.runId !== run.runId || !agrees(receipt.signature, proposed.episodes.spec007.activeRun!.activeSegment.choices[point])) {
    throw Error('Check your decision.');
  }
  image = proposed;
  show('Accord recorded. The save is unchanged.');
}

function review(option: WildernessAccord['option']) {
  title.textContent = 'Sign the ' + option + ' Accord?';
  panel.replaceChildren();
  text(option === 'Link-State'
    ? 'Abraham will summarize toward Area 0. Eddie’s EIGRP stub assignment closes and the Citadel uses OSPFv3.'
    : 'Eddie’s kingdoms will become stubs and the hub will summarize. Abraham’s assignment closes and the Citadel uses EIGRP for IPv6.');
  text('Confirmation records the decision on your account immediately. To switch, return to the Observatory to redo O09 onward, or replay from W01.');
  const back = () => { show(); panel.querySelector<HTMLButtonElement>('[data-review="' + option + '"]')?.focus(); };
  const cancel = button('Back to preparation', back);
  button('Sign the ' + option + ' Accord', () => sign(option));
  panel.inert = false;
  cancel.focus();
  panel.onkeydown = event => {
    if (event.key === 'Escape' && !panel.inert) back();
    if (event.repeat) event.preventDefault();
  };
}

function show(message = '') {
  panel.replaceChildren();
  panel.onkeydown = null;
  const location = worldLocation(image)!;
  title.textContent = location.roomId;
  status.textContent = message;
  text(location.safePositionId + ' · ' + location.safeState + ' · revision ' + revision);
  text(image.notebook.personalNotes);
  text('Active party · ' + image.player.activeAllyIds.join(', '));
  const run = image.episodes.spec007.activeRun;
  if (run) {
    const signature = run.activeSegment.choices[point];
    text('Run ' + run.runId + ' · ' + run.origin.kind);
    text('Journal ' + run.activeSegment.segmentId + ' · ' + run.activeSegment.journal.evidence.length + ' readings');
    text(signature ? 'Signed ' + signature.option + ' Accord · ' + signature.operationId : 'Accord unsigned');
  }
  const room = location.roomId.slice(-3);
  function earlier(target: string) {
    button('Walk to ' + target, () => { image = earlierStep(image, target); show(); });
  }
  if (image.episodeId === 'spec001') earlier('C01');
  if (image.episodeId === 'spec002') {
    for (const exit of cityExits(image.episodes.spec002.activeRun)) if (!exit.needs) earlier(exit.destination.id.slice(-3));
    if (room === 'C01') earlier('R12');
    if (room === 'C12') button('Walk to W01', () => travel({ kind:'postern', first }));
  }
  if (image.episodeId === 'spec007' && run) {
    if (room === 'W01') button('Walk to C12', () => travel({ kind:'return' }));
    for (const roomId of own(policy.rooms, run.roomId)!.neighbors) {
      button('Walk to ' + roomId.slice(-3), () => travel({ kind:'walk', roomId }));
    }
    if (room === 'W09' && revision === 1 && access.canRequestSave) {
      button('Test wrong generation', () => save('generation'));
      button('Test altered notes', () => save('earlier'));
      button('Save migrated expedition', () => save('migrate'));
    }
    if (access.play?.bindingId === point && !run.activeSegment.choices[point] && revision === 2) {
      for (const option of ['Link-State','DUAL'] as const) {
        button('Review ' + option + ' Accord', () => review(option)).dataset['review'] = option;
      }
    }
  }
  title.focus();
}

function signedIn(session: Session) {
  if (session.state !== 'authenticated') return;
  title.textContent = 'Signed in · ' + session.provider;
  status.textContent = '';
  panel.replaceChildren();
  if (session.saveSummary) button('Continue', load);
  else button('Save two-realm sample', () => save('sample'));
}
identity.subscribe(event => {
  if (event.kind === 'session-observed') signedIn(event.session);
  if (event.kind === 'failed' || event.kind === 'unconfirmed') status.textContent = 'Sign-in unconfirmed.';
});
void api.getSession().then(result => {
  if (!result.ok) throw Error('Session unavailable.');
  if (result.data.state === 'authenticated') signedIn(result.data);
  else {
    title.textContent = 'Open a sample campaign';
    button('Sign in with GitHub', () => identity.beginSignIn('github'));
    button('Sign in with Google', () => identity.beginSignIn('google'));
  }
});
