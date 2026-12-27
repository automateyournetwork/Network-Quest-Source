// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { FieldworkHost } from '../../state/wilderness/fieldwork.ts';
import { createQuestJournal } from '../../state/wilderness/quest-journal.ts';
import { createPacketConsole } from '../../ui/wilderness/console.ts';
import { stillBeside } from '../../presentation/wilderness/sprite.ts';
import { dispatchPanel } from './dispatch.ts';
import type { GuestContext, GuestEntry, GuestRoom, GuestVerb } from './guest-room.ts';
import { boardFromChoices, boardQuestions, hearingReport, sendFromChoices, sendQuestion } from './hall-hearing.ts';
import { hallButton, hallExhibits, inspectHall, paragraph, readHallRecords, type Exhibit } from './hall-reader.ts';
import { evaluateHall, prepareHall, type HallResult, type HallStep, type HallTrial } from './hall-trial.ts';
import type { HallCounter } from './hall-ledger.ts';
import { hallStations } from './hall-stations.ts';
import { hallVisit } from './hall-visit.ts';
import './W05.css';
import './W05-stations.css';

export const room: GuestRoom = { id: 'W05', title: 'The Hall of Living Maps', compactTitle: 'Living Maps', mount };

export type HallPlace = HallCounter | 'desk';
export interface HallScene {
  visit?(place: HallPlace, verb: GuestVerb): void;
  dispatch?(count: number): void;
  dispose(): void;
}
export interface HallOptions {
  scene?(host: HTMLElement, targets: Readonly<Record<HallPlace, HTMLButtonElement>>): HallScene;
  talk?(ctx: GuestContext, place: HallPlace, opener: HTMLButtonElement): void;
}

/** The original guest room keeps its four targets. G3 also exposes the return press and practice cases. */
export function createTribunalRoom(options: HallOptions = {}): GuestRoom & { dispose(): void } {
  let cleanup: (() => void) | undefined;
  return {
    ...room,
    mount(ctx) {
      cleanup?.();
      cleanup = mount(ctx, options);
    },
    dispose() { cleanup?.(); cleanup = undefined; },
  };
}

/** Use the reference scene and Talk adapters after an admitted walk or Atlas
 * arrival. The run owns the courier branch, including dialogue and hints. */
export function mountHall(ctx: GuestContext, host: FieldworkHost, options: HallOptions) {
  return mount(ctx, options, host);
}

function mount(context: GuestContext, options?: HallOptions, host?: FieldworkHost): (() => void) | undefined {
  const quests = host && createQuestJournal(host, 'spec007:W05');
  const visit = quests && hallVisit(quests.field, host);
  const first = visit?.trial ?? prepareHall();
  if ((host && !visit) || first.outcome === 'authoring-error') {
    context.error(() => mount(context, options, host));
    return;
  }
  const ctx = visit ? { ...context, origin: visit.origin } : context;
  const { doc } = ctx;
  let rendering: HallScene | undefined;
  let sends = 0;
  const sent = () => { rendering?.dispatch?.(++sends); scene.dataset['sends'] = String(sends); };
  const stations = options && hallStations(ctx, sent, quests);
  let trial: HallTrial = first;
  let board: Record<string, string> = {}, prediction: Record<string, string> = {};
  let page = 0, steps: HallStep[] = [];
  let result: HallResult = visit?.result ?? evaluateHall(trial, { type: 'inspect' });
  let phase: 'board' | 'send' | 'prepared' | 'report' = result.proof ? 'report' : 'board';
  ctx.bindHints?.(() => ({ room: 'W05', trial, page, phase, result, courier: ctx.origin === 'IC-E2' }));
  const scene = doc.createElement('section'), banner = doc.createElement('header');
  scene.className = 'nq-hall';
  scene.setAttribute('aria-label', 'The Routing Tribunal at R5');
  const heading = doc.createElement('h2'), task = doc.createElement('p');
  const cast = doc.createElement('div'), clerk = doc.createElement('div');
  cast.className = 'nq-hall-witnesses';
  clerk.className = 'nq-hall-desk';
  const stamp = doc.createElement('span');
  stamp.setAttribute('aria-hidden', 'true');

  function update() {
    const rejected = result.outcome === 'rejected', practice = trial.configuration === 'unequal';
    scene.dataset['verdict'] = result.proof ? 'proof' : rejected ? 'failed' : 'hearing';
    heading.textContent = (practice ? 'Metrick’s retest' : 'The Routing Tribunal') + ' · Attempt ' + trial.attempt;
    task.textContent = result.proof ? 'O05 complete · Six local sends verified'
      : rejected ? 'Objection · Use Longshot’s desk to review and retry'
      : phase === 'prepared' ? 'Envelope ready · Use Longshot’s desk to release the courier'
      : practice ? 'Cost 21 · Use Longshot’s desk to check the new path'
      : result.sent.length ? 'R5 sent ' + result.sent.length + ' of 6 · Use Longshot’s desk to continue'
      : 'Use Longshot’s desk to rule';
    stamp.textContent = result.proof ? 'O05' : rejected ? '!' : result.sent.length ? result.sent.length + '/6' : 'R5';
  }
  function record(kind: GuestEntry['kind'], caption: string) {
    ctx.record({ kind, caption, observer: 'R5', family: 'ipv4', attempt: trial.attempt, configuration: trial.configuration,
      profile: trial.profile, ...(kind === 'proof' && { objective: 'spec007:O05' as const }) },
      result.records.at(-1)?.steps.at(-1));
  }

  function unavailable() {
    ctx.close();
    ctx.say('The hearing could not be verified. No proof was added. Check your expedition and return to the desk.');
  }

  function restart(changed: boolean) {
    const next = visit ? visit.retry(changed) : prepareHall(trial.attempt + 1, changed ? 'unequal' : 'base');
    if (!next) return unavailable();
    if (next.outcome === 'authoring-error') { ctx.error(() => restart(changed)); return; }
    ctx.close();
    trial = next;
    board = {};
    prediction = {};
    page = 0;
    steps = changed ? [{ type: 'change', withdraw: ['left'], offer: ['slow'] }] : [];
    result = evaluateHall(trial, { type: 'inspect' });
    phase = changed ? 'send' : 'board';
    update();
    const words = changed ? 'Metrick swaps in cost 21 via .10. This is a separate practice. Previous observations are stale.'
      : 'A fresh hearing. Both OSPF paths to the /25 cost 20. Previous observations stay in Evidence as history.';
    record('retry', words);
    ctx.say(words);
    hearing();
  }

  function dispatch(step: HallStep) {
    const before = result.records.length;
    const choices = trial.configuration === 'base' ? boardFromChoices(trial, board) : null;
    if (visit) {
      const next = visit.advance(choices, step);
      if (!next) return unavailable();
      result = next;
    } else {
      steps = [...steps, step];
      result = evaluateHall(trial, choices ? { type: 'tribunal', board: choices, steps }
        : { type: 'station', steps }, ctx.origin);
    }
    if (result.records.length > before) sent();
    phase = result.outcome === 'prepared' ? 'prepared' : 'report';
    prediction = {};
    update();
    if (phase === 'prepared') {
      const line = 'Annie sets out the courier’s matching envelope. The letter stays at the desk until you release it.';
      record('observed', line);
      ctx.say(line);
    } else {
      const { local, ruling, dispatch: courier } = report();
      const kind = result.proof ? 'proof' : result.outcome === 'rejected' ? 'failed' : 'observed';
      record(kind, [ruling, local, courier, result.sent.length ? 'No reply observed.' : ''].filter(Boolean).join(' '));
      ctx.say(ruling);
    }
    hearing();
  }

  function report() {
    return hearingReport(trial, result.sent.length, result.reason, result.dispatch === 'released');
  }

  function showLetter(pane: HTMLElement) {
    const letter = visit && dispatchPanel(doc, visit.dispatchSource, 'W05');
    if (letter) pane.append(letter);
  }

  function decision(pane: HTMLElement, actions: HTMLElement) {
    const { local, ruling, dispatch: courier } = report();
    const rejected = result.outcome === 'rejected', changed = trial.configuration === 'unequal';
    const title = result.proof ? 'The Tribunal rules in your favour'
      : rejected ? 'Longshot calls a halt' : changed ? 'Metrick completes the retest'
        : 'The gavel falls · Dispatch ' + result.sent.length + ' of 6';
    const status = paragraph(doc, ruling);
    status.className = 'nq-hall-ruling';
    pane.append(status);
    if (courier) pane.append(paragraph(doc, courier));
    if (result.sent.length) {
      // The final test uses the other pair. Keep the courier's own
      // envelope identifiable when reading the ruling after a return.
      const filed = result.proof && result.dispatch === 'released';
      const paths = filed ? ['Courier · ' + hearingReport(trial, 1, null, true).local, 'Final test · ' + local] : [local];
      for (const path of paths) {
        const trace = paragraph(doc, path);
        trace.className = 'nq-hall-path';
        pane.append(trace);
      }
      pane.append(paragraph(doc, (filed ? 'At R5 we recorded only local sends.' : 'R5 sent this frame.')
        + ' No reply or distant delivery was observed.'));
    } else pane.append(paragraph(doc, local));
    if (result.outcome === 'observed') {
      actions.append(hallButton(doc, 'Next packet', () => { phase = 'send'; hearing(); }));
    } else if (!result.proof) {
      actions.append(hallButton(doc, 'Start a fresh hearing', () => restart(false)));
      if (rejected) actions.append(hallButton(doc, changed ? 'Retry at cost 21' : 'Retest at cost 21', () => restart(true)));
    }
    if (result.records.length) {
      actions.append(hallButton(doc, 'Inspect sent packets', () => readHallRecords(ctx, desk, result, hearing)));
    }
    if (result.proof || result.dispatch === 'held') showLetter(pane);
    pane.append(actions, hallExhibits(doc, trial));
    // Fibber's rendered still sits beside the record of a local send, never in its place.
    if (result.sent.length) stillBeside(doc, pane);
    ctx.open(title, pane, desk, undefined, true);
  }

  function hearing() {
    const pane = doc.createElement('div'), actions = doc.createElement('div');
    pane.className = 'nq-hall-notes';
    actions.className = 'nq-hall-actions';
    if (phase === 'report') { decision(pane, actions); return; }
    if (phase === 'prepared') {
      const { selection, envelope } = trial.runs[0]!;
      pane.append(paragraph(doc, 'The courier holds up the letter. Destination · ' + selection.destination),
        paragraph(doc, 'Installed match · ' + selection.prefix + ' via ' + selection.immediate + '. Envelope '
          + envelope.id + ' goes to ' + envelope.dst + ' on ' + envelope.interface + '.'),
        paragraph(doc, 'No frame has left R5. Release the courier to send this letter one hop.'),
        hallButton(doc, 'Release the Last Courier', () => dispatch({ type: 'release', packet: 'letter' })));
      ctx.open('The Last Courier · Ready at the desk', pane, desk, undefined, true);
      return;
    }
    const sheets = boardQuestions(trial), drafting = phase === 'board';
    if (drafting && page === 0) showLetter(pane);
    const firstPacket = trial.configuration === 'base' && !result.sent.length;
    const courier = !drafting && ctx.origin === 'IC-E2' && firstPacket;
    const question = drafting ? sheets[page]! : sendQuestion(trial, result.sent.length, courier);
    const draft = drafting ? board : prediction;
    const panel = createPacketConsole(doc, { title: question.title, prediction: {
      prompt: question.prompt,
      fields: question.fields.map(f => ({ ...f, initial: draft[f.id] ?? '' })),
      sendLabel: drafting ? page === sheets.length - 1 ? 'Take the first packet' : 'Call the next witness'
        : courier ? 'Prepare the courier’s envelope' : 'Predict and send',
      onSend(answers) {
        Object.assign(draft, answers);
        if (drafting) {
          if (page < sheets.length - 1) page++;
          else phase = 'send';
          hearing();
        } else dispatch(sendFromChoices(trial, result.sent.length, courier, answers));
      },
    } });
    // A player may leave to talk to a witness and return to a half-filled draft.
    panel.element.addEventListener('change', event => {
      const radio = event.target;
      if (radio instanceof HTMLInputElement && radio.checked) draft[radio.name] = radio.value;
    });
    if ((drafting && page) || (!drafting && firstPacket)) {
      actions.append(hallButton(doc, 'Previous witness', () => {
        if (drafting) page--;
        phase = 'board';
        hearing();
      }));
    }
    if (courier) actions.append(hallButton(doc, 'Try to release without an envelope', () => dispatch({ type: 'release', packet: 'letter' })));
    if (trial.configuration === 'unequal') actions.append(hallButton(doc, 'Leave practice for a fresh hearing', () => restart(false)));
    pane.append(panel.element, actions, hallExhibits(doc, trial));
    const title = drafting ? 'Tribunal · Witness ' + (page + 1) + ' of ' + sheets.length
      : 'R5 · ' + (trial.configuration === 'unequal' ? 'Cost 21 practice' : 'Send ' + (result.sent.length + 1) + ' of 6');
    ctx.open(title, pane, desk, () => panel.dispose(), true);
  }

  function walk(to: string, line: string) {
    scene.dataset['at'] = to;
    ctx.say(line);
  }
  function witness(exhibit: Exhibit, name: string, talk: string, approach: string) {
    const control = ctx.target(name, (verb, opener) => {
      rendering?.visit?.(exhibit, verb);
      if (verb === 'look') scene.dataset['look'] = exhibit;
      if (verb === 'walk') walk(exhibit, approach);
      else if (verb === 'talk' && options?.talk) options.talk(ctx, exhibit, opener);
      else if (verb === 'talk') ctx.say(talk);
      else if (stations) stations(exhibit, opener, trial.configuration, verb === 'look');
      else inspectHall(ctx, opener, trial, exhibit);
    });
    control.dataset['station'] = exhibit;
    control.dataset['compact'] = { rib: 'Ribbit', fib: 'Fibber', rack: 'Annie' }[exhibit];
    cast.append(control);
    return control;
  }
  const desk = ctx.target('Longshot’s desk', (verb, opener) => {
    rendering?.visit?.('desk', verb);
    if (verb === 'walk') walk('desk', 'You step onto a compass rose. The needle points at the nearest unposted letter.');
    else if (verb === 'talk' && options?.talk) options.talk(ctx, 'desk', opener);
    else if (verb === 'talk') ctx.say('Longshot whispers, “Ada decides which maps we keep. I pick the most specific one that covers each letter’s destination.”');
    else if (verb === 'use') hearing();
    else if (result.records.length) readHallRecords(ctx, opener, result, hearing);
    else ctx.say('Three packets await a ruling. Use Longshot’s desk to hear the claims, then predict the routes. The witnesses keep the tables open.');
  });
  const rib = witness('rib', 'Professor Ribbit · RIB',
    '“Three offers for one /24!” Ribbit croaks. “Lady Ada trusts a lower distance. Metrick compares costs only within the same protocol.”',
    'You sidestep a puddle of green ink. Professor Ribbit offers you the routing ledger.');
  const fib = witness('fib', 'Fibber · FIB',
    '“Ribbit keeps the ledger. I use it to draw my map. Our /25 ends at .127. The Eels mark the path for each pair while the map stays the same.”',
    'You climb to Fibber’s map. Two tiny Eels trace the same river in opposite directions.'
      + (quests ? ' Look at Fibber for their Shuffle quest.' : ''));
  const rack = witness('rack', 'Adjacent Annie · Rack',
    '“The ARP Seal stocked these envelopes. Recursey finds the link. I address the frame to the neighbour on it. Ask someone farther on for proof of delivery.”',
    'You join Annie at the sorting rack. Four envelopes smell of warm beeswax.'
      + (quests ? ' Look at Annie’s rack for Recursey’s doll quest.' : ''));
  banner.append(heading, task);
  clerk.append(stamp, desk);
  scene.append(banner, clerk, cast);
  ctx.stage.append(scene);
  update();
  if (options && stations) {
    scene.classList.add('nq-hall-reference');
    desk.dataset['station'] = 'desk';
    const press = ctx.target('Return witness press', (verb, opener) => {
      rendering?.visit?.('press', verb);
      if (verb === 'walk') walk('press', 'An untouched pad waits beneath a hooked brass die.');
      else if (verb === 'talk' && options.talk) options.talk(ctx, 'press', opener);
      else if (verb === 'talk') ctx.say('The press waits for a reply. This hall only shows what leaves R5.');
      else stations('press', opener, trial.configuration, verb === 'look');
    });
    press.dataset['station'] = 'press';
    const pad = doc.createElement('div');
    pad.className = 'nq-hall-press';
    pad.append(press);
    scene.append(pad);
    if (options.scene) {
      const host = doc.createElement('div');
      host.className = 'nq-hall-render';
      scene.prepend(host);
      scene.classList.add('nq-hall-placed');
      rendering = options.scene(host, { rib, fib, rack, press, desk });
    }
  }
  ctx.say(result.proof ? 'O05 complete. Longshot kept all six dispatches. Use his desk to review them. No reply was observed here.'
    : ctx.origin === 'IC-E2' ? 'The Seal’s last courier waits by Longshot’s desk. “Birch got me here. Will you help prepare my next envelope?”'
    : options ? 'Use Longshot’s desk for the hearing. Look at a station for evidence or use it to practise.'
      : 'Ribbit gasps. “Three maps claim one road!”');
  return () => { visit?.dispose(); quests?.dispose(); rendering?.dispose(); };
}
