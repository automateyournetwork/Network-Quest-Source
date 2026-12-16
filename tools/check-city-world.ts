// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import world from '../content/spec002/world.json' with { type: 'json' };
import edges from '../content/spec002/walk-edges.json' with { type: 'json' };
import catalog from '../content/spec002/catalog.json' with { type: 'json' };
import policy from '../src/services/campaign-policy.generated.json' with { type: 'json' };

/** Match the authored routes to both the reviewed graph and the save contract. */
export function checkCityWorld(candidate = world) {
  const known = new Set(catalog.entries.filter(item => item.kind === 'room').map(item => item.id));
  const passages = new Set(edges.map(({from, to}) => from + '/' + to));
  const names = new Set<string>();
  const readable = (text: string) => typeof text === 'string' && !!text.trim();
  if (candidate.episodeId !== 'spec002' || known.size !== 12 || passages.size !== 14
    || candidate.door.from !== 'spec001:R12' || candidate.door.to !== policy.entryRoomId
    || candidate.boundary.roomId !== policy.posternFiling.roomId || !readable(candidate.boundary.notice)
    || candidate.boundary.name !== 'Endless Wilderness') throw new Error('Invalid Iron City boundaries');
  for (const room of candidate.rooms) {
    if (!known.delete(room.id) || names.has(room.name) || ![room.name, room.tip, room.instrument, room.scene].every(readable)
      || !Object.hasOwn(policy.cityEntries, room.id + '.entry')) throw new Error('Invalid station ' + room.id);
    names.add(room.name);
  }
  for (const edge of candidate.walkEdges) {
    const expected = edge.from === 'spec002:C02' ? 'spec002:O01' : edge.from === 'spec002:C03' ? 'spec002:O02' : undefined;
    if (!passages.delete(edge.from + '/' + edge.to) || edge.requires !== expected || !readable(edge.name)) {
      throw new Error('Invalid city passage ' + edge.from + '/' + edge.to);
    }
  }
  if (known.size || passages.size) throw new Error('Missing Iron City station or passage');
  const jobs = Object.entries(policy.hearingDocket.jobsByCharter);
  if (Object.keys(candidate.charters).length !== jobs.length) throw new Error('Unexpected charter count');
  for (const [key, job] of jobs) {
    const charter = candidate.charters[key as keyof typeof candidate.charters];
    if (!charter || charter.roomId !== job.roomId || charter.questId !== job.questId
      || ![charter.name, charter.job, charter.jobNote, charter.action, charter.actionNote].every(readable)) {
      throw new Error('Invalid charter ' + key);
    }
  }
}
