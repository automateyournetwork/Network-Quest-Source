// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { ApiFailure, GameApi, Session } from '../../services/game-api.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { createWildernessImageReader } from '../../state/migrations/wilderness-campaign.ts';
import type { AuthProvider, CampaignState, RuntimeState, SaveSummary } from '../../state/types.ts';
import { campaignRoomAccess, createWildernessAccess, type WildernessRights } from '../../state/wilderness/access.ts';
import { reconcileWildernessDecisions } from '../../state/wilderness/decisions.ts';
import { worldLocation } from '../../state/wilderness/run.ts';
import { readAdventure, withExpedition } from './bridge.ts';
import { restoreCityDecisions } from '../../services/city-restore.ts';
import { SaveValidator, type SaveContentPolicy } from '../../services/save-validator.ts';
import released from '../../state/migrations/spec001-1.0.0.json' with { type: 'json' };
import type { AccordAccount, AccordRequest, Base, Decisions } from '../../state/wilderness/binding.ts';
import type { WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { admitWildernessCampaign } from '../../state/wilderness/postern.ts';
import type { TravelSource } from '../../state/wilderness/transition.ts';
import { containWindowTab, preventHeldActivation } from '../../ui/accessibility.ts';
import { createWildernessSlot, wildernessSlotSummary, type SlotRequest, type SlotResult, type WildernessAccount,
  type WildernessSlotHost } from '../../ui/wilderness/slot.ts';

const reader = createWildernessImageReader();
const encode = (text: string) => new TextEncoder().encode(text);

async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(hash), octet => octet.toString(16).padStart(2, '0')).join('');
}

type ReviewedSlot = Exclude<Extract<WildernessAccount, { kind: 'signed' }>['slot'], null | 'unknown'>;
/** What the service said about the one account slot, read and reconciled in memory only. */
interface Slot {
  readonly csrf: string;
  readonly supported: boolean;
  readonly summary: SaveSummary | null;
  readonly slot: ReviewedSlot | null | 'unknown';
  /** SHA-256 of the exact saved bytes. T068's reference form binds decisions to it. */
  readonly base: string | null;
  readonly reason: string;
  readonly newerCityDecisions?: boolean;
}

export interface AccountDeps {
  readonly api: GameApi;
  readonly runtime: () => RuntimeState;
  readonly rights: () => WildernessRights;
  /** The live Iron City campaign while a city room is open. */
  readonly city: () => CampaignState | undefined;
  /** Replace this tab's adventure with the loaded one. Return false if it cannot be installed. */
  readonly install: (image: WildernessSnapshot, summary: SaveSummary) => boolean;
  readonly signIn: (provider: AuthProvider) => void;
  readonly cancelSignIn: () => void;
  /** Mirror a confirmed slot into the volatile persistence state shown by the title. */
  readonly mirror: (summary: SaveSummary) => void;
  readonly changed: () => void;
}

export function createWildernessAccountHost(deps: AccountDeps) {
  const { api } = deps;
  let known: Slot | null = null;
  let bound: { readonly csrf: string; readonly adventureId: string } | null = null;
  let savedRef: WildernessSnapshot | null = null;
  let reading: Promise<void> | null = null;
  let reviewEpoch = 0;
  let issue = '';
  let signing = false;
  let refreshDecision = false;
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of [...listeners]) listener(); deps.changed(); };
  const session = () => {
    const current = api.session;
    return current?.state === 'authenticated' ? current : null;
  };
  const generation = () => api.capture();
  /** The same signed-in browser session. A re-read of /session replaces the object, never the token. */
  const sameSession = (other: Session) => api.session?.state === 'authenticated' && other.state === 'authenticated'
    && api.session.csrfToken === other.csrfToken;
  const expired = 'Sign-in expired. Your expedition remains in this tab. Sign in again and review the account save before continuing.';
  function retireRead() {
    reviewEpoch++;
    reading = null;
  }
  // Only a refusal for the session that actually made this request can
  // retire it. Keep the tab and the requirement for account-bound decisions.
  function expire(error: ApiFailure, owner: Session, epoch: ReturnType<typeof generation>) {
    if (error.status !== 401 && error.kind !== 'session-required') return false;
    if (sameSession(owner) && api.forgetSession(epoch) !== null) {
      retireRead();
      known = null;
      issue = expired;
      refreshDecision = false;
      notify();
    }
    return true;
  }

  /** Read the slot and its decisions without touching any state. */
  async function fetchSlot(live: Extract<Session, { state: 'authenticated' }>): Promise<Slot | 'stale'> {
    const epoch = generation();
    const result = await api.getSave();
    if (!sameSession(live)) return 'stale';
    const supported = api.supportsWildernessSlot;
    const base = { csrf: live.csrfToken, supported, summary: null, slot: 'unknown', base: null, reason: '' } as const;
    // A new account view retires an in-flight read. That is not a failure of the service.
    if (!result.ok && result.kind === 'stale') return 'stale';
    if (!result.ok) {
      if (expire(result, live, epoch)) return 'stale';
      if (result.kind === 'http' && result.status === 404 && result.problem?.code === 'save-not-found') {
        return { ...base, supported: api.supportsWildernessSlot, slot: null };
      }
      return { ...base, reason: 'The account save could not be read. Your expedition remains in this tab. Try again.' };
    }
    const { summary } = result.data;
    // The old service can hold an intact three-realm slot without offering
    // the decision overlay needed to verify it. Do not request that route.
    if (summary.saveSchemaVersion === 3 && !supported) {
      return { ...base, summary, reason: 'This service cannot restore or save Level 3 yet. Your slot is unchanged.' };
    }
    const bytes = encode(result.snapshotJson ?? '');
    const read = reader.read(bytes);
    if (!result.snapshotJson || read.status !== 'ready') {
      return { ...base, summary, reason: 'This account save needs a compatible game update. It was not changed.' };
    }
    let image: WildernessSnapshot | null = read.snapshot;
    if (summary.saveSchemaVersion === 3 && image.episodes.spec007.activeRun) {
      const overlay = await api.getWildernessDecisions();
      if (!sameSession(live)) return 'stale';
      if (!overlay.ok && expire(overlay, live, epoch)) return 'stale';
      if (!overlay.ok) return { ...base, summary, reason: 'The account decisions could not be read. Nothing was loaded. Try again.' };
      image = reconcileWildernessDecisions(image, overlay.data, summary.revision);
      if (!image) return { ...base, summary,
        reason: 'The recorded decisions or their readings could not be verified against this save. Your tab and save are unchanged.' };
    }
    if (result.cityReconciliationRequired) {
      const restored = result.cityEpoch && await restoreCityDecisions(read.earlier, summary, result.cityEpoch,
        api, new SaveValidator([released as SaveContentPolicy]));
      if (!sameSession(live)) return 'stale';
      if (restored && !restored.ok && expire(restored, live, epoch)) return 'stale';
      if (!restored || !restored.ok || !restored.read) return { ...base, summary,
        reason: 'The latest Iron City decisions could not be verified. Nothing was loaded. Try again.' };
      // Keep the saved realm and the original dispatch. The city reader
      // can advance its own ledger and append signed outcomes only.
      image = withExpedition(restored.read.snapshot, image, true);
    }
    if (!image || !admitWildernessCampaign(image)) return { ...base, summary, reason: 'This account save could not be verified. It was not changed.' };
    return { csrf: live.csrfToken, supported: api.supportsWildernessSlot, summary, base: await digest(bytes),
      newerCityDecisions: !!result.cityReconciliationRequired,
      slot: { revision: summary.revision, savedAt: summary.savedAt, snapshot: image }, reason: '' };
  }

  function read(): Promise<void> {
    const live = session();
    if (!live) { known = null; return Promise.resolve(); }
    if (reading) return reading;
    const epoch = ++reviewEpoch;
    reading = (async () => {
      try {
        let next = await fetchSlot(live);
        // The account view can be replaced while a read is in flight. Read again for the same session.
        for (let attempt = 0; next === 'stale' && attempt < 3 && epoch === reviewEpoch && sameSession(live); attempt++) {
          next = await fetchSlot(live);
        }
        if (epoch !== reviewEpoch || !sameSession(live)) return;
        known = next === 'stale'
          ? { csrf:live.csrfToken, supported:api.supportsWildernessSlot, slot:'unknown', summary:null, base:null,
              reason:'The account changed during the read. Read the current account again before saving.' }
          : next;
        issue = known.reason;
      } finally { if (epoch === reviewEpoch) reading = null; }
      notify();
    })();
    return reading;
  }

  const isBound = (image: WildernessSnapshot | null | undefined) => !!image && !!known && !!bound
    && bound.csrf === known.csrf && known.csrf === session()?.csrfToken && sameId(bound.adventureId, image.adventureId);
  // The merged three-realm view of this tab. A parked or running expedition keeps one verified copy
  // per installed image, so repeated checks neither re-validate it nor change its identity.
  let imageKey: readonly unknown[] | null = null;
  let imageValue: TravelSource | null = null;
  function currentImage(): TravelSource | null {
    const runtime = deps.runtime();
    const key = [runtime.game, runtime.activity, runtime.wilderness, runtime.cityCampaign, runtime.cityArrivalPending];
    if (imageKey && key.every((part, i) => part === imageKey![i])) return imageValue;
    const snapshot = readAdventure(runtime, deps.city());
    const here = snapshot && worldLocation(snapshot);
    imageValue = snapshot && here ? { snapshot, activity: here.safeState } as TravelSource : null;
    imageKey = key;
    return imageValue;
  }
  const live = currentImage;
  const tabImage = () => live()?.snapshot ?? null;

  // A new signature or restart must use a base with the same city ledger.
  // Walking, reading and ordinary fieldwork alone never require a new save.
  function cityUpdateNeeded() {
    const image = tabImage();
    if (!image || !isBound(image) || !known?.slot || known.slot === 'unknown') return false;
    const before = known.slot.snapshot.episodes.spec002.activeRun;
    const now = image.episodes.spec002.activeRun;
    return !!known.newerCityDecisions || !sameId(before.runId, now.runId) || !agrees(before.choices, now.choices);
  }
  const cityNote = 'Iron City has a newer decision. Choose Update account save before signing or restarting in the Wilderness.';

  function account(): WildernessAccount {
    const current = session();
    if (!current) return { kind: 'guest' };
    if (!known || known.csrf !== current.csrfToken) {
      void read();
      return { kind: 'signed', generation: generation(), provider: current.provider, displayName: current.displayName,
        backed: false, slot: 'unknown' };
    }
    return { kind: 'signed', generation: generation(), provider: current.provider, displayName: current.displayName,
      backed: isBound(tabImage()) && known.supported, slot: known.supported ? known.slot : 'unknown',
      ...(known.supported && known.slot === 'unknown' && { readFailed:true }),
      ...(cityUpdateNeeded() && { cityUpdateNeeded: true }) };
  }

  /** Bound, saved as three realms, with the exact saved bytes known. Only then may the server record a decision. */
  const accord: AccordAccount = {
    cityUpdateNeeded,
    boundToTab() {
      // An expired or changed session cannot turn a bound decision into a guest signature.
      return !!bound && sameId(bound.adventureId, tabImage()?.adventureId);
    },
    current(): Base | null {
      const image = tabImage();
      if (!image || !known || !known.supported || !known.base || !known.summary || known.summary.saveSchemaVersion !== 3
        || !isBound(image) || cityUpdateNeeded() || !sameId(known.summary.adventureId, image.adventureId)) return null;
      return { generation: generation(), revision: known.summary.revision, adventureId: image.adventureId, base: known.base, attachProof: true };
    },
    async submit(request: AccordRequest) {
      const current = session(), epoch = generation();
      if (!current || request.generation !== epoch) return { status: 412, body: null };
      let route: 'choice' | 'replay';
      try { route = ['return', 'replay'].includes((JSON.parse(request.body) as { action?: string }).action ?? '') ? 'replay' : 'choice'; }
      catch { return { status: 400, body: null }; }
      const result = await api.wildernessOperation(route, request.operationId, request.body);
      if (!result.ok) {
        if (expire(result, current, epoch)) return { status: 401, body: result.problem };
        if (result.kind === 'http' && result.status !== 503) return { status: result.status!, body: result.problem };
        throw new Error('unconfirmed');
      }
      const decisions = await api.getWildernessDecisions();
      if (!decisions.ok) expire(decisions, current, epoch);
      refreshDecision = decisions.ok && request.generation === generation();
      return { status: 200, body: result.data, decisions: decisions.ok ? decisions.data as unknown as Decisions : null };
    },
  };

  // Read all three histories, including parked locked rooms. Installation
  // additionally requires access to the one room the player would enter.
  const canLoad = (image: WildernessSnapshot) =>
    campaignRoomAccess(worldLocation(image)?.roomId ?? '', deps.rights()) === 'play';
  async function submit(request: SlotRequest, signal: AbortSignal, progress: (received: number, parts: number) => void): Promise<SlotResult> {
    const current = session(), epoch = generation();
    if (!current || signal.aborted || request.generation !== epoch || !api.supportsWildernessSlot) return 'failed';
    if (request.action === 'load') {
      const saved = await fetchSlot(current);
      if (saved === 'stale' || saved.slot === 'unknown') return 'failed';
      if (!saved.slot || saved.slot.revision !== request.revision || !agrees(saved.slot.snapshot, request.candidate)) return 'conflict';
      const loaded = saved.slot.snapshot;
      return { apply: () => {
        if (signal.aborted || !sameSession(current) || !saved.summary || !canLoad(loaded) || !deps.install(loaded, saved.summary)) return false;
        retireRead();
        known = saved; bound = { csrf: saved.csrf, adventureId: request.candidate.adventureId };
        // The installed runtime already carries the slot. Changing it again would retire the room that is opening.
        savedRef = tabImage(); issue = ''; notify();
        return true;
      } };
    }
    if (request.action !== 'save' && request.action !== 'replace' && request.action !== 'import') return 'failed';
    const tab = tabImage();
    if (!tab || !agrees(tab, request.current)) return 'conflict';
    const body = encode(JSON.stringify(request.candidate));
    const prepared = api.prepareSaveWrite({ requestId: request.operationId, mode: 'manual',
      confirmAdventureReplacement: request.action === 'replace',
      precondition: request.revision ? { header: 'If-Match', value: '"save-' + request.revision + '"' } : { header: 'If-None-Match', value: '*' },
      bodyBytes: body });
    if (!prepared.ok) return 'failed';
    if (request.action === 'import') progress(0, 1);
    const ack = await api.putSave(prepared.request);
    if (!ack.ok) {
      if (!sameSession(current) || !api.isCurrent(epoch)) return 'unconfirmed';
      if (expire(ack, current, epoch)) return 'failed';
      if (ack.status === 412) return 'conflict';
      if (ack.kind === 'http' && ack.problem?.code === 'wilderness-conflict') return 'conflict';
      if (ack.kind === 'http' && ack.problem?.code === 'city-conflict') {
        issue = 'The Iron City decisions in this tab differ from your account record. Review the latest save before continuing. Your tab and account save are unchanged.';
        notify();
        return 'failed';
      }
      if (ack.problem?.code === 'episode-access-required') {
        issue = 'This progress needs a level this account has not unlocked. Your account save is unchanged.';
      } else if (ack.status === 429) {
        issue = 'Too many requests. Keep this tab open and wait a minute before trying again.';
      } else if (ack.kind === 'http' && ack.status !== 503) issue = 'The account service declined this save. Your tab and your account save are unchanged.';
      else issue = 'The save could not be confirmed. Keep this tab open. Retry the same operation to check its outcome.';
      notify();
      return ack.kind === 'http' && ![503, 429].includes(ack.status ?? 0) ? 'failed' : 'unconfirmed';
    }
    const expected = request.revision + 1;
    if (ack.data.committedRevision !== expected || ack.data.currentSummary.revision !== expected
      || !sameId(ack.data.currentSummary.adventureId, request.candidate.adventureId)) return 'conflict';
    const saved = await fetchSlot(current);
    if (saved === 'stale' || !saved.slot || saved.slot === 'unknown' || saved.slot.revision !== expected) return 'unconfirmed';
    if (!agrees(saved.slot.snapshot, request.candidate)) return 'conflict';
    if (request.action === 'import') progress(1, 1);
    return { apply: () => {
      if (signal.aborted || !sameSession(current) || api.capture() !== request.generation) return false;
      retireRead();
      known = saved; bound = { csrf: saved.csrf, adventureId: request.candidate.adventureId };
      if (tabImage() === tab) savedRef = tab;
      issue = ''; deps.mirror(saved.summary!); notify();
      return true;
    } };
  }

  const supported = () => !!known?.supported;
  function status(): { readonly status: string; readonly short: string; readonly note: string } {
    const current = session();
    const image = tabImage();
    const make = (short: string, note: string) => ({ status: short, short, note });
    if (!current && issue === expired) return make(bound ? 'Unsaved changes' : 'Not saved to your account', expired);
    if (!current) return make('Unsaved changes',
      'This expedition stays in this tab until you sign in and save it from the Expedition register. Reloading or closing the tab loses unsaved progress. Your save slot will not change.');
    if (known && !known.supported) return make('This tab only',
      'This service does not save Level 3 yet. Reloading or closing the tab loses unsaved progress. Your save slot will not change.');
    if (isBound(image)) {
      if (cityUpdateNeeded()) return make('City decision recorded', 'Open the Expedition register. ' + cityNote);
      const clean = !!image && savedRef !== null && (savedRef === image || agrees(savedRef, image));
      return clean ? make('Saved to your account · revision ' + known!.summary!.revision,
        issue || 'Levels 1, 2 and 3 are in your one account slot.')
        : make('Unsaved changes', issue || 'Open the Expedition register and choose Update account save.');
    }
    return make('Not saved to your account', issue || 'Signed in as ' + current.displayName
      + '. Open the Expedition register to save Levels 1, 2 and 3 to your account slot. Nothing is saved yet. Save before you sign the accord or the verdict so the decision is recorded on your account.');
  }

  const host = {
    account, accord, submit, read, status, supported, currentImage, canLoad,
    accessChanged() { for (const listener of [...listeners]) listener(); },
    // The next review must read the slot again. Discarding its old label
    // neither installs the newer adventure nor authorizes an update.
    forgetReview() { retireRead(); known = null; issue = ''; },
    unsupported: () => !!known && !known.supported,
    isBound: () => isBound(tabImage()),
    get notice() { return issue || (cityUpdateNeeded() ? cityNote : ''); },
    get signing() { return signing; },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    signIn(provider: AuthProvider) { signing = true; deps.signIn(provider); },
    cancelSignIn() { signing = false; deps.cancelSignIn(); },
    /** Refresh the register's reviewed decision history. Never write the save
     * as a side effect of signing, returning, replaying or changing rooms. */
    imageChanged() {
      // A field report, notebook edit or walk dirties this tab immediately.
      // The register may be waiting on a separate account read.
      for (const listener of [...listeners]) listener();
      if (!refreshDecision) return;
      refreshDecision = false;
      void read();
    },
    /** The session, adventure or account changed. Keep nothing a previous owner could reuse. */
    reset() { retireRead(); known = null; bound = null; savedRef = null; issue = ''; refreshDecision = false; signing = false; notify(); },
    /** Forget the cached slot. The next register or restore reads it again; nothing is requested here. */
    sessionChanged() {
      retireRead();
      refreshDecision = false; signing = false; known = null;
      if (session()) issue = '';
      for (const listener of [...listeners]) listener();
    },
    /** Record a slot the ordinary Level 1 and 2 reader loaded (or wrote), so the register matches it. */
    markSaved(image: WildernessSnapshot) { savedRef = image; },
  };
  return Object.freeze(host);
}
export type WildernessAccountHost = ReturnType<typeof createWildernessAccountHost>;

/** Everything the register needs from an account host, shared by the Level 3 menu and the earlier levels. */
export function accountSlotHost(account: WildernessAccountHost): Pick<WildernessSlotHost, 'account' | 'signIn' | 'submit' | 'forgetReview' | 'boundToTab'> {
  return { account: account.account, signIn: provider => account.signIn(provider), submit: account.submit,
    forgetReview: account.forgetReview, boundToTab: () => account.accord.boundToTab?.() === true };
}

function modal(doc: Document, name: string, scale: number) {
  const dialog = doc.createElement('dialog'), heading = doc.createElement('h2'), body = doc.createElement('div');
  heading.textContent = name;
  heading.tabIndex = -1;
  dialog.className = 'nq-expedition-start';
  dialog.style.fontSize = scale + 'rem';
  dialog.setAttribute('aria-label', name);
  dialog.addEventListener('keydown', event => { preventHeldActivation(event); containWindowTab(event, dialog); });
  dialog.append(heading, body);
  return { dialog, heading, body };
}

/** The register outside a Level 3 room: from the title or the earlier levels, with the expedition parked. */
export function openAccountRegister(doc: Document, host: HTMLElement, opener: HTMLElement, scale: number,
  account: WildernessAccountHost, options: Pick<WildernessSlotHost, 'rights'> & { readonly current: () => TravelSource }) {
  if (host.querySelector('dialog.nq-account-register')) return;
  const { dialog, heading, body } = modal(doc, 'Your expedition', scale);
  dialog.classList.add('nq-account-register');
  const notice = doc.createElement('p');
  notice.setAttribute('role', 'status');
  const slot = createWildernessSlot(doc, {
    current: options.current, rights: options.rights, access: createWildernessAccess(options.current, options.rights),
    replayPoints: [], ...accountSlotHost(account),
    installGuest: () => false,
    close,
  });
  const cancel = doc.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel sign-in';
  cancel.hidden = true;
  cancel.onclick = () => account.cancelSignIn();
  const refresh = () => {
    const state = account.account();
    notice.textContent = account.signing && state.kind === 'guest' ? 'Check the provider window. Your adventure stays in this tab.'
      : account.notice || (state.kind === 'signed' && account.unsupported()
        ? 'This service does not save Level 3 yet. Your expedition stays in this tab. Saving the earlier levels without it would lose it, so nothing is saved.' : '');
    cancel.hidden = !(account.signing && state.kind === 'guest');
    slot.refresh();
  };
  const stop = account.subscribe(refresh);
  function close() {
    stop();
    slot.dispose();
    dialog.close();
    dialog.remove();
    if (opener.isConnected) opener.focus();
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); slot.requestClose(); });
  body.append(notice, cancel, slot.element);
  host.append(dialog);
  dialog.showModal();
  heading.focus();
  refresh();
}

/** The title's Continue and Restore Save for a three-realm slot. Show where the player stands in each
 * realm and replace nothing until they confirm. */
export function openAccountRestore(doc: Document, host: HTMLElement, opener: HTMLElement, scale: number,
  account: WildernessAccountHost, adventureInTab: boolean) {
  if (host.querySelector('dialog.nq-account-restore')) return;
  const { dialog, heading, body } = modal(doc, 'Restore your saved expedition', scale);
  dialog.classList.add('nq-account-restore');
  const status = doc.createElement('p');
  status.setAttribute('role', 'status');
  const choices = doc.createElement('div');
  const cancel = doc.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  const stop = account.subscribe(() => { void show(); });
  const controller = new AbortController();
  function close() {
    controller.abort();
    stop();
    dialog.close();
    dialog.remove();
    if (opener.isConnected) opener.focus();
  }
  cancel.onclick = close;
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  body.append(status, choices);
  host.append(dialog);
  dialog.showModal();
  heading.focus();
  status.textContent = 'Reading your account save…';
  let shown = '';
  async function show() {
    if (controller.signal.aborted) return;
    const state = account.account();
    if (state.kind !== 'signed') { status.textContent = 'Sign in to restore your account save.'; choices.replaceChildren(cancel); return; }
    if (state.slot === 'unknown') {
      status.textContent = account.notice || (account.unsupported()
        ? 'This service cannot restore Level 3 yet. Your slot is unchanged.'
        : 'Reading your account save…');
      choices.replaceChildren(cancel);
      return;
    }
    const slot = state.slot;
    if (!slot) { status.textContent = 'Your account has no saved adventure. Choose New Adventure to begin.'; choices.replaceChildren(cancel); return; }
    const summary = wildernessSlotSummary(slot.snapshot);
    const playable = account.canLoad(slot.snapshot);
    const key = slot.revision + '/' + playable;
    if (!summary || shown === key) return;
    shown = key;
    status.textContent = '';
    const list = doc.createElement('dl');
    for (const [name, text] of [['Where you stand', summary.location], ['Underworld', summary.underworld], ['Iron City', summary.city],
      ['Wilderness', summary.wilderness], ['Saved', 'Revision ' + slot.revision + ' · ' + slot.savedAt]] as const) {
      const term = doc.createElement('dt'), definition = doc.createElement('dd');
      term.textContent = name;
      definition.textContent = text;
      list.append(term, definition);
    }
    const note = doc.createElement('p');
    note.textContent = !playable ? 'The saved room requires access to play. Cancel and choose Level access and prices to check your purchase. Your adventure and account save are unchanged.' : adventureInTab
      ? 'Restoring replaces the adventure in this tab, including unsaved progress. Cancel keeps everything as it is.'
      : 'Restoring opens the saved room with progress from all three levels. Your save is not changed.';
    const confirm = doc.createElement('button');
    confirm.type = 'button';
    confirm.textContent = 'Restore this save';
    confirm.onclick = async () => {
      choices.inert = true;
      status.textContent = 'Restoring…';
      const live = account.account();
      let result: SlotResult = 'failed';
      if (live.kind === 'signed' && live.slot && live.slot !== 'unknown') {
        const request: SlotRequest = Object.freeze({ action: 'load', operationId: crypto.randomUUID(), generation: live.generation,
          revision: live.slot.revision, current: live.slot.snapshot, candidate: live.slot.snapshot });
        try { result = await account.submit(request, controller.signal, () => {}); } catch { result = 'unconfirmed'; }
      }
      if (controller.signal.aborted) return;
      choices.inert = false;
      if (typeof result !== 'string') {
        if (result.apply()) { close(); return; }
        status.textContent = 'The room could not be opened. Your adventure in this tab is unchanged.';
      } else status.textContent = result === 'conflict'
        ? 'The account save changed. Close this window and choose Restore Save again.'
        : 'The save could not be restored. Your adventure in this tab is unchanged. Check your session and try again.';
      confirm.focus();
    };
    choices.replaceChildren(...(playable ? [confirm, cancel] : [cancel]));
    body.replaceChildren(status, list, note, choices);
    (playable ? confirm : cancel).focus();
  }
  void account.read().then(() => show());
}
