<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\Tests\Support\{WildernessChoices, WildernessHttp as H, WildernessReplays, WildernessVerdictCases as Cases};
use NetworkQuest\{AccountDeletion, DeletionReceipts, RecoveryAccountAccess, Router, SaveValidator, Security,
    WildernessOrigins, WildernessRecords, WildernessReplay};
use NetworkQuest\Routes\{Account, DeletionStatus, Preferences};
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessHttp.php';
require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

/** G6 EW-T221. Local routes, disposable sessions and separate save and decision histories. */
final class WildernessIsolationTest extends TestCase
{
    private const JSON = JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION;
    private const NOTE = 'private notebook marker for isolation';
    private const TABLES = ['saves', 'write_receipts', 'campaign_save_parts', 'city_runs', 'city_observations',
        'city_operations', 'wilderness_segments', 'wilderness_observations', 'wilderness_operations', 'preferences'];
    private H $http;
    private array $google;
    private array $github;

    protected function setUp(): void
    {
        $this->http = new H();
        $this->google = $this->http->owner('981');
        $this->github = $this->http->owner('982', false);
    }

    protected function tearDown(): void
    {
        $this->http->close();
    }

    private static function wire(stdClass $image): string
    {
        return json_encode($image, self::JSON);
    }

    private static function id(int $n): string
    {
        return sprintf('22100000-0000-4000-8000-%012d', $n);
    }

    /** Compare every persisted game column, excluding volatile session and request counters. */
    private function state(?array $actor = null): array
    {
        $state = [];
        foreach (self::TABLES as $table) {
            $query = $this->http->db()->prepare("SELECT * FROM $table".($actor ? ' WHERE account_id=?' : ''));
            $query->execute($actor ? [$actor['id']] : []);
            $rows = $query->fetchAll(PDO::FETCH_ASSOC);
            sort($rows);
            $state[$table] = hash('sha256', serialize($rows));
        }
        return $state;
    }

    private function refused(callable $attempt, int $status, string $code): void
    {
        $before = $this->state();
        $reply = $attempt();
        self::assertSame($before, $this->state());
        self::assertFalse(str_contains($reply['body'], self::NOTE), 'A private note reached a rejection body.');
        $actual = json_decode($reply['body'], flags: JSON_THROW_ON_ERROR)->code ?? null;
        self::assertSame([$status, $code], [$reply['status'], $actual]);
    }

    private function send(array $actor, string $id, string $wire, string $path = '/wilderness/choice'): array
    {
        return $this->http->request('POST', $path, $actor['fields'] + ['Idempotency-Key'=>$id], $wire);
    }

    private static function choice(stdClass $image, string $base, string $action): array
    {
        $id = $image->episodes->spec007->activeRun->activeSegment->choices->$action->operationId;
        $cmd = json_decode(WildernessChoices::referenceCommand($image, $base, $action), flags: JSON_THROW_ON_ERROR);
        $cmd->attachProof = true;
        return [$id, self::wire($cmd)];
    }

    private function journey(): array
    {
        $full = Cases::hearing('DUAL', 4, 'postern');
        $open = Cases::observatory($full);
        $journal = $open->episodes->spec007->activeRun->activeSegment->journal;
        $journal->personalNotes = self::NOTE;
        $journal->assistance[] = (object)['roomId'=>'spec007:W01', 'objectiveId'=>'spec007:O01', 'stage'=>'ttl',
            'level'=>'method', 'attempt'=>1];
        $raw = self::wire($open);
        H::json($this->http->put($this->google, $raw, 0), 201);
        $base = hash('sha256', $raw);
        $accord = Cases::observatory($full, true);
        return [$open, $full, self::choice($accord, $base, WildernessRecords::ACCORD),
            self::choice($full, $base, WildernessRecords::VERDICT)];
    }

    private function stored(string $id): stdClass
    {
        $q = $this->http->db()->prepare('SELECT receipt FROM wilderness_operations WHERE account_id=? AND operation_id=?');
        $q->execute([$this->google['id'], $id]);
        return json_decode($q->fetchColumn(), flags: JSON_THROW_ON_ERROR);
    }

    private function substitute(string $id, stdClass $receipt): void
    {
        $q = $this->http->db()->prepare('UPDATE wilderness_operations SET receipt=? WHERE account_id=? AND operation_id=?');
        $q->execute([self::wire($receipt), $this->google['id'], $id]);
        self::assertSame(1, $q->rowCount());
    }

    public function testCorruptProofFailsClosed(): void
    {
        [, , $accord, $verdict] = $this->journey();
        H::json($this->send($this->google, ...$accord), 200);
        H::json($this->send($this->google, ...$verdict), 200);
        $read = fn () => $this->http->get($this->google, '/wilderness/decisions');
        H::json($read(), 200);
        $original = $this->stored($verdict[0]);
        $corruptions = [
            static fn ($r) => ++$r->station->offset,
            static fn ($r) => array_pop($r->station->evidence),
            static fn ($r) => $r->station->stale->{self::id(99)} = 'retry',
            fn ($r) => $r->station = $this->stored($accord[0])->station,
            static fn ($r) => $r->segmentId = self::id(99),
            static fn ($r) => $r->revision = 2,
            static fn ($r) => $r->station->personalNotes = self::NOTE,
            static fn ($r) => $r->personalNotes = self::NOTE,
        ];
        foreach ($corruptions as $change) {
            $bad = $this->stored($verdict[0]);
            $change($bad);
            $this->substitute($verdict[0], $bad);
            $this->refused($read, 409, 'wilderness-conflict');
            $this->substitute($verdict[0], $original);
        }
        H::json($read(), 200);
    }

    public function testUnexpectedReceiptPropertyCannotEscapeOnAnExactRetry(): void
    {
        [, , $accord] = $this->journey();
        H::json($this->send($this->google, ...$accord), 200);
        foreach (['outer', 'signature'] as $field) {
            $bad = $this->stored($accord[0]);
            $target = $field === 'outer' ? $bad : $bad->signature;
            $target->personalNotes = self::NOTE;
            $this->substitute($accord[0], $bad);
            $this->refused(fn () => $this->send($this->google, ...$accord), 409, 'wilderness-conflict');
            unset($target->personalNotes);
            $this->substitute($accord[0], $bad);
        }
    }

    #[TestWith(['personalNotes', self::NOTE])]
    #[TestWith(['spec007:O01', '22100000-0000-4000-8000-000000000099'])]
    public function testLaterProofCannotConcealCorruptionInAnEarlierAttachment(string $key, string $value): void
    {
        [, , $accord, $verdict] = $this->journey();
        H::json($this->send($this->google, ...$accord), 200);
        H::json($this->send($this->google, ...$verdict), 200);
        $bad = $this->stored($accord[0]);
        $bad->station->proofs->$key = $value;
        $this->substitute($accord[0], $bad);
        $this->refused(fn () => $this->http->get($this->google, '/wilderness/decisions'), 409, 'wilderness-conflict');
    }

    public function testObservationDriftBlocksRestoreAndTheNextDecision(): void
    {
        [, , $accord, $verdict] = $this->journey();
        H::json($this->send($this->google, ...$accord), 200);
        $owner = $this->google['id'];
        $q = $this->http->db()->prepare('SELECT * FROM wilderness_observations WHERE account_id=? AND stale IS NULL LIMIT 1');
        $q->execute([$owner]);
        $row = $q->fetch(PDO::FETCH_ASSOC);
        $q->closeCursor();
        $write = $this->http->db()->prepare('UPDATE wilderness_observations SET digest=?, stale=?
            WHERE account_id=? AND observation_id=?');
        foreach ([[str_repeat('0', 64), null], [$row['digest'], 'retry']] as [$digest, $stale]) {
            $write->execute([$digest, $stale, $owner, $row['observation_id']]);
            self::assertSame(1, $write->rowCount());
            $this->refused(fn () => $this->http->get($this->google, '/wilderness/decisions'), 409, 'wilderness-conflict');
            $this->refused(fn () => $this->send($this->google, ...$verdict), 409, 'wilderness-conflict');
        }
        $write->execute([$row['digest'], null, $owner, $row['observation_id']]);
        H::json($this->send($this->google, ...$verdict), 200);
    }

    private function assertPrivateFieldsAbsent(string $json): void
    {
        foreach ([self::NOTE, 'personalNotes', 'assistance', 'hypotheses', 'notebook', 'discoveryIds',
            'completedQuestIds', 'csrf', 'Cookie', 'accountId', 'sessionId', 'access_token', 'credential', 'email',
            $this->google['id'], explode('=', $this->google['fields']['Cookie'], 2)[1], $this->google['fields']['X-CSRF-Token']] as $index=>$private) {
            self::assertFalse(str_contains($json, $private), 'A private field or value reached the operation record at index '.$index);
        }
    }

    public function testSignedProofIsMinimalOwnerScopedAndSeparateFromImportedHistory(): void
    {
        [$open, $full, $accord, $verdict] = $this->journey();
        $base = $this->state($this->google)['saves'];
        $first = $this->send($this->google, ...$accord);
        $last = $this->send($this->google, ...$verdict);
        $slots = $this->state();
        self::assertSame($base, $slots['saves']);
        $read = $this->http->get($this->google, '/wilderness/decisions');
        $overlay = H::json($read, 200);
        self::assertSame([0, 2], [$overlay->savedEpoch, $overlay->epoch]);
        self::assertSame([$accord[0], $verdict[0]], array_keys((array)$overlay->proofReceipts));
        $this->assertPrivateFieldsAbsent($read['body']);
        $offset = count($open->episodes->spec007->activeRun->activeSegment->journal->evidence);
        foreach ([[$accord, $first], [$verdict, $last]] as $index=>[[$id, $wire], $response]) {
            $public = H::json($response, 200);
            self::assertSame($id, $public->operationId);
            self::assertFalse(property_exists($public, 'station'));
            self::assertEquals($public, $overlay->changes[$index]);
            $stored = $this->stored($id);
            $this->assertPrivateFieldsAbsent(self::wire($stored));
            $patch = $overlay->proofReceipts->$id;
            self::assertEquals($stored->station, $patch);
            $proof = json_decode($wire, flags: JSON_THROW_ON_ERROR)->proof;
            self::assertEquals((object)['offset'=>$offset, 'evidence'=>array_slice($proof->evidence, $offset),
                'stale'=>(object)[], 'proofs'=>$proof->proofs, 'mapRoomIds'=>$proof->mapRoomIds], $patch);
            self::assertSame($response['body'], $this->send($this->google, $id, $wire)['body']);
            $this->refused(fn () => $this->send($this->google, $id, $wire.' '), 409, 'wilderness-conflict');
        }
        self::assertSame(array_column($overlay->proofReceipts->{$verdict[0]}->evidence, 'id'), $overlay->missingObservationIds);
        self::assertEquals($open, H::json($this->http->get($this->google), 200)->snapshot);
        self::assertSame($slots, $this->state());

        // Same adventure, segment, operation ids and signed decisions. A guest import owns no local receipts.
        H::json($this->http->put($this->github, self::wire($full), 0), 201);
        $import = H::json($this->http->get($this->github, '/wilderness/decisions'), 200);
        self::assertSame([2, 2, [], []], [$import->savedEpoch, $import->epoch, $import->changes, $import->missingObservationIds]);
        self::assertFalse(property_exists($import, 'proofReceipts'));
        $this->refused(fn () => $this->send($this->github, ...$accord), 409, 'wilderness-conflict');
        self::assertSame(2, $this->http->db()->query('SELECT count(*) FROM wilderness_operations')->fetchColumn());
        $other = $this->state($this->github);
        H::json($this->http->put($this->google, self::wire($full), 1), 200);
        $before = $this->state();
        self::assertSame($first['body'], $this->send($this->google, ...$accord)['body']);
        self::assertSame($last['body'], $this->send($this->google, ...$verdict)['body']);
        self::assertSame($other, $this->state($this->github));
        self::assertSame($before, $this->state());
    }

    public function testReturnAndReplayAfterBothUnsavedSignaturesKeepTheManualAnchor(): void
    {
        [$open, $image, $accord, $verdict] = $this->journey();
        $base = hash('sha256', self::wire($open));
        H::json($this->send($this->google, ...$accord), 200);
        H::json($this->send($this->google, ...$verdict), 200);
        $expected = [WildernessRecords::ACCORD, WildernessRecords::VERDICT];
        foreach (['return', 'replay'] as $index=>$action) {
            $id = self::id($index + 10);
            $segment = self::id($index + 20);
            $nextRun = $index === 0 ? null : self::id(30);
            $cmd = json_decode(WildernessReplays::command($image, $action, $segment, $nextRun, 1, $base), flags: JSON_THROW_ON_ERROR);
            $cmd->attachProof = true;
            $choice = $index === 0 ? WildernessRecords::VERDICT : WildernessRecords::ACCORD;
            $cmd->proof = json_decode(WildernessChoices::referenceCommand($image, $base, $choice), flags: JSON_THROW_ON_ERROR)->proof;
            $wire = self::wire($cmd);
            $send = fn () => $this->send($this->google, $id, $wire, '/wilderness/replay');
            $reply = $send();
            self::assertSame($action, H::json($reply, 200)->action);
            $expected[] = $action;
            $image = WildernessReplay::apply($image, $action, $id, $segment, $nextRun);
            $before = $this->state();
            self::assertSame($reply['body'], $send()['body']);
            $overlay = H::json($this->http->get($this->google, '/wilderness/decisions'), 200);
            self::assertSame($expected, array_column($overlay->changes, 'action'));
            self::assertSame($segment, $overlay->active->segmentId);
            self::assertSame($image->episodes->spec007->activeRun->runId, $overlay->active->runId);
            self::assertSame(count($expected), count((array)$overlay->proofReceipts));
            $this->assertPrivateFieldsAbsent(self::wire($this->stored($id)));
            self::assertEquals($open, H::json($this->http->get($this->google), 200)->snapshot);
            self::assertSame($before, $this->state());
        }
        $this->refused(fn () => $this->http->put($this->google, self::wire($open), 1), 409, 'wilderness-conflict');
        H::json($this->http->put($this->google, self::wire($image), 1), 200);
        $saved = H::json($this->http->get($this->google, '/wilderness/decisions'), 200);
        self::assertSame([4, 4, []], [$saved->savedEpoch, $saved->epoch, $saved->changes]);
        self::assertFalse(property_exists($saved, 'proofReceipts'));
    }

    private function secondSession(array $owner): array
    {
        $f = $this->http->game->fixture;
        $guest = $f->sessions->bootstrap(null);
        $signed = $f->database->immediate(fn ($db) => $f->sessions->rotateWithin($db, $guest['context'], $owner['id']));
        $fields = $f->fields(['cookie'=>explode(';', $signed['setCookie'])[0], 'csrf'=>$signed['csrfToken']]);
        self::assertNotSame($fields['Cookie'], $owner['fields']['Cookie']);
        return ['id'=>$owner['id'], 'fields'=>$fields, 'context'=>$signed['context']];
    }

    /** Exercise the account routes against exactly the database and ledger used by H. */
    private function account(string $method, string $path, array $fields, string $body = '', int $elapsed = 0): array
    {
        $f = $this->http->game->fixture;
        $security = new Security($f->database, $f->origin, $f->config['rateKey']);
        $access = new RecoveryAccountAccess($f->database, $f->ledger);
        $deletion = new AccountDeletion($f->database, $f->sessions, $security, $access, $f->ledger);
        $router = new Router(preferences:new Preferences($f->database, $f->sessions, $security, $access),
            account:new Account($f->database, $f->sessions, $security, $access, $deletion),
            deletionStatus:new DeletionStatus(new DeletionReceipts($f->ledger, $security, static fn () => time() + $elapsed)));
        $headers = [['Content-Length', (string)strlen($body)]];
        foreach ($fields as $name=>$value) $headers[] = [$name, $value];
        $stream = fopen('php://memory', 'r+');
        try {
            fwrite($stream, $body);
            rewind($stream);
            return $router->dispatch($method, Router::API_BASE.$path, $headers, $stream, '192.0.2.98');
        } finally {
            fclose($stream);
        }
    }

    private function optIn(): void
    {
        $reply = $this->account('PATCH', '/preferences', $this->google['fields'] + ['If-Match'=>'"prefs-1"'],
            '{"autosaveEnabled":true}');
        self::assertTrue(H::json($reply, 200)->values->autosaveEnabled);
    }

    private static function sample(string $name = 'minimum'): string
    {
        return file_get_contents(__DIR__."/../../specs/007-network-endless-wilderness/contracts/examples/campaign-$name.json");
    }

    private static function notes(string $text): string
    {
        $image = json_decode(self::sample(), flags: JSON_THROW_ON_ERROR);
        $image->episodes->spec007->activeRun->activeSegment->journal->personalNotes = $text;
        return self::wire($image);
    }

    public function testGuestAndTwoProviderAccountsKeepSeparateSlotsAndControlReplacement(): void
    {
        $f = $this->http->game->fixture;
        $guest = $f->sessions->bootstrap(null);
        $fields = $f->fields(['cookie'=>explode(';', $guest['setCookie'])[0], 'csrf'=>$guest['csrfToken']]);
        $this->refused(fn () => $this->http->put(['fields'=>$fields], self::sample(), 0), 401, 'unauthorized');
        foreach ([[$this->google, 'google notes'], [$this->github, 'github notes']] as [$actor, $notes]) {
            $raw = self::notes($notes);
            $this->refused(fn () => $this->http->get($actor), 404, 'save-not-found');
            $ack = H::json($this->http->put($actor, $raw, 0, key:self::id(1)), 201);
            self::assertFalse($ack->replayed);
        }
        foreach ([[$this->google, 'google notes'], [$this->github, 'github notes']] as [$actor, $notes]) {
            $fresh = $this->secondSession($actor);
            $read = H::json($this->http->get($fresh), 200);
            self::assertSame(self::notes($notes), self::wire($read->snapshot));
            $this->refused(fn () => $this->http->put($fresh, self::sample('postern'), 1), 409, 'replacement-confirmation-required');
        }
        $survivor = $this->state($this->github);
        $ack = H::json($this->http->put($this->google, self::sample('postern'), 1, replace:true), 200);
        self::assertSame(2, $ack->committedRevision);
        self::assertSame(json_decode(self::sample('postern'))->adventureId, $ack->currentSummary->adventureId);
        self::assertSame($survivor, $this->state($this->github));
        self::assertSame(2, $this->http->db()->query('SELECT count(*) FROM saves')->fetchColumn());
    }

    public function testAutomaticWritesRequireOptInAndARecoverableBoundary(): void
    {
        H::json($this->http->put($this->google, self::sample(), 0), 201);
        $automatic = fn ($raw, $revision) => $this->http->put($this->google, $raw, $revision, 'automatic');
        $this->refused(fn () => $automatic(self::notes('next'), 1), 409, 'autosave-disabled');
        $this->optIn();
        self::assertSame(2, H::json($automatic(self::notes('next'), 1), 200)->committedRevision);
        $this->refused(fn () => $automatic(self::sample('postern'), 2), 409, 'manual-adoption-required');
        foreach (['dead', 'E03', 'in-transition'] as $state) {
            $unsafe = json_decode(self::sample(), flags: JSON_THROW_ON_ERROR);
            $unsafe->episodes->spec007->activeRun->safeState = $state;
            $this->refused(fn () => $automatic(self::wire($unsafe), 2), 422, 'invalid-save');
        }
        self::assertSame(1, $this->http->db()->query('SELECT count(*) FROM saves')->fetchColumn());
        self::assertSame(self::notes('next'), self::wire(H::json($this->http->get($this->google), 200)->snapshot));
    }

    public function testTwoSessionsAtEightAndAnOlderAcknowledgementAfterNine(): void
    {
        $second = $this->secondSession($this->google);
        for ($n = 1; $n <= 8; ++$n) {
            $write = $this->http->put($this->google, self::notes("revision $n"), $n - 1, key:self::id($n));
            self::assertSame($n, H::json($write, $n === 1 ? 201 : 200)->committedRevision);
        }
        foreach ([$this->google, $second] as $device) {
            self::assertSame(8, H::json($this->http->get($device), 200)->summary->revision);
        }
        H::json($this->http->put($this->google, self::notes('winner'), 8), 200);
        $before = $this->state();
        $stale = H::json($this->http->put($second, self::notes('late'), 8), 412, 'save-conflict');
        self::assertSame(9, $stale->currentSummary->revision);
        $retry = H::json($this->http->put($second, self::notes('revision 8'), 7, key:self::id(8)), 200);
        self::assertTrue($retry->replayed);
        self::assertSame([8, 9], [$retry->committedRevision, $retry->currentSummary->revision]);
        $this->refused(fn () => $this->http->put($second, self::notes('revision 8').' ', 7, key:self::id(8)),
            409, 'idempotency-conflict');
        self::assertSame(self::notes('winner'), self::wire(H::json($this->http->get($second), 200)->snapshot));
        self::assertSame($before, $this->state());
    }

    public function testManualUpgradeKeepsEarlierRealmsAndRefusesOldWritersButHonoursAnOldReceipt(): void
    {
        $open = Cases::observatory(Cases::hearing('DUAL', 4, 'postern'));
        $two = self::wire(WildernessOrigins::project($open, 2));
        $three = self::wire($open);
        H::json($this->http->put($this->google, $two, 0, key:self::id(1)), 201);
        $this->optIn();
        $this->refused(fn () => $this->http->put($this->google, $three, 1, 'automatic'), 409, 'manual-adoption-required');
        H::json($this->http->put($this->google, $three, 1), 200);
        $restored = H::json($this->http->get($this->google), 200);
        self::assertSame('spec007:W09', $restored->summary->roomId);
        self::assertSame($two, self::wire(WildernessOrigins::project($restored->snapshot, 2)));
        $before = $this->state();
        foreach ([$two, T053ApiFixture::payload()] as $old) {
            $this->refused(fn () => $this->http->put($this->google, $old, 2, replace:true), 422, 'stored-version-unsupported');
            $this->refused(fn () => $this->http->put($this->google, $old, 2, 'automatic'), 422, 'stored-version-unsupported');
        }
        $retry = H::json($this->http->put($this->google, $two, 0, key:self::id(1)), 200);
        self::assertTrue($retry->replayed);
        self::assertSame([1, 2], [$retry->committedRevision, $retry->currentSummary->revision]);
        self::assertSame($before, $this->state());
    }

    #[TestWith(['replay', true])]
    #[TestWith(['replay', false])]
    #[TestWith(['return', true])]
    #[TestWith(['return', false])]
    public function testUnknownPropertiesOnReplayRecordAndReceiptCannotReachThePlayer(string $action, bool $attached): void
    {
        $full = Cases::hearing('DUAL', 4, 'postern');
        $raw = self::wire($full);
        H::json($this->http->put($this->google, $raw, 0), 201);
        $base = hash('sha256', $raw);
        $next = $action === 'replay' ? self::id(3) : null;
        $cmd = json_decode(WildernessReplays::command($full, $action, self::id(2), $next, 1, $base), flags: JSON_THROW_ON_ERROR);
        $cmd->proof = json_decode(WildernessChoices::referenceCommand($full, $base, WildernessRecords::VERDICT),
            flags: JSON_THROW_ON_ERROR)->proof;
        if ($attached) $cmd->attachProof = true;
        $post = fn () => $this->send($this->google, self::id(1), self::wire($cmd), '/wilderness/replay');
        $get = fn () => $this->http->get($this->google, '/wilderness/decisions');
        H::json($post(), 200);
        H::json($get(), 200);
        $column = $action === 'return' ? 'returned' : 'replay';
        $update = $this->http->db()->prepare("UPDATE wilderness_segments
            SET $column=json_set($column, '$.personalNotes', ?) WHERE account_id=? AND ordinal=2");
        $update->execute([self::NOTE, $this->google['id']]);
        self::assertSame(1, $update->rowCount());
        $this->refused($get, 409, 'wilderness-conflict');
        $this->http->db()->prepare("UPDATE wilderness_segments SET $column=json_remove($column, '$.personalNotes')
            WHERE account_id=? AND ordinal=2")->execute([$this->google['id']]);
        H::json($get(), 200);
        foreach (['outer', 'origin', 'retained'] as $field) {
            $bad = $this->stored(self::id(1));
            $target = $field === 'outer' ? $bad : $bad->$field;
            $target->personalNotes = self::NOTE;
            $this->substitute(self::id(1), $bad);
            $this->refused($post, 409, 'wilderness-conflict');
            $this->refused($get, 409, 'wilderness-conflict');
            unset($target->personalNotes);
            $this->substitute(self::id(1), $bad);
        }
    }

    public function testAuthorisationAndShapeChecksPrecedeAllReceiptLookups(): void
    {
        [$open, , [$id, $wire]] = $this->journey();
        $send = fn ($body) => $this->send($this->google, $id, $body);
        $change = static function (callable $modify) use ($wire): string {
            $cmd = json_decode($wire, flags: JSON_THROW_ON_ERROR);
            $modify($cmd);
            return self::wire($cmd);
        };
        foreach ([
            static fn ($c) => $c->confirmed = false,
            static fn ($c) => $c->attachProof = false,
            static fn ($c) => $c->proof->personalNotes = self::NOTE,
            static fn ($c) => $c->station = (object)[],
        ] as $malformed) {
            $this->refused(fn () => $send($change($malformed)), 400, 'invalid-request');
        }
        foreach ([
            static fn ($c) => $c->base = str_repeat('0', 64),
            static fn ($c) => $c->proof->segmentId = self::id(3),
            static fn ($c) => $c->proof->runId = self::id(4),
        ] as $foreign) {
            $this->refused(fn () => $send($change($foreign)), 409, 'wilderness-conflict');
        }
        H::json($send($wire), 200);
        $this->refused(fn () => $this->send($this->google, $id, $wire, '/wilderness/replay'), 409, 'wilderness-conflict');
        $missing = $this->google;
        unset($missing['fields']['X-CSRF-Token']);
        $this->refused(fn () => $this->send($missing, $id, $wire), 403, 'forbidden');
        $this->refused(fn () => $this->http->put($missing, self::wire($open), 1), 403, 'forbidden');
        foreach (['Origin'=>'https://other.invalid', 'X-CSRF-Token'=>$this->github['fields']['X-CSRF-Token']] as $field=>$value) {
            $other = $this->google;
            $other['fields'][$field] = $value;
            $this->refused(fn () => $this->send($other, $id, $wire), 403, 'forbidden');
            $this->refused(fn () => $this->http->put($other, self::wire($open), 1), 403, 'forbidden');
            $this->refused(fn () => $this->http->get($other, '/wilderness/decisions'), 403, 'forbidden');
            $this->refused(fn () => $this->account('POST', '/logout', $other['fields']), 403, 'forbidden');
        }
        H::json($send($wire), 200);
    }

    public function testForeignSelectorsVersionsSizesAndUnknownFieldsNeverChangeTheOtherAccount(): void
    {
        H::json($this->http->put($this->google, self::notes(self::NOTE), 0), 201);
        H::json($this->http->put($this->github, self::sample(), 0), 201);
        $put = fn ($raw) => $this->http->put($this->github, $raw, 1);
        foreach (['accountId'=>$this->google['id'], 'contentVersion'=>'99.0.0', 'saveSchemaVersion'=>99, 'unexpected'=>true]
            as $field=>$value) {
            $image = json_decode(self::sample(), flags: JSON_THROW_ON_ERROR);
            $image->$field = $value;
            $this->refused(fn () => $put(self::wire($image)), 422, 'invalid-save');
        }
        $this->refused(fn () => $put(str_repeat('x', SaveValidator::MAX_BYTES + 1)), 413, 'body-too-large');
        $this->refused(fn () => $put('{'), 400, 'invalid-json');
    }

    public function testSaveAndSignatureRollbackIfTheirReceiptsCannotCommitThenRetry(): void
    {
        [$open, , $accord] = $this->journey();
        $save = fn () => $this->http->put($this->google, self::wire($open), 1, key:self::id(40));
        $sign = fn () => $this->send($this->google, ...$accord);
        foreach (['write_receipts'=>$save, 'wilderness_operations'=>$sign] as $table=>$attempt) {
            $this->http->db()->exec("CREATE TEMP TRIGGER interrupt AFTER INSERT ON $table
                BEGIN SELECT RAISE(ABORT, 'synthetic interruption'); END");
            try {
                $this->refused($attempt, 503, 'unavailable');
            } finally {
                $this->http->db()->exec('DROP TRIGGER interrupt');
            }
        }
        H::json($save(), 200);
        $this->refused($sign, 412, 'save-revision-changed');
        $cmd = json_decode($accord[1], flags: JSON_THROW_ON_ERROR);
        $cmd->revision = 2;
        H::json($this->send($this->google, $accord[0], self::wire($cmd)), 200);
    }

    public function testExpiredAndLoggedOutSessionsCannotRetryButTheAccountResumesItsOwnSlot(): void
    {
        [$open, , $accord] = $this->journey();
        $other = $this->secondSession($this->google);
        $ack = $this->send($this->google, ...$accord);
        H::json($ack, 200);
        $before = $this->state();
        // Cancel sends no logout. Even with an unsaved local edit the next read is still the original slot.
        $edited = json_decode(self::wire($open), flags: JSON_THROW_ON_ERROR);
        $edited->episodes->spec007->activeRun->activeSegment->journal->personalNotes = 'not written';
        self::assertEquals($open, H::json($this->http->get($this->google), 200)->snapshot);
        $response = $this->account('POST', '/logout', $this->google['fields']);
        self::assertSame(204, $response['status']);
        self::assertStringContainsString('Max-Age=0', $response['headers']['Set-Cookie']);
        H::json($this->http->get($other), 200);
        $expired = time() - 60;
        $this->http->db()->prepare('UPDATE sessions SET created_at=?, last_activity=?, auth_time=?, expires_at=? WHERE id_hash=?')
            ->execute([$expired - 60, $expired - 60, $expired - 60, $expired, $other['context']->idHash]);
        foreach ([$this->google, $other] as $old) {
            $this->refused(fn () => $this->http->get($old), 401, 'unauthorized');
            $this->refused(fn () => $this->http->put($old, self::wire($edited), 1), 401, 'unauthorized');
            $this->refused(fn () => $this->send($old, ...$accord), 401, 'unauthorized');
            $this->refused(fn () => $this->http->get($old, '/wilderness/decisions'), 401, 'unauthorized');
        }
        $fresh = $this->secondSession($this->google);
        self::assertEquals($open, H::json($this->http->get($fresh), 200)->snapshot);
        self::assertSame($ack['body'], $this->send($fresh, ...$accord)['body']);
        self::assertSame($before, $this->state());
    }

    public function testLostDeleteReplyOnlyTheMatchingReceiptCanConfirmRemovalOfProofAndAllSessions(): void
    {
        [, $full, $accord, $verdict] = $this->journey();
        H::json($this->send($this->google, ...$accord), 200);
        H::json($this->send($this->google, ...$verdict), 200);
        H::json($this->http->put($this->github, self::wire($full), 0), 201);
        $second = $this->secondSession($this->google);
        $other = $this->state($this->github);
        $token = Security::token();
        $fields = $this->google['fields'] + ['X-Deletion-Receipt'=>$token];
        $confirm = ['X-Confirm-Account-Deletion'=>'delete-my-account'];
        $delete = fn ($headers) => $this->account('DELETE', '/account', $headers);
        $this->refused(fn () => $delete($fields + $confirm), 403, 'forbidden');
        $now = time();
        $this->http->db()->prepare('INSERT INTO delete_reauth_proofs VALUES(?,?,?,?)')
            ->execute([$this->google['context']->idHash, $this->google['id'], $now, $now + 300]);
        $this->refused(fn () => $delete($fields), 403, 'forbidden');
        $wrongSession = $second['fields'] + ['X-Deletion-Receipt'=>$token] + $confirm;
        $this->refused(fn () => $delete($wrongSession), 403, 'forbidden');
        $delete($fields + $confirm); // Deliberately discard even the status.
        $poll = fn ($receipt, $elapsed = 0) => $this->account('POST', '/account/deletion-status',
            ['Origin'=>$this->github['fields']['Origin'], 'Cookie'=>$this->github['fields']['Cookie'],
                'X-Deletion-Receipt'=>$receipt], elapsed:$elapsed);
        $before = $this->state();
        $this->refused(fn () => $poll(Security::token()), 404, 'deletion-unconfirmed');
        $checked = $poll($token);
        self::assertSame('completed', H::json($checked, 200)->state);
        self::assertArrayNotHasKey('Set-Cookie', $checked['headers']);
        $this->refused(fn () => $poll($token, 86401), 404, 'deletion-unconfirmed');
        $this->refused(fn () => $this->http->get($second), 401, 'unauthorized');
        $this->refused(fn () => $this->send($this->google, ...$accord), 401, 'unauthorized');
        foreach ([...self::TABLES, 'identities', 'sessions', 'delete_reauth_proofs'] as $table) {
            $q = $this->http->db()->prepare("SELECT count(*) FROM $table WHERE account_id=?");
            $q->execute([$this->google['id']]);
            self::assertSame(0, $q->fetchColumn(), $table);
        }
        self::assertSame(1, $this->http->db()->query('SELECT count(*) FROM accounts')->fetchColumn());
        self::assertSame([], $this->http->db()->query('PRAGMA foreign_key_check')->fetchAll());
        self::assertEquals($full, H::json($this->http->get($this->github), 200)->snapshot);
        self::assertSame($before, $this->state());
        self::assertSame($other, $this->state($this->github));
    }
}
