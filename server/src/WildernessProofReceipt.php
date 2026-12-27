<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use PDO;
use stdClass;

require_once __DIR__.'/WildernessReplay.php';

/**
 * The evidence attached to a confirmed decision, separate from the save.
 * Only the new validated station rows and their references are recoverable.
 * No notes, hints, party, equipment, earlier realm, position or tab state.
 */
final class WildernessProofReceipt
{
    /** GET and exact retries share a closed acknowledgement. Personal or
     * unrecognised fields in the private store must never reach either path. */
    public static function acknowledgement(string $raw, ?stdClass &$station = null): stdClass
    {
        $receipt = SaveValidator::decodeUniqueImage($raw);
        if (!$receipt instanceof stdClass || !is_int($receipt->revision ?? null) || $receipt->revision < 1) {
            throw new WildernessConflict();
        }
        if (property_exists($receipt, 'station')) {
            if (!$receipt->station instanceof stdClass) throw new WildernessConflict();
            $station = $receipt->station;
            unset($receipt->station);
        }
        $keys = ['operationId', 'revision', 'action', 'adventureId', 'runId', 'segmentId'];
        $extra = match ($receipt->action ?? null) {
            WildernessRecords::ACCORD, WildernessRecords::VERDICT => ['signature'],
            'return', 'replay' => ['nextRunId', 'nextSegmentId', 'warningVersion', 'roomId',
                'safePositionId', 'dispatch', 'origin', 'retained', 'retired'],
            default => throw new WildernessConflict(),
        };
        $fields = (array)$receipt;
        if (count($fields) !== count($keys) + count($extra)
            || array_diff([...$keys, ...$extra], array_keys($fields))
            || !WildernessImageReader::validDecisionFields($receipt)) throw new WildernessConflict();
        return $receipt;
    }

    /** In the same transaction as the signature. The subsequent observations()
     * check enforces every old identity, position, digest and stale transition. */
    public static function capture(PDO $db, string $owner, stdClass $image): stdClass
    {
        $segment = $image->episodes->spec007->activeRun->activeSegment;
        $evidence = $segment->journal->evidence;
        $query = $db->prepare('SELECT position,stale FROM wilderness_observations
            WHERE account_id=? AND adventure_id=? AND segment_id=? ORDER BY position');
        $query->execute([$owner, $image->adventureId, $segment->segmentId]);
        $offset = 0;
        $stale = [];
        foreach ($query as $known) {
            if ($known['position'] !== $offset || !isset($evidence[$offset])) throw new WildernessConflict();
            $row = $evidence[$offset++];
            if ($known['stale'] !== $row->staleReason) $stale[strtolower($row->id)] = $row->staleReason;
        }
        return (object)['offset'=>$offset, 'evidence'=>array_slice($evidence, $offset), 'stale'=>(object)$stale,
            'proofs'=>$segment->proofs, 'mapRoomIds'=>$segment->journal->mapRoomIds];
    }

    /** Work only on a private copy. The signed hearing, unlike a manual
     * save, doesn't change the saved anchor or overwrite notebook words. */
    public static function project(PDO $db, string $owner, stdClass $saved, array $changes, array $attachments): stdClass
    {
        $image = SaveValidator::decodeUniqueImage(json_encode($saved, JSON_THROW_ON_ERROR));
        foreach ($changes as $step) {
            $ledger = $image->episodes->spec007;
            $run = $ledger->activeRun;
            $segment = $run->activeSegment;
            if (strcasecmp($step->runId, $run->runId) || strcasecmp($step->segmentId, $segment->segmentId)) {
                throw new WildernessConflict();
            }
            if (isset($attachments[$step->operationId])) {
                self::apply($segment, $attachments[$step->operationId]);
            }
            if ($step->action === 'return' || $step->action === 'replay') {
                $image = WildernessReplay::apply($image, $step->action, $step->operationId, $step->nextSegmentId,
                    $step->action === 'return' ? null : $step->nextRunId);
                continue;
            }
            $segment->choices->{$step->action} = $step->signature;
            if ($step->action === WildernessRecords::VERDICT) {
                $image->outcomeHistory[] = (object)['episodeId'=>'spec007', 'runId'=>$run->runId,
                    'segmentId'=>$segment->segmentId, 'operationId'=>$step->signature->operationId];
                $invitation = WildernessImageReader::invitation();
                if (!in_array($invitation, $ledger->collection->itemIds, true)) {
                    $ledger->collection->itemIds[] = $invitation;
                }
            }
            // A later hearing can replace this proof index and the map.
            // Admit each signature while its own observations and IDs are
            // current. Return and replay already admit their new images.
            if (!WildernessImageReader::readNative(json_encode($image, JSON_THROW_ON_ERROR))->validation->ok) {
                throw new WildernessConflict();
            }
        }
        WildernessRecords::check($db, $owner, $image);
        WildernessRecords::observations($db, $owner, $image, verifyOnly: true);
        return $image;
    }

    private static function apply(stdClass $segment, stdClass $patch): void
    {
        $journal = $segment->journal;
        if (count((array)$patch) !== 5 || ($patch->offset ?? null) !== count($journal->evidence)
            || !is_array($patch->evidence ?? null) || !array_is_list($patch->evidence)
            || !($patch->stale ?? null) instanceof stdClass || !($patch->proofs ?? null) instanceof stdClass
            || !is_array($patch->mapRoomIds ?? null) || !array_is_list($patch->mapRoomIds)
            || !array_all($patch->mapRoomIds, static fn ($id) => is_string($id))
            || array_diff($journal->mapRoomIds, $patch->mapRoomIds)) throw new WildernessConflict();
        $stale = (array)$patch->stale;
        foreach ($journal->evidence as $row) {
            $id = strtolower($row->id);
            if (!isset($stale[$id])) continue;
            if ($row->staleReason !== null) throw new WildernessConflict();
            $row->staleReason = $stale[$id];
            unset($stale[$id]);
        }
        if ($stale) throw new WildernessConflict();
        $journal->evidence = [...$journal->evidence, ...$patch->evidence];
        $journal->mapRoomIds = $patch->mapRoomIds;
        $segment->proofs = $patch->proofs;
    }
}
