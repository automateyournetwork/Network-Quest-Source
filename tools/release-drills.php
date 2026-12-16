<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// LOCAL ISOLATED release drills for IC-T165 (rollout), IC-T167 (restore) and IC-T168 (rollback).
// Usage: php tools/release-drills.php <rollout|restore|rollback|all> --root=/abs/new/dir --out=/abs/existing/dir [--keep]
// Each drill gets a new private directory below --root. Nothing outside it is written except the JSON report in --out.
require __DIR__ . '/drill/DrillKit.php';
require __DIR__ . '/drill/Rollout.php';
foreach (['Restore', 'Rollback'] as $f) if (is_file(__DIR__ . "/drill/$f.php")) require __DIR__ . "/drill/$f.php";

use NetworkQuest\Drill\{Kit, Rollout, Restore, Rollback};

if (PHP_SAPI !== 'cli') exit(2);
$which = $argv[1] ?? '';
$opts = ['keep' => false];
foreach (array_slice($argv, 2) as $a) {
    if ($a === '--keep') $opts['keep'] = true;
    elseif (preg_match('/^--(root|out)=(\/.+)$/D', $a, $m)) $opts[$m[1]] = $m[2];
    else { fwrite(STDERR, "Unknown option\n"); exit(2); }
}
if (!in_array($which, ['rollout', 'restore', 'rollback', 'all'], true) || !isset($opts['root'], $opts['out']) || !is_dir($opts['out'])) {
    fwrite(STDERR, "Usage: release-drills.php <rollout|restore|rollback|all> --root=/abs/new/dir --out=/abs/existing/dir [--keep]\n"); exit(2);
}
if (PHP_VERSION !== '8.4.28') { fwrite(STDERR, "Pinned PHP 8.4.28 required.\n"); exit(2); }
$ok = true;
foreach ($which === 'all' ? ['rollout', 'restore', 'rollback'] : [$which] as $name) {
    $root = rtrim($opts['root'], '/') . '/' . $name;
    $report = match ($name) { 'rollout' => Rollout::run($root, $opts['keep']), 'restore' => Restore::run($root, $opts['keep']), 'rollback' => Rollback::run($root, $opts['keep']) };
    $data = $report->toArray();
    $data['facts']['serviceSource'] = Kit::service() === Kit::repo() . '/server' ? 'checkout source tree' : 'extracted release archive ' . getenv('NQ_DRILL_PACKAGE');
    file_put_contents($opts['out'] . '/' . $name . '.json', json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n");
    fwrite(STDERR, sprintf("%s: %d checks, %d failed\n", $name, $data['counts']['checks'], $data['counts']['failed']));
    $ok = $ok && $data['passed'];
}
exit($ok ? 0 : 1);
