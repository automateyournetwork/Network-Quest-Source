// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable guest. W19 is accessible before filing and its seal stays optional for travel.
import type { KingdomsVisit } from '../../../src/app/wilderness/kingdoms-visit.ts';
import { gatesHost } from './gates-campaign.ts';

export function kingdomsHost(source?:Parameters<typeof gatesHost>[0]) {
  return toKingdoms(gatesHost(source));
}
export function toKingdoms(h:ReturnType<typeof gatesHost>) {
  h.move('W20');
  return h;
}

export const choose = (source:string) => ({type:'choose',interface:'eth0',source} as const);
export const roles = (...picks:string[]) => ({type:'roles',picks} as const);
export const answers = [
  {type:'predict',result:'drop'},
  choose('2001:db8:20:1::e1'), choose('fe80::e1'), choose('fd4b:7e23:91ac:1::e1'),
  roles('documentation','local','private'), roles('undefined','nodes','routers'), roles('loopback','unspecified','tower-b'),
] as const;
export function solveKingdoms(v:KingdomsVisit) {
  for (const action of answers) v.advance(action,v.state);
  if (v.state.phase !== 'review') throw Error('Missing O20 review');
}
