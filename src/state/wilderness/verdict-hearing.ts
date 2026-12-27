// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { IncidentPlan } from '../../domain/network/incident.ts';
import { freeze } from '../../domain/network/incident-routing.ts';
import { network, record, server, synthesis } from '../../domain/network/nat64-model.ts';
import { same } from '../../domain/network/trace-model.ts';
import { inspectTrace, type TraceConfiguration, type TraceStyle } from '../../domain/network/trace.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';
import type { WildernessRun } from './campaign-types.ts';
import { verdictDocket, type VerdictOption } from './verdict-docket.ts';

export interface VerdictControls {
  readonly style?: TraceStyle;
  readonly configuration?: TraceConfiguration;
  readonly observers?: 'full' | 'source';
  readonly ipv6?: boolean;
  readonly translation?: boolean;
}
export const reports = freeze({
  leak: { to: 'Atlas', condition: 'unsafe-forwarding', finding: 'unfiltered-leak',
    retest: 'filter-leak-and-recheck-both-ways', certify: false },
  gap: { to: 'Atlas', condition: 'unverified-return', finding: 'missing-return-summary',
    retest: 'restore-summary-and-recheck-both-ways', certify: false },
});
export type VerdictReport = typeof reports[keyof typeof reports];

// NW24 v1 supplies this independent W23 capture. Its inner trial clock
// and endpoints are distinct from the original O23 exercise. The desk
// replays it locally, never accepting a player-supplied capture as proof.
const translator = freeze({
  room: 'spec007:W23', observer: 'translator', attempt: 2, configuration: 3, transport: 'UDP',
  network: '2001:db8:23:64::/96', A: '198.51.100.7', nativeAAAA: null, lifetimeMs: 300000,
  binding: ['2001:db8:23::31', 41111, '192.0.2.160', 50111],
  events: [
    [0, 'DNS64', '2001:db8:23:64::c633:6407'],
    [1, 'request', '2001:db8:23::31', 41111, '2001:db8:23:64::c633:6407', 40001],
    [2, 'translated', '192.0.2.160', 50111, '198.51.100.7', 40001],
    [3, 'response', '198.51.100.7', 40001, '192.0.2.160', 50111],
    [4, 'returned', '2001:db8:23:64::c633:6407', 40001, '2001:db8:23::31', 41111],
  ],
});

export function translationWitness(capture: unknown) {
  const dns = synthesis().address, remote = [server, 40001] as const;
  const inside = ['2001:db8:23::31', 41111] as const, outside = ['192.0.2.160', 50111] as const;
  const peer = [dns, remote[1]];
  if (!same(capture, { ...translator, network, A: server, binding: [...inside, ...outside], events: [
    [0, 'DNS64', dns], [1, 'request', ...inside, ...peer], [2, 'translated', ...outside, ...remote],
    [3, 'response', ...remote, ...outside], [4, 'returned', ...peer, ...inside],
  ] })) return null;
  return { inside, outside, remote, reply: inside };
}

/** One Atlas experiment. Recompute the IGP, BGP selection, FIB, probes and
 * letter here. Accept no externally asserted delivery or observation IDs. */
export function rehearseHearing(run: WildernessRun, plan: IncidentPlan, controls: VerdictControls) {
  if (!record(controls) || Object.keys(controls).some(k => !['style','configuration','observers','ipv6','translation'].includes(k))
    || ('ipv6' in controls && typeof controls.ipv6 !== 'boolean')
    || ('translation' in controls && typeof controls.translation !== 'boolean')) return null;
  const { style = 'echo', configuration = 'clear', observers = 'full', ipv6: both = false } = controls;
  const ipv4 = inspectTrace({ incident: plan, family: 'ipv4', style, observers,
    configuration: configuration === 'limited' && both ? 'clear' : configuration });
  if (ipv4.outcome === 'authoring-error') return null;
  const incident = ipv4.incident;
  const docket = verdictDocket(run);
  if (docket.verdict || docket.accord && docket.accord !== incident.accord) return null;
  const ipv6 = both ? inspectTrace({ incident: plan, family: 'ipv6', style, observers,
    configuration: configuration === 'limited' ? 'limited' : 'clear' }) : null;
  if (ipv6?.outcome === 'authoring-error') return null;

  const { route, tracking, reverse, filtered, rehearsal, loss, backbone, leak, summary } = incident;
  const { proofs } = run.activeSegment;
  const readings: Record<string, WildernessFields> = {};
  const eligible: VerdictOption[] = [];
  let retest = '';
  let report: VerdictReport | null = null;
  if (ipv4.outcome === 'blocked') {
    if (ipv4.reason === 'discard-P') {
      readings['leak'] = { prefix: leak.prefix, origin: leak.origin, validation: leak.state, selected: route.via };
      report = reports.leak;
      retest = 'The leaked /25 diverts .7 to P. Reject it at G or prove a winning tracked detour. You can report the leak to Atlas.';
    } else retest = 'G still sends the letter over the broken link. Track the primary and retest with a floating route.';
  } else if (!ipv4.verifiedFamily) {
    const timeout = ipv4.events.find(e => e.type === 'letter.timeout');
    if (ipv4.forward && !ipv4.observations.replyAtSource && reverse.atL === null && timeout) {
      readings['return-gap'] = { outward: ipv4.forward, summaryAtL: reverse.atL, replyAtM: false, elapsedMs: timeout.ms - 460 };
      report = reports.gap;
      retest = 'H received the letter. No reply reached M. L lacks a return route. Restore the summary with its discard or report the gap to Atlas.';
    } else retest = 'Check the forwarding and return paths for the letter. A silent probe alone cannot identify the cause.';
  } else if (!ipv4.reply) {
    retest = 'M saw the reply. Repeat with the observers at L, R and G to record the reverse path.';
  } else if (!reverse.safe) {
    retest = 'Check the unused part of the return summary. Add the Null0 discard and retest.';
  } else {
    const via = backbone.after[1]!;
    if (route.source === 'static' && tracking?.withdrawn && tracking.floating && route.via === 'L') {
      readings['static'] = { primary: tracking.primary, timeoutMs: tracking.timeoutMs, backup: tracking.alternate,
        distance: route.ad, prefix: route.prefix, leak: filtered ? 'filtered' : 'unfiltered' };
      eligible.push('spec007:EW-E1');
    } else if (route.source === 'iBGP' && filtered && route.via === via) {
      readings['dynamic'] = { lost: loss.link, bfdMs: loss.detectMs, igp: rehearsal.ipv4.igp, via, method: backbone.method,
        installed: rehearsal.ipv4.events[4][3], bgp: route.prefix, leak: 'filtered' };
      eligible.push('spec007:EW-E2');
    } else retest = 'Check that the primary withdrew and that the backup has a higher distance. Retest the winning path.';
    readings['letter4'] = { source: incident.ipv4.source, destination: incident.ipv4.destination,
      forward: ipv4.forward, reply: ipv4.reply, summary: summary.prefix, remainder: reverse.unused };
    if (ipv6?.outcome === 'observed' && ipv6.verifiedFamily && ipv6.reply) {
      readings[readings['static'] ? 'static-letter6' : 'letter6'] = {
        source: incident.ipv6.source, destination: incident.ipv6.destination,
        forward: ipv6.forward, reply: ipv6.reply, igp: rehearsal.ipv6.igp, via, bfdMs: loss.detectMs,
      };
      const bound = controls.translation !== false && proofs['spec007:O23'] && readings['dynamic'] && translationWitness(translator);
      if (bound) {
        readings['bound'] = bound;
        if (docket.masterTicket) eligible.push('spec007:EW-E3');
      }
    }
    if (eligible.length && readings['dynamic'] && !eligible.includes('spec007:EW-E3')) {
      retest = !readings['letter6'] ? 'For The Master of Two Worlds, also test the IPv6 journey and return.'
        : !readings['bound'] ? 'Verify both directions of the W23 translation.'
          : 'For The Master of Two Worlds, finish X6 fieldwork at W17 and W23.';
    }
  }
  const complete = !!docket.accord && !docket.missing.length && !!proofs['spec007:X1'] && !!proofs['spec007:X2'];
  if (!complete) retest = 'Follow the docket to finish fieldwork and sign an Accord. ' + retest;
  return freeze({ incident, ipv4, ipv6, readings, report, eligible: complete ? eligible : [], complete, retest });
}
export type VerdictTrial = NonNullable<ReturnType<typeof rehearseHearing>>;
