// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { inspectTrace } from '../../../src/domain/network/trace.ts';
import { harborCapture, harborSettings, type HarborPlan } from '../../../src/app/wilderness/harbor-log.ts';

const base = { accord:'Link-State', policy:'reject', summary:'restored', route:'dynamic', style:'echo',
  families:'ipv4', configuration:'clear', observers:'full' } as const;

function read(edits: Partial<HarborPlan>, family:'ipv4'|'ipv6'='ipv4') {
  const { plan, controls } = harborSettings({...base,...edits});
  const {style, configuration, observers} = controls;
  const trace = inspectTrace({incident:plan, family, style, configuration:family==='ipv4' && configuration==='limited'
    || family==='ipv6' && configuration!=='limited' ? 'clear' : configuration, observers});
  if (trace.outcome==='authoring-error') throw Error(trace.reason);
  return harborCapture(trace);
}

describe('W24 · readings in the hearing',()=>{
  it.each([
    ['ipv4','echo','11/0','0/0','ARP','198.51.100.7'],['ipv4','udp','11/0','3/3','ARP','198.51.100.7'],
    ['ipv6','echo','3/0','129/0','NDP','2001:db8:24::7'],['ipv6','udp','3/0','1/4','NDP','2001:db8:24::7'],
  ] as const)('shows matched %s %s source evidence beside independent observers',(family,style,expiry,end,method,destination)=>{
    const record=read({families:'both',style},family);
    expect(record.rows).toHaveLength(3);
    expect(record.rows[1]![2]).toContain('Time Exceeded '+expiry);
    expect(record.rows[2]![2]).toContain((style==='udp'?'Port Unreachable ':'Echo Reply ')+end);
    expect(record.rows[2]![1]).toBe(destination);
    expect(record.candles).toHaveLength(5);
    expect(record.forward).toContain('M → G → L → H');
    expect(record.reply).toContain('H → L → R → G → M');
    expect(record.neighbor).toContain(method);
    expect(record.neighbor).toContain(destination);
  });
  it('never reveals the internal return route when only M received the answer',()=>{
    const record=read({observers:'source'});
    expect(record.reply).toContain('M received');
    expect(record.reply).toContain('unknown');
    expect(JSON.stringify(record)).not.toContain('L → R');
  });
  it('keeps outgoing, silent, denied and absent evidence separate',()=>{
    const gap=read({summary:'withdrawn'});
    expect(gap.forward).toContain('M → G → L → H');
    expect(gap.reply).toContain('timed out');
    expect(gap.rows[2]![1]).toBe('*');
    for(const [configuration,style,family] of [['filtered','udp','ipv4'],['limited','echo','ipv6']] as const) {
      const quiet=read({configuration,style,families:'both'},family);
      expect(quiet.rows[1]![1]).toBe('*');
      expect(quiet.diagnosis).toContain('insufficient evidence');
      expect(quiet.reply).toContain('H → L → R → G → M');
    }
    const denied=read({configuration:'drop',style:'udp'});
    expect(denied.diagnosis).toContain('denied probes 2 and 3');
    expect(denied.neighbor).toBeNull();
    for(const route of ['noTrack','s24','lostTie'] as const) {
      const lost=read({route,policy:route==='noTrack'?'reject':'observe'});
      expect(lost.rows).toEqual([]);
      expect(lost.neighbor).toBeNull();
      expect(lost.forward).toContain(route==='noTrack'?'G–X':'P');
    }
  });
  it('keeps each supported trace profile actionable',()=>{
    for (const families of ['ipv4','both','native'] as const) {
      for (const style of ['echo','udp'] as const) for (const configuration of ['clear','limited','filtered','drop'] as const) {
        const {controls}=harborSettings({...base,families,style,configuration});
        expect(controls.ipv6).toBe(families!=='ipv4');
        expect(controls.translation).toBe(families==='both');
        if(configuration==='limited') expect(controls.configuration).toBe(families!=='ipv4' && style==='echo'?'limited':'clear');
        if(configuration==='filtered'||configuration==='drop') expect(controls.configuration).toBe(style==='udp'?configuration:'clear');
      }
    }
  });
});
