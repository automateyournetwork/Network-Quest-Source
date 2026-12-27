// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { creekStart, ripTimers, ripTransport, type CreekMessage, type CreekRow, type RipEvent,
  type RipResult } from '../../domain/network/rip.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import type { CreekAction, CreekVisit, Report } from './creek-visit.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';

type State = CreekVisit['state'];
type Exchange = RipEvent & { round: number; messages: CreekMessage[]; table: ReturnType<typeof creekStart>['initialTable'] };
const drafts = new WeakMap<State, Map<string, string>>();
const { topology, broadcast, udpDestination } = ripTransport.creek;
const name = { omit: 'Shutter · Simple split horizon', 'poison-reverse': 'Inkpot · Poison reverse' };
export const exchanges = (trial: RipResult) => trial.events.filter((e): e is Exchange => e.type.startsWith('round.'));
const time = (e: Exchange) => e.t + ' s · round ' + e.round;
const sent = (m: CreekMessage) => m.direction[0] + ' → ' + m.direction[1] + ' · ' + (m.sent ?? 'omitted');
const via = ([metric, hop]: CreekRow) => metric + (hop === 'connected' ? ' local' : ' via ' + hop);
const readings: Record<string, string> = {
  'no-entry-sent': 'No N entry',
  'keep-deletion-deadline': 'Still invalid',
  'ignore-other-hop': 'Ignored',
  invalidate: 'Withdrawn',
  refresh: 'Refreshed',
  'replace-invalid': 'Reinstated',
  'update-current-hop': 'Updated',
};

function fold(doc: Document, label: string, ...content: HTMLElement[]) {
  const details = doc.createElement('details'), summary = doc.createElement('summary');
  summary.textContent = label;
  details.append(summary, ...content);
  return details;
}

function model(doc: Document) {
  const { AB, BC, N } = topology;
  return fold(doc, 'Read the creek map and timing rules',
    table(doc, 'IPv4 · Neighbours before the cut', ['Link', 'Network', 'Distance to N'], [
      ['A ↔ B', AB, 'A needs 3 via B'],
      ['B ↔ C', BC, 'B needs 2 via C'],
      ['C ↔ village N', N, 'C needs 1 on its own link'],
    ]),
    paragraph(doc, 'Routing Information Protocol version 1 (RIPv1) · A neighbour reports a distance. Add one hop here. Follow changes from the current next hop even when the distance rises.'),
    paragraph(doc, 'Each local broadcast goes to ' + broadcast + ' on UDP ' + udpDestination + '. RIPv1 carries no mask. Only N is exported in these tables. The transit links stay up.'),
    paragraph(doc, 'The last refresh at A and B was at −29 s. Full tables go out every ' + ripTimers.periodic
      + ' s. The next round is at 1 s. Each send reads the latest table. B sends to C, then B to A, A to B and C to B.'),
    paragraph(doc, 'A change can trigger an earlier update. This trial waits ' + ripTimers.trigger
      + ' s unless a scheduled send gets there first. There is no random delay. These are virtual seconds.'),
    paragraph(doc, 'RFC 1058 and RFC 2453 · This RIPv1 exercise uses the RIPv2 timer profile. Timeout after '
      + ripTimers.timeout + ' s. Keep an invalid route for ' + ripTimers.garbage + ' s before deleting it.'));
}

export function messages(doc: Document, round: Exchange) {
  return table(doc, time(round) + (round.type === 'round.periodic' ? ' · periodic' : ' · triggered'),
    ['Mark', 'Update for N', 'Receiver’s row after this send'], round.messages.map(m =>
      [m.id, sent(m), readings[m.result] + ' · ' + via(m.receiver)]));
}

export function database(doc: Document, trial: RipResult) {
  const cards = trial.events.filter(e => e.type === 'card.read');
  return table(doc, cards[0]!['command'] + ' · ' + cards[0]!.t + ' s · VRF default · IPv4 · ' + topology.N,
    ['Router', 'Metric and source', 'Next hop and timer'], cards.map(e => {
      const row = e['row'] as CreekRow;
      const timer = row[4] !== null ? 'Delete at ' + row[4] + ' s' : row[3] !== null ? 'Timeout at ' + row[3] + ' s' : '';
      return [String(e['observer']), via(row), (row[2] ?? 'Local origin') + '\n' + timer];
    }));
}

function log(doc: Document, trial: RipResult, boundary = false) {
  const rounds = exchanges(trial);
  const metrics = ({ A, B, C }: Exchange['table']) => [A[0], B[0], C[0]].join(' / ');
  const selected = boundary ? rounds.filter(e => e.t >= 23 && e.t <= 27) : rounds;
  const rows = selected.map(e => [time(e), metrics(e.table), e.messages.map(sent).join('\n')]);
  if (!boundary) rows.unshift(['0 s · loss', metrics(trial.events[0]!['table'] as Exchange['table']), 'C loses N']);
  return table(doc, boundary ? 'The last three steps to infinity' : 'Route to N · one row per exchange', ['Time', 'Metrics A / B / C', 'Updates in order'], rows);
}

function comparison(doc: Document, trials: NonNullable<State['protected']>) {
  return table(doc, 'Round 1 · 1 s · Same loss, two remedies', ['Update', 'Shutter', 'Inkpot'],
    exchanges(trials.omit)[0]!.messages.map((m, i) => {
      const other = exchanges(trials['poison-reverse'])[0]!.messages[i]!;
      return [m.id, sent(m), sent(other)];
    }));
}

function marks(trial: RipResult, act: (action: CreekAction) => void): Prediction {
  const round = exchanges(trial)[0]!;
  const choices = round.messages.map((m): [string,string] => [m.id, m.id + ' · ' + sent(m)]);
  return {
    prompt: 'Mark two updates on your chosen run. Predict which one makes B stop sending travellers toward C.',
    fields: [
      question('format','How will you mark the updates?', ['event','By event ID'], ['tuple','By round, direction and metric']),
      question('reverse','Which return would have put the old route back at C?', ...choices),
      question('handling','What did that return carry?', ['poison-reverse','16 for N'], ['omit','No entry for N'], ['off','2 for N']),
      question('breaking','Which update withdraws B’s route to N?', ...choices),
      question('boundary','Where does the distance run out?',
        ['16','16 is finite. 17 means unreachable.'], ['15','15 is finite. 16 means unreachable.'],
        ['usable','15 is finite. 16 means infinity and can still forward.']),
    ], sendLabel: 'Send the correction',
    onSend(a) {
      const mark = (id: string): Report['breaking'] => {
        const m = round.messages.find(message => message.id === id);
        return a['format'] === 'tuple' && m ? { round: round.round, direction: m.direction, metric: m.sent } : id;
      };
      const late = a['boundary'] === '16';
      act({ type: 'stop-loop', handling: a['handling'] as Report['handling'], reverse: mark(a['reverse']!),
        breaking: mark(a['breaking']!), lastFinite: late ? 16 : 15, infinity: late ? 17 : 16,
        usableAtInfinity: a['boundary'] !== '15' });
    },
  };
}

const failure: Record<string, string> = {
  'sixteen-unreachable': 'C offered 15. One more hop puts B at 16, unreachable. The row remains for cleanup only.',
  'omission-has-no-metric': 'The shutter hides N when B sends back to C. No metric for N crosses that way. Check the other direction for C’s withdrawal.',
  'reverse-does-not-withdraw-at-B': 'Watch the receiver. B can keep C from learning a false route, but B withdraws only when its own next hop C reports the loss.',
};

export function creekCaption({ phase, result }: State) {
  switch (phase) {
    case 'ready': return 'Ripley hauls in the same skiff twice. “The Lost took our mill road. Who keeps putting it back?” Use Ripley.';
    case 'lost': return '0 s · C loses N and marks it unreachable. B still believes the village is two hops away.';
    case 'rumour': return '1 s · C hears B’s old 2 and installs 3 via B. C now sends 3. B takes 4 via C. Both point at each other.';
    case 'count': return '23 s · A and C report 15 in their tables. B has 14. All three numbers are finite. The mill is still cut off.';
    case 'sunk': return 'The sixteenth pad sinks. At 25 s C sends 15 and B adds one. At 27 s B passes the bad news to both banks.';
    case 'mark': return 'Try the same loss both ways. The shutter omits a route on the way back. The inkpot sends it back at infinity.';
    case 'failed': return 'Check your prediction. ' + failure[result!.reason!];
    case 'proven': return 'O07 verified · C’s poison reaches B. Ripley moors the skiffs and takes down the false sign. The mill road stays closed.';
  }
}

export function openCreek(ctx: GateContext, opener: HTMLElement, visit: CreekVisit, refresh: () => void, look: boolean) {
  const { doc } = ctx, { state } = visit;
  const { phase, count, remedy, fields, attempt } = state;
  const content = [paragraph(doc, creekCaption(state))] as HTMLElement[];
  function act(action: CreekAction) {
    if (state !== visit.state) return;
    if (!visit.advance(action, state)) {
      ctx.close();
      ctx.say('The creek reading could not be verified. No proof was added. Return to the creek for a fresh reading.');
      return;
    }
    refresh();
    if (action === 'retry') ctx.close();
    ctx.say(creekCaption(visit.state));
    if (action !== 'retry') openCreek(ctx, opener, visit, refresh, false);
  }
  const button = (label: string, action: CreekAction) => {
    if (!look) content.push(hallButton(doc, label, () => act(action)));
  };
  if (phase === 'ready') {
    content.push(paragraph(doc, 'A → B → C → village N · ' + topology.N + '. Each link costs one hop. The frogs send their distances to their neighbours. Recreate the loss before trying a remedy.'));
    button('Disconnect village N', 'cut');
  }
  if (phase === 'lost') button('Launch B’s skiff', 'launch');
  if (phase === 'rumour') {
    content.push(messages(doc, exchanges(count!)[0]!));
    button('Follow the count to 15', 'follow');
  }
  if (phase === 'count') {
    content.push(messages(doc, exchanges(count!).at(-1)!));
    button('Test the sixteenth pad', 'sink');
  }
  if (phase === 'sunk') {
    content.push(log(doc, count!, true), paragraph(doc, 'A metric of 16 means unreachable. Each frog keeps a crossed-out row for a while. Pick one way to stop the rumour at the first exchange. Compare it with the other on the next page.'));
    button('Test the shutter', 'omit');
    button('Test the inkpot', 'poison-reverse');
  }
  if (state.protected && remedy) {
    const trial = state.protected[remedy];
    content.push(paragraph(doc, 'Your run · ' + name[remedy]), comparison(doc, state.protected),
      fold(doc, 'Inspect the receiver after each send', messages(doc, exchanges(trial)[0]!),
        log(doc, trial), database(doc, trial)));
  }
  if (phase === 'failed') button('Start a fresh attempt', 'retry');
  if (fields) {
    content.push(paragraph(doc, 'Field report · ' + fields['breaking'] + ' · C → B. The last finite distance is '
      + fields['lastFinite'] + '. A metric of ' + fields['infinity'] + ' is unreachable. The route at B stays in the database only until deletion.'));
    if (!count) content.push(paragraph(doc, 'Retained report. Use the round paddle to replay fresh examples.'));
  }
  if (count) content.push(fold(doc, 'Read the unguarded count and database', log(doc, count), database(doc, count)));
  content.push(model(doc));
  for (const old of state.stale) content.push(fold(doc, 'Attempt ' + old.attempt + ' · stale',
    paragraph(doc, name[old.remedy!] + ' · ' + failure[old.result!.reason!]), log(doc, old.count!), log(doc, old.protected![old.remedy!])));
  const prediction = !look && phase === 'mark' && remedy ? marks(state.protected![remedy], act) : undefined;
  if (prediction && !drafts.has(state)) drafts.set(state, new Map([['format', 'event']]));
  desk(ctx, opener, 'The Village Sixteen Hops Away', 'W07 · Attempt ' + attempt + ' · Virtual time',
    content, prediction, drafts.get(state));
}
