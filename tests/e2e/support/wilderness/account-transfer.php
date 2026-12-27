<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T077 only. The trusted T073 loopback router owns TLS, host, proxy, header
// extraction, synthetic profiles and fixture selection. No installed routes.
use NetworkQuest\{CityRuns, RequestRejected, Router, SaveRepository, SaveValidator, SaveWriteResult,
    Security, SessionContext, WildernessImageReader, WildernessRecords, WildernessReplayService};
use NetworkQuest\Operations\WildernessRecovery;

if (PHP_SAPI !== 'cli-server' || !isset($extension, $directory, $database, $access, $sessions, $security)
    || $extension !== __FILE__ || $path !== $_SERVER['REQUEST_URI']) exit(1);
require_once $root.'/server/src/WildernessReplayService.php';
require_once $root.'/server/src/Operations/PrivatePaths.php';
require_once $root.'/server/src/Operations/WildernessRecovery.php';

$headers = Security::headers($fields);
// Only this test journey replaces an entire campaign between fully granted
// adventures. The private CLI installed all three grants per synthetic owner.
$granted = static function (PDO $db, string $owner): bool {
    $q = $db->prepare('SELECT COUNT(*) FROM test_wilderness_grants
        JOIN test_transfer_grants USING(account_id) WHERE account_id=?');
    $q->execute([$owner]);
    return $q->fetchColumn() === 2;
};
if ($path === Router::API_BASE.'/wilderness/decisions' && $_SERVER['REQUEST_METHOD'] === 'GET') {
    Security::readBody(fopen('php://input', 'rb'), $headers, 0);
    if (isset($headers['origin'])) $security->exactOrigin($headers);
    $access->run(fn () => $sessions->require($headers['cookie'] ?? null, true, $headers['x-csrf-token'] ?? null));
    return (new WildernessReplayService($database, $sessions, $security, $access, $granted))->restore($fields);
}
if ($path !== Router::API_BASE.'/save' || $_SERVER['REQUEST_METHOD'] !== 'PUT'
    || !preg_match('~^application/json(?:;\s*charset=utf-8)?$~iD', $headers['content-type'] ?? '')) {
    throw new RequestRejected('invalid-request');
}
$raw = Security::readBody(fopen('php://input', 'rb'), $headers, SaveValidator::MAX_BYTES);
$prior = $access->run(function () use ($security, $sessions, $headers) {
    $session = $security->mutation($headers, $sessions);
    $security->limit('save', $session, Security::peerAddress($_SERVER));
    return $session;
});
$key = $headers['idempotency-key'] ?? '';
$tag = $headers['if-match'] ?? '';
if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iD', $key)
    || !preg_match('/^"save-([1-9][0-9]{0,15})"$/D', $tag, $m)
    || (int)$m[1] > 9007199254740991 || isset($headers['if-none-match'])) {
    throw new RequestRejected('invalid-request');
}
$reviewed = (int)$m[1];
$mode = $headers['x-save-mode'] ?? '';
$confirmation = $headers['x-confirm-adventure-replacement'] ?? null;
$fingerprint = SaveRepository::fingerprint('PUT', $path, $mode, $confirmation, 'if-match', $tag, $raw);
$generation = $headers['x-save-launch-generation'] ?? null;
if ($generation === '1') $fingerprint = hash('sha256', 'NetworkQuest/web-episode-1/save/1:'.$fingerprint);
$transaction = fn (callable $work) => $access->run(fn () => $database->immediate(
    fn (PDO $db) => $sessions->within($db, $prior, fn (SessionContext $current) => $work($db, $current->accountId))));
$lookup = static function (PDO $db, string $owner) use ($key, $fingerprint, $repository, $generation): ?SaveWriteResult {
    $repository->episodePolicy->checkRequest($db, $generation);
    $q = $db->prepare('SELECT fingerprint,acknowledgement_json FROM write_receipts
        WHERE account_id=? AND request_id=? AND expires_at>?');
    $q->execute([$owner, $key, time()]);
    $ack = $q->fetch();
    if (!$ack) return null;
    if (!hash_equals($ack['fingerprint'], $fingerprint)) return SaveWriteResult::problem('idempotency-conflict');
    return SaveWriteResult::acknowledged(200, json_decode($ack['acknowledgement_json'], true, flags: JSON_THROW_ON_ERROR),
        true, transferSummary(transferSlot($db, $owner)));
};
$result = $transaction($lookup);
if (!$result) {
    // The native reader is a provisional judgement only. The final transaction
    // resolves a newly retained receipt before any rejection or state change.
    $image = WildernessImageReader::readNative($raw)->validation->candidate();
    $result = $transaction(static function (PDO $db, string $owner) use (
        $lookup, $granted, $mode, $confirmation, $reviewed, $image, $raw, $key, $fingerprint
    ): SaveWriteResult {
        if ($ack = $lookup($db, $owner)) return $ack;
        if ($mode !== 'manual' || $confirmation !== 'true') return SaveWriteResult::problem('replacement-confirmation-required');
        if (!$granted($db, $owner)) return SaveWriteResult::problem('episode-access-required');
        $old = transferSlot($db, $owner);
        if ($old['revision'] !== $reviewed) return SaveWriteResult::problem('save-conflict', transferSummary($old));
        if ($old['schema_version'] !== 3 || $old['content_version'] !== '3.0.0' || $old['part_bytes'] !== null
            || $reviewed === 9007199254740991) return SaveWriteResult::problem('stored-version-unsupported');
        // If a decision landed without a save, the old preview can no longer
        // authorize replacement. This trial only accepts fully reconciled slots.
        if ($old['city_epoch'] !== CityRuns::epoch($db, $owner, $old['adventure_id'])
            || $old['wilderness_epoch'] !== WildernessRecords::epoch($db, $owner, $old['adventure_id'])) {
            return SaveWriteResult::problem('save-conflict', transferSummary($old));
        }
        $reader = new WildernessRecovery();
        $reader->checkSlot($db, $old, transferSummary($old));
        $priorHistory = transferHistory($db, $old);
        $run = $image->episodes->spec007->activeRun ?? null;
        if (!$run || $image->episodeId !== 'spec007') return SaveWriteResult::problem('invalid-save');
        $adventure = $image->adventureId;
        // A returning or colliding adventure must reconcile. It cannot import
        // from guest memory over any earlier signature of this same owner.
        $existing = $db->prepare('SELECT 1 FROM wilderness_segments WHERE account_id=? AND adventure_id=? LIMIT 1');
        $existing->execute([$owner, $adventure]);
        if (!strcasecmp($adventure, $old['adventure_id']) || $existing->fetchColumn()
            || CityRuns::load($db, $owner, $adventure)) return SaveWriteResult::problem('save-conflict', transferSummary($old));
        $city = CityRuns::claimed($image);
        foreach ([...$city->archivedRuns, $city->activeRun] as $i=>$record) CityRuns::append($db, $owner, $adventure, $i+1, $record);
        CityRuns::rememberObservations($db, $owner, $image);
        foreach (WildernessRecords::segments($image) as $i=>[$journey, $segment]) {
            WildernessRecords::append($db, $owner, $adventure, $i+1, $journey, $segment);
        }
        $revision = $reviewed + 1;
        $now = time();
        $summary = ['revision'=>$revision, 'etag'=>'"save-'.$revision.'"', 'savedAt'=>gmdate('Y-m-d\TH:i:s\Z', $now),
            'adventureId'=>$adventure, 'episodeId'=>'spec007', 'roomId'=>$run->roomId, 'outcome'=>null,
            'saveSchemaVersion'=>3, 'contentVersion'=>'3.0.0'];
        $hash = hash('sha256', $raw);
        $update = $db->prepare('UPDATE saves SET revision=?,saved_at=?,adventure_id=?,payload_json=?,
            payload_hash=?,summary_json=?,city_epoch=? WHERE account_id=? AND revision=?');
        $update->execute([$revision, $now, $adventure, $raw, $hash, json_encode($summary, JSON_THROW_ON_ERROR),
            CityRuns::epoch($db, $owner, $adventure), $owner, $reviewed]);
        if ($update->rowCount() !== 1) throw new RequestRejected('unavailable');
        WildernessRecords::attach($db, $owner, $image, $revision, $hash);
        // Keep all older lineages and unexpired receipts. Imported guest
        // choices were never separate account operations. Only this save was.
        $db->prepare('DELETE FROM write_receipts WHERE account_id=? AND request_id=? AND expires_at<=?')
            ->execute([$owner, $key, $now]);
        $db->prepare('INSERT INTO write_receipts(account_id,request_id,fingerprint,committed_revision,committed_at,expires_at)
            VALUES(?,?,?,?,?,?)')->execute([$owner, $key, $fingerprint, $revision, $now, $now + 604800]);
        // Test-only independent T075 readback at the last reversible point.
        $reader->checkRecords($db);
        $reader->checkSlot($db, transferSlot($db, $owner), $summary);
        if ($priorHistory !== transferHistory($db, $old)) throw new RequestRejected('unavailable');
        return SaveWriteResult::acknowledged(200, ['requestId'=>$key, 'committedRevision'=>$revision,
            'committedAt'=>$summary['savedAt']], false, $summary);
    });
}
$response = Security::problem(new RequestRejected('invalid-request'));
$response['status'] = $result->status;
if ($result->etag !== null) $response['headers']['ETag'] = $result->etag;
$data = $result->acknowledgement ?? ['code'=>$result->code, 'message'=>$result->message,
    'requestId'=>$response['headers']['X-Request-Id']];
if ($result->status === 412) $data['currentSummary'] = $result->currentSummary;
$response['body'] = json_encode($data, JSON_THROW_ON_ERROR);
return $response;

function transferSlot(PDO $db, string $owner): array
{
    $q = $db->prepare('SELECT * FROM saves WHERE account_id=?');
    $q->execute([$owner]);
    return $q->fetch() ?: throw new RequestRejected('unavailable');
}

function transferSummary(array $slot): array
{
    return array_replace(json_decode($slot['summary_json'], true, flags: JSON_THROW_ON_ERROR), [
        'revision'=>$slot['revision'], 'etag'=>'"save-'.$slot['revision'].'"', 'adventureId'=>$slot['adventure_id'],
        'saveSchemaVersion'=>$slot['schema_version'], 'contentVersion'=>$slot['content_version'],
    ]);
}

/** This private fixture compares every prior lineage row and save receipt
 * around replacement. No extra payload or selectable checkpoint is kept. */
function transferHistory(PDO $db, array $old): array
{
    $history = [];
    foreach (['city_runs', 'city_observations', 'wilderness_segments', 'wilderness_observations'] as $table) {
        $q = $db->prepare("SELECT * FROM $table WHERE account_id=? AND adventure_id=? ORDER BY 3,4,5");
        $q->execute([$old['account_id'], $old['adventure_id']]);
        $history[$table] = hash('sha256', serialize($q->fetchAll(PDO::FETCH_ASSOC)));
    }
    $q = $db->prepare('SELECT * FROM write_receipts WHERE account_id=? AND committed_revision<=? ORDER BY request_id');
    $q->execute([$old['account_id'], $old['revision']]);
    $history['receipts'] = hash('sha256', serialize($q->fetchAll(PDO::FETCH_ASSOC)));
    return $history;
}
