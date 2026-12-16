// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { Ajv2020 } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import v1 from '../../specs/001-physical-layer-underworld/contracts/save.schema.json';
import original from '../../specs/001-physical-layer-underworld/contracts/examples/save-v1.json';
import v2 from '../../specs/002-data-link-iron-city/contracts/save-v2.schema.json';
import minimum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json';
import maximum from '../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json';
import historical from '../fixtures/migrations/spec001.json';

const ajv = new Ajv2020({ strict: true, allowUnionTypes: true, allErrors: true });
addFormats(ajv);
const v1Id = new URL('../../001-physical-layer-underworld/contracts/save.schema.json', v2.$id).href;
ajv.addSchema(v1, v1Id);
const check = ajv.compile(v2);
const frozenReader = ajv.getSchema(v1Id)!;

describe('one-slot campaign v2 contract', () => {
  for (const [label, campaign, source] of [
    ['minimum', minimum, original], ['maximum', maximum, historical.expected],
  ] as const) {
    it('validates the ' + label + ' and reconstructs every original Underworld field', () => {
      expect(check(campaign), JSON.stringify(check.errors)).toBe(true);
      const { safeState, assistance, ...world } = campaign.episodes.spec001;
      const originalFields = {
        saveSchemaVersion: 1, contentVersion: '1.0.0', episodeId: 'spec001',
        adventureId: campaign.adventureId, safeState, world: { ...world, ...campaign.player },
        assistance, notebook: campaign.notebook,
        outcomeHistory: campaign.outcomeHistory.flatMap(entry => 'event' in entry && entry.event ? [entry.event] : []),
      };
      expect(originalFields).toEqual(source);
      expect(frozenReader(originalFields)).toBe(true);
      expect(frozenReader(campaign)).toBe(false);
      expect(check(source)).toBe(false);
    });
  }

  it('preserves both old ending IDs and caveats in order and resolves the two city verdicts in order', () => {
    const { activeRun, archivedRuns } = maximum.episodes.spec002;
    expect(maximum.outcomeHistory.map(e => e.episodeId)).toEqual(['spec001', 'spec001', 'spec002', 'spec002']);
    expect(maximum.episodes.spec001.roomId).toBe('spec001:R12');
    expect(maximum.outcomeHistory[1]?.event?.caveatIds).toContain('spec001:FACT-repair-maintenance');
    const runs = [...archivedRuns, activeRun];
    for (const [i, event] of maximum.outcomeHistory.slice(2).entries()) {
      const run = runs[i]!;
      expect(event.runId).toBe(run.runId);
      expect(event.operationId).toBe(run.choices['IC-B2'].operationId);
      const ids = run.journal.evidence.map(e => e.id);
      expect(ids).toContain(run.choices['IC-B1'].evidenceIds[0]);
      expect(ids).toContain(run.choices['IC-B2'].evidenceIds[0]);
    }
    expect(activeRun.journal.personalNotes).toHaveLength(4096);
    expect(minimum.episodes.spec002.activeRun.journal.mapRoomIds).toEqual([]);
  });

  for (const charter of ['span-works', 'courier-escort']) {
    for (const verdict of ['IC-E1', 'IC-E2', 'IC-E3']) {
      it('checks ' + charter + ' with ' + verdict, () => {
        const sample = structuredClone(maximum);
        const choices = sample.episodes.spec002.activeRun.choices;
        choices['IC-B1'].option = charter;
        choices['IC-B2'].option = verdict;
        expect(check(sample)).toBe(verdict === 'IC-E3' || (charter === 'span-works' ? verdict === 'IC-E1' : verdict === 'IC-E2'));
      });
    }
  }

  it('permits an open verdict after signing and early retirement after the dispatch', () => {
    const sample = structuredClone(maximum);
    for (const run of [...sample.episodes.spec002.archivedRuns, sample.episodes.spec002.activeRun]) {
      Object.assign(run.choices, { 'IC-B2': null });
    }
    sample.outcomeHistory.splice(2);
    expect(check(sample)).toBe(true);
  });

  it('admits deliberate isolation without an access repair and requires each service verdict to identify one', () => {
    const sample = structuredClone(maximum);
    const verdict = sample.episodes.spec002.activeRun.choices['IC-B2'];
    Object.assign(verdict, { option: 'IC-E3', repair: null });
    expect(check(sample)).toBe(true);
    verdict.option = 'IC-E1';
    expect(check(sample)).toBe(false);
  });

  it('can attribute an observation in a city field ticket to its original Underworld room and instrument', () => {
    const sample = structuredClone(maximum);
    Object.assign(sample.episodes.spec002.activeRun.journal.evidence[0]!, {
      roomId: 'spec001:R05', observerId: 'spec001:PR003', profileId: 'spec001:PROFILE-COPPER-100',
      caseId: 'spec002:X1', fields: { lengthM: 85 }, result: 'within-channel-limit',
    });
    expect(check(sample)).toBe(true);
  });

  for (const [label, change] of [
    ['premature verdict', (s) => Object.assign(s.episodes.spec002.activeRun.choices, { 'IC-B1': null })],
    ['unsigned retired run', (s) => Object.assign(s.episodes.spec002.archivedRuns[0]!.choices, { 'IC-B1': null, 'IC-B2': null })],
    ['missing warning version', (s) => Object.assign(s.episodes.spec002.activeRun.choices['IC-B1'], { warningVersion: '' })],
    ['missing evidence', (s) => s.episodes.spec002.activeRun.choices['IC-B2'].evidenceIds.splice(0)],
    ['unknown breakpoint', (s) => Object.assign(s.episodes.spec002.activeRun.choices, { 'IC-B3': null })],
    ['live encounter', (s) => Object.assign(s.episodes.spec002.activeRun, { encounter: 'hearing' })],
    ['wrong anchor realm', (s) => { s.episodes.spec002.activeRun.safePositionId = 'spec001:R12.entry'; }],
    ['city item as anchor', (s) => { s.episodes.spec002.activeRun.safePositionId = 'spec002:ITEM-map'; }],
    ['foreign Underworld room', (s) => { s.episodes.spec001.roomId = 'spec002:C01'; }],
    ['unsafe position', (s) => { s.episodes.spec002.activeRun.safeState = 'transition'; }],
    ['unexplained stale evidence', (s) => Object.assign(s.episodes.spec002.activeRun.journal.evidence[0]!, { staleReason: null })],
    ['invented slot ownership', (s) => Object.assign(s, { accountId: 'visitor', revision: 7 })],
    ['extra save slot', (s) => Object.assign(s, { slots: [] })],
    ['second active run', (s) => Object.assign(s.episodes.spec002, { activeRuns: [] })],
    ['unknown catalog', (s) => { s.contentVersion = '2.1.0'; }],
    ['unknown format', (s) => { s.saveSchemaVersion = 3; }],
  ] as [string, (s: typeof maximum) => unknown][]) {
    it('rejects ' + label, () => {
      const sample = structuredClone(maximum);
      change(sample);
      expect(check(sample)).toBe(false);
    });
  }
});
