<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T161. One disposable account per pair. The client supplies exact request
// bodies, never expected results, account data or paths to storage.
use NetworkQuest\WildernessImageReader;
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessReplays, WildernessVerdictCases};

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../../../server/vendor/autoload.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessReplays.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessVerdictCases.php';

function saved(PDO $db): array
{
    return [
        $db->query('SELECT * FROM saves')->fetchAll(),
        $db->query('SELECT * FROM campaign_save_parts ORDER BY part_index')->fetchAll(),
        $db->query('SELECT * FROM write_receipts ORDER BY request_id')->fetchAll(),
        $db->query('SELECT * FROM city_runs ORDER BY generation')->fetchAll(),
    ];
}

function decisions(PDO $db): array
{
    return [
        $db->query('SELECT * FROM wilderness_segments ORDER BY ordinal')->fetchAll(),
        $db->query('SELECT * FROM wilderness_operations ORDER BY operation_id')->fetchAll(),
        $db->query('SELECT * FROM wilderness_observations ORDER BY position')->fetchAll(),
    ];
}

[$request, $attempts] = json_decode(stream_get_contents(STDIN), flags: JSON_THROW_ON_ERROR);
$proof = json_decode($request->body, flags: JSON_THROW_ON_ERROR)->proof;
$fixture = new WildernessChoices();
try {
    $owner = $fixture->owner();
    $db = $fixture->fixture->database->connection();
    // Begin at W09. The Accord is a real protected decision newer than the
    // saved slot. The Harbor cannot assert it solely by including its UUID.
    if ($fixture->seed($owner, WildernessVerdictCases::observatory($proof))['status'] !== 201) {
        throw new RuntimeException('Could not seed the unsigned Observatory');
    }
    $slot = saved($db);
    $accord = $fixture->sign($owner, WildernessVerdictCases::observatory($proof, true));
    $prior = decisions($db);
    if ($accord['status'] !== 200 || saved($db) !== $slot || count($slot[0]) !== 1
        || count($prior[0]) !== 1 || $prior[0][0]['verdict'] !== null || count($prior[1]) !== 1) {
        throw new RuntimeException('Expected only a signed Accord and one unchanged slot');
    }

    $results = [];
    foreach ($attempts as $i => $attempt) {
        $candidate = json_decode($attempt->body, flags: JSON_THROW_ON_ERROR)->proof;
        $native = WildernessImageReader::readNative(json_encode($candidate, JSON_THROW_ON_ERROR))->validation;
        $rechecked = false;
        $response = $fixture->submit($owner, $attempt->body, $attempt->operationId, beforeRecheck:
            static function () use (&$rechecked) { $rechecked = true; });
        if (!$rechecked || saved($db) !== $slot || decisions($db) !== $prior) {
            throw new RuntimeException("Attempt $i skipped the receipt recheck or changed progress");
        }
        $problem = json_decode($response['body'], flags: JSON_THROW_ON_ERROR);
        $results[] = [$native->code ?? 'ready', $native->path, $response['status'], $problem->code ?? null];
    }

    // Submit the original bytes last. No rejection can occupy the operation
    // key or close the hearing. An identical retry must return the same receipt.
    $accepted = $fixture->submit($owner, $request->body, $request->operationId);
    $committed = decisions($db);
    $receipt = json_decode($accepted['body'], flags: JSON_THROW_ON_ERROR);
    $again = $fixture->submit($owner, $request->body, $request->operationId);
    $restore = (new WildernessReplays($fixture))->restore($owner);
    if ($accepted['status'] !== 200 || $again['status'] !== 200 || $again['body'] !== $accepted['body']
        || $restore['status'] !== 200 || count($committed[1]) !== 2 || count($committed[0]) !== 1
        || json_decode($committed[0][0]['verdict'], flags: JSON_THROW_ON_ERROR) != $receipt->signature
        || decisions($db) !== $committed || saved($db) !== $slot) {
        throw new RuntimeException('Expected one verdict, a stable receipt and the original slot');
    }
    echo json_encode(['attempts'=>$results, 'status'=>$accepted['status'], 'body'=>$receipt,
        'decisions'=>json_decode($restore['body'], flags: JSON_THROW_ON_ERROR)], JSON_THROW_ON_ERROR);
} finally {
    unset($db);
    $fixture->close();
}
