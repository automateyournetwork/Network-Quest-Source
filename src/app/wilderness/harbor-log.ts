// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import type { IncidentPlan, StaticDetour } from '../../domain/network/incident.ts';
import type { TraceConfiguration, TraceStyle } from '../../domain/network/trace.ts';
import type { VerdictTrial } from '../../state/wilderness/verdict.ts';

export interface HarborPlan {
  accord: IncidentPlan['accord'];
  policy: IncidentPlan['policy'];
  summary: IncidentPlan['summary'];
  route: StaticDetour | 'dynamic';
  families: 'ipv4' | 'both' | 'native';
  style: TraceStyle;
  observers: 'full' | 'source';
  configuration: TraceConfiguration;
}

export function harborSettings({accord, policy, summary, route, families, style, observers, configuration}: HarborPlan) {
  const plan:IncidentPlan = {accord,policy,summary,...route !== 'dynamic' && {static:route}};
  const ipv6 = families !== 'ipv4';
  // T025 has three extra profiles. Only expose a profile while its probe
  // and family are selected. The other family uses the clear reference.
  const valid = configuration === 'limited' ? style === 'echo' && ipv6 : style === 'udp';
  const controls = {style, observers, ipv6, translation: families === 'both',
    configuration:valid ? configuration : 'clear' as const};
  return {plan,controls};
}

// Read the source card, explicit deny record, TTL table and witnessed
// datagram exchange separately. Never project the incident's candidate
// return path, packet names or internal forwarding log as observations.
export function harborCapture(trace: VerdictTrial['ipv4']) {
  if (trace.outcome === 'blocked') return {
    rows:[], candles:[], neighbor:null,
    forward:trace.reason==='discard-P' ? 'G sends the letter to P. It stops there.' : 'The broken G–X link stops the letter.',
    reply:'No reply verified.', diagnosis:'No traceroute capture on this path. Change the route and retry.',
  };
  const {sourceTrace, finding, observations, lastNeighbor, events} = trace;
  const rows = sourceTrace.map(row => {
    if ('waitMs' in row) return [String(row.limit),row.response,'No match in '+row.waitMs+' ms'];
    const name = row.limit < 3 ? 'Time Exceeded' : trace.style === 'echo' ? 'Echo Reply' : 'Port Unreachable';
    return [String(row.limit),row.response,name+' '+row.typeCode.join('/')+' · '+row.rttMs+' ms'];
  });
  const candles = trace.candles.map(c=>c.ms+' ms · '+c.observer+' · probe '+c.limit+' · '+c.field+' '+c.before+' → '+c.after+
    (c.after===0?' · expires':' · forwarded'));
  const policy = events.find(e=>e.type==='rule.record');
  const diagnosis = [
    policy ? policy.observer+' recorded '+policy.denies+' denials at '+policy.rule+'. Its ingress list denied probes '+policy.probes.join(' and ')+'.'
      : finding.hopTwo==='insufficient-evidence' ? 'A star at hop 2 gives insufficient evidence. Filtering or rate limits can hide a live hop.'
      : 'Hop 2 answered with Time Exceeded.',
    finding.ending==='none' ? 'M received no matched answer from H.'
      : finding.ending==='echo-reply' ? 'H answered Echo. A successful ping alone says nothing about an application listening.'
      : 'H answered Port Unreachable. Layer 3 carried a Layer 4 finding about the closed UDP probe port. The Quartermaster keeps the question for later. No credit.',
  ].join(' ');
  return {rows, candles, diagnosis,
    neighbor:lastNeighbor ? lastNeighbor.method+' · '+lastNeighbor.ip+' → '+lastNeighbor.mac : null,
    forward:trace.forward ? 'M → G → L → H · H received NQ on UDP 40001.' : 'No NQ arrival seen at H.',
    reply:!observations.replyAtSource ? 'M timed out after 12 ms. Return unverified.'
      : trace.reply ? trace.reply.join(' → ')+' · M received OK. The witnesses show a different way home.'
      : 'M received OK. The round trip worked. Return routers unknown without the L, R and G witnesses.',
  };
}
