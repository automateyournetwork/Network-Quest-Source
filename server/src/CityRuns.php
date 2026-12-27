<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use PDO;
use stdClass;

/** Only call mutations in the owning account's immediate transaction. */
final class CityRuns
{
    public static function record(stdClass $run): stdClass
    {
        return (object)['runId'=>$run->runId, 'choices'=>$run->choices];
    }

    /** Project structurally validated claims for comparison or explicit first adoption. */
    public static function claimed(stdClass $snapshot): stdClass
    {
        $city = $snapshot->episodes->spec002;
        return (object)['adventureId'=>$snapshot->adventureId, 'activeRun'=>self::record($city->activeRun),
            'archivedRuns'=>array_map(self::record(...), $city->archivedRuns)];
    }

    public static function initial(string $adventure): stdClass
    {
        return (object)['adventureId'=>$adventure, 'archivedRuns'=>[], 'activeRun'=>(object)[
            'runId'=>strtolower($adventure), 'choices'=>(object)['IC-B1'=>null, 'IC-B2'=>null]]];
    }

    public static function load(PDO $db, string $account, string $adventure): ?stdClass
    {
        $query = $db->prepare('SELECT run_id,dispatch,verdict FROM city_runs WHERE account_id=? AND adventure_id=? ORDER BY generation');
        $query->execute([$account,$adventure]);
        $runs = [];
        foreach ($query as $row) {
            $runs[] = (object)['runId'=>$row['run_id'], 'choices'=>(object)[
                'IC-B1'=>json_decode($row['dispatch'] ?? 'null', flags: JSON_THROW_ON_ERROR),
                'IC-B2'=>json_decode($row['verdict'] ?? 'null', flags: JSON_THROW_ON_ERROR)]];
        }
        if (!$runs) return null;
        $active = array_pop($runs);
        return (object)['adventureId'=>$adventure, 'activeRun'=>$active, 'archivedRuns'=>$runs];
    }

    public static function same(stdClass $claimed, stdClass $known): bool
    {
        $records = [...$known->archivedRuns, $known->activeRun];
        if (count($records) !== count($claimed->archivedRuns) + 1) return false;
        foreach ([...$claimed->archivedRuns, $claimed->activeRun] as $i=>$run) {
            $record = $records[$i];
            if (strcasecmp($run->runId, $record->runId) !== 0
                || !CampaignChoicePolicy::sameSignature($run->choices->{'IC-B1'}, $record->choices->{'IC-B1'})
                || !CampaignChoicePolicy::sameSignature($run->choices->{'IC-B2'}, $record->choices->{'IC-B2'}, true)) return false;
        }
        return true;
    }

    /** A signed decision or replay can precede the next manual save. Allow
     * the saved current run to have a successor or a later signature. Its
     * existing decisions and every older run must still match exactly. */
    public static function coversSnapshot(stdClass $snapshot, stdClass $known, int $capturedEpoch): bool
    {
        $runs = [...$known->archivedRuns, $known->activeRun];
        $claimed = CityRuns::claimed($snapshot);
        $retired = count($claimed->archivedRuns);
        $epoch = $retired;
        foreach ([...$claimed->archivedRuns, $claimed->activeRun] as $i=>$saved) {
            $record = $runs[$i] ?? null;
            if (!$record || strcasecmp($saved->runId, $record->runId) !== 0) return false;
            foreach ($saved->choices as $fork=>$signature) {
                if ($signature === null) {
                    if ($i < $retired && $record->choices->{$fork} !== null) return false;
                    continue;
                }
                $epoch++;
                if (!CampaignChoicePolicy::sameSignature($signature, $record->choices->{$fork}, $fork === 'IC-B2')) return false;
            }
        }
        return $capturedEpoch === $epoch;
    }

    public static function append(PDO $db, string $account, string $adventure, int $generation, stdClass $run): void
    {
        $encode = static fn ($s) => $s === null ? null : json_encode($s, JSON_THROW_ON_ERROR);
        $db->prepare('INSERT INTO city_runs(account_id,adventure_id,generation,run_id,dispatch,verdict) VALUES(?,?,?,?,?,?)')
            ->execute([$account,$adventure,$generation,$run->runId,$encode($run->choices->{'IC-B1'}),$encode($run->choices->{'IC-B2'})]);
    }

    public static function epoch(PDO $db, string $account, string $adventure): int
    {
        $query = $db->prepare('SELECT COALESCE(MAX(generation)-1,0)+COUNT(dispatch)+COUNT(verdict) FROM city_runs WHERE account_id=? AND adventure_id=?');
        $query->execute([$account,$adventure]);
        return (int)$query->fetchColumn();
    }

    /** One generation/decision per response keeps long replay histories within the existing transport bound. */
    public static function restoreDecision(PDO $db, string $account, string $adventure, int $generation, string $point, ?string $savedOperation): array
    {
        $column = $point === 'IC-B1' ? 'dispatch' : 'verdict';
        $query = $db->prepare("SELECT r.run_id, r.$column AS signature, n.run_id AS successor FROM city_runs r
            LEFT JOIN city_runs n ON n.account_id=r.account_id AND n.adventure_id=r.adventure_id AND n.generation=r.generation+1
            WHERE r.account_id=? AND r.adventure_id=? AND r.generation=?");
        $query->execute([$account, $adventure, $generation]);
        $row = $query->fetch();
        if (!$row) throw new RequestRejected('city-conflict');
        $signature = json_decode($row['signature'] ?? 'null', flags: JSON_THROW_ON_ERROR);
        // The validated snapshot already carries both the full signature and its cited readings.
        $matchesSaved = $signature && $savedOperation !== null && strcasecmp($signature->operationId, $savedOperation) === 0;
        if ($matchesSaved) $signature = null;
        $proof = null;
        if ($signature) {
            $receipt = $db->prepare("SELECT json_extract(receipt, '$.proof') FROM city_operations WHERE account_id=? AND operation_id=?
                AND json_extract(receipt, '$.runId')=? COLLATE NOCASE AND json_extract(receipt, '$.adventureId')=? COLLATE NOCASE");
            $receipt->execute([$account, $signature->operationId, $row['run_id'], $adventure]);
            $json = $receipt->fetchColumn();
            if (is_string($json)) $proof = json_decode($json, flags: JSON_THROW_ON_ERROR);
        }
        return ['runId'=>$row['run_id'], 'successor'=>$row['successor'], 'matchesSaved'=>$matchesSaved, 'signature'=>$signature, 'proof'=>$proof];
    }

    /** Compaction can remove a reading from a journal. Once invalidated it stays retired. */
    public static function rememberObservations(PDO $db, string $account, stdClass $snapshot): void
    {
        $insert = $db->prepare('INSERT INTO city_observations(account_id, adventure_id, run_id, observation_id, invalidated)
            SELECT ?, ?, ?, json_extract(value, \'$[0]\'), json_extract(value, \'$[1]\') FROM json_each(?) WHERE true
            ON CONFLICT(account_id, adventure_id, observation_id, run_id) DO UPDATE SET invalidated=1
            WHERE excluded.invalidated=1 AND city_observations.invalidated=0');
        $city = $snapshot->episodes->spec002;
        foreach ([...$city->archivedRuns, $city->activeRun] as $run) {
            if (!$run->journal->evidence) continue;
            $readings = array_map(static fn ($reading) => [$reading->id, $reading->stale || $reading->staleReason !== null], $run->journal->evidence);
            $insert->execute([$account, $snapshot->adventureId, $run->runId, json_encode($readings, JSON_THROW_ON_ERROR)]);
        }
    }

    public static function citesIneligibleObservation(PDO $db, string $account, string $adventure, string $run, array $ids): bool
    {
        $query = $db->prepare('SELECT 1 FROM city_observations WHERE account_id=? AND adventure_id=?
            AND observation_id IN (SELECT value FROM json_each(?)) AND (run_id<>? OR invalidated=1) LIMIT 1');
        $query->execute([$account, $adventure, json_encode($ids, JSON_THROW_ON_ERROR), $run]);
        return $query->fetchColumn() !== false;
    }
}
