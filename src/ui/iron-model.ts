// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { openIronScene } from './iron-scene';
import './iron-model.css';

// Fractions of the registered camera's viewport. A room owns its last
// projection, so a slow model cannot publish points into another room.
export interface IronPoint { x: number; y: number }
export const ironPoints = new WeakMap<HTMLElement, ReadonlyMap<string, IronPoint>>();

export interface IronView {
  readonly mode: string;
  readonly walk: string;
  readonly pose?: string;
  /** Keys are Blender collections. The caller owns the observations. */
  readonly switches: Readonly<Record<string, boolean>>;
}

/** Keep the engraving and native controls in place even if the model or
 * the GPU fails. No loading path owns focus, progression or measurements. */
export function mountIronModel(art: HTMLElement, room: string, failed: () => void) {
  let scene: Awaited<ReturnType<typeof openIronScene>> | undefined;
  let pending: IronView | undefined, request: AbortController | undefined;
  let blocked = false;
  const detail = art.ownerDocument.createElement('canvas');
  detail.setAttribute('aria-hidden', 'true');
  detail.className = 'iron-cutaway';
  detail.hidden = true;
  const cameo = art.ownerDocument.createElement('canvas');
  cameo.className = 'iron-cameo';
  cameo.setAttribute('aria-hidden', 'true');
  cameo.width = cameo.height = 160;
  cameo.hidden = true;

  const retryArt = art.ownerDocument.createElement('button');
  retryArt.type = 'button';
  retryArt.textContent = 'Retry scenery';
  retryArt.title = 'Scenery unavailable';
  retryArt.onclick = () => {
    art.parentElement?.querySelector('select')?.focus();
    scene?.retryArt();
  };
  function artUnavailable(failed: boolean) {
    const stage = art.parentElement;
    if (!stage || !failed) return retryArt.remove();
    const legend = stage.querySelector('.city-legend');
    retryArt.className = legend ? 'city-recast iron-paint-retry' : 'iron-recast';
    (legend ?? stage).append(retryArt);
  }

  function release() {
    request?.abort();
    request = undefined;
    scene?.dispose();
    scene = undefined;
    detail.hidden = cameo.hidden = true;
    ironPoints.delete(art);
    delete art.dataset['model'];
  }
  function fail() {
    blocked = true;
    release();
    art.dataset['model'] = 'fallback';
    failed();
  }
  function display() {
    if (!pending) return;
    const { width, height } = art.getBoundingClientRect();
    if (pending.mode === 'text' || !width || !height) {
      release();
      return;
    }
    if (blocked) return;
    if (scene) {
      try {
        scene.draw(pending, width, height);
        if (detail.isConnected && detail.hidden) scene.inspect(detail);
        art.dataset['model'] = 'ready';
      } catch {
        fail();
      }
    } else if (!request) {
      request = new AbortController();
      const { signal } = request;
      art.dataset['model'] = 'loading';
      void import('./iron-scene').then(async ({ openIronScene }) => {
        signal.throwIfAborted();
        const loaded = await openIronScene(art, room, signal, fail, cameo, artUnavailable);
        if (signal.aborted) return loaded.dispose();
        scene = loaded;
        display();
      }).catch(() => {
        if (!signal.aborted) fail();
      });
    }
  }
  const layout = new ResizeObserver(display);
  layout.observe(art);
  return {
    draw(view: IronView) {
      pending = view;
      display();
    },
    cameo,
    closeup() {
      try { scene?.inspect(detail); } catch { fail(); }
      return detail;
    },
    retry() { blocked = false; display(); },
    dispose() {
      layout.disconnect();
      pending = undefined;
      release();
    },
  };
}

/** The camera marks and enamel plates are independent of the saved position. */
export function mountStationModel(art: HTMLElement, controls: HTMLElement, target: HTMLButtonElement,
  code: string, read: () => { switches: Record<string,boolean>; reading: string; pose?: string }, stops: 2 | 3) {
  const retry = art.ownerDocument.createElement('button');
  retry.className = 'city-recast';
  retry.type = 'button';
  retry.textContent = 'Model unavailable · Retry';
  retry.hidden = true;
  controls.append(retry);
  const model = mountIronModel(art,code,()=>{ retry.hidden = false; });
  retry.onclick = () => {
    retry.hidden = true;
    target.focus();
    model.retry();
  };
  // A second Walk goes round to the other side of the same instrument.
  // This is a presentation mark, independent of evidence or safe position.
  let mark = -1;
  return {
    draw(mode: string, step = false) {
      if (step) mark = (mark + 1) % stops;
      const { switches, pose } = read();
      model.draw({ mode, switches, ...(pose ? { pose } : {}), walk:mark < 0 ? 'entry' : String(mark) });
    },
    cameo: model.cameo,
    inspect(page: HTMLElement) {
      const { reading } = read();
      if (!reading) return;
      const readings = page.ownerDocument.createElement('p');
      readings.textContent = reading;
      page.append(model.closeup(),readings);
    },
    dispose: model.dispose,
  };
}
