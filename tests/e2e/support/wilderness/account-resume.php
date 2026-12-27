<?php
declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// T076 only. Included after the T073 loopback proxy, host and header checks.
// The installed service has no Wilderness writer.
use NetworkQuest\{RequestRejected, Router, SaveRepository, SaveValidator, SaveWriteResult, Security,
    SessionContext, WildernessChoiceService, WildernessImageReader, WildernessOrigins, WildernessRecords,
    WildernessReplayService};

if (PHP_SAPI !== 'cli-server' || ($extension ?? null) !== __FILE__
    || !isset($config, $root, $database, $sessions, $access, $fields, $path, $repository)
    || $_SERVER['REQUEST_URI'] !== $path) throw new RequestRejected('invalid-request');
require_once $root.'/server/src/WildernessChoiceService.php';
require_once $root.'/server/src/WildernessReplayService.php';

$granted = static function (PDO $db, string $owner): bool {
    $query = $db->prepare('SELECT 1 FROM test_wilderness_grants WHERE account_id=?');
    $query->execute([$owner]);
    return $query->fetchColumn() === 1;
};
$target = $_SERVER['REQUEST_METHOD'].' '.substr($path, strlen(Router::API_BASE));
$stream = fopen('php://input', 'rb');
$peer = Security::peerAddress($_SERVER);
$headers = Security::headers($fields);
$generation = $headers['x-save-launch-generation'] ?? null;
$repository->episodePolicy->checkRequest($database->connection(), $generation);
if ($target === 'GET /resume/decisions') {
    Security::readBody($stream, $headers, 0);
    if (isset($headers['origin'])) $security->exactOrigin($headers);
    return (new WildernessReplayService($database, $sessions, $security, $access, $granted))->restore($fields);
}
if ($target === 'POST /resume/choice') {
    return (new WildernessChoiceService($database, $sessions, $security, $access, $granted))->submit($fields, $stream, $peer);
}
if ($target !== 'PUT /save') throw new RequestRejected('invalid-request');
if (isset($headers['if-none-match'])) {
    // The actual Spec006 route owns the initial two-realm save.
    return $router->handleServer($_SERVER, $fields, $stream);
}

// One manual inline v2-to-v3 update on the same adventure. No replacement,
// earlier-world edit, signed import, automatic save or multipart publication.
$key = $headers['idempotency-key'] ?? '';
if (($headers['if-match'] ?? '') !== '"save-1"' || ($headers['x-save-mode'] ?? '') !== 'manual'
    || isset($headers['x-confirm-adventure-replacement'])
    || !preg_match('~^application/json(?:;\s*charset=utf-8)?$~iD', $headers['content-type'] ?? '')
    || !preg_match('/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iD', $key)) {
    throw new RequestRejected('invalid-request');
}
$raw = Security::readBody($stream, $headers, SaveValidator::MAX_BYTES);
$prior = $access->run(function () use ($security, $headers, $sessions, $peer) {
    $session = $security->mutation($headers, $sessions);
    $security->limit('save', $session, $peer);
    return $session;
});
$transaction = fn (callable $work) => $access->run(fn () => $database->immediate(
    fn (PDO $db) => $sessions->within($db, $prior, fn (SessionContext $s) => $work($db, $s->accountId))));
$fingerprint = SaveRepository::fingerprint('PUT', $path, 'manual', null, 'if-match', '"save-1"', $raw);
$receipt = static function (PDO $db, string $owner) use ($key, $fingerprint, $repository, $generation): ?SaveWriteResult {
    $repository->episodePolicy->checkRequest($db, $generation);
    $query = $db->prepare('SELECT r.fingerprint,r.acknowledgement_json,s.summary_json FROM write_receipts r
        JOIN saves s USING(account_id) WHERE r.account_id=? AND r.request_id=? AND r.expires_at>?');
    $query->execute([$owner, $key, time()]);
    if (!$row = $query->fetch()) return null;
    if (!hash_equals($row['fingerprint'], $fingerprint)) return SaveWriteResult::problem('idempotency-conflict');
    return SaveWriteResult::acknowledged(200, json_decode($row['acknowledgement_json'], true, flags:JSON_THROW_ON_ERROR),
        true, json_decode($row['summary_json'], true, flags:JSON_THROW_ON_ERROR));
};
$write = $transaction($receipt);
if (!$write) {
    $candidate = WildernessImageReader::readNative($raw)->validation->candidate();
    $write = $transaction(static function (PDO $db, string $owner) use ($candidate, $raw, $fingerprint, $key, $receipt, $granted) {
        if ($known = $receipt($db, $owner)) return $known;
        if (!$granted($db, $owner)) throw new RequestRejected('forbidden');
        $query = $db->prepare('SELECT * FROM saves WHERE account_id=?');
        $query->execute([$owner]);
        $old = $query->fetch();
        if (!$old || $old['revision'] !== 1) return SaveWriteResult::problem('save-conflict',
            $old ? json_decode($old['summary_json'], true, flags:JSON_THROW_ON_ERROR) : null);
        if ($old['schema_version'] !== 2 || $old['content_version'] !== '2.0.0' || $old['part_bytes'] !== null) {
            return SaveWriteResult::problem('stored-version-unsupported');
        }
        $run = $candidate->episodes->spec007->activeRun ?? null;
        if (!$run || $candidate->episodeId !== 'spec007' || $run->roomId !== 'spec007:W09'
            || $run->safeState !== 'stable-exploration' || count(WildernessRecords::segments($candidate)) !== 1
            || $run->activeSegment->choices->{WildernessRecords::ACCORD} || $run->activeSegment->choices->{WildernessRecords::VERDICT}
            || $candidate->adventureId !== $old['adventure_id']
            || !hash_equals($old['payload_hash'], hash('sha256', $old['payload_json']))
            || !WildernessOrigins::matches(WildernessOrigins::project($candidate, 2), json_decode($old['payload_json'], flags:JSON_THROW_ON_ERROR))) {
            return SaveWriteResult::problem('invalid-save');
        }
        $now = time();
        $saved = gmdate('Y-m-d\TH:i:s\Z', $now);
        $summary = ['revision'=>2, 'etag'=>'"save-2"', 'savedAt'=>$saved, 'adventureId'=>$candidate->adventureId,
            'episodeId'=>'spec007', 'roomId'=>$run->roomId, 'outcome'=>null, 'saveSchemaVersion'=>3, 'contentVersion'=>'3.0.0'];
        $digest = hash('sha256', $raw);
        $update = $db->prepare("UPDATE saves SET revision=2, saved_at=?, schema_version=3, content_version='3.0.0',
            payload_json=?, payload_hash=?, summary_json=? WHERE account_id=? AND revision=1 AND payload_hash=?");
        $update->execute([$now, $raw, $digest, json_encode($summary, JSON_THROW_ON_ERROR), $owner, $old['payload_hash']]);
        if ($update->rowCount() !== 1) throw new RequestRejected('save-revision-changed');
        WildernessRecords::append($db, $owner, $candidate->adventureId, 1, $run, $run->activeSegment);
        WildernessRecords::attach($db, $owner, $candidate, 2, $digest);
        $db->prepare('DELETE FROM write_receipts WHERE account_id=? AND request_id=? AND expires_at<=?')->execute([$owner, $key, $now]);
        $db->prepare('INSERT INTO write_receipts(account_id,request_id,fingerprint,committed_revision,committed_at,expires_at)
            VALUES(?,?,?,2,?,?)')->execute([$owner, $key, $fingerprint, $now, $now+604800]);
        return SaveWriteResult::acknowledged(200, ['requestId'=>$key, 'committedRevision'=>2, 'committedAt'=>$saved], false, $summary);
    });
}
$response = Security::problem(new RequestRejected('invalid-request'));
$response['status'] = $write->status;
if ($write->etag) $response['headers']['ETag'] = $write->etag;
$payload = $write->acknowledgement ?? ['code'=>$write->code, 'message'=>$write->message, 'requestId'=>$response['headers']['X-Request-Id']];
if ($write->status === 412) $payload['currentSummary'] = $write->currentSummary;
$response['body'] = json_encode($payload, JSON_THROW_ON_ERROR);
return $response;
