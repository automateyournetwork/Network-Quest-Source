<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

use NetworkQuest\{CampaignSaveParts, RequestRejected, WildernessImageReader};
use NetworkQuest\Tests\Support\{TestEnvironment, WildernessCapacity};
use PHPUnit\Framework\TestCase;

require_once __DIR__.'/Support/WildernessCapacity.php';
require_once __DIR__.'/../../tools/MeasureCampaignLoad.php';

final class WildernessCapacityRecoveryTest extends TestCase
{
    private const FIRST = '65000000-0000-4000-8000-000000000001';
    private const SECOND = '65000000-0000-4000-8000-000000000002';
    private const THIRD = '65000000-0000-4000-8000-000000000003';

    private static function condition(int $revision): array
    {
        return $revision ? ['If-Match'=>'"save-'.$revision.'"'] : ['If-None-Match'=>'*'];
    }

    private static function body(array $reply, int $status): array
    {
        self::assertSame($status, $reply['status']);
        return json_decode($reply['body'], true, flags: JSON_THROW_ON_ERROR);
    }

    private static function stage(T053ApiFixture|WildernessCapacity $service, array $auth, int $expected,
        string $bytes, int $index, string $slice, int $status = 204): void
    {
        $payload = '{"data":"'.base64_encode($slice).'"}';
        self::assertLessThanOrEqual(CAMPAIGN_INLINE_LIMIT, strlen($payload));
        $headers = $auth + self::condition($expected) + ['X-Save-Part'=>(string)$index,
            'X-Save-Bytes'=>(string)strlen($bytes), 'X-Save-Sha256'=>hash('sha256', $bytes)];
        $reply = $service->request('PUT', '/save/part', $headers, $payload);
        self::assertSame($status, $reply['status']);
    }

    private static function upload(T053ApiFixture|WildernessCapacity $service, array $auth, int $expected, string $bytes): void
    {
        foreach (str_split($bytes, CAMPAIGN_PART_BYTES) as $i=>$part) self::stage($service, $auth, $expected, $bytes, $i, $part);
    }

    private static function put(T053ApiFixture|WildernessCapacity $service, array $auth, int $expected,
        string $key, string $bytes, int $status): array
    {
        $headers = $auth + self::condition($expected) + ['X-Save-Mode'=>'manual', 'Idempotency-Key'=>$key];
        $raw = strlen($bytes) <= CAMPAIGN_INLINE_LIMIT ? $bytes : json_encode(
            ['parts'=>['bytes'=>strlen($bytes), 'sha256'=>hash('sha256', $bytes)]], JSON_THROW_ON_ERROR);
        return self::body($service->request('PUT', '/save', $headers, $raw), $status);
    }

    private static function restore(T053ApiFixture|WildernessCapacity $service, array $auth, int $revision, string $expected): void
    {
        $manifest = $service->request('GET', '/save', $auth);
        $summary = self::body($manifest, 200);
        self::assertSame($revision, $summary['summary']['revision']);
        self::assertSame('"save-'.$revision.'"', $manifest['headers']['etag']);
        self::assertSame(['bytes'=>strlen($expected), 'sha256'=>hash('sha256', $expected)], $summary['parts']);
        $restored = '';
        for ($i = 0; $i * CAMPAIGN_PART_BYTES < $summary['parts']['bytes']; $i++) {
            $reply = $service->request('GET', '/save/part', $auth + self::condition($revision) + ['X-Save-Part'=>(string)$i]);
            $raw = self::body($reply, 200);
            self::assertSame($manifest['headers']['etag'], $reply['headers']['etag']);
            self::assertLessThanOrEqual(CAMPAIGN_INLINE_LIMIT, strlen($reply['body']));
            $restored .= base64_decode($raw['data'], true);
        }
        self::assertSame($summary['parts']['sha256'], hash('sha256', $restored));
        self::assertTrue($expected === $restored);
        if ($summary['summary']['saveSchemaVersion'] === 3) self::assertTrue(WildernessImageReader::readNative($restored)->validation->ok);
    }

    public function testIssuedWriterAndMigrationPreserveV2AndReplayReceiptsWithoutV3Support(): void
    {
        $fixture = WildernessCapacity::fixture(false);
        try {
            $account = $fixture->account('65');
            $auth = $fixture->fields($account);
            $db = $fixture->database;
            $pdo = $db->connection();
            try {
                new WildernessCapacity($fixture);
                self::fail('Synthetic seed helper admitted the unmodified schema.');
            } catch (LogicException $error) {
                self::assertSame('Seeding requires the isolated three-realm fixture.', $error->getMessage());
            }
            $v2 = campaignBodies()['ceiling'];
            self::upload($fixture, $auth, 0, $v2);
            $first = self::put($fixture, $auth, 0, self::FIRST, $v2, 201);
            self::assertFalse($first['replayed']);
            self::assertSame('2', $fixture->request('GET', '/save', $auth)['headers']['x-campaign-writes']);
            self::restore($fixture, $auth, 1, $v2);

            // The production CHECK and publisher independently refuse the new version.
            try {
                $pdo->exec("UPDATE saves SET schema_version=3,content_version='3.0.0'");
                self::fail('Issued multipart CHECK allowed v3.');
            } catch (PDOException $error) {
                self::assertStringContainsString('CHECK constraint failed', $error->getMessage());
            }
            $v3 = wildernessCampaignBody('over', TestEnvironment::nodeBinary());
            self::upload($fixture, $auth, 1, $v3);
            $parts = new CampaignSaveParts(strlen($v3), hash('sha256', $v3));
            $read = WildernessImageReader::readNative($parts->candidate($pdo, $account['id'], 1));
            self::assertTrue($read->validation->ok);
            self::assertFalse($read->canReplace);
            try {
                $db->immediate(fn (PDO $tx) => $parts->publish($tx, $account['id'], 1, $read->validation, time()));
                self::fail('Issued multipart publisher allowed v3.');
            } catch (RequestRejected $error) {
                self::assertSame('invalid-request', $error->reason);
            }
            self::assertSame('invalid-save', self::put($fixture, $auth, 1, self::SECOND, $v3, 422)['code']);
            self::assertSame('invalid-save', self::put($fixture, $auth, 1, self::SECOND,
                wildernessCampaignBody('story', TestEnvironment::nodeBinary()), 422)['code']);
            self::restore($fixture, $auth, 1, $v2);

            // Force an actual v2 receipt failure after publish, then retry identical bytes.
            $next = $v2.' ';
            self::upload($fixture, $auth, 1, $next);
            $pdo->exec("CREATE TRIGGER stop_receipt BEFORE INSERT ON write_receipts BEGIN SELECT RAISE(ABORT,'isolated interruption'); END");
            try {
                self::assertSame('unavailable', self::put($fixture, $auth, 1, self::SECOND, $next, 503)['code']);
            } finally {
                $pdo->exec('DROP TRIGGER stop_receipt');
            }
            self::restore($fixture, $auth, 1, $v2);
            self::assertSame(1, $pdo->query('SELECT COUNT(*) FROM write_receipts')->fetchColumn());
            self::assertSame(2, self::put($fixture, $auth, 1, self::SECOND, $next, 200)['committedRevision']);
            $again = self::put($fixture, $auth, 0, self::FIRST, $v2, 200);
            self::assertTrue($again['replayed']);
            self::assertSame($first['committedAt'], $again['committedAt']);
            self::assertSame(1, $again['committedRevision']);
            self::assertSame(2, $again['currentSummary']['revision']);
            self::assertSame('idempotency-conflict', self::put($fixture, $auth, 0, self::FIRST, $next, 409)['code']);
            self::assertSame(2, $pdo->query('SELECT COUNT(*) FROM write_receipts')->fetchColumn());
            self::restore($fixture, $auth, 2, $next);
        } finally {
            $fixture->close();
        }
    }

    /** A second connection must see the complete previous image until COMMIT. */
    private static function published(PDO $db, string $id, int $revision, string $bytes): void
    {
        $query = $db->prepare('SELECT revision,part_bytes,payload_hash FROM saves WHERE account_id=?');
        $query->execute([$id]);
        self::assertSame([[$revision, strlen($bytes), hash('sha256', $bytes)]], $query->fetchAll(PDO::FETCH_NUM));
        $parts = new CampaignSaveParts(strlen($bytes), hash('sha256', $bytes));
        self::assertTrue($bytes === $parts->verifiedBytes($db, $id, $revision));
        $query = $db->prepare('SELECT COUNT(*) FROM write_receipts WHERE account_id=?');
        $query->execute([$id]);
        self::assertSame($revision, $query->fetchColumn());
    }

    public function testSyntheticV3CandidateIsIsolatedUntilAtomicCommitAndExactRestore(): void
    {
        $fixture = WildernessCapacity::fixture();
        try {
            $account = $fixture->account('651');
            $auth = $fixture->fields($account);
            $foreign = $fixture->fields($fixture->account('652'));
            $id = $account['id'];
            $reader = $fixture->database->connection();
            $helper = new WildernessCapacity($fixture);
            $old = wildernessCampaignBody('over', TestEnvironment::nodeBinary());
            $next = wildernessCampaignBody('unicode', TestEnvironment::nodeBinary());
            $slices = str_split($next, CAMPAIGN_PART_BYTES);
            self::assertCount(6, $slices);
            self::assertTrue($slices[0] !== $slices[1]);
            // Even this fixture cannot pass the issued migration checksum gate.
            self::assertSame(503, $fixture->request('GET', '/save', $auth)['status']);
            foreach ([$auth, $foreign] as $owner) {
                self::upload($helper, $owner, 0, $old);
                self::assertFalse(self::body($helper->seed($owner, 0, self::FIRST, $old), 201)['replayed']);
            }
            self::upload($helper, $foreign, 1, $next);
            $missing = static function () use ($helper, $auth, $next, $reader, $id, $old): void {
                $reply = $helper->seed($auth, 1, self::SECOND, $next);
                self::assertSame('parts-required', self::body($reply, 409)['code']);
                self::assertSame(0.0, $reply['validationMs']);
                self::published($reader, $id, 1, $old);
            };
            $missing(); // Identical complete candidate, key and revision on the wrong account.
            self::stage($helper, $auth, 1, $next, 1, $slices[1], 400);
            self::stage($helper, $auth, 1, $next, 0, $slices[0]);
            self::stage($helper, $auth, 1, $next, 5, substr($slices[5], 1), 400);
            foreach ([5,4,3,2] as $i) self::stage($helper, $auth, 1, $next, $i, $slices[$i]);
            $missing(); // Missing index 1 cannot be borrowed.
            self::stage($helper, $auth, 1, $next, 0, $slices[1]);
            self::stage($helper, $auth, 1, $next, 1, $slices[0]);
            $missing(); // Correct lengths, swapped content.
            self::stage($helper, $auth, 1, $next, 0, $slices[0]);
            $changed = $slices[1];
            $changed[0] = chr(ord($changed[0]) ^ 1);
            self::stage($helper, $auth, 1, $next, 1, $changed);
            $missing(); // One changed byte with the original digest.
            self::stage($helper, $auth, 1, $next, 1, $slices[1]);
            self::assertSame(412, $helper->request('GET', '/save/part',
                $auth + self::condition(2) + ['X-Save-Part'=>'0'])['status']);
            self::restore($helper, $auth, 1, $old);

            // Change a previously validated part from another connection before the final lock.
            $rival = new WildernessCapacity($fixture);
            $reply = $helper->seed($auth, 1, self::SECOND, $next, beforeRecheck:
                static fn () => self::stage($rival, $auth, 1, $next, 1, $changed));
            self::assertGreaterThan(0.0, $reply['validationMs']);
            self::assertSame('parts-required', self::body($reply, 409)['code']);
            self::published($reader, $id, 1, $old);
            self::stage($helper, $auth, 1, $next, 1, $slices[1]);

            try {
                $helper->seed($auth, 1, self::SECOND, $next, static function (PDO $writer) use ($reader, $id, $old, $next) {
                    self::published($writer, $id, 2, $next);
                    self::published($reader, $id, 1, $old);
                    throw new LogicException('Interrupt before commit.');
                });
                self::fail('Interrupted transaction returned an acknowledgement.');
            } catch (LogicException $error) {
                self::assertSame('Interrupt before commit.', $error->getMessage());
            }
            self::published($reader, $id, 1, $old);
            self::restore($helper, $auth, 1, $old);
            $helper->seed($auth, 1, self::SECOND, $next); // Drop the successful reply, reopen both handles.
            unset($helper);
            $helper = new WildernessCapacity($fixture);
            self::published($reader, $id, 2, $next);
            self::restore($helper, $auth, 2, $next);
            self::restore($helper, $foreign, 1, $old);
            self::assertSame(412, $helper->request('GET', '/save/part',
                $auth + self::condition(1) + ['X-Save-Part'=>'0'])['status']);
            self::stage($helper, $auth, 1, $next, 0, $slices[0], 412);
            $replay = self::put($helper, $auth, 1, self::SECOND, $next, 200);
            self::assertTrue($replay['replayed']);
            self::assertSame(2, $replay['committedRevision']);
            self::assertSame('idempotency-conflict', self::put($helper, $auth, 1, self::SECOND, $old, 409)['code']);
            self::assertSame('save-conflict', self::body($helper->seed($auth, 1, self::THIRD, $next), 412)['code']);
            $v2 = file_get_contents(__DIR__.'/../../specs/002-data-link-iron-city/contracts/examples/save-v2-minimum.json');
            self::assertSame('stored-version-unsupported', self::put($helper, $auth, 2, self::THIRD, $v2, 422)['code']);
            self::published($reader, $id, 2, $next);

            // A valid digest alone must not activate a semantically unsupported image.
            $bad = str_replace('"contentVersion":"3.0.0"', '"contentVersion":"3.0.1"', $old, $replaced);
            self::assertSame(1, $replaced);
            self::upload($helper, $auth, 2, $bad);
            self::assertSame('invalid-save', self::body($helper->seed($auth, 2, self::THIRD, $bad), 422)['code']);
            self::published($reader, $id, 2, $next);
            $story = wildernessCampaignBody('story', TestEnvironment::nodeBinary());
            self::assertSame(3, self::body($helper->seed($auth, 2, self::THIRD, $story), 200)['committedRevision']);
            $query = $reader->prepare('SELECT COUNT(*) FROM campaign_save_parts WHERE account_id=?');
            $query->execute([$id]);
            self::assertSame(0, $query->fetchColumn());
            $query->closeCursor();
            $replay = self::put($helper, $auth, 1, self::SECOND, $next, 200);
            self::assertTrue($replay['replayed']);
            self::assertSame(2, $replay['committedRevision']);
            self::assertSame(3, $replay['currentSummary']['revision']);
            $replayedSeed = $helper->seed($auth, 1, self::SECOND, $next);
            self::assertSame($replay, self::body($replayedSeed, 200));
            self::assertSame(0.0, $replayedSeed['validationMs']);
            $inline = $helper->request('GET', '/save', $auth);
            self::assertSame(200, $inline['status']);
            self::assertTrue(str_ends_with($inline['body'], ',"snapshot":'.$story.'}'));

            // A matching retry wins while the first request still has a provisional
            // missing-parts error. The final receipt lookup takes precedence over both.
            $key = '65000000-0000-4000-8000-000000000004';
            $raced = $helper->seed($auth, 3, $key, $old, beforeRecheck:static function () use ($rival, $auth, $key, $old) {
                self::upload($rival, $auth, 3, $old);
                self::assertFalse(self::body($rival->seed($auth, 3, $key, $old), 200)['replayed']);
            });
            self::assertSame(0.0, $raced['validationMs']);
            self::assertTrue(self::body($raced, 200)['replayed']);
            self::published($reader, $id, 4, $old);

            // Exercise damaged storage inside an intentionally rolled-back transaction.
            // A correctly sized read alone cannot establish full-image integrity.
            try {
                $fixture->database->immediate(static function (PDO $tx) use ($id, $old) {
                    $parts = new CampaignSaveParts(strlen($old), hash('sha256', $old));
                    $where = 'WHERE account_id=? AND revision=4 AND part_index=0';
                    $tx->prepare("UPDATE campaign_save_parts SET payload=zeroblob(length(payload)) $where")->execute([$id]);
                    $raw = CampaignSaveParts::read($tx, $id, 4, 0);
                    $slice = base64_decode(json_decode($raw, true, flags: JSON_THROW_ON_ERROR)['data'], true);
                    self::assertSame(CAMPAIGN_PART_BYTES, strlen($slice));
                    self::assertNotSame($parts->sha256, hash('sha256', $slice.substr($old, CAMPAIGN_PART_BYTES)));
                    try {
                        $parts->verifiedBytes($tx, $id, 4);
                        self::fail('Changed bytes survived whole-image verification.');
                    } catch (RequestRejected $error) {
                        self::assertSame('invalid-request', $error->reason);
                    }
                    $tx->prepare("DELETE FROM campaign_save_parts $where")->execute([$id]);
                    CampaignSaveParts::read($tx, $id, 4, 0);
                    self::fail('Missing stored part read back successfully.');
                });
            } catch (RequestRejected $error) {
                self::assertSame('unavailable', $error->reason);
            }
            self::restore($helper, $auth, 4, $old);
            self::assertSame('ok', $reader->query('PRAGMA integrity_check')->fetchColumn());
            self::assertSame([], $reader->query('PRAGMA foreign_key_check')->fetchAll());
        } finally {
            $fixture->close();
        }
    }
}
