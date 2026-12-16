// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import room from '../../content/spec002/rooms/C03.json';
import type { createCustomsTicket } from '../domain/customs-ticket';
import type { LinkTraceStep } from '../domain/link-trace';
import type { BellClerk } from '../state/bell-clerk';
import type { LetterContext } from './two-byte-letter';

type Ticket = ReturnType<typeof createCustomsTicket>;

/** The transfer slip and the bench have different witnesses. The clock
 * dates the bench ticket. A current observation can still be a failure. */
export function customsProps(ticket: Ticket, handover: LetterContext['handover']) {
  const crossed = !!handover?.route && (handover.outcome === 'E01' || handover.outcome === 'E02');
  const fresh = !!ticket.reading || !!ticket.carrierReading;
  return {
    crossing: crossed, loan: crossed && handover.outcome === 'E02',
    fresh, old: !fresh && ticket.history.length > 0, unread: !fresh && !ticket.history.length,
    received: !!ticket.trace?.steps.some(step => step.reception),
  };
}

/** Both dies use the same supplied FCS. The comparator and pad reader
 * show the last receipt, the basket keeps every reject on this ticket. */
export function foundryProps(ticket: Ticket) {
  const steps = ticket.trace?.steps ?? [];
  const last = steps.at(-1);
  return {
    loaded: ticket.stripLoaded, printed: !!ticket.trace, stamped: ticket.certified,
    noFrame: !last?.reception, lastGood: last?.reception?.outcome === 'accept',
    lastBad: last?.reception?.outcome === 'drop',
    rejected: steps.some(step => step.reception?.outcome === 'drop'),
    forwarded: !!last?.egress.some(copy => copy.portId === 'spec002:receipt-desk'),
  };
}

/** The live bells and the mirror plates never lend each other evidence. */
export function exchangeProps(bell: LinkTraceStep | undefined, clerk: BellClerk) {
  const mirror = clerk.current()?.steps.at(-1);
  const live = room.stations;
  const row = (step: LinkTraceStep | undefined, mac: string, vid: number) =>
    step?.databaseAfter.rows.find(entry => entry.vid === vid && entry.mac === mac)?.portId;
  // Match the Before table too, when a plate is newly inserted or rewound.
  const rows = mirror?.databaseAfter.rows ?? clerk.plate.initial.fdb.map(entry => ({
    vid: entry.vlan, mac: entry.mac, kind: entry.kind, portId: 'spec002:' + entry.port,
  }));
  const port = (vid: number) => rows.find(entry => entry.vid === vid && entry.mac === live.B.mac)?.portId;
  const moving = clerk.plate.id === 'station-move';
  const values: Record<string, boolean> = {
    learnedA: row(bell, live.A.mac, 10) === live.A.portId,
    learnedB: row(bell, live.B.mac, 10) === live.B.portId,
    answer: bell?.ingressPortId === live.B.portId && bell.traceIndex > 0
      && bell.egress.some(copy => copy.portId === live.A.portId),
    row2: port(10) === live.B.portId, row6: port(10) === 'spec002:p6',
    otherB: port(20) === 'spec002:p3',
    samePort: !!mirror?.events.includes('filter-same-ingress'),
    pinned: rows.some(entry => entry.kind === 'static'),
    broadcast: !!mirror?.events.includes('broadcast-destination'),
    mirrored: !!mirror?.ingressPortId,
    relocated: moving && !!mirror,
    before: moving && clerk.position === 1, after: moving && clerk.position > 1,
  };
  for (let i = 0; i < 10; i++) values['tick' + i] = !!mirror && mirror.tick % 10 === i;
  return values;
}
