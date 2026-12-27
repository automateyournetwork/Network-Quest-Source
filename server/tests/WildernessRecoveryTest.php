<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{Database, RecoveryAccountAccess, RequestRejected, Security, Sessions,
    WildernessConflict, WildernessRecords, WildernessReplayService};
use NetworkQuest\Operations\{Jobs, Snapshot, WildernessRecovery};
use NetworkQuest\Tests\Support\{WildernessRecoveryFixture, WildernessReplays, WildernessVerdictCases as Cases};
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessRecoveryFixture.php';
require_once __DIR__.'/Support/WildernessReplays.php';
require_once __DIR__.'/Support/WildernessVerdictCases.php';

final class WildernessRecoveryTest extends TestCase
{
    private WildernessRecoveryFixture $fixture;
    private PDO $db;
    private const TABLES = ['identities','preferences','saves','write_receipts','campaign_save_parts','city_runs',
        'city_observations','city_operations','wilderness_segments','wilderness_observations','wilderness_operations'];

    protected function setUp(): void
    {
        $this->fixture = new WildernessRecoveryFixture();
        $this->db = $this->fixture->game->fixture->database->connection();
    }

    protected function tearDown(): void
    {
        unset($this->db);
        $this->fixture->close();
    }

    private static function rows(PDO $db, string $owner): array
    {
        $all = [];
        foreach (self::TABLES as $name) {
            $query = $db->prepare("SELECT * FROM $name WHERE account_id=? ORDER BY 1,2,3");
            $query->execute([$owner]);
            $all[$name] = $query->fetchAll();
        }
        return $all;
    }

    private static function success(array $reply): stdClass
    {
        self::assertSame(200, $reply['status'], $reply['body']);
        return json_decode($reply['body'], flags: JSON_THROW_ON_ERROR);
    }

    /** Use a single adventure and overlapping IDs for different owners. */
    private function seed(string $suffix, bool $multipart = false, string $accord = 'DUAL'): array
    {
        $game = $this->fixture->game;
        $auth = $game->owner($suffix);
        $hearing = Cases::hearing($accord, $accord === 'DUAL' ? 2 : 4, 'archive');
        $image = Cases::observatory($hearing);
        $journal = $image->episodes->spec007->activeRun->activeSegment->journal;
        $journal->personalNotes = 'Synthetic notebook '.$suffix;
        if ($multipart) {
            for ($i = 0; $i < 100; $i++) {
                $journal->hypotheses[] = (object)['roomId'=>'spec007:W09','attempt'=>2,'configurationRevision'=>3,
                    'assessment'=>null,'text'=>str_repeat("\x1f",512),'id'=>sprintf('90000000-0000-4000-8000-%012d',$i)];
            }
        }
        self::assertSame(201, $game->seed($auth, $image)['status']);
        $saved = self::rows($this->db, $auth['id']);
        self::assertSame($multipart, count($saved['campaign_save_parts']) > 1);
        $digest = $saved['saves'][0]['payload_hash'];
        self::success($game->reference($auth, Cases::observatory($hearing,true), $digest));
        self::success($game->reference($auth, $hearing, $digest, WildernessRecords::VERDICT));
        return [$auth, $hearing];
    }

    /** Sign in to the recovered DB with a fresh session and the real deletion barrier.
     * No restored session or persistent test grant can authorize this read. */
    private function read(Database $db, string $owner): stdClass
    {
        $f = $this->fixture->game->fixture;
        $access = new RecoveryAccountAccess($db, $f->ledger);
        $sessions = new Sessions($db);
        $headers = $access->run(function () use ($db, $sessions, $owner) {
            $guest = $sessions->bootstrap(null)['context'];
            $fresh = $db->immediate(fn ($tx) => $sessions->rotateWithin($tx, $guest, $owner));
            return [['Cookie',explode(';', $fresh['setCookie'])[0]]];
        });
        $service = new WildernessReplayService($db, $sessions, new Security($db,$f->origin,$f->config['rateKey']),
            $access, static fn (PDO $tx, string $id) => $owner === $id);
        return self::success($service->restore($headers));
    }

    private function refused(callable $operation): void
    {
        try {
            $operation();
        } catch (RuntimeException $e) {
            self::assertContains($e::class, [RuntimeException::class, WildernessConflict::class, RequestRejected::class]);
            if ($e::class === RuntimeException::class) self::assertSame('Operational verification failed.', $e->getMessage());
            return;
        }
        self::fail('An unreconciled candidate was accepted.');
    }

    public function testTwoOwnersWithDifferentDecisionsSurviveCaptureWithoutAnImplicitSave(): void
    {
        [$a, $source] = $this->seed('91', true);
        [$b] = $this->seed('92', false, 'Link-State');
        $replays = new WildernessReplays($this->fixture->game);
        $id = '90000000-0000-4000-8000-000000001003';
        self::success($replays->submit($a, $source, 'return', '90000000-0000-4000-8000-000000001002', $id));
        $one = self::rows($this->db, $a['id']);
        $two = self::rows($this->db, $b['id']);
        self::assertSame($one['saves'][0]['adventure_id'], $two['saves'][0]['adventure_id']);
        self::assertCount(3, $one['wilderness_operations']);
        self::assertCount(2, $two['wilderness_operations']);
        self::assertSame(1, $one['saves'][0]['revision']);
        self::assertSame(0, $one['saves'][0]['wilderness_epoch']);
        // This is a draft for an uncommitted revision. It must not become a second slot.
        $this->db->prepare('INSERT INTO campaign_save_parts SELECT account_id,2,part_index,sha256,payload
            FROM campaign_save_parts WHERE account_id=? AND revision=1 AND part_index=0')->execute([$a['id']]);
        $archive = $this->fixture->backup();
        $copy = $this->fixture->restore($archive);
        $restored = $copy->connection();
        self::assertSame(0, $restored->query('SELECT count(*) FROM sessions')->fetchColumn());
        self::assertSame($one, self::rows($restored, $a['id']));
        self::assertSame($two, self::rows($restored, $b['id']));
        $view = $this->read($copy, $a['id']);
        self::assertSame(3, $view->epoch);
        self::assertSame($id, $view->active->segmentId);
        self::assertSame('spec007:W09', $view->active->roomId);
        self::assertSame('DUAL', $view->changes[0]->signature->option);
        self::assertSame('spec007:EW-E2', $view->changes[1]->signature->option);
        self::assertNull($view->active->choices->{WildernessRecords::ACCORD});
        self::assertNotEmpty($view->missingObservationIds);
        $other = $this->read($copy, $b['id']);
        self::assertSame('Link-State', $other->active->choices->{WildernessRecords::ACCORD}->option);
        self::assertSame('spec007:EW-E4', $other->active->choices->{WildernessRecords::VERDICT}->option);
        self::assertSame($one, self::rows($restored, $a['id']));
        self::assertSame($two, self::rows($restored, $b['id']));
    }

    public function testRollbackSeesAReplayNewerThanTheUnchangedSaveAndChecksEveryLedger(): void
    {
        [$auth,$source] = $this->seed('93');
        $owner = $auth['id'];
        $older = $this->fixture->backup();
        $before = self::rows($this->db, $owner);
        $replays = new WildernessReplays($this->fixture->game);
        $new = '90000000-0000-4000-8000-000000001005';
        self::success($replays->submit($auth, $source, 'replay', '90000000-0000-4000-8000-000000001004',
            '90000000-0000-4000-8000-000000001006', $new));
        $after = self::rows($this->db, $owner);
        self::assertSame($before['saves'], $after['saves']);
        self::assertSame($before['write_receipts'], $after['write_receipts']);
        $archive = $this->fixture->backup();
        $this->refused(fn () => $this->fixture->restore($archive,'rollback'));
        $this->fixture->jobs->drain(true);
        $this->refused(fn () => $this->fixture->restore($older,'rollback'));
        self::assertSame([], glob($this->fixture->settings->v['restoreDir'].'/*.sqlite'));
        $copy = $this->fixture->restore($archive,'rollback');
        self::assertSame($after, self::rows($copy->connection(), $owner));
        $this->fixture->jobs->drain(false);
        $view = $this->read($copy, $owner);
        self::assertSame('spec007:W01', $view->active->roomId);
        self::assertSame($new, $view->active->runId);
        foreach (['wilderness_operations','wilderness_observations','wilderness_segments'] as $table) {
            $candidate = $this->fixture->restore($archive);
            $candidate->connection()->exec("DELETE FROM $table");
            $this->refused(fn () => Snapshot::matchesCurrent($this->fixture->game->fixture->database, $candidate,
                [], time(), new WildernessRecovery()));
        }
    }

    public function testPendingAndCompletedDeletionsSurviveAnOlderBackupWithoutMarkingTheLiveIntentComplete(): void
    {
        [$keep] = $this->seed('94');
        [$pending] = $this->seed('95',true);
        [$done] = $this->seed('96');
        $before = self::rows($this->db, $keep['id']);
        $archive = $this->fixture->backup();
        $game = $this->fixture->game->fixture;
        $ledger = $game->ledger;
        $ledger->exclusive(function () use ($game,$ledger,$pending,$done) {
            $now = time();
            $ledger->accept($done['id'], hash('sha256','T075 complete'), $now);
            $game->database->immediate(fn ($tx) => RecoveryAccountAccess::applyMarkers($tx,$ledger,$now));
            $ledger->complete($done['id'], $now);
            $ledger->accept($pending['id'], hash('sha256','T075 pending'), $now);
        });
        $markers = $ledger->exclusive($ledger->markers(...));
        self::assertCount(2,$markers);
        self::assertNull($markers[0]['completedAt']);
        self::assertNotNull($markers[1]['completedAt']);
        $copy = $this->fixture->restore($archive)->connection();
        self::assertSame([$keep['id']],$copy->query('SELECT id FROM accounts')->fetchAll(PDO::FETCH_COLUMN));
        self::assertSame($before, self::rows($copy,$keep['id']));
        foreach ([$pending,$done] as $deleted) {
            foreach (self::rows($copy,$deleted['id']) as $rows) self::assertSame([],$rows);
        }
        self::assertSame($markers,$ledger->exclusive($ledger->markers(...)));
        // Only the live barrier may complete the second deletion, after its own commit.
        self::assertNotEmpty(self::rows($this->db,$pending['id'])['wilderness_operations']);
        $access = new RecoveryAccountAccess($game->database, $ledger);
        $access->run(function () use ($pending) {
            foreach (self::rows($this->db,$pending['id']) as $rows) self::assertSame([],$rows);
        });
        self::assertNotNull($ledger->exclusive($ledger->markers(...))[0]['completedAt']);
        self::assertSame($before, self::rows($this->db,$keep['id']));
    }

    public function testCorruptHistoryIsNeverPromotedAndTheInstalledReaderDoesNotOptIn(): void
    {
        [$owner,$source] = $this->seed('97',true);
        $other = $this->fixture->game->owner('98');
        $replays = new WildernessReplays($this->fixture->game);
        $return = '90000000-0000-4000-8000-000000002001';
        $id = '90000000-0000-4000-8000-000000002002';
        self::success($replays->submit($owner,$source,'return',$return,$id));
        $default = new Jobs($this->fixture->settings);
        $this->refused(fn () => $default->run(fn () => $default->backup('game'), 'game'));
        $archive = $this->fixture->backup();
        $target = $this->fixture->settings->v['restoreDir'].'/unsupported.sqlite';
        $this->refused(fn () => $default->run(fn () => $default->restore('disaster',$archive,$target),'disaster'));
        self::assertFileDoesNotExist($target);
        $earlier = self::rows($this->db, $owner['id']);
        $order = $this->db->prepare('SELECT receipt FROM wilderness_operations WHERE operation_id=?');
        $order->execute([$return]);
        $receipt = json_decode($order->fetchColumn(), flags: JSON_THROW_ON_ERROR);
        $swap = $copy = (array)$receipt->retained;
        [$swap['spec007:O01'],$swap['spec007:O02']] = [$swap['spec007:O02'],$swap['spec007:O01']];
        $copy['spec007:O02'] = $copy['spec007:O01'];
        $edits = [
            'part' => 'DELETE FROM campaign_save_parts WHERE part_index=0',
            'signature' => 'UPDATE wilderness_segments SET verdict=NULL',
            'earlier epoch' => 'UPDATE saves SET city_epoch=city_epoch+1',
            'decision epoch' => 'UPDATE saves SET wilderness_epoch=wilderness_epoch+1',
            'earlier reading' => 'DELETE FROM city_observations',
            'saved digest' => "UPDATE wilderness_observations SET digest=printf('%064d',0) WHERE position=0",
            'receipt' => "DELETE FROM wilderness_operations WHERE operation_id='$return'",
            'wrong owner' => "UPDATE wilderness_operations SET account_id='{$other['id']}' WHERE operation_id='$return'",
            'unknown grant' => 'CREATE TABLE injected(value TEXT)',
            'room' => "UPDATE saves SET summary_json=json_set(summary_json,'$.roomId','spec007:W01')",
        ];
        foreach ([$swap, $copy, [], $copy + ['spec007:O19'=>$copy['spec007:O01']]] as $i=>$bad) {
            $json = $this->db->quote(json_encode((object)$bad, JSON_THROW_ON_ERROR));
            $edits["retention $i"] = "UPDATE wilderness_operations SET receipt=json_set(receipt,'$.retained',json($json))
                WHERE operation_id='$return'";
        }
        foreach ($edits as $label=>$edit) {
            // Commit the corruption only to a disposable recovered copy, then validate exactly
            // as on promotion. The original backup and game database stay available.
            $candidate = $this->fixture->restore($archive);
            $count = $candidate->connection()->exec($edit);
            if ($label !== 'unknown grant') self::assertGreaterThan(0,$count,$label);
            $this->refused(fn () => Snapshot::validate($candidate,'game',$this->fixture->settings,new WildernessRecovery()));
        }
        $this->db->exec($edits['part']);
        $this->refused(fn () => $this->fixture->backup());
        self::assertSame([$archive],array_map('basename',glob($this->fixture->settings->v['archiveDir'].'/*.nqb')));
        $copy = $this->fixture->restore($archive);
        self::assertSame($earlier,self::rows($copy->connection(),$owner['id']));
    }

    public function testFullReplayCannotReclaimEarlierProofs(): void
    {
        [$owner,$source] = $this->seed('99');
        $replays = new WildernessReplays($this->fixture->game);
        $key = '90000000-0000-4000-8000-000000009001';
        self::success($replays->submit($owner,$source,'replay',$key,
            '90000000-0000-4000-8000-000000009002','90000000-0000-4000-8000-000000009003'));
        $this->fixture->backup();
        $id = $source->episodes->spec007->activeRun->activeSegment->proofs->{'spec007:O01'};
        $this->db->prepare("UPDATE wilderness_operations SET receipt=json_set(receipt,'$.retained',json_object('spec007:O01',?))
            WHERE operation_id=?")->execute([$id,$key]);
        $this->refused(fn () => $this->fixture->backup());
    }
}
