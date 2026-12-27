// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Independent T060 reference for the canonical synthetic bodies. Decode
// the complete local fixture in Node, change exactly one property in each
// step, then re-encode. Never use the PHP reader's offsets or manifest.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const image = JSON.parse(readFileSync(0, 'utf8'))
const original = image.notebook.personalNotes
function expected() {
  const raw = JSON.stringify(image)
  return { bytes: Buffer.byteLength(raw), digest: createHash('sha256').update(raw).digest('hex') }
}
const first = expected()
image.notebook.personalNotes = 'Page 2\n"\\🧵'
const second = expected()
image.episodes.spec007.activeRun.activeSegment.journal.personalNotes = '🦉'.repeat(4096)
const third = expected()
image.notebook.personalNotes = original
const fourth = expected()
if (new Set([first, second, third, fourth].map(v => v.digest)).size !== 4) {
  throw Error('Every edit must change the image.')
}
console.log(JSON.stringify({ first, second, third, fourth, original: JSON.stringify(original) }))
