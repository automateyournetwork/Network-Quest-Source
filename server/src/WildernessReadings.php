<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

/** Match one complete registered observation. The policy, never the
 * submitted transcript, selects the fields with equivalent spellings. */
final readonly class WildernessReadings
{
    private const SITE = [
        'roomId','sourceRoomId','route','modelId','modelVersion','profileId','profileVersion',
        'configuration','scope','observer','layer','family','vrf','atMs','kind',
    ];

    public function __construct(private stdClass $policy) {}

    /** @param list<stdClass> $basis */
    public function rule(stdClass $row, stdClass $origin, stdClass $choices, array $basis, ?stdClass $last): ?stdClass
    {
        $profile = $this->policy->profiles->{$row->profileId} ?? null;
        $steps = $this->policy->steps->{$row->subjectId} ?? null;
        if (!$profile || !$steps || $row->fixtureHash !== $profile->fixtureHash || $row->profileVersion !== $profile->profileVersion
            || !in_array($row->modelId, $profile->modelIds, true)) return null;
        foreach ($steps as $step => $variants) {
            if (str_replace('{attempt}', (string)$row->attempt, $step) !== $row->stepId) continue;
            foreach ($variants as $rule) {
                foreach (self::SITE as $key) if ($rule->$key !== $row->$key) continue 2;
                if (isset($rule->origins) && !in_array($origin->kind, $rule->origins, true)) continue;
                if ($origin->kind === 'dead-letter' && isset($rule->fields->letter) && $origin->letter !== $rule->fields->letter) continue;
                if (isset($rule->accord) && $rule->accord !== $choices->{$this->policy->choices->accordId}?->option) continue;
                if (isset($rule->verdict) && $rule->verdict !== $choices->{$this->policy->choices->verdictId}?->option) continue;
                if (count($rule->basis) !== count($basis)) continue;
                foreach ($rule->basis as $i => $expected) {
                    $source = $basis[$i];
                    if ($source->subjectId !== $expected->subjectId
                        || $source->stepId !== str_replace('{attempt}', (string)$source->attempt, $expected->stepId)) continue 2;
                }
                if ($this->fields($rule, $row->fields, $last)) return $rule;
            }
        }
        return null;
    }

    private function fields(stdClass $rule, stdClass $fields, ?stdClass $last): bool
    {
        if (($rule->fieldRule ?? null) === 'valley') return $this->survey($fields);
        if (count((array)$fields) !== count((array)$rule->fields)) return false;
        if (($rule->fieldRule ?? null) === 'retry') return $last && ($fields->previousAttempt ?? null) === $last->attempt;
        foreach ($rule->fields as $key => $expected) {
            if (!property_exists($fields, $key)) return false;
            $actual = $fields->$key;
            if ($key === 'routerId' && isset($rule->peerRouterId)) {
                $id = self::quad($actual);
                if ($id === null || $id === 0 || $actual === $rule->peerRouterId) return false;
                continue;
            }
            if (!is_array($expected)) {
                if (!self::equivalent($rule, $key, $actual, $expected)) return false;
                continue;
            }
            if (!is_array($actual) || count($actual) !== count($expected)) return false;
            if (in_array($key, $rule->sets ?? [], true)) {
                // Consume each member once, including normalized prefixes.
                foreach ($expected as $member) {
                    foreach ($actual as $i => $value) {
                        if (self::equivalent($rule, $key, $value, $member)) {
                            unset($actual[$i]);
                            continue 2;
                        }
                    }
                    return false;
                }
            } else {
                foreach ($expected as $i => $member) {
                    if (!self::equivalent($rule, $key, $actual[$i], $member, $i)) return false;
                }
            }
        }
        return true;
    }

    private static function equivalent(stdClass $rule, string $key, mixed $actual, mixed $expected, int $index = 0): bool
    {
        if ($actual === $expected) return true;
        if (!is_string($actual) || !is_string($expected)) return false;
        if (in_array($key, $rule->macs ?? [], true)) {
            if (!preg_match('/^(?:(?:[a-f0-9]{2}:){5}[a-f0-9]{2}|(?:[a-f0-9]{2}-){5}[a-f0-9]{2}|(?:[a-f0-9]{4}\.){2}[a-f0-9]{4})$/iD', $actual)) return false;
            $compact = static fn ($s) => strtolower(str_replace([':', '-', '.'], '', $s));
            return $compact($actual) === $compact($expected);
        }
        if (in_array($key, $rule->prefixes ?? [], true)) {
            $value = self::prefix($actual);
            return $value !== null && $value === self::prefix($expected);
        }
        // In an endpoint only the address is normalized. The literal port is numeric.
        if ($index === 0 && in_array($key, $rule->ipv6 ?? [], true)) {
            if (strlen($actual) > 45 || !str_contains($actual, ':') || !preg_match('/^[0-9a-f:.]+$/iD', $actual)) return false;
            if (str_contains($actual, '.') && self::quad(substr($actual, strrpos($actual, ':') + 1)) === null) return false;
            return inet_pton($actual) === inet_pton($expected);
        }
        return false;
    }

    private static function quad(mixed $text): ?int
    {
        if (!is_string($text) || !preg_match('/^(?:(?:0|[1-9][0-9]{0,2})\.){3}(?:0|[1-9][0-9]{0,2})$/D', $text)) return null;
        $n = ip2long($text);
        return $n === false ? null : $n;
    }

    /** Inclusive network bounds. Decimal /length or dotted contiguous mask,
     * including a space-separated mask. The declared base must be aligned. */
    private static function prefix(mixed $value): ?array
    {
        if (!is_string($value)) return null;
        $parts = preg_split('/\/| +/', trim($value, ' '), 3);
        if (count($parts) !== 2 || ($base = self::quad($parts[0])) === null) return null;
        $suffix = $parts[1];
        if (str_contains($value, '/') && ctype_digit($suffix) && (int)$suffix <= 32) {
            $size = 1 << (32 - (int)$suffix);
        } else {
            $mask = self::quad($suffix);
            if ($mask === null) return null;
            $size = 4294967296 - $mask;
            if (($size & ($size - 1)) !== 0) return null;
        }
        if ($base % $size) return null;
        return [$base, $base + $size - 1];
    }

    /** NW02 is bounded to one /24. Mark occupied and unused addresses
     * independently so reordering or subdividing free space changes nothing. */
    private function survey(stdClass $fields): bool
    {
        $rule = $this->policy->valley;
        if (count((array)$fields) !== count($rule->fieldKeys) || array_diff($rule->fieldKeys, array_keys((array)$fields))
            || !is_array($fields->pair) || count($fields->pair) !== 2 || !is_array($fields->unused)
            || $fields->pairBroadcast !== $rule->pairBroadcast) return false;
        $address = static fn ($s) => is_string($s) ? self::quad(trim($s, ' ')) : null;
        $host = $address($fields->cottage);
        $broadcast = $address($fields->broadcast);
        if ($host === null || $broadcast === null) return false;
        [$first, $last] = self::prefix($rule->parents[0]);
        $occupied = $unused = [];
        $home = false;
        foreach ($rule->links as $link) {
            $block = self::prefix($fields->{$link->name});
            if (!$block || $block[0] < $first || $block[1] > $last) return false;
            [$start, $end] = $block;
            $size = $end - $start + 1;
            if ($size - ($size > 2 ? 2 : 0) < $link->need) return false;
            for ($n = $start; $n <= $end; $n++) {
                if (isset($occupied[$n])) return false;
                $occupied[$n] = true;
            }
            if ($link->kind === 'lan') {
                if ($start < $host && $host < $end && $end === $broadcast) $home = true;
            } else {
                // Separate /31 trial at the start of even a wider Bridge.
                $pair = array_map($address, $fields->pair);
                if (!in_array($start, $pair, true) || !in_array($start + 1, $pair, true)) return false;
            }
        }
        foreach ($fields->unused as $value) {
            $block = self::prefix($value);
            if (!$block || $block[0] < $first || $block[1] > $last) return false;
            for ($n = $block[0]; $n <= $block[1]; $n++) {
                if (isset($occupied[$n])) return false;
                $unused[$n] = true;
            }
        }
        return $home && count($occupied) + count($unused) === $last - $first + 1;
    }
}
