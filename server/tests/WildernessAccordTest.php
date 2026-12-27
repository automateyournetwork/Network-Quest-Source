<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{CampaignChoicePolicy, WildernessImageReader};
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessVerdictCases as Cases};
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessChoices.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

final class WildernessAccordTest extends TestCase
{
    private WildernessChoices $game;
    private array $owner;
    private PDO $db;
    private const POINT = 'spec007:EW-B1';
    private const ALT = '82000000-9900-4000-8000-000000000082';

    protected function setUp(): void
    {
        $this->game = new WildernessChoices();
        $this->owner = $this->game->owner();
        $this->db = $this->game->fixture->database->connection();
    }

    protected function tearDown(): void
    {
        unset($this->db);
        $this->game->close();
    }

    private static function proposal(string $choice = 'DUAL', string $route = 'minimum', bool $signed = true): stdClass
    {
        return Cases::observatory(Cases::hearing($choice, 2, $route), $signed);
    }

    private static function segment(stdClass $image): stdClass
    {
        return $image->episodes->spec007->activeRun->activeSegment;
    }

    private function seed(string $choice = 'DUAL', string $route = 'minimum'): stdClass
    {
        $prior = self::proposal($choice, $route, false);
        self::assertSame(201, $this->game->seed($this->owner, $prior)['status']);
        return self::proposal($choice, $route);
    }

    private function saved(): array
    {
        $state = [];
        foreach (['saves','campaign_save_parts','write_receipts','city_runs','city_operations','city_observations'] as $name) {
            $state[$name] = $this->db->query("SELECT * FROM $name")->fetchAll();
        }
        return $state;
    }

    private function records(): array
    {
        return array_map(fn ($table) => $this->db->query("SELECT * FROM $table")->fetchAll(),
            ['wilderness_segments','wilderness_operations','wilderness_observations']);
    }

    public static function variants(): iterable
    {
        foreach (['minimum','postern','returned','archive','compact'] as $entry) {
            foreach (['Link-State','DUAL'] as $choice) yield "$entry $choice" => [$entry,$choice];
        }
    }

    #[DataProvider('variants')]
    public function testOneSignatureLeavesAllSavedBytesUntouched(string $route, string $choice): void
    {
        $image = $this->seed($choice, $route);
        $claim = self::segment($image)->choices->{self::POINT};
        $saved = $this->saved();
        $reply = $this->game->sign($this->owner, $image);
        self::assertSame(200, $reply['status']);
        $body = json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
        self::assertSame($choice, $body->signature->option);
        self::assertSame($claim->operationId, $body->operationId);
        self::assertSame($image->episodes->spec007->activeRun->runId, $body->runId);
        self::assertSame(self::segment($image)->segmentId, $body->segmentId);
        self::assertSame(self::segment($image)->proofs->{'spec007:O09'}, $body->signature->proofId);
        [$rows, $receipts] = $this->records();
        self::assertCount(1, $rows);
        self::assertCount(1, $receipts);
        self::assertSame($this->owner['accountId'], $rows[0]['account_id']);
        self::assertEquals($claim, json_decode($rows[0]['accord']));
        self::assertNull($rows[0]['verdict']);
        self::assertSame($reply['body'], $receipts[0]['receipt']);
        self::assertStringNotContainsString('journal', $reply['body']);
        self::assertSame($reply['body'], $this->game->sign($this->owner, $image)['body']);
        $claim->option = $choice === 'DUAL' ? 'Link-State' : 'DUAL';
        self::assertSame(409, $this->game->sign($this->owner, $image)['status']);
        $claim->operationId = self::ALT;
        self::assertSame(409, $this->game->sign($this->owner, $image)['status']);
        self::assertSame($saved, $this->saved());
        self::assertSame($rows, $this->records()[0]);
        self::assertSame($receipts, $this->records()[1]);
    }

    public function testRejectsMissingOrWrongScopeAndChapter(): void
    {
        $candidate = $this->seed();
        $prior = [$this->saved(),$this->records()];
        foreach ([
            'missing signature'=>static fn ($s) => $s->choices->{self::POINT} = null,
            'wrong warning'=>static fn ($s) => $s->choices->{self::POINT}->warningVersion = 1.5,
            'wrong compact'=>static fn ($s) => $s->choices->{self::POINT}->option = 'RIP',
            'wrong proof'=>static fn ($s) => $s->choices->{self::POINT}->proofId = $s->proofs->{'spec007:O08'},
            'wrong result'=>static fn ($s, $r) => $r->fields->afterCost = 10,
            'stale'=>static fn ($s, $r) => $r->staleReason = 'retry',
            'wrong scope'=>static fn ($s, $r) => $r->scope = 'station',
            'missing O09'=>static function ($s) { unset($s->proofs->{'spec007:O09'}); },
            'outside W09'=>static function ($s, $r, $run) {
                $run->roomId = 'spec007:W08';
                $run->safePositionId = 'spec007:W08.entry';
                $run->safeState = 'stable-exploration';
            },
        ] as $name => $change) {
            $copy = self::proposal();
            $s = self::segment($copy);
            $change($s, $s->journal->evidence[array_key_last($s->journal->evidence)], $copy->episodes->spec007->activeRun);
            self::assertSame(422, $this->game->sign($this->owner, $copy)['status'], $name);
        }
        self::assertSame(422, $this->game->sign($this->owner, $candidate, key:self::ALT)['status']);
        self::assertSame($prior, [$this->saved(),$this->records()]);
    }

    public function testAdmittedClaimsCannotChangeIdentityHistoryOrObservation(): void
    {
        $this->seed();
        $before = [$this->saved(),$this->records()];
        foreach ([
            static fn ($r) => $r->runId = self::ALT,
            static fn ($r) => $r->activeSegment->segmentId = self::ALT,
            static function ($r) {
                $e = $r->activeSegment->journal->evidence;
                $e[array_key_last($e)]->attempt++;
            },
            static function ($r) {
                $e = $r->activeSegment->journal->evidence;
                $e[array_key_last($e)]->configurationRevision++;
            },
            static function ($r) {
                $s = $r->activeSegment;
                $e = $s->journal->evidence;
                $e[array_key_last($e)]->id = self::ALT;
                $s->proofs->{'spec007:O09'} = self::ALT;
                $s->choices->{self::POINT}->proofId = self::ALT;
            },
        ] as $change) {
            $candidate = self::proposal();
            $change($candidate->episodes->spec007->activeRun);
            self::assertTrue(WildernessImageReader::readNative(json_encode($candidate))->validation->ok);
            self::assertSame(409, $this->game->sign($this->owner, $candidate)['status']);
        }
        self::assertSame($before, [$this->saved(),$this->records()]);
    }

    public function testUuidShapedEarlierNoteStillHasExactCase(): void
    {
        $unsigned = self::proposal('DUAL', 'postern', false);
        $signed = self::proposal('DUAL', 'postern');
        $note = 'ABCDEFAB-0000-4000-8000-FFFFFFFFFFFF';
        $unsigned->episodes->spec002->activeRun->journal->personalNotes = $note;
        self::assertSame(201, $this->game->seed($this->owner, $unsigned)['status']);
        $signed->episodes->spec002->activeRun->journal->personalNotes = strtolower($note);
        self::assertTrue(WildernessImageReader::readNative(json_encode($signed))->validation->ok);
        self::assertSame(409, $this->game->sign($this->owner, $signed)['status']);
        $signed->episodes->spec002->activeRun->journal->personalNotes = $note;
        self::assertSame(200, $this->game->sign($this->owner, $signed)['status']);
    }

    public function testEquivalentJsonNumbersMatchNativeReaderAndTransaction(): void
    {
        $image = $this->seed();
        $key = self::segment($image)->choices->{self::POINT}->operationId;
        foreach (['1.0','1e0'] as $spelling) {
            $encoded = str_replace('"warningVersion":1', '"warningVersion":'.$spelling, json_encode($image));
            $valid = WildernessImageReader::readNative($encoded)->validation->candidate();
            self::assertSame($key, CampaignChoicePolicy::wildernessAccord($valid, $key)->operationId);
        }
        $raw = str_replace('"warningVersion":1', '"warningVersion":1e0', WildernessChoices::command($image));
        self::assertSame(200, $this->game->submit($this->owner, $raw, $key)['status']);
        self::assertSame(200, $this->game->seed($this->owner, $image, 1)['status']);
        self::assertSame(1, $this->saved()['saves'][0]['wilderness_epoch']);
    }

    public function testExactConfirmationAuthenticatedOwnerAndCurrentRightsRequired(): void
    {
        $proposal = $this->seed();
        $other = $this->game->owner('42');
        $key = self::segment($proposal)->choices->{self::POINT}->operationId;
        $raw = WildernessChoices::command($proposal);
        $before = [$this->saved(), $this->records()];
        foreach (['"accountId":"'.$this->owner['accountId'].'",', '"trusted":true,', '"confirmed":false,'] as $prefix) {
            self::assertSame(400, $this->game->submit($this->owner, '{'.$prefix.substr($raw, 1), $key)['status']);
        }
        self::assertSame(400, $this->game->submit($this->owner, str_replace('"confirmed":true','"confirmed":false',$raw), $key)['status']);
        $other['accountId'] = $this->owner['accountId'];
        self::assertSame(412, $this->game->sign($other, $proposal)['status']);
        foreach (['Origin','X-CSRF-Token'] as $field) {
            $auth = $this->owner;
            unset($auth['fields'][$field]);
            self::assertSame(403, $this->game->sign($auth, $proposal)['status']);
        }
        $auth = $this->owner;
        unset($auth['fields']['Cookie']);
        self::assertSame(401, $this->game->sign($auth, $proposal)['status']);
        $result = $this->game->sign($this->owner, $proposal,
            beforeRecheck:fn () => $this->game->grant($this->owner['accountId'], false));
        self::assertSame(403, $result['status']);
        self::assertSame($before, [$this->saved(), $this->records()]);
    }

    public function testSessionRevokedBetweenChecksCannotSign(): void
    {
        $proposal = $this->seed();
        $before = [$this->saved(), $this->records()];
        $result = $this->game->sign($this->owner, $proposal, beforeRecheck: function () {
            $fixture = $this->game->fixture;
            $fixture->database->immediate(fn ($db) => $fixture->sessions->revokeWithin($db, $this->owner['context']));
        });
        self::assertSame(401, $result['status']);
        self::assertSame($before, [$this->saved(), $this->records()]);
    }

    public function testRollbackSubsequentSaveAndLostReply(): void
    {
        $proposal = $this->seed();
        $before = [$this->saved(), $this->records()];
        $interrupted = false;
        $failure = $this->game->sign($this->owner, $proposal, beforeCommit: function (PDO $db) use (&$interrupted) {
            $interrupted = $db->query('SELECT count(*) FROM wilderness_operations')->fetchColumn() === 1
                && $db->query('SELECT count(accord) FROM wilderness_segments')->fetchColumn() === 1;
            throw new RuntimeException('Controlled failure before commit');
        });
        self::assertTrue($interrupted);
        self::assertSame(503, $failure['status']);
        self::assertSame($before, [$this->saved(), $this->records()]);
        $receipt = $this->game->sign($this->owner, $proposal);
        self::assertSame(200, $receipt['status']);
        self::assertSame(409, $this->game->seed($this->owner, self::proposal(signed:false), 1)['status']);
        self::assertSame($before[0], $this->saved());
        self::assertSame(200, $this->game->seed($this->owner, $proposal, 1)['status']);
        $updated = $this->saved();
        self::assertSame(2, $updated['saves'][0]['revision']);
        $this->game->grant($this->owner['accountId'], false);
        self::assertSame($receipt['body'], $this->game->sign($this->owner, $proposal)['body']);
        self::assertSame($updated, $this->saved());
    }

    public function testReceiptRecheckPrecedesProvisionalDenial(): void
    {
        $image = $this->seed();
        $hash = $this->saved()['saves'][0]['payload_hash'];
        $this->game->grant($this->owner['accountId'], false);
        $winner = null;
        $late = $this->game->reference($this->owner, $image, $hash, beforeRecheck:function () use (&$winner, $image, $hash) {
            $this->game->grant($this->owner['accountId'], true);
            $winner = $this->game->reference($this->owner, $image, $hash);
            $this->game->grant($this->owner['accountId'], false);
        });
        self::assertSame(200, $winner['status']);
        self::assertSame(200, $late['status']);
        self::assertSame($winner['body'], $late['body']);
        self::assertCount(1, $this->records()[1]);
    }

    public function testReferenceRechecksSlotAfterValidation(): void
    {
        $image = $this->seed();
        $hash = $this->saved()['saves'][0]['payload_hash'];
        $new = self::proposal(signed:false);
        self::segment($new)->journal->personalNotes = 'Changed by another client.';
        $result = $this->game->reference($this->owner, $image, $hash, beforeRecheck: fn () => $this->game->seed($this->owner, $new, 1));
        self::assertSame(412, $result['status']);
        self::assertCount(0, $this->records()[1]);
        self::assertSame(409, $this->game->reference($this->owner, $image, $hash, revision:2)['status']);
        self::assertSame(2, $this->saved()['saves'][0]['revision']);
    }

    public function testReferenceUsesAllPublishedPartsAndAcceptsOnlyTheCheckedBase(): void
    {
        $prior = self::proposal(signed:false);
        $signed = self::proposal();
        foreach ([$prior, $signed] as $image) {
            $journal = self::segment($image)->journal;
            $journal->personalNotes = str_repeat("🌲",4096);
            for ($i = 0; $i < 128; $i++) {
                $journal->hypotheses[] = (object)['roomId'=>'spec007:W09','attempt'=>2,'configurationRevision'=>3,
                    'assessment'=>null,'text'=>str_repeat("🦅",512),'id'=>sprintf('68000000-0000-4000-8000-%012d',$i)];
            }
        }
        self::assertSame(201, $this->game->seed($this->owner, $prior)['status']);
        $saved = $this->saved();
        $hash = $saved['saves'][0]['payload_hash'];
        self::assertCount(2, $saved['campaign_save_parts']);
        self::assertSame($hash, hash('sha256', implode('', array_column($saved['campaign_save_parts'], 'payload'))));
        self::assertSame(413, $this->game->sign($this->owner, $signed)['status']);
        self::assertLessThan(262144, strlen(WildernessChoices::referenceCommand($signed, $hash)));
        self::assertSame(409, $this->game->reference($this->owner, $signed, str_repeat('0', 64))['status']);
        $alter = function (string $bytes) {
            $this->db->prepare('UPDATE campaign_save_parts SET payload=CAST(? AS BLOB) WHERE part_index=0')->execute([$bytes]);
        };
        $first = $saved['campaign_save_parts'][0]['payload'];
        $refused = $this->game->reference($this->owner, $signed, $hash, beforeRecheck:fn () => $alter('!'.substr($first, 1)));
        self::assertSame(400, $refused['status']);
        self::assertCount(0, $this->records()[1]);
        $alter($first);
        $receipt = $this->game->reference($this->owner, $signed, $hash);
        self::assertSame(200, $receipt['status']);
        self::assertSame($saved, $this->saved());
        self::assertSame($receipt['body'], $this->game->reference($this->owner, $signed, $hash)['body']);
    }

    public function testTwoMiBHistorySupportsBothSignaturesWithoutAnInterveningSave(): void
    {
        $prior = self::proposal(signed:false);
        $journal = self::segment($prior)->journal;
        for ($i = 0; $i < 950; $i++) {
            $journal->hypotheses[] = (object)['roomId'=>'spec007:W09','attempt'=>2,'configurationRevision'=>3,
                'assessment'=>null,'text'=>str_repeat("🦅",512),'id'=>sprintf('68000000-0000-4000-8000-%012d',$i)];
        }
        $bytes = 2097152;
        $left = $bytes - strlen(json_encode($prior, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        $journal->personalNotes = str_repeat("🌲", intdiv($left, 4)).str_repeat('a', $left % 4);
        self::assertSame(201, $this->game->seed($this->owner, $prior)['status']);
        $saved = $this->saved();
        $hash = $saved['saves'][0]['payload_hash'];
        self::assertCount(11, $saved['campaign_save_parts']);
        self::assertSame($bytes, $saved['saves'][0]['part_bytes']);
        self::assertSame($hash, hash('sha256', implode('', array_column($saved['campaign_save_parts'], 'payload'))));
        $signed = self::proposal();
        self::segment($signed)->journal = $journal;
        self::assertSame(18855, strlen(WildernessChoices::referenceCommand($signed, $hash)));
        self::assertSame(200, $this->game->reference($this->owner, $signed, $hash)['status']);
        $hearing = Cases::hearing('DUAL', 2);
        self::assertSame(200, $this->game->reference($this->owner, $hearing, $hash, 'spec007:EW-B2')['status']);
        self::assertCount(2, $this->records()[1]);
        self::assertSame($saved, $this->saved());
    }
}
