<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use Closure;
use JsonException;
use PDO;
use stdClass;
use Throwable;

require_once __DIR__.'/WildernessRecords.php';
require_once __DIR__.'/WildernessReference.php';
require_once __DIR__.'/WildernessReplayOverlay.php';

/**
 * The service has no default grant. The private rollout enables the writer.
 * The adapter supplies trusted headers, request stream, network peer and a
 * server-side level check. A command can select neither its actor nor its rights.
 */
abstract readonly class WildernessOperationService
{
    // The first local trial used SHA-256 of the unmodified choice request.
    // Replay uses a separate prefix so the two handlers cannot share a receipt.
    protected const string DOMAIN = '';

    /** Return a native-validated source and any server-derived transition. */
    abstract protected static function prepare(stdClass $command, string $key, callable $load): array;

    abstract protected static function commit(PDO $db, string $owner, stdClass $image, stdClass $command,
        string $key, mixed $transition): array;

    public function __construct(
        private Database $database,
        protected Sessions $sessions,
        private Security $security,
        protected AccountAccess $accounts,
        protected Closure $ownsLevelThree,
    ) {}

    final protected function transaction(SessionContext $prior, callable $work): mixed
    {
        return $this->accounts->run(fn () => $this->database->immediate(
            fn (PDO $db) => $this->sessions->within($db, $prior,
                fn (SessionContext $current) => $work($db, $current->accountId))));
    }

    private static function receipt(PDO $db, string $owner, string $key, string $hash): ?stdClass
    {
        $query = $db->prepare('SELECT fingerprint,receipt FROM wilderness_operations WHERE account_id=? AND operation_id=?');
        $query->execute([$owner, $key]);
        $row = $query->fetch();
        if (!$row) return null;
        if (!hash_equals($row['fingerprint'], $hash)) throw new WildernessConflict();
        $receipt = WildernessProofReceipt::acknowledgement($row['receipt']);
        if (strcasecmp($receipt->operationId, $key) !== 0) throw new WildernessConflict();
        return $receipt;
    }

    /** Hooks are trusted test interleavings, never command fields. */
    final public function submit(array $fields, mixed $stream, string $peer,
        ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        try {
            $headers = Security::headers($fields);
            if (!preg_match('~^application/json(?:;\s*charset=utf-8)?$~iD', $headers['content-type'] ?? '')) {
                throw new RequestRejected('invalid-request');
            }
            $raw = Security::readBody($stream, $headers, SaveValidator::MAX_BYTES);
            $prior = $this->accounts->run(function () use ($headers, $peer) {
                $session = $this->security->mutation($headers, $this->sessions);
                $this->security->limit('save', $session, $peer);
                return $session;
            });
            $key = strtolower($headers['idempotency-key'] ?? '');
            if (!preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/D', $key)) {
                throw new RequestRejected('invalid-request');
            }
            $hash = hash('sha256', static::DOMAIN.$raw);
            $lookup = fn (PDO $db, string $owner) => self::receipt($db, $owner, $key, $hash);
            $result = $this->transaction($prior, $lookup);
            if ($result === null) {
                $failure = null;
                $command = $image = $transition = null;
                $attach = false;
                try {
                    $command = SaveValidator::decodeUniqueImage($raw);
                    if (!$command instanceof stdClass || ($command->confirmed ?? null) !== true
                        || !is_int($command->revision ?? null) || $command->revision < 1
                        || $command->revision > 9007199254740991
                        || (property_exists($command, 'base') && (!is_string($command->base)
                            || !preg_match('/^[0-9a-f]{64}$/D', $command->base)))) {
                        throw new RequestRejected('invalid-request');
                    }
                    // Only the confirmed, bounded reference form can attach
                    // station proof to a receipt. Never accept a user journal.
                    if (property_exists($command, 'attachProof')) {
                        if ($command->attachProof !== true || !isset($command->base, $command->proof)) {
                            throw new RequestRejected('invalid-request');
                        }
                        $attach = true;
                        unset($command->attachProof);
                    }
                    $load = fn (?callable $inspect = null) => $this->transaction($prior, function (
                        PDO $db, string $owner
                    ) use ($command, $inspect, $attach) {
                        if (($this->ownsLevelThree)($db, $owner) !== true) throw new RequestRejected('forbidden');
                        $raw = WildernessReference::forDecision($db, $owner, $command->revision, $command->base);
                        if ($attach) {
                            $q = $db->prepare('SELECT revision,payload_hash,wilderness_epoch FROM saves WHERE account_id=?');
                            $q->execute([$owner]);
                            $slot = $q->fetch();
                            $q->closeCursor();
                            $original = WildernessImageReader::readNative($raw)->validation->candidate();
                            if (!$original || !$slot) throw new WildernessConflict();
                            if ($slot['wilderness_epoch'] !== WildernessRecords::epoch($db, $owner, $original->adventureId)) {
                                $working = $original;
                                WildernessReplayOverlay::read($db, $owner, $original, $slot, $working);
                                $raw = json_encode($working, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
                            }
                        }
                        return $inspect ? [$raw, $inspect($db, $owner)] : $raw;
                    });
                    [$image, $transition] = static::prepare($command, $key, $load);
                } catch (JsonException) {
                    $failure = new RequestRejected('invalid-request');
                } catch (Throwable $error) {
                    $failure = $error;
                }
                if ($beforeRecheck) $beforeRecheck();
                $result = $this->transaction($prior, function (PDO $db, string $owner) use (
                    $lookup, $key, $hash, $failure, $command, $image, $transition, $beforeCommit, $attach
                ) {
                    if ($priorResult = $lookup($db, $owner)) return $priorResult;
                    if ($failure) throw $failure;
                    if (($this->ownsLevelThree)($db, $owner) !== true) throw new RequestRejected('forbidden');
                    WildernessRecords::assertBase($db, $owner, $image, $command->revision, $command->base ?? null);
                    $station = $attach ? WildernessProofReceipt::capture($db, $owner, $image) : null;
                    $receipt = static::commit($db, $owner, $image, $command, $key, $transition);
                    $stored = $station ? $receipt + ['station'=>$station] : $receipt;
                    $db->prepare('INSERT INTO wilderness_operations(account_id,operation_id,fingerprint,receipt) VALUES(?,?,?,?)')
                        ->execute([$owner, $key, $hash, json_encode($stored, JSON_THROW_ON_ERROR)]);
                    if ($beforeCommit) $beforeCommit($db);
                    return $receipt;
                });
            }
            return self::success($result);
        } catch (Throwable $error) {
            return self::problem($error);
        }
    }

    final protected static function success(array|stdClass $result): array
    {
        $response = Security::problem(new RequestRejected('invalid-request'));
        $response['status'] = 200;
        $response['body'] = json_encode($result, JSON_THROW_ON_ERROR);
        return $response;
    }

    final protected static function problem(Throwable $error): array
    {
        $conflict = $error instanceof WildernessConflict;
        $problem = Security::problem($conflict ? new RequestRejected('invalid-request') : $error);
        if ($error instanceof WildernessHistoryUnavailable) {
            $problem['status'] = 422;
            $problem['body'] = json_encode(['code'=>'unsupported-history',
                'message'=>'This local choice reader cannot verify that much history. The slot is unchanged.',
                'requestId'=>$problem['headers']['X-Request-Id']], JSON_THROW_ON_ERROR);
        } elseif ($conflict || ($error instanceof RequestRejected && $error->reason === 'invalid-choice')) {
            $body = json_decode($problem['body'], true, flags: JSON_THROW_ON_ERROR);
            if ($conflict) {
                $problem['status'] = 409;
                $body['code'] = 'wilderness-conflict';
            }
            $body['message'] = $conflict ? 'Review the current Wilderness run and decisions.'
                : 'The Wilderness evidence does not support this decision.';
            $problem['body'] = json_encode($body, JSON_THROW_ON_ERROR);
        }
        return $problem;
    }
}
