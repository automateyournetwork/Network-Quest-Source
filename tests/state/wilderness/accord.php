<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// CLI only. Exercise the exact client bytes against T068 and a disposable slot.
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessReplays};

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../../../server/vendor/autoload.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessReplays.php';

[$image, $request, $mode] = json_decode(stream_get_contents(STDIN), flags: JSON_THROW_ON_ERROR);
$fixture = new WildernessChoices();
try {
    $owner = $fixture->owner();
    $db = $fixture->fixture->database->connection();
    if ($mode === 'unsaved') {
        $segment = $image->episodes->spec007->activeRun->activeSegment;
        $missing = array_pop($segment->journal->evidence)->id;
        unset($segment->proofs->{'spec007:O09'});
    }
    if ($fixture->seed($owner, $image)['status'] !== 201) throw new RuntimeException('Seed failed');
    $slot = fn () => $db->query('SELECT * FROM saves')->fetchAll(PDO::FETCH_ASSOC);
    $prior = $slot();
    if ($mode === 'denied') $fixture->grant($owner['accountId'], false);
    $send = fn () => $fixture->submit($owner, $request->body, $request->operationId);
    $result = $send();
    $decisions = null;
    if ($result['status'] === 200) {
        $history = new WildernessReplays($fixture);
        if ($mode === 'retired') {
            $signed = json_decode($request->body, flags: JSON_THROW_ON_ERROR)->proof;
            $returned = $history->submit($owner, $signed, 'return', '11700000-0000-4000-8000-000000000001',
                '11700000-0000-4000-8000-000000000002');
            if ($returned['status'] !== 200) throw new RuntimeException('Return failed');
        }
        if ($mode === 'revoked') $fixture->grant($owner['accountId'], false);
        $read = $history->restore($owner);
        if ($read['status'] !== ($mode === 'revoked' ? 403 : 200)) throw new RuntimeException('Restore failed');
        if ($read['status'] === 200) $decisions = json_decode($read['body'], flags: JSON_THROW_ON_ERROR);
        if (isset($missing) && ($decisions->missingObservationIds !== [$missing]
            || isset($decisions->active->proofReferences->{'spec007:O09'}))) throw new RuntimeException('Unsaved reading lost');
        $fixture->grant($owner['accountId'], false);
        $again = $send();
        if ($again['status'] !== 200 || $again['body'] !== $result['body']) throw new RuntimeException('Receipt changed');
    }
    $count = $db->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn();
    if ($slot() !== $prior || $count !== ($mode === 'retired' ? 2 : (int)($result['status'] === 200))) throw new RuntimeException('Unexpected write');
    echo json_encode(['decisions'=>$decisions, 'status'=>$result['status'], 'body'=>json_decode($result['body'], flags: JSON_THROW_ON_ERROR)], JSON_THROW_ON_ERROR);
} finally {
    unset($history, $slot, $send, $db);
    $fixture->close();
}
