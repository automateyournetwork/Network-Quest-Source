<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T220. Send only synthetic campaign bytes through the issued routes on a fresh SQLite database.
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessHttp as Http, WildernessReplays};
use NetworkQuest\{AccountDeletion, RecoveryAccountAccess, Security};
use NetworkQuest\Routes\Account;
use NetworkQuest\{SaveValidator, WildernessImageReader, WildernessOrigins, WildernessRecords};

if (PHP_SAPI !== 'cli' || $argc !== 2 || $argv[1] !== '--synthetic') exit(1);
require_once __DIR__.'/../../../server/vendor/autoload.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessHttp.php';
require_once __DIR__.'/../../../server/tests/Support/WildernessReplays.php';

const WIRE = JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;

function check(bool $condition, string $why): void
{
    if (!$condition) throw new RuntimeException($why);
}

/** Validate exact historical bytes before inspecting the client's native image.
 * The old PHP reader returns the source untouched. The v2 projection comes
 * from the native reader's origin rules and is compared on the client. */
function compare(stdClass $row): array
{
    $source = base64_decode($row->source, true);
    $before = SaveValidator::readHistorical($source);
    check($before->originalBytes === $source && !$before->canAutosave && !$before->canReplace,
        'Historical reader changed the source or offered a write');
    $image = $before->forMigration();
    check($image !== null && $before->validation->candidateJson === $source, 'Historical source rejected');
    $bytes = base64_decode($row->native, true);
    $after = WildernessImageReader::readNative($bytes);
    check($after->originalBytes === $bytes && !$after->canAutosave && !$after->canReplace && $after->validation->ok,
        'Native projection rejected');
    $old = SaveValidator::readHistorical($bytes);
    check($old->migrationBlock === 'schema-version' && $old->forMigration() === null
        && $old->originalBytes === $bytes && !$old->canReplace && !$old->canAutosave, 'Old reader accepted v3');
    $projection = WildernessOrigins::project($after->validation->candidate(), 2);
    return [$image->saveSchemaVersion, $image->contentVersion, $projection];
}

/** End only this disposable session. No cookies, CSRF values or deletion tokens cross the CLI. */
function leave(Http $http, array $owner, bool $delete): array
{
    $fixture = $http->game->fixture;
    $db = $http->db();
    $security = new Security($fixture->database, $fixture->origin, $fixture->config['rateKey']);
    $access = new RecoveryAccountAccess($fixture->database, $fixture->ledger);
    $deletion = new AccountDeletion($fixture->database, $fixture->sessions, $security, $access, $fixture->ledger);
    $account = new Account($fixture->database, $fixture->sessions, $security, $access, $deletion);
    $fields = $owner['fields'] + ['Content-Length'=>'0'];
    if ($delete) {
        // A fresh same-account synthetic proof, matching WildernessDeletionTest.
        $db->prepare('INSERT INTO delete_reauth_proofs VALUES(?,?,?,?)')
            ->execute([$owner['context']->idHash, $owner['id'], time(), time() + 300]);
        $fields += ['X-Deletion-Receipt'=>Security::token(), 'X-Confirm-Account-Deletion'=>'delete-my-account'];
    }
    $headers = [];
    foreach ($fields as $name=>$value) $headers[] = [$name, $value];
    $rows = static function () use ($db): array {
        $out = [];
        foreach (['saves', 'write_receipts', 'city_runs', 'wilderness_segments', 'wilderness_operations',
            'wilderness_observations'] as $table) {
            $out[$table] = $db->query("SELECT * FROM $table")->fetchAll(PDO::FETCH_ASSOC);
            sort($out[$table]);
        }
        return $out;
    };
    $before = $rows();
    $body = fopen('php://memory', 'r');
    try {
        $response = $account->handle($delete ? 'DELETE' : 'POST', $delete ? '/account' : '/logout',
            '', $headers, $body, '192.0.2.92');
    } finally {
        fclose($body);
    }
    check($response['status'] === 204 && $response['body'] === '', 'Session action declined');
    check($delete ? !array_filter($rows()) : $rows() === $before, 'Session action damaged the expected history');
    check($http->get($owner)['status'] === 401 && $http->get($owner, '/wilderness/decisions')['status'] === 401,
        'Retired session still sees the slot');
    return ['status'=>$response['status'], 'headers'=>['Cache-Control'=>$response['headers']['Cache-Control']]];
}

function journey(stdClass $story): array
{
    $http = new Http();
    try {
        $owner = $http->owner('92', $story->google);
        $get = fn () => $http->get($owner);
        $read = static function () use ($get, $http, $owner): array {
            $save = $get();
            $decisions = $http->get($owner, '/wilderness/decisions');
            Http::json($save, 200);
            Http::json($decisions, 200);
            return compact('save', 'decisions');
        };
        $save = static function (stdClass $image, int $revision) use ($http, $owner): void {
            $result = $http->put($owner, json_encode($image, WIRE), $revision);
            $ack = Http::json($result, $revision ? 200 : 201);
            check($ack->committedRevision === $revision + 1, 'Unexpected slot revision');
        };
        $operation = static function (string $path, string $body, string $key) use ($http, $owner, $get): void {
            $before = $get();
            $send = fn () => $http->request('POST', $path, $owner['fields'] + ['Idempotency-Key'=>$key], $body);
            $first = $send();
            $again = $send();
            Http::json($first, 200);
            Http::json($again, 200);
            check($again['body'] === $first['body'], 'Retry after a lost reply changed the receipt');
            check($get()['body'] === $before['body'], 'Decision changed saved bytes');
        };
        $sign = static function (stdClass $image, string $action, int $revision) use ($operation, $story): void {
            $key = $image->episodes->spec007->activeRun->activeSegment->choices->$action->operationId;
            $body = $story->commands->$action ?? WildernessChoices::command($image, $action, $revision);
            $operation('/wilderness/choice', $body, $key);
        };
        $empty = $get();
        Http::json($empty, 404, 'save-not-found');
        $save($story->unsigned, 0);
        $sign($story->accord, WildernessRecords::ACCORD, 1);
        $accord = $read();
        if (isset($story->recovered)) {
            // Both signatures are newer than the one W09 snapshot. No W24
            // save has ever existed here. Compare the ledger with the
            // original station observations before writing another revision.
            $sign($story->verdict, WildernessRecords::VERDICT, 1);
            $verdict = $read();
            $rows = $http->db()->query('SELECT observation_id,digest,stale FROM wilderness_observations
                ORDER BY position')->fetchAll(PDO::FETCH_NUM);
            $evidence = $story->verdict->episodes->spec007->activeRun->activeSegment->journal->evidence;
            check($rows === array_map(fn ($e) => [strtolower($e->id), WildernessRecords::observationDigest($e),
                $e->staleReason], $evidence), 'Changed observation digest, identity or ordering');
            $save($story->recovered, 1);
            $saved = $read();
            return compact('accord', 'verdict', 'saved');
        }
        // The losing tab presents a different, individually valid accord for the same base.
        $other = $story->opposite->episodes->spec007->activeRun->activeSegment->choices;
        $key = $other->{WildernessRecords::ACCORD}->operationId;
        $rival = $http->request('POST', '/wilderness/choice', $owner['fields'] + ['Idempotency-Key'=>$key],
            WildernessChoices::command($story->opposite));
        Http::json($rival, 409, 'wilderness-conflict');
        check($read()['decisions']['body'] === $accord['decisions']['body'], 'Second accord changed the winner');
        $save($story->hearing, 1);
        $sign($story->verdict, WildernessRecords::VERDICT, 2);
        $verdict = $read();
        $save($story->verdict, 2);
        $complete = $read();
        $current = $story->verdict;
        $v2 = json_encode(WildernessOrigins::project($current, 2), WIRE);
        check(SaveValidator::readHistorical($v2)->forMigration() !== null, 'Old client fixture invalid');
        Http::json($http->put($owner, $v2, 3, replace:true), 422, 'stored-version-unsupported');
        check($get()['body'] === $complete['save']['body'], 'Old client replaced a v3 slot');
        $steps = [];
        foreach ($story->steps as $step) {
            $action = $step->action;
            $d = $step->decision;
            $raw = WildernessReplays::command($current, $action, $d->segmentId, $d->runId ?? null, 3, $story->base ?? null);
            if (isset($story->base)) {
                $review = json_decode($raw, flags: JSON_THROW_ON_ERROR);
                $review->attachProof = true;
                $review->proof = $step->proof;
                $raw = json_encode($review, WIRE);
            }
            $operation('/wilderness/replay', $raw, $d->operationId);
            $steps[] = $read();
            Http::json($http->put($owner, json_encode($current, WIRE), 3), 409, 'wilderness-conflict');
            $current = $step->next;
        }
        $save($current, 3);
        $saved = $read();
        $db = $http->db();
        check($db->query('SELECT COUNT(*) FROM saves')->fetchColumn() === 1, 'Multiple account saves');
        check($db->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn() === 2 + count($steps),
            'Lost or duplicated operation');
        $exit = leave($http, $owner, $story->delete);
        return compact('empty', 'accord', 'verdict', 'complete', 'steps', 'saved', 'exit');
    } finally {
        unset($db, $get, $read, $save, $operation, $sign);
        $http->close();
    }
}

while (($line = fgets(STDIN)) !== false) {
    $story = json_decode($line, flags: JSON_THROW_ON_ERROR);
    echo json_encode(isset($story->source) ? compare($story) : journey($story), WIRE), PHP_EOL;
}
