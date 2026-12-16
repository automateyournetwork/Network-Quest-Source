// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import script from '../../content/spec002/dialogue/canopy.json';
import { bridgeName, shortId, type CanopyReading, type Leaf } from './canopy-reading';

export type BowlSpeaker = keyof typeof script.speakers;
type Line = keyof typeof script.lines;
type Fields = Record<string, string | number | undefined>;

function caption(key: Line, fields: Fields = {}) {
  const { speaker, words } = script.lines[key];
  if (speaker !== 'tree' && speaker !== 'switchmaster') throw Error('Unknown Canopy speaker.');
  const text = words.replace(/\{(\w+)\}/g, (_, field: string) => {
    const value = fields[field];
    if (value === undefined) throw Error('Missing Canopy reading for ' + field);
    return String(value);
  });
  return { id: script.id + '-' + key, speaker, name: script.speakers[speaker], text, fixed: text === words } as const;
}

/** Read the same paused observation as the notebook. The Tree voices the
 * evidence. No dialogue line advances the rehearsal or the campaign. */
export function canopyExchange(view: CanopyReading, port: Leaf) {
  const leaf = view.leaves.find(item => item.id === port);
  if (!leaf) throw Error('Unknown port in the selected Canopy exercise.');
  const { name: station, peerId: peer, end, report, bridge, online, up, received, prior, transits } = leaf;
  const from = shortId(report.from), to = shortId(report.to);
  function greeting(): Line {
    if (!online) return 'silent';
    if (!view.root) return 'paused';
    if (!up) return 'unlit';
    if (port === 'C2' && peer === 'B2' && end.role === 'alternate') return 'listening';
    return received ? 'receiving' : 'sending';
  }
  function reading() {
    if (!online) return caption('absent', { from, to });
    if (!view.root) return caption('old', { from, to });
    const comparison = view.comparisons[0];
    if (view.exercise === 'crossed' && view.step && comparison?.decidingField === 'senderPortId') {
      const winner = view.leaves.find(other => other.end.portId === comparison.selectedPortId)!;
      return caption('tie', { winner: winner.id, sender: shortId(winner.report.from) });
    }
    if (up && !transits && end.ordinaryDataEligible) return caption('opposite', { port, peer });
    if (!bridge.rootPort) return caption('root', { station });
    const choice = { station, root: view.root, rootPort: shortId(bridge.rootPort), cost: bridge.rootCost };
    if (!prior && received && end.role === 'alternate' && report.costViaReceiver > bridge.rootCost) {
      return caption('cheaper', { ...choice, port, advertised: report.advertisedCost,
        receiving: end.receivingCost, total: report.costViaReceiver });
    }
    return caption('direct', choice);
  }
  function ending() {
    if (view.exercise === 'vlan') return caption('instance');
    if (view.exercise === 'crossed') return caption(view.step ? 'compared' : 'crossed');
    if (!view.step) return caption('predict');
    if (!view.root) return caption('step');
    if (!view.traffic) return caption('test');
    const { reply, probe } = view.traffic;
    if (view.confirmed && reply?.receipt) {
      const path = reply.hops.map(h => bridgeName(h.ingress.slice(0, -1))).join(' → ');
      return caption('delivered', { path, arrival: shortId(reply.receipt.receivedAt) });
    }
    if (!reply && probe.receipt) return caption('waiting', { destination: shortId(probe.receipt.receivedAt) });
    return caption('unconfirmed');
  }
  return [caption(greeting(), { port, station, from, to }), caption('reports'), caption('witness'), reading(), ending()];
}

export type BowlLine = ReturnType<typeof caption>;
