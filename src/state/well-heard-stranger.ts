// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import ticket from '../../content/spec002/quests/well-heard-stranger.json';
import { conclude, isSetup, receive, register, sendLetter, sightline, type Setup } from '../domain/well-heard-stranger';
import type { CityObservation } from './exchange-journal';
import type { CityRun, HintLevel } from './types';

type Access = 'guest-loan' | 'local-station';
const access = (value:unknown): value is Access => value === 'guest-loan' || value === 'local-station';
const caseId = (id:Setup) => ticket.id + '-' + id;
type Observation = Omit<CityObservation,'id' | 'stale' | 'staleReason'>;

function matches(record:CityObservation, sample:Observation) {
  return Object.entries(sample).every(([key,value]) => key === 'fields'
    ? Object.keys(record.fields).length === Object.keys(sample.fields).length
      && Object.entries(sample.fields).every(([field,expected]) => record.fields[field] === expected)
    : record[key as keyof CityObservation] === value);
}

/** Every issue is its own experiment, including reissues at the same
 * revision. Reconstruct only the witnessed prefix for this run, attempt,
 * issue, configuration, observer and access path, in observation order. */
export function createSurvey(run:CityRun, pending:CityObservation[], at:(place:string) => boolean,
  complete?: (questId:string) => void, currentAttempt:() => number = () => run.attempt) {
  const retired = new Map<string,string>();
  const hints:CityRun['journal']['assistance'][number][] = [];
  function date(e:CityObservation, attempt = currentAttempt()):CityObservation {
    if (e.stale || e.profileId !== ticket.profile) return e;
    const reason = retired.get(e.id) ?? (e.attempt !== attempt ? 'Earlier attempt · retest both layers.' : null);
    return reason ? { ...e, stale:true, staleReason:reason } : e;
  }
  function history() {
    const round = currentAttempt();
    return [...run.journal.evidence,...pending].filter(e => e.profileId === ticket.profile).map(e => date(e,round));
  }
  function retire(reason:string) {
    for (const row of history()) if (!row.stale) retired.set(row.id,reason);
  }
  function experiment(id:Setup, mode:Access, issued:string, attempt:number) {
    const setup = ticket.setups[id];
    const loan = mode === 'guest-loan';
    function row(stepId:string, offset:number, result:string, fields:Record<string,unknown>,
      roomId = ticket.aviary, observerId = ticket.observer):Observation {
      return { caseId:caseId(id), roomId, observerId, attempt, configurationRevision:setup.revision, profileId:ticket.profile,
        stepId, tick:setup.tick + offset, result, fields:{ ticket:ticket.id, run:run.runId, issued, access:mode, snapshot:id, ...fields } };
    }
    return {
      row, issue:row('issue',0,setup.change,{}),
      pathRoom:loan ? ticket.well : ticket.aviary, meterRoom:loan ? ticket.storm : ticket.aviary,
      sight:loan ? ticket.sight : ticket.bench, receiver:loan ? ticket.receiver : ticket.bench,
    };
  }
  function issue(mode:string, id:string) {
    if (!at(ticket.aviary) || !isSetup(id) || !access(mode)) return false;
    const key = crypto.randomUUID(), slip = experiment(id,mode,key,currentAttempt()).issue;
    retire('Retest required · ' + slip.result);
    pending.push({ ...slip, id:key, stale:false, staleReason:null });
    return true;
  }

  function live() {
    const records = history().filter(e => !e.stale && e.staleReason === null);
    const start = [...records].reverse().find(e => e.stepId === 'issue');
    if (!start) return null;
    const id = start.fields['snapshot'], mode = start.fields['access'];
    if (!isSetup(id) || !access(mode)) return null;
    const { row, issue, pathRoom, meterRoom, sight, receiver } = experiment(id,mode,start.id,currentAttempt());
    if (!matches(start,issue)) return null;
    let position = records.indexOf(start);
    const witnessed = (entry:Observation) => {
      const index = records.findIndex((e,i) => i > position && matches(e,entry));
      if (index < 0) return false;
      position = index;
      return true;
    };
    const path = sightline(id);
    const inspection = row('inspect-path',1,path.viablePath ? 'clear' : 'blocked',path,pathRoom,sight);
    const inspected = witnessed(inspection);
    const reading = inspected ? receive(id,start.id) : null;
    const physical = reading && row('measure-radio',2,reading.reason,reading,meterRoom,receiver);
    const meter = physical && witnessed(physical) ? reading : null;
    const slip = meter && register(id);
    const book = slip && row('read-register',3,slip.association,slip);
    const association = book && witnessed(book) ? slip : null;
    const trace = association && meter && sendLetter(id,meter,association);
    const probe = trace && row('send-W1',4,trace.receipt ?? 'no-receipt',trace);
    const report = probe && witnessed(probe) ? trace : null;
    const verdict = report && association && meter && conclude(meter,association,report);
    const stamp = verdict && row('file',5,verdict,{ mark:'W1' });
    const filed = !!stamp && witnessed(stamp);
    function record(e: Observation | null) {
      if (!e || !at(e.roomId)) return false;
      pending.push({ ...e, id:crypto.randomUUID(), stale:false, staleReason:null });
      return true;
    }
    return {
      view:{ id, mode, path:inspected ? path : null, meter, association, report, verdict, filed },
      inspect:() => !inspected && record(inspection),
      measure:() => !meter && record(physical),
      check:() => !association && record(book),
      send:() => !report && record(probe),
      file(answer:string) {
        if (filed || answer !== verdict || !record(stamp)) return false;
        if (report?.receipt === 'desk/W1') complete?.(ticket.id);
        return true;
      },
    };
  }
  function close() {
    if (!at(ticket.aviary) || !live()) return false;
    retire('Ticket closed · take fresh readings on the next visit.');
    return true;
  }
  function hint(level:HintLevel) {
    const v = live()?.view;
    if (!v || !at(ticket.aviary) || ![1,2,3].includes(level)) return;
    const attempt = currentAttempt(), hintId = caseId(v.id) + '-hint-' + level;
    if (![...run.journal.assistance,...hints].some(h => h.hintId === hintId && h.attempt === attempt)) {
      hints.push({ roomId:ticket.aviary, objectiveId:ticket.id, attempt, level, hintId });
    }
    if (level === 1) return 'Inspect the path, then the receiver. Check the date on the west register. Follow W1 past the radio.';
    if (level === 2) {
      if (!v.meter) return 'A clear path and matching settings let the receiver compare signal with noise.';
      if (!v.meter.pass) return 'The shutters block the path. Compare the register revision against the current ticket.';
      if (v.association?.association === 'absent') return 'The Swift’s band ends in 11. Look for that band on the current west page.';
      return 'Compare the number stamped on W1 with the desk’s VLAN. An ACK only covers the radio hop.';
    }
    return v.verdict ? ticket.findings[v.verdict] : 'Take the readings and send W1 first. Only then can this setup support a finding.';
  }
  return { issue, close, hint, history, date,
    get newHints() { return hints; },
    get assistance() { return [...run.journal.assistance.filter(h => h.objectiveId === ticket.id),...hints]; },
    get view() { return live()?.view ?? null; },
    inspect:() => live()?.inspect() ?? false,
    measure:() => live()?.measure() ?? false,
    check:() => live()?.check() ?? false,
    send:() => live()?.send() ?? false,
    file:(answer:string) => live()?.file(answer) ?? false,
  };
}
export type RadioSurvey = ReturnType<typeof createSurvey>;
