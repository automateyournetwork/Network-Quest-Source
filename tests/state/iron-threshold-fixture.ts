// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { expect } from 'vitest';
import { createIronThresholdDoor } from '../../src/app/iron-threshold';
import type { ActionId, OutcomeEventId, Route } from '../../src/domain/types';
import { captureOutcomeContext, createOutcomeController } from '../../src/state/outcomes';
import type { ReducerState } from '../../src/state/reducer';
import type { CampaignState } from '../../src/state/types';
import { contextFromRuntime, createActionBus } from '../../src/ui/action-bus';
import { createVerbController } from '../../src/ui/verbs';
import { fixture, q, registry, uuid, world } from './outcome-fixture';

const threshold = world.futureDoors.find(door => door.id === q('FD-IRON-CITY'))!;
export function gate(state: ReducerState, loaded = true) {
  let city: CampaignState | undefined;
  const bus = createActionBus({ getContext: () => contextFromRuntime(state.runtime) });
  const verbs = createVerbController({ registry, bindings: [], bus, store: {
    getState: () => state, compareAndSet: () => false, reduce() { throw new Error('A door must not award Underworld effects'); },
  }, episodeDoor: createIronThresholdDoor(threshold, registry, () => loaded, arrived => { city = arrived; return true; }) });
  const object = verbs.objects().find(row => row.id === 'spec001:HOTSPOT-r12-1');
  const action = object?.actions.find(row => row.action.kind === 'interact' && row.action.targetId === threshold.id);
  const result = bus.dispatch(bus.capture(action?.action ?? { kind: 'interact', verb: 'walk', itemId: null, targetId: q('FD-IRON-CITY') }));
  verbs.dispose(); bus.dispose();
  return { result, city, action };
}

export function classify(route: Route, selection: 'permanent' | 'temporary' | 'shutdown') {
  const f = fixture(route);
  const plan = selection === 'shutdown' ? 'shutdown' : { copper: 'copper-section', fiber: 'fiber-A', radio: 'radio-A' }[route];
  f.prepare(plan, selection === 'shutdown' ? null : selection);
  if (selection === 'temporary') f.choose('record-maintenance');
  if (selection === 'shutdown') f.choose('record-isolation');
  expect(f.execute().result.status).toBe('handled');
  expect(f.move('R12').status).toBe('handled');
  f.choose('read-classification');
  if (selection !== 'shutdown') {
    f.act({ kind: 'measure-link', id: uuid(2) }); f.act({ kind: 'test-endpoint', id: uuid(3) });
  }
  const outcomes = createOutcomeController({ registry, repairScenario: f.resolver });
  const change = outcomes.prepareClassification(f.state(), captureOutcomeContext(f.state())!, {
    actionId: 'classify-final' as ActionId, eventId: uuid(90) as unknown as OutcomeEventId,
    operation: { kind: 'classify', selection, linkId: selection === 'shutdown' ? null : uuid(2),
      endpointId: selection === 'shutdown' ? null : uuid(3) },
  });
  if (!change.ok) throw new Error(change.reason);
  expect(outcomes.commit(f.store, change.change).ok).toBe(true);
  return { f, outcomes };
}
