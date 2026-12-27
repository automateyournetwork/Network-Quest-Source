<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{Application, Database, Router, WildernessOrigins, WildernessRecords};
use NetworkQuest\Operations\{Snapshot, WildernessRecovery};
use NetworkQuest\Tests\Support\{TestEnvironment, WildernessChoices, WildernessReplays, WildernessVerdictCases as Cases};
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/ApiContractTest.php';
require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';
require_once __DIR__.'/../src/Operations/Command.php';
require_once __DIR__.'/../src/Operations/WildernessRecovery.php';
require_once __DIR__.'/../../tools/MeasureCampaignLoad.php';

/** Production composition on disposable storage. No provider credentials or network. */
final class WildernessReleaseTest extends TestCase
{
    private T053ApiFixture $fx;
    private PDO $db;
    private array $owner;
    private array $migrations;
    private string $phase = 'write';
    private const JSON = JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION;

    protected function setUp(): void
    {
        $this->fx = new T053ApiFixture();
        $this->owner = $this->fx->account('17');
        $this->db = $this->fx->database->connection();
        $this->db->exec('PRAGMA user_version=1');
        foreach (Database::MIGRATIONS + [3=>'003_campaign_parts.sql', 4=>'004_city_choices.sql',
            5=>'005_city_observation_freshness.sql', 6=>'wilderness/006_issued.sql'] as $n=>$f) {
            $this->migrations[$n] = file_get_contents(__DIR__.'/../migrations/'.$f);
        }
        $this->fx->database->migrate(array_slice($this->migrations, 0, 5, true));
    }

    protected function tearDown(): void
    {
        unset($this->db);
        $this->fx->close();
    }

    private function request(string $method, string $path, string $body = '', array $headers = [], ?array $who = null): array
    {
        $config = $this->fx->config + ['episodeOneLaunchGeneration'=>1, 'wildernessRollout'=>$this->phase];
        file_put_contents($this->fx->configFile, json_encode($config, self::JSON));
        $app = Application::fromEnvironment(['NQ_ENVIRONMENT'=>'production','NQ_CONFIG_FILE'=>$this->fx->configFile,
            'NQ_DOCUMENT_ROOTS_JSON'=>json_encode($this->fx->roots, self::JSON)]);
        $stream = fopen('php://memory','r+');
        try {
            fwrite($stream, $body);
            rewind($stream);
            $response = $app->handleSapi(['REQUEST_METHOD'=>$method,'REQUEST_URI'=>Router::API_BASE.$path,
                'HTTPS'=>'on','HTTP_HOST'=>'game.invalid','REMOTE_ADDR'=>'192.0.2.63','SERVER_PROTOCOL'=>'HTTP/1.1'],
                ['Host'=>'game.invalid','X-Save-Launch-Generation'=>'1','Content-Length'=>(string)strlen($body)] + $headers + $this->fx->fields($who ?? $this->owner),
                $stream, 'litespeed');
            $response['headers'] = array_change_key_case($response['headers'], CASE_LOWER);
            return $response;
        } finally {
            fclose($stream);
        }
    }

    private static function example(string $name): stdClass
    {
        $path = __DIR__.'/../../specs/007-network-endless-wilderness/contracts/examples/campaign-'.$name.'.json';
        return json_decode(file_get_contents($path), false, 128, JSON_THROW_ON_ERROR);
    }

    private function grant(int $episode, string $mode = 'live', ?array $who = null): void
    {
        $id = bin2hex(random_bytes(16));
        $this->db->prepare("INSERT INTO web_orders(id,account_id,sku,provider_mode,price_id,launch_generation,created_at,status,session_id,payment_intent)
            VALUES(?,?,?,?,'price_synthetic',1,1,'paid',?,?)")
            ->execute([$id, ($who ?? $this->owner)['id'], 'NQ-EP0'.$episode, $mode, 'cs_'.$id, 'pi_'.$id]);
    }

    private function put(stdClass $image, int $base, int $expected, ?string $key = null): array
    {
        $reply = $this->request('PUT', '/save', json_encode($image, self::JSON),
            ['Idempotency-Key'=>$key ?? '73000000-0000-4000-8000-'.bin2hex(random_bytes(6)), 'X-Save-Launch-Generation'=>'1',
             'X-Save-Mode'=>'manual'] + ($base ? ['If-Match'=>'"save-'.$base.'"'] : ['If-None-Match'=>'*']));
        self::assertSame($expected, $reply['status'], substr($reply['body'],0,170));
        return json_decode($reply['body'], true, 128, JSON_THROW_ON_ERROR);
    }

    private function assertStorage(int $version = 6): void
    {
        self::assertSame($version, Snapshot::checkStructure($this->fx->database, 'game', new WildernessRecovery(issued:true)));
        self::assertSame(9, $this->fx->database->webSchemaVersion());
        self::assertSame(1, $this->db->query('PRAGMA user_version')->fetchColumn());
    }

    public function testOriginalMigrationChainReaderWriterRollbackAndOldClient(): void
    {
        self::assertSame(503, $this->request('GET','/save')['status']);
        $this->phase = 'off';
        $image = self::example('minimum');
        $pair = WildernessOrigins::project($image, 2);
        $key = '73000000-0000-4000-8000-000000000001';
        $this->put($pair, 0, 201, $key);
        $before = $this->request('GET','/save');
        $chain = $this->fx->database->readMigrationChecksums();
        $rows = $this->db->query('SELECT * FROM saves')->fetchAll();
        $receipts = $this->db->query('SELECT * FROM write_receipts')->fetchAll();
        $this->db->exec("CREATE TEMP TRIGGER fail BEFORE INSERT ON schema_migrations WHEN NEW.version=6
            BEGIN SELECT RAISE(ABORT,'interrupted'); END");
        try {
            $this->fx->database->migrate($this->migrations);
            self::fail('The migration must stop on the simulated error');
        } catch (PDOException $e) {
            self::assertStringContainsString('interrupted', $e->getMessage());
        }
        $this->db->exec('DROP TRIGGER fail');
        $this->assertStorage(5);
        self::assertSame($rows, $this->db->query('SELECT * FROM saves')->fetchAll());
        $this->fx->database->migrate($this->migrations);
        $this->fx->database->migrate($this->migrations);
        $this->assertStorage();
        self::assertSame($chain, array_slice($this->fx->database->readMigrationChecksums(),0,5));
        self::assertSame($receipts, $this->db->query('SELECT * FROM write_receipts')->fetchAll());
        self::assertSame(503, $this->request('GET','/save')['status']);
        $this->phase = 'read';
        $read = $this->request('GET','/save');
        self::assertSame($before['body'], $read['body']);
        self::assertArrayNotHasKey('x-wilderness-writes', $read['headers']);
        $this->put($image, 1, 422);
        $this->phase = 'write';
        $this->put($image, 1, 200);
        $this->put($pair, 2, 422);
        self::assertTrue($this->put($pair, 0, 200, $key)['replayed']);
        self::assertSame('1', $this->request('GET','/save')['headers']['x-wilderness-writes']);
        $this->phase = 'read';
        self::assertSame(200, $this->request('GET','/wilderness/decisions')['status']);
        self::assertSame(503, $this->request('POST','/wilderness/replay','{}')['status']);
        self::assertSame(503, $this->request('POST','/wilderness/choice','{}')['status']);
        $this->put($image, 2, 422);
        $this->put($pair, 2, 422);
        self::assertSame(2, $this->db->query('SELECT revision FROM saves')->fetchColumn());
        self::assertSame(2, $this->db->query('SELECT count(*) FROM write_receipts')->fetchColumn());
    }

    public function testFreeOwnerCanReadButCannotImportPaidProgressWithTestOrOtherGrants(): void
    {
        $this->fx->database->migrate($this->migrations);
        $this->grant(3, 'test');
        $other = $this->fx->account('18','github');
        $this->grant(3, 'live', $other);
        $this->grant(1);
        $this->grant(2);
        $this->put(self::example('hearing'), 0, 403);
        $image = self::example('minimum');
        $ledger = $image->episodes->spec007;
        $ledger->collection->itemIds[] = 'spec007:item-dijkstras-silver-thread';
        $this->put($image, 0, 403);
        $ledger->collection->itemIds = [];
        $this->put($image, 0, 201);
        self::assertSame(200, $this->request('GET','/wilderness/decisions')['status']);
        self::assertNotSame(200, $this->request('GET','/wilderness/decisions', who:$other)['status']);
        $this->put($image, 1, 200);
        $this->assertStorage();
    }

    public function testRefundProtectsBothSignaturesAndReplayButRetainsReceiptAndDecisionOverlay(): void
    {
        $this->fx->database->migrate($this->migrations);
        $this->grant(3);
        $hearing = Cases::hearing('DUAL', 4, 'minimum');
        $image = Cases::observatory($hearing);
        $signed = Cases::observatory($hearing, true);
        $key = '73000000-0000-4000-8000-000000000002';
        $this->put($image, 0, 201, $key);
        foreach ([WildernessRecords::ACCORD=>$signed, WildernessRecords::VERDICT=>$hearing] as $action=>$proof) {
            $fields = ['Idempotency-Key'=>$proof->episodes->spec007->activeRun->activeSegment->choices->$action->operationId];
            $raw = WildernessChoices::command($proof, $action, 1);
            $this->db->exec("UPDATE web_orders SET status='refunded'");
            self::assertSame(403, $this->request('POST','/wilderness/choice',$raw,$fields)['status']);
            $this->db->exec("UPDATE web_orders SET status='paid'");
            self::assertSame(200, $this->request('POST','/wilderness/choice',$raw,$fields)['status']);
        }
        $fields = ['Idempotency-Key'=>'94000000-0000-4000-8000-0000000000a1'];
        $raw = WildernessReplays::command($hearing, 'return', '94000000-0000-4000-8000-0000000000a2');
        $this->db->exec("UPDATE web_orders SET status='refunded'");
        self::assertSame(403, $this->request('POST','/wilderness/replay',$raw,$fields)['status']);
        $this->put($hearing, 1, 403);
        self::assertTrue($this->put($image, 0, 200, $key)['replayed']);
        $reply = $this->request('GET','/wilderness/decisions');
        self::assertSame(200, $reply['status']);
        self::assertCount(2, json_decode($reply['body'])->changes);
        $this->db->exec("UPDATE web_orders SET status='paid'");
        self::assertSame(200, $this->request('POST','/wilderness/replay',$raw,$fields)['status']);
        self::assertSame(1, $this->db->query('SELECT revision FROM saves')->fetchColumn());
        $this->assertStorage();
    }

    public function testWildernessOwnerKeepsTheSamePaidCityAfterLossButCannotChangeIt(): void
    {
        $this->fx->database->migrate($this->migrations);
        $this->grant(2);
        $this->grant(3);
        $image = self::example('postern');
        $this->put($image, 0, 201);
        $this->db->exec("UPDATE web_orders SET status='refunded' WHERE sku='NQ-EP02'");
        $image->episodes->spec007->activeRun->activeSegment->journal->personalNotes = 'A new route';
        $this->put($image, 1, 200);
        $image->episodes->spec002->activeRun->journal->personalNotes = 'Changed without access';
        $this->put($image, 2, 403);
        self::assertSame(2, $this->db->query('SELECT revision FROM saves')->fetchColumn());
    }

    public function testPhysicalSaveCanKeepButNeverRewriteOrClearLockedWildernessHistory(): void
    {
        $this->fx->database->migrate($this->migrations);
        $this->grant(3);
        $image = self::example('hearing');
        $this->put($image, 0, 201);
        $this->db->exec("UPDATE web_orders SET status='refunded'");
        $image->episodeId = 'spec001';
        unset($image->episodes->spec007->entry);
        $image->notebook->personalNotes = 'Test the copper run again';
        $this->put($image, 1, 200);
        $image->episodes->spec007->activeRun->activeSegment->journal->personalNotes = 'Different without access';
        $this->put($image, 2, 403);
        $image->episodes->spec007 = self::example('minimum')->episodes->spec007;
        unset($image->episodes->spec007->entry);
        $image->player->activeAllyIds = [];
        $image->outcomeHistory = [];
        $this->put($image, 2, 403);
        self::assertSame(2, $this->db->query('SELECT revision FROM saves')->fetchColumn());
    }

    public function testPaidEarlierRealmsStayFrozenWhileLevelThreeRemainsPlayable(): void
    {
        $this->fx->database->migrate($this->migrations);
        foreach ([1, 2, 3] as $episode) $this->grant($episode);
        $image = self::example('maximum');
        $this->put($image, 0, 201);
        $this->db->exec("UPDATE web_orders SET status='refunded' WHERE sku IN ('NQ-EP01','NQ-EP02')");
        $image->episodes->spec007->activeRun->activeSegment->journal->personalNotes = 'The route is still mine';
        $this->put($image, 1, 200);
        $image->notebook->personalNotes = 'New physical record';
        $this->put($image, 2, 403);
        self::assertSame(2, $this->db->query('SELECT revision FROM saves')->fetchColumn());
    }

    public function testPublishedMultipartImageAndRecovery(): void
    {
        $this->fx->database->migrate($this->migrations);
        foreach ([1, 2, 3] as $episode) $this->grant($episode);
        $raw = wildernessCampaignBody('over', TestEnvironment::nodeBinary());
        $digest = hash('sha256', $raw);
        $headers = ['X-Save-Bytes'=>(string)strlen($raw), 'X-Save-Sha256'=>$digest, 'If-None-Match'=>'*',
            'X-Save-Launch-Generation'=>'1'];
        foreach (str_split($raw, 192000) as $i=>$slice) {
            $reply = $this->request('PUT','/save/part',json_encode(['data'=>base64_encode($slice)], self::JSON),
                $headers + ['X-Save-Part'=>(string)$i]);
            self::assertSame(204, $reply['status']);
        }
        $this->put((object)['parts'=>['bytes'=>strlen($raw),'sha256'=>$digest]], 0, 201);
        $this->assertStorage();
        $recovery = new WildernessRecovery(issued:true);
        $recovery->checkRecords($this->db);
        $slot = $this->db->query('SELECT * FROM saves')->fetch();
        $this->fx->database->immediate(fn (PDO $tx) => $recovery->checkSlot($tx, $slot, json_decode($slot['summary_json'],true)));
        self::assertSame($digest, $slot['payload_hash']);
    }
}
