// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { biffStart, runStaticTrial, type StaticResult } from '../../domain/network/static.ts';
import type { QuestPage } from './quest.ts';

const samples = (trial: StaticResult) => trial.events.filter(e => e.type === 'bfd.sample')
  .map(e => e.at + ' ms · ' + e['session']).join(', ');

/** Single-hop asynchronous BFD. All times are virtual. No client drives a route. */
export function heartbeat(): QuestPage {
  const local = biffStart('adjacent');
  const late = { ...local, localRequiredMinRx: 80, peerDesiredMinTx: 100, validControls: [0,90], faultAt: 95 };
  function scope(session: 'up' | 'down'): QuestPage | null {
    const trial = runStaticTrial('biff', biffStart('far'), {
      type: 'predict', readAt: [299,300], claim: { session, scope: 'adjacent' },
    });
    if (trial.outcome === 'authoring-error') return null;
    const report = [samples(trial), 'The control at ' + trial.residual['lastValid'] + ' ms pushed Gary’s deadline to '
      + trial.residual['deadline'] + ' ms. A single-hop session only tests the adjacent peer.'];
    if (trial.outcome === 'rejected') return { heading: 'A very distant sneeze', lines: report };
    if (trial.outcome !== 'accepted') return null;
    return { complete: true, heading: 'Both hands back on the dial', lines: [...report,
      '“Achoo!” The feather pops loose. Biff hands you the clock. “For the bridge beyond that peer, try an echo to the far side along the primary road.”',
      'The two clocks can disagree. Neither alarm changes a route on this bench.',
    ] };
  }
  function reset(claim: { downAt: number } | { downAtSeconds: string }): QuestPage | null {
    const trial = runStaticTrial('biff', late, { type: 'predict', readAt: [389,390], claim });
    if (trial.outcome === 'authoring-error') return null;
    const report = [samples(trial), 'The last valid receipt was at ' + trial.residual['lastValid']
      + ' ms. Add 3 × 100 ms from there. The fault at 95 ms never starts a new timer.'];
    if (trial.outcome === 'rejected') return { heading: 'A five-millisecond wobble', lines: report };
    if (trial.outcome !== 'accepted') return null;
    return { heading: 'Try the alarm on a broken bridge', lines: [...report,
      'Fresh recording · Only the far span fails. Gary still receives controls at ' + biffStart('far').validControls.join(', ')
        + ' ms. His detection interval is 300 ms. What does the local dial say at 300 ms?',
    ], actions: { 'Session down': () => scope('down'), 'Session up': () => scope('up') } };
  }
  function gear(multiplier: number): QuestPage | null {
    const interval = Math.max(local.localRequiredMinRx, local.peerDesiredMinTx);
    const trial = runStaticTrial('biff', local, {
      type: 'predict', readAt: [299,300], claim: { downAt: multiplier * interval },
    });
    const reading = [samples(trial),
      'Gary uses the peer’s 3 × 100 ms. The 4 he advertises belongs in the peer’s calculation.'];
    if (trial.outcome === 'rejected') return { heading: 'The gear fits the other face', lines: reading };
    if (trial.outcome !== 'accepted') return null;
    return { heading: 'A second tap on the glass', lines: [...reading,
      'For comparison, if the reverse interval is also 100 ms, the peer waits 4 × 100 = 400 ms after its own last receipt. This recording shows Gary’s side only.',
      'New recording · Gary now needs 80 ms and the peer requests 100 ms. Same multipliers. Gary receives controls at 0 and 90 ms. The peer goes silent at 95 ms.',
      'Each receipt restarts the clock. Set Gary’s alarm for the instant he declares Down.',
    ], actions: {
      'Set 390 ms': () => reset({ downAt: 390 }),
      'Set 395 ms': () => reset({ downAt: 395 }),
      'Set 0.390 seconds': () => reset({ downAtSeconds: '0.390' }),
    } };
  }
  return { heading: 'Choose Gary’s gear', lines: [
    'Bidirectional Forwarding Detection (BFD) · Single hop, asynchronous mode. Gary listens for control packets from his neighbour 203.0.113.2. His last receipt is at 0 ms. Silence begins at 1 ms.',
    'Use the larger of Gary’s required receive interval (100 ms) and the peer’s desired send interval (80 ms). Multiply by the value advertised by the sender.',
    'Gary advertises 4. The peer advertises 3. Which gear goes on Gary’s alarm?',
  ], actions: { 'Four teeth · 400 ms': () => gear(4), 'Three teeth · 300 ms': () => gear(3) } };
}
