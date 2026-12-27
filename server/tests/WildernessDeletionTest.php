<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{AccountDeletion, DeletionReceipts, RecoveryAccountAccess, Router, Security, Sessions,
    WildernessRecords, WildernessReplay};
use NetworkQuest\Routes\{Account, DeletionStatus};
use NetworkQuest\Tests\Support\{WildernessCapacity, WildernessChoices, WildernessReplays, WildernessVerdictCases as Cases};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

/** SAVE12. Only the receipt for the lost DELETE can establish completion. */
final class WildernessDeletionTest extends TestCase
{
    private WildernessChoices $game;
    private WildernessReplays $replays;
    private PDO $db;
    private PDO $external;
    private RecoveryAccountAccess $access;
    private Router $router;
    private array $player;
    private int $now;
    private array $phases = [];
    private ?string $stop = null;

    protected function setUp(): void
    {
        $this->game = new WildernessChoices();
        $this->replays = new WildernessReplays($this->game);
        $this->player = $this->game->owner('92');
        $f = $this->game->fixture;
        $this->db = $f->database->connection();
        $this->external = $f->recovery->connect();
        $this->external->exec('PRAGMA query_only=ON');
        $clock = fn () => $this->now;
        $security = new Security($f->database, $f->origin, $f->config['rateKey'], $clock);
        $sessions = new Sessions($f->database, $clock);
        $this->access = new RecoveryAccountAccess($f->database, $f->ledger, $clock);
        $deletion = new AccountDeletion($f->database, $sessions, $security, $this->access,
            $f->ledger, $clock, function (string $phase) {
                $this->phases[] = $phase;
                if ($this->stop === $phase) throw new RuntimeException('Synthetic interruption.');
            });
        $this->router = new Router(account:new Account($f->database, $sessions, $security, $this->access, $deletion),
            deletionStatus:new DeletionStatus(new DeletionReceipts($f->ledger, $security, $clock)));
        $this->progress($this->player);
        $guest = $f->sessions->bootstrap(null);
        $f->database->immediate(fn (PDO $db) => $f->sessions->rotateWithin($db, $guest['context'], $this->player['id']));
        self::assertSame(2, $this->db->query('SELECT count(*) FROM sessions')->fetchColumn());
        $this->now = time();
    }

    protected function tearDown(): void
    {
        unset($this->db, $this->external, $this->access, $this->router, $this->replays);
        $this->game->close();
    }

    private static function id(int $n): string
    {
        return sprintf('92000000-0000-4000-8000-%012d', $n);
    }

    /** Two owners can have the same adventure, proof and operation IDs. */
    private function progress(array $actor): void
    {
        $image = Cases::hearing('DUAL', 2, 'returned');
        $start = Cases::observatory($image);
        $notes = $start->episodes->spec007->activeRun->activeSegment->journal;
        for ($i=0; $i<120; ++$i) {
            $notes->hypotheses[] = (object)['id'=>self::id(100+$i), 'roomId'=>'spec007:W09', 'attempt'=>2,
                'configurationRevision'=>3, 'assessment'=>null, 'text'=>str_repeat('🧭', 512)];
        }
        self::assertSame(201, $this->game->seed($actor, $start)['status']);
        $wire = json_encode($start, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $base = hash('sha256', $wire);
        self::assertSame(200, $this->game->reference($actor, Cases::observatory($image, true), $base)['status']);
        self::assertSame(200, $this->game->reference($actor, $image, $base, WildernessRecords::VERDICT)['status']);
        $proof = json_decode(WildernessChoices::referenceCommand($image, $base, WildernessRecords::VERDICT),
            flags:JSON_THROW_ON_ERROR)->proof;
        $image->episodes->spec007->activeRun->activeSegment->journal->hypotheses = $notes->hypotheses;
        foreach (['return', 'replay'] as $i=>$action) {
            $op = self::id($i+1);
            $next = self::id($i+3);
            $run = $i ? self::id(5) : null;
            $cmd = json_decode(WildernessReplays::command($image, $action, $next, $run, base:$base), flags:JSON_THROW_ON_ERROR);
            $cmd->proof = $proof;
            self::assertSame(200, $this->replays->send($actor, json_encode($cmd, JSON_THROW_ON_ERROR), $op)['status']);
            $image = WildernessReplay::apply($image, $action, $op, $next, $run);
        }

        // Stage only the first part of the new expedition. Revision one stays published.
        $wire = json_encode($image, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        self::assertGreaterThan(262144, strlen($wire));
        self::assertNotSame($base, hash('sha256', $wire));
        $route = new WildernessCapacity($this->game->fixture);
        $fields = $actor['fields'] + ['If-Match'=>'"save-1"', 'X-Save-Part'=>'0',
            'X-Save-Bytes'=>(string)strlen($wire), 'X-Save-Sha256'=>hash('sha256', $wire)];
        self::assertSame(204, $route->request('PUT', '/save/part', $fields,
            '{"data":"'.base64_encode(substr($wire, 0, 192000)).'"}')['status']);
        $parts = $this->db->prepare('SELECT revision FROM campaign_save_parts WHERE account_id=? ORDER BY revision,part_index');
        $parts->execute([$actor['id']]);
        self::assertSame([1,1,2], $parts->fetchAll(PDO::FETCH_COLUMN));
        $this->assertReadable($actor);
    }

    private function assertReadable(array $actor): void
    {
        $reply = $this->replays->restore($actor);
        self::assertSame(200, $reply['status']);
        $view = json_decode($reply['body'], flags:JSON_THROW_ON_ERROR);
        self::assertSame(1, $view->revision);
        self::assertSame('spec007:W01', $view->active->roomId);
        self::assertSame(['spec007:EW-B1','spec007:EW-B2','return','replay'], array_column($view->changes, 'action'));
        self::assertSame('DUAL', $view->changes[0]->signature->option);
        self::assertSame('spec007:EW-E2', $view->changes[1]->signature->option);
    }

    private function authorize(int $age = 0): void
    {
        // A prepared, same-account purpose proof. No login or remote provider call.
        $at = $this->now - $age;
        $this->db->prepare('INSERT INTO delete_reauth_proofs VALUES(?,?,?,?)')
            ->execute([$this->player['context']->idHash, $this->player['id'], $at, $at + 300]);
    }

    /** Include every player table and pending operation. Only rate counters may change on a poll. */
    private function snapshot(?string $owner = null): array
    {
        $rows = [];
        foreach (['accounts','identities','sessions','preferences','auth_transactions','delete_reauth_proofs',
                  'saves','write_receipts','campaign_save_parts','city_runs','city_observations','city_operations',
                  'wilderness_segments','wilderness_observations','wilderness_operations','test_wilderness_grants'] as $table) {
            $field = match ($table) {
                'accounts'=>'id', 'auth_transactions'=>'expected_account_id', default=>'account_id',
            };
            $q = $this->db->prepare("SELECT * FROM $table".($owner === null ? '' : " WHERE $field=?").' ORDER BY 1');
            $q->execute($owner === null ? [] : [$owner]);
            $values = $q->fetchAll(PDO::FETCH_ASSOC);
            if ($values) $rows[$table] = [count($values), hash('sha256', serialize($values))];
        }
        return $rows;
    }

    private function markers(): array
    {
        $ledger = $this->game->fixture->ledger;
        return $ledger->exclusive(fn () => $ledger->markers());
    }

    private function observedState(): array
    {
        $external = $this->game->fixture->ledger->exclusive(function () {
            $rows = [];
            foreach (['deletion_markers','deletion_receipts','spent_receipts'] as $table) {
                $rows[] = $this->external->query("SELECT * FROM $table ORDER BY 1")->fetchAll(PDO::FETCH_ASSOC);
            }
            return hash('sha256', serialize($rows));
        });
        return [$this->snapshot(), $external, $this->phases];
    }

    private function dispatch(string $method, string $route, array $fields): array
    {
        $headers = [['Content-Length','0']];
        foreach ($fields as $k=>$v) $headers[] = [$k, $v];
        $body = fopen('php://memory', 'r');
        try {
            return $this->router->dispatch($method, Router::API_BASE.$route, $headers, $body, '192.0.2.92');
        } finally {
            fclose($body);
        }
    }

    private function delete(string $token, bool $confirmed = true): int
    {
        $fields = $this->player['fields'] + ['X-Deletion-Receipt'=>$token];
        if ($confirmed) $fields['X-Confirm-Account-Deletion'] = 'delete-my-account';
        return $this->dispatch('DELETE', '/account', $fields)['status'];
    }

    private function poll(string $token, ?string $cookie = null, ?string $expected = null): void
    {
        $before = $this->observedState();
        $fields = ['Origin'=>$this->game->fixture->origin, 'X-Deletion-Receipt'=>$token];
        if ($cookie !== null) $fields['Cookie'] = $cookie;
        $response = $this->dispatch('POST', '/account/deletion-status', $fields);
        self::assertSame($before, $this->observedState());
        self::assertSame('no-store', $response['headers']['Cache-Control']);
        self::assertArrayNotHasKey('Set-Cookie', $response['headers']);
        self::assertSame($expected === 'pending' ? '2' : null, $response['headers']['Retry-After'] ?? null);
        $data = json_decode($response['body'], true, flags:JSON_THROW_ON_ERROR);
        if ($expected === null) {
            self::assertSame(404, $response['status']);
            self::assertSame(['code'=>'deletion-unconfirmed', 'message'=>'Deletion could not be confirmed with this receipt.',
                'requestId'=>$response['headers']['X-Request-Id']], $data);
        } else {
            self::assertSame(200, $response['status']);
            self::assertSame(['state'=>$expected, 'expiresAt'=>gmdate('Y-m-d\TH:i:s\Z', $this->markers()[0]['intentAt'] + 86400)], $data);
        }
    }

    public function testLostReplyConfirmsOnlyItsReceiptAndLeavesTheNextSignInAlone(): void
    {
        $this->authorize();
        $owner = $this->player['id'];
        $prior = $this->snapshot($owner);
        self::assertSame(3, $prior['wilderness_segments'][0]);
        self::assertSame(2, $prior['sessions'][0]);
        self::assertSame(1, $prior['write_receipts'][0]);
        self::assertGreaterThan(0, $prior['city_runs'][0]);
        self::assertGreaterThan(0, $prior['city_observations'][0]);
        self::assertGreaterThan(23, $prior['wilderness_observations'][0]);
        self::assertSame(4, $prior['wilderness_operations'][0]);
        $token = Security::token();
        $this->delete($token); // Deliberately discard the reply, including its status.
        self::assertSame(['intent-durable','live-committed','completed'], $this->phases);
        self::assertSame([$owner], array_column($this->markers(), 'accountId'));
        self::assertSame([], $this->snapshot($owner));
        self::assertSame([], $this->db->query('PRAGMA foreign_key_check')->fetchAll());
        $this->poll(Security::token(), $this->player['cookie']);
        $this->poll($token, expected:'completed');
        self::assertSame(401, $this->replays->restore($this->player)['status']);

        $f = $this->game->fixture;
        $guest = $f->sessions->bootstrap($this->player['cookie']);
        self::assertNull($guest['context']->accountId);
        $this->poll(Security::token(), explode(';', $guest['setCookie'])[0]);
        $later = $f->account('93', 'github');
        $later['fields'] = $f->fields($later);
        $this->game->grant($later['id'], true);
        $this->progress($later);
        $this->poll($token, $later['cookie'], 'completed');
        $this->poll(Security::token(), $later['cookie']);
        $this->assertReadable($later);
        $this->now += 86399;
        $this->poll($token, $later['cookie'], 'completed');
        ++$this->now;
        $this->poll($token, $later['cookie']);
        $this->poll($token);
        self::assertSame([], $this->snapshot($owner));
    }

    public static function interruptions(): iterable
    {
        yield 'intent only' => ['intent-durable', false];
        yield 'live commit without completion' => ['live-committed', false];
        yield 'intent outlives confirmation' => ['intent-durable', true];
    }

    #[DataProvider('interruptions')]
    public function testOnlySeparateRecoveryMayCompleteAPendingIntent(string $phase, bool $expire): void
    {
        $other = $this->game->owner('94');
        $this->progress($other);
        $this->now = time();
        $this->authorize();
        $this->stop = $phase;
        $token = Security::token();
        $survivor = $this->snapshot($other['id']);
        self::assertSame(503, $this->delete($token));
        self::assertNull($this->markers()[0]['completedAt']);
        $exists = $phase === 'intent-durable';
        self::assertSame($exists, (bool)$this->snapshot($this->player['id']));
        $this->poll($token, $other['cookie'], 'pending');
        $this->poll($token, $this->player['cookie'], 'pending');
        $this->poll(Security::token(), $this->player['cookie']);
        if ($expire) {
            $this->now += 86400;
            $this->poll($token);
        }
        $this->access->run(static fn () => null);
        self::assertSame($this->now, $this->markers()[0]['completedAt']);
        self::assertSame([], $this->snapshot($this->player['id']));
        self::assertSame($survivor, $this->snapshot($other['id']));
        $this->poll($token, $other['cookie'], $expire ? null : 'completed');
        self::assertSame([], $this->db->query('PRAGMA foreign_key_check')->fetchAll());
    }

    public function testExpiryOfASessionOrProofIsNeverConfirmation(): void
    {
        $token = Security::token();
        self::assertSame(403, $this->delete($token)); // Ordinary sign-in is insufficient.
        $this->authorize();
        self::assertSame(403, $this->delete($token, false));
        $this->now += 301;
        self::assertSame(403, $this->delete($token));
        $this->now = $this->player['context']->expiresAt;
        self::assertSame(401, $this->delete($token));
        $this->poll($token, $this->player['cookie']);
        self::assertSame([], $this->markers());
        self::assertSame([], $this->phases);
        self::assertSame(4, $this->snapshot($this->player['id'])['wilderness_operations'][0]);
    }
}
