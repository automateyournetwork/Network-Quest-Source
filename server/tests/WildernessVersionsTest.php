<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{SaveValidator, WildernessImageReader, WildernessRecords, WildernessReplay};
use NetworkQuest\Tests\Support\{WildernessCapacity, WildernessChoices, WildernessReplays, WildernessVerdictCases as Cases};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

/** Old game, old service and new local candidate are deliberately distinct. */
final class WildernessVersionsTest extends TestCase
{
    private const JSON = JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;
    private const CITY = __DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/';
    private const DIRECT = __DIR__.'/../../desktop/tests/fixtures/direct-c03-free.json';
    private WildernessChoices $game;
    private WildernessCapacity $issued;
    private WildernessReplays $replays;
    private PDO $db;
    private array $owner;
    private int $operation = 100;

    protected function setUp(): void
    {
        $this->game = new WildernessChoices();
        $this->issued = new WildernessCapacity($this->game->fixture);
        $this->replays = new WildernessReplays($this->game);
        $this->owner = $this->game->owner('88');
        $this->db = $this->game->fixture->database->connection();
        $this->db->exec('UPDATE preferences SET autosave_enabled=1');
    }

    protected function tearDown(): void
    {
        unset($this->db, $this->replays, $this->issued);
        $this->game->close();
    }

    private static function id(int $i): string
    {
        return sprintf('88000000-0000-4000-8000-%012d', $i);
    }

    private static function body(array $reply, int $status = 200, ?string $code = null): stdClass
    {
        self::assertSame($status, $reply['status'], $status === $reply['status'] ? '' : $reply['body']);
        $body = json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
        if ($code !== null) self::assertSame($code, $body->code);
        return $body;
    }

    private function write(T053ApiFixture|WildernessCapacity $service, array $fields, string $raw, int $revision,
        string $mode = 'manual', bool $replace = false, ?string $key = null): array
    {
        $headers = ['X-Save-Mode'=>$mode, 'Idempotency-Key'=>$key ?? self::id(++$this->operation)];
        if ($revision === 0) $headers['If-None-Match'] = '*';
        else $headers['If-Match'] = '"save-'.$revision.'"';
        if ($replace) $headers['X-Confirm-Adventure-Replacement'] = 'true';
        return $service->request('PUT', '/save', $fields + $headers, $raw);
    }

    private function oldWrites(T053ApiFixture|WildernessCapacity $service, array $fields, int $revision): void
    {
        $direct = file_get_contents(self::DIRECT);
        $other = file_get_contents(self::CITY.'save-v2-minimum.json');
        self::assertNotSame(json_decode($direct)->adventureId, json_decode($other)->adventureId);
        foreach ([$direct, $other] as $image) self::assertNotNull(SaveValidator::readHistorical($image)->forMigration());
        foreach (['manual', 'automatic'] as $mode) {
            self::body($this->write($service, $fields, $direct, $revision, $mode), 422, 'stored-version-unsupported');
        }
        self::body($this->write($service, $fields, $other, $revision, replace:true), 422, 'stored-version-unsupported');
    }

    /** Compare full rows. Candidate parts for the next revision are never restore points. */
    private function published(): array
    {
        $state = [];
        foreach (['saves', 'write_receipts', 'city_runs', 'city_operations', 'city_observations',
                  'wilderness_segments', 'wilderness_operations', 'wilderness_observations', 'preferences'] as $table) {
            $state[$table] = $this->db->query("SELECT * FROM $table ORDER BY 1,2,3")->fetchAll(PDO::FETCH_ASSOC);
        }
        $state['parts'] = $this->db->query('SELECT p.* FROM campaign_save_parts p
            JOIN saves s USING(account_id,revision) ORDER BY p.part_index')->fetchAll(PDO::FETCH_ASSOC);
        self::assertCount(1, $state['saves']);
        return $state;
    }

    private function retire(string $action): stdClass
    {
        $hearing = Cases::hearing('DUAL', 4, 'postern');
        self::assertSame(json_decode(file_get_contents(self::DIRECT))->adventureId, $hearing->adventureId);
        self::body($this->game->seed($this->owner, Cases::observatory($hearing)), 201);
        self::body($this->game->sign($this->owner, Cases::observatory($hearing, true)));
        self::body($this->game->sign($this->owner, $hearing, WildernessRecords::VERDICT));
        $nextRun = $action === 'replay' ? self::id(3) : null;
        self::body($this->replays->submit($this->owner, $hearing, $action, self::id(1), self::id(2), $nextRun));
        return $hearing;
    }

    public static function modes(): array
    {
        return ['new W09 segment'=>['return', 'spec007:W09'], 'new expedition'=>['replay', 'spec007:W01']];
    }

    #[DataProvider('modes')]
    public function testOldClientCannotRollBackDecisionsNewerThanTheSlot(string $action, string $room): void
    {
        $hearing = $this->retire($action);
        $auth = $this->owner['fields'];
        $before = $this->published();
        self::assertCount(3, $before['wilderness_operations']);
        self::assertCount(2, $before['wilderness_segments']);
        $stored = $before['saves'][0]['payload_json'];
        self::assertNull(SaveValidator::readHistorical($stored)->forMigration());
        self::assertTrue(WildernessImageReader::readNative($stored)->validation->ok);
        $this->oldWrites($this->issued, $auth, 1);
        self::body($this->write($this->issued, $auth, T053ApiFixture::payload(), 1, replace:true), 422, 'stored-version-unsupported');
        self::body($this->write($this->issued, $auth, $stored, 1), 422, 'invalid-save');
        self::body($this->game->seed($this->owner, $hearing, 1), 409, 'wilderness-conflict');
        $overlay = self::body($this->replays->restore($this->owner));
        self::assertSame([WildernessRecords::ACCORD, WildernessRecords::VERDICT, $action], array_column($overlay->changes, 'action'));
        $segment = $hearing->episodes->spec007->activeRun->activeSegment;
        foreach ([WildernessRecords::ACCORD, WildernessRecords::VERDICT] as $i=>$point) {
            self::assertEquals($segment->choices->$point, $overlay->changes[$i]->signature);
        }
        self::assertSame($room, $overlay->active->roomId);
        self::assertSame(self::id(2), $overlay->active->segmentId);
        self::assertSame($before, $this->published());

        // Save the successor explicitly. A pre-return save still cannot revive its predecessor.
        $next = WildernessReplay::apply($hearing, $action, self::id(1), self::id(2), $action === 'replay' ? self::id(3) : null);
        self::body($this->game->seed($this->owner, $next, 1));
        $after = $this->published();
        self::assertSame(2, $after['saves'][0]['revision']);
        $this->oldWrites($this->issued, $auth, 2);
        self::body($this->game->seed($this->owner, $hearing, 2), 409, 'wilderness-conflict');
        self::assertSame($after, $this->published());
    }

    public static function unsupported(): iterable
    {
        yield 'later physical' => [1, '1.1.0'];
        yield 'later city' => [2, '2.1.0'];
        yield 'city with Wilderness catalog' => [2, '3.0.0'];
        yield 'Wilderness with city catalog' => [3, '2.0.0'];
        yield 'later Wilderness' => [3, '3.0.1'];
        yield 'later schema with current catalog' => [4, '3.0.0'];
        yield 'future pair' => [4, '4.0.0'];
    }

    #[DataProvider('unsupported')]
    public function testUnknownSlotSurvivesAllClientsAndReceiptRetry(int $schema, string $content): void
    {
        $hearing = $this->retire('return');
        $next = WildernessReplay::apply($hearing, 'return', self::id(1), self::id(2));
        $slot = $this->published()['saves'][0];
        $key = $this->db->query('SELECT request_id FROM write_receipts')->fetchColumn();
        $fields = $this->owner['fields'];
        $unknown = ' { "saveSchemaVersion":'.$schema.', "contentVersion":"'.$content.'", "opaque":[1e2,"\\u0061","🧭"] }'."\r\n";
        // Simulate data supplied by another release. Keep the old display summary
        // deliberately stale. The account columns own the version and revision.
        $this->db->prepare('UPDATE saves SET schema_version=?,content_version=?,payload_json=?,payload_hash=?,revision=2 WHERE account_id=?')
            ->execute([$schema, $content, $unknown, hash('sha256', $unknown), $this->owner['id']]);
        $before = $this->published();
        $legacy = SaveValidator::readHistorical($unknown);
        $native = WildernessImageReader::readNative($unknown);
        foreach ([$legacy, $native] as $read) {
            self::assertSame($unknown, $read->originalBytes);
            self::assertContains($read->validation->code, ['content-version', 'schema-version']);
            self::assertNull($read->validation->candidate());
            self::assertFalse($read->canReplace);
            self::assertFalse($read->canAutosave);
        }
        self::assertNull($legacy->forMigration());
        $this->oldWrites($this->issued, $fields, 2);
        self::body($this->game->seed($this->owner, $next, 2), 422, 'stored-version-unsupported');
        self::body($this->replays->restore($this->owner), 409, 'wilderness-conflict');
        $proposal = Cases::observatory($hearing, true);
        $proposal->episodes->spec007->activeRun->activeSegment->choices->{WildernessRecords::ACCORD}->operationId = self::id(7);
        self::assertTrue(WildernessImageReader::readNative(json_encode($proposal, self::JSON))->validation->ok);
        self::body($this->game->sign($this->owner, $proposal, revision:2), 409, 'wilderness-conflict');
        $ack = self::body($this->issued->seed($fields, 0, $key, $slot['payload_json']));
        self::assertTrue($ack->replayed);
        self::assertSame(1, $ack->committedRevision);
        self::assertSame(2, $ack->currentSummary->revision);
        self::assertSame($schema, $ack->currentSummary->saveSchemaVersion);
        self::assertSame($content, $ack->currentSummary->contentVersion);
        $read = $this->issued->request('GET', '/save', $fields);
        self::assertSame(200, $read['status']);
        self::assertStringEndsWith(',"snapshot":'.$unknown.'}', $read['body']);
        self::assertSame($before, $this->published());
    }

    public function testGenerationOneApplicationRejectsWildernessEvenWithConfirmation(): void
    {
        // Unmodified five-migration application. Only this disposable copy
        // holds the generation-one marker and a row from a future writer.
        $service = WildernessCapacity::fixture(false);
        try {
            $db = $service->database->connection();
            $fields = $service->fields($service->account('89')) + ['X-Save-Launch-Generation'=>'1'];
            $service->config['episodeOneLaunchGeneration'] = 1;
            file_put_contents($service->configFile, json_encode($service->config, JSON_THROW_ON_ERROR));
            $db->exec('PRAGMA user_version=1');
            $db->exec('UPDATE preferences SET autosave_enabled=1');
            $v2 = file_get_contents(self::DIRECT);
            $key = self::id(4);
            self::body($this->write($service, $fields, $v2, 0, key:$key), 201);
            $future = json_encode(Cases::hearing('DUAL', 4, 'postern'), self::JSON);
            self::assertTrue(WildernessImageReader::readNative($future)->validation->ok);
            $db->prepare("UPDATE saves SET revision=2,schema_version=3,content_version='3.0.0',payload_json=?,payload_hash=?,
                summary_json=json_set(summary_json,'$.episodeId','spec007','$.roomId','spec007:W24')")
                ->execute([$future, hash('sha256', $future)]);
            $before = $db->query('SELECT * FROM saves')->fetchAll();
            $this->oldWrites($service, $fields, 2);
            self::body($this->write($service, $fields, $v2, 1), 422, 'stored-version-unsupported');
            $ack = self::body($this->write($service, $fields, $v2, 0, key:$key));
            self::assertTrue($ack->replayed);
            self::assertSame(1, $ack->committedRevision);
            self::assertSame(2, $ack->currentSummary->revision);
            self::assertSame(3, $ack->currentSummary->saveSchemaVersion);
            $read = $service->request('GET', '/save', $fields);
            self::assertSame(200, $read['status']);
            self::assertSame('"save-2"', $read['headers']['etag']);
            self::assertStringEndsWith(',"snapshot":'.$future.'}', $read['body']);
            self::assertSame($before, $db->query('SELECT * FROM saves')->fetchAll());
            self::assertSame(1, $db->query('SELECT COUNT(*) FROM write_receipts')->fetchColumn());
            self::assertSame(1, $db->query('PRAGMA user_version')->fetchColumn());
        } finally {
            unset($db);
            $service->close();
        }
    }

    public function testEarlierApplicationHoldsWritesAgainstUnrecognizedDatabaseMigration(): void
    {
        $this->retire('replay');
        $before = $this->published();
        $f = $this->game->fixture;
        self::body($this->write($f, $this->owner['fields'], file_get_contents(self::DIRECT), 1), 503, 'unavailable');
        self::assertSame($before, $this->published());
    }

    public function testRecheckSeesVersionChangeDuringValidationAndExistingReceiptsStillWin(): void
    {
        $this->retire('return');
        $stored = $this->published()['saves'][0]['payload_json'];
        $oldKey = $this->db->query('SELECT request_id FROM write_receipts')->fetchColumn();
        $fields = $this->owner['fields'];
        $change = function () {
            $this->db->exec("UPDATE saves SET schema_version=4,content_version='4.0.0'");
        };
        $proposal = $this->issued->seed($fields, 1, self::id(5), $stored, beforeRecheck:$change);
        self::body($proposal, 422, 'stored-version-unsupported');
        $ack = self::body($this->issued->seed($fields, 0, $oldKey, $stored));
        self::assertTrue($ack->replayed);
        self::assertSame(4, $ack->currentSummary->saveSchemaVersion);
        self::assertSame('4.0.0', $ack->currentSummary->contentVersion);
        self::assertSame(1, $ack->currentSummary->revision);
        self::assertCount(1, $this->published()['write_receipts']);
    }

    public function testOldMultipartCandidateCannotReplaceCurrentWildernessParts(): void
    {
        $image = Cases::hearing('DUAL', 4, 'postern');
        $journal = $image->episodes->spec007->activeRun->activeSegment->journal;
        for ($i = 0; $i < 120; ++$i) {
            $journal->hypotheses[] = (object)['roomId'=>'spec007:W09', 'attempt'=>2, 'configurationRevision'=>3,
                'assessment'=>null, 'text'=>str_repeat('🧭', 512), 'id'=>self::id(1000+$i)];
        }
        $raw = json_encode($image, self::JSON);
        self::body($this->game->seed($this->owner, $image), 201);
        self::body($this->replays->submit($this->owner, $image, 'return', self::id(1), self::id(2),
            base:hash('sha256', $raw)));
        $before = $this->published();
        self::assertCount(2, $before['parts']);
        self::assertSame($raw, implode('', array_column($before['parts'], 'payload')));

        // A valid two-realm image larger than a single request. Its upload
        // can stage a candidate at R+1. Only the manifest can publish it.
        $v2 = json_decode(file_get_contents(self::CITY.'save-v2-maximum.json'), flags: JSON_THROW_ON_ERROR);
        $city = $v2->episodes->spec002;
        $i = 2000;
        foreach ([$v2->notebook, $city->activeRun->journal, $city->archivedRuns[0]->journal] as $notes) {
            $template = $notes->hypotheses[0];
            $notes->hypotheses = [];
            for ($j = 0; $j < 64; ++$j) {
                $entry = clone $template;
                $entry->id = self::id(++$i);
                $entry->text = str_repeat('🗺', 512);
                $notes->hypotheses[] = $entry;
            }
        }
        $older = json_encode($v2, self::JSON);
        self::assertGreaterThan(SaveValidator::MAX_BYTES, strlen($older));
        self::assertNotNull(SaveValidator::readHistorical($older)->forMigration());
        $fields = $this->owner['fields'];
        $metadata = ['bytes'=>strlen($older), 'sha256'=>hash('sha256', $older)];
        foreach (str_split($older, 192000) as $index=>$part) {
            $headers = ['If-Match'=>'"save-1"', 'X-Save-Part'=>(string)$index,
                'X-Save-Bytes'=>(string)$metadata['bytes'], 'X-Save-Sha256'=>$metadata['sha256']];
            $reply = $this->issued->request('PUT', '/save/part', $fields + $headers, '{"data":"'.base64_encode($part).'"}');
            self::assertSame(204, $reply['status']);
        }
        $manifest = json_encode(['parts'=>$metadata], JSON_THROW_ON_ERROR);
        self::body($this->write($this->issued, $fields, $manifest, 1, replace:true), 422, 'stored-version-unsupported');
        self::assertSame($before, $this->published());
        $published = self::body($this->issued->request('GET', '/save', $fields));
        self::assertSame(hash('sha256', $raw), $published->parts->sha256);
        foreach (str_split($raw, 192000) as $index=>$expected) {
            $part = self::body($this->issued->request('GET', '/save/part',
                $fields + ['If-Match'=>'"save-1"', 'X-Save-Part'=>(string)$index]));
            self::assertSame($expected, base64_decode($part->data, true));
        }
        $overlay = self::body($this->replays->restore($this->owner));
        self::assertSame(self::id(2), $overlay->active->segmentId);
    }

    public static function earlierPairs(): iterable
    {
        yield 'prior Underworld' => ['input'];
        yield 'released Underworld' => ['expected'];
        yield 'two realms' => ['city'];
    }

    #[DataProvider('earlierPairs')]
    public function testKnownSourcesReachTheIndependentReplacementCheck(string $sample): void
    {
        $v1 = json_decode(file_get_contents(__DIR__.'/../../tests/fixtures/migrations/spec001.json'), flags: JSON_THROW_ON_ERROR);
        $raw = $sample === 'city' ? file_get_contents(self::CITY.'save-v2-minimum.json') : json_encode($v1->$sample, self::JSON);
        $source = SaveValidator::readHistorical($raw)->forMigration();
        self::assertNotNull($source);
        $fields = $this->owner['fields'];
        $initial = $sample === 'input' ? json_encode($v1->expected, self::JSON) : $raw;
        self::body($this->write($this->issued, $fields, $initial, 0), 201);
        if ($sample === 'input') {
            // Only an existing row can use the historical 0.9.1 policy.
            $this->db->prepare("UPDATE saves SET content_version='0.9.1', payload_json=?, payload_hash=?")
                ->execute([$raw, hash('sha256', $raw)]);
        }
        $before = $this->published();
        $other = Cases::hearing('DUAL', 4, 'postern');
        self::assertNotSame($source->adventureId, $other->adventureId);
        self::body($this->game->seed($this->owner, $other, 1), 409, 'replacement-confirmation-required');
        self::assertSame($before, $this->published());
    }

    public function testIssuedCityReplayRequiresReadableSlotEvenWithMatchingCitySignatures(): void
    {
        $service = WildernessCapacity::fixture(false);
        try {
            $db = $service->database->connection();
            $fields = $service->fields($service->account('90'));
            $v2 = file_get_contents(self::CITY.'save-v2-maximum.json');
            $v3 = file_get_contents(__DIR__.'/../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json');
            self::body($this->write($service, $fields, $v2, 0), 201);
            $old = json_decode($v2, flags: JSON_THROW_ON_ERROR);
            $run = $old->episodes->spec002->activeRun;
            $future = WildernessImageReader::readNative($v3)->validation->candidate();
            self::assertSame($old->adventureId, $future->adventureId);
            self::assertSame($run->runId, $future->episodes->spec002->activeRun->runId);
            self::assertEquals($run->choices, $future->episodes->spec002->activeRun->choices);
            $command = ['action'=>'replay', 'episodeId'=>'spec002', 'adventureId'=>$old->adventureId, 'runId'=>$run->runId,
                'roomId'=>$run->roomId, 'safeState'=>$run->safeState, 'dispatchId'=>$run->choices->{'IC-B1'}->operationId,
                'verdictId'=>$run->choices->{'IC-B2'}->operationId];
            $db->prepare("UPDATE saves SET schema_version=3,content_version='3.0.0',payload_json=?,payload_hash=?")
                ->execute([$v3, hash('sha256', $v3)]);
            $before = $db->query('SELECT * FROM city_runs ORDER BY generation')->fetchAll();
            $reply = $service->request('POST', '/city/choice', $fields + ['Idempotency-Key'=>self::id(6)],
                json_encode($command, JSON_THROW_ON_ERROR));
            self::body($reply, 409, 'city-conflict');
            self::assertSame($v3, $db->query('SELECT payload_json FROM saves')->fetchColumn());
            self::assertSame($before, $db->query('SELECT * FROM city_runs ORDER BY generation')->fetchAll());
            self::assertSame(0, $db->query('SELECT COUNT(*) FROM city_operations')->fetchColumn());
        } finally {
            unset($db);
            $service->close();
        }
    }
}
