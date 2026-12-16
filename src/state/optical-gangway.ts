// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import ticket from '../../content/spec002/quests/optical-gangway.json';
import { finding, isGangway, measureGangway, pairFor, testGangway, type Gangway } from '../domain/optical-gangway';
import type { CityObservation } from './exchange-journal';
import type { CityRun, HintLevel } from './types';

export type Access = 'guest-loan' | 'local-station';
const validAccess = (s:unknown): s is Access => s === 'guest-loan' || s === 'local-station';
const setupCase = (id: Gangway) => ticket.id + '-' + id;

function same(a:unknown, b:unknown): boolean {
  return Array.isArray(b) ? Array.isArray(a) && a.length === b.length && b.every((v,i) => v === a[i]) : a === b;
}

/** Only the issue slip and its own two instruments can make a report. The issue
 * UUID keeps two visits to the same setup distinct even on one story attempt. */
export function createGangway(run: CityRun, pending: CityObservation[], at: (room: string) => boolean, complete?: (questId: string) => void,
  currentAttempt: () => number = () => run.attempt) {
  const retired = new Map<string,string>();
  const hints: CityRun['journal']['assistance'][number][] = [];
  const date = (e: CityObservation, attempt = currentAttempt()): CityObservation => {
    if (e.stale || e.profileId !== ticket.profile) return e;
    const reason = retired.get(e.id) ?? (e.attempt !== attempt ? 'Earlier attempt · retest both layers.' : null);
    return reason ? { ...e, stale:true, staleReason:reason } : e;
  };
  const history = () => {
    const round = currentAttempt();
    return [...run.journal.evidence,...pending].filter(e => e.profileId === ticket.profile).map(e => date(e,round));
  };

  function read() {
    const live = history().filter(e => !e.stale && e.staleReason === null);
    const issue = [...live].reverse().find(e => e.stepId === 'issue');
    if (!issue) return null;
    const id = issue.fields['snapshot'], mode = issue.fields['access'];
    if (!isGangway(id) || !validAccess(mode) || issue.attempt !== currentAttempt()) return null;
    const setup = ticket.setups[id], caseId = setupCase(id), attempt = issue.attempt, key = issue.id;
    const loan = mode === 'guest-loan';
    const room = loan ? ticket.vault : ticket.ferry;
    const instrument = loan ? ticket.loan : ticket.bench;
    const pair = pairFor(id), context = { ticket:ticket.id, run:run.runId, issued:key, access:mode, snapshot:id };

    function entry(stepId:string, offset:number, result:string, fields:Record<string,unknown>, physical=false) {
      return {
        roomId: physical ? room : ticket.ferry, observerId: physical ? instrument : ticket.observer,
        profileId:ticket.profile, caseId, attempt, configurationRevision:setup.revision,
        stepId, tick:setup.tick+offset, fields:{ ...context,...fields }, result,
      };
    }
    const matches = (e:CityObservation, expected:ReturnType<typeof entry>) =>
      Object.entries(expected).every(([k,v]) => k === 'fields'
        ? Object.entries(expected.fields).every(([name,value]) => same(e.fields[name],value))
        : e[k as keyof CityObservation] === v);
    if (!matches(issue,entry('issue',0,setup.change,{}))) return null;
    let position = live.indexOf(issue);
    function next(expected:ReturnType<typeof entry>) {
      const index = live.findIndex((e,i) => i > position && matches(e,expected));
      if (index === -1) return false;
      position = index;
      return true;
    }
    const inspection = entry('inspect-pair',1,pair.compatible ? 'matched' : 'mismatch',{ compatible:pair.compatible },true);
    const inspected = next(inspection);
    const power = inspected ? measureGangway(id,key) : null;
    const measurement = power && entry('measure-m2',2,power.reason,power,true);
    const meter = measurement && next(measurement) ? power : null;
    const bundle = meter && testGangway(id);
    const members = bundle && entry('read-Po7',3,bundle.m2,{
      m2Carrier:bundle.m2Carrier, m2AccessVid:bundle.m2AccessVid, minimum:bundle.minimum, eligible:bundle.eligible,
      carrying:bundle.carrying, po7:bundle.po7, nominalMbps:bundle.nominalMbps,
    });
    const trace = bundle && entry('send-F2',4,bundle.receipt ?? 'no-receipt',{
      source:bundle.source, destination:bundle.destination, egressF2:bundle.egressF2, ingressF2:bundle.ingressF2, receipt:bundle.receipt,
    });
    const report = members && trace && next(members) && next(trace) ? bundle : null;
    const verdict = meter && report ? finding(meter,report) : null;
    const filing = verdict && entry('file',5,verdict,{ mark:'F2' });
    const filed = !!filing && next(filing);
    function take(row: ReturnType<typeof entry>) {
      pending.push({ ...row, id:crypto.randomUUID(), stale:false, staleReason:null });
    }
    return { id, mode, room, inspected, meter, report, verdict, filed,
      inspect() {
        if (!at(room) || inspected) return false;
        take(inspection);
        return true;
      },
      measure() {
        if (!at(room) || meter || !measurement) return false;
        take(measurement);
        return true;
      },
      send() {
        if (!at(ticket.ferry) || !members || !trace || report) return false;
        take(members);
        take(trace);
        return true;
      },
      file(answer:string) {
        if (!at(ticket.ferry) || filed || !filing || answer !== verdict) return false;
        take(filing);
        if (report?.receipt === 'desk/F2') complete?.(ticket.id);
        return true;
      },
    };
  }

  function retire(reason:string) {
    for (const e of history()) if (!e.stale) retired.set(e.id,reason);
  }
  function issue(mode:string, id:string) {
    if (!at(ticket.ferry) || !isGangway(id) || !validAccess(mode)) return false;
    const setup = ticket.setups[id], key = crypto.randomUUID();
    retire('Retest required · ' + setup.change);
    pending.push({
      id:key, roomId:ticket.ferry, observerId:ticket.observer, profileId:ticket.profile, caseId:setupCase(id),
      configurationRevision:setup.revision, attempt:currentAttempt(), stepId:'issue', tick:setup.tick, result:setup.change,
      fields:{ ticket:ticket.id, run:run.runId, issued:key, access:mode, snapshot:id }, stale:false, staleReason:null,
    });
    return true;
  }
  function close() {
    if (!at(ticket.ferry) || !read()) return false;
    retire('Ticket closed · take fresh readings on the next visit.');
    return true;
  }
  function hint(level:HintLevel) {
    const v = read();
    if (!v || !at(ticket.ferry) || ![1,2,3].includes(level)) return;
    const hintId = setupCase(v.id) + '-hint-' + level;
    if (![...run.journal.assistance,...hints].some(h => h.hintId === hintId && h.attempt === currentAttempt())) {
      hints.push({ hintId, attempt:currentAttempt(), level, roomId:ticket.ferry, objectiveId:ticket.id });
    }
    if (level === 1) return 'Read the pair and the power first. Count eligible members against the minimum. Look for the F2 mark at the desk.';
    if (level === 2) return 'At −13 dBm the margin over −14 dBm is 1 dB. Even a carrier light cannot supply the missing 1 dB.';
    return v.verdict ? ticket.findings[v.verdict] : 'Measure m2, then send F2 at the ferry to reveal a finding for this setup.';
  }
  // Never retain an operation bound to yesterday’s issue or location.
  return { issue, close, hint, history, date,
    get newHints() { return hints; },
    get view() {
      const v = read();
      if (!v) return null;
      const { id, mode, room, inspected, meter, report, verdict, filed } = v;
      return { id, mode, room, inspected, meter, report, verdict, filed };
    },
    inspect:() => read()?.inspect() ?? false,
    measure:() => read()?.measure() ?? false,
    send:() => read()?.send() ?? false,
    file:(answer:string) => read()?.file(answer) ?? false,
  };
}

export type GangwayStation = ReturnType<typeof createGangway>;
