// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { UniversesVisit } from '../../../src/app/wilderness/universes-visit.ts';
import { bridgeRequest } from '../../../src/domain/network/nat64.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { crystalHost } from './crystal-campaign.ts';

export async function universesHost(accord:'Link-State'|'DUAL'|null = null,source?:WildernessSnapshot) {
  const h=await crystalHost(accord,source);
  h.move('W23');
  return h;
}
const address='2001:db8:23:64::c633:6407';
export const universesAnswers=[
  {type:'synthesize',address},
  {type:'exchange',request:bridgeRequest(address),replyAtMs:1000,expectBinding:'b23',
    expectSession:'s23',expectClient:['2001:db8:23:1::10',50023]},
  {type:'select',path:'native-ipv4'},
] as const;
export function solveUniverses(v:UniversesVisit) {
  for(const a of universesAnswers) v.advance(a,v.state);
  if(v.state.phase!=='review') throw Error('Missing O23 review');
  return v.state;
}
