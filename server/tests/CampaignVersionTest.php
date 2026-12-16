<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/ApiContractTest.php';

/** Mixed releases, one existing slot, and a separately signed city ledger. */
final class CampaignVersionTest extends TestCase
{
    private T053ApiFixture $fixture;
    private array $auth;
    private int $operation = 0;

    protected function setUp(): void
    {
        $this->fixture = new T053ApiFixture();
        $migrations = [];
        foreach (array_values(array_filter(glob(__DIR__.'/../migrations/[0-9][0-9][0-9]_*.sql'), static fn ($f)=>!str_contains(basename($f),'_web_'))) as $i=>$file) {
            $migrations[$i+1] = file_get_contents($file);
        }
        $this->fixture->database->migrate($migrations);
        $this->auth = $this->fixture->fields($this->fixture->account('50'));
        $this->fixture->database->connection()->exec('UPDATE preferences SET autosave_enabled=1');
    }

    protected function tearDown(): void
    {
        $this->fixture->close();
    }

    private function key(): string
    {
        return sprintf('00000050-0000-4000-8000-%012d', ++$this->operation);
    }

    private function write(string $raw, int $revision, bool $automatic = false, bool $replace = false, ?string $key = null): array
    {
        $headers = ['Idempotency-Key'=>$key ?? $this->key(), 'X-Save-Mode'=>$automatic ? 'automatic' : 'manual']
            + ($revision ? ['If-Match'=>'"save-'.$revision.'"'] : ['If-None-Match'=>'*']);
        if ($replace) $headers['X-Confirm-Adventure-Replacement'] = 'true';
        return $this->fixture->request('PUT','/save',$this->auth + $headers,$raw);
    }

    private function choice(string $key, array $command): array
    {
        return $this->fixture->request('POST','/city/choice',$this->auth + ['Idempotency-Key'=>$key],
            json_encode($command, JSON_THROW_ON_ERROR));
    }

    private static function signed(): stdClass
    {
        return json_decode(file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json'),
            flags: JSON_THROW_ON_ERROR);
    }

    private static function replay(stdClass $snapshot): array
    {
        $run = $snapshot->episodes->spec002->activeRun;
        return ['action'=>'replay', 'episodeId'=>'spec002', 'adventureId'=>$snapshot->adventureId,
            'runId'=>$run->runId, 'roomId'=>$run->roomId, 'safeState'=>$run->safeState,
            'dispatchId'=>$run->choices->{'IC-B1'}->operationId, 'verdictId'=>$run->choices->{'IC-B2'}?->operationId];
    }

    private function state(): array
    {
        $db = $this->fixture->database->connection();
        $state = [];
        foreach (['saves','write_receipts','city_runs','city_operations','city_observations','campaign_save_parts'] as $table) {
            $state[$table] = $db->query("SELECT * FROM $table ORDER BY 1,2,3")->fetchAll(PDO::FETCH_ASSOC);
        }
        return $state;
    }

    private function preserved(string $bytes, int $revision): array
    {
        $reply = $this->fixture->request('GET','/save',$this->auth);
        self::assertSame(200,$reply['status'],$reply['body']);
        self::assertSame('"save-'.$revision.'"',$reply['headers']['etag']);
        self::assertStringEndsWith(',"snapshot":'.$bytes.'}',$reply['body']);
        $state = $this->state();
        self::assertCount(1,$state['saves']);
        self::assertSame(hash('sha256',$bytes),$state['saves'][0]['payload_hash']);
        return $state;
    }

    private static function refused(array $response, string $code): void
    {
        self::assertSame($code === 'city-conflict' ? 409 : 422, $response['status'], $response['body']);
        self::assertSame($code, json_decode($response['body'],true,flags:JSON_THROW_ON_ERROR)['code']);
    }

    public function testOldSaveAndPreReplaySnapshotCannotResurrectTheRetiredRun(): void
    {
        $signed = self::signed();
        $raw = " ".json_encode($signed, JSON_THROW_ON_ERROR)."\n";
        $key = $this->key();
        $write = $this->write($raw,0,key:$key);
        self::assertSame(201,$write['status'],$write['body']);
        $old = json_decode(T053ApiFixture::payload('older tab'));
        $old->adventureId = $signed->adventureId;
        $same = json_encode($old, JSON_THROW_ON_ERROR);
        $before = $this->preserved($raw,1);
        self::refused($this->write($same,1),'stored-version-unsupported');
        self::refused($this->write($same,1,true),'stored-version-unsupported');
        self::refused($this->write(T053ApiFixture::payload(),1,replace:true),'stored-version-unsupported');
        self::assertSame($before,$this->state());

        $replay = self::replay($signed);
        $retired = $this->choice($this->key(),$replay);
        self::assertSame(200,$retired['status'],$retired['body']);
        $after = $this->preserved($raw,1);
        self::assertSame($before['city_runs'],array_slice($after['city_runs'],0,-1));
        self::assertSame(json_decode($retired['body'])->nextRunId,end($after['city_runs'])['run_id']);
        self::refused($this->write($raw,1),'city-conflict');
        self::refused($this->write($raw,1,true),'city-conflict');
        self::refused($this->choice($this->key(),$replay),'city-conflict');
        self::refused($this->write($same,1),'stored-version-unsupported');
        $ack = $this->write($raw,0,key:$key);
        self::assertSame(200,$ack['status']);
        self::assertTrue(json_decode($ack['body'])->replayed);
        self::assertSame($after,$this->preserved($raw,1));
    }

    public function testAConfirmedV1ReplacementCannotBypassANewerCitySignature(): void
    {
        $proof = self::signed();
        $run = $proof->episodes->spec002->activeRun;
        $run->runId = $proof->adventureId;
        $run->roomId = 'spec002:C09';
        $run->safePositionId = 'spec002:C09.entry';
        $run->safeState = 'safe-preparation';
        $run->configurationRevision = 2;
        $run->completedObjectiveIds = array_slice($run->completedObjectiveIds,0,5);
        $run->flags = new stdClass();
        $run->issuedInventory = $run->completedQuestIds = $run->dialogueEffectIds = [];
        $run->choices->{'IC-B2'} = null;
        $proof->episodes->spec002->archivedRuns = [];
        $proof->outcomeHistory = array_values(array_filter($proof->outcomeHistory,fn($e)=>$e->episodeId==='spec001'));
        $old = json_decode(T053ApiFixture::payload('signed on another device'));
        $old->adventureId = $proof->adventureId;
        $raw = json_encode($old, JSON_THROW_ON_ERROR);
        self::assertSame(201,$this->write($raw,0)['status']);
        $choice = $this->choice($run->choices->{'IC-B1'}->operationId,
            ['action'=>'IC-B1','proof'=>json_encode($proof, JSON_THROW_ON_ERROR)]);
        self::assertSame(200,$choice['status'],$choice['body']);
        $after = $this->preserved($raw,1);
        self::assertNotNull($after['city_runs'][0]['dispatch']);
        self::refused($this->write($raw,1,true),'city-conflict');
        self::refused($this->write(T053ApiFixture::payload(),1,replace:true),'stored-version-unsupported');
        self::assertSame($after,$this->preserved($raw,1));

        // A compatible client can still explicitly adopt a different campaign.
        $other = file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json');
        $replace = $this->write($other,1,replace:true);
        self::assertSame(200,$replace['status'],$replace['body']);
        $adopted = $this->preserved($other,2);
        self::assertContains($after['city_runs'][0],$adopted['city_runs']);
        self::assertSame($after['city_operations'],$adopted['city_operations']);
    }

    public function testOrdinaryV1ReplacementStillWorksBeforeAnyCityDecision(): void
    {
        $first = T053ApiFixture::payload('first');
        self::assertSame(201,$this->write($first,0)['status']);
        $next = json_decode($first);
        $next->adventureId = $this->key();
        $next->notebook->personalNotes = 'second';
        $raw = json_encode($next, JSON_THROW_ON_ERROR);
        self::assertSame(200,$this->write($raw,1,replace:true)['status']);
        self::assertSame([],$this->preserved($raw,2)['city_runs']);
    }

    public static function unknownVersions(): array
    {
        return ['future schema'=>[3,'3.0.0'], 'newer campaign catalog'=>[2,'2.1.0'], 'unrecognized v1 catalog'=>[1,'1.1.0']];
    }

    #[DataProvider('unknownVersions')]
    public function testOpaqueSlotsKeepExactBytesChoicesAndReceipts(int $schema, string $catalog): void
    {
        $signed = self::signed();
        $raw = json_encode($signed,JSON_THROW_ON_ERROR);
        $key = $this->key();
        self::assertSame(201,$this->write($raw,0,key:$key)['status']);
        // Only the synthetic fixture can install a release this client cannot produce.
        $future = ' { "saveSchemaVersion": '.$schema.', "contentVersion":"'.$catalog.'", "opaque":[900719925474099312345,"\\u0061","🧰"] }'."\r\n";
        $db = $this->fixture->database->connection();
        $db->prepare("UPDATE saves SET schema_version=?,content_version=?,payload_json=?,payload_hash=?,revision=2,
            summary_json=json_set(summary_json,'$.revision',2,'$.etag','\"save-2\"','$.saveSchemaVersion',?,'$.contentVersion',?)")
            ->execute([$schema,$catalog,$future,hash('sha256',$future),$schema,$catalog]);
        $before = $this->preserved($future,2);
        self::refused($this->write($raw,2),'stored-version-unsupported');
        self::refused($this->write($raw,2,true),'stored-version-unsupported');
        self::refused($this->write(T053ApiFixture::payload(),2,replace:true),'stored-version-unsupported');
        $again = $this->write($raw,0,key:$key);
        self::assertSame(200,$again['status']);
        $receipt = json_decode($again['body']);
        self::assertTrue($receipt->replayed);
        self::assertSame(1,$receipt->committedRevision);
        self::assertSame(2,$receipt->currentSummary->revision);
        self::assertSame($schema,$receipt->currentSummary->saveSchemaVersion);
        self::assertSame($catalog,$receipt->currentSummary->contentVersion);
        self::refused($this->choice($this->key(),self::replay($signed)),'city-conflict');
        self::assertSame($before,$this->preserved($future,2));
    }
}
