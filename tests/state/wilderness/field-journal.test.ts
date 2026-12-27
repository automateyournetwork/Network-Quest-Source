// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fieldHints from '../../../content/spec007/field-hints.json' with { type:'json' };
import { hintPage } from '../../../src/app/wilderness/hints.ts';
import { observatoryVisit } from '../../../src/app/wilderness/observatory-visit.ts';
import { own, policy } from '../../../src/services/wilderness-rules.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createFieldJournal, hintTitle } from '../../../src/state/wilderness/field-journal.ts';
import { levels, type FieldHintRoom, type HintRoom } from '../../../src/state/wilderness/hints.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { toCanopy } from '../../app/wilderness/observatory-campaign.ts';
import { game, segment } from '../../app/wilderness/road-campaign.ts';

const ids = Array.from({ length:24 }, (_, i) => 'W' + String(i+1).padStart(2,'0') as HintRoom);
const sample = (): WildernessSnapshot => JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-hearing.json','utf8'));
const journal = (image: WildernessSnapshot) => segment(image).journal;

function compare(good: WildernessSnapshot[], bad: WildernessSnapshot[]) {
  const reader = createWildernessImageReader();
  const bytes = [...good,...bad].map(image => Buffer.from(JSON.stringify(image)));
  const expected = bytes.map((raw, i) => {
    const result = reader.readNative(raw);
    expect(Buffer.from(result.originalBytes).equals(raw)).toBe(true);
    expect(result.canAutosave || result.canReplace).toBe(false);
    expect(result.status === 'ready', 'row ' + i).toBe(i < good.length);
    if (result.status === 'ready') expect(journal(result.snapshot)).toEqual(journal(good[i]!));
    return result.status === 'invalid' ? result.code : result.status;
  });
  const results = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',
    ['-d','auto_prepend_file=', '-d','auto_append_file=', 'tests/state/wilderness/campaign-parity.php'],
    { input:bytes.map(row => row.toString('base64') + '\n').join(''), encoding:'utf8', timeout:30_000 });
  expect(results.trim().split('\n').map(row => JSON.parse(row)[0])).toEqual(expected);
}

const required = {
  W03:'0000.0c07.ac1e', W04:'VLAN 40', W06:'/32', W07:'pad 16', W08:'RIPv2', W09:'8, 5, 9, 7',
  W10:'R3 and R2', W11:'Y as feasible backup', W12:'1921.6800.1001', W13:'64496', W14:'shorter AS path',
  W15:'shared /32', W16:'01:00:5e:01:01:01', W17:'1476', W18:'64496:112', W19:'2001:db8::1:0:0:1',
  W20:'fe80::e1', W21:'Neighbor Solicitation', W22:'192.0.2.23', W23:'2001:db8:23:64::c633:6407', W24:'Null0',
} satisfies Record<FieldHintRoom,string>;
type Deck = {
  cases: { id: string; model: string; sources: string[]; expected: unknown }[];
  sources: { id: string; edition: string; section: string; reference: string }[];
};

describe('T160 · graduated field help', () => {
  it('ties each new page to its reviewed model, worked cases and source sections', () => {
    const seen = new Set<string>(), bodies = new Set<string>();
    for (const room of Object.keys(required) as FieldHintRoom[]) {
      const section = fieldHints[room], page = hintPage({ room, attempt:7 })!;
      expect(page).toMatchObject({ room, attempt:7, stage:section.stage, title:section.title });
      expect(page.answer).toContain(required[room]);
      expect(hintPage({ room, attempt:0 })).toBeNull();
      for (const level of levels) {
        expect(page[level]).toEqual(section[level]);
        expect(page[level]).not.toMatch(/[{}]|undefined|NaN/i);
        bodies.add(page[level]);
      }
      const deck: Deck = JSON.parse(readFileSync('tests/fixtures/spec007/' + section.deck + '/cases.json','utf8'));
      for (const id of section.cases) {
        const row = deck.cases.find(row => row.id === id)!;
        expect(row.model, id).toBe('N' + room);
        expect(row.expected).toBeTruthy();
        expect(row.sources.length).toBeGreaterThan(0);
        for (const ref of row.sources) {
          const source = deck.sources.find(source => source.id === ref)!;
          for (const value of [source.edition,source.section,source.reference]) expect(value.trim()).toBeTruthy();
        }
        seen.add(id);
      }
    }
    expect(seen.size).toBe(66);
    expect(bodies.size).toBe(63);
  });
  it('retains old G1 stages and gives each room a recognized question with a readable history title', () => {
    expect(policy.rooms['spec007:W01'].stages).toEqual(['register','seal','arrival','departure','endpoints','ttl']);
    expect(policy.rooms['spec007:W02'].stages).toEqual(['fences','quilt','bridge',
      'cottage-Badgers','cottage-Herons','cottage-Voles','cottage-Wrens']);
    expect(policy.rooms['spec007:W05'].stages).toEqual(['ada','eels','adjacency','pair-1','outer-2','away-3',
      'pair-4','pair-5','pair-6','courier-1','release-1','practice-1']);
    for (const room of ids) {
      const key = 'spec007:' + room, stages = own(policy.rooms, key)!.stages;
      expect(stages.length).toBeGreaterThan(0);
      for (const stage of stages) {
        const title = hintTitle(key, stage);
        expect(title).not.toEqual(stage);
        expect(title).not.toMatch(/[{}]/);
      }
    }
  });
  it('records 72 disclosures once, fences stale visits and checks both native readers', () => {
    const host = game(sample()), bad: WildernessSnapshot[] = [];
    const initial = journal(host.current()).assistance;
    const admitted = [host.current()];
    for (const room of ids) {
      host.move(room, 'atlas');
      const key = 'spec007:' + room, stage = own(policy.rooms, key)!.stages[0]!;
      const ref = { room, stage, title:hintTitle(key, stage), attempt:1 };
      const book = createFieldJournal(host), before = host.current();
      expect(book.disclose({ ...ref, level:'answer' })).toBe(false);
      expect(book.disclose({ ...ref, level:'worked' })).toBe(false);
      expect(book.disclose({ ...ref, stage:'unknown-stage', level:'method' })).toBe(false);
      expect(host.current()).toBe(before);
      for (const level of levels) {
        expect(book.disclose({ ...ref, level })).toBe(true);
        const opened = host.current();
        expect(book.disclose({ ...ref, level })).toBe(true);
        expect(host.current()).toBe(opened);
        expect(book.history().at(-1)).toEqual({ ...ref, level });
      }
      expect(host.state.installs).toBe(admitted.length * 3);
      const finished = host.current();
      const expected = structuredClone(before);
      Object.assign(journal(expected), { assistance:journal(finished).assistance });
      expect(finished).toEqual(expected);
      admitted.push(finished);
      for (const edit of [{level:'worked'}, {roomId:'spec007:W99'}, {stage:'unknown-stage'}, {attempt:2}]) {
        const broken = structuredClone(finished);
        Object.assign(journal(broken).assistance.at(-1)!, edit);
        bad.push(broken);
      }
      book.dispose();
      expect(book.disclose({ ...ref, attempt:2, level:'method' })).toBe(false);
      expect(book.putNotes('Stale')).toBe(false);
      expect(host.current()).toBe(finished);
    }
    expect(journal(host.current()).assistance).toHaveLength(initial.length + 72);
    compare(admitted,bad);
  }, 30_000);

  it('keeps a live O09 trial across writing, compares only matching evidence and rejects stale edits', () => {
    const host = toCanopy(), book = createFieldJournal(host);
    const party = createWildernessParty(book.field), discoveries = createDiscoveryJournal(party.field);
    const visit = observatoryVisit(discoveries.field)!;
    visit.advance('inspect', visit.state);
    const controls = visit.state, page = hintPage({room:'W09', attempt:controls.attempt})!;
    const initial = host.current();
    expect(book.putNotes('\ud800')).toBe(false);
    expect(book.putNotes('🧭'.repeat(4097))).toBe(false);
    expect(book.propose(' ', 1)).toBe(false);
    expect(book.propose('a'.repeat(513), 1)).toBe(false);
    expect(host.current()).toBe(initial);
    expect(book.putNotes('🧭'.repeat(4096))).toBe(true);
    expect(book.putNotes('<label> & a second path')).toBe(true);
    expect(book.propose('The cut leaves two equal paths.', controls.attempt, 0)).toBe(true);
    expect(book.propose('Unrelated attempt.', controls.attempt + 1, 0)).toBe(true);
    expect(book.propose('Unrelated revision.', controls.attempt, 1)).toBe(true);
    expect(book.disclose({ ...page, level:'method' })).toBe(true);
    const notes = journal(host.current()), prior = notes.evidence.at(-1)!;
    expect(book.assess(notes.hypotheses[0]!.id, prior.id, 'supports')).toBe(false);
    expect(visit.state).toBe(controls);
    const before = { costs:{ B:8,C:5,D:9,E:7 }, pathsToD:['ACBD'] };
    const after = { costs:{ B:10,C:5,D:11,E:7 }, pathsToD:['ABD','ACED'] };
    for (const action of [{ type:'repair-and-predict', edit:{ 'C.area':0 }, before, after },
      'trace','cut','rebuild','file'] as const) visit.advance(action, visit.state);
    expect(visit.canOfferAccord()).toBe(true);
    const result = journal(host.current()), proof = result.evidence.find(row => row.subjectId === 'spec007:O09')!;
    expect(result.personalNotes).toBe(notes.personalNotes);
    expect(result.hypotheses).toEqual(notes.hypotheses);
    expect(result.assistance).toEqual(notes.assistance);
    for (const unrelated of result.hypotheses.slice(1)) expect(book.assess(unrelated.id, proof.id, 'supports')).toBe(false);
    const id = result.hypotheses[0]!.id;
    expect(book.assess(id, proof.id, 'supports')).toBe(true);
    expect(book.assess(id, proof.id, 'contradicts')).toBe(false);
    const finished = host.current();
    compare([finished],[]);
    host.state.allowed = false;
    expect(book.read()).toBeNull();
    expect(book.putNotes('Denied')).toBe(false);
    host.state.allowed = true;
    host.state.snapshot = structuredClone(finished);
    expect(book.putNotes('Stale')).toBe(false);
    expect(book.disclose({ ...page, level:'worked' })).toBe(false);
    expect(host.current()).toEqual(finished);
    visit.dispose();
    discoveries.dispose();
    party.dispose();
    book.dispose();
  });
});
