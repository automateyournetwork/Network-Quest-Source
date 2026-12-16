// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { preventHeldActivation } from '../ui/accessibility';
import { decodeRoomImage, startMediaDeadline } from './recovery';
import './iron-city-scenes.css';

const sheet = import.meta.env.BASE_URL + 'assets/spec002/characters/recursive/hearing.webp';
const columns = 5, width = 480, height = 512;
const recovered = new WeakMap<Document, string>();
export const witnessPoses = [
  { frame:0, begins:0, text:'One sealed letter. Lamps dark.' },
  { frame:6, begins:5, text:'Letter raised. Left lamp on.' },
  { frame:13, begins:9, text:'The other wing offers a copy.' },
  { frame:19, begins:16, text:'Two lights. One letter counted twice.' },
] as const;
const last = witnessPoses[3].frame;
type Motion = 'playing' | 'paused' | 'held' | 'finished';

export function nextWitnessPose(frame: number) {
  return witnessPoses.find(pose => pose.frame > frame)?.frame ?? last;
}

/** C01 and C04 keep their working models. At the open C11 hearing one
 * camera crop takes CH04's place. Move that same surface to the speaking
 * folio for a close look. Nothing here can inspect or advance a trial. */
export function mountWitness(art: HTMLElement, witness: HTMLButtonElement, redraw: () => void) {
  const doc = art.ownerDocument, scope = doc.defaultView!;
  const stage = art.parentElement!;
  const city = stage.closest<HTMLElement>('.nq-city-visit');
  const system = scope.matchMedia('(prefers-reduced-motion: reduce)');
  const owner = new AbortController();
  const canvas = doc.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'hall-performance';
  const brush = canvas.getContext('2d');
  const retry = doc.createElement('button');
  retry.type = 'button';
  retry.className = 'hall-demo-retry';
  retry.textContent = 'Retry demonstration';
  retry.onkeydown = preventHeldActivation;
  retry.onclick = () => { if (retry.isConnected && !pending) void load(); };

  let image: HTMLImageElement | undefined;
  let pending: AbortController | undefined;
  let controls: ReturnType<typeof createControls> | undefined;
  let timer: number | undefined;
  let mode = 'text', frame = 0;
  let motion: Motion = 'held';

  function manual() {
    const setting = city?.dataset['motion'] ?? 'system';
    return !image || mode !== 'illustrated' || setting === 'on' || (setting === 'system' && system.matches);
  }

  function createControls() {
    const group = doc.createElement('section');
    group.className = 'hall-demo';
    group.setAttribute('role','group');
    group.setAttribute('aria-label','Mirror demonstration');
    const glass = doc.createElement('div');
    glass.className = 'hall-demo-glass';
    const paper = doc.createElement('div');
    group.append(glass, paper);
    const title = doc.createElement('h3');
    title.textContent = 'The mirror trick';
    const caption = doc.createElement('p');
    caption.setAttribute('role','status');
    const note = doc.createElement('p');
    note.textContent = 'The mirror is acting. A copy count alone cannot identify a fault. Close and press 6 to check C5 and look for a gateway reply.';
    const levers = doc.createElement('div');
    levers.className = 'hall-demo-levers';
    paper.append(title, caption, levers, note);

    // With a tall folio, native button focus alone can leave the actor
    // just above the scrollport. Keep the lever and pose together when
    // they fit. Let the browser reveal the focused button otherwise.
    function reveal() {
      const panel = group.closest('dialog[open]');
      if (!panel || !glass.contains(canvas) || !levers.contains(doc.activeElement)) return;
      const top = glass.getBoundingClientRect().top;
      const bottom = levers.getBoundingClientRect().bottom;
      const edge = panel.getBoundingClientRect().top + panel.clientTop;
      if (bottom - top <= panel.clientHeight - 12 && (top < edge || bottom > edge + panel.clientHeight)) {
        panel.scrollTop += top-edge-6;
      }
    }
    levers.addEventListener('focusin', () => {
      // A press can focus a lever before click. Scrolling it out from under
      // the pointer then loses the click. Reveal on keyboard focus or after
      // activation in the click handler below.
      if (doc.activeElement?.matches(':focus-visible')) reveal();
    });

    function name(button: HTMLButtonElement, label: string) {
      if (button.textContent === label) return;
      button.textContent = label;
      button.setAttribute('aria-label',label + ' demonstration');
    }
    function button(label: string, action: () => void) {
      const lever = doc.createElement('button');
      lever.type = 'button';
      name(lever,label);
      lever.onkeydown = preventHeldActivation;
      lever.onclick = () => {
        if (!group.closest('dialog[open]') || lever.hidden || lever.getAttribute('aria-disabled') === 'true') return;
        action();
        reveal();
      };
      levers.append(lever);
      return lever;
    }
    const pause = button('Pause', () => show(frame, motion === 'playing' ? 'paused' : 'playing'));
    const step = button('Step', () => show(nextWitnessPose(frame), manual() ? 'held' : 'paused'));
    const skip = button('Skip', () => show(last,'finished'));
    button('Replay', () => show(0, manual() ? 'held' : 'playing'));
    return {
      group, glass, levers, step,
      read() {
        const beat = witnessPoses.filter(pose => pose.begins <= frame).length - 1;
        const label = (beat+1) + ' of 4 · ' + witnessPoses[beat]!.text;
        if (caption.textContent !== label) caption.textContent = label;
        pause.hidden = manual();
        name(pause, motion === 'playing' || motion === 'finished' ? 'Pause' : 'Resume');
        for (const control of [pause,step,skip]) control.setAttribute('aria-disabled',String(frame === last));
      },
    };
  }

  // The 12 fps in-betweens play once. Give each marked pose time to read,
  // including on a slow device. Never seek by wall time past a caption.
  function show(at: number, state: Motion) {
    scope.clearTimeout(timer);
    frame = at;
    motion = at === last ? 'finished' : state;
    for (const element of [canvas,controls?.group]) if (element) {
      element.dataset['motion'] = motion;
      element.dataset['frame'] = String(frame);
    }
    if (image && brush) {
      brush.clearRect(0,0,width,height);
      brush.drawImage(image,frame%columns*width,Math.floor(frame/columns)*height,width,height,0,0,width,height);
    }
    controls?.read();
    if (motion === 'playing') {
      timer = scope.setTimeout(() => show(frame+1,'playing'),
        witnessPoses.some(beat => beat.frame === frame) ? 1250 : 1000/12);
    }
  }

  function settle() {
    if (manual() && motion === 'playing') show(controls ? nextWitnessPose(frame) : last,'held');
    else controls?.read();
  }
  const observer = new scope.MutationObserver(settle);
  if (city) observer.observe(city,{attributes:true,attributeFilter:['data-motion']});
  system.addEventListener('change',settle,{signal:owner.signal});

  function place() {
    if (image) (controls?.glass ?? art).append(canvas);
    if (stage.dataset['witness'] === 'fallback' || retry.isConnected) (controls?.levers ?? stage).append(retry);
  }

  async function load() {
    const request = pending = new AbortController();
    const candidate = doc.createElement('img');
    const url = recovered.get(doc) ?? sheet;
    stage.dataset['witness'] = 'loading';
    retry.setAttribute('aria-disabled','true');
    // Removing src need not settle an outstanding decode(). Return the
    // lever at the deadline itself. A late image cannot own its successor.
    function fail() {
      if (pending !== request) return;
      pending = undefined;
      request.abort();
      // A browser may cache even a decoded 200 with the wrong dimensions.
      // Pin the replacement URL for later room visits in this document.
      recovered.set(doc,sheet + '?retry=' + crypto.randomUUID());
      stage.dataset['witness'] = 'fallback';
      retry.removeAttribute('aria-disabled');
      place();
    }
    const cancel = startMediaDeadline(fail);
    request.signal.addEventListener('abort',cancel,{once:true});
    try {
      await decodeRoomImage(candidate,url,request.signal);
      if (!brush || candidate.naturalWidth !== width*columns || candidate.naturalHeight !== height*4) {
        throw Error('Unusable witness sheet');
      }
    } catch {
      fail();
      return;
    } finally {
      cancel();
    }
    if (pending !== request) return;
    pending = undefined;
    const restore = doc.activeElement === retry;
    retry.remove();
    image = candidate;
    stage.dataset['witness'] = 'ready';
    place();
    redraw();
    // A delayed arrival respects any steps taken with the written account.
    if (controls) show(frame, manual() ? 'held' : 'paused');
    else if (manual()) show(last,'finished');
    else show(0,'playing');
    if (restore) {
      const target = controls?.step ?? witness;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }

  function release() {
    scope.clearTimeout(timer);
    const retiring = pending;
    pending = undefined;
    retiring?.abort();
    image?.removeAttribute('src');
    image = undefined;
    retry.remove();
    canvas.remove();
    delete stage.dataset['witness'];
  }
  function dismiss() {
    if (!controls) return;
    controls.group.remove();
    controls = undefined;
    place();
    show(last,'finished');
  }
  return {
    draw(detail: string) {
      mode = detail;
      if (mode === 'text') release();
      else if (!stage.dataset['witness']) void load();
      else settle();
    },
    open(panel: HTMLDialogElement) {
      dismiss();
      const current = controls = createControls();
      panel.append(current.group);
      place();
      show(0,manual() ? 'held' : 'playing');
      panel.addEventListener('close',function closed() {
        // close is queued. A rapid re-open may already own this dialog.
        if (panel.open && controls === current && panel.contains(current.group)) return;
        panel.removeEventListener('close',closed);
        if (controls === current) dismiss();
      },{signal:owner.signal});
    },
    dispose() {
      owner.abort();
      observer.disconnect();
      release();
    },
  };
}
