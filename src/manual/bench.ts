// Copyright 2026 John Capobianco. Code: Apache-2.0. Original manual text and plates: CC BY 4.0.
import { mediaBindings as copperAssets } from '../../content/spec001/rooms/R03.json';
import { mediaBindings as fiberAssets } from '../../content/spec001/rooms/R05.json';
import { mediaBindings as radioAssets } from '../../content/spec001/rooms/R07.json';
import type { mountBenchViewer } from './bench-viewer';
import './bench.css';

const specimens = [
  {
    id: 'PR021', medium: 'Copper', room: 'The Copper Warrens', name: 'Twisted-pair cutaway', bindings: copperAssets,
    alt: 'Four pairs of spiral conductors stretch between the numbered contacts of a teal and brass frame.',
    detail: 'Trace a strand from one end of the frame to the other. Four pairs run between the combs, with a small brass contact at each end. The front card reads “BOTH ENDS.”',
    question: 'Can a matching plug tell you that every required conductor is continuous?',
    answer: 'A plug can fit while a conductor inside the cable is broken. Use the continuity pedestal and inspection kit to check the required conductors. The bench card supplies the endpoint and termination requirements.',
  },
  {
    id: 'PR043', medium: 'Fiber', room: 'The Photon Gardens', name: 'Connector inspection dock', bindings: fiberAssets,
    alt: 'A connector on a sliding carriage faces a small angled inspection scope with a brass focus wheel.',
    detail: 'Look along the brass runners. The carriage holds the connector’s pale tip opposite the scope. The focus wheel sits on the side, where an apprentice can reach it without disturbing the sample.',
    question: 'After servicing the garden connection, which observation belongs in your notebook?',
    answer: 'Record a fresh inspection of the connection and compare it with the original defect. The exercise allows cleaning or compatible connector replacement. The dock performs the work and the inspection tool checks the result.',
  },
  {
    id: 'PR061', medium: 'Radio', room: 'The Skywell', name: 'Directional antenna and alignment cradle', bindings: radioAssets,
    alt: 'A long antenna boom with transverse rods sits above a teal pedestal, a turning base and a side handle.',
    detail: 'Follow the long boom past its crosspieces. The round base lets the cradle turn. Higher up, a second pivot and a handle let the array tilt toward the surveyed passage.',
    question: 'The antenna now points down a clear passage. Which evidence is still missing?',
    answer: 'Check that the two endpoints agree on band, channel and PHY (the signal format). Then measure signal and noise in the chosen configuration. The survey describes the path. The receiver supplies the reading.',
  },
] as const;

type Viewer = Awaited<ReturnType<typeof mountBenchViewer>>;
class InspectionBench extends HTMLElement {
  closeViewer?: () => void;
  connectedCallback() {
    // In the continuous book the chapter heading sits one level below the book title.
    const chapterTitle = this.closest('article')?.querySelector(':scope > h1, :scope > h2');
    const level = chapterTitle?.tagName === 'H2' ? '3' : '2';
    for (const name of this.querySelectorAll('.bench-name')) name.setAttribute('aria-level', level);
  }
  disconnectedCallback() { this.closeViewer?.(); }
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text: string, action: () => void) {
  const node = element('button', '', text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function renderBench(): HTMLElement {
  const tag = 'nq-inspection-bench';
  if (!customElements.get(tag)) customElements.define(tag, InspectionBench);
  const bench = document.createElement(tag) as InspectionBench;
  bench.className = 'nq-inspection-bench';
  bench.append(element('p', 'bench-intro', 'Borrow three instruments from the Underworld’s workshops. Look closely, turn each one in your hands, and decide what evidence you would collect back in the room.'));
  for (const specimen of specimens) {
    const article = element('article', 'bench-specimen');
    article.dataset['specimen'] = specimen.id;
    const name = element('h2', 'bench-name', specimen.name);
    article.setAttribute('aria-label', specimen.name);
    const figure = element('div', 'bench-stage');
    const picture = element('img');
    picture.src = import.meta.env.BASE_URL + 'guides/bench/' + specimen.id + '.webp';
    picture.width = 960; picture.height = 600;
    picture.alt = specimen.alt;
    figure.append(picture);
    const copy = element('div', 'bench-copy');
    copy.append(element('p', 'bench-source', specimen.medium + ' / ' + specimen.room), name, element('p', 'bench-detail', specimen.detail));
    const evidence = element('details', 'bench-question');
    evidence.append(element('summary', '', specimen.question), element('p', '', specimen.answer));
    // Keep the same answer legible when printing a closed disclosure across browsers.
    const printAnswer = element('p', 'bench-print-answer', specimen.answer);
    copy.append(evidence, printAnswer);
    const controls = element('div', 'bench-controls');
    const actions = element('div', 'bench-motion');
    const message = element('p', 'bench-message');
    message.setAttribute('role', 'status');
    let loading: AbortController | undefined;
    let viewer: Viewer | undefined;
    function close() {
      loading?.abort();
      loading = undefined;
      viewer = undefined;
      toggle.textContent = 'Inspect in 3D';
      toggle.setAttribute('aria-expanded', 'false');
      figure.classList.remove('bench-live');
      actions.hidden = true;
      message.textContent = '';
      if (bench.closeViewer === close) delete bench.closeViewer;
    }
    function lost() {
      close();
      message.textContent = 'The 3D view is unavailable. You can inspect the plate above and read the field question.';
    }
    const toggle = button('Inspect in 3D', async () => {
      if (loading) { close(); return; }
      bench.closeViewer?.();
      const request = new AbortController();
      loading = request;
      bench.closeViewer = close;
      toggle.textContent = 'Return to still plate';
      toggle.setAttribute('aria-expanded', 'true');
      message.textContent = 'Opening the model…';
      try {
        const { mountBenchViewer } = await import('./bench-viewer');
        request.signal.throwIfAborted();
        const binding = specimen.bindings.find(b => b.assetId === 'spec001:ASSET-' + specimen.id && b.use === 'prop-placement')!;
        const url = import.meta.env.BASE_URL + binding.exportPath.slice('public/'.length);
        const opened = await mountBenchViewer(figure, url, request.signal, lost);
        if (request.signal.aborted) return;
        viewer = opened;
        figure.classList.add('bench-live');
        actions.hidden = false;
        message.textContent = 'Drag to turn the instrument, or use the buttons.';
      } catch {
        if (!request.signal.aborted) lost();
      }
    });
    toggle.setAttribute('aria-expanded', 'false');
    actions.hidden = true;
    actions.setAttribute('role', 'group');
    actions.setAttribute('aria-label', 'Model rotation');
    actions.append(
      button('Turn left', () => viewer?.rotate(-30, 0)),
      button('Turn right', () => viewer?.rotate(30, 0)),
      button('Tilt up', () => viewer?.rotate(0, 15)),
      button('Tilt down', () => viewer?.rotate(0, -15)),
      button('Reset view', () => viewer?.reset()),
    );
    controls.append(toggle, actions, message);
    article.append(figure, copy, controls);
    bench.append(article);
  }
  return bench;
}
