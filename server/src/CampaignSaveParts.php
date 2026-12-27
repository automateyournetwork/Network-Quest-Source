<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use LogicException;
use PDO;
use stdClass;

/** Capacity primitives for the account service. Account and reviewed revision come from its authorized transaction. */
final readonly class CampaignSaveParts
{
    private const PART_BYTES = 192000;

    public function __construct(public int $bytes, public string $sha256)
    {
        if ($bytes <= SaveValidator::MAX_BYTES || $bytes > 9007199254740991 || !preg_match('/^[a-f0-9]{64}$/D', $sha256)) {
            throw new RequestRejected('invalid-request');
        }
    }

    private function length(int $index): int
    {
        if ($index < 0 || $index > intdiv($this->bytes - 1, self::PART_BYTES)) throw new RequestRejected('invalid-request');
        return min(self::PART_BYTES, $this->bytes - $index * self::PART_BYTES);
    }

    private static function nextRevision(PDO $db, string $account, int $expected): int
    {
        if (!$db->inTransaction()) throw new LogicException('Campaign part writes require the account write transaction.');
        $query = $db->prepare('SELECT revision FROM saves WHERE account_id=?');
        $query->execute([$account]);
        if ((int)$query->fetchColumn() !== $expected || $expected < 0 || $expected >= 9007199254740991) {
            throw new RequestRejected('save-revision-changed');
        }
        return $expected + 1;
    }

    /** One separately admitted JSON request. A new first part can reclaim an abandoned candidate. */
    public function stage(PDO $db, string $account, int $expected, int $index, string $raw): void
    {
        $length = $this->length($index);
        if (strlen($raw) > SaveValidator::MAX_BYTES) throw new RequestRejected('body-too-large');
        $part = json_decode($raw, false, 3);
        if (!$part instanceof stdClass || !is_string($part->data ?? null) || strlen($part->data) !== 4 * intdiv($length + 2, 3)
            || $raw !== '{"data":"' . $part->data . '"}') throw new RequestRejected('invalid-request');
        $payload = base64_decode($part->data, true);
        if ($payload === false || strlen($payload) !== $length || base64_encode($payload) !== $part->data) {
            throw new RequestRejected('invalid-request');
        }
        $revision = self::nextRevision($db, $account, $expected);
        if ($index === 0) {
            // An intervening inline save can advance the slot past a stranded draft.
            $db->prepare('DELETE FROM campaign_save_parts WHERE account_id=? AND
                (revision<>? OR sha256<>?) AND NOT EXISTS (SELECT 1 FROM saves s WHERE
                s.account_id=campaign_save_parts.account_id AND s.revision=campaign_save_parts.revision AND s.part_bytes IS NOT NULL)')
                ->execute([$account, $revision, $this->sha256]);
        } else {
            $first = $db->prepare('SELECT 1 FROM campaign_save_parts WHERE account_id=? AND revision=? AND sha256=? AND part_index=0');
            $first->execute([$account, $revision, $this->sha256]);
            if (!$first->fetchColumn()) throw new RequestRejected('invalid-request');
        }
        $write = $db->prepare('INSERT INTO campaign_save_parts(account_id,revision,part_index,sha256,payload)
            VALUES (?,?,?,?,CAST(? AS BLOB)) ON CONFLICT(account_id,revision,part_index) DO UPDATE SET payload=excluded.payload');
        $write->execute([$account, $revision, $index, $this->sha256, $payload]);
    }

    /** No allocation based on a declared total. Missing indices, tails or altered bytes fail closed. */
    private function verifyImage(PDO $db, string $account, int $revision, bool $collect): string
    {
        $query = $db->prepare('SELECT part_index,payload FROM campaign_save_parts WHERE account_id=? AND revision=? AND sha256=? ORDER BY part_index');
        $query->execute([$account, $revision, $this->sha256]);
        $raw = '';
        $hash = hash_init('sha256');
        $index = 0;
        $bytes = 0;
        while ($row = $query->fetch(PDO::FETCH_ASSOC)) {
            $payload = $row['payload'];
            if ($row['part_index'] !== $index || strlen($payload) !== $this->length($index)) throw new RequestRejected('invalid-request');
            hash_update($hash, $payload);
            $bytes += strlen($payload);
            $index++;
            if ($collect) $raw .= $payload;
        }
        if ($bytes !== $this->bytes || !hash_equals($this->sha256, hash_final($hash))) throw new RequestRejected('invalid-request');
        return $raw;
    }

    public function candidate(PDO $db, string $account, int $expected): string
    {
        return $this->verifiedBytes($db, $account, $expected + 1);
    }

    /** Caller selects the owner and actual revision under its database transaction. */
    public function verifiedBytes(PDO $db, string $account, int $revision): string
    {
        return $this->verifyImage($db, $account, $revision, true);
    }

    /** Call after receipt, ownership, safe-state and choice checks in the final write transaction.
     * A later receipt insertion or any other failure in that transaction rolls the slot change back too. */
    public function publish(PDO $db, string $account, int $expected, SaveValidationResult $validated, int $savedAt,
        int $schema = 2, string $content = '2.0.0', ?array $three = null): int
    {
        $revision = self::nextRevision($db, $account, $expected);
        $raw = $validated->candidateJson;
        if (!$validated->ok || $raw === null || strlen($raw) !== $this->bytes || !hash_equals($this->sha256, hash('sha256', $raw))) {
            throw new RequestRejected('invalid-request');
        }
        if ($three !== null) {
            // The three-realm writer supplies its own checked summary. Only schema 3 may take this branch.
            if ($schema !== 3 || $content !== '3.0.0') throw new RequestRejected('invalid-request');
            $candidate = $validated->candidate();
            $summary = $three;
        } else {
        $candidate = $validated->candidate();
        if ($candidate->saveSchemaVersion !== 2 || $candidate->contentVersion !== '2.0.0') throw new RequestRejected('invalid-request');
        $underworld = $candidate->episodes->spec001;
        $inCity = $candidate->episodeId === 'spec002';
        $summary = ['episodeId' => $candidate->episodeId,
            'roomId' => $inCity ? $candidate->episodes->spec002->activeRun->roomId : $underworld->roomId,
            'outcome' => $inCity ? null : $underworld->continueOutcome];
        }
        // A transfer may have been replaced since provisional validation. Verify the stored bytes under the same lock as the pointer.
        $this->verifyImage($db, $account, $revision, false);
        $slot = $db->prepare("INSERT INTO saves(account_id,revision,saved_at,schema_version,content_version,adventure_id,
                payload_json,payload_hash,summary_json,part_bytes) VALUES (?,?,?,?,?,?,'{}',?,?,?)
            ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision,saved_at=excluded.saved_at,
                schema_version=excluded.schema_version,content_version=excluded.content_version,adventure_id=excluded.adventure_id,
                payload_json=excluded.payload_json,payload_hash=excluded.payload_hash,summary_json=excluded.summary_json,part_bytes=excluded.part_bytes
            WHERE saves.revision=?");
        $slot->execute([$account, $revision, $savedAt, $schema, $content, $candidate->adventureId, $this->sha256,
            json_encode($summary, JSON_THROW_ON_ERROR), $this->bytes, $expected]);
        if ($slot->rowCount() !== 1) throw new RequestRejected('save-revision-changed');
        $db->prepare('DELETE FROM campaign_save_parts WHERE account_id=? AND revision<>?')->execute([$account, $revision]);
        return $revision;
    }

    /** Only the currently published owner/revision can serve a part, including during a simultaneous restore. */
    public static function read(PDO $db, string $account, int $revision, int $index): string
    {
        $query = $db->prepare('SELECT s.revision,s.part_bytes,p.payload FROM saves s LEFT JOIN campaign_save_parts p
            ON p.account_id=s.account_id AND p.revision=s.revision AND p.sha256=s.payload_hash AND p.part_index=?
            WHERE s.account_id=?');
        $query->execute([$index, $account]);
        $row = $query->fetch(PDO::FETCH_ASSOC);
        if (!$row || $row['revision'] !== $revision) throw new RequestRejected('save-revision-changed');
        if ($row['part_bytes'] === null || $index < 0 || $index > intdiv($row['part_bytes'] - 1, self::PART_BYTES)) {
            throw new RequestRejected('invalid-request');
        }
        if ($row['payload'] === null || strlen($row['payload']) !== min(self::PART_BYTES, $row['part_bytes'] - $index * self::PART_BYTES)) {
            throw new RequestRejected('unavailable');
        }
        return json_encode(['data' => base64_encode($row['payload'])], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }
}
