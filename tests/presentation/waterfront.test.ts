// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createQuayPress } from '../../src/state/quay';
import { createDyersBench } from '../../src/state/dyers';
import { createTagLoom } from '../../src/state/tagbridge';
import type { CampaignState } from '../../src/state/types';
import { readWaterfront } from '../../src/ui/waterfront';

function visit() {
  const run = structuredClone((example as unknown as CampaignState).episodes.spec002.activeRun);
  return { ...run, journal:{ ...run.journal, evidence:[] }, completedObjectiveIds:['spec002:O01','spec002:O02'] };
}
const active = () => true;
const unexpectedAward = () => { throw Error('No objective earned on this route'); };

describe('Waterfront glass follows only the active instrument', () => {
  it('distinguishes a letter, a filed local receipt, a new letter and a timeout', () => {
    const press = createQuayPress(visit(), [], active, unexpectedAward);
    const read = () => readWaterfront(press);
    expect(read().switches).toEqual({ peer:false, gateway:false, filed:false, plain:true });
    expect(press.load('remote', 'hit', '00:00:00:00:00:00')).toBe(true);
    expect(press.stamp('00:00:5e:00:53:01','198.51.100.7')).toBe(true);
    expect(read().switches['filed']).toBe(false);
    expect(press.file('gateway')).toBe(true);
    expect(read().switches).toEqual({ peer:false, gateway:true, filed:true, plain:false });
    expect(read().reading).toContain('gateway received locally.');
    expect(read().reading).toContain('Onward delivery is unknown.');
    press.reset();
    expect(read().switches).toEqual({ peer:false, gateway:true, filed:false, plain:true });
    expect(press.load('peer', 'unanswered', '00:00:00:00:00:00')).toBe(true);
    expect(press.ask('ff:ff:ff:ff:ff:ff','192.0.2.20')).toBe(true);
    expect(press.listen()).toBe(true);
    expect(press.file('none')).toBe(true);
    expect(read().switches).toEqual({ peer:false, gateway:true, filed:false, plain:true });
    expect(read().reading).toContain('no filed local receipt');
  });

  it('moves the lead and swaps the keys independently without sending or filing', () => {
    const dyes = createDyersBench(visit(), [], active);
    const read = () => readWaterfront(dyes);
    expect(read().switches).toEqual({ swapped:false, original:true, desk:true, office:false });
    dyes.adjust('keys');
    expect(read().switches).toEqual({ swapped:true, original:false, desk:true, office:false });
    expect(read().reading).toContain('Desk 20, office 10. Lead in the desk jack.');
    dyes.adjust('lead');
    expect(read().switches).toEqual({ swapped:true, original:false, desk:false, office:true });
    dyes.adjust('keys');
    expect(read().reading).toContain('Desk 10, office 20. Lead in the office jack.');
    expect(dyes.history).toHaveLength(3);
    expect(dyes.proof()).toBeNull();
  });

  it.each([
    ['omit','empty','No span copy'],
    ['receiver','twenty','Tag 20'],
    ['native','plain','Untagged'],
    ['control','ten','Tag 10'],
  ])('shows the span for %s independently of which east links see a copy', (trial, lamp, words) => {
    const loom = createTagLoom(visit(), [], active, () => null, unexpectedAward);
    const read = () => readWaterfront(loom);
    expect(loom.choose(trial)).toBe(true);
    expect(loom.read('west')).toBe(true);
    expect(read().switches).toMatchObject({ west:true, east:false, idle:true });
    expect(loom.read('east')).toBe(true);
    expect(loom.send()).toBe(true);
    const history = structuredClone(loom.history);
    const view = read();
    expect(Object.keys(view.switches).filter(k => view.switches[k]).sort()).toEqual(['west','east',lamp].sort());
    expect(view.reading).toContain('Span glass · ' + words + '.');
    expect(view.reading).toContain('Read the east copies separately.');
    expect(loom.history).toEqual(history);
    expect(loom.choose('inspect')).toBe(true);
    expect(read().switches).toMatchObject({ west:false, east:false, idle:true });
    expect(loom.choose(trial)).toBe(true);
    expect(read()).toEqual(view);
  });
});
