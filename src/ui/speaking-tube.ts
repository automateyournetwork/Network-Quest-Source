// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { residents } from '../state/city-companions';
import type { Reading } from '../presentation/station-voices';
import { preventHeldActivation, readingSpace } from './accessibility';
import { addCameo } from './resident-portraits';
import type { StationLine } from './station-dialogue';
import './speaking-tube.css';

/** The second receiver stays in the original Talk window. The player chooses
 * one subject at a time. Live directions and evidence remain with the keeper. */
export function speakingTube(panel: HTMLDialogElement, choices: StationLine[], mode: string) {
  if (!panel.open || !choices.length) return;
  const doc = panel.ownerDocument;
  const keeper = panel.getAttribute('aria-label');
  const face = panel.querySelector<HTMLImageElement>('.city-speaker');
  const home = face?.parentElement;
  const passages = [...panel.querySelectorAll<HTMLElement>('.city-page > p')];
  // Only the current authored words can trigger a keeper's existing line.
  // Rewording that line leaves it readable while a new take is prepared.
  const quotes = ['C05/assigned-district','C06/at-the-loom','C08/the-register','C10/two-gangways','C11/another-customer'];
  choices = choices.filter(line => !quotes.includes(line.key) ||
    passages.some(p => p.textContent === '“' + line.caption + '”') && keeper === line.speaker);
  if (!choices.length) return;
  const shelf = doc.createElement('aside');
  shelf.className = 'speaking-tube';
  shelf.setAttribute('aria-label', 'Speaking tube');
  // Orca trims whitespace inside the named aside when reading a whole
  // dialog. Separate the playback status from the page heading outside it.
  const separator = readingSpace(doc);
  panel.querySelector('.canopy-binding')!.after(shelf, separator);
  function add<K extends keyof HTMLElementTagNameMap>(host: HTMLElement, tag: K, text = '') {
    const el = doc.createElement(tag);
    el.textContent = text;
    host.append(el);
    return el;
  }
  const cameo = add(shelf,'div');
  cameo.className = 'tube-seal';
  const plate = add(shelf,'div');
  const label = add(plate,'label');
  const horn = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  horn.setAttribute('aria-hidden','true');
  horn.setAttribute('viewBox','0 0 64 48');
  // Flared brass receiver on a bent pipe, with the city's three signal lights.
  horn.innerHTML = '<g stroke="#1e1810" stroke-width="2"><path fill="#b86b37" d="M3 29h13q8 0 9-10l10 1q-1 19-17 19H3Z"/><path fill="#ffd786" d="M22 18Q32 19 39 3L58 26Q45 22 33 30Z"/><path fill="#865029" d="M40 4Q52 2 60 24Q48 22 40 4"/><path fill="#eeb35d" d="M10 26h5v16h-5zm9-9 5-5 16 16-5 5Z"/><g fill="#ffdf82"><circle cx="49" cy="31" r="3"/><circle cx="43" cy="41" r="3"/><circle cx="55" cy="41" r="3"/></g></g>';
  label.append(horn,'Speaking tube');
  const picker = add(label,'span');
  picker.className = 'tube-picker';
  const select = add(picker,'select');
  select.setAttribute('aria-label','Speaking tube topic');
  for (const line of choices) add(select,'option',line.title).value = line.key;
  // The closed native select cannot wrap at high magnification.
  const subject = add(picker,'span');
  subject.className = 'tube-subject';
  subject.setAttribute('aria-hidden','true');
  // Keep the topic label apart from the speaker in that same reading.
  plate.append(readingSpace(doc));
  const live = add(plate,'div');
  live.setAttribute('aria-live','polite');
  live.setAttribute('aria-atomic','true');
  const speaker = add(live,'strong');
  live.append(' ');
  const words = add(live,'span');
  const rail = add(plate,'div');
  rail.className = 'tube-levers';
  const button = (title: string, command: Reading['command']) => {
    const el = add(rail,'button',title);
    el.type = 'button';
    el.onkeydown = preventHeldActivation;
    el.onclick = () => { if (!el.hidden && el.getAttribute('aria-disabled') !== 'true') call(command); };
    return el;
  };
  const replay = button('Replay voice','speak');
  const pause = button('Pause voice','pause');
  const skip = button('Skip voice','skip');
  if (choices.length > 1) {
    const next = add(rail,'button','Next line');
    next.type = 'button';
    next.className = 'tube-next';
    next.onkeydown = preventHeldActivation;
    next.onclick = () => { select.selectedIndex = (select.selectedIndex+1) % choices.length; show(); };
  }
  const status = add(rail,'small');
  status.setAttribute('role','status');

  let selected: StationLine, original: HTMLElement | undefined;
  function call(command: Reading['command']) {
    const line = selected;
    const shown = () => selected === line && panel.contains(shelf) && select.value === line.key &&
      speaker.textContent === line.speaker && words.textContent === '“' + line.caption + '”';
    if (!panel.open || !shown()) return;
    const detail: Reading = { line, panel, shown, command, changed(state) {
      if (!shown()) return;
      const code = state.status;
      shelf.dataset['playback'] = code;
      pause.textContent = code === 'paused' ? 'Resume voice' : 'Pause voice';
      replay.hidden = pause.hidden = skip.hidden = false;
      for (const button of [pause,skip]) {
        button.setAttribute('aria-disabled',String(!['loading','playing','paused'].includes(code)));
      }
      status.textContent = code === 'muted' ? (state.volume === 0 ? 'Voice muted' : 'Ready to replay')
        : code === 'awaiting-gesture' ? 'Select Replay voice to listen.'
        : code === 'unavailable' ? 'Voice unavailable. Replay to retry.'
        : code === 'ended' ? 'Finished' : code === 'stopped' ? 'Skipped'
        : code[0]!.toUpperCase() + code.slice(1);
    } };
    panel.dispatchEvent(new CustomEvent('nq:station-voice',{bubbles:true,detail}));
  }
  function show() {
    const line = choices[select.selectedIndex];
    if (!line || !panel.open || !panel.contains(shelf)) return;
    selected = line;
    shelf.dataset['line'] = line.key;
    subject.textContent = line.title;
    speaker.textContent = line.speaker;
    words.textContent = '“' + line.caption + '”';
    // A line already on the keeper's page is read in place of a duplicate.
    if (original) original.hidden = false;
    original = passages.find(p => p.textContent === words.textContent);
    if (original) original.hidden = true;
    if (face && home && cameo.contains(face)) home.append(face);
    cameo.replaceChildren();
    const person = residents.find(r => r.name === line.speaker);
    cameo.hidden = !person || mode === 'text';
    if (person && mode !== 'text') {
      if (face && (keeper === line.speaker || keeper === 'The ' + line.speaker)) cameo.append(face);
      else addCameo(cameo,person);
    }
    replay.hidden = pause.hidden = skip.hidden = true;
    pause.textContent = 'Pause voice';
    status.textContent = 'Text only';
    shelf.dataset['playback'] = 'text';
    call('speak');
  }
  panel.addEventListener('close', function remove() {
    if (panel.open && panel.contains(shelf)) return;
    panel.removeEventListener('close',remove);
    if (original) original.hidden = false;
    if (face && home && cameo.contains(face)) home.append(face);
    shelf.remove();
    separator.remove();
  });
  select.onchange = show;
  show();
}
