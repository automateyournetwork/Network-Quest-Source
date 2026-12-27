// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local review only. Preload the approved exports and use the campaign mounts.
import { mountBridge } from '../../../../src/app/wilderness/W04.ts'
import { mountHall } from '../../../../src/app/wilderness/W05.ts'
import { createHallTalk } from '../../../../src/app/wilderness/hall-talk.ts'
import { createHallScene } from '../../../../src/presentation/wilderness/hall-scene.ts'
import { hallMotion } from '../../../../src/presentation/wilderness/focal-motion.ts'
import { createReferenceImages } from '../../../../src/presentation/wilderness/reference-images.ts'
import { createReferenceAudio } from '../../../../src/presentation/wilderness/reference-audio.ts'
import { withHallText } from '../../../../src/ui/wilderness/room-text.ts'
import room from '/public/assets/spec007/rooms/W05/room.glb?url&inline'
import apprentice from '/public/assets/models/CH01.glb?url&inline'
import photon from '/public/assets/models/CH03.glb?url&inline'

const layers = import.meta.glob([
  '/public/assets/spec007/images/layers/W05-*.webp',
  '/public/assets/spec007/images/portraits/*.webp',
], {eager: true, import: 'default', query: '?inline'})
const sounds = import.meta.glob('/assets-src/spec007/audio/web/W05/*.mp3',
  {eager: true, import: 'default', query: '?inline'})
const { decorateHallImages, referencePortrait } = createReferenceImages(path => layers['/public/' + path])

function hearing(ctx, host) {
  const sound = createReferenceAudio('W05', path => sounds['/assets-src/spec007/audio/web/W05/' + path.split('/').pop()])
  const talk = createHallTalk({ portrait: referencePortrait, speak: sound.speak })
  const scene = createHallScene({urls: {room, apprentice, photon}, decorate(stage) {
    const motion = hallMotion(stage)
    const art = decorateHallImages(stage)
    return { ...motion, dispose() { art.dispose(); motion.dispose() } }
  }})
  const close = mountHall(ctx, host, sound.wrap(withHallText({ scene, talk }, 'picture')))
  function dispose() { talk.dispose(); close?.(); sound.dispose() }
  dispose.mounted = root => sound.mount(root)
  return dispose
}

export const hallStops = [
  ['spec007:W04', [mountBridge, 'Broken Bridge', {
    inventory: 'The loan station has a receive meter and a carrier indicator.',
    notebook: 'Use the X1 loan station to check the readings from your latest repair.',
    compendium: 'A working lease on an old client cannot prove that a new client can get one.',
    party: 'Talk to the ARP Seal about the local gateway.',
  }]],
  ['spec007:W05', [hearing, 'Living Maps']],
]
