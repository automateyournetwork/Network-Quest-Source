// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import {
  AnimationMixer, CatmullRomCurve3, LineCurve3, Vector3, type AnimationClip, type Object3D,
} from 'three';

type Bend = readonly [x: number, z: number];
// From left to right across the surveyed deck. Follow the same aisle on
// the way back, including a reversal that starts between two instruments.
const aisles: Readonly<Record<string, readonly Bend[]>> = {
  C03: [[-6.96, .06], [-6.35, .37], [-4.65, .35], [4.72, .12], [6.56, .01], [7.07, -.34]],
  C04: [[-3.24, 1.02], [-1.9, 1.75], [-.8, 1.93], [.42, 1.72], [1.64, 1.04]],
  C05: [[-4.38, .87], [-3.08, .87], [-2.42, .66], [-.6, .46], [1.95, -.22], [2.84, -.27], [3.24, -.2]],
  C06: [[2.04, .53], [3.05, .88], [4.8, .84], [5.39, .53]],
  C07: [[-3.59, .09], [-2.55, -.15], [-1.64, .13], [0, .85], [1.66, .28], [2.64, -.04], [3.46, .17]],
  C09: [[-7.14, -.49], [-6.18, .09], [-4.32, .28], [-2.68, .46], [-2.16, .466], [-1.89, .55],
    [-1.65, .68], [-1.38, .851], [-1.05, .975],
    [0, 1.11], [1.55, .89], [2.35, .81], [4.05, 1.02], [5.25, 1.58]],
  C11: [[1.4, .21], [2.53, .08]],
};

// The envelope bench predates PR036, which fills the old centre mark.
// The Canopy's far landings are behind rails. Approach each station from
// the continuous public walk below its speaking bowl instead. The entry
// seals, survey pins, cameras and logical destinations stay intact.
const publicWalk: Readonly<Record<string, Bend>> = {
  A: [0, 1.11], B: [-8.53, -1.01], C: [6.56, 1.58],
};
export function ironStop(code: string, station: string, mark: Vector3, perch: Vector3) {
  if (code === 'C03' && station === '1') {
    return { stop: mark.clone().setZ(.11), hover: perch.clone().setZ(.31) };
  }
  const bay = code === 'C09' && publicWalk[station];
  if (!bay) return { stop: mark, hover: perch };
  const [x, z] = bay;
  return { stop: new Vector3(x, .002, z), hover: new Vector3(x + (station === 'B' ? .92 : -.92), .08, z + .15) };
}

export function ironTrail(code: string, from: Vector3, to: Vector3) {
  const bends = aisles[code]?.filter(([x]) => x > Math.min(from.x, to.x) && x < Math.max(from.x, to.x));
  if (!bends?.length) return new LineCurve3(from, to);
  if (from.x > to.x) bends.reverse();
  return new CatmullRomCurve3([from, ...bends.map(([x, z]) => new Vector3(x, .002, z)), to]);
}

interface Traveller { scene: Object3D; animations: AnimationClip[] }
function traveller({ scene, animations }: Traveller, name: 'walk' | 'fly') {
  const mixer = new AnimationMixer(scene);
  const clip = animations.find(animation => animation.name === name);
  const action = clip && mixer.clipAction(clip);
  let departure = 0;
  return {
    aim(duration: number) {
      departure = scene.rotation.y;
      // Both feet pass through neutral twice per clip. Come to rest on
      // one of those beats, accounting for an interrupted stride.
      if (name === 'walk' && action && clip && duration) {
        const half = clip.duration / 2;
        const step = action.time / half;
        const arrival = Math.round(step + duration * 3);
        action.timeScale = (arrival - step) * half / duration;
      }
    },
    move(end: Vector3, heading: number, direction: number, turn: number, seconds: number) {
      if (turn === 1) {
        action?.stop();
        scene.position.copy(end);
        scene.rotation.y = heading;
      } else {
        action?.play();
        mixer.update(seconds);
        // Take the short turn out of the current pose, even on a reversal.
        const start = turn < 0 ? departure : direction;
        const angle = (turn < 0 ? direction : heading) - start;
        const t = turn < 0 ? turn + 1 : turn;
        scene.rotation.y = start + Math.atan2(Math.sin(angle), Math.cos(angle)) * t * t * (3 - 2 * t);
      }
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
    },
  };
}

/** Like the Wilderness, travel at 5.4 units per second. The station owns
 * the destination. This presentation can be interrupted without a game action. */
export function ironWalk(canvas: HTMLCanvasElement, apprentice: Traveller, photon: Traveller,
  tailoring: Object3D, shadow: { boots: Object3D; wings: Object3D },
  paint: () => void, unavailable: () => void, signal: AbortSignal, code: string) {
  const doc = canvas.ownerDocument, win = doc.defaultView!;
  const system = win.matchMedia('(prefers-reduced-motion: reduce)');
  const city = canvas.closest<HTMLElement>('.nq-city-visit');
  const walker = traveller(apprentice, 'walk'), scout = traveller(photon, 'fly');
  const boot = apprentice.scene.position, wing = photon.scene.position, tangent = new Vector3();
  let target: string | undefined, frame = 0;
  let previous: number | undefined;
  const pause = () => { previous = undefined; };
  doc.addEventListener('visibilitychange', pause, { signal });
  function reduced() {
    const setting = city?.dataset['motion'] ?? 'system';
    return setting === 'on' || (setting === 'system' && system.matches);
  }

  return {
    place(mark: Vector3, perch: Vector3, facing: number, bearing: number, low: boolean, station: string) {
      // Resizes, tool readings and dialogue do not restart a walk.
      if (target === station && !low && !reduced()) return;
      win.cancelAnimationFrame(frame);
      const animate = !!target && station !== 'entry' && !low && !reduced();
      target = station;
      canvas.dataset['at'] = station;
      const { stop, hover } = ironStop(code, station, mark, perch);
      const route = animate && !boot.equals(stop) ? ironTrail(code, boot.clone(), stop) : null;
      // Give even the two adjacent Foundry marks time for a visible step.
      const duration = route ? Math.max(.36, route.getLength() / 5.4) : 0;
      const turnTime = Math.min(.16, duration / 4);
      const lead = wing.clone().sub(boot), offset = hover.clone().sub(stop);
      const arc = lead.x * offset.x < 0 ? Math.max(0, 1.15 - Math.max(lead.z, offset.z)) : 0;
      walker.aim(duration);
      scout.aim(duration);
      let elapsed = 0;
      function pose(time: number, seconds: number) {
        let direction = facing;
        let turn = 1;
        if (route && time < duration) {
          // Ease into a stride and ease back to rest. Beyond the short
          // turns the distance travelled is proportional to elapsed time.
          const edge = Math.min(time, duration - time);
          const t = Math.min(1, edge / turnTime);
          const eased = edge * t * (2 - t);
          const fraction = time < duration / 2 ? eased / duration : 1 - eased / duration;
          turn = time < duration / 2 ? t - 1 : 1 - t;
          route.getPointAt(fraction, boot);
          route.getTangentAt(fraction, tangent);
          direction = Math.atan2(tangent.x, tangent.z);
          // When Photon swaps shoulders, fly round the apprentice's face.
          wing.lerpVectors(lead, offset, fraction).add(boot);
          wing.z += arc * Math.sin(Math.PI * fraction);
        }
        walker.move(stop, facing, direction, turn, seconds);
        scout.move(hover, bearing, direction, turn, seconds);
        tailoring.position.copy(boot);
        tailoring.rotation.y = apprentice.scene.rotation.y;
        shadow.boots.position.copy(boot);
        shadow.boots.position.y += .025;
        shadow.wings.position.copy(wing);
        shadow.wings.position.y = shadow.boots.position.y;
        canvas.dataset['playerFoot'] = [boot.x, boot.y, boot.z].map(n => n.toFixed(3)).join(',');
        if (turn === 1) delete canvas.dataset['walking'];
      }
      function step(now: number) {
        if (signal.aborted) return;
        try {
          const seconds = Math.max(0, now - (previous ?? now)) / 1000;
          previous = now;
          elapsed = reduced() ? duration : elapsed + seconds;
          pose(elapsed, seconds);
          paint();
          if (elapsed < duration && !signal.aborted) frame = win.requestAnimationFrame(step);
        } catch { unavailable(); }
      }
      if (!duration) return pose(0, 0);
      canvas.dataset['walking'] = 'true';
      pose(0, 0);
      previous = win.performance.now();
      frame = win.requestAnimationFrame(step);
    },
    dispose() {
      win.cancelAnimationFrame(frame);
      walker.dispose();
      scout.dispose();
    },
  };
}
