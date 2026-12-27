<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// One test process per profile. Input is generated locally without a database.
if (PHP_SAPI !== 'cli' || PHP_VERSION !== '8.4.28' || $argc !== 2
    || ini_parse_quantity(ini_get('memory_limit')) !== 128 * 1024 * 1024) {
    throw new RuntimeException('Run one profile on the pinned PHP CLI at 128 MiB.');
}
require_once __DIR__.'/WildernessReuseTrial.php';

function requireReuse(bool $ok, string $message): void
{
    if (!$ok) throw new RuntimeException($message);
}

function verifyRestored(WildernessReuseTrial $trial, array $base, array $expected): int
{
    $raw = hash_init('sha256');
    $size = $largest = 0;
    $restored = $trial->restore(function (string $piece) use (&$size, &$largest, $raw) {
        $length = strlen($piece);
        $size += $length;
        $largest = max($largest, $length);
        hash_update($raw, $piece);
    });
    requireReuse($restored === $base && $size === $base['bytes'] && $size === $expected['bytes']
        && hash_final($raw) === $expected['digest'] && $largest <= CAMPAIGN_PART_BYTES, 'Incorrect restore.');
    return $largest;
}

function runNode(string $script, array $args, string $input, string $output): void
{
    $p = proc_open(['node', __DIR__.'/'.$script, ...$args],
        [0=>['file',$input,'r'], 1=>['file',$output,'w'], 2=>STDERR], $pipes, dirname(__DIR__, 2));
    requireReuse(is_resource($p) && proc_close($p) === 0, 'Cannot construct synthetic profile.');
}

$dir = WildernessReuseTrial::create();
$body = $dir.'/body.json';
$reference = $dir.'/expected.json';
try {
    runNode('wilderness-save-bodies.mjs', [$argv[1]], '/dev/null', $body);
    runNode('wilderness-reuse-expected.mjs', [], $body, $reference);
    $expected = json_decode(file_get_contents($reference), true, 4, JSON_THROW_ON_ERROR);
    $trial = new WildernessReuseTrial($dir, 1);
    $first = $trial->import($body, 'first');
    $initialPeak = memory_get_peak_usage(true);
    $audit = new PDO('sqlite:'.$dir.'/trial.sqlite');
    $stats = 'SELECT count(*) AS pieces, sum(n) AS immutableBytes, max(n) AS maxPiece FROM history';
    $history = $audit->query($stats)->fetch(PDO::FETCH_ASSOC);
    $before = $audit->query('SELECT immutable FROM slot')->fetchColumn();
    requireReuse($first['revision'] === 1, 'Missing initial slot.');
    $largest = verifyRestored($trial, $first, $expected['first']);
    $next = $first;
    $edits = [
        'second'=>['shared', json_encode("Page 2\n\"\\🧵", JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)],
        'third'=>['active', '"'.str_repeat('🦉', 4096).'"'],
        'fourth'=>['shared', $expected['original']],
    ];
    foreach ($edits as $request=>[$field, $token]) {
        $previous = $next;
        $next = $trial->edit($previous, $request, $field, $token);
        requireReuse($next['revision'] === $previous['revision'] + 1 && !$next['replayed'], 'Unexpected revision.');
        $largest = max($largest, verifyRestored($trial, $next, $expected[$request]));
        requireReuse($audit->query($stats)->fetch(PDO::FETCH_ASSOC) === $history
            && $audit->query('SELECT immutable FROM slot')->fetchColumn() === $before, 'History rewritten.');
    }
    requireReuse($audit->query('SELECT count(*) FROM slot')->fetchColumn() === 1
        && $audit->query('SELECT count(*) FROM receipt')->fetchColumn() === 4, 'Slot or receipt count.');
    $report = ['profile'=>$argv[1], 'bytes'=>$first['bytes'], 'restored'=>4, 'maxEmitted'=>$largest,
        'initialPeak'=>$initialPeak, 'peak'=>memory_get_peak_usage(true), 'finalHash'=>$expected['fourth']['digest']] + $history;
} finally {
    unset($audit, $trial);
    foreach ([$body, $reference] as $path) if (is_file($path)) unlink($path);
    WildernessReuseTrial::destroy($dir);
}
echo json_encode($report, JSON_THROW_ON_ERROR), PHP_EOL;
