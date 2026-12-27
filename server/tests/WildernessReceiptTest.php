<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\WildernessRecords;
use NetworkQuest\Tests\Support\{WildernessCapacity, WildernessChoices, WildernessReplays, WildernessVerdictCases as Cases};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

/** T070. A retry answers what committed. A restore answers what is current. */
final class WildernessReceiptTest extends TestCase
{
    private const B1 = WildernessRecords::ACCORD;
    private const B2 = WildernessRecords::VERDICT;
    private WildernessChoices $choices;
    private WildernessReplays $replays;
    private PDO $db;
    private array $owner;
    private array $second;

    protected function setUp(): void
    {
        $this->choices = new WildernessChoices();
        $this->replays = new WildernessReplays($this->choices);
        $this->owner = $this->choices->owner('87');
        $f = $this->choices->fixture;
        $this->db = $f->database->connection();
        $context = $f->sessions->bootstrap(null)['context'];
        $signed = $f->database->immediate(fn ($db) => $f->sessions->rotateWithin($db, $context, $this->owner['id']));
        $this->second = ['fields'=>$f->fields(['cookie'=>explode(';', $signed['setCookie'])[0], 'csrf'=>$signed['csrfToken']])];
        self::assertNotSame($this->owner['fields']['Cookie'], $this->second['fields']['Cookie']);
    }

    protected function tearDown(): void
    {
        unset($this->db, $this->replays);
        $this->choices->close();
    }

    private static function body(array $reply, int $status = 200): stdClass
    {
        self::assertSame($status, $reply['status'], $status === $reply['status'] ? '' : $reply['body']);
        return json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
    }

    private function saved(): array
    {
        return array_map(fn ($table) => $this->db->query("SELECT * FROM $table")->fetchAll(),
            ['saves','campaign_save_parts','city_runs','city_operations','write_receipts']);
    }

    private function durable(): array
    {
        return [$this->saved(), $this->db->query('SELECT * FROM wilderness_operations ORDER BY account_id,operation_id')->fetchAll(),
            $this->db->query('SELECT * FROM wilderness_segments ORDER BY account_id,ordinal')->fetchAll(),
            $this->db->query('SELECT * FROM wilderness_observations ORDER BY account_id,segment_id,position')->fetchAll()];
    }

    /** Three independent T056 hearings in story order. Remove only later work and its rewards.
     * No expected signature, replay ID or destination is obtained from the service. */
    private static function hearing(int $index): stdClass
    {
        $source = __DIR__.'/../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json';
        $image = json_decode(file_get_contents($source), flags: JSON_THROW_ON_ERROR);
        $w = $image->episodes->spec007;
        if ($index < 3) {
            $w->collection->itemIds = array_values(array_diff($w->collection->itemIds, ['spec007:item-enchanted-measuring-tape']));
            array_pop($image->outcomeHistory);
            if ($index === 1) {
                array_pop($image->outcomeHistory);
                $w->activeRun = array_pop($w->archivedRuns);
            } else {
                $w->activeRun->activeSegment = array_pop($w->activeRun->archivedSegments);
            }
        }
        return $image;
    }

    private static function atAccord(int $index, bool $signed = true): stdClass
    {
        $image = self::hearing($index);
        $w = $image->episodes->spec007;
        $run = $w->activeRun;
        $run->roomId = 'spec007:W09';
        $run->safePositionId = 'spec007:W09.entry';
        $run->safeState = 'safe-preparation';
        $s = $run->activeSegment;
        $s->choices->{self::B2} = null;
        if (!$signed) $s->choices->{self::B1} = null;
        array_pop($image->outcomeHistory);
        $journal = $s->journal;
        $journal->mapRoomIds = array_map(fn ($i) => "spec007:W0$i", range($index === 3 ? 9 : 1, 9));
        $journal->discoveryIds = $journal->completedQuestIds = $journal->assistance = $journal->hypotheses = [];
        $end = array_find_key($journal->evidence, fn ($row) => $row->stepId === 'field-09');
        self::assertNotNull($end);
        $journal->evidence = array_slice($journal->evidence, 0, $end + 1);
        $s->proofs = (object)array_filter((array)$s->proofs, fn ($id) =>
            preg_match('/^spec007:(O0[1-9]|X[1238])$/D', $id), ARRAY_FILTER_USE_KEY);
        // Use only the collection earned at the previous hearing. X6 comes after this visit.
        if ($index === 1) $w->collection->itemIds = $w->collection->recruits = $w->collection->compendiumIds = [];
        else $w->collection = self::hearing($index-1)->episodes->spec007->collection;
        return $image;
    }

    private function send(array $session, string $key, string $wire, bool $restart): array
    {
        return $restart ? $this->replays->send($session, $wire, $key) : $this->choices->submit($session, $wire, $key);
    }

    /** Discard the first response. The next session only has the previously prepared command. */
    private function loseThenRetry(array &$sent, string $key, string $wire, bool $restart): stdClass
    {
        $this->send($this->owner, $key, $wire, $restart);
        $q = $this->db->prepare('SELECT receipt FROM wilderness_operations WHERE account_id=? AND operation_id=?');
        $q->execute([$this->owner['id'], $key]);
        $stored = $q->fetchColumn();
        self::assertIsString($stored, "Missing committed receipt for $key");
        self::assertCount(count($sent)+1, $this->durable()[1]);
        $before = $this->durable();
        $reply = $this->send($this->second, $key, $wire, $restart);
        $receipt = self::body($reply);
        self::assertSame($stored, $reply['body']);
        self::assertSame($key, $receipt->operationId);
        self::assertSame(1, $receipt->revision);
        self::assertSame($before, $this->durable());
        $sent[$key] = [$wire, $restart, $stored];
        return $receipt;
    }

    public static function histories(): iterable
    {
        yield 'before the first accord' => [1,0];
        yield 'imported EW-E2 before the return' => [3,5];
    }

    private static function readings(stdClass $image): array
    {
        $w = $image->episodes->spec007;
        $ids = [];
        foreach ([...$w->archivedRuns, $w->activeRun] as $run) {
            foreach ([...$run->archivedSegments, $run->activeSegment] as $segment) {
                array_push($ids, ...array_column($segment->journal->evidence, 'id'));
            }
        }
        return $ids;
    }

    #[DataProvider('histories')]
    public function testReconcileCurrentSignaturesAcrossRunAndSegmentChanges(int $first, int $savedEpoch): void
    {
        $initial = $first === 1 ? self::atAccord(1, false) : self::hearing(2);
        self::body($this->choices->seed($this->owner, $initial), 201);
        $saved = $this->saved();
        $initialId = $initial->episodes->spec007->activeRun->activeSegment->segmentId;
        $sent = $changes = [];
        for ($index = $first; $index <= 3; ++$index) {
            $hearing = self::hearing($index);
            $run = $hearing->episodes->spec007->activeRun;
            $segment = $run->activeSegment;
            if ($index > 1) {
                $whole = $index === 2;
                $kind = $whole ? 'replay' : 'return';
                $key = ($whole ? $run->replay : $segment->return)->operationId;
                $wire = WildernessReplays::command(self::hearing($index-1), $kind, $segment->segmentId, $whole ? $run->runId : null);
                $changes[] = $this->loseThenRetry($sent, $key, $wire, true);
                $overlay = self::body($this->replays->restore($this->second));
                self::assertSame($whole ? 'spec007:W01' : 'spec007:W09', $overlay->active->roomId);
                self::assertSame([null, null], array_values((array)$overlay->active->choices));
                $expected = $whole ? [] : array_filter((array)$segment->proofs,
                    fn ($id) => preg_match('/^spec007:(O0[1-8]|X[1238])$/D', $id), ARRAY_FILTER_USE_KEY);
                self::assertCount($whole ? 0 : 12, $expected);
                self::assertEquals((object)$expected, $overlay->active->proofReferences);
            }
            foreach ([self::B1=>self::atAccord($index), self::B2=>$hearing] as $action=>$proposal) {
                $claim = $segment->choices->$action;
                $wire = WildernessChoices::command($proposal, $action);
                $changes[] = $ack = $this->loseThenRetry($sent, $claim->operationId, $wire, false);
                self::assertEquals($claim, $ack->signature);
                $prior = $this->durable();
                $overlay = self::body($this->replays->restore($this->second));
                self::assertSame($initialId, $overlay->savedSegmentId);
                self::assertSame($savedEpoch, $overlay->savedEpoch);
                self::assertSame($savedEpoch+count($changes), $overlay->epoch);
                self::assertEquals($changes, $overlay->changes);
                self::assertSame($run->runId, $overlay->active->runId);
                self::assertSame($segment->segmentId, $overlay->active->segmentId);
                self::assertEquals($proposal->episodes->spec007->activeRun->activeSegment->choices, $overlay->active->choices);
                $missing = array_diff(self::readings($proposal), self::readings($initial));
                self::assertEqualsCanonicalizing(array_values($missing), $overlay->missingObservationIds);
                self::assertSame($prior, $this->durable());
                self::assertSame($saved, $this->saved());
            }
        }

        self::assertSame(8, $overlay->epoch);
        self::assertSame('Link-State', $overlay->active->choices->{self::B1}->option);
        self::assertSame('spec007:EW-E3', $overlay->active->choices->{self::B2}->option);
        self::assertContains($segment->choices->{self::B1}->proofId, $overlay->missingObservationIds);
        self::assertObjectNotHasProperty('spec007:O09', $overlay->active->proofReferences);
        $before = $this->durable();
        $route = new WildernessCapacity($this->choices->fixture);
        $old = self::body($route->request('GET', '/save', $this->second['fields']));
        self::assertSame(1, $old->summary->revision);
        self::assertEquals($initial, $old->snapshot);
        self::body($this->choices->seed($this->second, self::hearing(2), 1), 409);
        self::assertSame($before, $this->durable());
        self::body($this->choices->seed($this->second, $hearing, 1));
        $current = self::body($route->request('GET', '/save', $this->second['fields']));
        self::assertSame(2, $current->summary->revision);
        self::assertEquals($hearing, $current->snapshot);
        self::assertEquals($old->snapshot->episodes->spec001, $current->snapshot->episodes->spec001);
        self::assertEquals($old->snapshot->episodes->spec002, $current->snapshot->episodes->spec002);
        $fresh = self::body($this->replays->restore($this->owner));
        self::assertSame([2,8,8,[],[]], [$fresh->revision,$fresh->savedEpoch,$fresh->epoch,$fresh->changes,$fresh->missingObservationIds]);
        self::assertEquals($segment->choices, $fresh->active->choices);
        self::assertCount(1, $this->saved()[0]);
        $before = $this->durable();
        foreach (array_reverse($sent, true) as $key=>[$wire,$restart,$stored]) {
            $reply = $this->send($this->second, strtoupper($key), $wire, $restart);
            self::body($reply);
            self::assertSame($stored, $reply['body']);
            self::body($this->send($this->owner, $key, $wire."\n", $restart), 409);
            self::body($this->send($this->owner, $key, $wire, !$restart), 409);
        }
        self::assertSame($before, $this->durable());
        self::assertEquals($fresh, self::body($this->replays->restore($this->second)));
    }

    /** T060 uses a separate local publisher for v3. Its retained save receipts
     * remain readable through the issued save route even though v3 writes are off. */
    public function testDelayedSaveAcknowledgementCannotReplaceOrHideLaterDecisions(): void
    {
        $initial = self::atAccord(1, false);
        $this->choices->seed($this->owner, $initial);
        $q = $this->db->query('SELECT request_id FROM write_receipts');
        $key = $q->fetchColumn();
        $q->closeCursor();
        self::assertIsString($key);
        $raw = json_encode($initial, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $route = new WildernessCapacity($this->choices->fixture);
        $headers = $this->second['fields'] + ['If-None-Match'=>'*', 'X-Save-Mode'=>'manual', 'Idempotency-Key'=>$key];
        $retry = fn () => self::body($route->request('PUT', '/save', $headers, $raw));
        $first = $retry();
        self::assertTrue($first->replayed);
        self::assertSame(1, $first->committedRevision);
        $accord = self::atAccord(1);
        self::body($this->choices->sign($this->owner, $accord));
        self::body($this->choices->seed($this->owner, $accord, 1));
        $verdict = self::body($this->choices->sign($this->owner, self::hearing(1), self::B2, 2));
        $before = $this->durable();
        $late = $retry();
        self::assertTrue($late->replayed);
        self::assertSame([$key,1,$first->committedAt,2],
            [$late->requestId,$late->committedRevision,$late->committedAt,$late->currentSummary->revision]);
        self::assertSame('idempotency-conflict',
            self::body($route->request('PUT', '/save', $headers, $raw.' '), 409)->code);
        $read = self::body($route->request('GET', '/save', $this->second['fields']));
        self::assertSame(2, $read->summary->revision);
        self::assertEquals($accord, $read->snapshot);
        $overlay = self::body($this->replays->restore($this->second));
        self::assertSame(2, $overlay->revision);
        self::assertEquals([$verdict], $overlay->changes);
        self::assertEquals($verdict->signature, $overlay->active->choices->{self::B2});
        self::assertSame($before, $this->durable());
    }

    public function testExactInterveningReceiptBeatsProvisionalDenialAndNewerRevision(): void
    {
        self::body($this->choices->seed($this->owner, self::atAccord(1, false)), 201);
        $signed = self::atAccord(1);
        $key = $signed->episodes->spec007->activeRun->activeSegment->choices->{self::B1}->operationId;
        $wire = WildernessChoices::referenceCommand($signed, $this->saved()[0][0]['payload_hash']);
        $id = $this->owner['id'];
        $this->choices->grant($id, false);
        // The compact proposal cannot load its base without the grant.
        self::body($this->choices->submit($this->owner, $wire, $key), 403);
        $winner = $saved = null;
        $out = $this->choices->submit($this->owner, $wire, $key,
            beforeRecheck:function () use ($wire, $id, $key, $signed, &$winner, &$saved) {
                $this->choices->grant($id, true);
                $winner = $this->choices->submit($this->second, $wire, $key);
                $saved = $this->choices->seed($this->second, $signed, 1);
                $this->choices->grant($id, false);
            });
        self::body($winner);
        self::assertSame(2, self::body($saved)->committedRevision);
        self::assertSame(1, self::body($out)->revision);
        self::assertSame($winner['body'], $out['body']);
        self::assertCount(1, $this->durable()[1]);
        $before = $this->durable();
        self::assertSame($winner['body'], $this->choices->submit($this->second, $wire, $key)['body']);
        self::body($this->replays->restore($this->second), 403);
        $guest = $this->second;
        unset($guest['fields']['Cookie']);
        self::body($this->choices->submit($guest, $wire, $key), 401);
        self::assertSame($before, $this->durable());
    }

    public function testSameAdventureAndKeysResolveOnlyToTheAuthenticatedOwnersAnswers(): void
    {
        $key = 'ab870000-0000-4000-8000-000000000001';
        $restart = 'ab870000-0000-4000-8000-000000000002';
        $left = Cases::observatory(Cases::hearing('Link-State', 1), true);
        $right = Cases::observatory(Cases::hearing('DUAL', 4), true);
        self::assertSame($left->adventureId, $right->adventureId);
        $other = $this->choices->owner('88');
        $other['id'] = $other['accountId'] = $this->owner['id']; // Only the session selects an owner.
        $pairs = [];
        foreach ([[$this->owner,$left,'return'],[$other,$right,'replay']] as [$session,$image,$action]) {
            $claim = $image->episodes->spec007->activeRun->activeSegment->choices->{self::B1};
            $claim->operationId = $key;
            $initial = json_decode(json_encode($image, JSON_THROW_ON_ERROR), flags: JSON_THROW_ON_ERROR);
            $initial->episodes->spec007->activeRun->activeSegment->choices->{self::B1} = null;
            self::body($this->choices->seed($session, $initial), 201);
            $wire = WildernessChoices::command($image);
            $choice = self::body($this->choices->submit($session, $wire, $key));
            self::assertEquals($claim, $choice->signature);
            $newRun = $action === 'return' ? null : 'ab870000-0000-4000-8000-000000000004';
            $move = WildernessReplays::command($image, $action, 'ab870000-0000-4000-8000-000000000003', $newRun);
            $ack = self::body($this->replays->send($session, $move, $restart));
            self::assertSame($action, $ack->action);
            $pairs[] = [$session,$wire,$choice,$move,$ack];
        }
        $before = $this->durable();
        self::assertCount(2, $before[0][0]);
        self::assertCount(4, $before[1]);
        foreach ($pairs as $i=>[$session,$wire,$choice,$move,$ack]) {
            self::assertEquals($choice, self::body($this->choices->submit($session, $wire, strtoupper($key))));
            self::assertEquals($ack, self::body($this->replays->send($session, $move, strtoupper($restart))));
            self::body($this->choices->submit($session, $pairs[1-$i][1], $key), 409);
            self::body($this->replays->send($session, $pairs[1-$i][3], $restart), 409);
            $overlay = self::body($this->replays->restore($session));
            self::assertEquals([$choice, $ack], $overlay->changes);
            self::assertSame($i ? 'spec007:W01' : 'spec007:W09', $overlay->active->roomId);
        }
        self::assertSame($before, $this->durable());
    }
}
