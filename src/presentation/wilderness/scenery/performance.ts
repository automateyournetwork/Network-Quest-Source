// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { AnimationMixer, LoopOnce, type AnimationClip, type Object3D } from 'three';
import type { Clock } from './clock.ts';

/** One opt-in, nonlooping take per assembly, keyed to an observation already
 * shown by this room. Other rooms keep the native rest pose. The children of
 * the selected root are the only addressable joints, even in a shared file. */
export function casting(room: string, root: Object3D, clips: readonly AnimationClip[]) {
  const instruction = root.userData['performance'];
  const cue = instruction?.rooms?.[room];
  if (!cue) return;
  const [key, value] = cue;
  const takes = clips.filter(c => c.name === instruction.clip);
  const clip = takes[0];
  if (!clip || takes.length !== 1 || !Number.isFinite(clip.duration) || clip.duration <= 0 ||
      !clip.tracks.length || !clip.validate() || typeof key !== 'string' ||
      !/^[a-z][a-z0-9]*$/.test(key) || typeof value !== 'string')
    throw Error('Invalid performance for ' + root.name);
  for (const track of clip.tracks) {
    const name = /^([a-zA-Z0-9_]+)\.(?:position|quaternion)$/.exec(track.name)?.[1];
    if (!name || name === root.name || !root.getObjectByName(name))
      throw Error('Missing performance joint ' + track.name);
  }
  const mixer = new AnimationMixer(root);
  const action = mixer.clipAction(clip).setLoop(LoopOnce,1).play();
  action.paused = action.clampWhenFinished = true;
  return {
    key, value, duration:clip.duration,
    sample(seconds: number) {
      action.time = seconds;
      mixer.update(0);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}

type Take = NonNullable<ReturnType<typeof casting>>;

/** Restores enter directly on their still. A cue changed during playback
 * reverses at the current sample. No timers, activity or redraws at rest. */
export function perform(cast: Take[], section: HTMLElement, reduced: () => boolean, draw: () => void,
  win: Clock = section.ownerDocument.defaultView!) {
  if (!cast.length) return;
  const doc = section.ownerDocument;
  const tracks = cast.map(take => ({ take, time:0, end:0 }));
  let frame = 0;
  let then = 0;
  function advance(now: number) {
    frame = 0;
    const elapsed = Math.max(0, now-then)/1000;
    then = now;
    let playing = false;
    for (const track of tracks) {
      const {time,end,take} = track;
      if (time === end) continue;
      track.time = reduced() ? end : time < end ? Math.min(end,time+elapsed) : Math.max(end,time-elapsed);
      take.sample(track.time);
      if (track.time !== end) playing = true;
    }
    draw();
    if (playing && !doc.hidden) frame = win.requestAnimationFrame(advance);
  }
  function refresh(instant: boolean) {
    for (const track of tracks) {
      const {take} = track;
      track.end = section.dataset[take.key] === take.value ? take.duration : 0;
      if (instant) take.sample(track.time = track.end);
    }
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    if (!instant && !doc.hidden) advance(then = win.performance.now());
  }
  const update = () => refresh(false);
  const observer = new MutationObserver(update);
  observer.observe(section,{attributes:true,attributeFilter:cast.map(c => 'data-' + c.key)});
  doc.addEventListener('visibilitychange',update);
  refresh(true);
  return () => {
    observer.disconnect();
    doc.removeEventListener('visibilitychange',update);
    win.cancelAnimationFrame(frame);
    cast.forEach(take => take.dispose());
  };
}
