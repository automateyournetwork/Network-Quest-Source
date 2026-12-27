// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { bgpCouncil, phoenixStart, treatyStart, type BgpPath, type BgpResult,
  type OriginState } from '../../domain/network/bgp.ts';
import type { Prediction } from '../../ui/wilderness/console.ts';
import { fold } from './bazaar-reader.ts';
import { desk, question, replay, type GateContext } from './gatehouse-reader.ts';
import { hallButton, paragraph, table } from './hall-reader.ts';
import type { ParliamentAction, ParliamentVisit } from './parliament-visit.ts';

type State = ParliamentVisit['state'];
type Attribute = typeof bgpCouncil.decisionOrder[number];
const drafts = new WeakMap<State,Map<string,string>>();
const { decisionOrder,prefix,timeS,localAS,vendor,readOnlyCard } = bgpCouncil;
const title = 'The Long Way Is the Right Way';
const treaty = treatyStart(), worksheet = phoenixStart();
const names: Record<Attribute,string> = {
  reachable:'Reachable next hop',weight:'Weight',localPref:'LOCAL_PREF',localOrigin:'Local origination',
  asLength:'AS_PATH length',origin:'ORIGIN',med:'MED',external:'External over internal',igpCost:'IGP cost',
  oldest:'Oldest eBGP path',routerId:'BGP router ID',clusters:'Cluster list length',neighbor:'Neighbour address',
};
const rules: Record<Attribute,string> = {
  reachable:'Remove any route with an unreachable next hop.',
  weight:'Higher wins on this Cisco router alone.',
  localPref:'Higher wins within this autonomous system. Default 100.',
  localOrigin:'Prefer a route this router originated.',
  asLength:'Count the AS numbers in each sequence. Fewer wins.',
  origin:'Prefer IGP, then EGP, then incomplete. This describes how a route entered BGP.',
  med:'Prefer a lower multi-exit discriminator from the same neighbouring AS.',
  external:'Prefer a route learned across systems (eBGP) over one learned inside (iBGP).',
  igpCost:'Prefer lower interior routing cost to the next hop.',
  oldest:'Prefer the earlier arrival between external peers with different router IDs and an incumbent.',
  routerId:'Prefer the lower ID. Use the originator ID for a reflected route.',
  clusters:'When both routes were reflected, prefer fewer clusters.',
  neighbor:'Prefer the lower neighbour address. Compare octets as numbers.',
};
const skipped: Record<string,string> = {
  'different-neighbor-AS':'different neighbouring ASes',internal:'internal route',
  'no-incumbent':'no sitting route','same-router-id':'same router ID','no-reflectors':'no reflected pair',
};

function ruleBook(doc: Document) {
  return fold(doc,'Engineer view · the complete comparison order here',
    paragraph(doc,vendor + '. AIGP and multipath omitted. Compare two imported paths for one prefix. Step 10 has four tie-breakers.'),
    ...decisionOrder.map((name,i) => paragraph(doc,(i < 9 ? i + 1 : '10' + 'abcd'[i - 9]) + ' · ' + names[name] + '. ' + rules[name])));
}

export function offers(doc: Document, paths: BgpPath[], full = false) {
  const card = table(doc,readOnlyCard + ' · A in AS ' + localAS + ' · IPv4 · VRF default · ' + timeS + ' s · candidates',
    ['Path · next hop','Weight · LOCAL_PREF','AS_PATH · sequence'],paths.map(p => [
      p.id + ' · ' + p.nextHop + '\n' + (p.igpCost === null ? 'unreachable' : 'reachable'),
      p.weight + ' · ' + p.localPref,p.asPath.join(' ') || 'Empty · local']));
  const parts = [paragraph(doc,'Destination ' + prefix + '. Stop at the first difference that counts.'),card];
  if (full) {
    const more = table(doc,'Further attributes at A · same snapshot',['Path · source','ORIGIN · MED · IGP cost','Time received · IDs'],
      paths.map(p => [p.id + ' · ' + p.session + (p.neighbor ? ' from ' + p.neighbor : ''),
        p.origin + ' · ' + p.med + ' · ' + (p.igpCost ?? 'unreachable'),
        (p.receivedS === null ? 'Local' : p.receivedS + ' s') + ' · router ' + p.routerId
        + (p.originatorId ? '\nOriginator ' + p.originatorId + '\nClusters ' + p.clusterList.join(', ') : '')]));
    parts.push(more);
  }
  return [...parts,ruleBook(doc)];
}

export function ballot(paths: BgpPath[], submit: string, prompt: string,
  send: (path:string, decisive:string) => void, full = false): Prediction {
  const options = full ? decisionOrder : decisionOrder.slice(0,5);
  return { prompt,sendLabel:submit,fields:[
    question('path','Which path gets the floor?',...paths.map(p => p.id)),
    question('decisive','First deciding comparison',...options.map((attr): [string,string] => [attr,names[attr]])),
  ],onSend:r => send(r['path']!,r['decisive']!) };
}

// Both the visible comparison trail and its step-by-step reading stop
// at the same decision. Skips remain distinguishable from tied values.
export function trail(doc: Document, result: BgpResult, paths: BgpPath[]) {
  const list = doc.createElement('ol'), lines: string[] = [];
  list.className = 'nq-parliament-trail';
  list.setAttribute('role','list');
  list.setAttribute('aria-label','Comparison order');
  for (const e of result.events) {
    if (e.type !== 'comparison') continue;
    const attr = e['attribute'] as Attribute;
    const values = (e['values'] as (string | number | boolean)[]).map((value,i) =>
      paths[i]!.id + ' ' + (typeof value !== 'boolean' ? value : value ? 'yes' : 'no')).join(' · ');
    const resultLabel = e['result'] === 'decisive' ? result.residual['selected'] + ' wins'
      : e['result'] === 'tie' ? 'tie' : 'skip · ' + skipped[String(e['reason'])];
    const line = names[attr] + ' · ' + values + ' · ' + resultLabel;
    const item = doc.createElement('li');
    item.append(paragraph(doc,line));
    list.append(item);
    lines.push(line + '. ' + rules[attr]);
  }
  return [list,fold(doc,'Step through this decision',replay(doc,lines,'Read all comparisons'))];
}

const roa = worksheet.records[0]!;
export const charter = 'The Phoenix has one effective Route Origin Authorization (ROA) from the Resource Public Key Infrastructure (RPKI). '
  + roa.prefix + ' · maxLength ' + roa.maxLength + ' · AS ' + roa.asn + '.';
export const validation = 'Valid means a covering record allows both the prefix length and the origin AS. '
  + 'Covered with no match is Invalid. An uncovered prefix is NotFound. This checks who may originate a prefix, independently of the BGP ORIGIN attribute.';
const reasons: Record<string,string> = {
  authorized:'origin and length match','wrong-origin':'wrong origin AS','too-specific':'exceeds maxLength','uncovered':'uncovered prefix',
};
export function originTable(doc: Document,result: BgpResult) {
  return table(doc,'Origin check · Phoenix · IPv4 · supplied records',['Claim','Origin AS','State · evidence'],
    worksheet.routes.map(row => {
      const check = result.events.find(e => e.type === 'origin.checked' && e['route'] === row.id)!;
      return [row.prefix,String(row.originAs),check['state'] + ' · ' + reasons[String(check['reason'])]];
    }));
}

function failure(r: State['readings']) {
  if (r.origins) return 'Read each origin separately. An uncovered prefix has no record to contradict it.';
  return r.remove ? 'Without the sash the preferences tie. Count the AS numbers on each banner.'
    : 'Reachability and Weight tie. The higher LOCAL_PREF decides before AS_PATH length.';
}
export function caption({ phase,readings:r }: State) {
  switch (phase) {
    case 'ready': return 'A violet mantis guards the lectern. “Two roads, one speaking horn. Everyone wants to count flags first!” Use Lord Local Preference.';
    case 'choose': return 'The treaty raises LOCAL_PREF on offers from AS 64499. Which banner should Lord Local Preference raise?';
    case 'remove': return r.choose!.residual['selected'] + ' takes the floor. “Now try the vote without my sash,” says the mantis. “Just a rehearsal!”';
    case 'origins': return r.remove!.residual['selected'] + ' takes the floor in rehearsal. The Phoenix slides four claims under a brass stencil. “Who may announce these lands?”';
    case 'compare': return 'The origin checks are in. Pin the sash back on to record the treaty vote. The rehearsal leaves the treaty intact.';
    case 'failed': return 'Check your prediction. ' + failure(r);
    case 'proven': return 'O14 verified · The treaty stands. “You have my wings,” says the Border Guardian Phoenix. “Bring me an origin to check.”';
  }
}

export function openParliament(ctx: GateContext,opener: HTMLElement,visit: ParliamentVisit,refresh: () => void,look: boolean) {
  const { doc } = ctx, { state } = visit;
  const { phase,attempt,fields,readings:r } = state;
  const parts: HTMLElement[] = [paragraph(doc,caption(state))];
  function act(action: ParliamentAction) {
    if (visit.state !== state) return;
    if (!visit.advance(action,state)) {
      ctx.close();
      ctx.say('The sitting has changed. No report was added. Return for a fresh comparison.');
      return;
    }
    refresh();
    ctx.say(caption(visit.state));
    if (action === 'retry') ctx.close();
    else openParliament(ctx,opener,visit,refresh,false);
  }
  function button(label: string,action: ParliamentAction) {
    if (!look) parts.push(hallButton(doc,label,() => act(action)));
  }
  let prediction: Prediction | undefined;
  if (phase === 'ready') {
    parts.push(paragraph(doc,'Router A has two Border Gateway Protocol (BGP) routes to the same network. Both lead to AS 64498. An autonomous system (AS) sets its own routing policy.'),
      paragraph(doc,'The Ambassador’s Treaty raises local preference on import from AS 64499. Test it, rehearse without it, then help the Phoenix check four origin claims.'));
    button('Read the offers','inspect');
  }
  if (phase === 'choose' || phase === 'remove') {
    const remove = phase === 'remove';
    parts.push(paragraph(doc,'Cisco IOS XE · First check the next hop. Then prefer higher Weight on this router, then higher LOCAL_PREF across this AS. If the routes also tie on local origination, prefer fewer AS numbers in the AS_PATH.'),
      ...offers(doc,treaty.paths));
    prediction = ballot(treaty.paths,remove ? 'Unhook the sash' : 'Give the floor',
      remove ? 'The table still shows the treaty. Predict the second vote when both LOCAL_PREF values return to 100.'
        : 'Both offers came from external peers. Which route wins under the treaty?',
      (path,decisive) => act({ type:remove ? 'remove-treaty' : 'choose',path,decisive }));
  }
  if (phase === 'origins') {
    parts.push(paragraph(doc,charter),paragraph(doc,validation),
      table(doc,'Four independent announcements',['Claim','Prefix','Origin AS'],
        worksheet.routes.map((row,i) => [String(i + 1),row.prefix,String(row.originAs)])));
    prediction = { prompt:'Check these four announcements independently. No routes are filtered by this worksheet.',
      fields:worksheet.routes.map((row,i) => question(row.id,'Claim ' + (i + 1) + ' · ' + row.prefix + ' · AS ' + row.originAs,'Valid','Invalid','NotFound')),
      sendLabel:'Check the origins',onSend:claims => act({ type:'label-origins',claims:claims as Record<string,OriginState> }) };
  }
  if (phase === 'failed') button('Start a fresh attempt','retry');
  if (phase === 'compare') button('Settle Parliament','file');
  if (fields) {
    const labels = fields['origins'] as readonly string[];
    parts.push(paragraph(doc,(state.inspection ? 'Field report' : 'Retained report') + ' · ' + fields['selected']
      + ' won at ' + names[fields['decisive'] as Attribute] + ' before AS_PATH length. Selection alone proves neither delivery nor a return path.'),
      table(doc,'Filed origin states',['Claim','Origin AS','State'],
        worksheet.routes.map((row,i) => [row.prefix,String(row.originAs),labels[i]!])));
  }
  function evidence(readings: State['readings']) {
    const cards: HTMLElement[] = [];
    if (readings.choose) cards.push(paragraph(doc,'Treaty on · Higher preference outranks the shorter route.'),
      ...trail(doc,readings.choose,treaty.paths));
    if (readings.remove) cards.push(paragraph(doc,'Rehearsal · With preferences tied, two AS numbers beat three.'),
      ...trail(doc,readings.remove,treaty.paths));
    if (readings.origins) cards.push(originTable(doc,readings.origins),
      paragraph(doc,'This record-only check neither selects a route nor validates the whole AS path.'));
    return cards;
  }
  if (fields && r.choose) parts.push(fold(doc,'Review this sitting',...evidence(r)));
  else if (phase === 'origins') {
    parts.push(...trail(doc,r.remove!,treaty.paths),fold(doc,'Review the treaty vote',...trail(doc,r.choose!,treaty.paths)));
  } else parts.push(...evidence(r));
  for (const old of state.stale) parts.push(fold(doc,'Attempt ' + old.attempt + ' · stale',
    paragraph(doc,failure(old.readings)),...evidence(old.readings)));
  if (prediction && !drafts.has(state)) drafts.set(state,new Map());
  desk(ctx,opener,title,'W14 · Attempt ' + attempt + ' · IPv4 · VRF default · Virtual time',
    parts,look ? undefined : prediction,drafts.get(state));
}
