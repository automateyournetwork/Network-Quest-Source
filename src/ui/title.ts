// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { appendCredits } from './credits';
import { directJumpNote, isDirectStart, laterLevelOneNote, levelTwoRecap, playLevelOneNote } from '../app/level-two-access';
import { hasVisitedIronCity } from '../state/snapshot';
import type { AdventureId, ObjectiveId } from '../domain/types';
import type { ReducerState } from '../state/reducer';
import type { SaveSummary } from '../state/types';

export type TitleAction = 'new' | 'confirm-new' | 'cancel' | 'continue' | 'settings' | 'credits' | 'save' | 'review-slot' | 'decline' | 'google' | 'github' | 'level-two' | 'confirm-level-two' | 'play-level-one' | 'confirm-play-level-one';
type TitlePanel = 'none' | 'confirm-new' | 'level-two' | 'level-one' | 'settings' | 'credits' | 'invitation';
export interface TitleView {
  readonly hasAdventure: boolean; readonly cityVisit: boolean; readonly directStart: boolean; readonly guest: boolean; readonly identity: string; readonly panel: TitlePanel;
  readonly slot: SaveSummary | null | undefined; readonly continueAvailable: boolean; readonly providersAvailable: boolean; readonly message: string;
}
/** Lifecycle operations are closed application intents, never renderer state patches. */
export function createTitleController(options: {
  readonly getState: () => ReducerState; readonly start: (expected: ReducerState) => boolean; readonly startLevelTwo?: (expected: ReducerState) => boolean; readonly playLevelOne?: (expected: ReducerState) => boolean; readonly changed: () => void;
  readonly steamConnected?: () => boolean;
  readonly services?: { readonly available: boolean; save(): void; review?(): void; continue(): void; signIn(provider: 'google' | 'github'): void };
}) {
  let panel: TitlePanel = 'none', confirmation: ReducerState | null = null, declined: AdventureId | null = null, message = '';
  const project = (): TitleView => {
    const { runtime } = options.getState(), guest = runtime.auth.status === 'guest' && !options.steamConnected?.(), game = runtime.game;
    const offer = guest && !!game && game.adventureId !== declined && game.world.completedObjectiveIds.includes('spec001:O02' as ObjectiveId)
      && runtime.ui?.panel === 'none' && runtime.activity?.kind === 'stable-exploration';
    return { hasAdventure: !!game, cityVisit: runtime.activity?.kind === 'city-exploration' || hasVisitedIronCity(game),
      directStart: runtime.activity?.kind === 'city-exploration' && isDirectStart(runtime.cityCampaign), guest, identity: runtime.auth.status === 'authenticated' ? `${runtime.auth.displayName} (${runtime.auth.provider})` : options.steamConnected?.() ? 'Steam account · saves on this device' : 'Guest',
      panel: panel === 'none' && offer ? 'invitation' : panel, slot: runtime.persistence.knownSlot,
      continueAvailable: !!options.steamConnected?.() || (!!options.services?.available && runtime.auth.status === 'authenticated'), providersAvailable: !!options.services?.available, message };
  };
  return { project,
    act(action: TitleAction) {
      const before = options.getState(), runtime = before.runtime;
      const start = () => {
        if (options.start(before)) { panel = 'none'; confirmation = null; declined = null; message = ''; }
        else { panel = 'none'; confirmation = null; message = 'The adventure changed. Choose New Adventure again.'; }
      };
      switch (action) {
        case 'new':
          if (runtime.persistence.pendingRequest || runtime.persistence.status === 'saving' || !['guest', 'authenticated'].includes(runtime.auth.status)) {
            message = 'Resolve the current account operation before starting another adventure.'; break;
          }
          if (runtime.game || runtime.persistence.knownSlot || runtime.auth.status === 'authenticated') { panel = 'confirm-new'; confirmation = before; message = ''; }
          else start();
          break;
        case 'confirm-new':
          if (panel !== 'confirm-new' || confirmation !== before) { panel = 'none'; confirmation = null; message = 'The adventure changed. Choose New Adventure again.'; }
          else start();
          break;
        case 'level-two':
          if (!options.startLevelTwo) break;
          if (runtime.persistence.pendingRequest || runtime.persistence.status === 'saving' || !['guest', 'authenticated'].includes(runtime.auth.status)) {
            message = 'Resolve the current account operation before starting another adventure.'; break;
          }
          panel = 'level-two'; confirmation = before; message = ''; break;
        case 'confirm-level-two':
          if (panel !== 'level-two' || confirmation !== before || !options.startLevelTwo) { panel = 'none'; confirmation = null; message = 'The adventure changed. Choose Start Level 2 again.'; }
          else if (options.startLevelTwo(before)) { panel = 'none'; confirmation = null; declined = null; message = ''; }
          else { panel = 'none'; confirmation = null; message = 'The adventure changed. Choose Start Level 2 again.'; }
          break;
        case 'play-level-one':
          if (!options.playLevelOne || !(runtime.activity?.kind === 'city-exploration' && isDirectStart(runtime.cityCampaign))) break;
          if (runtime.cityArrivalPending || runtime.cityDecisionPending || before.control.pending) { message = 'Wait for the city room to open first.'; break; }
          panel = 'level-one'; confirmation = before; message = ''; break;
        case 'confirm-play-level-one':
          if (panel !== 'level-one' || confirmation !== before || !options.playLevelOne || !options.playLevelOne(before)) { panel = 'none'; confirmation = null; message = 'The adventure changed. Choose Play Level 1 again.'; }
          else { panel = 'none'; confirmation = null; message = 'Level 1 begins. Your Level 2 progress is kept.'; }
          break;
        case 'cancel': panel = 'none'; confirmation = null; message = ''; break;
        case 'continue':
          if (options.services?.available) { panel = 'none'; options.services.continue(); }
          else message = 'No confirmed account save is available to continue. Choose New Adventure to play as a guest.';
          break;
        case 'settings': case 'credits': panel = action; message = ''; break;
        case 'save':
          if (!runtime.game) { message = 'Start an adventure first.'; break; }
          if (runtime.cityArrivalPending) { message = 'Wait for the city room to open before saving.'; break; }
          if (before.control.pending || runtime.cityDecisionPending || !['city-exploration', 'stable-exploration', 'safe-preparation', 'safe-continue'].includes(runtime.activity?.kind ?? '')) { message = 'Finish the current activity before saving.'; break; }
          if (runtime.auth.status === 'guest' && !options.steamConnected?.()) { panel = 'invitation'; message = ''; }
          else if (options.services?.available) { panel = 'none'; options.services.save(); }
          else message = 'Account saving is unavailable on this connection. This adventure remains in memory.';
          break;
        case 'review-slot':
          if (options.services?.review) { panel = 'none'; message = ''; options.services.review(); }
          break;
        case 'decline': declined = runtime.game?.adventureId ?? null; panel = 'none'; message = ''; break;
        case 'google': case 'github':
          if (options.services?.available) { declined = runtime.game?.adventureId ?? null; panel = 'none'; options.services.signIn(action); }
          else message = 'Provider sign-in is unavailable on this connection. Continue as guest to keep playing in this session.';
          break;
      }
      options.changed();
    },
    /** Call after a restore/logout/new lifecycle installation, alongside bus invalidation. */
    invalidate() { panel = 'none'; confirmation = null; declined = null; message = ''; },
  };
}

/** Native controls preserve their nodes and focus through status-only redraws. */
export function createTitlePanel(
  host: HTMLElement,
  act: (action: TitleAction) => void,
  introduction: string | { offer: string; reset: string } = 'Begin a physical investigation at the Arrival Lift.',
  steam = false,
) {
  const doc = host.ownerDocument, abort = new AbortController(), element = doc.createElement('section');
  element.className = 'nq-shell nq-menu'; element.setAttribute('aria-label', 'Adventure menu');
  const cover = doc.createElement('div'), art = doc.createElement('img');
  cover.className = 'nq-cover';
  art.src = import.meta.env.BASE_URL + 'guides/frontispiece.webp';
  art.width = 1024; art.height = 1536; art.alt = ''; art.draggable = false;
  // The firefly and the wires form one ornamental rule above the lettering.
  const svg = 'http://www.w3.org/2000/svg';
  const rule = doc.createElementNS(svg, 'svg'), wings = doc.createElementNS(svg, 'path');
  rule.setAttribute('aria-hidden', 'true'); rule.setAttribute('viewBox', '0 0 240 42');
  wings.setAttribute('d', [
    'M0 21H72l5 -5 5 5 -5 5 -5 -5 M158 21l5 -5 5 5 -5 5 -5 -5 H240 M28 25H66 M174 25H212',
    'M120 20C110 -2 79 0 93 13Q102 21 120 20C130 -2 161 0 147 13Q138 21 120 20',
    'M120 20Q95 19 96 29Q98 36 120 20Q142 36 144 29Q145 19 120 20 M98 9L120 20 142 9',
    'M116 23Q116 33 120 37Q124 33 124 23 M117 28H123 M118 33H122 M115 5Q120 8 120 18Q120 8 125 5',
    'M110 31l-4 5 M114 34l-2 6 M130 31l4 5 M126 34l2 6',
  ].join(' '));
  rule.append(wings);
  const heading = doc.createElement('h1'), quest = doc.createElement('span');
  heading.setAttribute('aria-label', 'Network Quest');
  quest.textContent = 'Quest'; heading.append('Network ', quest);
  const episode = doc.createElement('p');
  episode.textContent = 'The Underworld · Iron City';
  cover.append(art, rule, heading, episode);
  const subtitle = doc.createElement('p'), reset = doc.createElement('p');
  subtitle.className = 'nq-edition';
  subtitle.textContent = typeof introduction === 'string' ? introduction : introduction.offer;
  reset.textContent = typeof introduction === 'string' ? '' : introduction.reset;
  const identity = doc.createElement('p'), controls = doc.createElement('div'), message = doc.createElement('p'); controls.className = 'nq-shell-controls';
  message.setAttribute('aria-live', 'polite');
  const button = (label: string, action: TitleAction) => { const b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => act(action), { signal: abort.signal }); return b; };
  const newAdventure = button('New Adventure', 'new'), levelTwo = button('Start Level 2 · Iron City', 'level-two'), playLevelOne = button('Play Level 1 · The Underworld', 'play-level-one'), continueButton = button('Continue', 'continue'), save = button('Save', 'save');
  continueButton.setAttribute('aria-disabled', 'true'); continueButton.setAttribute('aria-describedby', 'continue-unavailable');
  const continueReason = doc.createElement('p'); continueReason.id = 'continue-unavailable';
  const review = button('Review account slot', 'review-slot');
  playLevelOne.hidden = true;
  controls.append(newAdventure, levelTwo, playLevelOne, continueButton, button('Settings', 'settings'), button('Credits', 'credits'), save, review);
  // The asynchronously resolved identity may wrap onto several lines.
  element.append(cover, controls, subtitle, reset, identity, continueReason, message);
  const panels = new Map<Exclude<TitlePanel, 'none'>, { element: HTMLElement; heading: HTMLHeadingElement }>();
  const makePanel = (key: Exclude<TitlePanel, 'none'>, name: string, paragraphs: readonly string[]) => {
    const section = doc.createElement('section'), title = doc.createElement('h2'); section.setAttribute('role', 'dialog'); section.setAttribute('aria-label', name); section.hidden = true;
    title.textContent = name; title.tabIndex = -1; section.append(title);
    for (const text of paragraphs) { const p = doc.createElement('p'); p.textContent = text; section.append(p); }
    panels.set(key, { element: section, heading: title }); element.append(section); return section;
  };
  const warning = makePanel('confirm-new', 'Start a new adventure?', [
    'Starting again clears this adventure and its unsaved notes from this tab. Cancel keeps everything as it is.',
    'A new adventure starts in memory. It does not replace an account save. A future replacement requires a separate review and confirmation. Autosave stays off.',
  ]);
  const recap = makePanel('level-two', 'Start Level 2 · Iron City', ['Where the story stands', ...levelTwoRecap, directJumpNote, laterLevelOneNote,
    'Starting Level 2 clears the current adventure and its unsaved notes from this tab. Cancel keeps everything as it is.']);
  recap.append(button('Begin at Threshold Customs', 'confirm-level-two'), button('Cancel', 'cancel'));
  const levelOne = makePanel('level-one', 'Play Level 1 · The Underworld?', [playLevelOneNote]);
  levelOne.append(button('Play Level 1 · The Underworld', 'confirm-play-level-one'), button('Cancel', 'cancel'));
  const summary = doc.createElement('p'); warning.append(summary, button('Start new adventure', 'confirm-new'), button('Cancel', 'cancel'));
  const invitation = makePanel('invitation', steam ? 'Steam save unavailable' : 'Sign in to save', steam ? ['There is no active Steam account for this session. You can keep exploring as a guest until you quit.'] : [
    'Sign in to save your adventure.', 'Google and GitHub are separate accounts. Your adventure stays in this tab while you sign in. Closing or reloading this tab loses unsaved guest progress.',
  ]);
  const providers: HTMLButtonElement[] = [];
  for (const [label, action] of [['Google', 'google'], ['GitHub', 'github']] as const) { const control = button(label, action); providers.push(control); if (!steam) invitation.append(control); }
  invitation.append(button('Continue as guest', 'decline'));
  const settings = makePanel('settings', 'Settings', [steam ? 'Use Save in the Game menu to write to the active Steam account’s slot on this device.' : 'Autosave is off until explicitly enabled for your account. Manual saves use one account slot.',
    'All dialogue is readable as text. Open Sound and reading for audio levels, replay, captions, text size and reduced motion. Native keyboard controls and browser zoom remain available.']);
  const presentationHost = doc.createElement('div');
  settings.append(button('Close settings', 'cancel'), presentationHost);
  const credits = makePanel('credits', 'Credits', []);
  credits.append(button('Close credits', 'cancel'));
  appendCredits(credits);
  host.append(element); let shown: TitlePanel = 'none', returnFocus: HTMLElement | null = null;
  element.addEventListener('keydown', event => {
    if (event.key === 'Escape' && shown !== 'none' && !event.repeat && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault(); act(shown === 'invitation' ? 'decline' : 'cancel');
    }
  }, { signal: abort.signal });
  return { element, presentationHost, render(view: TitleView, checkingSession = false, accountBusy = false) {
    element.dataset['adventure'] = String(view.hasAdventure);
    review.hidden = !view.cityVisit; playLevelOne.hidden = !view.directStart;
    cover.hidden = subtitle.hidden = reset.hidden = view.hasAdventure; save.hidden = !view.hasAdventure;
    continueButton.textContent = view.hasAdventure ? 'Restore Save' : 'Continue';
    continueButton.setAttribute('aria-disabled', String(!view.continueAvailable));
    // The recap captures a specific runtime for confirmation. Let the initial
    // account read settle before opening it, including a failed read as guest.
    for (const control of element.querySelectorAll('button')) {
      control.disabled = (checkingSession && control === levelTwo) || (accountBusy && control.textContent !== 'Settings');
    }
    // The connected guest's session notice is already in the live save status.
    const guestTitle = !steam && !view.hasAdventure && view.guest;
    identity.textContent = guestTitle && view.providersAvailable ? '' : view.guest ? 'Guest — progress is only in this session.' : view.identity;
    continueReason.textContent = steam
      ? view.continueAvailable ? 'Continue reads the active Steam account’s slot on this device.' : 'Continue needs an active Steam account and a save on this device.'
      : view.continueAvailable ? 'Continue reads your one account save. Loading warns before discarding the current adventure.'
      : guestTitle ? 'Sign in to review your account save.' : 'Sign in to review your account save. Guest progress exists only in this tab.';
    continueReason.hidden = guestTitle && !view.providersAvailable;
    for (const control of providers) control.setAttribute('aria-disabled', String(!view.providersAvailable));
    message.textContent = view.message || (checkingSession ? 'Checking sign-in before starting Level 2…' : '');
    summary.hidden = steam;
    summary.textContent = view.slot ? `Confirmed account save: ${view.slot.episodeId}; ${view.slot.roomId}; ${view.slot.savedAt}; outcome: ${view.slot.outcome ?? 'in progress'}.` : 'No account save has been loaded or replaced.';
    const previous = shown; shown = view.panel;
    for (const [key, panel] of panels) panel.element.hidden = key !== shown;
    if (shown !== 'none' && previous !== shown) { if (doc.activeElement instanceof HTMLElement) returnFocus = doc.activeElement; panels.get(shown)!.heading.focus(); }
    else if (shown === 'none' && previous !== 'none') {
      // An account response between pointer-down and release can rebuild the
      // frame and lose its remembered opener. Wait for it to lift inert.
      if (previous === 'confirm-new' && !view.hasAdventure) queueMicrotask(() => {
        if (doc.activeElement === doc.body || doc.activeElement?.closest('[hidden]')) newAdventure.focus();
      });
      else if (returnFocus?.isConnected) returnFocus.focus();
    }
  }, dispose() { abort.abort(); element.remove(); } };
}
