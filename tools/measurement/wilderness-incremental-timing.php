<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060 part 2. Synthetic, disposable SQLite only. No host, path or account inputs.
if (PHP_SAPI !== 'cli' || PHP_VERSION !== '8.4.28' || !function_exists('pcntl_fork')
    || ini_parse_quantity(ini_get('memory_limit')) !== 128 * 1024 * 1024) {
    throw new RuntimeException('Use the pinned local 128 MiB PHP CLI with pcntl.');
}
require_once __DIR__.'/WildernessReuseTrial.php';

const PROFILES = ['story','below','boundary','over','unicode','escaped','deep','deep-escaped',
    'combined','combined-escaped','saturated','saturated-escaped'];
// Each write has an independent, synchronized restore with a Node reference.
const PHASES = ['import'=>'first','readFirst'=>'first','shared'=>'second','readShared'=>'second',
    'active'=>'third','readActive'=>'third'];

function demand(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

function generate(string $script, array $args, string $input, string $output): void
{
    $process = proc_open(['node', __DIR__.'/'.$script, ...$args], [
        0=>['file',$input,'r'], 1=>['file',$output,'w'], 2=>STDERR,
    ], $pipes, dirname(__DIR__, 2));
    demand(is_resource($process) && proc_close($process) === 0, 'Failed generating local fixture.');
}

function elapsed(int $start): float
{
    return round((hrtime(true) - $start) / 1e6, 4);
}

/** Verify bytes against an independently edited object, without assembling the image in PHP. */
function checkRead(WildernessReuseTrial $trial, array $ack, array $expected): void
{
    $digest = hash_init('sha256');
    $bytes = 0;
    $result = $trial->restore(function (string $piece) use ($digest, &$bytes): void {
        $n = strlen($piece);
        demand($n > 0 && $n <= CAMPAIGN_PART_BYTES, 'Restore piece outside bounds.');
        $bytes += $n;
        hash_update($digest, $piece);
    });
    $ack['replayed'] = false;
    demand($ack === $result && $bytes === $expected['bytes'] && hash_final($digest) === $expected['digest'],
        'Unexpected revision or restored contents.');
}

/** Retry only SQLite BUSY/LOCKED on the identical operation and base.
 * Include the failed calls, sleeps and revalidation in the same wall timer. */
function measurePhase(WildernessReuseTrial $trial, int $owner, string $file, string $phase, array $expected,
    ?string $token, ?array &$head): array
{
    memory_reset_peak_usage();
    $start = hrtime(true);
    $attempts = [];
    $wait = 0.0;
    $validation = 0.0;
    $read = str_starts_with($phase, 'read');
    for ($attempt = 0; ; $attempt++) {
        $begin = hrtime(true);
        $error = null;
        try {
            if ($read) {
                checkRead($trial, $head, $expected);
            } else {
                $ack = $phase === 'import' ? $trial->import($file, 'first')
                    : $trial->edit($head, $phase, $phase, $token);
                demand($ack['revision'] === ($head['revision'] ?? 0) + 1 && $ack['bytes'] === $expected['bytes']
                    && (!$head || $head['adventureId'] === $ack['adventureId']), 'Unexpected write response.');
                $head = $ack;
            }
        } catch (PDOException $problem) {
            $error = $problem->errorInfo[1] ?? null;
            if (!in_array($error, [5, 6], true)) throw $problem;
        }
        $cost = $read ? 0.0 : $trial->lastValidationMs();
        $validation += $cost;
        $attempts[] = ['ms'=>elapsed($begin), 'validationMs'=>round($cost, 4), 'sqliteError'=>$error];
        if ($error === null || $attempt === 3) break;
        // Keep the existing SQLite timeout. This explicit CLI retry spreads competing writers.
        $pause = hrtime(true);
        $bucket = ($owner * 7 + $attempt) % 20;
        $narrow = NARROW_EDITS && in_array($phase, ['active', 'shared'], true);
        usleep($narrow ? 1250000 + $bucket * 10000 : 250000 + $bucket * 100000);
        $wait += elapsed($pause);
    }
    return ['startNs'=>$start, 'elapsedMs'=>elapsed($start), 'completed'=>$error === null,
        'validationMs'=>round($validation, 4), 'retrySleepMs'=>round($wait, 4), 'attempts'=>$attempts,
        'replayed'=>!$read && $error === null && $head['replayed'], 'peakBytes'=>memory_get_peak_usage(true)];
}

function sendLine($channel, string $line): void
{
    demand(fwrite($channel, $line."\n") === strlen($line) + 1, 'Short control write.');
}

/** Each process opens its own connection after fork. The parent never passes a PDO handle. */
function session($channel, string $dir, int $owner, array $expected, array $tokens): void
{
    $trial = new WildernessReuseTrial($dir, $owner);
    $head = null;
    sendLine($channel, 'ready');
    foreach (PHASES as $phase=>$key) {
        demand(fgets($channel) === "$phase\n", 'Missing phase signal.');
        do {
            $row = measurePhase($trial, $owner, $dir.'/input', $phase, $expected[$key], $tokens[$phase] ?? null, $head);
            sendLine($channel, json_encode($row, JSON_THROW_ON_ERROR));
            if ($row['completed']) break;
            demand(fgets($channel) === "recover\n", 'Missing recovery signal.');
        } while (true);
    }
}

function collectPhase(array $channels, string $phase): array
{
    $rows = $recoveries = [];
    $time = gmdate('c');
    foreach ($channels as $channel) sendLine($channel, $phase);
    foreach ($channels as $owner=>$channel) {
        $rows[$owner] = json_decode(fgets($channel), true, flags: JSON_THROW_ON_ERROR);
    }
    // If all retries fail, record that failure in the synchronized cohort.
    // Restore that worker separately before timing a dependent phase.
    foreach ($rows as $owner=>$row) {
        if (!$row['completed']) {
            sendLine($channels[$owner], 'recover');
            $extra = json_decode(fgets($channels[$owner]), true, flags: JSON_THROW_ON_ERROR);
            $recoveries[] = ['owner'=>$owner] + $extra;
            demand($extra['completed'], 'Sequential recovery failed.');
        }
    }
    $starts = array_column($rows, 'startNs');
    $first = array_map(fn ($row) => $row['attempts'][0], $rows);
    $failed = array_filter($first, fn ($attempt) => $attempt['sqliteError'] !== null);
    $codes = [];
    foreach ($rows as $row) foreach ($row['attempts'] as $attempt) {
        $code = $attempt['sqliteError'];
        if ($code !== null) $codes[$code] = ($codes[$code] ?? 0) + 1;
    }
    return ['startedUtc'=>$time, 'spreadMs'=>round((max($starts) - min($starts)) / 1e6, 4),
        'firstCompleted'=>count($rows) - count($failed), 'completed'=>count(array_filter(array_column($rows,'completed'))),
        'sqliteErrors'=>$codes, 'firstMs'=>campaignStats(array_column($first, 'ms')),
        'elapsedMs'=>campaignStats(array_column($rows, 'elapsedMs')),
        'validationMs'=>campaignStats(array_column($rows, 'validationMs')),
        'retrySleepMs'=>campaignStats(array_column($rows, 'retrySleepMs')),
        'peakBytes'=>max(array_column($rows, 'peakBytes')), 'samples'=>$rows, 'separateRecoveries'=>$recoveries];
}

function study(string $profile, int $workers): array
{
    $dir = WildernessReuseTrial::create();
    $channels = $children = [];
    try {
        demand(disk_free_space($dir) > 4 * 1024 ** 3, 'Less than 4 GiB free.');
        generate('wilderness-save-bodies.mjs', [$profile], '/dev/null', $dir.'/input');
        generate('wilderness-reuse-expected.mjs', [], $dir.'/input', $dir.'/reference');
        $expected = json_decode(file_get_contents($dir.'/reference'), true, 4, JSON_THROW_ON_ERROR);
        unset($expected['original'], $expected['fourth']);
        demand(hash_file('sha256', $dir.'/input') === $expected['first']['digest'], 'Unexpected fixture encoding.');
        $tokens = ['shared'=>json_encode("Page 2\n\"\\🧵", JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'active'=>'"'.str_repeat('🦉', 4096).'"'];
        $result = ['profile'=>$profile, 'workers'=>$workers, 'php'=>PHP_VERSION, 'limit'=>ini_get('memory_limit'),
            'images'=>$expected, 'editTokenBytes'=>array_map('strlen', $tokens), 'phases'=>[]];
        for ($owner = 1; $owner <= $workers; $owner++) {
            $pair = stream_socket_pair(STREAM_PF_UNIX, STREAM_SOCK_STREAM, 0);
            demand($pair !== false, 'Cannot create private control pair.');
            [$server, $client] = $pair;
            $pid = pcntl_fork();
            demand($pid !== -1, 'Cannot fork local session.');
            if (!$pid) {
                try {
                    fclose($server);
                    foreach ($channels as $other) fclose($other);
                    stream_set_timeout($client, 240);
                    session($client, $dir, $owner, $expected, $tokens);
                    exit(0);
                } catch (Throwable $error) {
                    fwrite(STDERR, "$profile worker $owner ".get_class($error).' '.basename($error->getFile())
                        .':'.$error->getLine().' '.$error->getMessage()."\n");
                    exit(1);
                }
            }
            fclose($client);
            stream_set_timeout($server, 240);
            $children[] = $pid;
            $channels[$owner] = $server;
        }
        foreach ($channels as $channel) demand(fgets($channel) === "ready\n", 'Session startup failed.');
        foreach (PHASES as $phase=>$_) $result['phases'][$phase] = collectPhase($channels, $phase);
    } finally {
        foreach ($channels as $channel) fclose($channel);
        $clean = true;
        foreach ($children as $pid) {
            if (pcntl_waitpid($pid, $status) !== $pid || !pcntl_wifexited($status) || pcntl_wexitstatus($status)) $clean = false;
        }
        foreach (['input', 'reference'] as $name) {
            if (is_file("$dir/$name")) unlink("$dir/$name");
        }
        WildernessReuseTrial::destroy($dir);
    }
    demand($clean, 'A session did not exit cleanly.');
    return $result;
}

$mode = $argv[1] ?? '';
$profiles = array_slice($argv, 2);
demand(in_array($mode, ['--smoke', '--twenty', '--narrow-edits'], true) && $profiles && !array_diff($profiles, PROFILES)
    && count($profiles) === count(array_unique($profiles)), 'Choose --smoke, --twenty or --narrow-edits and unique synthetic profiles.');
// Sensitivity study changes only the two warm edit delays. No HTTP route is involved.
define('NARROW_EDITS', $mode === '--narrow-edits');
foreach ($profiles as $profile) {
    echo json_encode(study($profile, $mode === '--smoke' ? 1 : 20), JSON_THROW_ON_ERROR), PHP_EOL;
}
