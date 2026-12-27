<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use Closure;
use InvalidArgumentException;
use LogicException;
use PDO;
use stdClass;

require_once __DIR__.'/EpisodeOneSavePolicy.php';
require_once __DIR__.'/WildernessRecords.php';
require_once __DIR__.'/WildernessSavePolicy.php';

/** Internal service result. T044 adds a server correlation UUID and no-store HTTP headers. */
final readonly class SaveWriteResult
{
    private function __construct(
        public int $status,
        public ?string $code,
        public ?string $message,
        public ?array $acknowledgement,
        public ?array $currentSummary,
        public ?string $etag,
    ) {
    }

    public static function acknowledged(int $status, array $metadata, bool $replayed, array $summary): self
    {
        return new self($status, null, null, $metadata + ['replayed' => $replayed, 'currentSummary' => $summary], $summary, $summary['etag']);
    }

    /** Fixed messages only. No validation path, SQL, snapshot, credential or request echo. */
    public static function problem(string $code, ?array $summary = null): self
    {
        [$status, $message] = match ($code) {
            'precondition-required' => [428, 'Review the save slot before saving.'],
            'idempotency-conflict' => [409, 'This request key already belongs to a different save operation.'],
            'episode-access-required' => [403, 'Web access to this level is required to save this progress. Your existing slot is preserved.'],
            'autosave-disabled' => [409, 'Autosave is disabled for this account.'],
            'manual-adoption-required' => [409, 'Save this adventure manually after reviewing the existing slot.'],
            'replacement-confirmation-required' => [409, 'Confirm replacement of the existing adventure before saving.'],
            'save-conflict' => [412, 'The save slot changed. Review its current summary before replacing it.'],
            'invalid-json' => [400, 'The save request is not valid UTF-8 JSON.'],
            'parts-required' => [409, 'Upload the complete campaign before confirming the save.'],
            'city-conflict' => [409, 'The city run changed. Review its recorded choices.'],
            'invalid-save' => [422, 'The save is invalid, unsupported or outside a safe state.'],
            'stored-version-unsupported' => [422, 'The existing save requires a compatible version before replacement.'],
            'wilderness-conflict' => [409, 'Review the current Wilderness run and decisions.'],
            default => throw new InvalidArgumentException('Unsupported save problem.'),
        };
        return new self($status, $code, $message, null, $code === 'save-conflict' ? $summary : null,
            $code === 'save-conflict' ? ($summary['etag'] ?? null) : null);
    }
}

/**
 * Authenticated conditional writes to one account slot. No routes, provider IO, config
 * discovery, account creation or migration. T044 must supply reviewed policy/config and
 * bounded transport; no production policy is implied by the synthetic service tests.
 * Mandatory AccountAccess reconciles deletion markers before admission and BOTH receipt
 * transactions. Validation and fixed-phase observers stay outside the shared barrier.
 * T044 must call write outside any outer AccountAccess::run to avoid recursive locking.
 */
final class SaveRepository
{
    private const MAX_REVISION = 9007199254740991;
    private const RECEIPT_SECONDS = 604800;
    private readonly Closure $clock;
    private readonly ?Closure $phaseObserver;

    /**
     * replaceableVersions is a reviewed list of ['saveSchemaVersion'=>int,
     * 'contentVersion'=>string] pairs. It describes stored reader/migration support,
     * separately from the validator's CURRENT new-write policy. [] fails closed for
     * replacement, never blocks retained acknowledgements. Never infer from payloads.
     * Clock and optional observer are trusted constructor dependencies only. Observer
     * receives fixed phase names outside transactions, no request data and no authority;
     * its return is ignored. Never wire it to HTTP input, config or a test-auth flag.
     */
    public function __construct(
        private readonly Database $database,
        private readonly Sessions $sessions,
        private readonly Security $security,
        private readonly SaveValidator $validator,
        private readonly array $replaceableVersions,
        private readonly AccountAccess $access,
        ?callable $clock = null,
        ?callable $phaseObserver = null,
        private readonly string $route = '/arcade/play/network-quest/api/v1/save',
        public readonly bool $campaignWrites = false,
        public readonly EpisodeOneSavePolicy $episodePolicy = new EpisodeOneSavePolicy(),
        /** Separate switch from the reader. Off also prevents modifying the city ledger of a v3 slot. */
        public readonly bool $wildernessWrites = false,
    ) {
        if ($wildernessWrites && !$campaignWrites) { throw new InvalidArgumentException('Three-realm writes need campaign writes.'); }
        if (!array_is_list($replaceableVersions)) { throw new InvalidArgumentException('Expected explicit stored-version policy.'); }
        foreach ($replaceableVersions as $version) {
            if (!is_array($version) || count($version) !== 2 || !is_int($version['saveSchemaVersion'] ?? null)
                || $version['saveSchemaVersion'] < 1 || $version['saveSchemaVersion'] > self::MAX_REVISION
                || !is_string($version['contentVersion'] ?? null) || strlen($version['contentVersion']) < 1
                || strlen($version['contentVersion']) > 32 || preg_match('/[\x00-\x1f\x7f]/', $version['contentVersion'])) {
                throw new InvalidArgumentException('Invalid stored-version policy.');
            }
        }
        if (!preg_match('~^/(?:[a-zA-Z0-9_-]+/)*api/v1/save$~D', $route) || strlen($route) > 256) {
            throw new InvalidArgumentException('Expected an explicit save route.');
        }
        $this->clock = Closure::fromCallable($clock ?? time(...));
        $this->phaseObserver = $phaseObserver === null ? null : Closure::fromCallable($phaseObserver);
    }

    /**
     * peerAddress is trusted socket REMOTE_ADDR, never arbitrary forwarded headers.
     * fields retains raw duplicate header pairs for Security::headers; transport must
     * bound input before buffering, use Security::readBody, enforce JSON media type and
     * reject queries/alternate methods/routes. This port is exclusively PUT to $route.
     * Account identity is always server-derived. Limits include authorized replays.
     * RequestRejected and storage exceptions propagate to Security::problem at T044;
     * do not serialize exceptions or log raw SQL/request/body/credential values.
     */
    public function write(string $peerAddress, array $fields, string $rawBody): SaveWriteResult
    {
        $admission = $this->access->run(fn () => $this->admit($peerAddress, $fields, $rawBody));
        if ($admission instanceof SaveWriteResult) { return $admission; }
        [$prior, $key, $mode, $confirmation, $reviewedRevision, $fingerprint, $clientGeneration] = $admission;
        $this->observe('admitted');
        // Initial lookup is itself under CURRENT authorization, not just the admission snapshot.
        $replay = $this->access->run(fn () => $this->database->immediate(fn (PDO $pdo): ?SaveWriteResult =>
            $this->sessions->within($pdo, $prior, fn (SessionContext $current): ?SaveWriteResult =>
                $this->receipt($pdo, $current->accountId, $key, $fingerprint, $this->now(), $clientGeneration))));
        if ($replay !== null) { return $replay; }

        // Expensive parsing/schema/semantic work occurs only here, outside the write lock.
        $input = json_decode($rawBody);
        $parts = null;
        $image = $rawBody;
        $missingParts = false;
        if ($this->campaignWrites && isset($input->parts) && count((array)$input) === 1) {
            $manifest = $input->parts;
            if (is_int($manifest->bytes ?? null) && is_string($manifest->sha256 ?? null)
                && count((array)$manifest) === 2) {
                try {
                    $parts = new CampaignSaveParts($manifest->bytes, $manifest->sha256);
                    $image = $this->access->run(fn () => $this->database->immediate(fn (PDO $pdo) =>
                        $this->sessions->within($pdo, $prior, fn (SessionContext $current) =>
                            $parts->candidate($pdo, $current->accountId, $reviewedRevision ?? 0))));
                } catch (RequestRejected $error) {
                    if ($error->reason !== 'invalid-request') throw $error;
                    $missingParts = $parts !== null;
                }
            }
        }
        if ($this->wildernessWrites && !$missingParts && ($parts !== null || (is_object($input) && ($input->saveSchemaVersion ?? null) === 3))) {
            $read = WildernessImageReader::readNative($image);
            // A schema-2 campaign assembled from parts is an ordinary campaign write.
            if ($parts === null || $read->validation->code !== 'schema-version') {
                return $this->writeWilderness($prior, $key, $mode, $confirmation, $reviewedRevision, $fingerprint,
                    $clientGeneration, $rawBody, $read->validation, $parts);
            }
        }
        $campaign = $this->campaignWrites && ($parts !== null || ($input->saveSchemaVersion ?? null) === 2);
        $validation = $campaign ? $this->validator->campaignCandidate($image) : $this->validator->validateNewWrite($image);
        $candidate = $validation->candidate();
        // Which purchased levels this image needs: Level 1 progress beyond R03, Level 2 progress beyond C03.
        $needsOwnership = $this->episodePolicy->generation === 1 && $candidate !== null
            ? EpisodeOneSavePolicy::requiredEpisodes($candidate, $campaign) : [];
        $reviewCity = $this->episodePolicy->generation === 1 && $campaign && $reviewedRevision !== null
            && $candidate?->episodeId === 'spec001';
        $verifiedCity = $reviewCity ? $this->verifiedCity($prior, $reviewedRevision, $candidate) : null;
        $this->observe('validated');
        return $this->access->run(fn () => $this->database->immediate(function (PDO $pdo) use ($prior, $key, $mode, $confirmation,
            $reviewedRevision, $fingerprint, $rawBody, $validation, $candidate, $parts, $missingParts, $campaign, $clientGeneration, $needsOwnership,
            $reviewCity, $verifiedCity): SaveWriteResult {
            return $this->sessions->within($pdo, $prior, function (SessionContext $current) use ($pdo,
                $key, $mode, $confirmation, $reviewedRevision, $fingerprint, $rawBody, $validation, $candidate, $parts, $missingParts, $campaign, $clientGeneration, $needsOwnership,
                $reviewCity, $verifiedCity): SaveWriteResult {
                $now = $this->now();
                $account = $current->accountId;
                $replay = $this->receipt($pdo, $account, $key, $fingerprint, $now, $clientGeneration);
                if ($replay !== null) { return $replay; }
                // No provisional error may escape before the two checks immediately above.
                $slot = $this->slot($pdo, $account);
                if ($missingParts) {
                    if (($slot['revision'] ?? null) !== $reviewedRevision) return SaveWriteResult::problem('save-conflict', $slot ? $this->summary($slot) : null);
                    return SaveWriteResult::problem('parts-required');
                }
                if (!$validation->ok) { return SaveWriteResult::problem($validation->code === 'json' ? 'invalid-json' : 'invalid-save'); }
                $sameAdventure = $slot !== null && strcasecmp($slot['adventure_id'], $candidate->adventureId) === 0;
                // Only the committed, reviewed image can authorize keeping locked history.
                // Check the old side too, so removing paid records to look free cannot bypass this.
                if ($reviewCity && $sameAdventure && $slot['schema_version'] === 2 && $this->replaceable($slot)) {
                    if ($slot['revision'] !== $reviewedRevision) return SaveWriteResult::problem('save-conflict', $this->summary($slot));
                    $needsOwnership = array_diff($needsOwnership, [2]);
                    if ($verifiedCity === null || !hash_equals($slot['payload_hash'], $verifiedCity)) $needsOwnership[] = 2;
                }
                foreach ($needsOwnership as $episode) {
                    if (!StripeOrders::ownsEpisode($pdo, $account, $this->episodePolicy->providerMode, $episode)) {
                        return SaveWriteResult::problem('episode-access-required');
                    }
                }
                if ($slot !== null && (!$this->replaceable($slot) || (!$campaign && $slot['schema_version'] === 2))) { return SaveWriteResult::problem('stored-version-unsupported'); }
                $preference = $pdo->prepare('SELECT autosave_enabled FROM preferences WHERE account_id=?');
                $preference->execute([$account]);
                $autosave = $preference->fetchColumn();
                // A write never creates/defaults an account's missing preference row.
                if ($autosave === false) { throw new RequestRejected('unavailable'); }
                if ($mode === 'automatic') {
                    if ($autosave !== 1) { return SaveWriteResult::problem('autosave-disabled'); }
                    if (!$sameAdventure) { return SaveWriteResult::problem('manual-adoption-required'); }
                } elseif ($slot !== null && !$sameAdventure && $confirmation !== 'true') {
                    return SaveWriteResult::problem('replacement-confirmation-required');
                }
                if (($reviewedRevision === null && $slot !== null)
                    || ($reviewedRevision !== null && ($slot === null || $slot['revision'] !== $reviewedRevision))) {
                    return SaveWriteResult::problem('save-conflict', $slot === null ? null : $this->summary($slot));
                }
                if ($slot !== null && $slot['revision'] >= self::MAX_REVISION) { throw new RequestRejected('unavailable'); }
                $revision = $slot === null ? 1 : $slot['revision'] + 1;
                if ($this->campaignWrites) {
                    $known = CityRuns::load($pdo, $account, $candidate->adventureId);
                    if ($campaign) {
                        $claimed = CityRuns::claimed($candidate);
                        // An account-backed v1 adventure has a deterministic unsigned first run.
                        // Only a manual first save or confirmed replacement can import guest history.
                        $expected = $known ?? ($sameAdventure ? CityRuns::initial($candidate->adventureId) : null);
                        if ($expected && !CityRuns::same($claimed, $expected)) return SaveWriteResult::problem('city-conflict');
                        if (!$known) {
                            foreach ([...$claimed->archivedRuns, $claimed->activeRun] as $i=>$run) {
                                CityRuns::append($pdo, $account, $candidate->adventureId, $i+1, $run);
                            }
                        }
                        CityRuns::rememberObservations($pdo, $account, $candidate);
                    } elseif ($known !== null) {
                        return SaveWriteResult::problem('city-conflict');
                    } elseif ($slot !== null && !$sameAdventure && CityRuns::epoch($pdo, $account, $slot['adventure_id']) > 0) {
                        // Signing can leave a v1 slot at its existing revision. A v1-only tab
                        // cannot review the resulting city commitment before replacing it.
                        return SaveWriteResult::problem('stored-version-unsupported');
                    }
                }
                if ($parts !== null) {
                    $parts->publish($pdo, $account, $reviewedRevision ?? 0, $validation, $now);
                } else {
                    $world = !$campaign ? $candidate->world : ($candidate->episodeId === 'spec002'
                        ? $candidate->episodes->spec002->activeRun : $candidate->episodes->spec001);
                    $display = ['revision'=>$revision,'etag'=>'"save-'.$revision.'"','savedAt'=>self::date($now),
                        'adventureId'=>$candidate->adventureId,'episodeId'=>$candidate->episodeId,'roomId'=>$world->roomId,
                        'outcome'=>$world->continueOutcome ?? null,'saveSchemaVersion'=>$candidate->saveSchemaVersion,'contentVersion'=>$candidate->contentVersion];
                    $values = [$revision,$now,$candidate->saveSchemaVersion,$candidate->contentVersion,
                        $candidate->adventureId,$rawBody,hash('sha256',$rawBody),json_encode($display,JSON_THROW_ON_ERROR),$account];
                    if ($slot === null) {
                        $write = $pdo->prepare('INSERT INTO saves(revision,saved_at,schema_version,content_version,adventure_id,payload_json,payload_hash,summary_json,account_id)
                            VALUES(?,?,?,?,?,?,?,?,?)');
                    } else {
                        $clearParts = $this->campaignWrites ? 'part_bytes=NULL,' : '';
                        $write = $pdo->prepare("UPDATE saves SET {$clearParts}revision=?,saved_at=?,schema_version=?,content_version=?,adventure_id=?,payload_json=?,payload_hash=?,summary_json=?
                            WHERE account_id=? AND revision=?");
                        $values[] = $reviewedRevision;
                    }
                    $write->execute($values);
                    if ($write->rowCount() !== 1) throw new RequestRejected('unavailable');
                    if ($this->campaignWrites) $pdo->prepare('DELETE FROM campaign_save_parts WHERE account_id=?')->execute([$account]);
                }
                if ($this->campaignWrites) {
                    $epoch = CityRuns::epoch($pdo,$account,$candidate->adventureId);
                    $pdo->prepare('UPDATE saves SET city_epoch=? WHERE account_id=?')->execute([$epoch,$account]);
                }
                $summary = $this->summary($this->slot($pdo,$account));
                // Delete ONLY this expired key, only as part of a successful new operation.
                $pdo->prepare('DELETE FROM write_receipts WHERE account_id=? AND request_id=? AND expires_at<=?')->execute([$account, $key, $now]);
                // acknowledgement_json is generated metadata by the DB, never supplied payload.
                $pdo->prepare('INSERT INTO write_receipts(account_id,request_id,fingerprint,committed_revision,committed_at,expires_at)
                    VALUES(?,?,?,?,?,?)')->execute([$account, $key, $fingerprint, $revision, $now, $now + self::RECEIPT_SECONDS]);
                return SaveWriteResult::acknowledged($slot === null ? 201 : 200,
                    ['requestId' => $key, 'committedRevision' => $revision, 'committedAt' => self::date($now)], false, $summary);
            });
        })); // Both receipt paths hold the recovery barrier until Database commits/rolls back.
    }


    /** Slot summary text for a three-realm image. The outcome is always null. */
    private static function wildernessSummary(stdClass $c): array
    {
        $room = match ($c->episodeId) {
            'spec001' => $c->episodes->spec001->roomId,
            'spec002' => $c->episodes->spec002->activeRun->roomId,
            'spec007' => $c->episodes->spec007->activeRun->roomId,
        };
        return ['episodeId' => $c->episodeId, 'roomId' => $room, 'outcome' => null];
    }

    /** Read an owner-scoped committed revision under the account lock, then
     * validate away from the writer. The final transaction checks its identity
     * again after receipt lookup. Never derive a previous image from the upload. */
    private function wildernessPermissions(SessionContext $prior, ?int $revision, stdClass $candidate): array
    {
        $stored = $hash = null;
        if ($revision !== null) {
            $bytes = $this->access->run(fn () => $this->database->immediate(fn (PDO $pdo) =>
                $this->sessions->within($pdo, $prior, function (SessionContext $current) use ($pdo, $revision, $candidate): ?string {
                    $account = $current->accountId;
                    $query = $pdo->prepare('SELECT payload_hash, payload_json, part_bytes FROM saves
                        WHERE account_id=? AND revision=? AND adventure_id=? COLLATE NOCASE');
                    $query->execute([$account, $revision, $candidate->adventureId]);
                    $row = $query->fetch();
                    if (!$row) return null;
                    if ($row['part_bytes'] === null) {
                        return hash_equals($row['payload_hash'], hash('sha256', $row['payload_json'])) ? $row['payload_json'] : null;
                    }
                    try {
                        $parts = new CampaignSaveParts($row['part_bytes'], $row['payload_hash']);
                        return $parts->verifiedBytes($pdo, $account, $revision);
                    } catch (RequestRejected) {
                        return null;
                    }
                })));
            if ($bytes !== null) {
                $read = WildernessImageReader::readNative($bytes);
                if ($read->validation->code === 'schema-version') {
                    $old = SaveValidator::readHistorical($bytes);
                    if ($old->migrationBlock === null) $stored = $old->validation->candidate();
                } else {
                    $stored = $read->validation->candidate();
                }
                if ($stored !== null) $hash = hash('sha256', $bytes);
            }
        }
        return ['hash'=>$hash, 'needs'=>WildernessSavePolicy::required($candidate, $stored)];
    }

    /**
     * The three-realm writer. Same admission, receipts, preconditions and replacement
     * rules as the ordinary writer; the lineage rules are WildernessRecords'. Nothing here
     * authorizes a choice: a signed accord or verdict in the image must already be a recorded
     * server decision, or be imported with the whole guest history into an empty or
     * explicitly replaced slot. A v1 or v2 slot is only ever upgraded for the same adventure.
     */
    private function writeWilderness(SessionContext $prior, string $key, string $mode, ?string $confirmation, ?int $reviewedRevision,
        string $fingerprint, ?string $clientGeneration, string $rawBody, SaveValidationResult $validation, ?CampaignSaveParts $parts): SaveWriteResult
    {
        $candidate = $validation->ok ? $validation->candidate() : null;
        if ($candidate !== null && !($candidate->episodes->spec007->activeRun ?? null)) $candidate = null;
        $needs = $this->episodePolicy->generation === 1 && $candidate !== null ? $this->wildernessPermissions($prior, $reviewedRevision, $candidate) : null;
        $this->observe('validated');
        try {
            return $this->wildernessTransaction($prior, $key, $mode, $confirmation, $reviewedRevision, $fingerprint,
                $clientGeneration, $rawBody, $validation, $candidate, $parts, $needs);
        } catch (WildernessConflict) {
            return SaveWriteResult::problem('wilderness-conflict');
        }
    }

    private function wildernessTransaction(SessionContext $prior, string $key, string $mode, ?string $confirmation, ?int $reviewedRevision,
        string $fingerprint, ?string $clientGeneration, string $rawBody, SaveValidationResult $validation, ?stdClass $candidate,
        ?CampaignSaveParts $parts, ?array $needs): SaveWriteResult
    {
        return $this->access->run(fn () => $this->database->immediate(fn (PDO $pdo): SaveWriteResult =>
            $this->sessions->within($pdo, $prior, function (SessionContext $current) use ($pdo, $key, $mode, $confirmation,
                $reviewedRevision, $fingerprint, $clientGeneration, $rawBody, $validation, $candidate, $parts, $needs): SaveWriteResult {
                $now = $this->now();
                $account = $current->accountId;
                $replay = $this->receipt($pdo, $account, $key, $fingerprint, $now, $clientGeneration);
                if ($replay !== null) { return $replay; }
                $query = $pdo->prepare('SELECT * FROM saves WHERE account_id=?');
                $query->execute([$account]);
                $row = $query->fetch() ?: null;
                $slot = $row === null ? null : $this->slot($pdo, $account);
                if (!$validation->ok && $validation->code === 'json') { return SaveWriteResult::problem('invalid-json'); }
                if ($candidate === null) { return SaveWriteResult::problem('invalid-save'); }
                $storedV3 = $row !== null && $row['schema_version'] === 3 && $row['content_version'] === '3.0.0';
                if ($row !== null && !$storedV3 && !$this->replaceable($row)) { return SaveWriteResult::problem('stored-version-unsupported'); }
                $adventure = $candidate->adventureId;
                $same = $row !== null && strcasecmp($row['adventure_id'], $adventure) === 0;
                if ($needs !== null && $same) {
                    if ($row['revision'] !== $reviewedRevision) return SaveWriteResult::problem('save-conflict', $this->summary($slot));
                    if ($needs['hash'] === null || !hash_equals($row['payload_hash'], $needs['hash'])) {
                        return SaveWriteResult::problem('stored-version-unsupported');
                    }
                }
                foreach ($needs['needs'] ?? [] as $episode) {
                    if (!StripeOrders::ownsEpisode($pdo, $account, $this->episodePolicy->providerMode, $episode)) {
                        return SaveWriteResult::problem('episode-access-required');
                    }
                }
                $preference = $pdo->prepare('SELECT autosave_enabled FROM preferences WHERE account_id=?');
                $preference->execute([$account]);
                $autosave = $preference->fetchColumn();
                if ($autosave === false) { throw new RequestRejected('unavailable'); }
                if ($mode === 'automatic') {
                    if ($autosave !== 1) { return SaveWriteResult::problem('autosave-disabled'); }
                    // An upgrade of a v1 or v2 slot is the player's own manual Save, never a background write.
                    if (!$same || !$storedV3) { return SaveWriteResult::problem('manual-adoption-required'); }
                } elseif ($row !== null && !$same && $confirmation !== 'true') {
                    return SaveWriteResult::problem('replacement-confirmation-required');
                }
                if (($reviewedRevision === null && $row !== null)
                    || ($reviewedRevision !== null && ($row === null || $row['revision'] !== $reviewedRevision))) {
                    return SaveWriteResult::problem('save-conflict', $slot === null ? null : $this->summary($slot));
                }
                if ($row !== null && $row['revision'] >= self::MAX_REVISION) { throw new RequestRejected('unavailable'); }
                $revision = $row === null ? 1 : $row['revision'] + 1;
                $claimed = CityRuns::claimed($candidate);
                $known = CityRuns::load($pdo, $account, $adventure);
                $segments = $pdo->prepare('SELECT 1 FROM wilderness_segments WHERE account_id=? AND adventure_id=? LIMIT 1');
                $segments->execute([$account, $adventure]);
                $recorded = $segments->fetchColumn() !== false;
                if ($row !== null && !$same) {
                    // A different adventure replaces the slot only from a fully reconciled one, and never
                    // over an adventure this owner already has lineage for.
                    $old = $row['adventure_id'];
                    $oldWilderness = $storedV3 ? WildernessRecords::epoch($pdo, $account, $old) : 0;
                    if (($row['city_epoch'] ?? 0) !== CityRuns::epoch($pdo, $account, $old)
                        || ($storedV3 && $row['wilderness_epoch'] !== $oldWilderness)
                        || $known !== null || $recorded) {
                        return SaveWriteResult::problem('save-conflict', $this->summary($slot));
                    }
                }
                if ($same && $storedV3) {
                    // An update. History must already match the server's record, point by point.
                    if ($known === null || !CityRuns::same($claimed, $known)) { return SaveWriteResult::problem('city-conflict'); }
                    // A conflict throws out of the transaction, so even a partial observation update rolls back.
                    WildernessRecords::check($pdo, $account, $candidate);
                    WildernessRecords::observations($pdo, $account, $candidate);
                    CityRuns::rememberObservations($pdo, $account, $candidate);
                } else {
                    // Import: a first save, an upgrade of the same v1 or v2 adventure, or a confirmed replacement.
                    if ($recorded) { return SaveWriteResult::problem('wilderness-conflict'); }
                    $expected = $known ?? ($same ? CityRuns::initial($adventure) : null);
                    if ($expected !== null && !CityRuns::same($claimed, $expected)) { return SaveWriteResult::problem('city-conflict'); }
                    if ($known === null) {
                        foreach ([...$claimed->archivedRuns, $claimed->activeRun] as $i => $run) {
                            CityRuns::append($pdo, $account, $adventure, $i + 1, $run);
                        }
                    }
                    CityRuns::rememberObservations($pdo, $account, $candidate);
                    foreach (WildernessRecords::segments($candidate) as $i => [$run, $segment]) {
                        WildernessRecords::append($pdo, $account, $adventure, $i + 1, $run, $segment);
                    }
                }
                $summary = self::wildernessSummary($candidate);
                $digest = hash('sha256', $rawBody);
                if ($parts !== null) {
                    $parts->publish($pdo, $account, $reviewedRevision ?? 0, $validation, $now, 3, '3.0.0', $summary);
                    $digest = $parts->sha256;
                } else {
                    $values = [$revision, $now, $adventure, $rawBody, $digest, json_encode($summary, JSON_THROW_ON_ERROR), $account];
                    if ($row === null) {
                        $write = $pdo->prepare("INSERT INTO saves(revision,saved_at,schema_version,content_version,adventure_id,payload_json,payload_hash,summary_json,account_id)
                            VALUES(?,?,3,'3.0.0',?,?,?,?,?)");
                    } else {
                        $write = $pdo->prepare("UPDATE saves SET part_bytes=NULL,revision=?,saved_at=?,schema_version=3,content_version='3.0.0',adventure_id=?,payload_json=?,payload_hash=?,summary_json=?
                            WHERE account_id=? AND revision=?");
                        $values[] = $reviewedRevision;
                    }
                    $write->execute($values);
                    if ($write->rowCount() !== 1) throw new RequestRejected('unavailable');
                    $pdo->prepare('DELETE FROM campaign_save_parts WHERE account_id=?')->execute([$account]);
                }
                $pdo->prepare('UPDATE saves SET city_epoch=? WHERE account_id=?')
                    ->execute([CityRuns::epoch($pdo, $account, $adventure), $account]);
                WildernessRecords::attach($pdo, $account, $candidate, $revision, $digest);
                $out = $this->summary($this->slot($pdo, $account));
                $pdo->prepare('DELETE FROM write_receipts WHERE account_id=? AND request_id=? AND expires_at<=?')->execute([$account, $key, $now]);
                $pdo->prepare('INSERT INTO write_receipts(account_id,request_id,fingerprint,committed_revision,committed_at,expires_at)
                    VALUES(?,?,?,?,?,?)')->execute([$account, $key, $fingerprint, $revision, $now, $now + self::RECEIPT_SECONDS]);
                return SaveWriteResult::acknowledged($row === null ? 201 : 200,
                    ['requestId' => $key, 'committedRevision' => $revision, 'committedAt' => self::date($now)], false, $out);
            })));
    }

    /** A provisional digest only. Reauthorize and recheck receipts, slot, grants and
     * signed runs in the final transaction. Never compare against a staged upload. */
    private function verifiedCity(SessionContext $prior, int $revision, stdClass $candidate): ?string
    {
        $bytes = $this->access->run(fn () => $this->database->immediate(fn (PDO $pdo) =>
            $this->sessions->within($pdo, $prior, function (SessionContext $current) use ($pdo, $revision, $candidate): ?string {
                $account = $current->accountId;
                // Owners can authorize changes directly in the final transaction.
                if (StripeOrders::ownsEpisode($pdo, $account, $this->episodePolicy->providerMode, 2)) return null;
                $query = $pdo->prepare('SELECT payload_hash,payload_json,part_bytes FROM saves WHERE account_id=?
                    AND revision=? AND schema_version=2 AND content_version=? AND adventure_id=? COLLATE NOCASE');
                $query->execute([$account, $revision, $candidate->contentVersion, $candidate->adventureId]);
                $row = $query->fetch();
                if (!$row) return null;
                if ($row['part_bytes'] === null) {
                    return hash_equals($row['payload_hash'], hash('sha256', $row['payload_json'])) ? $row['payload_json'] : null;
                }
                try {
                    $parts = new CampaignSaveParts($row['part_bytes'], $row['payload_hash']);
                    return $parts->verifiedBytes($pdo, $account, $revision);
                } catch (RequestRejected) {
                    return null;
                }
            })));
        if ($bytes === null) return null;
        $stored = $this->validator->campaignCandidate($bytes)->candidate();
        return $stored && EpisodeOneSavePolicy::mayKeepCity($stored, $candidate) ? hash('sha256', $bytes) : null;
    }

    /** Admission owns only short DB work under the external barrier, never validation. */
    private function admit(string $peerAddress, array $fields, string $rawBody): array|SaveWriteResult
    {
        $headers = Security::headers($fields);
        $prior = $this->security->mutation($headers, $this->sessions);
        if (strlen($rawBody) > SaveValidator::MAX_BYTES) { throw new RequestRejected('body-too-large'); }
        $key = $headers['idempotency-key'] ?? '';
        $mode = $headers['x-save-mode'] ?? '';
        $confirmation = $headers['x-confirm-adventure-replacement'] ?? null;
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iD', $key)
            || !in_array($mode, ['manual', 'automatic'], true) || ($confirmation !== null && $confirmation !== 'true')) {
            throw new RequestRejected('invalid-request');
        }
        $match = $headers['if-match'] ?? null;
        $none = $headers['if-none-match'] ?? null;
        if ($match !== null && $none !== null) { throw new RequestRejected('invalid-request'); }
        if ($match === null && $none === null) { return SaveWriteResult::problem('precondition-required'); }
        $reviewedRevision = null;
        if ($none !== null) {
            if ($none !== '*') { throw new RequestRejected('invalid-request'); }
        } else {
            if (!preg_match('/^"save-([1-9][0-9]{0,15})"$/D', $match, $capture)
                || strlen($capture[1]) > 16 || (strlen($capture[1]) === 16 && strcmp($capture[1], (string) self::MAX_REVISION) > 0)) {
                throw new RequestRejected('invalid-request');
            }
            $reviewedRevision = (int) $capture[1];
        }
        $this->security->limit('save', $prior, $peerAddress);
        $fingerprint = self::fingerprint('PUT', $this->route, $mode, $confirmation,
            $none === null ? 'if-match' : 'if-none-match', $match ?? $none, $rawBody);
        // Preserve issued v1 fingerprints. Each generation has its own operation identity.
        $clientGeneration = $headers['x-save-launch-generation'] ?? null;
        if ($clientGeneration === '1') $fingerprint = hash('sha256', 'NetworkQuest/web-episode-1/save/1:'.$fingerprint);
        return [$prior, $key, $mode, $confirmation, $reviewedRevision, $fingerprint, $clientGeneration];
    }

    /**
     * Versioned, length-delimited bytes: no separator ambiguity or JSON normalization.
     * Cookie/CSRF, request key and server-generated time are NOT operation semantics.
     * Keys are opaque case-sensitive UUID spellings (SQLite BINARY); no key normalization.
     * Adventure UUID identity compares case-insensitively, with original text stored/returned.
     */
    public static function fingerprint(string $method, string $path, string $mode, ?string $confirmation,
        string $conditionName, string $condition, string $rawBody): string
    {
        $hash = hash_init('sha256');
        foreach (['NetworkQuest/save-fingerprint/v1', $method, $path, $mode, $confirmation ?? '', $conditionName, $condition, $rawBody] as $part) {
            hash_update($hash, pack('N', strlen($part)) . $part);
        }
        return hash_final($hash);
    }

    private function receipt(PDO $pdo, string $account, string $key, string $fingerprint, int $now, ?string $clientGeneration): ?SaveWriteResult
    {
        $this->episodePolicy->checkRequest($pdo, $clientGeneration);
        $query = $pdo->prepare('SELECT fingerprint,acknowledgement_json FROM write_receipts WHERE account_id=? AND request_id=? AND expires_at>?');
        $query->execute([$account, $key, $now]);
        $receipt = $query->fetch();
        if ($receipt === false) { return null; }
        if (!hash_equals($receipt['fingerprint'], $fingerprint)) { return SaveWriteResult::problem('idempotency-conflict'); }
        $slot = $this->slot($pdo, $account);
        if ($slot === null) { throw new RequestRejected('unavailable'); }
        return SaveWriteResult::acknowledged(200, json_decode($receipt['acknowledgement_json'], true, 8, JSON_THROW_ON_ERROR), true, $this->summary($slot));
    }

    private function slot(PDO $pdo, string $account): ?array
    {
        // No snapshot parsing/copying under the lock, even on a replay of unknown stored content.
        $query = $pdo->prepare('SELECT revision,saved_at,schema_version,content_version,adventure_id,summary_json,payload_hash FROM saves WHERE account_id=?');
        $query->execute([$account]);
        $slot = $query->fetch();
        return $slot === false ? null : $slot;
    }

    private function summary(array $slot): array
    {
        $summary = json_decode($slot['summary_json'], true, 8, JSON_THROW_ON_ERROR);
        if (!is_array($summary) || !is_string($summary['episodeId'] ?? null) || mb_strlen($summary['episodeId']) > 32
            || !is_string($summary['roomId'] ?? null) || mb_strlen($summary['roomId']) > 64
            || !array_key_exists('outcome', $summary) || !in_array($summary['outcome'], [null, 'E01', 'E02'], true)) {
            throw new RequestRejected('unavailable');
        }
        // Fixed public projection; server columns own current revision/version, not old
        // acknowledgement metadata or duplicated fields in the stored display summary.
        return ['revision' => $slot['revision'], 'etag' => '"save-' . $slot['revision'] . '"',
            'savedAt' => self::date($slot['saved_at']), 'adventureId' => $slot['adventure_id'],
            'episodeId' => $summary['episodeId'], 'roomId' => $summary['roomId'], 'outcome' => $summary['outcome'],
            'saveSchemaVersion' => $slot['schema_version'], 'contentVersion' => $slot['content_version']];
    }

    /** Inside the owning transaction, after the city operation's receipt lookup.
     * Accept only slot versions this service can interpret, including historical v1. */
    public function readableCityAdventure(PDO $pdo, string $account, ?string $reviewed = null): ?string
    {
        $slot = $this->slot($pdo, $account);
        if (!$this->campaignWrites || !$slot) return null;
        // A newer client may record a city decision alongside a parked
        // expedition. Never extend the v1/v2 writer's replacement policy.
        if ($slot['schema_version'] === 3) {
            return $this->wildernessWrites && $slot['content_version'] === '3.0.0'
                && $reviewed === '"save-'.$slot['revision'].'"' ? $slot['adventure_id'] : null;
        }
        return $reviewed === null && $this->replaceable($slot) ? $slot['adventure_id'] : null;
    }

    private function replaceable(array $slot): bool
    {
        foreach ($this->replaceableVersions as $version) {
            if ($version['saveSchemaVersion'] === $slot['schema_version'] && $version['contentVersion'] === $slot['content_version']) { return true; }
        }
        return false;
    }

    private function observe(string $phase): void
    {
        if ($this->database->connection()->inTransaction()) { throw new LogicException('Save phases must be outside transactions.'); }
        if ($this->phaseObserver !== null) { ($this->phaseObserver)($phase); }
    }

    private function now(): int
    {
        $now = ($this->clock)();
        if (!is_int($now) || $now < 0 || $now > 253401695999) { throw new LogicException('Save clock is outside supported UTC bounds.'); }
        return $now;
    }

    private static function date(int $seconds): string { return gmdate('Y-m-d\TH:i:s\Z', $seconds); }
}
