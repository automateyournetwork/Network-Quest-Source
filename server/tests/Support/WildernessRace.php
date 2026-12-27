<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use NetworkQuest\{Database, DeletionLedger, DeletionRetentionPolicy, RecoveryAccountAccess, Security,
    Sessions, WildernessChoiceService, WildernessConflict, WildernessRecords};
use PDO;
use RuntimeException;
use Throwable;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/WildernessReplays.php';

/** T069 only. No account data or credentials leave the two forked clients and
 * the fixture's owner process. Synchronize on service events, never timing. */
final class WildernessRace
{
    private static function send($socket, string $event, array $payload = []): void
    {
        $line = json_encode([$event, $payload], JSON_THROW_ON_ERROR)."\n";
        if (fwrite($socket, $line) !== strlen($line)) throw new RuntimeException("Cannot send $event.");
    }

    private static function receive($socket, string $expected): array
    {
        $line = fgets($socket);
        if ($line === false) throw new RuntimeException("Missing $expected.");
        [$event, $payload] = json_decode($line, true, flags: JSON_THROW_ON_ERROR);
        if ($event !== $expected) throw new RuntimeException("Expected $expected, received $event.");
        return $payload;
    }

    /** Exercise the issued authenticated GET separately from the T068 overlay.
     * The reviewed inline bytes are embedded verbatim after the summary. */
    private static function slot(WildernessCapacity $publisher, array $fields): array
    {
        $reply = $publisher->request('GET', '/save', $fields);
        if ($reply['status'] !== 200) throw new RuntimeException('Slot read failed.');
        $data = json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
        $bytes = json_encode($data->snapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (!str_ends_with($reply['body'], '"snapshot":'.$bytes.'}')) throw new RuntimeException('Unexpected slot bytes.');
        return [$data->summary->revision, $reply['headers']['etag'], hash('sha256', $bytes)];
    }

    /** Both clients get separate handles to exactly the same synthetic files.
     * As in T060, inherited PDOs are never used for requests or cleanup. */
    private static function client($socket, WildernessChoices $choices, array $auth, array $command): void
    {
        $fixture = $choices->fixture;
        $game = $fixture->environment->directory();
        $db = $fixture->database = Database::open($game.'/synthetic.sqlite', $fixture->roots);
        $fixture->ledger = DeletionLedger::open($fixture->recovery->directory().'/synthetic.sqlite',
            $fixture->roots, [$game], new DeletionRetentionPolicy(2592000, 604800, 'synthetic-T053-only'));
        $fixture->sessions = new Sessions($db);
        $choices->service = new WildernessChoiceService($db, $fixture->sessions,
            new Security($db, $fixture->origin, $fixture->config['rateKey']),
            new RecoveryAccountAccess($db, $fixture->ledger), WildernessChoices::owns(...));
        $reader = new WildernessReplays($choices);
        $publisher = new WildernessCapacity($fixture);
        $fields = $auth['fields'];
        $owner = $fixture->sessions->require($fields['Cookie'], true, $fields['X-CSRF-Token'])->accountId;
        $review = $reader->restore($auth);
        if ($review['status'] !== 200) throw new RuntimeException('Initial read failed.');
        $view = json_decode($review['body'], flags: JSON_THROW_ON_ERROR);
        self::send($socket, 'ready', [getmypid(), $owner, $view->revision, $view->active->segmentId,
            $view->epoch, self::slot($publisher, $fields)]);
        self::receive($socket, 'begin');

        $barrier = static function () use ($socket, $db): void {
            if ($db->connection()->inTransaction()) throw new RuntimeException('Early write lock.');
            self::send($socket, 'recheck');
            self::receive($socket, 'commit');
        };
        [$action, $key, $bytes] = $command;
        if ($action === 'save') {
            // Same T060 manual publisher and T068 attachment used by WildernessChoices::seed,
            // with explicit request IDs and a pre-lock rendezvous for both requests.
            $attach = static function (PDO $pdo) use ($owner, $view, $bytes): void {
                WildernessRecords::attach($pdo, $owner, json_decode($bytes, flags: JSON_THROW_ON_ERROR),
                    $view->revision + 1, hash('sha256', $bytes));
            };
            try {
                $response = $publisher->seed($fields, $view->revision, $key, $bytes, $attach, $barrier);
            } catch (WildernessConflict) {
                $response = ['status'=>409, 'body'=>'{"code":"wilderness-conflict"}'];
            }
        } else {
            $response = in_array($action, ['return','replay'], true)
                ? $reader->send($auth, $bytes, $key, null, $barrier)
                : $choices->submit($auth, $bytes, $key, null, $barrier);
        }
        self::send($socket, 'result', [$response['status'], $response['body']]);
        self::receive($socket, 'reload');
        $restored = $reader->restore($auth);
        self::send($socket, 'restored', [$restored['status'], $restored['body'], self::slot($publisher, $fields)]);
    }

    /** Hold both requests after their preliminary validation. Either release
     * the two together or force one order while the other is still pending. */
    public static function compete(WildernessChoices $choices, array $clients, array $commands, ?int $first): array
    {
        $sockets = $pids = $ready = $responses = $reads = [];
        try {
            foreach ($clients as $index=>$auth) {
                $pair = stream_socket_pair(STREAM_PF_UNIX, STREAM_SOCK_STREAM, 0);
                if (!$pair) throw new RuntimeException('No control socket.');
                [$parent, $child] = $pair;
                stream_set_timeout($parent, 12);
                stream_set_timeout($child, 12);
                $pid = pcntl_fork();
                if ($pid < 0) throw new RuntimeException('Cannot start a second client.');
                if (!$pid) {
                    // Never unwind through the test case or the parent's fixture cleanup.
                    fclose($parent);
                    foreach ($sockets as $other) fclose($other);
                    try {
                        self::client($child, $choices, $auth, $commands[$index]);
                        exit(0);
                    } catch (Throwable $error) {
                        @fwrite($child, json_encode([$error::class.' at '.basename($error->getFile()).':'.$error->getLine(), []])."\n");
                        exit(1);
                    }
                }
                fclose($child);
                $sockets[$index] = $parent;
                $pids[$index] = $pid;
                $ready[$index] = self::receive($parent, 'ready');
            }
            foreach ($sockets as $socket) self::send($socket, 'begin');
            foreach ($sockets as $socket) self::receive($socket, 'recheck');
            if ($first === null) {
                foreach ($sockets as $socket) self::send($socket, 'commit');
                foreach ($sockets as $i=>$socket) $responses[$i] = self::receive($socket, 'result');
            } else {
                foreach ([$first, 1 - $first] as $i) {
                    self::send($sockets[$i], 'commit');
                    $responses[$i] = self::receive($sockets[$i], 'result');
                }
            }
            foreach ($sockets as $socket) self::send($socket, 'reload');
            foreach ($sockets as $socket) $reads[] = self::receive($socket, 'restored');
        } finally {
            foreach ($sockets as $socket) fclose($socket);
            $clean = true;
            foreach ($pids as $pid) {
                if (pcntl_waitpid($pid, $status) !== $pid || !pcntl_wifexited($status) || pcntl_wexitstatus($status)) {
                    $clean = false;
                }
            }
        }
        if (!$clean) throw new RuntimeException('A client did not exit cleanly.');
        return [$ready, $responses, $reads];
    }
}
