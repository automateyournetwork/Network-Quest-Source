<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Run in a fresh pinned PHP process per profile. Generate the draft outside the timer.
if (PHP_SAPI !== 'cli' || $argc !== 3 || PHP_VERSION !== '8.4.28'
    || ini_parse_quantity(ini_get('memory_limit')) !== 128 * 1024 * 1024) {
    throw new RuntimeException('Use the pinned 128 MiB CLI with a profile and a synthetic file.');
}
require_once __DIR__ . '/WildernessBoundedReader.php';

[, $profile, $file] = $argv;
if (!in_array($profile, ['story', 'below', 'boundary', 'over', 'unicode', 'escaped', 'deep', 'deep-escaped',
    'combined', 'combined-escaped', 'saturated', 'saturated-escaped'], true)) {
    throw new InvalidArgumentException('Choose a synthetic profile.');
}
$start = hrtime(true);
$report = WildernessBoundedReader::inspect($file);
$time = (hrtime(true) - $start) / 1e6;
$peak = memory_get_peak_usage(true);
if ($report['bytes'] !== filesize($file) || $report['sha256'] !== hash_file('sha256', $file)
    || !$report['sharedAllowed']) throw new RuntimeException('Size, digest or lineage mismatch.');
$input = fopen($file, 'rb');
foreach (['shared','active'] as $name) {
    $range = $report['notes'][$name];
    if (fseek($input, $range['offset']) !== 0) throw new RuntimeException('Missing note range.');
    $raw = fread($input, $range['length']);
    if (strlen($raw) !== $range['length']) throw new RuntimeException('Truncated note range.');
    WildernessBoundedReader::note($raw);
}
fclose($input);
echo json_encode(['profile'=>$profile, 'milliseconds'=>round($time, 3), 'peakBytes'=>$peak] + $report, JSON_THROW_ON_ERROR), PHP_EOL;
