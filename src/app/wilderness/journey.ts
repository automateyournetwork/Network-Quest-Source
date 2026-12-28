// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { RuntimeState } from '../../state/types.ts';
import { createExpeditionScore } from '../../presentation/wilderness/music/score.ts';
import { appendFaces, withPortraits } from '../../presentation/wilderness/portraits.ts';
import { createRegionCards } from '../../presentation/wilderness/regions.ts';
import { createRoomSound } from '../../presentation/wilderness/sound/room.ts';
import { withVoices } from '../../presentation/wilderness/sound/voice.ts';
import { campaignRoomAccess, createWildernessAccess } from '../../state/wilderness/access.ts';
import type { WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { createDiscoveryJournal } from '../../state/wilderness/discoveries.ts';
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { inspectRoads, wildernessMap } from '../../state/wilderness/gates.ts';
import { createWildernessParty, partyArrival } from '../../state/wilderness/party.ts';
import { inspectDeadLetter, preparePostern, preparePosternReturn } from '../../state/wilderness/postern.ts';
import { worldLocation } from '../../state/wilderness/run.ts';
import type { TravelDestination, TravelRequest, TravelSource } from '../../state/wilderness/transition.ts';
import { createWildernessAtlas } from '../../ui/wilderness/atlas.ts';
import { showWildernessItems } from '../../ui/wilderness/items.ts';
import { showNewItems } from '../../ui/wilderness/item-pictures.ts';
import { openWildernessParty } from '../../ui/wilderness/party.ts';
import { withPlates } from '../../ui/wilderness/plates.ts';
import { createIntroductionRuntime } from '../adventure.ts';
import { appendCredits } from '../../ui/credits.ts';
import { earlierRuntime, readAdventure } from './bridge.ts';
import { createCampaignNotebook } from './campaign-notebook.ts';
import { appendDiscoveries, withDiscoveries } from './discoveries.ts';
import { prepareWildernessResume, wildernessStart } from './entry.ts';
import { openGuestRegister, stageGuestRestart } from './expedition.ts';
import type { GuestView } from './guest-room.ts';
import type { Expedition, Page } from './launcher.ts';
import { mountGuestFieldwork, type ExerciseRoom, type FieldMenu } from './mount.ts';
import { cityStatus, wildernessWayBack } from './resume.ts';
import { loadRoom, loadedRoom } from './rooms.ts';
import { roomName, tour } from './tour.ts';

const register = 'Expedition register';
const roadsLabel = 'Walk or use the Atlas';
const cityDesk = 'spec002:C12';
const postern = 'spec007:W01';
const guestNote = 'This expedition stays in this tab. Reloading or closing the tab loses unsaved progress. Your save slot will not change.';
const priorLabel = 'Resume earlier adventure';
const first = () => ({ runId: crypto.randomUUID(), segmentId: crypto.randomUUID() });
type Scene = ReturnType<typeof stageGuestRestart>;
type Status = Page['status'];

/** One lifetime for an offered trip and the rooms it successfully installs.
 * A dismissed offer, discarded scene or stale import never owns the adventure. */
function journey(app: Expedition, initial: TravelSource) {
  const { root, rights, registry } = app;
  let source = initial;
  let active = false;
  let retire: (() => void) | undefined;
  let cancelDeparture: (() => void) | undefined;
  let music: ReturnType<typeof createExpeditionScore> | undefined;
  let cards: ReturnType<typeof createRegionCards> | undefined;
  let sound: ReturnType<typeof createRoomSound> | undefined;
  let arming: { readonly welcome: boolean } | undefined;
  const current = () => source;
  const verdict = () => source.snapshot?.episodes.spec007.activeRun?.activeSegment.choices['spec007:EW-B2']?.option ?? null;
  const access = createWildernessAccess(current, rights);
  const host: FieldworkHost = {
    current: () => active ? source.snapshot : null, access,
    replace(expected, next) {
      if (!active || source.snapshot !== expected || !access.play) return false;
      source = { snapshot: next, activity: next.episodes.spec007.activeRun!.safeState };
      app.update(next);
      music?.signed(verdict());
      showNewItems(root, expected.episodes.spec007.collection.itemIds, next.episodes.spec007.collection.itemIds);
      return true;
    },
  };
  function dispose() {
    active = false;
    cancelDeparture?.();
    music?.dispose();
    music = undefined;
    cards?.dispose();
    cards = undefined;
    sound?.dispose();
    sound = undefined;
    retire?.();
    retire = undefined;
    root.replaceChildren();
  }
  function stage(candidate: WildernessSnapshot, destination: TravelDestination, restoring = false) {
    // Resume the exact saved party. Only a new arrival can invite a companion.
    const snapshot = restoring ? candidate : partyArrival(candidate);
    if (!snapshot || !loadedRoom(destination.roomId)) return null;
    return stageGuestRestart(snapshot, destination, { root, host, rights, mount, publish(discard) {
      const fresh = !source.snapshot;
      retire?.();
      retire = discard;
      source = { snapshot, activity: destination.activity };
      if (!active) {
        active = true;
        music = createExpeditionScore(root.ownerDocument);
        cards = createRegionCards(root.ownerDocument, initial.snapshot?.episodes.spec007.activeRun?.roomId);
        sound = withVoices(createRoomSound(root.ownerDocument, app.roomMix), root.ownerDocument);
        const { applySettings } = music, room = sound;
        app.started(dispose, values => { applySettings(values); room.applySettings(values); });
        app.enter(snapshot, fresh);
      } else app.update(snapshot);
    } });
  }
  async function travel(request: TravelRequest, signal: AbortSignal, status: Status) {
    if (signal.aborted || (!active && !app.current())) { status('Your adventure changed. Open the register again.'); return; }
    const trip = access.travel.begin(request);
    if (!trip.ok) { status(trip.message); return; }
    arming = !active && ['start', 'postern', 'resume', 'dead-letter', 'atlas'].includes(request.kind)
      ? { welcome: request.kind === 'start' || request.kind === 'postern' } : undefined;
    const { roomId } = trip.destination;
    status('Loading ' + roomId.slice(-3) + '…', true);
    const cancel = () => { trip.finish('cancelled'); };
    signal.addEventListener('abort', cancel, { once: true });
    let scene: Scene = null;
    let earlier: RuntimeState | null = null;
    try {
      if (roomId.startsWith('spec007:')) {
        await loadRoom(roomId);
        if (!signal.aborted) scene = trip.stage((image, destination) =>
          stage(image, destination, request.kind === 'resume' && !!app.account?.isBound())) ?? null;
      } else {
        if (roomId.startsWith('spec002:')) await app.prepareCity();
        if (!signal.aborted) earlier = trip.stage(image => earlierRuntime(app.runtime(), image)) ?? null;
      }
    } catch { /* A failed import or detached mount leaves the origin in place. */ }
    signal.removeEventListener('abort', cancel);
    if (signal.aborted) { scene?.discard(); return; }
    const valid = active ? app.runtime().wilderness === source.snapshot && !app.busy() : app.current();
    const result = trip.finish(!valid ? 'cancelled' : earlier ? trip.destination : scene?.destination ?? 'failed');
    if (!result.ok) { scene?.discard(); status(result.message); return; }
    if (earlier) app.leave(earlier);
    else if (!scene?.install()) status('The room did not open. Keep this adventure and try again.');
  }

  // Keep the route and focus in the window which offered it. A fast load
  // should never announce a second dialog on the way to the new room.
  function depart(trigger: HTMLElement, request: TravelRequest) {
    if (!active || !trigger.isConnected || trigger.getAttribute('aria-disabled') === 'true') return;
    cancelDeparture?.();
    const controller = new AbortController();
    const doc = trigger.ownerDocument;
    const pane = doc.createElement('div'), message = doc.createElement('p');
    const sheet = trigger.closest<HTMLElement>('dialog, [role="dialog"]');
    const originalScroll = sheet?.scrollTop ?? 0;
    let reveal = 0;
    message.setAttribute('role', 'status');
    pane.className = 'nq-departure';
    pane.append(message);
    const cancel = action(pane, 'Cancel travel', () => {
      clear();
      if (sheet) sheet.scrollTop = originalScroll;
      trigger.focus();
    });
    const retry = action(pane, 'Retry', () => { trigger.focus(); start(); });
    function clear() {
      controller.abort();
      cancelAnimationFrame(reveal);
      trigger.removeAttribute('aria-disabled');
      pane.remove();
      if (cancelDeparture === clear) cancelDeparture = undefined;
    }
    function start() {
      void travel(request, controller.signal, (text, loading) => {
        if (controller.signal.aborted) return;
        if (loading) trigger.setAttribute('aria-disabled', 'true');
        else trigger.removeAttribute('aria-disabled');
        message.textContent = text;
        retry.hidden = !!loading;
        cancel.hidden = !loading;
        // In a shallow window, reveal the action below the row. Stop at the
        // sticky header so the selected destination never scrolls behind it.
        cancelAnimationFrame(reveal);
        reveal = requestAnimationFrame(() => {
          if (!sheet || !pane.isConnected || !sheet.contains(doc.activeElement)) return;
          const bounds = sheet.getBoundingClientRect();
          const top = sheet.firstElementChild?.getBoundingClientRect().bottom ?? bounds.top;
          const room = trigger.getBoundingClientRect().top - top - 6;
          const needed = pane.getBoundingClientRect().bottom - bounds.bottom + 6;
          if (room > 0 && needed > 0) sheet.scrollTop += Math.min(room, needed);
        });
      });
    }
    cancelDeparture = clear;
    // In Game the three chapter pictures form one row. Inserting a message
    // between them would move the focused card under the pointer.
    const chapters = trigger.parentElement?.querySelectorAll(':scope > button[data-chapter]');
    const anchor = chapters?.length ? chapters[chapters.length - 1]! : trigger;
    anchor.after(pane);
    start();
  }

  function roads({ ctx }: GuestView, opener: HTMLElement) {
    if (!active || !source.snapshot) return;
    const run = source.snapshot.episodes.spec007.activeRun!;
    const { roomId, rooms } = inspectRoads(run);
    const pane = ctx.doc.createElement('div');
    pane.className = 'nq-walk';
    function line(text: string) {
      const p = ctx.doc.createElement('p');
      p.textContent = text;
      pane.append(p);
    }
    const { proofs, choices } = run.activeSegment;
    const completed = rooms.filter(({ roomId: id }) => id === 'spec007:W24'
      ? !!choices['spec007:EW-B2'] : Object.hasOwn(proofs, wildernessMap.room(id)!.objectiveId));
    line(roomName(roomId));
    line('Completed puzzles · ' + (completed.map(r => roomName(r.roomId)).join(', ') || 'No completed puzzles yet'));
    line('Leaving a room clears unfinished work. Completed puzzles travel with you.');
    line(app.account?.status().note ?? guestNote);
    function stop(id: string, name: string, request: TravelRequest) {
      if (campaignRoomAccess(id, rights()) === 'scenic') {
        action(pane, 'Visit ' + name + ' · Scenic tour', () => tour(ctx, opener, access, rights, id, roomId.slice(-3), app.openPrices));
      } else {
        const trigger = action(pane, (id === cityDesk ? 'Return to ' : 'Walk to ') + name, () => depart(trigger, request));
      }
    }
    for (const exit of rooms.find(place => place.roomId === roomId)!.exits) {
      if (!exit.gate.open) line(roomName(exit.roomId) + ' · ' + exit.gate.message);
      else stop(exit.roomId, roomName(exit.roomId), { kind: 'walk', roomId: exit.roomId });
    }
    const city = cityStatus(source.snapshot);
    if (roomId === postern) {
      const gate = preparePosternReturn(source.snapshot, source.activity);
      if (gate.ok) stop(cityDesk, 'C12 · Wilderness Postern', { kind: 'return' });
      else line(gate.reason === 'anchor' && city.kind === 'filed' && !city.detour ? gate.message : city.message);
    }
    let staged: Scene = null;
    const atlas = createWildernessAtlas(ctx.doc, {
      travel: access.travel, current,
      posternNote: city.kind === 'filed' ? city.detour : city.message,
      async load(to, signal, prepare) {
        await loadRoom(to.roomId);
        if (signal.aborted) return 'failed';
        staged = prepare(stage) ?? null;
        signal.addEventListener('abort', () => { staged?.discard(); staged = null; }, { once: true });
        return staged?.destination ?? 'failed';
      },
      install() {
        const ready = staged;
        staged = null;
        ready?.install();
      },
    });
    pane.append(atlas.element);
    ctx.open(roadsLabel, pane, opener, () => { cancelDeparture?.(); atlas.dispose(); });
  }

  async function review({ ctx }: GuestView, opener: HTMLElement) {
    if (!active || !source.snapshot) return;
    const expected = source.snapshot;
    // The register offers both returns after a run's first accord. Load their
    // rooms by the same rule, because a resumed visit may have neither yet.
    const run = expected.episodes.spec007.activeRun;
    if (access.canReplay && (run?.archivedSegments[0] ?? run?.activeSegment)?.choices['spec007:EW-B1']) {
      const note = ctx.doc.createElement('p');
      note.textContent = 'Checking the return routes…';
      ctx.open(register, note, opener);
      try { await Promise.all([loadRoom(postern), loadRoom('spec007:W09')]); }
      catch { note.textContent = 'The return routes did not load. Close the register and try again.'; return; }
      if (!active || !note.isConnected || expected !== source.snapshot) return;
    }
    openGuestRegister(ctx, opener, { current, rights, access, stage }, app.account);
  }

  function mount(container: HTMLElement, field: FieldworkHost, roomId: string,
    fail: (view?: GuestView, retry?: () => void) => void) {
    const stop = loadedRoom(roomId)!;
    const image = field.current()!;
    const notebook = createCampaignNotebook(field, stop.toolText?.notebook);
    const party = createWildernessParty(notebook.field, 'preserve');
    const journal = createDiscoveryJournal(party.field);
    let disposeRoom: (() => void) | undefined;
    const room: ExerciseRoom = { id: stop.id, compactTitle: stop.compactTitle, title: wildernessMap.room(roomId)!.name,
      ...(stop.toolText && { toolText: stop.toolText }),
      mount(ctx) {
        ctx = withPlates(ctx, field, roomId);
        // Review the binding at the moment of signing, including first saves made in this room.
        const accord = app.account?.accord;
        try { disposeRoom = withDiscoveries(ctx, journal, scene => stop.play(withPortraits(scene, stop.id), journal.field, accord)); }
        catch { fail(); }
      } };
    const actions: FieldMenu['actions'][number][] = [];
    function earlier(label: string, request: TravelRequest) {
      const episode = request.kind === 'earlier' ? request.level : image.episodes.spec007.earlierEpisodeId;
      actions.push({ kind: 'crossing', label, destination: episode === 'spec001' ? 'R' : 'C',
        open: (_, opener) => depart(opener, request) });
    }
    if (image.episodes.spec007.entry || image.entry) earlier('Play Level 1 · The Underworld', { kind: 'earlier', registry, level: 'spec001' });
    if (image.episodes.spec007.entry) earlier('Play Level 2 · Iron City', { kind: 'earlier', registry, level: 'spec002' });
    if (!image.episodes.spec007.entry) earlier(priorLabel, { kind: 'resume-earlier' });
    actions.push({ kind: 'roads', destination: 'W', label: roadsLabel, open: roads });
    actions.push({ kind: 'credits', label: 'Credits', open: ({ ctx }, opener) => {
      const pane = ctx.doc.createElement('div');
      appendCredits(pane);
      ctx.open('Credits', pane, opener);
    } });
    if (app.openPrices) actions.push({ kind: 'prices', label: 'Level access and prices', open: (_, opener) => app.openPrices?.(opener) });
    actions.push({ label: 'Return to title', open() { if (active && !access.travel.pending) app.leave(); } });
    const line = app.account?.status() ?? { status: 'Unsaved changes', note: guestNote };
    const cleanup = mountGuestFieldwork(container, [room], room, {
      inventory: (_, pane, clue) => showWildernessItems(pane, party.inventory(), clue),
      compendium: (_, pane) => { appendFaces(pane, stop.id); appendDiscoveries(pane, journal); },
      party: ({ ctx }, opener) => openWildernessParty(ctx, opener, party),
      ...notebook.tools, error: fail, register: review,
    }, { status: line.status, note: line.note, actions, wayBack: wildernessWayBack(image),
      onGameClose: () => cancelDeparture?.() });
    // The status line follows the account: signed in, saved, unsaved or this tab only.
    let unsubscribe: (() => void) | undefined;
    const showStatus = () => {
      const next = app.account?.status();
      if (!next) return;
      for (const [name, value] of [['status', next.status], ['note', next.note]] as const) {
        for (const line of root.querySelectorAll<HTMLElement>('[data-nq-save="' + name + '"]')) {
          if (line.textContent !== value) line.textContent = value;
        }
      }
    };
    return {
      activate() {
        unsubscribe = app.account?.subscribe(showStatus);
        showStatus();
        app.render();
        cleanup.activate();
        const settings = root.querySelector<HTMLElement>('.nq-expedition-settings');
        if (settings) music?.arrive(settings, roomId, verdict());
        const place = root.querySelector<HTMLElement>('.nq-guest-stage');
        if (place) cards?.arrive(place, roomId);
        if (settings && place) sound?.arrive(settings, place, roomId);
        if (arming) { const asked = arming; arming = undefined; music?.begin(); sound?.begin(asked); }
      },
      discard() { unsubscribe?.(); disposeRoom?.(); journal.dispose(); party.dispose(); notebook.dispose(); cleanup(); },
    };
  }
  return travel;
}

function action(pane: HTMLElement, label: string, press: () => void) {
  const button = pane.ownerDocument.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.onclick = press;
  pane.append(button);
  return button;
}

export function offerJourney(app: Expedition, page: Page, options: { readonly resume?: boolean } = {}) {
  const runtime = app.runtime();
  const image = readAdventure(runtime, app.city());
  const here = image && worldLocation(image);
  const launch = (source: TravelSource) => {
    const travel = journey(app, source);
    return (label: string, request: TravelRequest, now = false) => {
      page.action(label, () => { void travel(request, page.signal, page.status); });
      // A restored save opens straight into its room. The button stays for a retry.
      if (now) void travel(request, page.signal, page.status);
    };
  };
  if (runtime.wilderness && !here) {
    page.line('Finish the current action and check the adventure before travelling. Your expedition is still in this tab.');
    return;
  }
  page.line(app.account ? app.account.status().note : guestNote);
  if (image && here) {
    const choose = launch({ snapshot: image, activity: here.safeState });
    const resume = prepareWildernessResume(image, here.safeState);
    const city = cityStatus(image);
    if (resume.ok) {
      page.line(resume.message);
      page.line(city.message);
      choose('Resume at ' + roomName(resume.destination.roomId), { kind: 'resume', offered: resume.offer }, options.resume === true);
    }
    if (here.roomId === cityDesk) {
      const ids = first();
      const route = preparePostern(image, here.safeState, ids);
      if (!resume.ok) page.line(city.message);
      if (route.ok && campaignRoomAccess(cityDesk, app.rights()) === 'play') {
        if (!resume.ok) page.line(route.trip.origin === 'IC-E1'
          ? 'The Spare Road. On the Root Bailiff’s map a pencil line stops at the city wall. “Our spare span held. What happens if the next bridge fails?” Carry your NQ letter to Gary, then test the detour at W06.'
          : 'The Last Courier. The Seal tucked a note beside your NQ letter in the courier’s bag. “Birch has one good branch. Can a reply find its way home?” Meet Gary, then help the courier at W05.');
        if (!resume.ok || resume.destination.roomId !== postern) {
          choose('Cross to the Outer Postern', { kind: 'postern', first: ids });
        }
      } else if (!route.ok) page.line(route.message);
    }
    if (!runtime.game && !image.episodes.spec007.entry) choose(priorLabel, { kind: 'resume-earlier' });
    if (resume.ok) return;
    if (city.kind === 'shutdown') {
      const letter = inspectDeadLetter(image);
      page.line(letter.message);
      if (letter.ok) choose('Investigate the Dead Letter', { kind: 'dead-letter', first: first(), offered: letter });
    } else if (here.roomId !== cityDesk && city.kind !== 'waiting') {
      page.line('Visit the Wilderness Postern at C12 to take your current adventure across.');
    }
  }
  const occupied = !!runtime.game || !!runtime.wilderness;
  const accountSlot = !!runtime.persistence.knownSlot ||
    runtime.auth.status === 'authenticated' && runtime.persistence.knownSlot === undefined;
  const separate = occupied || accountSlot;
  if (occupied) {
    page.alternative('Start fresh instead');
    page.line('The Blank Atlas. Start with a practice letter from Atlas at the Outer Postern. Both earlier levels begin again.');
    page.line('Starting fresh replaces your adventure in this tab, including unsaved progress in earlier levels.');
  } else {
    page.line('Where the story stands');
    page.line(wildernessStart.recap);
    page.line(wildernessStart.message);
  }
  if (accountSlot) page.line('This is a separate guest adventure. Choose ' + (runtime.game ? 'Restore Save' : 'Continue') + ' from the title to review your account save.');
  const direct = launch({ snapshot: null, activity: null, runtime: separate ? createIntroductionRuntime() : runtime });
  direct(occupied ? 'Replace this adventure · Begin at the Outer Postern' : 'Begin at the Outer Postern',
    { kind: 'start', first: first(), registry: app.registry });
}
