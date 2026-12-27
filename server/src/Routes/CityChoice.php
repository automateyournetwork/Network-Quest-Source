<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest\Routes;

use NetworkQuest\{AccountAccess, CampaignChoicePolicy, CampaignSaveParts, CityRuns, Database, RequestRejected, SaveRepository, SaveValidator, Security, SessionContext, Sessions, StripeOrders};
use Opis\JsonSchema\Helper;
use PDO;
use stdClass;
use Throwable;

/** A confirmed city operation binds only a decision or successor run. */
final readonly class CityChoice
{
    public function __construct(
        private Database $database,
        private Sessions $sessions,
        private Security $security,
        private AccountAccess $accounts,
        private SaveValidator $validator,
        private SaveRepository $saves,
    ) {}

    public function handle(string $method, string $route, string $query, array $fields, mixed $body, string $peer): array
    {
        try {
            $headers = Security::headers($fields);
            if ($method !== 'POST' || $route !== '/city/choice' || $query !== ''
                || !preg_match('~^application/json(?:;\s*charset=utf-8)?$~iD', $headers['content-type'] ?? '')) {
                throw new RequestRejected('invalid-request');
            }
            $raw = Security::readBody($body, $headers, SaveValidator::MAX_BYTES);
            $prior = $this->accounts->run(function () use ($headers, $peer) {
                $session = $this->security->mutation($headers, $this->sessions);
                $this->security->limit('save', $session, $peer);
                return $session;
            });
            $key = $headers['idempotency-key'] ?? '';
            if (!preg_match('/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iD', $key)) {
                throw new RequestRejected('invalid-request');
            }
            $hash = hash('sha256', $raw);
            $transaction = fn ($work) => $this->accounts->run(fn () => $this->database->immediate(
                fn (PDO $db) => $this->sessions->within($db, $prior, fn (SessionContext $current) => $work($db, $current->accountId))
            ));
            $lookup = fn ($db, $account) => $this->receipt($db, $account, $key, $hash);
            $result = $transaction($lookup);
            if ($result === null) {
                $command = json_decode($raw);
                $action = $command->action ?? null;
                // The provisional proof can fail. Recheck the receipt before returning any rejection.
                $proof = null;
                if (is_string($command->proof ?? null)) {
                    if ($action === 'IC-B2' && is_string($command->dispatchId ?? null) && count((array)$command) === 3) {
                        $proof = $this->validator->verdictProjection($command->proof);
                    } elseif (count((array)$command) === 2 && in_array($action, ['IC-B1', 'IC-B2'], true)) {
                        $proof = $this->validator->campaignCandidate($command->proof)->candidate();
                    }
                }
                $result = $transaction(fn ($db, $account) => $lookup($db, $account)
                    ?? $this->commit($db, $account, $key, $hash, $command, $proof, $headers['if-match'] ?? null));
            }
            $response = Security::problem(new RequestRejected('invalid-request'));
            $response['status'] = 200;
            $response['body'] = json_encode($result, JSON_THROW_ON_ERROR);
            return $response;
        } catch (Throwable $error) {
            return Security::problem($error);
        }
    }

    private function commit(PDO $db, string $account, string $key, string $hash, mixed $command,
        ?stdClass $proof, ?string $reviewed): array
    {
        $action = $command->action ?? null;
        // Dispatch and verdict signatures (and replaying the city) are Level 2 content beyond the free rooms.
        $policy = $this->saves->episodePolicy;
        if ($policy->generation === 1 && !StripeOrders::ownsEpisode($db, $account, $policy->providerMode, 2)) {
            throw new RequestRejected('forbidden');
        }
        if ($action === 'replay') {
            if (!self::validReplay($command)) throw new RequestRejected('invalid-choice');
            $adventureId = $command->adventureId;
            $runId = $command->runId;
        } else {
            if ($proof === null || $proof->episodeId !== 'spec002' || $proof->episodes->spec002->archivedRuns !== []) {
                throw new RequestRejected('invalid-choice');
            }
            $adventureId = $proof->adventureId;
            $runId = $proof->episodes->spec002->activeRun->runId;
        }

        $adventure = $this->saves->readableCityAdventure($db, $account, $reviewed);
        if (!$adventure || strcasecmp($adventure, $adventureId) !== 0) throw new RequestRejected('city-conflict');
        $known = CityRuns::load($db, $account, $adventure);
        $authority = $known ?? CityRuns::initial($adventure);
        if (strcasecmp($authority->activeRun->runId, $runId) !== 0) throw new RequestRejected('city-conflict');
        foreach ([...$authority->archivedRuns, $authority->activeRun] as $run) {
            foreach ($run->choices as $signature) {
                if ($signature && strcasecmp($signature->operationId, $key) === 0) throw new RequestRejected('city-conflict');
            }
        }

        $next = null;
        if ($action === 'replay') {
            self::checkReplayReview($command, $authority->activeRun->choices);
            $next = self::newRunId();
            CityRuns::append($db, $account, $adventure, count($authority->archivedRuns) + 2, CityRuns::initial($next)->activeRun);
        } else {
            $run = $proof->episodes->spec002->activeRun;
            if (isset($command->dispatchId)) {
                $dispatch = $authority->activeRun->choices->{'IC-B1'};
                if (!$dispatch || strcasecmp($dispatch->operationId, $command->dispatchId) !== 0) throw new RequestRejected('city-conflict');
                if (!$this->validator->bindRecordedDispatch($proof, $dispatch)) throw new RequestRejected('invalid-choice');
            }
            $signature = self::checkSignature($run, $authority, $action, $key);
            if (CityRuns::citesIneligibleObservation($db, $account, $adventure, $runId, $signature->evidenceIds)) throw new RequestRejected('invalid-choice');
            self::checkSavedProof($db, $account, $run, $signature);
            if (!$known) CityRuns::append($db, $account, $adventure, 1, $authority->activeRun);
            $column = $action === 'IC-B1' ? 'dispatch' : 'verdict';
            $update = $db->prepare("UPDATE city_runs SET $column=? WHERE account_id=? AND adventure_id=? AND run_id=? AND $column IS NULL");
            $update->execute([json_encode($signature, JSON_THROW_ON_ERROR), $account, $adventure, $runId]);
            if ($update->rowCount() !== 1) throw new RequestRejected('city-conflict');
        }
        $receipt = ['operationId'=>$key, 'adventureId'=>$adventure, 'runId'=>$runId, 'action'=>$action, 'nextRunId'=>$next];
        $stored = $receipt;
        if ($action !== 'replay') {
            // Retain only the evidence cited by this signature.
            // This never captures the player's inventory, personal notes or an encounter checkpoint.
            $ids = array_fill_keys(array_map('strtolower', $signature->evidenceIds), true);
            $stored['proof'] = ['evidence'=>array_values(array_filter(
                $run->journal->evidence, static fn ($reading) => isset($ids[strtolower($reading->id)])))];
        }
        $db->prepare('INSERT INTO city_operations(account_id,operation_id,fingerprint,receipt) VALUES(?,?,?,?)')
            ->execute([$account, $key, $hash, json_encode($stored, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
        return $receipt + ['current'=>true];
    }

    private static function validReplay(stdClass $command): bool
    {
        return count((array)$command) === 8 && ($command->episodeId ?? null) === 'spec002'
            && is_string($command->adventureId ?? null) && is_string($command->runId ?? null)
            && is_string($command->roomId ?? null) && preg_match('/^spec002:C(0[1-9]|1[0-2])$/D', $command->roomId)
            && in_array($command->safeState ?? null, ['stable-exploration', 'safe-continue', 'safe-preparation'], true)
            && is_string($command->dispatchId ?? null) && property_exists($command, 'verdictId')
            && ($command->verdictId === null || is_string($command->verdictId));
    }

    private static function checkReplayReview(stdClass $command, stdClass $choices): void
    {
        $dispatch = $choices->{'IC-B1'};
        $verdict = $choices->{'IC-B2'};
        if (!$dispatch || strcasecmp($dispatch->operationId, $command->dispatchId) !== 0
            || (($verdict === null) !== ($command->verdictId === null))
            || ($verdict && strcasecmp($verdict->operationId, $command->verdictId) !== 0)
            || (!$verdict && $command->safeState === 'safe-continue')) {
            throw new RequestRejected('city-conflict');
        }
    }

    /** The shared policy already checked the cited case, observer, step, controls and attempt. */
    private static function checkSignature(stdClass $run, stdClass $authority, string $point, string $key): stdClass
    {
        $other = $point === 'IC-B1' ? 'IC-B2' : 'IC-B1';
        $record = $authority->activeRun->choices;
        if ($record->$point !== null || !CampaignChoicePolicy::sameSignature($record->$other, $run->choices->$other, $other === 'IC-B2')) {
            throw new RequestRejected('city-conflict');
        }
        $signature = $run->choices->$point;
        $verdict = $point === 'IC-B2';
        if (!$signature || strcasecmp($signature->operationId, $key) !== 0 || $signature->warningVersion !== '1.0.0'
            || (int)$signature->attempt !== (int)$run->attempt || $run->roomId !== ($verdict ? 'spec002:C11' : 'spec002:C09')
            || array_diff(['spec002:O01','spec002:O02','spec002:O03','spec002:O04','spec002:O05'], $run->completedObjectiveIds)
            || ($verdict && ($signature->caveatIds !== ($signature->option === 'IC-E2' ? ['spec002:FACT-unavailable-span'] : [])
                || ($signature->option === 'IC-E3' && $signature->repair !== null)))
            || $run->safeState === 'safe-continue') {
            throw new RequestRejected('invalid-choice');
        }
        $refs = array_map('strtolower', $signature->evidenceIds);
        foreach ($run->journal->evidence as $e) {
            if (!in_array(strtolower($e->id), $refs, true)) continue;
            if ($e->stale || $e->staleReason !== null || (int)$e->configurationRevision !== (int)$run->configurationRevision
                || ($verdict && $signature->option !== 'IC-E3' && $e->stepId === 'gateway-return'
                    && ($e->fields->repair ?? null) !== $signature->repair)) {
                throw new RequestRejected('invalid-choice');
            }
        }
        foreach ($authority->archivedRuns as $retired) {
            foreach ($retired->choices as $old) {
                if ($old && array_intersect($refs, array_map('strtolower', $old->evidenceIds))) throw new RequestRejected('invalid-choice');
            }
        }
        return $signature;
    }

    /** A newer save can retire an observation while its warning is open in another tab.
     * Read the committed owner image inside the same transaction as the signature. */
    private static function checkSavedProof(PDO $db, string $account, stdClass $run, stdClass $signature): void
    {
        $query = $db->prepare('SELECT revision, schema_version, payload_hash, payload_json, part_bytes FROM saves WHERE account_id=?');
        $query->execute([$account]);
        $slot = $query->fetch(PDO::FETCH_ASSOC);
        if ($slot['schema_version'] === 1) return; // An Underworld slot has no recorded city observations.
        $bytes = $slot['payload_json'];
        if ($slot['schema_version'] === 3) {
            // Only reachable on the explicitly enabled writer with a matching
            // revision. Verify large histories in bounded windows.
            $bytes = \NetworkQuest\WildernessReference::forDecision($db, $account, $slot['revision'], $slot['payload_hash']);
        } elseif ($slot['schema_version'] !== 2) {
            throw new RequestRejected('unavailable');
        } elseif ($slot['part_bytes'] !== null) {
            $parts = new CampaignSaveParts($slot['part_bytes'], $slot['payload_hash']);
            try {
                $bytes = $parts->verifiedBytes($db, $account, $slot['revision']);
            } catch (RequestRejected) {
                throw new RequestRejected('unavailable');
            }
        } elseif (!hash_equals($slot['payload_hash'], hash('sha256', $bytes))) {
            throw new RequestRejected('unavailable');
        }
        // Exclude retired journals and Underworld history from PHP object allocation.
        $extract = $db->prepare("SELECT json_extract(?, '$.episodes.spec002.activeRun')");
        $extract->execute([$bytes]);
        $saved = json_decode($extract->fetchColumn(), flags: JSON_THROW_ON_ERROR);
        if (strcasecmp($saved->runId, $run->runId) !== 0) return; // The slot still describes a retired run.
        if ($saved->attempt > $run->attempt || ((int)$saved->attempt === (int)$run->attempt && $saved->roomId === $run->roomId
            && $saved->configurationRevision > $run->configurationRevision)) {
            throw new RequestRejected('invalid-choice');
        }
        $cited = array_fill_keys(array_map('strtolower', $signature->evidenceIds), null);
        foreach ($run->journal->evidence as $reading) {
            $id = strtolower($reading->id);
            if (array_key_exists($id, $cited)) $cited[$id] = $reading;
        }
        foreach ($saved->journal->evidence as $reading) {
            $submitted = $cited[strtolower($reading->id)] ?? null;
            if (!$submitted) continue; // Only the new signature’s cited observations establish this decision.
            $reading->id = $submitted->id; // UUID spelling does not alter the observation.
            if ($reading->stale || $reading->staleReason !== null || !Helper::equals($reading, $submitted)) {
                throw new RequestRejected('invalid-choice');
            }
        }
    }

    private function receipt(PDO $db, string $account, string $key, string $hash): ?array
    {
        $query = $db->prepare('SELECT fingerprint,receipt FROM city_operations WHERE account_id=? AND operation_id=?');
        $query->execute([$account, $key]);
        if (!($row = $query->fetch())) return null;
        if (!hash_equals($hash, $row['fingerprint'])) throw new RequestRejected('city-conflict');
        $receipt = json_decode($row['receipt'], true, flags: JSON_THROW_ON_ERROR);
        $query = $db->prepare('SELECT r.run_id FROM city_runs r JOIN saves s ON r.account_id=s.account_id AND r.adventure_id=s.adventure_id
            WHERE r.account_id=? AND r.adventure_id=? ORDER BY generation DESC LIMIT 1');
        $query->execute([$account, $receipt['adventureId']]);
        unset($receipt['proof']);
        return $receipt + ['current'=>strcasecmp((string)$query->fetchColumn(), $receipt['nextRunId'] ?? $receipt['runId']) === 0];
    }

    private static function newRunId(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 15) | 64);
        $bytes[8] = chr((ord($bytes[8]) & 63) | 128);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
