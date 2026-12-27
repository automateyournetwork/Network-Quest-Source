// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bgpCouncil, phoenixStart, runBgpTrial } from '../../domain/network/bgp.ts';
import { desk, question, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph } from './hall-reader.ts';
import { debates, mirrors, west } from './parliament-debate.ts';
import { parliamentDebate } from './parliament-practice.ts';
import { practiceButton } from './practice.ts';
import { ballot, charter, offers, originTable, trail, validation } from './parliament-reader.ts';

const heading = 'Optional · IPv4 · VRF default · Untimed · No field credit';
const feedback = (right: boolean) => right ? 'Prediction matched. ' : 'Check your prediction. ';

export function debate(ctx: GateContext, opener: HTMLElement, preston: boolean) {
  const { doc } = ctx;
  const index = () => debate(ctx,opener,preston);
  const parts: HTMLElement[] = [paragraph(doc,preston
    ? 'Preston sends routes out from AS 64499. Try one ordinary insertion, then three extra copies. Predict the receiving kingdom’s choice.'
    : 'Take any stair. Compare the same destination on two routes. A tie sends you up a step. A skipped test gives neither side a vote.')];
  if (!preston) parts.unshift(practiceButton(ctx,opener,'W14',parliamentDebate));
  for (const [i,d] of debates.entries()) {
    if (!preston || 'exporter' in d.initial) parts.push(hallButton(doc,(i + 1) + ' · ' + d.title,() => round(i)));
  }
  desk(ctx,opener,'Parliament debate',heading,parts);

  function round(i: number) {
    const { title,initial } = debates[i]!;
    const { paths,policy,incumbent } = initial;
    const retry = () => round(i);
    const details = offers(doc,paths,true);
    const policyNote = policy === 'treaty' ? 'The treaty sets LOCAL_PREF 200 on imports through AS 64499.'
      : policy === 'tagged-treaty' ? 'Only the receiving rule for community 64499:14 sets LOCAL_PREF 200.'
      : 'Default LOCAL_PREF 100. No community rule here.';
    details.unshift(paragraph(doc,'Seated route · ' + (incumbent ?? 'none') + '. ' + policyNote));
    for (const p of paths) {
      if (p.communities.length) details.unshift(paragraph(doc,p.id + ' carries community ' + p.communities[0] + '. A community is a tag a policy may use.'));
    }
    if ('exporter' in initial) details.unshift(paragraph(doc,'Preston advertises ' + initial.learned.join(' ')
      + ' with one ordinary copy of AS ' + initial.exporter + ' and ' + initial.additionalCopies + ' extra.'));
    desk(ctx,opener,title,heading,details,ballot(paths,'Check this vote','Which comparison settles the debate?',(path,decisive) => {
      const result = runBgpTrial('council',initial,{ type:'exporter' in initial ? 'compare-export' : 'choose',path,decisive });
      if (result.outcome === 'authoring-error' || result.residual.credit === 'core-evidence') { ctx.error(retry); return; }
      const notes = [paragraph(doc,feedback(result.outcome === 'accepted') + result.residual['selected'] + ' takes the floor.')];
      for (const e of result.events) {
        if (e.type === 'community.read') notes.push(paragraph(doc,'Community ' + e['tag'] + (e['matched'] ? ' matched' : ' had no matching rule')
          + '. LOCAL_PREF ' + e['localPref'] + '.'));
        if (e.type === 'export.observed') notes.push(paragraph(doc,'A receives ' + (e['sequence'] as number[]).join(' ')
          + '. Prepending can influence a neighbour’s choice. Their policy still decides.'));
        if (e.type === 'eligibility.checked' && !e['reachable']) notes.push(paragraph(doc,e['path'] + ' has an unreachable next hop.'));
        if (e.type === 'origin.recorded' && e['state'] === 'Invalid') notes.push(paragraph(doc,e['path'] + ' · AS '
          + e['originAs'] + ' is Invalid for this prefix. Here the Phoenix only records validity. No origin filter is active.'));
      }
      const report = [...notes,hallButton(doc,'Try again',retry)];
      if (i + 1 < debates.length) report.push(hallButton(doc,'Next debate',() => round(i + 1)));
      desk(ctx,opener,title,heading,[...report,hallButton(doc,'Choose a debate',index),...trail(doc,result,paths)]);
    },true));
  }
}

export function mirror(ctx: GateContext,opener: HTMLElement) {
  const { doc } = ctx;
  const retry = () => mirror(ctx,opener);
  desk(ctx,opener,'Reflection screen',heading,[
    paragraph(doc,'A route reflector can share a selected internal BGP route without a full mesh. L and M are clients. N and T are non-clients. The reflector’s cluster ID is 192.0.2.40.'),
    ...mirrors.map(({ title,initial }) => hallButton(doc,title,() => {
      const result = runBgpTrial('reflector',initial,{ type:'inspect' });
      if (result.outcome !== 'observed') { ctx.error(retry); return; }
      const peers = result.residual['advertisedTo'] as string[];
      const lines = result.events.filter(e => e.type === 'route.reflected').map(e =>
        paragraph(doc,'To ' + e['to'] + ' · originator ' + e['originatorId'] + ' · cluster list ' + e['clusterList']));
      desk(ctx,opener,title,heading,[paragraph(doc,'iBGP · Best route to ' + bgpCouncil.prefix + ' from ' + initial.sender + '. '
        + (initial.clusterList.length ? 'The list contains our own cluster ID. Reject the loop.' : !initial.reflectionEnabled
          ? 'Reflection is off. Ordinary iBGP does not relay this internal offer to another internal peer.'
          : 'Reflect to ' + new Intl.ListFormat('en').format(peers) + (initial.sender === 'N'
            ? '. A non-client’s route goes to clients only.' : '. A client’s route goes to other clients and non-clients.'))),
      ...lines,hallButton(doc,'Try another reflection',retry)]);
    }))]);
}

export function crabs(ctx: GateContext,opener: HTMLElement) {
  const { doc } = ctx;
  const retry = () => crabs(ctx,opener);
  const choices = ['64503','64502','64501'];
  desk(ctx,opener,'Confederated Crabs',heading,[
    paragraph(doc,'The West crab (member AS 64501) hands East (member AS 64502) a route from AS 64498. East leaves the parasol to visit A. Outsiders see the confederation number 64503.'),
  ],{ prompt:'Which peer number appears on each side of the parasol?',
    fields:[question('member','West as seen by East',...choices),question('outside','East as seen by A',...choices)],
    sendLabel:'Lift the parasol',onSend:r => {
      const result = runBgpTrial('crabs',west,{ type:'identify-as',westSeenAtEast:Number(r['member']),eastSeenAtA:Number(r['outside']) });
      if (result.outcome === 'authoring-error') { ctx.error(retry); return; }
      desk(ctx,opener,'Confederated Crabs',heading,[paragraph(doc,feedback(result.outcome === 'accepted')
        + 'East sees member ' + result.residual['insidePeerAs'] + '. A sees confederation ' + result.residual['outsidePeerAs']
        + ' with AS_PATH ' + (result.residual['outsideSequence'] as number[]).join(' ') + '. Member numbers stay under the parasol.'),
      hallButton(doc,'Try again',retry)]);
    } });
}

export function phoenix(ctx: GateContext,opener: HTMLElement,earned: boolean) {
  const { doc } = ctx;
  const parts: HTMLElement[] = [paragraph(doc,charter),paragraph(doc,validation)];
  if (earned) {
    const result = runBgpTrial('phoenix',phoenixStart(),{ type:'inspect' });
    if (result.outcome !== 'observed') { ctx.error(() => phoenix(ctx,opener,earned)); return; }
    parts.unshift(paragraph(doc,'The Border Guardian Phoenix joins you. Inspect the supplied records again here or read the same evidence in Parliament.'));
    parts.push(originTable(doc,result));
  } else parts.push(paragraph(doc,'Bring all four claims to the lectern. I’ll travel with you once Parliament settles the vote.'));
  desk(ctx,opener,'The origin charter',heading,parts);
}
