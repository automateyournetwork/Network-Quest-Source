// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { islandStart, runFhrpTrial } from '../../../domain/network/fhrp.ts';
import type { WildernessFields } from '../../../services/wilderness-policy.ts';
import { freezeMigration } from '../../save-migrations.ts';
import type { Instrument, StationReading } from '../crossover.ts';

export type IslandRepair = Extract<Instrument,{ instrument:'island' }>['intervention'];
export type IslandObserver = 'island' | 'mask' | 'host' | 'router';
export type IslandEvent = StationReading['events'][number];

const sender = '10.30.0.31';
// The X3 rack assigns its own MACs and virtual observation times to the
// same A, B and two gateway interfaces as the NW03 island exercise.
const senderMac = '02:03:00:00:00:31';
const start = islandStart();

export function inspectMask() {
  const result = runFhrpTrial('island',start,{ type:'predict-arp',target:start.bIp,reply:false,reason:'across-vlans' });
  const local = result.events.find(e => e.type === 'host.on-link');
  const request = result.events.find(e => e.type === 'arp.request');
  if (result.outcome !== 'accepted' || !local || !request || local['host'] !== 'a' || local['target'] !== request['target']
    || !result.events.some(e => e.type === 'arp.timeout') || result.events.some(e => e.type === 'route.selected')) return null;
  return Object.freeze({ observer:'mask',type:'host.target',ms:local.atMs,src:sender,dst:local['target'],
    onLink:true,arp:request['target'] });
}

function trial(events:IslandEvent[], reason:string | null, fields:WildernessFields | null = null) {
  const observers:IslandObserver[] = ['mask','island','host'];
  if (events.some(e => e['observer'] === 'router')) observers.push('router');
  return freezeMigration({ events:events.sort((a,b) => a.ms - b.ms), observers,reason,fields });
}

// Check the real switch recording against the W03 hosts and router. An
// unanswered on-link request never presents an IP packet for route lookup.
export function islandTrial(sample:StationReading, intervention:IslandRepair) {
  const { events:link, revision } = sample;
  const first = inspectMask(), [ask,timeout] = link;
  if (!first || ask?.type !== 'arp.request' || ask['vid'] !== start.portVlan.a || ask['target'] !== first.arp
    || timeout?.type !== 'arp.timeout' || timeout['target'] !== first.arp || timeout['reason'] !== 'different-broadcast-domain') return null;
  const events:IslandEvent[] = [];
  const change = (ms:number,field:string,value:unknown) => events.push({ type:'configuration.changed',
    ms,field,value,revision,staleThrough:revision-1 });
  if (intervention === 'route') change(ask.ms,'extraRouterRoute',{ prefix:start.bIp + '/32',via:'Vlan' + start.portVlan.b });
  events.push({ ...first,ms:ask.ms },...link);
  if (intervention === 'none' || intervention === 'route') {
    if (sample.reason !== 'different-broadcast-domain' || link.length !== 2) return null;
    return trial(events,intervention === 'route' ? 'mask-keeps-arp-local' : 'vlan-31-excluded');
  }

  const settings = intervention === 'move' ? { setAccessVlan:{ b:start.portVlan.a } }
    : { setB:{ ip:'10.31.0.32',prefix:24,gateway:intervention === 'subnet' ? '10.31.0.1' : null } };
  const test = runFhrpTrial('island',start,{ type:'repair-and-probe',expectReply:true,...settings });
  if (test.outcome === 'authoring-error') return null;
  const [edit,source] = test.events;
  const routes = test.events.filter(e => e.type === 'route.selected');
  const [outward,back] = routes;
  const echo = test.events.find(e => e.type === 'ip.receive' && e['receiver'] === 'b' && e['kind'] === 'request');
  const reply = test.events.find(e => e.type === 'ip.receive' && e['receiver'] === 'a' && e['kind'] === 'reply');
  const decision = test.events.find(e => e['host'] === 'b' && e.type.startsWith('host.'));
  const [, , localArp,localReply,remoteArp,remoteReply,cachedGateway,cachedHost] = link;
  const target = source?.['target'], next = source?.['nextHop'] ?? target;
  if (!edit || !source || !echo || !decision || typeof target !== 'string' || echo['dst'] !== target || echo['src'] !== sender
    || typeof echo['ttl'] !== 'number' || typeof echo['vlan'] !== 'number' || decision['target'] !== sender
    || localArp?.type !== 'arp.request' || localReply?.type !== 'arp.reply' || localArp['target'] !== next
    || localReply['fromIp'] !== next || localReply['to'] !== sender || localReply['vid'] !== ask['vid']) return null;
  const direct = source.type === 'host.on-link';
  if (edit.type === 'access.changed') change(timeout.ms+1,'p2.vid',edit['vlan']);
  else if (edit.type === 'address.changed') change(timeout.ms+1,'B.config',{
    address:edit['ip'],prefix:edit['prefix'],gateway:edit['gateway'] });
  else return null;
  events.push({ observer:'mask',type:'host.target',ms:localArp.ms-1,src:sender,dst:target,onLink:direct,arp:next });
  const toPeer = direct ? localReply : remoteReply;
  if (!toPeer || toPeer['fromIp'] !== target || toPeer['vid'] !== echo['vlan']) return null;
  const received = toPeer.ms+1;
  events.push({ observer:'host',type:'echo.received',ms:received,src:sender,dst:target,ttl:echo['ttl'],frameTo:toPeer['mac'] });
  const returning = { observer:'mask',type:'host.target',ms:received+1,src:target,dst:sender,onLink:direct };
  if (direct) {
    if (outward || decision.type !== 'host.on-link' || sample.reason !== 'peer-resolved') return null;
    events.push({ ...returning,cacheHit:senderMac });
  } else {
    if (!outward || source.type !== 'host.off-link' || outward['nextHop'] !== target || outward['vlan'] !== echo['vlan']
      || outward['ttl'] !== echo['ttl'] || remoteArp?.type !== 'arp.request' || remoteArp['target'] !== target
      || remoteReply?.type !== 'arp.reply' || remoteReply['to'] !== remoteArp['sender']) return null;
    events.push({ observer:'router',type:'forward.lookup',ms:localReply.ms+1,inVid:localReply['vid'],dst:target,
      outVid:outward['vlan'],match:outward['network'],ttl:outward['ttl'] },
    { ...returning,gateway:decision['nextHop'] ?? null });
    if (decision.type === 'host.unreachable') {
      if (reply || back || cachedGateway || sample.reason !== 'no-return-route') return null;
      events.push({ observer:'host',type:'reply.dropped',ms:received+2,reason:'no-default-gateway',at:target });
      return trial(events,'return-gateway-absent');
    }
    if (!back || decision.type !== 'host.off-link' || sample.reason !== 'gateways-resolved'
      || cachedGateway?.type !== 'gateway.cached' || cachedGateway['ip'] !== decision['nextHop']
      || cachedHost?.type !== 'host.cached' || cachedHost['ip'] !== sender || cachedHost['mac'] !== senderMac
      || back['nextHop'] !== sender || back['vlan'] !== localReply['vid'] || back['ttl'] !== reply?.['ttl']) return null;
    events.push({ observer:'router',type:'reverse.lookup',ms:cachedGateway.ms+1,inVid:echo['vlan'],dst:sender,
      outVid:back['vlan'],match:back['network'],ttl:back['ttl'] });
  }
  if (test.outcome !== 'accepted' || !reply || reply['src'] !== target || reply['dst'] !== sender
    || typeof reply['ttl'] !== 'number' || reply['vlan'] !== localReply['vid']) return null;
  events.push({ observer:'host',type:'reply.received',ms:cachedHost ? cachedHost.ms+1 : received+2,
    src:target,dst:sender,ttl:reply['ttl'],frameTo:senderMac });
  const fields:WildernessFields = { vlan:echo['vlan'], arp:'resolved', ttl:echo['ttl'] };
  if (!direct) {
    if (typeof next !== 'string' || typeof decision['nextHop'] !== 'string') return null;
    fields['peer'] = target;
    fields['gateways'] = [next,decision['nextHop']];
    fields['replyTtl'] = reply['ttl'];
  }
  return trial(events,null,fields);
}
