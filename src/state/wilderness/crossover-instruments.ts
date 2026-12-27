// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { bridgeLoan, type Repair } from '../../app/wilderness/bridge-ticket.ts';
import { evaluateCopper } from '../../domain/copper.ts';
import { parseMacAddress } from '../../domain/mac-address.ts';
import { gateStart, islandStart, runFhrpTrial } from '../../domain/network/fhrp.ts';
import type { ActionId, WorldVersion } from '../../domain/types.ts';
import type { WildernessFields } from '../../services/wilderness-policy.ts';

export type Instrument =
  | { instrument: 'span' | 'meter' | 'trunk'; order: readonly Repair[]; control?: 'carrier' | 'reserve' }
  | { instrument: 'switch'; fdbLifetimeMs: 10000 | 300000; replyFcsValid: boolean }
  | { instrument: 'island'; intervention: 'none' | 'move' | 'route' | 'subnet' | 'no-return' }
  | { instrument: 'snoop'; intervention: 'none' | 'renew' | 'querier' | 'static' | 'wrong-group' | 'wrong-static' | 'wrong-rpf' }
  | { instrument: 'wire'; lengthM: number; openConductors: readonly string[] };

type Event = Readonly<{ type: string; ms: number; [key: string]: unknown }>;
interface Sample {
  readonly events: readonly Event[];
  readonly reason: string;
  /** Only the mandatory instruments can contribute a single observation
   * to the paired writer. None of these instruments can decide a ticket. */
  readonly fields?: Readonly<WildernessFields>;
}
const keys = (input: Instrument, ...names: string[]) => Object.keys(input).length === names.length + 1
  && Object.hasOwn(input, 'instrument') && names.every(k => Object.hasOwn(input, k));

// Rebuild the transfer at the player's repair order. A switch can report
// its settings with no carrier, but cannot have received any frames then.
function spanSample(input: Extract<Instrument,{order:unknown}>, revision: number): Sample | null {
  const { order, control, instrument } = input;
  if (!Array.isArray(order) || order.length !== revision || order.length > 3 ||
    !Array.from(order).every(r => ['fiber','trunk','helper'].includes(r)) ||
    !(keys(input,'order') || (keys(input,'order','control') && (control === 'carrier' || control === 'reserve')))) return null;
  const trial = bridgeLoan(order,control);
  if (!trial) return null;
  const last = trial.events.findIndex(e => e.type === 'sample.begin' && e['revision'] === revision);
  if (last < 0) return null;
  const events = trial.events.slice(last + 1).filter(e => e.observer === instrument
    || (instrument === 'trunk' && (e.observer === 'arp' || e.observer === 'fdb')));
  const first = events[0];
  if (!first) return null;
  if (instrument === 'span') {
    return first['carrier'] === true ? { events, reason:'carrier-up', fields:{ carrier:true } } : { events, reason:'no-carrier' };
  }
  if (instrument === 'meter') {
    const receiveDbm = first['dbm'], reserveDb = first['marginDb'];
    if (typeof receiveDbm !== 'number' || typeof reserveDb !== 'number') return null;
    return first['verdict'] === 'pass' ? { events, reason:'reserve-met', fields:{ receiveDbm, reserveDb } }
      : { events, reason:String(first['verdict']) };
  }
  const find = (type: string) => events.find(e => e.type === type);
  const failure = find('span.unavailable') ?? find('ingress.dropped');
  if (failure) return { events, reason:String(failure['reason']) };
  const vlan = find('trunk.sent')?.['tag'], active = find('stp.forwarding')?.['both'];
  const request = find('arp.request'), response = find('arp.resolved');
  const sourceMac = events.find(e=>e.type==='source.learned' && e['port']===request?.['port'])?.['mac'];
  const learned = (port: string, mac: unknown) => events.some(e => e.type === 'source.learned'
    && e['vlan'] === vlan && e['port'] === port && e['mac'] === mac);
  if (vlan !== 40 || !Array.isArray(active) || !active.includes(vlan) || find('control.reply')?.['vlan'] !== 10
    || !request || !response || request['target'] !== response['ip']
    || !sourceMac || !learned('et', sourceMac) || !learned('wt', response['mac'])) return null;
  return { events, reason:'gateway-resolved', fields:{ vlan, allowed:true, macLearned:true, gatewayARP:true } };
}

// X2 and the Gatehouse share only the takeover. Stop before their different
// recovery schedules. The host comparison remains a separate W03 action.
function brass(input: Extract<Instrument,{instrument:'switch'}>, visit: boolean): Sample | null {
  const { fdbLifetimeMs, replyFcsValid } = input;
  if (!keys(input,'fdbLifetimeMs','replyFcsValid') || ![10000,300000].includes(fdbLifetimeMs)
    || typeof replyFcsValid !== 'boolean' || (!replyFcsValid && fdbLifetimeMs === 10000)) return null;
  const start = gateStart({ station:visit ? 'spec002:C03' : 'spec007:W03', ageMs:fdbLifetimeMs,
    takeoverArpFcs:replyFcsValid ? 'valid' : 'invalid' });
  const trace = runFhrpTrial('gate',start,{ type:'classify-switch', throughMs:10000,
    gratuitousEffect:'move', firstMove:'arp.gratuitous' });
  if (trace.outcome === 'authoring-error') return null;
  const first = start.virtualRows[0]!, mac = parseMacAddress(first.mac,'source').canonical;
  if (!mac) return null;
  const { port, vlan } = first;
  const source = { observer:'switch', type:'source.current', mac, vlan, port };
  const events: Event[] = [{ ...source, ms:0 }, { ...source, ms:9999 }];
  const emit = (type: string, values: object) => events.push({ observer:'switch',type,ms:10000,...values });
  const find = (type: string) => trace.events.find(e=>e.type === type && e.atMs === 10000);
  if (find('expire-dynamic')) emit('dynamic.expired',{mac,vlan,port});
  if (find('frame.discard')) {
    emit('frame.dropped',{reason:'bad-fcs',row:[vlan,mac,port]});
    return {events,reason:'bad-fcs'};
  }
  const next = find('admit-vlan-' + vlan)?.['port'], ports = find('broadcast.flood')?.['egress'];
  const move = find('move-source'), group = find('hsrp.active')?.['group'];
  if (typeof next !== 'string' || typeof group !== 'number' || !Array.isArray(ports) || !(move ?? find('learn-source'))) return null;
  emit('frame.admitted',{vlan,port:next});
  emit(move ? 'source.moved' : 'source.learned',{mac,vlan,port:next,previous:move ? port : null});
  emit('broadcast.flooded',{ports});
  return move ? {events, reason:'source-moved', fields:{ group, mac:first.mac, ports:[port,next] }}
    : {events, reason:'expired-then-learned'};
}

// Reuse NW03's ARP and forwarding observations, projecting node IDs onto
// the X3 rack's ports, MAC addresses and millisecond stamps.
function district(input: Extract<Instrument,{instrument:'island'}>, visit: boolean): Sample | null {
  const { intervention } = input;
  if (!keys(input,'intervention') || !['none','route','move','subnet','no-return'].includes(intervention)) return null;
  const start = islandStart(visit ? 'spec002:C05' : 'spec007:W03');
  const base = runFhrpTrial('island',start,{type:'predict-arp',target:start.bIp,reply:false,reason:'across-vlans'});
  const timeout = base.events.find(e=>e.type==='arp.timeout');
  if (!timeout || !base.events.some(e=>e.type==='arp.unanswered' && e['excludedPort']==='b')) return null;
  const events: Event[] = [];
  const emit = (ms: number, type: string, values: object) => events.push({observer:'island',type,ms,...values});
  const initial = intervention === 'route' ? 1 : 0;
  emit(initial,'arp.request',{vid:start.portVlan.a,target:start.bIp,excluded:['p2'],copies:['Vlan30']});
  emit(initial + timeout.atMs,'arp.timeout',{vid:start.portVlan.a,target:start.bIp,reason:'different-broadcast-domain'});
  if (intervention === 'none' || intervention === 'route') return { events, reason:'different-broadcast-domain' };
  const direct = intervention === 'move';
  const repair = runFhrpTrial('island',start,{type:'repair-and-probe', expectReply:true,
    ...direct ? {setAccessVlan:{b:30}} : {setB:{ip:'10.31.0.32',prefix:24,gateway:intervention==='subnet'?'10.31.0.1':null}} });
  if (repair.outcome === 'authoring-error') return null;
  const a = '10.30.0.31', gateway = '10.31.0.1';
  const asks = repair.events.filter(e=>e.type==='arp.request'), replies = repair.events.filter(e=>e.type==='arp.reply');
  if (asks.length !== (direct ? 1 : 2) || asks.length !== replies.length) return null;
  for (const [i, ask] of asks.entries()) {
    const egress = ask['egress'], vid = ask['vlan'], reply = replies[i]!;
    if (!Array.isArray(egress) || reply['vlan'] !== vid || !egress.includes(reply['fromNode'])) return null;
    const copies = egress.map(id=>id==='b'?'p2':'Vlan'+vid).sort();
    emit(1003+i*3,'arp.request',{vid,target:ask['target'],copies,...i===1?{sender:gateway}:{}});
    emit(1004+i*3,'arp.reply',{vid,fromIp:ask['target'],to:i===1?gateway:a,
      mac:reply['fromNode']==='b'?'02:03:00:00:00:32':'02:03:00:30:00:01'});
  }
  if (direct) return {events,reason:'peer-resolved'};
  if (repair.events.some(e=>e.type==='host.unreachable')) return {events,reason:'no-return-route'};
  if (!repair.events.some(e=>e.type==='ip.receive' && e['kind']==='reply' && e['receiver']==='a')) return null;
  emit(1010,'gateway.cached',{vid:31,ip:gateway,mac:'02:03:00:31:00:01'});
  emit(1012,'host.cached',{vid:30,ip:a,mac:'02:03:00:00:00:31'});
  return {events,reason:'gateways-resolved'};
}

// X5 v1 observes only the access switch. The supplied upstream absence
// control never creates a packet. T129/T130 own the tree and listener.
function snooping(input: Extract<Instrument,{instrument:'snoop'}>): Sample | null {
  const { intervention } = input;
  if (!keys(input,'intervention') || !['none','static','renew','querier','wrong-group','wrong-static','wrong-rpf'].includes(intervention)) return null;
  const group = '239.1.1.1', alias = '239.129.1.1', port = 'audience', expiry = 260000;
  const addresses = (ip: string) => {
    const octets = ip.split('.').map(Number);
    return [1,0,94,octets[1]! & 127,octets[2]!,octets[3]!].map(n=>n.toString(16).padStart(2,'0')).join(':');
  };
  const events: Event[] = [];
  const emit = (ms: number,type: string,values: object) => events.push({observer:'snoop',type,ms,...values});
  const members = new Map<string,string[]>([[group,[port]],[alias,['other']]]);
  const ingress = 'uplink', routers = [ingress,'router'];
  const egress = (ip: string) => [...new Set([...members.get(ip) ?? [], ...routers])].filter(p=>p!==ingress).sort();
  const flood = [...routers,'audience','monitor','other'].filter(p=>p!==ingress).sort();
  const mac = addresses(group);
  emit(expiry-1,'stream.egress',{group,mac,ports:egress(group)});
  members.delete(group);
  emit(expiry,'membership.expired',{group,port});
  emit(expiry,'stream.egress',{group,mac,ports:egress(group),reason:'unregistered'});
  emit(expiry+1,'flood.comparison',{group,ports:flood,policy:'flood-unknown'});
  emit(expiry+2,'control.flood',{group:'224.0.0.5',protocol:89,ports:flood});
  emit(expiry+3,'alias.comparison',{group:alias,mac:addresses(alias),ports:egress(alias),groupsPerMac:2**(28-23)});
  let ms = expiry + 4;
  if (intervention === 'static') {
    members.set(group,[port]);
    emit(++ms,'membership.static',{port,group});
    ms++;
  } else if (intervention === 'wrong-static') {
    emit(ms++,'static.refused',{port:'monitor',reason:'not-approved'});
  } else if (intervention !== 'none') {
    ms += 2; // configure and query
    if (intervention !== 'querier') {
      const report = intervention === 'wrong-group' ? alias : group;
      members.set(report,[...members.get(report) ?? [],port]);
      ms++;
    }
  }
  ms++; // upstream observation
  if (intervention === 'wrong-rpf') {
    emit(ms,'stream.unseen',{group,ports:[]});
    return { events,reason:'no-upstream-copy' };
  }
  const reason = members.has(group) ? 'known' : 'unregistered';
  emit(ms,'stream.egress',{group,mac,ports:egress(group),reason});
  return { events,reason };
}

function wire(input: Extract<Instrument,{instrument:'wire'}>, version: WorldVersion): Sample | null {
  const { lengthM,openConductors } = input;
  if (!keys(input,'lengthM','openConductors') || ![95,100,105].includes(lengthM) || !Array.isArray(openConductors)
    || !(openConductors.length===0 || (lengthM===95 && openConductors.length===1 && openConductors[0]==='6'))) return null;
  const pins = ['1','2','3','6'];
  const reading = evaluateCopper({ kind:'copper-path', compatible:true,
    profile:{id:'spec001:PROFILE-COPPER-100',parameters:{maximumChannelLength:{value:100,unit:'m'},inclusiveMaximum:true}},
    lengths:[{value:lengthM,unit:'m'}],requiredConductors:pins.map(pin=>!openConductors.includes(pin)) },
    {actionId:'test-path' as ActionId, expectedVersion:version, input:{kind:'test-path'}},version).observations[0];
  if (reading?.kind !== 'copper-path' || !reading.compatible) return null;
  const continuous = pins.filter((_,i)=>!reading.openConductorIndexes.includes(i));
  const result = reading.pathPasses ? 'pass' : reading.continuous ? 'overlength' : 'open-6';
  return {reason:result,events:[{observer:'wire',type:'wiremap.observed',ms:1,result,continuous,meters:reading.total.value}]};
}

export function measureStation(input: Instrument, visit: boolean, version: WorldVersion): Sample | null {
  switch (input.instrument) {
    case 'span': case 'meter': case 'trunk': return spanSample(input,version.configurationRevision);
    case 'switch': return brass(input,visit);
    case 'island': return district(input,visit);
    case 'snoop': return snooping(input);
    case 'wire': return wire(input,version);
    default: return null;
  }
}
