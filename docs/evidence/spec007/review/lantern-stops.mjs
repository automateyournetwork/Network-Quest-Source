// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Standalone local previews bundle the reviewed scene and sound for file URLs.
import {mountLanterns,lanternJoined,lanternTools} from '../../../../src/app/wilderness/W21.ts'
import {createLanternTalk} from '../../../../src/app/wilderness/lantern-talk.ts'
import {createLanternScene} from '../../../../src/presentation/wilderness/lantern-scene.ts'
import {lanternMotion} from '../../../../src/presentation/wilderness/focal-motion.ts'
import {createReferenceImages} from '../../../../src/presentation/wilderness/reference-images.ts'
import {createReferenceAudio} from '../../../../src/presentation/wilderness/reference-audio.ts'
import {withLanternText} from '../../../../src/ui/wilderness/room-text.ts'
import room from '/public/assets/spec007/rooms/W21/room.glb?url&inline'
import apprentice from '/public/assets/models/CH01.glb?url&inline'
import photon from '/public/assets/models/CH03.glb?url&inline'
import seal from '/public/assets/spec002/characters/arp-seal/rig.glb?url&inline'

const layers=import.meta.glob([
  '/public/assets/spec007/images/layers/W21-*.webp',
  '/public/assets/spec007/images/portraits/*.webp',
  '/public/assets/spec002/images/portraits/arp-seal.webp',
],{eager:true,import:'default',query:'?inline'})
const sounds=import.meta.glob('/assets-src/spec007/audio/web/W21/*.mp3',
  {eager:true,import:'default',query:'?inline'})
const {decorateLanternImages,referencePortrait}=createReferenceImages(path=>layers['/public/'+path])

function dock(ctx,host) {
  const sound=createReferenceAudio('W21',path=>sounds['/assets-src/spec007/audio/web/W21/'+path.split('/').pop()])
  const talk=createLanternTalk(()=>lanternJoined(host),{portrait:referencePortrait,speak:sound.speak})
  const scene=createLanternScene({urls:{room,apprentice,photon,seal},decorate(stage) {
    const motion=lanternMotion(stage)
    const art=decorateLanternImages(stage)
    return {...motion,dispose(){art.dispose();motion.dispose()}}
  }})
  const close=mountLanterns(ctx,host,sound.wrap(withLanternText({scene,talk},'picture')))
  function dispose(){talk.dispose();close?.();sound.dispose()}
  dispose.mounted=root=>sound.mount(root)
  return dispose
}
export const lanternStop=['spec007:W21',[dock,'Glowing Lanterns',lanternTools]]
