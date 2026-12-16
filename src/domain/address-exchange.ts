// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C03.json';
import type { scenarioTopology } from '../content/schema-types.generated';
import { pressSpecimen } from './customs-ticket';
import { ethernetFcs } from './ethernet-integrity';
import { createForwardingDatabase, type VlanPortStates } from './forwarding-database';
import { replayLinkTrace, type LinkTrace, type LinkTraceAction } from './link-trace';

type Station = keyof typeof room.stations;
const scenario = { profileId: room.profile, caseId: room.case, configurationRevision: 1 };
export interface ExchangeAttempt {
  readonly attempt: number;
  readonly trace: LinkTrace | undefined;
  /** One entry per send. Null records a send made without a prediction. */
  readonly predictions: readonly (readonly string[] | null)[];
}

function stationFrame(sender: Station) {
  const capture = pressSpecimen('intact');
  const receiver = sender === 'A' ? 'B' : 'A';
  for (const [station, offset] of [[receiver, 0], [sender, 6]] as const) {
    capture.set(room.stations[station].mac.split(':').map(b => Number.parseInt(b, 16)), offset);
  }
  if (sender === 'B') {
    // On the reply, reverse IPv4 endpoints and UDP ports around the same NQ letter.
    // Swapping the two addresses preserves the IPv4 header checksum.
    const source = capture.slice(26, 30), sourcePort = capture.slice(34, 36);
    capture.copyWithin(26, 30, 34);
    capture.set(source, 30);
    capture.copyWithin(34, 36, 38);
    capture.set(sourcePort, 36);
  }
  capture.set(ethernetFcs(capture.subarray(0, -4)), capture.length - 4);
  return capture;
}

export function createAddressExchange(attempt = 1, observe?: (trace: LinkTrace, prediction: readonly string[] | null) => void) {
  const previous: ExchangeAttempt[] = [];
  let current: ExchangeAttempt = { attempt, trace: undefined, predictions: [] };
  let actions: LinkTraceAction[] = [];

  function send(sender: Station, prediction?: readonly string[]) {
    const database = createForwardingDatabase(room.bridgeId, 0, room.dynamicLifetimeTicks);
    if (database.kind === 'authoring-error') return { ...database, stepId: null };
    const tick = actions.length;
    const action: LinkTraceAction = { kind: 'receive', stepId: `${sender}-to-${sender === 'A' ? 'B' : 'A'}-${tick}`,
      tick, ingressPortId: room.stations[sender].portId, capture: stationFrame(sender), captureFcs: 'included' };
    const next = replayLinkTrace({ ...scenario, attempt: current.attempt,
      topology: room.topology as scenarioTopology, bridges: [{ database, states: room.portStates as VlanPortStates }] }, [...actions, action]);
    if (next.kind === 'link-trace') {
      current = { attempt: current.attempt, trace: structuredClone(next), predictions: [...current.predictions, prediction ? [...prediction] : null] };
      actions.push(action);
      observe?.(next, prediction ?? null);
    }
    return next;
  }
  function retry(registerUsed = false) {
    if (!current.trace && !registerUsed) return;
    previous.push(current);
    current = { attempt: current.attempt + 1, trace: undefined, predictions: [] };
    actions = [];
  }
  return {
    send, retry,
    get context() {
      return { ...scenario, roomId: room.topology.roomId, observerId: room.bridgeId, attempt: current.attempt, nextIndex: actions.length };
    },
    get current() { return structuredClone(current); },
    get attempts(): readonly ExchangeAttempt[] { return structuredClone([...previous, current]); },
  };
}
