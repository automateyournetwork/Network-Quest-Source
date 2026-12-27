// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { mountW21, type W21Context, type W21Options } from '../../../../src/app/wilderness/W21.ts';
import type { GuestVerb } from '../../../../src/app/wilderness/guest-room.ts';
import type { QualifiedId } from '../../../../src/domain/types.ts';
import { containWindowTab, isPlainShortcut, preventHeldActivation } from '../../../../src/ui/accessibility.ts';
import { createActionBus } from '../../../../src/ui/action-bus.ts';
import { createAdventureFrame } from '../../../../src/ui/adventure-frame.ts';
import { createAppShell, type SemanticControl } from '../../../../src/ui/app-shell.ts';
import './guest.css';

const title = 'The Neighbourhood of Glowing Lanterns';
const verbs = { walk: 'Walk to', look: 'Look at', talk: 'Talk to', use: 'Use' } as const;
const tools = ['inventory', 'notebook', 'compendium', 'party'] as const;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** G3 standalone room in the released frame. No account, campaign or service dependency. */
export function mountLanterns(host: HTMLElement, options: W21Options = {}) {
  const doc = host.ownerDocument;
  const div = () => doc.createElement('div');
  function p(text: string) {
    const label = doc.createElement('p');
    label.textContent = text;
    return label;
  }
  function button(label: string, action: (opener: HTMLButtonElement) => void) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = () => action(b);
    return b;
  }
  const adventure = div(), saves = div(), sound = div(), menu = div(), settings = div();
  adventure.className = 'nq-adventure-host';
  const saving = div();
  saving.className = 'nq-save';
  saving.append(p('Guest'), p('This lantern trial stays in this tab. Reloading clears all recordings.'));
  saves.append(saving);
  const frame = createAdventureFrame(host, { adventure, saves, menu, sound, settings });
  const bus = createActionBus({ getContext: () => null });
  const shell = createAppShell(adventure, bus);
  const visual = div();
  frame.attach(shell, visual);
  shell.presentationHost.removeAttribute('aria-hidden');
  frame.element.addEventListener('keydown', preventHeldActivation, { capture: true });
  const stage = div();
  stage.className = 'nq-guest-stage';
  stage.dataset['room'] = 'W21';
  shell.presentationHost.append(stage);
  const reader = doc.createElement('dialog');
  reader.className = 'nq-guest-reader w21-reader';
  frame.element.append(reader);
  let closed: (() => void) | undefined, back: HTMLElement | undefined;
  let verb: GuestVerb = 'look';
  const captions: string[] = [];
  const controls: { label: string; id: QualifiedId; item: HTMLButtonElement }[] = [];
  const status = shell.element.querySelector<HTMLElement>('.nq-shell-status')!;
  const captionHost = status.parentElement!;
  const more = button('Read', opener => open('Full caption', p(status.textContent ?? ''), opener));
  more.setAttribute('aria-label', 'Read full caption');
  more.className = 'nq-guest-expand';
  more.hidden = true;
  captionHost.append(more);
  function fit() {
    if (status.parentElement !== captionHost) { more.hidden = true; return; }
    more.hidden = true;
    more.hidden = status.scrollHeight <= status.clientHeight + 1;
    shell.presentationHost.style.setProperty('--guest-speech', status.offsetHeight + 16 + 'px');
  }
  const size = new ResizeObserver(fit);
  size.observe(status);
  function speak(message: string) {
    shell.announce(message);
    status.scrollTop = 0;
    fit();
  }
  const narrow = doc.defaultView!.matchMedia('(max-width: 50rem)');

  function close() {
    if (!reader.open) return;
    const target = back, done = closed;
    back = closed = undefined;
    reader.close();
    reader.replaceChildren();
    done?.();
    if (target?.isConnected && !target.closest('[inert],[hidden]')) target.focus();
  }
  reader.addEventListener('cancel', e => { e.preventDefault(); close(); });
  reader.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isPlainShortcut(event)) { event.preventDefault(); close(); }
    else containWindowTab(event, reader);
  });
  function closeFrame() {
    frame.element.querySelector<HTMLButtonElement>('.nq-frame-window.nq-window-active .nq-window-close')?.click();
  }
  function open(label: string, contents: HTMLElement, opener?: HTMLElement, onClose?: () => void) {
    const origin = back ?? (doc.activeElement instanceof HTMLElement ? doc.activeElement : undefined);
    close();
    closeFrame();
    back = opener?.isConnected && !opener.closest('[hidden]') ? opener : origin;
    closed = onClose;
    const bar = div(), h = doc.createElement('h2');
    h.tabIndex = -1;
    h.textContent = label;
    const leave = button('Back to room', close);
    leave.setAttribute('aria-keyshortcuts', 'Escape');
    bar.className = 'nq-guest-reader-bar';
    bar.append(h, leave);
    reader.setAttribute('aria-label', label);
    reader.append(bar, contents);
    reader.showModal();
    reader.scrollTop = 0;
    h.focus({ preventScroll: true });
  }

  function refresh() {
    const actions: SemanticControl[] = (Object.keys(verbs) as GuestVerb[]).map(id => ({
      id, label: cap(id), action: { kind: 'select-verb', verb: id }, pressed: verb === id,
    }));
    for (const panel of tools) actions.push({ id: panel, label: cap(panel), action: { kind: 'open-panel', panel } });
    const objects = controls.map(({ id, label, item }) => {
      const name = verbs[verb] + ' ' + label;
      item.setAttribute('aria-label', name);
      item.dataset['verb'] = verbs[verb];
      return { id, label, description: '', actions: [{ id, label: name,
        action: { kind: 'interact' as const, targetId: id, verb, itemId: null } }] };
    });
    shell.render({
      context: null, title: narrow.matches ? 'Glowing Lanterns' : title,
      description: captions.at(-1) ?? '', presentationStatus: '', controls: actions, objects, evidence: [],
      captions: captions.map((text, i) => ({ id: 'lantern-' + i, text })),
    });
    shell.element.querySelector('h1')!.setAttribute('aria-label', title);
  }
  const ctx: W21Context = {
    doc, stage, open, close,
    target(place, label, act) {
      const item = button(label, opener => {
        if (!stage.contains(opener) || reader.open) return;
        act(verb, opener);
        refresh();
      });
      item.className = 'nq-guest-target';
      controls.push({ label, item, id: ('spec007:W21.' + place) as QualifiedId });
      return item;
    },
    say(line) {
      if (captions.at(-1) !== line) captions.push(line);
      speak(line);
      refresh();
    },
  };
  function panel(name: string) {
    const opener = shell.element.querySelector<HTMLElement>('.nq-shell-controls [data-emblem="' + name + '"]')?.closest('button');
    if (!opener) return;
    if (name === 'notebook') return room.log(opener);
    const pane = div();
    if (name === 'inventory') pane.append(p('The tusk projector takes 24 bits. Fit the Ethernet address at the listening shoal.'));
    else if (name === 'party') pane.append(p(room.joined ? 'Nadia and the ARP Seal · Compare Neighbours at the dock.'
      : 'The ARP Seal works on this local IPv4 link. Teach the Seal at the dock to invite Nadia.'));
    else pane.append(p('Lanterns inspected · ' + room.visits.length + ' of 7'), p('Every lantern has its own recorded evidence. Look to inspect. Use to predict.'));
    open(cap(name), pane, opener);
  }
  for (const kind of ['select-verb', 'open-panel', 'interact'] as const) {
    bus.register(kind, ({ input }) => ({ status: 'ready', commit() {
      if (input.kind === 'select-verb') {
        verb = input.verb;
        refresh();
        speak(cap(verb) + ' selected. Choose a lantern or the friendship dock.');
      } else if (input.kind === 'open-panel') panel(input.panel);
      else if (input.kind === 'interact' && input.verb === verb) {
        const target = controls.find(row => row.id === input.targetId);
        if (target) { closeFrame(); target.item.focus(); target.item.click(); }
      }
      return { status: 'handled' };
    } }));
  }
  menu.append(p('W21 · The Retirement of the ARP Seal. This local exercise ends when you leave or reload.'));
  for (const nav of frame.element.querySelectorAll('.nq-guide-links')) {
    nav.replaceWith(p('Look at a lantern or use Scene to find it by name. Use the friendship dock to teach the Seal. Notebook reopens traces. Escape returns to the room.'));
  }
  const scale = doc.createElement('select');
  scale.setAttribute('aria-label', 'Text size');
  for (const percent of [100, 125, 150, 175, 200]) scale.add(new Option(percent + '%', String(percent)));
  scale.onchange = () => { frame.element.style.fontSize = scale.value + '%'; };
  const label = doc.createElement('label');
  label.append('Text size ', scale);
  sound.append(label, p('Silent trial. Steps wait for your input.'));
  const room = mountW21(ctx, options);
  function redraw() { refresh(); frame.sync('spec007:W21'); }
  narrow.addEventListener('change', redraw);
  redraw();
  shell.element.querySelector<HTMLElement>('h1')!.focus({ preventScroll: true });
  return {
    room, ctx, frame, visual, sound,
    dispose() {
      close();
      narrow.removeEventListener('change', redraw);
      size.disconnect();
      room.dispose();
      bus.dispose();
      shell.dispose();
      frame.dispose();
    },
  };
}
