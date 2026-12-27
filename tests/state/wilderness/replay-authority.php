<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T162. Two independent disposable realms of authority per test. The
// identical, otherwise legal verdict arrives before or after retirement.
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessReplays};
use NetworkQuest\{WildernessImageReader, WildernessReplay};

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../../../server/vendor/autoload.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessReplays.php';

function check(bool $ok, string $what): void
{
    if (!$ok) throw new RuntimeException($what);
}

function slot(PDO $db): array
{
    return [
        $db->query('SELECT * FROM saves')->fetchAll(),
        $db->query('SELECT * FROM campaign_save_parts ORDER BY revision, part_index')->fetchAll(),
        $db->query('SELECT * FROM write_receipts ORDER BY request_id')->fetchAll(),
        $db->query('SELECT * FROM city_runs ORDER BY generation')->fetchAll(),
    ];
}

function history(PDO $db): array
{
    return [
        $db->query('SELECT * FROM wilderness_segments ORDER BY ordinal')->fetchAll(),
        $db->query('SELECT * FROM wilderness_operations ORDER BY operation_id')->fetchAll(),
        $db->query('SELECT * FROM wilderness_observations ORDER BY segment_id, position')->fetchAll(),
    ];
}

function conflict(array $response): bool
{
    return $response['status'] === 409
        && json_decode($response['body'], flags: JSON_THROW_ON_ERROR)->code === 'wilderness-conflict';
}

function exercise(stdClass $trial, bool $delayed): array
{
    $fixture = new WildernessChoices();
    try {
        $account = $fixture->owner();
        $ledger = new WildernessReplays($fixture);
        $db = $fixture->fixture->database->connection();
        $send = fn ($wire) => $fixture->submit($account, $wire->body, $wire->operationId);
        $restore = static function () use ($ledger, $account, $db) {
            $before = [slot($db), history($db)];
            $reply = $ledger->restore($account);
            check($reply['status'] === 200 && [slot($db), history($db)] === $before, 'Restore failed or wrote data');
            return json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
        };
        check($fixture->seed($account, $trial->unsigned)['status'] === 201, 'Unsigned W09');
        $opening = slot($db);
        check(count($opening[0]) === 1 && count(history($db)[1]) === 0, 'Expected one slot and no decisions');
        $first = $send($trial->firstAccord);
        check($first['status'] === 200 && slot($db) === $opening && count(history($db)[1]) === 1, 'First Accord');

        $action = $trial->action;
        $decision = $trial->decision;
        $operation = $decision->operationId;
        $nextRun = $decision->runId ?? null;
        if ($delayed) {
            // W24 was prepared on this same revision. Neither a prior verdict,
            // an obsolete save revision nor a spent operation ID can block it.
            $receipt = $ledger->submit($account, $trial->prepared, $action, $operation, $decision->segmentId, $nextRun);
            $prior = history($db);
            check($receipt['status'] === 200 && count($prior[0]) === 2 && count($prior[1]) === 2
                && $prior[0][0]['verdict'] === null && $prior[0][1]['verdict'] === null, 'Unsigned retirement');
            $rechecked = false;
            $response = $fixture->submit($account, $trial->firstVerdict->body, $trial->firstVerdict->operationId,
                beforeRecheck:static function () use (&$rechecked) { $rechecked = true; });
            check($rechecked && conflict($response) && slot($db) === $opening && history($db) === $prior,
                'Late first signature was not fenced');
            return ['delayed'=>$restore()];
        }

        $verdict = $send($trial->firstVerdict);
        check($verdict['status'] === 200 && slot($db) === $opening && count(history($db)[1]) === 2, 'First verdict');
        $signed = json_decode($trial->firstVerdict->body, flags: JSON_THROW_ON_ERROR)->proof;
        // Only an explicit save changes the slot. Leave this exact, still
        // fully valid, signed W24 in place through all three next decisions.
        check($fixture->seed($account, $signed, 1)['status'] === 200, 'Save the signed W24');
        $saved = slot($db);
        $old = $restore();
        check(count($saved[0]) === 1 && $saved[0][0]['revision'] === 2 && $old->epoch === 2
            && !$old->changes && !$old->missingObservationIds, 'Signed save not current');
        $restart = WildernessReplays::command($signed, $action, $decision->segmentId, $nextRun, 2);
        $receipt = $ledger->send($account, $restart, $operation);
        check($receipt['status'] === 200 && slot($db) === $saved, 'Retire signed segment');
        $prior = history($db);
        check(count($prior[0]) === 2 && count($prior[1]) === 3, 'Expected one retirement');
        $fresh = $restore();
        $candidate = WildernessReplay::apply($signed, $action, $operation, $decision->segmentId, $nextRun);
        check($candidate == $trial->fresh, 'Server restart differs from guest');
        $unchanged = static function (string $what) use ($db, $prior, $saved) {
            check(slot($db) === $saved && history($db) === $prior, $what);
        };
        check(conflict($fixture->seed($account, $signed, 2)), 'Old W24 replaced a restarted expedition');
        $unchanged('Rejected replacement wrote data');
        foreach ([[$trial->firstAccord, $first], [$trial->firstVerdict, $verdict]] as [$wire, $original]) {
            $again = $send($wire);
            check($again['status'] === 200 && $again['body'] === $original['body'], 'Changed old receipt');
            $unchanged('Old acknowledgement wrote data');
            check(conflict($fixture->submit($account, $wire->body.' ', $wire->operationId)), 'Changed bytes accepted');
            $unchanged('Changed bytes wrote data');
        }
        check($ledger->send($account, $restart, $operation)['body'] === $receipt['body'], 'Changed replay receipt');
        $unchanged('Duplicate replay wrote data');
        check($restore() == $fresh, 'Older receipts reactivated credit');

        $second = $send($trial->secondAccord);
        check($second['status'] === 200 && slot($db) === $saved && count(history($db)[1]) === 4, 'Second Accord');
        $assigned = $restore();
        $prior = history($db);
        // All local links are consistent. Only the recorded observation
        // identities distinguish this exchange of two O23 witnesses.
        $edited = json_decode($trial->exchange->body, flags: JSON_THROW_ON_ERROR)->proof;
        check(WildernessImageReader::readNative(json_encode($edited, JSON_THROW_ON_ERROR))->validation->ok,
            'Exchange is not a valid local image');
        check(conflict($send($trial->exchange)) && history($db) === $prior && slot($db) === $saved,
            'Observation identity was rebound across segments');
        $last = $send($trial->secondVerdict);
        $completed = history($db);
        check($last['status'] === 200 && count($completed[0]) === 2 && count($completed[1]) === 5
            && $completed[0][0] === $prior[0][0] && slot($db) === $saved, 'Second verdict');
        $signedAgain = $restore();
        check($send($trial->secondVerdict)['body'] === $last['body'] && slot($db) === $saved
            && history($db) === $completed, 'Duplicate verdict wrote data');

        $final = json_decode($trial->secondVerdict->body, flags: JSON_THROW_ON_ERROR)->proof;
        check($fixture->seed($account, $final, 2)['status'] === 200, 'Explicit replacement after replay');
        $updated = slot($db);
        check(count($updated[0]) === 1 && $updated[0][0]['revision'] === 3 && history($db) === $completed,
            'Expected only a new save revision');
        check(conflict($fixture->seed($account, $signed, 3)) && slot($db) === $updated
            && history($db) === $completed, 'Retired replacement changed the new save');
        return ['old'=>$old, 'fresh'=>$fresh, 'assigned'=>$assigned, 'signed'=>$signedAgain, 'saved'=>$restore()];
    } finally {
        unset($restore, $unchanged, $db, $ledger, $send);
        $fixture->close();
    }
}

$trial = json_decode(stream_get_contents(STDIN), flags: JSON_THROW_ON_ERROR);
echo json_encode(exercise($trial, false) + exercise($trial, true), JSON_THROW_ON_ERROR);
