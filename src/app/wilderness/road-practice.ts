// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { biffStart, runStaticTrial, type StaticResult } from '../../domain/network/static.ts';
import type { PracticePage } from './practice.ts';

const sample = (trial: StaticResult) => trial.events.filter(e => e.type === 'bfd.sample')
  .map(e => e.at + ' ms · ' + e['session']).join(', ');

export function escapement(): PracticePage | null {
  const start = biffStart('adjacent');
  const near = runStaticTrial('biff', start, { type: 'predict', readAt: [299, 300], claim: { downAt: 300 } });
  const far = runStaticTrial('biff', biffStart('far'), { type: 'predict', readAt: [299, 300],
    claim: { session: 'up', scope: 'adjacent' } });
  const delayed = runStaticTrial('biff', { ...start, localRequiredMinRx: 80, peerDesiredMinTx: 100,
    validControls: [0, 90], faultAt: 95 }, { type: 'predict', readAt: [389, 390], claim: { downAtSeconds: '0.390' } });
  if (near.outcome !== 'accepted' || far.outcome !== 'accepted' || delayed.outcome !== 'accepted') return null;
  const controls = far.events.filter(e => e.type === 'bfd.received');
  const silent = 'Silent peer · ' + sample(near);
  const span = 'Broken bridge · ' + sample(far);
  const why = 'Gary counts from the last valid control at 0 ms. The peer’s multiplier of 3 times the larger interval of 100 ms gives 300 ms. The cut at 1 ms never resets that clock.';
  const reveal = (heading: string): PracticePage => ({
    heading, strip: [silent, span],
    lines: ['Gary received another control at ' + far.residual['lastValid'] + ' ms. That moves the deadline to '
      + far.residual['deadline'] + ' ms unless another control arrives.',
      'Single-hop BFD checks the adjacent peer. The bridge beyond it can fail while this session stays up. No route changes at this bench.'],
  });
  const reset = (heading: string): PracticePage => ({
    heading, strip: [silent, 'Later heartbeat · ' + sample(delayed)],
    lines: ['The larger interval is still 100 ms. Each valid control resets Gary’s wait. The last arrived at '
      + delayed.residual['lastValid'] + ' ms. Add 3 × 100 ms to get 390 ms. Starting from the cut would add five extra milliseconds.'],
  });
  return {
    heading: 'One silent neighbour',
    strip: ['Gary · minimum receive interval ' + start.localRequiredMinRx + ' ms',
      'Peer · desired send interval ' + start.peerDesiredMinTx + ' ms · multiplier ' + start.peerDetectMult],
    lines: [
      'A single-hop BFD session watches the neighbour at 203.0.113.2. Gary waits three times the larger interval after each valid control.',
      'Last control at 0 ms. The peer falls silent at 1 ms. When does Gary declare the session down?',
    ],
    actions: {
      'Down at 301 ms': { heading: 'Check the starting tick', strip: [silent], lines: [why] },
      'Down at 300 ms': {
        heading: 'Now break the far bridge',
        strip: [silent],
        lines: [why, 'Wind back. This time only the distant bridge breaks at 1 ms. Gary receives controls at '
          + controls.map(e => e.at).join(', ') + ' ms. What does he see at 300 ms?'],
        actions: { 'Still up': reveal('The neighbour still answers'), 'Down at 300 ms': reveal('Check the latest heartbeat') },
      },
      'Catch a later heartbeat': {
        heading: 'A second tick',
        strip: ['Gary · minimum receive interval 80 ms', 'Peer · desired send interval 100 ms · multiplier 3'],
        lines: ['Swap the intervals. Gary still waits three times the larger one. This time he hears the peer at 0 and 90 ms. Silence starts at 95 ms. When does the session go down?'],
        actions: { 'Down at 390 ms': reset('A fresh deadline'), 'Down at 395 ms': reset('Check the reset') },
      },
    },
  };
}
