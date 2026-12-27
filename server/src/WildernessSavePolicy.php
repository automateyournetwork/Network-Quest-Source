<?php
declare(strict_types=1);

// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use stdClass;

/** Apply purchase boundaries to validated images. The caller must recheck the
 * stored revision, hash and the owner's current grants inside the final write. */
final class WildernessSavePolicy
{
    private const ROOMS = ['spec007:W01', 'spec007:W02', 'spec007:W03'];
    // The optional X3 ticket and its loan station are also in W03.
    private const ITEMS = [
        'spec007:item-pathfinders-compass' => 'spec007:O01',
        'spec007:item-arp-seals-stamp' => 'spec007:O01',
        'spec007:item-count-downulas-candle' => 'spec007:O01',
        'spec007:item-mask-of-many-sizes' => 'spec007:O02',
        'spec007:item-crown-of-redundancy' => 'spec007:X2',
        'spec007:item-spectacles-of-broadcast-domains' => 'spec007:X3',
    ];

    public static function isFreeWilderness(stdClass $image): bool
    {
        $ledger = $image->episodes->spec007;
        $run = $ledger->activeRun;
        $segment = $run->activeSegment;
        // WildernessImageReader already binds all evidence, notes, hints, discoveries,
        // guides and proofs to actual visits. No later room may enter a free atlas.
        if ($ledger->archivedRuns || $run->replay || $run->archivedSegments || $segment->return
            || !in_array($run->roomId, self::ROOMS, true) || array_diff($segment->journal->mapRoomIds, self::ROOMS)
            || array_filter((array)$segment->choices) || self::outcomes($image, 'spec007')) return false;
        foreach ($ledger->collection->itemIds as $id) {
            $award = self::ITEMS[$id] ?? null;
            if (!$award || !isset($segment->proofs->$award)) return false;
        }
        return true;
    }

    private static function outcomes(stdClass $image, string $episode): array
    {
        return array_values(array_filter($image->outcomeHistory, static fn ($e) => $e->episodeId === $episode));
    }

    /** Project party-independent Physical history, including inventory and notes.
     * Adventure-wide active party membership is validated against all three casts. */
    private static function physical(stdClass $image): stdClass
    {
        if ($image->saveSchemaVersion === 1) return $image;
        $copy = clone $image;
        $copy->episodeId = 'spec001';
        unset($copy->entry);
        $copy->player = clone $image->player;
        $copy->player->activeAllyIds = array_values(array_intersect($image->player->activeAllyIds,
            array_column($image->player->recruits, 'characterId')));
        return $copy;
    }

    private static function free(stdClass $image, string $episode): bool
    {
        if ($image->saveSchemaVersion === 1) return $episode !== 'spec001' || EpisodeOneSavePolicy::isFreeProgress($image);
        return match ($episode) {
            'spec001' => EpisodeOneSavePolicy::isFreeCampaignPhysical(self::physical($image)),
            'spec002' => EpisodeOneSavePolicy::isFreeCityProgress($image),
            'spec007' => $image->saveSchemaVersion === 2 || self::isFreeWilderness($image),
        };
    }

    /** Include both sides of the transition. Erasing parked paid records is
     * a change, too. Only a different, explicitly replaced adventure can start
     * afresh. Any change to a paid level itself requires its own grant. */
    private static function history(stdClass $image, string $episode): array
    {
        if ($episode === 'spec001') {
            if ($image->saveSchemaVersion === 1) {
                $world = clone $image->world;
                $state = $image->safeState;
                $hints = $image->assistance;
            } else {
                $world = clone $image->episodes->spec001;
                $state = $world->safeState;
                $hints = $world->assistance;
                unset($world->safeState, $world->assistance);
                foreach ($image->player as $key => $value) $world->$key = $value;
            }
            unset($world->activeAllyIds);
            return [$world, $state, $hints, $image->notebook, self::outcomes($image, $episode)];
        }
        if (!isset($image->episodes->$episode)) return [];
        $realm = clone $image->episodes->$episode;
        // Leaving a direct start drops its entry marker. The original run and
        // its full historical origin remain mandatory and unchanged.
        if ($episode === 'spec007') unset($realm->earlierEpisodeId, $realm->entry);
        return [$realm, self::outcomes($image, $episode)];
    }

    public static function required(stdClass $candidate, ?stdClass $stored): array
    {
        $needs = [];
        foreach ([1=>'spec001', 2=>'spec002', 3=>'spec007'] as $number => $episode) {
            if (self::free($candidate, $episode) && (!$stored || self::free($stored, $episode))) continue;
            if ($stored && $candidate->episodeId !== $episode && !strcasecmp($stored->adventureId, $candidate->adventureId)
                && WildernessOrigins::matches(self::history($stored, $episode), self::history($candidate, $episode))) continue;
            $needs[] = $number;
        }
        return $needs;
    }
}
