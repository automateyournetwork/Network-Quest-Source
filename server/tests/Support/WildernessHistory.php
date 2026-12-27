<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Tests\Support;

use LogicException;
use NetworkQuest\{CampaignSaveParts, CityRuns, Router, SaveRepository, SaveValidator, WildernessImageReader,
    WildernessJournalProjection, WildernessRecords, WildernessReference};
use PDO;

if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../../vendor/autoload.php';
require_once __DIR__.'/WildernessChoices.php';

/** Install one already-published synthetic account history. No transfer,
 * receipt replay, external configuration, HTTP route or replacement path. */
final class WildernessHistory
{
    public static function seed(WildernessChoices $x, array $auth, string $path): array
    {
        if (!stream_is_local($path) || str_contains($path, '://') || !is_file($path)) {
            throw new LogicException('Expected a local synthetic image.');
        }
        $fields = $auth['fields'];
        $owner = $x->fixture->sessions->require($fields['Cookie'], true, $fields['X-CSRF-Token'])->accountId;
        $file = fopen($path, 'rb');
        if (!$file) throw new LogicException('Synthetic history unavailable.');
        try {
            $bytes = fstat($file)['size'];
            $window = WildernessJournalProjection::WINDOW;
            $count = $bytes > SaveValidator::MAX_BYTES ? intdiv($bytes - 1, $window) + 1 : 0;
            if ($bytes <= WildernessReference::NATIVE_BYTES) {
                $raw = stream_get_contents($file);
                $image = SaveValidator::decodeUniqueImage($raw);
                if ($raw !== json_encode($image, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
                    || $x->seed($auth, $image)['status'] !== 201) throw new LogicException('Expected an exact native seed.');
                return ['bytes'=>$bytes, 'sha256'=>hash('sha256', $raw), 'parts'=>$count, 'revision'=>1];
            }

            $next = static function () use ($file, $window): ?string {
                $chunk = fread($file, $window);
                if ($chunk === false || ($chunk === '' && !feof($file))) throw new LogicException('Interrupted test read.');
                return $chunk === '' ? null : $chunk;
            };
            $draft = WildernessJournalProjection::project($next);
            $image = WildernessImageReader::readNative($draft['working'])->validation->candidate();
            if (!$image || $image->episodeId !== 'spec007' || !$image->episodes->spec007->activeRun
                || $draft['bytes'] !== $bytes || !rewind($file)) throw new LogicException('Unverified synthetic history.');
            $hash = $draft['sha256'];
            unset($draft);
            $parts = new CampaignSaveParts($bytes, $hash);
            $x->fixture->database->immediate(static function (PDO $db) use ($owner, $image, $next, $parts, $count) {
                // Insert the original chunks using the issued part contract. Recheck
                // the stored bytes against the admitted file before installing a pointer.
                for ($i = 0; $i < $count; $i++) {
                    $body = json_encode(['data'=>base64_encode($next())], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
                    $parts->stage($db, $owner, 0, $i, $body);
                }
                if ($next() !== null) throw new LogicException('Unexpected synthetic tail.');
                WildernessReference::assertParts($db, $owner, 1, $parts->sha256, $parts->bytes);
                $adventure = $image->adventureId;
                $city = CityRuns::claimed($image);
                foreach ([...$city->archivedRuns, $city->activeRun] as $i=>$run) {
                    CityRuns::append($db, $owner, $adventure, $i + 1, $run);
                }
                CityRuns::rememberObservations($db, $owner, $image);
                foreach (WildernessRecords::segments($image) as $i=>[$run, $segment]) {
                    WildernessRecords::append($db, $owner, $adventure, $i + 1, $run, $segment);
                }
                $now = time();
                $summary = ['revision'=>1, 'etag'=>'"save-1"', 'savedAt'=>gmdate('Y-m-d\TH:i:s\Z', $now),
                    'adventureId'=>$adventure, 'episodeId'=>'spec007', 'roomId'=>$image->episodes->spec007->activeRun->roomId,
                    'outcome'=>null, 'saveSchemaVersion'=>3, 'contentVersion'=>'3.0.0'];
                $db->prepare("INSERT INTO saves(account_id,revision,saved_at,schema_version,content_version,adventure_id,
                    payload_json,payload_hash,summary_json,part_bytes,city_epoch) VALUES(?,1,?,3,'3.0.0',?,'{}',?,?,?,?)")
                    ->execute([$owner, $now, $adventure, $parts->sha256, json_encode($summary, JSON_THROW_ON_ERROR),
                        $parts->bytes, CityRuns::epoch($db, $owner, $adventure)]);
                WildernessRecords::attach($db, $owner, $image, 1, $parts->sha256);
                $fingerprint = SaveRepository::fingerprint('PUT', Router::API_BASE.'/save', 'manual', null,
                    'if-none-match', '*', json_encode(['parts'=>$parts], JSON_THROW_ON_ERROR));
                $db->prepare('INSERT INTO write_receipts(account_id,request_id,fingerprint,committed_revision,committed_at,expires_at)
                    VALUES(?,?,?,1,?,?)')->execute([$owner, '85000000-0000-4000-8000-000000000001', $fingerprint, $now, $now + 604800]);
            });
            return ['bytes'=>$bytes, 'sha256'=>$hash, 'parts'=>$count, 'revision'=>1];
        } finally {
            fclose($file);
        }
    }
}
