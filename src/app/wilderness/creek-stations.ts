// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { creekStart, linksStart, ripTimers, runRipTrial, silenceStart, type Horizon,
  type RipResult } from '../../domain/network/rip.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { database, exchanges, messages } from './creek-reader.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { paddle as guidedPaddle } from './creek-practice.ts';
import { practiceButton } from './practice.ts';

const heading = 'Untimed practice · No objective credit';
const paddle = 'Lily-pad dispatch · Full trace';
const trials = { off: 'No guard', omit: 'Simple split horizon', 'poison-reverse': 'Poison reverse', fast: 'Early warning' };
type Run = Horizon | 'fast';
type Activity = 'pad' | 'buoy' | 'boat';
type Answers = Readonly<Record<string, string>>;
interface Exercise extends Omit<Prediction, 'onSend'> {
  readonly title: string;
  check(a: Answers): RipResult;
  explain(doc: Document, trial: RipResult): HTMLElement[];
}

const exercises: Record<Activity, Exercise> = {
  pad: {
    title: paddle,
    prompt: 'No guard · At 23 s A and C have 15 via B. B has 14 via C. B accepts changes from its current next hop. A receiver adds one hop up to 16.',
    fields: [question('capped', 'Which update first drives B to 16, unreachable?',
      ['r13.AB','Round 13 · A → B'], ['r13.CB','Round 13 · C → B'], ['r14.BC','Round 14 · B → C'])],
    sendLabel: 'Test the next round',
    check: a => runRipTrial('creek', creekStart(), { type: 'step', firstInvalidAfterCount: a['capped']!,
      lastFinite: 15, infinity: 16, usableAtInfinity: false }),
    explain(doc, trial) {
      return [paragraph(doc, 'B ignores A’s offer of 15. The same distance from its own next hop C forces B to 16. The pad sinks.'),
        messages(doc, exchanges(trial).find(r => r.round === 13)!)];
    },
  },
  buoy: {
    title: 'The silence buoy',
    prompt: 'A hears one final update from B at 0 s. After ' + ripTimers.timeout
      + ' s of silence A marks the route unreachable, then retains that entry for ' + ripTimers.garbage + ' s.',
    fields: [question('expire','When will A stop using the route?', '30','179','180'),
      question('absent','When will the route disappear from the table?', '180','299','300')],
    sendLabel: 'Let the clock run',
    check: a => runRipTrial('silence', silenceStart(), { type: 'predict-expiry',
      unusableAt: Number(a['expire']), absentAt: Number(a['absent']) }),
    explain(doc, trial) {
      const rows = trial.events.filter(e => e.type !== 'periodic.AB').map(e => {
        const row = e['row'] as { metric: number; via: string } | null;
        const update = trial.events.find(r => r.t === e.t && r.type === 'periodic.AB');
        return [e.t + ' s', row ? row.metric + ' via ' + row.via : 'Deleted',
          (e['usable'] ? 'Finite' : 'Unusable') + (update ? ' · sent ' + (String(update['metrics']) || 'no entry') : '')];
      });
      return [paragraph(doc, 'Timeout marks the route with 16. Garbage collection removes it later, before the next simultaneous send.'),
        table(doc, 'A · No further refreshes', ['Clock', 'Route to N', 'Status and periodic output'], rows)];
    },
  },
  boat: {
    title: 'The speedboat and the raft',
    prompt: 'B has no route to N. A offers distance 3 at 10,000 Mb/s. C offers 1 at 10 Mb/s. Each crossing costs one hop.',
    fields: [question('via','Which neighbour will B use?', 'A','C'),
      question('basis','What decides it?', ['hops','Fewest hops'], ['Mbps','Fastest link'])],
    sendLabel: 'Release both boats',
    check: a => runRipTrial('links', linksStart(), { type: 'choose-path', via: a['via']!, basis: a['basis']! }),
    explain(doc, { events, residual }) {
      return [paragraph(doc, 'B installs ' + residual['via'] + ' at metric ' + residual['metric']
        + '. The slow raft wins because RIP counts hops here.'),
        table(doc, 'B · Candidates after adding one hop', ['Neighbour', 'Metric', 'Next hop'],
          events.map((e, i) => [i ? 'C' : 'A', String(e['metric']), String(e['via'])]))];
    },
  },
};

function tryIt(ctx: GateContext, opener: HTMLElement, id: Activity) {
  const { doc } = ctx, exercise = exercises[id];
  const again = () => tryIt(ctx, opener, id);
  const back = () => id === 'pad' ? [hallButton(doc, 'Back to paddle', () => dispatch(ctx, opener))] : [];
  desk(ctx, opener, exercise.title, heading, back(), { ...exercise, onSend(answers) {
    const trial = exercise.check(answers);
    const ok = trial.outcome === 'accepted', graded = ok || trial.outcome === 'rejected';
    const line = graded ? ok ? 'Prediction confirmed.' : 'Check your prediction.' : 'This instrument could not be read.';
    desk(ctx, opener, exercise.title, heading, [paragraph(doc, line), ...(graded ? exercise.explain(doc, trial) : []),
      hallButton(doc, 'Try again', again), ...back()]);
  } });
}

// Derive the available stops from the actual send schedule. Changing the
// guard always resets the sample. Only a player action advances the trial.
function dispatch(ctx: GateContext, opener: HTMLElement, mode: Run = 'off') {
  const { doc } = ctx;
  const start = mode === 'fast' ? creekStart('off', 0) : creekStart(mode);
  const all = runRipTrial('creek', start, { type: 'inspect' });
  const stops = [...new Set([0, ...exchanges(all).map(e => e.t)])];
  // Step in place. Keep the same focused control while its direction is
  // available, then offer the reverse direction at the end of the trace.
  const end = stops.length - 1;
  let step = 0;
  const controls = doc.createElement('div'), readings = doc.createElement('div');
  const visible = doc.createElement('p'), status = doc.createElement('span');
  visible.setAttribute('aria-hidden', 'true');
  status.className = 'nq-creek-announcement';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  // Orca can discard status events in the same burst as the replacement
  // tables. Update the page immediately, then announce only the last step.
  let announcement: number | undefined;
  function report(message: string) {
    visible.textContent = message;
    const view = doc.defaultView;
    view?.clearTimeout(announcement);
    if (!view || !status.isConnected) {
      status.textContent = message;
      return;
    }
    announcement = view.setTimeout(() => {
      if (status.isConnected) status.textContent = message;
    }, 180);
  }
  const previous = hallButton(doc, 'Previous round', () => show(step - 1));
  const next = hallButton(doc, 'Next round', () => show(step + 1));
  const skip = hallButton(doc, 'Skip to last round', () => show(end));
  const restart = hallButton(doc, 'Replay from loss', () => show(0));
  controls.append(previous, next, skip, restart);
  function show(index: number) {
    if (index < 0 || index > end) return;
    const trial = runRipTrial('creek', start, { type: 'inspect', through: stops[index]! });
    if (trial.outcome !== 'observed') {
      report('The paddle needs repair. Your field report is unchanged.');
      return;
    }
    step = index;
    const round = exchanges(trial).at(-1);
    report(round
      ? round.t + ' s · round ' + round.round + ' · ' + round.messages.length + (round.messages.length === 1 ? ' update' : ' updates')
      : '0 s · N disappears at C. Turn the paddle once for each exchange.');
    const active = doc.activeElement;
    previous.hidden = restart.hidden = step === 0;
    next.hidden = skip.hidden = step === end;
    if (step === 0 && (active === previous || active === restart)) next.focus();
    if (step === end && (active === next || active === skip)) previous.focus();
    readings.replaceChildren(...(round ? [messages(doc, round)] : []), database(doc, trial));
  }
  show(0);
  const settings = doc.createElement('div');
  for (const option of Object.keys(trials) as Run[]) {
    const button = hallButton(doc, trials[option], () => dispatch(ctx, opener, option));
    button.setAttribute('aria-pressed', String(mode === option));
    settings.append(button);
  }
  const tip = {
    off: 'B can send a stale distance back to C before C speaks.',
    omit: 'Leave N out on the way back to the neighbour that supplied it.',
    'poison-reverse': 'Send N back at 16 to the neighbour that supplied it.',
    fast: 'No guard. This time C sends poison immediately at 0 s, before B can pass on the old rumour.',
  }[mode];
  desk(ctx, opener, paddle, heading, [practiceButton(ctx, opener, 'W07', guidedPaddle),
    paragraph(doc, trials[mode] + ' · ' + tip), controls, visible, status, readings,
    paragraph(doc, 'Start again with a different warning.'), settings,
    hallButton(doc, 'Try the sixteenth pad', () => tryIt(ctx, opener, 'pad'))]);
}

export function station(ctx: GateContext, opener: HTMLElement, place: 'paddle' | 'buoy' | 'boat' | 'count') {
  if (place === 'paddle') dispatch(ctx, opener);
  else if (place === 'count') desk(ctx, opener, 'Count Downula', 'A candle for each hop · Rehearsal before the cut',
    [replay(ctx.doc, [
      'You stand upstream of A. Imagine a traceroute to N along A → B → C. Each test starts with a fresh packet. Assume each reply can get back.',
      'First probe · TTL 1. A takes the last candle. The probe expires and A sends Time Exceeded back to you.',
      'Second probe · TTL 2. A leaves one. B takes the last and replies through A.',
      'Third probe · TTL 3. A leaves two, B leaves one and C takes the last. Its reply returns through B and A.',
      '“Snuff! One candle fewer, one road further.” TTL limits one packet’s life. RIP counts the distance to a network. A silent hop alone cannot prove a break.',
    ], 'Read the candle rehearsal')]);
  else tryIt(ctx, opener, place);
}
