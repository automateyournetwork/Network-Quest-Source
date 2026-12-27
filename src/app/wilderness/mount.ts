// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { GuestContext, GuestObservation, GuestRoom, GuestTools, GuestVerb,
  GuestView } from './guest-room.ts';
import type { HintSource } from './hints.ts';
import { isDiagnosticRoom, showContentError } from './content-error.ts';
import type { QualifiedId } from '../../domain/types.ts';
import { fieldObservation, readFieldBook } from '../../state/wilderness/notebook.ts';
import type { PosternTrip } from '../../state/wilderness/postern.ts';
import { containWindowTab, isPlainShortcut, preventHeldActivation, readingSpace } from '../../ui/accessibility.ts';
import { notebookGuides } from '../../ui/guide-links.ts';
import { createActionBus } from '../../ui/action-bus.ts';
import { createAdventureFrame } from '../../ui/adventure-frame.ts';
import { keepFocusInView } from '../../ui/game-frame.ts';
import { createAppShell, type SemanticControl } from '../../ui/app-shell.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import './guest.css';
import type { HintRoom } from '../../state/wilderness/hints.ts';
import { illustrateChapter, type Chapter } from '../../ui/campaign-controls.ts';

const verbs = { walk: 'Walk to', look: 'Look at', talk: 'Talk to', use: 'Use' } as const;
const tools = ['inventory', 'notebook', 'compendium', 'party'] as const;
const titleCase = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const standardWindows = new Set([...tools.map(titleCase), 'Credits']);
type Target = { label: string; button: HTMLButtonElement; id: QualifiedId };
export type RoomTools = Readonly<Record<typeof tools[number], string>>;
export type ExerciseRoom = GuestRoom & { toolText?: RoomTools };
export interface FieldMenu {
  readonly status: string;
  readonly note: string;
  readonly wayBack?: string | null;
  onGameClose?(): void;
  readonly actions: readonly {
    kind?: 'roads' | 'credits' | 'crossing' | 'prices';
    destination?: Chapter;
    label: string;
    open(view: GuestView, opener: HTMLElement): void;
  }[];
}
type Visit = { room: ExerciseRoom; ctx: GuestContext; targets: Target[]; captions: string[]; hints?: () => HintSource };

const fieldNotes = {
  W01: {
    inventory: 'An unstamped NQ letter. Its outer envelope carries a MAC address. Inside, an IP address tells us who should get the letter in the end.',
    compendium: 'Gary the Gateway is a Galápagos tortoise. His two interfaces serve different links. He opens a frame before looking inside its packet.',
    party: 'The ARP Seal knows the neighbours on a single link. Talk to her at the counter. Atlas is following the roads on his antlers.',
  },
  W02: {
    inventory: 'The survey covers 10.20.0.0/24. Four families want cottages and the bridge needs two endpoints.',
    compendium: 'A prefix marks the start and size of a block. A longer prefix leaves fewer bits for addresses inside the fence.',
    party: 'Atlas offers to hold one end of the measuring tape. The bridge crew asks him to keep his antlers off the other end.',
  },
  W05: {
    inventory: 'Three petitioners bring packets. Trace each destination through the installed routes and check the envelope rack.',
    compendium: 'Professor Ribbit keeps the routing table. Fibber looks up a packet in the forwarding table. Adjacent Annie handles the local envelope.',
    party: 'The Identical Eels will take different paths when the table allows it. Ask which two hosts are sending and receiving.',
  },
} as const;

/** The diagnostic can switch between exercises. A connected expedition
 * supplies a single admitted room and delegates every journey to its host. */
export function mountGuestFieldwork(host: HTMLElement, rooms: readonly ExerciseRoom[], initial: ExerciseRoom,
  extras: GuestTools = {}, campaign?: FieldMenu) {
  const doc = host.ownerDocument;
  const div = () => doc.createElement('div');
  function text(message: string) {
    const p = doc.createElement('p');
    appendAddressText(p, message);
    return p;
  }
  function button(label: string, press: (opener: HTMLButtonElement, event: MouseEvent) => void) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = event => press(b, event);
    return b;
  }
  const menu = div(), sound = div(), saves = div(), statusBar = div(), adventure = div();
  adventure.className = 'nq-adventure-host';
  saves.append(statusBar);
  statusBar.className = 'nq-save';
  const saveStatus = text(campaign?.status ?? 'Guest');
  const saveNote = text(campaign?.note ?? 'This field trip stays here until you reload or leave.');
  // Keep one live explanation next to the register, including when a sign-in
  // changes or expires while this room stays mounted.
  saveStatus.setAttribute('aria-live', 'polite');
  saveStatus.setAttribute('data-nq-save', 'status');
  saveNote.setAttribute('data-nq-save', 'note');
  statusBar.append(saveStatus);
  if (!extras.register) statusBar.append(saveNote);
  const frame = createAdventureFrame(host, { adventure, menu, saves, sound, settings: div(),
    wayBack: campaign?.wayBack ?? null, onGameClose: () => campaign?.onGameClose?.() });
  const bus = createActionBus({ getContext: () => null });
  const shell = createAppShell(adventure, bus);
  const visual = div();
  if (campaign) {
    const views = div();
    views.setAttribute('data-room-views', '');
    visual.append(views);
  }
  frame.attach(shell, visual);
  // These targets are real controls. Scene offers the same actions without needing the picture.
  shell.presentationHost.removeAttribute('aria-hidden');
  const status = shell.element.querySelector<HTMLElement>('.nq-shell-status')!;
  const captionHost = status.parentElement!;
  const showCaption = (opener: HTMLElement) => open('Full caption', text(status.textContent ?? ''), opener);
  const expand = button('Read', showCaption);
  expand.className = 'nq-guest-expand';
  expand.hidden = true;
  frame.setCaptionReader(expand, showCaption);
  captionHost.append(expand);
  // Scene borrows the live line and returns it when the Atlas opens. Read
  // takes space beside the line. Set its visibility before measuring that
  // space, so a resize callback never changes the width it just read.
  function placeReader() {
    const hidden = status.parentElement !== captionHost || !status.querySelector('.nq-guest-line')?.textContent;
    if (expand.hidden !== hidden) expand.hidden = hidden;
  }
  const captionMoves = new MutationObserver(placeReader);
  captionMoves.observe(captionHost, { childList: true });
  captionMoves.observe(status, { childList: true });
  function fitCaption() {
    if (status.parentElement !== captionHost) return;
    if (!expand.hidden) {
      const height = parseFloat(getComputedStyle(status).lineHeight);
      const rows = Math.max(1, Math.round((status.clientHeight - 10) / height));
      status.style.setProperty('--guest-rows', String(rows));
    }
    shell.presentationHost.style.setProperty('--guest-speech', status.offsetHeight + 16 + 'px');
  }
  // At double text, clamping a line in mobile Safari can change its height
  // by a pixel. Apply the clamp outside the observer that measured the line.
  let captionFrame = 0;
  function scheduleCaption() {
    if (captionFrame) return;
    captionFrame = requestAnimationFrame(() => {
      captionFrame = 0;
      fitCaption();
    });
  }
  const notices = new ResizeObserver(scheduleCaption);
  notices.observe(status);
  function speak(line: string) {
    shell.announce(line);
    // Keep address groups selectable as written, even when a long caption reflows.
    const speech = doc.createElement('span');
    speech.className = 'nq-guest-line';
    appendAddressText(speech, line, 'nq-guest-address');
    status.replaceChildren(speech);
    status.scrollTop = 0;
    // Keep the reader in the same place when the next line happens to be short.
    placeReader();
    scheduleCaption();
  }
  frame.element.addEventListener('keydown', preventHeldActivation, { capture: true });
  // Firefox can stop scrolling as soon as the label shows. Keep the entire
  // keyboard focus ring in the warning, without moving a touch confirmation.
  frame.element.addEventListener('focusin', event => {
    const target = event.target;
    if (target instanceof HTMLButtonElement &&
        target.matches(':is(.nq-accord-warning, .nq-harbor-warning) button:focus-visible')) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  });
  // A diagnostic history and the independent guest each keep their own mounted
  // scenes, attempts, assistance and notebook. The shared frame stays in place.
  function fieldwork(trip: PosternTrip | null) {
    return { trip, entries: [] as GuestObservation[], journal: { text: '' },
      visits: new Map<HintRoom, Visit>(), hints: extras.hints?.() };
  }
  const guest = fieldwork(null);
  const trips = new Map<string, typeof guest>();
  let field = guest;
  let suspended: { room: Visit; verb: GuestVerb } | undefined;
  let current: Visit, verb: GuestVerb = 'look';
  const askHint = (opener: HTMLElement, event?: MouseEvent) => field.hints?.(opener, current.hints?.(), event);
  const view = (): GuestView => ({ room: current.room.id, ctx: current.ctx,
    entries: field.entries.slice(), visited: [...field.visits.keys()] });

  // Native modality keeps a reading pane separate from the frame's own menus.
  const reader = doc.createElement('dialog');
  reader.className = 'nq-guest-reader';
  frame.element.append(reader);
  let closed: (() => void) | undefined;
  let back: HTMLElement | undefined;
  let dismiss = close;
  function close() {
    if (!reader.open) return;
    const finish = closed, returnTo = back;
    dismiss = close;
    closed = back = undefined;
    reader.close();
    reader.replaceChildren();
    finish?.();
    if (returnTo?.isConnected && !returnTo.closest('[hidden],[inert]')) returnTo.focus();
  }
  reader.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  reader.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isPlainShortcut(event)) { event.preventDefault(); dismiss(); }
    else containWindowTab(event, reader);
  });
  function closeFrame() {
    frame.element.querySelector<HTMLButtonElement>('.nq-frame-window.nq-window-active .nq-window-close')?.click();
  }
  function open(title: string, contents: HTMLElement, opener?: HTMLElement, onClose?: () => void, withHints = false,
    requestClose = close) {
    const origin = back ?? (doc.activeElement instanceof HTMLElement ? doc.activeElement : undefined);
    close();
    closeFrame();
    back = opener?.isConnected && !opener.closest('[hidden]') ? opener : origin;
    closed = onClose;
    dismiss = requestClose;
    const heading = doc.createElement('h2'), bar = div();
    heading.textContent = title;
    heading.tabIndex = -1;
    // Shared tools keep the City window and close convention. Encounters
    // retain the wider workbench and their explicit return to the room.
    const tool = !!campaign && standardWindows.has(title);
    reader.classList.toggle('nq-expedition-tool', tool);
    const leave = button(tool ? 'Close' : 'Back to room', dismiss);
    if (tool) leave.setAttribute('aria-label', 'Close ' + title);
    leave.setAttribute('aria-keyshortcuts', 'Escape');
    bar.className = 'nq-guest-reader-bar';
    bar.append(heading);
    if (campaign && title === 'Notebook') bar.append(notebookGuides(reader, 'spec007:' + current.room.id));
    bar.append(leave);
    if (withHints && field.hints && current.hints) bar.append(button('Ask for a hint', askHint));
    reader.setAttribute('aria-label', title);
    // Orca skips the controls between labels when reading the whole window.
    const fields = '.nq-log-fields > fieldset, .nq-log-fields label, .nq-harbor-fields > label, .nq-harbor-fields ~ p';
    for (const field of contents.querySelectorAll(fields)) {
      if (!field.previousElementSibling?.classList.contains('nq-reading-space')) field.before(readingSpace(doc));
    }
    reader.append(bar, contents);
    reader.showModal();
    reader.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }

  const narrow = doc.defaultView!.matchMedia('(max-width: 42rem)');
  function resize() {
    refresh();
    frame.sync('spec007:' + current.room.id);
  }
  narrow.addEventListener('change', resize);
  function refresh() {
    const controls: SemanticControl[] = (Object.keys(verbs) as GuestVerb[]).map(id => ({
      id, label: titleCase(id), action: { kind: 'select-verb', verb: id }, pressed: verb === id,
    }));
    for (const panel of tools) controls.push({ id: panel, label: titleCase(panel), action: { kind: 'open-panel', panel } });
    const objects = current.targets.filter(target => target.button.isConnected && !target.button.closest('[hidden]'))
      .map(({ label, button, id }) => {
        const name = verbs[verb] + ' ' + label;
        if (button.getAttribute('aria-label') !== name) {
          // W21 paints the verb separately. Keep all projected prop hits
          // attached to the same button when switching verbs.
          if (button.classList.contains('w21-pin')) button.dataset['verb'] = verbs[verb];
          else {
            const caption = doc.createElement('span');
            caption.textContent = name;
            button.replaceChildren(caption);
          }
          button.setAttribute('aria-label', name);
        }
        return { id, label, description: '', actions: [{ id, label: name,
          action: { kind: 'interact' as const, targetId: id, verb, itemId: null } }] };
      });
    const book = readFieldBook([...field.visits.keys()].filter(isDiagnosticRoom), field.entries);
    shell.render({
      context: null, title: current.room.title,
      // The shared live status already carries the last line of dialogue.
      // Keep the stop and selected verb visible when the artwork is hidden.
      description: campaign ? current.room.id + ' · ' + current.room.title + ' · ' + titleCase(verb)
        : current.captions.at(-1) ?? '', presentationStatus: '',
      controls, objects,
      evidence: book.history.map(({ entry, current, proof, number }) => ({
        id: 'reading-' + number, label: entry.room + ' · Attempt ' + entry.attempt + ' · ' + entry.observer, text: entry.caption,
        source: [entry.family.toUpperCase(), entry.profile, entry.configuration, proof].filter(Boolean).join(' · '),
        freshness: current ? 'current' : 'stale',
      })),
      captions: current.captions.map((text, i) => ({ id: 'speech-' + i, text })),
    });
    // The detached guest uses the same reading in Evidence, the caption
    // history and the scene description. Leave the shared frame untouched.
    const lines = '.nq-shell-evidence li > p:first-of-type, .nq-shell-captions li, .nq-shell-description';
    for (const item of frame.element.querySelectorAll<HTMLElement>(lines)) {
      if (item.childElementCount || !item.textContent?.match(/(?:\d+\.){3}|(?:[\da-f]{2}:){5}/i)) continue;
      const line = item.textContent;
      item.replaceChildren();
      appendAddressText(item, line);
    }
    // Orca skips the text of a focusable heading with an overriding label.
    // Keep the full room name in the heading. Only shorten the painted sign.
    const title = shell.element.querySelector('h1')!;
    if (narrow.matches && current.room.compactTitle) title.dataset['sign'] = current.room.compactTitle;
    else delete title.dataset['sign'];
  }

  function visit(id: HintRoom, crossing = false) {
    close();
    closeFrame();
    const room = rooms.find(item => item.id === id);
    if (!room) {
      if (!crossing) current.ctx.say('That road is outside this field trip. Choose a stop in Game.');
      return false;
    }
    const { trip, visits, entries } = field;
    const existing = visits.get(id);
    let blocked = false;
    if (!existing) {
      const stage = div(), targets: Target[] = [], captions: string[] = [];
      stage.className = 'nq-guest-stage';
      stage.dataset['room'] = id;
      keepFocusInView(stage);
      const ctx: GuestContext = { doc, stage, open, close, visit, canVisit: room => rooms.some(other => other.id === room),
        ...(trip && { origin: trip.origin, arrivingFrame: trip.frame }),
        bindHints(read) { if (current.ctx === ctx) current.hints = read; },
        target(label, act) {
          const b = button(verbs[verb] + ' ' + label, opener => {
            if (current.ctx !== ctx || !stage.contains(opener)) return;
            act(verb, opener);
            refresh();
          });
          b.className = 'nq-guest-target';
          targets.push({ id: ('spec007:' + id + '.target-' + targets.length) as QualifiedId, label, button: b });
          return b;
        },
        say(line) {
          if (current.ctx !== ctx) return;
          if (captions.at(-1) !== line) captions.push(line);
          speak(line);
          refresh();
        },
        record(entry, observation) {
          if (current.ctx !== ctx) return;
          if (!isDiagnosticRoom(id)) return;
          const record = fieldObservation(id, entry, observation);
          entries.push(record);
          extras.onRecord?.(record);
          refresh();
        },
        error(retry) {
          if (current.ctx !== ctx) return;
          // Retry an unopened stop through visit so it earns a page only on success.
          // Later errors retry the room's pending action against the original draft.
          blocked = !visits.has(id);
          // The door handles a failed crossing from the original guest scene.
          if (blocked && crossing) return;
          if (blocked) speak('Paused');
          (extras.error ?? showContentError)(view(), blocked ? () => visit(id) : retry);
        },
      };
      current = { room, ctx, targets, captions };
    } else current = existing;
    bus.invalidate();
    verb = 'look';
    shell.presentationHost.replaceChildren(current.ctx.stage);
    if (!existing) {
      room.mount(current.ctx);
      if (!blocked) visits.set(room.id, current);
    } else speak(current.captions.at(-1) ?? '');
    refresh();
    frame.sync('spec007:' + id, null, true);
    if (blocked) return false;
    shell.element.querySelector<HTMLElement>('h1')!.focus({ preventScroll: true });
    extras.onVisit?.(view());
    return true;
  }

  function resume() {
    if (!suspended) return;
    close();
    field = guest;
    current = suspended.room;
    verb = suspended.verb;
    suspended = undefined;
    bus.invalidate();
    shell.presentationHost.replaceChildren(current.ctx.stage);
    speak(current.captions.at(-1) ?? 'Paused');
    refresh();
    frame.sync('spec007:' + current.room.id);
  }

  function cross(trip: PosternTrip) {
    if (field !== guest) return false;
    const key = [trip.adventureId, trip.runId, trip.verdictId, trip.leadId].join('/');
    suspended = { room: current, verb };
    field = trips.get(key) ?? fieldwork(trip);
    if (!visit('W01', true)) { resume(); return false; }
    trips.set(key, field);
    return true;
  }

  function showTool(name: string) {
    const { entries, journal, hints, trip } = field;
    const clues = current.room.toolText ?? (isDiagnosticRoom(current.room.id) ? fieldNotes[current.room.id] : null);
    const opener = shell.element.querySelector<HTMLButtonElement>(`.nq-shell-controls [data-emblem="${name}"]`)?.closest('button');
    if (!opener) return;
    if (name === 'party' && extras.party) {
      extras.party(view(), opener);
      return;
    }
    if (name === 'notebook' && extras.notebook) {
      extras.notebook(view(), opener, { journal, caption: current.captions.at(-1) ?? '',
        ...(hints && { askHint }), ...(current.hints && { question: current.hints() }) });
      return;
    }
    const pane = div();
    if (name === 'notebook') {
      pane.append(text(current.room.title), text(current.captions.at(-1) ?? ''));
      if (current.room.toolText) pane.append(text(current.room.toolText.notebook));
      for (const entry of entries) pane.append(text(entry.room + ' · Attempt ' + entry.attempt + ' · ' + entry.caption));
      if (hints) pane.append(button('Ask for a hint', askHint));
    } else if (name === 'inventory' && extras.inventory) {
      extras.inventory(view(), pane, clues?.inventory ?? current.room.title);
    } else if (name === 'inventory' && current.room.id === 'W01'
      && readFieldBook(['W01'], entries).pages[0]?.proof === 'spec007:O01') {
      pane.append(text('Gary sent the NQ letter. Your field copy lets you compare both envelopes at his counter.'));
    } else if (name === 'inventory' && current.room.id === 'W01' && trip) {
      pane.append(text('The NQ letter from C12. Your receipt ends at Gary’s gate. The onward route is still open to question.'));
    } else if (name === 'inventory' || name === 'compendium' || name === 'party') {
      pane.append(text(clues?.[name] ?? current.room.title));
      if (name === 'compendium') extras.compendium?.(view(), pane);
    }
    open(titleCase(name), pane, opener);
  }
  for (const kind of ['select-verb', 'open-panel', 'interact'] as const) {
    bus.register(kind, ({ input }) => ({ status: 'ready', commit() {
      if (input.kind === 'select-verb') {
        verb = input.verb;
        refresh();
        const direction = verb === 'walk' && campaign
          ? 'Choose a stop here, or open Scene for exits and the Atlas.'
          : current.captions.at(-1) ?? '';
        speak(titleCase(verb) + ' selected. ' + direction);
      } else if (input.kind === 'open-panel') showTool(input.panel);
      else if (input.kind === 'interact') {
        const target = current.targets.find(t => t.id === input.targetId);
        if (target && input.verb === verb) {
          closeFrame();
          target.button.focus();
          target.button.click();
        }
      }
      return { status: 'handled' };
    } }));
  }
  const gameButton = frame.element.querySelector<HTMLButtonElement>('.nq-game-chrome button:last-of-type')!;
  if (campaign) {
    menu.className = 'nq-expedition-menu';
    const settings = button('Settings', opener => frame.open('sound', opener));
    settings.setAttribute('aria-haspopup', 'dialog');
    for (const action of campaign.actions) {
      const control = button(action.label, opener => {
        if (!opener.isConnected || opener.closest('[hidden],[inert]') || reader.open) return;
        if (action.kind === 'crossing' || action.kind === 'prices') {
          action.open(view(), opener);
          return;
        }
        closeFrame();
        action.open(view(), gameButton);
      });
      if (action.kind === 'prices') control.setAttribute('aria-haspopup', 'dialog');
      if (action.destination) illustrateChapter(control, action.destination);
      if (action.kind === 'roads') {
        // Take the same checked route from Scene and Game. Closing the Atlas
        // must return to the visible Scene key, not its now hidden child.
        const scene = frame.element.querySelector<HTMLButtonElement>('.nq-frame-tools button')!;
        const exit = button(action.label, opener => {
          if (opener.closest('[hidden],[inert]') || reader.open) return;
          closeFrame();
          action.open(view(), scene);
        });
        exit.setAttribute('aria-haspopup', 'dialog');
        visual.prepend(exit);
      }
      if (action.kind === 'credits') menu.append(settings, frame.controlsButton);
      menu.append(control);
    }
  } else {
    menu.append(text('Choose a guest exercise. Changing stops keeps your fieldwork in this tab.'));
    for (const room of rooms) menu.append(button(room.id + ' · ' + room.title, () => visit(room.id)));
  }
  if (guest.hints) menu.append(button('Ask for a hint', (_, event) => { closeFrame(); askHint(gameButton, event); }));
  if (extras.door) menu.append(button('Postern door', () => {
    closeFrame();
    extras.door?.(view(), gameButton, { trip: field.trip, cross, resume });
  }));
  if (extras.register) {
    const register = button('Expedition register', control => {
      if (!control.isConnected || control.closest('[hidden],[inert]') || reader.open) return;
      closeFrame();
      extras.register?.(view(), gameButton);
    });
    register.setAttribute('aria-haspopup', 'dialog');
    saveNote.className = 'nq-register-help';
    saveNote.id = 'nq-register-help';
    register.setAttribute('aria-describedby', saveNote.id);
    menu.append(register, saveNote);
  }
  // The isolated diagnostics have no published books.
  if (!campaign) for (const nav of frame.element.querySelectorAll('.nq-guide-links')) {
    nav.replaceWith(text('Select Walk, Look, Talk or Use, then choose a named target. Scene lists the same targets. Evidence keeps observations and dialogue. Press Escape to return.'));
  }
  const scale = doc.createElement('select');
  scale.setAttribute('aria-label', 'Text size');
  for (const percent of [100, 125, 150, 175, 200]) scale.add(new Option(percent + '%', String(percent)));
  scale.onchange = () => {
    frame.element.style.fontSize = scale.value + '%';
    fitCaption(); // Offer the full caption with the same change, before the next frame.
  };
  const reading = doc.createElement('label');
  reading.append('Text size ', scale);
  if (campaign) {
    sound.className = 'nq-media nq-expedition-settings';
    sound.append(text('Dialogue and packet readings are always in print.'));
    sound.append(text('For account settings, choose Game, Return to title, then Settings. Game opens the Expedition register. It shows whether you can save or restore here.'));
  } else sound.append(reading, text('All speech is printed. This guest exercise is silent. The packet ride starts paused and follows your system motion setting.'));
  visit(initial.id);
  function dispose() {
    // Do not restore focus into a room that is being replaced.
    frame.element.inert = true;
    close();
    narrow.removeEventListener('change', resize);
    captionMoves.disconnect();
    notices.disconnect();
    cancelAnimationFrame(captionFrame);
    bus.dispose();
    shell.dispose();
    frame.dispose();
  }
  // A replay can fully mount a room off screen, then attach its native
  // controls and announce the actual room only after the transition succeeds.
  return Object.assign(dispose, { activate() {
    refresh();
    frame.sync('spec007:' + current.room.id, null, true);
    shell.element.querySelector<HTMLElement>('h1')!.focus({ preventScroll: true });
  } });
}
