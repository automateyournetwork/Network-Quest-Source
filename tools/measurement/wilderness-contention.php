<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// EW-T060 part 2. Exercise the same bounded lock as the deep cohorts, locally.

use NetworkQuest\Tests\Support\WildernessCapacity;

require_once __DIR__.'/wilderness-timing.php';
checkTiming($argc === 1, 'Run without arguments.');

$sample = ['responses'=>[], 'failures'=>[], 'validationMs'=>0.0, 'rateWaitMs'=>0.0, 'unavailableWaitMs'=>0.0];
// An unrelated failure must stay visible, even with the identical message.
foreach ([new RuntimeException('Recovery barrier is unavailable.'), new PDOException('Unrelated failure')] as $failure) {
    try {
        timedRequest($sample, 'commit', 200, fn () => throw $failure);
        throw new LogicException('Exception was hidden.');
    } catch (RuntimeException $caught) {
        checkTiming($failure === $caught && !$sample['responses'], 'Unexpected conversion.');
    }
}

$old = wildernessCampaignBody('over', campaignNode());
$next = wildernessCampaignBody('unicode', campaignNode());
$key = '70000000-0000-4000-8000-000000000002';
$fixture = WildernessCapacity::fixture();
try {
    $auth = $fixture->fields($fixture->account('7001'));
    $handler = new WildernessCapacity($fixture);
    $first = timedPhase('save', $handler, $auth, $old, 2);
    checkTiming($first['ok'], 'First save failed.');
    $condition = $auth + ['If-Match'=>'"save-1"'];
    $manifest = ['bytes'=>strlen($next), 'sha256'=>hash('sha256', $next)];
    foreach (str_split($next, CAMPAIGN_PART_BYTES) as $i=>$part) {
        $headers = $condition + ['X-Save-Part'=>(string)$i, 'X-Save-Bytes'=>(string)$manifest['bytes'],
            'X-Save-Sha256'=>$manifest['sha256']];
        $staged = $handler->request('PUT', '/save/part', $headers, '{"data":"'.base64_encode($part).'"}');
        checkTiming($staged['status'] === 204, 'Staging failed.');
    }

    // The held lock belongs to a separate ledger handle. First exercise the
    // issued handler on the same manifest and observe its public refusal.
    $control = $fixture->ledger->exclusive(fn () => $handler->request('PUT', '/save',
        $condition + ['X-Save-Mode'=>'manual', 'Idempotency-Key'=>$key],
        json_encode(['parts'=>$manifest], JSON_THROW_ON_ERROR)));
    checkTiming($control['status'] === 503 && $control['headers']['retry-after'] === '1'
        && json_decode($control['body'], true, flags: JSON_THROW_ON_ERROR)['code'] === 'unavailable',
        'Unexpected issued response.');

    $receipts = fn () => $fixture->database->connection()
        ->query('SELECT committed_revision FROM write_receipts ORDER BY committed_revision')->fetchAll(PDO::FETCH_COLUMN);
    $commit = fn () => $handler->seed($auth, 1, $key, $next);
    $attempt = 0;
    $read = $sample;
    $response = timedRequest($sample, 'commit', 200, function () use (
        &$attempt, $fixture, $commit, $handler, $auth, $old, $receipts, &$read
    ) {
        if (++$attempt === 1) return $fixture->ledger->exclusive($commit);
        // Before any retry can change the slot, read the original image through
        // its manifest and both parts. No receipt for the refused request.
        timedRestore($handler, $auth, $old, 2, $read);
        checkTiming($receipts() === [1], 'Refusal changed the receipt history.');
        return $commit();
    });
    $event = $sample['failures'][0];
    checkTiming($attempt === 2 && $sample['responses'] === ['commit-503'=>1, 'commit-200'=>1]
        && $event['source'] === 'recovery-barrier' && $event['status'] === $control['status']
        && $event['retryAfterSeconds'] === (int)$control['headers']['retry-after'] && $event['elapsedMs'] >= 750
        && $sample['unavailableWaitMs'] >= 1250 && $sample['rateWaitMs'] === 0.0, 'Incorrect refusal or wait.');
    $fresh = json_decode($response['body'], true, flags: JSON_THROW_ON_ERROR);
    $again = json_decode($commit()['body'], true, flags: JSON_THROW_ON_ERROR);
    checkTiming(!$fresh['replayed'] && $again['replayed'] && $fresh['requestId'] === $key
        && $again['requestId'] === $key && $fresh['committedRevision'] === 2 && $again['committedRevision'] === 2
        && $again['committedAt'] === $fresh['committedAt'] && $receipts() === [1,2], 'Retry did not commit once.');
    timedRestore(new WildernessCapacity($fixture), $auth, $next, 6, $read, 2);
    echo json_encode(['issuedStatus'=>$control['status'], 'failure'=>$event, 'waitMs'=>round($sample['unavailableWaitMs'], 3),
        'responses'=>$sample['responses'], 'restoredRevisions'=>[1,2], 'receiptRevisions'=>$receipts(),
        'replayed'=>$again['replayed']], JSON_THROW_ON_ERROR)."\n";
} finally {
    $fixture->close();
}
