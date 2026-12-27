<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

/** Resolve existing dispatches against the earlier record as it stood at
 * each verdict. Travel today is separate from provenance of a past visit. */
final class WildernessOrigins
{
    private array $sources = [];
    private array $ids = [];

    public static function project(stdClass $image, int $limit): ?stdClass
    {
        $ledger = $image->episodes->spec007;
        $old = array_column([...$image->player->recruits, ...$image->episodes->spec002->activeRun->recruits], 'characterId');
        $new = array_column($ledger->collection->recruits, 'characterId');
        $party = $image->player->activeAllyIds;
        if (count($party) > $limit || array_diff($party, $old, $new)) return null;
        $copy = clone $image;
        $copy->saveSchemaVersion = 2;
        $copy->contentVersion = '2.0.0';
        $copy->episodeId = $ledger->earlierEpisodeId;
        $copy->episodes = clone $image->episodes;
        unset($copy->episodes->spec007);
        $copy->player = clone $image->player;
        $copy->player->activeAllyIds = array_values(array_intersect($party, $old));
        $copy->outcomeHistory = array_values(array_filter($image->outcomeHistory, static fn ($e) => $e->episodeId !== 'spec007'));
        return $copy;
    }

    /** JSON object order is irrelevant. List order and scalar types are exact. */
    public static function matches(mixed $value, mixed $expected): bool
    {
        if ($expected instanceof stdClass) {
            if (!$value instanceof stdClass || count((array)$value) !== count((array)$expected)) return false;
            foreach ($expected as $key => $part) {
                if (!property_exists($value, $key) || !self::matches($value->$key, $part)) return false;
            }
            return true;
        }
        if (is_array($expected)) {
            if (!is_array($value) || count($value) !== count($expected)) return false;
            foreach ($expected as $i => $part) if (!self::matches($value[$i], $part)) return false;
            return true;
        }
        return $value === $expected;
    }

    public static function pristine(stdClass $earlier, stdClass $direct): bool
    {
        $shell = clone $earlier->episodes->spec002->activeRun;
        if (strcasecmp($shell->runId, $earlier->adventureId) !== 0) return false;
        unset($shell->runId);
        return $earlier->episodeId === $direct->earlierEpisodeId && $earlier->episodes->spec001->roomId === $direct->roomId
            && SaveValidator::pristineUnderworld($earlier) && $earlier->episodes->spec001->configurationRevision === 0
            && !$earlier->episodes->spec002->archivedRuns && self::matches($shell, $direct->cityShell);
    }

    /** All earlier aliases are reserved, without imposing a new uniqueness
     * requirement on them. Every new identity must be globally distinct. */
    public function reserve(string $id): bool
    {
        $key = strtolower($id);
        if (isset($this->ids[$key])) return false;
        $this->ids[$key] = true;
        return true;
    }

    public function __construct(stdClass $image, stdClass $entry, stdClass $city)
    {
        $this->reserve($image->adventureId);
        $this->reserve($image->episodes->spec001->attemptId);
        foreach ($image->notebook->hypotheses as $h) $this->reserve($h->id);
        foreach ($image->notebook->measurements as $m) {
            $this->reserve($m->id);
            $this->reserve($m->attemptId);
        }
        $outcomes = [];
        foreach ($image->outcomeHistory as $i => $event) {
            if ($event->episodeId === 'spec001') {
                $this->reserve($event->event->id);
                $this->reserve($event->event->attemptId);
            }
            if ($event->episodeId === 'spec002') $outcomes[strtolower($event->operationId)] = $i;
        }

        $ledger = $image->episodes->spec002;
        $latest = null;
        foreach ([...$ledger->archivedRuns, $ledger->activeRun] as $run) {
            $this->reserve($run->runId);
            foreach ($run->choices as $choice) if ($choice) $this->reserve($choice->operationId);
            foreach ($run->journal->hypotheses as $h) $this->reserve($h->id);
            foreach ($run->journal->evidence as $row) $this->reserve($row->id);
            $verdict = $run->choices->{'IC-B2'};
            if (!$verdict) continue;
            $key = strtolower($verdict->operationId);
            $slip = self::slip($run, $verdict, $city);
            if (!$slip || !isset($outcomes[$key])) continue;
            if ($verdict->option === $entry->archive->shutdown) {
                if ($latest) {
                    $this->sources[$key] = [$outcomes[$key], (object)($latest + [
                        'kind' => 'dead-letter', 'shutdownRunId' => $run->runId, 'shutdownVerdictId' => $verdict->operationId,
                    ])];
                }
                continue;
            }
            $lead = self::receipt($run, $verdict, $slip, $entry->service);
            $source = ['sourceRunId' => $run->runId, 'verdictId' => $verdict->operationId, 'leadId' => $lead?->id];
            $latest = $source + ['letter' => $lead ? $entry->archive->survivingLead : $entry->archive->absentLead];
            if (!$lead) continue;
            if ($run === $ledger->activeRun && ($lead->attempt > $run->attempt
                || !in_array($entry->service->objectiveId, $run->completedObjectiveIds, true))) continue;
            $this->sources[$key] = [$outcomes[$key], (object)($source + ['kind' => $verdict->option])];
        }
    }

    /** v2 campaign validation ran first. Identify the actual signed Hall
     * slip, even when an archive no longer has an objective list. */
    private static function slip(stdClass $run, stdClass $verdict, stdClass $city): ?stdClass
    {
        $dispatch = $run->choices->{'IC-B1'};
        $rule = $city->verdictReceipts->{$verdict->option};
        if (!$dispatch || !in_array($rule->roomId, $run->journal->mapRoomIds, true)) return null;
        if (isset($run->completedObjectiveIds) && (!in_array('spec002:O07', $run->completedObjectiveIds, true)
            || $verdict->attempt > $run->attempt
            || ($verdict->option === 'IC-E1' && ($run->flags->{$city->spanWorks->restoredFlagId} ?? null) !== true))) return null;
        $signed = array_map('strtolower', $verdict->evidenceIds);
        foreach ($run->journal->evidence as $row) {
            if (!in_array(strtolower($row->id), $signed, true) || $row->attempt !== $verdict->attempt
                || $row->stale || $row->staleReason !== null) continue;
            foreach (['roomId','profileId','caseId','observerId','stepId','result'] as $key) {
                if ($row->$key !== $rule->$key) continue 2;
            }
            foreach ($rule->fields as $key => $value) if (($row->fields->$key ?? null) !== $value) continue 2;
            foreach (['runId' => $run->runId, 'charter' => $dispatch->option, 'dispatchId' => $dispatch->operationId,
                'repair' => $verdict->repair] as $key => $value) {
                if (property_exists($row->fields, $key) && $row->fields->$key !== $value) return null;
            }
            return $row;
        }
        return null;
    }

    /** A Hall receipt is insufficient. Check the last matching transmission
     * against all generated octets, clocks, references and provenance. */
    private static function receipt(stdClass $run, stdClass $verdict, stdClass $slip, stdClass $service): ?stdClass
    {
        $contract = $service->services->{$verdict->option};
        $dispatch = $run->choices->{'IC-B1'};
        $repair = $contract->repairs->{$verdict->repair} ?? null;
        $site = $service->lead;
        if (!$repair || $contract->charter !== $dispatch->option || !in_array($site->roomId, $run->journal->mapRoomIds, true)) return null;
        $latest = null;
        foreach ($run->journal->evidence as $row) {
            if ($row->roomId === $site->roomId && $row->profileId === $site->profileId && $row->stepId === $site->stepId) $latest = $row;
        }
        if (!$latest || $latest->attempt < $slip->attempt) return null;
        $refs = ['runId' => $run->runId, 'dispatchId' => $dispatch->operationId,
            'verdictId' => $verdict->operationId, 'hallReceipt' => $slip->id];
        $expected = (object)((array)$site + [
            'id' => $latest->id, 'attempt' => $latest->attempt, 'configurationRevision' => $slip->configurationRevision,
            'tick' => $repair->tick, 'fields' => (object)((array)$repair->fields + $refs),
        ]);
        return self::matches($latest, $expected) ? $latest : null;
    }

    public static function sameOrigin(stdClass $a, stdClass $b): bool
    {
        if ($a->kind !== $b->kind || ($a->letter ?? null) !== ($b->letter ?? null)) return false;
        foreach (['sourceRunId','verdictId','leadId','shutdownRunId','shutdownVerdictId'] as $key) {
            if (strcasecmp($a->$key ?? '', $b->$key ?? '') !== 0) return false;
        }
        return true;
    }

    public function index(stdClass $origin): ?int
    {
        if ($origin->kind === 'direct') return -1;
        $record = $this->sources[strtolower($origin->shutdownVerdictId ?? $origin->verdictId)] ?? null;
        return $record && self::sameOrigin($origin, $record[1]) ? $record[0] : null;
    }

    /** Only today's validated city verdict can supply a new dispatch. */
    public function currentDispatch(stdClass $image): ?stdClass
    {
        $id = $image->episodes->spec002->activeRun->choices->{'IC-B2'}->operationId ?? null;
        $source = $id ? $this->sources[strtolower($id)] ?? null : null;
        return $source ? clone $source[1] : null;
    }
}
