// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// G2 local host. Use the shipped identity and settings controllers with the
// admitted expedition, real guest editor and register. No gameplay/login hooks.
import { createIntroductionRuntime } from '../../../../src/app/adventure.ts';
import { AccountService, browserAccountWindowPort } from '../../../../src/services/account.ts';
import { GameApi, type Session } from '../../../../src/services/game-api.ts';
import { createWildernessImageReader } from '../../../../src/state/migrations/wilderness-campaign.ts';
import { createReducerState } from '../../../../src/state/reducer.ts';
import type { AuthProvider, CsrfToken, ServerTimestamp } from '../../../../src/state/types.ts';
import { createWildernessAccess } from '../../../../src/state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../../../src/state/wilderness/campaign-types.ts';
import { readFieldBook } from '../../../../src/state/wilderness/notebook.ts';
import { admitWildernessCampaign } from '../../../../src/state/wilderness/postern.ts';
import type { TravelSource } from '../../../../src/state/wilderness/transition.ts';
import { createAccountSettingsController, createAccountSettingsPanel } from '../../../../src/ui/account-settings.ts';
import { fieldNotebook } from '../../../../src/ui/wilderness/notebook.ts';
import { createWildernessSlot, type WildernessAccount } from '../../../../src/ui/wilderness/slot.ts';
import guest from '../../../../specs/007-network-endless-wilderness/contracts/examples/campaign-replayed.json?raw';

const root = document.querySelector('main')!;
const api = new GameApi({ origin:location.origin, apiBase:'/arcade/play/network-quest/api/v1' });
const login = new AccountService(api, browserAccountWindowPort(window));
const reader = createWildernessImageReader();
const encode = new TextEncoder();
const shelf = document.createElement('div'), status = document.createElement('p');
const identity = document.createElement('p'), book = document.createElement('section'), register = document.createElement('section');
status.setAttribute('role','status');
const heading = document.createElement('h1');
const settings = button('Settings', () => void controller.act('open'));
const reopen = button('Review account save', () => {
  if (!source.snapshot || controller.busy) return;
  renderRegister();
  register.querySelector('button')?.focus();
});
reopen.hidden = true;
shelf.append(heading, identity, settings, status, book, reopen, register);
root.append(shelf);
const panel = createAccountSettingsPanel(root, action => void controller.act(action));
let state = createReducerState(createIntroductionRuntime());
let source: TravelSource = { snapshot:null, activity:null, runtime:state.runtime };
let account: WildernessAccount = { kind:'guest' };
let slot: ReturnType<typeof createWildernessSlot> | null = null;
let scope = {};
const rights = () => ({ episode1:true, episode2:true, episode3:true });
const access = createWildernessAccess(() => source, rights);

function button(label: string, act: () => void) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.onclick = act;
  return element;
}

function clearEditor() {
  for (const editor of book.querySelectorAll('textarea')) {
    editor.value = '';
    editor.oninput = null;
  }
  book.replaceChildren();
}

function install(image: WildernessSnapshot) {
  const run = image.episodes.spec007.activeRun;
  if (!run || image.episodeId !== 'spec007' || run.roomId !== 'spec007:W01') return false;
  clearEditor();
  source = { snapshot:image, activity:run.safeState };
  scope = {};
  const inventory = document.createElement('ul');
  inventory.setAttribute('aria-label','Inventory');
  for (const id of image.episodes.spec007.collection.itemIds) {
    const item = document.createElement('li');
    item.textContent = id.slice('spec007:item-'.length).replaceAll('-', ' ');
    inventory.append(item);
  }
  heading.textContent = 'W01 · The Outer Postern';
  const journal = {
    get text() { return source.snapshot?.episodes.spec007.activeRun?.activeSegment.journal.personalNotes ?? ''; },
    set text(value: string) {
      if (!source.snapshot) return;
      const edited = JSON.parse(JSON.stringify(source.snapshot));
      edited.episodes.spec007.activeRun.activeSegment.journal.personalNotes = value;
      const accepted = admitWildernessCampaign(edited);
      if (accepted) {
        source = { ...source, snapshot:accepted };
        scope = {};
        slot?.refresh();
      }
    },
  };
  book.append(fieldNotebook(document, readFieldBook(['W01'], []), 'W01', { caption:'', journal }), inventory);
  return true;
}

function title() {
  scope = {};
  slot?.dispose();
  slot = null;
  register.replaceChildren();
  register.hidden = false;
  reopen.hidden = true;
  clearEditor();
  state = createReducerState(createIntroductionRuntime());
  source = { snapshot:null, activity:null, runtime:state.runtime };
  account = { kind:'guest' };
  status.textContent = '';
  identity.textContent = 'Guest';
  settings.hidden = true;
  heading.textContent = 'Network Quest';
  register.append(button('Sign in with Google', () => signIn('google')), button('Sign in with GitHub', () => signIn('github')));
}

const controller = createAccountSettingsController({
  api, account:new AccountService(api, browserAccountWindowPort(window)), getState:() => state,
  changed() {
    const view = controller.project();
    shelf.inert = view.open;
    panel.render(view);
    if (!view.open && !source.snapshot) {
      heading.tabIndex = -1;
      heading.focus();
    }
  },
  lifecycle:{
    capture:() => scope,
    isCurrent:view => view === scope,
    stopCompetingWork(view) {
      if (view !== scope) return null;
      login.invalidateView();
      slot?.dispose();
      slot = null;
      register.replaceChildren();
      return scope = {};
    },
    adoptDeletionSession:() => null,
    clearToTitle(view, generation) {
      if (view !== scope || !api.isCurrent(generation)) return false;
      title();
      return true;
    },
  },
});

function signIn(provider: AuthProvider) {
  if (!controller.busy) void login.beginSignIn(provider);
}

// A slot summary by itself never installs gameplay. Read exact wire bytes again
// on the explicit load and compare against the reviewed snapshot and generation.
async function readSlot(session: Session) {
  const result = await api.getSave();
  if (!result.ok || session !== api.session || session.state !== 'authenticated'
      || !api.isCurrent(result.generation) || !result.snapshotJson) return null;
  const { revision, savedAt, adventureId } = result.data.summary;
  const read = reader.readNative(encode.encode(result.snapshotJson));
  if (read.status !== 'ready' || read.snapshot.adventureId !== adventureId
      || session.saveSummary?.revision !== revision || session.saveSummary.adventureId !== adventureId) return null;
  return { revision, savedAt, snapshot:read.snapshot };
}

function renderRegister() {
  slot?.dispose();
  register.replaceChildren();
  slot = createWildernessSlot(document, {
    current:() => source, account:() => account, rights, access, signIn,
    installGuest:image => install(image) ? undefined : false,
    close:() => { register.hidden = true; reopen.hidden = false; reopen.focus(); },
    async submit(request, signal) {
      const session = api.session;
      if (!session || request.action !== 'load') return 'failed';
      const saved = await readSlot(session);
      if (!saved || request.revision !== saved.revision || JSON.stringify(saved.snapshot) !== JSON.stringify(request.candidate)) return 'conflict';
      return { apply:() => {
        if (signal.aborted || session !== api.session || account.kind !== 'signed' || account.generation !== request.generation
          || api.capture() !== request.generation || !install(saved.snapshot)) return false;
        account = { ...account, backed:true };
        return true;
      } };
    },
  });
  register.hidden = false;
  reopen.hidden = true;
  register.append(slot.element);
}

async function adopt(session: Session) {
  if (session !== api.session || controller.busy) return;
  const generation = api.capture();
  if (session.state === 'guest') {
    if (!source.snapshot) title();
    else renderRegister();
    identity.textContent = 'Guest';
    status.textContent = 'Guest adventure remains in this tab.';
    return;
  }
  const saved = session.saveSummary ? await readSlot(session) : null;
  if (session !== api.session || !api.isCurrent(generation)) return;
  if (session.saveSummary && !saved) { status.textContent = 'Unable to verify this save.'; return; }
  scope = {};
  state = createReducerState({ ...state.runtime, auth:{
    status:'authenticated', provider:session.provider, displayName:session.displayName,
    clientGeneration:generation, csrfToken:session.csrfToken as CsrfToken, expiresAt:session.expiresAt as ServerTimestamp,
  } });
  account = { kind:'signed', generation, provider:session.provider, displayName:session.displayName, backed:false, slot:saved };
  identity.textContent = 'Signed in as ' + session.displayName;
  settings.hidden = false;
  status.textContent = 'Sign-in complete. Your save is unchanged.';
  if (source.snapshot) renderRegister();
  else if (saved) register.replaceChildren(button('Continue', async () => {
    const fresh = await readSlot(session);
    if (fresh && session === api.session && api.isCurrent(generation) && account.kind === 'signed'
      && fresh.revision === saved.revision && install(fresh.snapshot)) {
      account = { ...account, backed:true };
      renderRegister();
    }
  }));
}

login.subscribe(result => {
  if (result.kind === 'session-observed') void adopt(result.session);
  else if (result.kind === 'failed' || result.kind === 'unconfirmed') {
    status.replaceChildren('Sign-in unconfirmed. ', button('Check Session', () => void login.checkSession()),
      button('Cancel', () => login.cancel()));
  } else if (result.kind === 'awaiting-provider') {
    status.replaceChildren('Check the provider window. ', button('Cancel', () => login.cancel()));
  } else if (result.kind === 'cancelled') status.textContent = 'Sign-in canceled.';
});

async function start() {
  const result = await api.getSession();
  if (!result.ok) throw new Error('Session unavailable.');
  settings.hidden = true;
  if (result.data.state === 'guest') {
    const initial = reader.readNative(encode.encode(guest));
    if (initial.status !== 'ready' || !install(initial.snapshot)) throw new Error('Invalid guest input.');
  }
  await adopt(result.data);
}
void start();
