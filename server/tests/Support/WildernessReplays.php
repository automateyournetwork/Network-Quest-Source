<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use NetworkQuest\{RecoveryAccountAccess, RequestRejected, Security, WildernessReplay, WildernessReplayService};
use stdClass;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/WildernessChoices.php';
require_once __DIR__.'/../../src/WildernessReplayService.php';

/** Compose with the same synthetic accounts, sessions, grants and ledger as T068 parts 1 and 2. */
final readonly class WildernessReplays
{
    public WildernessReplayService $service;

    public function __construct(WildernessChoices $choices)
    {
        $fixture = $choices->fixture;
        $this->service = new WildernessReplayService($fixture->database, $fixture->sessions,
            new Security($fixture->database, $fixture->origin, $fixture->config['rateKey']),
            new RecoveryAccountAccess($fixture->database, $fixture->ledger), WildernessChoices::owns(...));
    }

    public static function command(stdClass $image, string $action, string $nextSegmentId,
        ?string $nextRunId = null, int $revision = 1, ?string $base = null): string
    {
        try {
            $review = WildernessReplay::preview($image, $action);
        } catch (RequestRejected) {
            $review = new stdClass(); // Negative controls still pass through the real request envelope.
        }
        return json_encode(['confirmed'=>true, 'revision'=>$revision, 'action'=>$action,
            'nextSegmentId'=>$nextSegmentId, 'nextRunId'=>$nextRunId, 'review'=>$review]
            + ($base === null ? ['proof'=>$image] : ['base'=>$base]),
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    }

    public function submit(array $auth, stdClass $image, string $action, string $operationId,
        string $nextSegmentId, ?string $nextRunId = null, int $revision = 1, ?string $base = null,
        ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        return $this->send($auth, self::command($image, $action, $nextSegmentId, $nextRunId, $revision, $base),
            $operationId, $beforeCommit, $beforeRecheck);
    }

    public function restore(array $auth, ?callable $beforeRecheck = null): array
    {
        $pairs = [];
        foreach ($auth['fields'] as $name=>$value) $pairs[] = [$name, $value];
        return $this->service->restore($pairs, $beforeRecheck);
    }

    public function send(array $auth, string $raw, string $key,
        ?callable $beforeCommit = null, ?callable $beforeRecheck = null): array
    {
        $stream = fopen('php://memory', 'w+b');
        try {
            fwrite($stream, $raw);
            rewind($stream);
            $fields = $auth['fields'] + ['Idempotency-Key'=>$key, 'Content-Length'=>(string)strlen($raw)];
            $pairs = [];
            foreach ($fields as $name=>$value) $pairs[] = [$name, $value];
            return $this->service->submit($pairs, $stream, '192.0.2.84', $beforeCommit, $beforeRecheck);
        } finally {
            fclose($stream);
        }
    }
}
