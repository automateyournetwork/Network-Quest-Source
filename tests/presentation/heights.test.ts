// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import example from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import { createAviary } from '../../src/state/aviary';
import { createRootCourt } from '../../src/state/root-court';
import type { CampaignState } from '../../src/state/types';
import { readHeights } from '../../src/ui/heights';

function visit() {
  const run = structuredClone((example as unknown as CampaignState).episodes.spec002.activeRun);
  return { ...run, journal:{ ...run.journal, evidence:[] }, completedObjectiveIds:['spec002:O01','spec002:O02'] };
}
const active = () => true;
function exposed(controller: Parameters<typeof readHeights>[0]) {
  const { switches } = readHeights(controller);
  return Object.keys(switches).filter(k=>switches[k]).sort();
}

describe('The hearings and perches read existing evidence', () => {
  it('shows the current hearing only and never seals a rejected comparison', () => {
    const run = visit();
    const court = createRootCourt(run,[],active);
    expect(exposed(court)).toEqual(['online','open']);
    expect(court.judge('Alder','cost')?.ok).toBe(false);
    expect(exposed(court)).toEqual(['online','open']);
    expect(court.records()).toHaveLength(0);
    expect(court.judge('Alder','priority')?.ok).toBe(true);
    expect(exposed(court)).toEqual(['alder','online']);
    expect(readHeights(court).reading).toContain('Alder · lower priority field');
    expect(court.choose('survivors')).toBe(true);
    expect(exposed(court)).toEqual(['offline','open']);
    expect(court.judge('Alder','priority')?.ok).toBe(false);
    expect(exposed(court)).toEqual(['offline','open']);
    expect(court.judge('Birch','mac')?.ok).toBe(true);
    expect(exposed(court)).toEqual(['birch','offline']);
    expect(readHeights(court).reading).toContain('Birch · lower MAC');
    expect(court.choose('intact')).toBe(true);
    expect(exposed(court)).toEqual(['alder','online']);
    expect(court.records()).toHaveLength(2);
    expect(run.journal.evidence).toHaveLength(0);
  });

  it.each([
    ['no-association','absent','twenty','silent','empty'],
    ['wrong-district','west','ten','ack','empty'],
    ['awaiting-authorization','pending','twenty','silent','empty'],
    ['trunk-omits-district','west','twenty','ack','empty'],
    ['west-delivery','west','twenty','ack','receipt'],
    ['east-delivery','east','twenty','ack','receipt'],
  ])('keeps radio, register, mapping and each end of W1 distinct on %s', (flight,roster,vid,ack,desk) => {
    const bird = createAviary(visit(),[],active);
    expect(bird.choose(flight)).toBe(true);
    const untouched = ['closed','covered','idle','unknown'];
    expect(exposed(bird)).toEqual(untouched);
    expect(readHeights(bird).reading).not.toMatch(/Excellent|absent|west|east|VLAN/);
    expect(bird.read('beacons')).toBe(true);
    expect(exposed(bird)).toEqual(['closed','covered','excellent','idle']);
    expect(bird.read('policy')).toBe(true);
    expect(exposed(bird)).toEqual(['closed','excellent','idle',vid!].sort());
    expect(bird.queue()).toBeNull();
    expect(bird.read('register')).toBe(true);
    expect(exposed(bird)).toEqual(['excellent',roster!,vid!,'idle'].sort());
    const evidence = structuredClone(bird.queue());
    expect(evidence).not.toBeNull();
    expect(exposed(bird)).toEqual(['excellent',roster!,vid!,ack!,desk!].sort());
    expect(readHeights(bird).reading).toContain('Radio ACK · ' + (ack === 'ack' ? 'yes' : 'no')
      + '. W1 at desk · ' + (desk === 'receipt' ? 'yes' : 'no') + '.');
    expect(bird.trace).toEqual(evidence);
    expect(bird.records()).toHaveLength(0);
    expect(bird.choose(flight)).toBe(true);
    expect(exposed(bird)).toEqual(untouched);
  });
});
