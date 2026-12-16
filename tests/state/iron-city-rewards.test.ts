// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { createGuestCityVisit } from '../../src/app/iron-city-visit';
import { jobReceipt } from '../../src/state/crew-orders';
import type { CityOption } from '../../src/state/city-signature';
import type { RuntimeState } from '../../src/state/types';
import { openTransferFixture } from '../fixtures/spec002/campaign-transfer';
import { active, boundHall, move, reader, walk, type Charter } from './hall-walk';

type Visit = ReturnType<typeof createGuestCityVisit>;
type Action = CityOption | 'replay';

function prepare(crew: Charter, action: Action) {
  if (action === crew) return walk(crew, 'canopy');
  const visit = boundHall(crew);
  const bench = reader(visit).incident;
  if (action === 'IC-E3') {
    expect(bench.send()).toBe(true);
    expect(bench.read()?.proof).toBeFalsy();
  } else if (action !== 'replay') {
    expect(bench.change('spare-jack')).toBe(true);
    if (action === 'IC-E1') expect(bench.span.install()).toBe(true);
    expect(bench.send()).toBe(true);
    if (action === 'IC-E1') expect(bench.span.rehearse() && bench.span.converge() && bench.span.send()).toBe(true);
  }
  return visit;
}

function review(visit: Visit, action: Action) {
  return action === 'replay' ? visit.reviewReplay() :
    visit.reviewSignature(action, action === 'IC-E1' || action === 'IC-E2' ? 'spare-jack' : null);
}

for (const crew of ['span-works', 'courier-escort'] as const) {
  const service = crew === 'span-works' ? 'IC-E1' : 'IC-E2';
  it(crew + ' cannot spend a stale return or an unbound docket', () => {
    const seed = walk(crew, 'canopy').capture();
    const slip = seed.episodes.spec002.activeRun.journal.evidence.find(e => e.stepId === 'reply-arrived');
    expect(slip?.stale).toBe(false);
    Object.assign(slip!, { stale:true, staleReason:'Earlier field test' });
    const stale = createGuestCityVisit(seed);
    expect(stale.reviewSignature(crew, null)).toBeNull();
    expect(stale.prepareDispatch()?.kind).toBe('retest');
    expect(stale.capture()).toEqual(seed);

    const hall = walk(crew).capture(), receipt = jobReceipt(hall.episodes.spec002.activeRun)!;
    Object.assign(receipt, { stale:true, staleReason:'Earlier job' });
    const entered = createGuestCityVisit(hall), press = reader(entered), tray = press.begin();
    expect(press.read()?.ready).toBe(false);
    for (const part of ['ports','address','job'] as const) tray.pin(part);
    expect(tray.bind()).toBe(false);
    expect(press.incident.send()).toBe(false);
    expect(entered.reviewSignature(service,'spare-jack')).toBeNull();
    expect(entered.reviewSignature('IC-E3',null)).toBeNull();
    expect(entered.capture()).toEqual(hall);
  });

  it(crew + ' checks the port reassignment again and preserves its one outcome', () => {
    const visit = boundHall(crew), bench = reader(visit).incident;
    expect(bench.change('port-reassignment')).toBe(true);
    if (service === 'IC-E1') expect(bench.span.install()).toBe(true);
    expect(bench.send()).toBe(true);
    if (service === 'IC-E1') expect(bench.span.rehearse() && bench.span.converge() && bench.span.send()).toBe(true);
    expect(visit.reviewSignature(service,'spare-jack')).toBeNull();
    const accepted = visit.reviewSignature(service,'port-reassignment')!;
    const closed = visit.reviewSignature('IC-E3',null)!;
    expect(accepted.beginWarning() && closed.beginWarning()).toBe(true);
    expect(accepted.confirm()).toBe(true);
    expect(closed.confirm()).toBe(false);
    expect(accepted.confirm()).toBe(false);
    expect(active(visit).choices['IC-B2']).toMatchObject({ option:service, repair:'port-reassignment' });
    expect(visit.capture().outcomeHistory.filter(e => e.episodeId === 'spec002')).toHaveLength(1);
  });

  it(crew + ' cannot erase a new Exchange note by accepting an old replay', () => {
    const visit = boundHall(crew);
    move(visit,'C09','C07','C06','C04','C03');
    const { notebook, assistance, exchange } = visit.instruments;
    const outOfDate = visit.reviewReplay()!;
    expect(outOfDate.beginWarning()).toBe(true);
    expect(notebook.pin('Compare the next two door receipts.')).toBe(true);
    assistance.reveal('method', exchange.context.attempt);
    const updated = active(visit);
    expect(outOfDate.confirm()).toBe(false);
    outOfDate.cancel();
    expect(active(visit)).toEqual(updated);
    const retry = visit.reviewReplay()!;
    expect(retry.beginWarning() && retry.confirm()).toBe(true);
    expect(visit.archivedRuns[0]?.journal).toEqual(updated.journal);
    expect(active(visit).journal.hypotheses).toEqual([]);
  });

  for (const action of [crew, service, 'IC-E3', 'replay'] as const) describe(crew + ' · ' + action, () => {
    it('needs this warning, honors Back and applies just one reviewed effect', () => {
      const visit = prepare(crew, action);
      const before = structuredClone(visit.capture());
      const preview = review(visit, action)!;
      expect(preview.confirm()).toBe(false);
      expect(preview.beginWarning()).toBe(true);
      preview.cancel();
      expect(preview.confirm()).toBe(false);
      expect(preview.beginWarning()).toBe(false);
      expect(visit.capture()).toEqual(before);
      const approved = review(visit, action)!, repeated = review(visit, action)!;
      expect(approved.beginWarning() && repeated.beginWarning()).toBe(true);
      expect(approved.confirm()).toBe(true);
      const after = structuredClone(visit.capture());
      expect(approved.confirm() || repeated.confirm()).toBe(false);
      expect(review(visit, action)).toBeNull();
      expect(visit.capture()).toEqual(after);
      expect(after.episodes.spec001).toEqual(before.episodes.spec001);
      const run = active(visit);
      if (action === 'replay') {
        expect(visit.archivedRuns).toHaveLength(1);
        expect(visit.archivedRuns[0]?.journal).toEqual(before.episodes.spec002.activeRun.journal);
        expect(run).toMatchObject({ roomId:'spec002:C01', completedObjectiveIds:[], issuedInventory:[] });
      } else if (action === crew) {
        expect(run.choices['IC-B1']?.option).toBe(crew);
        expect(run.completedObjectiveIds).toHaveLength(5);
        expect(run.issuedInventory).toEqual([]);
      } else {
        expect(run.choices['IC-B2']?.option).toBe(action);
        expect(run.completedObjectiveIds).toHaveLength(7);
        expect(run.issuedInventory).toEqual([{ itemId:'spec002:ITEM-hearing-docket', quantity:1 }]);
        expect(visit.continueVerdict()).toBe(true);
        expect(visit.continueVerdict()).toBe(false);
      }
      expect(after.outcomeHistory.filter(row => row.episodeId === 'spec002')).toHaveLength(action.startsWith('IC-E') ? 1 : 0);
    });

    it('retains new assistance without signing a superseded review', () => {
      const visit = prepare(crew, action);
      const stale = review(visit, action)!;
      expect(stale.beginWarning()).toBe(true);
      const source = action === crew ? visit.orders() : reader(visit).incident;
      const before = active(visit);
      for (const level of [3, 1, 2, 3] as const) expect(source.hint(level)).toBeTruthy();
      const updated = active(visit);
      expect(updated.journal.assistance.slice(-3).map(use => use.level)).toEqual([3, 1, 2]);
      expect({ ...updated, journal: { ...updated.journal, assistance:before.journal.assistance } }).toEqual(before);
      expect(stale.confirm()).toBe(false);
      stale.cancel();
      expect(active(visit)).toEqual(updated);
      const current = review(visit, action)!;
      expect(current.beginWarning() && current.confirm()).toBe(true);
      const retained = action === 'replay' ? visit.archivedRuns[0]!.journal : active(visit).journal;
      expect(retained.assistance).toEqual(updated.journal.assistance);
    });

    it('holds one account operation through response loss and leaves the slot intact', async () => {
      const first = prepare(crew, action).capture(), saved = JSON.stringify(first);
      const fixture = openTransferFixture(false, true), api = fixture.client(false);
      try {
        const session = await api.getSession();
        if (!session.ok || session.data.state !== 'authenticated') throw Error('Expected a synthetic account');
        const auth = { ...session.data, status:'authenticated', clientGeneration:session.generation } as unknown as RuntimeState['auth'];
        const write = api.prepareSaveWrite({ mode:'manual', requestId:crypto.randomUUID(), bodyBytes:Buffer.from(saved),
          confirmAdventureReplacement:false, precondition:{header:'If-None-Match',value:'*'} });
        if (!write.ok || !(await api.putSave(write.request)).ok) throw Error('Expected a seeded account slot');
        const counts = () => fixture.call<{ city_operations:number; city_runs:number }>({kind:'record-counts'});
        const before = await counts();
        const keys: string[] = [];
        let locked = false, refuse = action !== 'replay';
        const visit = createGuestCityVisit(first, {
          auth:() => auth, accountBacked:() => true, pending(value) { locked = value; },
          choice:(point, key, state) => {
            keys.push(key);
            if (refuse && point !== 'replay') {
              const copy = structuredClone(state);
              const run = copy.episodes.spec002.activeRun;
              const id = run.choices[point]!.evidenceIds[0];
              Object.assign(run.journal.evidence.find(row => row.id === id)!, { stale:true, staleReason:'Earlier trial' });
              return api.cityChoice(point, key, copy);
            }
            return api.cityChoice(point, key, state);
          },
        });
        const other = action === crew ? crew === 'span-works' ? 'courier-escort' : 'span-works' :
          action === 'IC-E3' ? 'replay' : 'IC-E3';
        const unopened = review(visit, action)!;
        expect(await unopened.confirmAccount()).toBe('declined');
        expect(keys).toEqual([]);
        if (refuse) {
          expect(unopened.beginWarning()).toBe(true);
          expect(await unopened.confirmAccount()).toBe('invalid-proof');
          expect(locked).toBe(false);
          expect(await unopened.confirmAccount()).toBe('declined');
          expect(unopened.beginWarning()).toBe(false);
          expect(keys).toHaveLength(1);
          expect(visit.capture()).toEqual(first);
          expect(await counts()).toEqual(before);
          refuse = false;
        }
        const order = review(visit, action)!, competitor = review(visit, other)!;
        expect(order.beginWarning() && competitor.beginWarning()).toBe(true);
        fixture.controls.loseReply = '/city/choice';
        const request = order.confirmAccount();
        expect(await order.confirmAccount()).toBe('declined');
        expect(await request).toBe('pending');
        order.cancel();
        competitor.cancel();
        expect(locked).toBe(true);
        expect(visit.walk(action === crew ? 'spec002:C07' : 'spec002:C09')).toBe(false);
        expect(review(visit, other)).toBeNull();
        expect(review(visit, action)).toBeNull();
        expect(visit.capture()).toEqual(first);
        expect(await order.confirmAccount()).toBe('confirmed');
        expect(await order.confirmAccount()).toBe('declined');
        const accepted = keys.at(-1)!;
        expect(keys.slice(-2)).toEqual([accepted,accepted]);
        expect(keys).toHaveLength(action === 'replay' ? 2 : 3);
        if (action !== 'replay') expect(accepted).not.toBe(keys[0]);
        expect(locked).toBe(action.startsWith('IC-E'));
        const selected = action === 'replay' ? visit.archivedRuns[0] : active(visit);
        expect(selected?.runId).toBe(first.episodes.spec002.activeRun.runId);
        if (action !== 'replay') expect(selected?.choices[action === crew ? 'IC-B1' : 'IC-B2']).toMatchObject({ operationId:accepted, option:action });
        else expect(active(visit).roomId).toBe('spec002:C01');
        const slot = await api.getSave();
        expect(slot.ok && slot.snapshotJson === saved && slot.data.summary.revision === 1).toBe(true);
        expect(await counts()).toEqual({ ...before, city_operations:before.city_operations + 1,
          city_runs:before.city_runs + Number(action === 'replay') });
      } finally { api.dispose(); await fixture.close(); }
    });
  });
}
