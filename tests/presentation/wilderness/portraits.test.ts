// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appendFaces, beside, portraitOf, speakerOf, withPortraits, type Portrait } from '../../../src/presentation/wilderness/portraits';

const json = <T>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T;
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
interface Row { id: string; task: string; part: number; characterId: string; title: string; runtime: string; target?: string;
  export: string; class: string; roomIds?: string[]; reference?: { exportSha256: string } }
const inventory = json<{ assets: Row[]; additional: Row[] }>('assets-src/spec007/inventory.json');
const people = new Map(json<{ characters: { id: string; name: string; roomIds: string[] }[] }>('content/spec007/production.json')
  .characters.map(c => [c.id, c]));
const folder = 'src/presentation/wilderness/';
const parts = readdirSync(folder).flatMap(name => /^portraits-(\d)\.json$/.exec(name)?.[1] ?? []).map(Number);
const book = parts.flatMap(part => json<Portrait[]>(`${folder}portraits-${part}.json`));
// What a room prints: its own file, and a reader that no other room uses or that writes its caption.
const app = 'src/app/wilderness/';
const uses = new Map(readdirSync(app).filter(name => /^W\d\d\.ts$/.test(name)).map(name => {
  const code = readFileSync(app + name, 'utf8');
  return [name.slice(0, 3), { code, readers: [...code.matchAll(/^import \{([^}]*)\} from '\.\/([\w-]+-reader\.ts)';$/gm)].map(m => ({ names: m[1]!, file: m[2]! })) }];
}));
function printed(room: string) {
  const { code, readers } = uses.get(room)!;
  const shared = (file: string) => [...uses].some(([other, { readers }]) => other !== room && readers.some(r => r.file === file));
  return [code, ...readers.filter(r => /caption\b/i.test(r.names) || !shared(r.file)).map(r => readFileSync(app + r.file, 'utf8'))].join('\n');
}

describe('Portraits · installed parts', () => {
  it('starts with part 1', () => { expect(parts).toContain(1); });
  it.each(parts)('part %i lists each registered portrait and variant once', part => {
    const mine = (r: Row) => r.task === 'T187' && r.part === part;
    const rows = [...inventory.assets.filter(mine), ...inventory.additional.filter(mine)];
    const cues = json<Portrait[]>(`${folder}portraits-${part}.json`);
    expect(cues.map(c => c.id)).toEqual(rows.map(r => r.id));
    for (const [i, row] of rows.entries()) {
      const cue = cues[i]!, person = people.get(row.characterId)!;
      const variant = row.class === 'portrait-variant';
      expect([cue.characterId, cue.name, cue.path]).toEqual([person.id, person.name, row.runtime]);
      expect(cue.form).toBe(variant ? row.title : undefined);
      expect(cue.rooms).toEqual((variant ? row.roomIds! : person.roomIds).map(r => r.slice(-3)));
      expect(hash('public/' + cue.path)).toBe(cue.sha256);
      expect(readFileSync('public/' + cue.path).byteLength).toBe(cue.bytes);
      expect(cue.bytes).toBeLessThan(60_000);
      if (row.reference) expect(cue.sha256).toBe(row.reference.exportSha256);
    }
  });
  it('uses each picture once and gives each line one speaker', () => {
    expect(new Set(book.map(p => p.sha256)).size).toBe(book.length);
    const lines = book.flatMap(p => Object.entries(p.lines ?? {}).flatMap(([room, all]) => all.map(text => ({ room, text, id: p.id }))));
    for (const { room, text } of lines) {
      expect(lines.filter(l => l.room === room && (l.text.startsWith(text) || text.startsWith(l.text)))).toHaveLength(1);
      // The opening words must still be what that room prints.
      // W14 opens one caption with the elected path, P or Q.
      const fixed = room === 'W14' ? text.replace(/^[PQ](?= takes the floor)/, '') : text;
      expect(printed(room).split(fixed).length, room + ' ' + text).toBeGreaterThanOrEqual(2);
    }
  });
  it('looks for a line only in its own room and that room’s reader', () => {
    const found = (line: string) => [...uses.keys()].filter(room => printed(room).includes(line));
    expect(found('says Barry. “Two, in fact.”')).toEqual(['W04']);
    expect(found('Ripley hauls in the same skiff twice.')).toEqual(['W07']);
    // A reader that many rooms share belongs to the room whose caption it writes.
    expect(uses.get('W06')!.readers.map(r => r.file)).toContain('gatehouse-reader.ts');
    expect([printed('W03'), printed('W06')].map(text => text.includes('export function gateCaption'))).toEqual([true, false]);
  });
});

// The pictures themselves are checked in play. See T187/part-1/play.mjs and faults.mjs.
describe('Portraits · who is speaking', () => {
  const nobody = {} as Document;
  it('follows each speaker through one conversation', () => {
    const who = (line: string) => speakerOf('W24', line)?.id.split('-').slice(1).join('-');
    expect(who('1 of 3 · Count Downula hangs from a wick. “Snuff!”')).toBe('count-downula');
    expect(who('2 of 3 · Echo flutters up. “I can ask if they’re there.”')).toBe('echo-the-bat');
    expect(who('3 of 3 · The vegetarian bat unwraps a beet.')).toBe('count-downula');
    expect(who('1 of 2 · A stranger nobody has painted lowers a spyglass.')).toBeUndefined();
    expect(speakerOf('W01', 'Echo flutters up.')).toBeUndefined();
  });
  it('leaves unknown names and rooms without lines alone', () => {
    const room = { doc: nobody, stage: {} as HTMLElement, say: () => undefined, open: () => undefined };
    expect(withPortraits(room, 'W00')).toBe(room);
    const words = {} as HTMLElement;
    expect(beside(nobody, 'Nobody', '', words)).toEqual([words]);
    // A pane without a document would throw if anything were added.
    expect(() => { appendFaces({} as HTMLElement, 'W00'); }).not.toThrow();
  });
  it('uses the crystal form only where that form speaks', () => {
    expect(['', 'W05', 'W24'].map(room => portraitOf('Echo the Bat', room)!.form)).toEqual([undefined, undefined, undefined]);
    expect(['W22', 'W23'].map(room => portraitOf('Echo the Bat', room)!.form)).toEqual(['Crystal sounder', 'Crystal sounder']);
    expect(['W13', 'W14', 'W23'].map(room => portraitOf('Border Guardian Phoenix', room)!.form)).toEqual([undefined, undefined, 'Crystal prefix shifter']);
    expect(portraitOf('Atlas')!.id).toBe('spec007:PORTRAIT-atlas-the-antlered-moose');
  });
});
