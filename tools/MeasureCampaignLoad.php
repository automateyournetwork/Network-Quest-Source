<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// IC-T153 campaign profile for tools/measure-save-load.php (--campaign). LOCAL ISOLATED evidence only: private
// synthetic accounts, a newly created SQLite database, a loopback PHP/TLS server. Never a host or staging benchmark.

const CAMPAIGN_PART_BYTES = 192000;
const CAMPAIGN_INLINE_LIMIT = 262144;

/** Nearest-rank statistics that keep slow failures. */
function campaignStats(array $values): array
{
    foreach($values as $v) if(!is_int($v)&&!is_float($v)||!is_finite((float)$v)||$v<0) throw new InvalidArgumentException('Invalid duration.');
    sort($values,SORT_NUMERIC); $n=count($values);
    $at=static fn(float $q): ?float=>$n?(float)$values[max(0,(int)ceil($n*$q)-1)]:null;
    return ['count'=>$n,'p50Milliseconds'=>$at(0.5),'p95Milliseconds'=>$at(0.95),'maxMilliseconds'=>$n?(float)$values[$n-1]:null];
}

/** Classifies one HTTP step. Conflicts are the designed optimistic-concurrency outcome; errors are everything else. */
function campaignClassify(string $label, int $status, int $curlCode, ?string $code, bool $invalid, bool $raced = false): string
{
    if($curlCode===0&&!$invalid) {
        $ok=match($label){'stage'=>[204],'commit','inline-save'=>[200,201],default=>[200]};
        if(in_array($status,$ok,true)) return 'ok';
        if(in_array($status,[409,412],true)) return 'conflict';
        // Two sessions of one account staging different drafts for the same next revision disturb each other's rows,
        // so a part or the confirming commit is refused as an invalid request. Only counted as a conflict where a rival session exists.
        if($raced&&$status===400&&$code==='invalid-request'&&in_array($label,['stage','commit'],true)) return 'conflict';
    }
    return 'error';
}

/** Bodies come from the pinned Node generator so the 262,739-byte campaign is the real migrated v1 ceiling save. */
function campaignBodies(): array
{
    $root=dirname(__DIR__);
    $process=proc_open([campaignNode(),$root.'/tools/measurement/campaign-save-bodies.mjs'],[0=>['file','/dev/null','r'],1=>['pipe','w'],2=>['file','/dev/null','w']],$pipes,$root,['LANG'=>'C','LC_ALL'=>'C']);
    if(!is_resource($process)) throw new RuntimeException('Campaign body generator unavailable.');
    $out=stream_get_contents($pipes[1]); fclose($pipes[1]);
    if(proc_close($process)!==0) throw new RuntimeException('Campaign body generator failed.');
    $data=json_decode($out,true,16,JSON_THROW_ON_ERROR);
    if(strlen($data['ceiling'])!==262739||$data['v1CeilingBytes']!==262144) throw new RuntimeException('Campaign ceiling body is not the measured 262,739-byte migration.');
    return ['ceiling'=>$data['ceiling'],'story'=>$data['story']];
}
function campaignNode(): string { return \NetworkQuest\Tests\Support\TestEnvironment::nodeBinary(); }

/** EW-T060. Build one synthetic v3 body at a time, outside the timed section.
 * No service bootstrap or authorization. Existing --campaign still uses v2. */
function wildernessCampaignBody(string $profile, string $node = 'node'): string
{
    $root = dirname(__DIR__);
    $process = proc_open(
        [$node, __DIR__ . '/measurement/wilderness-save-bodies.mjs', $profile],
        [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']],
        $pipes, $root, ['LANG' => 'C', 'LC_ALL' => 'C', 'PATH' => getenv('PATH') ?: '']
    );
    if (!is_resource($process)) throw new RuntimeException('Wilderness body generator unavailable.');
    $body = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    if (proc_close($process) !== 0 || !$body || !str_ends_with($body, '}')) {
        throw new RuntimeException('Wilderness body generation failed. Check the profile and pinned Node binary.');
    }
    return $body;
}

function campaignSpec(stdClass $c,int $a,string $cookieKind,string $label,string $method,string $route,array $headers,string $body=''): array
{
    $auth=$c->auth[$a];
    $base=['Origin: '.$c->origin,'Cookie: '.$auth[$cookieKind],'X-CSRF-Token: '.$auth[$cookieKind==='cookie'?'csrf':'rivalCsrf'],'Content-Type: application/json'];
    return ['label'=>$label,'method'=>$method,'route'=>$route,'headers'=>array_merge($base,$headers),'body'=>$body,'account'=>$a];
}
function campaignKey(stdClass $c): string { $n=++$c->keyCounter; return sprintf('59300000-%04x-4000-8000-%012x',intdiv($n,0x1000000)&0xffff,$n); }

/** One logical save, optionally against a second session on the same account, with bounded conflict retries. */
function campaignSaveFlow(stdClass $c,int $a,string $role,int $round): Generator
{
    $rival=$role==='x'; $cookie=$rival?'rivalCookie':'cookie';
    $body=$c->auth[$a]['body'].($rival?' ':''); $bytes=strlen($body); $sha=hash('sha256',$body); $parts=$bytes>CAMPAIGN_INLINE_LIMIT;
    $attempts=[]; $outcome='failed'; $revision=null;
    for($attempt=1;$attempt<=4;$attempt++) {
        if($attempt===1) $expected=$c->auth[$a]['revision'];
        else {
            $r=yield campaignSpec($c,$a,$cookie,'read-summary','GET','save',[]);
            if($r['class']!=='ok') { $attempts[]=['attempt'=>$attempt,'step'=>'read-summary','status'=>$r['status'],'class'=>$r['class'],'code'=>$r['code']]; if($r['status']===429) break; yield ['wait'=>100]; continue; }
            $expected=$r['data']['summary']['revision'];
        }
        $condition=$expected===0?'If-None-Match: *':'If-Match: "save-'.$expected.'"';
        $failed=null;
        if($parts) {
            $count=intdiv($bytes-1,CAMPAIGN_PART_BYTES)+1;
            for($i=0;$i<$count;$i++) {
                $slice=substr($body,$i*CAMPAIGN_PART_BYTES,CAMPAIGN_PART_BYTES);
                $r=yield campaignSpec($c,$a,$cookie,'stage','PUT','save/part',[$condition,'X-Save-Part: '.$i,'X-Save-Bytes: '.$bytes,'X-Save-Sha256: '.$sha],'{"data":"'.base64_encode($slice).'"}')+['attempt'=>$attempt];
                if($r['class']!=='ok') { $failed=['step'=>'stage','part'=>$i]+$r; break; }
            }
            if($failed===null) {
                $key=campaignKey($c);
                $r=yield campaignSpec($c,$a,$cookie,'commit','PUT','save',[$condition,'Idempotency-Key: '.$key,'X-Save-Mode: manual'],'{"parts":{"bytes":'.$bytes.',"sha256":"'.$sha.'"}}')+['attempt'=>$attempt,'expectCommit'=>[$expected,$key]];
                if($r['class']!=='ok') $failed=['step'=>'commit']+$r;
            }
        } else {
            $key=campaignKey($c);
            $r=yield campaignSpec($c,$a,$cookie,'inline-save','PUT','save',[$condition,'Idempotency-Key: '.$key,'X-Save-Mode: manual'],$body)+['attempt'=>$attempt,'expectCommit'=>[$expected,$key]];
            if($r['class']!=='ok') $failed=['step'=>'inline-save']+$r;
        }
        if($failed===null) { $outcome='ok'; $revision=$r['data']['committedRevision']; $c->auth[$a]['revision']=max($c->auth[$a]['revision'],$revision); break; }
        $attempts[]=['attempt'=>$attempt,'step'=>$failed['step'],'status'=>$failed['status'],'class'=>$failed['class'],'code'=>$failed['code']];
        if($failed['status']===429||$failed['class']==='error'&&$failed['curlCode']!==0) break;
        if($failed['status']===503) yield ['wait'=>100];
        elseif($failed['class']==='conflict'&&$failed['status']===400) yield ['wait'=>150*$attempt];
    }
    return ['kind'=>'save','role'=>$role,'account'=>$a+1,'round'=>$round,'bytes'=>$bytes,'parts'=>$parts,'outcome'=>$outcome,
        'tries'=>count($attempts)+($outcome==='ok'?1:0),'failedAttempts'=>$attempts,'committedRevision'=>$revision];
}

/** A restore: summary, then every part pinned to the observed revision, checked against the manifest digest. */
function campaignRestoreFlow(stdClass $c,int $a,int $round): Generator
{
    $attempts=[]; $outcome='failed'; $bytes=0;
    for($attempt=1;$attempt<=3;$attempt++) {
        $r=yield campaignSpec($c,$a,'cookie','read-summary','GET','save',[]);
        if($r['class']!=='ok') { $attempts[]=['attempt'=>$attempt,'step'=>'read-summary','status'=>$r['status'],'class'=>$r['class'],'code'=>$r['code']]; if($r['status']===429) break; continue; }
        if(isset($r['data']['snapshot'])) {
            $valid=$r['data']['snapshot']==json_decode($c->auth[$a]['body'],true,512,JSON_THROW_ON_ERROR);
            if($valid) { $outcome='ok'; $bytes=strlen($c->auth[$a]['body']); break; }
            $attempts[]=['attempt'=>$attempt,'step'=>'verify','status'=>200,'class'=>'error','code'=>'inline-mismatch']; continue;
        }
        $manifest=$r['data']['parts']; $etag=$r['data']['summary']['etag']; $count=intdiv($manifest['bytes']-1,CAMPAIGN_PART_BYTES)+1; $image=''; $failed=null;
        for($i=0;$i<$count;$i++) {
            $p=yield campaignSpec($c,$a,'cookie','read-part','GET','save/part',['If-Match: '.$etag,'X-Save-Part: '.$i])+['attempt'=>$attempt];
            if($p['class']!=='ok') { $failed=$p; break; }
            $image.=base64_decode($p['data']['data'],true);
        }
        if($failed!==null) { $attempts[]=['attempt'=>$attempt,'step'=>'read-part','status'=>$failed['status'],'class'=>$failed['class'],'code'=>$failed['code']]; continue; }
        if(strlen($image)===$manifest['bytes']&&hash('sha256',$image)===$manifest['sha256']&&in_array($manifest['sha256'],$c->auth[$a]['hashes'],true)) { $outcome='ok'; $bytes=strlen($image); break; }
        $attempts[]=['attempt'=>$attempt,'step'=>'verify','status'=>200,'class'=>'error','code'=>'restore-mismatch'];
    }
    return ['kind'=>'restore','account'=>$a+1,'round'=>$round,'bytes'=>$bytes,'outcome'=>$outcome,'tries'=>count($attempts)+($outcome==='ok'?1:0),'failedAttempts'=>$attempts];
}

function campaignMiscFlow(stdClass $c,int $a,int $round): Generator
{
    $s=yield campaignSpec($c,$a,'cookie','session','GET','session',[]);
    $p=yield campaignSpec($c,$a,'cookie','preferences','PATCH','preferences',['If-Match: "prefs-'.$c->auth[$a]['prefs'].'"'],'{"captions":true}');
    if($p['class']==='ok') $c->auth[$a]['prefs']=$p['data']['revision'];
    return ['kind'=>'misc','account'=>$a+1,'round'=>$round,'outcome'=>$s['class']==='ok'&&$p['class']==='ok'?'ok':'failed','failedAttempts'=>[]];
}

/** Runs every flow concurrently through curl_multi; each flow owns one keep-alive handle per lane. */
function campaignRunFlows(stdClass $c,array $flows,string $phase,int $round,float $zero,callable $emit): array
{
    $multi=curl_multi_init(); $active=[]; $waiting=[]; $results=[]; $state=[];
    $step=function(int|string $fid,?array $send,bool $first) use (&$state,&$active,&$waiting,&$results,$multi,$c,$phase,$round,$zero): void {
        $f=&$state[$fid]; $gen=$f['gen'];
        $spec=$first?$gen->current():$gen->send($send);
        if(!$gen->valid()) { $r=$gen->getReturn(); $r['phase']=$phase; $r['startMs']=$f['startMs']; $r['endMs']=(hrtime(true)-$zero)/1e6; $r['milliseconds']=$r['endMs']-$r['startMs']; $results[$fid]=$r; return; }
        if(isset($spec['wait'])) { $waiting[$fid]=hrtime(true)+$spec['wait']*1e6; return; }
        $handle=$f['handle'];
        curl_setopt_array($handle,[CURLOPT_URL=>$c->origin.\NetworkQuest\Router::API_BASE.'/'.$spec['route'],CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,
            CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_CAINFO=>$c->ca,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_HTTP_VERSION=>CURL_HTTP_VERSION_1_1,
            CURLOPT_PROXY=>'',CURLOPT_TIMEOUT_MS=>10000,CURLOPT_CUSTOMREQUEST=>$spec['method'],CURLOPT_POSTFIELDS=>$spec['body'],CURLOPT_HTTPHEADER=>$spec['headers']]);
        curl_multi_add_handle($multi,$handle);
        $active[spl_object_id($handle)]=['fid'=>$fid,'spec'=>$spec,'startMs'=>(hrtime(true)-$zero)/1e6];
    };
    foreach($flows as $fid=>$flow) { $state[$fid]=['gen'=>$flow['gen'],'handle'=>($c->handle)($flow['lane']),'startMs'=>(hrtime(true)-$zero)/1e6,'lane'=>$flow['lane']]; $step($fid,null,true); }
    $peak=count($active);
    try {
        while($active||$waiting) {
            foreach($waiting as $fid=>$due) if(hrtime(true)>=$due) { unset($waiting[$fid]); $step($fid,null,false); }
            $status=curl_multi_exec($multi,$running); if($status!==CURLM_OK) throw new RuntimeException('curl_multi failed.');
            $peak=max($peak,count($active));
            while(($message=curl_multi_info_read($multi))!==false) {
                $handle=$message['handle']; $id=spl_object_id($handle); $a=$active[$id]; unset($active[$id]); $spec=$a['spec'];
                $raw=curl_multi_getcontent($handle); $data=json_decode(is_string($raw)?$raw:'',true); curl_multi_remove_handle($multi,$handle);
                $httpStatus=curl_getinfo($handle,CURLINFO_RESPONSE_CODE); $code=is_array($data)&&is_string($data['code']??null)?$data['code']:null;
                $invalid=false;
                if($message['result']===0&&in_array($httpStatus,[200,201,204],true)) {
                    $invalid=!match($spec['label']){
                        'stage'=>true,
                        'commit','inline-save'=>is_array($data)&&($data['committedRevision']??null)===$spec['expectCommit'][0]+1&&($data['requestId']??null)===$spec['expectCommit'][1]
                            &&$httpStatus===($spec['expectCommit'][0]===0?201:200),
                        'read-summary'=>is_array($data)&&isset($data['summary']['revision']),
                        'read-part'=>is_array($data)&&is_string($data['data']??null),
                        'session'=>is_array($data)&&($data['state']??null)==='authenticated',
                        'preferences'=>is_array($data)&&($data['values']['captions']??null)===true,
                    };
                }
                $class=campaignClassify($spec['label'],$httpStatus,$message['result'],$code,$invalid,in_array($spec['account'],$c->raced,true));
                $row=['phase'=>$phase,'round'=>$round,'session'=>$spec['account']+1,'lane'=>$state[$a['fid']]['lane'],'label'=>$spec['label'],'attempt'=>$spec['attempt']??1,
                    'status'=>$httpStatus,'curlCode'=>$message['result'],'class'=>$class,'problemCode'=>$code,'milliseconds'=>curl_getinfo($handle,CURLINFO_TOTAL_TIME)*1000,
                    'connectMs'=>curl_getinfo($handle,CURLINFO_CONNECT_TIME)*1000,'firstByteMs'=>curl_getinfo($handle,CURLINFO_STARTTRANSFER_TIME)*1000,
                    'startMs'=>$a['startMs'],'endMs'=>(hrtime(true)-$zero)/1e6,'requestBytes'=>curl_getinfo($handle,CURLINFO_REQUEST_SIZE),'responseBytes'=>curl_getinfo($handle,CURLINFO_SIZE_DOWNLOAD_T)];
                $emit(['type'=>'sample']+$row);
                $step($a['fid'],$row+['code'=>$code,'data'=>$data],false);
            }
            if(($active||$waiting)&&curl_multi_select($multi,0.05)===-1) usleep(1000);
        }
    } finally {
        foreach($active as $id=>$a) { /* handles are owned by the context; removal only */ }
        curl_multi_close($multi);
    }
    $results['peakInFlight']=$peak; return $results;
}

function campaignSummarize(array $samples,array $ops,array $service,array $probe): array
{
    $byLabel=[]; foreach($samples as $s) $byLabel[$s['label']][]=$s;
    $requests=[]; foreach($byLabel as $label=>$rows) {
        $requests[$label]=campaignStats(array_column($rows,'milliseconds'))+['statusCounts'=>array_count_values(array_map(static fn($r)=>(string)$r['status'],$rows)),
            'conflicts'=>count(array_filter($rows,static fn($r)=>$r['class']==='conflict')),'errors'=>count(array_filter($rows,static fn($r)=>$r['class']==='error'))];
    }
    $saves=array_values(array_filter($ops,static fn($o)=>$o['kind']==='save'));
    $okSaves=array_values(array_filter($saves,static fn($o)=>$o['outcome']==='ok'));
    $first=array_values(array_filter($okSaves,static fn($o)=>$o['tries']===1));
    $d=static fn(array $rows): array=>campaignStats(array_column($rows,'milliseconds'));
    $classOf=static fn(array $o): string=>$o['parts']?'parts-262739':'inline-v2-story';
    $bySize=[]; foreach(['parts-262739','inline-v2-story'] as $k) $bySize[$k]=$d(array_values(array_filter($okSaves,static fn($o)=>$classOf($o)===$k)));
    $restores=array_values(array_filter($ops,static fn($o)=>$o['kind']==='restore'));
    $failedLogical=array_values(array_filter($ops,static fn($o)=>$o['outcome']!=='ok'));
    $errorSamples=array_values(array_filter($samples,static fn($s)=>$s['class']==='error'));
    $conflictSamples=array_filter($samples,static fn($s)=>$s['class']==='conflict');
    $retries=array_sum(array_map(static fn($o)=>max(0,$o['tries']-1),$saves));
    $p95Retry=$d($okSaves)['p95Milliseconds']; $p95First=$d($first)['p95Milliseconds'];
    $service503=array_values(array_filter($service,static fn($r)=>$r['status']===503));
    return ['logicalSave'=>['attempted'=>count($saves),'succeeded'=>count($okSaves),'succeededFirstTry'=>count($first),'retriesIssued'=>$retries,
            'includingRetries'=>$d($okSaves),'firstAttemptOnly'=>$d($first),'bySize'=>$bySize,
            'rival'=>$d(array_values(array_filter($okSaves,static fn($o)=>$o['role']==='x'))),'seed'=>$d(array_values(array_filter($okSaves,static fn($o)=>$o['phase']==='seed'))),
            'mixedRounds'=>$d(array_values(array_filter($okSaves,static fn($o)=>$o['phase']==='mixed')))],
        'logicalRestore'=>['attempted'=>count($restores),'succeeded'=>count(array_filter($restores,static fn($o)=>$o['outcome']==='ok')),'duration'=>$d(array_values(array_filter($restores,static fn($o)=>$o['outcome']==='ok')))],
        'requestsByOperation'=>$requests,'httpStatusCounts'=>array_count_values(array_map(static fn($s)=>(string)$s['status'],$samples)),
        'httpErrors'=>count($errorSamples),'httpConflicts'=>count($conflictSamples),'logicalFailures'=>count($failedLogical),
        'errorSamples'=>array_slice($errorSamples,0,50),'failedLogicalOperations'=>$failedLogical,
        'lockContention'=>campaignContention($service,$probe,$samples),
        'target'=>['milliseconds'=>2000,'p95IncludingRetriesMilliseconds'=>$p95Retry,'p95FirstAttemptMilliseconds'=>$p95First,
            'p95PerSaveRequestMilliseconds'=>campaignStats(array_column(array_filter($samples,static fn($s)=>in_array($s['label'],['stage','commit','inline-save'],true)),'milliseconds'))['p95Milliseconds'],
            'latencyBelowTarget'=>$p95Retry!==null&&$p95Retry<2000,
            'localSaveTargetSatisfied'=>$p95Retry!==null&&$p95Retry<2000&&count($failedLogical)===0&&count($errorSamples)===0,
            'basis'=>'IC-PERF: controlled save p95 <2 s for 20 concurrent sessions. A save is one logical campaign save (all parts plus the confirming commit, or one inline PUT), measured from first request to final acknowledgement. All logical saves count including conflict retries; any HTTP error or unrecovered logical failure fails the local judgment.']];
}

function campaignContention(array $service,array $probe,array $samples): array
{
    $wait=array_column($probe,'waitMs'); $busy=count(array_filter($probe,static fn($r)=>$r['busy']));
    $s503=array_filter($samples,static fn($s)=>$s['status']===503); $svc503=array_values(array_filter($service,static fn($r)=>$r['status']===503));
    $byRoute=[]; foreach($service as $r) $byRoute[$r['method'].' '.$r['route']][]=$r['serviceMs'];
    $routes=[]; foreach($byRoute as $k=>$v) $routes[$k]=campaignStats($v);
    return ['probe'=>['description'=>'A forked process on its own SQLite connection (busy_timeout 250 ms, same policy as the service) repeatedly ran BEGIN IMMEDIATE then ROLLBACK, timing the lock acquisition a competing writer would experience. This is measured lock wait from outside; it does not time locks inside service requests.',
            'samples'=>count($probe),'busyFailures'=>$busy,'busyRate'=>count($probe)?$busy/count($probe):null,'waitMs'=>$wait?campaignStats($wait):null,
            'waitedOver1ms'=>count(array_filter($wait,static fn($w)=>$w>1.0)),'waitedOver100ms'=>count(array_filter($wait,static fn($w)=>$w>100.0)),'waitedOver250msTimeout'=>count(array_filter($wait,static fn($w)=>$w>=250.0))],
        'serviceRequests'=>['count'=>count($service),'statusCounts'=>array_count_values(array_map(static fn($r)=>(string)$r['status'],$service)),'serviceMsByRoute'=>$routes],
        'http503'=>['client'=>count($s503),'service'=>count($svc503),'serviceMsOf503'=>$svc503?campaignStats(array_column($svc503,'serviceMs')):null,
            'note'=>'A 503 is the fixed public mapping for SQLITE_BUSY and also for the external recovery-barrier timeout (750 ms) and other unavailable states; the response does not name the cause. Attribution rests on the probe wait data and on the 503 service times (about 250 ms points to SQLite busy_timeout; about 750 ms to the barrier).']];
}

/** Forked lock probe: its own connection, the service's 250 ms busy policy, no writes. Stops itself without running parent destructors. */
function campaignStartProbe(string $databasePath,string $logPath): int
{
    $pid=pcntl_fork(); if($pid<0) throw new RuntimeException('Probe fork failed.');
    if($pid>0) return $pid;
    $stop=false; pcntl_async_signals(true); pcntl_signal(SIGTERM,static function() use (&$stop): void { $stop=true; });
    try {
        $pdo=new PDO('sqlite:'.$databasePath,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]); $pdo->exec('PRAGMA busy_timeout = 250');
        $log=fopen($logPath,'ab');
        while(!$stop) {
            $t=hrtime(true); $busy=false;
            try { $pdo->exec('BEGIN IMMEDIATE'); } catch(PDOException) { $busy=true; }
            $wait=(hrtime(true)-$t)/1e6;
            if(!$busy) $pdo->exec('ROLLBACK');
            fwrite($log,json_encode(['epochMs'=>microtime(true)*1000,'waitMs'=>$wait,'busy'=>$busy])."\n"); fflush($log);
            usleep(5000);
        }
    } catch(Throwable) {}
    posix_kill(posix_getpid(),SIGKILL); exit(0);
}

function campaignReadNdjson(string $path): array
{
    $rows=[]; if(!is_file($path)) return $rows;
    foreach(file($path,FILE_IGNORE_NEW_LINES|FILE_SKIP_EMPTY_LINES) as $line) { $r=json_decode($line,true); if(is_array($r)) $rows[]=$r; }
    return $rows;
}

function campaignProfileFacts(PDO $pdo): array
{
    return ['machine'=>php_uname('s').' '.php_uname('r').' '.php_uname('m'),'php'=>PHP_VERSION,'sqlite'=>$pdo->query('select sqlite_version()')->fetchColumn(),
        'curl'=>curl_version()['version'],'tls'=>curl_version()['ssl_version'],'logicalCpus'=>(int)trim((string)@shell_exec('sysctl -n hw.ncpu')),
        'cpu'=>trim((string)@shell_exec('sysctl -n machdep.cpu.brand_string')),'memoryBytes'=>(int)trim((string)@shell_exec('sysctl -n hw.memsize')),
        'loadAverages'=>sys_getloadavg()];
}

/**
 * Twenty isolated sessions (each its own account) plus a one-session control account, mixed campaign load:
 * seed saves, then rounds of simultaneous saves, restores, rival-session conflicting saves and ordinary session/preference traffic.
 */
function runCampaignMeasurement(array $options, ?callable $emit = null): array
{
    $logRoot=dirname(__DIR__).'/.local/measurements';
    if(!is_dir($logRoot)&&!mkdir($logRoot,0700,true)) throw new RuntimeException('Evidence directory unavailable.');
    $stamp=gmdate('Ymd-His').'-'.bin2hex(random_bytes(6));
    $logPath=$logRoot.'/campaign-'.$stamp.'.ndjson'; $log=fopen($logPath,'x'); if($log===false) throw new RuntimeException('Evidence creation failed.'); chmod($logPath,0600);
    $observer=$emit;
    $emit=static function(array $row) use ($log,$observer): void {
        $line=json_encode($row,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES)."\n";
        if(fwrite($log,$line)!==strlen($line)||!fflush($log)) throw new RuntimeException('Evidence write failed.');
        if($observer!==null) $observer($row);
    };
    $bodies=campaignBodies();
    $game=\NetworkQuest\Tests\Support\TestEnvironment::create(); $recovery=\NetworkQuest\Tests\Support\TestEnvironment::create(); $server=null; $probe=null; $ops=[]; $samples=[];
    $started=hrtime(true); $result=null;
    $signals=[]; if(extension_loaded('pcntl')) {
        $asyncSignals=pcntl_async_signals(true);
        foreach([SIGINT,SIGTERM] as $signal) { $signals[$signal]=pcntl_signal_get_handler($signal); pcntl_signal($signal,static function(): never { throw new RuntimeException('Measurement interrupted.'); }); }
    }
    try {
        $game->connect(); $recovery->connect(); $recovery->writeFile('synthetic.sqlite.lock','');
        $roots=[realpath(dirname(__DIR__)),realpath(dirname(__DIR__).'/server/public')];
        $database=\NetworkQuest\Database::open($game->directory().'/synthetic.sqlite',$roots);
        $migrations=[]; foreach(array_filter(glob(dirname(__DIR__).'/server/migrations/[0-9][0-9][0-9]_*.sql'),static fn ($f)=>!str_contains(basename($f),'_web_')) as $file) $migrations[(int)substr(basename($file),0,3)]=file_get_contents($file);
        ksort($migrations); $database->migrate($migrations);
        $ledger=\NetworkQuest\DeletionLedger::initialize($recovery->directory().'/synthetic.sqlite',$roots,[$game->directory()],new \NetworkQuest\DeletionRetentionPolicy(2592000,604800,'T153-disposable-only'));
        $sessions=new \NetworkQuest\Sessions($database); $pdo=$database->connection();
        $c=new stdClass; $c->keyCounter=0; $c->auth=[]; $c->handles=[]; $c->raced=[0,4,8,12,16];
        $c->handle=static function(string $lane) use ($c): CurlHandle { return $c->handles[$lane]??=curl_init(); };
        $newSession=static function(string $id) use ($sessions,$database): array {
            $guest=$sessions->bootstrap(null); $value=$database->immediate(fn(PDO $p): array=>$sessions->rotateWithin($p,$guest['context'],$id));
            return [explode(';',$value['setCookie'],2)[0],$value['csrfToken']];
        };
        $sessionCount=21; // accounts 0..19 are the measured sessions; 20 is the single-session control.
        $rivals=[0,4,8,12,16]; $c->raced=$rivals; $storyAccounts=[2,5,8,11,14,17];
        for($i=0;$i<$sessionCount;$i++) {
            $id=sprintf('59300000-0000-4000-8000-%012d',$i+1);
            $pdo->prepare('INSERT INTO accounts(id,created_at) VALUES(?,?)')->execute([$id,time()]);
            $pdo->prepare('INSERT INTO identities(account_id,provider,subject) VALUES(?,?,?)')->execute([$id,'github',(string)(59300000+$i)]);
            $pdo->prepare('INSERT INTO preferences(account_id) VALUES(?)')->execute([$id]);
            [$cookie,$csrf]=$newSession($id); [$rivalCookie,$rivalCsrf]=in_array($i,$rivals,true)?$newSession($id):['',''];
            $story=in_array($i,$storyAccounts,true);
            $body=$story?$bodies['story']:$bodies['ceiling'];
            $c->auth[$i]=['cookie'=>$cookie,'csrf'=>$csrf,'rivalCookie'=>$rivalCookie,'rivalCsrf'=>$rivalCsrf,'revision'=>0,'prefs'=>1,'body'=>$body,
                'hashes'=>[hash('sha256',$body),hash('sha256',$body.' ')]];
        }
        $dummy='https://127.0.0.1:9999'; $serviceLog=$game->writeFile('service-timing.ndjson',''); $probeLog=$game->writeFile('lock-probe.ndjson','');
        $config=['origin'=>$dummy,'gamePath'=>\NetworkQuest\Router::GAME_BASE,'databasePath'=>$game->directory().'/synthetic.sqlite',
            'ledgerFile'=>$recovery->directory().'/synthetic.sqlite','rollbackRoots'=>[$game->directory()],'backupSeconds'=>2592000,'restorationSeconds'=>604800,'retentionEvidence'=>'T153-disposable-only',
            'rateKey'=>rtrim(strtr(base64_encode(str_repeat('m',32)),'+/','-_'),'='),'googleClientId'=>'T153-synthetic-google','googleClientSecret'=>'T153-synthetic-google-secret',
            'googleCallback'=>$dummy.\NetworkQuest\Router::API_BASE.'/auth/google/callback','githubClientId'=>'T153-synthetic-github','githubClientSecret'=>'T153-synthetic-github-secret',
            'githubCallback'=>$dummy.\NetworkQuest\Router::API_BASE.'/auth/github/callback'];
        $server=new NativeMeasurementServer($game,$config,$roots,__DIR__.'/measurement/service-timing-prepend.php',$serviceLog);
        $c->origin=$server->origin; $c->ca=$server->ca;
        $profile=['type'=>'profile','schema'=>1,'scope'=>'LOCAL ISOLATED campaign mixed load on this Mac; not live-host staging','utc'=>gmdate('c'),'evidenceFile'=>basename($logPath),
            'facts'=>campaignProfileFacts($pdo),'sessions'=>20,'controlSessions'=>1,'rivalSessions'=>count($rivals),'phpForkedWorkers'=>$server->phpWorkers,'phpMasterAlsoServes'=>true,
            'transport'=>'curl_multi -> one Node loopback HTTPS proxy -> PHP CLI server pool -> actual public/index.php with five migrations (campaign writes enabled)',
            'network'=>'127.0.0.1 loopback, no shaping; verified disposable CA; HTTP/1.1; no provider traffic',
            'sqlitePolicy'=>['journalMode'=>$pdo->query('PRAGMA journal_mode')->fetchColumn(),'synchronous'=>$pdo->query('PRAGMA synchronous')->fetchColumn(),'busyTimeoutMsFromThisConnection'=>$pdo->query('PRAGMA busy_timeout')->fetchColumn(),'serviceBusyTimeoutMs'=>250],
            'bodies'=>['parts-262739'=>['bytes'=>strlen($bodies['ceiling']),'sha256'=>hash('sha256',$bodies['ceiling']),'sessions'=>20-count($storyAccounts),'partBytes'=>CAMPAIGN_PART_BYTES,'meaning'=>'exact-ceiling v1 save migrated to the unvisited-city two-realm campaign, written as bounded parts behind the single slot'],
                'inline-v2-story'=>['bytes'=>strlen($bodies['story']),'sha256'=>hash('sha256',$bodies['story']),'sessions'=>count($storyAccounts),'meaning'=>'published v2 maximum example with archived runs, written inline']],
            'rounds'=>$options['rounds'],'intervalMs'=>$options['intervalMs'],
            'schedule'=>'control: one session alone, 2 saves + restore; seed: 20 simultaneous first saves; each round: 20 simultaneous logical saves, 10 restores, 5 rival-session conflicting saves on the same revision and 10 session+preference pairs; final verify: 20 simultaneous restores',
            'retryPolicy'=>'Up to 4 attempts per logical save and 3 per restore. A 412/409 is re-read then retried; a rival-draft 400 on a two-session account waits 150 ms x attempt first; a 503 waits 100 ms; a 429 or transport failure is not retried. Every attempt is a retained row.',
            'rateLimit'=>'Service limits 60 save-route requests per account per 60 seconds; a 429 would be recorded as an error.','timeoutMs'=>10000,
            'sourceHashes'=>measurementSourceHashes(['tools/MeasureCampaignLoad.php','tools/measurement/campaign-save-bodies.mjs','tools/measurement/service-timing-prepend.php'])];
        $emit($profile);
        $zero=hrtime(true); $sample=static function(array $row) use (&$samples,$emit): void { if(($row['type']??'')==='sample') $samples[]=$row; $emit($row); };
        $probe=campaignStartProbe($game->directory().'/synthetic.sqlite',$probeLog);
        $run=function(array $flows,string $phase,int $round) use ($c,$zero,$sample,$emit,&$ops): array {
            $r=campaignRunFlows($c,$flows,$phase,$round,$zero,$sample); $peak=$r['peakInFlight']; unset($r['peakInFlight']);
            foreach($r as $op) { $ops[]=$op; $emit(['type'=>'operation']+$op); }
            return ['peak'=>$peak,'ops'=>array_values($r)];
        };
        $peaks=[];
        $control=$sessionCount-1;
        // Control: the same logical operations with nothing else running.
        for($k=0;$k<3;$k++) { $r=$run(['control-w'=>['lane'=>'control-w','gen'=>campaignSaveFlow($c,$control,'w',-2)]],'control',-2); $peaks['control']=max($peaks['control']??0,$r['peak']); }
        $r=$run(['control-r'=>['lane'=>'control-r','gen'=>campaignRestoreFlow($c,$control,-2)]],'control',-2);
        $flowsFor=function(int $round,bool $seed) use ($c,$rivals): array {
            $f=[];
            for($i=0;$i<20;$i++) $f["s$i-w"]=['lane'=>"s$i-w",'gen'=>campaignSaveFlow($c,$i,'w',$round)];
            if(!$seed) {
                for($i=0;$i<20;$i+=2) $f["s$i-r"]=['lane'=>"s$i-r",'gen'=>campaignRestoreFlow($c,$i,$round)];
                foreach($rivals as $i) $f["s$i-x"]=['lane'=>"s$i-x",'gen'=>campaignSaveFlow($c,$i,'x',$round)];
                for($i=1;$i<20;$i+=2) $f["s$i-m"]=['lane'=>"s$i-m",'gen'=>campaignMiscFlow($c,$i,$round)];
            }
            return $f;
        };
        $r=$run($flowsFor(-1,true),'seed',-1); $peaks['seed']=$r['peak'];
        for($round=0;$round<$options['rounds'];$round++) {
            $r=$run($flowsFor($round,false),'mixed',$round); $peaks['mixed']=max($peaks['mixed']??0,$r['peak']);
            if($round+1<$options['rounds']) usleep($options['intervalMs']*1000);
        }
        $verify=[]; for($i=0;$i<20;$i++) $verify["s$i-v"]=['lane'=>"s$i-r",'gen'=>campaignRestoreFlow($c,$i,$options['rounds'])];
        $r=$run($verify,'verify',$options['rounds']); $peaks['verify']=$r['peak'];
        $durationSeconds=(hrtime(true)-$zero)/1e9;
        if($probe!==null) { posix_kill($probe,SIGTERM); usleep(100000); posix_kill($probe,SIGKILL); pcntl_waitpid($probe,$status); $probe=null; }
        // Direct post-run integrity from the database, independent of the HTTP path.
        $integrity=[]; foreach($c->auth as $i=>$auth) {
            $id=sprintf('59300000-0000-4000-8000-%012d',$i+1);
            $slot=$pdo->prepare('SELECT revision,part_bytes,payload_hash,schema_version,length(payload_json) AS inline_bytes FROM saves WHERE account_id=?'); $slot->execute([$id]); $row=$slot->fetch();
            $count=$pdo->prepare('SELECT COUNT(*),COUNT(DISTINCT revision) FROM campaign_save_parts WHERE account_id=?'); $count->execute([$id]); [$partRows,$partRevisions]=$count->fetch(PDO::FETCH_NUM);
            $integrity[]=['session'=>$i+1,'slotRevision'=>$row['revision']??null,'harnessConfirmedRevision'=>$auth['revision'],'revisionsAgree'=>($row['revision']??null)===$auth['revision'],
                'storedAsParts'=>isset($row['part_bytes']),'partRows'=>(int)$partRows,'partRevisions'=>(int)$partRevisions,'schemaVersion'=>$row['schema_version']??null,
                'digestMatchesAKnownBody'=>isset($row['part_bytes'])?in_array($row['payload_hash'],$auth['hashes'],true):null];
        }
        $service=campaignReadNdjson($serviceLog); $probeRows=campaignReadNdjson($probeLog);
        $measured=static fn(array $r): bool=>$r['phase']!=='control';
        $summary=campaignSummarize(array_values(array_filter($samples,$measured)),array_values(array_filter($ops,$measured)),$service,$probeRows);
        $result=['type'=>'summary','scope'=>'LOCAL ISOLATED, this Mac; not live-host staging','durationSeconds'=>$durationSeconds,'peakInFlightRequests'=>$peaks,
            'controlSingleSession'=>campaignStats(array_column(array_filter($ops,static fn($o)=>$o['phase']==='control'&&$o['kind']==='save'&&$o['outcome']==='ok'),'milliseconds')),
            'sampleCounts'=>['httpRequests'=>count($samples),'logicalOperations'=>count($ops),'serviceRows'=>count($service)],
            'integrity'=>['allRevisionsAgree'=>!array_filter($integrity,static fn($r)=>!$r['revisionsAgree']),'allPartDigestsMatch'=>!array_filter($integrity,static fn($r)=>$r['digestMatchesAKnownBody']===false),
                'partRowsBeyondPublishedRevision'=>array_sum(array_map(static fn($r)=>$r['partRows']-($r['storedAsParts']?2:0),$integrity)),'perSession'=>$integrity],
            'databaseBytes'=>filesize($game->directory().'/synthetic.sqlite')]+$summary+['stagingAcceptance'=>false,'liveHostRun'=>'NOT RUN'];
    } catch(Throwable $error) {
        $emit(['type'=>'harness-error','class'=>get_class($error),'message'=>'Incomplete measurement; preceding rows retained.']);
        throw $error;
    } finally {
        if($probe!==null) { posix_kill($probe,SIGKILL); pcntl_waitpid($probe,$status); }
        foreach($c->handles??[] as $h) unset($h); $c=null;
        $server?->stop(); unset($sessions,$pdo,$database,$ledger);
        $recovery->close(); $game->close();
        $emit(['type'=>'cleanup','ownedStorageRemoved'=>true,'totalSeconds'=>(hrtime(true)-$started)/1e9]);
        foreach($signals as $signal=>$handler) pcntl_signal($signal,$handler);
        if(isset($asyncSignals)) pcntl_async_signals($asyncSignals);
    }
    $emit($result); fclose($log); return ['profile'=>$profile,'samples'=>$samples,'operations'=>$ops,'summary'=>$result,'evidencePath'=>$logPath];
}
