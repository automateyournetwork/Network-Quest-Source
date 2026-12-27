<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Local T068 control for the three outputs of review/decision-history.mjs.
// No player data, external database, service, login or route.

use NetworkQuest\Tests\Support\{WildernessChoices, WildernessHistory};
use NetworkQuest\WildernessRecords;

if (PHP_SAPI !== 'cli' || $argc !== 3 || !in_array($argv[1], ['--synthetic','--synthetic-faults'], true)) exit(1);
require_once __DIR__.'/../../server/tests/Support/WildernessHistory.php';

function checkHistory(bool $ok, string $reason): void
{
    if (!$ok) throw new LogicException($reason);
}

/** Escaped trial only. Change one scalar without changing its length, ID,
 * JSON type or compact representation. Restore the original test bytes. */
function interruptHistory(WildernessChoices $x, array $auth, string $wire, string $key): void
{
    $db = $x->fixture->database->connection();
    $owner = $auth['accountId'];
    $q = $db->prepare('SELECT part_index,payload FROM campaign_save_parts WHERE account_id=?
        AND revision=1 ORDER BY part_index DESC');
    $q->execute([$owner]);
    while ($row = $q->fetch(PDO::FETCH_ASSOC)) {
        $at = strpos($row['payload'], '\u001f');
        if ($at !== false) break;
    }
    $q->closeCursor();
    checkHistory((bool)$row, 'Expected escaped text in a published part.');
    $write = $db->prepare('UPDATE campaign_save_parts SET payload=CAST(? AS BLOB)
        WHERE account_id=? AND revision=1 AND part_index=?');
    $put = fn (string $bytes) => $write->execute([$bytes, $owner, $row['part_index']]);
    $bad = substr_replace($row['payload'], '\u001e', $at, 6);
    try {
        $late = $x->submit($auth, $wire, $key, beforeRecheck:fn () => $put($bad));
        checkHistory($late['status'] === 400 && $x->submit($auth, $wire, $key)['status'] === 400, 'Accepted changed bytes.');
    } finally {
        $put($row['payload']);
    }
    $inside = false;
    $interrupted = $x->submit($auth, $wire, $key, beforeCommit:function (PDO $db) use (&$inside) {
        $inside = $db->query('SELECT count(*) FROM wilderness_operations')->fetchColumn() === 1
            && $db->query('SELECT accord IS NOT NULL FROM wilderness_segments ORDER BY ordinal DESC LIMIT 1')->fetchColumn() === 1;
        throw new RuntimeException('Controlled interruption.');
    });
    checkHistory($inside && $interrupted['status'] === 503
        && $db->query('SELECT count(*) FROM wilderness_operations')->fetchColumn() === 0, 'Receipt rollback failed.');
}

/** Compare the source file to every original stored byte without joining the parts. */
function savedHistory(PDO $db, string $owner, string $path, array $expected): array
{
    $result = [];
    foreach (['saves','write_receipts','city_runs','city_observations','city_operations','test_wilderness_grants'] as $table) {
        $q = $db->prepare("SELECT * FROM $table WHERE account_id=?");
        $q->execute([$owner]);
        $result[$table] = $q->fetchAll(PDO::FETCH_ASSOC);
    }
    checkHistory(count($result['saves']) === 1 && count($result['write_receipts']) === 1, 'Slot count changed.');
    $slot = $result['saves'][0];
    checkHistory($slot['revision'] === 1 && $slot['payload_hash'] === $expected['sha256']
        && ($slot['part_bytes'] ?? strlen($slot['payload_json'])) === $expected['bytes']
        && json_decode($slot['summary_json'])->roomId === 'spec007:W09', 'Wrong published slot.');
    $q = $db->prepare('SELECT * FROM campaign_save_parts WHERE account_id=? ORDER BY part_index');
    $q->execute([$owner]);
    $file = fopen($path, 'rb');
    try {
        $index = 0;
        if (!$expected['parts']) checkHistory(stream_get_contents($file) === $slot['payload_json'], 'Changed inline bytes.');
        else checkHistory($slot['payload_json'] === '{}', 'Duplicate image.');
        while ($row = $q->fetch(PDO::FETCH_ASSOC)) {
            checkHistory($row['revision'] === 1 && $row['sha256'] === $expected['sha256'] && $row['part_index'] === $index
                && $row['payload'] === fread($file, 192000), 'Changed part '.$index);
            $index++;
        }
        checkHistory($index === $expected['parts'] && fread($file, 1) === '', 'Wrong part count or length.');
    } finally {
        fclose($file);
    }
    return $result;
}

checkHistory(ini_parse_quantity(ini_get('memory_limit')) === 128 * 1024 * 1024, 'Use default 128 MiB PHP.');
$prefix = $argv[2];
foreach (['slot','accord','verdict'] as $part) {
    $file = $prefix.'.'.$part;
    checkHistory(stream_is_local($file) && !str_contains($file, '://') && is_file($file)
        && ($part === 'slot' || filesize($file) <= 262144), 'Expected local synthetic inputs.');
}
$path = $prefix.'.slot';
$x = new WildernessChoices();
try {
    $auth = $x->owner();
    $other = $x->owner('42');
    $owner = $auth['accountId'];
    $db = $x->fixture->database->connection();
    $meta = WildernessHistory::seed($x, $auth, $path);
    checkHistory(hash_file('sha256', $path) === $meta['sha256'] && filesize($path) === $meta['bytes'], 'Seed changed bytes.');
    $before = savedHistory($db, $owner, $path, $meta);
    $segments = fn () => $db->query('SELECT * FROM wilderness_segments ORDER BY ordinal')->fetchAll(PDO::FETCH_ASSOC);
    $initial = $segments();
    $active = array_pop($initial);
    checkHistory($initial && $active['accord'] === null && $active['verdict'] === null, 'Expected an unsigned return.');
    $report = ['profile'=>basename($prefix), 'segments'=>count($initial) + 1] + $meta;
    $receipts = [];
    foreach (['accord'=>WildernessRecords::ACCORD, 'verdict'=>WildernessRecords::VERDICT] as $field=>$action) {
        $wire = file_get_contents($prefix.'.'.$field);
        $command = json_decode($wire, flags: JSON_THROW_ON_ERROR);
        $proof = $command->proof;
        $decision = $proof->choices->$action;
        $key = $decision->operationId;
        checkHistory($command->base === $meta['sha256'] && $command->action === $action, 'Wrong command.');
        $wrong = str_replace($command->base, str_repeat('0', 64), $wire);
        checkHistory($x->submit($auth, $wrong, $key)['status'] === 409, 'Accepted the wrong digest.');
        if ($argv[1] === '--synthetic-faults' && $field === 'accord') {
            interruptHistory($x, $auth, $wire, $key);
            checkHistory($segments() === [...$initial, $active] && savedHistory($db, $owner, $path, $meta) === $before,
                'Interruption changed the slot or ledger.');
            $report['refusedDamageAndRolledBack'] = true;
        }
        $start = hrtime(true);
        $reply = $x->submit($auth, $wire, $key);
        $ms = round((hrtime(true) - $start) / 1e6, 3);
        $report[$field] = ['requestBytes'=>strlen($wire), 'milliseconds'=>$ms];
        checkHistory($reply['status'] === 200, 'Rejected '.$field.' with '.$reply['status']);
        $ack = json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
        checkHistory($ack->signature == $decision && $ack->action === $action && $ack->revision === 1
            && $ack->operationId === $key && $ack->adventureId === $proof->adventureId
            && $ack->runId === $proof->runId && $ack->segmentId === $proof->segmentId, 'Wrong signature or receipt.');
        $current = $segments();
        $now = array_pop($current);
        checkHistory($current === $initial && json_decode($now[$field]) == $decision, 'Changed decision lineage.');
        $active[$field] = $now[$field];
        checkHistory($active === $now, 'Unexpected active segment change.');
        checkHistory(savedHistory($db, $owner, $path, $meta) === $before, 'Changed a save, grant, receipt or city record.');
        checkHistory($x->submit($other, $wire, $key)['status'] === 412, 'Another owner obtained a receipt.');
        checkHistory($x->submit($auth, $wire.' ', $key)['status'] === 409, 'Replayed different bytes.');
        $receipts[$key] = [$wire, $reply['body']];
    }
    $x->grant($owner, false);
    foreach ($receipts as $key=>[$wire, $body]) {
        $retry = $x->submit($auth, $wire, $key);
        checkHistory($retry['status'] === 200 && $retry['body'] === $body, 'Lost a receipt on exact retry.');
        $q = $db->prepare('SELECT receipt FROM wilderness_operations WHERE account_id=? AND operation_id=?');
        $q->execute([$owner, $key]);
        checkHistory($q->fetchColumn() === $body, 'Wrong durable receipt.');
    }
    checkHistory($db->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn() === 2, 'Extra receipt.');
    $report['peakBytes'] = memory_get_peak_usage(true);
    echo json_encode($report, JSON_THROW_ON_ERROR), PHP_EOL;
} finally {
    unset($q, $segments, $db);
    $x->close();
}
