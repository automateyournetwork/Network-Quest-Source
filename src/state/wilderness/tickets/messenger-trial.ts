// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { greEnvelope, greLimits } from '../../../domain/network/tunnel.ts';
import { agrees } from '../../city-outcomes.ts';
import { freezeMigration } from '../../save-migrations.ts';

// T026 · One GRE/IPv4 path, two inner protocols, no translation. All
// lengths are bytes. No options, extensions or fragmentation in this lab.
export type Family = 'IPv4'|'IPv6';
export type Remedy = 'MTU'|'MSS';
export type Limits = readonly [number,number];
export type Finding = 'fits'|'filtered-feedback'|'correlated-ptb'|'uncorrelated-feedback';
type Direction = 'forward'|'reverse';
type Feedback = 'permit'|'filtered'|'wrong-quote'|null;
interface Event {
  readonly type:string;
  readonly observer?:string;
  readonly [key:string]:unknown;
}
const directions = ['forward','reverse'] as const;
const sites = {
  IPv4:{room:'spec007:W17',ends:['192.0.2.17','198.51.100.17'],header:40,error:[3,4]},
  IPv6:{room:'spec007:W23',ends:['2001:db8:17::1','2001:db8:23::1'],header:60,error:[2,0]},
} as const;
const {mtu}=greLimits, initial=1500, large=1460, small=64;
const timed=(events:readonly Event[])=>events.map((e,i)=>({...e,ms:i+1}));

export function checkMessengerProfile({greOptions=false,ipv6LinkMtu=mtu,lowerLayerAdaptation=false}:
  {greOptions?:boolean|null;ipv6LinkMtu?:number;lowerLayerAdaptation?:boolean}) {
  if(greOptions!==false) return 'unknown-GRE-overhead';
  if(!Number.isSafeInteger(ipv6LinkMtu) || ipv6LinkMtu<1280 && !lowerLayerAdaptation) return 'invalid-IPv6-link-MTU';
  if(ipv6LinkMtu!==mtu || lowerLayerAdaptation) return 'unsupported-path';
  return null;
}

function flowAt(family:Family,direction:Direction) {
  const [a,b]=sites[family].ends, out=direction==='forward';
  return {src:out?a:b,dst:out?b:a,ports:out?[41000,8090]:[8090,41000],protocol:6,sequence:1700};
}

export function probeMessenger(family:Family,direction:Direction,ip:number,feedback:Feedback=null,claim?:Finding) {
  const packet=greEnvelope(ip);
  if(!packet || !Object.hasOwn(sites,family) || !directions.includes(direction) ||
    ![null,'permit','filtered','wrong-quote'].includes(feedback) || ip<sites[family].header) return null;
  const {header,error}=sites[family], suffix=family.slice(-1), v4=family==='IPv4';
  const flow=flowAt(family,direction), tiny=greEnvelope(header+small)!;
  const events:Event[]=[
    {observer:'outer'+suffix,type:'trial.started',direction,flow,df:v4?true:null},
    {observer:'sink'+suffix,type:'small.received',direction,ip:tiny.innerBytes,wireIp:tiny.outerBytes,at:flow.dst},
  ];
  let cache=initial, finding:Finding='fits';
  const filtered=feedback===null?v4:feedback==='filtered';
  if(packet.fits) {
    events.push({observer:'sink'+suffix,type:'edge.received',direction,ip,wireIp:packet.outerBytes,at:flow.dst});
  } else {
    const observer='error'+suffix;
    events.push({observer:'outer'+suffix,type:'large.dropped',ip,mtu,emitted:false,reason:'exceeds-GRE-MTU',fragmented:false},
      {observer,type:'error.generated',message:error,advertised:mtu,quote:flow,to:flow.src},
      {observer,type:'feedback.filter',verdict:filtered?'drop':'permit',destination:flow.src});
    finding='filtered-feedback';
    if(!filtered) {
      const received=feedback==='wrong-quote'?{...flow,sequence:9999}:flow;
      const match=agrees(received,flow);
      events.push({observer,type:'quote.checked',received,match,reason:match?'correlated':'unrelated-quotation'});
      if(match) cache=Math.min(cache,mtu);
      finding=match?'correlated-ptb':'uncorrelated-feedback';
    }
    events.push({observer,type:'sender.cache',at:flow.src,mtu:cache,matched:finding==='correlated-ptb'});
  }
  const correct=claim===finding;
  if(claim!==undefined) events.push({type:'prediction.checked',actual:finding,correct});
  return freezeMigration({direction,flow,ip,tiny,error,mtu,filtered,cache,finding,correct,received:packet.fits,events:timed(events)});
}

export function messengerBaseline(family:Family) {
  return [probeMessenger(family,'forward',initial)!,probeMessenger(family,'reverse',initial)!] as const;
}

// A separate, unconstrained path instrument sends fixed-size inner IP
// samples. The source limits of the edited TCP flow never size these.
function pathControls(family:Family,direction:Direction) {
  const {src,dst}=flowAt(family,direction);
  return [1280,1476].flatMap(ip=>{
    const envelope=greEnvelope(ip);
    return envelope?.fits?[{family,direction,from:src,at:dst,ip,wireIp:envelope.outerBytes}]:[];
  });
}

export function measureMessenger(family:Family,remedy:Remedy,limits:Limits,revision:number,reverse:boolean) {
  if(checkMessengerProfile({}) || !Object.hasOwn(sites,family) || !['MTU','MSS'].includes(remedy) ||
    !Number.isSafeInteger(revision) || revision<1 || typeof reverse!=='boolean' ||
    !Array.isArray(limits) || limits.length!==2) return null;
  const {header,ends,room,error}=sites[family], suffix=family.slice(-1), mss=remedy==='MSS';
  // The exercise always includes a single 64-byte data sample.
  const min=mss?small:family==='IPv6'?1280:header+small, max=mss?initial-header:initial;
  if(![limits[0],limits[1]].every(n=>Number.isSafeInteger(n) && n>=min && n<=max)) return null;
  const probes=messengerBaseline(family);
  const events:Event[]=probes.flatMap(p=>p.events.map(e=>({...e,branch:'pre-edit-control-copy',proofOfRepair:false})));
  events.push({type:'remedy.trial',branch:'current',revision,family,method:remedy});
  if(mss) directions.forEach((synDirection,i)=>events.push({observer:'offer'+suffix,type:'mss.advertised',
    sender:ends[i],toSender:ends[1-i],synDirection,original:max,adjusted:limits[i],controlsData:directions[1-i],credit:0}));
  const selected=reverse?directions:directions.slice(0,1);
  const retests=selected.map((direction,i)=>{
    // The peer's SYN offer constrains us. A source path MTU constrains
    // our own transmission and already includes the IP and TCP headers.
    const dataCapacity=mss?limits[1-i]!:limits[i]!-header;
    const data:number[]=[];
    for(let left=large;left>0;left-=dataCapacity) data.push(Math.min(left,dataCapacity));
    const innerIp=data.map(n=>n+header), wire=innerIp.map(ip=>greEnvelope(ip)!);
    const dropped=wire.find(p=>!p.fits), tiny=greEnvelope(small+header)!;
    const observer='outer'+suffix, sink='sink'+suffix;
    events.push({observer,type:'flow.reopened',direction,configuredBy:remedy,dataCapacity},
      {observer:sink,type:'small.retest',direction,ip:tiny.innerBytes,wireIp:tiny.outerBytes,received:tiny.fits},
      {observer,type:'large.retest',direction,data,innerIp,protocol:6});
    const wireIp=wire.filter(p=>p.fits).map(p=>p.outerBytes);
    const receivedData=wireIp.reduce((n,bytes)=>n+bytes-greLimits.added-header,0);
    if(dropped) {
      const probe=probes[i]!;
      events.push({observer,type:'large.dropped',direction,ip:dropped.innerBytes,mtu,emitted:false,
        reason:'exceeds-GRE-MTU',fragmented:false},
      {observer:'error'+suffix,type:'retest.feedback',message:error,advertised:mtu,
        matched:probe.finding==='correlated-ptb',filtered:probe.filtered});
    } else events.push({observer:sink,type:'large.received',direction,wireIp,receivedData});
    return {direction,dataCapacity,tiny,data,innerIp,wireIp,ok:tiny.fits && !dropped && receivedData===large};
  });
  const controls=selected.flatMap(d=>pathControls(family,d));
  return freezeMigration({room,family,remedy,limits:[limits[0],limits[1]] as const,revision,reverse,probes,controls,retests,events});
}
export type MessengerLeg=NonNullable<ReturnType<typeof measureMessenger>>;

// Replay the exact inputs and compare every observation, including the
// unedited control copies. A SYN offer by itself proves no delivery.
export function reviewMessenger(four:MessengerLeg,six:MessengerLeg) {
  const {remedy,revision}=four, mss=remedy==='MSS';
  const required=['outer4','error4','sink4','outer6','error6','sink6'];
  const rows=[...four.events,...six.events];
  const retained=required.filter(o=>rows.some(e=>e.observer===o));
  const missing=required.find(o=>!retained.includes(o));
  const events:Event[]=[{type:'configuration.changed',field:mss?'tcp-offer-caps':'source-path-MTUs',
    value:{IPv4:four.limits,IPv6:six.limits},revision,staleThrough:revision-1},...rows];
  const observed:Record<string,boolean>={}, leads:string[]=[];
  const done=(reason:string|null)=>{
    events.push(reason?{type:'ticket.refused',reason}:{type:'ticket.verified',ticket:'spec007:X6'});
    return freezeMigration({reason,missing,retained,events:timed(events),observed,leads});
  };
  if(four.family!=='IPv4' || six.family!=='IPv6' || four.room!==sites.IPv4.room || six.room!==sites.IPv6.room) {
    return done('wrong-provenance');
  }
  if(missing) return done('missing-current-observation');
  for(const leg of [four,six]) {
    const replay=measureMessenger(leg.family,remedy,leg.limits,revision,leg.reverse);
    if(!replay || !agrees(leg,replay)) return done('inconsistent-trial');
    for(const r of leg.retests) observed[leg.family+'-'+r.direction]=r.ok;
  }
  if(mss) {
    const datagram=greEnvelope(initial)!, trace=four.probes[0];
    events.push({observer:'outer4',type:'udp.control',ip:datagram.innerBytes,df:true,protocol:17,received:datagram.fits,
      reason:'MSS-does-not-size-UDP',generated:trace.error,advertised:trace.mtu,filtered:trace.filtered},
    {type:'lead.recorded',tag:'layer4-question',source:'MSS',objectiveCredit:0});
    leads.push('layer4-question');
  }
  if(!four.reverse || !six.reverse) return done('reverse-evidence-absent');
  const failed=[...four.retests,...six.retests].filter(r=>!r.ok);
  if(!failed.length) return done(null);
  if(mss && failed.every(r=>r.direction==='reverse')) return done('reverse-offers-unclamped');
  if(mss && four.retests.every(r=>r.ok) && six.limits.some(n=>n>mtu-sites.IPv6.header && n<=mtu-sites.IPv4.header)) {
    return done('v6-fixed-header-is-larger');
  }
  return done(failed.every(r=>r.innerIp[0]===mtu+1)?'one-byte-over':'packet-too-large');
}
