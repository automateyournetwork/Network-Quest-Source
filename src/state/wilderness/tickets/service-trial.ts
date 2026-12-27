// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { freeze } from '../../../domain/network/incident-routing.ts';
import { same } from '../../../domain/network/trace-model.ts';

export const samples=freeze(['first','second','working','missing-return','missing-listener']);
export type ServiceSample=typeof samples[number];
export type ServiceFinding='denied'|'closed'|'healthy';
export const pair=freeze({src:'192.0.2.24',srcPort:51000,dst:'198.51.100.7',dstPort:443});
const {src,srcPort,dst,dstPort}=pair;

// T026 · One exact flow on Waypost, default VRF. A home or loan copy
// has the same ordered observations. Each watch has its own clock.
export function serviceSettings(sample:ServiceSample) {
  const filtered=sample==='first' || sample==='missing-return';
  return freeze({
    acl:[[10,'permit','icmp',src,dst,'echo'],
      [20,filtered?'deny':'permit','tcp',src,srcPort,dst,dstPort],
      [30,'permit','ip','any','any']],
    listenerPresent:sample==='missing-listener'?null:sample!=='second',
    serviceReply:sample==='working',returnConnected:sample!=='missing-return',
  });
}

export function serviceTrial(input:unknown,finding?:ServiceFinding) {
  if(same(input,{invalidInput:{singleObservation:{at:dst,port:dstPort,listening:[true,false]}}})) {
    return freeze({outcome:'authoring-error',events:[
      {type:'content.refused',reason:'contradictory-listener-record',recoverable:true,ms:1}]});
  }
  const settings=samples.map(serviceSettings).find(s=>same(input,s));
  if(!settings || finding!==undefined && !['denied','closed','healthy'].includes(finding)) return null;
  const {acl,listenerPresent,serviceReply,returnConnected}=settings;
  const echo=acl[0],tcp=acl.find(row=>row[2]==='tcp' || row[2]==='ip')!;
  const permit=tcp[1]==='permit';
  const cause=serviceReply?'healthy':!permit?'denied':listenerPresent===false?'closed':'insufficient';
  const correlation={id:24,seq:7};
  const readings=freeze([
    {observer:'rules',type:'echo.permitted',seq:echo[0],ms:1},
    {observer:'ping',type:'echo.arrived',src,dst,message:[8,0],via:'Waypost',...correlation,ms:2},
    returnConnected?{observer:'ping',type:'reply.received',src:dst,dst:src,message:[0,0],via:'Harbor',...correlation,payload:'paper',ms:3} as const:
      {observer:'ping',type:'reply.absent',at:src,reason:'return-link-down',ms:3} as const,
    {observer:'rules',type:'tcp.matched',seq:tcp[0],permit,protocol:6,dstPort,laterRulesTested:[],ms:4},
    {observer:'desk',type:'listener.observed',at:dst,port:dstPort,present:listenerPresent,ms:5},
    {observer:'desk',type:'service.observed',requestReachedHost:permit,available:serviceReply,ms:6},
  ] as const);
  const ping=readings[2].type==='reply.received';
  const reason=!ping?'no-ping-round-trip':serviceReply?'service-actually-available':
    cause==='insufficient'?'insufficient-listener-evidence':finding==='healthy'?'ping-insufficient-for-service':
    cause===finding?null:!permit?'first-match-denies':'listener-absent';
  const complete=!!finding && !reason, tag='layer4-question';
  const events:object[]=[...readings];
  if(finding) {
    events.push({type:'finding.shown',service:cause,roundTrip:ping,layer3Credit:0,ms:7});
    if(reason) events.push({type:'ticket.refused',reason,ms:8});
    else events.push({type:'lead.recorded',tag,source:cause,objectiveCredit:0,ms:8},
      {type:'ticket.verified',ticket:'spec007:X7',ms:9});
  }
  const fields=complete?{echoReply:ping,service:permit?'absent-listener':'denied',line:permit?null:tcp[0],lead:tag}:null;
  return freeze({outcome:!finding?'observed':complete?'accepted':'rejected',readings,events,fields,reason,
    residual:{complete,retry:!!finding && !complete,learnerFailure:false,ping,service:serviceReply,cause,
      layer3Credit:0,itemAwards:[],leads:complete?[tag]:[],availableFor:[]}});
}
export type ServiceTrial=Exclude<ReturnType<typeof serviceTrial>,null|{outcome:'authoring-error'}>;
