// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { biffStart, crossingStart, roadStation, runStaticTrial, type StaticResult } from '../../domain/network/static.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { lines, routeCard } from './road-reader.ts';
import { practiceButton } from './practice.ts';
import { escapement } from './road-practice.ts';

type Practice = 'biff' | 'knight' | 'hole' | 'wheel';
type Answer = Readonly<Record<string, string>>;
interface Exercise extends Omit<Prediction, 'onSend'> {
  readonly title: string;
  run(a: Answer): StaticResult[];
  explain(doc: Document, results: StaticResult[]): HTMLElement[];
}

const exercises: Record<Practice, Exercise> = {
  biff: {
    title: 'Biff’s deadline',
    prompt: 'Single-hop BFD · Gary needs 100 ms between controls. His peer requests 80 ms. Use the larger interval times the peer’s multiplier of 3. Gary advertises 4. The last valid control before silence arrives at 0 ms. The fault starts at 1 ms.',
    fields: [question('deadline','If the adjacent peer goes silent, when does Gary declare Down?',
      ['300','300 ms'], ['301','301 ms'], ['400','400 ms'])],
    sendLabel: 'Compare the two breaks',
    run: a => [
      runStaticTrial('biff', biffStart('adjacent'), { type: 'predict', readAt: [299,300], claim: { downAt: Number(a['deadline']) } }),
      runStaticTrial('biff', biffStart('far'), { type: 'predict', readAt: [299,300], claim: { session: 'up', scope: 'adjacent' } }),
    ],
    explain(doc, results) {
      const samples = results.map(r => r.events.filter(e => e.type === 'bfd.sample'));
      return [table(doc, 'Biff · Gary to 203.0.113.2', ['Time','Silent peer','Far break'],
        samples[0]!.map((e, i) => [e.at + ' ms', String(e['session']), String(samples[1]![i]!['session'])])),
      paragraph(doc, 'Gary waits 3 × 100 ms from the last valid receipt. With a distant cut the peer keeps sending controls, most recently at '
        + results[1]!.residual['lastValid'] + ' ms. Both carriers stay up. This station has no routing client.')];
    },
  },
  knight: {
    title: 'The floating causeway',
    prompt: 'Two eligible static routes share the /24. Primary has administrative distance 1. Both metrics are 0. Gary can install two equal paths. Try a distance for Spare.',
    fields: [question('backup','Spare’s distance', ['B1','1'], ['B2','2'], ['B10','10']),
      question('standby','Which route stays in reserve?', ['none','Neither'], ['backup','Spare'])],
    sendLabel: 'Try the distance',
    run(a) {
      const spare = a['backup'] === 'B2' ? 'B2' : a['backup'] === 'B1' ? 'B1' : 'B10';
      return [runStaticTrial('road', roadStation(spare), { type: 'submit', steps: [
        { type: 'read', at: 50 }, { type: 'send', at: 60, packet: 'letter' }, { type: 'send', at: 90, packet: 'second' },
        { type: 'predict', at: 120, standby: a['standby'] === 'none' ? null : spare },
      ] })];
    },
    explain(doc, [r]) {
      return [paragraph(doc, 'Distance 1 ties. Both install, so the second pair uses Spare in this example. At 2 or 10 the spare floats above 1 until the primary becomes ineligible.'),
        ...lines(r!.events.filter(e => e.type === 'outbound')).map(line => paragraph(doc, line)), routeCard(doc, r!.events)];
    },
  },
  hole: {
    title: 'The discard funnel',
    prompt: 'Try the lookup on a copy. C sends 10.20.0.0/24 to Grove. N points 10.20.0.0/16 at Null0. D is the default. Which installed match is longest?',
    fields: [question('covered','10.20.0.254', 'C', 'N', 'D'), question('hole','10.20.1.1', 'C', 'N', 'D')],
    sendLabel: 'Send both samples',
    run: a => [runStaticTrial('road', roadStation(), { type: 'submit', steps: [
      { type: 'send', at: 50, packet: 'covered' }, { type: 'send', at: 80, packet: 'hole' },
      { type: 'predict', at: 81, covered: a['covered']!, hole: a['hole']! },
    ] })],
    explain(doc, [r]) {
      return [paragraph(doc, 'The /24 wins for the first address. Only the /16 and /0 match the second.'),
        ...lines(r!.events.slice(0,-1)).map(line => paragraph(doc, line))];
    },
  },
  wheel: {
    title: 'The Ancient WAN Crossing · X8 loan practice',
    prompt: 'The wheel carries PPP over Ethernet. The Ethernet payload holds 1,500 bytes. Reserve 6 bytes for PPPoE and 2 for the PPP protocol field.',
    fields: [question('fits','Will this 1,493-byte IP packet fit in one frame?', ['yes','Yes'], ['no','No'])],
    sendLabel: 'Test 1,493 bytes',
    run: a => [runStaticTrial('crossing', crossingStart('pppoe'), {
      type: 'negotiate', checkBytes: 1493, claim: { fits: a['fits'] === 'yes' },
    })],
    explain(doc, [r]) {
      const { residual } = r!;
      return [paragraph(doc, 'After discovery, LCP opens the link. IPCP negotiates ' + residual['clientAddress']
        + '. The MTU is ' + Number(residual['mtuBytes']).toLocaleString('en-US') + ' bytes. This packet exceeds it by one byte.'),
      paragraph(doc, 'Loan demonstration only. No Copper Warrens visit or ticket recorded.')];
    },
  },
};

/** Optional instruments have no campaign handle. They cannot install evidence. */
export function practice(ctx: GateContext, opener: HTMLElement, place: Practice, openTicket?: () => void) {
  const { doc } = ctx, exercise = exercises[place];
  const heading = 'Separate practice · No objective or ticket credit';
  function onSend(answers: Answer) {
    const results = exercise.run(answers);
    const again = hallButton(doc, 'Try again', () => practice(ctx, opener, place, openTicket));
    if (results.some(r => r.outcome !== 'accepted' && r.outcome !== 'rejected')) {
      desk(ctx, opener, exercise.title, heading, [paragraph(doc, 'Instrument unavailable. Your field report is unchanged.'), again]);
      return;
    }
    const ok = results.every(r => r.outcome === 'accepted');
    desk(ctx, opener, exercise.title, heading, [paragraph(doc, ok ? 'Prediction confirmed.' : 'Check your prediction.'),
      ...exercise.explain(doc, results), again]);
  }
  const offer = place === 'wheel' && openTicket;
  const extras = place === 'biff' ? [practiceButton(ctx, opener, 'W06', escapement)] : [];
  desk(ctx, opener, offer ? 'The Ancient WAN Crossing' : exercise.title, offer ? 'W06 · Optional X8 or practice' : heading,
    offer ? [hallButton(doc, 'Open X8 · The Ancient WAN Crossing', offer), paragraph(doc, heading)] : extras, { ...exercise, onSend });
}
