// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { runStoneTrial } from '../../../src/domain/network/runestones.ts';
import deck from '../../fixtures/spec007/T022/cases.json' with { type:'json' };

describe('NW19 · the offline runestones', () => {
  const cases = deck.cases.filter(c => c.model === 'NW19');
  it.each(cases)('$id', ({ initial,action,expected }) => {
    expect(runStoneTrial(initial,action)).toStrictEqual(expected);
  });
  const stone = {prompt:'iid-value-and-exact-address',prefix:'2001:db8:19::/64',mac:'00:00:5e:00:53:0a'};
  const build = {type:'construct',iid:'200:5Eff:FE00:530a',address:'2001:db8:19:0:200:5eff:fe00:530a'};
  it.each(['00:00:5e:00:53','00:00:5e:00:53:0z','0:00:5e:00:53:0a'])('rejects authored MAC %s before scoring', mac => {
    expect(runStoneTrial({...stone,mac},build)).toMatchObject({outcome:'authoring-error',residual:{assessed:false}});
  });
  it.each(['2001:db8:19::1/64','2001:db8:19::/128','::/0','::/64/64','::/129','bad'])('rejects authored prefix %s', prefix => {
    expect(runStoneTrial({...stone,prefix},build)).toMatchObject({outcome:'authoring-error',residual:{proof:null}});
  });
  it('flips a set U/L bit off and handles zero hextets across the join', () => {
    expect(runStoneTrial({...stone,mac:'02:00:00:00:00:00'},
      {...build,iid:'0:ff:fe00:0',address:'2001:db8:19::ff:fe00:0'}).outcome).toBe('accepted');
  });
  it.each(['200:5eff:fe00:530a:',':200:5eff:fe00:530a','200:5eff:fe00','02005efffe00530a','00200:5eff:fe00:530a','200::fe00:530a'])(
    'requires four whole IID groups · %s',iid => {
      expect(runStoneTrial(stone,{...build,iid})).toMatchObject({outcome:'rejected',residual:{proof:null,retry:true}});
    });
  it('separates bad author data, missing predictions and legal mixed input outside this lesson', () => {
    const pair = {prompt:'equal-bits',left:'::1',right:'::1'};
    for (const result of [
      runStoneTrial({...pair,right:'::1::2'},{type:'compare',equal:false}),
      runStoneTrial(pair,{type:'compare',equal:'false'}),
      runStoneTrial(pair,{type:'classify',valid:true}),
      runStoneTrial(stone,{type:'construct',iid:'0'}),
      runStoneTrial({prompt:'valid-syntax',text:'::ffff:192.0.2.1'},{type:'classify',valid:false}),
      runStoneTrial(stone,{...build,address:'2001:db8:19:0:200:5eff:254.0.83.10'}),
    ]) expect(result).toMatchObject({outcome:'authoring-error',residual:{assessed:false,proof:null,retry:false}});
  });
});
