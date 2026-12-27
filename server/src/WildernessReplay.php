<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

require_once __DIR__.'/WildernessRecords.php';

/** Pure T061 transitions on a native-admitted source. Only an account
 * transaction can authorize one. A preview or candidate never writes a save. */
final class WildernessReplay
{
    public static function preview(stdClass $image, string $action): array
    {
        $rules = WildernessImageReader::replayRules($image, $action);
        if (!$rules || $rules['warningVersion'] !== 1) throw new RequestRejected('invalid-choice');
        $run = $image->episodes->spec007->activeRun;
        $segment = $run->activeSegment;
        $first = $run->archivedSegments[0] ?? $segment;
        if (!$first->choices->{WildernessRecords::ACCORD}) throw new RequestRejected('invalid-choice');
        $here = match ($image->episodeId) {
            'spec001' => $image->episodes->spec001,
            'spec002' => $image->episodes->spec002->activeRun,
            'spec007' => $run,
            default => throw new RequestRejected('invalid-choice'),
        };
        $proofs = (array)$segment->proofs;
        $retain = array_intersect_key($proofs, array_flip($rules['retained']));
        $retire = array_keys(array_diff_key($proofs, $retain));
        if ($segment->choices->{WildernessRecords::VERDICT}) $retire[] = $rules['verdictObjective'];
        return [
            'action'=>$action, 'warningVersion'=>$rules['warningVersion'],
            'adventureId'=>$image->adventureId, 'runId'=>$run->runId, 'segmentId'=>$segment->segmentId,
            'episodeId'=>$image->episodeId, 'fromRoomId'=>$here->roomId, 'activity'=>$here->safeState,
            'roomId'=>$rules['roomId'], 'safePositionId'=>$rules['safePositionId'],
            'dispatch'=>$action === 'return' ? 'preserved' : ($rules['eligible'] ? 'eligible' : 'historical'),
            'origin'=>$rules['eligible'] ?? $run->origin, 'retained'=>(object)$retain, 'retired'=>$retire,
            'choices'=>$segment->choices,
        ];
    }

    /** Recreate a confirmed candidate without mutating any part of the source.
     * Re-admission checks fresh, globally disjoint identities, references,
     * the complete archive chain and the new safe anchor together. */
    public static function apply(stdClass $image, string $action, string $operationId,
        string $nextSegmentId, ?string $nextRunId = null): stdClass
    {
        $next = self::move($image, self::preview($image, $action), $operationId, $nextSegmentId, $nextRunId);
        $json = json_encode($next, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return WildernessImageReader::readNative($json)->validation->candidate() ?? throw new RequestRejected('invalid-choice');
    }

    /** An admitted reference can predate several consecutive W09 operations.
     * Reconstruct those empty returns only from the owner's segment record.
     * Fresh evidence and signatures must still match inside the final lock. */
    public static function prepare(string $json, stdClass $command, string $key, array $history): array
    {
        $image = WildernessImageReader::readNative($json)->validation->candidate();
        if (!$image) throw new RequestRejected('invalid-choice');
        if ($history) {
            $count = count(WildernessRecords::segments($image));
            foreach (array_slice($history, $count) as $row) {
                if (!$row['returned']) throw new WildernessConflict();
                $return = json_decode($row['returned'], flags: JSON_THROW_ON_ERROR);
                $image = self::move($image, self::preview($image, 'return'), $return->operationId, $row['segment_id'], null);
            }
            if ($count < count($history)) $json = json_encode($image, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        }
        $review = self::preview($image, $command->action);
        if (!WildernessOrigins::matches($command->review, (object)$review)) throw new WildernessConflict();
        $next = self::move($image, $review, $key, $command->nextSegmentId, $command->nextRunId);
        $run = clone $next->episodes->spec007->activeRun;
        unset($run->archivedSegments);
        $candidate = json_encode($next, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        // A second decoded notebook can exhaust the issued memory limit.
        // Release the working objects before admitting the complete transition.
        unset($image, $next);
        if (!WildernessImageReader::readNative($candidate)->validation->ok) throw new RequestRejected('invalid-choice');
        unset($candidate);
        return [SaveValidator::decodeUniqueImage($json), [$review, $run]];
    }

    /** Only these references belong to a replay or return. An overlay also
     * rebuilds this record so the ledger check covers every stored field. */
    public static function transitionRecord(stdClass $prior, string $operationId, int $version,
        string $action, string $dispatch): stdClass
    {
        $record = (object)['operationId'=>$operationId, 'warningVersion'=>$version,
            'fromSegmentId'=>$prior->activeSegment->segmentId];
        if ($action === 'replay') {
            $record->fromRunId = $prior->runId;
            $record->dispatch = $dispatch;
        }
        return $record;
    }

    private static function move(stdClass $image, array $preview, string $operationId,
        string $nextSegmentId, ?string $nextRunId): stdClass
    {
        $action = $preview['action'];
        if (($action === 'return') !== ($nextRunId === null)) throw new RequestRejected('invalid-choice');
        $next = clone $image;
        $next->episodeId = 'spec007';
        $next->episodes = clone $image->episodes;
        $ledger = $next->episodes->spec007 = clone $image->episodes->spec007;
        $prior = $ledger->activeRun;
        $record = self::transitionRecord($prior, $operationId, $preview['warningVersion'], $action, $preview['dispatch']);
        if ($action === 'return') {
            $run = clone $prior;
            $run->archivedSegments[] = $prior->activeSegment;
        } else {
            $ledger->archivedRuns[] = $prior;
            $run = (object)['runId'=>$nextRunId, 'origin'=>$preview['origin'], 'replay'=>$record, 'archivedSegments'=>[]];
        }
        $run->roomId = $preview['roomId'];
        $run->safePositionId = $preview['safePositionId'];
        $run->safeState = 'stable-exploration';
        $run->activeSegment = (object)[
            'segmentId'=>$nextSegmentId, 'return'=>$action === 'return' ? $record : null,
            'proofs'=>$preview['retained'],
            'choices'=>(object)[WildernessRecords::ACCORD=>null, WildernessRecords::VERDICT=>null],
            'journal'=>(object)['mapRoomIds'=>[$run->roomId], 'discoveryIds'=>[], 'completedQuestIds'=>[],
                'personalNotes'=>'', 'hypotheses'=>[], 'assistance'=>[], 'evidence'=>[]],
        ];
        $ledger->activeRun = $run;
        return $next;
    }
}
