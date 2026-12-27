// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { runBgpTrial, treatyStart } from '../../src/domain/network/bgp';
import { eigrpProfiles, passStart, runEigrpTopology, runEigrpTrial } from '../../src/domain/network/eigrp';
import { evaluateFences, valleyAllocation } from '../../src/domain/network/fences';
import { selectFib } from '../../src/domain/network/fib';
import { parseIpv4Prefix } from '../../src/domain/network/ipv4';
import { parseIpv6Address, parseIpv6Prefix } from '../../src/domain/network/ipv6';
import { ospfProfiles, runOspfSpf } from '../../src/domain/network/ospf';
import { openTribunal, tribunalPackets } from '../../src/domain/network/tribunal';
import receipt from '../../docs/evidence/spec007/T203/receipt.json' with { type: 'json' };

const faq = readFileSync('public/guides/wilderness/faq.txt','utf8');
function answers(n: number, ...facts: string[]) {
  const id = 'WS0' + n;
  const key = faq.split('['+id+']')[1]!.split('\n[')[0]!.replace(/\s+/g,' ');
  for (const fact of facts) expect(key, id).toContain(fact);
}

it('binds all six worksheet pages to reviewed inputs and new FAQ targets', () => {
  for (const file of [receipt.source, receipt.export]) {
    const bytes = readFileSync(file.path);
    expect(bytes.length).toBe(file.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256);
  }
  expect(receipt.pages).toBe(6);
  expect(receipt.fields).toBe(65);
  expect([...faq.matchAll(/^\[(WS\d{2})\] W\d\d \| /gm)].map(m=>m[1])).toEqual(receipt.answerCodes);
});

it('WS01 gives the ordinary LAN bounds and the separate /31 endpoints', () => {
  expect(valleyAllocation.links[2]).toMatchObject({name:'Voles',need:25});
  expect(parseIpv4Prefix('10.20.0.214/27','interface')).toMatchObject({
    network:'10.20.0.192/27', mask:'255.255.255.224',
  });
  const layout = evaluateFences({
    type:'submit-plan',
    fences:{ Badgers:'10.20.0.0/25', Herons:'10.20.0.128/26', Voles:'10.20.0.192/27',
      Wrens:'10.20.0.224/28', Bridge:'10.20.0.240/30' },
    unused:['10.20.0.244/30', '10.20.0.248/29'],
    cottage:{family:'Voles', address:'10.20.0.214', directedBroadcast:'10.20.0.223'},
    bridge31:{prefix:'10.20.0.240/31',endpoints:['10.20.0.240','10.20.0.241'], directedBroadcast:null},
  });
  expect(layout.outcome).toBe('accepted');
  expect(layout.events[0]).toMatchObject({rows:{Voles:{capacity:30,usable:['10.20.0.193','10.20.0.222']}}});
  answers(1, '11100000', '255.255.255.224', '10.20.0.192/27', '10.20.0.193', '10.20.0.222',
    '10.20.0.223', '30 usable addresses for 25 devices', '10.20.0.240 and 10.20.0.241', 'no directed broadcast');
});

it('WS02 installs by source and then selects an actual HALL hop for each letter', () => {
  const hall = openTribunal('single'), wide = openTribunal('wide');
  if (hall.outcome !== 'accepted' || wide.outcome !== 'accepted') throw Error('No tribunal');
  expect(hall.rib.excluded.map(r=>[r.route,r.reason])).toEqual([['b24','higher-ad'],['o24','higher-ad']]);
  expect(hall.reply).toBeNull();
  for (const [name, length, hop] of [['letter','/25','203.0.113.26'],['outer','/24','203.0.113.6'],
    ['away','/0','203.0.113.14']] as const) {
    const packet = tribunalPackets[name];
    expect(selectFib(hall.fib, packet)).toMatchObject({
      outcome:'selected', prefix:expect.stringMatching(length+'$'), immediate:hop,
    });
    answers(2, packet.destination+' '+length+' via '+hop);
  }
  expect(selectFib(wide.fib, tribunalPackets.letter)).toMatchObject({
    outcome:'selected',prefix:'198.51.100.0/24',immediate:'203.0.113.6',
  });
  answers(2, 'AD 1', 'eBGP offer at 20', 'OSPF offer at 110', 'uses the /24 via 203.0.113.6', 'matching response');
});

it('WS03 accounts for both shortest routes after loss of C-B', () => {
  const {routers, root, links} = ospfProfiles.web.topology;
  expect(links).toEqual({AB:10, AC:5, CB:3, BD:1, CD:9, DE:4, CE:2});
  const {CB, ...after} = links;
  expect(CB).toBe(3);
  expect(runOspfSpf({routers,root,links})).toMatchObject({
    outcome:'observed',costs:{B:8,C:5,D:9,E:7}, paths:{D:['ACBD']}, firstHops:{D:['C']},
  });
  const result = runOspfSpf({routers,root,links:after});
  expect(result).toMatchObject({outcome:'observed',costs:{B:10,C:5,D:11,E:7}});
  if (result.outcome !== 'observed') throw Error(result.reason);
  expect(new Set(result.paths['D'])).toEqual(new Set(['ABD','ACED']));
  expect(new Set(result.firstHops['D'])).toEqual(new Set(['B','C']));
  answers(3, 'B costs 8, C costs 5, D costs 9 and E costs 7', 'A-C-B-D costs 5 + 3 + 1 = 9',
    'B costs 10, C costs 5, D costs 11 and E costs 7','A-B-D costs 10 + 1 = 11',
    'A-C-E-D costs 5 + 2 + 4 = 11','B or C first','cost to D rises by 2');
});

it('WS04 keeps the feasible successor and rejects equality to the old FD', () => {
  for (const topology of ['N','equalRD'] as const) {
    const report = runEigrpTopology(eigrpProfiles.pass.topologies[topology]);
    expect(report).toMatchObject({outcome:'observed',fd:30,installed:['X','Y'],rows:[
      {via:'X',rd:20,cd:30}, {via:'Y',rd:25,cd:40},
      {via:'Z',rd:topology==='N'?35:30,cd:topology==='N'?45:41,passes:false},
    ]});
    expect(runEigrpTrial('pass',passStart('Link-State',topology),{
      type:'predict-detour', roles:{X:'successor',Y:'feasible-backup',Z:'fails-feasibility'},
      variance2:['X','Y'], afterXLoss:'Y', query:false,
    }).outcome).toBe('accepted');
  }
  answers(4, '20 + 10 = 30', '25 + 15 = 40', '35 + 10 = 45', 'X and Y share', 'Y takes over without a query',
    '30 + 11 = 41', 'RD 30 equals FD 30', 'cannot prove a loop');
});

it('WS05 replays both votes and leaves forwarding unverified', () => {
  const council = treatyStart();
  expect(council.paths).toMatchObject([
    {id:'P',localPref:100,asPath:[64497,64498]}, {id:'Q',localPref:200,asPath:[64499,64510,64498]},
  ]);
  for (const [type,path,decisive] of [['choose','Q','localPref'],['remove-treaty','P','asLength']] as const) {
    expect(runBgpTrial('council',council,{type,path,decisive})).toMatchObject({
      outcome:'accepted',residual:{selected:path,decision:decisive,forwardingTested:false},
    });
  }
  answers(5, 'Q wins by LOCAL_PREF, 200 over 100', 'P wins with 64497 64498', '64499 64510 64498',
    'AS 64498 as origin','no travel time');
});

it('WS06 preserves 128 bits, splits the two /64s and rejects double compression', () => {
  for (const [raw,canonical,network] of [
    ['2001:0DB8:0000:0000:0001:0000:0000:0001','2001:db8::1:0:0:1','2001:db8::/64'],
    ['2001:0DB8:0000:0001:0001:0001:0001:0001','2001:db8:0:1:1:1:1:1','2001:db8:0:1::/64'],
  ] as const) {
    expect(parseIpv6Address(raw)).toMatchObject({outcome:'accepted',address:canonical});
    expect(parseIpv6Prefix(raw+'/64','interface')).toMatchObject({outcome:'accepted',network});
    answers(6,canonical,network);
  }
  expect(parseIpv6Address('2001:db8::1::1')).toMatchObject({outcome:'rejected',reason:'multiple-compression'});
  answers(6, 'Fields 3-4 and 6-7', 'Shorten the first run', '2001:db8::1::1', 'Reject that spelling');
});
