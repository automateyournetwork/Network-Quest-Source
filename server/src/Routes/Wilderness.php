<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Routes;

use NetworkQuest\{AccountAccess, Database, EpisodeOneSavePolicy, RequestRejected, Security, Sessions, StripeOrders, WildernessChoiceService,
    WildernessReplayService};
use PDO;
use Throwable;

require_once dirname(__DIR__).'/WildernessChoiceService.php';
require_once dirname(__DIR__).'/WildernessReplayService.php';

/** Read the authenticated owner's decision overlay even after access changes.
 * Only the writer may create a decision, and the server verifies ownership
 * again under the account lock before the new record becomes visible. */
final readonly class Wilderness
{
    private WildernessChoiceService $choice;
    private WildernessReplayService $replay;
    private WildernessReplayService $reader;

    public function __construct(
        private Database $database,
        private Sessions $sessions,
        private Security $security,
        private AccountAccess $accounts,
        EpisodeOneSavePolicy $policy,
        private bool $writable,
    ) {
        $level = static fn (PDO $db, string $owner): bool => $writable && ($policy->generation === 0
            || StripeOrders::ownsEpisode($db, $owner, $policy->providerMode, 3));
        $this->reader = new WildernessReplayService($database, $sessions, $security, $accounts,
            static fn (PDO $db, string $owner): bool => true);
        $this->choice = new WildernessChoiceService($database, $sessions, $security, $accounts, $level);
        $this->replay = new WildernessReplayService($database, $sessions, $security, $accounts, $level);
    }

    /** $fields are the raw header pairs; $body is the request stream. */
    public function handle(string $method, string $route, string $query, array $fields, mixed $body, string $peer): array
    {
        try {
            if ($query !== '') throw new RequestRejected('invalid-request');
            $headers = Security::headers($fields);
            if ($method === 'GET' && $route === '/wilderness/decisions') {
                Security::readBody($body, $headers, 0);
                if (isset($headers['origin'])) $this->security->exactOrigin($headers);
                $this->accounts->run(fn () => $this->sessions->require($headers['cookie'] ?? null, true, $headers['x-csrf-token'] ?? null));
                return $this->reader->restore($fields);
            }
            if (!$this->writable) throw new RequestRejected('unavailable');
            if ($method === 'POST' && $route === '/wilderness/choice') return $this->choice->submit($fields, $body, $peer);
            if ($method === 'POST' && $route === '/wilderness/replay') return $this->replay->submit($fields, $body, $peer);
            throw new RequestRejected('invalid-request');
        } catch (Throwable $error) {
            return Security::problem($error);
        }
    }
}
