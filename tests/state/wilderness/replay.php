<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// One disposable account per process. Read the seed, then one line per real
// T067 command so a lost response can be retried against the same database.
use NetworkQuest\WildernessReplay;
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessReplays};

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../../../server/vendor/autoload.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessReplays.php';

[$source, $mode] = json_decode(fgets(STDIN), flags: JSON_THROW_ON_ERROR);
$fixture = new WildernessChoices();
try {
    $owner = $fixture->owner();
    $history = new WildernessReplays($fixture);
    if ($fixture->seed($owner, $source)['status'] !== 201) throw new RuntimeException('Seed failed');
    $db = $fixture->fixture->database->connection();
    $slot = fn () => array_map(fn ($table) => $db->query("SELECT * FROM $table")->fetchAll(PDO::FETCH_ASSOC),
        ['saves', 'campaign_save_parts', 'write_receipts', 'city_runs']);
    $prior = $slot();
    $expected = $prior;
    if ($mode === 'denied') $fixture->grant($owner['accountId'], false);
    $actor = $mode === 'other' ? $fixture->owner('42') : $owner;
    $receipt = null;
    while (($line = fgets(STDIN)) !== false) {
        $request = json_decode($line, flags: JSON_THROW_ON_ERROR);
        $operation = $request->operationId;
        $result = $history->send($actor, $request->body, $operation);
        if ($slot() !== $expected) throw new RuntimeException('Replay changed the slot or staged parts');
        $decisions = $next = null;
        if ($result['status'] === 200) {
            if ($receipt !== null && $receipt !== $result['body']) throw new RuntimeException('Receipt changed');
            $receipt = $result['body'];
            $body = json_decode($request->body, flags: JSON_THROW_ON_ERROR);
            $next = WildernessReplay::apply($source, 'replay', $operation, $body->nextSegmentId, $body->nextRunId);
            // The negative save control stages each part before its final 409.
            // Check those temporary bytes separately from the published rows.
            if ($fixture->seed($owner, $source, 1)['status'] !== 409) throw new RuntimeException('Retired slot accepted');
            $expected[1] = [...$prior[1], ...array_map(fn ($part) => array_replace($part, ['revision'=>2]), $prior[1])];
            if ($history->send($owner, $request->body.' ', $operation)['status'] !== 409) {
                throw new RuntimeException('Altered operation accepted');
            }
            if ($mode === 'revoked') $fixture->grant($owner['accountId'], false);
            $read = $history->restore($owner);
            if ($read['status'] !== ($mode === 'revoked' ? 403 : 200)) throw new RuntimeException('Restore failed');
            if ($read['status'] === 200) {
                $decisions = json_decode($read['body'], flags: JSON_THROW_ON_ERROR);
                if ($decisions->epoch !== $decisions->savedEpoch + 1 || count($decisions->changes) !== 1
                    || $decisions->changes[0]->operationId !== $operation
                    || $decisions->savedSegmentId !== $source->episodes->spec007->activeRun->activeSegment->segmentId
                    || $decisions->active->runId !== $body->nextRunId || $decisions->active->segmentId !== $body->nextSegmentId
                    || (array)$decisions->active->proofReferences !== []) throw new RuntimeException('Wrong restore');
            }
        }
        $count = $db->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn();
        if ($slot() !== $expected || $count !== (int)($receipt !== null)) throw new RuntimeException('Unexpected write');
        echo json_encode(['decisions'=>$decisions, 'status'=>$result['status'], 'next'=>$next,
            'body'=>json_decode($result['body'], flags: JSON_THROW_ON_ERROR)], JSON_THROW_ON_ERROR)."\n";
    }
} finally {
    unset($history, $slot, $db);
    $fixture->close();
}
