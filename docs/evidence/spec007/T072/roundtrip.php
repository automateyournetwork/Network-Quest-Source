<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Only disposable test accounts. The host owns the earlier-level grants.
use NetworkQuest\Tests\Support\{WildernessCapacity, WildernessChoices, WildernessReplays};

if (PHP_SAPI !== 'cli' || $argc !== 2 || $argv[1] !== '--synthetic') exit(1);
$root = dirname(__DIR__, 4);
require_once $root.'/server/vendor/autoload.php';
require_once $root.'/server/tests/Support/WildernessReplays.php';

function accepted(array $reply, int $status = 200): stdClass
{
    if ($reply['status'] !== $status) throw new RuntimeException("Expected $status, got ".$reply['status'].' '.$reply['body']);
    return json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
}

function records(PDO $db, array $tables): array
{
    $rows = [];
    foreach ($tables as $name) $rows[$name] = $db->query("SELECT * FROM $name ORDER BY 1,2,3")->fetchAll(PDO::FETCH_ASSOC);
    return $rows;
}

$input = json_decode(stream_get_contents(STDIN), flags: JSON_THROW_ON_ERROR);
$choices = new WildernessChoices();
try {
    $account = $choices->owner('72');
    $db = $choices->fixture->database->connection();
    $reader = new WildernessCapacity($choices->fixture);
    $replay = new WildernessReplays($choices);
    $city = ['city_runs','city_observations','city_operations'];
    $slot = ['saves','campaign_save_parts','write_receipts',...$city];
    $all = [...$slot,'wilderness_segments','wilderness_observations','wilderness_operations'];
    accepted($choices->seed($account, $input->initial), 201);
    $before = records($db, $slot);
    $receipts = [];
    foreach ($input->decisions as $action => $image) {
        $receipt = accepted($choices->sign($account, $image, $action));
        $receipts[] = $receipt->signature;
    }
    $overlay = accepted($replay->restore($account));
    if ($before !== records($db, $slot)) throw new LogicException('An operation wrote to the slot or earlier history.');
    $commit = accepted($choices->seed($account, $input->manual, 1));
    $saved = records($db, $all);
    if (array_intersect_key($before, array_flip($city)) !== records($db, $city)) throw new LogicException('City history changed.');
    if (count($saved['saves']) !== 1 || count($saved['write_receipts']) !== 2) throw new LogicException('Unexpected slot or receipt count.');
    if (count($saved['wilderness_operations']) !== count($receipts)) throw new LogicException('Lost operation.');

    foreach ($input->invalid as $attempt) {
        $response = accepted($choices->seed($account, $attempt, 2), 422);
        if ($response->code !== 'invalid-save') throw new LogicException('Expected an invalid evidence refusal.');
    }
    if (isset($input->rebound)) {
        $response = accepted($choices->seed($account, $input->rebound, 2), 409);
        if ($response->code !== 'wilderness-conflict') throw new LogicException('Expected a recorded visit conflict.');
    }
    $reply = $reader->request('GET', '/save', $account['fields']);
    $read = accepted($reply);
    $restored = accepted($replay->restore($account));
    if ($saved !== records($db, $all)) throw new LogicException('A read or failed proposal changed stored history.');
    if ($saved['saves'][0]['payload_json'] !== json_encode($read->snapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) {
        throw new LogicException('GET did not restore the published bytes.');
    }
    echo json_encode(['signatures'=>$receipts, 'prior'=>$overlay->active, 'changes'=>$overlay->changes,
        'revision'=>$commit->committedRevision, 'etag'=>$reply['headers']['etag'], 'summary'=>$read->summary,
        'snapshot'=>$read->snapshot, 'restored'=>$restored], JSON_THROW_ON_ERROR);
} finally {
    unset($db, $reader, $replay);
    $choices->close();
}
