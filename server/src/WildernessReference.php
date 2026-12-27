<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use Closure;
use JsonException;
use LengthException;
use PDO;
use RuntimeException;
use stdClass;
use UnexpectedValueException;

require_once __DIR__.'/CampaignSaveParts.php';
require_once __DIR__.'/WildernessJournalProjection.php';

final class WildernessHistoryUnavailable extends RuntimeException {}

/** An owner-scoped reference to the exact current save plus active station
 * evidence. No uploaded journals, archived choices or trusted client metadata. */
final class WildernessReference
{
    // Above this size, inspect published parts in sequence without assembling them.
    public const NATIVE_BYTES = 2 * 1024 * 1024;

    private static function slot(PDO $db, string $owner, int $revision, string $hash): array
    {
        if (!$db->inTransaction()) throw new \LogicException('Expected the account write transaction.');
        $q = $db->prepare('SELECT revision,schema_version,content_version,payload_hash,part_bytes,payload_json
            FROM saves WHERE account_id=?');
        $q->execute([$owner]);
        $row = $q->fetch();
        if (!$row || $row['revision'] !== $revision) throw new RequestRejected('save-revision-changed');
        if ($row['schema_version'] !== 3 || $row['content_version'] !== '3.0.0'
            || !hash_equals($row['payload_hash'], $hash)) throw new WildernessConflict();
        return $row;
    }

    /** Exact native bytes only. A projection must never satisfy a request for the save. */
    public static function read(PDO $db, string $owner, int $revision, string $hash): string
    {
        $row = self::slot($db, $owner, $revision, $hash);
        if ($row['part_bytes'] > self::NATIVE_BYTES) throw new WildernessHistoryUnavailable();
        return self::native($db, $owner, $revision, $hash, $row);
    }

    private static function native(PDO $db, string $owner, int $revision, string $hash, array $row): string
    {
        if ($row['part_bytes'] !== null) {
            return (new CampaignSaveParts($row['part_bytes'], $hash))->verifiedBytes($db, $owner, $revision);
        }
        if (!hash_equals($hash, hash('sha256', $row['payload_json']))) throw new WildernessConflict();
        return $row['payload_json'];
    }

    /** Consume every row at the reviewed revision, including any unexpected tail. */
    private static function parts(PDO $db, string $owner, int $revision, string $hash, int $bytes): Closure
    {
        if (!$db->inTransaction()) throw new \LogicException('Expected the account write transaction.');
        $query = $db->prepare('SELECT part_index,sha256,payload FROM campaign_save_parts
            WHERE account_id=? AND revision=? ORDER BY part_index');
        $query->execute([$owner, $revision]);
        $index = 0;
        return static function () use ($query, $hash, &$bytes, &$index): ?string {
            $row = $query->fetch(PDO::FETCH_ASSOC);
            if (!$row && $bytes === 0) return null;
            $length = min($bytes, WildernessJournalProjection::WINDOW);
            if (!$row || !$length || $row['part_index'] !== $index || !hash_equals($hash, $row['sha256'])
                || strlen($row['payload']) !== $length) throw new RequestRejected('invalid-request');
            $index++;
            $bytes -= $length;
            return $row['payload'];
        };
    }

    /** Read only this owner's prevalidated, published base. The server constructs
     * a private working view for native validation, never for save or restore. */
    public static function forDecision(PDO $db, string $owner, int $revision, string $hash): string
    {
        $row = self::slot($db, $owner, $revision, $hash);
        $bytes = $row['part_bytes'];
        if ($bytes === null || $bytes <= self::NATIVE_BYTES) return self::native($db, $owner, $revision, $hash, $row);
        try {
            $view = WildernessJournalProjection::project(self::parts($db, $owner, $revision, $hash, $bytes));
        } catch (LengthException) {
            throw new WildernessHistoryUnavailable();
        } catch (UnexpectedValueException|JsonException) {
            throw new RequestRejected('invalid-request');
        }
        if ($view['bytes'] !== $bytes || !hash_equals($hash, $view['sha256'])) throw new RequestRejected('invalid-request');
        return $view['working'];
    }

    /** Recheck every original byte under the final account lock. */
    public static function assertParts(PDO $db, string $owner, int $revision, string $hash, int $bytes): void
    {
        $next = self::parts($db, $owner, $revision, $hash, $bytes);
        $digest = hash_init('sha256');
        while (($chunk = $next()) !== null) hash_update($digest, $chunk);
        if (!hash_equals($hash, hash_final($digest))) throw new RequestRejected('invalid-request');
    }

    /** Use just the permitted fields in a private copy. The result still requires
     * the complete native validator, current server lineage and observation checks. */
    public static function proposal(string $raw, stdClass $changes, string $action): stdClass
    {
        $fields = ['adventureId','runId','segmentId','roomId','safePositionId','safeState','choices',
            'proofs','mapRoomIds','evidence','collection','outcome'];
        if (count((array)$changes) !== count($fields) || array_diff($fields, array_keys((array)$changes))
            || !is_string($changes->adventureId) || !is_string($changes->runId) || !is_string($changes->segmentId)
            || (($action === WildernessRecords::ACCORD) ? $changes->outcome !== null : !($changes->outcome instanceof stdClass))) {
            throw new RequestRejected('invalid-request');
        }
        $image = SaveValidator::decodeUniqueImage($raw);
        $ledger = $image->episodes->spec007 ?? null;
        $run = $ledger->activeRun ?? null;
        $segment = $run->activeSegment ?? null;
        if (!$segment || strcasecmp($image->adventureId, $changes->adventureId) !== 0
            || strcasecmp($run->runId, $changes->runId) !== 0 || strcasecmp($segment->segmentId, $changes->segmentId) !== 0) {
            throw new WildernessConflict();
        }
        $signed = $segment->choices->{WildernessRecords::VERDICT};
        $image->episodeId = 'spec007';
        foreach (['roomId','safePositionId','safeState'] as $key) $run->$key = $changes->$key;
        foreach (['choices','proofs'] as $key) $segment->$key = $changes->$key;
        foreach (['mapRoomIds','evidence'] as $key) $segment->journal->$key = $changes->$key;
        $ledger->collection = $changes->collection;
        if ($changes->outcome && !$signed) $image->outcomeHistory[] = $changes->outcome;
        if ($signed) {
            $prior = array_filter($image->outcomeHistory, static fn ($event) =>
                $event->episodeId === 'spec007' && strcasecmp($event->operationId, $signed->operationId) === 0);
            if (count($prior) !== 1 || $changes->outcome != reset($prior)) throw new WildernessConflict();
        }
        return $image;
    }
}
