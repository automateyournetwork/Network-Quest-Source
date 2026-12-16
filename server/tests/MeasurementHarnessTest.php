<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
use NetworkQuest\Tests\Support\TestEnvironment;
use PHPUnit\Framework\TestCase;
require_once __DIR__.'/../../tools/measure-save-load.php';

final class MeasurementHarnessTest extends TestCase
{
    public function testAllRequestDurationsIncludingFailuresAffectP95(): void
    {
        $rows=[];
        for($i=0;$i<19;$i++) $rows[]=['operation'=>'save','status'=>200,'curlCode'=>0,'milliseconds'=>1.0];
        $rows[]=['operation'=>'save','status'=>503,'curlCode'=>0,'milliseconds'=>4000.0];
        $rows[]=['operation'=>'save','status'=>0,'curlCode'=>28,'milliseconds'=>10000.0];
        $result=measurementSummary($rows);
        self::assertSame(4000.0,$result['all']['p95Milliseconds']);
        self::assertSame(2,$result['failures']);
        self::assertSame(21,$result['save']['count']);
        self::assertFalse($result['localSaveTargetSatisfied']);
    }
    public function testEmptyOrInvalidEvidenceCannotPass(): void
    {
        self::assertNull(measurementSummary([])['all']['p95Milliseconds']);
        self::assertFalse(measurementSummary([])['localSaveTargetSatisfied']);
        $this->expectException(InvalidArgumentException::class);
        measurementSummary([['operation'=>'save','status'=>200,'curlCode'=>0,'milliseconds'=>-1]]);
    }
    public function testCliCannotSelectExternalStorageOrLoadTargets(): void
    {
        self::assertSame(['rounds'=>12,'intervalMs'=>1000], measurementOptions([]));
        foreach([['--url=https://example.com'],['--database=/tmp/not-owned'],['--rounds=0'],['--rounds=101'],['--interval-ms=-1']] as $args) {
            try { measurementOptions($args); self::fail('Invalid profile accepted'); }
            catch(InvalidArgumentException) { self::assertTrue(true); }
        }
    }
    public function testNativeTwentySessionHarnessKeepsCsrfAndCertificateFailuresAndCleansUp(): void
    {
        $events=[];
        $result=runSaveMeasurement(['rounds'=>1,'intervalMs'=>0],static function(array $row) use (&$events): void { $events[]=$row; },true,1);
        self::assertCount(40,$result['samples']);
        self::assertSame(20,$result['profile']['sessions']);
        self::assertTrue($result['summary']['ownedStorageRemoved']);
        $bad=array_values(array_filter($result['samples'],static fn(array $row): bool=>$row['round']===0&&$row['session']===1));
        self::assertSame(403,$bad[0]['status']);
        $untrusted=array_values(array_filter($result['samples'],static fn(array $row): bool=>$row['round']===0&&$row['session']===2));
        self::assertSame(0,$untrusted[0]['status']); self::assertSame(60,$untrusted[0]['curlCode']); // libcurl peer verification failure
        self::assertSame(2,$result['summary']['allIncludingInitial']['failures']);
        self::assertFalse($result['summary']['allIncludingInitial']['localSaveTargetSatisfied']);
        self::assertSame('cleanup',$events[count($events)-2]['type']);
        self::assertSame('summary',$events[count($events)-1]['type']);
    }
    public function testNativePositiveControlCreatesAndReplacesAllTwentySlotsWithValidatedResponses(): void
    {
        // Protocol control serializes twenty distinct sessions. The separate
        // twenty-way trial retains real contention rather than demanding zero.
        $result=runSaveMeasurement(['rounds'=>4,'intervalMs'=>0],null,false,1);
        self::assertCount(100,$result['samples']);
        self::assertSame(0,$result['summary']['allIncludingInitial']['failures'],json_encode($result['summary']['failedSamples'],JSON_THROW_ON_ERROR));
        $initial=array_values(array_filter($result['samples'],static fn(array $r): bool=>$r['round']===-1));
        self::assertCount(20,$initial);
        foreach($initial as $row) { self::assertSame(201,$row['status']); self::assertSame(1,$row['confirmedRevision']); self::assertFalse($row['invalidResponse']); }
        $replacements=array_values(array_filter($result['samples'],static fn(array $r): bool=>$r['round']>=0&&$r['operation']==='save'));
        self::assertCount(20,$replacements);
        foreach($replacements as $row) { self::assertSame(200,$row['status']); self::assertSame(2,$row['confirmedRevision']); self::assertFalse($row['invalidResponse']); }
        self::assertFalse(measurementSuccessful(['operation'=>'save','status'=>200,'curlCode'=>0,'invalidResponse'=>true]));
        self::assertFalse(measurementSuccessful(['operation'=>'read','status'=>201,'curlCode'=>0]));
    }
    public function testConcurrentTwentySessionTrialRetainsEveryOutcome(): void
    {
        $result=runSaveMeasurement(['rounds'=>1,'intervalMs'=>0]);
        self::assertSame(20,$result['profile']['maxInFlight']); self::assertCount(40,$result['samples']);
        foreach($result['samples'] as $row) {
            self::assertContains($row['status'],[200,201,404,503]); self::assertSame(0,$row['curlCode']);
            self::assertFalse($row['invalidResponse']); self::assertGreaterThanOrEqual(0,$row['milliseconds']);
        }
        $failed=array_values(array_filter($result['samples'],static fn(array $r): bool=>!in_array($r['status'],[200,201],true)));
        self::assertSame(count($failed),$result['summary']['allIncludingInitial']['failures']);
        self::assertSame($failed,$result['summary']['failedSamples']);
        self::assertSame(40,$result['summary']['allIncludingInitial']['all']['count']);
    }
    public function testInterruptedNativeRunEmitsFailureAndVerifiedCleanup(): void
    {
        $process=proc_open([PHP_BINARY,'-d','auto_prepend_file=','-d','auto_append_file=',__DIR__.'/../../tools/measure-save-load.php','--rounds=100','--interval-ms=5000'],
            [0=>['file','/dev/null','r'],1=>['pipe','w'],2=>['file','/dev/null','w']],$pipes,dirname(__DIR__,2),
            ['LANG'=>'C','LC_ALL'=>'C','NQ_TEST_NODE_BIN'=>TestEnvironment::nodeBinary()]);
        self::assertIsResource($process); stream_set_timeout($pipes[1],10);
        try {
            $profile=json_decode(fgets($pipes[1]),true,512,JSON_THROW_ON_ERROR); self::assertSame('profile',$profile['type']);
            proc_terminate($process,SIGTERM);
            $events=[]; while(($line=fgets($pipes[1]))!==false) $events[]=json_decode($line,true,512,JSON_THROW_ON_ERROR);
            $cleanup=array_values(array_filter($events,static fn(array $row): bool=>$row['type']==='cleanup'));
            self::assertCount(1,$cleanup); self::assertTrue($cleanup[0]['ownedStorageRemoved']);
            self::assertCount(1,array_filter($events,static fn(array $row): bool=>$row['type']==='harness-error'&&isset($row['class'])));
        } finally {
            if(proc_get_status($process)['running']) proc_terminate($process,SIGKILL);
            fclose($pipes[1]); proc_close($process);
        }
    }
    public function testCampaignOptionIsOptInAndSpec001DefaultsAreUnchanged(): void
    {
        self::assertSame(['rounds'=>12,'intervalMs'=>1000],measurementOptions([]));
        self::assertSame(['rounds'=>5,'intervalMs'=>1000,'campaign'=>true],measurementOptions(['--campaign']));
        self::assertSame(['rounds'=>2,'intervalMs'=>0,'campaign'=>true],measurementOptions(['--campaign','--rounds=2','--interval-ms=0']));
        foreach([['--campaign=1'],['--campaign','--rounds=101'],['--campaign','--database=/tmp/x']] as $args) {
            try { measurementOptions($args); self::fail('Invalid campaign profile accepted'); }
            catch(InvalidArgumentException) { self::assertTrue(true); }
        }
    }
    public function testCampaignStatisticsKeepSlowFailuresAndRejectInvalidDurations(): void
    {
        $stats=campaignStats(array_merge(array_fill(0,19,10.0),[2500.0]));
        self::assertSame(20,$stats['count']); self::assertSame(10.0,$stats['p95Milliseconds']); self::assertSame(2500.0,$stats['maxMilliseconds']);
        self::assertSame(2500.0,campaignStats(array_merge(array_fill(0,18,10.0),[2500.0,2500.0]))['p95Milliseconds']);
        self::assertNull(campaignStats([])['p95Milliseconds']);
        $this->expectException(InvalidArgumentException::class);
        campaignStats([-1.0]);
    }
    public function testCampaignClassificationSeparatesDesignedConflictsFromErrors(): void
    {
        self::assertSame('ok',campaignClassify('stage',204,0,null,false));
        self::assertSame('ok',campaignClassify('commit',201,0,null,false));
        self::assertSame('error',campaignClassify('commit',204,0,null,false));
        self::assertSame('conflict',campaignClassify('commit',412,0,'save-conflict',false));
        self::assertSame('conflict',campaignClassify('commit',409,0,'parts-required',false));
        self::assertSame('error',campaignClassify('commit',400,0,'invalid-request',false),'A 400 is an error unless a rival session exists');
        self::assertSame('conflict',campaignClassify('commit',400,0,'invalid-request',false,true));
        self::assertSame('error',campaignClassify('read-summary',400,0,'invalid-request',false,true));
        foreach([[503,0],[429,0],[0,28],[200,0]] as [$status,$curl]) self::assertSame('error',campaignClassify('stage',$status,$curl,null,$status===200));
    }
    public function testCampaignTargetFailsOnErrorsUnrecoveredSavesAndSlowP95(): void
    {
        $sample=static fn(string $label,float $ms,string $class='ok',int $status=200): array=>['phase'=>'mixed','label'=>$label,'status'=>$status,'class'=>$class,'milliseconds'=>$ms];
        $save=static fn(float $ms,string $outcome='ok',int $tries=1): array=>['kind'=>'save','role'=>'w','phase'=>'mixed','parts'=>true,'outcome'=>$outcome,'tries'=>$tries,'milliseconds'=>$ms];
        $good=campaignSummarize([$sample('commit',50.0)],[$save(100.0),$save(200.0)],[],[])['target'];
        self::assertTrue($good['localSaveTargetSatisfied']);
        self::assertFalse(campaignSummarize([$sample('commit',50.0)],[$save(100.0),$save(2100.0)],[],[])['target']['localSaveTargetSatisfied']);
        self::assertFalse(campaignSummarize([$sample('commit',50.0)],[$save(100.0),$save(100.0,'failed',4)],[],[])['target']['localSaveTargetSatisfied']);
        self::assertFalse(campaignSummarize([$sample('commit',50.0,'error',503)],[$save(100.0)],[],[])['target']['localSaveTargetSatisfied']);
        self::assertFalse(campaignSummarize([],[],[],[])['target']['localSaveTargetSatisfied']);
    }
    public function testCampaignContentionReportsMeasuredProbeWaitAndAttributionLimits(): void
    {
        $result=campaignContention([['method'=>'PUT','route'=>'/x/save','status'=>503,'serviceMs'=>251.0],['method'=>'GET','route'=>'/x/save','status'=>200,'serviceMs'=>3.0]],
            [['waitMs'=>0.01,'busy'=>false],['waitMs'=>120.0,'busy'=>false],['waitMs'=>250.5,'busy'=>true]],[['status'=>503]]);
        self::assertSame(3,$result['probe']['samples']); self::assertSame(1,$result['probe']['busyFailures']);
        self::assertSame(2,$result['probe']['waitedOver100ms']); self::assertSame(1,$result['probe']['waitedOver250msTimeout']);
        self::assertSame(1,$result['http503']['client']); self::assertSame(1,$result['http503']['service']);
        self::assertSame(251.0,$result['http503']['serviceMsOf503']['maxMilliseconds']);
        self::assertStringContainsString('does not name the cause',$result['http503']['note']);
    }
    public function testCampaignProfileDrivesTwentyIsolatedSessionsThroughBoundedPartsAndCleansUp(): void
    {
        $events=[];
        $result=runCampaignMeasurement(['rounds'=>1,'intervalMs'=>0,'campaign'=>true],static function(array $row) use (&$events): void { $events[]=$row; });
        $profile=$result['profile'];
        self::assertSame(20,$profile['sessions']); self::assertSame(262739,$profile['bodies']['parts-262739']['bytes']);
        self::assertSame(14,$profile['bodies']['parts-262739']['sessions']); self::assertSame(6,$profile['bodies']['inline-v2-story']['sessions']);
        self::assertStringContainsString('LOCAL ISOLATED',$profile['scope']);
        $summary=$result['summary'];
        self::assertFalse($summary['stagingAcceptance']); self::assertSame('NOT RUN',$summary['liveHostRun']);
        self::assertTrue($summary['integrity']['allRevisionsAgree']); self::assertTrue($summary['integrity']['allPartDigestsMatch']);
        self::assertSame(0,$summary['logicalFailures'],json_encode($summary['failedLogicalOperations'],JSON_THROW_ON_ERROR));
        self::assertSame(0,$summary['httpErrors'],json_encode($summary['errorSamples'],JSON_THROW_ON_ERROR));
        self::assertGreaterThanOrEqual(20,$summary['peakInFlightRequests']['seed']);
        // Seed is twenty first saves at revision one; the 14 large ones must be stored as bounded parts (two 192,000-byte slices).
        $partsSessions=array_filter($summary['integrity']['perSession'],static fn(array $r): bool=>$r['storedAsParts']);
        self::assertCount(15,$partsSessions); // 14 measured sessions plus the control account
        foreach($partsSessions as $row) { self::assertSame(2,$row['partRows']); self::assertSame(1,$row['partRevisions']); }
        // Write conflicts only where a rival session writes the same revision. A restore may also lose its pinned revision to that account's own save.
        foreach($result['samples'] as $row) if($row['class']==='conflict'&&$row['label']!=='read-part') self::assertContains($row['session'],[1,5,9,13,17]);
        // No identity, cookie, token or payload leaves the harness.
        $encoded=json_encode($events,JSON_THROW_ON_ERROR);
        self::assertStringNotContainsString('Cookie',$encoded); self::assertStringNotContainsString('csrf',strtolower($encoded));
        $cleanup=array_values(array_filter($events,static fn(array $r): bool=>$r['type']==='cleanup'));
        self::assertCount(1,$cleanup); self::assertTrue($cleanup[0]['ownedStorageRemoved']);
        self::assertSame('summary',$events[count($events)-1]['type']);
    }
}
