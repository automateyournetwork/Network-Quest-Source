// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Native actions and pose data CC BY 4.0. See assets-src/spec007/characters/reference.json.
import { lessMotion } from './motion.ts';
import { LinearInterpolant, QuaternionLinearInterpolant } from 'three';
import type { HallScene } from '../../app/wilderness/W05.ts';
import type { LanternScene } from '../../app/wilderness/W21.ts';
import type { HallStage } from './hall-scene.ts';
import type { LanternStage } from './lantern-scene.ts';
import hall from './W05-motion.json';
import lagoon from './W21-motion.json';
import './focal-motion.css';

interface Take {
  duration: number;
  still?: number;
  tracks: { name: string; type: string; times: number[]; values: number[] }[];
}
type Stage = HallStage | LanternStage;
type Detail = readonly [centerX: number, centerY: number, width: number];

/** The native reader covers the stage. Copy just the speaking character
 * from the frame we already rendered. No second WebGL context or controls. */
function detailView(stage: Stage) {
  const { host, camera } = stage;
  const source = host.querySelector('canvas');
  const detail = host.ownerDocument.createElement('canvas');
  detail.className = 'nq-motion-detail';
  detail.setAttribute('aria-hidden', 'true');
  detail.width = 400;
  detail.height = 240;
  const pen = detail.getContext('2d');
  const lagoon = 'seal' in stage;
  return {
    attach() {
      if (!source || !pen) return;
      const reader = host.closest('.nq-game')?.querySelector('dialog.nq-guest-reader[open]');
      if (lagoon) {
        reader?.querySelector('.w21-sheet > .w21-actions + div > section[data-event]')?.prepend(detail);
      } else {
        reader?.querySelector('.nq-hall-notes')?.prepend(detail);
      }
    },
    draw([x, y, width]: Detail) {
      if (!source || !source.width || !source.height || !pen || !detail.isConnected) return;
      // Native camera coordinates are 60 points per metre, centered at
      // (600, 250) in W21 and (600, 276) in W05. Account for letterboxing.
      const scale = source.width / (120 * camera.right);
      const left = source.width / 2 + (x - 600 - width / 2) * scale;
      const top = source.height / 2 + (y - (lagoon ? 250 : 276) - width * .3) * scale;
      pen.clearRect(0, 0, detail.width, detail.height);
      pen.drawImage(source, left, top, width * scale, width * .6 * scale, 0, 0, detail.width, detail.height);
    },
    remove() { detail.remove(); },
  };
}

/** Bind once. Each observation starts from the surveyed neutral state plus
 * explicit held poses. Going back, skipping and replaying need no history. */
function performanceRig(stage: Stage, takes: Take[]) {
  const win = stage.host.ownerDocument.defaultView!;
  const detail = detailView(stage);
  const reset: (() => void)[] = [];
  const clips = new Map(takes.map(take => {
    const curves = take.tracks.map(track => {
      const [name, property] = track.name.split('.');
      const node = stage.scene.getObjectByName(name!);
      if (!node) throw new Error('Missing motion joint ' + name);
      const spin = property === 'quaternion';
      const channel = spin ? node.quaternion : node.position;
      const original = channel.toArray();
      const Curve = spin ? QuaternionLinearInterpolant : LinearInterpolant;
      const curve = new Curve(new Float32Array(track.times), new Float32Array(track.values), spin ? 4 : 3);
      reset.push(() => channel.fromArray(original));
      return (seconds: number) => channel.fromArray(curve.evaluate(seconds));
    });
    return [take, (at: number) => {
      // Match the interpolants' Float32 endpoints, including the return to rest.
      const time = Math.fround(at);
      for (const sample of curves) sample(time);
    }] as const;
  }));
  let active: Take | undefined, focus: Detail | undefined;
  let start = 0, frame = 0, disposed = false;

  function draw(now: number) {
    if (disposed) return;
    const elapsed = Math.max(0, now - start) / 1000;
    if (active) {
      const end = lessMotion(stage.host, stage.motion.matches) || elapsed >= active.duration;
      const still = lessMotion(stage.host, stage.motion.matches) ? active.still ?? active.duration : active.duration;
      clips.get(active)!(end ? still : elapsed);
      if (end) active = undefined;
      else frame = win.requestAnimationFrame(draw);
    }
    stage.redraw();
    if (focus) detail.draw(focus);
  }
  function settle() {
    if (!lessMotion(stage.host, stage.motion.matches) || !active) return;
    win.cancelAnimationFrame(frame);
    draw(win.performance.now());
  }
  stage.motion.addEventListener('change', settle);
  return {
    play(take?: Take, view?: Detail, held: Take[] = []) {
      if (disposed) return;
      win.cancelAnimationFrame(frame);
      detail.remove();
      for (const restore of reset) restore();
      for (const pose of held) clips.get(pose)!(pose.duration);
      active = take;
      focus = view;
      start = win.performance.now();
      if (focus) detail.attach();
      draw(start);
    },
    dispose() {
      disposed = true;
      win.cancelAnimationFrame(frame);
      stage.motion.removeEventListener('change', settle);
      detail.remove();
      for (const restore of reset) restore();
    },
  };
}

export function hallMotion(stage: HallStage): HallScene {
  // At reduced motion hold the stride so a send differs from an idle courier.
  const stride = { ...hall.Dispatch, still: 12 / 24 };
  const rig = performanceRig(stage, [hall.Maps, stride]);
  rig.play(hall.Maps);
  return {
    visit(_place, verb) {
      if (verb === 'walk') rig.play(hall.Maps);
      else if (lessMotion(stage.host, stage.motion.matches)) rig.play();
    },
    dispatch() {
      // W05 raises this only for a new local record. Let its synchronous
      // report replace the prediction form before attaching the detail.
      queueMicrotask(() => rig.play(stride, [638, 173, 390]));
    },
    dispose: rig.dispose,
  };
}

export function lanternMotion(stage: LanternStage): LanternScene {
  const rig = performanceRig(stage, Object.values(lagoon));
  const { Fold, Broadcast, Listen, Shoal, Solicit, Reply } = lagoon;
  const seal: Detail = [514, 326, 326];
  const fish: Detail = [185, 85, 242];
  let inTrace = false;
  rig.play(Fold);
  return {
    visit() {
      if (inTrace) rig.play(undefined, undefined, [Fold]);
      inTrace = false;
    },
    dispatch(event) {
      inTrace = true;
      if (event.type === 'frame.observed') {
        switch (event.frame) {
          case 'arp.ask': return rig.play(Broadcast, seal, [Fold]);
          case 'arp.answer': return rig.play(Listen, seal, [Fold]);
          case 'ns.lookup': return rig.play(Solicit, [579, 145, 475], [Fold, Shoal]);
          case 'na.answer': return rig.play(Reply, [133, 253, 207], [Fold]);
        }
      }
      if (event.type === 'group.derived') return rig.play(Shoal, fish, [Fold]);
      if (event.type === 'ns.ignored') return rig.play(undefined, fish, [Fold, Shoal, Solicit]);
      rig.play(undefined, undefined, [Fold]);
    },
    dispose: rig.dispose,
  };
}
