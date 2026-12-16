<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/ApiContractTest.php';

final class EpisodeOneSavePolicyTest extends TestCase
{
    private T053ApiFixture $service;
    private array $player;
    private const GENERATION = ['X-Save-Launch-Generation'=>'1'];
    private const CREATE = ['Idempotency-Key'=>'74000000-0000-4000-8000-000000000001',
        'X-Save-Mode'=>'manual','If-None-Match'=>'*'];
    private const UPDATE = ['Idempotency-Key'=>'74000000-0000-4000-8000-000000000002',
        'X-Save-Mode'=>'manual','If-Match'=>'"save-1"'];

    protected function setUp(): void
    {
        $this->service = new T053ApiFixture('staging');
        $this->player = $this->service->account('1');
    }

    protected function tearDown(): void { $this->service->close(); }

    private function commercial(int $databaseGeneration = 1): void
    {
        $this->service->config['episodeOneLaunchGeneration'] = 1;
        file_put_contents($this->service->configFile, json_encode($this->service->config, JSON_THROW_ON_ERROR));
        $this->service->database->connection()->exec('PRAGMA user_version='.$databaseGeneration);
    }

    private function write(stdClass $candidate, array $operation = self::CREATE, ?array $account = null, array $generation = self::GENERATION): array
    {
        return $this->service->request('PUT','/save',$this->service->fields($account ?? $this->player) + $operation + $generation,
            json_encode($candidate, JSON_THROW_ON_ERROR));
    }

    private function room(string $id): stdClass
    {
        $s = json_decode(T053ApiFixture::payload('My own notes'));
        $s->world->roomId = 'spec001:'.$id;
        $s->world->position->safePositionId = 'spec001:'.$id.'.entry';
        if ($id !== 'R01') $s->notebook->mapRoomIds[] = $s->world->roomId;
        return $s;
    }

    public function testOpeningRoomsAndCopperProgressRoundTrip(): void
    {
        $this->commercial();
        self::assertSame(201, $this->write($this->room('R02'))['status']);
        $s = $this->room('R03');
        $s->world->completedObjectiveIds = ['spec001:O01','spec001:O02','spec001:O03'];
        $s->world->flags->{'spec001:FLAG-copper-path'} = 'section-replacement';
        $s->world->dialogueEffectIds = ['spec001:EFFECT-O03','spec001:EFFECT-copper-read-defect'];
        $s->world->compendiumIds = ['spec001:COMPENDIUM-CH04'];
        $s->world->inventory = [(object)['itemId'=>'spec001:ITEM-inspection-kit','quantity'=>1]];
        $s->notebook->factIds = ['spec001:FACT-O03-defect','spec001:FACT-SQ04-instructions'];
        $s->notebook->hypotheses = [(object)['id'=>$s->adventureId, 'text'=>'Check the path.', 'subjectIds'=>['spec001:R02','spec001:PR012'], 'status'=>'open']];
        $s->notebook->measurements = [
            (object)['id'=>$s->adventureId,'attemptId'=>$s->world->attemptId,'configurationRevision'=>0,'stale'=>true,
                'ruleId'=>'spec001:PHY04','roomId'=>'spec001:R01','subjectIds'=>['spec001:PR003','spec001:PROFILE-COPPER-100'],
                'readings'=>[['name'=>'Channel length','unit'=>'m','value'=>105],['name'=>'Inclusive maximum','unit'=>'m','value'=>100],['name'=>'Excess','unit'=>'m','value'=>5]],
                'conclusionCode'=>'length-exceeded'],
            (object)['id'=>$s->world->attemptId,'attemptId'=>$s->world->attemptId,'configurationRevision'=>0,'stale'=>false,
                'ruleId'=>'spec001:PHY04','roomId'=>'spec001:R03','subjectIds'=>['spec001:O03','spec001:PROFILE-COPPER-100','spec001:PR022','spec001:PR023','spec001:PR029','spec001:PR030'],
                'readings'=>[['name'=>'Compatible path','unit'=>'count','value'=>1],['name'=>'Total channel length','unit'=>'m','value'=>95],['name'=>'Inclusive maximum','unit'=>'m','value'=>100],['name'=>'Open required conductors','unit'=>'count','value'=>0]],
                'conclusionCode'=>'O03:ACTION-O03-section-replacement:correct']
        ];
        $s->assistance = [(object)['objectiveId'=>'spec001:SQ04','hintId'=>'spec001:HINT-SQ04-step','level'=>2,'attemptId'=>$s->world->attemptId]];
        self::assertSame(200, $this->write($s,self::UPDATE)['status']);
        $response = $this->service->request('GET','/save',$this->service->fields($this->player)+self::GENERATION);
        self::assertEquals(json_decode(json_encode($s)),json_decode($response['body'])->snapshot);
    }

    public static function paidProgress(): iterable
    {
        yield 'late anchor' => [static function($s) { $s->world->roomId='spec001:R12'; $s->world->position->safePositionId='spec001:R12.entry'; }];
        yield 'late map entry' => [static function($s) { $s->notebook->mapRoomIds[]='spec001:R07'; }];
        yield 'quest reward' => [static function($s) { $s->world->completedQuestIds[]='spec001:SQ04'; }];
        yield 'minigame' => [static function($s) { $s->world->achievementIds[]='spec001:ACHIEVEMENT-MG01-complete'; }];
        yield 'paid flag' => [static function($s) { $s->world->flags->{'spec001:FLAG-repair-executed'}='copper-section'; }];
        yield 'paid objective' => [static function($s) { $s->world->completedObjectiveIds=['spec001:O01','spec001:O02','spec001:O03','spec001:O04']; }];
        yield 'paid dialogue' => [static function($s) { $s->world->dialogueEffectIds[]='spec001:EFFECT-copper-read-before'; }];
        yield 'recruit' => [static function($s) { $s->world->recruits[]=(object)['characterId'=>'spec001:CH03','abilityIds'=>['spec001:ABILITY-CH03-optical-checklist'],'level'=>1,'progressFlags'=>[]]; }];
        yield 'discovery' => [static function($s) { $s->world->compendiumIds[]='spec001:COMPENDIUM-CH20'; }];
        yield 'optional reward in free room' => [static function($s) { $s->notebook->factIds[]='spec001:FACT-SQ04-history'; }];
        yield 'paid branch choice' => [static function($s) { $s->world->route='fiber'; }];
        yield 'ending' => [static function($s) { $s->outcomeHistory[]=(object)['id'=>$s->adventureId,'outcome'=>'E01','attemptId'=>$s->world->attemptId,'route'=>'copper','caveatIds'=>[]]; }];
        yield 'paid assistance' => [static function($s) { $s->assistance[]=(object)['objectiveId'=>'spec001:O05','hintId'=>'spec001:HINT-O05-method','level'=>1,'attemptId'=>$s->world->attemptId]; }];
        yield 'paid measurement in free notebook' => [static function($s) { $s->notebook->measurements[]=(object)['id'=>$s->adventureId,'ruleId'=>'spec001:PHY04','roomId'=>'spec001:R04','subjectIds'=>['spec001:O04'],'attemptId'=>$s->world->attemptId,'configurationRevision'=>0,'stale'=>true,'readings'=>[(object)['name'=>'Historical open recorded','unit'=>'count','value'=>1]],'conclusionCode'=>'O04:ACTION-O04-conventional-continuity-tool:correct']; }];
    }

    #[DataProvider('paidProgress')]
    public function testFreeSaveCannotRecordPaidProgress(Closure $change): void
    {
        $this->commercial();
        $s = $this->room('R01'); $change($s);
        $reply = $this->write($s);
        self::assertSame('episode-access-required',T053Contract::problem($reply,403)['code']);
        self::assertSame([], $this->service->graph()['saves']);
        self::assertSame([], $this->service->graph()['write_receipts']);
    }

    /** Integration seam with the Iron City schema-2 campaign slot (merge of Spec002 and Spec003). */
    private function campaign(stdClass $v1, string $episode = 'spec001'): stdClass
    {
        $world = clone $v1->world; $safe = $v1->safeState; $assistance = $v1->assistance;
        return (object)['episodeId'=>$episode, 'adventureId'=>$v1->adventureId, 'notebook'=>$v1->notebook, 'outcomeHistory'=>$v1->outcomeHistory,
            'player'=>(object)[],
            'episodes'=>(object)['spec001'=>(object)((array)$world + ['safeState'=>$safe,'assistance'=>$assistance]),
                'spec002'=>(object)['archivedRuns'=>[], 'activeRun'=>self::cityRun()]]];
    }

    /** A real-shaped initial city run (the first stop, C01). */
    private static function cityRun(string $room = 'C01'): stdClass
    {
        return (object)['runId'=>'00000000-0000-4000-8000-000000000001','safeState'=>'stable-exploration','roomId'=>'spec002:'.$room,
            'safePositionId'=>'spec002:'.$room.'.entry','attempt'=>1,'configurationRevision'=>0,'flags'=>(object)[],
            'completedObjectiveIds'=>[],'completedQuestIds'=>[],'achievementIds'=>[],'dialogueEffectIds'=>[],'issuedInventory'=>[],
            'recruits'=>[],'choices'=>(object)['IC-B1'=>null,'IC-B2'=>null],
            'journal'=>(object)['personalNotes'=>'','factIds'=>[],'mapRoomIds'=>[],'hypotheses'=>[],'evidence'=>[],'assistance'=>[]]];
    }

    public function testCampaignSaveIsFreeOnlyWhileItProjectsOntoFreeLevelOneProgress(): void
    {
        $free = $this->campaign($this->room('R02'));
        self::assertTrue(\NetworkQuest\EpisodeOneSavePolicy::isFreeCampaignProgress($free));
        $city = $this->campaign($this->room('R02'), 'spec002');
        self::assertTrue(\NetworkQuest\EpisodeOneSavePolicy::isFreeCampaignProgress($city), 'anchored at C01 the city is free');
        $city->episodes->spec002->activeRun = self::cityRun('C06');
        self::assertFalse(\NetworkQuest\EpisodeOneSavePolicy::isFreeCampaignProgress($city));
        $choice = $this->campaign($this->room('R02'));
        $choice->episodes->spec002->activeRun->choices->{'IC-B1'} = (object)['operationId'=>'x'];
        self::assertFalse(\NetworkQuest\EpisodeOneSavePolicy::isFreeCampaignProgress($choice));
        $archived = $this->campaign($this->room('R02'));
        $archived->episodes->spec002->archivedRuns[] = (object)[];
        self::assertFalse(\NetworkQuest\EpisodeOneSavePolicy::isFreeCampaignProgress($archived));
        $paid = $this->campaign($this->room('R02'));
        $paid->episodes->spec001->roomId = 'spec001:R12';
        self::assertFalse(\NetworkQuest\EpisodeOneSavePolicy::isFreeCampaignProgress($paid));
    }

    public function testGenerationRequiredOnReadsWritesAndReceiptReplay(): void
    {
        $this->commercial();
        $s = $this->room('R01');
        self::assertSame(201,$this->write($s)['status']);
        foreach ([[],['X-Save-Launch-Generation'=>'0']] as $old) {
            self::assertSame('launch-generation-changed',T053Contract::problem($this->write($s,generation:$old),409)['code']);
            $get=$this->service->request('GET','/save',$this->service->fields($this->player)+$old);
            self::assertSame('launch-generation-changed',T053Contract::problem($get,409)['code']);
        }
        self::assertTrue(json_decode($this->write($s)['body'])->replayed);
    }

    public function testOldServerConfigurationCannotReadOrReplayAfterCutover(): void
    {
        $s=$this->room('R12');
        self::assertSame(201,$this->write($s,generation:[])['status']);
        self::assertTrue(json_decode($this->write($s,generation:[])['body'])->replayed);
        $this->service->database->connection()->exec('PRAGMA user_version=1');
        T053Contract::problem($this->write($s,generation:[]),503);
        foreach (['/session','/save'] as $route) T053Contract::problem($this->service->request('GET',$route,$this->service->fields($this->player)),503);
    }

    public function testRestoredPrelaunchDatabaseIsUnavailableToTheCommercialService(): void
    {
        $this->commercial(0);
        T053Contract::problem($this->write($this->room('R01')),503);
        T053Contract::problem($this->service->request('GET','/session',$this->service->fields($this->player)),503);
    }

    public function testPrelaunchReceiptIsOutsideCommercialFingerprintNamespace(): void
    {
        $this->commercial();
        $s = $this->room('R01');
        self::assertSame(201,$this->write($s)['status']);
        $legacy = NetworkQuest\SaveRepository::fingerprint('PUT',NetworkQuest\Router::API_BASE.'/save','manual',null,'if-none-match','*',json_encode($s,JSON_THROW_ON_ERROR));
        $this->service->database->connection()->prepare('UPDATE write_receipts SET fingerprint=?')->execute([$legacy]);
        self::assertSame('idempotency-conflict',T053Contract::problem($this->write($s),409)['code']);
        self::assertSame('launch-generation-changed',T053Contract::problem($this->write($s,generation:[]),409)['code']);
        self::assertSame(1,$this->service->graph()['saves'][0]['revision']);
    }

    public function testAnotherProviderModeCannotFundThisEditionsSave(): void
    {
        $this->commercial();
        $pdo = $this->service->database->connection();
        $pdo->prepare("INSERT INTO web_orders(id,account_id,sku,provider_mode,price_id,launch_generation,created_at,status,session_id,payment_intent) VALUES(?,?,'NQ-EP01','live','price_fixture',1,1,'paid','cs_fixture','pi_fixture')")
            ->execute([str_repeat('b',32),$this->player['id']]);
        T053Contract::problem($this->write($this->room('R05')),403);
    }

    public function testConfirmedBuyerIsIndependentOfTheOtherAccountAndPriorReceiptSurvivesRefund(): void
    {
        $this->commercial();
        $other = $this->service->account('2','github');
        $pdo=$this->service->database->connection();
        $pdo->prepare("INSERT INTO web_orders(id,account_id,sku,provider_mode,price_id,launch_generation,created_at,status,session_id,payment_intent) VALUES(?,?,'NQ-EP01','test','price_fixture',1,1,'paid','cs_test_fixture','pi_fixture')")
            ->execute([str_repeat('a',32),$this->player['id']]);
        $s=$this->room('R12');
        self::assertSame(201,$this->write($s)['status']);
        T053Contract::problem($this->write($s,account:$other),403);
        $pdo->exec("UPDATE web_orders SET status='refunded'");
        self::assertTrue(json_decode($this->write($s)['body'])->replayed);
        T053Contract::problem($this->write($s,self::UPDATE),403);
        $read=$this->service->request('GET','/save',$this->service->fields($this->player)+self::GENERATION);
        self::assertEquals($s,json_decode($read['body'])->snapshot);
        self::assertCount(1,$this->service->graph()['saves']);
    }

    /** Level 2 boundary: C01-C03 are free, anything recorded for C04+ needs NQ-EP02. */
    public function testCityProgressIsFreeInC01ToC03AndPaidFromC04(): void
    {
        $policy = \NetworkQuest\EpisodeOneSavePolicy::class;
        $free = $this->campaign($this->room('R02'));
        self::assertSame([], $policy::requiredEpisodes($free, true));
        foreach (['C01','C02','C03'] as $room) {
            $c = $this->campaign($this->room('R02'));
            $c->episodes->spec002->activeRun = self::cityRun($room);
            $c->episodes->spec002->activeRun->journal->mapRoomIds = ['spec002:C01','spec002:C02','spec002:C03'];
            $c->episodes->spec002->activeRun->completedObjectiveIds = ['spec002:O01','spec002:O02'];
            $c->episodes->spec002->activeRun->completedQuestIds = ['spec002:X1','spec002:QUEST-neighbor-delivery'];
            $c->episodes->spec002->activeRun->achievementIds = ['spec002:ACH-two-byte-letter'];
            $c->episodes->spec002->activeRun->flags = (object)['spec002:FLAG-moved-entry'=>true];
            $c->episodes->spec002->activeRun->recruits = [(object)['characterId'=>'spec002:CHAR-ledger-moth']];
            self::assertSame([], $policy::requiredEpisodes($c, true), $room);
        }
        foreach (['C04','C05','C06','C07','C08','C09','C10','C11','C12'] as $room) {
            $c = $this->campaign($this->room('R02'));
            $c->episodes->spec002->activeRun = self::cityRun($room);
            self::assertSame([2], $policy::requiredEpisodes($c, true), 'standing in '.$room);
            $v = $this->campaign($this->room('R02'));
            $v->episodes->spec002->activeRun->journal->mapRoomIds = ['spec002:C01','spec002:'.$room];
            self::assertSame([2], $policy::requiredEpisodes($v, true), 'having visited '.$room);
        }
        $changes = [
            'objective O03' => fn($r) => $r->completedObjectiveIds = ['spec002:O01','spec002:O02','spec002:O03'],
            'seal quest' => fn($r) => $r->completedQuestIds = ['spec002:QUEST-protection-desk'],
            'quay stamp flag' => fn($r) => $r->flags = (object)['spec002:FLAG-quay-stamp'=>true],
            'arp seal recruit' => fn($r) => $r->recruits = [(object)['characterId'=>'spec002:CHAR-arp-seal']],
            'issued item' => fn($r) => $r->issuedInventory = [(object)['itemId'=>'spec002:ITEM-port-mirror','quantity'=>1]],
            'dispatch effect' => fn($r) => $r->dialogueEffectIds = ['spec002:EFFECT-dispatch-span'],
            'dispatch choice' => fn($r) => $r->choices->{'IC-B1'} = (object)['operationId'=>'x'],
            'verdict choice' => fn($r) => $r->choices->{'IC-B2'} = (object)['operationId'=>'x'],
            'safe-continue' => fn($r) => $r->safeState = 'safe-continue',
            'evidence in C09' => fn($r) => $r->journal->evidence = [(object)['roomId'=>'spec002:C09']],
            'hypothesis in C07' => fn($r) => $r->journal->hypotheses = [(object)['roomId'=>'spec002:C07']],
            'hint in C05' => fn($r) => $r->journal->assistance = [(object)['roomId'=>'spec002:C05']],
        ];
        foreach ($changes as $label=>$change) {
            $c = $this->campaign($this->room('R02'));
            $change($c->episodes->spec002->activeRun);
            self::assertSame([2], $policy::requiredEpisodes($c, true), $label);
        }
        $archived = $this->campaign($this->room('R02'));
        $archived->episodes->spec002->archivedRuns[] = (object)[];
        self::assertSame([2], $policy::requiredEpisodes($archived, true));
        $verdict = $this->campaign($this->room('R02'));
        $verdict->outcomeHistory = [(object)['episodeId'=>'spec002']];
        self::assertContains(2, $policy::requiredEpisodes($verdict, true));
    }

    public function testRequiredEpisodesJudgeLevelsIndependently(): void
    {
        $policy = \NetworkQuest\EpisodeOneSavePolicy::class;
        $paidOne = $this->campaign($this->room('R02'));
        $paidOne->episodes->spec001->roomId = 'spec001:R12';
        self::assertSame([1], $policy::requiredEpisodes($paidOne, true));
        $both = $this->campaign($this->room('R02'));
        $both->episodes->spec001->roomId = 'spec001:R12';
        $both->episodes->spec002->activeRun = self::cityRun('C06');
        self::assertSame([1,2], $policy::requiredEpisodes($both, true));
        // Anchored in the city, the Level 1 half is earned history: only the city half is judged.
        $anchor = $this->campaign($this->room('R02'), 'spec002');
        self::assertSame([], $policy::requiredEpisodes($anchor, true));
        $anchor->episodes->spec002->activeRun = self::cityRun('C06');
        self::assertSame([2], $policy::requiredEpisodes($anchor, true));
        self::assertSame([], $policy::requiredEpisodes($this->room('R02'), false));
        $v1paid = $this->room('R12');
        self::assertSame([1], $policy::requiredEpisodes($v1paid, false));
    }

    private function levelOneOnly(string $account, string $sku): void
    {
        $this->service->database->connection()->prepare("INSERT INTO web_orders(id,account_id,sku,provider_mode,price_id,launch_generation,created_at,status,session_id,payment_intent)
            VALUES(?,?,?,'test','price_fixture',1,1,'paid',?,?)")
            ->execute([substr(hash('sha256',$sku.$account),0,32),$account,$sku,'cs_test_'.substr(md5($sku.$account),0,12),'pi_'.substr(md5($account.$sku),0,12)]);
    }

    private function minimumCampaign(): stdClass
    {
        return json_decode(file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json'));
    }

    public function testFreeCampaignWritesWorkForEveryoneAndCityBeyondC03NeedsLevelTwo(): void
    {
        $this->commercial();
        $migrations = [];
        foreach (array_values(array_filter(glob(__DIR__.'/../migrations/[0-9][0-9][0-9]_*.sql'), static fn ($f)=>!str_contains(basename($f),'_web_'))) as $i=>$file) $migrations[$i+1] = file_get_contents($file);
        $this->service->database->migrate($migrations);
        $free = $this->minimumCampaign();
        $reply = $this->write($free);
        self::assertSame(201,$reply['status'],$reply['body']);
    }

    /** A real Level 2 image with a Level 1 handover, archived run and current Hall at C11. */
    private function levelTwoImage(): stdClass
    {
        $snapshot = json_decode(file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json'));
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
        return $snapshot;
    }

    public function testCityBeyondC03NeedsLevelTwoAndLevelOneIsNotDemandedWhileAnchoredInTheCity(): void
    {
        $this->commercial();
        $migrations = [];
        foreach (array_values(array_filter(glob(__DIR__.'/../migrations/[0-9][0-9][0-9]_*.sql'), static fn ($f)=>!str_contains(basename($f),'_web_'))) as $i=>$file) $migrations[$i+1] = file_get_contents($file);
        $this->service->database->migrate($migrations);
        $image = $this->levelTwoImage();
        self::assertSame([2],\NetworkQuest\EpisodeOneSavePolicy::requiredEpisodes($image,true));
        self::assertSame('episode-access-required',T053Contract::problem($this->write($image),403)['code']);
        $this->levelOneOnly($this->player['id'],'NQ-EP01');
        self::assertSame('episode-access-required',T053Contract::problem($this->write($image),403)['code'],'Level 1 alone does not unlock the city');
        // Owner decision: Level 2 alone (Level 1 refunded or never bought) keeps a city-anchored slot saveable.
        $other = $this->service->account('3','github');
        $this->levelOneOnly($other['id'],'NQ-EP02');
        $reply = $this->write($image,account:$other);
        self::assertSame(201,$reply['status'],$reply['body']);
        $third = $this->service->account('4','github');
        $this->levelOneOnly($third['id'],'NQ-BUNDLE-EP01-EP02');
        self::assertSame(201,$this->write($image,account:$third)['status']);
    }

    private function useCampaignSchema(): void
    {
        $this->commercial();
        $migrations = [];
        foreach (array_values(array_filter(glob(__DIR__.'/../migrations/[0-9][0-9][0-9]_*.sql'), static fn ($f)=>!str_contains(basename($f),'_web_'))) as $i=>$file) $migrations[$i+1] = file_get_contents($file);
        $this->service->database->migrate($migrations);
    }

    /** The minimum example anchored in the city with no Level 1 handover: the Level 2 direct start (spec 005 T513). */
    private function directStart(): stdClass
    {
        $s = $this->minimumCampaign();
        $s->episodeId = 'spec002';
        $s->entry = 'direct';
        $s->episodes->spec002->activeRun->journal->mapRoomIds = ['spec002:C01'];
        return $s;
    }

    public function testDirectStartIsSaveableForEveryoneWithoutLevelOneAndNeverCountsLevelOneAsPaid(): void
    {
        $this->useCampaignSchema();
        $direct = $this->directStart();
        self::assertSame([],\NetworkQuest\EpisodeOneSavePolicy::requiredEpisodes($direct,true));
        self::assertTrue(\NetworkQuest\EpisodeOneSavePolicy::isFreeCampaignPhysical($direct));
        $reply = $this->write($direct);
        self::assertSame(201,$reply['status'],$reply['body']);
        $read = json_decode($this->service->request('GET','/save',$this->service->fields($this->player)+self::GENERATION)['body']);
        self::assertSame('direct',$read->snapshot->entry);
        self::assertSame('spec002',$read->snapshot->episodeId);
    }

    public function testDirectMarkerIsRejectedUnlessTheLevelOneHalfIsPristineAndTheAnchorIsTheCity(): void
    {
        $this->useCampaignSchema();
        $bad = [
            'anchored in Level 1' => fn($s) => $s->episodeId = 'spec001',
            'unknown marker' => fn($s) => $s->entry = 'skip',
            'level 1 objective' => fn($s) => $s->episodes->spec001->completedObjectiveIds = ['spec001:O01'],
            'level 1 room' => fn($s) => $s->episodes->spec001->roomId = 'spec001:R02',
            'level 1 inventory' => fn($s) => $s->player->inventory = [(object)['itemId'=>'spec001:ITEM-inspection-kit','quantity'=>1]],
            'level 1 notebook fact' => fn($s) => $s->notebook->factIds = ['spec001:FACT-power'],
            'no city map' => fn($s) => $s->episodes->spec002->activeRun->journal->mapRoomIds = [],
        ];
        $n = 0;
        foreach ($bad as $label=>$change) {
            $s = $this->directStart();
            $change($s);
            $reply = $this->write($s,self::CREATE,null,self::GENERATION);
            self::assertContains($reply['status'],[400,403,422],$label.': '.$reply['body']);
            self::assertSame([], $this->service->graph()['saves'],$label);
            $n++;
        }
        self::assertSame(7,$n);
        // The marker is additive: the very same image without it (no handover) is still not a valid city anchor.
        $plain = $this->directStart();
        unset($plain->entry);
        self::assertSame(422,$this->write($plain)['status']);
    }

    public function testDirectStartBeyondC03NeedsLevelTwoOnly(): void
    {
        $this->useCampaignSchema();
        // A deep, valid city run (Hall at C11) re-anchored as a direct start: pristine Level 1 half, no handover.
        $deep = $this->levelTwoImage();
        $min = $this->minimumCampaign();
        $deep->entry = 'direct';
        $deep->episodes->spec001 = $min->episodes->spec001;
        $deep->player = $min->player;
        $deep->notebook = $min->notebook;
        $deep->outcomeHistory = array_values(array_filter($deep->outcomeHistory, static fn ($e) => $e->episodeId === 'spec002'));
        self::assertSame([2],\NetworkQuest\EpisodeOneSavePolicy::requiredEpisodes($deep,true));
        $reply = $this->write($deep);
        self::assertSame('episode-access-required',T053Contract::problem($reply,403)['code'],$reply['body']);
        $this->levelOneOnly($this->player['id'],'NQ-EP01');
        self::assertSame(403,$this->write($deep)['status'],'Level 1 does not unlock Level 2');
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        $ok = $this->write($deep);
        self::assertSame(201,$ok['status'],$ok['body']);
    }

    /** Playing Level 1 later: the same slot re-anchored in Level 1, marker dropped, city run kept, nothing lost. */
    public function testDirectStartThatLaterPlaysLevelOneKeepsBothHalves(): void
    {
        $this->useCampaignSchema();
        $deep = $this->levelTwoImage();
        $min = $this->minimumCampaign();
        $deep->episodes->spec001 = $min->episodes->spec001;
        $deep->player = $min->player;
        $deep->notebook = $min->notebook;
        $deep->outcomeHistory = array_values(array_filter($deep->outcomeHistory, static fn ($e) => $e->episodeId === 'spec002'));
        $deep->entry = 'direct';
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        $first = $this->write($deep);
        self::assertSame(201,$first['status'],$first['body']);
        $switched = json_decode(json_encode($deep));
        unset($switched->entry);
        $switched->episodeId = 'spec001';
        self::assertSame([2],\NetworkQuest\EpisodeOneSavePolicy::requiredEpisodes($switched,true),'Level 1 half is still free, the kept city run still needs Level 2');
        $reply = $this->write($switched,self::UPDATE);
        self::assertContains($reply['status'],[200,201],$reply['body']);
        $read = json_decode($this->service->request('GET','/save',$this->service->fields($this->player)+self::GENERATION)['body']);
        self::assertSame('spec001',$read->snapshot->episodeId);
        self::assertSame($deep->episodes->spec002->activeRun->roomId,$read->snapshot->episodes->spec002->activeRun->roomId);
        self::assertObjectNotHasProperty('entry',$read->snapshot);
        // A Level 1-only owner can play Level 1 free rooms in that slot; the city half stays kept but needs Level 2 to change.
    }

    public function testOldHandoverSavesAreUnchangedByTheEntryField(): void
    {
        $this->useCampaignSchema();
        $image = $this->levelTwoImage();
        self::assertObjectNotHasProperty('entry',$image);
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        self::assertSame(201,$this->write($image)['status']);
    }

    public static function reversals(): iterable
    {
        foreach (['refunded', 'under_review', 'lost'] as $event) {
            yield "$event inline" => [$event, false];
            yield "$event multipart" => [$event, true];
        }
    }

    private function reverseCity(string $state, int $time = 1): void
    {
        $this->service->database->immediate(function(PDO $db) use ($state, $time): void {
            $order = $db->query("SELECT * FROM web_orders WHERE sku='NQ-EP02'")->fetch();
            $charge = ['id'=>'ch_Synthetic','object'=>'charge','livemode'=>false,'currency'=>'usd','amount'=>699,
                'payment_intent'=>$order['payment_intent'],'metadata'=>['app'=>'network-quest','sku'=>$order['sku'],'order'=>$order['id']]];
            if ($state === 'refunded') {
                \NetworkQuest\StripeOrders::apply($db,'charge.refunded',$charge + ['amount_refunded'=>699,'refunded'=>true]);
            } else {
                \NetworkQuest\StripeOrders::apply($db,$time === 1 ? 'charge.dispute.created' : 'charge.dispute.closed',
                    ['id'=>'dp_Synthetic','object'=>'dispute','livemode'=>false,'charge'=>$charge['id'],'status'=>$state],
                    eventTime:$time,charge:$charge);
            }
        });
    }

    /** A real two-request upload and a third request to commit it. */
    private function upload(stdClass $image, array $operation): stdClass
    {
        $bytes = json_encode($image, JSON_THROW_ON_ERROR) . str_repeat(' ', 262145);
        $manifest = (object)['bytes'=>strlen($bytes),'sha256'=>hash('sha256',$bytes)];
        foreach (str_split($bytes,192000) as $i=>$part) {
            $response = $this->service->request('PUT','/save/part',$this->service->fields($this->player)
                + self::GENERATION + $operation + ['X-Save-Part'=>(string)$i,'X-Save-Bytes'=>(string)$manifest->bytes,
                    'X-Save-Sha256'=>$manifest->sha256], '{"data":"'.base64_encode($part).'"}');
            self::assertSame(204,$response['status'],$response['body']);
        }
        return (object)['parts'=>$manifest];
    }

    #[DataProvider('reversals')]
    public function testOnlyUnchangedVerifiedCityMayTravelWithLevelOne(string $state, bool $parts): void
    {
        $this->useCampaignSchema();
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        $this->levelOneOnly($this->player['id'],'NQ-EP01-UPGRADE');
        $city = $this->levelTwoImage();
        $city->episodes->spec002->activeRun->journal->personalNotes = '01';
        $first = $parts ? $this->upload($city,self::CREATE) : $city;
        $created = $this->write($first);
        self::assertSame(201,$created['status'],$created['body']);
        $this->reverseCity($state);
        $db = $this->service->database->connection();
        self::assertSame([1=>true,2=>false],\NetworkQuest\StripeOrders::entitlements($db,$this->player['id']));
        self::assertTrue(json_decode($this->write($first)['body'])->replayed);
        self::assertSame(403,$this->write($city,self::UPDATE)['status'],'No city anchor with paid progress');

        $levelOne = json_decode(json_encode($city));
        $levelOne->episodeId = 'spec001';
        $levelOne->notebook->personalNotes = 'After switching back to Level 1';
        $levelOne->episodes->spec002 = (object)array_reverse((array)$levelOne->episodes->spec002, true);
        foreach (['active','archived'] as $target) {
            $edited = json_decode(json_encode($levelOne));
            $history = $edited->episodes->spec002;
            $run = $target === 'active' ? $history->activeRun : $history->archivedRuns[0];
            $run->journal->personalNotes = '1'; // '01' and '1' would compare equal using loose PHP equality.
            $request = $parts ? $this->upload($edited,self::UPDATE) : $edited;
            self::assertSame('episode-access-required',T053Contract::problem($this->write($request,self::UPDATE),403)['code'],$target);
        }
        $elsewhere = json_decode(json_encode($levelOne));
        $elsewhere->adventureId = '74000000-0000-4000-8000-000000000099';
        self::assertSame(403,$this->write($elsewhere,self::UPDATE + ['X-Confirm-Adventure-Replacement'=>'true'])['status']);
        $other = $this->service->account('8','github');
        $this->levelOneOnly($other['id'],'NQ-EP01');
        self::assertSame(403,$this->write($levelOne,account:$other)['status'],'Other account has no such history');
        self::assertSame(1,$db->query('SELECT revision FROM saves')->fetchColumn());
        $update = $parts ? $this->upload($levelOne,self::UPDATE) : json_decode(json_encode($levelOne));
        $kept = $this->write($update,self::UPDATE);
        self::assertSame(200,$kept['status'],$kept['body']);
        self::assertSame(2,json_decode($kept['body'])->committedRevision);
        $next = ['Idempotency-Key'=>'74000000-0000-4000-8000-000000000003'] + self::UPDATE;
        self::assertSame(412,$this->write($levelOne,$next)['status'],'Stale revision');
        $next['If-Match'] = '"save-2"';
        $next['X-Save-Mode'] = 'automatic';
        $levelOne->notebook->personalNotes = 'New Level 1 note';
        self::assertSame(409,$this->write($levelOne,$next)['status'],'Still requires autosave opt-in');
        $db->exec('UPDATE preferences SET autosave_enabled=1');
        self::assertSame(200,$this->write($levelOne,$next)['status']);
        $saved = json_decode($db->query('SELECT payload_json FROM saves')->fetchColumn());
        self::assertEquals($levelOne,$saved);
        $replayed = json_decode($this->write($update,self::UPDATE)['body']);
        self::assertTrue($replayed->replayed);
        self::assertSame(2,$replayed->committedRevision);
        self::assertSame(3,$replayed->currentSummary->revision);
        if ($state === 'under_review') {
            $this->reverseCity('won',2);
            $next['Idempotency-Key'] = '74000000-0000-4000-8000-000000000004';
            $next['If-Match'] = '"save-3"';
            self::assertSame(200,$this->write($city,$next)['status'],'Won dispute restores access');
        }
    }

    public function testKeepingCityCoversOutcomesAndKeepsBothOwnershipChecks(): void
    {
        $this->useCampaignSchema();
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        $city = $this->levelTwoImage();
        self::assertSame(201,$this->write($city)['status']);
        $this->reverseCity('refunded');
        $candidate = json_decode(json_encode($city));
        $candidate->episodeId = 'spec001';
        self::assertTrue(\NetworkQuest\EpisodeOneSavePolicy::mayKeepCity($city,$candidate));
        self::assertSame(403,$this->write($candidate,self::UPDATE)['status'],'Paid Level 1 still needs its own grant');
        $candidate->outcomeHistory = array_values(array_filter($candidate->outcomeHistory,
            static fn($row) => $row->episodeId !== 'spec002'));
        self::assertFalse(\NetworkQuest\EpisodeOneSavePolicy::mayKeepCity($city,$candidate));
    }

    public function testFreeLevelOneCanKeepButCannotStripASavedDirectCityAfterRefund(): void
    {
        $this->useCampaignSchema();
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        $direct = $this->directStart();
        $city = $direct->episodes->spec002->activeRun;
        $city->roomId = 'spec002:C04';
        $city->safePositionId = 'spec002:C04.entry';
        $city->journal->mapRoomIds = ['spec002:C01','spec002:C02','spec002:C03','spec002:C04'];
        $first = $this->write($direct);
        self::assertSame(201,$first['status'],$first['body']);
        $this->reverseCity('refunded');
        $stripped = $this->minimumCampaign();
        self::assertSame(403,$this->write($stripped,self::UPDATE)['status'],'Cannot discard the paid part under a free anchor');
        $stripped->episodes->spec002 = $direct->episodes->spec002;
        self::assertSame(200,$this->write($stripped,self::UPDATE)['status'],'Free Level 1 can retain the direct city');
    }

    public function testUnverifiedCommittedPartsCannotBeReplacedWithAStagedClaim(): void
    {
        $this->useCampaignSchema();
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        $this->levelOneOnly($this->player['id'],'NQ-EP01-UPGRADE');
        $image = $this->levelTwoImage();
        self::assertSame(201,$this->write($this->upload($image,self::CREATE))['status']);
        $this->reverseCity('lost');
        $image->episodeId = 'spec001';
        $draft = $this->upload($image,self::UPDATE);
        $db = $this->service->database->connection();
        $db->exec('DELETE FROM campaign_save_parts WHERE revision=1 AND part_index=1');
        self::assertSame(403,$this->write($draft,self::UPDATE)['status']);
        self::assertSame(1,$db->query('SELECT revision FROM saves')->fetchColumn());
        self::assertSame(1,$db->query('SELECT COUNT(*) FROM write_receipts')->fetchColumn());
    }

    public function testCommitRechecksTheSlotDigestAndHonorsARacingReceipt(): void
    {
        $this->useCampaignSchema();
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        $this->levelOneOnly($this->player['id'],'NQ-EP01-UPGRADE');
        $image = $this->levelTwoImage();
        self::assertSame(201,$this->write($image)['status']);
        $this->reverseCity('refunded');
        $image->episodeId = 'spec001';
        $db = $this->service->database->connection();
        $original = $db->query('SELECT payload_json FROM saves')->fetchColumn();
        $replaceBytes = function(string $raw) use ($db): void {
            $db->prepare('UPDATE saves SET payload_json=?,payload_hash=?')->execute([$raw,hash('sha256',$raw)]);
        };
        $write = function(callable $between) use ($image): \NetworkQuest\SaveWriteResult {
            $fixture = $this->service;
            $policies = json_decode(file_get_contents(__DIR__.'/../content/save-policy.generated.json'))->policies;
            $repo = new \NetworkQuest\SaveRepository($fixture->database,$fixture->sessions,
                new \NetworkQuest\Security($fixture->database,$fixture->origin,$fixture->config['rateKey']),
                new \NetworkQuest\SaveValidator($policies),[['saveSchemaVersion'=>2,'contentVersion'=>'2.0.0']],
                new \NetworkQuest\RecoveryAccountAccess($fixture->database,$fixture->ledger),
                phaseObserver:static function(string $phase) use ($between): void { if ($phase === 'validated') $between(); },
                campaignWrites:true,episodePolicy:new \NetworkQuest\EpisodeOneSavePolicy(1));
            $headers = $fixture->fields($this->player) + self::GENERATION + self::UPDATE;
            return $repo->write('192.0.2.53',array_map(fn($key)=>[$key,$headers[$key]],array_keys($headers)),
                json_encode($image,JSON_THROW_ON_ERROR));
        };
        $changed = json_decode($original);
        $changed->episodes->spec002->activeRun->journal->personalNotes = 'Other committed history';
        self::assertSame(403,$write(fn()=>$replaceBytes(json_encode($changed)))->status);
        $replaceBytes($original);
        $result = $write(fn()=>self::assertSame(200,$this->write($image,self::UPDATE)['status']));
        self::assertTrue($result->acknowledgement['replayed']);
        self::assertSame(2,$db->query('SELECT revision FROM saves')->fetchColumn());
    }

    public function testCityDecisionsAreLevelTwoContent(): void
    {
        $this->commercial();
        $migrations = [];
        foreach (array_values(array_filter(glob(__DIR__.'/../migrations/[0-9][0-9][0-9]_*.sql'), static fn ($f)=>!str_contains(basename($f),'_web_'))) as $i=>$file) $migrations[$i+1] = file_get_contents($file);
        $this->service->database->migrate($migrations);
        $body = json_encode(['action'=>'replay'],JSON_THROW_ON_ERROR);
        $choose = fn(array $who, string $key) => $this->service->request('POST','/city/choice',$this->service->fields($who)
            + ['Idempotency-Key'=>$key,'X-Save-Launch-Generation'=>'1'],$body);
        self::assertSame(403,$choose($this->player,'74000000-0000-4000-8000-0000000000a1')['status']);
        $this->levelOneOnly($this->player['id'],'NQ-EP01');
        self::assertSame(403,$choose($this->player,'74000000-0000-4000-8000-0000000000a2')['status'],'Level 1 does not unlock city decisions');
        $this->levelOneOnly($this->player['id'],'NQ-EP02');
        self::assertSame(422,$choose($this->player,'74000000-0000-4000-8000-0000000000a3')['status'],'an owner reaches the normal decision checks');
    }
}
