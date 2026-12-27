// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { costStart, ospfProfiles, pairStart, routerIdStart, runOspfTrial, webStart,
  type OspfResult } from '../../domain/network/ospf.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { feedback, forecastForm } from './observatory-reader.ts';
import { adjacencyList, eventText, fold, log, routes, webDiagram } from './observatory-web.ts';
import { silverThread } from './observatory-practice.ts';
import { practiceButton } from './practice.ts';

const practice = 'Untimed practice · No objective credit';
const unavailable = 'The instrument needs repair. Your fieldwork is unchanged.';
const title = 'Silver thread';

// The orrery has its own repaired web and no campaign handle. Take stops
// directly from the ordered model, including events in the same second.
function rehearse(ctx: GateContext, opener: HTMLElement) {
  const { doc } = ctx;
  const edit = { 'C.area': ospfProfiles.web.topology.area };
  const step = (count: number) => runOspfTrial('web',webStart(),{ type:'step',edit,count });
  let trial = step(1);
  while (trial.outcome === 'observed' && !trial.residual.finished) trial = step(trial.events.length + 1);
  const end = trial.events.length, breakAt = trial.events.findIndex(e => e.type === 'observation.stale') + 1;
  const first = trial.events.find(e => e.type === 'spf.installed');
  const fault = () => desk(ctx,opener,title,practice,[paragraph(doc,unavailable)]);
  if (trial.outcome !== 'observed' || !first || !breakAt) return fault();
  const { A: _root, ...costs } = first.costs;
  const before = { costs,pathsToD:first.paths['D']! };
  function challenge() {
    const forecast = forecastForm(doc,input => {
      const result = runOspfTrial('web',webStart(),input);
      const after = result.events.find(e => e.type === 'spf.installed' && e.revision === 2);
      if (after?.type !== 'spf.installed' || result.outcome === 'authoring-error') return fault();
      desk(ctx,opener,title,practice,[
        paragraph(doc,result.outcome === 'accepted' ? 'Prediction confirmed. Both branches carry the same cost.'
          : 'Check your prediction. ' + feedback(result.reason)),
        hallButton(doc,'Try again',challenge),hallButton(doc,'Replay the thread',() => show(1)),
        webDiagram(doc,result,true),routes(doc,after),log(doc,result),
      ]);
    },before);
    const broken = step(breakAt);
    desk(ctx,opener,title,practice,[paragraph(doc,'C–B has snapped. Start again at A with cost zero.'),
      webDiagram(doc,broken),adjacencyList(doc,broken),forecast]);
  }
  function show(n: number) {
    const sample = step(n);
    if (sample.outcome !== 'observed') return fault();
    const e = sample.events.at(-1)!;
    const jump = (label: string, index: number) => hallButton(doc,label,() => show(index));
    const controls = doc.createElement('div');
    if (n > 1) controls.append(jump('Previous event',n-1));
    if (n < end) controls.append(jump('Next event',n+1),jump('Skip to last event',end));
    if (n < breakAt) controls.append(jump('Jump to the break',breakAt));
    if (n > 1) controls.append(jump('Replay the thread',1));
    controls.append(hallButton(doc,'Rebuild from A',challenge));
    desk(ctx,opener,title,practice,[practiceButton(ctx, opener, 'W09', silverThread), paragraph(doc,n + ' of ' + end + ' · ' + e.atS + ' s · ' + eventText(e)),controls,
      webDiagram(doc,sample),paragraph(doc,'Watch the thick strands move as cheaper paths replace tentative ones. A cross marks an unavailable strand.'),
      fold(doc,'Read the links as a list',adjacencyList(doc,sample)),log(doc,sample)]);
  }
  show(1);
}

const choices = [
  ['Matching pair',{}], ['Different area',{ 'N.area':2 }], ['Different subnet',{ 'N.ip':'10.9.2.2/24' }],
  ['Different mask',{ 'N.ip':'10.9.1.2/25' }], ['Hello every 5 s',{ 'N.helloS':5 }], ['Dead after 45 s',{ 'N.deadS':45 }],
  ['Authentication enabled',{ 'N.authProfile':'enabled' }], ['Stub flag mismatch',{ 'N.externalCapability':false }],
  ['N advertises 9,000 bytes',{ 'N.mtuB':9000 }], ['M advertises 9,000 bytes',{ 'M.mtuB':9000 }],
  ['Two ordinary neighbours',{}, { dr:'X' }], ['One-way Hello',{}, { helloListsObserver:false }],
] as const;

function balcony(ctx: GateContext, opener: HTMLElement, trial?: OspfResult, change = '') {
  const { doc } = ctx, { M,N } = ospfProfiles.pair.topology;
  const content: HTMLElement[] = [paragraph(doc,'“Surely every pair reaches Full,” says a very confident egg. Test its prediction on a separate broadcast LAN.'),
    paragraph(doc,'M ' + M.ip + ' and N ' + N.ip + ' · Area ' + M.area + ' · Hello ' + M.helloS + ' s · Dead ' + M.deadS +
      ' s · MTU ' + M.mtuB + ' bytes · Authentication off. M is designated and Y is backup unless X replaces M. Each test starts fresh.')];
  if (trial) {
    const { localView,peerView,pairSynchronized } = trial.residual;
    content.unshift(paragraph(doc,trial.outcome === 'authoring-error' ? unavailable :
      change + ' · M ' + localView + ' · N ' + peerView + ' · ' + (pairSynchronized ? 'Databases synchronized.' : 'No synchronization for this pair.')),
      log(doc,trial));
    if (localView === 'ExStart' && peerView === 'Exchange') content.push(hallButton(doc,'Match N to M',() => {
      const initial = { ...pairStart(), replace:{ 'N.mtuB':9000 },start:localView,peer:peerView,lastDrop:'dd-mtu-too-large' };
      balcony(ctx,opener,runOspfTrial('pair',initial,{ type:'repair-pair',edit:{ 'N.mtuB':M.mtuB },restartPair:true }),'Restart');
    }));
  }
  content.push(paragraph(doc,'Compare subnet, mask, timers, authentication and area options in Hellos. A larger advertised MTU can stop the later Database Description exchange. No override here. Ordinary neighbours can stay 2-Way.'));
  for (const [label,replace,other] of choices) content.push(hallButton(doc,label,() => {
    const sample = runOspfTrial('pair',{ ...pairStart(),replace,...other },{ type:'test-pair',predictLocal:'Full',reason:null });
    balcony(ctx,opener,sample,label);
  }));
  desk(ctx,opener,'Osprey’s balcony','Engineer station · M observes N · IPv4 · default VRF',content);
}

function roost(ctx: GateContext, opener: HTMLElement, mode: 'manual' | 'loopback' | 'active' = 'loopback', result?: OspfResult) {
  const { doc } = ctx, initial = routerIdStart();
  const setup = { ...initial,manual:mode === 'manual' ? '10.0.0.1' : null,activeLoopbacks:mode === 'active' ? [] : initial.activeLoopbacks };
  const observation = result?.events.find(e => e.type === 'router-id.selected');
  const list = (items: string[]) => items.join(', ') || 'None';
  const readings = [
    paragraph(doc,'At process start this Cisco profile prefers a manual ID, then the highest active loopback, then the highest active interface.'),
    table(doc,'Router M · IPv4',['Manual','Active loopbacks','Interfaces'],[[setup.manual ?? 'None',list(setup.activeLoopbacks),
      'Active · ' + list(setup.activeInterfaces) + '\nInactive · ' + list(setup.inactiveInterfaces)]]),
    hallButton(doc,'Set a manual ID',() => roost(ctx,opener,'manual')),
    hallButton(doc,'Use loopbacks',() => roost(ctx,opener)),
    hallButton(doc,'Remove loopbacks and manual ID',() => roost(ctx,opener,'active')),
  ];
  if (result) readings.unshift(paragraph(doc,observation ? (result.outcome === 'accepted' ? 'Prediction confirmed.' :
    'Check your prediction.') + ' Selected ' + observation.rid + ' from ' + observation.source + '.' : unavailable),
    hallButton(doc,'Try again',() => roost(ctx,opener,mode)));
  desk(ctx,opener,'Router name roost',practice,readings,result ? undefined : {
    prompt:'Which router ID will M choose?',sendLabel:'Start the process',
    fields:[question('rid','Select an address',...setup.manual ? [setup.manual] : [],...setup.activeLoopbacks,...setup.activeInterfaces,...setup.inactiveInterfaces)],
    onSend: a => roost(ctx,opener,mode,runOspfTrial('router-id',setup,{ type:'select-id',rid:a['rid']! })),
  });
}

function prism(ctx: GateContext, opener: HTMLElement) {
  const { doc } = ctx, costs = (pair: string) => {
    const [Gi1,Te1] = pair.split(',').map(Number);
    return { Gi1:Gi1!,Te1:Te1! };
  };
  const pair = (id: string, label: string) => question(id,label,['1,1','1 and 1'],['100,10','100 and 10'],['0,0','0 and 0']);
  desk(ctx,opener,'Bandwidth prism',practice,[
    paragraph(doc,'The harp has configured costs. Here Cisco IOS XE chooses automatically. Divide reference bandwidth by interface bandwidth in the same units, with a minimum cost of 1.'),
  ],{
    prompt:'Compare 1 Gb/s (1000 Mb/s) then 10 Gb/s (10000 Mb/s).',sendLabel:'Turn the prism',
    fields:[pair('before','Cisco default · 100 Mb/s'),pair('after','Configured reference · 100000 Mb/s')],
    onSend(a) {
      const result = runOspfTrial('cost',costStart(),{ type:'compare-costs',keys:'interface',
        before:costs(a['before']!),after:costs(a['after']!) });
      const rows = result.events.filter(e => e.type === 'automatic.costs')
        .map(e => [String(e.referenceMbps),String(e.costs['Gi1']),String(e.costs['Te1'])]);
      desk(ctx,opener,'Bandwidth prism',practice,[
        paragraph(doc,!rows.length ? unavailable : (result.outcome === 'accepted' ? 'Prediction confirmed.' : 'Check your prediction.') +
          ' Both hit the minimum at the default. The higher reference distinguishes them.'),
        table(doc,'Automatic costs',['Reference Mb/s','1 Gb/s','10 Gb/s'],rows),hallButton(doc,'Try again',() => prism(ctx,opener))]);
    },
  });
}

export const instruments = { orrery:rehearse,osprey:balcony,roost,prism };
