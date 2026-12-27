<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

/** Bind a new W24 signature to the accord read under the account write lock.
 * The caller must first admit the complete candidate with WildernessImageReader.
 * WildernessTrials checks O01–O23 individually against the current proofs,
 * the actual assignment, ticket IDs and every observation in the selected
 * hearing. A valid historical claim alone cannot authorize a new signature. */
final class WildernessVerdict
{
    public static function check(stdClass $validatedImage, stdClass $authoritativeAccord, string $operationId): stdClass
    {
        $run = $validatedImage->episodes->spec007->activeRun;
        $segment = $run?->activeSegment;
        $accord = $segment?->choices->{'spec007:EW-B1'};
        $verdict = $segment?->choices->{'spec007:EW-B2'};
        if ($validatedImage->episodeId !== 'spec007' || $run?->roomId !== 'spec007:W24' || !$accord || !$verdict
            || strcasecmp($verdict->operationId, $operationId) !== 0) {
            throw new RequestRejected('invalid-choice');
        }

        // An internally consistent candidate may cite a different operation,
        // a different O09 result, or the opposite choice with the same UUID.
        if ($accord->option !== ($authoritativeAccord->option ?? null)
            || !in_array($authoritativeAccord->warningVersion ?? null, [1, 1.0], true)
            || !is_string($authoritativeAccord->proofId ?? null)
            || !is_string($authoritativeAccord->operationId ?? null)
            || strcasecmp($accord->proofId, $authoritativeAccord->proofId) !== 0
            || strcasecmp($accord->operationId, $authoritativeAccord->operationId) !== 0
            || strcasecmp($verdict->accordOperationId, $authoritativeAccord->operationId) !== 0) {
            throw new RequestRejected('invalid-choice');
        }

        // A new verdict adds the current event at the end. A previously
        // accepted operation resolves through its receipt before this check.
        $history = $validatedImage->outcomeHistory;
        $event = $history[array_key_last($history)] ?? null;
        if ($event?->episodeId !== 'spec007' || strcasecmp($event->runId, $run->runId) !== 0
            || strcasecmp($event->segmentId, $segment->segmentId) !== 0
            || strcasecmp($event->operationId, $operationId) !== 0) {
            throw new RequestRejected('invalid-choice');
        }
        return $verdict;
    }
}
