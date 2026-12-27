// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { residents } from '../state/city-companions';
import { ironPoints, type IronPoint } from './iron-model';

const equipment = '.post-object, .brass-instruments > button, .city-instrument';
const ports = '.canopy-leaf';
const speakers = '.city-call, .court-leaf, .hall-witness';
const tools = '.brass-post, .practice-key, .city-job, .city-watch, .city-protection';
const walks = '.city-passages > button, .city-exits, .city-journey > div > button:first-child';
const subjects = [equipment, ports, speakers, tools, walks].join(', ');
const commands: Record<string, string> = { Walk: 'Walk to', Look: 'Look at', Talk: 'Talk to', Use: 'Use' };

function nameOf(control: HTMLElement, verb: string) {
  const prefix = control.querySelector('.post-label .canopy-heading')?.textContent;
  const noun = control.querySelector('.post-noun')?.textContent;
  if (prefix && noun) return [prefix.trim(), noun] as const;
  const copy = control.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('kbd, [aria-hidden="true"], svg, img, small').forEach(e => e.remove());
  const subject = control.dataset['leaf'] ?? (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (verb === 'Talk' && control.matches('.brass-instruments > button')) return ['Ask the Switchmaster about', subject] as const;
  if (control.matches(speakers)) return ['Talk to', subject.replace(/^Talk to /, '')] as const;
  if (control.matches(walks)) return ['Walk to', subject.replace(/^Walk (?:back )?to /, '')] as const;
  if (control.matches('.city-job')) return ['Read', subject.replace(/^Read /, '')] as const;
  if (control.matches('.practice-key')) return ['Practice', subject.replace(/^Practice /, '')] as const;
  return [control.matches(tools) ? 'Use' : commands[verb]!, subject] as const;
}

type Target = {
  control?: HTMLElement;
  point?: IronPoint;
  command: string;
  subject: string;
  activate: () => void;
};

/** Use the room's actual camera and verbs. The underlying buttons are also
 * available in text mode and the Scene list, without a WebGL dependency. */
export function mountCityPointers(scene: HTMLElement, talk: (id: string) => void) {
  const doc = scene.ownerDocument, room = scene.querySelector<HTMLElement>('.iron-room')!;
  const surface = room.querySelector<HTMLElement>('.city-surface')!;
  const code = surface.dataset['room']!;
  const art = surface.querySelector<HTMLElement>('.post-view,.brass-art,.city-print');
  const layer = doc.createElement('span');
  layer.className = 'city-pointers';
  layer.setAttribute('aria-hidden', 'true');
  surface.append(layer);
  const caption = doc.createElement('span');
  caption.className = 'city-pointer-caption';
  caption.hidden = true;
  layer.append(caption);
  let frame = 0, hovered: HTMLElement | null = null;
  const shown = (el: HTMLElement) => el.isConnected && !el.closest('[hidden],dialog:not([open])')
    && !el.matches(':disabled, [aria-disabled="true"]') && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0;
  const anchor = (el: HTMLElement) => (el.querySelector('.post-plaque') ?? el).getBoundingClientRect();
  const selected = () => room.querySelector('.nq-game-toolbar [aria-pressed=true]')?.getAttribute('aria-label') ?? 'Look';
  function targets(verb: string, list = false) {
    const points = art && art.dataset['model'] === 'ready' ? ironPoints.get(art) : undefined;
    const results: Target[] = [];
    const controls = [...surface.querySelectorAll<HTMLButtonElement>(subjects)].filter(shown);
    const instruments = controls.filter(el => el.matches(equipment));
    const speaker = controls.find(el => el.matches('.city-call'));
    const locals = residents.filter(r => r.roomId === 'spec002:' + code);
    if (verb === 'Talk' && code !== 'C09') {
      for (const person of locals) {
        const control = controls.find(el => el.matches('.city-call,.hall-witness')
          && nameOf(el, verb)[1].replace(/^The /, '') === person.name.replace(/^The /, ''));
        const point = points?.get(person.id);
        results.push({ command: 'Talk to', subject: person.name, ...(point && {point}), ...(control && {control}),
          activate: control ? () => click(control) : () => talk(person.id) });
      }
      // The first two workshops each have three topics for Photon. The
      // resident rigs and the traveller are separate speaking targets.
      // On the painting one marker follows Photon. In Scene each topic
      // must remain available by name, even without a rig or a pointer.
      const topic = !list && instruments.find(el => el.getAttribute('aria-current') === 'true');
      if (topic) {
        const actor = surface.querySelector('.post-travellers')?.getBoundingClientRect();
        const bounds = art?.getBoundingClientRect();
        const point = points?.get('photon') ?? (actor && bounds && bounds.width && bounds.height
          ? {x:(actor.left + actor.width * .8 - bounds.left) / bounds.width, y:(actor.top - bounds.top) / bounds.height} : undefined);
        results.push({ command:'Talk to', subject:'Photon', control:topic, ...(point && {point}), activate:() => click(topic) });
      }
    }
    for (const control of controls) {
      if (results.some(t => t.control === control)) continue;
      if (control.matches(tools) && verb !== 'Use') continue;
      if (control.matches(speakers) && verb !== 'Talk') continue;
      if (control.matches(walks) && (list || verb !== 'Walk')) continue;
      if (verb === 'Talk' && control.matches(equipment) && (speaker ||
          (!list && (control.matches('.post-object') || (points && control.matches('.brass-instruments > button')))))) continue;
      const [command, subject] = nameOf(control, verb);
      if (list) {
        const bridge = control.dataset['bridge'];
        const leaf = bridge && control.matches(ports) && bridge + ' · ' + subject;
        results.push({ control, command, subject: leaf || subject, activate: () => click(control) });
        continue;
      }
      const index = instruments.indexOf(control);
      // The single station occupies the centre socket except in the Hall,
      // where the docket reader is left of the messenger assembly.
      const slot = instruments.length > 1 ? index : code === 'C11' ? 0 : 1;
      const point = index < 0 ? undefined : points?.get('tool_' + slot) ??
        { x: instruments.length > 1 ? (index + .5) / instruments.length : .46, y: .32 };
      results.push({ control, command, subject, ...(point && {point}), activate: () => click(control) });
    }
    return results;
  }
  function click(control: HTMLElement) {
    if (!shown(control) || scene.closest('[inert],[hidden]') || scene.querySelector('dialog[open]')) return;
    control.focus({preventScroll:true});
    control.click();
  }
  const marks = new Map<string, HTMLElement>();
  function draw() {
    frame = 0;
    layer.hidden = room.dataset['mode'] === 'text' || scene.inert || !!scene.querySelector('dialog[open]');
    if (layer.hidden) return;
    const bounds = layer.getBoundingClientRect(), picture = art?.getBoundingClientRect();
    const verb = selected();
    const live = new Set<string>();
    const canopy = surface.querySelector('.canopy-stage')?.getBoundingClientRect();
    const compactCanopy = canopy && canopy.width < 800;
    const items = targets(verb);
    const fixed = items.filter(item => item.point).sort((a, b) => a.point!.x - b.point!.x);
    const small = !!picture && picture.width < 660;
    const occupied: DOMRect[] = [];
    const blockers = [...surface.querySelectorAll<HTMLElement>('button:not(.post-object),select,.post-plaque,.city-journey > p,.city-boundary')]
      .filter(shown).map(anchor);
    for (const [i, item] of items.entries()) {
      const { point, control, command, subject } = item;
      if (!control && !point) continue;
      const key = verb + ':' + i + ':' + subject;
      live.add(key);
      let marker = marks.get(key);
      if (!marker) {
        marker = doc.createElement('span');
        marker.className = 'city-marker';
        const arrow = doc.createElement('span');
        arrow.className = 'city-pointer';
        marker.append(arrow);
        layer.append(marker);
        marks.set(key, marker);
      }
      const arrow = marker.firstElementChild as HTMLElement;
      if (picture && point) {
        marker.dataset['art'] = '';
        marker.onclick = () => { if (selected() === verb && !layer.hidden) item.activate(); };
        const x = picture.left - bounds.left + picture.width * point.x;
        const y = picture.top - bounds.top + picture.height * point.y;
        const cx = Math.max(22, Math.min(bounds.width - 22, x));
        marker.style.left = cx + 'px';
        arrow.dataset['edge'] = 'top';
        let label = marker.querySelector<HTMLElement>('.nq-verb-label');
        if (!label) {
          label = doc.createElement('span');
          label.className = 'nq-verb-label';
          marker.append(label);
        }
        const copy = small ? subject.replace(/^the /, '') : subject;
        label.dataset['command'] = small && fixed.length > 1 ? commands[verb]! : command;
        if (label.textContent !== copy) label.textContent = copy;
        const column = picture.width / fixed.length;
        label.style.maxWidth = Math.min(250, Math.max(70, column - 6)) + 'px';
        // Fit each label between the real buttons and previously placed
        // speakers. Keep the tip at the subject, even by an edge or a dial.
        const w = label.offsetWidth, h = label.offsetHeight, half = w / 2 + 3;
        // A phone can project the right-hand tool close to the middle one.
        // Keep the captions in separate columns without moving their tips.
        const columns = small && fixed.length > 1;
        const start = columns ? picture.left - bounds.left + column * fixed.indexOf(item) : 0;
        const end = columns ? start + column : bounds.width;
        const center = Math.max(start + half, Math.min(end - half, cx));
        const top = picture.top - bounds.top, bottom = picture.bottom - bounds.top;
        const tip = Math.max(top + h + 23, Math.min(bottom - 2, y));
        const clear = (r: DOMRect) => [...blockers, ...occupied].every(b => b.right + 2 <= r.left ||
          b.left >= r.right + 2 || b.bottom + 2 <= r.top || b.top >= r.bottom + 2);
        let chosen = {left:center, y:tip};
        for (const [xOption, yOption] of [[center,tip],[center,tip - h - 5],[center,tip + h + 5],
          [cx - w / 2 + 8,tip],[cx + w / 2 - 8,tip],[center,tip - 2 * h - 8]] as const) {
          if (xOption < start + half || xOption > end - half || yOption < top + h + 22 || yOption > bottom) continue;
          if (clear(new DOMRect(bounds.left+xOption-w/2, bounds.top+yOption-h-21, w, h+21))) {
            chosen = {left:xOption, y:yOption};
            break;
          }
        }
        marker.style.top = chosen.y + 'px';
        label.style.left = (chosen.left - cx) + 'px';
        occupied.push(new DOMRect(bounds.left+chosen.left-w/2,bounds.top+chosen.y-h-21,w,h+21));
      } else if (control) {
        delete marker.dataset['art'];
        marker.onclick = null;
        marker.querySelector('.nq-verb-label')?.remove();
        const r = anchor(control);
        if (compactCanopy && control.dataset['leaf']) {
          const spaceLeft = r.left - bounds.left, spaceRight = bounds.right - r.right;
          const left = spaceLeft >= 26 && (spaceLeft <= spaceRight || spaceRight < 26);
          arrow.dataset['edge'] = left ? 'left' : 'right';
          marker.style.left = (left ? r.left - 15 : r.right + 15) - bounds.left + 'px';
          marker.style.top = r.top - bounds.top + r.height / 2 + 'px';
        } else {
          const below = r.top - bounds.top < 21;
          arrow.dataset['edge'] = below ? 'bottom' : 'top';
          marker.style.left = r.left - bounds.left + r.width / 2 + 'px';
          marker.style.top = (below ? r.bottom + 3 : r.top - 3) - bounds.top + 'px';
        }
      }
    }
    for (const [id, marker] of marks) if (!live.has(id)) { marker.remove(); marks.delete(id); }
    const active = hovered && shown(hovered) ? hovered : null;
    if (!active || (verb === 'Walk' && fixed.some(item => item.control === active))) {
      caption.hidden = true;
      return;
    }
    const [command, subject] = nameOf(active, verb);
    const r = anchor(active), b = doc.createElement('b');
    b.textContent = command + ' ';
    caption.replaceChildren(b, subject);
    caption.hidden = false;
    if (compactCanopy && active.dataset['leaf']) {
      caption.style.left = '50%';
      const viewport = surface.parentElement!.getBoundingClientRect();
      const bottom = Math.min(viewport.bottom, canopy.bottom) - 6;
      const left = bounds.left + (bounds.width - caption.offsetWidth) / 2;
      const right = left + caption.offsetWidth;
      const avoid = [...surface.querySelectorAll('.canopy-station,.canopy-leaf')].map(el => el.getBoundingClientRect());
      const edge = [bottom, ...avoid.map(rect => rect.top - 4)].find(y => y <= bottom && y - caption.offsetHeight >= viewport.top &&
        avoid.every(rect => rect.left >= right || rect.right <= left || rect.top >= y || rect.bottom <= y - caption.offsetHeight));
      caption.style.top = (edge ?? bottom) - bounds.top + 'px';
      return;
    }
    const half = caption.offsetWidth / 2;
    caption.style.left = Math.max(half + 2, Math.min(bounds.width - half - 2, r.left - bounds.left + r.width / 2)) + 'px';
    const top = Math.max(bounds.top, surface.parentElement!.getBoundingClientRect().top);
    const above = r.top - 22;
    caption.style.top = (above - caption.offsetHeight >= top ? above : r.bottom + 22 + caption.offsetHeight) - bounds.top + 'px';
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
  const over = (event: Event) => { hovered = (event.target as Element).closest<HTMLElement>(subjects); schedule(); };
  const leave = () => { hovered = null; schedule(); };
  const events = new AbortController(), { signal } = events;
  // The command rail stays in place on narrow screens even if the
  // player scrolled down to the wiring tray or the station's exits.
  scene.addEventListener('click', event => {
    if (room.dataset['mode'] === 'text' || !(event.target instanceof Element)
        || !event.target.closest('.nq-game-toolbar [aria-pressed]')) return;
    const viewport = surface.parentElement!;
    const area = viewport.getBoundingClientRect();
    let panel = art?.getBoundingClientRect();
    if (!panel) {
      const canopy = surface.querySelector('.canopy-stage')?.getBoundingClientRect();
      const leaf = surface.querySelector<HTMLElement>('.canopy-leaf[aria-current=true]:not([hidden])');
      hovered = selected() === 'Walk' ? null : leaf;
      schedule();
      panel = canopy && canopy.height <= area.height ? canopy : leaf?.getBoundingClientRect();
    }
    if (panel && (panel.top < area.top || panel.bottom > area.bottom)) {
      viewport.scrollTop += panel.top - area.top - Math.max(0, (area.height - panel.height) / 2);
    }
  }, {signal});
  art?.addEventListener('iron-travel', () => { if (selected() === 'Talk') schedule(); }, { signal });
  scene.addEventListener('pointerover', over, { signal });
  scene.addEventListener('focusin', over, { signal });
  scene.addEventListener('pointerleave', leave, { signal });
  scene.addEventListener('focusout', leave, { signal });
  addEventListener('resize', schedule, { signal });
  addEventListener('scroll', schedule, { signal, capture: true });
  const watch = new MutationObserver(records => { if (records.some(r => !layer.contains(r.target))) schedule(); });
  watch.observe(scene, { subtree: true, childList: true, attributes: true,
    attributeFilter: ['hidden','disabled','aria-disabled','class','style','open','inert','aria-pressed','data-model','data-mode','data-walked','data-place'] });
  const resize = new ResizeObserver(schedule);
  resize.observe(surface);
  if (art) resize.observe(art);
  schedule();
  return {
    choices: () => targets(selected(), true).map(item => ({label:item.command + ' ' + item.subject, activate:item.activate})),
    dispose() { events.abort(); watch.disconnect(); resize.disconnect(); cancelAnimationFrame(frame); layer.remove(); },
  };
}
