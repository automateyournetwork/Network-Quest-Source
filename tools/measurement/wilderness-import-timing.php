<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060. Explicit, synthetic CLI first import only. One fresh owner and database per run.
const IMPORT_PROFILES = ['story','below','boundary','over','unicode','escaped','deep','deep-escaped',
    'combined','combined-escaped','saturated','saturated-escaped'];
if (PHP_SAPI !== 'cli' || PHP_VERSION !== '8.4.28' || ini_parse_quantity(ini_get('memory_limit')) !== 128 * 1024 ** 2
    || $argc !== 3 || $argv[1] !== '--import' || !in_array($argv[2], IMPORT_PROFILES, true)) {
    throw new RuntimeException('Use the pinned 128 MiB CLI with --import and one synthetic profile.');
}
require_once __DIR__.'/WildernessImportTrial.php';

function requireImport(bool $ok, string $message): void
{
    if (!$ok) throw new RuntimeException($message);
}

// Retain failed attempts in the same timer. Retry only the identical operation after a real 429.
function timedRequest(array &$requests, string $step, int $bodyBytes, callable $call): array
{
    requireImport($bodyBytes <= CAMPAIGN_INLINE_LIMIT, 'Request exceeds the service limit.');
    for ($attempt = 0; ; ++$attempt) {
        $event = ['step'=>$step, 'bodyBytes'=>$bodyBytes, 'epoch'=>time(), 'startNs'=>hrtime(true)];
        try {
            $result = $call();
            $requests[] = $event + ['endNs'=>hrtime(true), 'epochEnd'=>time(), 'accepted'=>true];
            return $result;
        } catch (WildernessImportWait $error) {
            $event += ['endNs'=>hrtime(true), 'epochEnd'=>time(), 'accepted'=>false, 'code'=>$error->getCode(),
                'retryAfter'=>$error->retryAfter];
            $requests[] = $event;
            if ($error->getCode() !== 429 || $error->retryAfter < 1 || $error->retryAfter > 60 || $attempt >= 2) {
                throw $error;
            }
            $pause = hrtime(true);
            requireImport(sleep($error->retryAfter) === 0, 'Retry sleep interrupted.');
            $requests[array_key_last($requests)]['sleptNs'] = hrtime(true) - $pause;
        } catch (Throwable $error) {
            $requests[] = $event + ['endNs'=>hrtime(true), 'epochEnd'=>time(), 'accepted'=>false,
                'failure'=>get_class($error), 'code'=>$error->getCode()];
            throw $error;
        }
    }
}

function measureImport(string $dir, string $path, int $owner, array &$report): void
{
    $requests = &$report['requests'];
    $request = 'first';
    $report['startNs'] = hrtime(true);
    $trial = new WildernessImportTrial($dir, $owner);
    $source = fopen($path, 'rb');
    $bytes = $report['bytes'] = filesize($path);
    $sha256 = $report['sha256'] = hash_file('sha256', $path);
    $parts = $report['parts'] = intdiv($bytes - 1, CAMPAIGN_PART_BYTES) + 1;
    $manifest = json_encode(compact('request', 'bytes', 'sha256') + ['base'=>0], JSON_THROW_ON_ERROR);
    $draft = timedRequest($requests, 'begin', strlen($manifest), fn () => $trial->begin($request, $bytes, $sha256));
    $ticket = $draft['ticket'];
    requireImport($draft['next'] === 0 && $draft['base'] === 0 && $draft['parts'] === $parts, 'Unexpected manifest.');
    $interrupt = intdiv($parts + 1, 2);
    for ($i = 0; $i < $parts; ++$i) {
        $raw = fread($source, CAMPAIGN_PART_BYTES);
        requireImport(strlen($raw) === min(CAMPAIGN_PART_BYTES, $bytes - $i * CAMPAIGN_PART_BYTES), 'Short read.');
        $body = json_encode(['data'=>base64_encode($raw)], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $reply = timedRequest($requests, "put/$i", strlen($body), fn () => $trial->put($ticket, $i, $body));
        if ($i + 1 === $interrupt) {
            // Lose the response and both handles. Seek using only the reopened server's cursor.
            $report['interruptNs'] = hrtime(true);
            fclose($source);
            unset($trial, $reply, $draft, $body, $raw);
            $trial = new WildernessImportTrial($dir, $owner);
            $reply = $trial->resume($ticket);
            requireImport($reply['owner'] === $owner && $reply['request'] === $request && $reply['ticket'] === $ticket
                && $reply['sha256'] === $sha256 && $reply['bytes'] === $bytes && $reply['base'] === 0
                && $reply['finished'] === 0 && $reply['parts'] === $parts, 'Reopened a different import.');
            $next = $report['resumeAt'] = $reply['next'];
            $source = fopen($path, 'rb');
            requireImport(fseek($source, min($bytes, $next * CAMPAIGN_PART_BYTES)) === 0, 'Cannot resume source.');
            $report['resumedNs'] = hrtime(true);
        }
        requireImport($reply['next'] === $i + 1, 'Missing or repeated server progress.');
    }
    requireImport(ftell($source) === $bytes, 'Incomplete transfer.');
    $commit = json_encode(['commit'=>$ticket], JSON_THROW_ON_ERROR);
    $ack = timedRequest($requests, 'commit', strlen($commit), fn () => $trial->commit($ticket));
    $report['validationMs'] = $trial->lastValidationMs();
    $report['adventureId'] = $ack['adventureId'];
    $report['revision'] = $ack['revision'];
    requireImport($ack['bytes'] === $bytes && $ack['revision'] === 1 && !$ack['replayed'], 'Unexpected commit.');

    $report['restoreNs'] = hrtime(true);
    unset($trial);
    $trial = new WildernessImportTrial($dir, $owner);
    requireImport(rewind($source), 'Cannot reopen reference.');
    $hash = hash_init('sha256');
    $total = $max = 0;
    $read = $trial->restore(function (string $piece) use ($source, $hash, &$total, &$max): void {
        $length = strlen($piece);
        requireImport($length > 0 && $length <= CAMPAIGN_PART_BYTES && fread($source, $length) === $piece,
            'Restored bytes differ from generated source.');
        hash_update($hash, $piece);
        $total += $length;
        $max = max($max, $length);
    });
    fclose($source);
    $report['restoredBytes'] = $total;
    $report['largestRead'] = $max;
    $report['restoredHash'] = hash_final($hash);
    requireImport($total === $bytes && $read === $ack && $report['restoredHash'] === $sha256, 'Restore mismatch.');
    $report['endNs'] = hrtime(true);
}

$profile = $argv[2];
$owner = 1 + array_search($profile, IMPORT_PROFILES, true);
$report = ['profile'=>$profile, 'owner'=>$owner, 'php'=>PHP_VERSION, 'limit'=>ini_get('memory_limit'),
    'requests'=>[], 'complete'=>false];
requireImport(disk_free_space(sys_get_temp_dir()) > 4 * 1024 ** 3, 'Less than 4 GiB free.');
$dir = WildernessImportTrial::create();
$path = $dir.'/source';
try {
    $generator = proc_open(['node', __DIR__.'/wilderness-save-bodies.mjs', $profile],
        [0=>['file','/dev/null','r'], 1=>['file',$path,'w'], 2=>STDERR], $pipes, dirname(__DIR__, 2));
    requireImport(is_resource($generator) && proc_close($generator) === 0, 'Synthetic source generation failed.');
    measureImport($dir, $path, $owner, $report);
    $report['complete'] = true;
} catch (Throwable $error) {
    $report['endNs'] = hrtime(true);
    $report['failure'] = get_class($error);
    throw $error;
} finally {
    $report['peakBytes'] = memory_get_peak_usage(true);
    echo json_encode($report, JSON_THROW_ON_ERROR), PHP_EOL;
    if (is_file($path)) unlink($path);
    WildernessImportTrial::destroy($dir);
}
