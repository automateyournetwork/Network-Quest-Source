// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { freezeMigration } from '../../save-migrations.ts';
import type { StationReading } from '../crossover.ts';

// T026 X8 v1. The passive access circuit, observed carrier at the handoff
// and the two directions of PPP control are separate pieces of evidence.
const circuits = {
  intact:        { lengthM:95,  carrier:true },
  inclusive:     { lengthM:100, carrier:true },
  open:          { lengthM:95,  carrier:false },
  overlength:    { lengthM:105, carrier:false },
  'no-carrier':  { lengthM:95,  carrier:false },
  'lcp-failed':  { lengthM:95,  carrier:true },
  'ipcp-incomplete': { lengthM:95, carrier:true },
};
export type WanCircuit = keyof typeof circuits;
export type WanEvent = StationReading['events'][number];

export function copperInput(circuit:WanCircuit) {
  if (typeof circuit !== 'string' || !Object.hasOwn(circuits,circuit)) return null;
  return { instrument:'wire' as const, lengthM:circuits[circuit].lengthM, openConductors:circuit === 'open' ? ['6'] : [] };
}

// Only a private current sample can reach this calculation. The game
// releases each group when the player actually reads that instrument.
export function wanTrial(wire:StationReading, circuit:WanCircuit) {
  const sample = wire.events[0];
  if (wire.instrument !== 'wire' || wire.layer !== 1 || sample?.type !== 'wiremap.observed'
    || sample['meters'] !== circuits[circuit].lengthM || sample['result'] !== wire.reason) return null;
  const events:WanEvent[] = [sample];
  let ms = sample.ms;
  const emit = (observer:string,type:string,fields:Record<string,unknown>) => events.push({ observer,type,...fields,ms:++ms });
  const { carrier } = circuits[circuit];
  emit('link','carrier.observed',{ up:carrier });
  let reason:string | null = null;
  if (wire.reason !== 'pass' || !carrier) {
    emit('lcp','link.unavailable',{ reason:wire.reason === 'pass' ? 'no-carrier' : wire.reason });
    reason = wire.reason === 'open-6' ? 'conductor-open' : wire.reason === 'overlength' ? 'channel-length' : 'no-carrier-after-wiremap';
  } else {
    emit('lcp','lcp.request',{ sender:'client',id:1,options:[] });
    emit('lcp','lcp.request',{ sender:'peer',id:8,options:[] });
    if (circuit === 'lcp-failed') {
      // End of the supplied observation window, not a general PPP timer.
      const endMs = 3000;
      events.push({ observer:'lcp',type:'lcp.failed',reason:'no-acks-in-supplied-window',endMs,ms:endMs });
      ms = endMs;
      reason = 'lcp-must-open-first';
    } else {
      emit('lcp','lcp.ack',{ sender:'client',id:8 });
      emit('lcp','lcp.ack',{ sender:'peer',id:1 });
      emit('lcp','lcp.opened',{ authentication:false });
    }
  }

  let ipcp:string | null = null;
  if (reason) {
    emit('ncp','ncps.closed',{ ipcp:'Closed',ipv6cp:'Closed',reason:'lcp-not-open' });
  } else {
    const offer = '203.0.113.30', peer = '203.0.113.29';
    emit('ncp','ipcp.request',{ sender:'client',id:2,address:'0.0.0.0' });
    emit('ncp','ipcp.nak',{ sender:'peer',id:2,suggested:offer });
    emit('ncp','ipcp.request',{ sender:'client',id:3,address:offer });
    emit('ncp','ipcp.request',{ sender:'peer',id:9,address:peer });
    emit('ncp','ipcp.ack',{ sender:'client',id:9,address:peer });
    if (circuit === 'ipcp-incomplete') {
      emit('ncp','ipcp.incomplete',{ reason:'missing-peer-ack',assigned:null });
      reason = 'suggestion-is-not-assignment';
    } else {
      emit('ncp','ipcp.ack',{ sender:'peer',id:3,address:offer });
      ipcp = offer;
      emit('ncp','ipcp.opened',{ client:ipcp });
    }
    // An independent signpost. Even an incomplete IPCP exchange can show it.
    emit('sign','ipv6cp.negotiated',{ clientId:'0200000000000030',peerId:'0200000000000029',prefixAssigned:false,credit:0 });
  }

  // Compare a *separate*, established PPPoE session without compression,
  // fragmentation or extended MTU. It is available even on a failed trial.
  const session = 8, ethernetPayload = 1500, overhead = 6 + 2;
  const pppoeMtu = ethernetPayload - overhead;
  emit('pppoe','size.fits',{ session,ip:pppoeMtu,ethernetPayload });
  emit('pppoe','size.rejected',{ session,ip:pppoeMtu+1,requiredEthernetPayload:pppoeMtu+1+overhead,reason:'exceeds-payload' });
  const fields = ipcp ? { lcp:'opened',ipcp,pppoeMtu } : null;
  return freezeMigration({ events,reason,fields });
}
