<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Routes;

use NetworkQuest\AccountAccess;
use NetworkQuest\CampaignSaveParts;
use NetworkQuest\CityRuns;
use NetworkQuest\Database;
use NetworkQuest\RequestRejected;
use NetworkQuest\SaveRepository;
use NetworkQuest\SaveValidator;
use NetworkQuest\SaveWriteResult;
use NetworkQuest\Security;
use NetworkQuest\SessionContext;
use NetworkQuest\Sessions;
use PDO;
use Throwable;

/** Raw request handler; trusted transport owns TLS/Host/path/duplicate-field admission. */
final class Save
{
    public function __construct(
        private readonly Database $database,
        private readonly Sessions $sessions,
        private readonly Security $security,
        private readonly SaveRepository $repository,
        private readonly AccountAccess $accounts,
    ) {}

    /** Same port as Auth. Never pass normalized SAPI fields as proof of no duplicates. */
    public function handle(string $method, string $route, string $rawQuery, array $rawHeaders, mixed $body, string $peerAddress): array
    {
        try {
            $headers = Security::headers($rawHeaders);
            $peer = Security::peerAddress(['REMOTE_ADDR' => $peerAddress]);
            if ($rawQuery !== '' || !in_array($method, ['GET', 'PUT'], true)) throw new RequestRejected('invalid-request');
            if ($route === '/save/part') return $this->part($method, $headers, $body, $peer);
            if ($route !== '/save') throw new RequestRejected('invalid-request');
            if ($method === 'GET') {
                Security::readBody($body, $headers, 0);
                if (isset($headers['origin'])) $this->security->exactOrigin($headers);
                return $this->read($headers);
            }
            if (!preg_match('~^application/json(?:;\s*charset=utf-8)?$~iD', $headers['content-type'] ?? '')) throw new RequestRejected('invalid-request');
            $raw = Security::readBody($body, $headers, SaveValidator::MAX_BYTES);
            // Repository owns admission/rate, initial receipt and final transaction barriers.
            // An outer barrier would nest run and hold it across semantic validation.
            return self::written($this->repository->write($peer, $rawHeaders, $raw));
        } catch (Throwable $error) { return Security::problem($error); }
    }

    private function read(array $headers): array
    {
        return $this->accounts->run(function () use ($headers): array {
            $prior = $this->sessions->require($headers['cookie'] ?? null, true, $headers['x-csrf-token'] ?? null);
            return $this->database->immediate(fn (PDO $pdo): array => $this->sessions->within($pdo, $prior, function (SessionContext $current) use ($pdo, $headers): array {
                $this->repository->episodePolicy->checkRequest($pdo, $headers['x-save-launch-generation'] ?? null);
                $query = $pdo->prepare('SELECT * FROM saves WHERE account_id=?');
                $query->execute([$current->accountId]); $slot = $query->fetch();
                $response = Security::problem(new RequestRejected('invalid-request'));
                if ($this->repository->campaignWrites) $response['headers']['X-Campaign-Writes'] = '2';
                // Additive, so a client that only knows the two-realm writer keeps saving Levels 1 and 2 unchanged.
                if ($this->repository->campaignWrites && $this->repository->wildernessWrites) $response['headers']['X-Wilderness-Writes'] = '1';
                if ($slot === false) {
                    $response['status'] = 404;
                    $response['body'] = json_encode(['code' => 'save-not-found', 'message' => 'This account has no saved adventure.',
                        'requestId' => $response['headers']['X-Request-Id']], JSON_THROW_ON_ERROR);
                    return $response;
                }
                $summary = json_decode($slot['summary_json'], true, 8, JSON_THROW_ON_ERROR);
                if (!is_array($summary) || !is_string($summary['episodeId'] ?? null) || mb_strlen($summary['episodeId']) > 32
                    || !is_string($summary['roomId'] ?? null) || mb_strlen($summary['roomId']) > 64
                    || !array_key_exists('outcome', $summary) || !in_array($summary['outcome'], [null, 'E01', 'E02'], true)
                    || !mb_check_encoding($slot['payload_json'], 'UTF-8')
                    || (!isset($slot['part_bytes']) && !hash_equals($slot['payload_hash'], hash('sha256', $slot['payload_json'])))) throw new RequestRejected('unavailable');
                $public = ['revision' => $slot['revision'], 'etag' => '"save-' . $slot['revision'] . '"',
                    'savedAt' => gmdate('Y-m-d\TH:i:s\Z', $slot['saved_at']), 'adventureId' => $slot['adventure_id'],
                    'episodeId' => $summary['episodeId'], 'roomId' => $summary['roomId'], 'outcome' => $summary['outcome'],
                    'saveSchemaVersion' => $slot['schema_version'], 'contentVersion' => $slot['content_version']];
                $response['status'] = 200; $response['headers']['ETag'] = $public['etag'];
                $epoch = isset($slot['city_epoch']) ? CityRuns::epoch($pdo,$current->accountId,$slot['adventure_id']) : null;
                if (isset($headers['x-city-read'])) {
                    if (!preg_match('~^([1-9][0-9]{0,15})/([1-9][0-9]{0,15})/(IC-B[12])(?:/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}))?$~iD', $headers['x-city-read'], $cursor)) {
                        throw new RequestRejected('invalid-request');
                    }
                    if (($headers['if-match'] ?? null) !== $public['etag'] || $epoch !== (int)$cursor[1]) throw new RequestRejected('city-conflict');
                    $response['body'] = json_encode(CityRuns::restoreDecision($pdo, $current->accountId, $slot['adventure_id'],
                        (int)$cursor[2], strtoupper($cursor[3]), $cursor[4] ?? null), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                    return $response;
                }
                if ($epoch !== null && $slot['city_epoch'] !== $epoch) {
                    $response['headers']['X-City-Reconciliation'] = 'required';
                    $response['headers']['X-City-Epoch'] = (string)$epoch;
                }
                if (isset($slot['part_bytes'])) {
                    $response['body'] = json_encode(['summary' => $public, 'parts' => [
                        'bytes' => $slot['part_bytes'], 'sha256' => $slot['payload_hash'],
                    ]], JSON_THROW_ON_ERROR);
                    return $response;
                }
                // Storage CHECK requires bounded valid JSON object. Embed those exact bytes:
                // decoding/re-encoding could lose unknown future fields, objects or numbers.
                // Today's new-write policy is intentionally absent from this read path.
                $response['body'] = '{"summary":' . json_encode($public, JSON_THROW_ON_ERROR) . ',"snapshot":' . $slot['payload_json'] . '}';
                return $response;
            }));
        });
    }

    /** Each request uses the same account barrier and current session as the single-body slot. */
    private function part(string $method, array $headers, mixed $stream, string $peer): array
    {
        require_once dirname(__DIR__) . '/CampaignSaveParts.php';
        $index = $headers['x-save-part'] ?? '';
        if (!preg_match('/^(0|[1-9][0-9]{0,10})$/D', $index)) throw new RequestRejected('invalid-request');
        $match = $headers['if-match'] ?? null;
        $none = $headers['if-none-match'] ?? null;
        if ($match === null && $none === '*' && $method === 'PUT') {
            $expected = 0;
        } elseif ($none === null && preg_match('/^"save-([1-9][0-9]{0,15})"$/D', $match ?? '', $found)
            && (int)$found[1] <= 9007199254740991) {
            $expected = (int)$found[1];
        } else {
            throw new RequestRejected('invalid-request');
        }
        $manifest = null;
        if ($method === 'PUT') {
            if (!preg_match('~^application/json(?:;\s*charset=utf-8)?$~iD', $headers['content-type'] ?? '')
                || !preg_match('/^[1-9][0-9]{0,15}$/D', $headers['x-save-bytes'] ?? '')) throw new RequestRejected('invalid-request');
            $manifest = new CampaignSaveParts((int)$headers['x-save-bytes'], $headers['x-save-sha256'] ?? '');
        } elseif (isset($headers['origin'])) $this->security->exactOrigin($headers);
        $raw = Security::readBody($stream, $headers, $manifest === null ? 0 : SaveValidator::MAX_BYTES);
        return $this->accounts->run(function () use ($manifest, $headers, $raw, $peer, $expected, $index): array {
            if ($manifest === null) {
                $prior = $this->sessions->require($headers['cookie'] ?? null, true, $headers['x-csrf-token'] ?? null);
            } else {
                $prior = $this->security->mutation($headers, $this->sessions);
                $this->security->limit('save', $prior, $peer);
            }
            return $this->database->immediate(fn (PDO $db): array => $this->sessions->within($db, $prior,
                function (SessionContext $current) use ($db, $manifest, $expected, $index, $raw): array {
                    $response = Security::problem(new RequestRejected('invalid-request'));
                    if ($manifest !== null) {
                        $manifest->stage($db, $current->accountId, $expected, (int)$index, $raw);
                        $response['status'] = 204;
                        $response['body'] = '';
                    } else {
                        $response['body'] = CampaignSaveParts::read($db, $current->accountId, $expected, (int)$index);
                        $response['status'] = 200;
                        $response['headers']['ETag'] = '"save-' . $expected . '"';
                    }
                    return $response;
                }));
        });
    }

    private static function written(SaveWriteResult $result): array
    {
        $response = Security::problem(new RequestRejected('invalid-request'));
        $response['status'] = $result->status;
        if ($result->etag !== null) $response['headers']['ETag'] = $result->etag;
        $data = $result->acknowledgement ?? ['code' => $result->code, 'message' => $result->message,
            'requestId' => $response['headers']['X-Request-Id']];
        if ($result->status === 412) $data['currentSummary'] = $result->currentSummary;
        $response['body'] = json_encode($data, JSON_THROW_ON_ERROR);
        return $response;
    }
}
