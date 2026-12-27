// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { dispatchBook } from '../../content/wilderness-dispatches.ts';
import { sameId } from '../../services/wilderness-rules.ts';
import { agrees } from '../../state/city-outcomes.ts';
import { wildernessDispatch } from '../../state/migrations/wilderness.ts';
import type { AuthProvider } from '../../state/types.ts';
import { campaignRoomAccess, type createWildernessAccess, type WildernessRights } from '../../state/wilderness/access.ts';
import type { WildernessOrigin, WildernessRun, WildernessSegment, WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { admitWildernessCampaign } from '../../state/wilderness/postern.ts';
import { previewWildernessReplay, worldLocation } from '../../state/wilderness/run.ts';
import type { TravelSource } from '../../state/wilderness/transition.ts';
import { choiceLabel } from '../campaign-progress.ts';
import { onExplicitActivation, separateConfirmation } from './activation.ts';
import './slot.css';

interface ReviewedSlot {
  readonly revision: number;
  readonly savedAt: string;
  /** A ready, reconciled three-realm view. Never pass a client claim as a server read. */
  readonly snapshot: WildernessSnapshot;
}
export type WildernessAccount =
  | { readonly kind: 'guest' }
  | { readonly kind: 'signed'; readonly generation: number; readonly provider: AuthProvider;
      readonly displayName: string; readonly backed: boolean; readonly slot: ReviewedSlot | null | 'unknown';
      readonly readFailed?: boolean;
      readonly cityUpdateNeeded?: boolean };

type Replay = 'return' | 'replay';
type Action = Replay | 'load' | 'replace' | 'save' | 'import';
type Proposal = Extract<ReturnType<typeof previewWildernessReplay>, { ok: true }>;
export interface SlotRequest {
  readonly action: Action;
  readonly operationId: string;
  /** The reviewed generation fences stale callbacks. Identity comes from the session. */
  readonly generation: number;
  readonly revision: number;
  readonly current: WildernessSnapshot;
  readonly candidate: WildernessSnapshot;
}
export type SlotResult = 'conflict' | 'failed' | 'unconfirmed' | {
  /** Host has checked session, receipt, slot and any staged destination.
   * Apply synchronously, rechecking the authoritative host view on install. */
  readonly apply: () => boolean;
  /** Release an already staged arrival if the review went stale in flight. */
  readonly discard?: () => void;
};
export interface WildernessSlotHost {
  readonly current: () => TravelSource;
  readonly account: () => WildernessAccount;
  readonly rights: () => WildernessRights;
  readonly access: ReturnType<typeof createWildernessAccess>;
  /** Limit a local host to the replay destinations it has installed. */
  readonly replayPoints?: readonly Replay[];
  /** Apply only after staging the matching scene. Return false if it cannot be installed. */
  readonly installGuest: (snapshot: WildernessSnapshot, expected: WildernessSnapshot, action: Replay) => void | false;
  readonly close: () => void;
  readonly signIn?: (provider: AuthProvider) => void;
  /** A bound run cannot become a guest replay after a session expires. */
  readonly boundToTab?: () => boolean;
  /** The next review must read the current account record without applying it. */
  readonly forgetReview?: () => void;
  /** Only explicitly confirmed account operations. Never serialize the review as a request.
   * An interrupted import resumes the original ticket. A retry uses the same operation ID. */
  readonly submit?: (request: SlotRequest, signal: AbortSignal,
    progress: (received: number, parts: number) => void) => Promise<SlotResult>;
}

const short = (id: string) => id.slice(id.indexOf(':') + 1);
const chapters = { spec001: 'Underworld', spec002: 'Iron City', spec007: 'Wilderness' };
const providerName = (provider: AuthProvider) => provider === 'google' ? 'Google' : 'GitHub';
const slotCaption = (saved: ReviewedSlot) =>
  'Revision ' + saved.revision + ' · ' + new Date(saved.savedAt).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
const endings = {
  'spec007:EW-E1': 'The Long Road Home',
  'spec007:EW-E2': 'The Living Wilderness',
  'spec007:EW-E3': 'The Master of Two Worlds',
  'spec007:EW-E4': 'The Responsible Closure',
};

function originName(origin: WildernessOrigin) {
  const title = dispatchBook?.routes[origin.kind].title;
  if (origin.kind === 'dead-letter') return (title ?? 'The Dead Letter') +
    (origin.letter === 'copy' ? ' · archived copy' : ' · supplied example');
  const source = origin.kind === 'direct' ? 'Direct start · supplied letter' : choiceLabel(origin.kind)!;
  return title ? source + ' · ' + title : source;
}
function letter(run: WildernessRun) {
  return (run.replay?.dispatch === 'historical' ? 'Historical exercise · no new dispatch · ' : 'Origin ') + originName(run.origin);
}
function archiveRows({ activeRun, archivedRuns }: WildernessSnapshot['episodes']['spec007']) {
  return [...archivedRuns, ...(activeRun ? [activeRun] : [])].flatMap((run, i) =>
    [...run.archivedSegments, ...(run === activeRun ? [] : [run.activeSegment])].map((segment, j) =>
      ({ title: 'Run ' + (i + 1) + ' · Segment ' + (j + 1) + ' · ' + signatures(segment), run, segment })));
}
function signatures(segment: Pick<WildernessSegment, 'choices'>) {
  const accord = segment.choices['spec007:EW-B1'];
  const verdict = segment.choices['spec007:EW-B2'];
  return (accord ? accord.option + ' Accord' : 'No accord') + ' · ' +
    (verdict ? short(verdict.option) + ' · ' + endings[verdict.option] : 'No verdict');
}

// A summary describes the given image only. Access, identity, the reviewed
// revision and permission to bind guest choices all come from the host.
function describe(image: WildernessSnapshot) {
  const { spec001, spec002, spec007 } = image.episodes;
  const last = image.outcomeHistory.flatMap(row => row.episodeId === 'spec001' ? [row.event] : []).at(-1);
  const city = spec002.activeRun;
  const dispatch = wildernessDispatch(spec002);
  const crossing = dispatch.kind === 'shutdown' ? 'The shutdown seals the Postern in both directions.'
    : dispatch.kind === 'service' && dispatch.filed ? 'Handover filed. Crossing still requires access.'
    : 'The Postern needs a signed service ruling and a filed handover.';
  const run = spec007.activeRun;
  const history = archiveRows(spec007).map(row => row.title);
  return {
    location: chapters[image.episodeId] + ' · ' + short(worldLocation(image)!.roomId),
    underworld: image.entry === 'direct' || spec007.entry === 'direct' ? 'Unvisited'
      : short(spec001.roomId) + (last ? ' · Last outcome ' + last.outcome + (last.route ? ' (' + last.route + ')' : '') : ' · No outcome'),
    city: city.journal.mapRoomIds.length ? [short(city.roomId),
      choiceLabel(city.choices['IC-B1']?.option) ?? 'No charter',
      choiceLabel(city.choices['IC-B2']?.option) ?? 'No ruling'].join(' · ') : 'Unvisited',
    crossing,
    wilderness: run ? [short(run.roomId), letter(run), signatures(run.activeSegment)].join(' · ') : 'Unvisited',
    history,
  };
}
export function wildernessSlotSummary(snapshot: WildernessSnapshot) {
  const admitted = admitWildernessCampaign(snapshot);
  return admitted && describe(admitted);
}

function reviewAccount(account: WildernessAccount): WildernessAccount | null {
  if (account.kind === 'guest') return { kind: 'guest' };
  if (account.kind !== 'signed' || !Number.isSafeInteger(account.generation) || account.generation < 0
    || !['github', 'google'].includes(account.provider) || typeof account.displayName !== 'string'
    || !account.displayName.trim() || typeof account.backed !== 'boolean') return null;
  const { slot } = account;
  if (slot === null || slot === 'unknown') return { ...account };
  if (!slot || !Number.isSafeInteger(slot.revision) || slot.revision <= 0 || typeof slot.savedAt !== 'string'
    || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(slot.savedAt)
    || !Number.isFinite(Date.parse(slot.savedAt))) return null;
  const snapshot = admitWildernessCampaign(slot.snapshot);
  return snapshot ? { ...account, slot: { ...slot, snapshot } } : null;
}

function accessView(host: WildernessSlotHost) {
  let rights: WildernessRights;
  try { rights = host.rights(); } catch { rights = null; }
  return {
    physical: campaignRoomAccess('spec001:R04', rights) === 'play',
    city: campaignRoomAccess('spec002:C04', rights) === 'play',
    wilderness: campaignRoomAccess('spec007:W04', rights) === 'play',
  };
}

function review(host: WildernessSlotHost) {
  const source = host.current();
  const snapshot = source.snapshot && admitWildernessCampaign(source.snapshot);
  if (!snapshot || !source.snapshot) return null;
  const location = worldLocation(snapshot)!;
  let account: WildernessAccount | null;
  try { account = reviewAccount(host.account()); } catch { account = null; }
  const rights = accessView(host);
  const slot = account?.kind === 'signed' ? account.slot : 'unknown';
  const saved = slot === 'unknown' ? null : slot;
  const blocked = host.access.travel.pending || host.access.scenic !== null || source.activity !== location.safeState;
  const grants = { episode1:rights.physical, episode2:rights.city, episode3:rights.wilderness };
  const safe = !blocked && campaignRoomAccess(location.roomId, grants) === 'play'
    && (snapshot.episodeId !== 'spec007' || host.access.canRequestSave);
  const bound = account?.kind === 'signed' && account.backed;
  const needsReview = !bound && !!host.boundToTab?.();
  const matches = !!saved && sameId(saved.snapshot.adventureId, snapshot.adventureId);
  const actions: Action[] = [];
  if (account?.kind === 'signed' && slot !== 'unknown' && !blocked) {
    if (saved && campaignRoomAccess(worldLocation(saved.snapshot)!.roomId, grants) === 'play') actions.push('load');
    if (safe && (!bound || matches)) actions.push(bound ? 'save' : saved ? 'replace' : 'import');
  }
  const run = snapshot.episodes.spec007.activeRun;
  const signedOnce = !!run && !!(run.archivedSegments[0] ?? run.activeSegment).choices['spec007:EW-B1'];
  if (safe && account && (!bound || matches) && signedOnce && rights.wilderness
    && !needsReview
    && !(account.kind === 'signed' && bound && account.cityUpdateNeeded)
    && (snapshot.episodeId !== 'spec007' || host.access.play?.hasReplayAccess)) {
    for (const point of ['return', 'replay'] as const) {
      if (!host.replayPoints || host.replayPoints.includes(point)) actions.push(point);
    }
  }
  return { snapshot, activity:source.activity, account, rights, bound, needsReview, saved, safe, blocked, signedOnce, actions,
    original:source.snapshot };
}

type Review = NonNullable<ReturnType<typeof review>>;
const labels = {
  load: 'Load Existing Save',
  replace: 'Replace With This Adventure',
  import: 'Save this adventure',
  save: 'Update account save',
  return: 'Return to the Observatory',
  replay: 'Replay the Wilderness',
};
const confirm = {
  ...labels,
  load: 'Discard current progress and load',
  replace: 'Confirm replacement',
  import: 'Start first import',
};
const stale = 'The adventure, access or account changed. Review the current records again.';
const proofs = (ids: readonly string[]) => ids.length ? ids.map(short).sort().join(', ') : 'None';
let nextWarning = 0;

export function createWildernessSlot(doc: Document, host: WildernessSlotHost) {
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', style = '') {
    const node = doc.createElement(tag);
    if (style) node.className = 'nq-register-' + style;
    node.textContent = text;
    return node;
  }
  const element = el('section', '', 'book');
  element.setAttribute('aria-label', 'Expedition register');
  const status = el('p', '', 'status');
  status.setAttribute('role', 'status');
  status.tabIndex = -1;
  const page = el('div');
  element.append(status, page);
  let disposed = false;
  let back: (() => void) | null = null;
  let waiting: AbortController | null = null;
  let unresolved: Review | null = null;

  function button(label: string, act: (trigger?: MouseEvent) => void, style = '') {
    const control = el('button', label, style);
    control.type = 'button';
    if (style === 'confirm' || style === 'retry') {
      onExplicitActivation(control, () => {
        if (!disposed && !waiting && page.contains(control)) act();
      });
      return control;
    }
    control.onclick = event => {
      // A quick tap after Escape may still be counted with the preceding
      // tap. It may open another preview, never activate a confirmation.
      if (!disposed && !waiting && page.contains(control)
        && (style === 'preview' || style === 'back' || event.detail === 0 || event.detail === 1)) act(event);
    };
    return control;
  }
  function sheet(title: string, image: WildernessSnapshot, caption: string) {
    const card = el('section', '', 'sheet');
    const view = describe(image);
    card.append(el('h3', title), el('strong', view.location), el('p', caption, 'caption'));
    const list = el('dl');
    for (const [name, text] of [['Underworld', view.underworld], ['Iron City', view.city],
      ['Wilderness', view.wilderness]]) list.append(el('dt', name), el('dd', text));
    card.append(list, el('p', view.crossing, 'gate'));
    if (view.history.length) {
      const archive = el('details');
      const rows = el('ul');
      archive.append(el('summary', 'Past Wilderness segments (' + view.history.length + ')'),
        el('p', 'History only. Earlier notes and hints confer no new proof.'), rows);
      // Avoid building the entire journal of a long campaign on every review.
      archive.ontoggle = () => {
        if (!archive.open || rows.childElementCount) return;
        for (const { title, run, segment } of archiveRows(image.episodes.spec007)) {
          const row = el('li', title);
          const { journal } = segment;
          const credit = Object.keys(segment.proofs);
          if (segment.choices['spec007:EW-B2']) credit.push('spec007:O24');
          row.append(el('p', letter(run)), el('p', 'Credit at retirement · ' + proofs(credit)));
          if (journal.personalNotes) row.append(el('p', 'Notes · ' + journal.personalNotes));
          for (const note of journal.hypotheses) row.append(el('p', short(note.roomId) + ' · Hypothesis · ' + note.text));
          for (const hint of journal.assistance) row.append(el('p',
            short(hint.objectiveId) + ' · Hint · ' + hint.level + ' · Attempt ' + hint.attempt));
          rows.append(row);
        }
      };
      card.append(archive);
    }
    return card;
  }

  function valid(view: Review) {
    const current = review(host);
    return !!current && view.original === current.original && view.activity === current.activity
      && view.blocked === current.blocked && view.safe === current.safe && view.needsReview === current.needsReview
      && agrees(current.snapshot, view.snapshot) && agrees(current.account, view.account)
      && agrees(current.rights, view.rights) && agrees(current.actions, view.actions);
  }

  function render(message = '', focus?: Action) {
    if (disposed) return;
    back = null;
    unresolved = null;
    status.textContent = message;
    const leave = button('Keep playing', host.close, 'back');
    const header = el('header');
    header.append(el('h2', 'Expedition register'), leave);
    page.replaceChildren(header);
    const view = review(host);
    if (!view) {
      page.append(el('p', 'The current adventure could not be verified. No save or replay is available.'));
      if (message || focus) leave.focus();
      return;
    }
    const { account, bound, saved, snapshot, rights, actions } = view;
    const identity = account?.kind === 'signed'
      ? account.displayName + ' · ' + providerName(account.provider) + ' · One account slot'
      : account ? 'Guest · This tab only' : 'Account unavailable';
    const access = Object.values(chapters).map((label, i) =>
      label + ([rights.physical, rights.city, rights.wilderness][i] ? ' open' : ' · First three rooms and scenic visits'));
    page.append(el('p', identity, 'identity'), el('p', access.join('  ·  '), 'access'));
    const sheets = el('div', '', 'spread');
    const guestOnly = account?.kind === 'guest' && !host.signIn;
    sheets.append(sheet('In this tab', snapshot, guestOnly
      ? 'Guest fieldwork stays in memory until you reload or leave. Account saving is unavailable here.'
      : view.needsReview
      ? 'This expedition has an account record. Review the original account before signing or replaying.'
      : bound
      ? 'Account adventure. Choices may be newer than the save.'
      : 'In memory. Choices stay in this tab until you save.'));
    const options = el('div', '', 'controls');
    if (account?.kind === 'guest' && !guestOnly) {
      const signin = el('section', '', 'sheet');
      signin.append(el('h3', 'Account save'), el('p', 'Sign in to keep all three realms in one slot. Google and GitHub are separate accounts.'),
        el('p', 'After sign-in, review the slot before you load or save. You can cancel and keep playing here.'));
      // Expiry can also withdraw the room grant. Sign-in is how the
      // player can regain it. Save and replay still require full access.
      if (host.signIn && !view.blocked) for (const provider of ['google','github'] as const) {
        signin.append(button('Sign in with ' + providerName(provider),
          () => valid(view) ? host.signIn!(provider) : render(stale)));
      }
      sheets.append(signin);
    } else if (saved) {
      sheets.append(sheet('Account save', saved.snapshot, slotCaption(saved)));
    } else if (account?.kind !== 'guest') {
      const empty = el('section', '', 'sheet');
      empty.append(el('h3', 'Account save'), el('p', account?.slot === null && !bound
        ? 'Your slot is empty. A first import can pause and resume. It may take several minutes.'
        : 'The account save could not be verified. Check your session and review the slot again.'));
      if (account?.readFailed && host.forgetReview) {
        empty.append(button('Read account again', () => {
          if (!valid(view)) return render(stale);
          host.forgetReview!();
          render('Reading the current account record.');
          status.focus();
        }));
      }
      sheets.append(empty);
    }
    page.append(sheets);
    let target = leave;
    for (const action of actions) {
      const control = button(labels[action], trigger => preview(view, action, trigger), 'preview');
      if (focus === action) target = control;
      options.append(control);
    }
    if (account?.kind === 'signed' && saved && !bound) {
      page.append(el('p', 'Choose which adventure to keep. Loading discards this tab’s progress. Replacing overwrites the account save. Notes and inventories never merge.'));
    }
    if (saved && !view.blocked && !actions.includes('load')) {
      page.append(el('p', 'The saved room requires access to play. Your account record stays intact.'));
    }
    if (saved && bound && !sameId(snapshot.adventureId, saved.snapshot.adventureId)) {
      page.append(el('p', 'A different adventure now occupies the account slot. Check the latest record before continuing.'));
    }
    if (view.blocked) page.append(el('p', 'Finish or cancel the current activity or scenic visit before continuing.'));
    else if (!view.safe || !rights.wilderness) page.append(el('p', 'Scenic visits never change progress. Replaying requires Level 3 access at a playable, safe location.'));
    else if (!view.signedOnce) page.append(el('p', 'Replay opens after the first accord of this run.'));
    if (account?.kind === 'signed' && !host.submit) page.append(el('p', 'Account actions are preview only here.'));
    page.append(options);
    if (focus || message) target.focus();
  }

  function preview(view: Review, action: Action, trigger?: MouseEvent) {
    if (!valid(view) || !view.actions.includes(action)) return render(stale);
    let plan: Proposal | undefined;
    const local = !view.bound && (action === 'return' || action === 'replay');
    const warning = el('section', '', 'sheet');
    warning.id = 'nq-register-warning-' + ++nextWarning;
    const title = el('h3', labels[action] + '?');
    warning.append(title);
    const text = (line: string) => warning.append(el('p', line));
    if (action === 'return' || action === 'replay') {
      const result = previewWildernessReplay(view.original, view.activity, action);
      if (!result.ok) return render(stale);
      plan = result;
      if (action === 'return') {
        text('Restart at W09. Retire O09–O24, X4–X7 and any current accord or verdict. Prove the Spider’s Perfect Web again before choosing an accord.');
        text('Keep earned O01–O08, evidence from Regions I and II, and X1, X2, X3 and X8. The letter keeps its origin.');
        text('You keep every item and companion, the Underworld and the Iron City. Past choices, discoveries, notes and hint use stay in history and give no new proof.');
      } else {
        text('This whole wilderness run, objectives O01–O24, every ticket, the accord and the verdict will be retired and kept as labeled history. You will restart at W01. You keep every item, every companion, the Underworld and the Iron City.');
        text('Earn each proof again, including tickets X1–X8. Past discoveries, notes and hints stay in history.');
      }
      const dispatch = result.dispatch === 'eligible' ? 'Eligible dispatch'
        : result.dispatch === 'preserved' ? 'Current letter' : 'Historical exercise · no new dispatch';
      text(dispatch + ' · ' + originName(result.origin) + '. ' + describe(view.snapshot).crossing);
      text('Current choices · ' + signatures(result));
      text('Earned credit kept · ' + proofs(result.retained));
      text('Earned credit retired · ' + proofs(result.retired));
      text(local ? 'This changes only your adventure in this tab.'
        : 'Confirmation records the replay on your account with its supporting readings. Restoring an older save cannot undo it. Your save slot stays unchanged. Save separately to keep your notes.');
    } else {
      if (view.saved) warning.append(sheet('Reviewed account save', view.saved.snapshot, slotCaption(view.saved)));
      if (action === 'load') text('Discard progress in this tab, including unsaved notes and guest decisions. Resume the account adventure with its recorded choices. Loading leaves the slot unchanged.');
      else {
        if (action === 'replace') text('Overwrite the one reviewed account save. The prior adventure will no longer be selectable. Inventories and journals never merge.');
        if (action === 'import') text('Import this adventure into your empty account slot. Keep this tab open. Large histories can take several minutes and resume after an interruption.');
        if (action === 'save') text('Update your one account slot with this adventure and its notes. Older progress cannot be selected afterward.');
        text('This saves all three realms and binds the current adventure’s choices and replays to your account.');
        const localRecord = describe(view.snapshot);
        text('In this tab · ' + localRecord.location + '. Iron City · ' + localRecord.city + '. Wilderness · ' + localRecord.wilderness);
      }
    }
    const cancel = button('Back to preparation', () => back?.(), 'back');
    cancel.setAttribute('aria-describedby', warning.id);
    back = () => {
      plan?.decide(view.original, view.activity, { kind:'cancel' });
      render('Cancelled. No changes requested.', action);
    };
    const controls = el('div', '', 'controls');
    const guest = local && view.account?.kind === 'guest' && !host.signIn;
    if (!guest) controls.append(cancel);
    if (local || host.submit) controls.append(button(confirm[action], () => confirmAction(view, action, plan), 'confirm'));
    else text('Preview only. Account actions are unavailable here.');
    status.textContent = '';
    const heading = el('h2', !local && view.account?.kind === 'signed'
      ? view.account.displayName + ' · ' + providerName(view.account.provider) : 'In this tab');
    if (guest) {
      // Keep the initial focus beside the warning title. Readers using
      // large text should start at the consequences, above the final action.
      const header = el('header');
      header.append(heading, cancel);
      page.replaceChildren(header, warning, controls);
    } else page.replaceChildren(heading, warning, controls);
    cancel.focus();
    const affirmative = controls.querySelector<HTMLButtonElement>('.nq-register-confirm');
    if (affirmative) separateConfirmation(affirmative, trigger);
  }

  function confirmAction(view: Review, action: Action, plan?: Proposal) {
    if (!back || !valid(view)) return render(stale);
    back = null;
    if (!doc.defaultView?.crypto.randomUUID) return render('A secure context is required. No changes requested.', action);
    const uuid = () => doc.defaultView!.crypto.randomUUID();
    const operationId = uuid();
    let candidate = action === 'load' ? view.saved!.snapshot : view.snapshot;
    if (plan) {
      const result = plan.decide(view.original, view.activity, { kind:'confirm', operationId, segmentId:uuid(),
        ...(action === 'replay' ? { runId:uuid() } : {}) });
      if (!result.ok) return render(stale);
      candidate = result.snapshot;
      if (!view.bound) {
        if (host.installGuest(candidate, view.original, plan.kind) === false) {
          render('Room unavailable. Continue from your previous position.', action);
          status.focus();
          return;
        }
        return render('Restarted at ' + short(plan.roomId) + ' in this tab. No account save was made.', action);
      }
    }
    if (view.account?.kind !== 'signed' || !host.submit) return render(stale);
    const request = Object.freeze({ action, operationId, generation:view.account.generation,
      revision:view.saved?.revision ?? 0, current:view.snapshot, candidate });
    void send(view, request);
  }

  async function send(view: Review, request: SlotRequest) {
    const { action } = request;
    if (!valid(view)) return render(stale);
    unresolved = view;
    const controller = new AbortController();
    waiting = controller;
    page.replaceChildren();
    status.textContent = action === 'import' ? 'First import in progress. Keep this tab open.' : 'Checking with your account…';
    status.focus();
    let result: SlotResult;
    try {
      result = await host.submit!(request, controller.signal, (received, parts) => {
        if (waiting !== controller || action !== 'import' || !Number.isSafeInteger(received)
          || !Number.isSafeInteger(parts) || parts < 1 || received < 0 || received > parts) return;
        status.textContent = 'First import · ' + received + ' of ' + parts + ' parts received. Awaiting confirmation.';
      });
    } catch { result = 'unconfirmed'; }
    if (disposed || waiting !== controller) {
      if (typeof result !== 'string') result.discard?.();
      return;
    }
    waiting = null;
    if (!valid(view)) {
      if (typeof result !== 'string') result.discard?.();
      return render(stale + ' Check the account for the earlier result.');
    }
    if (result === 'unconfirmed') {
      status.textContent = 'Outcome unconfirmed. Keep this tab open. Retry the same operation to check its result.';
      const retry = button(action === 'import' ? 'Resume first import' : 'Retry same operation', () => void send(view, request), 'retry');
      page.append(retry);
      const forgetReview = host.forgetReview;
      if (forgetReview) {
        page.append(el('p', 'You can stop retrying and read the current account record. This keeps the adventure in this tab and sends no new save.'),
          button('Review account instead', () => {
            if (waiting || disposed || unresolved !== view) return;
            if (!valid(view)) return render(stale);
            unresolved = null;
            forgetReview();
            render('Reading the current account record. The earlier result is still unconfirmed.');
            status.focus();
          }));
      }
      retry.focus();
      return;
    }
    if (result === 'conflict') {
      unresolved = null;
      host.forgetReview?.();
      status.textContent = 'The account record changed. Reopen the register to review the latest save.';
      const leave = button('Keep playing', host.close);
      page.append(leave);
      leave.focus();
      return;
    }
    if (result === 'failed') return render('Request declined. Keep playing here or check your session and try again.', action);
    if (!result.apply()) return render(stale + ' Check the account for the earlier result.');
    render(action === 'load' ? 'Account adventure loaded.'
      : action === 'return' || action === 'replay' ? 'Replay recorded. The account save is unchanged.'
      : 'Request acknowledged. Check the current account revision below.', action);
  }

  // The room window, the native dialog and this panel share one exit.
  // None may discard the retry ticket while the server result is unknown.
  function requestClose() {
    if (disposed) return;
    if (waiting) status.focus();
    else if (unresolved) page.querySelector('button')?.focus();
    else if (back) back();
    else host.close();
  }
  element.onkeydown = event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape')) {
      event.preventDefault();
      event.stopPropagation();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
    }
  };
  render();
  return Object.freeze({
    element, requestClose,
    get pending() { return waiting !== null; },
    refresh() {
      if (disposed) return;
      // A harmless host redraw must not discard an unconfirmed operation.
      if (unresolved && valid(unresolved)) return;
      const previous = waiting;
      waiting = null;
      previous?.abort();
      render(unresolved ? 'Account request interrupted. Check the account before retrying.' : '');
    },
    dispose() {
      disposed = true;
      back = null;
      unresolved = null;
      waiting?.abort();
      waiting = null;
      element.onkeydown = null;
      element.replaceChildren();
    },
  });
}
