// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bgpCouncil, treatyStart, type BgpPath } from '../../domain/network/bgp.ts';

// Independent copies of the imported IPv4 routes. No answers, fieldwork
// host or campaign state. The same council compares each pair on demand.
type Pair = [BgpPath, BgpPath];
interface Ballot {
  paths: Pair;
  policy: keyof typeof bgpCouncil.preferenceRules;
  incumbent: string | null;
}
interface ExportBallot extends Ballot {
  exporter: number;
  learned: number[];
  additionalCopies: number;
}
function peers(u: Partial<BgpPath>, v: Partial<BgpPath> = {}, incumbent: string | null = null): Ballot {
  const peer = (id: string, tail: number, patch: Partial<BgpPath>) => {
    const neighbor = '192.0.2.' + tail;
    return { ...treatyStart().paths[0],id,neighbor,routerId:neighbor,nextHop:neighbor,...patch };
  };
  return { policy:'default',incumbent,paths:[peer('U',9,{ receivedS:600,...u }),peer('V',4,v)] };
}
const inside = { session:'iBGP',igpCost:20,nextHop:'192.0.2.12' } as const;
const second = { ...inside,nextHop:'192.0.2.13' };
const reflected = { ...inside,clusterList:['192.0.2.9'],originatorId:'192.0.2.30' };
const remote = { ...reflected,neighbor:'192.0.2.14',clusterList:['192.0.2.4'] };

export function tagged(match: boolean): Ballot {
  const { paths } = treatyStart();
  paths[1].communities.push(bgpCouncil.preferenceRules['tagged-treaty'].matchCommunity);
  if (!match) paths[1].localPref = bgpCouncil.defaultLocalPref;
  return { paths,policy:match ? 'tagged-treaty' : 'default',incumbent:null };
}
function preston(additionalCopies: number, treaty = false): ExportBallot {
  const [,q] = treatyStart().paths, exporter = q.asPath[0]!, learned = q.asPath.slice(1);
  q.asPath.unshift(...Array<number>(additionalCopies).fill(exporter));
  if (!treaty) q.localPref = bgpCouncil.defaultLocalPref;
  const neighbor = '192.0.2.5';
  const r = { ...q,id:'R',neighbor,routerId:neighbor,nextHop:neighbor,
    asPath:[64500,64501,64502,64498],localPref:bgpCouncil.defaultLocalPref };
  return { paths:[q,r],incumbent:null,policy:treaty ? 'treaty' : 'default',exporter,learned,additionalCopies };
}
export const purse = treatyStart();
purse.paths[0].weight = 1;
export const rivalArches = peers({ ...inside,med:1,asPath:[64500,64498] });
export const debates: readonly { title:string; initial:Ballot | ExportBallot }[] = [
  { title:'The broken road',initial:peers({ ...inside,igpCost:null,weight:500 },second) },
  { title:'One brass coin',initial:purse },
  { title:'The embroidered treaty',initial:tagged(true) },
  { title:'Home ground',initial:peers({ neighbor:null,routerId:'192.0.2.1',nextHop:'local',weight:32768,
    localOrigin:true,receivedS:null,session:'local',asPath:[] },{ weight:32768 }) },
  { title:'A patch without a treaty',initial:tagged(false) },
  { title:'The weather glass',initial:peers({ med:100 },{ origin:'EGP' }) },
  { title:'One customs arch',initial:peers({ med:5 }) },
  { title:'The visiting envoy',initial:peers(inside) },
  { title:'The inland toll',initial:peers({ ...inside,igpCost:19 },second) },
  { title:'The seated envoy',initial:peers({},{},'U') },
  { title:'An empty chair',initial:peers({}) },
  { title:'Two silver mirrors',initial:peers(reflected,{ ...remote,clusterList:['192.0.2.4','192.0.2.5'] }) },
  { title:'The last stair',initial:peers(reflected,remote) },
  { title:'Rival customs arches',initial:rivalArches },
  { title:'The hidden speaker',initial:peers({ ...reflected,originatorId:'192.0.2.29' },remote) },
  { title:'One speaker, two doors',initial:peers({},{ routerId:'192.0.2.9' },'U') },
  { title:'Cloudy glass',initial:peers({ origin:'incomplete' },{ origin:'EGP' }) },
  { title:'The unsigned claim',initial:peers({ weight:3,asPath:[64497,64511] }) },
  { title:'Preston stamps once',initial:preston(0) },
  { title:'Three extra stamps',initial:preston(3) },
  { title:'A treaty abroad',initial:preston(3,true) },
];

export const mirrors = [
  { title:'From client L',initial:{ sender:'L',reflectionEnabled:true,clusterList:[],originatorId:null } },
  { title:'From non-client N',initial:{ sender:'N',reflectionEnabled:true,clusterList:[],originatorId:null } },
  { title:'Ordinary iBGP',initial:{ sender:'L',reflectionEnabled:false,clusterList:[],originatorId:null } },
  { title:'Own cluster in the list',initial:{ sender:'N',reflectionEnabled:true,
    clusterList:['192.0.2.43','192.0.2.40'],originatorId:'192.0.2.42' } },
];
export const west = { prefix:bgpCouncil.prefix,atWest:{ asSequence:[64498],confedSequence:[] } };
