<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use LogicException;
use PDO;
use RuntimeException;
use stdClass;

require_once __DIR__.'/WildernessImageReader.php';
require_once __DIR__.'/CityRuns.php';
require_once __DIR__.'/CampaignChoicePolicy.php';

final class WildernessConflict extends RuntimeException {}

/**
 * Server-owned decision lineage, independent of the last saved location.
 * Call only inside the authenticated account transaction with native-admitted
 * images. Never infer a new authority from a signature submitted for signing.
 */
final class WildernessRecords
{
    public const ACCORD = 'spec007:EW-B1';
    public const VERDICT = 'spec007:EW-B2';

    private static function canonical(mixed $value, string $field = ''): mixed
    {
        if ($value instanceof stdClass) {
            $fields = (array)$value;
            ksort($fields, SORT_STRING);
            foreach ($fields as $key=>$part) {
                $fields[$key] = self::canonical($part, $field === 'ticketIds' ? 'id' : (string)$key);
            }
            return (object)$fields;
        }
        if (is_array($value)) return array_map(fn ($part) => self::canonical($part, $field), $value);
        // Identity comparisons ignore UUID spelling only on actual reference fields.
        // In particular a UUID-shaped personal note is still case-sensitive text.
        if (is_string($value) && in_array($field, [
            'id', 'runId', 'segmentId', 'attemptId', 'operationId', 'proofId', 'proofIds', 'basisIds', 'evidenceId',
            'evidenceIds', 'sourceRunId', 'verdictId', 'leadId', 'shutdownRunId', 'shutdownVerdictId',
            'fromRunId', 'fromSegmentId', 'accordOperationId', 'assignmentId', 'pathId', 'ipv4Id', 'ipv6Id',
            'translationId', 'reportId', 'trackedId', 'convergenceId',
        ], true) && preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iD', $value)) {
            return strtolower($value);
        }
        return $value;
    }

    private static function encode(mixed $value): string
    {
        return json_encode(self::canonical($value), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    /** Bind the earlier realms, including locked city evidence, to the slot we actually read. */
    private static function binding(array $slot, stdClass $image): string
    {
        return hash('sha256', self::encode([$slot['account_id'], $slot['revision'], $slot['payload_hash'],
            strtolower($image->adventureId), $image->episodes->spec001, $image->episodes->spec002,
            array_values(array_filter($image->outcomeHistory, fn ($e) => $e->episodeId !== 'spec007'))]));
    }

    private static function slot(PDO $db, string $owner, stdClass $image, int $revision,
        bool $allowEarlierCity = false): array
    {
        if (!$db->inTransaction()) throw new LogicException('Expected the account write transaction.');
        $query = $db->prepare('SELECT account_id,adventure_id,revision,schema_version,content_version,payload_hash,
            part_bytes,payload_json,wilderness_binding,city_epoch FROM saves WHERE account_id=?');
        $query->execute([$owner]);
        $slot = $query->fetch();
        if (!$slot || $slot['revision'] !== $revision) throw new RequestRejected('save-revision-changed');
        if ($slot['schema_version'] !== 3 || $slot['content_version'] !== '3.0.0'
            || strcasecmp($slot['adventure_id'], $image->adventureId) !== 0) throw new WildernessConflict();
        if ($slot['part_bytes'] === null && !hash_equals($slot['payload_hash'], hash('sha256', $slot['payload_json']))) {
            throw new WildernessConflict();
        }
        $city = CityRuns::load($db, $owner, $image->adventureId);
        if (!$city || !CityRuns::coversSnapshot($image, $city, $slot['city_epoch'])
            || (!$allowEarlierCity && !CityRuns::same(CityRuns::claimed($image), $city))) throw new WildernessConflict();
        return $slot;
    }

    public static function assertBase(PDO $db, string $owner, stdClass $image, int $revision, ?string $base = null,
        bool $allowEarlierCity = false): void
    {
        $slot = self::slot($db, $owner, $image, $revision, $allowEarlierCity);
        if (!hash_equals(self::binding($slot, $image), $slot['wilderness_binding'] ?? '')
            || ($base !== null && !hash_equals($slot['payload_hash'], $base))) throw new WildernessConflict();
        // Only the server may construct a working view of large histories.
        // An inline proposal cannot substitute its own abbreviated journals.
        if ($slot['part_bytes'] !== null) {
            if ($base === null && $slot['part_bytes'] > WildernessReference::NATIVE_BYTES) throw new WildernessConflict();
            WildernessReference::assertParts($db, $owner, $revision, $slot['payload_hash'], $slot['part_bytes']);
        }
    }

    /** Chronological order, including the last segment of each retired run. */
    public static function segments(stdClass $image): array
    {
        $ledger = $image->episodes->spec007;
        if (!$ledger->activeRun) throw new RequestRejected('invalid-choice');
        $segments = [];
        foreach ([...$ledger->archivedRuns, $ledger->activeRun] as $run) {
            foreach ([...$run->archivedSegments, $run->activeSegment] as $segment) $segments[] = [$run, $segment];
        }
        return $segments;
    }

    /** Explicit prevalidated import or successful replay only. No update on conflict. */
    public static function append(PDO $db, string $owner, string $adventure, int $ordinal, stdClass $run, stdClass $segment): void
    {
        if (!$db->inTransaction()) throw new LogicException('Expected the account write transaction.');
        $json = fn ($x) => $x === null ? null : json_encode($x, JSON_THROW_ON_ERROR);
        $db->prepare('INSERT INTO wilderness_segments(account_id, adventure_id, ordinal, run_id, segment_id,
            origin, replay, returned, accord, verdict) VALUES(?,?,?,?,?,?,?,?,?,?)')
            ->execute([$owner, $adventure, $ordinal, $run->runId, $segment->segmentId,
                $json($run->origin), $json($run->replay), $json($segment->return),
                $json($segment->choices->{self::ACCORD}), $json($segment->choices->{self::VERDICT})]);
    }

    public static function epoch(PDO $db, string $owner, string $adventure): int
    {
        $statement = $db->prepare('SELECT COALESCE(MAX(ordinal)-1,0)+COUNT(accord)+COUNT(verdict)
            FROM wilderness_segments WHERE account_id=? AND adventure_id=?');
        $statement->execute([$owner, $adventure]);
        return (int)$statement->fetchColumn();
    }

    /** Compare every recorded predecessor. Only the requested active point may change. */
    public static function check(PDO $db, string $owner, stdClass $image, ?string $action = null): array
    {
        if (!$db->inTransaction()) throw new LogicException('Expected the account write transaction.');
        $query = $db->prepare('SELECT * FROM wilderness_segments WHERE account_id=? AND adventure_id=? ORDER BY ordinal');
        $query->execute([$owner, $image->adventureId]);
        $known = $query->fetchAll();
        $claims = self::segments($image);
        if (count($known) !== count($claims)) throw new WildernessConflict();
        foreach ($claims as $i => [$run, $segment]) {
            $row = $known[$i];
            $active = $i === count($claims) - 1;
            if ($row['ordinal'] !== $i + 1 || strcasecmp($row['run_id'], $run->runId) !== 0
                || strcasecmp($row['segment_id'], $segment->segmentId) !== 0) throw new WildernessConflict();
            foreach (['origin'=>$run->origin, 'replay'=>$run->replay, 'returned'=>$segment->return,
                      'accord'=>$segment->choices->{self::ACCORD}, 'verdict'=>$segment->choices->{self::VERDICT}] as $field=>$value) {
                if ($active && (($action === self::ACCORD && $field === 'accord')
                    || ($action === self::VERDICT && $field === 'verdict'))) {
                    if ($row[$field] !== null) throw new WildernessConflict();
                    continue;
                }
                $record = json_decode($row[$field] ?? 'null', flags: JSON_THROW_ON_ERROR);
                if (self::encode($value) !== self::encode($record)) throw new WildernessConflict();
            }
        }
        return $known[array_key_last($known)];
    }

    /** The stale flag is stored separately, so it may advance after a save. */
    public static function observationDigest(stdClass $evidence): string
    {
        $copy = clone $evidence;
        unset($copy->staleReason);
        return hash('sha256', self::encode($copy));
    }

    /**
     * Rebind neither a stored UUID nor its position. A saved or signed reading
     * can become stale but cannot become fresh again. Never retain note text.
     */
    public static function observations(PDO $db, string $owner, stdClass $image, bool $verifyOnly = false): void
    {
        if (!$db->inTransaction()) throw new LogicException('Expected the account write transaction.');
        $adventure = $image->adventureId;
        $query = $db->prepare('SELECT * FROM wilderness_observations WHERE account_id=? AND adventure_id=?');
        $query->execute([$owner, $adventure]);
        $old = [];
        foreach ($query as $row) $old[strtolower($row['observation_id'])] = $row;
        $insert = $db->prepare('INSERT INTO wilderness_observations
            (account_id,adventure_id,segment_id,position,observation_id,digest,stale) VALUES(?,?,?,?,?,?,?)');
        $retire = $db->prepare('UPDATE wilderness_observations SET stale=? WHERE account_id=? AND adventure_id=? AND observation_id=?');
        $added = [];
        foreach (self::segments($image) as [, $segment]) {
            foreach ($segment->journal->evidence as $i => $evidence) {
                $id = strtolower($evidence->id);
                $digest = self::observationDigest($evidence);
                $row = $old[$id] ?? null;
                if (!$row) {
                    if ($verifyOnly) throw new WildernessConflict();
                    $added[] = [$owner,$adventure,$segment->segmentId,$i,$id,$digest,$evidence->staleReason];
                    continue;
                }
                if (strcasecmp($segment->segmentId, $row['segment_id']) !== 0 || $i !== $row['position']
                    || !hash_equals($row['digest'], $digest)
                    || ($row['stale'] !== null && $row['stale'] !== $evidence->staleReason)) {
                    throw new WildernessConflict();
                }
                if ($row['stale'] !== $evidence->staleReason) {
                    if ($verifyOnly) throw new WildernessConflict();
                    $retire->execute([$evidence->staleReason, $owner, $adventure, $id]);
                }
                unset($old[$id]);
            }
        }
        if ($old) throw new WildernessConflict();
        foreach ($added as $fresh) $insert->execute($fresh);
    }

    /** Called only by a separate, explicit save after validation and lineage establishment. */
    public static function attach(PDO $db, string $owner, stdClass $image, int $revision, string $verifiedHash): void
    {
        $slot = self::slot($db, $owner, $image, $revision);
        if (!hash_equals($slot['payload_hash'], $verifiedHash)) throw new WildernessConflict();
        self::check($db, $owner, $image);
        self::observations($db, $owner, $image);
        $db->prepare('UPDATE saves SET wilderness_binding=?,wilderness_epoch=? WHERE account_id=? AND revision=?')
            ->execute([self::binding($slot, $image), self::epoch($db, $owner, $image->adventureId), $owner, $revision]);
    }
}
