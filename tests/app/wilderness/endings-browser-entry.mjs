// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { harborTools, mountHarbor } from '../../../src/app/wilderness/W24.ts';
import { createExpeditionScore } from '../../../src/presentation/wilderness/music/score.ts';
import { createRoomSound } from '../../../src/presentation/wilderness/sound/room.ts';
import { withVoices } from '../../../src/presentation/wilderness/sound/voice.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import { mountGuestFieldwork } from '../../e2e/support/wilderness/mount.ts';
import { game, segment } from './road-campaign.ts';

// Only the isolated test build provides these signed, in-memory examples. The
// room sound, voices and score are the journey's own modules, set up as it does.
const host = game(endingArrivals[location.search.slice(1)]);
const reader = createWildernessImageReader();
const settings = { musicVolume: 1, effectsVolume: 1, voiceVolume: 1, captions: true, reducedMotion: 'system', textScale: 1 };
const room = { id:'W24', title:'The Last Router and the Great Crossing', compactTitle:'Last Router',toolText:harborTools,
  mount(ctx) {
    const dispose = mountHarbor(ctx,host);
    const panels = document.createElement('div');
    panels.id = 'nq-test-sound';
    document.body.append(panels);
    const sound = withVoices(createRoomSound(document), document), music = createExpeditionScore(document);
    sound.applySettings({ ...settings, voiceVolume: location.hash === '#silent' ? 0 : 1 });
    music.applySettings({ ...settings, musicVolume: location.hash === '#silent' ? 0 : 1 });
    sound.arrive(panels, ctx.stage, 'spec007:W24');
    const read = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
    if (read.status !== 'ready') throw Error(read.status);
    music.arrive(panels, 'spec007:W24', segment(read.snapshot).choices['spec007:EW-B2']?.option ?? null);
    window.report = () => {
      const again = reader.readNative(new TextEncoder().encode(JSON.stringify(host.current())));
      if (again.status !== 'ready') throw Error(again.status);
      const {journal,proofs,choices} = segment(again.snapshot);
      return {choices, proofs, installs:host.state.installs, verdict:choices['spec007:EW-B2']?.option ?? null,
        rows:journal.evidence.filter(e=>e.subjectId==='spec007:O24'||e.subjectId==='spec007:lead-great-crossing'),
        invitations:again.snapshot.episodes.spec007.collection.itemIds.filter(id=>id.endsWith('quartermasters-invitation')).length};
    };
    window.voiceStates = () => [...document.querySelectorAll('.nq-room-voices li')].map(li => li.dataset.state);
    window.unmountRoom = () => { dispose(); sound.dispose(); music.dispose(); panels.remove(); };
  },
};
mountGuestFieldwork(document.querySelector('main'),[room],room);
