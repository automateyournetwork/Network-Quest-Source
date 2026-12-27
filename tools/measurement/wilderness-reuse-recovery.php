<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T060 isolated recovery controls. No application database, sessions or HTTP.
if (PHP_SAPI !== 'cli' || $argc !== 1) exit(1);
require_once __DIR__.'/WildernessReuseTrial.php';

use NetworkQuest\WildernessImageReader;

function requireState(bool $ok, string $why): void
{
    if (!$ok) throw new LogicException($why);
}

function refuses(callable $attempt, string $reason, string $type = RuntimeException::class): void
{
    try {
        $attempt();
    } catch (Throwable $error) {
        if (!$error instanceof $type || !str_contains($error->getMessage(), $reason)) throw $error;
        return;
    }
    throw new LogicException('Expected refusal for '.$reason);
}

/** Small controls can invoke the original reader on every complete restore. */
function readTrial(WildernessReuseTrial $trial, array $expected): string
{
    $body = '';
    $summary = $trial->restore(function (string $part) use (&$body) { $body .= $part; });
    requireState($summary === $expected && strlen($body) === $summary['bytes'], 'Unexpected current revision.');
    $read = WildernessImageReader::readNative($body);
    requireState($read->validation->ok && $read->originalBytes === $body && !$read->canReplace
        && !$read->canAutosave, 'Full reader rejected the restore or granted authority.');
    return $body;
}

$dir = WildernessReuseTrial::create();
$draft = $dir.'/draft.json';
$fixtures = __DIR__.'/../../specs/007-network-endless-wilderness/contracts/examples/campaign-';
$source = $fixtures.'maximum.json';
$raw = file_get_contents($source);
try {
    $one = new WildernessReuseTrial($dir, 1);
    $rival = new WildernessReuseTrial($dir, 1);
    $other = new WildernessReuseTrial($dir, 2);
    $audit = new PDO('sqlite:'.$dir.'/trial.sqlite');
    $count = fn (string $table) => $audit->query("SELECT count(*) FROM $table WHERE owner=1")->fetchColumn();
    // Change validly sized bytes after a successful provisional validation.
    file_put_contents($draft, $raw);
    refuses(fn () => $one->import($draft, 'import', null, function () use ($draft, $raw) {
        file_put_contents($draft, substr_replace($raw, '4', strpos($raw, ':3,') + 1, 1));
    }), 'input-changed');
    foreach (['slot','history','receipt'] as $table) requireState($count($table) === 0, 'Leaked import.');
    $a = $one->import($source, 'import');
    $b = $other->import($source, 'import');
    requireState($a['reference'] !== $b['reference'] && $a['adventureId'] === $b['adventureId'], 'Owner binding.');
    requireState(readTrial($one, $a) === $raw && readTrial($other, $b) === $raw, 'Lossy import.');
    refuses(fn () => $one->import($source, 'replacement'), 'occupied');
    $token = '"\\u0061\\n\\ud83e\\uddf5"';
    refuses(fn () => $one->edit($b, 'shared', 'shared', $token), 'base-conflict');
    foreach (['adventureId'=>str_repeat('0',36), 'bytes'=>1, 'revision'=>2, 'reference'=>str_repeat('0',64)] as $key=>$bad) {
        refuses(fn () => $one->edit([$key=>$bad]+$a, 'shared', 'shared', $token), 'base-conflict');
    }
    refuses(fn () => $one->edit($a + ['owner'=>2], 'shared', 'active', $token), 'invalid-base', InvalidArgumentException::class);
    refuses(fn () => $one->edit($a, 'shared', 'archived', $token), 'unsupported-edit', InvalidArgumentException::class);
    $badTokens = ['null','123','[]','{}', ' "x"', '"x" ', '"'.str_repeat('🧵', 4097).'"'];
    foreach ($badTokens as $bad) {
        refuses(fn () => $one->edit($a, 'shared', 'shared', $bad), '', UnexpectedValueException::class);
    }
    foreach (['"\\ud800"', "\"\xff\"", '"a","b"', "\"a\0b\""] as $bad) {
        refuses(fn () => $one->edit($a, 'shared', 'active', $bad), '', JsonException::class);
    }
    refuses(fn () => $one->edit($a, 'shared', 'shared', str_repeat('x', 262145)), 'body-too-large', InvalidArgumentException::class);
    requireState($count('receipt') === 1 && readTrial($one, $a) === $raw, 'Refusal changed slot.');

    // Abort after the pointer and receipt writes. Other sessions see revision 1.
    refuses(fn () => $one->edit($a, 'shared', 'shared', $token, function () use ($rival, $a, $raw, $count) {
        requireState($count('receipt') === 1 && readTrial($rival, $a) === $raw, 'Uncommitted state visible.');
        throw new RuntimeException('abort-test');
    }), 'abort-test');
    requireState($count('receipt') === 1 && readTrial($one, $a) === $raw, 'Incomplete rollback.');
    $one->edit($a, 'shared', 'shared', $token); // Deliberately discard the acknowledgement.
    $one = new WildernessReuseTrial($dir, 1);
    $second = $one->edit($a, 'shared', 'shared', $token);
    requireState($second['replayed'] && $second['revision'] === 2 && $one->lastValidationMs() === 0.0, 'Replay check order.');
    $second['replayed'] = false;
    $restored = readTrial($one, $second);
    requireState(str_contains($restored, $token) && json_decode($restored)->notebook->personalNotes === "a\n🧵", 'Changed token bytes.');
    refuses(fn () => $one->edit($a, 'shared', 'shared', 'false'), 'request-conflict');
    refuses(fn () => $one->edit($a, 'old-tab', 'active', '""'), 'base-conflict');
    requireState(readTrial($other, $b) === $raw, 'Cross-owner mutation.');
    $b2 = $other->edit($b, 'shared', 'active', '"other"');
    requireState($b2['revision'] === 2 && readTrial($one, $second) === $restored, 'Cross-owner receipt.');

    // A second connection wins between validation and the final transaction.
    $winner = null;
    $large = '"'.str_repeat('\\ud83e\\uddf5', 4096).'"';
    $winnerFirst = function () use ($rival, $second, $large, &$winner) {
        $winner = $rival->edit($second, 'winning', 'active', $large);
    };
    refuses(fn () => $one->edit($second, 'losing', 'active', '"other"', null, $winnerFirst), 'base-conflict');
    $third = readTrial($one, $winner);
    requireState($winner['revision'] === 3 && str_contains($third, $large), 'Wrong winning revision.');
    $concurrent = $one->edit($winner, 'together', 'shared', '""', null,
        fn () => $rival->edit($winner, 'together', 'shared', '""'));
    requireState($concurrent['replayed'] && $concurrent['revision'] === 4 && $count('receipt') === 4, 'Double commit.');
    $concurrent['replayed'] = false;
    $fourth = readTrial($one, $concurrent);
    $early = $one->import($source, 'import');
    requireState($early['replayed'] && $early['revision'] === 1 && readTrial($one, $concurrent) === $fourth, 'Rewind.');
    $audit->exec("UPDATE receipt SET expires=0 WHERE owner=1 AND request='shared'");
    refuses(fn () => $one->edit($a, 'shared', 'shared', $token), 'base-conflict');

    // Both kinds of direct start retain pristine earlier selections.
    foreach ([3=>'minimum',4=>'postern'] as $owner=>$fixture) {
        $trial = new WildernessReuseTrial($dir, $owner);
        $base = $trial->import($fixtures.$fixture.'.json', 'import');
        refuses(fn () => $trial->edit($base, 'note', 'shared', '"blocked"'), 'direct-entry');
        $changed = $trial->edit($base, 'note', 'active', $token);
        requireState(str_contains(readTrial($trial, $changed), $token), 'Missing active note.');
    }

    // Exercise reversed note order and significant whitespace without canonicalizing.
    $object = json_decode($raw, false, 64, JSON_THROW_ON_ERROR);
    $notebook = $object->notebook;
    unset($object->notebook);
    $object->notebook = $notebook;
    $pretty = json_encode($object, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)."\n";
    file_put_contents($draft, $pretty);
    $reverse = new WildernessReuseTrial($dir, 5);
    $base = $reverse->import($draft, 'reversed');
    $edited = $reverse->edit($base, 'note', 'shared', '"revised"');
    $object->notebook->personalNotes = 'revised';
    requireState(readTrial($reverse, $edited) === json_encode($object, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)."\n",
        'Wrong location or surrounding whitespace changed.');

    // Published parts reject all in-band writes. Deliberate external damage
    // below removes database guards only inside this disposable fixture.
    foreach (['UPDATE history SET payload=zeroblob(n) WHERE owner=1', 'DELETE FROM history WHERE owner=1',
        'INSERT INTO history SELECT owner,ordinal+100,section,n,digest,payload FROM history WHERE owner=1'] as $sql) {
        refuses(fn () => $audit->exec($sql), 'sealed history', PDOException::class);
    }
    requireState(readTrial($one, $concurrent) === $fourth, 'Unsealed history.');
    $audit->exec("UPDATE slot SET shared='42' WHERE owner=1");
    refuses(fn () => $one->edit($concurrent, 'broken', 'shared', '""'), 'changed-head');
    refuses(fn () => $one->restore(fn () => null), 'changed-head');
    $audit->exec('DROP TRIGGER forbid_delete; DELETE FROM history WHERE owner=2 AND ordinal=0');
    refuses(fn () => $other->restore(fn () => null), 'incomplete-history');
    refuses(fn () => $other->edit($b2, 'broken', 'active', '""'), 'incomplete-history');
    $audit->exec('DROP TRIGGER forbid_update; UPDATE history SET payload=zeroblob(n) WHERE owner=5 AND ordinal=1');
    refuses(fn () => $reverse->restore(fn () => null), 'changed-payload');
    $audit->exec("UPDATE history SET digest=lower(hex(zeroblob(32))) WHERE owner=5 AND ordinal=1");
    refuses(fn () => $reverse->edit($edited, 'broken', 'active', '""'), 'changed-history');
    requireState($count('receipt') === 4, 'Unexpected receipt.');
} finally {
    unset($one, $rival, $other, $audit, $reverse, $trial, $count, $winnerFirst);
    if (is_file($draft)) unlink($draft);
    WildernessReuseTrial::destroy($dir);
}
echo "Passed isolation, lossless recovery, stale edits, receipt replay, direct starts and corruption controls.\n";
