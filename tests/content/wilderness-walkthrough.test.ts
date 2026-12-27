// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { walkthroughs } from '../../src/manual/wilderness/walkthrough';
import { chapters } from '../../src/manual/wilderness/manuscript';
import { rooms } from '../../content/spec007/map.json';
import { rooms as practices } from '../../content/spec007/practices.json';
import { quests } from '../../content/spec007/quests.json';
import { discoveries } from '../../content/spec007/discoveries.json';
import { items } from '../../content/spec007/items.json';
import { routes } from '../../content/spec007/dispatches.json';
import { policy } from '../../src/services/wilderness-rules';
import { wildernessStart } from '../../src/app/wilderness/entry';
import { campaignRoomAccess } from '../../src/state/wilderness/access';
import { admitWildernessCampaign } from '../../src/state/wilderness/postern';
import { inspectRoads } from '../../src/state/wilderness/gates';
import { previewWildernessReplay, worldLocation } from '../../src/state/wilderness/run';

type Walk = (typeof walkthroughs)[number];
type Block = Walk['body'][number];
type Line = Extract<Block, { paragraph: unknown }>['paragraph'];
const words = (line: Line) => line.map(word => typeof word === 'string' ? word :
  'href' in word ? word.label : 'press' in word ? word.press : word.named).join('');
const linesOf = (block: Block): Line[] => 'paragraph' in block ? [block.paragraph] : 'heading' in block ? [[block.heading]]
  : 'steps' in block ? [...block.steps] : block.entries.flatMap(({ term, lines }) => [[term], ...lines]);
const page = (id: string) => walkthroughs.find(walk => walk.id === id)!;
const text = (id: string) => page(id).body.flatMap(linesOf).map(words).join('\n');
const entries = (id: string) => page(id).body.flatMap(block => 'entries' in block ? block.entries : []);
const whole = walkthroughs.map(walk => walk.title + '\n' + text(walk.id)).join('\n');
const everyLine = walkthroughs.flatMap(walk => walk.body.flatMap(linesOf));
const buttons = [...new Set(everyLine.flatMap(line => line.flatMap(word =>
  typeof word === 'string' || 'href' in word ? [] : ['press' in word ? word.press : word.named])))];
const ids = walkthroughs.flatMap(walk => [walk.id, ...walk.body.flatMap(block =>
  'id' in block ? [block.id] : 'entries' in block ? block.entries.flatMap(({ id }) => id ? [id] : []) : [])]);
const faq = readFileSync('public/guides/wilderness/faq.txt', 'utf8');
const read = (name: string) => admitWildernessCampaign(JSON.parse(readFileSync(
  'specs/007-network-endless-wilderness/contracts/examples/campaign-' + name + '.json', 'utf8')))!;
const range = (letter: string, from: number, to: number) => Array.from({ length: to - from + 1 },
  (_, i) => 'spec007:' + letter + String(from + i).padStart(letter === 'O' ? 2 : 1, '0'));

/** One ticket's heading, prose and steps. */
function ticket(key: string) {
  const { body } = page('walk-tickets');
  const first = body.findIndex(block => 'heading' in block && block.id === 'walk-' + key);
  const next = body.findIndex((block, i) => i > first && 'heading' in block);
  return body.slice(first, next < 0 ? undefined : next).flatMap(linesOf).map(words).join('\n');
}

describe('Optional, recovery and replay walkthroughs', () => {
  it('has stable, separate addresses for every item', () => {
    expect(walkthroughs.map(walk => walk.id)).toEqual(['walk-reading', 'walk-start', 'walk-tickets', 'walk-practices',
      'walk-quests', 'walk-discoveries', 'walk-recovery', 'walk-returns', 'walk-return', 'walk-replay']);
    expect(new Set(ids).size).toBe(ids.length);
    const taken = new Set(chapters.map(chapter => chapter.id));
    expect(ids.filter(id => taken.has(id) || !/^walk-[A-Za-z\d-]+$/.test(id))).toEqual([]);
    for (const link of everyLine.flatMap(line => line.flatMap(word => typeof word !== 'string' && 'href' in word ? [word] : []))) {
      expect(ids, link.label).toContain(link.href.slice(1));
    }
    for (const [prefix, count] of [['X',8], ['P',24], ['SQ',16]] as const) {
      expect(ids.filter(id => new RegExp('^walk-' + prefix + '\\d+$').test(id)), prefix).toHaveLength(count);
    }
  });

  it('uses labels the game can print', () => {
    const folders = ['src/app/wilderness', 'src/ui/wilderness', 'src/state/wilderness', 'src/state/wilderness/tickets'];
    const source = [...folders.flatMap(folder => readdirSync(folder).filter(name => name.endsWith('.ts'))
      .map(name => readFileSync(folder + '/' + name, 'utf8'))), ...['title', 'game-frame', 'adventure-frame'].map(name => readFileSync('src/ui/' + name + '.ts', 'utf8')),
      readFileSync('src/app/episode-preview.ts', 'utf8')].join('\n');
    const entryLabels = new Set([...Object.values(practices).map(p => p.entry),
      ...Object.values(quests).map(q => q.entry)]);
    const known = new Set([...entryLabels, ...Object.values(practices).map(p => 'Practice · ' + p.title),
      ...Object.values(quests).map(q => 'Side quest · ' + q.title), wildernessStart.label]);
    const quoted = (label: string) => ["'", '"', '`'].some(mark => source.includes(mark + label + mark));
    const missing = buttons.filter(label => {
      if (known.has(label) || quoted(label)) return false;
      const target = /^Use (.+)$/.exec(label)?.[1];
      if (target && quoted(target)) return false;
      const go = /^(Walk|Fast travel) to (.+)$/.exec(label);
      if (go) return !source.includes(go[1] + ' to ') || !rooms.some(room =>
        go[2] === room.id.slice(-3) + (go[1] === 'Walk' ? ' · ' + room.name : ''));
      return true;
    });
    // These are assembled from a prefix. The browser walk presses or reads each one.
    expect(missing.sort()).toEqual(['Resume Level 3 · The Endless Wilderness', 'Resume at']);
    expect(source).toContain("'Resume at '");
    expect(readFileSync('src/app/wilderness/launcher.ts', 'utf8')).toContain("? 'Resume' : 'Start') + ' Level 3 · The Endless Wilderness'");
  });

  it('names each ticket, its room, its reward and whether the road needs it', () => {
    const award = (key: string) => items.find(item => item.award === 'spec007:' + key)?.name.replace(/^The /, 'the ');
    for (const [key, code] of Object.entries({ X1:'W04', X2:'W03', X3:'W03', X4:'W18', X5:'W16', X6:'W17', X7:'W24', X8:'W06' })) {
      const copy = ticket(key);
      const room = rooms.find(({ id }) => id === 'spec007:' + code)!;
      expect(copy, key).toContain(code + ' · ' + room.name);
      expect(copy, key).toContain('FAQ [' + key + '].');
      const tool = award(key);
      if (tool) expect(copy, key).toContain('You receive ' + tool + '.');
      else expect(copy, key).not.toContain('You receive');
      const need = key === 'X1' || key === 'X2' ? 'Required · ' : key === 'X6' ? 'Needed only for' : 'Optional · ';
      expect(copy.split('\n')[1]!.startsWith(need), key).toBe(true);
    }
    expect(ticket('X6')).toContain('EW-E3 fieldwork');
    // Two desks are shared. Each filing cost is read from the desk itself.
    for (const [key, file] of [['X2','gatehouse-reader'], ['X3','island-reader'], ['X8','wan-reader'], ['X4','tenant-reader']] as const) {
      expect(readFileSync('src/app/wilderness/' + file + '.ts', 'utf8'), key).toMatch(new RegExp('Filing ' + key + ' retires'));
      expect(ticket(key), key).toMatch(new RegExp(key === 'X2' ? 'filing X2 retires' : 'Filing ' + key + ' retires'));
    }
  });

  it('lists every practice and side quest at its own desk with a spoiler code', () => {
    const rows = entries('walk-practices');
    expect(rows).toHaveLength(Object.keys(practices).length);
    for (const [code, item] of Object.entries(practices)) {
      const row = rows.find(({ id }) => id === 'walk-P' + code.slice(1))!;
      expect(row.term).toBe(code + ' · ' + rooms.find(({ id }) => id === item.roomId)!.name);
      expect(words(row.lines[0]!)).toBe('Choose ' + item.entry.split(' ')[0] + ', then ' + item.entry +
        ', then Practice · ' + item.title + '.');
      expect(words(row.lines[1]!)).toContain('FAQ [P' + code.slice(1) + '].');
    }
    const favours = entries('walk-quests');
    expect(favours).toHaveLength(Object.keys(quests).length);
    for (const [key, item] of Object.entries(quests)) {
      const row = favours.find(({ id }) => id === 'walk-' + key)!;
      expect(row.term).toContain(item.title + ' · ' + item.roomId.slice(-3));
      expect(words(row.lines[0]!)).toContain(item.entry + ', then Side quest · ' + item.title + '.');
      expect(words(row.lines[1]!)).toContain('FAQ [' + key + '].');
    }
    const [practice, quest] = ['practice', 'quest'].map(name => readFileSync('src/app/wilderness/' + name + '.ts', 'utf8'));
    expect(practice).toContain('Take your time. Practice leaves your progress unchanged.');
    expect(text('walk-practices')).toContain('Take your time. Practice leaves your progress unchanged.');
    for (const line of ['Side quest complete · Recorded in this expedition’s journal.', '· Complete']) {
      expect(quest).toContain(line);
      expect(text('walk-quests')).toContain(line);
    }
    expect(page('walk-practices').title).toBe('Twenty-four practices');
    expect(page('walk-quests').title).toBe('Sixteen side quests');
  });

  it('counts the discoveries without giving away one hiding place', () => {
    const copy = text('walk-discoveries');
    expect(copy).toContain('There are ' + discoveries.length + ' discoveries, at least one in every room.');
    const pairs = rooms.filter(({ id }) => discoveries.filter(row => row.roomId === id).length === 2).map(({ id }) => id.slice(-3));
    expect(copy).toContain(pairs.slice(0, -1).join(', ') + ' and ' + pairs.at(-1) + ' hide two.');
    expect(rooms.every(({ id }) => [1,2].includes(discoveries.filter(row => row.roomId === id).length))).toBe(true);
    for (const { title, reply, fact, trigger, clue } of discoveries) {
      for (const secret of [title, reply, fact, trigger.action, clue]) expect(whole).not.toContain(secret);
    }
    for (const word of ['History', 'Current and history']) {
      expect(readFileSync('src/app/wilderness/discoveries.ts', 'utf8')).toContain("'" + word + "'");
      expect(copy).toContain(word);
    }
  });

  it('keeps every answer behind the FAQ warning and points to codes that exist', () => {
    expect(whole).not.toMatch(/(?:\d{1,3}\.){3}\d{1,3}|(?:[\da-f]{2}:){5}[\da-f]{2}|2001:db8|\b(?:64510|64498|1476|1,476|10050|10051|401|402)\b|tag (?:77|88)|VLAN \d|TTL \d|(?:[A-Z] → ){2}|living globe|1, 3, 4, 3|Quartermaster.s Invitation/i);
    for (const { reply, report, filed } of Object.values(routes)) {
      for (const secret of [reply, report, filed]) expect(whole).not.toContain(secret);
    }
    // The recorded winning choices from the FAQ’s own browser walk.
    const visits: Record<string, { activities: Record<string, string[]> }> =
      JSON.parse(readFileSync('docs/evidence/spec007/T196/optional.json', 'utf8')).visits;
    for (const { activities } of Object.values(visits)) for (const [id, route] of Object.entries(activities)) {
      if (id.startsWith('D')) continue;
      const row = [...entries('walk-practices'), ...entries('walk-quests')].find(entry => entry.id === 'walk-' + id)!;
      for (const answer of route.slice(2)) expect(row.lines.map(words).join(' '), id).not.toContain(answer);
    }
    const codes = [...new Set(whole.match(/\[[A-Z]+\d*\]/g))];
    expect(codes.length).toBeGreaterThan(50);
    for (const code of codes) expect(faq, code).toMatch(new RegExp('^\\' + code.replace(']', '\\]'), 'm'));
  });

  it('starts, refuses and tours exactly where the game does', () => {
    expect(text('walk-start')).toContain(wildernessStart.label);
    expect(rooms.filter(({ id }) => campaignRoomAccess(id, {}) === 'play').map(({ id }) => id.slice(-3))).toEqual(['W01','W02','W03']);
    expect(text('walk-reading')).toContain('W01 to W03 are open to everyone. From W04 on');
    const journey = readFileSync('src/app/wilderness/journey.ts', 'utf8');
    expect(journey).toContain("'Replace this adventure · Begin at the Outer Postern'");
    // An open expedition is offered its own room and no fresh start.
    expect(journey).toMatch(/if \(resume\.ok\) return;[\s\S]+direct\(occupied/);
    expect(journey).toContain('The return routes did not load. Close the register and try again.');
    expect(text('walk-recovery')).toContain('The return routes did not load. Close the register and try again.');
    // Only a walk carries its own Retry. The Atlas and title offer the button again.
    expect(journey.match(/'Retry'/g)).toHaveLength(1);
    expect(readFileSync('src/ui/wilderness/atlas.ts', 'utf8')).not.toContain("'Retry'");
    const travel = readdirSync('src/state/wilderness').filter(name => name.endsWith('.ts'))
      .map(name => readFileSync('src/state/wilderness/' + name, 'utf8')).join('\n');
    for (const line of ['The room did not load. Try again or continue where you are.',
      'Journey cancelled. Your previous location is still available.']) {
      expect(travel).toContain(line);
      expect(text('walk-recovery')).toContain(line);
    }
  });

  it('retires and keeps the same things as the state code', () => {
    const { history, collection } = policy;
    const row = (term: string) => entries('walk-returns').find(entry => entry.term === term)!.lines.map(words);
    const proofs = row('Field proofs'), tickets = row('Tickets'), wake = row('Where you wake up');
    expect([...history.return.retained].sort()).toEqual(
      [...range('O',1,8), 'spec007:X1', 'spec007:X2', 'spec007:X3', 'spec007:X8'].sort());
    expect(history.replay.retained).toEqual([]);
    expect(wake).toEqual([
      'Return · ' + history.return.roomId.slice(-3) + ' · The Observatory of the Open Shortest Path, in the same run.',
      'Replay · ' + history.replay.roomId.slice(-3) + ' · The Outer Postern, in a new run.']);
    expect(proofs).toEqual(['Return · Keeps O01 to O08 if you earned them. Retires O09 to O24.', 'Replay · Retires O01 to O24.']);
    expect(tickets).toEqual(['Return · Keeps X1, X2, X3 and X8 if you filed them. Retires X4, X5, X6 and X7.',
      'Replay · Retires all eight. X1 and X2 must be done again.']);
    expect(text('walk-tickets')).toContain('stays filed until you use one of the two returns');

    const before = read('hearing');
    const { activeRun: run, collection: kit } = before.episodes.spec007;
    const activity = worldLocation(before)!.safeState;
    for (const kind of ['return', 'replay'] as const) {
      const plan = previewWildernessReplay(before, activity, kind);
      if (!plan.ok) throw Error('Expected a preview after the first accord');
      const kept = Object.keys(run!.activeSegment.proofs).filter(id => (history[kind].retained as readonly string[]).includes(id));
      expect(plan.retained).toEqual(kept);
      expect(plan.dispatch === 'preserved').toBe(kind === 'return');
      const done = plan.decide(before, activity, kind === 'return'
        ? { kind: 'confirm', operationId: '9d5b4c62-6e0a-4e6e-9d5b-1a7d1f2c3b4a', segmentId: '3f0e8f54-0c3e-4b1e-8a55-6b7c8d9e0f1a' }
        : { kind: 'confirm', operationId: '9d5b4c62-6e0a-4e6e-9d5b-1a7d1f2c3b4a', segmentId: '3f0e8f54-0c3e-4b1e-8a55-6b7c8d9e0f1a',
          runId: '5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d' });
      if (!done.ok) throw Error('Expected the confirmed return');
      const after = done.snapshot.episodes.spec007;
      const { journal, choices, proofs: left } = after.activeRun!.activeSegment;
      expect(Object.keys(left)).toEqual(kept);
      expect(Object.values(choices)).toEqual([null, null]);
      // Side quests, notes and hints start clean. Tools and friends stay.
      expect([journal.discoveryIds, journal.completedQuestIds, journal.hypotheses, journal.assistance]).toEqual([[], [], [], []]);
      expect(journal.personalNotes).toBe('');
      expect(after.collection).toEqual(kit);
      expect(done.snapshot.episodes.spec001).toEqual(before.episodes.spec001);
      expect(done.snapshot.episodes.spec002).toEqual(before.episodes.spec002);
      const listed = inspectRoads(after.activeRun!).rooms;
      if (kind === 'return') {
        expect(after.activeRun!.runId).toBe(run!.runId);
        expect(after.activeRun!.origin).toEqual(run!.origin);
        expect(listed.map(room => room.roomId).sort()).toEqual(inspectRoads(run!).rooms.map(room => room.roomId).sort());
        expect(listed.some(room => !room.gate.open)).toBe(true);
        // Both buttons remain before the next accord.
        expect(previewWildernessReplay(done.snapshot, worldLocation(done.snapshot)!.safeState, 'return').ok).toBe(true);
      } else {
        expect(after.activeRun!.runId).not.toBe(run!.runId);
        expect(listed.map(room => room.roomId)).toEqual(['spec007:W01']);
        expect(previewWildernessReplay(done.snapshot, worldLocation(done.snapshot)!.safeState, 'replay')).toMatchObject({ ok: false });
      }
    }
    expect(collection.itemIds).toHaveLength(items.length);
    const slot = readFileSync('src/ui/wilderness/slot.ts', 'utf8');
    for (const line of ['Earned credit kept', 'Earned credit retired', 'Cancelled. No changes requested.', 'Eligible dispatch',
      'Historical exercise', 'Past Wilderness segments', 'Replay opens after the first accord of this run.']) {
      expect(slot).toContain(line);
      expect(whole).toContain(line);
    }
  });
});
