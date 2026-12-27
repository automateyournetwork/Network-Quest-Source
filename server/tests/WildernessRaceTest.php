<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\WildernessRecords;
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessRace, WildernessReplays, WildernessVerdictCases as Cases};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessRace.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

final class WildernessRaceTest extends TestCase
{
    private const B1 = WildernessRecords::ACCORD;
    private const B2 = WildernessRecords::VERDICT;
    private WildernessChoices $choices;
    private PDO $db;
    private array $owner;
    private array $second;

    protected function setUp(): void
    {
        $this->choices = new WildernessChoices();
        $fixture = $this->choices->fixture;
        $this->db = $fixture->database->connection();
        $this->owner = $this->choices->owner('86');
        $guest = $fixture->sessions->bootstrap(null);
        $session = $fixture->database->immediate(fn (PDO $db) =>
            $fixture->sessions->rotateWithin($db, $guest['context'], $this->owner['id']));
        $this->second = ['fields'=>$fixture->fields([
            'cookie'=>explode(';', $session['setCookie'])[0], 'csrf'=>$session['csrfToken']])];
        foreach (['Cookie','X-CSRF-Token'] as $header) {
            self::assertTrue($this->owner['fields'][$header] !== $this->second['fields'][$header]);
        }
    }

    protected function tearDown(): void
    {
        unset($this->db);
        $this->choices->close();
    }

    public static function cases(): iterable
    {
        $pairs = [['save','save'], ['Link-State','DUAL'], ['return','replay']];
        foreach (['return','replay'] as $action) {
            $pairs[] = [$action, 'save'];
            $pairs[] = [$action, 'E4'];
        }
        for ($a = 1; $a <= 3; $a++) {
            for ($b = $a + 1; $b <= 4; $b++) $pairs[] = ["E$a", "E$b"];
        }
        foreach ($pairs as [$left, $right]) {
            foreach (['left'=>0,'right'=>1,'together'=>null] as $order=>$first) {
                yield "$left vs $right / $order" => [$left, $right, $first];
            }
        }
    }

    private static function key(int $id): string
    {
        return sprintf('86000000-0000-4000-8000-%012d', $id);
    }

    /** Independent operations are essential. A key collision alone would not
     * exercise the per-segment choice or revision checks. */
    private static function request(string $intent, stdClass $base, int $client): array
    {
        if ($intent === 'save') {
            $copy = clone $base;
            $copy->notebook = clone $base->notebook;
            $copy->notebook->personalNotes = "Observatory notebook $client";
            return ['save', self::key(10 + $client),
                json_encode($copy, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)];
        }
        if ($intent === 'return' || $intent === 'replay') {
            return [$intent, self::key(20 + $client), WildernessReplays::command($base, $intent,
                self::key(30 + $client), $intent === 'replay' ? self::key(40 + $client) : null)];
        }
        if (str_starts_with($intent, 'E')) {
            $action = self::B2;
            $image = Cases::hearing('DUAL', (int)$intent[1], 'returned');
        } else {
            $action = self::B1;
            $image = Cases::observatory(Cases::hearing('DUAL', 2, 'returned'), true);
            $accord = $image->episodes->spec007->activeRun->activeSegment->choices->$action;
            $accord->option = $intent;
            $accord->operationId = self::key(50 + $client);
        }
        $id = $image->episodes->spec007->activeRun->activeSegment->choices->$action->operationId;
        return [$action, $id, WildernessChoices::command($image, $action)];
    }

    private function earlier(): array
    {
        return array_map(fn ($table) => $this->db->query("SELECT * FROM $table ORDER BY 1,2,3")->fetchAll(),
            ['city_runs', 'city_operations', 'city_observations', 'preferences', 'identities']);
    }

    #[DataProvider('cases')]
    public function testTwoSessionsProduceExactlyOneAuthoritativeResult(string $left, string $right, ?int $first): void
    {
        // An admitted W09 save includes the filed IC-E2 crossing and prior city records.
        $signed = $left !== 'Link-State';
        $base = Cases::observatory(Cases::hearing('DUAL', 2, 'returned'), $signed);
        $prior = $base->episodes->spec007->activeRun;
        self::assertSame('IC-E2', $prior->origin->kind);
        self::assertSame(201, $this->choices->seed($this->owner, $base)['status']);
        $before = $this->db->query('SELECT * FROM saves')->fetch();
        $history = $this->earlier();
        $seedReceipt = $this->db->query('SELECT * FROM write_receipts')->fetch();
        $commands = [self::request($left, $base, 0), self::request($right, $base, 1)];
        self::assertNotSame($commands[0][1], $commands[1][1]);
        [$ready, $results, $reads] = WildernessRace::compete(
            $this->choices, [$this->owner, $this->second], $commands, $first);
        self::assertCount(3, array_unique([getmypid(), $ready[0][0], $ready[1][0]]));
        foreach ($ready as $opening) {
            self::assertSame([$this->owner['id'], 1, $prior->activeSegment->segmentId, (int)$signed,
                [1, '"save-1"', $before['payload_hash']]], array_slice($opening, 1));
        }
        $winning = array_keys(array_filter($results, fn ($reply) => $reply[0] === 200));
        self::assertCount(1, $winning, json_encode(array_column($results, 0)));
        $i = $winning[0];
        if ($first !== null) self::assertSame($first, $i);
        [$action, $key, $wire] = $commands[$i];
        $ack = json_decode($results[$i][1], flags: JSON_THROW_ON_ERROR);
        [$failure, $raw] = $results[1 - $i];
        $problem = json_decode($raw, flags: JSON_THROW_ON_ERROR);
        $saving = $action === 'save';
        $restarting = in_array($action, ['return','replay'], true);
        self::assertSame($saving ? 412 : 409, $failure);
        self::assertSame($saving
            ? ($commands[1 - $i][0] === 'save' ? 'save-conflict' : 'save-revision-changed')
            : 'wilderness-conflict', $problem->code);
        if ($problem->code === 'save-conflict') self::assertSame(2, $problem->currentSummary->revision);

        self::assertSame(200, $reads[0][0]);
        self::assertSame($reads[0], $reads[1], 'Both clients must restore the same current decisions.');
        $view = json_decode($reads[0][1], flags: JSON_THROW_ON_ERROR);
        self::assertSame($saving ? 2 : 1, $view->revision);
        self::assertSame((int)$signed + (int)!$saving, $view->epoch);
        self::assertSame((int)$signed, $view->savedEpoch);
        self::assertSame($history, $this->earlier());
        $slots = $this->db->query('SELECT * FROM saves')->fetchAll();
        self::assertCount(1, $slots);
        self::assertSame([$view->revision, '"save-'.$view->revision.'"', $slots[0]['payload_hash']], $reads[0][2]);
        $receipts = $this->db->query('SELECT * FROM write_receipts ORDER BY committed_revision')->fetchAll();
        self::assertSame($seedReceipt, $receipts[0]);
        self::assertCount($saving ? 2 : 1, $receipts);
        $ops = $this->db->query('SELECT * FROM wilderness_operations')->fetchAll();
        self::assertCount($saving ? 0 : 1, $ops);
        if ($saving) {
            self::assertSame($key, $ack->requestId);
            self::assertSame(2, $ack->committedRevision);
            self::assertSame($key, $receipts[1]['request_id']);
            self::assertSame(2, $slots[0]['revision']);
            self::assertSame($wire, $slots[0]['payload_json']);
            self::assertSame(hash('sha256', $wire), $slots[0]['payload_hash']);
            self::assertSame([], $view->changes);
        } else {
            self::assertSame($before, $slots[0], 'A decision cannot implicitly save or replace history.');
            self::assertSame($this->owner['id'], $ops[0]['account_id']);
            self::assertSame($key, $ops[0]['operation_id']);
            self::assertSame($key, $ack->operationId);
            self::assertSame($action, $ack->action);
            self::assertSame($results[$i][1], $ops[0]['receipt']);
            self::assertEquals([$ack], $view->changes);
        }
        $segments = $this->db->query('SELECT * FROM wilderness_segments ORDER BY ordinal')->fetchAll();
        self::assertCount($restarting ? 2 : 1, $segments);
        self::assertSame($prior->activeSegment->segmentId, $segments[0]['segment_id']);
        $expected = $saving ? $base : json_decode($wire, flags: JSON_THROW_ON_ERROR)->proof;
        $segment = $expected->episodes->spec007->activeRun->activeSegment;
        $observations = $this->db->query('SELECT observation_id FROM wilderness_observations ORDER BY position')
            ->fetchAll(PDO::FETCH_COLUMN);
        self::assertSame(array_column($segment->journal->evidence, 'id'), $observations);
        foreach (['accord'=>self::B1, 'verdict'=>self::B2] as $column=>$point) {
            $choice = $segment->choices->$point;
            self::assertEquals($choice, json_decode($segments[0][$column] ?? 'null', flags: JSON_THROW_ON_ERROR));
            self::assertEquals($restarting ? null : $choice, $view->active->choices->$point);
        }
        if ($restarting) {
            $new = $segments[1];
            $run = $action === 'return' ? $prior->runId : self::key(40 + $i);
            self::assertSame($run, $new['run_id']);
            self::assertSame(self::key(30 + $i), $new['segment_id']);
            self::assertNull($new['accord']);
            self::assertNull($new['verdict']);
            self::assertSame($action === 'return' ? 'spec007:W09' : 'spec007:W01', $view->active->roomId);
        }
        $active = $segments[array_key_last($segments)];
        self::assertSame($active['run_id'], $view->active->runId);
        self::assertSame($active['segment_id'], $view->active->segmentId);
        self::assertSame('ok', $this->db->query('PRAGMA integrity_check')->fetchColumn());
        self::assertSame([], $this->db->query('PRAGMA foreign_key_check')->fetchAll());
    }
}
