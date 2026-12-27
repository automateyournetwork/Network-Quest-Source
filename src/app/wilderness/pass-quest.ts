// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { eigrpProfiles, queryStart, runEigrpTrial, type EigrpAction } from '../../domain/network/eigrp.ts';
import type { QuestPage } from './quest.ts';

type Prediction = Extract<EigrpAction, { type: 'step-query' }>['prediction'];
function trace(stop: number, state: Prediction['state'], via: string | null = null, reply: number | null = null) {
  return runEigrpTrial('pass', queryStart(stop, reply), { type: 'step-query', remove: 'Y', thenLose: 'X',
    prediction: { state, via } });
}

// NW11 · Each clock stop belongs to a separate, untimed query exercise.
export function frozenBough(): QuestPage | null {
  const sample = trace(180, 'active');
  const blocked = sample.events.find(e => e.type === 'candidate.blocked');
  const sent = sample.events.find(e => e.type === 'query.sent');
  const receipt = sample.events.find(e => e.type === 'query.acknowledged');
  const probe = sample.events.find(e => e.type === 'sia-query.sent');
  const second = sample.events.find(e => e.type === 'sia-query.acknowledged');
  if (sample.outcome !== 'accepted' || !blocked || !sent?.t || !receipt?.t || !probe?.t || !second?.t) return null;
  const duration = eigrpProfiles.pass.query.activeLimitSeconds;
  const clock = 'This virtual clock allows ' + duration + ' s after X falls. The limit is at ' + (sent.t + duration)
    + ' s. There is no extension or neighbour reset in this exercise.';
  const receipts = receipt.t + ' s · Z acknowledges the query. At ' + probe.t + ' s R11 asks for progress. At '
    + second.t + ' s Z acknowledges that too. Neither receipt answers the route question.';

  function thaw(): QuestPage | null {
    const reply = trace(150, 'passive-after-reply', eigrpProfiles.pass.interfaces.Z.peer, 35);
    const report = reply.events.find(e => e.type === 'reply.received');
    const route = reply.events.find(e => e.type === 'route.passive');
    if (reply.outcome !== 'accepted' || !report || !route || !route.queriesComplete) return null;
    return { complete: true, heading: 'The reply thaws out', lines: [
      'Different run · At ' + report.t + ' s ' + report.from + ' replies with distance ' + report.rd
        + '. All replies are in before the limit. R11 returns N to passive via ' + route.via + '.',
      'The report plus a 10-point link gives a new feasible distance of ' + route.fd + '. The two receipts alone could never do that.',
      'SIA unfolds a third slip. “Ah. I was using it as a bookmark.”',
    ] };
  }
  function diagnose(state: 'sia' | 'passive-after-ack'): QuestPage | null {
    const trial = trace(182, state, state === 'sia' ? null : 'Z');
    const limit = trial.events.find(e => e.type === 'active.limit');
    const stuck = trial.events.find(e => e.type === 'route.sia');
    if (!limit || !stuck || trial.residual['route'] !== 'active') return null;
    const reading = 'At ' + limit.t + ' s there is still no route reply or progress report. At ' + stuck.t
      + ' s ' + stuck.name + ' is stuck in active at ' + stuck.at + ', awaiting ' + stuck.awaiting + '.';
    if (trial.outcome === 'rejected' && trial.events.some(e => e.type === 'prediction.checked' &&
      e.errors.includes('ack-does-not-resolve-query'))) return {
      heading: 'Two receipts, no route', lines: [receipts, reading] };
    if (trial.outcome !== 'accepted') return null;
    return { heading: 'Ice on the waiting end', lines: [
      reading, 'This tells us where the wait is. We cannot see inside Z. Rewind and let a route reply through at 150 s.',
    ], actions: { 'Replay with a route reply': thaw } };
  }
  return { heading: 'Stop the clock at 180 s', lines: [
    'EIGRP · Remove backup Y. At ' + sent.t + ' s X falls. Z’s report of ' + blocked.rd
      + ' is above the old feasible distance of ' + blocked.fd + ' illustrative points. R11 has no ready detour for N, so it queries Z.',
    receipts, clock, 'At 180 s, with no other message, how should R11 mark N?',
  ], actions: {
    'Stuck already': () => ({ heading: 'One second short', lines: [clock, 'At 180 s the route is active and the wait is still within the limit.'] }),
    'Active · Still waiting': () => ({ heading: 'Turn to 182 s', lines: [
      'At 180 s the route is active. Move two seconds ahead. There is still no route reply or progress report from Z.',
      'Has either receipt given R11 a usable route?',
    ], actions: {
      'Use Z on receipt': () => diagnose('passive-after-ack'),
      'Stuck at R11': () => diagnose('sia'),
    } }),
  } };
}
