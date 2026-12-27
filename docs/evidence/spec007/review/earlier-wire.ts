// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Only the historical T003 fixture list is in scope. No account, slot or HTTP input.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { arrival, balcony, historicalBytes } from '../../../../tests/fixtures/migrations/spec001-cases.ts'
import chain from '../../../../tests/fixtures/migrations/spec002-chain.json' with { type: 'json' }
import baseline from '../T003/baseline.json' with { type: 'json' }
import { createCampaignSaveReader } from '../../../../src/state/migrations/campaign.ts'

export const samples = new Map<string, Buffer>()
for (const [name, sample] of Object.entries({ arrival, balcony })) {
  for (const [which, state] of Object.entries({ prior: sample.prior, expected: sample.expected })) {
    samples.set('T142/' + name + '/' + which, Buffer.from(historicalBytes(state)))
  }
}
samples.set('tests/fixtures/migrations/spec002-chain.json#input/JSON.stringify', Buffer.from(JSON.stringify(chain.input)))
for (const path of Object.keys(baseline.snapshots)) {
  if (!samples.has(path)) samples.set(path, readFileSync(path))
}

export const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
export const reader = createCampaignSaveReader()

export function olderRead(input: Buffer) {
  const result = reader.read(input)
  if (result.status !== 'ready') throw Error('Earlier reader returned ' + result.status)
  assert.deepEqual(Buffer.from(result.originalBytes), input)
  return result
}

export function rejections(data: Buffer) {
  const sample = JSON.parse(data.toString('utf8'))
  const encoded = (change: Record<string, unknown>) => Buffer.from(JSON.stringify({ ...sample, ...change }))
  return [
    encoded({ contentVersion: '11.42.3' }),
    encoded({ saveSchemaVersion: 19 }),
    encoded({ saveSchemaVersion: '2' }),
    encoded({ episodeId: 'spec007' }),
    encoded({ saveSchemaVersion: 3, contentVersion: '3.0.0' }),
    encoded({ adventureId: 'missing' }),
    encoded({ contentVersion: sample.saveSchemaVersion === 1 ? '2.0.0' : '1.0.0' }),
    encoded({ saveSchemaVersion: sample.saveSchemaVersion === 1 ? 2 : 1 }),
    encoded({ contentVersion: '0.9.0' }),
    encoded({ entry: 'unknown' }),
    encoded({ episodeId: 'spec002:unavailable' }),
    encoded({ saveSchemaVersion: 0 }),
    Buffer.from(JSON.stringify(sample).slice(0, -1)),
    Buffer.concat([data, Buffer.from([0xff])]),
    Buffer.concat([data, Buffer.from(' null')]),
  ]
}
