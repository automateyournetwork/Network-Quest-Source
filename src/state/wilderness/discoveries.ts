// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import book from '../../../content/spec007/discoveries.json' with { type: 'json' };
import { own, policy } from '../../services/wilderness-rules.ts';
import { agrees } from '../city-outcomes.ts';
import { freezeMigration } from '../save-migrations.ts';
import type { WildernessSnapshot } from './campaign-types.ts';
import type { FieldworkHost } from './fieldwork.ts';
import { admitWildernessCampaign } from './postern.ts';

const entries = freezeMigration(structuredClone(book.discoveries));
export type Discovery = typeof entries[number];

function withFinds(image: WildernessSnapshot, discoveryIds: readonly string[], compendiumIds: readonly string[]) {
  const ledger = image.episodes.spec007, run = ledger.activeRun;
  if (!run) return null;
  const segment = run.activeSegment;
  const activeSegment = { ...segment, journal: { ...segment.journal, discoveryIds } };
  const collection = { ...ledger.collection, compendiumIds };
  const spec007 = { ...ledger, activeRun: { ...run, activeSegment }, collection };
  return admitWildernessCampaign({ ...image, episodes: { ...image.episodes, spec007 } });
}

/** Keep a trial's original image stable while recording finds in the actual
 * journal. Only this controller can add discoveries. Their pages can already
 * belong to a companion or contain several finds, including earlier runs. */
export function createDiscoveryJournal(host: FieldworkHost) {
  let installed = host.current();
  let checked = installed && admitWildernessCampaign(installed);
  const roomId = checked?.episodes.spec007.activeRun?.roomId;
  let view = checked;
  let disposed = false;
  function live() {
    return !disposed && !!roomId && checked?.episodeId === 'spec007' && host.access.play?.roomId === roomId
      && installed === host.current() && agrees(installed, checked);
  }
  function install(next: WildernessSnapshot | null) {
    if (!next || !installed || !live() || !host.replace(installed, next)) return false;
    installed = checked = next;
    return true;
  }
  const field: FieldworkHost = {
    access: {
      get play() { return live() ? host.access.play : null; },
      canVisitStation(expected, source) {
        return expected === view && live() && !!installed && !!host.access.canVisitStation?.(installed, source);
      },
    },
    current: () => live() ? view : null,
    replace(expected, next) {
      if (view !== expected || !checked || !live()) return false;
      const run = next.episodes.spec007.activeRun, prior = view.episodes.spec007.activeRun;
      if (!run || !prior || next.adventureId !== view.adventureId || next.episodeId !== 'spec007'
        || run.roomId !== roomId || run.runId !== prior.runId || run.activeSegment.segmentId !== prior.activeSegment.segmentId
        || !agrees(run.activeSegment.journal.discoveryIds, prior.activeSegment.journal.discoveryIds)
        || !agrees(next.episodes.spec007.collection.compendiumIds, view.episodes.spec007.collection.compendiumIds)) return false;
      const { activeRun, collection } = checked.episodes.spec007;
      if (!activeRun || !install(withFinds(next, activeRun.activeSegment.journal.discoveryIds, collection.compendiumIds))) return false;
      view = next;
      return true;
    },
  };
  const local = () => live() ? entries.filter(item => item.roomId === roomId) : [];
  function discover(verb: string, targetId: string, action: string) {
    const item = local().find(({ trigger }) => trigger.verb.toLowerCase() === verb
      && trigger.targetId === targetId && trigger.action === action);
    if (!item || !checked) return false;
    const rule = own(policy.discoveries, item.id);
    if (!rule || rule.roomId !== roomId || rule.compendiumId !== item.compendiumId) return false;
    const { activeRun, collection } = checked.episodes.spec007;
    const found = activeRun!.activeSegment.journal.discoveryIds;
    if (found.includes(item.id)) return true;
    const pages = new Set(collection.compendiumIds).add(item.compendiumId);
    return install(withFinds(checked, [...found, item.id], [...pages]));
  }
  function pages() {
    if (!checked || !live()) return null;
    const { activeRun, archivedRuns } = checked.episodes.spec007;
    const found = activeRun!.activeSegment.journal.discoveryIds;
    const past = new Set<string>();
    const segments = [...activeRun!.archivedSegments, ...archivedRuns.flatMap(run => [...run.archivedSegments, run.activeSegment])];
    for (const { journal } of segments) for (const id of journal.discoveryIds) past.add(id);
    return entries.filter(item => found.includes(item.id) || past.has(item.id))
      .map(item => ({ item, current: found.includes(item.id), historical: past.has(item.id) }));
  }
  return Object.freeze({ field, local, discover, pages, dispose() { disposed = true; } });
}
export type DiscoveryJournal = ReturnType<typeof createDiscoveryJournal>;
