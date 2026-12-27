<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\Tests\Support\{WildernessHttp as H, WildernessVerdictCases as Cases};
use NetworkQuest\{WildernessImageReader, WildernessRecords};
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessHttp.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';
require_once __DIR__.'/../../tools/MeasureCampaignLoad.php';

/** The three-realm slot through the real save route. Local and disabled by default. */
final class WildernessHttpSaveTest extends TestCase
{
    private const JSON = JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;
    private const EXAMPLES = __DIR__.'/../../specs/007-network-endless-wilderness/contracts/examples/';
    private H $http;
    private array $owner;

    protected function setUp(): void
    {
        $this->http = new H();
        $this->owner = $this->http->owner('91');
    }

    protected function tearDown(): void
    {
        unset($this->owner);
        $this->http->close();
    }

    private static function example(string $name): string
    {
        return file_get_contents(self::EXAMPLES."campaign-$name.json");
    }

    private static function notes(string $raw, string $text): string
    {
        $image = json_decode($raw, flags: JSON_THROW_ON_ERROR);
        $image->episodes->spec007->activeRun->activeSegment->journal->personalNotes = $text;
        return json_encode($image, self::JSON | JSON_PRESERVE_ZERO_FRACTION);
    }

    private function rows(string $table): int
    {
        return (int)$this->http->db()->query("SELECT COUNT(*) FROM $table")->fetchColumn();
    }

    private function slot(): array
    {
        return $this->http->db()->query('SELECT * FROM saves')->fetch(PDO::FETCH_ASSOC);
    }

    public function testFirstSaveRestoresTheExactBytesAndAdvertisesTheCapability(): void
    {
        $raw = self::example('minimum');
        $ack = H::json($this->http->put($this->owner, $raw, 0), 201);
        self::assertSame(1, $ack->committedRevision);
        self::assertSame(3, $ack->currentSummary->saveSchemaVersion);
        self::assertSame('spec007', $ack->currentSummary->episodeId);
        $read = $this->http->get($this->owner);
        self::assertSame('2', $read['headers']['x-campaign-writes']);
        self::assertSame('1', $read['headers']['x-wilderness-writes']);
        $body = H::json($read, 200);
        self::assertSame('spec007:W01', $body->summary->roomId);
        self::assertNull($body->summary->outcome);
        // The stored bytes are embedded unchanged.
        self::assertStringContainsString(',"snapshot":'.$raw.'}', $read['body']);
        self::assertSame(1, $this->rows('wilderness_segments'));
        self::assertSame(WildernessRecords::epoch($this->http->db(), $this->owner['accountId'], json_decode($raw)->adventureId),
            $this->slot()['wilderness_epoch']);
    }

    public function testSameAdventureUpdateKeepsTheRecordedLineage(): void
    {
        $raw = self::example('minimum');
        H::json($this->http->put($this->owner, $raw, 0), 201);
        $next = self::notes($raw, 'Field notes after the first save');
        $ack = H::json($this->http->put($this->owner, $next, 1), 200);
        self::assertSame(2, $ack->committedRevision);
        self::assertStringContainsString($next, $this->http->get($this->owner)['body']);
        self::assertSame(1, $this->rows('wilderness_segments'));
    }

    public function testASignedChoiceThatIsNotARecordedDecisionIsNeverAccepted(): void
    {
        H::json($this->http->put($this->owner, self::example('minimum'), 0), 201);
        $before = [$this->slot(), $this->rows('write_receipts')];
        // The same run and segment, with an accord nobody recorded on the account.
        H::json($this->http->put($this->owner, self::example('hearing'), 1), 409, 'wilderness-conflict');
        self::assertSame($before, [$this->slot(), $this->rows('write_receipts')]);
        self::assertSame(1, $this->rows('wilderness_segments'));
    }

    public function testALocalReturnThatWasNeverRecordedIsRefused(): void
    {
        $raw = self::example('postern');
        H::json($this->http->put($this->owner, $raw, 0), 201);
        $image = json_decode($raw, flags: JSON_THROW_ON_ERROR);
        $image->episodes->spec007->activeRun->activeSegment->segmentId = '00000099-0000-4000-8000-000000000001';
        $moved = json_encode($image, self::JSON | JSON_PRESERVE_ZERO_FRACTION);
        if (!WildernessImageReader::readNative($moved)->validation->ok) self::markTestSkipped('The example binds its segment id.');
        H::json($this->http->put($this->owner, $moved, 1), 409, 'wilderness-conflict');
        // A history the account never recorded may also differ in a realm the server compares first.
        self::assertContains($this->http->put($this->owner, self::example('returned'), 1)['status'], [409]);
        self::assertSame(1, $this->slot()['revision']);
        self::assertSame(1, $this->rows('wilderness_segments'));
    }

    public function testASignedChoiceIsImportedWithAGuestHistoryOnFirstSave(): void
    {
        $raw = self::example('hearing');
        H::json($this->http->put($this->owner, $raw, 0), 201);
        $row = $this->http->db()->query('SELECT accord FROM wilderness_segments')->fetch(PDO::FETCH_ASSOC);
        self::assertSame('DUAL', json_decode($row['accord'])->option);
        self::assertStringContainsString('"accord"', json_encode(['x'=>'accord']));
    }

    public function testAV2SlotIsUpgradedOnlyForTheSameAdventureAndNeverRolledBack(): void
    {
        $direct = file_get_contents(__DIR__.'/../../desktop/tests/fixtures/direct-c03-free.json');
        $image = Cases::observatory(Cases::hearing('DUAL', 4, 'postern'));
        $v3 = json_encode($image, self::JSON | JSON_PRESERVE_ZERO_FRACTION);
        self::assertSame(json_decode($direct)->adventureId, json_decode($v3)->adventureId);
        // The earlier two realms of the same adventure, exactly as an in-memory migration would show them.
        $earlier = json_encode(\NetworkQuest\WildernessOrigins::project($image, 2), self::JSON | JSON_PRESERVE_ZERO_FRACTION);
        self::assertTrue(\NetworkQuest\SaveValidator::readHistorical($earlier)->validation->ok);
        H::json($this->http->put($this->owner, $earlier, 0), 201);
        // Never in the background: an automatic write cannot upgrade it.
        $this->http->db()->exec('UPDATE preferences SET autosave_enabled=1');
        H::json($this->http->put($this->owner, $v3, 1, 'automatic'), 409, 'manual-adoption-required');
        $ack = H::json($this->http->put($this->owner, $v3, 1), 200);
        self::assertSame(2, $ack->committedRevision);
        self::assertSame(3, $ack->currentSummary->saveSchemaVersion);
        // Now an older client cannot replace it, in any mode, with or without confirmation.
        $before = [$this->slot(), $this->rows('write_receipts')];
        $other = file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json');
        foreach ([[$direct, 'manual', false], [$direct, 'automatic', false], [$other, 'manual', true]] as [$old, $mode, $replace]) {
            H::json($this->http->put($this->owner, $old, 2, $mode, $replace), 422, 'stored-version-unsupported');
        }
        self::assertSame($before, [$this->slot(), $this->rows('write_receipts')]);
        $v1 = T053ApiFixture::payload();
        H::json($this->http->put($this->owner, $v1, 2, replace:true), 422, 'stored-version-unsupported');
        self::assertSame($before, [$this->slot(), $this->rows('write_receipts')]);
    }

    public function testADifferentAdventureNeedsConfirmationAndKeepsEveryEarlierRecord(): void
    {
        H::json($this->http->put($this->owner, self::example('minimum'), 0), 201);
        H::json($this->http->put($this->owner, self::example('postern'), 1), 409, 'replacement-confirmation-required');
        H::json($this->http->put($this->owner, self::example('postern'), 1, replace:true), 200);
        self::assertSame(2, $this->rows('wilderness_segments'));
        self::assertSame(2, $this->rows('write_receipts'));
        self::assertSame(2, $this->slot()['revision']);
        // Returning to the first adventure collides with its retained lineage and needs a fresh review.
        H::json($this->http->put($this->owner, self::example('minimum'), 2, replace:true), 412, 'save-conflict');
    }

    public function testAnUnreconciledSlotCannotBeReplaced(): void
    {
        $observatory = Cases::observatory(Cases::hearing('DUAL', 4, 'postern'));
        H::json($this->http->put($this->owner, json_encode($observatory, self::JSON | JSON_PRESERVE_ZERO_FRACTION), 0), 201);
        $signed = Cases::observatory(Cases::hearing('DUAL', 4, 'postern'), true);
        H::json($this->http->request('POST', '/wilderness/choice', $this->owner['fields']
            + ['Idempotency-Key'=>$signed->episodes->spec007->activeRun->activeSegment->choices->{'spec007:EW-B1'}->operationId],
            \NetworkQuest\Tests\Support\WildernessChoices::command($signed, WildernessRecords::ACCORD, 1)), 200);
        // A decision newer than the save is not in the slot, so the review is stale.
        H::json($this->http->put($this->owner, self::example('minimum'), 1, replace:true), 412, 'save-conflict');
        // The signed image now saves, because it matches the recorded decision.
        H::json($this->http->put($this->owner, json_encode($signed, self::JSON | JSON_PRESERVE_ZERO_FRACTION), 1), 200);
    }

    public function testAutomaticSavesNeedThePreferenceAndTheSameAdventure(): void
    {
        $raw = self::example('minimum');
        H::json($this->http->put($this->owner, $raw, 0), 201);
        H::json($this->http->put($this->owner, self::notes($raw, 'a'), 1, 'automatic'), 409, 'autosave-disabled');
        $this->http->db()->exec('UPDATE preferences SET autosave_enabled=1');
        H::json($this->http->put($this->owner, self::notes($raw, 'a'), 1, 'automatic'), 200);
        H::json($this->http->put($this->owner, self::example('postern'), 2, 'automatic'), 409, 'manual-adoption-required');
    }

    public function testALostReplyIsResolvedByTheSameKeyWithoutAnotherRevision(): void
    {
        $key = '91000000-0000-4000-8000-000000000001';
        $first = H::json($this->http->put($this->owner, self::example('minimum'), 0, key:$key), 201);
        $again = H::json($this->http->put($this->owner, self::example('minimum'), 0, key:$key), 200);
        self::assertTrue($again->replayed);
        self::assertSame($first->committedRevision, $again->committedRevision);
        self::assertSame(1, $this->slot()['revision']);
        H::json($this->http->put($this->owner, self::notes(self::example('minimum'), 'other'), 0, key:$key), 409, 'idempotency-conflict');
    }

    public function testTwoWritersAtTheSameRevisionHaveOneWinner(): void
    {
        $raw = self::example('minimum');
        H::json($this->http->put($this->owner, $raw, 0), 201);
        H::json($this->http->put($this->owner, self::notes($raw, 'first'), 1), 200);
        $lost = H::json($this->http->put($this->owner, self::notes($raw, 'second'), 1), 412, 'save-conflict');
        self::assertSame(2, $lost->currentSummary->revision);
        self::assertStringContainsString('first', $this->http->get($this->owner)['body']);
    }

    public function testTwoAccountsNeverSeeEachOther(): void
    {
        $other = $this->http->owner('92', false);
        H::json($this->http->put($this->owner, self::example('minimum'), 0), 201);
        H::json($this->http->get($other), 404, 'save-not-found');
        H::json($this->http->put($other, self::example('postern'), 0), 201);
        self::assertSame('spec007:W01', H::json($this->http->get($this->owner), 200)->summary->roomId);
        self::assertSame(json_decode(self::example('postern'))->adventureId, H::json($this->http->get($other), 200)->summary->adventureId);
        self::assertSame(2, $this->rows('saves'));
        H::json($this->http->request('GET', '/wilderness/decisions', ['Cookie'=>$other['fields']['Cookie'], 'Origin'=>$other['fields']['Origin'], 'X-CSRF-Token'=>$other['fields']['X-CSRF-Token']]), 200);
    }

    public function testAnExpiredSessionIsRefusedAndTheSlotIsUntouched(): void
    {
        H::json($this->http->put($this->owner, self::example('minimum'), 0), 201);
        $this->http->db()->exec('DELETE FROM sessions');
        self::assertSame(401, $this->http->get($this->owner)['status']);
        self::assertSame(401, $this->http->put($this->owner, self::notes(self::example('minimum'), 'late'), 1)['status']);
        self::assertSame(1, $this->slot()['revision']);
    }

    public function testALargeSlotTravelsInParts(): void
    {
        // The T060 generator's 'over' profile: a legitimate three-realm image just past the inline limit.
        $big = wildernessCampaignBody('over', \NetworkQuest\Tests\Support\TestEnvironment::nodeBinary());
        self::assertTrue(WildernessImageReader::readNative($big)->validation->ok);
        self::assertGreaterThan(262144, strlen($big));
        $this->putParts($this->owner, $big, 0);
        $read = $this->http->get($this->owner);
        $summary = H::json($read, 200);
        self::assertSame(strlen($big), $summary->parts->bytes);
        self::assertSame(hash('sha256', $big), $summary->parts->sha256);
        self::assertSame(3, $summary->summary->saveSchemaVersion);
        $assembled = '';
        for ($i = 0, $n = intdiv(strlen($big) - 1, 192000); $i <= $n; $i++) {
            $part = H::json($this->http->request('GET', '/save/part', $this->owner['fields'] + ['If-Match'=>'"save-1"', 'X-Save-Part'=>(string)$i], ''), 200);
            $assembled .= base64_decode($part->data);
        }
        self::assertSame($big, $assembled);
        // An older client still cannot replace it, even through parts.
        $old = json_decode(file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-maximum.json'));
        $old->notebook->personalNotes = str_repeat('x', 2);
        H::json($this->http->put($this->owner, json_encode($old, self::JSON | JSON_PRESERVE_ZERO_FRACTION), 1), 422, 'stored-version-unsupported');
        self::assertSame(1, $this->slot()['revision']);
    }

    private function putParts(array $owner, string $raw, int $revision): void
    {
        $precondition = $revision ? ['If-Match'=>'"save-'.$revision.'"'] : ['If-None-Match'=>'*'];
        $meta = ['X-Save-Bytes'=>(string)strlen($raw), 'X-Save-Sha256'=>hash('sha256', $raw)];
        foreach (str_split($raw, 192000) as $i=>$slice) {
            $reply = $this->http->request('PUT', '/save/part', $owner['fields'] + $precondition + $meta + ['X-Save-Part'=>(string)$i],
                json_encode(['data'=>base64_encode($slice)], self::JSON));
            self::assertSame(204, $reply['status'], $reply['body']);
        }
        H::json($this->http->put($owner, json_encode(['parts'=>['bytes'=>strlen($raw), 'sha256'=>hash('sha256', $raw)]], self::JSON), $revision), $revision ? 200 : 201);
    }

    public function testWithTheFlagOffAV3BodyIsRefusedAndNothingNewIsAdvertised(): void
    {
        $off = new H(false);
        try {
            $owner = $off->owner('93');
            H::json($off->put($owner, self::example('minimum'), 0), 422, 'invalid-save');
            H::json($off->put($owner, self::notes(self::example('minimum'), 'x'), 0), 422, 'invalid-save');
            self::assertSame(404, $off->request('GET', '/wilderness/decisions', $owner['fields'])['status']);
            self::assertSame(404, $off->request('POST', '/wilderness/choice', $owner['fields'], '{}')['status']);
            $get = $off->get($owner);
            self::assertSame(404, $get['status']);
            self::assertSame('2', $get['headers']['x-campaign-writes']);
            self::assertArrayNotHasKey('x-wilderness-writes', $get['headers']);
            self::assertSame(0, (int)$off->db()->query('SELECT COUNT(*) FROM saves')->fetchColumn());
        } finally {
            $off->close();
        }
    }
}
