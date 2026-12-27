// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { runScopeTrial, cove, trips } from '../../../src/domain/network/ipv6-scope.ts';
import deck from '../../fixtures/spec007/T022/cases.json' with { type:'json' };

describe('NW20 · IPv6 on the island', () => {
  const cases = deck.cases.filter(c => c.model === 'NW20');
  it.each(cases)('$id', ({initial,action,profile,expected}) => {
    expect(runScopeTrial(initial,action,profile)).toStrictEqual(expected);
  });
  const journey = {prompt:'choose-and-test',trip:'routed',sitePolicy:'tables.sitePolicy',probeCount:0};
  const send = {type:'choose',source:'2001:db8:20:1::e1',interface:'eth0'};
  it('binds assignments and destinations to the approved snapshot', () => {
    expect(cove).toEqual(deck.profiles.island.topology.assignments['Effie.eth0']);
    for (const t of ['neighbor','routed','site'] as const) expect(trips[t].destination).toBe(deck.profiles.island.tables.trips[t].destination);
  });
  it('accepts mixed input by value and leaves link-local assignments intact', () => {
    const tested = runScopeTrial(journey,{...send,source:'2001:DB8:20:1::0.0.0.226'});
    expect(tested.outcome).toBe('accepted');
    expect(tested.events.at(-2)).toMatchObject({type:'reply.received',destination:'2001:db8:20:1::e2'});
    expect(tested.residual).toMatchObject({keptLinkLocal:'fe80::e1',interfaceAddressesChanged:false});
  });
  it.each(['::1','::','ff02::1','fe80::e1%eth1','bad','2001::db8::2'])('keeps %s off the wire', source => {
    expect(runScopeTrial(journey,{...send,source})).toMatchObject({outcome:'rejected',residual:{probeCount:0,proof:null}});
  });
  it('resolves numeric zone 2 and rejects unknown zones and addresses on the right interface', () => {
    const question = {prompt:'select-unique-peer',target:'Ferry.jetty',available:{eth0:'R.west',eth1:'Ferry.jetty'}};
    const tryIt = (literal:string) => runScopeTrial(question,{type:'select-peer',literal});
    expect(tryIt('fe80::1%2')).toMatchObject({outcome:'accepted',residual:{proof:null}});
    for (const ip of ['fe80::2%eth1','fe80::1%eth2','fe80::1%eth1%1','::1%eth1']) expect(tryIt(ip).outcome).toBe('rejected');
  });
  it('refuses a duplicate replacing a missing address', () => {
    const request = {prompt:'list-assigned-unicast',interface:'eth0'};
    expect(runScopeTrial(request,{type:'identify',addresses:[...cove.slice(0,-1),'FE80::E1']}).outcome).toBe('rejected');
  });
  it('leaves bad exercises unscored', () => {
    const test = cases.find(c=>c.id === 'NW20.role.shared')!;
    for (const result of [runScopeTrial(journey,send,'unknown'),runScopeTrial({...journey,trip:'open'},send),
      runScopeTrial({...journey,probeCount:1},send),runScopeTrial({...journey,sitePolicy:'other'},send),
      runScopeTrial({...journey,answer:'yes'},send),runScopeTrial(journey,{...send,source:null}),
      runScopeTrial({...test.initial,address:'2001:db8:20:7::b'},test.action),runScopeTrial({...test.initial,fields:['kind']},test.action),
      runScopeTrial({...test.initial,address:'::1::'},test.action),runScopeTrial({},{}),
    ]) expect(result).toMatchObject({outcome:'authoring-error',residual:{assessed:false,retry:false,proof:null,returnToRoom:true}});
  });
});
