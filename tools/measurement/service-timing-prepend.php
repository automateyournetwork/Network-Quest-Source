<?php
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Measurement-only auto_prepend_file for the isolated campaign profile. It records one line per PHP request
// (method, route, final status, in-PHP service milliseconds, wall-clock end) and never any header, cookie or body.
$nqStart = hrtime(true);
register_shutdown_function(static function () use ($nqStart): void {
    $log = getenv('NQ_SERVICE_LOG');
    if (!is_string($log) || $log === '') return;
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    $line = json_encode(['method' => $_SERVER['REQUEST_METHOD'] ?? '', 'route' => is_string($path) ? $path : '',
        'status' => http_response_code(), 'serviceMs' => (hrtime(true) - $nqStart) / 1e6,
        'endEpochMs' => microtime(true) * 1000, 'peakMemoryBytes' => memory_get_peak_usage(true)], JSON_THROW_ON_ERROR) . "\n";
    file_put_contents($log, $line, FILE_APPEND | LOCK_EX);
});
