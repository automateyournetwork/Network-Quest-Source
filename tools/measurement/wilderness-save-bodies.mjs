// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060. Synthetic complete images only. No service, credentials or player data.
// Run from the repository root. Emit the selected JSON body without a trailing LF.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extended } from '../../docs/evidence/spec007/review/deep-review.mjs';

const limits = JSON.parse(readFileSync('tests/fixtures/spec002/campaign-limits.json', 'utf8'));
const four = limits.rateWindow.character;
const escaped = '\u001f'; // Six bytes in compact JSON, one Unicode scalar.
const many = limits.rateWindow.archives;
const profiles = {
  story: {},
  below: { target: limits.rawBodyBytes - 1 },
  boundary: { target: limits.rawBodyBytes },
  over: { target: limits.rawBodyBytes + 1 },
  unicode: { character: four, allSegments: true },
  escaped: { character: escaped, allSegments: true },
  deep: { character: four, expeditions: many },
  'deep-escaped': { character: escaped, expeditions: many },
  combined: { character: four, expeditions: many, cities: many },
  'combined-escaped': { character: escaped, expeditions: many, cities: many },
  saturated: { character: four, expeditions: many, cities: many, allSegments: true },
  'saturated-escaped': { character: escaped, expeditions: many, cities: many, allSegments: true },
};

// Additional signed IC-E2 archives come before the current IC-E1 that supplied
// the actual C12 handover. Keep the two physical endings and every dispatch.
function extendCity(image, count) {
  const city = image.episodes.spec002;
  const [template] = city.archivedRuns;
  const index = image.outcomeHistory.findIndex(event => event.runId === template.runId);
  assert.equal(index, 2);
  const outcome = image.outcomeHistory[index];
  for (let i = 1; i < count; i++) {
    const namespace = i.toString(16).padStart(4, '0');
    const [run, event] = JSON.parse(JSON.stringify([template, outcome], (_key, value) =>
      typeof value === 'string' && /^00000036-0000-4000-8000-\d{12}$/.test(value)
        ? value.replace('-0000-', '-' + namespace + '-') : value));
    city.archivedRuns.push(run);
    image.outcomeHistory.splice(index + i, 0, event);
  }
}

function fill(journal, character, count = limits.hypothesesPerNotebook) {
  const first = journal.hypotheses[0];
  const row = journal.evidence?.[0];
  const context = first ?? {
    roomId: row.roomId, attempt: row.attempt, configurationRevision: row.configurationRevision,
  };
  journal.personalNotes = character.repeat(limits.noteCodePoints);
  const text = character.repeat(limits.hypothesisCodePoints);
  journal.hypotheses = Array.from({ length: count }, (_, i) => {
    // Retain each original assessment. New hypotheses have distinct identities
    // and no claims about observations.
    if (!i && first) return { ...first, text };
    const id = '00000060-0000-4000-8000-' + String(++nextId).padStart(12, '0');
    if (context.subjectIds) return { ...context, id, text };
    return { ...context, id, text, assessment: null };
  });
}

let nextId = 0;
function build({ character, target, expeditions = 1, cities = 1, allSegments = false }) {
  const image = extended(expeditions);
  const { spec002: city, spec007: wilderness } = image.episodes;
  if (target) {
    // Change real notes by one byte across the inline boundary, never pad JSON.
    const journal = wilderness.activeRun.activeSegment.journal;
    fill(journal, four, 60);
    journal.personalNotes = '';
    const remaining = target - Buffer.byteLength(JSON.stringify(image));
    journal.personalNotes = four.repeat(Math.floor(remaining / 4)) + 'a'.repeat(remaining % 4);
    assert.ok([...journal.personalNotes].length <= limits.noteCodePoints);
    assert.equal(Buffer.byteLength(JSON.stringify(image)), target);
  } else if (character) {
    extendCity(image, cities);
    fill(image.notebook, character);
    for (const run of [...city.archivedRuns, city.activeRun]) fill(run.journal, character);
    for (const run of [...wilderness.archivedRuns, wilderness.activeRun]) {
      for (const segment of [...run.archivedSegments, run.activeSegment]) {
        if (allSegments || segment === wilderness.activeRun.activeSegment) fill(segment.journal, character);
      }
    }
  }
  assert.equal(city.archivedRuns.length, cities);
  assert.equal(image.outcomeHistory.length, 2 + cities + 1 + 2 * expeditions + 1);
  return JSON.stringify(image);
}

const profile = process.argv[2];
if (process.argv.length !== 3 || !Object.hasOwn(profiles, profile)) {
  throw new Error('Choose one Wilderness save profile from ' + Object.keys(profiles).join(', '));
}
process.stdout.write(build(profiles[profile]));
