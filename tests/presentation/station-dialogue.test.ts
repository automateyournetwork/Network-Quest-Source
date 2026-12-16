// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, it, expect } from 'vitest';
import { createCustomsTicket } from '../../src/domain/customs-ticket';
import { exchangeCalls, stationCalls, workshopCalls, type StationLine } from '../../src/ui/station-dialogue';
import { active, boundHall, move, reader, restored, walk } from '../state/hall-walk';
import { residents } from '../../src/state/city-companions';
import type { CityRun } from '../../src/state/types';
import lines from '../../src/ui/station-lines.json';
import registered from '../../assets-src/spec002/asset-manifest.json';
import dyers from '../../content/spec002/rooms/C05.json';
import bridge from '../../content/spec002/rooms/C06.json';
import aviary from '../../content/spec002/rooms/C08.json';
import ferry from '../../content/spec002/rooms/C10.json';
import hall from '../../content/spec002/rooms/C11.json';

const keys = (rows: StationLine[]) => rows.map(row => row.key);
const teller = (run: CityRun) => keys(stationCalls(run,'The Switchmaster'));
const gate = (run: CityRun) => keys(stationCalls(run,'Wilderness Postmistress'));
const endings = ['C12/the-quiet-crown','C12/one-good-branch','C12/the-closed-postern'];

describe('The speaking tube · captions and story boundaries', () => {
  it('fits exactly the 52 new reservations and retains five existing paragraphs', () => {
    const slots = registered.assets.filter(r => r.batch === 'T124' && r.status === 'planned');
    expect(lines).toHaveLength(52);
    expect(new Set(lines.map(line => line.caption)).size).toBe(52);
    expect(new Set(lines.map(line => line.key)).size).toBe(52);
    expect(slots).toHaveLength(52);
    for (const {key,speaker,title,caption} of lines) {
      const slot = slots.find(r => r.source === 'assets-src/spec002/audio/voices/' + key + '.wav');
      expect(slot).toMatchObject({ title, speaker, export:'public/assets/spec002/audio/voices/' + key + '.mp3' });
      expect(residents.some(r => r.name === speaker)).toBe(true);
      expect(caption).not.toMatch(/[{}]/);
    }
    for (const [key,text] of [
      ['C05/assigned-district',dyers.dialogue[0]],['C06/at-the-loom',bridge.dialogue[0]],
      ['C08/the-register',aviary.dialogue[1]],['C10/two-gangways',ferry.dialogue[0]],
      ['C11/another-customer',hall.line],
    ]) expect('“' + lines.find(l => l.key === key)?.caption + '”').toBe(text);
  });

  it('limits the receiver to current trace results after changes and retries', () => {
    const ticket = createCustomsTicket();
    expect(workshopCalls(true,2,ticket).map(c=>c.speaker)).toEqual(['Customs Heron','Copper Postmouse']);
    expect(keys(exchangeCalls(2))).toEqual(['C03/a-change-of-address','C03/two-bookmarks','C03/time-at-the-exchange']);
    const ledger = () => keys(workshopCalls(false,2,ticket));
    expect(ledger()).toEqual(['C02/last-four']);
    const meter = () => keys(workshopCalls(true,0,ticket));
    expect(meter()).toEqual(['C01/arrival-slip']);
    ticket.measure();
    ticket.configure('repaired');
    expect(meter()[0]).toBe('C01/fresh-reading');
    ticket.measure();
    expect(meter()).toEqual(['C01/arrival-slip']);
    ticket.loadStrip();
    ticket.send('damaged');
    expect(ledger()).toEqual(['C02/a-damaged-twin','C02/last-four']);
    ticket.send('intact');
    expect(ledger()).toContain('C02/two-impressions');
    ticket.retry();
    expect(ledger()).toEqual(['C02/last-four']);
  });

  it('holds the Lamplighter until a timeout and clears the answer on reset', () => {
    const v = walk('span-works',true);
    move(v,'C09','C07','C06','C04');
    const q = v.instruments.quay;
    const read = () => keys(stationCalls(active(v),'The ARP Seal',q));
    expect(q.load('peer','unanswered','00:00:00:00:00:00')).toBe(true);
    expect(q.ask('ff:ff:ff:ff:ff:ff','192.0.2.20')).toBe(true);
    expect(read()).not.toContain('C04/no-answer');
    expect(q.listen()).toBe(true);
    expect(read()).toContain('C04/no-answer');
    q.reset();
    expect(read()).not.toContain('C04/no-answer');
  });

  for (const crew of ['span-works','courier-escort'] as const) {
    const span = crew==='span-works';
    it(crew+' · calls only the assigned crew at the open site', () => {
      const v = walk(crew,'canopy');
      const decision = v.reviewSignature(crew,null)!;
      expect(decision.beginWarning() && decision.confirm()).toBe(true);
      move(v,'C07');
      const court = () => keys(stationCalls(active(v),'The Switchmaster',v.instruments.court));
      expect(court().includes('C07/the-crew-awaits')).toBe(span);
      expect(court()).toContain('C07/elect-a-bridge');
      expect(v.instruments.court.choose('survivors')).toBe(true);
      expect(court()).toContain('C07/equal-priority');
      if (span) {
        expect(v.orders().match('A2','C1')).toBe('');
        expect(court()).not.toContain('C07/the-crew-awaits');
      }
      move(v,'C06','C04');
      const quay = () => keys(stationCalls(active(v),'The ARP Seal',v.instruments.quay));
      expect(quay().includes('C04/escorted-receipt')).toBe(!span);
    });
    for (const shutdown of [false,true]) {
      it(crew+' · '+(shutdown?'closed gate':'service')+' follows this run’s signed evidence only', () => {
        const v = boundHall(crew);
        const incident = reader(v).incident;
        expect(teller(active(v))).not.toContain('C11/the-local-test');
        expect(teller(active(v))).not.toContain('C11/prove-it-again');
        expect(keys(stationCalls(active(v),'The Recursive'))).toEqual(['C11/another-customer','C11/trace-my-steps']);
        const repair = shutdown ? null : 'spare-jack';
        if (repair) {
          expect(incident.change(repair)).toBe(true);
          expect(teller(active(v))).toContain('C11/the-local-test');
          if (span) expect(incident.span.install()).toBe(true);
          expect(teller(active(v)).includes('C11/prove-it-again')).toBe(span);
          expect(incident.send()).toBe(true);
          if (span) expect(incident.span.rehearse() && incident.span.converge() && incident.span.send()).toBe(true);
        }
        const choice = shutdown ? 'IC-E3' : span ? 'IC-E1' : 'IC-E2';
        const sign = v.reviewSignature(choice,repair)!;
        expect(sign.beginWarning() && sign.confirm() && v.continueVerdict()).toBe(true);
        expect(keys(stationCalls(active(v),'The Recursive'))).toEqual([]);
        if (shutdown) expect(v.postern().hearShutdown()).toBe(true);
        move(v,'C12');
        const before=v.capture(), run=active(v);
        const expected=endings[shutdown?2:span?0:1];
        expect(gate(run).filter(k=>endings.includes(k))).toEqual([expected]);
        expect(gate(run)).not.toContain('C12/at-the-next-hop');
        expect(v.capture()).toEqual(before);
        for (const fork of ['IC-B1','IC-B2'] as const) {
          const ids=run.choices[fork]!.evidenceIds;
          const evidence=run.journal.evidence.map(e=>ids.includes(e.id)?{...e,stale:true}:e);
          expect(gate({...run,journal:{...run.journal,evidence}})).toEqual(['C12/the-road-ahead']);
        }
        if (shutdown) expect(gate(run)).not.toContain('C12/two-destinations');
        else {
          expect(v.postern().send()).toBe(true);
          expect(gate(active(v))).toContain('C12/at-the-next-hop');
          expect(v.postern().file()).toBe(true);
        }
        const resumed = restored(v.capture());
        expect(gate(active(resumed))).toContain(expected);
        const replay = resumed.reviewReplay()!;
        expect(replay.beginWarning() && replay.confirm()).toBe(true);
        expect(gate(active(resumed))).toEqual([]);
      });
    }
  }
});
