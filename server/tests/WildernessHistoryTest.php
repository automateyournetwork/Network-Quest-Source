<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{WildernessHistoryUnavailable, WildernessRecords, WildernessReference};
use NetworkQuest\Tests\Support\{WildernessChoices, WildernessHistory, WildernessVerdictCases as Cases};
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessHistory.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

final class WildernessHistoryTest extends TestCase
{
    private WildernessChoices $game;
    private array $auth;
    private PDO $db;
    private stdClass $hearing;
    private stdClass $accord;

    protected function setUp(): void
    {
        $this->game = new WildernessChoices();
        $this->auth = $this->game->owner();
        $this->db = $this->game->fixture->database->connection();
        $this->hearing = Cases::hearing('DUAL', 2);
        $this->accord = Cases::observatory($this->hearing, true);
    }

    protected function tearDown(): void
    {
        unset($this->db);
        $this->game->close();
    }

    private function history(): stdClass
    {
        $prior = Cases::observatory($this->hearing);
        $journal = $prior->episodes->spec007->activeRun->activeSegment->journal;
        $text = str_repeat("\x1f", 512);
        for ($i = 0; $i < 700; $i++) {
            $journal->hypotheses[] = (object)['roomId'=>'spec007:W09','attempt'=>2,'configurationRevision'=>3,
                'assessment'=>null,'text'=>$text,'id'=>sprintf('85000000-0000-4000-8000-%012d',$i)];
        }
        return $prior;
    }

    private function seed(stdClass $image, ?array $auth = null): array
    {
        $file = tmpfile();
        try {
            $raw = json_encode($image, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            self::assertGreaterThan(WildernessReference::NATIVE_BYTES, strlen($raw));
            self::assertSame(strlen($raw), fwrite($file, $raw));
            self::assertTrue(fflush($file));
            $meta = WildernessHistory::seed($this->game, $auth ?? $this->auth, stream_get_meta_data($file)['uri']);
            self::assertSame(hash('sha256', $raw), $meta['sha256']);
            return $meta;
        } finally {
            fclose($file);
        }
    }

    private function prior(): array
    {
        $state = [];
        foreach (['saves','write_receipts','city_runs','city_observations','wilderness_segments',
            'wilderness_observations','wilderness_operations'] as $table) {
            $state[$table] = $this->db->query("SELECT * FROM $table")->fetchAll(PDO::FETCH_ASSOC);
        }
        return $state;
    }

    public function testSeedRequiresTextBoundsAndSemanticAdmissionBeforeInstallation(): void
    {
        $image = $this->history();
        $rows = $image->episodes->spec007->activeRun->activeSegment->journal->hypotheses;
        $rows[605]->text .= '!';
        try {
            $this->seed($image);
            self::fail('Accepted an oversized note.');
        } catch (UnexpectedValueException $e) {
            self::assertStringContainsString('schema bounds', $e->getMessage());
        }
        $rows[605]->text = $rows[0]->text;
        $rows[605]->id = $rows[0]->id;
        try {
            $this->seed($image);
            self::fail('Accepted duplicate hypothesis identity.');
        } catch (LogicException $e) {
            self::assertStringContainsString('Unverified synthetic history', $e->getMessage());
        }
        foreach ($this->prior() as $table=>$records) self::assertSame([], $records, $table);
        self::assertSame(0, $this->db->query('SELECT count(*) FROM campaign_save_parts')->fetchColumn());
    }

    public function testDamageToHiddenTextBeforeFinalLockFailsEvenWhenProjectionWouldMatch(): void
    {
        $meta = $this->seed($this->history());
        $before = $this->prior();
        $middle = intdiv($meta['parts'], 2);
        $old = $this->db->query("SELECT payload FROM campaign_save_parts WHERE part_index=$middle")->fetchColumn();
        $changed = substr_replace($old, '\u001e', strpos($old, '\u001f'), 6);
        self::assertNotSame($old, $changed);
        self::assertSame(strlen($old), strlen($changed));
        $replace = fn (string $payload) => $this->db->prepare('UPDATE campaign_save_parts SET payload=CAST(? AS BLOB)
            WHERE part_index=?')->execute([$payload, $middle]);
        $attempt = fn (?callable $hook = null) => $this->game->reference($this->auth, $this->accord,
            $meta['sha256'], beforeRecheck:$hook)['status'];
        self::assertSame(400, $attempt(fn () => $replace($changed)));
        self::assertSame(400, $attempt());
        $replace(substr($old, 0, -1));
        self::assertSame(400, $attempt());
        $replace($old);
        $this->db->exec("UPDATE campaign_save_parts SET part_index=999 WHERE part_index=$middle");
        self::assertSame(400, $attempt());
        $this->db->exec("UPDATE campaign_save_parts SET part_index=$middle WHERE part_index=999");
        $this->db->exec('INSERT INTO campaign_save_parts SELECT account_id, revision, 999, sha256, payload
            FROM campaign_save_parts WHERE part_index=0');
        self::assertSame(400, $attempt());
        $this->db->exec('DELETE FROM campaign_save_parts WHERE part_index=999');
        self::assertSame($before, $this->prior());
        self::assertSame(200, $attempt());
    }

    public function testUntrustedSubstitutionsFailedCommitsAndWrongOwnersDoNotSign(): void
    {
        $meta = $this->seed($this->history());
        $hash = $meta['sha256'];
        $before = $this->prior();
        self::assertSame(409, $this->game->sign($this->auth, $this->accord)['status']);
        self::assertSame(412, $this->game->reference($this->auth, $this->accord, $hash, revision:2)['status']);
        self::assertSame(409, $this->game->reference($this->auth, $this->hearing, $hash, WildernessRecords::VERDICT)['status']);
        $wire = WildernessChoices::referenceCommand($this->accord, $hash);
        $command = json_decode($wire);
        $key = $command->proof->choices->{WildernessRecords::ACCORD}->operationId;
        $command->proof->journal = (object)['personalNotes'=>'replaced'];
        self::assertSame(400, $this->game->submit($this->auth, json_encode($command), $key)['status']);
        self::assertSame(413, $this->game->submit($this->auth, str_pad($wire, 262145), $key)['status']);
        $interrupted = false;
        $failure = $this->game->submit($this->auth, $wire, $key, beforeCommit:function (PDO $db) use (&$interrupted) {
            $interrupted = $db->query('SELECT count(*) FROM wilderness_operations')->fetchColumn() === 1
                && $db->query('SELECT count(accord) FROM wilderness_segments')->fetchColumn() === 1;
            throw new RuntimeException('Interrupted signing.');
        });
        self::assertTrue($interrupted);
        self::assertSame(503, $failure['status']);
        self::assertSame($before, $this->prior());
        $other = $this->game->owner('42');
        $changed = $this->history();
        $changed->episodes->spec007->activeRun->activeSegment->journal->hypotheses[100]->text = 'different';
        $different = $this->seed($changed, $other);
        self::assertNotSame($hash, $different['sha256']);
        self::assertSame(409, $this->game->submit($other, $wire, $key)['status']);
        $signed = $this->game->submit($this->auth, $wire, $key);
        self::assertSame(200, $signed['status']);
        self::assertSame(409, $this->game->submit($other, $wire, $key)['status']);
        self::assertSame(200, $this->game->reference($other, $this->accord, $different['sha256'])['status']);
        self::assertSame(2, $this->db->query('SELECT count(*) FROM wilderness_operations')->fetchColumn());
        self::assertSame(200, $this->game->reference($this->auth, $this->hearing, $hash, WildernessRecords::VERDICT)['status']);
        self::assertSame($signed['body'], $this->game->submit($this->auth, $wire, $key)['body']);
        self::assertSame(1, $this->db->query('SELECT count(verdict) FROM wilderness_segments')->fetchColumn());
    }

    public function testRawReadNeverReturnsAWorkingView(): void
    {
        $meta = $this->seed($this->history());
        $this->expectException(WildernessHistoryUnavailable::class);
        $this->game->fixture->database->immediate(fn (PDO $db) =>
            WildernessReference::read($db, $this->auth['accountId'], 1, $meta['sha256']));
    }
}
