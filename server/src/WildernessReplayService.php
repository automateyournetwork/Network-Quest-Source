<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use PDO;
use stdClass;
use Throwable;

require_once __DIR__.'/WildernessOperationService.php';
require_once __DIR__.'/WildernessReplay.php';
require_once __DIR__.'/WildernessReplayOverlay.php';

/** Replay and signing share the same receipts,
 * slot validation, rights check, account lock and ordered segment lineage. */
final readonly class WildernessReplayService extends WildernessOperationService
{
    protected const string DOMAIN = "spec007-replay\0";

    /** Read the one current slot. No request-supplied owner or checkpoint. */
    public function restore(array $fields, ?callable $beforeRecheck = null): array
    {
        try {
            $headers = Security::headers($fields);
            $prior = $this->accounts->run(fn () => $this->sessions->require($headers['cookie'] ?? null));
            [$slot, $json] = $this->transaction($prior, function (PDO $db, string $owner) {
                if (($this->ownsLevelThree)($db, $owner) !== true) throw new RequestRejected('forbidden');
                $q = $db->prepare('SELECT revision,payload_hash,wilderness_epoch FROM saves WHERE account_id=?');
                $q->execute([$owner]);
                $slot = $q->fetch();
                if (!$slot) throw new RequestRejected('save-revision-changed');
                return [$slot, WildernessReference::forDecision($db, $owner, $slot['revision'], $slot['payload_hash'])];
            });
            $image = WildernessImageReader::readNative($json)->validation->candidate();
            if (!$image || !$image->episodes->spec007->activeRun) throw new WildernessConflict();
            if ($beforeRecheck) $beforeRecheck();
            return self::success($this->transaction($prior, function (PDO $db, string $owner) use ($image, $slot) {
                if (($this->ownsLevelThree)($db, $owner) !== true) throw new RequestRejected('forbidden');
                return WildernessReplayOverlay::read($db, $owner, $image, $slot);
            }));
        } catch (Throwable $error) {
            return self::problem($error);
        }
    }

    protected static function prepare(stdClass $command, string $key, callable $load): array
    {
        $reference = property_exists($command, 'base');
        $proof = property_exists($command, 'proof');
        if (count((array)$command) !== 6 + (int)$reference + (int)$proof
            || !in_array($command->action ?? null, ['return', 'replay'], true)
            || !($command->review ?? null) instanceof stdClass || !is_string($command->nextSegmentId ?? null)
            || !property_exists($command, 'nextRunId')
            || ($command->action === 'return' ? $command->nextRunId !== null : !is_string($command->nextRunId))
            || (!$reference && !$proof) || ($proof && !$command->proof instanceof stdClass)) {
            throw new RequestRejected('invalid-request');
        }
        if (!$reference) {
            $json = json_encode($command->proof, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
            return WildernessReplay::prepare($json, $command, $key, []);
        }
        [$json, $history] = $load(static function (PDO $db, string $owner) {
            $q = $db->prepare('SELECT w.segment_id,w.returned FROM wilderness_segments w
                JOIN saves s ON s.account_id=w.account_id AND s.adventure_id=w.adventure_id
                WHERE w.account_id=? ORDER BY w.ordinal');
            $q->execute([$owner]);
            return $q->fetchAll();
        });
        if ($proof) {
            // Use the same active-station patch as signing when a choice is
            // newer than the slot. No client notebook or archived segments.
            $point = isset($command->proof->outcome) ? WildernessRecords::VERDICT : WildernessRecords::ACCORD;
            $proposal = WildernessReference::proposal($json, $command->proof, $point);
            $json = json_encode($proposal, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
            unset($proposal);
        }
        return WildernessReplay::prepare($json, $command, $key, $history);
    }

    protected static function commit(PDO $db, string $owner, stdClass $image, stdClass $command,
        string $key, mixed $transition): array
    {
        [$review, $run] = $transition;
        $known = WildernessRecords::check($db, $owner, $image);
        WildernessRecords::observations($db, $owner, $image);
        WildernessRecords::append($db, $owner, $image->adventureId, $known['ordinal'] + 1, $run, $run->activeSegment);
        unset($review['choices'], $review['fromRoomId'], $review['activity'], $review['episodeId']);
        return ['operationId'=>$key, 'revision'=>$command->revision, 'nextRunId'=>$run->runId,
            'nextSegmentId'=>$run->activeSegment->segmentId] + $review;
    }
}
