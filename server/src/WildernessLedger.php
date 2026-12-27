<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

require_once __DIR__ . '/WildernessTrials.php';

/** A chronological read of a single image, including all retired history. */
final class WildernessLedger
{
    private const BASE = '/episodes/spec007';
    private array $visited = [];
    private array $earned = [];
    private array $pages = [];

    public function __construct(private readonly stdClass $policy) {}

    private function collection(stdClass $owned): bool
    {
        $rules = $this->policy->collection;
        if (in_array($rules->invitation, $owned->itemIds, true) !== isset($this->earned[$this->policy->choices->verdictObjective])) return false;
        foreach ($owned->itemIds as $id) {
            $required = $rules->rewards->$id ?? null;
            if (!in_array($id, $rules->itemIds, true) || ($required && !isset($this->earned[$required]))) return false;
        }
        foreach ($owned->compendiumIds as $id) {
            $page = $rules->compendium->$id ?? null;
            if (!$page || !array_any($page->roomIds, fn ($room) => isset($this->visited[$room]))) return false;
        }
        $seen = [];
        foreach ($owned->recruits as $recruit) {
            $id = $recruit->characterId;
            $guide = $rules->recruits->$id ?? null;
            if (!$guide || isset($seen[$id]) || !isset($this->pages[$guide->compendiumId])
                || (!isset($this->visited[$guide->availableAt]) && !isset($this->earned[$guide->availableAt]))
                || $recruit->level !== $guide->maxLevel || $recruit->abilityIds || $recruit->progressFlags) return false;
            $seen[$id] = true;
        }
        return true;
    }

    /** Atlas discoveries persist only within a run. Old paths can connect a
     * new visit after a return, but every gate needs current evidence. */
    private function visit(stdClass $segment, array $proofs, array &$atlas): bool
    {
        $journal = $segment->journal;
        $history = $this->policy->history;
        $start = $segment->return ? $history->return->roomId : $history->replay->roomId;
        if (!in_array($start, $journal->mapRoomIds, true)) return false;
        foreach ($journal->mapRoomIds as $id) {
            $room = $this->policy->rooms->$id ?? null;
            if (!$room || array_diff($room->requires, array_keys($proofs))) return false;
            $atlas[$id] = $this->visited[$id] = true;
        }
        $pending = [$start];
        $connected = [$start => true];
        while ($pending) {
            $id = array_pop($pending);
            foreach ($this->policy->rooms->$id->neighbors as $next) {
                if (!isset($atlas[$next]) || isset($connected[$next])) continue;
                if (array_diff($this->policy->rooms->$next->requires, array_keys($proofs))) continue;
                $connected[$next] = true;
                $pending[] = $next;
            }
        }
        if (array_diff($journal->mapRoomIds, array_keys($connected))) return false;
        foreach ($journal->discoveryIds as $id) {
            $found = $this->policy->discoveries->$id ?? null;
            if (!$found || !in_array($found->roomId, $journal->mapRoomIds, true) || !isset($this->pages[$found->compendiumId])) return false;
        }
        foreach ($journal->completedQuestIds as $id) {
            if (!in_array($this->policy->quests->$id ?? null, $journal->mapRoomIds, true)) return false;
        }
        foreach ($proofs as $subject => $row) $this->earned[$subject] = true;
        return true;
    }

    private function anchored(stdClass $run): bool
    {
        $room = $this->policy->rooms->{$run->roomId} ?? null;
        return $room && $room->safePositionId === $run->safePositionId && in_array($run->safeState, $room->safeStates, true)
            && in_array($run->roomId, $run->activeSegment->journal->mapRoomIds, true)
            && ($run->safeState !== 'safe-continue' || $run->activeSegment->choices->{$this->policy->choices->verdictId});
    }

    private function replay(stdClass $run, ?stdClass $prior, WildernessOrigins $origins): bool
    {
        $replay = $run->replay;
        if (!$prior) return !$replay;
        if (!$replay || strcasecmp($replay->fromRunId, $prior->runId) !== 0
            || strcasecmp($replay->fromSegmentId, $prior->activeSegment->segmentId) !== 0
            || $replay->warningVersion !== $this->policy->history->replay->warningVersion
            || !$origins->reserve($replay->operationId)) return false;
        return $replay->dispatch === 'historical'
            ? WildernessOrigins::sameOrigin($run->origin, $prior->origin) : $run->origin->kind !== 'direct';
    }

    private function returned(?stdClass $back, ?stdClass $prior, WildernessOrigins $origins): bool
    {
        if (!$prior) return !$back;
        return $back && strcasecmp($back->fromSegmentId, $prior->segmentId) === 0
            && $back->warningVersion === $this->policy->history->return->warningVersion && $origins->reserve($back->operationId);
    }

    public function issue(stdClass $image, stdClass $earlier, stdClass $city): ?array
    {
        $ledger = $image->episodes->spec007;
        $events = [];
        foreach ($image->outcomeHistory as $index => $event) {
            if ($event->episodeId === 'spec007') $events[] = [$index, $event];
        }
        if (!$ledger->activeRun) return $events ? ['relationship', '/outcomeHistory'] : null;
        $runs = [...$ledger->archivedRuns, $ledger->activeRun];
        if (isset($ledger->entry) && ($runs[0]->origin->kind !== 'direct'
            || !WildernessOrigins::pristine($earlier, $this->policy->entry->direct))) return ['safe-state', self::BASE . '/entry'];

        $this->pages = array_fill_keys($ledger->collection->compendiumIds, true);
        $origins = new WildernessOrigins($image, $this->policy->entry, $city);
        $choices = $this->policy->choices;
        $carry = array_fill_keys($this->policy->history->return->retained, true);
        $signed = 0;
        $previousSource = -1;
        foreach ($runs as $i => $run) {
            $path = self::BASE . ($run === $ledger->activeRun ? '/activeRun' : "/archivedRuns/$i");
            if (!$origins->reserve($run->runId) || !$this->replay($run, $runs[$i - 1] ?? null, $origins)) return ['relationship', "$path/replay"];
            $source = $origins->index($run->origin);
            if ($source === null || $source < $previousSource) return ['reference', "$path/origin"];
            $previousSource = $source;
            $atlas = $retained = [];
            $segments = [...$run->archivedSegments, $run->activeSegment];
            if (($run->archivedSegments || $run !== $ledger->activeRun) && !$segments[0]->choices->{$choices->accordId}) {
                return ['relationship', "$path/archivedSegments"];
            }
            foreach ($segments as $j => $segment) {
                $here = $path . ($segment === $run->activeSegment ? '/activeSegment' : "/archivedSegments/$j");
                if (!$origins->reserve($segment->segmentId) || !$this->returned($segment->return, $segments[$j - 1] ?? null, $origins)) {
                    return ['relationship', "$here/return"];
                }
                $trials = new WildernessTrials($this->policy, $origins, $retained);
                $issue = $trials->issue($segment, $run->origin, $here);
                if ($issue) return $issue;
                if (!$this->visit($segment, $trials->proofs(), $atlas)) return ['reference', "$here/journal"];
                $retained = array_intersect_key($trials->proofs(), $carry);
                $verdict = $segment->choices->{$choices->verdictId};
                if (!$verdict) continue;
                $record = $events[$signed++] ?? null;
                if (!$record || $record[0] <= $source || strcasecmp($record[1]->runId, $run->runId) !== 0
                    || strcasecmp($record[1]->segmentId, $segment->segmentId) !== 0
                    || strcasecmp($record[1]->operationId, $verdict->operationId) !== 0) return ['relationship', '/outcomeHistory'];
                $this->earned[$choices->verdictObjective] = true;
            }
            if (!$this->anchored($run)) return ['safe-state', "$path/safePositionId"];
        }
        if (count($events) !== $signed) return ['relationship', '/outcomeHistory'];
        return $this->collection($ledger->collection) ? null : ['reference', self::BASE . '/collection'];
    }
}
