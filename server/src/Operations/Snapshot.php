<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Operations;

use NetworkQuest\CampaignSaveParts;
use NetworkQuest\CityRuns;
use NetworkQuest\Database;
use NetworkQuest\SaveValidator;
use PDO;
use stdClass;

final class Snapshot
{
    public static function checkSchema(Database $db, string $kind, ?WildernessRecovery $wilderness = null): int
    {
        $pdo = $db->connection();
        $installed = $db->readMigrationChecksums();
        $version = count($installed);
        if ($kind === 'game') {
            $files = ['migrations/001_game.sql', 'migrations/002_delete_reauth.sql', 'migrations/003_campaign_parts.sql',
                'migrations/004_city_choices.sql', 'migrations/005_city_observation_freshness.sql'];
            if ($wilderness) $files[] = $wilderness->issued
                ? 'migrations/wilderness/006_issued.sql' : 'migrations/wilderness/006_wilderness_choices.sql';
            PrivatePaths::check($version >= 2 && $version <= count($files));
        } else {
            $files = ['recovery/001_ledger.sql'];
            PrivatePaths::check($kind === 'ledger' && $version === 1);
        }
        $empty = new PDO('sqlite::memory:');
        $versions = [];
        foreach (array_slice($files, 0, $version) as $i => $file) {
            $sql = file_get_contents(dirname(__DIR__, 2) . '/' . $file);
            if ($kind === 'game' && $version === 6 && $i === 2) $sql = $wilderness->partsMigration($sql);
            $empty->exec($sql);
            $versions[] = ['version' => $i + 1, 'checksum' => hash('sha256', $sql)];
        }
        if ($kind === 'game') {
            $webVersion = $db->webSchemaVersion();
            foreach (Database::WEB_MIGRATIONS as $webStep => $file) {
                if ($webStep <= $webVersion) $empty->exec(file_get_contents(dirname(__DIR__,2).'/migrations/'.$file));
            }
        }
        $schema = "SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT GLOB 'sqlite_*' ORDER BY type,name";
        PrivatePaths::check($pdo->query($schema)->fetchAll(PDO::FETCH_ASSOC) === $empty->query($schema)->fetchAll(PDO::FETCH_ASSOC)
            && $installed === $versions);
        return $version;
    }

    public static function checkStructure(Database $db, string $kind, ?WildernessRecovery $wilderness = null): int
    {
        $version = self::checkSchema($db, $kind, $wilderness);
        $pdo = $db->connection();
        PrivatePaths::check($pdo->query('PRAGMA integrity_check')->fetchAll(PDO::FETCH_COLUMN) === ['ok']
            && $pdo->query('PRAGMA foreign_key_check')->fetch() === false);
        return $version;
    }

    public static function validate(Database $db, string $kind, Settings $settings, ?WildernessRecovery $wilderness = null): void
    {
        $version = self::checkStructure($db, $kind, $wilderness);
        $pdo = $db->connection();
        if ($kind === 'ledger') {
            $policy = $settings->policy;
            PrivatePaths::check($pdo->query('SELECT * FROM retention_policy')->fetchAll() === [[
                'singleton'=>1, 'backup_seconds'=>$policy->backupSeconds,'restoration_seconds'=>$policy->restorationSeconds,
                'evidence_reference'=>$policy->evidenceReference
            ]]);
            $min = $pdo->prepare('SELECT 1 FROM deletion_markers WHERE retain_until < intent_at + ? LIMIT 1');
            $min->execute([$policy->backupSeconds + $policy->restorationSeconds]);
            PrivatePaths::check($min->fetch() === false);
            return;
        }
        PrivatePaths::check($pdo->query('SELECT 1 FROM accounts a LEFT JOIN preferences p ON p.account_id=a.id
            LEFT JOIN identities i ON i.account_id=a.id WHERE p.account_id IS NULL OR i.account_id IS NULL LIMIT 1')->fetch() === false);
        PrivatePaths::check($pdo->query('SELECT 1 FROM write_receipts r LEFT JOIN saves s USING(account_id)
            WHERE s.account_id IS NULL OR r.committed_revision>s.revision LIMIT 1')->fetch() === false);
        $validator = null;
        if ($version >= 3) require_once dirname(__DIR__) . '/CampaignSaveParts.php';
        if ($version >= 4) {
            require_once dirname(__DIR__) . '/CityRuns.php';
            require_once dirname(__DIR__) . '/CampaignChoicePolicy.php';
            $validator = new SaveValidator([]);
            self::checkCityRecords($pdo, $validator);
        }
        if ($version === 6) $wilderness->checkRecords($pdo);
        foreach ($pdo->query('SELECT * FROM saves') as $slot) {
            $summary = json_decode($slot['summary_json'], true, 8, JSON_THROW_ON_ERROR);
            if ($version === 6 && $slot['schema_version'] === 3 && $slot['content_version'] === '3.0.0') {
                // Never assemble a large Wilderness slot in memory. The dedicated
                // reader verifies the full byte stream and then checks its decision history.
                $db->immediate(fn (PDO $tx) => $wilderness->checkSlot($tx, $slot, $summary));
                continue;
            }
            $partBytes = $slot['part_bytes'] ?? null;
            $raw = $partBytes === null ? $slot['payload_json']
                : (new CampaignSaveParts($partBytes, $slot['payload_hash']))->verifiedBytes($pdo, $slot['account_id'], $slot['revision']);
            PrivatePaths::check(hash_equals($slot['payload_hash'], hash('sha256', $raw))
                && is_string($summary['episodeId'] ?? null) && is_string($summary['roomId'] ?? null)
                && array_key_exists('outcome', $summary) && in_array($summary['outcome'], [null, 'E01','E02'], true));
            // Only known readers interpret fields inside the snapshot. Preserve unfamiliar versions byte-for-byte.
            if ($slot['schema_version'] === 1 && in_array($slot['content_version'], ['0.9.1','1.0.0'], true)) {
                $validator ??= new SaveValidator([]);
                PrivatePaths::check($validator->validateStructure($raw)->ok);
                $body = json_decode($raw, true, SaveValidator::MAX_JSON_DEPTH, JSON_THROW_ON_ERROR);
                PrivatePaths::check(($body['saveSchemaVersion'] ?? null) === 1 && ($body['contentVersion'] ?? null) === $slot['content_version']
                    && ($body['adventureId'] ?? null) === $slot['adventure_id'] && ($body['episodeId'] ?? null) === $summary['episodeId']
                    && ($body['world']['roomId'] ?? null) === $summary['roomId']
                    && ($body['world']['continueOutcome'] ?? null) === $summary['outcome']);
            } elseif ($slot['schema_version'] === 2 && $slot['content_version'] === '2.0.0') {
                $validator ??= new SaveValidator([]);
                $body = $validator->campaignStructure($raw)->candidate();
                PrivatePaths::check($body !== null && $body->adventureId === $slot['adventure_id'] && $body->episodeId === $summary['episodeId']);
                $world = $body->episodeId === 'spec002' ? $body->episodes->spec002->activeRun : $body->episodes->spec001;
                PrivatePaths::check($world->roomId === $summary['roomId'] && ($world->continueOutcome ?? null) === $summary['outcome']);
                if ($version >= 4) self::checkCapturedChoices($pdo, $slot, $body);
            }
        }
    }

    private static function checkCapturedChoices(PDO $pdo, array $slot, stdClass $snapshot): void
    {
        $known = CityRuns::load($pdo, $slot['account_id'], $snapshot->adventureId);
        if ($known === null) {
            // A parts-era slot can predate installation of the authoritative city tables.
            PrivatePaths::check($slot['city_epoch'] === 0);
            return;
        }
        PrivatePaths::check(CityRuns::coversSnapshot($snapshot, $known, $slot['city_epoch']));
    }

    private static function checkCityRecords(PDO $pdo, SaveValidator $validator): void
    {
        // Each owner/adventure has one ordered, unbroken generation chain.
        $previous = null;
        $generation = 0;
        $dispatched = false;
        foreach ($pdo->query('SELECT * FROM city_runs ORDER BY account_id,adventure_id,generation') as $row) {
            $key = [$row['account_id'], strtolower($row['adventure_id'])];
            if ($key !== $previous) $generation = 0;
            else PrivatePaths::check($dispatched);
            PrivatePaths::check($row['generation'] === ++$generation);
            $choices = (object)['IC-B1'=>json_decode($row['dispatch'] ?? 'null', flags: JSON_THROW_ON_ERROR),
                'IC-B2'=>json_decode($row['verdict'] ?? 'null', flags: JSON_THROW_ON_ERROR)];
            PrivatePaths::check($validator->validStoredChoices($choices));
            $previous = $key;
            $dispatched = $row['dispatch'] !== null;
        }
        $find = $pdo->prepare('SELECT r.dispatch,r.verdict,n.run_id AS successor FROM city_runs r LEFT JOIN city_runs n
            ON n.account_id=r.account_id AND n.adventure_id=r.adventure_id AND n.generation=r.generation+1
            WHERE r.account_id=? AND r.adventure_id=? AND r.run_id=?');
        foreach ($pdo->query('SELECT * FROM city_operations') as $row) {
            $receipt = json_decode($row['receipt'], true, flags: JSON_THROW_ON_ERROR);
            PrivatePaths::check((bool)preg_match('/^[a-f0-9]{64}$/D', $row['fingerprint']) && is_array($receipt) && is_string($receipt['operationId'] ?? null)
                && strcasecmp($row['operation_id'], $receipt['operationId']) === 0
                && is_string($receipt['adventureId'] ?? null) && is_string($receipt['runId'] ?? null)
                && in_array($receipt['action'] ?? null, ['IC-B1','IC-B2','replay'], true) && array_key_exists('nextRunId', $receipt));
            $find->execute([$row['account_id'], $receipt['adventureId'], $receipt['runId']]);
            $run = $find->fetch();
            PrivatePaths::check($run !== false);
            if ($receipt['action'] === 'replay') {
                PrivatePaths::check(is_string($receipt['nextRunId']) && $run['successor'] !== null
                    && strcasecmp($receipt['nextRunId'], $run['successor']) === 0);
            } else {
                $signature = json_decode($run[$receipt['action'] === 'IC-B1' ? 'dispatch' : 'verdict'] ?? 'null', flags: JSON_THROW_ON_ERROR);
                PrivatePaths::check($receipt['nextRunId'] === null && $signature !== null
                    && strcasecmp($signature->operationId, $row['operation_id']) === 0);
            }
        }
    }

    /** Compare complete rows for all durable acknowledged state under the account barrier. */
    public static function matchesCurrent(Database $current, Database $candidate, array $markers, int $now,
        ?WildernessRecovery $wilderness = null): void
    {
        $deleted = array_fill_keys(array_column($markers, 'accountId'), true);
        $version = self::checkSchema($candidate, 'game', $wilderness);
        PrivatePaths::check(self::checkSchema($current, 'game', $wilderness) === $version);
        $webVersion = $current->webSchemaVersion();
        PrivatePaths::check($webVersion === $candidate->webSchemaVersion()
            && $current->connection()->query('PRAGMA user_version')->fetchColumn() === $candidate->connection()->query('PRAGMA user_version')->fetchColumn());
        $tables = ['accounts'=>'id', 'identities'=>'account_id,provider,subject', 'preferences'=>'account_id',
            'saves'=>'account_id', 'write_receipts'=>'account_id,request_id'];
        if ($version >= 3) $tables['campaign_save_parts'] = 'account_id,revision,part_index';
        if ($version >= 4) $tables += ['city_runs'=>'account_id,adventure_id,generation',
            'city_observations'=>'account_id,adventure_id,observation_id,run_id', 'city_operations'=>'account_id,operation_id'];
        if ($version === 6) $tables += ['wilderness_segments'=>'account_id,adventure_id,ordinal',
            'wilderness_observations'=>'account_id,adventure_id,segment_id,position',
            'wilderness_operations'=>'account_id,operation_id'];
        // Level 1 commerce tables live in their own ledger (web_commerce_migrations).
        if ($webVersion >= 1) $tables['web_orders'] = 'account_id,id';
        if ($webVersion >= 3) $tables += ['web_disputes'=>'account_id,t.id', 'web_payment_events'=>'account_id,event_id'];
        foreach ($tables as $table=>$order) {
            $where = match ($table) {
                'write_receipts'=>' WHERE expires_at > ' . $now,
                'campaign_save_parts'=>' WHERE EXISTS (SELECT 1 FROM saves s WHERE s.account_id=t.account_id
                    AND s.revision=t.revision AND s.part_bytes IS NOT NULL AND s.payload_hash=t.sha256)',
                default=>''
            };
            $sql = 'SELECT t.* FROM ' . $table . ' t' . $where . ' ORDER BY ' . $order;
            if (in_array($table, ['web_disputes', 'web_payment_events'], true)) {
                $sql = "SELECT o.account_id,t.* FROM $table t JOIN web_orders o ON o.id=t.order_id ORDER BY $order";
            }
            $old = $candidate->connection()->query($sql);
            foreach ($current->connection()->query($sql) as $live) {
                $account = $table === 'accounts' ? $live['id'] : $live['account_id'];
                if (isset($deleted[$account])) continue;
                PrivatePaths::check($old->fetch() === $live);
            }
            PrivatePaths::check($old->fetch() === false);
        }
    }
}
