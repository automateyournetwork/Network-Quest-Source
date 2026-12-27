// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { eigrpProfiles, metricStart, queryStart, runEigrpTopology, runEigrpTrial,
  type EigrpAction, type EigrpEvent } from '../../domain/network/eigrp.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import { altitudeCord } from './pass-practice.ts';
import { practiceButton } from './practice.ts';

const heading = 'Optional engineer practice · IPv4 · AS 11 · No O11 credit';
const schedules = {
  soon:queryStart(4,35), lost:queryStart(4,'unreachable'), late:queryStart(150,35),
  pending:queryStart(180,null), silent:queryStart(182,null),
};
type Query = Extract<EigrpAction,{ type:'step-query' }>;
function ask(when: keyof typeof schedules, state: Query['prediction']['state']) {
  const via = state.startsWith('passive') ? 'Z' : null;
  return runEigrpTrial('pass',schedules[when],{ type:'step-query',remove:'Y',thenLose:'X',prediction:{ state,via } });
}

function timing(events: readonly EigrpEvent[]) {
  const lines: string[] = [];
  for (const e of events) {
    const at = e.t + ' s · ';
    switch (e.type) {
      case 'link.removed': lines.push(at + 'Remove ' + e.via + '. X still carries N.'); break;
      case 'link.lost': lines.push(at + 'Lose ' + e.via + '.'); break;
      case 'candidate.blocked': lines.push(at + e.via + ' cannot take over immediately. RD ' + e.rd + ' ≥ FD ' + e.fd + '.'); break;
      case 'route.active': lines.push(at + 'N goes active. R11 has no installed path.'); break;
      case 'query.sent': lines.push(at + e.from + ' queries ' + e.to + '.'); break;
      case 'query.acknowledged': lines.push(at + e.from + ' acknowledges receipt. A route reply is still due.'); break;
      case 'sia-query.sent': lines.push(at + 'R11 asks ' + e.to + ' for progress (SIA Query).'); break;
      case 'sia-query.acknowledged': lines.push(at + 'Transport acknowledgement only. No progress report.'); break;
      case 'reply.received': lines.push(at + e.from + ' replies with ' + e.rd + '.'); break;
      case 'route.passive': lines.push(at + 'All replies in. N returns to passive via ' + e.via + ' with a new FD ' + e.fd + '.'); break;
      case 'route.withdrawn': lines.push(at + 'No path after all replies. N is withdrawn.'); break;
      case 'active.limit': lines.push(at + 'Active interval ends. N still awaits ' + e.pending.join(', ') + '.'); break;
      case 'route.sia': lines.push(at + 'N is stuck in active at ' + e.at + ', awaiting ' + e.awaiting + '.'); break;
    }
  }
  return lines;
}

// These desks have no campaign host, active choice or fieldwork submission.
export function station(ctx: GateContext, opener: HTMLElement, place: 'query' | 'sia' | 'compass' | 'abacus') {
  const { doc } = ctx;
  const p = (words: string) => paragraph(doc,words);
  const again = (label: string) => hallButton(doc,label,() => station(ctx,opener,place));
  const clock = p('Authored virtual seconds · Active limit 180 s after losing X. Acknowledgements confirm receipt only. No timer extension or neighbour reset in this exercise.');
  if (place === 'sia') {
    const trace = ask('silent','sia');
    desk(ctx,opener,'SIA the sloth',heading,[clock,p('A silent peer leaves a route stuck in active at the waiting router. We cannot see inside the neighbour.'),
      replay(doc,timing(trace.events),'Read the silent trace')]);
    return;
  }
  if (place === 'query') {
    const title = 'Query the quokka';
    desk(ctx,opener,title,heading,[clock,p('Y is absent. Lose X at 1 s. Z remains with report 35, link 10 and historical FD 30 at R11. Query Z before using it. A complete reply can establish a new distance.')],{
      prompt:'Pick a reply schedule. What happens to N at the stop?',
      fields:[question('reply','Stop and reply',['soon','4 s · report 35'],['lost','4 s · unreachable'],
        ['late','150 s · report 35'],['pending','180 s · silence'],['silent','182 s · silence']),
        question('state','State at R11',['passive-without-query','Use Z immediately'],['passive-after-ack','Use Z on acknowledgement'],
          ['passive-after-reply','Passive via Z after all replies'],['active','Active, still waiting'],
          ['withdrawn','Withdrawn'],['sia','Active with stuck diagnosis'])],
      sendLabel:'Send the query',onSend:a => {
        const when = a['reply'] as keyof typeof schedules;
        const trace = ask(when,a['state'] as Query['prediction']['state']);
        if (trace.outcome === 'authoring-error') { ctx.error(() => station(ctx,opener,place)); return; }
        const lines = timing(trace.events);
        const ridge = ctx.stage.querySelector<HTMLElement>('.nq-pass');
        for (const [key,type] of [['queries','query.sent'],['replies','reply.received']] as const) {
          if (ridge) ridge.dataset[key] = String(Number(ridge.dataset[key] ?? 0) + trace.events.filter(e => e.type === type).length);
        }
        if (ridge) ridge.dataset['answered'] = String(trace.events.some(e => e.type === 'reply.received'));
        if (trace.residual['route'] === 'active' && !trace.residual['diagnosis']) {
          lines.push(schedules[when].stopAt + ' s · Still active. The limit has not passed.');
        }
        desk(ctx,opener,title,heading,[p(trace.outcome === 'accepted' ? 'Prediction confirmed.' :
          'Check the reply. Only a route reply resolves the query. Check the stop against the limit.'),
        again('Try another reply'),table(doc,'Query trace',['Time','What changed'],lines.map(line => line.split(' · ',2)))]);
      },
    });
    return;
  }
  if (place === 'compass') {
    const variants = eigrpProfiles.pass.topologies;
    const rows: string[][] = [];
    for (const input of [variants.N,variants.equalRD,variants.outside]) {
      const result = runEigrpTopology(input);
      if (result.outcome !== 'observed') { ctx.error(() => station(ctx,opener,place)); return; }
      const z = result.rows.find(row => row.via === 'Z')!;
      rows.push([z.rd + ' + ' + z.link + ' = ' + z.cd, z.rd + (z.passes ? ' < ' : ' ≥ ') + result.fd,
        result.installed.includes(z.via) ? 'Installed' : !z.passes ? 'Fails feasibility' : 'Feasible but outside ' + result.window]);
    }
    desk(ctx,opener,'The Twin Compass of DUAL',heading,[practiceButton(ctx, opener, 'W11', altitudeCord),
      p('Hold X and Y still. Turn the needles for Z. The first tests the report. The second tests the total for sharing at variance 2.'),
      table(doc,'Three illustrative reports from Z',['RD + link','RD vs FD','Sharing'],rows),
      p('An equal report fails. A low report over an expensive link can qualify as a backup yet miss the sharing window. We avoid ties at the window limit.')]);
    return;
  }
  const title = 'Eddie’s abacus', mode = runEigrpTrial('metric',metricStart(),{ type:'read-widths' }).events[0];
  if (mode?.type !== 'modes.compared') { ctx.error(() => station(ctx,opener,place)); return; }
  desk(ctx,opener,title,heading,[p('Classic · ' + mode.classic.bits + '-bit. Wide · ' + mode.wide.bits +
    '-bit in named mode with routing table scaling. Wide arithmetic is outside this exercise.'),
    p('Three hops at 1 Gb/s, each with 10 µs outbound delay. Default K1 and K3 are 1. The other classic weights are zero.'),
    p('Multiply by 256 after adding 10⁷ divided by minimum bandwidth in kb/s to the total delay in tens of microseconds.')],{
    prompt:'Choose a classic total or the pair of scaled terms.',
    fields:[question('metric','Classic metric',['10240','10,240'],['2560768','2,560,768'],['3328','3,328'],['parts','2,560 + 768'])],
    sendLabel:'Weigh the route',onSend:a => {
      const submitted = a['metric'] === 'parts' ? { scaledBandwidth:2560,scaledDelay:768 } : { value:Number(a['metric']) };
      const trial = runEigrpTrial('metric',metricStart(),{ type:'calculate-classic',submitted:{ ...submitted,unit:'classic' } });
      const [path,terms,metric] = trial.events;
      if (path?.type !== 'path.measured' || terms?.type !== 'terms.scaled' || metric?.type !== 'classic.shown') {
        ctx.error(() => station(ctx,opener,place)); return;
      }
      const format = (n: number) => n.toLocaleString('en-US');
      desk(ctx,opener,title,heading,[p(trial.outcome === 'accepted' ? 'Classic metric confirmed.' : 'Check your units.'),
        p(format(path.minKbps) + ' kb/s gives ' + terms.inverseBandwidth + ' inverse bandwidth units. ' + path.sumUs +
          ' µs gives ' + path.ticks10Us + ' delay ticks. Scale both by ' + terms.scale + '.'),
        p(format(terms.scaledBandwidth) + ' + ' + format(terms.scaledDelay) + ' = ' + format(metric.value)),again('Try again')]);
    },
  });
}
