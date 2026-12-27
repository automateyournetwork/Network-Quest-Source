<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060. Isolated fault controls for the CLI import experiment.
if (PHP_SAPI !== 'cli' || $argc !== 1) exit(1);
require_once __DIR__.'/WildernessImportTrial.php';

function verifyImport(bool $ok, string $why): void
{
    if (!$ok) throw new LogicException($why);
}

function refusedImport(callable $attempt, string $reason): void
{
    try {
        $attempt();
    } catch (Throwable $error) {
        if (!str_contains($error->getMessage(), $reason)) throw $error;
        return;
    }
    throw new LogicException('Expected a refusal for '.$reason);
}

/** The parent has no open SQLite connections during each fork. */
function interruptImport(callable $attempt, int $code): void
{
    $pid = pcntl_fork();
    if ($pid === -1) throw new RuntimeException('Cannot start child.');
    if ($pid === 0) {
        try {
            $attempt();
        } catch (Throwable $error) {
            fwrite(STDERR, $error->getMessage()."\n");
        }
        exit(1);
    }
    verifyImport(pcntl_waitpid($pid, $status) === $pid && pcntl_wifexited($status)
        && pcntl_wexitstatus($status) === $code, 'Child did not exit at the specified checkpoint.');
}

function importBody(string $raw): string
{
    return json_encode(['data'=>base64_encode($raw)], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

function stageImport(WildernessImportTrial $trial, string $raw, string $id = 'first'): string
{
    $s = $trial->begin($id, strlen($raw), hash('sha256', $raw));
    foreach (str_split($raw, CAMPAIGN_PART_BYTES) as $i=>$part) {
        $s = $trial->put($s['ticket'], $i, importBody($part));
        verifyImport($s['next'] === $i + 1, 'Incorrect progress.');
    }
    return $s['ticket'];
}

function readImport(WildernessImportTrial $trial, string $raw, int $revision = 1): array
{
    $digest = hash_init('sha256');
    $ack = $trial->restore(function (string $piece) use ($digest) {
        verifyImport(strlen($piece) <= CAMPAIGN_PART_BYTES, 'Unbounded restore.');
        hash_update($digest, $piece);
    });
    verifyImport($ack['revision'] === $revision && !$ack['replayed'] && $ack['bytes'] === strlen($raw)
        && hash_final($digest) === hash('sha256', $raw), 'Restore differs from expected bytes.');
    return $ack;
}

function checkEmptyImport(string $dir, int $owner, int $parts): void
{
    $reader = new WildernessImportTrial($dir, $owner);
    refusedImport(fn () => $reader->restore(fn () => throw new LogicException('Leaked payload.')), 'empty-slot');
    $db = new PDO('sqlite:'.$dir.'/trial.sqlite');
    foreach (['slot','history','receipt'] as $table) {
        $query = $db->prepare("SELECT count(*) FROM $table WHERE owner=?");
        $query->execute([$owner]);
        verifyImport($query->fetchColumn() === 0, 'Leaked '.$table);
    }
    $query = $db->prepare('SELECT count(*) FROM transfer_part JOIN transfer USING(ticket) WHERE owner=?');
    $query->execute([$owner]);
    verifyImport($query->fetchColumn() === $parts, 'Wrong number of staged parts.');
}

verifyImport(ini_parse_quantity(ini_get('memory_limit')) === 134217728, 'Expected 128 MiB.');
$raw = wildernessCampaignBody('over');
$sha = hash('sha256', $raw);
[$one, $two] = array_map('importBody', str_split($raw, CAMPAIGN_PART_BYTES));
verifyImport(strlen($raw) === 262145 && strlen($one) === 256011, 'Unexpected boundary fixture.');
$dir = WildernessImportTrial::create();
try {
    // No ticket or progress object passes through the child exit.
    interruptImport(function () use ($dir, $raw, $sha, $one) {
        $x = new WildernessImportTrial($dir, 1);
        $manifest = $x->begin('first', strlen($raw), $sha);
        $x->put($manifest['ticket'], 0, $one);
        exit(71);
    }, 71);
    checkEmptyImport($dir, 1, 1);
    $x = new WildernessImportTrial($dir, 1);
    $s = $x->begin('first', strlen($raw), $sha);
    $ticket = $s['ticket'];
    verifyImport($s['next'] === 1 && $s['parts'] === 2 && $s['base'] === 0 && $s['finished'] === 0
        && $x->resume($ticket) === $s && $x->put($ticket, 0, $one) === $s, 'Lost progress on reopen or retry.');
    refusedImport(fn () => $x->begin('first', strlen($raw), str_repeat('a', 64)), 'manifest-conflict');
    refusedImport(fn () => $x->begin('first', strlen($raw) + 1, $sha), 'manifest-conflict');
    refusedImport(fn () => $x->begin('other', strlen($raw), $sha), 'manifest-conflict');
    refusedImport(fn () => $x->put($ticket, 0, importBody(str_repeat('a', CAMPAIGN_PART_BYTES))), 'part-conflict');
    refusedImport(fn () => $x->put($ticket, 2, $two), 'part-order');
    refusedImport(fn () => $x->put($ticket, 1, $one), 'part-length');
    refusedImport(fn () => $x->put($ticket, 1, $two.' '), 'invalid-body');
    refusedImport(fn () => $x->put($ticket, 1, '{"data":"AB=="}'), 'invalid-body');
    refusedImport(fn () => $x->put($ticket, 1, '{"data":"","data":""}'), 'invalid-body');
    refusedImport(fn () => $x->put($ticket, 1, importBody(str_repeat('a', 192001))), 'invalid-body');
    refusedImport(fn () => $x->put($ticket, 1, str_repeat('x', 262144)), 'invalid-body');
    refusedImport(fn () => $x->put($ticket, 1, str_repeat('x', 262145)), 'body-too-large');
    refusedImport(fn () => $x->commit($ticket), 'incomplete');
    $other = new WildernessImportTrial($dir, 2);
    refusedImport(fn () => $other->resume($ticket), 'unknown-ticket');
    refusedImport(fn () => $other->put($ticket, 1, $two), 'unknown-ticket');
    refusedImport(fn () => $other->cancel($ticket), 'unknown-ticket');
    refusedImport(fn () => $other->commit($ticket), 'unknown-ticket');
    $complete = $x->put($ticket, 1, $two);
    verifyImport($complete['next'] === 2 && $x->put($ticket, 0, $one) === $complete, 'Staged part lost.');
    unset($x, $other);
    checkEmptyImport($dir, 1, 2);

    // Exit inside 075's final transaction, after writing both slot and receipt.
    interruptImport(function () use ($dir, $ticket) {
        $x = new WildernessImportTrial($dir, 1);
        $x->commit($ticket, function () use ($dir) {
            checkEmptyImport($dir, 1, 2);
            exit(72);
        });
    }, 72);
    checkEmptyImport($dir, 1, 2);

    // Lose the acknowledgement after COMMIT and recover from a fresh process.
    interruptImport(function () use ($dir, $ticket) {
        $x = new WildernessImportTrial($dir, 1);
        $x->commit($ticket);
        exit(73);
    }, 73);
    $x = new WildernessImportTrial($dir, 1);
    $first = readImport($x, $raw);
    $again = $x->commit($ticket);
    verifyImport($again['replayed'] && $again == ['replayed'=>true] + $first && $x->lastValidationMs() === 0.0
        && $x->resume($ticket)['finished'] === 1, 'Lost acknowledgement.');
    refusedImport(fn () => $x->begin('replace', strlen($raw), $sha), 'occupied');
    refusedImport(fn () => $x->cancel($ticket), 'occupied');
    refusedImport(fn () => $x->put($ticket, 1, $two), 'occupied');
    $audit = new PDO('sqlite:'.$dir.'/trial.sqlite');
    verifyImport($audit->query('SELECT count(*) FROM transfer_part')->fetchColumn() === 0
        && $audit->query('SELECT count(*) FROM receipt')->fetchColumn() === 1, 'Draft or duplicate receipt retained.');
    $slot = new WildernessReuseTrial($dir, 1);
    $edited = $slot->edit($first, 'edit', 'active', '"after"');
    verifyImport($x->commit($ticket) === $again && $x->restore(fn () => null) === $edited
        && $edited['revision'] === 2, 'Receipt retry rewound a subsequent edit.');
    $audit->exec('UPDATE receipt SET expires=0 WHERE owner=1');
    refusedImport(fn () => $x->commit($ticket), 'occupied');
    verifyImport($x->restore(fn () => null) === $edited, 'Expired receipt overwrote current slot.');

    // A complete, correctly sized but corrupted part never reaches the reader.
    $other = new WildernessImportTrial($dir, 2);
    refusedImport(fn () => $other->begin('first', 0, $sha), 'invalid-manifest');
    refusedImport(fn () => $other->begin('first', strlen($raw), strtoupper($sha)), 'invalid-manifest');
    refusedImport(fn () => $other->begin('', strlen($raw), $sha), 'invalid-manifest');
    $t = $other->begin('first', strlen($raw), $sha)['ticket'];
    refusedImport(fn () => $other->put($t, 1, $two), 'part-order');
    $other->put($t, 0, $one);
    $other->put($t, 1, importBody(substr($raw, CAMPAIGN_PART_BYTES, -1).'!'));
    refusedImport(fn () => $other->commit($t), 'digest-mismatch');
    checkEmptyImport($dir, 2, 2);
    refusedImport(fn () => $audit->exec('UPDATE transfer_part SET payload=zeroblob(1)'), 'fixed-part');
    refusedImport(fn () => $audit->exec('DELETE FROM transfer_part'), 'active-part');
    $other->cancel($t);
    checkEmptyImport($dir, 2, 0);
    $bad = str_replace('"saveSchemaVersion":3', '"saveSchemaVersion":4', $raw);
    verifyImport($raw !== $bad && strlen($bad) === strlen($raw), 'Unchanged invalid fixture.');
    $t = stageImport($other, $bad, 'bad-schema');
    refusedImport(fn () => $other->commit($t), 'Invalid image');
    checkEmptyImport($dir, 2, 2);
    $other->cancel($t);

    // The transfer is cancelled and recreated with identical bytes after
    // validation. The earlier ticket must fail inside the publication lock.
    $old = stageImport($other, $raw);
    $rival = new WildernessImportTrial($dir, 2);
    $fresh = null;
    $swap = function () use ($rival, $old, $raw, &$fresh) {
        $rival->cancel($old);
        $fresh = stageImport($rival, $raw);
    };
    refusedImport(fn () => $other->commit($old, null, $swap), 'stale-import');
    checkEmptyImport($dir, 2, 2);
    refusedImport(fn () => $other->commit($old), 'unknown-ticket');
    $race = $other->commit($fresh, null, fn () => $rival->commit($fresh));
    verifyImport($race['replayed'] && $race['reference'] !== $again['reference']
        && $race == ['replayed'=>true] + readImport($other, $raw), 'Concurrent commit was not idempotent.');
    refusedImport(fn () => $x->commit($fresh), 'unknown-ticket');

    // Another valid first write wins between validation and publication.
    $third = new WildernessImportTrial($dir, 3);
    $t = stageImport($third, $raw);
    $winner = new WildernessReuseTrial($dir, 3);
    $file = __DIR__.'/../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json';
    refusedImport(fn () => $third->commit($t, null, fn () => $winner->import($file, 'winner')), 'occupied');
    refusedImport(fn () => $third->resume($t), 'occupied');
    refusedImport(fn () => $third->commit($t), 'occupied');
    readImport($third, file_get_contents($file));

    // Real save limiter, no injected time. Avoid crossing a minute boundary during the short burst.
    if (time() % 60 >= 57) sleep(3);
    $fourth = new WildernessImportTrial($dir, 4);
    for ($i = 0; $i < 58; ++$i) $t = $fourth->begin('limit', strlen($raw), $sha)['ticket'];
    $fourth->put($t, 0, $one);
    $fourth->put($t, 1, $two);
    $fourth = new WildernessImportTrial($dir, 4);
    try {
        $fourth->commit($t);
        throw new LogicException('Request 61 reached publication.');
    } catch (WildernessImportWait $wait) {
        verifyImport($wait->getCode() === 429 && $wait->retryAfter >= 1 && $wait->retryAfter <= 60, 'Wrong rate response.');
    }
    checkEmptyImport($dir, 4, 2);
    verifyImport($fourth->resume($t)['next'] === 2, 'Wait lost progress.');
    $fifth = new WildernessImportTrial($dir, 5);
    $fifth->commit(stageImport($fifth, $raw));
    readImport($fifth, $raw);
    verifyImport($audit->query('PRAGMA integrity_check')->fetchColumn() === 'ok'
        && $audit->query('PRAGMA foreign_key_check')->fetchAll() === [], 'Database consistency.');
    $report = ['bytes'=>strlen($raw), 'sha256'=>$sha, 'maxPartBody'=>strlen($one), 'exits'=>[71,72,73],
        'resumedAt'=>1, 'lostReplyRevision'=>$again['revision'], 'currentRevision'=>$edited['revision'],
        'limitedRequest'=>61, 'retryAfter'=>$wait->retryAfter, 'peakAllocated'=>memory_get_peak_usage(true),
        'php'=>PHP_VERSION, 'sqlite'=>$audit->query('SELECT sqlite_version()')->fetchColumn()];
} finally {
    unset($x, $slot, $other, $rival, $swap, $audit, $third, $winner, $fourth, $fifth);
    WildernessImportTrial::destroy($dir);
}
echo json_encode($report + ['cleaned'=>!file_exists($dir)], JSON_THROW_ON_ERROR)."\n";
