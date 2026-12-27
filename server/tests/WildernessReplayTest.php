<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{WildernessImageReader, WildernessRecords, WildernessReplay};
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessReplays, WildernessVerdictCases as Cases};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

final class WildernessReplayTest extends TestCase
{
    private const B1 = WildernessRecords::ACCORD;
    private const B2 = WildernessRecords::VERDICT;
    private WildernessChoices $choices;
    private WildernessReplays $replays;
    private PDO $db;
    private array $owner;

    protected function setUp(): void
    {
        $this->choices = new WildernessChoices();
        $this->db = $this->choices->fixture->database->connection();
        $this->owner = $this->choices->owner('84');
        $this->replays = new WildernessReplays($this->choices);
    }

    protected function tearDown(): void
    {
        unset($this->db, $this->replays);
        $this->choices->close();
    }

    private static function id(int $i): string
    {
        return sprintf('84000000-0000-4000-8000-%012d', $i);
    }

    private static function sample(string $name): stdClass
    {
        return json_decode(file_get_contents(__DIR__."/../../specs/007-network-endless-wilderness/contracts/examples/campaign-$name.json"),
            flags: JSON_THROW_ON_ERROR);
    }

    private function seed(stdClass $image): void
    {
        self::assertSame(201, $this->choices->seed($this->owner, $image)['status']);
    }

    private static function ok(array $result): stdClass
    {
        self::assertSame(200, $result['status'], $result['status'] === 200 ? '' : $result['body']);
        return json_decode($result['body'], flags: JSON_THROW_ON_ERROR);
    }

    private function saved(): array
    {
        return array_map(fn ($table) => $this->db->query("SELECT * FROM $table")->fetchAll(),
            ['saves', 'campaign_save_parts', 'write_receipts', 'city_runs']);
    }

    private function state(): array
    {
        return [$this->saved(), $this->db->query('SELECT * FROM wilderness_segments ORDER BY ordinal')->fetchAll(),
            $this->db->query('SELECT * FROM wilderness_operations ORDER BY operation_id')->fetchAll(),
            $this->db->query('SELECT * FROM wilderness_observations ORDER BY observation_id')->fetchAll()];
    }

    private function secondSession(): array
    {
        $f = $this->choices->fixture;
        $guest = $f->sessions->bootstrap(null);
        $signed = $f->database->immediate(fn ($db) => $f->sessions->rotateWithin($db, $guest['context'], $this->owner['id']));
        $fields = $f->fields(['cookie'=>explode(';', $signed['setCookie'])[0], 'csrf'=>$signed['csrfToken']]);
        self::assertNotSame($fields['Cookie'], $this->owner['fields']['Cookie']);
        return ['fields'=>$fields, 'context'=>$signed['context']];
    }

    public static function routes(): iterable
    {
        yield 'filed Spare Span' => ['postern', 'eligible', 'IC-E1', null];
        yield 'filed courier' => ['returned', 'eligible', 'IC-E2', null];
        yield 'dead letter from city receipt' => ['archive', 'eligible', 'dead-letter', 'copy'];
        yield 'dead letter from supplied example' => ['compact', 'eligible', 'dead-letter', 'example'];
        yield 'direct exercise' => ['minimum', 'historical', 'direct', null];
    }

    #[DataProvider('routes')]
    public function testWholeRunUsesOnlyEligibleDispatchOrOriginalExercise(
        string $route, string $dispatch, string $kind, ?string $letter
    ): void {
        $image = Cases::hearing('DUAL', 4, $route);
        $this->seed($image);
        $before = $this->saved();
        $reply = self::ok($this->replays->submit($this->owner, $image, 'replay', self::id(1), self::id(2), self::id(3)));
        self::assertSame($dispatch, $reply->dispatch);
        self::assertSame($kind, $reply->origin->kind);
        self::assertSame($letter, $reply->origin->letter ?? null);
        self::assertSame('spec007:W01', $reply->roomId);
        self::assertSame([], (array)$reply->retained);
        self::assertContains('spec007:O24', $reply->retired);
        $next = WildernessReplay::apply($image, 'replay', self::id(1), self::id(2), self::id(3));
        $run = $next->episodes->spec007->activeRun;
        self::assertEquals($image->episodes->spec007->activeRun, $next->episodes->spec007->archivedRuns[0]);
        self::assertEquals($image->episodes->spec001, $next->episodes->spec001);
        self::assertEquals($image->episodes->spec002, $next->episodes->spec002);
        self::assertEquals($image->outcomeHistory, $next->outcomeHistory);
        self::assertEquals($image->episodes->spec007->collection, $next->episodes->spec007->collection);
        self::assertSame([null,null], array_values((array)$run->activeSegment->choices));
        self::assertSame([], $run->archivedSegments);
        self::assertSame([], $run->activeSegment->journal->evidence);
        self::assertSame([], (array)$run->activeSegment->proofs);
        self::assertSame(self::id(3), $run->runId);
        self::assertSame(self::id(2), $run->activeSegment->segmentId);
        $state = $this->state();
        self::assertSame(422, $this->replays->submit($this->owner, $next, 'return', self::id(4), self::id(5))['status']);
        self::assertSame(422, $this->replays->submit($this->owner, $next, 'replay', self::id(4), self::id(5), self::id(6))['status']);
        self::assertSame($state, $this->state());
        self::assertSame($before, $this->saved());
        self::assertSame(200, $this->choices->seed($this->owner, $next, 1)['status']);
        $restored = self::ok($this->replays->restore($this->owner));
        self::assertSame($restored->savedEpoch, $restored->epoch);
        self::assertSame([], $restored->changes);
        self::assertSame(self::id(2), $restored->active->segmentId);
    }

    public function testTwoReturnsKeepEachEarnedReferenceThroughEarlierRetirements(): void
    {
        $image = self::sample('maximum');
        $this->seed($image);
        $before = $this->saved();
        $expected = [];
        $prior = $image->episodes->spec007->activeRun;
        foreach (['O01','O02','O03','O04','O05','O06','O07','O08','X1','X2','X3','X8'] as $label) {
            $id = "spec007:$label";
            if (isset($prior->activeSegment->proofs->$id)) $expected[$id] = $prior->activeSegment->proofs->$id;
        }
        self::assertCount(12, $expected);
        foreach ([1,3] as $offset) {
            $original = json_encode($image, JSON_THROW_ON_ERROR);
            $reply = self::ok($this->replays->submit($this->owner, $image, 'return', self::id($offset), self::id($offset+1)));
            self::assertEquals((object)$expected, $reply->retained);
            self::assertSame('preserved', $reply->dispatch);
            if ($offset === 1) {
                foreach (['O09','O24','X4','X5','X6','X7'] as $label) self::assertContains("spec007:$label", $reply->retired);
            } else self::assertSame([], $reply->retired);
            $next = WildernessReplay::apply($image, 'return', self::id($offset), self::id($offset + 1));
            self::assertSame($original, json_encode($image, JSON_THROW_ON_ERROR));
            $run = $next->episodes->spec007->activeRun;
            self::assertEquals($prior->origin, $run->origin);
            self::assertSame($prior->runId, $run->runId);
            self::assertEquals((object)$expected, $run->activeSegment->proofs);
            self::assertSame('spec007:W09', $run->roomId);
            self::assertSame([], $run->activeSegment->journal->evidence);
            self::assertSame([null,null], array_values((array)$run->activeSegment->choices));
            self::assertEquals($image->episodes->spec007->activeRun->activeSegment,
                $run->archivedSegments[array_key_last($run->archivedSegments)]);
            self::assertEquals($image->episodes->spec007->collection, $next->episodes->spec007->collection);
            self::assertEquals($image->outcomeHistory, $next->outcomeHistory);
            $overlay = self::ok($this->replays->restore($this->owner));
            self::assertSame($run->activeSegment->segmentId, $overlay->active->segmentId);
            self::assertEquals((object)$expected, $overlay->active->proofReferences);
            self::assertSame([], $overlay->missingObservationIds);
            self::assertSame($before, $this->saved());
            $image = $next;
        }
        self::assertSame(200, $this->choices->seed($this->owner, $image, 1)['status']);
    }

    public function testOlderSlotReconcilesPendingChoicesAndBothReplaysWithoutInventingReadings(): void
    {
        $hearing = Cases::hearing('Link-State', 3, 'postern');
        $initial = Cases::observatory($hearing);
        $this->seed($initial);
        $slot = $this->saved();
        $other = $this->secondSession();
        $accord = self::ok($this->choices->sign($this->owner, Cases::observatory($hearing, true)));
        $verdict = self::ok($this->choices->sign($this->owner, $hearing, self::B2));
        $signedState = $this->state();
        $signed = self::ok($this->replays->restore($other));
        self::assertSame(0, $signed->savedEpoch);
        self::assertSame(2, $signed->epoch);
        self::assertEquals([$accord,$verdict], $signed->changes);
        self::assertEquals($accord->signature, $signed->active->choices->{self::B1});
        self::assertEquals($verdict->signature, $signed->active->choices->{self::B2});
        $known = static fn ($x) => array_column($x->episodes->spec007->activeRun->activeSegment->journal->evidence, 'id');
        self::assertSame(array_values(array_diff($known($hearing), $known($initial))), $signed->missingObservationIds);
        self::assertNotEmpty($signed->missingObservationIds);
        self::assertSame($signedState, $this->state());
        $back = self::ok($this->replays->submit($other, $hearing, 'return', self::id(1), self::id(2)));
        $after = WildernessReplay::apply($hearing, 'return', self::id(1), self::id(2));
        $whole = self::ok($this->replays->submit($this->owner, $after, 'replay', self::id(3), self::id(4), self::id(5)));
        $state = $this->state();
        $answer = self::ok($this->replays->restore($other));
        self::assertSame(4, $answer->epoch);
        self::assertEquals([$accord,$verdict,$back,$whole], $answer->changes);
        self::assertSame($signed->missingObservationIds, $answer->missingObservationIds);
        self::assertSame($initial->episodes->spec007->activeRun->activeSegment->segmentId, $answer->savedSegmentId);
        self::assertSame(self::id(4), $answer->active->segmentId);
        self::assertSame(self::id(5), $answer->active->runId);
        self::assertSame('spec007:W01', $answer->active->roomId);
        self::assertSame([null,null], array_values((array)$answer->active->choices));
        self::assertSame([], (array)$answer->active->proofReferences);
        self::assertSame(409, $this->choices->seed($other, $hearing, 1)['status']);
        self::assertSame(409, $this->choices->seed($other, $after, 1)['status']);
        self::assertSame(409, $this->replays->submit($other, $hearing, 'return', self::id(6), self::id(7))['status']);
        self::assertEquals($verdict, self::ok($this->choices->sign($other, $hearing, self::B2)));
        self::assertSame($slot, $this->saved());
        self::assertSame($state, $this->state());
    }

    public function testConfirmationRechecksConsequencesAndRejectsStaleWarnings(): void
    {
        $image = self::sample('maximum');
        $this->seed($image);
        $raw = WildernessReplays::command($image, 'replay', self::id(2), self::id(3));
        $state = $this->state();
        foreach ([
            [400, fn ($x) => $x->confirmed = false],
            [400, fn ($x) => $x->confirmed = 1],
            [400, fn ($x) => $x->accountId = $this->owner['id']],
            [400, fn ($x) => $x->approved = true],
            [400, fn ($x) => $x->nextRunId = null],
            [400, fn ($x) => $x->review = []],
            [409, fn ($x) => $x->review->warningVersion = 2],
            [409, fn ($x) => $x->review->warningVersion = '1'],
            [409, fn ($x) => $x->review->activity = 'moving'],
            [409, fn ($x) => $x->review->retired = array_reverse($x->review->retired)],
            [409, fn ($x) => $x->review->retained = []],
            [409, fn ($x) => $x->review->origin->extra = true],
            [409, fn ($x) => $x->review->dispatch = 'historical'],
            [409, fn ($x) => $x->review->roomId = 'spec007:W09'],
            [409, fn ($x) => $x->review->choices->{self::B1} = null],
            [422, fn ($x) => $x->nextRunId = $x->nextSegmentId],
            [422, fn ($x) => $x->nextSegmentId = $x->proof->adventureId],
            [422, fn ($x) => $x->nextSegmentId = $x->review->segmentId],
            [422, fn ($x) => $x->proof->episodes->spec007->activeRun->safeState = 'moving'],
        ] as $i=>[$status, $change]) {
            $cmd = json_decode($raw, flags: JSON_THROW_ON_ERROR);
            $change($cmd);
            $answer = $this->replays->send($this->owner, json_encode($cmd, JSON_THROW_ON_ERROR), self::id(1));
            self::assertSame($status, $answer['status'], "Control $i");
            self::assertSame($state, $this->state());
        }
        self::assertSame(400, $this->replays->send($this->owner, '{"confirmed":true,'.substr($raw, 1), self::id(1))['status']);
        self::assertSame(422, $this->replays->send($this->owner, $raw, $image->adventureId)['status']);
        self::assertSame($state, $this->state());
        $cmd = json_decode($raw, flags: JSON_THROW_ON_ERROR);
        $cmd->review = (object)array_reverse((array)$cmd->review);
        $cmd->review->origin = (object)array_reverse((array)$cmd->review->origin);
        $new = json_encode($cmd, JSON_THROW_ON_ERROR);
        self::ok($this->replays->send($this->owner, $new, self::id(1)));
        self::assertSame(409, $this->replays->send($this->owner, $raw, self::id(1))['status']);
    }

    public function testOwnerSessionAndRightsRecheckedBeforeCommitAndRestore(): void
    {
        $image = self::sample('maximum');
        $this->seed($image);
        $other = $this->choices->owner('85');
        $state = $this->state();
        $send = fn ($who, $hook=null) => $this->replays->submit($who, $image, 'return', self::id(1), self::id(2), beforeRecheck:$hook);
        $other['id'] = $other['accountId'] = $this->owner['id'];
        self::assertSame(412, $send($other)['status']);
        self::assertSame(412, $this->replays->restore($other)['status']);
        foreach (['Cookie'=>401,'X-CSRF-Token'=>403,'Origin'=>403] as $key=>$status) {
            $auth = $this->owner;
            unset($auth['fields'][$key]);
            self::assertSame($status, $send($auth)['status']);
        }
        $deny = fn () => $this->choices->grant($this->owner['id'], false);
        self::assertSame(403, $send($this->owner, $deny)['status']);
        self::assertSame(403, $this->replays->restore($this->owner)['status']);
        $this->choices->grant($this->owner['id'], true);
        self::assertSame(403, $this->replays->restore($this->owner, $deny)['status']);
        $this->choices->grant($this->owner['id'], true);
        $f = $this->choices->fixture;
        $revoke = fn () => $f->database->immediate(fn ($db) => $f->sessions->revokeWithin($db, $this->owner['context']));
        self::assertSame(401, $send($this->owner, $revoke)['status']);
        self::assertSame(401, $this->replays->restore($this->owner)['status']);
        self::assertSame($state, $this->state());
    }

    public function testRollbackRecheckAndReceiptSurviveASecondSessionAndAnExplicitSave(): void
    {
        $image = self::sample('maximum');
        $this->seed($image);
        $other = $this->secondSession();
        $before = $this->state();
        $raw = WildernessReplays::command($image, 'return', self::id(2));
        $key = self::id(1);
        $observed = false;
        $attempt = $this->replays->send($this->owner, $raw, $key, function (PDO $db) use (&$observed, $before) {
            $observed = $db->query('SELECT COUNT(*) FROM wilderness_segments')->fetchColumn() === count($before[1]) + 1
                && $db->query('SELECT COUNT(*) FROM wilderness_operations')->fetchColumn() === 1;
            throw new RuntimeException('Synthetic interrupted transaction');
        });
        self::assertTrue($observed);
        self::assertSame(503, $attempt['status']);
        self::assertSame($before, $this->state());
        $winner = null;
        $reply = $this->replays->send($this->owner, $raw, $key, beforeRecheck:function () use ($other, $raw, $key, &$winner) {
            $winner = $this->replays->send($other, $raw, $key);
        });
        self::ok($reply);
        self::assertSame($winner['body'], $reply['body']);
        self::assertSame(409, $this->choices->submit($this->owner, $raw, $key)['status']);
        self::assertSame(200, $this->choices->seed($other, WildernessReplay::apply($image, 'return', $key, self::id(2)), 1)['status']);
        self::assertSame(412, $this->replays->send($this->owner, $raw, self::id(3))['status']);
        $state = $this->state();
        $this->choices->grant($this->owner['id'], false);
        self::assertSame($winner['body'], $this->replays->send($this->owner, $raw, $key)['body']);
        self::assertSame(409, $this->replays->send($this->owner, $raw.' ', $key)['status']);
        self::assertSame($state, $this->state());
    }

    public function testReceiptRecheckPrecedesAProvisionalRejection(): void
    {
        $image = self::sample('maximum');
        $this->seed($image);
        $other = $this->secondSession();
        $raw = WildernessReplays::command($image, 'return', self::id(2));
        $attempt = $this->replays->send($this->owner, '{"confirmed":false}', self::id(1),
            beforeRecheck:function () use ($other, $raw) {
                self::ok($this->replays->send($other, $raw, self::id(1)));
            });
        self::assertSame(409, $attempt['status']);
        self::assertCount(1, $this->state()[2]);
    }

    public function testUnsignedClaimsAndCompetingVerdictCannotReviveARetiredSegment(): void
    {
        $hearing = Cases::hearing('DUAL', 2);
        $initial = Cases::observatory($hearing);
        $signed = Cases::observatory($hearing, true);
        $this->seed($initial);
        $before = $this->state();
        self::assertSame(422, $this->replays->submit($this->owner, $initial, 'return', self::id(1), self::id(2))['status']);
        self::assertSame(409, $this->replays->submit($this->owner, $signed, 'return', self::id(1), self::id(2))['status']);
        self::assertSame($before, $this->state());
        self::ok($this->choices->sign($this->owner, $signed));
        $other = $this->secondSession();
        $late = $this->choices->sign($other, $hearing, self::B2, beforeRecheck:function () use ($signed) {
            self::ok($this->replays->submit($this->owner, $signed, 'return', self::id(1), self::id(2)));
        });
        self::assertSame(409, $late['status']);
        $state = $this->state();
        $alternative = Cases::observatory(Cases::hearing('Link-State', 2), true);
        $alternative->episodes->spec007->activeRun->activeSegment->choices->{self::B1}->operationId = self::id(6);
        self::assertSame(409, $this->choices->sign($other, $alternative)['status']);
        self::assertSame(409, $this->choices->seed($other, $signed, 1)['status']);
        self::assertSame($state, $this->state());
    }

    public function testRecheckDetectsRevisionChangeOnCommitOrRestoration(): void
    {
        $image = self::sample('maximum');
        $this->seed($image);
        $other = $this->secondSession();
        $reply = $this->replays->submit($this->owner, $image, 'return', self::id(1), self::id(2),
            beforeRecheck:fn () => $this->choices->seed($other, $image, 1));
        self::assertSame(412, $reply['status']);
        $restore = $this->replays->restore($this->owner, fn () => $this->choices->seed($other, $image, 2));
        self::assertSame(412, $restore['status']);
        self::assertSame(3, self::ok($this->replays->restore($this->owner))->revision);
        self::assertCount(0, $this->state()[2]);
    }

    public function testMultipartReferenceRebuildsOnlyRecordedReturnsOverPendingSignatures(): void
    {
        $image = Cases::hearing('Link-State', 3, 'archive');
        $initial = Cases::observatory($image);
        $journal = $initial->episodes->spec007->activeRun->activeSegment->journal;
        for ($i=0; $i<120; ++$i) {
            $journal->hypotheses[] = (object)['id'=>self::id(100+$i), 'roomId'=>'spec007:W09', 'attempt'=>2,
                'configurationRevision'=>3, 'assessment'=>null, 'text'=>str_repeat("\x1f", 512)];
        }
        $this->seed($initial);
        $before = $this->saved();
        self::assertGreaterThan(1, count($before[1]));
        $digest = $before[0][0]['payload_hash'];
        $signed = Cases::observatory($image, true);
        $proof = json_decode(WildernessChoices::referenceCommand($image, $digest, self::B2), flags: JSON_THROW_ON_ERROR)->proof;
        self::ok($this->choices->reference($this->owner, $signed, $digest));
        self::ok($this->choices->reference($this->owner, $image, $digest, self::B2));
        $wrong = $this->replays->submit($this->owner, $image, 'return', self::id(1), self::id(2), base:str_repeat('0', 64));
        self::assertSame(409, $wrong['status']);
        self::assertSame(422, $this->replays->submit($this->owner, $image, 'return', self::id(1), self::id(2), base:$digest)['status']);
        foreach (['return','return','replay'] as $i=>$action) {
            $key = self::id(2*$i+1);
            $segment = self::id(2*$i+2);
            $run = $action === 'replay' ? self::id(7) : null;
            $cmd = json_decode(WildernessReplays::command($image, $action, $segment, $run, base:$digest), flags: JSON_THROW_ON_ERROR);
            $cmd->proof = $proof;
            $raw = json_encode($cmd, JSON_THROW_ON_ERROR);
            self::assertLessThan(65536, strlen($raw));
            $reply = self::ok($this->replays->send($this->owner, $raw, $key));
            $overlay = self::ok($this->replays->restore($this->owner));
            self::assertSame($segment, $overlay->active->segmentId);
            self::assertSame($i+3, $overlay->epoch - $overlay->savedEpoch);
            self::assertEquals($reply->retained, $overlay->active->proofReferences);
            self::assertSame($before, $this->saved());
            $image = WildernessReplay::apply($image, $action, $key, $segment, $run);
        }
    }

    public function testExactSavedReferenceAndCorruptOverlayFailClosed(): void
    {
        $image = self::sample('maximum');
        $this->seed($image);
        $digest = $this->saved()[0][0]['payload_hash'];
        $first = self::ok($this->replays->submit($this->owner, $image, 'return', self::id(1), self::id(2), base:$digest));
        self::assertSame(self::id(2), $first->nextSegmentId);
        $this->db->exec('DELETE FROM wilderness_operations');
        $state = $this->state();
        self::assertSame(409, $this->replays->restore($this->owner)['status']);
        self::assertSame($state, $this->state());
    }
}
