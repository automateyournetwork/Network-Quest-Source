// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { check, keys, type Fields, type PolicyTrace } from './policy-trial.ts';

const sources = { 'Link-State': 'OSPF', DUAL: 'EIGRP' } as const;
const tags = { OSPF: 77, EIGRP: 88 } as const;
type Accord = keyof typeof sources;
type Source = keyof typeof tags;
type Tag = typeof tags[Source] | null;
export type RelayPlan = { redistribute: Source; setTag: Tag; denyTag: Tag };
export type FeedbackAction = { type: 'predict-feedback'; source?: Source; offeredToOrigin: boolean };

/** The signed accord supplies West's route. Predictions cannot change that selection. */
export function ritaStart(accord: Accord, setTag: Tag = tags[sources[accord]], denyTag: Tag = tags[sources[accord]]) {
  return { accord, selected: sources[accord], setTag, denyTag } as const;
}

export function readRelay(accord: unknown, choice: unknown, setTag: unknown, denyTag: unknown) {
  check(accord === 'Link-State' || accord === 'DUAL', 'accord');
  check(choice === 'OSPF' || choice === 'EIGRP', 'source');
  const originTag = tags[sources[accord]];
  check(setTag === null || setTag === originTag, 'setTag');
  check(denyTag === null || denyTag === tags.OSPF || denyTag === tags.EIGRP, 'denyTag');
  return ritaStart(accord, setTag === null ? null : originTag, denyTag);
}

/** NW15 selects the exported copy at East. Stop at the offer, before any further route selection. */
export function relay(trace: PolicyTrace, { selected: source, setTag: tag, denyTag }: ReturnType<typeof ritaStart>) {
  const transit = source === 'OSPF' ? 'EIGRP' : 'OSPF';
  const route = { vrf: 'BACKBONE', prefix: '198.51.100.128/26', tag };
  trace.add('route.exported', { router: 'West', ...route, source, target: transit });
  const east = { router: 'East', ...route, source: transit };
  trace.add('route.selected-at-east', east);
  const blocked = tag !== null && tag === denyTag;
  trace.add(blocked ? 'feedback.suppressed' : 'feedback.offered', { ...east, target: source, denyTag,
    reason: blocked ? 'tag-match' : tag === null ? 'tag-missing' : 'no-tag-match', stop: true });
  return { eastSelected: transit, retainedTag: tag, offerToOrigin: !blocked, furtherCrossings: 0 };
}

export function predictFeedback(trace: PolicyTrace, initial: Fields, action: FeedbackAction) {
  check(keys(initial, 'accord', 'selected', 'setTag', 'denyTag'), 'relay');
  check((keys(action, 'type', 'offeredToOrigin') || keys(action, 'type', 'source', 'offeredToOrigin'))
    && typeof action.offeredToOrigin === 'boolean', 'prediction');
  const answer = Object.hasOwn(action, 'source') ? action.source : initial.selected;
  const policy = readRelay(initial.accord, answer, initial.setTag, initial.denyTag);
  check(initial.selected === policy.selected, 'selected');
  const result = relay(trace, policy);
  const reason = answer !== policy.selected ? 'wrong-accord-source'
    : action.offeredToOrigin === result.offerToOrigin ? null
    : result.offerToOrigin ? 'return-not-blocked' : 'return-blocked';
  return trace.submit({ accord: policy.accord, ...result }, reason);
}
