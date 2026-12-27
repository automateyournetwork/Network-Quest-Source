<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060 part 2. Local synthetic first saves and reads. No service, host or DB arguments.

use NetworkQuest\{Security, WildernessImageReader};
use NetworkQuest\Tests\Support\{TestEnvironment, WildernessCapacity};

if (PHP_SAPI !== 'cli' || PHP_VERSION !== '8.4.28' || !function_exists('pcntl_fork')) {
    throw new RuntimeException('Run with the pinned PHP CLI and pcntl.');
}
require_once __DIR__.'/../../server/vendor/autoload.php';
require_once __DIR__.'/../../server/tests/Support/WildernessCapacity.php';
require_once __DIR__.'/../MeasureCampaignLoad.php';

function checkTiming(bool $valid, string $message): void
{
    if (!$valid) throw new LogicException($message);
}

function sinceNs(int $start): float
{
    return (hrtime(true) - $start) / 1e6;
}

/** A scripted manual retry for the same operation. Keep refusals and actual sleep times. */
function timedRequest(array &$sample, string $step, int $expected, callable $send, ?int $part = null): array
{
    for ($attempt = 0; ; $attempt++) {
        $start = hrtime(true);
        $source = 'reply';
        try {
            $reply = $send();
        } catch (RuntimeException $error) {
            // Only seed() lacks the outer Save::handle. Map the known refusals
            // and keep every unrelated error visible as a failed observation.
            if (!in_array($step, ['inline','commit'], true)) throw $error;
            if ($error::class === RuntimeException::class
                && $error->getFile() === realpath(__DIR__.'/../../server/src/DeletionLedger.php')
                && $error->getMessage() === 'Recovery barrier is unavailable.') {
                $source = 'recovery-barrier';
            } elseif ($error instanceof PDOException && in_array($error->errorInfo[1] ?? null, [5,6], true)) {
                $source = 'pdo-exception'; // SQLite BUSY or LOCKED
            } else {
                throw $error;
            }
            $reply = Security::problem($error);
            $reply['headers'] = array_change_key_case($reply['headers'], CASE_LOWER);
        }
        $duration = sinceNs($start);
        $status = $reply['status'];
        $label = $step.'-'.$status;
        $sample['responses'][$label] = ($sample['responses'][$label] ?? 0) + 1;
        $sample['validationMs'] += $reply['validationMs'] ?? 0;
        if ($status === $expected) return $reply;
        $delay = (int)($reply['headers']['retry-after'] ?? 0);
        $sample['failures'][] = ['step'=>$step, 'part'=>$part, 'status'=>$status, 'source'=>$source,
            'elapsedMs'=>round($duration, 3), 'retryAfterSeconds'=>$delay];
        checkTiming($attempt < 3 && in_array($status, [429, 503], true) && $delay >= 1 && $delay <= 60,
            'Unexpected response or retry bound');
        $wait = hrtime(true);
        sleep($delay);
        usleep(250000);
        $sample[$status === 429 ? 'rateWaitMs' : 'unavailableWaitMs'] += sinceNs($wait);
    }
}

function timedSave(WildernessCapacity $handler, array $auth, string $body, int $parts, array &$sample): void
{
    $key = '66000000-0000-4000-8000-000000000001';
    if ($parts) {
        $sha = hash('sha256', $body);
        $manifest = json_encode(['parts'=>['bytes'=>strlen($body), 'sha256'=>$sha]], JSON_THROW_ON_ERROR);
        $headers = $auth + ['If-None-Match'=>'*', 'Idempotency-Key'=>$key, 'X-Save-Mode'=>'manual'];
        $probe = timedRequest($sample, 'probe', 409, fn () => $handler->request('PUT', '/save', $headers, $manifest));
        checkTiming(json_decode($probe['body'], true, flags: JSON_THROW_ON_ERROR)['code'] === 'parts-required', 'Probe mismatch');
        for ($i = 0; $i < $parts; $i++) {
            $headers = $auth + ['If-None-Match'=>'*', 'X-Save-Part'=>(string)$i,
                'X-Save-Bytes'=>(string)strlen($body), 'X-Save-Sha256'=>$sha];
            $raw = '{"data":"'.base64_encode(substr($body, $i * CAMPAIGN_PART_BYTES, CAMPAIGN_PART_BYTES)).'"}';
            checkTiming(strlen($raw) <= CAMPAIGN_INLINE_LIMIT, 'Stage too large');
            timedRequest($sample, 'stage', 204, fn () => $handler->request('PUT', '/save/part', $headers, $raw), $i);
        }
    }
    $reply = timedRequest($sample, $parts ? 'commit' : 'inline', 201, fn () => $handler->seed($auth, 0, $key, $body));
    $ack = json_decode($reply['body'], true, flags: JSON_THROW_ON_ERROR);
    checkTiming($ack['requestId'] === $key && $ack['replayed'] === false && $ack['committedRevision'] === 1
        && $ack['currentSummary']['revision'] === 1 && $reply['headers']['etag'] === '"save-1"', 'Bad acknowledgement');
}

function timedRestore(WildernessCapacity $handler, array $auth, string $body, int $parts, array &$sample, int $revision = 1): void
{
    $reply = timedRequest($sample, 'slot', 200, fn () => $handler->request('GET', '/save', $auth));
    $slot = json_decode($reply['body'], true, flags: JSON_THROW_ON_ERROR);
    $etag = $reply['headers']['etag'];
    checkTiming($etag === '"save-'.$revision.'"' && $slot['summary']['etag'] === $etag && $slot['summary']['revision'] === $revision
        && $slot['summary']['saveSchemaVersion'] === 3 && $slot['summary']['episodeId'] === 'spec007', 'Wrong slot');
    if ($parts) {
        checkTiming($slot['parts']['bytes'] === strlen($body), 'Manifest size');
        $image = '';
        for ($i = 0; $i < $parts; $i++) {
            $headers = $auth + ['If-Match'=>$etag, 'X-Save-Part'=>(string)$i];
            $part = timedRequest($sample, 'part', 200, fn () => $handler->request('GET', '/save/part', $headers), $i);
            checkTiming($part['headers']['etag'] === $etag && strlen($part['body']) <= CAMPAIGN_INLINE_LIMIT, 'Part mismatch');
            $slice = base64_decode(json_decode($part['body'], true, flags: JSON_THROW_ON_ERROR)['data'], true);
            checkTiming($slice !== false, 'Invalid base64');
            $image .= $slice;
        }
        checkTiming(hash('sha256', $image) === $slot['parts']['sha256'], 'Bad digest');
    } else {
        // The route embeds the original bytes. Comparing decoded arrays alone loses distinctions.
        checkTiming(isset($slot['snapshot']) && str_ends_with($reply['body'], ',"snapshot":'.$body.'}'), 'Inline mismatch');
        $image = substr($reply['body'], -strlen($body) - 1, -1);
    }
    checkTiming($image === $body, 'Byte mismatch');
    $start = hrtime(true);
    $valid = WildernessImageReader::readNative($image)->validation->ok;
    $sample['validationMs'] = sinceNs($start);
    checkTiming($valid, 'Restored candidate failed native read');
}

function timedPhase(string $phase, WildernessCapacity $handler, array $auth, string $body, int $parts): array
{
    memory_reset_peak_usage();
    $start = hrtime(true);
    $sample = ['startNs'=>$start, 'ok'=>false, 'responses'=>[], 'failures'=>[],
        'validationMs'=>0.0, 'rateWaitMs'=>0.0, 'unavailableWaitMs'=>0.0];
    try {
        if ($phase === 'save') timedSave($handler, $auth, $body, $parts, $sample);
        else timedRestore($handler, $auth, $body, $parts, $sample);
        $sample['ok'] = true;
    } catch (Throwable $error) {
        // Never log session fields, bodies, request IDs or exception messages.
        $sample['exception'] = [
            'type'=>get_class($error), 'file'=>basename($error->getFile()), 'line'=>$error->getLine(),
            'priorResponses'=>$sample['responses'],
        ];
    }
    $sample['elapsedMs'] = sinceNs($start);
    $sample['peakBytes'] = memory_get_peak_usage(true);
    $sample['excludingRateWaitMs'] = $sample['elapsedMs'] - $sample['rateWaitMs'];
    foreach ($sample as $key=>$value) if (is_float($value)) $sample[$key] = round($value, 3);
    return $sample;
}

function phaseSummary(array $samples): array
{
    $starts = array_column($samples, 'startNs');
    $result = ['completed'=>count(array_filter(array_column($samples, 'ok'))),
        'startSpreadMs'=>round((max($starts) - min($starts)) / 1e6, 3),
        'peakWorkerBytes'=>max(array_column($samples, 'peakBytes')), 'responses'=>[], 'failures'=>[]];
    foreach ($samples as $id=>$sample) {
        foreach ($sample['responses'] as $label=>$count) {
            $result['responses'][$label] = ($result['responses'][$label] ?? 0) + $count;
        }
        foreach ($sample['failures'] as $event) $result['failures'][] = ['worker'=>$id] + $event;
        if (!$sample['ok']) $result['exceptions'][$id] = $sample['exception'];
    }
    foreach (['elapsedMs','validationMs','rateWaitMs','unavailableWaitMs','excludingRateWaitMs'] as $metric) {
        $values = array_column($samples, $metric);
        $result[$metric] = ['samples'=>$values] + campaignStats($values);
    }
    return $result;
}

/** No credential files or extra listeners. Each child uses a fresh handle and two barriers. */
function timingCohort(string $profile, int $workers): array
{
    $body = wildernessCampaignBody($profile, TestEnvironment::nodeBinary());
    $parts = strlen($body) <= CAMPAIGN_INLINE_LIMIT ? 0 : intdiv(strlen($body) - 1, CAMPAIGN_PART_BYTES) + 1;
    $result = ['profile'=>$profile, 'workers'=>$workers, 'php'=>PHP_VERSION, 'limit'=>ini_get('memory_limit'),
        'bytes'=>strlen($body), 'sha256'=>hash('sha256', $body), 'parts'=>$parts];
    $fixture = WildernessCapacity::fixture();
    $channels = $pids = [];
    try {
        for ($i = 0; $i < $workers; $i++) $accounts[] = $fixture->fields($fixture->account((string)(6600 + $i)));
        foreach ($accounts as $auth) {
            $pair = stream_socket_pair(STREAM_PF_UNIX, STREAM_SOCK_STREAM, 0);
            checkTiming($pair !== false, 'Socket pair failed');
            [$parent, $child] = $pair;
            $pid = pcntl_fork();
            checkTiming($pid >= 0, 'Fork failed');
            if ($pid === 0) {
                // Never unwind into the parent's fixture cleanup.
                try {
                    fclose($parent);
                    foreach ($channels as $other) fclose($other);
                    stream_set_timeout($child, 180);
                    $handler = new WildernessCapacity($fixture);
                    fwrite($child, "ready\n");
                    foreach (['save','restore'] as $phase) {
                        if (fgets($child) !== $phase."\n") exit(2);
                        $sample = timedPhase($phase, $handler, $auth, $body, $parts);
                        fwrite($child, json_encode($sample, JSON_THROW_ON_ERROR)."\n");
                    }
                    exit(0);
                } catch (Throwable) {
                    exit(3);
                }
            }
            fclose($child);
            $pids[] = $pid;
            stream_set_timeout($parent, 180);
            $channels[] = $parent;
        }
        foreach ($channels as $channel) checkTiming(fgets($channel) === "ready\n", 'Worker setup failed');
        foreach (['save','restore'] as $phase) {
            $result[$phase.'Utc'] = gmdate('Y-m-d\TH:i:s\Z');
            foreach ($channels as $channel) fwrite($channel, $phase."\n");
            $samples = [];
            foreach ($channels as $i=>$channel) {
                $row = fgets($channel);
                checkTiming($row !== false, 'Missing worker response');
                $samples[$i] = json_decode($row, true, flags: JSON_THROW_ON_ERROR);
            }
            $result[$phase] = phaseSummary($samples);
        }
    } finally {
        foreach ($channels as $channel) fclose($channel);
        $clean = true;
        foreach ($pids as $pid) {
            if (pcntl_waitpid($pid, $status) !== $pid || !pcntl_wifexited($status) || pcntl_wexitstatus($status)) $clean = false;
        }
        $fixture->close();
    }
    checkTiming($clean, 'Worker did not exit cleanly');
    return $result;
}

if (realpath($_SERVER['SCRIPT_FILENAME']) !== __FILE__) return;
$profiles = array_slice($argv, 1);
$workers = 20;
if (($profiles[0] ?? '') === '--diagnostic') {
    array_shift($profiles);
    $workers = 1;
}
$allowed = ['story','below','boundary','over','unicode','escaped','deep','deep-escaped'];
if ($workers === 1 && ini_parse_quantity(ini_get('memory_limit')) >= 256 * 1024 * 1024) $allowed[] = 'combined';
checkTiming($profiles !== [] && !array_diff($profiles, $allowed), 'Choose explicit profiles. Combined needs --diagnostic and 256M.');
foreach ($profiles as $profile) {
    echo json_encode(timingCohort($profile, $workers), JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)."\n";
}
