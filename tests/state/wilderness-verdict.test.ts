// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T161 · Exercise EW-B2 at preparation, signature and the protected choice service.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { IncidentPlan } from '../../src/domain/network/incident.ts';
import { createWildernessImageReader } from '../../src/state/migrations/wilderness-campaign.ts';
import { command, type AccordAccount, type AccordRequest } from '../../src/state/wilderness/binding.ts';
import type { WildernessSnapshot } from '../../src/state/wilderness/campaign-types.ts';
import { wildernessFollowUp } from '../../src/state/wilderness/follow-up.ts';
import { createVerdict, verdictDocket, type Verdict, type VerdictOption } from '../../src/state/wilderness/verdict.ts';
import { verdictWarning } from '../../src/state/wilderness/verdict-docket.ts';
import { rehearseHearing } from '../../src/state/wilderness/verdict-hearing.ts';
import { game } from '../app/wilderness/road-campaign.ts';
import './wilderness/verdict-origins.ts';

type Editable<T> = T extends string | number ? T : T extends object ? { -readonly [K in keyof T]: Editable<T[K]> } : T;
type Image = Editable<WildernessSnapshot>;
type Accord = IncidentPlan['accord'];
type Answer = Awaited<ReturnType<AccordAccount['submit']>>;
interface Case {
  id: string;
  variant: string;
  initial: { accord: Accord; verdict: string; origin: string; proofs: string[]; tickets: string[] };
  action: { choice: string; response: string };
  expected: { outcome: string; events: { missing?: string[] }[] };
}

const cases: Case[] = JSON.parse(readFileSync('tests/fixtures/spec007/T027/cases.json', 'utf8')).cases;
const objectives = Array.from({ length: 23 }, (_, i) => 'spec007:O' + String(i + 1).padStart(2, '0'));
const b1 = 'spec007:EW-B1', b2 = 'spec007:EW-B2', invitation = 'spec007:item-quartermasters-invitation';
const run = (image: Image) => image.episodes.spec007.activeRun!;
const segment = (image: Image) => run(image).activeSegment;
const click = { detail: 1, repeat: false };
const gap = { to: 'Atlas', condition: 'unverified-return', finding: 'missing-return-summary',
  retest: 'restore-summary-and-recheck-both-ways', certify: false } as const;
const reader = createWildernessImageReader();
const inspect = (image: Image) => reader.readNative(Buffer.from(JSON.stringify(image)));

// Start from T059's independent field records. Discard the entire sample
// hearing and awards. E1, E2 and E4 actually arrive without X6.
const { paths }: { paths(): Iterable<{ label: string; image: Image }> } =
  await import(new URL('../../docs/evidence/spec007/review/hearing-paths.mjs', import.meta.url).href);
const arrivals = new Map<string, Image>();
for (const { label, image } of paths()) {
  if (!label.startsWith('minimum/') || !label.endsWith('/core')) continue;
  const s = segment(image), collection = image.episodes.spec007.collection;
  run(image).safeState = 'stable-exploration';
  s.choices[b2] = null;
  s.journal.evidence = s.journal.evidence.filter(r => !['spec007:O24', 'spec007:lead-great-crossing'].includes(r.subjectId));
  image.outcomeHistory.pop();
  collection.itemIds = collection.itemIds.filter(id => id !== invitation);
  arrivals.set(label, image);
}

// Withdraw only the terminal row and its current reference. Keep the
// observations, tickets, map visits and signed Accord, including its O09 ID.
function omit(image: Image, subject: string) {
  const s = segment(image), id = s.proofs[subject];
  const index = s.journal.evidence.findIndex(r => r.id === id);
  expect(s.journal.evidence[index]).toMatchObject({ subjectId: subject, kind: 'proof', scope: 'core', staleReason: null });
  s.journal.evidence.splice(index, 1);
  delete s.proofs[subject];
}

const gates = new Set(['spec007:O04', 'spec007:O08', 'spec007:O17', 'spec007:O18', 'spec007:O23']);
const blocked = (id: string) => gates.has(id) || id === 'spec007:O09';
function unsigned(image: WildernessSnapshot) {
  const ledger = image.episodes.spec007;
  expect(ledger.activeRun!.activeSegment.choices[b2]).toBeNull();
  expect(ledger.collection.itemIds).not.toContain(invitation);
  expect(image.outcomeHistory.filter(e => e.episodeId === 'spec007')).toEqual([]);
  expect(ledger.activeRun!.activeSegment.journal.evidence.some(r => r.subjectId === 'spec007:O24')).toBe(false);
}

function preparation(desk: Verdict, plan: IncidentPlan, option: VerdictOption) {
  const trial = desk.rehearse(plan, { ipv6: option === 'spec007:EW-E3' });
  if (option === 'spec007:EW-E4' && trial) {
    expect(trial.readings).toEqual({ 'return-gap': {
      outward: ['M', 'G', 'L', 'H'], summaryAtL: null, replyAtM: false, elapsedMs: 12,
    } });
    expect(trial.eligible).toEqual([]);
    expect(desk.review(option)).toBeNull();
    expect(desk.report(gap)).toBe(true);
  }
  return desk.trial;
}

function awarded(image: WildernessSnapshot, initial: Image, option: VerdictOption, tickets: string[]) {
  const active = image.episodes.spec007.activeRun!, s = active.activeSegment, claim = s.choices[b2]!;
  const prior = segment(initial), accord = prior.choices[b1]!;
  expect(s.proofs).toEqual(prior.proofs);
  expect(s.choices[b1]).toEqual(accord);
  expect(claim).toMatchObject({ option, accordOperationId: accord.operationId,
    proofIds: objectives.map(id => prior.proofs[id]) });
  expect(new Set(claim.proofIds).size).toBe(23);
  expect(claim.ticketIds).toEqual(Object.fromEntries(tickets.map(id => [id, prior.proofs[id]])));
  expect(image.outcomeHistory).toEqual([...initial.outcomeHistory,
    { episodeId: 'spec007', runId: active.runId, segmentId: s.segmentId, operationId: claim.operationId }]);
  expect(image.episodes.spec007.collection.itemIds).toEqual([...initial.episodes.spec007.collection.itemIds, invitation]);
  expect(image.episodes.spec001).toEqual(initial.episodes.spec001);
  expect(image.episodes.spec002).toEqual(initial.episodes.spec002);
  const rows = s.journal.evidence.slice(prior.journal.evidence.length);
  const steps = {
    'spec007:EW-E1': ['static', 'letter4'],
    'spec007:EW-E2': ['dynamic', 'letter4'],
    'spec007:EW-E3': ['dynamic', 'letter4', 'letter6', 'bound'],
    'spec007:EW-E4': ['return-gap', 'report'],
  }[option];
  expect(rows.map(r => r.stepId)).toEqual([...steps, 'bundles']);
  expect(rows.at(-1)!.basisIds).toEqual(Object.values(claim.hearing));
  const result = wildernessFollowUp(image)!;
  if (option === 'spec007:EW-E4') {
    expect(claim.hearing).toEqual({ reportId: rows[1]!.id });
    expect(result.postern).toMatchObject({ onward: 'open', delivery: null,
      report: { fields: gap, evidenceId: rows[0]!.id } });
    expect(result.crossing).toMatchObject({ ipv4: { status: 'not verified' }, ipv6: { status: 'not verified' } });
    expect(active.safeState).toBe('safe-continue');
  } else {
    const trip = { status: 'verified', forward: ['M', 'G', 'L', 'H'], reply: ['H', 'L', 'R', 'G', 'M'] };
    expect(result.crossing!.ipv4).toMatchObject(trip);
    expect(result.crossing!.ipv6).toMatchObject(option === 'spec007:EW-E3' ? trip : { status: 'not verified' });
    expect(result.postern!.report).toBeNull();
  }
}

// Start with the actual confirmed body. Exercise the issuer even when the
// normal UI correctly prevents sending. Never let the client choose a user.
function submit(request: AccordRequest, tickets: string[], option: VerdictOption): Answer {
  const proposal: Image = JSON.parse(request.body).proof;
  const session = { generation: request.generation, revision: 1, adventureId: proposal.adventureId };
  expect(command(proposal, session, b2)).toEqual(request);
  const attempts: AccordRequest[] = [];
  const expected: [string, string, number, string][] = [];
  function reject(image: Image, code: string, path: string) {
    const result = inspect(image);
    if (result.status !== 'invalid') throw Error('Expected refusal at ' + path + ', got ' + result.status);
    expect([result.code, result.canAutosave, result.canReplace]).toEqual([code, false, false]);
    expect(result.path.startsWith(path)).toBe(true);
    expected.push([code, result.path, 422, 'invalid-choice']);
    attempts.push(command(image, session, b2));
  }

  const base = '/episodes/spec007/activeRun/activeSegment/';
  for (const [i, subject] of objectives.entries()) {
    const short = structuredClone(proposal);
    omit(short, subject);
    expect(segment(short).choices[b2]!.proofIds).toEqual(segment(proposal).choices[b2]!.proofIds);
    reject(short, gates.has(subject) ? 'objective' : subject === 'spec007:O09' ? 'measurement' : 'relationship',
      base + (blocked(subject) ? 'journal/evidence/' : 'choices'));

    // Keep every gate and all previous fieldwork valid, including O09.
    // Replace one citation with a real, current core proof for a ticket.
    // All 23 UUIDs remain distinct. Only the signature's argument is wrong.
    const wrong = structuredClone(proposal), s = segment(wrong), ids = s.choices[b2]!.proofIds;
    ids[i] = s.proofs['spec007:X1']!;
    expect(new Set(ids).size).toBe(23);
    expect(objectives.filter(key => !ids.includes(s.proofs[key]!))).toEqual([subject]);
    reject(wrong, 'relationship', base + 'choices');
  }

  for (const ticket of tickets) {
    const wrong = structuredClone(proposal), s = segment(wrong);
    s.choices[b2]!.ticketIds[ticket] = s.proofs['spec007:O01']!;
    reject(wrong, 'relationship', base + 'choices');
  }
  const changed = structuredClone(proposal);
  const step = option === 'spec007:EW-E4' ? 'report' : option === 'spec007:EW-E3' ? 'letter6' : 'letter4';
  const row = segment(changed).journal.evidence.find(r => r.subjectId === 'spec007:O24' && r.stepId === step)!;
  if (step === 'report') row.fields['certify'] = true;
  else row.fields['reply'] = ['H', 'L'];
  reject(changed, 'measurement', base + 'journal/evidence/');

  // Even a fully admitted image needs a matching key and protected Accord
  // inside the transaction. Neither rejection may reserve the real operation.
  attempts.push({ ...request, operationId: crypto.randomUUID() });
  expected.push(['ready', '', 422, 'invalid-choice']);
  const replaced = structuredClone(proposal), choices = segment(replaced).choices;
  choices[b1]!.operationId = choices[b2]!.accordOperationId = crypto.randomUUID();
  expect(inspect(replaced).status).toBe('ready');
  attempts.push(command(replaced, session, b2));
  expected.push(['ready', '', 409, 'wilderness-conflict']);

  const response: Answer & { attempts: typeof expected } = JSON.parse(execFileSync(process.env['NQ_PHP_BIN'] ?? 'php',
    ['-d', 'auto_prepend_file=', '-d', 'auto_append_file=', 'tests/state/wilderness/verdict-policy.php'],
    { input: JSON.stringify([request, attempts]), encoding: 'utf8', env: { LANG: 'C', LC_ALL: 'C' }, timeout: 45_000 }));
  expect(response.attempts).toEqual(expected);
  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ operationId: request.operationId, action: b2, revision: 1,
    signature: segment(proposal).choices[b2] });
  expect(response.decisions!.active.choices).toEqual(segment(proposal).choices);
  return response;
}

for (const accord of ['Link-State', 'DUAL'] as const) for (const ending of ['E1', 'E2', 'E3', 'E4'] as const) {
  describe('T161 · ' + accord + ' / EW-' + ending, () => {
    const option = ('spec007:EW-' + ending) as VerdictOption;
    const tickets = ending === 'E3' ? ['spec007:X1', 'spec007:X2', 'spec007:X6'] : ['spec007:X1', 'spec007:X2'];
    const plan: IncidentPlan = { accord, policy: 'reject', summary: ending === 'E4' ? 'withdrawn' : 'restored',
      ...(ending === 'E1' && { static: 's24' }) };
    const arrival = () => structuredClone(arrivals.get('minimum/' + accord + '/' + ending + '/core')!);
    const rows = cases.filter(c => c.initial.accord === accord && 'spec007:' + c.initial.verdict === option);
    const controls = rows.filter(c => c.variant === 'story' && c.initial.origin === 'blank');
    const omissions = rows.filter(c => c.variant === 'single-omission');

    it('matches the complete T027 control and signs once in guest memory', async () => {
      expect(controls).toHaveLength(1);
      expect(omissions).toHaveLength(23);
      expect(omissions.map(c => c.expected.events[0]!.missing)).toEqual(objectives.map(id => [id]));
      const initial = arrival(), host = game(initial), desk = createVerdict(host, () => true);
      unsigned(initial);
      expect(controls[0]).toMatchObject({ initial: { proofs: objectives.map(id => 'p' + id.slice(-2)),
        tickets: ending === 'E3' ? ['a2', 'a1', 'a6'] : ['a2', 'a1'] }, expected: { outcome: 'accepted' } });
      expect(Object.keys(segment(initial).proofs).filter(id => id.startsWith('spec007:X')).sort()).toEqual(tickets);
      expect(desk.docket()).toMatchObject({ accord, missing: [], verdict: null });
      expect(preparation(desk, plan, option)!.eligible).toContain(option);
      const warning = desk.review(option)!;
      expect(warning).toMatchObject({ option, account: false, separate: true, timed: false, focus: 'Back to preparation' });
      desk.cancel(warning);
      expect(await desk.confirm(warning, click)).toBe('blocked');
      expect(host.state.installs).toBe(0);
      const fresh = desk.review(option)!;
      expect(await desk.confirm(fresh, click)).toBe('signed');
      expect(await desk.confirm(fresh, click)).toBe('blocked');
      expect(host.state.installs).toBe(1);
      awarded(host.current(), initial, option, tickets);
      unsigned(initial);
    });

    it.each(omissions)('$id · refuses the exact missing proof before sending or installing', async row => {
      const missing = row.expected.events[0]!.missing![0]!;
      const image = arrival();
      omit(image, missing);
      unsigned(image);
      const before = JSON.stringify(image);
      const retained = objectives.filter(id => id !== missing);
      expect(Object.keys(segment(image).proofs).filter(id => id.startsWith('spec007:O')).sort()).toEqual(retained);
      expect(row.initial).toEqual({ ...controls[0]!.initial, proofs: retained.map(id => 'p' + id.slice(-2)) });
      expect(row.action).toEqual(controls[0]!.action);
      expect(row.expected).toMatchObject({ outcome: 'rejected', reason: 'missing-proof',
        residual: { saveWrites: 0, choiceWrites: 0, earned: [], newItems: [], verdict: null, invitation: false } });

      // Some one-proof deletions contradict a prior gate or the Accord.
      // Run the actual hearing rule on every projection, then distinguish
      // those defensive checks from playable, admitted W24 preparations.
      const docket = verdictDocket(run(image));
      expect(docket.missing.map(item => item.objectiveId)).toEqual([missing]);
      expect(docket.text).toContain(docket.missing[0]!.observe);
      const projected = rehearseHearing(run(image), plan, { ipv6: ending === 'E3' });
      expect(projected).toMatchObject({ complete: false, eligible: [] });
      expect(projected!.retest).toContain('docket');
      if (ending === 'E4') expect(projected!.report).toEqual(gap);
      const attempts: AccordRequest[] = [];
      const account: AccordAccount = {
        current: () => ({ generation: 1, revision: 1, adventureId: image.adventureId }),
        async submit(request) { attempts.push(request); throw Error('Incomplete signature sent'); },
      };
      for (const io of [undefined, account]) {
        const host = game(image), desk = createVerdict(host, () => true, io);
        const trial = preparation(desk, plan, option);
        if (blocked(missing)) {
          expect(desk.docket()).toBeNull();
          expect(trial).toBeNull();
        } else {
          expect(desk.docket()!.missing).toEqual(docket.missing);
          expect(trial).toMatchObject({ complete: false, eligible: [] });
        }
        expect(desk.review(option)).toBeNull();
        expect(await desk.confirm(verdictWarning(option, !!io, false), click)).toBe('blocked');
        expect(host.state.installs).toBe(0);
        expect(host.current()).toBe(image);
        expect(JSON.stringify(host.current())).toBe(before);
      }
      expect(attempts).toEqual([]);
    });

    it('requires X1 and X2 even with their objectives present, and X6 only for dual-stack delivery', () => {
      for (const ticket of tickets) {
        const image = arrival();
        omit(image, ticket);
        expect(verdictDocket(run(image)).missing).toEqual([]);
        const trial = rehearseHearing(run(image), plan, { ipv6: ending === 'E3' });
        if (ticket === 'spec007:X6') {
          // Retire its reward too. The dossier can still support EW-E2.
          const collection = image.episodes.spec007.collection;
          collection.itemIds = collection.itemIds.filter(id => id !== 'spec007:item-enchanted-measuring-tape');
          const desk = createVerdict(game(image), () => true);
          expect(preparation(desk, plan, option)!.eligible).toEqual(['spec007:EW-E2']);
          expect(desk.review(option)).toBeNull();
          expect(desk.review('spec007:EW-E2')).not.toBeNull();
        } else {
          expect(trial).toMatchObject({ complete: false, eligible: [] });
          expect(inspect(image).status).toBe('invalid');
        }
        unsigned(image);
      }
    });

    it('refuses substituted tickets and all 23 gaps at the service before signing the valid request', async () => {
      const initial = arrival(), host = game(initial);
      const sent: AccordRequest[] = [];
      let deliver!: (response: Answer) => void;
      const reply = new Promise<Answer>(resolve => { deliver = resolve; });
      const desk = createVerdict(host, () => true, {
        current: () => ({ generation: 1, revision: 1, adventureId: initial.adventureId }),
        submit(request) { sent.push(request); return reply; },
      });
      expect(preparation(desk, plan, option)!.eligible).toContain(option);
      const warning = desk.review(option)!;
      expect(warning.account).toBe(true);
      const pending = desk.confirm(warning, click);
      expect(sent).toHaveLength(1);
      expect(host.current()).toBe(initial);
      unsigned(host.current());
      deliver(submit(sent[0]!, tickets, option));
      expect(await pending).toBe('signed');
      expect(host.state.installs).toBe(1);
      expect(host.current()).toEqual(JSON.parse(sent[0]!.body).proof);
      awarded(host.current(), initial, option, tickets);
      unsigned(initial);
    }, 60_000);
  });
}
