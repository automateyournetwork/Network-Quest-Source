// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { actionSoundEvents, committedSoundEvents, roomCues, type ContextualCue } from './contextual-audio';
import type { ContentRegistry } from '../content/registry';
import { readingSpace } from '../ui/accessibility';
import type { ActionResult, SemanticAction } from '../ui/action-bus';
import type { PresentationSettings, RuntimeState } from '../state/types';
import { createAudioAdapter, createHtmlAudioBackend, volumesFromSettings, type AudioState } from './audio';
import { publicMediaUrl, type RoomMedia } from './room-media';
import { canopyRoom, createCanopyAudio } from './canopy-audio';
import { createCityScore, scoreForRoom } from './city-score';
import { createCityMix, createStationSounds, stationTracks } from './city-sounds';
import { createStationVoices, welcomeTake } from './station-voices';
import { observeVisibility } from './visibility';

/** Existing, non-spoiling Level 1 lines that open a room on the first visit. R01 and R09 already speak on arrival.
 * Rooms whose recorded lines state a rule or an answer stay quiet until they are earned. */
const firstVisitCue: Readonly<Record<string, string>> = {
  'spec001:R02': 'talk/spec001:HOTSPOT-titan',
  'spec001:R10': 'look/spec001:HOTSPOT-clockworks-wheel',
};

/** Optional reviewed playback with permanent transcripts. No progress or save authority. */
export function createRoomAudioPanel(host: HTMLElement, media: RoomMedia, gameBase: string, initial: PresentationSettings, registry?: ContentRegistry, city?: HTMLElement, visited = new Set<string>()) {
  const document = host.ownerDocument, events = new AbortController();
  let settings = initial, room: string | null | undefined, disposed = false;
  const node = <K extends keyof HTMLElementTagNameMap>(tag: K) => document.createElement(tag);
  const root = node('section'); root.className = 'nq-media'; root.setAttribute('aria-label', 'Sound and reading');
  const details = node('details'), summary = node('summary'); summary.textContent = 'Sound and reading'; details.append(summary);
  const status = node('p'); status.setAttribute('role', 'status');
  const cityNotice = node('span'); cityNotice.className = 'nq-city-audio-note'; cityNotice.setAttribute('role', 'status');
  const failed = new Set<string>();
  const updateNotice = (state: AudioState) => {
    const hadFailure = failed.size > 0;
    if (state.volume === 0 || ['playing', 'ended', 'muted', 'disposed'].includes(state.status)) failed.delete(state.id);
    else if (state.status === 'unavailable' && (state.reason === 'missing-source' || state.reason === 'playback-failed')) failed.add(state.id);
    if (hadFailure !== (failed.size > 0)) {
      cityNotice.textContent = failed.size ? 'Sound unavailable. Open Sound and reading to replay or read the transcript.' : '';
    }
  };
  const caption = node('p'); caption.className = 'nq-media-caption'; caption.setAttribute('aria-live', 'off'); caption.tabIndex = -1;
  const settingsHost = node('div'); details.append(settingsHost);
  const rows = new Map<string, { element: HTMLElement; status: HTMLElement; replay: HTMLButtonElement }>();
  const cueStatuses = new Map<string, AudioState['status']>();
  let canopy: ReturnType<typeof createCanopyAudio> | undefined;
  let score: ReturnType<typeof createCityScore> | undefined;
  let station: ReturnType<typeof createStationSounds> | undefined;
  let voices: ReturnType<typeof createStationVoices> | undefined;
  const interrupted = 'Sound paused. Select Replay to hear a cue again.';
  let displayed: AudioState | undefined, transientCaption: number | undefined;
  const clearCaption = () => {
    document.defaultView?.clearTimeout(transientCaption); transientCaption = undefined;
    displayed = undefined; caption.textContent = ''; caption.tabIndex = -1;
  };
  const scheduleCaption = () => {
    document.defaultView?.clearTimeout(transientCaption); transientCaption = undefined;
    if (displayed && !document.hidden && room !== media.composition.roomId && (displayed.channel !== 'voice' || displayed.volume === 0)) {
      transientCaption = document.defaultView?.setTimeout(() => {
        if (!document.hidden && document.activeElement !== caption) clearCaption();
      }, displayed.channel === 'voice' ? 9000 : 3500);
    }
  };
  const showCaption = (state: AudioState) => {
    displayed = state; caption.textContent = state.text; caption.tabIndex = 0; caption.hidden = !settings.captions;
    scheduleCaption();
  };
  const update = (state: AudioState) => {
    const changed = state.status !== cueStatuses.get(state.id);
    cueStatuses.set(state.id, state.status);
    // Speaking Tube voices report failures and offer Replay in the open dialogue.
    if (voices?.owns(state.id)) { voices.update(state); return; }
    if (state.id.startsWith('spec002:') && state.channel === 'voice') updateNotice(state);
    const player = score?.assetId === state.id ? score : station?.owns(state.id) ? station : canopy;
    if (player && state.id.startsWith('spec002:')) {
      player.update(state);
      updateNotice(state);
      if (state.status === 'playing' && status.textContent === interrupted) status.textContent = '';
      return;
    }
    const row = rows.get(state.id); if (row) { row.status.textContent = state.status === 'awaiting-gesture' ? 'Select Replay to enable sound.' : state.status === 'unavailable' ? 'Audio unavailable. The transcript remains available.' : state.status; row.element.dataset['audioStatus'] = state.status; }
    if (!document.hidden && room !== media.composition.roomId && changed && displayed?.id === state.id && document.activeElement !== caption && ['stopped','disposed','ended'].includes(state.status)) clearCaption();
    if (state.status === 'unavailable' || state.status === 'awaiting-gesture') status.textContent = state.status === 'unavailable' ? 'Audio unavailable. Read the transcript or retry playback.' : 'Sound waits for your choice. Select a Replay button.';
  };
  const adapter = createAudioAdapter({ backend: createHtmlAudioBackend(document), volumes: volumesFromSettings(settings), maxCues: 64, maxVoices: 5, maxPendingPlays: 5, onChange: update });
  const mix = createCityMix(details, adapter);
  const handles = new Map(media.composition.audio.map(cue => [cue.assetId, adapter.present({ id: cue.assetId, channel: cue.channel, src: publicMediaUrl(media.bindings.get(cue.assetId)!, gameBase), text: cue.text, loop: cue.loop })]));
  const contextual = new Map<string, ContextualCue>();
  let activeCues: readonly ContextualCue[] = [], previous: RuntimeState | undefined;
  const benchmark = new Map(media.composition.audio.map(cue => [cue.assetId, cue]));
  const scopedId = (cue: ContextualCue) => cue.roomId + '/' + cue.assetId;
  const stopVoice = () => {
    voices?.stop();
    for (const [key, cue] of [...benchmark, ...contextual]) if (cue.channel === 'voice') handles.get(key)?.stop();
  };
  const startCue = (id: string) => {
    const handle = handles.get(id)!;
    // Captions describe a cue even when the volume is zero or native playback fails.
    // Late media promises must not replace the caption for a newer interaction.
    if (!document.hidden) {
      if (status.textContent === interrupted) status.textContent = '';
      showCaption(handle.snapshot());
    }
    void handle.play();
  };
  const play = (id: string) => {
    const cue = contextual.get(id) ?? benchmark.get(id);
    if (!cue) return;
    if (cue.channel === 'voice') stopVoice();
    if (cue.channel === 'effects' && !cue.loop) {
      for (const [key, other] of [...benchmark, ...contextual]) {
        if (other.channel === 'effects' && !other.loop && key !== id) handles.get(key)?.stop();
      }
    }
    handles.get(id)!.stop(); startCue(id);
  };
  const addRow = (cue: { assetId: string; text: string }, label: string, exportPath: string, key = cue.assetId) => {
    const section = node('div'); section.className = 'nq-media-cue'; section.dataset['assetId'] = cue.assetId; section.dataset['exportPath'] = exportPath;
    const heading = node('strong'); heading.textContent = label;
    const transcript = node('p'); transcript.textContent = cue.text;
    const replay = node('button'); replay.type = 'button'; replay.textContent = `Replay ${label.split(' ·')[0]}`;
    replay.onclick = () => { if (root.contains(replay)) play(key); };
    const skip = node('button'); skip.type = 'button'; skip.textContent = `Skip ${label.split(' ·')[0]}`;
    skip.onclick = () => { if (root.contains(skip)) handles.get(key)?.stop(); };
    const cueStatus = node('span'); cueStatus.textContent = 'idle';
    section.append(readingSpace(document), heading, readingSpace(document), transcript, replay, skip, cueStatus);
    details.append(section); rows.set(key, { element: section, status: cueStatus, replay });
  }
  for (const cue of media.composition.audio) {
    const label = cue.channel === 'music' ? 'Title theme' : cue.assetId.endsWith('VOICE-001') ? 'Narrator' : cue.assetId.endsWith('VOICE-035') ? 'Photon' : cue.trigger === 'photon' ? 'Photon glimmer' : 'Control click';
    addRow(cue, label, media.bindings.get(cue.assetId)!.exportPath);
  }
  function reveal(triggers: ReadonlySet<string>, skipWelcome = false) {
    if (!triggers.size) return;
    const selected = activeCues.filter(cue => triggers.has(cue.trigger));
    for (const cue of selected) {
      const key = scopedId(cue);
      if (!contextual.has(key)) {
        contextual.set(key, cue);
        const handle = adapter.present({ id: key, src: gameBase + cue.exportPath.slice('public/'.length), channel: cue.channel, text: cue.text, loop: cue.loop });
        handles.set(key, handle); addRow(cue, cue.label, cue.exportPath, key);
      }
    }
    // When two contextual readings become available together, keep both transcripts
    // and replay buttons; speak one complete line instead of cutting it off immediately.
    const channels = new Set<string>();
    selected.reverse();
    // Start ambience before narration so a background track cannot replace the spoken caption.
    if (triggers.has('arrival')) selected.sort((a, b) => Number(a.channel === 'voice') - Number(b.channel === 'voice'));
    for (const cue of selected) {
      if (skipWelcome && cue.channel === 'voice' && (cue.trigger === 'arrival' || cue.trigger === firstVisitCue[cue.roomId])) continue;
      const channel = cue.loop ? cue.assetId : cue.channel;
      if (!channels.has(channel)) { channels.add(channel); play(scopedId(cue)); }
    }
  }
  function clearContext() {
    voices?.dispose(); voices = undefined;
    canopy?.dispose(); canopy = undefined;
    score?.dispose(); score = undefined;
    station?.dispose(); station = undefined;
    failed.clear(); cityNotice.textContent = '';
    mix.hidden = true;
    for (const id of contextual.keys()) {
      handles.get(id)?.dispose(); handles.delete(id);
      rows.get(id)?.element.remove(); rows.delete(id);
    }
    contextual.clear();
  }
  root.append(details, caption, status, cityNotice); host.replaceChildren(root);
  const applySettings = (next: PresentationSettings) => {
    if (disposed) return;
    const previous = settings; settings = next; caption.hidden = !next.captions;
    canopy?.captions(next.captions);
    station?.captions(next.captions);
    if (previous.musicVolume !== next.musicVolume || previous.effectsVolume !== next.effectsVolume || previous.voiceVolume !== next.voiceVolume) {
      adapter.setVolumes(volumesFromSettings(next));
    }
  };
  observeVisibility(document, events.signal, hidden => {
    if (hidden && [...cueStatuses.values()].some(state => state === 'loading' || state === 'playing')) status.textContent = interrupted;
    adapter.setSuspended(hidden);
    scheduleCaption();
  });
  return {
    settingsHost, applySettings,
    show(nextRoom: string | null, next: PresentationSettings, runtime?: RuntimeState) {
      if (disposed) return;
      applySettings(next);
      if (nextRoom !== room || runtime?.game?.adventureId !== previous?.game?.adventureId || runtime?.game?.world.attemptId !== previous?.game?.world.attemptId) {
        clearContext(); activeCues = roomCues(nextRoom, registry);
        room = nextRoom; for (const handle of handles.values()) handle.stop(); clearCaption(); status.textContent = '';
        if (city && room?.startsWith('spec002:') && room !== canopyRoom) {
          voices = createStationVoices(city, room, adapter, gameBase, stopVoice);
        }
        // Greet each room once per adventure. Level 1 reuses a recorded line that states no rule or answer.
        const visitKey = (runtime?.game?.adventureId ?? '') + '|' + room;
        const firstVisit = !!room && !visited.has(visitKey);
        if (firstVisit) visited.add(visitKey);
        const opening = room ? firstVisitCue[room] : undefined;
        const postern = room === 'spec002:C12' && city?.querySelector('[data-wilderness-postern]');
        const order = postern ? postern.querySelector<HTMLElement>('.postern-gate')?.dataset['order'] ?? 'waiting' : undefined;
        const greeting = city && room ? welcomeTake(room, order) : undefined;
        if (greeting) {
          // Give the welcome a room-scoped handle. The speaking tube may use the
          // very same take independently, including before the welcome ends.
          activeCues = [{ roomId: greeting.roomId, assetId: greeting.assetId, exportPath: 'public/' + greeting.path,
            channel: 'voice', label: greeting.speaker, text: greeting.caption, captionId: greeting.key, loop: false, trigger: 'arrival' }];
        }
        const track = scoreForRoom(room);
        if (track) {
          score = createCityScore(track, details, adapter, gameBase);
          score.enter();
        } else if (room === canopyRoom && city) {
          canopy = createCanopyAudio(city, details, adapter, gameBase, next.captions);
          canopy.enter();
        }
        const recordings = stationTracks(room);
        if (city && recordings.length) {
          station = createStationSounds(recordings, city, details, adapter, gameBase, next.captions);
          station.enter();
        }
        mix.hidden = !station && !canopy;
        const arrival = new Set(['arrival']);
        if (runtime?.game?.world.completedObjectiveIds.some(id => String(id) === 'spec001:O10')) arrival.add('return-with-repair-preparation');
        if (opening) arrival.add(opening);
        reveal(arrival, !firstVisit);
        if (room === media.composition.roomId) for (const cue of media.composition.audio.filter(c => c.trigger === 'arrival' && (firstVisit || c.channel !== 'voice'))) startCue(cue.assetId);
      }
      if (runtime && runtime !== previous) { reveal(committedSoundEvents(previous, runtime)); previous = runtime; }
      for (const cue of media.composition.audio) rows.get(cue.assetId)!.element.hidden = !!canopy || !!score || !!station || (cue.trigger !== 'title' && room !== media.composition.roomId);
    },
    action(input: SemanticAction, result: ActionResult, state: RuntimeState) {
      if (disposed || !state.game || state.game.world.roomId !== room) return;
      if ((input.kind === 'skip-dialogue' || input.kind === 'close-dialogue') && result.status === 'handled') stopVoice();
      reveal(actionSoundEvents(input, result, state));
    },
    trigger(trigger: 'photon' | 'control') { if (disposed || room !== media.composition.roomId) return; for (const cue of media.composition.audio.filter(c => c.trigger === trigger)) play(cue.assetId); },
    stopVoice,
    dispose() { if (disposed) return; disposed = true; clearCaption(); clearContext(); events.abort(); adapter.dispose(); caption.remove(); cityNotice.remove(); root.remove(); },
  };
}
