// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import cityPolicy from '../../services/campaign-policy.generated.json' with { type: 'json' };
import { archivedPosternLead, posternReading, signedHallReceipt } from '../postern.ts';
import type { CityLedger, CityRunHistory } from '../types.ts';

/** Additional T057 restrictions after validating the complete older image.
 * Preserve all other run data, including optional lessons and dynamic facts. */
export function cityMigrationIssue({ activeRun }: CityLedger) {
  if (activeRun.completedObjectiveIds.some(id => !/^spec002:O0[1-8]$/.test(id))) {
    return { migrationBlock: 'unknown-city-objective', path: '/episodes/spec002/activeRun/completedObjectiveIds' } as const;
  }
  if (activeRun.issuedInventory.some(row => !cityPolicy.runIssuedItemIds.includes(row.itemId))) {
    return { migrationBlock: 'unknown-city-item', path: '/episodes/spec002/activeRun/issuedInventory' } as const;
  }
  return null;
}

function signedOrder(run: CityRunHistory) {
  const signed = signedHallReceipt(run);
  if (!signed || (Object.hasOwn(signed.slip.fields, 'repair') && signed.slip.fields['repair'] !== signed.repair)) return null;
  return signed;
}

function deadLetter(ledger: CityLedger, shutdownVerdictId: string) {
  // The v2 policy checks run identity, order and evidence references in this
  // adventure. Search newest first, even when an older run has a fuller receipt.
  for (let index = ledger.archivedRuns.length - 1; index >= 0; index--) {
    const run = ledger.archivedRuns[index]!;
    const signed = signedOrder(run);
    if (!signed || signed.option === 'IC-E3') continue;
    const source = { kind: 'dead-letter', shutdownRunId: ledger.activeRun.runId, shutdownVerdictId,
      sourceRunId: run.runId, verdictId: signed.verdictId } as const;
    const lead = archivedPosternLead(run);
    return lead ? { ...source, letter: 'copy', leadId: lead.id } as const
      : { ...source, letter: 'example', leadId: null } as const;
  }
  return null;
}

/** Describe a validated earlier ledger. This grants no access, crossing or
 * account authority. Recompute after reconciliation or any city replay. */
export function wildernessDispatch(ledger: CityLedger) {
  const run = ledger.activeRun;
  const signed = signedOrder(run);
  if (!signed) return { kind: 'waiting' } as const;
  const { option, verdictId } = signed;
  if (option === 'IC-E3') {
    return { kind: 'shutdown', verdict: option, sourceRunId: run.runId, verdictId,
      deadLetter: deadLetter(ledger, verdictId) } as const;
  }
  const reading = posternReading(run);
  if (reading.kind !== 'service') return { kind: 'waiting' } as const;
  return { kind: 'service', verdict: option, sourceRunId: run.runId, verdictId,
    leadId: reading.lead?.id ?? null, filed: reading.earned && !!reading.lead } as const;
}
