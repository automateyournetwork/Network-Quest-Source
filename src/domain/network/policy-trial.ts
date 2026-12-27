// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** NW15 v1 uses one-based paper ticks. All exercises have a fresh clock and no save side effects. */
export type Fields = Record<string, unknown>;
export type PolicyEvent = Readonly<Fields & { type: string; atMs: number }>;
export interface PolicyResult {
  readonly outcome: 'observed' | 'accepted' | 'rejected' | 'authoring-error';
  readonly reason?: string;
  readonly events: readonly PolicyEvent[];
  readonly residual: Readonly<Fields & {
    observedAtMs: number; retry: boolean; inspectionAvailable: boolean;
    newProof: 'spec007:O15' | null; learnerFailure: boolean; saveChanged: false;
  }>;
}

class Unsupported extends Error {
  readonly field: string;
  constructor(field: string, reason: string) {
    super(reason);
    this.field = field;
  }
}
export function check(ok: unknown, field = 'exercise', reason = 'outside-policy-profile'): asserts ok {
  if (!ok) throw new Unsupported(field, reason);
}
export function plain(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
export function keys<K extends string>(v: unknown, ...fields: K[]): v is Record<K, unknown> {
  return plain(v) && Object.keys(v).length === fields.length && fields.every(k => Object.hasOwn(v, k));
}
export function list(v: unknown, max: number, min = 0): v is unknown[] {
  return Array.isArray(v) && v.length >= min && v.length <= max && Object.keys(v).length === v.length &&
    Array.from(v.keys()).every(i => Object.hasOwn(v, i));
}
export function same(a: unknown, b: readonly unknown[]) {
  return list(a, b.length, b.length) && b.every((v, i) => v === a[i]);
}
function freeze<T>(v: T): T {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) {
    for (const value of Object.values(v)) freeze(value);
    Object.freeze(v);
  }
  return v;
}

export class PolicyTrace {
  readonly events: PolicyEvent[] = [];

  add(type: string, fields: Fields) {
    check(this.events.length < 96, 'clock', 'paper-time-exceeded');
    this.events.push({ type, ...fields, atMs: this.events.length + 1 });
  }

  observe(state: Fields): PolicyResult {
    return { outcome: 'observed', events: this.events,
      residual: { ...state, observedAtMs: this.events.length, retry: false, inspectionAvailable: true,
        newProof: null, learnerFailure: false, saveChanged: false } };
  }

  submit(state: Fields, reason: string | null, proof: 'spec007:O15' | null = null): PolicyResult {
    const retry = reason !== null;
    const verdict = retry ? 'rejected' : 'accepted';
    this.add('submission.checked', { verdict, reason, retry });
    return { outcome: verdict, events: this.events,
      residual: { ...this.observe(state).residual, retry, learnerFailure: retry, newProof: retry ? null : proof } };
  }
}

/** Return only detached snapshots. A malformed exercise discards the entire provisional trace. */
export function evaluate(run: (trace: PolicyTrace) => PolicyResult): PolicyResult {
  try {
    return freeze(structuredClone(run(new PolicyTrace())));
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    const { field, message: reason } = error;
    return freeze({ outcome: 'authoring-error', reason,
      events: [{ type: 'content.refused', reason, field, recoverable: true, atMs: 1 }],
      residual: { applied: false, changed: [], recoverable: true, observedAtMs: 1, retry: false,
        inspectionAvailable: false, newProof: null, learnerFailure: false, saveChanged: false } });
  }
}
