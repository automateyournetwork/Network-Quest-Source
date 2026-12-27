<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

require_once __DIR__ . '/WildernessReadings.php';

/** One segment, in journal order. Each subject advances independently.
 * Retained proofs keep their UUID and precede every local row. */
final class WildernessTrials
{
    private array $rows = [];
    private array $position = [];
    private array $trials = [];
    private ?stdClass $lead = null;
    private readonly WildernessReadings $readings;

    public function __construct(
        private readonly stdClass $policy,
        private readonly WildernessOrigins $origins,
        private array $proofs,
    ) {
        $this->readings = new WildernessReadings($policy);
        foreach ($proofs as $row) {
            $key = strtolower($row->id);
            $this->rows[$key] = $row;
            $this->position[$key] = -1;
        }
    }

    public function proofs(): array
    {
        return $this->proofs;
    }

    private static function sameTrial(stdClass $a, stdClass $b): bool
    {
        return $a->attempt === $b->attempt && $a->configurationRevision === $b->configurationRevision
            && $a->profileId === $b->profileId && $a->configuration === $b->configuration && $a->scope === $b->scope;
    }

    /** A stale reading can still explain an earlier trial, but only if
     * it was current at the time and is not cited by surviving work. */
    private function basis(stdClass $row): ?array
    {
        $basis = [];
        $previous = -2;
        foreach ($row->basisIds as $id) {
            $key = strtolower($id);
            $prior = $this->rows[$key] ?? null;
            if (!$prior || $this->position[$key] <= $previous) return null;
            if ($row->staleReason === null && $prior->staleReason !== null) return null;
            if ($row->subjectId === $prior->subjectId || $row->subjectId === $this->policy->choices->lead) {
                if (!self::sameTrial($row, $prior)
                    || ($this->trials[$prior->subjectId]->current[$prior->stepId] ?? null) !== $prior) return null;
            } elseif (($this->proofs[$prior->subjectId] ?? null) !== $prior) return null;
            $basis[] = $prior;
            $previous = $this->position[$key];
        }
        return $basis;
    }

    private function advance(stdClass $row): bool
    {
        $subject = $row->subjectId;
        $trial = $this->trials[$subject] ?? null;
        if ($trial) {
            $last = $trial->last;
            if ($row->attempt < $last->attempt || $row->configurationRevision < $last->configurationRevision) return false;
            if ($row->attempt !== $last->attempt || $row->configurationRevision !== $last->configurationRevision) {
                if ($row->kind === 'retry' && $row->attempt !== $last->attempt + 1) return false;
                $reason = $row->attempt === $last->attempt ? 'configuration' : 'retry';
                foreach ($trial->current as $old) if ($old->staleReason !== $reason) return false;
                unset($this->proofs[$subject]);
                $trial = null;
            } elseif ($row->kind === 'retry' || !self::sameTrial($row, $last)) return false;
        } elseif ($row->kind === 'retry') return false;

        if (!$trial) $trial = $this->trials[$subject] = (object)['current' => [], 'clocks' => []];
        $old = $trial->current[$row->stepId] ?? null;
        if ($old) {
            if ($old->staleReason !== 'superseded') return false;
            // Even a failed same-step replacement withdraws the earlier proof.
            if (($this->proofs[$subject] ?? null) === $old) unset($this->proofs[$subject]);
        }
        if ($row->atMs < ($trial->clocks[$row->sourceRoomId] ?? 0)) return false;
        $trial->clocks[$row->sourceRoomId] = $row->atMs;
        $trial->last = $row;
        $trial->current[$row->stepId] = $row;
        if ($row->kind === 'proof') $this->proofs[$subject] = $row;
        if ($subject === $this->policy->choices->lead) {
            if ($this->lead || $row->staleReason !== null) return false;
            $this->lead = $row;
        }
        return true;
    }

    private function cited(string $subject, ?string $id): bool
    {
        return $id !== null && isset($this->proofs[$subject]) && strcasecmp($this->proofs[$subject]->id, $id) === 0;
    }

    private function signedProof(string $subject, ?string $id, int $before): bool
    {
        return $this->cited($subject, $id) && $this->proofs[$subject]->scope === 'core'
            && $this->position[strtolower($id)] < $before;
    }

    private function signatures(stdClass $choices): bool
    {
        $policy = $this->policy->choices;
        $accord = $choices->{$policy->accordId};
        $verdict = $choices->{$policy->verdictId};
        if (!$accord) return !$verdict && !$this->lead;
        if ($accord->warningVersion !== $policy->warningVersion || !$this->origins->reserve($accord->operationId)
            || !$this->cited($policy->accordProof, $accord->proofId)) return false;
        if (!$verdict) return !$this->lead;
        $compact = $policy->accords->{$accord->option};
        if (!$this->lead || $verdict->warningVersion !== $policy->warningVersion || !$this->origins->reserve($verdict->operationId)
            || strcasecmp($verdict->accordOperationId, $accord->operationId) !== 0
            || !in_array($verdict->option, $compact->verdictIds, true)) return false;
        $assignment = $this->rows[strtolower($verdict->assignmentId)] ?? null;
        $subject = $compact->assignment->subjectId;
        if (!$assignment || $assignment->subjectId !== $subject || $assignment->stepId !== $compact->assignment->stepId
            || strcasecmp($assignment->id, $this->proofs[$subject]->basisIds[0] ?? '') !== 0) return false;
        $signedAt = $this->position[strtolower($this->lead->id)];
        if (count($policy->objectives) !== count($verdict->proofIds)) return false;
        foreach ($policy->objectives as $i => $objective) {
            if (!$this->signedProof($objective, $verdict->proofIds[$i], $signedAt)) return false;
        }
        $branch = $policy->verdicts->{$verdict->option};
        if (count($branch->ticketIds) !== count((array)$verdict->ticketIds)) return false;
        foreach ($branch->ticketIds as $ticket) {
            if (!$this->signedProof($ticket, $verdict->ticketIds->$ticket ?? null, $signedAt)) return false;
        }

        // Bind the exact rehearsal cited by the ordered outcome bundle.
        if (count($this->lead->basisIds) !== count($branch->hearingOrder)) return false;
        $path = null;
        foreach ($branch->hearingOrder as $i => $key) {
            $id = $verdict->hearing->$key;
            if (strcasecmp($this->lead->basisIds[$i], $id) !== 0) return false;
            $actual = $this->rows[strtolower($id)] ?? null;
            $path ??= $actual;
            $expected = $branch->hearing->$key;
            if (!$actual || $actual->subjectId !== $expected->subjectId || $actual->stepId !== $expected->stepId
                || $actual->kind !== 'observed' || $actual->staleReason || !self::sameTrial($path, $actual)) return false;
            if (($key === 'ipv4Id' || $key === 'ipv6Id') && strcasecmp($actual->basisIds[0] ?? '', $path->id) !== 0) return false;
            if ($key === 'translationId' && !$this->cited('spec007:O23', $actual->basisIds[0] ?? null)) return false;
        }
        return true;
    }

    private function notes(stdClass $journal, stdClass $origin): bool
    {
        foreach ($journal->hypotheses as $h) {
            if (!$this->origins->reserve($h->id) || !in_array($h->roomId, $journal->mapRoomIds, true)) return false;
            if (!$h->assessment) continue;
            $key = strtolower($h->assessment->evidenceId);
            $row = $this->rows[$key] ?? null;
            if (!$row || $this->position[$key] < 0 || $row->roomId !== $h->roomId
                || $row->attempt !== $h->attempt || $row->configurationRevision !== $h->configurationRevision) return false;
        }
        $disclosures = [];
        foreach ($journal->assistance as $hint) {
            $room = $this->policy->rooms->{$hint->roomId} ?? null;
            $allowed = $this->policy->stageOrigins->{$hint->stage} ?? null;
            if (!$room || $room->objectiveId !== $hint->objectiveId || !in_array($hint->roomId, $journal->mapRoomIds, true)
                || !in_array($hint->stage, $room->stages, true) || ($allowed && !in_array($origin->kind, $allowed, true))) return false;
            $key = $hint->roomId . '/' . $hint->attempt . '/' . $hint->stage;
            $index = $disclosures[$key] ?? 0;
            if (($this->policy->assistanceLevels[$index] ?? null) !== $hint->level) return false;
            $disclosures[$key] = $index + 1;
        }
        return true;
    }

    public function issue(stdClass $segment, stdClass $origin, string $path): ?array
    {
        $journal = $segment->journal;
        $retained = $this->proofs;
        $choices = $this->policy->choices;
        foreach ($journal->evidence as $i => $row) {
            $here = "$path/journal/evidence/$i";
            $room = $this->policy->rooms->{$row->roomId} ?? null;
            if (!$this->origins->reserve($row->id) || !$room || $room->ruleId !== $row->modelId
                || !in_array($row->roomId, $journal->mapRoomIds, true)
                || ($row->route === 'field' && !in_array($row->sourceRoomId, $journal->mapRoomIds, true))) return ['reference', $here];
            foreach ($room->requires as $required) if (!isset($this->proofs[$required])) return ['objective', $here];
            $basis = $this->basis($row);
            $last = $this->trials[$row->subjectId]->last ?? null;
            $rule = $basis === null ? null : $this->readings->rule($row, $origin, $segment->choices, $basis, $last);
            if (!$rule || isset($retained[$row->subjectId])
                || (isset($rule->accord) && !$this->cited($choices->accordProof, $segment->choices->{$choices->accordId}?->proofId))
                || !$this->advance($row)) return ['measurement', $here];
            $key = strtolower($row->id);
            $this->rows[$key] = $row;
            $this->position[$key] = $i;
        }
        foreach ($this->trials as $trial) {
            foreach ($trial->current as $row) if ($row->staleReason) return ['measurement', "$path/journal/evidence"];
        }
        if (count($this->proofs) !== count((array)$segment->proofs)) return ['objective', "$path/proofs"];
        foreach ($this->proofs as $subject => $row) {
            if ($row->staleReason || !$this->cited($subject, $segment->proofs->$subject ?? null)) return ['objective', "$path/proofs/$subject"];
            foreach ($choices->prerequisites->$subject ?? [] as $ticket) {
                if (!array_any($row->basisIds, fn ($id) => $this->cited($ticket, $id))) return ['objective', "$path/proofs/$subject"];
            }
        }
        if (!$this->notes($journal, $origin)) return ['reference', "$path/journal"];
        if (!$this->signatures($segment->choices)) return ['relationship', "$path/choices"];
        return null;
    }
}
