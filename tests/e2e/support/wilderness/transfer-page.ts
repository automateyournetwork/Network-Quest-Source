// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T077 disposable host. This register exercises only occupied-slot transfers.
import { AccountService, browserAccountWindowPort } from '../../../../src/services/account.ts';
import { GameApi, type Session } from '../../../../src/services/game-api.ts';
import { agrees } from '../../../../src/state/city-outcomes.ts';
import { createWildernessImageReader } from '../../../../src/state/migrations/wilderness-campaign.ts';
import { createWildernessAccess } from '../../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../../src/state/wilderness/campaign-types.ts';
import type { TravelSource } from '../../../../src/state/wilderness/transition.ts';
import { createWildernessSlot, type WildernessAccount } from '../../../../src/ui/wilderness/slot.ts';
import guest from '../../../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json?raw';

const base = '/arcade/play/network-quest/api/v1';
const api = new GameApi({ origin:location.origin, apiBase:base, commercialLaunch:true });
const auth = new AccountService(api, browserAccountWindowPort(window));
const reader = createWildernessImageReader();
const encode = new TextEncoder();
const initial = reader.readNative(encode.encode(guest));
if (initial.status !== 'ready') throw new Error('Unreadable guest');
const main = document.querySelector('main')!;
const status = document.createElement('p'), heading = document.createElement('h1');
const journal = document.createElement('p'), inventory = document.createElement('ul');
const register = document.createElement('div');
inventory.setAttribute('aria-label','Inventory');
journal.setAttribute('aria-label','Field notes');
status.setAttribute('role','status');
main.append(heading, status, journal, inventory, register);

function stage(snapshot: WildernessSnapshot) {
  const run = snapshot.episodes.spec007.activeRun;
  if (snapshot.episodeId !== 'spec007' || !run) throw new Error('Expected an active Wilderness run');
  const items = snapshot.episodes.spec007.collection.itemIds.map(id => {
    const row = document.createElement('li');
    row.textContent = id.slice('spec007:item-'.length).replaceAll('-', ' ');
    return row;
  });
  return () => {
    source = { snapshot, activity:run.safeState };
    heading.textContent = 'Current expedition · ' + run.roomId.slice(8);
    journal.textContent = run.activeSegment.journal.personalNotes || 'No field notes';
    inventory.replaceChildren(...items);
  };
}

let source: TravelSource;
let account: WildernessAccount = { kind:'guest' };
const rights = () => ({ episode1:true, episode2:true, episode3:true });
const access = createWildernessAccess(() => source, rights);
stage(initial.snapshot)();

// Only a fully reconciled, verified slot is eligible in this journey.
// An overlay with newer operations needs separate reconciliation first.
async function readSlot(session: Session) {
  if (session.state !== 'authenticated' || api.session !== session) return null;
  const result = await api.getSave();
  if (!result.ok || result.cityReconciliationRequired || !result.snapshotJson) return null;
  const read = reader.readNative(encode.encode(result.snapshotJson));
  if (read.status !== 'ready') return null;
  const { snapshot } = read;
  const { revision, savedAt, adventureId, roomId } = result.data.summary;
  const run = snapshot.episodes.spec007.activeRun;
  if (!run || run.roomId !== roomId || snapshot.adventureId !== adventureId) return null;
  const response = await fetch(base + '/wilderness/decisions', { cache:'no-store', redirect:'error',
    credentials:'same-origin', headers:{ 'X-CSRF-Token':session.csrfToken } });
  if (!response.ok) return null;
  const overlay = await response.json();
  if (api.session !== session || !api.isCurrent(result.generation) || revision !== overlay.revision
    || adventureId !== overlay.adventureId || overlay.epoch !== overlay.savedEpoch || overlay.changes.length
    || overlay.missingObservationIds.length || Object.keys(overlay.staleObservations).length
    || overlay.active.runId !== run.runId || overlay.active.segmentId !== run.activeSegment.segmentId
    || !agrees(overlay.active.choices, run.activeSegment.choices)
    || !agrees(overlay.active.proofReferences, run.activeSegment.proofs)) return null;
  return { revision, savedAt, snapshot };
}

const slot = createWildernessSlot(document, {
  current:() => source, account:() => account, rights, access,
  signIn:provider => void auth.beginSignIn(provider),
  installGuest:snapshot => stage(snapshot)(),
  close:() => { register.hidden = true; reopen.hidden = false; reopen.focus(); },
  async submit(request, signal) {
    const session = api.session;
    if (session?.state !== 'authenticated' || account.kind !== 'signed' || (account.backed && request.action !== 'load')
      || account.generation !== request.generation || api.capture() !== request.generation
      || signal.aborted || !access.canRequestSave) return 'failed';
    let expected = request.revision;
    if (request.action === 'replace') {
      const prepared = api.prepareSaveWrite({
        requestId:request.operationId, mode:'manual', confirmAdventureReplacement:true,
        precondition:{ header:'If-Match', value:'"save-' + request.revision + '"' },
        bodyBytes:encode.encode(JSON.stringify(request.candidate)),
      });
      if (!prepared.ok) return 'failed';
      const ack = await api.putSave(prepared.request);
      if (!ack.ok) {
        if (ack.status === 412) return 'conflict';
        return ack.kind === 'http' && ack.status !== 503 ? 'failed' : 'unconfirmed';
      }
      expected++;
      if (ack.data.committedRevision !== expected || ack.data.currentSummary.revision !== expected
        || ack.data.currentSummary.adventureId !== request.candidate.adventureId) return 'conflict';
    } else if (request.action !== 'load') return 'failed';
    const saved = await readSlot(session);
    if (!saved || saved.revision !== expected || !agrees(saved.snapshot, request.candidate)) return 'conflict';
    const install = stage(saved.snapshot);
    return { apply:() => {
      if (signal.aborted || account.kind !== 'signed' || api.session !== session || api.capture() !== request.generation) return false;
      install();
      account = { ...account, slot:saved, backed:true };
      return true;
    } };
  },
});
const reopen = document.createElement('button');
reopen.textContent = 'Review account save';
reopen.hidden = true;
reopen.onclick = () => void start();
main.insertBefore(reopen, register);
register.append(slot.element);

async function review(session: Session) {
  const generation = api.capture();
  if (session.state === 'authenticated') {
    const saved = await readSlot(session);
    if (!api.isCurrent(generation) || session !== api.session) return;
    if (!saved || session.saveSummary?.revision !== saved.revision || session.saveSummary.adventureId !== saved.snapshot.adventureId) {
      status.textContent = 'Unable to review the current slot.';
      return;
    }
    const backed = account.kind === 'signed' && account.backed && account.generation === generation;
    account = { kind:'signed', generation, provider:session.provider, displayName:session.displayName, backed, slot:saved };
    status.textContent = 'Signed in. Review your account save.';
  } else {
    account = { kind:'guest' };
    status.textContent = 'Guest in this tab.';
  }
  register.hidden = false;
  reopen.hidden = true;
  slot.refresh();
}

async function start() {
  const result = await api.getSession();
  if (!result.ok) {
    status.textContent = 'Session unavailable. ' + result.kind + ' ' + (result.status ?? 0);
    return;
  }
  await review(result.data);
}
auth.subscribe(result => {
  if (result.kind === 'session-observed') void review(result.session);
  else if (result.kind === 'failed' || result.kind === 'unconfirmed') status.textContent = 'Sign-in unconfirmed.';
});
void start();
