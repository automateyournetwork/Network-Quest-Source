// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { parseIpv4Address } from './ipv4.ts';
import { formatIpv6Address, parseIpv6Address, parseIpv6Prefix } from './ipv6.ts';
import { InvalidTrial } from './ipv6-routing-mtu.ts';

export type Inspection = { readonly type: 'inspect' | 'validate' };
export type Refusal = Readonly<{
  outcome: 'authoring-error'; reason: string;
  events: readonly [{ readonly type: 'scenario.refused'; readonly field: string; readonly reason: string }];
  residual: Readonly<{ unchanged: true; learnerFailure: false; recovery: 'correct-input-and-reload';
    credit: 'none'; retry: true; saveWrites: 0 }>;
}>;
export type Result<E, R, O extends 'observed' | 'accepted' | 'rejected'> = Readonly<{
  outcome: O; reason?: never; events: readonly E[];
  residual: Readonly<R & { credit: O extends 'accepted' ? 'component-only' : 'none';
    retry: O extends 'rejected' ? true : false; saveWrites: 0 }>;
}>;
export type Control = Refusal | Result<{ readonly type: 'scenario.valid' }, { unchanged: true }, 'observed'>;

export function observed<const E, const R>(events: readonly E[], state: R): Result<E, R, 'observed'> {
  return { outcome: 'observed', events, residual: { ...state, credit: 'none', retry: false, saveWrites: 0 } };
}
export function accepted<E, const R>(events: readonly E[], state: R): Result<E, R, 'accepted'> {
  return { outcome: 'accepted', events, residual: { ...state, credit: 'component-only', retry: false, saveWrites: 0 } };
}
export function rejected<E, const R>(events: readonly E[], state: R): Result<E, R, 'rejected'> {
  return { outcome: 'rejected', events, residual: { ...state, credit: 'none', retry: true, saveWrites: 0 } };
}
export function valid(): Control {
  return observed([{ type: 'scenario.valid' }], { unchanged: true });
}

export function check(value: unknown, field: string, reason = 'outside-bridge-profile'): asserts value {
  if (!value) throw new InvalidTrial(field, reason);
}
function data(value: object, key: PropertyKey) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value');
}
export function record(value: unknown): value is object {
  return !!value && typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Reflect.ownKeys(value).every(key => data(value, key));
}
export function keys<K extends string>(value: unknown, ...names: K[]): value is Record<K, unknown> {
  return record(value) && Reflect.ownKeys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
}
export function list(value: unknown, max: number): value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length > max ||
    Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let i = 0; i < value.length; i++) if (!data(value, i)) return false;
  return true;
}
export function ipv6(value: unknown, field: string) {
  const ip = parseIpv6Address(value, 'author');
  check(ip.outcome === 'accepted', field, 'invalid-ipv6-address');
  return ip;
}
export function ipv4(value: unknown, field: string) {
  const ip = parseIpv4Address(value, 'author');
  check(ip.outcome === 'accepted', field, 'invalid-ipv4-address');
  return ip;
}

export const press = 'press.example.';
export const server = '198.51.100.7';
export const network = '2001:db8:23:64::/96';
export const wellKnown = '64:ff9b::/96';

// RFC 6052 §§2.2, 3.1. Only the isolated /96 is configured. TEST-NET-2
// must never be translated using the well-known prefix.
export function translationPrefix(value: unknown) {
  const field = 'topology.networkSpecificPrefix';
  check(value !== null && value !== undefined, field, 'missing-translation-prefix');
  const prefix = parseIpv6Prefix(value, 'network', 'author');
  check(prefix.outcome === 'accepted', field, 'invalid-translation-prefix');
  check(prefix.network !== wellKnown, field, 'non-global-server-with-well-known-prefix');
  check(prefix.network === network, field);
  return prefix;
}
export function synthesis() {
  const a = ipv4(server, 'dns.a');
  const prefix = translationPrefix(network);
  const value = prefix.first | BigInt(a.value);
  return { value, prefix, octetsHex: a.value.toString(16).padStart(8, '0'), address: formatIpv6Address(value)! };
}
