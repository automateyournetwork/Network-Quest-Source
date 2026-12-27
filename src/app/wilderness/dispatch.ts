// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Original game writing: CC-BY-4.0.
import { dispatchBook } from '../../content/wilderness-dispatches.ts';
import type { WildernessOrigin, WildernessSnapshot } from '../../state/wilderness/campaign-types.ts';
import { readDispatch, type DispatchEntry } from '../../state/wilderness/dispatch.ts';
import { titles } from '../../state/wilderness/verdict-docket.ts';
import { paragraph } from './hall-reader.ts';
import { cityStatus } from './resume.ts';
import './dispatch.css';

export type DispatchStop = 'W01' | 'W05' | 'W06' | 'W09' | 'W24';

function provenance(origin: WildernessOrigin) {
  if (origin.kind === 'direct') return 'Unstamped example from Atlas. No city receipt.';
  if (origin.kind !== 'dead-letter') return origin.kind + ' · Original letter filed at C12.';
  return origin.letter === 'copy'
    ? 'Archived copy. The old receipt covers only the local gateway. Test the field link separately.'
    : 'Supplied example. Old receipt left blank. Only the earlier service verdict survives.';
}

function label(entry: DispatchEntry) {
  return 'Run ' + entry.runNumber + ' · Segment ' + entry.segmentNumber;
}

function record(entry: DispatchEntry) {
  const { origin, fieldwork, accord, verdict } = entry;
  const refs = [label(entry),'Expedition · '+entry.runId,'Segment · '+entry.segmentId];
  if (origin.kind !== 'direct') {
    refs.push('Source city run · '+origin.sourceRunId,'Hall verdict · '+origin.verdictId);
    if (origin.leadId) refs.push('C12 receipt · '+origin.leadId);
    if (origin.kind === 'dead-letter') refs.push('Shutdown run · '+origin.shutdownRunId,
      'Shutdown verdict · '+origin.shutdownVerdictId);
  }
  refs.push(fieldwork.objectiveId.slice(8)+' · '+(fieldwork.proofId ?? 'Fieldwork outstanding'));
  if (accord) refs.push(accord.option+' Accord · '+accord.operationId);
  if (verdict) refs.push(titles[verdict.option]+' · '+verdict.operationId);
  return refs;
}

function result(entry: DispatchEntry) {
  const { origin, hearing } = entry, route = dispatchBook!.routes[origin.kind];
  const report = hearing['reportId'];
  if (report) return [route.report, report.fields['finding'] === 'unfiltered-leak'
    ? 'G chose the leaked /25. Delivery remains unverified. Filter the leak and test both ways.'
    : 'H received the letter. The return remains unverified. Restore the missing summary at L and test both ways.'];

  const lines = [route.reply];
  const tracked = hearing['trackedId']?.fields, dynamic = hearing['convergenceId']?.fields;
  if (tracked) {
    lines.push('The tracked route via '+tracked['primary']+' gave way to the floating backup via '+tracked['backup']+
      '. Keep watch over this manual route.'+(tracked['leak'] === 'unfiltered'
        ? ' The leak remains unfiltered. The detour protects this letter only.' : ' The leak was filtered.'));
  } else if (dynamic) {
    const method = dynamic['method'] === 'SPF' ? 'OSPF recalculated the shortest paths' : 'EIGRP switched to a feasible successor';
    lines.push('BFD detected the loss of G–X. '+method+'. With the leak filtered, the BGP route used '+dynamic['via']+'.');
  }
  for (const key of ['ipv4Id','ipv6Id']) {
    const reading = hearing[key]?.fields;
    if (!reading) continue;
    const path = (leg: string) => (reading[leg] as readonly string[]).join(' → ');
    lines.push((key === 'ipv4Id' ? 'IPv4' : 'IPv6')+' · Out '+path('forward')+' · Reply '+path('reply'));
  }
  if (hearing['translationId']) lines.push('The separate W23 test verified NAT64 in both directions.');
  return lines;
}

/** Render inside an existing reading window. Branch actions stay in their
 * instruments. The panel has no access to the signing or installation APIs. */
export function dispatchPanel(doc: Document, snapshot: WildernessSnapshot | null, stop: DispatchStop) {
  if (!snapshot || !dispatchBook) return null;
  const page = readDispatch(snapshot);
  if (!page || page.roomId !== 'spec007:'+stop) return null;
  const { current, history } = page, { origin, accord, verdict, fieldwork } = current;
  if (stop !== 'W09' && stop !== 'W24' && page.roomId !== fieldwork.roomId) return null;

  const panel = doc.createElement('section'), heading = doc.createElement('h3');
  const route = dispatchBook.routes[origin.kind];
  const p = (words: string) => paragraph(doc,words);
  function fold(title: string, ...items: HTMLElement[]) {
    const details = doc.createElement('details'), summary = doc.createElement('summary');
    summary.textContent = title;
    details.append(summary,...items);
    return details;
  }
  panel.className = 'nq-dispatch';
  heading.textContent = route.title + (accord ? ' · '+accord.option+' Accord' : '')
    + (verdict ? ' · '+titles[verdict.option] : '');
  panel.append(heading);
  if (current.historical) panel.append(p('Historical exercise. Repeating the dispatch grants no crossing.'));
  if ((stop === 'W24' || stop === 'W09') && verdict) {
    panel.append(...result(current).map(p));
  } else if (stop === 'W09' || stop === 'W24') {
    const { accords } = dispatchBook;
    panel.append(p(route.briefing));
    if (accord) panel.append(p(accords[accord.option]));
    else panel.append(fold('Both Accords · Compare the backbone assignments',
      p('Link-State · '+accords['Link-State']),p('DUAL · '+accords.DUAL)));
  } else {
    panel.append(p(fieldwork.proofId ? route.filed : route.fieldwork));
  }
  panel.append(p(provenance(origin)+' '+route.limit),p('Iron City now · '+cityStatus(snapshot).message),
    fold('Dispatch record',...record(current).map(p)));

  if (history.length) {
    const archive = fold('Archived endings · '+history.length,p('Earlier signatures stay here as history. They grant no fresh proof.'));
    // A long-running adventure can have hundreds of earlier signatures.
    // Keep their text out of the reading window until requested.
    const { routes } = dispatchBook;
    archive.addEventListener('toggle',() => {
      for (const previous of history) {
        const story = routes[previous.origin.kind];
        const summary = [label(previous),story.title,previous.accord!.option+' Accord',titles[previous.verdict!.option]].join(' · ');
        const letter = fold(summary);
        letter.addEventListener('toggle',() => {
          if (previous.historical) letter.append(p('Historical exercise.'));
          letter.append(p(provenance(previous.origin)),...result(previous).map(p),p(story.limit),
            fold('Earlier dispatch record',...record(previous).map(p)));
        },{ once:true });
        archive.append(letter);
      }
    },{ once:true });
    panel.append(archive);
  }
  return panel;
}
