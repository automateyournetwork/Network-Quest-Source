// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { runTraceTrial, traceStart, type TraceRow } from '../../domain/network/trace.ts';
import type { PracticePage } from './practice.ts';

function display(rows: readonly TraceRow[], field: 'TTL' | 'Hop Limit') {
  return rows.map(row => field + ' ' + row.limit + ' · ' + row.response + ('waitMs' in row ?
    ' · waited ' + row.waitMs + ' ms' : ' · type ' + row.typeCode.join(' code ')));
}

// M has a source card only in the first two trials. Reveal L’s rule
// record only in the independent third trial, where it was observed.
export function oneMissingSound(first: unknown = traceStart('ipv4','udp','filtered')): PracticePage | null {
  const second = traceStart('ipv6','echo','limited'), third = traceStart('ipv4','udp','drop');
  function listen(initial: unknown, ending: 'echo-reply' | 'port-unreachable' | 'none',
    hopTwo: 'insufficient-evidence' | 'down' | 'confirmed-probe-drop') {
    return runTraceTrial(initial, { type:'predict-trace', answer:{ destinationAnswered:ending !== 'none', hopTwo, ending } });
  }
  const udp = listen(first,'port-unreachable','insufficient-evidence'), down = listen(first,'port-unreachable','down');
  const echo = listen(second,'echo-reply','insufficient-evidence'), blame = listen(second,'echo-reply','confirmed-probe-drop');
  const drop = listen(third,'none','confirmed-probe-drop');
  if (udp.outcome !== 'accepted' || echo.outcome !== 'accepted' || drop.outcome !== 'accepted' ||
    down.outcome !== 'rejected' || blame.outcome !== 'rejected' ||
    !('sourceTrace' in udp.residual && 'sourceTrace' in echo.residual && 'sourceTrace' in drop.residual)) return null;
  const record = drop.events.find(e => e.type === 'rule.record');
  if (record?.type !== 'rule.record' || record.denies !== 2) return null;
  const silence = 'A star means the sender saw no matching reply before its wait ended. A filtered reply or a limit on sending errors can also leave a star.';
  const arrived = 'The third probe drew Port Unreachable (ICMP type 3, code 3) from ' + udp.residual.sourceTrace[2]!.response +
    '. The destination answered. This probe found a closed UDP port.';
  const echoed = 'An Echo Reply (ICMPv6 type 129) came back from ' + echo.residual.sourceTrace[2]!.response +
    '. The second probe still has no matching reply.';
  return {
    heading:'The second bell',
    strip:display(udp.residual.sourceTrace,'TTL'),
    lines:['M sends three IPv4 UDP probes, raising the time to live (TTL) from 1 to 3. Each probe has its own reply or a star for a timeout.',
      'Read M’s traceroute to 198.51.100.7. What does the star prove about hop two?'],
    actions:{
      'Hop two is down':{ heading:'A star is a timeout', lines:[silence, arrived] },
      'Insufficient evidence':{
        heading:'A separate IPv6 Echo trace',
        strip:display(echo.residual.sourceTrace,'Hop Limit'),
        lines:['In the first trace, the star gave too little evidence to call a router down. ' + arrived,
          'This time M raises the Hop Limit on each probe to 2001:db8:24::7. Can M identify a filter from the star alone?'],
        actions:{
          'A rule denied the probe':{ heading:'No denial on file', lines:[echoed, silence] },
          'Insufficient evidence':{
            heading:'A third recording · IPv4 UDP',
            strip:display(drop.residual.sourceTrace,'TTL'),
            lines:['In the IPv6 trace, the star alone told us too little. ' + echoed,
              'Here is a fresh IPv4 UDP trace. Two stars this time. Router L has a filter log for these probes. Look for direct evidence of a drop.'],
            actions:{
              'Read the filter log':{
                heading:'Two confirmed drops',
                strip:[record.observer + ' · ' + record.rule, record.denies + ' denials · probes ' + record.probes.join(' and ')],
                lines:['Router L recorded both probes hitting its deny rule. No destination answer reached M in this trace.',
                  'The matching log confirms the drops. The stars alone could not tell us why the bells stayed quiet.'],
              },
            },
          },
        },
      },
    },
  };
}
