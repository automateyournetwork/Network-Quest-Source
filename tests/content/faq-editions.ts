// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import editions from '../fixtures/commerce/faq-editions.json';

// Preserve the prior proof digests, including every answer and warning. The
// small reverse edits apply to these exact printings, without a Git checkout.
export function beforeWebUpdate(book: keyof typeof editions, text: string) {
  const edition = editions[book];
  if (createHash('sha256').update(text).digest('hex') !== edition.sha256) throw Error('Unexpected FAQ edition: ' + book);
  const lines = text.split('\n');
  for (const {line, count, prior} of edition.changes.slice().reverse()) lines.splice(line - 1, count, ...prior);
  return lines.join('\n');
}
