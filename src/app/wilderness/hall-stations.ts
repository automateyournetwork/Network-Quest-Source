// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { evaluateTribunal, openTribunal, tribunalStations, type TribunalResult,
  type TribunalStation, type TribunalStep } from '../../domain/network/tribunal.ts';
import { appendAddressText } from '../../ui/wilderness/address-groups.ts';
import type { QuestJournal } from '../../state/wilderness/quest-journal.ts';
import { createPacketConsole } from '../../ui/wilderness/console.ts';
import type { GuestContext } from './guest-room.ts';
import { counterTitles, settledLedger, type HallCounter } from './hall-ledger.ts';
import { makePrediction, observationReason, stationCards } from './hall-prompts.ts';
import { hallButton, paragraph, readHallRecords } from './hall-reader.ts';
import type { HallConfiguration } from './hall-scene.ts';
import { catapult } from './hall-practice.ts';
import { practiceButton } from './practice.ts';
import { questButton } from './quest.ts';
import { eelShuffle, nestedDolls } from './hall-quests.ts';

type Attempt = {
  readonly number: number;
  readonly result: TribunalResult;
  readonly steps: readonly TribunalStep[];
  readonly draft: Record<string, string>;
};
const advice: Record<string, string> = {
  'wrong-coverage-edge': 'Compare the destination’s last octet against the /25 boundary.',
  'no-installed-match': 'Check that the default is still installed before using it.',
  'ebgp-lower-distance-than-ospf': 'Compare eBGP and OSPF distances for the same prefix.',
  'incomparable-protocol-metrics': 'The OSPF cost and EIGRP metric use different units. Compare distances.',
  'cost-removes-member': 'Check the OSPF costs and the current pair marks again.',
  'unusable-distance': 'Check the AD of the host offer before using the longest match.',
  'requires-terminal-next-hop': 'Trace all three lookups to the neighbour on the connected link.',
  'cycle-has-no-connected-terminal': 'Check whether the chain reaches a connected route.',
  'distinct-pairs-can-collide': 'Different pairs may use the same member. Compare all four sends.',
};

function observations(doc: Document, trial: Attempt) {
  const list = doc.createElement('ol');
  list.className = 'nq-hall-outcomes';
  let sent = 0;
  for (const [i, step] of trial.steps.entries()) {
    const item = doc.createElement('li');
    if (step.type === 'change') {
      item.textContent = changeLabel(step);
    } else if (step.type === 'lookup-prefix') {
      const event = trial.result.events.find(e => e.type === 'prefix.shown' && e.destination === step.destination);
      if (event?.type !== 'prefix.shown') continue;
      appendAddressText(item, 'Lookup ' + step.destination + ' · You chose ' + (step.prefix ?? 'no match'));
      item.append(paragraph(doc, 'R5 found ' + (event.prefix ?? 'no installed match') + '. No frame sent.'));
    } else if (step.type === 'predict-send') {
      const event = trial.result.events.filter(e => e.type === 'choice.shown')[sent];
      const record = trial.result.records[sent++];
      const selection = record?.steps.at(-1)?.after.selection;
      if (!event || !selection || !record) continue;
      const prediction = [step.route, step.prefix, step.adjacency, step.resolution?.join(' → '), observationReason(step.reason)];
      const { source, destination, entry, prefix, immediate } = selection;
      const line = source + ' → ' + destination + ' · ' + entry.route + ' · ' + prefix + ' via ' + immediate + ' on ' + entry.interface;
      appendAddressText(item, 'You chose ' + prediction.filter(Boolean).join(' · '));
      item.append(paragraph(doc, 'R5 sent · ' + line),
        paragraph(doc, 'Path ' + entry.resolution.join(' → ') + ' · ' + observationReason(event.reason)));
    }
    item.value = i + 1;
    list.append(item);
  }
  return list;
}

function changeLabel(step: Extract<TribunalStep, { type: 'change' }>) {
  return [step.withdraw.length && 'Withdraw ' + step.withdraw.join(', '),
    step.offer.length && 'Offer ' + step.offer.join(', ')].filter(Boolean).join(' · ');
}

/** Practice never advances the main hearing. Keep each counter’s trials while the room is mounted. */
export function hallStations(ctx: GuestContext, dispatch: () => void, quests?: QuestJournal) {
  const { doc } = ctx;
  const trials = new Map<TribunalStation['id'], Attempt[]>();
  const pane = () => {
    const body = doc.createElement('div');
    body.className = 'nq-hall-notes nq-hall-practice';
    return body;
  };
  function actions() {
    const group = doc.createElement('div');
    group.className = 'nq-hall-actions';
    return group;
  }

  function enter(place: HallCounter, opener: HTMLElement, configuration: HallConfiguration, inspect: boolean) {
    const view = openTribunal(configuration);
    if (view.outcome !== 'accepted') { ctx.error(() => enter(place, opener, configuration, inspect)); return; }
    const body = pane();
    if (inspect) {
      body.append(paragraph(doc, 'R5 · IPv4 · VRF HALL · Hearing · ' + configuration + ' · Read only. No frame sent by inspecting.'));
      const choices = quests && (place === 'fib' || place === 'rack') ? actions() : body;
      if (choices !== body) body.append(choices);
      choices.append(hallButton(doc, 'Try the practice stations', () => enter(place, opener, configuration, false)));
      if (quests && place === 'fib') choices.append(questButton(ctx, opener, quests, 'SQ05', eelShuffle));
      if (quests && place === 'rack') choices.append(questButton(ctx, opener, quests, 'SQ06', nestedDolls));
      body.append(settledLedger(doc, view, place));
      ctx.open(counterTitles[place], body, opener);
      return;
    }
    body.append(paragraph(doc, 'Optional fieldwork at R5. Each case has its own maps. Your hearing at Longshot’s desk can wait.'),
      hallButton(doc, 'Read the hearing tables', () => enter(place, opener, configuration, true)));
    if (place === 'fib') body.append(practiceButton(ctx, opener, 'W05', catapult));
    const counters: HallCounter[] = ['rib', 'fib', 'rack'];
    if (place !== 'press') counters.unshift(...counters.splice(counters.indexOf(place), 1));
    for (const key of counters) {
      const heading = doc.createElement('h3');
      heading.textContent = counterTitles[key];
      const shelf = actions();
      for (const station of tribunalStations) {
        const [at, title] = stationCards[station.id];
        if (at !== key) continue;
        const history = trials.get(station.id) ?? [];
        const current = history.at(-1);
        const label = current?.result.outcome === 'accepted' ? 'Verified' : current?.result.outcome === 'rejected' ? 'Review' : 'Resume';
        const button = hallButton(doc, title + (current ? ' · ' + label : ''), () => {
          const back = () => enter(place, opener, configuration, false);
          if (current) practice(station, opener, history, back);
          else start(station, opener, history, back);
        });
        button.dataset['stationId'] = station.id;
        shelf.append(button);
      }
      body.append(heading, shelf);
    }
    ctx.open('The Routing Tribunal · Practice stations', body, opener);
  }

  function start(station: TribunalStation, opener: HTMLElement, history: Attempt[], back: () => void) {
    const number = history.length + 1;
    const result = evaluateTribunal({ type: 'station', id: station.id, steps: [] }, { configuration: station.initial, attempt: number });
    if (result.outcome === 'authoring-error') {
      ctx.error(() => start(station, opener, history, back));
      return;
    }
    history.push({ number, result, steps: [], draft: {} });
    trials.set(station.id, history);
    practice(station, opener, history, back);
  }

  function practice(station: TribunalStation, opener: HTMLElement, history: Attempt[], back: () => void) {
    const trial = history.at(-1)!;
    const { result, number, steps, draft } = trial;
    const view = result.views.at(-1)!;
    const prompt = station.steps[steps.length];
    const [place, title, lead] = stationCards[station.id];
    const body = pane(), tools = actions();
    body.dataset['outcome'] = result.outcome;
    const again = () => practice(station, opener, history, back);
    const done = result.outcome === 'accepted' || result.outcome === 'rejected';

    function commit(step: TribunalStep) {
      if (!body.isConnected || history.at(-1) !== trial) return;
      const next = [...steps, step];
      const updated = evaluateTribunal({ type: 'station', id: station.id, steps: next },
        { configuration: station.initial, attempt: number });
      if (updated.outcome === 'authoring-error') { ctx.error(again); return; }
      history[history.length - 1] = { number, result: updated, draft: {}, steps: next };
      if (updated.records.length > result.records.length) dispatch();
      ctx.say(title + ' · ' + (updated.outcome === 'accepted' ? 'Practice verified.'
        : updated.outcome === 'rejected' ? 'Check your prediction against the evidence.'
        : step.type === 'change' ? 'Compare the updated tables.' : 'Observation recorded.'));
      again();
    }

    body.append(paragraph(doc, 'R5 · IPv4 · VRF HALL · Practice ' + number + ' · Current maps · ' + view.configuration));
    if (done) {
      const label = result.outcome === 'accepted' ? 'Verified. This practice earns no tribunal proof.'
        : 'Check your prediction. ' + (advice[result.reason!] ?? 'Compare the selected map, its path and Annie’s envelope with your choice.');
      const status = paragraph(doc, label);
      status.className = 'nq-hall-ruling';
      body.append(status);
      tools.append(hallButton(doc, 'Retry with fresh maps', () => start(station, opener, history, back)));
    } else {
      body.append(paragraph(doc, lead));
    }
    tools.append(hallButton(doc, 'All practice stations', back));
    if (result.records.length) tools.append(hallButton(doc, 'Inspect sent packets', () =>
      readHallRecords(ctx, opener, result, again, 'Back to practice')));
    body.append(tools);
    if (steps.length) {
      body.append(observations(doc, trial));
      if (result.records.length) body.append(paragraph(doc, 'Local sends only. No reply observed. Delivery unverified.'));
    }

    body.append(settledLedger(doc, view));
    if (result.views.length > 1) {
      for (const old of result.views.slice(0, -1)) {
        const block = doc.createElement('details'), label = doc.createElement('summary');
        label.textContent = 'Earlier maps · ' + old.configuration + ' · stale';
        block.append(label, settledLedger(doc, old, place));
        body.append(block);
      }
    }
    let dispose: (() => void) | undefined;
    if (!done && prompt) {
      const task = 'Step ' + (steps.length + 1) + ' of ' + station.steps.length;
      if (prompt.type === 'change') {
        const change = paragraph(doc, task + ' · ' + changeLabel(prompt));
        change.className = 'nq-hall-path';
        const apply = hallButton(doc, 'Change offers and inspect', () => commit(prompt));
        tools.prepend(hallButton(doc, 'Go to proposed change', () => {
          apply.focus({ preventScroll: true });
          change.scrollIntoView({ block: 'center' });
        }));
        body.append(change, apply);
      } else {
        const panel = createPacketConsole(doc, { title: task, prediction: makePrediction(station, prompt, view, draft, commit) });
        tools.prepend(hallButton(doc, 'Go to prediction', () => {
          const first = panel.element.querySelector<HTMLElement>('form fieldset:first-child input:checked')
            ?? panel.element.querySelector<HTMLElement>('form input');
          first?.focus({ preventScroll: true });
          first?.scrollIntoView({ block: 'center' });
        }));
        panel.element.addEventListener('change', event => {
          const radio = event.target;
          if (radio instanceof HTMLInputElement && radio.checked) draft[radio.name] = radio.value;
        });
        body.append(panel.element);
        dispose = () => panel.dispose();
      }
    }
    if (history.length > 1) {
      const archive = doc.createElement('details'), label = doc.createElement('summary');
      label.textContent = 'Earlier attempts · stale';
      archive.append(label);
      for (const old of history.slice(0, -1)) {
        archive.append(paragraph(doc, 'Attempt ' + old.number + ' · ' + old.result.outcome), observations(doc, old));
        if (old.result.records.length) archive.append(hallButton(doc, 'Replay attempt ' + old.number, () =>
          readHallRecords(ctx, opener, old.result, again, 'Back to practice')));
      }
      body.append(archive);
    }
    ctx.open(title, body, opener, dispose);
  }
  return enter;
}
