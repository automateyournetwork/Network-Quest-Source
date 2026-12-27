// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { ContentRegistry } from '../content/registry';
import type { world as World } from '../content/schema-types.generated';
import { isFreeRoom } from '../domain/episode-access';
import type { RoomId } from '../domain/types';
import { publicMediaUrl } from '../presentation/room-media';
import { createVisitorRoom, type VisitorSettings } from '../presentation/visitor-room';
import { isEditingControl, isPlainShortcut } from '../ui/accessibility';
import type { GameApi } from '../services/game-api';
import { commandArt } from '../ui/command-art';
import { engraving, frameKey, liftBadge, liftPost } from '../ui/frame-ornaments';
import type { SteamEdition } from '../ui/steam-edition';
import './episode-preview.css';

export type EpisodePreviewOptions = { readonly edition: 'steam'; readonly steam: SteamEdition } | {
  readonly edition: 'web-preview';
  readonly commercialLaunch?: boolean;
  readonly ownsEpisode?: () => boolean;
  readonly ownsLevelTwo?: () => boolean;
  readonly ownsLevelThree?: () => boolean;
  readonly mountOffer?: (host: HTMLElement, api: GameApi | null, signIn: (provider: 'google' | 'github') => void,
    canAccessAccount: (background: boolean) => boolean, layout?: 'menu' | 'visit') => void | (() => void);
  readonly sessionChanged?: (api: GameApi | null) => void;
};

export { isFreeRoom };

// Signposts describe existing walks. Only the adventure can resume the story.
const directions: Readonly<Record<string, string>> = {
  'spec001:R04': 'Return to the Copper Warrens to play.',
  'spec001:R06': 'Take the Photon Gardens back to the Workshop to play.',
  'spec001:R08': 'Take the Skywell back to the Workshop to play.',
  'spec001:R11': 'To play, take the Clockworks to the Workshop or the Echo Cavern to the Warrens.',
  'spec001:R12': 'To play, return to the Workshop through the Backhoe Rift and the Clockworks.',
};

/** Scenic travel owns a presentation location only. It receives no mutable adventure or save. */
export function createScenicView(host: HTMLElement, registry: ContentRegistry, world: World, base: string, edition: EpisodePreviewOptions['edition'], walk: (id: RoomId) => void) {
  const doc = host.ownerDocument;
  const element = doc.createElement('section');
  element.className = 'nq-scenic nq-shell';
  element.setAttribute('aria-label', 'Level 1 visitor preview');
  element.hidden = true;
  const title = doc.createElement('h1'); title.tabIndex = -1;
  const header = doc.createElement('header');
  const brand = doc.createElement('span'), mode = doc.createElement('span');
  brand.append('NETWORK QUEST', mode); mode.textContent = 'Walk only';
  const stage = doc.createElement('div'); stage.className = 'nq-scenic-stage';
  const scenery = doc.createElement('div'); scenery.className = 'nq-scenic-layers'; scenery.setAttribute('aria-hidden', 'true');
  const models = doc.createElement('div'); models.className = 'nq-tour-room';
  let illustration: HTMLImageElement;
  scenery.append(models);
  const description = doc.createElement('details'), caption = doc.createElement('summary');
  const lead = doc.createElement('span'), more = doc.createElement('span'), body = doc.createElement('p');
  more.textContent = 'Read scene';
  description.ontoggle = () => { more.textContent = description.open ? 'Show less' : 'Read scene'; };
  const cast = doc.createElement('p'), equipment = doc.createElement('p');
  caption.append(lead, more); description.append(caption, body, cast, equipment);
  const failure = doc.createElement('div'), retry = doc.createElement('button');
  failure.hidden = true; failure.setAttribute('role', 'status');
  retry.type = 'button'; retry.textContent = 'Retry scenery';
  const problem = doc.createElement('span');
  failure.append(problem, retry);
  stage.append(liftPost(doc), liftPost(doc), scenery, failure, description);
  const soundText = doc.createElement('p');
  const sound = doc.createElement('audio'); sound.controls = true; sound.preload = 'none'; sound.loop = true;
  sound.setAttribute('aria-label', 'Room ambience');
  const soundDescriptionId = 'episode-preview-ambience'; soundText.id = soundDescriptionId;
  sound.setAttribute('aria-describedby', soundDescriptionId);
  const exits = doc.createElement('nav'); exits.setAttribute('aria-label', 'Walk to an adjoining room');
  const message = doc.createElement('span'); message.setAttribute('role', 'status');
  const offerHost = doc.createElement('div'), settings = doc.createElement('details'), summary = doc.createElement('summary');
  offerHost.className = 'nq-visit-offer';
  summary.append(frameKey(doc, 'sound'), 'Sound and reading');
  const settingsHost = doc.createElement('div');
  settings.append(summary, settingsHost);
  header.append(liftBadge(doc), brand, title, settings);
  const footer = doc.createElement('footer');
  footer.append(offerHost);
  // Steam has no web offer. Its player stays on the rail for direct gamepad access.
  if (edition === 'steam') footer.append(soundText, sound);
  else settingsHost.append(soundText, sound);
  const commands = doc.createElement('div');
  commands.className = 'nq-tour-commands';
  commands.setAttribute('role', 'group'); commands.setAttribute('aria-label', 'Adventure controls · Walk only');
  const step = doc.createElement('button'), key = doc.createElement('kbd');
  step.type = 'button'; step.setAttribute('aria-keyshortcuts', 'w');
  step.title = 'Walk across the room or back to the entrance (W)';
  key.textContent = 'W'; key.setAttribute('aria-hidden', 'true');
  const stepLabel = doc.createElement('span'); stepLabel.append('Walk', key);
  step.append(commandArt(doc, 'walk')!, stepLabel);
  const location = doc.createElement('span');
  location.className = 'nq-tour-position'; location.setAttribute('role', 'status');
  location.id = 'nq-tour-position'; step.setAttribute('aria-describedby', location.id);
  commands.append(step);
  for (const name of ['Look', 'Talk', 'Use', 'Inventory', 'Notebook', 'Compendium', 'Party', 'Scene', 'Evidence']) {
    const button = doc.createElement('button');
    button.type = 'button'; button.disabled = true;
    button.setAttribute('aria-label', name + ' · Locked during this visit');
    const lock = engraving(doc, '0 0 18 21', [
      ['#07191c', 'M2 8h14v11H2zM5 8V6a4 4 0 0 1 8 0v2', 4],
      ['#fff0ba', 'M5 9V6a4 4 0 0 1 8 0v3', 2],
      ['#edb86a', 'M2 8h14v11H2z'], ['#ffe1a3', 'M3 9h12v2H3z'],
      ['#42250f', 'M7 13a2 2 0 1 1 3 1.7V17H8v-2.3Q7 14 7 13'],
    ]);
    lock.classList.add('nq-tour-lock');
    const label = doc.createElement('span'); label.append(name, lock);
    button.append(commandArt(doc, name.toLowerCase())!, label);
    commands.append(button);
  }
  element.append(header, stage, exits, commands, footer);
  const travel = doc.createElement('p'); travel.append(location, ' · ', message); footer.prepend(travel);
  // Closing a reading panel never consumes an adventure shortcut or a Walk.
  for (const panel of [settings, description]) {
    panel.onkeydown = event => {
      if (event.key !== 'Escape' || !panel.open) return;
      panel.open = false;
      panel.querySelector('summary')!.focus();
    };
  }
  settings.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !settings.contains(event.relatedTarget)) settings.open = false;
  });
  host.append(element);
  let drawn: RoomId | null = null, lastSettings: VisitorSettings | null = null;
  const visitor = createVisitorRoom(models, registry, base, walk, kind => {
    const fallback = kind === 'unavailable';
    failure.hidden = !fallback;
    if (fallback) {
      problem.textContent = 'Live scene unavailable. Walking still works. ';
      description.open = true;
    }
    scenery.hidden = kind === 'text';
    if (kind === 'text') description.open = true;
    if (kind === 'ready' || kind === 'text') illustration.remove();
    else if (!scenery.contains(illustration)) scenery.prepend(illustration);
    scenery.dataset['presentation'] = kind;
  }, label => { location.textContent = label; });
  step.onclick = () => { if (drawn) visitor.step(); };
  element.addEventListener('keydown', event => {
    if (drawn && isPlainShortcut(event) && event.key.toLowerCase() === 'w'
        && event.target instanceof Element && !isEditingControl(event.target) && !settings.contains(event.target)) {
      event.preventDefault(); visitor.step();
    }
  });
  const visibility = () => { if (doc.hidden) sound.pause(); visitor.pause(doc.hidden); };
  doc.addEventListener('visibilitychange', visibility);
  visibility();
  const hide = () => {
    if (element.hidden) return;
    sound.pause(); visitor.hide(); illustration.remove(); illustration.removeAttribute('src');
    element.hidden = true; drawn = null; lastSettings = null;
  };
  return { element, offerHost, settingsHost, hide,
    show(roomId: RoomId, owned: boolean, scale: number, volume: number, view: VisitorSettings) {
      const room = registry.record(roomId);
      if (room?.kind !== 'room') throw new Error('The scenic room is missing.');
      element.hidden = false; element.style.fontSize = scale + 'rem'; sound.volume = volume;
      const access = owned
        ? 'Level 1 is unlocked. Complete the earlier investigations to play this room.'
        : 'Walk only. ' + (directions[roomId] ?? 'Return to the Workshop to play.');
      if (message.textContent !== access) message.textContent = access;
      offerHost.hidden = edition === 'steam' || owned;
      if (drawn === roomId) {
        if (lastSettings?.detail !== view.detail || lastSettings.reducedMotion !== view.reducedMotion || lastSettings.textOnly !== view.textOnly) {
          lastSettings = view;
          visitor.show(room, title.textContent!, view);
        }
        return;
      }
      lastSettings = view;
      drawn = roomId;
      title.textContent = world.rooms.find(entry => entry.id === roomId)!.name;
      settings.open = false; description.open = false;
      // Keep the authored opening line in the frame and the rest one keystroke away.
      const first = room.description.match(/^.*?[.!?](?= |$)/)?.[0] ?? room.description;
      lead.textContent = first; body.textContent = room.description.slice(first.length).trim();
      soundText.textContent = room.ambience.text;
      sound.pause();
      const ambience = room.mediaBindings?.find(binding => binding.use === 'ambience' && room.ambience.assetIds.includes(binding.assetId));
      if (ambience) sound.src = publicMediaUrl(ambience, base);
      else sound.removeAttribute('src');
      sound.hidden = !ambience;
      // The guide plate includes the cast and equipment. It remains available
      // when the full scene cannot render, without exposing a puzzle response.
      cast.textContent = 'Characters · ' + world.characters.filter(c => room.characterIds.includes(c.id)).map(c => c.name).join(', ');
      equipment.textContent = 'In the room · ' + room.hotspots.filter(h => !room.characterIds.includes(h.subjectId)).map(h => h.label).join(' · ');
      location.textContent = 'Room entrance';
      illustration?.remove();
      illustration = doc.createElement('img'); illustration.alt = ''; illustration.draggable = false;
      const plate = illustration;
      illustration.onerror = () => {
        if (drawn === roomId && scenery.contains(plate)) { plate.remove(); description.open = true; }
      };
      if (!view.textOnly) illustration.src = base + 'guides/rooms/' + roomId.split(':')[1] + '.webp';
      retry.onclick = () => {
        if (drawn !== roomId) return;
        caption.focus(); visitor.retry();
      };
      visitor.show(room, title.textContent, view);
      exits.replaceChildren(...room.exits.map(exit => {
        const button = doc.createElement('button'); button.type = 'button';
        const label = doc.createElement('span'), verb = doc.createElement('span');
        verb.textContent = 'Walk to ';
        label.append(verb, world.rooms.find(entry => entry.id === exit.toRoomId)!.name);
        button.append(commandArt(doc, 'walk')!, label);
        if (isFreeRoom(exit.toRoomId)) button.className = 'nq-scenic-return';
        button.onclick = () => { if (drawn === roomId && !element.hidden && exits.contains(button)) walk(exit.toRoomId as RoomId); };
        return button;
      }));
      element.scrollTop = 0;
      title.focus({ preventScroll: true });
    },
    dispose() { hide(); visitor.dispose(); sound.pause(); sound.removeAttribute('src'); sound.load(); doc.removeEventListener('visibilitychange', visibility); element.remove(); },
  };
}
