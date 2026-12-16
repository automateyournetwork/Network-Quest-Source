// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import quest from '../../content/spec002/quests/neighbor-delivery.json';
import { checkLabel, readDelivery, type Delivery, type Label } from '../domain/neighbor-delivery';
import type { CityObservation } from './exchange-journal';
import type { CityJournal, CityRun, HintLevel } from './types';

const { roomId, observer, profile:profileId, revision:configurationRevision } = quest;
const observerId = 'spec002:' + observer;
const stepId = 'inspect-register';
const finding = (card: Delivery) => card.lead ? 'advertised-neighbor' : 'insufficient-evidence';

function summary({ records, expired, readings, lead, target }: Delivery, runId: string) {
  return {
    runId, target, records:[...records], expired:[...expired],
    ageSec:readings.map(row => row.ageSec), remainingSec:readings.map(row => row.remainingSec),
    leads:lead ? [{ observer, localPort:lead.localPort, neighborId:lead.neighborId, remotePort:lead.remotePort }] : [],
  };
}

function matches(value: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(value) && value.length === expected.length
    && expected.every((item,i) => matches(value[i],item));
  if (expected && typeof expected === 'object') return !!value && typeof value === 'object'
    && Object.keys(value).length === Object.keys(expected).length
    && Object.entries(expected).every(([key,item]) => Reflect.get(value,key) === item);
  return value === expected;
}

function stamped(run: CityRun, card: Delivery) {
  const fields = summary(card,run.runId);
  return run.journal.evidence.some(e => !e.stale && e.staleReason === null && e.roomId === roomId &&
    e.profileId === profileId && e.observerId === observerId && e.configurationRevision === configurationRevision &&
    e.caseId === 'spec002:' + card.id && e.attempt <= run.attempt && e.stepId === stepId &&
    e.tick === card.atSec && e.result === finding(card) &&
    Object.entries(fields).every(([key,value]) => matches(e.fields[key],value)));
}

export function directions(card: Delivery) {
  const row = card.lead;
  return row ? observer + ' ' + row.localPort + ' → ' + row.neighborId + ' ' + row.remotePort
    + ' · ' + row.protocol + ' · ' + row.remainingSec + ' s left.'
    : 'Hold at Exchange · Insufficient evidence. No current lead for ' + card.target + '.';
}

function clue(card: Delivery, level: HintLevel) {
  if (level === 1) return 'Set aside any lead with zero time left. Match the addressee, then copy both ports from one current line. Hold if none matches.';
  const row = card.readings[0];
  if (level === 2) return row ? row.localPort + ' · ' + card.atSec + ' − ' + row.lastReceivedSec + ' = ' +
    row.ageSec + ' s old. Its lifetime is ' + row.holdSecAtReceipt + ' s, so it ' +
    (row.remainingSec ? 'still has ' + row.remainingSec + ' s left.' : 'has expired.')
    : 'The page really is empty. It gives us no port pair. A quiet neighbor could still be plugged in.';
  const expired = card.readings.find(r => !r.remainingSec);
  return 'Expired lead · ' + (expired?.localPort ?? 'None') + '. ' + directions(card);
}

/** The five slips are independent snapshots. Only a correct filing records a
 * summary. A hint, a partial observation or the quest ID alone proves nothing. */
export function createNeighborDelivery(run: CityRun, observations: CityObservation[], active: () => boolean,
  complete: (questId: string) => void, currentAttempt: () => number) {
  const cards = quest.cases.map(slip => readDelivery(slip));
  const filed = new Set(cards.flatMap(card => card && stamped(run,card) ? [card.id] : []));
  const requests: CityJournal['assistance'][number][] = [];
  const retained = run.journal.assistance.filter(h => h.roomId === roomId && h.objectiveId === quest.id);
  let current = cards.find(card => card && !filed.has(card.id)) ?? cards[0];
  function select(id: string) {
    const next = cards.find(item => item?.id === id);
    if (!active() || !next) return false;
    current = next;
    return true;
  }
  function stamp(label: Label) {
    if (!active() || !current) return null;
    const error = checkLabel(current,label);
    if (error) return { ok:false, message:error };
    if (!filed.has(current.id)) {
      observations.push({
        id:crypto.randomUUID(), roomId, profileId, observerId, configurationRevision, attempt:currentAttempt(),
        caseId:'spec002:' + current.id, stepId, tick:current.atSec, traceIndex:0, stale:false, staleReason:null,
        fields:summary(current,run.runId), result:finding(current),
      });
      filed.add(current.id);
      if (filed.size === cards.length) complete(quest.id);
    }
    return { ok:true, message:directions(current) };
  }
  function hint(level: HintLevel) {
    if (!active() || !current || ![1,2,3].includes(level)) return;
    const hintId = 'spec002:' + current.id + '-hint-' + level, attempt = currentAttempt();
    if (![...retained,...requests].some(h => h.hintId === hintId && h.attempt === attempt)) {
      requests.push({ roomId, objectiveId:quest.id, hintId, level, attempt });
    }
    return clue(current,level);
  }
  return {
    select, stamp, hint,
    get current() { return current && structuredClone(current); },
    get filed() { return structuredClone(cards.filter((c): c is Delivery => !!c && filed.has(c.id))); },
    get hints() { return [...retained,...requests]; },
    get newHints(): CityJournal['assistance'] { return [...requests]; },
  };
}
export type NeighborDelivery = ReturnType<typeof createNeighborDelivery>;
