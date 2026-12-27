// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import roster from '../../../content/spec007/production.json' with { type: 'json' };
import book from '../../../content/spec007/quests.json' with { type: 'json' };
import maximum from '../../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json' with { type: 'json' };
import { acornVault, nssaSwim } from '../../../src/app/wilderness/council-quests.ts';
import { frozenBough } from '../../../src/app/wilderness/pass-quest.ts';
import { miragePool } from '../../../src/app/wilderness/temples-quest.ts';
import type { QuestPage } from '../../../src/app/wilderness/quest.ts';
import { councilVisit, type CouncilAction } from '../../../src/app/wilderness/council-visit.ts';
import { passVisit, type PassAction } from '../../../src/app/wilderness/pass-visit.ts';
import { templesVisit } from '../../../src/app/wilderness/temples-visit.ts';
import type { TempleAnswer } from '../../../src/domain/network/isis.ts';
import { createWildernessImageReader } from '../../../src/state/migrations/wilderness-campaign.ts';
import type { WildernessSnapshot } from '../../../src/state/wilderness/campaign-types.ts';
import { createDiscoveryJournal } from '../../../src/state/wilderness/discoveries.ts';
import { createWildernessParty } from '../../../src/state/wilderness/party.ts';
import { createQuestJournal } from '../../../src/state/wilderness/quest-journal.ts';
import { previewWildernessReplay, worldLocation } from '../../../src/state/wilderness/run.ts';
import { toCouncil } from './council-campaign.ts';
import { toPass } from './pass-campaign.ts';
import { city, game, segment } from './road-campaign.ts';
import council from '../../fixtures/spec007/T015/cases.json' with { type: 'json' };
import pass from '../../fixtures/spec007/T016/cases.json' with { type: 'json' };
import temples from '../../fixtures/spec007/T017/cases.json' with { type: 'json' };

const ids = ['spec007:SQ09', 'spec007:SQ10', 'spec007:SQ11', 'spec007:SQ12'] as const;
const [squirrel, nessa, sia, mirage] = ids;
const entries = Object.values(book.quests).slice(8, 12);
const factories = [acornVault, nssaSwim, frozenBough, miragePool];
const paths = [
  [['Keep both type 3 cards', 'Keep only the default']],
  [['Print type 5', 'Keep it inside', 'Check the range']],
  [['Active · Still waiting', 'Stuck at R11', 'Replay with a route reply']],
  ['Cinder at L1','1921.6800.9001.03'].flatMap(a => ['Dune at L2','1921.6800.2001.04'].map(b => ['The shared LAN',a,b])),
];
function read(page: QuestPage | null, ...steps: string[]) {
  const text = [];
  for (const move of [...steps, null]) {
    if (!page) throw Error('Missing quest page');
    text.push(page.heading, ...page.lines);
    if (move !== null) page = page.actions?.[move]?.() ?? null;
  }
  return text.join(' ');
}
function mount(host: ReturnType<typeof game>) {
  const party = createWildernessParty(host), discovery = createDiscoveryJournal(party.field);
  const quests = createQuestJournal(discovery.field, host.current().episodes.spec007.activeRun!.roomId);
  function find() {
    const { id, trigger } = discovery.local()[0]!;
    expect(discovery.discover(trigger.verb.toLowerCase(), trigger.targetId, trigger.action)).toBe(true);
    return id;
  }
  return { quests, party, find };
}
const completed = (s: WildernessSnapshot) => segment(s).journal.completedQuestIds;
const election = (name: string) => structuredClone(council.cases.find(c => c.id === 'NW10.' + name)!.action) as CouncilAction;
const detour = (name: string) => structuredClone(pass.cases.find(c => c.id === 'NW11.' + name)!.action) as PassAction;

describe('T153 · Forest side quests', () => {
  it.each(ids)('%s follows the T028 roster and cites reviewed right and wrong cases', id => {
    const i = ids.indexOf(id), item = entries[i]!;
    expect(item).toMatchObject({ ...roster.sideQuests[8 + i], id });
    const room = roster.rooms.find(r => r.id === item.roomId)!;
    expect(room.ruleId).toBe(item.ruleId);
    expect(room.props.find(p => p.id === item.propId)?.name).toBe(item.prop);
    expect(roster.characters.find(c => c.id === item.hostId)?.name).toBe(item.host);
    const examples = [...council.cases, ...pass.cases, ...temples.cases].filter(c => item.cases.includes(c.id));
    expect(examples).toHaveLength(item.cases.length);
    expect(examples.every(row => 'spec007:' + row.model === item.ruleId && row.sources.length)).toBe(true);
    expect(new Set(examples.map(row => row.expected.outcome))).toEqual(new Set(['accepted','rejected']));
  });

  it.each(ids)('%s reaches only reviewed solutions, with feedback on every other branch', id => {
    const i = ids.indexOf(id), success: string[][] = [];
    function explore(page: QuestPage | null, path: string[]) {
      if (!page || path.length > 4) throw Error('No end at ' + path.join(' / '));
      const actions = Object.entries(page.actions ?? {});
      expect(page.lines.length).toBeGreaterThan(0);
      for (const line of [page.heading,...page.lines,...Object.keys(page.actions ?? {})]) {
        expect(line.trim()).not.toMatch(/^$|undefined|\bnull\b|\[object/);
      }
      if (page.complete) {
        expect(actions).toHaveLength(0);
        success.push(path);
      }
      for (const [key, next] of actions) explore(next(), [...path, key]);
    }
    explore(factories[i]!(), []);
    expect(success).toEqual(paths[i]);
  });

  it('keeps the default when the ordinary network summary disappears', () => {
    const scene = read(acornVault(), ...paths[0]![0]!);
    for (const name of ['stub', 'total']) {
      const row = council.cases.find(c => c.id === 'NW10.area.' + name)!;
      const map = row.expected.events.find(e => e.type === 'area.filtered');
      if (!map || !('keep' in map) || !map.keep) throw Error('Missing stub map');
      expect(map.keep).toContain('stub-exit');
      expect(scene).toContain(map.keep.includes('remote-network') ? '10.30.1.0/24 and 0.0.0.0/0' : '0.0.0.0/0 alone');
    }
    expect(read(acornVault(), 'Keep both type 3 cards','Keep both type 3 cards')).toContain('hides the ordinary');
    expect(read(acornVault(), 'Keep both type 3 cards','Bar both type 3 cards')).toContain('a way out');
    expect(read(acornVault(), 'Admit types 4 and 5 too')).toContain('type 5 external route');
  });
  it('follows the actual external through P set, P clear and suppression, separately from the ABR default', () => {
    const scene = read(nssaSwim(), ...paths[1]![0]!);
    const translated = council.cases.find(c => c.id === 'NW10.area.translate')!.expected.events
      .find(e => e.type === 'nssa.translation');
    if (!translated || !('result' in translated) || !translated.result || typeof translated.result !== 'object')
      throw Error('Missing translation');
    const copy = translated.result;
    expect(scene).toContain('(' + copy.advertiser + ') advertises type ' + copy.type + ' for ' + copy.prefix);
    expect(scene).toContain('address ' + copy.forwardingAddress + ', metric type ' + copy.metricType +
      ', cost ' + copy.metric + ' and tag ' + copy.tag);
    expect(scene).toContain('type 7 default also has P clear');
    expect(scene).toContain('range blocks translation even with P set');
    expect(read(nssaSwim(), 'Send type 7 across')).toContain('inside this area');
    expect(read(nssaSwim(), 'Print type 5', 'Print type 5 again')).toContain('Clearing P blocks translation');
  });
  it('checks both acknowledgements and the limit, then replays a timely route reply', () => {
    const scene = read(frozenBough(), ...paths[2]![0]!);
    const silent = pass.cases.find(c => c.id === 'NW11.query.silent')!;
    for (const e of silent.expected.events) {
      if ('t' in e && e.t) expect(scene).toContain(e.t + ' s');
    }
    expect(scene).toContain('N is stuck in active at R11, awaiting Z');
    expect(scene).toContain('cannot see inside Z');
    const answered = pass.cases.find(c => c.id === 'NW11.query.late')!;
    const route = answered.expected.events.find(e => e.type === 'route.passive');
    if (!route || !('fd' in route) || !('via' in route)) throw Error('Missing reply');
    expect(scene).toContain('passive via ' + route.via);
    expect(scene).toContain('new feasible distance of ' + route.fd);
    expect(read(frozenBough(),'Stuck already')).toContain('One second short');
    expect(read(frozenBough(),'Active · Still waiting','Use Z on receipt')).toContain('Two receipts, no route');
  });
  it('shows the pseudonode ID at every level and time for both names and LAN IDs', () => {
    const events = temples.cases.find(c => c.id === 'NW12.dis.election')!.expected.events;
    for (const path of paths[3]!) {
      const scene = read(miragePool(), ...path);
      for (const e of events) {
        if (e.type !== 'dis.elected' || !('pseudonode' in e) || !e.pseudonode) continue;
        expect(scene).toContain(e.timeS + ' s · ' + e.level + ' · ' + e.pseudonode.originator + ' · ' + e.pseudonode.id);
      }
      expect(scene).toContain('no backup DIS');
    }
    expect(read(miragePool(), 'A standby router')).toContain('pseudonode representing the shared LAN');
    expect(read(miragePool(), 'A backup DIS')).toContain('no backup');
    expect(read(miragePool(), 'The shared LAN','Brine keeps L1')).toContain('95 beats Brine’s 64');
    expect(read(miragePool(), 'The shared LAN','Cinder at L1','Ash keeps L2')).toContain('higher MAC wins');
  });

  it.each([null,'Link-State','DUAL'] as const)('keeps all four quest IDs and three room visits disjoint under %s', async accord => {
    const host = await toCouncil(accord, accord === 'DUAL' ? city('courier') : accord ? city('span') : undefined);
    const original = host.current(), before = segment(original);
    const order = accord === 'Link-State' ? [nessa,squirrel] : [squirrel,nessa];
    const councilDesk = mount(host), c = councilVisit(councilDesk.quests.field)!;
    const act = (action: CouncilAction) => c.advance(action, c.state);
    if (accord) {
      act('inspect');
      expect(act(election('election.preemption'))?.phase).toBe('failed');
    }
    const saved = c.state;
    expect(councilDesk.quests.complete(order[0]!)).toBe(true);
    const first = councilDesk.find();
    expect(councilDesk.party.choose(['spec001:CH03'])).toBe(true);
    expect(c.state).toBe(saved);
    expect(segment(host.current()).proofs).toEqual(before.proofs);
    if (accord) {
      expect(act('retry')?.stale[0]?.trace).toBe(saved.trace);
      act('inspect');
      act(election('election.timeline'));
      act(election('area.stub-order'));
      if (accord === 'Link-State') act(election('range.gaps'));
      expect(act('file')?.phase).toBe('proven');
      expect(!!c.state.abr).toBe(accord === 'Link-State');
    } else expect(c.state.phase).toBe('unsigned');
    const councilProofs = segment(host.current()).proofs;
    expect(councilDesk.quests.complete(order[1]!)).toBe(true);
    expect(segment(host.current()).proofs).toEqual(councilProofs);
    host.move('W12');
    expect(councilDesk.quests.complete(squirrel)).toBe(false);

    const templeDesk = mount(host), t = templesVisit(templeDesk.quests.field)!;
    const a = temples.cases.find(x => x.id === 'NW12.proof.core')!.action.answer as TempleAnswer;
    const exits = (i: number) => ({ sphinxATT: a.attachment.sphinxATT[i]!, reedDefault: a.attachment.reedDefault[i]! });
    t.advance('lift', t.state);
    t.advance({ type:'carve', net:a.net, frame:a.frame }, t.state);
    t.advance({ type:'match', neighbors:a.neighbors, ...exits(0) }, t.state);
    const loss = t.advance({ type:'predict', ...exits(1) }, t.state);
    expect(templeDesk.quests.complete(mirage)).toBe(true);
    const second = templeDesk.find();
    expect(t.state).toBe(loss);
    expect(segment(host.current()).proofs).toEqual(councilProofs);
    t.advance({ type:'predict', ...exits(2) }, t.state);
    expect(t.advance('file',t.state)?.phase).toBe('proven');
    const templeProofs = segment(host.current()).proofs;
    host.move('W11');

    const passDesk = mount(host), p = passVisit(passDesk.quests.field)!;
    if (accord) for (const step of ['inspect', detour('pass.cross'), 'cut'] as const) p.advance(step, p.state);
    const pending = p.state;
    const third = passDesk.find();
    expect(passDesk.quests.complete(sia)).toBe(true);
    expect(p.state).toBe(pending);
    expect(segment(host.current()).proofs).toEqual(templeProofs);
    if (accord) {
      p.advance('lookup', p.state);
      if (accord === 'DUAL') p.advance(detour('hub.sealed'), p.state);
      expect(p.advance('file',p.state)?.phase).toBe('proven');
      expect(!!p.state.stub).toBe(accord === 'DUAL');
    } else expect(p.state.phase).toBe('unsigned');
    const run = segment(host.current());
    expect(run.choices).toEqual(before.choices);
    expect(run.journal.completedQuestIds).toEqual([...order,mirage,sia]);
    expect(run.journal.discoveryIds).toEqual([first,second,third]);
    expect(host.current().player.activeAllyIds).toEqual(['spec001:CH03']);
    expect(!!run.proofs['spec007:O10']).toBe(!!accord);
    expect(!!run.proofs['spec007:O11']).toBe(!!accord);
    expect(run.proofs['spec007:O12']).toBeTruthy();
    expect(host.current().outcomeHistory).toEqual(original.outcomeHistory);
    for (const earlier of ['spec001','spec002'] as const) expect(host.current().episodes[earlier]).toEqual(original.episodes[earlier]);
    host.move('W09');
    host.move('W10');
    expect(councilDesk.quests.field.current()).toBeNull();
    const returned = mount(host);
    expect(returned.quests.completed(squirrel)).toBe(true);
    expect(returned.quests.completed(nessa)).toBe(true);
    expect(councilVisit(returned.quests.field)?.state.phase).toBe(accord ? 'proven' : 'unsigned');
    expect(segment(host.current()).proofs).toEqual(run.proofs);
  });

  it.each(['revoked','pending','departed','replaced','edited','refused','disposed'])(
    'guards fieldwork and the quest journal when the visit is %s', async issue => {
      const host = await toPass('DUAL');
      host.state.snapshot = structuredClone(host.current());
      const quests = createQuestJournal(host, 'spec007:W11'), trial = passVisit(quests.field)!;
      const current = trial.advance('inspect', trial.state)!;
      const installs = host.state.installs;
      if (issue === 'revoked') host.state.allowed = false;
      if (issue === 'pending') expect(host.access.travel.begin({ kind:'walk',roomId:'spec007:W09' }).ok).toBe(true);
      if (issue === 'departed') { host.move('W09'); host.move('W11'); }
      if (issue === 'replaced') host.state.snapshot = structuredClone(host.current());
      if (issue === 'edited') Object.assign(segment(host.current()).choices['spec007:EW-B1']!, { option:'Link-State' });
      if (issue === 'refused') host.state.refuse = true;
      if (issue === 'disposed') quests.dispose();
      expect(quests.complete(sia)).toBe(false);
      expect(completed(host.current())).toEqual([]);
      expect(host.state.installs).toBe(installs);
      if (issue === 'refused') {
        expect(trial.state).toBe(current);
        host.state.refuse = false;
        expect(quests.complete(sia)).toBe(true);
      } else {
        expect(trial.advance(detour('pass.cross'), current)).toBeNull();
        expect(quests.field.current()).toBeNull();
      }
    });

  it.each(entries)('allows only its own room to file $id, once', async item => {
    const host = item.roomId === 'spec007:W11' ? await toPass(null) : await toCouncil(null);
    if (item.roomId === 'spec007:W12') host.move('W12');
    const { quests } = mount(host);
    const previous = host.current(), next = structuredClone(previous);
    Object.assign(segment(next).journal, { completedQuestIds: [item.id] });
    for (const other of entries.filter(row => row.roomId !== item.roomId)) expect(quests.complete(other.id)).toBe(false);
    expect(host.current()).toBe(previous);
    expect(quests.complete(item.id)).toBe(true);
    const after = host.current();
    expect(after).toEqual(next);
    expect(quests.complete(item.id)).toBe(true);
    expect(host.current()).toBe(after);
    // A trial must not replace the journal through its private view.
    const prior = quests.field.current()!, forged = structuredClone(prior);
    Object.assign(segment(forged).journal, { completedQuestIds: [item.id] });
    expect(quests.field.replace(prior, forged)).toBe(false);
    expect(host.current()).toBe(after);
  });

  it.each(['return','replay'] as const)('protects the signed verdict and archives all four quests on %s', kind => {
    const host = game(maximum as unknown as WildernessSnapshot);
    const original = host.current(), before = segment(original);
    expect(before.choices['spec007:EW-B2']?.option).toBe('spec007:EW-E3');
    for (const item of entries) {
      host.move(item.roomId.slice(8),'atlas');
      const quests = createQuestJournal(host,item.roomId);
      expect(quests.complete(item.id)).toBe(true);
      quests.dispose();
    }
    const image = host.current(), activity = worldLocation(image)!.safeState;
    expect(completed(image)).toEqual(ids);
    expect(segment(image).choices).toEqual(before.choices);
    expect(segment(image).proofs).toEqual(before.proofs);
    expect(segment(image).journal.evidence).toEqual(before.journal.evidence);
    expect(image.outcomeHistory).toEqual(original.outcomeHistory);
    const preview = previewWildernessReplay(image, activity, kind);
    if (!preview.ok) throw Error(preview.reason);
    const result = preview.decide(image, activity, { kind:'confirm', operationId:crypto.randomUUID(),
      segmentId:crypto.randomUUID(), ...(kind === 'replay' && { runId:crypto.randomUUID() }) });
    if (!result.ok) throw Error(result.reason);
    const ledger = result.snapshot.episodes.spec007;
    const previous = kind === 'return' ? ledger.activeRun!.archivedSegments.at(-1) : ledger.archivedRuns.at(-1)?.activeSegment;
    expect(previous).toEqual(segment(image));
    expect(completed(result.snapshot)).toEqual([]);
  });

  it('both native readers admit each quest and reject duplicate or unvisited IDs', async () => {
    const images = [];
    for (const item of entries) {
      const host = item.roomId === 'spec007:W11' ? await toPass('DUAL') : await toCouncil('Link-State');
      if (item.roomId === 'spec007:W12') host.move('W12');
      const { quests } = mount(host);
      expect(quests.complete(item.id)).toBe(true);
      images.push(host.current());
      for (const invalid of [[item.id,item.id],['spec007:SQ13']]) {
        const copy = structuredClone(host.current());
        Object.assign(segment(copy).journal, { completedQuestIds:invalid });
        images.push(copy);
      }
    }
    const reader = createWildernessImageReader(), bytes = images.map(image => Buffer.from(JSON.stringify(image)));
    const statuses = bytes.map(data => reader.readNative(data).status);
    expect(statuses).toEqual(Array(4).fill(['ready','invalid','invalid']).flat());
    const result = execFileSync(process.env['NQ_PHP_BIN'] ?? 'php', ['-d','auto_prepend_file=','-d','auto_append_file=',
      'tests/state/wilderness/campaign-parity.php'], { input: bytes.map(data => data.toString('base64')).join('\n') + '\n',
      encoding:'utf8', env:{ LANG:'C', LC_ALL:'C' }, timeout:30_000 });
    expect(result.trim().split('\n').map(line => JSON.parse(line)[0] === 'ready')).toEqual(statuses.map(s => s === 'ready'));
  });
});
