// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { AnimationMixer, LoopOnce, SkinnedMesh, type AnimationClip, type Object3D, type Skeleton } from 'three';
import { shortId, type CanopyReading } from '../state/canopy-reading';

const cues = ['Listen', 'Loss', 'Settle', 'Probe', 'Return'] as const;
type Cue = typeof cues[number];
type Insert = '' | 'ABC' | 'BC';

/** The Tree is a witness. Only a matched reply can open the brass leaf.
 * Select its stamp from the recorded return hops, never the pin or election. */
export function witnessPose(view: CanopyReading): { cue: Cue; route: Insert } {
  const reply = view.traffic?.reply;
  if (view.confirmed && reply?.receipt) {
    const route = reply.hops.map(hop => shortId(hop.ingress).slice(0, -1)).join('');
    if (route === 'ABC' || route === 'BC') return { cue: 'Return', route };
  }
  if (view.traffic) return { cue: 'Probe', route: '' };
  if (!view.root) return { cue: 'Loss', route: '' };
  return { cue: view.step ? 'Settle' : 'Listen', route: '' };
}

/** Seek any observation directly. Every clip keyframes every moving
 * channel, so the settled pose is independent of the playback history. */
export function bindWitness(model: Object3D, clips: readonly AnimationClip[]) {
  const mixer = new AnimationMixer(model);
  const skeletons = new Set<Skeleton>();
  const mesh = (name: string) => {
    const part = model.getObjectByName('C09_' + name);
    if (!(part instanceof SkinnedMesh)) throw Error('Missing Tree assembly ' + name);
    skeletons.add(part.skeleton);
    // The camera always contains the Tree, including the unfolded leaf.
    part.frustumCulled = false;
    return part;
  };
  mesh('clock');
  const leaf = mesh('frond'), alder = mesh('ink_ABC'), birch = mesh('ink_BC');
  const actions = new Map(cues.map(name => {
    const clip = clips.find(c => c.name === name);
    if (!clip || clip.duration <= 0) throw Error('Missing Tree action ' + name);
    return [name, mixer.clipAction(clip).setLoop(LoopOnce, 1)];
  }));
  let action: ReturnType<typeof mixer.clipAction> | undefined;
  return {
    choose({ cue, route }: ReturnType<typeof witnessPose>) {
      leaf.visible = !!route;
      alder.visible = route === 'ABC';
      birch.visible = route === 'BC';
      action?.stop();
      action = actions.get(cue)!.reset().play();
      action.paused = true;
      return action.getClip().duration;
    },
    seek(seconds: number) {
      if (!action) return;
      action.time = Math.min(Math.max(seconds, 0), action.getClip().duration);
      mixer.update(0);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      for (const skin of skeletons) skin.dispose();
    },
  };
}

/** Play one short gesture per forward observation. The DOM immediately
 * displays the new evidence. Stepping again cancels any unfinished gesture. */
export function conductWitness(canvas: HTMLCanvasElement, actor: ReturnType<typeof bindWitness>,
  paint: () => void, unavailable: () => void, signal: AbortSignal) {
  const window = canvas.ownerDocument.defaultView!;
  const system = window.matchMedia('(prefers-reduced-motion: reduce)');
  const city = canvas.closest<HTMLElement>('.nq-city-visit');
  let last: CanopyReading | undefined;
  let frame: number | undefined, start = 0, seconds = 0;
  function reduced() {
    const preference = city?.dataset['motion'] ?? 'system';
    return preference === 'on' || (preference === 'system' && system.matches);
  }
  function stop() {
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    frame = undefined;
  }
  function render(time: number) {
    actor.seek(time);
    canvas.dataset['rig'] = time < seconds ? 'moving' : 'still';
    paint();
    if (time < seconds) frame = window.requestAnimationFrame(play);
  }
  function play(now: number) {
    frame = undefined;
    if (signal.aborted) return;
    try {
      render(reduced() ? seconds : Math.max(0, (now-start)/1000));
    } catch { unavailable(); }
  }
  function preference() {
    if (frame !== undefined && reduced()) {
      stop();
      play(window.performance.now());
    }
  }
  const observe = new window.MutationObserver(preference);
  if (city) observe.observe(city, { attributes: true, attributeFilter: ['data-motion'] });
  system.addEventListener('change', preference, { signal });
  return {
    show(view: CanopyReading, low: boolean) {
      if (last === view) {
        if (low && frame !== undefined) {
          stop();
          render(seconds);
        } else paint();
        return;
      }
      const { cue, route } = witnessPose(view);
      const forward = last ? view.exercise === last.exercise && view.attempt === last.attempt
        && view.step === last.step + 1 : view.step === 0;
      stop();
      last = view;
      seconds = actor.choose({ cue, route });
      canvas.dataset['pose'] = cue;
      canvas.dataset['route'] = route;
      start = window.performance.now();
      render(!low && !reduced() && forward ? 0 : seconds);
    },
    dispose() {
      stop();
      observe.disconnect();
      actor.dispose();
    },
  };
}
