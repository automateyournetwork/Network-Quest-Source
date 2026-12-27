// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { enterPostern, returnPostern } from '../../../src/state/wilderness/postern.ts';
import type { AccessRepair } from '../../../src/state/city-signature.ts';
import type { CampaignState } from '../../../src/state/types.ts';
import { boundHall, move, reader, restored } from '../hall-walk.ts';
import start from '../../../desktop/tests/fixtures/direct-c01-free.json' with { type: 'json' };

type Visit = ReturnType<typeof restored>;
const arrival = vi.hoisted(() => ({ next: undefined as Visit | undefined }));
// The released test walk always starts at Customs. Start it instead from the
// guest's actual C01 after direct entry or Replay, leaving the walk unchanged.
vi.mock('../../../src/app/iron-city-visit', async original => {
  const game = await original<typeof import('../../../src/app/iron-city-visit')>();
  return { ...game, createGuestCityVisit(...args: Parameters<typeof game.createGuestCityVisit>) {
    const next = arrival.next;
    arrival.next = undefined;
    return next ?? game.createGuestCityVisit(...args);
  } };
});

function play(visit: Visit, ending: 'IC-E1' | 'IC-E2' | 'IC-E3', serviceRepair?: AccessRepair) {
  const span = ending === 'IC-E1';
  const repair = ending === 'IC-E3' ? null : serviceRepair ?? (span ? 'spare-jack' : 'port-reassignment');
  arrival.next = visit;
  expect(boundHall(span ? 'span-works' : 'courier-escort')).toBe(visit);
  const { incident } = reader(visit);
  if (repair) {
    expect(incident.change(repair)).toBe(true);
    if (span) expect(incident.span.install()).toBe(true);
    expect(incident.send()).toBe(true);
    if (span) expect(incident.span.rehearse() && incident.span.converge() && incident.span.send()).toBe(true);
  }
  const review = visit.reviewSignature(ending, repair)!;
  expect(review.beginWarning() && review.confirm() && visit.continueVerdict()).toBe(true);
  move(visit, 'C12');
  const desk = visit.postern();
  if (repair) expect(desk.send()).toBe(true);
  else expect(desk.hearShutdown()).toBe(true);
  const sent = visit.capture();
  if (repair) expect(desk.file()).toBe(true);
  return { sent, end: visit.capture() };
}

it('reproduces the isolated guest Postern examples with the released city instruments', () => {
  let serial = 0;
  const uuids = vi.spyOn(crypto, 'randomUUID').mockImplementation(() =>
    `00000052-0000-4000-8000-${String(++serial).padStart(12, '0')}`);
  try {
    const entry = () => restored(start as unknown as CampaignState);
    const span = play(entry(), 'IC-E1');
    const courier = play(entry(), 'IC-E2');
    const next = restored(span.end);
    const replay = next.reviewReplay()!;
    expect(replay.beginWarning() && replay.confirm()).toBe(true);
    const isolation = play(next, 'IC-E3');
    const samples = { span: span.end, courier: courier.end, unfiled: courier.sent, isolation: isolation.end };
    const raw = JSON.stringify(samples) + '\n';
    if (process.env['NQ_POSTERN_EXAMPLES']) writeFileSync(process.env['NQ_POSTERN_EXAMPLES'], raw, { flag: 'wx' });
    expect(readFileSync('tests/fixtures/spec007/T052/records.json', 'utf8')).toEqual(raw);
  } finally {
    uuids.mockRestore();
  }
});

it('accepts either repair for both service endings earned after replaying an isolation', () => {
  const shutdown = play(restored(start as unknown as CampaignState), 'IC-E3').end;
  expect(shutdown.episodes.spec002.archivedRuns).toHaveLength(0);
  expect(enterPostern(shutdown)).toMatchObject({ ok: false, reason: 'shutdown' });
  for (const origin of ['IC-E1', 'IC-E2'] as const) {
    for (const repair of ['spare-jack', 'port-reassignment'] as const) {
      const current = restored(shutdown);
      const replay = current.reviewReplay()!;
      expect(replay.beginWarning() && replay.confirm()).toBe(true);
      const { sent, end } = play(current, origin, repair);
      expect(enterPostern(sent)).toMatchObject({ ok: false, reason: 'unfiled' });
      const result = enterPostern(end);
      if (!result.ok) throw Error(result.message);
      expect(result.trip).toMatchObject({ origin, repair, runId: end.episodes.spec002.activeRun.runId });
      expect(returnPostern(end, result.trip)).toMatchObject({ ok: true });
      expect(returnPostern(shutdown, result.trip)).toMatchObject({ ok: false, reason: 'shutdown' });
      move(current, 'C11');
      expect(enterPostern(current.capture())).toMatchObject({ ok: false, reason: 'away' });
    }
  }
});
