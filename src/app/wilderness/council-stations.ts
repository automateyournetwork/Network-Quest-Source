// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { areaStart, councilRestart, councilStart, externalStart, runAreaTrial,
  type AreaKind, type AreaResult } from '../../domain/network/areas.ts';
import { areaGuide, ballot, eventText, feedback, minutes, readings, roster, seatGuide, stubCards } from './council-records.ts';
import { inspectCouncil, type CouncilVisit } from './council-visit.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { electionTrace, seatsInWaiting } from './council-practice.ts';
import { practiceButton } from './practice.ts';

const practice = 'Untimed practice · IPv4 · VRF default · No objective credit';
const fault = 'The instrument could not read this example. Your fieldwork is unchanged.';
type Accord = CouncilVisit['accord'];

// Unsigned explorers can inspect the new arrival and try the independent
// restart. Stepping past the inspection uses the real signed Council lab.
function easel(ctx: GateContext, opener: HTMLElement, accord: Accord) {
  const { doc } = ctx, title = 'Seats in waiting';
  const broken = () => desk(ctx,opener,title,practice,[paragraph(doc,fault)]);
  function restart() {
    desk(ctx,opener,title,practice,[paragraph(doc,'Everyone restarts together this time. Both seats are empty.'),roster(doc)],{
      prompt:'Who holds the seats after a fresh election?', fields:ballot(42,'All five start together'),
      sendLabel:'Test the restart',onSend:a => {
        const trial = runAreaTrial('council',councilRestart(),{ type:'predict-roles',by:'name',atS:[42],
          drThenBdr:[[a['dr42']!,a['bdr42']!]] });
        if (trial.outcome === 'authoring-error') return broken();
        desk(ctx,opener,title,practice,[paragraph(doc,trial.outcome === 'accepted' ? 'Prediction confirmed. Bruno arrived in time.'
          : feedback(trial.reason)),hallButton(doc,'Try again',restart),minutes(doc,trial)]);
      },
    });
  }
  const trial = accord ? electionTrace(accord) : inspectCouncil();
  if (trial.outcome !== 'observed') return broken();
  const events = trial.events.filter(e => e.type !== 'card.read');
  const initial = events.findIndex(e => e.type === 'election.settled');
  const joined = events.findIndex((e,i) => i > initial && e.type === 'election.settled');
  const vacant = events.findIndex(e => e.type === 'inactivity.expired');
  if (initial < 0 || joined < 0 || accord && vacant < 0) return broken();

  function show(i: number) {
    const controls = doc.createElement('div');
    const jump = (name: string, at: number) => hallButton(doc,name,() => show(at));
    if (i < joined) controls.append(jump('Admit Bruno',joined));
    if (i >= joined && i < vacant) controls.append(jump('Wait for the vacancy',vacant));
    if (i > 0) controls.append(jump('Previous event',i-1));
    if (i < events.length-1) controls.append(jump('Next event',i+1),jump('Skip to last event',events.length-1));
    controls.append(jump('Replay the entrance',initial),hallButton(doc,'Restart all five',restart));
    const sample = accord ? runAreaTrial('council',councilStart(accord),{ type:'step',count:i+1 }) : null;
    const parts: HTMLElement[] = [practiceButton(ctx, opener, 'W10', seatsInWaiting), paragraph(doc,eventText(events[i]!)),controls];
    if (sample) parts.push(paragraph(doc,'DR · ' + (sample.residual.dr ?? 'empty') + ' · Backup · ' + (sample.residual.bdr ?? 'empty')));
    else parts.push(paragraph(doc,'Unsigned · The inspection ends after Bruno arrives. Practice follows both vacancies on a separate copy. Sign either accord at W09 for the Council’s election.'));
    desk(ctx,opener,title,practice,[...parts,paragraph(doc,seatGuide),roster(doc)]);
  }
  show(initial);
}

function toll(ctx: GateContext, opener: HTMLElement, mode?: 'E1' | 'E2', trial?: AreaResult) {
  const { doc } = ctx, title = 'External toll ramp';
  const parts: HTMLElement[] = [paragraph(doc,'Two equally preferred ASBRs advertise 198.51.100.0/24 with zero forwarding addresses. East redistributes RIP with this Cisco profile’s default seed of 20. West sets 23. The internal costs to reach them are 8 and 2.'),
    paragraph(doc,'E1 adds the internal cost to the seed. E2 compares seeds first and breaks ties by internal cost.')];
  if (trial) {
    const result = trial.events.find(e => e.type === 'external.compared');
    if (!result) parts.push(paragraph(doc,fault));
    else parts.push(paragraph(doc,(trial.outcome === 'accepted' ? 'Prediction confirmed.' : feedback(trial.reason)) +
      ' ' + mode + ' · ' + result.via + ' wins at ' + result.metric + '.'),
      table(doc,'Council · ' + mode,['Exit','Internal cost','Metric'],result.candidates.map(c => [c.via,String(c.internal),String(c.metric)])));
  }
  for (const kind of ['E1','E2'] as const) parts.push(hallButton(doc,'Try ' + kind,() => toll(ctx,opener,kind)));
  desk(ctx,opener,title,practice,parts,mode && !trial ? {
    prompt:'Which exit wins for ' + mode + '?',fields:[question('via','Exit','East','West'),question('metric','Winning metric','20','23','25','28')],
    sendLabel:'Compare the exits',onSend:a => toll(ctx,opener,mode,runAreaTrial('external',externalStart(mode),{
      type:'compare-exits',via:a['via'] === 'West' ? 'West' : 'East',metric:Number(a['metric']) })),
  } : undefined);
}

function sluice(ctx: GateContext, opener: HTMLElement, accord: Accord, kind?: AreaKind, clear = false) {
  const { doc } = ctx;
  const parts: HTMLElement[] = [paragraph(doc,areaGuide),
    paragraph(doc,'Nessa carries a type 7 external inside a not-so-stubby area (NSSA). Here the map imports network summaries. The elected translator Abraham has a reachable forwarding address for her installed route. His own type 7 default stays inside.')];
  if (accord) {
    const sample = (name: string, area: AreaKind, clear = false) => hallButton(doc,name,() => sluice(ctx,opener,accord,area,clear));
    parts.push(sample('Normal','normal'),sample('Stub','stub'),sample('Totally stubby','totally-stubby'),
      sample('NSSA','NSSA'),sample('Clear the P-bit','NSSA',true));
    if (kind) {
      // Compare a single ordinary map proposal across all boundaries.
      const start = areaStart(accord,kind);
      const initial = clear ? { ...start,eligibility:{ ...start.eligibility,pBit:false } } : start;
      const trial = runAreaTrial('area',initial,{ type:'place-routes',keep:stubCards.filter(k => k !== 'stub-exit'),
        default:null,...(kind === 'NSSA' && { exportAs:null }) });
      if (trial.outcome === 'authoring-error') parts.push(paragraph(doc,fault));
      else parts.push(paragraph(doc,kind + ' · Zero proposes types 1 through 5 with no default or translation. ' +
        (trial.outcome === 'accepted' ? 'The normal map fits.' : 'The proposal fails. Compare the actual map below.')),
        minutes(doc,trial));
    }
  } else parts.push(paragraph(doc,'Unsigned · Sign either accord at W09 to compare Abraham’s maps.'));
  desk(ctx,opener,'Nessa’s sluice',practice,parts);
}

export function station(ctx: GateContext, opener: HTMLElement, place: 'easel' | 'conch' | 'toll' | 'nessa', accord: Accord) {
  switch (place) {
    case 'easel': return easel(ctx,opener,accord);
    case 'nessa': return sluice(ctx,opener,accord);
    case 'toll': return toll(ctx,opener);
    case 'conch': return desk(ctx,opener,'Election conch',practice,[paragraph(ctx.doc,seatGuide),
      paragraph(ctx.doc,'R1 can stay 2-Way with another ordinary router. The backup already has full adjacencies.'),
      ...readings(ctx.doc,inspectCouncil()),roster(ctx.doc)]);
  }
}
