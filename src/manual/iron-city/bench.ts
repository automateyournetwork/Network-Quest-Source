// Copyright 2026 John Capobianco / Network Quest. Code Apache-2.0. Original writing CC BY 4.0.
import { rooms } from '../../../content/spec002/world.json';
import type { ManualChapter } from '../chapters';
import { bookLink, node } from '../reference';
import { instruments, modelPath, platePath, type Instrument } from './bench-poses';
import type { openInstrument } from './bench-viewer';
import './bench.css';

export const observations = {
  PR026: {
    title: 'Address die',
    alt: 'A brass guard marked MAC frames a black drum. The face reads zero zero above eight wells.',
    detail: 'Find the two gold rims at the right of the eight wells. Both are dark under 00. Turn the die over to 03 and both light up. These are the two lowest bits of the first octet.',
    question: 'Is 00 enough to match two MAC addresses?',
    answer: 'No. Compare all six octets of each Media Access Control (MAC) address. The rightmost bit of the first octet marks individual or group. Its neighbour marks universal or local administration.',
    lesson: 'ledger', link: 'The MAC ledger',
  },
  PR067: {
    title: '802.1Q tag press',
    alt: 'A brass handwheel sits to the left of the 802.1Q plate. Below it a ticket reads zero zero, one four.',
    detail: 'Look between the handwheel and the red handle. For this tagged crossing, the ticket reads 00 14 in hexadecimal. Turn the press over to find the two rollers behind it.',
    question: 'Does the ticket show the whole tag?',
    answer: 'No. The full tag here is 81 00 00 14. The first two octets identify the tag. The ticket shows the two control octets. Their last twelve bits give the virtual LAN (VLAN) number. Hexadecimal 14 means VLAN 20. Priority and drop eligibility are both zero.',
    lesson: 'districts', link: 'Districts on a thread',
  },
  PR105: {
    title: 'BPDU leaf',
    alt: 'A folded enamel leaf holds a BPDU plate between two copper hinges. The curved stem ends in a mounting foot.',
    detail: 'Read the plate between the copper hinges. BPDU means Bridge Protocol Data Unit, a report between bridges. Turn the leaf over for the city’s three-point seal.',
    question: 'Does a BPDU prove delivery?',
    answer: 'A discarding port can still hear a BPDU while holding back ordinary letters. Check forwarding at both ends for the same VLAN. Send a test letter and look for a fresh reply before promising service.',
    lesson: 'tree', link: 'Why a live branch goes quiet',
  },
} as const;

function button(label: string, action: () => void) {
  const control = node('button', label);
  control.type = 'button';
  control.addEventListener('click', action);
  return control;
}

function mountBench() {
  // The reader keeps this page mounted when surrounding it with the continuous
  // book for printing. A real page turn releases the one active model.
  const tag = 'nq-city-bench';
  if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {
    retire?: () => void;
    disconnectedCallback() { this.retire?.(); }
  });
  const bench = document.createElement(tag) as HTMLElement & { retire?: () => void };
  bench.className = 'city-bench';
  bench.append(node('p', 'Three tools came back in the pigeon’s satchel. Lift each flap to read the Switchmaster’s reply.'));

  function specimen(instrument: Instrument) {
    const { id, room } = instrument;
    const station = rooms.find(entry => entry.id === 'spec002:' + room)!;
    const note = observations[id];
    const article = node('article');
    article.dataset['specimen'] = id;
    article.setAttribute('aria-label', note.title);
    const picture = node('img');
    picture.src = import.meta.env.BASE_URL + platePath(instrument);
    picture.width = 960; picture.height = 600;
    picture.alt = note.alt;
    const missing = node('p', node('strong', 'Plate missing'), node('br'), note.alt);
    missing.hidden = true;
    picture.addEventListener('error', () => { picture.hidden = true; missing.hidden = false; });
    picture.addEventListener('load', () => { picture.hidden = false; missing.hidden = true; });
    const figure = node('div', picture, missing);
    figure.className = 'bench-stage';
    const question = node('details', node('summary', note.question), node('p', note.answer));
    const print = node('p', 'The Switchmaster replies · ', note.answer);
    print.className = 'bench-print';
    const stationLink = bookLink('#atlas/' + room, room + ' · ' + station.name);
    const copy = node('div', node('h3', note.title), node('p', note.detail), question, print,
      bookLink('#' + note.lesson, note.link));
    copy.className = 'bench-copy';
    const message = node('p');
    message.setAttribute('role', 'status');
    const motion = node('div');
    motion.className = 'bench-motion';
    motion.id = 'turn-' + id;
    motion.hidden = true;
    motion.setAttribute('role', 'group');
    motion.setAttribute('aria-label', 'Model rotation');
    let active: AbortController | undefined;
    let view: Awaited<ReturnType<typeof openInstrument>> | undefined;

    function close() {
      const returnFocus = motion.contains(document.activeElement);
      active?.abort();
      active = view = undefined;
      if (bench.retire === close) delete bench.retire;
      toggle.textContent = 'Inspect in 3D';
      toggle.setAttribute('aria-expanded', 'false');
      figure.classList.remove('bench-live');
      motion.hidden = true;
      message.textContent = '';
      if (returnFocus) toggle.focus();
    }
    async function inspect() {
      if (active) return close();
      bench.retire?.();
      active = new AbortController();
      const { signal } = active;
      bench.retire = close;
      toggle.textContent = 'Return to still plate';
      toggle.setAttribute('aria-expanded', 'true');
      message.textContent = 'Opening the model…';
      // Reserve the controls at activation, including taps which may never
      // focus a button. Finishing a slow load must not scroll the reader.
      motion.inert = true;
      motion.hidden = false;
      frameControl(toggle);
      function unavailable() {
        if (signal.aborted) return;
        close();
        message.textContent = 'The 3D view is unavailable. Read the observation and lift the flap, or try Inspect in 3D again.';
      }
      try {
        const { openInstrument } = await import('./bench-viewer');
        signal.throwIfAborted();
        const loaded = await openInstrument(figure, instrument, import.meta.env.BASE_URL + modelPath(instrument), signal, unavailable);
        if (signal.aborted) return;
        view = loaded;
        motion.inert = false;
        figure.classList.add('bench-live');
        message.textContent = 'Drag to turn, or use the buttons. Escape returns to the still.';
      } catch { unavailable(); }
    }
    const toggle = button('Inspect in 3D', inspect);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', motion.id);
    motion.append(
      button('Turn left', () => view?.rotate(-30, 0)),
      button('Turn right', () => view?.rotate(30, 0)),
      button('Tilt up', () => view?.rotate(0, 15)),
      button('Tilt down', () => view?.rotate(0, -15)),
      button('Turn over', () => view?.flip()),
      button('Reset view', () => view?.reset()),
    );
    const controls = node('div', toggle, motion, message, stationLink);
    controls.className = 'bench-controls';
    controls.addEventListener('keydown', event => {
      if (event.key === 'Escape' && active) {
        event.preventDefault();
        close();
      }
    });
    const tray = node('div', figure, controls);
    tray.className = 'bench-tray';
    // The reader already brings the focused button into view. Keep the
    // whole instrument above that button, even when the toolbar wraps.
    function frameControl(control: HTMLElement) {
      const top = Math.max(0, document.querySelector('.toolbar')!.getBoundingClientRect().bottom) + 8;
      const bottom = innerHeight - 8;
      const bounds = control.getBoundingClientRect();
      let start = bounds.top, end = bounds.bottom;
      if (control instanceof HTMLButtonElement) {
        const stage = figure.getBoundingClientRect();
        const last = motion.hidden ? end : motion.getBoundingClientRect().bottom;
        if (end - stage.top <= bottom - top) start = stage.top;
        if (last - start <= bottom - top) end = last;
      }
      const delta = start < top ? start - top : Math.max(0, end - bottom);
      if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
    }
    article.addEventListener('focusin', ({ target }) => {
      if (!(target instanceof HTMLElement)) return;
      requestAnimationFrame(() => {
        if (document.activeElement === target && target.matches(':focus-visible')) frameControl(target);
      });
    });
    article.append(tray, copy);
    return article;
  }
  bench.append(...instruments.map(specimen));
  return bench;
}

export const cityBench: ManualChapter = {
  id: 'bench', title: 'The city inspection bench', section: 'Fieldcraft', render: mountBench,
};
