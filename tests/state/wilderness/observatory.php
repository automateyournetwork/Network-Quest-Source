<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Exercise the exact replay command against T068. Disposable CLI accounts only.
use NetworkQuest\{WildernessImageReader, WildernessReplay};
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessReplays};

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../../../server/vendor/autoload.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessReplays.php';

[$source, $request, $mode] = json_decode(stream_get_contents(STDIN), flags: JSON_THROW_ON_ERROR);
$fixture = new WildernessChoices();
try {
    $owner = $fixture->owner();
    $history = new WildernessReplays($fixture);
    if ($fixture->seed($owner, $source)['status'] !== 201) throw new RuntimeException('Seed failed');
    $db = $fixture->fixture->database->connection();
    $slot = fn () => $db->query('SELECT * FROM saves')->fetchAll(PDO::FETCH_ASSOC);
    $prior = $slot();
    if ($mode === 'denied') $fixture->grant($owner['accountId'], false);
    $send = fn () => $history->send($owner, $request->body, $request->operationId);
    $result = $send();
    $decisions = null;
    if ($result['status'] === 200) {
        $body = json_decode($request->body, flags: JSON_THROW_ON_ERROR);
        $next = WildernessReplay::apply($source, 'return', $request->operationId, $body->nextSegmentId);
        if (!WildernessImageReader::readNative(json_encode($next, JSON_THROW_ON_ERROR))->validation->ok) {
            throw new RuntimeException('Returned image invalid');
        }
        if ($mode === 'retired') {
            $second = $history->submit($owner, $next, 'return', '15800000-0000-4000-8000-000000000001',
                '15800000-0000-4000-8000-000000000002');
            if ($second['status'] !== 200) throw new RuntimeException('Second return failed');
        }
        if ($fixture->seed($owner, $source, 1)['status'] !== 409) throw new RuntimeException('Stale slot accepted');
        if ($mode === 'revoked') $fixture->grant($owner['accountId'], false);
        $read = $history->restore($owner);
        if ($read['status'] !== ($mode === 'revoked' ? 403 : 200)) throw new RuntimeException('Restore failed');
        if ($read['status'] === 200) $decisions = json_decode($read['body'], flags: JSON_THROW_ON_ERROR);
        $fixture->grant($owner['accountId'], false);
        $again = $send();
        if ($again['status'] !== 200 || $again['body'] !== $result['body']) throw new RuntimeException('Receipt changed');
        $altered = $history->send($owner, $request->body.' ', $request->operationId);
        if ($altered['status'] !== 409) throw new RuntimeException('Altered operation accepted');
    }
    $count = $db->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn();
    if ($slot() !== $prior || $count !== ($mode === 'retired' ? 2 : (int)($result['status'] === 200))) {
        throw new RuntimeException('Unexpected write');
    }
    echo json_encode(['decisions'=>$decisions, 'status'=>$result['status'],
        'body'=>json_decode($result['body'], flags: JSON_THROW_ON_ERROR)], JSON_THROW_ON_ERROR);
} finally {
    unset($history, $slot, $send, $db);
    $fixture->close();
}
