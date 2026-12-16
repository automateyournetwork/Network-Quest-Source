// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { LinkTrace, LinkTraceStep } from '../domain/link-trace';
import { observeVisibility } from '../presentation/visibility';

const name = (id: string) => id.replace(/^spec002:/, '');

function renderObservation(body: HTMLElement, step: LinkTraceStep) {
  const doc = body.ownerDocument;
  const facts = doc.createElement('dl');
  const add = (label: string, value: string) => {
    const term = doc.createElement('dt'), description = doc.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    facts.append(term, description);
  };
  add('Observer', name(step.observerId));
  add('Virtual tick', String(step.tick));
  if (step.fromCopy) add('Incoming copy', `${name(step.fromCopy.portId)} from observation ${step.fromCopy.stepId}`);
  if (step.ingressPortId) add('Receiving port', name(step.ingressPortId));
  if (step.reception) {
    add('Integrity check', step.reception.reason);
    add('Classified VLAN', step.classifiedVlan ? String(step.classifiedVlan.vid) : 'Unclassified');
    if (step.classificationReason) add('Port admission', step.classificationReason);
    add('Outgoing ports', step.egress.map(copy => name(copy.portId)).join(', ') || 'None');
  }
  add('Result', step.reason);
  body.replaceChildren(facts);
  const events = doc.createElement('ol');
  events.setAttribute('aria-label', 'Bridge events');
  for (const event of step.events) {
    const item = doc.createElement('li');
    item.textContent = event.replaceAll('-', ' ').replace(/\bvlan\b/g, 'VLAN').replace(/\bfcs\b/g, 'FCS');
    events.append(item);
  }
  body.append(events);
  const frame = step.reception?.frame;
  if (!frame) return;
  const fields = doc.createElement('details'), summary = doc.createElement('summary'), list = doc.createElement('ol');
  summary.textContent = `Inspect frame fields (${frame.capturedOctets} captured octets)`;
  for (const field of frame.fields) {
    const item = doc.createElement('li');
    item.textContent = `${field.label} · ${field.value}`;
    list.append(item);
  }
  fields.append(summary, list);
  if (frame.highlight && step.capture) {
    const highlight = doc.createElement('p');
    const bytes = step.capture.subarray(frame.highlight.offset, frame.highlight.offset + frame.highlight.octets);
    highlight.textContent = `Highlighted payload ${frame.highlight.label} · ${Array.from(bytes, byte => byte.toString(16).padStart(2, '0').toUpperCase()).join(' ')}`;
    fields.append(highlight);
  }
  body.append(fields);
}

/** Read-only inspection of an already observed city run. The room owns its actions and progress. */
export function createLinkTraceRide(host: HTMLElement, options: { readonly reducedMotion?: () => boolean } = {}) {
  const doc = host.ownerDocument, win = doc.defaultView;
  if (!win) throw new Error('The frame ride needs a document window.');
  const element = doc.createElement('dialog'), heading = doc.createElement('h2'), status = doc.createElement('p');
  const controls = doc.createElement('div'), body = doc.createElement('div');
  const abort = new AbortController(), media = win.matchMedia('(prefers-reduced-motion: reduce)');
  const motionBlocked = () => options.reducedMotion ? options.reducedMotion() : media.matches;
  element.setAttribute('aria-label', 'Frame ride');
  element.style.cssText = 'box-sizing:border-box;max-width:min(44rem,95vw);max-height:88dvh;overflow:auto;overflow-wrap:anywhere;background:Canvas;color:CanvasText';
  controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.5rem';
  heading.textContent = 'Frame ride';
  heading.tabIndex = -1;
  status.setAttribute('role', 'status');
  element.append(heading, status, controls, body);
  host.append(element);

  let steps: readonly LinkTraceStep[] = [], index = 0, timer: number | undefined;
  const button = (label: string, action: () => void) => {
    const b = doc.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.style.cssText = 'min-height:44px;min-width:44px;white-space:normal';
    b.addEventListener('click', action, { signal: abort.signal });
    controls.append(b);
    return b;
  };
  const stop = () => { win.clearInterval(timer); timer = undefined; };
  const previous = button('Previous observation', () => inspect(index - 1));
  const next = button('Next observation', () => inspect(index + 1));
  const play = button('Play observations', () => {
    if (timer !== undefined) { stop(); update(); return; }
    if (!element.open || motionBlocked() || doc.hidden || index >= steps.length - 1) return;
    timer = win.setInterval(() => {
      if (!element.open || !element.isConnected || doc.hidden || motionBlocked()) { stop(); update(); return; }
      index++;
      if (index >= steps.length - 1) stop();
      render();
    }, 1500);
    update();
  });
  const last = button('Skip to last observation', () => inspect(steps.length - 1));
  const replay = button('Replay frame ride', () => inspect(0));
  button('Return to investigation', close);

  function update() {
    const step = steps[index];
    const focused = doc.activeElement;
    previous.disabled = !step || index === 0;
    next.disabled = last.disabled = !step || index >= steps.length - 1;
    replay.disabled = !step;
    play.textContent = timer === undefined ? 'Play observations' : 'Pause observations';
    play.disabled = next.disabled || motionBlocked() || doc.hidden;
    status.textContent = step
      ? `Observation ${index + 1} of ${steps.length} · ${step.stepId} · ${timer === undefined ? 'Paused' : 'Playing'}`
      : 'No observations have been recorded.';
    if (focused instanceof HTMLButtonElement && controls.contains(focused) && focused.disabled) heading.focus();
  }
  function render() {
    update();
    const step = steps[index];
    if (step) renderObservation(body, step);
    else body.replaceChildren();
  }
  function inspect(position: number) {
    if (!element.open || position < 0 || position >= steps.length) return;
    stop(); index = position; render();
  }
  function close() {
    stop(); steps = []; index = 0;
    if (element.open) element.close();
  }
  function refreshPreferences() {
    if (motionBlocked() || doc.hidden) stop();
    update();
  }
  element.addEventListener('cancel', event => { event.preventDefault(); close(); }, { signal: abort.signal });
  observeVisibility(doc, abort.signal, refreshPreferences);
  media.addEventListener('change', refreshPreferences, { signal: abort.signal });
  return {
    open(trace: LinkTrace) {
      if (abort.signal.aborted) return;
      stop(); steps = structuredClone(trace.steps); index = 0;
      render();
      if (!element.open) element.showModal();
      heading.focus();
    },
    close,
    refreshPreferences,
    dispose() { close(); abort.abort(); element.remove(); },
  };
}
