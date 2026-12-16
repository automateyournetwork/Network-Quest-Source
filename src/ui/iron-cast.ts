// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { AnimationMixer, LoopOnce, type AnimationClip, type Object3D } from 'three';
import type { IronView } from './iron-model';

interface Actor {
  readonly tag: string;
  readonly slug: string;
  readonly actions: readonly string[];
  /** A round peephole in the open instrument, in 1200-unit camera space. */
  readonly cameo?: { size: number; lift: number };
  readonly pose: (view: IronView) => string;
}

/** The actor uses the named survey pin, independently of any machine at
 * the same station. The C09 witness has its own report-driven adapter. */
export const residents: Readonly<Record<string, readonly Actor[]>> = {
  C01: [
    { tag: 'CH06', slug: 'customs-heron', actions: ['Stand','Inspect'],
      pose: ({ switches: s }) => s['meter_pass'] || s['meter_fail'] ? 'Inspect' : 'Stand' },
    { tag: 'CH07', slug: 'copper-postmouse', actions: ['Stand','Present'],
      pose: ({ walk }) => walk === '2' ? 'Present' : 'Stand' },
  ],
  C02: [
    { tag: 'CH08', slug: 'preamble-drummer', actions: ['Stand','Count'],
      pose: ({ switches: s }) => s['loaded'] ? 'Count' : 'Stand' },
    { tag: 'CH09', slug: 'padding-tailor', actions: ['Stand','Measure'],
      pose: ({ switches: s }) => s['loaded'] ? 'Measure' : 'Stand' },
    { tag: 'CH10', slug: 'crc-smith', actions: ['Stand','Compare'],
      pose: ({ switches: s }) => s['printed'] ? 'Compare' : 'Stand' },
  ],
  C03: [
    { tag: 'CH05', slug: 'ledger-moth', actions: ['Stand','Bookmark'],
      pose: view => view.walk === '2' || Object.values(view.switches).some(Boolean) ? 'Bookmark' : 'Stand' },
    { tag: 'CH11', slug: 'address-bellringer', actions: ['Stand','Ring'],
      pose: ({ switches: s }) => Object.entries(s).some(([key, lit]) => key.startsWith('in_') && lit) ? 'Ring' : 'Stand' },
  ],
  C04: [
    { tag: 'CH02', slug: 'arp-seal', actions: ['Stand','Call','Listen','Stamp','Wait'],
      cameo: { size: 165, lift: 51 }, pose: view => view.pose ?? 'Stand' },
    { tag: 'CH12', slug: 'cache-otter', actions: ['Stand','Consult'],
      pose: ({ pose }) => pose === 'Listen' || pose === 'Stamp' ? 'Consult' : 'Stand' },
    { tag: 'CH13', slug: 'quay-lamplighter', actions: ['Stand','Raise'],
      pose: ({ pose }) => pose === 'Call' || pose === 'Wait' ? 'Raise' : 'Stand' },
  ],
  C05: [
    { tag: 'CH14', slug: 'district-dyer', actions: ['Stand','Paint'],
      pose: ({ switches: s }) => s['swapped'] ? 'Paint' : 'Stand' },
    { tag: 'CH15', slug: 'voice-finch', actions: ['Stand','Trill'],
      pose: ({ switches: s }) => s['office'] ? 'Trill' : 'Stand' },
  ],
  C06: [
    { tag: 'CH16', slug: 'native-ferryman', actions: ['Stand','Sound'],
      pose: ({ switches: s }) => s['west'] && s['east'] ? 'Sound' : 'Stand' },
    { tag: 'CH17', slug: 'tag-weaver', actions: ['Stand','Stitch'],
      pose: ({ switches: s }) => s['ten'] || s['twenty'] ? 'Stitch' : 'Stand' },
  ],
  C07: [
    { tag: 'CH01', slug: 'switchmaster', actions: ['Stand','Mirror','Nod'],
      pose: view => !view.switches['open'] ? 'Nod' : view.walk === 'entry' ? 'Stand' : 'Mirror' },
    { tag: 'CH18', slug: 'root-bailiff', actions: ['Stand','Seal'],
      pose: ({ switches: s }) => s['alder'] || s['birch'] ? 'Seal' : 'Stand' },
    { tag: 'CH19', slug: 'bpdu-courier', actions: ['Stand','Report'],
      pose: ({ switches: s }) => s['offline'] ? 'Report' : 'Stand' },
  ],
  C08: [
    { tag: 'CH20', slug: 'rooftop-swift', actions: ['Stand','Lift'],
      pose: ({ switches: s }) => s['excellent'] ? 'Lift' : 'Stand' },
    { tag: 'CH21', slug: 'association-keeper', actions: ['Stand','Consult'],
      pose: ({ switches: s }) => s['closed'] === false ? 'Consult' : 'Stand' },
  ],
  C10: [
    { tag: 'CH22', slug: 'lacp-chainwright', actions: ['Stand','Weigh'],
      pose: ({ switches: s }) => s['unread'] === false ? 'Weigh' : 'Stand' },
    { tag: 'CH23', slug: 'optical-diver', actions: ['Stand','Inspect'],
      pose: ({ switches: s }) => s['covered'] === false ? 'Inspect' : 'Stand' },
  ],
  C11: [
    { tag: 'CH04', slug: 'recursive', actions: ['Stand','Offer'],
      pose: view => view.walk === 'entry' ? 'Stand' : 'Offer' },
    { tag: 'CH24', slug: 'mirror-inspector', actions: ['Stand','Reflect'],
      pose: ({ switches: s }) => s['hearing'] && (s['silent'] || s['confirmed']) ? 'Reflect' : 'Stand' },
  ],
  C12: [
    { tag: 'CH25', slug: 'wilderness-postmistress', actions: ['Stand','Receive'],
      pose: ({ switches: s }) => s['received'] ? 'Receive' : 'Stand' },
  ],
};

export function registerResident(room: Object3D, code: string, role: Actor,
  model: Object3D, clips: readonly AnimationClip[]) {
  const pin = room.getObjectByName(code + '_' + role.tag);
  const body = model.getObjectByName(role.tag + '_body');
  if (!pin || !body || body.userData['assetId'] !== 'spec002:ASSET-' + role.tag
    || body.userData['anchor'] !== pin.name || body.userData['subject'] !== 'spec002:CHAR-' + role.slug
    || !body.getObjectByName(role.tag + '_shade')) throw Error('Unregistered ' + role.slug);
  const mixer = new AnimationMixer(body);
  const takes = new Map(role.actions.map(name => {
    const clip = clips.find(c => c.name === name);
    if (!clip || !clip.duration || !clip.tracks.length) throw Error('Missing ' + role.slug + ' action ' + name);
    return [name, mixer.clipAction(clip).setLoop(LoopOnce, 1)];
  }));
  body.position.copy(pin.position);
  const study = room.getObjectByName(code + '_resident_' + role.tag);
  if (study) study.visible = false;
  let action: ReturnType<typeof mixer.clipAction> | undefined;
  return {
    role, body,
    select(name: string) {
      action?.stop();
      action = takes.get(name)!.reset().play();
      action.paused = true;
      return action.getClip().duration;
    },
    seek(time: number) {
      if (!action) return;
      action.time = Math.min(time, action.getClip().duration);
      mixer.update(0);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(body);
    },
  };
}

/** One untimed gesture on an observed change. No animation loop runs at
 * rest. Settle immediately on low detail or an effective motion change. */
export function playResidents(canvas: HTMLCanvasElement, actors: ReturnType<typeof registerResident>[],
  paint: () => void, unavailable: () => void, signal: AbortSignal) {
  const scope = canvas.ownerDocument.defaultView!;
  const system = scope.matchMedia('(prefers-reduced-motion: reduce)');
  const city = canvas.closest<HTMLElement>('.nq-city-visit');
  let frame: number | undefined, start = 0, duration = 0;
  canvas.dataset['cast'] = actors.map(a => a.role.tag).join(' ');
  function reduced() {
    const setting = city?.dataset['motion'] ?? 'system';
    return setting === 'on' || (setting === 'system' && system.matches);
  }
  function stop() {
    if (frame !== undefined) scope.cancelAnimationFrame(frame);
    frame = undefined;
  }
  function render(time: number) {
    for (const actor of actors) actor.seek(time);
    canvas.dataset['rig'] = time < duration ? 'moving' : 'still';
    paint();
    if (time < duration) frame = scope.requestAnimationFrame(advance);
  }
  function advance(now: number) {
    frame = undefined;
    if (signal.aborted) return;
    try { render(reduced() ? duration : Math.max(0, (now-start)/1000)); }
    catch { unavailable(); }
  }
  function settle() {
    if (frame !== undefined && reduced()) {
      stop();
      advance(scope.performance.now());
    }
  }
  const observer = new scope.MutationObserver(settle);
  if (city) observer.observe(city, { attributes: true, attributeFilter: ['data-motion'] });
  system.addEventListener('change', settle, { signal });
  return {
    show(view: IronView) {
      const names = actors.map(a => a.role.pose(view));
      const key = names.join(' ');
      if (key === canvas.dataset['pose']) {
        if (frame !== undefined && view.mode === 'low') {
          stop();
          render(duration);
        } else paint();
        return;
      }
      stop();
      canvas.dataset['pose'] = key;
      duration = Math.max(...actors.map((a, i) => a.select(names[i]!)));
      start = scope.performance.now();
      render(view.mode === 'low' || reduced() ? duration : 0);
    },
    dispose() {
      stop();
      observer.disconnect();
      for (const actor of actors) actor.dispose();
    },
  };
}
