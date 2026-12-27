// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable guest. Earn the three travel proofs and use the actual W09 signature.
import type { CrystalVisit } from '../../../src/app/wilderness/crystal-visit.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { toBazaar } from './bazaar-campaign.ts';
import { throughPortal } from './gates-campaign.ts';
import { toKingdoms } from './kingdoms-campaign.ts';

export function toCrystal(host:ReturnType<typeof toKingdoms>) {
  host.move('W22');
  return host;
}

export async function crystalHost(accord:'Link-State'|'DUAL'|null = 'Link-State',source?:WildernessSnapshot) {
  const h = await toBazaar(accord,source);
  h.move('W15');
  h.move('W17');
  return toCrystal(toKingdoms(throughPortal(h)));
}

export const crystalAnswers = (accord:CrystalVisit['accord'],routerID='192.0.2.23') => [
  {type:'configure-static',routes:[{prefix:'::/0',via:'fe80::2',interface:'Gi0/1'},
    {prefix:'2001:db8:22:f::/64',via:'fe80::2',interface:'Gi0/2'}]},
  {type:'form',routerID,source:'fe80::a'},
  accord === 'DUAL' ? {type:'repair',backup:'Y',reason:'reported-below-fd'} as const : {type:'repair',predictD:['ABD','ACED']} as const,
  {type:'send',predict:'drop-and-ptb'},
  {type:'send',predict:'drop-and-ptb',sourceAction:'smaller-datagrams',retest:['fit','tail']},
] as const;

export function solveCrystal(v:CrystalVisit,routerID='192.0.2.23') {
  for (const action of crystalAnswers(v.accord,routerID)) v.advance(action,v.state);
  if (v.state.phase !== 'review') throw Error('Missing O22 review');
  return v.state;
}
