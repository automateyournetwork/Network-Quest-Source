// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { buildEchoRequest } from './icmp.ts';
import { freeze } from './incident-routing.ts';
import { capturePing } from './trace-capture.ts';
import { endpoint, same } from './trace-model.ts';

const {source:src,destination:dst}=endpoint('ipv4');
const configs=['filter','absent','working'] as const;
const name='HARBOR-IN', port=40240;

// NW24 v1. Supplied service and listener records, never a TCP simulation.
// This is the Atlas comparison, not the Waypost ticket's 443 observation.
export function atlasStart(configuration:typeof configs[number]) {
  const ordered=[
    {seq:10,protocol:'icmp',icmpType:'echo',action:'permit',hits:4,src,dst},
    {seq:20,protocol:'tcp',dstPort:configuration==='filter'?port:port+1,action:'deny',hits:2,src,dst},
    {seq:30,protocol:'tcp',dstPort:port,action:'permit',hits:0,src,dst},
  ];
  return {attempt:1,configuration,ticket:'spec007:X7',location:'spec007:W24',pingPacket:'ping4',
    acl:{name,kind:'extended',at:'L',ingress:'LG',ordered,fallback:'deny'},
    serviceRecord:{ms:10,observer:'M',src,dst,srcPort:42000,dstPort:port,protocol:'tcp',
      result:configuration==='working'?'succeeded':'failed'},
    listenerRecord:{ms:10,observer:'H',address:dst,port,protocol:'tcp',listening:configuration!=='absent'}};
}

export function atlasService(initial:unknown,answer?:unknown) {
  const start=configs.map(atlasStart).find(card=>same(initial,card));
  if(!start) return null;
  const {acl:{ordered},serviceRecord,listenerRecord,ticket}=start;
  const echo=ordered.find(r=>r.protocol==='icmp' && r.icmpType==='echo')!;
  const tcp=ordered.find(r=>r.protocol===serviceRecord.protocol && r.dstPort===serviceRecord.dstPort)!;
  if(echo.action!=='permit') return null;
  const request=buildEchoRequest({family:'ipv4',source:src,destination:dst,identifier:0x2400,sequence:256,
    data:Uint8Array.of(78,81),limit:64,identification:601});
  const flight=request.outcome==='accepted' && capturePing(request.bytes);
  if(!flight) return null;
  const events:object[]=[];
  function match(ms:number,rule:typeof echo) {
    events.push({ms,observer:'L',type:'acl.matched',name,seq:rule.seq,hits:++rule.hits,action:rule.action});
  }
  for(const e of flight.events) {
    if(e.type==='probe.sent') events.push({ms:e.ms,observer:e.observer,type:'ping.sent',packet:e.packet});
    else if(e.type==='probe.forwarded') {
      if(e.observer==='L') match(e.ms,echo);
      events.push({ms:e.ms,observer:e.observer,type:'ping.forwarded',received:e.received,packet:e.packet});
    } else if(e.type==='probe.local') events.push({ms:e.ms,observer:e.observer,type:'ping.received',packet:e.packet});
    else events.push(e);
  }
  const card={type:'card.shown',vrf:'Atlas',family:'ipv4'};
  events.push({...card,ms:flight.rttMs,observer:'M',command:'ping',rows:[{destination:dst,sent:1,received:1,rttMs:flight.rttMs}]},
    {type:'service.record',...serviceRecord});
  match(serviceRecord.ms,tcp);
  events.push({...card,ms:10,observer:'L',command:'show ip access-lists',rows:[{name,entries:ordered}]},
    {type:'listener.record',...listenerRecord});
  const service=serviceRecord.result==='succeeded';
  const finding=service?'service-confirmed':tcp.action==='deny'?'extended-acl':'absent-listener';
  const actual={ping:true,service,finding}, correct=same(answer,actual);
  if(answer!==undefined) events.push({ms:10,observer:'M',type:'finding.checked',actual,correct,retry:!correct});
  const lead=correct && !service?{tag:'layer4-question',ticket,finding,port,protocol:6}:null;
  if(lead) events.push({ms:10,observer:'Quartermaster',type:'lead.recorded',layer3Credit:0,...lead});
  return freeze({outcome:answer===undefined?'observed':correct?'accepted':'rejected',events,packets:flight.packets,
    ordered,serviceRecord,listenerRecord,rttMs:flight.rttMs,residual:{saveWrites:0,earlierRealmChanges:[],earnedObjectives:[],
      itemGrants:[],transportScore:0,lead,ticketClosed:!!lead,aclHits:ordered.map(r=>r.hits),layer3Credit:0,
      retryAllowed:true,serviceChanged:false}});
}
