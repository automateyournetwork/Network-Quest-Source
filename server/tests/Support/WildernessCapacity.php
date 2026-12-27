<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use LogicException;
use NetworkQuest\{CampaignSaveParts, CityRuns, Database, DeletionLedger, DeletionRetentionPolicy,
    RecoveryAccountAccess, RequestRejected, Router, SaveRepository, SaveValidator, SaveWriteResult,
    Security, SessionContext, Sessions, WildernessImageReader, WildernessLocalSchema};
use NetworkQuest\Routes\Save;
use PDO;
use Throwable;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../ApiContractTest.php';
require_once __DIR__.'/../../src/CityRuns.php';
require_once __DIR__.'/../../src/CampaignChoicePolicy.php';
require_once __DIR__.'/../../src/CampaignSaveParts.php';
require_once __DIR__.'/../../src/WildernessImageReader.php';
require_once __DIR__.'/../../src/WildernessLocalSchema.php';

/**
 * T060 CLI experiment only. The owner creates and closes a synthetic T053 fixture.
 * Each measurement process opens new handles after fork. No external DB/path input.
 * Only seed() models a hypothetical v3 commit. request() uses the issued save handler.
 */
final readonly class WildernessCapacity
{
    private const PEER = '192.0.2.65';
    // The local v3 publisher also accepts the three historical migration sources.
    // The issued save handler below retains its narrower list.
    private const REPLACEABLE = [1=>['0.9.1', '1.0.0'], 2=>['2.0.0'], 3=>['3.0.0']];
    private Database $database;
    private RecoveryAccountAccess $access;
    private Sessions $sessions;
    private Security $security;
    private Save $route;

    private static function extendedCheck(string $sql): string
    {
        // Only the fresh disposable DB receives this CHECK. Its migration checksum
        // deliberately differs from the issued package. Never disable constraints.
        return WildernessLocalSchema::extend($sql);
    }

    public static function fixture(bool $extended = true): \T053ApiFixture
    {
        $fixture = new \T053ApiFixture();
        try {
            $files = Database::MIGRATIONS + [3=>'003_campaign_parts.sql', 4=>'004_city_choices.sql',
                5=>'005_city_observation_freshness.sql'];
            foreach ($files as $i=>$file) $sql[$i] = file_get_contents(__DIR__.'/../../migrations/'.$file);
            if ($extended) $sql[3] = self::extendedCheck($sql[3]);
            $fixture->database->migrate($sql);
            return $fixture;
        } catch (Throwable $error) {
            $fixture->close();
            throw $error;
        }
    }

    public function __construct(\T053ApiFixture $fixture)
    {
        $directory = $fixture->environment->directory();
        $this->database = Database::open($directory.'/synthetic.sqlite', $fixture->roots);
        $expected = self::extendedCheck(file_get_contents(__DIR__.'/../../migrations/003_campaign_parts.sql'));
        if (($this->database->readMigrationChecksums()[2]['checksum'] ?? null) !== hash('sha256', $expected)) {
            throw new LogicException('Seeding requires the isolated three-realm fixture.');
        }
        $ledger = DeletionLedger::open($fixture->recovery->directory().'/synthetic.sqlite', $fixture->roots,
            [$directory], new DeletionRetentionPolicy(2592000, 604800, 'synthetic-T053-only'));
        $this->access = new RecoveryAccountAccess($this->database, $ledger);
        $this->sessions = new Sessions($this->database);
        $this->security = new Security($this->database, $fixture->origin, $fixture->config['rateKey']);
        $policy = json_decode(file_get_contents(__DIR__.'/../../content/save-policy.generated.json'), false, 64, JSON_THROW_ON_ERROR);
        $repository = new SaveRepository($this->database, $this->sessions, $this->security, new SaveValidator($policy->policies),
            [['saveSchemaVersion'=>1, 'contentVersion'=>'0.9.1'], ['saveSchemaVersion'=>1, 'contentVersion'=>'1.0.0'],
             ['saveSchemaVersion'=>2, 'contentVersion'=>'2.0.0']], $this->access, campaignWrites:true);
        $this->route = new Save($this->database, $this->sessions, $this->security, $repository, $this->access);
    }

    private static function pairs(array $fields): array
    {
        $pairs = [];
        foreach ($fields as $name=>$value) $pairs[] = [$name, $value];
        return $pairs;
    }

    public function request(string $method, string $path, array $fields, string $body = ''): array
    {
        $stream = fopen('php://memory', 'r+');
        try {
            fwrite($stream, $body);
            rewind($stream);
            $headers = self::pairs($fields + ['Content-Length'=>(string)strlen($body)]);
            $reply = $this->route->handle($method, $path, '', $headers, $stream, self::PEER);
            $reply['headers'] = array_change_key_case($reply['headers'], CASE_LOWER);
            return $reply;
        } finally {
            fclose($stream);
        }
    }

    /** Only T060's fixed manual, same-adventure, synthetic v3 samples. No HTTP writer. */
    public function seed(array $auth, int $expectedRevision, string $key, string $bytes,
        ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        $validationMs = 0.0;
        try {
            $result = $this->measure($auth, $expectedRevision, $key, $bytes, $beforeCommit, $beforeRecheck, $validationMs);
            $payload = $result->acknowledgement ?? ['code'=>$result->code, 'message'=>$result->message];
            if ($result->status === 412) $payload['currentSummary'] = $result->currentSummary;
            return ['status'=>$result->status, 'headers'=>$result->etag ? ['etag'=>$result->etag] : [],
                'body'=>json_encode($payload, JSON_THROW_ON_ERROR), 'validationMs'=>$validationMs];
        } catch (RequestRejected $error) {
            $reply = Security::problem($error);
            $reply['headers'] = array_change_key_case($reply['headers'], CASE_LOWER);
            return $reply + ['validationMs'=>$validationMs];
        }
    }

    private function measure(array $auth, int $expected, string $key, string $bytes,
        ?callable $beforeCommit, ?callable $beforeRecheck, float &$validationMs): SaveWriteResult
    {
        $prior = $this->access->run(function () use ($auth) {
            $session = $this->security->mutation(Security::headers(self::pairs($auth)), $this->sessions);
            $this->security->limit('save', $session, self::PEER);
            return $session;
        });
        $transaction = fn (callable $work) => $this->access->run(fn () =>
            $this->database->immediate(fn (PDO $db) => $this->sessions->within($db, $prior,
                fn (SessionContext $session) => $work($db, $session->accountId))));
        $parts = strlen($bytes) > SaveValidator::MAX_BYTES ? new CampaignSaveParts(strlen($bytes), hash('sha256', $bytes)) : null;
        $raw = $parts ? json_encode(['parts'=>$parts], JSON_THROW_ON_ERROR) : $bytes;
        $fingerprint = SaveRepository::fingerprint('PUT', Router::API_BASE.'/save', 'manual', null,
            $expected ? 'if-match' : 'if-none-match', $expected ? '"save-'.$expected.'"' : '*', $raw);
        $replay = $transaction(fn (PDO $db, string $id) => self::receipt($db, $id, $key, $fingerprint, time()));
        if ($replay) return $replay;

        $image = $parts ? $transaction(fn (PDO $db, string $id) => self::assemble($db, $id, $parts, $expected)) : $bytes;
        $candidate = null;
        if ($image !== null) {
            $start = hrtime(true);
            $validation = WildernessImageReader::readNative($image)->validation;
            $validationMs = (hrtime(true) - $start) / 1e6;
            if ($validation->ok) $candidate = $validation->candidate();
        }
        if ($beforeRecheck) $beforeRecheck();

        return $transaction(function (PDO $db, string $id) use ($key, $fingerprint, $expected, $image, $candidate, $parts, $beforeCommit) {
            $now = time();
            $replay = self::receipt($db, $id, $key, $fingerprint, $now);
            if ($replay) return $replay;
            $old = self::summary($db, $id);
            if (($old['revision'] ?? 0) !== $expected) return SaveWriteResult::problem('save-conflict', $old);
            if ($old && !in_array($old['contentVersion'], self::REPLACEABLE[$old['saveSchemaVersion']] ?? [], true)) {
                return SaveWriteResult::problem('stored-version-unsupported');
            }
            if ($image === null) return SaveWriteResult::problem('parts-required');
            if (!$candidate || $candidate->episodeId !== 'spec007') return SaveWriteResult::problem('invalid-save');
            if ($old && $old['adventureId'] !== $candidate->adventureId) return SaveWriteResult::problem('replacement-confirmation-required');
            if ($parts && self::assemble($db, $id, $parts, $expected) !== $image) return SaveWriteResult::problem('parts-required');

            $adventure = $candidate->adventureId;
            $known = CityRuns::load($db, $id, $adventure);
            $claimed = CityRuns::claimed($candidate);
            if ($known && !CityRuns::same($claimed, $known)) return SaveWriteResult::problem('city-conflict');
            if (!$known) {
                foreach ([...$claimed->archivedRuns, $claimed->activeRun] as $i=>$run) {
                    CityRuns::append($db, $id, $adventure, $i+1, $run);
                }
            }
            CityRuns::rememberObservations($db, $id, $candidate);
            $revision = $expected + 1;
            $savedAt = gmdate('Y-m-d\TH:i:s\Z', $now);
            $summary = ['revision'=>$revision, 'etag'=>'"save-'.$revision.'"', 'savedAt'=>$savedAt,
                'adventureId'=>$adventure, 'episodeId'=>'spec007', 'roomId'=>$candidate->episodes->spec007->activeRun->roomId,
                'outcome'=>null, 'saveSchemaVersion'=>3, 'contentVersion'=>'3.0.0'];
            // The actual publisher is deliberately v2-only. Seed the test row and its receipt
            // in the same immediate transaction, retaining precisely this owner's current parts.
            $write = $db->prepare("INSERT INTO saves(account_id,revision,saved_at,schema_version,content_version,adventure_id,
                payload_json,payload_hash,summary_json,part_bytes,city_epoch) VALUES(?,?,?,3,'3.0.0',?,?,?,?,?,?)
                ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,saved_at=excluded.saved_at,
                schema_version=excluded.schema_version,content_version=excluded.content_version,adventure_id=excluded.adventure_id,
                payload_json=excluded.payload_json,payload_hash=excluded.payload_hash,summary_json=excluded.summary_json,
                part_bytes=excluded.part_bytes,city_epoch=excluded.city_epoch WHERE saves.revision=?");
            $write->execute([$id, $revision, $now, $adventure, $parts ? '{}' : $image, hash('sha256', $image),
                json_encode($summary, JSON_THROW_ON_ERROR), $parts?->bytes, CityRuns::epoch($db, $id, $adventure), $expected]);
            if ($write->rowCount() !== 1) throw new LogicException('Synthetic compare-and-swap failed.');
            $db->prepare('DELETE FROM campaign_save_parts WHERE account_id=? AND revision<>?')->execute([$id, $parts ? $revision : 0]);
            $db->prepare('DELETE FROM write_receipts WHERE account_id=? AND request_id=? AND expires_at<=?')->execute([$id, $key, $now]);
            $db->prepare('INSERT INTO write_receipts(account_id,request_id,fingerprint,committed_revision,committed_at,expires_at)
                VALUES(?,?,?,?,?,?)')->execute([$id, $key, $fingerprint, $revision, $now, $now + 604800]);
            if ($beforeCommit) $beforeCommit($db);
            return SaveWriteResult::acknowledged($old ? 200 : 201,
                ['requestId'=>$key, 'committedRevision'=>$revision, 'committedAt'=>$savedAt], false, $summary);
        });
    }

    private static function assemble(PDO $db, string $id, CampaignSaveParts $parts, int $expected): ?string
    {
        try {
            return $parts->candidate($db, $id, $expected);
        } catch (RequestRejected $error) {
            if ($error->reason !== 'invalid-request') throw $error;
            return null;
        }
    }

    private static function summary(PDO $db, string $id): ?array
    {
        $query = $db->prepare('SELECT revision,adventure_id,schema_version,content_version,summary_json FROM saves WHERE account_id=?');
        $query->execute([$id]);
        $row = $query->fetch();
        if ($row === false) return null;
        return array_replace(json_decode($row['summary_json'], true, 8, JSON_THROW_ON_ERROR),
            ['revision'=>$row['revision'], 'adventureId'=>$row['adventure_id'],
             'saveSchemaVersion'=>$row['schema_version'], 'contentVersion'=>$row['content_version']]);
    }

    private static function receipt(PDO $db, string $id, string $key, string $fingerprint, int $now): ?SaveWriteResult
    {
        $query = $db->prepare('SELECT fingerprint,acknowledgement_json FROM write_receipts WHERE account_id=? AND request_id=? AND expires_at>?');
        $query->execute([$id, $key, $now]);
        $row = $query->fetch();
        if (!$row) return null;
        if (!hash_equals($row['fingerprint'], $fingerprint)) return SaveWriteResult::problem('idempotency-conflict');
        return SaveWriteResult::acknowledged(200, json_decode($row['acknowledgement_json'], true, 8, JSON_THROW_ON_ERROR),
            true, self::summary($db, $id));
    }
}
