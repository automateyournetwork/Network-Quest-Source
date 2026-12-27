<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Operations;

use NetworkQuest\{CityRuns, WildernessImageReader, WildernessOrigins, WildernessRecords,
    WildernessReference, WildernessReplayOverlay, WildernessProofReceipt};
use PDO;
use stdClass;

require_once dirname(__DIR__).'/WildernessReference.php';
require_once dirname(__DIR__).'/WildernessReplayOverlay.php';

/** The CLI selects the issued chain. Tests may opt into the separate local
 * fixture. Neither the archive nor a web request can choose the chain. */
final class WildernessRecovery
{
    public function __construct(public readonly bool $issued = false) {}

    /** The approved T060 fixture has one wider version predicate. Still compare
     * the exact SQL, checksums and live database structure in Snapshot. */
    public function partsMigration(string $sql): string
    {
        if ($this->issued) return $sql;
        $extended = preg_replace("/schema_version = 2\\s+AND content_version = '2\\.0\\.0'/",
            "((schema_version = 2 AND content_version = '2.0.0') OR (schema_version = 3 AND content_version = '3.0.0'))",
            $sql, 1, $count);
        PrivatePaths::check($count === 1);
        return $extended;
    }

    /** Check records even when a decision already appears in the saved prefix.
     * Imported histories legitimately have no local operation receipt. */
    public function checkRecords(PDO $db): void
    {
        PrivatePaths::check(!$db->query("SELECT 1 FROM wilderness_observations WHERE
            digest GLOB '*[^0-9a-f]*' OR stale NOT IN ('retry','configuration','superseded','relocation') LIMIT 1")->fetch());
        PrivatePaths::check(!$db->query('SELECT 1 FROM wilderness_observations
            GROUP BY account_id,adventure_id,segment_id HAVING max(position)+1<>count(*) LIMIT 1')->fetch());
        PrivatePaths::check(!$db->query('SELECT 1 FROM wilderness_segments w LEFT JOIN saves s USING(account_id)
            GROUP BY w.account_id,w.adventure_id HAVING s.revision IS NULL OR max(ordinal)<>count(*) LIMIT 1')->fetch());

        $find = $db->prepare('SELECT s.revision,w.accord,w.verdict,n.run_id,n.segment_id,n.origin,n.returned,n.replay
            FROM wilderness_segments w JOIN saves s USING(account_id)
            LEFT JOIN wilderness_segments n ON n.account_id=w.account_id AND n.adventure_id=w.adventure_id
            AND n.ordinal=w.ordinal+1 WHERE w.account_id=? AND w.adventure_id=? AND w.run_id=? AND w.segment_id=?');
        foreach ($db->query('SELECT * FROM wilderness_operations') as $row) {
            $receipt = WildernessProofReceipt::acknowledgement($row['receipt']);
            PrivatePaths::check((bool)preg_match('/^[0-9a-f]{64}$/D', $row['fingerprint'])
                && is_string($receipt->operationId ?? null) && !strcasecmp($row['operation_id'], $receipt->operationId)
                && is_string($receipt->adventureId ?? null) && is_string($receipt->runId ?? null)
                && is_string($receipt->segmentId ?? null) && is_int($receipt->revision ?? null)
                && in_array($receipt->action ?? null, [WildernessRecords::ACCORD,WildernessRecords::VERDICT,'return','replay'], true));
            $find->execute([$row['account_id'], $receipt->adventureId, $receipt->runId, $receipt->segmentId]);
            $point = $find->fetch();
            PrivatePaths::check($point && $receipt->revision >= 1 && $receipt->revision <= $point['revision']);
            if ($receipt->action === 'return' || $receipt->action === 'replay') {
                $return = $receipt->action === 'return';
                $record = json_decode($point[$return ? 'returned' : 'replay'] ?? 'null', flags: JSON_THROW_ON_ERROR);
                $room = $return ? 'spec007:W09' : 'spec007:W01';
                PrivatePaths::check($record && !strcasecmp($receipt->operationId, $record->operationId)
                    && !strcasecmp($record->fromSegmentId, $receipt->segmentId)
                    && !strcasecmp($receipt->nextRunId, $point['run_id'])
                    && !strcasecmp($receipt->nextSegmentId, $point['segment_id'])
                    && $receipt->roomId === $room && $receipt->safePositionId === $room.'.entry'
                    && $receipt->warningVersion === 1
                    && $receipt->dispatch === ($return ? 'preserved' : $record->dispatch)
                    && WildernessOrigins::matches($receipt->origin, json_decode($point['origin'], flags: JSON_THROW_ON_ERROR)));
            } else {
                $field = $receipt->action === WildernessRecords::ACCORD ? 'accord' : 'verdict';
                $signature = json_decode($point[$field] ?? 'null', flags: JSON_THROW_ON_ERROR);
                PrivatePaths::check($signature && !strcasecmp($signature->operationId, $receipt->operationId)
                    && WildernessOrigins::matches($receipt->signature ?? null, $signature));
            }
        }
    }

    /** Read the actual saved revision first, then verify the authoritative suffix
     * against it. Missing unsaved observations stay absent, just as at sign-in. */
    public function checkSlot(PDO $db, array $slot, array $summary): void
    {
        $owner = $slot['account_id'];
        $raw = WildernessReference::forDecision($db, $owner, $slot['revision'], $slot['payload_hash']);
        $image = WildernessImageReader::readNative($raw)->validation->candidate();
        unset($raw);
        PrivatePaths::check($image && $image->episodes->spec007->activeRun
            && $image->adventureId === $slot['adventure_id'] && $image->episodeId === ($summary['episodeId'] ?? null));
        // A confirmed Hall signature or city replay can be newer than the
        // manual save. Verify its exact saved prefix as for two-realm slots.
        $city = CityRuns::load($db, $owner, $image->adventureId);
        PrivatePaths::check($city && CityRuns::coversSnapshot($image, $city, $slot['city_epoch']));
        $world = match ($image->episodeId) {
            'spec001' => $image->episodes->spec001,
            'spec002' => $image->episodes->spec002->activeRun,
            'spec007' => $image->episodes->spec007->activeRun
        };
        PrivatePaths::check($world->roomId === ($summary['roomId'] ?? null) && array_key_exists('outcome', $summary)
            && ($world->continueOutcome ?? null) === $summary['outcome']);
        $overlay = WildernessReplayOverlay::read($db, $owner, $image, $slot);
        $this->observations($db, $owner, $image, $overlay['changes']);
        $this->retained($db, $owner, $image, $overlay);
    }

    /** A UUID that exists in this run is insufficient. A return must retain
     * the same references under the same objectives. A replay retains none. */
    private function retained(PDO $db, string $owner, stdClass $image, array $overlay): void
    {
        $rules = WildernessImageReader::replayRules($image, 'return');
        PrivatePaths::check($rules !== null);
        $carry = array_fill_keys($rules['retained'], true);
        $active = $image->episodes->spec007->activeRun->activeSegment;
        $saved = [];
        foreach (WildernessRecords::segments($image) as [, $segment]) {
            $saved[strtolower($segment->segmentId)] = $segment;
        }
        $lookup = $db->prepare('SELECT segment_id,stale FROM wilderness_observations
            WHERE account_id=? AND adventure_id=? AND observation_id=?');
        $query = $db->prepare('SELECT s.segment_id,s.verdict,o.receipt FROM wilderness_segments s
            JOIN wilderness_segments n ON n.account_id=s.account_id AND n.adventure_id=s.adventure_id
            AND n.ordinal=s.ordinal+1 JOIN wilderness_operations o ON o.account_id=s.account_id
            AND o.operation_id=json_extract(coalesce(n.returned,n.replay),\'$.operationId\')
            WHERE s.account_id=? AND s.adventure_id=? ORDER BY s.ordinal');
        $query->execute([$owner,$image->adventureId]);
        $previous = [];
        $missing = array_fill_keys($overlay['missingObservationIds'], true);
        foreach ($query as $row) {
            $step = json_decode($row['receipt'], flags: JSON_THROW_ON_ERROR);
            PrivatePaths::check(($step->retained ?? null) instanceof stdClass);
            $claims = (array)$step->retained;
            if ($step->action === 'replay') {
                PrivatePaths::check(!$claims);
                $previous = [];
                continue;
            }
            PrivatePaths::check($step->action === 'return' && !array_diff_key($claims, $carry));
            $source = $saved[strtolower($row['segment_id'])] ?? null;
            $required = $previous;
            if ($source) {
                foreach (array_intersect_key((array)$source->proofs, $carry) as $key=>$id) {
                    if (!isset($overlay['staleObservations']->{strtolower($id)})) $required[$key] = $id;
                }
            }
            $signed = json_decode($row['verdict'] ?? 'null', flags: JSON_THROW_ON_ERROR);
            if ($signed) {
                // EW-B2 signs the ordered O01–O23 vector and its ticket mapping.
                PrivatePaths::check(count($signed->proofIds) === 23);
                $fixed = (array)$signed->ticketIds;
                foreach ($signed->proofIds as $i=>$id) $fixed[sprintf('spec007:O%02d',$i+1)] = $id;
                foreach (array_intersect_key($fixed, $carry) as $key=>$id) {
                    PrivatePaths::check(!isset($required[$key]) || !strcasecmp($required[$key], $id));
                    $required[$key] = $id;
                }
            }
            foreach ($required as $key=>$id) {
                PrivatePaths::check(isset($claims[$key]) && !strcasecmp($claims[$key], $id));
            }
            $seen = [];
            foreach ($claims as $key=>$id) {
                PrivatePaths::check(is_string($id) && !isset($seen[strtolower($id)]));
                $seen[strtolower($id)] = true;
                $lookup->execute([$owner,$image->adventureId,$id]);
                $proof = $lookup->fetch();
                PrivatePaths::check($proof && $proof['stale'] === null);
                if (isset($required[$key])) continue;
                // Only a newly earned, unsaved proof in the source segment
                // can extend a prior return. An archived segment is complete.
                PrivatePaths::check((!$source || $source === $active) && isset($missing[strtolower($id)])
                    && !strcasecmp($proof['segment_id'], $row['segment_id']));
            }
            $previous = $claims;
        }
    }

    private function observations(PDO $db, string $owner, stdClass $image, array $changes): void
    {
        $adventure = $image->adventureId;
        $city = $image->episodes->spec002;
        $lookup = $db->prepare('SELECT invalidated FROM city_observations
            WHERE account_id=? AND adventure_id=? AND run_id=? AND observation_id=?');
        foreach ([...$city->archivedRuns, $city->activeRun] as $run) {
            foreach ($run->journal->evidence as $item) {
                $lookup->execute([$owner, $adventure, $run->runId, $item->id]);
                $state = $lookup->fetchColumn();
                PrivatePaths::check($state !== false && ($state === 1 || (!$item->stale && $item->staleReason === null)));
            }
        }
        $lookup = $db->prepare('SELECT position,digest FROM wilderness_observations
            WHERE account_id=? AND adventure_id=? AND segment_id=? AND observation_id=?');
        foreach (WildernessRecords::segments($image) as [, $segment]) {
            foreach ($segment->journal->evidence as $i=>$item) {
                $lookup->execute([$owner, $adventure, $segment->segmentId, $item->id]);
                $row = $lookup->fetch();
                PrivatePaths::check($row && $row['position'] === $i
                    && hash_equals($row['digest'], WildernessRecords::observationDigest($item)));
            }
        }
        // Verify the signed IDs even for legacy receipts without station proof.
        // Any supplied station attachment was already checked by the overlay.
        $proof = $db->prepare('SELECT 1 FROM wilderness_observations o JOIN wilderness_segments s
            USING(account_id,adventure_id,segment_id) WHERE o.account_id=? AND o.adventure_id=?
            AND s.run_id=? AND o.observation_id=?');
        foreach ($changes as $step) {
            $ids = match ($step->action) {
                WildernessRecords::ACCORD => [$step->signature->proofId],
                WildernessRecords::VERDICT => [...$step->signature->proofIds, $step->signature->assignmentId,
                    ...array_values((array)$step->signature->ticketIds), ...array_values((array)$step->signature->hearing)],
                default => array_values((array)$step->retained)
            };
            foreach ($ids as $id) {
                $proof->execute([$owner, $adventure, $step->runId, $id]);
                PrivatePaths::check($proof->fetchColumn() === 1);
            }
        }
    }
}
