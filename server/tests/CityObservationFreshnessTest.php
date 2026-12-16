<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\CityRuns;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../src/CityRuns.php';

final class CityObservationFreshnessTest extends TestCase
{
    private const OWNER = '60000000-0000-4000-8000-000000000001';
    private const OMITTED = 'bb000036-0000-4000-8000-000000000333';

    public static function storageFormats(): array
    {
        return ['inline' => [false], 'committed parts' => [true]];
    }

    #[DataProvider('storageFormats')]
    public function testUpgradeAndLaterCompactionPreserveAuthoritativeFreshness(bool $multipart): void
    {
        $pdo = new PDO('sqlite::memory:', options: [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $pdo->exec('PRAGMA foreign_keys=ON');
        $schema = dirname(__DIR__) . '/migrations/';
        foreach (['001_game','002_delete_reauth','003_campaign_parts','004_city_choices'] as $migration) {
            $pdo->exec(file_get_contents($schema . $migration . '.sql'));
        }
        $snapshot = json_decode(file_get_contents(dirname(__DIR__, 2)
            . '/specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json'), flags: JSON_THROW_ON_ERROR);
        $run = $snapshot->episodes->spec002->activeRun;
        [$stale, $retiring, $current] = $run->journal->evidence;
        self::assertTrue($stale->stale);
        self::assertFalse($retiring->stale);
        self::assertFalse($current->stale);
        $pdo->prepare('INSERT INTO accounts(id,created_at) VALUES (?,0)')->execute([self::OWNER]);
        CityRuns::append($pdo, self::OWNER, $snapshot->adventureId, 1, $run);
        $oldIndex = $pdo->prepare('INSERT INTO city_observations(account_id,adventure_id,run_id,observation_id) VALUES (?,?,?,?)');
        foreach ([$stale->id, $retiring->id, $current->id, self::OMITTED] as $id) {
            $oldIndex->execute([self::OWNER, $snapshot->adventureId, $run->runId, $id]);
        }

        $bytes = json_encode($snapshot, JSON_THROW_ON_ERROR);
        if ($multipart) $bytes .= str_repeat(' ', 262145);
        $hash = hash('sha256', $bytes);
        $pdo->prepare('INSERT INTO saves(account_id,revision,saved_at,schema_version,content_version,adventure_id,
            payload_json,payload_hash,summary_json,part_bytes) VALUES (?,2,0,2,?,?,?,?,?,?)')
            ->execute([self::OWNER,'2.0.0',$snapshot->adventureId,$multipart ? '{}' : $bytes,$hash,'{}',$multipart ? strlen($bytes) : null]);
        if ($multipart) {
            $write = $pdo->prepare('INSERT INTO campaign_save_parts(account_id,revision,part_index,sha256,payload) VALUES (?,?,?,?,CAST(? AS BLOB))');
            foreach (array_reverse(str_split($bytes, 192000), true) as $index => $part) {
                $write->execute([self::OWNER,2,$index,$hash,$part]);
            }
            $write->execute([self::OWNER,3,0,hash('sha256','pending'),'pending']);
        }

        $pdo->exec(file_get_contents($schema . '005_city_observation_freshness.sql'));
        $ineligible = static fn (string $id) => CityRuns::citesIneligibleObservation($pdo, self::OWNER, $snapshot->adventureId, $run->runId, [$id]);
        self::assertTrue($ineligible($stale->id));
        self::assertTrue($ineligible(strtoupper(self::OMITTED)));
        self::assertFalse($ineligible($retiring->id));
        self::assertFalse($ineligible($current->id));

        // Freshness on a previously observed identity can only move toward retirement.
        $snapshot->episodes->spec002->archivedRuns = [];
        $run->journal->evidence = [clone $retiring, $current];
        $run->journal->evidence[0]->stale = true;
        $run->journal->evidence[0]->staleReason = 'configuration-revised';
        $pdo->beginTransaction();
        CityRuns::rememberObservations($pdo, self::OWNER, $snapshot);
        self::assertTrue($ineligible($retiring->id));
        $pdo->rollBack();
        self::assertFalse($ineligible($retiring->id));
        CityRuns::rememberObservations($pdo, self::OWNER, $snapshot);
        $run->journal->evidence = [$current];
        CityRuns::rememberObservations($pdo, self::OWNER, $snapshot);
        self::assertTrue($ineligible($retiring->id));
        $run->journal->evidence = [$retiring, $current];
        CityRuns::rememberObservations($pdo, self::OWNER, $snapshot);
        self::assertTrue($ineligible($retiring->id));
        self::assertFalse($ineligible($current->id));
        self::assertTrue(CityRuns::citesIneligibleObservation($pdo, self::OWNER, $snapshot->adventureId, $run->runId, [$current->id, $retiring->id]));
        self::assertSame($hash, $pdo->query('SELECT payload_hash FROM saves')->fetchColumn());
        self::assertSame(2, $pdo->query('SELECT revision FROM saves')->fetchColumn());
    }
}
