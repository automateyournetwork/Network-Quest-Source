// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { greEnvelope, greLimits, messengerProbeStart, mountainPath, runTunnelTrial } from '../../domain/network/tunnel.ts';
import type { PracticePage } from './practice.ts';

// Separate NW17 trials. No live X6 instruments, repairs or campaign readings.
export function mindTheRoof(initial: unknown = messengerProbeStart('permit', greLimits.mtu)): PracticePage | null {
  const { mtu, added } = greLimits, { pathIpMtu } = mountainPath;
  const fit = runTunnelTrial('messenger', initial, { type:'predict', large:'delivered' });
  const [small, full] = fit.events;
  const over = greEnvelope(mtu + 1);
  if (fit.outcome !== 'accepted' || small?.type !== 'gre.carried' || full?.type !== 'gre.carried' ||
    full['innerBytes'] !== mtu || full['outerBytes'] !== pathIpMtu || !over || over.fits) return null;

  const excess = runTunnelTrial('messenger', messengerProbeStart('permit', over.innerBytes),
    { type:'predict', large:`3/4 mtu ${mtu}` });
  const [,drop,notice,receipt] = excess.events;
  const hidden = runTunnelTrial('messenger', messengerProbeStart('filter', pathIpMtu), { type:'predict', large:'silent' });
  const [,blocked,,filter] = hidden.events;
  if (excess.outcome !== 'accepted' || drop?.type !== 'packet.dropped' || notice?.type !== 'icmp.generated' ||
    receipt?.type !== 'icmp.received' || hidden.outcome !== 'accepted' || blocked?.type !== 'packet.dropped' ||
    filter?.type !== 'icmp.filtered' || hidden.residual.learnedIpMtu !== null) return null;

  const last = full['innerBytes'] + ' + ' + added + ' = ' + full['outerBytes'] + ' bytes. The whole packet fits.';
  const tooTall = over.innerBytes + ' + ' + added + ' would need ' + over.outerBytes + ' IP bytes. With DF set, ' +
    drop['at'] + ' drops the packet before it enters the tunnel.';
  const message = 'ICMP type ' + notice['icmpType'] + ', code ' + notice['code'] +
    ' means Fragmentation Needed. The sender learns the inner limit of ' + receipt['nextHopMtu'] + ' bytes.';
  const silence = (heading: string): PracticePage => ({
    heading,
    strip:[blocked['innerBytes'] + ' bytes · dropped at ' + blocked['at'], 'ICMP stopped at ' + filter['at']],
    lines:['The small probe still arrives. The large one fails again. This time the filter catches the error on its way back.',
      'The sender learns no new limit. Only our view of the return filter explains the silence.'],
  });
  return {
    heading:'The last feather',
    strip:['Path IP limit · ' + pathIpMtu + ' bytes', 'Outer IPv4 · 20 bytes', 'GRE · 4 bytes'],
    lines:['A ' + small['innerBytes'] + '-byte packet needs ' + small['outerBytes'] + ' bytes in the tunnel and passes. The headers stay the same for both letters.',
      'Don’t Fragment (DF) is set. Which is the largest whole inner IPv4 packet that fits?'],
    actions:{
      '1477 bytes': { heading:'Too tall', lines:[tooTall,last] },
      '1476 bytes': {
        heading:'An exact fit',
        lines:[last, 'Gregory adds his feather. Try ' + over.innerBytes + ' bytes with DF still set. ICMP error messages can come back. What does the sender see?'],
        actions:{
          'Delivered': { heading:'Stopped at west', lines:[tooTall,message] },
          'ICMP 3/4 · MTU 1476': {
            heading:'One byte too many',
            lines:[tooTall, message, 'Try a fresh pair of probes. The path is unchanged but a filter now blocks returning ICMP errors. What comes back for the ' +
              blocked['innerBytes'] + '-byte inner packet?'],
            actions:{
              'No reply':silence('The return filter'),
              'ICMP reaches the sender':silence('Look at the filter'),
            },
          },
        },
      },
    },
  };
}
