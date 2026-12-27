<?php

declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

/** Pure check over a schema-valid snapshot and the owning adventure's recognized records.
 * Storage and receipt reconciliation supply the authority separately from the request. */
final readonly class CampaignChoicePolicy
{
    private stdClass $policy;

    public function __construct()
    {
        $this->policy = json_decode(file_get_contents(__DIR__ . '/../content/campaign-policy.generated.json'), flags: JSON_THROW_ON_ERROR);
    }

    /** EW-B1 runs after native v3 admission and the server's segment comparison.
     * A reference carried across a return cannot stand in for the new O09. */
    public static function wildernessAccord(stdClass $image, string $operationId): stdClass
    {
        $run = $image->episodes->spec007->activeRun;
        $segment = $run?->activeSegment;
        $accord = $segment?->choices->{'spec007:EW-B1'};
        if ($image->episodeId !== 'spec007' || !$accord || $run->roomId !== 'spec007:W09'
            || $segment->choices->{'spec007:EW-B2'} !== null
            || !in_array($accord->warningVersion, [1, 1.0], true) || !in_array($accord->option, ['Link-State', 'DUAL'], true)
            || strcasecmp($accord->operationId, $operationId) !== 0
            || strcasecmp($segment->proofs->{'spec007:O09'} ?? '', $accord->proofId) !== 0) {
            throw new RequestRejected('invalid-choice');
        }
        foreach ($segment->journal->evidence as $row) {
            if (strcasecmp($row->id, $accord->proofId) === 0 && $row->subjectId === 'spec007:O09'
                && $row->roomId === 'spec007:W09' && $row->kind === 'proof' && $row->scope === 'core'
                && $row->staleReason === null) return $accord;
        }
        throw new RequestRejected('invalid-choice');
    }

    /** Only signatures under the same breakpoint are compared. Keep opaque text, list order,
     * repair and caveats exact. UUIDs identify the same operation regardless of letter case. */
    public static function sameSignature(?stdClass $a, ?stdClass $b, bool $verdict = false): bool
    {
        if ($a === $b) return true;
        if ($a === null || $b === null) return false;
        return $a->option === $b->option && $a->warningVersion === $b->warningVersion
            && (int)$a->attempt === (int)$b->attempt && strtolower($a->operationId) === strtolower($b->operationId)
            && array_map('strtolower', $a->evidenceIds) === array_map('strtolower', $b->evidenceIds)
            && (!$verdict || ($a->repair === $b->repair && $a->caveatIds === $b->caveatIds));
    }

    private static function matchesAssessmentEvidence(stdClass $prediction, stdClass $observation, int $index): bool
    {
        return $index >= $prediction->nextIndex && $prediction->roomId === $observation->roomId
            && $prediction->observerId === $observation->observerId && $prediction->profileId === $observation->profileId
            && $prediction->caseId === $observation->caseId && (int)$prediction->attempt === (int)$observation->attempt
            && (int)$prediction->configurationRevision === (int)$observation->configurationRevision;
    }

    private function hasConnectedDiscoveries(array $roomIds): bool
    {
        if ($roomIds === []) return true;
        $remaining = array_fill_keys($roomIds, true);
        $entry = $this->policy->entryRoomId;
        if (!isset($remaining[$entry])) return false;
        unset($remaining[$entry]);
        $pending = [$entry];
        while ($pending !== []) {
            $room = array_pop($pending);
            foreach ($this->policy->walkNeighbors->{$room} as $neighbor) {
                if (isset($remaining[$neighbor])) {
                    unset($remaining[$neighbor]);
                    $pending[] = $neighbor;
                }
            }
        }
        return $remaining === [];
    }

    private function invalidActiveProgressPath(stdClass $run): ?string
    {
        $docket = $this->policy->hearingDocket;
        $span = $this->policy->spanWorks;
        $docketAssembled = in_array($docket->objectiveId, $run->completedObjectiveIds, true);
        if ($docketAssembled && array_diff($docket->prerequisites, $run->completedObjectiveIds) !== []) return 'completedObjectiveIds';
        $customs = $this->policy->customs;
        if (in_array($customs->achievementId, $run->achievementIds, true) && !in_array($customs->objectiveId, $run->completedObjectiveIds, true)) {
            return 'achievementIds';
        }
        $dispatch = $run->choices->{'IC-B1'};
        $verdict = $run->choices->{'IC-B2'};
        if ($run->safeState === 'safe-continue' && $verdict === null) return 'safeState';
        $restored = $run->flags->{$span->restoredFlagId} ?? false;
        if ($verdict?->option === 'IC-E1' && $restored !== true) return 'flags';
        if ($dispatch?->option !== $span->charter && in_array($span->dispatchEffectId, $run->dialogueEffectIds, true)) return 'dialogueEffectIds';
        $visited = $run->journal->mapRoomIds;
        // Before first entry the ledger holds the C01 arrival anchor without a discovery.
        if ($visited === [] ? $run->roomId !== $this->policy->entryRoomId : !in_array($run->roomId, $visited, true)) return 'journal/mapRoomIds';
        $filing = $this->policy->posternFiling;
        if ($verdict !== null && in_array($verdict->option, $filing->verdicts, true) && in_array($filing->objectiveId, $run->completedObjectiveIds, true)
            && !in_array($filing->roomId, $visited, true)) return 'journal/mapRoomIds';
        foreach ($docket->jobsByCharter as $charter => $job) {
            $assigned = $dispatch?->option === $charter;
            $completed = in_array($job->questId, $run->completedQuestIds, true);
            if (($completed && !$assigned) || ($assigned && $docketAssembled && !$completed)) return 'completedQuestIds';
            if ($completed && !in_array($job->roomId, $visited, true)) return 'journal/mapRoomIds';
        }
        if ($restored !== false && ($restored !== true || $dispatch?->option !== $span->charter
            || !$docketAssembled || !in_array($span->installationRoomId, $visited, true))) {
            return 'flags';
        }
        $hasDocket = false;
        $atFirstVisit = $visited === [$this->policy->entryRoomId];
        foreach ($run->issuedInventory as $item) {
            if ($visited === [] || ($atFirstVisit && $item->itemId === $this->policy->portMirrorItemId)) return 'issuedInventory';
            if ($item->itemId !== $docket->itemId) continue;
            if (!$docketAssembled || $hasDocket || (int)$item->quantity !== 1) return 'issuedInventory';
            $hasDocket = true;
        }
        if ($docketAssembled && $verdict === null && !$hasDocket) return 'issuedInventory';
        return null;
    }

    /** @param list<stdClass> $cited */
    private static function provesChoice(array $cited, stdClass $rule): bool
    {
        $receipts = array_filter($cited, static fn ($receipt) => $receipt->roomId === $rule->roomId && $receipt->stepId === $rule->stepId);
        foreach ($receipts as $receipt) {
            if ($receipt->profileId !== $rule->profileId || $receipt->caseId !== $rule->caseId
                || (isset($rule->configurationRevision) && (int)$receipt->configurationRevision !== $rule->configurationRevision)
                || (isset($rule->tick) && (int)$receipt->tick !== $rule->tick)
                || $receipt->observerId !== $rule->observerId || $receipt->result !== $rule->result) return false;
            if (!self::matchesFields($receipt->fields, $rule->fields)) return false;
        }
        return $receipts !== [];
    }

    private static function matchesFields(stdClass $fields, stdClass $expectedFields): bool
    {
        foreach ($expectedFields as $key => $expected) {
            $measured = $fields->{$key} ?? null;
            // JSON numbers such as 8 and 8.0 denote the same measurement.
            if ($measured !== $expected && !(is_int($expected) && $measured === (float)$expected)) return false;
        }
        return true;
    }

    private function validJournalContext(stdClass $context): bool
    {
        $tagbridge = $this->policy->tagbridge;
        $route = $tagbridge->cases->{$context->caseId} ?? null;
        $bridge = in_array($context->observerId, $tagbridge->observerIds, true);
        if ($route !== null || $bridge || $context->profileId === $tagbridge->profileId) {
            if ($context->roomId !== $tagbridge->roomId || $context->profileId !== $tagbridge->profileId || !$bridge) return false;
            if ($route !== null && ($route->revision !== (int)$context->configurationRevision
                || !array_any($route->hops, static fn ($hop) => $hop->observerId === $context->observerId))) return false;
        }
        $quay = $this->policy->quay;
        if ($context->profileId === $quay->profileId && (int)$context->configurationRevision !== $quay->revision) return false;
        $discovery = $this->policy->discovery;
        if ($context->profileId === $discovery->profileId && (int)$context->configurationRevision !== $discovery->revision) return false;
        foreach ([$this->policy->exchangeBells, $this->policy->macLearning] as $station) {
            if ($context->profileId === $station->profileId && (int)$context->configurationRevision !== $station->revision) return false;
        }
        $usesOpeningStation = false;
        foreach ($this->policy->openingJournalStations as $station) {
            $knownCase = in_array($context->caseId, $station->caseIds, true);
            $sameRoom = $station->roomId === $context->roomId;
            $sameObserver = $station->observerId === $context->observerId;
            $sameProfile = $station->profileId === $context->profileId;
            if ($sameRoom && $sameObserver && $sameProfile && $knownCase) return true;
            if ($sameRoom || $sameObserver || $sameProfile || $knownCase) $usesOpeningStation = true;
        }
        return !$usesOpeningStation;
    }

    private static function sameMeasurement(mixed $actual, mixed $expected): bool
    {
        if (is_array($expected)) {
            if (!is_array($actual) || count($actual) !== count($expected)) return false;
            foreach ($expected as $i => $item) {
                if (!self::sameMeasurement($actual[$i], $item)) return false;
            }
            return true;
        }
        if ($expected instanceof stdClass) {
            if (!$actual instanceof stdClass || count((array)$actual) !== count((array)$expected)) return false;
            foreach ($expected as $key => $value) {
                if (!property_exists($actual, $key) || !self::sameMeasurement($actual->{$key}, $value)) return false;
            }
            return true;
        }
        return $actual === $expected || (is_int($expected) && $actual === (float)$expected);
    }

    private static function matchesObservedEgress(stdClass $fields, array $expected): bool
    {
        if (!property_exists($fields, 'observedEgress')) return true;
        $ports = $fields->observedEgress;
        return is_array($ports) && count($ports) === count($expected)
            && array_all($expected, static fn ($id) => in_array($id, $ports, true)
                || in_array(substr($id, strlen('spec002:')), $ports, true));
    }

    private static function matchesPort(mixed $value, ?string $expected): bool
    {
        return $value === $expected || ($expected !== null && $value === substr($expected, strlen('spec002:')));
    }

    private static function matchesCaptureChecksums(stdClass $fields, stdClass $rule): bool
    {
        foreach (['suppliedFcsHex', 'computedFcsHex'] as $key) {
            if (!property_exists($fields, $key)) continue;
            $expected = $rule->{$key};
            if ($expected === null) {
                if ($fields->{$key} !== null) return false;
                continue;
            }
            if (!is_string($fields->{$key}) || !in_array(strtolower($fields->{$key}), [$expected, str_replace(' ', '', $expected)], true)) return false;
        }
        return true;
    }

    private static function matchesMac(mixed $value, ?string $expected): bool
    {
        if ($expected === null) return $value === null;
        if (!is_string($value)) return false;
        $dotted = implode('.', str_split(str_replace(':', '', $expected), 4));
        return in_array(strtolower($value), [$expected, str_replace(':', '-', $expected), $dotted], true);
    }

    private static function matchesTable(mixed $table, array $expected): bool
    {
        if (!is_array($table) || count($table) !== count($expected)) return false;
        return array_all($expected, static fn ($row) => array_any($table, static fn ($entry) => $entry instanceof stdClass
            && self::matchesMac($entry->mac ?? null, $row->mac) && property_exists($entry, 'lastSeenTick')
            && self::sameMeasurement($entry->lastSeenTick, $row->lastSeenTick)
            && (!property_exists($entry, 'kind') || $entry->kind === $row->kind)
            && (isset($entry->vlan) || isset($entry->vid))
            && (!property_exists($entry, 'vlan') || self::sameMeasurement($entry->vlan, $row->vid))
            && (!property_exists($entry, 'vid') || self::sameMeasurement($entry->vid, $row->vid))
            && (isset($entry->port) || isset($entry->portId))
            && (!property_exists($entry, 'port') || self::matchesPort($entry->port, $row->portId))
            && (!property_exists($entry, 'portId') || self::matchesPort($entry->portId, $row->portId))));
    }

    private static function matchesRelativeTable(mixed $table, array $rows, int $tick): bool
    {
        return self::matchesTable($table, array_map(static fn ($row) => (object)[
            'vid' => $row->vlan, 'mac' => $row->mac, 'portId' => $row->port, 'kind' => 'dynamic', 'lastSeenTick' => $tick - $row->age,
        ], $rows));
    }

    private static function matchesForwarding(stdClass $receipt, stdClass $rule): bool
    {
        $fields = $receipt->fields;
        return in_array($receipt->result, $rule->results, true)
            && (!property_exists($fields, 'source') || self::matchesMac($fields->source, $rule->source))
            && (!property_exists($fields, 'destination') || self::matchesMac($fields->destination, $rule->destination))
            && (!property_exists($fields, 'ingressPortId') || self::matchesPort($fields->ingressPortId, $rule->ingressPortId))
            && (!property_exists($fields, 'admitVid') || self::sameMeasurement($fields->admitVid, $rule->admitVid))
            && self::matchesObservedEgress($fields, $rule->observedEgress) && self::matchesCaptureChecksums($fields, $rule);
    }

    private static function matchesFixedStep(stdClass $receipt, stdClass $rule): bool
    {
        return self::matchesForwarding($receipt, $rule)
            && (!property_exists($receipt->fields, 'before') || self::matchesTable($receipt->fields->before, $rule->before))
            && (!property_exists($receipt->fields, 'after') || self::matchesTable($receipt->fields->after, $rule->after));
    }

    private function quayAddressBytes(mixed $value, bool $request): ?string
    {
        if (!is_string($value)) return null;
        if ($request) {
            $hex = strtolower(str_replace([':', '-', '.'], '', $value));
            if (strlen($hex) !== 12 || !ctype_xdigit($hex) || !self::matchesMac($value, implode(':', str_split($hex, 2)))) return null;
            return hex2bin($hex);
        }
        if (filter_var($value, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) === false) return null;
        $address = inet_pton($value);
        $first = ord($address[0]);
        if ($first === 0 || $first === 127 || $first >= 224 || in_array($value, $this->policy->quay->stationAddresses, true)) return null;
        return $address;
    }

    private function matchesQuayStep(stdClass $receipt, stdClass $step): bool
    {
        if (!isset($step->frameBodyHex)) return self::matchesFixedStep($receipt, $step);
        $request = $step->stepId === 'arp-request';
        $quay = $this->policy->quay;
        $keys = $request ? $quay->requestHardwareFields : $quay->destinationIpFields;
        $address = null;
        foreach ($keys as $key) {
            if (!property_exists($receipt->fields, $key)) continue;
            $observed = $this->quayAddressBytes($receipt->fields->{$key}, $request);
            if ($observed === null || ($address !== null && $address !== $observed)) return false;
            $address = $observed;
        }
        if ($address === null) return self::matchesFixedStep($receipt, $step);
        $body = hex2bin($step->frameBodyHex);
        if ($request) {
            $body = substr_replace($body, $address, 32, 6);
        } else {
            // The untagged Quay letter has a 20-octet IPv4 header; the FCS covers its updated checksum.
            $body = substr_replace($body, $address, 30, 4);
            $body = substr_replace($body, "\0\0", 24, 2);
            $sum = array_sum(unpack('n*', substr($body, 14, 20)));
            while ($sum > 0xffff) $sum = ($sum & 0xffff) + ($sum >> 16);
            $body = substr_replace($body, pack('n', ~$sum & 0xffff), 24, 2);
        }
        $rule = clone $step;
        $fcs = implode(' ', str_split(bin2hex(pack('V', crc32($body))), 2));
        $rule->suppliedFcsHex = $rule->computedFcsHex = $fcs;
        return self::matchesFixedStep($receipt, $rule);
    }

    private function validFoundryTables(array $receipts): bool
    {
        $customs = $this->policy->customs;
        $intact = $damaged = [];
        foreach ($receipts as $receipt) {
            // A retained row names the last intact send. Later sends up to this reading must be damaged.
            $tick = (int)$receipt->tick;
            if ($receipt->stepId === "intact-$tick") $intact[$tick] = true;
            else $damaged[] = [$tick, $tick];
            foreach (['before' => $tick - 1, 'after' => $tick] as $key => $at) {
                if (!property_exists($receipt->fields, $key)) continue;
                $table = $receipt->fields->{$key};
                if (!is_array($table) || count($table) > 1) return false;
                $earliest = max(1, $at - $customs->lifetime + 1);
                if ($table === []) {
                    $damaged[] = [$earliest, $at];
                    continue;
                }
                $seen = $table[0]->lastSeenTick ?? null;
                if ((!is_int($seen) && !(is_float($seen) && floor($seen) === $seen)) || $seen < $earliest || $seen > $at) return false;
                $row = clone $customs->learnedRow;
                $row->lastSeenTick = (int)$seen;
                if (!self::matchesTable($table, [$row])) return false;
                $intact[(int)$seen] = true;
                $damaged[] = [(int)$seen + 1, $at];
            }
        }
        foreach ($intact as $tick => $_) {
            if (array_any($damaged, static fn ($range) => $tick >= $range[0] && $tick <= $range[1])) return false;
        }
        return true;
    }

    private function validCustomsHistory(array $byRevision): bool
    {
        $customs = $this->policy->customs;
        $benches = array_keys((array)$customs->carrierByBench);
        $possible = [$customs->openingBench];
        $previousRevision = $customs->openingRevision;
        $previousAttempt = 1;
        ksort($byRevision, SORT_NUMERIC);
        $latestRevision = array_key_last($byRevision);
        foreach ($byRevision as $revision => $readings) {
            if ($revision < $previousRevision) return false;
            // Each increment changes the lead. With three leads, any is reachable in two or more changes.
            if ($revision - $previousRevision >= 2) $possible = $benches;
            elseif ($revision > $previousRevision) {
                $possible = array_filter($benches, static fn ($next) => array_any($possible, static fn ($prior) => $prior !== $next));
            }
            $receiptsByAttempt = [];
            $latestAttempt = $previousAttempt;
            foreach ($readings as $reading) {
                $attempt = (int)$reading->attempt;
                if ($attempt < $previousAttempt) return false;
                $latestAttempt = max($latestAttempt, $attempt);
                $received = $reading->roomId === $customs->roomId;
                $measured = $customs->benchesByReading->{$reading->result} ?? null;
                // Only the Foundry receiver can observe FCS, even with carrier at the Customs meter.
                if (!$received && (isset($reading->fields->suppliedFcsHex) || isset($reading->fields->computedFcsHex))) return false;
                $possible = array_filter($possible, static function ($bench) use ($customs, $received, $measured, $reading) {
                    $up = $customs->carrierByBench->{$bench};
                    return ($received ? $up : $measured === null || in_array($bench, $measured, true))
                        && (!property_exists($reading->fields, 'carrier') || $reading->fields->carrier === $up);
                });
                if (!$possible) return false;
                if ($received) $receiptsByAttempt[$attempt][] = $reading;
            }
            // A lead change or Retry retires all prior X1 readings at both stations.
            if (array_any($readings, static fn ($reading) => !$reading->stale
                && ($revision !== $latestRevision || $reading->attempt < $latestAttempt))) return false;
            // Retry keeps this revision and lead but clears its forwarding history.
            foreach ($receiptsByAttempt as $receipts) if (!$this->validFoundryTables($receipts)) return false;
            $previousRevision = $revision;
            $previousAttempt = $latestAttempt;
        }
        return true;
    }

    private function validBellHistory(array $byTick): bool
    {
        $bells = $this->policy->exchangeBells;
        ksort($byTick, SORT_NUMERIC);
        $possible = [0 => true]; // Empty opening register.
        $previous = -1;
        foreach ($byTick as $tick => $retained) {
            // A lifetime of unrecorded sends can reach any live register.
            $gap = min($tick - $previous - 1, $bells->lifetime);
            for ($i = 0; $i < $gap; $i++) {
                $next = [];
                foreach ($possible as $state => $_) {
                    foreach ($bells->states[$state]->sends as $send) $next[$send->next] = true;
                }
                $possible = $next;
            }
            $next = [];
            foreach ($possible as $state => $_) {
                $before = $bells->states[$state];
                foreach ($before->sends as $send) {
                    $rule = $bells->rules[$send->rule];
                    if (array_all($retained, static fn ($receipt) => $receipt->stepId === "$rule->direction-$tick"
                        && self::matchesForwarding($receipt, $rule)
                        && (!property_exists($receipt->fields, 'before') || self::matchesRelativeTable($receipt->fields->before, $before->rows, $tick - 1))
                        && (!property_exists($receipt->fields, 'after') || self::matchesRelativeTable($receipt->fields->after, $bells->states[$send->next]->rows, $tick)))) {
                        $next[$send->next] = true;
                    }
                }
            }
            if ($next === []) return false;
            $possible = $next;
            $previous = $tick;
        }
        return true;
    }

    private function discoveryIndex(stdClass $observation): ?int
    {
        $card = $this->policy->discovery->cases->{$observation->caseId} ?? null;
        if ($card === null || (int)$observation->tick !== $card->tick || $observation->result !== $card->result) return null;
        $fields = $observation->fields;
        $step = $observation->stepId;
        $namesRecord = in_array($step, $this->policy->discovery->recordStepIds, true);
        $scalars = [];
        $hasSummary = false;
        foreach ($fields as $key => $value) {
            $recordField = in_array($key, $this->policy->discovery->recordFields, true);
            if ($step !== 'inspect-register' && $recordField && !is_array($value)) {
                $scalars[] = $key;
            } elseif (property_exists($card->summary, $key)) {
                if (!self::sameMeasurement($value, $card->summary->{$key})) return null;
                $hasSummary = true;
            } elseif ($recordField) {
                return null;
            }
        }
        if ($scalars === [] && !$hasSummary) return null;
        if ($scalars === [] && !$namesRecord) return 0;
        $position = null;
        foreach ($card->readings as $index => $reading) {
            if ($namesRecord && $step !== $reading->stepId) continue;
            if (!array_all($scalars, static fn ($key) => self::sameMeasurement($fields->{$key}, $reading->fields->{$key}))) continue;
            if ($position !== null) return null;
            $position = $index;
        }
        return $position;
    }

    private function observationIndex(stdClass $observation, int $retainedIndex): ?int
    {
        $traceIndex = isset($observation->traceIndex) ? (int)$observation->traceIndex : null;
        $index = $traceIndex ?? $retainedIndex;
        $tick = (int)$observation->tick;
        $stepId = $observation->stepId;
        $customs = $this->policy->customs;
        $quay = $this->policy->quay;
        $quayTraces = $quay->cases->{$observation->caseId} ?? null;
        $macLearning = $this->policy->macLearning;
        if ($observation->profileId === $quay->profileId) {
            $index = $tick - 1;
            $ingressPortId = $observation->fields->ingressPortId ?? null;
            if (!array_any($quayTraces ?? [], fn ($steps) => ($steps[$index]->stepId ?? null) === $stepId
                && $steps[$index]->ingressPortId === $ingressPortId && $this->matchesQuayStep($observation, $steps[$index]))) return null;
        } elseif ($observation->profileId === $customs->profileId) {
            $names = array_keys((array)$customs->specimens);
            if ($observation->roomId === $customs->roomId) {
                $name = array_find($names, static fn ($name) => $stepId === "$name-$tick");
                $rule = $customs->specimens->{$name} ?? null;
                if ($tick < 1 || $rule === null || !self::matchesForwarding($observation, $rule)) return null;
                $index = $tick - 1;
            } elseif (array_any($names, static fn ($name) => str_starts_with($stepId, $name . '-'))) return null;
        } elseif ($observation->caseId === $this->policy->exchangeBells->caseId) {
            $index = $tick;
        } elseif ($observation->roomId === $macLearning->roomId && $observation->profileId === $macLearning->profileId) {
            $steps = $macLearning->cases->{$observation->caseId} ?? null;
            $step = $steps->{$stepId} ?? null;
            if ($step?->tick !== $tick || !self::matchesFixedStep($observation, $step)) return null;
            $index = $step->index;
        } elseif ($observation->profileId === $this->policy->discovery->profileId) {
            $index = $this->discoveryIndex($observation);
            if ($index === null) return null;
        } elseif ($observation->profileId === $this->policy->tagbridge->profileId) {
            $route = $this->policy->tagbridge->cases->{$observation->caseId} ?? null;
            if ($route !== null) {
                $index = array_find_key($route->hops, static fn ($hop) => $hop->observerId === $observation->observerId);
                if ($index === null) return null;
                $hop = $route->hops[$index];
                $fields = $observation->fields;
                if ($hop->ingressPortId !== ($fields->ingressPortId ?? null) || !self::matchesForwarding($observation, $hop)
                    || (property_exists($fields, 'before') && !self::matchesRelativeTable($fields->before, $hop->before, $tick))
                    || (property_exists($fields, 'after') && !self::matchesRelativeTable($fields->after, $hop->after, $tick))) return null;
            }
        }
        return $traceIndex !== null && $traceIndex !== $index ? null : $index;
    }

    /** @return array{string,string}|null provisional rejection code and JSON pointer */
    public function issue(stdClass $snapshot, ?stdClass $authority, ?stdClass $recordedDispatch = null): ?array
    {
        if ($authority === null || strtolower($snapshot->adventureId) !== strtolower($authority->adventureId)) {
            return ['relationship', '/adventureId'];
        }
        $underworld = $snapshot->episodes->spec001;
        $anchor = $this->policy->underworldPositions->{$underworld->position->safePositionId} ?? null;
        if ($anchor?->roomId !== $underworld->roomId || !in_array($underworld->safeState, $anchor->eligibleStates, true)) {
            return ['safe-state', '/episodes/spec001/position'];
        }
        $city = $snapshot->episodes->spec002;
        $active = $city->activeRun;
        $base = '/episodes/spec002';
        if (($this->policy->cityEntries->{$active->safePositionId} ?? null) !== $active->roomId) {
            return ['safe-state', "$base/activeRun/safePositionId"];
        }
        if (strtolower($active->runId) !== strtolower($authority->activeRun->runId)) return ['relationship', "$base/activeRun/runId"];
        $retired = count($city->archivedRuns);
        if ($retired !== count($authority->archivedRuns)) return ['relationship', "$base/archivedRuns"];

        $runIds = $operations = $evidenceIds = $hypothesisIds = $endings = [];
        foreach ([...$city->archivedRuns, $active] as $index => $run) {
            $isActive = $index === $retired;
            $record = $isActive ? $authority->activeRun : $authority->archivedRuns[$index];
            $path = $isActive ? "$base/activeRun" : "$base/archivedRuns/$index";
            $runId = strtolower($run->runId);
            if (isset($runIds[$runId]) || $runId !== strtolower($record->runId)) return ['relationship', "$path/runId"];
            $runIds[$runId] = true;

            $dispatch = $run->choices->{'IC-B1'};
            $verdict = $run->choices->{'IC-B2'};
            if (!self::sameSignature($dispatch, $record->choices->{'IC-B1'})) return ['relationship', "$path/choices/IC-B1"];
            if (!self::sameSignature($verdict, $record->choices->{'IC-B2'}, true)) return ['relationship', "$path/choices/IC-B2"];
            if ($verdict !== null && ($dispatch === null || !in_array($verdict->option, $this->policy->verdictsByCharter->{$dispatch->option} ?? [], true)
                || $verdict->attempt < $dispatch->attempt)) return ['relationship', "$path/choices/IC-B2"];

            $evidence = [];
            $traceLengths = [];
            $bellTraces = [];
            $customsHistory = [];
            foreach ($run->journal->evidence as $observation) {
                $id = strtolower($observation->id);
                if (isset($evidenceIds[$id]) || ($isActive && $observation->attempt > $active->attempt)
                    || !$this->validJournalContext($observation)) {
                    return ['relationship', "$path/journal/evidence"];
                }
                $evidenceIds[$id] = true;
                $trace = json_encode([$observation->roomId, $observation->profileId, $observation->caseId,
                    (int)$observation->attempt, (int)$observation->configurationRevision], JSON_THROW_ON_ERROR);
                $ordinal = $traceLengths[$trace] ?? 0;
                $traceLengths[$trace] = $ordinal + 1;
                $position = $this->observationIndex($observation, $ordinal);
                if ($position === null) return ['relationship', "$path/journal/evidence"];
                if ($observation->profileId === $this->policy->customs->profileId) {
                    $customsHistory[(int)$observation->configurationRevision][] = $observation;
                }
                if ($observation->caseId === $this->policy->exchangeBells->caseId) {
                    $bellTraces[$trace][(int)$observation->tick][] = $observation;
                }
                if (str_starts_with($observation->roomId, 'spec002:') && !in_array($observation->roomId, $run->journal->mapRoomIds, true)) {
                    return ['relationship', "$path/journal/mapRoomIds"];
                }
                $evidence[$id] = ['observation' => $observation, 'index' => $position];
            }
            foreach ($bellTraces as $byTick) {
                if (!$this->validBellHistory($byTick)) return ['relationship', "$path/journal/evidence"];
            }
            if (!$this->validCustomsHistory($customsHistory)) return ['relationship', "$path/journal/evidence"];
            foreach ($run->journal->hypotheses as $hypothesis) {
                $id = strtolower($hypothesis->id);
                if (isset($hypothesisIds[$id]) || ($isActive && $hypothesis->attempt > $active->attempt)
                    || !$this->validJournalContext($hypothesis)) {
                    return ['relationship', "$path/journal/hypotheses"];
                }
                if (!in_array($hypothesis->roomId, $run->journal->mapRoomIds, true)) {
                    return ['relationship', "$path/journal/mapRoomIds"];
                }
                if ($hypothesis->assessment !== null) {
                    $receipt = $evidence[strtolower($hypothesis->assessment->evidenceId)] ?? null;
                    if ($receipt === null || !self::matchesAssessmentEvidence($hypothesis, $receipt['observation'], $receipt['index'])) {
                        return ['relationship', "$path/journal/hypotheses"];
                    }
                }
                $hypothesisIds[$id] = true;
            }
            if (!$this->hasConnectedDiscoveries($run->journal->mapRoomIds)) return ['relationship', "$path/journal/mapRoomIds"];
            foreach ($this->policy->objectivesRequiringSignature as $breakpoint => $objectives) {
                $signature = $run->choices->{$breakpoint};
                if ($signature === null) {
                    if ($isActive && array_intersect($objectives, $active->completedObjectiveIds) !== []) {
                        return ['relationship', "$path/completedObjectiveIds"];
                    }
                    continue;
                }
                if ($isActive && array_diff($this->policy->objectivesRequiredBySignature->{$breakpoint}, $active->completedObjectiveIds) !== []) {
                    return ['relationship', "$path/completedObjectiveIds"];
                }
                $op = strtolower($signature->operationId);
                if (isset($operations[$op])) return ['relationship', "$path/choices/$breakpoint"];
                $operations[$op] = true;
                // Only a Hall decision projection can contain the server-supplied charter object.
                if ($isActive && $breakpoint === 'IC-B1' && $signature === $recordedDispatch) continue;
                $refs = array_map('strtolower', $signature->evidenceIds);
                if (count(array_unique($refs)) !== count($refs)
                    || array_any($refs, static fn ($id) => !isset($evidence[$id]) || (int)$evidence[$id]['observation']->attempt !== (int)$signature->attempt)) {
                    return ['relationship', "$path/choices/$breakpoint"];
                }
                $rule = $breakpoint === 'IC-B1' ? $this->policy->dispatchReceipt : ($this->policy->verdictReceipts->{$signature->option} ?? null);
                if ($rule === null || !self::provesChoice(array_map(static fn ($id) => $evidence[$id]['observation'], $refs), $rule)) {
                    return ['relationship', "$path/choices/$breakpoint"];
                }
            }
            // Archives drop the objective list. A dispatch proves O05 and a verdict proves the docket prerequisites.
            $lessonObjectives = $isActive ? $active->completedObjectiveIds
                : ($verdict !== null ? $this->policy->hearingDocket->prerequisites : $this->policy->objectivesRequiredBySignature->{'IC-B1'});
            foreach ($this->policy->lessonRoomsByObjective as $objective => $rooms) {
                if (in_array($objective, $lessonObjectives, true) && array_diff($rooms, $run->journal->mapRoomIds) !== []) {
                    return ['relationship', "$path/journal/mapRoomIds"];
                }
            }
            if ($verdict !== null && $dispatch !== null) {
                $job = $this->policy->hearingDocket->jobsByCharter->{$dispatch->option} ?? null;
                if ($job === null || !in_array($job->roomId, $run->journal->mapRoomIds, true)) return ['relationship', "$path/journal/mapRoomIds"];
                $endings[] = [$runId, strtolower($verdict->operationId)];
            }
        }
        $progressPath = $this->invalidActiveProgressPath($active);
        if ($progressPath !== null) return ['relationship', "$base/activeRun/$progressPath"];
        $runIssuedItemIds = $this->policy->runIssuedItemIds;
        if (array_any($snapshot->player->inventory, static fn ($item) => in_array($item->itemId, $runIssuedItemIds, true))) {
            return ['relationship', '/player/inventory'];
        }
        $recruitIds = [];
        foreach ($snapshot->player->recruits as $recruit) {
            $id = $recruit->characterId;
            if (isset($recruitIds[$id]) || !SaveValidator::validRecruitProgress($recruit, $this->policy->permanentRecruits->{$id} ?? null)) {
                return ['relationship', '/player/recruits'];
            }
            $recruitIds[$id] = true;
        }
        foreach ($active->recruits as $recruit) {
            $id = $recruit->characterId;
            $rule = $this->policy->runRecruitRequirements->{$id} ?? null;
            if ($rule === null || isset($recruitIds[$id]) || !in_array($rule->roomId, $active->journal->mapRoomIds, true)
                || !in_array($rule->progressFlag, $recruit->progressFlags, true) || !SaveValidator::validRecruitProgress($recruit, $rule)) {
                return ['relationship', "$base/activeRun/recruits"];
            }
            $recruitIds[$id] = true;
        }
        if (array_diff($snapshot->player->activeAllyIds, array_keys($recruitIds)) !== []) {
            return ['relationship', '/player/activeAllyIds'];
        }
        $history = [];
        foreach ($snapshot->outcomeHistory as $event) {
            if ($event->episodeId === 'spec002') $history[] = [strtolower($event->runId), strtolower($event->operationId)];
        }
        return $history === $endings ? null : ['relationship', '/outcomeHistory'];
    }
}
