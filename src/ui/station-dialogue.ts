// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import type { createCustomsTicket } from '../domain/customs-ticket';
import type { QuayPress } from '../state/quay';
import type { RootCourt } from '../state/root-court';
import { readCityIncident } from '../state/city-incident';
import { cityEpilogue } from '../state/city-epilogue';
import { crewAccess } from '../state/city-walk';
import { posternReading } from '../state/postern';
import type { CityRun } from '../state/types';
import script from './station-lines.json';

export type StationLine = typeof script[number];
const directory = new Map(script.map(line => [line.key, Object.freeze(line)]));

/** These are exchanges about one named target. No controller action, hint,
 * evidence write or choice occurs when opening or replaying a line. */
function calls(room: string, ...topics: (false | string | undefined | null)[]) {
  return topics.flatMap(topic => topic ? directory.get(room + '/' + topic) ?? [] : []);
}

export function workshopCalls(customs: boolean, target: number, ticket: ReturnType<typeof createCustomsTicket>) {
  if (customs) {
    const stale = ticket.history.length > 0 && !ticket.reading;
    if (target === 0) return calls('C01', stale && 'fresh-reading', 'arrival-slip');
    if (target === 1) return calls('C01', stale ? 'fresh-reading' : 'arrival-slip');
    return calls('C01', 'nq-strip', 'whole-envelope');
  }
  if (target === 0) return calls('C02', 'count-in', 'last-seam');
  if (target === 1) return calls('C02', 'last-four');
  const results = new Set(ticket.trace?.steps.map(step => step.reception?.outcome));
  return calls('C02', results.has('drop') && 'a-damaged-twin',
    results.has('drop') && results.has('accept') && 'two-impressions', 'last-four');
}

export function exchangeCalls(bench: number) {
  if (bench === 0) return calls('C03', 'bell-stairs', 'second-ringing');
  if (bench === 1) return calls('C03', 'second-ringing');
  return calls('C03', 'a-change-of-address', 'two-bookmarks', 'time-at-the-exchange');
}

/** A voice may paraphrase a supported result. It cannot supply one.
 * Current controllers own the trial, hearing, receipt and ending. */
export function stationCalls(run: CityRun, speaker: string, local?: QuayPress | RootCourt) {
  const crew = crewAccess(run);
  switch (run.roomId) {
    case 'spec002:C04': {
      const quay = local?.kind === 'quay' && local.view;
      const timeout = quay && quay.trial === 'unanswered' && ['report','filed'].includes(quay.phase);
      return calls('C04', crew?.job && crew.option === 'courier-escort' && 'escorted-receipt',
        timeout && 'no-answer', 'who-has-it', 'a-host-s-book', 'a-distant-recipient');
    }
    case 'spec002:C05': return calls('C05', 'assigned-district', 'another-socket', 'two-leads', 'the-other-side');
    case 'spec002:C06': return calls('C06', 'at-the-loom', 'no-tag', 'both-landings', 'another-district');
    case 'spec002:C07': {
      const survivors = local?.kind === 'court' && local.current().hearing === 'survivors';
      return calls('C07', crew?.job && crew.option === 'span-works' && 'the-crew-awaits',
        survivors ? 'equal-priority' : 'elect-a-bridge', 'cost-of-arrival');
    }
    case 'spec002:C08': return calls('C08', 'the-register', 'from-the-skywell', 'over-the-wire');
    case 'spec002:C10': return calls('C10', 'two-gangways', 'who-starts', 'light-on-the-pier', 'minimum-members');
    case 'spec002:C11': {
      const incident = readCityIncident(run);
      if (speaker === 'The Recursive') return incident ? calls('C11', 'another-customer', 'trace-my-steps') : [];
      return calls('C11', incident?.link.installationId && 'prove-it-again', incident?.repair && 'the-local-test',
        incident && 'before-signing', crew && !crew.closed && !crew.hallAction && 'fresh-docket',
        'read-the-label', 'a-permitted-source');
    }
    case 'spec002:C12': {
      const verdict = cityEpilogue(run, 1)?.option;
      if (!verdict) return calls('C12','the-road-ahead');
      const desk = posternReading(run);
      return calls('C12', verdict === 'IC-E3' && 'the-closed-postern', verdict === 'IC-E1' && 'the-quiet-crown',
        verdict === 'IC-E2' && 'one-good-branch', desk.kind === 'service' && desk.lead && 'at-the-next-hop',
        desk.kind === 'service' && 'two-destinations', 'the-road-ahead');
    }
    default: return [];
  }
}
