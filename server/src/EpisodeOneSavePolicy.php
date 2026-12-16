<?php

declare(strict_types=1);
// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

namespace NetworkQuest;

use InvalidArgumentException;
use PDO;
use stdClass;

/** The official web edition's additional boundary over an already validated Spec001 snapshot. */
final readonly class EpisodeOneSavePolicy
{
    public function __construct(public int $generation = 0, public string $providerMode = 'test')
    {
        if (!in_array($generation,[0,1],true) || !in_array($providerMode,['live','test'],true)) {
            throw new InvalidArgumentException('Unknown Episode 1 deployment policy.');
        }
    }

    /** The operator sets this DB marker atomically with the reset. Its counterpart lives outside backups. */
    public function checkDatabase(PDO $pdo): void
    {
        if ($pdo->query('PRAGMA user_version')->fetchColumn() !== $this->generation) {
            throw new RequestRejected('unavailable');
        }
    }

    public function checkRequest(PDO $pdo, ?string $clientGeneration): void
    {
        $this->checkDatabase($pdo);
        if (($clientGeneration ?? '0') !== (string)$this->generation) throw new RequestRejected('launch-generation-changed');
    }

    // R01/R02 introduction, R03 copper bench and SQ04's local instructions. SQ04's reward needs
    // three rooms. Photon and Copperhead can be discovered here but both need a paid-room objective
    // to recruit. The branch choice, every ending and all minigame completions are later progress.
    private const ROOMS = ['spec001:R01','spec001:R02','spec001:R03'];
    private const OBJECTIVES = ['spec001:O01','spec001:O02','spec001:O03'];
    private const FACTS = ['spec001:FACT-power','spec001:FACT-link','spec001:FACT-inspection','spec001:FACT-photon-clue',
        'spec001:FACT-packet-context','spec001:FACT-endpoints','spec001:FACT-endpoint-a','spec001:FACT-endpoint-b',
        'spec001:FACT-path','spec001:FACT-titan-clue','spec001:FACT-O03-compatibility','spec001:FACT-O03-defect',
        'spec001:FACT-O03-path','spec001:FACT-SQ04-instructions'];
    private const EFFECTS = ['spec001:EFFECT-photon-clue','spec001:EFFECT-kit','spec001:EFFECT-kit-issued','spec001:EFFECT-titan-clue',
        'spec001:EFFECT-power','spec001:EFFECT-power-observed','spec001:EFFECT-link','spec001:EFFECT-link-observed',
        'spec001:EFFECT-inspect','spec001:EFFECT-path-short','spec001:EFFECT-short-invalidate','spec001:EFFECT-path-long',
        'spec001:EFFECT-long-invalidate','spec001:EFFECT-packet-context','spec001:EFFECT-endpoints','spec001:EFFECT-endpoint-a',
        'spec001:EFFECT-endpoint-b','spec001:EFFECT-endpoints-identified','spec001:EFFECT-path','spec001:EFFECT-path-declared',
        'spec001:EFFECT-hypothesis-pinned','spec001:EFFECT-O01','spec001:EFFECT-O02','spec001:EFFECT-O03',
        'spec001:EFFECT-copper-read-compatibility','spec001:EFFECT-copper-read-defect','spec001:EFFECT-copper-restore-original',
        'spec001:EFFECT-copper-replace-section','spec001:EFFECT-copper-alternate-path'];
    private const FLAGS = ['spec001:FLAG-kit-issued','spec001:FLAG-power-observed','spec001:FLAG-link-observed',
        'spec001:FLAG-path-inspected','spec001:FLAG-path-mode','spec001:FLAG-endpoints-identified',
        'spec001:FLAG-path-declared','spec001:FLAG-hypothesis-pinned','spec001:FLAG-copper-path'];
    private const DISCOVERIES = ['spec001:COMPENDIUM-CH01','spec001:COMPENDIUM-CH02','spec001:COMPENDIUM-CH03',
        'spec001:COMPENDIUM-CH04','spec001:COMPENDIUM-CH12','spec001:COMPENDIUM-CH24'];

    public static function isFreeProgress(stdClass $snapshot): bool
    {
        $w = $snapshot->world;
        $n = $snapshot->notebook;
        if (!in_array($w->roomId,self::ROOMS,true) || array_diff($n->mapRoomIds,self::ROOMS)
            || array_diff($w->completedObjectiveIds,self::OBJECTIVES) || array_diff($n->factIds,self::FACTS)
            || array_diff($w->dialogueEffectIds,self::EFFECTS) || array_diff(array_keys((array)$w->flags),self::FLAGS)
            || array_diff($w->compendiumIds,self::DISCOVERIES) || array_diff(array_column($w->inventory,'itemId'),['spec001:ITEM-inspection-kit'])
            || $w->completedQuestIds || $w->achievementIds || $w->recruits || $w->activeAllyIds
            || $w->route !== null || $w->continueOutcome !== null || $snapshot->outcomeHistory
            || $snapshot->safeState === 'safe-continue'
            || array_diff(array_column($snapshot->assistance,'objectiveId'),[...self::OBJECTIVES,'spec001:SQ04'])) {
            return false;
        }
        // A retry may retain notebook evidence while rewinding preparation. Only the live story
        // anchor itself requires current objective progress at the Workshop -> Copper Warrens exit.
        if ($w->roomId === 'spec001:R03' && !in_array('spec001:O02',$w->completedObjectiveIds,true)) return false;
        foreach ($n->hypotheses as $hypothesis) {
            if (array_diff($hypothesis->subjectIds,['spec001:R02','spec001:PR012'])) return false;
        }
        foreach ($n->measurements as $m) {
            if ($m->ruleId !== 'spec001:PHY04') return false;
            if ($m->roomId === 'spec001:R01' && in_array($m->conclusionCode,['length-exceeded','length-within-profile'],true)
                && !array_diff($m->subjectIds,['spec001:PR003','spec001:PROFILE-COPPER-100'])
                && !array_diff(array_column($m->readings,'name'),['Channel length','Inclusive maximum','Excess','Headroom'])) continue;
            if ($m->roomId === 'spec001:R03' && str_starts_with($m->conclusionCode,'O03:')
                && !array_diff($m->subjectIds,['spec001:O03','spec001:PROFILE-COPPER-100','spec001:PR022','spec001:PR023','spec001:PR029','spec001:PR030'])
                && !array_diff(array_column($m->readings,'name'),['Compatible path','Total channel length','Inclusive maximum','Open required conductors'])) continue;
            return false;
        }
        return true;
    }

    // Level 2 free rooms (owner decision 2026-12-14): C01-C03 are playable by everyone. Everything the
    // authored content records for C04-C12 (objectives O03+, the Seal and Protection Desk quests, dispatch and
    // verdict choices, run archive, crew recruits other than the C03 Ledger Moth) needs NQ-EP02.
    public const FREE_CITY_ROOMS = ['spec002:C01','spec002:C02','spec002:C03'];
    private const CITY_OBJECTIVES = ['spec002:O01','spec002:O02'];
    private const CITY_QUESTS = ['spec002:X1','spec002:QUEST-neighbor-delivery'];
    private const CITY_ACHIEVEMENTS = ['spec002:ACH-two-byte-letter'];
    private const CITY_FLAGS = ['spec002:FLAG-moved-entry','spec002:FLAG-moth-bookmark'];
    private const CITY_RECRUITS = ['spec002:CHAR-ledger-moth'];
    /** Known progress records that belong to C04-C12 and cannot appear in a free city save. */
    private const PAID_CITY_RECORDS = ['spec002:FACT-unavailable-span','spec002:EFFECT-dispatch-span'];

    /** True while every city record stays inside the free rooms C01-C03 and their two objectives. */
    public static function isFreeCityProgress(stdClass $snapshot): bool
    {
        $city = $snapshot->episodes->spec002 ?? null;
        if ($city === null || $city->archivedRuns !== []) return false;
        $run = $city->activeRun;
        $safePosition = (string)($run->safePositionId ?? '');
        if (!in_array($run->roomId ?? null, self::FREE_CITY_ROOMS, true)
            || !preg_match('/^spec002:C0[123]\./D', $safePosition)
            || ($run->choices->{'IC-B1'} ?? null) !== null || ($run->choices->{'IC-B2'} ?? null) !== null
            || ($run->safeState ?? null) === 'safe-continue'
            || array_diff((array)($run->completedObjectiveIds ?? []), self::CITY_OBJECTIVES)
            || array_diff((array)($run->completedQuestIds ?? []), self::CITY_QUESTS)
            || array_diff((array)($run->achievementIds ?? []), self::CITY_ACHIEVEMENTS)
            || array_diff(array_keys((array)($run->flags ?? [])), self::CITY_FLAGS)
            || array_diff(array_column((array)($run->recruits ?? []), 'characterId'), self::CITY_RECRUITS)
            || ($run->issuedInventory ?? []) !== []
            || array_intersect((array)($run->dialogueEffectIds ?? []), self::PAID_CITY_RECORDS)
            || array_intersect((array)($run->journal->factIds ?? []), self::PAID_CITY_RECORDS)) return false;
        $journal = $run->journal ?? null;
        if ($journal === null || array_diff((array)$journal->mapRoomIds, self::FREE_CITY_ROOMS)) return false;
        foreach ([$journal->hypotheses ?? [], $journal->evidence ?? [], $journal->assistance ?? []] as $rows) {
            foreach ($rows as $row) {
                $room = (string)($row->roomId ?? '');
                // Evidence may carry an earlier Level 1 room; only a city room outside C01-C03 is paid.
                if (str_starts_with($room, 'spec002:') && !in_array($room, self::FREE_CITY_ROOMS, true)) return false;
            }
        }
        foreach ($snapshot->outcomeHistory ?? [] as $row) if (($row->episodeId ?? null) === 'spec002') return false;
        return true;
    }

    /** L2-08. Both images have passed campaign validation. A Level 1 write may
     * retain a locked city, including every archived run and its ordered outcomes.
     * A change to or from paid progress still requires Level 2. */
    public static function mayKeepCity(stdClass $stored, stdClass $candidate): bool
    {
        if ($candidate->episodeId !== 'spec001' || strcasecmp($stored->adventureId, $candidate->adventureId) !== 0) return false;
        if (self::isFreeCityProgress($stored) && self::isFreeCityProgress($candidate)) return true;
        $outcomes = static fn(stdClass $s): array => array_values(array_filter($s->outcomeHistory,
            static fn(stdClass $row): bool => $row->episodeId === 'spec002'));
        return self::sameValue($stored->episodes->spec002, $candidate->episodes->spec002)
            && self::sameValue($outcomes($stored), $outcomes($candidate));
    }

    /** JSON object member order is immaterial. Lists are ordered. Never coerce
     * numeric-looking notes or identifiers through PHP's loose object equality. */
    private static function sameValue(mixed $a, mixed $b): bool
    {
        if ($a instanceof stdClass && $b instanceof stdClass) {
            $a = (array)$a;
            $b = (array)$b;
        }
        if (!is_array($a) || !is_array($b)) return $a === $b;
        if (count($a) !== count($b)) return false;
        foreach ($a as $key => $value) {
            if (!array_key_exists($key, $b) || !self::sameValue($value, $b[$key])) return false;
        }
        return true;
    }

    /** Level 1 content of a schema-2 slot, projected back onto the v1 shape and judged by the original free rules. */
    public static function isFreeCampaignPhysical(stdClass $snapshot): bool
    {
        // A direct-start slot (validated pristine) never carries Level 1 progress.
        if (($snapshot->entry ?? null) === 'direct') return $snapshot->episodeId === 'spec002' && SaveValidator::pristineUnderworld($snapshot);
        if (($snapshot->episodeId ?? null) !== 'spec001') return false;
        $world = clone $snapshot->episodes->spec001;
        $physical = (object)['safeState'=>$world->safeState, 'assistance'=>$world->assistance, 'notebook'=>$snapshot->notebook,
            'outcomeHistory'=>array_values(array_filter((array)$snapshot->outcomeHistory, static fn($row) => ($row->episodeId ?? null) === 'spec001'))];
        unset($world->safeState, $world->assistance);
        foreach ($snapshot->player as $field=>$value) $world->$field = $value;
        $physical->world = $world;
        return self::isFreeProgress($physical);
    }

    /**
     * Which purchased episodes a candidate needs: [] when it is free, [1] for paid Level 1 progress, [2] for
     * paid Level 2 progress, [1,2] for both. A campaign slot judges the halves separately.
     * Anchored in the city (episodeId spec002) the Level 1 half is already earned history, so only Level 2 is
     * judged: an owner who lost Level 1 keeps a playable, saveable city while Level 1 rooms revert to scenic.
     * Saving while anchored in Level 1 judges the Level 1 half normally.
     */
    public static function requiredEpisodes(stdClass $snapshot, bool $campaign): array
    {
        if (!$campaign) return self::isFreeProgress($snapshot) ? [] : [1];
        $needs = [];
        if (($snapshot->episodeId ?? null) !== 'spec002' && !self::isFreeCampaignPhysical($snapshot)) $needs[] = 1;
        if (!self::isFreeCityProgress($snapshot)) $needs[] = 2;
        return $needs;
    }

    /**
     * Integration seam with Iron City two-realm (schema 2) saves. A campaign snapshot is free only while it
     * projects onto free Level 1 progress and its city run stays inside C01-C03.
     */
    public static function isFreeCampaignProgress(stdClass $snapshot): bool
    {
        return self::requiredEpisodes($snapshot, true) === [];
    }
}
