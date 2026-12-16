// Copyright 2026 John Capobianco and Network Quest contributors. SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { ticketPrompts } from '../../src/manual/field-ticket';

for (const [book, source] of [['underworld', 'spec001a'], ['iron-city', 'spec002/guides']] as const) {
  it('keeps the ' + book + ' atlas repair ticket in the same order as the printable reverse', async () => {
    const generator = await readFile('assets-src/' + source + '/render-field-sheet.py', 'utf8');
    const block = generator.split('PROMPTS = ')[1]!.split('\n\n')[0]!;
    const questions = [...block.matchAll(/"([^"]+\?)"/g)].map(match => match[1]);
    expect(questions).toHaveLength(5);
    expect(ticketPrompts[book]).toEqual(questions);
  });
}
