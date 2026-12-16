// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import practices from '../../content/spec002/minigames/practices.json';
import { classes, comparePractice, orders, practiceTray, wireLabels, type Practice } from '../state/city-practices';
import { residents } from '../state/city-companions';
import { addCameo } from './resident-portraits';
import { containWindowTab } from './accessibility';
import { cityKey } from './city-passages';
import { practiceMachine, practiceMark } from './practice-engraving';
import './city-practice.css';

function part<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, style = '', text = '') {
  const el = parent.ownerDocument.createElement(tag);
  el.className = style;
  el.textContent = text;
  parent.append(el);
  return el;
}
function button(parent: HTMLElement, name: string, action: () => void) {
  const b = part(parent, 'button', '', name);
  b.type = 'button';
  b.onclick = event => {
    if (event.detail <= 1 && b.isConnected && !b.closest('[hidden],[inert]')) action();
  };
  return b;
}

// Keep octets intact on narrow plates and preserve the copied address.
function address(plate: HTMLElement, text: string) {
  for (const chunk of text.split(/(?<=[:/])/)) {
    if (plate.firstChild) part(plate,'wbr');
    part(plate,'span','practice-octet',chunk);
  }
}

function octets(parent: HTMLElement, values: string[]) {
  const drawer = part(parent,'details','practice-digits');
  part(drawer,'summary','','Read MACs by octet');
  for (const address of new Set(values)) {
    part(drawer,'p','', address.split(':').map(pair => pair.toUpperCase().split('').join(' ')).join(' · '));
  }
}

/** A practice never takes over a lesson's panel, keyboard handler or controller.
 * On exit the entire tray is removed, including its temporary predictions. */
export function mountPractice(room: HTMLElement, host: HTMLElement, kind: Practice) {
  const doc = room.ownerDocument;
  const desk = practices[kind];
  const open = button(host,'',play);
  open.className = 'practice-key';
  open.setAttribute('aria-description','Optional practice. No story credit.');
  open.setAttribute('aria-haspopup','dialog');
  open.append(practiceMark(doc,kind));
  const caption = part(open,'span');
  part(caption,'small','','Practice').setAttribute('aria-hidden','true');
  part(caption,'strong','',desk.name);
  cityKey(open,'P');

  function play() {
    if (room.querySelector('dialog[open]')) return;
    open.focus();
    const panel = part(room,'dialog','practice-tray');
    panel.setAttribute('aria-label',desk.name);
    panel.dataset['practice'] = kind;
    const bar = part(panel,'div','practice-rim');
    bar.append(practiceMark(doc,kind));
    part(bar,'h2','',desk.name);
    const counter = part(bar,'span');
    const exit = button(bar,'Exit practice',() => panel.close());
    exit.autofocus = true;
    const stage = part(panel,'div','practice-bed');
    const tray = practiceTray(kind);
    panel.onkeydown = event => {
      event.stopPropagation();
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
      containWindowTab(event,panel);
    };
    panel.onclose = () => panel.remove();
    if (!tray.ok) {
      part(stage,'p','',tray.message);
    } else {
      const turns = tray.turns;
      function show(index: number) {
        const turn = turns[index]!;
        counter.textContent = 'Untimed · ' + (index+1) + ' of ' + turns.length;
        stage.replaceChildren();
        const bench = part(stage,'div','practice-bench');
        const slate = part(stage,'div','practice-slate');
        const engraving = practiceMachine(doc,turn);
        if (room.dataset['mode'] !== 'text') bench.append(engraving.machine);
        const keeper = residents.find(r => r.name === desk.keeper);
        const voice = part(slate,'div','practice-voice');
        if (keeper && room.dataset['mode'] !== 'text') addCameo(part(voice,'div','practice-cameo'),keeper);
        const speech = part(voice,'div');
        part(speech,'h3','',desk.keeper);
        part(speech,'blockquote','',desk.line);
        part(slate,'p','practice-method',desk.method);
        const question = part(slate,'h3','practice-question');
        const choices = part(slate,'div','practice-choices');
        const note = part(slate,'div','practice-result');
        note.setAttribute('role','status');
        note.setAttribute('aria-atomic','true');
        function showWires(values: string[], observed: boolean) {
          engraving.draw(values);
          const ribbon = bench.querySelector('.practice-wires')!;
          ribbon.textContent = (observed ? 'Observed' : 'Prediction') + ' · ' +
            values.map(key => wireLabels[key as keyof typeof wireLabels] ?? '?').join(' → ');
        }
        function judge(prediction: string[], label: string) {
          const { matches, evidence } = comparePractice(turn,prediction);
          const finished = matches && index === turns.length-1;
          choices.hidden = true;
          question.hidden = true;
          const title = part(note,'strong','',finished ? 'Practice complete' : matches ? 'Matched' : 'Try again');
          part(note,'p','','Your choice · ' + label);
          if (turn.kind === 'loom') showWires(turn.answer,true);
          part(note,'p','',(turn.kind === 'loom' ? 'Observed · ' : '') + evidence);
          if (finished) part(note,'p','practice-finish',desk.finish);
          const next = button(slate,finished ? 'Play again' : matches ? 'Next' : 'Retry',() =>
            show(finished ? 0 : matches ? index+1 : index));
          next.className = 'practice-next';
          next.setAttribute('aria-describedby','practice-feedback');
          note.id = 'practice-feedback';
          title.dataset['matched'] = String(matches);
          const fits = next.getBoundingClientRect().bottom - note.getBoundingClientRect().top <= stage.clientHeight;
          if (fits) next.focus();
          else {
            note.tabIndex = -1;
            note.focus({preventScroll:true});
            note.scrollIntoView({block:'start'});
          }
        }
        if (turn.kind === 'sort') {
          part(bench,'h3','', (turn.field === 'source' ? 'Source' : 'Destination') + ' · six octets');
          address(part(bench,'code','practice-address'),turn.mac);
          part(bench,'p','', 'First octet · ' + turn.first + ' in hex');
          const bits = part(bench,'code','practice-bits',turn.bits.slice(0,6));
          part(bits,'strong','',turn.bits.slice(6));
          part(bench,'p','practice-caption','Media Access Control (MAC) · 48 bits');
          octets(bench,[turn.mac]);
          question.textContent = 'Which stamp fits this address?';
          for (const label of classes) button(choices,label,() => judge([label],label));
        } else if (turn.kind === 'loom') {
          part(bench,'p','practice-wires');
          part(bench,'h3','', 'From the ' + turn.jack + ' · VLAN ' + turn.district);
          part(bench,'p','','A fresh letter for the east ' + turn.jack + '. Both access jacks belong to district ' + turn.district + '.');
          for (const [name,plate] of [['West',turn.west],['East',turn.east]] as const) {
            const stencil = part(bench,'p','practice-stencil');
            part(stencil,'strong','',name);
            part(stencil,'span','','Allows ' + plate.allowed.join(', ') + ' · native ' + plate.native + ' untagged');
          }
          part(bench,'p','practice-caption','VLAN means virtual local area network. Each tag carries its district number in an 802.1Q header.');
          question.textContent = 'What will each wire carry?';
          const dials = ['West access','Trunk','East access'].map(name => {
            const label = part(choices,'label','',name);
            const dial = part(label,'select');
            part(dial,'option','','Choose').value = '';
            for (const [id,text] of Object.entries(wireLabels)) part(dial,'option','',text).value = id;
            dial.onchange = refresh;
            return dial;
          });
          const send = button(choices,'Send shuttle',() => judge(dials.map(d => d.value),
            dials.map(d => d.selectedOptions[0]!.text).join(' → ')));
          function refresh() {
            send.disabled = dials.some(d => !d.value);
            showWires(dials.map(d => d.value),false);
          }
          refresh();
        } else {
          part(bench,'h3','',turn.snapshot === 'span' ? 'Cedar · Three bridges' : 'Cedar · Two unbundled spans');
          part(bench,'p','practice-caption','Rapid PVST+ · VLAN 10 · settled');
          part(bench,'p','', 'Both name Alder as root');
          address(part(bench,'code'),turn.root);
          for (const report of turn.reports) {
            const strip = part(bench,'div','practice-leaf');
            part(strip,'strong','',report.sender + ' ' + report.from + ' → Cedar ' + report.id);
            address(part(strip,'code','', 'Sender '),report.senderBid);
            part(strip,'span','','Advertised cost ' + report.advertisedCost + ' · add ' + report.add + ' here');
            part(strip,'span','','Sending port ' + report.senderPortId + ' · local ' + report.local);
          }
          octets(bench,[turn.root, ...turn.reports.map(r => r.senderBid)].map(bid => bid.split('/')[1]!));
          question.textContent = 'How should Cedar rank these two reports?';
          for (const label of orders) button(choices,label,() => judge([label],label));
          part(slate,'p','practice-caption','Each Bridge Protocol Data Unit (BPDU) carries a bridge’s report. The Tree only repeats it.');
        }
        if (panel.open) {
          // Start the next specimen at its evidence, even on a tall text page.
          bench.tabIndex = -1;
          bench.focus({preventScroll:true});
          stage.scrollTop = 0;
        }
      }
      show(0);
    }
    panel.showModal();
    stage.scrollTop = 0;
  }
  return open;
}
