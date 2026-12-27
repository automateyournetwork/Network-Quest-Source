<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use PDO;
use stdClass;

require_once __DIR__.'/WildernessRecords.php';
require_once __DIR__.'/WildernessProofReceipt.php';

/** Reconcile the decision record against a freshly verified slot. Never
 * return a synthetic save, resurrect an observation or copy notebook text. */
final class WildernessReplayOverlay
{
    public static function read(PDO $db, string $owner, stdClass $image, array $slot, ?stdClass &$working = null): array
    {
        $revision = $slot['revision'];
        $adventure = $image->adventureId;
        // A read may need to restore two ledgers over the same immutable
        // slot. A new decision still needs an up-to-date city history.
        WildernessRecords::assertBase($db, $owner, $image, $revision, $slot['payload_hash'],
            allowEarlierCity: $working === null);
        $saved = WildernessRecords::segments($image);
        $savedEpoch = count($saved) - 1;
        $available = [];
        foreach ($saved as [, $segment]) {
            foreach ($segment->choices as $choice) if ($choice) ++$savedEpoch;
            foreach ($segment->journal->evidence as $row) $available[strtolower($row->id)] = $row->staleReason;
        }
        if ($savedEpoch !== $slot['wilderness_epoch']) throw new WildernessConflict();

        $q = $db->prepare('SELECT observation_id,stale FROM wilderness_observations
            WHERE account_id=? AND adventure_id=? ORDER BY segment_id,position');
        $q->execute([$owner, $adventure]);
        $missing = $stale = [];
        foreach ($q as $row) {
            $id = strtolower($row['observation_id']);
            if (!array_key_exists($id, $available)) $missing[] = $id;
            elseif ($row['stale'] !== $available[$id]) {
                if ($available[$id] !== null) throw new WildernessConflict();
                $stale[$id] = $row['stale'];
            }
            unset($available[$id]);
        }
        if ($available) throw new WildernessConflict();

        $original = $image;
        $attachments = [];
        $lookup = $db->prepare('SELECT receipt FROM wilderness_operations WHERE account_id=? AND operation_id=?');
        $operation = static function (string $id, string $action, stdClass $run) use (
            $lookup, $owner, $adventure, $revision, &$attachments
        ): stdClass {
            $lookup->execute([$owner, $id]);
            $raw = $lookup->fetchColumn();
            if (!$raw) throw new WildernessConflict();
            $station = null;
            $receipt = WildernessProofReceipt::acknowledgement($raw, $station);
            if ($receipt->revision !== $revision || $receipt->action !== $action
                || strcasecmp($receipt->operationId, $id) !== 0 || strcasecmp($receipt->adventureId, $adventure) !== 0
                || strcasecmp($receipt->runId, $run->runId) !== 0
                || strcasecmp($receipt->segmentId, $run->activeSegment->segmentId) !== 0) throw new WildernessConflict();
            if ($station) $attachments[$receipt->operationId] = $station;
            return $receipt;
        };

        // The saved prefix can include imported choices with no local receipt.
        // Every later decision needs its own owner-scoped, ordered receipt.
        $q = $db->prepare('SELECT ordinal,returned,replay,accord,verdict FROM wilderness_segments
            WHERE account_id=? AND adventure_id=? AND ordinal>=? ORDER BY ordinal');
        $q->execute([$owner, $adventure, count($saved)]);
        $image = clone $image;
        $image->episodes = clone $image->episodes;
        $ledger = $image->episodes->spec007 = clone $image->episodes->spec007;
        $run = $ledger->activeRun = clone $ledger->activeRun;
        $run->activeSegment = clone $run->activeSegment;
        $run->activeSegment->choices = clone $run->activeSegment->choices;
        $savedId = $run->activeSegment->segmentId;
        $changes = [];
        foreach ($q as $row) {
            if ($row['ordinal'] > count($saved)) {
                $return = $row['returned'] !== null;
                $record = json_decode($row['returned'] ?? $row['replay'] ?? 'null', flags: JSON_THROW_ON_ERROR);
                if (!$record) throw new WildernessConflict();
                $changes[] = $step = $operation($record->operationId, $return ? 'return' : 'replay', $run);
                $record = WildernessReplay::transitionRecord($run, $step->operationId, $step->warningVersion,
                    $step->action, $step->dispatch);
                if ($return) {
                    $run->archivedSegments[] = $run->activeSegment;
                } else {
                    $ledger->archivedRuns[] = $run;
                    $run = $ledger->activeRun = (object)['runId'=>$step->nextRunId, 'origin'=>$step->origin,
                        'replay'=>$record, 'archivedSegments'=>[]];
                }
                $run->roomId = $step->roomId;
                $run->safePositionId = $step->safePositionId;
                $run->safeState = 'stable-exploration';
                $run->activeSegment = (object)['segmentId'=>$step->nextSegmentId, 'return'=>$return ? $record : null,
                    'proofs'=>$step->retained, 'choices'=>(object)[WildernessRecords::ACCORD=>null, WildernessRecords::VERDICT=>null]];
            }
            $choices = $run->activeSegment->choices;
            foreach (['accord'=>WildernessRecords::ACCORD, 'verdict'=>WildernessRecords::VERDICT] as $field=>$action) {
                if ($choices->$action || !$row[$field]) continue;
                $signed = json_decode($row[$field], flags: JSON_THROW_ON_ERROR);
                $changes[] = $step = $operation($signed->operationId, $action, $run);
                $choices->$action = $step->signature;
            }
        }
        // Only compare the server-owned fields of this temporary decision
        // projection. It cannot be passed to a save or fresh proof validator.
        WildernessRecords::check($db, $owner, $image);
        $epoch = WildernessRecords::epoch($db, $owner, $adventure);
        if ($epoch !== $savedEpoch + count($changes)) throw new WildernessConflict();
        if ($attachments || $working !== null) {
            $working = $changes
                ? WildernessProofReceipt::project($db, $owner, $original, $changes, $attachments)
                : $original;
            $run->activeSegment->proofs = $working->episodes->spec007->activeRun->activeSegment->proofs;
        }
        return ($attachments ? ['proofReceipts'=>(object)$attachments] : []) + [
            'adventureId'=>$adventure, 'revision'=>$revision, 'savedEpoch'=>$savedEpoch, 'epoch'=>$epoch,
            'savedSegmentId'=>$savedId, 'changes'=>$changes, 'missingObservationIds'=>$missing,
            'staleObservations'=>(object)$stale, 'active'=>[
                'runId'=>$run->runId, 'segmentId'=>$run->activeSegment->segmentId, 'origin'=>$run->origin,
                'roomId'=>$run->roomId, 'safePositionId'=>$run->safePositionId, 'safeState'=>$run->safeState,
                'choices'=>$run->activeSegment->choices, 'proofReferences'=>$run->activeSegment->proofs,
                'replay'=>$run->replay, 'return'=>$run->activeSegment->return,
            ]];
    }
}
