// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import deck from '../../content/spec002/exhibits/guard-reports.json';

type Port = (typeof deck.ports)[keyof typeof deck.ports];
type Observation = (typeof deck.events)[keyof typeof deck.events];
export type WatchReport = { port: Port; event: Observation };
export type Entry = {
  finding: keyof typeof deck.findings;
  residual: keyof typeof deck.residuals;
  response: keyof typeof deck.responses;
};

function record<T extends object>(rows: T, key: string) {
  if (!Object.hasOwn(rows, key)) throw new Error('Missing watch record ' + key);
  return rows[key as keyof T];
}

export const reports = deck.cases.map(({ id, title, port, event }) => ({
  id, title, port: record(deck.ports, port), event: record(deck.events, event),
}));

/** The Root Court's closed Rapid PVST+ deck. Read the feature, prior role and
 * observation together. A mirror sees arrivals before local handling. */
export function readWatch({ port, event }: WatchReport): Entry {
  const { protection, portFast, beforeRole } = port;
  if (beforeRole === 'designated' && 'ingressBpdus' in event) {
    if (portFast && event.kind === 'host-link-up' && event.ingressBpdus === 0
        && (protection === 'none' || protection === 'bpdu-guard-interface')) {
      return { finding: protection === 'none' ? 'portfast' : 'bpdu-guard-idle',
        residual: 'edge-forwarding-with-stp', response: 'file-edge' };
    }
    if (event.kind === 'wire-receipt' && event.ingressBpdus === 1) {
      if (portFast && protection === 'bpdu-guard-interface') {
        return { finding: 'bpdu-guard-triggered', residual: 'interface-error-disabled', response: 'inspect-edge' };
      }
      if (portFast && protection === 'bpdu-filter-global-default') {
        return { finding: 'global-filter-loses-operational-edge', residual: 'filter-inactive-normal-stp', response: 'review-filter' };
      }
      if (!portFast && protection === 'bpdu-filter-interface') {
        return { finding: 'interface-filter', residual: 'bpdu-tx-rx-suppressed', response: 'review-filter' };
      }
    }
  }
  if (beforeRole === 'designated' && protection === 'root-guard' && 'receivedRootPriorityWithVid' in event) {
    const { localRootPriorityWithVid: local, receivedRootPriorityWithVid: received } = event;
    if (received < local) return { finding: 'root-guard-triggered', residual: 'vlan-root-inconsistent', response: 'review-root' };
    if (received > local) return { finding: 'root-guard-idle', residual: 'vlan-designated-forwarding', response: 'file-normal' };
  }
  if (beforeRole === 'alternate' && protection === 'loop-guard' && 'receiveInfoExpired' in event && event.linkUp) {
    return event.receiveInfoExpired
      ? { finding: 'loop-guard-triggered', residual: 'vlan-loop-inconsistent', response: 'inspect-peer' }
      : { finding: 'loop-guard-idle', residual: 'vlan-alternate-discarding', response: 'file-normal' };
  }
  if (event.kind === 'state-only' && !beforeRole && !protection && portFast === null) {
    return { finding: 'insufficient-evidence', residual: 'vlan-discarding-cause-unknown', response: 'request-port-report' };
  }
  throw new Error('Unsupported watch records');
}
