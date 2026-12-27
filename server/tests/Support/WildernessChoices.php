<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use LogicException;
use NetworkQuest\{Database, RecoveryAccountAccess, Security, WildernessChoiceService,
    WildernessConflict, WildernessRecords, WildernessReference};
use PDO;
use stdClass;
use Throwable;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/WildernessCapacity.php';
require_once __DIR__.'/../../src/WildernessChoiceService.php';

/** Disposable local composition, with no default grant and no HTTP registration.
 * An explicit seed establishes the known story, separately from player commands. */
final class WildernessChoices
{
    public readonly \T053ApiFixture $fixture;
    private WildernessCapacity $publisher;
    public WildernessChoiceService $service;

    public function __construct()
    {
        $this->fixture = $fixture = WildernessCapacity::fixture();
        try {
            $this->publisher = new WildernessCapacity($fixture);
            $files = Database::MIGRATIONS + [3=>'003_campaign_parts.sql', 4=>'004_city_choices.sql',
                5=>'005_city_observation_freshness.sql', 6=>'wilderness/006_wilderness_choices.sql'];
            foreach ($files as $i=>$file) $sql[$i] = file_get_contents(__DIR__.'/../../migrations/'.$file);
            // Reproduce the isolated migration 3. Database::migrate compares every old checksum.
            $sql[3] = preg_replace("/schema_version = 2\\s+AND content_version = '2\\.0\\.0'/",
                "((schema_version = 2 AND content_version = '2.0.0') OR (schema_version = 3 AND content_version = '3.0.0'))",
                $sql[3], 1);
            $fixture->database->migrate($sql);
            $fixture->database->connection()->exec('CREATE TABLE test_wilderness_grants(
                account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE) STRICT');
            $this->service = new WildernessChoiceService($fixture->database, $fixture->sessions,
                new Security($fixture->database, $fixture->origin, $fixture->config['rateKey']),
                new RecoveryAccountAccess($fixture->database, $fixture->ledger), self::owns(...));
        } catch (Throwable $error) {
            $fixture->close();
            throw $error;
        }
    }

    public static function owns(PDO $db, string $owner): bool
    {
        $q = $db->prepare('SELECT 1 FROM test_wilderness_grants WHERE account_id=?');
        $q->execute([$owner]);
        return $q->fetchColumn() === 1;
    }

    public function grant(string $owner, bool $granted): void
    {
        $this->fixture->database->connection()->prepare($granted
            ? 'INSERT OR IGNORE INTO test_wilderness_grants VALUES(?)'
            : 'DELETE FROM test_wilderness_grants WHERE account_id=?')->execute([$owner]);
    }

    public function owner(string $digits = '41', bool $granted = true): array
    {
        $account = $this->fixture->account($digits);
        $this->grant($account['id'], $granted);
        return ['accountId'=>$account['id'], 'fields'=>$this->fixture->fields($account)] + $account;
    }

    /** Seed a known synthetic state. On update even this test helper must match
     * the recorded lineage or abort the whole save, including the save receipt. */
    public function seed(array $auth, stdClass $image, int $priorRevision = 0): array
    {
        $fields = $auth['fields'];
        $owner = $this->fixture->sessions->require($fields['Cookie'], true, $fields['X-CSRF-Token'])->accountId;
        $raw = json_encode($image, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if (strlen($raw) > WildernessReference::NATIVE_BYTES) throw new LogicException('Use a native choice fixture.');
        if (strlen($raw) > 262144) {
            $precondition = $priorRevision ? ['If-Match'=>'"save-'.$priorRevision.'"'] : ['If-None-Match'=>'*'];
            $metadata = ['X-Save-Bytes'=>(string)strlen($raw), 'X-Save-Sha256'=>hash('sha256', $raw)];
            foreach (str_split($raw, 192000) as $index=>$slice) {
                $request = $fields + $precondition + $metadata + ['X-Save-Part'=>(string)$index];
                $part = $this->publisher->request('PUT', '/save/part', $request,
                    json_encode(['data'=>base64_encode($slice)], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
                if ($part['status'] !== 204) return $part;
            }
        }
        $key = '68000000-0000-4000-8000-'.bin2hex(random_bytes(6));
        $attach = static function (PDO $db) use ($owner, $priorRevision, $raw) {
            // T060 just admitted these exact bytes with the native reader in seed().
            $accepted = json_decode($raw, flags: JSON_THROW_ON_ERROR);
            if ($priorRevision === 0) {
                foreach (WildernessRecords::segments($accepted) as $i => [$run, $segment]) {
                    WildernessRecords::append($db, $owner, $accepted->adventureId, $i + 1, $run, $segment);
                }
            }
            WildernessRecords::attach($db, $owner, $accepted, $priorRevision + 1, hash('sha256', $raw));
        };
        try {
            return $this->publisher->seed($fields, $priorRevision, $key, $raw, $attach);
        } catch (WildernessConflict) {
            return ['status'=>409, 'body'=>'{"code":"wilderness-conflict"}'];
        }
    }

    public static function command(stdClass $image, string $action = WildernessRecords::ACCORD, int $revision = 1): string
    {
        return json_encode(['confirmed'=>true, 'revision'=>$revision, 'action'=>$action, 'proof'=>$image],
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    }

    public function sign(array $auth, stdClass $image, string $action = WildernessRecords::ACCORD, int $revision = 1,
        ?string $key = null, ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        $key ??= $image->episodes->spec007->activeRun->activeSegment->choices->$action->operationId
            ?? '68000000-0000-4000-8000-000000000001';
        return $this->submit($auth, self::command($image, $action, $revision), $key, $beforeCommit, $beforeRecheck);
    }

    public static function referenceCommand(stdClass $image, string $digest, string $action = WildernessRecords::ACCORD,
        int $revision = 1): string
    {
        $ledger = $image->episodes->spec007;
        $run = $ledger->activeRun;
        $segment = $run->activeSegment;
        $proof = ['adventureId'=>$image->adventureId, 'runId'=>$run->runId, 'segmentId'=>$segment->segmentId,
            'roomId'=>$run->roomId, 'safePositionId'=>$run->safePositionId, 'safeState'=>$run->safeState,
            'choices'=>$segment->choices, 'proofs'=>$segment->proofs, 'mapRoomIds'=>$segment->journal->mapRoomIds,
            'evidence'=>$segment->journal->evidence, 'collection'=>$ledger->collection,
            'outcome'=>$action === WildernessRecords::VERDICT ? $image->outcomeHistory[array_key_last($image->outcomeHistory)] : null];
        return json_encode(['confirmed'=>true,'revision'=>$revision,'action'=>$action,'base'=>$digest,'proof'=>$proof],
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    }

    public function reference(array $auth, stdClass $image, string $digest, string $action = WildernessRecords::ACCORD,
        int $revision = 1, ?string $key = null, ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        $key ??= $image->episodes->spec007->activeRun->activeSegment->choices->$action->operationId;
        $raw = self::referenceCommand($image, $digest, $action, $revision);
        return $this->submit($auth, $raw, $key, $beforeCommit, $beforeRecheck);
    }

    public function submit(array $auth, string $raw, string $key,
        ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        $stream = fopen('php://memory', 'w+b');
        try {
            fwrite($stream, $raw);
            rewind($stream);
            $fields = $auth['fields'] + ['Idempotency-Key'=>$key, 'Content-Length'=>(string)strlen($raw)];
            $pairs = [];
            foreach ($fields as $name=>$value) $pairs[] = [$name, $value];
            return $this->service->submit($pairs, $stream, '192.0.2.68', $beforeCommit, $beforeRecheck);
        } finally {
            fclose($stream);
        }
    }

    public function close(): void
    {
        unset($this->service, $this->publisher);
        $this->fixture->close();
    }
}
