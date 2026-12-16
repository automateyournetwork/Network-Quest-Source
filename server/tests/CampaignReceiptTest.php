<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{RecoveryAccountAccess, SaveRepository, SaveValidator, Security};
use NetworkQuest\Routes\CityChoice;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/ApiContractTest.php';

final class CampaignReceiptTest extends TestCase
{
    public function testExistingAcknowledgementsSurviveNewWritePolicyAndRetirement(): void
    {
        $f = new T053ApiFixture();
        try {
            $migrations = [];
            foreach (array_values(array_filter(glob(__DIR__.'/../migrations/[0-9][0-9][0-9]_*.sql'), static fn ($f)=>!str_contains(basename($f),'_web_'))) as $i=>$file) $migrations[$i+1] = file_get_contents($file);
            $f->database->migrate($migrations);
            $owner = $f->account('49');
            $auth = $f->fields($owner);
            $saveKey = '00000049-0000-4000-8000-000000000001';
            $replayKey = '00000049-0000-4000-8000-000000000002';
            $snapshot = json_decode(file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json'), flags: JSON_THROW_ON_ERROR);
            $run = $snapshot->episodes->spec002->activeRun;
            $run->choices->{'IC-B2'} = null;
            $run->roomId = 'spec002:C11';
            $run->safePositionId = 'spec002:C11.entry';
            $run->safeState = 'safe-preparation';
            $run->configurationRevision = 1;
            $run->completedObjectiveIds = array_slice($run->completedObjectiveIds,0,6);
            foreach ($run->journal->evidence as $reading) {
                if ($reading->stepId === 'gateway-return') $reading->fields->repair = 'spare-jack';
            }
            $snapshot->outcomeHistory = array_values(array_filter($snapshot->outcomeHistory, fn ($e) => ($e->runId ?? null) !== $run->runId));
            $raw = json_encode($snapshot,JSON_THROW_ON_ERROR);
            $write = $auth + ['If-None-Match'=>'*','X-Save-Mode'=>'manual','Idempotency-Key'=>$saveKey];
            $first = $f->request('PUT','/save',$write,$raw);
            self::assertSame(201,$first['status'], $first['body']);
            $saveReceipt = json_decode($first['body'],true,flags: JSON_THROW_ON_ERROR);
            $verdict = json_decode(file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json'))->episodes->spec002->activeRun->choices->{'IC-B2'};
            $verdict->repair = 'spare-jack';
            $run->choices->{'IC-B2'} = $verdict;
            $run->completedObjectiveIds[] = 'spec002:O07';
            $snapshot->episodes->spec002->archivedRuns = [];
            $snapshot->outcomeHistory = array_values(array_filter($snapshot->outcomeHistory, fn ($e) => $e->episodeId === 'spec001'));
            $snapshot->outcomeHistory[] = (object)['episodeId'=>'spec002','runId'=>$run->runId,'operationId'=>$verdict->operationId];
            $choice = json_encode(['action'=>'IC-B2','proof'=>json_encode($snapshot,JSON_THROW_ON_ERROR)],JSON_THROW_ON_ERROR);
            $sign = $auth + ['Idempotency-Key'=>$verdict->operationId];
            $signed = $f->request('POST','/city/choice',$sign,$choice);
            self::assertSame(200,$signed['status'],$signed['body']);
            $replay = json_encode(['action'=>'replay','adventureId'=>$snapshot->adventureId,'episodeId'=>'spec002','runId'=>$run->runId,
                'roomId'=>$run->roomId,'safeState'=>'safe-continue','dispatchId'=>$run->choices->{'IC-B1'}->operationId,
                'verdictId'=>$verdict->operationId], JSON_THROW_ON_ERROR);
            $retire = $auth + ['Idempotency-Key'=>$replayKey];
            $retired = $f->request('POST','/city/choice',$retire,$replay);
            self::assertSame(200,$retired['status'],$retired['body']);

            // Simulate response loss and then a reader deployment that accepts no fresh campaign writes.
            $security = new Security($f->database,$f->origin,$f->config['rateKey']);
            $access = new RecoveryAccountAccess($f->database,$f->ledger);
            $unsupported = new SaveValidator([]);
            $writer = new SaveRepository($f->database,$f->sessions,$security,$unsupported,[],$access);
            $pairs = static fn ($headers) => array_map(fn ($key)=>[$key,$headers[$key]],array_keys($headers));
            $fresh = $write;
            $fresh['Idempotency-Key'] = '00000049-0000-4000-8000-000000000003';
            unset($fresh['If-None-Match']);
            $fresh['If-Match'] = '"save-1"';
            self::assertSame(422, $writer->write('192.0.2.53',$pairs($fresh),$raw)->status);
            $again = $writer->write('192.0.2.53',$pairs($write),$raw);
            self::assertTrue($again->acknowledgement['replayed']);
            self::assertSame($saveReceipt['committedAt'],$again->acknowledgement['committedAt']);
            self::assertSame(1,$again->acknowledgement['committedRevision']);
            $route = new CityChoice($f->database,$f->sessions,$security,$access,$unsupported,$writer);
            foreach ([[$sign,$choice,$signed,false],[$retire,$replay,$retired,true]] as [$headers,$body,$previous,$current]) {
                $stream = fopen('php://memory','w+b');
                fwrite($stream,$body); rewind($stream);
                try {
                    $reply = $route->handle('POST','/city/choice','',$pairs($headers),$stream,'192.0.2.53');
                } finally { fclose($stream); }
                self::assertSame(200,$reply['status'],$reply['body']);
                $receipt = json_decode($previous['body'],true,flags: JSON_THROW_ON_ERROR);
                $receipt['current'] = $current;
                self::assertSame($receipt,json_decode($reply['body'],true,flags: JSON_THROW_ON_ERROR));
            }
            $db = $f->database->connection();
            $slot = $db->query('SELECT revision,payload_json FROM saves')->fetch(PDO::FETCH_ASSOC);
            self::assertSame(['revision'=>1,'payload_json'=>$raw],$slot);
            self::assertSame(1,$db->query('SELECT COUNT(*) FROM write_receipts')->fetchColumn());
            self::assertSame(2,$db->query('SELECT COUNT(*) FROM city_operations')->fetchColumn());
        } finally { $f->close(); }
    }
}
