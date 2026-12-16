// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import customs from '../../content/spec002/rooms/C01.json';
import letter from '../../content/spec002/quests/two-byte-letter.json';
import type { createCustomsTicket } from '../domain/customs-ticket';
import type { CityJournal, OutcomeEvent } from '../state/types';
import './two-byte-letter.css';

type Ticket = ReturnType<typeof createCustomsTicket>;
export interface LetterContext {
  /** Only the already validated physical outcome, never a retained instrument reading. */
  readonly handover?: OutcomeEvent | undefined;
  readonly earlier?: CityJournal['evidence'];
}
const hex = (value: number) => value.toString(16).padStart(2,'0').toUpperCase();
const binary = (value: number) => value.toString(2).padStart(8,'0');
const strip = customs.strip.octets;
export const slipTitle = 'X1 · ' + letter.name;

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', css = '') {
  const child = parent.ownerDocument.createElement(tag);
  child.className = css;
  child.textContent = text;
  parent.append(child);
  return child;
}

/** The punched copy uses the actual octets supplied to the C02 press. No script
 * derives bit order from a medium, or infers endpoint health from the pattern. */
function punch(leaf: HTMLElement) {
  const tape = add(leaf,'div','','letter-tape');
  tape.setAttribute('aria-hidden','true');
  for (const byte of strip) {
    const mark = add(tape,'div');
    add(mark,'strong',String.fromCharCode(byte));
    add(mark,'span',hex(byte));
    const dots = add(mark,'span','','letter-punches');
    for (const bit of binary(byte)) add(dots,'i').dataset['hole'] = bit;
  }
}

export function thresholdSlip(leaf: HTMLElement, handover: OutcomeEvent | undefined, compact = false) {
  add(leaf,'h3','R12 · Iron Threshold');
  if (handover?.route && (handover.outcome === 'E01' || handover.outcome === 'E02')) {
    const { route, outcome } = handover;
    add(leaf,'strong','Layer 1 · ' + route + ' · ' + outcome,'letter-seal');
    add(leaf,'p',letter.routes[route] + ' ' + letter.outcomes[outcome]);
    add(leaf,'p',letter.scope);
  } else add(leaf,'strong','Practice copy · No Underworld handover. Test the bench here.');
  punch(leaf);
  add(leaf,'p',customs.strip.label + ' · ' + strip.map(hex).join(' ') + ' · Two octets','letter-key');
  if (compact) return;
  const key = add(leaf,'details');
  add(key,'summary','Read the punched bits');
  add(key,'p',letter.strip);
  for (const byte of strip) add(key,'p',String.fromCharCode(byte) + ' · ' + hex(byte) + ' · ' + binary(byte).split('').join(' '),'post-octets');
}

export function yardReceipts(leaf: HTMLElement, ticket: Ticket) {
  add(leaf,'h3','C02 · Frame Foundry');
  add(leaf,'p',letter.envelope);
  if (!ticket.trace?.steps.length) add(leaf,'p','No frame observed on this bench.');
  for (const step of ticket.trace?.steps ?? []) {
    const rx = step.reception;
    if (!rx?.frame.highlight || !step.capture) continue;
    const { offset,octets } = rx.frame.highlight;
    const payload = Array.from(step.capture.subarray(offset,offset+octets),hex).join(' ');
    add(leaf,'p','Tick ' + step.tick + ' · ' + (rx.outcome === 'accept' ? '✓ Accepted' : '× Dropped')
      + ' · ' + payload + ' at offset ' + offset + ' · ' + rx.frame.capturedOctets + ' octets');
  }
  add(leaf,'p',letter.boundary);
}

export function priorLetterReadings(leaf: HTMLElement, earlier: CityJournal['evidence'] = []) {
  const readings = earlier.filter(e => e.profileId === letter.profile && e.caseId === letter.id);
  if (!readings.length) return;
  const pocket = add(leaf,'details');
  add(pocket,'summary','Previous visits · ' + readings.length + ' archived readings');
  add(pocket,'p','Earlier observations cannot stamp a new ticket. Use the current meter and carrier lamp first.');
  for (const entry of readings) {
    const record = add(pocket,'p');
    add(record,'strong',entry.roomId.slice(8) + ' · Attempt ' + entry.attempt + ' · Revision ' + entry.configurationRevision + ' · Tick ' + entry.tick);
    record.append(' · ' + entry.result + (entry.staleReason ? ' · ' + entry.staleReason : ''));
  }
}
