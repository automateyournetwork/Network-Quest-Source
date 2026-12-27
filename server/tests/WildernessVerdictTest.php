<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\WildernessImageReader;
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessVerdictCases as Cases};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessChoices.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';
require_once __DIR__.'/../src/WildernessVerdict.php';

final class WildernessVerdictTest extends TestCase
{
    private const B1 = 'spec007:EW-B1';
    private const B2 = 'spec007:EW-B2';
    private const OTHER = '83000000-0000-4000-8000-000000000001';
    private const ROUTES = ['spare'=>'postern', 'courier'=>'returned', 'dead'=>'archive', 'blank'=>'minimum'];

    private WildernessChoices $service;
    private PDO $db;
    private array $owner;

    protected function setUp(): void
    {
        $this->service = new WildernessChoices();
        $this->db = $this->service->fixture->database->connection();
        $this->owner = $this->service->owner();
    }

    protected function tearDown(): void
    {
        unset($this->db);
        $this->service->close();
    }

    private static function segment(stdClass $image): stdClass
    {
        return $image->episodes->spec007->activeRun->activeSegment;
    }

    private static function observation(stdClass $image, string $step): stdClass
    {
        return array_find(self::segment($image)->journal->evidence, static fn ($row) => $row->stepId === $step)
            ?? throw new LogicException("Missing control step $step");
    }

    /** Read the slot, its ordinary receipts and prior world authority independently of the signer. */
    private function saved(): array
    {
        return [
            $this->db->query('SELECT * FROM saves ORDER BY account_id')->fetchAll(),
            $this->db->query('SELECT * FROM campaign_save_parts ORDER BY account_id,part_index')->fetchAll(),
            $this->db->query('SELECT * FROM write_receipts ORDER BY account_id,request_id')->fetchAll(),
            $this->db->query('SELECT * FROM city_runs ORDER BY account_id,adventure_id,generation')->fetchAll(),
        ];
    }

    private function records(): array
    {
        return [
            $this->db->query('SELECT * FROM wilderness_segments ORDER BY account_id,segment_id')->fetchAll(),
            $this->db->query('SELECT * FROM wilderness_operations ORDER BY account_id,operation_id')->fetchAll(),
            $this->db->query('SELECT * FROM wilderness_observations ORDER BY account_id,observation_id')->fetchAll(),
        ];
    }

    private static function accepted(array $response): stdClass
    {
        self::assertSame(200, $response['status'], $response['status'] === 200 ? '' : $response['body']);
        return json_decode($response['body'], false, flags: JSON_THROW_ON_ERROR);
    }

    /** Start with no server signatures. The successful accord is deliberately newer than the slot. */
    private function signAccord(stdClass $hearing): void
    {
        $this->service->seed($this->owner, Cases::observatory($hearing));
        $before = $this->saved();
        $reply = self::accepted($this->service->sign($this->owner, Cases::observatory($hearing, true)));
        self::assertSame(self::B1, $reply->action);
        self::assertEquals(self::segment($hearing)->choices->{self::B1}, $reply->signature);
        self::assertSame($before, $this->saved());
    }

    private function refuse(stdClass $image, string $case, int $status = 422, ?array $auth = null,
        int $revision = 1, ?string $key = null): void
    {
        $stored = $this->saved();
        $authority = $this->records();
        $reply = $this->service->sign($auth ?? $this->owner, $image, self::B2, $revision, $key);
        self::assertSame($status, $reply['status'], $case);
        self::assertSame($stored, $this->saved(), $case);
        self::assertSame($authority, $this->records(), $case);
    }

    private static function deck(): array
    {
        $path = __DIR__.'/../../tests/fixtures/spec007/T027/cases.json';
        return json_decode(file_get_contents($path), false, flags: JSON_THROW_ON_ERROR)->cases;
    }

    public static function stories(): iterable
    {
        foreach (self::deck() as $case) {
            if ($case->variant !== 'story') continue;
            $input = $case->initial;
            yield $case->id => [self::ROUTES[$input->origin], $input->accord, (int)substr($input->verdict, -1),
                $case->expected->residual->verdict];
        }
    }

    #[DataProvider('stories')]
    public function testConfirmedVerdictPersistsOnceWithoutSaving(string $route, string $accord, int $ending, string $expected): void
    {
        $image = Cases::hearing($accord, $ending, $route);
        $this->signAccord($image);
        $before = $this->saved();
        $run = $image->episodes->spec007->activeRun;
        $claim = $run->activeSegment->choices->{self::B2};
        $reply = self::accepted($this->service->sign($this->owner, $image, self::B2));
        self::assertSame(self::B2, $reply->action);
        self::assertSame($image->adventureId, $reply->adventureId);
        self::assertSame($run->runId, $reply->runId);
        self::assertSame($run->activeSegment->segmentId, $reply->segmentId);
        self::assertSame($claim->operationId, $reply->operationId);
        self::assertSame(1, $reply->revision);
        self::assertSame('spec007:'.$expected, $reply->signature->option);
        self::assertEquals($claim, $reply->signature);

        [$segments, $operations] = $committed = $this->records();
        self::assertCount(1, $segments);
        self::assertSame($this->owner['accountId'], $segments[0]['account_id']);
        self::assertEquals($claim, json_decode($segments[0]['verdict'], false, flags: JSON_THROW_ON_ERROR));
        self::assertCount(2, $operations);
        self::assertContains($claim->operationId, array_column($operations, 'operation_id'));
        self::assertEquals($reply, self::accepted($this->service->sign($this->owner, $image, self::B2)));
        self::assertSame($committed, $this->records());
        self::assertSame($before, $this->saved());
    }

    public static function omissions(): iterable
    {
        $missing = [];
        foreach (self::deck() as $case) {
            if ($case->variant !== 'single-omission' || $case->expected->reason !== 'missing-proof') continue;
            $input = $case->initial;
            $missing[$input->accord][(int)substr($input->verdict, -1)][] = $case->expected->events[0]->missing[0];
        }
        foreach (['Link-State','DUAL'] as $accord) {
            foreach (range(1, 4) as $ending) yield "$accord EW-E$ending" => [$accord, $ending, $missing[$accord][$ending]];
        }
    }

    #[DataProvider('omissions')]
    public function testEveryProofMustBePresentAndCited(string $accord, int $ending, array $subjects): void
    {
        $hearing = Cases::hearing($accord, $ending);
        $this->signAccord($hearing);
        self::assertSame(array_map(static fn ($i) => sprintf('spec007:O%02d', $i), range(1, 23)), $subjects);
        foreach ($subjects as $index => $subject) {
            $image = Cases::hearing($accord, $ending);
            unset(self::segment($image)->proofs->$subject);
            $this->refuse($image, "No current proof for $subject");

            $image = Cases::hearing($accord, $ending);
            // Retain 23 distinct real UUIDs but cite a non-proof observation.
            $claim = self::segment($image)->choices->{self::B2};
            $claim->proofIds[$index] = self::observation($image, 'register')->id;
            self::assertCount(23, array_unique($claim->proofIds));
            $this->refuse($image, "Wrong observation for $subject");
        }
        // A previous refusal cannot reserve the operation or close the hearing.
        self::accepted($this->service->sign($this->owner, $hearing, self::B2));
    }

    public function testEachRemedyNeedsItsOwnObservationsAndAssignment(): void
    {
        $this->signAccord(Cases::hearing('Link-State', 3));
        $changes = [
            [1, 'static', 'backup', '203.0.113.18'],
            [1, 'static', 'leak', 'unfiltered'],
            [1, 'letter4', 'reply', []],
            [2, 'dynamic', 'method', 'feasible-successor'],
            [2, 'dynamic', 'leak', 'unfiltered'],
            [2, 'letter4', 'destination', '198.51.100.8'],
            [3, 'dynamic', 'bgp', '198.51.100.0/25'],
            [3, 'letter6', 'reply', []],
            [3, 'bound', 'reply', ['2001:db8:23::31', 41112]],
            [3, 'field-15', 'redistribute', 'EIGRP'],
            [3, 'field-22', 'backbone', 'EIGRP for IPv6'],
            [3, 'abr-summary', 'gap', 'forward'],
            [4, 'report', 'certify', true],
            [4, 'report', 'retest', ''],
            [4, 'bundles', 'protocol', [6]],
        ];
        foreach ($changes as [$ending, $step, $field, $value]) {
            $image = Cases::hearing('Link-State', $ending);
            $row = self::observation($image, $step);
            // Unfiltered /25 and /32 remedies are still legitimate. Use a losing /24.
            if ($step === 'static' && $field === 'leak') $row->fields->prefix = '198.51.100.0/24';
            $row->fields->$field = $value;
            $this->refuse($image, "EW-E$ending $step $field");
        }
        foreach ([1,2,3,4] as $ending) {
            $claim = self::segment(Cases::hearing('Link-State', $ending))->choices->{self::B2};
            foreach (['hearing','ticketIds'] as $group) {
                foreach ($claim->$group as $key => $id) {
                    $image = Cases::hearing('Link-State', $ending);
                    self::segment($image)->choices->{self::B2}->$group->$key = $claim->proofIds[0];
                    $this->refuse($image, "EW-E$ending wrong $key");
                }
            }
        }
        $image = Cases::hearing('Link-State', 1);
        $static = self::observation($image, 'static');
        $static->fields->leak = 'unfiltered';
        $static->fields->prefix = '198.51.100.7/32';
        self::accepted($this->service->sign($this->owner, $image, self::B2));
    }

    public function testAdmittedHistoryCannotSelectItsOwnAuthority(): void
    {
        $image = Cases::hearing('DUAL', 4);
        $this->service->seed($this->owner, Cases::observatory($image));
        $this->refuse($image, 'Claimed accord without a server signature', 409);
        self::accepted($this->service->sign($this->owner, Cases::observatory($image, true)));
        $this->refuse($image, 'Stale save revision', 412, revision: 2);
        $this->refuse($image, 'Different owner without a slot', 412, $this->service->owner('42'));
        $this->refuse($image, 'No Level 3 grant', 403, $this->service->owner('43', false));
        $this->refuse(Cases::hearing('Link-State', 4), 'Other accord', 409);

        $run = $image->episodes->spec007->activeRun;
        $segment = $run->activeSegment;
        $verdict = $segment->choices->{self::B2};
        foreach (['adventure'=>$image->adventureId, 'run'=>$run->runId, 'segment'=>$segment->segmentId,
                  'accord'=>$verdict->accordOperationId, 'O09'=>$verdict->proofIds[8]] as $label=>$id) {
            $raw = str_replace($id, self::OTHER, json_encode($image, JSON_THROW_ON_ERROR));
            $valid = WildernessImageReader::readNative($raw)->validation;
            self::assertTrue($valid->ok, $label);
            $this->refuse($valid->candidate(), "Replaced $label", 409);
        }
        $away = Cases::hearing('DUAL', 4);
        $awayRun = $away->episodes->spec007->activeRun;
        $awayRun->roomId = 'spec007:W23';
        $awayRun->safePositionId = 'spec007:W23.entry';
        $awayRun->safeState = 'stable-exploration';
        self::assertTrue(WildernessImageReader::readNative(json_encode($away, JSON_THROW_ON_ERROR))->validation->ok);
        $this->refuse($away, 'Valid past visit with no current W24 hearing');

        self::accepted($this->service->sign($this->owner, $image, self::B2));
        $this->refuse(Cases::hearing('DUAL', 1), 'Hearing already closed', 409);
        $this->refuse($image, 'Receipt cannot be claimed by another owner', 412, $this->service->owner('44'));
    }

    public function testNoPartialVerdictAndNoAwardsOnFailure(): void
    {
        $image = Cases::hearing('DUAL', 3);
        $this->signAccord($image);
        $saved = $this->saved();
        $records = $this->records();
        $seen = false;
        $reply = $this->service->sign($this->owner, $image, self::B2, beforeCommit: function () use (&$seen) {
            $seen = true;
            throw new RuntimeException('Synthetic interruption');
        });
        self::assertTrue($seen);
        self::assertSame(503, $reply['status']);
        self::assertSame($records, $this->records());
        self::assertSame($saved, $this->saved());
        foreach (['warningVersion'=>2, 'assignmentId'=>self::OTHER, 'accordOperationId'=>self::OTHER] as $field=>$value) {
            $altered = Cases::hearing('DUAL', 3);
            self::segment($altered)->choices->{self::B2}->$field = $value;
            $this->refuse($altered, $field);
        }
        $changed = Cases::hearing('DUAL', 3);
        self::observation($changed, 'field-23')->staleReason = 'retry';
        $this->refuse($changed, 'Expired O23');
        $this->refuse($image, 'Wrong operation key', key: self::OTHER);
        self::accepted($this->service->sign($this->owner, $image, self::B2));
        self::assertSame($saved, $this->saved());
    }

    public function testAfterReturnOnlyTheRetainedProofsMayComeFromHistory(): void
    {
        $example = __DIR__.'/../../specs/007-network-endless-wilderness/contracts/examples/campaign-maximum.json';
        $raw = file_get_contents($example);
        $image = json_decode($raw, false, flags: JSON_THROW_ON_ERROR);
        $base = json_decode($raw, false, flags: JSON_THROW_ON_ERROR);
        $run = $base->episodes->spec007->activeRun;
        $run->safeState = 'safe-preparation';
        $segment = $run->activeSegment;
        $segment->choices->{self::B2} = null;
        array_pop($base->outcomeHistory);
        self::assertSame('bundles', array_pop($segment->journal->evidence)->stepId);
        $this->service->seed($this->owner, $base);
        $retired = $run->archivedSegments[0]->proofs;
        $claim = self::segment($image)->choices->{self::B2};
        foreach (range(1, 8) as $i) self::assertSame($retired->{"spec007:O0$i"}, $claim->proofIds[$i - 1]);
        foreach (range(9, 23) as $i) {
            $other = json_decode($raw, false, flags: JSON_THROW_ON_ERROR);
            $id = $retired->{sprintf('spec007:O%02d', $i)};
            self::assertNotSame($claim->proofIds[$i - 1], $id);
            self::segment($other)->choices->{self::B2}->proofIds[$i - 1] = $id;
            $this->refuse($other, "Retired objective $i");
        }
        self::accepted($this->service->sign($this->owner, $image, self::B2));
    }

    public function testRecheckUsesCurrentRightsAndPrioritizesAnInterveningReceipt(): void
    {
        $image = Cases::hearing('Link-State', 2);
        $this->signAccord($image);
        $saved = $this->saved();
        $records = $this->records();
        $account = $this->owner['accountId'];
        $response = $this->service->sign($this->owner, $image, self::B2,
            beforeRecheck: fn () => $this->service->grant($account, false));
        self::assertSame(403, $response['status']);
        self::assertSame($records, $this->records());

        $this->service->grant($account, true);
        $winner = null;
        $response = $this->service->sign($this->owner, $image, self::B2,
            beforeRecheck: function () use (&$winner, $account, $image) {
                $winner = $this->service->sign($this->owner, $image, self::B2);
                $this->service->grant($account, false);
            });
        self::assertEquals(self::accepted($winner), self::accepted($response));
        self::assertCount(2, $this->records()[1]);
        self::assertSame($saved, $this->saved());
    }

    public function testIdenticalOperationIdsAreIndependentAcrossAccounts(): void
    {
        $first = Cases::hearing('DUAL', 2);
        $this->signAccord($first);
        $other = $this->service->owner('45');
        $second = Cases::hearing('DUAL', 4);
        $secondOperation = self::segment($second)->choices->{self::B2}->operationId;
        $shared = self::segment($first)->choices->{self::B2}->operationId;
        $second = json_decode(str_replace($secondOperation, $shared, json_encode($second, JSON_THROW_ON_ERROR)),
            false, flags: JSON_THROW_ON_ERROR);
        $this->service->seed($other, Cases::observatory($second));
        self::accepted($this->service->sign($other, Cases::observatory($second, true)));
        $saved = $this->saved();
        $one = self::accepted($this->service->sign($this->owner, $first, self::B2));
        $two = self::accepted($this->service->sign($other, $second, self::B2));
        self::assertSame($one->operationId, $two->operationId);
        self::assertSame('spec007:EW-E2', $one->signature->option);
        self::assertSame('spec007:EW-E4', $two->signature->option);
        self::assertEquals($one, self::accepted($this->service->sign($this->owner, $first, self::B2)));
        self::assertEquals($two, self::accepted($this->service->sign($other, $second, self::B2)));
        $this->refuse($second, 'Same owner and operation with a different fingerprint', 409);
        self::assertCount(4, $this->records()[1]);
        self::assertSame($saved, $this->saved());
    }

    public function testReferenceKeepsMultipartNotebookOutOfTheVerdict(): void
    {
        $hearing = Cases::hearing('Link-State', 3);
        $seed = Cases::observatory($hearing);
        $accord = Cases::observatory($hearing, true);
        $notes = [];
        foreach (range(1, 128) as $n) {
            $notes[] = (object)['id'=>sprintf('83000000-0000-4000-8000-%012d', $n),
                'attempt'=>1, 'roomId'=>'spec007:W09', 'configurationRevision'=>0,
                'text'=>str_repeat('🧭', 512), 'assessment'=>null];
        }
        foreach ([$seed, $accord, $hearing] as $image) {
            self::segment($image)->journal->hypotheses = $notes;
        }
        self::assertSame(201, $this->service->seed($this->owner, $seed)['status']);
        $before = $this->saved();
        $hash = $before[0][0]['payload_hash'];
        self::assertCount(2, $before[1]);
        self::assertSame($hash, hash('sha256', implode('', array_column($before[1], 'payload'))));
        self::assertGreaterThan(262144, strlen(WildernessChoices::command($hearing, self::B2)));
        $wire = WildernessChoices::referenceCommand($hearing, $hash, self::B2);
        self::assertLessThanOrEqual(262144, strlen($wire));
        self::assertStringNotContainsString('hypotheses', $wire);
        self::accepted($this->service->reference($this->owner, $accord, $hash));

        $prior = $this->records();
        $stale = $this->service->reference($this->owner, $hearing, str_repeat('0', 64), self::B2);
        self::assertSame(409, $stale['status']);
        $this->refuse($hearing, 'Oversize inline request', 413);
        $bad = Cases::hearing('Link-State', 3);
        self::observation($bad, 'bound')->fields->reply = [];
        self::assertSame(422, $this->service->reference($this->owner, $bad, $hash, self::B2)['status']);
        $command = json_decode($wire, false, flags: JSON_THROW_ON_ERROR);
        $command->proof->personalNotes = 'The choice must never edit the notebook.';
        $key = self::segment($hearing)->choices->{self::B2}->operationId;
        self::assertSame(400, $this->service->submit($this->owner, json_encode($command, JSON_THROW_ON_ERROR), $key)['status']);
        self::assertSame($prior, $this->records());

        $receipt = self::accepted($this->service->reference($this->owner, $hearing, $hash, self::B2));
        self::assertEquals(self::segment($hearing)->choices->{self::B2}, $receipt->signature);
        self::assertEquals($receipt, self::accepted($this->service->reference($this->owner, $hearing, $hash, self::B2)));
        self::assertSame($before, $this->saved());
        self::assertStringNotContainsString('hypotheses', json_encode($this->records(), JSON_THROW_ON_ERROR));
    }

    public function testEquivalentObservationIdsRemainValidOnALaterExplicitSave(): void
    {
        $raw = json_encode(Cases::hearing('Link-State', 3), JSON_THROW_ON_ERROR);
        // Give the sample's numeric Wilderness IDs letters so a case change is observable.
        $lower = str_replace('00000056-0000-4000-8000-', 'abcde056-0000-4000-8000-', $raw);
        $original = json_decode($lower, false, flags: JSON_THROW_ON_ERROR);
        $this->signAccord($original);
        $upper = json_decode(str_replace('abcde056-', 'ABCDE056-', $lower), false, flags: JSON_THROW_ON_ERROR);
        $upper->adventureId = strtoupper($upper->adventureId);
        $remembered = self::accepted($this->service->sign($this->owner, $upper, self::B2));
        $prior = $this->records();
        self::assertSame(200, $this->service->seed($this->owner, $original, 1)['status']);
        self::assertEquals($remembered, self::accepted($this->service->sign($this->owner, $upper, self::B2)));
        self::assertSame($prior, $this->records());
        self::assertSame(2, $this->saved()[0][0]['revision']);
    }
}
