// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { own, policy } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import type { FieldworkHost } from './fieldwork.ts';
import { admitWildernessCampaign } from './postern.ts';

function withQuests(image: WildernessSnapshot, completedQuestIds: readonly string[]) {
  const ledger = image.episodes.spec007, run = ledger.activeRun;
  if (!run) return null;
  const segment = run.activeSegment;
  const activeSegment = { ...segment, journal: { ...segment.journal, completedQuestIds } };
  const spec007 = { ...ledger, activeRun: { ...run, activeSegment } };
  return admitWildernessCampaign({ ...image, episodes: { ...image.episodes, spec007 } });
}

/** One mount. The field trial holds its original image by identity. A
 * completion updates the actual journal immediately without retiring that
 * trial. Only our own additions can be carried into its next submission.
 * Travel, changed rights and any other writer invalidate the old view. */
export function createQuestJournal(host: FieldworkHost, roomId: string) {
  let installed = host.current();
  let checked = installed && admitWildernessCampaign(installed);
  let view = checked;
  let disposed = false;
  function live() {
    return !disposed && checked?.episodeId === 'spec007' && checked.episodes.spec007.activeRun?.roomId === roomId
      && host.access.play?.roomId === roomId && installed === host.current() && agrees(installed, checked);
  }
  const ids = () => checked?.episodes.spec007.activeRun?.activeSegment.journal.completedQuestIds;
  function install(next: WildernessSnapshot | null) {
    if (!next || !installed || !live() || !host.replace(installed, next)) return false;
    installed = checked = next;
    return true;
  }
  const field: FieldworkHost = {
    access: {
      get play() { return host.access.play; },
      canVisitStation(expected, source) {
        return expected === view && live() && !!installed && !!host.access.canVisitStation?.(installed, source);
      },
    },
    current: () => live() ? view : null,
    replace(expected, next) {
      const retained = ids();
      if (view !== expected || !retained || !live()) return false;
      const run = next.episodes.spec007.activeRun;
      const prior = view.episodes.spec007.activeRun;
      if (!run || !prior || next.adventureId !== view.adventureId || next.episodeId !== 'spec007'
        || run.roomId !== roomId || run.runId !== prior.runId || run.activeSegment.segmentId !== prior.activeSegment.segmentId
        || !agrees(run.activeSegment.journal.completedQuestIds, prior.activeSegment.journal.completedQuestIds)) return false;
      if (!install(withQuests(next, retained))) return false;
      view = next;
      return true;
    },
  };
  return Object.freeze({
    field,
    completed(id: string) { return live() && !!ids()?.includes(id); },
    complete(id: string) {
      const prior = ids();
      if (!checked || !prior || own(policy.quests, id) !== roomId || !live()) return false;
      return prior.includes(id) || install(withQuests(checked, [...prior, id]));
    },
    dispose() { disposed = true; },
  });
}
export type QuestJournal = ReturnType<typeof createQuestJournal>;
