// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Disposable input cases. Each change starts from one of the eleven retained samples.
import { samples, rejections } from './earlier-wire.ts'

export interface EarlierCase {
  label: string
  bytes: Buffer
  valid: boolean
  version: 1 | 2
}

export function *earlierCases(): Generator<EarlierCase> {
  for (const [path, data] of samples) {
    const model = JSON.parse(data.toString('utf8'))
    const version = model.saveSchemaVersion as 1 | 2
    const compact = JSON.stringify(model)
    const row = (name: string, body: Buffer | string, valid = false) => ({
      label: path + ' ' + name,
      bytes: typeof body === 'string' ? Buffer.from(body) : body,
      valid,
      version,
    })
    yield row('original', data, true)
    yield row('leading and trailing whitespace', ' \r\n' + compact + ' \t\n', true)
    yield row('reordered', JSON.stringify(Object.fromEntries(Object.entries(model).reverse())), true)
    yield row('escape', compact.replace('"contentVersion"', '"contentVers\\u0069on"'), true)
    yield row('decimal spelling', compact.replace('"saveSchemaVersion":' + version,
      '"saveSchemaVersion":' + version + '.0'), true)
    const note = (personalNotes: string) => JSON.stringify({
      ...model, notebook: { ...model.notebook, personalNotes },
    })
    yield row('long Unicode note', note('🗺'.repeat(4096)), true)
    yield row('extra code point', note('🗺'.repeat(4096) + 'A'))
    yield row('note includes braces', note('{"contentVersion":"3.0.0"}\t"🗺"\n\\🗺'), true)
    yield row('broken surrogate', note('\ud800'))
    yield row('BOM', '\ufeff' + compact)
    yield row('embedded zero', compact + '\0')
    yield row('null pair', JSON.stringify({ ...model, contentVersion: null }))
    yield row('extra root', JSON.stringify({ ...model, current: true }))
    yield row('late data', JSON.stringify({ ...model, saveSchemaVersion: 4, contentVersion: '4.0.0' }))
    const padded = Buffer.concat([data, Buffer.alloc(262144 - data.length, ' ')])
    yield row('whole request boundary', padded, true)
    yield row('over request boundary', Buffer.concat([padded, Buffer.from(' ')]), version === 2)
    if (version === 2) {
      yield row('duplicate root', '{"saveSchemaVersion":1,' + compact.slice(1))
      yield row('duplicate nested', compact.replace('"personalNotes":', '"personal\\u004eotes":"a","personalNotes":'))
    }
    for (const [index, bytes] of rejections(data).entries()) yield row('invalid ' + index, bytes)
  }
}
